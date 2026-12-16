// 笔记本离电自动省电守卫（Issue #315）：仅在 batterySaver === 'on' 时通过 navigator.getBattery() 监听充放电，离电时瞬态降级运行期动效与性能模式且绝不改写 config.json
(function (root, factory) {
  const api = factory(root);
  const bind = (t) => {
    if (t) t.__agPrismBatteryPowerGuard = api;
  };
  bind(root);
  if (typeof window !== 'undefined' && window !== root) bind(window);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const BATTERY_ATTR = 'data-ag-cs-battery-saving';
  const MOTION_ATTR = 'data-ag-cs-motion';
  const PERF_MODE_ATTR = 'data-ag-cs-perf-mode';
  const EVENT_NAME = 'ag-prism-battery-saver-change';
  const PERF_EVENT_NAME = 'ag-prism-perf-mode-change';
  const RM_EVENT_NAME = 'ag-prism-rm-change';
  const ACTIVE_BY_DOC = typeof WeakMap === 'function' ? new WeakMap() : null;

  const isFn = (v) => typeof v === 'function';
  const toOn = (v) => v === true || v === 'on' || v === '1' || v === 1;
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };

  function resolveDoc(docOverride, winOverride) {
    if (docOverride && docOverride.documentElement) return docOverride;
    if (winOverride && winOverride.document) return winOverride.document;
    if (typeof document !== 'undefined') return document;
    return G && G.document ? G.document : null;
  }

  function resolveWin(winOverride, doc) {
    if (winOverride && (winOverride.navigator || isFn(winOverride.dispatchEvent) || winOverride.document)) return winOverride;
    if (doc && doc.defaultView) return doc.defaultView;
    if (typeof window !== 'undefined') return window;
    return G || null;
  }

  function getAttr(el, attr, dsKey) {
    if (!el) return null;
    if (isFn(el.getAttribute)) {
      const v = safe(() => el.getAttribute(attr));
      if (v !== null && v !== undefined && v !== '') return String(v);
      if (el.hasAttribute && !safe(() => el.hasAttribute(attr))) return null;
    }
    if (dsKey && el.dataset && el.dataset[dsKey] !== undefined) {
      return String(el.dataset[dsKey]);
    }
    return null;
  }

  function setAttr(el, attr, dsKey, val) {
    if (!el) return false;
    const prev = getAttr(el, attr, dsKey);
    const next = val === null || val === undefined ? null : String(val);
    if (prev === next) return false;
    if (next === null) {
      if (isFn(el.removeAttribute)) safe(() => el.removeAttribute(attr));
      if (dsKey && el.dataset && dsKey in el.dataset) safe(() => { delete el.dataset[dsKey]; });
    } else {
      if (isFn(el.setAttribute)) safe(() => el.setAttribute(attr, next));
      else if (dsKey && el.dataset) safe(() => { el.dataset[dsKey] = next; });
    }
    return true;
  }

  function dispatchEv(win, doc, name, detail) {
    const targets = [];
    if (win && isFn(win.dispatchEvent)) targets.push(win);
    if (doc && isFn(doc.dispatchEvent) && doc !== win) targets.push(doc);
    for (let i = 0; i < targets.length; i++) {
      safe(() => {
        const CE = (win && win.CustomEvent) || (typeof CustomEvent === 'function' ? CustomEvent : null);
        const EV = (win && win.Event) || (typeof Event === 'function' ? Event : null);
        const ev = CE ? new CE(name, { detail }) : EV ? Object.assign(new EV(name), { detail }) : { type: name, detail };
        targets[i].dispatchEvent(ev);
      });
    }
  }

  function sanitizeBaseline(raw) {
    if (!raw || typeof raw !== 'object') return { motionLevel: null, performanceMode: null };
    const m = typeof raw.motionLevel === 'string' && /^(?:off|subtle|standard|ultra)$/.test(raw.motionLevel) ? raw.motionLevel : null;
    const pRaw = typeof raw.performanceMode === 'string' ? raw.performanceMode.trim().toLowerCase() : '';
    const p = pRaw === 'eco' || pRaw === 'performance' ? 'performance' : pRaw === 'quality' ? 'quality' : pRaw === 'balanced' || pRaw === 'auto' ? 'balanced' : null;
    return { motionLevel: m, performanceMode: p };
  }

  function isBatterySaving(docOverride) {
    const doc = resolveDoc(docOverride, null);
    const de = doc && doc.documentElement;
    return getAttr(de, BATTERY_ATTR, 'agCsBatterySaving') === '1';
  }

  function mountBatteryPowerGuard(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const doc = resolveDoc(o.doc, o.win);
    const win = resolveWin(o.win, doc);
    const onStateChange = isFn(o.onStateChange) ? o.onStateChange : null;

    if (ACTIVE_BY_DOC && doc) {
      const prevCtl = ACTIVE_BY_DOC.get(doc);
      if (prevCtl && isFn(prevCtl.destroy)) safe(() => prevCtl.destroy());
    }

    let destroyed = false;
    let enabled = toOn(o.enabled);
    let saving = false;
    let charging = null;
    let batteryMgr = null;
    let probeEpoch = 0;
    let probing = false;
    let baseline = sanitizeBaseline(o.baseline);
    let snapshot = null;

    const getDomBus = () => (win && win.__agPrismDomBus) || (G && G.__agPrismDomBus) || null;
    const getRmGuard = () => (win && win.__agPrismReducedMotionGuard) || (G && G.__agPrismReducedMotionGuard) || null;

    const getState = () => ({
      enabled,
      saving,
      charging,
      destroyed,
      supported: Boolean(batteryMgr || isFn(((win && win.navigator) || (typeof navigator !== 'undefined' ? navigator : null))?.getBattery)),
    });

    const notifyMotionConsumers = () => {
      const rm = getRmGuard();
      if (rm && isFn(rm.notifyChange)) {
        safe(() => rm.notifyChange(doc, win));
        return;
      }
      const rmFn = (win && win.__agPrismReducedMotion) || (G && G.__agPrismReducedMotion);
      const reduced = isFn(rmFn) ? Boolean(safe(() => rmFn(doc, win))) : saving;
      dispatchEv(win, doc, RM_EVENT_NAME, { batterySaving: saving, reduced });
    };

    const applyPerfToDom = (mode) => {
      const bus = getDomBus();
      const de = doc && doc.documentElement;
      if (mode && bus && isFn(bus.applyPerformanceMode)) {
        safe(() => bus.applyPerformanceMode(mode, doc, win));
        return;
      }
      const changed = setAttr(de, PERF_MODE_ATTR, 'agCsPerfMode', mode);
      if (changed && mode) {
        const caps = bus && bus.PERF_CAPS_TABLE ? bus.PERF_CAPS_TABLE[mode] : undefined;
        dispatchEv(win, doc, PERF_EVENT_NAME, { mode, caps });
      }
    };

    const applyDomState = (nextSaving) => {
      const de = doc && doc.documentElement;
      if (nextSaving === saving) return false;
      if (nextSaving) {
        if (!snapshot && de) {
          const curMotion = getAttr(de, MOTION_ATTR, 'agCsMotion');
          const curPerf = getAttr(de, PERF_MODE_ATTR, 'agCsPerfMode');
          snapshot = {
            hadMotion: curMotion !== null,
            motion: curMotion,
            hadPerf: curPerf !== null,
            perf: curPerf,
          };
        }
        saving = true;
        setAttr(de, BATTERY_ATTR, 'agCsBatterySaving', '1');
        setAttr(de, MOTION_ATTR, 'agCsMotion', 'off');
        applyPerfToDom('performance');
      } else {
        saving = false;
        setAttr(de, BATTERY_ATTR, 'agCsBatterySaving', null);
        const snap = snapshot;
        snapshot = null;
        const targetMotion = baseline.motionLevel !== null ? baseline.motionLevel : (snap && snap.hadMotion ? snap.motion : null);
        const targetPerf = baseline.performanceMode !== null ? baseline.performanceMode : (snap && snap.hadPerf ? snap.perf : null);
        setAttr(de, MOTION_ATTR, 'agCsMotion', targetMotion);
        applyPerfToDom(targetPerf);
      }
      notifyMotionConsumers();
      dispatchEv(win, doc, EVENT_NAME, getState());
      if (onStateChange) safe(() => onStateChange(getState()));
      return true;
    };

    const reconcile = () => {
      const wantSaving = Boolean(!destroyed && enabled && charging === false);
      return applyDomState(wantSaving);
    };

    const readCharging = (bm) => (bm && typeof bm.charging === 'boolean' ? bm.charging : null);
    const syncCharging = (bm) => { charging = readCharging(bm); reconcile(); };

    const onChargingChange = () => {
      if (destroyed || !enabled || !batteryMgr) return;
      syncCharging(batteryMgr);
    };

    const stopProbe = () => {
      probeEpoch += 1;
      probing = false;
      charging = null;
      if (batteryMgr) {
        if (isFn(batteryMgr.removeEventListener)) safe(() => batteryMgr.removeEventListener('chargingchange', onChargingChange));
        batteryMgr = null;
      }
    };

    const startProbe = () => {
      if (destroyed || !enabled) return;
      if (batteryMgr) {
        syncCharging(batteryMgr);
        return;
      }
      if (probing) return;
      const nav = (win && win.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
      if (!nav || !isFn(nav.getBattery)) return syncCharging(null);
      probing = true;
      const ep = ++probeEpoch;
      let p;
      try {
        p = Promise.resolve(nav.getBattery());
      } catch {
        probing = false;
        return syncCharging(null);
      }
      p.then(
        (bm) => {
          probing = false;
          if (destroyed || !enabled || ep !== probeEpoch) return;
          if (!bm || typeof bm !== 'object') return syncCharging(null);
          batteryMgr = bm;
          if (isFn(bm.addEventListener)) safe(() => bm.addEventListener('chargingchange', onChargingChange));
          syncCharging(bm);
        },
        () => {
          probing = false;
          if (destroyed || ep !== probeEpoch) return;
          syncCharging(null);
        }
      );
    };

    const ctl = {
      setEnabled(next) {
        const nx = toOn(next);
        if (destroyed || nx === enabled) return getState();
        enabled = nx;
        if (!enabled) {
          stopProbe();
          reconcile();
        } else {
          startProbe();
        }
        return getState();
      },
      isEnabled: () => enabled,
      isSaving: () => saving,
      getState,
      updateBaseline(nextBaseline) {
        baseline = sanitizeBaseline(nextBaseline);
        return baseline;
      },
      refresh() {
        if (!destroyed && enabled) startProbe();
        return getState();
      },
      destroy() {
        if (destroyed) return;
        destroyed = true;
        enabled = false;
        stopProbe();
        applyDomState(false);
        if (ACTIVE_BY_DOC && doc && ACTIVE_BY_DOC.get(doc) === ctl) ACTIVE_BY_DOC.delete(doc);
      },
    };
    ctl.dispose = ctl.destroy;

    if (ACTIVE_BY_DOC && doc) ACTIVE_BY_DOC.set(doc, ctl);
    if (enabled) startProbe();
    return ctl;
  }

  function dispose(docOverride, winOverride) {
    const doc = resolveDoc(docOverride, winOverride);
    if (ACTIVE_BY_DOC && doc) {
      const ctl = ACTIVE_BY_DOC.get(doc);
      if (ctl && isFn(ctl.destroy)) safe(() => ctl.destroy());
      ACTIVE_BY_DOC.delete(doc);
    }
    const de = doc && doc.documentElement;
    setAttr(de, BATTERY_ATTR, 'agCsBatterySaving', null);
  }

  return {
    BATTERY_ATTR,
    MOTION_ATTR,
    PERF_MODE_ATTR,
    EVENT_NAME,
    isBatterySaving,
    mountBatteryPowerGuard,
    dispose,
  };
});
