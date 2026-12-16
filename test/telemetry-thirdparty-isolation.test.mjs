import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const { getChannelTeardownExpression } = require(path.join(ROOT, 'src', 'channels', 'teardown.cjs'));
const telemetryMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'inline-fallback.js'));
const hostI18nMod = require(path.join(ROOT, 'vendor', 'host-i18n', 'host-i18n-runtime.js'));

function createIsolationDom({ withStyleRemoveProperty = true } = {}) {
  function matchSimple(el, tok) {
    if (!el || el.nodeType !== 1 || !tok) return false;
    let rest = tok.trim();
    if (!rest) return false;
    const tagM = /^[a-zA-Z0-9-]+/.exec(rest);
    if (tagM) {
      if (el.tagName !== tagM[0].toUpperCase()) return false;
      rest = rest.slice(tagM[0].length);
    }
    while (rest) {
      if (rest[0] === '#') {
        const m = /^#([a-zA-Z0-9_-]+)/.exec(rest);
        if (!m || el.id !== m[1]) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '.') {
        const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
        if (!m || !el.classList.contains(m[1])) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '[') {
        const m = /^\[([a-zA-Z0-9_-]+)(?:([\^*])?=["']?([^"'\]]*)["']?)?\]/.exec(rest);
        if (!m) return false;
        const val = el.getAttribute(m[1]);
        if (val === null) return false;
        if (m[2] === '^' && !val.startsWith(m[3])) return false;
        else if (m[2] === '*' && !val.includes(m[3])) return false;
        else if (!m[2] && m[3] !== undefined && val !== m[3]) return false;
        rest = rest.slice(m[0].length);
      } else {
        return false;
      }
    }
    return true;
  }

  function matchSel(el, sel) {
    return String(sel || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .some((part) => {
        const idx = part.lastIndexOf('>');
        if (idx >= 0) {
          const left = part.slice(0, idx).trim();
          const right = part.slice(idx + 1).trim();
          return matchSimple(el, right) && el.parentElement && matchSimple(el.parentElement, left);
        }
        return matchSimple(el, part);
      });
  }

  function walk(node, out) {
    for (const c of node.children || []) {
      out.push(c);
      walk(c, out);
    }
  }

  function mkEl(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    if (opts.id) attrs.set('id', opts.id);
    if (opts.className) attrs.set('class', opts.className);
    const listeners = new Map();
    const styleProps = new Map();
    const styleTarget = {
      setProperty(k, v) { styleProps.set(k, String(v)); },
      getPropertyValue(k) { return styleProps.get(k) || ''; },
    };
    if (withStyleRemoveProperty) {
      styleTarget.removeProperty = (k) => { styleProps.delete(k); };
    }
    const style = new Proxy(styleTarget, {
      get(target, prop) {
        if (prop in target) return target[prop];
        if (prop === 'removeProperty' || prop === 'setProperty' || prop === 'getPropertyValue' || typeof prop === 'symbol') return target[prop];
        const k = String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
        return styleProps.get(k) || styleProps.get(String(prop)) || '';
      },
      set(target, prop, val) {
        const k = String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
        const s = String(val ?? '');
        if (s) { styleProps.set(k, s); styleProps.set(String(prop), s); }
        else { styleProps.delete(k); styleProps.delete(String(prop)); }
        return true;
      },
    });
    const classes = new Set(String(opts.className || '').split(/\s+/).filter(Boolean));
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      childNodes: [],
      children: [],
      parentElement: null,
      parentNode: null,
      shadowRoot: null,
      isConnected: true,
      hidden: false,
      inert: false,
      style,
      _text: opts.text || '',
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => { classes.add(c); attrs.set('class', [...classes].join(' ')); },
        remove: (c) => { classes.delete(c); attrs.set('class', [...classes].join(' ')); },
      },
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return [...classes].join(' '); },
      set className(v) {
        classes.clear();
        for (const c of String(v || '').split(/\s+/).filter(Boolean)) classes.add(c);
        attrs.set('class', [...classes].join(' '));
      },
      get textContent() { return el.children.length ? el.children.map((c) => c.textContent).join('') : el._text; },
      set textContent(v) { el.children.length = 0; el.childNodes.length = 0; el._text = String(v ?? ''); },
      get firstChild() { return el.childNodes[0] || el.children[0] || null; },
      get firstElementChild() { return el.children[0] || null; },
      get lastElementChild() { return el.children[el.children.length - 1] || null; },
      get nextSibling() {
        const list = el.parentElement?.children;
        const i = list ? list.indexOf(el) : -1;
        return i >= 0 ? list[i + 1] || null : null;
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      hasAttribute: (k) => attrs.has(k),
      setAttribute(k, v) {
        const s = String(v);
        if (k === 'hidden') el.hidden = true;
        if (k === 'class') el.className = s;
        else attrs.set(k, s);
      },
      removeAttribute(k) {
        if (k === 'hidden') el.hidden = false;
        attrs.delete(k);
      },
      appendChild(c) {
        c.parentElement = el;
        c.parentNode = el;
        c.isConnected = el.isConnected;
        el.children.push(c);
        el.childNodes.push(c);
        return c;
      },
      insertBefore(c, ref) {
        c.parentElement = el;
        c.parentNode = el;
        c.isConnected = el.isConnected;
        const idx = el.children.indexOf(ref);
        if (idx >= 0) { el.children.splice(idx, 0, c); el.childNodes.splice(idx, 0, c); }
        else el.appendChild(c);
        return c;
      },
      removeChild(c) {
        if (!c) return c;
        el.children = el.children.filter((x) => x !== c);
        el.childNodes = el.childNodes.filter((x) => x !== c);
        c.parentElement = null;
        c.parentNode = null;
        c.isConnected = false;
        return c;
      },
      remove() {
        if (el.parentElement) {
          el.parentElement.children = el.parentElement.children.filter((x) => x !== el);
          el.parentElement.childNodes = el.parentElement.childNodes.filter((x) => x !== el);
        }
        el.parentElement = null;
        el.parentNode = null;
        el.isConnected = false;
      },
      contains(t) {
        let cur = t;
        while (cur) { if (cur === el) return true; cur = cur.parentElement; }
        return false;
      },
      attachShadow() {
        const host = el;
        const sr = {
          host,
          children: [],
          childNodes: [],
          appendChild(c) {
            c.parentElement = sr;
            sr.children.push(c);
            sr.childNodes.push(c);
            return c;
          },
          getElementById(id) {
            const all = [];
            walk(sr, all);
            return all.find((x) => x.id === id) || null;
          },
          querySelector(s) { return sr.querySelectorAll(s)[0] || null; },
          querySelectorAll(s) {
            const all = [];
            walk(sr, all);
            return all.filter((x) => matchSel(x, s));
          },
        };
        el.shadowRoot = sr;
        return sr;
      },
      matches: (s) => matchSel(el, s),
      closest(s) {
        let cur = el;
        while (cur) { if (matchSel(cur, s)) return cur; cur = cur.parentElement; }
        return null;
      },
      querySelector: (s) => el.querySelectorAll(s)[0] || null,
      querySelectorAll(s) {
        const all = [];
        walk(el, all);
        return all.filter((x) => matchSel(x, s));
      },
      getBoundingClientRect: () => ({ left: 20, top: 600, width: 520, height: 32, right: 540, bottom: 632 }),
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      dispatchEvent(ev) { for (const fn of [...(listeners.get(ev.type) || [])]) fn(ev); },
    };
    return el;
  }

  const html = mkEl('html');
  const head = html.appendChild(mkEl('head'));
  const body = html.appendChild(mkEl('body', { className: 'monaco-workbench' }));
  const conv = body.appendChild(mkEl('div', { attrs: { 'data-testid': 'conversation-view', 'data-cascade-id': '11111111-1111-4111-8111-111111111111' } }));
  const box = conv.appendChild(mkEl('div', { className: 'surface-composer-card', attrs: { 'data-testid': 'agent-input-box' } }));
  const footer = box.appendChild(mkEl('div', { className: 'agy-composer-footer' }));
  const modelBtn = footer.appendChild(mkEl('button', { attrs: { 'data-testid': 'model-selector-trigger' }, text: 'Gemini 4 Neon' }));

  const extBar = mkEl('div', { id: 'ag-pulse-status-bar', attrs: { 'data-ag-pulse-bar': 'true' } });
  const extSr = extBar.attachShadow({ mode: 'open' });
  const extTabs = extSr.appendChild(mkEl('div', { attrs: { 'data-ag-pulse-qtabs': '' } }));
  let extGeminiClicks = 0;
  const gemBtn = extTabs.appendChild(mkEl('button', { text: 'Gemini' }));
  gemBtn.click = () => { extGeminiClicks += 1; };
  extSr.appendChild(mkEl('div', { id: 'context-card' }));
  footer.appendChild(extBar);

  const ringBtn = footer.appendChild(mkEl('button', { attrs: { 'data-testid': 'agy-context-ring-trigger', title: 'Settings' }, text: 'CTX 18%' }));
  const spdBtn = footer.appendChild(mkEl('button', { attrs: { 'data-testid': 'agy-speed-stats-trigger', title: 'Settings' }, text: '92 tok/s' }));
  const usageCap = body.appendChild(mkEl('div', { id: 'ag-usage-monitor-capsule', text: 'Usage' }));

  const doc = {
    documentElement: html, head, body, hidden: false, readyState: 'complete',
    createElement: (t) => mkEl(t),
    createElementNS: (_ns, t) => mkEl(t),
    importNode: (n) => n,
    getElementById: (id) => html.querySelector('#' + id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  let resizeEvents = 0;
  const timers = new Set();
  class MockMO {
    observe() {}
    disconnect() {}
    takeRecords() { return []; }
  }
  const storageMap = new Map();
  const win = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/workbench.html', pathname: '/c/11111111-1111-4111-8111-111111111111' },
    navigator: { language: 'zh-CN', languages: ['zh-CN'], hardwareConcurrency: 8, deviceMemory: 16 },
    innerWidth: 1440,
    innerHeight: 900,
    Event: class { constructor(t) { this.type = t; } },
    MutationObserver: MockMO,
    setTimeout(fn, ms = 0) {
      const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
      id?.unref?.();
      timers.add(id);
      return id;
    },
    clearTimeout(id) { clearTimeout(id); timers.delete(id); },
    setInterval() { return 0; },
    clearInterval() {},
    requestAnimationFrame(fn) { return win.setTimeout(fn, 0); },
    cancelAnimationFrame(id) { win.clearTimeout(id); },
    dispatchEvent(ev) { if (ev?.type === 'resize') resizeEvents += 1; body.dispatchEvent(ev); },
    addEventListener: () => {},
    removeEventListener: () => {},
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    },
    get extGeminiClicks() { return extGeminiClicks; },
    get resizeEvents() { return resizeEvents; },
    cleanupTimers() { for (const id of timers) clearTimeout(id); timers.clear(); },
  };
  doc.defaultView = win;

  return {
    html, head, body, conv, box, footer, modelBtn, extBar, extSr, ringBtn, spdBtn, usageCap, doc, win, mkEl,
    getExtGeminiClicks: () => extGeminiClicks,
    getResizeEvents: () => resizeEvents,
  };
}

test('telemetryModule="off" keeps Antigravity Dashboard and third-party CTX triggers unhidden even without style.removeProperty', () => {
  for (const hasRem of [true, false]) {
    const env = createIsolationDom({ withStyleRemoveProperty: hasRem });
    const ctl = telemetryMod.createTelemetryController({ window: env.win, document: env.doc });
    try {
      ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
      assert.equal(env.extBar.getAttribute('data-ag-prism-hidden'), '1');
      assert.ok(env.doc.getElementById('ag-prism-pulse-bar'));

      const stOff = ctl.sync({ telemetryModule: 'off' });
      assert.equal(stOff.mountedFallback, false);
      assert.equal(env.doc.getElementById('ag-prism-pulse-bar'), null);
      assert.equal(env.extBar.getAttribute('data-ag-prism-hidden'), null, 'off mode must clear data-ag-prism-hidden');
      assert.equal(env.extBar.style.getPropertyValue('opacity') || env.extBar.style.opacity || '', '', 'off mode must clear opacity override');
      assert.equal(env.extBar.style.getPropertyValue('position') || env.extBar.style.position || '', '', 'off mode must clear offscreen position');
      assert.equal(env.extBar.style.getPropertyValue('visibility') || env.extBar.style.visibility || '', '', 'off mode must clear visibility:hidden');
      assert.equal(env.extBar.style.getPropertyValue('display') || env.extBar.style.display || '', '', 'off mode must not set display:none');
      assert.equal(env.ringBtn.getAttribute('data-ag-prism-hidden'), null);
      assert.equal(env.spdBtn.getAttribute('data-ag-prism-hidden'), null);
      assert.equal(env.usageCap.getAttribute('data-ag-prism-hidden'), null);
    } finally {
      ctl.destroy();
      env.win.cleanupTimers();
    }
  }
});

test('ui-runtime isolates telemetryModule="off": style.css never hides external bars (0 ext-guard hack), skips footer role heal/bridge clicks, and skips external icon injection', async () => {
  const env = createIsolationDom();
  env.extBar.setAttribute('data-layout', 'blocked');

  let setActiveHostCalls = 0;
  env.win.__agCsPulseVialBridge = {
    mountPulseVialBridge: () => ({
      setActiveHost: () => { setActiveHostCalls += 1; },
      destroy: () => {},
      getDebugState: () => ({ attached: true }),
    }),
  };

  const sandbox = {
    ...env.win,
    window: null,
    globalThis: null,
    document: env.doc,
    navigator: env.win.navigator,
    location: env.win.location,
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    WeakSet,
    WeakMap,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    CSS: { supports: () => true },
    setInterval: () => 0,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    localStorage: env.win.localStorage,
    setTimeout: env.win.setTimeout,
    clearTimeout: env.win.clearTimeout,
    requestAnimationFrame: env.win.requestAnimationFrame,
    cancelAnimationFrame: env.win.cancelAnimationFrame,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const expr = cdp.buildInjectExpression({
    ...cdp.DEFAULT_CONFIG,
    telemetryModule: 'off',
    language: 'zh-CN',
    motionLevel: 'standard',
  });
  vm.runInNewContext(expr, sandbox);

  try {
    assert.equal(env.html.getAttribute('data-ag-cs-telemetry'), 'off');
    const styleSheet = env.doc.getElementById('ag-claude-style-main');
    const styleText = styleSheet?.textContent || fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
    assert.equal(
      styleText.includes('[data-ag-cs-telemetry="off"] :is(#ag-pulse-status-bar'),
      false,
      'v1.1.0: style.css must never hide external #ag-pulse-status-bar in off mode'
    );
    assert.equal(
      env.doc.getElementById('ag-prism-telemetry-ext-guard'),
      null,
      'v1.1.0: ui-runtime no longer needs #ag-prism-telemetry-ext-guard override style'
    );
    assert.equal(env.footer.getAttribute('role'), null, 'off mode must NOT run healBlockedExternalPulseBar role mutation');
    assert.equal(env.win.resizeEvents, 0, 'off mode must NOT dispatch synthetic resize events for external bar');

    // Clicking external bar while telemetry="off" must NOT bind/hijack active host
    env.body.dispatchEvent({ type: 'click', target: env.extBar });
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(setActiveHostCalls, 0, 'off mode click on external bar must not call setActiveHost');

    // External CTX buttons must never receive Prism animated icons
    assert.equal(env.ringBtn.getAttribute('data-ag-cs-icon-injected'), null);
    assert.equal(env.spdBtn.getAttribute('data-ag-cs-icon-injected'), null);
    assert.equal(env.ringBtn.querySelector('.ag-anim-icon'), null);

    // Switching telemetry back to auto and tearing down cleans root state symmetrically
    sandbox.__agPrism.sync({ telemetryModule: 'auto' });
    assert.equal(env.html.getAttribute('data-ag-cs-telemetry'), 'auto');
    assert.equal(env.doc.getElementById('ag-prism-telemetry-ext-guard'), null);

    sandbox.__agPrism.sync({ telemetryModule: 'off' });
    vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
    assert.equal(env.doc.getElementById('ag-prism-telemetry-ext-guard'), null, 'REMOVE_EXPRESSION leaves no guard style');
    assert.equal(env.html.hasAttribute('data-ag-cs-telemetry'), false);
  } finally {
    try { sandbox.__agPrism?.destroy?.(); } catch {}
    env.win.cleanupTimers();
  }
});

test('Issue #368: telemetryModule="off" guard Rule 2 unblocks [data-layout="blocked"] external bars without mutating DOM or matching fallback/hidden nodes', () => {
  const env = createIsolationDom();
  env.extBar.setAttribute('data-layout', 'blocked');

  const sandbox = {
    ...env.win,
    window: null,
    globalThis: null,
    document: env.doc,
    navigator: env.win.navigator,
    location: env.win.location,
    console,
    Date,
    Math,
    JSON,
    Set,
    Map,
    WeakSet,
    WeakMap,
    Array,
    Object,
    String,
    Number,
    Boolean,
    RegExp,
    Error,
    Promise,
    CSS: { supports: () => true },
    setInterval: () => 0,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    localStorage: env.win.localStorage,
    setTimeout: env.win.setTimeout,
    clearTimeout: env.win.clearTimeout,
    requestAnimationFrame: env.win.requestAnimationFrame,
    cancelAnimationFrame: env.win.cancelAnimationFrame,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const expr = cdp.buildInjectExpression({
    ...cdp.DEFAULT_CONFIG,
    telemetryModule: 'off',
    language: 'zh-CN',
    motionLevel: 'standard',
  });
  vm.runInNewContext(expr, sandbox);

  try {
    assert.equal(env.html.getAttribute('data-ag-cs-telemetry'), 'off');
    const styleText = env.doc.getElementById('ag-claude-style-main')?.textContent || fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
    assert.equal(
      /\[data-ag-cs-telemetry="off"\]\s*:is\([^)]*(?:#ag-pulse-status-bar|\[data-ag-pulse-bar)/.test(styleText),
      false,
      'Issue #368 + #291: style.css must never hide [data-layout="blocked"] external #ag-pulse-status-bar when telemetryModule="off"'
    );
    assert.equal(env.doc.getElementById('ag-prism-telemetry-ext-guard'), null, 'Root fix needs no #ag-prism-telemetry-ext-guard CSS hack');
    assert.equal(env.extBar.getAttribute('data-layout'), 'blocked');
    assert.equal(env.extBar.getAttribute('data-ag-prism-hidden'), null);
    assert.equal(env.extBar.style.getPropertyValue('display'), '');
    assert.equal(env.footer.getAttribute('role'), null, 'off mode must NOT run healBlockedExternalPulseBar');
    assert.equal(env.win.resizeEvents, 0, 'off mode must NOT dispatch synthetic resize events');
  } finally {
    try { sandbox.__agPrism?.destroy?.(); } catch {}
    env.win.cleanupTimers();
  }
});

test('sidebar-studio isolates third-party CTX bars in chat mode when telemetryModule="off"', async () => {
  const clientSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'sidebar-studio', 'sidebar-client.js'), 'utf8');
  assert.equal(
    clientSrc.includes('html[data-ag-cs-style][data-ag-prism-mode="chat"] #antigravity\\.agentSidePanelInputBox .agy-composer-footer>:is(#ag-prism-pulse-bar,[data-ag-prism-pulse-bar],#ag-pulse-status-bar)'),
    false,
    'sidebar-studio Chat CSS must scope #ag-pulse-status-bar with :not([data-ag-cs-telemetry="off"])'
  );
  assert.equal(
    clientSrc.includes('[data-ag-prism-mode="chat"][data-ag-prism-chat-telemetry="off"] #antigravity\\.agentSidePanelInputBox .agy-composer-footer>:is(#ag-prism-pulse-bar,[data-ag-prism-pulse-bar],#ag-pulse-status-bar)'),
    false,
    'sidebar-studio chat-telemetry=off rule must NEVER hide external #ag-pulse-status-bar when global telemetryModule=off'
  );

  // Runtime sidebar-studio check: in chat mode with telemetry=off & chatPolicy.showTelemetryAboveComposer=false, external #ag-pulse-status-bar receives 0 chat-minimal attrs/styles/clicks
  const env = createIsolationDom();
  const cid = '11111111-1111-4111-8111-111111111111';
  env.html.setAttribute('data-ag-cs-style', '1');
  env.html.setAttribute('data-ag-cs-telemetry', 'off');
  const rootEl = env.body.appendChild(env.mkEl('div', { id: 'root' }));
  const layoutEl = rootEl.appendChild(env.mkEl('div'));
  layoutEl.getBoundingClientRect = () => ({ left: 0, top: 0, width: 256, height: 720, right: 256, bottom: 720 });
  layoutEl.appendChild(env.mkEl('aside', { attrs: { 'data-testid': 'conversation-list-sidebar' } }));
  const mainEl = layoutEl.appendChild(env.mkEl('main'));
  env.conv.remove();
  mainEl.appendChild(env.conv);
  env.box.setAttribute('id', 'antigravity.agentSidePanelInputBox');
  rootEl.__reactFiber$test = {
    tag: 10,
    memoizedProps: { value: { store: { getState: () => ({ trajectorySummaries: { summaries: { [cid]: { summary: 'Test', lastModifiedTime: 1000 } } }, models: { visibleModelConfigs: [] } }), subscribe: () => () => {} } } },
    child: { tag: 10, memoizedProps: { value: { state: { location: { pathname: `/c/${cid}` } }, navigate: () => {}, subscribe: () => () => {} } } },
  };
  // Pre-seed stale attributes to ensure off mode cleans them up symmetrically
  env.extBar.setAttribute('data-ag-chat-minimal', '1');
  const staleCss = env.mkEl('style', { id: 'ag-prism-chat-pulse-minimal-css' });
  env.extSr.appendChild(staleCss);

  const snap = {
    schemaVersion: 2, storeId: 's-tel-off', rev: 1, activeMode: 'chat', currentView: `/c/${cid}`,
    chatDraft: { kind: 'knowledge', folderId: null, sparkProjectId: null },
    chatPolicy: { showTelemetryAboveComposer: false },
    knowledgeFolders: [], sparkProjects: [],
    assignments: { [cid]: { kind: 'knowledge' } },
    chatSidebar: { knowledge: { rootItems: [{ cascadeId: cid, title: 'Test', updatedAt: 1000 }], folders: [] }, spark: { projects: [] }, archived: [] },
    navRev: 1, draftRev: 1,
  };
  const sbSandbox = {
    window: null,
    globalThis: null,
    document: env.doc,
    navigator: env.win.navigator,
    location: { href: `https://127.0.0.1:8686/c/${cid}`, pathname: `/c/${cid}` },
    console,
    MutationObserver: class { observe() {} disconnect() {} },
    setTimeout: env.win.setTimeout,
    clearTimeout: env.win.clearTimeout,
    setInterval: env.win.setInterval,
    clearInterval: env.win.clearInterval,
    requestAnimationFrame: env.win.requestAnimationFrame,
    cancelAnimationFrame: env.win.cancelAnimationFrame,
    Set, Map, Array, Object, String, Number, Boolean, Promise, Date, Math, RegExp, JSON,
    getComputedStyle: () => ({ position: 'static' }),
    __agPrismSidebarBridge: { isOnline: () => true, call: async () => ({ ok: true, snapshot: snap }) },
    __agPrism: { getState: () => ({ cfg: { sidebarStudio: 'on', telemetryModule: 'off' } }) },
  };
  sbSandbox.window = sbSandbox;
  sbSandbox.globalThis = sbSandbox;
  vm.runInNewContext(clientSrc, sbSandbox);
  try {
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(sbSandbox.__agPrismSidebar?.getState?.().engaged, true, 'sidebar-studio must engage in mock host');
    assert.equal(env.extBar.getAttribute('data-ag-chat-minimal'), null, 'sidebar-studio must not stamp data-ag-chat-minimal on external bar when telemetryModule=off');
    assert.equal(env.extSr.getElementById('ag-prism-chat-pulse-minimal-css')?.id || null, null, 'sidebar-studio must not keep shadow style on external bar when telemetryModule=off');
    assert.equal(env.getExtGeminiClicks(), 0, 'sidebar-studio must never click tabs inside external #ag-pulse-status-bar when telemetryModule=off');
  } finally {
    try { sbSandbox.__agPrismSidebar?.destroy?.(); } catch {}
    env.win.cleanupTimers();
  }
});

test('host-i18n and TELEMETRY_REMOVE_EXPRESSION stay isolated from third-party CTX widgets across on/off modes', async () => {
  const env = createIsolationDom();
  for (const mode of ['on', 'off']) {
    const extOnly = env.mkEl('div', { attrs: { 'data-ag-pulse-bar': 'true' }, text: mode === 'on' ? 'Settings' : '设置' });
    env.footer.appendChild(extOnly);
    const popup = env.body.appendChild(env.mkEl('div', { attrs: { 'data-testid': 'agy-context-popup' }, text: mode === 'on' ? 'Settings' : '设置' }));
    const hiInst = hostI18nMod.mountHostI18n({
      root: env.win,
      doc: env.doc,
      mode,
      dict: { exact: { Settings: '设置', Close: '关闭' }, patterns: [] },
    });
    try {
      await new Promise((r) => setTimeout(r, 40));
      assert.equal(extOnly.textContent, mode === 'on' ? 'Settings' : '设置', `host-i18n (${mode}) must leave [data-ag-pulse-bar="true"] untouched`);
      assert.equal(env.ringBtn.getAttribute('title'), 'Settings', `host-i18n (${mode}) must leave agy-context-ring-trigger title untouched`);
      assert.equal(popup.textContent, mode === 'on' ? 'Settings' : '设置', `host-i18n (${mode}) must leave agy-context-popup untouched`);
    } finally {
      hiInst.destroy();
      extOnly.remove();
      popup.remove();
    }
  }

  // TELEMETRY_REMOVE_EXPRESSION cleans Prism shadow styles & attributes on external hosts WITHOUT removing #ag-prism-telemetry-ext-guard or external host
  const telTeardown = getChannelTeardownExpression('telemetry');
  const guardEl = env.mkEl('style', { id: 'ag-prism-telemetry-ext-guard', attrs: { 'data-ag-owned': '1' } });
  env.head.appendChild(guardEl);
  const ptStyle = env.mkEl('style', { attrs: { 'data-pt': '1' } });
  env.extSr.appendChild(ptStyle);
  env.extBar.setAttribute('data-t', '1 2');
  env.extBar.setAttribute('data-wide', '1');
  env.extBar.setAttribute('data-ag-prism-hidden', '1');
  env.extBar.style.setProperty('opacity', '0');

  const tdSandbox = { window: env.win, globalThis: env.win, document: env.doc };
  vm.runInNewContext(telTeardown, tdSandbox);
  assert.ok(env.doc.getElementById('ag-prism-pulse-bar') === null);
  assert.ok(env.extBar.isConnected, 'TELEMETRY_REMOVE_EXPRESSION must NEVER remove external #ag-pulse-status-bar');
  assert.equal(env.extBar.getAttribute('data-ag-prism-hidden'), null);
  assert.equal(env.extBar.getAttribute('data-t'), '1 2', 'TELEMETRY_REMOVE_EXPRESSION must preserve external #ag-pulse-status-bar data-t');
  assert.equal(env.extBar.getAttribute('data-wide'), '1', 'TELEMETRY_REMOVE_EXPRESSION must preserve external #ag-pulse-status-bar data-wide');
  assert.equal(env.extBar.style.getPropertyValue('opacity'), '');
  assert.equal(env.extSr.querySelector('style[data-pt="1"]')?.tagName || null, null);
  assert.ok(env.doc.getElementById('ag-prism-telemetry-ext-guard'), 'TELEMETRY_REMOVE_EXPRESSION must keep ext guard while Prism CSS remains mounted');
  env.win.cleanupTimers();
});
