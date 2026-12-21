// Prism Dock UI 原语库、唯一状态总线、布局安全区、主题属性统一与全 15 处分段堆叠回归测试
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
const DOM_SINK_RE = /\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/;

function loadDockScripts(files, extraGlobals = {}) {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const patchEl = (node) => {
    if (!node || node.__agUiTestPatched) return node;
    node.__agUiTestPatched = true;
    const origClassList = node.classList;
    node.classList = {
      add: (...cs) => { for (const c of cs) if (c) origClassList.add(String(c)); },
      remove: (...cs) => { for (const c of cs) if (c) origClassList.remove(String(c)); },
      contains: (c) => origClassList.contains(String(c)),
      toggle(c, force) {
        const on = force === undefined ? !origClassList.contains(String(c)) : Boolean(force);
        if (on) origClassList.add(String(c));
        else origClassList.remove(String(c));
        return on;
      },
    };
    node.replaceChildren = (...next) => {
      while (node.children.length) node.removeChild(node.children[0]);
      for (const ch of next) {
        if (typeof ch === 'string') node.appendChild(doc.createTextNode(ch));
        else if (ch) node.appendChild(ch);
      }
    };
    if (!('lastChild' in node)) {
      Object.defineProperty(node, 'lastChild', {
        configurable: true,
        get() { return node.children[node.children.length - 1] || null; },
      });
    }
    return node;
  };
  doc.createElement = (tag) => patchEl(origCreate(tag));
  doc.createTextNode = (text) => ({
    nodeType: 3,
    tagName: '#TEXT',
    textContent: String(text ?? ''),
    children: [],
    parentElement: null,
    parentNode: null,
    classList: { contains: () => false },
    hasAttribute: () => false,
    getAttribute: () => null,
  });
  patchEl(doc.documentElement);
  patchEl(doc.head);
  patchEl(doc.body);

  const sandbox = {
    document: doc,
    console,
    setTimeout,
    clearTimeout,
    ...extraGlobals,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const vmCtx = vm.createContext(sandbox);
  const expanded = [];
  for (const name of files) {
    if (name === 'dock-wp-gallery.js' && !files.includes('dock-wp-gallery-filter.js') && !expanded.includes('dock-wp-gallery-filter.js')) {
      expanded.push('dock-wp-gallery-filter.js');
    }
    if (name === 'dock-we-props.js' && !files.includes('dock-we-props-parser.js') && !expanded.includes('dock-we-props-parser.js')) {
      expanded.push('dock-we-props-parser.js');
    }
    if (name === 'dock-i18n-latin.js' && !files.includes('dock-i18n-v2-cjk.js') && !expanded.includes('dock-i18n-v2-cjk.js')) {
      expanded.push(name, 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js');
      continue;
    }
    expanded.push(name);
  }
  for (const name of expanded) {
    const fp = path.join(DOCK_DIR, name);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), vmCtx, { filename: fp });
  }
  return { doc, sandbox };
}

test('1. dock-shell.js, dock-host-trigger.js and dock-bridges.js unify on data-ag-cs-theme-override with zero data-ag-theme-override', () => {
  const shellSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-shell.js'), 'utf8');
  const trigSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-host-trigger.js'), 'utf8');
  const bridgesSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-bridges.js'), 'utf8');

  assert.equal(shellSrc.includes('data-ag-theme-override'), false, 'dock-shell.js must contain 0 data-ag-theme-override');
  assert.equal(trigSrc.includes('data-ag-theme-override'), false, 'dock-host-trigger.js must contain 0 data-ag-theme-override');
  assert.equal(bridgesSrc.includes('data-ag-theme-override'), false, 'dock-bridges.js must contain 0 data-ag-theme-override');
  assert.equal(shellSrc.includes('data-ag-cs-theme-override') || trigSrc.includes('data-ag-cs-theme-override'), true, 'trigger host module must use data-ag-cs-theme-override');
  assert.equal(trigSrc.includes('data-ag-cs-theme-override'), true, 'dock-host-trigger.js must use data-ag-cs-theme-override');
  assert.equal(bridgesSrc.includes('data-ag-cs-theme-override'), true, 'dock-bridges.js must use data-ag-cs-theme-override');
});

test('2. dock-layout.css overlay/pinned geometry and dock-components.css stacked & reset styles', () => {
  const layoutCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-layout.css'), 'utf8');
  const compCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-components.css'), 'utf8');

  assertCssHygiene(layoutCss, 'dock-layout.css');
  assertCssHygiene(compCss, 'dock-components.css');

  assert.match(layoutCss, /top:\s*var\(--dock-titlebar-inset\b/, 'Overlay .prism-dock must offset top by var(--dock-titlebar-inset)');
  assert.match(layoutCss, /\.group-head,\s*\.dock-card-head\s*\{[^}]*min-height:\s*20px/, '.group-head must reserve 20px min-height so toggling the 20px reset button does not shift content');
  assert.match(layoutCss, /"head rail"\s+auto/, 'Overlay .prism-dock must size the head row with auto to match pinned mode without a 4px jump');
  assert.match(layoutCss, /data-dock-layout="pinned"[\s\S]*?grid-template-rows\s*:/, 'Pinned .prism-dock must configure grid-template-rows');
  assert.match(layoutCss, /:host\(\[data-dock-layout="pinned"\]\)\s*\.dock-rail\s*\{[^}]*padding-top:\s*calc\(var\(--dock-pin-inset,\s*var\(--dock-titlebar-inset,\s*36px\)\)\s*\+\s*12px\)/, 'Pinned .dock-rail top padding must match overlay 12px offset');
  assert.match(layoutCss, /\.dock-search-wrap:focus-within\s*\{[^}]*box-shadow:/, '.dock-search-wrap:focus-within must render a rounded focus ring in dark mode too');
  assert.match(layoutCss, /\.dock-search-input:focus-visible\s*\{\s*outline:\s*none;\s*\}/, '.dock-search-input:focus-visible must override global input:focus-visible rectangular outline');
  assert.match(layoutCss, /\.dock-search-input::-webkit-search-cancel-button\s*\{[^}]*appearance:\s*none/, '.dock-search-input must hide native WebKit search cancel button to avoid duplicating .dock-search-clear');

  assert.equal(compCss.includes('.dot-core'), false, 'dock-components.css must remove all .dot-core rules');
  assert.ok(compCss.includes('.prism-row.is-stacked') && compCss.includes('.dock-row.is-stacked'), 'dock-components.css must style .prism-row.is-stacked and .dock-row.is-stacked');
  assert.match(compCss, /\.seg-btn,\s*\.prism-seg-btn,\s*\.dock-seg-btn[\s\S]*?white-space:\s*nowrap/, 'segment buttons must enforce white-space: nowrap');
  assert.ok(compCss.includes('.dock-reset-btn'), 'dock-components.css must style .dock-reset-btn');
  assert.match(compCss, /\.ctrl-label-line,\.prism-row-title-line\{[^}]*min-height:calc\(var\(--ag-dock-font-size,var\(--ag-ui-font-size,13px\)\) \* 1\.42\)/, 'label lines must reserve heading line-height to prevent vertical shift when reset button toggles');
  assert.match(compCss, /\.dock-reset-btn,\.reset-dot-btn,\.dock-reset-dot\{[^}]*width:1\.42em;\s*height:1\.42em;[^}]*font-size:calc\(var\(--ag-dock-font-size,var\(--ag-ui-font-size,13px\)\) \* 0\.92\)/, '.dock-reset-btn must scale proportionally with heading font size');
  assert.match(compCss, /\.dock-inline-group>\.dock-reset-btn\[hidden\]\{[^}]*visibility:hidden;pointer-events:none/, 'inline reset buttons must reserve horizontal space when hidden to avoid shifting sibling inputs');
  assert.match(compCss, /\.wp-path-fold-body>\.prism-input\{[^}]*flex:1 1 0;width:auto;min-width:0/, '.wp-path-fold-body input must shrink in flex row instead of overflowing at 100% width');
  assert.match(compCss, /\.wp-path-fold-body>button\{[^}]*flex:0 0 auto;white-space:nowrap/, '.wp-path-fold-body apply button must stay unclipped inside the fold card');
  assert.match(compCss, /\.is-stacked>\.dock-badge[^}]*max-width:100%;height:auto;min-height:20px;[^}]*white-space:normal;overflow-wrap:anywhere/, 'stacked badges (e.g. storage health summary) must wrap inside the card instead of overflowing horizontally');
});

test('3. dock-store.js state bus: subscription, defaults, per-slot wallpaper state, and theme toggle priority', async () => {
  const toggleCalls = [];
  const patches = [];
  const { sandbox } = loadDockScripts(['dock-store.js'], {
    __agPrismToggleTheme(mode) {
      toggleCalls.push(mode);
      return { ok: true, themeOverride: mode, effectiveTheme: mode === 'light' ? 'light' : 'dark' };
    },
  });

  const storeMod = sandbox.__agPrismDockStore;
  assert.ok(storeMod && typeof storeMod.createDockStore === 'function', '__agPrismDockStore must export createDockStore');
  const store = storeMod.createDockStore({ config: { palette: 'obsidian', themeOverride: 'auto' }, lang: 'zh-CN' });

  const events = [];
  const unsub = store.subscribe((snap, meta) => events.push({ snap, meta }));

  assert.equal(store.getDefaultValue('palette'), 'obsidian');
  assert.equal(store.getDefaultValue('themeOverride'), 'auto');
  assert.equal(store.getDefaultValue('wp.opacity', 'dark'), 0.36);
  assert.equal(store.getDefaultValue('wp.opacity', 'light'), 0.36);
  assert.equal(store.getDefaultValue('wp.blurPx', 'dark'), 0);
  assert.equal(store.getDefaultValue('wp.convOverlay', 'light'), undefined);
  assert.equal(store.getDefaultValue('wp.dimOverlay', 'dark'), undefined);
  assert.equal(store.getDefaultValue('wp.scale', 'dark'), undefined);
  assert.equal(store.getDefaultValue('wp.sat', 'dark'), undefined);
  assert.equal(store.isModified('palette'), false);

  await store.setConfigKey('palette', 'warm', { patchConfig: (p) => patches.push({ ...p }) });
  assert.equal(store.getState().config.palette, 'warm');
  assert.equal(store.isModified('palette'), true);
  assert.deepEqual(patches, [{ palette: 'warm' }]);

  await store.setThemeMode('light', { win: sandbox });
  assert.deepEqual(toggleCalls, ['light']);
  assert.equal(store.getState().themeOverride, 'light');
  assert.equal(store.getState().resolvedTheme, 'light');
  assert.equal(store.isModified('themeOverride'), true);

  await store.setThemeMode('auto', { win: sandbox });
  assert.deepEqual(toggleCalls, ['light', 'auto']);
  assert.equal(store.getState().themeOverride, 'auto');
  assert.equal(store.isModified('themeOverride'), false);

  store.setWallpaperState({
    activeSlotKey: 'light',
    preWallpaperTheme: 'light',
    slots: {
      dark: { exposure: 0.55, directorMood: 'editorial' },
    },
    mediaPresets: [{ id: 'p1', name: 'Sample' }],
  });
  const wp = store.getState().wallpaper;
  assert.equal(wp.effectiveSlotKey, 'dark');
  assert.equal(wp.preWallpaperTheme, 'light');
  assert.equal(wp.mediaPresets.length, 1);
  assert.equal(store.isModified('wp.opacity', 'dark'), true);
  assert.equal(store.isModified('wp.directorMood', 'dark'), true);

  store.syncFromShell({ config: { palette: 'obsidian' }, resolvedTheme: 'dark', lang: 'en' });
  assert.equal(store.getState().lang, 'en');
  assert.equal(store.isModified('palette'), false);

  const countBeforeUnsub = events.length;
  assert.ok(countBeforeUnsub >= 4, 'subscribe must receive state updates');
  unsub();
  await store.setConfigKey('palette', 'host');
  assert.equal(events.length, countBeforeUnsub, 'unsubscribe must stop delivering updates');
});

test('4. dock-ui-kit.js zero innerHTML, no .dot-core, resetButton visibility, and shouldStackSegment', () => {
  const storeSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-store.js'), 'utf8');
  const kitSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-ui-kit.js'), 'utf8');
  assertFileHygiene([path.join(DOCK_DIR, 'dock-store.js'), path.join(DOCK_DIR, 'dock-ui-kit.js')]);
  assert.equal(DOM_SINK_RE.test(storeSrc), false, 'dock-store.js must contain 0 innerHTML sinks');
  assert.equal(DOM_SINK_RE.test(kitSrc), false, 'dock-ui-kit.js must contain 0 innerHTML sinks');
  assert.ok(Buffer.byteLength(storeSrc, 'utf8') <= 20 * 1024, 'dock-store.js must stay <= 20 KB');
  assert.ok(Buffer.byteLength(kitSrc, 'utf8') <= 24 * 1024, 'dock-ui-kit.js must stay <= 24 KB');
  assert.ok(storeSrc.trimEnd().split('\n').length <= 360, 'dock-store.js must stay <= 360 lines');
  assert.ok(kitSrc.trimEnd().split('\n').length <= 440, 'dock-ui-kit.js must stay <= 440 lines');

  const { doc, sandbox } = loadDockScripts(['dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js']);
  const kit = sandbox.__agPrismDockUiKit;
  const bridges = sandbox.__agPrismDockBridges;
  assert.ok(kit, '__agPrismDockUiKit must mount on sandbox');

  assert.equal(kit.shouldStackSegment([['a', 'On'], ['b', 'Off']]), false);
  assert.equal(kit.shouldStackSegment([['a', 'Auto'], ['b', 'On'], ['c', 'Off']]), true);
  assert.equal(kit.shouldStackSegment([['a', '高速惯性'], ['b', '原生瞬移']]), true);

  const resetCalls = [];
  const ctx = {
    doc,
    win: sandbox,
    el: bridges.createEl(doc),
    t: (k) => (k === 'btnResetDefault' ? '恢复默认' : k),
    state: { config: { palette: 'obsidian', accentTone: 'cobalt' } },
    patchConfig: (p) => resetCalls.push({ ...p }),
  };

  const defaultReset = kit.resetButton(ctx, { key: 'palette', defaultValue: 'obsidian' });
  assert.equal(defaultReset.hidden, true, 'unchanged setting reset button must be hidden');
  assert.equal(defaultReset.querySelector('.dot-core'), null, 'resetButton must never create .dot-core');
  assert.equal(defaultReset.textContent, '\u21ba');
  assert.equal(defaultReset.getAttribute('title'), '恢复默认');

  const modifiedReset = kit.resetButton(ctx, { key: 'accentTone', defaultValue: 'follow' });
  assert.equal(modifiedReset.hidden, false, 'modified setting reset button must appear');
  assert.equal(modifiedReset.querySelector('.dot-core'), null);
  assert.equal(modifiedReset.textContent, '\u21ba');
  modifiedReset.click();
  assert.deepEqual(resetCalls, [{ accentTone: 'follow' }]);

  let wpResetArg = null;
  const wpReset = kit.resetButton(ctx, {
    key: 'wp.opacity',
    defaultValue: 0.36,
    value: 0.72,
    slotKey: 'dark',
    onReset: (def) => { wpResetArg = def; },
  });
  assert.equal(wpReset.hidden, false, 'modified wallpaper slot setting must show reset button');
  wpReset.click();
  assert.equal(wpResetArg, 0.36);

  const seg = kit.segmentRow(ctx, {
    key: 'demo',
    title: 'Demo Segment',
    value: 'a',
    options: [['a', 'Alpha'], ['b', 'Beta']],
  });
  assert.equal(seg.classList.contains('is-stacked'), true, 'segmentRow must apply .is-stacked by default');
});

test('5. All 17 segmented rows across workspace(8), wallpaper-optics(3), ai(4), system(2) render with .is-stacked & appearance themeMode syncs', () => {
  const toggleCalls = [];
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-appearance.js',
    'dock-tab-workspace.js',
    'dock-tab-wallpaper-optics.js',
    'dock-tab-ai.js',
    'dock-tab-system.js',
  ], {
    __agPrismToggleTheme(mode) {
      toggleCalls.push(mode);
      return { ok: true, themeOverride: mode, effectiveTheme: mode === 'light' ? 'light' : 'dark' };
    },
  });

  const bridges = sandbox.__agPrismDockBridges;
  const makeCtx = (cfg = {}) => {
    const state = {
      lang: 'zh-CN',
      theme: 'dark',
      resolvedTheme: 'dark',
      activeSubtab: 'manage',
      config: {
        telemetryModule: 'auto',
        telemetryQuotaMode: 'compact',
        periodicModelPicker: 'standard',
        effortSliderModule: 'auto',
        placeholderStyle: 'studio',
        omniModule: 'on',
        linkTarget: 'builtin',
        scrollBottomMotion: 'smooth',
        thoughtTranslate: 'ai',
        thoughtTrigger: 'preload',
        thoughtView: 'immersive',
        hostLocalization: 'auto',
        updateChannel: 'stable',
        themeOverride: 'dark',
        ...cfg,
      },
    };
    return {
      doc,
      win: sandbox,
      lang: 'zh-CN',
      state,
      el: bridges.createEl(doc),
      t: bridges.createTranslator(state, { doc, win: sandbox }),
      patchConfig(p) { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
      callDock() { return Promise.resolve({ ok: true, snapshots: [], installed: [], packs: [], profiles: [], bindings: {} }); },
      callRepo() { return Promise.resolve({ ok: true }); },
      callWallpaper() { return Promise.resolve({ ok: true }); },
      toast() {},
      refresh() {},
    };
  };

  // 1) Workspace: 8 segmented rows
  const wsHost = doc.createElement('div');
  sandbox.__agPrismDockModules.workspace.render(wsHost, makeCtx());
  const wsSegs = wsHost.querySelectorAll('.prism-seg');
  assert.equal(wsSegs.length, 8, 'workspace tab must render 8 segmented controls');
  for (const seg of wsSegs) {
    const row = seg.closest('.prism-row');
    assert.ok(row && row.classList.contains('is-stacked'), 'every workspace segmented row must carry .is-stacked');
  }
  assert.equal(wsHost.querySelector('.dot-core'), null, 'workspace tab must render 0 .dot-core nodes');

  // 2) Wallpaper Optics: 3 segmented rows
  const wpHost = doc.createElement('div');
  sandbox.__agPrismDockWallpaperOptics.renderOptics(
    wpHost,
    makeCtx(),
    { cfg: { enabled: true, fit: 'cover' }, slotKey: 'dark', slotCfg: { directorMood: 'editorial', stage: 'melt', source: { kind: 'local', path: 'C:/bg.jpg' } } },
    () => Promise.resolve({ ok: true })
  );
  const wpSegs = wpHost.querySelectorAll('.prism-seg');
  assert.equal(wpSegs.length, 3, 'wallpaper optics tab must render 3 segmented controls');
  for (const seg of wpSegs) {
    const row = seg.closest('.prism-row');
    assert.ok(row && row.classList.contains('is-stacked'), 'every wallpaper optics segmented row must carry .is-stacked');
  }
  assert.equal(wpHost.querySelector('.dot-core'), null, 'wallpaper optics tab must render 0 .dot-core nodes');

  // 3) AI: 4 segmented rows (when thoughtTranslate === 'ai': mode, trigger, view, stylePreset)
  const aiHost = doc.createElement('div');
  sandbox.__agPrismDockModules.ai.render(aiHost, makeCtx({ thoughtTranslate: 'ai' }));
  const aiSegs = aiHost.querySelectorAll('.dock-segment');
  assert.equal(aiSegs.length, 4, 'ai tab must render 4 segmented controls when thoughtTranslate is ai');
  for (const seg of aiSegs) {
    const row = seg.closest('.dock-row');
    assert.ok(row && row.classList.contains('is-stacked'), 'every ai segmented row must carry .is-stacked');
  }

  // 4) System: 2 segmented rows (hostLocalization + updateChannel)
  const sysHost = doc.createElement('div');
  sandbox.__agPrismDockModules.system.render(sysHost, makeCtx());
  const sysSegs = sysHost.querySelectorAll('.dock-segment');
  assert.equal(sysSegs.length, 2, 'system tab must render 2 segmented controls');
  for (const seg of sysSegs) {
    const row = seg.closest('.dock-row');
    assert.ok(row && row.classList.contains('is-stacked'), 'every system segmented row must carry .is-stacked');
  }

  assert.equal(wsSegs.length + wpSegs.length + aiSegs.length + sysSegs.length, 17, 'total stacked segmented rows must equal 17');

  // 5) Appearance: themeOverride clicks & reset prefer __agPrismToggleTheme and preserve 'auto'
  const appHost = doc.createElement('div');
  sandbox.__agPrismDockModules.appearance.render(appHost, makeCtx({ themeOverride: 'dark' }));
  assert.equal(appHost.querySelector('.dot-core'), null, 'appearance tab must render 0 .dot-core nodes');
  const lightBtn = appHost.querySelector('[data-testid="prism-dock-themeOverride-light"]');
  const autoBtn = appHost.querySelector('[data-testid="prism-dock-themeOverride-auto"]');
  const resetThemeBtn = appHost.querySelector('[data-reset-key="themeOverride"]');
  assert.ok(lightBtn && autoBtn && resetThemeBtn, 'appearance themeOverride controls and reset button must exist');
  assert.equal(resetThemeBtn.hidden, false, 'modified themeOverride must show subtle reset glyph');
  lightBtn.click();
  autoBtn.click();
  resetThemeBtn.click();
  assert.deepEqual(toggleCalls, ['light', 'auto', 'auto'], 'themeOverride segment and reset must route through __agPrismToggleTheme and preserve auto');
});

test('6. Wave O single-slot wallpaper tab: removes dual slot switcher & sync toggle, Steam scene badge localized, and optics sliders update in-place without refresh', async () => {
  const wpPreviews = [];
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery.js',
    'dock-tab-wallpaper.js',
  ], {
    Image: class MockImage {
      set src(_v) { setTimeout(() => this.onload?.(), 0); }
    },
    __agPrismWallpaper: {
      previewVisualVars: (vars) => wpPreviews.push(vars),
    },
  });
  const wpCalls = [];
  let refreshCount = 0;
  const wpState = {
    enabled: true,
    activeSlotKey: 'dark',
    studioBaseUrl: 'http://127.0.0.1:4567',
    studioToken: 'tok-test',
    config: {
      enabled: true,
      adaptiveTint: true,
      slots: {
        dark: { source: { kind: 'steam', steamId: '2860663011' }, blurPx: 0, exposure: 0.36 },
        light: { source: { kind: 'builtin', builtinId: 'daylight-blinds' } },
      },
      library: { recent: [], favorites: [] },
    },
    steam: {
      authorizedRoot: 'D:/Steam/workshop/content/431960',
      items: [{ id: '2860663011', title: 'Cyber Scene', type: 'scene', hasPreview: true }],
    },
  };
  const bridges = sandbox.__agPrismDockBridges;
  const makeCtx = (subtab = 'gallery') => {
    const state = { config: { language: 'zh-CN' }, resolvedTheme: 'dark', activeSubtab: subtab, wallpaper: wpState };
    return {
      doc,
      win: sandbox,
      lang: 'zh-CN',
      el: bridges.createEl(doc),
      t: bridges.createTranslator(state, { doc, win: sandbox }),
      state,
      callWallpaper: async (action, payload) => {
        wpCalls.push({ action, payload });
        return { ok: true, candidates: ['D:/Steam/workshop/content/431960'] };
      },
      refresh: () => { refreshCount += 1; },
      toast: () => {},
    };
  };

  // Gallery subtab checks: single-slot removes dark/light switcher, sync toggle & editing badge
  const galHost = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(galHost, makeCtx('gallery'));
  assert.equal(galHost.querySelector('[data-testid="prism-wp-slot-dark"]'), null, 'dual slot switcher dark button must be removed');
  assert.equal(galHost.querySelector('[data-testid="prism-wp-slot-light"]'), null, 'dual slot switcher light button must be removed');
  assert.equal(galHost.querySelector('[data-testid="prism-wp-sync-slots"]'), null, 'syncLightDarkSlot toggle must be removed');
  assert.equal(galHost.querySelector('[data-testid="prism-wp-editing-label"]'), null, 'dual slot editing label must be removed');
  assert.equal(galHost.querySelector('[data-testid="prism-wp-current-strip"]')?.getAttribute('data-slot'), 'dark');
  assert.ok(galHost.querySelector('[data-testid="prism-wp-path-fold"]')?.tagName.toLowerCase() === 'details', 'manual path input must be tucked into a collapsed details element');
  const sceneCard = galHost.querySelector('[data-testid="prism-wp-steam-item-2860663011"]');
  assert.ok(sceneCard && sceneCard.textContent.includes('场景'), 'Steam scene card must render localized scene badge');
  assert.equal(sceneCard.textContent.includes('Cover'), false, 'Steam card must not hardcode English Cover');

  // Optics subtab checks: adaptiveTint, reset-media-preset, set-peek & in-place slider reset without refresh()
  const optHost = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(optHost, makeCtx('optics'));
  const blurSlider = optHost.querySelector('[data-testid="prism-wp-slider-blurPx"]');
  const blurReset = optHost.querySelectorAll('button').find((b) => b.getAttribute('data-reset-key') === 'wp.blurPx');
  assert.ok(blurSlider, 'blur slider must render');
  assert.ok(blurReset, 'wp.blurPx reset button must render');
  assert.equal(blurReset.hidden, true, 'default blurPx must keep reset button hidden');
  const prevRefresh = refreshCount;
  blurSlider.value = '8';
  blurSlider.dispatchEvent({ type: 'input', target: blurSlider });
  blurSlider.dispatchEvent({ type: 'change', target: blurSlider });
  assert.equal(blurReset.hidden, false, 'modified wp.blurPx slider must reveal reset glyph in-place');
  assert.equal(refreshCount, prevRefresh, 'slider adjustment must NOT call ctx.refresh()');
  assert.ok(wpPreviews.some((p) => p.blurPx === 8), 'wp.blurPx slider input must trigger real-time previewVisualVars');
  assert.equal(optHost.querySelector('[data-testid="prism-wp-peek-btn"]'), null, 'optics subtab must not render removed prism-wp-peek-btn');
  optHost.querySelector('[data-testid="prism-wp-reset-media-preset"]')?.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(wpCalls.some((c) => c.action === 'reset-media-preset'), 'clicking reset media preset must invoke reset-media-preset RPC');
  assert.equal(wpCalls.some((c) => c.action === 'dispatch-ui' && c.payload?.command === 'set-peek'), false, 'optics subtab must never invoke legacy dispatch-ui set-peek command');

  // Host resolvedTheme='light' still stays on single dark workspace
  const lightCtx = makeCtx('gallery');
  lightCtx.state.resolvedTheme = 'light';
  const lightGal = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(lightGal, lightCtx);
  assert.equal(lightGal.querySelector('[data-testid="prism-wp-current-strip"]')?.getAttribute('data-slot'), 'dark', 'single-slot wallpaper workspace must stay on dark');
});

test('7. Wave C2 mascot Star Tavern on-demand stage & zero raw roster code exposure, plus Wave C3 consumer i18n check', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-mascot.js',
  ], {
    Image: class MockImage {
      set src(_v) { setTimeout(() => this.onload?.(), 0); }
    },
  });
  const mascotMod = sandbox.__agPrismDockModules.mascot;
  const dockCalls = [];
  const patches = [];
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  const ctx = {
    doc,
    win: sandbox,
    el: (tag) => doc.createElement(tag),
    t: (k) => sandbox.__agPrismDockI18n.packs['zh-CN']?.[k] ?? k,
    state: { config: { language: 'zh-CN', mascot: 'r:c1,k1+m' } },
    patchConfig: (p) => { patches.push(p); Object.assign(ctx.state.config, p); },
    callDock: async (action, payload) => {
      dockCalls.push({ action, payload });
      if (action === 'mascot-stage-open') {
        const stagePath = path.join(DOCK_DIR, 'dock-mascot-stage.js');
        vm.runInContext(fs.readFileSync(stagePath, 'utf8'), vm.createContext(sandbox));
        return { ok: true, injected: true, hasStageEngine: true };
      }
      return { ok: true };
    },
    toast: () => {},
  };
  mascotMod.render(host, ctx);
  assert.equal(host.textContent.includes('r:c1,k1+m'), false, 'mascot tab must never expose raw r:c1,k1+m roster code');
  const lineup = host.querySelector('[data-testid="prism-mascot-lineup"]');
  assert.ok(lineup && lineup.textContent.includes('火蟹') && lineup.textContent.includes('迷你蟹'), 'lineup chips must show consumer role names');
  assert.equal(host.querySelector('[data-testid="prism-mascot-tavern-toggle"]'), null, 'fake Star Tavern toggle must be removed');
  const openBtn = host.querySelector('[data-testid="prism-mascot-tavern-open"]');
  assert.ok(openBtn, 'Star Tavern open button must render in mascot tab');
  assert.equal(openBtn.textContent, '打开酒馆');
  await openBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(dockCalls.some((c) => c.action === 'mascot-stage-open'), 'opening tavern stage must request mascot-stage-open RPC on demand');
  assert.equal(openBtn.textContent, '关闭酒馆', 'button must switch to close label while stage is open');
  assert.equal(openBtn.classList.contains('is-active'), true, 'button must mark active while stage is open');
  const slotD = host.querySelector('[data-testid="prism-tavern-slot-d"]');
  assert.ok(slotD, 'inline fallback stage must render 5 interactive role slots');
  slotD.click();
  assert.ok(patches.some((p) => typeof p.mascot === 'string' && p.mascot.includes('d1')), 'clicking tavern slot must update mascot config live');
  await openBtn.click();
  const inlineHost = host.querySelector('[data-testid="prism-mascot-tavern-inline"]');
  assert.equal(inlineHost?.hidden, true, 'clicking close button must collapse and dispose stage cleanly');
  assert.equal(openBtn.textContent, '打开酒馆', 'button must reset to open label after closing stage');

  // Wave C3 i18n check: zero engineering jargon in 9-locale consumer packs
  const cjk = fs.readFileSync(path.join(DOCK_DIR, 'dock-i18n-cjk.js'), 'utf8');
  const lat = fs.readFileSync(path.join(DOCK_DIR, 'dock-i18n-latin.js'), 'utf8');
  for (const bad of ['裸启', '轮询间隔', '配置档', '宿主原生桥接', '状态栏遥测', '黑曜焦散', '晴昼百叶', '子午光晷', 'Ch21']) {
    assert.equal(cjk.includes(bad), false, `dock-i18n-cjk.js must not contain jargon: ${bad}`);
    assert.equal(lat.includes(bad), false, `dock-i18n-latin.js must not contain jargon: ${bad}`);
  }
});

test('8. Single-slot wallpaper optics: mediaPresets supports object map & array, optics always writes canonical dark slot', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js',
  ]);
  const store = sandbox.__agPrismDockStore.createDockStore({
    resolvedTheme: 'light',
    wallpaper: {
      activeSlotKey: 'light',
      slots: { dark: { blurPx: 2, exposure: 0.36 } },
      mediaPresets: { 'local:hero': { exposure: 0.5, blurPx: 3 } },
    },
  });

  // Object map mediaPresets must be preserved & cloned, never discarded
  const wp0 = store.getState().wallpaper;
  assert.deepEqual(JSON.parse(JSON.stringify(wp0.mediaPresets)), { 'local:hero': { exposure: 0.5, blurPx: 3 } });
  wp0.mediaPresets['local:hero'].blurPx = 99;
  assert.equal(store.getState().wallpaper.mediaPresets['local:hero'].blurPx, 3, 'object map presets must be cloned');

  // Optics subtab always resolves single canonical dark slot
  const optPatches = [];
  const host = doc.createElement('div');
  const bridges = sandbox.__agPrismDockBridges;
  const ctx = {
    doc, win: sandbox, store, el: bridges.createEl(doc),
    t: (k, fb) => fb || k,
    state: { resolvedTheme: 'light', wallpaper: store.getState().wallpaper },
    callWallpaper: async (action, payload) => { optPatches.push({ action, payload }); return { ok: true }; },
    toast: () => {},
  };
  sandbox.__agPrismDockWallpaperOptics.renderOptics(
    host,
    ctx,
    { cfg: { activeSlotKey: 'light', slots: store.getState().wallpaper.slots }, slotKey: 'light' },
    (p) => { optPatches.push({ action: 'save', payload: p }); return Promise.resolve({ ok: true }); }
  );
  assert.equal(store.getState().wallpaper.effectiveSlotKey, 'dark', 'single-slot optics must always resolve effectiveSlotKey to dark');
  const blurSlider = host.querySelector('[data-testid="prism-wp-slider-blurPx"]');
  blurSlider.value = '14';
  blurSlider.dispatchEvent({ type: 'change', target: blurSlider });
  assert.equal(store.getState().wallpaper.slots.dark.blurPx, 14, 'single-slot dark blurPx must update');
  const saveEntry = optPatches.find((x) => x.action === 'save');
  assert.equal(saveEntry?.payload?.slot, 'dark');
  assert.equal(saveEntry?.payload?.slotKey, 'dark');

  store.setWallpaperState({ mediaPresets: [{ id: 'arr-1' }] });
  assert.deepEqual(JSON.parse(JSON.stringify(store.getState().wallpaper.mediaPresets)), [{ id: 'arr-1' }]);
});

test('9. Wave D-Fix P2-3: dock-shell patchConfig sends only incremental patch to __agPrism.sync', () => {
  const syncCalls = [];
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-appearance.js',
    'dock-host-trigger.js',
    'dock-shell.js',
  ], {
    navigator: { language: 'zh-CN' },
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    removeEventListener() {},
    __agPrism: { sync(p) { syncCalls.push({ ...p }); } },
  });
  const dock = sandbox.__agPrismDock;
  dock.open({ tab: 'appearance' });
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const ambBtn = hostEl.querySelector('[data-testid="prism-dock-ambientIntensity-70"]');
  assert.ok(ambBtn, 'appearance ambientIntensity 70 button must render');
  syncCalls.length = 0;
  ambBtn.click();
  assert.equal(syncCalls.length, 1, 'clicking a setting must call __agPrism.sync once');
  assert.deepEqual(syncCalls[0], { ambientIntensity: '70' }, '__agPrism.sync must receive only incremental patch, not full S.config');
  dock.destroy();
});

test('10. Wave D-Fix P2-4: mascot openStage aborts if Dock closes or hides during async RPC', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-mascot.js',
  ]);
  const mascotMod = sandbox.__agPrismDockModules.mascot;
  let panelOpens = 0;
  let modalOpens = 0;
  let rafCalls = 0;
  sandbox.requestAnimationFrame = () => { rafCalls += 1; return 1; };
  sandbox.__agStarTavernPanel = { openStage() { panelOpens += 1; return { dispose() {} }; } };

  // Case A: .prism-dock gains .is-closed while mascot-stage-open RPC is in flight
  const hostAttrEl = doc.createElement('div');
  hostAttrEl.setAttribute('data-dock-open', '1');
  const dockAside = doc.createElement('aside');
  dockAside.className = 'prism-dock is-open';
  const tabHost = doc.createElement('div');
  dockAside.appendChild(tabHost);
  hostAttrEl.appendChild(dockAside);
  doc.body.appendChild(hostAttrEl);

  let resolveRpcA = null;
  const ctxA = {
    doc, win: sandbox, hostEl: hostAttrEl,
    el: (tag) => doc.createElement(tag),
    t: (k) => k,
    state: { open: true, config: { language: 'en', mascot: 'crab' } },
    callDock: () => new Promise((r) => { resolveRpcA = r; }),
    openModal: () => { modalOpens += 1; return { close() {} }; },
    toast: () => {},
  };
  mascotMod.render(tabHost, ctxA);
  tabHost.querySelector('[data-testid="prism-mascot-tavern-open"]').click();
  dockAside.classList.add('is-closed');
  resolveRpcA({ ok: true });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(panelOpens, 0, 'closed .prism-dock must abort stage creation after RPC');
  assert.equal(modalOpens, 0);
  assert.equal(rafCalls, 0);

  // Case B: host data-dock-open="0" while RPC is in flight (even without .is-closed)
  dockAside.classList.remove('is-closed');
  let resolveRpcB = null;
  ctxA.callDock = () => new Promise((r) => { resolveRpcB = r; });
  mascotMod.render(tabHost, ctxA);
  tabHost.querySelector('[data-testid="prism-mascot-tavern-open"]').click();
  hostAttrEl.setAttribute('data-dock-open', '0');
  resolveRpcB({ ok: true });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(panelOpens, 0, 'data-dock-open="0" must abort stage creation after RPC');
  assert.equal(modalOpens, 0);
});

test('11. Wave D-Fix P2-6: IME composing / keyCode 229 Enter guard on wallpaper & appearance inputs', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-wp-gallery.js',
    'dock-tab-wallpaper.js',
    'dock-tab-appearance.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const wpCalls = [];
  const wpHost = doc.createElement('div');
  const wpState = { config: { enabled: true, slots: { dark: {}, light: {} }, library: { recent: [], favorites: [] } } };
  const wpCtx = {
    doc, win: sandbox, lang: 'zh-CN',
    el: bridges.createEl(doc),
    t: (k) => k,
    state: { config: { language: 'zh-CN' }, resolvedTheme: 'dark', activeSubtab: 'gallery', wallpaper: wpState },
    callWallpaper: async (action, payload) => { wpCalls.push({ action, payload }); return { ok: true }; },
    refresh: () => {},
    toast: () => {},
  };
  sandbox.__agPrismDockModules.wallpaper.render(wpHost, wpCtx);

  const pathInp = wpHost.querySelector('[data-testid="prism-wp-local-path"]');
  pathInp.value = 'D:/wallpapers/test.jpg';
  pathInp.dispatchEvent({ type: 'keydown', key: 'Enter', isComposing: true });
  pathInp.dispatchEvent({ type: 'keydown', key: 'Enter', keyCode: 229 });
  assert.equal(wpCalls.length, 0, 'IME Enter in path input must not submit');
  pathInp.dispatchEvent({ type: 'keydown', key: 'Enter', isComposing: false, keyCode: 13 });
  assert.equal(wpCalls.filter((c) => c.action === 'save-config').length, 1, 'plain Enter in path input must submit');

  const steamInp = wpHost.querySelector('[data-testid="prism-wp-steam-root"]');
  steamInp.value = 'D:/Steam/workshop/content/431960';
  steamInp.dispatchEvent({ type: 'keydown', key: 'Enter', isComposing: true });
  steamInp.dispatchEvent({ type: 'keydown', key: 'Enter', keyCode: 229 });
  assert.equal(wpCalls.filter((c) => c.action === 'authorize-steam').length, 0, 'IME Enter in Steam input must not submit');
  steamInp.dispatchEvent({ type: 'keydown', key: 'Enter', isComposing: false, keyCode: 13 });
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(wpCalls.filter((c) => c.action === 'authorize-steam').length, 1, 'plain Enter in Steam input must trigger authorize-steam');

  const appPatches = [];
  const appHost = doc.createElement('div');
  const appCtx = {
    doc, win: sandbox, lang: 'zh-CN',
    el: bridges.createEl(doc),
    t: (k) => k,
    state: { config: { language: 'zh-CN', chatFont: 'custom', codeFont: 'custom', chatFontCustom: '', codeFontCustom: '' }, resolvedTheme: 'dark' },
    patchConfig: (p) => { appPatches.push({ ...p }); return Promise.resolve({ ok: true }); },
    toast: () => {},
    refresh: () => {},
  };
  sandbox.__agPrismDockModules.appearance.render(appHost, appCtx);
  for (const [key, val] of [['chatFontCustom', 'Noto Sans SC'], ['codeFontCustom', 'JetBrains Mono']]) {
    const inp = appHost.querySelector(`[data-testid="prism-dock-${key}-input"]`);
    assert.ok(inp, `${key} input must render`);
    inp.value = val;
    const before = appPatches.length;
    inp.dispatchEvent({ type: 'keydown', key: 'Enter', isComposing: true });
    inp.dispatchEvent({ type: 'keydown', key: 'Enter', keyCode: 229 });
    assert.equal(appPatches.length, before, `IME Enter in ${key} must not commit`);
    inp.dispatchEvent({ type: 'keydown', key: 'Enter', isComposing: false, keyCode: 13 });
    assert.equal(appPatches.length, before + 1, `plain Enter in ${key} must commit`);
    assert.deepEqual(appPatches.at(-1), { [key]: val });
  }
});

test('12. Wave O Dock dark stage lock without themeOverride mutation + wallpaper tab single-slot + sticky header shield + 18px dock trigger icon', () => {
  const listeners = new Map();
  let curTheme = 'light';
  const wpCalls = [];
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery.js',
    'dock-tab-wallpaper.js',
    'dock-host-trigger.js',
    'dock-shell.js',
  ], {
    navigator: { language: 'zh-CN' },
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    __agPrismWallpaperCall(raw) {
      wpCalls.push(JSON.parse(raw));
      return Promise.resolve({ ok: true });
    },
  });
  doc.documentElement.setAttribute('data-ag-cs-theme', 'dark');
  doc.documentElement.setAttribute('data-ag-cs-theme-override', 'light');
  doc.documentElement.setAttribute('data-ag-prism-wallpaper', 'on');

  const dock = sandbox.__agPrismDock;
  dock.sync({ themeOverride: 'light' });
  dock.open({ tab: 'wallpaper' });
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  assert.equal(hostEl.getAttribute('data-theme'), 'light', 'wallpaper active must respect themeOverride="light" instead of forcing dark');
  assert.equal(dock.getState().config.themeOverride, 'light', 'wallpaper active must preserve themeOverride="light"');
  assert.equal(hostEl.querySelector('[data-testid="prism-wp-current-strip"]')?.getAttribute('data-slot'), 'dark', 'single-slot wallpaper must use dark slot');

  // Clicking Dock header theme button while wallpaper active toggles theme without pausing wallpaper
  const themeBtn = hostEl.querySelector('[data-dock-action="theme"]');
  assert.ok(themeBtn, 'dock header theme button must exist');
  themeBtn.click();
  assert.equal(wpCalls.some((c) => c.action === 'save-config' && c.payload?.enabled === false), false, 'clicking Dock theme button while wallpaper is on must NOT pause wallpaper');
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-wallpaper'), 'on');
  assert.equal(hostEl.getAttribute('data-theme'), 'dark', 'after toggling from light Dock must switch to dark theme');
  assert.equal(hostEl.querySelector('[data-testid="prism-wp-current-strip"]')?.getAttribute('data-slot'), 'dark', 'single-slot wallpaper must remain on dark slot');

  // Switching back to light preserves wallpaper and updates Dock theme to light
  for (const fn of listeners.get('ag-prism-theme-switch') || []) {
    fn({ detail: { mode: 'light', resolvedTheme: 'light' } });
  }
  assert.equal(hostEl.getAttribute('data-theme'), 'light', 'switching back to light must reflect light Dock presentation while wallpaper stays on');
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-wallpaper'), 'on');
  assert.equal(dock.getState().config.themeOverride, 'light');
  dock.destroy();

  // 3) CSS sticky shield & Wave F 18px optically aligned dock trigger icon contract
  const compCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-components.css'), 'utf8');
  const shellPath = path.join(DOCK_DIR, 'dock-shell.js');
  const shellSrc = fs.readFileSync(shellPath, 'utf8');
  const trigPath = path.join(DOCK_DIR, 'dock-host-trigger.js');
  const trigSrc = fs.readFileSync(trigPath, 'utf8');
  const wpSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-tab-wallpaper.js'), 'utf8');
  assertCssHygiene(compCss, 'dock-components.css');
  assert.match(compCss, /\.wp-sticky-card\s*\{[^}]*position:\s*sticky;[^}]*top:\s*0;[^}]*z-index:\s*6;[^}]*background:\s*linear-gradient\(var\(--group-bg\),\s*var\(--group-bg\)\),\s*var\(--dock-solid\);/, 'dock-components.css must define opaque .wp-sticky-card at z-index 6');
  assert.match(compCss, /\.wp-sticky-card::before\s*\{[^}]*left:\s*-16px;[^}]*right:\s*-16px;[^}]*top:\s*-14px;[^}]*bottom:\s*-10px;[^}]*var\(--dock-solid\)[^}]*z-index:\s*-2;/, 'dock-components.css must define full-height .wp-sticky-card::before opaque shield');
  assert.ok(trigSrc.includes("ic('prism',18)"), 'dock-host-trigger.js must render 18px prism icon in titlebar trigger');
  assert.ok(trigSrc.includes("prism:'M12 4.2L3.2 19.8h17.6L12 4.2z|M12 4.2v15.6|M7.6 12h8.8'"), 'dock-host-trigger.js ICONS.prism must use y=4.2..19.8 optical alignment path');
  assert.match(shellSrc, /& svg\{width:18px;height:18px;[^}]*stroke-width:1\.8;/, 'dock-shell.js TRIG_CSS must use 18x18 SVG with 1.8 stroke-width');
  assert.ok(Buffer.byteLength(shellSrc, 'utf8') <= 40960, 'dock-shell.js must remain <= 40,960 B after dock-host-trigger split');
  assert.ok(shellSrc.trimEnd().split('\n').length <= 800, 'dock-shell.js must remain <= 800 lines');
  assert.ok(Buffer.byteLength(trigSrc, 'utf8') <= 40960, 'dock-host-trigger.js must remain <= 40,960 B');
  assert.ok(trigSrc.trimEnd().split('\n').length <= 800, 'dock-host-trigger.js must remain <= 800 lines');
  assert.match(wpSrc, /zIndex:\s*['"]6['"]/, 'dock-tab-wallpaper.js must align inline sticky zIndex to 6');

  // 4) Live mounted titlebar trigger SVG attributes check (viewBox 0 0 24 24, 18x18)
  const bar = doc.createElement('div');
  bar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  doc.body.appendChild(bar);
  const dock2 = sandbox.__agPrismDock.createDockShell({ window: sandbox, document: doc });
  const trigBtn = bar.querySelector('[data-testid="ag-prism-dock-trigger"]');
  const trigSvg = trigBtn?.querySelector('svg');
  assert.ok(trigSvg, 'titlebar trigger must mount an SVG inside pane-titlebar-toolbar');
  assert.equal(trigSvg.getAttribute('viewBox'), '0 0 24 24');
  assert.equal(trigSvg.getAttribute('width'), '18');
  assert.equal(trigSvg.getAttribute('height'), '18');
  dock2.destroy();
});

test('13. Wallpaper tab auto-scans authorized unscanned Steam library once, renders cards in-place, and selects card when disabled', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery.js',
    'dock-tab-wallpaper.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const store = sandbox.__agPrismDockStore;
  const wpCalls = [];
  const steamItems = [
    { id: '2860663011', title: 'Auto Scene 1', type: 'scene', hasPreview: true },
    { id: '2999888777', title: 'Auto Video 2', type: 'video', playable: true, hasPreview: true },
  ];
  const state = {
    config: { language: 'zh-CN' },
    resolvedTheme: 'dark',
    activeSubtab: 'gallery',
  };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'zh-CN',
    store,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    callWallpaper: async (action, payload) => {
      wpCalls.push({ action, payload });
      if (action === 'get-state') {
        return {
          ok: true,
          studioBaseUrl: 'http://127.0.0.1:4567',
          studioToken: 'tok-auto',
          serverRunning: true,
          diagnostics: { serverRunning: true },
          config: { enabled: false, syncLightDarkSlot: false, slots: { dark: {}, light: {} }, library: { recent: [], favorites: [] } },
          steam: { authorized: true, authorizedRoot: 'D:/Steam/workshop/content/431960', scanned: false, items: [] },
        };
      }
      if (action === 'scan-steam') {
        return { ok: true, root: 'D:/Steam/workshop/content/431960', items: steamItems, stats: { total: 2, video: 1, scene: 1, web: 0, filtered: 0 } };
      }
      return { ok: true };
    },
    refresh: () => {},
    toast: () => {},
  };

  const host = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(wpCalls.filter((c) => c.action === 'get-state').length, 1, 'hydrateOnce must fetch get-state');
  assert.equal(wpCalls.filter((c) => c.action === 'scan-steam').length, 1, 'authorized && !scanned must auto-trigger scan-steam once');
  const steamGrid = host.querySelector('[data-testid="prism-wp-steam-grid"]');
  assert.ok(steamGrid, 'Steam gallery grid must render in-place after auto scan-steam');
  assert.ok(host.querySelector('[data-testid="prism-wp-steam-item-2860663011"]'), 'Steam item 2860663011 card must render in-place');
  assert.ok(host.querySelector('[data-testid="prism-wp-steam-item-2999888777"]'), 'Steam item 2999888777 card must render in-place');
  assert.equal(store.getState().wallpaper.steam?.scanned, true, 'dock-store wallpaper.steam.scanned must update to true');
  assert.equal(store.getState().wallpaper.steam?.items?.length, 2, 'dock-store wallpaper.steam.items must populate');

  // Re-rendering must NOT trigger duplicate scan-steam
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(wpCalls.filter((c) => c.action === 'scan-steam').length, 1, 're-render must not duplicate scan-steam');

  // Clicking a Steam card while wallpaper is disabled must call select-steam with autoEnable: true
  host.querySelector('[data-testid="prism-wp-steam-item-2860663011"]')?.click();
  await new Promise((r) => setTimeout(r, 0));
  const selCall = wpCalls.find((c) => c.action === 'select-steam');
  assert.ok(selCall, 'clicking Steam card while disabled must invoke select-steam');
  assert.equal(selCall.payload.autoEnable, true);
  assert.equal(selCall.payload.workshopId, '2860663011');
});

test('14. v1.1.0 Four Zeros monochrome tokens: dock-tokens.css bridges --ag-prism-* neutral charcoal, keeps 1px top prism spine, and removes colored rail glow', () => {
  const tokensCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-tokens.css'), 'utf8');
  const layoutCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-layout.css'), 'utf8');
  assertCssHygiene(tokensCss, 'dock-tokens.css');
  assertCssHygiene(layoutCss, 'dock-layout.css');

  const extractBlock = (css, selector) => {
    const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
    assert.ok(m, `Expected CSS block for ${selector}`);
    return m[1];
  };

  // Base :host bridges L1 neutral charcoal --ag-prism-* and enforces Four Zeros (0 colored glow, 0 blue boxes)
  const hostBlock = extractBlock(tokensCss, ':host');
  assert.match(hostBlock, /--rail-bg:\s*var\(--ag-prism-bg-canvas,\s*#0e0e11\);/, ':host must bridge --rail-bg to L1 neutral charcoal');
  assert.match(hostBlock, /--dock-bg:\s*var\(--ag-prism-bg-elevated,\s*#131418eb\);/, ':host must bridge --dock-bg to L1 elevated');
  assert.match(hostBlock, /--group-bg:\s*var\(--ag-prism-bg-card,\s*#15161be0\);/, ':host must bridge --group-bg to L1 card');
  assert.match(hostBlock, /--prism-blade:\s*var\(--rail-blade\);/, ':host must use neutral monochrome rail blade');
  assert.match(hostBlock, /--prism-blade-glow:\s*transparent;/, ':host must enforce 0 colored glow on rail blade');
  assert.match(hostBlock, /--prism-top-sheen:\s*linear-gradient\(/, ':host must keep restrained 1px top prism spine');
  assert.match(hostBlock, /--sheen-opacity:\s*0\.36;/, 'dark top prism spine opacity must stay restrained at 0.34-0.38');
  assert.equal(/oklch\([^)]*\b260\b/.test(tokensCss), false, 'dock-tokens.css must eliminate legacy hue-260 blue-grey');

  // Light base preserves crisp 0.55 top prism spine & neutral monochrome rail blade
  const lightBody = extractBlock(tokensCss, ':host([data-theme="light"])');
  assert.match(lightBody, /--sheen-opacity:\s*0\.55;/, 'light top prism spine opacity must stay at 0.55');
  assert.match(lightBody, /--prism-blade-glow:\s*transparent;/, 'light rail blade must keep 0 colored glow');

  // Layout pseudo-elements consume --prism-top-sheen and neutral --rail-blade with 0 box-shadow glow
  const topSheenRule = extractBlock(layoutCss, '.prism-dock::before');
  assert.match(topSheenRule, /background:\s*var\(--prism-top-sheen\);/, '.prism-dock::before must consume --prism-top-sheen');
  assert.match(topSheenRule, /opacity:\s*var\(--sheen-opacity\);/, '.prism-dock::before must consume --sheen-opacity');

  const railBladeRule = extractBlock(layoutCss, '.rail-btn.is-active::before');
  assert.match(railBladeRule, /background:\s*var\(--rail-blade\);/, '.rail-btn.is-active::before must consume neutral --rail-blade');
  assert.equal(railBladeRule.includes('box-shadow:'), false, '.rail-btn.is-active::before must have 0 colored glow box-shadow');
});

test('15. Wave M dual-zone gallery IA: Zone 1 light media & Zone 2 >65 scenes without 60-cap truncation, plus unsupported Steam web cards', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery.js',
    'dock-tab-wallpaper.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const wpCalls = [];
  const toasts = [];
  const steamItems = [];
  for (let i = 1; i <= 66; i += 1) {
    steamItems.push({ id: `v${i}`, title: `Light Video ${i}`, type: i % 2 === 0 ? 'video' : 'image', playable: i % 2 === 0, hasPreview: true });
  }
  for (let i = 1; i <= 67; i += 1) {
    steamItems.push({ id: `s${i}`, title: `Engine Scene ${i}`, type: 'scene', hasPreview: true });
  }
  steamItems.push({ id: 'w9001', title: 'Clock Web Wallpaper', type: 'web', hasPreview: true });

  const state = {
    config: { language: 'zh-CN' },
    resolvedTheme: 'dark',
    activeSubtab: 'gallery',
    wallpaper: {
      enabled: true,
      syncLightDarkSlot: false,
      studioBaseUrl: 'http://127.0.0.1:4567',
      studioToken: 'tok-m',
      config: {
        enabled: true,
        syncLightDarkSlot: false,
        slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } }, light: {} },
        library: { recent: [], favorites: [] },
      },
      steam: {
        authorized: true,
        authorizedRoot: 'D:/Steam/workshop/content/431960',
        scanned: true,
        items: steamItems,
      },
    },
  };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'zh-CN',
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    callWallpaper: async (action, payload) => { wpCalls.push({ action, payload }); return { ok: true }; },
    toast: (msg, tone) => toasts.push({ msg, tone }),
    refresh: () => {},
  };

  const host = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);

  // Zone 1 hosts builtin worlds, local import, and ALL 66 Steam lightweight items (0 truncation)
  const zone1 = host.querySelector('[data-testid="prism-wp-zone-light"]');
  assert.ok(zone1, 'Zone 1 (lightweight) must render');
  assert.ok(zone1.querySelector('[data-testid="prism-wp-worlds-grid"]'), 'Zone 1 must include builtin worlds');
  assert.ok(zone1.querySelector('[data-testid="prism-wp-pick-btn"]'), 'Zone 1 must include local import');
  const lightGrid = zone1.querySelector('[data-testid="prism-wp-steam-light-grid"]');
  assert.ok(lightGrid, 'Zone 1 must render Steam lightweight media grid');
  assert.equal(lightGrid.querySelectorAll('.wp-card').length, 66, 'Zone 1 must render all 66 lightweight Steam items without 60-item cap');
  assert.ok(lightGrid.querySelector('[data-testid="prism-wp-steam-item-v66"]'), '66th lightweight Steam item must be present');

  // Zone 2 hosts ALL 67 Steam scene items (0 truncation) + unsupported web block at bottom
  const zone2 = host.querySelector('[data-testid="prism-wp-zone-engine"]');
  assert.ok(zone2, 'Zone 2 (Wallpaper Engine) must render');
  const sceneGrid = zone2.querySelector('[data-testid="prism-wp-steam-grid"]');
  assert.ok(sceneGrid, 'Zone 2 must render Steam scene grid');
  assert.equal(sceneGrid.querySelectorAll('.wp-card').length, 67, 'Zone 2 must render all 67 scene items without 60-item cap');
  assert.ok(sceneGrid.querySelector('[data-testid="prism-wp-steam-item-s67"]'), '67th scene item must be present');
  assert.equal(zone2.querySelector('[data-testid="prism-wp-steam-item-v1"]'), null, 'lightweight video items must NOT mix into Zone 2');

  // Steam web item renders in Zone 2 bottom block, explicitly marked unsupported & never mislabeled Image
  const webBlock = zone2.querySelector('[data-testid="prism-wp-steam-web-block"]');
  assert.ok(webBlock, 'Zone 2 must render Steam web unsupported block');
  const webCard = webBlock.querySelector('[data-testid="prism-wp-steam-item-w9001"]');
  assert.ok(webCard, 'Steam web card must render inside web block');
  assert.equal(webCard.classList.contains('is-unsupported'), true, 'web card must carry .is-unsupported');
  assert.equal(webCard.getAttribute('data-wp-unsupported'), 'web', 'web card must carry data-wp-unsupported="web"');
  assert.ok(webCard.textContent.includes('网页 · 暂不支持'), 'web card badge must explicitly say 网页 · 暂不支持');
  assert.equal(/图片|\bImage\b/.test(webCard.textContent), false, 'web card must NEVER be mislabeled as Image/图片');

  // Clicking web card must NOT call select-steam, only emit gentle warning toast
  webCard.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(wpCalls.filter((c) => c.action === 'select-steam').length, 0, 'clicking web card must not call select-steam');
  assert.ok(toasts.some((x) => x.tone === 'warn' && x.msg.includes('网页')), 'clicking web card must show gentle warning toast');

  // Clicking a lightweight Steam video card in Zone 1 immediately calls select-steam (no DLC required)
  lightGrid.querySelector('[data-testid="prism-wp-steam-item-v2"]').click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(wpCalls.filter((c) => c.action === 'select-steam' && c.payload?.workshopId === 'v2').length, 1);
  sandbox.__agPrismDockWpGallery?.disposeActive?.('test-cleanup');
});

test('16. Wave R Track 3: wallpaper tab incremental syncActiveSelection preserves .wp-card and <img> DOM nodes without rebuild', async () => {
  const wpCalls = [];
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery.js',
    'dock-tab-wallpaper.js',
  ], {
    navigator: { language: 'zh-CN' },
  });

  const bridges = sandbox.__agPrismDockBridges;
  const uiKit = sandbox.__agPrismDockUiKit;
  const store = sandbox.__agPrismDockStore;
  const state = {
    open: true,
    activeTab: 'wallpaper',
    activeSubtab: 'gallery',
    lang: 'zh-CN',
    config: { language: 'zh-CN' },
    wallpaper: {
      enabled: true,
      studioBaseUrl: 'http://127.0.0.1:4567',
      studioToken: 'tok-inc',
      masterAssets: {
        'obsidian-caustics': { beauty: 'http://127.0.0.1:4567/masters/caustics.jpg' },
        'daylight-blinds': { beauty: 'http://127.0.0.1:4567/masters/daylight-blinds.avif' },
      },
      config: {
        enabled: true,
        slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } }, light: {} },
        library: { recent: [], favorites: [] },
      },
      steam: { authorized: true, authorizedRoot: 'D:/Steam/431960', scanned: true, items: [{ id: 's1', title: 'Scene 1', type: 'scene', hasPreview: true }] },
    },
  };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'zh-CN',
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    store,
    uiKit,
    state,
    callWallpaper: async (action, payload) => {
      wpCalls.push({ action, payload });
      if (action === 'save-config' && payload?.source) {
        state.wallpaper.config.slots.dark.source = payload.source;
        state.wallpaper.slots = state.wallpaper.config.slots;
      }
      if (action === 'save-config' && payload?.enabled !== undefined) {
        state.wallpaper.config.enabled = !!payload.enabled;
        state.wallpaper.enabled = !!payload.enabled;
      }
      return { ok: true, config: state.wallpaper.config };
    },
    refresh: () => {},
  };

  const host = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);

  const stickyBefore = host.querySelector('[data-testid="prism-wp-sticky"]');
  assert.equal(stickyBefore.style.zIndex, '6', 'Mounted sticky card must align zIndex to 6');
  const cardCausticsBefore = host.querySelector('[data-testid="prism-wp-world-obsidian-caustics"]');
  const cardBlindsBefore = host.querySelector('[data-testid="prism-wp-world-daylight-blinds"]');
  const imgBlindsBefore = cardBlindsBefore.querySelector('img.wp-card-canvas');
  assert.ok(cardCausticsBefore && cardBlindsBefore && imgBlindsBefore, 'Builtin cards and <img> thumb must mount');
  assert.equal(cardCausticsBefore.classList.contains('is-selected'), true);
  assert.equal(cardBlindsBefore.getAttribute('aria-pressed'), 'false');

  // Switch selection to daylight-blinds: click triggers save-config + syncActiveSelection without tearing down DOM
  cardBlindsBefore.click();
  await new Promise((r) => setTimeout(r, 0));

  // Re-render with identical gallery topology signature must hit incremental fast path (0 DOM node replacement)
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);
  assert.strictEqual(host.querySelector('[data-testid="prism-wp-sticky"]'), stickyBefore, 'Sticky section must stay identical DOM node');
  assert.strictEqual(host.querySelector('[data-testid="prism-wp-world-obsidian-caustics"]'), cardCausticsBefore, '.wp-card node must be preserved across selection');
  assert.strictEqual(host.querySelector('[data-testid="prism-wp-world-daylight-blinds"]'), cardBlindsBefore, '.wp-card node must be preserved across selection');
  assert.strictEqual(cardBlindsBefore.querySelector('img.wp-card-canvas'), imgBlindsBefore, '<img> thumbnail node must NOT be destroyed/re-created on switch');
  assert.equal(cardCausticsBefore.classList.contains('is-selected'), false);
  assert.equal(cardCausticsBefore.getAttribute('aria-pressed'), 'false');
  assert.equal(cardBlindsBefore.classList.contains('is-selected'), true);
  assert.equal(cardBlindsBefore.getAttribute('aria-pressed'), 'true');

  // Toggle master off -> updates aria-checked & reset button in-place without rebuilding gallery cards
  const masterBtn = host.querySelector('[data-testid="prism-wp-master-enabled"]');
  const resetBtn = host.querySelector('.dock-reset-btn');
  assert.ok(resetBtn, 'Master reset button must mount');
  assert.equal(resetBtn.getAttribute('data-testid'), 'prism-dock-reset-wp.enabled');
  assert.equal(masterBtn.getAttribute('aria-checked'), 'true');
  assert.equal(resetBtn.hidden, false);
  masterBtn.click();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(masterBtn.getAttribute('aria-checked'), 'false');
  assert.equal(masterBtn.classList.contains('is-on'), false);
  assert.equal(resetBtn.hidden, true);
  assert.strictEqual(host.querySelector('[data-testid="prism-wp-world-daylight-blinds"]'), cardBlindsBefore);

  sandbox.__agPrismDockWpGallery?.disposeActive?.('test-cleanup');
});

test('17. Wave R Track 3: openDlcUninstallModal purgePrefs, 9-locale dlcUninstPurge hygiene, and pure-DOM humanError rendering', async () => {
  const dockCalls = [];
  const modalOpens = [];
  const toasts = [];
  let innerHtmlWrites = 0;

  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery.js',
    'dock-tab-wallpaper.js',
  ], {
    navigator: { language: 'zh-CN' },
  });

  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const n = origCreate(tag);
    Object.defineProperty(n, 'innerHTML', {
      configurable: true,
      get() { return ''; },
      set() { innerHtmlWrites += 1; },
    });
    return n;
  };

  const bridges = sandbox.__agPrismDockBridges;
  const uiKit = sandbox.__agPrismDockUiKit;
  const store = sandbox.__agPrismDockStore;
  const state = {
    open: true,
    activeTab: 'wallpaper',
    activeSubtab: 'gallery',
    lang: 'zh-CN',
    config: { language: 'zh-CN' },
    wallpaper: {
      enabled: true,
      studioBaseUrl: 'http://127.0.0.1:4567',
      studioToken: 'tok-dlc',
      config: { enabled: true, slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } }, light: {} }, library: { recent: [], favorites: [] } },
      steam: { authorized: true, authorizedRoot: 'D:/Steam/431960', scanned: true, items: [{ id: 's1', title: 'Scene 1', type: 'scene', hasPreview: true }] },
    },
  };
  let nextUninstResp = { ok: true };
  let nextInstallResp = {
    ok: false,
    humanError: { what: '下载源连接失败', why: '本地代理拒绝连接', action: '检查代理或导入离线 ZIP' },
  };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'zh-CN',
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    store,
    uiKit,
    state,
    toast: (msg, tone) => toasts.push({ msg, tone }),
    openModal: (cfg) => { modalOpens.push(cfg); return { close() {} }; },
    switchTab: () => {},
    refresh: () => {},
    callWallpaper: async () => ({ ok: true }),
    callDock: async (action, payload) => {
      dockCalls.push({ action, payload });
      if (action === 'dlc-status') return { ok: true, installed: false };
      if (action === 'dlc-uninstall') return nextUninstResp;
      if (action === 'dlc-install') return nextInstallResp;
      return { ok: true };
    },
  };

  const host = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);
  const gal = sandbox.__agPrismDockWpGallery;

  // 1) Uninstall modal default purgePrefs === false
  const br = {
    GOLDEN_WORLDS: [],
    state,
    tx: (c, k, fb) => ctx.t(k) || fb || k,
    mk: (c, t, a, ch) => { const n = ctx.el(t, a || {}); if (a?.class) n.className = a.class; if (Array.isArray(ch)) for (const x of ch) if (x && typeof x === 'object') n.appendChild(x); return n; },
    clearNode: (e) => { while (e?.firstChild) e.removeChild(e.firstChild); },
    baseName: (p) => String(p || '').split(/[/\\]/).pop() || '',
    normPath: (p) => String(p || '').trim().replace(/\\/g, '/').toLowerCase(),
    buildThumbUrl: () => '',
    getWp: () => ({ wp: state.wallpaper, cfg: state.wallpaper.config }),
    getSlotCfg: (c) => c.slots.dark,
    onDlcStateChanged: () => {},
  };
  gal.openDlcUninstallModal(ctx, br);
  assert.equal(modalOpens.length, 1);
  const cb1 = modalOpens[0].content.querySelector('[data-testid="prism-wp-dlc-purge-prefs"]');
  assert.ok(cb1, 'openDlcUninstallModal must render purgePrefs checkbox');
  assert.equal(cb1.checked, false, 'purgePrefs checkbox must default to unchecked');
  assert.equal(await modalOpens[0].onConfirm(), true);
  assert.deepEqual({ ...(dockCalls.find((x) => x.action === 'dlc-uninstall')?.payload) }, {
    packId: 'wallpaper-scene-engine',
    id: 'wallpaper-scene-engine',
    purgePrefs: false,
  });

  // 2) Checked purgePrefs=true + humanError { what, why, action } pure-DOM failure banner
  dockCalls.length = 0;
  nextUninstResp = {
    ok: false,
    humanError: { what: '卸载未完成', why: '场景扩展目录被占用', action: '先停止活跃场景后重试' },
  };
  gal.openDlcUninstallModal(ctx, br);
  const m2 = modalOpens[1];
  const cb2 = m2.content.querySelector('[data-testid="prism-wp-dlc-purge-prefs"]');
  cb2.checked = true;
  assert.equal(await m2.onConfirm(), false, 'Failed dlc-uninstall must return false to keep modal open');
  assert.equal(dockCalls[0].payload.purgePrefs, true, 'purgePrefs=true must pass through to callDock');
  const errBox = m2.content.querySelector('.dock-form-error');
  assert.equal(errBox.querySelector('.err-what')?.textContent, '卸载未完成');
  assert.equal(errBox.querySelector('.err-why')?.textContent, '场景扩展目录被占用');
  assert.equal(errBox.querySelector('.err-action')?.textContent, '先停止活跃场景后重试');

  // 3) Install banner failure humanError rendering in Zone 2
  const instBtn = host.querySelector('[data-testid="prism-wp-scene-dlc-install"]');
  assert.ok(instBtn);
  instBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  const dlcErr = host.querySelector('[data-testid="prism-wp-dlc-error"]');
  assert.ok(dlcErr, 'Failed dlc-install must render pure-DOM humanError block');
  assert.equal(dlcErr.querySelector('.err-what')?.textContent, '下载源连接失败');
  assert.equal(dlcErr.querySelector('.err-why')?.textContent, '本地代理拒绝连接');
  assert.equal(dlcErr.querySelector('.err-action')?.textContent, '检查代理或导入离线 ZIP');
  assert.equal(innerHtmlWrites, 0, 'Must have 0 innerHTML writes across humanError and modal DOM');

  // 4) Verify 9-locale dlcUninstPurge completeness & hygiene in dock-wp-gallery.js
  const galSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-wp-gallery.js'), 'utf8');
  const CANON9 = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
  const NON_CJK = ['en', 'ko', 'es', 'fr', 'de', 'tr'];
  assert.ok(galSrc.includes('同时清除个人场景调参偏好'), 'zh-CN dlcUninstPurge copy must match spec');
  assert.ok(galSrc.includes('同時清除個人場景調參偏好'), 'zh-TW dlcUninstPurge copy must match spec');
  for (const loc of CANON9) {
    const m = galSrc.match(new RegExp(`['"]?${loc}['"]?\\s*:\\s*'((?:\\\\.|[^'\\\\])*)'`));
    assert.ok(m, `Missing locale row for ${loc} in dock-wp-gallery.js`);
    const cols = m[1].replace(/\\'/g, "'").split('|');
    assert.equal(cols.length, 35, `Locale row ${loc} must match 35 pipe-delimited keys`);
    const purgeText = cols[29];
    assert.ok(purgeText && purgeText.trim().length > 0, `${loc} dlcUninstPurge must be non-empty`);
    if (NON_CJK.includes(loc)) {
      assert.equal(/[\u3400-\u9FFF\uF900-\uFAFF]/.test(purgeText), false, `CJK Hanzi leaked in ${loc} dlcUninstPurge`);
    }
    assert.equal(/octopath|八方旅人/i.test(m[1]), false, `Forbidden game term found in ${loc}`);
  }

  sandbox.__agPrismDockWpGallery?.disposeActive?.('test-cleanup');
});

test('18. F1 v2.1 UI/UX: resize handle width persistence, 9-locale seg reflow, undo-first module tree & shuttle', async () => {
  const dockCalls = [];
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-appearance.js',
    'dock-tab-workspace.js',
    'dock-tab-system-modules.js',
    'dock-tab-system-about.js',
    'dock-tab-system.js',
    'dock-host-trigger.js',
    'dock-shell.js',
  ], {
    navigator: { language: 'zh-CN' },
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    removeEventListener() {},
    __agPrismDockCall(raw) {
      const req = JSON.parse(raw);
      dockCalls.push(req);
      if (req.action === 'dock-set-width') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, dockWidthPx: req.payload.widthPx, config: { features: { dockWidthPx: req.payload.widthPx } } });
      } else if (req.action === 'modules-catalog') {
        sandbox.__agPrismDockResolve?.(req.id, {
          ok: true,
          modules: [
            { id: 'wallpaper', group: 'standalone', enabled: false, tags: ['zero', 'gpu'], attachedDlcs: [{ id: 'wallpaper-scene-engine', parentModule: 'wallpaper', installed: true, enabled: false, sleeping: true, sizeBytes: 26214400 }] },
            { id: 'telemetry', group: 'embedded', enabled: true, tags: ['dom'], attachedDlcs: [] },
          ],
        });
      } else if (req.action === 'dlc-state') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, showDownloadableContent: false, installed: [{ id: 'wallpaper-scene-engine', installed: true, sleeping: true }], packs: [{ id: 'wallpaper-scene-engine', installed: true, sleeping: true }, { id: 'periodic-keyboard-3d', installed: false }] });
      } else if (req.action === 'dlc-set-enabled') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, id: req.payload.packId, autoEnabledParent: 'wallpaper', config: { hiddenDockTabs: '' } });
      } else {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true });
      }
    },
  });

  const compCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-components.css'), 'utf8');
  assert.ok(compCss.includes('@container dock-main (max-width: 440px)'), 'dock-components.css must include @container dock-main narrow reflow rule');
  assert.ok(compCss.includes('.dock-human-error') && compCss.includes('.prism-shuttle-pulse'), 'dock-components.css must style humanError and shuttle pulse');

  const dock = sandbox.__agPrismDock;
  dock.open({ tab: 'appearance' });
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const shadow = hostEl.shadowRoot || hostEl;
  assert.ok(shadow.querySelector('.dock-resize-handle'), 'Dock must mount .dock-resize-handle');

  assert.equal(typeof sandbox.__agPrismDockShuttle?.open, 'function', '__agPrismDockShuttle.open must exist');
  sandbox.__agPrismDockShuttle.open({ tab: 'workspace', subTab: 'models', fieldId: 'effortMemory' });
  assert.equal(dock.getState().activeTab, 'workspace');
  assert.equal(dock.getState().activeSubtab, 'models');
  const modPanel = shadow.querySelector('[data-ws-subtab="models"]');
  assert.ok(modPanel && !modPanel.hidden, 'shuttle must activate workspace models subtab');

  dock.switchTab('system', 'modules');
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(dockCalls.some((c) => c.action === 'modules-catalog' || c.action === 'dlc-state'), 'Modules tab must query catalog/DLC state');

  const errCard = sandbox.__agPrismDockUiKit.createHumanErrorCard(
    { doc, win: sandbox, el: sandbox.__agPrismDockBridges.createEl(doc), bridges: sandbox.__agPrismDockBridges, state: { lang: 'zh-CN' } },
    { humanError: { code: 'auth_invalid', what: '认证失败', why: 'API Key 无效', action: '请检查密钥', actionId: 'review-key' } }
  );
  assert.equal(errCard.querySelector('.err-what')?.textContent, '认证失败');
  assert.equal(errCard.querySelector('.err-why')?.textContent, 'API Key 无效');
  assert.equal(errCard.querySelector('.err-action')?.textContent, '请检查密钥');
  assert.ok(errCard.querySelector('[data-error-action="review-key"]'), 'human error card must render action button');
  dock.destroy();
});

test('19. F2 Item 4: Wallpaper 3 flat subtabs (conditional Scene), local search + source pills + clear, remove-recent 6s Undo, light-slot optics reset & showDownloadableContent gate', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery-filter.js',
    'dock-wp-gallery.js',
    'dock-we-props.js',
    'dock-tab-wallpaper.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const wpCalls = [];
  const dockCalls = [];
  const toasts = [];
  const state = {
    open: true,
    activeTab: 'wallpaper',
    activeSubtab: 'gallery',
    lang: 'zh-CN',
    resolvedTheme: 'light',
    config: { language: 'zh-CN', showDownloadableContent: false },
    wallpaper: {
      enabled: true,
      syncLightDarkSlot: false,
      studioBaseUrl: 'http://127.0.0.1:4567',
      studioToken: 'tok-f2',
      config: {
        enabled: true,
        syncLightDarkSlot: false,
        showDownloadableContent: false,
        slots: {
          dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' }, blurPx: 10, exposure: 0.48 },
        },
        library: {
          recent: [{ id: 'rec-1', name: 'Sunset Local.jpg', path: 'D:/wp/sunset.jpg', kind: 'image' }],
          favorites: ['builtin:daylight-blinds'],
        },
      },
      steam: {
        authorized: true,
        authorizedRoot: 'D:/Steam/431960',
        scanned: true,
        items: [
          { id: 'v101', title: 'Ocean Wave Video', type: 'video', playable: true, hasPreview: true },
          { id: 's202', title: 'Cyber City Scene', type: 'scene', hasPreview: true },
        ],
      },
    },
  };
  let subtabSeen = 'gallery';
  const ctx = {
    doc,
    win: sandbox,
    lang: 'zh-CN',
    store: sandbox.__agPrismDockStore,
    uiKit: sandbox.__agPrismDockUiKit,
    bridges,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    onSubtabChange: (s) => { subtabSeen = s; state.activeSubtab = s; },
    toast: (msg, opts) => toasts.push({ msg, opts }),
    showHumanError: (err, o) => bridges.showHumanError(err, { ctx, ...o }),
    disableModuleWithUndo: (o) => bridges.disableModuleWithUndo({ ctx, ...o }),
    refresh: () => {},
    switchTab: () => {},
    callDock: async (action, payload) => {
      dockCalls.push({ action, payload });
      if (action === 'dlc-state') return { ok: true, installed: [], packs: [{ id: 'wallpaper-scene-engine', installed: false }] };
      if (action === 'module-disable') return { ok: true, moduleId: payload.moduleId, undoToken: 'undo-wp-1', config: { hiddenDockTabs: 'wallpaper' } };
      if (action === 'module-undo') return { ok: true, moduleId: 'wallpaper', enabled: true, config: { hiddenDockTabs: '' } };
      return { ok: true };
    },
    callWallpaper: async (action, payload) => {
      wpCalls.push({ action, payload });
      if (action === 'remove-recent') return { ok: true, id: payload.id, removed: true, undoToken: 'undo-rec-1', recent: [] };
      if (action === 'restore-recent') return { ok: true, restored: true, id: 'rec-1', recent: state.wallpaper.config.library.recent };
      if (action === 'reset-optics-field') return { ok: true, config: state.wallpaper.config };
      return { ok: true, config: state.wallpaper.config };
    },
  };

  const host = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(host.querySelector('[data-testid="prism-wp-current-strip"]')?.getAttribute('data-slot'), 'dark');
  assert.equal(host.querySelector('[data-testid="prism-wp-subtab-scene"]'), null, 'Scene subtab must stay hidden for non-scene wallpaper');
  assert.equal(host.querySelector('[data-testid="prism-wp-dlc-strip"]'), null, 'showDownloadableContent=false must suppress promo DLC strip in Gallery');

  const searchInp = host.querySelector('[data-testid="prism-wp-gallery-search"]');
  assert.ok(searchInp, 'Gallery local search input must render');
  searchInp.value = 'Ocean Wave';
  searchInp.dispatchEvent({ type: 'input', target: searchInp });
  assert.equal(host.querySelector('[data-testid="prism-wp-steam-item-v101"]').hidden, false);
  assert.equal(host.querySelector('[data-testid="prism-wp-world-obsidian-caustics"]').hidden, true);

  searchInp.value = 'NoSuchWallpaperXYZ';
  searchInp.dispatchEvent({ type: 'input', target: searchInp });
  const clearBtn = host.querySelector('[data-testid="prism-wp-filter-clear"]');
  assert.ok(clearBtn, 'Zero-result filter must render Clear Filters button');
  clearBtn.click();
  assert.equal(searchInp.value, '', 'Clear Filters must reset search query');
  assert.equal(host.querySelector('[data-testid="prism-wp-world-obsidian-caustics"]').hidden, false);

  host.querySelector('[data-testid="prism-wp-filter-fav"]').click();
  assert.equal(host.querySelector('[data-testid="prism-wp-world-daylight-blinds"]').hidden, false);
  assert.equal(host.querySelector('[data-testid="prism-wp-world-obsidian-caustics"]').hidden, true);
  host.querySelector('[data-testid="prism-wp-filter-all"]').click();

  const rmBtn = host.querySelector('[data-testid="prism-wp-remove-recent-rec-1"]');
  assert.ok(rmBtn, 'Recent card remove button must render');
  rmBtn.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(wpCalls.some((c) => c.action === 'remove-recent' && c.payload.id === 'rec-1'));
  const recToast = toasts.find((t) => Array.isArray(t.opts?.actions) && t.opts.durationMs === 6000);
  assert.ok(recToast, 'remove-recent must emit 6s Undo Toast');
  await recToast.opts.actions[0].onClick();
  assert.ok(wpCalls.some((c) => c.action === 'restore-recent' && c.payload.undoToken === 'undo-rec-1'));

  host.querySelector('[data-testid="prism-wp-subtab-optics"]').click();
  const blurReset = host.querySelectorAll('button').find((b) => b.getAttribute('data-reset-key') === 'wp.blurPx');
  assert.ok(blurReset && !blurReset.hidden, 'single-slot modified blurPx=10 must show reset glyph');
  blurReset.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(wpCalls.some((c) => c.action === 'reset-optics-field' && c.payload.field === 'blurPx' && c.payload.slotKey === 'dark'));

  state.wallpaper.config.slots.dark.source = { kind: 'steam', steamId: 's202' };
  state.activeSubtab = 'scene';
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);
  assert.ok(host.querySelector('[data-testid="prism-wp-subtab-scene"]'), 'Scene subtab must appear when scene wallpaper is active');
  assert.ok(host.querySelector('[data-testid="prism-wp-scene-dlc-hidden"]'), 'Scene tab must show gentle hidden-DLC hint when showDownloadableContent=false');
  assert.ok(host.querySelector('[data-testid="prism-wp-scene-zip-input"]'), 'Scene tab must still allow offline ZIP import');

  state.wallpaper.config.slots.dark.source = { kind: 'builtin', builtinId: 'obsidian-caustics' };
  sandbox.__agPrismDockModules.wallpaper.render(host, ctx);
  assert.equal(subtabSeen, 'gallery', 'Switching active wallpaper to non-scene must auto-fallback from Scene to Gallery');
  assert.equal(host.querySelector('[data-testid="prism-wp-subtab-scene"]'), null);

  host.querySelector('[data-testid="prism-wp-disable-btn"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(dockCalls.some((c) => c.action === 'module-disable' && c.payload.moduleId === 'wallpaper'));
  sandbox.__agPrismDockWpGallery?.disposeActive?.('test-cleanup');
});

test('20. F2 Item 5: Workspace 3 scenario subtabs, smooth .ws-subparams collapse, sleeping 3D DLC wake & search subTab/fieldId parity', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-workspace.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const dockCalls = [];
  const state = {
    lang: 'zh-CN',
    activeSubtab: 'telemetry',
    dlcState: {
      packs: [{ id: 'periodic-keyboard-3d', installed: true, enabled: false, sleeping: true }],
      installed: [{ id: 'periodic-keyboard-3d', installed: true, enabled: false, sleeping: true }],
    },
    config: {
      language: 'zh-CN',
      showDownloadableContent: false,
      telemetryModule: 'auto',
      telemetryQuotaMode: 'compact',
      periodicModelPicker: 'standard',
      effortSliderModule: 'auto',
      effortMemory: 'on',
      sidebarRestyle: true,
      sidebarCompact: false,
      projectPartitions: 'on',
      omniModule: 'on',
      linkTarget: 'builtin',
      sidebarStudio: 'on',
    },
  };
  const ctx = {
    doc, win: sandbox, lang: 'zh-CN',
    uiKit: sandbox.__agPrismDockUiKit,
    bridges,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    onSubtabChange: (s) => { state.activeSubtab = s; },
    patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
    callDock: async (action, payload) => { dockCalls.push({ action, payload }); return { ok: true }; },
    toast: () => {},
  };

  const host = doc.createElement('div');
  sandbox.__agPrismDockModules.workspace.render(host, ctx);

  const bTel = host.querySelector('[data-testid="prism-ws-subtab-telemetry"]');
  const bMod = host.querySelector('[data-testid="prism-ws-subtab-models"]');
  const bSide = host.querySelector('[data-testid="prism-ws-subtab-sidebar"]');
  assert.ok(bTel && bMod && bSide, 'Workspace must render 3 scenario subtabs');
  assert.equal(host.querySelector('[data-ws-subtab="telemetry"]').hidden, false);
  assert.equal(host.querySelector('[data-ws-subtab="models"]').hidden, true);
  assert.equal(host.querySelector('[data-ws-subtab="sidebar"]').hidden, true);

  host.querySelector('[data-prism-key="telemetryModule"]').querySelector('[data-value="off"]').click();
  assert.equal(host.querySelector('[data-ws-subparams="telemetry"]').getAttribute('data-collapsed'), '1');

  bMod.click();
  assert.equal(host.querySelector('[data-ws-subtab="models"]').hidden, false);
  const wakeBtn = host.querySelector('[data-prism-action="dlc-wake"]');
  assert.ok(wakeBtn, 'Sleeping installed 3D DLC must expose Wake button even when showDownloadableContent=false');
  wakeBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(dockCalls.some((c) => c.action === 'dlc-set-enabled' && c.payload.packId === 'periodic-keyboard-3d' && c.payload.enabled === true));

  // P1-B7: turning effortSliderModule='off' while periodicModelPicker='keyboard3d' must keep effortMemory unlocked
  host.querySelector('[data-prism-key="effortSliderModule"]').querySelector('[data-value="off"]').click();
  assert.equal(host.querySelector('[data-ws-subparams="effortSliderModule"]').getAttribute('data-collapsed'), '0');
  assert.equal(
    sandbox.__agPrismDockModules.workspace.getSearchItems(ctx).find((i) => i.key === 'effortMemory')?.disabled,
    false,
    'effortMemory search item must stay enabled while periodicModelPicker is active'
  );
  // Only collapses/disables when BOTH effortSliderModule==='off' AND periodicModelPicker==='off'
  host.querySelector('[data-prism-key="periodicModelPicker"]').querySelector('[data-value="off"]').click();
  assert.equal(host.querySelector('[data-ws-subparams="effortSliderModule"]').getAttribute('data-collapsed'), '1');
  assert.equal(
    sandbox.__agPrismDockModules.workspace.getSearchItems(ctx).find((i) => i.key === 'effortMemory')?.disabled,
    true,
    'effortMemory search item must disable when both effortSliderModule and periodicModelPicker are off'
  );

  bSide.click();
  assert.equal(host.querySelector('[data-ws-subtab="sidebar"]').hidden, false);
  host.querySelector('[data-prism-key="omniModule"]').querySelector('.prism-switch').click();
  assert.equal(host.querySelector('[data-ws-subparams="omniModule"]').getAttribute('data-collapsed'), '1');

  const items = sandbox.__agPrismDockModules.workspace.getSearchItems(ctx);
  assert.ok(items.length >= 17);
  for (const it of items) {
    assert.ok(['telemetry', 'models', 'sidebar'].includes(it.subTab), `search item ${it.key} must specify valid subTab`);
    assert.equal(it.subtab, it.subTab);
    assert.equal(it.fieldId, it.key);
  }
});

test('21. F2 Item 6: AI isolated draft + sanitizer + fetch-models race + key mask/eye/copy + Ctrl+S validate-and-save + Frecency rebound/degraded Undo + Clear Keys count', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-tab-ai-profiles.js',
    'dock-tab-ai.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const profMod = sandbox.__agPrismDockAiProfiles;

  assert.equal(profMod.stripZeroWidth(' \u200Bsk-test\uFEFF '), 'sk-test');
  assert.equal(profMod.normalizeBaseUrl(' \u200Bapi.openai.com/v1 '), 'https://api.openai.com/v1');
  assert.equal(profMod.normalizeBaseUrl('localhost:11434/v1'), 'http://localhost:11434/v1');
  assert.equal(profMod.normalizeBaseUrl('127.0.0.1:8080'), 'http://127.0.0.1:8080');
  assert.equal(profMod.maskApiKey('sk-1234567890abcdef9f2a'), 'sk-...9f2a');

  const dockCalls = [];
  const toasts = [];
  const modals = [];
  const dirtyGuards = new Map();
  let copiedText = '';
  sandbox.navigator = { clipboard: { writeText: async (s) => { copiedText = s; } } };

  let profiles = [
    { id: 'p1', name: 'Primary DeepSeek', protocol: 'openai-compat', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-...1111', hasApiKey: true, defaultModel: 'deepseek-chat', enabled: true, usedBy: ['thought', 'suggester', 'promptEnhancer'] },
    { id: 'p2', name: 'Backup Gemini', protocol: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', apiKey: 'AIz...2222', hasApiKey: true, defaultModel: 'gemini-2.5-flash', enabled: true, usedBy: [] },
  ];
  let bindings = {
    thought: { mode: 'llm', profileId: 'p1', modelOverride: '' },
    suggester: { enabled: true, profileId: 'p1', modelOverride: '' },
    promptEnhancer: { enabled: true, profileId: 'p1', modelOverride: '' },
  };
  let validateShouldFail = true;
  const fetchResolvers = [];

  const state = { lang: 'zh-CN', config: { language: 'zh-CN', thoughtTranslate: 'ai' } };
  const ctx = {
    doc, win: sandbox, lang: 'zh-CN',
    uiKit: sandbox.__agPrismDockUiKit,
    bridges,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    toast: (msg, opts) => toasts.push({ msg, opts }),
    showHumanError: (err, o) => bridges.showHumanError(err, { ctx, ...o }),
    disableModuleWithUndo: (o) => bridges.disableModuleWithUndo({ ctx, ...o }),
    openModal: (cfg) => { modals.push(cfg); return { close() {} }; },
    registerDirtyGuard: (tab, fn) => { dirtyGuards.set(tab, fn); return () => dirtyGuards.delete(tab); },
    patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
    refresh: () => {},
    callDock: async (action, payload) => {
      dockCalls.push({ action, payload });
      if (action === 'host-bridge-probe') return { ok: true, probe: { entries: [{ id: 'showThinking', found: true, status: 'READY', checked: true }] } };
      if (action === 'llm-state') return { ok: true, profiles, bindings };
      if (action === 'llm-fetch-models') return new Promise((resolve) => { fetchResolvers.push(resolve); });
      if (action === 'llm-validate-and-save') {
        if (validateShouldFail) return { ok: false, humanError: { code: 'auth_invalid', what: '认证失败', why: 'API Key 无效', action: '请检查密钥', actionId: 'review-key' } };
        const saved = { ...payload.profile, id: payload.profile.id || 'p3', hasApiKey: true, enabled: true };
        profiles = [...profiles, saved];
        return { ok: true, profile: saved, state: { profiles, bindings } };
      }
      if (action === 'llm-delete-profile') {
        const rem = profiles.filter((p) => p.id !== payload.id);
        profiles = rem;
        if (rem.length > 0) {
          bindings = {
            thought: { mode: 'llm', profileId: rem[0].id, modelOverride: '' },
            suggester: { enabled: true, profileId: rem[0].id, modelOverride: '' },
            promptEnhancer: { enabled: true, profileId: rem[0].id, modelOverride: '' },
          };
          return { ok: true, deletedId: payload.id, undoToken: 'undo-rebound-1', fallbackSummary: { rebound: { thought: rem[0].id, suggester: rem[0].id, promptEnhancer: rem[0].id }, degraded: {} }, state: { profiles, bindings } };
        }
        bindings = {
          thought: { mode: 'machine', profileId: '', modelOverride: '' },
          suggester: { enabled: false, profileId: '', modelOverride: '', status: 'PAUSED_NEEDS_PROFILE' },
          promptEnhancer: { enabled: false, profileId: '', modelOverride: '', status: 'PAUSED_NEEDS_PROFILE' },
        };
        return { ok: true, deletedId: payload.id, undoToken: 'undo-degrade-1', fallbackSummary: { rebound: {}, degraded: { thought: 'machine', suggester: 'PAUSED_NEEDS_PROFILE', promptEnhancer: 'PAUSED_NEEDS_PROFILE' } }, state: { profiles, bindings } };
      }
      if (action === 'llm-undo-delete') {
        profiles = [{ id: 'p2', name: 'Backup Gemini', protocol: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', apiKey: 'AIz...2222', hasApiKey: true, defaultModel: 'gemini-2.5-flash', enabled: true }];
        bindings = {
          thought: { mode: 'llm', profileId: 'p2', modelOverride: '' },
          suggester: { enabled: true, profileId: 'p2', modelOverride: '' },
          promptEnhancer: { enabled: true, profileId: 'p2', modelOverride: '' },
        };
        return { ok: true, restoredId: 'p2', state: { profiles, bindings } };
      }
      return { ok: true };
    },
  };

  const host = doc.createElement('div');
  sandbox.__agPrismDockModules.ai.render(host, ctx);
  await new Promise((r) => setTimeout(r, 20));

  host.querySelector('[data-dock-action="llm-add-profile"]').click();
  const editor = host.querySelector('[data-testid="prism-ai-profile-editor"]');
  assert.ok(editor, 'Inline draft editor must mount');
  assert.equal(host.querySelector('[data-testid="prism-ai-unsaved-badge"]').hidden, true, 'Clean draft hides Unsaved badge');

  const nameInp = editor.querySelector('[data-dock-field="name"]');
  const urlInp = editor.querySelector('[data-dock-field="baseUrl"]');
  const keyInp = editor.querySelector('[data-dock-field="apiKey"]');
  const modelInp = editor.querySelector('[data-dock-field="defaultModel"]');

  nameInp.value = ' \u200BMy OpenAI\uFEFF ';
  nameInp.dispatchEvent({ type: 'blur' });
  assert.equal(nameInp.value, 'My OpenAI');
  urlInp.value = ' \u200Bapi.example.com/v1 ';
  urlInp.dispatchEvent({ type: 'blur' });
  assert.equal(urlInp.value, 'https://api.example.com/v1');
  keyInp.value = 'sk-abcdef1234569f2a';
  keyInp.dispatchEvent({ type: 'input' });
  assert.equal(host.querySelector('[data-testid="prism-ai-unsaved-badge"]').hidden, false, 'Dirty draft must display Unsaved badge');
  assert.equal(dirtyGuards.get('ai')?.(), true, 'registerDirtyGuard("ai") must report dirty=true');

  assert.equal(editor.querySelector('[data-testid="prism-ai-key-mask"]').textContent, 'sk-...9f2a');
  const eyeBtn = editor.querySelector('[data-dock-action="toggle-key-visibility"]');
  eyeBtn.click();
  assert.equal(keyInp.type, 'text');
  eyeBtn.click();
  assert.equal(keyInp.type, 'password');
  editor.querySelector('[data-dock-action="copy-api-key"]').click();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(copiedText, 'sk-abcdef1234569f2a');

  const fetchBtn = editor.querySelector('[data-dock-action="llm-fetch-models"]');
  fetchBtn.click();
  fetchBtn.click();
  await Promise.resolve();
  assert.equal(fetchResolvers.length, 1, 'In-flight double-click lock must block duplicate llm-fetch-models');
  fetchResolvers[0]({ ok: true, models: ['gpt-4o-mini', 'o3-mini'] });
  await new Promise((r) => setTimeout(r, 10));
  const modelSel = editor.querySelector('[data-testid="prism-ai-model-select"]');
  assert.ok(modelSel && modelSel.querySelectorAll('option').length === 2);
  assert.equal(modelInp.value, 'gpt-4o-mini', 'Auto-selects first fetched model while keeping manual input editable');

  editor.dispatchEvent({ type: 'keydown', key: 'Escape', code: 'Escape' });
  assert.equal(modals.length, 1, 'Dirty Esc must open retention guard modal');
  assert.equal(modals[0].actions.length, 3, 'Retention guard must expose Stay / Discard / Verify, Save & Leave');

  editor.dispatchEvent({ type: 'keydown', key: 's', ctrlKey: true });
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(dockCalls.some((c) => c.action === 'llm-validate-and-save'));
  assert.equal(nameInp.value, 'My OpenAI', 'Failed validation must NEVER clear draft');
  assert.equal(editor.querySelector('[data-testid="prism-ai-editor-error"]')?.querySelector('.err-what')?.textContent, '认证失败');

  validateShouldFail = false;
  editor.querySelector('[data-dock-action="llm-validate-and-save"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(host.querySelector('[data-testid="prism-ai-profile-editor"]'), null, 'Successful save must close editor');
  assert.equal(dirtyGuards.has('ai'), false, 'Successful save must unregister dirty guard');

  host.querySelector('[data-dock-action="clear-all-api-keys"]').click();
  const clearModal = modals.at(-1);
  assert.ok(clearModal && clearModal.confirmText.includes('3'), 'Clear All API Keys confirm button must state exact profile count (3)');

  const modalsBeforeDel = modals.length;
  host.querySelector('[data-dock-action="llm-delete-profile"][data-profile-id="p1"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(modals.length, modalsBeforeDel, 'Deleting profile must NOT block with a modal');
  const reboundToast = toasts.at(-1);
  assert.ok(reboundToast.msg.includes('Backup Gemini'), 'Rebound toast must name the fallback profile');
  assert.equal(reboundToast.opts.durationMs, 6000);

  profiles = [profiles[0]];
  host.querySelector('[data-dock-action="llm-delete-profile"][data-profile-id="p2"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(host.querySelector('[data-testid="prism-ai-thought-fallback"]'), 'Thought must display free local fallback badge');
  assert.ok(host.querySelector('[data-paused-feature="suggester"]')?.querySelector('[data-dock-action="choose-profile-cta"]'), 'Suggester must render paused Choose Account CTA');
  assert.ok(host.querySelector('[data-dock-feature="promptEnhancer"]'), 'Unlocked Prompt Enhancer feature block must render');
  assert.ok(host.querySelector('[data-paused-feature="promptEnhancer"]')?.querySelector('[data-dock-action="choose-profile-cta"]'), 'Prompt Enhancer must render paused Choose Account CTA when last profile deleted');

  const degToast = toasts.at(-1);
  await degToast.opts.actions[0].onClick();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(dockCalls.some((c) => c.action === 'llm-undo-delete' && c.payload.undoToken === 'undo-degrade-1'));
  assert.equal(host.querySelector('[data-paused-feature="suggester"]'), null, 'Undo must clear paused state');
  assert.equal(host.querySelector('[data-paused-feature="promptEnhancer"]'), null, 'Undo must clear promptEnhancer paused state');
});

test('22. H2 Audit-Zero regressions: AI modal inline dirty confirm & copy guard, decouple redraw, WP card role/dedupe/slot isolation, Appearance dlcEpoch, WS 3D modal, System routing & real actions', async () => {
  const { doc, sandbox: win } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-appearance.js', 'dock-tab-themes.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery-filter.js',
    'dock-wp-gallery.js', 'dock-tab-wallpaper.js', 'dock-we-props-parser.js', 'dock-we-props.js',
    'dock-tab-workspace.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
    'dock-host-trigger.js', 'dock-shell.js',
  ]);

  const bridges = win.__agPrismDockBridges;
  const profilesMod = win.__agPrismDockAiProfiles;
  const aiMod = win.__agPrismDockModules.ai;
  const wpMod = win.__agPrismDockModules.wallpaper;
  const filterMod = win.__agPrismDockWpGalleryFilter;
  const appMod = win.__agPrismDockModules.appearance;
  const wsMod = win.__agPrismDockModules.workspace;
  const sysMod = win.__agPrismDockModules.system;

  // 1) AI modal dirty cancel renders inline confirm bar instead of opening a second overlapping modal,
  //    and copy button is disabled when editing saved profile without newly typed plaintext
  let copiedText = '';
  win.navigator = { ...(win.navigator || {}), clipboard: { writeText: async (txt) => { copiedText = txt; } } };
  const openedModals = [];
  const baseCtx = {
    doc, win, lang: 'zh-CN', state: { lang: 'zh-CN', config: { language: 'zh-CN' } },
    el: bridges.createEl(doc), t: bridges.createTranslator({ lang: 'zh-CN' }),
    bridges, uiKit: win.__agPrismDockUiKit, store: win.__agPrismDockStore,
    toast() {}, showHumanError() {}, registerDirtyGuard: () => () => {}, onTabCleanup: () => () => {},
    openModal(o) { openedModals.push(o); return { close() {} }; },
    callDock: async () => ({ ok: true }),
  };
  profilesMod.openProfileModal(baseCtx, { id: 'p1', name: 'Saved', protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-...9f2a', hasApiKey: true }, () => {});
  assert.equal(openedModals.length, 1);
  const modalBody = openedModals[0].content;
  const copyBtn = modalBody.querySelector('[data-dock-action="copy-api-key"]');
  assert.equal(copyBtn.disabled, true, 'Copy button must be disabled when only masked server key exists');
  copyBtn.click();
  assert.equal(copiedText, '', 'Masked API key must never be copied to clipboard');

  const nameInput = modalBody.querySelector('[data-dock-field="name"]');
  nameInput.value = 'Edited Name';
  nameInput.dispatchEvent({ type: 'input', target: nameInput });
  openedModals[0].actions[0].onClick(() => {});
  assert.equal(openedModals.length, 1, 'Dirty cancel inside modal must NOT call openModal again');
  const dirtyBar = modalBody.querySelector('[data-testid="prism-ai-modal-dirty-confirm"]');
  assert.ok(dirtyBar && !dirtyBar.hidden, 'Inline dirty confirm bar must become visible inside modal');

  // 2) AI tab decouples rFeat from rProf: active inline editor survives binding toggle
  const aiHost = doc.createElement('div');
  const aiState = {
    profiles: [{ id: 'p1', name: 'Primary', protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', hasApiKey: true, enabled: true }],
    bindings: { thought: { mode: 'off', profileId: '' }, suggester: { enabled: false, profileId: '' }, promptEnhancer: { enabled: false, profileId: '' } },
  };
  const aiCtx = {
    ...baseCtx,
    patchConfig: () => {},
    callDock: async (act) => {
      if (act === 'llm-state') return { ok: true, ...aiState };
      if (act === 'llm-save-bindings') return { ok: true, state: { ...aiState, bindings: { ...aiState.bindings, suggester: { enabled: true, profileId: 'p1' } } } };
      return { ok: true, fallbackToNative: true };
    },
  };
  aiMod.render(aiHost, aiCtx);
  await new Promise((r) => setTimeout(r, 15));
  aiHost.querySelector('[data-dock-action="llm-add-profile"]').click();
  const inlineEd = aiHost.querySelector('[data-testid="prism-ai-profile-editor"]');
  assert.ok(inlineEd, 'Inline editor should mount');
  inlineEd.querySelector('[data-dock-field="name"]').value = 'Draft In Progress';
  aiHost.querySelector('[data-dock-action="toggle-suggester"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(aiHost.querySelector('[data-testid="prism-ai-profile-editor"]')?.querySelector('[data-dock-field="name"]')?.value, 'Draft In Progress', 'Binding toggle must not wipe active draft editor');

  // 3) Wallpaper card uses <div role="button"> (no nested <button>) & Scene tab isolated per slot
  const card = filterMod.buildCard(baseCtx, { mk: (c, t, a, ch) => { const n = c.el(t, a); if (Array.isArray(ch)) for (const x of ch) if (x) n.appendChild(x); return n; } }, {
    kind: 'builtin', id: 'obsidian-caustics', title: 'Caustics', fav: true, onSel() {}, onFav() {},
  });
  assert.equal(card.tagName.toUpperCase(), 'DIV');
  assert.equal(card.getAttribute('role'), 'button');
  assert.equal(card.getAttribute('tabindex'), '0');

  const wpNonSceneCtx = {
    ...baseCtx,
    state: {
      lang: 'zh-CN', config: { language: 'zh-CN' }, resolvedTheme: 'light',
      wallpaper: {
        effectiveSlotKey: 'dark', activeSlotKey: 'dark',
        config: {
          slots: {
            dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' }, mediaType: 'image' },
          },
        },
        steam: { items: [{ id: '999', title: 'Scene 999', type: 'scene' }] },
      },
    },
  };
  const nonSceneItems = wpMod.getSearchItems(wpNonSceneCtx);
  assert.equal(nonSceneItems.some((i) => i.key === 'wp.sceneProps'), false, 'Non-scene active wallpaper must not expose wp.sceneProps');

  // 4) Appearance strict kind==='theme' + dlcEpoch invalidation
  const themesMod = win.__agPrismDockModules.themes;
  const appHost = doc.createElement('div');
  const themesHost = doc.createElement('div');
  const appCtx = {
    ...baseCtx,
    state: { lang: 'zh-CN', dlcEpoch: 1, config: { language: 'zh-CN', themeId: 'classic' }, dlcState: { installed: [{ id: 'misc-addon', name: 'Misc' }, { id: 'custom-theme', name: 'Aurora', kind: 'theme', installed: true }] } },
  };
  themesMod.render(themesHost, appCtx);
  const themeSel = themesHost.querySelector('[data-testid="prism-dock-themeId-select"]');
  assert.ok(themeSel, 'Theme selector must render when a kind==="theme" pack is installed');
  const themeOpts = Array.from(themeSel.querySelectorAll('option')).map((o) => o.value);
  assert.deepEqual(themeOpts, ['classic', 'borealis', 'custom-theme'], 'Only built-in Borealis and strict kind==="theme" packs may appear in theme selector');

  appCtx.state.dlcEpoch = 2;
  appCtx.state.dlcState = { installed: [] };
  themesMod.render(themesHost, appCtx);
  assert.deepEqual(
    Array.from(themesHost.querySelector('[data-testid="prism-dock-themeId-select"]').querySelectorAll('option')).map((o) => o.value),
    ['classic', 'borealis'],
    'Built-in Borealis remains available after external themes are removed'
  );

  appCtx.state.config.themeId = 'borealis';
  appCtx.state.config.borealisHomePreset = 'porcelain';
  themesMod.render(themesHost, appCtx);
  appMod.render(appHost, appCtx);
  const borealisPreset = themesHost.querySelector('[data-testid="prism-dock-borealisHomePreset-select"]');
  assert.ok(borealisPreset, 'Borealis must expose its home palette selector');
  assert.equal(borealisPreset.value, 'porcelain');
  assert.deepEqual(Array.from(borealisPreset.querySelectorAll('option')).map((o) => o.value), [
    'terracotta', 'porcelain', 'lilac_mint', 'deep_night',
  ]);
  assert.equal(appHost.querySelector('[data-testid="prism-dock-ctrl-palette"]'), null, 'Appearance tab stays theme-agnostic (Classic palette lives in Themes -> Classic detail)');
  assert.equal(themesMod.getSearchItems(appCtx).some((i) => i.key === 'borealisHomePreset' && i.subtab === 'borealis'), true);
  assert.equal(themesMod.getSearchItems(appCtx).some((i) => i.key === 'palette' && i.subtab === 'classic'), true);

  // 5) Workspace 3D DLC inline uninstall requires modal confirmation with freed size
  const wsHost = doc.createElement('div');
  const wsModals = [];
  const wsCalls = [];
  const wsCtx = {
    ...baseCtx,
    state: {
      lang: 'zh-CN', activeSubtab: 'models', config: { language: 'zh-CN', periodicModelPicker: 'keyboard3d', showDownloadableContent: true },
      dlcState: { installed: [{ id: 'periodic-keyboard-3d', installed: true, enabled: true, sizeBytes: 2 * 1024 * 1024 }] },
    },
    openModal(o) { wsModals.push(o); return { close() {} }; },
    callDock: async (a, p) => { wsCalls.push({ a, p }); return { ok: true }; },
  };
  wsMod.render(wsHost, wsCtx);
  wsHost.querySelector('[data-prism-action="dlc-uninstall"]').click();
  assert.equal(wsModals.length, 1, 'Workspace 3D DLC uninstall must open confirmation modal');
  assert.ok(wsModals[0].confirmText.includes('2.0 MB'), 'Confirm button must state exact freed size');
  assert.equal(wsCalls.some((x) => x.a === 'dlc-uninstall'), false, 'Must not uninstall before confirmation');

  // 6) System highlightSection auto-routes general keys, confirms archive-and-restart via modal, calls open-archive-dir, and never calls fake proxy-set / storage-archive actions
  const sysHost = doc.createElement('div');
  const sysModals = [];
  const dockCalls = [];
  const repoCalls = [];
  const sysCtx = {
    ...baseCtx,
    state: { lang: 'zh-CN', activeSubtab: '', highlightSection: 'pollIntervalMs', config: { language: 'zh-CN' } },
    openModal(o) { sysModals.push(o); return { close() {} }; },
    callRepo: async (a, p) => { repoCalls.push({ a, p }); return { ok: true }; },
    callDock: async (a, p) => { dockCalls.push({ a, p }); return { ok: true, snapshots: [], archiveDir: 'C:/tmp/archive' }; },
  };
  sysMod.render(sysHost, sysCtx);
  assert.equal(sysCtx.state.activeSubtab, 'general', 'pollIntervalMs highlightSection must auto-switch to general subtab');
  await new Promise((r) => setTimeout(r, 10));
  dockCalls.length = 0;

  const arcBtn = sysHost.querySelector('[data-dock-action="archive-and-restart"]');
  const openDirBtn = sysHost.querySelector('[data-dock-action="open-archive-dir"]');
  assert.ok(arcBtn && openDirBtn, 'System general must render archive-and-restart and open-archive-dir actions');

  arcBtn.click();
  assert.equal(sysModals.length, 1, 'archive-and-restart must open confirmation modal');
  assert.equal(dockCalls.length, 0, 'Must have zero callDock calls before archive confirmation');
  await sysModals[0].onConfirm(() => {});
  assert.equal(dockCalls.length, 1, 'Confirming archive modal must emit exactly 1 archive-and-restart call');
  assert.equal(dockCalls[0].a, 'archive-and-restart');
  assert.deepEqual({ ...dockCalls[0].p }, { confirm: true });

  openDirBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(dockCalls.length, 2, 'Clicking open-archive-dir must call open-archive-dir');
  assert.equal(dockCalls[1].a, 'open-archive-dir');
  assert.deepEqual({ ...dockCalls[1].p }, {}, 'Clicking open-archive-dir must pass empty payload');
  assert.equal(repoCalls.some((c) => c.a === 'storage-archive' || c.a === 'proxy-set'), false, 'Must never call nonexistent repo actions');
  assert.equal(dockCalls.some((c) => c.a === 'storage-archive' || c.a === 'proxy-set'), false, 'Must never call nonexistent dock actions');

  // 6b) HOST_BUSY on archive-and-restart passes structured host_busy humanError to showHumanError and auto-expands storage-workbench fold
  const busyErrors = [];
  const busyModals = [];
  const busySysHost = doc.createElement('div');
  const { formatDockHumanError } = await import('../src/daemon/dock-human-errors.mjs');
  const busyHuman = formatDockHumanError('host_busy', {}, 'zh-CN');
  sysMod.render(busySysHost, {
    ...baseCtx,
    state: { lang: 'zh-CN', activeSubtab: 'general', config: { language: 'zh-CN' } },
    openModal(o) { busyModals.push(o); return { close() {} }; },
    showHumanError(e) { busyErrors.push(e); },
    callRepo: async () => ({ ok: true, batches: [], detailText: 'ok' }),
    callDock: async (a) => (a === 'archive-and-restart'
      ? { ok: false, code: 'HOST_BUSY', error: busyHuman.message, humanError: busyHuman }
      : { ok: true, snapshots: [] }),
  });
  await new Promise((r) => setTimeout(r, 10));
  const stFold = busySysHost.querySelector('[data-dock-section="storage-workbench"]');
  assert.equal(Boolean(stFold?.open), false, 'Storage workbench fold starts collapsed');
  busySysHost.querySelector('[data-dock-action="archive-and-restart"]').click();
  await busyModals[0].onConfirm(() => {});
  assert.equal(busyErrors.length, 1);
  assert.equal(busyErrors[0].humanError.code, 'host_busy');
  assert.equal(busyErrors[0].humanError.message.includes('服务返回了意外结果'), false);
  assert.equal(Boolean(stFold?.open), true, 'HOST_BUSY must auto-expand storage-workbench fold for one-click offline script access');

  // 7) disableModuleWithUndo clear-cache modal uses module-specific title and size
  const cacheModals = [];
  const cacheToasts = [];
  await bridges.disableModuleWithUndo({
    ctx: {
      ...baseCtx,
      openModal(o) { cacheModals.push(o); return { close() {} }; },
      toast(m, o) { cacheToasts.push({ m, o }); },
      callDock: async () => ({ ok: true, undoToken: 'u-1', cacheSizeBytes: 512000, cacheFiles: 4 }),
    },
    moduleId: 'mascot',
    moduleLabel: '桌宠',
  });
  cacheToasts[0].o.actions[1].onClick();
  assert.equal(cacheModals.length, 1);
  assert.ok(cacheModals[0].title.includes('桌宠'), 'Clear cache modal title must reflect current module label');
  assert.ok(cacheModals[0].confirmText.includes('500.0 KB / 4'), 'Clear cache confirm button must include exact size and file count');
});

test('23. Wave U4 consumer polish: dismissible errors/toasts, 6-param wallpaper optics, 3D hard-lock loop, AI legacy sync & zero-jargon modules', async () => {
  const { doc, sandbox: win } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-wallpaper-optics.js', 'dock-tab-workspace.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    'dock-tab-system-modules.js', 'dock-host-trigger.js',
  ]);
  const bridges = win.__agPrismDockBridges;
  const kit = win.__agPrismDockUiKit;
  const optMod = win.__agPrismDockWallpaperOptics;
  const wsMod = win.__agPrismDockModules.workspace;
  const aiMod = win.__agPrismDockModules.ai;
  const sysMod = win.__agPrismDockSystemModules;
  const makeCtx = (extra = {}) => ({
    doc, win, lang: 'zh-CN', uiKit: kit, bridges, store: win.__agPrismDockStore,
    el: bridges.createEl(doc), t: bridges.createTranslator({ lang: 'zh-CN' }),
    state: { lang: 'zh-CN', config: { language: 'zh-CN' } },
    toast: () => {}, patchConfig: () => Promise.resolve({ ok: true }),
    callDock: async () => ({ ok: true }), callWallpaper: async () => ({ ok: true }),
    ...extra,
  });

  // 1) createHumanErrorCard [x] dismiss + dual signature & showToast [x] dismiss
  const errHost = doc.createElement('div');
  let dismissed1 = 0, dismissed2 = 0;
  const card1 = kit.createHumanErrorCard(makeCtx(), { code: 'network_unreachable' }, null, { onDismiss: () => { dismissed1 += 1; } });
  errHost.appendChild(card1);
  const close1 = card1.querySelector('.dock-human-error-close');
  assert.ok(close1, 'createHumanErrorCard must render .dock-human-error-close');
  close1.click();
  assert.equal(dismissed1, 1);
  assert.equal(errHost.children.length, 0);

  const card2 = kit.createHumanErrorCard({ code: 'dlc_download_failed' }, null, makeCtx(), { onDismiss: () => { dismissed2 += 1; } });
  errHost.appendChild(card2);
  card2.querySelector('.dock-human-error-close').click();
  assert.equal(dismissed2, 1);

  const toastLayer = doc.createElement('div');
  const timers = new Set();
  const tEl = bridges.showToast(toastLayer, 'Hello', { tone: 'info', durationMs: 5000 }, { doc, win, el: bridges.createEl(doc), toastTimers: timers, t: bridges.createTranslator({ lang: 'zh-CN' }) });
  const tClose = tEl.querySelector('.dock-toast-close');
  assert.ok(tClose, 'showToast must render .dock-toast-close');
  tClose.click();
  assert.equal(toastLayer.children.length, 0, 'clicking toast close button must immediately remove toast');
  assert.equal(timers.size, 0, 'clicking toast close button must clear pending timer');

  // 2) Wallpaper optics: 6 golden params only, fit hidden on builtin, shown on local
  const optBuiltinHost = doc.createElement('div');
  const wpBuiltin = { cfg: { slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' }, exposure: 0.36, blurPx: 0 } } }, slotKey: 'dark' };
  optMod.renderOptics(optBuiltinHost, makeCtx({ state: { lang: 'zh-CN', config: {}, wallpaper: wpBuiltin.cfg } }), wpBuiltin);
  assert.ok(optBuiltinHost.querySelector('[data-testid="prism-wp-slider-opacity"]'));
  assert.ok(optBuiltinHost.querySelector('[data-testid="prism-wp-slider-blurPx"]'));
  assert.equal(optBuiltinHost.querySelector('[data-testid="prism-wp-slider-opacity"]').min, '0.1');
  assert.equal(optBuiltinHost.querySelector('[data-testid="prism-wp-slider-blurPx"]').max, '18');
  for (const dead of ['scale', 'sat', 'dimOverlay', 'convOverlay']) {
    assert.equal(optBuiltinHost.querySelector(`[data-testid="prism-wp-slider-${dead}"]`), null, `removed control ${dead} must not render`);
  }
  assert.equal(optBuiltinHost.querySelector('[data-testid="prism-wp-fit-cover"]'), null, 'fit must stay hidden for builtin shader');
  assert.equal(optMod.getOpticsSearchItems(makeCtx({ state: { lang: 'zh-CN', wallpaper: wpBuiltin.cfg } })).some((i) => i.key === 'wp.fit'), false);

  const optLocalHost = doc.createElement('div');
  const wpLocal = { cfg: { slots: { dark: { source: { kind: 'local', path: 'C:/bg.jpg' }, exposure: 0.4, blurPx: 2 } } }, slotKey: 'dark' };
  optMod.renderOptics(optLocalHost, makeCtx({ state: { lang: 'zh-CN', config: {}, wallpaper: wpLocal.cfg } }), wpLocal);
  assert.ok(optLocalHost.querySelector('[data-testid="prism-wp-fit-cover"]'), 'fit must render for non-builtin local media');
  assert.equal(optMod.getOpticsSearchItems(makeCtx({ state: { lang: 'zh-CN', wallpaper: wpLocal.cfg } })).some((i) => i.key === 'wp.fit'), true);

  // 3) Workspace 3D periodic keyboard hard-lock + install failure dismissible card + uninstall relock
  const wsHost = doc.createElement('div');
  const wsPatches = [], wsToasts = [], wsModals = [];
  let wsInstallShouldFail = true;
  const wsState = { lang: 'zh-CN', activeSubtab: 'models', config: { language: 'zh-CN', periodicModelPicker: 'standard', showDownloadableContent: true }, dlcState: { packs: [{ id: 'periodic-keyboard-3d', installed: false }], installed: [] } };
  const wsCtx = makeCtx({
    state: wsState,
    toast: (m, o) => wsToasts.push({ m, o }),
    patchConfig: (p) => { wsPatches.push(p); Object.assign(wsState.config, p); return Promise.resolve({ ok: true }); },
    openModal: (o) => { wsModals.push(o); return { close() {} }; },
    callDock: async (a) => {
      if (a === 'dlc-install') return wsInstallShouldFail ? { ok: false, code: 'dlc_download_failed' } : { ok: true, id: 'periodic-keyboard-3d' };
      if (a === 'dlc-uninstall') return { ok: true, id: 'periodic-keyboard-3d' };
      return { ok: true };
    },
  });
  wsMod.render(wsHost, wsCtx);
  const k3dLocked = wsHost.querySelector('[data-prism-key="periodicModelPicker"]').querySelector('[data-value="keyboard3d"]');
  assert.ok(k3dLocked, '3D keyboard button must stay visible in locked state');
  assert.equal(k3dLocked.getAttribute('data-locked'), '1');
  assert.equal(k3dLocked.getAttribute('aria-disabled'), 'true');
  assert.equal(k3dLocked.classList.contains('is-locked'), true);
  k3dLocked.click();
  assert.equal(wsPatches.some((p) => p.periodicModelPicker === 'keyboard3d'), false, 'clicking locked 3D button must NEVER patch keyboard3d');
  assert.ok(wsToasts.some((t) => t.m.includes('3D')), 'clicking locked 3D button must toast install guidance');

  wsHost.querySelector('[data-prism-action="dlc-install"]').click();
  await new Promise((r) => setTimeout(r, 15));
  const wsErrSlot = wsHost.querySelector('[data-testid="prism-ws-dlc-error"]');
  assert.ok(wsErrSlot.querySelector('.dock-human-error-close'), 'install failure must render dismissible human error card');
  wsErrSlot.querySelector('.dock-human-error-close').click();
  assert.equal(wsErrSlot.children.length, 0, 'dismissing workspace DLC error card must clear slot completely');

  // Install succeeds -> unlocks; then uninstall -> reverts to standard and relocks
  wsInstallShouldFail = false;
  wsHost.querySelector('[data-prism-action="dlc-install"]').click();
  await new Promise((r) => setTimeout(r, 15));
  const k3dUnlocked = wsHost.querySelector('[data-prism-key="periodicModelPicker"]').querySelector('[data-value="keyboard3d"]');
  assert.equal(k3dUnlocked.getAttribute('data-locked'), null, 'installed 3D keyboard must unlock');
  wsHost.querySelector('[data-prism-action="dlc-uninstall"]').click();
  assert.equal(wsModals.length, 1);
  await wsModals[0].onConfirm();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(wsState.config.periodicModelPicker, 'standard', 'uninstall must revert picker to standard');
  assert.equal(wsHost.querySelector('[data-prism-key="periodicModelPicker"]').querySelector('[data-value="keyboard3d"]').getAttribute('data-locked'), '1', 'uninstall must immediately re-lock 3D keyboard');

  // 4) AI thoughtTranslate="off" must NOT be overridden by bindings.thought.mode==="llm"; unset thoughtTranslate falls back to "ai"
  const aiHost = doc.createElement('div');
  aiMod.render(aiHost, makeCtx({
    state: { lang: 'zh-CN', config: { language: 'zh-CN', thoughtTranslate: 'off' } },
    callDock: async (a) => {
      if (a === 'llm-state') {
        return {
          ok: true,
          profiles: [{ id: 'leg-1', name: 'Legacy DeepSeek', protocol: 'openai-compat', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-****9999', hasApiKey: true, defaultModel: 'deepseek-chat', enabled: true, usedBy: ['thought', 'promptEnhancer'] }],
          bindings: { thought: { mode: 'llm', profileId: 'leg-1', modelOverride: '' }, suggester: { enabled: false, profileId: '', modelOverride: '' }, promptEnhancer: { enabled: true, profileId: 'leg-1', modelOverride: '' } },
        };
      }
      return { ok: true };
    },
  }));
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(aiHost.querySelector('[data-dock-setting="thoughtTranslate"]').querySelector('[data-value="off"]')?.getAttribute('aria-checked'), 'true', 'explicit cfg.thoughtTranslate="off" must stay off even when bindings.thought.mode==="llm"');
  assert.equal(aiHost.querySelector('[data-dock-setting="thoughtTranslate"]').querySelector('[data-value="ai"]')?.getAttribute('aria-checked'), 'false');
  assert.ok(aiHost.querySelector('[data-dock-feature="promptEnhancer"]'), 'Ch23 unlocked Prompt Enhancer section must render');
  assert.equal(aiHost.querySelector('[data-dock-action="toggle-prompt-enhancer"]')?.getAttribute('aria-checked'), 'true', 'unset cfg.promptEnhancer falls back to active promptEnhancer binding');
  assert.equal(aiHost.querySelector('[data-binding-feature="promptEnhancer"]')?.value, 'leg-1');
  assert.equal(aiMod.getSearchItems(makeCtx()).some((i) => i.id === 'ai-prompt-enhancer'), true);

  const aiHostUnset = doc.createElement('div');
  aiMod.render(aiHostUnset, makeCtx({
    state: { lang: 'zh-CN', config: { language: 'zh-CN' } },
    callDock: async (a) => a === 'llm-state' ? {
      ok: true,
      profiles: [{ id: 'leg-1', name: 'Legacy DeepSeek', protocol: 'openai-compat', baseUrl: 'https://api.deepseek.com/v1', apiKey: 'sk-****9999', hasApiKey: true, defaultModel: 'deepseek-chat', enabled: true, usedBy: ['thought'] }],
      bindings: { thought: { mode: 'llm', profileId: 'leg-1', modelOverride: '' }, suggester: { enabled: false, profileId: '', modelOverride: '' } },
    } : { ok: true },
  }));
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(aiHostUnset.querySelector('[data-dock-setting="thoughtTranslate"]').querySelector('[data-value="ai"]')?.getAttribute('aria-checked'), 'true', 'unset thoughtTranslate with active llm binding must surface AI mode');

  // 5) System Modules: primary-rail-only 3 cards & impactLevel badges with zero programmer jargon
  const modHost = doc.createElement('div');
  sysMod.renderModules(modHost, makeCtx({
    state: { lang: 'zh-CN', activeSubtab: 'modules', config: { language: 'zh-CN', showDownloadableContent: true } },
    callDock: async (a) => {
      if (a === 'modules-catalog') {
        return {
          ok: true,
          modules: [
            { id: 'wallpaper', group: 'standalone', category: 'visual', enabled: true, impactLevel: 'high-gpu', attachedDlcs: [] },
            { id: 'mascot', group: 'standalone', category: 'visual', enabled: false, impactLevel: 'medium', attachedDlcs: [] },
            { id: 'ai', group: 'standalone', category: 'visual', enabled: true, impactLevel: 'light', attachedDlcs: [] },
            { id: 'omniViewer', group: 'embedded', category: 'tools', enabled: true, impactLevel: 'light', attachedDlcs: [] },
            { id: 'telemetry', group: 'embedded', category: 'tools', enabled: true, impactLevel: 'medium', attachedDlcs: [] },
          ],
        };
      }
      if (a === 'dlc-state') return { ok: true, packs: [], installed: [] };
      return { ok: true };
    },
  }));
  await new Promise((r) => setTimeout(r, 15));
  const modTxt = modHost.textContent;
  assert.ok(modTxt.includes('视觉与互动') && modTxt.includes('停用后将从右侧功能轨隐藏并停止加载'));
  assert.equal(modHost.querySelectorAll('.dock-mod-card').length, 3, 'System Modules must render only the 3 primary rail tabs');
  assert.equal(modHost.querySelector('[data-module-id="omniViewer"]'), null, 'Embedded omniViewer must not appear in System Modules');
  assert.equal(modHost.querySelector('[data-module-id="telemetry"]'), null, 'Embedded telemetry must not appear in System Modules');
  assert.ok(modTxt.includes('高显存') && modTxt.includes('轻量') && modTxt.includes('已停用 · 不加载'));
  for (const jargon of ['0 B', '纯 CSS', 'Canvas/GPU', 'Host-DOM', '宿主 DOM', '独立栏目', '嵌入式模块', '遥测']) {
    assert.equal(modTxt.includes(jargon), false, `Modules tab must contain zero jargon: ${jargon}`);
  }
});

test('24. Wave U regression: installed 3D DLC in 2D standard mode never shows sleeping/disabled in Workspace or System Modules', async () => {
  const { doc, sandbox: win } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-workspace.js', 'dock-tab-system-modules.js', 'dock-host-trigger.js',
  ]);
  const bridges = win.__agPrismDockBridges;
  const kit = win.__agPrismDockUiKit;
  const wsMod = win.__agPrismDockModules.workspace;
  const sysMod = win.__agPrismDockSystemModules;
  const calls = [];
  const patches = [];
  const mkCtx = (state, extra = {}) => ({
    doc, win, lang: 'zh-CN', uiKit: kit, bridges, store: win.__agPrismDockStore,
    el: bridges.createEl(doc), t: bridges.createTranslator(state),
    state, toast: () => {},
    patchConfig: (p) => { patches.push(p); Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
    callDock: async (action, payload) => { calls.push({ action, payload }); return { ok: true }; },
    ...extra,
  });

  // 1) Installed 3D DLC + periodicModelPicker='standard' -> sleeping=false, no Wake button, no sleeping copy, unlocked 3D
  const st2d = {
    lang: 'zh-CN',
    activeSubtab: 'models',
    config: { language: 'zh-CN', periodicModelPicker: 'standard', showDownloadableContent: true },
    dlcState: {
      packs: [{ id: 'periodic-keyboard-3d', installed: true, enabled: false, sleeping: false, disabled: false, sizeBytes: 1510000 }],
      installed: [{ id: 'periodic-keyboard-3d', installed: true, enabled: false, sleeping: false, disabled: false, sizeBytes: 1510000 }],
    },
  };
  const wsHost = doc.createElement('div');
  wsMod.render(wsHost, mkCtx(st2d));
  const btn3d = wsHost.querySelector('[data-prism-key="periodicModelPicker"]').querySelector('[data-value="keyboard3d"]');
  assert.equal(btn3d.getAttribute('data-locked'), null, 'installed 3D button must have zero lock attribute in 2D mode');
  assert.equal(wsHost.querySelector('[data-prism-action="dlc-wake"]'), null, 'installed 3D in 2D mode must NOT show Wake button');
  assert.equal(wsHost.querySelector('[data-prism-action="dlc-uninstall"]') !== null, true);
  assert.equal(wsHost.textContent.includes('已休眠') || wsHost.textContent.includes('已暂停'), false, 'installed 3D in 2D mode must NEVER say sleeping/paused');
  assert.equal(wsHost.querySelector('.prism-dlc-status').textContent, '已安装（未启用）');

  btn3d.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(patches.some((p) => p.periodicModelPicker === 'keyboard3d'), true, 'clicking 3D must switch periodicModelPicker to keyboard3d');
  assert.equal(calls.some((c) => c.action === 'dlc-set-enabled' && c.payload?.id === 'periodic-keyboard-3d' && c.payload?.enabled === true), true, 'clicking 3D clears any stale disabledDlcs flag');

  // 2) System -> Modules: installed 3D DLC in 2D standard mode shows 已安装 (never 已休眠/已暂停 or 已停用)
  const modHost = doc.createElement('div');
  const stMod = { lang: 'zh-CN', activeSubtab: 'modules', config: { language: 'zh-CN', periodicModelPicker: 'standard', showDownloadableContent: true } };
  const p3dPack = { id: 'periodic-keyboard-3d', installed: true, enabled: false, sleeping: false, disabled: false, sizeBytes: 1510000 };
  sysMod.renderModules(modHost, mkCtx(stMod, {
    callDock: async (a) => a === 'modules-catalog'
      ? { ok: true, modules: [{ id: 'periodicModelPicker', group: 'embedded', category: 'tools', enabled: true, impactLevel: 'medium', attachedDlcs: [p3dPack] }] }
      : a === 'dlc-state' ? { ok: true, packs: [p3dPack], installed: [p3dPack] } : { ok: true },
  }));
  await new Promise((r) => setTimeout(r, 15));
  const dlcNode = modHost.querySelector('[data-dlc-id="periodic-keyboard-3d"]');
  assert.ok(dlcNode, 'System -> Modules must render periodic-keyboard-3d DLC row');
  assert.equal(dlcNode.getAttribute('data-dlc-sleeping'), '0');
  assert.equal(dlcNode.querySelector('.dock-mod-tags').textContent.includes('已安装'), true, 'System -> Modules must show 已安装 in 2D mode');
  assert.equal(dlcNode.querySelector('.dock-mod-tags').textContent.includes('已休眠') || dlcNode.querySelector('.dock-mod-tags').textContent.includes('已暂停'), false);
  assert.equal(dlcNode.querySelector('.dock-mod-tags').textContent.includes('已停用'), false);

  // 3) Parent periodicModelPicker='off' (sleeping=true) -> Workspace shows sleeping status & Wake button
  const stOff = {
    lang: 'zh-CN',
    activeSubtab: 'models',
    config: { language: 'zh-CN', periodicModelPicker: 'off', showDownloadableContent: true },
    dlcState: {
      packs: [{ id: 'periodic-keyboard-3d', installed: true, enabled: false, sleeping: true, sizeBytes: 1510000 }],
      installed: [{ id: 'periodic-keyboard-3d', installed: true, enabled: false, sleeping: true, sizeBytes: 1510000 }],
    },
  };
  const wsOffHost = doc.createElement('div');
  wsMod.render(wsOffHost, mkCtx(stOff));
  assert.ok(wsOffHost.querySelector('[data-prism-action="dlc-wake"]'), 'sleeping 3D DLC when parent=off must show Wake button');
  assert.equal(wsOffHost.querySelector('[data-prism-dlc="periodic-keyboard-3d"]')?.getAttribute('data-dlc-sleeping'), '1');
  assert.equal(wsOffHost.querySelector('.prism-dlc-status').textContent, '3D 扩展包已暂停');
});

test('25. Corrupted 3D DLC keeps Workspace keyboard3d locked, blocks enable, and hides Enable button in System Modules', async () => {
  const { doc, sandbox: win } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-workspace.js', 'dock-tab-system-modules.js', 'dock-host-trigger.js',
  ]);
  const bridges = win.__agPrismDockBridges;
  const kit = win.__agPrismDockUiKit;
  const wsMod = win.__agPrismDockModules.workspace;
  const sysMod = win.__agPrismDockSystemModules;
  const patches = [];
  const toasts = [];
  const calls = [];
  const corruptPack = { id: 'periodic-keyboard-3d', installed: true, verified: false, corrupted: true, enabled: false, sleeping: false, sizeBytes: 1510000 };

  const wsState = {
    lang: 'zh-CN',
    activeSubtab: 'models',
    config: { language: 'zh-CN', periodicModelPicker: 'keyboard3d', showDownloadableContent: true },
    dlcState: { packs: [corruptPack], installed: [corruptPack] },
  };
  const wsCtx = {
    doc, win, lang: 'zh-CN', uiKit: kit, bridges, store: win.__agPrismDockStore,
    el: bridges.createEl(doc), t: bridges.createTranslator(wsState),
    state: wsState,
    toast: (m, o) => toasts.push({ m, o }),
    patchConfig: (p) => { patches.push(p); Object.assign(wsState.config, p); return Promise.resolve({ ok: true }); },
    callDock: async (action, payload) => { calls.push({ action, payload }); return { ok: true }; },
  };

  const wsHost = doc.createElement('div');
  wsMod.render(wsHost, wsCtx);
  const segGroup = wsHost.querySelector('[data-prism-key="periodicModelPicker"]');
  const btn2d = segGroup.querySelector('[data-value="standard"]');
  const btn3d = segGroup.querySelector('[data-value="keyboard3d"]');
  assert.equal(btn3d.getAttribute('data-locked'), '1', 'Corrupted 3D DLC must keep keyboard3d locked');
  assert.equal(btn3d.getAttribute('aria-disabled'), 'true');
  assert.equal(btn2d.getAttribute('aria-pressed'), 'true', 'Active segment must fall back to 2D standard when 3D is corrupted');
  assert.equal(btn3d.getAttribute('aria-pressed'), 'false');

  const bar = wsHost.querySelector('[data-prism-dlc="periodic-keyboard-3d"]');
  assert.equal(bar.getAttribute('data-dlc-corrupted'), '1');
  assert.equal(wsHost.querySelector('[data-prism-action="dlc-wake"]'), null, 'Corrupted DLC must not show Wake button');
  assert.ok(wsHost.querySelector('[data-prism-action="dlc-uninstall"]'), 'Corrupted DLC must retain Uninstall button');
  assert.ok(bar.textContent.includes('损坏'), 'Corrupted DLC bar must indicate corruption');

  btn3d.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(patches.some((p) => p.periodicModelPicker === 'keyboard3d'), false, 'Clicking locked corrupted 3D must never patch keyboard3d');
  assert.equal(calls.some((c) => c.action === 'dlc-set-enabled'), false, 'Clicking locked corrupted 3D must not call dlc-set-enabled');
  assert.ok(toasts.some((t) => t.o === 'error' && t.m.includes('损坏')), 'Clicking locked corrupted 3D must show error toast');
  assert.ok(wsHost.querySelector('[data-testid="prism-ws-dlc-error"]')?.querySelector('.dock-human-error'), 'Clicking locked corrupted 3D must render human error card');

  // System -> Modules view: badge shows corrupted state, no Enable/Disable button, Uninstall & Reinstall kept
  const modHost = doc.createElement('div');
  const sysState = { lang: 'zh-CN', activeSubtab: 'modules', config: { language: 'zh-CN', periodicModelPicker: 'standard', showDownloadableContent: true } };
  sysMod.renderModules(modHost, {
    doc, win, lang: 'zh-CN', uiKit: kit, bridges, store: win.__agPrismDockStore,
    el: bridges.createEl(doc), t: bridges.createTranslator(sysState),
    state: sysState, toast: () => {},
    callDock: async (a) => a === 'modules-catalog'
      ? { ok: true, modules: [{ id: 'periodicModelPicker', group: 'embedded', category: 'tools', enabled: true, impactLevel: 'medium', attachedDlcs: [corruptPack] }] }
      : a === 'dlc-state' ? { ok: true, packs: [corruptPack], installed: [corruptPack] } : { ok: true },
  });
  await new Promise((r) => setTimeout(r, 15));
  const dlcNode = modHost.querySelector('[data-dlc-id="periodic-keyboard-3d"]');
  assert.ok(dlcNode, 'System -> Modules must render corrupted 3D DLC row');
  assert.equal(dlcNode.getAttribute('data-dlc-corrupted'), '1');
  assert.ok(dlcNode.querySelector('.micro-badge.is-danger')?.textContent.includes('损坏'), 'Corrupted DLC badge must show error state');
  assert.equal(dlcNode.querySelector('[data-dock-action="dlc-enable"]'), null, 'System Modules must NOT render Enable button for corrupted DLC');
  assert.equal(dlcNode.querySelector('[data-dock-action="dlc-disable"]'), null, 'System Modules must NOT render Disable button for corrupted DLC');
  assert.ok(dlcNode.querySelector('[data-dock-action="dlc-uninstall"]'), 'System Modules must keep Uninstall button');
  assert.ok(dlcNode.querySelector('[data-dock-action="dlc-install"]'), 'System Modules must keep Reinstall capability');
});

test('26. Phase 2 UI/UX closure: Ch22 Appearance controls, stale themeId fallback, Wallpaper Mode 3-state & single-slot collectMods, IME & focusFieldIn uncollapse, AI dirty openEd & binding error, WE 3-part error, 9-module tree', async () => {
  const vaSyncs = [];
  const wpCalls = [];
  const winListeners = new Map();
  const { doc, sandbox: win } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-appearance.js', 'dock-tab-themes.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery-filter.js',
    'dock-wp-gallery.js', 'dock-tab-wallpaper.js', 'dock-we-props-parser.js', 'dock-we-props.js',
    'dock-tab-workspace.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
    'dock-host-trigger.js', 'dock-shell.js',
  ], {
    navigator: { language: 'zh-CN' },
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener(type, fn) { if (!winListeners.has(type)) winListeners.set(type, new Set()); winListeners.get(type).add(fn); },
    removeEventListener(type, fn) { winListeners.get(type)?.delete(fn); },
    __agPrismVisualAccents: { sync: (cfg) => vaSyncs.push({ ...cfg }) },
    __agPrismWallpaperCall: (raw) => { wpCalls.push(JSON.parse(raw)); return Promise.resolve({ ok: true }); },
  });

  const bridges = win.__agPrismDockBridges;
  const kit = win.__agPrismDockUiKit;
  const ht = win.__agPrismDockHostTrigger;
  const dock = win.__agPrismDock;
  const appMod = win.__agPrismDockModules.appearance;
  const themesMod = win.__agPrismDockModules.themes;
  const aiMod = win.__agPrismDockModules.ai;
  const sysMod = win.__agPrismDockSystemModules;
  const weMod = win.__agPrismDockWeProps;

  // 1) Ch22 visualAccents in Appearance -> Color & Atmosphere + hot-apply + search + stale theme fallback in Themes
  dock.sync({ language: 'zh-CN', themeId: 'removed-stale-theme', userBubbleStyle: 'classic', permissionIconTone: 'off' });
  dock.open({ tab: 'themes' });
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const staleThemeSelect = hostEl.querySelector('[data-testid="prism-dock-themeId-select"]');
  assert.ok(staleThemeSelect, 'Classic and built-in Borealis remain selectable when a saved theme ID is stale');
  assert.equal(staleThemeSelect.value, 'classic', 'Stale theme IDs must fall back to classic');
  assert.deepEqual(Array.from(staleThemeSelect.querySelectorAll('option')).map((o) => o.value), ['classic', 'borealis']);
  dock.open({ tab: 'appearance' });
  const bubCtrl = hostEl.querySelector('[data-testid="prism-dock-ctrl-userBubbleStyle"]');
  const permCtrl = hostEl.querySelector('[data-testid="prism-dock-ctrl-permissionIconTone"]');
  assert.ok(bubCtrl && permCtrl, 'Appearance Color & Atmosphere must render userBubbleStyle and permissionIconTone');
  assert.ok(bubCtrl.textContent.includes('用户气泡材质'));
  assert.ok(permCtrl.textContent.includes('彩色权限图标') && !permCtrl.textContent.includes('135°'));

  hostEl.querySelector('[data-testid="prism-dock-userBubbleStyle-aura"]').click();
  hostEl.querySelector('[data-testid="prism-dock-permissionIconTone-duotone"]').click();
  assert.equal(dock.getState().config.userBubbleStyle, 'aura');
  assert.equal(dock.getState().config.permissionIconTone, 'duotone');
  assert.ok(vaSyncs.some((c) => c.userBubbleStyle === 'aura' && c.permissionIconTone === 'duotone'), 'patchConfig must hot-apply __agPrismVisualAccents.sync');
  assert.equal(hostEl.querySelector('[data-testid="prism-dock-reset-userBubbleStyle"]').hidden, false, 'Modified userBubbleStyle must reveal reset glyph');
  assert.equal(hostEl.querySelector('[data-testid="prism-dock-reset-permissionIconTone"]').hidden, false, 'Modified permissionIconTone must reveal reset glyph');
  assert.ok(dock.getState().modifiedCount >= 2, 'Topbar modified pill must count userBubbleStyle & permissionIconTone');

  const appSearch = appMod.getSearchItems({ state: { lang: 'zh-CN', config: dock.getState().config }, t: bridges.createTranslator({ lang: 'zh-CN' }) });
  const themeSearch = themesMod.getSearchItems({ state: { lang: 'zh-CN', config: dock.getState().config }, t: bridges.createTranslator({ lang: 'zh-CN' }) });
  assert.ok(appSearch.some((i) => i.key === 'userBubbleStyle'), 'userBubbleStyle must be searchable');
  assert.ok(appSearch.some((i) => i.key === 'permissionIconTone'), 'permissionIconTone must be searchable');
  assert.equal(themeSearch.some((i) => i.key === 'themeId'), true, 'Built-in theme selection must remain searchable in themes tab');

  // 2) Dock shell IME guard: isComposing=true / keyCode=229 must ignore Escape, '/', and 1-6
  for (const fn of winListeners.get('keydown') || []) {
    fn({ key: 'Escape', code: 'Escape', isComposing: true, keyCode: 229, preventDefault() {} });
  }
  assert.equal(dock.getState().open, true, 'IME composing Escape must NOT close Dock');

  // 3) Wallpaper Mode 3-state in Dock: Light -> Wallpaper Mode (remembers preWallpaperTheme='light') -> Light (6s undo toast) -> Back to Wallpaper -> Disable restores 'light'
  doc.documentElement.setAttribute('data-ag-cs-theme', 'light');
  dock.sync({ themeOverride: 'light' });
  dock.open({ tab: 'wallpaper' });
  const wpSwitch = hostEl.querySelector('[data-testid="prism-wp-master-enabled"]');
  wpSwitch.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(wpCalls.some((c) => c.action === 'save-config' && c.payload?.enabled === true && c.payload?.preWallpaperTheme === 'light'), 'Enabling Wallpaper Mode must save preWallpaperTheme="light"');
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-wallpaper'), 'on');

  // Clicking header theme button while in Wallpaper Mode toggles theme without pausing Wallpaper Mode
  hostEl.querySelector('[data-dock-action="theme"]').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-wallpaper'), 'on', 'Toggling theme while Wallpaper Mode is active must keep wallpaper enabled');
  assert.equal(hostEl.getAttribute('data-theme'), 'dark');
  hostEl.querySelector('[data-dock-action="theme"]').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-wallpaper'), 'on', 'Toggling back to Light Mode must keep wallpaper active');
  assert.equal(hostEl.getAttribute('data-theme'), 'light');

  // collectMods counts single-slot dark wallpaper optics cleanly without dual-slot drift
  win.__agPrismDockStore.setWallpaperState({ activeSlotKey: 'light', slots: { dark: { blurPx: 8 } } });
  const mods = ht.collectMods(dock.getState(), win.__agPrismDockStore.DEFAULT_CONFIG, new Set(), win.__agPrismDockStore);
  assert.ok(mods.some((m) => m.key === 'wp.blurPx' && m.slotKey === 'dark' && m.current === 8), 'collectMods must track single canonical dark wallpaper slot');
  dock.destroy();

  // 4) focusFieldIn must keep [data-collapsed="1"][inert] sealed, notify onBlockedParent & highlight parent; non-inert <details> still expands & focuses
  const fakeMain = doc.createElement('div');
  const parentCard = doc.createElement('section');
  parentCard.className = 'prism-card';
  parentCard.setAttribute('data-dock-section', 'telemetry');
  const subWrap = doc.createElement('div');
  subWrap.className = 'ws-subparams';
  subWrap.setAttribute('data-collapsed', '1');
  subWrap.setAttribute('inert', '');
  subWrap.inert = true;
  const targetRow = doc.createElement('div');
  targetRow.setAttribute('data-prism-control', 'telemetryQuotaMode');
  subWrap.appendChild(targetRow);
  parentCard.appendChild(subWrap);
  fakeMain.appendChild(parentCard);
  const blockedCalls = [];
  const blockedTimers = new Set();
  const focused = ht.focusFieldIn(fakeMain, 'telemetryQuotaMode', 'prism-shuttle-pulse', blockedTimers, () => false, {
    onBlockedParent: (parentNode, blockedChild) => blockedCalls.push({ parentNode, blockedChild }),
  });
  assert.equal(focused, parentCard, 'focusFieldIn must return non-inert parent node when target is inside [data-collapsed="1"][inert]');
  assert.equal(subWrap.getAttribute('data-collapsed'), '1', 'focusFieldIn must NOT strip data-collapsed="1"');
  assert.notEqual(subWrap.getAttribute('inert'), null, 'focusFieldIn must NOT strip inert attribute');
  assert.equal(subWrap.inert, true, 'focusFieldIn must preserve subWrap.inert === true');
  assert.equal(blockedCalls.length, 1, 'focusFieldIn must trigger onBlockedParent callback');
  assert.equal(blockedCalls[0].parentNode, parentCard);
  assert.equal(blockedCalls[0].blockedChild, targetRow);
  assert.equal(parentCard.classList.contains('prism-shuttle-pulse'), true, 'focusFieldIn must highlight parent node');
  assert.equal(targetRow.classList.contains('prism-shuttle-pulse'), false, 'inert child must NOT be highlighted');
  for (const tid of blockedTimers) clearTimeout(tid);

  // Non-inert parent inside collapsed <details> expands <details> and focuses child control
  const detailsEl = doc.createElement('details');
  const openWrap = doc.createElement('div');
  openWrap.setAttribute('data-collapsed', '0');
  const openRow = doc.createElement('div');
  openRow.setAttribute('data-prism-control', 'codeLigatures');
  const focusBtn = doc.createElement('button');
  focusBtn.setAttribute('type', 'button');
  focusBtn.setAttribute('tabindex', '0');
  let btnFocused = false;
  focusBtn.focus = () => { btnFocused = true; };
  openRow.appendChild(focusBtn);
  openWrap.appendChild(openRow);
  detailsEl.appendChild(openWrap);
  fakeMain.appendChild(detailsEl);
  const openBlocked = [];
  const openTimers = new Set();
  const focusedOpen = ht.focusFieldIn(fakeMain, 'codeLigatures', 'prism-shuttle-pulse', openTimers, () => false, {
    onBlockedParent: (p) => openBlocked.push(p),
  });
  assert.equal(focusedOpen, openRow);
  assert.equal(openBlocked.length, 0, 'Non-inert parent must NOT trigger onBlockedParent');
  assert.equal(detailsEl.open, true, 'focusFieldIn must expand <details> when parent is not inert');
  assert.notEqual(detailsEl.getAttribute('open'), null, 'focusFieldIn must set open attribute on <details>');
  assert.equal(openRow.classList.contains('prism-shuttle-pulse'), true, 'focusFieldIn must highlight target row when not inert');
  assert.equal(btnFocused, true, 'focusFieldIn must focus child control when parent is not inert');
  for (const tid of openTimers) clearTimeout(tid);

  // 5) AI Profiles: openEd dirty guard on switching profiles + IME guard on Ctrl+S/Esc + llm-save-bindings failure error (no false success toast)
  const aiHost = doc.createElement('div');
  const aiModals = [], aiToasts = [], aiErrs = [];
  let bindingShouldFail = true;
  const aiState = {
    profiles: [
      { id: 'p1', name: 'Alpha', protocol: 'openai-compat', baseUrl: 'https://a.example.com/v1', hasApiKey: true, enabled: true },
      { id: 'p2', name: 'Beta', protocol: 'openai-compat', baseUrl: 'https://b.example.com/v1', hasApiKey: true, enabled: true },
    ],
    bindings: { thought: { mode: 'off', profileId: '' }, suggester: { enabled: false, profileId: '' }, promptEnhancer: { enabled: false, profileId: '' } },
  };
  const aiCtx = {
    doc, win, lang: 'zh-CN', uiKit: kit, bridges, store: win.__agPrismDockStore,
    el: bridges.createEl(doc), t: bridges.createTranslator({ lang: 'zh-CN' }),
    state: { lang: 'zh-CN', config: { language: 'zh-CN', thoughtTranslate: 'off' } },
    toast: (m, o) => aiToasts.push({ m, o }),
    showHumanError: (e) => aiErrs.push(e),
    openModal: (o) => { aiModals.push(o); return { close() {} }; },
    registerDirtyGuard: () => () => {}, onTabCleanup: () => () => {}, patchConfig: () => {},
    callDock: async (act) => {
      if (act === 'llm-state') return { ok: true, ...aiState };
      if (act === 'llm-validate-and-save') return { ok: true, profile: { id: 'p3', name: 'Gamma' }, state: { ...aiState, profiles: [...aiState.profiles, { id: 'p3', name: 'Gamma', enabled: true }] } };
      if (act === 'llm-save-bindings') return bindingShouldFail ? { ok: false, code: 'config_write_failed' } : { ok: true, state: aiState };
      return { ok: true, fallbackToNative: true };
    },
  };
  aiMod.render(aiHost, aiCtx);
  await new Promise((r) => setTimeout(r, 15));
  aiHost.querySelector('[data-dock-action="llm-edit-profile"][data-profile-id="p1"]').click();
  const edForm = aiHost.querySelector('[data-testid="prism-ai-profile-editor"]');
  const nameIp = edForm.querySelector('[data-dock-field="name"]');
  nameIp.value = 'Alpha Unsaved';
  nameIp.dispatchEvent({ type: 'input', target: nameIp });
  // IME composing Escape must NOT trigger askClose
  edForm.dispatchEvent({ type: 'keydown', key: 'Escape', isComposing: true, keyCode: 229, preventDefault() {}, stopPropagation() {} });
  assert.equal(aiModals.length, 0, 'IME composing Escape inside AI profile editor must be ignored');
  // Switching to edit p2 while p1 draft is dirty must open dirty-leave modal
  aiHost.querySelector('[data-dock-action="llm-edit-profile"][data-profile-id="p2"]').click();
  assert.equal(aiModals.length, 1, 'openEd must trigger dirty-draft confirmation modal before replacing dirty inline editor');
  // Discard switch, then test llm-save-bindings failure inside openBind
  aiModals[0].actions[1].onClick(() => {});
  const bindHost = doc.createElement('div');
  const bindCtx = { ...aiCtx, callDock: async (act) => act === 'llm-state' ? { ok: true, profiles: [], bindings: aiState.bindings } : aiCtx.callDock(act) };
  aiMod.render(bindHost, bindCtx);
  await new Promise((r) => setTimeout(r, 15));
  bindHost.querySelector('[data-dock-action="toggle-suggester"]').click();
  await new Promise((r) => setTimeout(r, 15));
  const bindEd = bindHost.querySelector('[data-testid="prism-ai-profile-editor"]');
  bindEd.querySelector('[data-dock-field="name"]').value = 'Gamma';
  bindEd.querySelector('[data-dock-field="baseUrl"]').value = 'https://c.example.com/v1';
  bindEd.querySelector('[data-dock-field="apiKey"]').value = 'sk-test-123';
  bindEd.querySelector('[data-dock-action="llm-validate-and-save"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(aiToasts.some((x) => x.o === 'ok' && x.m.includes('绑定')), false, 'Failed llm-save-bindings must NEVER toast profileSavedBound success');
  assert.ok(aiErrs.length >= 1, 'Failed llm-save-bindings must report unified 3-part human error');

  // 6) dock-we-props runPropsAct failure shows 3-part .dock-human-error card + showHumanError
  const weHost = doc.createElement('div');
  const weErrs = [];
  weMod.renderWePropsPanel(weHost, {
    doc, win, lang: 'zh-CN', uiKit: kit, bridges, el: bridges.createEl(doc), t: bridges.createTranslator({ lang: 'zh-CN' }),
    state: { lang: 'zh-CN', config: {} }, toast: () => {}, showHumanError: (e) => weErrs.push(e),
  }, {
    steamItem: { id: '42', title: 'Demo Scene' }, slotKey: 'dark',
    callWp: async (act) => act === 'we-scene-props-get'
      ? { ok: true, hasWeNativeOverrides: true, properties: [{ key: 'speed', type: 'slider', label: 'Speed', value: 1, min: 0, max: 2 }], values: { speed: 1 } }
      : { ok: false, code: 'config_write_failed' },
  });
  await new Promise((r) => setTimeout(r, 20));
  weHost.querySelector('[data-testid="prism-wp-we-sync-btn"]').click();
  await new Promise((r) => setTimeout(r, 20));
  const weErrBox = weHost.querySelector('[data-testid="prism-wp-we-save-error"]');
  assert.equal(weErrBox.hidden, false, 'runPropsAct failure must reveal 3-part .dock-human-error card');
  assert.ok(weErrs.length >= 1, 'runPropsAct failure must route through showHumanError');

  // 7) System -> Modules renders primary wallpaper (with sleeping scene DLC), filters out embedded effortSlider/projectPartitions, and removes hardcoded width:68% progress bar
  const modHost = doc.createElement('div');
  const sysSt = { lang: 'zh-CN', activeSubtab: 'modules', config: { language: 'zh-CN', showDownloadableContent: true } };
  sysMod.renderModules(modHost, {
    doc, win, lang: 'zh-CN', uiKit: kit, bridges, store: win.__agPrismDockStore,
    el: bridges.createEl(doc), t: bridges.createTranslator(sysSt), state: sysSt, toast: () => {},
    callDock: async (a) => a === 'modules-catalog' ? {
      ok: true,
      modules: [
        { id: 'wallpaper', group: 'standalone', category: 'visual', enabled: false, impactLevel: 'high-gpu', attachedDlcs: [{ id: 'wallpaper-scene-engine', installed: true, enabled: false, sleeping: true }] },
        { id: 'effortSlider', group: 'embedded', category: 'tools', enabled: true, impactLevel: 'light', attachedDlcs: [] },
        { id: 'projectPartitions', group: 'embedded', category: 'tools', enabled: true, impactLevel: 'light', attachedDlcs: [] },
      ],
    } : { ok: true, packs: [], installed: [] },
  });
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(modHost.querySelector('[data-module-id="wallpaper"]'), 'System Modules must render primary wallpaper card');
  assert.equal(modHost.querySelector('[data-module-id="effortSlider"]'), null, 'Embedded effortSlider lives in Workspace, not System Modules');
  assert.equal(modHost.querySelector('[data-module-id="projectPartitions"]'), null, 'Embedded projectPartitions lives in Workspace, not System Modules');
  const wpSceneDlc = modHost.querySelector('[data-dlc-id="wallpaper-scene-engine"]');
  assert.equal(wpSceneDlc.getAttribute('data-dlc-sleeping'), '1', 'wallpaper-scene-engine must display sleeping state when parent wallpaper disabled');
  assert.equal(fs.readFileSync(path.join(DOCK_DIR, 'dock-tab-system-modules.js'), 'utf8').includes('width:68%'), false, 'System Modules must not hardcode fake width:68% progress');
});

test('27. Dock Track 2 regressions: Appearance zoom/font/native bridge, AI clear-keys stale race, System hostLocalization gating, Shell/Trigger rollback & dirty rail guard', async () => {
  // 1) Appearance: electronNative zoom controls read webFrame zoomFactor, sync fire-and-forget IPC & resize events, uiFontSize writes patchConfig
  let zoomFactor = 1;
  const zoomOps = [];
  const winListeners = new Map();
  const tabCleanups = [];
  const { doc: appDoc, sandbox: appWin } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-appearance.js',
  ], {
    addEventListener: (ev, fn) => {
      if (!winListeners.has(ev)) winListeners.set(ev, new Set());
      winListeners.get(ev).add(fn);
    },
    removeEventListener: (ev, fn) => {
      winListeners.get(ev)?.delete(fn);
    },
    electronNative: {
      getZoomLevel: () => zoomFactor,
      zoomIn: () => {
        zoomOps.push('in');
        setTimeout(() => { zoomFactor = Math.pow(1.2, Math.round(Math.log(zoomFactor) / Math.log(1.2) * 2) / 2 + 0.5); }, 10);
      },
      zoomOut: () => {
        zoomOps.push('out');
        setTimeout(() => { zoomFactor = Math.pow(1.2, Math.round(Math.log(zoomFactor) / Math.log(1.2) * 2) / 2 - 0.5); }, 10);
      },
      resetZoom: () => {
        zoomOps.push('reset');
        setTimeout(() => { zoomFactor = 1; }, 10);
      },
    },
  });
  const appBridges = appWin.__agPrismDockBridges;
  const appPatches = [];
  const appDockCalls = [];
  const appState = { lang: 'zh-CN', config: { language: 'zh-CN', uiFontSize: 'default' } };
  const appHost = appDoc.createElement('div');
  appWin.__agPrismDockModules.appearance.render(appHost, {
    doc: appDoc, win: appWin, lang: 'zh-CN', uiKit: appWin.__agPrismDockUiKit, bridges: appBridges,
    store: appWin.__agPrismDockStore, el: appBridges.createEl(appDoc), t: appBridges.createTranslator(appState),
    state: appState, toast: () => {}, showHumanError: () => {},
    onTabCleanup: (fn) => tabCleanups.push(fn),
    patchConfig: (p) => { appPatches.push(p); Object.assign(appState.config, p); return Promise.resolve({ ok: true }); },
    callDock: async (a, p) => { appDockCalls.push({ a, p }); return { ok: true }; },
  });
  await new Promise((r) => setTimeout(r, 15));

  const zoomCtrl = appHost.querySelector('[data-testid="prism-dock-ctrl-hostZoom"]');
  const zoomReset = appHost.querySelector('[data-testid="prism-host-zoom-reset"]');
  const zoomIn = appHost.querySelector('[data-testid="prism-host-zoom-in"]');
  const zoomOut = appHost.querySelector('[data-testid="prism-host-zoom-out"]');
  assert.ok(zoomCtrl && zoomReset && zoomIn && zoomOut, 'Appearance must render hostZoom controls when electronNative exposes zoom APIs');
  assert.equal(zoomReset.textContent, '100%', 'zoomFactor=1 must display 100% (not 120%)');

  const waitZoom = async (expected) => {
    const deadline = Date.now() + 400;
    while (zoomReset.textContent !== expected && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 10));
    }
    return zoomReset.textContent;
  };

  zoomIn.click();
  assert.equal(await waitZoom('110%'), '110%', 'zoomIn (+0.5 step) must sync async fire-and-forget zoomFactor to 110%');

  zoomOut.click();
  assert.equal(await waitZoom('100%'), '100%', 'zoomOut (-0.5 step from 110%) must sync zoom percentage to 100%');
  zoomOut.click();
  assert.equal(await waitZoom('91%'), '91%', 'zoomOut (-0.5 step from 100%) must sync zoom percentage to 91%');

  zoomFactor = 1 / 1.2;
  for (const fn of winListeners.get('resize') || []) fn();
  assert.equal(zoomReset.textContent, '83%', 'External shortcut zoom (resize event) must sync zoom percentage immediately');

  zoomReset.click();
  assert.equal(await waitZoom('100%'), '100%', 'resetZoom must restore 100% display');
  assert.deepEqual(zoomOps, ['in', 'out', 'out', 'reset']);
  for (const fn of tabCleanups) fn();
  assert.equal((winListeners.get('resize') || new Set()).size, 0, 'onTabCleanup must detach resize listener');

  appHost.querySelector('[data-testid="prism-dock-uiFontSize-14px"]').click();
  assert.equal(appPatches.some((p) => p.uiFontSize === '14px'), true, 'Switching uiFontSize must write to patchConfig');
  assert.equal(appHost.querySelector('[data-testid="prism-app-open-native-appearance"]'), null, 'Appearance tab must not duplicate Native Appearance shortcut card (kept in System tab)');
  appHost.querySelector('[data-testid="prism-dock-preset-ultra"]').click();
  const ultraPatch = appPatches[appPatches.length - 1] || {};
  assert.equal(ultraPatch.motionLevel, 'ultra');
  assert.equal('mascot' in ultraPatch, false, 'Ultra scene preset must not silently enable mascot');

  // 2) System: language='auto' + navigator.languages=['en-US'] disables hostLocalization, switching to 'zh-CN' re-enables it
  const { doc: sysDoc, sandbox: sysWin } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
  ], {
    navigator: { language: 'en-US', languages: ['en-US'] },
  });
  const sysBridges = sysWin.__agPrismDockBridges;
  const sysPatches = [];
  const sysState = { lang: 'en', activeSubtab: 'general', config: { language: 'auto', hostLocalization: 'auto' } };
  const sysHost = sysDoc.createElement('div');
  sysWin.__agPrismDockModules.system.render(sysHost, {
    doc: sysDoc, win: sysWin, lang: 'en', uiKit: sysWin.__agPrismDockUiKit, bridges: sysBridges,
    store: sysWin.__agPrismDockStore, el: sysBridges.createEl(sysDoc), t: sysBridges.createTranslator(sysState, { doc: sysDoc, win: sysWin }),
    state: sysState, toast: () => {}, showHumanError: () => {},
    patchConfig: (p) => { sysPatches.push(p); Object.assign(sysState.config, p); return Promise.resolve({ ok: true }); },
    callDock: async () => ({ ok: true, snapshots: [] }),
    callRepo: async () => ({ ok: true }),
  });
  await new Promise((r) => setTimeout(r, 15));

  const hlSegAuto = sysHost.querySelector('[data-dock-setting="hostLocalization"]');
  assert.ok(hlSegAuto, 'System general must render hostLocalization segment');
  assert.equal(hlSegAuto.getAttribute('aria-disabled'), 'true', 'hostLocalization must be disabled when language=auto resolves to en-US');
  assert.equal(hlSegAuto.classList.contains('is-disabled'), true);
  assert.equal(Array.from(hlSegAuto.querySelectorAll('.dock-seg-btn')).every((b) => b.disabled === true), true);

  const langSel = sysHost.querySelector('[data-dock-setting="language"]');
  langSel.value = 'zh-CN';
  langSel.dispatchEvent({ type: 'change', target: langSel });
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(sysPatches.some((p) => p.language === 'zh-CN'), true, 'Changing language dropdown must patch language=zh-CN');
  const hlSegZh = sysHost.querySelector('[data-dock-setting="hostLocalization"]');
  assert.equal(hlSegZh.getAttribute('aria-disabled'), null, 'hostLocalization must re-enable after switching language to zh-CN');
  assert.equal(hlSegZh.classList.contains('is-disabled'), false);
  assert.equal(Array.from(hlSegZh.querySelectorAll('.dock-seg-btn')).every((b) => b.disabled === false), true);

  // 3) Shell/Trigger & AI: dockWidthPx=null not miscounted, __agPrismSettingResolve rollback, ai-clear-keys + stale llm-state guard + AI dirty rail click guard
  const settingPayloads = [];
  const dockCalls = [];
  let resolveLateLlm = null;
  const { doc, sandbox: win } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-appearance.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    'dock-host-trigger.js', 'dock-shell.js',
  ], {
    navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    removeEventListener() {},
    __agPrismSetting: (raw) => { settingPayloads.push(JSON.parse(raw)); },
    __agPrismDockCall: (raw) => {
      const req = JSON.parse(raw);
      dockCalls.push(req);
      if (req.action === 'llm-state') {
        return new Promise((resolve) => { resolveLateLlm = resolve; });
      }
      if (req.action === 'host-bridge-probe') {
        return Promise.resolve({ ok: true, status: 'migrated_to_appearance', targetTab: 'Appearance' });
      }
      if (req.action === 'llm-validate-and-save') {
        return Promise.resolve({
          ok: true,
          profile: { id: 'p1', name: 'Live', protocol: 'openai-compat', baseUrl: 'https://a.example.com/v1', hasApiKey: true, enabled: true },
          state: {
            profiles: [{ id: 'p1', name: 'Live', protocol: 'openai-compat', baseUrl: 'https://a.example.com/v1', hasApiKey: true, apiKey: 'sk-...live', enabled: true }],
            bindings: { thought: { mode: 'llm', profileId: 'p1', modelOverride: '' }, suggester: { enabled: true, profileId: 'p1', modelOverride: '' }, promptEnhancer: { enabled: false, profileId: '', modelOverride: '' } },
          },
        });
      }
      if (req.action === 'ai-clear-keys') {
        return Promise.resolve({
          ok: true,
          clearedCount: 1,
          pausedBindings: ['thought', 'suggester'],
          apiKeysCleared: true,
          state: {
            profiles: [{ id: 'p1', name: 'Live', protocol: 'openai-compat', baseUrl: 'https://a.example.com/v1', hasApiKey: false, apiKey: '', enabled: true }],
            bindings: { thought: { mode: 'machine', profileId: '', modelOverride: '' }, suggester: { enabled: false, status: 'PAUSED_NEEDS_PROFILE', profileId: '', modelOverride: '' }, promptEnhancer: { enabled: false, profileId: '', modelOverride: '' } },
          },
          config: { thoughtTranslate: 'machine', hiddenDockTabs: '' },
        });
      }
      return Promise.resolve({ ok: true });
    },
  });

  const dock = win.__agPrismDock;
  const ht = win.__agPrismDockHostTrigger;
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');

  try {
    // features: { dockWidthPx: null } must NOT be miscounted as a modified item
  dock.sync({ language: 'auto', hiddenDockTabs: '', features: { dockWidthPx: null } });
  const nullWidthMods = ht.collectMods(dock.getState(), win.__agPrismDockStore.DEFAULT_CONFIG, new Set(), win.__agPrismDockStore);
  assert.equal(nullWidthMods.some((m) => m.key === 'features.dockWidthPx'), false, 'features.dockWidthPx=null must not appear in collectMods');
  assert.equal(dock.getState().modifiedCount, 0, 'features.dockWidthPx=null must keep modifiedCount at 0');

  // __agPrismSettingResolve(id, { ok: false }) must roll back UI and modifiedCount
  dock.open({ tab: 'appearance' });
  assert.equal(dock.getState().modifiedCount, 0);
  hostEl.querySelector('[data-testid="prism-dock-ambientIntensity-35"]').click();
  assert.equal(dock.getState().config.ambientIntensity, '35');
  assert.equal(dock.getState().modifiedCount, 1);
  assert.equal(hostEl.querySelector('.modified-pill').getAttribute('data-count'), '1');
  assert.equal(hostEl.querySelector('[data-testid="prism-dock-ambientIntensity-35"]').getAttribute('aria-pressed'), 'true');
  assert.equal(hostEl.querySelector('[data-testid="prism-dock-reset-ambientIntensity"]').hidden, false);
  assert.equal(settingPayloads.length, 1);

  win.__agPrismSettingResolve(settingPayloads[0].id, { ok: false, code: 'config_write_failed' });
  assert.equal(dock.getState().config.ambientIntensity, '100', 'Failed setting resolve must roll back config value');
  assert.equal(dock.getState().modifiedCount, 0, 'Failed setting resolve must roll back modifiedCount to 0');
  assert.equal(hostEl.querySelector('.modified-pill').getAttribute('data-count'), '0');
  assert.equal(hostEl.querySelector('.modified-pill').classList.contains('is-hidden'), true);
  assert.equal(hostEl.querySelector('[data-testid="prism-dock-ambientIntensity-100"]').getAttribute('aria-pressed'), 'true');
  assert.equal(hostEl.querySelector('[data-testid="prism-dock-ambientIntensity-35"]').getAttribute('aria-pressed'), 'false');
  assert.equal(hostEl.querySelector('[data-testid="prism-dock-reset-ambientIntensity"]').hidden, true);

  // Switch to AI tab while initial llm-state (#1) remains pending in-flight
  dock.sync({ thoughtTranslate: 'ai' });
  dock.switchTab('ai');
  assert.equal(typeof resolveLateLlm, 'function', 'Initial llm-state request must be captured');

  // Create & save a live profile first so clear-all-api-keys becomes visible and bindings are active
  hostEl.querySelector('[data-dock-action="llm-add-profile"]').click();
  const addEd = hostEl.querySelector('[data-testid="prism-ai-profile-editor"]');
  addEd.querySelector('[data-dock-field="name"]').value = 'Live';
  addEd.querySelector('[data-dock-field="baseUrl"]').value = 'https://a.example.com/v1';
  addEd.querySelector('[data-dock-field="apiKey"]').value = 'sk-live-secret';
  addEd.querySelector('[data-dock-action="llm-validate-and-save"]').click();
  await new Promise((r) => setTimeout(r, 15));

  // Re-clicking current AI tab rail button while AI editor has a dirty draft must NOT destroy editor
  hostEl.querySelector('[data-dock-action="llm-edit-profile"][data-profile-id="p1"]').click();
  const dirtyEd = hostEl.querySelector('[data-testid="prism-ai-profile-editor"]');
  const dirtyName = dirtyEd.querySelector('[data-dock-field="name"]');
  dirtyName.value = 'Dirty Draft Retained';
  dirtyName.dispatchEvent({ type: 'input', target: dirtyName });
  hostEl.querySelector('.rail-btn[data-tab="ai"]').click();
  const modalLayer = hostEl.querySelector('.dock-modal-layer');
  assert.equal(modalLayer.hidden, true, 'Re-clicking active AI rail button must not trigger dirty-leave modal');
  assert.equal(hostEl.querySelector('[data-testid="prism-ai-profile-editor"]'), dirtyEd, 'Re-clicking active AI rail button must not destroy dirty editor');
  assert.equal(dirtyEd.querySelector('[data-dock-field="name"]').value, 'Dirty Draft Retained');

  // Discard dirty draft cleanly before testing ai-clear-keys
  dirtyEd.querySelector('[data-dock-action="llm-cancel-editor"]').click();
  assert.equal(modalLayer.hidden, false);
  modalLayer.querySelector('.dock-modal-actions').querySelector('.is-danger').click();
  assert.equal(hostEl.querySelector('[data-testid="prism-ai-profile-editor"]'), null);

  const clearBtn = hostEl.querySelector('[data-dock-action="clear-all-api-keys"]');
  assert.ok(clearBtn, 'clear-all-api-keys button must be rendered in AI footer');
  assert.equal(clearBtn.hidden, false, 'Saved profile key must keep clear-all-api-keys button visible');
  assert.equal(hostEl.querySelector('[data-dock-setting="thoughtTranslate"]').querySelector('[data-value="ai"]').getAttribute('aria-checked'), 'true');
  assert.equal(hostEl.querySelector('[data-dock-action="toggle-suggester"]').getAttribute('aria-checked'), 'true');

  // Trigger ai-clear-keys and confirm in modal
  clearBtn.click();
  assert.equal(modalLayer.hidden, false, 'Clicking clear-all-api-keys must open confirmation modal');
  modalLayer.querySelector('.dock-modal-actions').querySelector('.is-danger').click();
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(dock.getState().activeTab, 'ai', 'ai-clear-keys must remain on AI tab');
  assert.equal(hostEl.querySelector('[data-dock-action="clear-all-api-keys"]').hidden, true, 'clear-all-api-keys must hide once keys are cleared');
  assert.equal(hostEl.querySelector('[data-dock-setting="thoughtTranslate"]').querySelector('[data-value="machine"]').getAttribute('aria-checked'), 'true', 'Bindings must refresh thoughtTranslate to machine');
  assert.equal(hostEl.querySelector('[data-dock-action="toggle-suggester"]').getAttribute('aria-checked'), 'false', 'Bindings must pause suggester');
  assert.ok(hostEl.querySelector('[data-paused-feature="suggester"]'), 'Paused suggester banner must render after clearing keys');
  assert.equal(dockCalls.some((c) => c.action === 'module-disable'), false, 'ai-clear-keys must never trigger module-disable');
  assert.equal(dock.getState().config.hiddenDockTabs, '', 'ai-clear-keys must never modify hiddenDockTabs');

  // Resolve stale/late initial llm-state containing old keys: must be ignored without overwriting cleared keys
  resolveLateLlm({
    ok: true,
    profiles: [{ id: 'p_stale', name: 'Stale Old', protocol: 'openai-compat', baseUrl: 'https://stale.example.com/v1', hasApiKey: true, apiKey: 'sk-...old9', enabled: true }],
    bindings: { thought: { mode: 'llm', profileId: 'p_stale' }, suggester: { enabled: true, profileId: 'p_stale' } },
  });
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(hostEl.querySelector('[data-dock-action="clear-all-api-keys"]').hidden, true, 'Late stale llm-state must not restore cleared keys');
  assert.equal(hostEl.textContent.includes('Stale Old'), false, 'Late stale llm-state must not overwrite profile list');
  assert.equal(hostEl.textContent.includes('sk-...old9'), false);
  assert.equal(hostEl.querySelector('[data-dock-setting="thoughtTranslate"]').querySelector('[data-value="machine"]').getAttribute('aria-checked'), 'true');
  assert.equal(hostEl.querySelector('[data-dock-action="toggle-suggester"]').getAttribute('aria-checked'), 'false');
  assert.equal(dockCalls.some((c) => c.action === 'module-disable'), false);
  assert.equal(dock.getState().config.hiddenDockTabs, '');
  } finally {
    dock.destroy();
  }
});

test('28. Redteam P1-2..P1-6 frontend regressions: AI draft retention & autoFetch, WP toggle race/fail, fresh configVersion>=2 modifiedCount=0, navigated=false toast & settings-panel open-dock guard', async () => {
  const settingsPanel = require(path.join(ROOT, 'settings-panel.js'));
  const i18nLocales = require(path.join(ROOT, 'i18n-locales.js'));
  const schema = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));

  // A) P1-2: AI dirty inline draft preservation on onMut + ai-clear-keys
  {
    const { doc, sandbox } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
      'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    ], {
      navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    });
    const bridges = sandbox.__agPrismDockBridges;
    const state = { lang: 'zh-CN', config: { language: 'zh-CN', thoughtTranslate: 'ai' } };
    const el = bridges.createEl(doc);
    const t = bridges.createTranslator(state, { doc, win: sandbox });
    const modalLayer = doc.createElement('div');
    modalLayer.className = 'dock-modal-layer';
    modalLayer.hidden = true;
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    doc.body.appendChild(modalLayer);

    let profiles = [
      { id: 'p1', name: 'Primary P1', protocol: 'openai-compat', baseUrl: 'https://p1.example.com/v1', apiKey: 'sk-...1111', hasApiKey: true, defaultModel: 'm1', enabled: true, usedBy: ['thought', 'suggester'] },
      { id: 'p2', name: 'Backup P2', protocol: 'openai-compat', baseUrl: 'https://p2.example.com/v1', apiKey: 'sk-...2222', hasApiKey: true, defaultModel: 'm2', enabled: true, usedBy: [] },
    ];
    let bindings = {
      thought: { mode: 'llm', profileId: 'p1', modelOverride: '' },
      suggester: { enabled: true, profileId: 'p1', modelOverride: '' },
      promptEnhancer: { enabled: false, profileId: '', modelOverride: '' },
    };
    const ctx = {
      doc, win: sandbox, lang: 'zh-CN',
      uiKit: sandbox.__agPrismDockUiKit, bridges, el, t, state,
      toast: () => {},
      showHumanError: (err, o) => bridges.showHumanError(err, { ctx, ...o }),
      openModal: (o) => bridges.openModal(modalLayer, o, { el, t, doc, win: sandbox, state, toastTimers: new Set(), isDestroyed: () => false }),
      patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
      callDock: async (action, payload) => {
        if (action === 'host-bridge-probe') return { ok: true, status: 'migrated_to_appearance', targetTab: 'Appearance' };
        if (action === 'llm-state') return { ok: true, profiles, bindings };
        if (action === 'llm-set-profile-enabled') {
          profiles = profiles.map((p) => (p.id === payload.id ? { ...p, enabled: Boolean(payload.enabled) } : p));
          return { ok: true, state: { profiles, bindings }, fallbackSummary: { rebound: {}, degraded: {} } };
        }
        if (action === 'ai-clear-keys') {
          profiles = profiles.map((p) => ({ ...p, apiKey: '', hasApiKey: false }));
          bindings = {
            thought: { mode: 'machine', profileId: '', modelOverride: '' },
            suggester: { enabled: false, status: 'PAUSED_NEEDS_PROFILE', profileId: '', modelOverride: '' },
            promptEnhancer: { enabled: false, profileId: '', modelOverride: '' },
          };
          return { ok: true, clearedCount: 2, pausedBindings: ['thought', 'suggester'], apiKeysCleared: true, state: { profiles, bindings }, config: { thoughtTranslate: 'machine' } };
        }
        return { ok: true };
      },
    };

    sandbox.__agPrismDockModules.ai.render(host, ctx);
    await new Promise((r) => setTimeout(r, 15));

    host.querySelector('[data-dock-action="llm-edit-profile"][data-profile-id="p1"]').click();
    const editorEl = host.querySelector('[data-testid="prism-ai-profile-editor"]');
    assert.ok(editorEl, 'P1-2: inline editor must mount for p1');
    const nameInp = editorEl.querySelector('[data-dock-field="name"]');
    nameInp.value = 'Unsaved Draft Name';
    nameInp.dispatchEvent({ type: 'input', target: nameInp });
    assert.equal(editorEl.querySelector('[data-testid="prism-ai-unsaved-badge"]').hidden, false, 'P1-2: unsaved badge must be visible when dirty');

    host.querySelector('[data-dock-action="llm-toggle-profile"][data-profile-id="p2"]').click();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(host.querySelector('[data-testid="prism-ai-profile-editor"]'), editorEl, 'P1-2: toggling p2 must keep exact dirty editor DOM node mounted');
    assert.equal(editorEl.querySelector('[data-dock-field="name"]').value, 'Unsaved Draft Name', 'P1-2: toggling p2 must preserve unsaved draft value');
    const p2Card = host.querySelector('.profile-list').querySelector('[data-profile-id="p2"]');
    assert.equal(p2Card.getAttribute('data-profile-enabled'), '0', 'P1-2: p2 card must reflect disabled state');

    const clearBtn = host.querySelector('[data-dock-action="clear-all-api-keys"]');
    assert.equal(clearBtn.hidden, false, 'P1-2: clear-all-api-keys must be visible before clearing');
    clearBtn.click();
    assert.equal(modalLayer.hidden, false, 'P1-2: clear-all-api-keys must open confirmation modal');
    modalLayer.querySelector('.dock-modal-actions').querySelector('.is-danger').click();
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(host.querySelector('[data-testid="prism-ai-profile-editor"]'), editorEl, 'P1-2: ai-clear-keys must keep exact dirty editor DOM node mounted');
    assert.equal(editorEl.querySelector('[data-dock-field="name"]').value, 'Unsaved Draft Name', 'P1-2: ai-clear-keys must preserve unsaved draft value');
    const cardKeyBadges = Array.from(host.querySelector('.profile-list').querySelectorAll('.dock-badge-key'));
    assert.equal(cardKeyBadges.length, 2, 'P1-2: both profile cards must render key badges');
    assert.equal(cardKeyBadges.every((b) => b.textContent === '未设密钥'), true, 'P1-2: saved cards must show no-key badge after ai-clear-keys');
    assert.equal(host.querySelector('[data-dock-action="clear-all-api-keys"]').hidden, true, 'P1-2: clear-all-api-keys button must hide after clearing');
    assert.equal(host.querySelector('[data-dock-action="toggle-suggester"]').getAttribute('aria-checked'), 'false', 'P1-2: suggester must pause after clearing keys');
    assert.ok(host.querySelector('[data-paused-feature="suggester"]'), 'P1-2: paused suggester banner must appear');
    host.querySelector('#ai-profiles-section')?.__agAiEditorDispose?.();
  }

  // B) P1-5: AI profile aF re-fetch on protocol/URL/key change & silent auto-fetch never mutating defaultModel
  {
    const { doc, sandbox } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
      'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    ], {
      navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    });
    const bridges = sandbox.__agPrismDockBridges;
    const state = { lang: 'zh-CN', config: { language: 'zh-CN', thoughtTranslate: 'off' } };
    const fetchCalls = [];
    const host = doc.createElement('div');
    doc.body.appendChild(host);

    const ctx = {
      doc, win: sandbox, lang: 'zh-CN',
      uiKit: sandbox.__agPrismDockUiKit, bridges,
      el: bridges.createEl(doc),
      t: bridges.createTranslator(state, { doc, win: sandbox }),
      state,
      toast: () => {},
      showHumanError: () => {},
      callDock: async (action, payload) => {
        if (action === 'host-bridge-probe') return { ok: true, status: 'migrated_to_appearance', targetTab: 'Appearance' };
        if (action === 'llm-state') return { ok: true, profiles: [], bindings: {} };
        if (action === 'llm-fetch-models') {
          fetchCalls.push(payload);
          const u = payload?.draft?.baseUrl || '';
          if (u === 'https://a.example.com/v1') return { ok: true, models: ['model-a1', 'model-a2'] };
          return { ok: true, models: ['model-b1'] };
        }
        return { ok: true };
      },
    };

    sandbox.__agPrismDockModules.ai.render(host, ctx);
    await new Promise((r) => setTimeout(r, 15));

    host.querySelector('[data-dock-action="llm-add-profile"]').click();
    const ed = host.querySelector('[data-testid="prism-ai-profile-editor"]');
    assert.ok(ed, 'P1-5: add-profile inline editor must open');
    const protoSel = ed.querySelector('[data-dock-field="protocol"]');
    const urlInp = ed.querySelector('[data-dock-field="baseUrl"]');
    const keyInp = ed.querySelector('[data-dock-field="apiKey"]');
    const modelInp = ed.querySelector('[data-dock-field="defaultModel"]');
    assert.equal(modelInp.value, '');

    urlInp.value = 'https://a.example.com/v1';
    keyInp.value = 'sk-alpha-1111';
    keyInp.dispatchEvent({ type: 'blur', target: keyInp });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(fetchCalls.length, 1, 'P1-5: initial blur with URL + key must trigger silent llm-fetch-models');
    assert.equal(modelInp.value, '', 'P1-5: silent auto-fetch must NOT auto-fill defaultModel');
    const sl1 = ed.querySelector('[data-testid="prism-ai-model-select"]');
    assert.ok(sl1, 'P1-5: model dropdown must render after silent fetch');
    assert.ok(sl1.querySelector('option[value=""]'), 'P1-5: silent dropdown must include empty placeholder option');
    assert.deepEqual(
      Array.from(sl1.querySelectorAll('option')).map((o) => o.value),
      ['', 'model-a1', 'model-a2'],
      'P1-5: silent dropdown must contain placeholder plus fetched models',
    );
    assert.equal(sl1.value, '', 'P1-5: silent dropdown must keep empty value selected');

    urlInp.value = 'https://b.example.com/v1';
    urlInp.dispatchEvent({ type: 'blur', target: urlInp });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(fetchCalls.length, 2, 'P1-5: changing baseUrl must trigger a 2nd llm-fetch-models call');
    assert.equal(fetchCalls[1].draft.baseUrl, 'https://b.example.com/v1');
    const sl2 = ed.querySelector('[data-testid="prism-ai-model-select"]');
    assert.deepEqual(Array.from(sl2.querySelectorAll('option')).map((o) => o.value), ['', 'model-b1']);
    assert.equal(modelInp.value, '', 'P1-5: 2nd silent auto-fetch must still keep defaultModel empty');

    keyInp.value = 'sk-beta-2222';
    keyInp.dispatchEvent({ type: 'blur', target: keyInp });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(fetchCalls.length, 3, 'P1-5: changing apiKey must trigger a 3rd llm-fetch-models call');
    assert.equal(fetchCalls[2].draft.apiKey, 'sk-beta-2222');

    protoSel.value = 'gemini';
    protoSel.dispatchEvent({ type: 'change', target: protoSel });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(fetchCalls.length, 4, 'P1-5: changing protocol must trigger a 4th llm-fetch-models call');
    assert.equal(fetchCalls[3].draft.protocol, 'gemini');

    host.querySelector('#ai-profiles-section')?.__agAiEditorDispose?.();
  }

  // C) P1-3: Wallpaper master switch concurrent svSeq race, failure no-refresh rollback, and await patchConfig
  {
    const { doc, sandbox } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
      'dock-wp-gallery.js', 'dock-tab-wallpaper.js',
    ], {
      navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    });
    const bridges = sandbox.__agPrismDockBridges;
    const wpStore = sandbox.__agPrismDockStore.createDockStore({
      config: { language: 'zh-CN', themeOverride: 'auto' },
      lang: 'zh-CN',
    });
    const baseSlots = { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } }, light: {} };
    const wpState = {
      config: { language: 'zh-CN', themeOverride: 'auto' },
      resolvedTheme: 'dark',
      activeSubtab: 'gallery',
      wallpaper: {
        enabled: false,
        preWallpaperTheme: 'auto',
        config: { enabled: false, preWallpaperTheme: 'auto', slots: baseSlots, library: { recent: [], favorites: [] } },
      },
    };
    const saveResolvers = [];
    let refreshCount = 0;
    let patchImpl = async () => ({ ok: true });
    const wpCtx = {
      doc, win: sandbox, lang: 'zh-CN',
      store: wpStore, uiKit: sandbox.__agPrismDockUiKit, bridges,
      el: bridges.createEl(doc),
      t: bridges.createTranslator(wpState, { doc, win: sandbox }),
      state: wpState,
      toast: () => {},
      showHumanError: () => {},
      patchConfig: (p, o) => patchImpl(p, o),
      refresh: () => { refreshCount += 1; },
      callWallpaper: (action) => {
        if (action === 'save-config') return new Promise((resolve) => { saveResolvers.push(resolve); });
        return Promise.resolve({ ok: true });
      },
    };
    const wpHost = doc.createElement('div');
    doc.body.appendChild(wpHost);
    sandbox.__agPrismDockModules.wallpaper.render(wpHost, wpCtx);

    const sw = wpHost.querySelector('[data-testid="prism-wp-master-enabled"]');
    assert.ok(sw, 'P1-3: wallpaper master switch must render');
    assert.equal(sw.getAttribute('aria-checked'), 'false');

    // Case 1: Concurrent clicks out-of-order (r1 resolves first -> stale, ignored; r2 resolves second -> commits)
    sw.click();
    sw.click();
    assert.equal(saveResolvers.length, 2, 'P1-3: two concurrent clicks must queue two save-config calls');
    saveResolvers[0]({ ok: true, config: { enabled: true, preWallpaperTheme: 'auto', slots: baseSlots } });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(wpStore.getState().wallpaper.config.enabled, false, 'P1-3: stale r1 must not overwrite store enabled=false');
    assert.equal(wpState.wallpaper.config.enabled, false, 'P1-3: stale r1 must not overwrite state.wallpaper.config.enabled=false');
    assert.equal(refreshCount, 0, 'P1-3: stale r1 must not trigger refresh');

    saveResolvers[1]({ ok: true, config: { enabled: false, preWallpaperTheme: 'auto', slots: baseSlots } });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(wpStore.getState().wallpaper.config.enabled, false, 'P1-3: r2 must keep store enabled=false');
    assert.equal(refreshCount, 1, 'P1-3: latest r2 must trigger refresh exactly once');

    // Case 2: Failure skips refresh and rolls back enabled + switch aria-checked
    const refreshCountBefore = refreshCount;
    sw.click();
    assert.equal(saveResolvers.length, 3);
    saveResolvers[2]({ ok: false, code: 'config_write_failed' });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(wpState.wallpaper.config.enabled, false, 'P1-3: failed save-config must roll back state enabled=false');
    assert.equal(wpStore.getState().wallpaper.config.enabled, false, 'P1-3: failed save-config must roll back store enabled=false');
    assert.equal(sw.getAttribute('aria-checked'), 'false', 'P1-3: failed save-config must roll back switch aria-checked=false');
    assert.equal(refreshCount, refreshCountBefore, 'P1-3: failed save-config must NOT call refresh');

    // Case 3: Closing awaits patchConfig before calling refresh when __agPrismToggleTheme is absent
    assert.equal(sandbox.__agPrismToggleTheme, undefined);
    wpState.wallpaper.enabled = true;
    wpState.wallpaper.preWallpaperTheme = 'light';
    wpState.wallpaper.config.enabled = true;
    wpState.wallpaper.config.preWallpaperTheme = 'light';
    wpState.config.themeOverride = 'dark';
    wpStore.setWallpaperState({ enabled: true, preWallpaperTheme: 'light', config: wpState.wallpaper.config });
    sw.setAttribute('aria-checked', 'true');

    let resPatch = null;
    const patchCalls = [];
    patchImpl = (p) => {
      patchCalls.push({ ...p });
      return new Promise((resolve) => { resPatch = () => resolve({ ok: true }); });
    };
    const refreshBeforeClose = refreshCount;
    sw.click();
    assert.equal(saveResolvers.length, 4);
    saveResolvers[3]({ ok: true, config: { enabled: false, preWallpaperTheme: 'light', slots: baseSlots } });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(typeof resPatch, 'function', 'P1-3: turning off wallpaper must call patchConfig to restore preWallpaperTheme');
    assert.deepEqual(patchCalls, [{ themeOverride: 'light' }]);
    assert.equal(refreshCount, refreshBeforeClose, 'P1-3: refresh must wait until patchConfig resolves');

    resPatch();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(refreshCount, refreshBeforeClose + 1, 'P1-3: refresh must run after patchConfig resolves');

    // Case 4 (P1-B): Rapid double-click (ON then OFF) where BOTH save-config fail -> rolls back to lastCommitted (false), NOT inverted to true
    patchImpl = async () => ({ ok: true });
    assert.equal(wpState.wallpaper.config.enabled, false);
    assert.equal(sw.getAttribute('aria-checked'), 'false');
    const refreshBeforeDoubleFail = refreshCount;
    sw.click();
    sw.click();
    assert.equal(saveResolvers.length, 6, 'P1-B: rapid double-click must queue two save-config calls');
    saveResolvers[4]({ ok: false, code: 'config_write_failed' });
    saveResolvers[5]({ ok: false, code: 'config_write_failed' });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(wpStore.getState().wallpaper.config.enabled, false, 'P1-B: double-fail must keep store enabled=false (no inversion)');
    assert.equal(wpState.wallpaper.config.enabled, false, 'P1-B: double-fail must keep state enabled=false (no inversion)');
    assert.equal(sw.getAttribute('aria-checked'), 'false', 'P1-B: double-fail must keep switch aria-checked=false');
    assert.equal(refreshCount, refreshBeforeDoubleFail, 'P1-B: double-fail must not trigger refresh');

    // Case 5 (P1-B): Rapid double-click where seq=1 succeeds (enabled=true) then seq=2 fails -> rolls back to server truth lastCommitted (true)
    const refreshBeforePartialFail = refreshCount;
    sw.click();
    sw.click();
    assert.equal(saveResolvers.length, 8);
    saveResolvers[6]({ ok: true, config: { enabled: true, preWallpaperTheme: 'auto', slots: baseSlots } });
    await new Promise((r) => setTimeout(r, 15));
    saveResolvers[7]({ ok: false, code: 'config_write_failed' });
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(wpStore.getState().wallpaper.config.enabled, true, 'P1-B: seq=1 success + seq=2 fail must roll back store to server truth enabled=true');
    assert.equal(wpState.wallpaper.config.enabled, true, 'P1-B: seq=1 success + seq=2 fail must roll back state to server truth enabled=true');
    assert.equal(sw.getAttribute('aria-checked'), 'true', 'P1-B: seq=1 success + seq=2 fail must roll back switch aria-checked=true');
    assert.equal(refreshCount, refreshBeforePartialFail, 'P1-B: failed seq=2 rollback must not trigger refresh');

    // Case 6 (Round 3 P1-2): Rapid OFF->ON->OFF where seq=N+1 fails FIRST then seq=N resolves LATE as ok:true with svInFlight===0 -> UI syncs to true
    wpState.wallpaper.enabled = false;
    wpState.wallpaper.preWallpaperTheme = 'auto';
    wpState.wallpaper.config.enabled = false;
    wpState.wallpaper.config.preWallpaperTheme = 'auto';
    wpStore.setWallpaperState({ enabled: false, preWallpaperTheme: 'auto', config: wpState.wallpaper.config });
    sw.setAttribute('aria-checked', 'false');
    // Re-render once while svInFlight===0 so lastCommitted anchors at enabled=false
    sandbox.__agPrismDockModules.wallpaper.render(wpHost, wpCtx);
    const sw6 = wpHost.querySelector('[data-testid="prism-wp-master-enabled"]');
    const refreshBeforeLateWin = refreshCount;
    sw6.click();
    sw6.click();
    assert.equal(saveResolvers.length, 10);
    saveResolvers[9]({ ok: false, code: 'config_write_failed' });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(sw6.getAttribute('aria-checked'), 'false', 'Round 3 P1-2: first-failing newer seq rolls back to false while older req is still in flight');
    saveResolvers[8]({ ok: true, config: { enabled: true, preWallpaperTheme: 'auto', slots: baseSlots } });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(wpStore.getState().wallpaper.config.enabled, true, 'Round 3 P1-2: late-succeeding older req with svInFlight===0 must sync store to enabled=true');
    assert.equal(wpState.wallpaper.config.enabled, true, 'Round 3 P1-2: late-succeeding older req with svInFlight===0 must sync state to enabled=true');
    assert.equal(sw6.getAttribute('aria-checked'), 'true', 'Round 3 P1-2: late-succeeding older req with svInFlight===0 must sync switch aria-checked=true');
    assert.equal(refreshCount, refreshBeforeLateWin, 'Round 3 P1-2: stale-seq reconciliation must not trigger refresh');
  }

  // D) P1-4: collectMods fresh install configVersion >= 2 returns modifiedCount === 0 vs legacy < 2
  {
    const { doc, sandbox: win } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-host-trigger.js', 'dock-shell.js',
    ], {
      navigator: { language: 'zh-CN', languages: ['zh-CN'] },
      MutationObserver: class { observe() {} disconnect() {} },
      addEventListener() {},
      removeEventListener() {},
    });
    const ht = win.__agPrismDockHostTrigger;
    const store = win.__agPrismDockStore;
    const freshCfg = schema.createFreshInstallConfig();
    const freshDock = win.__agPrismDock.createDockShell({ window: win, document: doc, config: freshCfg });
    try {
      assert.equal(freshCfg.configVersion, 2);
      assert.equal(freshCfg.homeRipple, false);
      assert.equal(freshCfg.homeGlow, false);
      assert.equal(freshCfg.hiddenDockTabs, 'wallpaper,mascot,ai');
      assert.equal(freshCfg.mascot, 'off');
      assert.equal(freshCfg.convRipple, 'off');

      assert.equal(
        ht.collectMods({ config: freshCfg }, store.DEFAULT_CONFIG, new Set(), store).length,
        0,
        'P1-4: fresh install configVersion>=2 must have 0 collectMods entries',
      );
      assert.equal(freshDock.getState().modifiedCount, 0, 'P1-4: fresh createDockShell must report modifiedCount === 0');

      const schemaDefMods = ht.collectMods({ config: freshCfg }, schema.DEFAULT_CONFIG, new Set(), store);
      assert.equal(
        schemaDefMods.some((m) => m.key === 'configVersion'),
        false,
        'P1-4: passing schema.DEFAULT_CONFIG as DEF must never count configVersion',
      );

      const legacyMods = ht.collectMods(
        { config: { ...store.DEFAULT_CONFIG, configVersion: 1, homeGlow: false } },
        store.DEFAULT_CONFIG,
        new Set(),
        store,
      );
      assert.ok(legacyMods.length >= 1, 'P1-4: legacy configVersion=1 with homeGlow=false must report modification');
      assert.ok(legacyMods.some((m) => m.key === 'homeGlow' && m.defVal === true && m.current === false));

      const freshGlowOnMods = ht.collectMods(
        { config: { ...freshCfg, homeGlow: true } },
        store.DEFAULT_CONFIG,
        new Set(),
        store,
      );
      assert.ok(
        freshGlowOnMods.some((m) => m.key === 'homeGlow' && m.defVal === false && m.current === true),
        'P1-4: fresh configVersion=2 turning homeGlow=true must report homeGlow with defVal=false',
      );
    } finally {
      freshDock.destroy();
      win.__agPrismDock?.destroy?.();
    }
  }

  // E) P1-6 / P1-A: host-bridge-open-appearance real backend contract (openedSettings=true fallback vs openedSettings=false error) across Appearance, System, AI, and Bridges
  {
    // 1) Appearance tab: openedSettings=true + navigated=false -> info toast, 0 errors; openedSettings=false -> showHumanError
    const { doc: appDoc, sandbox: appWin } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-appearance.js',
    ]);
    const appBridges = appWin.__agPrismDockBridges;
    const appState = { lang: 'zh-CN', resolvedTheme: 'dark', config: { ...appWin.__agPrismDockStore.DEFAULT_CONFIG, language: 'zh-CN' } };
    const appToasts = [];
    const appErrs = [];
    let appBridgeResp = { ok: false, navigated: false, openedSettings: true, reason: 'appearance_nav_missing', fallbackToNative: true };
    const appHost = appDoc.createElement('div');
    appDoc.body.appendChild(appHost);
    appWin.__agPrismDockModules.appearance.render(appHost, {
      doc: appDoc, win: appWin, lang: 'zh-CN',
      uiKit: appWin.__agPrismDockUiKit, bridges: appBridges, store: appWin.__agPrismDockStore,
      el: appBridges.createEl(appDoc), t: appBridges.createTranslator(appState, { doc: appDoc, win: appWin }),
      state: appState,
      toast: (msg, tone) => appToasts.push({ msg, tone }),
      showHumanError: (e) => appErrs.push(e),
      patchConfig: async () => ({ ok: true }),
      callDock: async (action) => {
        if (action === 'host-bridge-open-appearance') return appBridgeResp;
        return { ok: true };
      },
    });
    assert.equal(appHost.querySelector('[data-testid="prism-app-open-native-appearance"]'), null, 'Appearance tab must omit redundant Native Appearance card');

    // 2) System tab (general): openedSettings=true + navigated=false -> info toast, 0 errors; openedSettings=false -> showHumanError
    const { doc: sysDoc, sandbox: sysWin } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
      'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
    ], {
      navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    });
    const sysBridges = sysWin.__agPrismDockBridges;
    const sysState = { lang: 'zh-CN', activeSubtab: 'general', config: { ...sysWin.__agPrismDockStore.DEFAULT_CONFIG, language: 'zh-CN' } };
    const sysToasts = [];
    const sysErrs = [];
    let sysBridgeResp = { ok: false, navigated: false, openedSettings: true, reason: 'appearance_nav_missing', fallbackToNative: true };
    const sysHost = sysDoc.createElement('div');
    sysDoc.body.appendChild(sysHost);
    sysWin.__agPrismDockModules.system.render(sysHost, {
      doc: sysDoc, win: sysWin, lang: 'zh-CN',
      uiKit: sysWin.__agPrismDockUiKit, bridges: sysBridges, store: sysWin.__agPrismDockStore,
      el: sysBridges.createEl(sysDoc), t: sysBridges.createTranslator(sysState, { doc: sysDoc, win: sysWin }),
      state: sysState,
      toast: (msg, tone) => sysToasts.push({ msg, tone }),
      showHumanError: (e) => sysErrs.push(e),
      patchConfig: async () => ({ ok: true }),
      callDock: async (action) => {
        if (action === 'host-bridge-open-appearance') return sysBridgeResp;
        return { ok: true, snapshots: [] };
      },
      callRepo: async () => ({ ok: true }),
    });
    await new Promise((r) => setTimeout(r, 15));
    const sysNavBtn = sysHost.querySelector('[data-testid="prism-sys-open-native-appearance"]');
    sysNavBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(sysToasts.length >= 1 && sysToasts.some((x) => x.tone === 'info'), 'P1-A: System general must show info toast when navigated=false & openedSettings=true');
    assert.equal(sysErrs.length, 0, 'P1-A: System general must not invoke showHumanError when openedSettings=true');

    sysBridgeResp = { ok: false, navigated: false, openedSettings: false, reason: 'trigger_missing', fallbackToNative: true };
    sysNavBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(sysErrs.length, 1, 'P1-A: System general must invoke showHumanError when openedSettings=false');
    assert.equal(sysErrs[0].reason, 'trigger_missing');

    // 2b) AI tab rBMig + dock-bridges formatClientHumanError & runHumanErrorAction contract alignment
    const { doc: aiDoc, sandbox: aiWin } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-ai.js',
    ]);
    const aiBridges = aiWin.__agPrismDockBridges;
    const aiState = { lang: 'zh-CN', config: { ...aiWin.__agPrismDockStore.DEFAULT_CONFIG, language: 'zh-CN' } };
    const aiToasts = [];
    const aiErrs = [];
    let aiBridgeResp = { ok: false, navigated: false, openedSettings: true, reason: 'appearance_nav_missing', fallbackToNative: true };
    const aiHost = aiDoc.createElement('div');
    aiDoc.body.appendChild(aiHost);
    aiWin.__agPrismDockModules.ai.render(aiHost, {
      doc: aiDoc, win: aiWin, lang: 'zh-CN',
      uiKit: aiWin.__agPrismDockUiKit, bridges: aiBridges, store: aiWin.__agPrismDockStore,
      el: aiBridges.createEl(aiDoc), t: aiBridges.createTranslator(aiState, { doc: aiDoc, win: aiWin }),
      state: aiState,
      toast: (msg, tone) => aiToasts.push({ msg, tone }),
      showHumanError: (e) => aiErrs.push(e),
      callDock: async (action) => {
        if (action === 'host-bridge-probe') return { ok: true, status: 'migrated_to_appearance', targetTab: 'Appearance' };
        if (action === 'host-bridge-open-appearance') return aiBridgeResp;
        return { ok: true, profiles: [], bindings: {} };
      },
    });
    await new Promise((r) => setTimeout(r, 15));
    const aiNavBtn = aiHost.querySelector('[data-testid="prism-ai-open-native-appearance"]');
    assert.ok(aiNavBtn, 'P1-A: AI migrated bridge button must render');
    aiNavBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(aiToasts.length >= 1 && aiToasts.some((x) => x.tone === 'info'), 'P1-A: AI rBMig must show info toast when navigated=false & openedSettings=true');
    assert.equal(aiErrs.length, 0, 'P1-A: AI rBMig must not invoke showHumanError when openedSettings=true');

    aiBridgeResp = { ok: false, navigated: false, openedSettings: false, reason: 'trigger_missing', fallbackToNative: true };
    aiNavBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(aiErrs.length, 1, 'P1-A: AI rBMig must invoke showHumanError when openedSettings=false');

    const navMissingFmt = aiBridges.formatClientHumanError({ reason: 'appearance_nav_missing' }, 'en', aiDoc, aiWin);
    assert.equal(navMissingFmt.code, 'appearance_nav_missing');
    assert.equal(navMissingFmt.actionId, 'open-native-settings');

    const eaToasts = [];
    const eaErrs = [];
    let eaImpl = async () => ({ ok: false, navigated: false, openedSettings: true, reason: 'appearance_nav_missing' });
    const eaCtx = {
      doc: aiDoc, win: aiWin, state: aiState,
      t: aiBridges.createTranslator(aiState, { doc: aiDoc, win: aiWin }),
      toast: (msg, tone) => eaToasts.push({ msg, tone }),
      showHumanError: (e) => eaErrs.push(e),
      callDock: () => eaImpl(),
    };
    assert.equal(aiBridges.runHumanErrorAction('open-native-appearance', { ctx: eaCtx }), true);
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(eaToasts.some((x) => x.tone === 'info'), 'P1-A: runHumanErrorAction must toast info on partial fallback');
    assert.equal(eaErrs.length, 0);

    eaImpl = async () => ({ ok: false, navigated: false, openedSettings: false, reason: 'trigger_missing' });
    aiBridges.runHumanErrorAction('open-native-appearance', { ctx: eaCtx });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(eaErrs.length, 1, 'P1-A: runHumanErrorAction must surface error when openedSettings=false');

    eaImpl = () => Promise.reject(new Error('rpc_boom'));
    aiBridges.runHumanErrorAction('open-native-settings', { ctx: eaCtx });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(eaErrs.length, 2, 'P1-A: runHumanErrorAction must surface error on rejection');
    assert.equal(eaErrs[1].code, 'host_bridge_unavailable');

    // 3) Wave 0b settings-panel.js [data-ag-prism-open-dock-btn="1"] invokes __agPrismDock.open or falls back to CustomEvent('ag-prism-open-dock')
    const prevWindow = globalThis.window;
    const prevDocument = globalThis.document;
    const prevCustomEvent = globalThis.CustomEvent;
    const hadGlobalDock = Object.prototype.hasOwnProperty.call(globalThis, '__agPrismDock');
    const prevGlobalDock = globalThis.__agPrismDock;
    try {
      delete globalThis.__agPrismDock;
      const runOpenDockCase = async (dockObj) => {
        const { doc } = createSettingsMiniDom();
        const events = [];
        const mockWin = {
          document: doc,
          CustomEvent: class MockCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
          dispatchEvent(ev) { events.push({ type: ev?.type, detail: ev?.detail }); },
          ...(dockObj !== undefined ? { __agPrismDock: dockObj } : null),
        };
        globalThis.window = mockWin;
        globalThis.document = doc;
        globalThis.CustomEvent = mockWin.CustomEvent;

        settingsPanel.mountOrSyncSettingsSection({
          version: '1.0.9',
          getLang: () => 'zh-CN',
          document: doc,
        });

        const sec = doc.getElementById(settingsPanel.SETTINGS_SEC_ID);
        assert.ok(sec, 'P1-6: settings bridge section must mount');
        const btn = sec.querySelector('[data-ag-prism-open-dock-btn="1"]');
        assert.ok(btn, 'P1-6: bridge Open Dock button must render');
        btn.click();
        await new Promise((r) => setTimeout(r, 15));
        return { sec, events };
      };

      const noDockRes = await runOpenDockCase(undefined);
      assert.deepEqual(noDockRes.events, [{ type: 'ag-prism-open-dock', detail: { tab: 'appearance' } }], 'P1-6: missing __agPrismDock must fall back to ag-prism-open-dock CustomEvent');

      let openedTab = null;
      const openRes = await runOpenDockCase({ open(o) { openedTab = o?.tab; return true; } });
      assert.equal(openedTab, 'appearance', 'P1-6: __agPrismDock.open must be invoked with appearance tab');
      assert.equal(openRes.events.length, 0);
    } finally {
      globalThis.window = prevWindow;
      globalThis.document = prevDocument;
      globalThis.CustomEvent = prevCustomEvent;
      if (hadGlobalDock) globalThis.__agPrismDock = prevGlobalDock;
      else delete globalThis.__agPrismDock;
    }
  }
});

test('29. P0-B frontend broken-link regressions: allowInsecureHttp & HTTP errors & effectiveModel & thoughtView, WP no-L0-race & light-pause preTheme, uiFontSize & workspace disable & about update-status', async () => {
  // A) AI profiles: nu() preserves explicit http://, non-loopback http:// requires allowInsecureHttp opt-in, clearStaleOverrides on model change, HTTP 502 error surfacing without Error.message leakage
  {
    const { doc, sandbox } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    ]);
    const profMod = sandbox.__agPrismDockAiProfiles;
    const bridges = sandbox.__agPrismDockBridges;
    assert.equal(profMod.normalizeBaseUrl('http://216.36.109.246/v1'), 'http://216.36.109.246/v1', 'nu() must preserve explicit http://');

    const calls = [];
    const thoughtCalls = [];
    // Real Ch1 single-arg signature (ch1-templates.cjs): non-object first arg drops payload!
    sandbox.__agPrismThoughtBridge = {
      call: async (input) => {
        const normalized = input && typeof input === 'object' ? { ...input } : { action: String(input || '') };
        thoughtCalls.push(normalized);
        return { ok: true };
      },
    };
    const state = { lang: 'zh-CN', config: { language: 'zh-CN', thoughtTranslate: 'ai', thoughtView: 'immersive' } };
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    let failHttp = false;
    const ctx = {
      doc, win: sandbox, lang: 'zh-CN',
      uiKit: sandbox.__agPrismDockUiKit, bridges, store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      state,
      toast: () => {},
      showHumanError: () => {},
      patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
      callDock: async (action, payload) => {
        calls.push({ action, payload });
        if (action === 'llm-state') {
          return {
            ok: true,
            profiles: [{ id: 'p-http', name: 'Relay', protocol: 'openai-compat', baseUrl: 'http://216.36.109.246/v1', hasApiKey: true, apiKey: 'sk-...1234', defaultModel: 'glm-4.5', allowInsecureHttp: true, enabled: true }],
            bindings: { thought: { mode: 'llm', profileId: 'p-http', modelOverride: 'glm-4.5-old' }, suggester: { enabled: false, profileId: '', modelOverride: '' } },
          };
        }
        if (action === 'llm-fetch-models' && failHttp) {
          return { ok: false, status: 502, code: 'http_error', upstreamMessage: 'Bad Gateway sk-secret9999999' };
        }
        if (action === 'llm-validate-and-save') {
          return {
            ok: true,
            profile: { ...payload.profile, hasApiKey: true },
            state: {
              profiles: [{ ...payload.profile, hasApiKey: true, enabled: true }],
              bindings: { thought: { mode: 'llm', profileId: payload.profile.id, modelOverride: '' }, suggester: { enabled: false, profileId: '', modelOverride: '' } },
            },
          };
        }
        return { ok: true, models: ['glm-5.3-flash'] };
      },
    };
    sandbox.__agPrismDockModules.ai.render(host, ctx);
    await new Promise((r) => setTimeout(r, 15));

    // Effective model pill on binding card must expose modelOverride visibly outside <details>
    const effPill = host.querySelector('[data-testid="prism-ai-effective-model-thought"]');
    assert.ok(effPill && effPill.textContent.includes('glm-4.5-old'), 'Binding card must display active effective model');

    // thoughtView change must persist viewMode to thought bridge
    const tvBtn = host.querySelector('[data-dock-setting="thoughtView"]')?.querySelector('[data-value="bilingual"]');
    assert.ok(tvBtn, 'thoughtView bilingual button must render');
    tvBtn.click();
    await new Promise((r) => setTimeout(r, 10));
    assert.ok(thoughtCalls.some((c) => c.action === 'save-config' && c.viewMode === 'bilingual'), 'thoughtView must sync viewMode via real single-arg Ch1 thought bridge');

    // Editing existing http:// profile preserves allowInsecureHttp row & sends clearStaleOverrides when defaultModel changes
    host.querySelector('[data-dock-action="llm-edit-profile"][data-profile-id="p-http"]').click();
    const ed = host.querySelector('[data-testid="prism-ai-profile-editor"]');
    const httpRow = ed.querySelector('[data-testid="prism-ai-insecure-http-row"]');
    const httpChk = ed.querySelector('[data-dock-field="allowInsecureHttp"]');
    assert.equal(httpRow.hidden, false, 'Non-loopback http:// must reveal risk confirmation row');
    assert.equal(httpChk.checked, true, 'Existing allowInsecureHttp=true must hydrate checked');

    // Unchecking allowInsecureHttp blocks save locally
    httpChk.checked = false;
    httpChk.dispatchEvent({ type: 'change', target: httpChk });
    ed.querySelector('[data-dock-action="llm-validate-and-save"]').click();
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(calls.some((c) => c.action === 'llm-validate-and-save'), false, 'Unchecked non-loopback http:// must block validate-and-save');

    // Re-checking and changing defaultModel passes allowInsecureHttp: true & clearStaleOverrides: true
    httpChk.checked = true;
    httpChk.dispatchEvent({ type: 'change', target: httpChk });
    const modInp = ed.querySelector('[data-dock-field="defaultModel"]');
    modInp.value = 'glm-5.3-flash';
    modInp.dispatchEvent({ type: 'input', target: modInp });
    ed.querySelector('[data-dock-action="llm-validate-and-save"]').click();
    await new Promise((r) => setTimeout(r, 15));
    const saveCall = calls.find((c) => c.action === 'llm-validate-and-save');
    assert.ok(saveCall, 'Checked allowInsecureHttp must allow validate-and-save');
    assert.equal(saveCall.payload.profile.allowInsecureHttp, true);
    assert.equal(saveCall.payload.clearStaleOverrides, true, 'Changing defaultModel on edit must pass clearStaleOverrides: true');

    // HTTP 502 upstream error surfaces HTTP 502 + sanitized upstream summary without leaking Error.message
    const err502 = bridges.formatClientHumanError({ ok: false, status: 502, code: 'http_error', upstreamMessage: 'Bad Gateway sk-secret123456' }, 'en', doc, sandbox);
    assert.ok(err502.message.includes('HTTP 502') && err502.message.includes('Bad Gateway'), 'HTTP error must surface status and upstream summary');
    assert.equal(err502.message.includes('sk-secret123456'), false, 'Secrets in upstreamMessage must be masked');
    const errRaw = bridges.formatClientHumanError(new Error('Internal secret boom'), 'en', doc, sandbox);
    assert.equal(errRaw.message.includes('Internal secret boom'), false, 'Raw JS Error.message must never leak');
  }

  // B) Wallpaper: blocks premature wc.applyConfig() L0 race before L1 ready & preserves preWallpaperTheme on light-paused re-enable
  {
    const { doc, sandbox } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-wallpaper.js',
    ]);
    const bridges = sandbox.__agPrismDockBridges;
    const store = sandbox.__agPrismDockStore;
    const wpApplyCalls = [];
    let runtimeMounted = false;
    let resolveSave = null;
    sandbox.__agPrismWallpaper = {
      getDebugState: () => ({ runtimeMounted }),
      applyConfig: (cfg) => wpApplyCalls.push({ enabled: cfg.enabled, runtimeMounted }),
    };
    const state = {
      lang: 'zh-CN',
      config: { language: 'zh-CN', themeOverride: 'light' },
      wallpaper: { enabled: false, preWallpaperTheme: 'auto', config: { enabled: false, preWallpaperTheme: 'auto', slots: { dark: {} } }, slots: { dark: {} } },
    };
    store.setWallpaperState(state.wallpaper);
    const savePayloads = [];
    const wpHost = doc.createElement('div');
    doc.body.appendChild(wpHost);
    sandbox.__agPrismDockModules.wallpaper.render(wpHost, {
      doc, win: sandbox, lang: 'zh-CN',
      store, uiKit: sandbox.__agPrismDockUiKit, bridges,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      state, toast: () => {}, showHumanError: () => {}, refresh: () => {},
      callWallpaper: (action, payload) => {
        if (action === 'save-config') {
          savePayloads.push(payload);
          return new Promise((resolve) => { resolveSave = resolve; });
        }
        return Promise.resolve({ ok: true });
      },
    });
    const sw = wpHost.querySelector('[data-testid="prism-wp-master-enabled"]');
    sw.click();
    assert.equal(wpApplyCalls.length, 0, 'Must NOT call wc.applyConfig() prematurely before save-config & L1 ready');
    assert.equal(savePayloads[0]?.preWallpaperTheme, 'auto', 'Re-enabling from light-paused state must preserve historical preWallpaperTheme="auto" instead of overwriting with "light"');
    runtimeMounted = true;
    resolveSave({ ok: true, config: { enabled: true, preWallpaperTheme: 'auto', slots: { dark: {} } } });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(wpApplyCalls.length, 1, 'Once save-config & L1 ready, wc.applyConfig() runs with server config');
  }

  // C) Workspace disabled controls & System About auto update-status & Appearance dead themeId / uiFontSize
  {
    const { doc, sandbox } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
      'dock-tab-appearance.js', 'dock-tab-themes.js', 'dock-tab-workspace.js', 'dock-tab-system-about.js',
    ]);
    const bridges = sandbox.__agPrismDockBridges;
    const state = {
      lang: 'zh-CN', activeSubtab: 'models',
      dlcState: { installed: [{ id: 'bad-theme', kind: 'theme', installed: true, corrupted: true }, { id: 'sleep-theme', kind: 'theme', installed: true, sleeping: true }] },
      config: { ...sandbox.__agPrismDockStore.DEFAULT_CONFIG, language: 'zh-CN', composerRestyle: false, sidebarRestyle: false },
    };
    const ctx = {
      doc, win: sandbox, lang: 'zh-CN',
      store: sandbox.__agPrismDockStore, uiKit: sandbox.__agPrismDockUiKit, bridges,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      state, toast: () => {}, showHumanError: () => {},
      patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
      callRepo: async (a) => a === 'update-status' ? { ok: true, hasUpdate: true, latestVersion: '1.0.9-beta.3' } : { ok: true },
    };
    const themesHost = doc.createElement('div');
    sandbox.__agPrismDockModules.themes.render(themesHost, ctx);
    const themeSelect = themesHost.querySelector('[data-testid="prism-dock-themeId-select"]');
    assert.ok(themeSelect, 'Built-in themes remain selectable if external packs are corrupted or sleeping');
    assert.deepEqual(Array.from(themeSelect.querySelectorAll('option')).map((o) => o.value), ['classic', 'borealis']);
    assert.equal(sandbox.__agPrismDockModules.themes.getSearchItems(ctx).some((i) => i.key === 'themeId'), true);

    const wsHost = doc.createElement('div');
    sandbox.__agPrismDockModules.workspace.render(wsHost, ctx);
    const phRow = wsHost.querySelector('[data-prism-key="placeholderStyle"]');
    const nfRow = wsHost.querySelector('[data-prism-key="sidebarNavFold"]');
    assert.equal(phRow.classList.contains('is-disabled'), true, 'placeholderStyle must grey out when composerRestyle is off');
    assert.equal(nfRow.classList.contains('is-disabled'), true, 'sidebarNavFold must grey out when sidebarRestyle is off');
    wsHost.querySelector('[data-prism-key="composerRestyle"]').querySelector('[role="switch"]').click();
    assert.equal(phRow.classList.contains('is-disabled'), false, 'Enabling composerRestyle must re-enable placeholderStyle');

    const aboutHost = doc.createElement('div');
    sandbox.__agPrismDockSystemAbout.renderAbout(aboutHost, ctx);
    await new Promise((r) => setTimeout(r, 15));
    const applyBtn = aboutHost.querySelector('[data-dock-action="apply-update"]');
    assert.equal(applyBtn.disabled, false, 'About tab auto update-status with hasUpdate=true must unlock apply-update button');
  }
});

test('30. Wave A+B Track B wiring: 13 store defaults, Appearance fonts/customCss RPCs, Workspace telemetry/contextGuard/vtabs, AI promptEnhancer, Mascot codex, System storageGuard', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-appearance.js', 'dock-tab-workspace.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    'dock-tab-mascot.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const storeMod = sandbox.__agPrismDockStore;
  const def = storeMod.DEFAULT_CONFIG;
  assert.deepEqual(
    {
      sidePanelVerticalTabs: def.sidePanelVerticalTabs,
      customCss: def.customCss,
      uiFont: def.uiFont,
      uiFontCustom: def.uiFontCustom,
      terminalFont: def.terminalFont,
      terminalFontCustom: def.terminalFontCustom,
      promptEnhancer: def.promptEnhancer,
      contextGuard: def.contextGuard,
      compactThreshold: def.compactThreshold,
      telemetryMetrics: def.telemetryMetrics,
      telemetrySpeedCard: def.telemetrySpeedCard,
      telemetryCardOrder: def.telemetryCardOrder,
      storageGuard: def.storageGuard,
    },
    {
      sidePanelVerticalTabs: 'off',
      customCss: 'off',
      uiFont: 'default',
      uiFontCustom: '',
      terminalFont: 'default',
      terminalFontCustom: '',
      promptEnhancer: 'off',
      contextGuard: 'off',
      compactThreshold: '80',
      telemetryMetrics: '',
      telemetrySpeedCard: false,
      telemetryCardOrder: '',
      storageGuard: 'on',
    },
    'store.DEFAULT_CONFIG must align with all 13 Track B config keys'
  );
  assert.equal(storeMod.normCfgVal('telemetryMetrics', ['five', 'cache']), 'five,cache');
  assert.equal(storeMod.normCfgVal('telemetrySpeedCard', 'on'), true);
  assert.equal(storeMod.normCfgVal('storageGuard', false), 'off');

  const dockCalls = [];
  const toasts = [];
  const humanErrs = [];
  const telSyncs = [];
  const codexOpens = [];
  const cleanups = [];
  let failCustomCssReload = false;
  const winBus = new Map();
  sandbox.addEventListener = (t, fn) => { if (!winBus.has(t)) winBus.set(t, new Set()); winBus.get(t).add(fn); };
  sandbox.removeEventListener = (t, fn) => winBus.get(t)?.delete(fn);
  sandbox.dispatchEvent = (ev) => { for (const fn of [...(winBus.get(ev?.type) || [])]) fn(ev); };
  sandbox.__agPrismTelemetry = { sync: (cfg) => telSyncs.push({ ...cfg }) };
  sandbox.__agPrismMascotCodexUi = { openCodex: (o) => codexOpens.push(o) };
  sandbox.localStorage = {
    getItem: (k) => (k === 'ag-prism:mascot-bond-v1' ? JSON.stringify({ pets: { clawd: { xp: 95 } }, codex: { pet_head: { n: 1, p: ['clawd'] }, feed_fish: { n: 2, p: ['cat'] } } }) : null),
  };

  const state = { lang: 'zh-CN', activeSubtab: 'telemetry', config: { ...def, language: 'zh-CN' } };
  const makeCtx = (extra = {}) => ({
    doc, win: sandbox, lang: 'zh-CN',
    store: storeMod, uiKit: sandbox.__agPrismDockUiKit, bridges,
    el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    toast: (msg, tone) => toasts.push({ msg, tone }),
    showHumanError: (e) => humanErrs.push(e),
    onTabCleanup: (fn) => cleanups.push(fn),
    patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
    callDock: async (action, payload) => {
      dockCalls.push({ action, payload });
      if (action === 'custom-css-reload' && failCustomCssReload) return { ok: false, code: 'config_write_failed' };
      if (action === 'host-bridge-probe') return { ok: true, probe: { entries: [{ id: 'showThinking', found: true, status: 'READY', checked: true }] } };
      if (action === 'llm-state') {
        return {
          ok: true,
          profiles: [{ id: 'p1', name: 'DeepSeek', protocol: 'openai-compat', baseUrl: 'https://api.deepseek.com/v1', hasApiKey: true, defaultModel: 'deepseek-chat', enabled: true }],
          bindings: { thought: { mode: 'off', profileId: '', modelOverride: '' }, suggester: { enabled: false, profileId: '', modelOverride: '' }, promptEnhancer: { enabled: false, profileId: '', modelOverride: '' } },
        };
      }
      if (action === 'llm-save-bindings') return { ok: true, state: { profiles: [{ id: 'p1', name: 'DeepSeek', protocol: 'openai-compat', baseUrl: 'https://api.deepseek.com/v1', hasApiKey: true, defaultModel: 'deepseek-chat', enabled: true }], bindings: { thought: { mode: 'off', profileId: '', modelOverride: '' }, suggester: { enabled: false, profileId: '', modelOverride: '' }, promptEnhancer: payload.bindings?.promptEnhancer || { enabled: false, profileId: '', modelOverride: '' } } } };
      return { ok: true };
    },
    ...extra,
  });

  // 1) Appearance: uiFont + uiFontCustom, terminalFont + terminalFontCustom, customCss + 3 RPCs
  const appMod = sandbox.__agPrismDockModules.appearance;
  const appHost = doc.createElement('div');
  appMod.render(appHost, makeCtx());
  const uiSel = appHost.querySelector('[data-testid="prism-dock-uiFont-select"]');
  const termSel = appHost.querySelector('[data-testid="prism-dock-terminalFont-select"]');
  assert.ok(uiSel && termSel, 'uiFont and terminalFont selects must render');
  assert.equal(appHost.querySelector('[data-testid="prism-dock-uiFontCustom-input"]'), null);
  assert.equal(appHost.querySelector('[data-testid="prism-dock-terminalFontCustom-input"]'), null);
  assert.equal(appMod.getSearchItems(makeCtx()).some((i) => i.key === 'uiFontCustom'), false);

  uiSel.value = 'custom';
  uiSel.dispatchEvent({ type: 'change' });
  termSel.value = 'custom';
  termSel.dispatchEvent({ type: 'change' });
  appMod.render(appHost, makeCtx());
  const uiInp = appHost.querySelector('[data-testid="prism-dock-uiFontCustom-input"]');
  const termInp = appHost.querySelector('[data-testid="prism-dock-terminalFontCustom-input"]');
  assert.ok(uiInp && termInp, 'uiFontCustom & terminalFontCustom inputs must render when preset is custom');
  uiInp.value = ' "Inter", sans-serif ';
  appHost.querySelector('[data-testid="prism-dock-uiFontCustom-apply"]').click();
  assert.equal(state.config.uiFontCustom, '"Inter", sans-serif');
  assert.equal(appMod.getSearchItems(makeCtx()).some((i) => i.key === 'terminalFontCustom'), true);

  const cssRow = appHost.querySelector('[data-testid="prism-dock-ctrl-customCss"]');
  const cssSw = cssRow.querySelector('[role="switch"]');
  assert.equal(cssSw.getAttribute('aria-checked'), 'false');
  cssSw.click();
  assert.equal(state.config.customCss, 'on');
  appHost.querySelector('[data-testid="prism-custom-css-open"]').click();
  appHost.querySelector('[data-testid="prism-custom-css-template"]').click();
  appHost.querySelector('[data-testid="prism-custom-css-reload"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(
    dockCalls.filter((c) => c.action.startsWith('custom-css-')).map((c) => c.action),
    ['custom-css-open', 'custom-css-create-template', 'custom-css-reload']
  );
  failCustomCssReload = true;
  appHost.querySelector('[data-testid="prism-custom-css-reload"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(humanErrs.some((e) => e.code === 'config_write_failed'));

  // 2) Workspace: telemetrySpeedCard, telemetryMetrics pills + min-1 + reset + sync, contextGuard + compactThreshold, sidePanelVerticalTabs
  const wsMod = sandbox.__agPrismDockModules.workspace;
  const wsHost = doc.createElement('div');
  wsMod.render(wsHost, makeCtx());
  const scSw = wsHost.querySelector('[data-prism-key="telemetrySpeedCard"]').querySelector('[role="switch"]');
  assert.equal(scSw.getAttribute('aria-checked'), 'false');
  scSw.click();
  assert.equal(state.config.telemetrySpeedCard, true);
  assert.ok(telSyncs.some((s) => s.telemetrySpeedCard === true), 'telemetrySpeedCard toggle must trigger telemetry.sync');

  const pAuto = wsHost.querySelector('[data-testid="prism-dock-telemetryMetrics-auto"]');
  const pFive = wsHost.querySelector('[data-testid="prism-dock-telemetryMetrics-five"]');
  assert.equal(pAuto.getAttribute('aria-pressed'), 'true', 'compact quota default activates auto metric pill');
  assert.equal(pFive.getAttribute('aria-pressed'), 'false');
  pFive.click();
  assert.equal(state.config.telemetryMetrics, 'auto,five,speed,cache,context');
  for (const k of ['auto', 'five', 'speed', 'cache']) {
    wsHost.querySelector(`[data-testid="prism-dock-telemetryMetrics-${k}"]`).click();
  }
  assert.equal(state.config.telemetryMetrics, 'context');
  wsHost.querySelector('[data-testid="prism-dock-telemetryMetrics-context"]').click();
  assert.equal(state.config.telemetryMetrics, 'context', 'Must prevent deselecting last active metric');
  assert.ok(toasts.some((t) => String(t.msg).includes('1') && t.tone === 'warn'));
  wsHost.querySelector('[data-reset-key="telemetryMetrics"]').click();
  assert.equal(state.config.telemetryMetrics, '');

  const cgRow = wsHost.querySelector('[data-prism-key="contextGuard"]');
  const cgParams = wsHost.querySelector('[data-ws-subparams="contextGuard"]');
  assert.equal(cgParams.getAttribute('data-collapsed'), '1');
  cgRow.querySelector('[role="switch"]').click();
  assert.equal(state.config.contextGuard, 'on');
  assert.equal(cgParams.getAttribute('data-collapsed'), '0');
  const ctSel = wsHost.querySelector('[data-testid="prism-dock-compactThreshold-select"]');
  assert.equal(ctSel.value, '80');
  ctSel.value = '85';
  ctSel.dispatchEvent({ type: 'change' });
  assert.equal(state.config.compactThreshold, '85');
  assert.equal(wsHost.querySelector('[data-prism-key="contextGuardMode"]'), null, 'contextGuardMode must be removed');
  assert.ok(wsHost.querySelector('[data-testid="prism-ws-contextGuard-hint"]'));

  const vtSw = wsHost.querySelector('[data-prism-key="sidePanelVerticalTabs"]').querySelector('[role="switch"]');
  assert.equal(vtSw.getAttribute('aria-checked'), 'false');
  vtSw.click();
  assert.equal(state.config.sidePanelVerticalTabs, 'on');
  assert.equal(wsMod.getSearchItems(makeCtx()).some((i) => i.key === 'sidePanelVerticalTabs' && i.subTab === 'sidebar'), true);
  assert.equal(wsMod.getSearchItems(makeCtx()).some((i) => i.key === 'telemetryMetrics' && i.subTab === 'telemetry'), true);

  // 3) AI: promptEnhancer toggle + binding selector
  const aiMod = sandbox.__agPrismDockModules.ai;
  const aiHost = doc.createElement('div');
  aiMod.render(aiHost, makeCtx());
  await new Promise((r) => setTimeout(r, 15));
  const peSw = aiHost.querySelector('[data-dock-action="toggle-prompt-enhancer"]');
  assert.equal(peSw.getAttribute('aria-checked'), 'false');
  peSw.click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(state.config.promptEnhancer, 'on');
  assert.ok(dockCalls.some((c) => c.action === 'llm-save-bindings' && c.payload?.bindings?.promptEnhancer?.enabled === true && c.payload.bindings.promptEnhancer.profileId === 'p1'));
  assert.equal(aiMod.getSearchItems(makeCtx()).some((i) => i.id === 'ai-prompt-enhancer'), true);

  // 4) Mascot: Bond & Interaction Codex summary, live event update, openCodex + unavailable fallback
  const masMod = sandbox.__agPrismDockModules.mascot;
  const masHost = doc.createElement('div');
  masMod.render(masHost, makeCtx());
  const cdxSum = masHost.querySelector('[data-testid="prism-mascot-codex-summary"]');
  assert.ok(cdxSum && cdxSum.textContent.includes('Lv.3') && cdxSum.textContent.includes('2/18'), `unexpected codex summary: ${cdxSum?.textContent}`);
  sandbox.dispatchEvent({ type: 'ag-prism:mascot-bond-updated', detail: { snapshot: { pets: { clawd: { xp: 220 } }, codex: { a: { n: 1 }, b: { n: 1 }, c: { n: 1 } } } } });
  assert.ok(cdxSum.textContent.includes('Lv.4') && cdxSum.textContent.includes('3/18'));
  masHost.querySelector('[data-testid="prism-mascot-codex-open"]').click();
  assert.equal(codexOpens.length, 1);
  delete sandbox.__agPrismMascotCodexUi;
  masHost.querySelector('[data-testid="prism-mascot-codex-open"]').click();
  assert.ok(toasts.some((t) => t.tone === 'info'));
  for (const fn of cleanups) fn();
  assert.equal(masMod.getSearchItems(makeCtx()).some((i) => i.id === 'mascot:codex'), true);

  // 5) System: storageGuard default 'on', toggle 'off', search parity
  const sysMod = sandbox.__agPrismDockModules.system;
  const sysHost = doc.createElement('div');
  const sysCtx = makeCtx({ state: { lang: 'zh-CN', activeSubtab: 'general', config: state.config } });
  sysMod.render(sysHost, sysCtx);
  const sgSw = sysHost.querySelector('[data-prism-control="storageGuard"]').querySelector('[role="switch"]');
  assert.equal(sgSw.getAttribute('aria-checked'), 'true', 'storageGuard must default to on');
  sgSw.click();
  assert.equal(state.config.storageGuard, 'off');
  assert.equal(sysMod.getSearchItems(sysCtx).some((i) => i.id === 'sys-storage-guard' && i.key === 'storageGuard'), true);
});

test('33. Track 5B regressions: P0-B1 system proxy dk action channel, P1-B5 telemetryCardOrder reorder+sync+reset, P1-B6 profileId switch clears modelOverride', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-system.js', 'dock-tab-workspace.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;

  // A) P0-B1: System general proxy uses dk('proxy-get') / dk('proxy-save', payload), never __agPrismThoughtBridge or __agPrismThoughtCall
  {
    const thoughtCalls = [];
    sandbox.__agPrismThoughtBridge = {
      call: async (input) => { thoughtCalls.push(input); return { ok: true }; },
    };
    sandbox.__agPrismThoughtCall = () => { thoughtCalls.push('rawThoughtCall'); return { ok: true }; };
    const sysCalls = [];
    const errors = [];
    const toasts = [];
    let rejectInvalid = false;
    const state = { lang: 'zh-CN', activeSubtab: 'general', config: { language: 'zh-CN', autoArchiveOnExit: false, storageGuard: 'on' } };
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    const ctx = {
      doc, win: sandbox, lang: 'zh-CN', state,
      uiKit: sandbox.__agPrismDockUiKit, bridges, store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      toast: (msg, tone) => toasts.push({ msg, tone }),
      showHumanError: (err) => errors.push(err),
      patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
      callDock: async (action, payload) => {
        sysCalls.push({ action, payload });
        if (action === 'proxy-get') return { ok: true, proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:8888', hasProxyCredentials: false };
        if (action === 'proxy-save') {
          if (rejectInvalid) return { ok: false, code: 'invalid_proxy_url' };
          return { ok: true, proxyMode: payload.proxyMode, customProxyUrl: payload.customProxyUrl, hasProxyCredentials: false };
        }
        return { ok: true, snapshots: [] };
      },
    };
    sandbox.__agPrismDockModules.system.render(host, ctx);
    await new Promise((r) => setTimeout(r, 15));

    assert.equal(thoughtCalls.length, 0, 'System proxy must NEVER invoke legacy thought bridge');
    assert.ok(sysCalls.some((c) => c.action === 'proxy-get'), 'System general must hydrate via proxy-get');
    const pm = host.querySelector('[data-dock-field="proxyMode"]');
    const pu = host.querySelector('[data-dock-field="proxyUrl"]');
    const ps = host.querySelector('[data-dock-action="proxy-save"]');
    assert.equal(pm.value, 'custom');
    assert.equal(pu.value, 'http://127.0.0.1:8888');

    pm.value = 'custom';
    pu.value = 'socks5://127.0.0.1:1080';
    ps.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(
      sysCalls.some((c) => c.action === 'proxy-save' && c.payload?.proxyMode === 'custom' && c.payload?.customProxyUrl === 'socks5://127.0.0.1:1080'),
      'Saving proxy must invoke dk("proxy-save", payload)'
    );
    assert.equal(thoughtCalls.length, 0, 'Saving proxy must NEVER fall back to __agPrismThoughtBridge');
    assert.equal(ps.disabled, false);

    rejectInvalid = true;
    pu.value = 'not-a-valid-url';
    ps.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(errors[errors.length - 1]?.code, 'invalid_proxy_url');
    assert.equal(ps.disabled, false);

    // Blocker #1 regression: autoPromptCdpRelaunch Dock switch writes strict boolean (true/false), never 'on'/'off'
    const { validateConfigEntry } = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));
    const relaunchRow = host.querySelector('[data-prism-control="autoPromptCdpRelaunch"]');
    const relaunchSw = relaunchRow?.querySelector('[role="switch"]');
    assert.ok(relaunchSw, 'System General must render autoPromptCdpRelaunch switch');
    assert.equal(relaunchSw.getAttribute('aria-checked'), 'true');
    relaunchSw.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.strictEqual(state.config.autoPromptCdpRelaunch, false);
    assert.equal(validateConfigEntry('autoPromptCdpRelaunch', state.config.autoPromptCdpRelaunch), true);
    relaunchSw.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.strictEqual(state.config.autoPromptCdpRelaunch, true);
    assert.equal(validateConfigEntry('autoPromptCdpRelaunch', state.config.autoPromptCdpRelaunch), true);
  }

  // B) P1-B5: Workspace telemetryCardOrder reorder, canonical '', reset dot, and __agPrismTelemetry.sync
  {
    const syncCalls = [];
    const patches = [];
    sandbox.__agPrismTelemetry = { sync: (cfg) => syncCalls.push(cfg?.telemetryCardOrder ?? null) };
    const state = {
      lang: 'zh-CN', activeSubtab: 'telemetry',
      config: { language: 'zh-CN', telemetryModule: 'auto', telemetryCardOrder: '' },
    };
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    const ctx = {
      doc, win: sandbox, lang: 'zh-CN', state,
      uiKit: sandbox.__agPrismDockUiKit, bridges, store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      toast: () => {},
      showHumanError: () => {},
      patchConfig: (p) => { patches.push(p); Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
      callDock: async () => ({ ok: true }),
    };
    const wsMod = sandbox.__agPrismDockModules.workspace;
    wsMod.render(host, ctx);

    const orderIds = () => Array.from(host.querySelectorAll('[data-order-id]')).map((el) => el.getAttribute('data-order-id'));
    assert.deepEqual(orderIds(), ['ctx', 'perf', 'quota']);
    host.querySelector('[data-testid="prism-dock-telemetryCardOrder-perf-up"]').click();
    assert.deepEqual(orderIds(), ['perf', 'ctx', 'quota']);
    assert.equal(state.config.telemetryCardOrder, 'perf,ctx,quota');
    assert.equal(syncCalls[syncCalls.length - 1], 'perf,ctx,quota');

    const rstDot = host.querySelector('[data-testid="prism-dock-reset-telemetryCardOrder"]');
    assert.equal(rstDot.hidden, false);
    rstDot.click();
    assert.deepEqual(orderIds(), ['ctx', 'perf', 'quota']);
    assert.equal(state.config.telemetryCardOrder, '');
    assert.equal(syncCalls[syncCalls.length - 1], '');
    assert.equal(rstDot.hidden, true);

    assert.equal(wsMod.getSearchItems(ctx).some((i) => i.key === 'telemetryCardOrder' && i.subTab === 'telemetry' && i.disabled === false), true);
  }

  // C) P1-B6: AI binding profileId switch must reset stale modelOverride to ''
  {
    const bindSaves = [];
    const profiles = [
      { id: 'p1', name: 'OpenAI', protocol: 'openai-compat', baseUrl: 'https://api.openai.com/v1', hasApiKey: true, defaultModel: 'gpt-4o', enabled: true },
      { id: 'p2', name: 'Anthropic', protocol: 'anthropic', baseUrl: 'https://api.anthropic.com', hasApiKey: true, defaultModel: 'claude-sonnet', enabled: true },
    ];
    let bindings = {
      thought: { mode: 'llm', profileId: 'p1', modelOverride: 'gpt-4o-mini-old' },
      suggester: { enabled: true, profileId: 'p1', modelOverride: 'gpt-4o-sug-old' },
      promptEnhancer: { enabled: true, profileId: 'p1', modelOverride: 'gpt-4o-enh-old' },
    };
    const state = { lang: 'zh-CN', config: { language: 'zh-CN', thoughtTranslate: 'ai', promptEnhancer: 'on' } };
    const host = doc.createElement('div');
    doc.body.appendChild(host);
    const ctx = {
      doc, win: sandbox, lang: 'zh-CN', state,
      uiKit: sandbox.__agPrismDockUiKit, bridges, store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      toast: () => {},
      showHumanError: () => {},
      patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
      callDock: async (action, payload) => {
        if (action === 'llm-state') return { ok: true, profiles, bindings };
        if (action === 'llm-save-bindings') {
          bindSaves.push(payload.bindings);
          for (const [k, v] of Object.entries(payload.bindings || {})) {
            bindings = { ...bindings, [k]: { ...bindings[k], ...v } };
          }
          return { ok: true, state: { profiles, bindings } };
        }
        return { ok: true };
      },
    };
    sandbox.__agPrismDockModules.ai.render(host, ctx);
    await new Promise((r) => setTimeout(r, 15));

    for (const fk of ['thought', 'suggester', 'promptEnhancer']) {
      const sel = host.querySelector(`[data-binding-feature="${fk}"]`);
      assert.ok(sel, `binding select for ${fk} must exist`);
      sel.value = 'p2';
      sel.dispatchEvent({ type: 'change', target: sel });
      await new Promise((r) => setTimeout(r, 15));
      const hit = [...bindSaves].reverse().find((b) => b[fk]);
      assert.equal(hit?.[fk]?.profileId, 'p2', `${fk} must save new profileId`);
      assert.equal(hit?.[fk]?.modelOverride, '', `${fk} profile switch must clear stale modelOverride to ''`);
    }
  }
});

test('34. Track 6C regressions: 14/14 System Modules x 9 Locales, slow proxy-get guard, and FRESH_OVR configVersion>=2', async () => {
  const { DOCK_CATALOG_MODULES } = await import('../src/daemon/module-lifecycle-service.mjs');
  const schema = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));
  const CANONICAL_9_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
  const NON_CJK_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr'];
  const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  const BANNED_TERM_RE = /octopath|八方旅人/i;

  // A) Verify dock-i18n-v2-cjk.js & dock-i18n-v2-latin.js pack lengths match K, cover 9 locales, 0 CJK in Latin/ko, 0 banned terms
  {
    const inspectPack = (fileName) => {
      const src = fs.readFileSync(path.join(DOCK_DIR, fileName), 'utf8');
      const wrapped = src.replace(/\}\)\(typeof globalThis[\s\S]*$/, 'return { K, R };})({})');
      return vm.runInNewContext(wrapped, {});
    };
    const cjkPack = inspectPack('dock-i18n-v2-cjk.js');
    const latinPack = inspectPack('dock-i18n-v2-latin.js');
    assert.deepEqual([...cjkPack.K], [...latinPack.K], 'v2 CJK and Latin packs must share identical key list K');

    const allR = { ...cjkPack.R, ...latinPack.R };
    assert.deepEqual(Object.keys(allR).sort(), [...CANONICAL_9_LOCALES].sort(), 'v2 packs must cover all 9 canonical locales');
    for (const loc of CANONICAL_9_LOCALES) {
      const vals = allR[loc];
      assert.equal(vals.length, cjkPack.K.length, `v2 i18n pack for ${loc} must match K.length (${cjkPack.K.length})`);
      for (let i = 0; i < vals.length; i += 1) {
        const val = String(vals[i] || '');
        assert.ok(val.trim().length > 0, `v2 i18n pack ${loc}[${cjkPack.K[i]}] must be non-empty`);
        assert.equal(BANNED_TERM_RE.test(val), false, `v2 i18n pack ${loc}[${cjkPack.K[i]}] must not contain banned term`);
        if (NON_CJK_LOCALES.includes(loc)) {
          assert.equal(CJK_RE.test(val), false, `v2 i18n pack ${loc}[${cjkPack.K[i]}] must contain 0 CJK chars: ${val}`);
        }
      }
    }
  }

  // B) Backend retains all 17 DOCK_CATALOG_MODULES while System Modules UI renders the 3 primary rail modules + Beta suite card + standalone packs across locales with zero raw camelCase IDs
  {
    assert.equal(DOCK_CATALOG_MODULES.length, 17);
    assert.equal(DOCK_CATALOG_MODULES.includes('nativeSkin'), false, 'M6 nativeSkin must NOT enter Dock modules');
    const RAW_CAMEL_IDS = [
      'sidePanelVtabs', 'customAssets', 'visualAccents', 'promptEnhancer', 'contextGuard', 'composerDrafts', 'hostPerf',
      'periodicModelPicker', 'effortSlider', 'sidebarStudio', 'projectPartitions', 'omniViewer', 'codexSuite',
    ];
    const { doc, sandbox } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-system-modules.js',
    ]);
    const bridges = sandbox.__agPrismDockBridges;
    const sysMod = sandbox.__agPrismDockSystemModules;
    const p3dPack = { id: 'periodic-keyboard-3d', version: '1.1.0', installed: false, enabled: false, sleeping: false, sizeBytes: 1510000 };
    const catalogPayload = DOCK_CATALOG_MODULES.map((id) => ({
      id,
      enabled: true,
      beta: false,
      group: ['wallpaper', 'mascot', 'ai'].includes(id) ? 'standalone' : 'embedded',
      category: ['wallpaper', 'mascot', 'ai'].includes(id) ? 'visual' : 'tools',
      impactLevel: 'light',
      tags: [],
      attachedDlcs: id === 'periodicModelPicker' ? [p3dPack] : [],
    }));

    for (const loc of ['zh-CN', 'en', 'ja', 'ko', 'tr']) {
      const host = doc.createElement('div');
      const state = { lang: loc, activeSubtab: 'modules', config: { language: loc, showDownloadableContent: true } };
      const ctx = {
        doc, win: sandbox, lang: loc, state,
        uiKit: sandbox.__agPrismDockUiKit, bridges, store: sandbox.__agPrismDockStore,
        el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
        toast: () => {}, showHumanError: () => {},
        patchConfig: () => Promise.resolve({ ok: true }),
        callDock: async (action) => {
          if (action === 'modules-catalog') return { ok: true, modules: catalogPayload };
          if (action === 'dlc-state') return { ok: true, installed: [], packs: [p3dPack] };
          return { ok: true };
        },
      };
      sysMod.renderModules(host, ctx);
      await new Promise((r) => setImmediate(r));

      const primarySec = host.querySelector('[data-dock-section="modules-standalone"]');
      const primaryCards = primarySec.querySelectorAll('.dock-mod-card');
      assert.equal(primaryCards.length, 3, `Locale ${loc} System Modules must render strictly the 3 primary rail cards`);
      assert.deepEqual(primaryCards.map((c) => c.getAttribute('data-module-id')), ['wallpaper', 'mascot', 'ai']);
      const mascotPrimaryCard = primaryCards.find((c) => c.getAttribute('data-module-id') === 'mascot');
      assert.ok(
        mascotPrimaryCard?.querySelectorAll('.micro-badge').some((b) => b.textContent === 'Beta' && b.classList.contains('is-warn')),
        `${loc} mascot primary card must carry Beta micro-badge.is-warn`
      );
      const suiteSec = host.querySelector('[data-dock-section="modules-suite"]');
      const suiteCards = suiteSec ? suiteSec.querySelectorAll('.dock-mod-card') : [];
      assert.equal(suiteCards.length, 1, `Locale ${loc} must render graduated codexSuite card under modules-suite`);
      assert.equal(suiteCards[0].getAttribute('data-module-id'), 'codexSuite');
      assert.equal(suiteCards[0].querySelectorAll('.micro-badge').some((b) => b.textContent === 'Beta'), false, `${loc} codexSuite must no longer show Beta badge`);
      assert.equal(host.querySelector('[data-dock-section="modules-beta"]'), null, `${loc} must not render empty modules-beta section once codexSuite graduated`);
      const tipBtn = suiteCards[0].querySelector('.dock-help-tip');
      assert.ok(tipBtn && String(tipBtn.getAttribute('data-tip') || '').length > 10, `${loc} codexSuite must carry ? tooltip copy`);
      assert.ok(
        host.querySelector('[data-dock-section="dlc-extras"]')?.querySelector('[data-dlc-id="periodic-keyboard-3d"]'),
        `Locale ${loc} must surface standalone 3D DLC pack`
      );
      for (const card of [...primaryCards, ...suiteCards]) {
        const modId = card.getAttribute('data-module-id');
        const nameText = String(card.querySelector('.module-name')?.textContent || '').trim();
        const descText = String(card.querySelector('.ctrl-desc')?.textContent || '').trim();
        assert.ok(nameText.length > 0, `${loc}/${modId} .module-name must be non-empty`);
        assert.ok(descText.length > 0, `${loc}/${modId} .ctrl-desc must be non-empty`);
        if (modId === 'codexSuite') {
          assert.equal(/\bCodex\b/i.test(nameText), false, `${loc}/codexSuite .module-name must not mention Codex (got "${nameText}")`);
          if (loc === 'zh-CN') assert.equal(nameText, '交互与工作流增强');
          if (loc === 'en') assert.equal(nameText, 'Interaction & Workflow Suite');
        }
        for (const rawId of RAW_CAMEL_IDS) {
          assert.equal(nameText.includes(rawId), false, `${loc}/${modId} .module-name must never expose raw ID ${rawId} (got "${nameText}")`);
          assert.equal(descText.includes(rawId), false, `${loc}/${modId} .ctrl-desc must never expose raw ID ${rawId} (got "${descText}")`);
        }
      }
    }
  }

  // C) Slow proxy-get dirty / focus (doc.activeElement & shadow.activeElement) / saving protection
  {
    const { doc, sandbox } = loadDockScripts([
      'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-system.js',
    ]);
    const bridges = sandbox.__agPrismDockBridges;
    const makeSysCtx = (state, callDock, extra = {}) => ({
      doc, win: sandbox, lang: 'zh-CN', state,
      uiKit: sandbox.__agPrismDockUiKit, bridges, store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      toast: () => {}, showHumanError: () => {},
      patchConfig: (p) => { Object.assign(state.config, p); return Promise.resolve({ ok: true }); },
      callDock,
      ...extra,
    });

    // Case 1: dirty edit while proxy-get is pending
    {
      let resolveProxyGet = null;
      const host = doc.createElement('div');
      const state = { lang: 'zh-CN', activeSubtab: 'general', config: { language: 'zh-CN', storageGuard: 'on' } };
      sandbox.__agPrismDockModules.system.render(host, makeSysCtx(state, (action) => {
        if (action === 'proxy-get') return new Promise((r) => { resolveProxyGet = r; });
        return Promise.resolve({ ok: true, snapshots: [] });
      }));
      const pm = host.querySelector('[data-dock-field="proxyMode"]');
      const pu = host.querySelector('[data-dock-field="proxyUrl"]');
      pm.value = 'custom';
      pm.dispatchEvent({ type: 'change', target: pm });
      pu.value = 'http://127.0.0.1:7890';
      pu.dispatchEvent({ type: 'input', target: pu });
      resolveProxyGet({ ok: true, proxyMode: 'direct', customProxyUrl: '' });
      await new Promise((r) => setImmediate(r));
      assert.equal(pm.value, 'custom', 'Slow proxy-get must NOT overwrite dirty proxyMode');
      assert.equal(pu.value, 'http://127.0.0.1:7890', 'Slow proxy-get must NOT overwrite dirty proxyUrl');
    }

    // Case 2a: doc.activeElement focus guard
    {
      let resolveProxyGet = null;
      const host = doc.createElement('div');
      const state = { lang: 'zh-CN', activeSubtab: 'general', config: { language: 'zh-CN', storageGuard: 'on' } };
      sandbox.__agPrismDockModules.system.render(host, makeSysCtx(state, (action) => {
        if (action === 'proxy-get') return new Promise((r) => { resolveProxyGet = r; });
        return Promise.resolve({ ok: true, snapshots: [] });
      }));
      const pu = host.querySelector('[data-dock-field="proxyUrl"]');
      pu.value = 'http://127.0.0.1:8080';
      doc.activeElement = pu;
      resolveProxyGet({ ok: true, proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:9999' });
      await new Promise((r) => setImmediate(r));
      assert.equal(pu.value, 'http://127.0.0.1:8080', 'Slow proxy-get must NOT overwrite focused doc.activeElement proxyUrl');
      doc.activeElement = null;
    }

    // Case 2b: shadow.activeElement focus guard
    {
      let resolveProxyGet = null;
      const host = doc.createElement('div');
      const shadow = { activeElement: null };
      const state = { lang: 'zh-CN', activeSubtab: 'general', config: { language: 'zh-CN', storageGuard: 'on' } };
      sandbox.__agPrismDockModules.system.render(host, makeSysCtx(state, (action) => {
        if (action === 'proxy-get') return new Promise((r) => { resolveProxyGet = r; });
        return Promise.resolve({ ok: true, snapshots: [] });
      }, { shadow }));
      const pu = host.querySelector('[data-dock-field="proxyUrl"]');
      pu.value = 'http://127.0.0.1:8181';
      shadow.activeElement = pu;
      resolveProxyGet({ ok: true, proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:9999' });
      await new Promise((r) => setImmediate(r));
      assert.equal(pu.value, 'http://127.0.0.1:8181', 'Slow proxy-get must NOT overwrite focused shadow.activeElement proxyUrl');
    }

    // Case 3: proxy-save clicked before slow initial proxy-get resolves
    {
      let resolveProxyGet = null;
      const host = doc.createElement('div');
      const state = { lang: 'zh-CN', activeSubtab: 'general', config: { language: 'zh-CN', storageGuard: 'on' } };
      sandbox.__agPrismDockModules.system.render(host, makeSysCtx(state, (action, payload) => {
        if (action === 'proxy-get') return new Promise((r) => { resolveProxyGet = r; });
        if (action === 'proxy-save') return Promise.resolve({ ok: true, proxyMode: payload.proxyMode, customProxyUrl: payload.customProxyUrl });
        return Promise.resolve({ ok: true, snapshots: [] });
      }));
      const pm = host.querySelector('[data-dock-field="proxyMode"]');
      const ps = host.querySelector('[data-dock-action="proxy-save"]');
      pm.value = 'direct';
      ps.click();
      await new Promise((r) => setImmediate(r));
      resolveProxyGet({ ok: true, proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:7777' });
      await new Promise((r) => setImmediate(r));
      assert.equal(pm.value, 'direct', 'Slow initial proxy-get must NOT overwrite proxy-save result');
    }
  }

  // D) FRESH_OVR configVersion>=2, ripple, isModified('features'), and collectMods === []
  {
    const { sandbox } = loadDockScripts(['dock-bridges.js', 'dock-store.js', 'dock-host-trigger.js']);
    const storeMod = sandbox.__agPrismDockStore;
    const htMod = sandbox.__agPrismDockHostTrigger;
    const freshCfg = schema.createFreshInstallConfig();
    const store = storeMod.createDockStore({ config: freshCfg });

    assert.equal(store.getDefaultValue('configVersion'), 2);
    assert.equal(store.isModified('configVersion'), false);
    assert.equal(store.getDefaultValue('ripple'), 'off');
    assert.equal(store.isModified('ripple'), false);
    assert.deepEqual({ ...store.getDefaultValue('features') }, { wallpaper: false, mascot: false, ai: false });
    assert.equal(store.isModified('features'), false);

    const skipSet = new Set('lang homeMode ripple composer promptStyle sidebar features autoPromptCdpRelaunch autoRelaunchOnBareLaunch binding'.split(' '));
    const mods = htMod.collectMods(
      { config: schema.createFreshInstallConfig(), dlcState: null },
      storeMod.DEFAULT_CONFIG,
      skipSet,
      store
    );
    assert.deepEqual([...mods], [], 'Fresh install configVersion=2 must report 0 modified keys in collectMods');
  }
});

test('35. Primary-rail System Modules IA slimming, Appearance customAssets/visualAccents master switches, Workspace 0-byte toggles & search direct routing', async () => {
  const cdp = require(path.join(ROOT, 'cdp.js'));
  const { DOCK_CATALOG_MODULES } = await import('../src/daemon/module-lifecycle-service.mjs');
  const wsePack = { id: 'wallpaper-scene-engine', version: '2.0.0', installed: true, enabled: true, sleeping: false, sizeBytes: 4200000 };
  const p3dPack = { id: 'periodic-keyboard-3d', version: '1.1.0', installed: false, enabled: false, sleeping: false, sizeBytes: 1510000 };
  const dockCalls = [];

  const { doc, sandbox: win } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-appearance.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery-filter.js',
    'dock-wp-gallery.js', 'dock-tab-wallpaper.js', 'dock-we-props-parser.js', 'dock-we-props.js',
    'dock-tab-workspace.js', 'dock-tab-mascot.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
    'dock-host-trigger.js', 'dock-shell.js',
  ], {
    navigator: { language: 'zh-CN' },
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrismDockCall(raw) {
      const req = JSON.parse(raw);
      dockCalls.push(req);
      if (req.action === 'modules-catalog') {
        win.__agPrismDockResolve?.(req.id, {
          ok: true,
          modules: DOCK_CATALOG_MODULES.map((id) => ({
            id,
            enabled: true,
            group: ['wallpaper', 'mascot', 'ai'].includes(id) ? 'standalone' : 'embedded',
            category: ['wallpaper', 'mascot', 'ai'].includes(id) ? 'visual' : 'tools',
            impactLevel: id === 'wallpaper' ? 'high-gpu' : 'light',
            tags: [],
            attachedDlcs: id === 'wallpaper' ? [wsePack] : (id === 'periodicModelPicker' ? [p3dPack] : []),
          })),
        });
      } else if (req.action === 'dlc-state') {
        win.__agPrismDockResolve?.(req.id, { ok: true, installed: [wsePack], packs: [wsePack, p3dPack] });
      } else if (req.action === 'llm-state') {
        win.__agPrismDockResolve?.(req.id, { ok: true, profiles: [], bindings: {} });
      } else {
        win.__agPrismDockResolve?.(req.id, { ok: true });
      }
    },
  });

  const dock = win.__agPrismDock;
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const rootEl = hostEl.shadowRoot || hostEl;
  const mainEl = rootEl.querySelector('.dock-main');
  assert.ok(mainEl, '.dock-main must exist');

  // 1) System -> Modules: strictly 3 primary rail cards + standalone 3D DLC pack section
  dock.sync({ ...cdp.DEFAULT_CONFIG, language: 'zh-CN', showDownloadableContent: true });
  dock.open({ tab: 'system', subtab: 'modules', skipHydrate: true });
  await new Promise((r) => setTimeout(r, 20));

  const standaloneCards = mainEl.querySelector('[data-dock-section="modules-standalone"]').querySelectorAll('.dock-mod-card');
  assert.deepEqual(standaloneCards.map((c) => c.getAttribute('data-module-id')), ['wallpaper', 'mascot', 'ai']);
  const suiteCard = mainEl.querySelector('[data-dock-section="modules-suite"]')?.querySelector('.dock-mod-card[data-module-id="codexSuite"]');
  assert.ok(suiteCard, 'System Modules must render graduated codexSuite card under modules-suite');
  assert.equal(suiteCard.querySelectorAll('.micro-badge').some((b) => b.textContent === 'Beta'), false, 'codexSuite card must no longer display Beta badge');
  assert.ok(suiteCard.querySelector('.dock-help-tip')?.getAttribute('data-tip'), 'codexSuite card must expose ? tooltip');
  assert.equal(mainEl.querySelector('.dock-mod-card[data-module-id="nativeSkin"]'), null, 'M6 nativeSkin must remain excluded');
  assert.ok(mainEl.textContent.includes('停用后将从右侧功能轨隐藏并停止加载'));
  assert.ok(mainEl.querySelector('[data-parent-dlc-tree="wallpaper"]')?.querySelector('[data-dlc-id="wallpaper-scene-engine"]'), 'wallpaper-scene-engine stays attached to wallpaper');
  assert.ok(mainEl.querySelector('[data-dock-section="dlc-extras"]')?.querySelector('[data-dlc-id="periodic-keyboard-3d"]'), '3D Periodic Keyboard appears in standalone expansion packs section');
  assert.equal(mainEl.querySelector('[data-dock-section="modules-embedded"]'), null, 'Embedded tools group must be removed from System Modules');

  // Hide expansion catalog -> uninstalled periodic-keyboard-3d section cleanly hides
  mainEl.querySelector('[data-testid="prism-sys-show-dlc-switch"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(mainEl.querySelector('[data-dock-section="dlc-extras"]'), null, 'Uninstalled standalone expansion pack hides when catalog toggle is off');
  mainEl.querySelector('[data-testid="prism-sys-show-dlc-switch"]').click();
  await new Promise((r) => setTimeout(r, 20));

  // 2) Appearance: visualAccents & customAssets master switches toggle, fold/unfold, remember, and zero-byte disable Ch19
  dock.switchTab('appearance');
  const getSw = (tid) => mainEl.querySelector(`[data-testid="${tid}"]`)?.querySelector('[role="switch"]');
  const vaSw = getSw('prism-dock-ctrl-visualAccents');
  const vaSub = mainEl.querySelector('[data-app-subparams="visualAccents"]');
  assert.equal(vaSw.getAttribute('aria-checked'), 'false');
  assert.equal(vaSub.getAttribute('data-collapsed'), '1');
  vaSw.click();
  assert.equal(dock.getState().config.userBubbleStyle, 'prism');
  assert.equal(mainEl.querySelector('[data-app-subparams="visualAccents"]').getAttribute('data-collapsed'), '0');
  mainEl.querySelector('[data-testid="prism-dock-userBubbleStyle-aura"]').click();
  mainEl.querySelector('[data-testid="prism-dock-permissionIconTone-duotone"]').click();
  getSw('prism-dock-ctrl-visualAccents').click();
  assert.equal(dock.getState().config.userBubbleStyle, 'classic');
  assert.equal(dock.getState().config.permissionIconTone, 'off');
  assert.equal(mainEl.querySelector('[data-app-subparams="visualAccents"]').getAttribute('data-collapsed'), '1');
  getSw('prism-dock-ctrl-visualAccents').click();
  assert.equal(dock.getState().config.userBubbleStyle, 'aura', 'Re-enabling visualAccents restores remembered bubble style');
  assert.equal(dock.getState().config.permissionIconTone, 'duotone', 'Re-enabling visualAccents restores remembered permission tone');

  const caSw = getSw('prism-dock-ctrl-customAssets');
  const caSub = mainEl.querySelector('[data-app-subparams="customAssets"]');
  assert.equal(caSw.getAttribute('aria-checked'), 'false');
  assert.equal(caSub.getAttribute('data-collapsed'), '1');
  assert.equal(cdp.shouldEnableCustomAssets(dock.getState().config), false);
  caSw.click();
  assert.equal(dock.getState().config.customCss, 'on');
  assert.equal(cdp.shouldEnableCustomAssets(dock.getState().config), true);
  assert.equal(mainEl.querySelector('[data-app-subparams="customAssets"]').getAttribute('data-collapsed'), '0');
  const uiFontSel = mainEl.querySelector('[data-testid="prism-dock-uiFont-select"]');
  uiFontSel.value = 'inter';
  uiFontSel.dispatchEvent({ type: 'change' });
  getSw('prism-dock-ctrl-customAssets').click();
  assert.equal(dock.getState().config.customCss, 'off');
  assert.equal(dock.getState().config.uiFont, 'default');
  assert.equal(dock.getState().config.terminalFont, 'default');
  assert.equal(cdp.shouldEnableCustomAssets(dock.getState().config), false, 'Disabling customAssets must zero-byte unload Ch19');
  assert.equal(mainEl.querySelector('[data-app-subparams="customAssets"]').getAttribute('data-collapsed'), '1');
  getSw('prism-dock-ctrl-customAssets').click();
  assert.equal(dock.getState().config.uiFont, 'inter', 'Re-enabling customAssets restores remembered uiFont');

  // 3) Workspace: Models & Input 3D Pack shuttle + Sidebar on-demand 0-byte switches
  dock.switchTab('workspace', 'models');
  await new Promise((r) => setTimeout(r, 15));
  assert.ok(mainEl.querySelector('[data-prism-key="periodicModelPicker"]'), 'periodicModelPicker lives in Workspace > Models');
  assert.ok(mainEl.querySelector('[data-prism-key="effortSliderModule"]'), 'effortSliderModule lives in Workspace > Models');
  assert.ok(mainEl.querySelector('[data-prism-key="composerDrafts"]'), 'composerDrafts lives in Workspace > Models');
  const manage3dBtn = mainEl.querySelector('[data-prism-action="dlc-manage"]');
  assert.ok(manage3dBtn, '2D periodic picker exposes direct shortcut to 3D expansion pack');
  manage3dBtn.click();
  assert.equal(dock.getState().activeTab, 'system', '3D pack shortcut shuttles to System');
  assert.equal(dock.getState().activeSubtab, 'modules', '3D pack shortcut shuttles to Modules subtab');

  dock.switchTab('workspace', 'sidebar');
  for (const key of ['projectPartitions', 'omniModule', 'sidebarStudio', 'sidePanelVerticalTabs']) {
    assert.ok(mainEl.querySelector(`[data-prism-key="${key}"]`)?.querySelector('[role="switch"]'), `Workspace > Sidebar must expose on-demand toggle for ${key}`);
  }
  const offAll = {
    ...cdp.DEFAULT_CONFIG,
    telemetryModule: 'off',
    periodicModelPicker: 'off',
    effortSliderModule: 'off',
    projectPartitions: 'off',
    omniModule: 'off',
    sidebarStudio: 'off',
    sidePanelVerticalTabs: 'off',
    contextGuard: 'off',
    composerDrafts: 'off',
  };
  for (const chId of ['telemetry', 'periodicPicker', 'effortSlider', 'projectPartitions', 'omni', 'sidebar', 'sidePanelVtabs', 'contextGuard', 'customAssets', 'composerDrafts']) {
    const ch = cdp.findChannel(chId);
    assert.ok(ch, `CHANNEL_REGISTRY must include ${chId}`);
    assert.equal(ch.shouldEnable(offAll), false, `Channel ${chId} must strictly disable (0 B unload) when toggled off`);
  }

  // 4) Topbar search direct routing for all 6 relocated keywords (0 dead links)
  const searchInp = rootEl.querySelector('.dock-search-input');
  assert.ok(searchInp, 'Topbar search input must exist');
  const searchExpect = [
    ['周期表', 'workspace', 'models', 'periodicModelPicker'],
    ['滑块', 'workspace', 'models', 'effortSliderModule'],
    ['自定义字体', 'appearance', '', 'customAssets'],
    ['视觉点缀', 'appearance', '', 'visualAccents'],
    ['项目分栏', 'workspace', 'sidebar', 'projectPartitions'],
    ['竖向标签', 'workspace', 'sidebar', 'sidePanelVerticalTabs'],
  ];
  for (const [query, expectedTab, expectedSubtab, expectedKey] of searchExpect) {
    searchInp.value = query;
    searchInp.dispatchEvent({ type: 'input', target: searchInp });
    await new Promise((r) => setTimeout(r, 80));
    const card = mainEl.querySelectorAll('.dock-search-card').find(
      (n) => n.getAttribute('data-search-tab') === expectedTab && n.getAttribute('data-search-key') === expectedKey
    );
    assert.ok(card, `Search "${query}" must match ${expectedTab}/${expectedKey}`);
    card.__agRunSearch();
    assert.equal(dock.getState().activeTab, expectedTab, `Search "${query}" must navigate to tab "${expectedTab}"`);
    if (expectedSubtab) {
      assert.equal(dock.getState().activeSubtab, expectedSubtab, `Search "${query}" must navigate to subtab "${expectedSubtab}"`);
    }
    const targetNode = mainEl.querySelector(`[data-prism-control="${expectedKey}"]`)
      || mainEl.querySelector(`[data-prism-key="${expectedKey}"]`)
      || mainEl.querySelector(`[data-field-id="${expectedKey}"]`);
    assert.ok(targetNode, `Search "${query}" target control "${expectedKey}" must exist in rendered DOM`);
  }

  dock.destroy();
});

test('Wallpaper tab preview card syncs real covers across builtin/local-image/local-video/steam, remembers last wallpaper when disabled, and dock-shell.syncWp updates live', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-i18n-v2-cjk.js',
    'dock-i18n-v2-latin.js',
    'dock-bridges.js',
    'dock-store.js',
    'dock-ui-kit.js',
    'dock-host-trigger.js',
    'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery-filter.js',
    'dock-wp-gallery.js',
    'dock-tab-wallpaper.js',
    'dock-shell.js',
  ]);
  const lsMap = new Map();
  sandbox.localStorage = {
    getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
    setItem: (k, v) => lsMap.set(k, String(v)),
    removeItem: (k) => lsMap.delete(k),
  };

  // Mock canvas frame extraction support for mini-DOM video poster capture
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.getContext = () => ({ drawImage() {} });
      el.toDataURL = () => 'data:image/jpeg;base64,/9j/FAKEPOSTERFRAME==';
    }
    return el;
  };

  // 1) dock-store preserves slots, studioBaseUrl, studioPort, masterAssets, slotMediaUrls without stripping slots from config
  const store = sandbox.__agPrismDockStore;
  const savedStore = store.setWallpaperState({
    studioBaseUrl: 'http://127.0.0.1:41001',
    studioPort: 41001,
    studioToken: 'tok-preview-1',
    masterAssets: { 'daylight-blinds': { beauty: 'http://127.0.0.1:41001/masters/daylight-blinds.avif' } },
    config: {
      enabled: true,
      mediaPath: 'E:/Videos/コンポ 1.mp4',
      mediaType: 'video',
      mediaUrl: 'http://127.0.0.1:52002/wallpaper/tok/1',
      slotMediaUrls: { dark: 'http://127.0.0.1:52002/wallpaper/tok/1?slot=dark' },
      slotMediaTypes: { dark: 'video' },
      slots: { dark: { source: { kind: 'local', path: 'E:/Videos/コンポ 1.mp4' }, mediaType: 'video' } },
      library: { recent: [{ id: 'rec_vid1', kind: 'video', name: 'コンポ 1.mp4', path: 'E:/Videos/コンポ 1.mp4' }], favorites: [] },
    },
  });
  assert.equal(savedStore.slots.dark.source.kind, 'local');
  assert.equal(savedStore.config.slots.dark.source.path, 'E:/Videos/コンポ 1.mp4');
  assert.equal(savedStore.studioBaseUrl, 'http://127.0.0.1:41001');
  assert.equal(savedStore.studioPort, 41001);

  // 2) Full Dock shell + wallpaper tab roundtrip across video, image, steam, builtin, disable-remember, and syncWp
  let liveWp = {
    ok: true,
    studioBaseUrl: 'http://127.0.0.1:41001',
    studioPort: 41001,
    studioToken: 'tok-preview-1',
    steam: { authorized: true, authorizedRoot: 'D:/Steam/431960', scanned: true, items: [{ id: '778899', title: 'Sakura Shrine', type: 'video', hasPreview: true }] },
    config: {
      enabled: true,
      mediaPath: 'E:/Videos/コンポ 1.mp4',
      mediaType: 'video',
      mediaUrl: 'http://127.0.0.1:52002/wallpaper/tok/1',
      slotMediaUrls: { dark: 'http://127.0.0.1:52002/wallpaper/tok/1?slot=dark' },
      slotMediaTypes: { dark: 'video' },
      slots: { dark: { source: { kind: 'local', path: 'E:/Videos/コンポ 1.mp4' }, mediaType: 'video' } },
      library: {
        recent: [
          { id: 'rec_vid1', kind: 'video', name: 'コンポ 1.mp4', path: 'E:/Videos/コンポ 1.mp4' },
          { id: 'rec_img1', kind: 'image', name: 'sunset-hill.png', path: 'E:/Walls/sunset-hill.png' },
        ],
        favorites: [],
      },
    },
  };
  const handleWpRpc = (action, payload = {}) => {
    if (action === 'get-state') return liveWp;
    if (action === 'save-config') {
      const nextCfg = { ...liveWp.config, ...payload };
      if (payload.enabled === false) {
        nextCfg.enabled = false;
        nextCfg.mediaUrl = '';
        nextCfg.slotMediaUrls = { dark: '', light: '' };
      } else if (payload.source) {
        nextCfg.slots = { ...nextCfg.slots, dark: { ...nextCfg.slots.dark, source: payload.source } };
        if (payload.source.kind === 'builtin') {
          nextCfg.mediaPath = '';
          nextCfg.mediaType = '';
          nextCfg.mediaUrl = '';
          nextCfg.slotMediaUrls = { dark: '', light: '' };
        }
      }
      liveWp = { ...liveWp, config: nextCfg };
      return liveWp;
    }
    if (action === 'select-recent' && payload.id === 'rec_img1') {
      liveWp = {
        ...liveWp,
        config: {
          ...liveWp.config,
          enabled: true,
          mediaPath: 'E:/Walls/sunset-hill.png',
          mediaType: 'image',
          mediaUrl: 'http://127.0.0.1:52002/wallpaper/tok/2',
          slotMediaUrls: { dark: 'http://127.0.0.1:52002/wallpaper/tok/2?slot=dark' },
          slotMediaTypes: { dark: 'image' },
          slots: { dark: { source: { kind: 'local', path: 'E:/Walls/sunset-hill.png' }, mediaType: 'image' } },
        },
      };
      return liveWp;
    }
    if (action === 'select-steam' && String(payload.workshopId) === '778899') {
      liveWp = {
        ...liveWp,
        config: {
          ...liveWp.config,
          enabled: true,
          mediaPath: 'D:/Steam/431960/778899/sakura.mp4',
          mediaType: 'video',
          mediaUrl: 'http://127.0.0.1:52002/wallpaper/tok/3',
          slotMediaUrls: { dark: 'http://127.0.0.1:52002/wallpaper/tok/3?slot=dark' },
          slotMediaTypes: { dark: 'video' },
          slots: { dark: { source: { kind: 'steam', steamId: '778899', path: 'D:/Steam/431960/778899/sakura.mp4' }, mediaType: 'video' } },
        },
      };
      return liveWp;
    }
    return liveWp;
  };
  sandbox.__agPrismWallpaperCall = (raw) => {
    const req = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const res = handleWpRpc(req.action, req.payload || {});
    if (typeof sandbox.__agPrismWallpaperResolve === 'function') {
      queueMicrotask(() => sandbox.__agPrismWallpaperResolve(req.id, res));
    }
    return Promise.resolve(res);
  };
  sandbox.__agPrismDockCall = (raw) => {
    const req = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const res = req.action === 'dlc-state' ? { ok: true, packs: [] } : { ok: true };
    if (typeof sandbox.__agPrismDockResolve === 'function') {
      queueMicrotask(() => sandbox.__agPrismDockResolve(req.id, res));
    }
    return Promise.resolve(res);
  };

  const dock = sandbox.__agPrismDock;
  try {
    assert.equal(typeof dock.syncWp, 'function', 'dock-shell must export syncWp for daemon broadcasts');
    dock.open({ tab: 'wallpaper' });
    await new Promise((r) => setTimeout(r, 25));

    const host = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    const root = host?.shadowRoot || host;
    const thumb = () => root.querySelector('.wp-thumb-mini');
    const nameEl = () => root.querySelector('.wp-strip-name');

    // Local video shows real video cover element (NEVER blue gradient fallback), and upgrades to JPEG poster on loadeddata
    assert.equal(nameEl().textContent, 'コンポ 1.mp4');
    assert.equal(thumb().style.backgroundImage, 'none', 'Local video preview must never fall back to blue gradient');
    const vidCover = thumb().querySelector('video');
    assert.ok(vidCover && vidCover.getAttribute('data-wp-video-cover') === '1', 'Local video preview must mount real video cover element before poster capture');
    assert.ok(vidCover.src.startsWith('http://127.0.0.1:52002/wallpaper/tok/1'), `Expected active loopback video src, got ${vidCover.src}`);
    vidCover.readyState = 2;
    vidCover.videoWidth = 1920;
    vidCover.videoHeight = 1080;
    vidCover.dispatchEvent({ type: 'loadeddata' });
    const posterImg = thumb().querySelector('img');
    assert.ok(posterImg && posterImg.getAttribute('data-wp-poster') === '1' && posterImg.src.startsWith('data:image/jpeg;base64,'), 'Video loadeddata must capture JPEG poster frame and replace <video>');
    assert.equal(thumb().querySelector('video'), null, 'Video decoder element must be released after poster capture');

    // Disable master toggle -> remembers & keeps showing exact real video poster + name (NEVER resets to blue gradient!)
    root.querySelector('[data-testid="prism-wp-master-enabled"]').click();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(nameEl().textContent, 'コンポ 1.mp4', 'Disabling wallpaper must remember last wallpaper name');
    assert.equal(thumb().style.backgroundImage, 'none', 'Disabling wallpaper must never revert to blue gradient');
    assert.equal(thumb().querySelector('img')?.getAttribute('data-wp-poster'), '1', 'Disabling wallpaper must preserve captured real video poster');

    // Switch to local static image -> updates immediately to real image cover
    root.querySelector('[data-testid="prism-wp-recent-rec_img1"]').click();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(nameEl().textContent, 'sunset-hill.png');
    assert.ok(thumb().querySelector('img')?.src.startsWith('http://127.0.0.1:52002/wallpaper/tok/2'));

    // Disable while on local image (stream stopped) -> falls back to studioBaseUrl recent/slot-preview image URL (NEVER blue gradient!)
    root.querySelector('[data-testid="prism-wp-master-enabled"]').click();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(nameEl().textContent, 'sunset-hill.png');
    assert.equal(thumb().style.backgroundImage, 'none');
    assert.ok(thumb().querySelector('img')?.src.startsWith('http://127.0.0.1:41001/api/wallpaper/media/recent/rec_img1'), 'Disabled local image must use studioBaseUrl media route');

    // Switch to Steam item -> uses studioBaseUrl (41001, NOT stream port 52002!) steam-thumb + item title
    root.querySelector('[data-testid="prism-wp-steam-item-778899"]').click();
    await new Promise((r) => setTimeout(r, 25));
    assert.equal(nameEl().textContent, 'Sakura Shrine');
    assert.ok(thumb().querySelector('img')?.src.startsWith('http://127.0.0.1:41001/api/wallpaper/media/steam-thumb/778899?token=tok-preview-1'));

    // External daemon broadcast via dock.syncWp updates preview immediately to builtin world
    dock.syncWp({
      enabled: true,
      studioBaseUrl: 'http://127.0.0.1:41001',
      studioToken: 'tok-preview-1',
      slots: { dark: { source: { kind: 'builtin', builtinId: 'liquid-mica' } } },
      mediaPath: '',
      mediaType: '',
      mediaUrl: '',
      slotMediaUrls: { dark: '' },
    });
    assert.ok(thumb().style.backgroundImage.includes('#3c4d73'), 'syncWp builtin switch must show exact builtin gradient');
    assert.equal(thumb().querySelector('img'), null);

    // Neutral darkroom --dock-solid alignment check in dock-tokens.css
    const tokCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-tokens.css'), 'utf8');
    assert.match(tokCss, /\.prism-dock\[data-active-tab="wallpaper"\]\s*\{[^}]*--dock-solid:\s*#111216;/, 'Wallpaper tab must align --dock-solid with neutral darkroom --dock-bg');
  } finally {
    dock.destroy();
  }
});

test('System Modules DLC install routes remote ZIP when url is present and falls back to localBridge only when url is absent', async () => {
  const { DOCK_CATALOG_MODULES } = await import('../src/daemon/module-lifecycle-service.mjs');
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-system-modules.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const sysMod = sandbox.__agPrismDockSystemModules;

  const runInstallClick = async (wsePack) => {
    const host = doc.createElement('div');
    const state = { lang: 'zh-CN', activeSubtab: 'modules', config: { language: 'zh-CN', showDownloadableContent: true } };
    const calls = [];
    const ctx = {
      doc, win: sandbox, lang: 'zh-CN', state,
      uiKit: sandbox.__agPrismDockUiKit, bridges, store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      toast: () => {}, showHumanError: () => {}, refresh: () => {},
      patchConfig: () => Promise.resolve({ ok: true }),
      callDock: async (action, payload) => {
        calls.push({ action, payload });
        if (action === 'modules-catalog') {
          return {
            ok: true,
            modules: DOCK_CATALOG_MODULES.map((id) => ({
              id, enabled: true,
              group: ['wallpaper', 'mascot', 'ai'].includes(id) ? 'standalone' : 'embedded',
              category: ['wallpaper', 'mascot', 'ai'].includes(id) ? 'visual' : 'tools',
              impactLevel: 'light', tags: [], attachedDlcs: [],
            })),
          };
        }
        if (action === 'dlc-state') return { ok: true, installed: [], packs: [wsePack] };
        return { ok: true };
      },
    };
    sysMod.renderModules(host, ctx);
    await new Promise((r) => setImmediate(r));
    const btn = host.querySelector('[data-dlc-id="wallpaper-scene-engine"][data-dock-action="dlc-install"]');
    assert.ok(btn, 'wallpaper-scene-engine install button must render');
    btn.click();
    await new Promise((r) => setImmediate(r));
    return calls.find((c) => c.action === 'dlc-install');
  };

  const remoteCall = await runInstallClick({
    id: 'wallpaper-scene-engine',
    kind: 'engine-dlc',
    parentModule: 'wallpaper',
    version: '1.1.0',
    installed: false,
    localBridgeSupported: true,
    url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.9-beta.3/wallpaper-scene-engine-v1.1.0.zip',
  });
  assert.deepEqual({ ...remoteCall?.payload }, { packId: 'wallpaper-scene-engine' });

  const localCall = await runInstallClick({
    id: 'wallpaper-scene-engine',
    kind: 'engine-dlc',
    parentModule: 'wallpaper',
    version: '1.1.0',
    installed: false,
    localBridgeSupported: true,
    url: '',
  });
  assert.deepEqual({ ...localCall?.payload }, { packId: 'wallpaper-scene-engine', localBridge: true });
});

test('dock-bridges createEl isolates non-factory children as text nodes while preserving openModal external content and showToast text rendering', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const el = bridges.createEl(doc);

  // 1) Strings, Errors, and untrusted plain/fake objects passed as children must become Text nodes (nodeType=3), never mounted as elements
  const fakeInjected = { nodeType: 1, tagName: 'SCRIPT', textContent: 'alert(1)' };
  const errObj = new Error('<img src=x onerror=alert(1)>');
  const trustedSpan = el('span', { class: 'safe-child', text: 'SafeText' });
  const box = el('div', { class: 'safe-box' }, '<script>xss</script>', errObj, fakeInjected, trustedSpan);

  assert.equal(box.children.length, 4);
  assert.equal(box.children[0].nodeType, 3);
  assert.equal(box.children[0].textContent, '<script>xss</script>');
  assert.equal(box.children[1].nodeType, 3);
  assert.ok(box.children[1].textContent.includes('<img src=x onerror=alert(1)>'));
  assert.equal(box.children[2].nodeType, 3);
  assert.equal(box.children[3], trustedSpan);
  assert.equal(box.children[3].textContent, 'SafeText');

  // 2) openModal mounts external o.content DOM node and safely renders title/actions via textContent
  const modalLayer = doc.createElement('div');
  const extContent = doc.createElement('section');
  extContent.className = 'ext-content';
  extContent.textContent = 'ExternalBody';
  const modalP = bridges.openModal(modalLayer, {
    title: '<svg onload=alert(1)>',
    content: extContent,
    confirmText: 'OK',
    cancelText: 'Cancel',
  }, { doc, win: sandbox, el, state: { lang: 'en' } });
  const card = modalLayer.querySelector('.dock-modal-card');
  assert.ok(card);
  assert.equal(card.querySelector('.dock-modal-title').textContent, '<svg onload=alert(1)>');
  assert.equal(card.querySelector('.ext-content'), extContent);
  modalP.close();

  // 3) showToast renders exception/HTML strings strictly via textContent
  const toastLayer = doc.createElement('div');
  const timers = new Set();
  const toastEl = bridges.showToast(
    toastLayer,
    '<b>boom</b>',
    { tone: 'error', durationMs: 2000, actions: [{ label: '<i>Retry</i>' }] },
    { doc, win: sandbox, el, toastTimers: timers, t: bridges.createTranslator({ lang: 'en' }) }
  );
  assert.equal(toastEl.querySelector('.dock-toast-msg').textContent, '<b>boom</b>');
  assert.equal(toastEl.querySelector('.dock-toast-btn').textContent, '<i>Retry</i>');
  toastEl.dismiss();
});

test('Issue #343: System tab surfaces lastArchiveResult failure notice with blockers and hides it when ok', async () => {
  const { sandbox, doc } = loadDockScripts([
    'dock-i18n-cjk.js',
    'dock-i18n-latin.js',
    'dock-i18n-v2-cjk.js',
    'dock-i18n-v2-latin.js',
    'dock-bridges.js',
    'dock-ui-kit.js',
    'dock-tab-system.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const sysMod = sandbox.__agPrismDockModules.system;
  let healthPayload = {
    ok: true,
    totalMb: 120,
    mainCount: 10,
    subagentCount: 4,
    subagentMb: 12,
    lsMemoryMb: 450,
    lastArchiveResult: {
      ok: false,
      code: 'HOST_EXIT_TIMEOUT',
      error: 'Timed out waiting for Antigravity to exit',
      recordedAt: '2026-12-07T03:23:51.089Z',
      blockers: [{ imageName: 'agy', pid: 48972 }],
    },
  };
  const container = doc.createElement('div');
  const t = bridges.createTranslator({ lang: 'en' });
  sysMod.render(container, {
    doc,
    win: sandbox,
    bridges,
    uiKit: sandbox.__agPrismDockUiKit,
    t,
    state: { config: { language: 'en' }, activeSubtab: 'general' },
    callDock: async () => ({ ok: true }),
    callRepo: async (act) => (act === 'storage-health' ? healthPayload : { ok: true }),
  });
  await new Promise((r) => setTimeout(r, 20));
  const notice = container.querySelector('[data-testid="prism-sys-last-archive-error"]');
  assert.ok(notice, 'System tab must render prism-sys-last-archive-error container');
  assert.equal(notice.hidden, false, 'Failure notice must be visible when lastArchiveResult.ok === false');
  assert.match(notice.textContent, /Last archive failed/);
  assert.match(notice.textContent, /Timed out waiting for Antigravity to exit/);
  assert.match(notice.textContent, /agy \(48972\)/);

  // Refreshing after a successful archive hides the failure notice
  healthPayload = { ...healthPayload, lastArchiveResult: { ok: true, movedCount: 5, movedMb: 7.4 } };
  const refreshBtn = container.querySelector('[data-testid="prism-sys-storage-refresh"]');
  refreshBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(notice.hidden, true, 'Failure notice must hide once lastArchiveResult.ok === true');
});

test('Issue #349: language="auto" ignores host <html lang="en"> and honors data-ag-cs-lang / navigator.language', () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js',
  ], {
    navigator: { language: 'zh-CN', languages: ['zh-CN', 'en-US'] },
  });
  doc.documentElement.setAttribute('lang', 'en');
  const bridges = sandbox.__agPrismDockBridges;

  // 1) navigator.language="zh-CN" overrides fixed host <html lang="en"> when config.language="auto"
  assert.equal(bridges.resolveLang({ config: { language: 'auto' } }, doc, sandbox), 'zh-CN');
  const trNav = bridges.createTranslator({ config: { language: 'auto' } }, { doc, win: sandbox });
  assert.equal(trNav('dock.mod.appearance'), '外观');

  // 2) data-ag-cs-lang takes highest priority over navigator.language and <html lang="en">
  doc.documentElement.setAttribute('data-ag-cs-lang', 'zh-TW');
  assert.equal(bridges.resolveLang({ config: { language: 'auto' } }, doc, sandbox), 'zh-TW');
  const trAttr = bridges.createTranslator({ config: { language: 'auto' } }, { doc, win: sandbox });
  assert.equal(trAttr('dock.mod.appearance'), '外觀');

  // 3) Explicit non-auto config.language always wins
  assert.equal(bridges.resolveLang({ config: { language: 'en' } }, doc, sandbox), 'en');
});

test('Issue #366: dock-tab-ai-profiles defaults timeoutMs to 60000, falls back to 60000 on cleared/zero input, and preserves custom timeoutMs', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const profMod = sandbox.__agPrismDockAiProfiles;
  const state = { lang: 'en', config: { language: 'en' } };
  const saveCalls = [];
  let currentProfiles = [
    {
      id: 'p-custom',
      name: 'Custom Timeout Profile',
      protocol: 'openai-compat',
      baseUrl: 'https://custom.example.com/v1',
      hasApiKey: true,
      apiKey: 'sk-...9999',
      defaultModel: 'gpt-5',
      timeoutMs: 25000,
      useProxy: true,
      enabled: true,
    },
  ];
  const ctx = {
    doc,
    win: sandbox,
    lang: 'en',
    uiKit: sandbox.__agPrismDockUiKit,
    bridges,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    toast: () => {},
    showHumanError: () => {},
    callDock: async (action, payload) => {
      if (action === 'llm-validate-and-save') {
        saveCalls.push(payload);
        const saved = { ...payload.profile, id: payload.profile.id || 'p-new', hasApiKey: true, enabled: true };
        return { ok: true, profile: saved, state: { profiles: [saved], bindings: {} } };
      }
      return { ok: true };
    },
  };

  // 1) New profile defaults to 60000 and falls back to 60000 when cleared/invalid
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  profMod.renderProfilesGroup(host, ctx, { profiles: currentProfiles, bindings: {} });

  host.querySelector('[data-dock-action="llm-add-profile"]').click();
  let ed = host.querySelector('[data-testid="prism-ai-profile-editor"]');
  let tInp = ed.querySelector('[data-dock-field="timeoutMs"]');
  assert.equal(tInp.value, '60000', 'New profile draft must default timeoutMs to 60000');

  ed.querySelector('[data-dock-field="name"]').value = 'New Profile';
  ed.querySelector('[data-dock-field="baseUrl"]').value = 'https://new.example.com/v1';
  ed.querySelector('[data-dock-field="apiKey"]').value = 'sk-new-123456';
  tInp.value = '';
  tInp.dispatchEvent({ type: 'input', target: tInp });
  ed.querySelector('[data-dock-action="llm-validate-and-save"]').click();
  await new Promise((r) => setTimeout(r, 15));

  assert.equal(saveCalls.length, 1);
  assert.equal(saveCalls[0].profile.timeoutMs, 60000, 'Cleared timeoutMs must fall back to 60000');
  assert.equal(saveCalls[0].timeoutMs, 60000);

  // 2) Existing profile with custom timeoutMs=25000 preserves 25000, and falls back to 60000 only if cleared/zero
  profMod.renderProfilesGroup(host, ctx, { profiles: currentProfiles, bindings: {} }, { forceDispose: true });
  host.querySelector('[data-dock-action="llm-edit-profile"][data-profile-id="p-custom"]').click();
  ed = host.querySelector('[data-testid="prism-ai-profile-editor"]');
  tInp = ed.querySelector('[data-dock-field="timeoutMs"]');
  assert.equal(tInp.value, '25000', 'Existing custom timeoutMs=25000 must be preserved unchanged');

  ed.querySelector('[data-dock-action="llm-validate-and-save"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(saveCalls.length, 2);
  assert.equal(saveCalls[1].profile.timeoutMs, 25000);
  assert.equal(saveCalls[1].timeoutMs, 25000);

  // Zero/invalid input on custom profile marks dirty and falls back to 60000
  host.querySelector('[data-dock-action="llm-edit-profile"][data-profile-id="p-custom"]').click();
  ed = host.querySelector('[data-testid="prism-ai-profile-editor"]');
  tInp = ed.querySelector('[data-dock-field="timeoutMs"]');
  tInp.value = '0';
  tInp.dispatchEvent({ type: 'input', target: tInp });
  assert.equal(ed.querySelector('[data-testid="prism-ai-unsaved-badge"]').hidden, false, 'Clearing custom 25000 -> fallback 60000 must mark editor dirty');
  ed.querySelector('[data-dock-action="llm-validate-and-save"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(saveCalls.length, 3);
  assert.equal(saveCalls[2].profile.timeoutMs, 60000);
  if (typeof host.__agAiEditorDispose === 'function') host.__agAiEditorDispose();
});

test('Issue #373: Appearance exposes palette="host" in light mode while preserving lightPreset and search visibility', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-i18n-v3-cjk.js', 'dock-i18n-v3-latin.js', 'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-specimen.js', 'dock-theme-covers.js', 'dock-theme-gallery.js', 'dock-tab-themes.js', 'dock-tab-appearance.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const themesMod = sandbox.__agPrismDockModules.themes;
  const covers = sandbox.__agPrismThemeCovers;
  const patches = [];
  const state = {
    lang: 'en',
    resolvedTheme: 'light',
    activeTab: 'themes',
    activeSubtab: 'classic',
    config: { language: 'en', themeId: 'classic', themeOverride: 'light', palette: 'obsidian', lightPreset: 'alabaster' },
  };
  const makeCtx = () => ({
    doc,
    win: sandbox,
    lang: 'en',
    uiKit: sandbox.__agPrismDockUiKit,
    specimen: sandbox.__agPrismDockSpecimen,
    store: sandbox.__agPrismDockStore,
    bridges,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    toast: () => {},
    showHumanError: () => {},
    patchConfig: (p) => {
      Object.assign(state.config, p);
      patches.push({ ...p });
      return Promise.resolve({ ok: true });
    },
  });

  const host = doc.createElement('div');
  doc.body.appendChild(host);
  covers.renderClassicDetail(host, makeCtx(), { isDark: false });

  const palCtrl = host.querySelector('[data-testid="prism-dock-ctrl-palette"]');
  const lpCtrl = host.querySelector('[data-testid="prism-dock-ctrl-lightPreset"]');
  const hostBtn = host.querySelector('[data-testid="prism-dock-palette-host"]');
  const obsBtn = host.querySelector('[data-testid="prism-dock-palette-obsidian"]');
  const alabBtn = host.querySelector('[data-testid="prism-dock-lightPreset-alabaster"]');
  assert.ok(palCtrl, 'light mode Classic detail must render palette control');
  assert.ok(lpCtrl, 'light mode Classic detail must preserve lightPreset control');
  assert.ok(hostBtn && obsBtn && alabBtn, 'palette host/obsidian and lightPreset buttons must render in light mode');
  assert.ok(host.querySelector('[data-testid="prism-palette-host-hint"]'), 'host palette hint renders when palette !== host in light mode');

  // Switch to host in light mode, re-render (hint hides), then switch back to obsidian
  hostBtn.click();
  await Promise.resolve();
  assert.deepEqual(patches[0], { palette: 'host' });

  host.textContent = '';
  covers.renderClassicDetail(host, makeCtx(), { isDark: false });
  assert.equal(host.querySelector('[data-testid="prism-palette-host-hint"]'), null, 'host palette hint must hide when palette === host');

  host.querySelector('[data-testid="prism-dock-palette-obsidian"]').click();
  await Promise.resolve();
  assert.deepEqual(patches[1], { palette: 'obsidian' });

  // Search items expose themes:palette (subtab classic) in both light and dark modes
  const lightSearch = themesMod.getSearchItems(makeCtx());
  assert.equal(lightSearch.some((item) => item.id === 'themes:palette' && item.subtab === 'classic'), true);
  assert.equal(lightSearch.some((item) => item.id === 'themes:lightPreset' && item.subtab === 'classic'), true);
  state.resolvedTheme = 'dark';
  state.config.themeOverride = 'dark';
  const darkSearch = themesMod.getSearchItems(makeCtx());
  assert.equal(darkSearch.some((item) => item.id === 'themes:palette' && item.subtab === 'classic'), true);
  assert.equal(darkSearch.some((item) => item.id === 'themes:darkAura' && item.subtab === 'classic'), true);
});

test('Ch20 PrismDock: data-agi18n-ignore stamping, 9-locale tpSwitchHint toggle hints, and on-demand mutex banner (0 DOM when clean)', () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-host-trigger.js', 'dock-tab-workspace.js', 'dock-tab-mascot.js',
    'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
    'dock-shell.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const packs = sandbox.__agPrismDockI18n?.packs || {};
  const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  for (const loc of ['zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'es', 'fr', 'de', 'tr']) {
    assert.ok(String(packs[loc]?.tpSwitchHint || '').trim().length > 0, `tpSwitchHint missing for ${loc}`);
    assert.ok(String(packs[loc]?.tpMutexWarn || '').trim().length > 0, `tpMutexWarn missing for ${loc}`);
    if (['en', 'es', 'fr', 'de', 'tr', 'ko'].includes(loc)) {
      assert.equal(CJK_RE.test(packs[loc].tpSwitchHint), false, `tpSwitchHint[${loc}] must have 0 Hanzi`);
      assert.equal(CJK_RE.test(packs[loc].tpMutexWarn), false, `tpMutexWarn[${loc}] must have 0 Hanzi`);
    }
  }

  // Trigger + Shell stamp data-agi18n-ignore="true"
  const trigSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-host-trigger.js'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-shell.js'), 'utf8');
  assert.ok(trigSrc.includes("'data-agi18n-ignore':'true'"), 'dock-host-trigger must stamp data-agi18n-ignore=true');
  assert.ok(shellSrc.includes("'data-agi18n-ignore':'true'"), 'dock-shell must stamp data-agi18n-ignore=true');

  const mkCtx = (lang = 'en', subtab = 'general') => {
    const state = { lang, activeSubtab: subtab, config: { language: lang, mascot: 'crab' } };
    return {
      doc, win: sandbox, lang, state,
      uiKit: sandbox.__agPrismDockUiKit, bridges, store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc), t: bridges.createTranslator(state, { doc, win: sandbox }),
      toast: () => {}, showHumanError: () => {}, refresh: () => {},
      patchConfig: () => Promise.resolve({ ok: true }),
      callDock: async () => ({ ok: true, modules: [], installed: [], packs: [] }),
    };
  };

  // Workspace tab attaches tpSwitchHint on telemetryModule & omniModule
  const wsHost = doc.createElement('div');
  sandbox.__agPrismDockModules.workspace.render(wsHost, mkCtx('en', 'telemetry'));
  assert.ok(wsHost.querySelector('[data-prism-key="telemetryModule"]')?.textContent?.includes(packs.en.tpSwitchHint));
  assert.ok(wsHost.querySelector('[data-prism-key="omniModule"]')?.textContent?.includes(packs.en.tpSwitchHint));

  // Mascot tab attaches tpSwitchHint near mascot-disable
  const masHost = doc.createElement('div');
  sandbox.__agPrismDockModules.mascot.render(masHost, mkCtx('en'));
  assert.ok(masHost.querySelector('[data-prism-key="mascot-disable"]')?.textContent?.includes(packs.en.tpSwitchHint));

  // System tab: clean state -> 0 banner DOM nodes; conflict -> renders 1 read-only banner with IDs; hostLocalization shows tpSwitchHint
  sandbox.__agPrism = { getState: () => ({ thirdPartyDiagnostics: { ctx: [], i18n: [], omni: [], coexistB: [], mutex: [], heavyThemes: [] } }) };
  const sysCleanHost = doc.createElement('div');
  sandbox.__agPrismDockModules.system.render(sysCleanHost, mkCtx('en', 'general'));
  assert.equal(sysCleanHost.querySelector('[data-testid="prism-tp-mutex-banner"]'), null, 'Clean state must render 0 mutex banner DOM nodes');
  assert.ok(sysCleanHost.querySelector('[data-prism-control="hostLocalization"]')?.textContent?.includes(packs.en.tpSwitchHint));

  sandbox.__agPrism = { getState: () => ({ thirdPartyDiagnostics: { ctx: [], i18n: [], omni: [], coexistB: [], mutex: [{ id: 'agy-claude-style' }], heavyThemes: [{ id: 'chuanban' }] } }) };
  const sysWarnHost = doc.createElement('div');
  sandbox.__agPrismDockModules.system.render(sysWarnHost, mkCtx('zh-CN', 'general'));
  const banner = sysWarnHost.querySelector('[data-testid="prism-tp-mutex-banner"]');
  assert.ok(banner, 'Mutex/heavyThemes conflict must render 1 read-only banner');
  assert.ok(banner.textContent.includes('agy-claude-style') && banner.textContent.includes('chuanban'));
});

test('Beta badges: mascot keeps primary System card + mascot tab header & first group Beta badges, while codexSuite and Workspace context-guard are graduated (no Beta badge)', async () => {
  const { DOCK_CATALOG_MODULES } = await import('../src/daemon/module-lifecycle-service.mjs');
  const { doc, sandbox: win } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
    'dock-tab-appearance.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery-filter.js',
    'dock-wp-gallery.js', 'dock-tab-wallpaper.js', 'dock-we-props-parser.js', 'dock-we-props.js',
    'dock-tab-workspace.js', 'dock-tab-mascot.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
    'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
    'dock-host-trigger.js', 'dock-shell.js',
  ], {
    navigator: { language: 'zh-CN' },
    MutationObserver: class { observe() {} disconnect() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    __agPrismDockCall(raw) {
      const req = JSON.parse(raw);
      if (req.action === 'modules-catalog') {
        win.__agPrismDockResolve?.(req.id, {
          ok: true,
          modules: DOCK_CATALOG_MODULES.map((id) => ({
            id,
            enabled: true,
            beta: false,
            group: ['wallpaper', 'mascot', 'ai'].includes(id) ? 'standalone' : 'embedded',
            category: ['wallpaper', 'mascot', 'ai'].includes(id) ? 'visual' : 'tools',
            impactLevel: 'light',
            tags: [],
            attachedDlcs: [],
          })),
        });
      } else if (req.action === 'dlc-state') {
        win.__agPrismDockResolve?.(req.id, { ok: true, installed: [], packs: [] });
      } else {
        win.__agPrismDockResolve?.(req.id, { ok: true });
      }
    },
  });

  const dock = win.__agPrismDock;
  try {
    dock.sync({ language: 'zh-CN', hiddenDockTabs: '', mascot: 'crab' });
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    const rootEl = hostEl.shadowRoot || hostEl;
    const mainEl = rootEl.querySelector('.dock-main');

    // 1) System -> Modules: mascot remains in primary card zone with Beta badge; codexSuite sits in modules-suite without Beta
    dock.open({ tab: 'system', subtab: 'modules', skipHydrate: true });
    await new Promise((r) => setTimeout(r, 20));
    const primarySec = mainEl.querySelector('[data-dock-section="modules-standalone"]');
    const mascotCard = primarySec?.querySelector('.dock-mod-card[data-module-id="mascot"]');
    assert.ok(mascotCard, 'mascot must remain in modules-standalone primary card section');
    const mascotCardBeta = mascotCard.querySelectorAll('.micro-badge').find((b) => b.textContent === 'Beta');
    assert.ok(mascotCardBeta && mascotCardBeta.classList.contains('is-warn'), 'mascot System card must carry micro-badge.is-warn Beta badge');
    const suiteCard = mainEl.querySelector('[data-dock-section="modules-suite"]')?.querySelector('.dock-mod-card[data-module-id="codexSuite"]');
    assert.ok(suiteCard, 'codexSuite must render in modules-suite');
    assert.equal(suiteCard.querySelectorAll('.micro-badge').find((b) => b.textContent === 'Beta'), undefined, 'codexSuite must not display Beta badge');
    assert.equal(mainEl.querySelector('[data-dock-section="modules-beta"]'), null);

    // 2) Mascot tab: top bar [data-dock-tab-beta="mascot"] and first group head both display Beta badge
    dock.switchTab('mascot');
    const topBeta = rootEl.querySelector('[data-dock-tab-beta="mascot"]');
    assert.ok(topBeta, 'dock header must mount [data-dock-tab-beta="mascot"]');
    assert.equal(topBeta.textContent, 'Beta');
    assert.equal(topBeta.classList.contains('micro-badge'), true);
    assert.equal(topBeta.classList.contains('is-warn'), true);
    assert.equal(topBeta.hidden, false, 'mascot tab top Beta badge must be visible when activeTab=mascot');
    assert.equal(topBeta.hasAttribute('hidden'), false);

    const firstMascotGroup = mainEl.querySelector('[data-dock-section="mascot-squad"]');
    const groupBeta = firstMascotGroup?.querySelector('.group-head')?.querySelectorAll('.micro-badge').find((b) => b.textContent === 'Beta');
    assert.ok(groupBeta && groupBeta.classList.contains('is-warn'), 'mascot first group head must carry micro-badge.is-warn Beta badge');

    // 3) Workspace tab: mascot header Beta hides, and context-guard card title no longer displays Beta badge
    dock.switchTab('workspace', 'telemetry');
    assert.equal(topBeta.hidden, true, 'mascot tab top Beta badge must hide on non-mascot tabs');
    assert.equal(topBeta.hasAttribute('hidden'), true);

    const cgCard = mainEl.querySelector('[data-dock-section="context-guard"]');
    assert.ok(cgCard, 'Workspace telemetry subtab must render context-guard card');
    assert.ok(cgCard.querySelector('.prism-card-title'), 'context-guard card must still render .prism-card-title');
    const cgBeta = cgCard.querySelectorAll('.micro-badge').find((b) => b.textContent === 'Beta');
    assert.equal(cgBeta, undefined, 'context-guard card must no longer carry a Beta badge');
  } finally {
    dock.destroy();
  }
});

test('dock-shell preserves open <details> folds across in-place patchConfig rerenders', () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-host-trigger.js',
    'dock-tab-appearance.js', 'dock-shell.js',
  ]);
  const shell = sandbox.__agPrismDock;
  try {
    shell.open({ tab: 'appearance' });
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    const sr = hostEl?.shadowRoot || hostEl;
    const advBefore = sr?.querySelector('[data-testid="prism-dock-appearance-advanced"]');
    assert.ok(advBefore, 'advanced <details> fold must render');
    advBefore.open = true;
    advBefore.setAttribute('open', '');
    sr.querySelector('[data-testid="prism-dock-codeLigatures-switch"]').click();
    const advAfter = sr.querySelector('[data-testid="prism-dock-appearance-advanced"]');
    assert.ok(advAfter && advAfter !== advBefore, 'patchConfig must rebuild appearance DOM');
    assert.equal(Boolean(advAfter.open || advAfter.hasAttribute('open')), true);
  } finally {
    shell.destroy();
  }
});

test('Slice 3 A3 + A6 frontend: initial get-state race guard protects active tab & motion-off banner patches motionLevel', async () => {
  // 1) A3: switching activeTab away while initial get-state is in flight must NOT wipe the new tab's DOM
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-bridges.js', 'dock-store.js',
    'dock-ui-kit.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery.js', 'dock-tab-wallpaper.js',
  ]);
  const bridges = sandbox.__agPrismDockBridges;
  const store = sandbox.__agPrismDockStore;
  let resolveState = null;
  let refreshCount = 0;
  const state = { activeTab: 'wallpaper', activeSubtab: 'gallery', open: true, config: { language: 'zh-CN' }, resolvedTheme: 'dark' };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'zh-CN',
    store,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(state, { doc, win: sandbox }),
    state,
    callWallpaper: (action) => {
      if (action === 'get-state') return new Promise((r) => { resolveState = r; });
      return Promise.resolve({ ok: true });
    },
    refresh: () => { refreshCount += 1; },
    toast: () => {},
  };

  const mainBox = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(mainBox, ctx);
  assert.equal(typeof resolveState, 'function', 'initial render must issue get-state');

  // User switches to appearance tab while get-state is still pending; appearance paints into mainBox
  state.activeTab = 'appearance';
  const appMarker = doc.createElement('div');
  appMarker.setAttribute('data-testid', 'appearance-tab-sentinel');
  mainBox.replaceChildren(appMarker);

  resolveState({
    ok: true,
    serverRunning: true,
    config: { enabled: false, slots: { dark: {}, light: {} }, library: { recent: [], favorites: [] } },
    steam: { authorized: false, scanned: false, items: [] },
  });
  await new Promise((r) => setTimeout(r, 15));

  assert.ok(mainBox.querySelector('[data-testid="appearance-tab-sentinel"]'), 'A3: delayed get-state must NOT wipe another active tab DOM');
  assert.equal(mainBox.querySelector('[data-testid="prism-wp-sticky"]'), null, 'A3: wallpaper DOM must not redraw onto appearance tab');
  assert.equal(refreshCount, 0);

  // 2) A6: motionLevel='off' banner distinguishes motion-off from OS reduced-motion and patches motionLevel='standard'
  const env2 = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-bridges.js', 'dock-store.js',
    'dock-ui-kit.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery.js', 'dock-tab-wallpaper.js',
  ]);
  const patches = [];
  let syncCalls = 0;
  env2.doc.documentElement.setAttribute('data-ag-cs-motion', 'off');
  env2.sandbox.__agPrismWallpaper = {
    getState: () => ({ enabled: true, pausedByMotionOff: true, pausedBySystemReducedMotion: false, pausedByReducedMotion: true, ignoreReducedMotion: false }),
    syncVideoPlayback: () => { syncCalls += 1; },
  };
  const st2 = {
    activeTab: 'wallpaper',
    activeSubtab: 'gallery',
    open: true,
    config: { language: 'en', motionLevel: 'off', ignoreReducedMotion: false },
    resolvedTheme: 'dark',
    wallpaper: { config: { enabled: true, slots: { dark: {}, light: {} }, library: { recent: [], favorites: [] } } },
  };
  const ctx2 = {
    doc: env2.doc,
    win: env2.sandbox,
    lang: 'en',
    store: env2.sandbox.__agPrismDockStore,
    el: env2.sandbox.__agPrismDockBridges.createEl(env2.doc),
    t: env2.sandbox.__agPrismDockBridges.createTranslator(st2, { doc: env2.doc, win: env2.sandbox }),
    state: st2,
    callWallpaper: async () => ({ ok: true }),
    patchConfig: async (p) => { patches.push(p); },
    refresh: () => {},
    toast: () => {},
  };
  const host2 = env2.doc.createElement('div');
  env2.sandbox.__agPrismDockModules.wallpaper.render(host2, ctx2);
  const banner = host2.querySelector('[data-testid="prism-wp-rm-banner"]');
  assert.ok(banner, 'A6: motion-off must render pause banner');
  assert.equal(banner.getAttribute('data-pause-reason'), 'motion-off');
  host2.querySelector('[data-testid="prism-wp-rm-resume"]')?.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual({ ...patches[0] }, { motionLevel: 'standard' }, 'A6: motion-off resume must patch motionLevel=standard');
  assert.equal(env2.doc.documentElement.getAttribute('data-ag-cs-motion'), 'standard');
  assert.equal(syncCalls, 1);

  // A6: both OS RM and motion-off active -> patches both
  env2.doc.documentElement.setAttribute('data-ag-cs-motion', 'off');
  env2.sandbox.__agPrismWallpaper.getState = () => ({
    enabled: true, pausedByMotionOff: true, pausedBySystemReducedMotion: true, pausedByReducedMotion: true, ignoreReducedMotion: false,
  });
  st2.config.motionLevel = 'off';
  env2.sandbox.__agPrismDockModules.wallpaper.render(host2, ctx2);
  assert.equal(host2.querySelector('[data-testid="prism-wp-rm-banner"]')?.getAttribute('data-pause-reason'), 'both');
  host2.querySelector('[data-testid="prism-wp-rm-resume"]')?.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual({ ...patches[1] }, { ignoreReducedMotion: true, motionLevel: 'standard' });
});

test('Slice 3 A4 frontend: dock-we-props & dock-wp-gallery respect readyToRender===false and pass { force: true } on recheck', async () => {
  // 1) dock-we-props: weFound=true & ffmpegFound=true & readyToRender=false -> NOT ready, recheck passes { force: true }
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-bridges.js', 'dock-store.js',
    'dock-ui-kit.js', 'dock-we-props.js',
  ]);
  const calls = [];
  let envCalls = 0;
  const st = { config: { language: 'en' }, resolvedTheme: 'dark' };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'en',
    store: sandbox.__agPrismDockStore,
    el: sandbox.__agPrismDockBridges.createEl(doc),
    t: sandbox.__agPrismDockBridges.createTranslator(st, { doc, win: sandbox }),
    state: st,
    callWallpaper: async (action, payload) => {
      calls.push({ action, payload });
      if (action === 'we-scene-env') {
        envCalls += 1;
        return envCalls === 1
          ? { ok: true, supported: true, platform: 'win32', weFound: true, ffmpegFound: true, readyToRender: false, preferredEncoder: null, encoders: { h264_nvenc: false, libx264: false }, captureModes: { gdigrab: false } }
          : { ok: true, supported: true, platform: 'win32', weFound: true, ffmpegFound: true, readyToRender: true, preferredEncoder: 'libx264' };
      }
      if (action === 'we-scene-props-get') {
        return { ok: true, schema: [], values: {}, defaults: {}, cached: false };
      }
      return { ok: true };
    },
    toast: () => {},
  };
  const slot = doc.createElement('div');
  sandbox.__agPrismDockWeProps.renderWePropsPanel(slot, ctx, {
    steamItem: { id: '2860663011', title: 'Test Scene', type: 'scene' },
    slotKey: 'dark',
    callWp: (a, p) => ctx.callWallpaper(a, p),
  });
  await new Promise((r) => setTimeout(r, 20));

  const badge = slot.querySelector('[data-testid="prism-we-env-badge"]');
  const guide = slot.querySelector('[data-testid="prism-we-env-guide"]');
  assert.ok(badge && badge.classList.contains('is-warn'), 'A4: readyToRender=false must render warning badge even when weFound & ffmpegFound are true');
  assert.equal(guide.hidden, false, 'A4: capability-gap guide must be visible');
  assert.ok(guide.textContent.includes('H.264') && guide.textContent.includes('gdigrab'), 'A4: guide must call out missing encoder/gdigrab');

  slot.querySelector('[data-testid="prism-we-recheck-env"]')?.click();
  await new Promise((r) => setTimeout(r, 20));
  const recheckCall = calls.filter((c) => c.action === 'we-scene-env')[1];
  assert.equal(recheckCall?.payload?.force, true, 'A4: dock-we-props recheck must send { force: true }');
  assert.equal(badge.classList.contains('is-ok'), true, 'A4: forced recheck returning readyToRender=true updates badge to ok');

  // 2) dock-wp-gallery: recheck passes { force: true } and refuses false-ready when readyToRender===false
  const envG = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-bridges.js', 'dock-store.js',
    'dock-ui-kit.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery.js', 'dock-tab-wallpaper.js',
  ]);
  const gCalls = [];
  const gToasts = [];
  const gSt = {
    activeTab: 'wallpaper',
    activeSubtab: 'gallery',
    open: true,
    config: { language: 'en' },
    resolvedTheme: 'dark',
    wallpaper: {
      config: { enabled: false, slots: { dark: {}, light: {} }, library: { recent: [], favorites: [] } },
      steam: { authorized: true, authorizedRoot: 'D:/Steam/431960', scanned: true, items: [{ id: '2860663011', title: 'Scene A', type: 'scene', hasPreview: true }] },
    },
  };
  const gCtx = {
    doc: envG.doc,
    win: envG.sandbox,
    lang: 'en',
    store: envG.sandbox.__agPrismDockStore,
    el: envG.sandbox.__agPrismDockBridges.createEl(envG.doc),
    t: envG.sandbox.__agPrismDockBridges.createTranslator(gSt, { doc: envG.doc, win: envG.sandbox }),
    state: gSt,
    callDock: async (action) => (action === 'dlc-state' ? { ok: true, packs: [{ id: 'wallpaper-scene-engine', installed: true }] } : { ok: true }),
    callWallpaper: async (action, payload) => {
      gCalls.push({ action, payload });
      if (action === 'select-steam') return { ok: false, code: 'ffmpeg_not_found', missingDependency: 'ffmpeg', platform: 'win32' };
      if (action === 'we-scene-env') return { ok: true, weFound: true, ffmpegFound: true, readyToRender: false, platform: 'win32' };
      return { ok: true };
    },
    refresh: () => {},
    toast: (m, lv) => gToasts.push({ m, lv }),
  };
  const gHost = envG.doc.createElement('div');
  envG.sandbox.__agPrismDockModules.wallpaper.render(gHost, gCtx);
  await new Promise((r) => setTimeout(r, 20));
  gHost.querySelector('[data-testid="prism-wp-steam-item-2860663011"]')?.click();
  await new Promise((r) => setTimeout(r, 20));
  const depCard = gHost.querySelector('[data-testid="prism-wp-dep-error"]');
  assert.ok(depCard, 'gallery dep error card must mount on missing ffmpeg');
  gHost.querySelector('[data-testid="prism-wp-dep-recheck"]')?.click();
  await new Promise((r) => setTimeout(r, 20));
  const gRecheck = gCalls.find((c) => c.action === 'we-scene-env');
  assert.equal(gRecheck?.payload?.force, true, 'A4: dock-wp-gallery recheck must send { force: true }');
  assert.equal(gToasts.some((x) => x.lv === 'ok'), false, 'A4: readyToRender=false must NOT toast ready');
  const nextDepCard = gHost.querySelector('[data-testid="prism-wp-dep-error"]');
  assert.ok(nextDepCard && nextDepCard.getAttribute('data-error-code') === 'render_env_not_ready', 'A4: gallery must keep capability-gap error card when readyToRender=false');
});

test('Slice 3 A5: unobs(rt) cancels in-flight gallery thumbs, clears src, and releases MAX_T=4 slots for queued items', async () => {
  const { doc, sandbox } = loadDockScripts(['dock-bridges.js', 'dock-wp-gallery-filter.js']);
  const filterApi = sandbox.__agPrismDockWpGalleryFilter;
  assert.ok(filterApi && typeof filterApi.attachThumb === 'function' && typeof filterApi.unobs === 'function');
  const mk = (c, tag, attrs = {}) => sandbox.__agPrismDockBridges.createEl(doc)(tag, attrs);
  const br = { mk };
  const c = { doc, win: sandbox };

  const rootA = doc.createElement('div');
  const rootB = doc.createElement('div');
  const makeCard = (parent, id, url) => {
    const card = doc.createElement('div');
    card.setAttribute('data-wp-id', id);
    const thumbHost = doc.createElement('div');
    card.appendChild(thumbHost);
    parent.appendChild(card);
    filterApi.attachThumb(c, br, thumbHost, url, card);
    return { card, img: thumbHost.querySelector('img'), url };
  };

  try {
    const aCards = [1, 2, 3, 4].map((i) => makeCard(rootA, `a-${i}`, `http://127.0.0.1:4555/t/${i}.jpg`));
    const bCard = makeCard(rootB, 'b-5', 'http://127.0.0.1:4555/t/5.jpg');
    await new Promise((r) => setTimeout(r, 15));

    for (const item of aCards) assert.equal(item.img.src, item.url, 'first 4 thumbs saturate MAX_T=4');
    assert.equal(bCard.img.src || '', '', '5th thumb waits while MAX_T=4 slots are full');

    // Cancelling rootA releases all 4 in-flight slots, clears src, and pumps bCard immediately
    filterApi.unobs(rootA);
    for (const item of aCards) assert.equal(item.img.getAttribute('src'), null, 'A5: cancelled in-flight img must remove src');
    assert.equal(bCard.img.src, bCard.url, 'A5: releasing cancelled slots must immediately pump 5th queued thumb');
  } finally {
    filterApi.rstPl();
  }
});

test('Slice 3 A0 Dock default: workspace telemetryPassiveQuotaOnly defaults to false when unset', () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-bridges.js', 'dock-store.js',
    'dock-ui-kit.js', 'dock-tab-workspace.js',
  ]);
  const state = { activeTab: 'workspace', activeSubtab: 'telemetry', config: { language: 'en' }, resolvedTheme: 'dark' };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'en',
    store: sandbox.__agPrismDockStore,
    el: sandbox.__agPrismDockBridges.createEl(doc),
    t: sandbox.__agPrismDockBridges.createTranslator(state, { doc, win: sandbox }),
    state,
    patchConfig: () => {},
  };
  const host = doc.createElement('div');
  sandbox.__agPrismDockModules.workspace.render(host, ctx);
  const sw = host.querySelector('[data-testid="prism-dock-telemetryPassiveQuotaOnly-switch"]');
  assert.ok(sw, 'telemetryPassiveQuotaOnly switch must render in workspace telemetry subtab');
  assert.equal(sw.getAttribute('aria-checked'), 'false', 'A0 Dock default: telemetryPassiveQuotaOnly must default to false');
});

test('Slice 3 P4 + B3: dock-specimen avoids sync write-then-read thrash on drawers & dock-tokens/dock-shell use neutral focus/sheen defaults', () => {
  // 1) P4: dock-specimen drawer expand defers read to rAF; close reads before write; dispose cancels pending rAF
  const rafQueue = [];
  const cancelledRafs = [];
  let nextRafId = 1;
  const events = [];
  const { doc, sandbox } = loadDockScripts(['dock-specimen.js'], {
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.push({ id, cb, cancelled: false });
      return id;
    },
    cancelAnimationFrame(id) {
      cancelledRafs.push(id);
      const item = rafQueue.find((r) => r.id === id);
      if (item) item.cancelled = true;
    },
    getComputedStyle() {
      events.push('read:style');
      return { paddingTop: '8px', paddingBottom: '8px', marginBottom: '0px' };
    },
  });

  const dock = doc.createElement('div');
  dock.setAttribute('data-motion', 'standard');
  const main = doc.createElement('div');
  const det = doc.createElement('details');
  det.classList.add('swiss-drawer');
  det.open = false;
  const sum = doc.createElement('summary');
  sum.classList.add('prism-fold-summary');
  sum.closest = (sel) => (String(sel).includes('prism-fold-summary') ? sum : null);
  const body = doc.createElement('div');
  body.classList.add('prism-fold-body');
  Object.defineProperty(body, 'offsetHeight', {
    get() { events.push('read:height'); return 120; },
  });
  let animCount = 0;
  body.animate = () => {
    animCount += 1;
    events.push('write:animate');
    return { cancel() {}, onfinish: null, oncancel: null };
  };
  const origSetAttr = det.setAttribute.bind(det);
  det.setAttribute = (k, v) => { if (k === 'open') events.push('write:open'); return origSetAttr(k, v); };
  const origClassAdd = det.classList.add.bind(det.classList);
  det.classList.add = (...cs) => { if (cs.includes('is-closing')) events.push('write:closing'); return origClassAdd(...cs); };

  det.appendChild(sum);
  det.appendChild(body);
  main.appendChild(det);
  dock.appendChild(main);
  doc.body.appendChild(dock);

  const motion = sandbox.__agPrismDockSpecimen.bindDockMotion({ dock, main, doc, win: sandbox });
  try {
    // Open click: must set open WITHOUT synchronous layout read inside click handler
    dock.dispatchEvent({ type: 'click', target: sum, preventDefault() {} });
    assert.equal(det.open, true);
    assert.equal(events.filter((e) => e.startsWith('read:')).length, 0, 'P4: opening drawer must NOT force sync layout read during click');
    assert.equal(rafQueue.length, 1, 'P4: opening drawer must schedule rAF for read + animate');

    // Run rAF -> reads layout & animates cleanly
    rafQueue[0].cb();
    assert.equal(animCount, 1);

    // Close click: must read layout BEFORE writing is-closing / overflow
    events.length = 0;
    dock.dispatchEvent({ type: 'click', target: sum, preventDefault() {} });
    const firstWriteIdx = events.indexOf('write:closing');
    const lastReadIdx = Math.max(events.lastIndexOf('read:style'), events.lastIndexOf('read:height'));
    assert.ok(lastReadIdx >= 0 && firstWriteIdx > lastReadIdx, `P4: closing drawer must read before write (order: ${events.join(',')})`);

    // Dispose cancels any pending drawer rAF
    det.open = false;
    dock.dispatchEvent({ type: 'click', target: sum, preventDefault() {} });
    assert.equal(rafQueue.length, 2);
  } finally {
    motion.dispose();
  }
  assert.ok(cancelledRafs.includes(2), 'P4: dispose() must cancel pending drawer rAF');

  // 2) B3: dock-tokens.css neutral --prism-top-sheen defaults + explicit accents preserved; dock-shell.js 0 #669DF6
  const tokensCss = fs.readFileSync(path.join(DOCK_DIR, 'dock-tokens.css'), 'utf8');
  const shellJs = fs.readFileSync(path.join(DOCK_DIR, 'dock-shell.js'), 'utf8');
  const hostBlock = tokensCss.match(/:host\s*\{([^}]*)\}/)?.[1] || '';
  const lightBlock = tokensCss.match(/:host\(\[data-theme="light"\]\)\s*\{([^}]*)\}/)?.[1] || '';
  const hostSheen = hostBlock.match(/--prism-top-sheen:\s*([^;]+);/)?.[1] || '';
  const lightSheen = lightBlock.match(/--prism-top-sheen:\s*([^;]+);/)?.[1] || '';
  assert.ok(hostSheen.includes('var(--ag-prism-accent,'), 'B3: dark :host --prism-top-sheen must use neutral/host --ag-prism-accent fallback');
  assert.ok(lightSheen.includes('var(--ag-prism-accent,'), 'B3: light :host --prism-top-sheen must use neutral/host --ag-prism-accent fallback');
  assert.equal(/#60a5fa|#a78bfa|#38bdf8/i.test(hostSheen + lightSheen), false, 'B3: default --prism-top-sheen must drop un-themed blue-purple gradient');
  for (const acc of ['cobalt', 'iris', 'amber', 'mono']) {
    assert.ok(tokensCss.includes(`[data-accent="${acc}"]`), `B3: explicit [data-accent="${acc}"] override must remain intact`);
  }
  assert.equal(shellJs.includes('#669DF6'), false, 'B3: dock-shell.js must remove hardcoded #669DF6 focus fallback');
  assert.ok(shellJs.includes('var(--accent,var(--ag-prism-accent,currentColor))'), 'B3: dock-shell.js must use neutral/host focus token');
});

test('Issue #429: Dock System tab enables hostLocalization control for zh-TW (explicit and auto+zh-HK/zh-Hant)', () => {
  for (const caseSpec of [
    { cfgLang: 'zh-TW', navLang: 'en-US', withBridges: true },
    { cfgLang: 'auto', navLang: 'zh-HK', withBridges: true },
    { cfgLang: 'zh-TW', navLang: 'en-US', withBridges: false },
    { cfgLang: 'auto', navLang: 'zh-Hant-TW', withBridges: false },
  ]) {
    const { doc } = createSettingsMiniDom();
    const sandbox = {
      document: doc,
      console,
      setTimeout,
      clearTimeout,
      navigator: { language: caseSpec.navLang, languages: [caseSpec.navLang] },
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    const ctxVm = vm.createContext(sandbox);
    for (const f of ['dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-i18n-v3-cjk.js', 'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js']) {
      vm.runInContext(fs.readFileSync(path.join(DOCK_DIR, f), 'utf8'), ctxVm);
    }
    const host = doc.createElement('div');
    const st = { lang: 'zh-TW', activeSubtab: 'general', config: { language: caseSpec.cfgLang, hostLocalization: 'auto' } };
    const b = sandbox.__agPrismDockBridges;
    sandbox.__agPrismDockModules.system.render(host, {
      doc,
      win: sandbox,
      lang: 'zh-TW',
      uiKit: sandbox.__agPrismDockUiKit,
      bridges: caseSpec.withBridges ? b : { ...b, normalizeLang: undefined },
      store: sandbox.__agPrismDockStore,
      el: b.createEl(doc),
      t: b.createTranslator(st, { doc, win: sandbox }),
      state: st,
      toast: () => {},
      showHumanError: () => {},
      patchConfig: async (p) => { Object.assign(st.config, p); return { ok: true }; },
      callDock: async () => ({ ok: true, snapshots: [] }),
      callRepo: async () => ({ ok: true }),
    });
    const hlSeg = host.querySelector('[data-dock-setting="hostLocalization"]');
    assert.ok(hlSeg, 'hostLocalization segment must render');
    assert.notEqual(hlSeg.getAttribute('aria-disabled'), 'true', `hostLocalization must be enabled for ${JSON.stringify(caseSpec)}`);
  }
});

test('Wave 4 Seat 1 Dock: supportsWallpaper defaults false, ceramic unsupported scrim + 11-locale keys, and bidirectional motionLevel sync', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v3-cjk.js', 'dock-i18n-v3-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-wallpaper-optics.js',
    'dock-wp-gallery.js', 'dock-tab-wallpaper.js', 'dock-tab-appearance.js', 'dock-tab-themes.js',
  ]);
  const i18nPacks = sandbox.__agPrismDockI18n.packs;
  for (const lc of ['zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']) {
    for (const k of ['wpUnsupportedTitle', 'wpUnsupportedDesc', 'wpUnsupportedCta']) {
      assert.ok(String(i18nPacks?.[lc]?.[k] || '').trim().length > 0, `${lc} missing ${k}`);
    }
  }
  const latinSrc = fs.readFileSync(path.join(DOCK_DIR, 'dock-i18n-v3-latin.js'), 'utf8');
  assert.doesNotMatch(latinSrc, /[\u4e00-\u9fff]/, 'dock-i18n-v3-latin.js must stay 0 CJK');

  let switchedTo = '';
  const bridges = sandbox.__agPrismDockBridges;
  const st = {
    activeTab: 'wallpaper',
    activeSubtab: 'gallery',
    open: true,
    lang: 'zh-CN',
    config: { language: 'zh-CN', themeId: 'borealis', motionLevel: 'ultra' },
    resolvedTheme: 'dark',
    wallpaper: { config: { enabled: false, slots: { dark: {}, light: {} }, library: { recent: [], favorites: [] } } },
  };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'zh-CN',
    uiKit: sandbox.__agPrismDockUiKit,
    bridges,
    store: sandbox.__agPrismDockStore,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(st, { doc, win: sandbox }),
    state: st,
    callWallpaper: async () => ({ ok: true }),
    patchConfig: async (p) => { Object.assign(st.config, p); return { ok: true }; },
    switchTab: (tab) => { switchedTo = tab; return true; },
    refresh: () => {},
    toast: () => {},
  };

  const wpBox = doc.createElement('div');
  sandbox.__agPrismDockModules.wallpaper.render(wpBox, ctx);
  const scrim = wpBox.querySelector('[data-testid="prism-wp-unsupported-scrim"]');
  assert.ok(scrim, 'Borealis must render dimmed ceramic unsupported scrim on wallpaper tab');
  const underlay = wpBox.querySelector('.wp-unsupported-underlay');
  assert.ok(underlay && underlay.getAttribute('aria-hidden') === 'true', 'Underlay must be dimmed & aria-hidden');
  wpBox.querySelector('[data-testid="prism-wp-unsupported-go-themes"]')?.click();
  assert.equal(switchedTo, 'themes', 'CTA button must switch directly to themes tab');

  // External theme without explicit supportsWallpaper defaults false; with supportsWallpaper:true opens cleanly
  st.config.themeId = 'custom-ink';
  st.themeManifest = { id: 'custom-ink', name: 'Custom Ink', capabilities: { palette: false } };
  sandbox.__agPrismDockModules.wallpaper.render(wpBox, ctx);
  assert.ok(wpBox.querySelector('[data-testid="prism-wp-unsupported-scrim"]'), 'External theme defaults supportsWallpaper=false');

  st.themeManifest = { id: 'custom-ink', name: 'Custom Ink', capabilities: { supportsWallpaper: true } };
  sandbox.__agPrismDockModules.wallpaper.render(wpBox, ctx);
  assert.equal(wpBox.querySelector('[data-testid="prism-wp-unsupported-scrim"]'), null, 'Explicit supportsWallpaper:true hides scrim');

  st.config.themeId = 'classic';
  sandbox.__agPrismDockModules.wallpaper.render(wpBox, ctx);
  assert.equal(wpBox.querySelector('[data-testid="prism-wp-unsupported-scrim"]'), null, 'Classic allows wallpaper tab');

  // Appearance motionLevel 4-tier bidirectional sync
  const evListeners = new Map();
  const appEvWin = {
    document: doc,
    CustomEvent: class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    addEventListener(type, fn) { if (!evListeners.has(type)) evListeners.set(type, new Set()); evListeners.get(type).add(fn); },
    removeEventListener(type, fn) { evListeners.get(type)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of evListeners.get(ev.type) || []) fn(ev); return true; },
  };
  let appRefreshes = 0;
  const appState = { activeTab: 'appearance', lang: 'zh-CN', config: { language: 'zh-CN', themeId: 'borealis', motionLevel: 'ultra' } };
  const appCtx = {
    ...ctx,
    win: appEvWin,
    state: appState,
    patchConfig: async (p) => { Object.assign(appState.config, p); return { ok: true }; },
    refresh: () => { appRefreshes += 1; },
  };
  const appHost = doc.createElement('div');
  sandbox.__agPrismDockModules.appearance.render(appHost, appCtx);
  appHost.querySelector('[data-testid="prism-dock-motionLevel-subtle"]')?.click();
  assert.equal(doc.documentElement.getAttribute('data-ag-borealis-motion'), 'subtle');
  appEvWin.dispatchEvent(new appEvWin.CustomEvent('ag-br:motion-change', { detail: { motionLevel: 'standard' } }));
  assert.equal(appState.config.motionLevel, 'standard');
  assert.equal(appRefreshes, 1);
});

test('dock-shell ignores outside clicks during and spanning ag-th-sw theme ViewTransition', () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-host-trigger.js', 'dock-shell.js',
  ]);
  const docLs = { pointerdown: new Set(), click: new Set() };
  doc.addEventListener = (t, fn) => { docLs[t]?.add(fn); };
  doc.removeEventListener = (t, fn) => { docLs[t]?.delete(fn); };
  const fireDoc = (t) => { for (const fn of docLs[t]) fn({ type: t, target: doc.documentElement, composedPath: () => [doc.documentElement, doc] }); };
  const shell = sandbox.__agPrismDock;
  try {
    shell.open({ tab: 'appearance' });
    assert.equal(shell.getState().open, true);
    // Click fully inside ag-th-sw transition
    doc.documentElement.classList.add('ag-th-sw');
    fireDoc('click');
    assert.equal(shell.getState().open, true, 'overlay dock must stay open during ag-th-sw theme transition');
    // pointerdown during ag-th-sw followed by click after ag-th-sw ends (cross-boundary rapid toggle)
    fireDoc('pointerdown');
    doc.documentElement.classList.remove('ag-th-sw');
    fireDoc('click');
    assert.equal(shell.getState().open, true, 'overlay dock must stay open when pointerdown started during ag-th-sw');
    // Normal outside pointerdown + click once ag-th-sw has ended
    fireDoc('pointerdown');
    fireDoc('click');
    assert.equal(shell.getState().open, false, 'overlay dock must still close on outside click once ag-th-sw ends');
  } finally {
    shell.destroy();
  }
});

test('Borealis supportsMascot:false renders ceramic scrim on Mascot tab (0 RPC/write/listener), 11-locale keys, and T2-E module badges', async () => {
  const bondListeners = [];
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-i18n-v2-vi.js', 'dock-i18n-v2-pt-br.js', 'dock-i18n-v3-cjk.js', 'dock-i18n-v3-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-mascot.js', 'dock-tab-system-modules.js',
  ], {
    addEventListener(type, fn) { if (type === 'ag-prism:mascot-bond-updated') bondListeners.push(fn); },
    removeEventListener(type, fn) {
      if (type !== 'ag-prism:mascot-bond-updated') return;
      const i = bondListeners.indexOf(fn);
      if (i >= 0) bondListeners.splice(i, 1);
    },
  });

  // 1) All 11 locales contain masUnsupportedTitle / masUnsupportedDesc / modThemeUnsupported & 0 CJK in latin
  const packs = sandbox.__agPrismDockI18n.packs;
  for (const loc of ['zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'de', 'fr', 'es', 'tr', 'vi', 'pt-BR']) {
    for (const key of ['masUnsupportedTitle', 'masUnsupportedDesc', 'modThemeUnsupported']) {
      assert.ok(typeof packs[loc]?.[key] === 'string' && packs[loc][key].trim().length > 0, `${loc}.${key} must be non-empty`);
    }
  }
  const latinSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-i18n-v3-latin.js'), 'utf8');
  assert.equal(/[\u3400-\u9FFF\uF900-\uFAFF]/.test(latinSrc), false, 'dock-i18n-v3-latin.js must have 0 CJK chars');

  const bridges = sandbox.__agPrismDockBridges;
  const dockCalls = [];
  const patches = [];
  let switchedTo = '';
  const st = { lang: 'zh-CN', activeTab: 'mascot', activeSubtab: 'modules', config: { language: 'zh-CN', themeId: 'borealis', mascot: 'crab', showDownloadableContent: true } };
  const ctx = {
    doc,
    win: sandbox,
    lang: 'zh-CN',
    uiKit: sandbox.__agPrismDockUiKit,
    bridges,
    store: sandbox.__agPrismDockStore,
    el: bridges.createEl(doc),
    t: bridges.createTranslator(st, { doc, win: sandbox }),
    state: st,
    callDock: async (action, payload) => {
      dockCalls.push({ action, payload });
      if (action === 'modules-catalog') {
        return {
          ok: true,
          modules: ['wallpaper', 'mascot', 'ai', 'codexSuite'].map((id) => ({
            id, enabled: true, beta: false, group: id === 'codexSuite' ? 'embedded' : 'standalone', impactLevel: 'light', tags: [], attachedDlcs: [],
          })),
        };
      }
      if (action === 'dlc-state') return { ok: true, installed: [], packs: [] };
      return { ok: true };
    },
    patchConfig: async (p) => { patches.push(p); Object.assign(st.config, p); return { ok: true }; },
    switchTab: (tab) => { switchedTo = tab; return true; },
    refresh: () => {},
    toast: () => {},
  };

  // 2) Mascot tab under Borealis: ceramic scrim + dimmed inert underlay + 0 bond listener + 0 RPC/config write
  const masBox = doc.createElement('div');
  sandbox.__agPrismDockModules.mascot.render(masBox, ctx);
  assert.ok(masBox.querySelector('[data-testid="prism-mascot-unsupported-scrim"]'), 'Borealis must render mascot ceramic unsupported scrim');
  const underlay = masBox.querySelector('.mascot-unsupported-underlay');
  assert.ok(underlay && underlay.getAttribute('aria-hidden') === 'true' && underlay.hasAttribute('inert'), 'Mascot underlay must be dimmed & inert');
  assert.equal(bondListeners.length, 0, 'Borealis mascot tab must not register ag-prism:mascot-bond-updated listener');
  masBox.querySelector('[data-mascot-preset="quad"]')?.click();
  masBox.querySelector('[data-testid="prism-mascot-tavern-open"]')?.click();
  masBox.querySelector('[data-testid="prism-mascot-codex-open"]')?.click();
  masBox.querySelector('[data-prism-action="disable-mascot"]')?.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(patches.length, 0, 'Blocked mascot tab must perform 0 config writes');
  assert.equal(dockCalls.filter((c) => c.action === 'mascot-stage-open').length, 0, 'Blocked mascot tab must trigger 0 mascot-stage-open RPC');
  assert.equal(st.config.mascot, 'crab', 'User mascot preference must stay preserved untouched');
  masBox.querySelector('[data-testid="prism-mascot-unsupported-go-themes"]')?.click();
  assert.equal(switchedTo, 'themes', 'CTA button must switch directly to themes tab');

  // External theme defaults supportsMascot=false; explicit supportsMascot:true & classic render normally
  st.config.themeId = 'custom-ink';
  st.themeManifest = { id: 'custom-ink', name: 'Custom Ink', capabilities: { palette: false } };
  sandbox.__agPrismDockModules.mascot.render(masBox, ctx);
  assert.ok(masBox.querySelector('[data-testid="prism-mascot-unsupported-scrim"]'), 'External theme defaults supportsMascot=false');
  assert.equal(bondListeners.length, 0);

  st.themeManifest = { id: 'custom-ink', name: 'Custom Ink', capabilities: { supportsMascot: true } };
  sandbox.__agPrismDockModules.mascot.render(masBox, ctx);
  assert.equal(masBox.querySelector('[data-testid="prism-mascot-unsupported-scrim"]'), null, 'Explicit supportsMascot:true hides scrim');
  assert.equal(bondListeners.length, 1);

  st.config.themeId = 'classic';
  sandbox.__agPrismDockModules.mascot.render(masBox, ctx);
  assert.equal(masBox.querySelector('[data-testid="prism-mascot-unsupported-scrim"]'), null, 'Classic allows mascot tab');

  // 3) T2-E System Modules: Borealis attaches theme-unsupported badges on wallpaper & mascot while switches stay interactive
  st.config.themeId = 'borealis';
  const modBox = doc.createElement('div');
  sandbox.__agPrismDockSystemModules.renderModules(modBox, ctx);
  await new Promise((r) => setImmediate(r));
  const wpBadge = modBox.querySelector('[data-testid="prism-mod-theme-unsupported-wallpaper"]');
  const masBadge = modBox.querySelector('[data-testid="prism-mod-theme-unsupported-mascot"]');
  assert.ok(wpBadge && wpBadge.classList.contains('is-warn'), 'Borealis T2-E must tag wallpaper card as theme-unsupported');
  assert.ok(masBadge && masBadge.classList.contains('is-warn'), 'Borealis T2-E must tag mascot card as theme-unsupported');
  assert.equal(modBox.querySelector('[data-testid="prism-mod-theme-unsupported-ai"]'), null, 'AI tab must not carry theme-unsupported tag');
  const masSwitch = modBox.querySelector('.dock-mod-card[data-module-id="mascot"]')?.querySelector('[role="switch"]');
  assert.ok(masSwitch && !masSwitch.disabled, 'Mascot module switch must remain interactive without mutating user preference');
  assert.equal(st.config.mascot, 'crab');

  st.config.themeId = 'classic';
  sandbox.__agPrismDockSystemModules.renderModules(modBox, ctx);
  await new Promise((r) => setImmediate(r));
  assert.equal(modBox.querySelector('[data-testid="prism-mod-theme-unsupported-wallpaper"]'), null, 'Classic hides wallpaper theme-unsupported tag');
  assert.equal(modBox.querySelector('[data-testid="prism-mod-theme-unsupported-mascot"]'), null, 'Classic hides mascot theme-unsupported tag');
});

test('Dock Gallery Brief: two-tier .dock-dlc-node + v1.1.0, breathing cover cards, push/slide detail preview & auto-activate, and search deep-link', async () => {
  const { doc, sandbox } = loadDockScripts([
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
    'dock-i18n-v2-vi.js', 'dock-i18n-v2-pt-br.js', 'dock-i18n-v3-cjk.js', 'dock-i18n-v3-latin.js',
    'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-specimen.js',
    'dock-theme-covers.js', 'dock-theme-gallery.js', 'dock-tab-appearance.js', 'dock-tab-themes.js',
    'dock-tab-system-modules.js', 'dock-host-trigger.js', 'dock-shell.js',
  ]);
  const covers = sandbox.__agPrismThemeCovers;
  // 1) All 11 locales in dock-theme-covers.js have clean taglines and non-CJK locales have 0 Hanzi
  for (const loc of ['zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']) {
    const pack = covers.DICT[loc];
    assert.ok(pack?.classicTag && pack?.borealisTag && pack?.backAll && pack?.enableThisBtn, `${loc} gallery dictionary incomplete`);
    if (!['zh-CN', 'zh-TW', 'ja'].includes(loc)) {
      for (const v of Object.values(pack)) assert.equal(/[\u3400-\u9FFF\uF900-\uFAFF]/.test(v), false, `${loc} must have 0 Hanzi (got ${v})`);
    }
  }

  // 2) Two-tier .dock-dlc-node layout, proper pill classes (no raw .dock-btn collision), and v1.1.0 status header
  const bridges = sandbox.__agPrismDockBridges;
  const sysHost = doc.createElement('div');
  const sysSt = { lang: 'zh-CN', activeSubtab: 'modules', config: { language: 'zh-CN', themeId: 'borealis', showDownloadableContent: true } };
  const sysCtx = {
    doc, win: sandbox, lang: 'zh-CN', state: sysSt,
    uiKit: sandbox.__agPrismDockUiKit, specimen: sandbox.__agPrismDockSpecimen, bridges, store: sandbox.__agPrismDockStore,
    el: bridges.createEl(doc), t: bridges.createTranslator(sysSt, { doc, win: sandbox }),
    toast: () => {}, showHumanError: () => {}, patchConfig: async () => ({ ok: true }),
    callDock: async (act) => {
      if (act === 'modules-catalog') {
        return {
          ok: true,
          modules: [{
            id: 'wallpaper', enabled: true, group: 'standalone', impactLevel: 'high-gpu', tags: ['gpu'],
            attachedDlcs: [{ id: 'wallpaper-scene-engine', name: 'Wallpaper Scene Engine', version: '1.0.0', installed: true, enabled: true, sizeBytes: 88_800_000 }],
          }],
        };
      }
      if (act === 'dlc-state') return { ok: true, installed: [], packs: [] };
      return { ok: true };
    },
  };
  sandbox.__agPrismDockSystemModules.renderModules(sysHost, sysCtx);
  await new Promise((r) => setImmediate(r));
  const dlcNode = sysHost.querySelector('.dock-dlc-node');
  assert.ok(dlcNode?.querySelector('.dock-dlc-top') && dlcNode?.querySelector('.dock-dlc-title'), 'DLC node must use two-tier .dock-dlc-top/.dock-dlc-title layout');
  const dlcActs = dlcNode?.querySelector('.dock-dlc-actions');
  assert.ok(dlcActs, 'DLC buttons must sit in dedicated bottom .dock-dlc-actions row');
  const unBtn = dlcActs.querySelector('[data-dock-action="dlc-uninstall"]');
  assert.ok(unBtn && unBtn.className.includes('btn-danger-quiet') && !unBtn.className.includes('dock-btn '), 'Uninstall button must use clean btn-danger-quiet without colliding .dock-btn');
  const statusBar = sysHost.querySelector('[data-testid="prism-sys-status-bar"]');
  assert.ok(statusBar && statusBar.textContent.includes('v1.1.0') && !statusBar.textContent.includes('v1.10'), 'System status header must display v1.1.0 instead of hardcoded v1.10');

  // 3) Cover gallery list + Classic unactive preview + auto-activate on preset edit + Borealis on-demand slot RPC
  const patches = [];
  const rpcCalls = [];
  const thSt = {
    lang: 'zh-CN', activeTab: 'themes', activeSubtab: '', theme: 'dark', resolvedTheme: 'dark',
    config: { language: 'zh-CN', themeId: 'borealis', borealisHomePreset: 'deep_night', palette: 'obsidian', accentTone: 'follow', cornerStyle: 'balanced', logoInk: 'accent', darkAuraStyle: 'prism', darkAura: 'subtle', lightPreset: 'crystal' },
    dlcState: {
      showDownloadableContent: true,
      packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '1.1.0', installed: true, source: 'dev-local', preview: ['#D46B43', '#23344D'] }],
    },
  };
  const uiState = {};
  const thHost = doc.createElement('div');
  const renderThemes = () => {
    const ctx = {
      doc, win: sandbox, lang: 'zh-CN', state: thSt, config: thSt.config,
      uiKit: sandbox.__agPrismDockUiKit, specimen: sandbox.__agPrismDockSpecimen, bridges, store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc), t: bridges.createTranslator(thSt, { doc, win: sandbox }),
      onSubtabChange: (sub) => { thSt.activeSubtab = sub; },
      patchConfig: async (p) => { Object.assign(thSt.config, p); patches.push({ ...p }); return { ok: true }; },
      callDock: async (act, payload) => {
        rpcCalls.push({ act, payload });
        if (act === 'theme-slot-open' && payload?.themeId === 'borealis') {
          sandbox.__agPrismThemeDockSlots = {
            borealis: {
              mount(slotEl, sCtx) {
                const sw = doc.createElement('button');
                sw.setAttribute('data-testid', 'mock-br-swatch');
                sw.addEventListener('click', () => void sCtx.setPreset('porcelain'));
                slotEl.appendChild(sw);
                return true;
              },
              unmount() {},
            },
          };
          return { ok: true, hasThemeSlot: true };
        }
        return { ok: true };
      },
      refresh: () => renderThemes(),
      toast: () => {},
    };
    sandbox.__agPrismThemeGallery.renderThemeGallery(ctx, thHost, { dlcState: thSt.dlcState, uiState, onRerender: renderThemes });
  };
  renderThemes();
  const globalSwitches = thHost.querySelectorAll('[data-testid="pd-theme-auto-update-switch"]');
  assert.equal(globalSwitches.length, 1);
  globalSwitches[0].click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(patches.at(-1), { themeAutoUpdate: false });
  const classicCov = thHost.querySelector('[data-testid="pd-theme-cover-classic"]');
  const borealisCov = thHost.querySelector('[data-testid="pd-theme-cover-borealis"]');
  assert.ok(classicCov && classicCov.querySelector('svg'), 'Gallery list must mount real <svg> inside Classic cover (never stringified by createEl)');
  assert.ok(borealisCov && borealisCov.querySelector('svg'), 'Gallery list must mount real <svg> inside Borealis cover (never stringified by createEl)');
  assert.equal(thHost.textContent.includes('[object'), false, 'Cover boxes must never render [object SVGSVGElement] text');
  assert.equal(thHost.textContent.includes('Material You ceramic theme pack'), false, 'Gallery card must not dump 3-line English technical description');
  const lightClassicSvg = sandbox.__agPrismThemeCovers.renderThemeCover(doc, { themeId: 'classic', isDark: false, lightPreset: 'crystal' });
  assert.ok(lightClassicSvg.querySelector('stop[stop-color="#f1f5fb"]'), 'Light-mode Classic cover must render bright crystal paper canvas');
  const borealisBackdrop = sandbox.__agPrismThemeCovers.renderThemeCover(doc, { themeId: 'borealis', isDark: true });
  assert.equal(borealisBackdrop.querySelector('circle'), null, 'Ambient cover backdrop must have zero fake blue-sphere circles');
  assert.equal(borealisBackdrop.querySelectorAll('rect').length, 1, 'Ambient cover backdrop must only contain the single gradient rect (zero fake sidebar/window doodles)');

  // Click unactive Classic cover -> slides into Classic detail WITHOUT changing active Borealis theme
  thHost.querySelector('[data-testid="pd-theme-card-classic"]').click();
  assert.equal(thSt.config.themeId, 'borealis', 'Opening unactive Classic detail must keep Borealis active');
  assert.ok(thHost.querySelector('[data-testid="pd-theme-detail-classic"]'), 'Classic detail page must mount');
  assert.equal(thHost.querySelector('[data-testid="pd-theme-auto-update-switch"]'), null);
  assert.ok(thHost.querySelector('[data-testid="pd-theme-detail-enable"]'), 'Unactive detail page must display Enable Theme button');
  assert.ok(thHost.querySelector('[data-testid="prism-dock-ctrl-palette"]'), 'Classic detail must host moved palette control');

  // Click Back -> returns cleanly to cover list with Borealis still active
  thHost.querySelector('[data-testid="pd-theme-detail-back"]').click();
  assert.equal(thSt.config.themeId, 'borealis');
  assert.ok(thHost.querySelector('[data-testid="pd-theme-card-classic"]'));

  // Enter Classic detail again and edit palette -> saves palette AND auto-activates Classic
  thHost.querySelector('[data-testid="pd-theme-card-classic"]').click();
  thHost.querySelector('[data-testid="prism-dock-palette-warm"]').click();
  await new Promise((r) => setImmediate(r));
  assert.equal(thSt.config.themeId, 'classic', 'Editing preset inside unactive Classic detail must auto-activate Classic');
  assert.equal(thSt.config.palette, 'warm');

  // Return to list, then click unactive Borealis cover while on Classic -> calls theme-slot-open without changing themeId
  thHost.querySelector('[data-testid="pd-theme-detail-back"]').click();
  thHost.querySelector('[data-testid="pd-theme-card-borealis"]').click();
  await new Promise((r) => setImmediate(r));
  assert.equal(thSt.config.themeId, 'classic', 'Opening unactive Borealis detail under Classic must keep Classic active');
  assert.equal(rpcCalls.some((c) => c.act === 'theme-slot-open' && c.payload?.themeId === 'borealis'), true, 'Unactive Borealis detail must load pure UI slot via theme-slot-open RPC');
  const mockSw = thHost.querySelector('[data-testid="mock-br-swatch"]');
  assert.ok(mockSw, 'Borealis Dock slot must mount on demand in detail view');
  mockSw.click();
  await new Promise((r) => setImmediate(r));
  assert.equal(thSt.config.themeId, 'borealis', 'Picking Borealis seasonal swatch in preview mode must auto-activate Borealis');
  assert.equal(thSt.config.borealisHomePreset, 'porcelain');

  // 4) Global search routing: searching palette & borealis maps to themes tab with subtab classic / borealis
  // Also lock System Modules / AI / Classic Detail alignment invariants in dock-swiss.css, dock-theme-covers.js & borealis-prism-compat.js
  const swissCss = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-swiss.css'), 'utf8');
  assert.ok(swissCss.includes('[data-dock-section="modules-suite"]'), 'dock-swiss.css must include modules-suite in transparent structural wrapper selector');
  assert.ok(sandbox.__agPrismThemeCovers.GAL_CSS.includes('.pd-classic-detail .dock-group{margin:0!important}'), 'Classic detail CSS must zero inner .dock-group margin to avoid double 16px inset');
  const dock = sandbox.__agPrismDock;
  try {
    const searchItems = sandbox.__agPrismDockModules.themes.getSearchItems({ doc, win: sandbox, state: thSt, bridges });
    assert.ok(searchItems.some((i) => i.key === 'palette' && i.tab === 'themes' && i.subtab === 'classic'));
    assert.ok(searchItems.some((i) => i.key === 'cornerStyle' && i.tab === 'themes' && i.subtab === 'classic'));
    assert.ok(searchItems.some((i) => i.key === 'borealisHomePreset' && i.tab === 'themes' && i.subtab === 'borealis'));
  } finally {
    dock.destroy();
  }
});

const borealisCompatPath = path.join(process.env.PRISM_BOREALIS_SRC_DIR || path.resolve(ROOT, '../../prism-borealis-console/prism-dlc'), 'borealis-prism-compat.js');
const hasBorealisCompat = fs.existsSync(borealisCompatPath);
if (process.env.PRISM_BOREALIS_SRC_DIR) assert.ok(hasBorealisCompat, 'Explicit Borealis compatibility source is missing');

test('Borealis Dock compatibility retains transparent wrappers and distinct nested DLC badges', {
  skip: hasBorealisCompat ? false : 'external Borealis sources not present',
}, () => {
  const compatSrc = fs.readFileSync(borealisCompatPath, 'utf8');
  assert.ok(compatSrc.includes('$Dmod-dlc-tree{$dmargin-left:0$!;padding-left:0$!}'), 'Borealis Dock compat must zero .dock-mod-dlc-tree left indent after removing border-left');
  assert.ok(!compatSrc.includes('$Dbridge-fallback,$Dtab-ai $Dsubblock,$8>$Pfold-body)'), 'Borealis :is() card rule must not include (0,3,0) $8>$Pfold-body selector that overrides transparent wrapper sections');
  assert.ok(compatSrc.includes('$Ddlc-node .micro-badge'), 'Borealis Dock compat must style nested .dock-dlc-node .micro-badge distinctly from ^wl well');
});
