import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const cdp = require('../cdp.js');
const builders = require('../src/channels/builders-ch23-ch24.cjs');
const cgI18n = require('../vendor/context-guard/context-guard-i18n.js');
const cgShield = require('../vendor/context-guard/context-guard-shield.js');
const cgClient = require('../vendor/context-guard/context-guard-client.js');

function createMockCgEnv({ cascadeId = '11111111-1111-4111-8111-111111111111', language = 'en' } = {}) {
  const registeredDocEvents = [];
  let listenerBalance = 0;

  function makeEl(tagName = 'div') {
    const attrs = new Map();
    const handlers = new Map();
    const children = [];
    let _text = '';
    const el = {
      tagName: tagName.toUpperCase(),
      nodeType: 1,
      id: '',
      className: '',
      children,
      childNodes: children,
      parentNode: null,
      parentElement: null,
      hidden: false,
      disabled: false,
      isConnected: true,
      value: '',
      style: {},
      shadowRoot: null,
      get firstChild() { return children[0] || null; },
      get textContent() { return _text || children.map((c) => c.textContent).join(''); },
      set textContent(v) { _text = String(v ?? ''); },
      setAttribute(k, v) {
        attrs.set(String(k), String(v));
        if (k === 'id') el.id = String(v);
      },
      getAttribute(k) { return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
      hasAttribute(k) { return attrs.has(String(k)); },
      removeAttribute(k) { attrs.delete(String(k)); },
      appendChild(c) {
        if (!c) return c;
        c.parentNode = el;
        c.parentElement = el;
        c.isConnected = el.isConnected;
        children.push(c);
        return c;
      },
      append(...nodes) { for (const n of nodes) el.appendChild(n); },
      insertBefore(n, ref) {
        n.parentNode = el;
        n.parentElement = el;
        n.isConnected = el.isConnected;
        const idx = children.indexOf(ref);
        if (idx >= 0) children.splice(idx, 0, n);
        else children.push(n);
        return n;
      },
      remove() {
        if (el.parentNode) {
          const i = el.parentNode.children.indexOf(el);
          if (i >= 0) el.parentNode.children.splice(i, 1);
          el.parentNode = null;
          el.parentElement = null;
        }
        el.isConnected = false;
      },
      contains(node) { return node === el || children.some((c) => c === node || c.contains?.(node)); },
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
          if (p.startsWith('#')) return el.id === p.slice(1);
          if (p.startsWith('.')) return String(el.className || '').split(/\s+/).includes(p.slice(1));
          const ma = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(p);
          if (ma) return ma[2] !== undefined ? el.getAttribute(ma[1]) === ma[2] : el.hasAttribute(ma[1]);
          const mp = /^\[([a-zA-Z0-9_-]+)\*="([^"]*)"\]$/.exec(p);
          if (mp) return String(el.getAttribute(mp[1]) || '').includes(mp[2]);
          const ms = /^\[([a-zA-Z0-9_-]+)\^="([^"]*)"\]$/.exec(p);
          if (ms) return String(el.getAttribute(ms[1]) || '').startsWith(ms[2]);
          const mb = /^([a-zA-Z0-9]+)\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(p);
          if (mb) return el.tagName.toLowerCase() === mb[1].toLowerCase() && (mb[3] !== undefined ? el.getAttribute(mb[2]) === mb[3] : el.hasAttribute(mb[2]));
          return el.tagName.toLowerCase() === p.toLowerCase();
        });
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (cur.matches?.(sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (c.matches?.(sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      addEventListener(ev, fn, opts) {
        if (!handlers.has(ev)) handlers.set(ev, []);
        handlers.get(ev).push({ fn, opts });
        listenerBalance += 1;
      },
      removeEventListener(ev, fn) {
        const arr = handlers.get(ev);
        if (!arr) return;
        const i = arr.findIndex((x) => x.fn === fn);
        if (i >= 0) { arr.splice(i, 1); listenerBalance -= 1; }
      },
      dispatchEvent(ev) {
        const evt = typeof ev === 'object' ? ev : { type: String(ev) };
        if (!evt.target) evt.target = el;
        evt.preventDefault = evt.preventDefault || (() => {});
        evt.stopPropagation = evt.stopPropagation || (() => {});
        for (const h of [...(handlers.get(evt.type) || [])]) h.fn(evt);
        return true;
      },
      click() { el.dispatchEvent({ type: 'click', target: el }); },
      focus() {},
      blur() {},
    };
    return el;
  }

  const html = makeEl('html');
  html.setAttribute('data-ag-cs-lang', language);
  const head = makeEl('head');
  const body = makeEl('body');
  html.appendChild(head);
  html.appendChild(body);

  const convView = makeEl('div');
  convView.setAttribute('data-testid', 'conversation-view');
  if (cascadeId) convView.setAttribute('data-cascade-id', cascadeId);

  const inputBox = makeEl('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  const editor = makeEl('textarea');
  editor.setAttribute('data-testid', 'composer-editor-input');
  inputBox.appendChild(editor);
  convView.appendChild(inputBox);
  body.appendChild(convView);

  const pulseHost = makeEl('div');
  pulseHost.setAttribute('id', 'ag-prism-pulse-bar');
  const shadow = makeEl('shadow-root');
  const ctxCard = makeEl('div');
  ctxCard.setAttribute('id', 'context-card');
  const ctxNote = makeEl('div');
  ctxNote.setAttribute('id', 'context-note');
  ctxCard.appendChild(ctxNote);
  shadow.appendChild(ctxCard);
  shadow.getElementById = (id) => shadow.querySelector(`#${id}`);
  pulseHost.shadowRoot = shadow;
  body.appendChild(pulseHost);

  const doc = {
    documentElement: html,
    head,
    body,
    title: 'Antigravity',
    createElement: (t) => makeEl(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener: (ev, fn, o) => { registeredDocEvents.push(ev); html.addEventListener(ev, fn, o); },
    removeEventListener: (ev, fn, o) => html.removeEventListener(ev, fn, o),
    dispatchEvent: (ev) => html.dispatchEvent(ev),
  };

  const domBusSubs = new Set();
  const win = {
    document: doc,
    location: { protocol: 'https:', href: 'https://127.0.0.1/?project=p1', pathname: '/', search: '?project=p1', hash: '' },
    navigator: { language },
    top: null,
    self: null,
    __agPrismDomBus: {
      subscribe(_name, cb) { domBusSubs.add(cb); return () => domBusSubs.delete(cb); },
    },
    get domBusCount() { return domBusSubs.size; },
    get listenerBalance() { return listenerBalance; },
    get registeredDocEvents() { return registeredDocEvents; },
  };
  win.top = win;
  win.self = win;
  return { win, doc, editor, convView, pulseHost, shadow, ctxCard, body, makeEl };
}

test('Ch24 3-file bundle defaults off to 0B, stays <= 64KB, mounts #context-card with 0 overlays/key listeners, and cleans up', () => {
  assert.equal(cdp.findChannel('contextGuard').budgetBytes, 64 * 1024);
  assert.deepEqual(cdp.findChannel('contextGuard').files, [
    'vendor/context-guard/context-guard-i18n.js',
    'vendor/context-guard/context-guard-shield.js',
    'vendor/context-guard/context-guard-client.js',
  ]);
  assert.equal(builders.buildContextGuardChannel({}), '');
  assert.equal(builders.buildContextGuardChannel({ contextGuard: 'off' }), '');

  const code = builders.buildContextGuardChannel({ contextGuard: 'on', compactThreshold: '85', language: 'en' }, { noCache: true });
  const bytes = Buffer.byteLength(code, 'utf8');
  assert.ok(bytes > 1000 && bytes <= 64 * 1024, `Ch24 payload ${bytes} B must be within (1KB, 64KB]`);
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(code), false);
  assert.equal(/:has\(/.test(code), false);

  const clientSrc = fs.readFileSync(path.join(ROOT, 'vendor/context-guard/context-guard-client.js'), 'utf8');
  assert.equal(/new\s+(?:win\.)?MutationObserver\b/.test(clientSrc), false);

  const { win, doc, ctxCard } = createMockCgEnv();
  const ctx = vm.createContext({
    globalThis: null, window: win, document: doc,
    setTimeout, clearTimeout, setInterval, clearInterval, URL, Map, Set, Promise, Object, Array, JSON, Error, Date, Number, String, Boolean, RegExp, Math,
  });
  ctx.globalThis = ctx;
  ctx.window = win;
  win.globalThis = ctx;

  const res = vm.runInContext(code, ctx);
  assert.equal(res.ok, true);
  assert.equal(res.status, 'mounted');
  assert.ok(ctx.__agPrismContextGuard);
  assert.equal(ctx.__agPrismContextGuard.getDebugState().threshold, '85');
  assert.ok(ctxCard.querySelector('[data-testid="ag-prism-context-guard-sec"]'));
  assert.equal(doc.querySelector('[data-testid="ag-prism-context-guard-countdown"]'), null);
  assert.equal(doc.querySelector('[data-testid="ag-prism-cg-brief-drawer"]'), null);
  assert.equal(win.registeredDocEvents.some((e) => ['keydown', 'input', 'wheel', 'touchmove', 'pointerdown'].includes(e)), false);
  assert.equal(win.domBusCount, 1);

  const rmRes = vm.runInContext(builders.CONTEXT_GUARD_REMOVE_EXPRESSION, ctx);
  assert.equal(rmRes.ok, true);
  assert.equal(ctx.__agPrismContextGuard, undefined);
  assert.equal(ctx.__agPrismContextGuardShield, undefined);
  assert.equal(ctx.__agPrismContextGuardFactory, undefined);
  assert.equal(ctx.__agPrismContextGuardUi, undefined);
  assert.equal(ctx.__agPrismContextGuardI18n, undefined);
  assert.equal(ctxCard.querySelector('[data-testid="ag-prism-context-guard-sec"]'), null);
  assert.equal(win.domBusCount, 0);
});

test('Ch24 3 safety blockers (pending-approval, streaming, host-compacting) wait silently while unsent draft does NOT block RPC', async () => {
  const { win, doc, editor, convView, makeEl } = createMockCgEnv();
  let rpcCalls = 0;

  const ctrl = cgClient.createContextGuardController({
    win, doc, enabled: true, compactThreshold: '80',
    settleMs: 0, autoPoll: false,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, usedFraction: 0.9, compactedCount: 0 }),
    sendSilentCompactRpc: async () => { rpcCalls += 1; return { ok: true }; },
  });

  // 1) Pending approval blocks
  const liveApproval = makeEl('div');
  liveApproval.setAttribute('data-testid', 'run-command-confirm-button');
  convView.appendChild(liveApproval);
  await ctrl.evaluateNow();
  assert.equal(ctrl.getDebugState().blockedReason, 'pending-approval');
  assert.equal(ctrl.getDebugState().phase, 'waiting');
  assert.equal(rpcCalls, 0);
  liveApproval.remove();

  // 2) Main streaming blocks
  const cancelBtn = makeEl('button');
  cancelBtn.setAttribute('data-testid', 'cancel-button');
  convView.appendChild(cancelBtn);
  await ctrl.evaluateNow();
  assert.equal(ctrl.getDebugState().blockedReason, 'streaming');
  assert.equal(ctrl.getDebugState().phase, 'waiting');
  assert.equal(rpcCalls, 0);
  cancelBtn.remove();

  // 3) Host compacting blocks
  const compactBadge = makeEl('div');
  compactBadge.setAttribute('data-compacting', 'true');
  convView.appendChild(compactBadge);
  await ctrl.evaluateNow();
  assert.equal(ctrl.getDebugState().blockedReason, 'host-compacting');
  assert.equal(ctrl.getDebugState().phase, 'waiting');
  assert.equal(rpcCalls, 0);
  compactBadge.remove();

  // 4) Unsent draft does NOT block silent background RPC!
  editor.value = 'keep-my-draft-intact';
  await ctrl.evaluateNow();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(rpcCalls, 1);
  assert.equal(editor.value, 'keep-my-draft-intact');
  assert.equal(doc.querySelector('[data-testid="ag-prism-context-guard-countdown"]'), null);
  assert.equal(ctrl.getDebugState().phase, 'compacting');
  ctrl.destroy();
});

test('Ch24 11 locales complete, non-CJK zero Han chars, yue mapped cleanly, files obey <=800 lines / 40KB / LF / pure-ASCII CSS', () => {
  const expectedIndices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
  assert.deepEqual([...new Set(Object.values(cgI18n.LOCALE_MAP))].sort((a, b) => a - b), expectedIndices);
  for (const tag of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']) {
    const idx = cgI18n.resolveLocaleIdx(tag);
    assert.ok(idx >= 0 && idx < 11, `Unresolved locale ${tag}`);
  }
  assert.equal(cgI18n.resolveLocaleIdx('yue-HK'), 0);
  for (const [key, vals] of Object.entries(cgI18n.COPY)) {
    assert.equal(vals.length, 11, `COPY.${key} missing locales`);
    for (const i of [2, 4, 5, 6, 7, 8, 9, 10]) {
      assert.equal(/[\u4e00-\u9fff]/.test(vals[i]), false, `Han char leaked in COPY.${key}[${i}]`);
    }
  }
  assert.equal(cgI18n.ASSETS.CARD_CSS, cgShield.CARD_CSS);
  assert.equal(/^[\x20-\x7e]*$/.test(cgI18n.ASSETS.CARD_CSS), true, 'CARD_CSS must be 100% pure ASCII');
  assert.equal(/:has\(/.test(cgI18n.ASSETS.CARD_CSS), false);

  for (const rel of [
    'vendor/context-guard/context-guard-i18n.js',
    'vendor/context-guard/context-guard-shield.js',
    'vendor/context-guard/context-guard-client.js',
  ]) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const txt = buf.toString('utf8');
    assert.ok(buf.length <= 40960, `${rel} exceeds 40KB (${buf.length})`);
    assert.ok(txt.split('\n').length <= 800, `${rel} exceeds 800 lines`);
    assert.equal(txt.includes('\r'), false, `${rel} contains CRLF`);
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} has BOM`);
  }
});

test('Ch24 regression (b): hidden, disabled, aria-disabled, or dialog/outside-conv cancel buttons never stall isStreaming / blockedReason', async () => {
  const { win, doc, body, convView, makeEl } = createMockCgEnv({ cascadeId: '11111111-2222-3333-4444-555555555555' });
  const ctrl = cgClient.createContextGuardController({
    win, doc, enabled: true, compactThreshold: '80', lang: 'en',
    settleMs: 5000, autoPoll: false,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, usedFraction: 0.9, compactedCount: 0 }),
    sendSilentCompactRpc: async () => ({ ok: true }),
  });

  const nonBlockingCases = [
    ['className .hidden', () => { const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); b.className = 'btn hidden'; convView.appendChild(b); return b; }],
    ['classList .hidden', () => { const b = makeEl('button'); b.setAttribute('data-testid', 'stop-button'); b.classList = { contains: (c) => c === 'hidden' }; convView.appendChild(b); return b; }],
    ['className .invisible', () => { const b = makeEl('button'); b.setAttribute('data-testid', 'input-cancel-button'); b.className = 'invisible'; convView.appendChild(b); return b; }],
    ['ancestor .hidden', () => { const w = makeEl('div'); w.className = 'hidden'; const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); w.appendChild(b); convView.appendChild(w); return w; }],
    ['checkVisibility() === false', () => { const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); b.checkVisibility = () => false; convView.appendChild(b); return b; }],
    ['0x0 bounding rect', () => { const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); b.getBoundingClientRect = () => ({ width: 0, height: 0 }); convView.appendChild(b); return b; }],
    ['disabled property true', () => { const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); b.disabled = true; convView.appendChild(b); return b; }],
    ['disabled attribute', () => { const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); b.setAttribute('disabled', ''); convView.appendChild(b); return b; }],
    ['aria-disabled="true"', () => { const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); b.setAttribute('aria-disabled', 'true'); convView.appendChild(b); return b; }],
    ['dialog cancel button outside conv', () => { const d = makeEl('div'); d.setAttribute('role', 'dialog'); const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); d.appendChild(b); body.appendChild(d); return d; }],
    ['dialog cancel button inside conv', () => { const d = makeEl('div'); d.setAttribute('role', 'dialog'); const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); d.appendChild(b); convView.appendChild(d); return d; }],
    ['agy-overlay cancel button inside conv', () => { const ov = makeEl('div'); ov.className = 'agy-overlay'; const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button'); ov.appendChild(b); convView.appendChild(ov); return ov; }],
    ['overview-panel cancel when convScope falls back to doc', () => {
      convView.removeAttribute('data-testid');
      const ov = makeEl('div'); ov.setAttribute('data-testid', 'overview-panel');
      const b = makeEl('button'); b.setAttribute('data-testid', 'cancel-button');
      ov.appendChild(b); body.appendChild(ov);
      return { remove() { ov.remove(); convView.setAttribute('data-testid', 'conversation-view'); } };
    }],
  ];

  for (const [label, mount] of nonBlockingCases) {
    const handle = mount();
    await ctrl.evaluateNow();
    assert.equal(ctrl.getDebugState().blockedReason, '', `expected non-blocking for: ${label}`);
    handle.remove();
  }

  const liveCancel = makeEl('button');
  liveCancel.setAttribute('data-testid', 'cancel-button');
  liveCancel.checkVisibility = () => true;
  liveCancel.getBoundingClientRect = () => ({ width: 24, height: 24 });
  convView.appendChild(liveCancel);
  await ctrl.evaluateNow();
  assert.equal(ctrl.getDebugState().blockedReason, 'streaming');
  assert.equal(ctrl.getDebugState().phase, 'waiting');
  liveCancel.remove();
  ctrl.destroy();
});

test('Ch24 P1-3 regression: domBus filter short-circuits Lexical typing before card mounts, mounts late card, then closes', () => {
  const domBusMod = require('../src/runtime/dom-bus.js');
  const { win, doc, body, makeEl, pulseHost } = createMockCgEnv({ cascadeId: '33333333-3333-4444-5555-666666666666' });
  pulseHost.remove();

  const inputBox = doc.querySelector('[data-testid="agent-input-box"]');
  doc.querySelector('[data-testid="composer-editor-input"]').remove();
  const lexEd = makeEl('div');
  lexEd.setAttribute('data-lexical-editor', 'true');
  lexEd.setAttribute('contenteditable', 'true');
  const p = makeEl('p');
  lexEd.appendChild(p);
  inputBox.appendChild(lexEd);

  const mos = [];
  win.MutationObserver = class {
    constructor(cb) { this.cb = cb; this.connected = false; mos.push(this); }
    observe() { this.connected = true; }
    disconnect() { this.connected = false; }
    takeRecords() { return []; }
    emit(recs) { if (this.connected) this.cb(recs); }
  };

  const realBus = domBusMod.createInstance(doc, win);
  let subFilter = null;
  let subIgnoreEditor = false;
  let cbInvocations = 0;
  const origSubscribe = realBus.subscribe.bind(realBus);
  win.__agPrismDomBus = Object.assign(Object.create(realBus), {
    subscribe(id, cb, opts) {
      subFilter = opts?.filter || null;
      subIgnoreEditor = Boolean(opts?.ignoreEditor);
      return origSubscribe(id, (recs) => { cbInvocations += 1; return cb(recs); }, opts);
    },
  });

  const ctrl = cgClient.createContextGuardController({ win, doc, enabled: true, compactThreshold: '80', autoPoll: false });
  assert.equal(typeof subFilter, 'function');
  assert.equal(subIgnoreEditor, true);

  const typedSpan = makeEl('span');
  p.appendChild(typedSpan);
  const typingMut = { type: 'childList', target: p, addedNodes: [typedSpan], removedNodes: [] };
  const ownEl = makeEl('div');
  ownEl.setAttribute('data-ag-prism-cg-owned', '1');
  const ownMut = { type: 'childList', target: ownEl, addedNodes: [makeEl('span')], removedNodes: [] };
  assert.equal(subFilter(typingMut), false);
  assert.equal(subFilter(ownMut), false);

  const rootMo = mos.find((m) => m.connected);
  rootMo.emit([typingMut, ownMut]);
  assert.equal(cbInvocations, 0);

  body.appendChild(pulseHost);
  const pulseMut = { type: 'childList', target: body, addedNodes: [pulseHost], removedNodes: [] };
  assert.equal(subFilter(pulseMut), true);
  rootMo.emit([pulseMut]);
  assert.equal(cbInvocations, 1);
  assert.ok(pulseHost.shadowRoot.querySelector('[data-testid="ag-prism-context-guard-sec"]'));
  assert.equal(subFilter(pulseMut), false);

  ctrl.destroy();
  realBus.dispose(doc, win);
});

test('B7-4: instant switch & abort on pushState / domBus [data-cascade-id] / Fiber fallback and historyHook cleanup', async () => {
  const domBusMod = require('../src/runtime/dom-bus.js');
  const CID_1 = '11111111-1111-4111-8111-111111111111';
  const CID_2 = '22222222-2222-4222-8222-222222222222';
  const CID_3 = '33333333-3333-4333-8333-333333333333';
  const { win, doc, convView } = createMockCgEnv({ cascadeId: CID_1 });

  win.addEventListener = () => {};
  win.removeEventListener = () => {};
  const origPushState = function (_s, _t, u) { if (u) win.location.pathname = String(u); };
  const origReplaceState = function (_s, _t, u) { if (u) win.location.pathname = String(u); };
  win.history = { pushState: origPushState, replaceState: origReplaceState };

  const mos = [];
  win.MutationObserver = class {
    constructor(cb) { this.cb = cb; this.connected = false; mos.push(this); }
    observe() { this.connected = true; }
    disconnect() { this.connected = false; }
    takeRecords() { return []; }
    emit(recs) { if (this.connected) this.cb(recs); }
  };

  let rpcCalls = 0;
  const realBus = domBusMod.createInstance(doc, win);
  win.__agPrismDomBus = realBus;
  const ctrl = cgClient.createContextGuardController({
    win, doc, enabled: true, compactThreshold: '80', autoPoll: false, settleMs: 600,
    getContextSnapshot: async ({ cascadeId }) => ({
      cascadeId,
      usedFraction: cascadeId === CID_2 ? 0.14 : cascadeId === CID_3 ? 0.33 : 0.91,
    }),
    sendSilentCompactRpc: async () => { rpcCalls += 1; return { ok: true }; },
  });

  await ctrl.evaluateNow();
  assert.equal(ctrl.getDebugState().lastSnapshot?.cascadeId, CID_1);

  convView.setAttribute('data-cascade-id', CID_2);
  mos.find((m) => m.connected).emit([{ type: 'attributes', attributeName: 'data-cascade-id', target: convView }]);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(ctrl.getDebugState().lastSnapshot?.cascadeId, CID_2);
  assert.equal(ctrl.getDebugState().lastSnapshot?.usedPct, 14);
  assert.equal(rpcCalls, 0);

  convView.removeAttribute('data-cascade-id');
  convView.__reactFiber$test = { return: { memoizedProps: { cascadeId: CID_3 } } };
  win.history.pushState({}, '', '/c/' + CID_3);
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(ctrl.getDebugState().lastSnapshot?.cascadeId, CID_3);
  assert.equal(ctrl.getDebugState().lastSnapshot?.usedPct, 33);

  ctrl.destroy();
  realBus.dispose(doc, win);
  assert.equal(win.history.pushState, origPushState);
  assert.equal(win.history.replaceState, origReplaceState);
});

test('P1-1: bans cross-conversation Pulse bar fallback and re-verifies cid, pane and navEpoch before RPC', async () => {
  const CID_A = '11111111-1111-4111-8111-111111111111';
  const CID_B = '22222222-2222-4222-8222-222222222222';
  const CID_C = '33333333-3333-4333-8333-333333333333';

  const { win, doc, convView, body, makeEl } = createMockCgEnv({ cascadeId: CID_A, language: 'en' });
  win.location = { pathname: '/c/' + CID_A, search: '', hash: '' };
  doc.querySelector('#ag-prism-pulse-bar')?.remove?.();

  const makeBar = (id, cidAttr, pctText) => {
    const bar = makeEl('div');
    bar.setAttribute('id', id);
    if (cidAttr) bar.setAttribute('data-ag-prism-cid', cidAttr);
    const sr = makeEl('shadow-root');
    const pct = makeEl('strong');
    pct.setAttribute('id', 'context-percent');
    pct.textContent = pctText;
    sr.appendChild(pct);
    sr.getElementById = (x) => sr.querySelector('#' + x);
    bar.shadowRoot = sr;
    return bar;
  };
  const foreignConv = makeEl('div');
  foreignConv.setAttribute('data-testid', 'conversation-view');
  foreignConv.setAttribute('data-cascade-id', CID_B);
  foreignConv.appendChild(makeBar('ag-prism-pulse-bar', CID_B, '95%'));
  body.appendChild(foreignConv);
  body.appendChild(makeBar('ag-pulse-status-bar', '', '96%'));

  let rpcCalls = 0;
  let mode = 'timeout';
  win.__agPrismMetricsBridge = {
    getMetrics: () => {
      if (mode === 'timeout') return new Promise(() => {});
      if (mode === 'mismatch') return Promise.resolve({ conversationId: CID_B, speed: { context: { usedFraction: 0.96 } } });
      return Promise.resolve({ speed: { context: {} } });
    },
  };

  const ctrl = cgClient.createContextGuardController({
    win, doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false, settleMs: 60, bridgeTimeoutMs: 20,
    sendSilentCompactRpc: async () => { rpcCalls += 1; return { ok: true }; },
  });

  for (const nextMode of ['timeout', 'mismatch', 'missing']) {
    mode = nextMode;
    const snap = await ctrl.evaluateNow();
    assert.equal(snap.verifiedCid, false);
    assert.equal(snap.usedPct, null);
    assert.equal(ctrl.getDebugState().lastSnapshot, null);
  }

  delete win.__agPrismMetricsBridge;
  const noPaneSnap = await ctrl.evaluateNow();
  assert.equal(noPaneSnap.verifiedCid, false);
  assert.equal(noPaneSnap.usedPct, null);

  const paneBar = makeBar('ag-prism-pulse-bar-pane', CID_A, '88%');
  paneBar.setAttribute('data-ag-prism-pulse-bar', 'true');
  convView.insertBefore(paneBar, convView.children[0]);
  const paneSnap = await ctrl.evaluateNow();
  assert.equal(paneSnap.verifiedCid, true);
  assert.equal(paneSnap.cascadeId, CID_A);
  assert.equal(paneSnap.usedPct, 88);

  // Swap cid mid-settle -> must abort RPC
  convView.setAttribute('data-cascade-id', CID_B);
  await new Promise((r) => setTimeout(r, 90));
  assert.equal(rpcCalls, 0);

  // Route navEpoch change before manual trigger -> abort cleanly
  convView.setAttribute('data-cascade-id', CID_A);
  win.location.pathname = '/c/' + CID_C;
  const aborted = await ctrl.triggerSilentCompact(CID_A, { expectedEpoch: 0 });
  assert.equal(aborted.ok, false);
  assert.equal(rpcCalls, 0);
  ctrl.destroy();
});

test('P1-4: all 4 client modules share unified Symbol.for("agPrism.historyHook") and clean up in any order', async () => {
  const inlineMod = require('../vendor/pulse-dashboard/inline-fallback.js');
  const bridgeMod = require('../pulse-vial-bridge.js');
  const draftsMod = require('../vendor/composer-drafts/composer-drafts-client.js');

  const CID_A = '11111111-1111-4111-8111-111111111111';
  const CID_B = '22222222-2222-4222-8222-222222222222';
  const CID_C = '33333333-3333-4333-8333-333333333333';
  const HIST_SYM = Symbol.for('agPrism.historyHook');

  const setup = () => {
    const env = createMockCgEnv({ cascadeId: CID_A, language: 'en' });
    const { win, doc, convView, makeEl } = env;
    doc.querySelector('#ag-prism-pulse-bar')?.remove?.();
    const origCreateEl = doc.createElement;
    doc.createElement = (t) => {
      const el = origCreateEl(t);
      el.attachShadow = () => { const sr = origCreateEl('shadow-root'); sr.getElementById = (id) => sr.querySelector('#' + id); el.shadowRoot = sr; return sr; };
      el.getBoundingClientRect = () => ({ left: 0, top: 0, right: 640, bottom: 32, width: 640, height: 32 });
      el.style.setProperty = (k, v) => { el.style[k] = v; };
      el.style.removeProperty = (k) => { delete el.style[k]; };
      return el;
    };
    win.location = { pathname: '/c/' + CID_A, href: 'http://localhost/c/' + CID_A, search: '', hash: '' };
    const origPush = function (_s, _t, u) { if (u) { win.location.pathname = String(u); win.location.href = 'http://localhost' + String(u); } };
    const origReplace = function (_s, _t, u) { if (u) { win.location.pathname = String(u); win.location.href = 'http://localhost' + String(u); } };
    win.history = { pushState: origPush, replaceState: origReplace };
    win.setTimeout = setTimeout;
    win.clearTimeout = clearTimeout;
    win.addEventListener = () => {};
    win.removeEventListener = () => {};
    win.MutationObserver = class { observe() {} disconnect() {} takeRecords() { return []; } };
    const shieldCalls = [];
    const inlineCalls = [];
    win.__agPrismMetricsCall = (raw) => {
      const req = JSON.parse(raw);
      inlineCalls.push(req.input.conversationId);
      queueMicrotask(() => win.__agPrismMetricsResolve?.(req.id, {
        quotaContext: 'acct-1',
        speed: { conversationId: req.input.conversationId || CID_A, model: 'Gemini 4 Neon', context: { usedTokens: 100000, maxTokens: 512000, usedFraction: 0.2, sampledAt: Date.now() } },
      }));
    };
    win.agPulseHost = {
      getMetrics: async (inp) => ({ quotaContext: 'acct-1', speed: { conversationId: inp?.conversationId || CID_A, context: { usedTokens: 100000, maxTokens: 512000, usedFraction: 0.2, sampledAt: Date.now() } } }),
    };
    const inputBox = doc.querySelector('[data-testid="agent-input-box"]');
    const footer = makeEl('div');
    footer.className = 'agy-composer-footer';
    footer.getBoundingClientRect = () => ({ left: 0, top: 0, right: 680, bottom: 32, width: 680, height: 32 });
    footer.appendChild(makeEl('div'));
    footer.appendChild(makeEl('div'));
    inputBox.appendChild(footer);
    env.editor.setAttribute('data-lexical-editor', 'true');
    env.editor.setAttribute('contenteditable', 'true');
    for (const n of [doc.documentElement, doc.body, convView, inputBox, env.editor, footer]) {
      n.style.setProperty = (k, v) => { n.style[k] = v; };
      n.style.removeProperty = (k) => { delete n.style[k]; };
    }
    const inlineCtl = inlineMod.createTelemetryController({ window: win, document: doc });
    inlineCtl.sync({ telemetryModule: 'on' });
    const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
    const unsubShield = cgShield.hookHistoryNav(win, () => shieldCalls.push(win.location.pathname));
    const draftsRt = draftsMod.createRuntime({ win, doc, enabled: true, config: { composerDrafts: true }, call: () => Promise.resolve({ ok: true, draft: null }) });
    return { win, convView, origPush, origReplace, inlineCtl, bridge, unsubShield, draftsRt, shieldCalls, inlineCalls };
  };

  const r1 = setup();
  const h1 = r1.win[HIST_SYM];
  assert.equal(h1.listeners.size, 4);
  r1.convView.setAttribute('data-cascade-id', CID_B);
  r1.win.history.pushState({}, '', '/c/' + CID_B);
  await new Promise((r) => setTimeout(r, 80));
  assert.deepEqual(r1.shieldCalls, ['/c/' + CID_B]);
  assert.ok(r1.inlineCalls.includes(CID_B));

  r1.unsubShield();
  r1.bridge.destroy();
  r1.draftsRt.destroy();
  assert.equal(h1.listeners.size, 1);
  r1.convView.setAttribute('data-cascade-id', CID_C);
  r1.win.history.replaceState({}, '', '/c/' + CID_C);
  await new Promise((r) => setTimeout(r, 80));
  assert.ok(r1.inlineCalls.includes(CID_C));
  r1.inlineCtl.destroy();
  assert.equal(r1.win.history.pushState, r1.origPush);
  assert.equal(r1.win.history.replaceState, r1.origReplace);
  assert.equal(Object.prototype.hasOwnProperty.call(r1.win, HIST_SYM), false);

  const r2 = setup();
  r2.inlineCtl.destroy();
  r2.bridge.destroy();
  r2.unsubShield();
  r2.draftsRt.destroy();
  assert.equal(r2.win.history.pushState, r2.origPush);
  assert.equal(Object.prototype.hasOwnProperty.call(r2.win, HIST_SYM), false);
});

test('Optimization 4: dirty-check skips redundant DOM writes, reads layout before writes, and caches/invalidates Fiber CID', async () => {
  const CID_1 = '11111111-1111-4111-8111-111111111111';
  const CID_2 = '22222222-2222-4222-8222-222222222222';
  const { win, doc, convView, pulseHost } = createMockCgEnv({ cascadeId: '', language: 'en' });
  convView.removeAttribute('data-cascade-id');
  win.location = { pathname: '/c/' + CID_1, search: '', hash: '' };

  let fiberPropReads = 0;
  Object.defineProperty(convView, '__reactFiberTest', {
    enumerable: true, configurable: true,
    get() { fiberPropReads += 1; return { return: { memoizedProps: { cascadeId: CID_1 }, return: null } }; },
  });

  const opLog = [];
  convView.getBoundingClientRect = () => { opLog.push('read:rect'); return { width: 400, height: 600 }; };
  const origCheck = convView.checkVisibility;
  convView.checkVisibility = () => { opLog.push('read:vis'); return origCheck ? origCheck.call(convView) : true; };

  let snapCalls = 0;
  const ctrl = cgClient.createContextGuardController({
    win, doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false, autoObserve: false,
    getContextSnapshot: async ({ cascadeId }) => { snapCalls += 1; return { cascadeId, usedFraction: 0.42, compactedCount: 0 }; },
  });

  const cardSec = pulseHost.shadowRoot.querySelector('[data-testid="ag-prism-context-guard-sec"]');
  const lbl = cardSec.querySelector('.ag-pcg-lbl');
  const thBtn = cardSec.querySelector('button[data-ag-pcg-th="80"]');
  let cardDomWrites = 0;
  const wrapWrite = (node, tag) => {
    let val = node.textContent;
    Object.defineProperty(node, 'textContent', {
      configurable: true,
      get() { return val; },
      set(v) { cardDomWrites += 1; opLog.push(`write:${tag}`); val = String(v ?? ''); },
    });
  };
  wrapWrite(lbl, 'lbl');
  wrapWrite(thBtn, 'btn');
  const origSa = thBtn.setAttribute.bind(thBtn);
  thBtn.setAttribute = (k, v) => { cardDomWrites += 1; opLog.push(`write:attr:${k}`); return origSa(k, v); };

  ctrl.renderCardSection();
  ctrl.renderCardSection();
  assert.equal(cardDomWrites, 0);

  await ctrl.evaluateNow();
  opLog.length = 0;
  fiberPropReads = 0;
  await ctrl.evaluateNow();
  assert.equal(cardDomWrites, 0);
  assert.equal(fiberPropReads, 1, `Warm evaluateNow must read cached Fiber slot at most once (got ${fiberPropReads})`);

  opLog.length = 0;
  cardSec.querySelector('button[data-ag-pcg-th="85"]').click();
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(cardDomWrites > 0);
  const firstWriteIdx = opLog.findIndex((x) => x.startsWith('write:'));
  assert.equal(opLog.slice(firstWriteIdx + 1).filter((x) => x.startsWith('read:')).length, 0);

  const convView2 = doc.createElement('div');
  convView2.setAttribute('data-testid', 'conversation-view');
  Object.defineProperty(convView2, '__reactFiberTest', {
    enumerable: true, configurable: true,
    get() { return { return: { memoizedProps: { cascadeId: CID_2 }, return: null } }; },
  });
  convView.remove();
  doc.body.appendChild(convView2);
  win.location.pathname = '/c/' + CID_2;
  const snap2 = await ctrl.evaluateNow();
  assert.equal(snap2.cascadeId, CID_2);
  assert.ok(snapCalls >= 2);
  ctrl.destroy();
});

test('P1-6 regression: same-URL reused convView Fiber CID mutation before trigger aborts stale RPC', async () => {
  const CID_1 = '33333333-3333-4333-8333-333333333333';
  const CID_2 = '44444444-4444-4444-8444-444444444444';
  const { win, doc, convView } = createMockCgEnv({ cascadeId: '', language: 'en' });
  convView.removeAttribute('data-cascade-id');
  win.location = { protocol: 'https:', href: 'https://127.0.0.1/workspace', pathname: '/workspace', search: '', hash: '' };

  let activeCid = CID_1;
  Object.defineProperty(convView, '__reactFiberReused', {
    enumerable: true, configurable: true,
    get() { return { return: { memoizedProps: { cascadeId: activeCid }, return: null } }; },
  });

  let rpcCalls = 0;
  const ctl = cgClient.createContextGuardController({
    win, doc, enabled: true, compactThreshold: '80', lang: 'en', autoPoll: false, settleMs: 60,
    getContextSnapshot: async ({ cascadeId }) => ({ cascadeId, verifiedCid: true, usedFraction: 0.85, compactedCount: 0, streaming: false, pendingApproval: false }),
    sendSilentCompactRpc: async () => { rpcCalls += 1; return { ok: true }; },
  });

  await ctl.evaluateNow();
  activeCid = CID_2;
  const aborted = await ctl.triggerSilentCompact(CID_1);
  assert.equal(aborted.ok, false);
  assert.equal(aborted.reason, 'session-changed');
  assert.equal(rpcCalls, 0);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(rpcCalls, 0);
  ctl.destroy();
});
