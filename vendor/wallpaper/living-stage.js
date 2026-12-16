// Obsidian Prism - Channel 7 v5 Living Stage, 4-Act Spatial Theater, rVFC Ambilight & 5-Zone Mica
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const isFn = (v) => typeof v === 'function', noop = () => {};
  const colorMod =
    G.__agPrismWpOpticsColor ||
    (typeof window !== 'undefined' && window.__agPrismWpOpticsColor) ||
    (isFn(typeof require !== 'undefined' ? require : null) ? require('./optics-color.js') : null);
  const { clampNum, rgbToOklch, oklchToRgb, rgbTuple, oklabDeltaE } = colorMod;
  const micaMod =
    G.__agPrismWpMicaSampler ||
    (typeof window !== 'undefined' && window.__agPrismWpMicaSampler) ||
    (isFn(typeof require !== 'undefined' ? require : null) ? (() => { try { return require('./mica-sampler.js'); } catch { return null; } })() : null);

  const WALLPAPER_RIPPLE_RING_ID = 'ag-prism-wp-ripple-ring';
  const WALLPAPER_BREATH_ATTR = 'data-ag-prism-wp-breath', WALLPAPER_AMB_ATTR = 'data-ag-prism-wp-amb';
  const THEATER_ACT_ATTR = 'data-ag-wp-act', THEATER_RIPPLE_ATTR = 'data-ag-wp-ripple', SPLIT_PANES_ATTR = 'data-ag-wp-split-panes', OV_ATTR = 'data-ag-wp-overview';
  const SB_SCROLLED_ATTR = 'data-ag-wp-sb-scrolled', SB_LIST_SEL = '[data-testid="conversation-list-sidebar"]';
  const RVFC_MIN_INTERVAL_MS = 1800, FALLBACK_AMB_INTERVAL_MS = 1800, SCROLL_COOLDOWN_MS = 250;
  const AMB_RGB_DEADBAND = 10, AMB_DELTA_E_DEADBAND = 0.025;
  const AMB_PROPS = ['--ag-prism-wp-amb-rgb', '--ag-prism-wp-amb-top', '--ag-prism-wp-amb-rim'];
  const RIPPLE_DURATION_MS = 600;

  function calcOklabDeltaE(a, b) {
    if (isFn(oklabDeltaE)) return oklabDeltaE(a, b);
    const o1 = rgbToOklch(a), o2 = rgbToOklch(b);
    if (!o1 || !o2) return 0;
    const deg = Math.PI / 180, r1 = o1.H * deg, r2 = o2.H * deg;
    const dL = (o1.L || 0) - (o2.L || 0);
    const dA = (o1.C || 0) * Math.cos(r1) - (o2.C || 0) * Math.cos(r2);
    const dB = (o1.C || 0) * Math.sin(r1) - (o2.C || 0) * Math.sin(r2);
    return Math.sqrt(dL * dL + dA * dA + dB * dB);
  }
  const isAmbColorClean = (prev, next) => Boolean(
    prev && next &&
    Math.hypot(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]) < AMB_RGB_DEADBAND &&
    calcOklabDeltaE(prev, next) < AMB_DELTA_E_DEADBAND
  );

  // 静态图 blur=0 免挂 WebGL2 包装器：直出原生 <img>，调糊热挂载，归零释放 VRAM
  function wrapStageBridgeForZeroBlur(raw, ctx = {}) {
    if (!raw || typeof raw !== 'object') return raw;
    let pendingImg = null, pendingSpec = null, nativeBypass = false, rawAttached = false, lastBlurPx = 0;
    const hasCompanion = (sp) => Boolean(sp && ((typeof sp.companionDepthUrl === 'string' && sp.companionDepthUrl.trim()) || (typeof sp.companionFgUrl === 'string' && sp.companionFgUrl.trim())));
    const isMaster = () => Boolean(raw.isMasterActive?.());
    const resolveBlur = (opts) => {
      if (opts && opts.blurPx !== undefined && Number.isFinite(Number(opts.blurPx))) return Number(opts.blurPx);
      if (typeof ctx.getBlurPx === 'function') { const v = Number(ctx.getBlurPx()); if (Number.isFinite(v)) return v; }
      if (typeof ctx.getStateRef === 'function') {
        const st = ctx.getStateRef(), sl = ctx.getActiveSlot?.(), v = st?._hasV2 ? sl?.blurPx : st?.blurPx;
        if (v !== undefined && Number.isFinite(Number(v))) return Number(v);
      }
      return lastBlurPx;
    };
    const showImg = (img) => { if (img?.style) img.style.opacity = ''; };
    const reset = () => { showImg(pendingImg); pendingImg = pendingSpec = null; nativeBypass = rawAttached = false; };

    return {
      ...raw,
      attachStaticImage(imgEl, spec) {
        if (!imgEl) { reset(); return raw.attachStaticImage ? raw.attachStaticImage(imgEl, spec) : false; }
        if (pendingImg && pendingImg !== imgEl) showImg(pendingImg);
        pendingImg = imgEl; pendingSpec = spec || null;
        if (resolveBlur(null) <= 0 && !hasCompanion(pendingSpec)) {
          if (rawAttached || raw.isWebglActive?.()) raw.releaseWebglStage?.();
          nativeBypass = true; rawAttached = false; showImg(imgEl);
          return false;
        }
        nativeBypass = false; rawAttached = true;
        return raw.attachStaticImage ? raw.attachStaticImage(imgEl, spec) : false;
      },
      attachDaylightBlindsMaster(onFallback2D) {
        reset();
        return raw.attachDaylightBlindsMaster ? raw.attachDaylightBlindsMaster(onFallback2D) : false;
      },
      syncVisualState(opts) {
        if (opts && opts.blurPx !== undefined && Number.isFinite(Number(opts.blurPx))) lastBlurPx = Number(opts.blurPx);
        if (isMaster()) { nativeBypass = false; return raw.syncVisualState?.(opts); }
        if (pendingImg) {
          if (resolveBlur(opts) <= 0 && !hasCompanion(pendingSpec)) {
            if (!nativeBypass || rawAttached || raw.isWebglActive?.()) raw.releaseWebglStage?.();
            nativeBypass = true; rawAttached = false; showImg(pendingImg);
            return;
          }
          if (nativeBypass || !rawAttached) { nativeBypass = false; rawAttached = true; raw.attachStaticImage?.(pendingImg, pendingSpec); }
        }
        return raw.syncVisualState?.(opts);
      },
      syncLifecycle(paused) { if (!nativeBypass || isMaster()) return raw.syncLifecycle?.(paused); },
      releaseWebglStage() { const out = raw.releaseWebglStage?.(); rawAttached = false; showImg(pendingImg); return out; },
      unmountMedia(opts) {
        const was = nativeBypass; reset();
        return raw.unmountMedia?.(opts && was ? { ...opts, preserveWebgl: false } : opts);
      },
      teardownAll() { reset(); lastBlurPx = 0; return raw.teardownAll?.(); },
      isNativeImgBypass: () => nativeBypass,
    };
  }

  function isIgnoreReducedMotion(doc, win) {
    return Boolean(
      doc?.documentElement?.getAttribute?.('data-ag-cs-ignore-rm') === '1' ||
      win?.__agPrism?.getState?.()?.cfg?.ignoreReducedMotion === true ||
      win?.__agPrismDock?.getState?.()?.config?.ignoreReducedMotion === true
    );
  }

  function isReducedMotionActive(doc, win) {
    const h = doc?.documentElement, ga = (k) => h?.getAttribute?.(k);
    if (ga('data-ag-cs-motion') === 'off') return true;
    const rmFn = win?.__agPrismReducedMotion || G.__agPrismReducedMotion;
    if (isFn(rmFn)) { try { return Boolean(rmFn(doc, win)); } catch {} }
    if (isIgnoreReducedMotion(doc, win)) return false;
    try { return Boolean(win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch {}
    return false;
  }

  function readPerfCaps(doc, win) {
    const capsFn = win?.__agPrismPerfCaps || G.__agPrismPerfCaps;
    if (isFn(capsFn)) { try { const c = capsFn(); if (c && typeof c === 'object') return c; } catch {} }
    const raw = String(doc?.documentElement?.getAttribute?.('data-ag-cs-perf-mode') || 'balanced').trim().toLowerCase();
    const mode = raw === 'performance' || raw === 'eco' ? 'performance' : raw === 'quality' ? 'quality' : 'balanced';
    return { mode, maxDpr: mode === 'performance' ? 1 : mode === 'quality' ? 2 : 1.5, disableHeavyBlur: mode === 'performance' };
  }

  const isPerformanceEcoMode = (doc, win) => readPerfCaps(doc, win).mode === 'performance';

  function isEditableTarget(el) {
    if (!el) return false;
    const tag = String(el.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true) return true;
    try { const ce = el.getAttribute?.('contenteditable'); return ce === '' || ce === 'true' || ce === 'plaintext-only'; } catch {}
    return false;
  }

  function createLivingStageController(ctx) {
    const {
      win, doc, markNoTrOwned, isDestroyed, isEnabled, isBrowserHoleActive, shouldPauseDynamic,
      getActiveSlot, getThemeProfile, getLayoutMetrics, getMediaEl, getMediaTag, getRenderMode,
      getRootEl, getAmbientEl, getIsLivePaused, isLiveSceneWorkerMica,
      isPeekOrSplitActive, readAgentSignals, onReapplyVars, onCuratorSync, onActChange, onCompletionRipple,
    } = ctx;

    let ambCanvas = null, ambCtx = null, ambilightTimer = null, ambRvfcHandle = 0, ambRvfcVideoEl = null;
    let ambilightMode = 'off', lastAmbSampleMs = 0, ambilightActive = false, ambEma = null, lastCommittedAmb = null;
    let lastScrollAt = 0, lastKeyAt = 0, scrollBound = false;
    let lastAmbVars = { root: null, rgb: '', top: '', rim: '', bg: '', op: '' };
    let breathIdleTimer = null, lastAuraThinking = false, currentAct = '';
    let rippleRingEl = null, rippleTimer = null, rippleActive = false;
    let sbScrollEl = null, sbActiveEl = null, sbScrolled = false;

    const nowFn = () => (isFn(win?.Date?.now) ? win.Date.now() : Date.now());
    const clrTimer = (t) => { if (t) { try { clearTimeout(t); } catch {} } return null; };
    const getH = () => doc.documentElement;
    const isPeriodicPickerOpen = () => Boolean(getH()?.getAttribute?.('data-ag-pp-open') === '1');
    const getDomBus = () => win?.__agDomBus || win?.__agPrismDomBus || G.__agDomBus || G.__agPrismDomBus || null;
    const isStreamActive = () => {
      const b = getDomBus();
      if (isFn(b?.isStreaming)) { try { if (b.isStreaming()) return true; } catch {} }
      return getH()?.getAttribute?.('data-ag-cs-stream-active') === '1';
    };
    const isPerfBusy = () => {
      const b = getDomBus();
      if (isFn(b?.isBusy)) { try { if (b.isBusy()) return true; } catch {} }
      return getH()?.getAttribute?.('data-ag-perf-busy') === '1';
    };
    const setSbScrolled = (on) => {
      const next = Boolean(on); if (next === sbScrolled) return;
      sbScrolled = next; const h = getH();
      if (h) { if (next) h.setAttribute?.(SB_SCROLLED_ATTR, '1'); else h.removeAttribute?.(SB_SCROLLED_ATTR); }
    };
    const clearSbScrolled = () => { sbScrolled = false; getH()?.removeAttribute?.(SB_SCROLLED_ATTR); };
    const isInSidebarList = (t) => Boolean(t && t !== doc && t !== win && (t === sbScrollEl || (() => { try { return t.getAttribute?.('data-testid') === 'conversation-list-sidebar' || Boolean(t.closest?.(SB_LIST_SEL)); } catch { return false; } })()));
    const onSbScroll = (ev) => {
      if (isDestroyed() || !isEnabled()) return clearSbScrolled();
      const el = typeof ev?.target?.scrollTop === 'number' ? ev.target : sbScrollEl;
      if (typeof el?.scrollTop === 'number') setSbScrolled(el.scrollTop > 2);
    };
    const detachSbScroll = () => { try { sbScrollEl?.removeEventListener?.('scroll', onSbScroll); } catch {} sbScrollEl = sbActiveEl = null; };
    const syncSbScrollWatch = () => {
      if (isDestroyed() || !isEnabled()) { detachSbScroll(); return clearSbScrolled(); }
      ensureScrollListener();
      const el = doc.querySelector?.(SB_LIST_SEL) || null;
      if (el !== sbScrollEl) { const pa = sbActiveEl; detachSbScroll(); sbScrollEl = el; sbActiveEl = pa; try { el?.addEventListener?.('scroll', onSbScroll, { passive: true }); } catch {} }
      const nt = sbActiveEl && sbActiveEl !== el && sbActiveEl.isConnected !== false && isInSidebarList(sbActiveEl) && typeof sbActiveEl.scrollTop === 'number' ? sbActiveEl.scrollTop : 0;
      const ot = typeof el?.scrollTop === 'number' ? el.scrollTop : 0;
      if (nt <= 2 && sbActiveEl && sbActiveEl !== el) sbActiveEl = null;
      if (typeof el?.scrollTop === 'number' || nt > 0) setSbScrolled(Math.max(ot, nt) > 2); else if (!el) clearSbScrolled();
    };
    const onDocScroll = (ev) => {
      lastScrollAt = nowFn();
      if (isDestroyed() || !isEnabled()) { if (sbScrolled) clearSbScrolled(); return; }
      const t = ev?.target;
      if (typeof t?.scrollTop === 'number' && isInSidebarList(t)) {
        if (t.scrollTop > 2) sbActiveEl = t; else if (t === sbActiveEl) sbActiveEl = null;
        setSbScrolled(t.scrollTop > 2);
      }
    };
    const onDocKeyDown = () => { lastKeyAt = nowFn(); };
    const bindDocEv = (add) => {
      if (add === scrollBound || !doc) return;
      const fn = add ? doc.addEventListener : doc.removeEventListener;
      if (!isFn(fn)) return;
      scrollBound = add;
      const opt = add ? { capture: true, passive: true } : true;
      try { fn.call(doc, 'scroll', onDocScroll, opt); fn.call(doc, 'keydown', onDocKeyDown, opt); } catch {}
    };
    const ensureScrollListener = () => bindDocEv(true);
    const removeScrollListener = () => bindDocEv(false);
    ensureScrollListener();
    const resolveRootEl = () => (isFn(getRootEl) ? getRootEl() : null) || doc.getElementById?.('ag-prism-wallpaper-root') || null;
    const findAmbientEl = (rootEl) => {
      if (!rootEl) return null;
      if (isFn(rootEl.querySelector)) { const q = rootEl.querySelector('.ag-prism-wp-ambient'); if (q) return q; }
      const kids = rootEl.children;
      if (kids?.length) for (let i = 0; i < kids.length; i++) if (String(kids[i]?.className || '').split(/\s+/).includes('ag-prism-wp-ambient')) return kids[i];
      return null;
    };
    const resolveAmbientEl = (rootEl, createIfMissing) => {
      const provided = isFn(getAmbientEl) ? getAmbientEl() : null;
      if (provided || !rootEl) return provided;
      const existing = findAmbientEl(rootEl);
      if (existing || !createIfMissing || !isFn(doc.createElement)) return existing;
      const el = markNoTrOwned(doc.createElement('div'));
      el.className = 'ag-prism-wp-ambient'; el.setAttribute('aria-hidden', 'true');
      const dimEl = isFn(rootEl.querySelector) ? rootEl.querySelector('.ag-prism-wp-dim') : null;
      if (dimEl && isFn(rootEl.insertBefore)) rootEl.insertBefore(el, dimEl);
      else rootEl.appendChild?.(el);
      return el;
    };
    const mountOverlayDiv = (id) => {
      try { doc.getElementById?.(id)?.remove?.(); } catch {}
      const el = doc.createElement('div');
      el.id = id; markNoTrOwned(el); el.setAttribute('aria-hidden', 'true'); el.setAttribute('data-prism-ignore', '1');
      doc.body.appendChild(el);
      return el;
    };

    function seedAmbilightFromDna(dna) {
      if (!dna || !dna.edgeColors) return;
      const ec = dna.edgeColors;
      const mean = [
        Math.round((ec.top[0] + ec.right[0] + ec.bottom[0] + ec.left[0]) / 4),
        Math.round((ec.top[1] + ec.right[1] + ec.bottom[1] + ec.left[1]) / 4),
        Math.round((ec.top[2] + ec.right[2] + ec.bottom[2] + ec.left[2]) / 4),
      ];
      ambEma = { mean, top: ec.top.slice(), rim: ((dna.swatches && dna.swatches[0] && dna.swatches[0].rgb) || mean).slice() };
    }

    function canRunAmbilightBase() {
      if (isDestroyed() || !isEnabled() || isPerformanceEcoMode(doc, win) || isReducedMotionActive(doc, win)) return false;
      const mediaEl = getMediaEl();
      if (getMediaTag() !== 'VIDEO' || !mediaEl || getRenderMode() === 'fallback-builtin' || mediaEl.paused === true) return false;
      if (shouldPauseDynamic()) return false;
      const slot = getActiveSlot();
      return Boolean(slot && slot.vibe !== 'static' && !(slot.advanced && slot.advanced.ambilight === false));
    }

    function canRunAmbilight() {
      return canRunAmbilightBase() && !isStreamActive() && !isPerfBusy();
    }

    function applyAmbilightVars() {
      if (isDestroyed() || !ambEma) return false;
      const rootEl = resolveRootEl();
      if (!rootEl || !rootEl.style || typeof rootEl.style.setProperty !== 'function') return false;
      if (lastCommittedAmb && lastAmbVars.root === rootEl &&
        isAmbColorClean(lastCommittedAmb.mean, ambEma.mean) &&
        isAmbColorClean(lastCommittedAmb.top, ambEma.top) &&
        isAmbColorClean(lastCommittedAmb.rim, ambEma.rim)) {
        return false;
      }
      const topOk = rgbToOklch(ambEma.top);
      const topTone = oklchToRgb(clampNum(topOk.L, 0.62, 0.86, 0.76), clampNum(topOk.C, 0.04, 0.15, 0.10), topOk.H);
      const rgbVal = rgbTuple(ambEma.mean), topVal = `rgba(${rgbTuple(topTone)},0.28)`, rimVal = rgbTuple(ambEma.rim);
      if (lastAmbVars.root !== rootEl) lastAmbVars = { root: rootEl, rgb: '', top: '', rim: '', bg: '', op: '' };
      if (lastAmbVars.rgb !== rgbVal) { lastAmbVars.rgb = rgbVal; rootEl.style.setProperty('--ag-prism-wp-amb-rgb', rgbVal); }
      if (lastAmbVars.top !== topVal) { lastAmbVars.top = topVal; rootEl.style.setProperty('--ag-prism-wp-amb-top', topVal); }
      if (lastAmbVars.rim !== rimVal) { lastAmbVars.rim = rimVal; rootEl.style.setProperty('--ag-prism-wp-amb-rim', rimVal); }
      if (rootEl.getAttribute?.(WALLPAPER_AMB_ATTR) !== '1') rootEl.setAttribute?.(WALLPAPER_AMB_ATTR, '1');
      const ambEl = resolveAmbientEl(rootEl, true);
      if (ambEl && ambEl.style) {
        const bg = `radial-gradient(120% 42% at 50% 0%,rgba(${rgbTuple(ambEma.top)},0.22) 0%,transparent 72%),radial-gradient(95% 48% at 50% 100%,rgba(${rimVal},0.18) 0%,transparent 74%)`;
        if (lastAmbVars.bg !== bg) { lastAmbVars.bg = bg; ambEl.style.backgroundImage = bg; }
        if (lastAmbVars.op !== '1') { lastAmbVars.op = '1'; ambEl.style.opacity = '1'; }
      }
      lastCommittedAmb = { mean: ambEma.mean.slice(), top: ambEma.top.slice(), rim: ambEma.rim.slice() };
      return true;
    }

    function sampleAmbilightFrame() {
      if (!canRunAmbilight()) return false;
      const now = nowFn();
      if ((lastScrollAt > 0 && now - lastScrollAt < SCROLL_COOLDOWN_MS) || doc.hidden === true || (typeof doc.hasFocus === 'function' && !doc.hasFocus())) return false;
      const mediaEl = getMediaEl();
      try {
        if (!ambCanvas && typeof doc.createElement === 'function') {
          ambCanvas = doc.createElement('canvas'); ambCanvas.width = 16; ambCanvas.height = 9;
          ambCtx = typeof ambCanvas.getContext === 'function' ? ambCanvas.getContext('2d', { willReadFrequently: true }) : null;
        }
        if (!ambCtx || typeof ambCtx.drawImage !== 'function' || typeof ambCtx.getImageData !== 'function') return false;
        ambCtx.clearRect(0, 0, 16, 9); ambCtx.drawImage(mediaEl, 0, 0, 16, 9);
        const img = ambCtx.getImageData(0, 0, 16, 9), data = img && img.data;
        if (!data || data.length < 16) return false;
        const w = Number(img.width) > 0 ? Number(img.width) : 16, h = Number(img.height) > 0 ? Number(img.height) : 9;
        const maxPx = Math.floor(data.length / 4), effW = maxPx >= w * h ? w : Math.min(w, maxPx);
        const effH = Math.max(1, Math.floor(Math.min(w * h, maxPx) / effW));
        let topR = 0, topG = 0, topB = 0, topW = 0, allR = 0, allG = 0, allB = 0, allW = 0, rimR = 0, rimG = 0, rimB = 0, rimW = 0;
        for (let y = 0; y < effH; y++) {
          const isTop = y <= 1, isEdge = y <= 1 || y >= effH - 2;
          for (let x = 0; x < effW; x++) {
            if (!(isEdge || x <= 1 || x >= effW - 2)) continue;
            const off = (y * effW + x) * 4;
            if (data[off + 3] < 20) continue;
            const r = data[off], g = data[off + 1], b = data[off + 2];
            const mx = r > g ? (r > b ? r : b) : (g > b ? g : b), mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
            const sat = (mx - mn) / 255, wt = 1 + sat * 3.2, rimWt = 0.5 + sat * 6.0;
            allR += r * wt; allG += g * wt; allB += b * wt; allW += wt;
            rimR += r * rimWt; rimG += g * rimWt; rimB += b * rimWt; rimW += rimWt;
            if (isTop) { topR += r * wt; topG += g * wt; topB += b * wt; topW += wt; }
          }
        }
        if (allW <= 0) return false;
        const meanS = [Math.round(allR / allW), Math.round(allG / allW), Math.round(allB / allW)];
        const topS = topW > 0 ? [Math.round(topR / topW), Math.round(topG / topW), Math.round(topB / topW)] : meanS;
        const rimS = rimW > 0 ? [Math.round(rimR / rimW), Math.round(rimG / rimW), Math.round(rimB / rimW)] : meanS;
        const blend = (p, n) => p ? [Math.round(p[0] * 0.65 + n[0] * 0.35), Math.round(p[1] * 0.65 + n[1] * 0.35), Math.round(p[2] * 0.65 + n[2] * 0.35)] : n.slice();
        ambEma = { mean: blend(ambEma && ambEma.mean, meanS), top: blend(ambEma && ambEma.top, topS), rim: blend(ambEma && ambEma.rim, rimS) };
        return applyAmbilightVars();
      } catch { return false; }
    }

    function cancelRvfcLoop() {
      if (ambRvfcHandle && ambRvfcVideoEl) {
        try { if (typeof ambRvfcVideoEl.cancelVideoFrameCallback === 'function') ambRvfcVideoEl.cancelVideoFrameCallback(ambRvfcHandle); } catch {}
        try { ambRvfcVideoEl.__agRvfcHandle = 0; } catch {}
      }
      ambRvfcHandle = 0; ambRvfcVideoEl = null;
    }

    function clearAmbilightDom() {
      lastCommittedAmb = null;
      lastAmbVars = { root: null, rgb: '', top: '', rim: '', bg: '', op: '' };
      const rootEl = resolveRootEl();
      if (rootEl) {
        rootEl.removeAttribute?.(WALLPAPER_AMB_ATTR);
        if (rootEl.style?.removeProperty) for (const p of AMB_PROPS) rootEl.style.removeProperty(p);
        const ambEl = resolveAmbientEl(rootEl, false);
        if (ambEl?.style) { ambEl.style.backgroundImage = ''; ambEl.style.opacity = '0'; }
      }
      const html = getH();
      if (html) {
        if (!html.hasAttribute || html.hasAttribute(WALLPAPER_AMB_ATTR)) html.removeAttribute?.(WALLPAPER_AMB_ATTR);
        if (html.style?.removeProperty) for (const p of AMB_PROPS) if (!html.style.getPropertyValue || html.style.getPropertyValue(p)) html.style.removeProperty(p);
      }
    }

    // Mica 5-zone controller delegated to mica-sampler.js (with static fallback when unloaded)
    const noopFalse = () => false;
    const micaCtl = isFn(micaMod?.createMicaSamplerController)
      ? micaMod.createMicaSamplerController({
          win, doc, isDestroyed, isEnabled, isBrowserHoleActive, getActiveSlot, getLayoutMetrics: ctx.getLayoutMetrics,
          getMediaEl, getMediaTag, getRenderMode, getIsLivePaused, isLiveSceneWorkerMica,
          isPeekOrSplitActive,
          isReducedMotion: () => isReducedMotionActive(doc, win),
          isEcoMode: () => isPerformanceEcoMode(doc, win),
          isStreamActive, isPerfBusy,
          getLastInputAt: () => ({ scrollAt: lastScrollAt, keyAt: lastKeyAt }),
          getOpticalComposition: isFn(ctx.getOpticalComposition) ? ctx.getOpticalComposition : undefined,
          ensureScrollListener: () => ensureScrollListener(),
          scheduleRvfcFrame: (v) => scheduleRvfcFrame(v),
          cancelRvfcLoop: () => cancelRvfcLoop(),
          isAmbilightActive: () => ambilightActive,
          getRvfcHandle: () => ambRvfcHandle,
          getRvfcVideoEl: () => ambRvfcVideoEl,
          clearTimer: clrTimer,
        })
      : {
          canEnableMica: noopFalse, syncMicaLoop: noop, stopMica: noop,
          applyExternalMicaPixels: noopFalse, sampleMicaFrame: noopFalse, resetMicaForScene: () => 0,
          clearMicaDom: noop, releaseMicaCanvases: noop, isLoopPaused: () => true,
          onRvfcBind: noop, onRvfcTick: noopFalse, onRvfcIdle: noop,
          getStatusSlice: () => ({ micaActive: false, micaRunning: false, micaMode: 'off' }),
        };
    const { canEnableMica, syncMicaLoop, stopMica, applyExternalMicaPixels } = micaCtl;

    function stopAmbilight(clearVars) {
      cancelRvfcLoop(); ambilightTimer = clrTimer(ambilightTimer); ambilightMode = 'off';
      const wasActive = ambilightActive; ambilightActive = false;
      if (clearVars) clearAmbilightDom();
      stopMica(Boolean(clearVars) || !canEnableMica());
      if (wasActive) onCuratorSync();
    }

    function scheduleRvfcFrame(videoEl) {
      if (!videoEl || typeof videoEl.requestVideoFrameCallback !== 'function') return false;
      ambRvfcVideoEl = videoEl;
      if (ambilightActive) ambilightMode = 'rvfc';
      micaCtl.onRvfcBind(videoEl);
      const onFrame = (nowMs) => {
        ambRvfcHandle = 0; try { videoEl.__agRvfcHandle = 0; } catch {}
        if (isDestroyed() || getMediaEl() !== videoEl) { stopAmbilight(isPerformanceEcoMode(doc, win)); return; }
        const baseOk = canRunAmbilightBase(), ambOk = baseOk && !isStreamActive() && !isPerfBusy(), ts = Number.isFinite(nowMs) ? nowMs : nowFn();
        if (ambOk && ts - lastAmbSampleMs >= RVFC_MIN_INTERVAL_MS) { lastAmbSampleMs = ts; sampleAmbilightFrame(); }
        if (!baseOk && ambilightActive) {
          ambilightActive = false; ambilightMode = 'off';
          if (!isEnabled() || getMediaTag() !== 'VIDEO' || getActiveSlot()?.advanced?.ambilight === false || isPerformanceEcoMode(doc, win)) clearAmbilightDom();
          onCuratorSync();
        }
        const micaKeep = micaCtl.onRvfcTick(ts);
        if ((baseOk || micaKeep) && getMediaEl() === videoEl) scheduleRvfcFrame(videoEl);
        else { if (!baseOk) ambilightMode = 'off'; micaCtl.onRvfcIdle(); }
      };
      try { ambRvfcHandle = videoEl.requestVideoFrameCallback(onFrame); videoEl.__agRvfcHandle = ambRvfcHandle; return Boolean(ambRvfcHandle); }
      catch { cancelRvfcLoop(); return false; }
    }

    function onAmbilightTick() {
      ambilightTimer = null;
      if (!canRunAmbilightBase()) {
        const was = ambilightActive; ambilightActive = false; ambilightMode = 'off';
        if (isPerformanceEcoMode(doc, win)) clearAmbilightDom();
        if (was) onCuratorSync();
        return;
      }
      if (!isStreamActive() && !isPerfBusy()) sampleAmbilightFrame();
      if (canRunAmbilightBase()) ambilightTimer = setTimeout(onAmbilightTick, FALLBACK_AMB_INTERVAL_MS);
      else { ambilightActive = false; ambilightMode = 'off'; }
    }

    function syncAmbilightLoop() {
      if (!canRunAmbilightBase()) {
        const shouldClear = !isEnabled() || getMediaTag() !== 'VIDEO' || getActiveSlot()?.advanced?.ambilight === false || isPerformanceEcoMode(doc, win);
        const was = ambilightActive; ambilightTimer = clrTimer(ambilightTimer); ambilightMode = 'off'; ambilightActive = false;
        if (shouldClear) clearAmbilightDom();
        if (was) onCuratorSync();
        syncMicaLoop();
        return;
      }
      const mediaEl = getMediaEl(), wasActive = ambilightActive;
      ensureScrollListener(); ambilightActive = true;
      if (ambEma) applyAmbilightVars();
      if (mediaEl && isFn(mediaEl.requestVideoFrameCallback)) {
        ambilightTimer = clrTimer(ambilightTimer);
        if (!ambRvfcHandle || ambRvfcVideoEl !== mediaEl) { cancelRvfcLoop(); scheduleRvfcFrame(mediaEl); }
        else ambilightMode = 'rvfc';
      } else {
        cancelRvfcLoop(); ambilightMode = 'timer';
        if (!ambilightTimer) ambilightTimer = setTimeout(onAmbilightTick, FALLBACK_AMB_INTERVAL_MS);
      }
      if (!wasActive) onCuratorSync();
      syncMicaLoop();
    }

    const clearGalleryCurtain = noop;
    const clearFocusSink = noop;
    const unmountPulseLine = () => { lastAuraThinking = false; };
    const isThinkSig = (s) => { const p = String(s?.phase || 'idle').toLowerCase(); return Boolean(s && (p === 'running' || p === 'thinking' || p === 'working' || s.streaming)); };

    function clearCompletionRipple() {
      rippleTimer = clrTimer(rippleTimer); rippleActive = false;
      getH()?.removeAttribute?.(THEATER_RIPPLE_ATTR);
      if (rippleRingEl) { try { rippleRingEl.remove?.(); } catch {} rippleRingEl = null; }
      try { doc.getElementById?.(WALLPAPER_RIPPLE_RING_ID)?.remove?.(); } catch {}
    }
    function triggerCompletionRipple() {
      // Fullscreen ripple overlays are strictly disabled while wallpaper is active (0 overlay, 0 rAF/GPU spin).
      clearCompletionRipple();
      return false;
    }
    function syncTheaterAct(agentSigOverride) {
      const html = getH();
      if (!html) return '';
      if (isDestroyed() || !isEnabled()) {
        currentAct = ''; clearCompletionRipple(); detachSbScroll(); clearSbScrolled();
        html.removeAttribute(THEATER_ACT_ATTR); html.removeAttribute(SPLIT_PANES_ATTR); html.removeAttribute(OV_ATTR);
        return '';
      }
      const sig = agentSigOverride !== undefined ? agentSigOverride : readAgentSignals(), metrics = getLayoutMetrics();
      const isThinking = !shouldPauseDynamic() && isThinkSig(sig);
      const nextAct = isThinking ? 'agentic-thinking' : (metrics?.scene === 'home' ? 'home-editorial' : 'focus-coding');
      const prevAct = currentAct; currentAct = nextAct; html.setAttribute(THEATER_ACT_ATTR, nextAct);
      const setA = (a, on) => (on ? html.setAttribute(a, '1') : html.removeAttribute(a));
      setA(SPLIT_PANES_ATTR, doc.querySelector?.('[data-split-panes]'));
      setA(OV_ATTR, doc.querySelector?.('[data-testid="overview-panel"],[data-ag-cs-overview-shell="1"]'));
      syncSbScrollWatch();
      if (prevAct !== nextAct) { if (isFn(onActChange)) { try { onActChange(nextAct, prevAct); } catch {} } onCuratorSync(); }
      return nextAct;
    }

    function syncAgentBreathing(agentSig) {
      const html = getH();
      if (!html) return;
      if (!isEnabled()) { breathIdleTimer = clrTimer(breathIdleTimer); html.removeAttribute(WALLPAPER_BREATH_ATTR); unmountPulseLine(); syncTheaterAct(null); return; }
      ensureScrollListener();
      const slot = getActiveSlot(), paused = shouldPauseDynamic() || isReducedMotionActive(doc, win);
      const phase = String(agentSig?.phase || 'idle').toLowerCase(), isThinking = !paused && isThinkSig(agentSig);
      const isExplicitDone = Boolean(!paused && agentSig && (phase === 'done' || phase === 'complete' || phase === 'long-task-complete'));
      if (isThinking && slot && slot.vibe === 'reactive' && !isPerformanceEcoMode(doc, win)) {
        breathIdleTimer = clrTimer(breathIdleTimer); html.setAttribute(WALLPAPER_BREATH_ATTR, '1');
      } else if (html.getAttribute(WALLPAPER_BREATH_ATTR) === '1' && !breathIdleTimer) {
        breathIdleTimer = setTimeout(() => { breathIdleTimer = null; if (!isDestroyed()) getH()?.removeAttribute?.(WALLPAPER_BREATH_ATTR); }, 1200);
      }
      if (isThinking) lastAuraThinking = true;
      else if (!paused && (lastAuraThinking || isExplicitDone)) { lastAuraThinking = false; clearCompletionRipple(); }
      else if (paused) lastAuraThinking = false;
      syncTheaterAct(agentSig);
    }

    function teardownAll(releaseCanvas) {
      removeScrollListener(); detachSbScroll(); clearSbScrolled(); stopAmbilight(true); stopMica(true); micaCtl.releaseMicaCanvases(); unmountPulseLine();
      breathIdleTimer = clrTimer(breathIdleTimer); currentAct = ''; clearCompletionRipple();
      const html = getH();
      if (html) { html.removeAttribute(WALLPAPER_BREATH_ATTR); html.removeAttribute(THEATER_ACT_ATTR); html.removeAttribute(THEATER_RIPPLE_ATTR); html.removeAttribute(SPLIT_PANES_ATTR); html.removeAttribute(OV_ATTR); }
      if (releaseCanvas && ambCanvas) { try { ambCanvas.width = ambCanvas.height = 0; } catch {} ambCanvas = ambCtx = null; }
    }

    return {
      seedAmbilightFromDna, canRunAmbilight, syncAmbilightLoop, stopAmbilight,
      canEnableMica, syncMicaLoop, stopMica, applyExternalMicaPixels, applyExternalMicaSamples: applyExternalMicaPixels,
      resetMicaForScene: micaCtl.resetMicaForScene || noop,
      clearMicaCache: micaCtl.clearMicaCache || noop,
      clearGalleryCurtain: noop, handleGalleryCurtainMove: noop, clearFocusSink: noop, engageFocusSink: noop, scheduleFocusSinkRelease: noop,
      syncAgentBreathing, syncTheaterAct, syncSidebarScrollWatch: syncSbScrollWatch, notifyUserActivity: noop, triggerCompletionRipple, unmountPulseLine, teardownAll,
      getStatus: () => ({
        ambilightActive, ambilightRunning: Boolean(ambilightActive && (ambRvfcHandle || ambilightTimer)), ambilightMode,
        ...micaCtl.getStatusSlice(ambRvfcHandle),
        curtainActive: false, focusSinkActive: false, currentAct: currentAct || 'focus-coding',
        hitlActive: false, sbScrolled, rippleActive, idleCurtainActive: false, hasPulseLine: false,
      }),
    };
  }

  const exported = {
    isIgnoreReducedMotion, isReducedMotionActive, readPerfCaps, isPerformanceEcoMode, isEditableTarget,
    createLivingStageController, wrapStageBridgeForZeroBlur,
  };
  G.__agPrismWpLivingStage = exported;
  if (typeof window !== 'undefined') window.__agPrismWpLivingStage = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
