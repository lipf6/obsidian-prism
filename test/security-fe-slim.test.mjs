import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const cdp = require('../cdp.js');
const enhancerMod = require('../host-workbench-enhancer.js');
const i18nCore = require('../i18n-core.js');
const i18nLocales = require('../i18n-locales.js');
const settingsPanel = require('../settings-panel.js');

function checkBalancedDelimiters(src) {
  const stack = [];
  const pairs = { '}': '{', ')': '(', ']': '[' };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (ch === '{' || ch === '(' || ch === '[') stack.push(ch);
    else if (ch === '}' || ch === ')' || ch === ']') {
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}

function extractGlslTemplates(relPath) {
  const src = fs.readFileSync(path.join(ROOT, relPath), 'utf8');
  const out = [];
  const re = /`(\s*#version\s+300\s+es\b[\s\S]*?)`/g;
  let m;
  while ((m = re.exec(src)) !== null) {
    out.push(m[1]);
  }
  return out;
}

test('GLSL minifyGlsl preserves preprocessor directives, interfaces, structs, swizzles, built-ins, and all 4 real WebGL2 shaders', () => {
  // 1) Synthetic edge-case shader covering #define, layout, uniform block, struct, swizzle, gl_*, scientific literals, and out params
  const synthetic = `#version 300 es
    #define MAX_STEPS 4
    precision highp float;
    layout(location = 0) in vec2 aPos;
    in vec2 vUv;
    out vec4 fragColor;
    uniform vec2 u_res;
    uniform SceneBlock {
      vec4 blockColor;
      float blockExposure;
    } uScene;
    struct LightRig {
      vec3 direction;
      float intensity;
    } gRig;

    void helperCalc(vec2 inputPos, out vec2 computedVec, inout float accumValue) {
      float longLocalFactor = 1e-5 + 0.5000 + float(MAX_STEPS);
      vec3 litDir = normalize(gRig.direction);
      computedVec = inputPos.yx * longLocalFactor + litDir.xy * gRig.intensity;
      accumValue += dot(computedVec, u_res) + uScene.blockExposure;
    }

    void main() {
      vec2 tempOut = vec2(0.0);
      float totalEnergy = 0.0;
      helperCalc(vUv + aPos, tempOut, totalEnergy);
      fragColor = vec4(tempOut, totalEnergy, uScene.blockColor.a) + gl_FragCoord * 0.0;
    }
  `;

  const minSyn = cdp.minifyGlsl(synthetic);
  assert.ok(minSyn.startsWith('#version 300 es\n'), 'Must keep #version 300 es on line 1');
  assert.ok(minSyn.includes('#define MAX_STEPS 4\n'), 'Must keep #define directive intact');
  assert.ok(minSyn.includes('MAX_STEPS'), 'Must preserve macro identifier usage');
  assert.ok(minSyn.includes('layout(location=0)in vec2 aPos;'), 'Must protect layout/in interface');
  assert.ok(minSyn.includes('in vec2 vUv;'), 'Must protect varying in');
  assert.ok(minSyn.includes('out vec4 fragColor;'), 'Must protect fragment out');
  assert.ok(minSyn.includes('uniform vec2 u_res;'), 'Must protect uniform');
  assert.ok(minSyn.includes('uniform SceneBlock{vec4 blockColor;float blockExposure;}uScene;'), 'Must protect UBO name, fields & instance');
  assert.ok(minSyn.includes('struct LightRig{vec3 direction;float intensity;}gRig;'), 'Must protect struct name, fields & instance');
  assert.ok(minSyn.includes('gRig.direction') && minSyn.includes('gRig.intensity'), 'Must protect struct member access');
  assert.ok(minSyn.includes('uScene.blockExposure') && minSyn.includes('uScene.blockColor.a'), 'Must protect UBO member access');
  assert.ok(minSyn.includes('.yx') && minSyn.includes('.xy'), 'Must protect swizzles');
  assert.ok(minSyn.includes('gl_FragCoord'), 'Must protect gl_* built-ins');
  assert.ok(minSyn.includes('1e-5'), 'Must preserve scientific notation literals');
  assert.ok(minSyn.includes('void main()'), 'Must preserve main entry point');
  assert.equal(minSyn.includes('longLocalFactor'), false, 'Local variable should be shortened');
  assert.equal(minSyn.includes('helperCalc'), false, 'Internal helper function should be shortened');
  assert.equal(minSyn.includes('totalEnergy'), false, 'Local main variable should be shortened');
  assert.ok(checkBalancedDelimiters(minSyn), 'Delimiters must remain balanced');

  // 2) All 4 real WebGL2 shader pairs in repository
  const shaderSpecs = [
    {
      file: 'crystal-prism-core.js',
      expectedCount: 2,
      mustKeepPerShader: [
        ['aPos', 'vUv', 'gl_Position', 'main'],
        [
          'vUv',
          'fragColor',
          'u_res',
          'u_dpr',
          'u_time',
          'u_dark',
          'u_pointer',
          'u_proximity',
          'u_reduce',
          'u_glints',
          'u_glintU',
          'u_glintV',
          'u_wake',
          'u_accent',
          'u_ambient',
          'main',
        ],
      ],
    },
    {
      file: 'ripple-core.js',
      expectedCount: 4,
      mustKeepPerShader: [
        ['gl_VertexID', 'gl_Position', 'main'],
        [
          'cells',
          'atlas',
          'size',
          'grid',
          'cellPixels',
          'atlasCell',
          'glyphCount',
          'ink',
          'wave',
          'aura',
          'optics',
          'auraLift',
          'auraPhase',
          'lightMode',
          'neb0',
          'neb1',
          'neb2',
          'nebOpt',
          'nebulaLift',
          'spectrumMode',
          'color',
          'gl_FragCoord',
          'main',
        ],
        ['gl_VertexID', 'gl_Position', 'main'],
        [
          'uRes',
          'uDpr',
          'uTime',
          'uDark',
          'uReach',
          'uIntensity',
          'uPresence',
          'uPrism',
          'uSurge',
          'uSpeed',
          'uSpectrum',
          'uSemantic',
          'outColor',
          'gl_FragCoord',
          'main',
        ],
      ],
    },
    {
      file: 'vial-core.js',
      expectedCount: 2,
      mustKeepPerShader: [
        ['a_pos', 'v_uv', 'gl_Position', 'main'],
        [
          'v_uv',
          'outColor',
          'u_res',
          'u_time',
          'u_dark',
          'u_fill',
          'u_tilt',
          'u_tint',
          'u_camp',
          'u_accent',
          'u_critical',
          'u_pendant',
          'u_wetL',
          'u_wetR',
          'u_hoverSlice',
          'u_waveTex',
          'u_scaleTex',
          'u_drops',
          'u_bubbles',
          'u_bubShape',
          'u_ratios',
          'main',
        ],
      ],
    },
  ];

  let totalRawBytes = 0;
  let totalMinBytes = 0;
  for (const spec of shaderSpecs) {
    const templates = extractGlslTemplates(spec.file);
    assert.equal(templates.length, spec.expectedCount, `Expected ${spec.expectedCount} shaders in ${spec.file}`);
    templates.forEach((rawGlsl, idx) => {
      const minified = cdp.minifyGlsl(rawGlsl);
      totalRawBytes += Buffer.byteLength(rawGlsl, 'utf8');
      totalMinBytes += Buffer.byteLength(minified, 'utf8');
      assert.ok(minified.startsWith('#version 300 es\n'), `${spec.file}[${idx}] must start with #version 300 es`);
      assert.ok(checkBalancedDelimiters(minified), `${spec.file}[${idx}] delimiters must be balanced`);
      assert.equal(/voidmain\b/.test(minified), false, `${spec.file}[${idx}] must not glue void and main`);
      for (const sym of spec.mustKeepPerShader[idx]) {
        const symRe = new RegExp(`\\b${sym}\\b`);
        assert.ok(symRe.test(minified), `${spec.file}[${idx}] must preserve interface symbol "${sym}"`);
      }
    });
  }
  assert.ok(totalRawBytes - totalMinBytes > 12000, `Expected significant GLSL size reduction, got ${totalRawBytes} -> ${totalMinBytes}`);

  // 全局函数与局部变量同名时，阻止冲突重命名
  const shadowShader = `#version 300 es
    float helperShadow(float x) { return x * 2.0; }
    out vec4 fragColor;
    void main() {
      float helperShadow = helperShadow(0.5);
      fragColor = vec4(helperShadow);
    }
  `;
  const minShadow = cdp.minifyGlsl(shadowShader);
  assert.ok(/\bhelperShadow\(/.test(minShadow) && /\bfloat helperShadow=helperShadow\(/.test(minShadow), 'Global fn shadowed by local var must stay protected');
});

test('CSS minifyCss safely shortens 6-digit hex colors in declarations while preserving ID selectors, 8-digit hex, strings, and url()', () => {
  const input = [
    '#aabbcc { color: #ffffff; background: #AABBCC !important; border: 1px solid #334455; }',
    '#aabbcc-box { content: "keep #ffffff here"; background: url(/a/b.png#ffffff); fill: #aabbccdd; }',
    '.grad { background: linear-gradient(90deg, #000000 0%, #ffeedd 100%); --list-tokens: a , b , c; }',
  ].join('\n');
  const out = cdp.minifyCss(input);
  assert.ok(out.includes('#aabbcc{color:#fff;background:#ABC!important;border:1px solid #345}'), `Unexpected decl minify: ${out}`);
  assert.ok(out.includes('#aabbcc-box{'), 'Must preserve ID selector with hyphen');
  assert.ok(out.includes('content:"keep #ffffff here"'), 'Must preserve quoted string');
  assert.ok(out.includes('url(/a/b.png#ffffff)'), 'Must preserve url() hash fragment');
  assert.ok(out.includes('fill:#aabbccdd'), 'Must preserve 8-digit RGBA hex');
  assert.ok(out.includes('linear-gradient(90deg,#000 0%,#fed 100%)'), `Must shorten hex inside functions: ${out}`);
  assert.ok(out.includes('--list-tokens:a , b , c'), `Custom property comma whitespace must be preserved: ${out}`);
});

test('host-workbench-enhancer enforces iframe postMessage protocol/origin allowlist and short-circuits sealed <pre> scans', () => {
  const mkNode = (tag, attrs = {}) => {
    const map = new Map(Object.entries(attrs));
    const listeners = new Map();
    const cls = new Set(String(attrs.class || '').split(/\s+/).filter(Boolean));
    const rawChildren = [];
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      _rawChildren: rawChildren,
      children: rawChildren,
      childNodes: [],
      parentElement: null,
      parentNode: null,
      isConnected: true,
      hidden: false,
      style: { setProperty() {}, removeProperty() {} },
      _attrs: map,
      _text: '',
      get textContent() {
        return this.children.length ? this.children.map((c) => c.textContent).join('') : this._text;
      },
      set textContent(v) {
        this._text = String(v ?? '');
      },
      get className() {
        return [...cls].join(' ');
      },
      set className(v) {
        cls.clear();
        for (const c of String(v || '').split(/\s+/).filter(Boolean)) cls.add(c);
        map.set('class', [...cls].join(' '));
      },
      classList: {
        add: (...a) => a.forEach((c) => cls.add(c)),
        remove: (...a) => a.forEach((c) => cls.delete(c)),
        contains: (c) => cls.has(c),
      },
      getAttribute: (k) => (map.has(k) ? map.get(k) : null),
      setAttribute: (k, v) => map.set(k, String(v)),
      hasAttribute: (k) => map.has(k),
      removeAttribute: (k) => map.delete(k),
      appendChild(c) {
        c.parentElement = this;
        c.parentNode = this;
        this.children.push(c);
        this.childNodes.push(c);
        return c;
      },
      insertBefore(c, ref) {
        c.parentElement = this;
        c.parentNode = this;
        const idx = this.children.indexOf(ref);
        if (idx >= 0) this.children.splice(idx, 0, c);
        else this.children.push(c);
        return c;
      },
      remove() {
        if (!this.parentElement) return;
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
        this.parentElement = null;
      },
      contains(other) {
        let cur = other;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (sel.includes('artifact-view') && cur.getAttribute('data-testid') === 'artifact-view') return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 600, height: 400 }),
      addEventListener(t, fn) {
        if (!listeners.has(t)) listeners.set(t, new Set());
        listeners.get(t).add(fn);
      },
      removeEventListener(t, fn) {
        listeners.get(t)?.delete(fn);
      },
      get firstElementChild() {
        return this.children[0] || null;
      },
      get lastElementChild() {
        return this.children[this.children.length - 1] || null;
      },
      get nextElementSibling() {
        if (!this.parentElement) return null;
        const idx = this.parentElement.children.indexOf(this);
        return idx >= 0 ? this.parentElement.children[idx + 1] || null : null;
      },
      querySelectorAll(sel) {
        const res = [];
        const walk = (n) => {
          for (const ch of n._rawChildren) {
            const matchIframe = sel.includes('sidecar-iframe') && ch.tagName === 'IFRAME' && ch.getAttribute('data-testid') === 'sidecar-iframe';
            const matchPre = sel.includes('pre') && ch.tagName === 'PRE';
            const matchResp = sel.includes('planner-response-text') && ch.getAttribute('data-testid') === 'planner-response-text';
            const matchConv = sel.includes('conversation-view') && ch.getAttribute('data-testid') === 'conversation-view';
            const matchCodeLine = sel === '.code-line' && ch.classList.contains('code-line');
            const matchFoldBtn = sel === '.ag-cs-code-fold-btn' && ch.classList.contains('ag-cs-code-fold-btn');
            if (matchIframe || matchPre || matchResp || matchConv || matchCodeLine || matchFoldBtn) res.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return res;
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
    };
    return el;
  };

  const html = mkNode('html', { 'data-ag-cs-theme': 'dark', 'data-ag-cs-palette': 'obsidian', 'data-ag-cs-lang': 'en' });
  const body = mkNode('body');
  html.appendChild(body);

  const cases = [
    { src: 'plugin://swarm--board-1/', allow: true, expectedOrigin: '*' },
    { src: 'vscode-webview://abc123/index.html', allow: true, expectedOrigin: '*' },
    { src: 'http://127.0.0.1:4321/panel?a=1', allow: true, expectedOrigin: 'http://127.0.0.1:4321' },
    { src: 'http://localhost:8080/x', allow: true, expectedOrigin: 'http://localhost:8080' },
    { src: 'https://127.0.0.1:8443/x', allow: true, expectedOrigin: 'https://127.0.0.1:8443' },
    { src: 'https://localhost/x', allow: true, expectedOrigin: 'https://localhost' },
    { src: '/same-origin/panel.html', allow: true, expectedOrigin: 'https://127.0.0.1:9443' },
    { src: 'https://evil.example.com/steal', allow: false },
    { src: 'http://127.0.0.1.evil.example.com/', allow: false },
    { src: 'http://localhost@evil.example.com/', allow: false },
    { src: '//evil.example.com/proto-relative', allow: false },
    { src: 'javascript:alert(1)', allow: false },
    { src: 'data:text/html,<h1>x</h1>', allow: false },
    { src: '', allow: false },
  ];

  const sentLog = new Map();
  for (const tc of cases) {
    const f = mkNode('iframe', tc.src ? { 'data-testid': 'sidecar-iframe', src: tc.src } : { 'data-testid': 'sidecar-iframe' });
    const hits = [];
    f.contentWindow = { postMessage: (msg, origin) => hits.push({ msg, origin }) };
    sentLog.set(tc, hits);
    body.appendChild(f);
  }

  // Sealed historical <pre> short-circuit check
  const conv = mkNode('div', { 'data-testid': 'conversation-view' });
  const histResp = mkNode('div', { 'data-testid': 'planner-response-text' });
  const pre = mkNode('pre');
  const card = mkNode('div', { class: 'bg-muted border' });
  const hdr = mkNode('div', { class: 'border-b justify-between' });
  const codeBody = mkNode('div');
  for (let i = 0; i < 6; i++) {
    const ln = mkNode('div', { class: 'code-line' });
    ln.textContent = `const x${i} = ${i};`;
    codeBody.appendChild(ln);
  }
  card.appendChild(hdr);
  card.appendChild(codeBody);
  pre.appendChild(card);
  histResp.appendChild(pre);
  const latestResp = mkNode('div', { 'data-testid': 'planner-response-text' });
  conv.appendChild(histResp);
  conv.appendChild(latestResp);
  body.appendChild(conv);

  let preChildrenReads = 0;
  const rawPreChildren = pre.children;
  Object.defineProperty(pre, 'children', {
    get() {
      preChildrenReads += 1;
      return rawPreChildren;
    },
    configurable: true,
  });

  const doc = {
    documentElement: html,
    body,
    createElement: (t) => mkNode(t),
    querySelectorAll: (s) => html.querySelectorAll(s),
    querySelector: (s) => html.querySelector(s),
  };
  const win = {
    innerHeight: 900,
    location: { origin: 'https://127.0.0.1:9443' },
    getComputedStyle: () => ({ getPropertyValue: () => '#111' }),
    addEventListener() {},
    removeEventListener() {},
  };

  const ctl = enhancerMod.createHostEnhancerController({ doc, win, getLang: () => 'en' });
  ctl.sync();

  for (const tc of cases) {
    const hits = sentLog.get(tc);
    if (tc.allow) {
      assert.equal(hits.length, 1, `Expected allowed iframe src="${tc.src}" to receive 1 postMessage`);
      assert.equal(hits[0].origin, tc.expectedOrigin, `Unexpected targetOrigin for src="${tc.src}"`);
    } else {
      assert.equal(hits.length, 0, `Blocked iframe src="${tc.src}" must receive 0 postMessage calls`);
    }
  }

  // Second sync() must short-circuit sealed historical <pre> without iterating pre.children
  assert.ok(preChildrenReads >= 1, 'Initial sync should inspect pre.children');
  const readsAfterFirstSync = preChildrenReads;
  ctl.sync();
  assert.equal(preChildrenReads, readsAfterFirstSync, 'Sealed historical <pre> must short-circuit without reading pre.children again');

  ctl.destroy();

  const enhancerSrc = fs.readFileSync(path.join(ROOT, 'host-workbench-enhancer.js'), 'utf8');
  assert.equal(enhancerSrc.includes('boundFoldBtns'), false, 'Dead boundFoldBtns WeakSet must be removed');
});

test('ui-runtime teardownCore cancels healBlockedExternalPulseBar 220ms timer and ignores late callbacks when destroyed', () => {
  const uiSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  const scheduled = new Map();
  let nextTid = 1;
  let clearedIds = [];
  let resizeEvents = 0;

  const footerAttrs = new Map();
  const footer = {
    classList: { contains: (c) => c === 'agy-composer-footer' },
    getBoundingClientRect: () => ({ width: 640 }),
    getAttribute: (k) => (footerAttrs.has(k) ? footerAttrs.get(k) : null),
    setAttribute: (k, v) => footerAttrs.set(k, String(v)),
    removeAttribute: (k) => footerAttrs.delete(k),
  };
  const pulseBar = {
    parentElement: footer,
    getAttribute: (k) => (k === 'data-layout' ? 'blocked' : null),
  };

  const htmlAttrs = new Map();
  const html = {
    nodeType: 1,
    style: { setProperty() {}, removeProperty() {} },
    getAttribute: (k) => (htmlAttrs.has(k) ? htmlAttrs.get(k) : null),
    setAttribute: (k, v) => htmlAttrs.set(k, String(v)),
    hasAttribute: (k) => htmlAttrs.has(k),
    removeAttribute: (k) => htmlAttrs.delete(k),
  };
  const doc = {
    hidden: false,
    documentElement: html,
    head: { appendChild() {} },
    body: { classList: { contains: () => false }, querySelectorAll: () => [] },
    getElementById: (id) => (id === 'ag-pulse-status-bar' ? pulseBar : null),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    createElement: () => ({ style: {}, setAttribute() {}, remove() {} }),
  };
  const win = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/workbench.html', pathname: '/' },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent(ev) {
      if (ev?.type === 'resize') resizeEvents += 1;
    },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
  };

  const sandbox = {
    window: win,
    document: doc,
    globalThis: null,
    Event: class Event {
      constructor(type) {
        this.type = type;
      }
    },
    MutationObserver: class {
      observe() {}
      disconnect() {}
      takeRecords() {
        return [];
      }
    },
    WeakSet,
    WeakMap,
    Set,
    Map,
    Proxy,
    performance: { now: () => 0 },
    setTimeout: (fn, ms) => {
      const id = nextTid++;
      scheduled.set(id, { fn, ms });
      return id;
    },
    clearTimeout: (id) => {
      clearedIds.push(id);
      scheduled.delete(id);
    },
    setInterval: () => 999,
    clearInterval: () => {},
  };
  sandbox.globalThis = sandbox;
  win.globalThis = sandbox;

  vm.runInNewContext(uiSrc, sandbox);
  sandbox.__agCsUiMain({ ...cdp.DEFAULT_CONFIG, telemetryModule: 'auto' });

  // Find the 220ms pulse heal timer scheduled during startup
  const healEntry = Array.from(scheduled.entries()).find(([, rec]) => rec.ms === 220);
  assert.ok(healEntry, 'Expected healBlockedExternalPulseBar to schedule a 220ms timer');
  assert.equal(footerAttrs.get('role'), 'banner', 'Footer should temporarily get role="banner" before heal completes');
  const [healId, { fn: healCb }] = healEntry;
  const resizeBeforeDestroy = resizeEvents;

  // Destroy runtime before 220ms elapses -> timer must be cleared and late invocation must be a no-op
  win.__agPrism.destroy();
  assert.ok(clearedIds.includes(healId), 'teardownCore must clearTimeout the 220ms heal timer');
  assert.equal(scheduled.has(healId), false, '220ms heal timer must be removed from pending timers');

  // Even if callback fires late, destroyed guard must prevent DOM mutation and resize dispatch
  healCb();
  assert.equal(footerAttrs.get('role'), 'banner', 'Destroyed guard must prevent late role mutation');
  assert.equal(resizeEvents, resizeBeforeDestroy, 'Destroyed guard must prevent late resize dispatch');
});

test('Ch9 settings Dock bridge routes cleanly and Dock System tab localizes Conversation DB Health across languages via callRepo', async () => {
  const { createSettingsMiniDom } = await import('./helpers/mini-dom.mjs');
  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;

  const { doc: sDoc } = createSettingsMiniDom({ headingText: 'Appearance' });
  const dockOpened = [];
  globalThis.document = sDoc;
  globalThis.window = {
    document: sDoc,
    __agPrismDock: { open: (o) => dockOpened.push(o) },
  };
  try {
    settingsPanel.mountOrSyncSettingsSection({ version: cdp.PLUGIN_VERSION, getLang: () => 'zh-CN', document: sDoc });
    const sec = sDoc.getElementById(settingsPanel.SETTINGS_SEC_ID);
    assert.ok(sec && sec.getAttribute('data-ag-prism-settings-bridge') === '1');
    settingsPanel.openSettings('system');
    assert.deepEqual(dockOpened, [{ tab: 'system' }]);
  } finally {
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
  }

  const spSrc = fs.readFileSync(path.join(ROOT, 'settings-panel.js'), 'utf8');
  assert.equal(spSrc.includes('localRepoPending'), false, 'Duplicate localRepoPending RPC bridge must be removed from settings-panel.js');

  const dockDir = path.join(ROOT, 'vendor', 'prism-dock');
  for (const lang of ['zh-CN', 'zh-TW', 'yue', 'en', 'ja']) {
    const { doc } = createSettingsMiniDom();
    const repoCalls = [];
    const sb = { document: doc, console, setTimeout, clearTimeout };
    sb.window = sb;
    sb.globalThis = sb;
    const vmCtx = vm.createContext(sb);
    for (const f of ['dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js']) {
      vm.runInContext(fs.readFileSync(path.join(dockDir, f), 'utf8'), vmCtx);
    }
    const sysHost = doc.createElement('div');
    const st = { lang, activeSubtab: 'general', config: { ...cdp.DEFAULT_CONFIG, language: lang } };
    const br = sb.__agPrismDockBridges;
    const tr = br.createTranslator(st, { doc, win: sb });
    sb.__agPrismDockModules.system.render(sysHost, {
      doc, win: sb, lang, uiKit: sb.__agPrismDockUiKit, bridges: br,
      store: sb.__agPrismDockStore, el: br.createEl(doc), t: tr, state: st,
      toast: () => {}, showHumanError: () => {},
      patchConfig: async () => ({ ok: true }),
      callDock: async () => ({ ok: true, snapshots: [] }),
      callRepo: async (action, payload) => {
        repoCalls.push({ action, payload });
        if (action === 'storage-health') {
          return { ok: true, totalMb: 1280, mainCount: 18, subagentCount: 42, subagentMb: 780, warn: true };
        }
        if (action === 'prepare-archive') {
          return { ok: true, archivableSubagentCount: 39, archivableSubagentMb: 720, archiveScriptPath: '/tmp/archive-subagents.sh' };
        }
        return { ok: true };
      },
    });
    await new Promise((r) => setTimeout(r, 15));
    const badge = sysHost.querySelector('[data-testid="prism-sys-storage-health-badge"]');
    const prepBtn = sysHost.querySelector('[data-testid="prism-sys-prepare-archive"]');
    assert.ok(badge && prepBtn, `Dock System storage controls must render for ${lang}`);
    assert.equal(badge.classList.contains('is-warn'), true);
    assert.equal(prepBtn.textContent, tr('sysPrepSub'));
    prepBtn.click();
    await new Promise((r) => setTimeout(r, 15));
    assert.ok(repoCalls.some((c) => c.action === 'storage-health') && repoCalls.some((c) => c.action === 'prepare-archive'));
  }
});

test('Main bundle budget <= 704,000 B (< 690 KiB / 706,560 B CI hard limit), sidebarStudio defaults off, dead CSS removed, and release metadata aligned with package.json SSOT', () => {
  assert.equal(cdp.DEFAULT_CONFIG.sidebarStudio, 'off', 'DEFAULT_CONFIG.sidebarStudio must remain "off"');
  const expr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes < 690 * 1024, `Bundle must stay strictly < 706,560 B (690 KiB), got ${bytes} B`);
  assert.ok(bytes <= 704000, `Bundle target <= 704,000 B (headroom >= 2,560 B), got ${bytes} B`);

  const cssRaw = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.equal(cssRaw.includes('data-ag-cs-route'), false, 'Dead selector data-ag-cs-route must be removed from style.css');

  // Verify compiled SLIDER_CSS retains html[data-ces-slider-ready='1']-gated submenu hiding rules, never emits bare ungated [role='menu']:has(), and strips dead .ces-set* CSS
  const styles = [];
  const mkEl = (tag) => ({
    tagName: String(tag).toUpperCase(),
    style: { setProperty() {}, removeProperty() {} },
    children: [],
    attrs: new Map(),
    _text: '',
    set textContent(v) {
      this._text = String(v);
      if (this.tagName === 'STYLE') styles.push(this._text);
    },
    get textContent() { return this._text; },
    setAttribute(k, v) { this.attrs.set(k, String(v)); },
    getAttribute(k) { return this.attrs.get(k) || null; },
    hasAttribute(k) { return this.attrs.has(k); },
    removeAttribute(k) { this.attrs.delete(k); },
    appendChild(c) { this.children.push(c); return c; },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    addEventListener() {},
    removeEventListener() {},
    classList: { add() {}, remove() {}, contains() { return false; } },
  });
  const mockDoc = {
    readyState: 'complete',
    documentElement: mkEl('html'),
    head: mkEl('head'),
    body: mkEl('body'),
    createElement: mkEl,
    getElementById: () => null,
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  const sandbox = {
    document: mockDoc,
    location: { href: 'vscode-file://vscode-app/workbench.html' },
    addEventListener: () => {},
    removeEventListener: () => {},
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    MutationObserver: function () { return { observe() {}, disconnect() {} }; },
    ResizeObserver: function () { return { observe() {}, disconnect() {} }; },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    performance: { now: () => 0 },
    navigator: { userAgent: '' },
    URL, Map, Set, WeakMap, WeakSet, Promise, console, Math, Date, JSON, Array, Object, String, Number, Boolean, Uint8Array, Float32Array, Intl,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.globalThis = sandbox;
  const runRes = vm.runInNewContext(expr, sandbox);
  assert.equal(runRes?.status, 'ok');
  const effortExpr = cdp.buildEffortSliderChannelExpression(cdp.DEFAULT_CONFIG);
  assert.ok(effortExpr.length > 0, 'Channel 14 effortSlider must compile when enabled');
  vm.runInNewContext(effortExpr, sandbox);
  const injectedCss = styles.join('\n');
  assert.equal(/:has\(/.test(injectedCss), false, 'Compiled bundle SLIDER_CSS must contain 0 :has() selectors');
  assert.ok(
    injectedCss.includes("html[data-ces-slider-ready='1'] [data-ces-hide-panel='1']"),
    'Compiled bundle must retain html[data-ces-slider-ready=1]-gated data-ces-hide-panel CSS'
  );
  assert.ok(
    injectedCss.includes("html[data-ces-slider-ready='1'] [role='menuitem'][data-ces-effort-group-item='1']>.group-hover"),
    'Compiled bundle must retain gated menuitem group-hover CSS via data-ces-effort-group-item'
  );
  const ungatedMenuHas = [...injectedCss.matchAll(/\[role='menu(?:item)?'\]:has\(/g)];
  assert.equal(ungatedMenuHas.length, 0, 'Must NEVER emit any [role=menu*]:has() rules');
  assert.equal(injectedCss.includes('.ces-set-head'), false, 'Dead .ces-set* settings modal CSS must remain stripped');
  assert.ok(injectedCss.includes('data-ces-model-selected'), 'Active model-selected SLIDER_CSS rule must be preserved in bundle');

  // Verify release metadata consistency dynamically against package.json#version SSOT
  const pkgVersion = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
  assert.equal(cdp.PLUGIN_VERSION, pkgVersion, 'cdp.PLUGIN_VERSION must match package.json#version');
  const numParts = pkgVersion.match(/^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]*?(\d+))?$/);
  const win4Version = numParts ? `${numParts[1]}.${numParts[2]}.${numParts[3]}.${numParts[4] || 0}` : '';

  const wbApp = fs.readFileSync(path.join(ROOT, 'workbench/app.js'), 'utf8');
  assert.ok(
    wbApp.includes(`Obsidian Prism v${pkgVersion}`) && wbApp.includes('GPL-3.0 · 7 CREDITS'),
    `workbench/app.js must reflect v${pkgVersion} and GPL-3.0`
  );
  assert.equal(wbApp.includes('Obsidian Prism v1.0.0'), false);
  assert.equal(wbApp.includes('MIT · 7 CREDITS'), false);

  const bugTpl = fs.readFileSync(path.join(ROOT, '.github/ISSUE_TEMPLATE/bug_report.yml'), 'utf8');
  assert.ok(bugTpl.includes(`"v${pkgVersion}"`), `bug_report.yml must reflect v${pkgVersion}`);
  const manifest = fs.readFileSync(path.join(ROOT, 'installer/setup/app.manifest'), 'utf8');
  assert.ok(manifest.includes(`version="${win4Version}"`), `app.manifest must reflect ${win4Version}`);
  for (const rel of [
    'vendor/omni-viewer/omni-client.js',
    'vendor/thought-translator/thought-client.js',
    'vendor/thought-translator/thought-settings-ui.js',
    'vendor/wallpaper/wallpaper-client.js',
    'vendor/wallpaper/wallpaper-settings-ui.js',
  ]) {
    const firstLine = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/)[0];
    assert.ok(firstLine.includes('Obsidian Prism'), `${rel} header comment must preserve Obsidian Prism attribution`);
    assert.equal(
      /\bv\d+\.\d+\.\d+/.test(firstLine),
      false,
      `${rel} header comment must not hard-lock release version string`
    );
  }
  const changelog = fs.readFileSync(path.join(ROOT, 'CHANGELOG.md'), 'utf8');
  assert.ok(
    changelog.includes(`## [${pkgVersion}]`) &&
      !changelog.includes('## [1.0.8-beta.') &&
      changelog.includes('## [1.0.7]') &&
      !changelog.includes('## [1.0.7-beta.') &&
      changelog.includes('## [1.0.6]') &&
      changelog.includes('## [1.0.5]') &&
      changelog.includes('## [1.0.4]') &&
      changelog.includes('## [1.0.3]') &&
      changelog.includes('## [1.0.2]') &&
      changelog.includes('archive:conversations')
  );
});
