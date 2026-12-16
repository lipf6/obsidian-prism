import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const skin = require('../vendor/pulse-dashboard/capsule-skin.js');
const vialCore = require('../vial-core.js');
const bridgeMod = require('../pulse-vial-bridge.js');

function createMockRootDoc(initialAttrs = {}, initialInline = {}, computedVars = {}) {
  const attrs = new Map(Object.entries(initialAttrs).map(([k, v]) => [k, String(v)]));
  const inline = new Map(Object.entries(initialInline));
  const winListeners = new Map();
  let gcsCalls = 0;

  const docEl = {
    tagName: 'HTML',
    hasAttribute: (k) => attrs.has(k),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    setAttribute: (k, v) => attrs.set(k, String(v)),
    removeAttribute: (k) => attrs.delete(k),
    style: {
      getPropertyValue: (k) => inline.get(k) || '',
      setProperty: (k, v) => inline.set(k, String(v)),
      removeProperty: (k) => inline.delete(k),
    },
  };

  const win = {
    devicePixelRatio: 1,
    __agPrismCapsuleSkin: skin,
    getComputedStyle(el) {
      if (el === docEl) gcsCalls++;
      return {
        getPropertyValue: (k) => computedVars[k] || inline.get(k) || '',
      };
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchEvent(ev) {
      for (const fn of [...(winListeners.get(ev.type) || [])]) fn(ev);
    },
    listenerCount(type) {
      return type ? (winListeners.get(type)?.size || 0) : [...winListeners.values()].reduce((a, s) => a + s.size, 0);
    },
  };

  const doc = {
    hidden: false,
    documentElement: docEl,
    body: { getAttribute: () => '' },
    defaultView: win,
    createElement: (tag) => {
      if (String(tag).toLowerCase() === 'canvas') return createMockCanvas();
      return { tagName: String(tag).toUpperCase(), setAttribute() {}, remove() {}, textContent: '' };
    },
  };

  return {
    doc,
    win,
    docEl,
    setInline: (k, v) => inline.set(k, v),
    delInline: (k) => inline.delete(k),
    getGcsCalls: () => gcsCalls,
    resetGcsCalls: () => { gcsCalls = 0; },
  };
}

function createMockCanvas({ webgl2 = false } = {}) {
  const listeners = new Map();
  const fillStyles = [];
  const strokeStyles = [];
  const gradStops = [];
  const uniforms = new Map();
  const shaderSources = [];
  let clipCalls = 0;
  let lineStrokes = 0;
  let drawArraysCalls = 0;

  const ctx2d = {
    font: '',
    textBaseline: '',
    lineWidth: 1,
    _fill: '',
    _stroke: '',
    get fillStyle() { return this._fill; },
    set fillStyle(v) { this._fill = v; if (typeof v === 'string') fillStyles.push(v); },
    get strokeStyle() { return this._stroke; },
    set strokeStyle(v) { this._stroke = v; if (typeof v === 'string') strokeStyles.push(v); },
    save() {},
    restore() {},
    setTransform() {},
    clearRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() { this._hadLine = true; },
    arcTo() {},
    closePath() {},
    clip() { clipCalls++; },
    fill() {},
    stroke() { if (this._hadLine) { lineStrokes++; this._hadLine = false; } },
    translate() {},
    rotate() {},
    ellipse() {},
    fillRect() {},
    fillText() {},
    createLinearGradient() {
      return { addColorStop(o, c) { gradStops.push([o, c]); } };
    },
  };

  const gl = webgl2 ? {
    VERTEX_SHADER: 0x8b31, FRAGMENT_SHADER: 0x8b30, COMPILE_STATUS: 0x8b81, LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892, STATIC_DRAW: 0x88e4, FLOAT: 0x1406, COLOR_BUFFER_BIT: 0x4000,
    TRIANGLE_STRIP: 0x0005, TEXTURE_2D: 0x0de1, TEXTURE0: 0x84c0, TEXTURE1: 0x84c1,
    RGBA: 0x1908, UNSIGNED_BYTE: 0x1401, NEAREST: 0x2600, LINEAR: 0x2601, CLAMP_TO_EDGE: 0x812f,
    TEXTURE_MIN_FILTER: 0x2801, TEXTURE_MAG_FILTER: 0x2800, TEXTURE_WRAP_S: 0x2802, TEXTURE_WRAP_T: 0x2803,
    UNPACK_PREMULTIPLY_ALPHA_WEBGL: 0x9241,
    createShader: (type) => ({ type }),
    shaderSource: (_s, src) => shaderSources.push(src),
    compileShader() {},
    getShaderParameter: () => true,
    getShaderInfoLog: () => '',
    deleteShader() {},
    createProgram: () => ({ id: 'prog' }),
    attachShader() {},
    linkProgram() {},
    getProgramParameter: () => true,
    getProgramInfoLog: () => '',
    deleteProgram() {},
    createBuffer: () => ({ id: 'buf' }),
    bindBuffer() {},
    bufferData() {},
    deleteBuffer() {},
    createTexture: () => ({ id: 'tex' }),
    activeTexture() {},
    bindTexture() {},
    texParameteri() {},
    pixelStorei() {},
    texImage2D() {},
    texSubImage2D() {},
    deleteTexture() {},
    getAttribLocation: () => 0,
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    getUniformLocation: (_p, name) => name,
    viewport() {},
    clearColor() {},
    clear() {},
    useProgram() {},
    uniform1i: (n, v) => uniforms.set(n, v),
    uniform1f: (n, v) => uniforms.set(n, v),
    uniform2f: (n, a, b) => uniforms.set(n, [a, b]),
    uniform3f: (n, a, b, c) => uniforms.set(n, [a, b, c]),
    uniform3fv: (n, v) => uniforms.set(n, Array.from(v)),
    uniform2fv: (n, v) => uniforms.set(n, Array.from(v)),
    uniform4fv: (n, v) => uniforms.set(n, Array.from(v)),
    drawArrays: () => { drawArraysCalls++; },
    getExtension: () => ({ loseContext() {} }),
  } : null;

  return {
    width: 96,
    height: 220,
    fillStyles,
    strokeStyles,
    gradStops,
    uniforms,
    shaderSources,
    getClipCalls: () => clipCalls,
    getLineStrokes: () => lineStrokes,
    getDrawArraysCalls: () => drawArraysCalls,
    resetTrace() { fillStyles.length = 0; strokeStyles.length = 0; gradStops.length = 0; clipCalls = 0; lineStrokes = 0; },
    getContext: (kind) => (kind === 'webgl2' ? gl : kind === '2d' ? ctx2d : null),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 96, height: 220 }),
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
  };
}

test('capsule-skin wallpaper color cache: OFF restores original cobalt/critical, ON parses glow-* with prism-* fallback, and 0 per-frame getComputedStyle', () => {
  // 1. Wallpaper OFF -> 100% original palette
  const offEnv = createMockRootDoc({}, {});
  assert.equal(skin.isWpActive(offEnv.doc), false);
  assert.equal(skin.readWpVialState(offEnv.doc, offEnv.win).on, false);
  assert.deepEqual(skin.palette(true, 'obsidian', 'cobalt', false, offEnv.doc, offEnv.win), ['#1b49b2', '#3186ff', '#5cc6fc']);
  assert.deepEqual(skin.palette(true, 'obsidian', 'cobalt', true, offEnv.doc, offEnv.win), ['#c75714', '#f59e0b', '#ffdb47']);

  // 2. Wallpaper ON with full prism-0/1 + glow-0/1/2 inline vars (dual-track: bloodline prism-0/1 + breakout glow-0)
  const glowEnv = createMockRootDoc(
    { 'data-ag-wp-live': 'dark', 'data-ag-wp-tint': '1' },
    {
      '--ag-wp-prism-0-rgb': '255, 110, 146',
      '--ag-wp-prism-1-rgb': '240, 117, 200',
      '--ag-wp-glow-0-rgb': '40, 210, 190',
      '--ag-wp-glow-1-rgb': '120, 180, 255',
      '--ag-wp-glow-2-rgb': '230, 140, 255',
    }
  );
  assert.equal(skin.isWpActive(glowEnv.doc), true);
  const stGlow = skin.readWpVialState(glowEnv.doc, glowEnv.win);
  assert.equal(stGlow.on, true);
  assert.deepEqual(stGlow.base, [255, 110, 146]);
  assert.deepEqual(stGlow.glow, [[40, 210, 190], [120, 180, 255], [230, 140, 255]]);
  assert.deepEqual(stGlow.hex, ['#ff6e92', '#f075c8', '#28d2be']);
  assert.equal(glowEnv.getGcsCalls(), 0, 'Inline vars must require 0 getComputedStyle calls');

  // 60 simulated RAF reads hit cache with 0 getComputedStyle
  for (let i = 0; i < 60; i++) assert.equal(skin.readWpVialState(glowEnv.doc, glowEnv.win), stGlow);
  assert.equal(glowEnv.getGcsCalls(), 0, 'Cached reads must stay strictly 0 getComputedStyle');

  // Critical in wallpaper mode keeps dual-track wallpaper palette (NEVER hardcoded amber/red)
  const [csCrit, hvCrit, wpFlag] = skin.hostPal(true, 'obsidian', 'cobalt', true, 0.91, glowEnv.doc, glowEnv.win);
  assert.equal(wpFlag, true);
  assert.deepEqual(csCrit, ['#ff6e92', '#f075c8', '#28d2be']);
  assert.equal(hvCrit[4], '#ff6e92', '--pv-tint must anchor to wallpaper bloodline prism-0 even at critical fill');

  // 3. data-ag-wp-tint="0" instantaneously restores original cobalt & critical
  glowEnv.docEl.setAttribute('data-ag-wp-tint', '0');
  assert.equal(skin.isWpActive(glowEnv.doc), false);
  assert.equal(skin.readWpVialState(glowEnv.doc, glowEnv.win).on, false);
  const [csOff, hvOff, wpOffFlag] = skin.hostPal(true, 'obsidian', 'cobalt', true, 0.91, glowEnv.doc, glowEnv.win);
  assert.equal(wpOffFlag, false);
  assert.deepEqual(csOff, ['#c75714', '#f59e0b', '#ffdb47']);
  assert.equal(hvOff[4], '#f59e0b');

  // 4. Pre-Track-Q1 fallback: missing --ag-wp-glow-*-rgb falls back cleanly to --ag-wp-prism-0/1/2-rgb (and vibrant-rgb for base)
  const preQ1Env = createMockRootDoc(
    { 'data-ag-wp-live': '' },
    {
      '--ag-wp-vibrant-rgb': '30, 50, 88',
      '--ag-wp-prism-0-rgb': '48, 224, 160',
      '--ag-wp-prism-1-rgb': '96, 176, 240',
      '--ag-wp-prism-2-rgb': '200, 128, 248',
    }
  );
  const stFallback = skin.readWpVialState(preQ1Env.doc, preQ1Env.win);
  assert.equal(stFallback.on, true);
  assert.deepEqual(stFallback.hex, ['#30e0a0', '#60b0f0', '#c880f8']);
  assert.equal(preQ1Env.getGcsCalls(), 0);

  // 5. Computed-only stylesheet vars: getComputedStyle called ONCE, then 0 times for 60 reads until invalidated
  const csEnv = createMockRootDoc(
    { 'data-ag-wp-live': 'dark', 'data-ag-wp-tint': '1' },
    {},
    { '--ag-wp-prism-0-rgb': '16, 80, 120', '--ag-wp-prism-1-rgb': '64, 192, 220', '--ag-wp-prism-2-rgb': '180, 240, 255' }
  );
  const stCs = skin.readWpVialState(csEnv.doc, csEnv.win);
  assert.equal(stCs.on, true);
  assert.equal(csEnv.getGcsCalls(), 1);
  for (let i = 0; i < 60; i++) skin.readWpVialState(csEnv.doc, csEnv.win);
  assert.equal(csEnv.getGcsCalls(), 1, 'Computed-style fallback must still incur 0 per-frame getComputedStyle');
});

test('vial-core physics critBoost accelerates rising bubbles & activity, and settles back cleanly when cleared', () => {
  const calm = vialCore.createWaterVialPhysics({ fill: 0.90, streaming: false, critBoost: false });
  const hot = vialCore.createWaterVialPhysics({ fill: 0.90, streaming: false, critBoost: true });
  let maxHotBubbles = 0;
  let maxHotSpeed = 0;
  for (let i = 0; i < 180; i++) {
    calm.step(0.016);
    hot.step(0.016);
    if (hot.bubbles.length > maxHotBubbles) maxHotBubbles = hot.bubbles.length;
    for (const b of hot.bubbles) maxHotSpeed = Math.max(maxHotSpeed, Math.abs(b.vy));
  }
  assert.equal(calm.bubbles.length, 0, 'Calm non-streaming vial spawns 0 bubbles');
  assert.ok(maxHotBubbles >= 3, `Wallpaper critical boost must actively spawn rising bubbles, got max=${maxHotBubbles}`);
  assert.ok(maxHotSpeed >= 24, `Critical boosted bubbles must rise significantly faster, got maxVy=${maxHotSpeed.toFixed(1)}`);
  assert.equal(hot.isSettled(), false, 'Critical boost keeps optical alert motion active');

  hot.setCriticalBoost(false);
  for (let i = 0; i < 360; i++) hot.step(0.03);
  assert.equal(hot.isSettled(), true, 'Clearing critical boost must settle cleanly back to 0fps sleep');
});

test('vial-core WebGL2 shader integrity, wallpaper uniforms, critical optical caution mode, event live refresh & 0 per-frame getComputedStyle', () => {
  const env = createMockRootDoc(
    { 'data-ag-wp-live': 'dark', 'data-ag-wp-tint': '1' },
    {
      '--ag-wp-prism-0-rgb': '25, 51, 102',
      '--ag-wp-glow-0-rgb': '51, 204, 153',
      '--ag-wp-glow-1-rgb': '102, 178, 255',
      '--ag-wp-glow-2-rgb': '255, 153, 204',
    }
  );
  const canvas = createMockCanvas({ webgl2: true });
  let st = { isDark: true, camp: 'gemini', critical: false, fill: 0.45, maxTokens: 512000, hoveredSlice: -1, streaming: false };
  const vial = vialCore.mountPhysicalWaterVial(canvas, {
    fill: 0.45,
    streaming: false,
    doc: env.doc,
    win: env.win,
    getState: () => st,
  });

  // Shader syntax & uniform contract
  assert.equal(vial.getDebugState().rendererMode, 'webgl2');
  assert.equal(canvas.shaderSources.length, 2);
  const frag = canvas.shaderSources[1];
  assert.match(frag, /^#version 300 es/);
  for (const sym of ['u_wpOn', 'u_wpBase', 'u_wpG0', 'u_wpG1', 'u_wpG2', 'wpPrismRamp', 'wpCrit', 'cB']) {
    assert.ok(frag.includes(sym), `FRAG_SRC must declare/use ${sym}`);
  }
  assert.equal((frag.match(/\{/g) || []).length, (frag.match(/\}/g) || []).length, 'FRAG_SRC braces must be balanced');
  assert.equal((frag.match(/\(/g) || []).length, (frag.match(/\)/g) || []).length, 'FRAG_SRC parentheses must be balanced');

  // Safe wallpaper frame uniforms
  assert.equal(canvas.uniforms.get('u_wpOn'), 1);
  assert.equal(canvas.uniforms.get('u_critical'), 0);
  assert.ok(Math.abs(canvas.uniforms.get('u_wpBase')[2] - 102 / 255) < 0.01);
  assert.ok(Math.abs(canvas.uniforms.get('u_wpG0')[1] - 204 / 255) < 0.01);
  assert.ok(Math.abs(canvas.uniforms.get('u_tint')[2] - 102 / 255) < 0.01, 'u_tint anchors to wallpaper bloodline base');

  // High-load critical (>= 0.85) in wallpaper mode: keeps dual-track colors + activates critBoost (NEVER switches to fixed amber/red)
  st = { ...st, fill: 0.90, critical: true };
  for (let i = 0; i < 60; i++) vial.step(0.016);
  assert.equal(canvas.uniforms.get('u_wpOn'), 1);
  assert.equal(canvas.uniforms.get('u_critical'), 1);
  assert.ok(Math.abs(canvas.uniforms.get('u_tint')[0] - 25 / 255) < 0.01, 'Critical wallpaper tint must stay bloodline base and NOT flip to fixed orange/amber');
  assert.equal(vial.getDebugState().wallpaperActive, true);
  assert.equal(vial.getDebugState().wallpaperCritical, true);
  assert.equal(vial.getDebugState().critBoost, true);
  assert.equal(env.getGcsCalls(), 0, '60 RAF frames must make 0 getComputedStyle calls');

  // Dynamic wallpaper update via ag-prism-wp-vars-updated
  st = { ...st, fill: 0.45, critical: false };
  for (let i = 0; i < 120; i++) vial.step(0.03);
  assert.equal(vial.isSettled(), true, 'Safe calm wallpaper vial settles to 0fps');

  env.setInline('--ag-wp-glow-0-rgb', '255, 85, 170');
  env.setInline('--ag-wp-glow-1-rgb', '170, 255, 85');
  env.setInline('--ag-wp-glow-2-rgb', '85, 255, 255');
  env.win.dispatchEvent({ type: 'ag-prism-wp-vars-updated' });
  assert.equal(vial.isSettled(), false, 'ag-prism-wp-vars-updated must wake 0fps sleep immediately');
  vial.step(0.016);
  assert.ok(Math.abs(canvas.uniforms.get('u_wpG0')[0] - 1.0) < 0.01, 'Updated glow0 uniform must upload immediately');
  assert.equal(env.getGcsCalls(), 0);

  // Turning wallpaper OFF restores u_wpOn = 0 and original critical amber tint
  env.docEl.removeAttribute('data-ag-wp-live');
  st = { ...st, fill: 0.90, critical: true };
  assert.equal(vial.isSettled(), false);
  vial.step(0.016);
  assert.equal(canvas.uniforms.get('u_wpOn'), 0);
  assert.ok(Math.abs(canvas.uniforms.get('u_tint')[0] - 0.96) < 0.01, 'Wallpaper OFF critical restores original amber tint');

  vial.dispose();
  assert.equal(env.win.listenerCount('ag-prism-wp-vars-updated'), 0, 'dispose() must clean up ag-prism-wp-vars-updated listener');
});

test('vial-core 2D fallback renders wallpaper prism + diagonal caution bands at >=0.85, respects reduceMotion, and restores original on OFF', () => {
  const env = createMockRootDoc(
    { 'data-ag-wp-live': 'dark', 'data-ag-wp-tint': '1' },
    {
      '--ag-wp-prism-0-rgb': '20, 60, 100',
      '--ag-wp-glow-0-rgb': '40, 220, 180',
      '--ag-wp-glow-1-rgb': '90, 160, 255',
      '--ag-wp-glow-2-rgb': '220, 130, 255',
    }
  );
  const canvas = createMockCanvas({ webgl2: false });
  let st = { isDark: true, camp: 'gemini', critical: true, fill: 0.91, maxTokens: 512000, hoveredSlice: -1, streaming: false };

  const vial = vialCore.mountPhysicalWaterVial(canvas, {
    fill: 0.91,
    streaming: false,
    doc: env.doc,
    win: env.win,
    getState: () => st,
  });

  canvas.resetTrace();
  vial.step(0.016);
  assert.equal(vial.getDebugState().rendererMode, '2d');
  assert.ok(canvas.gradStops.some(([, c]) => c.includes('15, 46, 76')), '2D fallback liquid column body uses wallpaper bloodline prism-0');
  assert.ok(canvas.gradStops.some(([, c]) => c.includes('40, 220, 180')), '2D fallback meniscus/surface highlights use wallpaper breakout glow0');
  assert.ok(canvas.gradStops.some(([, c]) => c.includes('90, 160, 255')), '2D fallback meniscus/surface highlights use wallpaper breakout glow1');
  assert.equal(canvas.gradStops.some(([, c]) => c.includes('241, 153, 18') || c.includes('234, 88, 12')), false, 'Wallpaper critical 2D must NEVER switch to hardcoded orange/amber');
  assert.ok(canvas.getClipCalls() >= 1 && canvas.getLineStrokes() >= 4, 'Wallpaper critical 2D must draw clipped diagonal caution bands');

  // Switch wallpaper OFF -> restores original amber critical colors
  env.docEl.setAttribute('data-ag-wp-tint', '0');
  canvas.resetTrace();
  vial.step(0.016);
  assert.ok(canvas.gradStops.some(([, c]) => c.includes('241, 153, 18')), 'Wallpaper OFF critical restores original amber stops');
  assert.equal(canvas.getClipCalls(), 0, 'Wallpaper OFF critical does not draw wallpaper diagonal clip pass');
  vial.dispose();

  // prefers-reduced-motion guard: static settle at 0fps even during wallpaper critical
  env.docEl.setAttribute('data-ag-wp-tint', '1');
  const rmCanvas = createMockCanvas({ webgl2: false });
  const rmVial = vialCore.mountPhysicalWaterVial(rmCanvas, {
    fill: 0.92,
    streaming: false,
    reduceMotion: true,
    doc: env.doc,
    win: env.win,
    getState: () => st,
  });
  assert.equal(rmVial.isSettled(), true, 'reduceMotion must settle immediately at 0fps even in wallpaper critical');
  assert.equal(rmVial.getDebugState().critBoost, false, 'reduceMotion disables critical physics boost');
  rmVial.dispose();

  // subtle motion mode guard: settles back to 0fps sleep without continuous critical boost
  env.docEl.setAttribute('data-ag-cs-motion', 'subtle');
  const subCanvas = createMockCanvas({ webgl2: false });
  const subVial = vialCore.mountPhysicalWaterVial(subCanvas, {
    fill: 0.92,
    streaming: false,
    reduceMotion: false,
    doc: env.doc,
    win: env.win,
    getState: () => st,
  });
  for (let i = 0; i < 90; i++) subVial.step(0.02);
  assert.equal(subVial.getDebugState().critBoost, false, 'subtle motion disables continuous critical physics boost');
  assert.equal(subVial.isSettled(), true, 'subtle motion must settle back to 0fps sleep even in wallpaper critical');
  subVial.dispose();
  env.docEl.removeAttribute('data-ag-cs-motion');
});

test('pulse-vial-bridge & static skins sync wallpaper prism vars, 3-layer .pv-seg, /compact & critical optical pulse cleanly without leaks', () => {
  const htmlAttrs = new Map([['data-ag-wp-live', 'dark'], ['data-ag-wp-tint', '1']]);
  const htmlInline = new Map([
    ['--ag-wp-prism-0-rgb', '255, 110, 146'],
    ['--ag-wp-prism-1-rgb', '240, 117, 200'],
    ['--ag-wp-glow-0-rgb', '48, 216, 176'],
    ['--ag-wp-glow-1-rgb', '112, 168, 255'],
    ['--ag-wp-glow-2-rgb', '232, 144, 255'],
  ]);
  const winListeners = new Map();
  let gcsCalls = 0;

  const makeEl = (tag, attrsInit = {}) => {
    const attrs = new Map(Object.entries(attrsInit).map(([k, v]) => [k, String(v)]));
    const styles = new Map();
    const listeners = new Map();
    const kids = [];
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      id: attrs.get('id') || '',
      className: attrs.get('class') || '',
      hidden: false,
      isConnected: true,
      parentNode: null,
      parentElement: null,
      textContent: '',
      children: kids,
      get firstChild() { return kids[0] || null; },
      style: {
        getPropertyValue: (k) => styles.get(k) || '',
        setProperty: (k, v) => styles.set(k, String(v)),
        removeProperty: (k) => styles.delete(k),
      },
      hasAttribute: (k) => attrs.has(k),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); if (k === 'class') el.className = String(v); },
      removeAttribute: (k) => attrs.delete(k),
      appendChild(c) { c.parentNode = el; c.parentElement = el; kids.push(c); return c; },
      insertBefore(c, ref) { c.parentNode = el; c.parentElement = el; const i = kids.indexOf(ref); i >= 0 ? kids.splice(i, 0, c) : kids.push(c); return c; },
      remove() { el.isConnected = false; const p = el.parentNode; if (p?.children) { const i = p.children.indexOf(el); if (i >= 0) p.children.splice(i, 1); } },
      closest: () => null,
      getBoundingClientRect: () => ({ left: 80, top: 40, right: 476, bottom: 320, width: 396, height: 280 }),
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      querySelector(sel) { return walkFind(el, sel); },
      querySelectorAll(sel) { return walkAll(el, sel); },
      getElementById(id) { return walkFind(el, '#' + id); },
      getContext: (k) => (k === '2d' ? createMockCanvas().getContext('2d') : null),
    };
    return el;
  };

  const matches = (el, sel) => {
    if (!el || el.nodeType !== 1) return false;
    if (sel.startsWith('#')) return el.id === sel.slice(1);
    if (sel.startsWith('.')) return el.className.split(/\s+/).includes(sel.slice(1));
    const am = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
    if (am) return am[2] !== undefined ? el.getAttribute(am[1]) === am[2] : el.hasAttribute(am[1]);
    return false;
  };
  const walkAll = (root, sel, out = []) => {
    for (const c of root.children || []) {
      if (matches(c, sel)) out.push(c);
      walkAll(c, sel, out);
    }
    return out;
  };
  const walkFind = (root, sel) => walkAll(root, sel)[0] || null;

  const card = makeEl('div', { id: 'context-card' });
  const heading = makeEl('div', { class: 'heading' });
  const track = makeEl('div', { id: 'context-track' });
  const note = makeEl('div', { id: 'context-note' });
  card.appendChild(heading);
  card.appendChild(track);
  card.appendChild(note);

  const sr = makeEl('div', { id: 'sr-root' });
  const pct = makeEl('span', { id: 'context-percent' }); pct.textContent = '90%';
  const ring = makeEl('span', { id: 'context-ring' });
  sr.appendChild(ring);
  sr.appendChild(pct);
  sr.appendChild(card);

  const host = makeEl('div', { id: 'ag-prism-pulse-bar', 'data-ag-prism-pulse-bar': 'true', 'data-scope': 'main' });
  host.shadowRoot = sr;

  const docEl = {
    tagName: 'HTML',
    hasAttribute: (k) => htmlAttrs.has(k),
    getAttribute: (k) => (htmlAttrs.has(k) ? htmlAttrs.get(k) : null),
    setAttribute: (k, v) => htmlAttrs.set(k, String(v)),
    removeAttribute: (k) => htmlAttrs.delete(k),
    style: {
      getPropertyValue: (k) => htmlInline.get(k) || '',
      setProperty: (k, v) => htmlInline.set(k, String(v)),
      removeProperty: (k) => htmlInline.delete(k),
    },
  };

  let curFrac = 0.90;
  const win = {
    innerWidth: 1200,
    innerHeight: 800,
    devicePixelRatio: 1,
    __agPrismCapsuleSkin: skin,
    __agVialCore: vialCore,
    agPulseHost: {
      getMetrics: async () => ({
        connection: 'ok',
        speed: {
          context: { usedFraction: curFrac, usedTokens: Math.round(curFrac * 512000), maxTokens: 512000, model: 'gemini-4-neon' },
          tokensPerSecond: 64,
        },
        groups: [],
      }),
    },
    getComputedStyle(el) { if (el === docEl) gcsCalls++; return { getPropertyValue: (k) => htmlInline.get(k) || '' }; },
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(fn); },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) { for (const fn of [...(winListeners.get(ev.type) || [])]) fn(ev); },
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    setTimeout: (fn) => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
  };

  const doc = {
    hidden: false,
    documentElement: docEl,
    body: { getAttribute: () => '', querySelectorAll: () => [] },
    defaultView: win,
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => (id === host.id ? host : null),
    querySelector: (sel) => (sel.includes('ag-prism-pulse') ? host : null),
    querySelectorAll: (sel) => (sel.includes('ag-prism-pulse') ? [host] : []),
    addEventListener() {},
    removeEventListener() {},
  };

  const inst = bridgeMod.mountPulseVialBridge({ doc, win });
  // Ensure card open & synced at 90% critical under wallpaper ON
  return inst.sync().then(() => {
    assert.equal(host.getAttribute('data-pv-wp'), '1');
    assert.equal(host.getAttribute('data-pv-crit'), '1');
    assert.equal(host.style.getPropertyValue('--g0'), '#ff6e92');
    assert.equal(host.style.getPropertyValue('--ac'), '#f075c8');
    assert.equal(host.style.getPropertyValue('--em'), '#30d8b0');
    assert.equal(host.style.getPropertyValue('--pv-tint'), '#ff6e92', 'Bridge wallpaper critical keeps bloodline prism-0 capsule tint, NOT #f59e0b');

    const segs = walkAll(sr, '.pv-seg');
    assert.equal(segs.length, 3);
    assert.deepEqual(segs.map((s) => s.style.getPropertyValue('--sc')), ['#ff6e92', '#f075c8', '#30d8b0']);

    const styleEl = walkFind(sr, '[data-ag-cs-pulse-style="1"]');
    assert.ok(styleEl, 'Bridge style tag must exist in ShadowRoot');
    assert.ok(styleEl.textContent.includes('pv-wp-pulse'), 'Wallpaper critical pulse keyframes must be injected');
    assert.ok(styleEl.textContent.includes(':host([data-pv-wp="1"][data-pv-crit="1"])'), 'Wallpaper critical scope selector must exist');
    assert.equal(styleEl.textContent.includes('repeating-linear-gradient'), false, 'Must not use forbidden repeating-linear-gradient');
    assert.equal(gcsCalls, 0, 'Bridge sync with inline wallpaper vars must call getComputedStyle 0 times');

    // Live wallpaper event refreshes host vars & .pv-seg immediately
    htmlInline.set('--ag-wp-prism-0-rgb', '101, 167, 255');
    htmlInline.set('--ag-wp-prism-1-rgb', '169, 145, 255');
    htmlInline.set('--ag-wp-glow-0-rgb', '255, 109, 14');
    htmlInline.set('--ag-wp-glow-1-rgb', '254, 101, 141');
    htmlInline.set('--ag-wp-glow-2-rgb', '225, 137, 255');
    win.dispatchEvent({ type: 'ag-prism-wp-vars-updated' });
    assert.equal(host.style.getPropertyValue('--pv-tint'), '#65a7ff');
    assert.deepEqual(segs.map((s) => s.style.getPropertyValue('--sc')), ['#65a7ff', '#a991ff', '#ff6d0e']);

    // Turning wallpaper OFF restores original critical amber palette
    htmlAttrs.set('data-ag-wp-tint', '0');
    win.dispatchEvent({ type: 'ag-prism-wp-vars-updated' });
    assert.equal(host.getAttribute('data-pv-wp'), '0');
    assert.equal(host.style.getPropertyValue('--pv-tint'), '#f59e0b');
    assert.deepEqual(segs.map((s) => s.style.getPropertyValue('--sc')), ['#c75714', '#f59e0b', '#ffdb47']);

    // Static capsule skin test (inactive split pane)
    htmlAttrs.set('data-ag-wp-tint', '1');
    const skins = skin.createStaticSkins(doc, () => 'obsidian', () => 'cobalt');
    const otherSr = makeEl('div');
    const otherPct = makeEl('span', { id: 'context-percent' }); otherPct.textContent = '88%';
    otherSr.appendChild(otherPct);
    const otherHost = makeEl('div'); otherHost.shadowRoot = otherSr;
    skins.paint(otherHost, 0.88, true);
    const staticStyle = walkFind(otherSr, '[data-pv-static="1"]');
    assert.ok(staticStyle.textContent.includes('--capsule-base:#65a7ff'), 'Static skin adopts wallpaper bloodline prism-0 base');
    assert.ok(staticStyle.textContent.includes('--capsule-tint:#a991ff'), 'Static skin adopts wallpaper bloodline prism-1 tint');
    assert.ok(staticStyle.textContent.includes('--capsule-em:#ff6d0e'), 'Static skin adopts wallpaper breakout glow-0 emphasis');
    assert.ok(staticStyle.textContent.includes('linear-gradient(-45deg'), 'Static skin critical adds diagonal caution band');
    skins.clear();

    inst.destroy();
    assert.equal(host.getAttribute('data-pv-wp'), null, 'destroy() must remove data-pv-wp from host');
    assert.equal(winListeners.get('ag-prism-wp-vars-updated')?.size || 0, 0, 'destroy() must detach ag-prism-wp-vars-updated listener');
  });
});

test('Track Q2 static hygiene: 0 innerHTML, 0 :has(, 100% ASCII CSS, 0 UTF-8 BOM, LF-only across all 4 owned files', () => {
  const owned = [
    'vial-core.js',
    'vendor/pulse-dashboard/capsule-skin.js',
    'pulse-vial-bridge.js',
    'vendor/pulse-dashboard/inline-fallback.js',
  ];
  for (const rel of owned) {
    const abs = path.join(ROOT, rel);
    const buf = fs.readFileSync(abs);
    const src = buf.toString('utf8');
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} must have 0 UTF-8 BOM`);
    assert.equal(src.includes('\r'), false, `${rel} must use LF line endings only`);
    assert.equal(/\.\s*innerHTML\b/.test(src), false, `${rel} must contain 0 innerHTML writes`);
    assert.equal(src.includes(':has('), false, `${rel} must contain 0 :has( selectors`);
  }
  assert.equal(/[^\x00-\x7f]/.test(skin.wpCss), false, 'capsule-skin wpCss must be 100% ASCII');
});
