// Ch1 Holiday Snow Enhancer (Antigravity 2.38.0): snow-coverage-aware realistic mist/dust FX, VSync dynamic pacing & mEd pointermove guard
(function (G) {
  'use strict';

  const fn = (v) => typeof v === 'function';
  const LOGIC_H = 112;
  const RIDGE_Y = 16;
  const MAX_PARTICLES = 128;
  const TYPE_COOLDOWN_MS = 85;
  const BURST_COOLDOWN_MS = 260;
  const INTERACT_WINDOW_MS = 1200;
  const IDLE_QUIESCE_MS = 2500;
  const MIN_SNOW_LOAD = 0.04;
  const POINTER_BOTTOM_ZONE_PX = 260;
  const SAMPLE_COLS = 64;
  const OVERLAY_CANVAS_SEL = '[data-testid="holiday-snow-overlay"] canvas:not(.ag-cs-snow-shed-cv),[data-testid="holiday-frost-overlay"] canvas';
  const DRAW_METHODS = ['clearRect', 'fillRect', 'strokeRect', 'drawImage', 'putImageData', 'fill', 'stroke'];

  const PRISM_RAF_RE = /__agPrism|ag-cs-|convAura|smoothCaret|ripple|mascot|snow-shed|stepShed|__agSnowShed|wakeWinBlur|prismRimCtl/i;
  const SNOW_STRONG_RE = /\b(?:holidaySnow|snowOverlay|snowRidge|flakePuffs|snowPuffs)\b/i;
  const SNOW_COMBO_A_RE = /\b(?:snowFlake|snowPuff|holidayFrost)\b/i;
  const SNOW_COMBO_B_RE = /\b(?:stepAndDraw|hasActivePuffs|snowRidge|flakePuffs|snowOverlay)\b/i;
  const PM_SNOW_HINT_RE = /holiday-snow|holidaySnow|snowRidge|hasActivePuffs|stepAndDraw|ridgeHit/i;

  const clamp01 = (v) => (Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0);
  const ZERO_COVERAGE = Object.freeze({ globalLoad: 0, localLoad: 0, heightFactor: 0, effectiveLoad: 0, burstLoad: 0, activeXs: Object.freeze([]) });

  const isSnowRafCallback = (cb, cache) => {
    if (!fn(cb)) return false;
    const hit = cache?.get(cb);
    if (hit !== undefined) return hit;
    let matched = false;
    try {
      const src = '' + cb;
      if (!PRISM_RAF_RE.test(src)) {
        matched =
          (src.includes('hasActivePuffs') && src.includes('stepAndDraw')) ||
          SNOW_STRONG_RE.test(src) ||
          (SNOW_COMBO_A_RE.test(src) && SNOW_COMBO_B_RE.test(src));
      }
    } catch { matched = false; }
    cache?.set(cb, matched);
    return matched;
  };

  const isHostSnowPointerMove = (listener, cache) => {
    if (!fn(listener)) return false;
    const hit = cache?.get(listener);
    if (hit !== undefined) return hit;
    let matched = false;
    try {
      const src = '' + listener;
      if (!PRISM_RAF_RE.test(src)) {
        const hasGbr = src.includes('getBoundingClientRect');
        const hasClientY = src.includes('clientY');
        const hasZeroBtn = /buttons\s*={2,3}\s*0|buttons\s*!={1,2}\s*0|pointerType|requestAnimationFrame/.test(src);
        matched = PM_SNOW_HINT_RE.test(src) || (hasGbr && hasClientY && hasZeroBtn);
      }
    } catch { matched = false; }
    cache?.set(listener, matched);
    return matched;
  };

  function measureSnowCoverage(overlayEl, caretRatio, customSampler) {
    if (fn(customSampler)) {
      const raw = customSampler(overlayEl, caretRatio);
      if (!raw || typeof raw !== 'object') return ZERO_COVERAGE;
      const gLoad = clamp01(Number(raw.globalLoad));
      const hFactor = clamp01(raw.heightFactor !== undefined ? Number(raw.heightFactor) : gLoad);
      const wGlobal = clamp01(gLoad * (0.15 + 0.85 * hFactor));
      const lLoad = raw.localLoad !== undefined ? clamp01(Number(raw.localLoad)) : wGlobal;
      const eff = raw.effectiveLoad !== undefined
        ? clamp01(Number(raw.effectiveLoad))
        : Math.max(lLoad * 0.55 + wGlobal * 0.45, wGlobal * 0.65);
      const burst = raw.burstLoad !== undefined ? clamp01(Number(raw.burstLoad)) : wGlobal;
      return { globalLoad: gLoad, localLoad: lLoad, heightFactor: hFactor, effectiveLoad: eff, burstLoad: burst, activeXs: Array.isArray(raw.activeXs) ? raw.activeXs : [] };
    }

    const hostCv = overlayEl?.querySelector?.('canvas') || null;
    if (!hostCv) return ZERO_COVERAGE;
    const cw = hostCv.width | 0;
    const ch = hostCv.height | 0;
    if (cw < 8 || ch < 8) return ZERO_COVERAGE;
    const hostCtx = hostCv.getContext?.('2d');
    if (!fn(hostCtx?.getImageData)) return ZERO_COVERAGE;

    // Official mEd snow ridge sits in bottom 64%..80% vertical band (e.g. y=79..99 on 124px canvas)
    const y0 = Math.max(0, Math.floor(ch * 0.64));
    const y1 = Math.min(ch, Math.max(y0 + 1, Math.ceil(ch * 0.8)));
    const bandH = y1 - y0;
    let data;
    try { data = hostCtx.getImageData(0, y0, cw, bandH)?.data; } catch { return ZERO_COVERAGE; }
    if (!data || data.length < cw * bandH * 4) return ZERO_COVERAGE;

    const hasCaret = Number.isFinite(caretRatio);
    const clampedCaret = hasCaret ? Math.max(0.05, Math.min(0.95, caretRatio)) : 0.5;
    const cols = Math.min(SAMPLE_COLS, cw);
    const yStep = bandH > 12 ? 2 : 1;
    const sampledRows = Math.max(1, Math.ceil(bandH / yStep));

    let coveredCols = 0;
    let heightSum = 0;
    let localTotal = 0;
    let localCovered = 0;
    let localHeightSum = 0;
    const activeXs = [];

    for (let c = 0; c < cols; c++) {
      const u = (c + 0.5) / cols;
      const x = Math.min(cw - 1, Math.floor(u * cw));
      let snowRows = 0;
      for (let ry = 0; ry < bandH; ry += yStep) {
        const idx = (ry * cw + x) * 4;
        if (data[idx + 3] >= 28 && data[idx] + data[idx + 1] + data[idx + 2] >= 420) snowRows += 1;
      }
      const colFrac = snowRows / sampledRows;
      if (colFrac > 0) {
        coveredCols += 1;
        heightSum += colFrac;
        activeXs.push(u);
      }
      if (hasCaret && Math.abs(u - clampedCaret) <= 0.12) {
        localTotal += 1;
        if (colFrac > 0) {
          localCovered += 1;
          localHeightSum += colFrac;
        }
      }
    }
    if (coveredCols === 0) return ZERO_COVERAGE;

    const globalLoad = coveredCols / cols;
    const heightFactor = clamp01(heightSum / coveredCols);
    const weightedGlobal = clamp01(globalLoad * (0.15 + 0.85 * heightFactor));
    const localHeight = localCovered > 0 ? clamp01(localHeightSum / localCovered) : 0;
    const localLoad = hasCaret && localTotal > 0
      ? clamp01((localCovered / localTotal) * (0.15 + 0.85 * localHeight))
      : weightedGlobal;
    const effectiveLoad = Math.max(localLoad * 0.55 + weightedGlobal * 0.45, weightedGlobal * 0.65);

    return { globalLoad, localLoad, heightFactor, effectiveLoad, burstLoad: weightedGlobal, activeXs };
  }

  function mountHolidaySnowEnhancer(o = {}) {
    const W = o.root || window;
    const D = o.doc || W.document;
    const h = D.documentElement;
    const R = Math.random;
    const cT = W.clearTimeout || clearTimeout;
    const sT = W.setTimeout || setTimeout;
    const nowMs = () => (W.performance || Date).now();
    const customSampler = fn(o.measureSnowCoverage) ? o.measureSnowCoverage : null;
    const getDomBus = fn(o.getDomBus) ? o.getDomBus : () => W.__agPrismDomBus || G.__agPrismDomBus || null;

    const sn = new Map(), cvMap = new Map(), cc = new WeakMap(), pmCache = new WeakMap(), observedRafs = new WeakSet(), sl = new Map(), pmWrappers = new Map(), pool = [];
    const mountedAt = nowMs();

    let dead = 0, ep = 0, gOn = false, winBlurred = false, domBusUnsub = null;
    let oR = 0, oC = 0, oAdd = null, oRm = null, sq = 1e8;
    let lastRunTs = 0, lastInteractAt = -1e9, lastResizeAt = -1e9, interceptedPointerMoves = 0;
    let lastStreamCheckAt = -1e9, cachedSubtreeStreaming = false, rafTickSeq = 0, activeRafTick = 0, currentRafCb = null, observedSnowRafCount = 0;
    let cv = null, ctx = null, activeShell = null, cvWidth = 0, cvDpr = 1;
    let sR = 0, prevTs = 0, lastTypeAt = 0, lastBurstAt = 0, lastSnowLoad = 0, writeCursor = 0;
    let spriteTheme = '', mistSprite = null, dustSprite = null;

    const isHardPaused = () => Boolean(D.hidden || winBlurred || h?.getAttribute?.('data-ag-cs-win-blur') === '1');
    const susp = () => Boolean(isHardPaused() || h?.getAttribute?.('data-ag-cs-motion') === 'off' || h?.getAttribute?.('data-ag-cs-perf-mode') === 'performance');
    const isIdleQuiesced = (now) => (now - Math.max(mountedAt, lastInteractAt, lastResizeAt)) > IDLE_QUIESCE_MS;
    const minInitFrames = (rec) => (rec.kind === 'frost' ? 1 : 2);
    const canIdleFreezeCanvases = (now) => {
      if (!cvMap.size || !isIdleQuiesced(now)) return false;
      for (const rec of cvMap.values()) {
        if (rec.paintCount < minInitFrames(rec) || (now - Math.max(mountedAt, lastInteractAt, rec.attachedAt, rec.lastResizeAt)) <= IDLE_QUIESCE_MS) return false;
      }
      return true;
    };

    const isStreaming = () => {
      if (h?.getAttribute?.('data-ag-cs-stream-active') === '1' || h?.getAttribute?.('data-ag-cs-thought-streaming') === '1') return true;
      if (!sn.size || !fn(D.querySelector)) return false;
      const t = nowMs();
      if (t - lastStreamCheckAt >= 400) {
        lastStreamCheckAt = t;
        try { cachedSubtreeStreaming = Boolean(D.querySelector('[data-ag-cs-thought-streaming="1"]')); } catch { cachedSubtreeStreaming = false; }
      }
      return cachedSubtreeStreaming;
    };

    const isBusyOrStreaming = () => {
      if (isStreaming() || h?.getAttribute?.('data-ag-perf-busy') === '1') return true;
      try { return Boolean(getDomBus()?.isBusy?.()); } catch { return false; }
    };

    const wakeHeldRafs = () => { if (!dead && !susp() && oR) sl.forEach((s, k) => { if (s.h) scheduleAlignedRaf(k, s); }); };
    const markInteraction = () => { lastInteractAt = nowMs(); wakeHeldRafs(); };
    const getSnowMinGapMs = (now) => (isBusyOrStreaming() ? 110 : now - lastInteractAt <= INTERACT_WINDOW_MS ? 16 : 52);

    const onVisChg = fn(o.onVisibilityChange) ? o.onVisibilityChange : null;
    const inv = () => {
      ep++;
      lastResizeAt = nowMs();
      for (const rec of cvMap.values()) { rec.lastResizeAt = lastResizeAt; rec.paintCount = 0; }
      wakeHeldRafs();
      if (!cv || !activeShell) return;
      const targetDpr = Math.min(2, Math.max(1, Number(W.devicePixelRatio) || 1));
      for (const e of sn.keys()) {
        if (e.parentElement === activeShell) {
          const w = e.getBoundingClientRect().width | 0;
          if (w >= 80 && (w !== cvWidth || targetDpr !== cvDpr)) ensureCanvas(activeShell, w);
          break;
        }
      }
    };

    const rF = (f, ownerCb = f) => oR.call(W, (ts) => {
      activeRafTick = ++rafTickSeq;
      const prevCb = currentRafCb;
      currentRafCb = ownerCb;
      try { return f(ts); } finally { currentRafCb = prevCb; activeRafTick = 0; }
    });
    const cF = (k) => oC.call(W, k);
    const armPreWake = (k, s, rem) => {
      s.t = sT(() => {
        s.t = 0;
        if (!sl.has(k)) return;
        if (susp()) s.h = 1; else scheduleAlignedRaf(k, s);
      }, Math.max(4, Math.round(rem - 8)));
    };
    const scheduleAlignedRaf = (k, s) => {
      s.h = s.t = 0;
      s.r = rF((ts) => {
        s.r = 0;
        if (!sl.has(k)) return;
        if (susp()) { s.h = 1; return; }
        const curTs = Number.isFinite(ts) && ts > 0 ? ts : nowMs();
        const rem = lastRunTs > 0 ? getSnowMinGapMs(curTs) - (curTs - lastRunTs) : 0;
        if (rem > 3) {
          if (rem >= 20) armPreWake(k, s, rem);
          else scheduleAlignedRaf(k, s);
          return;
        }
        sl.delete(k);
        lastRunTs = curTs;
        s.c(ts);
      }, s.c);
    };

    function wR(cb) {
      if (!isSnowRafCallback(cb, cc)) return rF(cb);
      const k = ++sq, s = { c: cb, h: +susp(), t: 0, r: 0 };
      sl.set(k, s);
      if (!s.h) {
        const now = nowMs(), gap = getSnowMinGapMs(now);
        const remaining = lastRunTs > 0 ? Math.max(0, gap - (now - lastRunTs)) : gap;
        if (remaining >= 20) armPreWake(k, s, remaining);
        else scheduleAlignedRaf(k, s);
      }
      return k;
    }

    function wC(k) {
      const s = sl.get(k);
      if (!s) return cF(k);
      sl.delete(k);
      if (s.t) cT(s.t);
      if (s.r) cF(s.r);
    }

    const onWinBlur = () => { winBlurred = true; syncState(); };
    const onWinFocus = () => { winBlurred = false; syncState(); };
    const onPassiveInteract = () => { if (!dead) markInteraction(); };
    const onPassiveMove = (ev) => {
      if (dead) return;
      const y = ev?.clientY;
      if (Number.isFinite(y) && y >= (Number(W.innerHeight) || 900) - POINTER_BOTTOM_ZONE_PX) markInteraction();
    };
    const optCaptureKey = (opts) => (typeof opts === 'boolean' ? (opts ? '1' : '0') : opts?.capture ? '1' : '0');

    const invokeRaw = (listener, ctx, ev) => (typeof listener === 'function' ? listener.call(ctx, ev) : listener?.handleEvent?.(ev));

    function wAdd(type, listener, opts) {
      if (type === 'pointermove' && isHostSnowPointerMove(listener, pmCache)) {
        const sig = opts && typeof opts === 'object' ? opts.signal : null;
        if (sig?.aborted) return oAdd.call(W, type, listener, opts);
        const capKey = optCaptureKey(opts);
        let byCap = pmWrappers.get(listener);
        if (!byCap) pmWrappers.set(listener, (byCap = new Map()));
        if (byCap.has(capKey)) return;
        let wasNearComposer = false;
        const once = Boolean(opts && typeof opts === 'object' && opts.once);
        const dropEntry = () => {
          const m = pmWrappers.get(listener);
          const e = m?.get(capKey);
          if (!e) return;
          m.delete(capKey);
          if (m.size === 0) pmWrappers.delete(listener);
          if (e.onAbort && e.sig?.removeEventListener) e.sig.removeEventListener('abort', e.onAbort);
        };
        const wrapped = function guardedSnowPointerMove(ev) {
          if (dead) return invokeRaw(listener, this, ev);
          if (susp()) {
            interceptedPointerMoves += 1;
            return;
          }
          const y = ev?.clientY;
          const bottomZoneTop = (Number(W.innerHeight) || 900) - POINTER_BOTTOM_ZONE_PX;
          if (Number.isFinite(y) && y < bottomZoneTop) {
            if (!wasNearComposer) {
              interceptedPointerMoves += 1;
              return;
            }
            wasNearComposer = false;
            if (once) dropEntry();
            return invokeRaw(listener, this, ev);
          }
          wasNearComposer = true;
          markInteraction();
          if (once) dropEntry();
          return invokeRaw(listener, this, ev);
        };
        const entry = { wrapped, opts, sig, onAbort: null };
        if (sig?.addEventListener) {
          entry.onAbort = () => {
            dropEntry();
            oRm?.call(W, type, wrapped, opts);
          };
          sig.addEventListener('abort', entry.onAbort, { once: true });
        }
        byCap.set(capKey, entry);
        return oAdd.call(W, type, wrapped, opts);
      }
      return oAdd.call(W, type, listener, opts);
    }

    function wRm(type, listener, opts) {
      if (type === 'pointermove') {
        const byCap = pmWrappers.get(listener);
        const capKey = byCap ? optCaptureKey(opts) : '';
        const entry = byCap?.get(capKey);
        if (entry) {
          byCap.delete(capKey);
          if (byCap.size === 0) pmWrappers.delete(listener);
          if (entry.onAbort && entry.sig?.removeEventListener) entry.sig.removeEventListener('abort', entry.onAbort);
          return oRm.call(W, type, entry.wrapped, opts);
        }
      }
      return oRm.call(W, type, listener, opts);
    }

    const bindGuardListeners = (wFn, dFn) => {
      const cap = { capture: true, passive: true };
      if (wFn) {
        for (const t of ['scroll', 'resize', 'ag-prism-composer-geom-dirty']) wFn.call(W, t, inv, cap);
        wFn.call(W, 'blur', onWinBlur); wFn.call(W, 'focus', onWinFocus);
      }
      if (fn(dFn)) { for (const t of ['keydown', 'pointerdown']) dFn.call(D, t, onPassiveInteract, cap); dFn.call(D, 'pointermove', onPassiveMove, cap); }
    };

    const guard = (on) => {
      if (on === gOn) return;
      gOn = on;
      if (on) {
        if (fn(W.addEventListener) && fn(W.removeEventListener)) {
          oAdd = W.addEventListener; oRm = W.removeEventListener;
          bindGuardListeners(oAdd, D.addEventListener);
          W.addEventListener = wAdd; W.removeEventListener = wRm;
        }
        if (fn(W.requestAnimationFrame) && fn(W.cancelAnimationFrame)) {
          oR = W.requestAnimationFrame; oC = W.cancelAnimationFrame;
          W.requestAnimationFrame = wR; W.cancelAnimationFrame = wC;
        }
        return;
      }
      clr();
      if (oAdd && oRm) {
        if (W.addEventListener === wAdd) W.addEventListener = oAdd;
        if (W.removeEventListener === wRm) W.removeEventListener = oRm;
        bindGuardListeners(oRm, D.removeEventListener);
        pmWrappers.forEach((byCap, listener) => {
          byCap.forEach((entry) => {
            if (entry.onAbort && entry.sig?.removeEventListener) entry.sig.removeEventListener('abort', entry.onAbort);
            oRm.call(W, 'pointermove', entry.wrapped, entry.opts);
            if (!entry.sig?.aborted) oAdd.call(W, 'pointermove', listener, entry.opts);
          });
        });
        pmWrappers.clear();
        oAdd = oRm = null;
      }
      if (oR) {
        if (W.requestAnimationFrame === wR) W.requestAnimationFrame = oR;
        if (W.cancelAnimationFrame === wC) W.cancelAnimationFrame = oC;
        sl.forEach((s) => {
          if (s.t) cT(s.t);
          if (s.r) cF(s.r);
          rF(s.c);
        });
        sl.clear();
        oR = oC = 0;
        lastRunTs = 0;
        winBlurred = false;
      }
    };

    const isOverlayVisible = (el) => {
      if (!el || el.isConnected === false) return false;
      for (let cur = el; cur && cur.nodeType === 1; cur = cur.parentElement) {
        if (cur.hidden || cur.getAttribute?.('aria-hidden') === 'true') return false;
        const st = cur.style;
        if (st && (st.display === 'none' || st.visibility === 'hidden' || String(st.opacity) === '0')) return false;
        if (fn(W.getComputedStyle)) {
          try {
            const cs = W.getComputedStyle(cur);
            if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)) return false;
          } catch {}
        }
        if (cur === D.body || cur === h) break;
      }
      return true;
    };

    const unwrap = (el, r) => {
      r.o?.disconnect(); r.ls?.clear(); r.mo?.disconnect();
      if (r.w) el.getBoundingClientRect = r.f;
      else delete el.getBoundingClientRect;
      sn.delete(el);
    };

    const resolveCanvasKind = (canvas) => {
      for (let cur = canvas, steps = 0; cur && steps < 8; cur = cur.parentElement, steps++) {
        if (cur.getAttribute?.('data-testid') === 'holiday-frost-overlay') return 'frost';
      }
      return 'snow';
    };
    const shouldAllowHostCanvasPaint = (rec, now) => {
      if (dead) return true;
      if (isHardPaused()) return false;
      if (susp()) return rec.kind === 'frost' && rec.paintCount === 0;
      if (rec.paintCount < minInitFrames(rec)) return true;
      const lastAct = Math.max(mountedAt, lastInteractAt, rec.attachedAt, rec.lastResizeAt);
      if (now - lastAct > IDLE_QUIESCE_MS) return false;
      const minGap = getSnowMinGapMs(now);
      return !(rec.lastPaintAt > 0 && now - rec.lastPaintAt < minGap - 3);
    };
    const unwrapCtx = (rec) => {
      if (!rec.ctx || !rec.origMethods) return;
      rec.origMethods.forEach((orig, m) => {
        if (orig.hasOwn && orig.desc) Object.defineProperty(rec.ctx, m, orig.desc);
        else delete rec.ctx[m];
      });
      rec.ctx = null;
      rec.origMethods = null;
    };
    const wrapCtx = (rec, ctxObj) => {
      if (!ctxObj || typeof ctxObj !== 'object' || rec.ctx === ctxObj) return;
      unwrapCtx(rec);
      rec.ctx = ctxObj;
      rec.origMethods = new Map();
      for (const m of DRAW_METHODS) {
        const origFn = ctxObj[m];
        if (!fn(origFn)) continue;
        rec.origMethods.set(m, { hasOwn: Object.hasOwn(ctxObj, m), desc: Object.getOwnPropertyDescriptor(ctxObj, m) });
        ctxObj[m] = function guardedHostCanvasDraw(...args) {
          if (dead) return origFn.apply(this, args);
          const tid = activeRafTick || 0;
          if (!tid) return origFn.apply(this, args);
          if (currentRafCb && !observedRafs.has(currentRafCb)) { observedRafs.add(currentRafCb); observedSnowRafCount += 1; }
          const now = nowMs();
          if (rec.lastTickId !== tid) {
            rec.lastTickId = tid;
            rec.skipThisTick = !shouldAllowHostCanvasPaint(rec, now);
            if (rec.skipThisTick) rec.skippedFrames += 1; else { rec.paintCount += 1; rec.lastPaintAt = now; }
          }
          if (rec.skipThisTick) return;
          return origFn.apply(this, args);
        };
      }
    };
    const unwrapHostCanvas = (canvas, rec) => {
      rec.ro?.disconnect();
      unwrapCtx(rec);
      if (rec.hasOwnGetCtx && rec.getCtxDesc) Object.defineProperty(canvas, 'getContext', rec.getCtxDesc);
      else if (!rec.hasOwnGetCtx) delete canvas.getContext;
      cvMap.delete(canvas);
    };
    const wrapHostCanvas = (canvas) => {
      if (!canvas || canvas.isConnected === false) return;
      const existing = cvMap.get(canvas);
      if (existing) {
        existing.kind = resolveCanvasKind(canvas);
        if ((canvas.width | 0) !== existing.lastW || (canvas.height | 0) !== existing.lastH) {
          existing.lastW = canvas.width | 0; existing.lastH = canvas.height | 0;
          existing.paintCount = 0; existing.lastResizeAt = nowMs();
        }
        return;
      }
      const origGetCtx = canvas.getContext;
      const rec = {
        kind: resolveCanvasKind(canvas), ctx: null, origMethods: null, ro: null,
        hasOwnGetCtx: Object.hasOwn(canvas, 'getContext'),
        getCtxDesc: Object.getOwnPropertyDescriptor(canvas, 'getContext'),
        origGetCtx, attachedAt: nowMs(), lastResizeAt: -1e9, lastPaintAt: 0,
        lastTickId: -1, skipThisTick: false, paintCount: 0, skippedFrames: 0,
        lastW: canvas.width | 0, lastH: canvas.height | 0,
      };
      if (fn(origGetCtx)) {
        canvas.getContext = function guardedSnowGetContext(type) {
          const out = origGetCtx.apply(this, arguments);
          if (type === '2d' && out && !dead) wrapCtx(rec, out);
          return out;
        };
      }
      if (fn(W.ResizeObserver)) {
        try {
          rec.ro = new W.ResizeObserver(() => {
            if (dead) return;
            rec.lastResizeAt = lastResizeAt = nowMs();
            rec.paintCount = 0;
            inv();
          });
          rec.ro.observe(canvas);
        } catch {}
      }
      cvMap.set(canvas, rec);
    };
    const syncCanvases = () => {
      const list = !dead && fn(D.querySelectorAll) ? D.querySelectorAll(OVERLAY_CANVAS_SEL) : null;
      const curSet = new Set(list || []);
      for (const [cEl, rec] of cvMap) if (!curSet.has(cEl) || cEl.isConnected === false) unwrapHostCanvas(cEl, rec);
      for (const cEl of curSet) wrapHostCanvas(cEl);
    };
    const obsLay = (el, r) => {
      if (!r.o) return;
      const cand = new Set([el, el.parentElement]);
      try { cand.add(el.closest?.('[data-tiling-pane]')); cand.add(el.closest?.('[data-testid="conversation-view"]')); } catch {}
      try { D.querySelectorAll?.('[data-testid="sidebar-split"]>div:first-child,[data-testid="aux-pane-split"],.agy-sheet')?.forEach((c) => cand.add(c)); } catch {}
      const next = new Set();
      for (const c of cand) if (c && c.isConnected !== false) next.add(c);
      if (r.ls) for (const old of r.ls) if (!next.has(old)) { try { r.o.unobserve?.(old); } catch {} }
      for (const c of next) if (!r.ls?.has(c)) { try { r.o.observe(c); } catch {} }
      r.ls = next;
    };
    const syncOverlays = () => {
      if (dead) return;
      const nl = D.querySelectorAll?.('[data-testid="holiday-snow-overlay"]');
      if (nl) {
        const cur = new Set(nl);
        for (const [el, r] of sn) if (!cur.has(el) || el.isConnected === false) unwrap(el, r);
        for (const el of cur) {
          if (sn.has(el)) { obsLay(el, sn.get(el)); continue; }
          const g = el.getBoundingClientRect;
          if (!fn(g)) continue;
          const r = { f: g, w: Object.hasOwn(el, 'getBoundingClientRect'), o: null, mo: null, ls: null };
          el.getBoundingClientRect = function () { return r.b && r.e === ep ? r.b : ((r.e = ep), (r.b = r.f.call(this))); };
          if (fn(W.ResizeObserver)) { r.o = new W.ResizeObserver(inv); obsLay(el, r); }
          if (onVisChg && fn(W.MutationObserver)) {
            try { r.mo = new W.MutationObserver(() => { if (!dead) onVisChg(); }); r.mo.observe(el, { attributes: true, attributeFilter: ['style', 'class', 'hidden', 'aria-hidden'] }); } catch {}
          }
          sn.set(el, r);
        }
      }
      syncCanvases();
      guard(sn.size > 0 || cvMap.size > 0);
    };

    const clr = () => {
      if (sR) { if (oC) cF(sR); sR = 0; }
      if (cv) { cv.remove?.(); cv = null; }
      ctx = activeShell = null; cvWidth = prevTs = writeCursor = 0; pool.length = 0;
    };

    const bakeRadialSprite = (size, stops) => {
      const c = D.createElement?.('canvas');
      if (!c) return null;
      c.width = size; c.height = size;
      const c2 = c.getContext?.('2d');
      if (c2 && fn(c2.createRadialGradient) && fn(c2.fillRect)) {
        const half = size / 2, g = c2.createRadialGradient(half, half, 0, half, half, half);
        for (const [pos, col] of stops) g.addColorStop(pos, col);
        c2.fillStyle = g; c2.fillRect(0, 0, size, size);
      }
      return c;
    };

    const ensureSprites = (isLight) => {
      const key = isLight ? 'light' : 'dark';
      if (spriteTheme === key && mistSprite && dustSprite) return;
      spriteTheme = key;
      mistSprite = bakeRadialSprite(32, isLight
        ? [[0, 'rgba(148,184,220,0.92)'], [0.28, 'rgba(164,196,228,0.62)'], [0.58, 'rgba(176,204,232,0.22)'], [0.82, 'rgba(186,212,236,0.05)'], [1, 'rgba(186,212,236,0)']]
        : [[0, 'rgba(238,246,255,0.92)'], [0.28, 'rgba(220,236,255,0.58)'], [0.58, 'rgba(206,228,252,0.20)'], [0.82, 'rgba(196,222,250,0.05)'], [1, 'rgba(196,222,250,0)']]);
      dustSprite = bakeRadialSprite(12, isLight
        ? [[0, 'rgba(138,176,214,0.95)'], [0.45, 'rgba(156,190,224,0.45)'], [1, 'rgba(156,190,224,0)']]
        : [[0, 'rgba(244,249,255,0.96)'], [0.45, 'rgba(220,236,255,0.46)'], [1, 'rgba(220,236,255,0)']]);
    };

    const pushParticle = (p) => { if (pool.length < MAX_PARTICLES) pool.push(p); else { pool[writeCursor] = p; writeCursor = (writeCursor + 1) % MAX_PARTICLES; } };

    const pickSnowX = (w, isType, caretRatio, activeXs) => {
      const pad = 12, clampX = (x) => Math.max(pad, Math.min(w - pad, x));
      const hasCaret = isType && Number.isFinite(caretRatio), targetU = hasCaret ? Math.max(0.05, Math.min(0.95, caretRatio)) : 0.5;
      if (activeXs && activeXs.length > 0) {
        let candidates = activeXs;
        if (hasCaret && R() < 0.8) { const near = activeXs.filter((u) => Math.abs(u - targetU) <= 0.16); if (near.length > 0) candidates = near; }
        const u = candidates[(R() * candidates.length) | 0];
        return clampX(u * w + (R() - 0.5) * (w / SAMPLE_COLS) * 1.6);
      }
      if (hasCaret && R() < 0.78) return clampX(targetU * w + (R() + R() - 1) * 90);
      return pad + R() * Math.max(20, w - pad * 2);
    };

    const spawnParticles = (w, isType, caretRatio, cov) => {
      const load = isType ? cov.effectiveLoad : cov.burstLoad, norm = clamp01((load - MIN_SNOW_LOAD) / (1 - MIN_SNOW_LOAD)), activeXs = cov.activeXs;
      let mistCount, dustCount, flakeCount;
      if (isType) {
        if (load < 0.3) { mistCount = 2 + Math.round(norm * 5); dustCount = 3 + Math.round(norm * 8); flakeCount = 0; }
        else if (load < 0.65) { const mid = (load - 0.3) / 0.35; mistCount = 4 + Math.round(mid * 4); dustCount = 6 + Math.round(mid * 6); flakeCount = 1 + (mid > 0.5 ? 1 : 0); }
        else { const hi = Math.min(1, (load - 0.65) / 0.35); mistCount = 7 + Math.round(hi * 5); dustCount = 10 + Math.round(hi * 6); flakeCount = 2 + Math.round(hi * 2); }
      } else {
        mistCount = Math.max(6, Math.round(6 + norm * 24)); dustCount = Math.max(10, Math.round(10 + norm * 34)); flakeCount = load >= 0.3 ? Math.round(3 + norm * 7) : 0;
      }
      const spreadScale = 0.72 + norm * 0.55, sizeScale = 0.8 + norm * 0.55, mistBaseAlpha = 0.055 + norm * 0.115;
      const emitLayer = (count, kind, make) => { for (let i = 0; i < count; i++) pushParticle({ x: pickSnowX(w, isType, caretRatio, activeXs), kind, age: 0, phase: R() * 6.283, ...make() }); };
      emitLayer(mistCount, 0, () => ({ y: RIDGE_Y + (R() - 0.5) * 4, vx: (R() - 0.5) * 34 * spreadScale, vy: -6 + R() * 20, r: (10 + R() * 10) * sizeScale, alpha: mistBaseAlpha * (0.78 + R() * 0.42), life: 0.52 + R() * 0.28, sway: 6 + R() * 8, freq: 2.8 + R() * 2.2, drag: 1.9 + R() * 0.7, g: 18 + R() * 24 }));
      emitLayer(dustCount, 1, () => ({ y: RIDGE_Y + (R() - 0.5) * 4, vx: (R() - 0.5) * 58 * spreadScale, vy: -8 + R() * 26, r: 0.6 + R() * 0.8, alpha: 0.32 + norm * 0.34 + R() * 0.18, life: 0.46 + R() * 0.32, sway: 8 + R() * 10, freq: 4.2 + R() * 3.3, drag: 2.2 + R() * 1.2, g: 35 + R() * 40 }));
      emitLayer(flakeCount, 2, () => ({ y: RIDGE_Y + (R() - 0.5) * 3, vx: (R() - 0.5) * 42 * spreadScale, vy: -12 + R() * 28, r: 1.4 + R() * 0.7, alpha: 0.45 + norm * 0.32 + R() * 0.12, life: 0.52 + R() * 0.3, sway: 10 + R() * 10, freq: 4.0 + R() * 2.6, drag: 1.6 + R() * 0.7, g: 55 + R() * 40 }));
    };

    const stepShed = (ts) => {
      sR = 0;
      if (dead || susp() || !oR || !cv || !ctx || cv.isConnected === false) return clr();
      const dt = prevTs ? Math.min(0.05, Math.max(0.004, (ts - prevTs) / 1000)) : 0.016;
      prevTs = ts;
      if (fn(ctx.setTransform)) ctx.setTransform(cvDpr, 0, 0, cvDpr, 0, 0);
      ctx.clearRect(0, 0, cvWidth, LOGIC_H);
      const isLight = h?.getAttribute?.('data-ag-cs-theme') === 'light';
      ensureSprites(isLight);
      const canDrawImg = fn(ctx.drawImage) && mistSprite && dustSprite;
      let writeIdx = 0;
      for (let i = 0; i < pool.length; i++) {
        const p = pool[i];
        p.age += dt;
        if (p.age >= p.life) continue;
        const damp = Math.exp(-p.drag * dt);
        p.vx *= damp; p.vy = p.vy * damp + p.g * dt;
        const swayVx = p.sway ? Math.sin(p.age * p.freq + p.phase) * p.sway : 0;
        p.x += (p.vx + swayVx) * dt; p.y += p.vy * dt;
        if (p.y > LOGIC_H + 24 || p.x < -32 || p.x > cvWidth + 32) continue;
        const progress = p.age / p.life, rem = 1 - progress, fadeIn = p.age < 0.06 ? p.age / 0.06 : 1, a = p.alpha * fadeIn * rem * rem;
        if (a > 0.005) {
          ctx.globalAlpha = a;
          if (canDrawImg) {
            const isMist = p.kind === 0, rad = isMist ? p.r * (0.7 + 0.9 * progress) : p.r * (p.kind === 2 ? 2.1 : 1.9);
            ctx.drawImage(isMist ? mistSprite : dustSprite, p.x - rad, p.y - rad, rad * 2, rad * 2);
          } else if (fn(ctx.beginPath) && fn(ctx.arc) && fn(ctx.fill)) {
            ctx.fillStyle = isLight ? '#94b8dc' : '#dcecff'; ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === 0 ? p.r * 0.4 : p.r, 0, 6.2832); ctx.fill();
          }
        }
        pool[writeIdx++] = p;
      }
      pool.length = writeIdx;
      if (writeCursor >= pool.length) writeCursor = 0;
      if (pool.length === 0) return clr();
      sR = rF(stepShed);
    };

    const ensureCanvas = (sh, w) => {
      const nextDpr = Math.min(Math.max(Number(W.devicePixelRatio) || 1, 1), 2);
      if (cv && ctx && activeShell === sh && cv.isConnected !== false) {
        if (cvWidth !== w || cvDpr !== nextDpr) {
          cvWidth = w; cvDpr = nextDpr; cv.width = Math.round(w * nextDpr); cv.height = Math.round(LOGIC_H * nextDpr);
          if (!fn(ctx.setTransform) && nextDpr !== 1) ctx.scale?.(nextDpr, nextDpr);
        }
        return true;
      }
      if (cv) { cv.remove?.(); cv = ctx = null; }
      const c = D.createElement('canvas'), c2 = c?.getContext?.('2d');
      if (!c2) return false;
      c.className = 'ag-cs-snow-shed-cv'; c.width = Math.round(w * nextDpr); c.height = Math.round(LOGIC_H * nextDpr);
      if (!fn(c2.setTransform) && nextDpr !== 1) c2.scale?.(nextDpr, nextDpr);
      sh.appendChild(c); cv = c; ctx = c2; activeShell = sh; cvWidth = w; cvDpr = nextDpr;
      return true;
    };

    const nodeContains = (parent, child) => {
      if (!parent || !child) return false;
      if (fn(parent.contains)) return parent.contains(child);
      for (let cur = child; cur; cur = cur.parentElement || cur.parentNode) if (cur === parent) return true;
      return false;
    };

    const triggerShed = (sc, opts = null) => {
      const now = nowMs();
      const isType = Boolean(opts && opts.mode === 'type');
      if (dead || susp() || !sn.size || !oR) return false;
      if (isType ? now - lastTypeAt < TYPE_COOLDOWN_MS : now - lastBurstAt < BURST_COOLDOWN_MS) return false;

      let el = null;
      for (const e of sn.keys()) {
        if (!isOverlayVisible(e)) continue;
        if (!sc || nodeContains(e.parentElement, sc)) { el = e; break; }
      }
      const sh = el?.parentElement;
      if (!el || !sh) return false;

      // Sample real host snow accumulation (< 0.05ms, only on trigger; 0 snow => strict 0 FX / 0 DOM / 0 rAF)
      const cov = measureSnowCoverage(el, opts?.caretRatio, customSampler);
      const load = isType ? cov.effectiveLoad : cov.burstLoad;
      lastSnowLoad = load;
      if (load < MIN_SNOW_LOAD) return false;

      const w = el.getBoundingClientRect().width | 0;
      if (w < 80 || !ensureCanvas(sh, w)) return false;

      markInteraction();
      if (isType) lastTypeAt = now;
      else lastBurstAt = now;

      spawnParticles(w, isType, opts?.caretRatio, cov);
      if (!sR) {
        prevTs = 0;
        sR = rF(stepShed);
      }
      return true;
    };

    const triggerTypingShed = (sc, opts = null) => triggerShed(sc, { ...(opts || {}), mode: 'type' });

    const syncState = () => {
      if (dead) return;
      lastStreamCheckAt = -1e9;
      syncCanvases();
      if (susp()) clr(); else if (oR) sl.forEach((s, k) => { if (s.h) scheduleAlignedRaf(k, s); });
    };

    const bus = getDomBus();
    if (fn(bus?.subscribe)) {
      try {
        domBusUnsub = bus.subscribe('holiday-snow-enhancer', () => { if (!dead) syncOverlays(); }, {
          doc: D, win: W, priority: 'low', throttleMs: 120,
          observeOptions: { childList: true, subtree: true, attributes: true, attributeFilter: ['data-testid'] },
        });
      } catch { domBusUnsub = null; }
    }
    syncOverlays();
    return {
      syncState, syncOverlays, invalidateRects: inv, markInteraction, triggerShed, triggerTypingShed,
      getStatus: () => {
        let held = 0, skippedCanvasFrames = 0;
        sl.forEach((s) => (held += s.h));
        cvMap.forEach((rec) => { skippedCanvasFrames += rec.skippedFrames; });
        return {
          status: dead ? 'destroyed' : 'active', wrappedOverlays: sn.size, wrappedCanvases: cvMap.size,
          rafGuarded: !!oR, pointerGuarded: !!oAdd, heldSlots: held, shedActive: !!cv,
          particleCount: pool.length, snowLoad: lastSnowLoad, minGapMs: getSnowMinGapMs(nowMs()),
          streamingThrottled: isBusyOrStreaming(), interceptedPointerMoves,
          idleQuiesced: canIdleFreezeCanvases(nowMs()), observedSnowRafCount, skippedCanvasFrames,
        };
      },
      destroy: () => {
        if (dead) return;
        dead = 1; clr();
        try { domBusUnsub?.(); } catch {}
        domBusUnsub = null;
        sn.forEach((r, e) => unwrap(e, r));
        [...cvMap.entries()].forEach(([cEl, rec]) => unwrapHostCanvas(cEl, rec));
        guard(0); mistSprite = dustSprite = null;
      },
    };
  }

  const api = { isSnowRafCallback, isHostSnowPointerMove, measureSnowCoverage, mountHolidaySnowEnhancer };
  typeof module < 'u' && (module.exports = api);
  G.__agPrismSnowEnhancerFactory = api;
})(globalThis);
