// Issue #422 regression suite: Home Studio All | Billable free-cache toggle across usage-core, panel KPI/heatmap, models chart, 11-locale i18n, and localStorage persistence
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const usageCore = require(path.join(ROOT, 'usage-core.js'));
const homeStudioPanel = require(path.join(ROOT, 'home-studio-panel.js'));
const modelsChart = require(path.join(ROOT, 'src', 'runtime', 'home-studio-models-chart.js'));
const cdp = require(path.join(ROOT, 'cdp.js'));

function createStudioDom() {
  const storeMem = new Map();
  let activeElement = null;
  function makeNode(tag, ns = '') {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const styleProps = new Map();
    let cls = '';
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      namespaceURI: ns,
      id: '',
      value: '',
      title: '',
      type: '',
      hidden: false,
      disabled: false,
      clientWidth: 460,
      children,
      parentElement: null,
      parentNode: null,
      _text: '',
      style: {
        setProperty: (k, v) => styleProps.set(k, String(v)),
        getPropertyValue: (k) => styleProps.get(k) || '',
        removeProperty: (k) => styleProps.delete(k),
      },
      get isConnected() {
        let cur = this;
        while (cur) { if (cur === root) return true; cur = cur.parentElement || cur.parentNode; }
        return false;
      },
      get childElementCount() { return children.length; },
      get previousSibling() {
        const s = this.parentElement?.children || [];
        const i = s.indexOf(this);
        return i > 0 ? s[i - 1] : null;
      },
      get nextSibling() {
        const s = this.parentElement?.children || [];
        const i = s.indexOf(this);
        return i >= 0 && i + 1 < s.length ? s[i + 1] : null;
      },
      get textContent() { return children.length ? children.map((c) => c.textContent).join('') : this._text; },
      set textContent(v) { children.length = 0; this._text = String(v ?? ''); },
      get className() { return cls; },
      set className(v) { cls = String(v || ''); attrs.set('class', cls); },
      focus() { activeElement = node; },
      appendChild(ch) {
        if (!ch) return ch;
        if (ch._isFrag) { for (const fc of [...ch.children]) node.appendChild(fc); return ch; }
        ch.parentElement = ch.parentNode = node;
        children.push(ch);
        return ch;
      },
      insertBefore(ch, ref) {
        if (!ch) return ch;
        const oldIdx = children.indexOf(ch);
        if (oldIdx >= 0) children.splice(oldIdx, 1);
        ch.parentElement = ch.parentNode = node;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, ch);
        else children.push(ch);
        return ch;
      },
      removeChild(ch) {
        const idx = children.indexOf(ch);
        if (idx >= 0) children.splice(idx, 1);
        if (ch) ch.parentElement = ch.parentNode = null;
        return ch;
      },
      replaceChildren(...next) { children.length = 0; this._text = ''; for (const n of next) node.appendChild(n); },
      contains(t) { return t === node || children.some((c) => typeof c.contains === 'function' && c.contains(t)); },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') this.id = String(v); if (k === 'class') cls = String(v); },
      getAttribute(k) { return k === 'class' ? (cls || null) : (attrs.has(k) ? attrs.get(k) : null); },
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) { attrs.delete(k); if (k === 'class') cls = ''; },
      addEventListener(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); },
      removeEventListener(ev, fn) { listeners.get(ev)?.delete(fn); },
      dispatchEvent(evObj) {
        const ev = typeof evObj === 'string' ? { type: evObj } : evObj;
        let stopped = false;
        const wrap = { ...ev, target: ev.target || node, stopPropagation() { stopped = true; } };
        for (let cur = node; cur && !stopped; cur = cur.parentElement) {
          for (const fn of cur._getListeners?.(wrap.type) || []) fn(wrap);
        }
      },
      _getListeners: (ev) => listeners.get(ev),
      click() { node.dispatchEvent({ type: 'click', target: node }); },
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const parts = sel.trim().split(/\s+/);
        const matchOne = (c, s) => {
          const m = s.match(/^(?:\.([a-zA-Z0-9_-]+))?(?:\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\])?$/);
          if (m && (m[1] || m[2])) {
            if (m[1] && !String(c.getAttribute('class') || '').split(/\s+/).includes(m[1])) return false;
            if (m[2]) return m[3] !== undefined ? c.getAttribute(m[2]) === m[3] : c.hasAttribute(m[2]);
            return true;
          }
          return c.tagName === s.toUpperCase();
        };
        const walk = (n) => {
          for (const c of n.children || []) {
            if (parts.length === 1) {
              if (matchOne(c, parts[0])) out.push(c);
            } else if (matchOne(c, parts[parts.length - 1])) {
              let p = c.parentElement, pi = parts.length - 2;
              while (p && pi >= 0) { if (matchOne(p, parts[pi])) pi -= 1; p = p.parentElement; }
              if (pi < 0) out.push(c);
            }
            walk(c);
          }
        };
        walk(node);
        return out;
      },
    };
    return node;
  }
  const root = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body');
  const home = makeNode('div');
  home.className = 'agy-home';
  const greeting = makeNode('div');
  greeting.setAttribute('data-testid', 'home-greeting');
  home.appendChild(greeting);
  body.appendChild(home);
  root.appendChild(head);
  root.appendChild(body);
  const doc = {
    title: 'obsidian-prism - Antigravity',
    documentElement: root,
    head,
    body,
    get activeElement() { return activeElement; },
    createElement: (t) => makeNode(t),
    createElementNS: (ns, t) => makeNode(t, ns),
    createDocumentFragment: () => ({ _isFrag: true, children: [], appendChild(ch) { this.children.push(ch); return ch; } }),
    getElementById: (id) => root.querySelectorAll(`[id="${id}"]`)[0] || null,
    querySelector: (s) => root.querySelector(s),
    querySelectorAll: (s) => root.querySelectorAll(s),
    addEventListener: root.addEventListener.bind(root),
    removeEventListener: root.removeEventListener.bind(root),
  };
  return {
    doc, home, storeMem,
    storage: {
      getItem: (k) => (storeMem.has(k) ? storeMem.get(k) : null),
      setItem: (k, v) => storeMem.set(k, String(v)),
    },
  };
}

test('usage-core aggregateUsageRollup metricMode="billable" strips free cacheRead while keeping cacheHitRate, sessions, and raw records intact', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  const dToday = usageCore.homeDayKey(now);
  const dPrev = usageCore.homeDayKey(new Date('2026-12-13T12:00:00Z'));

  const records = [
    {
      cascadeId: 'main-a',
      subagent: false,
      workspace: 'obsidian-prism',
      days: {
        [dToday]: {
          calls: 2,
          input: 1000,
          cacheRead: 18000,
          cacheWrite: 500,
          output: 500,
          total: 20000,
          hours: { 10: 2 },
          models: {
            'Gemini 4 Neon': { calls: 2, input: 1000, cacheRead: 18000, cacheWrite: 500, output: 500, total: 20000 },
          },
        },
        [dPrev]: {
          calls: 1,
          input: 3000,
          cacheRead: 0,
          cacheWrite: 1000,
          output: 1000,
          total: 5000,
          hours: { 9: 1 },
          models: {
            'Claude Opus 4.6': { calls: 1, input: 3000, cacheRead: 0, cacheWrite: 1000, output: 1000, total: 5000 },
          },
        },
      },
    },
    {
      cascadeId: 'sub-a',
      subagent: true,
      parentId: 'main-a',
      days: {
        [dToday]: {
          calls: 1,
          input: 400,
          cacheRead: 9000,
          cacheWrite: 100,
          output: 500,
          total: 10000,
          hours: { 10: 1 },
          models: {
            'Gemini 4 Neon': { calls: 1, input: 400, cacheRead: 9000, cacheWrite: 100, output: 500, total: 10000 },
          },
        },
      },
    },
  ];
  const snapshotBefore = JSON.stringify(records);

  const allAgg = usageCore.aggregateUsageRollup(records, 'all', 0, 'en', now, { metricMode: 'all' });
  assert.equal(allAgg.metricMode, 'all');
  assert.equal(allAgg.tokens, 35000);
  assert.equal(allAgg.mainTokens, 25000);
  assert.equal(allAgg.subagentTokens, 10000);
  assert.equal(allAgg.models[0].id, 'Gemini 4 Neon');
  assert.equal(allAgg.models[0].tokens, 30000);
  assert.equal(allAgg.models[1].id, 'Claude Opus 4.6');
  assert.equal(allAgg.models[1].tokens, 5000);
  assert.equal(allAgg.workspaces[0].tokens, 35000);
  assert.equal(allAgg.grid.cells.find((c) => c.date === dToday).tokens, 30000);
  assert.equal(allAgg.modelDays.find((d) => d.date === dToday).models['Gemini 4 Neon'], 30000);

  const billAgg = usageCore.aggregateUsageRollup(records, 'all', 0, 'en', now, { metricMode: 'billable' });
  assert.equal(billAgg.metricMode, 'billable');
  // Main: (1000+500+500) + (3000+1000+1000) = 2000 + 5000 = 7000; Sub: (400+100+500) = 1000 -> total 8000
  assert.equal(billAgg.tokens, 8000);
  assert.equal(billAgg.mainTokens, 7000);
  assert.equal(billAgg.subagentTokens, 1000);
  assert.equal(billAgg.sessions, 1, 'Session count must stay unchanged in billable mode');
  assert.equal(billAgg.activeDays, 2, 'Active day count must stay unchanged in billable mode');
  assert.equal(billAgg.cacheHitRate, allAgg.cacheHitRate, 'Cache hit rate must remain unchanged in billable mode');
  // Ranking flips cleanly in billable mode: Claude Opus 4.6 (5000) > Gemini 4 Neon (3000)!
  assert.equal(billAgg.models[0].id, 'Claude Opus 4.6');
  assert.equal(billAgg.models[0].tokens, 5000);
  assert.equal(billAgg.models[1].id, 'Gemini 4 Neon');
  assert.equal(billAgg.models[1].tokens, 3000);
  assert.equal(billAgg.workspaces[0].tokens, 8000);
  assert.equal(billAgg.grid.cells.find((c) => c.date === dToday).tokens, 3000);
  assert.equal(billAgg.modelDays.find((d) => d.date === dToday).models['Gemini 4 Neon'], 3000);
  assert.match(billAgg.funBook || '', /billable token usage/i);
  assert.equal(JSON.stringify(records), snapshotBefore, 'Raw usage records must never be mutated');
});

test('Home Studio renders monochrome All | Billable toggle across 11 locales, persists agCs.homeTokenScope.v1, and updates KPI + Models chart', async () => {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLs = globalThis.localStorage;
  const prevRaf = globalThis.requestAnimationFrame;

  const env = createStudioDom();
  const dToday = usageCore.homeDayKey(new Date());
  const nowSec = Math.floor(Date.now() / 1000);
  const sampleRec = {
    cascadeId: 'conv-422',
    stepCount: 4,
    lastModifiedSec: nowSec,
    gmCount: 2,
    subagent: false,
    workspace: 'obsidian-prism',
    calls: 2,
    days: {
      [dToday]: {
        calls: 2,
        input: 2000,
        cacheRead: 25000,
        cacheWrite: 1000,
        output: 1000,
        total: 29000,
        hours: { 11: 2 },
        models: {
          'Gemini 4 Neon': { calls: 2, input: 2000, cacheRead: 25000, cacheWrite: 1000, output: 1000, total: 29000 },
        },
      },
    },
  };
  env.storage.setItem('test:422:rollup', JSON.stringify({ 'conv-422': sampleRec }));

  globalThis.document = env.doc;
  globalThis.localStorage = env.storage;
  globalThis.requestAnimationFrame = (fn) => fn();
  globalThis.window = { document: env.doc, localStorage: env.storage, setTimeout, clearTimeout, requestAnimationFrame: (fn) => fn() };

  let curLang = 'en';
  try {
    const ctl = homeStudioPanel.createHomeStudioPanelController({
      usageCore,
      storageUsageCacheKey: 'test:422:rollup',
      isDestroyed: () => false,
      getHomeLayout: () => 'studio',
      getLang: () => curLang,
      uiText: () => ({}),
      getDisplayName: () => 'Dev',
      ensureHooks: () => null,
      canMountRealCanvas: () => false,
      setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
      runGuardedMut: (fn) => fn(),
    });

    // 1) Default mode is 'all' -> KPI shows 29k
    ctl.renderHomePanel(true);
    const allBtn = env.home.querySelector('[data-metric-mode="all"]');
    const billBtn = env.home.querySelector('[data-metric-mode="billable"]');
    assert.ok(allBtn && billBtn, 'Total | Billable segmented capsule must render in toolbar');
    assert.equal(allBtn.textContent, 'Total');
    assert.equal(billBtn.textContent, 'Billable');
    assert.match(billBtn.getAttribute('title') || billBtn.title || '', /cache/i);
    assert.equal(allBtn.hasAttribute('data-active'), true);
    assert.equal(billBtn.hasAttribute('data-active'), false);
    assert.equal(env.home.querySelector('[data-stat="tokens"] .ag-cs-home-stat-value').textContent, '29k');

    // 2) Click Billable -> persists agCs.homeTokenScope.v1, restores focus, updates KPI to 4k (2k+1k+1k)
    billBtn.focus();
    billBtn.click();
    assert.equal(env.storage.getItem('agCs.homeTokenScope.v1'), 'billable');
    const billBtn2 = env.home.querySelector('[data-metric-mode="billable"]');
    assert.equal(billBtn2.hasAttribute('data-active'), true);
    assert.equal(billBtn2.getAttribute('aria-pressed'), 'true');
    assert.equal(env.doc.activeElement, billBtn2, 'Focus must be preserved on clicked metric button across re-render');
    assert.equal(env.home.querySelector('[data-stat="tokens"] .ag-cs-home-stat-label').textContent, 'Billable tokens');
    assert.equal(env.home.querySelector('[data-stat="tokens"] .ag-cs-home-stat-value').textContent, '4k');
    assert.equal(env.home.querySelector('.ag-cs-home-fun'), null, '4k billable tokens (< 7607 min book) hides funBook');
    // Verify all-mode funBook when >= 7607 tokens, then return to billable mode for Models tab checks
    env.home.querySelector('[data-metric-mode="all"]').click();
    assert.match(env.home.querySelector('.ag-cs-home-fun')?.textContent || '', /used ~1× the tokens in/i);
    env.home.querySelector('[data-metric-mode="billable"]').click();

    // 3) Models tab updates daily bar tooltip + model split input (3k in = input 2k + cacheWrite 1k, excluding 25k cacheRead)
    env.home.querySelector('[data-tab="models"]').click();
    assert.ok(env.home.querySelector('[data-ag-token-scope="1"]'), 'Capsule stays visible on Models tab');
    assert.equal(env.home.querySelector('.ag-cs-home-models-wrap').getAttribute('data-metric-mode'), 'billable');
    assert.match(env.home.querySelector('.ag-cs-home-chart-col').title, /4k/);
    const billSplit = env.home.querySelector('.ag-cs-home-model-split').textContent;
    assert.match(billSplit, /^3k in · 1k out · 89% Cache$/);

    // Switch back to All on Models tab -> input returns to 28k (2k+25k+1k)
    env.home.querySelector('[data-metric-mode="all"]').click();
    assert.equal(env.storage.getItem('agCs.homeTokenScope.v1'), 'all');
    assert.match(env.home.querySelector('.ag-cs-home-chart-col').title, /29k/);
    assert.match(env.home.querySelector('.ag-cs-home-model-split').textContent, /^28k in · 1k out · 89% Cache$/);

    // 4) Quotas tab hides the token metric capsule
    env.home.querySelector('[data-tab="quotas"]').click();
    assert.equal(env.home.querySelector('[data-ag-token-scope="1"]'), null, 'Quotas tab must hide All | Billable capsule');

    // 5) 11-locale completeness & zero CJK leakage in non-CJK locales
    env.home.querySelector('[data-tab="overview"]').click();
    env.home.querySelector('[data-metric-mode="billable"]').click();
    const locales = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
    const nonCjk = new Set(['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
    const hanRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
    for (const loc of locales) {
      curLang = loc;
      ctl.renderHomePanel(true);
      const aTxt = env.home.querySelector('[data-metric-mode="all"]').textContent;
      const bTxt = env.home.querySelector('[data-metric-mode="billable"]').textContent;
      const kLbl = env.home.querySelector('[data-stat="tokens"] .ag-cs-home-stat-label').textContent;
      assert.ok(aTxt && bTxt && kLbl, `Missing labels for ${loc}`);
      if (loc === 'zh-CN') { assert.equal(aTxt, '总计'); assert.equal(bTxt, '计费'); }
      if (loc === 'zh-TW') { assert.equal(aTxt, '總計'); assert.equal(bTxt, '計費'); }
      if (nonCjk.has(loc)) {
        assert.equal(hanRe.test(aTxt), false, `${loc} all label leaked CJK: ${aTxt}`);
        assert.equal(hanRe.test(bTxt), false, `${loc} billable label leaked CJK: ${bTxt}`);
        assert.equal(hanRe.test(kLbl), false, `${loc} billable KPI label leaked CJK: ${kLbl}`);
      }
    }
    ctl.dispose();

    // 6) Fresh controller boot restores persisted 'billable' from localStorage automatically
    curLang = 'en';
    const ctl2 = homeStudioPanel.createHomeStudioPanelController({
      usageCore,
      storageUsageCacheKey: 'test:422:rollup',
      isDestroyed: () => false,
      getHomeLayout: () => 'studio',
      getLang: () => curLang,
      uiText: () => ({}),
      getDisplayName: () => 'Dev',
      ensureHooks: () => null,
      canMountRealCanvas: () => false,
      setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
      runGuardedMut: (fn) => fn(),
    });
    ctl2.renderHomePanel(true);
    assert.equal(env.home.querySelector('[data-metric-mode="billable"]').hasAttribute('data-active'), true);
    assert.equal(env.home.querySelector('[data-stat="tokens"] .ag-cs-home-stat-value').textContent, '4k');
    ctl2.dispose();

    // 7) Monochrome CSS & zero Ch1 schema pollution checks
    assert.ok(modelsChart.MODELS_CHART_CSS.includes('.ag-cs-home-metrics{'));
    assert.equal(/\.ag-cs-home-metric[^{]*\{[^}]*(?:#[0-9a-f]{3,8}|rgb|hsl|blue|cyan|neon)/i.test(modelsChart.MODELS_CHART_CSS), false, 'All | Billable capsule must stay strictly monochrome grayscale');
    assert.equal('homeTokenScope' in cdp.CONFIG_SCHEMA, false, 'Billable toggle must occupy 0 B in Ch1 CONFIG_SCHEMA');
    const ch12Expr = cdp.buildHomeStudioChannelExpression({ homeLayout: 'studio', language: 'zh-CN' }, { noDiskCache: true });
    const ch12Bytes = Buffer.byteLength(ch12Expr, 'utf8');
    assert.ok(ch12Bytes <= 86016, `Ch12 homeStudio must stay <= 86016 B, got ${ch12Bytes}`);

    // 8) Blocker #2 regression: compiled Ch12 bundle preserves L8_T[9] billable funBook string
    const ch12Dom = createStudioDom();
    const ch12Sb = {
      window: null,
      document: ch12Dom.doc,
      localStorage: ch12Dom.storage,
      setTimeout,
      clearTimeout,
      requestAnimationFrame: (fn) => fn(),
      DecompressionStream,
      TextDecoder,
      Uint8Array,
      atob,
      Map,
      Set,
      Intl,
    };
    ch12Sb.window = ch12Sb;
    ch12Sb.globalThis = ch12Sb;
    const ch12Res = vm.runInNewContext(ch12Expr, ch12Sb);
    assert.notEqual(ch12Res?.status, 'error', `Ch12 compiled expression must eval cleanly: ${ch12Res?.error || ''}`);
    const ch12Core = ch12Sb.__agCsUsageCore;
    assert.ok(ch12Core && typeof ch12Core.aggregateUsageRollup === 'function', 'Compiled Ch12 must expose __agCsUsageCore');
    const billRec = [{
      cascadeId: 'conv-ch12-fun',
      stepCount: 2,
      lastModifiedSec: nowSec,
      gmCount: 1,
      subagent: false,
      workspace: 'obsidian-prism',
      calls: 1,
      days: {
        [dToday]: {
          calls: 1,
          input: 5000,
          cacheRead: 20000,
          cacheWrite: 1000,
          output: 2000,
          total: 28000,
          hours: { 11: 1 },
          models: { 'Gemini 4 Neon': { calls: 1, input: 5000, cacheRead: 20000, cacheWrite: 1000, output: 2000, total: 28000 } },
        },
      },
    }];
    const ch12Tot = ch12Core.aggregateUsageRollup(billRec, 'all', 0, 'zh-CN', new Date(), { metricMode: 'all', bookPick: 0 });
    const ch12Bill = ch12Core.aggregateUsageRollup(billRec, 'all', 0, 'zh-CN', new Date(), { metricMode: 'billable', bookPick: 0 });
    assert.match(ch12Tot.funBook || '', /你的 Token 用量相当于/);
    assert.match(ch12Bill.funBook || '', /你的计费 Token 用量相当于/, 'Compiled Ch12 billable mode must retain L8_T[9] funBook');
  } finally {
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = prevLs;
    if (prevRaf === undefined) delete globalThis.requestAnimationFrame; else globalThis.requestAnimationFrame = prevRaf;
  }
});
