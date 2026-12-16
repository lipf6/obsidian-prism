// B10-13 领域回归单测：思考过程 / 工具调用 / 会话标题零英文闪屏（Ch4/Ch5 预绘制微任务直译 + 三池预热 + 模板/段落缓存 + 独立配额）
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));
const hostI18nMod = require(path.join(ROOT, 'vendor', 'host-i18n', 'host-i18n-runtime.js'));
const { ThoughtTranslatorService } = await import(
  `file://${path.join(ROOT, 'vendor', 'thought-translator', 'translator-service.mjs').replace(/\\/g, '/')}`
);

function createMicrotaskDomEnv(initialTime = 1000) {
  let now = initialTime;
  let seq = 1;
  let rectReads = 0;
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

  function matchSingleSelector(el, sel) {
    const s = sel.trim();
    if (!s) return false;
    let rem = s;
    const tagM = /^([a-zA-Z][a-zA-Z0-9-]*)/.exec(rem);
    if (tagM) {
      if (el.tagName !== tagM[1].toUpperCase()) return false;
      rem = rem.slice(tagM[0].length);
    }
    const re = /(\.([a-zA-Z0-9_-]+)|\[([^\]=]+)(?:="([^"]*)")?\])/g;
    let matchedLen = 0;
    let m;
    while ((m = re.exec(rem))) {
      matchedLen += m[0].length;
      if (m[2]) {
        if (!el.classList.contains(m[2])) return false;
      } else if (m[3]) {
        if (m[4] === undefined) {
          if (!el.hasAttribute(m[3])) return false;
        } else if (el.getAttribute(m[3]) !== m[4]) return false;
      }
    }
    return matchedLen === rem.length && (tagM || matchedLen > 0);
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
        const s = String(v ?? '');
        if (s) {
          const t = makeText(s);
          t.parentElement = t.parentNode = this;
          childNodes.push(t);
          notify({ type: 'childList', target: this, addedNodes: [t], removedNodes: [] });
        } else {
          notify({ type: 'childList', target: this, addedNodes: [], removedNodes: [] });
        }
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
      insertBefore(n, ref) {
        const item = typeof n === 'string' ? makeText(n) : n;
        item.parentElement = item.parentNode = this;
        const idx = ref ? childNodes.indexOf(ref) : -1;
        if (idx >= 0) childNodes.splice(idx, 0, item);
        else childNodes.push(item);
        notify({ type: 'childList', target: this, addedNodes: [item], removedNodes: [] });
        return item;
      },
      removeChild(n) {
        const idx = childNodes.indexOf(n);
        if (idx >= 0) { childNodes.splice(idx, 1); n.parentNode = n.parentElement = null; }
        return n;
      },
      remove() { this.parentNode?.removeChild(this); this.isConnected = false; },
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
      matches(sel) { return String(sel || '').split(',').some((p) => matchSingleSelector(el, p)); },
      closest(sel) { let c = this; while (c) { if (c.matches?.(sel)) return c; c = c.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.childNodes) {
            if (ch.nodeType === 1) {
              if (ch.matches(sel)) out.push(ch);
              walk(ch);
            }
          }
        };
        walk(el);
        return out;
      },
      addEventListener() {},
      removeEventListener() {},
      getBoundingClientRect() {
        rectReads++;
        return opts.rect || { top: 20, bottom: 80, left: 0, right: 320, width: 320, height: 60 };
      },
    };
    if (opts.text) {
      const t = makeText(opts.text);
      t.parentElement = t.parentNode = el;
      childNodes.push(t);
    }
    return el;
  }

  const html = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body');
  html.append(head, body);

  const doc = {
    documentElement: html,
    head,
    body,
    visibilityState: 'visible',
    hidden: false,
    hasFocus: () => true,
    createElement: (tag) => makeEl(tag),
    createTextNode: (txt) => makeText(txt),
    getElementById: (id) => html.querySelectorAll('*').find((e) => e.id === id) || null,
    querySelector: (sel) => html.querySelector(sel),
    querySelectorAll: (sel) => html.querySelectorAll(sel),
    addEventListener: (t, fn) => { if (!docListeners.has(t)) docListeners.set(t, new Set()); docListeners.get(t).add(fn); },
    removeEventListener: (t, fn) => docListeners.get(t)?.delete(fn),
  };
  const assignDoc = (n) => { n.ownerDocument = doc; for (const c of n.childNodes || []) assignDoc(c); };
  assignDoc(html);

  const setTimeoutFn = (fn, ms = 0) => { const id = seq++; timers.set(id, { id, fn, at: now + Math.max(0, Number(ms) || 0), kind: 'timeout' }); return id; };
  const clearTimeoutFn = (id) => timers.delete(id);
  const rafFn = (fn) => { const id = seq++; timers.set(id, { id, fn, at: now + 16, kind: 'raf' }); return id; };
  const cancelRafFn = (id) => timers.delete(id);

  class FakeMutationObserver {
    constructor(cb) { this.cb = cb; this.connected = false; this.pending = []; this.opts = null; this.target = null; mos.push(this); }
    observe(target, opts) { this.target = target; this.opts = opts || {}; this.connected = true; }
    disconnect() { this.connected = false; this.pending = []; }
    takeRecords() { const p = this.pending; this.pending = []; return p; }
  }
  class FakeIntersectionObserver {
    constructor(cb, opts) { this.cb = cb; this.opts = opts || {}; this.observed = new Set(); this.connected = true; ios.push(this); }
    observe(el) { this.observed.add(el); }
    unobserve(el) { this.observed.delete(el); }
    disconnect() { this.connected = false; this.observed.clear(); }
    emit(entries) { if (this.connected) this.cb(entries, this); }
  }

  const win = {
    document: doc,
    innerHeight: 900,
    innerWidth: 1440,
    MutationObserver: FakeMutationObserver,
    IntersectionObserver: FakeIntersectionObserver,
    performance: { now: () => now },
    setTimeout: setTimeoutFn,
    clearTimeout: clearTimeoutFn,
    requestAnimationFrame: rafFn,
    cancelAnimationFrame: cancelRafFn,
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1', overflowY: 'visible' }),
    addEventListener: (t, fn) => { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener: (t, fn) => winListeners.get(t)?.delete(fn),
  };
  win.window = win;
  win.globalThis = win;

  const flushObservers = () => {
    for (let pass = 0; pass < 4; pass++) {
      let ran = false;
      for (const m of mos) {
        if (!m.connected || !m.pending.length) continue;
        const batch = m.pending.splice(0, m.pending.length);
        ran = true;
        m.cb(batch, m);
      }
      if (!ran) break;
    }
  };
  const advance = (ms) => {
    const target = now + ms;
    while (true) {
      let next = null;
      for (const t of timers.values()) {
        if (t.at <= target && (!next || t.at < next.at || (t.at === next.at && t.id < next.id))) next = t;
      }
      if (!next) break;
      timers.delete(next.id);
      now = next.at;
      next.fn(now);
      flushObservers();
    }
    now = target;
  };

  return {
    win, doc, html, body, makeEl, makeText, mos, ios, timers,
    nowFn: () => now, setTimeoutFn, clearTimeoutFn, rafFn, cancelRafFn,
    getRectReads: () => rectReads,
    resetRectReads: () => { rectReads = 0; },
    flushObservers, advance,
  };
}

test('B10-13 (1/5): host-i18n-runtime 0ms pre-paint translates React reused TextNode reverts, unitCache hits, and step-control ticking durations before rAF', () => {
  const env = createMicrotaskDomEnv(1000);
  const dict = {
    exact: { Settings: '设置', Terminal: '终端' },
    patterns: [
      { regex: '^Thought for (\\d+(?:m\\s*\\d+s|s))$', flags: 'i', replacement: '已思考 $1' },
      { regex: '^Worked for (\\d+m\\s*\\d+s|\\d+[ms])$', flags: 'i', replacement: '已运行 $1' },
      { regex: '^Ran (\\d+) commands?$', flags: 'i', replacement: '已运行 $1 条命令' },
      { regex: '^(\\d+) minutes? ago$', flags: 'i', replacement: '$1 分钟前' },
    ],
  };

  const bus = domBusMod.createInstance(env.doc, env.win);
  env.win.__agDomBus = bus;
  env.win.__agPrismDomBus = bus;

  const rt = hostI18nMod.mountHostI18n({
    root: env.win, doc: env.doc, dict, mode: 'on',
    nowFn: env.nowFn, setTimeoutFn: env.setTimeoutFn, clearTimeoutFn: env.clearTimeoutFn, rafFn: env.rafFn, cancelRafFn: env.cancelRafFn,
  });
  env.advance(1300); // advance past initial Layer 2b window so fastExactPass runs on mutations

  // 1) React reusing the exact same TextNode back to English must re-translate in 0ms BEFORE rAF
  const navBtn = env.makeEl('button');
  const reusedText = env.makeText('Settings');
  navBtn.append(reusedText);
  env.body.append(navBtn);
  env.flushObservers();
  assert.equal(reusedText.nodeValue, '设置', 'Initial mount translates Settings in 0ms pre-paint');

  // Simulate React reusing the same TextNode back to English and re-attaching/replacing its host element (childList microtask)
  reusedText._v = 'Settings';
  env.body.append(navBtn);
  env.flushObservers(); // ZERO rAF ticks!
  assert.equal(reusedText.nodeValue, '设置', 'Reused TextNode reverted to English must re-translate in 0ms BEFORE rAF');

  // Re-flushing when already at expected translation must be a 0-mutation no-op
  env.body.append(navBtn);
  env.flushObservers();
  assert.equal(reusedText.nodeValue, '设置');

  // 2) Live ticking duration/counter inside step controls translates in 0ms BEFORE rAF
  const thinkBtn = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger' }, text: 'Thought for 14s' });
  const workedBtn = env.makeEl('button', { attrs: { 'data-testid': 'worked-for-collapsible' }, text: 'Worked for 1m 2s' });
  const toolGrp = env.makeEl('button', { attrs: { 'data-testid': 'tool-group-collapsible' }, text: 'Ran 3 commands' });
  env.body.append(thinkBtn, workedBtn, toolGrp);
  env.flushObservers(); // ZERO rAF ticks!
  assert.equal(thinkBtn.textContent, '已思考 14s', 'Thought for 14s inside thinking-collapsible-trigger translates in 0ms pre-paint');
  assert.equal(workedBtn.textContent, '已运行 1m 2s', 'Worked for 1m 2s inside worked-for-collapsible translates in 0ms pre-paint');
  assert.equal(toolGrp.textContent, '已运行 3 条命令', 'Ran 3 commands inside tool-group-collapsible translates in 0ms pre-paint');

  // 3) Ordinary body unseen dynamic text still defers to rAF, then subsequent identical mount hits O(1) unitCache in 0ms
  const timeSpan1 = env.makeEl('span', { text: '5 minutes ago' });
  env.body.append(timeSpan1);
  env.flushObservers(); // 0 rAF ticks
  assert.equal(timeSpan1.textContent, '5 minutes ago', 'Unseen non-step-control dynamic text stays deferred until rAF');
  env.advance(40);
  assert.equal(timeSpan1.textContent, '5 分钟前', 'Deferred dynamic text translates on rAF');

  const timeSpan2 = env.makeEl('span', { text: '5 minutes ago' });
  env.body.append(timeSpan2);
  env.flushObservers(); // 0 rAF ticks -> hits O(1) activeEngine.unitCache!
  assert.equal(timeSpan2.textContent, '5 分钟前', 'Previously cached dynamic text hits O(1) unitCache in 0ms BEFORE rAF');

  rt.destroy();
  bus.destroy();
});

test('B10-13 (2/5): translator-service 3-pool LRU isolation, disk cache v2 persistence, v1 compatibility, warm snapshot & clearCache', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-b1013-'));
  const configFile = path.join(tmpDir, 'thought-config.json');
  const cacheFile = path.join(tmpDir, 'thought-cache.json');
  const mockFetch = async (url) => {
    const u = new URL(String(url));
    const q = u.searchParams.get('q') || '';
    const tr = q
      .split('\n')
      .map((line) => line.replace(/^(\[\d+\]\s*)?(.*)$/, (_, pfx, body) => `${pfx || ''}${body.includes('Read ') ? body.replace(/Read (\d+) files/g, '已读取 $1 个文件') : `译:${body}`}`))
      .join('\n');
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify([[[tr, q]]]),
      json: async () => [[[tr, q]]],
    };
  };
  try {
    const svc = new ThoughtTranslatorService({
      configDir: tmpDir,
      configFile,
      cacheFile,
      maxCacheEntries: 8,
      maxToolCacheEntries: 50,
      maxTitleCacheEntries: 50,
      fetchImpl: mockFetch,
    });
    svc.saveConfig({ stylePreset: 'technical' });

    // Seed 6 thoughts directly into memCache
    for (let i = 0; i < 6; i++) {
      const r = await svc.translateThought({
        text: `Thought reasoning paragraph ${i} checking invariants carefully.`,
        mode: 'machine',
        targetLang: 'zh-CN',
      });
      assert.equal(r.ok, true);
    }
    assert.equal(svc.memCache.size, 6);

    // Flood 20 tool-batch items + 20 title-batch items -> MUST NOT evict ANY of the 6 thoughts!
    const toolItems = Array.from({ length: 20 }, (_, i) => `Read ${i + 1} files`);
    const titleItems = Array.from({ length: 20 }, (_, i) => `Investigate latency spike #${i + 1}`);
    const rTool = await svc.translateThought({
      text: JSON.stringify({ v: 1, items: toolItems }),
      mode: 'tool-batch:machine',
      targetLang: 'zh-CN',
    });
    assert.equal(rTool.ok, true);
    const rTitle = await svc.translateThought({
      text: JSON.stringify({ v: 1, kind: 'title', items: titleItems }),
      mode: 'tool-batch:machine',
      targetLang: 'zh-CN',
    });
    assert.equal(rTitle.ok, true);

    assert.equal(svc.memCache.size, 6, 'Tool & title floods must NEVER evict thought memCache entries');
    assert.ok(svc.toolShortCache.size >= 20, 'Tool short cache must retain all tool items');
    assert.ok(svc.titleShortCache.size >= 20, 'Title short cache must retain all title items');

    svc._flushCacheToDisk();
    const rawDisk = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    assert.equal(rawDisk.version, 2, 'Disk cache must persist as version 2');
    assert.equal(Object.keys(rawDisk.entries).length, 6);
    assert.ok(Object.keys(rawDisk.toolShort).length >= 20);
    assert.ok(Object.keys(rawDisk.titleShort).length >= 20);

    // Reload in a brand-new service instance and verify getWarmCacheSnapshot(120, 160000)
    const svc2 = new ThoughtTranslatorService({ configDir: tmpDir, configFile, cacheFile, maxCacheEntries: 8, fetchImpl: mockFetch });
    const snap = svc2.getWarmCacheSnapshot(120, 160000);
    assert.equal(Object.keys(snap.entries).length, 6, 'Warm snapshot restores all 6 thoughts');
    assert.equal(snap.toolEntries['machine:zh-CN:Read 1 files'], '已读取 1 个文件');
    assert.equal(snap.titleEntries['machine:zh-CN:Investigate latency spike #1'], '译:Investigate latency spike #1');

    // Clear wipes all 3 pools + short maps
    const clr = svc2.clearCache();
    assert.equal(clr.ok, true);
    assert.equal(svc2.memCache.size, 0);
    assert.equal(svc2.toolCache.size, 0);
    assert.equal(svc2.titleCache.size, 0);
    assert.equal(svc2.toolShortCache.size, 0);
    assert.equal(svc2.titleShortCache.size, 0);

    // Legacy v1 disk cache still loads cleanly
    fs.writeFileSync(cacheFile, JSON.stringify({ version: 1, entries: { mt_legacy: '旧缓存译文' } }), 'utf8');
    const svcV1 = new ThoughtTranslatorService({ configDir: tmpDir, configFile, cacheFile, fetchImpl: mockFetch });
    const v1Snap = svcV1.getWarmCacheSnapshot(40, 80000);
    assert.equal(v1Snap.entries.mt_legacy, '旧缓存译文', 'Legacy v1 disk cache must remain backward-compatible');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('B10-13 (3/5): split 64KB localStorage, get-cache warm-up, tool template zero-RPC generalization & duplicate-slot fail-closed guard', async () => {
  const verbsSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', 'tool-step-verbs.js'), 'utf8');
  const clientSrc = ['thought-markdown-pills.js', 'thought-stream-dom.js', 'thought-client.js'].map((f) => fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', f), 'utf8')).join(';\n');
  const env = createMicrotaskDomEnv(2000);
  const store = new Map();
  let rpcCount = 0;

  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view', 'data-cascade-id': 'c-tpl' } });
  const rowNum = env.makeEl('div', { attrs: { 'data-testid': 'tool-call-row' } });
  const spanNum = env.makeEl('span', { text: 'Read 9 files' });
  rowNum.append(spanNum);
  const rowFile = env.makeEl('div', { attrs: { 'data-testid': 'tool-call-row' } });
  const spanFile = env.makeEl('span', { text: 'Edited ui-runtime.js' });
  rowFile.append(spanFile);
  const rowAmbig = env.makeEl('div', { attrs: { 'data-testid': 'tool-call-row' } });
  const spanAmbig = env.makeEl('span', { text: 'Compare 3 and 7' });
  rowAmbig.append(spanAmbig);
  conv.append(rowNum, rowFile, rowAmbig);
  env.body.append(conv);

  const sb = {
    window: null, globalThis: null, document: env.doc, innerHeight: 900, innerWidth: 1440,
    MutationObserver: env.win.MutationObserver, IntersectionObserver: env.win.IntersectionObserver,
    performance: env.win.performance, setTimeout, clearTimeout,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    },
    __agPrismThoughtBridge: {
      call: async (req) => {
        if (req.action === 'get-cache') {
          return {
            ok: true,
            styleTag: 'ai_technical',
            toolEntries: {
              'ai:zh-CN:Read 2 files': '已读取 2 个文件',
              'ai:zh-CN:Edited src/app.js': '已编辑 src/app.js',
              'ai:zh-CN:Compare 2 and 2': '比较 2 和 2',
            },
            titleEntries: {
              'ai:zh-CN:Refactor OAuth Token Flow': '重构 OAuth 令牌流程',
            },
          };
        }
        return { ok: true };
      },
      translateStream: async (req) => {
        rpcCount++;
        const parsed = JSON.parse(req.text);
        return { ok: true, items: parsed.items.map((x) => `RPC:${x}`) };
      },
    },
    Set, WeakSet, Map, WeakMap, Array, Object, Number, Math, String, Boolean, JSON, Promise, RegExp, Date,
  };
  sb.window = sb;
  sb.globalThis = sb;

  vm.runInNewContext(`${verbsSrc};\n${clientSrc}`, sb);
  sb.__agPrismThought.sync({ thoughtTranslate: 'ai', language: 'zh-CN', translateTitles: true, translateToolSummaries: true });
  await new Promise((r) => setTimeout(r, 30)); // let get-cache Promise resolve
  sb.__agPrismThought.scanImmediate();

  // Template hits must translate in 0ms BEFORE any IO callback or RPC!
  assert.equal(spanNum.textContent, '已读取 9 个文件', 'Numeric tool summary template must generalize Read 2 files -> Read 9 files with 0 RPC');
  assert.equal(spanFile.textContent, '已编辑 ui-runtime.js', 'File path tool summary template must generalize Edited src/app.js -> Edited ui-runtime.js with 0 RPC');
  assert.equal(spanAmbig.textContent, 'Compare 3 and 7', 'Duplicate-slot template (Compare 2 and 2) must fail-closed and not mis-substitute Compare 3 and 7');
  assert.equal(rpcCount, 0, 'Template generalizations must cost 0 RPCs');

  // Persist split keys + legacy key and verify bounds & clearLocalCache
  sb.__agPrismThought.destroy();
  const titleSaved = store.get('ag_prism_title_tr_cache_v1');
  const toolSaved = store.get('ag_prism_tool_tr_cache_v1');
  const legacySaved = store.get('ag_prism_short_tr_cache_v1');
  assert.ok(titleSaved && Buffer.byteLength(titleSaved, 'utf8') <= 65536, 'ag_prism_title_tr_cache_v1 must persist <= 64 KB');
  assert.ok(toolSaved && Buffer.byteLength(toolSaved, 'utf8') <= 65536, 'ag_prism_tool_tr_cache_v1 must persist <= 64 KB');
  assert.ok(legacySaved && Buffer.byteLength(legacySaved, 'utf8') <= 16384, 'legacy ag_prism_short_tr_cache_v1 must persist <= 16 KB');
  assert.equal(JSON.parse(titleSaved)['ai:zh-CN:Refactor OAuth Token Flow'], '重构 OAuth 令牌流程');
  assert.equal(JSON.parse(toolSaved)['ai:zh-CN:Read 2 files'], '已读取 2 个文件');

  sb.__agPrismThought.clearLocalCache();
  for (const k of ['ag_prism_thought_zh_cache_v1', 'ag_prism_short_tr_cache_v1', 'ag_prism_title_tr_cache_v1', 'ag_prism_tool_tr_cache_v1']) {
    assert.equal(store.get(k), undefined, `clearLocalCache() must remove ${k}`);
  }
});

test('B10-13 (4/5): closed-paragraph thought cache, prefix retention, React empty-text flicker guard & syncHydrateBudget = 8', async () => {
  const verbsSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', 'tool-step-verbs.js'), 'utf8');
  const clientSrc = ['thought-markdown-pills.js', 'thought-stream-dom.js', 'thought-client.js'].map((f) => fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', f), 'utf8')).join(';\n');
  const env = createMicrotaskDomEnv(3000);
  const store = new Map();
  let translateCalls = 0;

  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view', 'data-cascade-id': 'c-para' } });
  env.body.append(conv);

  const addThought = (text) => {
    const wrap = env.makeEl('div');
    const btn = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, text: 'Thought for 4s' });
    const panel = env.makeEl('div');
    for (const para of text.split('\n\n')) panel.append(env.makeEl('p', { text: para }));
    wrap.append(btn, panel);
    conv.append(wrap);
    return { wrap, btn, panel };
  };

  const p1 = 'First I inspect the layout geometry across viewports.';
  const p2 = 'Second I verify the cache warm-up handshake contract.';
  const p3 = 'Third I confirm the edge case during rapid route switches.';
  const t1 = addThought(`${p1}\n\n${p2}`);

  const sb = {
    window: null, globalThis: null, document: env.doc, innerHeight: 900, innerWidth: 1440,
    MutationObserver: env.win.MutationObserver, IntersectionObserver: env.win.IntersectionObserver,
    performance: env.win.performance, setTimeout, clearTimeout,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    },
    __agPrismThoughtBridge: {
      call: async () => ({ ok: true, styleTag: 'ai_technical' }),
      translateStream: async (req) => {
        translateCalls++;
        if (req.text.includes(p3)) return { ok: true, text: '第一段译文。\n\n第二段译文。\n\n第三段译文。' };
        return { ok: true, text: '第一段译文。\n\n第二段译文。' };
      },
    },
    Set, WeakSet, Map, WeakMap, Array, Object, Number, Math, String, Boolean, JSON, Promise, RegExp, Date,
  };
  sb.window = sb;
  sb.globalThis = sb;

  vm.runInNewContext(`${verbsSrc};\n${clientSrc}`, sb);
  sb.__agPrismThought.sync({ thoughtTranslate: 'ai', language: 'zh-CN', thoughtTrigger: 'expand' });
  await new Promise((r) => setTimeout(r, 20));
  sb.__agPrismThought.scanImmediate();
  await new Promise((r) => setTimeout(r, 30));

  assert.equal(t1.panel.getAttribute('data-op-zh-ready'), '1', 'Initial 2-paragraph thought translated');
  assert.equal(translateCalls, 1);

  // Case A: Brief React empty-text flicker on ready panel must KEEP overlay intact
  const savedP = [...t1.panel.childNodes];
  for (const ch of savedP) if (ch.tagName === 'P') t1.panel.removeChild(ch);
  sb.__agPrismThought.scanImmediate();
  assert.ok(t1.panel.querySelector('.ag-prism-thought-overlay'), 'Empty-text flicker on ready panel must NOT destroy overlay');

  // Case B: Re-mounted thought with cached paragraphs reordered (P2\n\nP1) hits full 0ms cache with 0 RPC!
  const tReorder = addThought(`${p2}\n\n${p1}`);
  sb.__agPrismThought.scanImmediate();
  assert.equal(tReorder.panel.getAttribute('data-op-zh-ready'), '1', 'Reordered cached paragraphs must hit full 0ms paragraph cache');
  assert.ok(tReorder.panel.querySelector('.ag-prism-thought-body').textContent.includes('第二段译文'), 'Reordered body renders P2 translation first');
  assert.equal(translateCalls, 1, 'Full paragraph cache hit must trigger 0 RPCs');

  // Case C: Appending a 3rd untranslated paragraph mounts prefix immediately before RPC completes
  let holdResolve = null;
  sb.__agPrismThoughtBridge.translateStream = () => {
    translateCalls++;
    return new Promise((resolve) => { holdResolve = resolve; });
  };
  const tAppend = addThought(`${p1}\n\n${p2}\n\n${p3}`);
  sb.__agPrismThought.scanImmediate();
  const appendBody = tAppend.panel.querySelector('.ag-prism-thought-body');
  assert.ok(appendBody && appendBody.textContent.includes('第一段译文') && appendBody.textContent.includes('第二段译文'),
    'Appended thought must immediately display cached 2-paragraph translated prefix before RPC returns');
  holdResolve?.({ ok: true, text: '第一段译文。\n\n第二段译文。\n\n第三段译文。' });
  await new Promise((r) => setTimeout(r, 20));

  // Case D: syncHydrateBudget = 8 hydrates 6 newly visible cached panels in the SAME synchronous frame
  const batch6 = [];
  for (let i = 0; i < 6; i++) batch6.push(addThought(`${p1}\n\n${p2}`));
  const callsBefore = translateCalls;
  // Without IO deferring offscreen (simulating all 6 panels already in viewport), scanImmediate hydrates all 6 synchronously!
  delete sb.IntersectionObserver;
  sb.__agPrismThought.scanImmediate(); // ZERO rAF / setTimeout ticks!
  for (let i = 0; i < 6; i++) {
    assert.equal(batch6[i].panel.getAttribute('data-op-zh-ready'), '1', `Cached panel #${i + 1} must hydrate synchronously in same frame (syncHydrateBudget=8)`);
  }
  assert.equal(translateCalls, callsBefore, 'All 6 cached panels must hydrate with 0 RPCs');

  sb.__agPrismThought.destroy();
});

test('B10-13 (5/5): dom-bus <=1.5ms pre-paint fast-path (childList only, 0 characterData, 0 rect reads) + Ch18 vtabs & breadcrumb dedicated quotas', async () => {
  const verbsSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', 'tool-step-verbs.js'), 'utf8');
  const clientSrc = ['thought-markdown-pills.js', 'thought-stream-dom.js', 'thought-client.js'].map((f) => fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', f), 'utf8')).join(';\n');
  const env = createMicrotaskDomEnv(4000);
  const store = new Map();

  const bus = domBusMod.createInstance(env.doc, env.win);
  env.win.__agDomBus = bus;
  env.win.__agPrismDomBus = bus;

  // Spy on dom-bus subscribe to verify thought-fast-cache NEVER asks for characterData: true
  const subOpts = new Map();
  const origSub = bus.subscribe.bind(bus);
  bus.subscribe = (name, fn, opts) => {
    subOpts.set(name, opts);
    return origSub(name, fn, opts);
  };

  const thoughtRaw = 'Checking fast pre-paint hydration path inside dom-bus microtask.';
  // Pre-seed title & tool split caches
  store.set('ag_prism_title_tr_cache_v1', JSON.stringify({
    'ai:zh-CN:Sidebar Cached Task': '侧栏缓存任务',
    'ai:zh-CN:Active Breadcrumb Session': '当前面包屑会话',
    'ai:zh-CN:Vertical Tab Session': '垂直标签会话',
  }));
  store.set('ag_prism_tool_tr_cache_v1', JSON.stringify({
    'ai:zh-CN:Read 2 files': '已读取 2 个文件',
  }));

  const sb = {
    window: null, globalThis: null, document: env.doc, innerHeight: 900, innerWidth: 1440,
    MutationObserver: env.win.MutationObserver, IntersectionObserver: env.win.IntersectionObserver,
    performance: env.win.performance, setTimeout: env.win.setTimeout, clearTimeout: env.win.clearTimeout,
    requestAnimationFrame: env.win.requestAnimationFrame, cancelAnimationFrame: env.win.cancelAnimationFrame,
    __agPrismDomBus: bus,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    },
    __agPrismThoughtBridge: {
      call: async () => ({ ok: true, styleTag: 'ai_technical' }),
      translateStream: async (req) => {
        if (req.mode === 'ai') return { ok: true, cached: true, text: '检查 dom-bus 微任务内的预绘制快速回填路径。' };
        const parsed = JSON.parse(req.text);
        return { ok: true, items: parsed.items.map((x) => `译:${x}`) };
      },
    },
    Set, WeakSet, Map, WeakMap, Array, Object, Number, Math, String, Boolean, JSON, Promise, RegExp, Date,
  };
  sb.window = sb;
  sb.globalThis = sb;

  vm.runInNewContext(`${verbsSrc};\n${clientSrc}`, sb);
  sb.__agPrismThought.sync({ thoughtTranslate: 'ai', language: 'zh-CN', translateTitles: true, translateToolSummaries: true, thoughtTrigger: 'expand' });

  // Assert zero global characterData pollution
  const fastOpt = subOpts.get('thought-fast-cache');
  assert.ok(fastOpt, 'thought-fast-cache must subscribe to dom-bus');
  assert.equal(fastOpt.observeOptions?.childList, true);
  assert.equal(fastOpt.observeOptions?.subtree, true);
  assert.notEqual(fastOpt.observeOptions?.characterData, true, 'dom-bus subscription must NEVER enable global characterData:true');

  // Seed thought cache once so we have exact body hash in memCache
  const conv = env.makeEl('div', { attrs: { 'data-testid': 'conversation-view', 'data-cascade-id': 'c-fast' } });
  const seedWrap = env.makeEl('div');
  const seedBtn = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, text: 'Thought for 2s' });
  const seedPanel = env.makeEl('div');
  seedPanel.append(env.makeEl('p', { text: thoughtRaw }));
  seedWrap.append(seedBtn, seedPanel);
  conv.append(seedWrap);
  env.body.append(conv);
  sb.__agPrismThought.scanImmediate();
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(seedPanel.getAttribute('data-op-zh-ready'), '1');

  // Now mount 5 brand-new cached DOM targets and flush ONLY dom-bus MO microtask (0 timers, 0 rAF, 0 rect reads!)
  env.resetRectReads();

  const fastWrap = env.makeEl('div');
  const fastBtn = env.makeEl('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' }, text: 'Thought for 2s' });
  const fastPanel = env.makeEl('div');
  fastPanel.append(env.makeEl('p', { text: thoughtRaw }));
  fastWrap.append(fastBtn, fastPanel);

  const toolRow = env.makeEl('div', { attrs: { 'data-testid': 'tool-call-row' } });
  const verbSpan = env.makeEl('span', { text: 'Edited' });
  const tplSpan = env.makeEl('span', { text: 'Read 15 files' });
  toolRow.append(verbSpan, tplSpan);

  const sbRow = env.makeEl('div', { attrs: { 'data-testid': 'conversation-row-sidebar' } });
  const sbSpan = env.makeEl('span', { text: 'Sidebar Cached Task' });
  sbRow.append(sbSpan);

  const bcWrap = env.makeEl('nav');
  const bc1 = env.makeEl('span', { attrs: { 'data-testid': 'breadcrumb-segment' }, text: 'Workspace' });
  const bc2 = env.makeEl('span', { attrs: { 'data-testid': 'breadcrumb-segment' }, text: 'Active Breadcrumb Session' });
  bcWrap.append(bc1, bc2);

  const vtabLabel = env.makeEl('span', { attrs: { 'data-ag-vtabs-label': '1' }, text: 'Vertical Tab Session' });

  conv.append(fastWrap, toolRow);
  env.body.append(sbRow, bcWrap, vtabLabel);
  env.flushObservers(); // PURE MO microtask — 0 setTimeout, 0 rAF, 0 scanImmediate!

  assert.equal(fastPanel.getAttribute('data-op-zh-ready'), '1', 'Cached thought panel must hydrate in 0ms on dom-bus microtask');
  assert.equal(verbSpan.textContent, '已编辑', 'Static tool verb must translate in 0ms on dom-bus microtask');
  assert.equal(tplSpan.textContent, '已读取 15 个文件', 'Template-matched tool summary must translate in 0ms on dom-bus microtask');
  assert.equal(sbSpan.textContent, '侧栏缓存任务', 'Sidebar cached title must translate in 0ms on dom-bus microtask');
  assert.equal(bc2.textContent, '当前面包屑会话', 'Breadcrumb cached title must translate in 0ms on dom-bus microtask');
  assert.equal(vtabLabel.textContent, '垂直标签会话', 'Ch18 [data-ag-vtabs-label] cached title must translate in 0ms on dom-bus microtask');
  assert.equal(env.getRectReads(), 0, 'Pre-paint fast-path must perform 0 getBoundingClientRect layout reads');

  // Dedicated quota regression: > 45 sidebar rows MUST NOT starve breadcrumb-segment or Ch18 vtabs!
  const sbList = env.makeEl('div', { attrs: { 'data-testid': 'conversation-list-sidebar' } });
  for (let i = 0; i < 50; i++) {
    const r = env.makeEl('div', { attrs: { 'data-testid': 'conversation-row-sidebar' } });
    r.append(env.makeEl('span', { text: `Sidebar task number ${i} description` }));
    sbList.append(r);
  }
  const lateBcNav = env.makeEl('nav');
  const lateBc1 = env.makeEl('span', { attrs: { 'data-testid': 'breadcrumb-segment' }, text: 'Project' });
  const lateBc2 = env.makeEl('span', { attrs: { 'data-testid': 'breadcrumb-segment' }, text: 'Active Breadcrumb Session' });
  lateBcNav.append(lateBc1, lateBc2);
  const lateVtab = env.makeEl('span', { attrs: { 'data-ag-vtabs-label': '1' }, text: 'Vertical Tab Session' });

  // Mount fresh container directly in body BEFORE flushing via scanImmediate (not fast-path)
  env.body.childNodes.length = 0;
  env.body.append(sbList, lateBcNav, lateVtab);
  sb.__agPrismThought.scanImmediate();
  assert.equal(lateBc2.textContent, '当前面包屑会话', 'Breadcrumb must have dedicated quota and never be starved by 50 sidebar rows');
  assert.equal(lateVtab.textContent, '垂直标签会话', 'Ch18 vtabs label must have dedicated quota and never be starved by 50 sidebar rows');

  sb.__agPrismThought.destroy();
  bus.destroy();
});
