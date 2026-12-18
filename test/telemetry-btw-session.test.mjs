import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const sqCidMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'side-question-cid.js'));
const inlineMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'inline-fallback.js'));
const bridgeMod = require(path.join(ROOT, 'pulse-vial-bridge.js'));
const { createTelemetryChannelBuilders } = require(path.join(ROOT, 'src', 'channels', 'builders-telemetry.cjs'));
const { TELEMETRY_REMOVE_EXPRESSION } = require(path.join(ROOT, 'src', 'channels', 'channel-teardowns.cjs'));

const MAIN_CID = '11111111-aaaa-4111-8111-111111111111';
const BTW_CID_1 = '22222222-bbbb-4222-8222-222222222222';
const BTW_CID_2 = '33333333-cccc-4333-8333-333333333333';
const OLD_BTW_CID = '44444444-dddd-4444-8444-444444444444';

function createBtwMockDom({ href = `http://localhost/c/${MAIN_CID}` } = {}) {
  const docListeners = new Map();
  const winListeners = new Map();
  const mos = [];
  const ros = [];

  const addL = (map, t, fn) => {
    if (!map.has(t)) map.set(t, new Set());
    map.get(t).add(fn);
  };
  const remL = (map, t, fn) => map.get(t)?.delete(fn);
  const emitL = (map, t, ev = {}) => {
    for (const fn of [...(map.get(t) || [])]) fn({ type: t, ...ev });
  };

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
    for (const m of rest.matchAll(/\[([a-zA-Z0-9_-]+)(?:(\^)?=["']?([^"'\]]*)["']?)?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      const val = el.getAttribute(m[1]) || '';
      if (m[3] !== undefined) {
        if (m[2] === '^') {
          if (!val.startsWith(m[3])) return false;
        } else if (val !== m[3]) {
          return false;
        }
      }
    }
    return true;
  }

  function matchChain(el, sel) {
    const parts = sel.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return false;
    if (!matchSingle(el, parts[parts.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = parts.length - 2; i >= 0; i -= 1) {
      let found = false;
      while (cur) {
        if (matchSingle(cur, parts[i])) {
          found = true;
          cur = cur.parentElement;
          break;
        }
        cur = cur.parentElement;
      }
      if (!found) return false;
    }
    return true;
  }

  function matchesSel(el, selector) {
    return String(selector).split(',').some((part) => matchChain(el, part.trim()));
  }

  function walk(root, cb) {
    for (const c of root.children || []) {
      cb(c);
      walk(c, cb);
    }
  }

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
        const cur = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean));
        cs.forEach((c) => cur.add(c));
        attrs.set('class', [...cur].join(' '));
      },
      remove(...cs) {
        const cur = new Set((attrs.get('class') || '').split(/\s+/).filter(Boolean));
        cs.forEach((c) => cur.delete(c));
        attrs.set('class', [...cur].join(' '));
      },
      contains(c) { return (attrs.get('class') || '').split(/\s+/).filter(Boolean).includes(c); },
      toggle(c, f) { const on = f === undefined ? !this.contains(c) : Boolean(f); on ? this.add(c) : this.remove(c); return on; },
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
      get previousElementSibling() {
        const p = this.parentNode;
        if (!p) return null;
        const idx = p.children.indexOf(this);
        return idx > 0 ? p.children[idx - 1] || null : null;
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
      contains(target) {
        let cur = target;
        while (cur) {
          if (cur === this) return true;
          cur = cur.parentNode;
        }
        return false;
      },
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
        const res = [];
        walk(this, (n) => { if (matchesSel(n, sel)) res.push(n); });
        return res;
      },
      getElementById(id) {
        let hit = null;
        walk(this, (n) => { if (!hit && n.getAttribute('id') === id) hit = n; });
        return hit;
      },
      getBoundingClientRect() { return { left: 40, top: 400, right: 760, bottom: 440, width: 720, height: 40 }; },
      addEventListener(t, fn) { addL(listeners, t, fn); },
      removeEventListener(t, fn) { remL(listeners, t, fn); },
      dispatchEvent(ev) { emitL(listeners, ev.type, { target: this, ...ev }); },
      attachShadow() {
        const sr = mkNode('shadow-root', ownerDoc);
        sr.nodeType = 11;
        sr.host = el;
        el.shadowRoot = sr;
        return sr;
      },
      getContext() {
        return {
          clearRect() {}, save() {}, restore() {}, beginPath() {}, closePath() {},
          moveTo() {}, lineTo() {}, quadraticCurveTo() {}, arc() {}, fill() {}, stroke() {},
          clip() {}, fillRect() {}, setTransform() {}, scale() {}, translate() {},
          createLinearGradient() { return { addColorStop() {} }; },
          createRadialGradient() { return { addColorStop() {} }; },
        };
      },
    };
    return el;
  }

  const doc = {
    hidden: false,
    title: 'Antigravity',
    documentElement: null,
    head: null,
    body: null,
    defaultView: null,
    createElement(tag) { return mkNode(tag, doc); },
    getElementById(id) { return doc.documentElement.getElementById(id); },
    querySelector(sel) { return doc.documentElement.querySelector(sel); },
    querySelectorAll(sel) { return doc.documentElement.querySelectorAll(sel); },
    addEventListener(t, fn) { addL(docListeners, t, fn); },
    removeEventListener(t, fn) { remL(docListeners, t, fn); },
    dispatchDocEvent(ev) { emitL(docListeners, ev.type, ev); },
  };
  doc.documentElement = mkNode('html', doc);
  doc.head = mkNode('head', doc);
  doc.body = mkNode('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const parsedUrl = new URL(href);
  const win = {
    document: doc,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    location: { href: parsedUrl.href, pathname: parsedUrl.pathname, hash: parsedUrl.hash, search: parsedUrl.search },
    navigator: { language: 'en-US', languages: ['en-US'] },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 16),
    cancelAnimationFrame: (id) => clearTimeout(id),
    getComputedStyle: () => ({ display: 'flex', visibility: 'visible', opacity: '1', position: 'relative' }),
    addEventListener(t, fn) { addL(winListeners, t, fn); },
    removeEventListener(t, fn) { remL(winListeners, t, fn); },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; this.opts = null; mos.push(this); }
      observe(target, opts) { this.target = target; this.opts = opts; }
      disconnect() { this.disconnected = true; }
    },
    ResizeObserver: class {
      constructor(cb) { this.cb = cb; ros.push(this); }
      observe() {}
      disconnect() {}
    },
    __agCsSideQuestionCid: sqCidMod,
  };
  doc.defaultView = win;

  // Build real Antigravity v2.38.0 DOM topology:
  // [data-testid="aux-pane-split"]
  //   ├── [data-testid="conversation-view"][data-cascade-id=MAIN_CID] > .agy-composer-footer
  //   └── .side-panel-wrap
  //         ├── [data-side-panel-strip] (tabs)
  //         └── [data-side-panel-body] > [data-testid="side-question-panel"] > textarea + .agy-composer-footer
  const rootEl = doc.createElement('div');
  rootEl.id = 'root';
  doc.body.appendChild(rootEl);

  const auxSplit = doc.createElement('div');
  auxSplit.setAttribute('data-testid', 'aux-pane-split');
  rootEl.appendChild(auxSplit);

  const mainView = doc.createElement('div');
  mainView.setAttribute('data-testid', 'conversation-view');
  mainView.setAttribute('data-cascade-id', MAIN_CID);
  const mainFooter = doc.createElement('div');
  mainFooter.className = 'agy-composer-footer';
  mainView.appendChild(mainFooter);
  auxSplit.appendChild(mainView);

  const sideWrap = doc.createElement('div');
  auxSplit.appendChild(sideWrap);

  const strip = doc.createElement('div');
  strip.setAttribute('data-side-panel-strip', '');
  sideWrap.appendChild(strip);

  const sideBody = doc.createElement('div');
  sideBody.setAttribute('data-side-panel-body', '');
  sideWrap.appendChild(sideBody);

  const sqPanel = doc.createElement('section');
  sqPanel.setAttribute('data-testid', 'side-question-panel');
  const sqTextarea = doc.createElement('textarea');
  const sqFooter = doc.createElement('div');
  sqFooter.className = 'agy-composer-footer';
  sqPanel.appendChild(sqTextarea);
  sqPanel.appendChild(sqFooter);
  sideBody.appendChild(sqPanel);

  return {
    win,
    doc,
    rootEl,
    auxSplit,
    mainView,
    mainFooter,
    sideWrap,
    strip,
    sideBody,
    sqPanel,
    sqTextarea,
    sqFooter,
    mos,
    addStripTab(tabId, { active = false, useBgSecondary = false, useIdAttr = false } = {}) {
      const btn = doc.createElement('button');
      if (useIdAttr) btn.setAttribute('id', tabId);
      else btn.setAttribute('data-tab-id', tabId);
      if (active) {
        if (useBgSecondary) btn.className = 'bg-secondary';
        else btn.setAttribute('aria-selected', 'true');
      } else {
        btn.className = 'bg-secondary bg-transparent';
      }
      strip.appendChild(btn);
      return btn;
    },
  };
}

function makeSnapshot(cid, { hitRate, tps, ttft, usedFraction, usedTokens }) {
  return {
    connection: 'live',
    groups: [
      { id: 'five', displayName: '5h', remainingFraction: 0.72, resetAt: new Date(Date.now() + 3600000).toISOString() },
    ],
    speed: {
      conversationId: cid,
      tps,
      windowTps: tps,
      latestTps: tps,
      sessionTps: tps,
      ttftSeconds: ttft,
      cacheHitRate: hitRate,
      cache: { hitRate, latestHitRate: hitRate },
      context: {
        usedTokens,
        maxTokens: 200000,
        usedFraction,
        sampledAt: new Date().toISOString(),
      },
    },
  };
}

test('side-question-cid resolves via strip, bounded Fiber, and read-only Redux while blocking parent bleed and draft leakage', () => {
  // 1) Strip active tab (data-tab-id and id, aria-selected and .bg-secondary)
  {
    const env = createBtwMockDom();
    assert.equal(sqCidMod.isSidePanelNode(env.mainFooter), false);
    assert.equal(sqCidMod.resolveSideCascadeId(env.mainFooter, env.win, env.doc), null);

    env.addStripTab(`side_question__${OLD_BTW_CID}`, { active: false });
    env.addStripTab(`side_question__${BTW_CID_1}`, { active: true });
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_1);
  }

  // 2) Strip .bg-secondary:not(.bg-transparent) + id attribute fallback
  {
    const env = createBtwMockDom();
    env.addStripTab(`side_question__${OLD_BTW_CID}`, { active: false });
    env.addStripTab(`side_question__${BTW_CID_2}`, { active: true, useBgSecondary: true, useIdAttr: true });
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_2);
  }

  // 3) Bounded Fiber resolution + strict stop at [data-side-panel-body] (never reads parent mainCid above body)
  {
    const env = createBtwMockDom();
    // Put a parent fiber ABOVE sideBody carrying MAIN_CID — must NEVER be read
    const parentAboveBody = { stateNode: env.auxSplit, memoizedProps: { sideQuestionView: { cascadeId: MAIN_CID } }, return: null };
    const bodyFiber = { stateNode: env.sideBody, memoizedProps: {}, return: parentAboveBody };
    const panelFiber = { stateNode: env.sqPanel, memoizedProps: {}, return: bodyFiber };
    env.sqPanel.__reactFiber$test = panelFiber;
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), null, 'must stop at [data-side-panel-body] boundary');

    // Now attach valid sideQuestionView.cascadeId inside sideBody
    const innerCompFiber = { stateNode: null, memoizedProps: { sideQuestionView: { cascadeId: BTW_CID_1 } }, return: bodyFiber };
    panelFiber.return = innerCompFiber;
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_1);

    // Also verify cascadeId + parentCascadeId shape
    innerCompFiber.memoizedProps = { cascadeId: BTW_CID_2, parentCascadeId: MAIN_CID };
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_2);
  }

  // 4) Read-only Redux sidePanelV2 (never calls subscribe/dispatch) + draft rejection
  {
    const env = createBtwMockDom();
    let subscribeCalls = 0;
    let dispatchCalls = 0;
    let reduxCid = 'draft';
    const store = {
      getState: () => ({
        sidePanelV2: {
          conversationPanes: {
            [MAIN_CID]: {
              activeTabId: 'side_question__draft',
              tabs: [
                { id: `side_question__${OLD_BTW_CID}`, content: { type: 'sideQuestionView', sideQuestionView: { cascadeId: OLD_BTW_CID } } },
                { id: 'side_question__draft', content: { type: 'sideQuestionView', sideQuestionView: { cascadeId: reduxCid } } },
              ],
            },
          },
        },
      }),
      subscribe: () => { subscribeCalls += 1; },
      dispatch: () => { dispatchCalls += 1; },
    };
    env.rootEl.__reactContainer$test = { current: { memoizedProps: { value: { store } }, child: null, sibling: null, return: null } };
    env.addStripTab(`side_question__${OLD_BTW_CID}`, { active: false });
    env.addStripTab('side_question__draft', { active: true });

    // Draft active tab + draft in Redux -> must return null, NEVER OLD_BTW_CID or MAIN_CID
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), null);
    assert.equal(subscribeCalls, 0);
    assert.equal(dispatchCalls, 0);
    assert.ok(env.win.__agPrismSqStoreRef, 'caches store WeakRef under __agPrismSqStoreRef');

    // First message sent: Redux populates formal UUID while strip still shows draft tab
    reduxCid = BTW_CID_1;
    assert.equal(sqCidMod.resolveSideCascadeId(env.sqFooter, env.win, env.doc), BTW_CID_1);
    assert.equal(subscribeCalls, 0);
    assert.equal(dispatchCalls, 0);
  }
});

test('Dual-pane Main + /btw live telemetry renders independent cache hit rate, TPS, TTFT, and context in inline-fallback & pulse-vial-bridge without setting data-cascade-id on host', async () => {
  const env = createBtwMockDom();
  env.addStripTab(`side_question__${BTW_CID_1}`, { active: true });

  const requestedIds = [];
  const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.925, tps: 88.4, ttft: 0.65, usedFraction: 0.42, usedTokens: 84000 });
  const btwSnap = makeSnapshot(BTW_CID_1, { hitRate: 0.48, tps: 112.2, ttft: 0.31, usedFraction: 0.14, usedTokens: 28000 });

  env.win.__agPrismMetricsCall = (payloadStr) => {
    const req = JSON.parse(payloadStr);
    const cid = req?.input?.conversationId ?? null;
    requestedIds.push(cid);
    const snap = cid === BTW_CID_1 ? btwSnap : mainSnap;
    queueMicrotask(() => env.win.__agPrismMetricsResolve?.(req.id, snap));
  };

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  let bridge = null;
  try {
    ctrl.sync({ telemetryModule: 'on', telemetryQuotaMode: 'compact', telemetryMetrics: 'auto,speed,ttft,cache,context' });
    await ctrl.refresh({ immediate: true });

    const bars = ctrl.getBars();
    assert.equal(bars.length, 2, 'must mount bars in both main composer and /btw composer');
    const mainBar = ctrl.getBarForView(env.mainFooter);
    const btwBar = ctrl.getBarForView(env.sqTextarea);
    assert.ok(mainBar && btwBar && mainBar !== btwBar, 'getBarForView(btwTextarea) must resolve the /btw bar for /compact');

    // Critical trap guard: NEVER write data-cascade-id onto bar host
    assert.equal(btwBar.hasAttribute('data-cascade-id'), false, 'must never set data-cascade-id on /btw bar host');
    assert.ok(requestedIds.includes(MAIN_CID), 'must request mainCid');
    assert.ok(requestedIds.includes(BTW_CID_1), 'must request /btw cascadeId');

    assert.equal(ctrl.getSnapshotForBar(mainBar)?.speed?.conversationId, MAIN_CID);
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_1);
    assert.match(mainBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /92\.5%/);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /48\.0%/);
    assert.match(btwBar.shadowRoot.getElementById('tps')?.textContent || '', /112\.2/);
    assert.match(btwBar.shadowRoot.getElementById('ttft-val')?.textContent || '', /0\.31s/);
    assert.match(btwBar.shadowRoot.getElementById('context-percent')?.textContent || '', /14%/);

    // Mount pulse-vial-bridge and focus the /btw editor so bridge targets /btw bar
    // Clear shared cache to prove pulse-vial-bridge itself resolves BTW_CID_1 and populates /btw metrics
    const btwCallsBefore = requestedIds.filter((id) => id === BTW_CID_1).length;
    bridge = bridgeMod.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false });
    await bridge.sync();
    env.doc.dispatchDocEvent({ type: 'focusin', target: env.sqTextarea });
    env.win.__agPrismMetricsLast?.clear?.();
    const syncRes = await bridge.sync();
    assert.ok(syncRes, 'pulse-vial-bridge sync should succeed on /btw host');
    assert.ok(bridge.getActiveHost() === btwBar, 'pulse-vial-bridge should focus /btw bar');
    assert.ok(requestedIds.filter((id) => id === BTW_CID_1).length > btwCallsBefore, 'pulse-vial-bridge must request BTW_CID_1 directly');
    assert.equal(btwBar.hasAttribute('data-cascade-id'), false, 'pulse-vial-bridge must not set data-cascade-id on host');
    assert.equal(syncRes.usedFraction, 0.14, 'pulse-vial-bridge must reflect /btw context usedFraction');
    assert.equal(syncRes.usedTokens, 28000, 'pulse-vial-bridge must reflect /btw usedTokens');
    assert.equal(syncRes.tps, 112.2, 'pulse-vial-bridge must reflect /btw TPS');
    assert.equal(syncRes.ttftSeconds, 0.31, 'pulse-vial-bridge must reflect /btw TTFT');
  } finally {
    bridge?.destroy();
    ctrl.destroy();
  }

  // Also verify dual-pane live resolution via bounded Fiber and read-only Redux sidePanelV2
  for (const mode of ['fiber', 'redux']) {
    const env2 = createBtwMockDom();
    if (mode === 'fiber') {
      const bodyFiber = { stateNode: env2.sideBody, memoizedProps: {}, return: { stateNode: env2.auxSplit, memoizedProps: { sideQuestionView: { cascadeId: MAIN_CID } }, return: null } };
      env2.sqPanel.__reactFiber$test = { stateNode: env2.sqPanel, memoizedProps: { sideQuestionView: { cascadeId: BTW_CID_2 } }, return: bodyFiber };
    } else {
      const store = {
        getState: () => ({
          sidePanelV2: {
            conversationPanes: {
              [MAIN_CID]: {
                activeTabId: `side_question__${BTW_CID_2}`,
                tabs: [{ id: `side_question__${BTW_CID_2}`, content: { type: 'sideQuestionView', sideQuestionView: { cascadeId: BTW_CID_2 } } }],
              },
            },
          },
        }),
      };
      env2.rootEl.__reactContainer$test = { current: { memoizedProps: { value: { store } }, child: null, sibling: null, return: null } };
    }
    const btwSnap2 = makeSnapshot(BTW_CID_2, { hitRate: 0.77, tps: 130.5, ttft: 0.22, usedFraction: 0.18, usedTokens: 36000 });
    env2.win.__agPrismMetricsCall = (payloadStr) => {
      const req = JSON.parse(payloadStr);
      const cid = req?.input?.conversationId ?? null;
      const snap = cid === BTW_CID_2 ? btwSnap2 : mainSnap;
      queueMicrotask(() => env2.win.__agPrismMetricsResolve?.(req.id, snap));
    };
    const c2 = inlineMod.createTelemetryController({ window: env2.win, document: env2.doc });
    try {
      c2.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,ttft,cache,context' });
      await c2.refresh({ immediate: true });
      const b2 = c2.getBarForView(env2.sqTextarea);
      assert.equal(c2.getSnapshotForBar(b2)?.speed?.conversationId, BTW_CID_2, `${mode} path must resolve BTW_CID_2`);
      assert.match(b2.shadowRoot.getElementById('cache-rate')?.textContent || '', /77\.0%/);
      assert.equal(b2.hasAttribute('data-cascade-id'), false);
    } finally {
      c2.destroy();
    }
  }
});

test('/btw draft state rejects main/inactive bleed, refreshes on data-tab-id mutation to UUID, and fast-refreshes on strip tab click', async () => {
  const env = createBtwMockDom();
  const tabOld = env.addStripTab(`side_question__${OLD_BTW_CID}`, { active: false });
  const tabDraft = env.addStripTab('side_question__draft', { active: true });
  const tabSecond = env.addStripTab(`side_question__${BTW_CID_2}`, { active: false });

  const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.91, tps: 70, ttft: 0.8, usedFraction: 0.5, usedTokens: 100000 });
  const btwSnap1 = makeSnapshot(BTW_CID_1, { hitRate: 0.64, tps: 95, ttft: 0.4, usedFraction: 0.12, usedTokens: 24000 });
  const btwSnap2 = makeSnapshot(BTW_CID_2, { hitRate: 0.83, tps: 104, ttft: 0.25, usedFraction: 0.19, usedTokens: 38000 });

  env.win.__agPrismMetricsCall = (payloadStr) => {
    const req = JSON.parse(payloadStr);
    const cid = req?.input?.conversationId ?? null;
    const snap = cid === BTW_CID_1 ? btwSnap1 : cid === BTW_CID_2 ? btwSnap2 : mainSnap;
    queueMicrotask(() => env.win.__agPrismMetricsResolve?.(req.id, snap));
  };

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  try {
    ctrl.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,cache,context' });
    await ctrl.refresh({ immediate: true });

    const btwBar = ctrl.getBarForView(env.sqTextarea);
    assert.ok(btwBar);
    // Draft state: must drop MAIN_CID fallback snapshot and never borrow OLD_BTW_CID
    assert.equal(ctrl.getSnapshotForBar(btwBar), null, 'draft /btw must not adopt mainCid or old tab snapshot');
    assert.equal(tabOld.getAttribute('aria-selected'), null);

    // Transition draft -> formal UUID via data-tab-id mutation (observed by sObs)
    tabDraft.setAttribute('data-tab-id', `side_question__${BTW_CID_1}`);
    const tabMos = env.mos.filter((m) => !m.disconnected && Array.isArray(m.opts?.attributeFilter) && m.opts.attributeFilter.includes('data-tab-id'));
    assert.ok(tabMos.length >= 1, 'sObs must observe data-tab-id attribute mutations');
    for (const mo of tabMos) mo.cb([{ type: 'attributes', attributeName: 'data-tab-id', target: tabDraft }]);
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_1);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /64\.0%/);

    // Click second /btw tab in [data-side-panel-strip] -> immediate fast refresh without waiting 5s
    tabDraft.removeAttribute('aria-selected');
    tabSecond.setAttribute('aria-selected', 'true');
    env.doc.dispatchDocEvent({ type: 'click', target: tabSecond });
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_2);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /83\.0%/);
  } finally {
    ctrl.destroy();
  }
});

test('Ch13 telemetry bundle compiles with 0 require(), mounts __agCsSideQuestionCid, and TELEMETRY_REMOVE_EXPRESSION leaves 0 residual globals', () => {
  const builders = createTelemetryChannelBuilders({ rootDir: ROOT });
  const built = builders.buildTelemetryChannelExpression({ telemetryModule: 'auto' }, { noDiskCache: true });
  const expr = typeof built === 'string' ? built : built.expression || built.expr;
  assert.equal(typeof expr, 'string');
  assert.ok(Buffer.byteLength(expr, 'utf8') <= 144 * 1024, 'Ch13 must stay <= 144 KB');
  assert.equal(/\brequire\s*\(/.test(expr), false, 'Ch13 compiled bundle must contain 0 require()');
  new vm.Script(expr, { filename: 'ch13-btw-check.js' });

  const env = createBtwMockDom({ href: `vscode-file://vscode-app/c/${MAIN_CID}` });
  env.doc.body.classList.add('theme-standalone');
  const sandbox = {
    window: env.win,
    document: env.doc,
    location: { protocol: 'vscode-file:', href: env.win.location.href, pathname: env.win.location.pathname, hash: '', search: '' },
    navigator: env.win.navigator,
    setTimeout: env.win.setTimeout,
    clearTimeout: env.win.clearTimeout,
    setInterval: env.win.setInterval,
    clearInterval: env.win.clearInterval,
    requestAnimationFrame: env.win.requestAnimationFrame,
    cancelAnimationFrame: env.win.cancelAnimationFrame,
    getComputedStyle: env.win.getComputedStyle,
    MutationObserver: env.win.MutationObserver,
    ResizeObserver: env.win.ResizeObserver,
    WeakRef,
    WeakMap,
    WeakSet,
    Map,
    Set,
    URL,
    URLSearchParams,
    Date,
    Math,
    JSON,
    console,
    performance: { now: () => Date.now() },
    DecompressionStream: globalThis.DecompressionStream,
    Response: globalThis.Response,
    TextDecoder: globalThis.TextDecoder,
    Uint8Array,
    Promise,
  };
  delete env.win.__agCsSideQuestionCid;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.window = sandbox;
  env.doc.defaultView = sandbox;

  const mountRes = vm.runInNewContext(expr, sandbox);
  assert.equal(mountRes.ok, true);
  assert.equal(typeof sandbox.__agCsSideQuestionCid?.resolveSideCascadeId, 'function', 'Ch13 must mount __agCsSideQuestionCid');
  assert.equal(typeof sandbox.__agPrismTelemetry?.destroy, 'function');
  assert.equal(typeof sandbox.__agCsPulseVialBridge?.mountPulseVialBridge, 'function');

  // Populate weak store ref cache then execute TELEMETRY_REMOVE_EXPRESSION
  sandbox.__agPrismSqStoreRef = { r: { getState: () => ({}) }, t: Date.now() };
  const caches = ['__agPrismRendererRpc', '__agPrismLazyQuota', '__agPrismMetricsLast', '__agPrismMetricsInflight'];
  for (const key of caches) sandbox[key] = {};
  const rmRes = vm.runInNewContext(TELEMETRY_REMOVE_EXPRESSION, sandbox);
  for (const key of caches) assert.equal(sandbox[key], undefined, key);
  assert.equal(rmRes.ok, true);
  for (const key of [
    '__agPrismTelemetry',
    '__agVialCore',
    '__agPrismCapsuleSkin',
    '__agCsSideQuestionCid',
    '__agPrismSqStoreRef',
    '__agCsPulseVialBridge',
    '__agCsPulseBridgeInst',
    '__agCsPulseCardLayout',
    '__agCsTelemetrySpeedCard',
  ]) {
    assert.equal(sandbox[key], undefined, `teardown must delete global ${key}`);
  }
});

test('Cold /btw >4.5s (5200ms) avoids premature local-estimate fallback in inline-fallback & pulse-vial-bridge, and LT late-settle refreshes UI past timeout', async () => {
  const origSetTimeout = globalThis.setTimeout;
  const origClearTimeout = globalThis.clearTimeout;
  let vNow = 10000;
  let nextTid = 1;
  const vTimers = new Map();
  const recordedDelays = [];
  const fakeSetTimeout = (fn, ms = 0, ...args) => {
    const id = nextTid++;
    const delay = Math.max(0, Number(ms) || 0);
    recordedDelays.push(delay);
    vTimers.set(id, { fn, args, due: vNow + delay });
    return { id, unref() {} };
  };
  const fakeClearTimeout = (handle) => {
    const id = typeof handle === 'object' && handle ? handle.id : handle;
    vTimers.delete(id);
  };
  const advanceMs = async (delta) => {
    const target = vNow + delta;
    while (true) {
      let pickId = null;
      let pick = null;
      for (const [id, t] of vTimers.entries()) {
        if (t.due <= target && (!pick || t.due < pick.due)) {
          pickId = id;
          pick = t;
        }
      }
      if (!pick) break;
      vNow = pick.due;
      vTimers.delete(pickId);
      pick.fn(...pick.args);
      await Promise.resolve();
      await Promise.resolve();
    }
    vNow = target;
  };

  globalThis.setTimeout = fakeSetTimeout;
  globalThis.clearTimeout = fakeClearTimeout;
  let ctrl = null;
  let bridge = null;
  try {
    // 1) Cold /btw taking 5200ms must NOT fall back to local-estimate in inline-fallback or pulse-vial-bridge
    const env = createBtwMockDom();
    env.win.setTimeout = fakeSetTimeout;
    env.win.clearTimeout = fakeClearTimeout;
    env.win.requestAnimationFrame = (fn) => fakeSetTimeout(() => fn(vNow), 16);
    env.win.cancelAnimationFrame = fakeClearTimeout;
    const tab1 = env.addStripTab(`side_question__${BTW_CID_1}`, { active: true });

    const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.91, tps: 80, ttft: 0.6, usedFraction: 0.4, usedTokens: 80000 });
    const btwSnap1 = makeSnapshot(BTW_CID_1, { hitRate: 0.86, tps: 94.5, ttft: 0.28, usedFraction: 0.22, usedTokens: 44000 });
    const pendingByCid = new Map();

    env.win.__agPrismMetricsCall = (payloadStr) => {
      const req = JSON.parse(payloadStr);
      const cid = req?.input?.conversationId ?? null;
      if (cid === BTW_CID_1) {
        pendingByCid.set(BTW_CID_1, req.id);
        fakeSetTimeout(() => env.win.__agPrismMetricsResolve?.(req.id, btwSnap1), 5200);
      } else if (cid === BTW_CID_2) {
        pendingByCid.set(BTW_CID_2, req.id);
      } else {
        fakeSetTimeout(() => env.win.__agPrismMetricsResolve?.(req.id, mainSnap), 20);
      }
    };

    ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
    ctrl.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,ttft,cache,context' });
    bridge = bridgeMod.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false });
    env.doc.dispatchDocEvent({ type: 'focusin', target: env.sqTextarea });

    const refreshP = ctrl.refresh({ immediate: true });
    const bridgeP = bridge.sync();

    assert.ok(recordedDelays.includes(16000), 'cold /btw rSn must relax timeout to 16000ms');
    assert.ok(recordedDelays.includes(16500), 'cold /btw rSF inflight guard must relax timeout to 16500ms');

    // At 4600ms (past old 4500ms / 1800ms cutoffs): must still be waiting, NOT settled as local-estimate
    await advanceMs(4600);
    const btwBar = ctrl.getBarForView(env.sqTextarea);
    assert.notEqual(ctrl.getSnapshotForBar(btwBar)?.connection, 'local-estimate', 'must not prematurely fall back at 4600ms');

    // At 5250ms: real response arrives and populates both inline-fallback and pulse-vial-bridge
    await advanceMs(650);
    await Promise.all([refreshP, bridgeP]);
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.connection, 'live');
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /86\.0%/);
    assert.equal(bridge.getActiveHost(), btwBar);
    assert.equal(bridge.getDebugState().usedFraction, 0.22);

    // 2) Over-threshold (>16000ms) late-settle (LT) response still backfills /btw cache hit rate (even with older idle sampledAt)
    tab1.setAttribute('data-tab-id', `side_question__${BTW_CID_2}`);
    const refreshP2 = ctrl.refresh({ immediate: true });
    await advanceMs(16100);
    await refreshP2;
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.connection, 'local-estimate', 'past 16000ms falls back to local-estimate');
    assert.equal(btwBar.shadowRoot.getElementById('cache-rate')?.textContent, '—');

    const lateId = pendingByCid.get(BTW_CID_2);
    assert.ok(lateId, 'must capture timed-out BTW_CID_2 request id');
    const lateRealSnap = makeSnapshot(BTW_CID_2, { hitRate: 0.793, tps: 108, ttft: 0.24, usedFraction: 0.31, usedTokens: 62000 });
    lateRealSnap.speed.context.sampledAt = new Date(Date.now() - 600000).toISOString();
    env.win.__agPrismMetricsResolve(lateId, lateRealSnap);

    assert.equal(ctrl.getSnapshotForBar(btwBar)?.connection, 'live', 'LT late-settle must supersede local-estimate');
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_2);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /79\.3%/);
  } finally {
    bridge?.destroy();
    ctrl?.destroy();
    vTimers.clear();
    globalThis.setTimeout = origSetTimeout;
    globalThis.clearTimeout = origClearTimeout;
  }
});

test('Tab-mode side-question-tab-content/composer, hidden old-tab isolation, Redux sideQuestion.states fallback & data-active-tab-id auto fast-refresh', async () => {
  const env = createBtwMockDom();
  // Replace panel-mode sqPanel with v2.38.0 tab-mode containers (including a hidden old tab carrying OLD_BTW_CID)
  env.sqPanel.remove();

  const hiddenOldTab = env.doc.createElement('div');
  hiddenOldTab.setAttribute('data-testid', 'side-question-tab-content');
  hiddenOldTab.className = 'hidden';
  const hiddenOldCid = env.doc.createElement('div');
  hiddenOldCid.setAttribute('data-cascade-id', OLD_BTW_CID);
  hiddenOldTab.appendChild(hiddenOldCid);
  env.sideBody.appendChild(hiddenOldTab);

  const activeTab = env.doc.createElement('div');
  activeTab.setAttribute('data-testid', 'side-question-tab-content');
  const activeComposer = env.doc.createElement('div');
  activeComposer.setAttribute('data-testid', 'side-question-tab-composer');
  const tabTextarea = env.doc.createElement('textarea');
  const tabFooter = env.doc.createElement('div');
  tabFooter.className = 'agy-composer-footer';
  activeComposer.appendChild(tabTextarea);
  activeComposer.appendChild(tabFooter);
  activeTab.appendChild(activeComposer);
  env.sideBody.appendChild(activeTab);

  const focusScope = env.doc.createElement('div');
  focusScope.setAttribute('data-side-panel-focus-scope', 'true');
  env.sideWrap.appendChild(focusScope);

  assert.equal(sqCidMod.isSidePanelNode(activeTab), true);
  assert.equal(sqCidMod.isSidePanelNode(activeComposer), true);
  assert.equal(sqCidMod.isSidePanelNode(focusScope), true);

  // Hidden old tab inside [data-side-panel-body] MUST NOT leak OLD_BTW_CID to active draft/tab
  assert.equal(sqCidMod.resolveSideCascadeId(tabFooter, env.win, env.doc), null, 'hidden sibling tab data-cascade-id must never leak');

  // Tier 4 Redux fallback: state.sideQuestion.states[curMain] when sidePanelV2/sidePanel absent
  delete env.win.__agPrismSqStoreRef;
  let sqReduxCid = 'draft';
  const sqStore = {
    getState: () => ({ sideQuestion: { states: { [MAIN_CID]: { cascadeId: sqReduxCid } } } }),
  };
  env.rootEl.__reactContainer$test = { current: { memoizedProps: { value: { store: sqStore } }, child: null, sibling: null, return: null } };
  assert.equal(sqCidMod.resolveSideCascadeId(tabFooter, env.win, env.doc), null, 'sideQuestion.states draft must return null');
  sqReduxCid = BTW_CID_2;
  assert.equal(sqCidMod.resolveSideCascadeId(tabFooter, env.win, env.doc), BTW_CID_2, 'sideQuestion.states fallback must resolve valid UUID');
  delete env.rootEl.__reactContainer$test;
  delete env.win.__agPrismSqStoreRef;

  // Strip data-active-tab-id controls active tab-mode /btw and triggers fast-refresh on attribute mutation
  env.strip.setAttribute('data-active-tab-id', `side_question__${BTW_CID_1}`);
  assert.equal(sqCidMod.resolveSideCascadeId(tabFooter, env.win, env.doc), BTW_CID_1);

  const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.9, tps: 75, ttft: 0.7, usedFraction: 0.45, usedTokens: 90000 });
  const btwSnap1 = makeSnapshot(BTW_CID_1, { hitRate: 0.61, tps: 98, ttft: 0.35, usedFraction: 0.15, usedTokens: 30000 });
  const btwSnap2 = makeSnapshot(BTW_CID_2, { hitRate: 0.88, tps: 115, ttft: 0.21, usedFraction: 0.27, usedTokens: 54000 });
  env.win.__agPrismMetricsCall = (payloadStr) => {
    const req = JSON.parse(payloadStr);
    const cid = req?.input?.conversationId ?? null;
    const snap = cid === BTW_CID_1 ? btwSnap1 : cid === BTW_CID_2 ? btwSnap2 : mainSnap;
    queueMicrotask(() => env.win.__agPrismMetricsResolve?.(req.id, snap));
  };

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  let bridge = null;
  try {
    ctrl.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,cache,context' });
    await ctrl.refresh({ immediate: true });

    const btwBar = ctrl.getBarForView(tabTextarea);
    assert.ok(btwBar, 'getBarForView must locate /btw bar inside side-question-tab-content');
    assert.equal(btwBar.hasAttribute('data-cascade-id'), false);
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_1);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /61\.0%/);

    bridge = bridgeMod.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false });
    await bridge.sync();
    env.doc.dispatchDocEvent({ type: 'focusin', target: tabTextarea });
    const bState = await bridge.sync();
    assert.equal(bridge.getActiveHost(), btwBar, 'pulse-vial-bridge cV must focus tab-mode /btw bar');
    assert.equal(bState.usedFraction, 0.15);

    // Mutate data-active-tab-id on [data-side-panel-strip] (clicking in-stream /btw bubble) -> auto fast-refresh
    env.strip.setAttribute('data-active-tab-id', `side_question__${BTW_CID_2}`);
    const activeTabMos = env.mos.filter((m) => !m.disconnected && Array.isArray(m.opts?.attributeFilter) && m.opts.attributeFilter.includes('data-active-tab-id'));
    assert.ok(activeTabMos.length >= 1, 'sObs attributeFilter must observe data-active-tab-id');
    for (const mo of activeTabMos) mo.cb([{ type: 'attributes', attributeName: 'data-active-tab-id', target: env.strip }]);
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_2);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /88\.0%/);
  } finally {
    bridge?.destroy();
    ctrl.destroy();
  }
});

test('Maximized side-panel floating composer resolves main cascadeId (exempt from isSidePanelNode) and preserves main telemetry while /btw stays isolated across inline-fallback & pulse-vial-bridge', async () => {
  const env = createBtwMockDom({ href: 'vscode-file://vscode-app/workbench.html' });
  env.mainView.className = 'hidden';
  env.mainView.hidden = true;
  env.sideWrap.setAttribute('data-side-panel-maximized', 'true');
  env.sqPanel.setAttribute('data-cascade-id', BTW_CID_1);

  const floatPill = env.doc.createElement('div');
  floatPill.setAttribute('data-testid', 'aux-pane-floating-composer');
  floatPill.className = 'agy-floating-composer-pill';
  const floatFooter = env.doc.createElement('div');
  floatFooter.className = 'agy-composer-footer';
  floatPill.appendChild(floatFooter);
  env.sideWrap.appendChild(floatPill);

  assert.equal(sqCidMod.isFloatingMainComposer(floatFooter), true);
  assert.equal(sqCidMod.isSidePanelNode(floatFooter), false, 'Floating main composer outside [data-side-panel-body] must be exempt from isSidePanelNode');
  assert.equal(sqCidMod.isSidePanelNode(env.sqFooter), true, '/btw footer inside [data-side-panel-body] must stay isolated as side panel');
  assert.equal(sqCidMod.resolveMainCascadeId(floatFooter, env.win, env.doc), MAIN_CID, 'resolveMainCascadeId must resolve active main conversation even when mainView is hidden under maximized sidebar');

  const mainSnap = makeSnapshot(MAIN_CID, { hitRate: 0.92, tps: 84.5, ttft: 0.42, usedFraction: 0.44, usedTokens: 88000 });
  const btwSnap = makeSnapshot(BTW_CID_1, { hitRate: 0.5, tps: 19.0, ttft: 1.1, usedFraction: 0.12, usedTokens: 24000 });
  env.win.__agPrismMetricsCall = (payloadStr) => {
    const req = JSON.parse(payloadStr);
    const cid = req?.input?.conversationId ?? null;
    const snap = cid === BTW_CID_1 ? btwSnap : mainSnap;
    queueMicrotask(() => env.win.__agPrismMetricsResolve?.(req.id, snap));
  };

  const ctrl = inlineMod.createTelemetryController({ window: env.win, document: env.doc });
  let bridge = null;
  try {
    ctrl.sync({ telemetryModule: 'on', telemetryMetrics: 'auto,speed,cache,context' });
    await ctrl.refresh({ immediate: true });

    const floatBar = ctrl.getBarForView(floatFooter);
    const btwBar = ctrl.getBarForView(env.sqFooter);
    assert.ok(floatBar, 'inline-fallback must mount bar inside maximized floating composer');
    assert.ok(btwBar, 'inline-fallback must also keep /btw bar mounted');
    assert.notEqual(floatBar, btwBar);
    assert.equal(ctrl.getSnapshotForBar(floatBar)?.speed?.conversationId, MAIN_CID);
    assert.match(floatBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /92\.0%/);
    assert.equal(ctrl.getSnapshotForBar(btwBar)?.speed?.conversationId, BTW_CID_1);
    assert.match(btwBar.shadowRoot.getElementById('cache-rate')?.textContent || '', /50\.0%/);

    bridge = bridgeMod.mountPulseVialBridge({ win: env.win, doc: env.doc, autoPoll: false });
    env.doc.dispatchDocEvent({ type: 'focusin', target: floatFooter });
    const floatBridgeState = await bridge.sync();
    assert.equal(bridge.getActiveHost(), floatBar, 'pulse-vial-bridge must attach to maximized floating composer bar');
    assert.equal(floatBridgeState.usedFraction, 0.44);

    env.doc.dispatchDocEvent({ type: 'focusin', target: env.sqFooter });
    const btwBridgeState = await bridge.sync();
    assert.equal(bridge.getActiveHost(), btwBar, 'pulse-vial-bridge must switch cleanly to /btw bar without bleed');
    assert.equal(btwBridgeState.usedFraction, 0.12);
  } finally {
    bridge?.destroy();
    ctrl.destroy();
  }
});
