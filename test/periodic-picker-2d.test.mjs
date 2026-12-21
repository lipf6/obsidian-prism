import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const PP_DIR = path.join(ROOT_DIR, 'vendor', 'periodic-picker');

const NEW_SOURCE_FILES = [
  path.join(PP_DIR, 'periodic-2d-style.js'),
  path.join(PP_DIR, 'periodic-2d-view.js'),
  path.join(PP_DIR, 'periodic-2d-sync.js'),
  path.join(PP_DIR, 'periodic-2d-picker.js'),
];
const LOAD_ORDER_2D = [
  path.join(PP_DIR, 'model-catalog.js'),
  path.join(PP_DIR, 'host-bridge.js'),
  path.join(PP_DIR, 'orch-live-badge.js'),
  path.join(PP_DIR, 'periodic-2d-style.js'),
  path.join(PP_DIR, 'periodic-2d-view.js'),
  path.join(PP_DIR, 'periodic-2d-sync.js'),
  path.join(PP_DIR, 'periodic-2d-picker.js'),
];

const CANONICAL_9_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
const NON_CJK_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const FORBIDDEN_TERM_RE = /八方旅人|octopath/i;

function createDomSandbox({ width = 1024, height = 800, lang = 'en' } = {}) {
  let now = 10000;
  let nextTimerId = 1;
  const timers = new Map();
  const intervals = new Map();
  const rafs = new Map();
  const storage = new Map();
  const docListenerCount = { active: 0 };
  const winListenerCount = { active: 0 };
  const activeObservers = new Set();
  const forbiddenCalls = { webgl2: 0, audioContext: 0, canvasCreated: 0 };

  /* Real Event inheritance hierarchy matching Chromium: dispatchEvent rejects plain objects */
  class MockEvent {
    constructor(type, init = {}) {
      this.type = String(type);
      this.bubbles = Boolean(init.bubbles);
      this.cancelable = Boolean(init.cancelable);
      this.defaultPrevented = false;
      this.propagationStopped = false;
      this.immediatePropagationStopped = false;
      this.target = init.target || null;
      this.key = init.key || '';
      this.isComposing = Boolean(init.isComposing);
      this.keyCode = Number(init.keyCode) || 0;
    }
    preventDefault() { this.defaultPrevented = true; }
    stopPropagation() { this.propagationStopped = true; }
    stopImmediatePropagation() { this.immediatePropagationStopped = true; this.propagationStopped = true; }
  }
  class MockMouseEvent extends MockEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.button = init.button !== undefined ? init.button : 0;
      this.buttons = init.buttons !== undefined ? init.buttons : 0;
      this.clientX = Number(init.clientX) || 0;
      this.clientY = Number(init.clientY) || 0;
      this.ctrlKey = Boolean(init.ctrlKey);
      this.metaKey = Boolean(init.metaKey);
      this.altKey = Boolean(init.altKey);
      this.shiftKey = Boolean(init.shiftKey);
    }
  }
  class MockPointerEvent extends MockMouseEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.pointerId = init.pointerId !== undefined ? init.pointerId : 1;
      this.pointerType = init.pointerType || 'mouse';
      this.isPrimary = init.isPrimary !== undefined ? Boolean(init.isPrimary) : true;
    }
  }

  const matchesSelector = (el, selList) =>
    String(selList || '')
      .split(',')
      .some((raw) => {
        const s = raw.trim();
        if (!s || !el || el.nodeType !== 1) return false;
        let rest = s;
        const idM = rest.match(/#([A-Za-z0-9_-]+)/);
        if (idM) {
          if (el.id !== idM[1]) return false;
          rest = rest.replace(idM[0], '');
        }
        const tagM = rest.match(/^([A-Za-z0-9-]+)/);
        if (tagM) {
          if (el.tagName !== tagM[1].toUpperCase()) return false;
          rest = rest.slice(tagM[0].length);
        }
        for (const cm of rest.matchAll(/\.([A-Za-z0-9_-]+)/g)) {
          if (!el.classList.contains(cm[1])) return false;
        }
        for (const am of rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
          if (!el.hasAttribute(am[1])) return false;
          if (am[2] !== undefined && el.getAttribute(am[1]) !== am[2]) return false;
        }
        return true;
      });

  const makeBus = (counter) => {
    const map = new Map();
    return {
      add(type, fn, capture = false) {
        const key = `${type}:${capture ? 1 : 0}`;
        if (!map.has(key)) map.set(key, new Set());
        const set = map.get(key);
        if (!set.has(fn)) {
          set.add(fn);
          if (counter) counter.active += 1;
        }
      },
      remove(type, fn, capture = false) {
        const key = `${type}:${capture ? 1 : 0}`;
        const set = map.get(key);
        if (set && set.delete(fn) && counter) counter.active -= 1;
      },
      dispatch(type, ev, capture) {
        const key = `${type}:${capture ? 1 : 0}`;
        const set = map.get(key);
        if (!set) return;
        for (const fn of [...set]) {
          fn(ev);
          if (ev.immediatePropagationStopped) break;
        }
      },
    };
  };

  const docBus = makeBus(docListenerCount);
  const winBus = makeBus(winListenerCount);

  const makeEl = (tag, docRef) => {
    if (String(tag).toLowerCase() === 'canvas') forbiddenCalls.canvasCreated += 1;
    const attrs = new Map();
    const bus = makeBus(null);
    const styleObj = {
      setProperty(k, v) { this[k] = String(v); },
      removeProperty(k) { delete this[k]; },
    };
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: '',
      className: '',
      type: '',
      hidden: false,
      disabled: false,
      clientWidth: width,
      clientHeight: height,
      ownerDocument: docRef,
      parentNode: null,
      parentElement: null,
      children: [],
      childNodes: [],
      _text: '',
      style: styleObj,
      get offsetWidth() {
        return el.classList.contains('ag-pp2d-effort-btn') ? 44 : 0;
      },
      get offsetLeft() {
        if (!el.parentNode || !el.classList.contains('ag-pp2d-effort-btn')) return 0;
        const idx = el.parentNode.children.indexOf(el);
        return Math.max(0, idx) * 46;
      },
      classList: {
        add(c) {
          const list = el.className ? el.className.split(/\s+/) : [];
          if (!list.includes(c)) el.className = [...list, c].join(' ').trim();
        },
        remove(c) {
          el.className = (el.className || '').split(/\s+/).filter((x) => x && x !== c).join(' ');
        },
        contains(c) {
          return (el.className || '').split(/\s+/).includes(c);
        },
      },
      get firstChild() { return el.children[0] || null; },
      get nextSibling() {
        if (!el.parentNode) return null;
        const i = el.parentNode.children.indexOf(el);
        return i >= 0 ? el.parentNode.children[i + 1] || null : null;
      },
      get isConnected() {
        let p = el;
        while (p) {
          if (p === docRef.documentElement) return true;
          p = p.parentNode;
        }
        return false;
      },
      get textContent() {
        return el.children.length ? el._text + el.children.map((c) => c.textContent).join('') : el._text;
      },
      set textContent(v) {
        el._text = String(v ?? '');
        for (const c of el.children) { c.parentNode = null; c.parentElement = null; }
        el.children.length = 0;
        el.childNodes.length = 0;
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') el.id = String(v);
        if (k === 'disabled') el.disabled = true;
        if (el === docRef.documentElement) {
          for (const obs of activeObservers) {
            if (obs.target === el) obs.cb([{ attributeName: k }]);
          }
        }
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'disabled') el.disabled = false;
        if (el === docRef.documentElement) {
          for (const obs of activeObservers) {
            if (obs.target === el) obs.cb([{ attributeName: k }]);
          }
        }
      },
      appendChild(c) {
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentNode = el;
        c.parentElement = el;
        el.children.push(c);
        el.childNodes.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentNode = el;
        c.parentElement = el;
        const idx = ref ? el.children.indexOf(ref) : -1;
        if (idx >= 0) {
          el.children.splice(idx, 0, c);
          el.childNodes.splice(idx, 0, c);
        } else {
          el.children.push(c);
          el.childNodes.push(c);
        }
        return c;
      },
      removeChild(c) {
        const i = el.children.indexOf(c);
        if (i >= 0) {
          el.children.splice(i, 1);
          el.childNodes.splice(i, 1);
        }
        c.parentNode = null;
        c.parentElement = null;
        return c;
      },
      remove() {
        if (el.parentNode) el.parentNode.removeChild(el);
      },
      contains(other) {
        let p = other;
        while (p) {
          if (p === el) return true;
          p = p.parentNode;
        }
        return false;
      },
      matches(sel) { return matchesSelector(el, sel); },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (matchesSelector(cur, sel)) return cur;
          cur = cur.parentNode;
        }
        return null;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children || []) {
            if (matchesSelector(ch, sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(el);
        return out;
      },
      addEventListener(t, fn, cap) { bus.add(t, fn, Boolean(cap)); },
      removeEventListener(t, fn, cap) { bus.remove(t, fn, Boolean(cap)); },
      dispatchEvent(ev) {
        /* Strictly enforce Chromium EventTarget.dispatchEvent(Event) contract (reject plain objects!) */
        if (!(ev instanceof MockEvent)) {
          throw new TypeError("Failed to execute 'dispatchEvent' on 'EventTarget': parameter 1 is not of type 'Event'.");
        }
        ev.target = el;
        const pathNodes = [];
        let cur = el;
        while (cur) { pathNodes.push(cur); cur = cur.parentNode; }
        docBus.dispatch(ev.type, ev, true);
        if (!ev.propagationStopped) {
          for (let i = pathNodes.length - 1; i >= 0; i -= 1) {
            pathNodes[i]._bus.dispatch(ev.type, ev, true);
            if (ev.propagationStopped) break;
          }
        }
        if (!ev.propagationStopped) {
          for (let i = 0; i < pathNodes.length; i += 1) {
            pathNodes[i]._bus.dispatch(ev.type, ev, false);
            if (ev.propagationStopped || !ev.bubbles) break;
          }
        }
        if (!ev.propagationStopped && ev.bubbles) docBus.dispatch(ev.type, ev, false);
        return !ev.defaultPrevented;
      },
      click() {
        return el.dispatchEvent(new MockMouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
      },
      getBoundingClientRect() {
        return { left: 100, top: 680, width: 160, height: 28, right: 260, bottom: 708 };
      },
      getContext(kind) {
        if (kind === 'webgl2' || kind === 'webgl') forbiddenCalls.webgl2 += 1;
        return null;
      },
      blur() {},
      focus() { docRef.activeElement = el; },
      _bus: bus,
    };
    return el;
  };

  const doc = {
    activeElement: null,
    head: null,
    body: null,
    documentElement: null,
    createElement(tag) { return makeEl(tag, doc); },
    createElementNS(_ns, tag) { return makeEl(tag, doc); },
    getElementById(id) { return doc.documentElement.querySelector('#' + id); },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
    addEventListener(t, fn, cap) { docBus.add(t, fn, Boolean(cap)); },
    removeEventListener(t, fn, cap) { docBus.remove(t, fn, Boolean(cap)); },
    dispatchDocEvent(type, init = {}) {
      const ev = type.startsWith('pointer')
        ? new MockPointerEvent(type, { bubbles: true, cancelable: true, ...init })
        : type.startsWith('mouse') || type === 'click'
        ? new MockMouseEvent(type, { bubbles: true, cancelable: true, ...init })
        : new MockEvent(type, { bubbles: true, cancelable: true, ...init });
      ev.target = init.target || doc.body;
      docBus.dispatch(type, ev, true);
      if (!ev.propagationStopped) docBus.dispatch(type, ev, false);
      return ev;
    },
  };
  doc.documentElement = makeEl('html', doc);
  doc.head = makeEl('head', doc);
  doc.body = makeEl('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  doc.documentElement.setAttribute('data-ag-cs-lang', lang);

  const convView = makeEl('div', doc);
  convView.setAttribute('data-testid', 'conversation-view');
  const inputBox = makeEl('div', doc);
  inputBox.setAttribute('data-testid', 'agent-input-box');
  const textInput = makeEl('textarea', doc);
  const triggerBtn = makeEl('button', doc);
  triggerBtn.setAttribute('data-testid', 'model-selector-trigger');
  triggerBtn.textContent = 'Gemini 4 Carbon (High)';
  inputBox.appendChild(textInput);
  inputBox.appendChild(triggerBtn);
  convView.appendChild(inputBox);
  doc.body.appendChild(convView);

  const win = {
    document: doc,
    innerWidth: width,
    innerHeight: height,
    navigator: { language: lang },
    Event: MockEvent,
    MouseEvent: MockMouseEvent,
    PointerEvent: MockPointerEvent,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => { storage.set(k, String(v)); },
      removeItem: (k) => { storage.delete(k); },
    },
    performance: { now: () => now },
    Date: Object.assign(function (...a) { return new Date(...a); }, Date, { now: () => now }),
    setTimeout(fn, ms = 0) {
      const id = nextTimerId++;
      timers.set(id, { fn, due: now + Math.max(0, Number(ms) || 0) });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    setInterval(fn, ms = 100) {
      const id = nextTimerId++;
      const step = Math.max(10, Number(ms) || 100);
      intervals.set(id, { fn, step, due: now + step });
      return id;
    },
    clearInterval(id) { intervals.delete(id); },
    requestAnimationFrame(fn) {
      const id = nextTimerId++;
      rafs.set(id, fn);
      return id;
    },
    cancelAnimationFrame(id) { rafs.delete(id); },
    addEventListener(t, fn, cap) { winBus.add(t, fn, Boolean(cap)); },
    removeEventListener(t, fn, cap) { winBus.remove(t, fn, Boolean(cap)); },
    matchMedia(query) {
      return {
        matches: Boolean(win._reducedMotion && String(query || '').includes('prefers-reduced-motion')),
        addEventListener(t, fn) { if (t === 'change') win._rmListeners.add(fn); },
        removeEventListener(t, fn) { if (t === 'change') win._rmListeners.delete(fn); },
      };
    },
    _reducedMotion: false,
    _rmListeners: new Set(),
    setReducedMotion(val) {
      win._reducedMotion = Boolean(val);
      for (const fn of [...win._rmListeners]) fn({ matches: win._reducedMotion });
    },
    getComputedStyle: () => ({ backgroundColor: 'rgb(13, 15, 20)', borderRadius: '6px' }),
    MutationObserver: class {
      constructor(cb) { this.cb = cb; this.target = null; this.opts = null; }
      observe(target, opts) { this.target = target; this.opts = opts || {}; activeObservers.add(this); }
      disconnect() { activeObservers.delete(this); }
    },
    AudioContext: function () { forbiddenCalls.audioContext += 1; throw new Error('AudioContext forbidden in 2D mode'); },
    webkitAudioContext: function () { forbiddenCalls.audioContext += 1; throw new Error('webkitAudioContext forbidden in 2D mode'); },
    Map, Set, WeakMap, WeakSet, Array, Object, Number, String, Boolean, Math, RegExp, JSON, Error, TypeError, Promise,
  };
  win.window = win;
  win.globalThis = win;
  doc.defaultView = win;

  const advance = (ms) => {
    const end = now + ms;
    while (now < end) {
      let nextDue = end;
      for (const t of timers.values()) if (t.due < nextDue) nextDue = t.due;
      for (const iv of intervals.values()) if (iv.due < nextDue) nextDue = iv.due;
      now = nextDue;
      for (const [id, t] of [...timers.entries()]) {
        if (t.due <= now) { timers.delete(id); t.fn(); }
      }
      for (const [id, iv] of [...intervals.entries()]) {
        if (intervals.has(id) && iv.due <= now) { iv.due = now + iv.step; iv.fn(); }
      }
    }
  };

  const flushRaf = () => {
    const batch = [...rafs.entries()];
    rafs.clear();
    for (const [, fn] of batch) fn(now);
  };
  const triggerMutations = (target, records = []) => {
    for (const obs of [...activeObservers]) {
      if (obs.target === target) obs.cb(records, obs);
    }
  };
  const dispatchWinEvent = (type, init = {}) => {
    const ev = new MockEvent(type, init);
    ev.target = win;
    winBus.dispatch(type, ev, true);
    winBus.dispatch(type, ev, false);
    return ev;
  };

  for (const fp of LOAD_ORDER_2D) {
    vm.runInNewContext(fs.readFileSync(fp, 'utf8'), win, { filename: path.basename(fp) });
  }

  return {
    win, doc, convView, inputBox, textInput, triggerBtn,
    Event: MockEvent, MouseEvent: MockMouseEvent, PointerEvent: MockPointerEvent,
    timers, intervals, rafs, activeObservers, docListenerCount, winListenerCount, forbiddenCalls,
    advance, flushRaf, triggerMutations, dispatchWinEvent,
    getNow: () => now,
  };
}

function attachMockHost(win, triggerBtn, customOptions = null) {
  const defaultOptions = [
    { label: 'Gemini 4 Hydrogen (Low)', modelId: 'gemini-4-hydrogen-low' },
    { label: 'Gemini 4 Hydrogen (Medium)', modelId: 'gemini-4-hydrogen-medium' },
    { label: 'Gemini 4 Hydrogen (High)', modelId: 'gemini-4-hydrogen-high' },
    { label: 'Gemini 4 Hydrogen (Extra)', modelId: 'gemini-4-hydrogen-xhigh' },
    { label: 'Gemini 4 Carbon (Low)', modelId: 'gemini-4-carbon-low' },
    { label: 'Gemini 4 Carbon (Medium)', modelId: 'gemini-4-carbon-medium' },
    { label: 'Gemini 4 Carbon (High)', modelId: 'gemini-4-carbon-high' },
    { label: 'Gemini 4 Neon (Low)', modelId: 'gemini-4-neon-low' },
    { label: 'Gemini 4 Neon (Medium)', modelId: 'gemini-4-neon-medium' },
    { label: 'Gemini 4 Neon (High)', modelId: 'gemini-4-neon-high' },
    { label: 'Gemini 4 Neon (Extra)', modelId: 'gemini-4-neon-xhigh' },
    { label: 'Gemini 4 Argon (Low)', modelId: 'gemini-4-argon-low' },
    { label: 'Gemini 4 Argon (Medium)', modelId: 'gemini-4-argon-medium' },
    { label: 'Gemini 4 Argon (High)', modelId: 'gemini-4-argon-high' },
    { label: 'Orchestrator', modelId: 'orchestrator' },
    { label: 'Gemini 3.8 Flash', modelId: 'gemini-3.8-flash' },
    { label: 'Claude Opus 5.5 (High)', modelId: 'claude-opus-5.5-high' },
    { label: 'Claude Opus 5.5 (Medium)', modelId: 'claude-opus-5.5-medium' },
    { label: 'Claude Sonnet 5.5', modelId: 'claude-sonnet-5.5' },
    { label: 'GPT-OSS 120B', modelId: 'gpt-oss-120b' },
  ];
  const modelOptions = Array.isArray(customOptions) ? customOptions : defaultOptions;
  const commits = [];
  const plannerPicks = [];
  const setIsOpenCalls = [];
  const defaultSel = modelOptions.find((m) => m.modelId === 'gemini-4-carbon-high') || modelOptions[0] || null;
  const planners = customOptions
    ? modelOptions.filter((m) => /carbon|neon|argon|opus/i.test(m.label))
    : [defaultOptions[6], defaultOptions[9], defaultOptions[13], defaultOptions[16]];
  const host = {
    modelOptions,
    selectedModel: defaultSel,
    orchestratorPlanners: planners,
    orchestratorDefaultPlanner: planners[0] || null,
    setIsOpen(val) { setIsOpenCalls.push(Boolean(val)); },
    orchestratorPick: {
      model: planners[0] || null,
      select(val, opt) {
        plannerPicks.push(opt ? opt.label : String(val));
        host.orchestratorPick.model = opt;
      },
    },
    onSelectModel(opt) {
      commits.push(opt.label);
      host.selectedModel = opt;
      triggerBtn.textContent = opt.label;
    },
  };
  win.__agPeriodicMockHost = host;
  return { host, commits, plannerPicks, setIsOpenCalls };
}

test('Static Hygiene: <= 800 lines, <= 40 KB, UTF-8 no BOM, LF, 0 innerHTML, 0 :has(, pure ASCII CSS, 0 WebGL2/Audio', () => {
  assertFileHygiene([...NEW_SOURCE_FILES, __filename]);
  for (const fp of NEW_SOURCE_FILES) {
    const buf = fs.readFileSync(fp);
    const src = buf.toString('utf8');
    const lines = src.split(/\n/).length;
    assert.ok(lines <= 800, `${path.basename(fp)} exceeds 800 lines: ${lines}`);
    assert.ok(buf.length <= 40960, `${path.basename(fp)} exceeds 40,960 B: ${buf.length}`);
    assert.equal(/\.(?:innerHTML|outerHTML)\s*[+]?=|\.\s*insertAdjacentHTML\s*\(/.test(src), false, `${path.basename(fp)} must have 0 HTML sinks`);
    assert.equal(FORBIDDEN_TERM_RE.test(src), false, `${path.basename(fp)} must have 0 forbidden terms`);
    assert.equal(/\b(?:getContext\s*\(\s*['"]webgl2?['"]|AudioContext|webkitAudioContext)\b/.test(src), false, `${path.basename(fp)} must have 0 WebGL/AudioContext`);
  }
  const sb = createDomSandbox();
  assertCssHygiene(sb.win.__agPeriodic2dStyle.buildPicker2dCss(), 'periodic-2d-style CSS');
});

test('9-Locale I18N completeness: non-CJK 0 CJK chars, 0 standalone yue, legacy yue -> zh-CN', () => {
  const sb = createDomSandbox();
  const viewApi = sb.win.__agPeriodic2dView;
  assert.equal(viewApi.I18N_PACKS.yue, undefined, 'Must not declare standalone yue dictionary');
  assert.equal(viewApi.normalizePeriodicLang('yue'), 'zh-CN');
  assert.equal(viewApi.normalizePeriodicLang('zh-yue'), 'zh-CN');
  assert.equal(viewApi.normalizePeriodicLang('tr-TR'), 'tr');

  const enKeys = Object.keys(viewApi.I18N_PACKS.en);
  for (const loc of CANONICAL_9_LOCALES) {
    const pack = viewApi.I18N_PACKS[loc];
    assert.ok(pack, `Missing locale pack: ${loc}`);
    for (const k of enKeys) {
      const val = pack[k];
      assert.ok(val !== undefined, `Missing key ${k} in ${loc}`);
      if (k !== 'grpPre' && k !== 'grpSuf') assert.ok(val !== '', `Empty key ${k} in ${loc}`);
      if (NON_CJK_LOCALES.includes(loc)) {
        const serialized = typeof val === 'string' ? val : JSON.stringify(val);
        assert.equal(CJK_RE.test(serialized), false, `CJK char leaked into ${loc}.${k}: ${serialized}`);
      }
    }
  }
});

test('90-slot 118-element rendering, 4 themes x 5 accents, linear cursor rail, 0 WebGL2 / 0 AudioContext / 0 canvas', () => {
  const sb = createDomSandbox();
  attachMockHost(sb.win, sb.triggerBtn);
  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  assert.equal(ctrl.open(sb.triggerBtn), true);

  const rootEl = sb.doc.getElementById('ag-prism-periodic-picker-root');
  assert.ok(rootEl);
  assert.equal(sb.doc.getElementById('ag-prism-periodic-picker-css') !== null, true);

  const cells = rootEl.querySelectorAll('.ag-pp2d-cell');
  assert.equal(cells.length, 90, 'Must render all 90 main periodic table slots covering 118 elements');
  assert.equal(rootEl.querySelector('[data-z="57"]').querySelector('.ag-pp2d-num').textContent, '57-71');
  assert.equal(rootEl.querySelector('[data-z="89"]').querySelector('.ag-pp2d-num').textContent, '89-103');
  assert.equal(rootEl.querySelector('[data-z="118"]').querySelector('.ag-pp2d-sym').textContent, 'Og');

  const availCells = rootEl.querySelectorAll('.ag-pp2d-cell[data-available="1"]');
  assert.equal(availCells.length, 4);
  assert.equal(rootEl.querySelectorAll('.ag-pp2d-cell.is-blind').length, 86);
  const effortBar = rootEl.querySelector('[data-testid="ag-pp-effort-bar"]');
  assert.ok(effortBar.querySelector('.ag-pp2d-effort-cursor'), 'Linear sliding cursor must exist inside effort rail');
  assert.ok(sb.rafs.size <= 1, 'open() must coalesce cursor positioning into at most 1 single-shot rAF');
  sb.flushRaf();
  assert.equal(effortBar.getAttribute('data-cursor-ready'), '1', 'Linear cursor must measure and position on active tier on first rAF');
  assert.equal(sb.rafs.size, 0, 'Must run 0 continuous rAF loops after single-shot cursor flush');

  const themes = [
    { theme: 'dark', palette: 'obsidian', lightPreset: 'crystal', kit: 'obsidian-dark' },
    { theme: 'dark', palette: 'warm', lightPreset: 'crystal', kit: 'warm-dark' },
    { theme: 'light', palette: 'obsidian', lightPreset: 'crystal', kit: 'crystal-light' },
    { theme: 'light', palette: 'obsidian', lightPreset: 'alabaster', kit: 'alabaster-light' },
  ];
  const accents = ['follow', 'cobalt', 'iris', 'amber', 'mono'];
  for (const t of themes) {
    sb.doc.documentElement.setAttribute('data-ag-cs-theme', t.theme);
    sb.doc.documentElement.setAttribute('data-ag-cs-palette', t.palette);
    sb.doc.documentElement.setAttribute('data-ag-cs-light-preset', t.lightPreset);
    for (const acc of accents) {
      sb.doc.documentElement.setAttribute('data-ag-cs-accent', acc);
      assert.equal(rootEl.getAttribute('data-kit'), t.kit);
      assert.equal(rootEl.getAttribute('data-accent'), acc);
      assert.equal(rootEl.getAttribute('data-mono'), acc === 'mono' ? '1' : '0');
    }
  }

  assert.equal(sb.forbiddenCalls.webgl2, 0);
  assert.equal(sb.forbiddenCalls.audioContext, 0);
  assert.equal(sb.forbiddenCalls.canvasCreated, 0);
  assert.equal(sb.rafs.size, 0, 'Must run 0 continuous rAF loops');
  ctrl.destroy();
});

test('Never-show-missing-models rule: unavailable AUX/#0 ORCH hidden, missing Google elements revert to blind, empty host renders 0 fake models', () => {
  const sb = createDomSandbox({ lang: 'zh-CN' });
  const partialOpts = [
    { label: 'Gemini 4 Carbon (High)', modelId: 'gemini-4-carbon-high' },
    { label: 'Gemini 4 Carbon (Medium)', modelId: 'gemini-4-carbon-medium' },
    { label: 'Gemini 4 Neon (High)', modelId: 'gemini-4-neon-high' },
    { label: 'Claude Opus 5.5 (High)', modelId: 'claude-opus-5.5-high' },
    { label: 'Claude Opus 5.5 (Medium)', modelId: 'claude-opus-5.5-medium' },
  ];
  attachMockHost(sb.win, sb.triggerBtn, partialOpts);
  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  ctrl.open(sb.triggerBtn);

  const rootEl = sb.doc.getElementById('ag-prism-periodic-picker-root');
  /* Only 6C & 10Ne available; missing 1H & 18Ar strictly revert to blind chemical elements */
  assert.equal(rootEl.querySelectorAll('.ag-pp2d-cell[data-available="1"]').length, 2);
  assert.equal(rootEl.querySelector('[data-z="1"]').classList.contains('is-blind'), true);
  assert.equal(rootEl.querySelector('[data-z="18"]').classList.contains('is-blind'), true);
  assert.equal(rootEl.querySelector('[data-z="6"]').getAttribute('data-available'), '1');
  assert.equal(rootEl.querySelector('[data-z="10"]').getAttribute('data-available'), '1');

  /* Missing #0 ORCH, FL, SN, GP are completely hidden (0 DOM buttons rendered) */
  const auxBtns = rootEl.querySelectorAll('.ag-pp2d-aux-btn');
  assert.equal(auxBtns.length, 1, 'Only live claude-opus AUX should be rendered');
  assert.equal(auxBtns[0].getAttribute('data-aux-id'), 'claude-opus');
  assert.equal(rootEl.querySelector('[data-aux-id="orchestrator"]'), null);
  assert.equal(rootEl.querySelector('[data-aux-id="flash"]'), null);
  assert.equal(rootEl.querySelector('[data-aux-id="claude-sonnet"]'), null);
  assert.equal(rootEl.querySelector('[data-aux-id="gpt-oss"]'), null);

  /* Selecting AUX dims ALL Google crystals so only 1 highlight exists across entire picker */
  auxBtns[0].click();
  assert.equal(ctrl.isOpen(), true);
  assert.equal(rootEl.querySelectorAll('.ag-pp2d-cell.is-selected').length, 0, 'All main crystals must dim when an AUX model is selected');
  assert.equal(rootEl.querySelector('[data-aux-id="claude-opus"]').classList.contains('is-selected'), true);
  ctrl.destroy();

  /* Empty host modelOptions must render 0 available elements and 0 fake/demo AUX models */
  const sbEmpty = createDomSandbox({ lang: 'en' });
  attachMockHost(sbEmpty.win, sbEmpty.triggerBtn, []);
  const ctrlEmpty = sbEmpty.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sbEmpty.win, doc: sbEmpty.doc, mode: 'on' });
  ctrlEmpty.open(sbEmpty.triggerBtn);
  const emptyRoot = sbEmpty.doc.getElementById('ag-prism-periodic-picker-root');
  assert.equal(emptyRoot.querySelectorAll('.ag-pp2d-cell[data-available="1"]').length, 0);
  assert.equal(emptyRoot.querySelectorAll('.ag-pp2d-aux-btn').length, 0, 'Must never render synthetic demo AUX models when host list is empty');
  assert.ok(emptyRoot.querySelector('[data-testid="ag-pp-well-sub"]').textContent.includes('No live models'));
  ctrlEmpty.destroy();
});

test('Click-to-switch keeps open, single-tier AUX gentle note, blind element easter egg (ZH/EN) & #0 ORCH gentle hover hints', () => {
  const sb = createDomSandbox({ lang: 'zh-CN' });
  const { commits } = attachMockHost(sb.win, sb.triggerBtn);
  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  ctrl.open(sb.triggerBtn);

  const rootEl = sb.doc.getElementById('ag-prism-periodic-picker-root');
  const titleEl = rootEl.querySelector('[data-testid="ag-pp-well-title"]');
  const subEl = rootEl.querySelector('[data-testid="ag-pp-well-sub"]');
  const effortBar = rootEl.querySelector('[data-testid="ag-pp-effort-bar"]');
  const effortNote = rootEl.querySelector('[data-testid="ag-pp-effort-note"]');

  /* Click 10Ne -> commits immediately AND stays open */
  const neBtn = rootEl.querySelector('[data-z="10"]');
  neBtn.click();
  assert.equal(ctrl.isOpen(), true, 'Panel must stay open after switching model');
  assert.ok(commits[commits.length - 1].includes('Neon'));

  /* Switch Thinking tier to Extra while staying open */
  const extraBtn = rootEl.querySelector('[data-ag-pp-effort="xhigh"]');
  assert.ok(extraBtn);
  extraBtn.click();
  assert.equal(ctrl.isOpen(), true);
  assert.equal(commits[commits.length - 1], 'Gemini 4 Neon (Extra)');

  /* Hover single-tier AUX (Sonnet) -> hides tier rail & shows gentle unsupported-tier note */
  const sonnetBtn = rootEl.querySelector('[data-aux-id="claude-sonnet"]');
  sonnetBtn.dispatchEvent(new sb.PointerEvent('pointerenter', { bubbles: false }));
  assert.equal(effortBar.hidden, true, 'Single-tier AUX must hide multi-tier cursor bar');
  assert.equal(effortNote.hidden, false);
  assert.ok(effortNote.textContent.includes('自适应推理'));

  /* Hover blind element 79Au in zh-CN -> pure 2-line scientific easter egg (never mentions non-existent models) */
  const auBtn = rootEl.querySelector('[data-z="79"]');
  auBtn.dispatchEvent(new sb.PointerEvent('pointerenter', { bubbles: false }));
  assert.ok(titleEl.textContent.includes('79') && titleEl.textContent.includes('Au') && titleEl.textContent.includes('金') && titleEl.textContent.includes('Gold'));
  assert.ok(subEl.textContent.includes('196.97') && subEl.textContent.includes('11') && subEl.textContent.includes('过渡金属'));
  assert.equal(effortBar.hidden, true, 'Blind element hover must hide thinking tier bar');
  assert.equal(effortNote.hidden, true, 'Blind element hover must hide third-line note and never mention missing models');

  /* Pointer leave restores current active model 10Ne */
  rootEl.querySelector('.ag-pp2d-grid').dispatchEvent(new sb.PointerEvent('pointerleave', { bubbles: false }));
  assert.ok(titleEl.textContent.includes('10Ne'));

  /* Latch #0 ORCH -> locks 1H & FL, hovering locked element shows gentle guidance */
  rootEl.querySelector('[data-aux-id="orchestrator"]').click();
  assert.equal(ctrl.getStatus().orchLatched, true);
  const hCell = rootEl.querySelector('[data-z="1"]');
  const flashBtn = rootEl.querySelector('[data-aux-id="flash"]');
  assert.equal(hCell.classList.contains('is-orch-locked'), true);
  assert.equal(flashBtn.classList.contains('is-orch-locked'), true);

  hCell.dispatchEvent(new sb.PointerEvent('pointerenter', { bubbles: false }));
  assert.ok(effortNote.textContent.includes('#0'), `Expected #0 ORCH gentle hint on locked 1H, got: ${effortNote.textContent}`);
  flashBtn.dispatchEvent(new sb.PointerEvent('pointerenter', { bubbles: false }));
  assert.ok(effortNote.textContent.includes('#0'), `Expected #0 ORCH gentle hint on locked Flash, got: ${effortNote.textContent}`);

  /* Clicking locked 1H must not switch */
  const commitsBefore = commits.length;
  hCell.click();
  assert.equal(commits.length, commitsBefore);

  /* Unlatch #0 ORCH and re-click active element closes cleanly */
  rootEl.querySelector('[data-aux-id="orchestrator"]').click();
  assert.equal(ctrl.getStatus().orchLatched, false);
  neBtn.click();
  assert.equal(ctrl.isOpen(), false);
  ctrl.destroy();
});

test('Native click replay strictly dispatches Event instances (rejects plain objects), releasedInsideBtn drift tolerance, setIsOpen(true) fallback, silent collapse on composer click without eating keystrokes & 0-leak destroy', async () => {
  const sb = createDomSandbox({ lang: 'en' });
  const { setIsOpenCalls } = attachMockHost(sb.win, sb.triggerBtn);

  /* Verify our mock dispatchEvent genuinely rejects plain objects like real Chromium */
  assert.throws(() => sb.triggerBtn.dispatchEvent({ type: 'click' }), TypeError);

  /* Stub handoff via __agPeriodicPendingOpen */
  sb.win.__agPeriodicPendingOpen = {
    trigger: sb.triggerBtn,
    pointerDownAt: sb.getNow() - 320,
    autoOpen: true,
    releasedEarly: false,
  };
  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  assert.equal(ctrl.isOpen(), true, 'Must consume pending open from periodic-picker-stub');

  /* Non-modal typing while open: keys in textarea are never hijacked */
  sb.textInput.focus();
  for (const key of ['f', 'r', ' ', 'Enter']) {
    const ev = sb.doc.dispatchDocEvent('keydown', { key, target: sb.textInput });
    assert.equal(ev.defaultPrevented, false, `Key "${key}" in input must not be hijacked`);
  }

  /* Clicking composer textarea silently collapses picker with 0 preventDefault / 0 stopPropagation (zero swallowed first char) */
  const tapInputEv = new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 200, clientY: 660 });
  sb.textInput.dispatchEvent(tapInputEv);
  assert.equal(tapInputEv.defaultPrevented, false, 'Clicking composer input must NOT call preventDefault');
  assert.equal(tapInputEv.propagationStopped, false, 'Clicking composer input must NOT stopPropagation');
  assert.equal(ctrl.isOpen(), false, 'Clicking composer input must silently collapse open 2D picker');

  /* Clicking outside whitespace also silently collapses without intercepting event */
  ctrl.open(sb.triggerBtn);
  assert.equal(ctrl.isOpen(), true);
  const tapOutsideEv = new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 12, clientY: 12 });
  sb.convView.dispatchEvent(tapOutsideEv);
  assert.equal(tapOutsideEv.defaultPrevented, false);
  assert.equal(ctrl.isOpen(), false, 'Clicking outside whitespace must silently collapse open 2D picker');

  /* Esc closes cleanly */
  ctrl.open(sb.triggerBtn);
  const escEv = sb.doc.dispatchDocEvent('keydown', { key: 'Escape', target: sb.doc.body });
  assert.equal(escEv.defaultPrevented, true);
  assert.equal(ctrl.isOpen(), false);

  /* Unified whole-trigger interaction: short tap on left micro-badge must NOT instant-open 2D picker; 420ms long-press toggles it */
  const badge = sb.triggerBtn.querySelector('.ag-pp-mini-keycap');
  assert.ok(badge, 'Left micro-badge must be mounted inside model trigger');
  badge.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 110, clientY: 690 }));
  sb.advance(50);
  badge.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 110, clientY: 690 }));
  assert.equal(ctrl.isOpen(), false, 'Short tap on left micro-badge must NOT open 2D picker (unified click -> native dropdown)');
  await Promise.resolve();
  badge.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 110, clientY: 690 }));
  sb.advance(430);
  assert.equal(ctrl.isOpen(), true, '420ms long-press on trigger/badge must open 2D picker');
  sb.doc.dispatchDocEvent('pointerup', { button: 0, target: badge });
  badge.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 110, clientY: 690 }));
  sb.advance(430);
  assert.equal(ctrl.isOpen(), false, '420ms long-press while open must close 2D picker');
  sb.doc.dispatchDocEvent('pointerup', { button: 0, target: badge });

  /* Short click on trigger text: dispatches real PointerEvent/MouseEvent instances + microtask setIsOpen(true) fallback */
  setIsOpenCalls.length = 0;
  const replayedEvents = [];
  for (const evType of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
    sb.triggerBtn.addEventListener(evType, (e) => { replayedEvents.push(e); });
  }
  sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 140, clientY: 690 }));
  sb.advance(60);
  sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 140, clientY: 690 }));
  assert.equal(ctrl.isOpen(), false);
  assert.deepEqual(replayedEvents.map((e) => e.type), ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']);
  for (const ev of replayedEvents) {
    assert.ok(ev instanceof sb.Event, `Replayed ${ev.type} must be a real Event instance`);
    if (ev.type.startsWith('pointer')) assert.ok(ev instanceof sb.PointerEvent, `Replayed ${ev.type} must be PointerEvent`);
    else assert.ok(ev instanceof sb.MouseEvent, `Replayed ${ev.type} must be MouseEvent`);
  }
  await Promise.resolve();
  assert.deepEqual(setIsOpenCalls, [true], 'Must invoke ctxFallback.setIsOpen(true) in microtask when native menu stayed closed');

  /* Slight pointer drift (>12px) still replays when released inside triggerBtn (releasedInsideBtn tolerance) */
  replayedEvents.length = 0;
  setIsOpenCalls.length = 0;
  sb.triggerBtn.setAttribute('aria-expanded', 'true'); /* Simulate native menu already open -> no spurious setIsOpen(true) */
  sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 120, clientY: 690 }));
  sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointermove', { bubbles: true, cancelable: true, button: 0, clientX: 145, clientY: 690 }));
  sb.advance(40);
  sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 145, clientY: 690 }));
  assert.equal(replayedEvents.filter((e) => e.type === 'click').length, 1, 'Drifted short click released inside triggerBtn must still replay');
  await Promise.resolve();
  assert.deepEqual(setIsOpenCalls, [], 'When native menu was already open (wasNativeMenuOpen), must not force setIsOpen(true)');
  sb.triggerBtn.removeAttribute('aria-expanded');

  /* Long press 420ms spawns hold ring at 110ms and opens at 420ms */
  sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 140, clientY: 690 }));
  sb.advance(140);
  assert.ok(sb.doc.querySelector('.ag-pp-hold-ring'), 'Hold ring must appear after 110ms');
  sb.advance(300);
  assert.equal(ctrl.isOpen(), true, 'Long press 420ms must open 2D picker');
  assert.equal(sb.doc.querySelector('.ag-pp-hold-ring'), null, 'Hold ring must clean up upon open');
  sb.doc.dispatchDocEvent('pointerup', { button: 0, target: sb.triggerBtn });

  /* Round lock guard auto-closes when trigger becomes disabled */
  sb.triggerBtn.setAttribute('disabled', 'true');
  sb.advance(320);
  assert.equal(ctrl.isOpen(), false, 'Locked model trigger must auto-close open picker');
  sb.triggerBtn.removeAttribute('disabled');

  /* Symmetric destroy() leaves 0 DOM, 0 CSS, 0 listeners, 0 timers, 0 observers */
  ctrl.open(sb.triggerBtn);
  assert.equal(ctrl.isOpen(), true);
  ctrl.destroy();
  assert.equal(ctrl.getStatus().status, 'destroyed');
  assert.equal(sb.doc.getElementById('ag-prism-periodic-picker-root'), null);
  assert.equal(sb.doc.getElementById('ag-prism-periodic-picker-css'), null);
  assert.equal(sb.doc.querySelector('.ag-pp-mini-keycap'), null);
  assert.equal(sb.doc.documentElement.hasAttribute('data-ag-prism-periodic-picker'), false);
  assert.equal(sb.docListenerCount.active, 0, 'Must remove all document listeners');
  assert.equal(sb.winListenerCount.active, 0, 'Must remove all window listeners');
  assert.equal(sb.timers.size, 0, 'Must clear all timers');
  assert.equal(sb.intervals.size, 0, 'Must clear all intervals');
  assert.equal(sb.activeObservers.size, 0, 'Must disconnect all observers');
});

test('4-Tier motion linkage (off/subtle/standard/ultra), perf-mode cap, prefers-reduced-motion & ignore-rm live hot-update, ultra spotlight/neighbors/ripple cleanup & 0-rAF idle', () => {
  const sb = createDomSandbox({ lang: 'zh-CN' });
  attachMockHost(sb.win, sb.triggerBtn);
  sb.doc.documentElement.setAttribute('data-ag-cs-motion', 'ultra');
  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  ctrl.open(sb.triggerBtn);

  const rootEl = sb.doc.getElementById('ag-prism-periodic-picker-root');
  assert.equal(rootEl.getAttribute('data-motion'), 'ultra');
  assert.equal(rootEl.getAttribute('data-enter'), '1', 'Ultra open must arm enter veil/stagger');
  sb.advance(280);
  assert.equal(rootEl.hasAttribute('data-enter'), false, 'Enter veil must settle and clear within 260ms');

  /* Ultra hover on 44Ru (row 5, col 8) illuminates 4 orthogonal (data-near="1") + 4 diagonal (data-near="2") blind neighbors */
  const ruCell = rootEl.querySelector('[data-z="44"]');
  const gridEl = rootEl.querySelector('.ag-pp2d-grid');
  ruCell.dispatchEvent(new sb.PointerEvent('pointerenter', { bubbles: false, clientX: 180, clientY: 700 }));
  assert.equal(rootEl.querySelectorAll('.ag-pp2d-cell[data-near="1"]').length, 4);
  assert.equal(rootEl.querySelectorAll('.ag-pp2d-cell[data-near="2"]').length, 4);

  /* Pointer move coalesces spotlight into a single rAF that stops immediately once flushed */
  gridEl.dispatchEvent(new sb.PointerEvent('pointerenter', { bubbles: false, clientX: 180, clientY: 700 }));
  gridEl.dispatchEvent(new sb.PointerEvent('pointermove', { bubbles: false, clientX: 192, clientY: 702 }));
  assert.equal(sb.rafs.size, 1, 'Spotlight move must coalesce into at most 1 pending rAF');
  for (const [id, fn] of [...sb.rafs.entries()]) { sb.rafs.delete(id); fn(sb.getNow()); }
  assert.equal(sb.rafs.size, 0, 'Spotlight rAF must NOT reschedule itself when mouse stops (0fps idle)');
  const spotEl = rootEl.querySelector('.ag-pp2d-spot');
  assert.equal(spotEl.style['--p2-spot-op'], '1');

  /* Leave grid clears neighbors & hides spotlight immediately */
  gridEl.dispatchEvent(new sb.PointerEvent('pointerleave', { bubbles: false }));
  assert.equal(rootEl.querySelectorAll('.ag-pp2d-cell[data-near]').length, 0);
  assert.equal(spotEl.style['--p2-spot-op'], '0');

  /* Clicking 10Ne in ultra triggers ripple + sheen + top beam + well swap, all auto-cleaned <= 350ms */
  const neCell = rootEl.querySelector('[data-z="10"]');
  neCell.click();
  assert.ok(neCell.querySelector('.ag-pp2d-ripple'), 'Ultra switch must spawn single-shot monochrome ripple');
  assert.equal(neCell.classList.contains('is-sheen'), true);
  assert.equal(neCell.classList.contains('is-press'), true);
  assert.equal(rootEl.getAttribute('data-active-z'), '10');
  sb.advance(360);
  sb.flushRaf();
  assert.equal(neCell.querySelector('.ag-pp2d-ripple'), null, 'Ripple DOM must clean up after <= 330ms');
  assert.equal(neCell.classList.contains('is-sheen'), false);
  assert.equal(neCell.classList.contains('is-press'), false);
  assert.equal(sb.rafs.size, 0);

  /* Live hot-update: performance/eco caps ultra -> subtle and clears ultra FX */
  ruCell.dispatchEvent(new sb.PointerEvent('pointerenter', { bubbles: false }));
  assert.equal(rootEl.querySelectorAll('.ag-pp2d-cell[data-near]').length, 8);
  sb.doc.documentElement.setAttribute('data-ag-cs-perf-mode', 'performance');
  assert.equal(rootEl.getAttribute('data-motion'), 'subtle');
  assert.equal(rootEl.querySelectorAll('.ag-pp2d-cell[data-near]').length, 0, 'Downgrading from ultra must clear neighbor halos');
  sb.doc.documentElement.setAttribute('data-ag-cs-perf-mode', 'eco');
  assert.equal(rootEl.getAttribute('data-motion'), 'subtle');
  sb.doc.documentElement.setAttribute('data-ag-cs-perf-mode', 'balanced');
  assert.equal(rootEl.getAttribute('data-motion'), 'ultra');

  /* System prefers-reduced-motion forces off unless data-ag-cs-ignore-rm="1" */
  sb.win.setReducedMotion(true);
  assert.equal(rootEl.getAttribute('data-motion'), 'off');
  sb.doc.documentElement.setAttribute('data-ag-cs-ignore-rm', '1');
  assert.equal(rootEl.getAttribute('data-motion'), 'ultra');
  sb.doc.documentElement.removeAttribute('data-ag-cs-ignore-rm');
  assert.equal(rootEl.getAttribute('data-motion'), 'off');
  sb.win.setReducedMotion(false);

  /* Direct motion attribute transitions: standard -> subtle -> off */
  sb.doc.documentElement.setAttribute('data-ag-cs-motion', 'standard');
  assert.equal(rootEl.getAttribute('data-motion'), 'standard');
  sb.doc.documentElement.setAttribute('data-ag-cs-motion', 'subtle');
  assert.equal(rootEl.getAttribute('data-motion'), 'subtle');
  rootEl.querySelector('[data-z="6"]').click();
  assert.equal(rootEl.querySelector('.ag-pp2d-ripple'), null, 'Subtle tier must never spawn ripples');
  sb.doc.documentElement.setAttribute('data-ag-cs-motion', 'off');
  assert.equal(rootEl.getAttribute('data-motion'), 'off');

  ctrl.destroy();
  assert.equal(sb.timers.size, 0);
  assert.equal(sb.rafs.size, 0);
  assert.equal(sb.win._rmListeners.size, 0, 'Must clean up matchMedia change listener on destroy');
});

test('Cold-start zero-prewarm first click on trigger text: mid-click handoff never swallows mousedown, auto-opens native dropdown & .ces-ag-section, and never dismisses already-opened native menu', async () => {
  /* Scenario A: Stub receives pointerdown -> full 2D loads BEFORE mousedown -> mousedown & click pass straight through */
  {
    const sb = createDomSandbox({ lang: 'zh-CN' });
    const { setIsOpenCalls } = attachMockHost(sb.win, sb.triggerBtn);
    const stubSrc = fs.readFileSync(path.join(PP_DIR, 'periodic-picker-stub.js'), 'utf8');
    const rpcLog = [];
    sb.win.__agPrismSetting = (p) => rpcLog.push(p);
    delete sb.win.__agPeriodicFullLoaded;
    delete sb.win.__agPrismPeriodicPicker;
    vm.runInNewContext(stubSrc, sb.win, { filename: 'periodic-picker-stub.js' });
    const stub = sb.win.__agPrismPeriodicStubFactory.mountPeriodicPickerStub({ root: sb.win, doc: sb.doc });
    assert.equal(stub.getStatus().status, 'stub');

    const nativeHits = [];
    sb.triggerBtn.addEventListener('mousedown', (e) => nativeHits.push({ type: e.type, prevented: e.defaultPrevented }));
    sb.triggerBtn.addEventListener('click', (e) => {
      nativeHits.push({ type: e.type, prevented: e.defaultPrevented });
      /* Host opens native model-selector-panel with effort slider .ces-ag-section */
      const panel = sb.doc.createElement('div');
      panel.setAttribute('data-testid', 'model-selector-panel');
      const slider = sb.doc.createElement('div');
      slider.className = 'ces-ag-section';
      panel.appendChild(slider);
      sb.doc.body.appendChild(panel);
    });

    /* User clicks text area (not mini badge) on cold start */
    sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 165, clientY: 690 }));
    assert.ok(rpcLog.some((x) => x.includes('request-periodic-picker')), 'Cold-start click must still request full 2D load');

    /* Full 2D bundle lands mid-click right before mousedown! */
    stub.destroy(true);
    const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });

    const mdEv = new sb.MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0, clientX: 165, clientY: 690 });
    sb.triggerBtn.dispatchEvent(mdEv);
    assert.equal(mdEv.defaultPrevented, false, 'Mid-click cold-start handoff must NEVER swallow native mousedown');
    assert.equal(mdEv.propagationStopped, false, 'Mid-click cold-start handoff must NEVER stopPropagation on native mousedown');

    sb.advance(55);
    sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 165, clientY: 690 }));
    sb.triggerBtn.dispatchEvent(new sb.MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0, clientX: 165, clientY: 690 }));
    sb.triggerBtn.dispatchEvent(new sb.MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: 165, clientY: 690 }));
    sb.advance(60);
    await Promise.resolve();

    assert.equal(ctrl.isOpen(), false, 'Short click on text area must not open 2D picker');
    assert.deepEqual(nativeHits.map((h) => h.type), ['mousedown', 'click'], 'Native mousedown + click must pass through intact');
    const nativePanel = sb.doc.querySelector('[data-testid="model-selector-panel"]');
    assert.ok(nativePanel && nativePanel.querySelector('.ces-ag-section'), 'Native panel and .ces-ag-section effort slider must be open');
    assert.deepEqual(setIsOpenCalls, [], 'Must not double-toggle when native panel already opened');
    ctrl.destroy();
  }

  /* Scenario B: Mid-click handoff where host lost native click -> 85ms fallback replays Event + setIsOpen(true) (never prematurely at 40ms) */
  {
    const sb = createDomSandbox({ lang: 'en' });
    const { setIsOpenCalls } = attachMockHost(sb.win, sb.triggerBtn);
    sb.win.__agPeriodicPendingOpen = { trigger: sb.triggerBtn, pointerDownAt: sb.getNow() - 20, autoOpen: true, releasedEarly: false };
    const replayedTypes = [];
    sb.triggerBtn.addEventListener('click', (e) => replayedTypes.push(e.type));
    const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });

    sb.advance(45);
    sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 170, clientY: 690 }));
    sb.advance(40);
    assert.equal(replayedTypes.length, 0, 'Must wait full 85ms guard before fallback to avoid double-toggling slow React 19 Portal');
    sb.advance(50);
    await Promise.resolve();

    assert.equal(ctrl.isOpen(), false, 'Cold-start short click must never open 2D picker');
    assert.equal(replayedTypes.includes('click'), true, '85ms fallback must replay real click Event when native menu did not open');
    assert.deepEqual(setIsOpenCalls, [true], 'Must invoke setIsOpen(true) fallback to guarantee native dropdown + effort slider opens');
    ctrl.destroy();
  }

  /* Scenario B2: Slow-frame React 19 Portal opens at 55ms -> 85ms fallback sees menu open and skips replay (0 double-close) */
  {
    const sb = createDomSandbox({ lang: 'en' });
    const { setIsOpenCalls } = attachMockHost(sb.win, sb.triggerBtn);
    sb.win.__agPeriodicPendingOpen = { trigger: sb.triggerBtn, pointerDownAt: sb.getNow() - 20, autoOpen: true, releasedEarly: false };
    const replayedTypes = [];
    sb.triggerBtn.addEventListener('click', (e) => replayedTypes.push(e.type));
    const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });

    sb.advance(45);
    sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 170, clientY: 690 }));
    sb.advance(55);
    sb.triggerBtn.setAttribute('aria-expanded', 'true');
    sb.advance(40);
    await Promise.resolve();

    assert.equal(ctrl.isOpen(), false);
    assert.deepEqual(replayedTypes, [], 'Must NOT replay click when slow-frame native menu opened before 85ms');
    assert.deepEqual(setIsOpenCalls, [], 'Must NOT call setIsOpen when native menu already opened');
    ctrl.destroy();
  }

  /* Scenario C: Cold-start short click finishes BEFORE full 2D loads (releasedEarly=true) -> keeps native menu untouched */
  {
    const sb = createDomSandbox({ lang: 'en' });
    const { setIsOpenCalls } = attachMockHost(sb.win, sb.triggerBtn);
    sb.triggerBtn.setAttribute('aria-expanded', 'true');
    sb.win.__agPeriodicPendingOpen = { trigger: sb.triggerBtn, pointerDownAt: sb.getNow() - 90, releasedAt: sb.getNow() - 35, autoOpen: false, releasedEarly: true };
    const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
    sb.advance(300);
    assert.equal(ctrl.isOpen(), false);
    assert.deepEqual(setIsOpenCalls, [], 'Must not disturb native menu opened during stub phase');
    ctrl.destroy();
  }
});

test('Phase 2 v4: zero low-power badge/copy across 9 locales, top prism reflection contract, 0fr<->1fr paired drawer timings, mid-close revive anti-race & 420/560 narrow tiers', () => {
  const LOW_POWER_RE = /低功耗|low-power|省電力|저전력|bajo consumo|basse conso|energiespar|dusuk guc/i;
  const sb = createDomSandbox({ lang: 'zh-CN', width: 1024, height: 800 });
  const rimSyncs = [];
  sb.win.__agPrismRimSync = () => rimSyncs.push(sb.getNow());
  attachMockHost(sb.win, sb.triggerBtn);

  /* 1) 9-locale I18N must contain 0 low-power wording & no modePill field */
  const viewApi = sb.win.__agPeriodic2dView;
  for (const loc of CANONICAL_9_LOCALES) {
    const pack = viewApi.I18N_PACKS[loc];
    assert.equal(pack.modePill, undefined, `${loc} must not expose legacy modePill`);
    assert.equal(LOW_POWER_RE.test(JSON.stringify(pack)), false, `Low-power wording leaked in ${loc}`);
  }

  /* 2) CSS removes legacy mode-pill/top-beam/0fr-reflow and mounts independent ::before frosted glass compositor layer */
  const css = sb.win.__agPeriodic2dStyle.buildPicker2dCss();
  assert.equal(css.includes('mode-pill'), false, 'Legacy .ag-pp2d-mode-pill CSS must be removed');
  assert.equal(css.includes('shell::after'), false, 'Legacy top sweep beam shell::after must be removed');
  assert.equal(css.includes('agPp2dBeam'), false, 'Legacy top beam keyframes must be removed');
  assert.equal(css.includes('grid-template-rows:0fr'), false, 'Legacy 0fr layout reflow transition must be eliminated');
  assert.equal(css.includes('grid-template-rows:1fr'), false, 'Legacy 1fr layout reflow transition must be eliminated');
  for (const token of [
    '.ag-pp2d-shell::before{',
    'backdrop-filter:blur(20px) saturate(145%)',
    'transform:translateZ(0)',
    'contain:layout style paint',
    '--p2-open-dur:130ms;--p2-close-dur:110ms',
    '--p2-open-dur:190ms;--p2-close-dur:165ms',
    '--p2-open-dur:230ms;--p2-close-dur:200ms',
    'cubic-bezier(0.22,1,0.36,1)',
    'cubic-bezier(0.4,0,0.2,1)',
  ]) {
    assert.equal(css.includes(token), true, `Missing v5 compositor frosted glass CSS token: ${token}`);
  }

  /* 3) Open mounts drawer + top prism reflection contract, removes bottom-right mode pill */
  sb.doc.documentElement.setAttribute('data-ag-cs-motion', 'ultra');
  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  assert.equal(ctrl.open(sb.triggerBtn), true);
  assert.ok(rimSyncs.length >= 1, 'Opening 2D picker must notify __agPrismRimSync');

  const rootEl = sb.doc.getElementById('ag-prism-periodic-picker-root');
  const drawerEl = rootEl.querySelector('.ag-pp2d-drawer');
  const shellEl = rootEl.querySelector('.ag-pp2d-shell');
  assert.ok(drawerEl && shellEl && drawerEl.contains(shellEl), 'Must wrap shell inside .ag-pp2d-drawer for 0fr<->1fr collapse');
  assert.equal(rootEl.querySelector('.ag-pp2d-mode-pill'), null, 'Bottom-right low-power mode pill must be removed');
  const metaEl = rootEl.querySelector('.ag-pp2d-aux-meta');
  assert.equal(metaEl.children.length, 1, 'Bottom-right aux-meta must contain only the minimalist close button');
  assert.equal(metaEl.children[0].getAttribute('data-testid'), 'ag-pp-close-btn');
  assert.equal(shellEl.getAttribute('data-ag-cs-prism-box'), '1');
  assert.equal(shellEl.getAttribute('data-ag-cs-prism-reflect'), 'top');
  assert.equal(sb.forbiddenCalls.canvasCreated, 0, '2D picker itself must create 0 Canvas nodes');

  /* 4) Closing starts graceful drawer retract & removes data-ag-cs-prism-box immediately to prevent ghost rim */
  const syncBeforeClose = rimSyncs.length;
  ctrl.close();
  assert.equal(ctrl.isOpen(), false);
  assert.equal(rootEl.getAttribute('data-closing'), '1');
  assert.equal(rootEl.getAttribute('data-open'), '0');
  assert.equal(shellEl.hasAttribute('data-ag-cs-prism-box'), false, 'Closing must strip data-ag-cs-prism-box immediately');
  assert.ok(rimSyncs.length > syncBeforeClose, 'Closing must notify __agPrismRimSync to clear rim');

  /* 5) Mid-close anti-race revive: reopening 90ms into 200ms ultra retract reuses SAME rootEl with 0 flicker / 0 duplicate DOM */
  sb.advance(90);
  assert.equal(sb.doc.querySelectorAll('#ag-prism-periodic-picker-root').length, 1, 'Closing drawer must stay mounted mid-retract');
  assert.equal(ctrl.open(sb.triggerBtn), true, 'Mid-close reopen must revive drawer immediately');
  const rootsAfterRevive = sb.doc.querySelectorAll('#ag-prism-periodic-picker-root');
  assert.equal(rootsAfterRevive.length, 1, 'Mid-close revive must NEVER leave duplicate DOM roots');
  assert.equal(rootsAfterRevive[0], rootEl, 'Mid-close revive must reuse existing DOM root in place without remount flicker');
  assert.equal(rootEl.hasAttribute('data-closing'), false);
  assert.equal(rootEl.getAttribute('data-open'), '1');
  assert.equal(shellEl.getAttribute('data-ag-cs-prism-box'), '1', 'Revived drawer must restore data-ag-cs-prism-box="1"');
  assert.equal(shellEl.getAttribute('data-ag-cs-prism-reflect'), 'top');

  /* Advance past original 210ms unmount deadline -> revived drawer must stay open */
  sb.advance(260);
  assert.equal(ctrl.isOpen(), true);
  assert.equal(sb.doc.getElementById('ag-prism-periodic-picker-root'), rootEl);

  /* 6) Paired close unmount timings across ultra (210ms) / standard (175ms) / subtle (120ms) / off (0ms) */
  for (const [tier, midMs, doneMs] of [['ultra', 150, 75], ['standard', 120, 70], ['subtle', 80, 55]]) {
    sb.doc.documentElement.setAttribute('data-ag-cs-motion', tier);
    ctrl.open(sb.triggerBtn);
    ctrl.close();
    sb.advance(midMs);
    assert.ok(sb.doc.getElementById('ag-prism-periodic-picker-root'), `${tier} drawer must stay alive during retract at ${midMs}ms`);
    sb.advance(doneMs);
    assert.equal(sb.doc.getElementById('ag-prism-periodic-picker-root'), null, `${tier} drawer must unmount cleanly after retract`);
  }
  sb.doc.documentElement.setAttribute('data-ag-cs-motion', 'off');
  ctrl.open(sb.triggerBtn);
  ctrl.close();
  assert.equal(sb.doc.getElementById('ag-prism-periodic-picker-root'), null, 'off motion tier must unmount synchronously at 0ms');

  /* 7) Responsive narrow tiers: 1024 -> wide, 560 -> narrow, 420 -> xs */
  sb.doc.documentElement.setAttribute('data-ag-cs-motion', 'standard');
  ctrl.open(sb.triggerBtn);
  const r2 = sb.doc.getElementById('ag-prism-periodic-picker-root');
  assert.equal(r2.getAttribute('data-compact'), 'wide');
  sb.win.innerWidth = 560; sb.convView.clientWidth = 560;
  sb.doc.documentElement.setAttribute('data-ag-cs-corners', 'balanced');
  assert.equal(r2.getAttribute('data-compact'), 'narrow');
  sb.win.innerWidth = 420; sb.convView.clientWidth = 420;
  sb.doc.documentElement.setAttribute('data-ag-cs-corners', 'soft');
  assert.equal(r2.getAttribute('data-compact'), 'xs');

  ctrl.destroy();
  assert.equal(sb.timers.size, 0);
  assert.equal(sb.rafs.size, 0);
});

test('v1.0.8 Opt #1 (PR #157 in 2D): Orchestrator live-invoked keycap badge, single #context-model MO (0 body MO), same-shortLabel data-live-model clear & local-estimate fallback guard', () => {
  const sb = createDomSandbox({ lang: 'zh-CN' });
  sb.triggerBtn.textContent = 'Orchestrator Gemini 4 Neon High';

  const pulseBar = sb.doc.createElement('div');
  pulseBar.setAttribute('id', 'ag-pulse-status-bar');
  pulseBar.setAttribute('data-ag-pulse-bar', 'true');
  const shadowRoot = sb.doc.createElement('div');
  const ctxModel = sb.doc.createElement('dd');
  ctxModel.setAttribute('id', 'context-model');
  ctxModel.textContent = 'Gemini 4 Hydrogen (High)';
  Object.defineProperty(ctxModel, 'isConnected', { get: () => pulseBar.isConnected });
  shadowRoot.appendChild(ctxModel);
  shadowRoot.getElementById = (id) => (id === 'context-model' ? ctxModel : null);
  pulseBar.shadowRoot = shadowRoot;
  sb.inputBox.appendChild(pulseBar);

  const { host } = attachMockHost(sb.win, sb.triggerBtn);
  host.selectedModel = { label: 'Orchestrator Gemini 4 Neon High', modelId: 'orchestrator' };
  host.orchestratorPick.model = { label: 'Gemini 4 Neon (High)', modelId: 'gemini-4-neon-high' };

  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  const getBadge = () => sb.triggerBtn.querySelector('.ag-pp-mini-keycap');

  // Strictly scoped MO: 0 document.body MO, exactly 1 characterData MO on #context-model
  const obsList = [...sb.activeObservers];
  assert.equal(obsList.some((o) => o.target === sb.doc.body), false, 'Must never attach MO to document.body');
  const charObs = obsList.filter((o) => o.opts && o.opts.characterData);
  assert.equal(charObs.length, 1, 'Expected single #context-model characterData observer');
  assert.equal(charObs[0].target, ctxModel);
  assert.equal(sb.activeObservers.size, 2, 'Expected themeObserver + single #context-model observer');

  // 1) Live Hydrogen -> 0·1H with sky-blue Hydrogen tint
  let badge = getBadge();
  assert.ok(badge);
  assert.equal(badge.textContent, '0·1H');
  assert.equal(badge.getAttribute('data-symbol'), '0·1H');
  assert.equal(badge.getAttribute('data-live-model'), 'Gemini 4 Hydrogen (High)');
  const hydroBg = badge.style['--mk-bg'];

  // 2) Live model mutations update keycap via scoped MO
  for (const [liveName, expected] of [
    ['Gemini 4 Neon (High)', '0·10Ne'],
    ['Gemini 4 Carbon (High)', '0·6C'],
    ['Claude Opus 4.6 (Thinking)', '0·Op'],
  ]) {
    ctxModel.textContent = liveName;
    sb.triggerMutations(ctxModel, [{ type: 'characterData', target: ctxModel }]);
    sb.advance(50);
    badge = getBadge();
    assert.equal(badge.textContent, expected, `Expected ${expected} for live ${liveName}`);
    assert.equal(badge.getAttribute('data-live-model'), liveName);
    if (expected === '0·10Ne') assert.notEqual(badge.style['--mk-bg'], hydroBg, 'Hydrogen tint must differ from Orchestrator tint');
  }

  // 3) Same-shortLabel fallback ('0·10Ne' live -> '0·10Ne' placeholder) MUST still clear data-live-model
  ctxModel.textContent = 'Gemini 4 Neon (High)';
  sb.triggerMutations(ctxModel, [{ type: 'characterData', target: ctxModel }]);
  sb.advance(50);
  assert.equal(getBadge().getAttribute('data-live-model'), 'Gemini 4 Neon (High)');

  for (const placeholder of ['—', 'Antigravity Model', 'Orchestrator']) {
    ctxModel.textContent = placeholder;
    sb.triggerMutations(ctxModel, [{ type: 'characterData', target: ctxModel }]);
    sb.advance(50);
    badge = getBadge();
    assert.equal(badge.textContent, '0·10Ne');
    assert.equal(badge.getAttribute('data-live-model'), null, `Placeholder "${placeholder}" with same shortLabel must clear data-live-model`);
  }

  // 4) Fallback bar with local-estimate is ignored
  pulseBar.setAttribute('data-ag-prism-fallback', '1');
  ctxModel.textContent = 'Gemini 4 Hydrogen (High)';
  sb.win.__agPrismTelemetry = {
    getSnapshotForBar: () => ({ connection: 'local-estimate', speed: { context: { model: 'Gemini 4 Hydrogen (High)' } } }),
  };
  ctrl.syncBadges();
  assert.equal(getBadge().textContent, '0·10Ne');
  assert.equal(getBadge().getAttribute('data-live-model'), null);

  // 5) Leaving Orchestrator immediately disconnects #context-model MO; setMode('off') & destroy() leave 0 observers/timers
  pulseBar.removeAttribute('data-ag-prism-fallback');
  delete sb.win.__agPrismTelemetry;
  sb.triggerBtn.textContent = 'Gemini 4 Carbon (High)';
  host.selectedModel = { label: 'Gemini 4 Carbon (High)', modelId: 'gemini-4-carbon-high' };
  ctrl.syncBadges();
  assert.equal(getBadge().getAttribute('data-z'), '6');
  assert.equal(getBadge().getAttribute('data-live-model'), null);
  assert.equal(sb.activeObservers.size, 1, 'Leaving Orchestrator must disconnect #context-model observer immediately');

  ctrl.setMode('off');
  assert.equal(sb.activeObservers.size, 0);
  assert.equal(sb.timers.size, 0);
  ctrl.destroy();
  assert.equal(sb.activeObservers.size, 0);
  assert.equal(sb.timers.size, 0);
});

test('v1.0.8 Opt #2/#3/#4: PR #182 click debounce + ringOn skip, zero-reflow open/hover/syncCells, single-rAF resize+cursor, 0 universal CSS * & stub real-intent trigger', () => {
  // 1) PR #182 in 2D: unrelated doc click debounces via scheduleBadgeSync(60) & short tap skips .ag-pp-hold-ring QSA sweep
  const sb = createDomSandbox({ lang: 'en', width: 1024, height: 800 });
  const { host } = attachMockHost(sb.win, sb.triggerBtn);
  const otherBtn = sb.doc.createElement('button');
  otherBtn.textContent = 'Other Button';
  sb.doc.body.appendChild(otherBtn);

  let computedStyleRootCalls = 0;
  const origGcs = sb.win.getComputedStyle;
  sb.win.getComputedStyle = (el) => {
    if (el && el.id === 'ag-prism-periodic-picker-root') computedStyleRootCalls += 1;
    return origGcs(el);
  };

  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  const qsaLog = [];
  const origQsa = sb.doc.querySelectorAll.bind(sb.doc);
  sb.doc.querySelectorAll = (sel) => { qsaLog.push(sel); return origQsa(sel); };

  host.selectedModel = { label: 'Gemini 4 Neon (High)', modelId: 'gemini-4-neon-high' };
  sb.triggerBtn.textContent = 'Gemini 4 Neon (High)';
  otherBtn.dispatchEvent(new sb.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  assert.equal(qsaLog.length, 0, 'Unrelated click must debounce badge sync instead of synchronous QSA');
  sb.advance(65);
  assert.equal(sb.triggerBtn.querySelector('.ag-pp-mini-keycap')?.textContent, '10Ne');

  // Short tap (<110ms) skips .ag-pp-hold-ring QSA
  qsaLog.length = 0;
  sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 120, clientY: 690 }));
  sb.advance(40);
  sb.triggerBtn.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 120, clientY: 690 }));
  assert.equal(qsaLog.some((s) => String(s).includes('.ag-pp-hold-ring')), false, 'Short tap must skip .ag-pp-hold-ring sweep when ring never mounted');

  // 2) Zero-reflow open() (0 getComputedStyle on rootEl, @starting-style present, 0 universal * in 2D CSS)
  const css2d = sb.win.__agPeriodic2dStyle.buildPicker2dCss();
  assert.equal(css2d.includes('@starting-style{'), true, '2D CSS must use @starting-style for zero-reflow 0fr->1fr mount');
  assert.equal(/\*\s*\{/.test(css2d), false, '2D CSS must contain 0 universal * selectors');

  computedStyleRootCalls = 0;
  assert.equal(ctrl.open(sb.triggerBtn), true);
  assert.equal(computedStyleRootCalls, 0, 'open() must perform 0 synchronous getComputedStyle reflows on picker root');
  sb.flushRaf();
  assert.equal(sb.rafs.size, 0, 'Single-shot cursor rAF must settle to 0');

  // 3) syncCells() shallow dirty signature skips all 90 cell setAttribute calls during pure hover sweep
  const rootEl = sb.doc.getElementById('ag-prism-periodic-picker-root');
  let cellAttrWrites = 0;
  for (const cell of rootEl.querySelectorAll('.ag-pp2d-cell')) {
    const origSetAttr = cell.setAttribute.bind(cell);
    cell.setAttribute = (k, v) => {
      if (k === 'data-available' || k === 'data-orch-locked' || k === 'aria-pressed' || k === 'aria-disabled') cellAttrWrites += 1;
      return origSetAttr(k, v);
    };
  }
  for (const z of ['1', '6', '10', '18', '79', '44']) {
    rootEl.querySelector(`[data-z="${z}"]`).dispatchEvent(new sb.PointerEvent('pointerenter', { bubbles: false }));
  }
  assert.equal(cellAttrWrites, 0, 'Hovering across cells must trigger 0 redundant syncCells DOM attribute writes');
  sb.flushRaf();

  // 4) onResize() coalesces burst of 10 window resize events into a single rAF + same-frame cursor update
  sb.win.innerWidth = 540;
  sb.convView.clientWidth = 540;
  for (let i = 0; i < 10; i += 1) sb.dispatchWinEvent('resize');
  assert.equal(sb.rafs.size, 1, 'Burst of 10 resize events must coalesce into strictly 1 rAF');
  assert.equal(rootEl.getAttribute('data-compact'), 'wide', 'Resize work must defer until rAF flush');
  sb.flushRaf();
  assert.equal(rootEl.getAttribute('data-compact'), 'narrow', 'rAF resize flush must update compact tier');
  assert.equal(sb.rafs.size, 0, 'Single-frame resize + cursor must settle to 0 rAFs');

  ctrl.destroy();
  assert.equal(sb.rafs.size, 0);
  assert.equal(sb.timers.size, 0);

  // 5) MRI Top 3: periodic-picker-stub.js <2048 B, 0 mouseenter prewarm, pointerdown/click/keydown real-intent only
  const stubPath = path.join(PP_DIR, 'periodic-picker-stub.js');
  const stubSrc = fs.readFileSync(stubPath, 'utf8');
  assert.ok(Buffer.byteLength(stubSrc, 'utf8') < 4096, `Stub must stay < 4096 B (got ${Buffer.byteLength(stubSrc, 'utf8')} B)`);
  assert.ok(stubSrc.split('\n').length >= 10, 'periodic-picker-stub.js must remain readable multi-line source');
  assert.equal(stubSrc.includes("'g'+") || stubSrc.includes('.slice(0,-9)'), false, 'periodic-picker-stub.js must avoid obfuscated property concatenation');
  assert.equal(stubSrc.includes('mouseenter'), false, 'Stub must not contain mouseenter prewarm listener');
  const sbStub = createDomSandbox({ lang: 'en' });
  const rpcLog = [];
  sbStub.win.__agPrismSetting = (p) => rpcLog.push(JSON.parse(p));
  delete sbStub.win.__agPeriodicFullLoaded;
  delete sbStub.win.__agPrismPeriodicPicker;
  vm.runInNewContext(stubSrc, sbStub.win, { filename: 'periodic-picker-stub.js' });
  const stub = sbStub.win.__agPrismPeriodicStubFactory.mountPeriodicPickerStub({ root: sbStub.win, doc: sbStub.doc });

  sbStub.triggerBtn.dispatchEvent(new sbStub.MouseEvent('mouseenter', { bubbles: false }));
  assert.equal(rpcLog.length, 0, 'Hovering trigger must trigger 0 RPC injections');
  sbStub.triggerBtn.dispatchEvent(new sbStub.Event('keydown', { bubbles: true, key: 'a' }));
  assert.equal(rpcLog.length, 0, 'Non-activation keydown must trigger 0 RPC injections');
  sbStub.triggerBtn.dispatchEvent(new sbStub.Event('keydown', { bubbles: true, key: 'Enter', isComposing: true }));
  sbStub.triggerBtn.dispatchEvent(new sbStub.Event('keydown', { bubbles: true, key: 'Enter', keyCode: 229 }));
  assert.equal(rpcLog.length, 0, 'IME composition Enter / keyCode 229 must trigger 0 RPC injections');
  sbStub.triggerBtn.dispatchEvent(new sbStub.Event('keydown', { bubbles: true, key: 'Enter' }));
  assert.deepEqual(rpcLog, [{ action: 'request-periodic-picker', reason: 'keydown' }]);
  // Standalone click after cooldown window triggers click RPC
  sbStub.advance(2500);
  sbStub.triggerBtn.dispatchEvent(new sbStub.MouseEvent('click', { bubbles: true, button: 0 }));
  assert.equal(rpcLog.length, 2);
  assert.deepEqual(rpcLog[1], { action: 'request-periodic-picker', reason: 'click' });
  stub.destroy();
});

test('effortMemory="off" via data-ag-cs-effort-memory blocks ag.prism.effortMemory.v1 reads/writes in 2D picker', () => {
  const sb = createDomSandbox({ lang: 'en' });
  const { commits } = attachMockHost(sb.win, sb.triggerBtn);
  sb.doc.documentElement.setAttribute('data-ag-cs-effort-memory', 'off');
  sb.win.localStorage.setItem('ag.prism.effortMemory.v1', JSON.stringify({ gemini: 'high' }));

  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  try {
    assert.equal(ctrl.open(sb.triggerBtn), true);
    const rootEl = sb.doc.getElementById('ag-prism-periodic-picker-root');
    const effBtns = [...rootEl.querySelectorAll('.ag-pp2d-effort-btn')];
    assert.ok(effBtns.length > 0, 'Expected effort buttons in 2D picker');
    effBtns[effBtns.length - 1].dispatchEvent(new sb.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    rootEl.querySelector('[data-z="6"]')?.dispatchEvent(new sb.MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    const raw = sb.win.localStorage.getItem('ag.prism.effortMemory.v1');
    assert.equal(raw, JSON.stringify({ gemini: 'high' }), 'effortMemory="off" must NOT mutate ag.prism.effortMemory.v1');
    assert.ok(commits.length >= 1, 'Model switch must still commit normally when effortMemory is off');
  } finally {
    ctrl.destroy();
  }
});

test('periodic-picker-stub renders orchestrator 0·10Ne/0·1H/aux compact badges and preserves single-core badges (#316, #464)', () => {
  const stubPath = path.join(PP_DIR, 'periodic-picker-stub.js');
  const stubSrc = fs.readFileSync(stubPath, 'utf8');
  assert.ok(Buffer.byteLength(stubSrc, 'utf8') < 4096, `Stub must stay < 4096 B (got ${Buffer.byteLength(stubSrc, 'utf8')} B)`);
  assert.equal(/[^\x00-\x7f]/.test(stubSrc), false, 'periodic-picker-stub.js must remain pure ASCII');
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(stubSrc), false, 'periodic-picker-stub.js must have 0 innerHTML');

  const sb = createDomSandbox({ lang: 'en' });
  delete sb.win.__agPeriodicFullLoaded;
  delete sb.win.__agPrismPeriodicPicker;
  vm.runInNewContext(stubSrc, sb.win, { filename: 'periodic-picker-stub.js' });

  const cases = [
    { text: 'Orchestrator Gemini 4 Neon (High)', aria: '', sym: '0\u00b710Ne', z: null, aux: 'orchestrator' },
    { text: '', aria: 'Orchestrator Gemini 4 Neon (High)', sym: '0\u00b710Ne', z: null, aux: 'orchestrator' },
    { text: 'Orchestrator Gemini 4 Hydrogen', aria: '', sym: '0\u00b71H', z: null, aux: 'orchestrator' },
    { text: 'Orchestrator Gemini 4 Carbon', aria: '', sym: '0\u00b76C', z: null, aux: 'orchestrator' },
    { text: 'Orchestrator Gemini 4 Argon', aria: '', sym: '0\u00b718Ar', z: null, aux: 'orchestrator' },
    { text: 'Orchestrator \u00b7 Claude Opus 4.6', aria: '', sym: '0\u00b7Op', z: null, aux: 'orchestrator' },
    { text: 'Orchestrator (Sonnet)', aria: '', sym: '0\u00b7Sn', z: null, aux: 'orchestrator' },
    { text: '\u7f16\u6392\u5668 Flash', aria: '', sym: '0\u00b7Fl', z: null, aux: 'orchestrator' },
    { text: 'Orchestrator Codex', aria: '', sym: '0\u00b7Cx', z: null, aux: 'orchestrator' },
    { text: 'Orchestrator', aria: '', sym: 'OR', z: null, aux: 'orchestrator' },
    { text: 'Gemini 4 Neon', aria: '', sym: 'Ne', z: '10', aux: null },
    { text: 'Gemini 4 Carbon (High)', aria: '', sym: 'C', z: '6', aux: null },
  ];

  // Replace default triggerBtn with test triggers
  sb.triggerBtn.remove();
  const buttons = cases.map((c) => {
    const btn = sb.doc.createElement('button');
    btn.setAttribute('data-testid', 'model-selector-trigger');
    btn.textContent = c.text;
    if (c.aria) btn.setAttribute('aria-label', c.aria);
    sb.doc.body.appendChild(btn);
    return { btn, expected: c };
  });

  const stub = sb.win.__agPrismPeriodicStubFactory.mountPeriodicPickerStub({ root: sb.win, doc: sb.doc });
  try {
    for (const { btn, expected } of buttons) {
      const badge = btn.querySelector('.ag-pp-mini-keycap');
      assert.ok(badge, `Expected badge for "${expected.text || expected.aria}"`);
      assert.equal(badge.getAttribute('data-symbol'), expected.sym);
      assert.equal(badge.getAttribute('data-z'), expected.z);
      assert.equal(badge.getAttribute('data-aux-id'), expected.aux);
      const zSpan = badge.querySelector('.ag-pp-mk-z');
      const symSpan = badge.querySelector('.ag-pp-mk-sym');
      assert.equal(zSpan?.textContent, expected.z ?? '');
      assert.equal(symSpan?.textContent, expected.sym);
    }
  } finally {
    stub.destroy();
  }
});

test('#431 regression: periodic-picker-stub handles nested icon, telemetry 0·1H fallback, onHostTriggerChanged & releasedEarly native click replay', async () => {
  const stubSrc = fs.readFileSync(path.join(PP_DIR, 'periodic-picker-stub.js'), 'utf8');
  assert.ok(Buffer.byteLength(stubSrc, 'utf8') < 4096);

  // 1) Nested icon + empty Orchestrator label -> telemetry 0·1H fallback + direct child placement + onHostTriggerChanged
  const sb = createDomSandbox({ lang: 'zh-CN' });
  delete sb.win.__agPeriodicFullLoaded;
  delete sb.win.__agPrismPeriodicPicker;
  sb.triggerBtn.remove();

  const btn = sb.doc.createElement('button');
  btn.setAttribute('data-testid', 'model-selector-trigger');
  const nestedIcon = sb.doc.createElement('span');
  nestedIcon.setAttribute('data-testid', 'model-selector-icon');
  const innerSvg = sb.doc.createElement('span');
  nestedIcon.appendChild(innerSvg);
  const labelSpan = sb.doc.createElement('span');
  labelSpan.textContent = '\u7f16\u6392';
  btn.appendChild(labelSpan);
  btn.appendChild(nestedIcon);
  sb.doc.body.appendChild(btn);

  let teleModel = 'Gemini 4 Hydrogen (High)';
  sb.win.__agPrismTelemetry = {
    getSnapshotForBar: () => ({ speed: { context: { model: teleModel } } }),
  };
  vm.runInNewContext(stubSrc, sb.win, { filename: 'periodic-picker-stub.js' });
  const stub = sb.win.__agPrismPeriodicStubFactory.mountPeriodicPickerStub({ root: sb.win, doc: sb.doc });
  try {
    let badge = btn.querySelector('.ag-pp-mini-keycap');
    assert.ok(badge, 'Expected badge for telemetry-backed orchestrator');
    assert.equal(badge.parentNode, btn, 'Badge must attach to trigger button, not inside nested icon');
    assert.equal(badge.getAttribute('data-symbol'), '0\u00b71H');
    assert.equal(nestedIcon.nextSibling, badge, 'Badge must stay right after nestedIcon even when nestedIcon was last child');

    teleModel = 'Gemini 4 Neon (High)';
    stub.onHostTriggerChanged();
    sb.advance(110);
    badge = btn.querySelector('.ag-pp-mini-keycap');
    assert.equal(badge.getAttribute('data-symbol'), '0\u00b710Ne');

    // 2) Short tap during stub saves relEv; mismatched pointerId is ignored; pointercancel NEVER sets releasedEarly
    btn.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 88, clientY: 99, pointerId: 7 }));
    sb.advance(40);
    btn.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 88, clientY: 99, pointerId: 99 }));
    assert.equal(Boolean(sb.win.__agPeriodicPendingOpen?.releasedEarly), false, 'Mismatched pointerId on pointerup must be ignored');
    btn.dispatchEvent(new sb.PointerEvent('pointercancel', { bubbles: true, cancelable: true, pointerId: 7 }));
    assert.equal(sb.win.__agPeriodicPendingOpen, undefined, 'pointercancel must clear pending open instead of marking releasedEarly');

    // Re-run short tap with matching pointerId -> saves relEv and releasedEarly: true
    btn.dispatchEvent(new sb.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 88, clientY: 99, pointerId: 1 }));
    sb.advance(40);
    btn.dispatchEvent(new sb.PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, clientX: 88, clientY: 99, pointerId: 1 }));
    const pending = sb.win.__agPeriodicPendingOpen;
    assert.equal(pending.releasedEarly, true);
    assert.equal(pending.autoOpen, false);
    assert.deepEqual(JSON.parse(JSON.stringify(pending.relEv)), { clientX: 88, clientY: 99, pointerId: 1, pointerType: 'mouse' });
  } finally {
    stub.destroy();
  }

  // Verify cancelled stub interaction does NOT replay native click after full 2D picker mounts
  const sbCancel = createDomSandbox({ lang: 'en' });
  delete sbCancel.win.__agPeriodicFullLoaded;
  delete sbCancel.win.__agPrismPeriodicPicker;
  const cancelReplayed = [];
  sbCancel.triggerBtn.addEventListener('click', (e) => cancelReplayed.push(e.type));
  vm.runInNewContext(stubSrc, sbCancel.win, { filename: 'periodic-picker-stub.js' });
  const stubCancel = sbCancel.win.__agPrismPeriodicStubFactory.mountPeriodicPickerStub({ root: sbCancel.win, doc: sbCancel.doc });
  sbCancel.triggerBtn.dispatchEvent(new sbCancel.PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, clientX: 60, clientY: 60, pointerId: 3 }));
  sbCancel.advance(30);
  sbCancel.triggerBtn.dispatchEvent(new sbCancel.PointerEvent('pointercancel', { bubbles: true, cancelable: true, pointerId: 3 }));
  assert.equal(sbCancel.win.__agPeriodicPendingOpen, undefined);
  stubCancel.destroy();
  const cancelCtrl = sbCancel.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sbCancel.win, doc: sbCancel.doc, mode: 'on' });
  sbCancel.advance(100);
  await Promise.resolve();
  assert.equal(cancelReplayed.length, 0, 'pointercancel in stub must NOT trigger delayed native click replay');
  cancelCtrl.destroy();

  // Hand off saved releasedEarly + relEv to full 2D picker when native menu did not open
  const sb2 = createDomSandbox({ lang: 'en' });
  attachMockHost(sb2.win, sb2.triggerBtn);
  const replayed = [];
  sb2.triggerBtn.addEventListener('click', (e) => replayed.push({ type: e.type, clientX: e.clientX, clientY: e.clientY }));
  sb2.win.__agPeriodicPendingOpen = {
    trigger: sb2.triggerBtn,
    pointerDownAt: sb2.getNow() - 60,
    releasedAt: sb2.getNow() - 20,
    autoOpen: false,
    releasedEarly: true,
    relEv: { clientX: 88, clientY: 99, pointerId: 1, pointerType: 'mouse' },
  };
  const ctrl = sb2.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb2.win, doc: sb2.doc, mode: 'on' });
  try {
    sb2.advance(100);
    await Promise.resolve();
    assert.equal(ctrl.isOpen(), false);
    assert.ok(replayed.some((ev) => ev.type === 'click'), 'releasedEarly without open native menu must replay native click');
  } finally {
    ctrl.destroy();
  }
});

test('Gemini Helium (2He) 2D & Cold Stub regression: stub <4096B heli->2He/0·2He, 4 tiers (Low..Extra High), 501.6nm CSS, 11 locales, #0 ORCH lock & live 0·2He badge', () => {
  // 1) Cold stub: < 4096 B, matches Gemini Helium / Extra High / gemini-helium-xhigh / Orchestrator (Helium)
  const stubPath = path.join(PP_DIR, 'periodic-picker-stub.js');
  const stubSrc = fs.readFileSync(stubPath, 'utf8');
  assert.ok(Buffer.byteLength(stubSrc, 'utf8') < 4096, `Stub must stay < 4096 B (got ${Buffer.byteLength(stubSrc, 'utf8')} B)`);
  const sbStub = createDomSandbox({ lang: 'en' });
  delete sbStub.win.__agPeriodicFullLoaded;
  delete sbStub.win.__agPrismPeriodicPicker;
  vm.runInNewContext(stubSrc, sbStub.win, { filename: 'periodic-picker-stub.js' });
  sbStub.triggerBtn.remove();
  const stubCases = [
    { text: 'Gemini Helium (Extra High)', sym: 'He', z: '2', aux: null },
    { text: 'Gemini Helium (Low)', sym: 'He', z: '2', aux: null },
    { text: 'gemini-helium-high', sym: 'He', z: '2', aux: null },
    { text: 'Orchestrator (Helium)', sym: '0\u00b72He', z: null, aux: 'orchestrator' },
  ];
  const stubBtns = stubCases.map((c) => {
    const b = sbStub.doc.createElement('button');
    b.setAttribute('data-testid', 'model-selector-trigger');
    b.textContent = c.text;
    sbStub.doc.body.appendChild(b);
    return { b, c };
  });
  const stub = sbStub.win.__agPrismPeriodicStubFactory.mountPeriodicPickerStub({ root: sbStub.win, doc: sbStub.doc });
  try {
    for (const { b, c } of stubBtns) {
      const badge = b.querySelector('.ag-pp-mini-keycap');
      assert.ok(badge, `Expected cold stub badge for ${c.text}`);
      assert.equal(badge.getAttribute('data-symbol'), c.sym);
      assert.equal(badge.getAttribute('data-z'), c.z);
      assert.equal(badge.getAttribute('data-aux-id'), c.aux);
    }
  } finally {
    stub.destroy();
  }

  // 2) 2D style + 11-locale view i18n checks for Z=2
  const sb = createDomSandbox({ lang: 'zh-CN' });
  const css = sb.win.__agPeriodic2dStyle.buildPicker2dCss();
  assert.ok(css.includes('--p2-el2-fg:#8CF0D8'), 'Dark 2D CSS must define 501.6nm emerald-cyan --p2-el2-fg');
  assert.ok(css.includes('--p2-el2-fg:#0F766E'), 'Light 2D CSS must define celadon-jade --p2-el2-fg');
  assert.ok(css.includes('[data-z="2"]'), '2D CSS must bind elBind(2)');
  assert.ok(css.includes('[data-active-z="2"]'), '2D CSS must bind followBind(2)');
  const CANONICAL_11 = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const NON_CJK_11 = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  for (const loc of CANONICAL_11) {
    const pk = sb.win.__agPeriodic2dView.getI18nPack(loc);
    assert.ok(pk.elSub && typeof pk.elSub[2] === 'string' && pk.elSub[2].length > 3, `Locale ${loc} missing 2D elSub[2]`);
    if (NON_CJK_11.includes(loc)) {
      assert.equal(CJK_RE.test(pk.elSub[2]), false, `Locale ${loc} 2D elSub[2] must contain 0 CJK`);
    }
  }

  // 3) Live 2D picker: 2He active + 4 tiers (Low/Medium/High/Extra High) + NO Gemini 4 Helium + #0 ORCH locks 2He + 18Ar retired to blind key
  const heOptions = [
    { label: 'Gemini 4 Hydrogen (High)', modelId: 'gemini-4-h-high' },
    { label: 'Gemini Helium (Low)', modelId: 'gemini-helium-low' },
    { label: 'Gemini Helium (Medium)', modelId: 'gemini-helium-medium' },
    { label: 'Gemini Helium (High)', modelId: 'gemini-helium-high' },
    { label: 'Gemini Helium (Extra High)', modelId: 'gemini-helium-xhigh' },
    { label: 'Gemini 4 Carbon (High)', modelId: 'gemini-4-c-high' },
    { label: 'Gemini 4 Neon (High)', modelId: 'gemini-4-ne-high' },
    { label: 'Orchestrator (Gemini 4 Carbon)', modelId: 'orchestrator' },
  ];
  let selected = heOptions[4]; // Gemini Helium (Extra High)
  sb.triggerBtn.textContent = selected.label;
  sb.win.__agPeriodicMockHost = {
    get modelOptions() { return heOptions; },
    get selectedModel() { return selected; },
    orchestratorPlanners: [
      { label: 'Gemini 4 Carbon (High)', modelId: 'gemini-4-c-high' },
      { label: 'Gemini 4 Neon (High)', modelId: 'gemini-4-ne-high' },
    ],
    setModelConfigByLabelForConversation(lbl) {
      const hit = heOptions.find((o) => o.label === lbl);
      if (hit) {
        selected = hit;
        sb.triggerBtn.textContent = hit.label;
      }
    },
  };

  const ctrl = sb.win.__agPrismPeriodicPickerFactory.mountPeriodicPicker({ root: sb.win, doc: sb.doc, mode: 'on' });
  try {
    const mini = sb.triggerBtn.querySelector('.ag-pp-mini-keycap');
    assert.ok(mini, '2D picker must paint mini-keycap for Gemini Helium');
    assert.equal(mini.getAttribute('data-z'), '2');
    assert.equal(mini.getAttribute('data-symbol'), 'He');

    ctrl.open(sb.triggerBtn);
    const heCell = sb.doc.querySelector('.ag-pp2d-cell[data-z="2"]');
    const arCell = sb.doc.querySelector('.ag-pp2d-cell[data-z="18"]');
    assert.equal(heCell.getAttribute('data-available'), '1', '2He must be active crystal in 2D matrix');
    assert.equal(arCell.getAttribute('data-available'), '0', '18Ar must dim to blind key when absent');

    const titleEl = sb.doc.querySelector('[data-testid="ag-pp-well-title"]');
    assert.ok(titleEl.textContent.includes('Gemini Helium'), `Well title must display Gemini Helium, got ${titleEl.textContent}`);
    assert.equal(titleEl.textContent.includes('Gemini 4 Helium'), false, 'Well title must NEVER say Gemini 4 Helium');
    const effBtns = [...sb.doc.querySelectorAll('.ag-pp2d-effort-btn')];
    assert.equal(effBtns.length, 4, 'Gemini Helium must expose 4 thinking tiers (Low/Medium/High/Extra High)');
    assert.deepEqual(effBtns.map((b) => b.getAttribute('data-ag-pp-effort')), ['low', 'medium', 'high', 'xhigh']);

    // Latch #0 ORCH -> 2He must lock as non-planner while 6C & 10Ne remain unlocked
    const orchBtn = sb.doc.querySelector('.ag-pp2d-aux-btn[data-aux-id="orchestrator"]');
    assert.ok(orchBtn);
    orchBtn.dispatchEvent(new sb.MouseEvent('click', { bubbles: true, cancelable: true }));
    assert.equal(heCell.getAttribute('data-orch-locked'), '1', '2He must lock under #0 ORCH');
    assert.equal(sb.doc.querySelector('.ag-pp2d-cell[data-z="6"]').getAttribute('data-orch-locked'), '0');
    assert.equal(sb.doc.querySelector('.ag-pp2d-cell[data-z="10"]').getAttribute('data-orch-locked'), '0');

    // Live Orchestrator telemetry invoking Gemini Helium -> 0·2He with Z=2 emerald tint
    sb.win.__agPrismTelemetry = {
      getSnapshotForBar: () => ({ connection: 'live', speed: { context: { model: 'Gemini Helium (High)' } } }),
      getActiveBar: () => null,
    };
    const live = sb.win.__agPeriodicOrchLiveBadge.resolveLiveOrchBadge(sb.triggerBtn, {
      doc: sb.doc,
      root: sb.win,
      catalog: sb.win.__agPeriodicModelCatalog,
      hostBridge: sb.win.__agPeriodicHostBridge,
      slotByZ: new Map(sb.win.__agPeriodicModelCatalog.ELEMENTS_90.map((s) => [s.z, s])),
    });
    assert.ok(live, 'Live telemetry badge must resolve Gemini Helium');
    assert.equal(live.shortLabel, '0\u00b72He');
    assert.equal(live.miniKey, 2);
  } finally {
    ctrl.destroy();
  }
  assert.equal(sb.docListenerCount.active, 0);
  assert.equal(sb.winListenerCount.active, 0);
  assert.equal(sb.timers.size, 0);
  assert.equal(sb.intervals.size, 0);
  assert.equal(sb.rafs.size, 0);
  assert.equal(sb.activeObservers.size, 0);
});
