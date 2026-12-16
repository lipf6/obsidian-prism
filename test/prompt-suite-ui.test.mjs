import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const peClient = require('../vendor/prompt-enhancer/prompt-enhancer-client.js');
const pePanel = require('../vendor/prompt-enhancer/prompt-enhancer-panel.js');
const peI18n = require('../vendor/prompt-enhancer/prompt-enhancer-i18n.js');
const builders = require('../src/channels/builders-ch23-ch24.cjs');
const TID = 'prism-prompt-enhancer-';
const STYLE_ID = 'ag-prism-prompt-enhancer-css';
const PRESET_KEY = 'agPrism.promptEnhancer.preset.v1';
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const HTML_WRITE_RE = new RegExp(['inner', 'HTML', '|', 'outer', 'HTML', '|', 'insert', 'Adjacent', 'HTML'].join(''));
const HAS_SELECTOR = ':has' + '(';
const DIALOG_RE = /\b(?:alert|confirm)\s*\(/;
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const { equal: eq, deepEqual: deq, notEqual: neq, ok } = assert;

function matchSimple(el, sel) {
  if (!el || el.nodeType !== 1) return false;
  let rest = sel.trim(), m;
  if (!rest) return false;
  if ((m = /^[a-zA-Z0-9-]+/.exec(rest))) {
    if (el.tagName.toLowerCase() !== m[0].toLowerCase()) return false;
    rest = rest.slice(m[0].length);
  }
  for (const im of rest.matchAll(/#([A-Za-z0-9_-]+)/g)) if (el.id !== im[1]) return false;
  rest = rest.replace(/#[A-Za-z0-9_-]+/g, '');
  for (const cm of rest.matchAll(/\.([A-Za-z0-9_-]+)/g)) if (!el.className.split(/\s+/).includes(cm[1])) return false;
  rest = rest.replace(/\.[A-Za-z0-9_-]+/g, '');
  for (const am of rest.matchAll(/\[([a-zA-Z0-9_-]+)(?:([*^$]?)=["']([^"']*)["'])?\]/g)) {
    if (!el.hasAttribute(am[1])) return false;
    if (am[3] !== undefined) {
      const val = String(el.getAttribute(am[1]) || '');
      if (am[2] === '*' ? !val.includes(am[3]) : am[2] === '^' ? !val.startsWith(am[3]) : am[2] === '$' ? !val.endsWith(am[3]) : val !== am[3]) return false;
    }
  }
  rest = rest.replace(/\[[^\]]+\]/g, '');
  return rest.length === 0;
}

function createSuiteDom({ initialText = '', language = 'en', shadow = false, cascadeId = 'cid-suite', innerWidth = 1280, innerHeight = 800 } = {}) {
  let balance = 0;
  const domBusHandlers = new Set();
  const makeEl = (tag, owner) => {
    const attrs = new Map(), handlers = new Map(), children = [];
    let ownText = '';
    const attach = (c, idx = children.length) => {
      if (!c) return c;
      if (c.parentNode) c.parentNode.removeChild?.(c);
      c.parentNode = el; c.parentElement = el;
      const syncConn = (n, v) => { n.isConnected = v; for (const k of n.children || []) syncConn(k, v); };
      syncConn(c, el.isConnected);
      if (idx < 0 || idx >= children.length) children.push(c); else children.splice(idx, 0, c);
      return c;
    };
    const el = {
      tagName: String(tag).toUpperCase(), nodeType: 1, id: '', className: '', children, childNodes: children,
      parentNode: null, parentElement: null, hidden: false, disabled: false, isConnected: true, style: {},
      value: tag === 'textarea' ? initialText : '',
      classList: {
        contains: (c) => el.className.split(/\s+/).filter(Boolean).includes(c),
        add: (c) => { if (!el.classList.contains(c)) el.className = `${el.className} ${c}`.trim(); },
        remove: (c) => { el.className = el.className.split(/\s+/).filter((x) => x !== c).join(' '); },
      },
      setAttribute(k, v) { attrs.set(String(k), String(v)); if (k === 'id') el.id = String(v); if (k === 'class') el.className = String(v); },
      getAttribute(k) { if (k === 'class' && el.className) return el.className; return attrs.has(String(k)) ? attrs.get(String(k)) : null; },
      hasAttribute(k) { return attrs.has(String(k)); },
      removeAttribute(k) { attrs.delete(String(k)); if (k === 'class') el.className = ''; if (k === 'id') el.id = ''; },
      appendChild(c) { return attach(c); },
      insertBefore(c, ref) { return attach(c, ref ? children.indexOf(ref) : children.length); },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); c.parentNode = null; c.parentElement = null; c.isConnected = false; return c; },
      remove() { if (el.parentNode) el.parentNode.removeChild(el); el.isConnected = false; },
      contains(n) { return n === el || children.some((c) => c === n || c.contains?.(n)); },
      matches(sel) {
        if (el.tagName[0] === '#') return false;
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
          if (!p.includes(' ')) return matchSimple(el, p);
          const segs = p.split(/\s+/).filter(Boolean);
          if (!matchSimple(el, segs[segs.length - 1])) return false;
          let cur = el.parentElement;
          for (let i = segs.length - 2; i >= 0; i--) {
            while (cur && !matchSimple(cur, segs[i])) cur = cur.parentElement;
            if (!cur) return false;
            cur = cur.parentElement;
          }
          return true;
        });
      },
      closest(sel) { for (let n = el; n; n = n.parentNode) if (n.matches?.(sel)) return n; return null; },
      querySelectorAll(sel) { const out = []; const walk = (n) => { for (const c of n.children || []) { if (c.matches?.(sel)) out.push(c); walk(c); } }; walk(el); return out; },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      addEventListener(ev, fn) { if (!handlers.has(ev)) handlers.set(ev, []); handlers.get(ev).push(fn); balance += 1; },
      removeEventListener(ev, fn) { const a = handlers.get(ev); if (!a) return; const i = a.indexOf(fn); if (i >= 0) { a.splice(i, 1); balance -= 1; } },
      dispatchEvent(ev) {
        const evt = typeof ev === 'object' ? ev : { type: String(ev) };
        if (!evt.target) evt.target = el;
        evt.preventDefault = evt.preventDefault || (() => { evt.defaultPrevented = true; });
        evt.stopPropagation = evt.stopPropagation || (() => {});
        const route = [];
        for (let n = el; n; n = n.parentNode) route.push(n);
        if (!evt.composedPath) evt.composedPath = () => route;
        for (const n of route) for (const h of [...(n._handlers.get(evt.type) || [])]) h(evt);
        return !evt.defaultPrevented;
      },
      click() { el.dispatchEvent({ type: 'click' }); },
      focus() { doc.activeElement = el; },
      getBoundingClientRect() { return el._rect || { width: 420, height: 80, top: 300, left: 10, right: 430 }; },
      get firstChild() { return children[0] || null; },
      get firstElementChild() { return children.find((c) => c.nodeType === 1) || null; },
      get lastElementChild() { for (let i = children.length - 1; i >= 0; i--) if (children[i].nodeType === 1) return children[i]; return null; },
      get nextSibling() { if (!el.parentNode) return null; const i = el.parentNode.children.indexOf(el); return i >= 0 ? el.parentNode.children[i + 1] || null : null; },
      get ownerDocument() { return owner || doc; },
      _handlers: handlers,
    };
    Object.defineProperty(el, 'textContent', {
      get() { return ownText + children.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent) || '').join(''); },
      set(v) { ownText = String(v); for (const c of children) c.parentNode = null; children.length = 0; },
      enumerable: true,
    });
    if (shadow) el.attachShadow = () => { const sr = makeEl('#shadow-root', el.ownerDocument); sr.parentNode = el; el.shadowRoot = sr; return sr; };
    return el;
  };
  const html = makeEl('html'), head = makeEl('head'), body = makeEl('body');
  html.setAttribute('data-ag-cs-lang', language);
  html.appendChild(head); html.appendChild(body);
  const conv = makeEl('div');
  conv.setAttribute('data-testid', 'conversation-view'); conv.setAttribute('data-cascade-id', cascadeId);
  conv._rect = { width: innerWidth, height: innerHeight, top: 0, left: 0, right: innerWidth };
  const rootBox = makeEl('div');
  rootBox.className = 'surface-composer';
  rootBox.setAttribute('data-testid', 'agent-input-box');
  const editor = makeEl('textarea');
  editor.setAttribute('data-testid', 'composer-editor-input'); editor.value = initialText;
  const footer = makeEl('div');
  footer.setAttribute('data-testid', 'composer-footer');
  rootBox.appendChild(editor); rootBox.appendChild(footer); conv.appendChild(rootBox); body.appendChild(conv);
  const store = new Map(), lsStore = new Map();
  const mkStorage = (m) => ({ getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
  const doc = {
    documentElement: html, head, body, hidden: false, title: 'Antigravity', activeElement: body,
    createElement: (t) => makeEl(t), createElementNS: (_ns, t) => makeEl(t), createDocumentFragment: () => makeEl('#fragment'),
    createTextNode: (t) => ({
      nodeType: 3, nodeValue: String(t), textContent: String(t), parentNode: null, parentElement: null,
      get nextSibling() { if (!this.parentNode) return null; const i = this.parentNode.children.indexOf(this); return i >= 0 ? this.parentNode.children[i + 1] || null : null; },
    }),
    querySelector: (s) => html.querySelector(s), querySelectorAll: (s) => html.querySelectorAll(s), getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener: (ev, fn, o) => html.addEventListener(ev, fn, o), removeEventListener: (ev, fn, o) => html.removeEventListener(ev, fn, o),
    dispatchEvent: (ev) => html.dispatchEvent(ev), execCommand: () => false,
  };
  const win = {
    document: doc, innerWidth, innerHeight, Date, Map, Set, Array, Object, Math, Number, String, Boolean, Promise, RegExp, JSON, Error,
    setTimeout, clearTimeout,
    getComputedStyle: (el) => ({ position: el?.style?.position || 'static', display: el?.style?.display || '', visibility: el?.style?.visibility || '', opacity: el?.style?.opacity || '', overflowX: el?.style?.overflowX || '', overflow: el?.style?.overflow || '', contain: el?.style?.contain || '' }),
    navigator: { language, clipboard: { writeText: async () => {} } },
    sessionStorage: mkStorage(store), localStorage: mkStorage(lsStore),
    Event: class { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } },
    InputEvent: class { constructor(type, init = {}) { this.type = type; Object.assign(this, init); } },
    CustomEvent: class { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    MutationObserver: class { constructor(cb) { this.cb = cb; } observe() {} disconnect() {} takeRecords() { return []; } },
    requestAnimationFrame: (cb) => { const t = setTimeout(cb, 0); t.unref?.(); return t; }, cancelAnimationFrame: (t) => clearTimeout(t),
    addEventListener: (ev, fn, o) => html.addEventListener(ev, fn, o), removeEventListener: (ev, fn, o) => html.removeEventListener(ev, fn, o),
    dispatchEvent: (ev) => html.dispatchEvent(ev),
    __agPrismDomBus: { subscribe(id, cb, opts) { const sub = { id, cb, opts }; domBusHandlers.add(sub); return () => domBusHandlers.delete(sub); } },
    get listenerBalance() { return balance; }, get domBusCount() { return domBusHandlers.size; },
  };
  win.window = win; win.top = win; win.self = win; doc.defaultView = win;
  return { win, doc, html, editor, footer, rootBox, body, conv, makeEl };
}

function createRuntime(dom, config = {}, onCall = null) {
  const calls = [];
  dom.win.__agPrismPromptEnhancerCall = (raw) => {
    const req = JSON.parse(raw);
    calls.push(req);
    if (onCall) onCall(req, calls);
  };
  const rt = peClient.createRuntime({ win: dom.win, doc: dom.doc, config: { enabled: true, lang: 'en', ...config } });
  return { rt, calls };
}
const hostOf = (dom) => dom.doc.querySelector(`[data-testid="${TID}suite"]`);
const q = (root, sel) => root.querySelector(sel);
const qa = (root, sel) => root.querySelectorAll(sel);
const tid = (root, name) => q(root, `[data-testid="${TID}${name}"]`);
const act = (root, name, arg) => qa(root, `[data-pe-act="${name}"]`).find((n) => arg === undefined || n.getAttribute('data-pe-arg') === arg);
const hotkey = (dom) => dom.doc.dispatchEvent({ type: 'keydown', key: 'e', altKey: true, shiftKey: true });
const reqLast = (calls, action) => calls.filter((c) => c.action === action).at(-1);
const replyLast = (dom, calls, action, res) => dom.win.__agPrismPromptEnhancerResolve(reqLast(calls, action).id, res);
const setDraft = (el, val) => { el.value = val; el.dispatchEvent({ type: 'input' }); };
const dbg = (rt) => rt.getDebugState();

test('1. Zero panel on mount, Shadow :host z:1 < snow z:2, dual-mode right vs top dock & frost avoidance + ResizeObserver + theme', async () => {
  const ROList = [];
  const dom = createSuiteDom({ initialText: '', shadow: true, innerWidth: 1280 });
  dom.win.ResizeObserver = class {
    constructor(cb) { this.cb = cb; this.els = new Set(); ROList.push(this); }
    observe(el) { this.els.add(el); } unobserve(el) { this.els.delete(el); } disconnect() { this.els.clear(); this.disconnected = true; }
  };
  dom.rootBox._rect = { left: 10, width: 420, height: 80, top: 300, right: 430 };
  const snow = dom.makeEl('div'); snow.className = 'holiday-snow-overlay';
  const dismissBtn = dom.makeEl('button');
  dismissBtn.setAttribute('data-testid', 'holiday-frost-dismiss-button');
  dismissBtn.style.opacity = '0';
  dismissBtn._rect = { left: 18, right: 110, width: 92, height: 24 };
  dom.editor.remove();
  dom.rootBox.appendChild(snow); dom.rootBox.appendChild(dismissBtn); dom.rootBox.appendChild(dom.editor);

  eq(/:host,\.ag-pe-root\{[^}]*z-index:1\b/.test(pePanel.EAR_CSS), true);
  eq(pePanel.EAR_CSS.includes('left:100%'), true);
  eq(pePanel.EAR_CSS.includes('bottom:16px'), true);
  eq(pePanel.EAR_CSS.includes('.ag-pe-more'), false);
  eq(pePanel.EAR_CSS.includes('[data-pe-has-draft="0"]'), true);

  const { rt } = createRuntime(dom);
  const host = hostOf(dom), sr = host.shadowRoot, earBtn = tid(sr, 'btn');
  eq(host.parentNode, dom.rootBox); eq(dom.rootBox.firstChild, host);
  eq(dom.rootBox.style.position, 'relative');
  eq(tid(sr, 'panel'), null); eq(tid(dom.doc, 'panel'), null);
  eq(tid(sr, 'more'), null);
  eq(host.getAttribute('data-pe-dock'), 'right');
  eq(host.getAttribute('data-pe-has-draft'), '0');
  eq(earBtn.getAttribute('data-pe-has-draft'), '0');
  eq(dbg(rt).hasDraft, false);
  eq(dbg(rt).peDock, 'right'); eq(dbg(rt).peTheme, 'dark');

  // Typing draft flips data-pe-has-draft to 1 on both host & earBtn, steady-state typing skips redundant renders, clearing flips back to 0
  setDraft(dom.editor, 'hello');
  eq(host.getAttribute('data-pe-has-draft'), '1');
  eq(earBtn.getAttribute('data-pe-has-draft'), '1');
  eq(dbg(rt).hasDraft, true);
  let attrWrites = 0;
  const origSetAttr = host.setAttribute.bind(host);
  host.setAttribute = (k, v) => { attrWrites += 1; return origSetAttr(k, v); };
  setDraft(dom.editor, 'hello world');
  dom.editor.value = 'hello world!';
  dom.editor.dispatchEvent({ type: 'keyup' });
  eq(attrWrites, 0);
  host.setAttribute = origSetAttr;
  setDraft(dom.editor, '');
  eq(host.getAttribute('data-pe-has-draft'), '0');
  eq(earBtn.getAttribute('data-pe-has-draft'), '0');
  eq(dbg(rt).hasDraft, false);
  dom.editor.value = 'via keyup';
  dom.editor.dispatchEvent({ type: 'keyup' });
  eq(host.getAttribute('data-pe-has-draft'), '1');
  eq(earBtn.getAttribute('data-pe-has-draft'), '1');
  setDraft(dom.editor, '');

  // Theme switches automatically from dark to light
  dom.html.setAttribute('data-ag-cs-theme', 'light');
  rt.sync();
  eq(host.getAttribute('data-pe-theme'), 'light'); eq(dbg(rt).peTheme, 'light');

  // Overview sibling overlaps (<40px clearance) -> automatic top dock avoiding frost dismiss button (+8px)
  const ov = dom.makeEl('div');
  ov.className = 'overview-panel-host-sibling';
  ov._rect = { left: 460, right: 900, width: 440, height: 700 };
  dom.body.appendChild(ov);
  rt.sync();
  eq(host.getAttribute('data-pe-dock'), 'top'); eq(dbg(rt).peDock, 'top');
  const earWrap = tid(sr, 'ear');
  eq(earWrap.style.left, '108px');
  eq(ROList[0].els.has(dismissBtn), true);
  eq(ROList[0].els.has(ov), true);

  // Hiding or removing frost button falls back to left: 10px
  dismissBtn.hidden = true; dismissBtn.click(); await tick();
  eq(earWrap.style.left, '10px');
  dismissBtn.hidden = false; rt.sync();
  eq(earWrap.style.left, '108px');
  dismissBtn.remove(); rt.sync();
  eq(earWrap.style.left, '10px');

  // Removing overview & wide window -> returns to right dock; narrow window -> top dock
  ov.remove(); rt.sync();
  eq(host.getAttribute('data-pe-dock'), 'right');
  dom.win.innerWidth = 460;
  ROList[0].cb(); await tick();
  eq(host.getAttribute('data-pe-dock'), 'top');
  eq(earWrap.style.left, '10px');

  rt.destroy();
  eq(dom.rootBox.style.position, ''); eq(ROList[0].disconnected, true);
  eq(dom.win.listenerBalance, 0);
});

test('2. Single-click / Alt+Shift+E: empty draft 3s toast (0 RPC), stream without panel, background continuity & second click cancels', async () => {
  const dom = createSuiteDom({ initialText: '', shadow: true });
  const { rt, calls } = createRuntime(dom);
  const host = hostOf(dom), sr = host.shadowRoot, earBtn = tid(sr, 'btn');

  // Empty draft -> toast, 0 RPC, 0 panel
  earBtn.click();
  eq(calls.filter((c) => c.action === 'enhance').length, 0);
  eq(tid(sr, 'panel'), null);
  eq(tid(sr, 'toast').hidden, false);
  eq(tid(sr, 'toast').textContent, peI18n.getClientText('en', dom.doc).emptyInput);

  // Hotkey on empty draft also shows toast without RPC
  hotkey(dom);
  eq(calls.filter((c) => c.action === 'enhance').length, 0);
  eq(tid(sr, 'panel'), null);

  // Non-empty draft -> fires enhance + stream:true WITHOUT opening panel
  dom.editor.value = 'write a bounded retry queue';
  earBtn.click(); await tick();
  const enhReq = reqLast(calls, 'enhance');
  eq(enhReq.payload.stream, true); eq(enhReq.payload.preset, 'concise');
  eq(tid(sr, 'panel'), null);
  eq(earBtn.getAttribute('data-pe-state'), 'running');
  eq(earBtn.getAttribute('aria-busy'), 'true');
  eq(earBtn.getAttribute('aria-label'), peI18n.getClientText('en', dom.doc).loadingTitle);
  eq(dbg(rt).loading, true); eq(dbg(rt).peState, 'running');

  const reqId = enhReq.payload.requestId;
  eq(rt.onChunk(reqId, { requestId: reqId, delta: 'Step 1' }), true);
  eq(rt.onChunk('stale-req', { requestId: 'stale-req', text: 'NO' }), false);

  // Outside pointerdown, scroll, or blur must NOT cancel running request
  const outside = dom.makeEl('div'); dom.body.appendChild(outside);
  outside.dispatchEvent({ type: 'pointerdown' });
  dom.win.dispatchEvent({ type: 'scroll' });
  dom.editor.focus(); outside.focus();
  eq(dbg(rt).loading, true);
  eq(calls.filter((c) => c.action === 'cancel').length, 0);

  // Second click during running cancels immediately via cancel RPC and restores idle
  earBtn.click(); await tick();
  const cancelCall = reqLast(calls, 'cancel');
  eq(cancelCall.payload.requestId, reqId);
  eq(dbg(rt).loading, false); eq(dbg(rt).peState, 'idle');
  eq(earBtn.getAttribute('data-pe-state'), 'idle');
  eq(earBtn.getAttribute('aria-busy'), 'false');
  eq(tid(sr, 'toast').textContent, peI18n.getClientText('en', dom.doc).cancelled);

  // Alt+Shift+E starts and cancels too
  hotkey(dom); await tick();
  eq(dbg(rt).loading, true);
  hotkey(dom); await tick();
  eq(calls.filter((c) => c.action === 'cancel').length, 2);
  eq(dbg(rt).loading, false);

  rt.destroy();
});

test('3. One-click success: allowReturnFocus -> in-place replace -> undo pill -> 1-click restore & hide on edit/send', async () => {
  const focusCalls = [];
  const dom = createSuiteDom({ initialText: 'draft before enhance', shadow: true });
  dom.win.__agPrismStrictInputFocus = { allowReturnFocus: (d, el, ms) => focusCalls.push({ d, el, ms }) };
  const { rt, calls } = createRuntime(dom);
  const sr = hostOf(dom).shadowRoot, earBtn = tid(sr, 'btn'), undoBtn = tid(sr, 'restore');
  eq(undoBtn.hidden, true);

  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: 'Structured prompt:\n- Implement bounded queue' });
  await tick();
  eq(dom.editor.value, 'Structured prompt:\n- Implement bounded queue');
  eq(tid(sr, 'panel'), null);
  eq(undoBtn.hidden, false);
  ok(focusCalls.length >= 1);
  ok(focusCalls.every((c) => c.d === dom.doc && c.el === dom.editor && c.ms === 250));

  // 1-click undo restores original draft in-place with allowReturnFocus
  undoBtn.click();
  eq(dom.editor.value, 'draft before enhance');
  eq(undoBtn.hidden, true);
  eq(tid(sr, 'toast').textContent, peI18n.getClientText('en', dom.doc).restored);
  ok(focusCalls.length >= 2);

  // Manual edit after replace hides undo pill naturally
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: 'Enhanced v2' });
  await tick();
  eq(undoBtn.hidden, false);
  setDraft(dom.editor, 'Enhanced v2 + user manual edit');
  eq(undoBtn.hidden, true);

  // Sending message (editor becomes empty + sync) hides undo pill naturally
  dom.editor.value = 'draft v3';
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: 'Enhanced v3' });
  await tick();
  eq(undoBtn.hidden, false);
  // Direct mutation without input event triggers restoreConflict on restoreDraft()
  dom.editor.value = 'edited without input event';
  const conflictUndo = rt.restoreDraft();
  eq(conflictUndo.ok, false); eq(conflictUndo.reason, 'draft-modified');
  eq(tid(sr, 'toast').textContent, peI18n.getClientText('en', dom.doc).restoreConflict);
  dom.editor.value = '';
  rt.sync();
  eq(undoBtn.hidden, true);

  rt.destroy();
});

test('4. Conflict / missing-tokens / language-mismatch preserve draft and open compact safety micro-card', async () => {
  const focusCalls = [];
  let copiedText = '';
  const dom = createSuiteDom({ initialText: 'Fix `src/app.js` bug', shadow: true });
  dom.win.__agPrismStrictInputFocus = { allowReturnFocus: (d, el, ms) => focusCalls.push({ d, el, ms }) };
  dom.win.navigator.clipboard = { writeText: async (t) => { copiedText = t; } };
  const { rt, calls } = createRuntime(dom);
  const sr = hostOf(dom).shadowRoot, earBtn = tid(sr, 'btn');

  // Case A: Mid-flight edit conflict
  earBtn.click(); await tick();
  dom.editor.value = 'User typed something else mid-flight';
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: 'Enhanced conflicting output' });
  await tick();
  eq(dom.editor.value, 'User typed something else mid-flight');
  ok(tid(sr, 'panel'));
  eq(tid(sr, 'notice').textContent, peI18n.getClientText('en', dom.doc).replaceConflict);
  eq(tid(sr, 'content').textContent, 'Enhanced conflicting output');
  tid(sr, 'copy').click();
  eq(copiedText, 'Enhanced conflicting output');
  eq(tid(sr, 'copy').textContent, peI18n.getClientText('en', dom.doc).copied);
  tid(sr, 'replace').click();
  eq(dom.editor.value, 'Enhanced conflicting output');
  eq(tid(sr, 'panel'), null);
  eq(tid(sr, 'restore').hidden, false);
  ok(focusCalls.length >= 1);

  // Case B: missing-tokens warning
  tid(sr, 'restore').click();
  dom.editor.value = 'Fix `src/app.js` bug';
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: 'Fix bug cleanly', tokensPreserved: false, warning: 'missing-tokens' });
  await tick();
  eq(dom.editor.value, 'Fix `src/app.js` bug');
  assert.match(tid(sr, 'notice').textContent, /identifiers may have changed/i);
  tid(sr, 'close').click();
  eq(tid(sr, 'panel'), null); eq(dom.doc.activeElement, dom.editor);

  // Case C: language-mismatch warning
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: '请修复此问题', warning: 'language-mismatch' });
  await tick();
  eq(dom.editor.value, 'Fix `src/app.js` bug');
  assert.match(tid(sr, 'notice').textContent, /Output language differs/i);
  tid(sr, 'close').click();

  // Case D: stream truncated opens safety preview panel instead of overwriting draft
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', {
    ok: true,
    enhanced: 'Partial output before cutoff',
    truncated: true,
    warning: 'truncated',
    warnings: ['truncated'],
  });
  await tick();
  eq(dom.editor.value, 'Fix `src/app.js` bug');
  ok(tid(sr, 'panel'));
  const truncatedText = peI18n.getClientText('en', dom.doc).truncatedWarning;
  ok(truncatedText && truncatedText.length > 0);
  eq(tid(sr, 'notice').textContent, truncatedText);
  tid(sr, 'close').click();

  // Case E: has-placeholder opens safety preview panel cleanly
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', {
    ok: true,
    enhanced: 'Fix [待补充: config path] cleanly',
    warning: 'has-placeholder',
    warnings: ['has-placeholder'],
  });
  await tick();
  eq(dom.editor.value, 'Fix `src/app.js` bug');
  const placeholderText = peI18n.getClientText('en', dom.doc).placeholderWarning;
  ok(placeholderText && placeholderText.length > 0);
  eq(tid(sr, 'notice').textContent, placeholderText);
  tid(sr, 'close').click();

  // Case F: over-expanded opens safety preview panel cleanly
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', {
    ok: true,
    enhanced: 'Very long bloated output '.repeat(4),
    warning: 'over-expanded',
    warnings: ['over-expanded'],
  });
  await tick();
  eq(dom.editor.value, 'Fix `src/app.js` bug');
  const overExpandedText = peI18n.getClientText('en', dom.doc).overExpandedWarning;
  ok(overExpandedText && overExpandedText.length > 0);
  eq(tid(sr, 'notice').textContent, overExpandedText);
  tid(sr, 'close').click();

  // Case G: warnCode gating falls back to warnCode if i18n text is missing, and draftChanged + warnCode merges both notices
  const origI18n = dom.win.__agPrismPromptEnhancerI18n;
  dom.win.__agPrismPromptEnhancerI18n = {
    ...origI18n,
    getClientText: (loc, d) => ({ ...origI18n.getClientText(loc, d), overExpandedWarning: '', tokenWarning: '' }),
  };
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', {
    ok: true,
    enhanced: 'Unsafe expanded text',
    warning: 'over-expanded',
    warnings: ['over-expanded'],
  });
  await tick();
  eq(dom.editor.value, 'Fix `src/app.js` bug', 'Missing i18n label must NEVER skip warnCode safety preview');
  eq(tid(sr, 'notice').textContent, 'over-expanded');
  tid(sr, 'close').click();
  dom.win.__agPrismPromptEnhancerI18n = origI18n;

  // Case H: draftChanged AND warnCode merges "${replaceConflict} · ${warnNotice}" and sets both conflict + warning
  const pBoth = rt.triggerEnhancement({ preview: false });
  await tick();
  setDraft(dom.editor, 'Modified by user during request');
  replyLast(dom, calls, 'enhance', {
    ok: true,
    enhanced: 'Partial output',
    truncated: true,
    warning: 'truncated',
  });
  const bothOut = await pBoth;
  eq(bothOut.ok, false);
  eq(bothOut.conflict, true);
  eq(bothOut.reason, 'draft-conflict');
  eq(bothOut.warning, 'truncated');
  eq(
    tid(sr, 'notice').textContent,
    `${peI18n.getClientText('en', dom.doc).replaceConflict} · ${peI18n.getClientText('en', dom.doc).truncatedWarning}`
  );
  tid(sr, 'close').click();

  // Verify non-CJK locales expose new warnings with 0 Hanzi
  for (const loc of ['en', 'es', 'fr', 'de', 'tr']) {
    const txt = peI18n.getClientText(loc, dom.doc);
    for (const k of ['truncatedWarning', 'placeholderWarning', 'overExpandedWarning']) {
      ok(txt[k] && txt[k].length > 0, `Missing ${k} for ${loc}`);
      eq(/[\u4e00-\u9fff]/.test(txt[k]), false, `${loc}.${k} must have 0 Hanzi`);
    }
  }

  rt.destroy();
});

test('5. Mini preset menu: contextmenu toggle on single ear, localStorage preset, 3-turn context toggle, Dock AI jump & Esc/outside guard', async () => {
  const shuttleCalls = [], dockCalls = [];
  const dom = createSuiteDom({ initialText: 'optimize query', shadow: true });
  dom.win.__agPrismDockShuttle = { open: (opts) => { shuttleCalls.push(opts); return true; } };
  // Add 4 conversation turns + reasoning noise
  for (let i = 1; i <= 4; i++) {
    const u = dom.makeEl('div'); u.setAttribute('data-testid', 'user-message-bubble'); u.textContent = `User turn ${i}`;
    const a = dom.makeEl('div'); a.setAttribute('data-testid', 'agent-response'); a.textContent = `Assistant turn ${i}`;
    dom.conv.insertBefore(u, dom.rootBox); dom.conv.insertBefore(a, dom.rootBox);
  }
  const rWrap = dom.makeEl('div'); rWrap.setAttribute('data-message-type', 'reasoning');
  const rInner = dom.makeEl('div'); rInner.setAttribute('data-testid', 'agent-response'); rInner.textContent = 'Hidden reasoning';
  rWrap.appendChild(rInner); dom.conv.insertBefore(rWrap, dom.rootBox);

  const { rt, calls } = createRuntime(dom);
  const sr = hostOf(dom).shadowRoot, earBtn = tid(sr, 'btn'), menu = tid(sr, 'menu');
  eq(tid(sr, 'more'), null);
  eq(menu.hidden, true);
  eq(act(sr, 'preset', 'concise').getAttribute('data-on'), '1');

  // Right-click ear opens menu without stealing editor focus, and right-clicking again toggles it closed
  dom.editor.focus();
  earBtn.dispatchEvent({ type: 'contextmenu' });
  eq(menu.hidden, false); eq(dom.doc.activeElement, dom.editor);
  earBtn.dispatchEvent({ type: 'contextmenu' });
  eq(menu.hidden, true);
  earBtn.dispatchEvent({ type: 'contextmenu' });
  eq(menu.hidden, false);

  // Select architecture preset -> closes menu & persists to localStorage
  act(sr, 'preset', 'architecture').click();
  eq(menu.hidden, true);
  eq(dom.win.localStorage.getItem(PRESET_KEY), 'architecture');
  eq(act(sr, 'preset', 'architecture').getAttribute('data-on'), '1');

  // Reopen via contextmenu -> toggle recent 3 turns context (starts true -> false -> true)
  earBtn.dispatchEvent({ type: 'contextmenu' }); eq(menu.hidden, false);
  const ctxBtn = tid(sr, 'ctx');
  eq(dbg(rt).includeRecentContext, true);
  eq(ctxBtn.getAttribute('aria-checked'), 'true');
  eq(ctxBtn.getAttribute('data-on'), '1');
  ctxBtn.click(); await tick();
  eq(ctxBtn.getAttribute('aria-checked'), 'false');
  eq(ctxBtn.getAttribute('data-on'), '0');
  let saveCfg = reqLast(calls, 'save-config');
  eq(saveCfg.payload.includeRecentContext, false); eq(saveCfg.payload.recentContextCount, 3);
  ctxBtn.click(); await tick();
  eq(ctxBtn.getAttribute('aria-checked'), 'true');
  eq(ctxBtn.getAttribute('data-on'), '1');
  saveCfg = reqLast(calls, 'save-config');
  eq(saveCfg.payload.includeRecentContext, true); eq(saveCfg.payload.recentContextCount, 3);

  // Esc closes menu keeping focus on editor
  dom.doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  eq(menu.hidden, true); eq(dom.doc.activeElement, dom.editor);

  // Outside click closes menu WITHOUT stealing focus away from outside element
  earBtn.dispatchEvent({ type: 'contextmenu' }); eq(menu.hidden, false);
  const outside = dom.makeEl('button'); dom.body.appendChild(outside); outside.focus();
  outside.dispatchEvent({ type: 'pointerdown' });
  eq(menu.hidden, true); eq(dom.doc.activeElement, outside);

  // Trigger enhance -> sends persisted preset 'architecture' + last 3 turns (6 messages) without reasoning
  earBtn.click(); await tick();
  const enh = reqLast(calls, 'enhance');
  eq(enh.payload.preset, 'architecture');
  eq(enh.payload.includeRecentContext, true);
  eq(enh.payload.recentContextCount, 3);
  eq(enh.payload.recentContext.length, 6);
  eq(enh.payload.recentContext[0].text, 'User turn 2');
  eq(enh.payload.recentContext.at(-1).text, 'Assistant turn 4');
  eq(enh.payload.recentContext.some((x) => x.text.includes('Hidden reasoning')), false);
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: 'arch output' }); await tick();

  // AI Settings menu item triggers Prism Dock AI jump (shuttle & fallback)
  earBtn.dispatchEvent({ type: 'contextmenu' });
  tid(sr, 'ai').click();
  deq(shuttleCalls.at(-1), { tab: 'ai', fieldId: 'ai-profiles-section' });
  delete dom.win.__agPrismDockShuttle;
  dom.win.__agPrismDock = { open: (opts) => { dockCalls.push(opts); return true; } };
  earBtn.dispatchEvent({ type: 'contextmenu' }); tid(sr, 'ai').click();
  deq(dockCalls.at(-1), { tab: 'ai' });

  // New runtime hydrates persisted preset 'architecture' from localStorage
  rt.destroy();
  const { rt: rt2 } = createRuntime(dom);
  eq(dbg(rt2).pePreset, 'architecture');
  rt2.destroy();
});

test('6. 11 locales (0 Han in non-CJK) + all 10 error codes (incl. insecure_http_blocked & truncated) + Retry / Dock / Close', async () => {
  eq(peI18n.ERROR_CODES.length, 10);
  for (const required of ['insecure_http_blocked', 'truncated', 'no_profile', 'auth_failed', 'rate_limited', 'network_error', 'timeout', 'empty_prompt', 'prompt_too_long', 'provider_error']) {
    ok(peI18n.ERROR_CODES.includes(required), `missing ${required}`);
  }
  const ALL_11 = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const NON_CJK = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  for (const loc of ALL_11) {
    for (const [k, v] of Object.entries(peI18n.CLIENT_TEXT[loc])) {
      ok(typeof v === 'string' && v.length > 0, `${loc}.${k} empty`);
      if (NON_CJK.includes(loc)) eq(CJK_RE.test(v), false, `CJK leaked in ${loc}.${k}`);
    }
    for (const code of peI18n.ERROR_CODES) {
      const txt = peI18n.errorText(loc, code);
      const parts = txt.split('|');
      eq(parts.length, 2, `${loc}.${code} format`);
      ok(parts[0].length > 0 && parts[1].length > 0, `${loc}.${code} parts non-empty`);
    }
  }
  eq(peI18n.errorText('zh-CN', 'insecure_http_blocked'), '远端 HTTP 被拦截。|改用 HTTPS 或开启允许 HTTP。');
  eq(peI18n.errorText('zh-CN', 'truncated'), '输出被截断。|请缩短草稿或换模型。');
  eq(peI18n.CLIENT_TEXT.en.moreOptions, undefined);
  eq(peI18n.CLIENT_TEXT['zh-CN'].pConcise, '基础润色');
  eq(peI18n.CLIENT_TEXT['zh-CN'].pArchitecture, '规划拆解');
  eq(peI18n.CLIENT_TEXT['zh-CN'].pElaborate, '专业严谨');
  eq(peI18n.CLIENT_TEXT['zh-CN'].pDebug, '精准排障');
  eq(peI18n.CLIENT_TEXT['zh-CN'].buttonTitle, '优化提示词（右键选风格 · Alt+Shift+E）');
  eq(peI18n.CLIENT_TEXT.en.pConcise, 'Basic Polish');
  eq(peI18n.CLIENT_TEXT.en.pArchitecture, 'Planning & Split');
  eq(peI18n.CLIENT_TEXT.en.pElaborate, 'Pro & Rigorous');
  eq(peI18n.CLIENT_TEXT.en.pDebug, 'Precise Debug');
  eq(peI18n.CLIENT_TEXT.en.buttonTitle, 'Optimize prompt (Right-click for presets · Alt+Shift+E)');

  const shuttleCalls = [];
  const dom = createSuiteDom({ initialText: 'error probe draft', shadow: true });
  dom.win.__agPrismDockShuttle = { open: (opts) => { shuttleCalls.push(opts); return true; } };
  const { rt, calls } = createRuntime(dom);
  const sr = hostOf(dom).shadowRoot, earBtn = tid(sr, 'btn');

  for (const code of ['insecure_http_blocked', 'truncated', 'no_profile', 'auth_failed', 'rate_limited', 'network_error', 'timeout', 'provider_error']) {
    earBtn.click(); await tick();
    replyLast(dom, calls, 'enhance', { ok: false, errorCode: code, error: 'raw stack Trace at secret_fn' });
    await tick();
    const panel = tid(sr, 'panel'), notice = tid(sr, 'notice');
    ok(panel); eq(panel.getAttribute('data-tone'), 'error');
    eq(notice.getAttribute('data-pe-error'), code);
    const [what, cause] = peI18n.errorText('en', code, dom.doc).split('|');
    eq(notice.children[0].textContent, what); eq(notice.children[1].textContent, cause);
    deq(notice.children[2].children.map((b) => b.getAttribute('data-pe-act')), ['retry', 'checkAi', 'close']);
    eq(/raw stack|TypeError|\bat \w+ \(/.test(notice.textContent), false);
    tid(sr, 'close').click();
    eq(tid(sr, 'panel'), null);
  }

  // Retry re-triggers enhance & AI Settings jumps to Dock
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', { ok: false, errorCode: 'no_profile' }); await tick();
  act(sr, 'checkAi').click();
  deq(shuttleCalls.at(-1), { tab: 'ai', fieldId: 'ai-profiles-section' });
  const prevEnhanceCount = calls.filter((c) => c.action === 'enhance').length;
  act(sr, 'retry').click(); await tick();
  eq(calls.filter((c) => c.action === 'enhance').length, prevEnhanceCount + 1);
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: 'recovered prompt' }); await tick();
  eq(dom.editor.value, 'recovered prompt');
  eq(tid(sr, 'panel'), null);

  rt.destroy();
});

test('7. Ch11 + Ch23 zero-leak invariants: 0 :has(, 0 innerHTML, 0 alert/confirm, 0 innerText, budgets & destroy cleanup', async () => {
  const dom = createSuiteDom({ initialText: '', shadow: true });
  dom.editor.remove();
  const ed = dom.makeEl('div'); delete ed.value;
  ed.setAttribute('data-lexical-editor', 'true'); ed.setAttribute('contenteditable', 'true'); ed.textContent = 'trap draft';
  let getterHits = 0;
  Object.defineProperty(ed, 'innerText', { configurable: true, get() { getterHits += 1; return 'TRAP'; } });
  dom.rootBox.appendChild(ed);

  const { rt } = createRuntime(dom, {}, (req) => {
    if (req.action === 'enhance') queueMicrotask(() => dom.win.__agPrismPromptEnhancerResolve(req.id, { ok: true, enhanced: 'clean output' }));
  });
  const host = hostOf(dom), sr = host.shadowRoot;
  eq(host.getAttribute('data-ag-prism-pe-owned'), '1');
  ok(sr); ok(q(sr, '#' + STYLE_ID)); eq(q(dom.doc, '#' + STYLE_ID), null);
  eq(qa(dom.doc, `[data-testid="${TID}btn"]`).length, 0);
  eq(qa(sr, `[data-testid="${TID}btn"]`).length, 1);
  eq((await rt.triggerEnhancement()).ok, true);
  eq(ed.textContent, 'clean output');
  eq(rt.restoreDraft().ok, true);
  eq(ed.textContent, 'trap draft');
  eq(getterHits, 0);

  rt.destroy();
  eq(hostOf(dom), null); eq(q(dom.doc, `[data-testid^="${TID}"]`), null);
  eq(q(dom.doc, '[data-ag-prism-pe-owned="1"]'), null);
  eq(q(dom.doc, '#' + STYLE_ID), null);
  eq(dom.doc.documentElement.hasAttribute('data-ag-prism-prompt-enhancer'), false);
  eq(dom.win.__agPrismPromptEnhancerChunk, undefined);
  eq(dom.win.listenerBalance, 0); eq(dom.win.domBusCount, 0);
  eq(dbg(rt).activeListeners, 0); eq(dbg(rt).entryCount, 0);

  for (const rel of [
    'vendor/prompt-enhancer/prompt-enhancer-i18n.js',
    'vendor/prompt-enhancer/prompt-enhancer-panel.js',
    'vendor/prompt-enhancer/prompt-enhancer-client.js',
    'vendor/prompt-suggester/suggester-client.js',
    'vendor/prompt-suggester/suggester-service.mjs',
  ]) {
    const buf = fs.readFileSync(path.join(ROOT, rel)), txt = buf.toString('utf8');
    eq(txt.includes('\r'), false, `${rel} LF`);
    eq(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} no BOM`);
    eq(HTML_WRITE_RE.test(txt), false, `${rel} 0 innerHTML`);
    eq(txt.includes(HAS_SELECTOR), false, `${rel} 0 :has(`);
    eq(DIALOG_RE.test(txt), false, `${rel} 0 alert/confirm`);
  }
  for (const rel of ['vendor/prompt-enhancer/prompt-enhancer-panel.js', 'vendor/prompt-enhancer/prompt-enhancer-client.js']) {
    const txt = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    eq(/\.innerText\b/.test(txt), false, `${rel} 0 .innerText`);
    ok(Buffer.byteLength(txt, 'utf8') <= 40960);
    ok(txt.split('\n').length <= 800);
  }
  const css = pePanel.EAR_CSS;
  eq(/[^\x00-\x7f]/.test(css), false); eq(css.includes(HAS_SELECTOR), false);
  let braceDepth = 0;
  for (const ch of css) { if (ch === '{') braceDepth++; else if (ch === '}') braceDepth--; ok(braceDepth >= 0); }
  eq(braceDepth, 0);
  const declaredVars = [...new Set(css.match(/--[a-z0-9-]+(?=\s*:)/g) || [])];
  ok(declaredVars.length >= 15);
  for (const v of declaredVars) ok(v.startsWith('--ag-prism-pe-'), `declared var ${v}`);
  const HOST_CSS_VARS = new Set(['--background', '--card', '--secondary', '--foreground', '--secondary-foreground', '--muted-foreground', '--border', '--card-border', '--error', '--warning']);
  const allVars = [...new Set(css.match(/--[a-z0-9-]+/g) || [])];
  for (const v of allVars) ok(v.startsWith('--ag-prism-') || v.startsWith('--ag-cs-') || HOST_CSS_VARS.has(v), `var ${v}`);
  ok(css.includes('.ag-pe-sw'), 'EAR_CSS .ag-pe-sw');
  const sgCss = fs.readFileSync(path.join(ROOT, 'vendor/prompt-suggester/suggester-client.js'), 'utf8').match(/const FOLLOWUP_CSS = \[([\s\S]*?)\]\.join/)?.[1] || '';
  for (const ban of ['#131824', 'inset 2px 0 0', 'inset 0 1px 0', 'agPeBreath']) {
    eq(css.includes(ban), false, `EAR_CSS ban ${ban}`);
    eq(sgCss.includes(ban), false, `FOLLOWUP_CSS ban ${ban}`);
  }
  const probe = pePanel.createSuite({ doc: dom.doc, win: dom.win, onAction: () => {} });
  probe.render({ ctxOn: false, labels: {} });
  const ctxSw = q(tid(probe.els.mount, 'ctx'), '.ag-pe-sw');
  ok(ctxSw && ctxSw.hidden === false, 'ctx toggle switch .ag-pe-sw visible when off');
  probe.unmount();

  const ch23 = builders.buildPromptEnhancerChannel({ promptEnhancer: 'on', language: 'en' }, { noCache: true });
  ok(Buffer.byteLength(ch23, 'utf8') < 65536, `Ch23 bytes ${Buffer.byteLength(ch23, 'utf8')}`);
  eq(HTML_WRITE_RE.test(ch23), false); eq(ch23.includes(HAS_SELECTOR), false);
  const ch11 = cdp.buildSuggesterExpression({ ...cdp.DEFAULT_CONFIG, language: 'en' }, { noDiskCache: true });
  ok(Buffer.byteLength(ch11, 'utf8') < 73728, `Ch11 bytes ${Buffer.byteLength(ch11, 'utf8')}`);
  eq(HTML_WRITE_RE.test(ch11), false); eq(ch11.includes(HAS_SELECTOR), false);
});

test('8. E2E Ch11 Gemini Web follow-up cards + Ch23 one-click enhance & undo loop', async () => {
  const focusCalls = [];
  const dom = createSuiteDom({ initialText: '', language: 'zh-CN', shadow: true });
  dom.win.__agPrismStrictInputFocus = { allowReturnFocus: (d, el, ms) => focusCalls.push({ d, el, ms }) };

  const vp = dom.makeEl('div'); vp.setAttribute('data-testid', 'autoscroll-viewport');
  const innerWrap = dom.makeEl('div'); innerWrap.className = 'mx-auto w-full flex flex-col';
  const turnsBox = dom.makeEl('div'); turnsBox.className = 'flex flex-col';
  innerWrap.appendChild(turnsBox); vp.appendChild(innerWrap);
  dom.conv.insertBefore(vp, dom.rootBox);

  const uMsg = dom.makeEl('div'); uMsg.setAttribute('data-testid', 'user-message-content');
  uMsg.appendChild(dom.doc.createTextNode('帮我重构 Ch23 提示词增强 UI'));
  turnsBox.appendChild(uMsg);

  dom.win.__agPrismSuggestCall = (raw) => {
    const req = JSON.parse(raw);
    setTimeout(() => {
      if (req.action === 'get-config') {
        dom.win.__agPrismSuggesterResolve(req.id, { ok: true, config: { enabled: true, ttlMinutes: 15 }, backend: { aiReady: true } });
      } else if (req.action === 'suggest') {
        dom.win.__agPrismSuggesterResolve(req.id, {
          ok: true,
          suggestions: ['补充右侧折耳窄屏降级单测', '检查 9 语种零汉字门禁'],
          suggestion: '补充右侧折耳窄屏降级单测',
        });
      }
    }, 5);
  };
  const ctx = vm.createContext(dom.win);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'vendor/prompt-suggester/suggester-client.js'), 'utf8'), ctx);
  const sgRt = ctx.__agPrismSuggesterFactory({ window: dom.win, document: dom.doc });
  await tick(20);

  const { rt: peRt, calls: peCalls } = createRuntime(dom, { lang: 'zh-CN' });
  const sr = hostOf(dom).shadowRoot;

  // Agent running -> assistant reply -> agent idle -> follow-up cards appear
  const stopBtn = dom.makeEl('button'); stopBtn.setAttribute('data-testid', 'input-cancel-button');
  dom.footer.appendChild(stopBtn);
  sgRt.checkAgentStateTransition();

  const aMsg = dom.makeEl('div'); aMsg.setAttribute('data-testid', 'planner-response-text');
  aMsg.appendChild(dom.doc.createTextNode('已完成 Ch23 极简折耳初版，请检查折耳尺寸和边界回退逻辑。'));
  turnsBox.appendChild(aMsg);
  stopBtn.remove();
  sgRt.checkAgentStateTransition();
  await tick(820);

  const cardsWrap = q(dom.doc, '[data-testid="prism-followup-cards"]');
  ok(cardsWrap); eq(cardsWrap.parentNode, innerWrap);
  const cards = qa(cardsWrap, '[data-testid="prism-followup-card"]');
  eq(cards.length, 2);
  eq(q(dom.doc, '[data-testid="prism-ghost-overlay"]'), null);

  // Click follow-up card -> populates composer + allowReturnFocus + hides cards
  cards[0].click(); await tick(10);
  eq(dom.editor.value, '补充右侧折耳窄屏降级单测');
  eq(q(dom.doc, '[data-testid="prism-followup-cards"]'), null);
  ok(focusCalls.length >= 1);

  // Click Ch23 ear -> enhances follow-up text -> 1-click undo restores follow-up text
  tid(sr, 'btn').click(); await tick();
  replyLast(dom, peCalls, 'enhance', { ok: true, enhanced: '请为右侧折耳的窄屏自动顶置降级补充边界单元测试。' });
  await tick();
  eq(dom.editor.value, '请为右侧折耳的窄屏自动顶置降级补充边界单元测试。');
  eq(tid(sr, 'restore').hidden, false);
  tid(sr, 'restore').click();
  eq(dom.editor.value, '补充右侧折耳窄屏降级单测');

  sgRt.destroy(); peRt.destroy();
  eq(q(dom.doc, '[data-testid="prism-followup-cards"]'), null);
  eq(q(dom.doc, '#ag-prism-suggester-css'), null);
  eq(hostOf(dom), null);
  eq(sgRt.getDebugState().listenerCount, 0);
  eq(sgRt.getDebugState().observerActive, false);
  eq(dbg(peRt).activeListeners, 0);
  eq(dom.win.domBusCount, 0);
});

test('9. Sidebar split-wall anti-clipping: safeRight/safeLeft across split ancestors, undo placement & live menu clamp', async () => {
  eq(pePanel.EAR_CSS.includes('[data-pe-dock="right"][data-pe-undo-pos="above"]'), true);
  eq(pePanel.EAR_CSS.includes('bottom:calc(100% + 6px)'), true);
  eq(pePanel.EAR_CSS.includes('[data-pe-dock="top"] .ag-pe-ear-wrap'), true);

  const ROList = [];
  const dom = createSuiteDom({ initialText: 'split pane prompt', shadow: true, innerWidth: 1920, innerHeight: 1080 });
  dom.win.ResizeObserver = class {
    constructor(cb) { this.cb = cb; this.els = new Set(); ROList.push(this); }
    observe(el) { this.els.add(el); } unobserve(el) { this.els.delete(el); } disconnect() { this.els.clear(); this.disconnected = true; }
  };

  // Wrap conv inside a clipping split-view-view sidebar pane (16px clearance on right while innerWidth=1920)
  const splitPane = dom.makeEl('div');
  splitPane.className = 'split-view-view';
  splitPane.style.overflowX = 'hidden';
  splitPane._rect = { left: 0, right: 404, width: 404, height: 900, top: 0 };
  dom.conv.remove();
  splitPane.appendChild(dom.conv);
  dom.body.appendChild(splitPane);
  dom.conv._rect = { left: 0, right: 404, width: 404, height: 900, top: 0 };
  dom.rootBox._rect = { left: 20, right: 388, width: 368, height: 80, top: 700 };

  const dismissBtn = dom.makeEl('button');
  dismissBtn.setAttribute('data-testid', 'holiday-frost-dismiss-button');
  dismissBtn._rect = { left: 28, right: 120, width: 92, height: 24, top: 668 };
  dom.rootBox.appendChild(dismissBtn);

  const { rt, calls } = createRuntime(dom);
  const host = hostOf(dom), sr = host.shadowRoot;
  const earBtn = tid(sr, 'btn'), earWrap = tid(sr, 'ear'), menu = tid(sr, 'menu'), undoBtn = tid(sr, 'restore');
  eq(tid(sr, 'more'), null);

  // ResizeObserver must track split-pane and conversation-view ancestors
  eq(ROList[0].els.has(splitPane), true);
  eq(ROList[0].els.has(dom.conv), true);

  // Scenario A (rightGap = 16 < 44): top dock aligned with frost dismiss button, inline undo, menu clamped to [safeLeft+8, safeRight-8]
  eq(host.getAttribute('data-pe-dock'), 'top');
  eq(dbg(rt).peDock, 'top');
  eq(host.getAttribute('data-pe-undo-pos'), 'inline');
  eq(earWrap.style.top, '-32px');
  eq(earWrap.style.left, '108px');

  // Enhance to surface undo pill in inline top dock
  earBtn.click(); await tick();
  replyLast(dom, calls, 'enhance', { ok: true, enhanced: 'Enhanced in sidebar split' });
  await tick();
  eq(undoBtn.hidden, false);
  eq(host.getAttribute('data-pe-undo-pos'), 'inline');

  // Open menu via right-click contextmenu (toggleMenu triggers live positionTo clamping)
  earBtn.dispatchEvent({ type: 'contextmenu' });
  eq(menu.hidden, false);
  eq(menu.style.bottom, 'calc(100% + 16px)');
  eq(menu.style.right, 'auto');
  eq(menu.style.top, 'auto');
  const menuLeftA = Number.parseInt(menu.style.left, 10);
  ok(menuLeftA >= -12, `menuLeftA ${menuLeftA} >= -12`);
  ok(menuLeftA + 168 <= 376, `menuLeftA ${menuLeftA} + 168 <= 376`);

  // Edge check in Scenario A: frost dismiss button far right still clamps tabLeft & menu inside [safeLeft+8, safeRight-8]
  dismissBtn._rect = { left: 260, right: 340, width: 80, height: 24, top: 668 };
  ROList[0].cb(); await tick();
  const clampedTabLeft = Number.parseInt(earWrap.style.left, 10);
  ok(20 + clampedTabLeft + 64 <= 404 - 8, `tabLeft ${clampedTabLeft} must fit inside safeRight - 8`);
  const clampedMenuLeftA = Number.parseInt(menu.style.left, 10);
  ok(clampedMenuLeftA >= -12 && clampedMenuLeftA + 168 <= 376, `clamped menuLeftA ${clampedMenuLeftA} stays inside safe bounds`);

  // Scenario B (rightGap = 60, i.e. 44 <= 60 < 118): right dock, undo above ear, menu flips left-upward above composer
  splitPane._rect = { left: 0, right: 448, width: 448, height: 900, top: 0 };
  dom.conv._rect = { left: 0, right: 448, width: 448, height: 900, top: 0 };
  ROList[0].cb(); await tick();
  eq(host.getAttribute('data-pe-dock'), 'right');
  eq(host.getAttribute('data-pe-undo-pos'), 'above');
  eq(earWrap.style.left, '');
  eq(earWrap.style.top, '');
  eq(menu.style.bottom, 'calc(100% + 8px)');
  eq(menu.style.right, 'auto');
  eq(menu.style.top, 'auto');
  const maxMenuLeftB = 448 - 8 - 20 - 168;
  const menuLeftB = Number.parseInt(menu.style.left, 10);
  ok(menuLeftB >= -12 && menuLeftB <= maxMenuLeftB, `menuLeftB ${menuLeftB} <= ${maxMenuLeftB}`);
  eq(menu.style.left, '200px');

  // Closing & reopening via contextmenu (openMenu) in Scenario B immediately applies left-upward flip
  dom.doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  eq(menu.hidden, true);
  earBtn.dispatchEvent({ type: 'contextmenu' });
  eq(menu.hidden, false);
  eq(menu.style.bottom, 'calc(100% + 8px)');
  eq(menu.style.left, '200px');

  // Scenario C (rightGap = 240 >= 118, right + 6 + 168 <= safeRight - 8): right dock, undo on side, menu expands right
  splitPane._rect = { left: 0, right: 628, width: 628, height: 900, top: 0 };
  dom.conv._rect = { left: 0, right: 628, width: 628, height: 900, top: 0 };
  ROList[0].cb(); await tick();
  eq(host.getAttribute('data-pe-dock'), 'right');
  eq(host.getAttribute('data-pe-undo-pos'), 'side');
  eq(menu.style.left, '');
  eq(menu.style.right, '');
  eq(menu.style.bottom, '');
  eq(menu.style.top, '');

  // Right-hand split pane bounds safeLeft > 0: clamp menu strictly inside [safeLeft+8, safeRight-8]
  splitPane._rect = { left: 1000, right: 1404, width: 404, height: 900, top: 0 };
  dom.conv._rect = { left: 1000, right: 1404, width: 404, height: 900, top: 0 };
  dom.rootBox._rect = { left: 1020, right: 1388, width: 368, height: 80, top: 700 };
  dismissBtn._rect = { left: 1004, right: 1008, width: 4, height: 24, top: 668 };
  ROList[0].cb(); await tick();
  eq(host.getAttribute('data-pe-dock'), 'top');
  const menuLeftRightPane = Number.parseInt(menu.style.left, 10);
  ok(menuLeftRightPane >= -12, `right-pane menuLeft ${menuLeftRightPane} >= -12 (safeLeft=1000)`);
  ok(menuLeftRightPane + 168 <= 376, `right-pane menuLeft ${menuLeftRightPane} + 168 <= 376`);

  rt.destroy();
  eq(ROList[0].disconnected, true);
  eq(dom.win.listenerBalance, 0);
});

test('10. Default 3-turn context, empty fallback, and Ch11-aligned clean subtree extraction', async () => {
  // 1) Empty conversation sends includeRecentContext: true, recentContextCount: 3, recentContext: [] gracefully
  const emptyDom = createSuiteDom({ initialText: 'fix this', shadow: true });
  const { rt: rtEmpty, calls: emptyCalls } = createRuntime(emptyDom);
  const emptyEar = tid(hostOf(emptyDom).shadowRoot, 'btn');
  eq(dbg(rtEmpty).includeRecentContext, true);
  emptyEar.click(); await tick();
  const emptyEnh = reqLast(emptyCalls, 'enhance');
  eq(emptyEnh.payload.includeRecentContext, true);
  eq(emptyEnh.payload.recentContextCount, 3);
  deq(emptyEnh.payload.recentContext, []);
  replyLast(emptyDom, emptyCalls, 'enhance', { ok: true, enhanced: 'Fix the target bug.' });
  await tick();
  eq(emptyDom.editor.value, 'Fix the target bug.');
  rtEmpty.destroy();

  // 2) Clean subtree extraction: deduplicates nested user-message-bubble/content, skips noisy subtrees, preserves newlines
  const dom = createSuiteDom({ initialText: 'fix that error', shadow: true });
  const uBubble = dom.makeEl('div'); uBubble.setAttribute('data-testid', 'user-message-bubble');
  const uContent = dom.makeEl('div'); uContent.setAttribute('data-testid', 'user-message-content');
  const uP1 = dom.makeEl('p'); uP1.appendChild(dom.doc.createTextNode('Inspect auth.mjs'));
  const uP2 = dom.makeEl('p');
  uP2.appendChild(dom.doc.createTextNode('first line'));
  uP2.appendChild(dom.makeEl('br'));
  uP2.appendChild(dom.doc.createTextNode('second line'));
  uContent.appendChild(uP1); uContent.appendChild(uP2);
  const uActs = dom.makeEl('div'); uActs.setAttribute('data-testid', 'user-message-actions');
  const uBtn = dom.makeEl('button'); uBtn.textContent = 'Copy';
  uActs.appendChild(uBtn);
  uBubble.appendChild(uContent); uBubble.appendChild(uActs);
  dom.conv.insertBefore(uBubble, dom.rootBox);

  const aMsg = dom.makeEl('div'); aMsg.setAttribute('data-testid', 'planner-response-text');
  for (const [tag, attrKey, attrVal, cls, txt] of [
    ['div', 'data-testid', 'worked-for-collapsible', '', 'Worked for 5s'],
    ['div', 'data-testid', 'tool-group-collapsible', '', 'Running read_file'],
    ['div', 'data-testid', 'changed-files-card', '', 'auth.mjs +1 -1'],
    ['div', 'data-testid', 'step-plan', '', 'Step 1 plan'],
    ['div', '', '', 'ag-prism-thought-overlay', 'Thought translation'],
    ['div', '', '', 'ag-prism-thought-raw-toggle', 'Raw thought'],
    ['button', '', '', '', 'Diff'],
  ]) {
    const n = dom.makeEl(tag);
    if (attrKey) n.setAttribute(attrKey, attrVal);
    if (cls) n.className = cls;
    n.textContent = txt;
    aMsg.appendChild(n);
  }
  const aPara = docTextBlock(dom, 'p', 'Found TypeError in verifyToken.');
  const aPre = docTextBlock(dom, 'pre', 'if (!sig) {\n  throw new Error("bad sig");\n}');
  aMsg.appendChild(aPara); aMsg.appendChild(aPre);
  dom.conv.insertBefore(aMsg, dom.rootBox);

  const sgWrap = dom.makeEl('div'); sgWrap.setAttribute('data-testid', 'prism-followup-cards');
  sgWrap.setAttribute('data-ag-prism-suggester-owned', '1');
  const sgInner = dom.makeEl('div'); sgInner.setAttribute('data-testid', 'agent-response');
  sgInner.textContent = 'Follow-up card text';
  sgWrap.appendChild(sgInner);
  dom.conv.insertBefore(sgWrap, dom.rootBox);

  const { rt, calls } = createRuntime(dom);
  tid(hostOf(dom).shadowRoot, 'btn').click(); await tick();
  const enh = reqLast(calls, 'enhance');
  eq(enh.payload.includeRecentContext, true);
  eq(enh.payload.recentContextCount, 3);
  eq(enh.payload.recentContext.length, 2);
  eq(enh.payload.recentContext[0].role, 'user');
  eq(enh.payload.recentContext[0].text, 'Inspect auth.mjs\nfirst line\nsecond line');
  eq(enh.payload.recentContext[1].role, 'assistant');
  eq(enh.payload.recentContext[1].text, 'Found TypeError in verifyToken.\nif (!sig) {\n  throw new Error("bad sig");\n}');
  for (const noise of ['Copy', 'Worked for 5s', 'Running read_file', 'auth.mjs +1 -1', 'Step 1 plan', 'Thought translation', 'Raw thought', 'Diff', 'Follow-up card text']) {
    eq(enh.payload.recentContext.some((t) => t.text.includes(noise)), false, `Noise leaked: ${noise}`);
  }
  rt.destroy();
  eq(dom.win.listenerBalance, 0);
});

function docTextBlock(dom, tag, txt) {
  const el = dom.makeEl(tag);
  el.textContent = txt;
  return el;
}
