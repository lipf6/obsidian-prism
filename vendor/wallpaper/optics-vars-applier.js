// Obsidian Prism - Ch7 L1 CSS Variables & Zonal Optics Applier
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;
  const req = typeof require === 'function' ? require : null;
  const pick = (k, r, opt) => G[k] || (typeof window !== 'undefined' && window[k]) || (req ? (opt ? (() => { try { return req(r); } catch { return null; } })() : req(r)) : null);
  const cMod = pick('__agPrismWpOpticsColor', './optics-color.js'), vMod = pick('__agPrismWpOpticsVision', './optics-vision.js', true);
  const dMod = pick('__agPrismWpOpticsDna', './optics-dna.js'), tMod = pick('__agPrismWpOpticsTokens', './optics-tokens.js');
  const C = pick('__agPrismWpOpticsCss', './optics-css.js'), lMod = pick('__agPrismWpLivingStage', './living-stage.js');
  const { clampNum: cl, rgbTuple, rgbCss, rgbToHex } = cMod;
  const { isReducedMotionActive: isRM, isPerformanceEcoMode: isEco } = lMod;

  const TINT_A = C.WALLPAPER_ADAPTIVE_TINT_ATTR || 'data-ag-wp-adaptive-tint', TINT_S = C.WALLPAPER_TINT_ATTR || 'data-ag-wp-tint';
  const PERS_A = C.WALLPAPER_PERSONA_ATTR || 'data-ag-wp-persona', MONO_A = C.WALLPAPER_MONO_ATTR || 'data-ag-wp-mono';
  const VBLUR_A = 'data-ag-wp-video-blur', BAURA_A = 'data-ag-wp-bottom-aura', BRIGHT_A = 'data-ag-wp-bright-veil';
  const WP = '--ag-prism-wp-';
  const FOCAL_V = ['--ag-wp-focal-x', '--ag-wp-focal-y', '--ag-wp-yield-shift-x'];
  const AP_KEYS = 'ap-l:apL ap-t:apT ap-r:apR ap-b:apB ap-w:apW ap-h:apH sb-ap-t:sbApT sb-ap-b:sbApB sb-ap-h:sbApH plaque-left:plaqueLeft'.split(' ').map((s) => s.split(':'));
  const DP_KEYS = 'vibrant-rgb:vibrantTuple vibrant-hex:vibrantHex vibrant-soft:vibrantSoft vibrant-border:vibrantBorder muted-rgb:mutedTuple muted-hex:mutedHex surface-tint-rgb:surfaceTintTuple surface-paper-bg:surfacePaperBg surface-border:surfaceBorder refract-color:refractColor'.split(' ').map((s) => s.split(':'));
  const f3 = (v) => v.toFixed(3), n3 = (v) => String(+v.toFixed(3));

  function fallbackZonal(mood, exp, sm) {
    const s = sm === 'smoked' || (sm !== 'clear' && mood === 'focus'), t = cl((Number(exp) - 0.05) / 0.9, 0, 1, 0.39);
    const rd = s ? 0.78 - t * 0.1 : 0.4 - t * 0.14;
    return { readingAlpha: +rd.toFixed(3), sidebarAlpha: s ? 0.72 : 0.52, topbarAlpha: s ? 0.62 : 0.52, auxAlpha: s ? 0.7 : 0.56, inputAlpha: s ? 0.74 : 0.65, scrimDimAlpha: s ? 0.13 : 0.09, glassBlurPx: s ? (mood === 'focus' ? 18 : 14) : 10, glassSaturatePct: 108, surfaceMode: s ? 'smoked' : 'clear' };
  }

  function resolveStageProfile(cu) {
    const p = cu?.getThemeProfile?.();
    if (!p) return cMod.DEFAULT_THEME_PROFILES['obsidian-dark'];
    if (p.isLight) return p.glassRgb || p.scrimRgb ? p : cMod.DEFAULT_THEME_PROFILES[p.isWarm ? 'alabaster-light' : 'crystal-light'];
    return p;
  }

  function createCssVarsApplier(ctx) {
    const {
      win, doc, rt, isPaused, sCacheRef, setSD, setAD, clearHProps,
      syncVarsTag, syncDockOpenAttr, syncWpLiveAttr, syncBrandPriorityVars,
      resetStageTransform, emitVars, ensureStyleTag, syncParallaxListener,
    } = ctx;

    return function applyCssVarsNow() {
      if (rt.destroyed || !rt.state.enabled) return;
      const h = doc.documentElement; if (!h?.style?.setProperty) return;
      const cu = rt.curator, st = rt.state, prof = resolveStageProfile(cu), isL = Boolean(prof.isLight), slot = cu.getActiveSlot(), adv = slot.advanced || {};
      const cssMode = isL ? 'light' : 'dark';
      if (rt.appliedCssMode !== cssMode) ensureStyleTag();
      const curMk = cu.getCurrentMediaKey();
      const rawFbDna = !rt.dnaData || Boolean(rt.dnaData.isFallbackDna) || (rt.dnaData.pixelCount || 0) < 4;
      if (rawFbDna && curMk && dMod.getCachedDna) {
        const pol = cu.getThemeProfile?.()?.isLight ? 'light' : 'dark';
        const cached = dMod.getCachedDna(curMk, pol) || (pol !== 'dark' ? dMod.getCachedDna(curMk, 'dark') : null);
        if (cached && !cached.isFallbackDna && (cached.pixelCount || 0) >= 4) {
          rt.dnaData = cached;
          if (!rt.paletteData || rt.paletteData.isFallbackDna || (rt.paletteData.pixelCount || 0) < 4) rt.paletteData = cached;
        }
      }
      const isFbDna = !rt.dnaData || Boolean(rt.dnaData.isFallbackDna) || (rt.dnaData.pixelCount || 0) < 4;
      const coldExtWait = Boolean(isFbDna && rt.mediaTag && rt.mediaTag !== 'CANVAS');
      const fbSeedRgb = coldExtWait ? [148, 156, 170] : prof.accentRgb;
      const dna = isFbDna ? Object.assign(dMod.buildFallbackDna(fbSeedRgb, isL), { isFallbackDna: true }) : rt.dnaData;
      const staleFbPal = Boolean(rt.paletteData && (rt.paletteData.isFallbackDna || (!isFbDna && rt.paletteData !== dna && (rt.paletteData.pixelCount || 0) === 0)));
      const pal = (!rt.paletteData || staleFbPal) ? dna : rt.paletteData;
      if (!isFbDna && rt.paletteData !== pal) rt.paletteData = pal;
      const sws = pal.swatches || [];
      const activeSw = sws[cl(adv.selectedSwatchIndex, 0, Math.max(0, sws.length - 1), 0)] || { rgb: fbSeedRgb };
      rt.activeRimRgb = (activeSw.rgb || fbSeedRgb).slice();

      const useV2 = Boolean(st._hasV2), stage = slot.stage === 'island' || slot.stage === 'aperture' ? slot.stage : 'melt';
      const exp = cl(useV2 ? slot.exposure : st.opacity, 0.05, 0.95, 0.4), expT = cl((exp - 0.05) / 0.9, 0, 1, 0.39);
      const rawB = cl(useV2 ? slot.blurPx : st.blurPx, 0, 24, 0), eco = isEco(doc, win);
      const isCust = cu.isMediaCustomized(curMk) || (rawB > 0 && rt.lastCuratedMediaKey === curMk);
      const blurPx = eco && useV2 && !isCust ? 0 : rawB;
      const mediaOp = useV2 ? cl(0.28 + Math.pow(expT, 0.72) * 0.72, 0.28, 1, 0.64) : exp;
      const fit = (useV2 ? slot.fit : st.fit) === 'contain' ? 'contain' : 'cover';
      const blurPad = blurPx > 0 ? Math.min(48, Math.ceil(blurPx * 2)) : 0;

      const tintOn = st.adaptiveTint !== false, tintVal = tintOn ? '1' : '0';
      const tok = cMod.deriveCohesiveSurfaceTokens(tintOn && !coldExtWait ? rt.activeRimRgb : fbSeedRgb, prof, cl(adv.surfaceCohesion, 0, 1, 0.75));
      const mood = slot.directorMood || 'auto', mTok = tMod.resolveDirectorMoodTokens?.(mood, dna, isL) || null;
      const xp = tMod.computeCrossThemeProtection(dna, isL, mood);
      const wcag = adv.wcagLock !== false, sMode = (mood === 'focus' || stage === 'island') ? 'smoked' : 'clear';
      rt.highlightRolloff = xp.highlightRolloff;

      const isVid = rt.mediaTag === 'VIDEO', isLive = rt.mediaTag === 'LIVE_SCENE', vidOrLiveBlurOn = (isVid || isLive) && blurPx > 0.2;
      const blurStr = `${blurPx > 0 && blurPx < 1 ? +blurPx.toFixed(1) : Math.round(blurPx)}px`;
      let fExpr = 'none';
      if (isVid || isLive) { if (vidOrLiveBlurOn) fExpr = `blur(${blurStr})`; }
      else {
        const fp = [];
        if (blurPx > 0) fp.push(`blur(${blurStr})`);
        if (rt.highlightRolloff > 0) fp.push(`brightness(${rt.highlightRolloff}) contrast(1.04) saturate(1.04)`);
        if (fp.length) fExpr = fp.join(' ');
      }

      const zDna = (isFbDna && rt.mediaTag && rt.mediaTag !== 'CANVAS')
        ? { ...dna, meanLuma: 0.58, p85Luma: 0.72, topRowGlare: 0.58, gridLuma: [[0.58, 0.58, 0.58, 0.58], [0.58, 0.58, 0.58, 0.58], [0.58, 0.58, 0.58, 0.58]] }
        : dna;
      const z = tMod.computeZonalSmokedGlassAlphas ? tMod.computeZonalSmokedGlassAlphas(zDna, mood, exp, isL, wcag, sMode) : fallbackZonal(mood, exp, sMode);
      const veilBase = prof.isWarm ? [252, 248, 242] : [246, 249, 255];
      const veilTint = tintOn && !coldExtWait ? rt.activeRimRgb : veilBase;
      const veilRgb = [0, 1, 2].map((i) => Math.round(cl(veilBase[i] * 0.93 + veilTint[i] * 0.07, 236, 255, veilBase[i])));
      const gRgb = Array.isArray(tok.glassRgb) && tok.glassRgb.length >= 3 ? tok.glassRgb : (isL ? veilRgb : tok.l1);
      const gCss = tok.glassCss || rgbTuple(gRgb);
      const gRim = isL ? (prof.isWarm ? 'rgba(255,252,246,0.82)' : 'rgba(255,255,255,0.78)') : (tok.glassRimCss || 'rgba(255,255,255,0.09)');
      const gBd = isL ? (prof.isWarm ? 'rgba(68,52,36,0.10)' : 'rgba(15,23,42,0.09)') : (tok.glassBorderCss || 'rgba(255,255,255,0.08)');
      const lm = rt.layoutMetrics;
      const readA = cl(z.readingAlpha, isL ? 0.50 : 0.1, 0.86, isL ? 0.62 : 0.36);
      const sideA = cl(z.sidebarAlpha, isL ? 0.66 : 0.34, 0.88, isL ? 0.72 : 0.54), topA = cl(z.topbarAlpha, isL ? 0.62 : 0.2, 0.90, 0.68);
      const auxA = cl(z.auxAlpha, isL ? 0.64 : 0.44, 0.88, isL ? 0.70 : 0.56), inA = cl(z.inputAlpha, isL ? 0.78 : 0.5, 0.9, isL ? 0.82 : 0.65);
      const sDim = isL ? cl(z.scrimDimAlpha, 0.16, 0.66, z.lightVeilAlpha || 0.34) : cl(z.scrimDimAlpha, 0.02, sMode === 'smoked' ? 0.30 : 0.24, 0.09);
      const dimOv = useV2 ? sDim : (isL ? sDim : cl(st.dimOverlay, 0, 0.85, 0.45));
      const gBlur = Math.round(cl(z.glassBlurPx, 0, 22, sMode === 'smoked' ? 14 : 10)), gSat = Math.round(cl(z.glassSaturatePct, 100, 125, isL ? 118 : 108));

      const effW = pal.meanLuma * 0.55 + pal.p85Luma * 0.45, wv = Math.round(cl(effW, 0, 1, 0.14) * 255);
      rt.currentContrast = cMod.computeEffectiveContrast(effW, readA, blurPx, { ...prof, scrimRgb: gRgb });
      if (vMod?.computeApcaLc) { const iv = 1 - readA; rt.currentApcaLc = vMod.computeApcaLc(prof.fgRgb, [gRgb[0] * readA + wv * iv, gRgb[1] * readA + wv * iv, gRgb[2] * readA + wv * iv]); }
      rt.lowContrastWarning = Boolean(!wcag && rt.currentContrast < 4.5);

      const rEdge = cl(0.46 - expT * 0.46, 0, 0.46, 0.16), lEdge = cl(0.62 - expT * 0.42, 0.14, 0.62, 0.4);
      const nEdge = cl(0.66 - expT * 0.4, 0.22, 0.66, 0.44), homeA = cl(0.24 - exp * 0.16, 0.04, 0.24);
      const surfA = cl(Math.max(readA + 0.06, 0.62), 0.58, 0.9, 0.72), compA = cl(inA + 0.04, 0.6, 0.92, 0.72), codeA = cl(Math.max(readA + 0.16, 0.86), 0.8, 0.94, 0.88);
      const focalOut = tMod.resolveFocalAndObjectPos({ ...adv, directorMood: mood }, rt.focalPoint, dna?.smartComposition, lm);
      const meltGrad = sMode === 'clear' && tMod.buildClearFeatherCloudGradient
        ? tMod.buildClearFeatherCloudGradient(gRgb, readA, lm.colLeft, lm.colRight, lm.seatWidth, lm.narrow)
        : tMod.buildMeltScrimGradient(gRgb, readA, rEdge, lm.colLeft, lm.colRight, lm.seatWidth, lm.narrow, focalOut.fx, lEdge, nEdge);
      const sideGrad = tMod.buildSidebarMeltGradient(gRgb, sideA), topGrad = tMod.buildTopGuardGradient(gRgb, dna.topRowGlare, dna.recommendedTopSpanPx, isL);
      const cloudGrad = tMod.buildLocalLightFieldCloud(gRgb, dna, lm, win.innerWidth || 1440, isL, false, mood);

      const dockOpen = syncDockOpenAttr(), sc = dna?.smartComposition;
      const sy = vMod?.computeSmartSubjectYield ? vMod.computeSmartSubjectYield(sc || rt.focalPoint, { ...lm, dockOpen }, dockOpen) : { focalXCss: `${Math.round(focalOut.fx * 100)}%`, focalYCss: `${Math.round(focalOut.fy * 100)}%`, yieldShiftCss: dockOpen ? '-7.5%' : '0%' };
      const zones = sc?.rawZones && vMod?.solveSpatialZoneAlphas ? vMod.solveSpatialZoneAlphas(sc.rawZones, isL) : (vMod?.estimateSpatialZonesFromDna?.(dna, isL) || { top: { alpha: 0 }, left: { alpha: 0 }, center: { alpha: 0 }, bottom: { alpha: 0 } });
      const cp = dna?.chromaProfile;
      const dSeed = sc?.dualPaletteRaw ? (cp ? { ...sc.dualPaletteRaw, ...cp } : sc.dualPaletteRaw) : { ...(cp || {}), effectiveChroma: dna?.effChroma ?? dna?.meanChroma ?? 0.06, meanChroma: dna?.meanChroma ?? 0.06, p95Chroma: dna?.p95Chroma ?? dna?.meanChroma ?? 0.06, vibrantSeed: rt.activeRimRgb, mutedSeed: rt.activeRimRgb };
      const dp = (vMod?.resolveDualPaletteTokens || cMod.resolveDualPaletteTokens)(dSeed, isL);
      const toHex = vMod?.rgbToHex || rgbToHex, fbSp = { rgb: dp.vibrantRgb || rt.activeRimRgb, hex: dp.vibrantHex || toHex(rt.activeRimRgb), tuple: dp.vibrantTuple || rgbTuple(rt.activeRimRgb) };
      const resolvedPersona = dna?.persona || dp.persona || (vMod?.classifyWallpaperPersona || cMod.classifyWallpaperPersona)(dna, isL, dp.isMonochrome);
      const isMonoP = resolvedPersona === 'achromatic-silver' || dp.isMonochrome;
      const sp = tintOn ? (vMod?.derivePrismSpectrumTokens?.(sws, rt.activeRimRgb, isL, isMonoP, dna) || { sp0: fbSp, sp1: fbSp, sp2: fbSp, sp3: fbSp, glow0: fbSp, glow1: fbSp, glow2: fbSp, glow3: fbSp, persona: resolvedPersona }) : null;
      const persona = tintOn ? (sp?.persona || resolvedPersona) : null;
      const trSrc = Array.isArray(dna?.topRightRgb) && dna.topRightRgb.length >= 3 ? dna.topRightRgb : (dna?.edgeColors?.top || [14, 16, 22]);
      const ro = rt.highlightRolloff > 0 ? rt.highlightRolloff : 1, barA = cl(topA * 0.96, 0.56, 0.94, 0.72);
      const ovRgb = [0, 1, 2].map((i) => Math.round(cl((cl(trSrc[i] * ro, 0, 255, 0) * (1 - dimOv) + gRgb[i] * dimOv) * (1 - barA) + gRgb[i] * barA, 0, 255, 18)));
      const ovBg = toHex(ovRgb), apcaFn = vMod?.computeApcaLc || cMod.computeApcaLc;
      const ovFg = apcaFn ? (Math.abs(apcaFn([250, 250, 250], ovRgb)) >= Math.abs(apcaFn([24, 24, 27], ovRgb)) ? '#FAFAFA' : '#18181B') : '#FAFAFA';
      const pPairs = tintOn && sp ? [0, 1, 2, 3].flatMap((i) => { const g = sp[`glow${i}`] || sp[`sp${i}`]; return [[`prism-${i}`, sp[`sp${i}`].hex], [`prism-${i}-rgb`, sp[`sp${i}`].tuple], [`glow-${i}`, g.hex], [`glow-${i}-rgb`, g.tuple]]; }) : [];
      const cPairs = [...pPairs, ['titlebar-overlay-bg', ovBg], ['titlebar-overlay-rgb', rgbTuple(ovRgb)], ['titlebar-overlay-fg', ovFg]];
      if (!tintOn) clearHProps([0, 1, 2, 3].flatMap((i) => [`--ag-wp-prism-${i}`, `--ag-wp-prism-${i}-rgb`, `--ag-wp-glow-${i}`, `--ag-wp-glow-${i}-rgb`]));
      const palPairs = [...(tintOn ? DP_KEYS.map(([k, p]) => [k, dp[p]]) : []), ...cPairs, ['--ag-prism-wp-divider', tok.divider], ['--ag-prism-wp-border-strong', tok.borderStrong]];
      syncVarsTag(palPairs, palPairs.map(([k, v]) => `${k}=${v}`).join('|'));

      const meta = cu.detectHostThemeMeta(), pVal = adv.parallax ?? slot.parallax ?? st.parallax;
      const pActive = !eco && !isRM(doc, win) && slot.vibe !== 'static' && (meta.motion === 'standard' || meta.motion === 'ultra') && !(pVal !== undefined && Number(pVal) <= 0);
      const pScale = pActive ? 1.022 : 1; rt.currentParallaxScale = pScale;
      if (!pActive || isPaused()) resetStageTransform();
      else if (rt.stageEl?.style && !rt.stageEl.style.transform) rt.stageEl.style.transform = `translate3d(0px,0px,0) scale(${pScale})`;
      syncParallaxListener?.();
      const rimT = rgbTuple(rt.activeRimRgb), opV = n3(exp), mopV = n3(mediaOp), blV = blurStr, bpV = `${blurPad}px`, dmV = n3(dimOv);
      const splitPctCss = `${rt.splitPct.toFixed(2)}%`, fxCss = `${Math.round(focalOut.fx * 100)}%`, fyCss = `${Math.round(focalOut.fy * 100)}%`;
      const zonePairs = [['--ag-wp-zone-top-a', zones.top.alpha], ['--ag-wp-zone-left-a', zones.left.alpha], ['--ag-wp-zone-center-a', zones.center.alpha], ['--ag-wp-zone-bottom-a', zones.bottom.alpha]];
      const veilPairs = [['--ag-wp-veil-rgb', rgbTuple(veilRgb)], ['--ag-wp-veil-alpha', f3(sDim)]];
      setSD(rt.rootEl, [[FOCAL_V[0], sy.focalXCss], [FOCAL_V[1], sy.focalYCss], [FOCAL_V[2], sy.yieldShiftCss], ['--ag-wp-dim-alpha', f3(sDim)], ...veilPairs, ...zonePairs]);
      setSD(rt.rootEl, [['opacity', opV], ['media-opacity', mopV], ['focus-media-opacity', mopV], ['blur', blV], ['filter', fExpr], ['blur-pad', bpV], ['dim', dmV], ['fit', fit], ['focal-x', fxCss], ['focal-y', fyCss], ['obj-pos', focalOut.objPos], ['scrim-rgb', rgbTuple(tok.l0)], ['scale', String(pScale)], ['split-x', splitPctCss]], WP);
      setSD(rt.stageEl, [['blur-pad', bpV]], WP);
      setSD(rt.mediaEl, [['opacity', opV], ['media-opacity', mopV], ['blur', blV], ['filter', fExpr], ['fit', fit]], WP);
      if (isLive) {
        if (rt.mediaEl?.style && (rt.liveSceneCtl?.hasFirstFrame?.() || rt.mediaEl.style.opacity !== '0')) rt.mediaEl.style.opacity = mopV;
        const cov = rt.liveSceneCtl?.getCoverEl?.();
        if (cov) setSD(cov, [['fit', fit]], WP);
        rt.liveSceneCtl?.invalidateGeometry?.();
      }
      setSD(rt.rawMirrorEl, [['fit', fit]], WP);
      setSD(rt.dimEl, [['--ag-wp-dim-alpha', f3(sDim)], ...veilPairs, ...zonePairs, [`${WP}dim`, dmV], [`${WP}scrim-rgb`, rgbTuple(isL ? veilRgb : tok.l0)], [`${WP}split-x`, splitPctCss]]);
      if (doc.body?.style) {
        const sCache = sCacheRef();
        if (typeof st.convOverlay === 'number') setSD(doc.body, [['--ag-prism-wp-conv-scrim', `${Math.round(st.convOverlay * 100)}%`]]);
        else { sCache.get(doc.body)?.delete('--ag-prism-wp-conv-scrim'); doc.body.style.removeProperty?.('--ag-prism-wp-conv-scrim'); }
      }
      setSD(h, [['rgb', gCss], ['rim', gRim], ['border', gBd], ['blur', `${gBlur}px`], ['sat', `${gSat}%`], ['read-a', f3(readA)], ['side-a', f3(sideA)], ['top-a', f3(topA)], ['aux-a', f3(auxA)], ['input-a', f3(inA)]], '--ag-wp-glass-');

      const convApKeys = AP_KEYS.filter(([k]) => k.startsWith('ap-'));
      const sbApKeys = AP_KEYS.filter(([k]) => k.startsWith('sb-ap-'));
      const lColorPairs = [0, 1, 2, 3, 4].flatMap((i) => [[`l${i}`, rgbCss(tok[`l${i}`])], [`l${i}-rgb`, rgbTuple(tok[`l${i}`])]]);
      const sharedThemePairs = [...lColorPairs, ['code-bg', rgbCss(tok.codeRgb)], ['code-rgb', rgbTuple(tok.codeRgb)], ['code-head-rgb', rgbTuple(tok.codeHeadRgb)], ['border', tok.border], ['border-strong', tok.borderStrong], ['divider', tok.divider], ['shadow', tok.shadow], ['island-shadow', tok.islandShadow], ['surf-alpha', f3(surfA)], ['comp-alpha', f3(compA)], ['code-alpha', f3(codeA)], ['rim-rgb', rimT]];
      const convSeatEl = doc.querySelector?.('[data-ag-cs-conv-seat="1"]') || null;
      if (convSeatEl) {
        setSD(convSeatEl, [['col-left', `${lm.colLeft.toFixed(1)}px`], ['col-right', `${lm.colRight.toFixed(1)}px`], ['col-width', `${lm.colWidth.toFixed(1)}px`], ['melt-bg', meltGrad], ['local-cloud', cloudGrad], ['reading-alpha', f3(readA)], ...convApKeys.map(([k, p]) => [k, `${lm[p]}px`]), ...sharedThemePairs], WP);
      }
      const shellNodes = doc.querySelectorAll?.('.agy-shell,.agy-inset-shell');
      if (shellNodes?.length) {
        const shellPairs = [['split-x', splitPctCss], ['scrim-rgb', rgbTuple(tok.l0)], ['sidebar-rgb', rgbTuple(tok.l1)], ['tint-rgb', rimT], ['sidebar-alpha', f3(sideA)], ['home-alpha', f3(homeA)], ['shell-alpha', '0.000'], ['scale', String(pScale)], ['rim-top', tok.rimTop], ['sidebar-melt', sideGrad], ['top-guard', topGrad], ...sbApKeys.map(([k, p]) => [k, `${lm[p]}px`]), ...sharedThemePairs];
        for (let i = 0; i < shellNodes.length; i++) setSD(shellNodes[i], shellPairs, WP);
      }
      if (rt.splitCurtainEl) setSD(rt.splitCurtainEl, [['split-x', splitPctCss]], WP);

      const brandOn = Boolean(st.enabled && tintOn && adv.brandResonance !== false && !coldExtWait), grainOn = Boolean(!eco && adv.filmGrain !== false && st.enabled);
      syncBrandPriorityVars(brandOn, brandOn ? cMod.deriveBrandAccentTokens(rt.activeRimRgb, isL, { archetype: dna.archetype, persona: resolvedPersona, sp0Rgb: sp?.sp0?.rgb }) : null);
      for (const [a, v] of [
        [C.WALLPAPER_STAGE_ATTR, stage], [C.WALLPAPER_SCENE_ATTR, lm.scene], [C.WALLPAPER_NARROW_ATTR, lm.narrow ? '1' : '0'],
        [C.WALLPAPER_CURATED_ATTR, '1'], [C.WALLPAPER_PAPER_VEIL_ATTR, null],
        [C.WALLPAPER_AP_RIGHT_ATTR, lm.apRight ? '1' : null], [C.WALLPAPER_AP_SIDE_ATTR, lm.apSide ? '1' : null],
        [C.WALLPAPER_GRAIN_ATTR, grainOn ? '1' : null], [C.WALLPAPER_RIM_ATTR, adv.mascotResonance !== false && st.enabled ? '1' : null],
        [C.WALLPAPER_SURFACE_ATTR || 'data-ag-wp-surface', sMode],
        [TINT_A, tintVal], [TINT_S, tintVal], [PERS_A, persona], [MONO_A, tintOn && isMonoP ? '1' : null],
        [BAURA_A, adv.bottomAura === false ? '0' : '1'], [BRIGHT_A, null], [VBLUR_A, vidOrLiveBlurOn ? '1' : null],
      ]) setAD(h, a, v);
      syncWpLiveAttr();
      const spSig = sp ? [0, 1, 2, 3].map((i) => sp[`sp${i}`]?.hex || '').join(',') : '';
      const glowSig = sp ? [0, 1, 2, 3].map((i) => sp[`glow${i}`]?.hex || '').join(',') : '';
      emitVars({ tint: tintVal, persona, overlayBg: ovBg, overlayFg: ovFg, sp0: sp?.sp0?.hex || '', glow0: sp?.glow0?.hex || '', spSig, glowSig });
      if (C.THEATER_MOOD_ATTR) setAD(h, C.THEATER_MOOD_ATTR, mood);
      if (grainOn && rt.grainEl && !rt.grainEl.style.backgroundImage) { const uri = tMod.getStaticBlueNoiseUri(doc); if (uri) rt.grainEl.style.backgroundImage = `url("${uri}")`; }

      rt.homePlaque.sync();
      const plaqueEl = doc.getElementById?.(C.WALLPAPER_PLAQUE_ID || 'ag-prism-wp-plaque') || null;
      if (plaqueEl) setSD(plaqueEl, [['plaque-left', `${lm.plaqueLeft}px`], ['rim-rgb', rimT]], WP);
      const layoutChg = Boolean(rt.lastLayoutChanged);
      rt.lastLayoutChanged = false;
      rt.livingStage.syncTheaterAct?.();
      rt.livingStage.syncMicaLoop?.({ layoutChanged: layoutChg, fx: focalOut.fx, fy: focalOut.fy, yieldShiftX: parseFloat(sy.yieldShiftCss) || 0, fit, blurPx });
      rt.stageBridge?.syncVisualState?.({ focalOut, moodTokens: mTok, prof, layoutMetrics: lm, exposure: exp, blurPx, customized: isCust, fit, vibe: slot.vibe, activeRimRgb: rt.activeRimRgb, tokens: tok, highlightRolloff: rt.highlightRolloff, paused: isPaused() });
    };
  }

  const exported = { createOpticsVarsApplier: createCssVarsApplier, createCssVarsApplier };
  G.__agPrismWpOpticsVarsApplier = exported;
  if (typeof window !== 'undefined') window.__agPrismWpOpticsVarsApplier = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
