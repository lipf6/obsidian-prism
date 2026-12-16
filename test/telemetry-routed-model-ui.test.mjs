import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const skinMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'capsule-skin.js'));
const layoutMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'telemetry-popover-layout.js'));
const bridgeMod = require(path.join(ROOT, 'pulse-vial-bridge.js'));

function createMockUiEnv() {
  const docListeners = new Map();
  const winListeners = new Map();
  const store = new Map();

  const addL = (m, t, f) => { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(f); };
  const remL = (m, t, f) => m.get(t)?.delete(f);
  const emitL = (m, t, ev = {}) => { for (const f of [...(m.get(t) || [])]) f({ type: t, ...ev }); };

  function matchSingle(el, token) {
    let rest = token.trim();
    if (!rest) return false;
    const tagM = rest.match(/^[a-zA-Z0-9-]+/);
    if (tagM) {
      if (el.tagName !== tagM[0].toUpperCase()) return false;
      rest = rest.slice(tagM[0].length);
    }
    for (const m of rest.matchAll(/#([a-zA-Z0-9_-]+)/g)) {
      if (el.getAttribute('id') !== m[1]) return false;
    }
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean);
      if (!cls.includes(m[1])) return false;
    }
    for (const m of rest.matchAll(/\[([a-zA-Z0-9_-]+)(?:=["']?([^"'\]]*)["']?)?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      if (m[2] !== undefined && (el.getAttribute(m[1]) || '') !== m[2]) return false;
    }
    return true;
  }

  function matchChain(el, sel) {
    const parts = sel.trim().split(/\s+/).filter(Boolean);
    if (!parts.length || !matchSingle(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i -= 1) {
      let ok = false;
      while (cur) {
        if (matchSingle(cur, parts[i])) { ok = true; cur = cur.parentElement; break; }
        cur = cur.parentElement;
      }
      if (!ok) return false;
    }
    return true;
  }

  const matchesSel = (el, sel) => String(sel).split(',').some((p) => matchChain(el, p.trim()));
  const walk = (root, cb) => { for (const c of root.children || []) { cb(c); walk(c, cb); } };

  function mkNode(tag, ownerDoc) {
    const attrs = new Map();
    const listeners = new Map();
    const styleProps = new Map();
    const style = {
      setProperty(k, v) { styleProps.set(k, String(v)); this[k] = String(v); },
      getPropertyValue(k) { return styleProps.get(k) || ''; },
      removeProperty(k) { styleProps.delete(k); delete this[k]; },
    };
    const classList = {
      add(...cs) {
        const s = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean));
        cs.forEach((c) => s.add(c));
        attrs.set('class', [...s].join(' '));
      },
      remove(...cs) {
        const s = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean));
        cs.forEach((c) => s.delete(c));
        attrs.set('class', [...s].join(' '));
      },
      contains(c) { return (attrs.get('class') || '').split(/\s+/).filter(Boolean).includes(c); },
    };
    const el = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      ownerDocument: ownerDoc,
      children: [],
      parentNode: null,
      parentElement: null,
      shadowRoot: null,
      isConnected: true,
      textContent: '',
      hidden: false,
      style,
      classList,
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return attrs.get('class') || ''; },
      set className(v) { if (v) attrs.set('class', String(v)); else attrs.delete('class'); },
      get firstChild() { return this.children[0] || null; },
      get firstElementChild() { return this.children[0] || null; },
      get nextSibling() {
        const p = this.parentNode;
        if (!p) return null;
        const idx = p.children.indexOf(this);
        return idx >= 0 ? p.children[idx + 1] || null : null;
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(child) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        child.parentElement = this.nodeType === 1 ? this : null;
        this.children.push(child);
        return child;
      },
      insertBefore(child, ref) {
        if (!ref) return this.appendChild(child);
        if (child.parentNode) child.parentNode.removeChild(child);
        const idx = this.children.indexOf(ref);
        child.parentNode = this;
        child.parentElement = this.nodeType === 1 ? this : null;
        if (idx >= 0) this.children.splice(idx, 0, child);
        else this.children.push(child);
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
        child.parentNode = null;
        child.parentElement = null;
        return child;
      },
      remove() { this.parentNode?.removeChild(this); },
      matches(sel) { return matchesSel(this, sel); },
      closest(sel) {
        let cur = this;
        while (cur && cur.nodeType === 1) {
          if (matchesSel(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(sel) {
        let hit = null;
        walk(this, (n) => { if (!hit && matchesSel(n, sel)) hit = n; });
        return hit;
      },
      querySelectorAll(sel) {
        const out = [];
        walk(this, (n) => { if (matchesSel(n, sel)) out.push(n); });
        return out;
      },
      getElementById(id) {
        let hit = null;
        walk(this, (n) => { if (!hit && n.getAttribute('id') === id) hit = n; });
        return hit;
      },
      getBoundingClientRect() { return { left: 100, top: 80, right: 480, bottom: 320, width: 380, height: 240 }; },
      addEventListener(t, fn) { addL(listeners, t, fn); },
      removeEventListener(t, fn) { remL(listeners, t, fn); },
      dispatchEvent(ev) {
        let stopped = false;
        const e = {
          target: this,
          preventDefault() {},
          stopPropagation() { stopped = true; },
          ...ev,
        };
        let cur = this;
        while (cur && !stopped) {
          emitL(cur._listeners || listeners, e.type, e);
          if (e.bubbles === false) break;
          cur = cur.parentElement;
        }
      },
      _listeners: listeners,
      attachShadow() {
        const sr = mkNode('shadow-root', ownerDoc);
        sr.nodeType = 11;
        sr.host = el;
        el.shadowRoot = sr;
        return sr;
      },
    };
    return el;
  }

  const doc = {
    hidden: false,
    documentElement: null,
    head: null,
    body: null,
    defaultView: null,
    createElement(tag) { return mkNode(tag, doc); },
    createElementNS(_ns, tag) { return mkNode(tag, doc); },
    getElementById(id) { return doc.documentElement.getElementById(id); },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
    addEventListener(t, fn) { addL(docListeners, t, fn); },
    removeEventListener(t, fn) { remL(docListeners, t, fn); },
  };
  doc.documentElement = mkNode('html', doc);
  doc.head = mkNode('head', doc);
  doc.body = mkNode('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const localStorage = {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
  };
  const win = {
    document: doc,
    localStorage,
    innerWidth: 1280,
    innerHeight: 800,
    location: { href: 'http://localhost/c/11111111-aaaa-4111-8111-111111111111', pathname: '/c/11111111-aaaa-4111-8111-111111111111' },
    navigator: { language: 'en-US', languages: ['en-US'] },
    setTimeout,
    clearTimeout,
    addEventListener(t, fn) { addL(winListeners, t, fn); },
    removeEventListener(t, fn) { remL(winListeners, t, fn); },
    __agCsPulseCardLayout: layoutMod,
  };
  doc.defaultView = win;

  function buildFallbackBar({ openCard = true } = {}) {
    const conv = doc.createElement('div');
    conv.setAttribute('data-testid', 'conversation-view');
    conv.setAttribute('data-cascade-id', '11111111-aaaa-4111-8111-111111111111');
    doc.body.appendChild(conv);
    const parts = skinMod.createFallbackDom(doc, {
      id: 'ag-prism-pulse-bar',
      'data-ag-prism-fallback': '1',
      'data-ag-prism-pulse-bar': 'true',
    }, skinMod.FB_I18N.en);
    if (openCard) parts.xD.hidden = false;
    conv.appendChild(parts.host);
    return { conv, parts };
  }

  return { win, doc, localStorage, store, buildFallbackBar };
}

test('S109-2 capsule-skin & telemetry-popover-layout: normal routedModel, offline fallback, gray-test mismatch badge & quota-group zero regression', () => {
  const { win, buildFallbackBar } = createMockUiEnv();
  const { parts } = buildFallbackBar({ openCard: false });
  const sr = parts.sr;

  const groups = [
    { id: 'gemini-pro', name: 'Gemini', windows: { '5h': { available: true, remaining: 0.82 } } },
    { id: 'claude-pool', name: 'Claude', windows: { '5h': { available: true, remaining: 0.41 } } },
  ];

  // 1) Normal routedModel (routeMismatch=false): shows routedModel, zero footprint on #context-route-mm, full hover tooltip
  skinMod.paintFallbackDom(parts, {
    groups,
    speed: {
      model: 'Gemini 4 Hydrogen (High)',
      routedModel: 'gemini-4-hydrogen',
      selectedModel: 'Gemini 4 Hydrogen (High)',
      modelEnum: 'MODEL_PLACEHOLDER_M512',
      routeMismatch: false,
      avgCacheRate: 0.72,
      latestCacheRate: 0.85,
      context: {
        model: 'Gemini 4 Hydrogen (High)',
        routedModel: 'gemini-4-hydrogen',
        selectedModel: 'Gemini 4 Hydrogen (High)',
        modelEnum: 'MODEL_PLACEHOLDER_M512',
        routeMismatch: false,
        usedTokens: 50000,
        maxTokens: 512000,
        usedFraction: 0.1,
      },
    },
  }, 0, { win, str: skinMod.FB_I18N.en, mSet: null, qm: 'compact', isLe: false, cardOpen: false });

  const mmEl = sr.getElementById('context-route-mm');
  const mEl = sr.getElementById('context-model');
  assert.ok(mmEl, 'createFallbackDom must include #context-route-mm');
  assert.equal(mmEl.hidden, true, 'normal route must keep #context-route-mm hidden (0px footprint)');
  assert.equal(parts.xC.hasAttribute('data-route-mismatch'), false);
  assert.equal(parts.xC.hasAttribute('title'), false);
  assert.equal(mEl.textContent, 'gemini-4-hydrogen');
  assert.equal(mEl.hasAttribute('data-mismatch'), false);
  assert.equal(mEl.getAttribute('title'), 'Selected: Gemini 4 Hydrogen (High) | Routed: gemini-4-hydrogen (MODEL_PLACEHOLDER_M512)');
  assert.equal(sr.getElementById('five-balance').textContent, '82%', 'Gemini quota group must match');
  assert.equal(sr.getElementById('cache-rate').textContent, '85.0%', 'must honor sp.latestCacheRate');

  // 2) Gray-test mismatch (routeMismatch=true): shows amber badge + tooltip + quota group still follows qModel (Claude)
  skinMod.paintFallbackDom(parts, {
    groups,
    speed: {
      model: 'Claude Sonnet 4.6',
      routedModel: 'gemini-4-carbon',
      selectedModel: 'Claude Sonnet 4.6',
      modelEnum: 'MODEL_PLACEHOLDER_M530',
      routeMismatch: true,
      context: {
        model: 'Claude Sonnet 4.6',
        routedModel: 'gemini-4-carbon',
        selectedModel: 'Claude Sonnet 4.6',
        modelEnum: 'MODEL_PLACEHOLDER_M530',
        routeMismatch: true,
        usedTokens: 60000,
        maxTokens: 200000,
        usedFraction: 0.3,
      },
    },
  }, 0, { win, str: skinMod.FB_I18N.en, mSet: null, qm: 'compact', isLe: false, cardOpen: false });

  const expectedTip = 'Selected: Claude Sonnet 4.6 | Routed: gemini-4-carbon (MODEL_PLACEHOLDER_M530)';
  assert.equal(mmEl.hidden, false, 'routeMismatch must reveal #context-route-mm');
  assert.equal(mmEl.textContent, '\u26a1');
  assert.equal(mmEl.getAttribute('title'), expectedTip);
  assert.equal(parts.xC.getAttribute('data-route-mismatch'), '1');
  assert.equal(parts.xC.getAttribute('title'), expectedTip);
  assert.equal(mEl.textContent, 'Claude Sonnet 4.6 \u2192 \u26a1 gemini-4-carbon');
  assert.equal(mEl.getAttribute('data-mismatch'), '1');
  assert.equal(mEl.getAttribute('title'), expectedTip);
  assert.equal(sr.getElementById('five-balance').textContent, '41%', 'quota group must still resolve via qModel without regression');

  // 3) Offline / legacy fallback (no routedModel): displays selectedModel || model cleanly and hides mismatch indicator
  skinMod.paintFallbackDom(parts, {
    groups,
    speed: {
      model: 'Gemini 4 Pro',
      context: { model: 'Gemini 4 Pro', usedTokens: 10000, maxTokens: 512000, usedFraction: 0.02 },
    },
  }, 0, { win, str: skinMod.FB_I18N.en, mSet: null, qm: 'compact', isLe: true, cardOpen: false });
  assert.equal(mmEl.hidden, true);
  assert.equal(parts.xC.hasAttribute('data-route-mismatch'), false);
  assert.equal(mEl.textContent, 'Gemini 4 Pro');
  assert.equal(mEl.hasAttribute('data-mismatch'), false);
  assert.equal(mEl.hasAttribute('title'), false);
});

test('S109-2 pulse-vial-bridge + telemetry-popover-layout end-to-end routed model, gray-test indicator, and external bar lazy injection', async () => {
  const { win, doc, buildFallbackBar } = createMockUiEnv();
  const { parts } = buildFallbackBar({ openCard: true });
  const sr = parts.sr;

  let currentSnap = {
    connection: 'live',
    quotaContext: 'acct-1',
    groups: [],
    speed: {
      conversationId: '11111111-aaaa-4111-8111-111111111111',
      model: 'Gemini 4 Hydrogen (High)',
      routedModel: 'gemini-4-hydrogen-tiered-high',
      selectedModel: 'Gemini 4 Hydrogen (High)',
      modelEnum: 'MODEL_PLACEHOLDER_M530',
      routeMismatch: true,
      latestCacheRate: 0.884,
      avgCacheRate: 0.712,
      tps: 92.5,
      ttftSeconds: 0.42,
      context: {
        model: 'Gemini 4 Hydrogen (High)',
        routedModel: 'gemini-4-hydrogen-tiered-high',
        selectedModel: 'Gemini 4 Hydrogen (High)',
        modelEnum: 'MODEL_PLACEHOLDER_M530',
        routeMismatch: true,
        usedTokens: 120000,
        maxTokens: 512000,
        usedFraction: 0.234,
        sampledAt: Date.now(),
      },
    },
  };
  win.agPulseHost = { getMetrics: async () => currentSnap };

  const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
  try {
    const dbg = await bridge.sync();
    assert.equal(dbg.model, 'Gemini 4 Hydrogen (High)');
    assert.equal(dbg.routedModel, 'gemini-4-hydrogen-tiered-high');
    assert.equal(dbg.selectedModel, 'Gemini 4 Hydrogen (High)');
    assert.equal(dbg.routeMismatch, true);

    const mmEl = sr.getElementById('context-route-mm');
    assert.equal(mmEl.hidden, false, 'bridge pt() must unhide #context-route-mm when routeMismatch=true');
    assert.equal(parts.xC.getAttribute('data-route-mismatch'), '1');

    const modelRow = sr.querySelector('[data-pvl-item="model"]');
    const mSel = modelRow.querySelector('.pvl-msel');
    const mBadge = modelRow.querySelector('.pvl-mbadge');
    const mTxt = modelRow.querySelector('.pvl-mtxt');
    const expectedTip = 'Selected: Gemini 4 Hydrogen (High) | Routed: gemini-4-hydrogen-tiered-high (MODEL_PLACEHOLDER_M530)';
    assert.equal(modelRow.getAttribute('data-mismatch'), '1');
    assert.equal(modelRow.getAttribute('title'), expectedTip);
    assert.equal(mSel.hidden, false);
    assert.equal(mSel.textContent, 'Gemini 4 Hydrogen (High) \u2192');
    assert.equal(mBadge.hidden, false);
    assert.equal(mBadge.textContent, '\u26a1');
    assert.equal(mTxt.textContent, 'gemini-4-hydrogen-tiered-high');

    // Flip to matched route -> mismatch badges hide cleanly in both capsule and popover
    currentSnap = {
      ...currentSnap,
      speed: {
        ...currentSnap.speed,
        routedModel: 'gemini-4-hydrogen',
        routeMismatch: false,
        context: {
          ...currentSnap.speed.context,
          routedModel: 'gemini-4-hydrogen',
          routeMismatch: false,
          sampledAt: Date.now() + 1000,
        },
      },
    };
    await bridge.sync();
    assert.equal(mmEl.hidden, true);
    assert.equal(parts.xC.hasAttribute('data-route-mismatch'), false);
    assert.equal(modelRow.hasAttribute('data-mismatch'), false);
    assert.equal(mSel.hidden, true);
    assert.equal(mBadge.hidden, true);
    assert.equal(mTxt.textContent, 'gemini-4-hydrogen');
  } finally {
    bridge.destroy();
  }

  // Prism bar without pre-existing #context-route-mm: lazily injected on mismatch and removed on destroy(), while external #ag-pulse-status-bar stays untouched (#291)
  const extEnv = createMockUiEnv();
  const extConv = extEnv.doc.createElement('div');
  extConv.setAttribute('data-testid', 'conversation-view');
  extConv.setAttribute('data-cascade-id', '11111111-aaaa-4111-8111-111111111111');
  extEnv.doc.body.appendChild(extConv);
  const extHost = extEnv.doc.createElement('div');
  extHost.setAttribute('id', 'ag-prism-pulse-bar');
  extHost.setAttribute('data-ag-prism-fallback', '1');
  const extSr = extHost.attachShadow({ mode: 'open' });
  const extBar = extEnv.doc.createElement('div');
  extBar.className = 'bar';
  const extChip = extEnv.doc.createElement('button');
  extChip.setAttribute('data-card', 'context');
  extBar.appendChild(extChip);
  const extCard = extEnv.doc.createElement('section');
  extCard.id = 'context-card';
  extCard.hidden = true;
  extSr.appendChild(extBar);
  extSr.appendChild(extCard);
  extConv.appendChild(extHost);

  const realExtHost = extEnv.doc.createElement('div');
  realExtHost.setAttribute('id', 'ag-pulse-status-bar');
  const realExtSr = realExtHost.attachShadow({ mode: 'open' });
  const realExtChip = extEnv.doc.createElement('button');
  realExtChip.setAttribute('data-card', 'context');
  realExtSr.appendChild(realExtChip);
  extConv.appendChild(realExtHost);

  extEnv.win.agPulseHost = {
    getMetrics: async () => ({
      connection: 'live',
      quotaContext: 'ext-1',
      groups: [],
      speed: {
        conversationId: '11111111-aaaa-4111-8111-111111111111',
        model: 'Gemini 4',
        routedModel: 'gemini-4-carbon',
        selectedModel: 'Gemini 4',
        modelEnum: 'MODEL_PLACEHOLDER_M530',
        routeMismatch: true,
        context: { model: 'Gemini 4', routedModel: 'gemini-4-carbon', selectedModel: 'Gemini 4', modelEnum: 'MODEL_PLACEHOLDER_M530', routeMismatch: true, usedFraction: 0.25, maxTokens: 512000, sampledAt: Date.now() },
      },
    }),
  };
  const extBridge = bridgeMod.mountPulseVialBridge({ win: extEnv.win, doc: extEnv.doc, autoPoll: false, allowMultiple: true });
  await extBridge.sync();
  const injMm = extSr.getElementById('context-route-mm');
  assert.ok(injMm, 'Prism bar must lazily inject #context-route-mm on mismatch');
  assert.equal(injMm.hidden, false);
  assert.equal(extChip.getAttribute('data-route-mismatch'), '1');
  assert.equal(extChip.getAttribute('title'), 'Selected: Gemini 4 | Routed: gemini-4-carbon (MODEL_PLACEHOLDER_M530)');
  assert.equal(realExtSr.getElementById('context-route-mm'), null, 'External #ag-pulse-status-bar ShadowRoot must stay untouched (#291)');
  extBridge.destroy();
  assert.equal(extSr.getElementById('context-route-mm'), null, 'destroy() must remove lazily injected #context-route-mm on Prism bar');
});

test('S109-3 clickable Cache KPI toggles latest <-> avg via click & Enter/Space, persists in localStorage, localizes all 9 locales, and blocks bindD drag', async () => {
  const { win, doc, localStorage, buildFallbackBar } = createMockUiEnv();
  const { parts } = buildFallbackBar({ openCard: true });
  const sr = parts.sr;
  const cd = parts.xD;
  const hd = sr.querySelector('.heading');
  const bw = doc.createElement('div');
  const qE = doc.createElement('div');
  cd.appendChild(bw);
  cd.appendChild(qE);

  assert.equal(layoutMod.CACHE_MODE_KEY, 'agCs.pulseCacheMode.v1');
  assert.deepEqual(Object.keys(layoutMod.defaultPrefs()).sort(), ['blocks', 'items', 'order'], 'defaultPrefs shape must stay backward compatible');
  assert.equal(layoutMod.LOCALES_TABLE.lat.length, 11, 'lat must cover all 11 locales');
  assert.equal(layoutMod.LOCALES_TABLE.avgM.length, 11, 'avgM must cover all 11 locales');

  const baseCtx = {
    sr, cd, hd, bw, qE, doc, win, storage: localStorage, lang: 'en',
    st: { f: 0.35, u: 180000, mx: 512000, m: 'Gemini 4', lcr: 0.864, acr: 0.618, t: 95, tf: 0.45, rt: [0.1, 0.15, 0.1] },
  };
  const state = layoutMod.attach(baseCtx);
  assert.ok(state);

  const [cacheEl, cacheLbl, cacheVal, cacheSub] = state.K.cache;
  assert.equal(cacheEl.getAttribute('role'), 'button');
  assert.equal(cacheEl.getAttribute('tabindex'), '0');
  assert.equal(cacheEl.getAttribute('data-cache-mode'), 'latest');
  assert.equal(cacheEl.getAttribute('aria-pressed'), 'false');
  assert.equal(cacheLbl.textContent, 'Cache \u00b7 Latest');
  assert.equal(cacheVal.textContent, '86.4%');
  assert.equal(cacheSub.textContent, 'avg 62%');
  assert.equal(cacheEl.getAttribute('title'), 'Latest: 86.4% \u00b7 Avg: 61.8%');

  // 1) Click toggles latest -> avg and persists to localStorage
  cacheEl.dispatchEvent({ type: 'click', bubbles: true });
  assert.equal(localStorage.getItem('agCs.pulseCacheMode.v1'), 'avg');
  assert.equal(cacheEl.getAttribute('data-cache-mode'), 'avg');
  assert.equal(cacheEl.getAttribute('aria-pressed'), 'true');
  assert.equal(cacheLbl.textContent, 'Cache \u00b7 Avg');
  assert.equal(cacheVal.textContent, '61.8%');
  assert.equal(cacheSub.textContent, 'Latest 86%');

  // 2) Keyboard Enter toggles avg -> latest; Space toggles latest -> avg
  cacheEl.dispatchEvent({ type: 'keydown', key: 'Enter', bubbles: true });
  assert.equal(cacheEl.getAttribute('data-cache-mode'), 'latest');
  assert.equal(cacheVal.textContent, '86.4%');
  cacheEl.dispatchEvent({ type: 'keydown', key: ' ', bubbles: true });
  assert.equal(cacheEl.getAttribute('data-cache-mode'), 'avg');
  assert.equal(cacheVal.textContent, '61.8%');

  // 3) Locale switch to zh-CN renders localized label + sub + tooltip
  layoutMod.sync({ ...baseCtx, lang: 'zh-CN' });
  assert.equal(cacheLbl.textContent, '\u7f13\u5b58 \u00b7 \u5747\u503c');
  assert.equal(cacheSub.textContent, '\u5355\u8f6e 86%');
  assert.equal(cacheEl.getAttribute('title'), '\u5355\u8f6e: 86.4% \u00b7 \u5747\u503c: 61.8%');

  // 4) bindD drag-reorder immunity: pointerdown on cacheEl or its child never arms drag
  const perfBlk = state.m.perf;
  cacheVal.dispatchEvent({ type: 'pointerdown', button: 0, clientX: 10, clientY: 10, bubbles: true });
  assert.equal(perfBlk.hasAttribute('data-pvl-arm'), false, 'pointerdown on cache KPI must never arm drag-reorder');
  assert.equal(perfBlk.hasAttribute('data-pvl-drag'), false);

  // 5) Persistence across detach + re-attach
  layoutMod.detach(sr);
  const state2 = layoutMod.attach({ ...baseCtx, lang: 'en' });
  assert.equal(state2.K.cache[0].getAttribute('data-cache-mode'), 'avg', 're-attach must restore persisted avg mode from localStorage');
  assert.equal(state2.K.cache[2].textContent, '61.8%');

  // 6) Fallback compatibility when both lcr and acr are unavailable
  layoutMod.sync({
    ...baseCtx,
    st: { f: 0.2, m: 'Gemini 4', cacheText: '77.0%', cacheSub: 'fallback' },
  });
  assert.equal(state2.K.cache[2].textContent, '77.0%');
  assert.equal(state2.K.cache[3].textContent, 'fallback');
  layoutMod.detach(sr);
});

test('Task B static hygiene: 100% ASCII CSS, 0 innerHTML, 0 :has(), 0 UTF-8 BOM, LF-only', () => {
  const files = [
    'vendor/pulse-dashboard/capsule-skin.js',
    'vendor/pulse-dashboard/telemetry-popover-layout.js',
    'vendor/pulse-dashboard/side-question-cid.js',
    'pulse-vial-bridge.js',
  ];
  for (const rel of files) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} must have 0 UTF-8 BOM`);
    const text = buf.toString('utf8');
    assert.equal(text.includes('\r\n'), false, `${rel} must be LF-only`);
    assert.equal(/\binnerHTML\b/.test(text), false, `${rel} must have 0 innerHTML`);
    assert.equal(/:has\s*\(/i.test(text), false, `${rel} must have 0 :has()`);
  }

  // Runtime CSS in capsule-skin & telemetry-popover-layout must be 100% pure ASCII
  for (const [label, css] of [
    ['capsule-skin.SHADOW_CSS', skinMod.SHADOW_CSS],
    ['capsule-skin.TIER_CSS', skinMod.TIER_CSS],
    ['capsule-skin.wpCss', skinMod.wpCss],
    ['capsule-skin.rmCss', skinMod.rmCss],
  ]) {
    assert.equal(/[^\x00-\x7f]/.test(css), false, `${label} must be 100% ASCII`);
    assert.equal(/:has\s*\(/i.test(css), false, `${label} must have 0 :has()`);
  }

  const { win, doc, buildFallbackBar } = createMockUiEnv();
  const { parts } = buildFallbackBar({ openCard: true });
  const bw = doc.createElement('div');
  const qE = doc.createElement('div');
  parts.xD.appendChild(bw);
  parts.xD.appendChild(qE);
  layoutMod.attach({ sr: parts.sr, cd: parts.xD, hd: parts.sr.querySelector('.heading'), bw, qE, doc, win, storage: win.localStorage, st: { f: 0.1 } });
  const pvlStyle = parts.sr.querySelector('style[data-ag-cs-pulse-layout-style="1"]');
  assert.ok(pvlStyle);
  assert.equal(/[^\x00-\x7f]/.test(pvlStyle.textContent), false, 'telemetry-popover-layout CSS must be 100% ASCII');
  assert.equal(/:has\s*\(/i.test(pvlStyle.textContent), false, 'telemetry-popover-layout CSS must have 0 :has()');
  layoutMod.detach(parts.sr);
});

test('Fix 3 UI regression: choice.value=1427 + MODEL_PLACEHOLDER_M427 hides #context-route-mm while gray -exp reveals it', async () => {
  const { extractModelEnums, extractModelLabelMap, normalizeRendererUserStatus } = await import('../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs');
  const { trajectoryMetrics } = await import('../vendor/pulse-dashboard/sidecars/panel/metrics.mjs');
  const normStatus = normalizeRendererUserStatus({
    userStatus: {
      cascadeModelConfigData: {
        clientModelConfigs: [
          { label: 'Gemini 4 Carbon (High)', modelId: 'gemini-4-carbon-high', modelOrAlias: { choice: { case: 'model', value: 1427 } } },
        ],
      },
    },
  });
  const opts = { knownModelEnums: extractModelEnums(normStatus), knownModelLabels: extractModelLabelMap(normStatus) };
  const okMetrics = trajectoryMetrics({
    trajectory: {
      cascadeId: '11111111-aaaa-4111-8111-111111111111',
      steps: [{ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-12T04:00:00Z' } }],
      generatorMetadata: [{
        stepIndices: [0],
        chatModel: {
          model: 1427,
          responseModel: 'gemini-4-carbon',
          customMetadata: { model_enum: 'MODEL_PLACEHOLDER_M427' },
          usage: { model: 1427, inputTokens: '1000', outputTokens: '200', cacheReadTokens: '9000', apiProvider: 24, responseId: 'ui-m427' },
        },
      }],
    },
  }, null, opts);
  assert.equal(okMetrics.routeMismatch, false);

  const { win, buildFallbackBar } = createMockUiEnv();
  const { parts } = buildFallbackBar({ openCard: false });
  skinMod.paintFallbackDom(parts, { groups: [], speed: okMetrics }, 0, { win, str: skinMod.FB_I18N.en, mSet: null, qm: 'compact', isLe: false, cardOpen: false });
  assert.equal(parts.sr.getElementById('context-route-mm').hidden, true, 'MODEL_PLACEHOLDER_M427 must not show false gray-route lightning badge');
});
