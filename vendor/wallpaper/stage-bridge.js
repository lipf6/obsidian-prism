// Obsidian Prism — Channel 7 v5 Optical Stage Bridge (WebGL2/Video Dual-Track, 16-bit Master & 3-Tier Depth Sandwich)
// Zero external dependencies, 0 innerHTML, strict 0fps idle sleep, WEBGL_lose_context VRAM release & ordered video teardown.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const req = typeof require === 'function' ? require : null;
  const pickMod = (key, rel) =>
    G[key] || (typeof window !== 'undefined' && window[key]) || (req ? (() => { try { return req(rel); } catch { return null; } })() : null);

  const FG_CANVAS_ID = 'ag-prism-wp-fg-canvas';
  const DEPTH_ATTR = 'data-ag-wp-depth-sandwich';
  const cl = (v, lo, hi, fb) => { const n = Number(v); return Number.isFinite(n) ? (n < lo ? lo : n > hi ? hi : n) : fb; };

  function calcCoverRect(sw, sh, dw, dh, fx, fy, contain) {
    const sW = Math.max(1, Number(sw) || 1), sH = Math.max(1, Number(sh) || 1);
    const sc = contain ? Math.min(dw / sW, dh / sH) : Math.max(dw / sW, dh / sH);
    const drawW = sW * sc, drawH = sH * sc;
    return { dx: (dw - drawW) * cl(fx, 0, 1, 0.5), dy: (dh - drawH) * cl(fy, 0, 1, 0.42), drawW, drawH };
  }

  // 严格按序销毁 <video>：cancelVideoFrameCallback -> pause -> removeAttribute('src') -> load -> remove
  function destroyVideoStrict(videoEl, removeNode) {
    if (!videoEl) return;
    try { videoEl.muted = true; videoEl.volume = 0; } catch {}
    try {
      if (videoEl.__agRvfcHandle && typeof videoEl.cancelVideoFrameCallback === 'function') {
        videoEl.cancelVideoFrameCallback(videoEl.__agRvfcHandle);
      }
      videoEl.__agRvfcHandle = 0;
    } catch {}
    try { if (typeof videoEl.pause === 'function') videoEl.pause(); } catch {}
    try { if (typeof videoEl.removeAttribute === 'function') videoEl.removeAttribute('src'); } catch {}
    try { videoEl.src = ''; } catch {}
    try { if (typeof videoEl.load === 'function') videoEl.load(); } catch {}
    if (removeNode !== false) { try { videoEl.remove?.(); } catch {} }
  }

  function isSafeLoopbackAssetUrl(url) {
    const s = String(url || '').trim();
    return /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//i.test(s) || /^blob:/i.test(s);
  }

  function createStageBridgeController(ctx) {
    const {
      win, doc, markNoTrOwned, isDestroyed, isEnabled, isBrowserHoleActive, shouldPauseDynamic,
      getStateRef, getActiveSlot, getDnaData, getLayoutMetrics, getStageEl, getHomePlaque,
      onMasterDnaReady, onDepthStateChanged,
    } = ctx;

    const pickW = (key, rel) => (win && win[key]) || pickMod(key, rel);
    const getWebglMod = () => pickW('__agPrismWpWebglStage', './webgl-stage.js');
    const getVisionMod = () => pickW('__agPrismWpOpticsVision', './optics-vision.js');
    const getMasterMod = () => pickW('__agPrismWpMasterShaders', './master-shaders.js');
    const getLivingMod = () => pickW('__agPrismWpLivingStage', './living-stage.js');

    let webglCanvas = null, webglRenderer = null, attachedMediaImg = null;
    let masterActive = false, pendingDaylightMaster = false, masterBeautyImg = null, masterDepthImg = null, masterLoadToken = 0, masterLoadKey = '';
    let companionFgImg = null, companionFgUrl = '', companionDepthImg = null, companionDepthUrl = '', companionToken = 0;
    let fgCanvasEl = null, scratchCanvas = null, currentAct = 'focus-coding', lastVisualOpts = null, lastSandwichKey = '';
    let depthSandwichState = { active: false, tier: 'none', reason: 'inactive', overlapRatio: 0, confidence: 0 };
    const isWebglAlive = (stageEl) => Boolean(
      webglRenderer && webglRenderer.supported && (!webglRenderer.isAlive || webglRenderer.isAlive()) &&
      webglCanvas && (!stageEl || webglCanvas.parentElement === stageEl)
    );
    const clearWebglDepth = (rend, silent) => {
      if (!rend || !rend.supported) return;
      if (typeof rend.clearDepthMap === 'function') rend.clearDepthMap(Boolean(silent));
      else rend.setDepthMap(null);
    };

    const isEcoMode = () => {
      const lm = getLivingMod();
      if (lm && typeof lm.isPerformanceEcoMode === 'function') return lm.isPerformanceEcoMode(doc, win);
      const raw = String(doc.documentElement?.getAttribute?.('data-ag-cs-perf-mode') || '').trim().toLowerCase();
      return raw === 'performance' || raw === 'eco';
    };
    const isHardRelease = () => !isEnabled() || isBrowserHoleActive() || isEcoMode();
    const isReducedMotion = () => {
      const lm = getLivingMod();
      return lm && typeof lm.isReducedMotionActive === 'function'
        ? lm.isReducedMotionActive(doc, win)
        : doc.documentElement?.getAttribute?.('data-ag-cs-motion') === 'off';
    };
    const readMaxDpr = () => {
      const lm = getLivingMod();
      return lm && typeof lm.readPerfCaps === 'function' ? cl(lm.readPerfCaps(doc, win)?.maxDpr, 0.5, 1.5, 1.5) : 1.5;
    };

    function setDepthState(next, notify) {
      const changed = depthSandwichState.active !== next.active || depthSandwichState.tier !== next.tier || depthSandwichState.reason !== next.reason;
      depthSandwichState = {
        active: Boolean(next.active), tier: next.tier || 'none', reason: next.reason || 'inactive',
        overlapRatio: Number(cl(next.overlapRatio, 0, 1, 0).toFixed(4)),
        confidence: Number(cl(next.confidence, 0, 1, 0).toFixed(3)),
      };
      if (changed && notify !== false && typeof onDepthStateChanged === 'function') {
        try { onDepthStateChanged(depthSandwichState); } catch {}
      }
    }

    function restoreImgVis() { if (attachedMediaImg && attachedMediaImg.style) attachedMediaImg.style.opacity = ''; }

    function releaseWebglStage() {
      if (webglRenderer) { try { webglRenderer.destroy(); } catch {} webglRenderer = null; }
      if (webglCanvas) {
        try { webglCanvas.width = 0; webglCanvas.height = 0; } catch {}
        try { webglCanvas.remove?.(); } catch {}
        webglCanvas = null;
      }
      restoreImgVis();
    }

    function ensureWebglStage() {
      if (isDestroyed() || !isEnabled() || isEcoMode() || isBrowserHoleActive()) return null;
      const stageEl = getStageEl();
      const wgMod = getWebglMod();
      if (!stageEl || !wgMod || typeof wgMod.createWebglStageRenderer !== 'function') return null;
      if (isWebglAlive(stageEl)) return webglRenderer;
      releaseWebglStage();
      const cv = doc.createElement('canvas');
      cv.className = 'ag-prism-wp-webgl';
      markNoTrOwned(cv);
      cv.setAttribute('aria-hidden', 'true');
      cv.setAttribute('data-ag-wp-webgl', '1');
      stageEl.appendChild(cv);
      const rend = wgMod.createWebglStageRenderer(cv, {
        window: win, performanceMode: isEcoMode() ? 'performance' : 'balanced',
        maxDpr: readMaxDpr(), reducedMotion: isReducedMotion(),
      });
      if (!rend || !rend.supported) { try { rend?.destroy?.(); } catch {} try { cv.remove?.(); } catch {} return null; }
      webglCanvas = cv;
      webglRenderer = rend;
      webglRenderer.resize(Number(win.innerWidth) || 1440, Number(win.innerHeight) || 900, Number(win.devicePixelRatio) || 1);
      return webglRenderer;
    }

    function computeBlurStrength(act, baseBlurPx, moodTokens, lm, customized) {
      const bokeh = cl(moodTokens && moodTokens.bokehStrength, 0, 0.85, 0.28);
      const rawPx = cl(baseBlurPx, 0, 24, 0);
      const userBlur = cl(rawPx / 18, 0, 1, 0);
      if (act === 'home-editorial' || (lm && lm.scene === 'home')) return 0;
      if (customized || rawPx <= 0) return userBlur;
      return cl(Math.max(userBlur, bokeh * 0.24), 0, 1, 0);
    }

    function computeReadingRect(lm) {
      if (!lm || lm.scene === 'home') return [0, 0, 0, 0];
      const vw = Math.max(320, Number(win.innerWidth) || 1440), vh = Math.max(320, Number(win.innerHeight) || 900);
      const x0 = cl((lm.seatLeft + lm.colLeft) / vw, 0, 1, 0.2), y0 = cl(lm.seatTop / vh, 0, 1, 0.08);
      return [x0, y0, cl((lm.seatLeft + lm.colRight) / vw, x0, 1, 0.72), cl((lm.seatTop + lm.seatHeight) / vh, y0, 1, 0.96)];
    }

    function applyParamsToWebgl(opts) {
      if (!webglRenderer || !webglRenderer.supported) return;
      const o = opts || lastVisualOpts;
      if (!o) return;
      const lm = o.layoutMetrics || getLayoutMetrics();
      const dna = getDnaData(), sc = dna && dna.smartComposition;
      const blurStrength = computeBlurStrength(currentAct, o.blurPx, o.moodTokens, lm, Boolean(o.customized));
      const fo = o.focalOut || {};
      const focalX = cl(fo.objectPositionX !== undefined ? fo.objectPositionX / 100 : fo.fx, 0, 1, 0.5);
      const focalY = cl(fo.objectPositionY !== undefined ? fo.objectPositionY / 100 : fo.fy, 0, 1, 0.42);
      const agxKnee = cl(o.moodTokens && o.moodTokens.agxKnee, 0.6, 0.95, 0.82);
      const expBias = cl(o.moodTokens && o.moodTokens.exposureBias, -0.2, 0.2, 0);
      const rolloff = cl(o.highlightRolloff, 0, 1, 0);
      const userExp = cl(o.exposure, 0.05, 0.95, 0.40);
      const expT = cl((userExp - 0.05) / 0.90, 0, 1, 0.389);
      const glExposure = rolloff > 0
        ? cl(rolloff * (0.76 + expT * 0.48) + expBias * 0.35, 0.62, 1.22, rolloff)
        : cl(0.66 + expT * 0.56 + expBias * 0.35, 0.55, 1.25, 1.0);
      const hasDepth = Boolean(masterDepthImg || companionDepthImg);

      webglRenderer.setParams({
        focalX, focalY,
        subjectX: cl(sc ? sc.focalX : fo.fx, 0.1, 0.9, 0.5),
        subjectY: cl(sc ? sc.focalY : fo.fy, 0.1, 0.9, 0.42),
        subjectRadius: 0.24, blurStrength,
        agxMix: cl(0.45 + (0.92 - agxKnee) * 1.4, 0.35, 0.88, 0.68),
        exposure: glExposure, actDim: 0, hitlGlow: 0,
        parallaxStrength: hasDepth && !isReducedMotion() && o.vibe !== 'static' ? 0.018 : 0,
        opacity: 1, fit: o.fit === 'contain' ? 'contain' : 'cover', isLight: Boolean(o.prof && o.prof.isLight),
        reducedMotion: isReducedMotion(), maxDpr: readMaxDpr(),
        scrimRgb: (o.tokens && o.tokens.l0) || (o.prof && o.prof.scrimRgb) || [11, 11, 14],
        accentRgb: o.activeRimRgb || (o.prof && o.prof.accentRgb) || [91, 137, 214],
        readingRect: computeReadingRect(lm), paused: Boolean(o.paused), durationMs: 320,
      });
    }

    function loadCrossOriginImage(url, onOk, onErr) {
      const ImgCtor = win.Image || (typeof Image === 'function' ? Image : null);
      let img = null;
      if (typeof ImgCtor === 'function') { try { img = new ImgCtor(); } catch { img = null; } }
      if (!img && typeof doc.createElement === 'function') img = doc.createElement('img');
      if (!img) { onErr?.(); return null; }
      try { img.crossOrigin = 'anonymous'; img.setAttribute?.('crossorigin', 'anonymous'); } catch {}
      img.addEventListener?.('load', () => onOk?.(img));
      img.addEventListener?.('error', () => onErr?.());
      img.src = url;
      return img;
    }

    function clearCompanions() { companionToken += 1; companionFgImg = companionDepthImg = null; companionFgUrl = companionDepthUrl = ''; }

    function loadCompanionsForSpec(spec) {
      const wantFg = spec && isSafeLoopbackAssetUrl(spec.companionFgUrl) ? spec.companionFgUrl : '';
      const wantDepth = spec && isSafeLoopbackAssetUrl(spec.companionDepthUrl) ? spec.companionDepthUrl : '';
      if (wantFg === companionFgUrl && wantDepth === companionDepthUrl) return;
      clearCompanions();
      companionFgUrl = wantFg; companionDepthUrl = wantDepth;
      const tok = companionToken;
      if (wantFg) {
        loadCrossOriginImage(wantFg, (img) => {
          if (isDestroyed() || tok !== companionToken) return;
          companionFgImg = img; lastSandwichKey = ''; syncDepthSandwich(true);
        }, () => { if (tok === companionToken) companionFgImg = null; });
      }
      if (wantDepth) {
        loadCrossOriginImage(wantDepth, (img) => {
          if (isDestroyed() || tok !== companionToken) return;
          companionDepthImg = img;
          if (webglRenderer && webglRenderer.supported) webglRenderer.setDepthMap(img);
          lastSandwichKey = ''; syncDepthSandwich(true);
        }, () => { if (tok === companionToken) companionDepthImg = null; });
      }
    }

    function attachStaticImage(imgEl, spec) {
      if (isDestroyed() || !imgEl) return false;
      if (attachedMediaImg && attachedMediaImg !== imgEl) restoreImgVis();
      masterLoadToken += 1; masterActive = pendingDaylightMaster = false; masterBeautyImg = masterDepthImg = null; masterLoadKey = '';
      attachedMediaImg = imgEl;
      loadCompanionsForSpec(spec);
      if (isHardRelease()) { releaseWebglStage(); syncDepthSandwich(true); return false; }
      const rend = ensureWebglStage();
      if (!rend || !rend.setImage(imgEl, { immediate: isReducedMotion() || shouldPauseDynamic(), clearDepth: !companionDepthImg })) {
        releaseWebglStage(); syncDepthSandwich(true); return false;
      }
      if (companionDepthImg) rend.setDepthMap(companionDepthImg);
      if (imgEl.style) imgEl.style.opacity = '0';
      const paused = shouldPauseDynamic();
      applyParamsToWebgl(lastVisualOpts ? { ...lastVisualOpts, paused } : { paused });
      if (paused) rend.renderOnce();
      syncDepthSandwich(true);
      return true;
    }

    function resolveDaylightMasterUrls() {
      const st = getStateRef();
      const assets = st && st.masterAssets && st.masterAssets['daylight-blinds'];
      if (assets && isSafeLoopbackAssetUrl(assets.beauty)) {
        return { beauty: assets.beauty, depth: isSafeLoopbackAssetUrl(assets.depth) ? assets.depth : '' };
      }
      const mMod = getMasterMod(), base = st && st.studioBaseUrl ? st.studioBaseUrl : '';
      if (base && mMod && typeof mMod.getMasterWorldMeta === 'function') {
        const meta = mMod.getMasterWorldMeta('daylight-blinds', base);
        if (meta && meta.assets && isSafeLoopbackAssetUrl(meta.assets.beauty)) {
          return { beauty: meta.assets.beauty, depth: isSafeLoopbackAssetUrl(meta.assets.depth) ? meta.assets.depth : '' };
        }
      }
      return null;
    }

    function mountDaylightMasterWebgl(paused, emitDna) {
      if (isDestroyed() || !masterBeautyImg || isHardRelease()) return false;
      const rend = ensureWebglStage();
      if (!rend || !rend.setImage(masterBeautyImg, { immediate: isReducedMotion() || paused, clearDepth: !masterDepthImg })) {
        masterActive = pendingDaylightMaster = false;
        releaseWebglStage();
        return false;
      }
      if (masterDepthImg) rend.setDepthMap(masterDepthImg);
      masterActive = true;
      if (emitDna && typeof onMasterDnaReady === 'function') { try { onMasterDnaReady(masterBeautyImg); } catch {} }
      applyParamsToWebgl(lastVisualOpts ? { ...lastVisualOpts, paused: Boolean(paused) } : { paused: Boolean(paused) });
      if (paused) rend.renderOnce();
      lastSandwichKey = '';
      syncDepthSandwich(true);
      return true;
    }

    function attachDaylightBlindsMaster(onFallback2D) {
      if (isDestroyed() || !isEnabled()) return false;
      restoreImgVis(); attachedMediaImg = null; clearCompanions();
      const urls = resolveDaylightMasterUrls(), wgMod = getWebglMod();
      if (!urls || isEcoMode() || !wgMod || typeof wgMod.createWebglStageRenderer !== 'function') {
        masterActive = pendingDaylightMaster = false; releaseWebglStage(); clearDepthSandwich(false); return false;
      }
      const key = `${urls.beauty}|${urls.depth}`;
      if (masterLoadKey === key && masterBeautyImg && (masterActive || pendingDaylightMaster)) {
        if (!isHardRelease() && !isWebglAlive(getStageEl())) {
          if (!mountDaylightMasterWebgl(shouldPauseDynamic(), false)) onFallback2D?.();
        } else if (isWebglAlive(getStageEl())) {
          applyParamsToWebgl(lastVisualOpts); syncDepthSandwich(false);
        }
        return true;
      }
      const tok = ++masterLoadToken;
      masterLoadKey = key; masterActive = false; pendingDaylightMaster = true; masterBeautyImg = masterDepthImg = null;
      let beautyDone = false, depthDone = !urls.depth;
      const tryFinish = () => {
        if (isDestroyed() || !isEnabled() || tok !== masterLoadToken || !beautyDone || !depthDone) return;
        if (isHardRelease()) { onFallback2D?.(); return; }
        if (!mountDaylightMasterWebgl(shouldPauseDynamic(), true)) onFallback2D?.();
      };
      loadCrossOriginImage(urls.beauty, (img) => {
        if (!isDestroyed() && tok === masterLoadToken) { masterBeautyImg = img; beautyDone = true; tryFinish(); }
      }, () => {
        if (!isDestroyed() && tok === masterLoadToken) {
          masterActive = pendingDaylightMaster = false; masterBeautyImg = masterDepthImg = null;
          releaseWebglStage(); onFallback2D?.();
        }
      });
      if (urls.depth) {
        loadCrossOriginImage(urls.depth, (dImg) => {
          if (!isDestroyed() && tok === masterLoadToken) { masterDepthImg = dImg; depthDone = true; tryFinish(); }
        }, () => {
          if (!isDestroyed() && tok === masterLoadToken) { masterDepthImg = null; depthDone = true; tryFinish(); }
        });
      }
      return true;
    }

    function ensureFgCanvas() {
      if (isDestroyed() || !doc.body) return null;
      if (fgCanvasEl && fgCanvasEl.parentElement === doc.body) return fgCanvasEl;
      try { doc.getElementById?.(FG_CANVAS_ID)?.remove?.(); } catch {}
      const cv = doc.createElement('canvas');
      cv.id = FG_CANVAS_ID; cv.className = 'ag-prism-wp-fg-canvas';
      markNoTrOwned(cv); cv.setAttribute('aria-hidden', 'true'); cv.setAttribute('data-prism-ignore', '1');
      if (cv.style) cv.style.pointerEvents = 'none';
      doc.body.appendChild(cv);
      fgCanvasEl = cv;
      return fgCanvasEl;
    }

    function clearDepthSandwich(removeAttr, reason) {
      if (fgCanvasEl) { try { fgCanvasEl.width = fgCanvasEl.height = 0; fgCanvasEl.remove?.(); } catch {} fgCanvasEl = null; }
      try { doc.getElementById?.(FG_CANVAS_ID)?.remove?.(); } catch {}
      lastSandwichKey = '';
      const html = doc.documentElement;
      if (html) { if (removeAttr) html.removeAttribute?.(DEPTH_ATTR); else if (isEnabled()) html.setAttribute?.(DEPTH_ATTR, 'off'); }
      setDepthState({ active: false, tier: 'none', reason: reason || 'inactive', overlapRatio: 0, confidence: 0 }, true);
    }

    function drawTier1Fg(fgImg, fit, fx, fy) {
      const vw = Math.max(320, Number(win.innerWidth) || 1440), vh = Math.max(320, Number(win.innerHeight) || 900);
      const dpr = cl(Number(win.devicePixelRatio) || 1, 0.5, readMaxDpr(), 1);
      const cw = Math.min(2560, Math.round(vw * dpr)), ch = Math.min(1440, Math.round(vh * dpr));
      const cv = ensureFgCanvas();
      if (!cv) return false;
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
      const c2d = cv.getContext && cv.getContext('2d');
      if (!c2d || typeof c2d.drawImage !== 'function') return false;
      const r = calcCoverRect(fgImg.naturalWidth || fgImg.width || cw, fgImg.naturalHeight || fgImg.height || ch, cw, ch, fx, fy, fit === 'contain');
      c2d.clearRect(0, 0, cw, ch); c2d.drawImage(fgImg, r.dx, r.dy, r.drawW, r.drawH);
      return true;
    }

    function drawTier2AutoSandwich(srcImg, fit, fx, fy, plaqueRect) {
      const vm = getVisionMod();
      if (!vm || typeof vm.extractForegroundDepthMask !== 'function') return { ok: false, reason: 'vision-unavailable' };
      const vw = Math.max(320, Number(win.innerWidth) || 1440), vh = Math.max(320, Number(win.innerHeight) || 900);
      const sw = Number(srcImg.naturalWidth || srcImg.width) || 0, sh = Number(srcImg.naturalHeight || srcImg.height) || 0;
      if (sw < 16 || sh < 16) return { ok: false, reason: 'image-not-ready' };

      const sampW = 160, sampH = Math.max(48, Math.min(120, Math.round((vh / vw) * sampW)));
      if (!scratchCanvas && typeof doc.createElement === 'function') scratchCanvas = doc.createElement('canvas');
      if (!scratchCanvas) return { ok: false, reason: 'no-scratch-canvas' };
      scratchCanvas.width = sampW; scratchCanvas.height = sampH;
      const sCtx = scratchCanvas.getContext && scratchCanvas.getContext('2d', { willReadFrequently: true });
      if (!sCtx || typeof sCtx.drawImage !== 'function' || typeof sCtx.getImageData !== 'function') return { ok: false, reason: 'no-2d-context' };
      const sr = calcCoverRect(sw, sh, sampW, sampH, fx, fy, fit === 'contain');
      sCtx.clearRect(0, 0, sampW, sampH); sCtx.drawImage(srcImg, sr.dx, sr.dy, sr.drawW, sr.drawH);
      let imgData = null;
      try { imgData = sCtx.getImageData(0, 0, sampW, sampH); } catch { imgData = null; }
      if (!imgData || !imgData.data) return { ok: false, reason: 'tainted-canvas' };

      const dna = getDnaData();
      const res = vm.extractForegroundDepthMask(imgData.data, sampW, sampH, dna && dna.smartComposition, plaqueRect);
      if (!res || !res.eligible || !res.alphaMask) {
        return { ok: false, reason: (res && res.reason) || 'gate-rejected', overlapRatio: (res && res.metrics && res.metrics.overlapRatio) || 0 };
      }

      const dpr = cl(Number(win.devicePixelRatio) || 1, 0.5, readMaxDpr(), 1);
      const cw = Math.min(1920, Math.round(vw * dpr)), ch = Math.min(1080, Math.round(vh * dpr));
      const cv = ensureFgCanvas(), fCtx = cv && cv.getContext && cv.getContext('2d');
      if (!cv || !fCtx) return { ok: false, reason: 'no-fg-ctx' };
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }

      const maskCv = doc.createElement('canvas');
      maskCv.width = res.width; maskCv.height = res.height;
      const mCtx = maskCv.getContext && maskCv.getContext('2d');
      if (!mCtx || typeof mCtx.createImageData !== 'function') return { ok: false, reason: 'no-mask-ctx' };
      const mData = mCtx.createImageData(res.width, res.height), px = mData.data;
      for (let i = 0; i < res.alphaMask.length; i++) { const o = i * 4; px[o] = px[o + 1] = px[o + 2] = 255; px[o + 3] = res.alphaMask[i]; }
      mCtx.putImageData(mData, 0, 0);

      const fr = calcCoverRect(sw, sh, cw, ch, fx, fy, fit === 'contain');
      fCtx.save(); fCtx.clearRect(0, 0, cw, ch);
      fCtx.globalCompositeOperation = 'source-over'; fCtx.drawImage(srcImg, fr.dx, fr.dy, fr.drawW, fr.drawH);
      fCtx.globalCompositeOperation = 'destination-in'; fCtx.drawImage(maskCv, 0, 0, cw, ch);
      fCtx.restore();
      maskCv.width = maskCv.height = 0;
      return { ok: true, overlapRatio: res.overlapRatio, confidence: res.confidence };
    }

    function syncDepthSandwich(force) {
      if (isDestroyed() || !isEnabled()) { clearDepthSandwich(true, 'disabled'); return depthSandwichState; }
      const slot = getActiveSlot(), adv = (slot && slot.advanced) || {}, lm = getLayoutMetrics();
      const isHomeAct = lm.scene === 'home' && currentAct === 'home-editorial';
      if (isBrowserHoleActive() || adv.depthSandwich === 'off') {
        clearDepthSandwich(false, adv.depthSandwich === 'off' ? 'user-disabled' : 'browser-hole'); return depthSandwichState;
      }
      if (lastVisualOpts && lastVisualOpts.moodTokens && lastVisualOpts.moodTokens.depthSandwichAllowed === false) {
        clearDepthSandwich(false, 'mood-disabled'); return depthSandwichState;
      }
      if (!isHomeAct) { clearDepthSandwich(false, 'non-home-act'); return depthSandwichState; }
      const plaque = getHomePlaque();
      const plaqueRect = plaque && typeof plaque.getPlaqueRectRatio === 'function' ? plaque.getPlaqueRectRatio() : null;
      if (!plaque || !plaque.hasPlaque?.() || !plaqueRect) { clearDepthSandwich(false, 'no-visible-plaque'); return depthSandwichState; }
      const activeBeauty = masterActive ? masterBeautyImg : attachedMediaImg;
      if (!activeBeauty) { clearDepthSandwich(false, 'non-static-media'); return depthSandwichState; }

      const fit = (lastVisualOpts && lastVisualOpts.fit) || slot.fit || 'cover';
      const focal = (lastVisualOpts && lastVisualOpts.focalOut) || { objectPositionX: 50, objectPositionY: 42 };
      const fx = cl(focal.objectPositionX !== undefined ? focal.objectPositionX / 100 : focal.fx, 0, 1, 0.5);
      const fy = cl(focal.objectPositionY !== undefined ? focal.objectPositionY / 100 : focal.fy, 0, 1, 0.42);
      const vw = Number(win.innerWidth) || 1440, vh = Number(win.innerHeight) || 900;
      const sigKey = `${masterActive ? 'm' : 'i'}|${activeBeauty.src || ''}|${companionFgUrl}|${companionDepthUrl}|${Boolean(masterDepthImg)}|${fit}|${Math.round(fx * 100)}|${Math.round(fy * 100)}|${vw}x${vh}|${plaqueRect.x.toFixed(2)},${plaqueRect.y.toFixed(2)}`;
      if (!force && sigKey === lastSandwichKey) return depthSandwichState;
      lastSandwichKey = sigKey;
      const html = doc.documentElement;

      // Tier 1A: 旁车 .fg.png
      if (companionFgImg && drawTier1Fg(companionFgImg, fit, fx, fy)) {
        html?.setAttribute?.(DEPTH_ATTR, 'on');
        setDepthState({ active: true, tier: 'tier1-fg', reason: 'companion-fg', overlapRatio: 0.2, confidence: 1 }, true);
        return depthSandwichState;
      }
      // Tier 1B: 16-bit 深度图（daylight-blinds 母带或旁车 .depth.png）
      const depthImg = masterActive ? masterDepthImg : companionDepthImg, wgMod = getWebglMod();
      if (depthImg && wgMod && typeof wgMod.extractDepthForegroundCanvas === 'function') {
        const dpr = cl(Number(win.devicePixelRatio) || 1, 0.5, readMaxDpr(), 1);
        const cv = ensureFgCanvas();
        const out = cv ? wgMod.extractDepthForegroundCanvas(depthImg, masterActive ? 0.48 : 0.50, cv, {
          sourceImage: activeBeauty, width: Math.min(640, Math.round(vw * dpr)), height: Math.min(360, Math.round(vh * dpr)),
          fit, focalX: fx, focalY: fy, document: doc,
        }) : null;
        const ratio = out && out.__agDepthMeta ? out.__agDepthMeta.foregroundRatio : 0;
        if (out && ratio >= 0.02 && ratio <= 0.78) {
          html?.setAttribute?.(DEPTH_ATTR, 'on');
          setDepthState({ active: true, tier: 'tier1-depth', reason: masterActive ? 'master-depth-16bit' : 'companion-depth', overlapRatio: ratio, confidence: 1 }, true);
          return depthSandwichState;
        }
      }
      // Tier 2: 纯 JS 四重门控自动彩蛋
      const t2 = drawTier2AutoSandwich(activeBeauty, fit, fx, fy, plaqueRect);
      if (t2.ok) {
        html?.setAttribute?.(DEPTH_ATTR, 'on');
        setDepthState({ active: true, tier: 'tier2-auto', reason: '4gate-passed', overlapRatio: t2.overlapRatio, confidence: t2.confidence }, true);
        return depthSandwichState;
      }
      clearDepthSandwich(false, t2.reason || 'tier2-rejected');
      setDepthState({ active: false, tier: 'tier2-rejected', reason: t2.reason || 'gate-rejected', overlapRatio: t2.overlapRatio || 0, confidence: 0 }, true);
      return depthSandwichState;
    }

    function syncVisualState(opts) {
      lastVisualOpts = opts || lastVisualOpts;
      if (isDestroyed() || !isEnabled()) return;
      if (isHardRelease()) {
        releaseWebglStage();
      } else {
        const paused = Boolean((opts && opts.paused !== undefined) ? opts.paused : shouldPauseDynamic());
        if ((masterActive || pendingDaylightMaster) && masterBeautyImg) {
          if (!webglRenderer) mountDaylightMasterWebgl(paused, !masterActive);
          else {
            applyParamsToWebgl(lastVisualOpts ? { ...lastVisualOpts, paused } : { paused });
            if (paused) webglRenderer.renderOnce();
          }
        } else if (attachedMediaImg) {
          if (!webglRenderer) {
            const rend = ensureWebglStage();
            if (rend && rend.setImage(attachedMediaImg, { immediate: true })) {
              if (companionDepthImg) rend.setDepthMap(companionDepthImg);
              if (attachedMediaImg.style) attachedMediaImg.style.opacity = '0';
              applyParamsToWebgl(lastVisualOpts ? { ...lastVisualOpts, paused } : { paused });
              if (paused) rend.renderOnce();
            }
          } else {
            applyParamsToWebgl(lastVisualOpts ? { ...lastVisualOpts, paused } : { paused });
            if (paused) webglRenderer.renderOnce();
          }
        }
      }
      syncDepthSandwich(false);
    }

    function syncLifecycle(paused) {
      if (isDestroyed()) return;
      if (isHardRelease()) {
        releaseWebglStage();
        if (!isEnabled() || isBrowserHoleActive()) clearDepthSandwich(!isEnabled(), 'lifecycle-hidden');
        return;
      }
      const hasMaster = Boolean((masterActive || pendingDaylightMaster) && masterBeautyImg);
      if (paused) {
        if (webglRenderer) webglRenderer.setParams({ paused: true });
        else if (hasMaster || attachedMediaImg) syncVisualState(lastVisualOpts ? { ...lastVisualOpts, paused: true } : { paused: true });
        return;
      }
      if (!webglRenderer && (hasMaster || attachedMediaImg)) {
        syncVisualState(lastVisualOpts ? { ...lastVisualOpts, paused: false } : { paused: false });
      } else if (webglRenderer) {
        webglRenderer.setParams({ paused: false });
        if (lastVisualOpts) applyParamsToWebgl({ ...lastVisualOpts, paused: false });
      }
    }

    function setTheaterAct(act) {
      const next = String(act || 'focus-coding');
      if (currentAct === next) return;
      currentAct = next; applyParamsToWebgl(lastVisualOpts); syncDepthSandwich(false);
    }

    function setPointer(nx, ny) {
      if (isDestroyed() || isReducedMotion() || isEcoMode()) return;
      if (webglRenderer && webglRenderer.supported) webglRenderer.setPointer(nx, ny);
      if (fgCanvasEl && fgCanvasEl.style && depthSandwichState.active) {
        fgCanvasEl.style.transform = `translate3d(${(-cl(nx, -1, 1, 0) * 6).toFixed(2)}px,${(-cl(ny, -1, 1, 0) * 4).toFixed(2)}px,0)`;
      }
    }

    function triggerCompletionRipple(ms) {
      if (!isDestroyed() && !isReducedMotion() && !isEcoMode() && webglRenderer && webglRenderer.supported) {
        webglRenderer.triggerCompletionRipple(cl(ms, 180, 900, 600));
      }
    }

    function resize() {
      if (isDestroyed()) return;
      if (webglRenderer && webglRenderer.supported) webglRenderer.resize(Number(win.innerWidth) || 1440, Number(win.innerHeight) || 900, Number(win.devicePixelRatio) || 1);
      if (depthSandwichState.active) syncDepthSandwich(true);
    }

    function unmountMedia(opts) {
      const keepWebgl = Boolean(opts && opts.preserveWebgl) && !isHardRelease() && isWebglAlive(getStageEl());
      masterLoadToken += 1; masterActive = pendingDaylightMaster = false; masterBeautyImg = masterDepthImg = null; masterLoadKey = '';
      restoreImgVis(); attachedMediaImg = null;
      clearCompanions();
      if (keepWebgl) {
        clearWebglDepth(webglRenderer, true);
        clearDepthSandwich(false, 'media-switching');
      } else {
        releaseWebglStage();
        clearDepthSandwich(false, 'media-unmounted');
      }
    }

    function teardownAll() {
      masterLoadToken += 1; masterActive = pendingDaylightMaster = false; masterBeautyImg = masterDepthImg = attachedMediaImg = lastVisualOpts = null; masterLoadKey = '';
      clearCompanions(); releaseWebglStage(); clearDepthSandwich(true, 'teardown');
      if (scratchCanvas) { try { scratchCanvas.width = scratchCanvas.height = 0; } catch {} scratchCanvas = null; }
    }

    return {
      attachStaticImage, attachDaylightBlindsMaster, syncVisualState, syncLifecycle, syncDepthSandwich, clearDepthSandwich,
      setTheaterAct, setPointer, triggerCompletionRipple, resize, releaseWebglStage, unmountMedia, teardownAll, destroyVideoStrict,
      isMasterActive: () => masterActive,
      isWebglActive: () => Boolean(webglRenderer && webglRenderer.supported && webglCanvas && webglCanvas.parentElement),
      getDepthSandwichState: () => ({ ...depthSandwichState }),
    };
  }

  const exported = { FG_CANVAS_ID, DEPTH_ATTR, destroyVideoStrict, createStageBridgeController };
  G.__agPrismWpStageBridge = exported;
  if (typeof window !== 'undefined') window.__agPrismWpStageBridge = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
