import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const BRIDGE_PATH = path.join(ROOT_DIR, 'pulse-vial-bridge.js');

const bridgeMod = require(BRIDGE_PATH);
const vialCore = require(path.join(ROOT_DIR, 'vial-core.js'));

function createPulseMockEnv({ cascadeId = '11111111-2222-4333-8444-555555555555', externalPulse = false } = {}) {
  const winListeners = new Map();
  const docListeners = new Map();
  const storageData = new Map();
  const rafQueue = new Map();
  let nextRafId = 1;

  function createStyleObj(owner) {
    const props = new Map();
    const syncAttr = () => {
      const css = [...props.entries()].map(([k, v]) => `${k}:${v}`).join(';');
      if (css) owner._attrs.set('style', css);
      else owner._attrs.delete('style');
    };
    return new Proxy(
      {
        setProperty(k, v) {
          props.set(k, String(v));
          syncAttr();
        },
        getPropertyValue(k) {
          return props.get(k) || '';
        },
        removeProperty(k) {
          props.delete(k);
          syncAttr();
        },
      },
      {
        get(target, prop) {
          if (prop in target) return target[prop];
          if (typeof prop === 'string') return props.get(prop) || '';
          return undefined;
        },
        set(target, prop, value) {
          if (typeof prop === 'string') {
            if (value === '' || value == null) props.delete(prop);
            else props.set(prop, String(value));
            syncAttr();
          }
          return true;
        },
      }
    );
  }

  function matchSingleToken(el, token) {
    if (!token || !el._attrs) return false;
    let rest = token.trim();
    if (!rest) return false;
    if (rest.includes('>') || rest.includes(' ')) return false;

    const tagMatch = rest.match(/^[a-zA-Z0-9-]+/);
    if (tagMatch) {
      if (el.tagName !== tagMatch[0].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }

    const idMatches = [...rest.matchAll(/#([a-zA-Z0-9_-]+)/g)];
    for (const m of idMatches) {
      if (el.getAttribute('id') !== m[1]) return false;
    }

    const clsMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
    if (clsMatches.length) {
      const list = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
      for (const m of clsMatches) {
        if (!list.includes(m[1])) return false;
      }
    }

    const attrMatches = [...rest.matchAll(/\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]\s]+)["']?)?\]/g)];
    for (const m of attrMatches) {
      if (!el.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
    }

    return true;
  }

  function matchesSelector(el, selector) {
    return String(selector)
      .split(',')
      .some((part) => {
        const p = part.trim();
        if (p.includes('>')) {
          const segs = p.split(/\s*>\s*/);
          let cur = el;
          for (let i = segs.length - 1; i >= 0; i--) {
            if (!cur || !matchSingleToken(cur, segs[i])) return false;
            cur = cur.parentNode;
          }
          return true;
        }
        return matchSingleToken(el, p);
      });
  }

  function walkTree(rootNode, cb) {
    for (const child of rootNode.children || []) {
      cb(child);
      walkTree(child, cb);
    }
  }

  function createNode(tagName, attrs = {}) {
    const _attrs = new Map();
    const listeners = new Map();
    const el = {
      tagName: String(tagName).toUpperCase(),
      _attrs,
      children: [],
      parentNode: null,
      parentElement: null,
      shadowRoot: null,
      isConnected: true,
      textContent: '',
      hidden: false,
      get id() {
        return _attrs.get('id') || '';
      },
      set id(v) {
        _attrs.set('id', String(v));
      },
      get className() {
        return _attrs.get('class') || '';
      },
      set className(v) {
        _attrs.set('class', String(v));
      },
      get firstChild() {
        return el.children[0] || null;
      },
      get nextSibling() {
        if (!el.parentNode) return null;
        const idx = el.parentNode.children.indexOf(el);
        return idx >= 0 && idx + 1 < el.parentNode.children.length ? el.parentNode.children[idx + 1] : null;
      },
      dataset: new Proxy(
        {},
        {
          get(_, prop) {
            const k = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
            return _attrs.get(k);
          },
          set(_, prop, val) {
            const k = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
            _attrs.set(k, String(val));
            return true;
          },
        }
      ),
      setAttribute(k, v) {
        if (k === 'hidden') el.hidden = true;
        _attrs.set(k, String(v));
      },
      getAttribute(k) {
        return _attrs.has(k) ? _attrs.get(k) : null;
      },
      hasAttribute(k) {
        return _attrs.has(k);
      },
      removeAttribute(k) {
        if (k === 'hidden') el.hidden = false;
        _attrs.delete(k);
      },
      appendChild(child) {
        if (child.parentNode) child.remove();
        child.parentNode = el;
        child.parentElement = el.tagName === '#SHADOW-ROOT' ? null : el;
        child.isConnected = el.isConnected;
        el.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        if (!ref) return el.appendChild(child);
        const idx = el.children.indexOf(ref);
        if (idx < 0) return el.appendChild(child);
        if (child.parentNode) child.remove();
        child.parentNode = el;
        child.parentElement = el.tagName === '#SHADOW-ROOT' ? null : el;
        child.isConnected = el.isConnected;
        el.children.splice(idx, 0, child);
        return child;
      },
      removeChild(child) {
        const idx = el.children.indexOf(child);
        if (idx >= 0) {
          el.children.splice(idx, 1);
          child.parentNode = null;
          child.parentElement = null;
          child.isConnected = false;
        }
        return child;
      },
      remove() {
        if (el.parentNode) el.parentNode.removeChild(el);
      },
      attachShadow({ mode }) {
        const sr = createNode('#shadow-root');
        sr.mode = mode;
        sr.host = el;
        sr.isConnected = el.isConnected;
        el.shadowRoot = sr;
        return sr;
      },
      getElementById(targetId) {
        let hit = null;
        walkTree(el, (n) => {
          if (!hit && n.getAttribute('id') === targetId) hit = n;
        });
        return hit;
      },
      querySelector(sel) {
        return el.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const res = [];
        walkTree(el, (n) => {
          if (matchesSelector(n, sel)) res.push(n);
        });
        return res;
      },
      matches(sel) {
        return matchesSelector(el, sel);
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (cur.matches && cur.matches(sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn);
      },
      dispatchEvent(evt) {
        const e = {
          target: el,
          preventDefault() {},
          stopPropagation() {},
          ...evt,
        };
        for (const fn of [...(listeners.get(e.type) || [])]) fn(e);
      },
      getContext(kind) {
        if (kind !== '2d') return null;
        return {
          save() {},
          restore() {},
          setTransform() {},
          clearRect() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          arcTo() {},
          closePath() {},
          fill() {},
          stroke() {},
          translate() {},
          rotate() {},
          ellipse() {},
          fillRect() {},
          fillText() {},
          drawImage() {},
          createLinearGradient() {
            return { addColorStop() {} };
          },
        };
      },
      getBoundingClientRect() {
        return { left: 0, top: 0, width: Number(_attrs.get('width')) || 96, height: Number(_attrs.get('height')) || 220 };
      },
    };
    el.style = createStyleObj(el);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'text') el.textContent = String(v);
      else el.setAttribute(k, v);
    }
    return el;
  }

  const docRoot = createNode('html');
  const body = createNode('body', { class: 'theme-dark' });
  docRoot.appendChild(body);

  const cascadeWrap = createNode('div', cascadeId ? { 'data-cascade-id': cascadeId } : {});
  body.appendChild(cascadeWrap);

  function buildPulseStatusBar(ext = externalPulse) {
    const barHost = createNode(
      'div',
      ext
        ? { id: 'ag-pulse-status-bar' }
        : {
            id: 'ag-prism-pulse-bar',
            'data-ag-prism-pulse-bar': 'true',
          }
    );
    const sr = barHost.attachShadow({ mode: 'open' });

    const bar = createNode('div', { class: 'bar' });
    const speedChip = createNode('button', { class: 'chip', 'data-card': 'speed' });
    speedChip.appendChild(createNode('svg'));
    speedChip.appendChild(createNode('span', { class: 'rounds dim', id: 'rounds', text: '3r' }));
    speedChip.appendChild(createNode('strong', { id: 'tps', text: '42.0' }));
    speedChip.appendChild(createNode('span', { text: 'tok/s' }));
    const cacheChip = createNode('button', { class: 'chip', 'data-card': 'cache' });
    cacheChip.appendChild(createNode('svg'));
    cacheChip.appendChild(createNode('span', { class: 'cache-total', id: 'cache-total', text: '181.3M tok' }));
    cacheChip.appendChild(createNode('span', { class: 'dim', text: '·' }));
    cacheChip.appendChild(createNode('span', { 'data-i18n': 'cache', text: '缓存命中' }));
    cacheChip.appendChild(createNode('strong', { id: 'cache-rate', text: '86.9%' }));
    const ctxChip = createNode('button', { class: 'chip', 'data-card': 'context' });
    ctxChip.appendChild(createNode('span', { class: 'context-ring', id: 'context-ring' }));
    ctxChip.appendChild(createNode('span', { class: 'context-label', 'data-i18n': 'contextShort', text: 'Ctx' }));
    ctxChip.appendChild(createNode('strong', { id: 'context-percent', text: '46%' }));
    bar.appendChild(speedChip);
    bar.appendChild(cacheChip);
    bar.appendChild(ctxChip);
    sr.appendChild(bar);

    const speedCard = createNode('section', { class: 'card', id: 'speed-card', hidden: '' });
    speedCard.appendChild(createNode('dd', { id: 'ttft', text: '0.92s' }));
    speedCard.appendChild(createNode('dd', { id: 'latest-rate', text: '55.2 tok/s' }));
    sr.appendChild(speedCard);

    const ctxCard = createNode('section', { class: 'card context-card', id: 'context-card' });
    ctxCard.hidden = false;
    ctxCard.style.left = '980px';
    const heading = createNode('div', { class: 'heading' });
    const titleSpan = createNode('span', { text: 'Context window' });
    heading.appendChild(titleSpan);
    ctxCard.appendChild(heading);
    ctxCard.appendChild(createNode('strong', { id: 'context-summary', text: '46% used · 54% left' }));
    ctxCard.appendChild(createNode('p', { id: 'context-tokens', text: '118K / 256K tok' }));
    const track = createNode('div', { class: 'track', id: 'context-track' });
    const fill = createNode('i', { id: 'context-fill' });
    fill.style.width = '46%';
    track.appendChild(fill);
    ctxCard.appendChild(track);
    const dl = createNode('dl');
    dl.appendChild(createNode('dd', { id: 'context-model', text: 'Gemini 4 Carbon High' }));
    ctxCard.appendChild(dl);
    ctxCard.appendChild(createNode('p', { class: 'footnote', id: 'context-note', text: 'Latest request estimate' }));
    sr.appendChild(ctxCard);

    return barHost;
  }

  let pulseHostEl = buildPulseStatusBar();
  cascadeWrap.appendChild(pulseHostEl);

  const doc = {
    hidden: false,
    documentElement: docRoot,
    body,
    createElement: (tag) => createNode(tag),
    getElementById(id) {
      return docRoot.getElementById(id);
    },
    querySelector(sel) {
      return docRoot.querySelector(sel);
    },
    querySelectorAll(sel) {
      return docRoot.querySelectorAll(sel);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    dispatchDocEvent(evt) {
      for (const fn of [...(docListeners.get(evt.type) || [])]) fn(evt);
    },
  };

  const storage = {
    getItem: (k) => (storageData.has(k) ? storageData.get(k) : null),
    setItem: (k, v) => storageData.set(k, String(v)),
    removeItem: (k) => storageData.delete(k),
  };

  let schemeOverride = 'dark';
  const win = {
    document: doc,
    localStorage: storage,
    innerWidth: 1280,
    devicePixelRatio: 1,
    __agPulseRuntimeVersion: 'pulse-runtime-v083-intact',
    __agVialCore: vialCore,
    __agPrismCapsuleSkin: require('../vendor/pulse-dashboard/capsule-skin.js'),
    location: { pathname: `/c/${cascadeId}` },
    setScheme(s) {
      schemeOverride = s;
    },
    getComputedStyle() {
      return {
        colorScheme: schemeOverride || '',
        getPropertyValue: (p) => (p === '--pulse-scheme' ? schemeOverride : ''),
      };
    },
    matchMedia: () => ({ matches: false }),
    requestAnimationFrame(cb) {
      const id = nextRafId++;
      rafQueue.set(id, cb);
      return id;
    },
    cancelAnimationFrame(id) {
      rafQueue.delete(id);
    },
    stepRaf(nowMs) {
      const entries = [...rafQueue.entries()];
      rafQueue.clear();
      for (const [, cb] of entries) cb(nowMs);
      return entries.length;
    },
    getPendingRafCount: () => rafQueue.size,
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    },
    dispatchWindowEvent(evt) {
      for (const fn of [...(winListeners.get(evt.type) || [])]) fn(evt);
    },
  };

  return {
    win,
    doc,
    storage,
    cascadeWrap,
    buildPulseStatusBar,
    getPulseHost: () => pulseHostEl,
    replacePulseHost() {
      pulseHostEl.remove();
      pulseHostEl.isConnected = false;
      pulseHostEl = buildPulseStatusBar();
      cascadeWrap.appendChild(pulseHostEl);
      return pulseHostEl;
    },
  };
}

test('pulse-vial-bridge stays strictly under 36,864 bytes budget, avoids innerHTML, and supports browser UMD + CJS', () => {
  const src = fs.readFileSync(BRIDGE_PATH, 'utf8');
  const byteSize = Buffer.byteLength(src.replace(/\r\n/g, '\n'), 'utf8');
  assert.ok(byteSize < 36864, `Expected < 36864 bytes, got ${byteSize}`);
  assert.equal(src.includes('.innerHTML'), false, 'Bridge must use TrustedHTML-safe DOM creation without innerHTML');

  assert.equal(bridgeMod.STORAGE_KEY, 'agCs.pulseVialMode.v1');
  assert.equal(bridgeMod.HOST_ID, 'ag-prism-pulse-bar');
  assert.equal(typeof bridgeMod.mountPulseVialBridge, 'function');

  const sandbox = { window: {} };
  sandbox.globalThis = sandbox.window;
  vm.runInNewContext(src, sandbox);
  assert.equal(typeof sandbox.window.__agCsPulseVialBridge?.mountPulseVialBridge, 'function');
});

test('peaceful coexistence: skins #ag-prism-pulse-bar with all 8 render IDs while leaving external #ag-pulse-status-bar ShadowRoot untouched', async () => {
  const env = createPulseMockEnv();
  const originalHost = env.getPulseHost();
  const sr = originalHost.shadowRoot;

  // External #ag-pulse-status-bar placed BEFORE Prism's bar in DOM order must be ignored completely by vial bridge
  const extBar = env.doc.createElement('div');
  extBar.id = 'ag-pulse-status-bar';
  extBar.setAttribute('data-ag-pulse-bar', 'true');
  const extSr = extBar.attachShadow({ mode: 'open' });
  const extNativeStyle = env.doc.createElement('style');
  extNativeStyle.textContent = '.ext-card{color:red}';
  extSr.appendChild(extNativeStyle);
  env.cascadeWrap.insertBefore(extBar, originalHost);

  let lastInput = null;
  env.win.agPulseHost = {
    getMetrics: async (input) => {
      lastInput = input;
      return {
        connection: 'live',
        speed: {
          tps: 58.6,
          latestTps: 64.2,
          ttftSeconds: 0.76,
          modelSeconds: 4.2,
          toolSeconds: 1.4,
          rounds: 3,
          context: {
            usedTokens: 133120,
            maxTokens: 256000,
            remainingTokens: 122880,
            usedFraction: 0.52,
            remainingFraction: 0.48,
            model: 'Claude Opus 4.6',
            sampledAt: new Date().toISOString(),
            source: 'rpc',
          },
        },
      };
    },
  };

  const prevDoc = globalThis.document;
  globalThis.document = env.doc;
  let bridge;
  try {
    bridge = bridgeMod.mountPulseVialBridge({
      win: env.win,
      doc: env.doc,
      storage: env.storage,
      vialCore,
      autoPoll: false,
      allowMultiple: true,
    });
    const st = await bridge.sync();

    assert.equal(env.getPulseHost(), originalHost, 'Host #ag-prism-pulse-bar node must not be replaced');
    assert.equal(extSr.querySelector('style[data-ag-cs-pulse-style="1"]'), null, 'External #ag-pulse-status-bar shadowRoot must NEVER be injected with Prism skin');
    assert.equal(extBar.hasAttribute('data-pv-mode'), false, 'External #ag-pulse-status-bar must NEVER receive data-pv-* attributes');
    assert.equal(env.win.__agPulseRuntimeVersion, 'pulse-runtime-v083-intact', 'Runtime version must remain untouched');
    assert.equal(lastInput?.conversationId, '11111111-2222-4333-8444-555555555555', 'Must pass valid conversationId GUID');

    const requiredIds = [
      'context-percent',
      'context-ring',
      'context-summary',
      'context-tokens',
      'context-model',
      'context-note',
      'context-fill',
      'context-track',
    ];
    for (const id of requiredIds) {
      const node = sr.getElementById(id);
      assert.ok(node, `Original #${id} must never be deleted from shadowRoot`);
      node.textContent = node.textContent;
      node.style.setProperty('--test-noop', '1');
    }

    assert.equal(st.attached, true);
    assert.equal(st.mode, 'vial');
    assert.equal(st.vialMounted, true);
    assert.equal(st.camp, 'claude');
    assert.equal(st.critical, false);
    assert.equal(st.streaming, true);
    assert.ok(Math.abs(st.ratios[0] + st.ratios[1] + st.ratios[2] - 0.52) < 1e-6);

    const styleEl = sr.querySelector('style[data-ag-cs-pulse-style="1"]');
    assert.ok(styleEl && styleEl.textContent.includes('#context-track'), 'Must inject smooth CSS hiding style');
    assert.equal(styleEl.textContent.includes('Consolas'), false, 'Must replace legacy Consolas with modern UI sans + tabular-nums');
    assert.ok(styleEl.textContent.includes('rgba(255,255,255,.06)'), 'Rail must use subtle 1px divider');
    assert.ok(styleEl.textContent.includes('box-shadow:none'), 'Vial well must float cleanly without dark pit shadow in dark mode');
    assert.ok(styleEl.textContent.includes('.pv-btn::before') && styleEl.textContent.includes('.card-language'));
    assert.equal(originalHost.style.getPropertyValue('--pv-tint'), '#3186ff');
    assert.equal(st.vialDebug.fallingCount, 0);
    const segColors = [...sr.querySelectorAll('[data-layer-slice]')].map((n) => n.style.getPropertyValue('--sc'));
    assert.deepEqual(segColors, ['#1b49b2', '#3186ff', '#5cc6fc']);
    const card = sr.getElementById('context-card');
    assert.equal(card.getAttribute('data-ag-pulse-vial-mode'), 'vial');
    assert.equal(card.getAttribute('data-ag-pulse-card-width'), '396');
    assert.equal(card.style.getPropertyValue('--pv-cx'), '-108px');

    const toggleBtn = sr.querySelector('[data-ag-pulse-vial-toggle="1"]');
    assert.equal(toggleBtn?.textContent, 'Vial', 'Unset language must default cleanly to English without Chinese leak');
    const canvas = sr.querySelector('canvas[data-vial-canvas="true"]');
    assert.ok(canvas);

    const heading = card.querySelector('.heading');
    heading.dispatchEvent({ type: 'pointerdown', clientX: 200 });
    env.win.dispatchWindowEvent({ type: 'pointermove', clientX: 226 });
    env.win.dispatchWindowEvent({ type: 'pointerup', clientX: 226 });
    const afterDrag = bridge.getDebugState();
    assert.ok(afterDrag.vialDebug.waveEnergy > 0.5);
  } finally {
    bridge?.destroy();
    globalThis.document = prevDoc;
  }
});

test('true 0fps sleep & 0ms wake: pauses requestAnimationFrame when vial.isSettled() === true and wakes immediately on pointer/data/poll activity', async () => {
  const env = createPulseMockEnv();
  // 静态非流式快照（sampledAt 为旧时间戳，latestTps = 0 => streaming = false）
  env.win.agPulseHost = {
    getMetrics: async () => ({
      connection: 'live',
      speed: {
        tps: 44.0,
        latestTps: 0,
        ttftSeconds: 0.55,
        rounds: 2,
        context: {
          usedTokens: 128000,
          maxTokens: 512000,
          usedFraction: 0.25,
          model: 'Gemini 4 Carbon',
          sampledAt: '2020-01-01T00:00:00Z',
        },
      },
    }),
  };

  const prevDoc = globalThis.document;
  delete globalThis.document;
  let bridge;
  try {
    bridge = bridgeMod.mountPulseVialBridge({
      win: env.win,
      doc: env.doc,
      storage: env.storage,
      vialCore,
      autoPoll: true,
      pollIntervalMs: 1200,
      allowMultiple: true,
    });
    await bridge.sync();

    // 初始入场未满 1.1s，rAF 活跃运行
    assert.equal(bridge.getDebugState().rafActive, true, 'rAF must run during initial entry convergence');

    // 推进帧跨过 1.1s 静止收敛窗口（每次 +45ms，跑 35 帧 = 1.57s）
    let tNow = 1000;
    for (let i = 0; i < 40 && env.win.getPendingRafCount() > 0; i++) {
      tNow += 45;
      env.win.stepRaf(tNow);
    }

    const slept = bridge.getDebugState();
    assert.equal(slept.vialSettled, true, 'Vial must settle once calm and >=1.1s');
    assert.equal(slept.rafActive, false, 'tickR must stop scheduling rAF (0fps true sleep!)');
    assert.equal(env.win.getPendingRafCount(), 0, 'Pending rAF queue must be completely empty (0fps)');

    // 鼠标划入卡片 -> 0ms 立即唤醒 tickR！
    const card = env.getPulseHost().shadowRoot.getElementById('context-card');
    card.dispatchEvent({ type: 'pointerenter' });
    assert.equal(bridge.getDebugState().rafActive, true, 'Pointer enter on card must wake tickR in 0ms');

    // 验证卡片关闭且无活动时轮询自动拉长至 3000ms，且 document.hidden / telemetry="off" 时 100% 挂起
    card.hidden = true;
    env.win.__agPulseExternalBridge({ event: 'card' });
    assert.equal(bridge.getDebugState().rafActive, false, 'Closing card must immediately stop rAF');
    assert.equal(bridge.getDebugState().pollIntervalMs, 3000, 'Closed idle card must stretch poll interval to 3000ms');

    env.doc.hidden = true;
    env.doc.dispatchDocEvent({ type: 'visibilitychange' });
    assert.equal(bridge.getDebugState().pollSuspended, true, 'document.hidden must suspend background polling completely');
    assert.equal(bridge.getDebugState().pollIntervalMs, 0);

    env.doc.hidden = false;
    env.doc.documentElement.setAttribute('data-ag-cs-telemetry', 'off');
    await bridge.sync();
    assert.equal(bridge.getDebugState().pollSuspended, true, 'data-ag-cs-telemetry="off" must suspend polling & rAF');
  } finally {
    bridge?.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('dual daylight presets: syncs data-ag-cs-light-preset="crystal|alabaster" to ShadowHost with #FFFFFF card & recessed porcelain/linen well', async () => {
  const env = createPulseMockEnv();
  const observerRecords = [];
  env.win.MutationObserver = class {
    constructor(cb) {
      this.cb = cb;
      observerRecords.push(this);
    }
    observe() {}
    disconnect() {}
  };

  env.win.setScheme('light');
  env.doc.body.className = 'theme-light';
  const host = env.getPulseHost();
  const sr = host.shadowRoot;

  const prevDoc = globalThis.document;
  delete globalThis.document;
  const bridge = bridgeMod.mountPulseVialBridge({
    win: env.win,
    doc: env.doc,
    storage: env.storage,
    vialCore,
    autoPoll: false,
    allowMultiple: true,
  });

  try {
    await bridge.sync();
    const css = sr.querySelector('style[data-ag-cs-pulse-style="1"]')?.textContent || '';
    assert.equal(css.includes('undefined'), false, 'Macro expansion must not emit undefined');
    assert.equal(css.includes('$'), false, 'All $ macros must be fully expanded');

    // 默认浅色预设为 crystal，纯白 #FFFFFF 底色 + 浅色模式试管容器无框通透（对齐深色模式，0 浅蓝/亚麻外框底衬）+ 刻度 rgba(30,41,59,.62)
    assert.equal(host.getAttribute('data-pv-light'), '1');
    assert.equal(host.getAttribute('data-pv-preset'), 'crystal');
    assert.ok(css.includes('--c:#FFFFFF'), 'Light mode card must use crisp pure white #FFFFFF background');
    assert.ok(css.includes('.pv-well{width:100%;padding:2px 0;background:0 0;border:0;box-shadow:none;'), 'Base .pv-well must stay transparent and frameless');
    assert.equal(css.includes(':host([data-pv-light="1"]) .pv-well'), false, 'Light mode .pv-well must not wrap vial in a tinted rounded card box');
    assert.equal(css.includes('#EEF3FA'), false, 'Daylight Crystal .pv-well must not paint #EEF3FA outer box');
    assert.equal(css.includes('#F2EFE7'), false, 'Warm Alabaster .pv-well must not paint #F2EFE7 outer box');
    assert.ok(
      css.includes(':host(:not([data-pv-light="1"])) #context-card[data-has-quota="1"] .pv-well{background:#ffffff06;'),
      'Dark mode .pv-well quota styling must remain completely untouched'
    );
    assert.ok(css.includes('rgba(30,41,59,.62)'), 'Light mode telemetry/scale text must use crisp slate rgba(30,41,59,.62)');

    // 切换至 alabaster 暖白画册
    env.doc.documentElement.setAttribute('data-ag-cs-light-preset', 'alabaster');
    for (const rec of observerRecords) rec.cb([]);
    assert.equal(host.getAttribute('data-pv-preset'), 'alabaster');
    assert.equal(bridge.getDebugState().lightPreset, 'alabaster');

    // 切回 crystal
    env.doc.documentElement.setAttribute('data-ag-cs-light-preset', 'crystal');
    for (const rec of observerRecords) rec.cb([]);
    assert.equal(host.getAttribute('data-pv-preset'), 'crystal');

    bridge.destroy();
    assert.equal(host.hasAttribute('data-pv-preset'), false, 'destroy() must remove data-pv-preset cleanly');
  } finally {
    bridge.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('dual-mode toggle, DOM fallback, __agPulseExternalBridge hook, borderless stream, and cryo-lens motion tiers remain 100% intact', async () => {
  const env = createPulseMockEnv();
  const observerRecords = [];
  env.win.MutationObserver = class {
    constructor(cb) {
      this.cb = cb;
      observerRecords.push(this);
    }
    observe() {}
    disconnect() {}
  };
  let prevCalled = 0;
  const priorHook = () => {
    prevCalled++;
  };
  env.win.__agPulseExternalBridge = priorHook;

  const host = env.getPulseHost();
  const sr = host.shadowRoot;
  sr.getElementById('context-percent').textContent = '88%';
  sr.getElementById('context-model').textContent = 'Gemini 4 Carbon High';

  const prevDoc = globalThis.document;
  delete globalThis.document;
  const bridge = bridgeMod.mountPulseVialBridge({
    win: env.win,
    doc: env.doc,
    storage: env.storage,
    vialCore,
    autoPoll: false,
    allowMultiple: true,
  });

  try {
    const stCrit = await bridge.sync();
    assert.equal(stCrit.critical, true);
    assert.equal(stCrit.maxTokens, 512000);

    const css = sr.querySelector('style[data-ag-cs-pulse-style="1"]')?.textContent || '';
    assert.ok(css.includes('background:transparent!important'));
    assert.ok(css.includes(':host(:not(.icons-only))'));
    assert.ok(css.includes('transform-origin:calc(100% - 28px) 0%'));
    assert.ok(css.includes(':host([data-pv-motion="subtle"])'));
    assert.ok(css.includes(':host([data-pv-motion="off"])'));

    for (const tier of ['subtle', 'off', 'standard', 'ultra']) {
      env.doc.documentElement.setAttribute('data-ag-cs-motion', tier);
      for (const rec of observerRecords) rec.cb([]);
      assert.equal(host.getAttribute('data-pv-motion'), tier);
    }

    const toggleBtn = sr.querySelector('[data-ag-pulse-vial-toggle="1"]');
    toggleBtn.dispatchEvent({ type: 'click' });
    assert.equal(env.storage.getItem('agCs.pulseVialMode.v1'), 'bar');
    assert.equal(sr.querySelector('canvas[data-vial-canvas="true"]'), null);

    env.win.__agPulseExternalBridge({
      event: 'render',
      data: {
        speed: {
          tps: 72.4,
          latestTps: 80.1,
          ttftSeconds: 0.61,
          context: { usedTokens: 192000, maxTokens: 256000, usedFraction: 0.75, model: 'Claude Sonnet 4.6', sampledAt: new Date().toISOString() },
        },
      },
    });
    assert.equal(prevCalled, 1);
    assert.equal(bridge.getDebugState().camp, 'claude');

    bridge.destroy();
    assert.equal(env.win.__agPulseExternalBridge, priorHook);
    assert.equal(sr.querySelector('[data-ag-cs-pulse-style="1"]'), null);
    assert.equal(host.hasAttribute('data-pv-mode'), false);
  } finally {
    bridge.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('cross-closure hot re-injection idempotence: purges legacy legacy-style orphan nodes and hands off __agCsPulseBridgeInst cleanly without duplicating .pv-btn', async () => {
  const env = createPulseMockEnv();
  const host = env.getPulseHost();
  const sr = host.shadowRoot;
  const card = sr.getElementById('context-card');
  const heading = card.querySelector('.heading');

  // 1. 模拟旧版 legacy-style 遗留在 shadowRoot 里的孤儿 style、.pv-btn 与 .pv-rail（无当前闭包句柄）
  const legacyStyle = env.doc.createElement('style');
  legacyStyle.setAttribute('data-ag-cs-pulse-style', '1');
  sr.appendChild(legacyStyle);
  const legacyBtn = env.doc.createElement('button');
  legacyBtn.className = 'pv-btn';
  legacyBtn.setAttribute('data-ag-pulse-vial-toggle', '1');
  legacyBtn.setAttribute('data-ag-cs-pulse-injected', '1');
  heading.appendChild(legacyBtn);
  const legacyRail = env.doc.createElement('aside');
  legacyRail.className = 'pv-rail';
  legacyRail.setAttribute('data-ag-cs-pulse-injected', '1');
  card.insertBefore(legacyRail, card.firstChild);

  const src = fs.readFileSync(BRIDGE_PATH, 'utf8');
  const sandbox = {
    window: env.win,
    globalThis: env.win,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    Number,
  };

  const prevDoc = globalThis.document;
  delete globalThis.document;
  let lastInst = null;
  try {
    // 2. 连续 3 次在全新 IIFE 闭包中重跑脚本并挂载单例（模拟真机热更新 / 多次注入）
    for (let run = 0; run < 3; run++) {
      vm.runInNewContext(src, sandbox);
      lastInst = env.win.__agCsPulseVialBridge.mountPulseVialBridge({
        win: env.win,
        doc: env.doc,
        storage: env.storage,
        vialCore,
        autoPoll: false,
      });
      await lastInst.sync();

      assert.equal(sr.querySelectorAll('.pv-btn').length, 1, `Run #${run + 1}: .pv-btn count must be strictly 1`);
      assert.equal(sr.querySelectorAll('style[data-ag-cs-pulse-style="1"]').length, 1, `Run #${run + 1}: style count must be strictly 1`);
      assert.equal(sr.querySelectorAll('.pv-rail').length, 1, `Run #${run + 1}: .pv-rail count must be strictly 1`);
      assert.equal(sr.querySelectorAll('.pv-cb').length, 1, `Run #${run + 1}: .pv-cb count must be strictly 1`);
      assert.equal(sr.querySelectorAll('.pv-bw').length, 1, `Run #${run + 1}: .pv-bw count must be strictly 1`);
      assert.equal(env.win.__agCsPulseBridgeInst, lastInst, 'Singleton handle must point to latest instance');
    }

    lastInst.destroy();
    assert.equal(env.win.__agCsPulseBridgeInst, undefined, 'destroy() must clear __agCsPulseBridgeInst reference');
    assert.equal(sr.querySelectorAll('.pv-btn').length, 0);
  } finally {
    lastInst?.destroy?.();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('v1.0.1 interactive slice hover, >=80% /compact button, 5h+weekly quota forecast, sibling pool switcher, Swarm split & #five-quota-section yield', async () => {
  const env = createPulseMockEnv();
  const host = env.getPulseHost();
  const sr = host.shadowRoot;
  const composerInput = env.doc.createElement('textarea');
  env.doc.body.appendChild(composerInput);

  const nowMs = Date.now();
  const capturedInputs = [];
  env.win.agPulseHost = {
    getMetrics: async (input) => {
      capturedInputs.push(input);
      return {
        connection: 'live',
        speed: {
          tps: 62.5,
          latestTps: 0,
          ttftSeconds: 0.48,
          rounds: 5,
          modelSeconds: 6.0,
          toolSeconds: 3.0,
          taskUsage: {
            subagents: 3,
            own: { totalTokens: 140000 },
            delegated: { totalTokens: 85000 },
            total: { totalTokens: 225000 },
          },
          context: {
            usedTokens: 430080,
            maxTokens: 512000,
            usedFraction: 0.84,
            model: 'Gemini 4 Carbon (High)',
            sampledAt: '2020-01-01T00:00:00Z',
          },
        },
        groups: [
          {
            id: 'gemini',
            name: 'Gemini',
            windows: {
              '5h': { available: true, id: 'gemini-5h', remaining: 0.65, resetAt: new Date(nowMs + 2 * 3600 * 1000).toISOString() },
              weekly: { available: true, id: 'gemini-weekly', remaining: 0.80, resetAt: new Date(nowMs + 4 * 86400 * 1000).toISOString() },
            },
          },
          {
            id: 'claude',
            name: 'Claude / GPT',
            windows: {
              '5h': { available: false },
              weekly: { available: true, id: 'claude-weekly', remaining: 0.25, resetAt: new Date(nowMs + 5 * 86400 * 1000).toISOString() },
            },
          },
        ],
      };
    },
  };

  const prevDoc = globalThis.document;
  delete globalThis.document;
  const bridge = bridgeMod.mountPulseVialBridge({
    win: env.win,
    doc: env.doc,
    storage: env.storage,
    vialCore,
    autoPoll: false,
    allowMultiple: true,
  });

  try {
    await bridge.sync();

    // 1. Must NEVER pass usageSync: true in background/popover getMetrics calls
    for (const inp of capturedInputs) {
      assert.equal(Boolean(inp?.usageSync), false, 'getMetrics call must never request blocking usageSync: true');
    }

    // 2. High water >= 80% exposes /compact button and fills composer on click
    const compactBtn = sr.querySelector('[data-ag-pulse-compact="1"]');
    assert.ok(compactBtn && compactBtn.hidden === false, '/compact button must be visible when fill >= 80%');
    compactBtn.dispatchEvent({ type: 'click' });
    assert.equal(composerInput.value, '/compact');

    // 3. Hovering .pv-seg updates hoveredSlice (0/1/2) & telemetry readout, and resets on pointerleave (default en without Chinese leak)
    const segs = sr.querySelectorAll('[data-layer-slice]');
    assert.equal(segs.length, 3);
    segs[2].dispatchEvent({ type: 'pointerenter' });
    assert.equal(bridge.getDebugState().hoveredSlice, 2);
    assert.match(sr.querySelector('[data-ag-pulse-telemetry="1"]').textContent, /Tool Output/);
    segs[2].dispatchEvent({ type: 'pointerleave' });
    assert.equal(bridge.getDebugState().hoveredSlice, -1);
    assert.match(sr.querySelector('[data-ag-pulse-telemetry="1"]').textContent, /TTFT/);

    // 4. Lower-half quota panel (#256): 100% true remaining solid bars (zero zebra hatch), health-tier badge (>35% ok, <=35% tight, <=15% low), sibling switcher, and pill Swarm tag
    const qtSec = sr.querySelector('[data-ag-pulse-quotas="1"]');
    assert.ok(qtSec && qtSec.hidden === false, 'Quota section must render when external #five-quota-section is absent');
    assert.equal(sr.querySelector('[data-ag-pulse-quota-title="1"]').textContent, 'Gemini');
    assert.equal(sr.querySelector('[data-ag-pulse-pace="1"]').getAttribute('data-pace'), 'ok', '>35% remaining must show calm ok badge, never anxious exhaust badge');
    assert.equal(qtSec.querySelectorAll('.pv-qrow').length, 2, 'Gemini group has both 5h and weekly windows');
    assert.equal(qtSec.querySelectorAll('.pv-qf, [data-ag-pulse-forecast]').length, 0, 'Zebra forecast hatch elements must be completely eliminated');
    assert.equal(qtSec.querySelector('[data-ag-pulse-quota-fill="5h"]')?.style?.width, '65.0%', '5h solid bar must reflect 100% true remaining quota (65.0%)');
    assert.equal(qtSec.querySelector('[data-ag-pulse-quota-fill="weekly"]')?.style?.width, '80.0%', 'Weekly solid bar must reflect 100% true remaining quota (80.0%)');
    const taskSplit = sr.querySelector('[data-ag-pulse-qtask="1"]');
    assert.equal(taskSplit.hidden, false);
    assert.match(taskSplit.textContent, /Swarm\/Sub\(3\)/);

    // Click sibling Claude / GPT pill (remaining: 0.25 <= 0.35) -> switches to Claude weekly window & amber 'tight' health tier (25.0% solid bar)
    const qTabs = sr.querySelectorAll('[data-ag-pulse-qgroup]');
    assert.equal(qTabs.length, 2);
    qTabs[1].dispatchEvent({ type: 'click' });
    assert.equal(sr.querySelector('[data-ag-pulse-quota-title="1"]').textContent, 'Claude / GPT');
    assert.equal(qtSec.querySelectorAll('.pv-qrow').length, 1, 'Claude group renders only its weekly window');
    assert.equal(sr.querySelector('[data-ag-pulse-pace="1"]').getAttribute('data-pace'), 'tight');
    assert.equal(qtSec.querySelector('[data-ag-pulse-quota-fill="weekly"]')?.style?.width, '25.0%');
    assert.equal(qtSec.querySelector('.pv-qrow')?.getAttribute('data-warn'), '1');

    // 5. If external antigravity-pulse v0.9.1 already rendered #five-quota-section, yield to avoid duplicate quota bars
    const extQuota = env.doc.createElement('section');
    extQuota.id = 'five-quota-section';
    sr.getElementById('context-card').appendChild(extQuota);
    await bridge.sync();
    assert.equal(qtSec.hidden, true, 'Must auto-hide .pv-qt when external #five-quota-section is present');
  } finally {
    bridge.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('v0.9.1 live compatibility: [data-ag-pulse-bar="true"][data-scope="main"] host, .context-hero 2-row grid, .quota-details yield, 30 --pulse-* overrides, nested #usage-dashboard ShadowRoot UD_CSS, and data-layout="blocked" guard', async () => {
  const env = createPulseMockEnv();
  const observerRecords = [];
  env.win.MutationObserver = class {
    constructor(cb) {
      this.cb = cb;
      observerRecords.push(this);
    }
    observe() {}
    disconnect() {}
  };

  // Replace default Prism bar with [data-ag-prism-pulse-bar="true"][data-scope="main"] host while verifying external [data-ag-pulse-bar="true"] is skipped
  const legacyHost = env.getPulseHost();
  legacyHost.remove();
  legacyHost.isConnected = false;

  const v9Host = env.doc.createElement('div');
  v9Host.setAttribute('data-ag-prism-pulse-bar', 'true');
  v9Host.setAttribute('data-scope', 'main');
  v9Host.setAttribute('data-pulse-theme', 'dark');
  const sr = v9Host.attachShadow({ mode: 'open' });

  const bar = env.doc.createElement('div');
  bar.className = 'bar';
  const ctxChip = env.doc.createElement('button');
  ctxChip.className = 'chip';
  ctxChip.setAttribute('data-card', 'context');
  const ctxRing = env.doc.createElement('span');
  ctxRing.id = 'context-ring';
  const ctxPct = env.doc.createElement('strong');
  ctxPct.id = 'context-percent';
  ctxPct.textContent = '62%';
  ctxChip.appendChild(ctxRing);
  ctxChip.appendChild(ctxPct);
  bar.appendChild(ctxChip);
  sr.appendChild(bar);

  const card = env.doc.createElement('section');
  card.className = 'card context-card';
  card.id = 'context-card';
  card.hidden = false;
  const hero = env.doc.createElement('div');
  hero.className = 'heading context-hero';
  const heroLabel = env.doc.createElement('span');
  heroLabel.className = 'hero-label';
  heroLabel.textContent = '上下文窗口';
  const heroModel = env.doc.createElement('span');
  heroModel.id = 'context-model';
  heroModel.textContent = 'Gemini 4 Carbon (High)';
  hero.appendChild(heroLabel);
  hero.appendChild(heroModel);
  card.appendChild(hero);

  const track = env.doc.createElement('div');
  track.className = 'track';
  track.id = 'context-track';
  const fill = env.doc.createElement('i');
  fill.id = 'context-fill';
  fill.style.width = '62%';
  track.appendChild(fill);
  card.appendChild(track);

  // v0.9.1 native .quota-details without legacy #five-quota-section ID
  const quotaDetails = env.doc.createElement('div');
  quotaDetails.className = 'quota-details';
  card.appendChild(quotaDetails);

  const usageEntry = env.doc.createElement('div');
  usageEntry.id = 'usage-entry';
  card.appendChild(usageEntry);
  sr.appendChild(card);

  // v0.9.1 <dialog id="usage-dashboard"> with nested shell ShadowRoot (usage-ui.cjs#L5-8)
  const usageDialog = env.doc.createElement('dialog');
  usageDialog.id = 'usage-dashboard';
  const usageShell = env.doc.createElement('div');
  const usageInnerSr = usageShell.attachShadow({ mode: 'open' });
  usageDialog.appendChild(usageShell);
  sr.appendChild(usageDialog);

  const updateDialog = env.doc.createElement('dialog');
  updateDialog.id = 'plugin-update-dialog';
  sr.appendChild(updateDialog);

  env.cascadeWrap.appendChild(v9Host);

  env.win.agPulseHost = {
    getMetrics: async () => ({
      connection: 'live',
      speed: {
        tps: 51.4,
        latestTps: 0,
        ttftSeconds: 0.62,
        rounds: 4,
        context: {
          usedTokens: 158720,
          maxTokens: 256000,
          usedFraction: 0.62,
          model: 'Gemini 4 Carbon (High)',
          sampledAt: '2020-01-01T00:00:00Z',
        },
      },
      groups: [
        {
          id: 'gemini',
          name: 'Gemini',
          windows: { '5h': { available: true, remaining: 0.72, resetAt: new Date(Date.now() + 3600e3).toISOString() } },
        },
      ],
    }),
  };

  const prevDoc = globalThis.document;
  delete globalThis.document;
  const bridge = bridgeMod.mountPulseVialBridge({
    win: env.win,
    doc: env.doc,
    storage: env.storage,
    vialCore,
    autoPoll: false,
    allowMultiple: true,
  });

  try {
    const st = await bridge.sync();
    assert.equal(st.attached, true);
    assert.equal(card.getAttribute('data-ag-pulse-card-width'), '396');
    assert.ok(hero.querySelector('.pv-acts'), '.pv-acts must mount inside .heading.context-hero');

    // .quota-details presence must suppress Prism fallback .pv-qt
    const pvQt = sr.querySelector('[data-ag-pulse-quotas="1"]');
    assert.equal(pvQt?.hidden, true, '.pv-qt must yield when v0.9.1 .quota-details exists');

    // Main stylesheet checks: 30 --pulse-* overrides, 2-row grid, blocked guard, dialogs
    const mainCss = sr.querySelector('style[data-ag-cs-pulse-style="1"]')?.textContent || '';
    assert.equal(mainCss.includes('undefined'), false);
    assert.equal(mainCss.includes('$'), false);
    assert.equal(mainCss.includes('?'), false);
    for (const token of [
      '--pulse-page:var(--pg)!important',
      '--pulse-background:var(--bg)!important',
      '--pulse-card:var(--cd)!important',
      '--pulse-border:var(--b)!important',
      '--pulse-font-mono:var(--mo)!important',
      '#context-card>.heading.context-hero{display:grid!important',
      ':host([data-layout="blocked"])',
      '#usage-dashboard',
      '#plugin-update-dialog',
    ]) {
      assert.ok(mainCss.includes(token), `Main CSS must contain ${token}`);
    }

    // Nested #usage-dashboard ShadowRoot UD_CSS check
    const udStyle = usageInnerSr.querySelector('style[data-ag-cs-pulse-style="1"]');
    assert.ok(udStyle, 'Must inject UD_CSS into #usage-dashboard nested firstElementChild.shadowRoot');
    assert.equal(udStyle.textContent.includes('undefined'), false);
    assert.equal(udStyle.textContent.includes('$'), false);
    assert.equal(udStyle.textContent.includes('?'), false);
    assert.ok(udStyle.textContent.includes('.metric{') && udStyle.textContent.includes('.heat-wrap'));

    // Live sync of palette="warm", accent="mono", corners="soft"
    env.doc.documentElement.setAttribute('data-ag-cs-palette', 'warm');
    env.doc.documentElement.setAttribute('data-ag-cs-accent', 'mono');
    env.doc.documentElement.setAttribute('data-ag-cs-corners', 'soft');
    for (const rec of observerRecords) rec.cb([]);
    assert.equal(v9Host.getAttribute('data-pv-pal'), 'warm');
    assert.equal(v9Host.getAttribute('data-pv-accent'), 'mono');
    assert.equal(v9Host.getAttribute('data-pv-corners'), 'soft');
    assert.equal(v9Host.style.getPropertyValue('--ac'), '#94a3b8');

    // Route safety guard: data-layout="blocked" treats card as closed & sleeps rAF at 0fps
    v9Host.setAttribute('data-layout', 'blocked');
    for (const rec of observerRecords) rec.cb([]);
    assert.equal(bridge.getDebugState().cardOpen, false);
    assert.equal(bridge.getDebugState().rafActive, false);

    // Clean teardown removes nested UD_CSS as well
    bridge.destroy();
    assert.equal(usageInnerSr.querySelector('style[data-ag-cs-pulse-style="1"]'), null);
  } finally {
    bridge.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('OP-5.2 / HS-8.3 / UX-9 & <36,864B gate: light+warm alabaster alignment, targetFps=60 rAF throttling, and live 8-language switching', async () => {
  const rawSrc = fs.readFileSync(BRIDGE_PATH, 'utf8');
  assert.equal(rawSrc.includes('\r'), false, 'pulse-vial-bridge.js must use LF line endings');
  assert.ok(Buffer.byteLength(rawSrc, 'utf8') < 36864, `pulse-vial-bridge.js must stay < 36,864B, got ${Buffer.byteLength(rawSrc, 'utf8')}`);
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(rawSrc), false, 'Zero innerHTML allowed');

  const env = createPulseMockEnv();
  const observerRecords = [];
  env.win.MutationObserver = class {
    constructor(cb) {
      this.cb = cb;
      observerRecords.push(this);
    }
    observe() {}
    disconnect() {}
  };

  env.win.setScheme('light');
  env.doc.body.className = 'theme-light';
  const host = env.getPulseHost();
  const sr = host.shadowRoot;

  let stepCalls = 0;
  const mockVialCore = {
    mountPhysicalWaterVial() {
      return {
        step() {
          stepCalls++;
        },
        isSettled() {
          return false;
        },
        wake() {},
        impulse() {},
        dispose() {},
        getDebugState() {
          return { rendererMode: '2d' };
        },
      };
    },
  };

  env.win.agPulseHost = {
    getMetrics: async () => ({
      connection: 'live',
      speed: {
        tps: 48.0,
        latestTps: 50.0,
        ttftSeconds: 0.4,
        rounds: 3,
        taskUsage: {
          subagents: 3,
          own: { totalTokens: 60000 },
          delegated: { totalTokens: 40000 },
          total: { totalTokens: 100000 },
        },
        context: {
          usedTokens: 220000,
          maxTokens: 256000,
          usedFraction: 0.86,
          model: 'Gemini 4 Carbon',
          sampledAt: new Date().toISOString(),
        },
      },
      groups: [
        {
          id: 'gemini',
          name: 'Gemini',
          windows: { '5h': { available: true, remaining: 0.75, resetAt: new Date(Date.now() + 7200e3).toISOString() } },
        },
      ],
    }),
  };

  const prevDoc = globalThis.document;
  delete globalThis.document;
  const bridge = bridgeMod.mountPulseVialBridge({
    win: env.win,
    doc: env.doc,
    storage: env.storage,
    vialCore: mockVialCore,
    autoPoll: false,
    allowMultiple: true,
  });

  try {
    await bridge.sync();

    // 1. OP-5.2: Light mode + palette="warm" automatically aligns data-pv-preset="alabaster" (#F2EFE7 warm well)
    assert.equal(host.getAttribute('data-pv-preset'), 'crystal');
    env.doc.documentElement.setAttribute('data-ag-cs-palette', 'warm');
    for (const rec of observerRecords) rec.cb([]);
    assert.equal(host.getAttribute('data-pv-preset'), 'alabaster');
    assert.equal(bridge.getDebugState().lightPreset, 'alabaster');

    // 2. UX-9: Unset/auto defaults cleanly to English (zero Chinese leak), plus live 8-language switching & yue->zh-CN migration
    const toggleBtn = sr.querySelector('[data-ag-pulse-vial-toggle="1"]');
    const segs = sr.querySelectorAll('[data-layer-slice]');
    const taskSplit = sr.querySelector('[data-ag-pulse-qtask="1"]');
    assert.equal(toggleBtn.textContent, 'Vial', 'Unset language must default to English without Chinese leak');
    env.doc.documentElement.setAttribute('data-ag-cs-lang', 'auto');
    for (const rec of observerRecords) rec.cb([]);
    assert.equal(toggleBtn.textContent, 'Vial', 'auto without Chinese navigator.language must stay clean English');

    for (const [langAttr, expToggle, expSplitRe, expToolRe] of [
      ['zh-CN', '实体试管', /主会话 .* Swarm\/子代理\(3\)/, /工具输出/],
      ['yue', '实体试管', /主会话 .* Swarm\/子代理\(3\)/, /工具输出/],
      ['zh-TW', '實體試管', /主會話 .* Swarm\/子代理\(3\)/, /工具輸出/],
      ['zh-HK', '實體試管', /主會話 .* Swarm\/子代理\(3\)/, /工具輸出/],
      ['en', 'Vial', /Main .* Swarm\/Sub\(3\)/, /Tool Output/],
      ['ja', '試験管', /メイン .* Swarm\/サブ\(3\)/, /ツール出力/],
      ['ko', '시험관', /메인 .* Swarm\/서브\(3\)/, /도구 출력/],
      ['es', 'Tubo', /Principal .* Swarm\/Sub\(3\)/, /Salida/],
      ['fr', 'Fiole', /Principal .* Swarm\/Sous\(3\)/, /Outils/],
      ['de', 'Gefäß', /Haupt .* Swarm\/Sub\(3\)/, /Ausgabe/],
      ['tr', 'Tüp', /Ana .* Swarm\/Alt\(3\)/, /Araç Çıktısı/],
      ['tr-TR', 'Tüp', /Ana .* Swarm\/Alt\(3\)/, /Araç Çıktısı/],
    ]) {
      env.doc.documentElement.setAttribute('data-ag-cs-lang', langAttr);
      for (const rec of observerRecords) rec.cb([]);
      assert.equal(toggleBtn.textContent, expToggle, `Toggle label mismatch for ${langAttr}`);
      assert.match(taskSplit.textContent, expSplitRe, `Task split mismatch for ${langAttr}`);
      segs[2].dispatchEvent({ type: 'pointerenter' });
      assert.match(sr.querySelector('[data-ag-pulse-telemetry="1"]').textContent, expToolRe, `Telemetry hover mismatch for ${langAttr}`);
      segs[2].dispatchEvent({ type: 'pointerleave' });
    }

    // 3. HS-8.3: targetFps="60" throttles 180Hz (5ms) rAF callbacks to ~60Hz (>=15.2ms)
    env.doc.documentElement.setAttribute('data-ag-cs-target-fps', '60');
    for (const rec of observerRecords) rec.cb([]);
    assert.equal(bridge.getDebugState().targetFps, '60');

    // First frame at t=1000 executes and anchors t0=1000
    env.win.stepRaf(1000);
    const baseSteps = stepCalls;
    // Next two 180Hz ticks (+5ms, +10ms) must be skipped by throttle (<15.2ms)
    env.win.stepRaf(1005);
    env.win.stepRaf(1010);
    assert.equal(stepCalls, baseSteps, '5ms/10ms rAF ticks must be throttled when targetFps="60"');
    // At t=1016 (+16ms >= 15.2ms), frame executes cleanly
    env.win.stepRaf(1016);
    assert.equal(stepCalls, baseSteps + 1, '16ms tick must execute step cleanly under targetFps="60"');

    // 4. #256 & UX-B4: Zero zebra stripes, zero .pv-qf tick line, hidden #context-note boilerplate, no dashed .pv-qtask border, and /compact double-click safety
    const styleTxt = sr.querySelector('style[data-ag-cs-pulse-style="1"]')?.textContent || '';
    assert.equal(styleTxt.includes('repeating-linear-gradient'), false, 'Zebra hatch stripes must be 100% eliminated');
    assert.equal(styleTxt.includes('.pv-qf'), false, 'Forecast tick line must be 100% eliminated');
    assert.ok(styleTxt.includes('#context-card[data-ag-pulse-vial-mode] :is(#context-track,#context-note)'), 'Meaningless #context-note tail must be hidden');
    assert.equal(styleTxt.includes('dl.stats-grid>.span-row,.pv-qtask'), false, 'Harsh dashed line above .pv-qtask must be removed');
    const cmpBtn = sr.querySelector('[data-ag-pulse-compact="1"]');
    cmpBtn.dispatchEvent({ type: 'click' });
    cmpBtn.dispatchEvent({ type: 'click' });
  } finally {
    bridge.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('#209 live resilience: 1800ms agPulseHost timeout fallback to __agPrismMetricsBridge, unstuck "—" quota rescue, 96x220 non-zero canvas lock & hidden-host skip', async () => {
  const env = createPulseMockEnv({ externalPulse: true });
  // Create a hidden external bar FIRST in DOM order to verify fH() skips hidden/blocked bars and binds visible fallback bar!
  const hiddenExt = env.getPulseHost();
  hiddenExt.setAttribute('data-ag-prism-hidden', '1');
  hiddenExt.style.display = 'none';

  const visibleFallback = env.doc.createElement('div');
  visibleFallback.id = 'ag-prism-pulse-bar';
  visibleFallback.setAttribute('data-ag-prism-fallback', '1');
  visibleFallback.setAttribute('data-ag-prism-pulse-bar', 'true');
  const sr = visibleFallback.attachShadow({ mode: 'open' });

  const bar = env.doc.createElement('div');
  bar.className = 'bar';
  const ctxChip = env.doc.createElement('button');
  ctxChip.className = 'chip';
  ctxChip.setAttribute('data-card', 'context');
  const ctxPct = env.doc.createElement('strong');
  ctxPct.id = 'context-percent';
  ctxPct.textContent = '10%';
  ctxChip.appendChild(ctxPct);
  bar.appendChild(ctxChip);
  sr.appendChild(bar);

  const card = env.doc.createElement('section');
  card.className = 'card context-card';
  card.id = 'context-card';
  card.hidden = false;
  const heading = env.doc.createElement('div');
  heading.className = 'heading';
  card.appendChild(heading);
  const track = env.doc.createElement('div');
  track.id = 'context-track';
  card.appendChild(track);

  // Simulate external empty/stuck quota skeleton (#five-balance = '—', #week-balance = '—')
  const stuckQuotaDetails = env.doc.createElement('div');
  stuckQuotaDetails.className = 'quota-details';
  const b5 = env.doc.createElement('strong');
  b5.id = 'five-balance';
  b5.textContent = '—';
  const bw = env.doc.createElement('strong');
  bw.id = 'week-balance';
  bw.textContent = '—';
  stuckQuotaDetails.appendChild(b5);
  stuckQuotaDetails.appendChild(bw);
  card.appendChild(stuckQuotaDetails);
  sr.appendChild(card);
  env.cascadeWrap.appendChild(visibleFallback);

  // External agPulseHost hangs forever (simulating live 4.18s+ stall)
  env.win.agPulseHost = {
    getMetrics: () => new Promise(() => {}),
  };

  let fallbackCalls = 0;
  env.win.__agPrismMetricsBridge = {
    getMetrics: async () => {
      fallbackCalls += 1;
      return {
        connection: 'ok',
        speed: {
          tps: 92.4,
          latestTps: 98.1,
          ttftSeconds: 0.35,
          rounds: 6,
          taskUsage: {
            subagents: 2,
            own: { totalTokens: 80000 },
            delegated: { totalTokens: 40000 },
            total: { totalTokens: 120000 },
          },
          context: {
            usedTokens: 204800,
            maxTokens: 256000,
            usedFraction: 0.8,
            model: 'Gemini 4 Carbon High',
            sampledAt: new Date().toISOString(),
          },
        },
        groups: [
          {
            id: 'gemini',
            name: 'Gemini',
            windows: {
              '5h': { available: true, remaining: 0.64, resetAt: new Date(Date.now() + 7200e3).toISOString() },
            },
          },
        ],
      };
    },
  };

  const prevDoc = globalThis.document;
  delete globalThis.document;
  const bridge = bridgeMod.mountPulseVialBridge({
    win: env.win,
    doc: env.doc,
    storage: env.storage,
    vialCore,
    autoPoll: false,
    allowMultiple: true,
  });

  try {
    const t0 = Date.now();
    const st = await bridge.sync();
    const elapsed = Date.now() - t0;

    assert.equal(st.attached, true);
    assert.ok(fallbackCalls >= 1, 'Must fall back to __agPrismMetricsBridge when agPulseHost stalls');
    assert.ok(elapsed >= 1700 && elapsed < 3200, `Expected ~1800ms race fallback, got ${elapsed}ms`);
    assert.equal(visibleFallback.getAttribute('data-pv-mode'), 'vial', 'Must attach to visible fallback bar, skipping hidden external bar');
    assert.equal(hiddenExt.hasAttribute('data-pv-mode'), false, 'Hidden external bar must remain untouched');
    assert.equal(visibleFallback.style.getPropertyValue('flex-shrink'), '0', 'Visible non-icon bar must lock flex-shrink: 0');
    assert.equal(st.usedFraction, 0.8);
    assert.equal(st.quotaGroups, 1);

    const css = sr.querySelector('style[data-ag-cs-pulse-style="1"]')?.textContent || '';
    assert.equal(css.includes(';,--pulse-'), false, 'PV CSS variables must have zero stray commas');
    assert.ok(
      css.includes('.pv-slot,.pv-cv{width:96px!important;height:220px!important;min-width:96px;min-height:220px;flex:none;display:block}'),
      'Vial slot & canvas must lock explicit 96x220 non-zero geometry'
    );

    const cv = sr.querySelector('canvas.pv-cv');
    assert.ok(cv);
    assert.equal(cv.getAttribute('width'), '96');
    assert.equal(cv.getAttribute('height'), '220');

    // Because #five-balance & #week-balance were stuck at '—', Prism .pv-qt must automatically unhide and show live 64% quota!
    const pvQt = sr.querySelector('[data-ag-pulse-quotas="1"]');
    assert.equal(pvQt.hidden, false, 'Must rescue stuck "—" quota skeleton with live Prism quota rows');
    assert.match(pvQt.querySelector('.pv-qval')?.textContent || '', /64%/);

    // #219 guard: external Pulse orphan sweeper `[id^="ag-pulse-status-bar"],[data-ag-pulse-bar]` must NEVER match `#ag-prism-pulse-bar`!
    assert.equal(visibleFallback.hasAttribute('data-ag-pulse-bar'), false);
    assert.equal(visibleFallback.getAttribute('data-ag-prism-pulse-bar'), 'true');
  } finally {
    bridge.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('inline-fallback mounts isolated #ag-prism-pulse-bar invisible to external orphan sweeper and auto-reattaches via MutationObserver (#219)', async () => {
  const inlineMod = require('../vendor/pulse-dashboard/inline-fallback.js');
  const env = createPulseMockEnv({ externalPulse: true });
  const mutObservers = [];
  env.win.MutationObserver = class {
    constructor(cb) {
      this.cb = cb;
      mutObservers.push(this);
    }
    observe() {}
    disconnect() {
      const idx = mutObservers.indexOf(this);
      if (idx >= 0) mutObservers.splice(idx, 1);
    }
  };
  const footer = env.doc.createElement('div');
  footer.className = 'agy-composer-footer flex items-center';
  const leftSlot = env.doc.createElement('div');
  const sendBtn = env.doc.createElement('button');
  footer.appendChild(leftSlot);
  footer.appendChild(sendBtn);
  env.doc.body.appendChild(footer);

  // Mark default external #ag-pulse-status-bar with data-ag-pulse-bar to simulate live #218 collision
  const extBar = env.getPulseHost();
  extBar.setAttribute('data-ag-pulse-bar', 'true');
  extBar.setAttribute('data-layout', 'blocked');

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  try {
    const st = ctrl.sync({ telemetryModule: 'on', language: 'zh-CN' });
    assert.equal(st.mountedFallback, true);
    assert.equal(extBar.getAttribute('data-ag-prism-hidden'), '1', 'telemetryModule=on must hide external bar');

    const prismBar = env.doc.getElementById('ag-prism-pulse-bar');
    assert.ok(prismBar, 'Must mount #ag-prism-pulse-bar');
    assert.equal(prismBar.getAttribute('data-ag-prism-pulse-bar'), 'true');
    assert.equal(prismBar.getAttribute('data-ag-prism-fallback'), '1');
    assert.equal(prismBar.hasAttribute('data-ag-pulse-bar'), false, 'Must NOT carry data-ag-pulse-bar');
    assert.equal(prismBar.id.startsWith('ag-pulse-status-bar'), false, 'ID must NOT start with ag-pulse-status-bar');
    assert.equal(prismBar.parentElement, footer, 'Must seat inside .agy-composer-footer');
    assert.equal(footer.children[1], prismBar, 'Must seat before trailing send button');

    // Simulate external Pulse orphan sweeper query `[id^="ag-pulse-status-bar"],[data-ag-pulse-bar]`
    const swept = [...env.doc.querySelectorAll('[data-ag-pulse-bar="true"]'), env.doc.getElementById('ag-pulse-status-bar')].filter(Boolean);
    assert.equal(swept.includes(prismBar), false, 'External orphan sweeper query must NOT match Prism bar');

    // Simulate accidental DOM removal (e.g. React footer re-render) and verify MutationObserver auto-reattach within 80ms
    prismBar.remove();
    assert.equal(prismBar.parentElement, null);
    for (const obs of [...mutObservers]) obs.cb([]);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(prismBar.parentElement, footer, 'seatObs must auto-reattach #ag-prism-pulse-bar into .agy-composer-footer');

    // #241: Verify compact inward-right card CSS & New Conversation (.agy-home / '/') route suppression + recovery
    const shadowStyle = prismBar.shadowRoot.querySelector('style')?.textContent || '';
    assert.ok(shadowStyle.includes('box-sizing:border-box'), 'Fallback shadow CSS must enforce border-box');
    assert.ok(
      shadowStyle.includes('.card{position:absolute;right:0;left:auto;bottom:calc(100% + 10px);width:min(304px'),
      'Fallback .card must anchor right:0 inward above the trigger bar instead of viewport right:18px'
    );
    assert.equal(prismBar.shadowRoot.getElementById('context-card')?.querySelector('[data-fb-i18n="ctxHeading"]')?.textContent, '上下文窗口');
    assert.equal(prismBar.shadowRoot.getElementById('context-note')?.hidden, true, '#256: meaningless "Prism 实时遥测同步" footnote must stay hidden');

    // Switch route to New Conversation ('/' + .agy-home) -> must unmount #ag-prism-pulse-bar & suppress external bar
    const homeEl = env.doc.createElement('div');
    homeEl.className = 'agy-home';
    env.doc.body.appendChild(homeEl);
    env.win.location.pathname = '/';
    for (const obs of [...mutObservers]) obs.cb([]);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(ctrl.getState().mountedFallback, false, 'Must unmount #ag-prism-pulse-bar on New Conversation (.agy-home) page');
    assert.equal(env.doc.getElementById('ag-prism-pulse-bar'), null);
    assert.equal(extBar.getAttribute('data-ag-prism-hidden'), '1', 'External bar must stay hidden on New Conversation page');

    // Navigate back into active conversation (/c/<uuid>) -> must auto-remount within 80ms!
    homeEl.remove();
    env.win.location.pathname = '/c/11111111-2222-4333-8444-555555555555';
    for (const obs of [...mutObservers]) obs.cb([]);
    await new Promise((r) => setTimeout(r, 80));
    assert.equal(ctrl.getState().mountedFallback, true, 'Must auto-restore #ag-prism-pulse-bar when entering /c/<uuid> conversation');
    assert.ok(env.doc.getElementById('ag-prism-pulse-bar'));
  } finally {
    ctrl.destroy();
  }
});

test('WO-MAIN-001B: pulse-vial-bridge writes data-pv-warn="1" at >=80% and clears with hysteresis <=78%, plus pauses on data-ag-cs-win-blur', async () => {
  const env = createPulseMockEnv();
  let frac = 0.82;
  env.win.agPulseHost = {
    getMetrics: async () => ({
      connection: 'live',
      speed: {
        tps: 52.0,
        latestTps: 52.0,
        ttftSeconds: 0.4,
        rounds: 4,
        context: {
          usedTokens: Math.round(512000 * frac),
          maxTokens: 512000,
          usedFraction: frac,
          model: 'Gemini 4 Carbon',
          sampledAt: new Date().toISOString(),
        },
      },
    }),
  };

  const prevDoc = globalThis.document;
  delete globalThis.document;
  let bridge;
  try {
    bridge = bridgeMod.mountPulseVialBridge({
      win: env.win,
      doc: env.doc,
      storage: env.storage,
      vialCore,
      autoPoll: false,
      allowMultiple: true,
    });
    await bridge.sync();
    const host = env.getPulseHost();
    assert.equal(host.getAttribute('data-pv-warn'), '1', 'fraction >= 0.80 must stamp data-pv-warn="1"');

    // Inside hysteresis band (0.79) must keep warn active
    frac = 0.79;
    await bridge.sync();
    assert.equal(host.getAttribute('data-pv-warn'), '1', 'fraction 0.79 inside hysteresis band must preserve data-pv-warn="1"');

    // Drop to/below 0.78 clears data-pv-warn
    frac = 0.78;
    await bridge.sync();
    assert.equal(host.hasAttribute('data-pv-warn'), false, 'fraction <= 0.78 must clear data-pv-warn');

    // Re-trigger at 0.80 and verify 0.72 clears
    frac = 0.80;
    await bridge.sync();
    assert.equal(host.getAttribute('data-pv-warn'), '1', 'fraction 0.80 must re-trigger data-pv-warn="1"');
    frac = 0.72;
    await bridge.sync();
    assert.equal(host.hasAttribute('data-pv-warn'), false, 'fraction 0.72 must clear data-pv-warn');

    // Window blur gate stops rAF
    env.doc.documentElement.setAttribute('data-ag-cs-win-blur', '1');
    await bridge.sync();
    assert.equal(bridge.getDebugState().rafActive, false, 'data-ag-cs-win-blur="1" must stop vial rAF');
  } finally {
    bridge?.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('Issue #94 regression: narrow sidebar (Tier 4 <450px & ultra-narrow <396px) converges without MutationObserver microtask loop and clamps card safely', async () => {
  // 场景 A：Tier 4 窄侧边栏（footer < 450px，right: -84px，空行内 left/right）
  // 同时验证真实 attributeFilter（不含 style）与强制 style 同步+微任务触发下的双重收敛性
  async function runNarrowScenario({ viewportW, composerRight, cardWidth, baseLx, forceSyncOnStyle }) {
    const env = createPulseMockEnv();
    env.win.innerWidth = viewportW;

    const composer = env.doc.createElement('div');
    composer.className = 'surface-composer-card';
    composer.getBoundingClientRect = () => ({ left: 12, top: 480, width: composerRight - 12, height: 120, right: composerRight });
    const host = env.getPulseHost();
    host.remove();
    composer.appendChild(host);
    env.cascadeWrap.appendChild(composer);

    const sr = host.shadowRoot;
    const card = sr.getElementById('context-card');
    // 初始关闭且空行内 left/right（真实 inline-fallback / 窄侧边栏中位置由 <style> 决定）
    card.hidden = true;
    card.style.left = '';
    card.style.right = '';
    card.style.removeProperty('--pv-cx');

    // 真实模拟 Chromium MutationObserver（支持按 attributeFilter 过滤与可选同步/微任务自激压力模式）
    const observers = [];
    env.win.MutationObserver = class {
      constructor(cb) {
        this.cb = cb;
        this.targets = [];
        observers.push(this);
      }
      observe(target, opts) {
        this.targets.push({ target, opts: opts || {} });
      }
      disconnect() {
        this.targets = [];
      }
    };

    const notifyAttr = (target, attrName, { ignoreFilter = false, asyncMicrotask = false } = {}) => {
      for (const obs of [...observers]) {
        const hit = obs.targets.some((rec) => {
          if (rec.target !== target || !rec.opts.attributes) return false;
          if (ignoreFilter) return true;
          return !Array.isArray(rec.opts.attributeFilter) || rec.opts.attributeFilter.includes(attrName);
        });
        if (hit) {
          if (asyncMicrotask) {
            queueMicrotask(() => {
              if (rectCalls < 20) obs.cb([{ type: 'attributes', target, attributeName: attrName }]);
            });
          } else {
            obs.cb([{ type: 'attributes', target, attributeName: attrName }]);
          }
        }
      }
    };

    let rectCalls = 0;
    let pvCxWrites = 0;
    let microtaskFeedbackOnStyle = false;
    let curBaseLx = baseLx;
    let curCardWidth = cardWidth;
    let curComposerRight = composerRight;
    composer.getBoundingClientRect = () => ({ left: 12, top: 480, width: curComposerRight - 12, height: 120, right: curComposerRight });

    // getBoundingClientRect() 动态叠加当前 --pv-cx 平移值（还原真实渲染坐标）
    card.getBoundingClientRect = () => {
      rectCalls++;
      const cur = parseFloat(card.style.getPropertyValue('--pv-cx')) || 0;
      const left = curBaseLx + cur;
      return { left, top: 220, width: curCardWidth, height: 284, right: left + curCardWidth };
    };

    // 拦截 style.setProperty / removeProperty（注意 createStyleObj 是 Proxy，需在外层包 Proxy 才能真正拦截方法调用）
    const origStyle = card.style;
    card.style = new Proxy(origStyle, {
      get(target, prop) {
        if (prop === 'setProperty') {
          return (k, v) => {
            const prev = origStyle.getPropertyValue(k);
            origStyle.setProperty(k, v);
            if (k === '--pv-cx' && prev !== String(v)) {
              pvCxWrites++;
              if (rectCalls < 20) {
                notifyAttr(card, 'style', {
                  ignoreFilter: forceSyncOnStyle || microtaskFeedbackOnStyle,
                  asyncMicrotask: microtaskFeedbackOnStyle,
                });
              }
            }
          };
        }
        if (prop === 'removeProperty') {
          return (k) => {
            const prev = origStyle.getPropertyValue(k);
            origStyle.removeProperty(k);
            if (k === '--pv-cx' && prev) {
              pvCxWrites++;
              if (rectCalls < 20) {
                notifyAttr(card, 'style', {
                  ignoreFilter: forceSyncOnStyle || microtaskFeedbackOnStyle,
                  asyncMicrotask: microtaskFeedbackOnStyle,
                });
              }
            }
          };
        }
        const val = target[prop];
        return typeof val === 'function' ? val.bind(target) : val;
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    });

    const prevDoc = globalThis.document;
    delete globalThis.document;
    const bridge = bridgeMod.mountPulseVialBridge({
      win: env.win,
      doc: env.doc,
      storage: env.storage,
      vialCore,
      autoPoll: false,
      allowMultiple: true,
    });

    try {
      await bridge.sync();

      // 校验 ob 注册在 #context-card 上只监听 hidden，彻底移除 style
      const cardObsRec = observers
        .flatMap((o) => o.targets)
        .find((rec) => rec.target === card && rec.opts.attributes);
      assert.ok(cardObsRec, 'MutationObserver must observe #context-card attributes');
      assert.ok(cardObsRec.opts.attributeFilter?.includes('hidden'), '#context-card filter must include hidden');
      assert.equal(cardObsRec.opts.attributeFilter?.includes('style'), false, '#context-card filter must exclude style to prevent self-triggering');

      // 清零计数器，模拟用户点击展开 #context-card
      rectCalls = 0;
      pvCxWrites = 0;
      card.hidden = false;
      notifyAttr(card, 'hidden');
      // 排空多轮微任务队列，验证绝无微任务乒乓死循环
      for (let i = 0; i < 6; i++) await Promise.resolve();

      const callsAfterOpen = rectCalls;
      const writesAfterOpen = pvCxWrites;
      const pvCxVal = card.style.getPropertyValue('--pv-cx');
      const curOffset = parseFloat(pvCxVal) || 0;
      const finalLeft = curBaseLx + curOffset;
      const finalRight = finalLeft + curCardWidth;

      // 再次触发一次外部通知，验证幂等且无额外 style 写入
      notifyAttr(card, 'hidden');
      for (let i = 0; i < 3; i++) await Promise.resolve();
      const writesAfterReentry = pvCxWrites;

      // 额外验证：即使模拟旧版 Chromium 异步微任务自激（忽略 attributeFilter，setProperty 后微任务唤醒 ob），
      // cX() 依靠 baseLx = rc.left - cur 与 |dx - cur| > 1 也在 <=2 次内彻底收敛、0 乒乓！
      origStyle.removeProperty('--pv-cx');
      rectCalls = 0;
      pvCxWrites = 0;
      microtaskFeedbackOnStyle = true;
      notifyAttr(card, 'hidden');
      for (let i = 0; i < 8; i++) await Promise.resolve();
      const callsUnderForcedMicrotaskLoop = rectCalls;
      const writesUnderForcedMicrotaskLoop = pvCxWrites;
      microtaskFeedbackOnStyle = false;

      // 测试拉宽回宽屏且未越界时，targetCx === 0 自动清除 --pv-cx
      env.win.innerWidth = 1280;
      curComposerRight = 1268;
      curBaseLx = 400;
      curCardWidth = 396;
      notifyAttr(card, 'hidden');
      for (let i = 0; i < 3; i++) await Promise.resolve();
      const pvCxAfterWiden = card.style.getPropertyValue('--pv-cx');

      return {
        callsAfterOpen,
        writesAfterOpen,
        writesAfterReentry,
        callsUnderForcedMicrotaskLoop,
        writesUnderForcedMicrotaskLoop,
        pvCxVal,
        finalLeft,
        finalRight,
        pvCxAfterWiden,
      };
    } finally {
      bridge.destroy();
      if (prevDoc !== undefined) globalThis.document = prevDoc;
    }
  }

  // 1) Tier 4 窄侧边栏（footer = 420px < 450px，right: -84px -> baseLx = 108，width = 396，右缘 504 溢出 mxR = 418 共 86px）
  const tier4 = await runNarrowScenario({
    viewportW: 430,
    composerRight: 420,
    cardWidth: 396,
    baseLx: 108,
    forceSyncOnStyle: false,
  });
  assert.ok(tier4.callsAfterOpen >= 1 && tier4.callsAfterOpen <= 2, `Tier 4 cX() calls must converge in <=2, got ${tier4.callsAfterOpen}`);
  assert.equal(tier4.writesAfterOpen, 1, 'Tier 4 must write --pv-cx exactly once');
  assert.equal(tier4.writesAfterReentry, 1, 'Re-running cX() on Tier 4 must be idempotent with 0 extra writes');
  assert.ok(tier4.callsUnderForcedMicrotaskLoop <= 2 && tier4.writesUnderForcedMicrotaskLoop === 1, `Tier 4 forced microtask feedback must converge in <=2 calls / 1 write, got ${tier4.callsUnderForcedMicrotaskLoop}/${tier4.writesUnderForcedMicrotaskLoop}`);
  assert.equal(tier4.pvCxVal, '-86px');
  assert.ok(tier4.finalLeft >= 12 && tier4.finalRight <= 418, `Tier 4 card [${tier4.finalLeft}, ${tier4.finalRight}] must sit inside [12, 418]`);
  assert.equal(tier4.pvCxAfterWiden, '', 'Widening back into safe bounds must clear --pv-cx via cx0()');

  // 2) 极窄侧边栏（< 396px，vw = 360，composerRight = 340，cardWidth = 336 => mxR - tw = 4 < 12）
  //    并开启 style.setProperty 同步强制回调 MutationObserver：验证防重入锁 + baseLx 还原在 <= 2 次内收敛且优先保左缘 >= 12
  const ultraNarrow = await runNarrowScenario({
    viewportW: 360,
    composerRight: 340,
    cardWidth: 336,
    baseLx: 96,
    forceSyncOnStyle: true,
  });
  assert.ok(ultraNarrow.callsAfterOpen >= 1 && ultraNarrow.callsAfterOpen <= 2, `Ultra-narrow cX() calls must converge in <=2 even under forced sync style MO feedback, got ${ultraNarrow.callsAfterOpen}`);
  assert.equal(ultraNarrow.writesAfterOpen, 1, 'Ultra-narrow must write --pv-cx once without ping-pong');
  assert.equal(ultraNarrow.writesAfterReentry, 1, 'Ultra-narrow re-entry must perform 0 extra writes');
  assert.ok(ultraNarrow.callsUnderForcedMicrotaskLoop <= 2 && ultraNarrow.writesUnderForcedMicrotaskLoop === 1, `Ultra-narrow forced microtask feedback must converge in <=2 calls / 1 write, got ${ultraNarrow.callsUnderForcedMicrotaskLoop}/${ultraNarrow.writesUnderForcedMicrotaskLoop}`);
  assert.equal(ultraNarrow.pvCxVal, '-84px');
  assert.equal(ultraNarrow.finalLeft, 12, 'Ultra-narrow container must prioritize left-edge safety at 12px');
  assert.ok(ultraNarrow.finalRight <= 348, `Ultra-narrow right edge ${ultraNarrow.finalRight} must stay within viewport margin 348`);
  assert.equal(ultraNarrow.pvCxAfterWiden, '', 'Widening from ultra-narrow back to wide must clear --pv-cx');
});

test('inline-fallback renders 5h and weekly quota chips in composer bar, hides unavailable windows, warns at <=35%/<=15%, and opens context card on click', async () => {
  const inlineMod = require('../vendor/pulse-dashboard/inline-fallback.js');
  const env = createPulseMockEnv();
  env.getPulseHost().remove();
  const footer = env.doc.createElement('div');
  footer.className = 'agy-composer-footer flex items-center';
  footer.appendChild(env.doc.createElement('div'));
  footer.appendChild(env.doc.createElement('button'));
  env.doc.body.appendChild(footer);

  let mockGroups = [
    {
      id: 'gemini',
      name: 'Gemini',
      windows: {
        '5h': { available: true, remaining: 0.92, resetAt: Date.now() + 2 * 3600 * 1000 },
        weekly: { available: true, remaining: 0.34, resetAt: Date.now() + 3 * 86400 * 1000 },
      },
    },
    {
      id: 'claude',
      name: 'Claude / GPT',
      windows: {
        '5h': { available: true, remaining: 0.14, resetAt: Date.now() + 3600 * 1000 },
        weekly: { available: false, reason: 'unavailable' },
      },
    },
  ];
  let mockModel = 'Gemini 4 Hydrogen (High)';

  env.win.__agPrismMetricsCall = (payloadStr) => {
    const req = JSON.parse(payloadStr);
    env.win.__agPrismMetricsResolve?.(req.id, {
      connection: 'live',
      speed: {
        model: mockModel,
        tps: 64.2,
        latestTps: 64.2,
        ttftSeconds: 0.9,
        cacheHitRate: 0.95,
        context: { model: mockModel, usedFraction: 0.38, usedTokens: 194560, maxTokens: 512000, sampledAt: Date.now() },
      },
      groups: mockGroups,
    });
  };

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  try {
    ctrl.sync({ telemetryModule: 'on', language: 'zh-CN' });
    await ctrl.refresh();

    const bar = env.doc.getElementById('ag-prism-pulse-bar');
    assert.ok(bar && bar.shadowRoot);
    const sr = bar.shadowRoot;
    const fChip = sr.querySelector('[data-card="five"]');
    const wChip = sr.querySelector('[data-card="week"]');
    const sChip = sr.querySelector('[data-card="speed"]');
    assert.ok(fChip && wChip && sChip);

    const barChildren = sr.querySelector('.bar').children;
    assert.equal(barChildren[0], fChip, '5h quota chip sits first in bar (left of speed)');
    assert.equal(barChildren[1], wChip, 'weekly quota chip sits before speed chip');
    assert.equal(barChildren[2], sChip);

    // Default compact mode picks the tighter window (weekly 34% < 5h 92%) while detail card shows both
    assert.equal(fChip.hidden, true, 'default compact mode hides looser 5h chip when weekly is tighter');
    assert.equal(sr.getElementById('five-balance').textContent, '92%');
    assert.equal(fChip.getAttribute('data-warn'), null);

    assert.equal(wChip.hidden, false);
    assert.equal(sr.getElementById('week-balance').textContent, '34%');
    assert.equal(wChip.getAttribute('data-warn'), '1', '<= 35% must mark data-warn="1"');
    assert.ok((wChip.getAttribute('title') || '').includes('周 34%'));
    assert.match(sr.getElementById('context-five-quota').textContent, /^92% · /);
    assert.match(sr.getElementById('context-week-quota').textContent, /^34% · /);

    // telemetryQuotaMode='both' displays both 5h and weekly chips simultaneously
    ctrl.sync({ telemetryModule: 'on', telemetryQuotaMode: 'both', language: 'zh-CN' });
    assert.equal(fChip.hidden, false, 'both mode shows 5h chip');
    assert.equal(wChip.hidden, false, 'both mode shows weekly chip');

    // Click weekly chip -> opens context/quota detail card cleanly
    const ctxCard = sr.getElementById('context-card');
    assert.equal(ctxCard.hidden, true);
    wChip.dispatchEvent({ type: 'click' });
    assert.equal(ctxCard.hidden, false, 'clicking quota chip opens detail card');
    assert.equal(wChip.getAttribute('aria-expanded'), 'true');

    // Switch active model to Claude (critical 5h 14%, unavailable weekly) in compact mode
    ctrl.sync({ telemetryModule: 'on', telemetryQuotaMode: 'compact', language: 'zh-CN' });
    mockModel = 'Claude Opus';
    await ctrl.refresh();
    assert.equal(fChip.hidden, false, 'compact mode shows sole available 5h chip');
    assert.equal(sr.getElementById('five-balance').textContent, '14%');
    assert.equal(fChip.getAttribute('data-warn'), '2', '<= 15% must mark data-warn="2"');
    assert.equal(wChip.hidden, true, 'unavailable weekly window must hide week chip');

    // Responsive TIER_CSS retains progressive fold hooks for speed/cache/week/five
    const cssText = sr.querySelector('style').textContent;
    assert.ok(cssText.includes('[data-card="speed"]'), 'shadow CSS must keep tier-1 fold rule for speed chip');
    assert.ok(cssText.includes('[data-card="cache"]'), 'shadow CSS must keep tier-2 fold rule for cache chip');
    assert.ok(cssText.includes('[data-card="week"]'), 'shadow CSS must keep tier-3 fold rule for week chip');
    assert.ok(cssText.includes('[data-card="five"]'), 'shadow CSS must keep tier-3 fold rule for five chip');
  } finally {
    ctrl.destroy();
  }
});

test('Turkish / Vietnamese / Portuguese-BR (9th-11th locales) in pulse-vial-bridge: full 19-row coverage, auto navigator fallback, 0 CJK & 0 forbidden terms', async () => {
  const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  const FORBIDDEN_RE = /八方旅人|octopath/i;
  const src = fs.readFileSync(BRIDGE_PATH, 'utf8');
  const mL0 = src.match(/,L0=Z\('([^']+)'\.replace/);
  assert.ok(mL0, 'L0 dictionary must exist in pulse-vial-bridge.js');
  const rows = mL0[1].replace(/~/g, '/compact').replace(/\^/g, 'Swarm/').split('|').map((r) => {
    let p = '';
    return r.split(',').map((c) => (p = c || p));
  });
  assert.equal(rows.length, 19, 'L0 must contain all 19 localization rows');
  for (let i = 0; i < rows.length; i++) {
    assert.equal(rows[i].length, 11, `L0 row ${i} must have exactly 11 locale columns`);
    for (const [colIdx, code] of [[2, 'en'], [4, 'ko'], [5, 'es'], [6, 'fr'], [7, 'de'], [8, 'tr'], [9, 'vi'], [10, 'pt-BR']]) {
      const txt = rows[i][colIdx];
      assert.ok(typeof txt === 'string' && txt.length > 0, `L0[${i}][${code}] must be non-empty`);
      assert.equal(CJK_RE.test(txt), false, `L0[${i}][${code}] must contain 0 CJK chars: "${txt}"`);
      assert.equal(FORBIDDEN_RE.test(txt), false, `L0[${i}][${code}] must contain 0 forbidden terms: "${txt}"`);
    }
  }

  const env = createPulseMockEnv();
  const host = env.getPulseHost();
  const sr = host.shadowRoot;
  const composerInput = env.doc.createElement('textarea');
  env.doc.body.appendChild(composerInput);

  let remaining5h = 0.72;
  let remainingWk = 0.80;
  let groupId = 'gemini';
  let groupName = 'Gemini';
  env.win.navigator = { language: 'tr-TR' };
  env.win.agPulseHost = {
    getMetrics: async () => ({
      connection: 'live',
      speed: {
        tps: 60.0,
        latestTps: 0,
        ttftSeconds: 0.45,
        rounds: 4,
        modelSeconds: 5.0,
        toolSeconds: 2.5,
        taskUsage: {
          subagents: 2,
          own: { totalTokens: 120000 },
          delegated: { totalTokens: 60000 },
          total: { totalTokens: 180000 },
        },
        context: {
          usedTokens: 430080,
          maxTokens: 512000,
          usedFraction: 0.84,
          model: 'Gemini 4 Carbon (High)',
          sampledAt: '2020-01-01T00:00:00Z',
        },
      },
      groups: [
        {
          id: groupId,
          name: groupName,
          windows: {
            '5h': { available: true, remaining: remaining5h, resetAt: new Date(Date.now() + 3600e3).toISOString() },
            weekly: { available: true, remaining: remainingWk, resetAt: new Date(Date.now() + 3 * 86400e3).toISOString() },
          },
        },
      ],
    }),
  };

  const prevDoc = globalThis.document;
  delete globalThis.document;
  const bridge = bridgeMod.mountPulseVialBridge({
    win: env.win,
    doc: env.doc,
    storage: env.storage,
    vialCore,
    autoPoll: false,
    allowMultiple: true,
  });

  try {
    // 1) auto + navigator.language='tr-TR' resolves cleanly to Turkish (index 8)
    env.doc.documentElement.setAttribute('data-ag-cs-lang', 'auto');
    await bridge.sync();

    const toggleBtn = sr.querySelector('[data-ag-pulse-vial-toggle="1"]');
    const cmpBtn = sr.querySelector('[data-ag-pulse-compact="1"]');
    const paceBadge = sr.querySelector('[data-ag-pulse-pace="1"]');
    const qLabels = [...sr.querySelectorAll('.pv-qlbl')].map((n) => n.textContent);
    const taskSplit = sr.querySelector('[data-ag-pulse-qtask="1"]');
    const segs = sr.querySelectorAll('[data-layer-slice]');
    const telReadout = sr.querySelector('[data-ag-pulse-telemetry="1"]');

    assert.equal(toggleBtn.textContent, 'Tüp');
    assert.equal(cmpBtn.getAttribute('title'), '/compact ekle');
    assert.equal(paceBadge.textContent, 'Yeterli');
    assert.deepEqual(qLabels, ['5s', 'Haftalık']);
    assert.match(taskSplit.textContent, /Ana .* Swarm\/Alt\(2\)/);

    const expectedSlices = [/Sistem ve Kurallar/, /Mesajlar/, /Araç Çıktısı/];
    const renderedTexts = [toggleBtn.textContent, cmpBtn.getAttribute('title'), paceBadge.textContent, ...qLabels, taskSplit.textContent];
    for (let i = 0; i < 3; i++) {
      segs[i].dispatchEvent({ type: 'pointerenter' });
      assert.match(telReadout.textContent, expectedSlices[i]);
      renderedTexts.push(telReadout.textContent);
      segs[i].dispatchEvent({ type: 'pointerleave' });
    }

    // 2) Explicit tr-TR & tight/low quota badges + /compact click feedback + Bar mode label
    env.doc.documentElement.setAttribute('data-ag-cs-lang', 'tr-TR');
    remaining5h = 0.25;
    await bridge.sync();
    assert.equal(paceBadge.textContent, 'Azalıyor');
    renderedTexts.push(paceBadge.textContent);

    remaining5h = 0.10;
    await bridge.sync();
    assert.equal(paceBadge.textContent, 'Düşük Kota');
    renderedTexts.push(paceBadge.textContent);

    cmpBtn.dispatchEvent({ type: 'click' });
    assert.equal(cmpBtn.textContent, '✓ Eklendi');
    renderedTexts.push(cmpBtn.textContent);

    toggleBtn.dispatchEvent({ type: 'click' });
    assert.equal(toggleBtn.textContent, 'Çubuk');
    renderedTexts.push(toggleBtn.textContent);

    for (const txt of renderedTexts) {
      assert.equal(CJK_RE.test(txt), false, `Turkish UI leaked CJK: "${txt}"`);
      assert.equal(FORBIDDEN_RE.test(txt), false, `Turkish UI leaked forbidden term: "${txt}"`);
    }

    // 3) Explicit vi-VN & pt-BR live verification with 0 CJK leaks
    remaining5h = 0.72;
    env.doc.documentElement.setAttribute('data-ag-cs-lang', 'vi-VN');
    await bridge.sync();
    assert.equal(toggleBtn.textContent, 'Thanh');
    assert.equal(cmpBtn.getAttribute('title'), 'Chèn /compact');
    assert.equal(paceBadge.textContent, 'Dồi dào');
    assert.deepEqual([...sr.querySelectorAll('.pv-qlbl')].map((n) => n.textContent), ['Khung 5h', 'Tuần']);

    env.doc.documentElement.setAttribute('data-ag-cs-lang', 'pt-BR');
    await bridge.sync();
    assert.equal(paceBadge.textContent, 'Saudável');
    assert.equal(cmpBtn.getAttribute('title'), 'Inserir /compact');
    assert.deepEqual([...sr.querySelectorAll('.pv-qlbl')].map((n) => n.textContent), ['5h', 'Semanal']);
  } finally {
    bridge.destroy();
    if (prevDoc !== undefined) globalThis.document = prevDoc;
  }
});

test('BTW focus transfers the live vial and retains the main pane snapshot until teardown', async () => {
  const { win, doc, cascadeWrap, getPulseHost, buildPulseStatusBar } = createPulseMockEnv();
  const main = getPulseHost();
  const panel = doc.createElement('section');
  panel.setAttribute('data-testid', 'side-question-panel');
  const editor = doc.createElement('textarea');
  const side = buildPulseStatusBar();
  side.removeAttribute('id');
  side.setAttribute('data-ag-prism-pulse-bar', 'true');
  panel.appendChild(editor);
  panel.appendChild(side);
  cascadeWrap.appendChild(panel);
  const skin = host => host.shadowRoot.querySelector('style[data-pv-static="1"]');
  const inst = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false });
  try {
    await inst.sync();
    win.__agPulseExternalBridge({ event: 'render', host: main, data: { speed: { context: { usedFraction: .81 } } } });
    doc.dispatchDocEvent({ type: 'focusin', target: editor });
    await inst.sync();
    assert.ok(inst.getActiveHost() === side, 'editor focus must select the BTW host');
    assert.match(skin(main).textContent, /--capsule-fill:81\.0%/);
    assert.match(skin(main).textContent, /--capsule-tint:#f59e0b/);
    assert.ok(!main.shadowRoot.querySelector('canvas'));
    assert.ok(side.shadowRoot.querySelector('canvas'));
    assert.ok(!skin(side));

    main.setAttribute('data-pulse-theme', 'light');
    doc.documentElement.setAttribute('data-ag-cs-accent', 'iris');
    win.__agPulseExternalBridge({ event: 'render', host: main, data: { speed: { context: { usedFraction: .72 } } } });
    assert.match(skin(main).textContent, /--capsule-tint:#7c3aed/);
    assert.match(skin(main).textContent, /--capsule-fill:72\.0%/);

    doc.dispatchDocEvent({ type: 'pointerdown', target: main });
    await inst.sync();
    assert.ok(inst.getActiveHost() === main);
    assert.ok(!skin(main));
    assert.ok(main.shadowRoot.querySelector('canvas'));
    assert.ok(skin(side));

    doc.documentElement.setAttribute('data-ag-cs-telemetry', 'off');
    await inst.sync();
    assert.ok(!skin(side));
    assert.ok(!main.shadowRoot.querySelector('canvas'));
    assert.equal(win.getPendingRafCount(), 0);
  } finally {
    inst.destroy();
  }
});

test('Vial clears cached quotas when a different account returns an empty snapshot', async () => {
  const env = createPulseMockEnv();
  let snap = { quotaContext: 'first', groups: [{ id: 'gemini' }] };
  env.win.agPulseHost = { getMetrics: async () => ({ groups: [{ id: 'local-account' }] }) };
  env.win.__agPrismMetricsBridge = { getMetrics: async () => snap };
  const bridge = bridgeMod.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false, allowMultiple: true });
  try {
    assert.equal((await bridge.sync()).quotaGroups, 1);
    const cache = env.win.__agPrismMetricsLast;
    assert.equal(cache.quotaContext, 'first');
    cache.set('another-conversation', { snap });
    snap = { quotaContext: 'second', groups: [] };
    assert.equal((await bridge.sync()).quotaGroups, 0);
    assert.equal(cache.has('another-conversation'), false);
    assert.equal(cache.quotaContext, 'second');
  } finally { bridge.destroy(); }
});

test('PR #219 hardening: missing __agPrismCapsuleSkin fallback, shadowRoot/querySelector guards, and teardown cleanup', async () => {
  // 1) pulse-vial-bridge works safely when __agPrismCapsuleSkin is missing or empty
  const vm = await import('node:vm');
  const fs = await import('node:fs');
  const path = await import('node:path');
  const pvbSrc = fs.readFileSync(path.join(process.cwd(), 'pulse-vial-bridge.js'), 'utf8');
  const env = createPulseMockEnv();
  env.win.__agPrismCapsuleSkin = undefined;
  const ctx = {
    globalThis: env.win,
    window: env.win,
    document: env.doc,
    setTimeout,
    clearTimeout,
    Promise,
    Date,
    Math,
    Number,
    Map,
    Proxy,
    Event: env.win.Event,
  };
  ctx.globalThis = ctx;
  vm.runInNewContext(pvbSrc, ctx);
  assert.equal(typeof ctx.__agCsPulseVialBridge?.mountPulseVialBridge, 'function');
  const noSkinBridge = ctx.__agCsPulseVialBridge.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false, allowMultiple: true });
  try {
    const dbg = await noSkinBridge.sync();
    assert.equal(dbg.attached, true);
  } finally {
    noSkinBridge.destroy();
  }

  // 2) capsule-skin guards null shadowRoot and supports querySelector fallback without getElementById
  const skinMod = require('../vendor/pulse-dashboard/capsule-skin.js');
  const { doc } = createPulseMockEnv();
  const skins = skinMod.createStaticSkins(doc, () => 'obsidian', () => 'follow');
  skins.paint(null, 0.5);
  skins.paint({ shadowRoot: null }, 0.5);
  const fakeHost = doc.createElement('div');
  fakeHost.setAttribute('id', 'ag-prism-pulse-bar');
  const children = [];
  const pctNode = { textContent: '42%' };
  fakeHost.shadowRoot = {
    querySelector: (sel) => (sel === '#context-percent' ? pctNode : null),
    appendChild: (el) => { children.push(el); return el; },
  };
  skins.paint(fakeHost);
  assert.equal(children.length, 1);
  assert.equal(children[0].getAttribute('data-pv-static'), '1');
  assert.match(children[0].textContent, /--capsule-fill:42\.0%/);

  // 3) channel-teardowns TELEMETRY_REMOVE_EXPRESSION removes residual style[data-pv-static="1"] inside shadowRoots
  const teardowns = require('../src/channels/channel-teardowns.cjs');
  const tdEnv = createPulseMockEnv();
  const host = tdEnv.getPulseHost();
  const residualStyle = tdEnv.doc.createElement('style');
  residualStyle.setAttribute('data-pv-static', '1');
  host.shadowRoot.appendChild(residualStyle);
  const docResidual = tdEnv.doc.createElement('style');
  docResidual.setAttribute('data-pv-static', '1');
  tdEnv.doc.body.appendChild(docResidual);
  assert.ok(host.shadowRoot.querySelector('style[data-pv-static="1"]'));
  assert.ok(tdEnv.doc.querySelector('style[data-pv-static="1"]'));
  vm.runInNewContext(teardowns.TELEMETRY_REMOVE_EXPRESSION, { window: tdEnv.win, globalThis: tdEnv.win, document: tdEnv.doc });
  assert.equal(host.shadowRoot.querySelector('style[data-pv-static="1"]'), null);
  assert.equal(tdEnv.doc.querySelector('style[data-pv-static="1"]'), null);
});

const otherConversation = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const vialSnapshot = (conversationId, usedTokens, sampledAt, extra = {}) => ({
  quotaContext: 'acct-main',
  sig: `sig-${conversationId}-${usedTokens}-${sampledAt}`,
  connection: 'live',
  transport: 'live',
  speed: {
    conversationId,
    model: 'Gemini 3.1 Pro',
    tps: 42,
    latestTps: 44,
    ttftSeconds: 0.4,
    context: {
      usedTokens,
      maxTokens: 512000,
      usedFraction: usedTokens / 512000,
      sampledAt,
    },
  },
  ...extra,
});

test('PR #237: guards context card and vial bridge against stale and cross-pane snapshots', async (t) => {
  const { win, doc, getPulseHost, cascadeWrap } = createPulseMockEnv();
  const id = cascadeWrap.getAttribute('data-cascade-id');
  const footer = doc.createElement('div');
  footer.className = 'agy-composer-footer flex items-center';
  footer.appendChild(doc.createElement('div'));
  footer.appendChild(doc.createElement('button'));
  cascadeWrap.appendChild(footer);
  getPulseHost().remove();
  const older = vialSnapshot(id, 390700, 1000);
  const current = vialSnapshot(id, 16000, new Date(2000).toISOString());
  let inlineSample = vialSnapshot(id, 10000, 500);
  win.__agPrismMetricsCall = (message) => {
    const request = JSON.parse(message);
    win.__agPrismMetricsResolve(request.id, inlineSample);
  };
  const inlineController = require('../vendor/pulse-dashboard/inline-fallback.js')
    .createTelemetryController({ window: win, document: doc });
  t.after(() => inlineController.destroy());
  inlineController.sync({ telemetryModule: 'on' });
  await inlineController.refresh();
  const host = inlineController.getPrimaryBar();
  host.shadowRoot.getElementById('context-card').hidden = false;
  let settle;
  win.agPulseHost = { getMetrics: () => new Promise((resolve) => { settle = resolve; }) };
  const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
  t.after(() => bridge.destroy());
  const pending = bridge.sync();
  const header = host.shadowRoot.getElementById('context-tokens');
  inlineSample = current;
  await inlineController.refresh({ force: true });
  const assertCard = () => {
    assert.equal(header.textContent, '16K / 512K tok');
    assert.equal(host.shadowRoot.querySelector('.pv-tl').children[1].textContent, '16k / 512k');
    assert.equal(bridge.getDebugState().usedTokens, 16000);
  };
  settle(older);
  await pending;
  assertCard();
  assert.equal(win.__agPrismMetricsLast.get(id).snap, current);
  inlineSample = older;
  await inlineController.refresh({ force: true });
  assertCard();
  win.agPulseHost.getMetrics = async () => older;
  win.__agPrismMetricsLast = new Map([[id, { at: Date.now(), inc: true, snap: older }]]);
  await bridge.sync(1);
  assertCard();
  win.__agPulseExternalBridge({ event: 'render', host, data: older });
  assertCard();
  const foreign = vialSnapshot(otherConversation, 390700, 3000);
  win.__agPulseExternalBridge({ event: 'focus', host, data: foreign });
  win.agPulseHost.getMetrics = async () => foreign;
  await bridge.sync();
  assertCard();
});

test('PR #237: URL conversation fallback is limited to a single bar and switching panes resets stale data', async (t) => {
  const { win, doc, getPulseHost, buildPulseStatusBar, cascadeWrap } = createPulseMockEnv({ cascadeId: null });
  getPulseHost();
  win.location.pathname = '/c/' + otherConversation;
  const calls = [];
  win.agPulseHost = {
    getMetrics: async (input) => {
      calls.push(input.conversationId);
      return { quotaContext: 'account', speed: { conversationId: input.conversationId, context: { usedTokens: 1000, maxTokens: 512000, usedFraction: 0.01, sampledAt: 100 } } };
    },
  };
  const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
  t.after(() => bridge.destroy());
  await bridge.sync();
  assert.equal(calls.at(-1), otherConversation);
  assert.equal(win.__agPrismMetricsLast.has(otherConversation), true);

  // Single bar with empty cid caches under '' in L(c, s, i), while multi-bar refuses ambiguous null cid
  cascadeWrap.setAttribute('data-testid', 'conversation-view');
  win.location.pathname = '/workspace';
  await bridge.sync();
  assert.equal(calls.at(-1), null);
  assert.equal(win.__agPrismMetricsLast.has(''), true);

  const side = buildPulseStatusBar();
  side.removeAttribute('id');
  side.setAttribute('data-ag-prism-pulse-bar', 'true');
  doc.body.appendChild(side);
  bridge.setActiveHost(side);
  await bridge.sync();
  assert.equal(calls.at(-1), null);

  const panel = doc.createElement('section');
  panel.setAttribute('data-cascade-id', otherConversation);
  doc.body.appendChild(panel);
  panel.appendChild(side);
  let settle;
  win.agPulseHost = { getMetrics: () => new Promise((resolve) => { settle = resolve; }) };
  const pending = bridge.sync();
  const old = vialSnapshot(cascadeWrap.getAttribute('data-cascade-id') || '11111111-2222-4333-8444-555555555555', 390700, 3000);
  win.__agPulseExternalBridge({ event: 'render', host: side, data: old });
  const bar = side.shadowRoot.querySelector('.pv-bw');
  assert.match(bar.querySelector('.pv-tl').children[0].textContent, /TTFT — · TPS —/);
  settle(old);
  await pending;
  assert.equal(bridge.getDebugState().usedTokens, null);
});

test('PR #237 regression fixes: T(7) Resetting soon when ms<=0, clamped quota %, prior.fraction continuity, and null-safe cache', async (t) => {
  const { win, doc, getPulseHost, buildPulseStatusBar } = createPulseMockEnv({ cascadeId: null });
  const host = getPulseHost();
  doc.documentElement.setAttribute('data-ag-cs-lang', 'en');
  host.shadowRoot.getElementById('context-percent').textContent = '';

  const skinMod = require('../vendor/pulse-dashboard/capsule-skin.js');
  win.__agPrismCapsuleSkin = skinMod;
  win.agPulseHost = {
    getMetrics: async () => ({
      quotaContext: 'acct-reset',
      groups: [
        {
          id: 'gemini',
          name: 'Gemini',
          windows: {
            '5h': { remaining: 0.996, resetAt: Date.now() - 5000 },
            weekly: { remaining: 0.4, resetAt: Date.now() + 7200_000 },
          },
        },
      ],
    }),
  };

  const host2 = buildPulseStatusBar();
  host2.setAttribute('data-cascade-id', '11111111-2222-4333-8444-555555555555');
  host2.shadowRoot.getElementById('context-percent').textContent = '';
  doc.body.appendChild(host2);
  host2.shadowRoot.getElementById('context-card').hidden = false;

  const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
  t.after(() => bridge.destroy());
  // Paint capsule skin onto host2 via external render event while host is active, then focus host2
  win.__agPulseExternalBridge({ event: 'render', host: host2, data: { speed: { context: { usedFraction: 0.62, sampledAt: Date.now() } } } });
  bridge.setActiveHost(host2);
  assert.equal(bridge.getDebugState().usedFraction, 0.62, 'at() must inherit prior.fraction from capsule skin');

  await bridge.sync();
  const rows = host2.shadowRoot.querySelectorAll('.pv-qrow');
  assert.equal(rows.length, 2);
  const q5hText = rows[0].querySelector('.pv-qval').textContent;
  assert.match(q5hText, /^100% · Resetting soon$/, `Expected clamped 100% + T(7) Resetting soon, got: ${q5hText}`);
});

test('Task 4b: external capsule telemetryMetrics filtering, onOrderChange persistence, layout reset & inline-fallback order sync', async (t) => {
  const layoutMod = require('../vendor/pulse-dashboard/telemetry-popover-layout.js');
  const inlineMod = require('../vendor/pulse-dashboard/inline-fallback.js');
  const { win, doc, getPulseHost } = createPulseMockEnv();
  const host = getPulseHost();
  const sr = host.shadowRoot;

  // Add .bar > .chip[data-card] nodes for speed/ttft/cache/five/week
  const bar = doc.createElement('div');
  bar.setAttribute('class', 'bar');
  const chips = {};
  for (const card of ['speed', 'ttft', 'cache', 'five', 'week']) {
    const ch = doc.createElement('div');
    ch.setAttribute('class', 'chip');
    ch.setAttribute('data-card', card);
    bar.appendChild(ch);
    chips[card] = ch;
  }
  sr.appendChild(bar);

  let attachedCfg = null;
  const syncedCfgs = [];
  win.__agCsPulseCardLayout = {
    ATTRS: ['data-ag-cs-telemetry-card-order'],
    attach(cfg) { attachedCfg = cfg; },
    sync(cfg) { syncedCfgs.push(cfg); },
    detach() {},
    getCardWidth: () => 396,
  };

  const settingCalls = [];
  win.__agPrismSetting = (raw) => settingCalls.push(JSON.parse(raw));
  win.agPulseHost = { getMetrics: async () => ({ quotaContext: 't4b', groups: [], speed: { tps: 50, context: { usedFraction: 0.25 } } }) };

  doc.documentElement.setAttribute('data-ag-cs-telemetry-metrics', 'speed,auto');
  doc.documentElement.setAttribute('data-ag-cs-telemetry-card-order', 'ttft,speed,cache');
  const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
  t.after(() => bridge.destroy());

  await bridge.sync();
  assert.equal(chips.speed.hidden, false);
  assert.equal(chips.five.hidden, false);
  assert.equal(chips.week.hidden, false);
  assert.equal(chips.ttft.hidden, true);
  assert.equal(chips.ttft.getAttribute('data-pv-mf'), '1');
  assert.equal(chips.cache.hidden, true);
  assert.equal(chips.cache.getAttribute('data-pv-mf'), '1');

  assert.ok(attachedCfg, 'cardLayout.attach must receive context');
  const lastSync = syncedCfgs[syncedCfgs.length - 1];
  assert.equal(lastSync.cfgOrder, 'ttft,speed,cache');
  assert.deepEqual(lastSync.cfgItems, { speed: true, ttft: false, cache: false });

  // Trigger onOrderChange and verify __agPrismWriteEpoch + __agPrismSetting + root attribute
  lastSync.onOrderChange(['cache', 'speed', 'ttft']);
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-telemetry-card-order'), 'cache,speed,ttft');
  assert.equal(win.__agPrismWriteEpoch, 1);
  assert.equal(settingCalls.length, 1);
  assert.deepEqual(settingCalls[0], { key: 'telemetryCardOrder', value: 'cache,speed,ttft', clientEpoch: 1 });

  // Clear telemetry-metrics -> chips restore cleanly
  doc.documentElement.setAttribute('data-ag-cs-telemetry-metrics', '');
  await bridge.sync();
  assert.equal(chips.ttft.hidden, false);
  assert.equal(chips.ttft.hasAttribute('data-pv-mf'), false);
  assert.equal(chips.cache.hidden, false);

  // Verify layout module handles cfgOrder="" and cfgItems=null resets
  const { buildPulseStatusBar } = createPulseMockEnv();
  const hostLay = buildPulseStatusBar();
  const laySr = hostLay.shadowRoot;
  const layCd = laySr.getElementById('context-card');
  const layHd = laySr.querySelector('.heading');
  const layBw = doc.createElement('div');
  const layQe = doc.createElement('div');
  layCd.appendChild(layBw);
  layCd.appendChild(layQe);
  const layCtx = {
    sr: laySr,
    cd: layCd,
    hd: layHd,
    bw: layBw,
    qE: layQe,
    doc,
    win,
    storage: win.localStorage,
    st: { f: 0.2, rt: [0.1, 0.05, 0.05] },
    rE: doc.createElement('div'),
    qK: doc.createElement('div'),
    kS: (n) => `${n}`,
    fS: (s) => `${s}s`,
    T: (i) => `T${i}`,
    cs: ['#111', '#222', '#333'],
    cfgOrder: 'quota,perf,ctx',
    cfgItems: { speed: true, ttft: true, cache: false },
  };
  const layState = layoutMod.attach(layCtx);
  assert.ok(layState, 'layoutMod.attach must initialize layout state');
  layoutMod.sync({ ...layCtx, cfgOrder: 'quota,perf,ctx', cfgItems: { speed: true, ttft: true, cache: false } });
  assert.equal(layState.cO, 'quota,perf,ctx');
  assert.deepEqual(layState.p.order, ['quota', 'perf', 'ctx']);
  assert.equal(layState.p.items.cache, false);
  assert.equal(layState.K.cache[0].hidden, true);
  layoutMod.sync({ ...layCtx, cfgOrder: '', cfgItems: null });
  assert.equal(layState.cO, '', 'cfgOrder="" must clear cached override');
  assert.equal(layState.p.items.cache, true, 'cfgItems=null must restore default item visibility');
  assert.equal(layState.K.cache[0].hidden, false, 'cfgItems=null must unhide cache KPI');
  layoutMod.detach(laySr);

  // Verify inline-fallback syncs telemetryCardOrder into getState()
  const fbCtrl = inlineMod.createTelemetryController({ window: win, document: doc });
  t.after(() => fbCtrl.destroy());
  fbCtrl.sync({ telemetryCardOrder: 'cache,ttft,speed' });
  assert.equal(fbCtrl.getState().telemetryCardOrder, 'cache,ttft,speed');
});

test('pulse-vial-bridge updates pre-reset quota on expired resetAt and shares latest quotaUpdatedAt across conversations', async (t) => {
  const cidA = 'aaaaaaaa-2222-4333-8444-555555555555';
  const cidB = 'bbbbbbbb-2222-4333-8444-555555555555';
  const { win, doc, getPulseHost } = createPulseMockEnv({ cascadeId: cidA });
  const host = getPulseHost();
  doc.documentElement.setAttribute('data-ag-cs-lang', 'en');
  host.shadowRoot.getElementById('context-card').hidden = false;

  const now = Date.now();
  const futureReset = new Date(now + 4 * 86400_000).toISOString();
  const pastReset = new Date(now - 5000).toISOString();

  // Seed __agPrismMetricsLast for cidA with older pre-reset quota (48% + expired:false + past resetAt)
  win.__agPrismMetricsLast = new Map([
    [cidA, {
      at: now,
      inc: true,
      sig: 'sig-a',
      snap: {
        connection: 'live',
        quotaContext: 'acct-shared',
        quotaUpdatedAt: new Date(now - 3600_000).toISOString(),
        speed: { model: 'Gemini 4 Neon', context: { usedFraction: 0.3, sampledAt: now } },
        groups: [{
          id: 'gemini',
          name: 'Gemini Models',
          windows: {
            '5h': { available: true, remaining: 0.9, expired: false, resetAt: futureReset },
            weekly: { available: true, remaining: 0.48, expired: false, resetAt: pastReset },
          },
        }],
      },
    }],
  ]);
  win.__agPrismMetricsLast.quotaContext = 'acct-shared';

  let nextSnap = win.__agPrismMetricsLast.get(cidA).snap;
  win.agPulseHost = { getMetrics: async () => nextSnap };

  const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
  t.after(() => bridge.destroy());

  await bridge.sync(1);
  let rows = host.shadowRoot.querySelectorAll('.pv-qrow');
  assert.equal(rows.length, 2);
  assert.equal(rows[1].querySelector('.pv-qval').textContent, '100% · Resetting soon', 'Expired resetAt must clamp weekly quota to 100% even if cached expired:false and remaining:0.48');

  // Switch to cidB and receive newer quotaUpdatedAt (94% weekly)
  host.setAttribute('data-cascade-id', cidB);
  nextSnap = {
    connection: 'live',
    quotaContext: 'acct-shared',
    quotaUpdatedAt: new Date(now).toISOString(),
    speed: { model: 'Gemini 4 Hydrogen', context: { usedFraction: 0.4, sampledAt: now + 100 } },
    groups: [{
      id: 'gemini',
      name: 'Gemini Models',
      windows: {
        '5h': { available: true, remaining: 0.78, expired: false, resetAt: futureReset },
        weekly: { available: true, remaining: 0.94, expired: false, resetAt: futureReset },
      },
    }],
  };
  await bridge.sync();
  rows = host.shadowRoot.querySelectorAll('.pv-qrow');
  assert.equal(rows[1].querySelector('.pv-qval').textContent.startsWith('94%'), true);

  // Switch back to cidA hitting warm cache (bg=1) whose per-conv entry had old 48% -> must render newest 94%
  host.setAttribute('data-cascade-id', cidA);
  await bridge.sync(1);
  rows = host.shadowRoot.querySelectorAll('.pv-qrow');
  assert.equal(rows[1].querySelector('.pv-qval').textContent.startsWith('94%'), true, 'Cached older conversation must inherit latest account quotaUpdatedAt groups');
});

test('telemetry-popover-layout KPI strip uses flex sizing so wider cache metrics do not clip', () => {
  const layoutMod = require('../vendor/pulse-dashboard/telemetry-popover-layout.js');
  const { win, doc, buildPulseStatusBar } = createPulseMockEnv();
  const host = buildPulseStatusBar();
  const sr = host.shadowRoot;
  const cd = sr.getElementById('context-card');
  const hd = sr.querySelector('.heading');
  const bw = doc.createElement('div');
  const qE = doc.createElement('div');
  cd.appendChild(bw);
  cd.appendChild(qE);

  const state = layoutMod.attach({ sr, cd, hd, bw, qE, doc, win, storage: win.localStorage, st: { f: 0.2 } });
  assert.ok(state, 'layoutMod.attach must succeed');
  try {
    const styleEl = sr.querySelector('style[data-ag-cs-pulse-layout-style="1"]');
    assert.ok(styleEl, 'layout style element must be injected');
    const css = styleEl.textContent;
    const kpisRule = css.match(/(?:^|\})\.pvl-kpis\{([^}]+)\}/);
    assert.ok(kpisRule, '.pvl-kpis rule must exist');
    assert.equal(kpisRule[1].includes('display:flex'), true, '.pvl-kpis must use display:flex');
    assert.equal(kpisRule[1].includes('grid-template-columns'), false, '.pvl-kpis must not use grid-template-columns');

    const kpiRule = css.match(/(?:^|\})\.pvl-kpi\{([^}]+)\}/);
    assert.ok(kpiRule, '.pvl-kpi rule must exist');
    assert.equal(kpiRule[1].includes('flex:1 1 auto'), true, '.pvl-kpi must use flex:1 1 auto');
    assert.equal(kpiRule[1].includes('min-width:0'), true, '.pvl-kpi must retain min-width:0');
  } finally {
    layoutMod.detach(sr);
  }
});

test('Optimization 4: pulse-vial-bridge pt()/h() and inline-fallback fitC()/opC() execute getBoundingClientRect strictly BEFORE style writes', async () => {
  const inlineMod = require('../vendor/pulse-dashboard/inline-fallback.js');
  const { win, doc, getPulseHost } = createPulseMockEnv();
  const host = getPulseHost();
  const card = host.shadowRoot.getElementById('context-card');

  const box = doc.createElement('div');
  box.className = 'surface-composer-card';
  box.appendChild(host);
  doc.body.appendChild(box);
  win.innerWidth = 420;

  const opLog = [];
  const origCardRect = card.getBoundingClientRect.bind(card);
  card.getBoundingClientRect = () => {
    opLog.push('read:card');
    return { ...origCardRect(), left: 100, top: 80, right: 496, bottom: 320, width: 396, height: 240 };
  };
  box.getBoundingClientRect = () => {
    opLog.push('read:box');
    return { left: 0, top: 0, right: 410, bottom: 80, width: 410, height: 80 };
  };
  const origSetProp = card.style.setProperty;
  card.style.setProperty = (k, v, p) => {
    opLog.push(`write:style:${k}`);
    return origSetProp(k, v, p);
  };
  const origSetAttr = card.setAttribute.bind(card);
  card.setAttribute = (k, v) => {
    opLog.push(`write:attr:${k}`);
    return origSetAttr(k, v);
  };

  win.agPulseHost = {
    getMetrics: async () => ({
      connection: 'live',
      speed: {
        tps: 40, latestTps: 40, ttftSeconds: 0.5,
        context: { usedFraction: 0.5, usedTokens: 256000, maxTokens: 512000, model: 'Gemini 4 Neon', sampledAt: Date.now() },
      },
      groups: [],
    }),
  };

  const bridge = bridgeMod.mountPulseVialBridge({ win, doc, vialCore, autoPoll: false, allowMultiple: true });
  try {
    card.hidden = false;
    opLog.length = 0;
    await bridge.sync();
    const firstWriteIdx = opLog.findIndex((e) => e.startsWith('write:'));
    const readsAfterWrite = firstWriteIdx >= 0 ? opLog.slice(firstWriteIdx + 1).filter((e) => e.startsWith('read:')) : [];
    assert.equal(readsAfterWrite.length, 0, `pulse-vial-bridge must complete all getBoundingClientRect reads BEFORE style writes (ops=${opLog.join(',')})`);
  } finally {
    bridge.destroy();
  }

  // Now verify inline-fallback fitC()/opC() performs all gBR reads BEFORE max-width/margin-right writes
  const env2 = createPulseMockEnv();
  const footer2 = env2.doc.createElement('div');
  footer2.className = 'agy-composer-footer flex items-center';
  footer2.getBoundingClientRect = () => ({ left: 0, top: 0, right: 420, bottom: 40, width: 420, height: 40 });
  footer2.appendChild(env2.doc.createElement('div'));
  footer2.appendChild(env2.doc.createElement('button'));
  env2.doc.body.appendChild(footer2);
  env2.win.innerWidth = 430;
  const ctl2 = inlineMod.createTelemetryController({ window: env2.win, document: env2.doc });
  try {
    ctl2.sync({ telemetryModule: 'on', language: 'en' });
    env2.win.stepRaf(16);
    const bar2 = env2.doc.getElementById('ag-prism-pulse-bar');
    const card2 = bar2.shadowRoot.getElementById('context-card');
    const chip2 = bar2.shadowRoot.querySelector('[data-card="context"]');
    const ops2 = [];
    bar2.getBoundingClientRect = () => { ops2.push('read:bar'); return { left: 260, right: 410, width: 150, height: 24 }; };
    card2.getBoundingClientRect = () => { ops2.push('read:card'); return { left: 110, right: 450, width: 340, height: 220 }; };
    const origStyle2 = card2.style;
    Object.defineProperty(card2, 'style', {
      configurable: true,
      get: () => ({
        setProperty(k, v, p) { ops2.push(`write:${k}`); return origStyle2.setProperty(k, v, p); },
        getPropertyValue: (k) => origStyle2.getPropertyValue(k),
        removeProperty: (k) => origStyle2.removeProperty(k),
      }),
    });

    chip2.dispatchEvent({ type: 'click' });
    assert.equal(ops2.length, 0, 'opC with requestAnimationFrame must defer fitC measurement to rAF instead of forcing synchronous reflow right after hidden=false');
    env2.win.stepRaf(32);
    const wIdx = ops2.findIndex((x) => x.startsWith('write:'));
    const rAfterW = wIdx >= 0 ? ops2.slice(wIdx + 1).filter((x) => x.startsWith('read:')) : [];
    assert.ok(wIdx > 0 && rAfterW.length === 0, `fitC inside rAF must finish all gBR reads BEFORE max-width/margin-right writes (ops=${ops2.join(',')})`);
  } finally {
    ctl2.destroy();
  }
});

test('P1-7 regression: inline-fallback fitC prevents left overflow when narrow pane widens while card stays open & clamped', async () => {
  const inlineMod = require(path.join(ROOT_DIR, 'vendor', 'pulse-dashboard', 'inline-fallback.js'));
  const env = createPulseMockEnv();
  env.win.innerWidth = 1200;

  let paneRight = 360;
  let roCb = null;
  env.win.ResizeObserver = class {
    constructor(cb) { roCb = cb; }
    observe() {}
    disconnect() {}
  };

  const pane = env.doc.createElement('div');
  pane.setAttribute('data-testid', 'conversation-view');
  pane.getBoundingClientRect = () => ({ left: 100, top: 0, right: paneRight, bottom: 700, width: paneRight - 100, height: 700 });
  const footer = env.doc.createElement('div');
  footer.className = 'agy-composer-footer flex items-center';
  footer.getBoundingClientRect = () => ({ left: 108, top: 650, right: paneRight - 8, bottom: 690, width: (paneRight - 108) - 8, height: 40 });
  footer.appendChild(env.doc.createElement('div'));
  footer.appendChild(env.doc.createElement('button'));
  pane.appendChild(footer);
  env.doc.body.appendChild(pane);

  const ctl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  try {
    ctl.sync({ telemetryModule: 'on', language: 'en' });
    env.win.stepRaf(16);
    const bar = env.doc.getElementById('ag-prism-pulse-bar');
    const card = bar.shadowRoot.getElementById('context-card');
    const chip = bar.shadowRoot.querySelector('[data-card="context"]');

    // Pill right edge stays anchored at 352; natural CSS card width is 296 (tier 4) or 304
    bar.getBoundingClientRect = () => ({ left: 262, right: 352, width: 90, height: 24 });
    const computeCardRect = () => {
      const mwRaw = parseFloat(card.style.getPropertyValue('max-width'));
      const mrRaw = parseFloat(card.style.getPropertyValue('margin-right')) || 0;
      const isT4 = /(?:^|\s)4(?:\s|$)/.test(bar.getAttribute('data-t') || '');
      const natW = isT4 ? 296 : 304;
      const w = Number.isFinite(mwRaw) && mwRaw > 0 ? Math.min(natW, mwRaw) : natW;
      const right = 352 - mrRaw;
      return { left: right - w, right, width: w, height: 220 };
    };
    card.getBoundingClientRect = computeCardRect;

    chip.dispatchEvent({ type: 'click' });
    env.win.stepRaf(32);
    const firstRect = computeCardRect();
    assert.ok(firstRect.left >= 108 && firstRect.right <= 352, `Narrow pane [100,360] card must stay within [108,352], got [${firstRect.left},${firstRect.right}]`);

    // Widen pane [100, 360] -> [100, 480] with anchor staying at right=352
    paneRight = 480;
    if (roCb) roCb([{ target: footer, contentRect: { width: 364 } }]);
    env.win.stepRaf(48);
    const wideRect = computeCardRect();
    assert.ok(wideRect.left >= 108, `Widened pane [100,480] must NOT overflow left of minL=108, got left=${wideRect.left}`);
    assert.ok(wideRect.right <= 472, `Widened pane [100,480] must NOT overflow right of maxR=472, got right=${wideRect.right}`);
  } finally {
    ctl.destroy();
  }
});

test('Fix 1 regression: pulse-vial-bridge handles non-concat-spreadable NodeList from ShadowRoot.querySelectorAll without TypeError', async (t) => {
  const { win, doc, getPulseHost } = createPulseMockEnv();
  const host = getPulseHost();
  const sr = host.shadowRoot;

  // Inject legacy style/injected elements AND a nested #usage-dashboard ShadowRoot so C0(r) exercises both sides of concat()
  const staleStyle = doc.createElement('style');
  staleStyle.setAttribute('data-ag-cs-pulse-style', '1');
  sr.appendChild(staleStyle);
  const staleInjected = doc.createElement('span');
  staleInjected.setAttribute('data-ag-cs-pulse-injected', '1');
  sr.appendChild(staleInjected);

  const udHost = doc.createElement('div');
  udHost.setAttribute('id', 'usage-dashboard');
  const udInner = doc.createElement('div');
  const udSr = udInner.attachShadow({ mode: 'open' });
  const udStaleStyle = doc.createElement('style');
  udStaleStyle.setAttribute('data-ag-cs-pulse-style', '1');
  udSr.appendChild(udStaleStyle);
  udHost.appendChild(udInner);
  sr.appendChild(udHost);

  const toFakeNodeList = (items) => {
    const nl = {
      length: items.length,
      item: (i) => items[i] || null,
      forEach: (cb, thisArg) => items.forEach((v, i) => cb.call(thisArg, v, i, nl)),
      [Symbol.iterator]: () => items[Symbol.iterator](),
    };
    for (let i = 0; i < items.length; i += 1) nl[i] = items[i];
    return nl;
  };
  for (const rootObj of [sr, udSr]) {
    const origQsa = rootObj.querySelectorAll.bind(rootObj);
    rootObj.querySelectorAll = (sel) => toFakeNodeList(origQsa(sel));
  }

  // Confirm mock accurately reproduces Chromium NodeList ([].concat(nl) === [nl], no .remove())
  const sampleNl = sr.querySelectorAll('[data-ag-cs-pulse-style="1"]');
  assert.equal(sampleNl[Symbol.isConcatSpreadable], undefined);
  assert.equal(typeof sampleNl.remove, 'undefined');
  assert.equal([].concat(sampleNl)[0], sampleNl);

  win.agPulseHost = {
    getMetrics: async () => ({
      connection: 'live',
      quotaContext: 'nl-test',
      groups: [],
      speed: { tps: 88, latestTps: 88, ttftSeconds: 0.4, context: { usedFraction: 0.25, usedTokens: 128000, maxTokens: 512000, model: 'Gemini 4 Carbon (High)', sampledAt: Date.now() } },
    }),
  };

  const inst = bridgeMod.mountPulseVialBridge({ win, doc, vialCore, autoPoll: false, allowMultiple: true });
  t.after(() => inst.destroy());

  const dbg = await inst.sync();
  assert.equal(dbg.attached, true, 'pulse-vial-bridge must attach cleanly when ShadowRoot.querySelectorAll returns native NodeList');
  assert.equal(dbg.vialMounted, true);
  assert.equal(staleInjected.parentNode, null, 'stale injected node must be removed cleanly');
  assert.equal(udStaleStyle.parentNode, null, 'stale #usage-dashboard style must be removed cleanly');
});

test('telemetry-popover-layout never renders stray "0" text nodes inside gear button, deck, block, or kpi wrappers', async (t) => {
  const layoutMod = require(path.join(ROOT_DIR, 'vendor', 'pulse-dashboard', 'telemetry-popover-layout.js'));
  const env = createPulseMockEnv();
  const { doc } = env;
  const sr = env.getPulseHost().shadowRoot;
  const cd = sr.getElementById('context-card');
  const hd = doc.createElement('div');
  hd.className = 'pv-hd';
  const acts = doc.createElement('div');
  acts.className = 'pv-acts';
  const closeBtn = doc.createElement('button');
  closeBtn.className = 'pv-btn';
  acts.appendChild(closeBtn);
  hd.appendChild(acts);
  cd.appendChild(hd);
  const bw = doc.createElement('div');
  const qE = doc.createElement('div');

  const h = layoutMod.attach({ sr, cd, hd, bw, qE, doc, win: env.win, storage: env.storage });
  t.after(() => layoutMod.detach(sr));
  assert.ok(h, 'popover layout must attach cleanly');

  const hasDirectZeroText = (el) => el.textContent === '0';
  assert.equal(hasDirectZeroText(sr.querySelector('.pvl-gear-btn')), false, '.pvl-gear-btn must not contain stray "0" text');
  assert.equal(hasDirectZeroText(sr.querySelector('.pvl-deck')), false, '.pvl-deck must not contain stray "0" text');
  for (const el of [...sr.querySelectorAll('.pvl-blk'), ...sr.querySelectorAll('.pvl-kpi'), ...sr.querySelectorAll('.pvl-comp'), ...sr.querySelectorAll('.pvl-m')]) {
    assert.equal(hasDirectZeroText(el), false, `${el.className} must not contain stray "0" text`);
  }
});

test('pulse-vial-bridge persists telemetryVialMode via __agPrismSetting and hydrates cross-port from root attribute', async (t) => {
  const env = createPulseMockEnv();
  const { win, doc } = env;
  const host = env.getPulseHost();
  const sr = host.shadowRoot;
  const card = sr.getElementById('context-card');
  card.hidden = false;

  const settingCalls = [];
  win.__agPrismSetting = (raw) => settingCalls.push(JSON.parse(raw));
  doc.documentElement.setAttribute('data-ag-cs-telemetry-vial-mode', 'bar');

  // Empty localStorage simulates a fresh random localhost port after Antigravity restart
  assert.equal(env.storage.getItem('agCs.pulseVialMode.v1'), null);

  const bridge = bridgeMod.mountPulseVialBridge({
    win,
    doc,
    storage: env.storage,
    autoPoll: false,
    allowMultiple: true,
  });
  t.after(() => bridge.destroy());

  const dbgInit = await bridge.sync();
  assert.equal(dbgInit.mode, 'bar', 'must hydrate bar mode from root config attr even when localStorage is empty');
  assert.equal(host.getAttribute('data-pv-mode'), 'bar');
  assert.equal(card.getAttribute('data-ag-pulse-vial-mode'), 'bar');

  // Toggle back to vial via button -> persists to both localStorage and __agPrismSetting
  const toggleBtn = sr.querySelector('[data-ag-pulse-vial-toggle="1"]');
  assert.ok(toggleBtn, 'vial toggle button must exist');
  toggleBtn.dispatchEvent({ type: 'click' });
  assert.equal(bridge.getDebugState().mode, 'vial');
  assert.equal(env.storage.getItem('agCs.pulseVialMode.v1'), 'vial');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-telemetry-vial-mode'), 'vial');
  assert.deepEqual(settingCalls[0], { key: 'telemetryVialMode', value: 'vial', clientEpoch: 1 });

  // Toggle back to bar via setVialEnabled(false) -> persists bar
  bridge.setVialEnabled(false);
  assert.equal(bridge.getDebugState().mode, 'bar');
  assert.equal(env.storage.getItem('agCs.pulseVialMode.v1'), 'bar');
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-telemetry-vial-mode'), 'bar');
  assert.deepEqual(settingCalls[1], { key: 'telemetryVialMode', value: 'bar', clientEpoch: 2 });

  // External config update on root attribute live-syncs mode and localStorage
  doc.documentElement.setAttribute('data-ag-cs-telemetry-vial-mode', 'vial');
  await bridge.sync();
  assert.equal(bridge.getDebugState().mode, 'vial');
  assert.equal(env.storage.getItem('agCs.pulseVialMode.v1'), 'vial');
});
