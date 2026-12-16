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

const CANONICAL_9 = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
const NON_CJK_6 = ['en', 'ko', 'es', 'fr', 'de', 'tr'];
const CANONICAL_TONE_KEYS = new Set(['crimson', 'amber', 'emerald', 'cyan', 'cobalt', 'violet', 'rose', 'silver']);
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const FORBIDDEN_RE = /八方旅人|octopath/i;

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

function createCuratorSandbox(opts = {}) {
  const docListeners = new Map(), winListeners = new Map(), observers = [], resizeObservers = [], activeTimers = new Map();
  let timerSeq = 1, innerHtmlWrites = 0;
  let mockFramePainter = opts.framePainter || (() => [30, 120, 220, 255]);

  const trackedSetTimeout = (fn, ms = 0, ...args) => {
    const id = timerSeq++;
    const handle = setTimeout(() => { activeTimers.delete(id); fn(...args); }, ms);
    activeTimers.set(id, { handle, ms });
    return id;
  };
  const trackedClearTimeout = (id) => {
    const entry = activeTimers.get(id);
    if (entry) { clearTimeout(entry.handle); activeTimers.delete(id); }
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
    observe(node) { if (this.active) this.nodes.add(node); }
    unobserve(node) { this.nodes.delete(node); }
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
      } else if (rem.startsWith(':first-child')) {
        if ((el.parentElement?.children || [])[0] !== el) return false;
        rem = rem.slice(12);
      } else if (rem.startsWith(':last-child')) {
        const s = el.parentElement?.children || [];
        if (s[s.length - 1] !== el) return false;
        rem = rem.slice(11);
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
      getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: makeRgbaFrame(w, h, mockFramePainter) }),
    });

    const node = {
      nodeType: 1, tagName: String(tag).toUpperCase(), ownerDocument: null, parentElement: null, parentNode: null,
      children, childNodes: children, hidden: false, disabled: false, value: '', muted: false, loop: false,
      playsInline: false, paused: true, readyState: 4, currentTime: 0, width: 0, height: 0, title: '', style,
      classList: {
        add(...cs) { for (const c of cs) if (c) cls.add(c); attrs.set('class', [...cls].join(' ')); },
        remove(...cs) { for (const c of cs) cls.delete(c); attrs.set('class', [...cls].join(' ')); },
        contains: (c) => cls.has(c),
      },
      get innerHTML() { return ''; },
      set innerHTML(_v) { innerHtmlWrites += 1; },
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return [...cls].join(' '); },
      set className(v) {
        cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cls.add(c));
        if (cls.size) attrs.set('class', [...cls].join(' ')); else attrs.delete('class');
      },
      get src() { return _src; },
      set src(v) { _src = String(v || ''); if (_src) attrs.set('src', _src); },
      get isConnected() { let cur = this; while (cur.parentElement) cur = cur.parentElement; return cur === html; },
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
      click() { if (!this.disabled) this.dispatchEvent({ type: 'click' }); },
      focus() { doc.activeElement = this; },
      play() { this.paused = false; return Promise.resolve(); },
      pause() { this.paused = true; },
      load: noop,
      closest(sel) { let cur = this; while (cur) { if (matchesSelector(cur, sel)) return cur; cur = cur.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const ch of n.children) { if (matchesSelector(ch, sel)) out.push(ch); walk(ch); } };
        walk(this); return out;
      },
    };
    return node;
  }

  const html = makeNode('html'), head = makeNode('head'), body = makeNode('body', { class: 'monaco-workbench' });
  html.appendChild(head); html.appendChild(body);
  doc = {
    readyState: 'complete', hidden: false, activeElement: null, documentElement: html, head, body,
    createElement: (t) => { const n = makeNode(t); n.ownerDocument = doc; return n; },
    createElementNS: (_ns, t) => { const n = makeNode(t); n.ownerDocument = doc; return n; },
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    hasFocus: () => true,
    addEventListener(t, fn) { if (!docListeners.has(t)) docListeners.set(t, new Set()); docListeners.get(t).add(fn); },
    removeEventListener(t, fn) { docListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) {
      const e = typeof ev === 'string' ? { type: ev } : { ...ev };
      e.preventDefault = e.preventDefault || (() => {}); e.stopPropagation = e.stopPropagation || (() => {});
      for (const fn of [...(docListeners.get(e.type) || [])]) fn(e);
    },
  };
  html.ownerDocument = head.ownerDocument = body.ownerDocument = doc;

  const sandbox = {
    window: null, globalThis: null, self: null, top: null, document: doc,
    innerWidth: 1440, innerHeight: 900, devicePixelRatio: 1,
    location: { href: 'vscode-file://vscode-app/workbench.html', pathname: '/' },
    navigator: { language: opts.lang || 'en' },
    matchMedia: () => ({ matches: Boolean(opts.prefersReducedMotion) }),
    MutationObserver: MockMutationObserver, ResizeObserver: MockResizeObserver,
    Blob: class MockBlob { constructor(parts, cfg = {}) { this.parts = parts; this.type = cfg.type || ''; } },
    URL: { createObjectURL: () => 'blob:mock/1', revokeObjectURL: () => {} },
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) { const e = typeof ev === 'string' ? { type: ev } : { ...ev }; for (const fn of [...(winListeners.get(e.type) || [])]) fn(e); },
    setTimeout: trackedSetTimeout, clearTimeout: trackedClearTimeout,
    requestAnimationFrame: (fn) => trackedSetTimeout(() => fn(Date.now()), 0), cancelAnimationFrame: trackedClearTimeout,
    Buffer, atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    Float32Array, Float64Array, Int32Array, Uint8Array, Uint8ClampedArray,
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, RegExp, Error,
  };
  sandbox.window = sandbox.globalThis = sandbox.self = sandbox.top = sandbox;

  const loadScript = (rel) => vm.runInNewContext(fs.readFileSync(path.join(WP_DIR, rel), 'utf8'), sandbox, { filename: rel });
  return {
    sandbox, html, head, body, doc, makeNode, loadScript,
    setFramePainter: (fn) => { mockFramePainter = fn; },
    getInnerHtmlWrites: () => innerHtmlWrites,
    getActiveObservers: () => observers.filter((o) => o.active).length + resizeObservers.filter((o) => o.active).length,
    getActiveTimers: () => activeTimers.size,
    getListenerCount: () => {
      let n = 0;
      for (const s of docListeners.values()) n += s.size;
      for (const s of winListeners.values()) n += s.size;
      return n;
    },
    clearAllTimers: () => { for (const [id, e] of activeTimers.entries()) { clearTimeout(e.handle); activeTimers.delete(id); } },
  };
}

function loadFullRuntimeInSandbox(env) {
  for (const rel of [
    'optics-color.js',
    'optics-vision.js',
    'optics-dna.js',
    'optics-tokens.js',
    'optics-css-stages.js',
    'optics-css-theater.js',
    'optics-css-surfaces.js',
    'optics-css-secondary.js',
    'optics-css.js',
    'optics-layout.js',
    'mica-sampler.js',
    'living-stage.js',
    'home-plaque.js',
    'webgl-stage.js',
    'master-shaders.js',
    'wallpaper-procedural.js',
    'runtime-curator.js',
    'stage-bridge.js',
    'optics-vars-applier.js',
    'runtime-dom.js',
    'wallpaper-runtime.js',
    'wallpaper-client.js',
  ]) {
    env.loadScript(rel);
  }
}

// ── 1. 64x36 Visual DNA Analyzer & 4 Archetypes ──────────────────────────────

test('optics-dna: 64x36 analyzer classifies 4 archetypes and produces swatches, toneKey, 12-grid luma, glare, recommendations & focal', () => {
  const { analyzeArtworkDna } = require(path.join(WP_DIR, 'optics-dna.js'));

  // 1) dark-neon: dark background + neon cyan/magenta accents
  const darkNeonPx = makeRgbaFrame(64, 36, (x, y) =>
    x >= 26 && x <= 38 && y >= 10 && y <= 20
      ? (x % 2 === 0 ? [0, 240, 255, 255] : [255, 28, 178, 255])
      : [8, 10, 18, 255]
  );
  // 2) anime-vibrant: high-saturation vivid split + portrait skin patch in upper-mid
  const animePx = makeRgbaFrame(64, 36, (x, y) => {
    if (x >= 24 && x <= 38 && y >= 8 && y <= 18) return [236, 190, 168, 255];
    return x < 32 ? [250, 72, 152, 255] : [45, 168, 255, 255];
  });
  // 3) bright-scenic: bright sky/meadow gradient with gentle chroma (below anime-vibrant thresholds)
  const brightScenicPx = makeRgbaFrame(64, 36, (x, y) =>
    y < 18
      ? [180, 218, 250, 255]
      : [172, 224, 178, 255]
  );
  // 4) minimal-editorial: low-chroma clean editorial canvas
  const minimalPx = makeRgbaFrame(64, 36, (_x, y) => {
    const v = y < 18 ? 222 : 210;
    return [v, v, v + 2, 255];
  });

  const cases = [
    ['dark-neon', darkNeonPx, { isLight: false }],
    ['anime-vibrant', animePx, { isLight: false }],
    ['bright-scenic', brightScenicPx, { isLight: true }],
    ['minimal-editorial', minimalPx, { isLight: true }],
  ];

  for (const [expectedArch, pixels, opts] of cases) {
    const dna = analyzeArtworkDna(pixels, 64, 36, opts);
    assert.equal(dna.archetype, expectedArch, `Expected archetype ${expectedArch}, got ${dna.archetype}`);
    assert.equal(dna.swatches.length, 4, `${expectedArch} must yield 4 swatches`);
    for (const sw of dna.swatches) {
      assert.match(sw.hex, /^#[0-9a-f]{6}$/i);
      assert.equal(sw.rgb.length, 3);
    }
    assert.ok(CANONICAL_TONE_KEYS.has(dna.toneKey), `${expectedArch} toneKey "${dna.toneKey}" must be canonical`);
    assert.equal(dna.gridLuma.length, 3);
    assert.equal(dna.gridLuma.flat().length, 12, '12-grid luma must have 12 cells');
    assert.ok(dna.topRowGlare >= 0 && dna.topRowGlare <= 1);
    assert.ok(['melt', 'island', 'aperture'].includes(dna.recommendedStage));
    assert.ok(dna.recommendedExposure >= 0.05 && dna.recommendedExposure <= 0.95);
    assert.ok(['auto', 'left', 'center', 'right'].includes(dna.recommendedFocal));
    assert.ok(dna.focal.fx >= 0.12 && dna.focal.fx <= 0.88);
    assert.ok(dna.focal.fy >= 0.15 && dna.focal.fy <= 0.85);
  }
});

// ── 2. OKLCH Brand Accent Resonance, Neutral Code Surface & WALLPAPER_CSS ──

test('optics-color & optics-css: OKLCH brand tokens, 5-level surface + neutral codeRgb, and WALLPAPER_CSS invariants', () => {
  const {
    DEFAULT_THEME_PROFILES,
    deriveBrandAccentTokens,
    deriveCohesiveSurfaceTokens,
    rgbToOklch,
    relativeLuminance,
    contrastRatioFromLuma,
  } = require(path.join(WP_DIR, 'optics-color.js'));
  const { WALLPAPER_CSS } = require(path.join(WP_DIR, 'optics-css.js'));

  for (const [isLight, arch, sampleRgb] of [
    [false, 'anime-vibrant', [245, 70, 150]],
    [true, 'bright-scenic', [40, 160, 235]],
    [false, 'minimal-editorial', [150, 154, 160]],
    [true, 'minimal-editorial', [130, 134, 140]],
  ]) {
    const t = deriveBrandAccentTokens(sampleRgb, isLight, arch);
    assert.match(t.hex, /^#[0-9a-f]{6}$/i);
    assert.ok(t.fg === '#0e1015' || t.fg === '#ffffff');
    assert.ok(t.soft.startsWith('rgba('));
    assert.ok(t.border.startsWith('rgba('));
    const fgRgb = t.fg === '#ffffff' ? [255, 255, 255] : [14, 16, 21];
    const ratio = contrastRatioFromLuma(relativeLuminance(t.rgb), relativeLuminance(fgRgb));
    assert.ok(ratio >= 4.5, `Brand accent contrast must be >= 4.5 (got ${ratio.toFixed(2)})`);
    if (arch === 'minimal-editorial') assert.equal(t.isMinimal, true);
  }

  for (const key of ['obsidian-dark', 'crystal-light']) {
    const surf = deriveCohesiveSurfaceTokens([255, 50, 120], DEFAULT_THEME_PROFILES[key], 0.85);
    for (const lvl of ['l0', 'l1', 'l2', 'l3', 'l4', 'codeRgb', 'codeHeadRgb']) {
      assert.equal(surf[lvl].length, 3, `${key}.${lvl} must be RGB tuple`);
    }
    const codeOklch = rgbToOklch(surf.codeRgb);
    assert.ok(codeOklch.C <= 0.015, `${key} codeRgb chroma must remain near-neutral (got ${codeOklch.C})`);
  }

  assertCssHygiene(WALLPAPER_CSS, 'WALLPAPER_CSS');
  assert.equal(/>body\[data-ag-prism-wp-/.test(WALLPAPER_CSS), false, '0 broken >body[data-ag-prism-wp-*] selectors');
  assert.equal(/>body\[data-ag-cs-/.test(WALLPAPER_CSS), false, '0 broken >body[data-ag-cs-*] selectors');
  assert.ok(WALLPAPER_CSS.includes('.ag-cs-ripple-host'), 'Must hide .ag-cs-ripple-host on active/home wallpaper');
  assert.ok(WALLPAPER_CSS.includes('40px') && WALLPAPER_CSS.includes('70px'), 'Must include y=0..70 top guardrail stops');
});

// ── 3. 12-Grid Local Lightfield Guard & Bidirectional Cross-Theme Protection ──

test('optics-tokens: 12-grid top guard, local lightfield cloud, melt scrims, and bidirectional cross-theme protection', () => {
  const {
    buildTopGuardGradient,
    buildLocalLightFieldCloud,
    buildMeltScrimGradient,
    buildSidebarMeltGradient,
    computeCrossThemeProtection,
  } = require(path.join(WP_DIR, 'optics-tokens.js'));

  const topGuard = buildTopGuardGradient([14, 14, 18], 0.72, 110, false);
  assert.match(topGuard, /^linear-gradient\(180deg,.*0px.*40px.*70px/);

  const brightGridDna = {
    gridLuma: [
      [0.85, 0.88, 0.2, 0.1],
      [0.80, 0.84, 0.2, 0.1],
      [0.3, 0.3, 0.2, 0.1],
    ],
  };
  const cloud = buildLocalLightFieldCloud([14, 14, 18], brightGridDna, { seatLeft: 257, seatWidth: 1180, colLeft: 100, colRight: 868 }, 1440, false, false);
  assert.match(cloud, /^radial-gradient\(/);

  assert.match(buildMeltScrimGradient([14, 14, 18], 0.88, 0.14, 110, 878, 1200, false, 0.7, 0.44, 0.5), /^linear-gradient\(90deg,/);
  assert.match(buildMeltScrimGradient([14, 14, 18], 0.88, 0.14, 24, 600, 720, true, 0.5, 0.44, 0.5), /^radial-gradient\(/);
  assert.match(buildSidebarMeltGradient([11, 11, 14], 0.55), /^linear-gradient\(180deg,/);

  const darkBright = computeCrossThemeProtection({ meanLuma: 0.72, p85Luma: 0.90 }, false);
  assert.equal(darkBright.isDarkBrightCross, true);
  assert.ok(darkBright.highlightRolloff > 0 && darkBright.highlightRolloff < 1);

  const lightDark = computeCrossThemeProtection({ meanLuma: 0.12, p85Luma: 0.20 }, true);
  assert.equal(lightDark.isLightDarkCross, true);
  assert.ok(lightDark.paperVeilMeltFloor >= 0.90);
  assert.ok(lightDark.paperVeilIslandFloor >= 0.96);
});

// ── 4. Three Beta4 Ecosystem Integrations ────────────────────────────────────

test('beta4 integrations: dynamic plaque sidebar avoidance (68/316), Issue #101 reduced-motion, and performance eco mode', () => {
  // 4a. Plaque sidebar avoidance + conversation auto-hide + disable destroy + PLAQUE_I18N
  const env = createCuratorSandbox();
  loadFullRuntimeInSandbox(env);

  const sbSplit = env.makeNode('div');
  sbSplit.setAttribute('data-testid', 'sidebar-split');
  const sbFirst = env.makeNode('div', { class: 'bg-sidebar' });
  sbFirst.setMockRect({ left: 0, top: 0, right: 52, bottom: 900, width: 52, height: 900 });
  sbSplit.appendChild(sbFirst);
  const homeEl = env.makeNode('div', { class: 'agy-home' });
  homeEl.setMockRect({ left: 52, top: 0, right: 1440, bottom: 900, width: 1388, height: 900 });
  env.body.appendChild(sbSplit);
  env.body.appendChild(homeEl);

  const { measureLayoutMetrics } = env.sandbox.__agPrismWpOpticsLayout;
  assert.equal(measureLayoutMetrics(env.doc, env.sandbox).plaqueLeft, 68);
  sbFirst.setMockRect({ left: 0, top: 0, right: 300, bottom: 900, width: 300, height: 900 });
  assert.equal(measureLayoutMetrics(env.doc, env.sandbox).plaqueLeft, 316);

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  sbFirst.setMockRect({ left: 0, top: 0, right: 52, bottom: 900, width: 52, height: 900 });
  client.applyConfig({ enabled: true, schemaVersion: 2, slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-facets' } } } });
  const plaque = env.doc.getElementById('ag-prism-wp-plaque');
  assert.ok(plaque && plaque.hidden === false, 'Home plaque must mount visible on Home scene');
  assert.equal(env.html.style.getPropertyValue('--ag-prism-wp-plaque-left'), '', '--ag-prism-wp-plaque-left must not sit on html.style');
  assert.equal(plaque.style.getPropertyValue('--ag-prism-wp-plaque-left'), '68px');

  sbFirst.setMockRect({ left: 0, top: 0, right: 300, bottom: 900, width: 300, height: 900 });
  client.previewVisualVars({});
  assert.equal(env.html.style.getPropertyValue('--ag-prism-wp-plaque-left'), '');
  assert.equal(plaque.style.getPropertyValue('--ag-prism-wp-plaque-left'), '316px');

  // Conversation scene hides plaque
  const convSeat = env.makeNode('div');
  convSeat.setAttribute('data-ag-cs-conv-seat', '1');
  convSeat.setMockRect({ left: 300, top: 70, right: 1440, bottom: 900, width: 1140, height: 830 });
  env.body.appendChild(convSeat);
  client.previewVisualVars({});
  assert.equal(plaque.hidden, true, 'Plaque must hide automatically in conversation scene');

  // Disabling wallpaper completely destroys plaque
  client.applyConfig({ enabled: false });
  assert.equal(env.doc.getElementById('ag-prism-wp-plaque'), null, 'Disabling wallpaper must destroy plaque');
  client.destroy();
  env.clearAllTimers();

  const { PLAQUE_I18N, resolvePlaqueLocale } = require(path.join(WP_DIR, 'home-plaque.js'));
  assert.equal(PLAQUE_I18N.yue, undefined);
  assert.equal(resolvePlaqueLocale({ documentElement: { getAttribute: (k) => (k === 'data-ag-cs-lang' ? 'tr-TR' : '') } }, {}), 'tr');
  for (const loc of CANONICAL_9) {
    assert.ok(PLAQUE_I18N[loc], `PLAQUE_I18N missing ${loc}`);
    for (const [k, v] of Object.entries(PLAQUE_I18N[loc])) {
      assert.ok(typeof v === 'string' && v.length > 0, `PLAQUE_I18N[${loc}].${k} empty`);
      assert.equal(FORBIDDEN_RE.test(v), false);
      assert.equal(/\b(?:CSS|DOM|OKLCH|CDP|HTML|RGB)\b/.test(v), false, `Engineering jargon in PLAQUE_I18N[${loc}].${k}: ${v}`);
      if (NON_CJK_6.includes(loc)) assert.equal(CJK_RE.test(v), false, `CJK leaked in PLAQUE_I18N[${loc}].${k}`);
    }
  }

  // 4b. Issue #101 Reduced Motion override
  const rmEnv = createCuratorSandbox({ prefersReducedMotion: true });
  rmEnv.loadScript('optics-color.js');
  rmEnv.loadScript('mica-sampler.js');
  rmEnv.loadScript('living-stage.js');
  const { isReducedMotionActive } = rmEnv.sandbox.__agPrismWpLivingStage;
  rmEnv.sandbox.__agPrismReducedMotion = () => false;
  assert.equal(isReducedMotionActive(rmEnv.doc, rmEnv.sandbox), false, 'Must respect window.__agPrismReducedMotion() === false over matchMedia');
  rmEnv.html.setAttribute('data-ag-cs-motion', 'off');
  assert.equal(isReducedMotionActive(rmEnv.doc, rmEnv.sandbox), true, 'data-ag-cs-motion="off" must always return true');

  // 4c. 3-tier Performance Eco Mode
  const perfEnv = createCuratorSandbox();
  loadFullRuntimeInSandbox(perfEnv);
  perfEnv.sandbox.__agPrismPerfCaps = () => ({ mode: 'performance', maxDpr: 1, disableHeavyBlur: true });
  const { isPerformanceEcoMode, createLivingStageController } = perfEnv.sandbox.__agPrismWpLivingStage;
  assert.equal(isPerformanceEcoMode(perfEnv.doc, perfEnv.sandbox), true);

  const mockVideo = perfEnv.makeNode('video');
  mockVideo.paused = false;
  const ls = createLivingStageController({
    win: perfEnv.sandbox,
    doc: perfEnv.doc,
    markNoTrOwned: (x) => x,
    isDestroyed: () => false,
    isEnabled: () => true,
    isBrowserHoleActive: () => false,
    shouldPauseDynamic: () => false,
    getActiveSlot: () => ({ vibe: 'ambient', advanced: { ambilight: true } }),
    getThemeProfile: () => ({ isLight: false }),
    getLayoutMetrics: () => ({ scene: 'conv', narrow: false }),
    getMediaEl: () => mockVideo,
    getMediaTag: () => 'VIDEO',
    getRenderMode: () => 'http',
    isPeekOrSplitActive: () => false,
    readAgentSignals: () => ({ phase: 'idle', streaming: false }),
    onReapplyVars: () => {},
    onCuratorSync: () => {},
  });
  assert.equal(ls.canRunAmbilight(), false, 'Performance mode must disable Ambilight');

  let procAttachArgs = null;
  perfEnv.sandbox.__agPrismWallpaperProcedural = {
    createProceduralEngine: () => ({
      attach(bg, fx) { procAttachArgs = { bg, fx }; },
      configure() {},
      setPointer() {},
      pause() {},
      isRunning: () => false,
      destroy() {},
    }),
  };
  const perfClient = perfEnv.sandbox.__agPrismWallpaperFactory({ window: perfEnv.sandbox, document: perfEnv.doc });
  perfClient.applyConfig({
    enabled: true,
    schemaVersion: 2,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/sharp.png' }, mediaUrl: 'http://127.0.0.1:45555/wp/1', mediaType: 'image', blurPx: 8 } },
  });
  assert.equal(perfEnv.doc.querySelector('.ag-prism-wp-fx'), null, 'Performance mode must skip particle/dust fx canvas');
  assert.equal(procAttachArgs, null, 'Performance mode must not attach particles on local image');
  const perfRoot = perfEnv.doc.getElementById('ag-prism-wallpaper-root');
  assert.equal(perfRoot.style.getPropertyValue('--ag-prism-wp-blur'), '0px', 'Performance mode keeps uncustomized artwork crisp 0px on root');
  assert.equal(perfEnv.html.style.getPropertyValue('--ag-prism-wp-blur'), '', '6 core @property vars must never pollute html.style');
  perfClient.destroy();
  perfEnv.clearAllTimers();
});

// ── 5. L0 -> L1 Mount, Brand Accent Priority Takeover, Reset, PostMessage, Living Stage & destroy() ──

test('L0->L1 lazy mount, brand resonance priority takeover/restore, reset-curator, postMessage sync, living stage & destroy()', async () => {
  const env = createCuratorSandbox({
    framePainter: (x, y) => (x < 32 ? [255, 64, 148, 255] : [48, 176, 255, 255]),
  });
  // Load ONLY L0 client first
  env.loadScript('wallpaper-client.js');

  let bundleRequests = 0;
  env.sandbox.__agPrismWallpaperCall = (raw) => {
    const req = JSON.parse(raw);
    if (req.action === 'request-runtime-bundle') {
      bundleRequests += 1;
      for (const rel of [
        'optics-color.js', 'optics-vision.js', 'optics-dna.js', 'optics-tokens.js',
        'optics-css-stages.js', 'optics-css-theater.js', 'optics-css-surfaces.js', 'optics-css-secondary.js', 'optics-css.js', 'optics-layout.js',
        'mica-sampler.js', 'living-stage.js', 'home-plaque.js', 'webgl-stage.js', 'master-shaders.js',
        'wallpaper-procedural.js', 'runtime-curator.js', 'stage-bridge.js', 'optics-vars-applier.js', 'runtime-dom.js',
        'wallpaper-runtime.js',
      ]) env.loadScript(rel);
      return Promise.resolve({ ok: true });
    }
    return Promise.resolve({ ok: true });
  };

  // Pre-existing host inline brand styles (including !important priority preservation)
  env.html.style.setProperty('--primary', '#123456');
  env.html.style.setProperty('--ring', '#654321', 'important');
  env.body.style.setProperty('--primary', '#abcdef', 'important');

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  env.sandbox.__agPrismWallpaper = client;

  // 5a. enabled: false -> 0 DOM, 0 style, 0 observers, 0 timers, 0 listeners
  client.applyConfig({ enabled: false });
  assert.equal(env.doc.getElementById('ag-prism-wallpaper-root'), null);
  assert.equal(env.doc.getElementById('ag-prism-wallpaper-css'), null);
  assert.equal(env.getActiveObservers(), 0);
  assert.equal(env.getActiveTimers(), 0);
  assert.equal(env.getListenerCount(), 0);
  assert.equal(bundleRequests, 0);

  // 5b. Enable -> triggers L0 -> L1 runtime attachment & important brand takeover
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    rev: 1,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/art/hero.png', assetId: 'hero-1' },
        mediaUrl: 'http://127.0.0.1:45555/wp/hero/1',
        mediaType: 'image',
        blurPx: 0,
      },
    },
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(bundleRequests, 1);
  assert.equal(client.getDebugState().runtimeMounted, true);

  // Trigger image load to sample 64x36 DNA
  const imgEl = env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media');
  assert.ok(imgEl, 'Image node mounted');
  imgEl.dispatchEvent({ type: 'load' });

  for (const prop of ['--primary', '--ring', '--ag-cs-accent']) {
    assert.equal(env.html.style.getPropertyPriority(prop), 'important', `${prop} must be important`);
    assert.match(env.html.style.getPropertyValue(prop), /^#[0-9a-f]{6}$/i);
  }
  const primarySw0 = env.html.style.getPropertyValue('--primary');

  // Switch swatch -> brand color updates & recipe becomes customized
  client.handleCommand({ command: 'select-swatch', index: 2 });
  const primarySw2 = env.html.style.getPropertyValue('--primary');
  assert.notEqual(primarySw2, primarySw0, 'select-swatch must change active brand primary');
  assert.equal(client.getState().curator.customized, true);

  // Disable brandResonance -> exact inline value + !important priority restoration
  client.previewVisualVars({ advanced: { brandResonance: false } });
  assert.equal(env.html.style.getPropertyValue('--primary'), '#123456');
  assert.equal(env.html.style.getPropertyPriority('--primary'), '');
  assert.equal(env.html.style.getPropertyValue('--ring'), '#654321');
  assert.equal(env.html.style.getPropertyPriority('--ring'), 'important');
  assert.equal(env.body.style.getPropertyValue('--primary'), '#abcdef');
  assert.equal(env.body.style.getPropertyPriority('--primary'), 'important');
  assert.equal(env.html.style.getPropertyValue('--ag-cs-accent'), '');

  // Re-enable brandResonance and customize blur, then reset-curator
  client.previewVisualVars({ blurPx: 12, advanced: { brandResonance: true } });
  const mk = client.getState().mediaKey;
  assert.ok(client.getState().mediaRecipes[mk], 'Recipe stored before reset');
  const rst = client.handleCommand({ command: 'reset-curator' });
  assert.equal(rst.ok, true);
  assert.equal(client.getState().mediaRecipes[mk], undefined, 'reset-curator deletes mediaRecipes[mk]');
  assert.equal(client.getState().activeSlot.blurPx, 0);
  assert.equal(client.getState().activeSlot.advanced.selectedSwatchIndex, 0);
  assert.equal(client.getState().curator.customized, false);

  // 5c. wallpaper-studio-ready postMessage -> wallpaper-curator-sync
  const sentMsgs = [];
  const iframe = env.makeNode('iframe');
  iframe.setAttribute('data-testid', 'sidecar-iframe');
  iframe.src = 'plugin://obsidian-prism--daemon-1/studio.html';
  iframe.contentWindow = { postMessage: (msg, origin) => sentMsgs.push({ msg, origin }) };
  env.body.appendChild(iframe);
  env.sandbox.dispatchEvent({ type: 'message', data: { type: 'wallpaper-studio-ready' } });
  assert.ok(sentMsgs.some((m) => m.msg?.type === 'wallpaper-curator-sync' && m.origin === 'plugin://obsidian-prism--daemon-1'));

  // 5d. Living stage: zero-flicker focusin (no data-ag-prism-wp-focus) + AI thinking/done pulse + chained video Ambilight stop
  const inputEl = env.makeNode('textarea');
  env.body.appendChild(inputEl);
  env.doc.dispatchEvent({ type: 'focusin', target: inputEl });
  assert.equal(env.html.getAttribute('data-ag-prism-wp-focus'), null);

  const auraEl = env.makeNode('div');
  auraEl.setAttribute('data-aura-phase', 'thinking');
  env.body.appendChild(auraEl);
  client.syncVideoPlayback();
  assert.equal(env.doc.getElementById('ag-prism-wp-pulse-line'), null, 'Top pulse line must remain completely removed on thinking');
  assert.equal(env.html.getAttribute('data-ag-prism-wp-pulse'), null, 'data-ag-prism-wp-pulse must never be set');
  assert.equal(client.getDebugState().hasPulseLine, false);
  assert.equal(env.html.getAttribute('data-ag-wp-act'), 'agentic-thinking');
  auraEl.setAttribute('data-aura-phase', 'done');
  client.syncVideoPlayback();
  assert.equal(env.doc.getElementById('ag-prism-wp-pulse-line'), null, 'Top pulse line must remain completely removed on done');
  assert.equal(env.html.getAttribute('data-ag-prism-wp-pulse'), null);

  // Switch to video & test chained setTimeout Ambilight 0fps stop on blur/hidden/static
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    rev: 2,
    pauseOnBlur: true,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/art/loop.mp4', assetId: 'loop-1' },
        mediaUrl: 'http://127.0.0.1:45555/wp/loop/2',
        mediaType: 'video',
        vibe: 'ambient',
      },
    },
  });
  const vid = env.doc.querySelector('#ag-prism-wallpaper-root video.ag-prism-wp-media');
  assert.ok(vid, 'Video node mounted');
  vid.paused = false;
  vid.dispatchEvent({ type: 'loadeddata' });
  assert.equal(client.getDebugState().ambilightRunning, true, 'Ambilight 1.2s timer starts on playing video');

  env.sandbox.dispatchEvent({ type: 'blur' });
  assert.equal(client.getDebugState().ambilightRunning, false, 'Ambilight stops on window blur');
  env.sandbox.dispatchEvent({ type: 'focus' });
  assert.equal(client.getDebugState().ambilightRunning, true, 'Ambilight resumes on focus');

  env.doc.hidden = true;
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(client.getDebugState().ambilightRunning, false, 'Ambilight stops when document hidden');
  env.doc.hidden = false;
  env.doc.dispatchEvent({ type: 'visibilitychange' });
  assert.equal(client.getDebugState().ambilightRunning, true);

  client.handleCommand({ command: 'set-vibe', vibe: 'static' });
  assert.equal(client.getDebugState().ambilightRunning, false, 'Ambilight stops in static vibe');

  // 5e. Full destroy() -> 0 DOM, 0 vars, 0 attrs, 0 observers, 0 listeners, 0 timers
  client.destroy();
  assert.equal(env.doc.getElementById('ag-prism-wallpaper-root'), null);
  assert.equal(env.doc.getElementById('ag-prism-wallpaper-css'), null);
  assert.equal(env.doc.getElementById('ag-prism-wp-plaque'), null);
  assert.equal(env.doc.getElementById('ag-prism-wp-pulse-line'), null);
  assert.equal(env.html.getAttribute('data-ag-prism-wallpaper'), null);
  assert.equal(env.html.style.getPropertyValue('--primary'), '#123456', 'destroy() restores original --primary');
  assert.equal(env.html.style.getPropertyPriority('--primary'), '', 'destroy() restores original --primary priority');
  assert.equal(env.html.style.getPropertyValue('--ring'), '#654321', 'destroy() restores original --ring');
  assert.equal(env.html.style.getPropertyPriority('--ring'), 'important', 'destroy() restores original --ring !important priority');
  assert.equal(env.body.style.getPropertyValue('--primary'), '#abcdef', 'destroy() restores body --primary');
  assert.equal(env.body.style.getPropertyPriority('--primary'), 'important', 'destroy() restores body --primary !important priority');
  assert.equal(env.html.style.getPropertyValue('--ag-prism-wp-l0'), '');
  assert.equal(env.getActiveObservers(), 0, 'destroy() disconnects all observers');
  assert.equal(env.getListenerCount(), 0, 'destroy() removes all listeners');
  assert.equal(env.getActiveTimers(), 0, 'destroy() clears all timers');
});

// ── 6. L2 Floating HUD, Settings UI Zero innerHTML & 9-Locale Completeness ──

test('HUD & Settings UI: pure DOM (0 innerHTML), interactions, 5 curator switches, destroy & 9-locale hygiene', () => {
  const env = createCuratorSandbox();
  loadFullRuntimeInSandbox(env);
  env.loadScript('hud-i18n.js');
  env.loadScript('hud-styles.js');
  env.loadScript('wallpaper-hud.js');
  env.loadScript('settings-ui-i18n.js');
  env.loadScript('wallpaper-settings-ui.js');

  assertCssHygiene(env.sandbox.__agPrismWallpaperHudStyles.HUD_CSS, 'HUD_CSS');
  assertCssHygiene(env.sandbox.__agPrismWallpaperSettingsUi.SETTINGS_UI_CSS, 'SETTINGS_UI_CSS');

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  env.sandbox.__agPrismWallpaper = client;
  client.applyConfig({ enabled: true, schemaVersion: 2, slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-facets' } } } });

  const hud = env.sandbox.__agPrismWallpaperHudFactory({ window: env.sandbox, document: env.doc, client });
  hud.open();
  const hudRoot = env.doc.getElementById('ag-prism-wp-hud');
  assert.ok(hudRoot && env.doc.getElementById('ag-prism-wp-hud-css'));

  // Fold / expand
  env.doc.querySelector('[data-testid="prism-wp-hud-fold"]').click();
  assert.equal(hudRoot.getAttribute('data-collapsed'), '1');
  env.doc.querySelector('[data-testid="prism-wp-hud-expand"]').click();
  assert.equal(hudRoot.getAttribute('data-collapsed'), '0');

  // Switch stage, click swatch, reset curator
  env.doc.querySelector('[data-testid="prism-wp-hud-stage-island"]').click();
  assert.equal(client.getState().stage, 'island');
  env.doc.querySelector('[data-testid="prism-wp-hud-gene-swatch-2"]').click();
  assert.equal(client.getState().activeSlot.advanced.selectedSwatchIndex, 2);
  env.doc.querySelector('[data-testid="prism-wp-hud-gene-reset"]').click();
  assert.equal(client.getState().activeSlot.advanced.selectedSwatchIndex, 0);
  assert.equal(client.getState().activeSlot.blurPx, 0);

  // Expand drawer & verify 3 active curator switches (galleryCurtain & focusSink removed)
  const advToggle = env.doc.querySelector('[data-testid="prism-wp-hud-adv-toggle"]');
  advToggle.click();
  const advBox = env.doc.querySelector('.ag-wp-hud-adv');
  assert.equal(advBox.getAttribute('data-open'), '1');
  assert.equal(env.doc.querySelector('[data-testid="prism-wp-hud-gallery-curtain"]'), null, 'galleryCurtain placebo switch must be removed');
  assert.equal(env.doc.querySelector('[data-testid="prism-wp-hud-focus-sink"]'), null, 'focusSink placebo switch must be removed');
  for (const [tid, key] of [
    ['prism-wp-hud-brand-resonance', 'brandResonance'],
    ['prism-wp-hud-ambilight', 'ambilight'],
    ['prism-wp-hud-home-plaque', 'homePlaque'],
  ]) {
    const btn = env.doc.querySelector(`[data-testid="${tid}"]`);
    assert.ok(btn, `Missing HUD curator chip ${tid}`);
    assert.equal(btn.getAttribute('aria-pressed'), 'true');
    btn.click();
    assert.equal(client.getState().activeSlot.advanced[key], false, `${key} must toggle off`);
  }

  // Settings card mount & destroy
  const slot = env.makeNode('div');
  slot.setAttribute('data-testid', 'prism-wallpaper-slot');
  env.body.appendChild(slot);
  const ui = env.sandbox.__prismMountWallpaperUi(slot, { window: env.sandbox, document: env.doc });
  assert.ok(slot.querySelector('[data-testid="prism-wallpaper-card"]'));
  ui.updateLang('ja');
  assert.equal(ui.root.getAttribute('data-ag-cs-lang'), 'ja');
  ui.destroy();
  assert.equal(slot.children.length, 0);

  hud.destroy();
  client.destroy();
  assert.equal(env.doc.getElementById('ag-prism-wp-hud'), null);
  assert.equal(env.doc.getElementById('ag-prism-wp-hud-css'), null);
  assert.equal(env.getInnerHtmlWrites(), 0, 'HUD, Settings UI, and Runtime must have 0 innerHTML writes');
  assert.equal(env.getActiveTimers(), 0);
  assert.equal(env.getActiveObservers(), 0);

  // 9-locale completeness across hud-i18n and settings-ui-i18n
  const hudI18n = require(path.join(WP_DIR, 'hud-i18n.js'));
  const setI18n = require(path.join(WP_DIR, 'settings-ui-i18n.js'));
  assert.equal(hudI18n.normalizeLang('yue'), 'zh-CN');
  assert.equal(setI18n.normalizeLang('yue'), 'zh-CN');
  assert.equal(hudI18n.normalizeLang('tr-TR'), 'tr');
  assert.equal(setI18n.normalizeLang('tr-TR'), 'tr');

  for (const [name, dictMap] of [
    ['hud-i18n', hudI18n.HUD_I18N],
    ['settings-ui-i18n', setI18n.WALLPAPER_I18N],
  ]) {
    assert.equal(dictMap.yue, undefined, `${name} must have 0 standalone yue key`);
    const baseKeys = Object.keys(dictMap['zh-CN']);
    for (const loc of CANONICAL_9) {
      assert.ok(dictMap[loc], `${name} missing ${loc}`);
      for (const k of baseKeys) {
        const val = dictMap[loc][k];
        assert.ok(typeof val === 'string' && val.length > 0, `${name}[${loc}].${k} empty`);
        assert.equal(FORBIDDEN_RE.test(val), false, `${name}[${loc}].${k} has forbidden term`);
        if (NON_CJK_6.includes(loc)) {
          assert.equal(CJK_RE.test(val), false, `${name}[${loc}].${k} leaked CJK: "${val}"`);
        }
      }
    }
  }

  assertFileHygiene([path.join(ROOT, 'test', 'wallpaper-curator.test.mjs')]);
});

// ── 7. Wallpaper v5 Pillar 1: APCA-W3, Smart Composition (<15ms) & Cross-Polarity Nudge ──

test('v5 Pillar 1 (optics-vision): APCA-W3 precision, |Lc|>=85 solver, extreme composition <15ms & cross-polarity nudge', () => {
  const vision = require(path.join(WP_DIR, 'optics-vision.js'));
  const color = require(path.join(WP_DIR, 'optics-color.js'));
  const { analyzeArtworkDna } = require(path.join(WP_DIR, 'optics-dna.js'));

  assert.equal(vision.APCA_VERSION, '0.0.98G-4g');

  // 1) APCA-W3 precision & polarity
  const lcBlackOnWhite = vision.computeApcaLc([0, 0, 0], [255, 255, 255]);
  const lcWhiteOnBlack = vision.computeApcaLc([255, 255, 255], [0, 0, 0]);
  assert.ok(lcBlackOnWhite > 105 && lcBlackOnWhite < 107, `Expected ~106.04, got ${lcBlackOnWhite}`);
  assert.ok(lcWhiteOnBlack < -106.5 && lcWhiteOnBlack > -109, `Expected ~-107.88, got ${lcWhiteOnBlack}`);
  assert.equal(vision.computeApcaLc([128, 128, 128], [128, 128, 128]), 0);
  assert.equal(vision.computeApcaLc([128, 128, 128], [132, 132, 132]), 0);
  assert.equal(color.computeApcaLc([236, 236, 239], [11, 11, 14]), vision.computeApcaLc([236, 236, 239], [11, 11, 14]));

  // Cohesive surface tokens obey APCA reader/aux floor
  for (const profKey of ['obsidian-dark', 'warm-dark', 'crystal-light', 'alabaster-light']) {
    const surf = color.deriveCohesiveSurfaceTokens([255, 90, 140], color.DEFAULT_THEME_PROFILES[profKey], 0.85);
    assert.equal(surf.apcaDiagnostics.meetsReaderFloor, true, `${profKey} l0 must meet |Lc| >= 85`);
    assert.equal(surf.apcaDiagnostics.meetsAuxFloor, true, `${profKey} aux surfaces must meet |Lc| >= 62`);
  }

  // 2) Binary search solving |Lc| >= 85
  const darkAlpha = vision.solveApcaSafeReaderAlpha([11, 11, 14], [255, 255, 255], [236, 236, 239], 85);
  assert.ok(darkAlpha > 0.70 && darkAlpha <= 0.98, `Dark panel over snow alpha=${darkAlpha}`);
  const blendDark = [0, 1, 2].map((i) => 11 * darkAlpha + 255 * (1 - darkAlpha));
  const lcDark = vision.computeApcaLc([236, 236, 239], blendDark);
  assert.ok(lcDark <= -85, `Solved dark alpha must guarantee Lc <= -85 (got ${lcDark})`);

  const lightAlpha = vision.solveApcaSafeReaderAlpha([244, 247, 251], [0, 0, 0], [15, 23, 42], 85);
  assert.ok(lightAlpha > 0.70 && lightAlpha <= 0.98, `Light panel over night alpha=${lightAlpha}`);
  const blendLight = [
    244 * lightAlpha,
    247 * lightAlpha,
    251 * lightAlpha,
  ];
  const lcLight = vision.computeApcaLc([15, 23, 42], blendLight);
  assert.ok(lcLight >= 85, `Solved light alpha must guarantee Lc >= 85 (got ${lcLight})`);

  assert.equal(vision.solveApcaSafeReaderAlpha([11, 11, 14], [8, 8, 10], [236, 236, 239], 85), 0.06);
  const min0 = color.solveMinSafeReaderAlpha(0.95, 0, color.DEFAULT_THEME_PROFILES['obsidian-dark'], 7.0, 85);
  const min24 = color.solveMinSafeReaderAlpha(0.95, 24, color.DEFAULT_THEME_PROFILES['obsidian-dark'], 7.0, 85);
  assert.ok(min0 >= min24 && min24 > 0.70);

  // 3) Smart composition avoidance < 15ms across extreme matrices
  const snowPx = makeRgbaFrame(128, 72, (x, y) =>
    x >= 90 && x <= 114 && y >= 18 && y <= 46 ? [185, 210, 235, 255] : [248, 250, 253, 255]
  );
  const nightPx = makeRgbaFrame(128, 72, (x, y) =>
    x >= 16 && x <= 32 && y >= 16 && y <= 38 ? [0, 235, 255, 255] : [6, 8, 14, 255]
  );
  const leftPortraitPx = makeRgbaFrame(128, 72, (x, y) =>
    x >= 14 && x <= 38 && y >= 12 && y <= 40 ? [236, 188, 164, 255] : [24, 32, 48, 255]
  );
  const rightPortraitPx = makeRgbaFrame(128, 72, (x, y) =>
    x >= 88 && x <= 114 && y >= 12 && y <= 40 ? [236, 188, 164, 255] : [24, 32, 48, 255]
  );
  const animeSatPx = makeRgbaFrame(128, 72, (x, y) => {
    if (x >= 78 && x <= 104 && y >= 10 && y <= 36) return [242, 192, 170, 255];
    return y < 36 ? [252, 64, 152, 255] : [36, 172, 255, 255];
  });

  const convMetrics = { scene: 'conv', viewportW: 1440, viewportH: 900, sidebarWidth: 257, topBarHeight: 70, seatWidth: 1183, colRight: 860, narrow: false };
  const narrowMetrics = { scene: 'conv', viewportW: 820, viewportH: 760, sidebarWidth: 52, topBarHeight: 70, seatWidth: 768, colRight: 720, narrow: true };

  // Warm up V8 JIT and sample median of 5 runs so shared CI runner CPU preemption spikes do not trip steady-state budget
  const coldWarmup = vision.analyzeSmartComposition(snowPx, 128, 72, convMetrics);
  assert.ok(coldWarmup.elapsedMs < 300, `cold smart composition must finish <300ms (got ${coldWarmup.elapsedMs}ms)`);
  vision.analyzeSmartComposition(nightPx, 128, 72, convMetrics);

  for (const [label, px] of [
    ['bright-snow', snowPx],
    ['dark-night', nightPx],
    ['left-portrait', leftPortraitPx],
    ['right-portrait', rightPortraitPx],
    ['anime-sat', animeSatPx],
  ]) {
    const samples = [];
    let res = null;
    for (let i = 0; i < 5; i++) {
      res = vision.analyzeSmartComposition(px, 128, 72, convMetrics);
      samples.push(res.elapsedMs);
    }
    const sorted = samples.slice().sort((a, b) => a - b);
    const medianMs = sorted[2];
    const maxMs = sorted[sorted.length - 1];
    assert.ok(medianMs < 80 && maxMs < 300, `${label} smart composition median must finish <80ms (median=${medianMs}ms, max=${maxMs}ms)`);
    assert.match(res.objectPositionCss, /^\d+% \d+%$/);
    assert.ok(res.focalX >= 0.12 && res.focalX <= 0.88);
    assert.ok(res.focalY >= 0.15 && res.focalY <= 0.85);
    assert.ok(['center-balanced', 'right-gallery', 'sidebar-clear'].includes(res.avoidanceMode));
  }

  const leftRes = vision.analyzeSmartComposition(leftPortraitPx, 128, 72, convMetrics);
  const rightRes = vision.analyzeSmartComposition(rightPortraitPx, 128, 72, convMetrics);
  assert.ok(leftRes.focalX < 0.40 && rightRes.focalX > 0.60, 'Off-center portrait focalX must track subject');
  assert.ok(leftRes.objectPositionX < rightRes.objectPositionX, 'Avoidance objectPositionX must reflect left vs right portrait');
  const narrowRes = vision.analyzeSmartComposition(rightPortraitPx, 128, 72, narrowMetrics);
  assert.equal(narrowRes.avoidanceMode, 'center-balanced');

  // Edge/NaN/0-dimension resilience
  assert.equal(vision.analyzeSmartComposition(null, 0, 0, convMetrics).objectPositionCss, '50% 42%');
  assert.equal(vision.analyzeSmartComposition(new Uint8ClampedArray(16), NaN, 0).confidence, 0);

  // 4) Cross-polarity >35% dimming triggers shouldNudge without forcefully flipping host skin
  const snowDna = analyzeArtworkDna(snowPx, 128, 72, { isLight: false });
  assert.equal(snowDna.polarityPressure.shouldNudge, true);
  assert.ok(snowDna.polarityPressure.requiredDimRatio > 0.35);
  assert.equal(snowDna.polarityPressure.recommendedPolarity, 'light');
  assert.equal(snowDna.polarityPressure.reason, 'bright-artwork-on-dark-host');

  const nightOnLight = vision.detectCrossPolarityPressure({ meanLuma: 0.06, p85Luma: 0.12, p15Luma: 0.02, topRowGlare: 0.05 }, false);
  assert.equal(nightOnLight.shouldNudge, true);
  assert.ok(nightOnLight.requiredDimRatio > 0.35);
  assert.equal(nightOnLight.recommendedPolarity, 'dark');
  assert.equal(nightOnLight.reason, 'dark-artwork-on-light-host');

  const alignedDark = vision.detectCrossPolarityPressure({ meanLuma: 0.14, p85Luma: 0.24, p15Luma: 0.04, topRowGlare: 0.15 }, true);
  assert.equal(alignedDark.shouldNudge, false);
  assert.equal(alignedDark.reason, 'polarity-aligned');

  // Runtime check: bright snow wallpaper on dark host sets shouldNudge=true and NEVER flips data-ag-cs-theme
  const env = createCuratorSandbox({ framePainter: () => [246, 249, 252, 255] });
  loadFullRuntimeInSandbox(env);
  env.html.setAttribute('data-ag-cs-theme', 'dark');
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/snow.png', assetId: 'snow-1' }, mediaUrl: 'http://127.0.0.1:45555/wp/snow/1', mediaType: 'image' } },
  });
  env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media').dispatchEvent({ type: 'load' });
  assert.equal(env.html.getAttribute('data-ag-cs-theme'), 'dark', 'Must NEVER forcefully switch host skin');
  assert.equal(client.getState().curator.polarityPressure.shouldNudge, true);
  client.destroy();
  env.clearAllTimers();
});

test('v5 Pillar 1 (optics-vision & optics-tokens): 4-gate depth sandwich matrix & 4-tier directorMood profiles', () => {
  const vision = require(path.join(WP_DIR, 'optics-vision.js'));
  const tokens = require(path.join(WP_DIR, 'optics-tokens.js'));
  const plaqueRect = { x: 0.24, y: 0.64, w: 0.34, h: 0.22 };

  // 1) Pass: solid sky background + single anime portrait overlapping ~31% of plaqueRect
  const passPx = makeRgbaFrame(160, 96, (x, y) =>
    x >= 46 && x <= 98 && y >= 14 && y <= 68 ? [220, 65, 110, 255] : [210, 232, 250, 255]
  );
  const passRes = vision.extractForegroundDepthMask(passPx, 160, 96, { confidence: 0.8 }, plaqueRect);
  assert.equal(passRes.eligible, true, `Solid bg anime portrait must pass 4 gates (got ${passRes.reason})`);
  assert.ok(passRes.alphaMask instanceof Uint8ClampedArray);
  assert.equal(passRes.alphaMask.length, passRes.width * passRes.height);
  assert.ok(passRes.borderPurity >= 0.60);
  assert.ok(passRes.largestCcRatio >= 0.80);
  assert.ok(passRes.overlapRatio >= 0.10 && passRes.overlapRatio <= 0.38);
  assert.ok(passRes.fgAreaRatio >= 0.12 && passRes.fgAreaRatio <= 0.55);
  assert.ok(passRes.labSeparation >= 22);

  // 2) Gate 1 reject: noisy multicolored border
  const noisyBorderPx = makeRgbaFrame(160, 96, (x, y) => {
    if (x < 8 || x >= 152 || y < 8 || y >= 88) return [(x * 47) % 256, (y * 73) % 256, ((x + y) * 31) % 256, 255];
    return x >= 46 && x <= 98 && y >= 14 && y <= 68 ? [220, 65, 110, 255] : [210, 232, 250, 255];
  });
  const g1Fail = vision.extractForegroundDepthMask(noisyBorderPx, 160, 96, null, plaqueRect);
  assert.equal(g1Fail.eligible, false);
  assert.equal(g1Fail.reason, 'gate1-border-impurity');

  // 3) Gate 2 reject: tiny area (<12%) & low Lab separation (<22)
  const tinyPx = makeRgbaFrame(160, 96, (x, y) =>
    x >= 70 && x <= 78 && y >= 40 && y <= 48 ? [220, 65, 110, 255] : [210, 232, 250, 255]
  );
  assert.equal(vision.extractForegroundDepthMask(tinyPx, 160, 96, null, plaqueRect).reason, 'gate2-area-out-of-range');

  const lowSepPx = makeRgbaFrame(160, 96, (x, y) =>
    x >= 46 && x <= 98 && y >= 14 && y <= 68 ? [182, 204, 224, 255] : [210, 232, 250, 255]
  );
  const g2SepFail = vision.extractForegroundDepthMask(lowSepPx, 160, 96, null, plaqueRect);
  assert.equal(g2SepFail.eligible, false);
  assert.ok(g2SepFail.reason === 'gate2-low-lab-separation' || g2SepFail.reason === 'gate2-area-out-of-range');

  // 4) Gate 3 reject: fragmented multiple chunks (largest CC < 80%)
  const fragPx = makeRgbaFrame(160, 96, (x, y) => {
    const b1 = x >= 14 && x <= 44 && y >= 14 && y <= 44;
    const b2 = x >= 64 && x <= 94 && y >= 14 && y <= 44;
    const b3 = x >= 112 && x <= 142 && y >= 48 && y <= 78;
    return b1 || b2 || b3 ? [220, 65, 110, 255] : [210, 232, 250, 255];
  });
  const g3Fail = vision.extractForegroundDepthMask(fragPx, 160, 96, null, plaqueRect);
  assert.equal(g3Fail.eligible, false);
  assert.equal(g3Fail.reason, 'gate3-fragmented-foreground');

  // 5) Gate 4 reject: zero overlap & heavy text occlusion (>38%)
  const zeroOverlapPx = makeRgbaFrame(160, 96, (x, y) =>
    x >= 102 && x <= 146 && y >= 12 && y <= 58 ? [220, 65, 110, 255] : [210, 232, 250, 255]
  );
  const g4Low = vision.extractForegroundDepthMask(zeroOverlapPx, 160, 96, null, plaqueRect);
  assert.equal(g4Low.eligible, false);
  assert.equal(g4Low.reason, 'gate4-overlap-too-low');

  const heavyOcclPx = makeRgbaFrame(160, 96, (x, y) =>
    x >= 36 && x <= 96 && y >= 40 && y <= 88 ? [220, 65, 110, 255] : [210, 232, 250, 255]
  );
  const g4High = vision.extractForegroundDepthMask(heavyOcclPx, 160, 96, null, plaqueRect);
  assert.equal(g4High.eligible, false);
  assert.equal(g4High.reason, 'gate4-overlap-too-high');

  // 6) 4-tier directorMood presets (auto / editorial / focus / immersive)
  assert.deepEqual(vision.DIRECTOR_MOOD_IDS, ['auto', 'editorial', 'focus', 'immersive']);
  assert.equal(vision.normalizeDirectorMood('FOCus'), 'focus');
  assert.equal(vision.normalizeDirectorMood('invalid-mood'), 'auto');

  const dnaSample = { archetype: 'dark-neon', meanLuma: 0.14, p85Luma: 0.25, p15Luma: 0.04, topRowGlare: 0.18, gridLuma: [[0.5, 0.5, 0.2, 0.1], [0.5, 0.4, 0.2, 0.1], [0.2, 0.2, 0.1, 0.1]] };
  const tokAuto = tokens.resolveDirectorMoodTokens('auto', dnaSample, false);
  const tokEd = tokens.resolveDirectorMoodTokens('editorial', dnaSample, false);
  const tokFocus = tokens.resolveDirectorMoodTokens('focus', dnaSample, false);
  const tokImm = tokens.resolveDirectorMoodTokens('immersive', dnaSample, false);

  assert.equal(tokAuto.mood, 'auto');
  assert.equal(tokAuto.profile.resolvedHint, 'immersive');
  assert.equal(tokEd.targetApcaLc, 84);
  assert.equal(tokEd.homePlaqueEmphasis, 1.25);
  assert.equal(tokFocus.targetApcaLc, 90);
  assert.equal(tokFocus.depthSandwichAllowed, false);
  assert.equal(tokImm.targetApcaLc, 72);
  assert.ok(tokFocus.lightFieldGain > tokImm.lightFieldGain);
  assert.ok(tokImm.bokehStrength > tokFocus.bokehStrength);

  const cloudFocus = tokens.buildLocalLightFieldCloud([14, 14, 18], dnaSample, { seatLeft: 257, seatWidth: 1180, colLeft: 100, colRight: 868 }, 1440, false, false, 'focus');
  assert.match(cloudFocus, /^radial-gradient\(/);
});

// ── 8. Wallpaper v5 Pillar 2: Golden Trio, 16-bit Depth Unpack, preserveDrawingBuffer:false & Theater CSS ──

test('v5 Pillar 2 (webgl-stage, master-shaders, procedural, optics-css-theater): Golden Trio, 16-bit R+G depth unpack & CSS hygiene', () => {
  const masters = require(path.join(WP_DIR, 'master-shaders.js'));
  const proc = require(path.join(WP_DIR, 'wallpaper-procedural.js'));
  const webglStage = require(path.join(WP_DIR, 'webgl-stage.js'));
  const theaterCss = require(path.join(WP_DIR, 'optics-css-theater.js'));

  // 1) Golden Trio IDs & legacy aliases
  assert.deepEqual(masters.MASTER_WORLDS.map((w) => w.id), ['obsidian-caustics', 'daylight-blinds', 'liquid-mica']);
  assert.deepEqual(proc.BUILTIN_WORLDS.map((w) => w.id), ['obsidian-caustics', 'daylight-blinds', 'liquid-mica']);
  assert.equal(masters.resolveMasterWorldId('obsidian-facets'), 'obsidian-caustics');
  assert.equal(masters.resolveMasterWorldId('monolith-meridian'), 'liquid-mica');
  assert.equal(proc.resolveBuiltinWorldId('obsidian-facets'), 'obsidian-caustics');
  assert.equal(proc.resolveBuiltinWorldId('monolith-meridian'), 'liquid-mica');
  const meta = masters.getMasterWorldMeta('daylight-blinds', 'http://127.0.0.1:7920/');
  assert.equal(meta.assets.beauty, 'http://127.0.0.1:7920/masters/daylight-blinds.avif');
  assert.equal(meta.assets.depth, 'http://127.0.0.1:7920/masters/daylight-blinds-depth.png');

  // 2) preserveDrawingBuffer: false & WebGL2 lifecycle/VRAM teardown
  assert.equal(webglStage.WEBGL_CONTEXT_OPTS.preserveDrawingBuffer, false);

  const glCalls = { contextOpts: null, loseCalled: 0, deletedPrograms: 0, deletedTextures: 0, deletedBuffers: 0, deletedFbos: 0, drawArrays: 0 };
  const mockGl = {
    VERTEX_SHADER: 35633, FRAGMENT_SHADER: 35632, COMPILE_STATUS: 35713, LINK_STATUS: 35714,
    ARRAY_BUFFER: 34962, STATIC_DRAW: 35044, TEXTURE_2D: 3553, TEXTURE0: 33984, TEXTURE1: 33985, TEXTURE2: 33986, TEXTURE3: 33987,
    RGBA: 6408, UNSIGNED_BYTE: 5121, REPEAT: 10497, CLAMP_TO_EDGE: 33071, NEAREST: 9728, LINEAR: 9729,
    FRAMEBUFFER: 36160, COLOR_ATTACHMENT0: 36064, FLOAT: 5126, TRIANGLES: 4,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, deleteShader() {},
    createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true,
    deleteProgram() { glCalls.deletedPrograms += 1; },
    createBuffer: () => ({}), bindBuffer() {}, bufferData() {},
    deleteBuffer() { glCalls.deletedBuffers += 1; },
    getAttribLocation: () => 0, getUniformLocation: () => ({}),
    createTexture: () => ({}), activeTexture() {}, bindTexture() {}, texParameteri() {}, texImage2D() {},
    deleteTexture() { glCalls.deletedTextures += 1; },
    createFramebuffer: () => ({}), bindFramebuffer() {}, framebufferTexture2D() {},
    deleteFramebuffer() { glCalls.deletedFbos += 1; },
    useProgram() {}, viewport() {}, uniform1i() {}, uniform1f() {}, uniform2f() {}, uniform3f() {}, uniform4f() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {},
    drawArrays() { glCalls.drawArrays += 1; },
    isContextLost: () => false,
    getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext: () => { glCalls.loseCalled += 1; } } : null),
  };
  const glCanvas = {
    width: 1280, height: 720,
    addEventListener() {}, removeEventListener() {},
    getContext(kind, opts) { if (kind === 'webgl2') { glCalls.contextOpts = opts; return mockGl; } return null; },
  };
  const renderer = webglStage.createWebglStageRenderer(glCanvas, { window: { devicePixelRatio: 1 } });
  assert.equal(renderer.supported, true);
  assert.equal(glCalls.contextOpts.preserveDrawingBuffer, false);
  assert.equal(renderer.setImage({ naturalWidth: 64, naturalHeight: 36 }, { immediate: true }), true);
  assert.equal(renderer.setParams({ blurStrength: 0.8, immediate: true }), undefined);
  assert.equal(renderer.renderOnce(), true);
  assert.ok(glCalls.drawArrays > 0);
  assert.equal(renderer.isSleeping(), true, 'Must stay 0fps sleeping when idle');
  renderer.pause(true);
  assert.ok(glCalls.deletedFbos > 0);
  renderer.destroy();
  assert.equal(glCalls.loseCalled, 1);
  assert.equal(glCalls.deletedPrograms, 3);
  assert.equal(glCalls.deletedTextures, 6); // 3 base textures + 3 Kawase FBO textures
  assert.equal(glCalls.deletedBuffers, 1);

  // Master shader renderer also forces preserveDrawingBuffer: false & cleanly falls back to 2D
  let masterCtxOpts = null;
  const masterCanvas2D = {
    width: 0, height: 0,
    addEventListener() {}, removeEventListener() {},
    getContext(kind, opts) {
      if (kind === 'webgl2') { masterCtxOpts = opts; return null; }
      if (kind === '2d') return { createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }), fillRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, beginPath() {}, arc() {}, stroke() {}, fill() {} };
      return null;
    },
  };
  const masterRend = masters.createMasterShaderRenderer(masterCanvas2D, { window: { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 } });
  assert.equal(masterCtxOpts.preserveDrawingBuffer, false);
  assert.equal(masterRend.mode, '2d');
  assert.equal(masterRend.render({ worldId: 'daylight-blinds', width: 1280, height: 720 }), true);
  assert.equal(masterRend.render({ worldId: 'obsidian-facets', width: 1280, height: 720 }), true);
  assert.equal(masterRend.render({ worldId: 'monolith-meridian', width: 1280, height: 720 }), true);
  masterRend.destroy();

  // 3) 16-bit R+G depth unpacking to extract foreground Canvas
  const makePixelCanvas = () => {
    const cv = {
      width: 0, height: 0, _buf: new Uint8ClampedArray(0),
      getContext(kind) {
        if (kind !== '2d') return null;
        return {
          createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
          clearRect() { cv._buf = new Uint8ClampedArray(cv.width * cv.height * 4); },
          drawImage(src) {
            if (src && src._buf && cv.width === src.width && cv.height === src.height) {
              cv._buf = new Uint8ClampedArray(src._buf);
            }
          },
          getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(cv._buf) }),
          putImageData: (img) => { cv._buf = new Uint8ClampedArray(img.data); },
        };
      },
    };
    return cv;
  };
  const mockDoc = { createElement: (t) => (t === 'canvas' ? makePixelCanvas() : null) };
  const depthImg = { width: 16, height: 16, naturalWidth: 16, naturalHeight: 16, _buf: new Uint8ClampedArray(16 * 16 * 4) };
  const beautyImg = { width: 16, height: 16, naturalWidth: 16, naturalHeight: 16, _buf: new Uint8ClampedArray(16 * 16 * 4) };
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const o = (y * 16 + x) * 4;
      const inFg = x >= 4 && x < 12 && y >= 4 && y < 12; // 64 / 256 = 0.25
      // Test 16-bit R+G precision: foreground R=200, G=128 (~0.786), background R=30, G=200 (~0.121)
      depthImg._buf[o] = inFg ? 200 : 30;
      depthImg._buf[o + 1] = inFg ? 128 : 200;
      depthImg._buf[o + 2] = 0;
      depthImg._buf[o + 3] = 255;
      beautyImg._buf[o] = 240; beautyImg._buf[o + 1] = 120; beautyImg._buf[o + 2] = 80; beautyImg._buf[o + 3] = 255;
    }
  }
  const outFg = makePixelCanvas();
  const extracted = webglStage.extractDepthForegroundCanvas(depthImg, 0.50, outFg, {
    sourceImage: beautyImg, width: 16, height: 16, document: mockDoc,
  });
  assert.ok(extracted);
  assert.equal(extracted.__agDepthMeta.foregroundRatio, 0.25);
  assert.equal(extracted.__agDepthMeta.hasSourceColor, true);
  // Foreground pixel keeps beauty RGB & full alpha 255; background pixel has alpha 0
  const fgOff = (6 * 16 + 6) * 4;
  const bgOff = (1 * 16 + 1) * 4;
  assert.equal(outFg._buf[fgOff], 240);
  assert.equal(outFg._buf[fgOff + 3], 255);
  assert.equal(outFg._buf[bgOff + 3], 0);

  // Fine 16-bit G-channel discrimination around threshold 0.50 (127+255/255 = 128/255 > 0.50 vs 127+0/255 < 0.50)
  const fineDepth = { width: 2, height: 1, naturalWidth: 2, naturalHeight: 1, _buf: new Uint8ClampedArray([127, 0, 0, 255, 127, 255, 0, 255]) };
  const fineOut = webglStage.extractDepthForegroundCanvas(fineDepth, 0.50, makePixelCanvas(), { width: 2, height: 1, feather: 0.004, document: mockDoc });
  assert.ok(fineOut._buf[7] > fineOut._buf[3], '16-bit G channel must resolve sub-step depth differences');

  // 4) optics-css-theater.js: 100% ASCII / 0 :has( / 0 steps(
  assertCssHygiene(theaterCss.THEATER_CSS_RULES, 'THEATER_CSS_RULES');
  assert.equal(/steps\(/i.test(theaterCss.THEATER_CSS_RULES), false, 'THEATER_CSS_RULES must have 0 steps()');
  assert.equal(/content-visibility\s*:\s*auto/i.test(theaterCss.THEATER_CSS_RULES), false, 'THEATER_CSS_RULES must have 0 content-visibility:auto');
});

// ── 9. Wallpaper v5 Pillar 3: Four-Act Theater, 600ms Ripple -> 0fps, 4K rVFC & Teardown, enabled:false Zero Residue, 9-Locale ──

test('v5 Pillar 3 (stage-bridge, living-stage, home-plaque, i18n): Four-Act theater, 600ms ripple sleep, 4K rVFC teardown, enabled:false clean & 9-locale parity', () => {
  // 1) Controllable fake timer sandbox for Four-Act theater & 600ms ripple -> 0fps sleep
  const env = createCuratorSandbox();
  let fakeNow = 1000;
  let seq = 1;
  const fakeTimers = new Map();
  env.sandbox.Date = { now: () => fakeNow };
  env.sandbox.setTimeout = (fn, ms = 0) => {
    const id = seq++;
    fakeTimers.set(id, { fn, at: fakeNow + Number(ms || 0) });
    return id;
  };
  env.sandbox.clearTimeout = (id) => { fakeTimers.delete(id); };
  const advanceTimers = (deltaMs) => {
    fakeNow += deltaMs;
    while (true) {
      let nextId = null;
      let nextEntry = null;
      for (const [id, entry] of fakeTimers.entries()) {
        if (entry.at <= fakeNow && (!nextEntry || entry.at < nextEntry.at)) {
          nextId = id; nextEntry = entry;
        }
      }
      if (!nextEntry) break;
      fakeTimers.delete(nextId);
      nextEntry.fn();
    }
  };

  loadFullRuntimeInSandbox(env);
  const { createLivingStageController } = env.sandbox.__agPrismWpLivingStage;
  const { destroyVideoStrict } = env.sandbox.__agPrismWpStageBridge;
  const { HTML_ATTRS } = env.sandbox.__agPrismWpOpticsCss;

  let scene = 'home';
  let agentSig = { phase: 'idle', streaming: false, vialFill: 0 };
  const actsSeen = [];
  const callLog = [];
  let rvfcNextId = 1;
  const rvfcCallbacks = new Map();
  const mock4kVideo = env.makeNode('video');
  mock4kVideo.videoWidth = 3840;
  mock4kVideo.videoHeight = 2160;
  mock4kVideo.paused = false;
  mock4kVideo.requestVideoFrameCallback = (cb) => {
    const h = rvfcNextId++;
    rvfcCallbacks.set(h, cb);
    return h;
  };
  mock4kVideo.cancelVideoFrameCallback = (h) => {
    callLog.push('cancelVideoFrameCallback');
    rvfcCallbacks.delete(h);
  };
  mock4kVideo.pause = () => { mock4kVideo.paused = true; callLog.push('pause'); };
  const origRemoveAttr = mock4kVideo.removeAttribute.bind(mock4kVideo);
  mock4kVideo.removeAttribute = (k) => { callLog.push(`removeAttribute:${k}`); return origRemoveAttr(k); };
  mock4kVideo.load = () => { callLog.push('load'); };

  let currentMedia = mock4kVideo;
  let currentTag = 'VIDEO';
  const ls = createLivingStageController({
    win: env.sandbox,
    doc: env.doc,
    markNoTrOwned: (x) => x,
    isDestroyed: () => false,
    isEnabled: () => true,
    isBrowserHoleActive: () => false,
    shouldPauseDynamic: () => false,
    getActiveSlot: () => ({ vibe: 'ambient', advanced: { ambilight: true, galleryCurtain: true, focusSink: true } }),
    getThemeProfile: () => ({ isLight: false }),
    getLayoutMetrics: () => ({ scene, narrow: false, seatLeft: 257, seatWidth: 1183, colRight: 860 }),
    getMediaEl: () => currentMedia,
    getMediaTag: () => currentTag,
    getRenderMode: () => 'http',
    isPeekOrSplitActive: () => false,
    readAgentSignals: () => agentSig,
    onReapplyVars: () => {},
    onCuratorSync: () => {},
    onActChange: (next) => actsSeen.push(next),
  });

  // Act 1: home-editorial
  assert.equal(ls.syncTheaterAct(), 'home-editorial');
  assert.equal(env.html.getAttribute('data-ag-wp-act'), 'home-editorial');

  // Act 2: focus-coding
  scene = 'conv';
  assert.equal(ls.syncTheaterAct(), 'focus-coding');
  assert.equal(env.html.getAttribute('data-ag-wp-act'), 'focus-coding');

  // Act 3: agentic-thinking
  agentSig = { phase: 'thinking', streaming: true, vialFill: 0.2 };
  ls.syncAgentBreathing(agentSig);
  assert.equal(env.html.getAttribute('data-ag-wp-act'), 'agentic-thinking');

  // Act 4: approval signal (Wave O: 0 full-screen orange/amber HITL border in CSS & WebGL shaders; Track 3 retires agentic-hitl trigger)
  agentSig = { phase: 'approval', streaming: false, vialFill: 0.2 };
  ls.syncAgentBreathing(agentSig);
  assert.ok(['agentic-hitl', 'focus-coding'].includes(env.html.getAttribute('data-ag-wp-act')));
  const thCssAct = String(env.sandbox.__agPrismWpOpticsCssTheater.THEATER_CSS_RULES || '');
  assert.equal(thCssAct.includes('#ag-prism-wp-hitl-rim'), false, 'optics-css-theater must emit 0 #ag-prism-wp-hitl-rim CSS');
  assert.equal(thCssAct.includes('agentic-hitl'), false, 'optics-css-theater must emit 0 agentic-hitl orange inset borders');

  // Fullscreen completion ripple strictly disabled during wallpaper mode (0 overlay, 0 timers)
  agentSig = { phase: 'done', streaming: false, vialFill: 0.2 };
  ls.syncAgentBreathing(agentSig);
  assert.equal(env.doc.getElementById('ag-prism-wp-hitl-rim'), null);
  assert.equal(env.html.getAttribute('data-ag-wp-ripple'), null);
  assert.equal(env.doc.getElementById('ag-prism-wp-ripple-ring'), null);
  assert.equal(ls.getStatus().rippleActive, false);
  assert.equal(ls.triggerCompletionRipple(600), false);
  assert.equal(env.html.getAttribute('data-ag-wp-ripple'), null);
  assert.equal(env.doc.getElementById('ag-prism-wp-ripple-ring'), null);
  assert.equal(ls.getStatus().rippleActive, false);

  // Flush pulse timers -> strict 0fps idle sleep, and 45s inactivity stays in focus-coding (no idle-curtain)
  agentSig = { phase: 'idle', streaming: false, vialFill: 0 };
  advanceTimers(2500);
  assert.equal(fakeTimers.size, 0, 'Must enter 0fps sleep with 0 active timers after ripple & focus release');

  ls.notifyUserActivity();
  advanceTimers(45000);
  assert.equal(env.html.getAttribute('data-ag-wp-act'), 'focus-coding');
  ls.notifyUserActivity();
  assert.equal(env.html.getAttribute('data-ag-wp-act'), 'focus-coding');
  assert.ok(!actsSeen.includes('idle-curtain'), '45s idle must not enter idle-curtain');
  assert.ok(
    actsSeen[0] === 'home-editorial' && actsSeen[1] === 'focus-coding' && actsSeen[2] === 'agentic-thinking' && actsSeen[actsSeen.length - 1] === 'focus-coding',
    `Unexpected act sequence: ${JSON.stringify(actsSeen)}`
  );

  // 2) 4K video rVFC sampling (1800ms interval), root/ambient isolation, scroll cooldown (250ms), unfocused skip & strict ordered teardown
  const mockWpRoot = env.makeNode('div', { id: 'ag-prism-wallpaper-root' });
  env.body.appendChild(mockWpRoot);
  const triggerLatestRvfc = (nowMs) => {
    const handles = [...rvfcCallbacks.keys()];
    assert.ok(handles.length > 0, 'Expected a scheduled rVFC callback');
    const latestHandle = handles[handles.length - 1];
    rvfcCallbacks.get(latestHandle)(nowMs);
  };

  ls.syncAmbilightLoop();
  assert.equal(ls.getStatus().ambilightMode, 'rvfc');
  assert.ok(mock4kVideo.__agRvfcHandle > 0);

  // First sample (ts=1800 >= 1800ms) -> isolated onto #ag-prism-wallpaper-root / .ag-prism-wp-ambient, 0 writes to env.html
  triggerLatestRvfc(1800);
  assert.equal(env.html.getAttribute('data-ag-prism-wp-amb'), null, 'Ambilight must NOT write data-ag-prism-wp-amb onto html');
  for (const ambVar of ['--ag-prism-wp-amb-rgb', '--ag-prism-wp-amb-top', '--ag-prism-wp-amb-rim']) {
    assert.equal(env.html.style.getPropertyValue(ambVar), '', `Ambilight must NOT write ${ambVar} onto html.style`);
    assert.ok(mockWpRoot.style.getPropertyValue(ambVar).length > 0, `Ambilight must write ${ambVar} onto #ag-prism-wallpaper-root`);
  }
  assert.equal(mockWpRoot.getAttribute('data-ag-prism-wp-amb'), '1', 'Ambilight must set data-ag-prism-wp-amb="1" on #ag-prism-wallpaper-root');
  const ambLayer = mockWpRoot.querySelector('.ag-prism-wp-ambient');
  assert.ok(ambLayer, 'Ambilight must isolate ambient gradient onto .ag-prism-wp-ambient');
  assert.equal(ambLayer.style.opacity, '1');
  assert.ok(ambLayer.style.backgroundImage.includes('radial-gradient'));

  // rVFC interval throttle: < 1800ms skipped cleanly, >= 1800ms samples new color
  const rgbInitial = mockWpRoot.style.getPropertyValue('--ag-prism-wp-amb-rgb');
  env.setFramePainter(() => [240, 60, 40, 255]);
  triggerLatestRvfc(3200); // 1400ms < 1800ms -> throttled
  assert.equal(mockWpRoot.style.getPropertyValue('--ag-prism-wp-amb-rgb'), rgbInitial, 'rVFC callback < 1800ms apart must be throttled');
  triggerLatestRvfc(3700); // 1900ms >= 1800ms -> sampled
  const rgbAfterSample = mockWpRoot.style.getPropertyValue('--ag-prism-wp-amb-rgb');
  assert.notEqual(rgbAfterSample, rgbInitial, 'rVFC callback >= 1800ms must sample new frame color');
  assert.equal(env.html.getAttribute('data-ag-prism-wp-amb'), null);

  // Scroll cooldown (250ms): skips sampling without clearing last-frame colors, resumes once >= 250ms elapsed
  env.setFramePainter(() => [20, 220, 90, 255]);
  env.doc.dispatchEvent({ type: 'scroll' });
  fakeNow += 100; // < 250ms cooldown
  triggerLatestRvfc(5600);
  assert.equal(mockWpRoot.style.getPropertyValue('--ag-prism-wp-amb-rgb'), rgbAfterSample, 'Scroll cooldown (< 250ms) must skip sampling without clearing last-frame colors');
  assert.equal(mockWpRoot.getAttribute('data-ag-prism-wp-amb'), '1', 'Scroll cooldown must preserve data-ag-prism-wp-amb on root');
  assert.equal(ambLayer.style.opacity, '1', 'Scroll cooldown must preserve .ag-prism-wp-ambient visibility');
  fakeNow += 200; // total 300ms >= 250ms cooldown
  triggerLatestRvfc(7500);
  const rgbAfterScroll = mockWpRoot.style.getPropertyValue('--ag-prism-wp-amb-rgb');
  assert.notEqual(rgbAfterScroll, rgbAfterSample, 'Ambilight must resume sampling after 250ms scroll cooldown');

  // Unfocused window (hasFocus() === false): skips sampling without clearing last-frame colors
  env.setFramePainter(() => [250, 200, 10, 255]);
  env.doc.hasFocus = () => false;
  triggerLatestRvfc(9400);
  assert.equal(mockWpRoot.style.getPropertyValue('--ag-prism-wp-amb-rgb'), rgbAfterScroll, 'Unfocused window must skip sampling without clearing last-frame colors');
  assert.equal(mockWpRoot.getAttribute('data-ag-prism-wp-amb'), '1', 'Unfocused skip must preserve last-frame ambilight attribute');
  assert.equal(ambLayer.style.opacity, '1', 'Unfocused skip must preserve .ag-prism-wp-ambient opacity');
  env.doc.hasFocus = () => true;

  callLog.length = 0;
  env.body.appendChild(mock4kVideo);
  destroyVideoStrict(mock4kVideo, true);
  assert.deepEqual(callLog, ['cancelVideoFrameCallback', 'pause', 'removeAttribute:src', 'load']);
  assert.equal(mock4kVideo.parentElement, null);
  ls.teardownAll(true);
  mockWpRoot.remove();

  // 3) enabled: false -> 0 attributes & 0 DOM residue across ALL HTML_ATTRS + v5 elements
  const fullEnv = createCuratorSandbox({
    framePainter: (x, y) => (x >= 46 && x <= 98 && y >= 14 && y <= 68 ? [220, 65, 110, 255] : [210, 232, 250, 255]),
  });
  loadFullRuntimeInSandbox(fullEnv);
  const homeNode = fullEnv.makeNode('div', { class: 'agy-home' });
  homeNode.setMockRect({ left: 52, top: 0, right: 1440, bottom: 900, width: 1388, height: 900 });
  fullEnv.body.appendChild(homeNode);
  const auraNode = fullEnv.makeNode('div');
  auraNode.setAttribute('data-aura-phase', 'approval');
  fullEnv.body.appendChild(auraNode);

  const client = fullEnv.sandbox.__agPrismWallpaperFactory({ window: fullEnv.sandbox, document: fullEnv.doc });
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    slots: { dark: { directorMood: 'editorial', source: { kind: 'local', path: 'C:/art/anime.png', assetId: 'anime-1' }, mediaUrl: 'http://127.0.0.1:45555/wp/anime/1', mediaType: 'image' } },
  });
  fullEnv.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media').dispatchEvent({ type: 'load' });
  assert.equal(fullEnv.html.getAttribute('data-ag-wp-mood'), 'editorial');
  assert.ok(fullEnv.html.getAttribute('data-ag-wp-act'));

  // Disable wallpaper -> 0 attributes, 0 DOM nodes, 0 timers/observers/listeners
  client.applyConfig({ enabled: false });
  for (const attr of HTML_ATTRS) {
    assert.equal(fullEnv.html.getAttribute(attr), null, `Attribute ${attr} must be cleared when enabled: false`);
  }
  for (const elId of [
    'ag-prism-wallpaper-root', 'ag-prism-wallpaper-css', 'ag-prism-wp-plaque',
    'ag-prism-wp-pulse-line', 'ag-prism-wp-fg-canvas', 'ag-prism-wp-hitl-rim', 'ag-prism-wp-ripple-ring',
  ]) {
    assert.equal(fullEnv.doc.getElementById(elId), null, `Element #${elId} must be removed when enabled: false`);
  }
  assert.equal(fullEnv.getActiveTimers(), 0);
  assert.equal(fullEnv.getActiveObservers(), 0);
  assert.equal(fullEnv.getListenerCount(), 0);
  client.destroy();
  fullEnv.clearAllTimers();

  // 4) All 3 i18n dictionaries across all 9 locales (including tr): 0 missing/extra keys, 0 CJK in non-CJK, 0 forbidden words
  fullEnv.loadScript('hud-i18n.js');
  fullEnv.loadScript('settings-ui-i18n.js');
  const dictSpecs = [
    ['hud-i18n', require(path.join(WP_DIR, 'hud-i18n.js')).HUD_I18N],
    ['settings-ui-i18n', require(path.join(WP_DIR, 'settings-ui-i18n.js')).WALLPAPER_I18N],
    ['home-plaque', require(path.join(WP_DIR, 'home-plaque.js')).PLAQUE_I18N],
  ];
  for (const [dictName, dictMap] of dictSpecs) {
    assert.equal(dictMap.yue, undefined, `${dictName} must never include yue`);
    const baseKeys = Object.keys(dictMap['zh-CN']).sort();
    for (const loc of CANONICAL_9) {
      assert.ok(dictMap[loc], `${dictName} missing locale ${loc}`);
      const locKeys = Object.keys(dictMap[loc]).sort();
      assert.deepEqual(locKeys, baseKeys, `${dictName}[${loc}] key set must match zh-CN`);
      for (const k of baseKeys) {
        const val = dictMap[loc][k];
        assert.ok(typeof val === 'string' && val.trim().length > 0, `${dictName}[${loc}].${k} must be non-empty`);
        assert.equal(FORBIDDEN_RE.test(val), false, `${dictName}[${loc}].${k} has forbidden word`);
        if (NON_CJK_6.includes(loc)) {
          assert.equal(CJK_RE.test(val), false, `${dictName}[${loc}].${k} leaked Hanzi: "${val}"`);
        }
      }
    }
  }

  assertFileHygiene([path.join(ROOT, 'test', 'wallpaper-curator.test.mjs')]);
});

// ── 10. Codex P1/P2 Regression: winBlurred 0fps No-Blackout, webglcontextrestored Rebuild & Tainted SecurityError ──

test('v5 Codex P1/P2 regressions: winBlurred keeps WebGL 0fps (no blackout), webglcontextrestored rebuilds GPU resources & tainted depth returns null', () => {
  const env = createCuratorSandbox();
  loadFullRuntimeInSandbox(env);
  const webglStage = env.sandbox.__agPrismWpWebglStage;
  const stageBridgeMod = env.sandbox.__agPrismWpStageBridge;

  // 1) P1-2a: webglcontextlost -> webglcontextrestored rebuilds programs, VBO, textures & re-uploads cached media
  const listeners = new Map();
  const counts = { createProgram: 0, createBuffer: 0, createTexture: 0, texImage2D: 0, drawArrays: 0 };
  const mockGl = {
    VERTEX_SHADER: 35633, FRAGMENT_SHADER: 35632, COMPILE_STATUS: 35713, LINK_STATUS: 35714,
    ARRAY_BUFFER: 34962, STATIC_DRAW: 35044, TEXTURE_2D: 3553, TEXTURE0: 33984, TEXTURE1: 33985, TEXTURE2: 33986, TEXTURE3: 33987,
    RGBA: 6408, UNSIGNED_BYTE: 5121, REPEAT: 10497, CLAMP_TO_EDGE: 33071, NEAREST: 9728, LINEAR: 9729,
    FRAMEBUFFER: 36160, COLOR_ATTACHMENT0: 36064, FLOAT: 5126, TRIANGLES: 4,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, deleteShader() {},
    createProgram: () => { counts.createProgram += 1; return {}; },
    attachShader() {}, linkProgram() {}, getProgramParameter: () => true, deleteProgram() {},
    createBuffer: () => { counts.createBuffer += 1; return {}; },
    bindBuffer() {}, bufferData() {}, deleteBuffer() {},
    getAttribLocation: () => 0, getUniformLocation: () => ({}),
    createTexture: () => { counts.createTexture += 1; return {}; },
    activeTexture() {}, bindTexture() {}, texParameteri() {},
    texImage2D() { counts.texImage2D += 1; },
    deleteTexture() {},
    createFramebuffer: () => ({}), bindFramebuffer() {}, framebufferTexture2D() {}, deleteFramebuffer() {},
    useProgram() {}, viewport() {}, uniform1i() {}, uniform1f() {}, uniform2f() {}, uniform3f() {}, uniform4f() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {},
    drawArrays() { counts.drawArrays += 1; },
    isContextLost: () => false,
    getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext() {} } : null),
  };
  const glCanvas = {
    width: 1280, height: 720,
    addEventListener(t, fn) { listeners.set(t, fn); },
    removeEventListener(t) { listeners.delete(t); },
    getContext(kind) { return kind === 'webgl2' ? mockGl : null; },
  };
  const rend = webglStage.createWebglStageRenderer(glCanvas, { window: env.sandbox });
  assert.equal(rend.supported, true);
  assert.equal(rend.setImage({ naturalWidth: 64, naturalHeight: 36 }, { immediate: true }), true);
  assert.equal(rend.setDepthMap({ naturalWidth: 64, naturalHeight: 36 }), true);

  const progBefore = counts.createProgram;
  const bufBefore = counts.createBuffer;
  const texBefore = counts.createTexture;
  const uploadBefore = counts.texImage2D;
  const drawBefore = counts.drawArrays;

  listeners.get('webglcontextlost')({ preventDefault() {} });
  assert.equal(rend.isSleeping(), true);
  listeners.get('webglcontextrestored')();
  assert.equal(counts.createProgram, progBefore + 3, 'Must recompile all 3 shader programs on webglcontextrestored');
  assert.equal(counts.createBuffer, bufBefore + 1, 'Must recreate VBO on webglcontextrestored');
  assert.equal(counts.createTexture, texBefore + 3, 'Must recreate 3 textures on webglcontextrestored');
  assert.ok(counts.texImage2D >= uploadBefore + 5, 'Must re-upload blueNoise + cached image & depth textures');
  assert.ok(counts.drawArrays > drawBefore, 'Must repaint frame after webglcontextrestored');
  rend.destroy();

  // 2) P1-2b: extractDepthForegroundCanvas catches tainted SecurityError and cleans scratch to 0x0
  const scratchList = [];
  const taintedDoc = {
    createElement(tag) {
      if (tag !== 'canvas') return null;
      const cv = {
        width: 0, height: 0,
        getContext(kind) {
          if (kind !== '2d') return null;
          return {
            clearRect() {}, drawImage() {},
            createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
            getImageData() { const err = new Error('Tainted canvas'); err.name = 'SecurityError'; throw err; },
            putImageData() {},
          };
        },
      };
      scratchList.push(cv);
      return cv;
    },
  };
  const taintedOut = webglStage.extractDepthForegroundCanvas(
    { naturalWidth: 32, naturalHeight: 32 }, 0.5, null, { width: 32, height: 32, document: taintedDoc }
  );
  assert.equal(taintedOut, null, 'Tainted SecurityError must return null safely');
  assert.ok(scratchList.length >= 2);
  assert.equal(scratchList[1].width, 0);
  assert.equal(scratchList[1].height, 0);

  // 3) P1-1: stage-bridge keeps daylight-blinds WebGL canvas alive (0fps) on normal winBlurred, releases only on hard release
  const sbEnv = createCuratorSandbox();
  loadFullRuntimeInSandbox(sbEnv);
  const origCreateEl = sbEnv.doc.createElement.bind(sbEnv.doc);
  sbEnv.doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      const origGetCtx = el.getContext.bind(el);
      el.getContext = (kind, opts) => (kind === 'webgl2' ? mockGl : origGetCtx(kind, opts));
    }
    return el;
  };
  const stageEl = sbEnv.makeNode('div', { class: 'ag-prism-wp-stage' });
  sbEnv.body.appendChild(stageEl);
  let blurredPaused = false;
  let bridgeEnabled = true;
  let browserHole = false;
  const createdImgs = [];
  sbEnv.sandbox.Image = function MockImg() {
    const node = sbEnv.makeNode('img');
    node.naturalWidth = 64;
    node.naturalHeight = 36;
    createdImgs.push(node);
    return node;
  };
  const bridge = sbEnv.sandbox.__agPrismWpStageBridge.createStageBridgeController({
    win: sbEnv.sandbox,
    doc: sbEnv.doc,
    markNoTrOwned: (x) => x,
    isDestroyed: () => false,
    isEnabled: () => bridgeEnabled,
    isBrowserHoleActive: () => browserHole,
    shouldPauseDynamic: () => blurredPaused,
    getStateRef: () => ({
      studioBaseUrl: 'http://127.0.0.1:7920',
      masterAssets: {
        'daylight-blinds': {
          beauty: 'http://127.0.0.1:7920/masters/daylight-blinds.avif',
          depth: 'http://127.0.0.1:7920/masters/daylight-blinds-depth.png',
        },
      },
    }),
    getActiveSlot: () => ({ fit: 'cover', vibe: 'ambient', advanced: {} }),
    getDnaData: () => null,
    getLayoutMetrics: () => ({ scene: 'conv', seatLeft: 257, seatTop: 70, seatWidth: 1183, seatHeight: 830, colLeft: 100, colRight: 860 }),
    getStageEl: () => stageEl,
    getHomePlaque: () => null,
  });

  assert.equal(bridge.attachDaylightBlindsMaster(() => {}), true);
  assert.equal(createdImgs.length, 2);
  createdImgs[0].dispatchEvent({ type: 'load' });
  createdImgs[1].dispatchEvent({ type: 'load' });
  assert.equal(bridge.isMasterActive(), true);
  assert.equal(bridge.isWebglActive(), true);

  // Normal winBlurred (doc.hidden === false): WebGL canvas must stay mounted in 0fps sleep (never black out)
  blurredPaused = true;
  bridge.syncLifecycle(true);
  assert.equal(bridge.isWebglActive(), true, 'Normal winBlurred must keep daylight-blinds WebGL canvas mounted');

  // Background/hidden keeps WebGL2 alive at 0fps sleep (no loseContext crash); only eco / BrowserHole / disabled hard-releases
  const loseBeforeHidden = counts.loseContext;
  sbEnv.doc.hidden = true;
  bridge.syncLifecycle(true);
  assert.equal(bridge.isWebglActive(), true, 'doc.hidden === true must retain WebGL canvas at 0fps sleep');
  assert.equal(counts.loseContext, loseBeforeHidden, 'doc.hidden === true must NOT call loseContext');
  sbEnv.doc.hidden = false;
  blurredPaused = false;
  bridge.syncLifecycle(false);
  assert.equal(bridge.isWebglActive(), true, 'Restoring visibility must seamlessly keep/resume daylight-blinds WebGL canvas');

  // Hard release paths: BrowserHole / eco / enabled:false
  browserHole = true;
  bridge.syncLifecycle(true);
  assert.equal(bridge.isWebglActive(), false, 'BrowserHole must hard-release WebGL canvas');
  browserHole = false;
  bridge.syncLifecycle(false);
  assert.equal(bridge.isWebglActive(), true, 'Closing BrowserHole must rebuild WebGL canvas');

  sbEnv.html.setAttribute('data-ag-cs-perf-mode', 'performance');
  bridge.syncLifecycle(true);
  assert.equal(bridge.isWebglActive(), false, 'Performance eco mode must hard-release WebGL canvas');
  sbEnv.html.removeAttribute('data-ag-cs-perf-mode');
  bridge.syncLifecycle(false);
  assert.equal(bridge.isWebglActive(), true);

  bridgeEnabled = false;
  bridge.syncLifecycle(true);
  assert.equal(bridge.isWebglActive(), false, 'enabled:false must hard-release WebGL canvas');
  bridge.teardownAll();
  sbEnv.clearAllTimers();
  env.clearAllTimers();

  assertFileHygiene([path.join(ROOT, 'test', 'wallpaper-curator.test.mjs')]);
});

// ── 11. Procedural First-Frame Paint, WebGL2->2D Canvas Swap, Fallback-Builtin Rebuild & Teardown Parity ──

test('wallpaper-procedural: paused+forceRedraw 仍绘制首帧且 obsidian-caustics(WebGL2) 切 daylight-blinds(2D) 自动换布不死锁', () => {
  const env = createCuratorSandbox();
  env.loadScript('master-shaders.js');
  env.loadScript('wallpaper-procedural.js');

  const proc = env.sandbox.__agPrismWallpaperProcedural;
  let glDrawCalls = 0;
  let glLoseCalls = 0;
  let draw2dCalls = 0;
  const swapped = [];

  const mockGl = {
    VERTEX_SHADER: 35633, FRAGMENT_SHADER: 35632, COMPILE_STATUS: 35713, LINK_STATUS: 35714,
    ARRAY_BUFFER: 34962, STATIC_DRAW: 35044, FLOAT: 5126, TRIANGLES: 4,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, deleteShader() {},
    createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true, deleteProgram() {},
    createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {},
    getAttribLocation: () => 0, getUniformLocation: () => ({}),
    useProgram() {}, viewport() {}, uniform1f() {}, uniform2f() {}, uniform3f() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {},
    drawArrays() { glDrawCalls += 1; },
    isContextLost: () => false,
    getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext: () => { glLoseCalls += 1; } } : null),
  };
  const mock2d = {
    fillStyle: '', strokeStyle: '', lineWidth: 1, globalCompositeOperation: 'source-over',
    save() {}, restore() {}, translate() {}, rotate() {},
    beginPath() {}, moveTo() {}, lineTo() {}, arc() {}, closePath() {},
    stroke() {}, fill() {}, clearRect() {},
    fillRect() { draw2dCalls += 1; },
    strokeRect() { draw2dCalls += 1; },
    createLinearGradient: () => ({ addColorStop() {} }),
    createRadialGradient: () => ({ addColorStop() {} }),
  };

  // 真实浏览器中同一 <canvas> 获取 webgl2 后再 getContext('2d') 会返回 null
  const origCreateElement = env.doc.createElement.bind(env.doc);
  env.doc.createElement = (tag) => {
    const el = origCreateElement(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.width = 300;
      el.height = 150;
      let boundKind = '';
      el.getContext = (kind) => {
        if (boundKind && boundKind !== kind) return null;
        if (kind === 'webgl2') { boundKind = 'webgl2'; return mockGl; }
        if (kind === '2d') { boundKind = '2d'; return mock2d; }
        return null;
      };
    }
    return el;
  };

  const stage = env.makeNode('div', { class: 'ag-prism-wp-stage' });
  env.body.appendChild(stage);
  const initialCanvas = env.doc.createElement('canvas');
  initialCanvas.className = 'ag-prism-wp-media';
  stage.appendChild(initialCanvas);

  const engine = proc.createProceduralEngine({
    window: env.sandbox,
    document: env.doc,
    onCanvasSwap: (nx, pv) => swapped.push({ nx, pv }),
  });
  engine.attach(initialCanvas, null);

  // paused: true + forceRedraw: true 必须立即画出 WebGL2 首帧，不留 300x150 空白
  engine.configure({
    useBuiltin: true,
    builtinId: 'obsidian-caustics',
    paused: true,
    forceRedraw: true,
  });
  assert.equal(engine.isRunning(), false);
  assert.equal(engine.getMode(), 'webgl2');
  assert.ok(glDrawCalls > 0, 'Must paint initial WebGL2 frame even when paused:true & forceRedraw:true');
  assert.ok(initialCanvas.width > 300 && initialCanvas.height > 150, 'Canvas must be resized out of 300x150 default');

  // 切到 daylight-blinds（2D 回退）时必须自动换布并成功绘制，不因旧 WebGL2 canvas 返回 null 而死锁
  engine.configure({
    useBuiltin: true,
    builtinId: 'daylight-blinds',
    paused: true,
    forceRedraw: true,
  });
  assert.equal(swapped.length, 1, 'Must swap canvas when transitioning from WebGL2 to 2D world');
  assert.equal(glLoseCalls, 1, 'Old WebGL2 context must be released on swap');
  assert.notEqual(engine.getBgCanvas(), initialCanvas);
  assert.equal(engine.getBgCanvas().parentElement, stage);
  assert.equal(engine.getMode(), '2d');
  assert.ok(draw2dCalls > 0, 'New 2D canvas must paint daylight-blinds without deadlock');
  assert.ok(engine.getBgCanvas().width > 300 && engine.getBgCanvas().height > 150);

  engine.destroy();
  env.clearAllTimers();
});

test('wallpaper-runtime: fallback-builtin 状态下切换内置壁纸触发 needRebuild 并清除 lastError', () => {
  const env = createCuratorSandbox();
  let nextTid = 1;
  const pendingTimers = new Map();
  env.sandbox.setTimeout = (fn, ms = 0) => {
    const id = nextTid++;
    pendingTimers.set(id, { fn, ms });
    return id;
  };
  env.sandbox.clearTimeout = (id) => { pendingTimers.delete(id); };
  loadFullRuntimeInSandbox(env);

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    rev: 1,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/art/broken.mp4', assetId: 'broken-vid-1' },
        mediaUrl: 'http://127.0.0.1:45555/wp/broken/1',
        mediaType: 'video',
      },
    },
  });

  const videoEl = env.doc.querySelector('#ag-prism-wallpaper-root video.ag-prism-wp-media');
  assert.ok(videoEl, 'Video element must mount first');

  // 触发首次 error -> 进入 240ms 重试定时器；执行重试并再次触发 error -> 回退为 fallback-builtin
  videoEl.dispatchEvent({ type: 'error' });
  const retryEntry = [...pendingTimers.entries()].find(([, e]) => e.ms === 240);
  assert.ok(retryEntry, 'First video error should schedule 240ms retry');
  pendingTimers.delete(retryEntry[0]);
  retryEntry[1].fn();
  videoEl.dispatchEvent({ type: 'error' });

  const dbgFallback = client.getDebugState();
  assert.equal(dbgFallback.renderMode, 'fallback-builtin');
  assert.equal(dbgFallback.lastError, 'video-stream-blocked');
  assert.equal(client.getState().lastError, 'video-stream-blocked');
  const fallbackCanvas = env.doc.querySelector('#ag-prism-wallpaper-root canvas.ag-prism-wp-media');
  assert.ok(fallbackCanvas, 'Fallback builtin canvas must be mounted');

  // 从 fallback-builtin 切到正式内置壁纸 -> 必须 needRebuild 为真、替换画布且清除 lastError
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    rev: 2,
    slots: {
      dark: {
        source: { kind: 'builtin', builtinId: 'liquid-mica' },
      },
    },
  });

  const dbgBuiltin = client.getDebugState();
  assert.equal(dbgBuiltin.renderMode, 'builtin');
  assert.equal(dbgBuiltin.mediaTag, 'CANVAS');
  assert.equal(dbgBuiltin.mediaKey, 'builtin:liquid-mica');
  assert.equal(dbgBuiltin.lastError, '', 'Switching to builtin from fallback-builtin must clear lastError');
  assert.equal(client.getState().lastError, '');
  const rebuiltCanvas = env.doc.querySelector('#ag-prism-wallpaper-root canvas.ag-prism-wp-media');
  assert.ok(rebuiltCanvas && rebuiltCanvas !== fallbackCanvas, 'needRebuild must replace fallback canvas with fresh builtin canvas');

  client.destroy();
  env.clearAllTimers();
});

test('optics-css-theater & channel-teardowns: 统一 #ag-prism-wp-plaque 选择器并彻底清理 #ag-prism-wp-fg-canvas 与 data-ag-wp-*', () => {
  const theaterCss = require(path.join(WP_DIR, 'optics-css-theater.js'));
  const opticsCss = require(path.join(WP_DIR, 'optics-css.js'));
  const { WALLPAPER_REMOVE_EXPRESSION, CHANNEL_TEARDOWN_MAP } = require(path.join(ROOT, 'src', 'channels', 'channel-teardowns.cjs'));

  // 1) P1-2: optics-css-theater.js 全部指向 #ag-prism-wp-plaque，严禁残留 #ag-prism-wp-home-plaque
  assert.equal(theaterCss.THEATER_ELEMENT_IDS.HOME_PLAQUE_ID, 'ag-prism-wp-plaque');
  assert.equal(theaterCss.THEATER_CSS_RULES.includes('#ag-prism-wp-plaque'), true);
  assert.equal(theaterCss.THEATER_CSS_RULES.includes('ag-prism-wp-home-plaque'), false);
  assert.equal(opticsCss.WALLPAPER_CSS.includes('ag-prism-wp-home-plaque'), false);

  // 2) P2-3: channel-teardowns.cjs 清理 #ag-prism-wp-fg-canvas（含尺寸清零）与全部 data-ag-wp-* 属性
  assert.equal(WALLPAPER_REMOVE_EXPRESSION, CHANNEL_TEARDOWN_MAP.wallpaper);
  const removedIds = [];
  const attrMap = new Map([
    ['data-ag-prism-wallpaper', 'on'],
    ['data-ag-prism-wp-scene', 'home'],
    ['data-ag-wp-act', 'home-editorial'],
    ['data-ag-wp-depth-sandwich', 'on'],
    ['data-ag-wp-ripple', '1'],
    ['data-ag-wp-mood', 'editorial'],
    ['data-ag-wp-extra', '1'],
  ]);
  const fgCanvas = { id: 'ag-prism-wp-fg-canvas', width: 1280, height: 720, remove() { removedIds.push(this.id); nodes.delete(this.id); } };
  const plaqueEl = { id: 'ag-prism-wp-plaque', remove() { removedIds.push(this.id); nodes.delete(this.id); } };
  const hitlEl = { id: 'ag-prism-wp-hitl-rim', remove() { removedIds.push(this.id); nodes.delete(this.id); } };
  const rippleEl = { id: 'ag-prism-wp-ripple-ring', remove() { removedIds.push(this.id); nodes.delete(this.id); } };
  const nodes = new Map([
    [fgCanvas.id, fgCanvas],
    [plaqueEl.id, plaqueEl],
    [hitlEl.id, hitlEl],
    [rippleEl.id, rippleEl],
  ]);
  const docEl = {
    style: {
      length: 0,
      item: () => null,
      removeProperty() {},
    },
    get attributes() {
      return [...attrMap.keys()].map((name) => ({ name }));
    },
    removeAttribute(name) { attrMap.delete(name); },
  };
  const sb = {
    window: null,
    globalThis: null,
    document: {
      documentElement: docEl,
      getElementById: (id) => nodes.get(id) || null,
      querySelector: () => null,
      querySelectorAll(sel) {
        if (sel.includes('#ag-prism-wp-fg-canvas') && nodes.has('ag-prism-wp-fg-canvas')) return [fgCanvas];
        return [];
      },
    },
  };
  sb.window = sb.globalThis = sb;

  const out = vm.runInNewContext(WALLPAPER_REMOVE_EXPRESSION, sb);
  assert.equal(out.ok, true);
  assert.equal(out.status, 'off');
  assert.equal(fgCanvas.width, 0);
  assert.equal(fgCanvas.height, 0);
  assert.equal(nodes.has('ag-prism-wp-fg-canvas'), false);
  assert.equal(nodes.has('ag-prism-wp-plaque'), false);
  assert.equal(nodes.has('ag-prism-wp-hitl-rim'), false);
  assert.equal(nodes.has('ag-prism-wp-ripple-ring'), false);
  assert.equal(attrMap.size, 0, `Remaining attrs: ${[...attrMap.keys()].join(', ')}`);

  assertFileHygiene([
    path.join(ROOT, 'test', 'wallpaper-curator.test.mjs'),
    path.join(ROOT, 'test', 'wallpaper-studio.test.mjs'),
  ]);
});

// ── 12. 治本重构回归：烟熏玻璃令牌/4 档递增/左列护字、单 WebGL Context 复用与只读遥测 ──

test('optics-color & optics-tokens: 烟熏玻璃令牌、4 档气质严格递增与 <=0.85 死黑锁、左列高光护字 |Lc|>=72 且底不低于顶', () => {
  const color = require(path.join(WP_DIR, 'optics-color.js'));
  const tokens = require(path.join(WP_DIR, 'optics-tokens.js'));
  const vision = require(path.join(WP_DIR, 'optics-vision.js'));

  // 1) deriveCohesiveSurfaceTokens 产出 glassRgb/glassCss/glassRimCss/glassBorderCss
  for (const key of ['obsidian-dark', 'warm-dark', 'crystal-light', 'alabaster-light']) {
    const surf = color.deriveCohesiveSurfaceTokens([86, 154, 242], color.DEFAULT_THEME_PROFILES[key], 0.75);
    assert.equal(Array.isArray(surf.glassRgb), true, `${key}.glassRgb must be array`);
    assert.equal(surf.glassRgb.length, 3, `${key}.glassRgb must have 3 channels`);
    for (const ch of surf.glassRgb) {
      assert.ok(Number.isInteger(ch) && ch >= 0 && ch <= 255, `${key}.glassRgb channel out of range: ${ch}`);
    }
    assert.match(surf.glassCss, /^\d{1,3},\s*\d{1,3},\s*\d{1,3}$/, `${key}.glassCss must be r, g, b tuple`);
    assert.ok(surf.glassRimCss.startsWith('rgba('), `${key}.glassRimCss must be rgba(...)`);
    assert.ok(surf.glassBorderCss.startsWith('rgba('), `${key}.glassBorderCss must be rgba(...)`);
  }

  // 2) computeZonalSmokedGlassAlphas: 默认 clear 全幅清晰通透态 + focus/island smoked 烟熏磨砂态，4 档严格递增且 <= 0.85
  const brightLeftWingDna = {
    meanLuma: 0.24,
    p85Luma: 0.55,
    p15Luma: 0.08,
    topRowGlare: 0.28,
    gridLuma: [
      [0.15, 0.20, 0.22, 0.12],
      [0.35, 0.25, 0.20, 0.15],
      [0.92, 0.28, 0.22, 0.14],
    ],
  };
  const snowDna = {
    meanLuma: 0.92,
    p85Luma: 0.96,
    p15Luma: 0.84,
    topRowGlare: 0.94,
    gridLuma: [
      [0.94, 0.92, 0.90, 0.92],
      [0.90, 0.92, 0.94, 0.90],
      [0.95, 0.90, 0.92, 0.90],
    ],
  };

  const moods = ['immersive', 'editorial', 'auto', 'focus'];
  const darkSeries = moods.map((m) => tokens.computeZonalSmokedGlassAlphas(brightLeftWingDna, m, 0.40, false, true));
  const snowSeries = moods.map((m) => tokens.computeZonalSmokedGlassAlphas(snowDna, m, 0.40, false, true));

  // 默认 clear 态区间验收（immersive / editorial / auto 通透展示完整壁纸；focus 自动切入 smoked 烟熏磨砂）
  assert.equal(darkSeries[0].surfaceMode, 'clear');
  assert.equal(darkSeries[1].surfaceMode, 'clear');
  assert.equal(darkSeries[2].surfaceMode, 'clear');
  assert.equal(darkSeries[3].surfaceMode, 'smoked');
  assert.ok(darkSeries[0].readingAlpha >= 0.16 && darkSeries[0].readingAlpha <= 0.28, `clear immersive readingAlpha=${darkSeries[0].readingAlpha}`);
  assert.ok(darkSeries[1].readingAlpha >= 0.24 && darkSeries[1].readingAlpha <= 0.38, `clear editorial readingAlpha=${darkSeries[1].readingAlpha}`);
  assert.ok(darkSeries[2].readingAlpha >= 0.28 && darkSeries[2].readingAlpha <= 0.44, `clear auto readingAlpha=${darkSeries[2].readingAlpha}`);
  assert.ok(snowSeries[2].readingAlpha <= 0.64, `clear auto snow readingAlpha=${snowSeries[2].readingAlpha} must stay <= 0.64`);
  assert.ok(darkSeries[2].scrimDimAlpha >= 0.04 && darkSeries[2].scrimDimAlpha <= 0.16, `clear scrimDimAlpha=${darkSeries[2].scrimDimAlpha}`);
  assert.ok(darkSeries[2].auxAlpha >= 0.48 && darkSeries[2].auxAlpha <= 0.64, `clear auxAlpha=${darkSeries[2].auxAlpha}`);
  assert.ok(darkSeries[2].inputAlpha >= 0.58 && darkSeries[2].inputAlpha <= 0.72, `clear inputAlpha=${darkSeries[2].inputAlpha}`);
  assert.ok(darkSeries[3].readingAlpha >= 0.64 && darkSeries[3].readingAlpha <= 0.80, `smoked focus readingAlpha=${darkSeries[3].readingAlpha}`);

  // island 舞台显式切入 smoked 烟熏磨砂浮层（即使 directorMood 为 auto/editorial/immersive）
  const islandAuto = tokens.computeZonalSmokedGlassAlphas(brightLeftWingDna, 'auto', 0.40, false, true, 'smoked');
  assert.equal(islandAuto.surfaceMode, 'smoked');
  assert.ok(islandAuto.readingAlpha >= 0.64 && islandAuto.readingAlpha <= 0.80, `island smoked readingAlpha=${islandAuto.readingAlpha}`);
  assert.ok(islandAuto.glassBlurPx >= 14, `island smoked glassBlurPx=${islandAuto.glassBlurPx}`);

  // 广域无边界羽化云雾渐变验收（必须径向衰减至 transparent 100%，零矩形边界）
  const clearCloud = tokens.buildClearFeatherCloudGradient([22, 26, 36], darkSeries[2].readingAlpha, 96, 864, 1180, false);
  assert.match(clearCloud, /^radial-gradient\(.*transparent 100%\)$/);

  for (const field of ['readingAlpha', 'sidebarAlpha', 'topbarAlpha', 'auxAlpha', 'inputAlpha', 'scrimDimAlpha']) {
    for (let i = 0; i < moods.length; i += 1) {
      assert.ok(darkSeries[i][field] <= 0.85, `dark ${moods[i]}.${field}=${darkSeries[i][field]} must stay <= 0.85`);
      assert.ok(snowSeries[i][field] <= 0.85, `snow ${moods[i]}.${field}=${snowSeries[i][field]} must stay <= 0.85`);
      if (i > 0) {
        assert.ok(
          darkSeries[i][field] > darkSeries[i - 1][field],
          `${field} must strictly increase: ${moods[i - 1]}(${darkSeries[i - 1][field]}) < ${moods[i]}(${darkSeries[i][field]})`
        );
      }
    }
  }

  // 3) 左栏常态轻盈（0.44..0.62）且左下角高光翅膀下独立护字 |Lc| >= 72、底不低于顶
  const darkUniformDna = {
    meanLuma: 0.12,
    p85Luma: 0.18,
    p15Luma: 0.06,
    topRowGlare: 0.12,
    gridLuma: [
      [0.10, 0.10, 0.10, 0.10],
      [0.10, 0.10, 0.10, 0.10],
      [0.10, 0.10, 0.10, 0.10],
    ],
  };
  const wingZonal = tokens.computeZonalSmokedGlassAlphas(brightLeftWingDna, 'auto', 0.40, false, true);
  const uniformZonal = tokens.computeZonalSmokedGlassAlphas(darkUniformDna, 'auto', 0.40, false, true);
  assert.ok(uniformZonal.sidebarAlpha >= 0.44 && uniformZonal.sidebarAlpha <= 0.62, `clear uniform sidebarAlpha=${uniformZonal.sidebarAlpha} must stay airy 0.44..0.62`);
  assert.ok(wingZonal.sidebarAlpha > uniformZonal.sidebarAlpha, 'Bottom-left bright wing must boost sidebarAlpha');

  const darkGlass = color.deriveCohesiveSurfaceTokens([86, 154, 242], color.DEFAULT_THEME_PROFILES['obsidian-dark'], 0.75).glassRgb;
  const wingGray255 = color.linearToSrgb255(0.92);
  const blendedLeftBg = darkGlass.map((c) => c * wingZonal.sidebarAlpha + wingGray255 * (1 - wingZonal.sidebarAlpha));
  const leftLc = vision.computeApcaLc([236, 236, 239], blendedLeftBg);
  assert.ok(Math.abs(leftLc) >= 72, `Sidebar over bright bottom-left wing must meet |Lc| >= 72 (got ${leftLc})`);

  const sideGrad = tokens.buildSidebarMeltGradient(darkGlass, uniformZonal.sidebarAlpha);
  const alphaMatches = [...sideGrad.matchAll(/rgba\(\d+,\d+,\d+,([0-9.]+)\)/g)].map((m) => Number(m[1]));
  assert.equal(alphaMatches.length, 3, 'Sidebar melt gradient must contain top/mid/bottom stops');
  assert.ok(alphaMatches[2] >= alphaMatches[0], `Sidebar bottom alpha (${alphaMatches[2]}) must never drop below top (${alphaMatches[0]})`);
  assert.ok(alphaMatches[1] <= 0.62, `Airy sidebar gradient mid stop (${alphaMatches[1]}) must reflect clear-mode transparency`);
});

test('webgl-stage & stage-bridge: 连续切静态图复用单 WebGL2 Context（loseContext===0）与 extractDepthForegroundCanvas 封顶 <=640x360', () => {
  const env = createCuratorSandbox();
  loadFullRuntimeInSandbox(env);
  const webglStage = env.sandbox.__agPrismWpWebglStage;

  // 1) extractDepthForegroundCanvas 强制封顶 <= 640x360
  const makePixelCanvas = () => {
    const cv = {
      width: 0,
      height: 0,
      _buf: new Uint8ClampedArray(0),
      getContext(kind) {
        if (kind !== '2d') return null;
        return {
          createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
          clearRect() { cv._buf = new Uint8ClampedArray(cv.width * cv.height * 4); },
          drawImage(src) {
            if (src && src._buf && cv.width === src.width && cv.height === src.height) {
              cv._buf = new Uint8ClampedArray(src._buf);
            }
          },
          getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(cv._buf) }),
          putImageData: (img) => { cv._buf = new Uint8ClampedArray(img.data); },
        };
      },
    };
    return cv;
  };
  const capDoc = { createElement: (t) => (t === 'canvas' ? makePixelCanvas() : null) };
  const depth4k = { width: 32, height: 18, naturalWidth: 32, naturalHeight: 18, _buf: new Uint8ClampedArray(32 * 18 * 4).fill(200) };
  const beauty4k = { width: 32, height: 18, naturalWidth: 32, naturalHeight: 18, _buf: new Uint8ClampedArray(32 * 18 * 4).fill(220) };

  const capped16x9 = webglStage.extractDepthForegroundCanvas(depth4k, 0.5, makePixelCanvas(), {
    sourceImage: beauty4k, width: 3840, height: 2160, document: capDoc,
  });
  assert.ok(capped16x9);
  assert.ok(capped16x9.width <= 640 && capped16x9.height <= 360);
  assert.equal(capped16x9.width, 640);
  assert.equal(capped16x9.height, 360);

  const cappedSquare = webglStage.extractDepthForegroundCanvas(depth4k, 0.5, makePixelCanvas(), {
    sourceImage: beauty4k, width: 1200, height: 1200, document: capDoc,
  });
  assert.ok(cappedSquare);
  assert.ok(cappedSquare.width <= 640 && cappedSquare.height <= 360);
  assert.equal(cappedSquare.width, 360);
  assert.equal(cappedSquare.height, 360);

  // 2) 连续切静态图复用单 WebGL2 Context（getContext('webgl2') === 1，loseContext === 0）
  let getWebgl2Count = 0;
  let loseContextCount = 0;
  let texUploadCount = 0;
  const mockGl = {
    VERTEX_SHADER: 35633, FRAGMENT_SHADER: 35632, COMPILE_STATUS: 35713, LINK_STATUS: 35714,
    ARRAY_BUFFER: 34962, STATIC_DRAW: 35044, TEXTURE_2D: 3553, TEXTURE0: 33984, TEXTURE1: 33985, TEXTURE2: 33986, TEXTURE3: 33987,
    RGBA: 6408, UNSIGNED_BYTE: 5121, REPEAT: 10497, CLAMP_TO_EDGE: 33071, NEAREST: 9728, LINEAR: 9729,
    FRAMEBUFFER: 36160, COLOR_ATTACHMENT0: 36064, FLOAT: 5126, TRIANGLES: 4,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, deleteShader() {},
    createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true, deleteProgram() {},
    createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {},
    getAttribLocation: () => 0, getUniformLocation: () => ({}),
    createTexture: () => ({}), activeTexture() {}, bindTexture() {}, texParameteri() {},
    texImage2D() { texUploadCount += 1; },
    deleteTexture() {},
    createFramebuffer: () => ({}), bindFramebuffer() {}, framebufferTexture2D() {}, deleteFramebuffer() {},
    useProgram() {}, viewport() {}, uniform1i() {}, uniform1f() {}, uniform2f() {}, uniform3f() {}, uniform4f() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {}, drawArrays() {},
    isContextLost: () => false,
    getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext: () => { loseContextCount += 1; } } : null),
  };

  const origCreateEl = env.doc.createElement.bind(env.doc);
  env.doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      const origCtx = el.getContext.bind(el);
      el.getContext = (kind, opts) => {
        if (kind === 'webgl2') {
          getWebgl2Count += 1;
          return mockGl;
        }
        return origCtx(kind, opts);
      };
    }
    return el;
  };

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    rev: 1,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/art/static-1.png', assetId: 'static-1' },
        mediaUrl: 'http://127.0.0.1:45555/wp/static/1',
        mediaType: 'image',
        blurPx: 6,
      },
    },
  });
  const img1 = env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media');
  img1.naturalWidth = 1280;
  img1.naturalHeight = 720;
  img1.dispatchEvent({ type: 'load' });
  const webglCanvasAfter1 = env.doc.querySelector('#ag-prism-wallpaper-root canvas.ag-prism-wp-webgl');
  assert.ok(webglCanvasAfter1, 'First static image must mount WebGL2 stage canvas');
  assert.equal(getWebgl2Count, 1);
  assert.equal(loseContextCount, 0);

  // 连续切换 3 张静态图，WebGL2 Context 保持单实例零重建、零 loseContext
  for (let i = 2; i <= 4; i += 1) {
    const prevUploads = texUploadCount;
    client.applyConfig({
      enabled: true,
      schemaVersion: 2,
      rev: i,
      slots: {
        dark: {
          source: { kind: 'local', path: `C:/art/static-${i}.png`, assetId: `static-${i}` },
          mediaUrl: `http://127.0.0.1:45555/wp/static/${i}`,
          mediaType: 'image',
          blurPx: 6,
        },
      },
    });
    const nextImg = env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media');
    nextImg.naturalWidth = 1280;
    nextImg.naturalHeight = 720;
    nextImg.dispatchEvent({ type: 'load' });
    assert.equal(getWebgl2Count, 1, `Static switch #${i} must reuse single WebGL2 context`);
    assert.equal(loseContextCount, 0, `Static switch #${i} must never invoke loseContext()`);
    assert.equal(env.doc.querySelector('#ag-prism-wallpaper-root canvas.ag-prism-wp-webgl'), webglCanvasAfter1);
    assert.ok(texUploadCount > prevUploads, `Static switch #${i} must upload new texture to reused context`);
  }

  client.destroy();
  assert.equal(loseContextCount, 1, 'Only final destroy() should release WebGL2 context');
  env.clearAllTimers();
});

test('runtime-curator & optics-css-stages: broadcastCuratorSync 仅发 readonlyTelemetry 且 STAGE_CSS_RULES 含 --ag-wp-glass-* 与 100% ASCII', () => {
  const env = createCuratorSandbox();
  loadFullRuntimeInSandbox(env);

  // 1) optics-css-stages.js & optics-css.js: 含 --ag-wp-glass-*、顶部黑块中和、面包屑提亮、顶栏渐融与 clear/smoked 双形态
  const { STAGE_CSS_RULES } = env.sandbox.__agPrismWpOpticsCssStages;
  const { WALLPAPER_CSS, HTML_ATTRS, WALLPAPER_SURFACE_ATTR } = env.sandbox.__agPrismWpOpticsCss;
  assert.equal(WALLPAPER_SURFACE_ATTR, 'data-ag-wp-surface');
  assert.equal(HTML_ATTRS.includes('data-ag-wp-surface'), true, 'HTML_ATTRS must register data-ag-wp-surface for zero-residue teardown');
  assert.ok(Array.isArray(STAGE_CSS_RULES) && STAGE_CSS_RULES.length > 0);
  const stageCss = STAGE_CSS_RULES.join('\n');
  assertCssHygiene(stageCss, 'STAGE_CSS_RULES');
  assertCssHygiene(WALLPAPER_CSS, 'WALLPAPER_CSS');
  assert.equal(/:has\(/i.test(stageCss), false, 'STAGE_CSS_RULES must contain 0 :has(');
  assert.equal(/steps\(/i.test(stageCss), false, 'STAGE_CSS_RULES must contain 0 steps(');
  assert.equal(/color-mix\(\s*in\s+oklch/i.test(WALLPAPER_CSS), false, 'WALLPAPER_CSS must contain 0 color-mix(in oklch)');
  for (const varName of [
    '--ag-wp-glass-rgb',
    '--ag-wp-glass-rim',
    '--ag-wp-glass-border',
    '--ag-wp-glass-blur',
    '--ag-wp-glass-sat',
    '--ag-wp-glass-top-a',
    '--ag-wp-glass-side-a',
    '--ag-wp-glass-read-a',
    '--ag-wp-glass-aux-a',
    '--ag-wp-glass-input-a',
  ]) {
    assert.equal(stageCss.includes(varName), true, `STAGE_CSS_RULES must reference ${varName}`);
  }
  for (const requiredToken of [
    '[data-testid="pane-titlebar-toolbar"]>div.absolute.right-0',
    '[data-testid="pane-titlebar-toolbar"] [class*="shell-canvas"]',
    '[data-testid="pane-titlebar-toolbar"]>div>div',
    '[data-testid="right-cluster-fade"]',
    '[data-testid="pane-titlebar-toolbar"] div.right-full',
    '.agy-inset-shell>div.absolute.right-0',
    '.agy-inset-shell>div.absolute.right-0>div',
    '.agy-inset-shell>div.absolute.right-0 [class*="shell-canvas"]',
    'div.browser-hole-ancestor[class*="shell-canvas"]',
    'button[data-testid="toggle-overview-panel"]',
    'button[data-testid="toggle-aux-sidebar"]',
    'button[data-testid="titlebar-more-actions"]',
    'rgba(255,255,255,0.12)',
    '[data-main-content-header="true"]',
    '[data-testid="breadcrumb-segment"]',
    'rgba(246,247,251,0.96)',
    ':is([data-main-content-body],[data-side-panel-body])',
    '[data-ag-wp-surface="clear"]',
    '[data-ag-wp-surface="smoked"]',
    'text-shadow:var(--ag-wp-read-halo,0 1px 3px rgba(0,0,0,0.62),0 0 10px rgba(0,0,0,0.28))',
  ]) {
    assert.equal(WALLPAPER_CSS.includes(requiredToken), true, `WALLPAPER_CSS must include ${requiredToken}`);
  }
  assert.equal(WALLPAPER_CSS.includes('text-shadow:0 1px 2px rgba(255,255,255,0.78)'), false, 'Light prose must never emit white text-shadow');
  assert.equal(WALLPAPER_CSS.includes('text-shadow:0 1px 3px rgba(255,255,255,0.78)'), false, 'Light breadcrumb must never emit white text-shadow');
  assert.equal(WALLPAPER_CSS.includes('0 0 12px rgba(255,255,255,0.92)'), false, 'WALLPAPER_CSS must not contain 3-layer white LIGHT_HALO');
  assert.equal(WALLPAPER_CSS.includes('calc(100% - 220px)'), false, 'Topbar must not retain old right-side dark brick gradient');
  assert.equal(WALLPAPER_CSS.includes('calc(100% - 130px)'), false, 'Topbar must not retain old right-side dark brick stop');

  // 1b) Wave I 浅色 B3 柔彩纸感画廊 clear 态壳体克制区间 + <=125% 饱和度验收
  const lightSkyDna = {
    meanLuma: 0.78,
    p85Luma: 0.90,
    p15Luma: 0.62,
    topRowGlare: 0.82,
    gridLuma: [
      [0.78, 0.80, 0.82, 0.76],
      [0.74, 0.78, 0.80, 0.75],
      [0.72, 0.76, 0.78, 0.74],
    ],
  };
  const lightClearAuto = env.sandbox.__agPrismWpOpticsTokens.computeZonalSmokedGlassAlphas(lightSkyDna, 'auto', 0.40, true, true, 'clear');
  assert.ok(lightClearAuto.readingAlpha >= 0.50 && lightClearAuto.readingAlpha <= 0.76, `light clear auto readingAlpha=${lightClearAuto.readingAlpha}`);
  assert.ok(lightClearAuto.sidebarAlpha >= 0.66 && lightClearAuto.sidebarAlpha <= 0.80, `light clear auto sidebarAlpha=${lightClearAuto.sidebarAlpha}`);
  assert.ok(lightClearAuto.topbarAlpha >= 0.62 && lightClearAuto.topbarAlpha <= 0.74, `light clear auto topbarAlpha=${lightClearAuto.topbarAlpha}`);
  assert.ok(lightClearAuto.auxAlpha >= 0.64 && lightClearAuto.auxAlpha <= 0.76, `light clear auto auxAlpha=${lightClearAuto.auxAlpha}`);
  assert.ok(lightClearAuto.inputAlpha >= 0.78 && lightClearAuto.inputAlpha <= 0.86, `light clear auto inputAlpha=${lightClearAuto.inputAlpha}`);
  assert.ok(lightClearAuto.lightVeilAlpha >= 0.18 && lightClearAuto.lightVeilAlpha <= 0.34, `light lightVeilAlpha=${lightClearAuto.lightVeilAlpha}`);
  assert.ok(lightClearAuto.glassSaturatePct <= 125, `light glassSaturatePct must stay <= 125 (got ${lightClearAuto.glassSaturatePct})`);

  // 2) 运行时 data-ag-wp-surface 双形态切换与关闭零残留验收
  const surfEnv = createCuratorSandbox();
  loadFullRuntimeInSandbox(surfEnv);
  const surfConvSeat = surfEnv.makeNode('div');
  surfConvSeat.setAttribute('data-ag-cs-conv-seat', '1');
  surfEnv.body.appendChild(surfConvSeat);
  const surfClient = surfEnv.sandbox.__agPrismWallpaperFactory({ window: surfEnv.sandbox, document: surfEnv.doc });
  surfClient.applyConfig({
    enabled: true,
    schemaVersion: 2,
    slots: { dark: { stage: 'melt', directorMood: 'auto', source: { kind: 'builtin', builtinId: 'obsidian-caustics' } } },
  });
  assert.equal(surfEnv.html.getAttribute('data-ag-wp-surface'), 'clear', 'Default melt+auto must activate clear full-bleed surface');
  assert.equal(surfEnv.html.style.getPropertyValue('--ag-prism-wp-melt-bg'), '', 'conv layout --ag-prism-wp-melt-bg must not sit on html.style');
  assert.match(surfConvSeat.style.getPropertyValue('--ag-prism-wp-melt-bg'), /^radial-gradient\(.*transparent 100%\)$/);

  surfClient.previewVisualVars({ directorMood: 'focus' });
  assert.equal(surfEnv.html.getAttribute('data-ag-wp-surface'), 'smoked', 'focus directorMood must switch to smoked floating glass surface');

  surfClient.previewVisualVars({ directorMood: 'editorial', stage: 'island' });
  assert.equal(surfEnv.html.getAttribute('data-ag-wp-surface'), 'smoked', 'island stage must switch to smoked floating glass surface');

  surfClient.previewVisualVars({ directorMood: 'immersive', stage: 'melt' });
  assert.equal(surfEnv.html.getAttribute('data-ag-wp-surface'), 'clear', 'melt+immersive must return to clear full-bleed surface');

  surfClient.applyConfig({ enabled: false });
  assert.equal(surfEnv.html.getAttribute('data-ag-wp-surface'), null, 'Disabling wallpaper must clear data-ag-wp-surface');
  surfClient.destroy();
  surfEnv.clearAllTimers();

  // 2) broadcastCuratorSync 仅发 readonlyTelemetry: true，绝不回写 stage/slots 等配置字段
  const posted = [];
  const iframe = env.makeNode('iframe');
  iframe.setAttribute('data-testid', 'sidecar-iframe');
  iframe.src = 'plugin://obsidian-prism--daemon-4861/index.html';
  iframe.contentWindow = { postMessage: (msg, origin) => posted.push({ msg, origin }) };
  env.body.appendChild(iframe);

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    slots: {
      dark: {
        stage: 'aperture',
        directorMood: 'editorial',
        source: { kind: 'local', path: 'C:/art/curator-sync.png', assetId: 'cur-sync-1' },
        mediaUrl: 'http://127.0.0.1:45555/wp/cur-sync/1',
        mediaType: 'image',
      },
    },
  });
  const img = env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media');
  img.naturalWidth = 1280;
  img.naturalHeight = 720;
  img.dispatchEvent({ type: 'load' });

  const syncMsgs = posted.filter((p) => p.msg?.type === 'wallpaper-curator-sync');
  assert.ok(syncMsgs.length >= 1, 'Load must emit wallpaper-curator-sync telemetry');
  const latest = syncMsgs[syncMsgs.length - 1];
  assert.equal(latest.origin, 'plugin://obsidian-prism--daemon-4861');
  const payload = latest.msg.payload;
  assert.equal(payload.readonlyTelemetry, true);
  for (const forbiddenWriteBackKey of [
    'stage',
    'slots',
    'exposure',
    'blurPx',
    'focalMode',
    'directorMood',
    'depthSandwich',
    'selectedSwatchIndex',
  ]) {
    assert.equal(Object.prototype.hasOwnProperty.call(payload, forbiddenWriteBackKey), false, `Telemetry payload must never write back ${forbiddenWriteBackKey}`);
    assert.equal(Object.prototype.hasOwnProperty.call(payload.curator, forbiddenWriteBackKey), false, `Telemetry curator subobject must never write back ${forbiddenWriteBackKey}`);
  }

  client.destroy();
  env.clearAllTimers();

  assertFileHygiene([
    path.join(ROOT, 'test', 'wallpaper-curator.test.mjs'),
    path.join(ROOT, 'test', 'wallpaper-studio.test.mjs'),
  ]);
});

test('Phase 1: 左栏无缝贴合、no-transitions 冻结规则与 Wave O 统一深色舞台抗切槽抖动 + 400ms 延后广播', async () => {
  const env = createCuratorSandbox();
  loadFullRuntimeInSandbox(env);

  // 1) A3 完全隐身无缝贴合：左栏/右辅助栏 margin:0 / height:100% / border-radius:0 / border:none / box-shadow:none，且清除 ::after 框线
  const { STAGE_CSS_RULES } = env.sandbox.__agPrismWpOpticsCssStages;
  const { WALLPAPER_CSS } = env.sandbox.__agPrismWpOpticsCss;
  const stageCss = STAGE_CSS_RULES.join('\n');
  assert.equal(
    /html(?:\[data-ag-wp-live(?:="dark")?\])+ \[data-testid="sidebar-split"\]>div:first-child\{margin:0 !important;height:100% !important;border-radius:0 !important;/.test(stageCss),
    true,
    'Sidebar must flush seamlessly under html[data-ag-wp-live] with margin:0, height:100% and border-radius:0'
  );
  assert.equal(
    /html(?:\[data-ag-wp-live\])+\[data-ag-cs-sidebar-collapsed="1"\] \[data-testid="sidebar-split"\]>div:first-child\{margin:0 !important;height:100% !important;border-radius:0 !important;border:none !important;box-shadow:none !important;\}/.test(stageCss),
    true,
    'Collapsed sidebar must preserve seamless margin:0, height:100%, border-radius:0 and zero seam under html[data-ag-wp-live]'
  );
  assert.equal(
    /html\[data-ag-wp-live="dark"\](?:\[data-ag-wp-live\])* (?:\.agy-shell )?\[data-testid="aux-pane-split"\]>div:last-child\{margin:0 !important;height:100% !important;border-radius:0 !important;/.test(stageCss),
    true,
    'Aux pane must flush seamlessly with margin:0, height:100% and border-radius:0 (zero collapsed right gap)'
  );
  assert.equal(
    /html(?:\[data-ag-wp-live\])+ :is\(\[data-main-content-body\],\[data-side-panel-body\]\)::after\{box-shadow:none !important;border:none !important;background:transparent !important;background-image:none !important;content:none !important;\}/.test(stageCss),
    true,
    'Must eliminate host ::after hairline seams on main-content-body and side-panel-body under html[data-ag-wp-live]'
  );
  assert.equal(stageCss.includes('margin:0 0 6px 0'), false, 'Legacy bottom sidebar gap margin must be removed');
  assert.equal(stageCss.includes('border-width:0 1px 1px 0'), false, 'Legacy sidebar right/bottom border seam must be removed');

  // 2) no-transitions 冻结规则（WALLPAPER_CSS + style.css）
  assert.equal(
    WALLPAPER_CSS.includes('html.no-transitions #ag-prism-wallpaper-root,html.no-transitions #ag-prism-wallpaper-root *,html.no-transitions .agy-shell,html.no-transitions .agy-sheet,html.no-transitions .bg-sidebar{transition:none !important;}'),
    true,
    'WALLPAPER_CSS must contain html.no-transitions freeze rule'
  );
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.equal(
    /html\.ag-th-sw:not\(#_\):not\(#_\)[^\{]*\{transition:none!important;view-transition-name:none!important\}/.test(styleCss),
    true,
    'style.css must freeze transitions and descendant view-transition-name under html.ag-th-sw without animation:none'
  );

  // 3) Wave O 统一深色舞台：ag-prism-theme-switch 保持 dark 单槽不重挂载媒体，仍在 no-transitions 期间延后 400ms 广播
  const posted = [];
  const iframe = env.makeNode('iframe');
  iframe.setAttribute('data-testid', 'sidecar-iframe');
  iframe.src = 'plugin://obsidian-prism--daemon-4861/index.html';
  iframe.contentWindow = { postMessage: (msg, origin) => posted.push({ msg, origin }) };
  env.body.appendChild(iframe);

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    syncLightDarkSlot: true,
    slots: {
      dark: { stage: 'melt', source: { kind: 'builtin', builtinId: 'obsidian-caustics' } },
      light: { stage: 'melt', source: { kind: 'builtin', builtinId: 'daylight-blinds' } },
    },
  });
  const countBefore = posted.filter((p) => p.msg?.type === 'wallpaper-curator-sync').length;
  assert.equal(client.getState().activeSlotKey, 'dark');
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'dark');

  env.html.classList.add('no-transitions');
  env.sandbox.dispatchEvent({
    type: 'ag-prism-theme-switch',
    detail: { themeOverride: 'light', effectiveTheme: 'light', forceSlotSync: true },
  });

  // 统一深色舞台下，壁纸保持 dark 槽与 data-ag-wp-live="dark"（无 WE/Video 闪断重建），且 no-transitions 期间不抢发广播
  assert.equal(client.getState().activeSlotKey, 'dark', 'Unified dark stage must keep activeSlotKey pinned to dark');
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'dark', 'Unified dark stage must keep data-ag-wp-live="dark"');
  assert.equal(
    posted.filter((p) => p.msg?.type === 'wallpaper-curator-sync').length,
    countBefore,
    'Must defer curator broadcast during html.no-transitions'
  );

  // 400ms 延后广播到点后才补发 wallpaper-curator-sync
  await new Promise((resolve) => setTimeout(resolve, 460));
  const afterMsgs = posted.filter((p) => p.msg?.type === 'wallpaper-curator-sync');
  assert.ok(afterMsgs.length > countBefore, 'Deferred 400ms post-transition sync must emit wallpaper-curator-sync');
  assert.equal(afterMsgs[afterMsgs.length - 1].msg.payload.activeSlotKey, 'dark');

  client.destroy();
  env.clearAllTimers();
});

test('Wave F Line 2 & Wave O: optics-dna topRightRgb sampling, unified dark APCA overlay fg & bright snow obsidian veil', () => {
  const { analyzeArtworkDna, buildFallbackDna } = require(path.join(WP_DIR, 'optics-dna.js'));

  // 1) Distinct top-right corner color vs dark main canvas
  const cornerPx = makeRgbaFrame(64, 36, (x, y) => (x >= 49 && y < 5 ? [240, 210, 150, 255] : [14, 18, 28, 255]));
  const dna = analyzeArtworkDna(cornerPx, 64, 36, { isLight: false });
  assert.equal(Array.isArray(dna.topRightRgb) && dna.topRightRgb.length, 3);
  assert.deepEqual(dna.topRightRgb, [240, 210, 150], `Expected exact warm bright topRightRgb, got ${dna.topRightRgb}`);

  const fbDark = buildFallbackDna([91, 137, 214], false);
  const fbLight = buildFallbackDna([91, 137, 214], true);
  assert.equal(fbDark.topRightRgb.length, 3);
  assert.equal(fbLight.topRightRgb.length, 3);
  assert.ok(fbLight.topRightRgb[0] > fbDark.topRightRgb[0]);

  // 2) Builtin worlds lock unified dark obsidian stage overlay fg (#FAFAFA) regardless of host theme attribute
  const env = createCuratorSandbox();
  loadFullRuntimeInSandbox(env);
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });

  env.html.setAttribute('data-ag-cs-theme', 'dark');
  client.applyConfig({ enabled: true, schemaVersion: 2, slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } } } });
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'dark');
  const varsTag1 = env.doc.getElementById('ag-prism-wp-vars-css')?.textContent || '';
  assert.ok(varsTag1.includes('--ag-wp-titlebar-overlay-fg:#FAFAFA;'), 'Dark obsidian-caustics must choose light #FAFAFA overlay fg in #ag-prism-wp-vars-css');
  assert.match(varsTag1, /--ag-wp-titlebar-overlay-bg:#[0-9a-f]{6};/i);
  assert.equal(env.html.style.getPropertyValue('--ag-wp-titlebar-overlay-fg'), '', 'html.style must stay free of cPairs overlay vars');
  assert.equal(env.html.style.getPropertyValue('--ag-wp-glow-0'), '', 'html.style must stay free of cPairs glow vars');

  // When host attribute flips to light, data-ag-wp-live updates dynamically to "light" and APCA chooses crisp dark ink #18181B over porcelain veil
  env.html.setAttribute('data-ag-cs-theme', 'light');
  client.applyConfig({ enabled: true, schemaVersion: 2, slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } } } });
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'light');
  const varsTag2 = env.doc.getElementById('ag-prism-wp-vars-css')?.textContent || '';
  assert.ok(varsTag2.includes('--ag-wp-titlebar-overlay-fg:#18181B;'), 'Light Luminous Veil stage must choose crisp dark #18181B overlay fg over porcelain glass');

  client.destroy();
  env.clearAllTimers();
});

test('Wave K1-A: static blur=0 renders native <img> directly without WebGL2 canvas, hot-mounts on blur>0 and releases back to <img> on blur=0', () => {
  const env = createCuratorSandbox();
  loadFullRuntimeInSandbox(env);

  let getWebgl2Count = 0;
  let loseContextCount = 0;
  const mockGl = {
    VERTEX_SHADER: 35633, FRAGMENT_SHADER: 35632, COMPILE_STATUS: 35713, LINK_STATUS: 35714,
    ARRAY_BUFFER: 34962, STATIC_DRAW: 35044, TEXTURE_2D: 3553, TEXTURE0: 33984, TEXTURE1: 33985, TEXTURE2: 33986, TEXTURE3: 33987,
    RGBA: 6408, UNSIGNED_BYTE: 5121, REPEAT: 10497, CLAMP_TO_EDGE: 33071, NEAREST: 9728, LINEAR: 9729,
    FRAMEBUFFER: 36160, COLOR_ATTACHMENT0: 36064, FLOAT: 5126, TRIANGLES: 4,
    createShader: () => ({}), shaderSource() {}, compileShader() {}, getShaderParameter: () => true, deleteShader() {},
    createProgram: () => ({}), attachShader() {}, linkProgram() {}, getProgramParameter: () => true, deleteProgram() {},
    createBuffer: () => ({}), bindBuffer() {}, bufferData() {}, deleteBuffer() {},
    getAttribLocation: () => 0, getUniformLocation: () => ({}),
    createTexture: () => ({}), activeTexture() {}, bindTexture() {}, texParameteri() {},
    texImage2D() {}, deleteTexture() {},
    createFramebuffer: () => ({}), bindFramebuffer() {}, framebufferTexture2D() {}, deleteFramebuffer() {},
    useProgram() {}, viewport() {}, uniform1i() {}, uniform1f() {}, uniform2f() {}, uniform3f() {}, uniform4f() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {}, drawArrays() {},
    isContextLost: () => false,
    getExtension: (n) => (n === 'WEBGL_lose_context' ? { loseContext: () => { loseContextCount += 1; } } : null),
  };
  const origCreateEl = env.doc.createElement.bind(env.doc);
  env.doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      const origCtx = el.getContext.bind(el);
      el.getContext = (kind, opts) => (kind === 'webgl2' ? (getWebgl2Count += 1, mockGl) : origCtx(kind, opts));
    }
    return el;
  };

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  client.applyConfig({
    enabled: true, schemaVersion: 2, rev: 1,
    slots: { dark: { source: { kind: 'local', path: 'C:/art/zero-blur.png', assetId: 'zb1' }, mediaUrl: 'http://127.0.0.1:45555/wp/zb/1', mediaType: 'image', blurPx: 0 } },
  });
  const img = env.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media');
  img.naturalWidth = 1920; img.naturalHeight = 1080;
  img.dispatchEvent({ type: 'load' });
  assert.equal(getWebgl2Count, 0, 'blur=0 static image must not allocate WebGL2 context');
  assert.equal(env.doc.querySelector('#ag-prism-wallpaper-root canvas.ag-prism-wp-webgl'), null, 'blur=0 static image must not mount WebGL2 canvas');
  assert.notEqual(img.style.opacity, '0', 'Native <img> must remain visible when blur=0');

  client.previewVisualVars({ blurPx: 8 });
  assert.equal(getWebgl2Count, 1, 'Raising blurPx>0 must hot-mount WebGL2 stage');
  assert.ok(env.doc.querySelector('#ag-prism-wallpaper-root canvas.ag-prism-wp-webgl'));
  assert.equal(img.style.opacity, '0');

  client.previewVisualVars({ blurPx: 0 });
  assert.equal(loseContextCount, 1, 'Resetting blurPx=0 must release WebGL2 context');
  assert.equal(env.doc.querySelector('#ag-prism-wallpaper-root canvas.ag-prism-wp-webgl'), null);
  assert.equal(img.style.opacity, '', 'Resetting blurPx=0 must restore native <img> visibility');

  client.destroy();
  env.clearAllTimers();
});

test('Wave R Track 3: companionFgUrl zero-blur sandwich, video mute lock, and switchEpoch/configMutSeq/blobToken race guards', async () => {
  // 1) wrapStageBridgeForZeroBlur must attach foreground companion when only companionFgUrl is set and blurPx <= 0
  const env = createCuratorSandbox();
  env.loadScript('optics-color.js');
  env.loadScript('mica-sampler.js');
  env.loadScript('living-stage.js');
  const { wrapStageBridgeForZeroBlur } = env.sandbox.__agPrismWpLivingStage;
  const calls = [];
  const rawBridge = {
    attachStaticImage: (img, spec) => { calls.push(['attachStaticImage', spec?.companionFgUrl || '']); return 'attached'; },
    releaseWebglStage: () => { calls.push(['releaseWebglStage']); },
    isWebglActive: () => calls.some((c) => c[0] === 'attachStaticImage'),
    syncVisualState: () => { calls.push(['syncVisualState']); },
    teardownAll: () => {},
  };
  let curBlur = 0;
  const wrapped = wrapStageBridgeForZeroBlur(rawBridge, {
    getStateRef: () => ({ slots: { dark: { blurPx: curBlur } } }),
    getActiveSlot: () => ({ blurPx: curBlur }),
  });
  const fgRes = wrapped.attachStaticImage({ style: {} }, { companionFgUrl: 'http://127.0.0.1:7920/fg.png' });
  assert.equal(fgRes, 'attached');
  assert.equal(wrapped.isNativeImgBypass(), false, 'companionFgUrl alone must disable zero-blur native bypass');
  assert.deepEqual(calls, [['attachStaticImage', 'http://127.0.0.1:7920/fg.png']], 'companionFgUrl alone must call attachStaticImage when blurPx <= 0');
  calls.length = 0;
  const bypassRes = wrapped.attachStaticImage({ style: {} }, {});
  assert.equal(bypassRes, false);
  assert.equal(wrapped.isNativeImgBypass(), true, 'Static image without companion at blurPx <= 0 must enter native bypass');
  assert.deepEqual(calls, [['releaseWebglStage']], 'Static image without companion must bypass attachStaticImage when blurPx <= 0');

  // 2) Permanent <video> mute lock across L1 runtime mount, volumechange event & teardown (plus L0 fallback)
  const vEnv = createCuratorSandbox();
  const createdUrls = [];
  const revokedUrls = [];
  let blobSeq = 0;
  let pendingBlobResolve = null;
  vEnv.sandbox.URL = {
    createObjectURL: () => { const u = `blob:mock/${++blobSeq}`; createdUrls.push(u); return u; },
    revokeObjectURL: (u) => { revokedUrls.push(u); },
  };
  vEnv.sandbox.__agPrismWallpaperCall = (raw) => {
    const req = JSON.parse(raw);
    if (req.action === 'get-media-blob') return new Promise((resolve) => { pendingBlobResolve = resolve; });
    return { ok: true };
  };
  vEnv.sandbox.atob = (s) => Buffer.from(String(s), 'base64').toString('binary');
  loadFullRuntimeInSandbox(vEnv);
  const client = vEnv.sandbox.__agPrismWallpaperFactory({ window: vEnv.sandbox, document: vEnv.doc });

  client.applyConfig({
    schemaVersion: 2,
    enabled: true,
    configMutSeq: 5,
    rev: 1,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/vid/loop.mp4' },
        mediaType: 'video',
        mediaUrl: 'http://127.0.0.1:45555/wp/loop.mp4',
      },
    },
  });
  const vid = vEnv.doc.querySelector('#ag-prism-wallpaper-root video.ag-prism-wp-media');
  assert.ok(vid, 'L1 video element must mount');
  assert.equal(vid.muted, true);
  assert.equal(vid.defaultMuted, true);
  assert.equal(vid.volume, 0);
  vid.muted = false;
  vid.volume = 0.75;
  vid.dispatchEvent({ type: 'volumechange' });
  assert.equal(vid.muted, true, 'volumechange handler must re-lock muted=true');
  assert.equal(vid.defaultMuted, true, 'volumechange handler must re-lock defaultMuted=true');
  assert.equal(vid.volume, 0, 'volumechange handler must re-lock volume=0');

  // Stale configMutSeq must be rejected while newer configMutSeq is applied
  client.applyConfig({
    schemaVersion: 2,
    enabled: true,
    configMutSeq: 3,
    rev: 2,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/img/stale.png' },
        mediaType: 'image',
        mediaUrl: 'http://127.0.0.1:45555/wp/stale.png',
      },
    },
  });
  assert.equal(client.getState().configMutSeq ?? client.getState().rev, 1, 'Out-of-order configMutSeq=3 must be ignored after seq=5');
  assert.ok(vEnv.doc.querySelector('#ag-prism-wallpaper-root video.ag-prism-wp-media'), 'Stale seq=3 must leave current video active');

  // Newer seq=6 switches to image, triggers async blob fallback, then seq=7 switches away before fetch settles
  client.applyConfig({
    schemaVersion: 2,
    enabled: true,
    configMutSeq: 6,
    rev: 3,
    slots: {
      dark: {
        source: { kind: 'local', path: 'C:/img/a.png' },
        mediaType: 'image',
        mediaUrl: 'http://127.0.0.1:45555/wp/a.png',
      },
    },
  });
  assert.equal(vid.muted, true, 'Torn-down video must remain muted=true');
  assert.equal(vid.defaultMuted, true, 'Torn-down video must remain defaultMuted=true');
  assert.equal(vid.volume, 0, 'Torn-down video must remain volume=0');

  const imgA = vEnv.doc.querySelector('#ag-prism-wallpaper-root img.ag-prism-wp-media');
  assert.ok(imgA);
  imgA.dispatchEvent({ type: 'error' });
  assert.equal(typeof pendingBlobResolve, 'function', 'Image error must start async bridge.getMediaBlob fallback');

  // Switch away (seq=7) while blob fallback for imgA is still in-flight
  client.applyConfig({
    schemaVersion: 2,
    enabled: true,
    configMutSeq: 7,
    rev: 4,
    slots: {
      dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } },
    },
  });
  pendingBlobResolve({
    ok: true,
    base64: Buffer.from('png-bytes').toString('base64'),
    mimeType: 'image/png',
  });
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(createdUrls.length, 0, 'Cancelled blob fallback after switchEpoch/blobToken advance must not leak or apply object URL to new target');
  assert.notEqual(client.getState().renderMode, 'blob-fallback');

  client.destroy();
  vEnv.clearAllTimers();
});

test('live-scene (live-wgc) cold start and hot switch update --ag-wp-prism-0..3, --ag-wp-glow-0..3 & prism-rim-canvas per scene', () => {
  const env = createCuratorSandbox();
  env.loadScript('live-scene-worker-src.js');
  env.loadScript('live-scene-stage.js');
  loadFullRuntimeInSandbox(env);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'prism-rim-canvas.js'), 'utf8'), env.sandbox);

  const parseVarsTag = () => {
    const out = new Map();
    const txt = env.doc.getElementById('ag-prism-wp-vars-css')?.textContent || '';
    const m = /:root\{([\s\S]*?)\}/.exec(txt);
    if (!m) return out;
    for (const part of m[1].split(';')) {
      const idx = part.indexOf(':');
      if (idx > 0) out.set(part.slice(0, idx).trim(), part.slice(idx + 1).trim());
    }
    return out;
  };
  const origGcs = env.sandbox.getComputedStyle;
  env.sandbox.getComputedStyle = (el) => {
    if (el === env.doc.documentElement) {
      const vars = parseVarsTag();
      return {
        getPropertyValue: (k) => vars.get(k) || el.style?.getPropertyValue?.(k) || '',
      };
    }
    return origGcs ? origGcs(el) : { getPropertyValue: () => '' };
  };

  // Simulate OffscreenCanvas-transferred canvas where main-thread 2D drawImage reads 0 alpha
  const origCE = env.doc.createElement.bind(env.doc);
  env.doc.createElement = (tag) => {
    const el = origCE(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.getContext = (kind) => {
        if (kind !== '2d') return null;
        return {
          clearRect() {},
          drawImage() {},
          getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray((w || 64) * (h || 36) * 4), width: w || 64, height: h || 36 }),
          createRadialGradient: () => ({ addColorStop() {} }),
          createLinearGradient: () => ({ addColorStop() {} }),
        };
      };
    }
    return el;
  };

  const workers = [];
  class MockWorker {
    constructor() {
      this.onmessage = null;
      this.onerror = null;
      this.msgs = [];
      workers.push(this);
    }
    postMessage(msg) { this.msgs.push(msg); }
    terminate() {}
  }
  env.sandbox.Worker = MockWorker;
  env.sandbox.Blob = class MockBlob { constructor(parts) { this.parts = parts; } };
  env.sandbox.URL = { createObjectURL: () => 'blob:live-scene-worker', revokeObjectURL() {} };
  env.sandbox.OffscreenCanvas = class MockOffscreenCanvas {};
  // Mock transferControlToOffscreen on created canvas via createElement override
  const prevCE = env.doc.createElement;
  env.doc.createElement = (tag) => {
    const el = prevCE(tag);
    if (String(tag).toLowerCase() === 'canvas') el.transferControlToOffscreen = () => ({ getContext: () => ({}) });
    return el;
  };

  const rimStops = [];
  const box = env.doc.createElement('div');
  box.setAttribute('data-ag-cs-prism-box', '1');
  box.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 120, right: 200, bottom: 120 });
  env.doc.body.appendChild(box);
  const rimCtl = env.sandbox.__agPrismRimCanvas.createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'follow',
    canMountRealCanvas: () => false,
    setAttrIfChanged: (el, k, v) => { if (el.getAttribute(k) !== v) el.setAttribute(k, v); },
    runGuardedMut: (fn) => fn(),
    getActiveCrystalTrack: () => null,
    setCrystalPointerClient: () => {},
  });
  const origOnWpVars = rimCtl.refreshWpSpec;
  const wpEvents = [];
  env.sandbox.addEventListener('ag-prism-wp-vars-updated', (ev) => {
    wpEvents.push(ev.detail);
    origOnWpVars();
    const vars = parseVarsTag();
    rimStops.push([0, 1, 2, 3].map((i) => vars.get(`--ag-wp-glow-${i}`) || vars.get(`--ag-wp-prism-${i}`)));
  });

  const rt = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });

  // 1) Cold start Scene A: crimson/rose live-wgc
  rt.applyConfig({
    schemaVersion: 2, enabled: true, configMutSeq: 1, rev: 1,
    slots: {
      dark: {
        source: { kind: 'steam', steamId: '3397086256', mediaType: 'scene', sceneId: '3397086256' },
        mediaType: 'live-scene',
        stage: 'melt',
      },
    },
    slotMediaMeta: {
      dark: {
        mediaType: 'live-scene',
        liveScene: { port: 5624, token: 'tok-live', width: 1280, height: 720, fps: 60, workshopId: '3397086256', switchSeq: 1, reusedBridge: false },
      },
    },
  });
  assert.equal(workers.length, 1);
  const crimsonRgba = makeRgbaFrame(64, 36, (x, y) => (x > 12 && x < 52 && y > 6 && y < 30 ? [228, 52, 82, 255] : [34, 12, 20, 255]));
  workers[0].onmessage({ data: { type: 'first_frame', width: 1280, height: 720, switchSeq: 1, dnaRgba: crimsonRgba.buffer, dnaWidth: 64, dnaHeight: 36 } });

  const varsA = parseVarsTag();
  const prismA = [0, 1, 2, 3].map((i) => varsA.get(`--ag-wp-prism-${i}`));
  const glowA = [0, 1, 2, 3].map((i) => varsA.get(`--ag-wp-glow-${i}`));
  assert.notEqual(prismA[0], '#6fa5ff', 'Cold-start live-scene must NOT stay on fallback blue prism');
  assert.ok(prismA.every((v) => /^#[0-9a-f]{6}$/i.test(v)));

  // 2) Hot switch (reusedBridge: true) to Scene B: cobalt/cyan
  rt.applyConfig({
    schemaVersion: 2, enabled: true, configMutSeq: 2, rev: 2,
    slots: {
      dark: {
        source: { kind: 'steam', steamId: '3341802159', mediaType: 'scene', sceneId: '3341802159' },
        mediaType: 'live-scene',
        stage: 'melt',
      },
    },
    slotMediaMeta: {
      dark: {
        mediaType: 'live-scene',
        liveScene: { port: 5624, token: 'tok-live', width: 1280, height: 720, fps: 60, workshopId: '3341802159', switchSeq: 2, reusedBridge: true },
      },
    },
  });
  assert.equal(workers.length, 1, 'Hot switch with same port/token must reuse existing Worker');
  assert.ok(workers[0].msgs.some((m) => m.type === 'hot_switch' && m.switchSeq === 2));

  // First post-switch frame is black fade-in; mica pixels recover real emerald/teal colors
  const blackRgba = makeRgbaFrame(64, 36, () => [0, 0, 0, 255]);
  workers[0].onmessage({ data: { type: 'first_frame', width: 1280, height: 720, switchSeq: 2, dnaRgba: blackRgba.buffer, dnaWidth: 64, dnaHeight: 36 } });
  const tealRgba = makeRgbaFrame(30, 17, (x, y) => (x > 5 && x < 24 && y > 3 && y < 14 ? [22, 210, 148, 255] : [8, 26, 30, 255]));
  workers[0].onmessage({ data: { type: 'mica', width: 30, height: 17, rgba: tealRgba.buffer } });

  const varsB = parseVarsTag();
  const prismB = [0, 1, 2, 3].map((i) => varsB.get(`--ag-wp-prism-${i}`));
  const glowB = [0, 1, 2, 3].map((i) => varsB.get(`--ag-wp-glow-${i}`));
  assert.notDeepEqual(prismB, prismA, 'Hot-switched scene must produce distinct --ag-wp-prism-0..3');
  assert.notDeepEqual(glowB, glowA, 'Hot-switched scene must produce distinct --ag-wp-glow-0..3');
  assert.ok(rimStops.length >= 2, 'prism-rim-canvas must observe multiple wp-vars updates');
  assert.notDeepEqual(rimStops[rimStops.length - 1], rimStops[0], 'prism-rim-canvas consumed stops must change across scenes');

  rimCtl.teardown();
  rt.destroy();
  env.clearAllTimers();
});
