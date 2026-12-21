import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const BOREALIS_SRC_DIR = process.env.PRISM_BOREALIS_SRC_DIR || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../prism-borealis-console/prism-dlc');
const HAS_BOREALIS_SRC = existsSync(path.join(BOREALIS_SRC_DIR, 'borealis-client.js'));
if (process.env.PRISM_BOREALIS_SRC_DIR) {
  assert.ok(HAS_BOREALIS_SRC, 'PRISM_BOREALIS_SRC_DIR must point to the Borealis prism-dlc sources');
}
const bUrl = (rel) => path.join(BOREALIS_SRC_DIR, ...rel.split('/'));
import { runInNewContext } from 'node:vm';

function load(name, window) {
  const file = bUrl('borealis-' + name + '.js');
  runInNewContext(readFileSync(file, 'utf8'), { window, document: window.document });
  return window.__agPrismBorealisModules;
}

test('Borealis config sync reuses unchanged CSS and refreshes ambient state once', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  let css = 'body{}', writes = 0, syncs = 0;
  const style = { get textContent() { return css; }, set textContent(v) { writes++; css = v; }, remove() {} };
  const attrs = new Map();
  const document = {
    documentElement: {
      setAttribute: (k, v) => attrs.set(k, v), getAttribute: k => attrs.get(k),
      removeAttribute: k => attrs.delete(k),
    },
    body: {}, getElementById: id => id === 'ag-prism-theme-pack-css' ? style : null,
  };
  const ambientStage = { create: () => ({ sync() { syncs++; } }) };
  const win = { document, __agPrismBorealisModules: { ambientStage } };
  load('client', win);
  const api = win.__agPrismThemePack;
  api.syncConfig({ cssText: css, themeOverride: 'dark' });
  api.syncConfig({ cssText: css, themeOverride: 'light' });
  assert.equal(writes, 0);
  assert.equal(syncs, 2);
  api.syncConfig({ cssText: 'body{color:red}' });
  assert.equal(writes, 1);
  api.destroy();
});

test('Borealis privacy settings mask identity even if a stale switch is unchecked', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const userStatus = { name: 'Sample', email: 'sample@example.invalid', avatarUrl: 'https://example.invalid/photo' };
  const state = { userStatus };
  const store = { getState: () => state };
  const fiber = { __reactFiber$test: { memoizedProps: { store } } };
  const toggle = { getAttribute: key => key === 'aria-label' ? 'Hide name and email' : null };
  const document = { querySelectorAll: () => [fiber], querySelector: () => ({ querySelectorAll: () => [toggle] }) };
  const { userProfile } = load('user-profile', { document });
  for (const key of ['preferences', 'settings', 'userStatus']) {
    state[key] ??= {};
    state[key].hideNameAndEmail = true;
    const profile = userProfile.getProfile(document);
    assert.equal(profile.privacyHidden, true);
    for (const field of ['name', 'email', 'avatarUrl', 'effectiveAvatarUrl']) assert.equal(profile[field], '');
    state[key].hideNameAndEmail = false;
    assert.equal(userProfile.getProfile(document).effectiveAvatarUrl, userStatus.avatarUrl);
  }
});

test('Home width changes stay local and restore the titlebar on teardown', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const writes = [];
  const top = { style: { removeProperty(k) { writes.push([top, k]); } } };
  const u = { ga: () => null, sa() {}, ra() {}, sp: (...args) => writes.push(args) };
  const win = { __agPrismBorealisModules: { homeHelpers: { u } } };
  const { homeTheater } = load('home-theater', win);
  const ui = { railTop: top }, doc = { documentElement: {} };
  for (const w of [264, 264, 56]) homeTheater.syncRailWidth(doc, ui, w);
  homeTheater.clearHomeAuxDom(ui);
  assert.deepEqual(writes.map(x => x[2]), ['264px', '56px', undefined]);
  assert.ok(writes.every(([node, k]) => node === top && k === '--ag-br-home-rail-w'));
});

test('Ambient stage uses zero ResizeObserver and zero canvas dimension resets', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  let reads = 0, roObserved = 0;
  const writes = [];
  const view = {
    getBoundingClientRect() { reads++; return { width: 800, height: 600 }; },
    insertBefore(el) { this.firstChild = el; el.parentNode = this; el.isConnected = true; },
  };
  const mkNode = () => {
    const node = { style: { setProperty() {} }, appendChild() {}, setAttribute() {}, removeAttribute() {}, getContext: () => null, remove() { this.isConnected = false; } };
    for (const axis of ['width', 'height']) {
      let value;
      Object.defineProperty(node, axis, {
        get: () => value, set(v) { writes.push(axis); value = v; },
      });
    }
    return node;
  };
  const document = {
    documentElement: {}, body: {},
    querySelector: s => s === '[data-testid="conversation-view"]' ? view : null,
    createElement: mkNode,
    createElementNS: mkNode,
  };
  const win = { document, ResizeObserver: class {
    observe() { roObserved++; }
    disconnect() {}
  } };
  const { ambientStage } = load('ambient-stage', win);
  const stage = ambientStage.create({ doc: document, root: win });
  stage.sync();
  assert.equal(roObserved, 0);
  assert.equal(reads, 0);
  assert.deepEqual(writes, []);
  assert.equal(stage.getState().ambientCanvasCount, 1);
  assert.equal(stage.getState().dotEngine, '2d-capsule-field');
  assert.equal(stage.getState().webgl2CanvasCount, 0);
  assert.equal(stage.getState().dotsRafActive, false);
  stage.destroy();
  assert.equal(stage.getState().mounted, false);
});

test('Ch30 coalesces intact boot and theme echoes while recovering missing markers', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, async () => {
  const attrs = new Map(), style = { textContent: 'body{}', remove() {} };
  const document = {
    documentElement: {
      setAttribute: (k,v) => attrs.set(k,v), getAttribute: k => attrs.get(k),
      removeAttribute: k => attrs.delete(k),
    },
    body: {}, getElementById: k => k === 'ag-prism-theme-pack-css' ? style : null,
  };
  const win = { document };
  load('client', win);
  const api = win.__agPrismThemePack;
  const cfg = { themeId: 'borealis', themeOverride: 'dark', motionLevel: 'ultra' };
  const scans = () => api.getDebugState().routeTelemetry.fullScans;
  api.init(cfg);
  api.sync({ ...cfg, cssText: style.textContent });
  assert.equal(scans(), 1);
  api.init(cfg);
  api.sync({ ...cfg, themeOverride: 'light', cssText: style.textContent });
  assert.equal(scans(), 3);
  assert.equal(api.getDebugState().polarity, 'light');
  api.init(cfg);
  await Promise.resolve();
  api.sync({ ...cfg, cssText: style.textContent });
  assert.equal(scans(), 4);
  attrs.delete('data-ag-borealis-motion');
  api.syncConfig({ ...cfg, cssText: style.textContent });
  assert.equal(scans(), 5);
  assert.equal(attrs.get('data-ag-borealis-motion'), 'ultra');
  api.init(cfg);
  api.sync({ ...cfg, cssText: 'body{color:red}' });
  assert.equal(style.textContent, 'body{color:red}');
  api.destroy();
  assert.equal(api.sync(cfg).ok, false);
});

test('Home applies a simultaneous studio and polarity update without an intermediate skin', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const skins = [];
  const homeHelpers = {
    PRESET_SPECS: { terracotta: {}, deep_night: {} },
    u: { T: k => k, ga: () => null, ra() {} },
    resolveStudio: (id, pol) => ({ defaultSkin: id + '-' + pol }),
  };
  const homeTheater = { writeSavedSkin: x => skins.push(x), HOME_ATTRS: [] };
  const win = { __agPrismBorealisModules: { homeHelpers, homeTheater } };
  const { homeStage } = load('home-stage', win);
  const stage = homeStage.createHomeStageController({ documentElement: {} });
  stage.syncStudio('dark', 'deep_night');
  stage.syncStudio('dark', 'deep_night');
  stage.syncStudio('light', 'terracotta');
  assert.deepEqual(skins, ['deep_night-dark', 'terracotta-light']);
  stage.destroy();
});

test('Borealis coalesces pointer bursts and cancels the pending frame on teardown', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const frames = new Map(), listeners = new Map();
  let reads = 0, id = 0;
  const view = {
    getBoundingClientRect() { reads++; return { width: 800, height: 600, left: 2, top: 3 }; },
    insertBefore(el) { this.firstChild = el; el.parentNode = this; },
    addEventListener(k, fn) { listeners.set(k, fn); },
    removeEventListener(k) { listeners.delete(k); },
  };
  const document = {
    documentElement: {}, body: {},
    querySelector: s => s === '[data-testid="conversation-view"]' ? view : null,
    createElement: () => ({ style: {}, appendChild() {}, getContext: () => null, remove() {} }),
  };
  const win = {
    document,
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame(n) { frames.delete(n); },
  };
  const stage = load('ambient-stage', win).ambientStage.create({ doc: document, root: win });
  stage.sync({ polarity: 'dark', motionLevel: 'ultra' });
  reads = 0;
  for (let n = 0; n < 100; n++) listeners.get('pointermove')({ clientX: n, clientY: n });
  assert.equal(reads, 0);
  assert.equal(frames.size, 1);
  const next = frames.get(id);
  frames.delete(id);
  next(16);
  assert.equal(reads, 1);
  stage.destroy();
  assert.equal(frames.size, 0);
  assert.equal(listeners.size, 0);
});

test('Home bloom reuses its first clip and preserves duration after a delayed frame', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  let frame, reads = 0;
  const rail = { getBoundingClientRect() { reads++; return { width: 264, right: 264 }; } };
  const document = {
    documentElement: {}, body: { appendChild(el) { el.isConnected = true; } },
    createElement: () => ({ ownerDocument: document, style: {} }),
    querySelector: sel => sel.includes('sidebar-split') && sel.includes('first-child') ? rail : null,
  };
  const win = {
    document, performance: { now: () => 0 },
    requestAnimationFrame(fn) { frame = fn; return 1; },
    cancelAnimationFrame() { frame = null; },
  };
  const { homeSurge } = load('home-popovers', win);
  assert.equal(homeSurge.playReturnBloom('deep_night'), true);
  assert.equal(reads, 1);
  frame(700);
  assert.equal(homeSurge.isActive(), true);
  frame(1139);
  assert.equal(homeSurge.isActive(), true);
  frame(1140);
  assert.equal(homeSurge.isActive(), false);
  homeSurge.triggerSendBreakthrough(20, 40, 'deep_night');
  frame(700);
  assert.equal(homeSurge.isActive(), false, 'the send transition keeps its original clock');
});

test('Home visibility probe restores a hidden keep-alive route before returning', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const attrs = new Map();
  const document = {
    documentElement: {
      setAttribute(k, v) { attrs.set(k, v); },
      getAttribute(k) { return attrs.get(k); },
      removeAttribute(k) { attrs.delete(k); },
    },
    body: {}, querySelector: sel => sel === '.agy-home' ? home : null,
  };
  const home = {};
  const win = { document, location: { pathname: '/' } };
  const mods = load('home-popovers', win);
  mods.homeTheater = {
    isHomeVis() {
      assert.equal(attrs.get('data-ag-borealis-home-active'), '1');
      return false;
    },
  };
  const stage = load('home-stage', win).homeStage.createHomeStageController(document);
  stage.syncVisibility();
  assert.equal(attrs.has('data-ag-borealis-home-active'), false);
  assert.equal(stage.isHomeVisible(), false);
  stage.destroy();
});

test('Replacing Home and conversation in one DOM mutation switches both effect controllers', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  let deliver, home = true;
  const synced = [], ambient = [], attrs = new Map();
  const homeNode = { nodeType: 1, matches: selector => selector === '.agy-home' };
  const conversation = { nodeType: 1, matches: selector => selector === '[data-testid="conversation-view"]' };
  const container = { nodeType: 1, closest: () => null };
  const document = {
    documentElement: {
      getAttribute: k => attrs.get(k), setAttribute: (k, v) => attrs.set(k, v),
      removeAttribute: k => attrs.delete(k),
    },
    body: {}, getElementById: () => ({ textContent: '', remove() {} }),
    querySelector: s => s === '.agy-home' && home ? homeNode : null,
  };
  const win = {
    document,
    MutationObserver: class {
      constructor(cb) { deliver = cb; }
      observe() {}
      disconnect() {}
    },
    __agPrismBorealisModules: {
      homeStage: { createHomeStageController: () => ({ syncVisibility() {} }) },
      createWorkspaceFxController: () => ({ sync() { synced.push(home); } }),
      ambientStage: { create: () => ({ sync() { ambient.push(home); } }) },
    },
  };
  load('client', win);
  const api = win.__agPrismThemePack;
  api.init({ themeId: 'borealis' });
  for (const next of [false, true, false]) {
    home = next;
    deliver([{ type: 'childList', target: container,
      addedNodes: [home ? homeNode : conversation], removedNodes: [home ? conversation : homeNode] }]);
  }
  assert.deepEqual(synced, [true, false, true, false]);
  container.closest = s => s.includes('aux-pane-split') ? container : null;
  home = true;
  deliver([{ type: 'childList', target: container, addedNodes: [homeNode], removedNodes: [conversation] }]);
  assert.deepEqual(synced, [true, false, true, false, true], 'split pane ancestry must not mask the Home route');
  assert.deepEqual(ambient, synced);
  assert.equal(api.getDebugState().routeTelemetry.fullScans, 1);
  api.destroy();
});

test('Pending route scans wait through sidebar drag, navigation, and a theme reveal', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  let deliver, beginRoute, dragging = false, clock = 1000, id = 0;
  const timers = new Map(), listeners = new Map(), attrs = new Map(), scopes = [];
  const tick = ms => {
    const end = clock + ms;
    for (;;) {
      const next = [...timers].filter(([, t]) => t.at <= end).sort(([, a], [, b]) => a.at - b.at)[0];
      if (!next) break;
      const [key, timer] = next;
      clock = timer.at;
      timers.delete(key);
      timer.fn();
    }
    clock = end;
  };
  const addListener = (type, fn) => listeners.set(type, fn);
  const win = {
    document: {
      documentElement: {
        nodeType: 1,
        getAttribute: key => attrs.get(key),
        setAttribute: (key, value) => attrs.set(key, value),
        removeAttribute: key => attrs.delete(key),
      },
      body: {}, getElementById: () => ({ textContent: '', remove() {} }),
    },
    MutationObserver: class {
      constructor(cb) { deliver = cb; }
      observe() {}
      disconnect() {}
    },
    addEventListener: addListener,
    removeEventListener: type => listeners.delete(type),
    setTimeout(fn, delay) { timers.set(++id, { fn, at: clock + delay }); return id; },
    clearTimeout: key => timers.delete(key),
    requestAnimationFrame(fn) { return this.setTimeout(fn, 16); },
    cancelAnimationFrame: key => timers.delete(key),
    __agPrismBorealisModules: {
      createBusRouter(_doc, opts) { beginRoute = opts.onRouteTransitionStart; return { isDragResizing: () => dragging }; },
      createIconKitController: () => ({ sync: (_polarity, scope) => scopes.push(scope) }),
    },
  };
  const source = readFileSync(bUrl('borealis-client.js'), 'utf8');
  runInNewContext(source, { window: win, Date: class extends Date { static now() { return clock; } } });
  const api = win.__agPrismThemePack;
  api.init({ themeOverride: 'dark' });
  scopes.length = 0;
  const conversation = () => ({ nodeType: 1, closest(s) { return s.includes('conversation-view') ? this : null; } });
  const update = target => ({ type: 'attributes', target, attributeName: 'data-state' });

  const cv = conversation();
  deliver([update(cv)]);
  beginRoute(240);
  tick(100);
  assert.deepEqual(scopes, [], 'a timer queued before navigation must not scan mid-transition');
  tick(160);
  assert.deepEqual(scopes.splice(0), [cv]);

  const rightPane = {
    nodeType: 1, closest(s) { return s.includes('overview-panel') ? this : null; },
  };
  deliver([{ type: 'childList', target: rightPane, addedNodes: [{ nodeType: 1 }] }]);
  dragging = true;
  tick(100);
  assert.deepEqual(scopes, [], 'the fast frame and scan queued before dragging must both wait');
  dragging = false;
  listeners.get('ag-br:drag-end')();
  tick(100);
  assert.deepEqual(scopes.splice(0), [rightPane], 'the right pane is scanned once at drag end');

  const fourScopes = [cv, conversation(), conversation(), conversation()];
  deliver(fourScopes.map(update).concat(update(cv)));
  listeners.get('ag-br:vt-pause')();
  listeners.get('ag-prism-theme-switch')({ detail: { resolvedTheme: 'light', deferHeavy: true } });
  assert.equal(attrs.get('data-ag-borealis-polarity'), 'light', 'new polarity is visible to the transition immediately');
  tick(500);
  assert.deepEqual(scopes, [], 'a timer queued before a reveal must wait for resume');
  listeners.get('ag-br:vt-resume')();
  tick(100);
  assert.equal(scopes.shift(), undefined, 'polarity refresh runs after resume');
  assert.deepEqual(scopes.splice(0), fourScopes, 'repeated scopes do not trigger a whole-document scan');
  assert.equal(api.getDebugState().routeTelemetry.fullScans, 1);

  deliver([update(cv)]);
  listeners.get('ag-br:vt-pause')();
  api.destroy();
  tick(2500);
  assert.deepEqual(scopes, []);
  assert.equal(timers.size, 0);
});

test('Confirmed conversation and Home routes start before a queued document scan', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const attrs = new Map(), frames = new Map(), timers = new Map();
  const stages = [], animations = [], sheets = [], headings = [];
  let id = 0, deliver, beginRoute, scanned = 0, hasViewport = true;
  const cv = {
    nodeType: 1, isConnected: true, cid: 'a',
    matches: s => s.includes('conversation-view'),
    closest: s => s.includes('conversation-view') ? cv : null,
    getAttribute: key => key === 'data-cascade-id' ? cv.cid : null,
    querySelector: s => hasViewport && s.includes('autoscroll-viewport') ? viewport : null,
  };
  const makeAnimation = (target, keyframes, opts) => {
    const event = { target, first: keyframes[0].transform, duration: opts.duration, cancelled: false };
    animations.push(event);
    return { cancel() { event.cancelled = true; } };
  };
  const viewport = {
    nodeType: 1,
    matches: s => s.includes('autoscroll-viewport'),
    animate: (k, o) => makeAnimation('viewport', k, o),
  };
  const home = {
    nodeType: 1, hidden: true,
    matches: s => s.includes('.agy-home'), closest: s => s.includes('.agy-home') ? home : null,
    animate: (k, o) => makeAnimation('home', k, o),
  };
  cv.animate = (k, o) => makeAnimation('conversation', k, o);
  const document = {
    documentElement: {
      nodeType: 1,
      getAttribute: key => attrs.get(key),
      setAttribute: (key, value) => attrs.set(key, value),
      removeAttribute: key => attrs.delete(key),
    },
    querySelector: s => s === '.agy-home' ? home : s.includes('conversation-view') ? cv : null,
    querySelectorAll: () => [],
    body: { nodeType: 1 }, getElementById: () => ({ textContent: '', remove() {} }),
  };
  const win = {
    document,
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(_target, options) { if (options.attributes) deliver = this.fn; }
      disconnect() {}
    },
    requestAnimationFrame(fn) { frames.set(++id, fn); return id; },
    cancelAnimationFrame: n => frames.delete(n),
    setTimeout(fn, ms) { timers.set(++id, [fn, ms]); return id; },
    clearTimeout: n => timers.delete(n),
  };
  const mods = load('workspace-fx', win);
  mods.createBusRouter = (_doc, opts) => {
    beginRoute = opts.onRouteTransitionStart;
    return { syncRouteSheets(inHome) { sheets.push(inHome); } };
  };
  mods.createConversationFxController = () => ({ sync() { scanned++; } });
  mods.createSessionMastheadController = () => ({ sync(_pol, _susp, opts) { headings.push(!!opts?.headerOnly); } });
  mods.homeSurge = { playReturnBloom() { stages.push('bloom'); }, playNavSlide() { stages.push('slide'); } };
  load('client', win);
  const api = win.__agPrismThemePack;
  api.init({ themeOverride: 'dark' });
  const change = (target, attributeName) => deliver([{ type: 'attributes', target, attributeName }]);
  const step = () => {
    const batch = [...frames.values()]; frames.clear();
    for (const fn of batch) fn();
  };
  beginRoute(240);
  cv.cid = 'b';
  change(cv, 'data-cascade-id');
  assert.equal(api.getDebugState().workspaceFx.lastTransitionMode, 'thread-swap');
  assert.deepEqual(sheets, [false]);
  assert.equal(scanned, 1, 'same-node conversation changes do not need a heavy scan before entering');
  assert.deepEqual(headings, [false, true], 'the visible title is prepared without decorating the conversation history');
  step(); step();
  assert.deepEqual(animations.map(({ target, duration }) => [target, duration]), [['viewport', 160]]);

  home.hidden = false;
  change(home, 'hidden');
  assert.deepEqual(sheets, [false, true]);
  assert.deepEqual(stages, [], 'Home bloom waits until a frame after the route has committed');
  assert.equal(animations[0].cancelled, true, 'only the previous Borealis route animation is cancelled');
  step();
  home.hidden = true;
  change(home, 'hidden');
  step(); step();
  assert.deepEqual(stages, ['slide'], 'rapid reversal cancels the stale Home bloom');
  assert.deepEqual(sheets, [false, true, false]);
  assert.equal(animations.at(-1).target, 'conversation');
  assert.equal(animations.at(-1).duration, 220);

  home.hidden = false;
  change(home, 'hidden');
  step(); step();
  assert.equal(animations.at(-1).target, 'home');
  assert.equal(animations.at(-1).duration, 220);
  assert.deepEqual(stages, ['slide', 'bloom']);

  hasViewport = false;
  home.hidden = true;
  change(home, 'hidden');
  step(); step();
  assert.equal(api.getDebugState().workspaceFx.lastViewKey, 'home', 'wait for the viewport before starting a conversation animation');
  assert.equal(animations.at(-1).cancelled, true);
  hasViewport = true;
  deliver([{ type: 'childList', target: cv, addedNodes: [viewport] }]);
  step(); step();
  assert.equal(animations.at(-1).target, 'conversation', 'a late viewport starts the route without waiting for the scan');
  assert.deepEqual(stages, ['slide', 'bloom', 'slide']);
  api.destroy();
  assert.equal(timers.size, 0);
  assert.equal(frames.size, 0);
});

test('A quick Home reversal cancels only the return bloom and preserves actual sends', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  for (const mode of ['return', 'send']) {
    let home = true, cleared = 0;
    const homeSurge = { getDebugState: () => ({ active: true, mode }), clear() { cleared++; } };
    const document = {
      documentElement: {},
      querySelector: s => (home ? s === '.agy-home' : s === '[data-testid="conversation-view"]') ? {} : null,
      querySelectorAll: () => [],
    };
    const win = { document, __agPrismBorealisModules: { homeSurge } };
    const fx = load('workspace-fx', win).createWorkspaceFxController();
    home = false;
    fx.sync();
    assert.equal(fx.getDebugState().lastTransitionMode, mode === 'send' ? 'breakthrough' : 'thread-enter');
    assert.equal(cleared, mode === 'return' ? 1 : 0);
    fx.destroy();
  }
});

test('Borealis batches passive card measurements, skips the hidden auxiliary pane and disconnects', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  let callback, bodyChanges, ghostQueries = 0, disconnected = false, reads = 0, styled = 0;
  const pending = new Set();
  class Observer {
    constructor(fn) { callback = fn; }
    observe(el) { pending.add(el); }
    unobserve(el) { pending.delete(el); }
    disconnect() { disconnected = true; pending.clear(); }
  }
  let closed = false, cloned = 0;
  const card = {
    nodeType: 1, getBoundingClientRect() { reads++; },
    closest: s => closed && s.includes('aux-pane-split') ? {} : null,
    cloneNode() { cloned++; return null; },
  };
  const hidden = { ...card, closest: s => s.includes('aux-pane-split') ? {} : null };
  const document = {
    body: { querySelectorAll: () => [] }, documentElement: {}, querySelector: () => null,
    querySelectorAll: s => s.includes('queued-messages-card') ? [card, hidden] : [],
  };
  const win = {
    document, IntersectionObserver: Observer, getComputedStyle() { styled++; return {}; },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(target) { if (target === document.body) bodyChanges = this.fn; }
      disconnect() {}
    },
  };
  const fx = load('workspace-fx', win).createWorkspaceFxController();
  const removedHome = { nodeType: 1, querySelectorAll() { ghostQueries++; return []; } };
  bodyChanges([{ removedNodes: [removedHome] }]);
  assert.equal(ghostQueries, 0, 'detaching a Home tree with no captured cards needs no ghost lookup');
  fx.sync();
  fx.sync();
  assert.equal(reads, 0);
  assert.deepEqual([...pending], [card]);
  const entries = [{ target: card, boundingClientRect: { left: 0, top: 0, width: 200, height: 56 } }];
  callback(entries);
  assert.equal(pending.size, 0);
  assert.equal(styled, 1);
  assert.equal(reads, 0);
  bodyChanges([{ removedNodes: [removedHome] }]);
  assert.equal(ghostQueries, 1, 'tracked cards still get checked in detached trees');
  fx.sync();
  closed = true;
  callback(entries);
  card.isConnected = false;
  fx.sync();
  assert.equal(cloned, 0, 'closing before delivery must invalidate the prior visible snapshot');
  card.isConnected = true;
  closed = false;
  fx.sync();
  assert.deepEqual([...pending], [card]);
  fx.destroy();
  callback(entries);
  assert.equal(styled, 1);
  assert.equal(disconnected, true);
  assert.equal(pending.size, 0);
});

test('Ambient stage uses zero WebGL2/2D canvases and switches cleanly to SVG/CSS GPU waves', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  let contexts = 0, frames = 0;
  const view = {
    getBoundingClientRect: () => ({ width: 800, height: 600 }),
    insertBefore(node) { this.firstChild = node; node.parentNode = this; node.isConnected = true; },
  };
  const mkMock = () => ({
    style: { setProperty() {} },
    className: '',
    setAttribute() {},
    removeAttribute() {},
    appendChild() {},
    remove() { this.isConnected = false; },
    getContext() { contexts++; return {}; },
  });
  const document = {
    documentElement: {}, body: {},
    querySelector: s => s === '[data-testid="conversation-view"]' ? view : null,
    createElement: mkMock,
    createElementNS: mkMock,
  };
  const win = { document, requestAnimationFrame: () => ++frames, cancelAnimationFrame() {} };
  const stage = load('ambient-stage', win).ambientStage.create({ doc: document, root: win });
  stage.sync({ polarity: 'dark' });
  document.hidden = true;
  stage.setRunning(true);
  assert.equal(contexts, 0);
  assert.equal(stage.getState().waveRafActive, false);
  const framesWhileHidden = frames;
  stage.sync({ polarity: 'dark' });
  assert.equal(frames, framesWhileHidden);
  document.hidden = false;
  stage.sync();
  assert.equal(stage.getState().fluidEngine, 'svg-css-gpu');
  assert.equal(stage.getState().dotEngine, '2d-capsule-field');
  assert.equal(stage.getState().ambientCanvasCount, 1);
  assert.equal(stage.getState().webgl2CanvasCount, 0);
  assert.equal(stage.getState().active, true);
  assert.equal(stage.getState().waveRafActive, true);
  stage.setRunning(false);
  stage.setRunning(true);
  assert.equal(contexts, 0);
  stage.sync({ motionLevel: 'standard' });
  assert.equal(stage.getState().waveRafActive, false);
  stage.destroy();
  assert.equal(stage.getState().active, false);
  assert.equal(stage.getState().waveRafActive, false);
});

test('Closed Home panels keep quota data live without measuring or rebuilding the overview', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  let reads = 0, overviewQueries = 0, pct = 75;
  const overview = {
    querySelectorAll() { overviewQueries++; return []; },
    querySelector: () => null,
  };
  const hostEl = {
    getBoundingClientRect() { reads++; return { left: 64, width: 960 }; },
    querySelector(s) {
      if (s.endsWith('.is-quotas')) return { style: {} };
      if (s.endsWith('.is-overview')) return Object.assign(overview, { style: {} });
      return null;
    },
  };
  const win = {
    document: { documentElement: {} },
    __agPrismBorealisFluidEngine: { createHomeV4StatsPopovers: () => ({ open() {} }) },
    __agPrismBorealisModules: { prismCompat: { readLiveQuotas: () => ({ gemini: { pct5h: pct } }) } },
  };
  const panel = load('home-popovers', win).createHomeStatsPopoversController(win.document, { hostEl });
  pct = 51;
  panel.refresh();
  panel.syncPosition();
  assert.equal(win.__agBrQuotaSnapshot.gemini.pct5h, 51);
  assert.equal(reads, 0);
  assert.equal(overviewQueries, 0);
  panel.open('overview');
  assert.equal(reads, 1);
  assert.ok(overviewQueries > 0);
  panel.close();
  panel.syncPosition();
  assert.equal(reads, 1);
  panel.destroy();
});

test('Borealis win-blur pauses animations without animation:none or hiding ambient host', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const readCss = (name) => readFileSync(bUrl(`borealis-styles-${name}.css`), 'utf8');
  for (const name of ['host-native', 'living', 'workspace', 'islands', 'prism-addons']) {
    const css = readCss(name);
    for (const block of css.match(/[^}]*win-blur="1"[^}]*\{[^}]*\}/g) || []) {
      assert.equal(/animation(?:-name)?\s*:\s*none\b/i.test(block), false, `${name} win-blur must not set animation:none: ${block}`);
    }
  }
  const livingCss = readCss('living');
  for (const block of livingCss.match(/[^}]*win-blur="1"[^}]*\{[^}]*\}/g) || []) {
    if (block.includes('.ag-br-ambient-host')) {
      assert.equal(/display\s*:\s*none\b/i.test(block), false, `living win-blur must not hide .ag-br-ambient-host: ${block}`);
    }
  }
});

test('Borealis 2.42.0 Settings h2 icon recovery, Helium/no-4 model recognition, and Home CSS disabled toggle', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const iconKitSrc = readFileSync(bUrl('borealis-icon-kit.js'), 'utf8');
  assert.match(iconKitSrc, /projects\?\|workspaces\?/i, 'underH2 must scope exclusion to Projects/Workspaces headings');
  assert.match(iconKitSrc, /import:\s*'download'/, 'icon-kit must map 2.42.0 Import entry to download glyph');

  const pickerSrc = readFileSync(bUrl('borealis-model-picker.js'), 'utf8');
  const fiberSrc = readFileSync(bUrl('borealis-model-fiber.js'), 'utf8');
  const popoversSrc = readFileSync(bUrl('borealis-home-popovers.js'), 'utf8');
  assert.match(pickerSrc, /Gemini\\s\+\(\?:4\\s\+\)\?/, 'model-picker must support 2.42.0 stripped-4 Gemini names');
  assert.match(fiberSrc, /helium/i, 'model-fiber must recognize Gemini Helium');
  assert.match(popoversSrc, /helium/i, 'home-popovers quota matcher must recognize Gemini Helium');

  const styles = new Map();
  const mkStyle = (id = '') => {
    const s = { id, textContent: '', disabled: false, attrs: new Map(), setAttribute(k, v) { this.attrs.set(k, v); }, remove() { styles.delete(this.id); } };
    return s;
  };
  const baseSt = mkStyle('ag-prism-theme-pack-css');
  styles.set(baseSt.id, baseSt);
  const attrs = new Map();
  let homeEl = null;
  const document = {
    documentElement: {
      setAttribute: (k, v) => attrs.set(k, v), getAttribute: (k) => attrs.get(k) ?? null,
      removeAttribute: (k) => attrs.delete(k), appendChild(el) { if (el?.id) styles.set(el.id, el); return el; },
    },
    head: { appendChild(el) { if (el?.id) styles.set(el.id, el); return el; } },
    body: {},
    createElement: () => mkStyle(),
    getElementById: (id) => styles.get(id) || null,
    querySelector: (sel) => (sel === '.agy-home' ? homeEl : null),
    querySelectorAll: () => [],
  };
  const win = { document };
  load('bus-router', win);
  load('client', win);
  const api = win.__agPrismThemePack;
  const bundleCss = 'body{color:#111}/*@BR_HOME_S*/.agy-home{color:#222}/*@BR_HOME_E*/.ws{color:#333}';
  api.syncConfig({ cssText: bundleCss, themeOverride: 'dark' });
  const homeSt = styles.get('ag-prism-borealis-home-style');
  assert.ok(homeSt, 'client must split /*@BR_HOME_S*/ slice into #ag-prism-borealis-home-style');
  assert.equal(homeSt.textContent, '.agy-home{color:#222}');
  assert.equal(baseSt.textContent.includes('/*@BR_HOME_S*/'), false);
  assert.equal(homeSt.disabled, true, 'Home stylesheet must be disabled outside Home route');
  homeEl = { isConnected: true, hidden: false, style: {}, getAttribute: () => null };
  api.syncConfig({ cssText: bundleCss, themeOverride: 'light' });
  assert.equal(homeSt.disabled, false, 'Home stylesheet must re-enable on Home route');
  api.destroy();
  assert.equal(styles.has('ag-prism-borealis-home-style'), false);
});

test('Phase 2 Blink invalidation purge & 4-sheet on-demand CSS split', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const cssFiles = [
    'tokens', 'host-native', 'workspace', 'composer', 'sidebar',
    'home', 'islands', 'prism-addons', 'motion', 'living',
  ];
  for (const name of cssFiles) {
    const css = readFileSync(bUrl(`borealis-styles-${name}.css`), 'utf8');
    assert.equal(css.includes('ag-th-sw'), false, `${name}.css must not reintroduce ag-th-sw`);
    assert.equal(
      /\[data-ag-borealis-sidebar-collapsed="1"\]|\[data-ag-cs-sidebar-collapsed="1"\]/.test(css),
      false,
      `${name}.css must use local [data-ag-br-rail="1"] instead of root sidebar-collapsed attrs`,
    );
    assert.equal(
      /\[data-ag-cs-win-blur="1"\][^{]*>:first-child/.test(css),
      false,
      `${name}.css must not put >:first-child under root win-blur`,
    );
  }
  const sbCss = readFileSync(bUrl('borealis-styles-sidebar.css'), 'utf8');
  assert.equal(
    /&\[data-ag-borealis-home-active="1"\]:not\(#_\)\{--sh:/.test(sbCss),
    false,
    'sidebar.css must not redefine --sh..--sts on html[data-ag-borealis-home-active="1"]',
  );

  // Verify 4-sheet split (CORE + HOME + WS + SET) dynamic .disabled toggles & teardown
  const styles = new Map();
  const mkStyle = (id = '') => ({
    id, textContent: '', disabled: false, attrs: new Map(),
    setAttribute(k, v) { this.attrs.set(k, v); },
    remove() { styles.delete(this.id); },
  });
  const baseSt = mkStyle('ag-prism-theme-pack-css');
  styles.set(baseSt.id, baseSt);
  const attrs = new Map();
  let homeEl = null, dlgEl = null;
  const document = {
    documentElement: {
      setAttribute: (k, v) => attrs.set(k, v), getAttribute: (k) => attrs.get(k) ?? null,
      removeAttribute: (k) => attrs.delete(k), appendChild(el) { if (el?.id) styles.set(el.id, el); return el; },
    },
    head: { appendChild(el) { if (el?.id) styles.set(el.id, el); return el; } },
    body: {},
    createElement: () => mkStyle(),
    getElementById: (id) => styles.get(id) || null,
    querySelector: (sel) => {
      if (sel === '.agy-home') return homeEl;
      if (/settings|dialog|account-hero/.test(sel)) return dlgEl;
      return null;
    },
    querySelectorAll: () => [],
  };
  const win = { document };
  load('bus-router', win);
  load('client', win);
  const api = win.__agPrismThemePack;
  const bundle = 'html{color:#111}/*@BR_HOME_S*/.agy-home{color:#222}/*@BR_HOME_E*//*@BR_WS_S*/.ws{color:#333}/*@BR_WS_E*//*@BR_SET_S*/.st{color:#444}/*@BR_SET_E*/';
  api.syncConfig({ cssText: bundle, themeOverride: 'dark' });
  const homeSt = styles.get('ag-prism-borealis-home-style');
  const wsSt = styles.get('ag-prism-borealis-ws-style');
  const setSt = styles.get('ag-prism-borealis-set-style');
  assert.ok(homeSt && wsSt && setSt, 'all 3 on-demand sheets must be split out');
  assert.equal(homeSt.disabled, true);
  assert.equal(wsSt.disabled, false);
  assert.equal(setSt.disabled, true);
  assert.equal(/@BR_(HOME|WS|SET)_/.test(baseSt.textContent), false);
  homeEl = { isConnected: true, hidden: false, style: {}, getAttribute: () => null };
  dlgEl = { isConnected: true, hidden: false, style: {}, getAttribute: () => null };
  api.syncConfig({ cssText: bundle, themeOverride: 'light' });
  assert.equal(homeSt.disabled, false);
  assert.equal(wsSt.disabled, true);
  assert.equal(setSt.disabled, false);
  api.destroy();
  assert.equal(styles.has('ag-prism-borealis-home-style'), false);
  assert.equal(styles.has('ag-prism-borealis-ws-style'), false);
  assert.equal(styles.has('ag-prism-borealis-set-style'), false);
});

test('Phase 2 sidebar spinner unstick: stale data-ag-cs-row-running never locks thinking without spinner', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const iconsSrc = readFileSync(bUrl('borealis-icons-status.js'), 'utf8');
  const clientSrc = readFileSync(bUrl('borealis-client.js'), 'utf8');
  const rtSrc = readFileSync(new URL('../ui-runtime.js', import.meta.url), 'utf8');
  assert.match(iconsSrc, /else if\s*\(\s*lDirty\s*\)/, 'lObs must flush syncStatuses even on pure child removal');
  assert.equal(/if\s*\(\s*g1\(row,\s*ROW_RUN\)\s*\|\|\s*!!spEl\s*\)/.test(iconsSrc), false, 'stale ROW_RUN alone must not lock thinking');
  assert.match(clientSrc, /rems\?\.length/, 'Z_SB mutation router must handle removedNodes without addedNodes');
  assert.match(rtSrc, /raAll\('data-ag-cs-row-running'\)/, 'ui-runtime must clear stale data-ag-cs-row-running entering Borealis');
});

test('Phase 3 regression locks: set-style excludes hidden QS popover, swarm pill is-boot, local vt-freeze, deferred titlebar, and Home title flip', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const routerSrc = readFileSync(bUrl('borealis-bus-router.js'), 'utf8');
  const wsCss = readFileSync(bUrl('borealis-styles-workspace.css'), 'utf8');
  const sbCss = readFileSync(bUrl('borealis-styles-sidebar.css'), 'utf8');
  const ttSrc = readFileSync(new URL('../src/runtime/theme-toggle.js', import.meta.url), 'utf8');
  const rtSrc = readFileSync(new URL('../ui-runtime.js', import.meta.url), 'utf8');
  const livingSrc = readFileSync(bUrl('borealis-home-living.js'), 'utf8');
  const homeCss = readFileSync(bUrl('borealis-styles-home.css'), 'utf8');

  assert.match(routerSrc, /:not\(#ag-br-qs-popover/, 'SET_LIVE_SEL must exclude always-mounted hidden #ag-br-qs-popover');
  assert.match(wsCss, /\.ag-br-swarm-pill\{[^}]*&\.is-boot\{animation:ag-br-swarm-in/, 'ag-br-swarm-in must only run on .is-boot');
  assert.match(sbCss, /data-ag-br-vt-freeze="1"/, 'sidebar.css must define local vt-freeze rule');
  assert.equal(/html\[data-ag-br-vt-freeze/.test(sbCss), false, 'vt-freeze must never target html');
  assert.match(ttSrc, /vtFrz\(/, 'theme-toggle must apply local vt-freeze during Borealis ViewTransition');
  assert.match(rtSrc, /CS_BASE_K\[i\] === 'theme-override'/, 'ui-runtime must skip html theme-override write in Borealis');
  assert.match(rtSrc, /syncTitleBarOv\(false, extTh\)/, 'ui-runtime must defer titlebar overlay read on Borealis theme switch');
  assert.match(rtSrc, /skipLay \|\| isExtTheme\(\)/, 'measureCardClr must skip offsetHeight under Borealis');
  assert.match(livingSrc, /ag-br-title-out/, 'home-living must manage elastic title flip exit layer');
  assert.match(livingSrc, /onTitleFlip/, 'home-living must expose manual orb gaze nudge onTitleFlip');
  assert.match(homeCss, /data-ag-br-flipping="1"/, 'home.css must scope title flip clip-path to active flipping state');
  assert.equal(readFileSync(bUrl('borealis-home-stage.js')).length <= 40960, true);
});

test('Bus router reclaims pop/aux/set sheets after removal/hide, avoids GBCR, batches tagHotHost, and excludes hidden Home tooltip', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const styles = new Map();
  const timers = [], listeners = new Map();
  let nextTid = 1, qsaCalls = 0, gbcrCalls = 0;
  let tooltipVisible = false, auxHidden = false, popRemoved = false, setRemoved = false;
  const hiddenTip = {
    nodeType: 1, id: '', isConnected: true, hidden: false,
    classList: { contains: (c) => c === 'hv4-island-tooltip' },
    getAttribute: (k) => k === 'role' ? 'tooltip' : (k === 'data-visible' ? String(tooltipVisible) : null),
    hasAttribute: () => false,
    style: {},
    parentElement: null,
  };
  const auxNode = {
    nodeType: 1, id: '', isConnected: true, hidden: false,
    get style() { return { visibility: auxHidden ? 'hidden' : 'visible', display: '', width: '' }; },
    getAttribute: (k) => k === 'data-side-panel-body' ? '' : (k === 'style' ? (auxHidden ? 'visibility: hidden;' : '') : null),
    hasAttribute: (k) => k === 'data-side-panel-body',
    getBoundingClientRect() { gbcrCalls++; return { width: 1000, height: 800 }; },
    parentElement: null,
  };
  const popMenu = {
    nodeType: 1, id: '', isConnected: true, hidden: false, style: {},
    getAttribute: (k) => k === 'role' ? 'menu' : null,
    hasAttribute: () => false,
    parentElement: null,
  };
  const setDlg = {
    nodeType: 1, id: '', isConnected: true, hidden: false, style: {},
    getAttribute: (k) => k === 'data-testid' ? 'settings-main-scroller' : null,
    hasAttribute: () => false,
    parentElement: null,
  };
  const mkStyle = (id = '') => ({
    id, textContent: '', disabled: false, attrs: new Map(),
    setAttribute(k, v) { this.attrs.set(k, v); },
    remove() { styles.delete(this.id); },
  });
  const doc = {
    documentElement: { setAttribute() {}, removeAttribute() {}, getAttribute: () => null, appendChild(el) { if (el?.id) styles.set(el.id, el); return el; } },
    head: { appendChild(el) { if (el?.id) styles.set(el.id, el); return el; } },
    body: {},
    createElement: () => mkStyle(),
    getElementById: (id) => styles.get(id) || null,
    addEventListener: (key, fn) => listeners.set(key, fn), removeEventListener: key => listeners.delete(key),
    querySelector(sel) {
      if (sel.includes('hv4-island-tooltip')) {
        if (tooltipVisible) return hiddenTip;
        if (!popRemoved) return popMenu;
        return null;
      }
      if (sel.includes('settings-main-scroller')) return setRemoved ? null : setDlg;
      return null;
    },
    querySelectorAll(sel) {
      qsaCalls++;
      if (sel.includes('data-side-panel-body')) return [auxNode];
      return [];
    },
  };
  const win = {
    document: doc,
    performance: { now: () => 1000 },
    setTimeout(fn, ms) { const id = nextTid++; timers.push({ id, fn, ms, cleared: false }); return id; },
    clearTimeout(id) { const t = timers.find((x) => x.id === id); if (t) t.cleared = true; },
  };
  const { createBusRouter, POP_LIVE_SEL } = load('bus-router', win);
  assert.match(POP_LIVE_SEL, /\[role="tooltip"\]:not\(\.hv4-island-tooltip/);
  assert.match(POP_LIVE_SEL, /\.hv4-island-tooltip\[data-visible="true"\]/);

  const baseSt = mkStyle('ag-prism-theme-pack-css');
  styles.set(baseSt.id, baseSt);
  const router = createBusRouter(doc, {});
  const bundle = 'body{}/*@BR_HOME_S*/.h{}/*@BR_HOME_E*//*@BR_WS_S*/.w{}/*@BR_WS_E*//*@BR_SET_S*/.s{}/*@BR_SET_E*//*@BR_AUX_S*/.a{}/*@BR_AUX_E*//*@BR_POP_S*/.p{}/*@BR_POP_E*/';
  router.applySheets(doc, baseSt, bundle);
  router.syncSheets(doc, false);
  assert.equal(gbcrCalls, 0, 'isAuxPaneHidden must never invoke synchronous getBoundingClientRect');

  // tagHotHost must run 1 querySelectorAll instead of 20
  qsaCalls = 0;
  router.tagHotHost(doc);
  assert.equal(qsaCalls, 1);

  // Hidden Home tooltip does not keep pop enabled once real menu is removed
  tooltipVisible = false; popRemoved = true; setRemoved = true; auxHidden = true;
  styles.get('ag-prism-borealis-pop-style').disabled = false;
  styles.get('ag-prism-borealis-aux-style').disabled = false;
  styles.get('ag-prism-borealis-set-style').disabled = false;
  router.syncOnRemoved(popMenu);
  router.syncOnRemoved(auxNode);
  router.syncOnRemoved(setDlg);
  while (timers.some((t) => !t.cleared)) {
    const t = timers.find((x) => !x.cleared);
    t.cleared = true;
    t.fn();
  }
  assert.equal(styles.get('ag-prism-borealis-pop-style').disabled, true);
  assert.equal(styles.get('ag-prism-borealis-aux-style').disabled, true);
  assert.equal(styles.get('ag-prism-borealis-set-style').disabled, true);

  const homeStyleId = 'ag-prism-borealis-home-style';
  styles.delete(homeStyleId);
  router.applySheets(doc, baseSt, bundle);
  assert.equal(styles.get(homeStyleId)?.textContent, '.h{}', 'reusing a partition still restores missing sheets');

  // Visible Home tooltip keeps pop-style enabled
  tooltipVisible = true;
  router.syncSheets(doc, true);
  assert.equal(styles.get('ag-prism-borealis-pop-style').disabled, false);
  tooltipVisible = false;
  router.syncSheets(doc, true);
  assert.equal(styles.get('ag-prism-borealis-pop-style').disabled, true);

  // syncOnAdded defers tagHotHost while route transition is active (aux/pop check still runs for 0-FOUC when disabled)
  const addedSels = [];
  const routeNode = {
    nodeType: 1, firstElementChild: {}, isConnected: true,
    matches: () => false, hasAttribute: () => false, getAttribute: () => '',
    querySelectorAll(sel) { addedSels.push(sel); return []; },
  };
  router.beginRouteTransition(240);
  router.syncOnAdded(routeNode);
  assert.equal(addedSels.some((s) => s.includes('conversation-row-sidebar')), false, 'syncOnAdded must defer tagHotHost during route transition');
  // When aux and pop are already enabled, syncOnAdded skips AUX_ADD_SEL/POP_ADD_SEL queries too
  styles.get('ag-prism-borealis-aux-style').disabled = false;
  styles.get('ag-prism-borealis-pop-style').disabled = false;
  addedSels.length = 0;
  router.syncOnAdded(routeNode);
  assert.equal(addedSels.length, 0, 'syncOnAdded must skip aux/pop queries when sheets are already enabled');
  const settingButton = { closest: sel => sel.includes('open-settings-button') ? settingButton : null };
  listeners.get('click')({ target: settingButton });
  assert.equal(styles.get('ag-prism-borealis-set-style').disabled, false, 'keyboard settings activation warms its sheet');
  assert.equal(styles.get('ag-prism-borealis-pop-style').disabled, false, 'keyboard settings activation warms its overlays');
  const auxButton = { closest: sel => sel.includes('toggle-aux-sidebar') ? auxButton : null };
  listeners.get('click')({ target: auxButton });
  assert.equal(styles.get('ag-prism-borealis-aux-style').disabled, false, 'keyboard sidebar activation warms its sheet');

  router.destroy();
});

test('Ambient stage dynamically unbinds/rebinds listeners across tiers and attaches late autoscroll-viewport', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const cvListeners = new Map(), vpListeners = new Map();
  let cvAdd = 0, cvRem = 0, vpAdd = 0, vpRem = 0, vpReady = false;
  const vp = {
    addEventListener(k, fn) { vpAdd++; vpListeners.set(k, fn); },
    removeEventListener(k) { vpRem++; vpListeners.delete(k); },
  };
  const view = {
    isConnected: true,
    addEventListener(k, fn) { cvAdd++; cvListeners.set(k, fn); },
    removeEventListener(k) { cvRem++; cvListeners.delete(k); },
    querySelector: (s) => s === '[data-testid="autoscroll-viewport"]' && vpReady ? vp : null,
    insertBefore(el) { this.firstChild = el; el.parentNode = this; el.isConnected = true; },
  };
  const mkNode = () => ({ style: { setProperty() {} }, appendChild() {}, setAttribute() {}, removeAttribute() {}, remove() { this.isConnected = false; } });
  const doc = {
    hidden: false, documentElement: { getAttribute: () => null }, body: {},
    querySelector: (s) => s === '[data-testid="conversation-view"]' ? view : null,
    createElement: mkNode, createElementNS: mkNode,
  };
  const win = { document: doc };
  const stage = load('ambient-stage', win).ambientStage.create({ doc, root: win, getMotionLevel: () => 'ultra' });
  stage.sync({ motionLevel: 'ultra' });
  assert.equal(cvListeners.has('pointermove'), true);
  assert.equal(vpListeners.has('scroll'), false);
  // Late-mounted viewport attaches on subsequent reconcile
  vpReady = true;
  stage.sync({ motionLevel: 'ultra' });
  assert.equal(vpListeners.has('scroll'), true);
  // Switching to performance/standard unbinds listeners
  stage.sync({ motionLevel: 'standard' });
  assert.equal(cvListeners.has('pointermove'), false);
  assert.equal(vpListeners.has('scroll'), false);
  assert.ok(cvRem >= 1 && vpRem >= 1);
  // Switching back to ultra rebinds both
  stage.sync({ motionLevel: 'ultra' });
  assert.equal(cvListeners.has('pointermove'), true);
  assert.equal(vpListeners.has('scroll'), true);
  assert.ok(cvAdd >= 4 && vpAdd >= 2);
  stage.destroy();
});

test('Motion tier subtle aligns to standard across home-popovers and workspace-fx, and session-masthead re-observes un-exempted turns', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const popSrc = readFileSync(bUrl('borealis-home-popovers.js'), 'utf8');
  const fxSrc = readFileSync(bUrl('borealis-workspace-fx.js'), 'utf8');
  const clientSrc = readFileSync(bUrl('borealis-client.js'), 'utf8');
  const hweSrc = readFileSync(new URL('../host-workbench-enhancer.js', import.meta.url), 'utf8');
  const sugSrc = readFileSync(new URL('../vendor/prompt-suggester/suggester-client.js', import.meta.url), 'utf8');
  const peSrc = readFileSync(new URL('../vendor/prompt-enhancer/prompt-enhancer-panel.js', import.meta.url), 'utf8');
  const pcSrc = readFileSync(new URL('../vendor/project-partitions/partitions-client.js', import.meta.url), 'utf8');
  const phSrc = readFileSync(new URL('../vendor/project-partitions/partitions-host.js', import.meta.url), 'utf8');

  assert.match(popSrc, /m==='standard'\|\|m==='subtle'\?'standard':'ultra'/);
  assert.match(fxSrc, /isStd = mRaw === 'standard' \|\| mRaw === 'subtle'/);
  assert.match(fxSrc, /isStd \? 220 : 340/);
  assert.match(clientSrc, /!vtInFlight&&\(mk&Z_PL\)/);
  assert.match(clientSrc, /busRouter\?\.syncOnRemoved\?\.\(rn\)/);
  assert.match(hweSrc, /if \(!iframes\.length\) \{ if \(forceSample\) cachedAttrKey = ''; return; \}/);
  assert.match(hweSrc, /if \(!vis\.length\) \{ if \(forceSample\) cachedAttrKey = ''; return; \}/);
  assert.match(hweSrc, /data-ag-br-vt-freeze/);
  assert.match(sugSrc, /isTransitionGuarded\?\.\(\)/);
  assert.match(peSrc, /isTransitionGuarded\?\.\(\)/);
  assert.match(pcSrc, /renderRafIsTimer/);
  assert.match(phSrc, /isTransitionGuarded\?\.\(\)/);

  // Runtime check for session-masthead CV re-observe + conversation-navigator escape valve
  const observed = [], unobserved = [];
  const docListeners = new Map();
  const timers = [];
  let tid = 1;
  const turns = Array.from({ length: 14 }, (_, i) => {
    let busy = i === 0;
    const cls = new Set(['flex', 'items-start']);
    return {
      tagName: 'DIV',
      isConnected: true,
      dataset: { i },
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
      matches: (s) => busy && s.includes('aria-busy="true"'),
      querySelector: () => null,
      getAttribute: (k) => (k === 'aria-busy' && busy ? 'true' : null),
      style: { setProperty() {}, removeProperty() {} },
      setBusy: (v) => { busy = v; },
    };
  });
  const reads = [], cancelled = [];
  const animation = (name, prop) => ({ effect: { getKeyframes: () => [{ [prop]: '10px' }] }, cancel: () => cancelled.push(name) });
  const setSpacer = (el, name) => {
    el.style.minHeight = '180px';
    el.getAnimations = () => {
      reads.push([turns[1].style.minHeight, pendingPrev.style.minHeight, cancelled.length]);
      return [animation(name, 'minHeight'), animation('opacity', 'opacity')];
    };
  };
  const latest = {
    parentElement: turns[2], getAttribute: k => k === 'data-turn-content' ? 'latest' : null,
    matches: s => s.includes('data-turn-content="latest"'),
  };
  const pendingPrev = { style: {} }, pendingLast = { style: { minHeight: '170px' } };
  const pending = {
    parentElement: turns[13], children: [pendingPrev, pendingLast], getAttribute: () => null,
    matches: s => s.includes('pending-user-messages'),
  };
  const list = {
    children: turns,
    querySelectorAll: () => [...turns.filter(t => t.getAttribute('aria-busy')), latest, pending],
  };
  for (const t of turns) t.parentElement = list;
  turns[2].style.minHeight = '190px';
  setSpacer(turns[1], 'history');
  setSpacer(pendingPrev, 'pending');
  const vp = {
    isConnected: true,
    children: [],
    style: { setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {}, contains: () => false },
    appendChild(c) { return c; }, insertBefore(c) { return c; },
    querySelector: (s) => s === '.gap-y-3' ? list : null,
    querySelectorAll: () => [],
  };
  const cv = {
    isConnected: true,
    hidden: false,
    style: {},
    getAttribute: () => null,
    querySelector: (s) => s.includes('autoscroll-viewport') ? vp : null,
    querySelectorAll: () => [],
  };
  const mkEl = () => ({
    style: { setProperty() {}, removeProperty() {} },
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {}, getAttribute: () => null,
    appendChild(c) { return c; }, insertBefore(c) { return c; },
    addEventListener() {}, removeEventListener() {},
    querySelector: () => null, querySelectorAll: () => [],
    remove() {},
  });
  const doc = {
    hidden: false, documentElement: { getAttribute: () => null }, body: {},
    createElement: mkEl, createElementNS: mkEl,
    querySelector: (s) => s.includes('autoscroll-viewport') ? vp : null,
    querySelectorAll: (s) => s.includes('conversation-view') ? [cv] : [],
    addEventListener: (k, fn) => docListeners.set(k, fn),
    removeEventListener: (k) => docListeners.delete(k),
  };
  const win = {
    document: doc,
    IntersectionObserver: class {
      observe(el) { observed.push(el); }
      unobserve(el) { unobserved.push(el); }
      disconnect() {}
    },
    setTimeout(fn, ms) { const id = tid++; timers.push({ id, fn, ms, cleared: false }); return id; },
    clearTimeout(id) { const t = timers.find((x) => x.id === id); if (t) t.cleared = true; },
  };
  const mh = load('session-masthead', win).createSessionMastheadController(doc, { getPolarity: () => 'dark' });
  mh.sync('dark', false);
  assert.deepEqual(reads, [['', '', 0], ['', '', 0]], 'clear all stale sizes before inspecting or cancelling animations');
  assert.deepEqual(cancelled, ['history', 'pending']);
  assert.equal(turns[2].style.minHeight, '190px', 'keep the latest turn size');
  assert.equal(pendingLast.style.minHeight, '170px', 'keep the last pending message size');
  // Turn 0 was initially exempted (busy=true); clear busy and re-sync -> must unobserve+observe to re-virtualize
  turns[0].setBusy(false);
  observed.length = 0; unobserved.length = 0;
  mh.sync('dark', false);
  assert.ok(unobserved.includes(turns[0]) && observed.includes(turns[0]), 'un-exempted offscreen turn must re-observe');

  const stale = turns.slice(3, 11);
  for (const t of stale) t.style.minHeight = '200px';
  let subtreeReads = 0;
  vp.getAnimations = ({ subtree }) => {
    subtreeReads++;
    assert.equal(subtree, true);
    assert.ok(stale.every(t => !t.style.minHeight));
    return [
      { ...animation('historical animation', 'minHeight'), effect: { target: stale[0], getKeyframes: () => [{ minHeight: '10px' }] } },
      { ...animation('latest animation', 'minHeight'), effect: { target: turns[2], getKeyframes: () => [{ minHeight: '10px' }] } },
    ];
  };
  mh.sync('dark', false);
  assert.equal(subtreeReads, 1, 'a batch of stale spacers uses one subtree animation read');
  assert.deepEqual(cancelled, ['history', 'pending', 'historical animation']);

  // Clicking conversation-navigator-turn clears ag-br-turn-cv and schedules re-observe after 900ms
  turns[1].classList.add('ag-br-turn-cv');
  observed.length = 0;
  docListeners.get('click')({ target: { closest: (s) => s.includes('conversation-navigator-turn') ? {} : null } });
  assert.equal(turns[1].classList.contains('ag-br-turn-cv'), false);
  const navTimer = timers.find((t) => !t.cleared && t.ms === 900);
  assert.ok(navTimer, 'navigator click must schedule 900ms re-observe');
  navTimer.cleared = true;
  navTimer.fn();
  assert.ok(observed.includes(turns[1]));
  mh.destroy();
});

test('R3 locks: theme-toggle Borealis VT freeze/resume/aRv ownership, pop-style tooltip reclaim, QS CSS on-demand, cvEscaped reset & sLc cache', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, async () => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const { createThemeToggleController } = require('../src/runtime/theme-toggle.js');

  // 1) theme-toggle Borealis VT sets html[data-ag-br-vt-freeze], enables #ag-br-vt-freeze-style, sends deferHeavy, emits vt-resume
  const mkSt = (id = '') => ({ id, textContent: '', disabled: false, parentNode: null, remove() { this.parentNode = null; stMap.delete(this.id); } });
  const stMap = new Map();
  const hAttrs = new Map([['data-ag-theme-id', 'borealis']]);
  const clsSet = new Set(['theme-dark']);
  const head = { appendChild(el) { el.parentNode = head; if (el.id) stMap.set(el.id, el); return el; } };
  const hProps = new Map();
  let animCalls = 0;
  const h = {
    classList: { contains: (c) => clsSet.has(c), add: (...a) => a.forEach((c) => clsSet.add(c)), remove: (...a) => a.forEach((c) => clsSet.delete(c)) },
    setAttribute: (k, v) => hAttrs.set(k, String(v)),
    getAttribute: (k) => hAttrs.get(k) ?? null,
    removeAttribute: (k) => hAttrs.delete(k),
    style: { setProperty: (k, v) => hProps.set(k, String(v)), getPropertyValue: (k) => hProps.get(k) || '', removeProperty: (k) => hProps.delete(k) },
    animate: () => { animCalls++; return {}; },
  };
  let resolveVt;
  const dispatched = [];
  const doc = {
    documentElement: h,
    head,
    body: { classList: { contains: () => false, add() {}, remove() {} }, style: { setProperty() {}, getPropertyValue: () => '', removeProperty() {} } },
    createElement: (t) => mkSt(t === 'style' ? '' : t),
    getElementById: (id) => stMap.get(id) || null,
    querySelector: () => null,
    startViewTransition: (cb) => { cb(); return { ready: Promise.resolve(), finished: new Promise((r) => { resolveVt = r; }) }; },
    dispatchEvent: (ev) => dispatched.push(['doc', ev.type, ev.detail]),
  };
  const win = {
    innerWidth: 1280, innerHeight: 800,
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    dispatchEvent: (ev) => dispatched.push(['win', ev.type, ev.detail]),
  };
  const cfg = { themeOverride: 'dark', language: 'en', performanceMode: 'quality' };
  const ctl = createThemeToggleController({
    W: win, D: doc, gC: () => cfg, sO: (v) => { cfg.themeOverride = v; }, gL: () => 'en',
    isD: () => false, mR: () => false, aR: () => {}, eO: (v) => { cfg.themeOverride = v; },
    oT: () => {}, gM: (fn) => fn(), sA: (e, k, v) => e.setAttribute(k, v),
  });
  win.__agPrismToggleTheme('light');
  assert.equal(hAttrs.get('data-ag-br-vt-freeze'), '1');
  assert.equal(stMap.get('ag-br-vt-freeze-style')?.disabled, false);
  assert.ok(dispatched.some((x) => x[1] === 'ag-br:vt-pause'), 'Borealis VT must emit ag-br:vt-pause');
  assert.ok(hProps.has('--vt-x') && hProps.has('--vt-y') && hProps.has('--vt-r'), 'Borealis VT must set --vt-x/--vt-y/--vt-r');
  const swEv = dispatched.find((x) => x[1] === 'ag-prism-theme-switch');
  assert.equal(swEv?.[2]?.deferHeavy, true);
  await Promise.resolve();
  assert.equal(animCalls, 0, 'Borealis VT must not layer h.animate over CSS ag-br-vt-reveal');
  resolveVt();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(hAttrs.has('data-ag-br-vt-freeze'), false);
  assert.equal(stMap.get('ag-br-vt-freeze-style')?.disabled, true);
  assert.ok(dispatched.some((x) => x[1] === 'ag-br:vt-resume'));

  // 1b) If outer aRv already holds data-ag-br-vt-freeze="1", theme-toggle must NOT release it prematurely
  dispatched.length = 0;
  hAttrs.set('data-ag-br-vt-freeze', '1');
  stMap.get('ag-br-vt-freeze-style').disabled = false;
  win.__agPrismToggleTheme('dark');
  resolveVt();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(hAttrs.get('data-ag-br-vt-freeze'), '1', 'must not clear outer aRv vt-freeze');
  assert.equal(dispatched.some((x) => x[1] === 'ag-br:vt-resume'), false);
  ctl.dispose();

  // 2) bus-router excludes .animate-overview-panel from POP_LIVE_SEL & schedules tooltip reclaim even during keepUntil.pop
  const routerDoc = new Map();
  const rListeners = new Map();
  const rTimers = [];
  let rTid = 1;
  let tooltipVisible = true;
  const popEl = { id: 'ag-prism-borealis-pop-style', textContent: '', disabled: false, remove() { routerDoc.delete(this.id); } };
  routerDoc.set(popEl.id, popEl);
  const rDocObj = {
    documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {} },
    head: { appendChild(e) { routerDoc.set(e.id, e); return e; } },
    getElementById: (id) => routerDoc.get(id) || null,
    querySelector: (s) => (s === '[role="tooltip"],.compact-tooltip' || s.includes('[role="tooltip"]')) && tooltipVisible ? { tagName: 'DIV' } : null,
    querySelectorAll: () => [],
    addEventListener: (k, fn) => rListeners.set(k, fn),
    removeEventListener: (k) => rListeners.delete(k),
    dispatchEvent() {},
    createElement: () => ({ id: '', textContent: '', disabled: false, setAttribute() {}, remove() {} }),
  };
  const rWin = {
    document: rDocObj,
    setTimeout: (fn, ms) => { const id = rTid++; rTimers.push({ id, fn, ms, cleared: false }); return id; },
    clearTimeout: (id) => { const t = rTimers.find((x) => x.id === id); if (t) t.cleared = true; },
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame() {},
    addEventListener() {}, removeEventListener() {}, dispatchEvent() {},
  };
  const brMod = load('bus-router', rWin);
  assert.equal(brMod.POP_LIVE_SEL.includes('.animate-overview-panel'), true, 'POP_LIVE_SEL must exclude .animate-overview-panel');
  const router = brMod.createBusRouter(rDocObj);
  router.applySheets(rDocObj, { textContent: '' }, '/*@BR_POP_S*/.p{color:#111}/*@BR_POP_E*/');
  router.warmSheet('pop', 500);
  rTimers.length = 0;
  rListeners.get('pointerout')();
  assert.ok(rTimers.some((t) => !t.cleared && t.ms >= 80 && t.ms <= 580), 'pointerout during keepUntil must still queue tooltip reclaim');
  router.destroy();

  // 3) quick-settings keeps #ag-br-qs-css disabled until opened and re-disables after close
  const qsStyles = new Map();
  let qsTimers = [];
  let qid = 1;
  const qsHtml = { setAttribute() {}, getAttribute: () => null, removeAttribute() {}, style: { setProperty() {}, getPropertyValue: () => '', removeProperty() {} } };
  const qsBody = { appendChild() {}, insertBefore() {} };
  const qsDoc = {
    documentElement: qsHtml,
    head: { appendChild(e) { e.isConnected = true; if (e.id) qsStyles.set(e.id, e); return e; } },
    body: qsBody,
    getElementById: (id) => qsStyles.get(id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {},
    createElement: (tag) => ({ tagName: tag.toUpperCase(), isConnected: false, disabled: false, textContent: '', style: { setProperty() {}, getPropertyValue: () => '', removeProperty() {} }, classList: { add() {}, remove() {}, contains: () => false }, setAttribute(k, v) { if (k === 'id') this.id = v; }, getAttribute: () => null, removeAttribute() {}, appendChild(c) { return c; }, addEventListener() {}, removeEventListener() {}, remove() { qsStyles.delete(this.id); } }),
    createElementNS: (_, tag) => ({ tagName: tag.toUpperCase(), setAttribute() {}, appendChild(c) { return c; } }),
  };
  const qsWin = {
    document: qsDoc, innerWidth: 1280, innerHeight: 800,
    setTimeout: (fn, ms) => { const id = qid++; qsTimers.push({ id, fn, ms, cleared: false }); return id; },
    clearTimeout: (id) => { const t = qsTimers.find((x) => x.id === id); if (t) t.cleared = true; },
    addEventListener() {}, removeEventListener() {},
  };
  const qs = load('quick-settings', qsWin).createQuickSettingsController(qsDoc, { getPolarity: () => 'dark' });
  const qsSt = qsStyles.get('ag-br-qs-css');
  assert.ok(qsSt);
  assert.equal(qsSt.disabled, true, 'ag-br-qs-css must start disabled until QS opens');
  qs.open();
  assert.equal(qsSt.disabled, false, 'ag-br-qs-css must enable on QS open');
  qsTimers = [];
  qs.close();
  const disT = qsTimers.find((t) => !t.cleared && t.ms === 320);
  assert.ok(disT, 'close() must schedule disabling ag-br-qs-css after exit animation');
  disT.fn();
  assert.equal(qsSt.disabled, true, 'ag-br-qs-css must reclaim to disabled after close');
  qs.destroy();

  // 4) session-masthead cvEscaped resets after Escape (60ms)
  const cvObs = [], cvUnobs = [], cvListeners = new Map(), cvTimers = [];
  let ctid = 1;
  const cvTurns = Array.from({ length: 14 }, () => {
    const cls = new Set(['flex', 'items-start']);
    return {
      tagName: 'DIV', isConnected: true,
      classList: { add: (c) => cls.add(c), remove: (c) => cls.delete(c), contains: (c) => cls.has(c) },
      matches: () => false, querySelector: () => null, getAttribute: () => null,
      style: { setProperty() {}, removeProperty() {} },
    };
  });
  const cvVp = { isConnected: true, children: [], style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {}, contains: () => false }, appendChild: (c) => c, insertBefore: (c) => c, querySelector: (s) => (s === '.gap-y-3' ? { children: cvTurns } : null), querySelectorAll: () => [] };
  const cvView = { isConnected: true, hidden: false, style: {}, getAttribute: () => null, querySelector: (s) => (s.includes('autoscroll-viewport') ? cvVp : null), querySelectorAll: () => [] };
  const cvDoc = {
    hidden: false, activeElement: null, documentElement: { getAttribute: () => null }, body: {},
    createElement: () => ({ style: { setProperty() {}, removeProperty() {} }, classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, appendChild: (c) => c, insertBefore: (c) => c, addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], remove() {} }),
    createElementNS: () => ({ style: { setProperty() {}, removeProperty() {} }, setAttribute() {}, appendChild: (c) => c }),
    querySelector: (s) => (s.includes('autoscroll-viewport') ? cvVp : null),
    querySelectorAll: (s) => (s.includes('conversation-view') ? [cvView] : []),
    addEventListener: (k, fn) => cvListeners.set(k, fn),
    removeEventListener: (k) => cvListeners.delete(k),
  };
  const cvWin = {
    document: cvDoc,
    IntersectionObserver: class { observe(el) { cvObs.push(el); } unobserve(el) { cvUnobs.push(el); } disconnect() {} },
    setTimeout: (fn, ms) => { const id = ctid++; cvTimers.push({ id, fn, ms, cleared: false }); return id; },
    clearTimeout: (id) => { const t = cvTimers.find((x) => x.id === id); if (t) t.cleared = true; },
  };
  const mh = load('session-masthead', cvWin).createSessionMastheadController(cvDoc, { getPolarity: () => 'dark' });
  mh.sync('dark', false);
  cvTurns[0].classList.add('ag-br-turn-cv');
  cvListeners.get('keydown')({ key: 'f', ctrlKey: true });
  assert.equal(cvTurns[0].classList.contains('ag-br-turn-cv'), false);
  cvObs.length = 0;
  cvListeners.get('keydown')({ key: 'Escape' });
  const escT = cvTimers.find((t) => !t.cleared && t.ms === 60);
  assert.ok(escT, 'Escape after Ctrl+F must arm 60ms cvEscaped reset');
  escT.fn();
  assert.ok(cvObs.includes(cvTurns[0]), 'cvEscaped reset must re-observe old turns');
  mh.destroy();

  // 5) icons-status sLc caches RAIL_HDR querySelectorAll & supports scrollLight sync
  const isSrc = readFileSync(bUrl('borealis-icons-status.js'), 'utf8');
  assert.match(isSrc, /if\(k===lcK&&sb===lcSb&&tm===lcTm\)/);
  assert.match(isSrc, /if\(\(ovO\|\|sbL\)&&!chg&&!lDirty&&!pDirty/);

  // 6) quick-settings skips duplicate polarity write & persist when __agPrismToggleTheme handles both
  let qsPersist = 0, qsToggle = 0;
  const qsPolWrites = [];
  qsHtml.setAttribute = (k, v) => { if (k === 'data-ag-borealis-polarity') qsPolWrites.push(v); };
  qsWin.__agPrismToggleTheme = () => { qsToggle += 1; };
  const qsBtn = { tagName: 'BUTTON', isConnected: true, className: '', style: { setProperty() {}, getPropertyValue: () => '', removeProperty() {} }, classList: { add() {}, remove() {}, contains: () => false }, setAttribute() {}, getAttribute: () => null, removeAttribute() {}, appendChild(c) { return c; }, addEventListener() {}, removeEventListener() {}, remove() {} };
  const origCreate = qsDoc.createElement;
  const qsButtons = new Map();
  qsDoc.createElement = (tag) => {
    const el = origCreate(tag);
    const origSa = el.setAttribute;
    el.setAttribute = (k, v) => { origSa.call(el, k, v); if (k === 'data-qs-key') qsButtons.set(v, el); };
    el.addEventListener = (ev, fn) => { if (ev === 'click') el._click = fn; };
    return el;
  };
  const qs2 = load('quick-settings', qsWin).createQuickSettingsController(qsDoc, { getPolarity: () => 'dark', persistSettingBatch: () => { qsPersist += 1; return true; } });
  qs2.open();
  qsButtons.get('themeDark')._click({});
  assert.equal(qsToggle, 1);
  assert.equal(qsPolWrites.length, 0, 'QS must not pre-write polarity before __agPrismToggleTheme');
  assert.equal(qsPersist, 0, 'QS must not duplicate persist when __agPrismToggleTheme owns eO()');
  qs2.destroy();
  qsDoc.createElement = origCreate;
});

test('Ambient stage pairs OAuth-style on-demand 2D capsule field with 100% opaque Pixel tonal dual-hill fluid', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const livCss = readFileSync(bUrl('borealis-styles-living.css'), 'utf8');
  assert.equal(/ag-br-ambient-dots-layer|ag-br-ambient-glow-layer|ag-br-ambient-glow-dots/.test(livCss), false, 'legacy static dot/glow layers must be removed');
  assert.match(livCss, /\.ag-br-ambient-dots-canvas\{[^}]*z-index:1;width:100%;height:100%;display:block;pointer-events:none/, 'on-demand 2D capsule canvas must sit at z-index:1 under solid hills');
  assert.equal(/ag-br-lv-wave-back|ag-br-lv-wave-front/.test(livCss), false, 'linear 200% sliding wave keyframes must be removed');
  assert.match(livCss, /\.ag-br-ambient-wave-stage\{[^}]*z-index:2;height:104px;[^}]*\}/, 'wave stage must be 104px tall at z-index:2');
  assert.equal(/\.ag-br-ambient-wave-stage\{[^}]*mask-image/i.test(livCss), false, 'solid Pixel wave stage must have zero mask-image fade');
  assert.match(livCss, /\.ag-br-ambient-wave\.is-back\{color:color-mix\(in srgb,var\(--ag-br-wave-col\) var\(--lv-wf-bk\),var\(--b-cv,var\(--6,#171b22\)\)\);opacity:1\}/, 'back hill must be 100% opaque tonal color-mix');
  assert.match(livCss, /\.ag-br-ambient-wave\.is-front\{color:color-mix\(in srgb,var\(--ag-br-wave-col\) var\(--lv-wf-fr\),var\(--b-cv,var\(--6,#171b22\)\)\);opacity:1\}/, 'front hill must be 100% opaque tonal color-mix');
  assert.match(livCss, /\.ag-br-ambient-wave\{[^}]*width:100%;height:100%[^}]*opacity:1/, 'wave SVG must be full-width in-place and opacity:1');

  const listeners = new Map();
  let strokes = 0, fills = 0, arcs = 0, cleared = 0;
  const fakeCtx = {
    setTransform() {}, clearRect() { cleared += 1; }, beginPath() {}, moveTo() {}, lineTo() {},
    arc() { arcs += 1; }, fill() { fills += 1; }, fillRect() { fills += 1; },
    stroke() { strokes += 1; }, lineCap: '', lineWidth: 0, strokeStyle: '', fillStyle: '',
  };
  const mkEl = (tag) => {
    const el = {
      tagName: tag.toUpperCase(), isConnected: true, className: '', children: [], parentNode: null, width: 0, height: 0, scrollTop: 0,
      attrs: new Map(), style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
      setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'class') this.className = String(v); },
      getAttribute(k) { return this.attrs.get(k) ?? null; },
      removeAttribute(k) { this.attrs.delete(k); },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      insertBefore(c, ref) { c.parentNode = this; const i = this.children.indexOf(ref); if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
      remove() { if (this.parentNode) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); this.parentNode = null; } },
      addEventListener(ev, fn) { listeners.set(ev, fn); }, removeEventListener(ev) { listeners.delete(ev); },
      querySelector(s) { return s.includes('autoscroll-viewport') ? vp : null; }, querySelectorAll: () => [],
      getContext: (kind) => (kind === '2d' ? fakeCtx : null),
      getBoundingClientRect: () => ({ left: 100, top: 40, width: 900, height: 700 }),
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] || null; } });
    return el;
  };
  const html = mkEl('html'), body = mkEl('body'), cv = mkEl('div'), vp = mkEl('div');
  cv.appendChild(vp);
  body.appendChild(cv);
  const doc = {
    documentElement: html, body, hidden: false,
    createElement: mkEl, createElementNS: (_ns, t) => mkEl(t),
    querySelector: (s) => (s.includes('autoscroll-viewport') ? vp : (s.includes('conversation-view') ? cv : null)),
    querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
  };
  let now = 1000, rafSeq = 1, tmrSeq = 1, busGuarded = false;
  const rafQ = new Map(), tmrQ = new Map();
  const win = {
    document: doc, performance: { now: () => now }, devicePixelRatio: 1,
    __agPrismDomBus: { isTransitionGuarded: () => busGuarded },
    requestAnimationFrame: (fn) => { const id = rafSeq++; rafQ.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { rafQ.delete(id); },
    setTimeout: (fn, ms) => { const id = tmrSeq++; tmrQ.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { tmrQ.delete(id); },
    addEventListener() {}, removeEventListener() {},
  };
  const stepRaf = (dtMs) => {
    now += dtMs;
    const fns = Array.from(rafQ.values());
    rafQ.clear();
    for (const fn of fns) fn(now);
  };
  const flushTimers = (maxMs) => {
    for (const [id, t] of Array.from(tmrQ.entries())) {
      if (t.ms <= maxMs) { tmrQ.delete(id); t.fn(); }
    }
  };
  const mod = load('ambient-stage', win);
  let viewportScroll = 160, scrollReads = 0;
  Object.defineProperty(vp, 'scrollTop', {
    get: () => { scrollReads++; return viewportScroll; },
    set: value => { viewportScroll = value; },
  });
  const stg = mod.ambientStage.create({ doc, root: win, preset: 'deep_night', polarity: 'dark', motionLevel: 'ultra' });
  stg.sync({ preset: 'deep_night', polarity: 'dark', motionLevel: 'ultra' });
  assert.equal(scrollReads, 0, 'ambient mounting does not read scroll layout');
  const host = cv.children.find((c) => c.className === 'ag-br-ambient-host');
  const dotCv = host?.children.find((c) => c.className === 'ag-br-ambient-dots-canvas');
  const waveStage = host?.children.find((c) => c.className === 'ag-br-ambient-wave-stage');
  assert.ok(dotCv && waveStage, 'must mount 2D capsule dot canvas and fluid wave stage');
  assert.equal(stg.getState().ambientCanvasCount, 1);
  assert.equal(stg.getState().webgl2CanvasCount, 0);
  assert.equal(stg.getState().dotEngine, '2d-capsule-field');
  assert.equal(waveStage.children.length, 2, 'must mount back and front Pixel hill SVGs');
  const backSvg = waveStage.children[0], frontSvg = waveStage.children[1];
  assert.equal(backSvg.getAttribute('viewBox'), '0 0 1200 104');
  assert.equal(frontSvg.getAttribute('viewBox'), '0 0 1200 104');
  assert.equal(backSvg.children.some((c) => c.tagName === 'DEFS' || c.tagName === 'LINEARGRADIENT'), false, 'solid Pixel SVG must have zero defs/linearGradient');
  assert.equal(frontSvg.children.some((c) => c.tagName === 'DEFS' || c.tagName === 'LINEARGRADIENT'), false, 'solid Pixel SVG must have zero defs/linearGradient');
  const backPath = backSvg.children.find((c) => c.tagName === 'PATH');
  const frontPath = frontSvg.children.find((c) => c.tagName === 'PATH');
  assert.equal(backPath?.getAttribute('fill'), 'currentColor');
  assert.equal(backPath?.getAttribute('fill-opacity'), '1');
  assert.equal(frontPath?.getAttribute('fill'), 'currentColor');
  assert.equal(frontPath?.getAttribute('fill-opacity'), '1');
  const avgY = (d) => {
    const ys = [...String(d || '').matchAll(/(?:L0,|C[\d.]+,[\d.]+ [\d.]+,[\d.]+ \d+,)([\d.]+)/g)].map((m) => Number(m[1]));
    return ys.reduce((a, b) => a + b, 0) / Math.max(1, ys.length);
  };
  const idleY = avgY(backPath.getAttribute('d'));
  assert.ok(idleY >= 56 && idleY <= 74, `idle back Pixel hill must stay low-lying (~38px from bottom of 104), got avgY=${idleY}`);

  // Flush initial far-field static draw (must paint batched far dots and immediately park at 0fps)
  const ambSrc = readFileSync(bUrl('borealis-ambient-stage.js'), 'utf8');
  assert.equal(/DOT_SLEEP_MS|DOT_FPS_MS|\brLag\b|DOT_TAU_RING/.test(ambSrc), false, 'must remove legacy throttle, sleep wipe, and ring lag');
  assert.match(ambSrc, /DOT_R_FAR = 360/);
  assert.match(ambSrc, /DOT_PARALLAX = 0\.25/);
  assert.match(ambSrc, /DOT_TAU_SCALE = 0\.032/);
  assert.match(ambSrc, /DOT_TAU_PUSH = 0\.042/);
  assert.match(ambSrc, /ringX = targetX; ringY = targetY;/);
  stepRaf(16);
  assert.equal(scrollReads, 1);
  assert.equal(dotCv.getAttribute('data-dot-parallax'), '40', 'the first dot frame uses the restored viewport position');
  assert.ok(fills > 0 && arcs > 0, 'first frame must draw batched static far-field dots');
  assert.equal(stg.getState().dotsRafActive, false, 'after static far-field draw, dotRaf must return to 0fps');

  // Pointer wake at 60fps locks ring 1:1 on frame 1; large jump responds on frame 1 & freezes fast (~200ms) without wiping
  const move = listeners.get('pointermove');
  const leave = listeners.get('pointerleave');
  const onScroll = listeners.get('scroll');
  move({ clientX: 520, clientY: 360 });
  stepRaf(16);
  assert.equal(dotCv.getAttribute('data-dot-active'), '1', 'pointermove must wake 60fps capsule field on frame 1');
  assert.ok(strokes > 0, 'capsule field must draw strokes on frame 1');
  assert.ok(Number(dotCv.getAttribute('data-dot-drawn')) > 0, 'frame 1 must draw near/mid capsules at pointer');
  for (let i = 0; i < 5; i += 1) stepRaf(16);
  // Large instant pointer jump responds on very next frame and converges cleanly within ~288ms
  const strokesBeforeJump = strokes;
  move({ clientX: 200, clientY: 200 });
  stepRaf(16);
  assert.ok(strokes > strokesBeforeJump && Number(dotCv.getAttribute('data-dot-drawn')) > 0, 'large jump must respond immediately on frame 1');
  let settleFrames = 0;
  for (; settleFrames < 40 && stg.getState().dotsRafActive; settleFrames += 1) stepRaf(16);
  assert.ok(settleFrames <= 18, `zero-lag dot field must converge quickly (~200ms), took ${settleFrames} frames`);
  assert.equal(stg.getState().dotsRafActive, false, 'resting must converge and freeze at 0fps');
  assert.equal(dotCv.getAttribute('data-dot-active'), '0');
  assert.ok(Number(dotCv.getAttribute('data-dot-drawn')) > 0, 'freeze-on-rest must keep static depth frame without wiping');

  // Scroll parallax updates 0.25x without clearing canvas and settles back to 0fps
  const clearsBeforeScroll = cleared;
  vp.scrollTop = 480;
  onScroll?.();
  for (let i = 0; i < 30; i += 1) stepRaf(16);
  assert.equal(Number(dotCv.getAttribute('data-dot-parallax')), 120, 'scrollTop=480 must map to 0.25x=120px parallax');
  assert.ok(cleared >= clearsBeforeScroll, 'scroll re-renders frame cleanly');
  assert.equal(stg.getState().dotsRafActive, false, 'scroll stop must freeze back to 0fps');
  flushTimers(200);

  // Pointer leave smoothly relaxes back to persistent far-field dots (never blank) and parks at 0fps
  const fillsBeforeLeave = fills;
  leave?.();
  for (let i = 0; i < 60; i += 1) stepRaf(16);
  assert.equal(stg.getState().dotsRafActive, false, 'pointerleave must settle back to 0fps');
  assert.ok(fills > fillsBeforeLeave, 'pointerleave must preserve persistent far-field dots');

  // Ultra running rises gracefully and stays 0 WebGL2 / 1 on-demand 2D canvas
  stg.setRunning(true);
  for (let i = 0; i < 18; i += 1) stepRaf(40);
  const runSt = stg.getState();
  assert.equal(runSt.ambientCanvasCount, 1);
  assert.equal(runSt.webgl2CanvasCount, 0);
  assert.ok(runSt.waveEnergy > 0.85, `running waveEnergy should rise >0.85, got ${runSt.waveEnergy}`);
  const runY = avgY(backPath.getAttribute('d'));
  assert.ok(runY < idleY - 18, `running Pixel hill must rise visibly (idleY=${idleY.toFixed(1)}, runY=${runY.toFixed(1)})`);

  // Stopping running settles smoothly back to low-lying idle (~900ms) and drops to 12fps timer pacing
  stg.setRunning(false);
  for (let i = 0; i < 38; i += 1) stepRaf(40);
  assert.equal(stg.getState().waveEnergy, 0, 'fluid waveEnergy should settle to 0 after running stops');
  const settledY = avgY(backPath.getAttribute('d'));
  assert.ok(settledY >= 56 && settledY <= 74, `settled Pixel hill must return low-lying, got avgY=${settledY}`);
  assert.equal(rafQ.size, 0, 'idle 12fps mode should park rAF on pacing timer instead of spinning 60Hz');
  assert.ok(Array.from(tmrQ.values()).some((t) => t.ms === 83), 'idle fluid must pace via 83ms (12fps) timer');
  stg.setRunning(true);

  // Bus transition guard pauses wave & dot loops immediately
  move({ clientX: 500, clientY: 340 });
  busGuarded = true;
  stepRaf(40);
  assert.equal(stg.getState().waveRafActive, false, 'domBus transition guard must pause waveRaf immediately');
  assert.equal(stg.getState().dotsRafActive, false, 'domBus transition guard must pause dotsRaf immediately');
  busGuarded = false;

  // Standard & performance tiers stay static with 0 rAF
  for (const ml of ['standard', 'off']) {
    stg.sync({ preset: 'deep_night', polarity: 'dark', motionLevel: ml });
    const st = stg.getState();
    assert.equal(st.waveRafActive, false, `${ml} tier must keep waveRafActive === false`);
    assert.equal(st.dotsRafActive, false, `${ml} tier must keep dotsRafActive === false`);
    assert.equal(st.waveEnergy, 0, `${ml} tier must settle waveEnergy to 0`);
  }
  stg.destroy();
});

test('Completion badges read real per-turn generatorModel from Fiber steps, never leak model-selector-trigger, and self-heal late catalog hydration', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const mkEl = (tag, attrs = {}) => {
    const _a = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
    const el = {
      tagName: String(tag || 'div').toUpperCase(), nodeType: 1, _kids: [], parentNode: null, parentElement: null, isConnected: true, hidden: false,
      style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' }, textContent: '',
      get children() { return this._kids; },
      get firstChild() { return this._kids[0] || null; },
      get nextElementSibling() { if (!this.parentNode) return null; const i = this.parentNode._kids.indexOf(this); return i >= 0 ? (this.parentNode._kids[i + 1] || null) : null; },
      get previousElementSibling() { if (!this.parentNode) return null; const i = this.parentNode._kids.indexOf(this); return i > 0 ? this.parentNode._kids[i - 1] : null; },
      get className() { return _a.get('class') || ''; },
      set className(v) { _a.set('class', String(v)); },
      classList: { contains: (c) => (_a.get('class') || '').split(/\s+/).includes(c), add() {}, remove() {} },
      getAttribute: (k) => (k === 'class' ? (_a.get('class') || null) : (_a.get(k) ?? null)),
      setAttribute: (k, v) => _a.set(k, String(v)),
      removeAttribute: (k) => _a.delete(k),
      hasAttribute: (k) => _a.has(k),
      appendChild(c) { c.remove?.(); c.parentNode = c.parentElement = this; this._kids.push(c); return c; },
      insertBefore(c, ref) { c.remove?.(); c.parentNode = c.parentElement = this; const idx = ref ? this._kids.indexOf(ref) : -1; if (idx >= 0) this._kids.splice(idx, 0, c); else this._kids.push(c); return c; },
      remove() { if (!this.parentNode) return; const i = this.parentNode._kids.indexOf(this); if (i >= 0) this.parentNode._kids.splice(i, 1); this.parentNode = this.parentElement = null; },
      matches(sel) {
        return sel.split(',').some((p) => {
          p = p.trim();
          const tm = p.match(/^\[data-testid="([^"]+)"\]$/); if (tm) return this.getAttribute('data-testid') === tm[1];
          if (p === '[data-ag-prism-theme-pack-owned="1"]') return this.getAttribute('data-ag-prism-theme-pack-owned') === '1';
          if (p === '.ag-cf-gallery') return this.classList.contains('ag-cf-gallery');
          return false;
        });
      },
      closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches?.(sel)) return c; return null; },
      querySelectorAll(sel) {
        const out = [], parts = sel.split(',').map((x) => x.trim());
        const walk = (n) => {
          for (const k of n._kids) {
            if (parts.some((p) => {
              const tm = p.match(/^\[data-testid="([^"]+)"\]$/); if (tm) return k.getAttribute('data-testid') === tm[1];
              if (p === 'svg') return k.tagName === 'SVG';
              if (p === 'button') return k.tagName === 'BUTTON';
              if (p === '.ag-br-completion-badge') return k.classList.contains('ag-br-completion-badge');
              return false;
            })) out.push(k);
            walk(k);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      addEventListener() {}, removeEventListener() {},
    };
    return el;
  };

  const body = mkEl('body');
  const trigger = mkEl('button', { 'data-testid': 'model-selector-trigger' });
  trigger.textContent = 'FAKE TRIGGER MODEL 999';
  body.appendChild(trigger);
  const cv = mkEl('div', { 'data-testid': 'conversation-view' });
  const makeTurn = (text, steps) => {
    const tn = mkEl('div', { 'data-testid': 'turn-container' });
    tn.textContent = text;
    const rp = mkEl('div', { 'data-testid': 'planner-response-text' });
    const tb = mkEl('div', { 'data-testid': 'cascade-system-message-toolbar' });
    if (steps) tb.__reactFiber$test = { return: { return: { memoizedProps: { steps } } } };
    tn.appendChild(rp); tn.appendChild(tb); cv.appendChild(tn);
    return { tn, rp, tb };
  };
  const t1 = makeTurn('Thought for 12s', [
    { metadata: { generatorModel: 0 }, step: { case: 'userInput' } },
    { metadata: { generatorModel: 1402 }, step: { case: 'plannerResponse' } },
    { metadata: { generatorModel: 1535 }, step: { case: 'generic' } },
  ]);
  const t2 = makeTurn('Thought for 28s', [{ metadata: { generatorModel: 0 }, step: { case: 'userInput' } }]);
  const t3 = makeTurn('Worked for 5s', [{ metadata: { modelUsage: { model: 1535 } }, step: { case: 'plannerResponse' } }]);
  const t4 = makeTurn('', [{ metadata: { generatorModel: 1556 }, step: { case: 'plannerResponse' } }]);
  body.appendChild(cv);

  let catalog = [
    { label: 'Claude Opus 5.5 (High)', modelId: 'claude-opus-5-5-high', modelOrAlias: { choice: { case: 'model', value: 1402 } } },
    { label: 'Gemini Neon (XHigh)', modelId: 'gemini-4-neon-xhigh', modelOrAlias: { choice: { case: 'model', value: 1535 } } },
  ];
  const doc = {
    documentElement: mkEl('html'), body,
    createElement: (t) => mkEl(t), createElementNS: (_n, t) => mkEl(t),
    querySelector: (s) => body.querySelector(s), querySelectorAll: (s) => body.querySelectorAll(s),
    addEventListener() {}, removeEventListener() {},
  };
  const timers = new Map();
  let nextId = 0;
  const win = {
    document: doc,
    setTimeout(fn, ms) { timers.set(++nextId, { fn, ms }); return nextId; },
    clearTimeout(id) { timers.delete(id); },
    __agPrismBorealisModules: {
      userProfile: { getCachedStore: () => ({ getState: () => ({ userStatus: { cascadeModelConfigData: { clientModelConfigs: catalog } } }) }) },
    },
  };
  runInNewContext(readFileSync(bUrl('borealis-conversation-fx.js'), 'utf8'), { window: win, globalThis: win, document: doc, Map, Set, WeakMap, WeakSet, Array, Object, String, Boolean, Number, Math, RegExp, Date, JSON });
  const ctrl = win.__agPrismBorealisModules.createConversationFxController(doc);
  ctrl.sync('dark', false);
  assert.equal([...timers.values()].filter(t => t.ms === 260).length, 1, 'one cleanup for all badges mounted in the same sync');

  const metaText = (tb) => tb.querySelector('.ag-br-completion-badge')?.children[1]?.textContent;
  const hasFlower = (tb) => tb.querySelector('.ag-br-completion-badge')?.querySelector('svg')?.getAttribute('data-done-flower') === '8';
  const iconFam = (tb) => tb.querySelector('.ag-br-completion-badge')?.querySelector('svg')?.getAttribute('data-gem-family');

  // b) Reverse-scan plannerResponse.generatorModel (1402) over later generic (1535), fallback modelUsage.model (1535)
  assert.equal(metaText(t1.tb), '12s · Claude Opus 5.5 (High)');
  assert.equal(iconFam(t1.tb), 'claude');
  assert.equal(metaText(t3.tb), '5s · Gemini Neon (XHigh)');
  assert.equal(iconFam(t3.tb), 'gemini');
  // c) Missing generatorModel falls back honestly to elapsed time / 已完成 + 8-petal flower
  assert.equal(metaText(t2.tb), '28s');
  assert.equal(hasFlower(t2.tb), true);
  assert.equal(metaText(t4.tb), '已完成');
  assert.equal(hasFlower(t4.tb), true);

  // a) Changing model-selector-trigger never alters existing historical badges
  // d) Late clientModelConfigs hydration silently upgrades t4 in place
  trigger.textContent = 'DIFFERENT SWITCHED MODEL';
  catalog = [...catalog, { label: 'Gemini Helium (High)', modelId: 'gemini-helium-high', modelOrAlias: { choice: { case: 'model', value: 1556 } } }];
  ctrl.sync('dark', false);
  assert.equal(metaText(t1.tb), '12s · Claude Opus 5.5 (High)');
  assert.equal(iconFam(t1.tb), 'claude');
  assert.equal(metaText(t2.tb), '28s');
  assert.equal(metaText(t4.tb), 'Gemini Helium (High)');
  assert.equal(iconFam(t4.tb), 'gemini');
  ctrl.destroy();
  assert.equal(timers.size, 0, 'unmount cancels pending badge cleanup');
});

test('Home .agy-home and sidebar [data-bh-cl] forbid contain:layout/paint/strict/content to prevent fixed-overlay drift', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const homeCss = readFileSync(bUrl('borealis-styles-home.css'), 'utf8');
  const sbCss = readFileSync(bUrl('borealis-styles-sidebar.css'), 'utf8');
  const homeRules = [...homeCss.matchAll(/&\s*\.agy-home\{[^}]*\}/g)].map((m) => m[0]);
  const sbRules = [...sbCss.matchAll(/\[data-bh-cl\]\{[^}]*\}/g)].map((m) => m[0]);
  assert.ok(homeRules.some((r) => r.includes('contain:style')), '.agy-home must use contain:style');
  assert.equal(homeRules.some((r) => /contain:\s*[^;}]*(?:layout|paint|strict|content)/i.test(r)), false, '.agy-home must never create a fixed containing block');
  assert.ok(sbRules.some((r) => r.includes('contain:style')), '[data-bh-cl] must use contain:style');
  assert.equal(sbRules.some((r) => /contain:\s*[^;}]*(?:layout|paint|strict|content)/i.test(r)), false, '[data-bh-cl] must never create a fixed containing block');
});

test('Borealis HOT_HOST_MAP anchors use React-immune data-bh-* attributes with zero .bh-* leftovers', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const dirUrl = BOREALIS_SRC_DIR;
  const entries = readdirSync(dirUrl);
  const cssFiles = entries.filter((f) => f.endsWith('.css'));
  const jsFiles = entries.filter((f) => f.endsWith('.js'));
  assert.ok(cssFiles.length >= 6, 'expected Borealis CSS files');
  for (const file of cssFiles) {
    const css = readFileSync(path.join(dirUrl, file), 'utf8');
    const cleanCss = css.replace(/\/\*[\s\S]*?\*\//g, '');
    assert.equal(/\.bh-[a-z0-9-]+/i.test(cleanCss), false, `${file} must not retain legacy .bh-* class selectors`);
  }
  for (const file of jsFiles) {
    const js = readFileSync(path.join(dirUrl, file), 'utf8');
    const cleanJs = js.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
    assert.equal(/\.bh-[a-z0-9-]+/i.test(cleanJs), false, `${file} must not reference legacy .bh-* class selectors`);
    assert.equal(/classList(?:\s*\?\.)?\s*\.\s*(?:add|remove|toggle|contains)(?:\s*\?\.)?\s*\(\s*['"]bh-/i.test(cleanJs), false, `${file} must not mutate/read legacy bh-* classes`);
  }
  const brSrc = readFileSync(bUrl('borealis-bus-router.js'), 'utf8');
  const brClean = brSrc.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '');
  assert.equal(/classList(?:\s*\?\.)?\s*\.\s*add(?:\s*\?\.)?\s*\(/i.test(brClean), false, 'borealis-bus-router.js must never inject bh-* classes via classList.add');

  let matchesCalls = 0, cleanupQueries = 0;
  const mkHostEl = (tid, cls, extra = []) => {
    const attrs = new Map(tid ? [['data-testid', tid]] : []);
    const el = {
      nodeType: 1,
      isConnected: true,
      firstElementChild: null,
      _cls: cls,
      get className() { return el._cls; },
      set className(v) { el._cls = String(v); },
      classList: {
        contains: (c) => el._cls.split(/\s+/).includes(c),
        add() { throw new Error('must not call classList.add on React host elements'); },
        remove() { throw new Error('must not call classList.remove on React host elements'); },
      },
      matches(sel) {
        matchesCalls++;
        return sel.split(',').some((part) =>
          part === `[data-testid="${tid}"]` || extra.includes(part) ||
          (part.startsWith('.') && el.classList.contains(part.slice(1))));
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      querySelectorAll() { return []; },
    };
    return el;
  };
  const rowEl = mkHostEl('conversation-row-sidebar', 'hover:bg-sidebar-muted pl-2.5');
  const projEl = mkHostEl('project-header', 'flex items-center');
  const freshRow = mkHostEl('conversation-row-sidebar', 'hover:bg-sidebar-muted pl-2.5');
  const alias = mkHostEl('assistant-message', 'agy-user-bubble');
  const rail = mkHostEl(null, '', ['[data-testid="sidebar-split"]>div:first-child']);
  const hostEls = [rowEl, projEl, alias, rail, freshRow];
  const doc = {
    documentElement: { setAttribute() {}, removeAttribute() {}, getAttribute: () => null },
    body: {},
    getElementById: () => null,
    addEventListener() {}, removeEventListener() {},
    querySelector: () => null,
    querySelectorAll(sel) {
      const bhAttrs = [...sel.matchAll(/\[(data-bh-[a-z0-9-]+)\]/gi)].map((m) => m[1]);
      if (bhAttrs.length) {
        cleanupQueries++;
        return hostEls.filter((el) => bhAttrs.some((a) => el.hasAttribute(a)));
      }
      if (sel.includes('conversation-row-sidebar')) return [rowEl, projEl, alias, rail];
      return [];
    },
  };
  const win = { document: doc, performance: { now: () => 1000 } };
  const { createBusRouter } = load('bus-router', win);
  const router = createBusRouter(doc, {});
  router.tagHotHost(doc);
  assert.equal(rowEl.getAttribute('data-bh-row'), '1');
  assert.equal(projEl.getAttribute('data-bh-proj'), '1');

  assert.equal(alias.getAttribute('data-bh-bub'), '1', 'class alias survives alongside a test ID marker');
  assert.equal(alias.getAttribute('data-bh-turn'), '1');
  assert.equal(rail.getAttribute('data-bh-sb'), '1', 'structural selector still applies');
  assert.ok(matchesCalls > 0 && matchesCalls <= 36, 'exact test IDs bypass selector matching');

  // Simulate React full className overwrite during click / active-state re-render
  rowEl.className = 'bg-background shadow-sm ring-1';
  projEl.className = 'flex items-center opacity-90';
  assert.equal(rowEl.getAttribute('data-bh-row'), '1');
  assert.equal(projEl.getAttribute('data-bh-proj'), '1');

  // Guarded route transition still stamps newly mounted conversation rows immediately (0ms flicker)
  router.beginRouteTransition(240);
  router.syncOnAdded(freshRow);
  assert.equal(freshRow.getAttribute('data-bh-row'), '1');

  // clearHotHost / destroy strips all data-bh-* attributes cleanly
  router.destroy();
  assert.equal(rowEl.getAttribute('data-bh-row'), null);
  assert.equal(projEl.getAttribute('data-bh-proj'), null);
  assert.equal(freshRow.getAttribute('data-bh-row'), null);
  assert.equal(alias.getAttribute('data-bh-bub'), null);
  assert.equal(rail.getAttribute('data-bh-sb'), null);
  assert.equal(cleanupQueries, 1);
});

test('Urgent Z_HOME scan preempts a queued long Z_CV transition timer', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const attrs = new Map(), timers = new Map(), cleared = [];
  let now = 1000, tid = 0, deliver, beginRoute, cvSyncs = 0, homeSyncs = 0;
  const cv = {
    nodeType: 1, isConnected: true, firstElementChild: null,
    matches: (s) => s.includes('conversation-view'),
    closest: (s) => (s.includes('conversation-view') ? cv : null),
    querySelector: () => null, querySelectorAll: () => [],
    getAttribute: () => null,
  };
  const home = {
    nodeType: 1, isConnected: true, hidden: true, firstElementChild: null,
    matches: (s) => s.includes('.agy-home'),
    closest: (s) => (s.includes('.agy-home') ? home : null),
    querySelector: () => null, querySelectorAll: () => [],
    getAttribute: () => null,
  };
  const document = {
    documentElement: {
      nodeType: 1,
      getAttribute: (k) => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: (k) => attrs.delete(k),
    },
    body: { nodeType: 1, matches: () => false, closest: () => null, querySelector: () => null, querySelectorAll: () => [] },
    getElementById: () => ({ textContent: '', remove() {} }),
    querySelector: (s) => (s === '.agy-home' ? home : (s.includes('conversation-view') ? cv : null)),
    querySelectorAll: () => [],
  };
  const win = {
    document,
    performance: { now: () => now },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(_t, o) { if (o.attributes && o.subtree) deliver = this.fn; }
      disconnect() {}
    },
    setTimeout(fn, ms) { const id = ++tid; timers.set(id, { fn, ms, at: now + ms }); return id; },
    clearTimeout(id) { if (timers.delete(id)) cleared.push(id); },
  };
  const mods = {
    createBusRouter: (_doc, opts) => {
      beginRoute = opts.onRouteTransitionStart;
      return { isDragResizing: () => false, isStreamBurst: () => false, syncSheets() {}, syncRouteSheets() {}, destroy() {} };
    },
    createConversationFxController: () => ({ sync() { cvSyncs++; } }),
    homeStage: { createHomeStageController: () => ({ setPolarity() {}, syncVisibility() { homeSyncs++; }, isHomeVisible: () => !home.hidden }) },
    homeTheater: { isHomeVis: (el) => Boolean(el && !el.hidden) },
  };
  win.__agPrismBorealisModules = mods;
  load('client', win);
  const api = win.__agPrismThemePack;
  api.init({ themeOverride: 'dark' });
  const cvBase = cvSyncs, homeBase = homeSyncs;

  // Enter route animation window and queue a non-urgent Z_CV scan (~256ms)
  beginRoute(240);
  deliver([{ type: 'childList', target: cv, addedNodes: [{ nodeType: 1, matches: () => false, querySelector: () => null }], removedNodes: [] }]);
  const firstEntry = [...timers.entries()][0];
  assert.ok(firstEntry, 'Z_CV mutation must schedule a deferred timer');
  assert.ok(firstEntry[1].ms >= 200, `expected long transition timer >=200ms, got ${firstEntry[1].ms}ms`);
  assert.equal(cvSyncs, cvBase, 'deferred Z_CV scan must not run immediately');

  // 10ms later, urgent Z_HOME arrives and must cancel the long timer & reschedule promptly (<=16ms)
  now += 10;
  home.hidden = false;
  deliver([{ type: 'attributes', target: home, attributeName: 'hidden' }]);
  assert.ok(cleared.includes(firstEntry[0]), 'urgent Z_HOME must clear the stale long Z_CV timer');
  const urgentEntry = [...timers.values()].sort((a, b) => a.at - b.at)[0];
  assert.ok(urgentEntry, 'urgent Z_HOME must schedule a replacement timer');
  assert.ok(urgentEntry.ms <= 16, `urgent Z_HOME must preempt long timer to <=16ms, got ${urgentEntry.ms}ms`);
  now = urgentEntry.at;
  for (const [id, t] of [...timers.entries()]) {
    if (t.at <= now) { timers.delete(id); t.fn(); }
  }
  assert.ok(homeSyncs > homeBase, 'urgent Z_HOME scan must execute immediately after preemption');
  api.destroy();
});

test('Stale data-ag-br-view="workspace" self-heals to home once vtInFlight guard ends', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const attrs = new Map(), listeners = new Map(), timers = new Map(), routeSheets = [];
  let now = 1000, tid = 0, deliver;
  const home = {
    nodeType: 1, isConnected: true, hidden: true, style: {}, firstElementChild: null,
    matches: (s) => s.includes('.agy-home'),
    closest: (s) => (s.includes('.agy-home') ? home : null),
    getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [],
    animate: () => ({ cancel() {} }),
  };
  const cv = {
    nodeType: 1, isConnected: true, cid: 'conv-1', style: {}, firstElementChild: null,
    matches: (s) => s.includes('conversation-view'),
    closest: (s) => (s.includes('conversation-view') ? cv : null),
    getAttribute: (k) => (k === 'data-cascade-id' ? cv.cid : null),
    querySelector: () => null, querySelectorAll: () => [],
    animate: () => ({ cancel() {} }),
  };
  const document = {
    documentElement: {
      nodeType: 1,
      getAttribute: (k) => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: (k) => attrs.delete(k),
    },
    body: { nodeType: 1, matches: () => false, closest: () => null, querySelector: () => null, querySelectorAll: () => [] },
    getElementById: () => ({ textContent: '', remove() {} }),
    querySelector: (s) => (s === '.agy-home' ? home : (s.includes('conversation-view') ? cv : null)),
    querySelectorAll: () => [],
    addEventListener(k, fn) { listeners.set(`doc:${k}`, fn); },
    removeEventListener() {},
  };
  const win = {
    document,
    performance: { now: () => now },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(_t, o) { if (o.attributes && o.subtree) deliver = this.fn; }
      disconnect() {}
    },
    requestAnimationFrame(fn) { fn(now); return 1; },
    cancelAnimationFrame() {},
    setTimeout(fn, ms) { const id = ++tid; timers.set(id, { fn, ms, at: now + ms }); return id; },
    clearTimeout(id) { timers.delete(id); },
    addEventListener(k, fn) { listeners.set(`win:${k}`, fn); },
    removeEventListener() {},
  };
  const mods = load('workspace-fx', win);
  mods.createBusRouter = () => ({
    isDragResizing: () => false, isStreamBurst: () => false,
    syncSheets(_d, inHome) { routeSheets.push(Boolean(inHome)); },
    syncRouteSheets(inHome) { routeSheets.push(Boolean(inHome)); },
    destroy() {},
  });
  mods.homeTheater = { isHomeVis: (el) => Boolean(el && !el.hidden) };
  mods.homeStage = { createHomeStageController: () => ({ setPolarity() {}, syncVisibility() {}, isHomeVisible: () => !home.hidden }) };
  load('client', win);
  const api = win.__agPrismThemePack;
  api.init({ themeOverride: 'dark' });
  assert.equal(attrs.get('data-ag-br-view'), 'workspace');

  // Keep-alive .agy-home reveals during vtInFlight, then guard clears
  listeners.get('win:ag-br:vt-pause')?.();
  home.hidden = false;
  deliver([{ type: 'attributes', target: home, attributeName: 'hidden' }]);
  listeners.get('win:ag-br:vt-resume')?.();
  for (const [id, t] of [...timers.entries()]) {
    timers.delete(id); t.fn();
  }
  assert.equal(attrs.get('data-ag-br-view'), 'home', 'stale workspace view attr must heal to home once guard ends');
  assert.equal(routeSheets.at(-1), true, 'route sheets must reflect visible Home after guard ends');
  api.destroy();
});

test('aria-hidden flips on tooltip/menu overlays short-circuit without page-route scans', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const attrs = new Map(), timers = new Map();
  let deliver, routeCalls = 0, overlayQsCalls = 0;
  const mkOverlay = (role) => {
    const el = {
      nodeType: 1, isConnected: true, firstElementChild: { nodeType: 1 },
      matches: (s) => s.includes(`[role="${role}"]`) || (role === 'tooltip' && s.includes('tooltip')) || (role === 'menu' && s.includes('role="menu"')),
      closest: (s) => (s.includes(`[role="${role}"]`) || s.includes('data-radix-popper-content-wrapper') ? el : null),
      getAttribute: (k) => (k === 'role' ? role : (k === 'aria-hidden' ? 'false' : null)),
      querySelector: () => { overlayQsCalls++; return null; },
      querySelectorAll: () => [],
    };
    return el;
  };
  const tip = mkOverlay('tooltip'), menu = mkOverlay('menu');
  const document = {
    documentElement: {
      nodeType: 1,
      getAttribute: (k) => attrs.get(k) ?? null,
      setAttribute: (k, v) => attrs.set(k, String(v)),
      removeAttribute: (k) => attrs.delete(k),
    },
    body: { nodeType: 1, matches: () => false, closest: () => null, querySelector: () => null, querySelectorAll: () => [] },
    getElementById: () => ({ textContent: '', remove() {} }),
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const win = {
    document,
    performance: { now: () => 1000 },
    MutationObserver: class {
      constructor(fn) { this.fn = fn; }
      observe(_t, o) { if (o.attributes && o.subtree) deliver = this.fn; }
      disconnect() {}
    },
    setTimeout(fn, ms) { timers.set(fn, ms); return fn; },
    clearTimeout(id) { timers.delete(id); },
  };
  win.__agPrismBorealisModules = {
    createBusRouter: () => ({ isDragResizing: () => false, isStreamBurst: () => false, syncSheets() {}, syncRouteSheets() {}, destroy() {} }),
    createWorkspaceFxController: () => ({ sync() {}, syncRoute() { routeCalls++; return null; } }),
  };
  load('client', win);
  const api = win.__agPrismThemePack;
  api.init({ themeOverride: 'dark' });
  const before = api.getDebugState().router;

  deliver([
    { type: 'attributes', target: tip, attributeName: 'aria-hidden' },
    { type: 'attributes', target: menu, attributeName: 'aria-hidden' },
  ]);
  assert.equal(overlayQsCalls, 0, 'aria-hidden on tooltip/menu overlays must skip PAGE_SEL querySelector in O(1)');
  assert.equal(routeCalls, 0, 'aria-hidden on overlays must never trigger syncRoute');
  assert.equal(timers.size, 0, 'aria-hidden on overlays must not schedule a scan timer');
  assert.deepEqual(api.getDebugState().router, before);
  api.destroy();
});

test('Ambient stage rebinds scroll parallax when host reuses cvEl and swaps autoscroll-viewport', { skip: !HAS_BOREALIS_SRC ? 'external prism-borealis-console not present' : false }, () => {
  const fakeCtx = {
    setTransform() {}, clearRect() {}, beginPath() {}, moveTo() {}, lineTo() {},
    arc() {}, fill() {}, fillRect() {}, stroke() {}, lineCap: '', lineWidth: 0, strokeStyle: '', fillStyle: '',
  };
  const mkEl = (tag) => {
    const evs = new Map(), removed = [];
    const el = {
      tagName: tag.toUpperCase(), isConnected: true, className: '', children: [], parentNode: null, width: 0, height: 0, scrollTop: 0,
      attrs: new Map(), evs, removed,
      style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
      setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'class') this.className = String(v); },
      getAttribute(k) { return this.attrs.get(k) ?? null; },
      removeAttribute(k) { this.attrs.delete(k); },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      insertBefore(c, ref) { c.parentNode = this; const i = this.children.indexOf(ref); if (i < 0) this.children.push(c); else this.children.splice(i, 0, c); return c; },
      remove() { if (this.parentNode) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); this.parentNode = null; } },
      addEventListener(ev, fn) { evs.set(ev, fn); },
      removeEventListener(ev, fn) { removed.push(ev); if (!fn || evs.get(ev) === fn) evs.delete(ev); },
      querySelector: () => null, querySelectorAll: () => [],
      getContext: (kind) => (kind === '2d' ? fakeCtx : null),
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 700 }),
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] || null; } });
    return el;
  };
  const html = mkEl('html'), body = mkEl('body'), cv = mkEl('div'), vp1 = mkEl('div'), vp2 = mkEl('div');
  let activeVp = vp1;
  cv.querySelector = (s) => (s.includes('autoscroll-viewport') ? activeVp : null);
  cv.appendChild(vp1);
  body.appendChild(cv);
  const doc = {
    documentElement: html, body, hidden: false,
    createElement: mkEl, createElementNS: (_ns, t) => mkEl(t),
    querySelector: (s) => (s.includes('autoscroll-viewport') ? activeVp : (s.includes('conversation-view') ? cv : null)),
    querySelectorAll: () => [], addEventListener() {}, removeEventListener() {},
  };
  let now = 1000, rafSeq = 1, tmrSeq = 1;
  const rafQ = new Map(), tmrQ = new Map();
  const win = {
    document: doc, performance: { now: () => now }, devicePixelRatio: 1,
    __agPrismDomBus: { isTransitionGuarded: () => false },
    requestAnimationFrame: (fn) => { const id = rafSeq++; rafQ.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { rafQ.delete(id); },
    setTimeout: (fn, ms) => { const id = tmrSeq++; tmrQ.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { tmrQ.delete(id); },
    addEventListener() {}, removeEventListener() {},
  };
  const stepRaf = (dtMs) => {
    now += dtMs;
    const fns = Array.from(rafQ.values()); rafQ.clear();
    for (const fn of fns) fn(now);
  };
  const mod = load('ambient-stage', win);
  const stg = mod.ambientStage.create({ doc, root: win, preset: 'deep_night', polarity: 'dark', motionLevel: 'ultra' });
  stg.sync({ preset: 'deep_night', polarity: 'dark', motionLevel: 'ultra' });
  const host = cv.children.find((c) => c.className === 'ag-br-ambient-host');
  const dotCv = host?.children.find((c) => c.className === 'ag-br-ambient-dots-canvas');
  assert.ok(vp1.evs.has('scroll'), 'initial viewport must bind scroll listener');

  vp1.scrollTop = 480;
  vp1.evs.get('scroll')();
  stepRaf(16);
  assert.equal(dotCv.getAttribute('data-dot-parallax'), '120');

  // Host reuses the same conversation-view node while swapping inner autoscroll-viewport
  vp1.remove();
  vp1.isConnected = false;
  activeVp = vp2;
  cv.appendChild(vp2);
  stg.sync({ preset: 'deep_night', polarity: 'dark', motionLevel: 'ultra' });

  assert.equal(vp1.evs.has('scroll'), false, 'detached old viewport scroll listener must be removed');
  assert.ok(vp1.removed.includes('scroll'));
  assert.ok(vp2.evs.has('scroll'), 'new viewport must bind scroll listener when cvEl is reused');

  vp2.scrollTop = 600;
  vp2.evs.get('scroll')();
  stepRaf(16);
  assert.equal(dotCv.getAttribute('data-dot-parallax'), '150', 'new viewport scrollTop=600 must map to 0.25x=150px parallax');
  assert.equal(stg.getState().dotParallaxY, 150);

  stg.destroy();
  assert.equal(vp2.evs.has('scroll'), false, 'destroy must remove active viewport scroll listener');
});
