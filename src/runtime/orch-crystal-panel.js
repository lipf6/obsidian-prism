// Ch14 Orchestrator Crystal Bar Panel Controller (offloaded from Ch1 model-glyph-crystal.js alongside crystal-prism-core.js)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G) return;

  const createOrchCrystalPanelController = ({
    crystalPrismCore, getCrystalPrismCore, isDestroyed, isZh, isDarkTheme,
    motionReduced, getMinFrameGapMs, canMountRealCanvas, getLastPointerPos, setAttrIfChanged, getCfg,
    readButtonLabelWithoutGlyph, stripTranslatedEffortSuffix, syncModelMenuAttrs, clearPanelRowGlyphs,
  }) => {
    const resolveCrystalPrismCore = () =>
      (typeof getCrystalPrismCore === 'function' ? getCrystalPrismCore() : null) || crystalPrismCore || null;

    let mPanel = null, mBar = null, mTrk = null, mCv = null, mInst = null,
      mPoolCv = null, mPoolInst = null, mPoolDoc = null, mLifecycle = 'disposed',
      mRaf = 0, mMountRaf = 0, mLastMs = 0, mWasOrch = false, mHideLock = false,
      mWakeTrk = null, mWakeFn = null, mMountedAt = 0, mKnob = null, mKnobRect = null,
      mKnobRectAt = 0, mKnobFillSig = '', mTrkWidth = 0, mStepFillRatio = null;

    const K_IC = 'isConnected', K_PE = 'parentElement', K_CL = 'classList', A_AH = 'aria-hidden', A_OW = 'data-ag-owned',
      A_OC = 'data-orch-crystal-canvas', A_OA = 'data-ag-cs-orch-active', A_NI = 'data-ag-no-i18n',
      A_IG = 'data-agi18n-ignore', A_RH = 'data-row-hidden', A_MS = 'data-ces-model-selected', C_OT = 'ag-cs-orch-track';
    const isF = Number.isFinite, pF = parseFloat, nowMs = () => performance.now(), clamp01 = (v) => Math.max(0, Math.min(1, v));
    const ga = (e, k) => e?.getAttribute?.(k);
    const sa = (e, k, v = '') => e?.setAttribute?.(k, String(v));
    const sas = (e, a) => { for (const [k, v] of a) sa(e, k, v); };
    const ra = (e, k) => e?.removeAttribute?.(k);
    const ha = (e, k) => Boolean(e?.hasAttribute?.(k));
    const qs = (e, s) => e?.querySelector?.(s) || null;
    const qa = (e, s) => e?.querySelectorAll?.(s) || [];
    const sp = (e, k, v) => e?.style?.setProperty?.(k, v);
    const clHas = (e, c) => Boolean(e?.[K_CL]?.contains?.(c));
    const rc = (e) => e?.getBoundingClientRect?.() || null;
    const docOf = () => (typeof document !== 'undefined' ? document : null);
    const isHid = () => docOf()?.hidden;
    const rAF = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : 0);
    const cAF = (id) => { if (id && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); };
    const mk = (tag, cls, txt) => {
      const e = docOf().createElement(tag);
      if (cls) e.className = cls;
      if (txt !== undefined) e.textContent = txt;
      return e;
    };
    const markNoTr = (el) => {
      if (!el) return el;
      sa(el, A_IG, 'true');
      const fn = G.AntigravityCodexEffortSlider?.markNoTranslate;
      if (fn) return fn(el);
      sas(el, [['data-ag-i18n-skip', '1'], ['data-ag-no-tr', '1'], ['data-no-translate', '1'], ['data-translate', 'no'], ['translate', 'no'], ['data-ag-localization-skip', 'true'], [A_NI, '']]);
      el[K_CL]?.add?.('notranslate');
      return el;
    };

    const getRootHtml = () => docOf()?.documentElement || null;
    const resolveCrystalAccentMode = (dk) => {
      const h = getRootHtml(), t = ga(h, 'data-ag-cs-accent') || 'follow';
      if (/^(mono|cobalt|iris|amber)$/.test(t)) return t;
      const p = ga(h, 'data-ag-cs-palette') || 'obsidian';
      return p === 'warm' || p === 'claude' || (!dk && p === 'obsidian' && ga(h, 'data-ag-cs-light-preset') === 'alabaster') ? 'warm' : 'default';
    };
    const isZhTw = () => /^zh[-_](?:tw|hk|mo|hant)/i.test(String(ga(getRootHtml(), 'data-ag-cs-lang') || getCfg?.()?.language || ''));
    const isEffortSliderOff = () => ga(getRootHtml(), 'data-ag-cs-effort-slider') === 'off' || ga(getRootHtml(), 'data-ag-theme-id') === 'borealis' || getCfg?.()?.effortSliderModule === 'off';
    const readRootAmbientFloat = () => {
      const r = ga(getRootHtml(), 'data-ag-cs-ambient');
      if (G.__agPrismRipple?.parseAmbientScale) return G.__agPrismRipple.parseAmbientScale(r);
      if (r == null || r === '') return 1;
      const n = Number(r);
      return !isF(n) ? 1 : n <= 0 ? 0 : n > 1 ? Math.min(1, n / 100) : n;
    };
    const isPanelRowSelected = (r) => !r ? false : ga(r, 'data-selected') === 'true' || ga(r, 'aria-checked') === 'true' || ga(r, 'data-state') === 'checked' || (ha(r, A_MS) ? ga(r, A_MS) === 'true' : clHas(r, 'text-foreground') && !clHas(r, 'text-secondary-foreground'));

    const detachSliderWake = () => {
      if (mWakeTrk && mWakeFn) try { mWakeTrk.removeEventListener('pointerdown', mWakeFn); } catch {}
      mWakeTrk = mWakeFn = null;
    };

    const EFF_ROW_SEL = '.ces-ag-effort-row:not([data-testid="orchestrator-effort-bar"])';
    const ORCH_CV_SEL = 'canvas[data-orch-crystal-canvas="true"]';

    const clearSliderPrismOverlay = (p) => {
      detachSliderWake();
      if (!p) return;
      qa(p, '.ces-ag-effort-row[data-ag-orch-p]').forEach((r) => {
        ra(r, 'data-ag-orch-p');
        const t = qs(r, '.ces-track');
        if (t) {
          t[K_CL].remove(C_OT); qa(t, ORCH_CV_SEL).forEach((c) => { if (c === mPoolCv) c.remove(); else c.remove(); });
          const k = qs(t, '.ces-knob'); k && (k.style.removeProperty('--knob-px'), k.style.removeProperty('--knob-py'));
        }
      });
    };

    const getCachedKnob = (trk) => {
      if (!trk || trk[K_IC] === false) return null;
      if (mKnob && mKnob[K_IC] !== false && (mKnob[K_PE] === trk || trk.contains?.(mKnob))) return mKnob;
      return (mKnob = qs(trk, '.ces-knob'));
    };

    const readTrackFillRatio = (t) => {
      if (!t) return 1;
      let w = t === mTrk && mTrkWidth > 4 ? mTrkWidth : 0;
      if (!(w > 4)) { w = t.clientWidth || rc(t)?.width || 220; if (t === mTrk && w > 4) mTrkWidth = w; }
      const s = t.style?.getPropertyValue?.('--ces-fill')?.trim() || '';
      if (s && w > 4) {
        const m = s.match(/calc\(\s*([0-9.]+)px\s*\+\s*\(100%\s*-\s*([0-9.]+)px\)\s*\*\s*([0-9.eE+-]+)\s*\)/);
        if (m) { const r = pF(m[1]), spv = pF(m[2]), pv = pF(m[3]); if (isF(r) && isF(spv) && isF(pv)) return clamp01((r + (w - spv) * pv) / w); }
        const px = pF(s); if (isF(px)) return clamp01(px / w);
      }
      const k = t === mTrk ? getCachedKnob(t) : qs(t, '.ces-knob');
      if (k && typeof k.offsetLeft === 'number' && k.offsetLeft > 0 && w > 4) return clamp01(k.offsetLeft / w);
      if (w > 4) { const mx = pF(ga(t, 'aria-valuemax')), nv = pF(ga(t, 'aria-valuenow')); if (isF(mx) && mx > 0 && isF(nv)) return clamp01((14 + (w - 28) * (nv / mx)) / w); }
      return 1;
    };

    let kpHot = false;
    const syncKnobPrismPointer = (cx, cy) => {
      const t = mHideLock ? mTrk : null, k = getCachedKnob(t);
      if (!k) { kpHot = false; mKnobRect = null; return; }
      const clr = () => { if (kpHot) { sp(k, '--knob-px', '-9999px'); sp(k, '--knob-py', '-9999px'); kpHot = false; } };
      if (motionReduced() || readRootAmbientFloat() <= 0.001 || !(cx > -1000 && cy > -1000)) { clr(); return; }
      const fs = t?.style?.getPropertyValue?.('--ces-fill') || '', nw = nowMs();
      let r = mKnobRect;
      if (!r || fs !== mKnobFillSig || nw - mKnobRectAt > 120) { r = rc(k); mKnobRect = r && r.width >= 4 ? r : null; mKnobRectAt = nw; mKnobFillSig = fs; }
      if (!r || r.width < 4) return;
      const lx = cx - r.left, ly = cy - r.top;
      if (Math.hypot(lx - r.width * 0.5, ly - r.height * 0.5) <= 56) { sp(k, '--knob-px', `${lx.toFixed(1)}px`); sp(k, '--knob-py', `${ly.toFixed(1)}px`); kpHot = true; } else clr();
    };

    const cancelMountRaf = () => { if (mMountRaf) { cAF(mMountRaf); mMountRaf = 0; } };
    const cancelStepRaf = () => { if (mRaf) { cAF(mRaf); mRaf = 0; } };
    const resetKnobCache = () => {
      mKnob = mKnobRect = null; mTrkWidth = mKnobRectAt = 0; mKnobFillSig = ''; mStepFillRatio = null;
    };

    const disposePool = () => {
      detachSliderWake(); cancelMountRaf(); cancelStepRaf();
      if (mInst && mInst !== mPoolInst) { try { mInst.dispose?.(); } catch {} }
      try { mPoolInst?.dispose?.(); } catch {}
      try { mPoolCv?.remove?.(); } catch {}
      if (mBar?.[K_PE]) try { mBar.remove(); } catch {}
      mPoolCv = mPoolInst = mPoolDoc = null;
      mPanel = mBar = mTrk = mCv = mInst = null;
      mRaf = mMountRaf = mLastMs = mMountedAt = 0; resetKnobCache(); mWasOrch = mHideLock = false;
      mLifecycle = 'disposed';
    };

    const stopCrystalOnPanel = (p, forceDispose = false) => {
      detachSliderWake(); cancelMountRaf(); cancelStepRaf();
      const shouldDispose = forceDispose || isDestroyed() || isEffortSliderOff();
      if (p) { clearSliderPrismOverlay(p); ra(p, A_OA); qa(p, EFF_ROW_SEL).forEach((r) => { ra(r, A_RH); ra(r, A_AH); }); }
      if (shouldDispose) {
        disposePool();
        return;
      }
      try { (mInst || mPoolInst)?.setReduceMotion?.(true); } catch {}
      if (mInst && mInst !== mPoolInst) { try { mInst.dispose?.(); } catch {} }
      try { mPoolCv?.remove?.(); } catch {}
      if (mBar?.[K_PE]) mBar.remove();
      mPanel = mBar = mTrk = mCv = mInst = null; mRaf = mMountRaf = mLastMs = mMountedAt = 0; resetKnobCache(); mWasOrch = mHideLock = false;
      mLifecycle = mPoolInst ? 'parked' : 'disposed';
    };
    const parkCrystalMount = () => {
      const p = mPanel?.[K_IC] ? mPanel : null;
      if (p) clearPanelRowGlyphs(p);
      stopCrystalOnPanel(p, false);
      clearPanelRowGlyphs();
      syncModelMenuAttrs(null);
    };
    const teardownCrystalMount = (opts) => {
      if (opts?.park === true && !isDestroyed() && !isEffortSliderOff() && !mPoolInst?.isContextLost?.()) {
        parkCrystalMount();
        return;
      }
      const p = mPanel?.[K_IC] ? mPanel : null;
      if (p) clearPanelRowGlyphs(p);
      stopCrystalOnPanel(p, true);
      clearPanelRowGlyphs();
      syncModelMenuAttrs(null);
    };

    const ORCH_LBL_RE = /\borchestrator\b|编排|调度器/i;
    const isOrchRowLbl = (e) => ORCH_LBL_RE.test(stripTranslatedEffortSuffix(readButtonLabelWithoutGlyph(e)));
    const detectPanelIsOrchestrator = (p, fb) => {
      const cs = p && qs(p, `[${A_MS}="true"]`);
      if (cs) return ga(cs, 'data-testid') === 'model-selector-orchestrator' || Boolean(qs(cs, '[data-testid="model-selector-orchestrator"]')) || isOrchRowLbl(cs);
      if (fb && typeof fb.isOrchestrator === 'boolean') return fb.isOrchestrator;
      if (p) {
        let s = qs(p, `[data-selected="true"], [aria-checked="true"], [data-state="checked"], [${A_MS}="true"]`);
        if (!s) for (const r of qa(p, '[role="menuitem"], [role="option"], button')) if (isPanelRowSelected(r)) { s = r; break; }
        if (s) return isOrchRowLbl(s);
      }
      return false;
    };

    const cSt = { prismStrength: 1 };
    const stepCrystalLoop = (now) => {
      mRaf = 0; if (isDestroyed() || !mInst || !mPanel?.[K_IC] || !mWasOrch) return;
      if (mInst.isContextLost?.()) { disposePool(); return; }
      const mg = Math.max(getMinFrameGapMs(), mInst.isMotionHot?.() === false ? 32 : 0);
      if (mg > 0 && mLastMs > 0 && now - mLastMs < mg) { if (!motionReduced() && !isHid()) mRaf = rAF(stepCrystalLoop); return; }
      const dt = mLastMs > 0 ? Math.min(0.05, Math.max(0.002, (now - mLastMs) / 1000)) : 0.016; mLastMs = now;
      mStepFillRatio = mHideLock ? readTrackFillRatio(mTrk) : -1;
      const ptr = getLastPointerPos?.(); if (ptr) syncKnobPrismPointer(ptr.x, ptr.y);
      try { mInst.step(dt); } catch {} finally { mStepFillRatio = null; }
      if (!mInst.isIdle?.() && !isHid()) mRaf = rAF(stepCrystalLoop);
    };

    const findOpenModelPanel = (d) => {
      if (!d) return null;
      const sel = '[data-testid="model-selector-panel"]';
      const one = qs(d, sel);
      if (!one && d.querySelector) return null;
      if (G.__agPrismModelSync?.findOpenPanel) return G.__agPrismModelSync.findOpenPanel(d, sel);
      const p = one || qa(d, sel)[0] || null;
      return p && p[K_IC] !== false && !p.hidden && !ha(p, 'hidden') && !ha(p, 'inert') && ga(p, A_AH) !== 'true' && ga(p, 'data-state') !== 'closed' ? p : null;
    };
    const syncModelSelectorPanel = (prim) => {
      const p = findOpenModelPanel(docOf()); syncModelMenuAttrs(p);
      if (!p) {
        if (isDestroyed() || isEffortSliderOff() || mPoolInst?.isContextLost?.()) {
          if (mPanel || mBar || mPoolInst || mPoolCv) teardownCrystalMount();
        } else if (mPanel || mBar) {
          parkCrystalMount();
        }
        return;
      }
      if (mPanel && mPanel !== p) {
        if (isDestroyed() || isEffortSliderOff() || mPoolInst?.isContextLost?.()) teardownCrystalMount();
        else parkCrystalMount();
        syncModelMenuAttrs(p);
      }
      clearPanelRowGlyphs(p);
      if (isEffortSliderOff()) { qa(p, '[data-testid="orchestrator-effort-bar"]').forEach((b) => b.remove?.()); stopCrystalOnPanel(p, true); return; }
      const isO = detectPanelIsOrchestrator(p, prim), isOT = isO && ga(p, 'data-ces-orch-tunable') === 'true', cs = qs(p, '.ces-ag-section');
      if (cs) { if (ga(cs, 'data-effort-slot') !== 'true') sa(cs, 'data-effort-slot', 'true'); qs(cs, '[role="separator"]') ? setAttrIfChanged(cs, 'data-has-sep', '1') : ha(cs, 'data-has-sep') && ra(cs, 'data-has-sep'); }
      const slot = cs || p;
      // Normal models need only row decoration; allocate the crystal controls on demand.
      if (!isO) { if (mBar || mInst) stopCrystalOnPanel(p, Boolean(mPoolInst?.isContextLost?.())); else if (mPoolInst?.isContextLost?.()) disposePool(); mPanel = p; return; }
      const curDoc = docOf();
      if (mPoolInst?.isContextLost?.() || (mPoolCv && mPoolDoc !== curDoc)) disposePool();
      const getPooledCanvas = () => {
        if (mPoolCv && mPoolDoc === curDoc) return mPoolCv;
        disposePool();
        mPoolDoc = curDoc;
        mPoolCv = mk('canvas', 'ag-cs-orch-canvas');
        sas(mPoolCv, [[A_OC, 'true'], [A_AH, 'true'], [A_OW, '1']]);
        return mPoolCv;
      };
      let bar = qs(p, '[data-testid="orchestrator-effort-bar"]');
      if (!bar) {
        bar = markNoTr(mk('div', 'ces-ag-effort-row ag-cs-orch-row'));
        sas(bar, [['data-testid', 'orchestrator-effort-bar'], [A_NI, ''], [A_OW, '1']]);
        const hd = markNoTr(mk('div', 'ces-ag-effort-head ag-cs-orch-head'));
        hd.appendChild(markNoTr(mk('span', 'ces-ag-effort-title', isZh() ? (isZhTw() ? '推理等級' : '推理等级') : 'Reasoning Effort')));
        hd.appendChild(markNoTr(mk('span', 'ces-ag-effort-value ag-cs-orch-value', 'Auto')));
        const inl = markNoTr(mk('div', 'ces-inline')), trk = mk('div', C_OT), cv = getPooledCanvas();
        sas(trk, [['role', 'status'], ['aria-label', 'Orchestrator Auto']]);
        trk.appendChild(cv); inl.appendChild(trk); bar.appendChild(hd); bar.appendChild(inl); slot.appendChild(bar);
      } else if (bar[K_PE] !== slot) slot.appendChild(bar);
      const sR = qs(p, EFF_ROW_SEL), sT = sR && qs(sR, '.ces-track'), useSP = !!(isO && isOT && sR && sT), useA = !!(isO && !useSP);
      let tT = qs(bar, '.' + C_OT), tC = qs(bar, ORCH_CV_SEL);
      if (useSP) {
        setAttrIfChanged(sR, 'data-ag-orch-p', '1'); sT[K_CL].add(C_OT);
        let c = qs(sT, ORCH_CV_SEL);
        if (!c) { c = getPooledCanvas(); sT.insertBefore(c, sT.firstChild); }
        tT = sT; tC = c;
        if (mWakeTrk !== sT) {
          detachSliderWake();
          const onW = (ev) => { mKnobRect = null; if (ev && typeof ev.clientX === 'number') syncKnobPrismPointer(ev.clientX, ev.clientY); if (!mRaf && mInst && !isHid()) { mLastMs = nowMs(); mRaf = rAF(stepCrystalLoop); } };
          try { sT.addEventListener('pointerdown', onW, { passive: true }); } catch {}
          mWakeTrk = sT; mWakeFn = onW;
        }
      } else {
        clearSliderPrismOverlay(p);
        if (tT && !tC) { tC = getPooledCanvas(); tT.appendChild(tC); }
      }
      if (mPoolInst && tC === mPoolCv && !mInst) mInst = mPoolInst;
      if (mInst && mCv && mCv !== tC) { cancelMountRaf(); cancelStepRaf(); if (mInst !== mPoolInst) { try { mInst.dispose?.(); } catch {} } mInst = null; }
      if (mTrk !== tT) resetKnobCache();
      mPanel = p; mBar = bar; mTrk = tT; mCv = tC; mHideLock = useSP;
      useA ? setAttrIfChanged(p, A_OA, '1') : ra(p, A_OA);
      const uS = String(useA), bS = String(!useA);
      qa(p, EFF_ROW_SEL).forEach((r) => { setAttrIfChanged(r, A_RH, uS); setAttrIfChanged(r, A_AH, uS); });
      const sw = isO && !mWasOrch; mWasOrch = isO;
      setAttrIfChanged(bar, A_RH, bS); setAttrIfChanged(bar, A_AH, bS);
      if (isO) {
        const kick = () => {
          if (isDestroyed() || isEffortSliderOff() || !mWasOrch || mPanel !== p || !p[K_IC] || !mCv) return;
          const red = motionReduced(), amb = readRootAmbientFloat(), core = resolveCrystalPrismCore();
          if (!mInst && mPoolInst && mCv === mPoolCv && !mPoolInst.isContextLost?.()) mInst = mPoolInst;
          if (!mInst && core?.mountCrystalPrismBar && canMountRealCanvas(mCv)) try { mInst = core.mountCrystalPrismBar(mCv, { reduceMotion: red, getState: () => { const dk = isDarkTheme(); cSt.isDark = dk; cSt.ambientIntensity = readRootAmbientFloat(); cSt.accentTone = resolveCrystalAccentMode(dk); cSt.reduceMotion = motionReduced(); cSt.hideLock = !!mHideLock; cSt.fillRatio = mStepFillRatio !== null ? mStepFillRatio : mHideLock ? readTrackFillRatio(mTrk) : -1; return cSt; } }); if (mInst && mCv === mPoolCv) mPoolInst = mInst; } catch { mInst = null; }
          if (!mInst) return;
          mLifecycle = 'mounted';
          mInst.setReduceMotion?.(red); mStepFillRatio = mHideLock ? readTrackFillRatio(mTrk) : -1;
          const ptr = getLastPointerPos?.();
          ptr && ptr.x > -1000 ? (mInst.setPointerClient(ptr.x, ptr.y), syncKnobPrismPointer(ptr.x, ptr.y)) : syncKnobPrismPointer(-9999, -9999);
          if (sw || !mMountedAt) { mMountedAt = nowMs(); if (!red && amb > 0.001) mInst.wake?.(); }
          try { mInst.step(0.016); } catch {} finally { mStepFillRatio = null; }
          if (mInst.isIdle?.() || isHid()) cancelStepRaf(); else if (!mRaf) { mLastMs = nowMs(); mRaf = rAF(stepCrystalLoop); }
        };
        if (mInst) kick(); else if (!mMountRaf) { mMountRaf = rAF(() => { mMountRaf = 0; kick(); }); if (!mMountRaf) kick(); }
      } else { cancelMountRaf(); cancelStepRaf(); }
    };

    return {
      syncModelSelectorPanel,
      teardownCrystalMount,
      parkCrystalMount,
      disposePool,
      getLifecycleState: () => mLifecycle,
      getActiveCrystalTrack: () => (mTrk && mWasOrch && mTrk[K_IC] !== false ? mTrk : null),
      setCrystalPointerClient: (x, y) => {
        syncKnobPrismPointer(x, y);
        if (mInst?.setPointerClient) {
          mInst.setPointerClient(x, y);
          if (!mRaf && mWasOrch && mPanel?.[K_IC] !== false && !motionReduced() && !isHid() && !mInst.isIdle?.()) { mLastMs = nowMs(); mRaf = rAF(stepCrystalLoop); }
        }
      },
    };
  };

  const api = { createOrchCrystalPanelController };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agOrchCrystalPanel = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
