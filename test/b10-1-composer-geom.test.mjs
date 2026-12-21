import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

function loadModuleInSandbox(relPath, extraGlobals = {}) {
  const code = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const mod = { exports: {} };
  const ctx = vm.createContext({
    console,
    Math,
    Date,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Set,
    Map,
    WeakMap,
    WeakSet,
    Promise,
    Error,
    Float32Array,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    module: mod,
    exports: mod.exports,
    ...extraGlobals,
  });
  ctx.globalThis = ctx;
  ctx.window = extraGlobals.window || ctx;
  vm.runInContext(code, ctx, { filename: relPath });
  return { exports: mod.exports, ctx };
}

test('B10-1: ui-runtime.js isMascotEnabled checks cfg.features?.mascot !== false and dispatches composer geom dirty', () => {
  const src = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  assert.match(
    src,
    /const\s+isMascotEnabled\s*=\s*\(\)\s*=>\s*(?:!isExtTheme\(\)\s*&&\s*)?cfg\.features\?\.mascot\s*!==\s*false\s*&&\s*cfg\.mascot\s*!==\s*'off'\s*&&\s*cfg\.mascot\s*!==\s*false/,
    'isMascotEnabled must guard cfg.features?.mascot !== false to avoid empty mascot stage & clearance shell (#338)'
  );
  assert.match(src, /ag-prism-composer-geom-dirty/, 'ui-runtime must emit ag-prism-composer-geom-dirty on geometry changes');
  assert.match(src, /if\s*\(chg\)\s*notifyComposerGeomDirty\('mascot-clearance'\)/, 'syncCrabClearance must notify when clearance changes');
});

test('B10-1: stream-choreography prepareConvSwitchExit never falls back to animating conversation-view and notifies on WAAPI finish/cancel', async () => {
  let cvAnimated = 0;
  let cardAnimated = 0;
  const reasons = [];
  let resolveSend = null;
  const sendFinished = new Promise((r) => { resolveSend = r; });

  const makeEl = (tag, attrs = {}, cls = '') => ({
    tagName: tag.toUpperCase(),
    nodeType: 1,
    isConnected: true,
    className: cls,
    classList: { contains: (c) => cls.split(/\s+/).includes(c), add() {}, remove() {} },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    hasAttribute: (k) => k in attrs,
    setAttribute(k, v) { attrs[k] = String(v); },
    removeAttribute(k) { delete attrs[k]; },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    getBoundingClientRect: () => ({ left: 100, top: 600, width: 600, height: 120, right: 700, bottom: 720 }),
    animate() { return { cancel() {}, finished: Promise.resolve() }; },
  });

  const cv = makeEl('div', { 'data-testid': 'conversation-view' });
  cv.animate = () => { cvAnimated += 1; return { cancel() {}, finished: Promise.resolve() }; };
  const row = makeEl('div', { 'data-testid': 'conversation-row-sidebar', 'data-selected': 'false' });
  const card = makeEl('div', {}, 'surface-composer-card');
  card.animate = () => { cardAnimated += 1; return { cancel() {}, finished: sendFinished }; };
  card.closest = (sel) => (sel === '.surface-composer-card' ? card : null);

  const doc = {
    documentElement: makeEl('html', { 'data-ag-cs-motion': 'ultra', 'data-ag-cs-perf-mode': 'balanced' }),
    body: makeEl('body'),
    hidden: false,
    querySelector: (sel) => (sel === '[data-testid="conversation-view"]' ? cv : sel === '.surface-composer-card' ? card : null),
    querySelectorAll: (sel) => (sel === '[data-testid="conversation-row-sidebar"]' ? [row] : sel === '[data-testid="conversation-view"]' ? [cv] : []),
    createElement: (t) => makeEl(t),
  };

  const { ctx } = loadModuleInSandbox('stream-choreography.js', {
    document: doc,
    performance: { now: () => 1000 },
    requestAnimationFrame: (fn) => { fn(1000); return 1; },
    cancelAnimationFrame: () => {},
  });

  const ctl = ctx.__agPrismStreamChoreography.createStreamChoreographyController({
    motionEngine: {
      spring: () => ({ finished: Promise.resolve(), cancel() {} }),
      stagger: () => ({ finished: Promise.resolve(), cancelAll() {} }),
    },
    isDestroyed: () => false,
    isMotionStandardOrUltra: () => true,
    isMotionUltra: () => true,
    isConvRunning: () => false,
    isThoughtIsolatedNode: () => false,
    isThoughtMutationRecord: () => false,
    isManagedThoughtPanel: () => false,
    setAttrIfChanged: () => {},
    runGuardedMut: (fn) => fn(),
    cloneCachedSvgElement: () => null,
    buildBrandMarkSvg: () => null,
    applySingleHostIcon: () => {},
    rippleCtl: {},
    convAuraCtl: {},
    notifyMascot: () => {},
    onComposerGeomChange: (r) => reasons.push(r),
  });

  // Viewport is missing inside cv: prepareConvSwitchExit must NOT translate cv (composer would drift!)
  ctl.prepareConvSwitchExit(row);
  assert.equal(cvAnimated, 0, 'prepareConvSwitchExit must not fall back to animating conversation-view');

  // triggerSendLaunch must notify when card animation resolves
  ctl.triggerSendLaunch(card, null);
  assert.equal(cardAnimated, 1);
  assert.equal(reasons.length, 0);
  resolveSend();
  await Promise.resolve();
  await Promise.resolve();
  assert.ok(reasons.includes('send-launch'), `expected send-launch notification, got ${JSON.stringify(reasons)}`);
});

test('B10-1: prism-rim-canvas wakes from stale >360px farAll rect on invalidateGeometry and >500ms cache expiry', () => {
  let now = 1000;
  let boxTop = 800;
  let rafCount = 0;
  let pendingRaf = null;
  const winListeners = new Map();

  const makeStyle = () => {
    const m = new Map();
    return {
      setProperty: (k, v) => m.set(k, String(v)),
      removeProperty: (k) => m.delete(k),
      getPropertyValue: (k) => m.get(k) || '',
    };
  };

  const box = {
    tagName: 'DIV',
    nodeType: 1,
    isConnected: true,
    style: makeStyle(),
    attrs: { 'data-ag-cs-prism-box': '1' },
    classList: { contains: (c) => c === 'surface-composer-card', add() {}, remove() {} },
    getAttribute(k) { return this.attrs[k] ?? null; },
    hasAttribute(k) { return k in this.attrs; },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    getBoundingClientRect: () => ({ left: 100, top: boxTop, width: 600, height: 100, right: 700, bottom: boxTop + 100 }),
  };

  const doc = {
    hidden: false,
    documentElement: {
      attrs: { 'data-ag-cs-composer': 'on', 'data-ag-cs-ambient': '100', 'data-ag-cs-motion': 'ultra' },
      getAttribute(k) { return this.attrs[k] ?? null; },
      hasAttribute(k) { return k in this.attrs; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener() {},
      removeEventListener() {},
    },
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => null,
    querySelectorAll: (sel) => (sel.includes('data-ag-cs-prism-box') ? [box] : []),
    getElementById: () => null,
    createElement: () => ({ style: makeStyle(), getContext: () => null, setAttribute() {}, remove() {} }),
  };

  const win = {
    addEventListener: (t, fn) => {
      if (!winListeners.has(t)) winListeners.set(t, new Set());
      winListeners.get(t).add(fn);
    },
    removeEventListener: (t, fn) => { winListeners.get(t)?.delete(fn); },
    dispatchEvent: (ev) => { for (const fn of winListeners.get(ev.type) || []) fn(ev); },
    getComputedStyle: () => ({ borderTopLeftRadius: '16px' }),
    devicePixelRatio: 1,
  };
  doc.defaultView = win;

  const { ctx } = loadModuleInSandbox('prism-rim-canvas.js', {
    document: doc,
    window: win,
    performance: { now: () => now },
    requestAnimationFrame: (fn) => { rafCount += 1; pendingRaf = fn; return rafCount; },
    cancelAnimationFrame: () => { pendingRaf = null; },
    getComputedStyle: win.getComputedStyle,
  });

  const ctl = ctx.__agPrismRimCanvas.createPrismRimCanvasController({
    doc,
    isDestroyed: () => false,
    isDarkTheme: () => true,
    isComposerRestyleEnabled: () => true,
    motionReduced: () => false,
    canMountRealCanvas: () => false,
    runGuardedMut: (fn) => fn(),
  });

  // Initial pointer near y=100 (>360px away from boxTop=800) -> flush caches rect at top=800, box stays unlit
  ctl.onPointerMove({ clientX: 300, clientY: 100 });
  assert.ok(pendingRaf, 'first pointer move should schedule rAF');
  const fn1 = pendingRaf; pendingRaf = null; fn1(now);

  // Pure vertical translation moves box up to top=120 without triggering ResizeObserver
  boxTop = 120;
  win.dispatchEvent({ type: 'ag-prism-composer-geom-dirty', detail: { reason: 'mascot-clearance' } });
  assert.ok(pendingRaf, 'ag-prism-composer-geom-dirty must schedule rAF wake');
  const fn2 = pendingRaf; pendingRaf = null; fn2(now + 16);
  assert.equal(box.style.getPropertyValue('--ag-py'), '-20.0px', 'box local pointer Y must reflect translated top=120');

  // markDirty() must also clear rectAt so subsequent pointer move breaks farAll deadlock without polling in steady-state idle
  boxTop = 780;
  ctl.onPointerMove({ clientX: 300, clientY: 100 });
  if (pendingRaf) { const fn3 = pendingRaf; pendingRaf = null; fn3(now + 32); }
  boxTop = 110;
  ctl.markDirty();
  ctl.onPointerMove({ clientX: 302, clientY: 120 });
  assert.ok(pendingRaf, 'markDirty must clear rectAt so pointer move wakes rAF after pure vertical translation');

  ctl.teardown();
  assert.equal(winListeners.get('ag-prism-composer-geom-dirty')?.size || 0, 0, 'teardown must remove geom-dirty listener');
});

test('B10-1: wallpaper optics-layout detects pure vertical convInputTop shifts and mica-sampler includes it in geomSig', () => {
  const layoutMod = require('../vendor/wallpaper/optics-layout.js');
  let inputTop = 640;
  const makeRectEl = (rectFn) => ({
    tagName: 'DIV',
    hidden: false,
    style: {},
    children: [],
    getBoundingClientRect: rectFn,
  });
  const convView = makeRectEl(() => ({ left: 260, top: 60, width: 1100, height: 820, right: 1360, bottom: 880 }));
  const convInput = makeRectEl(() => ({ left: 320, top: inputTop, width: 760, height: 112, right: 1080, bottom: inputTop + 112 }));
  const doc = {
    documentElement: { getAttribute: () => '' },
    querySelector: (sel) => {
      if (sel === '[data-testid="conversation-view"]') return convView;
      if (sel === '[data-testid="agent-input-box"]') return convInput;
      return null;
    },
  };
  const win = { innerWidth: 1440, innerHeight: 900, location: { pathname: '/c/abc' } };

  const m1 = layoutMod.measureLayoutMetrics(doc, win);
  assert.equal(m1.convInputTop, 640);
  assert.equal(m1.convInputHeight, 112);

  inputTop = 588; // pure vertical shift (-52px), identical width/height/viewport
  const m2 = layoutMod.measureLayoutMetrics(doc, win, { prevMetrics: m1 });
  assert.equal(m2.convInputTop, 588);
  assert.equal(layoutMod.haveLayoutMetricsChanged(m1, m2), true, 'pure vertical composer shift must mark layout metrics changed');
  assert.equal(m2._changed, true);

  const micaSrc = fs.readFileSync(path.join(ROOT, 'vendor/wallpaper/mica-sampler.js'), 'utf8');
  assert.match(micaSrc, /readGeomSig/, 'mica-sampler must include convInputTop/convInputHeight via readGeomSig');
});

test('B10-1: crystal-prism-core and holiday-snow-enhancer subscribe and clean up ag-prism-composer-geom-dirty', () => {
  const crystalSrc = fs.readFileSync(path.join(ROOT, 'crystal-prism-core.js'), 'utf8');
  assert.match(crystalSrc, /ag-prism-composer-geom-dirty/);
  assert.match(crystalSrc, /invalidateGeometry/);
  const snowSrc = fs.readFileSync(path.join(ROOT, 'src/runtime/holiday-snow-enhancer.js'), 'utf8');
  assert.match(snowSrc, /ag-prism-composer-geom-dirty/);
  assert.ok(snowSrc.split(/\r?\n/).length <= 800, 'holiday-snow-enhancer.js must stay <= 800 lines');
});

test('Issue #516: flattened style.css pins conversation-view & tiling-pane="top" and guards compWrap overflow', () => {
  const cssPack = require(path.join(ROOT, 'src/compiler/css-pack.cjs'));
  const cssFlatten = require(path.join(ROOT, 'src/compiler/css-flatten.cjs'));
  const rawCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const flatCss = cssPack.minifyCss(cssFlatten.flattenNestedCss(cssPack.minifyCss(rawCss)));

  assert.match(
    flatCss,
    /html\[data-ag-cs-style\] \[data-testid="conversation-view"\]\{[^}]*overflow:hidden!important;overscroll-behavior:none!important/,
    'flattened style.css must lock conversation-view overflow:hidden!important and overscroll-behavior:none!important'
  );
  assert.match(
    flatCss,
    /\[data-tiling-pane="top"\]\{[^}]*overflow:hidden!important/,
    'flattened style.css must set overflow:hidden!important on [data-tiling-pane="top"]'
  );
  assert.match(
    flatCss,
    /\[data-testid="conversation-view"\]>div\.self-stretch\.min-h-0\{[^}]*flex:1 1 0%!important;min-height:0!important;overflow:hidden!important/,
    'flattened style.css must enforce flex:1 1 0%!important;min-height:0!important;overflow:hidden!important on >div.self-stretch.min-h-0'
  );
  assert.match(
    flatCss,
    /\[data-ag-cs-comp-overflow="1"\]\{max-height:min\(58vh,calc\(100% - 96px\)\)!important;overflow-y:auto!important;overscroll-behavior-y:contain!important\}/,
    'flattened style.css must cap overflowing compWrap via [data-ag-cs-comp-overflow="1"]'
  );
});

test('Issue #516: ui-runtime.js resets outer scrollTop !== 0 without touching autoscroll-viewport and toggles data-ag-cs-comp-overflow', () => {
  const docListeners = new Map();
  const makeNode = (tag, attrs = {}, cls = '') => {
    const attrMap = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      isConnected: true,
      parentElement: null,
      parentNode: null,
      children,
      childNodes: children,
      scrollTop: 0,
      clientHeight: 0,
      scrollHeight: 0,
      className: cls,
      style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
      classList: {
        contains: (c) => el.className.split(/\s+/).filter(Boolean).includes(c),
        add(...cs) { el.className = [...new Set([...el.className.split(/\s+/).filter(Boolean), ...cs])].join(' '); },
        remove(...cs) { el.className = el.className.split(/\s+/).filter((x) => x && !cs.includes(x)).join(' '); },
      },
      get firstElementChild() { return children[0] || null; },
      get firstChild() { return children[0] || null; },
      appendChild(c) { c.parentElement = el; c.parentNode = el; children.push(c); return c; },
      remove() {
        if (el.parentElement) {
          const i = el.parentElement.children.indexOf(el);
          if (i >= 0) el.parentElement.children.splice(i, 1);
        }
        el.isConnected = false;
      },
      getAttribute: (k) => (attrMap.has(k) ? attrMap.get(k) : null),
      hasAttribute: (k) => attrMap.has(k),
      setAttribute: (k, v) => attrMap.set(k, String(v)),
      removeAttribute: (k) => attrMap.delete(k),
      contains: (other) => {
        for (let cur = other; cur; cur = cur.parentElement) if (cur === el) return true;
        return false;
      },
      matches: (sel) => sel.split(',').some((raw) => {
        const s = raw.trim();
        const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(s);
        if (m) return m[2] === undefined ? el.hasAttribute(m[1]) : el.getAttribute(m[1]) === m[2];
        if (s.startsWith('.')) return el.classList.contains(s.slice(1));
        return false;
      }),
      closest: (sel) => {
        for (let cur = el; cur; cur = cur.parentElement) if (cur.matches(sel)) return cur;
        return null;
      },
      querySelectorAll: (sel) => {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); }
        };
        walk(el);
        return out;
      },
      querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: el.clientHeight || 600, right: 800, bottom: el.clientHeight || 600 }),
    };
    return el;
  };

  const html = makeNode('html');
  const body = makeNode('body');
  html.appendChild(body);
  const topPane = makeNode('div', { 'data-tiling-pane': 'top' });
  const convView = makeNode('div', { 'data-testid': 'conversation-view', 'data-cascade-id': 'cid-516' });
  const stage = makeNode('div', {}, 'relative self-stretch min-h-0');
  const vp = makeNode('div', { 'data-testid': 'autoscroll-viewport' });
  const compWrap = makeNode('div', {}, 'relative w-full flex-shrink-0');
  const inputBox = makeNode('div', { 'data-testid': 'agent-input-box' });
  const compCard = makeNode('div', {}, 'surface-composer-card');
  inputBox.appendChild(compCard);
  compWrap.appendChild(inputBox);
  stage.appendChild(vp);
  convView.appendChild(stage);
  convView.appendChild(compWrap);
  topPane.appendChild(convView);
  body.appendChild(topPane);

  convView.clientHeight = 700;
  convView.scrollHeight = 700;
  compWrap.scrollHeight = 140;
  vp.scrollTop = 320;
  convView.scrollTop = 180;
  topPane.scrollTop = 90;

  const doc = {
    documentElement: html,
    body,
    hidden: false,
    hasFocus: () => true,
    createElement: (t) => makeNode(t),
    getElementById: () => null,
    getElementsByClassName: (cls) => body.querySelectorAll(`.${cls}`),
    querySelector: (sel) => html.querySelector(sel),
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    addEventListener(type, fn, opts) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push({ fn, opts });
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type);
      if (list) docListeners.set(type, list.filter((x) => x.fn !== fn));
    },
  };

  const { exports: uiMain, ctx } = loadModuleInSandbox('ui-runtime.js', {
    document: doc,
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    setInterval: () => 1,
    clearInterval: () => {},
    JSON,
    RegExp,
  });

  uiMain({ motionLevel: 'standard', homeLayout: 'off', telemetryModule: 'off' });

  // 1) Initial sync pins outer scrollTop to 0 without disturbing autoscroll-viewport, and leaves short compWrap unstamped
  assert.equal(convView.scrollTop, 0, 'conversation-view scrollTop must reset to 0 on sync');
  assert.equal(topPane.scrollTop, 0, 'tiling-pane="top" scrollTop must reset to 0 on sync');
  assert.equal(vp.scrollTop, 320, 'autoscroll-viewport scrollTop must remain untouched');
  assert.equal(compWrap.hasAttribute('data-ag-cs-comp-overflow'), false, 'short compWrap must not receive overflow clip attr');

  // 2) Passive capture scroll listener resets outer scrollTop !== 0 immediately without touching autoscroll-viewport
  const scrollEntry = (docListeners.get('scroll') || []).find((x) => x.opts?.capture && x.opts?.passive);
  assert.ok(scrollEntry, 'ui-runtime must register a capture+passive scroll pin listener in DOC_LISTENERS');
  convView.scrollTop = 140;
  topPane.scrollTop = 64;
  vp.scrollTop = 410;
  scrollEntry.fn({ target: convView });
  scrollEntry.fn({ target: topPane });
  scrollEntry.fn({ target: vp });
  assert.equal(convView.scrollTop, 0);
  assert.equal(topPane.scrollTop, 0);
  assert.equal(vp.scrollTop, 410, 'scroll pin guard must never reset autoscroll-viewport');

  // 3) Tall compWrap (> 62% of cvH) stamps data-ag-cs-comp-overflow="1", then clears when shrunk or destroyed
  compWrap.scrollHeight = 500;
  ctx.window.__agPrism.sync();
  assert.equal(compWrap.getAttribute('data-ag-cs-comp-overflow'), '1', 'tall compWrap must stamp data-ag-cs-comp-overflow="1"');

  compWrap.scrollHeight = 140;
  ctx.window.__agPrism.sync();
  assert.equal(compWrap.hasAttribute('data-ag-cs-comp-overflow'), false, 'shrunk compWrap must remove data-ag-cs-comp-overflow');

  compWrap.scrollHeight = 500;
  ctx.window.__agPrism.sync();
  assert.equal(compWrap.getAttribute('data-ag-cs-comp-overflow'), '1');
  ctx.window.__agPrism.destroy();
  assert.equal(compWrap.hasAttribute('data-ag-cs-comp-overflow'), false, 'teardownCore must remove data-ag-cs-comp-overflow');
});
