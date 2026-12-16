// Home Studio 可记忆双栏展开模式 + 300Hz GPU 动效 + 9 语与额度阵营色回归测试
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const usageCore = require(path.join(ROOT, 'usage-core.js'));
const homeExpand = require(path.join(ROOT, 'src', 'runtime', 'home-studio-expand.js'));
const homeStudio = require(path.join(ROOT, 'home-studio-panel.js'));
const prismRimMod = require(path.join(ROOT, 'prism-rim-canvas.js'));
const cdp = require(path.join(ROOT, 'cdp.js'));

function makeNode(tag, attrs = {}) {
  const attrMap = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
  const listeners = new Map();
  const styleProps = new Map();
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    children: [],
    parentElement: null,
    textContent: '',
    title: '',
    type: '',
    value: '',
    disabled: false,
    isConnected: false,
    offsetWidth: 0,
    style: {
      transition: '',
      transform: '',
      transformOrigin: '',
      clipPath: '',
      willChange: '',
      width: '',
      height: '',
      left: '',
      bottom: '',
      background: '',
      setProperty(k, v) { styleProps.set(k, String(v)); },
      getPropertyValue(k) { return styleProps.get(k) || ''; },
      removeProperty(k) { styleProps.delete(k); },
    },
    get className() { return attrMap.get('class') || ''; },
    set className(v) { attrMap.set('class', String(v || '')); },
    get id() { return attrMap.get('id') || ''; },
    set id(v) { attrMap.set('id', String(v || '')); },
    get firstChild() { return this.children[0] || null; },
    get childElementCount() { return this.children.length; },
    get nextSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx >= 0 ? (this.parentElement.children[idx + 1] || null) : null;
    },
    get previousSibling() {
      if (!this.parentElement) return null;
      const idx = this.parentElement.children.indexOf(this);
      return idx > 0 ? this.parentElement.children[idx - 1] : null;
    },
    setAttribute(k, v) { attrMap.set(k, String(v)); },
    getAttribute(k) { return attrMap.has(k) ? attrMap.get(k) : null; },
    hasAttribute(k) { return attrMap.has(k); },
    removeAttribute(k) { attrMap.delete(k); },
    appendChild(child) {
      if (!child) return child;
      if (child.tagName === '#FRAGMENT') {
        for (const sub of [...child.children]) this.appendChild(sub);
        child.children.length = 0;
        return child;
      }
      if (child.parentElement) child.parentElement.removeChild(child);
      child.parentElement = this;
      this.children.push(child);
      setConnectedTree(child, this.isConnected);
      return child;
    },
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentElement) child.parentElement.removeChild(child);
      const idx = this.children.indexOf(ref);
      child.parentElement = this;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.push(child);
      setConnectedTree(child, this.isConnected);
      return child;
    },
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentElement = null;
        setConnectedTree(child, false);
      }
      return child;
    },
    replaceChildren(...items) {
      for (const c of [...this.children]) this.removeChild(c);
      for (const it of items) this.appendChild(it);
    },
    remove() {
      if (this.parentElement) this.parentElement.removeChild(this);
    },
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    addEventListener(ev, fn) {
      const list = listeners.get(ev) || [];
      list.push(fn);
      listeners.set(ev, list);
    },
    click() {
      for (const fn of listeners.get('click') || []) fn({ target: this, currentTarget: this });
    },
    matches(sel) {
      for (const part of String(sel || '').split(',')) {
        const s = part.trim();
        if (!s) continue;
        if (s.startsWith('#')) { if (this.id === s.slice(1)) return true; }
        else if (s.startsWith('.')) {
          const cls = this.className.split(/\s+/).filter(Boolean);
          if (cls.includes(s.slice(1))) return true;
        } else {
          const attrMatch = s.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
          if (attrMatch) {
            const [, k, val] = attrMatch;
            if (val === undefined ? this.hasAttribute(k) : this.getAttribute(k) === val) return true;
          } else if (/^[a-z][a-z0-9-]*$/i.test(s) && this.tagName === s.toUpperCase()) {
            return true;
          }
        }
      }
      return false;
    },
    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches?.(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const c of n.children) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
  };
  return node;
}

function setConnectedTree(node, connected) {
  node.isConnected = !!connected;
  for (const c of node.children || []) setConnectedTree(c, connected);
}

function createMemoryStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem: (k, v) => { map.set(String(k), String(v)); },
    removeItem: (k) => { map.delete(String(k)); },
    dump: () => Object.fromEntries(map),
  };
}

function createHarness({ initialStorage = {}, quotaGroups = null, lang = 'zh-CN' } = {}) {
  const html = makeNode('html');
  html.isConnected = true;
  const head = makeNode('head');
  const body = makeNode('body');
  const home = makeNode('div', { class: 'agy-home' });
  const greeting = makeNode('div', { 'data-testid': 'home-greeting' });
  home.appendChild(greeting);
  body.appendChild(home);
  html.appendChild(head);
  html.appendChild(body);

  const doc = {
    documentElement: html,
    head,
    body,
    title: 'obsidian-prism',
    activeElement: null,
    createElement: (t) => makeNode(t),
    createElementNS: (_ns, t) => makeNode(t),
    createDocumentFragment: () => makeNode('#FRAGMENT'),
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
  };
  const ls = createMemoryStorage(initialStorage);
  let quotaCalls = 0;

  const sampleQuotas = quotaGroups || [
    {
      id: 'gemini-pro',
      name: 'Gemini Pro',
      models: ['gemini-3.5-pro'],
      windows: {
        '5h': { remainingFraction: 0.82, resetAt: Date.now() + 2 * 3600000 + 18 * 60000 },
        weekly: { remainingFraction: 0.68, resetAt: Date.now() + 4 * 86400000 },
      },
    },
    {
      id: 'claude-sonnet',
      name: 'Claude',
      models: ['claude-4.5-sonnet'],
      windows: {
        '5h': { remainingFraction: 0.28, resetAt: Date.now() + 95 * 60000 },
        weekly: { remainingFraction: 0.12, resetAt: Date.now() + 3 * 86400000 },
      },
    },
    {
      id: 'expired-pool',
      name: 'Other Pool',
      windows: {
        '5h': { remainingFraction: 0.1, resetAt: Date.now() - 5000 },
      },
    },
  ];

  const prevDoc = globalThis.document;
  const prevWin = globalThis.window;
  const prevLs = globalThis.localStorage;
  const fakeWin = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/index.html' },
    agPulseHost: {
      getMetrics: async () => {
        quotaCalls += 1;
        return { groups: sampleQuotas };
      },
    },
    __agPrismUsageBridge: {
      isOnline: () => true,
      listSummaries: async () => ({
        scopeKey: 'local',
        summaries: [{ id: 'conv-1', workspace: 'obsidian-prism', stepCount: 12, lastModifiedSec: Math.floor(Date.now() / 1000) }],
        records: [{
          id: 'conv-1',
          archived: false,
          record: {
            cascadeId: 'conv-1',
            workspace: 'obsidian-prism',
            calls: 128,
            days: {
              [usageCore.homeDayKey(new Date())]: {
                calls: 128,
                total: 2450000,
                input: 1600000,
                output: 350000,
                cacheRead: 1380000,
                models: { 'Gemini 4 Neon': { calls: 90, total: 1850000 }, 'Claude 4.5 Sonnet': { calls: 38, total: 600000 } },
              },
            },
          },
        }],
      }),
      fetchBatch: async () => ({ ok: true, records: [] }),
    },
  };

  globalThis.document = doc;
  globalThis.window = fakeWin;
  globalThis.localStorage = ls;

  const ctl = homeStudio.createHomeStudioPanelController({
    usageCore,
    isDestroyed: () => false,
    getHomeLayout: () => 'studio',
    getLang: () => lang,
    uiText: () => ({}),
    getDisplayName: () => 'Dev',
    ensureHooks: () => ({ store: { getState: () => ({ trajectorySummaries: { summaries: {} } }) } }),
    canMountRealCanvas: () => false,
    setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
    runGuardedMut: (fn) => fn(),
  });

  const restore = () => {
    ctl.dispose();
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
    if (prevLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = prevLs;
  };

  return { ctl, doc, html, home, ls, fakeWin, restore, getQuotaCalls: () => quotaCalls };
}

test('Home Studio defaults to compact 520px view with 6 KPI cards + full 7-row heatmap and remembers expand/collapse in localStorage', async () => {
  const h = createHarness();
  try {
    await h.ctl.refreshUsageRollup(true);
    await h.ctl.refreshLiveTelemetrySnapshot(true);
    h.ctl.renderHomePanel(true);

    const seat = h.home.querySelector('.ag-cs-home-panel-seat');
    const panel = h.home.querySelector('.ag-cs-home-panel');
    const toggleBtn = h.home.querySelector('[data-ag-hs-expand]');
    assert.ok(seat && panel && toggleBtn, 'panel seat, panel shell, and expand toggle must render');
    assert.equal(seat.getAttribute('data-expanded'), null, 'must default to compact collapsed state');
    assert.equal(panel.getAttribute('data-expanded'), null, 'panel shell must default to compact collapsed state');
    assert.equal(toggleBtn.getAttribute('aria-expanded'), 'false');

    const compactStats = h.home.querySelectorAll('.ag-cs-home-stat');
    const compactHeatCells = h.home.querySelectorAll('.ag-cs-home-heat-cell');
    const expectedHeatCells = usageCore.homeHeatGrid(new Map()).cells.length;
    assert.equal(compactStats.length, 6, 'compact mode must preserve all 6 KPI cards');
    assert.equal(compactHeatCells.length, expectedHeatCells, 'compact heatmap must preserve full 7-row 26-week weekday grid');

    // Click expand -> 2-column editorial view + persisted in localStorage
    toggleBtn.click();
    assert.equal(h.ls.getItem(homeExpand.EXPAND_STORAGE_KEY), '1', 'expand preference must persist as "1"');
    assert.equal(seat.getAttribute('data-expanded'), '1');
    assert.equal(panel.getAttribute('data-expanded'), '1');
    assert.equal(h.home.querySelector('[data-ag-hs-expand]').getAttribute('aria-expanded'), 'true');
    assert.ok(h.home.querySelector('.ag-cs-hs-split'), 'expanded Overview must render two-column .ag-cs-hs-split');
    assert.equal(h.home.querySelector('.ag-cs-hs-main').querySelectorAll('.ag-cs-home-stat').length, 6, 'expanded Overview MUST preserve all 6 KPI cards in left column for stable height');

    const expandedHeatCells = h.home.querySelectorAll('.ag-cs-home-heat-cell');
    assert.equal(expandedHeatCells.length, compactHeatCells.length, 'expanded Overview MUST preserve the exact full 7-row weekday heatmap');

    // Verify camp kinds, dual 5h + weekly tracks, graceful missing-weekly degradation, and expired-window reset
    const pools = h.home.querySelectorAll('.ag-cs-hs-pool');
    assert.equal(pools.length, 3, 'all 3 live quota pools must render');

    // Pool 0: gemini — both 5h (82%) & weekly (68%) healthy
    assert.equal(pools[0].getAttribute('data-quota-kind'), 'gemini');
    const p0Tracks = pools[0].querySelectorAll('.ag-cs-hs-track');
    assert.equal(p0Tracks.length, 2, 'Gemini pool must render both 5h and weekly tracks');
    assert.equal(p0Tracks[0].getAttribute('data-win'), '5h');
    assert.equal(p0Tracks[0].getAttribute('data-warn'), null);
    assert.equal(p0Tracks[1].getAttribute('data-win'), 'weekly');
    assert.equal(p0Tracks[1].getAttribute('data-warn'), null);

    // Pool 1: claude — 5h warn="1" (28%), weekly warn="2" (12%), pace="low"
    assert.equal(pools[1].getAttribute('data-quota-kind'), 'claude');
    assert.equal(pools[1].querySelector('.ag-cs-hs-pace').getAttribute('data-pace'), 'low');
    const p1Tracks = pools[1].querySelectorAll('.ag-cs-hs-track');
    assert.equal(p1Tracks.length, 2, 'Claude pool must render both 5h and weekly tracks');
    assert.equal(p1Tracks[0].getAttribute('data-warn'), '1', '28% 5h remaining must trigger data-warn="1"');
    assert.equal(p1Tracks[1].getAttribute('data-warn'), '2', '12% weekly remaining must trigger data-warn="2"');

    // Pool 2: other expired resetAt & unavailable weekly -> renders ONLY 5h track at 100% with no stale warning
    assert.equal(pools[2].getAttribute('data-quota-kind'), 'other');
    const p2Tracks = pools[2].querySelectorAll('.ag-cs-hs-track');
    assert.equal(p2Tracks.length, 1, 'pool with unavailable weekly must gracefully render only the active 5h track');
    assert.equal(p2Tracks[0].getAttribute('data-win'), '5h');
    assert.equal(p2Tracks[0].getAttribute('data-warn'), null, 'expired window must reset to 100% with no stale warning');
    assert.equal(p2Tracks[0].querySelector('.ag-cs-hs-track-pct').textContent, '100%');

    // Verify Inspect jumps to Quotas tab while keeping expanded mode
    const inspectBtn = h.home.querySelector('[data-ag-hs-inspect]');
    assert.ok(inspectBtn, 'Inspect button must render in right column footer');
    inspectBtn.click();
    assert.ok(h.home.querySelector('.ag-cs-quota-grid'), 'Inspect must jump to full Quotas tab');
    assert.equal(panel.getAttribute('data-expanded'), '1', 'expanded state persists across tab switch');

    // Return to Overview and collapse back
    h.home.querySelector('[data-tab="overview"]').click();
    h.home.querySelector('[data-ag-hs-expand]').click();
    assert.equal(h.ls.getItem(homeExpand.EXPAND_STORAGE_KEY), '0', 'collapse preference must persist as "0"');
    assert.equal(panel.getAttribute('data-expanded'), null);
    assert.equal(h.home.querySelectorAll('.ag-cs-home-stat').length, 6, 'collapsing restores 6-KPI compact view cleanly');
  } finally {
    h.restore();
  }

  // Fresh boot restores remembered expanded state automatically
  const h2 = createHarness({ initialStorage: { [homeExpand.EXPAND_STORAGE_KEY]: '1' } });
  try {
    await h2.ctl.refreshUsageRollup(true);
    await h2.ctl.refreshLiveTelemetrySnapshot(true);
    h2.ctl.renderHomePanel(true);
    assert.equal(h2.home.querySelector('.ag-cs-home-panel').getAttribute('data-expanded'), '1');
    assert.ok(h2.home.querySelector('.ag-cs-hs-split'), 'fresh boot must restore remembered expanded two-column view');
  } finally {
    h2.restore();
  }
});

test('9-locale expansion dictionary is complete and strictly 0 CJK in non-CJK locales', () => {
  const expectedLocales = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
  const nonCjkLocales = ['en', 'ko', 'es', 'fr', 'de', 'tr'];
  const cjkRe = /[\u4e00-\u9fff\u3040-\u30ff]/;
  for (const loc of expectedLocales) {
    const entry = homeExpand.EXPAND_I18N[loc];
    assert.ok(entry, `missing locale ${loc}`);
    for (const key of ['expand', 'collapse', 'pools', 'sync', 'inspect', 'loading', 'empty', 'fiveHour', 'weekly', 'poolCount']) {
      assert.equal(typeof entry[key], 'string', `missing ${loc}.${key}`);
      assert.ok(entry[key].trim().length > 0, `empty ${loc}.${key}`);
      if (nonCjkLocales.includes(loc)) {
        assert.equal(cjkRe.test(entry[key]), false, `non-CJK locale ${loc}.${key} leaked CJK: ${entry[key]}`);
      }
    }
  }
});

test('animatePanelToggle obeys 0ms reduced-motion/performance/battery-saving guards and handles rapid toggle races cleanly', () => {
  const makeAnimEnv = ({ htmlAttrs = {}, reducedMotion = false } = {}) => {
    const html = makeNode('html', htmlAttrs);
    const panel = makeNode('section', { class: 'ag-cs-home-panel' });
    let expanded = false;
    panel.getBoundingClientRect = () => (expanded ? { left: 20, top: 40, width: 768, height: 276 } : { left: 20, top: 40, width: 520, height: 292 });
    const rafQueue = [];
    const timerQueue = [];
    let nextId = 1;
    const win = {
      matchMedia: (q) => ({ matches: reducedMotion && String(q).includes('prefers-reduced-motion') }),
      requestAnimationFrame: (fn) => { const id = nextId++; rafQueue.push({ id, fn }); return id; },
      cancelAnimationFrame: (id) => { const i = rafQueue.findIndex((x) => x.id === id); if (i >= 0) rafQueue.splice(i, 1); },
      setTimeout: (fn, ms) => { const id = nextId++; timerQueue.push({ id, fn, ms }); return id; },
      clearTimeout: (id) => { const i = timerQueue.findIndex((x) => x.id === id); if (i >= 0) timerQueue.splice(i, 1); },
    };
    const doc = { documentElement: html };
    const commit = (next) => () => {
      expanded = next;
      panel.replaceChildren();
      if (next) {
        panel.setAttribute('data-expanded', '1');
        panel.appendChild(makeNode('div', { class: 'ag-cs-hs-side', role: 'region' }));
      } else {
        panel.removeAttribute('data-expanded');
        panel.appendChild(makeNode('div', { class: 'ag-cs-home-stats' }));
      }
    };
    const flushAll = () => {
      for (let guard = 0; guard < 20 && (rafQueue.length || timerQueue.length); guard++) {
        while (rafQueue.length) rafQueue.shift().fn();
        while (timerQueue.length) timerQueue.shift().fn();
      }
    };
    return { panel, doc, win, commit, rafQueue, timerQueue, flushAll, getExpanded: () => expanded };
  };

  // 1) 0ms instant switches for motion="off", perf-mode="performance", battery-saving="1", prefers-reduced-motion
  for (const cfg of [
    { htmlAttrs: { 'data-ag-cs-motion': 'off' } },
    { htmlAttrs: { 'data-ag-cs-perf-mode': 'performance' } },
    { htmlAttrs: { 'data-ag-cs-battery-saving': '1' } },
    { htmlAttrs: {}, reducedMotion: true },
  ]) {
    const env = makeAnimEnv(cfg);
    const res = homeExpand.animatePanelToggle(env.panel, true, env.commit(true), env.doc, env.win);
    assert.equal(res.animated, false);
    assert.equal(res.durationMs, 0);
    assert.equal(env.rafQueue.length, 0);
    assert.equal(env.timerQueue.length, 0);
    assert.equal(env.panel.getAttribute('data-expanded'), '1');
    assert.equal(env.panel.style.transform, '');
    assert.equal(env.panel.style.clipPath, '');
  }

  // 2) ignore-rm="1" overrides prefers-reduced-motion and animates smoothly
  {
    const env = makeAnimEnv({ htmlAttrs: { 'data-ag-cs-ignore-rm': '1' }, reducedMotion: true });
    const res = homeExpand.animatePanelToggle(env.panel, true, env.commit(true), env.doc, env.win);
    assert.equal(res.animated, true);
    assert.ok(res.durationMs > 0);
    assert.equal(env.panel.getAttribute('data-ag-hs-anim'), 'expand');
    env.flushAll();
    assert.equal(env.panel.getAttribute('data-ag-hs-anim'), null);
    assert.equal(env.panel.style.transform, '');
    assert.equal(env.panel.style.clipPath, '');
    assert.equal(env.panel.style.willChange, '');
  }

  // 3) Rapid 6-click stress test never leaves stale inline transforms, clipPath, or stuck state
  {
    const env = makeAnimEnv();
    for (const next of [true, false, true, false, true, false]) {
      homeExpand.animatePanelToggle(env.panel, next, env.commit(next), env.doc, env.win);
      if (env.rafQueue.length) env.rafQueue.shift().fn();
    }
    env.flushAll();
    assert.equal(env.getExpanded(), false, 'final rapid toggle state must match last click (collapsed)');
    assert.equal(env.panel.getAttribute('data-expanded'), null);
    assert.equal(env.panel.getAttribute('data-ag-hs-anim'), null);
    assert.equal(env.panel.style.transform, '');
    assert.equal(env.panel.style.clipPath, '');
    assert.equal(env.panel.style.transition, '');
    assert.equal(env.panel.style.willChange, '');
  }
});

test('CSS hygiene, narrow-viewport stacking, light theme rules, and Ch12 bundle mount/teardown parity', () => {
  const expandRaw = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'home-studio-expand.js'));
  assert.equal(expandRaw[0] === 0xef && expandRaw[1] === 0xbb && expandRaw[2] === 0xbf, false, '0 UTF-8 BOM');
  const expandText = expandRaw.toString('utf8');
  assert.equal(expandText.includes('\r\n'), false, 'LF only');
  assert.equal(expandText.includes('innerHTML'), false, '0 innerHTML');
  assert.equal(expandText.includes(':has('), false, '0 :has(');
  assert.equal(expandText.includes('steps('), false, '0 steps()');
  assert.equal(/Noto Serif SC/i.test(expandText), false, 'must not introduce Noto Serif SC');

  const css = homeExpand.EXPAND_CSS;
  assert.ok(css.includes('[data-quota-kind="gemini"]'), 'gemini camp color rule');
  assert.ok(css.includes('[data-quota-kind="claude"]'), 'claude camp color rule');
  assert.equal(css.includes('gemini-argon'), false, 'retired gemini-argon CSS rules must be removed');
  assert.ok(css.includes('[data-warn="1"]') && css.includes('[data-warn="2"]'), 'warning threshold rules');
  assert.ok(css.includes('max-width:680px') && css.includes('grid-template-columns:1fr'), 'narrow viewport graceful stack');
  assert.ok(css.includes('data-ag-cs-theme="light"'), 'light theme rules present');
  assert.ok(
    css.includes(':where(html[data-ag-cs-theme="light"],') &&
      css.indexOf(':where(html[data-ag-cs-theme="light"],html>body:is(.theme-light,.light-theme,.light))') <
        css.indexOf('.ag-cs-hs-pool .ag-cs-hs-track[data-warn="1"] .ag-cs-hs-fill'),
    'light theme camp rules must use zero-specificity :where() and precede data-warn overrides so warn bars always win in light mode'
  );
  assert.ok(css.includes('.ag-cs-hs-summary{'), 'right footer uses concise summary instead of duplicated cache hit rate');

  // Ch12 compiled bundle mounts __agPrismHomeExpand and teardown clears it cleanly
  const expr = cdp.buildHomeStudioChannelExpression({ homeLayout: 'studio' });
  const ctx = {
    setTimeout,
    clearTimeout,
    document: {
      documentElement: { removeAttribute() {} },
      getElementById: () => null,
      querySelectorAll: () => [],
    },
    location: { href: 'vscode-file://vscode-app/index.html' },
    console,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  ctx.top = ctx;

  const mounted = vm.runInNewContext(expr, ctx);
  assert.equal(mounted.ok, true);
  assert.equal(mounted.status, 'mounted');
  assert.equal(typeof ctx.__agPrismHomeExpand?.renderExpandedOverview, 'function');
  assert.equal(typeof ctx.__agPrismHomeExpand?.animatePanelToggle, 'function');

  const teardown = require(path.join(ROOT, 'src', 'channels', 'channel-teardowns.cjs')).HOME_STUDIO_REMOVE_EXPRESSION;
  vm.runInNewContext(teardown, ctx);
  assert.equal(ctx.__agPrismHomeExpand, undefined, 'HOME_STUDIO_REMOVE_EXPRESSION must clean __agPrismHomeExpand');
});

test('Expanded right pane avoids <aside> SB_SEL prism cutoff, matches card hover sheen, and resyncs prism rim on 520<->768px toggle', async () => {
  const h = createHarness({ initialStorage: { [homeExpand.EXPAND_STORAGE_KEY]: '1' } });
  try {
    await h.ctl.refreshUsageRollup(true);
    await h.ctl.refreshLiveTelemetrySnapshot(true);
    h.ctl.renderHomePanel(true);

    const panel = h.home.querySelector('.ag-cs-home-panel');
    const sidePane = h.home.querySelector('.ag-cs-hs-side');
    const poolCard = h.home.querySelector('.ag-cs-hs-pool');
    assert.ok(panel && sidePane && poolCard);
    assert.equal(sidePane.tagName, 'DIV', 'right Live Quotas pane must use <div>, never <aside> (which triggers SB_SEL prism cutoff)');
    assert.equal(sidePane.getAttribute('role'), 'region');
    assert.equal(poolCard.closest('aside'), null, 'pool card must never sit inside an <aside> ancestor');
    assert.ok(homeExpand.EXPAND_CSS.includes('.ag-cs-hs-pool:hover{'), 'pool cards must share dark hover sheen with KPI cards');
    assert.ok(homeExpand.EXPAND_CSS.includes('.ag-cs-hs-pool:hover{box-shadow:inset 0 1px 0 #FFFFFFF5'), 'pool cards must share light hover elevation');

    // Cross-module integration with real prism-rim-canvas.js
    panel.setAttribute('data-ag-cs-prism-box', '1');
    panel.setAttribute('data-ag-cs-prism-mirror', '1');
    panel.classList = { contains: (c) => panel.className.split(/\s+/).includes(c) };
    let expandedWidth = 768;
    panel.getBoundingClientRect = () => ({ left: 100, top: 80, right: 100 + expandedWidth, bottom: 546, width: expandedWidth, height: 466 });

    const origCreateEl = h.doc.createElement;
    h.doc.createElement = (tag) => {
      const n = origCreateEl(tag);
      n.classList = { contains: (c) => n.className.split(/\s+/).includes(c) };
      if (tag === 'canvas') {
        n.width = 0;
        n.height = 0;
        const grad = { addColorStop() {} };
        n.getContext = () => ({
          clearRect() {},
          beginPath() {},
          roundRect() {},
          stroke() {},
          fillRect() {},
          fill() {},
          save() {},
          restore() {},
          clip() {},
          translate() {},
          createRadialGradient: () => grad,
          createLinearGradient: () => grad,
        });
      }
      return n;
    };
    Object.defineProperty(panel, 'firstElementChild', { get: () => panel.children[0] || null, configurable: true });
    for (const c of panel.children) {
      Object.defineProperty(c, 'nextElementSibling', { get: () => c.nextSibling, configurable: true });
    }

    const rafs = [];
    const prevRaf = globalThis.requestAnimationFrame;
    const prevCaf = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafs.length; };
    globalThis.cancelAnimationFrame = () => {};
    h.fakeWin.devicePixelRatio = 1;
    h.fakeWin.requestAnimationFrame = globalThis.requestAnimationFrame;
    h.fakeWin.cancelAnimationFrame = globalThis.cancelAnimationFrame;

    const rimCtl = prismRimMod.createPrismRimCanvasController({
      isDestroyed: () => false,
      isDarkTheme: () => true,
      motionReduced: () => false,
      getMinFrameGapMs: () => 0,
      getAmbientIntensity: () => 1,
      getAccentTone: () => 'default',
      canMountRealCanvas: () => true,
      setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
      runGuardedMut: (fn) => fn(),
    });
    try {
      // Hovering inside the right-column quota pool card must KEEP pointer active & paint full 768px rim canvas!
      rimCtl.onPointerMove({ clientX: 720, clientY: 260, target: poolCard });
      assert.deepEqual(rimCtl.getLastPointerPos(), { x: 720, y: 260 }, 'pointer over right Live Quotas card must NOT snap to -9999');
      while (rafs.length) rafs.shift()(performance.now());
      const rimCv = panel.querySelector('.ag-cs-prism-rim-cv');
      assert.ok(rimCv, 'outer Home Studio panel must mount .ag-cs-prism-rim-cv');
      assert.equal(rimCv.width, 768, 'rim canvas must span full 768px expanded width without 520px truncation');
      assert.equal(rimCv.height, 466, 'rim canvas must span full 466px panel height');

      // Verify animatePanelToggle invokes __agPrismRimSync on expand/collapse
      let syncCalls = 0;
      const prevSync = h.fakeWin.__agPrismRimSync;
      h.fakeWin.__agPrismRimSync = () => {
        syncCalls += 1;
        prevSync?.();
      };
      expandedWidth = 520;
      homeExpand.animatePanelToggle(panel, false, () => panel.removeAttribute('data-expanded'), h.doc, {
        ...h.fakeWin,
        matchMedia: () => ({ matches: true }),
      });
      assert.ok(syncCalls >= 1, 'animatePanelToggle must invoke __agPrismRimSync to update rim geometry immediately');
      while (rafs.length) rafs.shift()(performance.now());
      assert.equal(rimCv.width, 520, 'rim canvas must cleanly resize back to 520px after collapse');
    } finally {
      rimCtl.teardown();
      if (prevRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = prevRaf;
      if (prevCaf === undefined) delete globalThis.cancelAnimationFrame; else globalThis.cancelAnimationFrame = prevCaf;
    }
  } finally {
    h.restore();
  }
});

test('Issue #350 (Bug 3): Studio Home reserves 68px top clearance below floating top bar while preserving 72px crab bottom padding', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const cssFlatten = require(path.join(ROOT, 'src', 'compiler', 'css-flatten.cjs'));
  const cssPack = require(path.join(ROOT, 'src', 'compiler', 'css-pack.cjs'));
  const flat = cssPack.minifyCss(cssFlatten.flattenNestedCss(cssPack.minifyCss(css)));

  const studioRule = 'html[data-ag-cs-style][data-ag-cs-home="studio"] .agy-home>div:not(.ag-cs-ripple-host)>div:first-child{justify-content:flex-start!important;padding-block:68px 16px!important;gap:10px!important}';
  const crabRule = 'html[data-ag-cs-style][data-ag-cs-home="studio"][data-ag-cs-has-crab="1"] .agy-home>div:not(.ag-cs-ripple-host)>div:first-child{padding-bottom:72px!important}';

  assert.equal(flat.includes('padding-block:20px 16px!important'), false, 'Legacy cramped 20px Studio Home top padding must be removed');
  assert.ok(flat.includes(studioRule), 'Studio Home must apply padding-block:68px 16px!important to prevent top greeting/panel clipping');
  assert.ok(flat.includes(crabRule), 'Studio Home with dual mascots must preserve padding-bottom:72px!important');
  assert.ok(flat.indexOf(crabRule) > flat.indexOf(studioRule), 'has-crab padding-bottom override must appear after base Studio Home padding-block rule');
});

test('Ch12 homeStudio tracks language in cfgSig & expression hash, hot-reloads new language immediately, and includes en fallback under auto within 84 KB budget', () => {
  const spec = cdp.findChannel('homeStudio');
  assert.ok(spec, 'homeStudio channel spec must exist');
  assert.ok(spec.configKeys.includes('language'), 'homeStudio.configKeys must include language');

  const sigEn = spec.cfgSig({ homeLayout: 'studio', language: 'en' });
  const sigZh = spec.cfgSig({ homeLayout: 'studio', language: 'zh-CN' });
  const sigJa = spec.cfgSig({ homeLayout: 'studio', language: 'ja' });
  const sigAuto = spec.cfgSig({ homeLayout: 'studio', language: 'auto' });
  assert.equal(spec.cfgSig({ homeLayout: 'classic', language: 'zh-CN' }), 'off');
  assert.equal(new Set([sigEn, sigZh, sigJa, sigAuto]).size, 4, 'homeStudio cfgSig must vary with language');

  // All 10 locales (including auto with dual-slice fallback) must remain <= 86,016 B (84 KB)
  const hashes = new Map();
  for (const loc of ['auto', 'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr']) {
    const expr = cdp.buildHomeStudioChannelExpression({ ...cdp.DEFAULT_CONFIG, homeLayout: 'studio', language: loc }, { noDiskCache: true });
    const bytes = Buffer.byteLength(expr, 'utf8');
    assert.ok(bytes > 0 && bytes <= 86_016, `homeStudio (${loc}) must be <= 86,016 B, got ${bytes} B`);
    const hm = /^\/\*#h:([A-Za-z0-9._-]+)\*\//.exec(expr);
    assert.ok(hm && hm[1], `homeStudio (${loc}) must carry /*#h:...*/ header`);
    hashes.set(loc, hm[1]);
  }
  assert.equal(new Set([hashes.get('en'), hashes.get('zh-CN'), hashes.get('ja')]).size, 3, 'Switching language must change Ch12 expression hash');

  // Non-English auto mode must include both resolved locale and en fallback slice while staying <= 73,728 B across all 9 locales
  const { createStudioChannelBuilders } = require(path.join(ROOT, 'src', 'channels', 'builders-studio.cjs'));
  for (const sysLoc of ['zh-CN', 'zh-TW', 'en-US', 'ja-JP', 'ko-KR', 'es-ES', 'fr-FR', 'de-DE', 'tr-TR']) {
    const autoBuilders = createStudioChannelBuilders({
      rootDir: ROOT,
      readConfig: () => ({ ...cdp.DEFAULT_CONFIG, homeLayout: 'studio', language: 'auto' }),
      detectSystemUiLocale: () => sysLoc,
      bundleCache: {
        getChannelMemCache: () => null,
        resolveChannelAssetsWithDiskCache: ({ compileFn }) => compileFn(),
      },
    });
    const autoExpr = autoBuilders.buildHomeStudioChannelExpression({ homeLayout: 'studio', language: 'auto' });
    const autoBytes = Buffer.byteLength(autoExpr, 'utf8');
    assert.ok(autoBytes <= 86_016, `auto (${sysLoc}) must be <= 86,016 B, got ${autoBytes} B`);
    if (sysLoc === 'ja-JP') {
      const sbAuto = {
        document: { documentElement: { removeAttribute() {} }, getElementById: () => null, querySelectorAll: () => [] },
        location: { href: 'vscode-file://vscode-app/index.html' },
        setTimeout, clearTimeout, console,
      };
      sbAuto.window = sbAuto; sbAuto.globalThis = sbAuto; sbAuto.self = sbAuto; sbAuto.top = sbAuto;
      const mountAuto = vm.runInNewContext(autoExpr, sbAuto);
      assert.equal(mountAuto.ok, true);
      assert.ok(sbAuto.__agPrismHomeI18n?.ja && sbAuto.__agPrismHomeI18n?.en, 'auto mode with non-en locale must mount both resolved locale and en fallback');
    }
  }

  // Simulated hot language switch en -> zh-CN -> ja in one live host VM updates panel text immediately
  const h = createHarness({ lang: 'en' });
  try {
    let activeLang = 'en';
    const ctx = {
      document: h.doc,
      location: { href: 'vscode-file://vscode-app/index.html' },
      setTimeout,
      clearTimeout,
      localStorage: h.ls,
      navigator: { language: 'en-US', languages: ['en-US'] },
      console,
      __agPrism: {
        getState: () => ({ cfg: { ...cdp.DEFAULT_CONFIG, homeLayout: 'studio', language: activeLang } }),
        syncHomeStudio() {
          const ctl = ctx.__agPrismHomeStudioPanel.createHomeStudioPanelController({
            usageCore,
            isDestroyed: () => false,
            getHomeLayout: () => 'studio',
            getLang: () => activeLang,
            uiText: () => ({}),
            getDisplayName: () => 'Dev',
            ensureHooks: () => null,
            canMountRealCanvas: () => false,
            setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
            runGuardedMut: (fn) => fn(),
          });
          ctl.renderHomePanel(true);
        },
        detachHomeStudio() {},
      },
    };
    ctx.window = ctx;
    ctx.globalThis = ctx;
    ctx.self = ctx;
    ctx.top = ctx;

    for (const [loc, expectedOverview] of [['en', 'Overview'], ['zh-CN', '概览'], ['ja', '概要']]) {
      activeLang = loc;
      const expr = cdp.buildHomeStudioChannelExpression({ ...cdp.DEFAULT_CONFIG, homeLayout: 'studio', language: loc }, { noDiskCache: true });
      const res = vm.runInNewContext(expr, ctx);
      assert.equal(res.ok, true);
      assert.equal(res.status, 'mounted', `language ${loc} must remount rather than stale-reuse`);
      assert.equal(h.home.querySelector('[data-tab="overview"]')?.textContent, expectedOverview);
    }
  } finally {
    h.restore();
  }
});
