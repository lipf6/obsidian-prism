// Theme Toggle Controller: inner .dark sync, Windows TitleBarOverlay IPC sync & titlebar icon CSS regression tests
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { createSettingsMiniDom, assertCssHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const { createThemeToggleController } = require(path.join(ROOT, 'src', 'runtime', 'theme-toggle.js'));
const titleBarOverlayMod = require(path.join(ROOT, 'src', 'runtime', 'titlebar-overlay.js'));

function makeControllerHarness({
  initialOverride = 'auto',
  initialClass = 'theme-dark',
  isD = () => false,
  computedVars = {},
  electronNative = null,
  titlebarRect = { height: 30 },
  canvasPixel = null,
} = {}) {
  const { doc } = createSettingsMiniDom();
  const inner = doc.createElement('div');
  inner.className = 'h-full w-full dark';
  let innerToggleCalls = 0;
  const origAdd = inner.classList.add.bind(inner.classList);
  const origRemove = inner.classList.remove.bind(inner.classList);
  const origContains = inner.classList.contains.bind(inner.classList);
  inner.classList = {
    add(...cs) { if (cs.includes('dark')) innerToggleCalls += 1; for (const c of cs) origAdd(c); },
    remove(...cs) { if (cs.includes('dark')) innerToggleCalls += 1; for (const c of cs) origRemove(c); },
    contains(c) { return origContains(c); },
    toggle(c, force) {
      if (c === 'dark') innerToggleCalls += 1;
      const on = force === undefined ? !origContains(c) : Boolean(force);
      if (on) origAdd(c);
      else origRemove(c);
      return on;
    },
  };
  doc.body.className = initialClass;
  if (initialClass.includes('dark')) doc.body.appendChild(inner);

  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (typeof el.append !== 'function') el.append = (...ns) => { for (const n of ns) if (n) el.appendChild(n); };
    if (String(tag).toLowerCase() === 'canvas' && canvasPixel) {
      el.getContext = () => ({
        fillStyle: '',
        clearRect() {},
        fillRect() {},
        getImageData() {
          return { data: canvasPixel(this.fillStyle) };
        },
      });
    }
    return el;
  };
  doc.createElementNS = (_ns, tag) => doc.createElement(tag);

  let curVars = { ...computedVars };
  const cfg = { themeOverride: initialOverride, language: 'zh-CN', performanceMode: 'balanced' };
  const W = {
    innerWidth: 1280,
    innerHeight: 800,
    electronNative,
    navigator: titlebarRect ? { windowControlsOverlay: { getTitlebarAreaRect: () => titlebarRect } } : {},
    getComputedStyle: () => ({
      getPropertyValue: (k) => curVars[k] || '',
    }),
    dispatchEvent() {},
  };

  const ctl = createThemeToggleController({
    W,
    D: doc,
    gC: () => cfg,
    sO: (v) => { cfg.themeOverride = v; },
    gL: () => cfg.language,
    isD,
    mR: () => true,
    aR: () => {},
    eO: () => {},
    oT: () => {},
    gM: (fn) => fn(),
    sA: (el, k, v) => {
      if (el.getAttribute(k) !== String(v)) el.setAttribute(k, String(v));
    },
  });

  return {
    doc,
    W,
    cfg,
    ctl,
    inner,
    getInnerToggleCalls: () => innerToggleCalls,
    setComputedVars: (next) => { curVars = { ...next }; },
  };
}

test('1. dom() synchronizes inner div.h-full.w-full.dark across light/dark/auto without redundant mutations and restores on dispose', () => {
  const { doc, ctl, inner, getInnerToggleCalls } = makeControllerHarness();

  // Auto before any override is a no-op
  ctl.dom('auto', doc.documentElement);
  assert.equal(inner.classList.contains('dark'), true);
  assert.equal(getInnerToggleCalls(), 0);

  // Switch to light: removes .dark once
  ctl.dom('light', doc.documentElement);
  assert.equal(inner.classList.contains('dark'), false, 'light mode must remove .dark from inner host root');
  assert.equal(getInnerToggleCalls(), 1);

  // Repeated light call must NOT mutate classList again
  ctl.dom('light', doc.documentElement);
  assert.equal(getInnerToggleCalls(), 1, 'repeated light dom() must skip redundant mutation');

  // Switch to dark: restores .dark once
  ctl.dom('dark', doc.documentElement);
  assert.equal(inner.classList.contains('dark'), true, 'dark mode must re-add .dark to inner host root');
  assert.equal(getInnerToggleCalls(), 2);

  // Repeated dark call must NOT mutate classList again
  ctl.dom('dark', doc.documentElement);
  assert.equal(getInnerToggleCalls(), 2, 'repeated dark dom() must skip redundant mutation');

  // Switch back to light, then auto: restores initial .dark=true
  ctl.dom('light', doc.documentElement);
  assert.equal(inner.classList.contains('dark'), false);
  ctl.dom('auto', doc.documentElement);
  assert.equal(inner.classList.contains('dark'), true, 'auto mode must restore initial inner .dark state');

  // Switch to light then dispose(): stop(true) must restore initial .dark state cleanly
  ctl.dom('light', doc.documentElement);
  assert.equal(inner.classList.contains('dark'), false);
  ctl.dispose();
  assert.equal(inner.classList.contains('dark'), true, 'dispose() must restore inner .dark state');
});

test('2. titlebar-overlay SSOT normalizes hex/rgb/fallback colors, respects customWindowControls & teardown', () => {
  const overlayCalls = [];
  const { doc, W, setComputedVars } = makeControllerHarness({
    initialClass: 'theme-light',
    computedVars: { '--sidebar': '#e8eef6', '--secondary-foreground': 'rgb(51, 65, 85)' },
    electronNative: {
      customWindowControls: false,
      setTitleBarOverlay(opts) { overlayCalls.push(opts); },
    },
  });

  // 1) Light theme with hex + rgb in host mode (CSSOM readable)
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: false, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#e8eef6', symbolColor: '#334155' });

  // 2) rgba solid + transparent alpha fallback
  setComputedVars({ '--sidebar': 'rgba(16, 16, 15, 1)', '--secondary-foreground': 'rgba(0, 0, 0, 0)' });
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: true, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#10100f', symbolColor: '#fafafa' });

  // 3) Empty / transparent values use exact light & dark fallbacks
  setComputedVars({ '--sidebar': 'transparent', '--secondary-foreground': '' });
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: false, palette: 'obsidian', lightPreset: 'crystal' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#e8eef6', symbolColor: '#334155' });
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: true, palette: 'obsidian' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#09090b', symbolColor: '#c4c4ce' });

  // 4) customWindowControls === true must skip setTitleBarOverlay completely
  const skippedCalls = [];
  const customHarness = makeControllerHarness({
    computedVars: { '--sidebar': '#09090B', '--secondary-foreground': '#C4C4CE' },
    electronNative: {
      customWindowControls: true,
      setTitleBarOverlay(opts) { skippedCalls.push(opts); },
    },
  });
  titleBarOverlayMod.syncTitleBarOverlay({ win: customHarness.W, doc: customHarness.doc, isDark: true, palette: 'obsidian' });
  assert.equal(skippedCalls.length, 0, 'customWindowControls === true must skip setTitleBarOverlay');

  // 5) dispose() restores host native overlay colors
  setComputedVars({ '--sidebar': '#E8EEF6', '--secondary-foreground': '#18181B' });
  titleBarOverlayMod.dispose(doc, W);
  assert.deepEqual(overlayCalls.at(-1), { color: '#e8eef6', symbolColor: '#18181b' });
});

test('3. style.css removes blue dot pseudo-element and aligns #ag-prism-theme-toggle, while dock-shell hosts ag-prism-dock-trigger CSS', () => {
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-shell.js'), 'utf8');
  const uiRuntimeSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');

  assertCssHygiene(styleCss, 'style.css');
  assert.equal(styleCss.includes('[data-override]:not([data-override="auto"])::after'), false, 'style.css must remove the misleading blue dot pseudo-element');
  assert.equal(styleCss.includes('ag-prism-dock-trigger'), false, 'style.css must offload dock-trigger rules to Ch20 dock-shell.js');
  assert.match(styleCss, /\[data-testid="pane-titlebar-toolbar"\]\{[^}]*gap:4px!important\}/, 'style.css must enforce 4px gap on pane-titlebar-toolbar');
  assert.match(
    styleCss,
    /#ag-prism-theme-toggle\{[^\n]*width:28px;height:28px;[^\n]*border-radius:6px!important;[^\n]*color:var\(--secondary-foreground,var\(--muted-foreground\)\)/,
    'style.css must style #ag-prism-theme-toggle with 28x28, 6px radius and secondary-foreground color'
  );
  assert.match(
    styleCss,
    /#ag-prism-theme-toggle\{[^\n]*& svg\{[^}]*width:18px;height:18px;[^}]*stroke-width:1\.8/,
    'style.css must style #ag-prism-theme-toggle svg with 18x18 and 1.8 stroke-width'
  );
  assert.match(
    shellSrc,
    /ag-prism-dock-trigger-css[\s\S]*\.ag-prism-dock-trigger\[data-testid="ag-prism-dock-trigger"\][\s\S]*width:28px;height:28px;[\s\S]*border-radius:6px!important;[\s\S]*width:18px;height:18px;[\s\S]*stroke-width:1\.8/,
    'dock-shell.js must inject unified 28x28, 6px radius, 18x18 SVG styles for ag-prism-dock-trigger'
  );
  assert.ok(uiRuntimeSrc.includes('syncTitleBarOv(false)'), 'ui-runtime.js must invoke syncTitleBarOv(false) via unified titlebar-overlay SSOT');
  assert.ok(uiRuntimeSrc.includes("'ag-prism-wp-vars-updated'"), 'ui-runtime.js must bind ag-prism-wp-vars-updated listener');
  const cdp = require(path.join(ROOT, 'cdp.js'));
  const { CHANNEL_STATIC_SPECS } = require(path.join(ROOT, 'src', 'channels', 'registry.cjs'));
  const dockSpec = CHANNEL_STATIC_SPECS.find((s) => s.id === 'prismDock');
  assert.equal(cdp.RUNTIME_PARTS.includes('src/runtime/theme-toggle.js'), false, 'Ch1 RUNTIME_PARTS must offload theme-toggle.js to Ch20');
  assert.ok(dockSpec?.files?.includes('src/runtime/theme-toggle.js'), 'Ch20 prismDock must own src/runtime/theme-toggle.js');
});

test('4. Wave F: 24x24 optically aligned SVG paths & wallpaper-aware TitleBarOverlay with hole/off/destroy fallback', () => {
  const overlayCalls = [];
  let destroyed = false;
  const { doc, W, ctl, setComputedVars } = makeControllerHarness({
    initialClass: 'theme-dark',
    isD: () => destroyed,
    computedVars: {
      '--sidebar': '#0B0D14',
      '--secondary-foreground': '#C4C8D4',
      '--ag-wp-titlebar-overlay-bg': '#1F2A38',
      '--ag-wp-titlebar-overlay-fg': '#F8FAFC',
    },
    electronNative: {
      customWindowControls: false,
      setTitleBarOverlay(opts) { overlayCalls.push(opts); },
    },
  });

  // 1) Mount SVG uses 24x24 viewBox and optically centered moon/sun paths
  const toolbar = doc.createElement('div');
  toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  doc.body.appendChild(toolbar);
  ctl.mount();
  const btn = toolbar.querySelector('#ag-prism-theme-toggle');
  assert.ok(btn, '#ag-prism-theme-toggle must mount into pane-titlebar-toolbar');
  const svg = btn.querySelector('svg');
  assert.equal(svg?.getAttribute('viewBox'), '0 0 24 24', 'theme toggle SVG must use 0 0 24 24 viewBox');
  const moon = svg?.children?.find((n) => n.getAttribute('class') === 'ag-th-moon');
  const sun = svg?.children?.find((n) => n.getAttribute('class') === 'ag-th-sun');
  assert.ok(moon && sun, 'theme toggle SVG must render both moon and sun paths');
  assert.ok(moon.getAttribute('d')?.includes('20.2 12') && moon.getAttribute('d')?.includes('4.2'), 'moon path must be calibrated to 24x24 optical center');
  assert.ok(sun.getAttribute('d')?.includes('M16 12a4 4') && sun.getAttribute('d')?.includes('V20'), 'sun path must be calibrated to 24x24 optical center');

  // 2) Wallpaper on (no hole) prefers --ag-wp-titlebar-overlay-bg/fg via unified titlebar-overlay
  const h = doc.documentElement;
  h.setAttribute('data-ag-prism-wallpaper', 'on');
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: true, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#1f2a38', symbolColor: '#f8fafc' });

  // 3) Missing --ag-wp-titlebar-overlay-fg falls back to polarity-matched symbol color while wallpaper stage is active
  setComputedVars({
    '--sidebar': '#0B0D14',
    '--secondary-foreground': '#C4C8D4',
    '--ag-wp-titlebar-overlay-bg': '#223344',
    '--ag-wp-titlebar-overlay-fg': '',
  });
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: false, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#223344', symbolColor: '#18181b' });
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: true, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#223344', symbolColor: '#fafafa' });

  // 4) Hole state immediately reverts to native --sidebar / --secondary-foreground
  h.setAttribute('data-ag-prism-wallpaper-hole', '1');
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: true, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#0b0d14', symbolColor: '#c4c8d4' });

  // 5) Clearing hole restores wallpaper overlay, turning wallpaper off reverts cleanly
  h.removeAttribute('data-ag-prism-wallpaper-hole');
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: true, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#223344', symbolColor: '#fafafa' });
  h.removeAttribute('data-ag-prism-wallpaper');
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: true, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#0b0d14', symbolColor: '#c4c8d4' });

  // 6) Teardown ignores lingering wallpaper attrs and restores native host overlay
  h.setAttribute('data-ag-prism-wallpaper', 'on');
  titleBarOverlayMod.syncTitleBarOverlay({ win: W, doc, isDark: true, palette: 'host' });
  assert.deepEqual(overlayCalls.at(-1), { color: '#223344', symbolColor: '#fafafa' });
  destroyed = true;
  ctl.dispose();
  titleBarOverlayMod.dispose(doc, W);
  assert.deepEqual(overlayCalls.at(-1), { color: '#0b0d14', symbolColor: '#c4c8d4' });
});

test('5. #321: ui-runtime isDarkTheme honors themeOverride="light" with active wallpaper, and theme-toggle leaves wallpaper active (0 innerHTML)', async () => {
  const vm = require('node:vm');
  const cdp = require(path.join(ROOT, 'cdp.js'));

  // Part A: ui-runtime.js keeps data-ag-cs-theme="light" and isDarkTheme()===false even when data-ag-prism-wallpaper="on" or data-ag-wp-live="light"
  const { doc: rtDoc } = createSettingsMiniDom();
  rtDoc.body.className = 'theme-standalone theme-light';
  const rtStyle = rtDoc.createElement('style');
  rtStyle.id = cdp.STYLE_ID;
  rtDoc.head.appendChild(rtStyle);
  const moList = [];
  const rtSb = {
    document: rtDoc,
    location: { pathname: '/', href: 'app://antigravity/' },
    navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    electronNative: { customWindowControls: false, setTitleBarOverlay() {} },
    MutationObserver: class { constructor(cb) { this.cb = cb; moList.push(this); } observe() {} disconnect() {} takeRecords() { return []; } },
    performance: { now: () => 1000 },
    setTimeout, clearTimeout, setInterval() { return 0; }, clearInterval() {},
    requestAnimationFrame(fn) { return setTimeout(fn, 0); }, cancelAnimationFrame() {},
    addEventListener() {}, removeEventListener() {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    Set, WeakSet, Map, WeakMap, Array, Object, Number, Math, String, Boolean, JSON, Promise, Date, RegExp, Error,
  };
  rtSb.window = rtSb.globalThis = rtSb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'titlebar-overlay.js'), 'utf8'), rtSb);
  const uiFactory = require(path.join(ROOT, 'ui-runtime.js'));
  vm.runInNewContext(`(${uiFactory.toString()})(${JSON.stringify({ ...cdp.DEFAULT_CONFIG, themeOverride: 'light' })})`, rtSb);
  const api = rtSb.__agPrism;
  const rtHtml = rtDoc.documentElement;
  const rootMo = moList[0];
  try {
    assert.equal(rtHtml.getAttribute('data-ag-cs-theme'), 'light');
    assert.equal(rtHtml.getAttribute('data-ag-cs-theme-override'), 'light');

    // Activate wallpaper -> must NOT force data-ag-cs-theme back to "dark" when themeOverride === "light"
    rtHtml.setAttribute('data-ag-prism-wallpaper', 'on');
    rtHtml.setAttribute('data-ag-wp-live', 'light');
    rootMo.cb([
      { type: 'attributes', target: rtHtml, attributeName: 'data-ag-prism-wallpaper' },
      { type: 'attributes', target: rtHtml, attributeName: 'data-ag-wp-live' },
    ]);
    assert.equal(rtHtml.getAttribute('data-ag-cs-theme'), 'light', 'Active wallpaper must preserve light theme under #321');
    assert.equal(rtHtml.getAttribute('data-ag-cs-theme-override'), 'light');
    assert.equal(api.getState().cfg.themeOverride, 'light');

    // Sync themeOverride="dark" -> switches to dark cleanly
    api.sync({ themeOverride: 'dark' });
    assert.equal(rtHtml.getAttribute('data-ag-cs-theme'), 'dark');
  } finally {
    api.destroy();
  }

  // Part B: theme-toggle obeys host/override theme naturally even while wallpaper is active (never pauses wallpaper)
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (typeof el.append !== 'function') el.append = (...ns) => { for (const n of ns) if (n) el.appendChild(n); };
    const sm = new Map();
    el.style = {
      setProperty(k, v) { sm.set(String(k), String(v)); },
      getPropertyValue(k) { return sm.get(String(k)) || ''; },
      removeProperty(k) { sm.delete(String(k)); },
    };
    return el;
  };
  doc.createElementNS = (_ns, tag) => doc.createElement(tag);
  doc.body.className = 'theme-light';

  const toolbar = doc.createElement('div');
  toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  doc.body.appendChild(toolbar);

  const wpCalls = [];
  const cfg = { themeOverride: 'auto', language: 'zh-CN', performanceMode: 'balanced' };
  const h = doc.documentElement;
  h.setAttribute('data-ag-prism-wallpaper', 'on');

  const W = { innerWidth: 1280, innerHeight: 800, dispatchEvent() {} };
  const ctl = createThemeToggleController({
    W,
    D: doc,
    gC: () => cfg,
    sO: (v) => { cfg.themeOverride = v; },
    gL: () => cfg.language,
    isD: () => false,
    mR: () => true,
    aR: () => { ctl.dom(cfg.themeOverride || 'auto', h); ctl.syncBtn(); },
    eO: (v) => { cfg.themeOverride = v; },
    oT: () => {},
    gM: (fn) => fn(),
    sA: (el, k, v) => { if (el.getAttribute(k) !== String(v)) el.setAttribute(k, String(v)); },
    wP: async (action, payload) => { wpCalls.push({ action, payload }); return { ok: true }; },
  });

  ctl.dom('light', h);
  ctl.mount();
  const btn = toolbar.querySelector('#ag-prism-theme-toggle');
  assert.equal(ctl.isWpOn(), true);
  assert.equal(ctl.dk(), false, 'dk() must reflect light host theme even when wallpaper is on');
  assert.equal(cfg.themeOverride, 'auto');
  assert.ok(btn.getAttribute('title').includes('深色') && btn.getAttribute('title').includes('右键自动'));

  const resDark = W.__agPrismToggleTheme('dark');
  assert.equal(resDark.ok, true);
  assert.equal(resDark.resolvedTheme, 'dark');
  assert.equal(resDark.pausedWallpaper, undefined);
  assert.equal(wpCalls.length, 0);
  assert.equal(h.getAttribute('data-ag-prism-wallpaper'), 'on');
  assert.equal(doc.body.classList.contains('theme-dark'), true);

  const resLight = W.__agPrismToggleTheme('light');
  assert.equal(resLight.ok, true);
  assert.equal(resLight.pausedWallpaper, undefined);
  assert.equal(resLight.resolvedTheme, 'light');
  assert.equal(wpCalls.length, 0, 'switching to light must NOT save enabled:false or pause wallpaper');
  assert.equal(h.getAttribute('data-ag-prism-wallpaper'), 'on');
  assert.equal(doc.body.classList.contains('theme-light'), true);
  assert.equal(doc.querySelector('.ag-prism-theme-toast'), null, 'switching to light must NOT show wallpaper paused toast');

  const src = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'theme-toggle.js'), 'utf8');
  const codeOnly = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.equal(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(codeOnly), false);
  const cjkRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  for (const loc of ['en', 'ko', 'es', 'fr', 'de', 'tr']) {
    const m = src.match(new RegExp(`${loc}:\\s*'([^']*)'`));
    assert.ok(m, `Missing locale ${loc} in theme-toggle.js`);
    assert.equal(cjkRe.test(m[1]), false, `Non-CJK locale ${loc} leaked Hanzi: ${m[1]}`);
  }
  // Part C (Codex P1/P2): 过渡中不复用宿主 no-transitions、过渡结束清理 ag-th-sw、切浅色保持壁纸开启且 OS 深色切换生效
  let mmDark = false;
  const doc2 = createSettingsMiniDom().doc;
  const origC2 = doc2.createElement.bind(doc2);
  doc2.createElement = (tag) => { const el = origC2(tag); if (typeof el.append !== 'function') el.append = (...ns) => { for (const n of ns) if (n) el.appendChild(n); }; return el; };
  doc2.body.className = 'theme-light';
  const tb2 = doc2.createElement('div');
  tb2.setAttribute('data-testid', 'pane-titlebar-toolbar');
  doc2.body.appendChild(tb2);
  const h2 = doc2.documentElement;
  h2.setAttribute('data-ag-prism-wallpaper', 'on');
  const cfg2 = { themeOverride: 'auto', language: 'zh-CN', performanceMode: 'balanced' };
  const W2 = {
    innerWidth: 1280,
    innerHeight: 800,
    matchMedia: () => ({ matches: mmDark }),
    dispatchEvent() {},
  };
  let syncedEnabled = true;
  W2.__agPrismWallpaper = {
    getState: () => ({ enabled: syncedEnabled }),
    applyConfig: (c) => {
      syncedEnabled = Boolean(c?.enabled);
      if (syncedEnabled) h2.setAttribute('data-ag-prism-wallpaper', 'on');
      else h2.removeAttribute('data-ag-prism-wallpaper');
    },
  };
  const ctl2 = createThemeToggleController({
    W: W2, D: doc2, gC: () => cfg2, sO: (v) => { cfg2.themeOverride = v; }, gL: () => cfg2.language,
    isD: () => false, mR: () => false,
    aR: () => { ctl2.dom(cfg2.themeOverride || 'auto', h2); ctl2.syncBtn(); },
    eO: (v) => { cfg2.themeOverride = v; }, oT: () => {}, gM: (fn) => fn(),
    sA: (el, k, v) => { if (el.getAttribute(k) !== String(v)) el.setAttribute(k, String(v)); },
    wP: async () => ({ ok: true }),
  });
  let resolveFinish = null;
  doc2.startViewTransition = (cb) => {
    cb();
    return { ready: Promise.resolve(), finished: new Promise((r) => { resolveFinish = r; }) };
  };
  ctl2.dom('dark', h2);
  ctl2.mount();
  const r2 = W2.__agPrismToggleTheme('light');
  assert.equal(r2.ok, true);
  assert.equal(r2.resolvedTheme, 'light');
  assert.equal(h2.classList.contains('ag-th-sw'), true);
  assert.equal(h2.classList.contains('no-transitions'), false, '主题切换不得复用宿主 no-transitions 以免重播 animate-fade-in');
  assert.equal(h2.getAttribute('data-ag-prism-wallpaper'), 'on', '切至浅色模式必须保持壁纸开启');
  assert.equal(doc2.querySelector('[data-testid="ag-prism-wp-restore-btn"]'), null, '切浅色不再弹出暂停壁纸撤销条');
  resolveFinish?.();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(h2.classList.contains('ag-th-sw'), false, 'ViewTransition 结束后必须清理 ag-th-sw');
  mmDark = true;
  h2.removeAttribute('data-ag-prism-wallpaper');
  ctl2.dom('auto', h2);
  assert.equal(doc2.body.classList.contains('theme-dark'), true, 'OS 切深后 auto 必须同步 theme-dark');
  ctl2.dispose();
});

test('titlebar theme-toggle and prism-dock trigger buttons declare app-region no-drag for macOS clickability', () => {
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const dockShellSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-shell.js'), 'utf8');

  const themeRule = styleCss.match(/#ag-prism-theme-toggle\{[^}]+\}/);
  assert.ok(themeRule, 'style.css must define #ag-prism-theme-toggle rule');
  assert.ok(themeRule[0].includes('-webkit-app-region:no-drag'), '#ag-prism-theme-toggle must declare -webkit-app-region:no-drag');
  assert.ok(themeRule[0].includes('app-region:no-drag'), '#ag-prism-theme-toggle must declare app-region:no-drag');

  const dockTrigRule = dockShellSrc.match(/\.ag-prism-dock-trigger\.ag-prism-dock-trigger\[data-testid="ag-prism-dock-trigger"\]\{[^}]+\}/);
  assert.ok(dockTrigRule, 'dock-shell.js TRIG_CSS must define .ag-prism-dock-trigger rule');
  assert.ok(dockTrigRule[0].includes('-webkit-app-region:no-drag'), 'dock trigger must declare -webkit-app-region:no-drag');
  assert.ok(dockTrigRule[0].includes('app-region:no-drag'), 'dock trigger must declare app-region:no-drag');

  const dockTokensCss = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-tokens.css'), 'utf8');
  const dockHostRule = dockTokensCss.match(/:host\s*\{[^}]+\}/);
  assert.ok(dockHostRule, 'dock-tokens.css must define :host rule');
  assert.ok(!/app-region\s*:/i.test(dockHostRule[0]), 'dock :host must not declare app-region because overlay :host spans inset:0 and blocks titlebar dragging');

  const dockLayoutCss = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-layout.css'), 'utf8');
  const dockShellRule = dockLayoutCss.match(/\.prism-dock\s*\{[^}]+\}/);
  assert.ok(dockShellRule, 'dock-layout.css must define .prism-dock rule');
  assert.ok(dockShellRule[0].includes('-webkit-app-region: no-drag'), '.prism-dock must declare -webkit-app-region: no-drag');
  assert.ok(dockShellRule[0].includes('app-region: no-drag'), '.prism-dock must declare app-region: no-drag');

  const dockClosedRegionRule = dockLayoutCss.match(/:host\(\[data-dock-open="0"\]\)\s+\.prism-dock[\s\S]*?\{[^}]+\}/);
  assert.ok(dockClosedRegionRule, 'dock-layout.css must clear app-region on closed/closing .prism-dock');
  assert.ok(dockClosedRegionRule[0].includes('.prism-dock.is-closing'), 'closed app-region reset must include .prism-dock.is-closing during 220ms fade-out');
  assert.ok(dockClosedRegionRule[0].includes('.prism-dock.is-closed'), 'closed app-region reset must include .prism-dock.is-closed');
  assert.ok(dockClosedRegionRule[0].includes('-webkit-app-region: none'), 'closed/closing .prism-dock must reset -webkit-app-region: none');
  assert.ok(dockClosedRegionRule[0].includes('app-region: none'), 'closed/closing .prism-dock must reset app-region: none');
  assert.ok(!/app-region\s*:\s*drag\b/i.test(dockLayoutCss), 'dock-layout.css must never set app-region: drag on overlay panels');

  const dockScrimRule = dockLayoutCss.match(/\.dock-backdrop-scrim\s*\{[^}]+\}/);
  assert.ok(dockScrimRule, 'dock-layout.css must define .dock-backdrop-scrim rule');
  assert.ok(!/app-region\s*:/i.test(dockScrimRule[0]), '.dock-backdrop-scrim must not declare app-region');

  const dockModalRule = dockLayoutCss.match(/\.dock-modal-layer\s*\{[^}]+\}/);
  assert.ok(dockModalRule, 'dock-layout.css must define .dock-modal-layer rule');
  assert.ok(dockModalRule[0].includes('-webkit-app-region: no-drag'), '.dock-modal-layer must declare -webkit-app-region: no-drag');
  assert.ok(dockModalRule[0].includes('app-region: no-drag'), '.dock-modal-layer must declare app-region: no-drag');

  const dockModalHiddenRule = dockLayoutCss.match(/\.dock-modal-layer\[hidden\]\s*\{[^}]+\}/);
  assert.ok(dockModalHiddenRule, 'dock-layout.css must define .dock-modal-layer[hidden] rule');
  assert.ok(dockModalHiddenRule[0].includes('display: none') && dockModalHiddenRule[0].includes('app-region: none'), '.dock-modal-layer[hidden] must hide and clear app-region');

  const dockComponentsCss = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-components.css'), 'utf8');
  const dockToastRule = dockComponentsCss.match(/\.dock-toast\s*\{[^}]+\}/);
  assert.ok(dockToastRule, 'dock-components.css must define .dock-toast rule');
  assert.ok(dockToastRule[0].includes('-webkit-app-region: no-drag'), '.dock-toast must declare -webkit-app-region: no-drag');
  assert.ok(dockToastRule[0].includes('app-region: no-drag'), '.dock-toast must declare app-region: no-drag');

  for (const [label, css] of [['dock-tokens.css', dockTokensCss], ['dock-layout.css', dockLayoutCss], ['dock-components.css', dockComponentsCss]]) {
    assert.equal(/[^\x00-\x7f]/.test(css), false, `${label} must remain 100% ASCII`);
    assert.equal(/:has\s*\(/i.test(css), false, `${label} must contain 0 :has()`);
  }
});

test('theme switch uses isolated ag-th-sw class, updates DOM before sync, and animates percentage clip-path for HiDPI accuracy', async () => {
  const { createThemeToggleController } = require('../src/runtime/theme-toggle.js');
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');

  // 1) style.css isolates html.ag-th-sw (transition + view-transition-name only, NO animation:none)
  const swRule = styleCss.match(/html\.ag-th-sw:not\(#_\):not\(#_\)[^\{]*\{[^}]+\}/);
  assert.ok(swRule, 'style.css must define high-specificity html.ag-th-sw rule');
  assert.ok(swRule[0].includes('transition:none!important'), 'theme-switch rule must suppress transitions');
  assert.ok(swRule[0].includes('view-transition-name:none!important'), 'theme-switch rule must flatten descendant view-transition-name');
  assert.equal(/animation\s*:\s*none/i.test(swRule[0]), false, 'theme-switch rule must NOT set animation:none (prevents host animate-fade-in replay)');

  // 2) Runtime controller: dom() runs before sO(nv), never adds host no-transitions, and uses % clipPath
  const doc = createSettingsMiniDom().doc;
  doc.body.className = 'theme-dark';
  const h = doc.documentElement;
  const toolbar = doc.createElement('div');
  toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  doc.body.appendChild(toolbar);

  const animCalls = [];
  h.animate = (kfs, opts) => { animCalls.push({ kfs, opts }); return {}; };
  let finishVt;
  doc.startViewTransition = (cb) => {
    cb();
    return { ready: Promise.resolve(), finished: new Promise((res) => { finishVt = res; }) };
  };

  let bodyLightDuringSync = null;
  const cfg = { themeOverride: 'dark', language: 'en', performanceMode: 'balanced' };
  const W = { innerWidth: 1440, innerHeight: 900, matchMedia: () => ({ matches: true }), dispatchEvent() {} };
  const ctl = createThemeToggleController({
    W, D: doc, gC: () => cfg,
    sO: (v) => {
      cfg.themeOverride = v;
      bodyLightDuringSync = doc.body.classList.contains('theme-light');
    },
    gL: () => 'en', isD: () => false, mR: () => false,
    aR: () => { ctl.dom(cfg.themeOverride || 'auto', h); ctl.syncBtn(); },
    eO: (v) => { cfg.themeOverride = v; }, oT: () => {}, gM: (fn) => fn(),
    sA: (el, k, v) => { if (el.getAttribute(k) !== String(v)) el.setAttribute(k, String(v)); },
  });
  ctl.mount();
  const btn = doc.querySelector('#ag-prism-theme-toggle');
  btn.getBoundingClientRect = () => ({ left: 1336, top: 8, width: 28, height: 28 });

  W.__agPrismToggleTheme('light');
  assert.equal(h.classList.contains('ag-th-sw'), true, 'must add ag-th-sw during transition');
  assert.equal(h.classList.contains('no-transitions'), false, 'must NOT add host no-transitions class on html');
  assert.equal(bodyLightDuringSync, true, 'dom() must update body theme classes before sO(nv) sync runs');

  await Promise.resolve();
  assert.equal(animCalls.length, 1, 'must animate ::view-transition-new(root) clipPath');
  assert.equal(animCalls[0].opts.pseudoElement, '::view-transition-new(root)');
  const [startClip, endClip] = animCalls[0].kfs.clipPath;
  assert.match(startClip, /^circle\(0% at 93\.75% 2\.44%\)$/, 'start clipPath must use percentage origin matching button center');
  assert.match(endClip, /^circle\(\d+(?:\.\d+)?% at 93\.75% 2\.44%\)$/, 'end clipPath must use percentage radius & origin (HiDPI/Retina safe)');

  finishVt();
  await Promise.resolve();
  assert.equal(h.classList.contains('ag-th-sw'), false, 'must clean up ag-th-sw after transition finishes');
  ctl.dispose();
});

test('Prism Theme Token semantic contract layer, Ad Astra/host pass-through, Ch1 prepend & cache invalidation', () => {
  const tokensPath = path.join(ROOT, 'src', 'theme', 'prism-theme-tokens.css');
  assert.equal(fs.existsSync(tokensPath), true, 'src/theme/prism-theme-tokens.css must exist');
  const buf = fs.readFileSync(tokensPath);
  assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, 'prism-theme-tokens.css must have 0 UTF-8 BOM');
  assert.ok(buf.length <= 40960, `prism-theme-tokens.css size ${buf.length} must be <= 40960`);
  const cssRaw = buf.toString('utf8');
  assert.equal(cssRaw.includes('\r'), false, 'prism-theme-tokens.css must use LF line endings only');
  assert.ok(cssRaw.split('\n').length <= 800, 'prism-theme-tokens.css must be <= 800 lines');
  assertCssHygiene(cssRaw, 'prism-theme-tokens.css');

  let parens = 0, brackets = 0;
  for (const ch of cssRaw) {
    if (ch === '(') parens++;
    else if (ch === ')') parens--;
    else if (ch === '[') brackets++;
    else if (ch === ']') brackets--;
    assert.ok(parens >= 0 && brackets >= 0, 'prism-theme-tokens.css delimiters must not underflow');
  }
  assert.equal(parens, 0, 'prism-theme-tokens.css parentheses must be balanced');
  assert.equal(brackets, 0, 'prism-theme-tokens.css brackets must be balanced');

  const requiredTokens = [
    'bg-canvas', 'bg-elevated', 'bg-card', 'bg-popover', 'bg-pill', 'bg-hover',
    'border-subtle', 'border-default', 'border-strong',
    'glass-blur', 'glass-sheen', 'shadow-surface', 'shadow-popover',
    'text-primary', 'text-secondary', 'text-muted', 'text-placeholder',
    'accent', 'accent-soft', 'accent-border',
    'status-success', 'status-warning', 'status-error',
    'rim-gradient', 'rim-opacity', 'rim-glow',
  ];
  const declaredVars = [...cssRaw.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)].map((m) => m[1]);
  assert.ok(declaredVars.length >= requiredTokens.length);
  for (const v of declaredVars) {
    assert.match(v, /^--ag-prism-[a-z0-9-]+$/, `Only --ag-prism-* declarations allowed, got ${v}`);
    assert.ok(v.length > 6, `Short CSS variable disallowed: ${v}`);
  }
  for (const tok of requiredTokens) {
    assert.ok(cssRaw.includes(`--ag-prism-${tok}:`), `Missing required token --ag-prism-${tok}`);
  }
  for (const sel of [
    'html[data-ag-cs-style]',
    'html[data-ag-cs-style][data-ag-cs-palette="warm"]:not([data-ag-cs-theme="light"])',
    'html[data-ag-cs-style][data-ag-cs-theme="light"]',
    'data-ag-cs-light-preset="alabaster"',
    'html[data-ag-cs-style][data-ag-cs-palette="host"]:not(#_),',
    'html[data-ag-cs-style][data-astra-engine="on"][data-ag-cs-palette="host"]:not(#_)',
  ]) {
    assert.ok(cssRaw.includes(sel), `Missing expected theme selector: ${sel}`);
  }
  for (const hostVar of ['var(--background', 'var(--card', 'var(--foreground', 'var(--primary', 'var(--border', 'var(--muted-foreground']) {
    assert.ok(cssRaw.includes(hostVar), `Host/Ad Astra pass-through must bind back to ${hostVar}`);
  }

  const cdp = require(path.join(ROOT, 'cdp.js'));
  const { minifyCss } = require(path.join(ROOT, 'src', 'compiler', 'css-pack.cjs'));
  const { createCh1Compiler } = require(path.join(ROOT, 'src', 'compiler', 'ch1-bundle.cjs'));
  const { createBundleCacheIo } = require(path.join(ROOT, 'src', 'compiler', 'bundle-cache-io.cjs'));
  const { DEFAULT_CONFIG } = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));

  const minTokensCss = minifyCss(cssRaw);
  const mergedCss = cdp.readCss();
  assert.ok(mergedCss.startsWith(minTokensCss), 'Ch1 readCss() must prepend minified prism-theme-tokens.css before style.css');
  assert.ok(mergedCss.length > minTokensCss.length + 1000, 'Ch1 readCss() must include full style.css after token contract layer');

  for (const language of ['auto', 'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']) {
    const expr = cdp.buildInjectExpression({ ...DEFAULT_CONFIG, language });
    const bytes = Buffer.byteLength(expr, 'utf8');
    assert.ok(bytes < 450000, `Ch1 ${language} bytes (${bytes}) exceeded < 450000 ADR-008 limit`);
  }

  const cacheIo = createBundleCacheIo({ rootDir: ROOT, pluginVersion: '1.0.9', templates: {} });
  const sourceRels = cacheIo.getBundleSourceFiles().map((x) => x.rel);
  assert.ok(sourceRels.includes('src/theme/prism-theme-tokens.css'), 'getBundleSourceFiles must include src/theme/prism-theme-tokens.css');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prism-tok-'));
  try {
    fs.mkdirSync(path.join(tmpRoot, 'src', 'theme'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'style.css'), path.join(tmpRoot, 'style.css'));
    const tmpTok = path.join(tmpRoot, 'src', 'theme', 'prism-theme-tokens.css');
    fs.copyFileSync(tokensPath, tmpTok);
    const compiler = createCh1Compiler({ rootDir: tmpRoot, pluginVersion: '1.0.9' });
    const sig1 = compiler.getCssSig();
    const css1 = compiler.readCss();
    const tmpIo = createBundleCacheIo({ rootDir: tmpRoot, pluginVersion: '1.0.9', templates: {} });
    const stat1 = tmpIo.getBundleSourceFiles().find((x) => x.rel === 'src/theme/prism-theme-tokens.css');
    assert.ok(stat1);
    const updated = cssRaw.replace('--ag-prism-rim-opacity: 0.72;', '--ag-prism-rim-opacity: 0.73;');
    assert.notEqual(updated, cssRaw);
    fs.writeFileSync(tmpTok, updated, 'utf8');
    const sig2 = compiler.getCssSig();
    const css2 = compiler.readCss();
    assert.notEqual(sig2, sig1, 'Editing prism-theme-tokens.css must invalidate getCssSig()');
    assert.notEqual(css2, css1, 'Editing prism-theme-tokens.css must update readCss() output');
    assert.ok(css2.includes('--ag-prism-rim-opacity:.73') || css2.includes('--ag-prism-rim-opacity:0.73'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
