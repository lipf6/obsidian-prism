// Obsidian Prism — Channel 7 L0 Lightweight Wallpaper Probe & Bridge Shell
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const ROOT_ID = 'ag-prism-wallpaper-root';
  const STYLE_ID = 'ag-prism-wallpaper-css';
  const HTML_ATTR = 'data-ag-prism-wallpaper';
  const HOLE_ATTR = 'data-ag-prism-wallpaper-hole';
  const LIVE_ATTR = 'data-ag-wp-live';
  const TINT_ATTR = 'data-ag-wp-tint';
  const FORBIDDEN = new Set(['__proto__', 'constructor', 'prototype']);
  const MAX_RECIPES = 64;
  const NO_TR = [['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'], ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', ''], ['data-agi18n-ignore', 'true']];
  const L0_GLOW = ['196,210,232,0.58', '176,192,220,0.48', '164,178,204,0.38', '148,162,188,0.28'].map((v, i) => ['--ag-wp-glow-' + i, `rgba(${v})`]);
  const L0_VARS = ['opacity', 'blur', 'filter', 'blur-pad', 'dim', 'fit'].map((k) => '--ag-prism-wp-' + k).concat(L0_GLOW.map((p) => p[0]));

  const L0_FALLBACK_CSS = [
    '@property --ag-prism-wp-opacity{syntax:"<number>";inherits:false;initial-value:0.28}',
    '@property --ag-prism-wp-blur{syntax:"<length>";inherits:false;initial-value:4px}',
    '@property --ag-prism-wp-filter{syntax:"*";inherits:false;initial-value:blur(4px)}',
    '@property --ag-prism-wp-blur-pad{syntax:"<length>";inherits:false;initial-value:0px}',
    '@property --ag-prism-wp-dim{syntax:"<number>";inherits:false;initial-value:0.45}',
    '@property --ag-prism-wp-fit{syntax:"cover | contain";inherits:false;initial-value:cover}',
    '#ag-prism-wallpaper-root{position:fixed;inset:0;z-index:-1;background:var(--body-background,var(--background,#0B0B0E));pointer-events:none;overflow:hidden;contain:strict;opacity:0;visibility:hidden;transition:opacity 180ms ease;}',
    'html[data-ag-prism-wallpaper="on"] #ag-prism-wallpaper-root{opacity:1;visibility:visible;}',
    '#ag-prism-wallpaper-root .ag-prism-wp-media{position:absolute;inset:calc(-1 * var(--ag-prism-wp-blur-pad,0px));width:calc(100% + 2 * var(--ag-prism-wp-blur-pad,0px));height:calc(100% + 2 * var(--ag-prism-wp-blur-pad,0px));object-fit:var(--ag-prism-wp-fit,cover);object-position:center;opacity:var(--ag-prism-wp-opacity,0.28);filter:var(--ag-prism-wp-filter,blur(4px));transform:translateZ(0);pointer-events:none;user-select:none;display:block;}',
    '#ag-prism-wallpaper-root .ag-prism-wp-dim{position:absolute;inset:0;pointer-events:none;background-color:rgba(8,10,14,var(--ag-prism-wp-dim,0.45));}',
    'html[data-ag-wp-live="light"] #ag-prism-wallpaper-root .ag-prism-wp-dim{background-color:rgba(246,249,255,var(--ag-wp-veil-alpha,0.34));}',
    'html[data-ag-prism-wallpaper="on"]:not([data-ag-prism-wallpaper-hole="1"])>body:not([data-has-browser-hole="true"]):not([data-has-drawer-browser-hole="true"]){background:transparent!important;background-color:transparent!important;}',
    'html[data-ag-prism-wallpaper="on"]:not([data-ag-prism-wallpaper-hole="1"]) :is(.agy-shell,.agy-inset-shell,.agy-sheet,[data-ag-cs-home-sheet="1"],[data-main-content-body]):not([data-has-browser-hole="true"]):not([data-has-drawer-browser-hole="true"]){background:transparent!important;background-color:transparent!important;}',
    'html[data-ag-prism-wallpaper="on"]:not([data-ag-prism-wallpaper-hole="1"]) [data-testid="plugin-theme-home-wallpaper"],html[data-ag-prism-wallpaper="on"]:not([data-ag-prism-wallpaper-hole="1"]) .ag-cs-ripple-host{display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important;}',
    'body[data-has-browser-hole="true"] #ag-prism-wallpaper-root,body[data-has-drawer-browser-hole="true"] #ag-prism-wallpaper-root,html[data-ag-prism-wallpaper-hole="1"] #ag-prism-wallpaper-root{display:none!important;visibility:hidden!important;opacity:0!important;}',
  ].join('');

  const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
  const isFn = (v) => typeof v === 'function';
  const readHostCfg = (w, k) => w?.__agPrism?.getState?.()?.cfg?.[k] ?? w?.__agPrismDock?.getState?.()?.config?.[k];
  const isIgnoreReducedMotion = (d, w) => Boolean(d?.documentElement?.getAttribute?.('data-ag-cs-ignore-rm') === '1' || readHostCfg(w, 'ignoreReducedMotion') === true);
  const isMotionOff = (d, w) => {
    const a = d?.documentElement?.getAttribute?.('data-ag-cs-motion');
    return a === 'off' ? true : (a ? false : readHostCfg(w, 'motionLevel') === 'off');
  };
  const isSystemReducedMotion = (d, w) => {
    if (isIgnoreReducedMotion(d, w)) return false;
    const g = w?.__agPrismReducedMotionGuard || G.__agPrismReducedMotionGuard, fn = w?.__agPrismReducedMotion || G.__agPrismReducedMotion;
    if (g && fn === g.isReducedMotion && isFn(g.querySystemReducedMotion)) { try { return Boolean(g.querySystemReducedMotion(w)); } catch {} }
    if (isFn(fn) && (!g || fn !== g.isReducedMotion)) { try { return Boolean(fn(d, w)); } catch {} }
    try { return Boolean(w?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches); } catch {}
    return false;
  };
  const isRmActive = (d, w) => isMotionOff(d, w) || d?.documentElement?.getAttribute?.('data-ag-cs-battery-saving') === '1' || isSystemReducedMotion(d, w);
  const detectL0Theme = (d) => {
    const h = d?.documentElement, b = d?.body, dt = String(h?.getAttribute?.('data-ag-cs-theme') || h?.getAttribute?.('data-theme') || b?.getAttribute?.('data-theme') || '').trim().toLowerCase();
    if (dt === 'light' || dt === 'dark') return dt;
    for (const n of [h, b]) { const c = n?.classList; if (c && (c.contains('theme-light') || c.contains('light-theme') || c.contains('light'))) return 'light'; }
    return 'dark';
  };
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const str = (v, fb = '') => (typeof v === 'string' ? v : fb);
  const bool = (v, fb) => (v === undefined ? fb : Boolean(v));
  const oneOf = (v, arr, fb) => (arr.includes(v) ? v : fb);
  const clamp = (val, min, max, fb) => { const n = Number(val); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb; };
  const normConv = (v, fb) => (v === null || v === '' ? null : v === undefined ? fb : clamp(v, 0, 1, fb));
  const objOr = (a, b, fb) => (isObj(a) ? { ...a } : (b || fb));

  const B_IDS = ['obsidian-caustics', 'daylight-blinds', 'liquid-mica', 'obsidian-facets', 'monolith-meridian'];
  const M_IDS = ['auto', 'editorial', 'focus', 'immersive'];
  const STAGES = ['melt', 'island', 'aperture'];
  const FOCALS = ['auto', 'left', 'center', 'right'];
  const ADV_BOOLS = ['mascotResonance', 'brandResonance', 'ambilight', 'homePlaque', 'bottomAura'];
  const normDS = (v, fb) => (typeof v === 'boolean' ? (v ? 'auto' : 'off') : oneOf(v, ['auto', 'off'], fb));

  function markNoTr(el) {
    if (el?.setAttribute) { for (const [k, v] of NO_TR) el.setAttribute(k, v); el.setAttribute('data-ag-owned', '1'); }
    return el;
  }

  function releaseVideoElement(v) {
    if (!v) return;
    try { v.muted = true; v.volume = 0; } catch {}
    try { if (v.__agRvfcHandle && v.cancelVideoFrameCallback) v.cancelVideoFrameCallback(v.__agRvfcHandle); v.__agRvfcHandle = 0; } catch {}
    try { v.pause?.(); v.removeAttribute?.('src'); v.src = ''; v.load?.(); } catch {}
  }

  function computeMediaKey(slotOrSrc, slotOrLight) {
    const isLight = typeof slotOrLight === 'string' ? slotOrLight === 'light' : Boolean(slotOrLight);
    const obj = isObj(slotOrSrc) ? slotOrSrc : {}, src = isObj(obj.source) ? obj.source : obj, kind = str(src.kind, 'builtin');
    if (kind === 'steam' && str(src.steamId).trim()) return `steam:${src.steamId.trim()}`;
    if (kind === 'local') { const aid = str(src.assetId).trim(); return aid ? `local:${aid}` : `path:${str(src.path).trim().toLowerCase()}`; }
    return kind === 'none' ? 'none' : `builtin:${str(src.builtinId).trim() || (isLight ? 'daylight-blinds' : 'obsidian-caustics')}`;
  }

  function cleanRecipe(r) {
    if (!isObj(r)) return null;
    return { stage: oneOf(r.stage, STAGES, 'melt'), directorMood: oneOf(r.directorMood, M_IDS, 'auto'), depthSandwich: normDS(r.depthSandwich, 'auto'), exposure: clamp(r.exposure, 0.05, 0.95, 0.4), blurPx: clamp(r.blurPx, 0, 24, 0), focalMode: oneOf(r.focalMode, FOCALS, 'auto'), selectedSwatchIndex: Math.floor(clamp(r.selectedSwatchIndex, 0, 3, 0)), customized: Boolean(r.customized), updatedAt: Number.isFinite(Number(r.updatedAt)) ? Number(r.updatedAt) : 0 };
  }
  function cleanRecipes(raw, prev) {
    const out = {};
    for (const src of [prev, raw]) {
      if (!isObj(src)) continue;
      for (const k of Object.keys(src)) {
        if (!k || FORBIDDEN.has(k) || k.length > 320) continue;
        if (src[k] === null) { delete out[k]; continue; }
        const c = cleanRecipe(src[k]); if (c) out[k] = c;
      }
    }
    const keys = Object.keys(out);
    if (keys.length > MAX_RECIPES) { keys.sort((a, b) => (out[b].updatedAt || 0) - (out[a].updatedAt || 0)); for (let i = MAX_RECIPES; i < keys.length; i++) delete out[keys[i]]; }
    return out;
  }
  function defSlot(L) {
    return { source: { kind: 'builtin', builtinId: L ? 'daylight-blinds' : 'obsidian-caustics', path: '', steamId: '', assetId: '' }, fit: 'cover', stage: 'melt', directorMood: 'auto', preset: 'balanced', vibe: 'ambient', exposure: L ? 0.34 : 0.4, blurPx: 0, dimOverlay: 0.45, advanced: { wcagLock: true, zonalReadingMask: L ? 0.92 : 0.9, zonalSidebarTrans: L ? 0.62 : 0.64, oklchTintStrength: L ? 0.08 : 0.1, selectedSwatchIndex: 0, mascotResonance: true, focalMode: 'auto', depthSandwich: 'auto', surfaceCohesion: 0.75, filmGrain: true, brandResonance: true, ambilight: true, homePlaque: true, bottomAura: true } };
  }
  function normSlot(raw, isLight, fb) {
    const def = defSlot(isLight), src = isObj(raw) ? raw : {}, adv = isObj(src.advanced) ? src.advanced : {}, sSrc = isObj(src.source) ? src.source : {}, da = def.advanced;
    const a = { wcagLock: bool(adv.wcagLock, da.wcagLock), zonalReadingMask: clamp(adv.zonalReadingMask, 0.35, 0.96, da.zonalReadingMask), zonalSidebarTrans: clamp(adv.zonalSidebarTrans, 0.15, 0.95, da.zonalSidebarTrans), oklchTintStrength: clamp(adv.oklchTintStrength, 0, 0.12, da.oklchTintStrength), selectedSwatchIndex: Math.floor(clamp(adv.selectedSwatchIndex, 0, 3, 0)), focalMode: oneOf(adv.focalMode, FOCALS, da.focalMode), depthSandwich: normDS(adv.depthSandwich, da.depthSandwich), surfaceCohesion: clamp(adv.surfaceCohesion, 0, 1, da.surfaceCohesion), filmGrain: bool(adv.filmGrain, da.filmGrain) };
    for (const k of ADV_BOOLS) a[k] = bool(adv[k], true);
    return { source: { kind: oneOf(sSrc.kind, ['local', 'steam', 'builtin', 'none'], fb?.mediaPath ? 'local' : def.source.kind), builtinId: oneOf(sSrc.builtinId, B_IDS, def.source.builtinId), path: str(sSrc.path, fb?.mediaPath || ''), steamId: str(sSrc.steamId), assetId: str(sSrc.assetId) }, fit: src.fit === 'contain' ? 'contain' : 'cover', stage: oneOf(src.stage, STAGES, def.stage), directorMood: oneOf(src.directorMood, M_IDS, def.directorMood), preset: oneOf(src.preset, ['focus', 'balanced', 'airy', 'custom'], def.preset), vibe: oneOf(src.vibe, ['static', 'ambient', 'reactive'], def.vibe), exposure: clamp(src.exposure ?? fb?.opacity, 0.05, 0.95, def.exposure), blurPx: clamp(src.blurPx ?? fb?.blurPx, 0, 24, def.blurPx), dimOverlay: clamp(src.dimOverlay ?? fb?.dimOverlay, 0, 0.85, def.dimOverlay), mediaUrl: str(src.mediaUrl), mediaType: oneOf(src.mediaType, ['image', 'video', 'scene', 'live-scene'], ''), advanced: a };
  }
  const mergeSlot = (prev, next) => (isObj(next) ? { ...prev, ...next, source: isObj(next.source) ? next.source : prev?.source, advanced: isObj(next.advanced) ? { ...prev?.advanced, ...next.advanced } : prev?.advanced } : prev);
  function normalizeWallpaperConfig(raw, prev) {
    const p = prev || {}, n = isObj(raw) ? raw : {}, hasV2 = isObj(n.slots), isV2 = Number(n.schemaVersion) >= 2 || hasV2;
    const mPath = str(n.mediaPath, str(p.mediaPath)), mType = oneOf(n.mediaType, ['image', 'video', 'scene', 'live-scene', ''], p.mediaType || ''), mUrl = str(n.mediaUrl, str(p.mediaUrl));
    const liveScene = hasOwn(n, 'liveScene') ? (isObj(n.liveScene) ? { ...n.liveScene } : null) : (isObj(p.liveScene) && mType === 'live-scene' ? { ...p.liveScene } : null);
    const leg = { mediaPath: mPath, opacity: n.opacity ?? p.opacity, blurPx: n.blurPx ?? p.blurPx, dimOverlay: n.dimOverlay ?? p.dimOverlay };
    const dark = normSlot(hasV2 ? mergeSlot(p.slots?.dark, n.slots.dark) : p.slots?.dark, false, isV2 ? null : leg), light = normSlot(hasV2 ? mergeSlot(p.slots?.light, n.slots.light) : p.slots?.light, true, null);
    const hasRec = isObj(n.mediaRecipes), hasDel = hasRec && Object.values(n.mediaRecipes).some((v) => v === null);
    const mediaRecipes = hasRec ? cleanRecipes(n.mediaRecipes, hasDel ? p.mediaRecipes : null) : cleanRecipes(p.mediaRecipes, null);
    if (typeof n.resetRecipeKey === 'string' && n.resetRecipeKey && !FORBIDDEN.has(n.resetRecipeKey)) delete mediaRecipes[n.resetRecipeKey];
    const rawP = isObj(n.mediaPresets) ? n.mediaPresets : p.mediaPresets, mediaPresets = {};
    if (isObj(rawP)) for (const k of Object.keys(rawP)) if (k && !FORBIDDEN.has(k) && isObj(rawP[k])) mediaPresets[k] = { ...rawP[k] };
    return {
      version: 1, schemaVersion: isV2 ? 2 : (p.schemaVersion || 1), enabled: bool(n.enabled, Boolean(p.enabled)),
      preWallpaperTheme: oneOf(n.preWallpaperTheme, ['auto', 'dark', 'light', ''], p.preWallpaperTheme || ''), syncLightDarkSlot: bool(n.syncLightDarkSlot, bool(p.syncLightDarkSlot, false)),
      adaptiveTint: bool(n.adaptiveTint, bool(p.adaptiveTint, true)), pauseOnBlur: bool(n.pauseOnBlur, bool(p.pauseOnBlur, true)),
      peekHotkey: str(n.peekHotkey).trim() || p.peekHotkey || 'Alt+Shift+P', slots: { dark, light },
      slotMediaUrls: objOr(n.slotMediaUrls, p.slotMediaUrls, {}), slotMediaMeta: objOr(n.slotMediaMeta, p.slotMediaMeta, {}), slotMediaTypes: objOr(n.slotMediaTypes, p.slotMediaTypes, {}),
      steam: objOr(n.steam, p.steam, { authorizedRoot: '', filter: 'all' }), library: objOr(n.library, p.library, { recent: [], favorites: [] }), mediaRecipes, mediaPresets,
      mediaPath: mPath, mediaType: mType, mediaUrl: mUrl, liveScene: liveScene || null,
      opacity: clamp(n.opacity, 0.05, 0.95, p.opacity ?? 0.28), blurPx: clamp(n.blurPx, 0, 24, p.blurPx ?? 0), dimOverlay: clamp(n.dimOverlay, 0, 0.85, p.dimOverlay ?? 0.45),
      convOverlay: normConv(n.convOverlay, p.convOverlay ?? null), fit: oneOf(n.fit, ['cover', 'contain'], p.fit || 'cover'),
      rev: Number.isFinite(Number(n.rev)) ? Number(n.rev) : (p.rev || 0), serverRunning: bool(n.serverRunning, Boolean(p.serverRunning)),
      studioBaseUrl: str(n.studioBaseUrl, str(p.studioBaseUrl)), masterAssets: objOr(n.masterAssets, p.masterAssets, {}), mediaError: str(n.mediaError), _hasV2: isV2,
    };
  }

  const MUT_ACT = new Set(['save-config', 'set-config', 'select-steam', 'select-recent', 'pick-media', 'clear-media', 'reset-media-preset', 'reset-optics-field', 'we-scene-switch-mode', 'we-scene-apply-baked']);

  function createWallpaperBridge(win, onMutate) {
    const pending = new Map();
    let seq = 1, mutApplied = 0, disposed = false;

    function resolve(id, resp) {
      const nid = Number(id), ent = pending.get(nid);
      if (!ent) return false;
      pending.delete(nid);
      if (ent.t) { try { clearTimeout(ent.t); } catch {} }
      const out = resp && typeof resp === 'object' ? resp : { ok: false, error: 'invalid-response' };
      if (isFn(onMutate) && out.ok && isObj(out.config) && MUT_ACT.has(ent.a) && nid > mutApplied) {
        mutApplied = nid;
        try { onMutate(out.config); } catch {}
      }
      ent.r(out);
      return true;
    }

    const isOnline = () => !disposed && isFn(win.__agPrismWallpaperCall);

    function call(action, payload = {}) {
      if (disposed) return Promise.resolve({ ok: false, offline: true, code: 'bridge-disposed', error: 'Wallpaper bridge disposed' });
      const fn = isFn(win.__agPrismWallpaperCall) ? win.__agPrismWallpaperCall : null;
      if (!fn) return Promise.resolve({ ok: false, offline: true, code: 'bridge-offline', error: 'Wallpaper daemon bridge offline' });
      const id = seq++, ms = action === 'pick-media' ? 125000 : (action === 'select-steam' || action === 'we-scene-switch-mode' || action === 'we-scene-render' ? 30000 : 10000);
      return new Promise((res) => {
        const t = setTimeout(() => { if (pending.delete(id)) res({ ok: false, timeout: true, code: 'rpc-timeout', error: 'Wallpaper request timed out' }); }, ms);
        pending.set(id, { r: res, t, a: action });
        try {
          const ret = fn(JSON.stringify({ id, action, payload: payload || {} }));
          if (ret && isFn(ret.then)) ret.then((v) => resolve(id, v), (e) => resolve(id, { ok: false, code: 'rpc-error', error: String(e?.message || e) }));
        } catch (e) { resolve(id, { ok: false, code: 'rpc-error', error: String(e?.message || e) }); }
      });
    }

    async function callFb(a1, a2, p) {
      const res = await call(a1, p);
      return res && !res.ok && !res.offline && (res.code === 'unknown-action' || res.code === 'invalid-action') ? call(a2, p) : res;
    }

    function dispose() {
      disposed = true;
      for (const [id, ent] of pending.entries()) { pending.delete(id); if (ent.t) { try { clearTimeout(ent.t); } catch {} } try { ent.r({ ok: false, offline: true, code: 'bridge-disposed' }); } catch {} }
    }

    const c1 = (a, p) => call(a, p || {});
    const bridge = {
      call, resolve, isOnline, dispose,
      getConfig: () => callFb('get-config', 'get-state', {}),
      getState: () => callFb('get-state', 'get-config', {}),
      saveConfig: (p) => callFb('save-config', 'set-config', p || {}),
      setConfig: (p) => callFb('set-config', 'save-config', p || {}),
      pickMedia: (o) => c1('pick-media', o), clearMedia: () => c1('clear-media'),
      resetMediaPreset: (o) => c1('reset-media-preset', o), getMediaBlob: (o) => c1('get-media-blob', o),
      requestRuntimeBundle: () => c1('request-runtime-bundle'), requestHudBundle: () => c1('request-hud-bundle'),
      requestSceneBundle: () => c1('request-scene-bundle'), dispatchUi: (p) => c1('dispatch-ui', p), status: () => c1('status'),
    };
    try { win.__agPrismWallpaperBridge = bridge; win.__agPrismWallpaperResolve = resolve; } catch {}
    return bridge;
  }

  let bundledRuntimeFactory = null;

  function createWallpaperClient(opts = {}) {
    const win = opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    if (!win || !doc) return null;

    const bridge = opts.bridge || createWallpaperBridge(win, (cfg) => { if (!destroyed) applyConfig(cfg); });
    const subs = new Set(), qCmds = [];
    let state = normalizeWallpaperConfig({ enabled: false });
    let destroyed = false, winBlurred = false, l1 = null, l1Factory = null, l1Hash = '', rtReq = false, pendHot = false, pendCfg = null, lastError = '', lastConfigMutSeq = -1, lastConfigMutEpoch = '', applyEpoch = 0;
    try { if (isFn(doc.hasFocus) && doc.hasFocus() === false) winBlurred = true; } catch {}

    let l0Root = null, l0Dim = null, l0Media = null, l0Tag = '', l0Src = '', l0Sheet = null, l0VisBound = false, l0BlurBound = false;

    const shouldPauseL0 = () => {
      if (destroyed || !state.enabled || isHole() || doc.hidden || isRmActive(doc, win)) return true;
      const html = doc.documentElement;
      if (html && isFn(html.getAttribute) && html.getAttribute('data-ag-pp-open') === '1' && /^(performance|eco)$/.test(String(html.dataset?.agCsPerfMode || html.getAttribute('data-ag-cs-perf-mode') || '').trim().toLowerCase())) return true;
      return Boolean(state.pauseOnBlur !== false && (winBlurred || html?.getAttribute?.('data-ag-cs-win-blur') === '1'));
    };
    const syncL0Video = () => { if (!destroyed && !l1 && l0Tag === 'VIDEO' && l0Media) { if (shouldPauseL0()) l0Media.pause?.(); else l0Media.play?.()?.catch?.(() => {}); } };
    const onL0Vis = () => syncL0Video(), onL0Blur = () => { winBlurred = true; syncL0Video(); }, onL0Focus = () => { winBlurred = false; syncL0Video(); };
    const setL0Blur = (on) => {
      if (l0BlurBound === on) return;
      l0BlurBound = on;
      const m = on ? 'addEventListener' : 'removeEventListener';
      try { win[m]?.('blur', onL0Blur); win[m]?.('focus', onL0Focus); } catch {}
    };
    function unbindL0Listeners() {
      if (l0VisBound) { l0VisBound = false; try { doc.removeEventListener?.('visibilitychange', onL0Vis); } catch {} }
      setL0Blur(false);
    }
    function syncL0Listeners() {
      if (destroyed || l1 || !l0Root || !state.enabled) { unbindL0Listeners(); return; }
      if (!l0VisBound) { l0VisBound = true; try { doc.addEventListener?.('visibilitychange', onL0Vis); } catch {} }
      setL0Blur(state.pauseOnBlur !== false);
    }

    const notify = () => { const snap = getState(); for (const fn of subs) { try { fn(snap); } catch {} } };
    const emitL0Vars = (on) => { try { const CE = win.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null), d = { detail: on ? { tint: '1', l0: true } : { tint: '0', persona: null, overlayBg: '', overlayFg: '', l0: true } }; win.dispatchEvent?.(CE ? new CE('ag-prism-wp-vars-updated', d) : { type: 'ag-prism-wp-vars-updated', ...d }); } catch {} };
    const isHole = () => Boolean(doc.body && (doc.body.getAttribute?.('data-has-browser-hole') === 'true' || doc.body.getAttribute?.('data-has-drawer-browser-hole') === 'true'));
    const getEffSlot = () => 'dark';
    const getFactory = () => win?.__agPrismWallpaperRuntimeFactory || G.__agPrismWallpaperRuntimeFactory || bundledRuntimeFactory;

    function detachL0Sheet() {
      if (!l0Sheet) return;
      const t = l0Sheet; l0Sheet = null;
      try { if (doc.adoptedStyleSheets && isFn(doc.adoptedStyleSheets[Symbol.iterator])) doc.adoptedStyleSheets = Array.from(doc.adoptedStyleSheets).filter((s) => s !== t); } catch {}
    }

    function ensureL0Style() {
      try {
        const SC = win.CSSStyleSheet || (typeof CSSStyleSheet === 'function' ? CSSStyleSheet : null);
        if (SC && isFn(SC.prototype?.replaceSync) && doc.adoptedStyleSheets && isFn(doc.adoptedStyleSheets[Symbol.iterator])) {
          if (!l0Sheet) {
            const s = new SC(); s.__agWpSheet = 1; s.replaceSync(L0_FALLBACK_CSS);
            const cur = Array.from(doc.adoptedStyleSheets);
            doc.adoptedStyleSheets = cur.includes(s) ? cur : cur.concat(s);
            l0Sheet = s;
          }
          try { doc.getElementById?.(STYLE_ID)?.remove?.(); } catch {}
          return;
        }
      } catch { detachL0Sheet(); }
      if (doc.head && !doc.getElementById?.(STYLE_ID)) {
        const st = markNoTr(doc.createElement('style')); st.id = STYLE_ID;
        st.textContent = L0_FALLBACK_CSS; doc.head.appendChild(st);
      }
    }

    function unmountL0(rmStyle) {
      unbindL0Listeners();
      if (l0Media) { if (l0Tag === 'VIDEO') releaseVideoElement(l0Media); try { l0Media.remove?.(); } catch {} }
      l0Media = null; l0Tag = ''; l0Src = ''; l0Dim = null;
      if (l0Root) { try { l0Root.remove?.(); } catch {} l0Root = null; }
      detachL0Sheet();
      if (rmStyle) {
        try { doc.getElementById?.(STYLE_ID)?.remove?.(); } catch {}
        const h = doc.documentElement;
        if (h) {
          for (const k of [HTML_ATTR, HOLE_ATTR, LIVE_ATTR, TINT_ATTR, 'data-ag-wp-bright-veil']) h.removeAttribute?.(k);
          for (const k of L0_VARS) h.style?.removeProperty?.(k);
        }
        doc.body?.style?.removeProperty?.('--ag-prism-wp-conv-scrim');
        emitL0Vars(false);
      }
    }
    const setP = (el, pairs) => { if (el?.style?.setProperty) for (const [k, v] of pairs) el.style.setProperty(k, v); };

    function renderL0() {
      if (destroyed || l1) return;
      if (!state.enabled) { unmountL0(true); notify(); return; }
      const eff = getEffSlot(), slot = state.slots[eff] || state.slots.dark, meta = state.slotMediaMeta?.[eff];
      const rawUrl = (state.slotMediaUrls && hasOwn(state.slotMediaUrls, eff)) ? (state.slotMediaUrls[eff] || '') : (slot.mediaUrl || (!state._hasV2 ? state.mediaUrl : '') || '');
      const mType = meta?.mediaType || state.slotMediaTypes?.[eff] || slot.mediaType || (!state._hasV2 ? state.mediaType : '') || '';
      const url = mType === 'live-scene' ? (meta?.previewUrl || rawUrl || '') : rawUrl;
      if (!url || (mType !== 'image' && mType !== 'video' && mType !== 'scene' && mType !== 'live-scene') || !doc.body) { unmountL0(true); notify(); return; }
      ensureL0Style();
      if (!l0Root || l0Root.parentElement !== doc.body) {
        doc.getElementById?.(ROOT_ID)?.remove?.();
        const el = markNoTr(doc.createElement('div')), dim = markNoTr(doc.createElement('div'));
        el.id = ROOT_ID; el.setAttribute('aria-hidden', 'true');
        dim.className = 'ag-prism-wp-dim'; el.appendChild(dim);
        if (doc.body.firstChild && isFn(doc.body.insertBefore)) doc.body.insertBefore(el, doc.body.firstChild);
        else doc.body.appendChild(el);
        l0Root = el; l0Dim = dim;
      }
      const html = doc.documentElement, hole = isHole();
      if (html) {
        html.setAttribute(HTML_ATTR, 'on');
        html.removeAttribute?.('data-ag-wp-bright-veil');
        setP(html, L0_GLOW);
        if (hole) { html.setAttribute(HOLE_ATTR, '1'); html.removeAttribute?.(LIVE_ATTR); html.removeAttribute?.(TINT_ATTR); }
        else { html.removeAttribute?.(HOLE_ATTR); html.setAttribute(LIVE_ATTR, detectL0Theme(doc)); html.setAttribute(TINT_ATTR, '1'); }
      }
      const wantTag = mType === 'video' ? 'VIDEO' : 'IMG';
      if (!l0Media || l0Tag !== wantTag || l0Src !== url) {
        if (l0Media) { if (l0Tag === 'VIDEO') releaseVideoElement(l0Media); try { l0Media.remove?.(); } catch {} }
        const m = markNoTr(doc.createElement(wantTag.toLowerCase()));
        m.className = 'ag-prism-wp-media'; m.setAttribute('aria-hidden', 'true'); m.setAttribute('crossorigin', 'anonymous');
        if (wantTag === 'VIDEO') {
          const lockMuted = () => { try { m.muted = true; m.defaultMuted = true; m.volume = 0; } catch {} };
          lockMuted();
          m.loop = m.playsInline = true;
          for (const a of ['muted', 'loop', 'playsinline']) m.setAttribute(a, '');
          m.setAttribute('preload', 'auto');
          m.addEventListener?.('volumechange', () => { if (!m.muted || m.volume !== 0) lockMuted(); });
        } else {
          m.setAttribute('alt', ''); m.setAttribute('decoding', 'async');
        }
        m.src = url;
        l0Root.insertBefore ? l0Root.insertBefore(m, l0Root.firstChild) : l0Root.appendChild(m);
        l0Media = m; l0Tag = wantTag; l0Src = url;
      }
      const blur = clamp(state._hasV2 ? slot.blurPx : state.blurPx, 0, 24, 0);
      const op = String(clamp(state._hasV2 ? slot.exposure : state.opacity, 0.05, 0.95, 0.28));
      const dimVal = String(clamp(state.dimOverlay, 0, 0.85, 0.45)), fitVal = state.fit === 'contain' ? 'contain' : 'cover';
      const wpPairs = [['--ag-prism-wp-opacity', op], ['--ag-prism-wp-blur', `${blur}px`], ['--ag-prism-wp-filter', blur > 0 ? `blur(${blur}px)` : 'none'], ['--ag-prism-wp-blur-pad', `${blur > 0 ? Math.min(48, Math.ceil(blur * 2)) : 0}px`], ['--ag-prism-wp-fit', fitVal]];
      setP(l0Root, [...wpPairs, ['--ag-prism-wp-dim', dimVal]]);
      setP(l0Media, wpPairs);
      setP(l0Dim, [['--ag-prism-wp-dim', dimVal]]);
      if (doc.body?.style) {
        if (typeof state.convOverlay === 'number') doc.body.style.setProperty?.('--ag-prism-wp-conv-scrim', `${Math.round(state.convOverlay * 100)}%`);
        else doc.body.style.removeProperty?.('--ag-prism-wp-conv-scrim');
      }
      l0Root.hidden = hole;
      syncL0Listeners();
      syncL0Video();
      emitL0Vars(!hole);
      notify();
    }

    function failL1(err, nL1) {
      try { (nL1 || l1)?.destroy?.(); } catch {}
      l1 = l1Factory = null; l1Hash = ''; pendHot = rtReq = false; pendCfg = null;
      lastError = String(err?.message || err || 'l1-err').slice(0, 120);
      try { win?.console?.warn?.('[prism-wp] L1->L0:', lastError); } catch {}
      if (state.enabled) renderL0(); else unmountL0(true);
    }

    function ensureL1() {
      if (destroyed) return null;
      const f = getFactory();
      if (isFn(f)) { attachRuntimeModules(f); if (l1) unbindL0Listeners(); return l1; }
      if (l1) { unbindL0Listeners(); return l1; }
      if (state.enabled && !rtReq && bridge.isOnline()) {
        rtReq = true;
        const onFb = () => { rtReq = false; if (!destroyed && !l1 && pendHot && state.enabled) { pendHot = false; pendCfg = null; renderL0(); } };
        void bridge.requestRuntimeBundle().then((res) => {
          if (destroyed) { rtReq = pendHot = false; pendCfg = null; return; }
          const f2 = getFactory();
          if (!l1 && isFn(f2)) { attachRuntimeModules(f2); return; }
          if (!l1 && (!res || !res.ok || res.status === 'deferred' || !bridge.isOnline() || pendHot)) onFb();
        }).catch?.(onFb);
      }
      return null;
    }

    function attachRuntimeModules(fOrMod) {
      if (destroyed) return false;
      const f = isFn(fOrMod) ? fOrMod : (isFn(fOrMod?.createWallpaperRuntime) ? fOrMod.createWallpaperRuntime : null) || getFactory();
      if (!isFn(f)) return false;
      const h = String(fOrMod?.__prismRuntimeHash || f.__prismRuntimeHash || '');
      if (l1 && f === l1Factory) {
        if (!h || h === l1Hash) return true;
        if (!l1Hash) { l1Hash = h; return true; }
      }
      const cfg = pendCfg || (l1 ? l1.getState?.() || state : state), prev = l1;
      let nL1 = null;
      try {
        if (prev) { try { prev.destroy?.(); } catch {} l1 = l1Factory = null; l1Hash = ''; }
        nL1 = f({ window: win, document: doc, bridge, normalizeWallpaperConfig, initialState: state, initialWinBlurred: winBlurred, onNotify: notify });
        if (!nL1 || !isFn(nL1.applyConfig)) throw 0;
        if (lastError) nL1.setLastError?.(lastError);
        if (state.enabled) nL1.applyConfig(cfg);
        l1 = nL1; l1Factory = f; l1Hash = h; pendHot = rtReq = false; pendCfg = null; unmountL0(false);
        while (qCmds.length) l1.handleCommand?.(qCmds.shift(), openHud);
        return true;
      } catch (err) {
        failL1(err, nL1);
        return false;
      }
    }

    function applyConfig(nextCfg) {
      if (destroyed || !nextCfg || typeof nextCfg !== 'object') return getState();
      const rawEpoch = typeof nextCfg.configMutEpoch === 'string' ? nextCfg.configMutEpoch.trim() : '';
      if (rawEpoch && rawEpoch !== lastConfigMutEpoch) { lastConfigMutSeq = -1; lastConfigMutEpoch = rawEpoch; }
      const rawSeq = nextCfg.configMutSeq;
      if (rawSeq !== undefined && rawSeq !== null && rawSeq !== '') {
        const seq = Number(rawSeq);
        if (Number.isFinite(seq)) { if (seq < lastConfigMutSeq) return getState(); lastConfigMutSeq = seq; }
      }
      if (bridge.isOnline() && lastError === 'bridge-offline') { lastError = ''; l1?.setLastError(''); }
      applyEpoch += 1;
      state = normalizeWallpaperConfig(nextCfg, state);
      if (!state.enabled && !l1) { pendHot = false; pendCfg = null; unmountL0(true); notify(); return getState(); }
      const rt = ensureL1();
      if (rt) { pendHot = false; pendCfg = null; try { return rt.applyConfig(nextCfg); } catch (err) { failL1(err); return getState(); } }
      if (state.enabled && !isFn(getFactory()) && bridge.isOnline()) { pendHot = true; pendCfg = nextCfg; notify(); return getState(); }
      pendHot = false; pendCfg = null;
      renderL0();
      return getState();
    }

    function previewVisualVars(patch = {}) {
      if (destroyed || !patch || typeof patch !== 'object') return;
      if (l1) return l1.previewVisualVars(patch);
      const sl = state.slots[getEffSlot()] || state.slots.dark;
      if (patch.opacity !== undefined) state.opacity = sl.exposure = clamp(patch.opacity, 0.05, 0.95, state.opacity);
      if (patch.exposure !== undefined) state.opacity = sl.exposure = clamp(patch.exposure, 0.05, 0.95, sl.exposure);
      if (patch.blurPx !== undefined) state.blurPx = sl.blurPx = clamp(patch.blurPx, 0, 24, state.blurPx);
      if (patch.dimOverlay !== undefined) state.dimOverlay = sl.dimOverlay = clamp(patch.dimOverlay, 0, 0.85, state.dimOverlay);
      if ('convOverlay' in patch) state.convOverlay = normConv(patch.convOverlay, state.convOverlay);
      if (patch.fit === 'cover' || patch.fit === 'contain') state.fit = sl.fit = patch.fit;
      if (state.enabled && !pendHot) renderL0();
    }

    async function refresh() {
      if (destroyed) return { ok: false, destroyed: true };
      const seqBefore = lastConfigMutSeq, epBefore = applyEpoch;
      const res = await bridge.getConfig();
      if (destroyed) return { ok: false, destroyed: true };
      if (res?.ok) {
        if (lastError === 'bridge-offline') { lastError = ''; l1?.setLastError(''); }
        if (res.config) {
          const rSeq = res.config.configMutSeq;
          const hasSeq = rSeq !== undefined && rSeq !== null && rSeq !== '' && Number.isFinite(Number(rSeq));
          if (!hasSeq && (lastConfigMutSeq !== seqBefore || applyEpoch !== epBefore)) return res;
          applyConfig(res.config);
        } else notify();
      } else if (res?.offline) {
        lastError = 'bridge-offline'; l1?.setLastError('bridge-offline'); notify();
      }
      return res;
    }

    function resetMutSeq() { lastConfigMutSeq = -1; lastConfigMutEpoch = ''; l1?.resetMutSeq?.(); }

    function sync(bootCfg) {
      if (destroyed) return;
      if (bootCfg && typeof bootCfg === 'object' && bootCfg.resetMutSeq) resetMutSeq();
      if (bootCfg && typeof bootCfg === 'object' && (hasOwn(bootCfg, 'mediaPath') || hasOwn(bootCfg, 'slots'))) applyConfig(bootCfg);
      else if (state.enabled) { if (l1) { l1.syncHoleAvoidance(); l1.syncVideoPlayback(); } else if (!pendHot) renderL0(); }
      if (bridge.isOnline()) void refresh();
    }

    async function openHud(force) {
      if (destroyed) return { ok: false };
      const mount = () => {
        let h = win?.__agPrismWallpaperHud || G.__agPrismWallpaperHud || null;
        const f = win?.__agPrismWallpaperHudFactory || G.__agPrismWallpaperHudFactory || null;
        if (!h && isFn(f)) { h = f({ window: win, document: doc, client: api }); try { win.__agPrismWallpaperHud = G.__agPrismWallpaperHud = h; } catch {} }
        return h;
      };
      let hud = mount();
      if (!hud && bridge.isOnline()) { await bridge.requestHudBundle(); hud = mount(); }
      if (!hud) return { ok: false, code: 'hud-unavailable' };
      if (force === true) hud.open?.(); else if (force === false) hud.close?.(); else hud.toggle?.();
      return { ok: true, open: Boolean(hud.isOpen?.()) };
    }

    function handleCommand(cmd) {
      if (destroyed || !cmd || typeof cmd !== 'object') return { ok: false };
      const c = String(cmd.command || cmd.action || '');
      if (c === 'toggle-hud' || c === 'open-hud' || c === 'close-hud') return void openHud(c === 'open-hud' ? true : c === 'close-hud' ? false : undefined), { ok: true };
      if (c === 'sync-config' && cmd.config) { applyConfig(cmd.config); return { ok: true }; }
      const rt = ensureL1();
      if (rt) return rt.handleCommand(cmd, openHud);
      qCmds.push(cmd);
      return { ok: true, queued: true };
    }

    function attachProceduralEngine(mod) {
      if (destroyed || !mod) return;
      try { win.__agPrismWallpaperProcedural = G.__agPrismWallpaperProcedural = mod; } catch {}
      l1?.attachProceduralEngine(mod);
    }

    function resetMediaPreset(mediaKey) {
      if (destroyed) return Promise.resolve({ ok: false, destroyed: true });
      const mk = typeof mediaKey === 'string' && mediaKey.trim() ? mediaKey.trim() : '';
      return bridge.resetMediaPreset({ slot: 'dark', ...(mk ? { mediaKey: mk } : {}) });
    }

    const getRmFlags = () => {
      const live = Boolean(state.enabled && !destroyed);
      return {
        pausedByReducedMotion: Boolean(live && isRmActive(doc, win)),
        pausedByMotionOff: Boolean(live && isMotionOff(doc, win)),
        pausedBySystemReducedMotion: Boolean(live && isSystemReducedMotion(doc, win)),
        ignoreReducedMotion: isIgnoreReducedMotion(doc, win),
      };
    };

    function getState() {
      if (l1) return l1.getState();
      const eff = getEffSlot(), slot = state.slots[eff] || state.slots.dark;
      return {
        ...state, activeSlotKey: eff, effectiveSlotKey: eff, adaptiveTint: state.adaptiveTint !== false,
        activeSlot: slot, mediaKey: computeMediaKey(slot, eff),
        stage: slot.stage || 'melt', scene: 'conv', narrow: false, focalPoint: { fx: 0.5, fy: 0.42 },
        renderMode: l0Media ? 'http' : 'idle', lastError, holeHidden: isHole(),
        videoPaused: Boolean(l0Media && l0Tag === 'VIDEO' && l0Media.paused), ...getRmFlags(),
        hasObjectUrl: false, bridgeOnline: bridge.isOnline(), peekActive: false, splitActive: false, splitPct: 50,
      };
    }

    function getDebugState() {
      if (l1) return l1.getDebugState();
      const eff = getEffSlot();
      return {
        destroyed, enabled: state.enabled, runtimeMounted: false, renderMode: l0Media ? 'http' : 'idle',
        lastError, mediaTag: l0Tag, mediaKey: computeMediaKey(state.slots[eff] || state.slots.dark, eff),
        hasRoot: Boolean(l0Root?.parentElement), hasStyle: Boolean(l0Sheet || doc.getElementById?.(STYLE_ID)),
        hasPlaque: false, hasPulseLine: false, holeHidden: isHole(),
        videoPaused: Boolean(l0Media && l0Tag === 'VIDEO' && l0Media.paused), ...getRmFlags(),
        hasObjectUrl: false, activeObjectUrl: '', listenersBound: Boolean(l0VisBound || l0BlurBound),
      };
    }

    const subscribe = (fn) => (isFn(fn) ? (subs.add(fn), () => subs.delete(fn)) : () => {});

    function destroy() {
      if (destroyed) return;
      destroyed = true; pendHot = rtReq = false; pendCfg = null; subs.clear(); qCmds.length = 0;
      try { (win.__agPrismWallpaperHud || G.__agPrismWallpaperHud)?.destroy?.(); } catch {}
      try { if (win && '__agPrismWallpaperHud' in win) win.__agPrismWallpaperHud = null; } catch {}
      try { if ('__agPrismWallpaperHud' in G) G.__agPrismWallpaperHud = null; } catch {}
      const hadL1 = Boolean(l1);
      if (l1) { l1.destroy(); l1 = l1Factory = null; l1Hash = ''; }
      unbindL0Listeners(); unmountL0(!hadL1); bridge.dispose();
    }

    const api = {
      sync, refresh, applyConfig, resetMutSeq, previewVisualVars, resetMediaPreset,
      syncHoleAvoidance: () => (l1 ? l1.syncHoleAvoidance() : isHole()),
      syncVideoPlayback: () => { if (l1) l1.syncVideoPlayback(); else if (state.enabled && !pendHot) { if (l0Root) syncL0Video(); else renderL0(); } },
      shouldPauseVideo: () => (l1 ? l1.shouldPauseVideo() : shouldPauseL0()),
      setPeek: (a) => (ensureL1() ? l1.setPeek(a) : false),
      setSplit: (a, p) => (ensureL1() ? l1.setSplit(a, p) : false),
      openHud, handleCommand, attachRuntimeModules, attachProceduralEngine,
      getEnvironmentTone: () => (l1 ? l1.getEnvironmentTone() : { active: Boolean(state.enabled) }),
      getState, getDebugState, subscribe, bridge, destroy,
    };
    return api;
  }

  let exported = {
    WALLPAPER_ROOT_ID: ROOT_ID, WALLPAPER_STYLE_ID: STYLE_ID, WALLPAPER_HTML_ATTR: HTML_ATTR, WALLPAPER_CSS: L0_FALLBACK_CSS,
    computeMediaKey, normalizeWallpaperConfig, createWallpaperBridge, createWallpaperClient, releaseVideoElement, isIgnoreReducedMotion, isMotionOff, isSystemReducedMotion,
  };

  if (typeof module === 'object' && module.exports && isFn(require)) {
    const cM = require('./optics-color.js'), dM = require('./optics-dna.js'), tM = require('./optics-tokens.js');
    const csM = require('./optics-css.js'), lM = require('./optics-layout.js'), lvM = require('./living-stage.js');
    const pM = require('./home-plaque.js'), prM = require('./wallpaper-procedural.js'), rtM = require('./wallpaper-runtime.js');
    bundledRuntimeFactory = rtM.createWallpaperRuntime;
    exported = {
      ...exported, ...cM, ...dM, ...tM, ...csM, ...lM, ...lvM, ...pM,
      WALLPAPER_PROCEDURAL: prM, computeMediaKey: dM.computeMediaKey, createWallpaperRuntime: rtM.createWallpaperRuntime,
    };
    module.exports = exported;
  }

  G.__agPrismWallpaperFactory = createWallpaperClient;
  if (typeof window !== 'undefined') window.__agPrismWallpaperFactory = createWallpaperClient;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
