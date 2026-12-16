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

function createStudioDom({ throwOnSvgClassName = true } = {}) {
  const storeMem = new Map();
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
      },
      get isConnected() {
        let cur = this;
        while (cur) {
          if (cur === root) return true;
          cur = cur.parentElement || cur.parentNode;
        }
        return false;
      },
      get childElementCount() { return children.length; },
      get previousSibling() {
        const siblings = this.parentElement?.children || [];
        const i = siblings.indexOf(this);
        return i > 0 ? siblings[i - 1] : null;
      },
      get nextSibling() {
        const siblings = this.parentElement?.children || [];
        const i = siblings.indexOf(this);
        return i >= 0 && i + 1 < siblings.length ? siblings[i + 1] : null;
      },
      get textContent() {
        return children.length ? children.map((c) => c.textContent).join('') : this._text;
      },
      set textContent(v) {
        children.length = 0;
        this._text = String(v ?? '');
      },
      appendChild(ch) {
        if (!ch) return ch;
        if (ch._isFrag) {
          for (const fc of [...ch.children]) node.appendChild(fc);
          return ch;
        }
        ch.parentElement = node;
        ch.parentNode = node;
        children.push(ch);
        return ch;
      },
      insertBefore(ch, ref) {
        if (!ch) return ch;
        const oldIdx = children.indexOf(ch);
        if (oldIdx >= 0) children.splice(oldIdx, 1);
        ch.parentElement = node;
        ch.parentNode = node;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, ch);
        else children.push(ch);
        return ch;
      },
      removeChild(ch) {
        const idx = children.indexOf(ch);
        if (idx >= 0) children.splice(idx, 1);
        if (ch) { ch.parentElement = null; ch.parentNode = null; }
        return ch;
      },
      replaceChildren(...next) {
        children.length = 0;
        this._text = '';
        for (const n of next) node.appendChild(n);
      },
      contains(t) {
        if (t === node) return true;
        return children.some((c) => typeof c.contains === 'function' && c.contains(t));
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') this.id = String(v);
        if (k === 'class') cls = String(v);
      },
      getAttribute(k) {
        if (k === 'class') return cls || null;
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute: (k) => attrs.has(k),
      removeAttribute: (k) => { attrs.delete(k); if (k === 'class') cls = ''; },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, new Set());
        listeners.get(ev).add(fn);
      },
      removeEventListener(ev, fn) {
        listeners.get(ev)?.delete(fn);
      },
      listenerCount: (ev) => listeners.get(ev)?.size || 0,
      dispatchEvent(evObj) {
        const ev = typeof evObj === 'string' ? { type: evObj } : evObj;
        let stopped = false;
        const wrapEv = {
          ...ev,
          target: ev.target || node,
          stopPropagation() { stopped = true; },
        };
        let cur = node;
        while (cur && !stopped) {
          for (const fn of cur._getListeners?.(wrapEv.type) || []) fn(wrapEv);
          cur = cur.parentElement;
        }
      },
      _getListeners: (ev) => listeners.get(ev),
      click() { node.dispatchEvent({ type: 'click', target: node }); },
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (matchesSelector(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(node);
        return out;
      },
    };
    if (ns === 'http://www.w3.org/2000/svg' && throwOnSvgClassName) {
      Object.defineProperty(node, 'className', {
        get() { return { baseVal: cls }; },
        set() { throw new TypeError('Cannot set property className of #<SVGElement> which has only a getter'); },
      });
    } else {
      Object.defineProperty(node, 'className', {
        get() { return cls; },
        set(v) { cls = String(v || ''); attrs.set('class', cls); },
      });
    }
    return node;
  }

  function matchesSelector(c, sel) {
    if (sel.startsWith('.')) {
      const m = sel.match(/^\.([a-zA-Z0-9_-]+)(?:\[([a-zA-Z0-9_-]+)="([^"]*)"\])?$/);
      if (!m) return false;
      const hasCls = String(c.getAttribute('class') || '').split(/\s+/).includes(m[1]);
      if (!hasCls) return false;
      return m[2] ? c.getAttribute(m[2]) === m[3] : true;
    }
    if (sel.startsWith('[')) {
      const m = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
      if (!m) return false;
      return m[2] !== undefined ? c.getAttribute(m[1]) === m[2] : c.hasAttribute(m[1]);
    }
    return c.tagName === sel.toUpperCase();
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
    createElement: (t) => makeNode(t),
    createElementNS: (ns, t) => makeNode(t, ns),
    createDocumentFragment: () => {
      const frag = { _isFrag: true, children: [], appendChild(ch) { frag.children.push(ch); return ch; } };
      return frag;
    },
    getElementById: (id) => root.querySelectorAll(`[id="${id}"]`)[0] || null,
    querySelector: (s) => root.querySelector(s),
    querySelectorAll: (s) => root.querySelectorAll(s),
    addEventListener: root.addEventListener.bind(root),
    removeEventListener: root.removeEventListener.bind(root),
    listenerCount: root.listenerCount.bind(root),
    dispatchEvent: root.dispatchEvent.bind(root),
  };
  return {
    doc, root, home,
    storage: { getItem: (k) => storeMem.get(k) ?? null, setItem: (k, v) => storeMem.set(k, String(v)) },
  };
}

test('1. home-studio-models-chart hygiene: <=450 lines, <=40KB, 0 BOM/CRLF/innerHTML/:has, 11-locale 0 CJK in non-CJK', () => {
  const rel = 'src/runtime/home-studio-models-chart.js';
  const buf = fs.readFileSync(path.join(ROOT, rel));
  assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, '0 UTF-8 BOM');
  assert.ok(buf.length <= 40960, `Must stay <= 40,960 B, got ${buf.length}`);
  const txt = buf.toString('utf8');
  assert.equal(txt.includes('\r\n'), false, 'LF only');
  assert.ok(txt.split('\n').length <= 450, `Must stay <= 450 lines, got ${txt.split('\n').length}`);
  assert.equal(/DOMParser|XMLSerializer|insertAdjacentHTML|\.innerHTML\s*=|\.outerHTML\s*=/.test(txt), false, '0 unsafe DOM sinks');
  assert.equal(txt.includes(':has('), false, '0 :has(');
  assert.equal(modelsChart.MODELS_CHART_CSS.includes(':has('), false, 'CSS 0 :has(');

  const locales = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const nonCjk = new Set(['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
  const hanRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  for (const l of locales) {
    const row = modelsChart.MODELS_CHART_I18N[l];
    assert.ok(row, `Missing locale ${l}`);
    for (const k of ['focusLabel', 'resetAll']) {
      assert.ok(typeof row[k] === 'string' && row[k].length > 0, `Missing ${l}.${k}`);
      if (nonCjk.has(l)) assert.equal(hanRe.test(row[k]), false, `${l}.${k} must have 0 CJK: ${row[k]}`);
    }
    assert.equal(row.clickHint, undefined, `Removed tutorial clickHint must not exist in ${l}`);
  }
  assert.equal(modelsChart.normalizeChartLang('yue'), 'zh-CN');
  assert.equal(modelsChart.normalizeChartLang('zh-HK'), 'zh-TW');
});

test('2. PR #367 Models click-to-focus: stacked bar, SVG trend dot & legend row bi-directional focus + toggle/blank/ESC reset', async () => {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLs = globalThis.localStorage;
  const prevRaf = globalThis.requestAnimationFrame;
  const env = createStudioDom({ throwOnSvgClassName: true });
  globalThis.document = env.doc;
  globalThis.window = { localStorage: env.storage, setTimeout, clearTimeout, requestAnimationFrame: (fn) => fn() };
  globalThis.localStorage = env.storage;
  globalThis.requestAnimationFrame = (fn) => fn();

  try {
    const day0 = usageCore.homeDayKey(new Date(Date.now() - 86400000 * 2));
    const day1 = usageCore.homeDayKey(new Date(Date.now() - 86400000));
    const day2 = usageCore.homeDayKey(new Date());
    const focusUsageCore = {
      ...usageCore,
      aggregateUsageRollup: () => ({
        workspaces: [],
        sessions: 3,
        activeSessions: 3,
        archivedSessions: 0,
        calls: 4,
        tokens: 6500,
        subagentTokens: 0,
        cacheHitRate: 0.5,
        activeDays: 3,
        model: 'claude-sonnet-4',
        grid: { cells: [] },
        models: [
          { id: 'claude-sonnet-4', tokens: 2900, sessions: 2, input: 1900, output: 1000, cacheHitRate: 0.5 },
          { id: 'gemini-2.5-pro', tokens: 2600, sessions: 2, input: 1800, output: 800, cacheHitRate: 0.5 },
          { id: 'gpt-5', tokens: 1000, sessions: 2, input: 600, output: 400, cacheHitRate: 0.5 },
        ],
        modelDays: [
          { date: day0, models: { 'gemini-2.5-pro': 1000, 'claude-sonnet-4': 500 } },
          { date: day1, models: { 'claude-sonnet-4': 2400, 'gpt-5': 600 } },
          { date: day2, models: { 'gemini-2.5-pro': 1600, 'gpt-5': 400 } },
        ],
      }),
    };
    const ctl = homeStudioPanel.createHomeStudioPanelController({
      usageCore: focusUsageCore,
      isDestroyed: () => false,
      getHomeLayout: () => 'studio',
      getLang: () => 'zh-CN',
      uiText: () => ({}),
      getDisplayName: () => '',
      ensureHooks: () => null,
      canMountRealCanvas: () => false,
      setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
      runGuardedMut: (fn) => fn(),
    });

    ctl.renderHomePanel(true);
    env.home.querySelector('[data-tab="models"]').click();

    const wrap = env.home.querySelector('.ag-cs-home-models-wrap');
    const focusBar = env.home.querySelector('.ag-cs-home-focus-bar');
    const linePath = env.home.querySelector('.ag-cs-home-chart-line');
    const allSegs = env.home.querySelectorAll('.ag-cs-home-chart-seg');
    const allDots = env.home.querySelectorAll('.ag-cs-home-chart-dot');
    const allRows = env.home.querySelectorAll('.ag-cs-home-model');
    assert.ok(wrap && focusBar && linePath && allSegs.length >= 6 && allDots.length === 3 && allRows.length === 3);
    assert.equal(wrap.getAttribute('data-has-focus'), '0');
    assert.equal(focusBar.hidden, true);
    const overviewLineD = linePath.getAttribute('d');

    // A) Click stacked bar segment -> focuses claude-sonnet-4 across bars, SVG dots & rows, updates trend path
    const claudeSeg = env.home.querySelector('.ag-cs-home-chart-seg[data-model-id="claude-sonnet-4"]');
    claudeSeg.click();
    assert.equal(wrap.getAttribute('data-has-focus'), '1');
    assert.equal(wrap.getAttribute('data-focused-model'), 'claude-sonnet-4');
    assert.equal(focusBar.hidden, false);
    assert.match(focusBar.textContent, /claude-sonnet-4/);
    assert.notEqual(linePath.getAttribute('d'), overviewLineD, 'Focused single model must update SVG trend path');
    for (const el of [...allSegs, ...allDots, ...allRows]) {
      const expected = el.getAttribute('data-model-id') === 'claude-sonnet-4' ? 'active' : 'dim';
      assert.equal(el.getAttribute('data-focus'), expected);
    }
    assert.equal(env.doc.listenerCount('keydown'), 1, 'ESC listener attaches only when focused');

    // B) Re-clicking same model (via legend row) restores full overview
    env.home.querySelector('.ag-cs-home-model[data-model-id="claude-sonnet-4"]').click();
    assert.equal(wrap.getAttribute('data-has-focus'), '0');
    assert.equal(focusBar.hidden, true);
    assert.equal(linePath.getAttribute('d'), overviewLineD);
    assert.equal(env.doc.listenerCount('keydown'), 0, 'ESC listener detaches cleanly on reset');

    // C) Click SVG trend dot -> focus gemini-2.5-pro -> click Reset button
    const gemDot = env.home.querySelector('.ag-cs-home-chart-dot[data-model-id="gemini-2.5-pro"]');
    assert.ok(gemDot);
    gemDot.click();
    assert.equal(wrap.getAttribute('data-focused-model'), 'gemini-2.5-pro');
    env.home.querySelector('[data-ag-hs-focus-reset="1"]').click();
    assert.equal(wrap.getAttribute('data-has-focus'), '0');

    // D) Focus gpt-5 -> press Escape restores overview
    env.home.querySelector('.ag-cs-home-model[data-model-id="gpt-5"]').click();
    assert.equal(wrap.getAttribute('data-focused-model'), 'gpt-5');
    env.doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
    assert.equal(wrap.getAttribute('data-has-focus'), '0');
    assert.equal(env.doc.listenerCount('keydown'), 0);

    // E) Focus -> blank click resets overview; dispose removes any leftover listener
    env.home.querySelector('.ag-cs-home-model[data-model-id="gpt-5"]').click();
    wrap.click();
    assert.equal(wrap.getAttribute('data-has-focus'), '0');
    env.home.querySelector('.ag-cs-home-model[data-model-id="gpt-5"]').click();
    ctl.dispose();
    assert.equal(env.doc.listenerCount('keydown'), 0);
  } finally {
    globalThis.window = prevWin;
    globalThis.document = prevDoc;
    globalThis.localStorage = prevLs;
    globalThis.requestAnimationFrame = prevRaf;
  }
});

test('3. Ch12 bundle builds with home-studio-models-chart.js within budget, keeps panel < 63,268 B, and tears down cleanly', () => {
  const panelBytes = fs.statSync(path.join(ROOT, 'home-studio-panel.js')).size;
  assert.ok(panelBytes < 59000, `home-studio-panel.js should shrink well below 63,268 B ratchet, got ${panelBytes} B`);

  const ch12Spec = cdp.findChannel('homeStudio');
  assert.ok(ch12Spec.files.includes('src/runtime/home-studio-models-chart.js'));
  const expr = cdp.buildHomeStudioChannelExpression({ homeLayout: 'studio' }, { noDiskCache: true });
  const exprBytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(exprBytes > 20000 && exprBytes <= ch12Spec.budgetBytes, `Ch12 ${exprBytes} B must fit budget ${ch12Spec.budgetBytes} B`);

  const ctx = {
    setTimeout, clearTimeout,
    document: { documentElement: { removeAttribute() {} }, getElementById: () => null, querySelectorAll: () => [] },
    location: { href: 'vscode-file://vscode-app/index.html' },
    console,
  };
  ctx.window = ctx; ctx.globalThis = ctx; ctx.self = ctx; ctx.top = ctx;
  const res = vm.runInNewContext(expr, ctx);
  assert.equal(res.ok, true);
  assert.equal(typeof ctx.__agPrismHomeModelsChart?.renderModelsView, 'function');

  const teardown = require(path.join(ROOT, 'src', 'channels', 'channel-teardowns.cjs')).HOME_STUDIO_REMOVE_EXPRESSION;
  vm.runInNewContext(teardown, ctx);
  assert.equal(ctx.__agPrismHomeModelsChart, undefined, 'HOME_STUDIO_REMOVE_EXPRESSION must clean __agPrismHomeModelsChart');
});
