// Conv Aura Controller
(function (root) {
  'use strict';
  const M = Math, mx = M.max, mn = M.min, ab = M.abs, sn = M.sin, pw = M.pow, rd = M.round, PI = M.PI, G = root || (typeof globalThis !== 'undefined' ? globalThis : window);
  if (!G) return;
  let U;
  const getD = () => (typeof document !== 'undefined' ? document : null), isF = (v) => typeof v === 'function', fx = (n) => +n.toFixed(4), clR = (v) => mx(.08, mn(.98, fx(v)));

  const CONV_AURA_HEIGHT_RATIO = 0.32, START_MS = 1150, COMP_MS = 1400, IDLE_MS = 1200, DEC_MS = 1600, DEC_CLR_MS = 400;
  const ERR_MS = 900, LONG_TH_MS = 15000, LONG_C_MS = 1200, FOC_MS = 600, LIFT_MS = 720;
  const scaleConvReach = (r) => clR(r / CONV_AURA_HEIGHT_RATIO);
  const clamp01 = (v, fb = 1) => { const n = Number(v); return Number.isFinite(n) ? mx(0, mn(1, n)) : fb; };
  const CONV_PERF_GLOW_SCALE = 0.5, T = (f) => { try { return f(); } catch {} };
  const PH_A = 'data-aura-phase', SL_A = 'data-aura-sleep';
  function visEl(el, syncVis = false) {
    if (!el || el.hidden === true || el.isConnected === false || el.getAttribute?.('aria-hidden') === 'true') return false;
    const off = el.getAttribute?.('data-ag-offscreen'), st = el.style;
    if ((off != null && off !== '0' && off !== 'false') || (st && (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0'))) return false;
    if (el.closest?.('[hidden], .hidden, [aria-hidden="true"], [data-ag-offscreen="1"]') || (G.__agDomBus || G.__agPrismDomBus)?.isSkipped?.(el)) return false;
    return !syncVis || !el.checkVisibility || !!(el.checkVisibility());
  }

  const mkSc = () => (isF(G.WeakMap) ? new WeakMap() : new Map()), runCache = mkSc(), decCache = mkSc();
  let cacheEpoch = 1, cachedErrorAt = -1;
  const seenErrorNodes = isF(G.WeakSet) ? new WeakSet() : null;
  const wantSyncVis = (a) => a === 'sync' || !!(a && typeof a === 'object' && a.syncVis === true);
  const readNowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());

  const RUNNING_SEL =
    '[data-testid="input-cancel-button"], [data-testid="stop-button"], [data-testid="cancel-button"], [data-testid="agent-loading"], [data-testid="thinking-collapsible-trigger"][data-op-thought-state="streaming"]';
  const DECISION_SEL = '[data-testid="interaction-takeover-card"], [data-testid="side-question-panel"]';
  const SUBAGENT_SEL =
    '[data-testid="subagent-tab-conversation"], [data-testid="side-question-tab-content"], [data-testid="side-question-tab-conversation"]';
  const CV_SEL = '[data-testid="conversation-view"]';

  const oneCv = (d) => { const a = isF(d?.querySelectorAll) ? d.querySelectorAll(CV_SEL) : null; return !a || a.length <= 1; };
  function inSc(el, sc) {
    const d = getD();
    if (!el) return false;
    if (!sc || sc === d || el === sc || (isF(sc.contains) && sc.contains(el))) return true;
    const ow = el.closest?.(CV_SEL);
    return ow ? ow === sc : oneCv(d);
  }

  function qInd(sc, sel, sv) {
    for (const n of sc.querySelectorAll(sel)) if (!n.closest?.(SUBAGENT_SEL) && visEl(n, sv)) return n;
    const d = getD();
    if (sc !== d && isF(d?.querySelectorAll)) {
      const one = oneCv(d);
      for (const n of d.querySelectorAll(sel)) {
        if (n.closest?.(SUBAGENT_SEL)) continue;
        const ow = n.closest?.(CV_SEL);
        if ((ow ? ow === sc : one) && visEl(n, sv)) return n;
      }
    }
    return null;
  }

  function qCache(cache, sel, syncOpt, scopeEl) {
    const d = getD();
    if (!d) return false;
    const sc = isF(scopeEl?.querySelectorAll) ? scopeEl : d, sv = wantSyncVis(syncOpt), now = readNowMs(), cur = cache.get(sc);
    if (cur && cur.ep === cacheEpoch && cur.at >= 0 && ab(now - cur.at) < 200 && (!sv || cur.sync)) return cur.val;
    const ce = cur?.el;
    if (ce && ce.isConnected === true && typeof ce.nodeType === 'number' && isF(ce.matches) && ce.matches(sel) && !ce.closest?.(SUBAGENT_SEL) && inSc(ce, sc) && visEl(ce, sv)) {
      cur.ep = cacheEpoch; cur.val = true; cur.at = now; cur.sync = sv;
      return true;
    }
    const el = qInd(sc, sel, sv), val = !!el;
    cache.set(sc, { ep: cacheEpoch, val, at: now, el, sync: sv });
    return val;
  }

  function isConvRunning(syncOpt = false, scopeEl = null) { return qCache(runCache, RUNNING_SEL, syncOpt, scopeEl); }
  function isAwaitingDecision(syncOpt = false, scopeEl = null) { return qCache(decCache, DECISION_SEL, syncOpt, scopeEl); }

  function popErr(convView) {
    const d = getD();
    if (!seenErrorNodes || !d) return false;
    const now = readNowMs();
    if (cachedErrorAt >= 0 && ab(now - cachedErrorAt) < 240) return false;
    cachedErrorAt = now;
    const sc = convView || d;
    if (!isF(sc.querySelectorAll)) return false;
    let hit = false;
    for (const n of sc.querySelectorAll('.ag-cs-thinking-spark[data-state="error"], [data-testid="agent-error"], [role="alert"][data-error="true"]')) {
      if (!n.closest?.(SUBAGENT_SEL) && !seenErrorNodes.has(n) && visEl(n)) { seenErrorNodes.add(n); hit = true; }
    }
    return hit;
  }

  const OPTICS_BUF = { strength: 0, reach: 0.5, prism: 0, surge: 0, speed: 0, semantic: 'none', frameMs: 110 };
  const DRAW_EXTRA_BUF = { reach: 0.5, prism: 0, surge: 0, speed: 0, semantic: 'none', ambientIntensity: 1, still: false, spectrum: undefined, wpPalette: null, wpPaletteKey: '', conv: true };

  function fillOptics(out, strength, reach, prism, surge, speed, semantic, frameMs) {
    out.strength = strength; out.reach = reach; out.prism = prism; out.surge = surge;
    out.speed = speed; out.semantic = semantic; out.frameMs = frameMs;
    return out;
  }

  const DA_V = [.7, .82, .94, .92, .98, .265, .298], DA_B = [.52, .63, .76, .86, .93, .23, .26], DA_S = [.34, .44, .58, .76, .84, .195, .222], DA_FL = [0, .64, 0, 0, .7, 0, .22];
  const gDa = (d, a) => (d ? (a === 'vivid' ? DA_V : a === 'balanced' ? DA_B : DA_S) : 0);
  const sm01 = (a, b, x) => { const t = clamp01((x - a) / (b - a), 0); return t * t * (3 - 2 * t); };

  function computeConvAuraOptics(phase, phaseAt, now, dark, wasRunning, out = {}, da = 'subtle') {
    const dt = gDa(dark, da), d = dark;
    const iS = dt ? dt[0] : .52, rB = dt ? dt[1] : .64, pS = dt ? dt[2] : .78;
    const iP = dt ? dt[3] : .26, rP = dt ? dt[4] : .7, iR = dt ? dt[5] : .16, rR = dt ? dt[6] : .22;
    const prog = (ms) => { const v = (now - phaseAt) / ms; return v < 0 ? 0 : v > 1 ? 1 : v; };
    const ep = (ms, p2) => 1 - pw(1 - prog(ms), p2);
    const f = (s, r, p, u, v, m, ms) => fillOptics(out, s, scaleConvReach(r), p, u, v, m, ms);
    if (phase === 'start') {
      const p = prog(START_MS), s = sn(p * PI), c = p > .5 && wasRunning, eS = c ? rB : iS, eR = c ? rR : iR, eP = c ? rP : iP, sE = pw(p, 2.4), eV = wasRunning ? 1.45 : .72;
      return f(eS + (pS - eS) * s, eR + (.26 - eR) * s, eP + (.74 - eP) * s, fx(.5 * (1 - .32 * sE)), fx(1.95 - (1.95 - eV) * sE), 'none', 22);
    }
    if (phase === 'running') return f(rB + (d ? .035 : .045) * sn(now * .0021), rR, rP, .025 * (1 + sn(now * .0016)), 1.45, 'none', 32);
    if (phase === 'awaiting-decision') {
      const p = prog(DEC_MS), wv = p < 1 ? sn(p * PI * 2) * (1 - .35 * p) : 0, bH = d ? .22 : .42;
      return f(mx(.08, bH + (d ? .045 : .065) * wv), .18 + .025 * mx(0, wv), .32, p < 1 ? fx(.12 * wv) : 0, p < 1 ? .85 : 0, 'awaiting-decision', 36);
    }
    if (phase === 'decision-clear') { const e = ep(DEC_CLR_MS, 2); return f((d ? .22 : .42) * (1 - e), .18 - .04 * e, .24 * (1 - e), -.14 * (1 - e), .65 * (1 - e), 'awaiting-decision', 28); }
    if (phase === 'error-halted') { const e = ep(ERR_MS, 2.2); return f((d ? .26 : .46) * (1 - e), .21 - .09 * e, .36 * (1 - e), fx(-.44 * (1 - e)), .9 * (1 - .6 * e), 'error-halted', 28); }
    if (phase === 'long-task-complete') {
      const e = ep(LONG_C_MS, 2.05), sS = d ? .36 : .62, hS = d ? .16 : .3;
      return f(sS + (hS - sS) * e, .24 + (.17 - .24) * e, .52 + (.24 - .52) * e, fx(-.48 * (1 - e * .92)), 1.25 + (.55 - 1.25) * e, 'long-task-complete', 28);
    }
    if (phase === 'focus-fade') { const e = ep(FOC_MS, 2), hS = d ? .16 : .3; return f(hS + (iS - hS) * e, .17 + (.16 - .17) * e, .24 + (iP - .24) * e, 0, .55 + (.72 - .55) * e, 'none', 32); }
    if (phase === 'complete') { const e = ep(COMP_MS, 2.1), sS = d ? .38 : .7; return f(sS + (iS - sS) * e, .24 + (.16 - .24) * e, .76 + (iP - .76) * e, -.36 * (1 - e * .85), 1.45 + (.72 - 1.45) * e, 'none', 28); }
    const mw = 0.65 * sn(now * 0.00084) + 0.35 * sn(now * 0.00051 + 1.3);
    return f(iS * (1 + (d ? 0.048 : 0.056) * mw), iR + 0.008 * mw, iP, 0, 0.72, 'none', 110);
  }

  function drawG(glow, now, dark, still, opt, ambientIntensity = 1, spectrum = U, wp = null) {
    if (!glow) return;
    try {
      const e = DRAW_EXTRA_BUF;
      e.reach = opt.reach; e.prism = opt.prism; e.surge = opt.surge; e.speed = opt.speed;
      e.semantic = opt.semantic || 'none'; e.ambientIntensity = ambientIntensity;
      e.still = !!still; e.spectrum = spectrum != null ? spectrum : U;
      e.wpPalette = wp?.p || null; e.wpPaletteKey = wp?.k || ''; e.conv = true;
      if (still && isF(glow.drawStaticSnapshot)) { e.still = true; glow.drawStaticSnapshot(now, dark, opt.strength, e); return; }
      if (isF(glow.draw)) glow.draw(now, dark, opt.strength, e);
    } catch {}
  }

  function createConvAuraController({ isDestroyed: isD, isHomeRippleEnabled: isHR, isMotionStandardOrUltra: isMS, isDarkTheme, getMinFrameGapMs, getAmbientIntensity, getSpectrumMode, isWindowFocused, extPane = false, rippleCore, setAttrIfChanged: setA, runGuardedMut }) {
    let convAura = null, preferredView = null, overrideAmbient = null, overrideSpectrum = null;
    let externalAwaiting = null, externalErrorPending = false, wb = false;
    const WB = 'data-ag-cs-win-blur', PM_A = 'data-ag-cs-perf-mode', MO_A = 'data-ag-cs-motion';
    const PP_OPEN = 'data-ag-pp-open';
    const WA = 'live|bottom-aura|persona|mono|admire'.split('|').map((k) => 'data-ag-wp-' + k).concat('data-ag-prism-wp-peek');
    const WZ = { l: '', o: false, r: '', a: false, m: false, p: null, k: '', s: 1 };
    let wD = 1, wC = WZ;
    const getHtml = () => getD()?.documentElement || null;
    const ga = (k) => getHtml()?.getAttribute?.(k);
    const rw = () => G.__agPrismRippleWorker || null;
    const getPerfMode = () => String(getHtml()?.dataset?.agCsPerfMode || ga(PM_A) || '').trim().toLowerCase();
    const isPerf = (m = getPerfMode()) => m === 'performance' || m === 'eco';
    const isAB = () => ga(WB) === '1';
    const isPpOpen = () => ga(PP_OPEN) === '1' && isPerf();
    const isH = () => !!(getD()?.hidden);
    const isP = () => !!(isH() || isAB() || wb || isPpOpen());
    const wpA = () => {
      const h = getHtml(), l = ga(WA[0]) || '';
      if (!l) return (wD = 0, wC = WZ);
      const o = ga(WA[1]) === '0' || ga(WA[4]) === '1' || ga(WA[5]) === '1';
      const r = (ga(WA[2]) || '').trim().toLowerCase(), ach = r === 'achromatic-silver' || ga(WA[3]) === '1';
      if (!wD && l === wC.l && o === wC.o && r === wC.r && ach === wC.a) return wC;
      wD = 0;
      const rd = (s, g) => s?.getPropertyValue ? (g = (k) => (s.getPropertyValue('--ag-wp-' + k) || s.getPropertyValue('--ag-wp-' + k + '-rgb') || '').trim(), [0,1,2,3].map((i) => g('glow-' + i) || g('prism-' + i)).filter(Boolean)) : [];
      let c = r === 'mono' ? [] : rd(h?.style);
      if (r !== 'mono' && !c.length && isF(G.getComputedStyle) && h) try { c = rd(getComputedStyle(h)); } catch {}
      const m = r === 'mono' || (ach && !c.length);
      return (wC = { l, o, r, a: ach, m, p: m ? { mono: 1 } : c.length ? { colors: c } : null, k: l + r + +m + c, s: ach || m ? .72 : .85 });
    };

    const normAmbientVal = (v, n) => (n = v == null || v === '' ? 1 : +v, !Number.isFinite(n) ? 1 : n <= 0 ? 0 : n > 1 ? M.min(1, n / 100) : n);
    const resolveAmbient = () => normAmbientVal(overrideAmbient !== null ? overrideAmbient : isF(getAmbientIntensity) ? getAmbientIntensity() : ga('data-ag-cs-ambient'));

    function resolveSpectrum() {
      const sp = overrideSpectrum ?? getSpectrumMode?.();
      return (!sp || sp === 'follow' || sp === 'default') && isDarkTheme() && ga('data-ag-cs-dark-aura-style') === 'neon' ? 'neon' : sp;
    }

    function checkWindowFocused() {
      if (isF(isWindowFocused)) return !!(isWindowFocused());
      const d = getD();
      try { return isF(d?.hasFocus) ? !!(d.hasFocus()) : true; } catch { return true; }
    }

    function isValidConvView(cv) {
      return !!(cv && cv.isConnected !== false && !cv.closest?.('.agy-home') && !cv.closest?.(SUBAGENT_SEL) && !cv.querySelector?.('.agy-home'));
    }

    function resolveConvViewTarget(target) {
      if (!target) return null;
      const cv = target.matches?.(CV_SEL) ? target : target.closest?.(CV_SEL);
      return isValidConvView(cv) ? cv : null;
    }

    function findConvAuraView() {
      const d = getD();
      if (!d || !isHR() || d.querySelector('.agy-home')) return null;
      if (isValidConvView(preferredView)) return preferredView;
      preferredView = null;
      const actCv = resolveConvViewTarget(d.activeElement);
      if (actCv) return actCv;
      if (convAura && isValidConvView(convAura.convView)) return convAura.convView;
      for (const cv of d.querySelectorAll(CV_SEL)) {
        if (isValidConvView(cv)) return cv;
      }
      return null;
    }

    const bindFW = (m, fn, o) => {
      try {
        if (typeof window !== 'undefined') { window[m]?.('focus', fn, o); window[m]?.('pointermove', fn, o); }
        getD()?.[m]?.('pointerenter', fn, o);
      } catch {}
    };

    function detFW(st) { if (st?.onUserReturn) { bindFW('removeEventListener', st.onUserReturn); st.onUserReturn = null; } }

    const setPh = (st, ph, t) => { st.phase = ph; st.phaseAt = t; setA(st.host, PH_A, ph); };
    function attFW(st) {
      if (!st || st.onUserReturn) return;
      const onR = () => {
        detFW(st);
        if (!convAura || convAura !== st || !st.unfocusedHold) return;
        st.unfocusedHold = false; setPh(st, 'focus-fade', readNowMs()); wakeUp(st);
      };
      st.onUserReturn = onR;
      bindFW('addEventListener', onR, { once: true, passive: true });
    }

    function advancePhase(now = readNowMs()) {
      const a = convAura;
      if (!a || !a.host || !a.host.isConnected) return 'off';
      const sc = a.convView || null, rNow = isConvRunning(false, sc), sp = (p, t = now) => { a.phase = p; a.phaseAt = t; };
      const aNow = externalAwaiting !== null ? !!(externalAwaiting) : isAwaitingDecision(false, sc);
      const fErr = externalErrorPending || (!rNow && popErr(sc));
      if (externalErrorPending) externalErrorPending = false;

      const clrH = (r = false) => { a.unfocusedHold = a.decisionHolding = false; a.sleepReason = ''; a.wasRunning = r; };
      if (fErr) { detFW(a); clrH(); sp('error-halted'); }
      else if (aNow) { detFW(a); a.wasRunning = rNow; a.unfocusedHold = false; if (a.phase !== 'awaiting-decision') { a.decisionHolding = false; a.sleepReason = ''; sp('awaiting-decision'); } }
      else if (a.phase === 'awaiting-decision') { a.decisionHolding = false; a.sleepReason = ''; if (rNow) { a.wasRunning = true; a.runStartedAt = now; sp('start'); } else sp('decision-clear'); }
      else if (rNow && !a.wasRunning) { detFW(a); clrH(true); a.runStartedAt = now; if (a.phase !== 'start') sp('start'); }
      else if (!rNow && a.wasRunning) { a.wasRunning = false; a.sleepReason = ''; const dur = a.runStartedAt > 0 ? now - a.runStartedAt : 0; a.runStartedAt = 0; sp(dur >= LONG_TH_MS ? 'long-task-complete' : 'complete'); }

      const age = now - a.phaseAt, ap = a.phase;
      if (ap === 'start' && age >= START_MS) sp(a.wasRunning ? 'running' : 'idle');
      else if ((ap === 'complete' && age >= COMP_MS) || (ap === 'decision-clear' && age >= DEC_CLR_MS)) sp('idle', now - IDLE_MS);
      else if (ap === 'error-halted' && age >= ERR_MS) { a.pendingErrorClear = true; sp('idle', now - IDLE_MS); }
      else if ((ap === 'focus-fade' && age >= FOC_MS) || (ap === 'long-task-complete' && !a.unfocusedHold && age >= LONG_C_MS && (checkWindowFocused() || isP()))) sp('idle', now - IDLE_MS);

      if (a.host.getAttribute(PH_A) !== a.phase) runGuardedMut(() => { a.host.setAttribute(PH_A, a.phase); });
      return a.phase;
    }

    const cancelRaf = (id) => { if (id && isF(G.cancelAnimationFrame)) cancelAnimationFrame(id); return 0; };
    const clrKey = (o, k) => { if (o?.[k]) { clearTimeout(o[k]); o[k] = 0; } };
    const stopTimers = (a) => {
      detFW(a); a?.abortStage?.();
      for (const k of ['timer', 'resizeTimer', 'recTimer']) clrKey(a, k);
      a.rafId = cancelRaf(a.rafId);
    };

    function unmount() {
      preferredView = null;
      if (!convAura) return;
      const a = convAura;
      stopTimers(a);
      a.ro?.disconnect();
      a.uW?.();
      T(() => a.glow?.dispose?.());
      a.host?.remove();
      convAura = null;
    }

    function park() {
      const a = convAura;
      if (!a) return;
      stopTimers(a);
      T(() => a.ro?.disconnect());
      a.parked = true; a.host?.remove(); a.seatParent = a.convView = null; a.releaseBacking?.(); a.reclaimWorker?.(); a.sleeping = true;
    }

    function prime() {
      cacheEpoch += 1; cachedErrorAt = -1;
      if (isD() || !isHR()) return;
      const cv = findConvAuraView();
      if (!cv) return;
      isConvRunning(false, cv);
      if (externalAwaiting === null) isAwaitingDecision(false, cv);
    }

    function sync(preserveCache = false) {
      wD = 1;
      if (!preserveCache) { cacheEpoch += 1; cachedErrorAt = -1; }
      if (isD() || !isHR()) { unmount(); return; }
      const convView = findConvAuraView(), docRef = getD();
      const seatParent = convView ? convView.parentElement || convView : null;
      if (!convView || !seatParent || !docRef) {
        if (convAura) park();
        return;
      }

      const readSize = () => [seatParent.clientWidth || convView.clientWidth || 0, seatParent.clientHeight || convView.clientHeight || 0];
      const readPhase = () => {
        const r = isConvRunning(false, convView);
        const a = externalAwaiting !== null ? !!(externalAwaiting) : isAwaitingDecision(false, convView);
        return [r, a ? 'awaiting-decision' : r ? 'running' : 'idle'];
      };
      if (convAura) {
        const a = convAura;
        if (a.seatParent !== seatParent || a.convView !== convView || !a.host.isConnected || !a.canvas.isConnected) {
          const nowRe = readNowMs(), _pRe = readPhase(), runRe = _pRe[0], phaseRe = _pRe[1];
          const canDeferRelayout = !a.backingReleased && !!(a.ro) && a.width > 0 && a.height > 0 && isF(G.requestAnimationFrame) && !docRef.hidden;
          const _sRe = canDeferRelayout ? [0, 0] : readSize(), reW = _sRe[0], reH = _sRe[1];
          T(() => a.ro?.disconnect());
          a.seatParent = seatParent; a.convView = convView; a.parked = false;
          seatParent.insertBefore(a.host, seatParent.firstChild);
          T(() => a.ro?.observe(seatParent));
          if (!canDeferRelayout) { if (reW > 0 && reH > 0 && a.applySize) a.applySize(reW, reH); else a.relayout?.(); }
          a.wasRunning = runRe; a.runStartedAt = runRe ? nowRe : 0; a.decisionHolding = a.unfocusedHold = false;
          a.sleepReason = ''; setPh(a, phaseRe, phaseRe === 'idle' ? nowRe - IDLE_MS : nowRe); a.wake(!canDeferRelayout);
          return;
        }
        const prevPhase = a.phase, nextPhase = advancePhase(readNowMs());
        if (!isAB() && checkWindowFocused()) wb = false;
        if (isH()) { a.releaseBacking?.(); return; }
        const act = isMS() && !isP();
        if (!act) { if (!a.sleeping || (!isMS() && !a.backingReleased)) a.wake(true); return; }
        const nowSync = readNowMs(), pfS = isPerf();
        const idleDrop = !a.sleeping && ((pfS && nextPhase === 'idle' && nowSync - a.phaseAt >= IDLE_MS) || (nextPhase === 'long-task-complete' && !a.unfocusedHold && nowSync - a.phaseAt >= LONG_C_MS));
        const shouldResume = act && a.sleeping && ((a.sleepReason !== 'settled' && a.sleepReason !== 'ambient-zero' && a.sleepReason !== 'error-cleared') || (!pfS && nextPhase === 'idle' && a.sleepReason === 'settled'));
        if (nextPhase !== prevPhase || shouldResume || idleDrop || (!isH() && a.backingReleased)) {
          if (shouldResume && nextPhase === 'idle' && a.sleepReason === 'motion-still') a.phaseAt = nowSync;
          wakeUp(a);
        }
        return;
      }

      const initNow = readNowMs();
      const _sIn = readSize(), initW = _sIn[0], initH = _sIn[1];
      const _pIn = readPhase(), initRunning = _pIn[0], initPhase = _pIn[1];
      popErr(convView);

      const host = docRef.createElement('div');
      host.className = 'ag-cs-conv-aura-host';
      host.setAttribute('data-ag-no-i18n', '');
      host.setAttribute('aria-hidden', 'true');
      host.setAttribute(PH_A, initPhase);
      for (const p of 'top:auto|bottom:0|left:0|right:0|height:32%'.split('|')) { const [k, v] = p.split(':'); host.style.setProperty(k, v, 'important'); }
      const makeCanvas = (hidden) => {
        const cv = (getD() || docRef).createElement('canvas');
        cv.className = 'ag-cs-conv-glow';
        if (cv.style) { cv.style.imageRendering = 'auto'; if (hidden) cv.style.opacity = '0'; }
        return cv;
      };
      let glowCanvas = makeCanvas(false);
      host.appendChild(glowCanvas);
      seatParent.insertBefore(host, seatParent.firstChild);
      const N = () => {}, NOOP_GLOW = { mode: 'none', resize: N, clear: N, draw: N, drawStaticSnapshot: N, dispose: N };
      const state = {
        seatParent, convView, host, canvas: glowCanvas, width: -1, height: -1, dpr: 0, phase: initPhase, phaseAt: initNow,
        runStartedAt: initRunning ? initNow : 0, liftoffAt: 0, sleeping: false, sleepReason: '', backingReleased: false,
        decisionHolding: false, unfocusedHold: false, pendingErrorClear: false, onUserReturn: null, drawCount: 0, lastOptics: null,
        wasRunning: initRunning, glow: NOOP_GLOW, timer: 0, resizeTimer: 0, recTimer: 0, rafId: 0, ro: null, uW: null,
      };

      let frameWanted = false, drawnOnce = false, lastGpuDrawAt = 0, fImm = false, bkRel = false, pendW = 0, pendH = 0, hasPend = false, lastRoAt = -1;
      let gLost = false, gNeedSwap = false, mountGen = 0, recTries = 0, workerFailed = false, lastPerfKey = getPerfMode(), stageUp = null;
      let prevNativeRafAt = 0, rafFromTimer = false, estTickMs = 0, lastHzProbeAt = 0, hzHits = 0;

      const isDead = () => isD() || convAura !== state || state.parked, hasSize = () => state.width > 0 && state.height > 0;
      const isResizing = () => getHtml()?.getAttribute?.('data-ag-cs-resizing') === '1';
      const isWorkerGlow = () => state.glow?.mode === 'worker-webgl2';
      const hasCvBuf = () => {
        if (isWorkerGlow()) { const s = state.glow.getBufferSize?.(); return !!(s && s.width > 0 && s.height > 0); }
        return !!(glowCanvas && glowCanvas.width > 0 && glowCanvas.height > 0);
      };

      function swapCv() {
        const next = makeCanvas(false);
        if (glowCanvas?.replaceWith) glowCanvas.replaceWith(next);
        else if (glowCanvas?.parentNode?.replaceChild) glowCanvas.parentNode.replaceChild(next, glowCanvas);
        else { glowCanvas?.remove?.(); host.appendChild(next); }
        glowCanvas = state.canvas = next;
        return next;
      }

      function onLost(e) {
        e?.preventDefault?.();
        if (isDead()) return;
        gLost = true;
        if (glowCanvas?.style) glowCanvas.style.display = 'none';
        if (recTries >= 3 || state.recTimer) return;
        const run = () => { state.recTimer = 0; recoverLost(); };
        const tid = isF(G.setTimeout) ? setTimeout(run, 32) : 0;
        if (tid) state.recTimer = tid; else run();
      }

      const okBuf = () => hasSize() && hasCvBuf();
      const clrGlow = () => { if (hasCvBuf()) T(() => state.glow?.clear?.()); };
      const cDpr = (pm = getPerfMode()) => {
        if (!isF(rippleCore?.resolveHorizonDpr)) return isPerf(pm) ? CONV_PERF_GLOW_SCALE : pm === 'quality' ? 1 : .75;
        const raw = (typeof window !== 'undefined' && +window.devicePixelRatio) || 1, pf = isPerf(pm);
        const res = rippleCore.resolveHorizonDpr(raw, pf ? .72 : pm === 'quality' ? .9 : .75, getD());
        return pf ? mx(.5, +(res * CONV_PERF_GLOW_SCALE).toFixed(3)) : pm === 'quality' ? res : mx(.75, res);
      };
      const resyncGlow = () => { if (hasSize()) { resizeGlow(state.width, state.height, state.dpr || cDpr()); wake(true); } };

      function clearStage(tok, dropGlow) {
        if (!tok) return;
        if (stageUp === tok) stageUp = null;
        tok.raf = cancelRaf(tok.raf);
        clrKey(tok, 'tm');
        if (dropGlow) { T(() => tok.glow?.dispose?.(true)); T(() => tok.cv?.remove?.()); }
      }
      const abortStage = () => clearStage(stageUp, true);
      state.abortStage = abortStage;

      function sizeGlowTarget(g, cv, w, h, dpr) {
        const sc = dpr < 0.5 ? dpr * 2 : 1;
        T(() => g?.resize?.(sc < 1 ? mx(1, rd(w * sc)) : w, sc < 1 ? mx(1, rd(h * sc)) : h, dpr < 0.5 ? 0.5 : dpr));
        if (g?.mode !== 'worker-webgl2' && cv && (!cv.width || !cv.height)) { cv.width = mx(1, rd(w * dpr)); cv.height = mx(1, rd(h * dpr)); }
      }

      const onWorkerFail = () => {
        workerFailed = true;
        if (isDead()) return;
        T(() => state.glow?.dispose?.());
        mountGlow(0, 1); resyncGlow();
      };
      const baseManagedCfg = () => ({ rippleCore, doc: getD() || docRef, antialias: false, onContextLost: onLost });

      function upgradeToWorker() {
        if (isDead() || workerFailed || state.glow?.mode !== 'webgl2' || stageUp) return;
        const wm = rw();
        if (!wm?.mountManagedGlow) return;
        const amb = resolveAmbient(), wp = wpA();
        if (isH() || bkRel || !hasSize() || amb <= 0 || wp.o) { mountGlow(0, 1); resyncGlow(); return; }
        const nextCv = makeCanvas(true);
        host.appendChild(nextCv);
        const stW = state.width, stH = state.height, stDpr = state.dpr || cDpr();
        const tok = { cv: nextCv, glow: null, raf: 0, tm: 0, committed: false };
        stageUp = tok;
        const commitStage = () => {
          if (tok.committed) return;
          if (stageUp !== tok || isDead()) return clearStage(tok, true);
          tok.committed = true; clearStage(tok, false);
          const oldGlow = state.glow, oldCv = glowCanvas;
          if (nextCv.style) nextCv.style.opacity = '';
          glowCanvas = state.canvas = nextCv; state.glow = tok.glow; gLost = false; drawnOnce = true;
          T(() => oldGlow?.dispose?.(true));
          if (oldCv && oldCv !== nextCv) T(() => oldCv.remove?.());
          if (state.width !== stW || state.height !== stH || state.dpr !== stDpr) resyncGlow();
          else if (state.sleeping) state.glow?.setPaused?.(true);
        };
        const ng = wm.mountManagedGlow({
          ...baseManagedCfg(), getCanvas: () => nextCv, swapCanvas: () => nextCv,
          prefer2D: false, allowWorker: true, onFirstFrame: commitStage,
          onFallbackDone: () => {
            if (stageUp === tok && !tok.committed) { workerFailed = true; return abortStage(); }
            if (state.glow === tok.glow) onWorkerFail();
          },
        });
        tok.glow = ng;
        if (!ng || ng.mode !== 'worker-webgl2') return clearStage(tok, true);
        sizeGlowTarget(ng, nextCv, stW, stH, stDpr);
        const nowUp = readNowMs(), dark = isDarkTheme(), sp = resolveSpectrum(), da = ga('data-ag-cs-dark-aura') || 'subtle';
        const curOpt = state.lastOptics || computeConvAuraOptics(state.phase, state.phaseAt, nowUp, dark, state.wasRunning, OPTICS_BUF, da);
        drawG(ng, nowUp, dark, true, curOpt, wp.l ? amb * wp.s : amb, wp.m ? 'mono' : sp, wp);
        if (!tok.committed && stageUp === tok) {
          if (!isF(ng.getStats)) {
            if (isF(G.requestAnimationFrame)) tok.raf = requestAnimationFrame(() => { tok.raf = 0; commitStage(); });
            else commitStage();
          } else if (isF(G.setTimeout)) tok.tm = setTimeout(() => { if (stageUp === tok && !tok.committed) abortStage(); }, 1500);
        }
      }

      function mountGlow(p2d, sw) {
        abortStage();
        const gen = ++mountGen;
        if (sw || gNeedSwap) { gNeedSwap = false; T(() => state.glow?.dispose?.(true)); swapCv(); }
        const wm = rw();
        let g = null;
        if (wm?.mountManagedGlow) {
          const cb = (fn) => (...a) => (!isDead() && gen === mountGen) ? fn(...a) : undefined;
          g = wm.mountManagedGlow({ ...baseManagedCfg(), getCanvas: () => glowCanvas, swapCanvas: swapCv, prefer2D: !!p2d, allowWorker: !workerFailed, onFallbackDone: cb(onWorkerFail), onUpgradeReady: cb(upgradeToWorker) });
        } else {
          const mk = (u) => {
            if (!rippleCore?.mountBrandHorizonGlow) return NOOP_GLOW;
            if (!u) { glowCanvas.addEventListener?.('webglcontextlost', onLost); return rippleCore.mountBrandHorizonGlow(glowCanvas, { width: 0, height: 0 }); }
            return rippleCore.mountBrandHorizonGlow(glowCanvas, { prefer2D: true, antialias: false, width: 0, height: 0, onContextLost: onLost });
          };
          g = mk(p2d);
          if (rippleCore?.mountBrandHorizonGlow && g?.mode === 'none' && !p2d && !isPerf()) { T(() => g.dispose?.(true)); swapCv(); g = mk(1); }
        }
        state.glow = g; gLost = false;
        if (glowCanvas?.style) glowCanvas.style.display = (!rippleCore?.mountBrandHorizonGlow || g?.mode !== 'none') ? '' : 'none';
      }

      function recoverLost() {
        if (isDead() || !gLost) return;
        if (isH()) return relB();
        gLost = false;
        const p2d = ++recTries >= 2;
        mountGlow(p2d, 1);
        if (hasSize() && state.glow?.mode !== 'none') resizeGlow(state.width, state.height, state.dpr || cDpr());
        drawnOnce = false;
        state.glow?.invalidate?.();
        wake(true);
      }

      mountGlow(0, 0);

      const clrT = (k) => clrKey(state, k);
      const clrRaf = () => { state.rafId = cancelRaf(state.rafId); };
      const clrPend = () => { hasPend = false; pendW = pendH = 0; };
      const armT = (ms) => { clrT('timer'); state.timer = setTimeout(() => { state.timer = 0; wake(false, true); }, ms); };
      const commitSize = (w, h) => {
        const pw0 = state.width, ph0 = state.height;
        if (w > 0 && h > 0) applySize(w, h); else layout(true);
        if (state.width !== pw0 || state.height !== ph0) { wake(true); return true; }
        return false;
      };

      function flushPendingResize() {
        state.resizeTimer = 0;
        if (isDead()) return;
        if (isH()) { clrPend(); return relB(); }
        if (isResizing()) { state.resizeTimer = setTimeout(flushPendingResize, 120); return; }
        if (!hasPend) return;
        const tw = pendW, th = pendH;
        clrPend();
        if (!commitSize(tw, th) && !state.sleeping && !frameWanted && !state.timer) wake(false);
      }

      function relB(reason = 'hidden') {
        abortStage(); clrT('resizeTimer'); clrPend(); slp(reason);
        if (bkRel && !hasCvBuf()) return;
        T(() => state.glow?.releaseBackingStore?.());
        if (!isWorkerGlow() && !gNeedSwap) glowCanvas.width = glowCanvas.height = 0;
        bkRel = state.backingReleased = true; drawnOnce = false;
      }

      function resizeGlow(w, h, dpr) {
        if (w <= 0 || h <= 0) return;
        const needRec = gLost || state.glow?.isContextLost?.();
        if (needRec || gNeedSwap || state.glow === NOOP_GLOW) mountGlow(recTries >= 2, needRec || gNeedSwap ? 1 : 0);
        sizeGlowTarget(state.glow, glowCanvas, w, h, dpr);
      }

      function applySize(w, parentH) {
        if (isH()) return relB();
        const h = parentH > 0 ? mx(1, rd(parentH * CONV_AURA_HEIGHT_RATIO)) : 0;
        const pm = getPerfMode(), pmChg = pm !== lastPerfKey, dpr = cDpr(pm);
        lastPerfKey = pm;
        if (pmChg && rippleCore?.mountBrandHorizonGlow && (isPerf(pm) ? state.glow?.mode === '2d' : state.glow?.mode === 'none')) { mountGlow(0, 1); drawnOnce = false; }
        const need = bkRel || (w > 0 && h > 0 && !hasCvBuf());
        if (!need && w === state.width && h === state.height && dpr === state.dpr) return;
        state.width = w; state.height = h; state.dpr = dpr;
        bkRel = state.backingReleased = drawnOnce = false;
        resizeGlow(w, h, dpr);
      }

      function layout(forceRead = false) {
        if (isH()) return relB();
        const pmChanged = getPerfMode() !== lastPerfKey;
        if (!forceRead && !pmChanged && !bkRel && state.ro && hasSize()) return;
        const sp = state.seatParent || seatParent, cv = state.convView || convView;
        const w = sp?.clientWidth || cv?.clientWidth || 0, parentH = sp?.clientHeight || cv?.clientHeight || 0;
        if (w > 0 && parentH > 0) applySize(w, parentH);
        else if (bkRel && hasSize()) {
          bkRel = state.backingReleased = drawnOnce = false;
          resizeGlow(state.width, state.height, state.dpr || cDpr());
        } else if (!bkRel) applySize(w, parentH);
      }

      function enterAuraSleep(reason = 'settled') {
        clrT('timer'); clrRaf(); frameWanted = false; prevNativeRafAt = 0;
        state.sleeping = true; state.sleepReason = reason; state.glow?.setPaused?.(true); setA(host, SL_A, '1');
      }
      const slp = enterAuraSleep;

      function drawNow(now) {
        state.rafId = 0;
        frameWanted = false;
        if (!fImm && !rafFromTimer) {
          const dt = prevNativeRafAt > 0 ? now - prevNativeRafAt : 0;
          if (dt > 1 && dt < 40) {
            if (dt < 11) { if (++hzHits >= 2) { estTickMs = dt; lastHzProbeAt = now; } }
            else { hzHits = 0; estTickMs = dt; lastHzProbeAt = now; }
          }
          prevNativeRafAt = now;
        } else prevNativeRafAt = 0;
        if (isDead()) return;
        if (isH()) { relB(); return; }
        if (rippleCore?.mountBrandHorizonGlow && state.glow?.mode === 'none') { slp('settled'); return; }

        const ambient = resolveAmbient(), w = wpA();
        if (ambient <= 0 || w.o) {
          clrGlow();
          state.lastOptics = fillOptics(OPTICS_BUF, 0, 0.08, 0, 0, 0, 'none', 0);
          relB(w.o ? 'wp-off' : 'ambient-zero');
          return;
        }

        const flow = isMS() && !isP();
        const lEl = state.liftoffAt > 0 ? now - state.liftoffAt : -1, inLift = flow && lEl >= 0 && lEl < LIFT_MS;
        if (state.liftoffAt > 0 && !inLift) state.liftoffAt = 0;
        const pBefore = state.phase, sc0 = state.convView || getD(), rRec = sc0 && runCache.get(sc0), dRec = sc0 && decCache.get(sc0);
        const hitT = (r) => !!(r && r.ep === cacheEpoch && r.at >= 0 && ab(now - r.at) < 200);
        const cacheHitRun = !!(pBefore === 'running' && !inLift && !fImm && !externalAwaiting && !externalErrorPending && hitT(rRec) && rRec.val && hitT(dRec) && !dRec.val && cachedErrorAt >= 0 && ab(now - cachedErrorAt) < 200);
        const phase = cacheHitRun ? 'running' : advancePhase(now), pChg = phase !== pBefore;
        const dark = isDarkTheme(), spectrum = resolveSpectrum(), da = ga('data-ag-cs-dark-aura') || 'subtle';
        const pal = String(ga('data-ag-cs-palette') || '').toLowerCase(), spDef = !spectrum || spectrum === 'follow' || spectrum === 'default';
        const isWarmD = dark && (spectrum === 'warm' || spectrum === 'claude' || (spDef && (pal === 'warm' || pal === 'claude')));
        const wS = isWarmD ? .9 : 1, wR = isWarmD ? .93 : 1;
        let opt = computeConvAuraOptics(phase, state.phaseAt, now, dark, state.wasRunning, OPTICS_BUF, da);
        if (isWarmD && opt.semantic === 'none') { opt.strength *= wS; opt.reach = clR(opt.reach * wR); }
        if (inLift) {
          const p = clamp01(lEl / LIFT_MS, 0), dt = gDa(dark, da) || DA_FL;
          if (dark) {
            const lc = p * p * (3 - 2 * p), eo = 1 - pw(1 - p, 2.35), bl = pw(sm01(.08, .96, p), 1.48);
            const fw = sn(p * PI) * (1 - .25 * p) * sm01(.02, .28, p), tStr = dt[1] * wS, tR = dt[6] * wR, s0 = mn(.11, tStr * .16), r0 = .086 * wR;
            opt = fillOptics(OPTICS_BUF, s0 + (tStr - s0) * (.42 * lc + .58 * eo) + .045 * fw, scaleConvReach(r0 + (tR - r0) * (.35 * lc + .65 * eo) + .018 * fw), .02 + (dt[4] - .02) * bl, fx(.12 * fw), .78 + .52 * eo, 'none', 16);
          } else {
            const ease = 1 - pw(1 - p, 2.25);
            opt = fillOptics(OPTICS_BUF, .78 + (dt[1] - .78) * ease, scaleConvReach(.28 + (dt[6] - .28) * ease), .45 + (dt[4] - .45) * ease, .28 * (1 - ease), 1.55 - .1 * ease, 'none', 16);
          }
        }
        const pEl = now - state.phaseAt, pm = getPerfMode(), pf = isPerf(pm), gM = state.glow?.mode, isGpu = gM === 'webgl2' || gM === 'worker-webgl2';
        const sGpu = isGpu && isF(getMinFrameGapMs), rawPG = rw()?.getPerfMinGapMs?.(getD() || docRef) || 0;
        const pGap = mx(pm === 'quality' ? 8.3 : 0, rawPG > 0 ? rawPG * 0.88 : pf ? 14.5 : 0), minG = sGpu ? mx(pGap, Number(getMinFrameGapMs()) || 0) : pGap;
        const idlFlow = flow && !pf && phase === 'idle' && !inLift, idlGap = isGpu ? mx(pm === 'quality' ? 40 : 56, minG) : mx(110, minG);
        const preSl = !inLift && (phase === 'idle' || phase === 'awaiting-decision' || phase === 'long-task-complete');
        const sAct = sGpu && !preSl, burst = inLift || phase === 'start', bGap = mx(minG, inLift ? 16 : 20);
        const sMs = idlFlow ? idlGap : preSl ? mx(33, minG) : sAct ? mx(16, minG) : phase === 'idle' ? mx(160, opt.frameMs || 160) : opt.frameMs || 32;
        const effG = idlFlow ? mx(16, idlGap - 2) : preSl ? mx(31, sMs - 2) : sAct ? mx(14.5, minG) : burst ? bGap : mx(minG, mx(0, sMs - 2));

        const stDec = flow && phase === 'awaiting-decision' && pEl >= DEC_MS;
        const stErr = !!(state.pendingErrorClear) || (phase === 'error-halted' && pEl >= ERR_MS);
        const stLng = flow && phase === 'long-task-complete' && pEl >= LONG_C_MS;
        const stIdl = flow && phase === 'idle' && !inLift && pEl >= IDLE_MS && !idlFlow;
        const byp = fImm || pChg || !drawnOnce || stDec || stErr || stLng || stIdl, highHz = estTickMs > 0 && estTickMs < 11 && now - lastHzProbeAt < 3000;
        fImm = false;
        if (!byp && flow && effG > 0 && lastGpuDrawAt > 0 && now - lastGpuDrawAt < effG) {
          if (!okBuf()) return slp('no-backing');
          const rem = effG - (now - lastGpuDrawAt);
          return !sAct || (highHz && rem > 4) ? armT(sAct ? mx(1, M.floor(rem - 1)) : mx(4, M.ceil(rem))) : wake(false);
        }
        lastGpuDrawAt = now; layout();
        const hasBuf = okBuf(), effAmb = w.l ? ambient * w.s : ambient, effSp = w.m ? 'mono' : spectrum;
        const paint = (o, st) => { if (!hasBuf) return; if (st) state.glow?.invalidate?.(); drawG(state.glow, now, dark, st, o, effAmb, effSp, w); state.drawCount += 1; drawnOnce = true; };
        const wakeSt = () => { state.sleeping = false; state.sleepReason = ''; if (host.hasAttribute(SL_A)) host.removeAttribute(SL_A); };
        if (stErr) {
          state.pendingErrorClear = false; clrGlow();
          setPh(state, 'idle', now - IDLE_MS); opt.strength = opt.surge = opt.speed = 0; state.lastOptics = opt;
          return slp('error-cleared');
        }
        const hold = (l, r, p, m, f) => { const o = fillOptics(OPTICS_BUF, l, scaleConvReach(r), p, 0, 0, m, 0); state.lastOptics = o; state[f] = true; paint(o, true); };
        if (stDec) { hold(dark ? .22 : .42, .18, .3, 'awaiting-decision', 'decisionHolding'); return slp(); }
        if (stLng) {
          if (!checkWindowFocused() && !isP()) { hold(dark ? .16 : .3, .17, .24, 'long-task-complete', 'unfocusedHold'); attFW(state); return slp('settled'); }
          setPh(state, 'idle', now - IDLE_MS);
          const iO = computeConvAuraOptics('idle', state.phaseAt, now, dark, false, OPTICS_BUF, da);
          state.lastOptics = iO;
          if (pf || !flow) { paint(iO, true); return slp('settled'); }
          paint(iO, false); wakeSt(); return armT(idlGap);
        }
        if (!hasBuf) { state.lastOptics = opt; return slp('no-backing'); }
        const still = !flow || stIdl;
        state.lastOptics = opt; paint(opt, still);
        if (isD() || !flow || stIdl) { const rs = !flow ? (isP() ? 'hidden' : 'motion-still') : 'settled'; if (!flow || (effAmb * (opt?.strength || 0)) <= 0) relB(rs); else slp(rs); return; }
        wakeSt();
        const PD = { start: START_MS, complete: COMP_MS, 'awaiting-decision': DEC_MS, 'error-halted': ERR_MS, 'long-task-complete': LONG_C_MS, idle: IDLE_MS };
        let nextD = burst ? bGap : sMs;
        if (inLift) nextD = mn(nextD, mx(8, LIFT_MS - lEl + 4));
        else if (PD[phase] && !idlFlow) nextD = mn(nextD, mx(phase === 'idle' ? 20 : 16, PD[phase] - pEl + 4));
        const waitT = sAct ? (pf ? mx(effG, 16) : effG) : nextD;
        if (sAct && (!highHz || waitT <= 4)) return wake(false);
        armT(sAct ? mx(1, M.floor(mn(nextD, waitT) - 1)) : nextD);
      }

      const drawImm = () => { prevNativeRafAt = 0; fImm = true; drawNow(readNowMs()); };
      function wake(immediate = false, fromTimer = false) {
        clrT('timer');
        if (isDead()) return;
        if (isH()) return relB();
        if (bkRel || gNeedSwap) layout(true);
        if (isP()) { if (!drawnOnce && hasCvBuf()) drawImm(); return slp('hidden'); }
        if (!immediate && state.width >= 0 && !okBuf()) { layout(true); if (!okBuf()) return slp('no-backing'); }
        if (immediate) { clrRaf(); frameWanted = false; return drawImm(); }
        if (frameWanted) return;
        frameWanted = true; rafFromTimer = !!fromTimer;
        if (isF(G.requestAnimationFrame)) state.rafId = requestAnimationFrame(drawNow); else drawNow(readNowMs());
      }
      state.wake = wake; state.releaseBacking = relB;
      state.reclaimWorker = () => {
        mountGen += 1; prevNativeRafAt = 0;
        if (isWorkerGlow()) { T(() => state.glow?.dispose?.()); state.glow = NOOP_GLOW; swapCv(); gNeedSwap = false; state.width = state.height = -1; }
      };
      state.relayout = () => { if (!bkRel) state.width = state.height = -1; drawnOnce = false; layout(true); };
      state.refreshTheme = () => {
        wD = 1; state.glow?.invalidate?.();
        if (isH()) return relB();
        if (bkRel) layout(true);
        if (state.decisionHolding || state.unfocusedHold || state.sleepReason === 'wp-off' || state.sleepReason === 'settled') drawImm(); else wakeUp(state);
      };
      const onVis = () => {
        if (isH()) return relB();
        const r = bkRel, pChg = getPerfMode() !== lastPerfKey;
        if (r || pChg) { layout(true); state.glow?.invalidate?.(); }
        if (!isP()) {
          if (!isMS()) { if (!state.sleeping || !bkRel) drawImm(); return; }
          if (r || pChg || state.sleepReason === 'hidden' || state.sleepReason === 'motion-still' || (!isPerf() && state.phase === 'idle' && state.sleepReason === 'settled')) { if (state.phase === 'idle' && isPerf() && readNowMs() - state.phaseAt >= IDLE_MS) drawImm(); else wakeUp(state); }
        } else { if (r && !drawnOnce && hasCvBuf()) drawImm(); slp('hidden'); }
      };
      const onBlur = () => { wb = true; slp('hidden'); }, onFocus = () => { wb = false; onVis(); };
      const onPaneAct = (ev) => { if (isD()) return; const cv = resolveConvViewTarget(ev?.target); if (cv && cv !== preferredView) { preferredView = cv; if (convAura && convAura.convView !== cv) sync(false); } };
      const capOpt = { capture: true, passive: true }, wRef = typeof window !== 'undefined' ? window : null;
      const onWp = () => { if (isDead()) return; const pK = wC.k, pO = wC.o; wD = 1; const nw = wpA(); if (nw.k !== pK || nw.o !== pO) state.refreshTheme(); };
      const bindListeners = (m) => {
        const d = m === 'addEventListener' ? docRef : getD();
        if (d) { d[m]('visibilitychange', onVis); if (!extPane) { d[m]('focusin', onPaneAct, capOpt); d[m]('pointerdown', onPaneAct, capOpt); } }
        wRef?.[m]?.('blur', onBlur); wRef?.[m]?.('focus', onFocus); wRef?.[m]?.('ag-prism-wp-vars-updated', onWp);
      };
      bindListeners('addEventListener');
      let bMo = null, unBus = null;
      const dBus = wRef && (wRef.__agDomBus || wRef.__agPrismDomBus), aF = [WB, PP_OPEN, PM_A, MO_A, ...WA];
      const onAttr = (rs) => { const pO = wC.o, pL = wC.l, pR = wC.r, pA = wC.a; wD = 1; if (!isAB() && checkWindowFocused()) wb = false; const w = wpA(); if (w.o !== pO || w.l !== pL || w.r !== pR || w.a !== pA || rs?.some?.((r) => WA.includes(r?.attributeName))) state.refreshTheme(); else onVis(); };
      if (dBus?.subscribe) T(() => { unBus = dBus.subscribe('conv-aura-root', onAttr, { priority: 'high', attributes: true, attributeFilter: aF, filter: (m) => m?.type === 'attributes' && m.target === getHtml() && aF.includes(m.attributeName), observeOptions: { childList: false, subtree: false, attributes: true, attributeFilter: aF } }); });
      if (!unBus && isF(G.MutationObserver) && getHtml()) T(() => { bMo = new MutationObserver(onAttr); bMo.observe(getHtml(), { attributes: true, attributeFilter: aF }); });
      state.uW = () => { bindListeners('removeEventListener'); unBus?.(); bMo?.disconnect(); };
      if (isF(G.ResizeObserver)) {
        state.ro = new ResizeObserver((entries) => {
          if (isH()) return relB();
          const e0 = entries?.[0], bs = e0?.borderBoxSize, bb = Array.isArray(bs) ? bs[0] : bs, cr = e0?.contentRect;
          const rw = bb?.inlineSize > 0 ? bb.inlineSize : (cr?.width || 0), rh = bb?.blockSize > 0 ? bb.blockSize : (cr?.height || 0);
          const hasCr = rw > 0 && rh > 0, nextW = hasCr ? rd(rw) : 0, nextH = hasCr ? rd(rh) : 0, now = readNowMs();
          const defer = !bkRel && hasSize() && hasCvBuf() && (isResizing() || hasPend || (lastRoAt >= 0 && now - lastRoAt <= 180));
          lastRoAt = now;
          if (defer) {
            clrT('timer'); hasPend = true; pendW = hasCr ? nextW : 0; pendH = hasCr ? nextH : 0;
            clrT('resizeTimer'); state.resizeTimer = setTimeout(flushPendingResize, 120);
            return;
          }
          clrT('resizeTimer'); clrPend(); commitSize(hasCr ? nextW : 0, hasCr ? nextH : 0);
        });
        state.ro.observe(seatParent);
      }
      state.applySize = applySize; convAura = state;
      if (initW > 0 && initH > 0) applySize(initW, initH); else layout(true);
      wake(true);
    }

    function setActiveView(target = null) {
      const next = target ? resolveConvViewTarget(target) : null;
      preferredView = next;
      if (convAura && next && convAura.convView !== next) sync(false);
      return convAura?.convView || preferredView || null;
    }

    function getActiveView() {
      return convAura?.convView || (isValidConvView(preferredView) ? preferredView : null);
    }

    const prepT = (t) => {
      if (t) { const cv = resolveConvViewTarget(t); if (cv) preferredView = cv; }
      if (!convAura || (preferredView && convAura.convView !== preferredView)) sync();
    };

    const wakeUp = (a = convAura) => { if (a) { a.sleepReason = ''; a.wake(true); } };
    const triggerStart = (t = null) => {
      if (isD() || !isHR()) return;
      prepT(t); if (!convAura) return;
      const now = readNowMs(); detFW(convAura); convAura.decisionHolding = convAura.unfocusedHold = false;
      if (!convAura.runStartedAt) convAura.runStartedAt = now;
      if (convAura.phase !== 'start' || now - convAura.phaseAt > 240) setPh(convAura, 'start', now);
      wakeUp();
    };
    const triggerLiftoffEbb = (now = readNowMs(), t = null) => { prepT(t); if (convAura) { convAura.liftoffAt = now; wakeUp(); } };
    const setAmbientIntensity = (v) => { overrideAmbient = v == null ? null : clamp01(v, 1); wakeUp(); };
    const setSpectrumMode = (m) => { overrideSpectrum = m == null ? null : String(m); convAura?.refreshTheme?.(); };
    const setSemanticState = (p = {}) => {
      if (!p || typeof p !== 'object') return;
      if ('awaitingDecision' in p) externalAwaiting = p.awaitingDecision === null ? null : !!p.awaitingDecision;
      if (p.hasError === true) externalErrorPending = true;
      if (convAura) { const prev = convAura.phase; if (advancePhase(readNowMs()) !== prev || externalErrorPending) wakeUp(); }
    };
    const triggerErrorHalted = (now = readNowMs()) => { externalErrorPending = true; if (!convAura) sync(); if (convAura) { advancePhase(now); convAura.wake(true); } };
    const triggerLongTaskComplete = (now = readNowMs()) => {
      if (!convAura) sync(); if (!convAura) return;
      detFW(convAura); convAura.wasRunning = convAura.decisionHolding = convAura.unfocusedHold = false; convAura.runStartedAt = 0;
      setPh(convAura, 'long-task-complete', now); wakeUp();
    };

    return {
      prime, sync, unmount, setActiveView, getActiveView, triggerStart, triggerLiftoffEbb,
      advancePhase, setAmbientIntensity, setSpectrumMode, setSemanticState, triggerErrorHalted, triggerLongTaskComplete,
      refreshTheme: () => convAura?.refreshTheme?.(), wake: (im = false) => convAura?.wake?.(im), getInstance: () => convAura,
    };
  }
  G.__agPrismConvAura = {
    CONV_AURA_HEIGHT_RATIO, CONV_AURA_IDLE_SLEEP_MS: IDLE_MS, CONV_AURA_DECISION_BREATH_MS: DEC_MS,
    CONV_AURA_ERROR_MS: ERR_MS, CONV_AURA_LONG_TASK_THRESHOLD_MS: LONG_TH_MS, CONV_AURA_LONG_COMPLETE_MS: LONG_C_MS,
    CONV_AURA_LIFT_MS: LIFT_MS, isConvRunning, isAwaitingDecision, computeConvAuraOptics, createConvAuraController,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
