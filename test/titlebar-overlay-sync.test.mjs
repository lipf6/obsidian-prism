import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const { collectNativePluginEntries } = await import('../scripts/build-common.mjs');

function createOverlaySandbox(opts = {}) {
  const {
    bodyClass = 'theme-standalone dark dark-theme',
    customWindowControls = false,
    throwOnSet = false,
    hasPrismSheet = false,
    cssVars = null,
    initialConfig = {},
  } = opts;

  const makeEl = (tag, doc) => {
    const attrs = new Map();
    const classes = new Set();
    const inlineProps = new Map();
    const children = [];
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: '',
      ownerDocument: doc,
      parentElement: null,
      parentNode: null,
      children,
      hidden: false,
      sheet: null,
      get isConnected() {
        let p = el;
        while (p) {
          if (p === doc.documentElement) return true;
          p = p.parentElement;
        }
        return false;
      },
      get className() {
        return [...classes].join(' ');
      },
      set className(v) {
        classes.clear();
        for (const c of String(v || '').split(/\s+/).filter(Boolean)) classes.add(c);
      },
      classList: {
        add(...cs) { for (const c of cs) if (c) classes.add(c); },
        remove(...cs) { for (const c of cs) classes.delete(c); },
        contains(c) { return classes.has(c); },
        toggle(c, f) {
          const on = f === undefined ? !classes.has(c) : Boolean(f);
          if (on) classes.add(c); else classes.delete(c);
          return on;
        },
      },
      style: {
        setProperty(k, v) { inlineProps.set(String(k), String(v)); },
        getPropertyValue(k) { return inlineProps.get(String(k)) || ''; },
        removeProperty(k) { inlineProps.delete(String(k)); },
      },
      setAttribute(k, v) {
        const sk = String(k), sv = String(v);
        attrs.set(sk, sv);
        if (sk === 'id') el.id = sv;
        if (sk === 'class') el.className = sv;
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      toggleAttribute(k, f) {
        const on = f === undefined ? !attrs.has(k) : Boolean(f);
        if (on) attrs.set(k, ''); else attrs.delete(k);
        return on;
      },
      appendChild(c) {
        c.parentElement = el;
        c.parentNode = el;
        children.push(c);
        return c;
      },
      removeChild(c) {
        const idx = children.indexOf(c);
        if (idx >= 0) children.splice(idx, 1);
        c.parentElement = null;
        c.parentNode = null;
        return c;
      },
      remove() { if (el.parentElement) el.parentElement.removeChild(el); },
      closest() { return null; },
      matches() { return false; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
    };
    return el;
  };

  const doc = {
    readyState: 'complete',
    hidden: false,
    location: { pathname: '/', href: 'app://antigravity/' },
    hasFocus: () => true,
    addEventListener() {},
    removeEventListener() {},
  };
  const html = makeEl('html', doc);
  const head = makeEl('head', doc);
  const body = makeEl('body', doc);
  body.className = bodyClass;
  html.appendChild(head);
  html.appendChild(body);
  doc.documentElement = html;
  doc.head = head;
  doc.body = body;

  const prismStyle = makeEl('style', doc);
  prismStyle.id = cdp.STYLE_ID;
  if (hasPrismSheet) prismStyle.sheet = { cssRules: [] };
  head.appendChild(prismStyle);

  const byIdMap = new Map([[cdp.STYLE_ID, prismStyle]]);
  doc.getElementById = (id) => {
    const el = byIdMap.get(id);
    return el && el.isConnected ? el : null;
  };
  doc.createElement = (tag) => makeEl(tag, doc);
  doc.querySelector = (sel) => (String(sel).includes(cdp.STYLE_ID) ? byIdMap.get(cdp.STYLE_ID) || null : null);
  doc.querySelectorAll = (sel) => {
    const s = String(sel);
    const hits = [];
    if (s.includes(cdp.STYLE_ID) && byIdMap.get(cdp.STYLE_ID)?.isConnected) hits.push(byIdMap.get(cdp.STYLE_ID));
    return hits;
  };

  const moInstances = [];
  class FakeMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.targets = [];
      moInstances.push(this);
    }
    observe(target, opts) { this.targets.push({ target, opts }); }
    disconnect() {}
    takeRecords() { return []; }
  }

  const overlayCalls = [];
  const electronNative = {
    customWindowControls,
    setTitleBarOverlay(payload) {
      if (throwOnSet) throw new Error('overlay unsupported');
      overlayCalls.push(payload);
    },
  };

  const rafQueue = [];
  let timerSeq = 1;
  const activeTimers = new Map();
  const winListeners = new Map();
  const computedVars = new Map(Object.entries(cssVars || {}));

  const sb = {
    document: doc,
    location: doc.location,
    navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    electronNative,
    MutationObserver: FakeMutationObserver,
    performance: { now: () => 1000 },
    setTimeout(fn, ms) { const id = timerSeq++; activeTimers.set(id, { fn, ms }); return id; },
    clearTimeout(id) { activeTimers.delete(id); },
    setInterval() { return 0; },
    clearInterval() {},
    requestAnimationFrame(fn) { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame() {},
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, new Set());
      winListeners.get(ev).add(fn);
    },
    removeEventListener(ev, fn) {
      winListeners.get(ev)?.delete(fn);
    },
    dispatchWindowEvent(ev) {
      for (const fn of [...(winListeners.get(ev) || [])]) fn({ type: ev });
    },
    getComputedStyle(el) {
      if (el !== html) return { getPropertyValue: () => '' };
      return {
        getPropertyValue: (prop) => computedVars.get(String(prop)) || el.style.getPropertyValue(prop) || '',
      };
    },
    Set, WeakSet, Map, WeakMap, Array, Object, Number, Math, String, Boolean, JSON, Promise, Date, RegExp, Error,
  };
  sb.window = sb;
  sb.globalThis = sb;

  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'titlebar-overlay.js'), 'utf8'), sb);
  const uiFactory = require(path.join(ROOT, 'ui-runtime.js'));
  const bootCfg = { ...cdp.DEFAULT_CONFIG, ...initialConfig };
  vm.runInNewContext(`(${uiFactory.toString()})(${JSON.stringify(bootCfg)})`, sb);

  return { sb, doc, html, body, overlayCalls, moInstances, rafQueue, activeTimers, winListeners, computedVars, prismStyle };
}

const plain = (o) => (o && typeof o === 'object' ? { ...o } : o);

test('titleBarOverlay: syncs on cold boot and defeats synchronous host Dark->Light race immediately in MutationObserver microtask', () => {
  const ctx = createOverlaySandbox({
    bodyClass: 'theme-standalone dark dark-theme',
    initialConfig: { palette: 'obsidian', lightPreset: 'crystal' },
  });
  const api = ctx.sb.__agPrism;
  try {
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#09090b', symbolColor: '#c4c4ce' });
    assert.equal(Object.hasOwn(ctx.overlayCalls.at(-1), 'height'), false, 'must omit height to preserve Electron DIP height');
    assert.deepEqual(plain(api.getState().titleBarOverlay), { color: '#09090b', symbolColor: '#c4c4ce' });

    // Simulate Antigravity main.js A(2) synchronous sequence:
    // 1) body switches to light, 2) host z(J) calls setTitleBarOverlay with stale dark vars before MO fires
    ctx.body.className = 'theme-standalone theme-light';
    ctx.sb.electronNative.setTitleBarOverlay({ color: '#09090b', symbolColor: '#c4c4ce' });
    const countBeforeMo = ctx.overlayCalls.length;
    const rafBeforeMo = ctx.rafQueue.length;

    const rootMo = ctx.moInstances.find((m) => m.targets.some((t) => t.target === ctx.html));
    assert.ok(rootMo, 'ui-runtime root MutationObserver must be registered');
    rootMo.cb([{ type: 'attributes', target: ctx.body, attributeName: 'class' }]);

    // Even BEFORE any rAF tick fires, data-ag-cs-theme and titleBarOverlay must already be Light Crystal
    assert.equal(ctx.rafQueue.length >= rafBeforeMo, true);
    assert.equal(ctx.html.getAttribute('data-ag-cs-theme'), 'light');
    assert.equal(ctx.overlayCalls.length, countBeforeMo + 1);
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' });
    assert.equal(Object.hasOwn(ctx.overlayCalls.at(-1), 'height'), false);
    assert.deepEqual(plain(api.getState().titleBarOverlay), { color: '#e8eef6', symbolColor: '#334155' });
  } finally {
    api.destroy();
  }
});

test('titleBarOverlay: matches all 4 Prism optical palettes, host mode CSSOM, and alpha-blended translucent vars', () => {
  const ctx = createOverlaySandbox({
    bodyClass: 'theme-standalone theme-light',
    initialConfig: { palette: 'obsidian', lightPreset: 'crystal' },
  });
  const api = ctx.sb.__agPrism;
  try {
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' });

    api.refreshConfig({ palette: 'obsidian', lightPreset: 'alabaster' });
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#ebe6dc', symbolColor: '#3f3830' });

    api.refreshConfig({ palette: 'warm', lightPreset: 'crystal' });
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#ebe6dc', symbolColor: '#3f3830' });

    // Switch to dark under warm
    ctx.body.className = 'theme-standalone dark dark-theme';
    const rootMo = ctx.moInstances.find((m) => m.targets.some((t) => t.target === ctx.html));
    rootMo.cb([{ type: 'attributes', target: ctx.body, attributeName: 'class' }]);
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#10100f', symbolColor: '#cec8bc' });

    // Switch back to obsidian dark
    api.refreshConfig({ palette: 'obsidian' });
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#09090b', symbolColor: '#c4c4ce' });

    // Switch to host palette in light mode with live CSSOM values
    ctx.body.className = 'theme-standalone theme-light';
    ctx.computedVars.set('--background', '#FFFFFF');
    ctx.computedVars.set('--sidebar', '#FAFAFA');
    ctx.computedVars.set('--secondary-foreground', '#3F3F46');
    api.refreshConfig({ palette: 'host' });
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#fafafa', symbolColor: '#3f3f46' });

    // Translucent sidebar over opaque --background must alpha-composite cleanly to #rrggbb
    ctx.computedVars.set('--background', '#ffffff');
    ctx.computedVars.set('--sidebar', 'rgb(10 10 12 / 0.5)');
    ctx.computedVars.set('--secondary-foreground', 'rgb(51, 65, 85)');
    api.refreshConfig({ palette: 'host', accentTone: 'cobalt' });
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#858586', symbolColor: '#334155' });
  } finally {
    api.destroy();
  }
});

test('titleBarOverlay: respects customWindowControls === true and tolerates throwing setTitleBarOverlay', () => {
  const customCtrlCtx = createOverlaySandbox({
    bodyClass: 'theme-standalone theme-light',
    customWindowControls: true,
  });
  try {
    assert.equal(customCtrlCtx.overlayCalls.length, 0, 'must never call setTitleBarOverlay when customWindowControls is true');
  } finally {
    customCtrlCtx.sb.__agPrism.destroy();
  }

  const throwCtx = createOverlaySandbox({
    bodyClass: 'theme-standalone theme-light',
    throwOnSet: true,
  });
  try {
    assert.equal(throwCtx.html.getAttribute('data-ag-cs-theme'), 'light');
    assert.doesNotThrow(() => throwCtx.sb.__agPrism.refreshConfig({ palette: 'warm' }));
  } finally {
    assert.doesNotThrow(() => throwCtx.sb.__agPrism.destroy());
  }
});

test('titleBarOverlay: destroy() and REMOVE_EXPRESSION both restore host native overlay colors', () => {
  // 1) ui-runtime destroy()
  const ctx = createOverlaySandbox({
    bodyClass: 'theme-standalone theme-light',
    hasPrismSheet: true,
    cssVars: { '--background': '#ffffff', '--sidebar': '#FAFAFA', '--secondary-foreground': '#3F3F46' },
    initialConfig: { palette: 'obsidian', lightPreset: 'crystal' },
  });
  const api = ctx.sb.__agPrism;
  assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#fafafa', symbolColor: '#3f3f46' });
  // Simulate CSSOM active Prism variables before destroy, then cleared on destroy via attribute removal
  ctx.computedVars.set('--sidebar', '#E8EEF6');
  ctx.computedVars.set('--secondary-foreground', '#334155');
  api.refreshConfig({ accentTone: 'cobalt' });
  assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' });
  // Simulate host rules taking effect once data-ag-cs-style is removed by destroy()
  const origRemoveAttr = ctx.html.removeAttribute.bind(ctx.html);
  ctx.html.removeAttribute = (k) => {
    origRemoveAttr(k);
    if (k === 'data-ag-cs-style') {
      ctx.computedVars.set('--sidebar', '#FAFAFA');
      ctx.computedVars.set('--secondary-foreground', '#3F3F46');
    }
  };
  api.destroy();
  assert.equal(api.getState().titleBarOverlay, null);
  assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#fafafa', symbolColor: '#3f3f46' });
  assert.equal(ctx.winListeners.get('focus')?.size || 0, 0, 'destroy() must remove focus listener');
  assert.equal(ctx.winListeners.get('resize')?.size || 0, 0, 'destroy() must remove resize listener');

  // 2) cdp.REMOVE_EXPRESSION
  const rmCtx = createOverlaySandbox({
    bodyClass: 'theme-standalone theme-light',
    hasPrismSheet: true,
    cssVars: { '--background': '#ffffff', '--sidebar': '#FAFAFA', '--secondary-foreground': '#3F3F46' },
    initialConfig: { palette: 'obsidian', lightPreset: 'crystal' },
  });
  rmCtx.overlayCalls.length = 0;
  // Simulate host rules taking effect once #ag-prism-css is removed by REMOVE_EXPRESSION
  rmCtx.computedVars.set('--sidebar', '#E8EEF6');
  rmCtx.computedVars.set('--secondary-foreground', '#334155');
  const origRemove = rmCtx.prismStyle.remove.bind(rmCtx.prismStyle);
  rmCtx.prismStyle.remove = () => {
    origRemove();
    rmCtx.computedVars.set('--sidebar', '#FAFAFA');
    rmCtx.computedVars.set('--secondary-foreground', '#3F3F46');
  };
  vm.runInNewContext(cdp.REMOVE_EXPRESSION, rmCtx.sb);
  assert.equal(rmCtx.doc.getElementById(cdp.STYLE_ID), null);
  assert.equal(Object.hasOwn(rmCtx.sb, '__agPrismTitleBarOverlay'), false, 'REMOVE_EXPRESSION must clean up __agPrismTitleBarOverlay');
  assert.deepEqual(plain(rmCtx.overlayCalls.at(-1)), { color: '#fafafa', symbolColor: '#3f3f46' });
  assert.equal(rmCtx.winListeners.get('focus')?.size || 0, 0, 'REMOVE_EXPRESSION must remove focus listener');
  assert.equal(rmCtx.winListeners.get('resize')?.size || 0, 0, 'REMOVE_EXPRESSION must remove resize listener');

  // 3) Packaging coverage for src/runtime/titlebar-overlay.js
  assert.ok(cdp.RUNTIME_PARTS.includes('src/runtime/titlebar-overlay.js'), 'RUNTIME_PARTS must include src/runtime/titlebar-overlay.js');
  const pluginEntries = collectNativePluginEntries(null);
  assert.ok(
    pluginEntries.some((e) => e.name === 'native-plugin/src/runtime/titlebar-overlay.js'),
    'collectNativePluginEntries must package native-plugin/src/runtime/titlebar-overlay.js'
  );
});

test('titleBarOverlay (#129): re-asserts on window focus and coalesces burst resize events to 180ms debounce', () => {
  const ctx = createOverlaySandbox({
    bodyClass: 'theme-standalone theme-light',
    initialConfig: { palette: 'obsidian', lightPreset: 'crystal' },
  });
  const api = ctx.sb.__agPrism;
  try {
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' });

    // Simulate Windows 11 DWM / Electron resetting caption overlay to white (#ffffff) on focus
    ctx.sb.electronNative.setTitleBarOverlay({ color: '#ffffff', symbolColor: '#000000' });
    const afterHostReset = ctx.overlayCalls.length;
    ctx.sb.dispatchWindowEvent('focus');
    assert.equal(ctx.overlayCalls.length, afterHostReset + 1);
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' });

    // Simulate burst DPI/maximize resize events after host reset -> coalesce into 1 single 180ms timer
    ctx.sb.electronNative.setTitleBarOverlay({ color: '#ffffff', symbolColor: '#000000' });
    const countBeforeBurst = ctx.overlayCalls.length;
    for (let i = 0; i < 6; i++) ctx.sb.dispatchWindowEvent('resize');
    const rzTimers = [...ctx.activeTimers.entries()].filter(([, t]) => t.ms === 180);
    assert.equal(rzTimers.length, 1, 'burst resize events must coalesce into 1 single 180ms debounce timer');
    assert.equal(ctx.overlayCalls.length, countBeforeBurst, 'resize must not synchronously spam setTitleBarOverlay');
    const [tid, entry] = rzTimers[0];
    ctx.activeTimers.delete(tid);
    entry.fn();
    assert.equal(ctx.overlayCalls.length, countBeforeBurst + 1);
    assert.deepEqual(plain(ctx.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' });
  } finally {
    api.destroy();
  }
});

test('titleBarOverlay (#258 / PR #274): cold-start light without theme classes stays light via colorScheme / prefers-color-scheme:light on boot and focus', () => {
  // 1) No theme class on body/html, html.style.colorScheme = 'light' (even with dark placeholder backgroundColor)
  const ctx1 = createOverlaySandbox({
    bodyClass: '',
    initialConfig: { palette: 'obsidian', lightPreset: 'crystal' },
  });
  ctx1.sb.__agPrism.destroy();

  // Direct cold-boot with colorScheme='light' & dark placeholder computed backgroundColor before ui-runtime runs
  const runColdBoot = ({ colorScheme = '', computedBg = '', mmLight = false, mmDark = false } = {}) => {
    const base = createOverlaySandbox({
      bodyClass: '',
      initialConfig: { palette: 'obsidian', lightPreset: 'crystal' },
    });
    base.sb.__agPrism.destroy();
    base.overlayCalls.length = 0;
    base.html.style.colorScheme = colorScheme;
    base.sb.getComputedStyle = (el) => ({
      backgroundColor: computedBg,
      getPropertyValue: (prop) => (prop === 'color-scheme' ? colorScheme : base.computedVars.get(String(prop)) || el.style.getPropertyValue(prop) || ''),
    });
    base.sb.matchMedia = (q) => ({
      matches: String(q).includes('light') ? mmLight : String(q).includes('dark') ? mmDark : false,
      addEventListener() {},
      removeEventListener() {},
    });
    const uiFactory = require(path.join(ROOT, 'ui-runtime.js'));
    vm.runInNewContext(`(${uiFactory.toString()})(${JSON.stringify({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', lightPreset: 'crystal' })})`, base.sb);
    return base;
  };

  const c1 = runColdBoot({ colorScheme: 'light', computedBg: 'rgb(11, 11, 14)', mmDark: true });
  try {
    assert.equal(c1.html.getAttribute('data-ag-cs-theme'), 'light', 'colorScheme="light" must beat dark placeholder bg on cold start');
    assert.deepEqual(plain(c1.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' }, 'cold-start overlay must stay light');
    // focus event triggers rS -> syncTitleBarOverlay({ ...sO, isDark: undefined }) -> dDk(doc, win) must stay light
    const beforeFocus = c1.overlayCalls.length;
    c1.sb.dispatchWindowEvent('focus');
    assert.equal(c1.overlayCalls.length, beforeFocus + 1);
    assert.deepEqual(plain(c1.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' }, 'focus re-sync with isDark:undefined must stay light via colorScheme');
  } finally {
    c1.sb.__agPrism.destroy();
  }

  // 2) No theme class & no colorScheme, prefers-color-scheme: light matches -> stays light on boot and focus
  const c2 = runColdBoot({ colorScheme: '', computedBg: 'rgb(11, 11, 14)', mmLight: true, mmDark: false });
  try {
    assert.equal(c2.html.getAttribute('data-ag-cs-theme'), 'light', 'prefers-color-scheme:light must resolve light on cold start');
    assert.deepEqual(plain(c2.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' });
    const beforeFocus = c2.overlayCalls.length;
    c2.sb.dispatchWindowEvent('focus');
    assert.equal(c2.overlayCalls.length, beforeFocus + 1);
    assert.deepEqual(plain(c2.overlayCalls.at(-1)), { color: '#e8eef6', symbolColor: '#334155' }, 'focus re-sync with isDark:undefined must stay light via matchMedia');
  } finally {
    c2.sb.__agPrism.destroy();
  }
});

test('ui-runtime (P1-B5): syncs telemetryMetrics, telemetrySpeedCard & telemetryCardOrder root attrs and re-syncs __agPrismTelemetry on change', () => {
  const ctx = createOverlaySandbox({
    bodyClass: 'theme-standalone dark',
    initialConfig: { telemetryMetrics: 'ctx,rate', telemetrySpeedCard: false, telemetryCardOrder: 'rate,ctx', telemetryVialMode: 'bar' },
  });
  const telSyncCalls = [];
  ctx.sb.__agPrismTelemetry = { sync: (c) => telSyncCalls.push({ m: c.telemetryMetrics, s: c.telemetrySpeedCard, o: c.telemetryCardOrder, v: c.telemetryVialMode }) };
  const api = ctx.sb.__agPrism;
  try {
    assert.equal(ctx.html.getAttribute('data-ag-cs-telemetry-metrics'), 'ctx,rate');
    assert.equal(ctx.html.getAttribute('data-ag-cs-telemetry-speed-card'), '0');
    assert.equal(ctx.html.getAttribute('data-ag-cs-telemetry-card-order'), 'rate,ctx');
    assert.equal(ctx.html.getAttribute('data-ag-cs-telemetry-vial-mode'), 'bar');

    api.sync({ telemetryMetrics: 'ctx,cost,rate' });
    assert.equal(ctx.html.getAttribute('data-ag-cs-telemetry-metrics'), 'ctx,cost,rate');
    assert.equal(telSyncCalls.at(-1)?.m, 'ctx,cost,rate');

    const beforeSpeed = telSyncCalls.length;
    api.saveSettingsBatch({ telemetrySpeedCard: true });
    assert.equal(ctx.html.getAttribute('data-ag-cs-telemetry-speed-card'), '1');
    assert.equal(telSyncCalls.length, beforeSpeed + 1);
    assert.equal(telSyncCalls.at(-1)?.s, true);

    const beforeOrder = telSyncCalls.length;
    api.saveSettingsBatch({ telemetryCardOrder: 'cost,rate,ctx' });
    assert.equal(ctx.html.getAttribute('data-ag-cs-telemetry-card-order'), 'cost,rate,ctx');
    assert.equal(telSyncCalls.length, beforeOrder + 1);
    assert.equal(telSyncCalls.at(-1)?.o, 'cost,rate,ctx');

    const beforeVial = telSyncCalls.length;
    api.saveSettingsBatch({ telemetryVialMode: 'vial' });
    assert.equal(ctx.html.getAttribute('data-ag-cs-telemetry-vial-mode'), 'vial');
    assert.equal(telSyncCalls.length, beforeVial + 1);
    assert.equal(telSyncCalls.at(-1)?.v, 'vial');
  } finally {
    api.destroy();
    assert.equal(ctx.html.hasAttribute('data-ag-cs-telemetry-metrics'), false);
    assert.equal(ctx.html.hasAttribute('data-ag-cs-telemetry-speed-card'), false);
    assert.equal(ctx.html.hasAttribute('data-ag-cs-telemetry-card-order'), false);
    assert.equal(ctx.html.hasAttribute('data-ag-cs-telemetry-vial-mode'), false);
  }
});
