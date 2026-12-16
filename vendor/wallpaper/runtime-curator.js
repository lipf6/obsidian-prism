// Obsidian Prism — Channel 7 L1 Optical Curator & Recipe Helpers
// Pure media/recipe utilities + curator/theme/DNA/snapshot controller factory for wallpaper-runtime.js.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const req = typeof require === 'function' ? require : null;
  const colorMod =
    G.__agPrismWpOpticsColor ||
    (typeof window !== 'undefined' && window.__agPrismWpOpticsColor) ||
    (req ? req('./optics-color.js') : null);
  const dnaMod =
    G.__agPrismWpOpticsDna ||
    (typeof window !== 'undefined' && window.__agPrismWpOpticsDna) ||
    (req ? req('./optics-dna.js') : null);
  const livingMod = G.__agPrismWpLivingStage || (typeof window !== 'undefined' && window.__agPrismWpLivingStage) || (req ? (() => { try { return req('./living-stage.js'); } catch { return null; } })() : null);
  const isIgnoreReducedMotion = (d, w) => Boolean(d?.documentElement?.getAttribute?.('data-ag-cs-ignore-rm') === '1' || w?.__agPrism?.getState?.()?.cfg?.ignoreReducedMotion === true || w?.__agPrismDock?.getState?.()?.config?.ignoreReducedMotion === true);

  const { DEFAULT_THEME_PROFILES, clampNum, rgbToHex } = colorMod;
  const { computeMediaKey, buildFallbackPalette, buildFallbackDna, analyzeArtworkDna, getCachedDna, setCachedDna, clearDnaCache } = dnaMod;

  const FORBIDDEN_RECIPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const MAX_CLIENT_RECIPES = 64;

  function decodeBase64ToBytes(b64, win) {
    const s = String(b64 || '').trim();
    if (!s) return new Uint8Array(0);
    if (typeof Buffer !== 'undefined' && typeof Buffer.from === 'function') {
      const buf = Buffer.from(s, 'base64');
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    const atobFn = (win && typeof win.atob === 'function' && win.atob) || (typeof atob === 'function' ? atob : null);
    if (!atobFn) return new Uint8Array(0);
    const bin = atobFn(s);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i) & 0xff;
    return out;
  }

  function releaseVideoElement(videoEl) {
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
  }

  function parseHotkeySpec(spec) {
    const parts = String(spec || 'Alt+Shift+P').split('+').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const out = { alt: false, shift: false, ctrl: false, meta: false, key: 'p' };
    for (let i = 0; i < parts.length; i++) {
      const tok = parts[i];
      if (tok === 'alt' || tok === 'option') out.alt = true;
      else if (tok === 'shift') out.shift = true;
      else if (tok === 'ctrl' || tok === 'control') out.ctrl = true;
      else if (tok === 'meta' || tok === 'cmd' || tok === 'command') out.meta = true;
      else out.key = tok;
    }
    return out;
  }

  const VALID_DIRECTOR_MOODS = new Set(['auto', 'editorial', 'focus', 'immersive']);
  const normMood = (v, fb = 'auto') => (typeof v === 'string' && VALID_DIRECTOR_MOODS.has(v.trim().toLowerCase()) ? v.trim().toLowerCase() : fb);
  const normSandwich = (v, fb = 'auto') => (typeof v === 'boolean' ? (v ? 'auto' : 'off') : (v === 'off' ? 'off' : v === 'auto' ? 'auto' : fb));

  function sanitizeRecipeEntry(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const stage = raw.stage === 'melt' || raw.stage === 'island' || raw.stage === 'aperture' ? raw.stage : 'melt';
    const focalMode =
      raw.focalMode === 'auto' || raw.focalMode === 'left' || raw.focalMode === 'center' || raw.focalMode === 'right'
        ? raw.focalMode
        : 'auto';
    return {
      stage,
      directorMood: normMood(raw.directorMood, 'auto'),
      depthSandwich: normSandwich(raw.depthSandwich, 'auto'),
      exposure: clampNum(raw.exposure, 0.05, 0.95, 0.40),
      blurPx: clampNum(raw.blurPx, 0, 24, 0),
      focalMode,
      selectedSwatchIndex: Math.floor(clampNum(raw.selectedSwatchIndex, 0, 3, 0)),
      customized: Boolean(raw.customized),
      updatedAt: Number.isFinite(Number(raw.updatedAt)) ? Number(raw.updatedAt) : 0,
    };
  }

  function sanitizeMediaRecipesMap(raw, prev) {
    const out = {};
    const mergeFrom = (src) => {
      if (!src || typeof src !== 'object' || Array.isArray(src)) return;
      const keys = Object.keys(src);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (!k || FORBIDDEN_RECIPE_KEYS.has(k) || k.length > 320) continue;
        if (src[k] === null) { delete out[k]; continue; }
        const clean = sanitizeRecipeEntry(src[k]);
        if (clean) out[k] = clean;
      }
    };
    mergeFrom(prev);
    mergeFrom(raw);
    const allKeys = Object.keys(out);
    if (allKeys.length > MAX_CLIENT_RECIPES) {
      allKeys.sort((a, b) => (out[b].updatedAt || 0) - (out[a].updatedAt || 0));
      for (let i = MAX_CLIENT_RECIPES; i < allKeys.length; i++) delete out[allKeys[i]];
    }
    return out;
  }

  function createCuratorHelpers(ctx) {
    const { win, doc, bridge, rt, notify, getProceduralMod, isBrowserHoleActive, refreshLayout, styleId } = ctx;
    const isMotionOff = (d, w) => { const a = d?.documentElement?.getAttribute?.('data-ag-cs-motion'); if (a === 'off') return true; if (a && a !== 'off') return false; return Boolean(w?.__agPrism?.getState?.()?.cfg?.motionLevel === 'off' || w?.__agPrismDock?.getState?.()?.config?.motionLevel === 'off'); };
    const isSystemRm = (d, w) => { if (isIgnoreReducedMotion(d, w)) return false; const g = w?.__agPrismReducedMotionGuard || G.__agPrismReducedMotionGuard, f = w?.__agPrismReducedMotion || G.__agPrismReducedMotion; if (g && f === g.isReducedMotion && typeof g.querySystemReducedMotion === 'function') { try { return Boolean(g.querySystemReducedMotion(w)); } catch {} } if (typeof f === 'function' && (!g || f !== g.isReducedMotion)) { try { return Boolean(f(d, w)); } catch {} } try { return Boolean(w?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch {} return false; };
    const isRmActive = (d, w) => Boolean(isMotionOff(d, w) || (typeof ctx.isReducedMotionActive === 'function' ? ctx.isReducedMotionActive(d, w) : (typeof livingMod?.isReducedMotionActive === 'function' ? livingMod.isReducedMotionActive(d, w) : isSystemRm(d, w))));

    function detectHostThemeMeta() {
      const html = doc.documentElement;
      const body = doc.body;
      let theme = html?.getAttribute?.('data-ag-cs-theme') || '';
      if (theme !== 'light' && theme !== 'dark') {
        const hCls = html && html.classList;
        const bCls = body && body.classList;
        const dataTh = String(html?.getAttribute?.('data-theme') || body?.getAttribute?.('data-theme') || '').trim().toLowerCase();
        const isLightNode = Boolean(
          dataTh === 'light' ||
          (hCls && (hCls.contains('theme-light') || hCls.contains('light-theme') || hCls.contains('light'))) ||
          (bCls && (bCls.contains('theme-light') || bCls.contains('light-theme') || bCls.contains('light')))
        );
        theme = isLightNode ? 'light' : 'dark';
      }
      return {
        theme,
        palette: html?.getAttribute?.('data-ag-cs-palette') || 'obsidian',
        lightPreset: html?.getAttribute?.('data-ag-cs-light-preset') || 'crystal',
        accentKey: html?.getAttribute?.('data-ag-cs-accent') || '',
        motion: html?.getAttribute?.('data-ag-cs-motion') || 'standard',
      };
    }

    function getThemeProfile() {
      const meta = detectHostThemeMeta();
      const proc = getProceduralMod();
      if (proc && typeof proc.resolveThemeProfile === 'function') {
        const p = proc.resolveThemeProfile(meta.theme, meta.palette, meta.lightPreset, meta.accentKey);
        if (p) {
          return {
            ...p,
            isWarm: Boolean(
              p.isWarm || p.key === 'warm-dark' || p.key === 'alabaster-light' || meta.palette === 'warm' || meta.lightPreset === 'alabaster'
            ),
          };
        }
      }
      const key = meta.theme === 'light'
        ? (meta.lightPreset === 'alabaster' || meta.palette === 'warm' ? 'alabaster-light' : 'crystal-light')
        : (meta.palette === 'warm' ? 'warm-dark' : 'obsidian-dark');
      const base = DEFAULT_THEME_PROFILES[key] || DEFAULT_THEME_PROFILES['obsidian-dark'];
      return {
        key,
        isLight: base.isLight,
        isWarm: base.isWarm,
        scrimRgb: base.scrimRgb.slice(),
        sidebarRgb: base.sidebarRgb.slice(),
        fgRgb: base.fgRgb.slice(),
        accentRgb: base.accentRgb.slice(),
      };
    }

    const getActiveSlotKey = () => 'dark';
    const getEffectiveSlotKey = () => 'dark';
    const getActiveSlot = () => rt.state.slots.dark;

    function readAgentSignals() {
      let phase = 'idle';
      let streaming = false;
      let vialFill = 0;
      try {
        const auraEl = doc.querySelector ? doc.querySelector('[data-aura-phase]') : null;
        if (auraEl) phase = auraEl.getAttribute('data-aura-phase') || 'idle';
      } catch {}
      try {
        const pb = (win && win.__agCsPulseBridgeInst) || G.__agCsPulseBridgeInst;
        const dbg = pb && typeof pb.getDebugState === 'function' ? pb.getDebugState() : null;
        if (dbg && typeof dbg === 'object') {
          if (dbg.streaming) streaming = true;
          const pct = Number(dbg.fillRatio ?? dbg.contextRatio ?? dbg.percent);
          if (Number.isFinite(pct)) vialFill = pct > 1 ? pct / 100 : pct;
        }
      } catch {}
      return { phase, streaming, vialFill };
    }

    function resolveActiveMediaSpec() {
      const slotKey = 'dark';
      const effKey = 'dark';
      const slot = rt.state.slots.dark;
      const src = slot.source || { kind: 'builtin', builtinId: 'obsidian-caustics', path: '', steamId: '' };

      if (!rt.state._hasV2) {
        if ((rt.state.mediaUrl || rt.activeObjectUrl) && (rt.state.mediaType === 'image' || rt.state.mediaType === 'video')) {
          return { kind: 'media', mediaType: rt.state.mediaType, mediaUrl: rt.state.mediaUrl || '', builtinId: '', slotKey, effectiveSlotKey: effKey, slot };
        }
        return { kind: 'none', mediaType: '', mediaUrl: '', builtinId: '', slotKey, effectiveSlotKey: effKey, slot };
      }
      if (src.kind === 'builtin') {
        return {
          kind: 'builtin',
          mediaType: 'builtin',
          mediaUrl: '',
          builtinId: src.builtinId || 'obsidian-caustics',
          slotKey,
          effectiveSlotKey: effKey,
          slot,
        };
      }
      if (src.kind === 'none') {
        return { kind: 'none', mediaType: '', mediaUrl: '', builtinId: '', slotKey, effectiveSlotKey: effKey, slot };
      }
      const meta = (rt.state.slotMediaMeta && rt.state.slotMediaMeta.dark) || null;
      const hasSlotUrl = Boolean(rt.state.slotMediaUrls && Object.prototype.hasOwnProperty.call(rt.state.slotMediaUrls, 'dark'));
      const url = hasSlotUrl
        ? (rt.state.slotMediaUrls.dark || '')
        : (slot.mediaUrl || rt.state.mediaUrl || '');
      const mType =
        (meta && meta.mediaType) ||
        (rt.state.slotMediaTypes && rt.state.slotMediaTypes.dark) ||
        slot.mediaType ||
        (!hasSlotUrl ? rt.state.mediaType : '') ||
        '';
      const liveScene = (meta && meta.liveScene) || rt.state.liveScene || null;
      if (mType === 'live-scene' && liveScene) {
        return { kind: 'live-scene', mediaType: 'live-scene', mediaUrl: url, previewUrl: (meta && meta.previewUrl) || url || '', liveScene, slotKey, effectiveSlotKey: effKey, slot };
      }
      if (mType === 'scene' && (meta?.sceneBundleUrl || url || meta?.sceneId || src.steamId)) {
        return { kind: 'scene', mediaType: 'scene', mediaUrl: url, previewUrl: meta?.previewUrl || meta?.primaryImageUrl || '', sceneId: meta?.sceneId || src.steamId || '', sceneBundleUrl: meta?.sceneBundleUrl || '', sceneAssetBaseUrl: meta?.sceneAssetBaseUrl || '', slotKey, effectiveSlotKey: effKey, slot };
      }
      if ((url || rt.activeObjectUrl) && (mType === 'image' || mType === 'video')) {
        return {
          kind: 'media',
          mediaType: mType,
          mediaUrl: url,
          builtinId: '',
          companionFgUrl: (meta && meta.companionFgUrl) || '',
          companionDepthUrl: (meta && meta.companionDepthUrl) || '',
          slotKey,
          effectiveSlotKey: effKey,
          slot,
        };
      }
      return { kind: 'builtin', mediaType: 'builtin', mediaUrl: '', builtinId: 'obsidian-caustics', slotKey, effectiveSlotKey: effKey, slot };
    }

    function getCurrentMediaKey() {
      const effKey = getEffectiveSlotKey();
      return computeMediaKey(rt.state.slots[effKey] || rt.state.slots.dark, effKey);
    }

    const isMediaCustomized = (mk) => Boolean(mk && rt.state.mediaRecipes && rt.state.mediaRecipes[mk] && rt.state.mediaRecipes[mk].customized === true);

    function applyStoredRecipeForMedia(mk) {
      if (!mk || !isMediaCustomized(mk)) return false;
      const rec = rt.state.mediaRecipes[mk];
      const slot = getActiveSlot();
      if (!slot || !rec) return false;
      slot.stage = rec.stage;
      slot.directorMood = normMood(rec.directorMood, slot.directorMood || 'auto');
      slot.exposure = rec.exposure;
      slot.blurPx = rec.blurPx;
      if (slot.advanced) {
        slot.advanced.focalMode = rec.focalMode;
        slot.advanced.depthSandwich = normSandwich(rec.depthSandwich, slot.advanced.depthSandwich || 'auto');
        slot.advanced.selectedSwatchIndex = rec.selectedSwatchIndex;
      }
      rt.lastCuratedMediaKey = mk;
      return true;
    }

    const BUILTIN_WORLD_IDS = new Set(['obsidian-caustics', 'daylight-blinds', 'liquid-mica', 'obsidian-facets', 'monolith-meridian']);

    function buildBuiltinWorldDna(builtinId, prof) {
      const id = String(builtinId || '').trim().toLowerCase();
      const isLight = Boolean(prof && prof.isLight);
      let seedRgb = (prof && prof.accentRgb) || [91, 137, 214];
      if (id === 'daylight-blinds') seedRgb = [204, 162, 108];
      else if ((id === 'liquid-mica' || id === 'monolith-meridian') && !isLight) seedRgb = [122, 167, 248];
      const dna = buildFallbackDna(seedRgb, isLight);
      const trMap = {
        'obsidian-caustics': isLight ? [236, 241, 249] : [12, 16, 26],
        'daylight-blinds': isLight ? [244, 238, 226] : [26, 22, 18],
        'liquid-mica': isLight ? [238, 242, 249] : [16, 20, 32],
        'obsidian-facets': isLight ? [240, 243, 248] : [14, 15, 22],
        'monolith-meridian': isLight ? [237, 241, 248] : [13, 18, 28],
      };
      dna.topRightRgb = (trMap[id] || (isLight ? [240, 243, 248] : [14, 16, 24])).slice();
      dna.recommendedStage = 'melt';
      if (id === 'daylight-blinds') {
        dna.archetype = isLight ? 'minimal-editorial' : 'dark-neon';
        dna.toneKey = 'amber';
      } else if (id === 'liquid-mica' || id === 'monolith-meridian') {
        dna.archetype = isLight ? 'minimal-editorial' : 'dark-neon';
      }
      return dna;
    }

    function applyDirectorAutoCurate(dna, mk, forceReset) {
      if (!dna) return false;
      const slot = getActiveSlot();
      if (!slot) return false;
      const isBuiltin = Boolean((mk && mk.startsWith('builtin:')) || slot.source?.kind === 'builtin');
      if (!forceReset) {
        if (!isBuiltin && mk && Number.isFinite(dna.pixelCount) && dna.pixelCount >= 64) {
          rt.lastCuratedMediaKey = mk;
        }
        return false;
      }
      rt.lastCuratedMediaKey = mk || getCurrentMediaKey();
      slot.stage = isBuiltin ? 'melt' : (dna.recommendedStage || 'melt');
      slot.exposure = clampNum(dna.recommendedExposure, 0.05, 0.95, slot.exposure);
      rt.state.opacity = clampNum(slot.exposure, 0.05, 0.95, rt.state.opacity);
      slot.blurPx = 0;
      rt.state.blurPx = 0;
      slot.preset = 'balanced';
      slot.directorMood = 'auto';
      if (slot.advanced) {
        slot.advanced.focalMode = dna.recommendedFocal || 'auto';
        slot.advanced.selectedSwatchIndex = 0;
        slot.advanced.depthSandwich = 'auto';
      }
      return true;
    }

    function saveLocalRecipeCustomization(mk, patch) {
      const key = mk || getCurrentMediaKey();
      if (!key || FORBIDDEN_RECIPE_KEYS.has(key)) return null;
      const slot = getActiveSlot();
      const adv = (slot && slot.advanced) || {};
      const entry = sanitizeRecipeEntry({
        stage: patch && patch.stage !== undefined ? patch.stage : slot.stage,
        directorMood: patch && patch.directorMood !== undefined ? patch.directorMood : slot.directorMood,
        depthSandwich: patch && patch.depthSandwich !== undefined ? patch.depthSandwich : adv.depthSandwich,
        exposure: patch && patch.exposure !== undefined ? patch.exposure : slot.exposure,
        blurPx: patch && patch.blurPx !== undefined ? patch.blurPx : slot.blurPx,
        focalMode: patch && patch.focalMode !== undefined ? patch.focalMode : adv.focalMode,
        selectedSwatchIndex: patch && patch.selectedSwatchIndex !== undefined ? patch.selectedSwatchIndex : adv.selectedSwatchIndex,
        customized: true,
        updatedAt: Date.now(),
      });
      if (!entry) return null;
      rt.state.mediaRecipes = sanitizeMediaRecipesMap({ [key]: entry }, rt.state.mediaRecipes);
      rt.lastCuratedMediaKey = key;
      rt.pendingCuratorResetKey = '';
      return entry;
    }

    function commitDnaSnapshot(dna, mk) {
      rt.dnaData = dna;
      rt.paletteData = dna;
      rt.focalPoint = { ...dna.focal };
      rt.smartComposition = dna.smartComposition || null;
      rt.polarityPressure = dna.polarityPressure || null;
      rt.apcaDiagnostics = dna.apcaDiagnostics || null;
      rt.activeMediaKey = mk;
      rt.livingStage.seedAmbilightFromDna(dna);
      return dna;
    }

    function sampleSourceDna(sourceEl, opts) {
      const prof = getThemeProfile();
      const spec = resolveActiveMediaSpec();
      const mk = getCurrentMediaKey();
      const polarity = prof.isLight ? 'light' : 'dark';
      const isBuiltinWorld = Boolean(
        spec.kind === 'builtin' ||
        rt.renderMode === 'builtin' ||
        rt.renderMode === 'fallback-builtin' ||
        (spec.builtinId && BUILTIN_WORLD_IDS.has(String(spec.builtinId).trim().toLowerCase()))
      );
      const isWebglCanvas = Boolean(
        sourceEl &&
        String(sourceEl.tagName || '').toUpperCase() === 'CANVAS' &&
        (sourceEl.getAttribute?.('data-ag-wp-webgl') === '1' || rt.procEngine?.getMode?.() === 'webgl2')
      );
      const hasRgba = Boolean(opts && opts.rgba && opts.rgba.length >= 16);
      if (!(opts && opts.forceResample) && mk && typeof getCachedDna === 'function') {
        const cached = getCachedDna(mk, polarity);
        if (cached) {
          commitDnaSnapshot(cached, mk);
          applyDirectorAutoCurate(cached, mk, false);
          return cached;
        }
      }
      if ((!sourceEl && !hasRgba) || isBuiltinWorld || isWebglCanvas) {
        const built = isBuiltinWorld
          ? buildBuiltinWorldDna(spec.builtinId, prof)
          : buildFallbackDna(prof.accentRgb, prof.isLight);
        if (isBuiltinWorld && mk && typeof setCachedDna === 'function') setCachedDna(mk, polarity, built);
        return commitDnaSnapshot(built, mk);
      }
      let sampled = null;
      if (hasRgba) {
        sampled = analyzeArtworkDna(
          opts.rgba,
          Number(opts.width) > 0 ? Number(opts.width) : 64,
          Number(opts.height) > 0 ? Number(opts.height) : 36,
          { isLight: prof.isLight, fallbackAccentRgb: prof.accentRgb, layoutMetrics: rt.layoutMetrics }
        );
      } else {
        try {
          if (!rt.dnaCanvas && typeof doc.createElement === 'function') {
            rt.dnaCanvas = doc.createElement('canvas');
            rt.dnaCanvas.width = 64;
            rt.dnaCanvas.height = 36;
            rt.dnaCtx = typeof rt.dnaCanvas.getContext === 'function' ? rt.dnaCanvas.getContext('2d', { willReadFrequently: true }) : null;
          }
          if (!rt.dnaCtx || typeof rt.dnaCtx.drawImage !== 'function' || typeof rt.dnaCtx.getImageData !== 'function') {
            return commitDnaSnapshot(buildFallbackDna(prof.accentRgb, prof.isLight), mk);
          }
          rt.dnaCtx.clearRect(0, 0, 64, 36);
          rt.dnaCtx.drawImage(sourceEl, 0, 0, 64, 36);
          const img = rt.dnaCtx.getImageData(0, 0, 64, 36);
          sampled = analyzeArtworkDna(
            img && img.data,
            Number(img && img.width) > 0 ? Number(img.width) : 64,
            Number(img && img.height) > 0 ? Number(img.height) : 36,
            { isLight: prof.isLight, fallbackAccentRgb: prof.accentRgb, layoutMetrics: rt.layoutMetrics }
          );
        } catch {
          sampled = buildFallbackDna(prof.accentRgb, prof.isLight);
        }
      }
      const srcTag = String(sourceEl?.tagName || '').toUpperCase();
      const isFb = Boolean(!sampled || sampled.isFallbackDna || (sampled.pixelCount || 0) < 4);
      if (isFb && rt.activeMediaKey === mk && rt.dnaData && !rt.dnaData.isFallbackDna && (rt.dnaData.pixelCount || 0) >= 4) return sampled;
      const isDarkFrame = (srcTag === 'VIDEO' || rt.mediaTag === 'LIVE_SCENE') && sampled.meanLuma < 0.015;
      if (mk && !isFb && !isDarkFrame && typeof setCachedDna === 'function') setCachedDna(mk, polarity, sampled);
      commitDnaSnapshot(sampled, mk);
      if (!isFb) applyDirectorAutoCurate(sampled, mk, false);
      return sampled;
    }

    function buildCuratorSnapshot() {
      const prof = getThemeProfile();
      const slot = getActiveSlot();
      const dna = rt.dnaData || buildFallbackDna(prof.accentRgb, prof.isLight);
      const mk = getCurrentMediaKey();
      rt.activeMediaKey = mk;
      const stg = rt.livingStage.getStatus();
      const polarityPressure = dna.polarityPressure || rt.polarityPressure || {
        shouldNudge: false,
        requiredDimRatio: 0,
        recommendedPolarity: prof.isLight ? 'dark' : 'light',
        toneContrastGap: 0,
        reason: 'polarity-aligned',
      };
      const baseApca = dna.apcaDiagnostics || rt.apcaDiagnostics || {};
      const apcaLc = Number.isFinite(Number(rt.currentApcaLc)) && rt.currentApcaLc !== 0
        ? Number(Number(rt.currentApcaLc).toFixed(2))
        : (Number.isFinite(Number(baseApca.readerSurfaceLc)) ? Number(baseApca.readerSurfaceLc) : 0);
      const apcaDiagnostics = { ...baseApca, apcaLc };
      const depthSandwichState = rt.stageBridge && typeof rt.stageBridge.getDepthSandwichState === 'function'
        ? rt.stageBridge.getDepthSandwichState()
        : { active: false, tier: 'none', reason: 'inactive', overlapRatio: 0, confidence: 0 };
      const styleLabel = dna.archetype || 'minimal-editorial';
      return {
        archetype: dna.archetype,
        styleLabel,
        toneKey: dna.toneKey,
        recommendedStage: dna.recommendedStage,
        recommendedExposure: dna.recommendedExposure,
        recommendedFocal: dna.recommendedFocal,
        recommendedDirectorMood: dna.recommendedDirectorMood || 'auto',
        directorMood: normMood(slot && slot.directorMood, 'auto'),
        depthSandwich: normSandwich(slot && slot.advanced && slot.advanced.depthSandwich, 'auto'),
        smartComposition: dna.smartComposition || rt.smartComposition || null,
        polarityPressure,
        apcaDiagnostics,
        apcaLc,
        depthSandwichState,
        theaterAct: stg.currentAct || 'focus-coding',
        webglActive: Boolean(rt.stageBridge && rt.stageBridge.isWebglActive && rt.stageBridge.isWebglActive()),
        customized: isMediaCustomized(mk),
        mediaKey: mk,
        gridTopGlare: Number(clampNum(dna.topRowGlare, 0, 1, 0).toFixed(3)),
        highlightRolloff: Number(rt.highlightRolloff.toFixed(3)),
        ambilightActive: Boolean(stg.ambilightActive),
        curtainActive: Boolean(stg.curtainActive),
        focusSinkActive: Boolean(stg.focusSinkActive),
      };
    }

    // 单向只读遥测上报器：仅向 Studio 汇报视觉遥测，严禁下发/反写用户 stage/slots 配置（消除双向 postMessage 回环振荡）
    function broadcastCuratorSync(force) {
      if (rt.destroyed || !doc.querySelectorAll) return 0;
      const meta = detectHostThemeMeta();
      const hostTheme = meta.theme === 'light' ? 'light' : 'dark';
      const slotKey = getActiveSlotKey();
      const prof = getThemeProfile();
      const dna = rt.dnaData || buildFallbackDna(prof.accentRgb, prof.isLight);
      const sw = dna.swatches && dna.swatches.length ? dna.swatches : buildFallbackPalette(prof.accentRgb, prof.isLight).swatches;
      const curator = buildCuratorSnapshot();
      const hostSkin = prof.key === 'alabaster-light' ? 'prism-alabaster' : prof.key === 'crystal-light' ? 'prism-crystal' : prof.key === 'warm-dark' ? 'prism-warm' : 'prism-obsidian';
      const palette = sw.map((s) => ({ rgb: s.rgb.slice(), hex: s.hex }));
      const readonlyCurator = {
        archetype: curator.archetype,
        styleLabel: curator.styleLabel,
        toneKey: curator.toneKey,
        recommendedStage: curator.recommendedStage,
        recommendedExposure: curator.recommendedExposure,
        recommendedFocal: curator.recommendedFocal,
        recommendedDirectorMood: curator.recommendedDirectorMood,
        smartComposition: curator.smartComposition,
        polarityPressure: curator.polarityPressure,
        apcaDiagnostics: curator.apcaDiagnostics,
        apcaLc: curator.apcaLc,
        depthSandwichState: curator.depthSandwichState,
        theaterAct: curator.theaterAct,
        webglActive: curator.webglActive,
        customized: curator.customized,
        mediaKey: curator.mediaKey,
      };
      const payload = {
        readonlyTelemetry: true,
        enabled: Boolean(rt.state.enabled),
        activeSlotKey: slotKey,
        effectiveSlotKey: getEffectiveSlotKey(),
        adaptiveTint: rt.state.adaptiveTint !== false,
        hostTheme,
        hostSkin,
        mediaKey: curator.mediaKey,
        palette,
        swatches: palette,
        apcaLc: curator.apcaLc,
        apcaDiagnostics: curator.apcaDiagnostics,
        polarityPressure: curator.polarityPressure,
        depthSandwichState: curator.depthSandwichState,
        toneKey: curator.toneKey,
        styleLabel: curator.styleLabel,
        archetype: curator.archetype,
        theaterAct: curator.theaterAct,
        smartComposition: curator.smartComposition,
        curator: readonlyCurator,
      };
      let sig = '';
      try { sig = JSON.stringify(payload); } catch { sig = ''; }
      if (!force && sig && sig === rt.lastTelemetrySig) return 0;
      const msg = { type: 'wallpaper-curator-sync', payload };
      let sent = 0;
      try {
        const frames = doc.querySelectorAll('iframe[data-testid="sidecar-iframe"]');
        for (let i = 0; i < frames.length; i++) {
          const fr = frames[i];
          const src = String((fr && (fr.src || fr.getAttribute?.('src'))) || '');
          const m = /^(plugin:\/\/obsidian-prism--daemon-[a-z0-9._-]+|http:\/\/127\.0\.0\.1(?::\d{1,5})?)(?:\/|$)/i.exec(src);
          if (!m) continue;
          if (fr.contentWindow && typeof fr.contentWindow.postMessage === 'function') {
            try { fr.contentWindow.postMessage(msg, m[1]); sent += 1; } catch {}
          }
        }
      } catch {}
      if (sent > 0 && sig) rt.lastTelemetrySig = sig;
      return sent;
    }

    function selectSwatch(index, persist) {
      if (rt.destroyed || !rt.state.enabled) return 0;
      const slot = getActiveSlot();
      const idx = Math.floor(clampNum(index, 0, 3, 0));
      if (slot && slot.advanced) slot.advanced.selectedSwatchIndex = idx;
      const mk = getCurrentMediaKey();
      const recipe = saveLocalRecipeCustomization(mk, { selectedSwatchIndex: idx });
      rt.dom.applyCssVars();
      rt.dom.syncProceduralState(false);
      broadcastCuratorSync();
      notify();
      if (persist && bridge.isOnline()) {
        void bridge.saveConfig({
          slot: getEffectiveSlotKey(),
          advanced: { selectedSwatchIndex: idx },
          ...(recipe ? { mediaRecipes: { [mk]: recipe } } : {}),
        }).catch?.(() => {});
      }
      return idx;
    }

    function resetCurator(persist) {
      const mk = getCurrentMediaKey();
      if (rt.state.mediaRecipes && mk && !FORBIDDEN_RECIPE_KEYS.has(mk)) delete rt.state.mediaRecipes[mk];
      rt.lastCuratedMediaKey = '';
      rt.pendingCuratorResetKey = mk || '';
      const prof = getThemeProfile();
      applyDirectorAutoCurate(rt.dnaData || buildFallbackDna(prof.accentRgb, prof.isLight), mk, true);
      if (rt.state.enabled) {
        refreshLayout();
        rt.dom.applyCssVars();
        rt.livingStage.syncAmbilightLoop();
        rt.dom.syncProceduralState(false);
        broadcastCuratorSync();
        notify();
      }
      const slotKey = getEffectiveSlotKey();
      const slot = getActiveSlot();
      const focalMode = slot.advanced?.focalMode || 'auto';
      if (persist === true && bridge.isOnline()) {
        const callFn = typeof bridge.setConfig === 'function' ? bridge.setConfig : bridge.saveConfig;
        if (typeof callFn === 'function') {
          const resetSlotValues = {
            stage: slot.stage, directorMood: 'auto', depthSandwich: 'auto',
            exposure: slot.exposure, blurPx: 0, focalMode, selectedSwatchIndex: 0,
          };
          void callFn({
            slot: slotKey,
            stage: slot.stage,
            directorMood: 'auto',
            exposure: slot.exposure,
            blurPx: 0,
            advanced: { focalMode, depthSandwich: 'auto', selectedSwatchIndex: 0 },
            resetRecipeKey: mk,
            resetSlotValues,
          }).catch?.(() => {});
        }
      }
      return {
        ok: true, mediaKey: mk, slot: slotKey, stage: slot.stage, directorMood: 'auto', depthSandwich: 'auto',
        exposure: slot.exposure, blurPx: 0, focalMode, selectedSwatchIndex: 0, curator: buildCuratorSnapshot(),
      };
    }

    function reconcileRecipesOnConfig(nextCfg, prevMediaKey, prevRecipes) {
      const nextMediaKey = getCurrentMediaKey();
      rt.activeMediaKey = nextMediaKey;
      const prevCustomized = Boolean(prevRecipes?.[nextMediaKey]?.customized);
      const nextCustomized = Boolean(rt.state.mediaRecipes?.[nextMediaKey]?.customized);
      const pendingResetMatch = Boolean(rt.pendingCuratorResetKey && rt.pendingCuratorResetKey === nextMediaKey && !nextCustomized);

      if (nextMediaKey !== prevMediaKey) {
        rt.lastCuratedMediaKey = '';
        rt.pendingCuratorResetKey = '';
        rt.homePlaque.resetDismissed();
        const prof = getThemeProfile();
        const cached = typeof getCachedDna === 'function' ? getCachedDna(nextMediaKey, prof.isLight ? 'light' : 'dark') : null;
        if (cached) commitDnaSnapshot(cached, nextMediaKey);
        else rt.dnaData = rt.paletteData = null;
        if (isMediaCustomized(nextMediaKey)) applyStoredRecipeForMedia(nextMediaKey);
      } else if ((nextCfg.resetRecipeKey && nextCfg.resetRecipeKey === nextMediaKey) || (prevCustomized && !nextCustomized) || pendingResetMatch) {
        rt.pendingCuratorResetKey = '';
        rt.lastCuratedMediaKey = '';
        const prof = getThemeProfile();
        applyDirectorAutoCurate(rt.dnaData || buildFallbackDna(prof.accentRgb, prof.isLight), nextMediaKey, true);
      } else if (nextCfg.mediaRecipes && nextCfg.mediaRecipes[nextMediaKey]?.customized === true) {
        rt.pendingCuratorResetKey = '';
        const prevRec = prevRecipes?.[nextMediaKey], nextRec = rt.state.mediaRecipes?.[nextMediaKey];
        const recChanged = !prevRec || !prevRec.customized || (nextRec && Number(nextRec.updatedAt || 0) !== Number(prevRec.updatedAt || 0));
        if (recChanged || !nextCfg.slots?.dark) applyStoredRecipeForMedia(nextMediaKey);
      }
    }

    function getState() {
      const slotKey = getActiveSlotKey();
      const effKey = getEffectiveSlotKey();
      const slot = getActiveSlot();
      const prof = getThemeProfile();
      const sw = (rt.paletteData && rt.paletteData.swatches) || buildFallbackPalette(prof.accentRgb, prof.isLight).swatches;
      const curator = buildCuratorSnapshot();
      return {
        ...rt.state,
        activeSlotKey: slotKey,
        effectiveSlotKey: effKey,
        adaptiveTint: rt.state.adaptiveTint !== false,
        activeSlot: slot,
        mediaKey: curator.mediaKey,
        curator,
        stage: slot.stage || 'melt',
        scene: rt.layoutMetrics.scene,
        narrow: rt.layoutMetrics.narrow,
        focalPoint: { ...rt.focalPoint },
        renderMode: rt.renderMode,
        lastError: rt.lastError,
        holeHidden: isBrowserHoleActive(),
        videoPaused: rt.videoPausedByRule,
        pausedByReducedMotion: Boolean(rt.state.enabled && !rt.destroyed && isRmActive(doc, win)), pausedByMotionOff: Boolean(rt.state.enabled && !rt.destroyed && isMotionOff(doc, win)), pausedBySystemReducedMotion: Boolean(rt.state.enabled && !rt.destroyed && isSystemRm(doc, win)), ignoreReducedMotion: isIgnoreReducedMotion(doc, win),
        hasObjectUrl: Boolean(rt.activeObjectUrl),
        bridgeOnline: bridge.isOnline(),
        peekActive: rt.peekActive,
        splitActive: rt.splitActive,
        splitPct: rt.splitPct,
        contrastRatio: Number(rt.currentContrast.toFixed(2)),
        lowContrastWarning: rt.lowContrastWarning,
        swatches: sw.map((s) => ({ rgb: s.rgb.slice(), hex: s.hex })),
        themeProfile: prof,
      };
    }

    function getEnvironmentTone() {
      const meta = detectHostThemeMeta();
      const st = getState();
      return {
        active: Boolean(rt.state.enabled),
        theme: meta.theme,
        palette: meta.palette,
        lightPreset: meta.lightPreset,
        slotKey: st.activeSlotKey,
        stage: st.stage,
        scene: st.scene,
        narrow: st.narrow,
        focalPoint: st.focalPoint,
        primaryRgb: rt.activeRimRgb.slice(),
        primaryHex: rgbToHex(rt.activeRimRgb),
        swatches: st.swatches,
        contrastRatio: st.contrastRatio,
        lowContrastWarning: rt.lowContrastWarning,
        rimRgb: rt.activeRimRgb.slice(),
        mascotResonance: Boolean(st.activeSlot?.advanced?.mascotResonance !== false),
        curator: st.curator,
      };
    }

    function getDebugState() {
      const curator = buildCuratorSnapshot();
      const stg = rt.livingStage.getStatus();
      return {
        destroyed: rt.destroyed,
        enabled: rt.state.enabled,
        runtimeMounted: true,
        renderMode: rt.renderMode,
        lastError: rt.lastError,
        mediaTag: rt.mediaTag,
        mediaKey: curator.mediaKey,
        archetype: curator.archetype,
        toneKey: curator.toneKey,
        customized: curator.customized,
        stage: getActiveSlot().stage || 'melt',
        scene: rt.layoutMetrics.scene,
        narrow: rt.layoutMetrics.narrow,
        plaqueLeft: rt.layoutMetrics.plaqueLeft,
        focalPoint: { ...rt.focalPoint },
        hasRoot: Boolean(rt.rootEl && rt.rootEl.parentElement),
        hasStyle: Boolean(rt.adoptedSheet || (doc.getElementById && doc.getElementById(styleId))),
        hasPlaque: rt.homePlaque.hasPlaque(),
        hasPulseLine: stg.hasPulseLine,
        holeHidden: isBrowserHoleActive(),
        videoPaused: rt.videoPausedByRule,
        pausedByReducedMotion: Boolean(rt.state.enabled && !rt.destroyed && isRmActive(doc, win)), pausedByMotionOff: Boolean(rt.state.enabled && !rt.destroyed && isMotionOff(doc, win)), pausedBySystemReducedMotion: Boolean(rt.state.enabled && !rt.destroyed && isSystemRm(doc, win)), ignoreReducedMotion: isIgnoreReducedMotion(doc, win),
        hasObjectUrl: Boolean(rt.activeObjectUrl),
        activeObjectUrl: rt.activeObjectUrl,
        listenersBound: rt.listenersBound,
        peekActive: rt.peekActive,
        splitActive: rt.splitActive,
        ambilightActive: stg.ambilightActive,
        ambilightRunning: stg.ambilightRunning,
        ambilightMode: stg.ambilightMode || 'off',
        theaterAct: curator.theaterAct,
        directorMood: curator.directorMood,
        webglActive: curator.webglActive,
        depthSandwichActive: Boolean(curator.depthSandwichState && curator.depthSandwichState.active),
        depthSandwichTier: (curator.depthSandwichState && curator.depthSandwichState.tier) || 'none',
        apcaLc: (curator.apcaDiagnostics && curator.apcaDiagnostics.apcaLc) || 0,
        curtainActive: stg.curtainActive,
        focusSinkActive: stg.focusSinkActive,
        highlightRolloff: rt.highlightRolloff,
        proceduralRunning: Boolean(rt.procEngine && rt.procEngine.isRunning()),
      };
    }

    function disposeDnaCanvas() {
      if (rt.dnaCanvas) {
        try { rt.dnaCanvas.width = 0; rt.dnaCanvas.height = 0; } catch {}
        rt.dnaCanvas = rt.dnaCtx = null;
      }
    }

    return {
      detectHostThemeMeta, getThemeProfile, getActiveSlotKey, getEffectiveSlotKey, getActiveSlot,
      readAgentSignals, resolveActiveMediaSpec, getCurrentMediaKey, isMediaCustomized,
      applyStoredRecipeForMedia, applyDirectorAutoCurate, saveLocalRecipeCustomization,
      sampleSourceDna, buildCuratorSnapshot, broadcastCuratorSync, selectSwatch, resetCurator,
      reconcileRecipesOnConfig, getState, getEnvironmentTone, getDebugState, disposeDnaCanvas,
      getCachedDna, setCachedDna, clearDnaCache,
    };
  }

  const exported = {
    FORBIDDEN_RECIPE_KEYS, MAX_CLIENT_RECIPES, decodeBase64ToBytes, releaseVideoElement,
    parseHotkeySpec, sanitizeRecipeEntry, sanitizeMediaRecipesMap, getCachedDna, setCachedDna,
    clearDnaCache, createCuratorHelpers, isIgnoreReducedMotion,
  };

  G.__agPrismWpRuntimeCurator = exported;
  if (typeof window !== 'undefined') window.__agPrismWpRuntimeCurator = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
