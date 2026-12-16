import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const WP_DIR = path.join(ROOT, 'vendor', 'wallpaper');
const { WALLPAPER_L1_RUNTIME_FILES, WALLPAPER_L0_FILES } = require(path.join(ROOT, 'src', 'channels', 'builders-wallpaper.cjs'));

function makeRgbaFrame(w, h, painter) {
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b, a = 255] = painter(x, y, w, h);
      const off = (y * w + x) * 4;
      buf[off] = r;
      buf[off + 1] = g;
      buf[off + 2] = b;
      buf[off + 3] = a;
    }
  }
  return buf;
}

function variance(nums) {
  if (!nums.length) return 0;
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  return nums.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / nums.length;
}

function createStyleObj() {
  const props = new Map(), priorities = new Map();
  return {
    setProperty(k, v, prio = '') {
      const key = String(k);
      props.set(key, String(v));
      priorities.set(key, prio ? String(prio) : '');
      this[key] = String(v);
    },
    getPropertyValue: (k) => props.get(String(k)) || '',
    getPropertyPriority: (k) => priorities.get(String(k)) || '',
    removeProperty(k) { const key = String(k); props.delete(key); priorities.delete(key); delete this[key]; },
  };
}

function createMoatSandbox(opts = {}) {
  const docListeners = new Map(), winListeners = new Map(), observers = [], resizeObservers = [];
  const fakeTimers = new Map();
  let nowMs = 10000, nextTid = 1;
  let mockPainter = opts.framePainter || (() => [42, 132, 224, 255]);

  const setTimer = (fn, ms = 0) => {
    const id = nextTid++;
    fakeTimers.set(id, { fn, at: nowMs + Math.max(0, Number(ms) || 0) });
    return id;
  };
  const clearTimer = (id) => { fakeTimers.delete(id); };
  const advanceTimers = (deltaMs) => {
    const target = nowMs + deltaMs;
    while (true) {
      let bestId = null, bestAt = Infinity;
      for (const [id, entry] of fakeTimers.entries()) {
        if (entry.at <= target && entry.at < bestAt) { bestAt = entry.at; bestId = id; }
      }
      if (bestId === null) break;
      const entry = fakeTimers.get(bestId);
      fakeTimers.delete(bestId);
      nowMs = entry.at;
      entry.fn();
    }
    nowMs = target;
  };

  let doc = null;
  const notifyObservers = (target, attrName) => {
    for (const obs of observers) {
      if (!obs.active || obs.target !== target) continue;
      if (Array.isArray(obs.filter) && !obs.filter.includes(attrName)) continue;
      obs.cb([{ type: 'attributes', target, attributeName: attrName }]);
    }
  };

  class MockMutationObserver {
    constructor(cb) { this.cb = cb; this.active = false; this.target = null; this.filter = null; observers.push(this); }
    observe(target, cfg = {}) { this.active = true; this.target = target; this.filter = cfg.attributeFilter || null; }
    disconnect() { this.active = false; }
  }
  class MockResizeObserver {
    constructor(cb) { this.cb = cb; this.active = true; this.nodes = new Set(); resizeObservers.push(this); }
    observe(n) { if (this.active) this.nodes.add(n); }
    unobserve(n) { this.nodes.delete(n); }
    disconnect() { this.active = false; this.nodes.clear(); }
  }

  function matchSimple(el, tok) {
    let rem = tok.trim();
    if (!rem) return false;
    const tagM = /^[a-zA-Z0-9_-]+/.exec(rem);
    if (tagM) { if (el.tagName !== tagM[0].toUpperCase()) return false; rem = rem.slice(tagM[0].length); }
    while (rem.length > 0) {
      if (rem[0] === '#') {
        const m = /^#([a-zA-Z0-9_-]+)/.exec(rem);
        if (!m || el.id !== m[1]) return false;
        rem = rem.slice(m[0].length);
      } else if (rem[0] === '.') {
        const m = /^\.([a-zA-Z0-9_-]+)/.exec(rem);
        if (!m || !el.classList.contains(m[1])) return false;
        rem = rem.slice(m[0].length);
      } else if (rem[0] === '[') {
        const m = /^\[([^\]=]+)(?:="([^"]*)")?\]/.exec(rem);
        if (!m) return false;
        const ok = m[2] === undefined ? el.hasAttribute(m[1]) : el.getAttribute(m[1]) === m[2];
        if (!ok) return false;
        rem = rem.slice(m[0].length);
      } else return false;
    }
    return true;
  }
  function matchesSelector(el, selector) {
    return String(selector || '').split(',').some((raw) => {
      const parts = raw.trim().replace(/\s*>\s*/g, ' > ').split(/\s+/).filter(Boolean);
      if (!parts.length || !matchSimple(el, parts[parts.length - 1])) return false;
      let cur = el.parentElement, i = parts.length - 2;
      while (i >= 0) {
        if (parts[i] === '>') {
          i -= 1;
          if (i < 0 || !cur || !matchSimple(cur, parts[i])) return false;
          cur = cur.parentElement; i -= 1;
        } else {
          while (cur && !matchSimple(cur, parts[i])) cur = cur.parentElement;
          if (!cur) return false;
          cur = cur.parentElement; i -= 1;
        }
      }
      return true;
    });
  }

  function makeNode(tag, initAttrs = {}) {
    const attrs = new Map(Object.entries(initAttrs).map(([k, v]) => [k, String(v)]));
    const cls = new Set(String(initAttrs.class || '').split(/\s+/).filter(Boolean));
    const listeners = new Map(), children = [], style = createStyleObj();
    let _text = '', _src = initAttrs.src || '', _rect = { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    const noop = () => {};
    const make2dCtx = () => ({
      save: noop, restore: noop, scale: noop, translate: noop, rotate: noop,
      fillRect: noop, clearRect: noop, beginPath: noop, moveTo: noop, lineTo: noop,
      stroke: noop, rect: noop, clip: noop, quadraticCurveTo: noop, closePath: noop, fill: noop, arc: noop, putImageData: noop, drawImage: noop,
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
      getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: makeRgbaFrame(w, h, mockPainter) }),
    });
    return {
      nodeType: 1, tagName: String(tag).toUpperCase(), ownerDocument: null, parentElement: null, parentNode: null,
      children, childNodes: children, hidden: false, disabled: false, value: '', muted: false, loop: false,
      playsInline: false, paused: true, readyState: 4, currentTime: 0, width: 128, height: 72, naturalWidth: 128, naturalHeight: 72, style,
      classList: {
        add(...cs) { for (const c of cs) if (c) cls.add(c); attrs.set('class', [...cls].join(' ')); },
        remove(...cs) { for (const c of cs) cls.delete(c); attrs.set('class', [...cls].join(' ')); },
        contains: (c) => cls.has(c),
      },
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return [...cls].join(' '); },
      set className(v) {
        cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cls.add(c));
        if (cls.size) attrs.set('class', [...cls].join(' ')); else attrs.delete('class');
      },
      get src() { return _src; },
      set src(v) { _src = String(v || ''); if (_src) attrs.set('src', _src); },
      get firstChild() { return children[0] || null; },
      get textContent() { return children.length && !_text ? children.map((c) => c.textContent).join('') : _text; },
      set textContent(v) { children.length = 0; _text = String(v ?? ''); },
      setMockRect(r) { _rect = { left: 0, top: 0, right: r.width || 0, bottom: r.height || 0, width: 0, height: 0, ...r }; },
      getBoundingClientRect: () => ({ ..._rect }),
      getContext: (kind) => (String(tag).toLowerCase() === 'canvas' && kind === '2d' ? make2dCtx() : null),
      toDataURL: () => 'data:image/png;base64,iVBORw0KGgo=',
      setAttribute(k, v) {
        const key = String(k), val = String(v);
        attrs.set(key, val);
        if (key === 'class') this.className = val;
        if (key === 'hidden') this.hidden = true;
        if (key === 'src') _src = val;
        notifyObservers(this, key);
      },
      getAttribute: (k) => (attrs.has(String(k)) ? attrs.get(String(k)) : null),
      hasAttribute: (k) => attrs.has(String(k)),
      removeAttribute(k) {
        const key = String(k); attrs.delete(key);
        if (key === 'hidden') this.hidden = false;
        if (key === 'src') _src = '';
        notifyObservers(this, key);
      },
      appendChild(ch) { if (ch.parentElement) ch.remove(); ch.parentElement = this; ch.parentNode = this; ch.ownerDocument = doc; children.push(ch); return ch; },
      insertBefore(ch, ref) {
        if (ch.parentElement) ch.remove();
        ch.parentElement = this; ch.parentNode = this; ch.ownerDocument = doc;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, ch); else children.push(ch);
        return ch;
      },
      removeChild(ch) { const i = children.indexOf(ch); if (i >= 0) children.splice(i, 1); ch.parentElement = ch.parentNode = null; return ch; },
      remove() { if (this.parentElement) this.parentElement.removeChild(this); },
      addEventListener(type, fn) { if (!listeners.has(type)) listeners.set(type, new Set()); listeners.get(type).add(fn); },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      dispatchEvent(ev) {
        const e = typeof ev === 'string' ? { type: ev } : { ...ev };
        e.target = e.target || this; e.preventDefault = e.preventDefault || noop; e.stopPropagation = e.stopPropagation || noop;
        for (const fn of [...(listeners.get(e.type) || [])]) fn(e);
      },
      closest(sel) { let cur = this; while (cur) { if (matchesSelector(cur, sel)) return cur; cur = cur.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const ch of n.children) { if (matchesSelector(ch, sel)) out.push(ch); walk(ch); } };
        walk(this); return out;
      },
    };
  }

  const html = makeNode('html'), head = makeNode('head'), body = makeNode('body', { class: 'monaco-workbench' });
  html.appendChild(head); html.appendChild(body);
  doc = {
    readyState: 'complete', hidden: false, activeElement: null, documentElement: html, head, body,
    createElement: (t) => { const n = makeNode(t); n.ownerDocument = doc; return n; },
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener(t, fn) { if (!docListeners.has(t)) docListeners.set(t, new Set()); docListeners.get(t).add(fn); },
    removeEventListener(t, fn) { docListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) {
      const e = typeof ev === 'string' ? { type: ev } : { ...ev };
      e.preventDefault = e.preventDefault || (() => {}); e.stopPropagation = e.stopPropagation || (() => {});
      for (const fn of [...(docListeners.get(e.type) || [])]) fn(e);
    },
  };
  html.ownerDocument = head.ownerDocument = body.ownerDocument = doc;

  const MockDate = Object.assign(function (...a) { return new Date(...a); }, { now: () => nowMs });
  const sandbox = {
    window: null, globalThis: null, self: null, top: null, document: doc,
    innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1,
    location: { href: 'vscode-file://vscode-app/workbench.html', pathname: '/' },
    navigator: { language: 'en' },
    matchMedia: () => ({ matches: false }),
    getSelection: () => ({ toString: () => '' }),
    MutationObserver: MockMutationObserver, ResizeObserver: MockResizeObserver,
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) { const e = typeof ev === 'string' ? { type: ev } : { ...ev }; for (const fn of [...(winListeners.get(e.type) || [])]) fn(e); },
    setTimeout: setTimer, clearTimeout: clearTimer,
    requestAnimationFrame: (fn) => setTimer(() => fn(nowMs), 16), cancelAnimationFrame: clearTimer,
    Float32Array, Float64Array, Int32Array, Uint8Array, Uint8ClampedArray,
    Math, Date: MockDate, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, RegExp, Error,
  };
  sandbox.window = sandbox.globalThis = sandbox.self = sandbox.top = sandbox;

  const loadFullL1 = () => {
    for (const rel of WALLPAPER_L1_RUNTIME_FILES) {
      vm.runInNewContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sandbox, { filename: rel });
    }
    vm.runInNewContext(fs.readFileSync(path.join(WP_DIR, 'wallpaper-client.js'), 'utf8'), sandbox, { filename: 'wallpaper-client.js' });
  };

  return {
    sandbox, html, head, body, doc, makeNode, loadFullL1, advanceTimers,
    setFramePainter: (fn) => { mockPainter = fn; },
    getActiveTimers: () => fakeTimers.size,
    getActiveObservers: () => observers.filter((o) => o.active).length + resizeObservers.filter((o) => o.active).length,
    getListenerCount: () => [...docListeners.values(), ...winListeners.values()].reduce((s, set) => s + set.size, 0),
  };
}

// ── a) 0 闪烁契约（运行时 + WebGL actDim + CSS 静态防回归）────────────────────────
test('moat-0-flicker: focusin/out, 45s idle, 650ms blank hover, agentic-thinking & blur keep brightness variance === 0', () => {
  const env = createMoatSandbox();
  const capturedActDims = [];
  env.loadFullL1();
  // Inject a mock WebGL stage renderer to observe exact actDim passed by stage-bridge.js
  env.sandbox.__agPrismWpWebglStage = {
    createWebglStageRenderer: () => ({
      supported: true,
      isAlive: () => true,
      resize: () => {},
      setImage: () => true,
      setDepthMap: () => {},
      clearDepthMap: () => {},
      setParams: (p) => { if (Number.isFinite(p?.actDim)) capturedActDims.push(p.actDim); },
      setPointer: () => {},
      triggerCompletionRipple: () => {},
      renderOnce: () => {},
      destroy: () => {},
    }),
  };

  const convSeat = env.makeNode('div', { 'data-ag-cs-conv-seat': '1' });
  const input = env.makeNode('textarea');
  const aura = env.makeNode('div', { 'data-aura-phase': 'idle' });
  env.body.appendChild(convSeat);
  env.body.appendChild(input);
  env.body.appendChild(aura);
  env.html.setAttribute('data-ag-cs-theme', 'dark');

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    rev: 1,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/art/calm.png', assetId: 'calm-1' },
        mediaUrl: 'http://127.0.0.1:45555/wp/calm/1',
        mediaType: 'image',
        blurPx: 4,
        stage: 'melt',
        directorMood: 'editorial',
      },
    },
  });
  const img = env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media');
  assert.ok(img, 'Wallpaper image must be mounted');
  img.dispatchEvent({ type: 'load' });
  env.advanceTimers(100);

  const wpRootEl = env.doc.getElementById('ag-prism-wallpaper-root');
  assert.ok(wpRootEl, '#ag-prism-wallpaper-root must exist');
  const readingAlphas = [];
  const dimOverlays = [];
  const sample = () => {
    assert.equal(env.html.style.getPropertyValue('--ag-prism-wp-reading-alpha'), '');
    assert.equal(env.html.style.getPropertyValue('--ag-wp-dim-alpha'), '');
    const ra = Number(convSeat.style.getPropertyValue('--ag-prism-wp-reading-alpha'));
    const da = Number(wpRootEl.style.getPropertyValue('--ag-wp-dim-alpha'));
    assert.ok(Number.isFinite(ra) && ra > 0, 'readingAlpha must be finite');
    assert.ok(Number.isFinite(da) && da > 0, 'dimOverlay must be finite');
    readingAlphas.push(ra);
    dimOverlays.push(da);
  };

  sample();

  // 1) focusin / focusout
  env.doc.dispatchEvent({ type: 'focusin', target: input });
  env.advanceTimers(50);
  assert.equal(env.html.getAttribute('data-ag-prism-wp-focus'), null, 'focusin must not set focus-sink attr');
  assert.equal(env.html.getAttribute('data-ag-wp-refract'), null, 'focusin must never trigger frequent refract sweep');
  sample();
  env.doc.dispatchEvent({ type: 'focusout', target: input });
  env.advanceTimers(50);
  sample();

  // 2) 650ms blank hover (pointermove + 700ms dwell)
  env.doc.dispatchEvent({ type: 'pointermove', clientX: 1200, clientY: 320, target: convSeat });
  env.advanceTimers(700);
  assert.equal(env.html.getAttribute('data-ag-prism-wp-curtain'), null, '650ms hover must not activate gallery curtain');
  sample();

  // 3) agentic-thinking
  aura.setAttribute('data-aura-phase', 'thinking');
  env.advanceTimers(100);
  assert.equal(env.html.getAttribute('data-ag-wp-act'), 'agentic-thinking');
  sample();

  // 4) back to idle + 45s inactivity (must stay focus-coding, no idle-curtain)
  aura.setAttribute('data-aura-phase', 'idle');
  env.advanceTimers(46000);
  assert.equal(env.html.getAttribute('data-ag-wp-act'), 'focus-coding');
  sample();

  // 5) window blur & refocus
  env.sandbox.dispatchEvent({ type: 'blur' });
  env.advanceTimers(100);
  sample();
  env.sandbox.dispatchEvent({ type: 'focus' });
  env.advanceTimers(100);
  sample();

  assert.equal(variance(readingAlphas), 0, `readingAlpha variance must be 0, got ${JSON.stringify(readingAlphas)}`);
  assert.equal(variance(dimOverlays), 0, `dimOverlay variance must be 0, got ${JSON.stringify(dimOverlays)}`);
  assert.ok(capturedActDims.length >= 2, 'stage-bridge must report actDim to WebGL renderer');
  assert.equal(variance(capturedActDims), 0, `WebGL actDim variance must be 0, got ${JSON.stringify(capturedActDims)}`);
  assert.ok(capturedActDims.every((v) => v === 0), 'WebGL actDim must remain 0 across all steady/thinking/blur states');

  // CSS static guardrails: zero think-breathe, zero idle-curtain 0.34, zero curtain 0.68
  const { THEATER_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-theater.js'));
  const { STAGE_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-stages.js'));
  const stageCss = STAGE_CSS_RULES.join('\n');
  assert.equal(THEATER_CSS_RULES.includes('ag-prism-wp-act-think-breathe'), false, 'optics-css-theater must not contain ag-prism-wp-act-think-breathe');
  assert.equal(/idle-curtain[^}]*0\.34/.test(THEATER_CSS_RULES), false, 'optics-css-theater must not dim shell to 0.34 on idle-curtain');
  assert.equal(/wp-curtain[^}]*0\.68/.test(stageCss), false, 'optics-css-stages must not dim shell to 0.68 on wp-curtain');

  client.destroy();
});

// ── b) DNA 按 mediaKey 的 LRU 缓存 ──────────────────────────────────────────────
test('moat-dna-cache: optics-dna LRU cache hits consistently by mediaKey & polarity and evicts oldest at capacity', () => {
  const dnaMod = require(path.join(WP_DIR, 'optics-dna.js'));
  dnaMod.clearDnaCache();

  const frame = makeRgbaFrame(64, 36, (x, y) => (x < 32 ? [240, 88, 128, 255] : [30, 140, 230, 255]));
  const dDark = dnaMod.analyzeArtworkDna(frame, 64, 36, { isLight: false });
  const dLight = dnaMod.analyzeArtworkDna(frame, 64, 36, { isLight: true });

  dnaMod.setCachedDna('local:art-1', false, dDark);
  dnaMod.setCachedDna('local:art-1', true, dLight);

  assert.equal(dnaMod.getCachedDna('local:art-1', false), dDark, 'Cache hit for dark polarity returns exact DNA');
  assert.equal(dnaMod.getCachedDna('local:art-1', true), dLight, 'Cache hit for light polarity stays isolated');
  assert.equal(dnaMod.getCachedDna('local:missing', false), null, 'Unknown mediaKey returns null');

  // Verify LRU eviction beyond MAX_DNA_CACHE_SIZE (64)
  dnaMod.clearDnaCache();
  const cap = dnaMod.MAX_DNA_CACHE_SIZE;
  assert.equal(cap, 64);
  for (let i = 0; i < cap; i++) dnaMod.setCachedDna(`local:k-${i}`, false, { meanLuma: i / 100 });
  // Touch k-0 so k-1 becomes the oldest
  assert.deepEqual(dnaMod.getCachedDna('local:k-0', false), { meanLuma: 0 });
  dnaMod.setCachedDna('local:k-new', false, { meanLuma: 0.99 });
  assert.ok(dnaMod.getCachedDna('local:k-0', false), 'Recently accessed k-0 must remain in LRU cache');
  assert.equal(dnaMod.getCachedDna('local:k-1', false), null, 'Least recently used k-1 must be evicted');
  assert.deepEqual(dnaMod.getCachedDna('local:k-new', false), { meanLuma: 0.99 });
  dnaMod.clearDnaCache();
});

// ── c) 护城河 ① 主体自动避让 + Dock 打开 yieldShiftX ────────────────────────────
test('moat-1-subject-yield: avoids left sidebar and emits negative yieldShiftX when dockOpen=true', () => {
  const vision = require(path.join(WP_DIR, 'optics-vision.js'));
  const leftSubjectPx = makeRgbaFrame(128, 72, (x, y) =>
    x >= 14 && x <= 38 && y >= 14 && y <= 44 ? [242, 184, 154, 255] : [18, 24, 38, 255]
  );
  const lmClosed = { scene: 'conv', viewportW: 1440, viewportH: 900, sidebarWidth: 280, topBarHeight: 68, seatWidth: 1160, colRight: 860, dockOpen: false };
  const lmOpen = { ...lmClosed, dockOpen: true };

  // Warm up V8 JIT and sample median of 5 runs so shared CI runner CPU preemption spikes do not trip steady-state budget
  const coldRes = vision.analyzeSmartComposition(leftSubjectPx, 128, 72, lmClosed);
  assert.ok(coldRes.elapsedMs < 300, `cold smart composition must stay <300ms (got ${coldRes.elapsedMs}ms)`);
  vision.analyzeSmartComposition(leftSubjectPx, 128, 72, lmClosed);

  const closedSamples = [];
  let resClosed = null;
  for (let i = 0; i < 5; i++) {
    resClosed = vision.analyzeSmartComposition(leftSubjectPx, 128, 72, lmClosed);
    closedSamples.push(resClosed.elapsedMs);
  }
  const sortedClosed = closedSamples.slice().sort((a, b) => a - b);
  const medianClosedMs = sortedClosed[2];
  const maxClosedMs = sortedClosed[sortedClosed.length - 1];
  const resOpen = vision.analyzeSmartComposition(leftSubjectPx, 128, 72, lmOpen);

  assert.ok(medianClosedMs < 80 && maxClosedMs < 300, `smart composition median must stay <80ms (median=${medianClosedMs}ms, max=${maxClosedMs}ms)`);
  assert.ok(resClosed.focalX < 0.40, `left subject focalX should be left-biased (got ${resClosed.focalX})`);
  assert.ok(resClosed.subjectYield.focalX > resClosed.focalX * 100, 'Subject yield must nudge left subject rightward away from sidebar');
  assert.equal(resClosed.subjectYield.yieldShiftX, 0, 'dockOpen=false must keep yieldShiftX === 0');
  assert.ok(resOpen.subjectYield.yieldShiftX <= -6 && resOpen.subjectYield.yieldShiftX >= -9.5, `dockOpen=true must yield left (-6%..-9%), got ${resOpen.subjectYield.yieldShiftX}`);

  // Runtime sync with data-testid="ag-prism-dock-host"
  const env = createMoatSandbox({
    framePainter: (x, y) => (x >= 10 && x <= 24 && y >= 8 && y <= 24 ? [242, 184, 154, 255] : [18, 24, 38, 255]),
  });
  env.loadFullL1();
  const dockHost = env.makeNode('div', { 'data-testid': 'ag-prism-dock-host', 'data-dock-open': '0' });
  env.body.appendChild(dockHost);
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/left.png', assetId: 'left-1' }, mediaUrl: 'http://127.0.0.1:45555/wp/left/1', mediaType: 'image' } },
  });
  env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media').dispatchEvent({ type: 'load' });
  assert.equal(env.html.getAttribute('data-ag-dock-open'), '0');
  assert.equal(env.doc.getElementById('ag-prism-wallpaper-root').style.getPropertyValue('--ag-wp-yield-shift-x'), '0%');

  dockHost.setAttribute('data-dock-open', '1');
  env.advanceTimers(40);
  assert.equal(env.html.getAttribute('data-ag-dock-open'), '1');
  const shiftCss = env.doc.getElementById('ag-prism-wallpaper-root').style.getPropertyValue('--ag-wp-yield-shift-x');
  assert.match(shiftCss, /^-[6-9](?:\.\d+)?%$/, `Runtime yieldShiftX CSS var must shift negatively on dock open, got ${shiftCss}`);
  client.destroy();
});

// ── d) 护城河 ② 4 区独立空间明暗场 ──────────────────────────────────────────────
test('moat-2-spatial-zones: clean high-contrast zones stay near 0 while cluttered/low-contrast zones soften independently', () => {
  const vision = require(path.join(WP_DIR, 'optics-vision.js'));
  // Dark host: top/left calm dark (good contrast), center/bottom bright noisy checkerboard (low contrast & cluttered)
  const mixedPx = makeRgbaFrame(128, 72, (x, y) => {
    const inBottom = y >= 58;
    const inCenter = x >= 32 && x < 104 && y >= 10 && y < 58;
    if (inBottom || inCenter) return ((x + y) % 2 === 0) ? [250, 250, 252, 255] : [180, 185, 195, 255];
    return [10, 12, 18, 255];
  });
  const zones = vision.analyzeSpatialLuminanceField(mixedPx, 128, 72, { isLight: false });
  assert.ok(zones.top.alpha <= 0.03, `Calm dark top zone on dark host must be near 0 (got ${zones.top.alpha})`);
  assert.ok(zones.left.alpha < zones.center.alpha, `Calm left (${zones.left.alpha}) must be clearer than bright noisy center (${zones.center.alpha})`);
  assert.ok(zones.center.alpha >= 0.25 && zones.center.alpha <= 0.42, `Cluttered bright center must soften gently (got ${zones.center.alpha})`);
  assert.ok(zones.bottom.alpha >= 0.25 && zones.bottom.alpha <= 0.44, `Cluttered bright bottom must soften gently (got ${zones.bottom.alpha})`);

  // Runtime vars stylesheet emission (--ag-wp-zone-{top,left,center,bottom}-a)
  const env = createMoatSandbox({ framePainter: (x, y) => (y > 22 ? [245, 246, 250, 255] : [10, 12, 18, 255]) });
  env.loadFullL1();
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/z.png', assetId: 'z-1' }, mediaUrl: 'http://127.0.0.1:45555/wp/z/1', mediaType: 'image' } },
  });
  env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media').dispatchEvent({ type: 'load' });
  const varsCss = env.doc.getElementById('ag-prism-wp-vars-css')?.textContent || '';
  const wpZoneRoot = env.doc.getElementById('ag-prism-wallpaper-root');
  const wpZoneDim = wpZoneRoot?.querySelector('.ag-prism-wp-dim');
  assert.ok(wpZoneRoot && wpZoneDim, '#ag-prism-wallpaper-root and .ag-prism-wp-dim must exist');
  for (const z of ['top', 'left', 'center', 'bottom']) {
    assert.equal(varsCss.includes(`--ag-wp-zone-${z}-a`), false, `:root #ag-prism-wp-vars-css must not carry stage var --ag-wp-zone-${z}-a`);
    assert.match(wpZoneRoot.style.getPropertyValue(`--ag-wp-zone-${z}-a`), /^[0-9.]+$/, `#ag-prism-wallpaper-root must set --ag-wp-zone-${z}-a`);
    assert.match(wpZoneDim.style.getPropertyValue(`--ag-wp-zone-${z}-a`), /^[0-9.]+$/, `.ag-prism-wp-dim must set --ag-wp-zone-${z}-a`);
  }
  client.destroy();
});

// ── e) 护城河 ③ HCT/OKLCH 双色管线 + 7 大表面暗/浅/黑白 + CSS 规范 ──────────────
test('moat-3-dual-palette-and-surfaces: Vibrant+Muted, light tinted paper gallery, monochrome silver, anime chroma cap, adaptiveTint=false & 7 surfaces CSS', () => {
  const vision = require(path.join(WP_DIR, 'optics-vision.js'));
  const { SURFACE_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-surfaces.js'));
  const { SECONDARY_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-secondary.js'));

  // 1) Vibrant + Muted extraction & Light B3 tinted paper gallery (L* 92-99, C 0.022-0.052, never 50-75 muddy gray)
  const neonAnimePx = makeRgbaFrame(128, 72, (x, y) => (y < 36 ? [255, 20, 147, 255] : [0, 210, 255, 255]));
  const rawAnime = vision.extractDualPaletteFromRgba(neonAnimePx, 128, 72);
  assert.equal(rawAnime.isMonochrome, false);
  const palLight = vision.resolveDualPaletteTokens(rawAnime, true);
  const palDark = vision.resolveDualPaletteTokens(rawAnime, false);
  assert.ok(palLight.lightTone >= 92 && palLight.lightTone <= 99.5, `Light paper tone must stay in 92-99 (got ${palLight.lightTone})`);
  assert.match(palLight.surfacePaperBg, /,0\.56\)$/, `Light colorful surfacePaperBg must use airy 0.56 tinted paper (got ${palLight.surfacePaperBg})`);
  assert.match(palDark.surfacePaperBg, /,0\.76\)$/, `Dark colorful surfacePaperBg must stay 0.76 (got ${palDark.surfacePaperBg})`);
  const surfLightOklch = vision.srgbToOklch(palLight.surfaceTintRgb);
  const surfDarkOklch = vision.srgbToOklch(palDark.surfaceTintRgb);
  const vibDarkOklch = vision.srgbToOklch(palDark.vibrantRgb);
  assert.ok(surfLightOklch.C >= 0.022 && surfLightOklch.C <= 0.054, `Light surface chroma must carry soft B3 tint 0.022..0.052 (got ${surfLightOklch.C})`);
  assert.ok(surfDarkOklch.C <= 0.048, `Dark surface chroma must be capped <= 0.045 (got ${surfDarkOklch.C})`);
  assert.ok(vibDarkOklch.C <= 0.205, `High-sat anime vibrant chroma must stay within jewel cap (got ${vibDarkOklch.C})`);

  // 2) Monochrome image -> isMonochrome===true, silver neutral (no default blue), data-ag-wp-mono="1"
  const monoPx = makeRgbaFrame(128, 72, (x, y) => {
    const v = 30 + ((x + y) % 160);
    return [v, v, v, 255];
  });
  const rawMono = vision.extractDualPaletteFromRgba(monoPx, 128, 72);
  assert.equal(rawMono.isMonochrome, true);
  const monoDark = vision.resolveDualPaletteTokens(rawMono, false);
  const monoLight = vision.resolveDualPaletteTokens(rawMono, true);
  assert.equal(monoDark.isMonochrome, true);
  assert.match(monoLight.surfacePaperBg, /,0\.58\)$/, `Light monochrome surfacePaperBg must use airy 0.58 paper (got ${monoLight.surfacePaperBg})`);
  assert.match(monoDark.surfacePaperBg, /,0\.78\)$/, `Dark monochrome surfacePaperBg must stay 0.78 (got ${monoDark.surfacePaperBg})`);
  const maxSpread = Math.max(...monoDark.vibrantRgb) - Math.min(...monoDark.vibrantRgb);
  assert.ok(maxSpread <= 18, `Monochrome vibrantRgb must be neutral silver, not default blue (got ${monoDark.vibrantRgb})`);

  // 3) Runtime monochrome attribute & adaptiveTint=false clearing data-ag-wp-adaptive-tint="1"
  const env = createMoatSandbox({ framePainter: (x, y) => { const v = 40 + ((x * 3 + y) % 140); return [v, v, v, 255]; } });
  env.loadFullL1();
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2, adaptiveTint: true,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/mono.png', assetId: 'mono-1' }, mediaUrl: 'http://127.0.0.1:45555/wp/mono/1', mediaType: 'image' } },
  });
  env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media').dispatchEvent({ type: 'load' });
  assert.equal(env.html.getAttribute('data-ag-wp-mono'), '1', 'Monochrome wallpaper must set data-ag-wp-mono="1"');
  assert.equal(env.html.getAttribute('data-ag-wp-adaptive-tint'), '1');

  client.applyConfig({
    enabled: true, schemaVersion: 2, adaptiveTint: false,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/mono.png', assetId: 'mono-1' }, mediaUrl: 'http://127.0.0.1:45555/wp/mono/1', mediaType: 'image' } },
  });
  assert.notEqual(env.html.getAttribute('data-ag-wp-adaptive-tint'), '1', 'adaptiveTint=false must clear data-ag-wp-adaptive-tint="1"');
  client.destroy();

  // 4) optics-css-surfaces.js + optics-css-secondary.js 7 surfaces dark+light + strict CSS hygiene
  const cssText = SURFACE_CSS_RULES.join('\n');
  const secCssText = SECONDARY_CSS_RULES.join('\n');
  const combinedRules = SURFACE_CSS_RULES.concat(SECONDARY_CSS_RULES);
  const combinedCss = combinedRules.join('\n');
  assertCssHygiene(cssText, 'optics-css-surfaces.js');
  assertCssHygiene(secCssText, 'optics-css-secondary.js');
  assertFileHygiene([path.join(WP_DIR, 'optics-css-surfaces.js'), path.join(WP_DIR, 'optics-css-secondary.js')]);
  assert.equal(/[^\x00-\x7F]/.test(combinedCss), false, 'SURFACE_CSS_RULES + SECONDARY_CSS_RULES must be 100% ASCII');
  assert.equal(combinedCss.includes(':has('), false, '0 :has(');
  for (const rule of combinedRules) {
    if (rule.startsWith('@keyframes')) continue;
    const selPart = (rule.startsWith('@media') ? rule.slice(rule.indexOf('{') + 1) : rule).split('{')[0].replace(/\[[^\]]*\]/g, '');
    assert.equal(/\*/.test(selPart), false, `0 universal * selector in rule: ${selPart}`);
  }
  assert.equal(/\bsteps\s*\(/i.test(combinedCss), false, '0 stepped animations');

  const { WALLPAPER_CSS } = require(path.join(WP_DIR, 'optics-css.js'));
  const sevenSurfaces = [
    '[data-testid="conversation-row-sidebar"]',
    '[data-ag-cs-overview-shell="1"]',
    '.surface-composer-card',
    '[role="menu"]',
    '[role="dialog"]',
    '[data-testid="thinking-collapsible-trigger"]',
    '[data-main-content-header="true"]',
  ];
  const isLightRule = (r) => r.includes('data-ag-wp-live="light"') || (r.includes('[data-ag-cs-theme="light"]') && !r.includes(':not([data-ag-cs-theme="light"])'));
  const lightDeltaBytes = combinedRules.filter(isLightRule).join('\n').length;
  assert.ok(lightDeltaBytes > 0 && lightDeltaBytes <= 2048, `#321 surfaces+secondary light rules must stay compact <= 2 KB (got ${lightDeltaBytes} B)`);
  for (const sel of sevenSurfaces) {
    assert.ok(combinedCss.includes(sel), `surfaces+secondary CSS must style surface ${sel}`);
  }
  const videoNoFilterRule = SURFACE_CSS_RULES.find(
    (r) => r.includes('video:not(.ag-prism-wp-raw-mirror)') && !r.includes('[data-ag-wp-video-blur="1"]')
  );
  const videoBlurOptInRule = SURFACE_CSS_RULES.find(
    (r) => r.includes('[data-ag-wp-video-blur="1"]') && r.includes('video:not(.ag-prism-wp-raw-mirror)')
  );
  assert.ok(videoNoFilterRule && videoNoFilterRule.includes('filter:none !important;'), '<video> must default to filter:none !important');
  assert.ok(videoBlurOptInRule && videoBlurOptInRule.includes('filter:blur(var(--ag-prism-wp-blur,0px)) !important;'), '<video> blur must require [data-ag-wp-video-blur="1"]');

  // Overview panel host protection: NEVER painted or blurred; real frosted glass lives on [data-ag-cs-overview-shell="1"]::before
  const hostRules = SURFACE_CSS_RULES.filter((r) => r.includes('[data-testid="overview-panel-host"]'));
  assert.equal(hostRules.length, 1, 'overview-panel-host must only appear in its explicit transparent protection rule');
  assert.ok(
    hostRules[0].includes('background:transparent !important;') &&
    hostRules[0].includes('backdrop-filter:none !important;'),
    'overview-panel-host protection rule must force transparent background and backdrop-filter:none'
  );
  const overviewBeforeDark = SURFACE_CSS_RULES.some(
    (r) => !isLightRule(r) && /\[data-ag-cs-overview-shell="1"\][^{]*::before/.test(r) && r.includes('blur(22px)')
  );
  assert.equal(overviewBeforeDark, true, 'Dark overview glass must target [data-ag-cs-overview-shell="1"]::before');
  const baseOverviewBefore = WALLPAPER_CSS.split('\n').filter(
    (r) => /\[data-ag-cs-overview-shell="1"\][^{]*::before/.test(r) && r.includes('content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;')
  );
  assert.ok(baseOverviewBefore.length >= 2, 'Both optics-css base & adaptive surfaces ::before rules must define full positioned pseudo-element geometry for palette=host & adaptiveTint=false');

  // Adaptive CSS vars + sidebar beam pseudo-elements (zero duplicate inset stripe) + running row & 300Hz GPU spinners
  for (const tok of [
    '--_sb:', '--_sg:', '--_rb:', '--ag-cs-run-wash:', '--_rr:', '--ag-cs-run-core:', '--ag-cs-run-star:', '--_rs:', '--_ro:',
    '[data-ag-cs-row-running="1"]',
    '[data-testid="status-loading-spinner"]',
    '[data-agent-state-dot]',
  ]) {
    assert.ok(cssText.includes(tok), `SURFACE_CSS_RULES must override ${tok}`);
  }
  assert.equal(cssText.includes('inset 2.5px 0 0 0'), false, 'Sidebar selected host must not draw duplicate inset 2.5px stripe');
  assert.equal(
    SURFACE_CSS_RULES.some((r) => /\[data-selected="true"\]:not\(\[data-ag-cs-row-running="1"\]\)[^{]*::after/.test(r) && r.includes('var(--_sb)')),
    true,
    'Selected sidebar row ::after must explicitly override background with var(--_sb)'
  );
  assert.equal(
    SURFACE_CSS_RULES.some((r) => /\[data-ag-cs-row-running="1"\]\[data-selected="true"\][^{]*::before/.test(r) && r.includes('var(--_rb)')),
    true,
    'Running selected sidebar row ::before must explicitly override background with var(--_rb)'
  );
  assert.equal(
    WALLPAPER_CSS.includes('[data-testid="right-cluster-fade"]') && WALLPAPER_CSS.includes('div.right-full'),
    true,
    'WALLPAPER_CSS must clear right-cluster-fade and right-full dark blocks'
  );
  // Zero residue when wallpaper is off: every non-at-rule in SURFACE_CSS_RULES + SECONDARY_CSS_RULES must be scoped to html[data-ag-wp-live...] or html[data-ag-prism-wallpaper="on"]
  for (const rule of combinedRules) {
    if (rule.startsWith('@keyframes') || rule.startsWith('@media')) continue;
    assert.ok(
      rule.startsWith('html[data-ag-wp-live') || rule.startsWith('html[data-ag-prism-wallpaper="on"]'),
      `Every surfaces/secondary rule must stay strictly scoped under wallpaper live/on: ${rule.slice(0, 80)}`
    );
  }
  // Wave G Fig.7: frequent 420ms focus/click refraction sweep completely removed
  assert.equal(cssText.includes('ag-prism-wp-refract-sweep'), false, '420ms refraction sweep keyframes must be completely removed');
  assert.equal(cssText.includes('data-ag-wp-refract'), false, 'data-ag-wp-refract CSS rules must be completely removed');
});

// ── f) 护城河 ⑤ 沉浸赏图（Alt+Shift+V / 双击空白 / Esc / destroy 清理）──────────
test('moat-5-hold-to-admire: Alt+Shift+V and double-click blank toggle data-ag-wp-admire="1", Esc/repeat/destroy clean up', () => {
  // Confirm wallpaper-admire.js lives in L1 (never L0) and stays <= 150 lines
  assert.equal(WALLPAPER_L0_FILES.includes('vendor/wallpaper/wallpaper-admire.js'), false, 'wallpaper-admire.js must NEVER be in WALLPAPER_L0_FILES');
  const idxAdmire = WALLPAPER_L1_RUNTIME_FILES.indexOf('vendor/wallpaper/wallpaper-admire.js');
  const idxRuntime = WALLPAPER_L1_RUNTIME_FILES.indexOf('vendor/wallpaper/wallpaper-runtime.js');
  assert.ok(idxAdmire >= 0 && idxAdmire === idxRuntime - 1, 'wallpaper-admire.js must be registered immediately before wallpaper-runtime.js in L1');
  const admireSrc = fs.readFileSync(path.join(WP_DIR, 'wallpaper-admire.js'), 'utf8');
  assert.ok(admireSrc.split('\n').length <= 150, 'wallpaper-admire.js must be <= 150 lines');
  assertFileHygiene([path.join(WP_DIR, 'wallpaper-admire.js')]);

  const env = createMoatSandbox();
  env.loadFullL1();
  const shell = env.makeNode('div', { class: 'agy-shell' });
  const convSeat = env.makeNode('div', { 'data-ag-cs-conv-seat': '1' });
  const blankDiv = env.makeNode('div', { class: 'blank-space' });
  const btn = env.makeNode('button');
  convSeat.appendChild(blankDiv);
  convSeat.appendChild(btn);
  shell.appendChild(convSeat);
  env.body.appendChild(shell);

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2,
    slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } } },
  });

  // 1) Alt+Shift+V enters admire; pressing again exits
  env.doc.dispatchEvent({ type: 'keydown', key: 'V', altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, repeat: false, target: blankDiv });
  assert.equal(env.html.getAttribute('data-ag-wp-admire'), '1', 'Alt+Shift+V must set data-ag-wp-admire="1"');
  env.doc.dispatchEvent({ type: 'keyup', key: 'v' });
  assert.equal(env.html.getAttribute('data-ag-wp-admire'), '1', 'Quick tap Alt+Shift+V stays toggled on');
  env.doc.dispatchEvent({ type: 'keydown', key: 'v', altKey: true, shiftKey: true, ctrlKey: false, metaKey: false, repeat: false, target: blankDiv });
  assert.equal(env.html.getAttribute('data-ag-wp-admire'), null, 'Second Alt+Shift+V must clear data-ag-wp-admire');

  // 2) Double-click on interactive button must NOT trigger admire
  env.doc.dispatchEvent({ type: 'dblclick', target: btn });
  assert.equal(env.html.getAttribute('data-ag-wp-admire'), null, 'Double-click on button must not trigger admire');

  // 3) Double-click on blank area triggers admire; Escape exits
  env.doc.dispatchEvent({ type: 'dblclick', target: blankDiv });
  assert.equal(env.html.getAttribute('data-ag-wp-admire'), '1', 'Double-click blank area must set data-ag-wp-admire="1"');
  env.doc.dispatchEvent({ type: 'keydown', key: 'Escape', target: blankDiv });
  assert.equal(env.html.getAttribute('data-ag-wp-admire'), null, 'Escape must exit admire mode');

  // 4) destroy() cleans up active admire mode, timers, observers, and listeners
  env.doc.dispatchEvent({ type: 'dblclick', target: blankDiv });
  assert.equal(env.html.getAttribute('data-ag-wp-admire'), '1');
  client.destroy();
  assert.equal(env.html.getAttribute('data-ag-wp-admire'), null, 'destroy() must remove data-ag-wp-admire');
  assert.equal(env.html.getAttribute('data-ag-wp-refract'), null, 'destroy() must remove data-ag-wp-refract');
  assert.equal(env.getActiveObservers(), 0, 'destroy() must disconnect all observers');
  assert.equal(env.getListenerCount(), 0, 'destroy() must remove all listeners');
});

// ── g) Wave F 线 2：和纸浮岛、4 色珍珠棱镜光谱、气质导演、右上角羽化与 0 残留 ────
test('wave-f-line2: prism 4-color spectrum, persona director, washi floating islands, titlebar air-feather & zero residue', () => {
  const vision = require(path.join(WP_DIR, 'optics-vision.js'));
  const { STAGE_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-stages.js'));
  const { SURFACE_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-surfaces.js'));
  const { SECONDARY_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-secondary.js'));
  const { WALLPAPER_CSS, HTML_ATTRS, CSS_VARS } = require(path.join(WP_DIR, 'optics-css.js'));

  // 1) derivePrismSpectrumTokens (chromatic dark/light + monochrome Leica silver) & classifyWallpaperPersona
  const sw = [
    { rgb: [240, 82, 138], hex: '#f0528a' },
    { rgb: [66, 152, 245], hex: '#4298f5' },
    { rgb: [245, 178, 66], hex: '#f5b242' },
    { rgb: [72, 202, 158], hex: '#48ca9e' },
  ];
  const color = require(path.join(WP_DIR, 'optics-color.js'));
  const spDark = vision.derivePrismSpectrumTokens(sw, [240, 82, 138], false, false);
  const spLight = vision.derivePrismSpectrumTokens(sw, [240, 82, 138], true, false);
  const spMonoDark = vision.derivePrismSpectrumTokens(sw, [160, 160, 160], false, true);
  const spMonoLight = vision.derivePrismSpectrumTokens(sw, [160, 160, 160], true, true);
  for (const key of ['sp0', 'sp1', 'sp2', 'sp3']) {
    for (const sp of [spDark, spLight, spMonoDark, spMonoLight]) {
      assert.match(sp[key].hex, /^#[0-9a-f]{6}$/i);
      assert.match(sp[key].tuple, /^\d+,\d+,\d+$/);
      assert.equal(sp[key].rgb.length, 3);
    }
    const okD = vision.srgbToOklch(spDark[key].rgb);
    assert.ok(okD.L >= 0.70 && okD.L <= 0.94, `Dark prism ${key} must stay in legible luminance range (L=${okD.L}, C=${okD.C})`);
    const okL = vision.srgbToOklch(spLight[key].rgb);
    assert.ok(okL.L >= 0.50 && okL.L <= 0.94, `Light prism ${key} must stay in legible luminance range (L=${okL.L}, C=${okL.C})`);
    const okMd = vision.srgbToOklch(spMonoDark[key].rgb);
    const okMl = vision.srgbToOklch(spMonoLight[key].rgb);
    assert.ok(okMd.L >= 0.70 && okMd.L <= 0.96, `Dark mono prism ${key} must maintain clear silver luminance (L=${okMd.L}, C=${okMd.C})`);
    assert.ok(okMl.L >= 0.42 && okMl.L <= 0.94, `Light mono prism ${key} must maintain legible slate/pearl luminance (L=${okMl.L}, C=${okMl.C})`);
  }
  // Wave M / Wave N: warm & minimal-editorial light mode disperse cleanly without muddy yellow-gray
  const spWarmLight = vision.derivePrismSpectrumTokens([{ rgb: [204, 162, 108] }], [204, 162, 108], true, false);
  const spMinEdLight = vision.derivePrismSpectrumTokens(sw, [240, 82, 138], true, false, 'minimal-editorial');
  for (const sp4 of [spWarmLight, spMinEdLight]) {
    const hs = ['sp0', 'sp1', 'sp2', 'sp3'].map((k) => vision.srgbToOklch(sp4[k].rgb));
    assert.ok(hs.every((o) => o.L >= 0.50 && o.L <= 0.94), `Light dispersion must hold legible luminance L in [0.50,0.94] (got ${JSON.stringify(hs)})`);
  }
  // Wave J Track A: minimal-editorial light brand accent uses slate-cerulean (instead of charcoal #484138)
  const minEdBrandLight = color.deriveBrandAccentTokens([204, 162, 108], true, 'minimal-editorial');
  assert.equal(minEdBrandLight.isMinimal, true);
  assert.notEqual(minEdBrandLight.hex.toLowerCase(), '#484138', 'Light minimal-editorial brand must not fall back to charcoal #484138');
  assert.ok(minEdBrandLight.rgb[2] > minEdBrandLight.rgb[0] && minEdBrandLight.oklch.H >= 210 && minEdBrandLight.oklch.H <= 260 && minEdBrandLight.oklch.C >= 0.05 && minEdBrandLight.oklch.C <= 0.09, `Light minimal-editorial brand must be slate-cerulean (got ${minEdBrandLight.hex}, H=${minEdBrandLight.oklch.H}, C=${minEdBrandLight.oklch.C})`);
  // v1.1.0 (#321): dark prism spectrum keeps #FFFFFFE8 white core; light prism keeps jewel-ink spectrum <= 1 KB
  const darkPrismRule = SURFACE_CSS_RULES.find((r) => r.includes('data-ag-wp-live="dark"') && r.includes('--_ps:'));
  assert.ok(darkPrismRule && darkPrismRule.includes('--_ps:#FFFFFFE8,'), 'Dark prism spectrum --_ps must keep #FFFFFFE8 white core');
  const lightSurfaceRules = SURFACE_CSS_RULES.filter((r) => r.includes('data-ag-wp-live="light"'));
  assert.ok(lightSurfaceRules.length === 1 && Buffer.byteLength(lightSurfaceRules[0], 'utf8') < 1024, 'v1.1.0 SURFACE_CSS_RULES must expose compact light jewel-ink prism rule (< 1 KB)');
  const validPersonas = new Set(['mono', 'washi', 'achromatic-silver', 'muted-pastel', 'monochrome-jewel', 'duotone-contrast', 'polychrome-prism']);
  assert.ok(['mono', 'achromatic-silver'].includes(vision.classifyWallpaperPersona({ meanChroma: 0.01 }, false, true)));
  assert.ok(['mono', 'achromatic-silver'].includes(vision.classifyWallpaperPersona({ meanChroma: 0.01 }, true, true)));
  assert.ok(validPersonas.has(vision.classifyWallpaperPersona({ meanChroma: 0.10 }, true, false)));
  assert.ok(validPersonas.has(vision.classifyWallpaperPersona({ meanChroma: 0.10 }, false, false)));

  // 2) HTML_ATTRS & CSS_VARS contract completeness
  for (const attr of ['data-ag-wp-tint', 'data-ag-wp-persona', 'data-ag-wp-bright-veil', 'data-ag-wp-sb-scrolled']) {
    assert.equal(HTML_ATTRS.includes(attr), true, `HTML_ATTRS must include ${attr}`);
  }
  for (const v of [
    '--ag-wp-prism-0', '--ag-wp-prism-1', '--ag-wp-prism-2', '--ag-wp-prism-3',
    '--ag-wp-prism-0-rgb', '--ag-wp-prism-1-rgb', '--ag-wp-prism-2-rgb', '--ag-wp-prism-3-rgb',
    '--ag-wp-titlebar-overlay-bg', '--ag-wp-titlebar-overlay-rgb', '--ag-wp-titlebar-overlay-fg',
  ]) {
    assert.equal(CSS_VARS.includes(v), true, `CSS_VARS must include ${v}`);
  }
  assert.equal(CSS_VARS.includes('--ag-wp-washi-rgb'), false, 'Deprecated --ag-wp-washi-rgb must be removed from CSS_VARS');
  assert.equal(CSS_VARS.includes('--ag-wp-light-veil-a'), false, 'Deprecated --ag-wp-light-veil-a must be removed from CSS_VARS');

  // 3) CSS rules: Wave H gestalt light/dark baseline + P0-0 zero autoscroll-viewport mask-image + Fig.2/3/4/7 safe micro-ports
  const stageCss = STAGE_CSS_RULES.join('\n');
  const surfCss = SURFACE_CSS_RULES.join('\n');
  assertCssHygiene(stageCss, 'STAGE_CSS_RULES');
  assertCssHygiene(surfCss, 'SURFACE_CSS_RULES');
  assert.equal(WALLPAPER_CSS.includes('text-shadow:0 1px 2px rgba(255,255,255,0.78)'), false, 'Wave H light prose must have 0 white text-shadow');
  assert.equal(WALLPAPER_CSS.includes('0 0 12px rgba(255,255,255,0.92)'), false, 'WALLPAPER_CSS must not include 3-layer white LIGHT_HALO');
  assert.equal(WALLPAPER_CSS.includes('calc(100% - 220px)'), false);
  assert.equal(WALLPAPER_CSS.includes('calc(100% - 130px)'), false);
  // P0-0, K1-A & Wave N: autoscroll-viewport must NEVER receive mask-image, paint containment, or content-visibility:auto (only safe contain:layout style + clear-mode scroll-padding-top / inner child padding-top)
  const vpRules = WALLPAPER_CSS.split('\n').filter((l) => l.includes('autoscroll-viewport'));
  assert.ok(vpRules.length >= 1 && vpRules.length <= 3 && vpRules.some((l) => l.includes('contain:layout style !important;')), 'autoscroll-viewport may only set safe contain:layout style & header-bleed scroll/child padding');
  assert.equal(vpRules.some((l) => /mask-image|content-visibility\s*:|contain:[^;}]*paint/i.test(l)), false, 'autoscroll-viewport must never inject mask-image, paint containment or content-visibility:auto');
  assert.equal(/\[data-testid="autoscroll-viewport"\][^}]*mask-image/i.test(WALLPAPER_CSS), false, 'autoscroll-viewport must have 0 mask-image rules');
  for (const m of WALLPAPER_CSS.matchAll(/saturate\((\d+)%\)/g)) {
    assert.ok(Number(m[1]) <= 125, `WALLPAPER_CSS saturate must stay <= 125% (got ${m[0]})`);
  }
  // Fig.2: composer placeholder ghost-text fix in style.css + text-shadow exemption in stages
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.equal(styleCss.includes('p[data-ag-cs-placeholder]{font-size:0!important;line-height:0!important;color:transparent!important;text-shadow:none!important;opacity:1!important}'), true);
  assert.equal(styleCss.includes('p[data-ag-cs-placeholder]::before{display:block;font-size:14px;line-height:24px;content:attr(data-ag-cs-placeholder);color:var(--placeholder);font-family:var(--font-sans)}'), true);
  assert.equal(stageCss.includes('p[data-lexical-placeholder="true"][data-ag-cs-placeholder]'), true);
  assert.equal(stageCss.includes('.surface-composer-card'), true);
  // Fig.3: sidebar hover actions transparent & right-end title mask fade
  assert.equal(WALLPAPER_CSS.includes('.agy-row-actions') && WALLPAPER_CSS.includes('.agy-row-shortcut-badge'), true);
  assert.equal(WALLPAPER_CSS.includes('mask-image:linear-gradient(to right,#000 calc(100% - 76px),transparent calc(100% - 8px))'), true);
  // Fig.4: conversation-navigator vertical dots adapt to wallpaper prism spectrum (including Moonlight Opal)
  for (const navTok of ['--_nd:', '--_na:', '--_ng:', 'nav[data-testid="conversation-navigator"]']) {
    assert.equal(surfCss.includes(navTok), true, `SURFACE_CSS_RULES must adapt conversation-navigator with ${navTok}`);
  }
  // Fig.7: zero refract attribute or sweep animation in HTML_ATTRS / CSS
  assert.equal(HTML_ATTRS.includes('data-ag-wp-refract'), false, 'HTML_ATTRS must drop data-ag-wp-refract');
  assert.equal(WALLPAPER_CSS.includes('ag-prism-wp-refract-sweep'), false, 'WALLPAPER_CSS must drop ag-prism-wp-refract-sweep');
  for (const tok of [
    'calc(100% - 260px)',
    'calc(100% - 145px)',
    'calc(100% - 137px)',
    '--ag-wp-titlebar-overlay-rgb',
    '--ag-wp-titlebar-overlay-bg',
  ]) {
    assert.equal(stageCss.includes(tok), true, `STAGE_CSS_RULES must include topbar air-feather token ${tok}`);
  }
  const surfAndSecCss = SURFACE_CSS_RULES.concat(SECONDARY_CSS_RULES).join('\n');
  for (const tok of [
    '--ag-prism-cobalt:', '--ag-prism-iris:', '--ag-prism-coral:', '--ag-prism-amber:',
    '--_ps:', '--_x4:', '--_sb:', '--_rr:', '--_rb:',
    '[data-testid="thinking-collapsible-trigger"]',
    '[data-testid="worked-for-collapsible"]',
    '[data-testid="tool-group-collapsible"]',
    '[data-testid="thinking-collapsible-trigger"][aria-expanded="true"]+div',
    '[data-testid="tool-group-collapsible"][aria-expanded="true"]+div',
    '[data-step-index]>div.min-w-0.grow>div.rounded-xl.border',
    '[data-step-rows="true"]>[data-step-index]>div.min-w-0.grow>div.flex.flex-col>div.group.min-h-8',
    '[data-step-rows="true"]>[data-step-index]>div.min-w-0.grow>div.flex.flex-col>div.flex.text-muted-foreground',
    '[data-testid="cascade-system-message-toolbar"]',
    '[data-testid="user-message-actions"]',
    '[data-hover-card-popup]',
    '[data-testid="model-selector-trigger"]',
    '[data-ces-part="trigger-effort"]',
    '.ag-pp-mini-keycap',
  ]) {
    assert.equal(surfAndSecCss.includes(tok), true, `SURFACE_CSS_RULES+SECONDARY_CSS_RULES must include ${tok}`);
  }
  assert.equal(SURFACE_CSS_RULES.some((r) => r.includes('[data-ag-wp-persona="darkroom"]')), false, 'Dead darkroom persona rule must be removed');
  // Never paint overview-panel-host (only 1 protection rule), conversation-view, agent-response, or turn-content
  assert.equal(SURFACE_CSS_RULES.filter((r) => r.includes('[data-testid="overview-panel-host"]')).length, 1);
  for (const forbidden of ['[data-testid="conversation-view"]', '[data-testid="agent-response"]', '[data-turn-content]']) {
    assert.equal(surfCss.includes(forbidden), false, `SURFACE_CSS_RULES must never paint ${forbidden}`);
  }
  for (const rule of SURFACE_CSS_RULES) {
    if (rule.startsWith('@keyframes') || rule.startsWith('@media')) continue;
    assert.ok(rule.startsWith('html[data-ag-wp-live') || rule.startsWith('html[data-ag-prism-wallpaper="on"]'));
    const selPart = rule.split('{')[0].replace(/\[[^\]]*\]/g, '');
    assert.equal(/\*/.test(selPart), false, `0 bare * selector in ${selPart}`);
  }

  // 4) Runtime emission of prism/overlay/washi vars, data-ag-wp-tint & persona, CustomEvent dispatch, and 0-residue teardown
  const events = [];
  const env = createMoatSandbox({
    framePainter: (x, y, w, h) => (x >= w * 0.78 && y < h * 0.12 ? [242, 232, 218, 255] : [220, 74, 148, 255]),
  });
  env.loadFullL1();
  env.sandbox.addEventListener('ag-prism-wp-vars-updated', (ev) => events.push(ev.detail));
  env.html.setAttribute('data-ag-cs-theme', 'dark');

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2, adaptiveTint: true,
    slots: {
      dark: { source: { kind: 'local', path: 'C:/art/prism.png', assetId: 'prism-1' }, mediaUrl: 'http://127.0.0.1:45555/wp/prism/1', mediaType: 'image' },
      light: { source: { kind: 'local', path: 'C:/art/prism-l.png', assetId: 'prism-2' }, mediaUrl: 'http://127.0.0.1:45555/wp/prism/2', mediaType: 'image' },
    },
  });
  env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media').dispatchEvent({ type: 'load' });
  assert.equal(env.html.getAttribute('data-ag-wp-tint'), '1');
  assert.ok(validPersonas.has(env.html.getAttribute('data-ag-wp-persona')), `Dark runtime persona must be valid (got ${env.html.getAttribute('data-ag-wp-persona')})`);
  const getVarsTag = () => env.doc.getElementById('ag-prism-wp-vars-css');
  const readCssVar = (name) => {
    const css = getVarsTag()?.textContent || '';
    const m = new RegExp(`${name.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}:([^;}\\n]+)`).exec(css);
    return m ? m[1].trim() : '';
  };
  for (let i = 0; i < 4; i++) {
    assert.match(readCssVar(`--ag-wp-prism-${i}`), /^#[0-9a-f]{6}$/i);
    assert.match(readCssVar(`--ag-wp-prism-${i}-rgb`), /^\d+,\d+,\d+$/);
    assert.equal(env.html.style.getPropertyValue(`--ag-wp-prism-${i}`), '', 'html.style must not double-write --ag-wp-prism-*');
  }
  assert.match(readCssVar('--ag-wp-titlebar-overlay-bg'), /^#[0-9a-f]{6}$/i);
  assert.match(readCssVar('--ag-wp-titlebar-overlay-rgb'), /^\d+,\d+,\d+$/);
  assert.ok(['#FAFAFA', '#18181B'].includes(readCssVar('--ag-wp-titlebar-overlay-fg')));
  assert.ok(events.length >= 1, 'Must dispatch ag-prism-wp-vars-updated event');
  const lastDark = events[events.length - 1];
  assert.equal(lastDark.tint, '1');
  assert.ok(validPersonas.has(lastDark.persona), `Event dark persona must be valid (got ${lastDark.persona})`);
  assert.match(lastDark.overlayBg, /^#[0-9a-f]{6}$/i);
  assert.ok(['#FAFAFA', '#18181B'].includes(lastDark.overlayFg));

  // Active wallpaper reflects host light polarity dynamically via data-ag-wp-live="light"
  env.html.setAttribute('data-ag-cs-theme', 'light');
  client.previewVisualVars({});
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'light');
  assert.ok(validPersonas.has(env.html.getAttribute('data-ag-wp-persona')), `Unified dark persona must stay valid (got ${env.html.getAttribute('data-ag-wp-persona')})`);

  // adaptiveTint=false -> data-ag-wp-tint="0", clears data-ag-wp-persona & --ag-wp-prism-*
  client.applyConfig({ enabled: true, schemaVersion: 2, adaptiveTint: false, slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } } } });
  assert.equal(env.html.getAttribute('data-ag-wp-tint'), '0');
  assert.equal(env.html.getAttribute('data-ag-wp-persona'), null, 'adaptiveTint=false must clear data-ag-wp-persona');
  for (let i = 0; i < 4; i++) {
    assert.equal(readCssVar(`--ag-wp-prism-${i}`), '', `adaptiveTint=false must clear --ag-wp-prism-${i} from vars tag`);
    assert.equal(readCssVar(`--ag-wp-prism-${i}-rgb`), '', `adaptiveTint=false must clear --ag-wp-prism-${i}-rgb from vars tag`);
    assert.equal(env.html.style.getPropertyValue(`--ag-wp-prism-${i}`), '', `adaptiveTint=false must keep html.style clear of --ag-wp-prism-${i}`);
  }

  // destroy() -> 0 residue across all new vars & attrs + dispatches cleared ag-prism-wp-vars-updated
  const eventsBeforeDestroy = events.length;
  client.destroy();
  assert.ok(events.length > eventsBeforeDestroy, 'destroy() must dispatch ag-prism-wp-vars-updated for overlay/rim restore');
  assert.equal(events[events.length - 1].tint, '0');
  assert.equal(events[events.length - 1].persona, null);
  assert.equal(events[events.length - 1].overlayBg, '');
  assert.equal(env.html.getAttribute('data-ag-wp-tint'), null);
  assert.equal(env.html.getAttribute('data-ag-wp-persona'), null);
  assert.equal(getVarsTag(), null, 'destroy() must remove #ag-prism-wp-vars-css');
  for (const k of ['--ag-wp-prism-0', '--ag-wp-prism-3-rgb', '--ag-wp-titlebar-overlay-bg', '--ag-wp-titlebar-overlay-fg']) {
    assert.equal(env.html.style.getPropertyValue(k), '', `destroy() must clear ${k}`);
  }
});

// ── h) Wave I：A2 单细线时间轴 × B3 柔彩纸感画廊 × 可滚内嵌柔底槽 & 0 回归 ────
test('wave-i-a2-timeline-b3-gallery-and-trough: secondary module registration, zero nesting, bare toolbar, B3 light paper gallery, no side-panel double stack & recessed scrollable trough', () => {
  const { WALLPAPER_CSS, WALLPAPER_CSS_DARK, WALLPAPER_CSS_LIGHT, HTML_ATTRS } = require(path.join(WP_DIR, 'optics-css.js'));
  const { STAGE_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-stages.js'));
  const { SURFACE_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-surfaces.js'));
  const { SECONDARY_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-secondary.js'));
  const color = require(path.join(WP_DIR, 'optics-color.js'));
  const tokens = require(path.join(WP_DIR, 'optics-tokens.js'));
  const isDarkRule = (r) => r.includes('html[data-ag-wp-live="dark"]') || r.includes(':not([data-ag-cs-theme="light"])');
  const isLightRule = (r) => r.includes('html[data-ag-wp-live="light"]') || (r.includes('[data-ag-cs-theme="light"]') && !r.includes(':not([data-ag-cs-theme="light"])'));

  // #321 Luminous Veil: WALLPAPER_CSS_DARK remains pure dark while WALLPAPER_CSS includes <= 2.5 KB light veil layer
  const notCount = (WALLPAPER_CSS.match(/:not\(/g) || []).length;
  assert.ok(notCount < 150, `WALLPAPER_CSS :not( count must be < 150 (got ${notCount})`);
  assert.equal(WALLPAPER_CSS_DARK.includes('data-ag-wp-live="light"'), false, 'WALLPAPER_CSS_DARK must stay pure dark');
  assert.equal(WALLPAPER_CSS.includes('data-ag-wp-live="light"'), true, '#321 WALLPAPER_CSS must include Luminous Veil light layer');
  assert.ok(Buffer.byteLength(WALLPAPER_CSS, 'utf8') - Buffer.byteLength(WALLPAPER_CSS_DARK, 'utf8') <= 2650, '#321 light CSS delta must stay compact <= 2.6 KB');
  assert.equal(WALLPAPER_CSS_LIGHT, undefined, 'WALLPAPER_CSS_LIGHT dead alias must be removed');

  // 0) Architecture split: optics-css-secondary.js registered in L1 immediately after optics-css-surfaces.js and before optics-css.js
  const idxSurf = WALLPAPER_L1_RUNTIME_FILES.indexOf('vendor/wallpaper/optics-css-surfaces.js');
  const idxSec = WALLPAPER_L1_RUNTIME_FILES.indexOf('vendor/wallpaper/optics-css-secondary.js');
  const idxCss = WALLPAPER_L1_RUNTIME_FILES.indexOf('vendor/wallpaper/optics-css.js');
  assert.ok(idxSurf >= 0 && idxSec === idxSurf + 1 && idxSec < idxCss, 'optics-css-secondary.js must sit after optics-css-surfaces.js and before optics-css.js in WALLPAPER_L1_RUNTIME_FILES');
  assert.equal(WALLPAPER_L0_FILES.includes('vendor/wallpaper/optics-css-secondary.js'), false, 'optics-css-secondary.js must never enter L0');

  // 1) Permanent guardrail: 0 occurrences of ag-prism-wp-pulse-line across vendor/wallpaper/*.js and WALLPAPER_CSS
  for (const fname of fs.readdirSync(WP_DIR)) {
    if (!fname.endsWith('.js')) continue;
    const src = fs.readFileSync(path.join(WP_DIR, fname), 'utf8');
    assert.equal(src.includes('ag-prism-wp-pulse-line'), false, `vendor/wallpaper/${fname} must have 0 ag-prism-wp-pulse-line references`);
  }
  assert.equal(WALLPAPER_CSS.includes('ag-prism-wp-pulse-line'), false, 'WALLPAPER_CSS must drop #ag-prism-wp-pulse-line');
  assert.equal(WALLPAPER_CSS.includes('ag-prism-wp-pulse-think'), false, 'WALLPAPER_CSS must drop pulse-think keyframes');
  assert.equal(HTML_ATTRS.includes('data-ag-prism-wp-pulse'), false, 'HTML_ATTRS must drop data-ag-prism-wp-pulse');

  const surfCss = SURFACE_CSS_RULES.join('\n');
  const secCss = SECONDARY_CSS_RULES.join('\n');
  const stageCss = STAGE_CSS_RULES.join('\n');

  // 2) T1: Bare action bar (cascade-system-message-toolbar & user-message-actions) + A2 single-hairline timeline + descendant strip
  assert.equal(surfCss.includes('[data-testid="cascade-system-message-toolbar"]'), false, 'optics-css-surfaces.js must not style cascade-system-message-toolbar');
  const bareToolbarRule = SECONDARY_CSS_RULES.find(
    (r) => r.includes('[data-testid="cascade-system-message-toolbar"]') && r.includes('[data-testid="user-message-actions"]') && r.includes('background:transparent !important;')
  );
  assert.ok(bareToolbarRule, 'Must explicitly lock cascade-system-message-toolbar & user-message-actions bare/transparent');
  assert.ok(bareToolbarRule.includes('backdrop-filter:none !important;') && bareToolbarRule.includes('border:0 !important;') && bareToolbarRule.includes('box-shadow:none !important;'));
  assert.ok(
    secCss.includes('div.flex.text-muted-foreground:not([data-testid="cascade-system-message-toolbar"]):not([data-testid="user-message-actions"]):not([role="toolbar"])'),
    'Step muted row selector must guard against toolbars and message action bars'
  );

  const darkCollapseRule = SECONDARY_CSS_RULES.find(
    (r) => isDarkRule(r) && r.includes('[data-testid="thinking-collapsible-trigger"]') && !r.includes(':hover') && !r.includes('[aria-expanded="true"]+div') && !r.includes('streaming')
  );
  assert.ok(darkCollapseRule, 'Must define dark A2 boxless collapsible trigger rule');
  assert.ok(darkCollapseRule.includes('html[data-ag-wp-live="dark"]'), 'WP_DARK secondary stream must be scoped under html[data-ag-wp-live="dark"]');
  assert.ok(darkCollapseRule.includes('background:transparent !important;') && darkCollapseRule.includes('backdrop-filter:none !important;') && darkCollapseRule.includes('border:0 !important;'));
  assert.ok(darkCollapseRule.includes('color:#DCE3EE !important;') && darkCollapseRule.includes('text-shadow:0 1px 2px rgba(6,8,14,0.52) !important;'));
  assert.equal(secCss.includes('border-left-width:2px'), false, 'A2 timeline must have 0 legacy 2px vertical bars');

  const darkExpandIdx = SECONDARY_CSS_RULES.findIndex(
    (r) => isDarkRule(r) && r.includes('[aria-expanded="true"]+div') && r.includes('border-left:1px solid') && r.includes('padding-left:12px !important;')
  );
  const stripIdx = SECONDARY_CSS_RULES.findIndex(
    (r) => r.includes('border-left:0 !important;') && r.includes('padding-left:0 !important;') && r.includes('margin:0 !important;') && r.includes('[aria-expanded="true"]+div')
  );
  assert.ok(darkExpandIdx >= 0, 'Dark outer SEC_EXPAND must draw a single 1px hairline guide');
  assert.ok(stripIdx > darkExpandIdx, 'Descendant stripping rule must appear after outer SEC_EXPAND rule to guarantee strictly 1 hairline at any nesting depth');
  assert.ok(SECONDARY_CSS_RULES.filter(isLightRule).join('\n').length <= 600, '#321 light secondary stream rules must stay compact');
  const stripRule = SECONDARY_CSS_RULES[stripIdx];
  assert.equal(/,div\.group\.min-h-8\b/.test(stripRule), false, 'NESTED_STRIP must not match bare descendant div.group.min-h-8 inside .rounded-xl.border cards');

  // 3) T2: Recessed soft trough + hairline 4px scrollbar + subtle inline code + pre:is(code) dedupe + exact Markdown table container
  assert.equal(WALLPAPER_CSS.includes('.overflow-x-auto'), false, 'WALLPAPER_CSS must drop overly broad .overflow-x-auto from MD_TBL_WRAP');
  for (const tblTok of [
    '.agy-md-table.md-table-frame',
    '.md-table-frame',
    '.md-table-host>.md-table-scroll',
    'rgba(10,13,20,0.44) !important;',
    'rgba(16,20,30,0.54) !important;',
    'rgba(255,255,255,0.09) !important;',
    'thead th',
    'table tbody tr:hover td',
    'overscroll-behavior:contain;',
    'width:4px;height:4px;',
    '.ag-prism-thought-overlay',
  ]) {
    assert.ok(WALLPAPER_CSS.includes(tblTok), `WALLPAPER_CSS must include T2 trough/scrollbar/table/inline-code token: ${tblTok}`);
  }
  const darkPreCodeDedupe = SECONDARY_CSS_RULES.find(
    (r) => isDarkRule(r) && r.includes('pre :is(code,.ag-prism-thought-code)') && r.includes('background-color:transparent !important;')
  );
  assert.ok(darkPreCodeDedupe, 'Dark inset troughs must use high-specificity pre :is(code,.ag-prism-thought-code) to clear double background');

  // 4) T3: Unified dark cinema guardrails (0 contrast(0.86), 0 light washi CSS, no side-panel double stack, 0 legacy 0.86 paper-veil)
  assert.equal(WALLPAPER_CSS.includes('contrast(0.86)'), false, 'WALLPAPER_CSS must remove contrast(0.86) gray wash');
  const darkSidePanelRule = STAGE_CSS_RULES.find(
    (r) => isDarkRule(r) && r.includes('[data-side-panel-body]') && !r.includes('::after') && !r.includes('data-side-panel-maximized')
  );
  assert.ok(darkSidePanelRule && darkSidePanelRule.includes('background:transparent !important;'), 'Dark [data-side-panel-body] must be transparent to eliminate 0.56+0.56 double stack');
  assert.equal(stageCss.includes('rgba(var(--ag-wp-glass-rgb,246,245,242),0.86)'), false, 'Old 0.86 white paper-veil slab must be removed');
  assert.equal(stageCss.includes('text-shadow:0 1px 3px rgba(255,255,255,0.78)'), false, 'Breadcrumb must not emit blurry white text-shadow');

  // 5) OKLCH light glassRgb chroma liberation + adaptive lightVeilAlpha bounds (bright 0.26..0.34, dark 0.38..0.46)
  const purpleLightSurf = color.deriveCohesiveSurfaceTokens([120, 68, 210], color.DEFAULT_THEME_PROFILES['crystal-light'], 0.80);
  const purpleGlassOk = color.rgbToOklch(purpleLightSurf.glassRgb);
  assert.ok(purpleGlassOk.C >= 0.024 && purpleGlassOk.C <= 0.055 && purpleGlassOk.L >= 0.925 && purpleGlassOk.L <= 0.975, `Light chromatic glassRgb must carry soft hue tint (L=${purpleGlassOk.L}, C=${purpleGlassOk.C})`);
  const monoLightSurf = color.deriveCohesiveSurfaceTokens([140, 142, 144], color.DEFAULT_THEME_PROFILES['crystal-light'], 0.80);
  assert.ok(color.rgbToOklch(monoLightSurf.glassRgb).C <= 0.018, 'Monochrome light glassRgb must stay neutral');

  const brightRes = tokens.computeZonalSmokedGlassAlphas({ meanLuma: 0.90, p15Luma: 0.80, p85Luma: 0.95 }, 'auto', 0.40, true, true, 'clear');
  const darkRes = tokens.computeZonalSmokedGlassAlphas({ meanLuma: 0.14, p15Luma: 0.06, p85Luma: 0.24 }, 'auto', 0.40, true, true, 'clear');
  const darkHairBrightRes = tokens.computeZonalSmokedGlassAlphas({ meanLuma: 0.58, p15Luma: 0.05, p85Luma: 0.90 }, 'auto', 0.40, true, true, 'clear');
  assert.ok(brightRes.lightVeilAlpha >= 0.18 && brightRes.lightVeilAlpha <= 0.28, `Bright image lightVeilAlpha=${brightRes.lightVeilAlpha}`);
  assert.ok(darkRes.lightVeilAlpha >= 0.50 && darkRes.lightVeilAlpha <= 0.64, `Dark image lightVeilAlpha=${darkRes.lightVeilAlpha}`);
  assert.ok(darkHairBrightRes.lightVeilAlpha >= 0.26 && darkHairBrightRes.lightVeilAlpha <= 0.44, `Vivid dark-hair bright image lightVeilAlpha=${darkHairBrightRes.lightVeilAlpha}`);
  assert.ok(brightRes.sidebarAlpha >= 0.66 && brightRes.sidebarAlpha <= 0.80, `Light clear sidebarAlpha=${brightRes.sidebarAlpha}`);
  assert.ok(brightRes.glassSaturatePct <= 125 && darkRes.glassSaturatePct <= 125);

  const buildersWpSrc = fs.readFileSync(path.join(ROOT, 'src', 'channels', 'builders-wallpaper.cjs'), 'utf8');
  assert.equal(buildersWpSrc.includes('ag-prism-wp-pulse-line'), false, 'builders-wallpaper.cjs must have 0 ag-prism-wp-pulse-line references');

  const env = createMoatSandbox({ framePainter: () => [225, 232, 240, 255] });
  env.loadFullL1();
  env.html.setAttribute('data-ag-cs-theme', 'light');
  const aura = env.makeNode('div', { 'data-aura-phase': 'thinking' });
  env.body.appendChild(aura);
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/sky.png', assetId: 'sky-1' }, mediaUrl: 'http://127.0.0.1:45555/wp/sky/1', mediaType: 'image' } },
  });
  env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media').dispatchEvent({ type: 'load' });
  client.syncVideoPlayback();
  assert.equal(env.doc.getElementById('ag-prism-wp-pulse-line'), null, 'Runtime must never mount #ag-prism-wp-pulse-line');
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'light', 'Light host theme sets data-ag-wp-live="light"');
  assert.equal(env.html.getAttribute('data-ag-wp-bright-veil'), null, 'Wave P: bright image [225,232,240] must NOT activate data-ag-wp-bright-veil (keeps clear feather cloud)');
  assert.equal(stageCss.includes('autoscroll-viewport'), false);
  client.destroy();
});

test('wave-j-specificity-guard: WALLPAPER_CSS_DARK transparent shell rules strictly beat style.css !important backgrounds with 0 :not() regression', () => {
  const cssPack = require(path.join(ROOT, 'src', 'compiler', 'css-pack.cjs'));
  const cssFlatten = require(path.join(ROOT, 'src', 'compiler', 'css-flatten.cjs'));
  const { WALLPAPER_CSS_DARK } = require(path.join(WP_DIR, 'optics-css.js'));

  const splitTop = (str, sep) => {
    const out = []; let cur = '', dp = 0, db = 0, q = '';
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (q) { cur += ch; if (ch === '\\') { cur += str[++i] || ''; } else if (ch === q) q = ''; continue; }
      if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
      if (ch === '(') dp++; else if (ch === ')') dp = Math.max(0, dp - 1);
      else if (ch === '[') db++; else if (ch === ']') db = Math.max(0, db - 1);
      if (dp === 0 && db === 0 && ch === sep) { out.push(cur.trim()); cur = ''; } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  };
  const calcSpec = (sel) => {
    let a = 0, b = 0, c = 0, i = 0;
    while (i < sel.length) {
      const ch = sel[i];
      if (ch === '#') { a++; i++; while (i < sel.length && /[a-zA-Z0-9_-]/.test(sel[i])) i++; }
      else if (ch === '.') { b++; i++; while (i < sel.length && /[a-zA-Z0-9_-]/.test(sel[i])) i++; }
      else if (ch === '[') {
        b++; i++; let q = '';
        while (i < sel.length) {
          if (q) { if (sel[i] === '\\') i++; else if (sel[i] === q) q = ''; }
          else if (sel[i] === '"' || sel[i] === "'") q = sel[i];
          else if (sel[i] === ']') { i++; break; }
          i++;
        }
      } else if (ch === ':') {
        if (sel[i + 1] === ':') { c++; i += 2; while (i < sel.length && /[a-zA-Z0-9_-]/.test(sel[i])) i++; }
        else {
          i++; let name = ''; while (i < sel.length && /[a-zA-Z0-9_-]/.test(sel[i])) name += sel[i++];
          if (sel[i] === '(') {
            let dp = 1, start = ++i, q = '';
            while (i < sel.length && dp > 0) {
              if (q) { if (sel[i] === '\\') i++; else if (sel[i] === q) q = ''; }
              else if (sel[i] === '"' || sel[i] === "'") q = sel[i];
              else if (sel[i] === '(') dp++; else if (sel[i] === ')') dp--;
              i++;
            }
            const inner = sel.slice(start, i - 1);
            if (name === 'is' || name === 'not' || name === 'has') {
              let best = [0, 0, 0];
              for (const sub of splitTop(inner, ',')) {
                const sp = calcSpec(sub);
                if (sp[0] > best[0] || (sp[0] === best[0] && (sp[1] > best[1] || (sp[1] === best[1] && sp[2] > best[2])))) best = sp;
              }
              a += best[0]; b += best[1]; c += best[2];
            } else if (name !== 'where') b++;
          } else { if (name === 'before' || name === 'after' || name === 'first-line' || name === 'first-letter') c++; else b++; }
        }
      } else if (/[a-zA-Z]/.test(ch)) { c++; while (i < sel.length && /[a-zA-Z0-9_-]/.test(sel[i])) i++; }
      else i++;
    }
    return [a, b, c];
  };
  const cmpSpec = (x, y) => (x[0] - y[0]) || (x[1] - y[1]) || (x[2] - y[2]);
  const parseFlatRules = (css) => {
    const out = []; let idx = 0;
    while (idx < css.length) {
      const ob = css.indexOf('{', idx); if (ob < 0) break;
      const hdr = css.slice(idx, ob).trim(); let dp = 1, j = ob + 1;
      while (j < css.length && dp > 0) { if (css[j] === '{') dp++; else if (css[j] === '}') dp--; j++; }
      const body = css.slice(ob + 1, j - 1);
      if (!hdr.startsWith('@')) out.push({ hdr, body });
      idx = j;
    }
    return out;
  };

  const rawStyle = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const flatStyle = cssPack.minifyCss(cssFlatten.flattenNestedCss(cssPack.minifyCss(rawStyle)));
  const styleRules = parseFlatRules(flatStyle);
  const targets = [
    { name: 'body', re: /(?:^|[\s>])body(?::not|\[|$)/, wpMatch: (r) => r.hdr.includes('>body') && r.body.includes('background-color:transparent !important') },
    { name: '.agy-shell', re: /\.agy-shell/, wpMatch: (r) => r.hdr.includes(':is(.agy-shell,.agy-inset-shell,.agy-sheet') && r.body.includes('transparent !important') },
    { name: '.agy-sheet', re: /\.agy-sheet/, wpMatch: (r) => r.hdr.includes(':is(.agy-shell,.agy-inset-shell,.agy-sheet') && r.body.includes('transparent !important') },
    { name: '[data-ag-cs-conv-seat="1"]', re: /\[data-ag-cs-conv-seat="1"\]/, wpMatch: (r) => r.hdr.includes('[data-ag-cs-conv-seat="1"]') && !r.hdr.includes('::') && r.body.includes('background-color:transparent !important') },
  ];

  for (const t of targets) {
    let styleMax = [0, 0, 0];
    for (const r of styleRules) {
      if (!r.body.includes('!important') || !/background/.test(r.body)) continue;
      for (const s of splitTop(r.hdr, ',')) {
        if (s.includes(':not([data-ag-prism-wallpaper="on"])') || s.includes(':not([data-ag-prism-wallpaper=on])')) continue;
        if (t.re.test(s)) {
          const sp = calcSpec(s);
          if (sp[0] === 0 && cmpSpec(sp, styleMax) > 0) styleMax = sp;
        }
      }
    }
    for (const [label, wpCss] of [['DARK', WALLPAPER_CSS_DARK]]) {
      const wpRules = parseFlatRules(wpCss).filter(t.wpMatch);
      assert.ok(wpRules.length >= 1, `${label} must include transparent rule for ${t.name}`);
      let wpMax = [0, 0, 0];
      for (const r of wpRules) {
        assert.equal(r.hdr.includes(':not('), false, `${label} transparent rule for ${t.name} must contain 0 :not()`);
        for (const s of splitTop(r.hdr, ',')) {
          if (t.re.test(s)) {
            const sp = calcSpec(s);
            if (cmpSpec(sp, wpMax) > 0) wpMax = sp;
          }
        }
      }
      assert.ok(
        cmpSpec(wpMax, styleMax) > 0,
        `${label} ${t.name} specificity ${JSON.stringify(wpMax)} must strictly beat style.css max ${JSON.stringify(styleMax)}`
      );
    }
  }

  // P2-1 regression: clearCssVarsAndAttrs() must leave data-ag-wp-live absent even when spec.kind === 'none'
  const env = createMoatSandbox();
  env.loadFullL1();
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/night.png', assetId: 'n1' }, mediaUrl: 'http://127.0.0.1:45555/wp/n/1', mediaType: 'image' } },
  });
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'dark');
  client.applyConfig({ enabled: true, schemaVersion: 2, slots: { dark: { source: { kind: 'none' } } } });
  assert.equal(env.html.getAttribute('data-ag-wp-live'), null, 'clearCssVarsAndAttrs() must never re-write ghost data-ag-wp-live when unmounting idle');
  client.destroy();
});

test('wave-k1-perf: redundant conv-glow yield, CSSOM budget reduction, safe containment & 1/8-res Video Mica lifecycle', () => {
  const { WALLPAPER_CSS, WALLPAPER_CSS_DARK, WALLPAPER_CSS_LIGHT, HTML_ATTRS, CSS_VARS, WALLPAPER_MICA_ATTR } = require(path.join(WP_DIR, 'optics-css.js'));
  assert.equal(WALLPAPER_MICA_ATTR, 'data-ag-wp-mica');
  assert.equal(HTML_ATTRS.includes('data-ag-wp-mica'), true);
  for (const v of ['--ag-wp-mica-top', '--ag-wp-mica-side', '--ag-wp-mica-aux', '--ag-wp-mica-input', '--ag-wp-mica-read']) {
    assert.equal(CSS_VARS.includes(v), true, `CSS_VARS must register ${v}`);
    assert.ok(new RegExp(`@property\\s+${v}\\{[^}]*inherits:false`).test(WALLPAPER_CSS), `WALLPAPER_CSS must declare @property ${v} inherits:false`);
  }
  const auxNonInherited30 = [
    '--ag-prism-wp-sidebar-rgb', '--ag-prism-wp-tint-rgb', '--ag-prism-wp-reading-alpha', '--ag-prism-wp-sidebar-alpha',
    '--ag-prism-wp-home-alpha', '--ag-prism-wp-shell-alpha', '--ag-prism-wp-px', '--ag-prism-wp-py', '--ag-prism-wp-scale',
    '--ag-prism-wp-l0', '--ag-prism-wp-l0-rgb', '--ag-prism-wp-l1', '--ag-prism-wp-l1-rgb', '--ag-prism-wp-l4', '--ag-prism-wp-l4-rgb',
    '--ag-prism-wp-code-bg', '--ag-prism-wp-rim-top', '--ag-prism-wp-surf-alpha', '--ag-prism-wp-comp-alpha',
    '--ag-prism-wp-focal-x', '--ag-prism-wp-focal-y', '--ag-prism-wp-col-right', '--ag-prism-wp-sidebar-melt',
    '--ag-prism-wp-ap-r', '--ag-prism-wp-ap-b', '--ag-prism-wp-sb-ap-t', '--ag-prism-wp-sb-ap-b', '--ag-prism-wp-sb-ap-h',
    '--ag-prism-wp-top-guard', '--ag-wp-titlebar-overlay-fg',
  ];
  for (const v of auxNonInherited30) {
    assert.ok(new RegExp(`@property\\s+${v}\\{[^}]*inherits:false`).test(WALLPAPER_CSS), `WALLPAPER_CSS must register @property ${v} with inherits:false`);
  }
  for (const descVar of ['--ag-wp-prism-0', '--ag-wp-glow-0', '--ag-wp-glass-rgb', '--ag-prism-wp-l2-rgb', '--ag-prism-wp-conv-scrim']) {
    assert.equal(new RegExp(`@property\\s+${descVar}\\b`).test(WALLPAPER_CSS), false, `Descendant-consumed ${descVar} must NEVER register @property inherits:false`);
  }
  assert.ok(WALLPAPER_CSS.includes('[data-ag-wp-bottom-aura="0"] :is(.ag-cs-conv-aura-host,.ag-cs-conv-glow){display:none !important;'), 'Must hide conv-aura/conv-glow ONLY when data-ag-wp-bottom-aura="0"');
  assert.ok(WALLPAPER_CSS.includes('.ag-cs-brand-glow{display:none !important;'), 'Must hide redundant brand-glow when wallpaper live');
  assert.ok(WALLPAPER_CSS.includes('[data-testid="tiling-splitter"]:hover'), 'tiling-splitter rule must override style.css interactive specificity');
  assert.ok(WALLPAPER_CSS.includes('--ag-wp-mica-read:inherit;'), 'conv-seat ::before must explicitly inherit --ag-wp-mica-read without touching html');
  assert.ok(WALLPAPER_CSS.includes('#ag-prism-wallpaper-root canvas.ag-prism-wp-live-scene{filter:none;}'), 'live-scene canvas must default to filter:none');
  assert.ok(WALLPAPER_CSS.includes('[data-ag-cs-conv-seat="1"]::before{backdrop-filter:none !important;'), 'Mica conv-seat::before must sit outside :is() as a valid top-level backdrop-filter:none rule');
  assert.ok(Buffer.byteLength(WALLPAPER_CSS, 'utf8') < 95 * 1024, `WALLPAPER_CSS (${Buffer.byteLength(WALLPAPER_CSS, 'utf8')} B) must stay < 95 KiB after Wave R slimming`);
  assert.ok(Buffer.byteLength(WALLPAPER_CSS_DARK, 'utf8') < 95 * 1024, `WALLPAPER_CSS_DARK (${Buffer.byteLength(WALLPAPER_CSS_DARK, 'utf8')} B) must stay < 95 KiB`);
  assert.equal(WALLPAPER_CSS_LIGHT, undefined, 'WALLPAPER_CSS_LIGHT dead alias must be removed');

  // Verify Video Mica 240x135->30x17 engine writes directly to shell nodes (0 html.style writes), freezes on blur/scroll, and cleans up
  const env = createMoatSandbox();
  env.loadFullL1();
  const makeTestNode = (attrs = {}, cls = '') => {
    const el = env.doc.createElement('div');
    if (cls) el.className = cls;
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  };
  const shellEl = makeTestNode({}, 'agy-shell');
  const topEl = makeTestNode({ 'data-testid': 'title-menu-bar' });
  const sideSplit = makeTestNode({ 'data-testid': 'sidebar-split' });
  const sideEl = makeTestNode();
  sideSplit.appendChild(sideEl);
  const auxSplit = makeTestNode({ 'data-testid': 'aux-pane-split' });
  const auxEl = makeTestNode();
  auxSplit.appendChild(auxEl);
  const inputEl = makeTestNode({}, 'surface-composer-card');
  const readEl = makeTestNode({ 'data-ag-cs-conv-seat': '1' });
  shellEl.appendChild(topEl);
  shellEl.appendChild(sideSplit);
  shellEl.appendChild(auxSplit);
  shellEl.appendChild(inputEl);
  shellEl.appendChild(readEl);
  env.doc.body.appendChild(shellEl);
  let focused = true;
  env.doc.hasFocus = () => focused;

  const origCreate = env.doc.createElement.bind(env.doc);
  env.doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'video') {
      el.readyState = 4;
      el.paused = false;
      el.play = () => Promise.resolve();
      el.pause = () => { el.paused = true; };
    }
    return el;
  };
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2, rev: 1, pauseOnBlur: false,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/art/loop.mp4', assetId: 'vid-1' },
        mediaUrl: 'http://127.0.0.1:45555/wp/vid/1',
        mediaType: 'video',
      },
    },
  });
  const vid = env.doc.querySelector('#ag-prism-wallpaper-root video.ag-prism-wp-media');
  assert.ok(vid, 'Video element must mount');
  vid.dispatchEvent({ type: 'loadeddata' });
  assert.equal(env.html.getAttribute('data-ag-wp-mica'), '1', 'Live video wallpaper must activate data-ag-wp-mica="1"');
  assert.equal(env.html.style.getPropertyValue('--ag-wp-mica-top'), '', 'Must never write --ag-wp-mica-* to html.style');
  assert.ok(topEl.style.getPropertyValue('--ag-wp-mica-top').includes('linear-gradient('), 'Must emit --ag-wp-mica-top onto top shell node');
  assert.ok(sideEl.style.getPropertyValue('--ag-wp-mica-side').includes('linear-gradient('), 'Must emit --ag-wp-mica-side onto sidebar node');
  assert.ok(auxEl.style.getPropertyValue('--ag-wp-mica-aux').includes('linear-gradient('), 'Must emit --ag-wp-mica-aux onto aux pane node');
  assert.ok(inputEl.style.getPropertyValue('--ag-wp-mica-input').includes('linear-gradient('), 'Must emit --ag-wp-mica-input onto composer card');
  assert.ok(readEl.style.getPropertyValue('--ag-wp-mica-read').includes('radial-gradient('), 'Must emit --ag-wp-mica-read onto conv seat');

  // Peek disables Mica and clears vars from shell nodes; releasing peek restores Mica
  client.setPeek(true);
  assert.equal(env.html.getAttribute('data-ag-wp-mica'), null, 'Peek must clear data-ag-wp-mica');
  assert.equal(topEl.style.getPropertyValue('--ag-wp-mica-top'), '');
  client.setPeek(false);
  assert.equal(env.html.getAttribute('data-ag-wp-mica'), '1', 'Clearing peek must restore data-ag-wp-mica');

  // Scroll cooldown freezes Mica updates without toggling data-ag-wp-mica
  env.doc.dispatchEvent({ type: 'scroll' });
  const prevTop = topEl.style.getPropertyValue('--ag-wp-mica-top');
  assert.equal(env.html.getAttribute('data-ag-wp-mica'), '1');
  env.advanceTimers(85);
  assert.equal(env.html.getAttribute('data-ag-wp-mica'), '1');
  assert.equal(topEl.style.getPropertyValue('--ag-wp-mica-top'), prevTop);

  // Blur freezes Mica loop with 0 timer spin; focus restores sampling
  focused = false;
  env.sandbox.dispatchEvent?.({ type: 'blur' });
  env.advanceTimers(200);
  focused = true;
  env.sandbox.dispatchEvent?.({ type: 'focus' });

  let hudDestroyed = 0;
  env.sandbox.__agPrismWallpaperHud = { destroy() { hudDestroyed += 1; } };
  client.destroy();
  assert.equal(hudDestroyed, 1, 'destroy() must destroy mounted HUD');
  assert.equal(env.sandbox.__agPrismWallpaperHud, null, 'destroy() must clear __agPrismWallpaperHud stale reference');
  assert.equal(env.html.getAttribute('data-ag-wp-mica'), null, 'destroy() must remove data-ag-wp-mica');
  assert.equal(topEl.style.getPropertyValue('--ag-wp-mica-top'), '', 'destroy() must clear --ag-wp-mica-* on shell nodes');
  assert.equal(readEl.style.getPropertyValue('--ag-wp-mica-read'), '');
});

test('Codex P2-11: :root #ag-prism-wp-vars-css emits --ag-prism-wp-divider and --ag-prism-wp-border-strong for root scrollbars', () => {
  const env = createMoatSandbox();
  env.loadFullL1();
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  try {
    client.applyConfig({
      enabled: true, schemaVersion: 2, rev: 1,
      slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' }, mediaType: 'builtin' } },
    });
    const varsCss = env.doc.getElementById('ag-prism-wp-vars-css')?.textContent || '';
    assert.ok(varsCss.includes('--ag-prism-wp-divider:'), 'Root stylesheet must expose --ag-prism-wp-divider');
    assert.ok(varsCss.includes('--ag-prism-wp-border-strong:'), 'Root stylesheet must expose --ag-prism-wp-border-strong');
    assert.equal(env.html.style.getPropertyValue('--ag-prism-wp-divider'), '', 'html.style stays free of sunk divider var');
  } finally {
    client.destroy();
  }
  assert.equal(env.doc.getElementById('ag-prism-wp-vars-css'), null, 'destroy() must remove :root stylesheet');
});

test('PR #407: Markdown table wrappers allow vertical wheel chaining (overscroll-behavior-y:auto) while keeping horizontal contain & 4px scrollbars', () => {
  const { SECONDARY_CSS_RULES } = require(path.join(WP_DIR, 'optics-css-secondary.js'));
  const t11Rule = SECONDARY_CSS_RULES[0] || '';
  assert.ok(
    t11Rule.includes(':is(.agy-md-table,.agy-md-table.md-table-frame,.md-table-frame,.md-table-host,.md-table-host>.md-table-scroll){overscroll-behavior-x:contain;overscroll-behavior-y:auto;}'),
    'T1.1 must set overscroll-behavior-x:contain;overscroll-behavior-y:auto; on MD_TBL_WRAP'
  );
  const containBlock = t11Rule.match(/& ([^&{}]+)\{overscroll-behavior:contain;\}/);
  assert.ok(containBlock, 'T1.1 must still scope overscroll-behavior:contain to inner step/thought containers');
  for (const tblSel of ['.md-table-scroll', '.md-table-host', '.md-table-frame', '.agy-md-table']) {
    assert.equal(containBlock[1].includes(tblSel), false, `T1.1 overscroll-behavior:contain must NOT trap ${tblSel}`);
  }
});
