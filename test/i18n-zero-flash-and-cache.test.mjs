// 领域单测：Ch4/Ch5 零闪屏预绘制直译、短文本持久化缓存、dom-bus O(1) 流式短路、2.37 边界修复与词典安全压缩
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));
const hostI18nMod = require(path.join(ROOT, 'vendor', 'host-i18n', 'host-i18n-runtime.js'));
const cdp = require(path.join(ROOT, 'cdp.js'));

function createDomEnv(initialTime = 1000) {
  let now = initialTime;
  let seq = 1;
  const timers = new Map();
  const mos = [];
  const ios = [];
  const docListeners = new Map();
  const winListeners = new Map();

  const notify = (rec) => {
    for (const m of mos) {
      if (!m.connected) continue;
      if (rec.type === 'characterData' && !m.opts?.characterData) continue;
      if (rec.type === 'attributes') {
        if (!m.opts?.attributes) continue;
        if (Array.isArray(m.opts.attributeFilter) && !m.opts.attributeFilter.includes(rec.attributeName)) continue;
      }
      if (rec.type === 'childList' && m.opts?.childList === false) continue;
      m.pending.push(rec);
    }
  };

  function makeText(val) {
    return {
      nodeType: 3,
      _v: String(val ?? ''),
      parentElement: null,
      parentNode: null,
      isConnected: true,
      get nodeValue() { return this._v; },
      set nodeValue(v) {
        const s = String(v ?? '');
        if (s === this._v) return;
        this._v = s;
        notify({ type: 'characterData', target: this });
      },
      get textContent() { return this._v; },
      set textContent(v) { this.nodeValue = v; },
      get previousSibling() {
        const list = this.parentNode?.childNodes;
        const i = list ? list.indexOf(this) : -1;
        return i > 0 ? list[i - 1] : null;
      },
      get nextSibling() {
        const list = this.parentNode?.childNodes;
        const i = list ? list.indexOf(this) : -1;
        return i >= 0 ? list[i + 1] || null : null;
      },
    };
  }

  function makeEl(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const childNodes = [];
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: opts.id || attrs.get('id') || '',
      isContentEditable: Boolean(opts.isContentEditable || attrs.get('contenteditable') === 'true'),
      parentElement: null,
      parentNode: null,
      isConnected: true,
      childNodes,
      dataset: {},
      style: {
        overflowY: opts.overflowY || '',
        setProperty(k, v) { this[k] = String(v); },
        removeProperty(k) { delete this[k]; },
        getPropertyValue(k) { return this[k] || ''; },
      },
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      get children() { return childNodes.filter((c) => c.nodeType === 1); },
      get childElementCount() { return this.children.length; },
      get firstChild() { return childNodes[0] || null; },
      get firstElementChild() { return this.children[0] || null; },
      get lastElementChild() { const c = this.children; return c[c.length - 1] || null; },
      get nextSibling() {
        const list = this.parentNode?.childNodes;
        const i = list ? list.indexOf(this) : -1;
        return i >= 0 ? list[i + 1] || null : null;
      },
      get nextElementSibling() {
        const list = this.parentNode?.children;
        const i = list ? list.indexOf(this) : -1;
        return i >= 0 ? list[i + 1] || null : null;
      },
      get previousSibling() {
        const list = this.parentNode?.childNodes;
        const i = list ? list.indexOf(this) : -1;
        return i > 0 ? list[i - 1] : null;
      },
      get previousElementSibling() {
        const list = this.parentNode?.children;
        const i = list ? list.indexOf(this) : -1;
        return i > 0 ? list[i - 1] : null;
      },
      get textContent() { return childNodes.map((c) => (c.nodeType === 3 ? c.nodeValue : c.textContent)).join(''); },
      set textContent(v) {
        childNodes.length = 0;
        const t = makeText(v);
        t.parentElement = t.parentNode = this;
        childNodes.push(t);
        notify({ type: 'childList', target: this, addedNodes: [t], removedNodes: [] });
      },
      append(...nodes) {
        const added = [];
        for (const n of nodes) {
          const item = typeof n === 'string' ? makeText(n) : n;
          item.parentElement = item.parentNode = this;
          childNodes.push(item);
          added.push(item);
        }
        notify({ type: 'childList', target: this, addedNodes: added, removedNodes: [] });
        return this;
      },
      appendChild(n) { this.append(n); return n; },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') this.id = String(v);
        if (k === 'contenteditable') this.isContentEditable = String(v) === 'true';
        notify({ type: 'attributes', target: this, attributeName: k });
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      contains(o) { let c = o; while (c) { if (c === this) return true; c = c.parentNode; } return false; },
      matches(sel) {
        return sel.split(',').some((part) => {
          const s = part.trim();
          const m = /^\[([^\]=]+)(?:="([^"]*)")?\]$/.exec(s);
          if (m) return m[2] === undefined ? el.hasAttribute(m[1]) : el.getAttribute(m[1]) === m[2];
          if (/^[a-zA-Z]+$/.test(s)) return el.tagName === s.toUpperCase();
          return false;
        });
      },
      closest(sel) { let c = this; while (c) { if (c.matches?.(sel)) return c; c = c.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children) { if (c.matches(sel)) out.push(c); walk(c); } };
        walk(this);
        return out;
      },
      checkVisibility: () => true,
      getBoundingClientRect: () => opts.rect || { left: 0, top: 100, right: 400, bottom: 140, width: 400, height: 40 },
    };
    if (opts.text !== undefined) {
      const t = makeText(opts.text);
      t.parentElement = t.parentNode = el;
      childNodes.push(t);
    }
    return el;
  }

  class MockMO {
    constructor(cb) { this.cb = cb; this.connected = false; this.opts = null; this.pending = []; mos.push(this); }
    observe(t, o) { this.target = t; this.opts = o; this.connected = true; }
    disconnect() { this.connected = false; }
    takeRecords() { return this.pending.splice(0, this.pending.length); }
  }
  class MockIO {
    constructor(cb, opts) { this.cb = cb; this.opts = opts || {}; this.observed = new Set(); this.connected = true; ios.push(this); }
    observe(el) { this.observed.add(el); }
    unobserve(el) { this.observed.delete(el); }
    disconnect() { this.connected = false; this.observed.clear(); }
    emit(entries) { this.cb(entries); }
  }

  const html = makeEl('html');
  const body = makeEl('body');
  html.append(makeEl('head'), body);
  mos.forEach((m) => (m.pending.length = 0));

  const doc = {
    readyState: 'complete',
    hidden: false,
    documentElement: html,
    body,
    createElement: (t) => makeEl(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener(ev, fn, o) {
      const k = `${ev}:${Boolean(o && (o === true || o.capture))}`;
      if (!docListeners.has(k)) docListeners.set(k, new Set());
      docListeners.get(k).add(fn);
    },
    removeEventListener(ev, fn, o) {
      docListeners.get(`${ev}:${Boolean(o && (o === true || o.capture))}`)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const cap of [true, false]) {
        for (const fn of [...(docListeners.get(`${ev.type}:${cap}`) || [])]) fn(ev);
      }
    },
  };

  const win = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/workbench.html' },
    innerHeight: 900,
    innerWidth: 1440,
    MutationObserver: MockMO,
    IntersectionObserver: MockIO,
    addEventListener(ev, fn, o) {
      const k = `${ev}:${Boolean(o && (o === true || o.capture))}`;
      if (!winListeners.has(k)) winListeners.set(k, new Set());
      winListeners.get(k).add(fn);
    },
    removeEventListener(ev, fn, o) {
      winListeners.get(`${ev}:${Boolean(o && (o === true || o.capture))}`)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const cap of [true, false]) {
        for (const fn of [...(winListeners.get(`${ev.type}:${cap}`) || [])]) fn(ev);
      }
    },
  };

  const setTimeoutFn = (fn, ms = 0) => { const id = seq++; timers.set(id, { fn, runAt: now + ms, isRaf: false }); return id; };
  const clearTimeoutFn = (id) => { timers.delete(id); };
  const rafFn = (fn) => { const id = seq++; timers.set(id, { fn, runAt: now + 16, isRaf: true }); return id; };
  const cancelRafFn = (id) => { timers.delete(id); };
  const flushObservers = () => {
    for (let pass = 0; pass < 4; pass++) {
      let ran = false;
      for (const m of mos) {
        if (m.connected && m.pending.length) {
          ran = true;
          m.cb(m.pending.splice(0, m.pending.length));
        }
      }
      if (!ran) break;
    }
  };
  const advance = (ms) => {
    const end = now + ms;
    while (true) {
      flushObservers();
      let next = null;
      for (const [id, t] of timers.entries()) if (t.runAt <= end && (!next || t.runAt < next.t.runAt)) next = { id, t };
      if (!next) break;
      now = Math.max(now, next.t.runAt);
      timers.delete(next.id);
      next.t.fn();
    }
    now = end;
    flushObservers();
  };

  return { win, doc, html, body, makeEl, makeText, mos, ios, timers, nowFn: () => now, setTimeoutFn, clearTimeoutFn, rafFn, cancelRafFn, flushObservers, advance };
}

test('Goal 1: Ch5 ag_prism_short_tr_cache_v1 持久化(<=300条/<=16KB)、命中绕过 deferIo/140ms 同步回填、ComfyUI 与 Spawned', async () => {
  const verbsSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', 'tool-step-verbs.js'), 'utf8');
  const clientSrc = ['thought-markdown-pills.js', 'thought-stream-dom.js', 'thought-client.js'].map((f) => fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', f), 'utf8')).join(';\n');

  // 1) LocalStorage pre-seed + bounded <= 300 entries & <= 16KB UTF-8 + ComfyUI + Spawned
  const store = new Map();
  const env = createDomEnv(1000);
  let rpcCalls = 0;

  const sidebar = env.makeEl('div', { attrs: { 'data-testid': 'conversation-list-sidebar' } });
  const row1 = env.makeEl('div', { attrs: { 'data-testid': 'conversation-row-sidebar' } });
  const row1Span = env.makeEl('span', { text: 'Colab ComfyUI' });
  row1.append(row1Span);
  const row2 = env.makeEl('div', { attrs: { 'data-testid': 'conversation-row-sidebar' } });
  const row2Span = env.makeEl('span', { text: 'Colab TTS+RVC' });
  row2.append(row2Span);
  sidebar.append(row1, row2);

  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view', 'data-cascade-id': 'c1' } });
  const toolTrig = env.makeEl('button', { attrs: { 'data-testid': 'tool-group-collapsible', 'aria-expanded': 'true' } });
  const verbSpan = env.makeEl('span', { text: 'Spawned' });
  const sumSpan = env.makeEl('span', { text: 'Searched runtime hooks in workspace' });
  toolTrig.append(verbSpan, sumSpan);
  conv.append(toolTrig);
  env.body.append(sidebar, conv);

  const makeSb = () => {
    const sb = {
      window: null,
      globalThis: null,
      document: env.doc,
      innerHeight: 900,
      innerWidth: 1440,
      MutationObserver: env.win.MutationObserver,
      IntersectionObserver: env.win.IntersectionObserver,
      setTimeout,
      clearTimeout,
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => { store.set(k, String(v)); },
        removeItem: (k) => { store.delete(k); },
      },
      __agPrismThoughtBridge: {
        call: async () => ({ ok: true }),
        translateStream: async (req) => {
          rpcCalls++;
          const parsed = JSON.parse(req.text);
          const map = {
            'Colab ComfyUI': 'Colab ComfyUI 工作流',
            'Colab TTS+RVC': 'Colab TTS+RVC 语音合成',
            'Searched runtime hooks in workspace': '已搜索工作区运行时钩子',
          };
          return { ok: true, items: parsed.items.map((x) => map[x] || `译:${x}`) };
        },
      },
      Set, WeakSet, Map, WeakMap, Array, Object, Number, Math, String, Boolean, JSON, Promise, RegExp, Date,
    };
    sb.window = sb;
    sb.globalThis = sb;
    return sb;
  };

  // Cold pass: translates ComfyUI / TTS+RVC / Spawned / tool summary & persists ag_prism_short_tr_cache_v1
  const sb1 = makeSb();
  vm.runInNewContext(`${verbsSrc};\n${clientSrc}`, sb1);
  sb1.__agPrismThought.sync({ thoughtTranslate: 'ai', language: 'zh-CN', translateTitles: true, translateToolSummaries: true });
  sb1.__agPrismThought.scanImmediate();
  // Cold uncached items defer to IO under hasVisIo() -> emit IO intersection for cold pass
  for (const io of env.ios) {
    if (io.connected && io.observed.size) {
      io.emit([...io.observed].map((target) => ({ target, isIntersecting: true })));
    }
  }
  await new Promise((r) => setTimeout(r, 50));

  assert.equal(verbSpan.textContent, '已派生', 'Static Spawned verb must translate synchronously');
  assert.equal(row1Span.textContent, 'Colab ComfyUI 工作流', 'CamelCase proper noun title Colab ComfyUI must translate');
  assert.equal(row2Span.textContent, 'Colab TTS+RVC 语音合成', 'Colab TTS+RVC must translate');
  assert.equal(sumSpan.textContent, '已搜索工作区运行时钩子');

  sb1.__agPrismThought.destroy();
  const savedRaw = store.get('ag_prism_short_tr_cache_v1');
  assert.ok(savedRaw, 'destroy() must flush ag_prism_short_tr_cache_v1');
  assert.ok(Buffer.byteLength(savedRaw, 'utf8') <= 16384, 'ag_prism_short_tr_cache_v1 must be <= 16 KB');
  const savedJson = JSON.parse(savedRaw);
  assert.equal(savedJson.t['ai:zh-CN:Colab ComfyUI'], 'Colab ComfyUI 工作流');
  assert.equal(savedJson.s['ai:zh-CN:Searched runtime hooks in workspace'], '已搜索工作区运行时钩子');

  // Warm restart pass: with active IntersectionObserver (deferIo would return 0!) & 0 RPCs, cached items backfill synchronously!
  row1Span.textContent = 'Colab ComfyUI';
  sumSpan.textContent = 'Searched runtime hooks in workspace';
  verbSpan.textContent = 'Spawned';
  rpcCalls = 0;

  const sb2 = makeSb();
  vm.runInNewContext(`${verbsSrc};\n${clientSrc}`, sb2);
  sb2.__agPrismThought.sync({ thoughtTranslate: 'ai', language: 'zh-CN', translateTitles: true, translateToolSummaries: true });
  sb2.__agPrismThought.scanImmediate();

  // Synchronous same-frame backfill WITHOUT waiting for setTimeout(140) or IO callback or RPC!
  assert.equal(row1Span.textContent, 'Colab ComfyUI 工作流', 'Warm cached title must bypass deferIo & 140ms debounce synchronously');
  assert.equal(sumSpan.textContent, '已搜索工作区运行时钩子', 'Warm cached tool summary must bypass deferIo synchronously');
  assert.equal(verbSpan.textContent, '已派生');
  assert.equal(rpcCalls, 0, 'Cached title & tool summary must trigger 0 RPCs');

  // Route-switch dynamic mount on titleObserver: cached title backfills in 0ms on MO tick (0 wait for 140ms)
  const row3 = env.makeEl('div', { attrs: { 'data-testid': 'conversation-row-sidebar' } });
  const row3Span = env.makeEl('span', { text: 'Colab TTS+RVC' });
  row3.append(row3Span);
  sidebar.append(row3);
  env.flushObservers();
  assert.equal(row3Span.textContent, 'Colab TTS+RVC 语音合成', 'titleObserver must backfill cached title immediately without waiting 140ms');

  // Bound stress test: 400 long entries must cap at <= 300 entries and <= 16384 UTF-8 bytes
  for (let i = 0; i < 400; i++) {
    sb2.__agPrismThought.__toolSummaryRecords; // touch
    sb2.__agPrismThought.__memCache;
  }
  const cacheObj = { t: {}, s: {} };
  for (let i = 0; i < 380; i++) cacheObj.t[`ai:zh-CN:Long title entry number ${i} with extra words`] = `长标题条目 ${i} 测试溢出裁剪`;
  store.set('ag_prism_short_tr_cache_v1', JSON.stringify(cacheObj));
  const sb3 = makeSb();
  vm.runInNewContext(`${verbsSrc};\n${clientSrc}`, sb3);
  sb3.__agPrismThought.sync({ thoughtTranslate: 'ai', language: 'zh-CN', translateTitles: true, translateToolSummaries: true });
  // Add one more translated item to trigger persist & cap check
  const row4 = env.makeEl('div', { attrs: { 'data-testid': 'conversation-row-sidebar' } });
  row4.append(env.makeEl('span', { text: 'Fix sidebar scroll bug' }));
  sidebar.append(row4);
  sb3.__agPrismThought.scanImmediate();
  for (const io of env.ios) {
    if (io.connected && io.observed.size) {
      io.emit([...io.observed].map((target) => ({ target, isIntersecting: true })));
    }
  }
  await new Promise((r) => setTimeout(r, 40));
  sb3.__agPrismThought.destroy();
  const cappedRaw = store.get('ag_prism_short_tr_cache_v1');
  assert.ok(Buffer.byteLength(cappedRaw, 'utf8') <= 16384, `Short cache exceeded 16KB: ${Buffer.byteLength(cappedRaw, 'utf8')} B`);
  const cappedParsed = JSON.parse(cappedRaw);
  const totalSaved = Object.keys(cappedParsed.t).length + Object.keys(cappedParsed.s).length;
  assert.ok(totalSaved <= 300, `Short cache exceeded 300 entries: ${totalSaved}`);

  // Clear local cache clears ag_prism_short_tr_cache_v1
  sb3.__agPrismThought.clearLocalCache();
  assert.equal(store.get('ag_prism_short_tr_cache_v1'), undefined);
});

test('Goals 2, 3, 4, 5: fastExactPass 零闪屏 + characterData/attrs O(1) 短路 + agent-input-box/Terminal 解封 + 失焦保队列 + 侧栏局部滚动 IO 隔离', () => {
  const dict = {
    exact: {
      Settings: '设置',
      Turbo: '极速',
      Terminal: '终端',
      'Ask anything, @ to mention, / for actions': '输入任何问题，输入 @ 提及，输入 / 执行操作',
      'Worked for 12m': '已运行 12 分钟',
      'Worked for 13m': '已运行 13 分钟',
      '2/4 steps': '2 / 4 步',
      '3/4 steps': '3 / 4 步',
      'More actions': '更多操作',
      Save: '保存',
    },
    patterns: [],
  };

  // Part A: dom-bus scoped scroll-root IO + O(1) characterData short-circuit
  const env = createDomEnv(2000);
  const bus = domBusMod.createInstance(env.doc, env.win);
  env.win.__agDomBus = bus;
  env.win.__agPrismDomBus = bus;

  // Sidebar with overflow-y: auto must NOT pollute global ioSkEls
  const sidebarList = env.makeEl('div', { attrs: { 'data-testid': 'conversation-list-sidebar' }, overflowY: 'auto' });
  const sbRow = env.makeEl('div', { attrs: { 'data-testid': 'conversation-row-sidebar' }, text: 'Alpha' });
  sidebarList.append(sbRow);
  const vpBox = env.makeEl('div', { text: 'Outside' });
  env.body.append(sidebarList, vpBox);

  const uSb = bus.observeVisibility(sbRow, () => {}, { rootMargin: '800px 0px' });
  const uVp = bus.observeVisibility(vpBox, () => {}, { rootMargin: '250px 0px' });
  const sbIo = env.ios.find((x) => x.opts?.root === sidebarList);
  const vpIo = env.ios.find((x) => !x.opts?.root);
  assert.ok(sbIo, 'Sidebar overflow-y:auto row must get dedicated IntersectionObserver with local scroll root');
  assert.ok(vpIo, 'Viewport-level node must use root:null IO');
  sbIo.emit([{ target: sbRow, isIntersecting: false }]);
  assert.equal(bus.isSkipped(sbRow), false, 'Local scroll container row offscreen must NEVER enter global ioSkEls');
  vpIo.emit([{ target: vpBox, isIntersecting: false }]);
  assert.equal(bus.isSkipped(vpBox), true, 'Viewport-root IO still marks global ioSkEls');
  uSb(); uVp();

  // Part B: Mount host-i18n with dom-bus
  // Setup 2.37 composer (agent-input-box with permissions-selector-trigger + input placeholder + contenteditable draft) & overview-panel-row-terminal
  const composer = env.makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const draft = env.makeEl('div', { attrs: { contenteditable: 'true' }, text: 'Settings' });
  const inputPh = env.makeEl('input', { attrs: { placeholder: 'Ask anything, @ to mention, / for actions', value: 'Settings' } });
  const permBtn = env.makeEl('button', { attrs: { 'data-testid': 'permissions-selector-trigger' }, text: 'Turbo' });
  composer.append(draft, inputPh, permBtn);

  const ovTerm = env.makeEl('button', { attrs: { 'data-testid': 'overview-panel-row-terminal' }, text: 'Terminal' });
  const termOut = env.makeEl('div', { attrs: { 'data-testid': 'terminal-output' }, text: 'Terminal' });
  const agentResp = env.makeEl('div', { attrs: { 'data-testid': 'agent-response' } });
  const workedChip = env.makeEl('div', { attrs: { 'data-testid': 'worked-for-collapsible' } });
  const workedTxt = env.makeText('Worked for 12m');
  workedChip.append(workedTxt);
  const stepChip = env.makeEl('div', { attrs: { 'data-testid': 'step-plan-chip' } });
  const stepTxt = env.makeText('2/4 steps');
  stepChip.append(stepTxt);
  const proseBlock = env.makeEl('div', { attrs: { 'data-testid': 'planner-response-text' } });
  const proseTxt = env.makeText('Settings');
  proseBlock.append(proseTxt);
  agentResp.append(workedChip, stepChip, proseBlock);
  env.body.append(composer, ovTerm, termOut, agentResp);

  const inst = hostI18nMod.mountHostI18n({
    root: env.win, doc: env.doc, dict, mode: 'on',
    nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
  });

  // Goal 4 verification
  assert.equal(permBtn.textContent, '极速', 'permissions-selector-trigger Turbo must translate inside agent-input-box');
  assert.equal(inputPh.getAttribute('placeholder'), '输入任何问题，输入 @ 提及，输入 / 执行操作', 'Input placeholder inside agent-input-box must translate');
  assert.equal(inputPh.getAttribute('value'), 'Settings', 'Input value must NEVER be translated');
  assert.equal(draft.textContent, 'Settings', 'contenteditable draft must remain 100% untouched');
  assert.equal(ovTerm.textContent, '终端', 'overview-panel-row-terminal must translate');
  assert.equal(termOut.textContent, 'Terminal', 'terminal-output must remain protected');

  // Advance past 1200ms Layer 2b window so fastExactPass runs on route switches
  env.advance(1300);

  // Goal 2: Route-switch mount -> fastExactPass translates synchronously BEFORE rAF flush (0 flash!)
  const pageView = env.makeEl('div');
  const routeBtn = env.makeEl('button', { text: 'Settings', attrs: { title: 'More actions' } });
  const routeOv = env.makeEl('button', { attrs: { 'data-testid': 'overview-panel-row-terminal' }, text: 'Terminal' });
  pageView.append(routeBtn, routeOv);
  env.body.append(pageView);
  env.flushObservers();
  // Note: NO advance() / NO rAF flush yet — must ALREADY be translated by fastExactPass!
  assert.equal(routeBtn.textContent, '设置', 'fastExactPass must translate newly mounted button synchronously pre-paint');
  assert.equal(routeBtn.getAttribute('title'), '更多操作', 'fastExactPass must translate button title attr synchronously pre-paint');
  assert.equal(routeOv.textContent, '终端', 'fastExactPass must translate overview-panel-row-terminal synchronously pre-paint');

  // Goal 3: In-place characterData & attribute updates translate without hover, while planner-response-text skips in O(1)
  workedTxt.nodeValue = 'Worked for 13m';
  stepTxt.nodeValue = '3/4 steps';
  proseTxt.nodeValue = 'Turbo';
  routeBtn.setAttribute('aria-label', 'Save');
  env.flushObservers();
  env.advance(220);
  assert.equal(workedTxt.nodeValue, '已运行 13 分钟', 'In-place worked-for characterData update must translate without hover');
  assert.equal(stepTxt.nodeValue, '3 / 4 步', 'In-place step-plan-chip characterData update must translate without hover');
  assert.equal(routeBtn.getAttribute('aria-label'), '保存', 'Dynamic aria-label attribute update must translate without hover');
  assert.equal(proseTxt.nodeValue, 'Turbo', 'AI streaming prose inside planner-response-text must be O(1) skipped');

  // Goal 5: Blur hibernation preserves dirty state & catches up on focus
  env.win.dispatchEvent({ type: 'blur' });
  const blurBtn = env.makeEl('button', { text: 'Save' });
  env.body.append(blurBtn);
  env.advance(50);
  assert.equal(blurBtn.textContent, 'Save', 'Blurred window stays hibernated at 0fps');
  env.win.dispatchEvent({ type: 'focus' });
  env.advance(250);
  assert.equal(blurBtn.textContent, '保存', 'Wake from hibernation catches up missed nodes');

  inst.destroy();
  bus.dispose(env.doc, env.win);
});

test('Goal 6: Ch4 启用安全 LZSS 压缩后体积大降且 0 eval / 快速无损解码，zh-CN 与 tr 补词完整', () => {
  const zh = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'zh-CN.json'), 'utf8'));
  const tr = JSON.parse(fs.readFileSync(path.join(ROOT, 'vendor', 'host-i18n', 'tr.json'), 'utf8'));
  for (const k of ['Uninstall', 'Uninstalling', 'You said', 'Search extensions', 'Search Extensions']) {
    assert.ok(typeof zh.exact[k] === 'string' && zh.exact[k].length > 0, `zh-CN.json missing ${k}`);
    assert.ok(typeof tr.exact[k] === 'string' && tr.exact[k].length > 0, `tr.json missing ${k}`);
  }
  const expr = cdp.buildHostI18nExpression({ ...cdp.DEFAULT_CONFIG, language: 'zh-CN', hostLocalization: 'on' }, null, { noDiskCache: true });
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes < 360000, `Expected compressed Ch4 hostI18n < 360KB, got ${bytes} B`);
  assert.equal(/\beval\s*\(|new\s+Function\b/.test(expr), false, 'Compressed Ch4 expression must contain 0 eval / new Function');
});
