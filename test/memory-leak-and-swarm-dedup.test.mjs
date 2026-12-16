// Wave 1B: 内存泄漏清零 / Swarm 逻辑面板去重 / 显存与遥测减负 / Ch26 hostPerf 增强回归测试
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

function makeLiteDom() {
  function matchesSimple(el, raw) {
    const sel = String(raw || '').trim();
    if (!sel || !el || el.nodeType !== 1) return false;
    let rest = sel;
    const tagMatch = rest.match(/^[a-zA-Z0-9-]+/);
    if (tagMatch) {
      if (el.tagName !== tagMatch[0].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    for (const m of rest.matchAll(/#([a-zA-Z0-9_-]+)/g)) if (el.id !== m[1]) return false;
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) if (!el.classList.contains(m[1])) return false;
    for (const m of rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
    }
    return true;
  }
  function makeEl(tag, ownerDoc) {
    const attrs = new Map();
    const classes = new Set();
    const listeners = new Map();
    const el = {
      nodeType: 1,
      tagName: String(tag || 'div').toUpperCase(),
      id: '',
      ownerDocument: ownerDoc,
      children: [],
      childNodes: [],
      parentElement: null,
      parentNode: null,
      hidden: false,
      style: { setProperty() {}, removeProperty() {}, getPropertyValue() { return ''; } },
      get isConnected() {
        let cur = el;
        while (cur) {
          if (cur === ownerDoc.documentElement) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      get firstChild() { return el.childNodes[0] || null; },
      get nextElementSibling() {
        if (!el.parentElement) return null;
        const s = el.parentElement.children;
        const idx = s.indexOf(el);
        return idx >= 0 && idx + 1 < s.length ? s[idx + 1] : null;
      },
      get nextSibling() { return el.nextElementSibling; },
      get previousElementSibling() {
        if (!el.parentElement) return null;
        const s = el.parentElement.children;
        const idx = s.indexOf(el);
        return idx > 0 ? s[idx - 1] : null;
      },
      classList: {
        add: (...cs) => cs.forEach((c) => c && classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
      },
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      get textContent() {
        if (el._text !== undefined && el.childNodes.length === 0) return el._text;
        return el.childNodes.map((n) => n.textContent ?? n.nodeValue ?? '').join('');
      },
      set textContent(v) { el.children.length = 0; el.childNodes.length = 0; el._text = String(v ?? ''); },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') el.id = String(v);
        if (k === 'class') el.className = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'id') el.id = '';
        if (k === 'class') el.className = '';
      },
      appendChild(c) {
        if (!c) return c;
        if (c.parentElement) c.remove?.();
        c.parentElement = el;
        c.parentNode = el;
        el.childNodes.push(c);
        if (c.nodeType === 1) el.children.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (!ref) return el.appendChild(c);
        if (c.parentElement) c.remove?.();
        c.parentElement = el;
        c.parentNode = el;
        const ci = el.childNodes.indexOf(ref);
        el.childNodes.splice(ci >= 0 ? ci : 0, 0, c);
        if (c.nodeType === 1) {
          const ei = el.children.indexOf(ref);
          el.children.splice(ei >= 0 ? ei : 0, 0, c);
        }
        return c;
      },
      remove() {
        if (!el.parentElement) return;
        const p = el.parentElement;
        const ci = p.childNodes.indexOf(el);
        if (ci >= 0) p.childNodes.splice(ci, 1);
        const ei = p.children.indexOf(el);
        if (ei >= 0) p.children.splice(ei, 1);
        el.parentElement = null;
        el.parentNode = null;
      },
      contains(other) {
        for (let c = other; c; c = c.parentElement) if (c === el) return true;
        return false;
      },
      matches(sel) {
        return String(sel || '').split(',').map((s) => s.trim()).filter(Boolean).some((part) => matchesSimple(el, part));
      },
      closest(sel) {
        for (let c = el; c && c.nodeType === 1; c = c.parentElement) if (c.matches(sel)) return c;
        return null;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
          for (const c of node.children) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      dispatchEvent(ev) { for (const fn of [...(listeners.get(ev.type) || [])]) fn(ev); return true; },
      getBoundingClientRect: () => ({ left: 0, top: 2000, right: 200, bottom: 2040, width: 200, height: 40 }),
    };
    return el;
  }

  const doc = {
    hidden: false,
    readyState: 'complete',
    title: 'Antigravity',
    documentElement: null,
    head: null,
    body: null,
    activeElement: null,
    _listeners: new Map(),
    createElement: (tag) => makeEl(tag, doc),
    createTextNode: (v) => ({
      nodeType: 3,
      nodeValue: String(v ?? ''),
      data: String(v ?? ''),
      parentElement: null,
      parentNode: null,
      get isConnected() { return Boolean(this.parentElement?.isConnected); },
    }),
    getElementById: (id) => doc.documentElement.querySelector('#' + id),
    querySelector: (s) => doc.documentElement.querySelector(s),
    querySelectorAll: (s) => doc.documentElement.querySelectorAll(s),
    addEventListener(t, fn) { if (!doc._listeners.has(t)) doc._listeners.set(t, new Set()); doc._listeners.get(t).add(fn); },
    removeEventListener(t, fn) { doc._listeners.get(t)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of [...(doc._listeners.get(ev.type) || [])]) fn(ev); return true; },
  };
  doc.documentElement = makeEl('html', doc);
  doc.head = makeEl('head', doc);
  doc.body = makeEl('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return { doc, html: doc.documentElement, head: doc.head, body: doc.body, makeEl };
}

test('1. thought-client: prunes detached nodes from offUnsubs & enforces 4MiB memCache LRU + hot-reload cap', () => {
  const src = ['thought-markdown-pills.js', 'thought-stream-dom.js', 'thought-client.js'].map((f) => fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', f), 'utf8')).join(';\n');
  const { doc, body } = makeLiteDom();
  const observed = new Set();
  const unobserved = [];

  class MockIO {
    observe(el) { observed.add(el); }
    unobserve(el) { observed.delete(el); unobserved.push(el); }
    disconnect() { observed.clear(); }
  }

  const sb = {
    document: doc,
    innerHeight: 800,
    innerWidth: 1200,
    IntersectionObserver: MockIO,
    setTimeout,
    clearTimeout,
    Map, Set, WeakMap, WeakSet, Array, Object, Math, Number, String, Boolean, JSON, Date,
    __agPrismThoughtBridge: { call: async () => ({ ok: true, entries: {} }) },
  };
  sb.window = sb;
  sb.globalThis = sb;
  vm.runInNewContext(src, sb);

  const api = sb.__agPrismThought;
  assert.ok(api);

  // Create 2 offscreen collapsed thoughts (so watchOff registers them in offUnsubs)
  const makeThought = (text) => {
    const btn = doc.createElement('button');
    btn.setAttribute('data-testid', 'thinking-collapsible-trigger');
    btn.setAttribute('aria-expanded', 'true');
    btn.getBoundingClientRect = () => ({ left: 0, top: 3000, right: 300, bottom: 3040, width: 300, height: 40 });
    const panel = doc.createElement('div');
    panel.textContent = text;
    panel.getBoundingClientRect = () => ({ left: 0, top: 3040, right: 300, bottom: 3100, width: 300, height: 60 });
    body.appendChild(btn);
    body.appendChild(panel);
    return { btn, panel };
  };
  const t1 = makeThought('First offscreen reasoning block');
  makeThought('Latest reasoning block');

  api.sync({ thoughtTranslate: 'machine', thoughtTrigger: 'expand', language: 'zh-CN' });
  api.scanImmediate();
  assert.equal(observed.has(t1.panel), true, 'offscreen panel should be observed via watchOff');

  // Detach t1 -> next scanImmediate prunes offUnsubs and invokes unobserve(t1.panel)
  t1.btn.remove();
  t1.panel.remove();
  api.scanImmediate();
  assert.equal(observed.has(t1.panel), false, 'detached panel must be pruned from offUnsubs');
  assert.ok(unobserved.includes(t1.panel), 'unobserve must be called when pruning detached panel');

  // 4MiB memCache LRU cap + hot-reload inheritance check
  const bigVal = 'x'.repeat(1024 * 1024);
  for (let i = 0; i < 6; i++) api.__memCache.set(`hot_k_${i}`, bigVal);
  // Reload thought-client in the same sandbox: __memCache inheritance must pass through setMemCache and cap at <= 4 MiB chars
  vm.runInNewContext(src, sb);
  const api2 = sb.__agPrismThought;
  let totalChars = 0;
  for (const [k, v] of api2.__memCache.entries()) totalChars += k.length + v.length;
  assert.ok(totalChars <= 4 * 1024 * 1024, `Hot-reloaded memCache (${totalChars} chars) must respect 4 MiB char limit`);
  assert.equal(api2.__memCache.has('hot_k_0'), false, 'Oldest entries must be evicted by LRU on hot-reload');
  assert.equal(api2.__memCache.has('hot_k_5'), true, 'Newest entries must be retained');
  api2.destroy();
});

test('2. dom-bus: removes 32-item lazy gate and prunes disconnected nodes on obsSz/obsVis even with <32 nodes', () => {
  const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));
  const { doc, body } = makeLiteDom();
  const roUnobserved = [];
  const ioUnobserved = [];

  class MockRO {
    observe() {}
    unobserve(el) { roUnobserved.push(el); }
    disconnect() {}
  }
  class MockIO {
    observe() {}
    unobserve(el) { ioUnobserved.push(el); }
    disconnect() {}
  }
  let nowVal = 10000;
  const origPerfNow = performance.now.bind(performance);
  performance.now = () => nowVal;
  const win = {
    document: doc,
    ResizeObserver: MockRO,
    IntersectionObserver: MockIO,
    performance: { now: () => nowVal },
    addEventListener() {},
    removeEventListener() {},
  };
  const bus = domBusMod.createInstance(doc, win);
  try {
    const a = doc.createElement('div');
    const b = doc.createElement('div');
    const c = doc.createElement('div');
    body.appendChild(a);
    body.appendChild(b);
    body.appendChild(c);

    bus.observeSize(a, () => {});
    bus.observeVisibility(b, () => {});
    a.remove();
    b.remove();

    // Advance past 1000ms throttle -> registering a 3rd node (<32 total) must prune detached a & b
    nowVal += 1200;
    const u3 = bus.observeSize(c, () => {});
    assert.ok(roUnobserved.includes(a), 'observeSize must prune detached size node even with <32 total entries');
    assert.ok(ioUnobserved.includes(b), 'observeSize/pruneOffUnsubs must prune detached vis node even with <32 total entries');
    u3();
  } finally {
    bus.dispose();
    performance.now = origPerfNow;
  }
});

test('3. host-i18n, smooth-caret, omni-client: prune disconnected observers & mountedAuxSwitches', async () => {
  // 3a. host-i18n _pruneScObs frees 48-slot cap when nodes disconnect
  const hostI18n = require(path.join(ROOT, 'vendor', 'host-i18n', 'host-i18n-runtime.js'));
  const { doc, body } = makeLiteDom();
  const disconnectedMos = [];
  let createdMos = 0;
  class MockMO {
    constructor(cb) { this.cb = cb; this.disconnected = false; createdMos++; }
    observe() {}
    disconnect() { this.disconnected = true; disconnectedMos.push(this); }
    takeRecords() { return []; }
  }
  const win = {
    document: doc,
    MutationObserver: MockMO,
    requestAnimationFrame: (cb) => { cb(); return 1; },
    cancelAnimationFrame() {},
    setTimeout,
    clearTimeout,
  };
  const scEls = [];
  for (let i = 0; i < 48; i++) {
    const el = doc.createElement('div');
    el.setAttribute('data-testid', 'worked-for-collapsible');
    el.textContent = `Worked for ${i}s`;
    body.appendChild(el);
    scEls.push(el);
  }
  const ctrl = hostI18n.mountHostI18n({ doc, root: win, mode: 'on', locale: 'zh-CN', MutationObserver: MockMO });
  const beforeDetachMos = createdMos;
  assert.ok(beforeDetachMos >= 48);

  // Detach 10 nodes and attach 5 new ones via incremental scan/observe
  for (let i = 0; i < 10; i++) scEls[i].remove();
  const extraEls = [];
  for (let i = 0; i < 5; i++) {
    const el = doc.createElement('div');
    el.setAttribute('data-testid', 'worked-for-collapsible');
    el.textContent = `Worked for new ${i}s`;
    body.appendChild(el);
    extraEls.push(el);
  }
  ctrl.scan();
  assert.ok(disconnectedMos.length >= 10, '_pruneScObs must disconnect observers of detached elements');
  assert.ok(createdMos >= beforeDetachMos + 5, 'Freed slots must allow observing new _SC_SEL elements');
  ctrl.destroy();

  // 3b. smooth-caret pruneGeoObs cleans detached editors from sO/oS
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevRo = globalThis.ResizeObserver;
  const prevCs = globalThis.getComputedStyle;
  const roUnobs = [];
  try {
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve(el) { roUnobs.push(el); }
      disconnect() {}
    };
    globalThis.getComputedStyle = () => ({ paddingLeft: '6px', paddingRight: '6px', paddingTop: '8px', fontSize: '14px', lineHeight: '22px' });
    const caretEnv = makeLiteDom();
    const origCaretQsa = caretEnv.doc.querySelectorAll;
    caretEnv.doc.querySelectorAll = (sel) => {
      if (sel === '[data-testid="agent-input-box"] [contenteditable="true"]') {
        return origCaretQsa('[data-testid="agent-input-box"]').flatMap((box) => box.querySelectorAll('[contenteditable="true"]'));
      }
      return origCaretQsa(sel);
    };
    const mkInput = () => {
      const box = caretEnv.doc.createElement('div');
      box.setAttribute('data-testid', 'agent-input-box');
      const ed = caretEnv.doc.createElement('div');
      ed.setAttribute('contenteditable', 'true');
      ed.contains = (n) => ed === n;
      ed.getBoundingClientRect = () => ({ left: 10, top: 10, right: 210, bottom: 50, width: 200, height: 40 });
      box.getBoundingClientRect = () => ({ left: 10, top: 10, right: 210, bottom: 50, width: 200, height: 40 });
      box.appendChild(ed);
      caretEnv.body.appendChild(box);
      return { box, ed };
    };
    const inp1 = mkInput();
    const inp2 = mkInput();
    caretEnv.doc.activeElement = inp1.ed;
    caretEnv.doc.getSelection = () => ({ rangeCount: 0, isCollapsed: true });
    globalThis.document = caretEnv.doc;
    globalThis.window = { devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} };
    require(path.join(ROOT, 'smooth-caret.js'));
    const caretCtl = globalThis.__agPrismSmoothCaret.createSmoothCaretController({
      isDestroyed: () => false,
      isEnabled: () => true,
      setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
      runGuardedMut: (fn) => fn(),
    });
    caretCtl.measureSnapshot(true, true);
    // Detach inp1 and switch focus to inp2 -> pruneGeoObs must unobserve inp1.ed / inp1.box
    inp1.box.remove();
    caretEnv.doc.activeElement = inp2.ed;
    caretCtl.measureSnapshot(false, true);
    assert.ok(roUnobs.includes(inp1.ed) || roUnobs.includes(inp1.box), 'smooth-caret must unobserve detached editor on focus switch');
    caretCtl.teardown();
  } finally {
    globalThis.document = prevDoc;
    globalThis.window = prevWin;
    globalThis.ResizeObserver = prevRo;
    globalThis.getComputedStyle = prevCs;
  }

  // 3c. omni-client pruneDisconnectedHighlights unmounts detached mountedAuxSwitches
  const { createOmniClient } = require(path.join(ROOT, 'vendor', 'omni-viewer', 'omni-client.js'));
  const omniDom = makeLiteDom();
  const auxUnobserved = [];
  const auxShell = omniDom.doc.createElement('div');
  auxShell.className = 'relative h-full w-full';
  auxShell.setAttribute('data-omni-path', '/workspace/report.pdf');
  auxShell.getBoundingClientRect = () => ({ left: 0, top: 0, right: 600, bottom: 400, width: 600, height: 400 });
  const unsupported = omniDom.doc.createElement('div');
  unsupported.setAttribute('data-testid', 'binary-file-no-preview');
  unsupported.setAttribute('data-omni-aux-file', '/workspace/report.pdf');
  auxShell.appendChild(unsupported);
  omniDom.body.appendChild(auxShell);
  const origDateNow = Date.now;
  let fakeNow = origDateNow();
  Date.now = () => fakeNow;
  const omniMos = [];
  const omniWin = {
    document: omniDom.doc,
    location: { href: 'file:///C:/workspace/index.html', origin: 'file://', search: '', hash: '', host: '', hostname: '' },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; omniMos.push(this); }
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class {
      observe() {}
      unobserve(el) { auxUnobserved.push(el); }
      disconnect() {}
    },
    __agPrismOmniBridge: { call: async () => ({ ok: true, size: 128, baseUrl: 'http://127.0.0.1:43199', token: 'tok' }) },
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: (cb) => setTimeout(() => cb(16), 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
  };
  const omniClient = createOmniClient({ window: omniWin, document: omniDom.doc });
  try {
    omniClient.sync({ omniModule: 'on', linkTarget: 'builtin' }, { baseUrl: 'http://127.0.0.1:43199', token: 'tok' });
    assert.equal(omniDom.doc.body.querySelectorAll('[data-testid="ag-omni-aux-layer"]').length, 1);
    // Detach host shell, advance past 3000ms prune throttle, and emit DOM mutation -> incremental scan triggers pruneDisconnectedHighlights()
    auxShell.remove();
    fakeNow += 3500;
    const sibling = omniDom.doc.createElement('div');
    omniDom.body.appendChild(sibling);
    for (const mo of omniMos) mo.cb([{ type: 'childList', target: omniDom.body, addedNodes: [sibling], removedNodes: [] }]);
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(omniDom.doc.body.querySelectorAll('[data-testid="ag-omni-aux-layer"]').length, 0, 'Detached aux switch layer must be removed on prune');
    assert.ok(auxUnobserved.includes(auxShell), 'Detached aux switch must unobserve ResizeObserver');
  } finally {
    Date.now = origDateNow;
    omniClient.destroy();
  }
});

test('4. swarm-session-manager + browser-discovery: deduplicates concurrent same-logicalKey attaches & detaches old targetId on rebuild', async () => {
  const { SwarmSessionManager } = await import('../src/daemon/swarm-session-manager.mjs');
  const { handleBrowserTargetEvent, normalizeSwarmLogicalKey } = await import('../src/daemon/browser-discovery.mjs');
  const cdp = require(path.join(ROOT, 'cdp.js'));

  assert.equal(
    normalizeSwarmLogicalKey('plugin://swarm--swarm_board-4808/?token=t1&conversationId=c1#frag'),
    normalizeSwarmLogicalKey('plugin://swarm--swarm_board-4808/?token=t2&conversationId=c1')
  );

  const logs = [];
  const detachedSessionIds = [];
  const evalCounts = [];
  let seq = 1;
  const fakeBrowser = {
    closed: false,
    async send(method, params = {}) {
      if (method === 'Target.attachToTarget') {
        await new Promise((r) => setTimeout(r, 15));
        return { sessionId: `sid-${seq++}` };
      }
      if (method === 'Target.detachFromTarget') {
        detachedSessionIds.push(params.sessionId);
        return {};
      }
      if (method === 'Runtime.evaluate') {
        const expr = String(params.expression || '');
        if (expr.includes('__agPrismSwarmI18n')) return { result: { value: { mounted: false } } };
        evalCounts.push(expr.length);
        return { result: { value: { ok: true, status: 'active' } } };
      }
      return {};
    },
    onSessionEvent() {},
    offSession() {},
  };

  const mgr = new SwarmSessionManager({
    getBrowserSession: () => fakeBrowser,
    isRunning: () => true,
    getCdp: () => ({
      isSwarmSidecarUrl: cdp.isSwarmSidecarUrl,
      shouldEnableSwarmI18n: () => true,
      buildSwarmI18nExpression: () => '(() => ({ ok: true, status: "active" }))()',
      readConfig: () => ({ hostLocalization: 'on', language: 'zh-CN' }),
      redactSensitiveUrl: (u) => u,
    }),
    log: (m) => logs.push(m),
    attachDebounceMs: 0,
  });

  // 4a. Concurrent double trigger within 2ms for same logicalKey (even different targetIds) -> only 1 attach & 1 log
  const infoA = { targetId: 'sw-a', type: 'iframe', title: 'Swarm', url: 'plugin://swarm--swarm_board-4808/?token=t1&conversationId=c1' };
  const infoB = { targetId: 'sw-b', type: 'iframe', title: 'Swarm', url: 'plugin://swarm--swarm_board-4808/?token=t2&conversationId=c1' };
  await Promise.all([
    mgr.attachSwarmTarget(infoA),
    new Promise((r) => setTimeout(r, 2)).then(() => mgr.attachSwarmTarget(infoB)),
  ]);
  assert.equal(logs.filter((l) => l.includes('[✓] Attached Swarm board i18n')).length, 1, 'Concurrent same-logicalKey attach must log once');
  assert.equal(evalCounts.length, 1, 'Concurrent same-logicalKey attach must inject once');
  assert.equal(mgr.swarmSessions.size, 1);

  // 4b. Sequential hot-rebuild with new targetId & new token -> attaches new target first, THEN detaches old targetId
  await mgr.attachSwarmTarget(infoB);
  assert.deepEqual(detachedSessionIds, ['sid-1'], 'Old targetId session must be detached only after rebuilt targetId attaches');
  assert.equal(mgr.swarmSessions.has('sw-a'), false);
  assert.equal(mgr.swarmSessions.has('sw-b'), true);

  // 4b-2. Separate parent window browserContextId opening same Swarm URL must NOT evict the first window session
  const infoWin2 = { targetId: 'sw-win2', browserContextId: 'win-2', type: 'iframe', title: 'Swarm 2', url: 'plugin://swarm--swarm_board-4808/?token=t4&conversationId=c1' };
  await mgr.attachSwarmTarget(infoWin2);
  assert.equal(mgr.swarmSessions.has('sw-b'), true, 'Different parent window must not evict window 1 Swarm session');
  assert.equal(mgr.swarmSessions.has('sw-win2'), true);

  // 4b-3. Failed new targetId attach must preserve existing session instead of detaching blindly
  const failAttachMgr = new SwarmSessionManager({
    getBrowserSession: () => ({
      closed: false,
      async send(method) {
        if (method === 'Target.attachToTarget') throw new Error('attach boom');
        return {};
      },
      onSessionEvent() {},
      offSession() {},
    }),
    isRunning: () => true,
    getCdp: () => ({
      isSwarmSidecarUrl: cdp.isSwarmSidecarUrl,
      shouldEnableSwarmI18n: () => true,
      buildSwarmI18nExpression: () => '(() => ({ ok: true }))()',
      readConfig: () => ({ hostLocalization: 'on', language: 'zh-CN' }),
      redactSensitiveUrl: (u) => u,
    }),
    attachDebounceMs: 0,
  });
  failAttachMgr.swarmSessions.set('sw-old', { targetId: 'sw-old', sessionId: 'sid-old', logicalKey: mgr.swarmSessions.get('sw-b').logicalKey, session: { closed: false } });
  await failAttachMgr.attachSwarmTarget({ targetId: 'sw-new', type: 'iframe', url: 'plugin://swarm--swarm_board-4808/?token=t9&conversationId=c1' });
  assert.equal(failAttachMgr.swarmSessions.has('sw-old'), true, 'Failed attach must not detach healthy prior session');

  // 4c. browser-discovery cleans up old tid & _swarmLogicalTargets on rebuild/targetDestroyed, while keeping same-tid token change
  const forwarded = [];
  const listeners = new Map();
  const reg = {
    sessions: new Map(),
    _swarmTargetUrls: new Map(),
    _deps: {
      isSwarmTargetInfo: (info) => cdp.isSwarmSidecarUrl(info?.url),
      hasSwarmSession: (tid) => reg._swarmTargetUrls.has(tid),
      onSwarmTargetEvent: async (info) => forwarded.push(info.targetId),
      onSwarmCleanupLocal: () => {},
    },
  };
  handleBrowserTargetEvent(reg, { targetInfo: infoA });
  assert.equal(reg._swarmTargetUrls.has('sw-a'), true);
  handleBrowserTargetEvent(reg, { targetInfo: infoB });
  assert.equal(reg._swarmTargetUrls.has('sw-a'), false, 'New tid for same logicalKey must clean old tid URL cache');
  assert.equal(reg._swarmTargetUrls.has('sw-b'), true);
  handleBrowserTargetEvent(reg, { targetInfo: { ...infoB, url: 'plugin://swarm--swarm_board-4808/?token=t3&conversationId=c1' } });
  assert.equal(forwarded.length, 3, 'Same tid token change must still forward');
  assert.equal(reg._swarmLogicalTargets.size, 1);
  // Simulate targetDestroyed cleanup via browser-discovery listener pattern
  const regDestroyTest = {
    sessions: new Map(),
    browserSession: null,
    _deps: {
      isRunning: () => true,
      getCdp: () => ({
        getBrowserWsUrl: async () => 'ws://127.0.0.1:5190/devtools/browser/1',
        CdpSession: {
          connect: async () => ({
            closed: false,
            on(ev, fn) { listeners.set(ev, fn); },
            async send() { return {}; },
            close() { this.closed = true; },
          }),
        },
        isSwarmSidecarUrl: cdp.isSwarmSidecarUrl,
      }),
      isSwarmTargetInfo: (info) => cdp.isSwarmSidecarUrl(info?.url),
      hasSwarmSession: (tid) => regDestroyTest._swarmTargetUrls?.has(tid) || false,
      onSwarmTargetEvent: async () => {},
      onSwarmCleanupLocal: () => {},
      onSwarmCloseAllLocal: () => {},
    },
    handleBrowserTargetEvent(p) { return handleBrowserTargetEvent(this, p); },
  };
  const { ensureBrowserDiscovery, closeBrowserDiscovery } = await import('../src/daemon/browser-discovery.mjs');
  await ensureBrowserDiscovery(regDestroyTest, 5190);
  regDestroyTest.handleBrowserTargetEvent({ targetInfo: infoB });
  assert.equal(regDestroyTest._swarmLogicalTargets.size, 1);
  listeners.get('Target.targetDestroyed')({ targetId: 'sw-b' });
  assert.equal(regDestroyTest._swarmLogicalTargets.size, 0, 'Target.targetDestroyed must clean _swarmLogicalTargets reverse index');
  closeBrowserDiscovery(regDestroyTest);
});

test('5. conv-aura: keeps static non-zero glow visible with 0 timers on settled sleep and immediately releases backing on hidden/ambient=0/motion=off', () => {
  const convAuraSrc = fs.readFileSync(path.join(ROOT, 'conv-aura.js'), 'utf8');
  const rippleCore = require(path.join(ROOT, 'ripple-core.js'));
  let now = 1000, seq = 1, ambientVal = 1, motionOn = true;
  const timers = new Map(), rafs = new Map();
  const clock = {
    performance: { now: () => now },
    setTimeout(fn, ms = 0) { const id = seq++; timers.set(id, { fn, due: now + Math.max(0, Number(ms) || 0) }); return id; },
    clearTimeout(id) { timers.delete(id); },
    requestAnimationFrame(fn) { const id = seq++; rafs.set(id, fn); return id; },
    cancelAnimationFrame(id) { rafs.delete(id); },
    advance(deltaMs, tickMs = 16) {
      const end = now + deltaMs;
      while (now < end) {
        let nextT = null;
        for (const [id, t] of timers.entries()) if (t.due <= end && (!nextT || t.due < nextT.t.due)) nextT = { id, t };
        const nextR = rafs.size > 0 ? Math.min(end, now + tickMs) : Infinity;
        if (nextT && nextT.t.due <= nextR) { now = nextT.t.due; timers.delete(nextT.id); nextT.t.fn(); }
        else if (nextR < Infinity) { now = nextR; const ls = [...rafs.entries()]; rafs.clear(); for (const [, fn] of ls) fn(now); }
        else now = end;
      }
    },
  };

  const { doc, html, body } = makeLiteDom();
  doc.hasFocus = () => true;
  const seat = doc.createElement('div'); seat.clientWidth = 900; seat.clientHeight = 600;
  const conv = doc.createElement('div'); conv.clientWidth = 900; conv.clientHeight = 600;
  conv.setAttribute('data-testid', 'conversation-view');
  seat.appendChild(conv);
  body.appendChild(seat);

  const sb = {
    document: doc,
    devicePixelRatio: 1,
    performance: clock.performance,
    requestAnimationFrame: clock.requestAnimationFrame,
    cancelAnimationFrame: clock.cancelAnimationFrame,
    setTimeout: clock.setTimeout,
    clearTimeout: clock.clearTimeout,
    addEventListener() {},
    removeEventListener() {},
    WeakMap, WeakSet, Map, Set, Array, Object, Math, Number, String, Boolean, Date,
  };
  sb.window = sb;
  sb.globalThis = sb;
  vm.runInNewContext(convAuraSrc, sb);

  const ctl = sb.__agPrismConvAura.createConvAuraController({
    isDestroyed: () => false,
    isHomeRippleEnabled: () => true,
    isMotionStandardOrUltra: () => motionOn,
    isDarkTheme: () => true,
    getAmbientIntensity: () => ambientVal,
    getSpectrumMode: () => 'default',
    rippleCore: {
      resolveHorizonDpr: rippleCore.resolveHorizonDpr,
      mountBrandHorizonGlow: (cv) => ({
        mode: 'webgl2',
        resize(w, h, dpr) { cv.width = Math.max(1, Math.round(w * dpr)); cv.height = Math.max(1, Math.round(h * dpr)); },
        releaseBackingStore() { cv.width = 0; cv.height = 0; },
        invalidate() {}, clear() {}, draw() {}, drawStaticSnapshot() {}, dispose() {},
      }),
    },
    setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
    runGuardedMut: (fn) => fn(),
  });

  try {
    ctl.sync();
    const inst = ctl.getInstance();
    assert.ok(inst.canvas.width > 0 && inst.canvas.height > 0);
    // Focused quality/balanced idle keeps gentle breathing (#213), then performance mode settles to 0fps with 0 timers & visible static glow
    clock.advance(1500, 16);
    assert.equal(inst.sleeping, false);
    assert.ok(inst.canvas.width > 0 && inst.canvas.height > 0);
    html.setAttribute('data-ag-cs-perf-mode', 'performance');
    ctl.wake(true);
    clock.advance(1500, 16);
    assert.equal(inst.sleeping, true);
    assert.equal(timers.size, 0, 'Settled sleep must leave 0 pending timers');
    assert.equal(inst.backingReleased, false, 'Visible static glow must not be blanked to 0x0 on settled sleep');
    assert.ok(inst.canvas.width > 0 && inst.canvas.height > 0);
    html.removeAttribute('data-ag-cs-perf-mode');

    // ambient=0 -> immediate synchronous release & 0 timers
    ambientVal = 0;
    ctl.wake(true);
    assert.equal(inst.sleepReason, 'ambient-zero');
    assert.equal(inst.backingReleased, true);
    assert.equal(inst.canvas.width, 0);
    assert.equal(timers.size, 0);

    // motion=off -> immediate synchronous release & 0 timers; wake restores when re-enabled
    ambientVal = 1;
    ctl.wake(true);
    assert.equal(inst.backingReleased, false);
    motionOn = false;
    ctl.sync();
    assert.equal(inst.backingReleased, true, 'motion=off must release backing synchronously');
    assert.equal(timers.size, 0);

    motionOn = true;
    ctl.wake(true);
    assert.equal(inst.backingReleased, false);
    assert.ok(inst.canvas.width > 0 && inst.canvas.height > 0);
    assert.ok(html.isConnected);
  } finally {
    ctl.unmount();
  }
});

test('6. trajectory-reader, telemetry-cache, channel-orchestrator: excludes subtrajectories, 60s/force idle release, zero hashSrc copy', async () => {
  // 6a. TrajectoryReader
  const { TrajectoryReader } = await import('../vendor/pulse-dashboard/sidecars/panel/trajectory-reader.mjs');
  const rpcCalls = [];
  const reader = new TrajectoryReader({
    now: () => 100000,
    discover: async () => ({ pid: 1, port: 4321, csrf: 'tok' }),
    call: async (method, body) => {
      rpcCalls.push({ method, body });
      return { trajectorySummaries: { c1: { stepCount: 0, status: 'CASCADE_RUN_STATUS_IDLE' } } };
    },
  });
  assert.equal(reader.maxSummaryEntries, 512);
  await reader.summary('c1');
  assert.equal(rpcCalls[0].method, 'GetAllCascadeTrajectories');
  assert.equal(rpcCalls[0].body.excludeSubtrajectories, true, 'TrajectoryReader must default excludeSubtrajectories: true');

  const readerWithSubs = new TrajectoryReader({
    now: () => 100000,
    discover: async () => ({ pid: 1, port: 4321, csrf: 'tok' }),
    call: async (method, body) => {
      rpcCalls.push({ method, body });
      if (method === 'GetAllCascadeTrajectories') {
        return body.excludeSubtrajectories
          ? { trajectorySummaries: { c1: { stepCount: 0, status: 'CASCADE_RUN_STATUS_IDLE' } } }
          : { trajectorySummaries: { c1: { stepCount: 0, status: 'CASCADE_RUN_STATUS_IDLE' }, sub1: { stepCount: 0, status: 'CASCADE_RUN_STATUS_IDLE' } } };
      }
      return { steps: [], generatorMetadata: [] };
    },
  }, { includeSubtrajectories: true });
  await readerWithSubs.summary('c1');
  assert.equal(rpcCalls[1].body.excludeSubtrajectories, false);

  // Separate summary cache buckets: nosub bucket must not serve stale subtrajectories or block sub fallback in read()
  const subDetailCalls = [];
  const readerBucket = new TrajectoryReader({
    now: () => 100000,
    discover: async () => ({ pid: 1, port: 4321, csrf: 'tok' }),
    call: async (method, body) => {
      subDetailCalls.push({ method, body });
      if (method === 'GetAllCascadeTrajectories') {
        return body.excludeSubtrajectories
          ? { trajectorySummaries: { main1: { stepCount: 0, status: 'CASCADE_RUN_STATUS_IDLE' } } }
          : { trajectorySummaries: { main1: { stepCount: 0, status: 'CASCADE_RUN_STATUS_IDLE' }, sub1: { stepCount: 0, status: 'CASCADE_RUN_STATUS_IDLE' } } };
      }
      return { steps: [], generatorMetadata: [] };
    },
  });
  await readerBucket.summary('main1');
  const subSummary = await readerBucket.read('sub1');
  assert.equal(subSummary.status, 'CASCADE_RUN_STATUS_IDLE');
  assert.equal(subDetailCalls.some((c) => c.method === 'GetAllCascadeTrajectories' && c.body.excludeSubtrajectories === true), true);
  assert.equal(subDetailCalls.some((c) => c.method === 'GetAllCascadeTrajectories' && c.body.excludeSubtrajectories === false), true);

  // 6b. releaseIdleTelemetry 60s threshold & force=true
  const { releaseIdleTelemetry } = await import('../src/daemon/telemetry-cache.mjs');
  let disposed = 0;
  const mkTel = (idleMs) => ({
    _entryStores: new Map(),
    _lazyStore: { dispose() { disposed++; }, background: { active: false } },
    _lazyUsage: { dispose() { disposed++; }, syncing: false, ledger: { diskWrites: 0, diskSummaryPending: false } },
    _lazyLsClient: null,
    _backendSummariesCache: { list: [] },
    _scopedTrajCache: new Map([['k', { v: 1 }]]),
    _scopedTrajInFlight: new Map(),
    _usageDiskCache: { scopes: { local: {} } },
    _telemetryInFlight: 0,
    _lastTelemetryActivityAt: Date.now() - idleMs,
  });

  const freshTel = mkTel(30000);
  assert.equal(releaseIdleTelemetry(freshTel, false), false, 'Must not soft-release before 60s');
  assert.equal(releaseIdleTelemetry(freshTel, true), true, 'force=true must clear immediately');
  assert.equal(freshTel._lazyStore, null);
  assert.equal(freshTel._scopedTrajCache.size, 0);
  assert.equal(freshTel._usageDiskCache, null);

  const idle65Tel = mkTel(65000);
  assert.equal(releaseIdleTelemetry(idle65Tel, false), true, 'Must soft-release after 60s idle');

  const inflightTel = mkTel(90000);
  inflightTel._telemetryInFlight = 1;
  assert.equal(releaseIdleTelemetry(inflightTel, true), false, 'Must protect in-flight RPC even when force=true');

  const syncingTel = mkTel(90000);
  syncingTel._lazyUsage.syncing = true;
  assert.equal(releaseIdleTelemetry(syncingTel, true), false, 'Must protect active usage sync even when force=true');

  const bgTel = mkTel(90000);
  bgTel._lazyStore.background.active = true;
  assert.equal(releaseIdleTelemetry(bgTel, true), false, 'Must protect active background collection even when force=true');

  // 6c. ChannelOrchestrator zero duplicate hashSrc copy
  const { ChannelOrchestrator } = await import('../src/daemon/channel-orchestrator.mjs');
  const orch = new ChannelOrchestrator({
    rootDir: ROOT,
    getCdp: () => ({}),
  });
  const bigExpr = '/* thought payload */ ' + 'a'.repeat(50000);
  orch.setChannelExpr('thought', bigExpr);
  const slot = orch._getSlot('thought');
  assert.equal(slot.hashSrc, '', 'setChannelExpr must NOT duplicate full expression string into slot.hashSrc');
  assert.equal(orch.getChannelHashSource('thought'), bigExpr, 'getChannelHashSource must remain backward-compatible');
  const h1 = orch.getChannelExprHash('thought');
  assert.ok(h1 && h1 === slot.hash);
  assert.equal(slot.hashSrc, '', 'getChannelExprHash must hit slot.hash without populating duplicate slot.hashSrc');
});

test('7. partitions-client: focus poll interval >= 8000ms and stops on blur/hidden', () => {
  const { mountProjectPartitions } = require(path.join(ROOT, 'vendor', 'project-partitions', 'partitions-client.js'));
  const { doc, html } = makeLiteDom();
  const intervals = new Map();
  let intervalSeq = 1;
  const win = {
    document: doc,
    location: { href: 'file:///C:/workspace/index.html', search: '' },
    setInterval(fn, ms) { const id = intervalSeq++; intervals.set(id, { fn, ms }); return id; },
    clearInterval(id) { intervals.delete(id); },
    addEventListener(t, fn) { if (!win._l) win._l = new Map(); if (!win._l.has(t)) win._l.set(t, new Set()); win._l.get(t).add(fn); },
    removeEventListener(t, fn) { win._l?.get(t)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of [...(win._l?.get(ev.type) || [])]) fn(ev); },
    requestAnimationFrame: (cb) => { cb(); return 1; },
    cancelAnimationFrame() {},
  };
  const ctl = mountProjectPartitions({ doc, win, config: { projectPartitions: 'on', language: 'en' } });
  try {
    assert.equal(intervals.size, 1);
    const pollMs = [...intervals.values()][0].ms;
    assert.ok(pollMs >= 8000, `Partitions fallback poll (${pollMs}ms) must be >= 8000ms`);
    win.dispatchEvent({ type: 'blur' });
    assert.equal(intervals.size, 0, 'blur must immediately clear partition poll interval');
    win.dispatchEvent({ type: 'focus' });
    assert.equal(intervals.size, 1);
    doc.hidden = true;
    doc.dispatchEvent({ type: 'visibilitychange' });
    assert.equal(intervals.size, 0, 'hidden must clear partition poll interval');
    doc.hidden = false;
    html.setAttribute('data-ag-cs-win-blur', '1');
    doc.dispatchEvent({ type: 'visibilitychange' });
    assert.equal(intervals.size, 0, 'data-ag-cs-win-blur="1" must keep polling stopped');
  } finally {
    ctl.destroy();
  }
});

test('8. host-perf-accelerator: offscreen collapsed non-message contain:layout style & blur offload exempting running indicators', () => {
  const hostPerf = require(path.join(ROOT, 'src', 'runtime', 'host-perf-accelerator.js'));
  const { doc, html, body } = makeLiteDom();
  let ripplePaused = 0, rippleResumed = 0, stagePaused = 0, stageResumed = 0;
  const winListeners = new Map();
  const win = {
    document: doc,
    __agPrismRippleHost: { pause() { ripplePaused++; }, resume() { rippleResumed++; } },
    __agPrismLivingStage: { pause() { stagePaused++; }, resume() { stageResumed++; } },
    IntersectionObserver: class { observe() {} unobserve() {} disconnect() {} },
    MutationObserver: class { observe() {} disconnect() {} },
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of [...(winListeners.get(ev.type) || [])]) fn(ev); },
  };

  const collapsedTool = doc.createElement('div');
  collapsedTool.setAttribute('aria-expanded', 'false');
  collapsedTool.setAttribute('data-testid', 'tool-group-collapsible');
  const collapsedMsg = doc.createElement('div');
  collapsedMsg.setAttribute('aria-expanded', 'false');
  collapsedMsg.setAttribute('data-testid', 'assistant-message');
  const collapsedPre = doc.createElement('pre');
  collapsedPre.setAttribute('aria-expanded', 'false');
  const collapsedWrapperWithCode = doc.createElement('div');
  collapsedWrapperWithCode.setAttribute('aria-expanded', 'false');
  collapsedWrapperWithCode.appendChild(doc.createElement('code'));
  body.appendChild(collapsedTool);
  body.appendChild(collapsedMsg);
  body.appendChild(collapsedPre);
  body.appendChild(collapsedWrapperWithCode);

  const blurEvents = [];
  doc.addEventListener('ag-prism-host-perf-blur', (ev) => blurEvents.push(ev.detail));

  const ctl = hostPerf.mountHostPerfAccelerator({ doc, root: win, config: { hostPerf: 'on', performanceMode: 'balanced' } });
  assert.equal(/content-visibility\s*:/i.test(hostPerf.HOST_PERF_CSS), false);
  assert.equal(/contain\s*:\s*paint/i.test(hostPerf.HOST_PERF_CSS), false);
  assert.ok(hostPerf.HOST_PERF_CSS.includes('[data-ag-hp-offscreen="1"][aria-expanded="false"]:not([data-testid*="turn"]):not([data-testid*="message"]):not(pre):not(code){contain:layout style}'));
  assert.ok(hostPerf.HOST_PERF_CSS.includes('[data-ag-cs-perf-mode="performance"][data-ag-hp-blur="1"]'));

  ctl._onIntersect([{ target: collapsedTool, isIntersecting: false }]);
  assert.equal(collapsedTool.getAttribute('data-ag-hp-offscreen'), '1', 'Collapsed offscreen tool shell should receive offscreen mark for safe containment');
  assert.equal(collapsedMsg.getAttribute('data-ag-hp-offscreen'), null, 'Message container must not be tracked for collapse containment');
  assert.equal(collapsedPre.getAttribute('data-ag-hp-offscreen'), null, '<pre> must not be tracked for collapse containment');
  assert.equal(collapsedWrapperWithCode.getAttribute('data-ag-hp-offscreen'), null, 'Container wrapping <code> must not be tracked for collapse containment');

  // Balanced mode blur pauses Prism decorative hosts ONLY without setting host data-ag-hp-blur="1"
  win.dispatchEvent({ type: 'blur' });
  assert.equal(html.getAttribute('data-ag-hp-blur'), null, 'Balanced mode must NOT freeze host CSS animations on blur');
  assert.equal(ripplePaused, 1);
  assert.equal(stagePaused, 1);
  assert.equal(blurEvents.at(-1)?.blurred, true);

  // Performance mode blur enables host data-ag-hp-blur="1" (still CSS-exempting running indicators)
  ctl.sync({ hostPerf: 'on', performanceMode: 'performance' });
  assert.equal(html.getAttribute('data-ag-hp-blur'), '1');
  assert.ok(hostPerf.HOST_PERF_CSS.includes('status-loading-spinner'));

  // Window focus restores immediately
  win.dispatchEvent({ type: 'focus' });
  assert.equal(html.getAttribute('data-ag-hp-blur'), null);
  assert.equal(rippleResumed, 1);
  assert.equal(stageResumed, 1);
  assert.equal(blurEvents.at(-1)?.blurred, false);

  // Destroy cleans attributes and listeners
  win.dispatchEvent({ type: 'blur' });
  ctl.destroy();
  assert.equal(html.getAttribute('data-ag-hp-blur'), null);
  assert.equal(html.getAttribute('data-ag-cs-host-perf'), null);
  assert.equal(collapsedTool.getAttribute('data-ag-hp-offscreen'), null);
  assert.equal(winListeners.get('blur')?.size || 0, 0);
  assert.equal(winListeners.get('focus')?.size || 0, 0);
});
