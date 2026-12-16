// Obsidian Prism - Ch7 L1 DOM, CSS Tokens & Media Layer Helpers
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;
  const req = typeof require === 'function' ? require : null;
  const isFn = (x) => typeof x === 'function';
  const pick = (k, r, opt) => G[k] || (typeof window !== 'undefined' && window[k]) || (req ? (opt ? (() => { try { return req(r); } catch { return null; } })() : req(r)) : null);
  const cMod = pick('__agPrismWpOpticsColor', './optics-color.js'), dMod = pick('__agPrismWpOpticsDna', './optics-dna.js', true), vMod = pick('__agPrismWpOpticsVision', './optics-vision.js', true), tMod = pick('__agPrismWpOpticsTokens', './optics-tokens.js');
  const C = pick('__agPrismWpOpticsCss', './optics-css.js'), lMod = pick('__agPrismWpLivingStage', './living-stage.js'), layMod = pick('__agPrismWpOpticsLayout', './optics-layout.js', true);
  const curMod = pick('__agPrismWpRuntimeCurator', './runtime-curator.js'), varsMod = pick('__agPrismWpOpticsVarsApplier', './optics-vars-applier.js', true);
  const { clampNum: cl, rgbTuple } = cMod, { markNoTrOwned: mkOwn } = C;
  const VARS_ID = C.WALLPAPER_VARS_STYLE_ID || 'ag-prism-wp-vars-css', DOCK_ATTR = C.WALLPAPER_DOCK_OPEN_ATTR || 'data-ag-dock-open';
  const TINT_A = C.WALLPAPER_ADAPTIVE_TINT_ATTR || 'data-ag-wp-adaptive-tint', TINT_S = C.WALLPAPER_TINT_ATTR || 'data-ag-wp-tint';
  const PERS_A = C.WALLPAPER_PERSONA_ATTR || 'data-ag-wp-persona', MONO_A = C.WALLPAPER_MONO_ATTR || 'data-ag-wp-mono';
  const LIVE_A = 'data-ag-wp-live', VBLUR_A = 'data-ag-wp-video-blur', BAURA_A = 'data-ag-wp-bottom-aura', BRIGHT_A = 'data-ag-wp-bright-veil', AMB_A = C.WALLPAPER_AMB_ATTR || 'data-ag-prism-wp-amb';
  const EXTRA_A = [LIVE_A, VBLUR_A, PERS_A, MONO_A, BAURA_A, BRIGHT_A];
  const { isReducedMotionActive: isRM, readPerfCaps, isPerformanceEcoMode: isEco } = lMod, { decodeBase64ToBytes: b64Bytes, releaseVideoElement: relVid } = curMod;
  const WP = '--ag-prism-wp-', BRAND_P = '--primary --ring --ag-cs-accent --primary-foreground --primary-soft --primary-border'.split(' ');
  const ROOT_V = 'opacity media-opacity focus-media-opacity blur filter blur-pad dim fit focal-x focal-y obj-pos scrim-rgb scale split-x'.split(' ').map((k) => WP + k).concat(['--ag-wp-dim-alpha', '--ag-wp-zone-top-a', '--ag-wp-zone-left-a', '--ag-wp-zone-center-a', '--ag-wp-zone-bottom-a']);
  const AMB_V = 'amb-rgb amb-top amb-rim'.split(' ').map((k) => WP + k);
  const GLASS_V = 'rgb rim border blur sat read-a side-a top-a aux-a input-a'.split(' ').map((k) => `--ag-wp-glass-${k}`).concat('--ag-wp-dim-alpha', [0, 1, 2, 3].flatMap((i) => [`--ag-wp-glow-${i}`, `--ag-wp-glow-${i}-rgb`]));
  const FOCAL_V = ['--ag-wp-focal-x', '--ag-wp-focal-y', '--ag-wp-yield-shift-x'];
  const SUNK_V = C.CSS_VARS.filter((k) => k.startsWith(WP) && !k.startsWith(`${WP}brand-`));
  const rm = (n) => { try { n?.remove?.(); } catch {} };

  function createRuntimeDomHelpers(ctx) {
    const { win, doc, bridge, rt, notify, getProceduralMod, isBrowserHoleActive: isHole, isAnyHole: isRawHoleFn, shouldPauseDynamic: isPaused } = ctx;
    const isRawHole = isFn(isRawHoleFn) ? isRawHoleFn : isHole;
    const holeTracker = layMod?.createHoleCutoutTracker ? layMod.createHoleCutoutTracker({ win, doc, rt, isRawHole, onResync: () => { const prev = rt.holeMode; syncHoleAvoidance(); if (rt.holeMode !== prev) ctx.onHoleModeChange?.(); } }) : null;
    const stopHoleTracking = () => { holeTracker?.stop?.(); };
    let sCache = new WeakMap(); const aCache = new Map();
    const resetDomCaches = () => { sCache = new WeakMap(); aCache.clear(); rt.lastBrandSig = ''; };
    const setSD = (el, pairs, pfx = '') => {
      const st = el?.style; if (!st?.setProperty) return;
      let c = sCache.get(el); if (!c) { c = new Map(); sCache.set(el, c); }
      for (let i = 0; i < pairs.length; i++) {
        const k = pfx ? pfx + pairs[i][0] : pairs[i][0], v = String(pairs[i][1]);
        if (c.get(k) === v && (!st.getPropertyValue || st.getPropertyValue(k) === v)) continue;
        c.set(k, v); st.setProperty(k, v);
      }
    };
    const setAD = (h, a, v) => {
      if (!h) return;
      if (v === null || v === false) { if (aCache.get(a) === null && !h.hasAttribute?.(a)) return; aCache.set(a, null); h.removeAttribute?.(a); }
      else { const s = String(v); if (aCache.get(a) === s && (!h.getAttribute || h.getAttribute(a) === s)) return; aCache.set(a, s); h.setAttribute?.(a, s); }
    };
    const clrRaf = (k) => { if (!rt[k]) return; try { (win.cancelAnimationFrame || (typeof cancelAnimationFrame === 'function' ? cancelAnimationFrame : null))?.(rt[k]); } catch {} rt[k] = 0; };
    const cancelCssBatchRaf = () => clrRaf('cssBatchRafId');
    const cancelParallaxRaf = () => { clrRaf('parallaxRafId'); rt.pendingParallax = null; };
    const resetStageTransform = () => { cancelParallaxRaf(); if (rt.stageEl?.style) rt.stageEl.style.transform = ''; };
    const syncDockOpenAttr = () => {
      const h = doc.documentElement, host = doc.querySelector?.('[data-testid="ag-prism-dock-host"]');
      const open = host ? host.getAttribute?.('data-dock-open') === '1' : h?.getAttribute?.(DOCK_ATTR) === '1';
      if (h) setAD(h, DOCK_ATTR, open ? '1' : '0'); return open;
    };
    const syncWpLiveAttr = () => {
      const h = doc.documentElement; if (!h) return;
      const live = !rt.destroyed && Boolean(rt.state.enabled) && !isHole() && !rt.peekActive;
      setAD(h, LIVE_A, live ? (rt.curator?.detectHostThemeMeta?.().theme === 'light' ? 'light' : 'dark') : null);
    };
    const emitVars = (dt) => {
      const sig = `${dt?.tint ?? ''}|${dt?.persona ?? ''}|${dt?.overlayBg ?? ''}|${dt?.overlayFg ?? ''}|${dt?.spSig ?? dt?.sp0 ?? ''}|${dt?.glowSig ?? dt?.glow0 ?? ''}`;
      if (rt.lastVarsEventSig === sig) return;
      rt.lastVarsEventSig = sig;
      try {
        const CE = win.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null);
        win.dispatchEvent?.(CE ? new CE('ag-prism-wp-vars-updated', { detail: dt }) : { type: 'ag-prism-wp-vars-updated', detail: dt });
      } catch {}
    };
    const clearHProps = (props) => {
      const h = doc.documentElement, hc = sCache.get(h);
      if (!h?.style?.removeProperty) return;
      for (let i = 0; i < props.length; i++) { hc?.delete(props[i]); h.style.removeProperty(props[i]); }
    };
    const syncVarsTag = (pairs, palSig) => {
      if (rt.destroyed || !doc.head) return;
      if (palSig && rt.lastPaletteSig === palSig && doc.getElementById?.(VARS_ID)) return;
      const body = `:root{${pairs.map(([k, v]) => (String(k).startsWith('--') ? `${k}:${v}` : `--ag-wp-${k}:${v}`)).join(';')};}`;
      rt.lastPaletteSig = palSig || '';
      if (rt.varsCssText === body && doc.getElementById?.(VARS_ID)) return;
      rt.varsCssText = body;
      let st = doc.getElementById?.(VARS_ID) || null;
      if (!st) { st = mkOwn(doc.createElement('style')); st.id = VARS_ID; doc.head.appendChild(st); }
      st.textContent = body;
    };
    function syncBrandPriorityVars(brandOn, bt) {
      const h = doc.documentElement, b = doc.body; if (!h?.style) return;
      const snap = (s, p) => (s?.getPropertyValue ? { v: s.getPropertyValue(p) || '', pr: s.getPropertyPriority?.(p) || '' } : { v: '', pr: '' });
      const rest = (s, p, e) => { if (!s) return; if (e?.v) s.setProperty?.(p, e.v, e.pr || ''); else s.removeProperty?.(p); };
      if (brandOn && bt && !isHole()) {
        const rgbStr = rgbTuple(bt.rgb), sig = `${bt.hex}|${bt.fg}|${bt.soft}|${bt.border}|${rgbStr}`;
        if (!rt.brandApplied) {
          rt.savedInlineBrand = { html: {}, body: {} };
          for (const p of BRAND_P) { rt.savedInlineBrand.html[p] = snap(h.style, p); rt.savedInlineBrand.body[p] = snap(b?.style, p); }
          rt.brandApplied = true;
        } else if (rt.lastBrandSig === sig) { setAD(h, C.WALLPAPER_BRAND_ATTR, '1'); return; }
        rt.lastBrandSig = sig;
        setSD(h, [['brand-rgb', rgbStr], ['brand-hex', bt.hex], ['brand-fg', bt.fg], ['brand-soft', bt.soft], ['brand-border', bt.border]], WP);
        const vals = [bt.hex, bt.hex, bt.hex, bt.fg, bt.soft, bt.border];
        for (let i = 0; i < BRAND_P.length; i++) { h.style.setProperty(BRAND_P[i], vals[i], 'important'); b?.style?.setProperty?.(BRAND_P[i], vals[i], 'important'); }
        setAD(h, C.WALLPAPER_BRAND_ATTR, '1'); return;
      }
      rt.lastBrandSig = '';
      setAD(h, C.WALLPAPER_BRAND_ATTR, null);
      const hc = sCache.get(h);
      for (const k of ['rgb', 'hex', 'fg', 'soft', 'border']) { const p = `${WP}brand-${k}`; hc?.delete(p); h.style.removeProperty?.(p); }
      if (rt.brandApplied) { const sv = rt.savedInlineBrand; rt.brandApplied = false; rt.savedInlineBrand = null; for (const p of BRAND_P) { rest(h.style, p, sv?.html?.[p]); rest(b?.style, p, sv?.body?.[p]); } }
    }
    function releaseFxCanvas() {
      if (rt.procEngine) { try { rt.procEngine.destroy(); } catch {} rt.procEngine = null; }
      if (rt.fxCanvasEl) { try { rt.fxCanvasEl.width = rt.fxCanvasEl.height = 0; } catch {} rm(rt.fxCanvasEl); rt.fxCanvasEl = null; }
    }
    function syncProceduralState(forceRedraw) {
      if (rt.destroyed) return;
      const spec = rt.curator.resolveActiveMediaSpec(), meta = rt.curator.detectHostThemeMeta(), slot = spec.slot;
      const paused = isPaused(), eco = isEco(doc, win), caps = readPerfCaps(doc, win), ag = rt.curator.readAgentSignals();
      rt.livingStage.syncAgentBreathing(paused ? null : ag);
      const useB = spec.kind === 'builtin' || rt.renderMode === 'fallback-builtin';
      const masterBg = Boolean(useB && spec.builtinId === 'daylight-blinds' && rt.stageBridge?.isMasterActive?.() && rt.stageBridge?.isWebglActive?.());
      if (!useB || rt.mediaTag === 'IMG' || (rt.mediaTag === 'VIDEO' && rt.renderMode !== 'fallback-builtin') || (eco && !useB) || masterBg) { releaseFxCanvas(); return; }
      if (!rt.procEngine && rt.state.enabled && rt.rootEl && !eco && rt.mediaTag === 'CANVAS') { attachFxAndProcedural(rt.mediaEl); return; }
      if (!rt.procEngine) return;
      if (eco && rt.fxCanvasEl) { try { rt.fxCanvasEl.width = rt.fxCanvasEl.height = 0; } catch {} }
      rt.procEngine.configure({
        useBuiltin: useB, builtinId: spec.builtinId || 'obsidian-caustics',
        theme: meta.theme === 'light' ? 'light' : 'dark', palette: meta.palette, lightPreset: meta.lightPreset, accentKey: meta.accentKey,
        motion: eco || isRM(doc, win) ? 'off' : meta.motion, vibe: eco ? 'static' : (slot.vibe || 'ambient'),
        disableParticles: eco, maxDpr: caps.maxDpr || 1.5, tintRgb: rt.activeRimRgb, paused,
        releaseVram: paused && (doc.hidden === true || isHole() || doc.documentElement?.getAttribute?.('data-ag-pp-open') === '1'),
        agent: ag, forceRedraw: Boolean(forceRedraw),
      });
    }

    const varsFactory = varsMod?.createOpticsVarsApplier || varsMod?.createCssVarsApplier;
    const fbVarsApplier = /* WP_VARS_FALLBACK_START */ function () {
      if (rt.destroyed || !rt.state.enabled) return;
      const h = doc.documentElement; if (!h?.style?.setProperty) return;
      const cu = rt.curator, st = rt.state, p0 = cu?.getThemeProfile?.(), prof = p0 || cMod.DEFAULT_THEME_PROFILES['obsidian-dark'], isL = Boolean(prof.isLight);
      const slot = cu.getActiveSlot(), adv = slot.advanced || {}, lm = rt.layoutMetrics || {};
      if (rt.appliedCssMode !== (isL ? 'light' : 'dark')) ensureStyleTag();
      if (!rt.dnaData && dMod?.buildFallbackDna) rt.dnaData = rt.paletteData = dMod.buildFallbackDna(prof.accentRgb, isL);
      if (!rt.paletteData) rt.paletteData = rt.dnaData;
      const dna = rt.dnaData, sws = rt.paletteData?.swatches || [];
      const activeSw = sws[cl(adv.selectedSwatchIndex, 0, Math.max(0, sws.length - 1), 0)] || { rgb: prof.accentRgb };
      rt.activeRimRgb = (activeSw.rgb || prof.accentRgb).slice();
      const useV2 = Boolean(st._hasV2), stage = slot.stage === 'island' || slot.stage === 'aperture' ? slot.stage : 'melt';
      const exp = cl(useV2 ? slot.exposure : st.opacity, 0.05, useV2 ? 0.95 : 0.85, 0.4), blurPx = cl(useV2 ? slot.blurPx : st.blurPx, 0, 24, 0), eco = isEco(doc, win);
      const tok = cMod.deriveCohesiveSurfaceTokens(rt.activeRimRgb, prof, cl(adv.surfaceCohesion, 0, 1, 0.75));
      const mood = slot.directorMood || 'auto', xp = tMod.computeCrossThemeProtection(dna, isL, mood), sMode = (mood === 'focus' || stage === 'island') ? 'smoked' : 'clear';
      rt.highlightRolloff = xp.highlightRolloff;
      const z = tMod.computeZonalSmokedGlassAlphas ? tMod.computeZonalSmokedGlassAlphas(dna, mood, exp, isL, adv.wcagLock !== false, sMode) : { readingAlpha: isL ? 0.62 : 0.36, sidebarAlpha: isL ? 0.72 : 0.54, topbarAlpha: 0.66, auxAlpha: isL ? 0.70 : 0.56, inputAlpha: isL ? 0.82 : 0.65, scrimDimAlpha: isL ? 0.34 : 0.09, glassBlurPx: 10, glassSaturatePct: isL ? 118 : 108 };
      const gRgb = Array.isArray(tok.glassRgb) && tok.glassRgb.length >= 3 ? tok.glassRgb : tok.l1, readA = cl(z.readingAlpha, isL ? 0.50 : 0.1, 0.86, isL ? 0.62 : 0.36), sDim = isL ? cl(z.scrimDimAlpha, 0.16, 0.66, 0.34) : cl(z.scrimDimAlpha, 0.04, sMode === 'smoked' ? 0.22 : 0.16, 0.09);
      const meltGrad = sMode === 'clear' && tMod.buildClearFeatherCloudGradient ? tMod.buildClearFeatherCloudGradient(gRgb, readA, lm.colLeft || 100, lm.colRight || 900, lm.seatWidth || 1180, lm.narrow) : tMod.buildMeltScrimGradient(gRgb, readA, 0.16, lm.colLeft || 100, lm.colRight || 900, lm.seatWidth || 1180, lm.narrow, 0.5, 0.4, 0.44);
      const fp = []; if (blurPx > 0) fp.push(`blur(${Math.round(blurPx)}px)`); if (rt.highlightRolloff > 0) fp.push(`brightness(${rt.highlightRolloff}) contrast(1.04) saturate(1.04)`);
      const isVL = rt.mediaTag === 'VIDEO' || rt.mediaTag === 'LIVE_SCENE', fExpr = isVL ? (blurPx > 0 ? `blur(${Math.round(blurPx)}px)` : 'none') : (fp.length ? fp.join(' ') : 'none');
      setSD(rt.rootEl, [['filter', fExpr], ['blur', `${Math.round(blurPx)}px`], ['opacity', String(+exp.toFixed(3))]], WP);
      setSD(rt.mediaEl, [['filter', fExpr], ['blur', `${Math.round(blurPx)}px`], ['opacity', String(+exp.toFixed(3))]], WP);
      setSD(rt.rootEl, [['--ag-wp-dim-alpha', sDim.toFixed(3)]]);
      setSD(rt.dimEl, [['--ag-wp-dim-alpha', sDim.toFixed(3)]]);
      const convSeatEl = doc.querySelector?.('[data-ag-cs-conv-seat="1"]');
      if (convSeatEl) setSD(convSeatEl, [['melt-bg', meltGrad]], WP);
      const tintOn = st.adaptiveTint !== false, cp = dna?.chromaProfile;
      const dSeed = dna?.smartComposition?.dualPaletteRaw ? (cp ? { ...dna.smartComposition.dualPaletteRaw, ...cp } : dna.smartComposition.dualPaletteRaw) : { ...(cp || {}), effectiveChroma: dna?.effChroma ?? dna?.meanChroma ?? 0.06, meanChroma: dna?.meanChroma ?? 0.06, p95Chroma: dna?.p95Chroma ?? dna?.meanChroma ?? 0.06, vibrantSeed: rt.activeRimRgb, mutedSeed: rt.activeRimRgb };
      const dp = (vMod?.resolveDualPaletteTokens || cMod.resolveDualPaletteTokens)(dSeed, false), resolvedP = dna?.persona || dp.persona || (vMod?.classifyWallpaperPersona || cMod.classifyWallpaperPersona)(dna, false, dp.isMonochrome);
      const isMonoP = resolvedP === 'achromatic-silver' || dp.isMonochrome, persona = tintOn ? resolvedP : null;
      syncDockOpenAttr(); syncWpLiveAttr();
      for (const [a, v] of [[TINT_A, tintOn ? '1' : '0'], [TINT_S, tintOn ? '1' : '0'], [PERS_A, persona], [MONO_A, tintOn && isMonoP ? '1' : null], [BAURA_A, adv.bottomAura === false ? '0' : '1'], [BRIGHT_A, null], [C.WALLPAPER_SURFACE_ATTR || 'data-ag-wp-surface', sMode]]) setAD(h, a, v);
      rt.homePlaque.sync(); rt.livingStage.syncTheaterAct?.(); rt.livingStage.syncMicaLoop?.();
    } /* WP_VARS_FALLBACK_END */;
    const applyCssVarsNow = isFn(varsFactory)
      ? varsFactory({
          win, doc, rt, isPaused, sCacheRef: () => sCache, setSD, setAD, clearHProps,
          syncVarsTag, syncDockOpenAttr, syncWpLiveAttr, syncBrandPriorityVars,
          resetStageTransform, emitVars, ensureStyleTag, syncParallaxListener: () => ctx.syncParallaxListener?.(),
        })
      : (isFn(fbVarsApplier) ? fbVarsApplier : () => {
          if (rt.destroyed || !rt.state.enabled) return;
          if (rt.appliedCssMode !== 'dark') ensureStyleTag();
          syncDockOpenAttr(); syncWpLiveAttr();
          rt.homePlaque.sync(); rt.livingStage.syncTheaterAct?.(); rt.livingStage.syncMicaLoop?.();
        });

    function applyCssVars(opts) {
      if (rt.destroyed || !rt.state.enabled) return;
      if (opts?.batch && !opts.forceSync) {
        if (rt.cssBatchRafId) return;
        const raf = win.requestAnimationFrame || (typeof requestAnimationFrame === 'function' ? requestAnimationFrame : null);
        if (isFn(raf)) { rt.cssBatchRafId = raf(() => { rt.cssBatchRafId = 0; applyCssVarsNow(); }); return; }
      }
      cancelCssBatchRaf(); applyCssVarsNow();
    }

    function clearCssVarsAndAttrs() {
      cancelCssBatchRaf(); resetDomCaches(); syncBrandPriorityVars(false, null); rt.varsCssText = ''; rt.lastPaletteSig = '';
      rm(doc.getElementById?.(VARS_ID));
      const clr = (n, list) => { if (n?.style?.removeProperty) for (const k of list) n.style.removeProperty(k); };
      for (const n of [rt.rootEl, rt.stageEl, rt.mediaEl, rt.rawMirrorEl, rt.dimEl]) clr(n, ROOT_V);
      if (rt.rootEl) {
        rt.rootEl.removeAttribute?.(AMB_A);
        clr(rt.rootEl, FOCAL_V); clr(rt.rootEl, AMB_V);
        const amb = rt.ambientEl || rt.rootEl.querySelector?.('.ag-prism-wp-ambient');
        if (amb?.style) { amb.style.backgroundImage = ''; amb.style.opacity = ''; }
      }
      clr(doc.querySelector?.('[data-ag-cs-conv-seat="1"]'), SUNK_V);
      clr(doc.getElementById?.(C.WALLPAPER_PLAQUE_ID || 'ag-prism-wp-plaque'), [`${WP}plaque-left`, `${WP}rim-rgb`]);
      const shells = doc.querySelectorAll?.('.agy-shell,.agy-inset-shell');
      if (shells?.length) for (let i = 0; i < shells.length; i++) clr(shells[i], SUNK_V);
      clr(rt.splitCurtainEl, [`${WP}split-x`]);
      const h = doc.documentElement;
      if (h?.style?.removeProperty) { clr(h, C.CSS_VARS); clr(h, GLASS_V); }
      doc.body?.style?.removeProperty?.('--ag-prism-wp-conv-scrim');
      if (h?.removeAttribute) { for (const a of C.HTML_ATTRS) h.removeAttribute(a); for (const a of EXTRA_A) h.removeAttribute(a); }
      rt.livingStage?.stopMica?.(true);
      for (const a of EXTRA_A) aCache.set(a, null);
      emitVars({ tint: '0', persona: null, overlayBg: '', overlayFg: '', sp0: '', glow0: '', spSig: '', glowSig: '' });
    }
    function detachAdoptedStyleSheet() {
      rt.appliedCssMode = ''; rt.appliedCssText = '';
      if (!rt.adoptedSheet) return;
      const t = rt.adoptedSheet; rt.adoptedSheet = null;
      try { if (doc?.adoptedStyleSheets?.[Symbol.iterator]) doc.adoptedStyleSheets = Array.from(doc.adoptedStyleSheets).filter((s) => s !== t); } catch {}
    }
    function ensureStyleTag() {
      if (rt.destroyed) return null;
      const mode = rt.curator?.detectHostThemeMeta?.().theme === 'light' ? 'light' : 'dark';
      const css = (typeof C.getWallpaperCssForMode === 'function' ? C.getWallpaperCssForMode(mode) : null) || (mode === 'light' ? C.WALLPAPER_CSS : C.WALLPAPER_CSS_DARK) || C.WALLPAPER_CSS;
      const chg = rt.appliedCssText !== css;
      try {
        const SC = win.CSSStyleSheet || (typeof CSSStyleSheet === 'function' ? CSSStyleSheet : null);
        if (SC?.prototype?.replaceSync && doc?.adoptedStyleSheets?.[Symbol.iterator]) {
          if (!rt.adoptedSheet) { const s = new SC(); s.__agWpSheet = 1; s.replaceSync(css); rt.adoptedSheet = s; }
          else if (chg) rt.adoptedSheet.replaceSync(css);
          rt.appliedCssMode = mode; rt.appliedCssText = css;
          const cur = Array.from(doc.adoptedStyleSheets);
          if (!cur.includes(rt.adoptedSheet)) doc.adoptedStyleSheets = cur.concat(rt.adoptedSheet);
          rm(doc.getElementById?.(C.WALLPAPER_STYLE_ID)); return rt.adoptedSheet;
        }
      } catch { detachAdoptedStyleSheet(); }
      if (!doc.head) return null;
      let st = doc.getElementById?.(C.WALLPAPER_STYLE_ID) || null;
      if (!st) { st = mkOwn(doc.createElement('style')); st.id = C.WALLPAPER_STYLE_ID; st.textContent = css; doc.head.appendChild(st); }
      else if (chg || st.textContent !== css) st.textContent = css;
      rt.appliedCssMode = mode; rt.appliedCssText = css;
      return st;
    }
    function syncHoleAvoidance() {
      if (rt.destroyed) return false;
      const rawHole = isRawHole(), h = doc.documentElement;
      if (!rt.state.enabled) { stopHoleTracking(); rt.holeMode = 'none'; holeTracker?.applyClip?.(''); h?.removeAttribute?.(C.WALLPAPER_HOLE_ATTR); syncWpLiveAttr(); return rawHole; }
      const info = holeTracker ? holeTracker.measure() : { mode: rawHole ? 'full' : 'none', nodes: [], clipPath: '', sig: '' };
      const mode = info.mode, isFull = mode === 'full';
      const prevMode = rt.holeMode || (rt.lastHoleState ? 'full' : 'none');
      rt.holeMode = mode;
      if (h) {
        setAD(h, C.WALLPAPER_HOLE_ATTR, isFull ? '1' : mode === 'cutout' ? 'cutout' : null);
        if (rawHole && rt.peekActive) { rt.peekActive = false; h.removeAttribute?.(C.WALLPAPER_PEEK_ATTR); }
      }
      syncWpLiveAttr();
      if (rt.rootEl) {
        rt.rootEl.hidden = isFull;
        if (isFull) { rt.rootEl.setAttribute('data-hole-hidden', '1'); if (rt.rootEl.style) rt.rootEl.style.display = 'none'; holeTracker?.applyClip?.(''); }
        else { rt.rootEl.removeAttribute('data-hole-hidden'); if (rt.rootEl.style) rt.rootEl.style.display = ''; holeTracker?.applyClip?.(mode === 'cutout' ? info.clipPath : '', info.sig, info.nodes); }
      }
      if (rt.splitCurtainEl) rt.splitCurtainEl.hidden = rawHole || !rt.splitActive;
      rt.homePlaque.syncVisibilityOnly(rawHole);
      const drawer = doc.body?.getAttribute?.('data-has-drawer-browser-hole') === 'true';
      if (rawHole && !drawer && holeTracker) { holeTracker.observe(info.nodes); if (isFull) holeTracker.scheduleFollowup(); else holeTracker.clearFollowup(); }
      else stopHoleTracking();
      rt.lastHoleState = isFull;
      if (isFull) { syncBrandPriorityVars(false, null); rt.livingStage.stopAmbilight(false); rt.procEngine?.pause?.(true); rt.stageBridge?.syncLifecycle?.(true); }
      else if (rt.state.enabled && (prevMode === 'full' || (!rt.brandApplied && rt.curator.getActiveSlot()?.advanced?.brandResonance !== false))) applyCssVars();
      return isFull;
    }
    function syncVideoPlayback() {
      if (rt.destroyed) return;
      const paused = isPaused();
      if (rt.mediaEl && rt.mediaTag === 'VIDEO') { rt.videoPausedByRule = paused; try { if (paused) rt.mediaEl.pause?.(); else rt.mediaEl.play?.()?.catch?.(() => {}); } catch {} }
      else rt.videoPausedByRule = false;
      if (paused || isRM(doc, win) || isEco(doc, win) || rt.curator.getActiveSlot().vibe === 'static') resetStageTransform();
      rt.livingStage.syncAgentBreathing(paused ? null : rt.curator.readAgentSignals());
      rt.livingStage.syncAmbilightLoop(); rt.stageBridge?.syncLifecycle?.(paused); syncProceduralState(false);
    }
    function clearVideoTimers() { for (const t of [rt.videoRetryTimer, rt.videoLoadTimer, rt.videoResampleTimer]) if (t) try { clearTimeout(t); } catch {} rt.videoRetryTimer = rt.videoLoadTimer = rt.videoResampleTimer = null; }
    function revokeActiveObjectUrl() { if (!rt.activeObjectUrl) return; const u = rt.activeObjectUrl; rt.activeObjectUrl = ''; try { (win.URL || (typeof URL !== 'undefined' ? URL : null))?.revokeObjectURL?.(u); } catch {} }
    function unmountSplitCurtain() { rt.stopSplitDrag?.(); rt.stopSplitDrag = null; rt.splitActive = false; doc.documentElement?.removeAttribute?.(C.WALLPAPER_SPLIT_ATTR); rm(rt.rawMirrorEl); rt.rawMirrorEl = null; rm(rt.splitCurtainEl); rt.splitCurtainEl = null; }

    function ensureSplitCurtain() {
      if (rt.destroyed || !doc.body || !rt.state.enabled || isRawHole()) return;
      const h = doc.documentElement; h?.setAttribute?.(C.WALLPAPER_SPLIT_ATTR, '1');
      if (!rt.splitCurtainEl) {
        const cur = mkOwn(doc.createElement('div')); cur.id = C.WALLPAPER_SPLIT_ID; cur.setAttribute('data-prism-ignore', '1');
        const blade = mkOwn(doc.createElement('div')); blade.className = 'ag-prism-wp-blade';
        const knob = mkOwn(doc.createElement('div')); knob.className = 'ag-prism-wp-blade-knob'; knob.textContent = '\u25C0\u25B6';
        for (const [k, v] of [['data-testid', 'prism-wp-split-knob'], ['data-prism-ignore', '1'], ['role', 'slider'], ['aria-valuemin', '10'], ['aria-valuemax', '90'], ['aria-valuenow', String(Math.round(rt.splitPct))]]) knob.setAttribute(k, v);
        cur.appendChild(blade); cur.appendChild(knob);
        let drag = false;
        const syncSplitCss = (pctCss) => {
          setSD(rt.rootEl, [['split-x', pctCss]], WP); setSD(rt.dimEl, [['split-x', pctCss]], WP);
          setSD(rt.splitCurtainEl || cur, [['split-x', pctCss]], WP);
          const shells = doc.querySelectorAll?.('.agy-shell,.agy-inset-shell');
          if (shells?.length) for (let i = 0; i < shells.length; i++) setSD(shells[i], [['split-x', pctCss]], WP);
        };
        const onMove = (ev) => {
          if (!drag || rt.destroyed || !rt.splitActive) return;
          const x = Number(ev?.clientX); if (!Number.isFinite(x)) return;
          rt.splitPct = cl((x / Math.max(320, Number(win.innerWidth) || 1280)) * 100, 10, 90, 50);
          knob.setAttribute('aria-valuenow', String(Math.round(rt.splitPct)));
          syncSplitCss(`${rt.splitPct.toFixed(2)}%`);
        };
        const bind = (on) => { const fn = on ? win.addEventListener : win.removeEventListener; try { fn?.call(win, 'pointermove', onMove); fn?.call(win, 'pointerup', onUp); fn?.call(win, 'pointercancel', onUp); } catch {} };
        const onUp = () => { if (drag) { drag = false; bind(false); } };
        rt.stopSplitDrag = () => { drag = false; bind(false); };
        knob.addEventListener('pointerdown', (ev) => { if (ev && ev.button !== undefined && ev.button !== 0) return; ev.preventDefault?.(); ev.stopPropagation?.(); drag = true; bind(true); });
        doc.body.appendChild(cur); rt.splitCurtainEl = cur; syncSplitCss(`${rt.splitPct.toFixed(2)}%`);
      }
      if (rt.rootEl && rt.mediaTag === 'IMG' && rt.mediaEl?.src && !rt.rawMirrorEl) {
        const m = mkOwn(doc.createElement('img'));
        m.className = 'ag-prism-wp-raw-mirror'; m.setAttribute('alt', ''); m.setAttribute('aria-hidden', 'true'); m.src = rt.mediaEl.src;
        const fv = rt.rootEl.style?.getPropertyValue?.(`${WP}fit`); if (fv) m.style?.setProperty?.(`${WP}fit`, fv);
        rt.rootEl.appendChild(m); rt.rawMirrorEl = m;
      }
    }
    function setSplit(active, pct) {
      if (rt.destroyed) return false;
      if (Number.isFinite(Number(pct))) rt.splitPct = cl(pct, 10, 90, 50);
      rt.splitActive = Boolean(active) && rt.state.enabled && !isRawHole();
      if (rt.splitActive) { applyCssVars(); ensureSplitCurtain(); } else unmountSplitCurtain();
      rt.livingStage.syncMicaLoop?.();
      notify(); return rt.splitActive;
    }
    function unmountMediaNode(opts) {
      rt.switchEpoch = (rt.switchEpoch || 0) + 1;
      rt.blobFallbackToken = (rt.blobFallbackToken || 0) + 1;
      rt.livingStage.stopAmbilight(true); clearVideoTimers(); rt.videoRetryCount = 0; releaseFxCanvas();
      rt.liveSceneCtl?.destroy?.(); rt.liveSceneCtl = null;
      rt.stageBridge?.unmountMedia?.({ preserveWebgl: Boolean(opts?.preserveWebgl) });
      if (rt.mediaEl) {
        if (rt.mediaTag === 'VIDEO') {
          if (rt.stageBridge?.destroyVideoStrict) rt.stageBridge.destroyVideoStrict(rt.mediaEl, true);
          else { relVid(rt.mediaEl); rm(rt.mediaEl); }
        } else {
          if (rt.mediaTag === 'IMG') { try { rt.mediaEl.removeAttribute?.('src'); rt.mediaEl.src = ''; } catch {} }
          else if (rt.mediaTag === 'CANVAS') { try { rt.mediaEl.width = rt.mediaEl.height = 0; } catch {} }
          rm(rt.mediaEl);
        }
      }
      rm(rt.rawMirrorEl); rt.rawMirrorEl = rt.mediaEl = null; rt.mediaTag = rt.activeSrc = ''; revokeActiveObjectUrl();
    }
    function unmountRootLayer(removeStyle) {
      stopHoleTracking(); rt.holeMode = 'none'; rt.lastHoleClipSig = '';
      resetStageTransform(); unmountSplitCurtain();
      rt.stageBridge?.teardownAll?.(); rt.livingStage.teardownAll(Boolean(removeStyle)); rt.homePlaque.unmount();
      rt.peekActive = false; rt.highlightRolloff = 0; unmountMediaNode(); rm(rt.rootEl);
      try { const o = doc.getElementById?.(C.WALLPAPER_ROOT_ID); if (o) { for (const v of o.querySelectorAll?.('video') || []) relVid(v); o.remove?.(); } } catch {}
      rt.rootEl = rt.stageEl = rt.ambientEl = rt.dimEl = rt.grainEl = null; clearCssVarsAndAttrs();
      if (removeStyle) { rt.curator?.disposeDnaCanvas?.(); detachAdoptedStyleSheet(); rm(doc.getElementById?.(C.WALLPAPER_STYLE_ID)); }
    }
    function ensureRootLayer() {
      if (rt.destroyed || !doc.body) return null;
      if (rt.rootEl && rt.rootEl.parentElement === doc.body && rt.stageEl) return rt.rootEl;
      const ex = doc.getElementById?.(C.WALLPAPER_ROOT_ID);
      if (ex) { for (const v of ex.querySelectorAll?.('video') || []) relVid(v); ex.remove?.(); }
      const mkDiv = (cls) => { const d = mkOwn(doc.createElement('div')); if (cls) d.className = cls; return d; };
      const el = mkDiv('ag-prism-wp-root'); el.id = C.WALLPAPER_ROOT_ID; el.setAttribute('aria-hidden', 'true'); el.setAttribute('data-ag-prism-layer', 'wallpaper');
      const stage = mkDiv('ag-prism-wp-stage'), amb = mkDiv('ag-prism-wp-ambient'), dim = mkDiv('ag-prism-wp-dim'), grain = mkDiv('ag-prism-wp-grain'), uri = tMod.getStaticBlueNoiseUri(doc);
      amb.setAttribute('aria-hidden', 'true');
      if (uri) grain.style.backgroundImage = `url("${uri}")`;
      el.appendChild(stage); el.appendChild(amb); el.appendChild(dim); el.appendChild(grain);
      if (doc.body.firstChild && isFn(doc.body.insertBefore)) doc.body.insertBefore(el, doc.body.firstChild); else doc.body.appendChild(el);
      rt.rootEl = el; rt.stageEl = stage; rt.ambientEl = amb; rt.dimEl = dim; rt.grainEl = grain; rt.lastHoleClipSig = ''; return el;
    }
    function attachFxAndProcedural(bgCanvas) {
      if (rt.destroyed || !rt.rootEl) return;
      const eco = isEco(doc, win);
      if (!bgCanvas || rt.mediaTag === 'IMG' || rt.mediaTag === 'VIDEO') { releaseFxCanvas(); return; }
      const pMod = getProceduralMod(); if (!pMod?.createProceduralEngine) return;
      if (!rt.fxCanvasEl && !eco) {
        const fx = mkOwn(doc.createElement('canvas')); fx.className = 'ag-prism-wp-fx'; fx.setAttribute('aria-hidden', 'true');
        if (rt.dimEl && isFn(rt.rootEl.insertBefore)) rt.rootEl.insertBefore(fx, rt.dimEl); else rt.rootEl.appendChild(fx);
        rt.fxCanvasEl = fx;
      }
      if (!rt.procEngine) rt.procEngine = pMod.createProceduralEngine({ window: win, document: doc, onCanvasSwap: (nx, pv) => { if (rt.mediaEl === pv) rt.mediaEl = nx; } });
      rt.procEngine.attach(bgCanvas, eco ? null : rt.fxCanvasEl); syncProceduralState(true);
      if (bgCanvas && rt.mediaTag === 'CANVAS') {
        rt.curator.sampleSourceDna(null); applyCssVars();
        if (!doc.documentElement?.classList?.contains?.('ag-th-sw') && !doc.documentElement?.classList?.contains?.('no-transitions')) rt.curator.broadcastCuratorSync();
      }
    }
    function activateBuiltinFallback(reasonCode) {
      if (rt.destroyed || !rt.stageEl) return;
      const pMod = getProceduralMod(); rt.lastError = reasonCode || 'video-stream-blocked';
      if (!pMod?.createProceduralEngine) { rt.renderMode = 'error'; notify(); return; }
      unmountMediaNode();
      const cv = mkOwn(doc.createElement('canvas')); cv.className = 'ag-prism-wp-media'; cv.setAttribute('aria-hidden', 'true');
      rt.stageEl.appendChild(cv); rt.mediaEl = cv; rt.mediaTag = 'CANVAS'; rt.activeSrc = 'builtin:fallback'; rt.renderMode = 'fallback-builtin';
      attachFxAndProcedural(cv); notify();
    }
    async function tryImageBlobFallback(img, rev, bKey, ep) {
      const spec = rt.curator.resolveActiveMediaSpec(), key = bKey || `${rev}:${spec.slotKey}:${spec.mediaUrl || ''}`;
      if (rt.destroyed || rt.blobFallbackInFlight || rt.blobFallbackTriedKey === key || !rt.state.enabled || spec.mediaType !== 'image') return;
      if (ep !== undefined && ep !== rt.switchEpoch) return;
      rt.blobFallbackTriedKey = key; rt.blobFallbackInFlight = true;
      const blobToken = (rt.blobFallbackToken = (rt.blobFallbackToken || 0) + 1);
      try {
        const res = await bridge.getMediaBlob({ rev, slot: spec.slotKey });
        if (rt.destroyed || !rt.state.enabled || rt.state.rev !== rev || img !== rt.mediaEl) return;
        if (blobToken !== rt.blobFallbackToken || (ep !== undefined && ep !== rt.switchEpoch)) return;
        if (!res?.ok || !res.base64 || !res.mimeType) { rt.renderMode = 'error'; rt.lastError = res?.code || res?.error || 'csp-blocked'; notify(); return; }
        const bytes = b64Bytes(res.base64, win), BC = win.Blob || (typeof Blob !== 'undefined' ? Blob : null), uApi = win.URL || (typeof URL !== 'undefined' ? URL : null);
        if (!BC || !uApi?.createObjectURL || !bytes.length) { rt.renderMode = 'error'; rt.lastError = 'blob-api-unavailable'; notify(); return; }
        const nextUrl = uApi.createObjectURL(new BC([bytes], { type: res.mimeType })); revokeActiveObjectUrl();
        rt.activeObjectUrl = rt.activeSrc = nextUrl; rt.renderMode = 'blob-fallback'; rt.lastError = '';
        img.setAttribute('data-render-mode', 'blob-fallback'); img.src = nextUrl;
        if (rt.rawMirrorEl) rt.rawMirrorEl.src = nextUrl; notify();
      } catch { if (!rt.destroyed && blobToken === rt.blobFallbackToken && (ep === undefined || ep === rt.switchEpoch)) { rt.renderMode = 'error'; rt.lastError = 'csp-fallback-failed'; notify(); } }
      finally { if (blobToken === rt.blobFallbackToken) rt.blobFallbackInFlight = false; }
    }
    function mountLiveScene(spec, liveScene, epoch, { alive, syncD, syncSceneViewport, onControlPlayback } = {}) {
      if (rt.destroyed) return null;
      if (isFn(syncSceneViewport)) syncSceneViewport();
      if (!rt.viewerId) rt.viewerId = `wprt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      rt.activeLiveEpoch = epoch;
      rt.activeLiveSwitchSeq = Number(liveScene?.switchSeq) || 0;
      rt.liveDnaRetryLeft = 0;
      rt.livingStage?.resetMicaForScene?.(epoch);
      const lsMod = (win && win.__agPrismWpLiveSceneStage) || G.__agPrismWpLiveSceneStage
        || (typeof window !== 'undefined' && window.__agPrismWpLiveSceneStage)
        || (req ? (() => { try { return req('./live-scene-stage.js'); } catch { return null; } })() : null);
      const isLC = () => Boolean(alive?.()) && rt.liveSceneCtl === ctl && rt.activeLiveEpoch === rt.switchEpoch;
      const applyLiveDna = (cv, dm) => {
        const dna = rt.curator.sampleSourceDna(cv || rt.mediaEl, dm);
        rt.liveDnaRetryLeft = (!dna || dna.pixelCount < 4 || dna.meanLuma < 0.015) ? 1 : 0;
        applyCssVars();
        rt.livingStage?.syncMicaLoop?.();
        syncD?.();
      };
      const ctl = lsMod?.createLiveSceneController?.({
        window: win, document: doc, stageEl: rt.stageEl, previewUrl: spec?.previewUrl || '', liveScene, viewerId: rt.viewerId,
        onControlPlayback: (action, payload) => {
          const res = onControlPlayback?.(action, payload);
          if (res && typeof res.then === 'function') {
            return res.then((r) => {
              if (alive?.() && r?.ok && r.recovered && r.liveScene) {
                if (Number(r.liveScene.switchSeq) > 0) rt.activeLiveSwitchSeq = Number(r.liveScene.switchSeq);
                if (rt.state?.liveScene) rt.state.liveScene = r.liveScene;
                rt.livingStage?.resetMicaForScene?.(rt.switchEpoch + 1);
              }
              return r;
            }).catch(() => null);
          }
          return res;
        },
        onFirstFrame: (cv, fSeq, dm) => {
          if (isLC() && (!cv || cv === rt.mediaEl) && (fSeq === undefined || fSeq >= rt.activeLiveSwitchSeq)) {
            applyLiveDna(cv, { rgba: dm?.rgba, width: dm?.width, height: dm?.height, forceResample: true });
          }
        },
        onMicaPixels: (rgba, w, h, meta) => {
          if (!alive?.() || rt.liveSceneCtl !== ctl) return;
          if (meta?.switchSeq !== undefined && rt.activeLiveSwitchSeq > 0 && Number(meta.switchSeq) !== rt.activeLiveSwitchSeq) return;
          rt.livingStage?.applyExternalMicaPixels?.(rgba, w, h, meta);
          if (isLC() && (rt.liveDnaRetryLeft > 0 || !rt.dnaData || rt.dnaData.pixelCount < 4) && rgba?.length >= 16) {
            rt.liveDnaRetryLeft = 0;
            rt.curator.sampleSourceDna(rt.mediaEl, { rgba, width: w, height: h, forceResample: true });
            applyCssVars();
            syncD?.();
          }
        },
        onCanvasSwap: (cv) => {
          if (rt.liveSceneCtl === ctl) {
            rt.mediaEl = cv;
            if (alive?.()) { applyCssVars({ forceSync: true }); rt.livingStage?.syncMicaLoop?.(); }
          }
        },
        onError: (e) => { if (alive?.() && rt.liveSceneCtl === ctl) rt.lastError = e?.code || 'live-scene-error'; },
      }) || null;
      rt.liveSceneCtl = ctl;
      rt.mediaEl = ctl?.canvas || null;
      rt.mediaTag = 'LIVE_SCENE';
      return ctl;
    }

    return {
      syncBrandPriorityVars, syncDockOpenAttr, syncWpLiveAttr, applyCssVars, cancelCssBatchRaf, clearCssVarsAndAttrs, ensureStyleTag, syncHoleAvoidance, stopHoleTracking,
      ensureRootLayer, unmountRootLayer, unmountMediaNode, attachFxAndProcedural, releaseFxCanvas,
      syncProceduralState, ensureSplitCurtain, unmountSplitCurtain, setSplit, syncVideoPlayback,
      clearVideoTimers, revokeActiveObjectUrl, activateBuiltinFallback, tryImageBlobFallback, cancelParallaxRaf, resetStageTransform, mountLiveScene,
    };
  }

  const exported = { createRuntimeDomHelpers };
  G.__agPrismWpRuntimeDom = exported;
  if (typeof window !== 'undefined') window.__agPrismWpRuntimeDom = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
