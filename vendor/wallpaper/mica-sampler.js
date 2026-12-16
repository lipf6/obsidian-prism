// Obsidian Prism - Channel 7 L1 5-Zone Mica Downsampling & Dirty-Check Sampler
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const isFn = (v) => typeof v === 'function';
  const colorMod =
    G.__agPrismWpOpticsColor ||
    (typeof window !== 'undefined' && window.__agPrismWpOpticsColor) ||
    (isFn(typeof require !== 'undefined' ? require : null) ? require('./optics-color.js') : null);
  const { clampNum, rgbToOklch, oklchToRgb, rgbTuple, oklabDeltaE } = colorMod;
  const stageMod =
    G.__agPrismWpStageBridge ||
    (typeof window !== 'undefined' && window.__agPrismWpStageBridge) ||
    (isFn(typeof require !== 'undefined' ? require : null) ? require('./stage-bridge.js') : null);

  const MICA_ATTR = 'data-ag-wp-mica';
  const MICA_VARS = ['--ag-wp-mica-top', '--ag-wp-mica-side', '--ag-wp-mica-aux', '--ag-wp-mica-input', '--ag-wp-mica-read'];
  const MICA_SHELL_SELS = [
    '.agy-shell>div.shrink-0.flex,.agy-inset-shell>div.shrink-0.flex:not(.absolute),.agy-shell>div.shrink-0.flex.bg-sidebar,.agy-inset-shell>div.shrink-0.flex.bg-sidebar:not(.absolute),[data-testid="title-menu-bar"]',
    'first:[data-testid="sidebar-split"]',
    'last:[data-testid="aux-pane-split"],[data-split-panes] [data-tiling-pane]',
    '.surface-composer-card,[data-testid="subagent-tab-composer"]>div.rounded-xl',
    '[data-ag-cs-conv-seat="1"]',
  ];
  const MICA_ZONE_SWATCHES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11], [12]];
  const MICA_ZONE_FALLBACK_RECTS = [
    [0, 0, 1, 0.18],
    [0, 0, 0.20, 1],
    [0.80, 0, 0.20, 1],
    [0.18, 0.78, 0.64, 0.22],
    [0.26, 0.22, 0.48, 0.52],
  ];
  const MICA_MIN_INTERVAL_MS = 1800, MICA_SCROLL_COOLDOWN_MS = 320, MICA_KEY_COOLDOWN_MS = 250;
  const MICA_EMPTY_TTL_MS = 4000, MICA_RGB_DIRTY_TOL = 10, MICA_DELTA_E_TOL = 0.025;
  const MICA_W1 = 240, MICA_H1 = 135, MICA_W2 = 30, MICA_H2 = 17;
  const IMG_MAX_BAKE_W = 960, IMG_MAX_BAKE_H = 540, IMG_RESIZE_DEBOUNCE_MS = 200;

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

  function fallbackCalcCoverRect(sw, sh, dw, dh, fx, fy, contain) {
    if (!(sw > 0 && sh > 0 && dw > 0 && dh > 0)) return { x: 0, y: 0, width: dw || 0, height: dh || 0 };
    const sc = contain ? Math.min(dw / sw, dh / sh) : Math.max(dw / sw, dh / sh);
    const rw = sw * sc, rh = sh * sc;
    return { x: (dw - rw) * (Number.isFinite(fx) ? fx : 0.5), y: (dh - rh) * (Number.isFinite(fy) ? fy : 0.5), width: rw, height: rh };
  }

  function sampleRegionAvg(data, w, h, x0, x1, y0, y1) {
    const sx0 = Math.max(0, Math.min(w - 1, x0)), sx1 = Math.max(sx0, Math.min(w - 1, x1));
    const sy0 = Math.max(0, Math.min(h - 1, y0)), sy1 = Math.max(sy0, Math.min(h - 1, y1));
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = sy0; y <= sy1; y++) {
      const row = y * w;
      for (let x = sx0; x <= sx1; x++) {
        const off = (row + x) * 4;
        if (off + 3 >= data.length || data[off + 3] < 16) continue;
        r += data[off]; g += data[off + 1]; b += data[off + 2]; n += 1;
      }
    }
    return n > 0 ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : null;
  }

  function softenMicaRgb(rgb, isTop, isLight) {
    const ok = rgbToOklch(rgb);
    if (isLight) {
      const l = isTop ? clampNum(0.92 + ok.L * 0.04, 0.915, 0.965, 0.945) : clampNum(0.91 + ok.L * 0.05, 0.91, 0.965, 0.94);
      return oklchToRgb(l, clampNum(ok.C * 0.18, 0.004, 0.022, 0.012), ok.H);
    }
    if (isTop) return oklchToRgb(clampNum(0.10 + ok.L * 0.06, 0.10, 0.16, 0.13), clampNum(ok.C * 0.36, 0.004, 0.042, 0.018), ok.H);
    return oklchToRgb(clampNum(0.13 + ok.L * 0.08, 0.13, 0.21, 0.16), clampNum(ok.C * 0.45, 0.006, 0.055, 0.024), ok.H);
  }

  const blendMicaRgb = (p, c) => (p ? [Math.round(p[0] * 0.75 + c[0] * 0.25), Math.round(p[1] * 0.75 + c[1] * 0.25), Math.round(p[2] * 0.75 + c[2] * 0.25)] : c.slice());

  function createMicaSamplerController(ctx) {
    const {
      win, doc, isDestroyed, isEnabled, isBrowserHoleActive, getActiveSlot, getLayoutMetrics,
      getMediaEl, getMediaTag, getRenderMode, getIsLivePaused, isLiveSceneWorkerMica,
      isPeekOrSplitActive, isReducedMotion, isEcoMode, isStreamActive, isPerfBusy, getLastInputAt,
      getOpticalComposition, ensureScrollListener, scheduleRvfcFrame, cancelRvfcLoop, isAmbilightActive, getRvfcHandle,
      getRvfcVideoEl, clearTimer,
    } = ctx;

    let micaCanvas1 = null, micaCtx1 = null, micaCanvas2 = null, micaCtx2 = null, micaTimer = null;
    let micaMode = 'off', micaActive = false, micaSampledOnce = false, micaEma = null;
    let lastMicaRvfcMs = 0, lastMicaVideoEl = null, lastMicaVars = {};
    let micaNodeCache = [null, null, null, null, null];
    let lastMicaRgbs = [null, null, null, null, null];
    let lastMicaNodes = [null, null, null, null, null];
    let activeStaticUrls = [], staticResizeTimer = null, staticResizeBound = false, pendingStaticOpts = null;
    let lastStaticContentSig = '', lastStaticGeomSig = '', lastStaticSrc = '', staticBakeGen = 0, activeStaticBake = null, sceneEpoch = 0;
    const micaApplied = new Set();

    const nowFn = () => (isFn(win?.Date?.now) ? win.Date.now() : Date.now());
    const clrT = (t) => (isFn(clearTimer) ? clearTimer(t) : (t ? (() => { try { clearTimeout(t); } catch {} return null; })() : null));
    const urlApi = () => win?.URL || G.URL || (typeof URL !== 'undefined' ? URL : null);
    const revokeUrlList = (urls) => {
      const api = urlApi();
      if (!Array.isArray(urls) || !isFn(api?.revokeObjectURL)) return;
      for (let i = 0; i < urls.length; i++) if (urls[i]) { try { api.revokeObjectURL(urls[i]); } catch {} }
    };
    const revokeStaticUrls = () => {
      if (activeStaticUrls.length > 0) { const prev = activeStaticUrls; activeStaticUrls = []; revokeUrlList(prev); }
    };
    const isAdmireActive = () => Boolean(doc?.documentElement?.getAttribute?.('data-ag-wp-admire') === '1');
    const isMicaTag = () => { const t = getMediaTag(); return t === 'IMG' || t === 'VIDEO' || t === 'LIVE_SCENE'; };
    const canEnableMica = () => Boolean(
      !isDestroyed() && isEnabled() && isMicaTag() && getRenderMode() !== 'fallback-builtin' &&
      !isEcoMode() && !isReducedMotion() && !isBrowserHoleActive() &&
      !(isFn(isPeekOrSplitActive) && isPeekOrSplitActive()) && !isAdmireActive()
    );
    const getDomBus = () => win?.__agDomBus || win?.__agPrismDomBus || G.__agDomBus || G.__agPrismDomBus || null;
    const isStreamFrozen = () => {
      if (isFn(isStreamActive) && isStreamActive()) return true;
      const bus = getDomBus();
      if (isFn(bus?.isStreaming)) { try { if (bus.isStreaming()) return true; } catch {} }
      return doc?.documentElement?.getAttribute?.('data-ag-cs-stream-active') === '1';
    };
    const isBusyFrozen = () => {
      if (isFn(isPerfBusy) && isPerfBusy()) return true;
      const bus = getDomBus();
      if (isFn(bus?.isBusy)) { try { if (bus.isBusy()) return true; } catch {} }
      return doc?.documentElement?.getAttribute?.('data-ag-perf-busy') === '1';
    };
    const isSidecarFocused = () => {
      const ae = doc?.activeElement;
      if (!ae || String(ae.tagName || '').toUpperCase() !== 'IFRAME') return false;
      const tid = String(ae.getAttribute?.('data-testid') || '');
      return tid === 'sidecar-iframe' || tid.includes('sidecar-iframe') || /^plugin:\/\//i.test(String(ae.src || ae.getAttribute?.('src') || ''));
    };
    const isLoopPaused = (m) => {
      if (!m || doc.hidden === true || (isFn(doc.hasFocus) && !doc.hasFocus() && !isSidecarFocused())) return true;
      const t = getMediaTag();
      if (t === 'IMG') return false;
      if (t === 'LIVE_SCENE') return isFn(getIsLivePaused) ? Boolean(getIsLivePaused()) : false;
      return m.paused === true;
    };
    const isMicaFrozen = () => {
      const now = nowFn(), inp = isFn(getLastInputAt) ? getLastInputAt() : null;
      const sAt = Number(inp?.scrollAt) || 0, kAt = Number(inp?.keyAt) || 0;
      return isLoopPaused(getMediaEl()) || isStreamFrozen() || isBusyFrozen() ||
        (sAt > 0 && now - sAt < MICA_SCROLL_COOLDOWN_MS) ||
        (kAt > 0 && now - kAt < MICA_KEY_COOLDOWN_MS);
    };

    const isMicaNodeAlive = (n) => Boolean(n && n.isConnected !== false && n.parentNode !== null);
    const clearMicaCache = () => { micaNodeCache = [null, null, null, null, null]; };
    const queryMicaNodes = (sel) => {
      if (!isFn(doc.querySelectorAll)) return [];
      const res = [];
      for (const part of sel.split(',')) {
        const isFirst = part.startsWith('first:'), isLast = part.startsWith('last:');
        const q = isFirst ? part.slice(6) : (isLast ? part.slice(5) : part);
        try {
          const list = doc.querySelectorAll(q);
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const item = list[i];
            if (!item) continue;
            if (isFirst) { const c = item.firstElementChild || item.children?.[0]; if (c) res.push(c); }
            else if (isLast) { const c = item.lastElementChild || item.children?.[item.children.length - 1]; if (c) res.push(c); }
            else if (!(item.classList?.contains?.('absolute') || (typeof item.className === 'string' && /\babsolute\b/.test(item.className)))) res.push(item);
          }
        } catch {}
      }
      return res;
    };

    const getMicaNodes = (i) => {
      const c = micaNodeCache[i];
      if (Array.isArray(c) && c.length > 0 && c.every(isMicaNodeAlive)) return c;
      const now = nowFn();
      if (c && c.empty === true && (now - c.at) < MICA_EMPTY_TTL_MS) return [];
      const n = queryMicaNodes(MICA_SHELL_SELS[i]);
      micaNodeCache[i] = n.length > 0 ? n : { empty: true, at: now };
      return n;
    };

    const zeroCanvas = (cv) => { if (cv) { try { cv.width = cv.height = 0; } catch {} } };
    const cancelActiveStaticBake = () => {
      staticBakeGen += 1;
      if (!activeStaticBake) return;
      const bake = activeStaticBake;
      activeStaticBake = null;
      bake.cancelled = true;
      if (bake.tempUrls.length > 0) revokeUrlList(bake.tempUrls.splice(0));
      zeroCanvas(bake.bakeCv);
      if (Array.isArray(bake.zoneCanvases)) {
        for (let i = 0; i < bake.zoneCanvases.length; i++) zeroCanvas(bake.zoneCanvases[i]);
      }
    };
    const releaseMicaCanvases = () => {
      cancelActiveStaticBake();
      zeroCanvas(micaCanvas1); micaCanvas1 = micaCtx1 = null;
      zeroCanvas(micaCanvas2); micaCanvas2 = micaCtx2 = null;
      revokeStaticUrls();
    };
    const clearStaticResize = () => { staticResizeTimer = clrT(staticResizeTimer); pendingStaticOpts = null; };
    const onStaticResize = (opts) => {
      if (isDestroyed() || !canEnableMica() || getMediaTag() !== 'IMG') { clearStaticResize(); return; }
      if (opts && typeof opts === 'object' && !('type' in opts)) pendingStaticOpts = opts;
      staticResizeTimer = clrT(staticResizeTimer);
      staticResizeTimer = setTimeout(() => {
        const nextOpts = pendingStaticOpts;
        staticResizeTimer = null; pendingStaticOpts = null;
        if (!isDestroyed() && canEnableMica() && getMediaTag() === 'IMG') bakeStaticImgMica(true, nextOpts || undefined);
      }, IMG_RESIZE_DEBOUNCE_MS);
    };
    const onWinStaticResize = () => onStaticResize(null);
    const syncStaticResizeListener = (bind) => {
      if (bind === staticResizeBound) return;
      staticResizeBound = bind;
      try { if (bind) win?.addEventListener?.('resize', onWinStaticResize, { passive: true }); else win?.removeEventListener?.('resize', onWinStaticResize); } catch {}
    };

    function clearMicaDom() {
      cancelActiveStaticBake();
      clearStaticResize();
      syncStaticResizeListener(false);
      revokeStaticUrls();
      lastMicaVars = {};
      lastMicaRgbs = [null, null, null, null, null];
      lastMicaNodes = [null, null, null, null, null];
      lastStaticContentSig = lastStaticGeomSig = lastStaticSrc = '';
      clearMicaCache();
      const clearNodeVars = (n) => {
        if (!n?.style?.removeProperty) return;
        for (const p of MICA_VARS) if (!n.style.getPropertyValue || n.style.getPropertyValue(p)) n.style.removeProperty(p);
      };
      for (const n of micaApplied) clearNodeVars(n);
      micaApplied.clear();
      for (const sel of MICA_SHELL_SELS) for (const n of queryMicaNodes(sel)) clearNodeVars(n);
      const html = doc.documentElement;
      if (!html) return;
      if (!html.hasAttribute || html.hasAttribute(MICA_ATTR)) html.removeAttribute?.(MICA_ATTR);
    }

    function stopMica(clearVars) {
      micaTimer = clrT(micaTimer); clearStaticResize(); cancelActiveStaticBake(); micaMode = 'off';
      if (!(isFn(isAmbilightActive) && isAmbilightActive())) cancelRvfcLoop?.();
      if (clearVars) {
        micaActive = micaSampledOnce = false; micaEma = lastMicaVideoEl = null; lastMicaRvfcMs = 0;
        clearMicaDom();
        releaseMicaCanvases();
      } else syncStaticResizeListener(false);
    }

    function resetMicaForScene(nextEpoch) {
      const n = Number(nextEpoch);
      sceneEpoch = (Number.isFinite(n) && n > sceneEpoch) ? n : (sceneEpoch + 1);
      cancelActiveStaticBake();
      clearStaticResize();
      micaTimer = clrT(micaTimer);
      micaSampledOnce = false;
      micaEma = null;
      lastMicaRvfcMs = 0;
      lastMicaRgbs = [null, null, null, null, null];
      lastMicaNodes = [null, null, null, null, null];
      lastMicaVars = {};
      lastStaticContentSig = lastStaticGeomSig = '';
      return sceneEpoch;
    }

    const sameNodes = (prev, cur) => {
      if (!Array.isArray(prev) || prev.length !== cur.length) return false;
      for (let j = 0; j < cur.length; j++) if (prev[j] !== cur[j]) return false;
      return true;
    };
    const isSwatchWithinDeadband = (prev, next) => {
      if (!prev || !next) return false;
      const dist = Math.hypot(next[0] - prev[0], next[1] - prev[1], next[2] - prev[2]);
      return dist < MICA_RGB_DIRTY_TOL && calcOklabDeltaE(prev, next) < MICA_DELTA_E_TOL;
    };
    const isZoneEmaClean = (zoneIdx, nextEma) => {
      const prev = lastMicaRgbs[zoneIdx];
      if (!prev) return false;
      const sw = MICA_ZONE_SWATCHES[zoneIdx];
      for (let j = 0; j < sw.length; j++) if (!isSwatchWithinDeadband(prev[j], nextEma[sw[j]])) return false;
      return true;
    };

    const isDocLight = () => {
      const h = doc?.documentElement;
      const lv = h?.getAttribute?.('data-ag-wp-live');
      if (lv === 'light' || lv === 'dark') return lv === 'light';
      return h?.getAttribute?.('data-ag-cs-theme') === 'light';
    };
    const isDocWarmLight = () => {
      const h = doc?.documentElement;
      const lp = h?.getAttribute?.('data-ag-cs-light-preset');
      return lp === 'alabaster' || (lp !== 'crystal' && h?.getAttribute?.('data-ag-cs-palette') === 'warm');
    };
    let lastMicaPolarity = '';

    function applyMicaRgba(data, rawW, rawH) {
      if (!data || data.length < 16) return false;
      const light = isDocLight(), warm = light && isDocWarmLight();
      const polSig = light ? (warm ? 'lw' : 'lc') : 'd';
      if (lastMicaPolarity && lastMicaPolarity !== polSig) { micaEma = null; lastMicaRgbs = [null, null, null, null, null]; }
      lastMicaPolarity = polSig;
      const w = Number(rawW) > 0 ? Number(rawW) : MICA_W2, h = Number(rawH) > 0 ? Number(rawH) : MICA_H2;
      const maxPx = Math.floor(data.length / 4), effW = maxPx >= w * h ? w : Math.min(w, maxPx);
      const effH = Math.max(1, Math.floor(Math.min(w * h, maxPx) / effW));
      const sx = (f) => Math.floor(f * (effW - 1)), sy = (f) => Math.floor(f * (effH - 1));
      const yT = sy(0.18), xS = sx(0.20), xA = sx(0.80), yI = sy(0.78), fb = light ? (warm ? [250, 246, 239] : [244, 247, 252]) : [20, 22, 28];
      const boxes = [
        [0, sx(0.33), 0, yT], [sx(0.33), sx(0.66), 0, yT], [sx(0.66), effW - 1, 0, yT],
        [0, xS, 0, sy(0.33)], [0, xS, sy(0.33), sy(0.66)], [0, xS, sy(0.66), effH - 1],
        [xA, effW - 1, 0, sy(0.33)], [xA, effW - 1, sy(0.33), sy(0.66)], [xA, effW - 1, sy(0.66), effH - 1],
        [sx(0.18), sx(0.40), yI, effH - 1], [sx(0.40), sx(0.60), yI, effH - 1], [sx(0.60), sx(0.82), yI, effH - 1],
        [sx(0.26), sx(0.74), sy(0.22), sy(0.74)],
      ];
      const rawSamples = boxes.map((b) => sampleRegionAvg(data, effW, effH, b[0], b[1], b[2], b[3]) || fb);
      const prevEma = micaEma || new Array(boxes.length);
      const nextEma = new Array(boxes.length);
      for (let idx = 0; idx < boxes.length; idx++) {
        nextEma[idx] = blendMicaRgb(prevEma[idx], rawSamples[idx]);
      }
      micaEma = nextEma;
      const cssRgbs = nextEma.map((rgb, idx) => softenMicaRgb(rgb, idx < 3, light));
      const mkLin = (deg, a, i0, i1, i2) => `linear-gradient(${deg}deg,rgba(${rgbTuple(cssRgbs[i0])},${a}) 0%,rgba(${rgbTuple(cssRgbs[i1])},${a}) 50%,rgba(${rgbTuple(cssRgbs[i2])},${a}) 100%)`;
      const a0 = light ? '0.86' : '0.82', a1 = light ? '0.80' : '0.76', a3 = light ? '0.84' : '0.80', a4a = light ? '0.66' : '0.50', a4b = light ? '0.38' : '0.22';
      const fmtVal = (i) => (
        i === 0 ? mkLin(90, a0, 0, 1, 2)
          : i === 1 ? mkLin(180, a1, 3, 4, 5)
            : i === 2 ? mkLin(180, a1, 6, 7, 8)
              : i === 3 ? mkLin(90, a3, 9, 10, 11)
                : `radial-gradient(88% 72% at 50% 48%,rgba(${rgbTuple(cssRgbs[12])},${a4a}) 0%,rgba(${rgbTuple(cssRgbs[12])},${a4b}) 100%)`
      );
      let anyCommitted = false;
      for (let i = 0; i < MICA_VARS.length; i++) {
        const nodes = getMicaNodes(i), p = MICA_VARS[i];
        if (nodes.length === 0) {
          lastMicaNodes[i] = null;
          if (!micaSampledOnce) lastMicaVars[p] = fmtVal(i);
          continue;
        }
        const nodesUnchanged = sameNodes(lastMicaNodes[i], nodes) && nodes.every((n) => micaApplied.has(n));
        if (nodesUnchanged && isZoneEmaClean(i, nextEma)) continue;
        const v = fmtVal(i);
        lastMicaVars[p] = v;
        lastMicaNodes[i] = nodes.slice();
        lastMicaRgbs[i] = MICA_ZONE_SWATCHES[i].map((idx) => nextEma[idx].slice());
        for (const node of nodes) {
          if (!node?.style?.setProperty) continue;
          micaApplied.add(node);
          if (!node.style.getPropertyValue || node.style.getPropertyValue(p) !== v) node.style.setProperty(p, v);
        }
        anyCommitted = true;
      }
      if (!anyCommitted && micaSampledOnce) return false;
      micaSampledOnce = true;
      const html = doc.documentElement;
      if (html && html.getAttribute?.(MICA_ATTR) !== '1') html.setAttribute?.(MICA_ATTR, '1');
      return anyCommitted;
    }

    function reapplyCachedMicaNodes() {
      if (!micaSampledOnce) return;
      for (let i = 0; i < MICA_VARS.length; i++) {
        const p = MICA_VARS[i], v = lastMicaVars[p];
        if (!v) continue;
        const nodes = getMicaNodes(i);
        if (nodes.length === 0) { lastMicaNodes[i] = null; continue; }
        if (sameNodes(lastMicaNodes[i], nodes) && nodes.every((n) => micaApplied.has(n))) continue;
        lastMicaNodes[i] = nodes.slice();
        for (const node of nodes) {
          if (!node?.style?.setProperty) continue;
          micaApplied.add(node);
          if (!node.style.getPropertyValue || node.style.getPropertyValue(p) !== v) node.style.setProperty(p, v);
        }
      }
    }

    function applyExternalMicaPixels(rgba, w, h, meta) {
      if (!canEnableMica() || getMediaTag() === 'IMG' || !rgba || rgba.length < 16) return false;
      ensureScrollListener?.(); micaActive = true; micaTimer = clrT(micaTimer);
      micaMode = isLoopPaused(getMediaEl()) ? 'frozen' : 'worker';
      const bypassFirst = Boolean(meta?.firstInScene) || !micaSampledOnce;
      if (!bypassFirst && isMicaFrozen()) return false;
      if (meta?.firstInScene) { micaSampledOnce = false; micaEma = null; lastMicaRgbs = [null, null, null, null, null]; }
      return applyMicaRgba(rgba, w, h);
    }

    function getStaticComp(slot, opts) {
      const comp = isFn(getOpticalComposition) ? getOpticalComposition() : null;
      const fx = clampNum(Number(opts?.fx ?? comp?.fx ?? slot?.focusPoint?.x ?? 0.5), 0, 1, 0.5);
      const fy = clampNum(Number(opts?.fy ?? comp?.fy ?? slot?.focusPoint?.y ?? 0.5), 0, 1, 0.5);
      const yieldShiftX = clampNum(Number(opts?.yieldShiftX ?? comp?.yieldShiftX ?? 0), -25, 25, 0);
      const fit = String(opts?.fit || comp?.fit || slot?.fit || 'cover');
      const rawBlur = opts?.blurPx ?? comp?.blurPx ?? slot?.blurPx;
      const blurPx = rawBlur !== undefined && Number.isFinite(Number(rawBlur)) ? clampNum(Number(rawBlur), 0, 48, 0) : 0;
      const micaBlurPx = Number.isFinite(Number(opts?.micaBlurPx ?? slot?.advanced?.micaBlurPx)) ? clampNum(Number(opts?.micaBlurPx ?? slot?.advanced?.micaBlurPx), 0, 24, 9) : 9;
      return { fx: clampNum(fx + yieldShiftX / 100, 0, 1, 0.5), fy, yieldShiftX, fit, contain: fit === 'contain', blurPx, micaBlurPx };
    }

    function computeStaticCropRects(bw, bh, scale) {
      return MICA_ZONE_FALLBACK_RECTS.map((fb, i) => {
        const nodes = getMicaNodes(i);
        let minL = Infinity, minT = Infinity, maxR = -Infinity, maxB = -Infinity;
        for (let j = 0; j < nodes.length; j++) {
          const n = nodes[j];
          if (!isFn(n?.getBoundingClientRect)) continue;
          try {
            const r = n.getBoundingClientRect();
            if (r && r.width > 0 && r.height > 0) {
              minL = Math.min(minL, r.left); minT = Math.min(minT, r.top);
              maxR = Math.max(maxR, r.right ?? (r.left + r.width)); maxB = Math.max(maxB, r.bottom ?? (r.top + r.height));
            }
          } catch {}
        }
        if (Number.isFinite(minL) && maxR > minL && maxB > minT) {
          const x = Math.max(0, Math.min(bw - 1, Math.floor(minL * scale)));
          const y = Math.max(0, Math.min(bh - 1, Math.floor(minT * scale)));
          const r = Math.max(x + 1, Math.min(bw, Math.ceil(maxR * scale)));
          const b = Math.max(y + 1, Math.min(bh, Math.ceil(maxB * scale)));
          return [x, y, r - x, b - y];
        }
        const x = Math.max(0, Math.min(bw - 1, Math.floor(fb[0] * bw)));
        const y = Math.max(0, Math.min(bh - 1, Math.floor(fb[1] * bh)));
        const w = Math.max(1, Math.min(bw - x, Math.ceil(fb[2] * bw)));
        const h = Math.max(1, Math.min(bh - y, Math.ceil(fb[3] * bh)));
        return [x, y, w, h];
      });
    }

    function commitStaticVals(vals, createdUrls) {
      const prevUrls = activeStaticUrls;
      const html = doc.documentElement;
      if (html && html.getAttribute?.(MICA_ATTR) !== '1') html.setAttribute?.(MICA_ATTR, '1');
      for (let i = 0; i < MICA_VARS.length; i++) {
        const p = MICA_VARS[i], v = vals[i];
        lastMicaVars[p] = v;
        const nodes = getMicaNodes(i);
        if (nodes.length === 0) { lastMicaNodes[i] = null; continue; }
        lastMicaNodes[i] = nodes.slice();
        for (const node of nodes) {
          if (!node?.style?.setProperty) continue;
          micaApplied.add(node);
          if (!node.style.getPropertyValue || node.style.getPropertyValue(p) !== v) node.style.setProperty(p, v);
        }
      }
      activeStaticUrls = createdUrls || [];
      micaSampledOnce = true; micaMode = 'static';
      if (prevUrls.length > 0) revokeUrlList(prevUrls);
      return true;
    }

    const readGeomSig = (vw, vh) => {
      const lm = isFn(getLayoutMetrics) ? getLayoutMetrics() : null;
      const it = Number.isFinite(lm?.convInputTop) ? Math.round(lm.convInputTop) : 0;
      const ih = Number.isFinite(lm?.convInputHeight) ? Math.round(lm.convInputHeight) : 0;
      return `${vw}x${vh}|${it}:${ih}`;
    };

    function bakeStaticImgMica(force, opts) {
      if (!canEnableMica() || getMediaTag() !== 'IMG') return false;
      const imgEl = getMediaEl();
      if (!imgEl || !isFn(doc.createElement)) return false;
      const nw = Number(imgEl.naturalWidth || imgEl.width || 0), nh = Number(imgEl.naturalHeight || imgEl.height || 0);
      if (imgEl.complete === false || (typeof imgEl.naturalWidth === 'number' && imgEl.naturalWidth <= 0) || nw <= 0 || nh <= 0) return false;
      const vw = Math.max(1, Number(win?.innerWidth) || Number(doc?.documentElement?.clientWidth) || 1440);
      const vh = Math.max(1, Number(win?.innerHeight) || Number(doc?.documentElement?.clientHeight) || 900);
      const comp = getStaticComp(isFn(getActiveSlot) ? getActiveSlot() : null, opts);
      const imgSrc = String(imgEl.currentSrc || imgEl.src || '');
      const light = isDocLight(), warm = light && isDocWarmLight();
      const contentSig = `${light ? (warm ? 'lw' : 'lc') : 'd'}|${imgSrc}|${comp.fx.toFixed(3)},${comp.fy.toFixed(3)},${comp.fit},${comp.blurPx},${comp.micaBlurPx}`;
      const geomSig = readGeomSig(vw, vh);
      if (!force && micaSampledOnce && contentSig === lastStaticContentSig && geomSig === lastStaticGeomSig && !opts?.layoutChanged) return false;
      const scale = Math.min(0.5, IMG_MAX_BAKE_W / vw, IMG_MAX_BAKE_H / vh);
      const bw = Math.max(1, Math.round(vw * scale)), bh = Math.max(1, Math.round(vh * scale));
      const bakeCv = doc.createElement('canvas');
      if (!bakeCv) return false;
      bakeCv.width = bw; bakeCv.height = bh;
      const bakeCtx = bakeCv.getContext?.('2d', { willReadFrequently: true }) || bakeCv.getContext?.('2d') || null;
      if (!bakeCtx?.drawImage) { zeroCanvas(bakeCv); return false; }
      const coverFn = isFn(stageMod?.calcCoverRect) ? stageMod.calcCoverRect : fallbackCalcCoverRect;
      const cr = coverFn(nw, nh, bw, bh, comp.fx, comp.fy, comp.contain);
      try {
        bakeCtx.fillStyle = light ? (warm ? '#faf6ef' : '#f4f7fc') : '#12161e'; bakeCtx.fillRect?.(0, 0, bw, bh);
        try { if ('filter' in bakeCtx || typeof bakeCtx.filter === 'string' || bakeCtx.filter === undefined) bakeCtx.filter = light ? `blur(${comp.micaBlurPx}px) saturate(118%) brightness(1.06)` : `blur(${comp.micaBlurPx}px) saturate(108%)`; } catch {}
        bakeCtx.drawImage(imgEl, cr.x, cr.y, cr.width, cr.height);
        try { if ('filter' in bakeCtx) bakeCtx.filter = 'none'; } catch {}
        if (light) { bakeCtx.fillStyle = warm ? 'rgba(252,248,242,0.52)' : 'rgba(246,249,255,0.50)'; bakeCtx.fillRect?.(0, 0, bw, bh); }
      } catch { zeroCanvas(bakeCv); return false; }

      cancelActiveStaticBake();
      lastStaticContentSig = contentSig; lastStaticGeomSig = geomSig; lastStaticSrc = imgSrc;
      const crops = computeStaticCropRects(bw, bh, scale);
      const api = urlApi();
      const canBlob = Boolean(isFn(bakeCv.toBlob) && isFn(api?.createObjectURL));
      if (canBlob) {
        const bake = {
          gen: (staticBakeGen += 1),
          cancelled: false,
          tempUrls: [],
          nextUrls: new Array(MICA_VARS.length).fill(''),
          vals: new Array(MICA_VARS.length).fill('none'),
          pending: MICA_VARS.length,
          settled: new Array(MICA_VARS.length).fill(false),
          bakeCv,
          zoneCanvases: new Array(MICA_VARS.length).fill(null),
        };
        activeStaticBake = bake;
        const isBakeStale = () => Boolean(bake.cancelled || bake.gen !== staticBakeGen || isDestroyed() || !canEnableMica() || getMediaTag() !== 'IMG');
        const finishZone = (idx, blob) => {
          if (bake.settled[idx]) return;
          bake.settled[idx] = true;
          zeroCanvas(bake.zoneCanvases[idx]);
          bake.zoneCanvases[idx] = null;
          if (!isBakeStale() && blob) {
            let u = '';
            try { u = api.createObjectURL(blob) || ''; } catch {}
            if (u) {
              if (isBakeStale()) revokeUrlList([u]);
              else {
                bake.tempUrls.push(u);
                bake.nextUrls[idx] = u;
                bake.vals[idx] = `url("${u}")`;
              }
            }
          }
          bake.pending -= 1;
          if (bake.pending === 0) {
            zeroCanvas(bake.bakeCv);
            for (let k = 0; k < bake.zoneCanvases.length; k++) zeroCanvas(bake.zoneCanvases[k]);
            const dropBake = () => {
              if (activeStaticBake === bake) activeStaticBake = null;
              revokeUrlList(bake.tempUrls.splice(0));
            };
            const validUrls = isBakeStale() ? [] : bake.nextUrls.filter(Boolean);
            if (!validUrls.length) { dropBake(); return; }
            const commitReady = () => {
              if (activeStaticBake === bake) activeStaticBake = null;
              if (isBakeStale()) { revokeUrlList(bake.tempUrls.splice(0)); return; }
              bake.tempUrls.length = 0;
              commitStaticVals(bake.vals, validUrls);
            };
            const ImgCtor = win && isFn(win.Image) ? win.Image : null;
            if (!ImgCtor) { commitReady(); return; }
            Promise.all(validUrls.map((u) => new Promise((res) => {
              try {
                const im = new ImgCtor();
                im.decoding = 'async';
                im.onload = im.onerror = () => res();
                im.src = u;
                if (isFn(im.decode)) im.decode().then(res, res);
              } catch { res(); }
            }))).then(commitReady);
          }
        };
        for (let i = 0; i < MICA_VARS.length; i++) {
          if (isBakeStale()) { finishZone(i, null); continue; }
          const [cx, cy, cw, ch] = crops[i];
          const zoneCv = doc.createElement('canvas');
          const zoneCtx = zoneCv?.getContext?.('2d') || null;
          bake.zoneCanvases[i] = zoneCv;
          if (!zoneCv || !zoneCtx?.drawImage || !isFn(zoneCv.toBlob)) { finishZone(i, null); continue; }
          zoneCv.width = cw; zoneCv.height = ch;
          try {
            zoneCtx.clearRect?.(0, 0, cw, ch);
            zoneCtx.globalAlpha = i === 4 ? 0.28 : 0.34;
            zoneCtx.drawImage(bakeCv, cx, cy, cw, ch, 0, 0, cw, ch);
            zoneCtx.globalAlpha = 1;
            let webpHandled = false;
            zoneCv.toBlob((b) => {
              if (webpHandled || bake.settled[i]) return;
              webpHandled = true;
              if (b) { finishZone(i, b); return; }
              if (isBakeStale()) { finishZone(i, null); return; }
              try { zoneCv.toBlob((b2) => finishZone(i, b2), 'image/png'); } catch { finishZone(i, null); }
            }, 'image/webp', 0.82);
          } catch { finishZone(i, null); }
        }
        return true;
      }
      const sliceCv = doc.createElement('canvas');
      const sliceCtx = sliceCv?.getContext?.('2d') || null;
      if (sliceCv && sliceCtx?.drawImage && isFn(sliceCv.toDataURL)) {
        const vals = new Array(MICA_VARS.length).fill('none');
        let okCount = 0;
        for (let i = 0; i < MICA_VARS.length; i++) {
          const [cx, cy, cw, ch] = crops[i];
          sliceCv.width = cw; sliceCv.height = ch;
          try {
            sliceCtx.clearRect?.(0, 0, cw, ch);
            sliceCtx.globalAlpha = i === 4 ? 0.28 : 0.34;
            sliceCtx.drawImage(bakeCv, cx, cy, cw, ch, 0, 0, cw, ch);
            sliceCtx.globalAlpha = 1;
            let du = '';
            try { du = sliceCv.toDataURL('image/webp', 0.82) || ''; } catch {}
            if (!du || !String(du).startsWith('data:image/')) { try { du = sliceCv.toDataURL('image/png') || ''; } catch {} }
            if (du) { vals[i] = `url("${du}")`; okCount += 1; }
          } catch {}
        }
        zeroCanvas(bakeCv); zeroCanvas(sliceCv);
        if (okCount > 0) return commitStaticVals(vals, []);
        return false;
      }
      if (sliceCv) zeroCanvas(sliceCv);
      let okGrad = false;
      try {
        const imgData = bakeCtx.getImageData?.(0, 0, bw, bh);
        if (imgData?.data?.length >= 16) okGrad = applyMicaRgba(imgData.data, imgData.width || bw, imgData.height || bh);
      } catch {}
      zeroCanvas(bakeCv);
      if (okGrad) micaMode = 'static';
      return okGrad;
    }

    function sampleMicaFrame(allowInitial) {
      if (!canEnableMica()) return false;
      if (getMediaTag() === 'IMG') return bakeStaticImgMica(!micaSampledOnce);
      const mediaEl = getMediaEl();
      const initial = Boolean(allowInitial || !micaSampledOnce);
      if (!initial && isMicaFrozen()) return false;
      if (doc.hidden === true) return false;
      if (getMediaTag() === 'LIVE_SCENE') {
        if (!mediaEl || !(Number(mediaEl.width) > 0 && Number(mediaEl.height) > 0)) return false;
        if (initial && isFn(getIsLivePaused) && getIsLivePaused()) return false;
      } else if (!mediaEl || (typeof mediaEl.readyState === 'number' && mediaEl.readyState < 2)) return false;
      try {
        if (!micaCanvas1 && isFn(doc.createElement)) {
          micaCanvas1 = doc.createElement('canvas'); micaCanvas1.width = MICA_W1; micaCanvas1.height = MICA_H1;
          micaCtx1 = micaCanvas1.getContext?.('2d', { willReadFrequently: true }) || null;
          if (micaCtx1) { try { micaCtx1.imageSmoothingEnabled = true; } catch {} }
        }
        if (!micaCanvas2 && isFn(doc.createElement)) {
          micaCanvas2 = doc.createElement('canvas'); micaCanvas2.width = MICA_W2; micaCanvas2.height = MICA_H2;
          micaCtx2 = micaCanvas2.getContext?.('2d', { willReadFrequently: true }) || null;
          if (micaCtx2) { try { micaCtx2.imageSmoothingEnabled = true; } catch {} }
        }
        if (!micaCtx1?.drawImage || !micaCtx2?.drawImage || !micaCtx2?.getImageData) return false;
        micaCtx1.clearRect?.(0, 0, MICA_W1, MICA_H1); micaCtx1.drawImage(mediaEl, 0, 0, MICA_W1, MICA_H1);
        micaCtx2.clearRect?.(0, 0, MICA_W2, MICA_H2); micaCtx2.drawImage(micaCanvas1, 0, 0, MICA_W2, MICA_H2);
        const img = micaCtx2.getImageData(0, 0, MICA_W2, MICA_H2);
        return applyMicaRgba(img?.data, img?.width, img?.height);
      } catch { return false; }
    }

    function onMicaTick() {
      micaTimer = null;
      if (!canEnableMica()) { stopMica(true); return; }
      if (getMediaTag() === 'IMG') { micaMode = 'static'; return; }
      if (isLoopPaused(getMediaEl())) { micaMode = 'frozen'; return; }
      if (!micaSampledOnce || !isMicaFrozen()) sampleMicaFrame(!micaSampledOnce);
      if (canEnableMica() && getMediaTag() !== 'IMG' && !isLoopPaused(getMediaEl())) micaTimer = setTimeout(onMicaTick, MICA_MIN_INTERVAL_MS);
      else micaMode = canEnableMica() ? 'frozen' : 'off';
    }

    function syncMicaLoop(opts) {
      if (!canEnableMica()) { stopMica(true); return; }
      const html = doc.documentElement, mediaEl = getMediaEl(), tag = getMediaTag(), wasActive = micaActive;
      ensureScrollListener?.(); micaActive = true;
      const imgSrc = tag === 'IMG' ? String(mediaEl?.currentSrc || mediaEl?.src || '') : '';
      const mediaChanged = mediaEl !== lastMicaVideoEl || (tag === 'IMG' && imgSrc !== lastStaticSrc);
      if (mediaChanged) {
        cancelActiveStaticBake(); clearStaticResize();
        revokeStaticUrls();
        lastMicaVideoEl = mediaEl; lastStaticSrc = imgSrc; lastStaticContentSig = lastStaticGeomSig = '';
        micaSampledOnce = false; micaEma = null; lastMicaRvfcMs = 0; lastMicaRgbs = [null, null, null, null, null]; lastMicaVars = {};
        if (html && (!html.hasAttribute || html.hasAttribute(MICA_ATTR))) html.removeAttribute?.(MICA_ATTR);
      }
      if (tag === 'IMG') {
        micaTimer = clrT(micaTimer);
        if (!(isFn(isAmbilightActive) && isAmbilightActive())) cancelRvfcLoop?.();
        syncStaticResizeListener(true);
        const vw = Math.max(1, Number(win?.innerWidth) || Number(doc?.documentElement?.clientWidth) || 1440);
        const vh = Math.max(1, Number(win?.innerHeight) || Number(doc?.documentElement?.clientHeight) || 900);
        const comp = getStaticComp(isFn(getActiveSlot) ? getActiveSlot() : null, opts);
        const light = isDocLight(), warm = light && isDocWarmLight();
        const nextContentSig = `${light ? (warm ? 'lw' : 'lc') : 'd'}|${imgSrc}|${comp.fx.toFixed(3)},${comp.fy.toFixed(3)},${comp.fit},${comp.blurPx},${comp.micaBlurPx}`;
        const nextGeomSig = readGeomSig(vw, vh);
        if (!micaSampledOnce || nextContentSig !== lastStaticContentSig) {
          clearStaticResize();
          bakeStaticImgMica(true, opts);
        } else {
          if (html && html.getAttribute?.(MICA_ATTR) !== '1') html.setAttribute?.(MICA_ATTR, '1');
          reapplyCachedMicaNodes();
          if (opts?.layoutChanged || nextGeomSig !== lastStaticGeomSig) onStaticResize(opts);
        }
        micaMode = 'static';
        return;
      }
      syncStaticResizeListener(false); clearStaticResize();
      if (tag === 'LIVE_SCENE' && isFn(isLiveSceneWorkerMica) && isLiveSceneWorkerMica()) {
        micaTimer = clrT(micaTimer);
        if (!(isFn(isAmbilightActive) && isAmbilightActive())) cancelRvfcLoop?.();
        if (micaSampledOnce) {
          if (html && html.getAttribute?.(MICA_ATTR) !== '1') html.setAttribute?.(MICA_ATTR, '1');
          reapplyCachedMicaNodes();
        }
        micaMode = isLoopPaused(mediaEl) ? 'frozen' : 'worker';
        return;
      }
      if (!micaSampledOnce) sampleMicaFrame(true);
      else {
        if (html && html.getAttribute?.(MICA_ATTR) !== '1') html.setAttribute?.(MICA_ATTR, '1');
        reapplyCachedMicaNodes();
        if (!wasActive && !isMicaFrozen()) sampleMicaFrame(false);
      }
      if (isLoopPaused(mediaEl)) { micaTimer = clrT(micaTimer); if (!(isFn(isAmbilightActive) && isAmbilightActive())) cancelRvfcLoop?.(); micaMode = 'frozen'; return; }
      if (mediaEl && isFn(mediaEl.requestVideoFrameCallback)) {
        micaTimer = clrT(micaTimer); micaMode = 'rvfc';
        const rvfcH = isFn(getRvfcHandle) ? getRvfcHandle() : 0, rvfcV = isFn(getRvfcVideoEl) ? getRvfcVideoEl() : null;
        if (!rvfcH || rvfcV !== mediaEl) { cancelRvfcLoop?.(); scheduleRvfcFrame?.(mediaEl); }
      } else {
        if (!(isFn(isAmbilightActive) && isAmbilightActive())) cancelRvfcLoop?.();
        micaMode = 'timer';
        if (!micaTimer) micaTimer = setTimeout(onMicaTick, MICA_MIN_INTERVAL_MS);
      }
    }

    return {
      canEnableMica, syncMicaLoop, stopMica, resetMicaForScene, getSceneEpoch: () => sceneEpoch,
      applyMicaRgba, applyExternalMicaPixels, sampleMicaFrame, clearMicaDom, clearMicaCache, releaseMicaCanvases, isLoopPaused, isMicaFrozen,
      getLastCommittedRgbs: () => lastMicaRgbs.map((z) => (z ? z.map((c) => c.slice()) : null)),
      getActiveStaticUrls: () => activeStaticUrls.slice(),
      onRvfcBind: (videoEl) => { if (micaActive && getMediaTag() !== 'IMG' && !isLoopPaused(videoEl)) micaMode = 'rvfc'; },
      onRvfcTick: (ts) => {
        const micaOk = canEnableMica() && getMediaTag() !== 'IMG';
        if (micaOk && (!micaSampledOnce || ((lastMicaRvfcMs === 0 || ts - lastMicaRvfcMs >= MICA_MIN_INTERVAL_MS || ts < lastMicaRvfcMs) && !isMicaFrozen()))) {
          lastMicaRvfcMs = ts;
          sampleMicaFrame(!micaSampledOnce);
        }
        if (!canEnableMica() && micaActive) stopMica(true);
        return micaOk && !isLoopPaused(getMediaEl());
      },
      onRvfcIdle: () => { micaMode = canEnableMica() ? (getMediaTag() === 'IMG' ? 'static' : 'frozen') : 'off'; },
      getStatusSlice: (rvfcHandle) => ({
        micaActive,
        micaRunning: Boolean(micaActive && ((micaMode === 'rvfc' && rvfcHandle) || micaTimer || micaMode === 'worker')),
        micaMode,
      }),
    };
  }

  const exported = {
    MICA_ATTR, MICA_VARS, MICA_SHELL_SELS, MICA_MIN_INTERVAL_MS, MICA_SCROLL_COOLDOWN_MS, MICA_KEY_COOLDOWN_MS,
    MICA_EMPTY_TTL_MS, MICA_RGB_DIRTY_TOL, MICA_DELTA_E_TOL, MICA_W1, MICA_H1, MICA_W2, MICA_H2,
    sampleRegionAvg, softenMicaRgb, blendMicaRgb, calcOklabDeltaE, createMicaSamplerController,
  };
  G.__agPrismWpMicaSampler = exported;
  if (typeof window !== 'undefined') window.__agPrismWpMicaSampler = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
