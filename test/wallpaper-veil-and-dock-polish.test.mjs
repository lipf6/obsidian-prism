// v1.1.0 Wave 2 Regression Suite:
// - #321 Light-Mode Luminous Veil wallpaper optics & adaptive dark-artwork contrast
// - 1A Reduced-Motion pause banner + 1-click resume in dock-tab-wallpaper.js
// - 1B (#391) Missing FFmpeg / Wallpaper Engine guidance cards in dock-we-props.js & dock-wp-gallery.js
// - 1C Light-mode wallpaper badge & optics whisper
// - 2A AI Tab Ch11 4-pill TTL + Ch23 Prompt Enhancer RPC wiring
// - 2B (#373) Conditional Ad Astra External Theme Synergy (0 DOM when absent; host <-> preAstraPalette roundtrip)
// - Four Zeros monochrome Prism Dock CSS & single-row 5-dot accent / 4-col ambient layout

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createSettingsMiniDom, assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const DOCK_DIR = path.join(ROOT, 'vendor', 'prism-dock');
const WP_DIR = path.join(ROOT, 'vendor', 'wallpaper');

function loadDockScripts(files, extraGlobals = {}) {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const patchEl = (node) => {
    if (!node || node.__agV110Patched) return node;
    node.__agV110Patched = true;
    const origCL = node.classList;
    node.classList = {
      add: (...cs) => { for (const c of cs) if (c) origCL.add(String(c)); },
      remove: (...cs) => { for (const c of cs) if (c) origCL.remove(String(c)); },
      contains: (c) => origCL.contains(String(c)),
      toggle(c, force) {
        const on = force === undefined ? !origCL.contains(String(c)) : Boolean(force);
        if (on) origCL.add(String(c));
        else origCL.remove(String(c));
        return on;
      },
    };
    node.replaceChildren = (...next) => {
      while (node.children.length) node.removeChild(node.children[0]);
      for (const ch of next) node.appendChild(typeof ch === 'string' ? doc.createTextNode(ch) : ch);
    };
    node.insertBefore = (child, ref) => {
      if (!child) return child;
      child.parentElement = node;
      child.parentNode = node;
      const idx = ref ? node.children.indexOf(ref) : -1;
      if (idx >= 0) node.children.splice(idx, 0, child);
      else node.children.push(child);
      return child;
    };
    if (!('firstChild' in node)) {
      Object.defineProperty(node, 'firstChild', { configurable: true, get() { return node.children[0] || null; } });
    }
    if (!('lastChild' in node)) {
      Object.defineProperty(node, 'lastChild', { configurable: true, get() { return node.children[node.children.length - 1] || null; } });
    }
    return node;
  };
  doc.createElement = (tag) => patchEl(origCreate(tag));
  doc.createTextNode = (text) => ({
    nodeType: 3, tagName: '#TEXT', textContent: String(text ?? ''), children: [],
    parentElement: null, parentNode: null, classList: { contains: () => false },
    hasAttribute: () => false, getAttribute: () => null,
  });
  patchEl(doc.documentElement);
  patchEl(doc.head);
  patchEl(doc.body);

  const listeners = new Map();
  const sandbox = {
    document: doc,
    console,
    setTimeout,
    clearTimeout,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatchEvent(evt) {
      for (const fn of [...(listeners.get(evt?.type) || [])]) fn(evt);
      return true;
    },
    ...extraGlobals,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const vmCtx = vm.createContext(sandbox);
  for (const name of files) {
    const fp = path.join(DOCK_DIR, name);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), vmCtx, { filename: fp });
  }
  return { doc, sandbox };
}

function findAll(root, pred, out = []) {
  if (!root) return out;
  if (pred(root)) out.push(root);
  for (const ch of root.children || []) findAll(ch, pred, out);
  return out;
}

const I18N_FILES = [
  'dock-i18n-cjk.js', 'dock-i18n-latin.js',
  'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
  'dock-i18n-v3-cjk.js', 'dock-i18n-v3-latin.js',
];

const mkT = (sandbox, lang = 'en') => (k, fb) => {
  const dict = sandbox.__agPrismDockI18n?.[lang] || sandbox.__agPrismDockI18n?.en || {};
  return dict[k] ?? fb ?? k;
};

const byTestId = (root, id) => findAll(root, (n) => n.getAttribute?.('data-testid') === id)[0] || null;

test('1. #321 Light-Mode Luminous Veil: compact CSS delta, adaptive dark-artwork veil, light Mica & jewel-ink prism', () => {
  const opticsCss = require(path.join(WP_DIR, 'optics-css.js'));
  const opticsTokens = require(path.join(WP_DIR, 'optics-tokens.js'));
  const opticsVision = require(path.join(WP_DIR, 'optics-vision.js'));
  const micaSampler = require(path.join(WP_DIR, 'mica-sampler.js'));
  const applier = require(path.join(WP_DIR, 'optics-vars-applier.js'));

  const fullB = Buffer.byteLength(opticsCss.WALLPAPER_CSS, 'utf8');
  const darkB = Buffer.byteLength(opticsCss.WALLPAPER_CSS_DARK, 'utf8');
  const deltaB = fullB - darkB;
  assert.ok(fullB < 97280, `WALLPAPER_CSS (${fullB} B) must remain < 95 KiB`);
  assert.ok(deltaB > 0 && deltaB <= 2560, `Light CSS delta (${deltaB} B) must be >0 and <= 2.5 KB`);
  assert.equal(opticsCss.WALLPAPER_CSS_DARK.includes('data-ag-wp-live="light"'), false, 'Dark CSS must stay 100% dark-only');
  assert.equal(opticsCss.getWallpaperCssForMode('dark'), opticsCss.WALLPAPER_CSS_DARK);
  assert.equal(opticsCss.getWallpaperCssForMode('light'), opticsCss.WALLPAPER_CSS);
  assertCssHygiene(opticsCss.WALLPAPER_CSS, 'WALLPAPER_CSS');

  // Light rules must never emit black text-shadow
  const lightRules = opticsCss.WALLPAPER_CSS.split('\n').filter((r) => r.includes('data-ag-wp-live="light"')).join('\n');
  assert.equal(/text-shadow:[^;]*(?:0,0,0|#000)/i.test(lightRules), false, 'Light wallpaper CSS must use 0 black text-shadow');

  // Adaptive dark-artwork veil vs bright-artwork veil (exact signature: dna, mood, exp, isLight, wcag, surfaceMode)
  const brightClear = opticsTokens.computeZonalSmokedGlassAlphas({ meanLuma: 0.82, p85Luma: 0.90, p15Luma: 0.72 }, 'auto', 0.72, true, true, 'clear');
  const darkClear = opticsTokens.computeZonalSmokedGlassAlphas({ meanLuma: 0.12, p85Luma: 0.22, p15Luma: 0.05 }, 'auto', 0.72, true, true, 'clear');
  assert.ok(brightClear.lightVeilAlpha >= 0.16 && brightClear.lightVeilAlpha <= 0.30, `Bright artwork lightVeilAlpha=${brightClear.lightVeilAlpha}`);
  assert.ok(darkClear.lightVeilAlpha >= 0.48 && darkClear.lightVeilAlpha <= 0.68, `Dark artwork lightVeilAlpha=${darkClear.lightVeilAlpha}`);
  assert.ok(darkClear.readingAlpha >= 0.68, `Dark artwork readingAlpha=${darkClear.readingAlpha} must protect reading column`);
  // Real composite WCAG contrast ratio check: dark ink (#0F172A, Y=0.010) over dark art (#1A1E28, Y=0.013) through porcelain veil + reading layer (#F6F9FF, Y=0.949)
  const effA = 1 - (1 - darkClear.lightVeilAlpha) * (1 - darkClear.readingAlpha);
  const bgY = 0.013 * (1 - effA) + 0.949 * effA;
  const wcagRatio = (bgY + 0.05) / (0.010 + 0.05);
  assert.ok(wcagRatio >= 7.5, `Composite dark-art porcelain contrast (${wcagRatio.toFixed(2)}:1) must be >= 7.5:1`);
  assert.ok(darkClear.lightVeilAlpha > brightClear.lightVeilAlpha + 0.20, 'Dark artwork must lift light veil substantially over bright artwork');

  // Light Mica porcelain elevation L in [0.91, 0.965] (signature: softenMicaRgb(rgb, isTop, isLight))
  const micaLight = micaSampler.softenMicaRgb([32, 86, 180], false, true);
  const micaOk = opticsVision.srgbToOklch(micaLight);
  assert.ok(micaOk.L >= 0.905 && micaOk.L <= 0.97, `Light Mica L=${micaOk.L} must stay in translucent porcelain range`);
  assert.ok(micaOk.C <= 0.028, `Light Mica C=${micaOk.C} must stay softly desaturated`);

  // Jewel-ink light prism spectrum L in [0.50, 0.59]
  const spL = opticsVision.derivePrismSpectrumTokens([{ rgb: [64, 150, 238] }, { rgb: [232, 92, 148] }], [64, 150, 238], true, false);
  for (const k of ['sp0', 'sp1', 'sp2', 'sp3']) {
    const ok = opticsVision.srgbToOklch(spL[k].rgb);
    assert.ok(ok.L >= 0.50 && ok.L <= 0.60, `Light jewel-ink ${k} L=${ok.L} must stay legible on porcelain glass`);
  }

  // optics-vars-applier in light crystal theme emits --ag-wp-veil-rgb / --ag-wp-veil-alpha onto rootEl/dimEl, 0 html.style leak
  const { doc } = createSettingsMiniDom();
  doc.documentElement.setAttribute('data-ag-cs-theme', 'light');
  doc.documentElement.setAttribute('data-ag-cs-palette', 'crystal');
  const rootProps = new Map(), dimProps = new Map(), htmlProps = new Map();
  const mkStyle = (m) => ({ setProperty(k, v) { m.set(k, String(v)); }, removeProperty(k) { m.delete(k); }, getPropertyValue(k) { return m.get(k) || ''; } });
  doc.documentElement.style = mkStyle(htmlProps);
  const rootEl = Object.assign(doc.createElement('div'), { style: mkStyle(rootProps) });
  const dimEl = Object.assign(doc.createElement('div'), { style: mkStyle(dimProps) });
  const stageEl = Object.assign(doc.createElement('div'), { style: mkStyle(new Map()) });
  const mediaEl = Object.assign(doc.createElement('img'), { style: mkStyle(new Map()) });
  let styleTagCalls = 0, liveAttrSynced = 0, varsPairs = [];
  const colorMod = require(path.join(WP_DIR, 'optics-color.js'));
  const rt = {
    destroyed: false, appliedCssMode: 'dark', splitPct: 50, rootEl, dimEl, stageEl, mediaEl,
    state: { enabled: true, _hasV2: true, adaptiveTint: true },
    layoutMetrics: { scene: 'conv', narrow: false, seatLeft: 256, seatWidth: 1024, colLeft: 80, colRight: 880, colWidth: 800, apRight: false, apSide: false, splitX: 50, plaqueLeft: 280 },
    dnaData: { meanLuma: 0.22, p85Luma: 0.34, p15Luma: 0.08, pixelCount: 256, archetype: 'vivid', accentRgb: [58, 122, 224], swatches: [{ rgb: [58, 122, 224] }] },
    paletteData: null,
    curator: {
      getThemeProfile: () => colorMod.DEFAULT_THEME_PROFILES['crystal-light'],
      getActiveSlot: () => ({ exposure: 0.72, blurPx: 2, fit: 'cover', stage: 'melt', directorMood: 'auto', advanced: { surfaceMode: 'clear', wcagLock: true } }),
      getCurrentMediaKey: () => 'test-dark-art',
      isMediaCustomized: () => false,
      detectHostThemeMeta: () => ({ theme: 'light', palette: 'crystal' }),
    },
    homePlaque: { sync() {} },
    livingStage: { syncTheaterAct() {}, syncMicaLoop() {} },
    stageBridge: { syncVisualState() {} },
  };
  const sCache = new Map();
  const applyNow = applier.createCssVarsApplier({
    win: { innerWidth: 1440, innerHeight: 900 }, doc, rt,
    isPaused: () => false, sCacheRef: () => sCache,
    setSD: (el, pairs, pfx = '') => { for (const [k, v] of pairs) el?.style?.setProperty?.(pfx + k, v); },
    setAD: (el, a, v) => { if (v == null) el.removeAttribute(a); else el.setAttribute(a, String(v)); },
    clearHProps: () => {},
    syncVarsTag: (pairs) => { varsPairs = Array.isArray(pairs) ? pairs : []; },
    syncDockOpenAttr: () => {},
    syncWpLiveAttr: () => { liveAttrSynced++; doc.documentElement.setAttribute('data-ag-wp-live', 'light'); },
    syncBrandPriorityVars: () => {},
    resetStageTransform: () => {},
    emitVars: () => {},
    ensureStyleTag: () => { styleTagCalls++; rt.appliedCssMode = 'light'; },
    syncParallaxListener: () => {},
  });
  applyNow();
  assert.equal(styleTagCalls, 1, 'Switching to light profile must call ensureStyleTag() to inject light Luminous Veil CSS');
  assert.equal(liveAttrSynced, 1, 'applyCssVarsNow must sync data-ag-wp-live');
  assert.equal(doc.documentElement.getAttribute('data-ag-wp-live'), 'light');
  assert.ok(rootProps.get('--ag-wp-veil-rgb') || dimProps.get('--ag-wp-veil-rgb'), 'rootEl/dimEl must carry --ag-wp-veil-rgb in light mode');
  assert.ok(Number(rootProps.get('--ag-wp-veil-alpha') || dimProps.get('--ag-wp-veil-alpha')) >= 0.30, 'rootEl/dimEl must carry calibrated --ag-wp-veil-alpha');
  assert.ok(varsPairs.some(([k]) => k === 'prism-0' || k === 'titlebar-overlay-fg'), 'Vars stylesheet must emit light prism/titlebar tokens');
  assert.equal([...htmlProps.keys()].some((k) => k.startsWith('--ag-prism-wp-') || k.startsWith('--ag-wp-veil-')), false, 'Must never write --ag-prism-wp-* or --ag-wp-veil-* onto html.style');
  assert.ok(htmlProps.get('--ag-wp-glass-rgb'), 'Light glass rgb must be emitted onto root glass tokens');
});

test('2. 1A + 1C: Reduced-Motion pause banner + 1-click resume & light-mode badge/whisper in Wallpaper tabs', async () => {
  let rmPaused = true;
  const patches = [];
  const toasts = [];
  const { doc, sandbox } = loadDockScripts([
    ...I18N_FILES, 'dock-ui-kit.js', 'dock-tab-wallpaper-optics.js', 'dock-tab-wallpaper.js',
  ], {
    __agPrismWallpaper: {
      getState: () => ({ enabled: true, pausedByReducedMotion: rmPaused, ignoreReducedMotion: !rmPaused }),
    },
  });
  doc.documentElement.setAttribute('data-ag-cs-theme', 'light');
  const mod = sandbox.__agPrismDockModules.wallpaper;
  const ctx = {
    doc, win: sandbox, lang: 'en',
    state: {
      theme: 'light', activeSubtab: 'optics',
      config: { ignoreReducedMotion: false },
      wallpaper: { enabled: true, slots: { dark: { source: { kind: 'builtin', builtinId: 'aurora-mist' }, opacity: 0.72, blur: 2 } } },
    },
    t: mkT(sandbox, 'en'),
    toast: (msg, kind) => toasts.push({ msg, kind }),
    patchConfig: async (p) => { patches.push(p); if (p.ignoreReducedMotion) rmPaused = false; return { ok: true }; },
    callWallpaper: async () => ({ ok: true }),
    onTabCleanup: () => {},
    refresh: () => {},
  };
  const host = doc.createElement('div');
  mod.render(host, ctx);

  // 1C light mode badge & optics veil whisper visible when enabled + host light
  const lightBadge = byTestId(host, 'prism-wp-light-badge');
  assert.ok(lightBadge && !lightBadge.hidden, 'Light mode badge must be visible in light host with wallpaper on');
  const veilHint = byTestId(host, 'prism-wp-light-veil-hint');
  assert.ok(veilHint, 'Optics subtab must render wpLightVeilHint whisper in light mode');

  // 1A reduced-motion pause banner & 1-click resume
  const rmBanner = byTestId(host, 'prism-wp-rm-banner');
  assert.ok(rmBanner && !rmBanner.hidden, 'Reduced-Motion pause banner must mount when pausedByReducedMotion=true');
  const resumeBtn = byTestId(host, 'prism-wp-rm-resume');
  assert.ok(resumeBtn, 'Resume button must exist inside reduced-motion banner');
  resumeBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(patches.some((p) => p.ignoreReducedMotion === true), true, 'Clicking resume must patch ignoreReducedMotion: true');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-ignore-rm'), '1', 'Clicking resume must set data-ag-cs-ignore-rm="1"');
  assert.equal(rmBanner.hidden, true, 'Banner must hide immediately after resume');
  assert.equal(toasts.some((t) => t.kind === 'ok'), true, 'Resume must emit ok toast');
});

test('3. 1B (#391): Missing FFmpeg / WE guidance cards in dock-we-props.js & dock-wp-gallery.js (0 fake green toast)', async () => {
  const copied = [];
  const toasts = [];
  let ffmpegReady = false;
  const { doc, sandbox } = loadDockScripts([
    ...I18N_FILES, 'dock-ui-kit.js', 'dock-we-props-parser.js', 'dock-we-props.js',
    'dock-wp-gallery-filter.js', 'dock-wp-gallery.js',
  ], {
    navigator: { platform: 'Win32', clipboard: { writeText: async (s) => copied.push(s) } },
  });

  // 3A) dock-we-props.js missing FFmpeg -> guide card with winget command -> Copy -> Recheck -> Ready
  const weProps = sandbox.__agPrismDockWeProps;
  const weHost = doc.createElement('div');
  const weCtx = {
    doc, win: sandbox, lang: 'en',
    t: mkT(sandbox, 'en'),
    toast: (msg, kind) => toasts.push({ msg, kind }),
  };
  weProps.renderSceneTab(weHost, weCtx, {
    installed: true,
    steamItem: { id: '3001', title: 'Sakura Shrine', type: 'scene' },
    slotKey: 'dark',
    callWp: async (act) => {
      if (act === 'we-scene-env') return { ok: true, weFound: true, ffmpegFound: ffmpegReady, readyToRender: ffmpegReady, platform: 'win32' };
      if (act === 'we-scene-props') return { ok: true, properties: [], activeMode: 'baked', renderStatus: { state: 'idle' } };
      return { ok: true };
    },
  });
  await new Promise((r) => setTimeout(r, 25));
  const weGuide = byTestId(weHost, 'prism-we-env-guide');
  assert.ok(weGuide, 'dock-we-props must render prism-we-env-guide when ffmpegFound=false');
  const cmdEl = byTestId(weHost, 'prism-we-install-cmd');
  assert.ok(cmdEl && cmdEl.textContent.includes('winget install Gyan.FFmpeg'), 'Win32 install command must be winget install Gyan.FFmpeg');
  byTestId(weHost, 'prism-we-copy-cmd').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(copied[0], 'winget install Gyan.FFmpeg');
  ffmpegReady = true;
  byTestId(weHost, 'prism-we-recheck-env').click();
  await new Promise((r) => setTimeout(r, 25));
  const weGuideAfter = byTestId(weHost, 'prism-we-env-guide');
  assert.equal(Boolean(weGuideAfter && !weGuideAfter.hidden && weGuideAfter.children.length > 0), false, 'Guide card must hide and clear once recheck succeeds');
  const badge = byTestId(weHost, 'prism-we-env-badge');
  assert.ok(badge && badge.classList.contains('is-ok'), 'Env badge must switch to is-ok after recheck passes');

  // 3B) dock-wp-gallery.js select-steam returns ffmpeg_not_found -> 0 green ok toast, dismissible guide card with macOS brew command
  toasts.length = 0;
  const gal = sandbox.__agPrismDockWpGallery;
  const gHost = doc.createElement('div');
  const gCtx = {
    doc, win: sandbox, lang: 'en',
    state: {
      open: true, activeTab: 'wallpaper',
      config: {},
      wallpaper: {
        enabled: true,
        steam: { authorized: true, authorizedRoot: '/steam', scanned: true, items: [{ id: '9001', title: 'Neon Rain', type: 'scene' }] },
        slots: { dark: { source: { kind: 'builtin', builtinId: 'aurora-mist' } } },
      },
    },
    t: mkT(sandbox, 'en'),
    toast: (msg, kind) => toasts.push({ msg, kind }),
    callDock: async () => ({ ok: true, packs: [{ id: 'wallpaper-scene-engine', installed: true, status: 'ready' }] }),
    callWallpaper: async (act) => {
      if (act === 'select-steam') return { ok: false, code: 'ffmpeg_not_found', platform: 'darwin' };
      if (act === 'we-scene-env') return { ok: true, weFound: true, ffmpegFound: false, readyToRender: false, platform: 'darwin' };
      return { ok: true };
    },
    refresh: () => {},
  };
  const bridge = {
    GOLDEN_WORLDS: [{ id: 'aurora-mist', tKey: 'wpWorldAurora', fb: 'Aurora', grad: '' }],
    state: { subtab: 'gallery', localFilter: 'all', dlcOk: true, dlcChk: true, dlcStatus: 'ready', steamItems: [], steamCandidates: [] },
    tx: (c, k, fb) => c.t(k, fb),
    mk: (c, tag, props, kids) => sandbox.__agPrismDockUiKit.mk(c, tag, props, kids),
    clearNode: (n) => { while (n.children.length) n.removeChild(n.children[0]); },
    baseName: (p) => String(p || '').split(/[\\/]/).pop() || '',
    normPath: (p) => String(p || '').toLowerCase(),
    getWp: (c) => ({ wp: c.state.wallpaper, cfg: c.state.wallpaper }),
    resolveSlotKey: () => 'dark',
    getSlotCfg: (cfg) => cfg.slots.dark,
    buildThumbUrl: () => '',
    buildMasterUrl: () => '',
    syncResp: () => {},
    callWp: async (c, act, p) => c.callWallpaper(act, p),
    makeSeg: (c) => sandbox.__agPrismDockUiKit.mk(c, 'div', { class: 'seg-group' }, []),
    syncActiveSelection: () => {},
  };
  gal.renderGallery(gHost, gCtx, bridge);
  await new Promise((r) => setTimeout(r, 15));
  const steamCard = byTestId(gHost, 'prism-wp-steam-item-9001');
  assert.ok(steamCard, 'Steam scene card must render');
  steamCard.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(toasts.some((t) => t.kind === 'ok'), false, 'Missing dependency must NEVER fire a fake green ok toast');
  const depCard = byTestId(gHost, 'prism-wp-dep-error');
  assert.ok(depCard, 'Gallery must mount dismissible prism-wp-dep-error card on ffmpeg_not_found');
  assert.ok(byTestId(gHost, 'prism-wp-dep-install-cmd').textContent.includes('brew install ffmpeg'), 'macOS command must be brew install ffmpeg');
  const closeBtn = findAll(depCard, (n) => n.classList?.contains('dock-toast-close'))[0];
  assert.ok(closeBtn, 'Dep error card must have [x] dismiss button');
  closeBtn.click();
  assert.equal(Boolean(byTestId(gHost, 'prism-wp-dep-error')), false, 'Clicking [x] must dismiss dep error card');
});

test('4. 2A AI Tab: Ch11 4-pill TTL + Ch23 Prompt Enhancer prefs get/save roundtrip', async () => {
  const patches = [];
  const rpcCalls = [];
  const { doc, sandbox } = loadDockScripts([
    ...I18N_FILES, 'dock-bridges.js', 'dock-ui-kit.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
  ]);
  const aiMod = sandbox.__agPrismDockModules.ai;
  const ctx = {
    doc, win: sandbox, lang: 'en',
    state: {
      config: {
        thoughtTranslate: 'on',
        inputSuggester: 'on',
        suggesterCacheTtlMinutes: 15,
        promptEnhancer: 'on',
      },
    },
    t: mkT(sandbox, 'en'),
    toast: () => {},
    patchConfig: async (p) => { patches.push(p); Object.assign(ctx.state.config, p); return { ok: true }; },
    callDock: async (act, payload) => {
      rpcCalls.push({ act, payload });
      if (act === 'ai-profiles-list') return { ok: true, activeId: '', profiles: [] };
      if (act === 'thought-cache-stats') return { ok: true, count: 4, bytes: 2048 };
      if (act === 'suggester-cache-stats') return { ok: true, count: 2, bytes: 1024 };
      if (act === 'prompt-enhancer-prefs-get') return { ok: true, defaultPreset: 'architecture', includeRecentContext: false, recentContextCount: 3 };
      if (act === 'prompt-enhancer-prefs-save') return { ok: true, ...payload };
      return { ok: true };
    },
    onTabCleanup: () => {},
    refresh: () => {},
  };
  const host = doc.createElement('div');
  aiMod.render(host, ctx);
  await new Promise((r) => setTimeout(r, 30));

  // Ch11 4-pill TTL
  const ttl30 = byTestId(host, 'prism-ai-suggester-ttl-30');
  assert.ok(ttl30, 'Ch11 TTL must render 4-pill buttons including 30m');
  ttl30.click();
  await new Promise((r) => setTimeout(r, 15));
  const ttlSave = rpcCalls.find((c) => c.act === 'suggester-prefs-save');
  assert.ok(ttlSave && ttlSave.payload.ttlMinutes === 30, 'Clicking 30m pill must call suggester-prefs-save with ttlMinutes: 30');

  // Ch23 Prompt Enhancer prefs hydrated & saved
  const pePreset = byTestId(host, 'prism-ai-pe-preset');
  const peRecent = byTestId(host, 'prism-ai-pe-recent-ctx');
  assert.ok(pePreset && peRecent, 'Ch23 Prompt Enhancer preset & recent context controls must mount');
  assert.equal(rpcCalls.some((c) => c.act === 'prompt-enhancer-prefs-get'), true, 'AI tab must fetch prompt-enhancer-prefs-get');
  const debugBtn = findAll(pePreset, (n) => n.getAttribute?.('data-value') === 'debug')[0];
  assert.ok(debugBtn, 'Ch23 preset group must contain debug option');
  debugBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  const saveCall1 = rpcCalls.find((c) => c.act === 'prompt-enhancer-prefs-save');
  assert.ok(saveCall1 && saveCall1.payload.defaultPreset === 'debug', 'Selecting debug preset must call prompt-enhancer-prefs-save');
  peRecent.click();
  await new Promise((r) => setTimeout(r, 15));
  const saveCall2 = [...rpcCalls].reverse().find((c) => c.act === 'prompt-enhancer-prefs-save');
  assert.ok(saveCall2 && saveCall2.payload.includeRecentContext === true && saveCall2.payload.recentContextCount === 3, 'Toggling recent context must save includeRecentContext: true, recentContextCount: 3');
});

test('5. 2B (#373): Conditional Ad Astra Synergy (0 DOM & 0 search when absent; host <-> preAstraPalette roundtrip + live observer)', async () => {
  const patches = [];
  const cleanups = [];
  let observerCb = null;
  let disconnected = false;
  class FakeMutationObserver {
    constructor(cb) { observerCb = cb; }
    observe() {}
    disconnect() { disconnected = true; }
  }
  const { resolveCoverAssetPayload } = await import('../src/daemon/theme-asset-rpc.mjs');
  const { doc, sandbox } = loadDockScripts([
    ...I18N_FILES, 'dock-bridges.js', 'dock-ui-kit.js', 'dock-theme-readme.js', 'dock-theme-covers.js', 'dock-theme-gallery.js', 'dock-tab-appearance.js', 'dock-tab-themes.js',
  ], { MutationObserver: FakeMutationObserver });
  const themesMod = sandbox.__agPrismDockModules.themes;
  let refreshCount = 0;
  const ctx = {
    doc, win: sandbox, lang: 'en',
    state: {
      activeSubtab: '',
      config: { palette: 'obsidian', preAstraPalette: '', accentTone: 'auto', ambientIntensity: 'normal', uiFontSize: 'normal', themeOverride: 'auto' },
      wallpaper: { enabled: false },
    },
    t: mkT(sandbox, 'en'),
    toast: () => {},
    patchConfig: async (p) => { patches.push(p); Object.assign(ctx.state.config, p); return { ok: true }; },
    onTabCleanup: (fn) => cleanups.push(fn),
    refresh: () => { refreshCount++; },
  };

  // Case 1: Ad Astra absent -> 0 DOM, 0 search items; Borealis displays Beta (never v1.1.0 / v0.1.0-beta.1)
  const hostOff = doc.createElement('div');
  themesMod.render(hostOff, ctx);
  assert.equal(Boolean(byTestId(hostOff, 'pd-theme-card-astra')), false, 'Must render 0 Ad Astra poster card when data-astra-engine is absent');
  assert.equal(Boolean(byTestId(hostOff, 'prism-astra-synergy-card')), false, 'Must render 0 Ad Astra DOM when data-astra-engine is absent');
  const brCard = byTestId(hostOff, 'pd-theme-card-borealis');
  assert.ok(brCard, 'Borealis gallery card must render');
  const brVer = findAll(brCard, (n) => n.classList?.contains('pd-theme-ver'))[0];
  assert.equal(brVer?.textContent, 'Beta', 'Borealis gallery card must show Beta badge instead of numeric version');
  const searchOff = themesMod.getSearchItems(ctx);
  assert.equal(searchOff.some((s) => String(s.key || s.id).includes('astra')), false, 'Must emit 0 Ad Astra search items when absent');

  // Verify single-row 5-dot accent now lives inside Themes -> Classic detail view
  const classicHost = doc.createElement('div');
  ctx.state.activeSubtab = 'classic';
  themesMod.render(classicHost, ctx);
  const row5 = findAll(classicHost, (n) => n.classList?.contains('is-row-5'));
  const dots = findAll(classicHost, (n) => n.classList?.contains('accent-dot'));
  assert.equal(row5.length >= 1, true, 'accentTone must render .is-row-5 single-row container in themes -> classic');
  assert.equal(dots.length, 5, 'accentTone must render 5 compact micro-dot pills in themes -> classic');
  byTestId(classicHost, 'pd-theme-detail-back').click();
  ctx.state.activeSubtab = '';

  // Late attribute mutation triggers refresh & cleanup disconnects observer
  doc.documentElement.setAttribute('data-astra-engine', 'on');
  observerCb?.();
  assert.ok(refreshCount >= 1, 'Late data-astra-engine mutation must trigger refresh');
  for (const fn of cleanups) fn();
  assert.equal(disconnected, true, 'onTabCleanup must disconnect MutationObserver');

  // Case 2: Ad Astra present -> mounts 3rd studio poster card (0 download/uninstall), 1-click button toggles host <-> preAstraPalette, detail view holds switch + README + repo link
  const hostOn = doc.createElement('div');
  themesMod.render(hostOn, ctx);
  const astraPoster = byTestId(hostOn, 'pd-theme-card-astra');
  assert.ok(astraPoster, 'Ad Astra poster card must mount in Themes gallery when data-astra-engine is present');
  assert.equal(findAll(astraPoster, (n) => /^(download|uninstall)$/.test(n.getAttribute?.('data-theme-action') || '')).length, 0, 'Ad Astra card must expose no download/uninstall buttons');
  assert.equal(themesMod.getSearchItems(ctx).some((s) => String(s.key || s.id).includes('astra')), true, 'Themes search index must include Ad Astra when present');

  const quickBtn = byTestId(hostOn, 'pd-theme-astra-btn');
  assert.ok(quickBtn, 'Ad Astra card must render one-click synergy toggle button');
  quickBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(ctx.state.config.palette, 'host', 'Turning Ad Astra synergy ON must set palette: host');
  assert.equal(ctx.state.config.preAstraPalette, 'obsidian', 'Turning Ad Astra synergy ON must save preAstraPalette');

  // Open Ad Astra detail page and verify switch + README + GitHub repo link, then toggle OFF
  const detailHost = doc.createElement('div');
  ctx.state.activeSubtab = 'astra';
  themesMod.render(detailHost, ctx);
  assert.ok(byTestId(detailHost, 'prism-astra-synergy-card'), 'Ad Astra detail page must mount synergy card');
  assert.equal(byTestId(detailHost, 'pd-theme-repo-link-astra')?.getAttribute('href'), 'https://github.com/Apollyonin/astra-theme-antigravity');
  const sw = byTestId(detailHost, 'prism-astra-synergy-switch');
  assert.ok(sw, 'Ad Astra toggle switch must exist in detail page');
  sw.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(ctx.state.config.palette, 'obsidian', 'Turning Ad Astra synergy OFF must restore preAstraPalette');

  // Verify real built-in Astra WebP cover assets resolve cleanly
  const astraDark = resolveCoverAssetPayload({ themeId: 'astra', polarity: 'dark', rootDir: ROOT });
  const astraLight = resolveCoverAssetPayload({ themeId: 'astra', polarity: 'light', rootDir: ROOT });
  assert.equal(astraDark.ok && astraDark.source === 'builtin' && astraDark.bytes === 26038, true, 'astra-dark.webp must resolve via cover-asset RPC');
  assert.equal(astraLight.ok && astraLight.source === 'builtin' && astraLight.bytes === 22802, true, 'astra-light.webp must resolve via cover-asset RPC');

  // Case 3 (#942 + #989): Plugin-directory flag (dlcState.astraInstalled) without data-astra-engine shows Inactive badge, disabled button, and guided disabled switch in detail view
  byTestId(detailHost, 'pd-theme-detail-back').click();
  doc.documentElement.removeAttribute('data-astra-engine');
  const hostPluginOnly = doc.createElement('div');
  const pluginCfg = { ...ctx.state.config, themeId: 'classic', palette: 'obsidian', preAstraPalette: '' };
  const ctxPlugin = {
    ...ctx,
    state: { ...ctx.state, activeSubtab: '', config: pluginCfg, dlcState: { astraInstalled: true, installed: [], packs: [] } },
    patchConfig: async (p) => { Object.assign(pluginCfg, p); return { ok: true }; },
  };
  themesMod.render(hostPluginOnly, ctxPlugin);
  const inactiveCard = byTestId(hostPluginOnly, 'pd-theme-card-astra');
  assert.ok(inactiveCard, 'dlcState.astraInstalled must render Ad Astra poster card without data-astra-engine');
  assert.equal(inactiveCard.getAttribute('data-astra-live'), '0', 'Ad Astra card without data-astra-engine must mark data-astra-live=0');
  const inactiveBadge = byTestId(inactiveCard, 'prism-astra-badge');
  assert.ok(inactiveBadge && !inactiveBadge.classList?.contains('is-ok'), 'Inactive Ad Astra badge must not carry is-ok green pill');
  const inactiveBtn = byTestId(inactiveCard, 'pd-theme-astra-btn');
  assert.equal(inactiveBtn?.disabled, true, 'Inactive Ad Astra card button must be disabled');
  assert.equal(inactiveBtn?.getAttribute('aria-disabled'), 'true', 'Inactive Ad Astra card button must expose aria-disabled=true');
  inactiveBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(pluginCfg.palette, 'obsidian', 'Clicking disabled inactive Ad Astra button must NOT mutate palette');
  assert.equal(themesMod.getSearchItems(ctxPlugin).some((s) => String(s.key || s.id).includes('astra')), true, 'dlcState.astraInstalled must expose Ad Astra search item');

  const inactiveDetailHost = doc.createElement('div');
  themesMod.render(inactiveDetailHost, { ...ctxPlugin, state: { ...ctxPlugin.state, activeSubtab: 'astra' } });
  const inactiveSw = byTestId(inactiveDetailHost, 'prism-astra-synergy-switch');
  assert.equal(inactiveSw?.disabled, true, 'Inactive Ad Astra detail switch must be disabled');
  assert.equal(inactiveSw?.getAttribute('aria-disabled'), 'true', 'Inactive Ad Astra detail switch must set aria-disabled=true');
  inactiveSw.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(pluginCfg.palette, 'obsidian', 'Clicking disabled inactive Ad Astra switch must NOT mutate palette');
  const inactiveDesc = findAll(byTestId(inactiveDetailHost, 'prism-astra-synergy-card'), (n) => n.classList?.contains('ctrl-desc'))[0];
  assert.match(inactiveDesc?.textContent || '', /Ad Astra Studio/, 'Inactive Ad Astra detail switch desc must guide user to open Ad Astra Studio');
  byTestId(inactiveDetailHost, 'pd-theme-detail-back').click();

  // Case 4 (#951): 3-way mutual exclusion when Ad Astra engine IS live (Borealis -> Ad Astra synergy -> Classic)
  doc.documentElement.setAttribute('data-astra-engine', 'on');
  const triCfg = { themeId: 'borealis', palette: 'obsidian', preAstraPalette: '' };
  const triHost = doc.createElement('div');
  const triCtx = {
    ...ctxPlugin,
    state: { activeSubtab: '', config: triCfg, dlcState: { astraInstalled: true, installed: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: true }], packs: [] }, wallpaper: { enabled: false } },
    patchConfig: async (p) => { Object.assign(triCfg, p); return { ok: true }; },
  };
  themesMod.render(triHost, triCtx);
  const liveBtn = byTestId(triHost, 'pd-theme-astra-btn');
  assert.equal(Boolean(liveBtn?.disabled), false, 'Live Ad Astra card button must be enabled');
  liveBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(triCfg.themeId, 'classic', 'Enabling Ad Astra synergy from Borealis must switch themeId to classic');
  assert.equal(triCfg.palette, 'host', 'Enabling Ad Astra synergy from Borealis must switch palette to host');
  assert.equal(triCfg.preAstraPalette, 'obsidian', 'Enabling Ad Astra synergy must save preAstraPalette');

  const triHost2 = doc.createElement('div');
  themesMod.render(triHost2, triCtx);
  const clsCard = byTestId(triHost2, 'pd-theme-card-classic');
  assert.equal(Boolean(byTestId(clsCard, 'pd-theme-active-classic')), false, 'Classic card must not show Active while Ad Astra synergy is ON');
  const clsEnable = findAll(clsCard, (n) => n.getAttribute?.('data-theme-action') === 'enable-classic')[0];
  assert.ok(clsEnable, 'Classic card must offer Enable button while Ad Astra synergy is ON');
  clsEnable.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(triCfg.themeId, 'classic', 'Clicking Classic Enable exits synergy into classic');
  assert.equal(triCfg.palette, 'obsidian', 'Clicking Classic Enable restores preAstraPalette');
  assert.equal(triCfg.preAstraPalette, '', 'Clicking Classic Enable clears preAstraPalette');
});

test('6. Four Zeros monochrome Prism Dock CSS hygiene & token bridge', () => {
  const files = ['dock-tokens.css', 'dock-layout.css', 'dock-components.css'];
  assertFileHygiene(files.map((name) => path.join(DOCK_DIR, name)));
  for (const name of files) {
    assertCssHygiene(fs.readFileSync(path.join(DOCK_DIR, name), 'utf8'), name);
  }
  const tokens = fs.readFileSync(path.join(DOCK_DIR, 'dock-tokens.css'), 'utf8');
  assert.ok(tokens.includes('--ag-prism-bg-canvas'), 'dock-tokens.css must bridge --ag-prism-* neutral charcoal tokens');
  assert.ok(tokens.includes('--prism-blade-glow: transparent'), 'Four Zeros: rail blade glow must be transparent');
  assert.ok(tokens.includes('--rail-active-bg: rgba(255, 255, 255, 0.06)'), 'Four Zeros: rail active pill must be calm 6% neutral grey');
  assert.ok(tokens.includes('--btn-primary-bg: rgba(255, 255, 255, 0.14)'), 'Dark primary CTA must use softened silver-mist glass (0 pure-white glare)');
  assert.equal(/oklch\([^)]*260\)/i.test(tokens), false, 'Four Zeros: legacy hue 260 blue-grey must be purged from dock-tokens.css');

  const comp = fs.readFileSync(path.join(DOCK_DIR, 'dock-components.css'), 'utf8');
  assert.ok(comp.includes('.dock-guide-card') && comp.includes('.dock-guide-cmd'), 'dock-components.css must define matte guide card styles');
  assert.ok(comp.includes('.seg-group.is-row-5') && comp.includes('.accent-dot'), 'dock-components.css must define single-row 5-dot accent styles');
  assert.ok(comp.includes('@container dock-main (max-width: 345px)'), 'dock-components.css must adapt non-CJK narrow Dock (380px / main 332px) segments while keeping default 420px Dock single-row');
  assert.ok(comp.includes(':is(.seg-group,.prism-seg,.dock-segment)[data-seg-count="3"]:not(.is-compact){display:grid;grid-auto-flow:row;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}') && comp.includes('@container dock-main (max-width: 310px)'), '3-item segments must stay single-row 3-column at default 420px Dock (main 372px) and wrap only <=310px');
  assert.ok(comp.includes('.dock-mod-card') && comp.includes('.dock-mod-dlc-tree'), 'dock-components.css must define flat matte module card & DLC tree');
});

test('7. Wave 3B-2: AI prompt-enhancer race/rollback + live sync, and dock-shell light wp + dock-i18n-pack dynamic hydration', async () => {
  // 7A) AI tab: late prompt-enhancer-prefs-get never overrides user click; failed save rolls back DOM & state; successful save nudges __agPrismPromptEnhancer.sync()
  let resolveSlowGet = null;
  let saveShouldFail = false;
  let peSyncCalls = 0;
  const { doc, sandbox } = loadDockScripts([
    ...I18N_FILES, 'dock-bridges.js', 'dock-ui-kit.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
  ], {
    __agPrismPromptEnhancer: { sync: () => { peSyncCalls++; } },
  });
  const aiMod = sandbox.__agPrismDockModules.ai;
  const ctx = {
    doc, win: sandbox, lang: 'en',
    state: { config: { thoughtTranslate: 'off', inputSuggester: 'off', promptEnhancer: 'on' } },
    t: mkT(sandbox, 'en'),
    toast: () => {},
    showHumanError: () => {},
    patchConfig: async () => ({ ok: true }),
    callDock: (act, payload) => {
      if (act === 'prompt-enhancer-prefs-get') return new Promise((res) => { resolveSlowGet = res; });
      if (act === 'prompt-enhancer-prefs-save') {
        if (saveShouldFail) return Promise.resolve({ ok: false, code: 'config_write_failed' });
        return Promise.resolve({ ok: true, ...payload });
      }
      return Promise.resolve({ ok: true });
    },
    onTabCleanup: () => {},
    refresh: () => {},
  };
  const host = doc.createElement('div');
  aiMod.render(host, ctx);
  await new Promise((r) => setTimeout(r, 15));
  const pePreset = byTestId(host, 'prism-ai-pe-preset');
  const debugBtn = findAll(pePreset, (n) => n.getAttribute?.('data-value') === 'debug')[0];
  const archBtn = findAll(pePreset, (n) => n.getAttribute?.('data-value') === 'architecture')[0];

  // User clicks debug BEFORE slow get resolves -> must trigger live sync & slow get must NOT overwrite debug with elaborate
  debugBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(peSyncCalls, 1, 'Successful prompt-enhancer-prefs-save must immediately call __agPrismPromptEnhancer.sync()');
  resolveSlowGet?.({ ok: true, defaultPreset: 'elaborate', includeRecentContext: false, recentContextCount: 3 });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(debugBtn.getAttribute('aria-pressed'), 'true', 'Stale prompt-enhancer-prefs-get must NEVER overwrite user selection');

  // Next click fails -> must rollback active preset to debug
  saveShouldFail = true;
  archBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(debugBtn.getAttribute('aria-pressed'), 'true', 'Failed prompt-enhancer-prefs-save must rollback to previous active preset');
  assert.equal(archBtn.getAttribute('aria-pressed'), 'false', 'Failed save must clear optimistic highlight on clicked pill');

  // 7B) dock-shell.js: isWpOn recognizes data-ag-wp-live="light" and hydrates missing locale via dock-i18n-pack
  const shellSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-shell.js'), 'utf8');
  assert.ok(shellSrc.includes("l==='dark'||l==='light'"), 'dock-shell.js isWpOn must recognize light wallpaper polarity');
  const i18nCalls = [];
  const shEnv = loadDockScripts(['dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-shell.js'], {
    __agPrismDockI18n: { packs: { en: { dockTitle: 'Prism Dock', tabAppearance: 'Appearance' } } },
    __agPrismDockCall: async (raw) => {
      const req = JSON.parse(raw);
      i18nCalls.push(req);
      if (req.action === 'dock-i18n-pack') return { ok: true, lang: 'de', dict: { dockTitle: 'Prism Dock DE', tabAppearance: 'Darstellung' } };
      return { ok: true };
    },
  });
  const dockInst = shEnv.sandbox.__agPrismDock.createDockShell({ window: shEnv.sandbox, document: shEnv.doc, config: { language: 'de' } });
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(i18nCalls.some((c) => c.action === 'dock-i18n-pack' && c.payload?.lang === 'de'), true, 'Missing sliced locale must auto-fetch via dock-i18n-pack RPC');
  assert.equal(shEnv.sandbox.__agPrismDockI18n.packs.de?.tabAppearance, 'Darstellung', 'Fetched dock-i18n-pack dictionary must be cached into __agPrismDockI18n.packs');
  dockInst.destroy();
});

test('8. Phase C: dock-specimen CSS var wiring, dock-swiss host polarity pass-through, fold retention, search auto-unfold & cD() cleanup', async () => {
  const cdp = require(path.join(ROOT, 'cdp.js'));

  // 8A) dock-swiss.css hygiene + dark/light [data-dark-tone="host"] --ag-prism-* pass-through
  const swissPath = path.join(DOCK_DIR, 'dock-swiss.css');
  assertFileHygiene([swissPath]);
  const swissCss = fs.readFileSync(swissPath, 'utf8');
  assertCssHygiene(swissCss, 'dock-swiss.css');
  const darkHostBlock = swissCss.match(/:host\(:not\(\[data-theme="light"\]\)\[data-dark-tone="host"\]\)[\s\S]*?\{([\s\S]*?)\}/);
  assert.ok(darkHostBlock, 'dock-swiss.css must bridge dark [data-dark-tone="host"]');
  const lightHostBlock = swissCss.match(/:host\(\[data-theme="light"\]\[data-dark-tone="host"\]\)\s*\{([\s\S]*?)\}/);
  assert.ok(lightHostBlock, 'dock-swiss.css must bridge light [data-dark-tone="host"]');
  for (const [label, block] of [['dark host', darkHostBlock[1]], ['light host', lightHostBlock[1]]]) {
    for (const v of [
      '--ink-primary: var(--ag-prism-text-primary',
      '--ink-secondary: var(--ag-prism-text-secondary',
      '--ink-muted: var(--ag-prism-text-muted',
      '--swiss-stage: var(--ag-prism-bg-card',
      '--swiss-notice: var(--ag-prism-bg-card',
      '--swiss-seam: var(--ag-prism-border-subtle',
      '--swiss-baseline: var(--ag-prism-border-default',
    ]) {
      assert.ok(block.includes(v), `dock-swiss.css ${label} must include ${v}`);
    }
  }

  // 8B) dock-specimen.js + dock-ui-kit.js set CSS custom properties via setProperty (both with uiKit and standalone fallback)
  const attachRealStyle = (el) => {
    if (!el || el.__agRealStyle) return el;
    el.__agRealStyle = true;
    const props = new Map();
    el.style = {
      cssText: '',
      setProperty(k, v) { props.set(String(k), String(v ?? '')); el.style[k] = String(v ?? ''); },
      removeProperty(k) { const prev = props.get(String(k)) || ''; props.delete(String(k)); delete el.style[k]; return prev; },
      getPropertyValue(k) { return props.get(String(k)) || ''; },
    };
    return el;
  };
  for (const scripts of [
    [...I18N_FILES, 'dock-bridges.js', 'dock-ui-kit.js', 'dock-specimen.js'],
    [...I18N_FILES, 'dock-specimen.js'],
  ]) {
    const { doc, sandbox } = loadDockScripts(scripts);
    const origC = doc.createElement.bind(doc);
    doc.createElement = (tg) => attachRealStyle(origC(tg));
    const sp = sandbox.__agPrismDockSpecimen;
    const hero = sp.renderAppearanceSpecimen(
      { doc, win: sandbox, t: mkT(sandbox, 'en') },
      { resolvedTheme: 'dark', palette: 'obsidian', glowStyle: 'neon', glowStrength: 'vivid', accentTone: 'cobalt', cornerStyle: 'soft', ambientIntensity: 85, visualAccents: true }
    );
    const specEl = findAll(hero, (n) => n.getAttribute?.('data-testid') === 'prism-appearance-specimen')[0];
    assert.ok(specEl, 'renderAppearanceSpecimen must render specimen element');
    assert.equal(specEl.style.getPropertyValue('--spec-radius'), '9px');
    assert.equal(specEl.style.getPropertyValue('--spec-accent'), '#4f8ef7');
    assert.equal(specEl.style.getPropertyValue('--spec-rim-opacity'), '1');
    assert.ok(specEl.style.getPropertyValue('--spec-bubble-bg').includes('#4f8ef7'));

    const tp = sp.renderTypeSpecimen({ doc, win: sandbox, t: mkT(sandbox, 'en') }, { uiFontSize: '16px', ligatures: true });
    assert.equal(tp.style.getPropertyValue('--swiss-type-sz'), '16px');
  }

  // 8C) Full Shadow DOM shell integration: fold retention across patchConfig + async WP hydration + search auto-unfold
  const { doc, sandbox } = loadDockScripts([]);
  const origCreate = doc.createElement.bind(doc);
  const patchShadowEl = (node) => {
    if (!node || node.__agPhaseCPatched) return node;
    node.__agPhaseCPatched = true;
    attachRealStyle(node);
    const listeners = new Map();
    Object.defineProperty(node, 'childNodes', { get: () => node.children, configurable: true });
    node.focus = () => {};
    node.select = () => {};
    node.scrollIntoView = () => {};
    node.addEventListener = (ev, fn) => { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); };
    node.removeEventListener = (ev, fn) => { const l = listeners.get(ev); const i = l ? l.indexOf(fn) : -1; if (i >= 0) l.splice(i, 1); };
    node.dispatchEvent = (ev) => {
      const e = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
      if (!e.target) e.target = node;
      if (!e.preventDefault) e.preventDefault = () => {};
      if (!e.stopPropagation) e.stopPropagation = () => {};
      for (const fn of [...(listeners.get(e.type) || [])]) fn(e);
      return true;
    };
    node.click = () => { if (!node.disabled) node.dispatchEvent({ type: 'click', target: node }); };
    const origQsa = node.querySelectorAll?.bind(node);
    if (origQsa) {
      node.querySelectorAll = (sel) => {
        const m = typeof sel === 'string' && sel.match(/^\[([a-zA-Z0-9_-]+)="([^"]*)"\]$/);
        if (m) {
          const out = [];
          const walk = (cur) => {
            for (const c of cur.children || []) {
              if (c.getAttribute?.(m[1]) === m[2]) out.push(c);
              walk(c);
            }
          };
          walk(node);
          return out;
        }
        return origQsa(sel);
      };
      node.querySelector = (sel) => node.querySelectorAll(sel)[0] || null;
    }
    node.attachShadow = ({ mode = 'open' } = {}) => {
      const sr = patchShadowEl(origCreate('shadow-root'));
      sr.nodeType = 11;
      sr.mode = mode;
      sr.host = node;
      node.shadowRoot = sr;
      return sr;
    };
    return node;
  };
  doc.createElement = (tg) => patchShadowEl(origCreate(tg));
  patchShadowEl(doc.documentElement);
  patchShadowEl(doc.head);
  patchShadowEl(doc.body);

  let resolveWpGetState = null;
  Object.assign(sandbox, {
    __agPrismSetting: () => Promise.resolve({ ok: true }),
    __agPrismDockCall: (raw) => {
      const req = JSON.parse(raw);
      sandbox.__agPrismDockResolve?.(req.id, { ok: true });
    },
    __agPrismWallpaperCall: (raw) => {
      const req = JSON.parse(raw);
      if (req.action === 'get-state') {
        resolveWpGetState = () => sandbox.__agPrismWallpaperResolve?.(req.id, {
          ok: true,
          config: { enabled: false, slots: { dark: { opacity: 0.42, blurPx: 4, directorMood: 'focus', stage: 'island' } } },
        });
        return;
      }
      sandbox.__agPrismWallpaperResolve?.(req.id, { ok: true, config: { enabled: false } });
    },
  });

  for (const name of [
    ...I18N_FILES,
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-specimen.js',
    'dock-theme-readme.js', 'dock-theme-covers.js', 'dock-theme-gallery.js',
    'dock-tab-appearance.js', 'dock-tab-themes.js', 'dock-tab-wallpaper-optics.js', 'dock-tab-wallpaper.js',
    'dock-host-trigger.js', 'dock-shell.js',
  ]) {
    const fp = path.join(DOCK_DIR, name);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), vm.createContext(sandbox), { filename: fp });
  }

  const dock = sandbox.__agPrismDock;
  dock.open({ tab: 'appearance', skipHydrate: true });
  const shadow = doc.querySelector('[data-testid="ag-prism-dock-host"]').shadowRoot;
  const appOptFold = shadow.querySelector('details[data-dock-fold="appearance-optics"]');
  const appTypeFold = shadow.querySelector('details[data-dock-fold="appearance-type"]');
  assert.ok(appOptFold && appTypeFold, 'Appearance must expose appearance-optics and appearance-type folds');
  appOptFold.open = true;
  appTypeFold.open = true;

  // Toggle visualAccents inside appearance-optics -> patchConfig redraws, both folds must remain open
  const vaSw = findAll(appOptFold, (n) => n.getAttribute?.('data-testid') === 'prism-dock-ctrl-visualAccents')[0];
  assert.ok(vaSw, 'visualAccents toggle must render inside appearance-optics');
  vaSw.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(shadow.querySelector('details[data-dock-fold="appearance-optics"]')?.open, true, 'appearance-optics fold must stay open after patchConfig rerender');
  assert.equal(shadow.querySelector('details[data-dock-fold="appearance-type"]')?.open, true, 'appearance-type fold must stay open after patchConfig rerender');

  // Verify darkAuraStyle neon pill lives in themes -> classic
  dock.switchTab('themes', 'classic');
  const neonBtn = findAll(shadow, (n) => n.getAttribute?.('data-testid') === 'prism-dock-darkAuraStyle-neon')[0];
  assert.ok(neonBtn, 'darkAuraStyle neon pill must render inside themes -> classic');
  dock.switchTab('appearance');

  // Switch to wallpaper/optics, open wp-optics-adv, resolve async get-state -> wp-optics-adv must stay open
  dock.switchTab('wallpaper', 'optics');
  const wpAdvFold = shadow.querySelector('details[data-dock-fold="wp-optics-adv"]');
  assert.ok(wpAdvFold, 'Wallpaper optics must expose wp-optics-adv fold');
  wpAdvFold.open = true;
  resolveWpGetState?.();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(shadow.querySelector('details[data-dock-fold="wp-optics-adv"]')?.open, true, 'wp-optics-adv fold must stay open after async wallpaper get-state hydration');

  // Search jump for folded fields auto-expands ancestor <details>
  const searchInput = shadow.querySelector('.dock-search-input');
  for (const [query, key, expectedFold] of [
    ['userBubbleStyle', 'userBubbleStyle', 'appearance-optics'],
    ['codeFont', 'codeFont', 'appearance-type'],
    ['wp.pauseOnBlur', 'wp.pauseOnBlur', 'wp-optics-adv'],
  ]) {
    searchInput.value = query;
    searchInput.dispatchEvent({ type: 'input', target: searchInput });
    await new Promise((r) => setTimeout(r, 65));
    const card = findAll(shadow, (n) => n.classList?.contains?.('dock-search-card') && n.getAttribute?.('data-search-key') === key)[0];
    assert.ok(card, `Search must find folded item ${key}`);
    card.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(shadow.querySelector(`details[data-dock-fold="${expectedFold}"]`)?.open, true, `Searching ${key} must auto-expand ancestor ${expectedFold}`);
  }
  dock.destroy();

  // 8D) builders-prism-dock.cjs cD() cleans up __agPrismDockSpecimen when prismDock === 'off'
  const offExpr = cdp.buildPrismDockExpression({ ...cdp.DEFAULT_CONFIG, language: 'en' }, { noDiskCache: true });
  const offDoc = createSettingsMiniDom().doc;
  offDoc.title = 'Antigravity';
  const offSb = {
    document: offDoc,
    location: { href: 'vscode-file://vscode-app/index.html', protocol: 'vscode-file:' },
    __agPrism: { getState: () => ({ cfg: { prismDock: 'off' } }) },
    __agPrismDockSpecimen: { version: '2.0.0' },
  };
  offSb.window = offSb;
  offSb.globalThis = offSb;
  const offRes = vm.runInNewContext(offExpr, offSb);
  assert.equal(offRes?.status, 'off');
  assert.equal(offSb.__agPrismDockSpecimen, undefined, 'cD() must clean __agPrismDockSpecimen when prismDock is off');
});

test('9. Prism Dock v3: zero blind-cycling kv-rows, weight synthesis, soft-bound cards, unified select & 4-tier data-motion engine', async () => {
  const swissCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-swiss.css'), 'utf8');
  assertFileHygiene([path.join(DOCK_DIR, 'dock-swiss.css'), path.join(DOCK_DIR, 'dock-specimen.js'), path.join(DOCK_DIR, 'dock-shell.js')]);
  assertCssHygiene(swissCss, 'dock-swiss.css');
  assert.equal(swissCss.includes('font-synthesis: none'), false, 'dock-swiss.css must unlock Windows CJK weight synthesis');
  assert.ok(swissCss.includes('font-synthesis: weight;'), 'dock-swiss.css must enable font-synthesis: weight');
  assert.equal(swissCss.includes('.swiss-kv-row'), false, 'dock-swiss.css must not hide options with blind-cycling .swiss-kv-row');
  for (const tok of [
    '.dock-profile-item',
    '.prism-select',
    '.swiss-flip-thumb',
    '.swiss-flip-line',
    '.swiss-rail-needle-fly',
    'transform:scaleY(-1)',
    '[data-motion="standard"]',
    '[data-motion="subtle"]',
    '[data-motion="off"]',
  ]) {
    assert.ok(swissCss.includes(tok), `dock-swiss.css must include ${tok}`);
  }

  let reducedMotion = false;
  const { doc, sandbox } = loadDockScripts([
    ...I18N_FILES,
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-specimen.js',
    'dock-theme-readme.js', 'dock-theme-covers.js', 'dock-theme-gallery.js',
    'dock-tab-appearance.js', 'dock-tab-themes.js', 'dock-tab-wallpaper-optics.js', 'dock-tab-wallpaper.js',
    'dock-tab-ai-profiles.js', 'dock-tab-ai.js', 'dock-host-trigger.js', 'dock-shell.js',
  ], {
    matchMedia: (q) => ({ matches: q.includes('prefers-reduced-motion') ? reducedMotion : false }),
  });

  const sp = sandbox.__agPrismDockSpecimen;
  assert.equal(typeof sp.renderValueRow, 'function', 'dock-specimen.js must keep renderValueRow export as pass-through');
  assert.equal(typeof sp.bindDockMotion, 'function', 'dock-specimen.js must expose bindDockMotion');
  const dummyRow = doc.createElement('div');
  assert.equal(sp.renderValueRow(dummyRow), dummyRow, 'renderValueRow must return row untouched');
  assert.equal(dummyRow.classList.contains('swiss-kv-row'), false, 'renderValueRow must not attach .swiss-kv-row');

  const dock = sandbox.__agPrismDock;
  dock.open({ tab: 'appearance', skipHydrate: true });
  const host = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const sr = host.shadowRoot || host;
  const dockEl = findAll(sr, (n) => n.classList?.contains?.('prism-dock'))[0];
  assert.equal(host.getAttribute('data-motion'), 'ultra', 'Default host data-motion must be ultra');
  assert.equal(dockEl.getAttribute('data-motion'), 'ultra', 'Default .prism-dock data-motion must be ultra');
  assert.equal(findAll(sr, (n) => n.classList?.contains?.('swiss-kv-row')).length, 0, 'Appearance must emit 0 .swiss-kv-row blind cyclers');
  dock.switchTab('themes', 'classic');
  assert.equal(findAll(sr, (n) => n.classList?.contains?.('swiss-kv-row')).length, 0, 'Themes classic detail must emit 0 .swiss-kv-row blind cyclers');
  const auraBtns = findAll(sr, (n) => /^prism-dock-darkAura-(?:subtle|balanced|vivid)$/.test(n.getAttribute?.('data-testid') || ''));
  assert.equal(auraBtns.length, 3, 'Themes classic detail darkAura must render all 3 visible direct-click buttons');

  dock.switchTab('wallpaper', 'optics');
  assert.equal(findAll(sr, (n) => n.classList?.contains?.('swiss-kv-row')).length, 0, 'Wallpaper optics must emit 0 .swiss-kv-row blind cyclers');

  dock.sync({ thoughtTranslate: 'ai', motionLevel: 'standard' });
  assert.equal(host.getAttribute('data-motion'), 'standard');
  assert.equal(dockEl.getAttribute('data-motion'), 'standard');
  dock.switchTab('ai');
  assert.equal(findAll(sr, (n) => n.classList?.contains?.('swiss-kv-row')).length, 0, 'AI tab must emit 0 .swiss-kv-row blind cyclers');

  dock.sync({ motionLevel: 'subtle' });
  assert.equal(host.getAttribute('data-motion'), 'subtle');
  dock.sync({ motionLevel: 'off' });
  assert.equal(host.getAttribute('data-motion'), 'off');

  // OS prefers-reduced-motion: reduce auto-downgrades ultra -> off unless ignoreReducedMotion=true
  reducedMotion = true;
  dock.sync({ motionLevel: 'ultra', ignoreReducedMotion: false });
  assert.equal(host.getAttribute('data-motion'), 'off', 'OS reduced-motion must downgrade ultra to off');
  assert.equal(dockEl.getAttribute('data-motion'), 'off', 'OS reduced-motion must downgrade .prism-dock to off');
  dock.sync({ motionLevel: 'ultra', ignoreReducedMotion: true });
  assert.equal(host.getAttribute('data-motion'), 'ultra', 'ignoreReducedMotion=true must restore ultra motion tier');
  dock.destroy();
});

test('10. Cross-redraw segmented FLIP survives pCf full-tree replacement across ultra/standard/subtle/off & optsSig fallback', async () => {
  let reducedMotion = false;
  const animLog = [];
  const { doc, sandbox } = loadDockScripts([], {
    matchMedia: (q) => ({ matches: q.includes('prefers-reduced-motion') ? reducedMotion : false }),
  });
  const origCreate = doc.createElement.bind(doc);
  const patchFlipEl = (node) => {
    if (!node || node.__agFlipPatched) return node;
    node.__agFlipPatched = true;
    const capMap = new Map();
    const bubMap = new Map();
    Object.defineProperty(node, 'childNodes', { get: () => node.children, configurable: true });
    Object.defineProperty(node, 'ownerDocument', { get: () => doc, configurable: true });
    Object.defineProperty(node, 'isConnected', {
      get() {
        let p = node;
        while (p) {
          if (p === doc || p === doc.body || p === doc.documentElement) return true;
          p = p.parentNode || p.parentElement || p.host;
        }
        return false;
      },
      configurable: true,
    });
    node.clientLeft = 1;
    node.clientTop = 1;
    node.focus = () => {};
    node.select = () => {};
    node.scrollIntoView = () => {};
    node.remove = () => { node.parentNode?.removeChild?.(node); };
    node.addEventListener = (ev, fn, cap) => {
      const m = cap === true || cap?.capture ? capMap : bubMap;
      if (!m.has(ev)) m.set(ev, []);
      m.get(ev).push(fn);
    };
    node.removeEventListener = (ev, fn, cap) => {
      const m = cap === true || cap?.capture ? capMap : bubMap;
      const l = m.get(ev);
      const i = l ? l.indexOf(fn) : -1;
      if (i >= 0) l.splice(i, 1);
    };
    const buildPath = () => {
      const p = [];
      let cur = node;
      while (cur) { p.push(cur); cur = cur.parentNode || cur.parentElement; }
      return p;
    };
    node.dispatchEvent = (ev) => {
      const e = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
      if (!e.target) e.target = node;
      let stopped = false;
      e.preventDefault = () => {};
      e.stopPropagation = () => { stopped = true; };
      e.stopImmediatePropagation = () => { stopped = true; };
      const pathNodes = buildPath();
      e.composedPath = () => pathNodes;
      for (let i = pathNodes.length - 1; i >= 1; i--) {
        for (const fn of [...(pathNodes[i].__agCapMap?.get(e.type) || [])]) fn(e);
        if (stopped) return true;
      }
      for (const fn of [...(capMap.get(e.type) || []), ...(bubMap.get(e.type) || [])]) fn(e);
      if (stopped) return true;
      for (let i = 1; i < pathNodes.length; i++) {
        for (const fn of [...(pathNodes[i].__agBubMap?.get(e.type) || [])]) fn(e);
        if (stopped) return true;
      }
      return true;
    };
    node.__agCapMap = capMap;
    node.__agBubMap = bubMap;
    node.click = () => { if (!node.disabled) node.dispatchEvent({ type: 'click', target: node }); };
    node.getBoundingClientRect = () => {
      const cls = String(node.className || '');
      if (/\b(?:seg-group|prism-seg|dock-segment|dock-subtabs)\b/.test(cls)) {
        return { left: 20, top: 100, width: 320, height: 35, right: 340, bottom: 135 };
      }
      if (/\b(?:seg-btn|prism-seg-btn|dock-seg-btn|dock-subtab-btn)\b/.test(cls)) {
        const siblings = (node.parentNode?.children || []).filter((c) => /\b(?:seg-btn|prism-seg-btn|dock-seg-btn|dock-subtab-btn)\b/.test(String(c.className || '')));
        const idx = Math.max(0, siblings.indexOf(node));
        const w = 72;
        const left = 24 + idx * 76;
        return { left, top: 104, width: w, height: 27, right: left + w, bottom: 131 };
      }
      return { left: 0, top: 0, width: 360, height: 32, right: 360, bottom: 32 };
    };
    node.animate = (kf, opts) => {
      const rec = { cls: String(node.className || ''), kf, opts, cancelled: false };
      animLog.push(rec);
      const an = {
        cancel() { rec.cancelled = true; this.oncancel?.(); },
        finish() { this.onfinish?.(); },
        onfinish: null,
        oncancel: null,
      };
      return an;
    };
    const origQsa = node.querySelectorAll?.bind(node);
    const matchSingle = (el, sel) => {
      const s = sel.trim();
      if (!s) return false;
      if (s.startsWith('.')) return s.slice(1).split('.').every((c) => el.classList?.contains?.(c));
      const am = s.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
      if (am) return am[2] !== undefined ? el.getAttribute?.(am[1]) === am[2] : el.hasAttribute?.(am[1]);
      return String(el.tagName || '').toLowerCase() === s.toLowerCase();
    };
    const matchAny = (el, sel) => String(sel || '').split(',').some((part) => matchSingle(el, part));
    node.closest = (sel) => {
      for (let cur = node; cur; cur = cur.parentNode || cur.parentElement) {
        if (matchAny(cur, sel)) return cur;
      }
      return null;
    };
    if (origQsa) {
      node.querySelectorAll = (sel) => {
        if (typeof sel === 'string' && (sel.includes(',') || sel.startsWith('[') || sel.startsWith('.'))) {
          const out = [];
          const walk = (cur) => {
            for (const c of cur.children || []) {
              if (matchAny(c, sel)) out.push(c);
              walk(c);
            }
          };
          walk(node);
          return out;
        }
        return origQsa(sel);
      };
      node.querySelector = (sel) => node.querySelectorAll(sel)[0] || null;
    }
    node.attachShadow = ({ mode = 'open' } = {}) => {
      const sr = patchFlipEl(origCreate('shadow-root'));
      sr.nodeType = 11;
      sr.mode = mode;
      sr.host = node;
      node.shadowRoot = sr;
      return sr;
    };
    return node;
  };
  doc.createElement = (tg) => patchFlipEl(origCreate(tg));
  patchFlipEl(doc.documentElement);
  patchFlipEl(doc.head);
  patchFlipEl(doc.body);

  Object.assign(sandbox, {
    __agPrismSetting: () => Promise.resolve({ ok: true }),
    __agPrismDockCall: (raw) => {
      const req = JSON.parse(raw);
      sandbox.__agPrismDockResolve?.(req.id, { ok: true });
    },
  });
  for (const name of [
    ...I18N_FILES,
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-specimen.js',
    'dock-theme-readme.js', 'dock-theme-covers.js', 'dock-theme-gallery.js',
    'dock-tab-appearance.js', 'dock-tab-themes.js', 'dock-host-trigger.js', 'dock-shell.js',
  ]) {
    const fp = path.join(DOCK_DIR, name);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), vm.createContext(sandbox), { filename: fp });
  }

  const dock = sandbox.__agPrismDock;
  dock.open({ tab: 'appearance', skipHydrate: true });
  const sr = doc.querySelector('[data-testid="ag-prism-dock-host"]').shadowRoot;
  const optFold = findAll(sr, (n) => n.getAttribute?.('data-dock-fold') === 'appearance-optics')[0];
  optFold.open = true;

  // 1) ultra: clicking ambientIntensity 100 -> 70 triggers full pCf redraw and launches GPU translate3d + scaleX .swiss-flip-thumb
  animLog.length = 0;
  const oldAmbGrp = byTestId(sr, 'prism-dock-ctrl-ambientIntensity').querySelector('.seg-group');
  byTestId(sr, 'prism-dock-ambientIntensity-70').click();
  const newAmbGrp = byTestId(sr, 'prism-dock-ctrl-ambientIntensity').querySelector('.seg-group');
  assert.notEqual(oldAmbGrp, newAmbGrp, 'pCf must replace seg-group DOM node on redraw');
  assert.equal(oldAmbGrp.isConnected, false, 'Old seg-group must be detached after pCf redraw');
  const ultraAmbFlips = animLog.filter((a) => a.cls === 'swiss-flip-thumb');
  assert.ok(ultraAmbFlips.length >= 1, 'ultra ambientIntensity must fire cross-redraw .swiss-flip-thumb FLIP');
  assert.equal(ultraAmbFlips[0].opts.duration, 240);
  assert.equal(ultraAmbFlips[0].opts.easing, 'cubic-bezier(0.34, 1.32, 0.64, 1)');
  assert.ok(ultraAmbFlips[0].kf[0].transform.includes('translate3d(') && ultraAmbFlips[0].kf[0].transform.includes('scaleX('));

  // 2) ultra: clicking accentTone follow -> cobalt across redraw (in themes -> classic)
  dock.switchTab('themes', 'classic');
  animLog.length = 0;
  byTestId(sr, 'prism-dock-accentTone-cobalt').click();
  const ultraAccFlips = animLog.filter((a) => a.cls === 'swiss-flip-thumb');
  assert.ok(ultraAccFlips.length >= 1, 'ultra accentTone must fire cross-redraw .swiss-flip-thumb FLIP');

  // 3) standard: 180ms cubic-bezier(0.22, 1, 0.36, 1)
  dock.sync({ motionLevel: 'standard' });
  animLog.length = 0;
  byTestId(sr, 'prism-dock-accentTone-iris').click();
  const stdFlips = animLog.filter((a) => a.cls === 'swiss-flip-thumb');
  assert.ok(stdFlips.length >= 1 && stdFlips[0].opts.duration === 180 && stdFlips[0].opts.easing === 'cubic-bezier(0.22, 1, 0.36, 1)');

  // 4) subtle: 110ms fade, 0 .swiss-flip-thumb
  dock.sync({ motionLevel: 'subtle' });
  animLog.length = 0;
  byTestId(sr, 'prism-dock-accentTone-amber').click();
  assert.equal(animLog.filter((a) => a.cls === 'swiss-flip-thumb').length, 0);
  assert.ok(animLog.some((a) => a.cls.includes('seg-btn') && a.opts.duration === 110));

  // 5) off & prefers-reduced-motion: strictly 0 flips
  dock.sync({ motionLevel: 'off' });
  animLog.length = 0;
  byTestId(sr, 'prism-dock-accentTone-follow').click();
  dock.switchTab('appearance');
  byTestId(sr, 'prism-dock-ambientIntensity-100').click();
  assert.equal(animLog.length, 0, 'motionLevel=off must fire strictly 0 animations');

  reducedMotion = true;
  dock.sync({ motionLevel: 'ultra', ignoreReducedMotion: false });
  animLog.length = 0;
  byTestId(sr, 'prism-dock-ambientIntensity-70').click();
  assert.equal(animLog.length, 0, 'prefers-reduced-motion must fire strictly 0 animations');
  dock.destroy();

  // 6) optsSig fallback: attribute-less seg-group survives full DOM replacement via option value fingerprint
  reducedMotion = false;
  const dock2 = doc.createElement('aside');
  dock2.className = 'prism-dock';
  dock2.setAttribute('data-motion', 'ultra');
  dock2.setAttribute('data-active-tab', 'wallpaper');
  const main2 = doc.createElement('div');
  main2.className = 'dock-main';
  dock2.appendChild(main2);
  doc.body.appendChild(dock2);
  const mCtl2 = sandbox.__agPrismDockSpecimen.bindDockMotion({ dock: dock2, main: main2, win: sandbox, doc });
  let curFilter = 'all';
  const renderBareSeg = () => {
    mCtl2.beforeDraw(true);
    main2.replaceChildren();
    const g = doc.createElement('div');
    g.className = 'seg-group is-compact';
    for (const val of ['all', 'video', 'scene']) {
      const b = doc.createElement('button');
      b.className = val === curFilter ? 'seg-btn is-active' : 'seg-btn';
      b.setAttribute('data-value', val);
      b.textContent = val;
      b.addEventListener('click', () => { curFilter = val; renderBareSeg(); });
      g.appendChild(b);
    }
    main2.appendChild(g);
    mCtl2.afterDraw();
    return g;
  };
  const bareOld = renderBareSeg();
  animLog.length = 0;
  bareOld.children[2].click();
  const bareNew = main2.querySelector('.seg-group');
  assert.notEqual(bareOld, bareNew, 'optsSig test must replace seg-group node');
  const bareFlips = animLog.filter((a) => a.cls === 'swiss-flip-thumb');
  assert.ok(bareFlips.length >= 1, 'Attribute-less seg-group must FLIP across redraw via optsSig');
  mCtl2.dispose();
  dock2.remove();
});

test('11. DLC download reliability: 125s/30s RPC timeouts, non-destructive theme gallery polling, optimistic install, dlc-state retry & same-origin WSE/Modules guards', async () => {
  // 1) dock-bridges.js RPC timeouts: dlc-install & dlc-import-zip -> 125000ms, dlc-state -> 30000ms
  const recordedTimeouts = [];
  const { sandbox: brSb } = loadDockScripts(['dock-bridges.js']);
  const origSt = brSb.setTimeout;
  brSb.setTimeout = (fn, ms) => { recordedTimeouts.push(ms); return origSt(fn, 10000); };
  brSb.__agPrismDockCall = () => {};
  const br = brSb.__agPrismDockBridges.ensureDockBridge(brSb);
  void br.call('dlc-install', { packId: 'theme-borealis' });
  void br.call('dlc-import-zip', { zipPath: 'C:/tmp/pack.zip' });
  void br.call('dlc-state', {});
  void br.call('get-state', {});
  assert.deepEqual(recordedTimeouts, [125000, 125000, 30000, 15000], 'RPC timeouts must grant 125s to dlc-install/zip and 30s to dlc-state');
  br.dispose();

  // 1b) Hot-reinjecting dock-bridges.js must replace stale self-created 15s bridge (both legacy pre-tag & tagged __prismOwnRpc) while keeping external mock stubs intact
  let legacyResolved = 0;
  const legacyResFn = (id, payload) => { if (id === 99 && payload?.ok) { legacyResolved += 1; return true; } return false; };
  const legacyBridge = { call: () => Promise.resolve({ ok: false, timeout: true, legacy: true }), resolve: legacyResFn, isOnline: () => true, dispose: () => {} };
  brSb.__agPrismDockResolve = legacyResFn;
  brSb.__agPrismDockBridge = legacyBridge;
  // Simulate hot-reload of dock-bridges.js into the same live window
  vm.runInContext(fs.readFileSync(path.join(DOCK_DIR, 'dock-bridges.js'), 'utf8'), brSb, { filename: 'dock-bridges-hotreload.js' });
  recordedTimeouts.length = 0;
  void brSb.__agPrismDockBridges.callDock('dlc-install', { packId: 'theme-borealis' }, brSb);
  assert.notEqual(brSb.__agPrismDockBridge, legacyBridge, 'Hot-reloaded dock-bridges must overwrite stale legacy 15s __agPrismDockBridge');
  assert.equal(brSb.__agPrismDockBridge.__prismOwnRpc, 1, 'New self-created bridge must be tagged with __prismOwnRpc=1');
  assert.deepEqual(recordedTimeouts, [125000], 'After hot-reload over stale legacy bridge, callDock(dlc-install) must immediately use 125000ms');
  assert.equal(brSb.__agPrismDockResolve(99, { ok: true }), true, 'Chained resolver must still settle prior in-flight RPC responses');
  assert.equal(legacyResolved, 1);
  // Second hot-reload over tagged __prismOwnRpc bridge also replaces cleanly
  const prevTagged = brSb.__agPrismDockBridge;
  vm.runInContext(fs.readFileSync(path.join(DOCK_DIR, 'dock-bridges.js'), 'utf8'), brSb, { filename: 'dock-bridges-hotreload-2.js' });
  void brSb.__agPrismDockBridges.callDock('dlc-state', {}, brSb);
  assert.notEqual(brSb.__agPrismDockBridge, prevTagged, 'Hot-reloaded dock-bridges must also overwrite tagged __prismOwnRpc bridge');
  brSb.__agPrismDockBridge.dispose();
  // External test/host mock stub (without __prismOwnRpc and without mkRpc signature) MUST be preserved!
  let extCalled = 0;
  const extStub = { call: async () => { extCalled += 1; return { ok: true, fromExt: true }; } };
  brSb.__agPrismDockBridge = extStub;
  vm.runInContext(fs.readFileSync(path.join(DOCK_DIR, 'dock-bridges.js'), 'utf8'), brSb, { filename: 'dock-bridges-ext.js' });
  const extRes = await brSb.__agPrismDockBridges.callDock('get-state', {}, brSb);
  assert.equal(brSb.__agPrismDockBridge, extStub, 'External non-own mock bridge must remain preserved across reload');
  assert.equal(extCalled, 1);
  assert.equal(extRes?.fromExt, true);
  brSb.setTimeout = origSt;

  // 2) dock-theme-gallery.js: live progress polling survives click redraw + tab switch resume + optimistic installed + error surfacing
  const { doc, sandbox } = loadDockScripts(['dock-theme-readme.js', 'dock-theme-covers.js', 'dock-theme-gallery.js']);
  assert.ok(sandbox.__agPrismThemeCovers.GAL_CSS.includes('.dock-dlc-error{'), 'GAL_CSS must style .dock-dlc-error');
  const timers = new Map();
  let nextTid = 1;
  sandbox.setTimeout = (fn) => { const id = nextTid++; timers.set(id, fn); return id; };
  sandbox.clearTimeout = (id) => { timers.delete(id); };
  const flushTimers = async () => {
    const fns = [...timers.values()];
    timers.clear();
    for (const fn of fns) await fn();
  };

  let resolveInstall = null;
  let installStarted = false;
  let pollStep = 0;
  const pollResponses = [
    { ok: true, phase: 'downloading', receivedBytes: 2400000, totalBytes: 4800000, percent: 50 },
    { ok: true, phase: 'verifying', receivedBytes: 4800000, totalBytes: 4800000, percent: 100 },
  ];
  let externalRerenderCalls = 0;
  let refreshCount = 0;
  const humanErrors = [];
  const state = {
    lang: 'zh-CN',
    dlcEpoch: 0,
    dlcState: {
      ok: true,
      showDownloadableContent: true,
      installed: [],
      packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: false, sizeBytes: 4792704 }],
    },
    config: { language: 'zh-CN', themeId: 'classic', showDownloadableContent: true },
  };
  const uiState = {};
  let activeApi = null;
  let hostEl = doc.createElement('div');
  const makeCtx = () => ({
    doc, win: sandbox, state, config: state.config,
    patchConfig: async (p) => { Object.assign(state.config, p); return { ok: true }; },
    showHumanError: (e) => humanErrors.push(e),
    toast: () => {},
    refresh: () => {
      refreshCount += 1;
      // Verify optimistic installed state is ALREADY present when switchTheme triggers refresh (0 flash to "下载")
      const brPack = (state.dlcState?.packs || []).find((p) => p?.id === 'theme-borealis');
      assert.equal(brPack?.installed, true, 'Optimistic installed=true must be written to ctx.state.dlcState before switchTheme refresh');
      activeApi?.unmount?.();
      hostEl = doc.createElement('div');
      activeApi = sandbox.__agPrismThemeGallery.renderThemeGallery(makeCtx(), hostEl, { uiState, onRerender: () => { externalRerenderCalls += 1; } });
    },
    callDock: (act) => {
      if (act === 'dlc-install') { installStarted = true; return new Promise((r) => { resolveInstall = r; }); }
      if (act === 'dlc-install-status') return Promise.resolve(installStarted ? (pollResponses[Math.min(pollStep++, pollResponses.length - 1)] || { ok: true, phase: 'idle' }) : { ok: true, phase: 'idle' });
      if (act === 'dlc-state') return Promise.resolve({ ok: true, showDownloadableContent: true, installed: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: true, sizeBytes: 4792704 }], packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: true, sizeBytes: 4792704 }] });
      return Promise.resolve({ ok: true });
    },
  });

  // Wire onRerender to simulate dock-tab-themes.js destructive refresh if ever invoked
  activeApi = sandbox.__agPrismThemeGallery.renderThemeGallery(makeCtx(), hostEl, {
    uiState,
    onRerender: () => { externalRerenderCalls += 1; activeApi?.unmount?.(); },
  });
  await new Promise((r) => setImmediate(r));

  const dlBtn = findAll(hostEl, (n) => n.getAttribute?.('data-theme-action') === 'download')[0];
  assert.ok(dlBtn, 'Uninstalled Borealis must show Download button');
  dlBtn.click();
  assert.equal(externalRerenderCalls, 0, 'startInstall redraw must render in-place without invoking destructive onRerender');

  const busyBtn1 = findAll(hostEl, (n) => n.getAttribute?.('data-pack-btn') === 'theme-borealis')[0];
  assert.ok(busyBtn1 && busyBtn1.disabled && busyBtn1.className.includes('is-loading'), 'Download button must be disabled & loading immediately');
  assert.ok(busyBtn1.textContent.includes('正在连接'), `Busy button must show connecting phase, got: ${busyBtn1.textContent}`);
  assert.ok(findAll(hostEl, (n) => n.getAttribute?.('data-pack-progress') === 'theme-borealis').length === 1, 'Progress bar must appear immediately');

  // Tick 1: downloading 50% updates progress fill, progress text, AND button text live
  await flushTimers();
  const progTxt1 = findAll(hostEl, (n) => n.getAttribute?.('data-pack-progress-text') === 'theme-borealis')[0];
  assert.ok(progTxt1?.textContent.includes('50%'), `Progress text must update to 50%, got: ${progTxt1?.textContent}`);
  assert.ok(busyBtn1.textContent.includes('50%'), `Button text must tick live to 50%, got: ${busyBtn1.textContent}`);

  // Simulate user switching away from Themes tab and returning mid-download -> poll auto-resumes into new host!
  activeApi.unmount();
  const hostEl2 = doc.createElement('div');
  activeApi = sandbox.__agPrismThemeGallery.renderThemeGallery(makeCtx(), hostEl2, { uiState });
  const resumedBtn = findAll(hostEl2, (n) => n.getAttribute?.('data-pack-btn') === 'theme-borealis')[0];
  assert.ok(resumedBtn && resumedBtn.disabled, 'Returning to Themes tab mid-download must preserve disabled busy button');
  await flushTimers();
  assert.ok(resumedBtn.textContent.includes('校验签名'), `Resumed poll must update button to verifying phase, got: ${resumedBtn.textContent}`);

  // Complete install -> optimistic state immediately marks Borealis active with 0 flash back to Download
  resolveInstall({ ok: true, sizeBytes: 4792704 });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.ok(refreshCount >= 1, 'Successful install must switch theme and refresh');
  assert.equal(state.config.themeId, 'borealis');
  assert.ok(findAll(hostEl, (n) => n.getAttribute?.('data-testid') === 'pd-theme-active-borealis').length === 1, 'Borealis must render Active badge immediately after install');
  activeApi.unmount();

  // 3) dlc-state failure must NOT lock uiState.dlcFetched=true, active Borealis must NOT show Download before first dlc-state, and install failure must show error + call showHumanError
  const st2 = { lang: 'zh-CN', dlcEpoch: 0, dlcState: null, config: { language: 'zh-CN', themeId: 'borealis', showDownloadableContent: true } };
  const ui2 = {};
  let dlcCalls = 0;
  const host2 = doc.createElement('div');
  const api2 = sandbox.__agPrismThemeGallery.renderThemeGallery({
    doc, win: sandbox, state: st2, config: st2.config,
    showHumanError: (e) => humanErrors.push(e),
    toast: () => {},
    callDock: async (act) => {
      if (act === 'dlc-state') { dlcCalls += 1; return dlcCalls === 1 ? { ok: false, timeout: true, error: 'rpc_timeout' } : { ok: true, showDownloadableContent: true, installed: [], packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: false }] }; }
      if (act === 'dlc-install') return { ok: false, code: 'dlc_download_failed', humanError: { what: '下载失败', why: '网络超时', action: '点击重试' } };
      return { ok: true, phase: 'idle' };
    },
  }, host2, { uiState: ui2 });
  assert.equal(findAll(host2, (n) => n.getAttribute?.('data-theme-action') === 'download').length, 0, 'Active Borealis must not flash Download before first authoritative dlc-state');
  await new Promise((r) => setImmediate(r));
  assert.equal(ui2.dlcFetched, false, 'Failed dlc-state must NOT lock uiState.dlcFetched=true');
  api2.unmount();

  // Retry mount succeeds dlc-state -> now shows Download, clicking triggers error card + showHumanError
  st2.config.themeId = 'classic';
  const host3 = doc.createElement('div');
  const api3 = sandbox.__agPrismThemeGallery.renderThemeGallery({
    doc, win: sandbox, state: st2, config: st2.config,
    showHumanError: (e) => humanErrors.push(e),
    toast: () => {},
    callDock: async (act) => {
      if (act === 'dlc-state') { dlcCalls += 1; return { ok: true, showDownloadableContent: true, installed: [], packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: false }] }; }
      if (act === 'dlc-install') return { ok: false, code: 'dlc_download_failed', humanError: { what: '下载失败', why: '网络超时', action: '点击重试' } };
      return { ok: true, phase: 'idle' };
    },
  }, host3, { uiState: ui2 });
  await new Promise((r) => setImmediate(r));
  assert.equal(ui2.dlcFetched, true, 'Successful dlc-state retry must set uiState.dlcFetched=true');
  const dlBtn3 = findAll(host3, (n) => n.getAttribute?.('data-theme-action') === 'download')[0];
  assert.ok(dlBtn3, 'Uninstalled Borealis after retry must show Download');
  dlBtn3.click();
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.ok(findAll(host3, (n) => n.getAttribute?.('data-pack-error') === 'theme-borealis').length === 1, 'Failed dlc-install must render .dock-dlc-error alert');
  assert.ok(humanErrors.some((e) => e?.code === 'dlc_download_failed'), 'Failed dlc-install must notify showHumanError (never swallow errors)');
  api3.unmount();

  // 4) Cold re-open while backend is already downloading -> auto-detects dlc-install-status & refreshes dlc-state upon idle
  let probeTicks = 0;
  let coldRefetchCount = 0;
  const coldState = {
    lang: 'zh-CN', dlcEpoch: 0,
    dlcState: { ok: true, showDownloadableContent: true, installed: [], packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: false }] },
    config: { language: 'zh-CN', themeId: 'classic', showDownloadableContent: true },
  };
  const coldHost = doc.createElement('div');
  const coldApi = sandbox.__agPrismThemeGallery.renderThemeGallery({
    doc, win: sandbox, state: coldState, config: coldState.config, toast: () => {},
    callDock: async (act) => {
      if (act === 'dlc-install-status') return ++probeTicks === 1 ? { ok: true, phase: 'downloading', receivedBytes: 3200000, totalBytes: 4800000, percent: 67 } : { ok: true, phase: 'idle' };
      if (act === 'dlc-state') { coldRefetchCount += 1; return { ok: true, showDownloadableContent: true, installed: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: true }], packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: true }] }; }
      return { ok: true };
    },
  }, coldHost, { uiState: {} });
  await new Promise((r) => setImmediate(r));
  const autoBtn = findAll(coldHost, (n) => n.getAttribute?.('data-pack-btn') === 'theme-borealis')[0];
  assert.ok(autoBtn && autoBtn.disabled && autoBtn.textContent.includes('67%'), `Cold re-open must resume in-flight 67% download, got: ${autoBtn?.textContent}`);
  await flushTimers();
  await new Promise((r) => setImmediate(r));
  assert.equal(coldRefetchCount, 1, 'Finishing resumed backend download must auto-refresh dlc-state');
  assert.ok(findAll(coldHost, (n) => n.getAttribute?.('data-theme-action') === 'enable').length === 1, 'Finished resumed download must flip Borealis card to Enable');
  coldApi.unmount();

  // 5) Same-origin guard in dock-wp-gallery.js: dlc-state { ok: false } must NOT wipe dlcOk=true
  const { doc: wDoc, sandbox: wSb } = loadDockScripts([...I18N_FILES, 'dock-bridges.js', 'dock-wp-gallery.js']);
  const wpUi = { dlcOk: true, dlcStatus: 'ready', dlcChk: false, ep: 0, steamItems: [], subtab: 'gallery' };
  const wpHost = wDoc.createElement('div');
  const wpBr = {
    state: wpUi,
    mk: (c, tag, attrs, kids) => { const el = wDoc.createElement(tag); if (attrs?.text) el.textContent = String(attrs.text); if (attrs?.class) el.className = String(attrs.class); if (attrs?.['data-testid']) el.setAttribute('data-testid', attrs['data-testid']); for (const k of Array.isArray(kids) ? kids : []) if (k) el.appendChild(k); return el; },
    tx: (c, k, fb) => fb || k,
    clearNode: (n) => { while (n.firstChild) n.removeChild(n.firstChild); },
    getWp: () => ({ wp: {}, cfg: {} }),
    getSlotCfg: () => ({}),
    resolveSlotKey: () => 'dark',
    normPath: (p) => String(p || ''),
    buildThumbUrl: () => '',
    callWp: async () => ({ ok: true }),
    onDlcStateChanged: () => {},
  };
  wSb.__agPrismDockWpGallery.renderGallery(wpHost, {
    doc: wDoc, win: wSb, lang: 'zh-CN', state: { open: true, activeTab: 'wallpaper', config: {} },
    callDock: async (act) => (act === 'dlc-state' ? { ok: false, timeout: true, error: 'rpc_timeout' } : { ok: true }),
  }, wpBr);
  await new Promise((r) => setImmediate(r));
  assert.equal(wpUi.dlcOk, true, 'dock-wp-gallery sDlc must preserve dlcOk=true when dlc-state fails/times out');
  assert.equal(wpUi.dlcChk, false, 'dock-wp-gallery sDlc must not lock dlcChk=true on failed dlc-state');
  wSb.__agPrismDockWpGallery.disposeActive('test-cleanup');

  // 6) Same-origin guard in dock-tab-system-modules.js: failed dlc-state keeps cached installed DLC status instead of wiping
  const { doc: mDoc, sandbox: mSb } = loadDockScripts([...I18N_FILES, 'dock-bridges.js', 'dock-ui-kit.js', 'dock-tab-system-modules.js']);
  const mHost = mDoc.createElement('div');
  const mState = { lang: 'zh-CN', activeSubtab: 'modules', config: { language: 'zh-CN', showDownloadableContent: true }, dlcState: { ok: true, installed: [{ id: 'theme-borealis', kind: 'theme', name: 'Borealis', version: '0.1.0-beta.1', installed: true, enabled: true }], packs: [{ id: 'theme-borealis', kind: 'theme', name: 'Borealis', version: '0.1.0-beta.1', installed: true, enabled: true }] } };
  mSb.__agPrismDockSystemModules.renderModules(mHost, {
    doc: mDoc, win: mSb, lang: 'zh-CN', state: mState,
    bridges: mSb.__agPrismDockBridges, uiKit: mSb.__agPrismDockUiKit,
    t: mkT(mSb, 'zh-CN'), toast: () => {},
    callDock: async (act) => (act === 'modules-catalog' ? { ok: true, modules: [{ id: 'wallpaper', enabled: true, attachedDlcs: [] }] } : act === 'dlc-state' ? { ok: false, timeout: true, error: 'rpc_timeout' } : { ok: true }),
  });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  const brNode = findAll(mHost, (n) => n.getAttribute?.('data-dlc-id') === 'theme-borealis' && n.className?.includes('dock-dlc-node'))[0];
  assert.ok(brNode, 'System Modules must preserve fallback/cached theme-borealis node when dlc-state times out');
  assert.equal(findAll(brNode, (n) => n.getAttribute?.('data-dock-action') === 'dlc-install').length, 0, 'Installed theme-borealis must NOT regress to Install button on dlc-state timeout');

  // 7) #1013 true-cover offscreen cache hit + zero fake-window/orb SVG doodle + uninstalled Borealis README/repo preview
  const { doc: cDoc, sandbox: cSb } = loadDockScripts(['dock-theme-readme.js', 'dock-theme-covers.js', 'dock-theme-gallery.js']);
  const origCE = cDoc.createElement.bind(cDoc);
  // Emulate real Chromium isConnected: false until appended into an attached container!
  const attachConn = (n) => {
    if (!n || n.__agConnPatched) return n;
    n.__agConnPatched = true;
    const origAp = n.appendChild?.bind(n);
    Object.defineProperty(n, 'isConnected', { get() { let p = n; while (p) { if (p === cDoc.body || p === rootHost) return true; p = p.parentNode; } return false; }, configurable: true });
    if (origAp) n.appendChild = (ch) => { const r = origAp(ch); if (ch) ch.parentNode = n; return r; };
    return n;
  };
  const rootHost = attachConn(origCE('div'));
  cDoc.createElement = (tg) => attachConn(origCE(tg));
  let blobSeq = 0;
  cSb.URL = { createObjectURL: () => `blob:cover-${++blobSeq}`, revokeObjectURL: () => {} };
  cSb.Blob = class FakeBlob { constructor(parts, opts) { this.parts = parts; this.type = opts?.type; } };
  cSb.atob = (s) => Buffer.from(s, 'base64').toString('binary');
  const fakeWebpB64 = Buffer.from('RIFF\x10\x00\x00\x00WEBPVP8 ').toString('base64');
  let coverRpcCount = 0;
  const cState = {
    lang: 'zh-CN', dlcEpoch: 0,
    dlcState: { ok: true, showDownloadableContent: true, installed: [], packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: false }] },
    config: { language: 'zh-CN', themeId: 'classic', showDownloadableContent: true },
  };
  const cUi = {};
  const cApi = cSb.__agPrismThemeGallery.renderThemeGallery({
    doc: cDoc, win: cSb, state: cState, config: cState.config, toast: () => {},
    callDock: async (act, payload) => {
      if (act === 'cover-asset') { coverRpcCount += 1; return { ok: true, base64: fakeWebpB64, mimeType: 'image/webp', themeId: payload?.themeId }; }
      if (act === 'dlc-install-status') return { ok: true, phase: 'idle' };
      return { ok: true };
    },
  }, rootHost, { uiState: cUi });
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  const brPoster1 = findAll(rootHost, (n) => n.getAttribute?.('data-testid') === 'pd-theme-poster-borealis')[0];
  assert.ok(brPoster1?.getAttribute('src')?.startsWith('blob:cover-'), 'First render must bind real Blob cover URL for uninstalled Borealis');
  // Also directly verify createCoverLoader cached hit works even on an offscreen (isConnected=false) node!
  const directLoader = cSb.__agPrismThemeCovers.createCoverLoader({ callDock: async () => ({ ok: true, base64: fakeWebpB64, mimeType: 'image/webp' }) }, cSb);
  const offBox1 = origCE('div'), offImg1 = origCE('img');
  rootHost.appendChild(offBox1); offBox1.appendChild(offImg1);
  directLoader.bindImage(offBox1, offImg1, 'borealis', 'dark');
  await new Promise((r) => setImmediate(r));
  const offBox2 = origCE('div'), offImg2 = origCE('img'); // Detached: isConnected === false!
  offBox2.appendChild(offImg2);
  assert.equal(offImg2.isConnected, false, 'Simulated offscreen img must have isConnected === false');
  directLoader.bindImage(offBox2, offImg2, 'borealis', 'dark');
  assert.ok(offImg2.getAttribute('src')?.startsWith('blob:cover-'), 'Cached cover hit must NEVER drop offscreen img when isConnected === false');
  assert.ok(offImg2.className.includes('is-loaded') && offImg2.className.includes('is-instant'), 'Cached cover hit must mount synchronously with is-loaded + is-instant (0ms zero flicker)');
  assert.ok(offBox2.className.includes('has-poster'), 'Cached cover hit must mark box has-poster synchronously');
  directLoader.revokeAll();
  // Trigger in-place redraw (click Borealis card into detail view) -> hits cached blob URL with 0 extra cover RPC & shows README + GitHub repo link
  const prevCoverCalls = coverRpcCount;
  findAll(rootHost, (n) => n.getAttribute?.('data-testid') === 'pd-theme-card-borealis')[0].click();
  const detailPoster = findAll(rootHost, (n) => n.getAttribute?.('data-testid') === 'pd-theme-poster-borealis')[0];
  assert.ok(detailPoster?.getAttribute('src')?.startsWith('blob:cover-'), 'Detail view in-place redraw must keep real Blob cover URL synchronously');
  assert.ok(detailPoster.className.includes('is-loaded') && detailPoster.className.includes('is-instant'), 'Detail view cached cover must mount with 0ms flicker');
  assert.equal(coverRpcCount, prevCoverCalls, 'In-place redraw must reuse cached Blob cover without re-RPC');
  assert.ok(findAll(rootHost, (n) => n.getAttribute?.('data-testid') === 'pd-theme-readme-borealis').length === 1, 'Uninstalled Borealis detail must render README overview card');
  const repoLink = findAll(rootHost, (n) => n.getAttribute?.('data-testid') === 'pd-theme-repo-link-borealis')[0];
  assert.equal(repoLink?.getAttribute('href'), 'https://github.com/RMvdesi/prism-borealis-console', 'Uninstalled Borealis detail must expose official GitHub repo link');
  cApi.unmount();
});
