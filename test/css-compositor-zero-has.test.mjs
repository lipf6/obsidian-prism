import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const STYLE_PATH = path.join(ROOT, 'style.css');
const UPSTREAM_PATH = path.join(ROOT, 'vendor', 'effort-slider', 'upstream-client.js');
const SIDEBAR_PATH = path.join(ROOT, 'vendor', 'sidebar-studio', 'sidebar-client.js');

const styleBuf = fs.readFileSync(STYLE_PATH);
const styleCss = styleBuf.toString('utf8');
const upstreamSrc = fs.readFileSync(UPSTREAM_PATH, 'utf8');
const sidebarSrc = fs.readFileSync(SIDEBAR_PATH, 'utf8');
const upstreamMod = require(UPSTREAM_PATH);
const cdp = require(path.join(ROOT, 'cdp.js'));
const { minifyCss, flattenNestedCss } = require(path.join(ROOT, 'src', 'compiler', 'css-pack.cjs'));
const flatStyleCss = minifyCss(flattenNestedCss(minifyCss(styleCss)));

function extractKeyframesBody(css, name) {
  const re = new RegExp(`@keyframes\\s+${name}\\s*\\{`);
  const m = re.exec(css);
  if (!m) return null;
  let depth = 1;
  let i = m.index + m[0].length;
  const start = i;
  for (; i < css.length && depth > 0; i += 1) {
    if (css[i] === '{') depth += 1;
    else if (css[i] === '}') depth -= 1;
  }
  return depth === 0 ? css.slice(start, i - 1) : null;
}

function makeMiniEnv() {
  const mkNode = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const styles = new Map();
    const classes = new Set(String(opts.className || '').split(/\s+/).filter(Boolean));
    const listeners = new Map();
    const node = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      parentElement: null,
      parentNode: null,
      children: [],
      childNodes: [],
      isConnected: true,
      _text: opts.text || '',
      get className() { return [...classes].join(' '); },
      set className(v) { classes.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      classList: {
        add: (...cs) => cs.forEach((c) => classes.add(c)),
        remove: (...cs) => cs.forEach((c) => classes.delete(c)),
        contains: (c) => classes.has(c),
        toggle: (c, force) => { const on = force === undefined ? !classes.has(c) : Boolean(force); on ? classes.add(c) : classes.delete(c); return on; },
      },
      style: {
        setProperty: (k, v) => styles.set(k, String(v)),
        getPropertyValue: (k) => styles.get(k) || '',
        removeProperty: (k) => styles.delete(k),
      },
      get textContent() { return this.children.length ? this.children.map((c) => c.textContent).join(' ') : this._text; },
      set textContent(v) { this._text = String(v); },
      get firstChild() { return this.childNodes[0] || null; },
      get firstElementChild() { return this.children[0] || null; },
      get lastElementChild() { return this.children[this.children.length - 1] || null; },
      get nextSibling() {
        const p = this.parentNode;
        if (!p) return null;
        const idx = p.childNodes.indexOf(this);
        return idx >= 0 ? p.childNodes[idx + 1] || null : null;
      },
      get nextElementSibling() {
        const p = this.parentElement;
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
        child.parentElement = this;
        this.children.push(child);
        this.childNodes.push(child);
        return child;
      },
      insertBefore(child, ref) {
        if (child.parentNode) child.parentNode.removeChild(child);
        child.parentNode = this;
        child.parentElement = this;
        const idx = ref ? this.children.indexOf(ref) : -1;
        if (idx >= 0) {
          this.children.splice(idx, 0, child);
          this.childNodes.splice(idx, 0, child);
        } else {
          this.children.push(child);
          this.childNodes.push(child);
        }
        return child;
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) this.children.splice(idx, 1);
        const cidx = this.childNodes.indexOf(child);
        if (cidx >= 0) this.childNodes.splice(cidx, 1);
        child.parentNode = null;
        child.parentElement = null;
        return child;
      },
      remove() { if (this.parentNode) this.parentNode.removeChild(this); },
      contains(other) {
        for (let c = other; c; c = c.parentNode) if (c === this) return true;
        return false;
      },
      matches(sel) {
        return String(sel).split(',').some((part) => {
          const s = part.trim();
          if (!s) return false;
          if (s.startsWith('div[')) {
            if (this.tagName !== 'DIV') return false;
            return this.matches(s.slice(3));
          }
          if (s.startsWith('button[')) {
            if (this.tagName !== 'BUTTON') return false;
            return this.matches(s.slice(6));
          }
          if (s.startsWith('.')) return classes.has(s.slice(1));
          if (s.startsWith('#')) return attrs.get('id') === s.slice(1);
          const attrMatches = [...s.matchAll(/\[([^\]=^]+)(?:(\^)?=["']?([^"'\]]*)["']?)?\]/g)];
          if (attrMatches.length > 0 && attrMatches.map((m) => m[0]).join('') === s) {
            return attrMatches.every(([, k, caret, val]) => {
              if (!attrs.has(k)) return false;
              if (val === undefined) return true;
              const cur = attrs.get(k);
              return caret ? cur.startsWith(val) : cur === val;
            });
          }
          return this.tagName === s.toUpperCase();
        });
      },
      closest(sel) {
        for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c;
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children) {
            if (ch.matches(sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type).add(fn);
      },
      removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
      dispatch(type, ev = {}) {
        const e = Object.assign({ type, target: this, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} }, ev);
        for (const fn of [...(listeners.get(type) || [])]) fn(e);
      },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 220, height: 28, right: 220, bottom: 28 }),
      clientWidth: 220,
    };
    return node;
  };
  const html = mkNode('html');
  const head = mkNode('head');
  const body = mkNode('body');
  html.appendChild(head);
  html.appendChild(body);
  const doc = {
    documentElement: html,
    head,
    body,
    createElement: (t) => mkNode(t),
    getElementById: (id) => html.querySelector(`#${id}`),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };
  const win = {
    document: doc,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    MutationObserver: class { observe() {} disconnect() {} },
  };
  doc.defaultView = win;
  return { mkNode, html, head, body, doc, win };
}

test('1. Zero :has() across upstream-client.js (source + compiled Ch14), style.css & sidebar-client.js', () => {
  assert.equal((upstreamSrc.match(/:has\(/g) || []).length, 0, 'upstream-client.js must contain 0 :has() selectors');
  assert.equal((styleCss.match(/:has\(/g) || []).length, 0, 'style.css must contain 0 :has() selectors');
  assert.equal((sidebarSrc.match(/:has\s*\(/g) || []).length, 0, 'sidebar-client.js must contain 0 :has() selectors');

  const ch14 = cdp.buildEffortSliderChannelExpression(cdp.DEFAULT_CONFIG);
  assert.ok(ch14.length > 0, 'Channel 14 effortSlider must compile');
  assert.equal((ch14.match(/:has\(/g) || []).length, 0, 'Compiled Channel 14 effortSlider must contain 0 :has()');
});

test('2. All target animations use pure GPU compositor transform/opacity while preserving default frosted-glass & 300Hz smoothness', () => {
  // 2a) style.css: 5 converted @keyframes use only transform/opacity (no --_fa, background-position, box-shadow, background-color)
  for (const name of ['ag-f-ob', 'ag-c-sw', 'ag-sp-t', 'ag-cs-sonar-pulse', 'ag-cs-sonar-pulse-light']) {
    const body = extractKeyframesBody(styleCss, name);
    assert.ok(body, `style.css must keep @keyframes ${name}`);
    assert.equal(/--_fa|background-position|box-shadow|background-color/.test(body), false, `@keyframes ${name} must not animate non-composited properties: ${body}`);
    assert.ok(/transform|opacity/.test(body), `@keyframes ${name} must animate GPU compositor transform/opacity`);
  }
  assert.equal(/@property\s+--_fa\b/.test(styleCss), false, 'style.css must remove @property --_fa');
  assert.equal(/var\(--_fa\)/.test(styleCss), false, 'style.css must remove all var(--_fa) references');

  // Overview shell stays free of static idle will-change; running-only ::after promotes opacity to compositor
  const ovShellLine = styleCss.split('\n').find((l) => l.includes('& [data-ag-cs-overview-shell="1"]{')) || '';
  const ovBrLine = styleCss.split('\n').find((l) => l.includes('[data-ag-overview-running="1"]::after') && l.includes('ag-ov-br 4s ease-in-out infinite')) || '';
  assert.ok(ovShellLine.includes('isolation:isolate;'), 'overview shell must set isolation:isolate');
  assert.equal(ovShellLine.includes('will-change'), false, 'idle overview shell must not declare static will-change');
  assert.ok(ovBrLine.includes('contain:paint;transform:translateZ(0);'), 'ag-ov-br::after must isolate paint & promote compositor layer');
  assert.ok(ovBrLine.includes('will-change:opacity;'), 'running-only ag-ov-br::after must promote opacity to compositor');

  // Preserve default frosted-glass backdrop-filter (300Hz quality redline)
  assert.ok(styleCss.includes('backdrop-filter:blur(16px) saturate(140%)!important'), 'default frosted-glass backdrop-filter must remain intact');

  // 2b) style.css: exact Tailwind classes, precomputed --ag-stream-f0..f4 tokens, .agy-scroll-bottom contain & safe transition
  assert.equal(styleCss.includes('[class*="animate-spin"]'), false);
  assert.equal(styleCss.includes('[class*="animate-pulse"]'), false);
  assert.equal(styleCss.includes('[class*="animate-bounce"]'), false);
  assert.ok(styleCss.includes('.animate-spin,.animate-pulse,.animate-bounce'), 'win-blur pause must use exact .animate-* classes');
  for (let i = 0; i <= 4; i += 1) {
    assert.ok(styleCss.includes(`:root::highlight(ag-stream-f${i}){color:var(--ag-stream-f${i})}`), `::highlight(ag-stream-f${i}) must reference precomputed --ag-stream-f${i}`);
    assert.match(styleCss, new RegExp(`--ag-stream-f${i}:#[0-9A-Fa-f]{8}\\b`), `style.css must precompute static 8-digit hex --ag-stream-f${i} tokens for built-in palettes`);
  }
  const scrollLine = styleCss.split('\n').find((l) => l.includes('& .agy-scroll-bottom{')) || '';
  assert.ok(scrollLine.includes('contain:layout style paint;'), '.agy-scroll-bottom must set contain:layout style paint');
  assert.equal(scrollLine.includes('margin-left'), false, '.agy-scroll-bottom transition must not animate non-composited margin-left');

  // 2c) upstream-client.js: GPU ces-glow-flash / ces-text-bloom, 0 redundant @property, drag-only will-change, explicit .ces-set-opt transition
  const sliderCss = JSON.parse((upstreamSrc.match(/var SLIDER_CSS = ("(?:\\.|[^"\\])*");/) || [])[1] || '""');
  for (const name of ['ces-glow-flash', 'ces-text-bloom']) {
    const body = extractKeyframesBody(sliderCss, name);
    assert.ok(body, `SLIDER_CSS must define @keyframes ${name}`);
    assert.equal(/filter\s*:|text-shadow\s*:/.test(body), false, `@keyframes ${name} must not animate filter or text-shadow: ${body}`);
    assert.ok(/transform|opacity/.test(body), `@keyframes ${name} must animate transform/opacity`);
  }
  assert.equal(/@property\b/.test(sliderCss), false, 'SLIDER_CSS must remove all 3 uninterpolated @property rules');
  const knobRule = (sliderCss.match(/\.ces-knob\{[^}]*\}/) || [])[0] || '';
  assert.equal(knobRule.includes('will-change'), false, '.ces-knob must not declare static will-change');
  assert.ok(sliderCss.includes(".ces-root[data-ces-dragging='1'] .ces-knob{will-change:transform}"), '.ces-knob must apply will-change:transform only while dragging');
  const setOptRule = (sliderCss.match(/\.ces-set-opt\{[^}]*\}/) || [])[0] || '';
  assert.equal(setOptRule.includes('transition:all'), false, '.ces-set-opt must not use transition:all');
  assert.ok(setOptRule.includes('transition:background-color .12s ease,border-color .12s ease,color .12s ease'));

  // 2d) sidebar-client.js: GPU rotate() vessel halo, 0 @property --ag-sb-halo-angle, explicit .ag-prism-sb-pin-drop transition
  const sbCssBlock = (sidebarSrc.match(/const CLIENT_CSS = \[\s*([\s\S]*?)\s*\]\.join\(''\);/) || [])[1] || '';
  const sbCss = vm.runInNewContext(`[${sbCssBlock}]`).join('\n');
  assert.equal(sbCss.includes('@property --ag-sb-halo-angle'), false, 'sidebar-client.js must remove @property --ag-sb-halo-angle');
  assert.equal(sbCss.includes('--ag-sb-halo-angle'), false, 'sidebar-client.js must remove all --ag-sb-halo-angle references');
  assert.ok(sbCss.includes('.ag-prism-vessel-halo{') && sbCss.includes('overflow:hidden;'), 'vessel halo wrapper must clip rotated conic layer via overflow:hidden');
  const haloKf = extractKeyframesBody(sbCss, 'ag-sb-halo');
  assert.ok(haloKf && haloKf.includes('rotate(0deg)') && haloKf.includes('rotate(360deg)'), 'ag-sb-halo must rotate via pure GPU transform');
  assert.ok(sidebarSrc.includes("el('div', 'ag-prism-vessel-halo')"), 'sidebar-client.js must mount .ag-prism-vessel-halo inside .ag-prism-vessel');
  const pinDropRule = (sbCss.match(/\.ag-prism-sb-pin-drop\{[^}]*\}/) || [])[0] || '';
  assert.equal(pinDropRule.includes('transition:all'), false, '.ag-prism-sb-pin-drop must not use transition:all');
  assert.ok(pinDropRule.includes('background-color 150ms ease,border-color 150ms ease'));
});

test('3. Offscreen pause hook [data-ag-offscreen="1"] pauses offscreen indicators only and never affects visible elements', () => {
  const offMatch = flatStyleCss.match(/[^{}]*\[data-ag-offscreen="1"\][^{}]*\{animation-play-state:paused!important\}/);
  assert.ok(offMatch, 'flattened style.css must define [data-ag-offscreen="1"] pause rule');
  const offRule = offMatch[0];
  for (const sel of [
    'html[data-ag-cs-style] [data-ag-offscreen="1"]',
    'html[data-ag-cs-style] [data-ag-offscreen="1"]::before',
    'html[data-ag-cs-style] [data-ag-offscreen="1"]::after',
    'html[data-ag-cs-style] [data-ag-offscreen="1"] [data-agent-state-dot]:first-child',
  ]) {
    assert.ok(offRule.includes(sel), `offscreen pause rule missing selector: ${sel}`);
  }
  assert.ok(offRule.includes('animation-play-state:paused!important'), 'offscreen hook must set animation-play-state:paused!important');
  // Must appear strictly after status-loading-spinner rule so equal-specificity !important wins for offscreen dots
  const spinnerIdx = flatStyleCss.indexOf('[data-testid="status-loading-spinner"]{contain:strict;');
  const offIdx = flatStyleCss.indexOf(offRule);
  assert.ok(spinnerIdx > 0 && offIdx > spinnerIdx, 'offscreen pause rule must follow status-loading-spinner declaration');
  // Every selector in the offscreen rule must be gated by [data-ag-offscreen="1"] so visible rows stay 300Hz
  const selList = offRule.slice(0, offRule.indexOf('{')).split(',');
  for (const s of selList) {
    assert.ok(s.includes('[data-ag-offscreen="1"]'), `every selector in offscreen rule must require [data-ag-offscreen="1"], got: ${s}`);
  }
});

test('4. Runtime attribute tagging replaces all 15 :has() rules in upstream-client.js & toggles drag-only will-change cleanly', () => {
  const env = makeMiniEnv();
  const opts = [
    { label: 'Gemini 4 Carbon (Low)', value: 'c-low' },
    { label: 'Gemini 4 Carbon (High)', value: 'c-high' },
    { label: 'Orchestrator', value: 'orch' },
  ];
  const effortIdx = new Map([['Gemini 4 Carbon', new Map([['low', opts[0]], ['high', opts[1]]])]]);
  const gmFiber = {
    memoizedProps: { value: { setModelConfigByLabelForConversation() {}, setCurrentModelConfigByLabel() {} } },
    return: null,
  };
  const fiber = {
    memoizedProps: {
      value: {
        effortIndex: effortIdx,
        modelOptions: opts,
        selectedModel: opts[1],
        orchestratorPlanners: [opts[0], opts[1]],
        orchestratorPlannerIndex: effortIdx,
        orchestratorDefaultPlanner: opts[1],
        orchestratorPick: { model: opts[1].value, select() {} },
      },
    },
    return: gmFiber,
  };

  const trigger = env.mkNode('button', { attrs: { 'data-testid': 'model-selector-trigger', 'aria-expanded': 'true' }, text: 'Gemini 4 Carbon High' });
  trigger.__reactFiber$t = fiber;
  env.body.appendChild(trigger);

  const panel = env.mkNode('div', { attrs: { 'data-testid': 'model-selector-panel' } });
  panel.__reactFiber$t = fiber;
  const listWrap = env.mkNode('div');
  const groupItem = env.mkNode('div', { attrs: { role: 'menuitem' } });
  const groupSpan = env.mkNode('span', { attrs: { 'data-testid': 'model-selector-effort-group', 'data-model-base': 'Gemini 4 Carbon' }, text: 'Gemini 4 Carbon' });
  groupItem.appendChild(groupSpan);
  listWrap.appendChild(groupItem);
  panel.appendChild(listWrap);
  env.body.appendChild(panel);

  // Native effort option submenu + presentation wrapper (should be tagged data-ces-hide-panel="1")
  const effPres = env.mkNode('div', { attrs: { role: 'presentation' } });
  const effMenu = env.mkNode('div', { attrs: { role: 'menu' } });
  effMenu.appendChild(env.mkNode('div', { attrs: { 'data-testid': 'model-selector-effort-option' }, text: 'High' }));
  effPres.appendChild(effMenu);
  env.body.appendChild(effPres);

  // L2 orchestrator submenu with trailing non-check icon span and nested L3 effort menu
  const l2Pres = env.mkNode('div', { attrs: { role: 'presentation' } });
  const l2Menu = env.mkNode('div', { attrs: { role: 'menu' } });
  const l2Row = env.mkNode('div', { attrs: { role: 'menuitem', 'data-testid': 'orchestrator-picker-row' } });
  l2Row.appendChild(env.mkNode('span', { text: 'Gemini 4 Carbon' }));
  const chevWrap = env.mkNode('span');
  chevWrap.appendChild(env.mkNode('svg', { className: 'lucide-chevron-right' }));
  l2Row.appendChild(chevWrap);
  l2Menu.appendChild(l2Row);

  const l3Pres = env.mkNode('div', { attrs: { role: 'presentation' } });
  const l3Menu = env.mkNode('div', { attrs: { role: 'menu' } });
  const l3Eff = env.mkNode('div', { attrs: { 'data-testid': 'orchestrator-picker-effort' }, text: 'High' });
  l3Menu.appendChild(l3Eff);
  l3Pres.appendChild(l3Menu);
  l2Menu.appendChild(l3Pres);
  l2Pres.appendChild(l2Menu);
  env.body.appendChild(l2Pres);

  const obs = upstreamMod.installAntigravityObserver({ document: env.doc, window: env.win, MutationObserver: env.win.MutationObserver });
  try {
    assert.equal(env.html.getAttribute('data-ces-slider-ready'), '1');
    assert.equal(groupItem.getAttribute('data-ces-effort-group-item'), '1', 'effort-group menuitem must get data-ces-effort-group-item=1');
    assert.equal(effMenu.getAttribute('data-ces-hide-panel'), '1', 'native effort submenu must get data-ces-hide-panel=1');
    assert.equal(effPres.getAttribute('data-ces-hide-panel'), '1', 'native effort presentation wrapper must get data-ces-hide-panel=1');
    assert.equal(l2Menu.getAttribute('data-ag-cs-orch-l2'), '1');
    assert.equal(l2Menu.hasAttribute('data-ces-hide-panel'), false, 'L2 menu must never get data-ces-hide-panel');
    assert.equal(l2Pres.hasAttribute('data-ces-hide-panel'), false, 'L2 presentation wrapper must never get data-ces-hide-panel');
    assert.equal(chevWrap.getAttribute('data-ces-has-icon'), '1', 'L2 row trailing non-check icon span must get data-ces-has-icon=1');
    assert.equal(l3Eff.getAttribute('data-ces-hide-panel'), '1');
    assert.equal(l3Menu.getAttribute('data-ces-hide-panel'), '1');
    assert.equal(l3Pres.getAttribute('data-ces-hide-panel'), '1');

    // Drag-only will-change hook on .ces-root
    const sliderRoot = panel.querySelector('.ces-root');
    const track = panel.querySelector('.ces-track');
    assert.ok(sliderRoot && track);
    assert.equal(sliderRoot.hasAttribute('data-ces-dragging'), false, 'idle slider must not set data-ces-dragging');
    track.dispatch('pointerdown', { button: 0, clientX: 60, pointerId: 1 });
    assert.equal(sliderRoot.getAttribute('data-ces-dragging'), '1', 'dragging slider must set data-ces-dragging=1');
    track.dispatch('pointerup', { button: 0, clientX: 120, pointerId: 1 });
    assert.equal(sliderRoot.hasAttribute('data-ces-dragging'), false, 'pointerup must clear data-ces-dragging');
  } finally {
    obs.stop();
  }

  // Symmetric cleanup after stop()
  assert.equal(groupItem.hasAttribute('data-ces-effort-group-item'), false);
  assert.equal(effMenu.hasAttribute('data-ces-hide-panel'), false);
  assert.equal(effPres.hasAttribute('data-ces-hide-panel'), false);
  assert.equal(chevWrap.hasAttribute('data-ces-has-icon'), false);
  assert.equal(l3Menu.hasAttribute('data-ces-hide-panel'), false);
});

test('5. style.css .agy-overlay button sizing rule uses zero :has(), skips palette="host", and exempts agy-powertools popups and subagent buttons', () => {
  assert.equal(styleCss.includes(':has('), false, 'style.css must keep strictly 0 :has()');
  assert.equal(flatStyleCss.includes(':has('), false, 'flattened style.css must keep strictly 0 :has()');

  const rawRuleLine = styleCss
    .split('\n')
    .find((l) => l.includes('.agy-overlay:not([data-hover-card-popup])') && l.includes('min-height:30px!important'));
  assert.ok(rawRuleLine, 'style.css must contain the .agy-overlay menu item sizing rule');
  assert.ok(
    rawRuleLine.startsWith('&:not([data-ag-cs-palette="host"]) .agy-overlay:not('),
    '.agy-overlay item sizing rule must gate on &:not([data-ag-cs-palette="host"]) just like the overlay shell rule'
  );
  const overlayNotMatch = rawRuleLine.match(/\.agy-overlay(?::not\([^)]+\))+/);
  assert.ok(overlayNotMatch, 'style.css .agy-overlay rule must declare :not(...) exclusions');
  const overlayNotChain = overlayNotMatch[0];
  for (const requiredPopupId of [
    '[data-testid="agy-context-popup"]',
    '[data-testid="agy-subagent-popover"]',
    '[data-testid="agy-stats-popup"]',
    '[data-ag-ext-plugin="1"]',
  ]) {
    assert.ok(
      new RegExp(`:not\\([^)]*${requiredPopupId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(overlayNotChain),
      `style.css .agy-overlay :not(...) exclusion missing: ${requiredPopupId}`
    );
  }
  for (const requiredExcl of [
    ':not([data-testid^="agy-subagent-ctx-"])',
    ':not([data-testid="agy-subagent-open-btn"])',
    ':not([role="switch"]):not([role="checkbox"],[aria-checked],[data-state],.rounded-full)',
    ':not(:is([data-testid="agy-context-popup"],[data-testid="agy-subagent-popover"],[data-testid="agy-stats-popup"]) :is(.agy-overlay-item,[role],button))',
  ]) {
    assert.ok(rawRuleLine.includes(requiredExcl), `style.css .agy-overlay rule missing exclusion: ${requiredExcl}`);
  }

  // Verify flattened output preserves host-palette guard, all agy-powertools popup/descendant exclusions (zero universal *) & normal menu item styling
  const flatMatch = flatStyleCss.match(/[^{}]*agy-context-popup[^{}]*\{[^}]*min-height:30px!important[^}]*\}/);
  assert.ok(flatMatch, 'flattened CSS must retain .agy-overlay sizing rule with agy-context-popup exclusion');
  const flatSel = flatMatch[0].slice(0, flatMatch[0].indexOf('{'));
  assert.ok(flatSel.includes('html[data-ag-cs-style]:not([data-ag-cs-palette="host"])'), 'flattened selector must keep :not([data-ag-cs-palette="host"])');
  const flatOverlayNot = (flatSel.match(/\.agy-overlay(?::not\([^)]+\))+/) || [''])[0];
  assert.ok(
    /:not\([^)]*\[data-testid="agy-context-popup"\]/.test(flatOverlayNot) &&
      /:not\([^)]*\[data-testid="agy-subagent-popover"\]/.test(flatOverlayNot) &&
      /:not\([^)]*\[data-testid="agy-stats-popup"\]/.test(flatOverlayNot),
    'flattened selector must exempt all 3 agy-powertools popup containers'
  );
  assert.ok(
    flatSel.includes(
      'button:not(.ces-knob):not([data-testid^="permissions-"]):not([data-testid^="agy-subagent-ctx-"]):not([data-testid="agy-subagent-open-btn"]):not([role="switch"]):not([role="checkbox"],[aria-checked],[data-state],.rounded-full)'
    ),
    'flattened selector must exempt agy-powertools subagent buttons, host [role="switch"]/checkbox/aria-checked/data-state toggles, and .rounded-full circular icon buttons (PR #310)'
  );
  assert.ok(
    flatSel.includes(':not(:is([data-testid="agy-context-popup"],[data-testid="agy-subagent-popover"],[data-testid="agy-stats-popup"]) :is(.agy-overlay-item,[role],button))'),
    'flattened selector must preserve all 3 agy-powertools descendant exclusions using explicit tags/attrs without universal *'
  );
  assert.equal(flatSel.replace(/\[[^\]]*\*[^\]]*\]/g, '').includes('*'), false, '.agy-overlay flattened selector must contain 0 universal *');
  assert.ok(flatSel.includes('.agy-overlay-item') && flatSel.includes('[role="menuitem"]'), 'normal host overlay menu items must stay styled');

  // PR #286 + non-role-switch overlay toggles (e.g. Archived only): scope .rounded-full badge-pill rules to model-selector-panel and exempt :empty / [role="switch"]
  const pillExcl = '[data-testid="model-selector-panel"] :is(.agy-overlay-item,[role="menuitem"]) .rounded-full:not(:empty):not([role="switch"]):not([role="switch"] .rounded-full)';
  const rawPillLines = styleCss.split('\n').filter((l) => l.includes('[data-testid="model-selector-panel"] :is(.agy-overlay-item,[role="menuitem"]) .rounded-full'));
  assert.equal(rawPillLines.length, 2, 'style.css must have dark and light model-selector-panel .rounded-full badge rules');
  for (const l of rawPillLines) {
    assert.ok(l.includes(pillExcl), `model-selector-panel .rounded-full rule must exempt :empty and [role="switch"]: ${l}`);
  }
  assert.equal(
    styleCss.includes(':is(.agy-overlay-item,[data-testid="model-selector-panel"] [role="menuitem"]) .rounded-full'),
    false,
    'generic .agy-overlay-item .rounded-full must not hijack non-[role="switch"] toggle switches'
  );
  assert.ok(flatStyleCss.includes(':not(:empty):not([role="switch"]):not([role="switch"] .rounded-full)'), 'flattened CSS must retain :empty and [role="switch"] exemptions on .rounded-full badge rules');
});

test('6. style.css bottom-0 fade overlay mask rule excludes [data-testid="conversation-navigator"] and full-height side rails with 0 :has()', () => {
  assert.equal(styleCss.includes(':has('), false, 'style.css must keep strictly 0 :has()');
  assert.equal(flatStyleCss.includes(':has('), false, 'flattened style.css must keep strictly 0 :has()');

  const rawLine = styleCss
    .split('\n')
    .find((l) => l.includes('div.pointer-events-none.bottom-0') && l.includes('opacity:0!important'));
  assert.ok(rawLine, 'style.css must define the bottom-0 fade overlay hide rule without [class*=]');

  const splitTopLevelSelectors = (selText) => {
    const out = [];
    let pDepth = 0;
    let bDepth = 0;
    let quote = '';
    let start = 0;
    for (let i = 0; i < selText.length; i += 1) {
      const ch = selText[i];
      if (quote) {
        if (ch === '\\') { i += 1; continue; }
        if (ch === quote) quote = '';
        continue;
      }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') pDepth += 1;
      else if (ch === ')') pDepth = Math.max(0, pDepth - 1);
      else if (ch === '[') bDepth += 1;
      else if (ch === ']') bDepth = Math.max(0, bDepth - 1);
      else if (ch === ',' && pDepth === 0 && bDepth === 0) {
        out.push(selText.slice(start, i).trim());
        start = i + 1;
      }
    }
    out.push(selText.slice(start).trim());
    return out.filter(Boolean);
  };

  const requiredExcl = ':not([data-testid="conversation-navigator"]):not(.inset-y-0):not(.top-0)';
  const rawBodyStart = rawLine.indexOf('{');
  const rawBranches = splitTopLevelSelectors(rawLine.slice(0, rawBodyStart));
  assert.equal(rawBranches.length, 2, `expected 2 selector branches on bottom-0 fade rule, got ${rawBranches.length}`);
  for (const branch of rawBranches) {
    assert.ok(
      branch.includes(`div.pointer-events-none.bottom-0${requiredExcl}`),
      `source branch must restrict to .bottom-0 and exclude conversation-navigator & full-height rails with 0 [class*=]: ${branch}`
    );
  }

  const flatMatches = [...flatStyleCss.matchAll(/([^{}]+)\{([^{}]*opacity:0!important[^{}]*)\}/g)];
  const fadeRules = flatMatches.filter((m) => m[1].includes('pointer-events-none'));
  assert.equal(fadeRules.length, 1, `expected exactly 1 flattened pointer-events-none opacity:0 rule, got ${fadeRules.length}`);

  const flatBranches = splitTopLevelSelectors(fadeRules[0][1]);
  assert.equal(flatBranches.length, 2, 'flattened bottom-0 fade rule must preserve both branches');
  for (const branch of flatBranches) {
    assert.ok(
      branch.includes(`div.pointer-events-none.bottom-0${requiredExcl}`),
      `flattened branch must restrict to .bottom-0 and exclude conversation-navigator & full-height rails with 0 [class*=]: ${branch}`
    );
  }

  // Evaluate simplified selector semantics against real host DOM shapes for conversation-navigator vs bottom fade overlay
  const matchesTargetDiv = (branch, divSpec) => {
    const tail = branch.slice(branch.lastIndexOf('div.pointer-events-none'));
    const tokens = String(divSpec.className || '').split(/\s+/).filter(Boolean);
    const testId = String(divSpec.testId || '');
    if (!tokens.includes('pointer-events-none')) return false;
    if (tail.includes('.bottom-0') && !tokens.includes('bottom-0')) return false;
    if (tail.includes(':not([data-testid="conversation-navigator"])') && testId === 'conversation-navigator') return false;
    if (tail.includes(':not(.inset-y-0)') && tokens.includes('inset-y-0')) return false;
    if (tail.includes(':not(.top-0)') && tokens.includes('top-0')) return false;
    return true;
  };

  // Host left Q&A dot rail variants must NEVER be hidden by either branch
  const protectedRails = [
    { testId: 'conversation-navigator', className: 'pointer-events-none absolute inset-y-0 left-0 flex flex-col' },
    { testId: 'conversation-navigator', className: 'pointer-events-none absolute left-0 top-0 bottom-0' },
    { testId: 'conversation-navigator', className: 'pointer-events-none flex' },
    { testId: '', className: 'pointer-events-none absolute inset-y-0 left-0 z-10' },
    { testId: '', className: 'pointer-events-none absolute top-0 bottom-0 left-0 z-10' },
  ];
  for (const rail of protectedRails) {
    for (const branch of flatBranches) {
      assert.equal(
        matchesTargetDiv(branch, rail),
        false,
        `bottom-0 fade branch must NEVER match host nav rail (${JSON.stringify(rail)}): ${branch}`
      );
    }
  }

  // Genuine bottom fade overlay must STILL be matched and hidden by both branches
  const realBottomMask = { testId: '', className: 'pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t' };
  for (const branch of flatBranches) {
    assert.equal(matchesTargetDiv(branch, realBottomMask), true, `genuine bottom fade mask must still match: ${branch}`);
  }

  // Confirm conversation-navigator pointer-events rule remains intact and no other opacity:0 rule targets it
  assert.ok(
    flatStyleCss.includes('html[data-ag-cs-style] [data-testid="conversation-navigator"]{pointer-events:auto!important}'),
    'flattened CSS must preserve [data-testid="conversation-navigator"]{pointer-events:auto!important}'
  );
  for (const [, sel] of flatMatches) {
    assert.equal(
      /(?:^|[\s,>~+])\[data-testid="conversation-navigator"\]/.test(sel),
      false,
      `no opacity:0!important rule may directly target [data-testid="conversation-navigator"]: ${sel}`
    );
  }
});

test('sidebar conversation rows unify padding-left:30px!important so pinned rows align with grouped rows and clear the left accent bar', () => {
  const targetSel = 'html[data-ag-cs-style][data-ag-cs-sidebar="on"] [data-testid="conversation-row-sidebar"]';
  const flatRules = [...flatStyleCss.matchAll(/([^{}]+)\{([^{}]+)\}/g)];
  const baseRowRule = flatRules.find((m) => m[1].trim() === targetSel && m[2].includes('padding-block:4px!important'));
  assert.ok(baseRowRule, `flattened CSS must contain base sidebar row rule for ${targetSel}`);
  const decls = baseRowRule[2];
  assert.ok(
    decls.includes('padding-left:30px!important'),
    `base sidebar row rule must enforce padding-left:30px!important to align px-2 pinned rows with pl-[30px] normal rows: ${decls}`
  );
  assert.equal(
    /(?:^|;)padding(?:-right|-inline)?\s*:/.test(decls),
    false,
    `base sidebar row rule must not use padding/padding-right/padding-inline shorthand that could clobber host pr-2 or trigger CSSOM bugs: ${decls}`
  );

  // Compact sidebar mode must keep inheriting padding-left:30px without resetting horizontal padding
  const compactSel = 'html[data-ag-cs-style][data-ag-cs-sidebar="on"][data-ag-cs-sidebar-compact="on"] [data-testid="conversation-row-sidebar"]';
  const compactRowRule = flatRules.find((m) => m[1].trim() === compactSel);
  assert.ok(compactRowRule, `flattened CSS must retain compact sidebar row rule for ${compactSel}`);
  assert.equal(
    /padding-left\s*:/.test(compactRowRule[2]),
    false,
    `compact sidebar row rule must inherit padding-left:30px!important without overriding it: ${compactRowRule[2]}`
  );

  // Top sidebar nav buttons and project headers must NEVER receive padding-left:30px!important
  const pl30Rules = flatRules.filter((m) => m[2].includes('padding-left:30px!important'));
  assert.equal(pl30Rules.length, 1, `expected exactly 1 padding-left:30px!important rule, got ${pl30Rules.length}`);
  assert.equal(pl30Rules[0][1].trim(), targetSel);
  for (const excluded of ['new-conversation-button', 'automations-button', 'project-header']) {
    assert.equal(
      pl30Rules[0][1].includes(excluded),
      false,
      `padding-left:30px!important must never target ${excluded}`
    );
  }
});

test('Wave P3-B: overview-panel frosted-glass GPU layer decoupling & Top expensive selector pruning (0 :has, 0 steps, 100% ASCII)', () => {
  // 1) 100% ASCII, 0 :has(, 0 steps(
  assert.equal(/[^\x00-\x7f]/.test(styleCss), false, 'style.css must remain 100% ASCII');
  assert.equal(styleCss.includes(':has('), false, 'style.css must contain 0 :has(');
  assert.equal(styleCss.includes('steps('), false, 'style.css must contain 0 steps(');
  assert.equal(flatStyleCss.includes('steps('), false, 'flattened style.css must contain 0 steps(');

  // 2) overview-panel shell decouples backdrop-filter onto static ::before compositor layer while preserving blur(16px) saturate(140%) & ag-ov-br
  const ovShellLine = styleCss.split('\n').find((l) => l.includes('& [data-ag-cs-overview-shell="1"]{')) || '';
  assert.ok(ovShellLine.includes('isolation:isolate;contain:layout style;'), 'overview-shell must isolate stacking context and layout/style containment');
  assert.equal(ovShellLine.includes('position:relative'), false, 'overview-shell must never force position:relative (keeps host fixed positioning)');

  const ovDecoupleLine = styleCss
    .split('\n')
    .find((l) => l.includes(':is([data-ag-cs-overview-shell="1"],.animate-overview-panel){background:0 0!important;backdrop-filter:none!important;')) || '';
  assert.ok(ovDecoupleLine, 'style.css must strip backdrop-filter from overview shell container itself');
  assert.ok(
    ovDecoupleLine.includes('backdrop-filter:none!important;isolation:isolate;'),
    'overview shell and .animate-overview-panel must set isolation:isolate so ::before z-index:-1 cannot bleed into parent stacking context'
  );
  assert.ok(
    ovDecoupleLine.includes('&::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;contain:layout style paint;transform:translateZ(0);') &&
      ovDecoupleLine.includes('backdrop-filter:blur(16px) saturate(140%)!important'),
    'overview shell must host static blur(16px) saturate(140%) on isolated GPU ::before layer'
  );

  // Prism mirror ::before must exclude overview shell so it never collides with the decoupled frosted-glass ::before layer
  const mirrorLine =
    styleCss.split('\n').find((l) => l.includes('[data-ag-cs-prism-mirror="1"]:not([data-ag-cs-prism-cv="1"],')) || '';
  assert.ok(
    mirrorLine.includes(
      '[data-ag-cs-prism-mirror="1"]:not([data-ag-cs-prism-cv="1"],.agy-overlay,[data-testid="permissions-menu"],[data-ag-cs-overview-shell="1"],.animate-overview-panel)::before'
    ),
    'prism mirror ::before fallback must exclude overview-shell and .animate-overview-panel'
  );

  // Light theme & running overview shell must route background-color / background-image onto ::before
  const ovLightLine = styleCss
    .split('\n')
    .find((l) => l.includes(':is([data-ag-cs-overview-shell="1"],.animate-overview-panel){background:0 0!important;&::before{background-color:var(--ag-cs-menu-bg-l')) || '';
  assert.ok(ovLightLine, 'light theme must route overview shell background onto decoupled ::before layer');
  assert.ok(
    styleCss.includes('& [data-ag-cs-overview-shell="1"][data-ag-overview-running="1"]::before,'),
    'light running overview shell glow must paint onto decoupled ::before layer'
  );

  // Performance / motion="off" blur degradation must cover decoupled ::before layers
  const perfDegradeLine = styleCss.split('\n').find((l) => l.includes(':is([data-ag-cs-perf-mode="performance"],[data-ag-cs-motion="off"])')) || '';
  assert.ok(
    perfDegradeLine.includes(':is([data-ag-cs-overview-shell="1"],.animate-overview-panel)::before{backdrop-filter:none!important}'),
    'performance/motion="off" blur suppression must also target decoupled overview ::before layers'
  );

  // Inner overview panel & running rows isolate layout/style containment and GPU-promote pulse/spinner indicators
  const ovPanelLine = styleCss.split('\n').find((l) => l.includes('& [data-testid="overview-panel"]{')) || '';
  const ovRowLine = styleCss.split('\n').find((l) => l.includes('& :is([data-testid^="overview-panel-row-"],[data-testid="subagent-node"],[data-testid="artifact-row"]){')) || '';
  const ovRunLine = styleCss.split('\n').find((l) => l.includes('& :is([data-testid="subagent-node"],[data-testid="running-row"],[data-testid="background-task-row"])[data-ag-sub-running="1"]{')) || '';
  assert.ok(ovPanelLine.includes('contain:layout style;'), 'overview-panel must set contain:layout style');
  assert.ok(ovPanelLine.includes('.divide-y>div:not([hidden])~div:not([hidden])'), 'overview-panel divider must avoid universal rightmost :not([hidden])');
  assert.ok(ovRowLine.includes('contain:layout style;'), 'overview rows must set contain:layout style');
  assert.ok(ovRunLine.includes('contain:layout style;') && ovRunLine.includes('contain:paint;transform:translateZ(0);'), 'running rows must isolate layout/style and GPU-promote pulse bar');

  // 3) Top expensive rules pruned cleanly without regressing exemptions
  const homeChildLine = styleCss.split('\n').find((l) => l.includes('.agy-home>div:not(.ag-cs-ripple-host)')) || '';
  assert.ok(homeChildLine, 'L200 must narrow .agy-home>* to .agy-home>div:not(...)');
  const toolGroupLine = styleCss.split('\n').find((l) => l.includes('[data-testid="tool-group-collapsible"],[data-testid="worked-for-collapsible"])+div{')) || '';
  assert.ok(toolGroupLine.includes('&>:is(span,div){font-size:12.5px!important;line-height:18px!important}'), 'L253 must narrow descendant :is(span,div) to direct child &>:is(span,div)');
  assert.equal(styleCss.includes(':not([class*="ag-cs-"])'), false, 'L765 must replace expensive [class*="ag-cs-"] substring scan with zero-universal :not(:where(#ag-cs-settings-sec :is(input,select,textarea)))');
  assert.ok(styleCss.includes(':not(:where(#ag-cs-settings-sec :is(input,select,textarea)))'), 'L765 must exempt settings section via zero-specificity :where(#ag-cs-settings-sec :is(input,select,textarea)) without universal *');
});

test('PR #150: classic obsidian home restores obsidian background and hides host wallpaper without :has() or universal rules', () => {
  assert.equal(styleCss.includes(':has('), false, 'style.css must contain 0 :has(');
  assert.equal(/&/.test(flatStyleCss), false, 'flattened style.css must expand all nested & cleanly');

  const prefix = 'html[data-ag-cs-style][data-ag-cs-palette=obsidian][data-ag-cs-home=classic]:not([data-ag-prism-wallpaper=on])';
  const bgSel = `${prefix}>body:not([data-has-browser-hole=true]):not([data-has-drawer-browser-hole=true]) .agy-home:not([data-has-browser-hole=true])`;
  const wpSel = `${prefix} .agy-home>img[data-testid=plugin-theme-home-wallpaper]`;
  const wpSel242 = `${prefix} .agy-home>[data-plugin-theme-wallpaper=home]`;

  const flatRules = [...flatStyleCss.matchAll(/([^{}]+)\{([^{}]+)\}/g)];
  const bgRule = flatRules.find((m) => m[1].trim() === bgSel);
  const wpRule = flatRules.find((m) => m[1].trim().split(',').map((s) => s.trim()).includes(wpSel));
  const wpRule242 = flatRules.find((m) => m[1].trim().split(',').map((s) => s.trim()).includes(wpSel242));

  assert.ok(bgRule, `flattened CSS must contain obsidian classic home background restore rule: ${bgSel}`);
  assert.ok(bgRule[2].includes('background-color:var(--_cv)!important'), `expected background-color:var(--_cv)!important, got ${bgRule[2]}`);
  assert.ok(wpRule, `flattened CSS must contain host home wallpaper hide rule: ${wpSel}`);
  assert.ok(wpRule[2].includes('display:none!important'), `expected display:none!important, got ${wpRule[2]}`);
  assert.ok(wpRule242, `flattened CSS must contain v2.42.0 host home wallpaper wrapper hide rule: ${wpSel242}`);
  assert.ok(wpRule242[2].includes('display:none!important'), `expected display:none!important, got ${wpRule242[2]}`);
  assert.equal(bgSel.includes('*') || wpSel.includes('*'), false, 'PR #150 rules must never introduce universal * selectors');
});

test('Sidebar status-loading-spinner rotation regression: explicit 0% rotate(0deg) keyframe and no conflicting translateZ(0)', () => {
  const rawKf = extractKeyframesBody(styleCss, 'ag-cs-orbit-spin');
  const flatKf = extractKeyframesBody(flatStyleCss, 'ag-cs-orbit-spin');
  assert.ok(rawKf, 'style.css must define @keyframes ag-cs-orbit-spin');
  assert.ok(flatKf, 'flattened style.css must preserve @keyframes ag-cs-orbit-spin');
  assert.ok(
    /(?:0%|from)\s*\{\s*transform\s*:\s*rotate\(0(?:deg)?\)\s*;?\s*\}/.test(rawKf) &&
      /(?:100%|to)\s*\{\s*transform\s*:\s*rotate\(360deg\)\s*;?\s*\}/.test(rawKf),
    `ag-cs-orbit-spin must explicitly interpolate rotate(0deg) -> rotate(360deg) to prevent 0deg==360deg matrix deadlock: ${rawKf}`
  );
  assert.ok(
    /(?:0%|from)\{transform:rotate\(0(?:deg)?\)\}/.test(flatKf) && /(?:100%|to)\{transform:rotate\(360deg\)\}/.test(flatKf),
    `flattened ag-cs-orbit-spin must keep explicit 0% -> to rotation frames: ${flatKf}`
  );

  const flatRules = [...flatStyleCss.matchAll(/([^{}]+)\{([^{}]+)\}/g)];
  const beforeRule = flatRules.find(
    (m) => m[1].trim() === 'html[data-ag-cs-style] [data-testid="status-loading-spinner"]::before'
  );
  const dotRule = flatRules.find(
    (m) => m[1].trim() === 'html[data-ag-cs-style] [data-testid="status-loading-spinner"] [data-agent-state-dot]:first-child'
  );
  assert.ok(beforeRule, 'flattened CSS must define status-loading-spinner::before rule');
  assert.ok(dotRule, 'flattened CSS must define status-loading-spinner [data-agent-state-dot]:first-child rule');

  assert.equal(
    /transform\s*:\s*translateZ\(0\)/i.test(beforeRule[2]),
    false,
    `status-loading-spinner::before must not declare conflicting transform:translateZ(0): ${beforeRule[2]}`
  );
  assert.equal(
    /transform\s*:\s*translateZ\(0\)/i.test(dotRule[2]),
    false,
    `status-loading-spinner dot must not declare conflicting transform:translateZ(0): ${dotRule[2]}`
  );
  assert.ok(
    beforeRule[2].includes('animation:ag-cs-orbit-spin 2.4s linear infinite'),
    `status-loading-spinner::before must keep smooth linear infinite spin animation: ${beforeRule[2]}`
  );
  assert.ok(
    dotRule[2].includes('animation:ag-st-p 2.2s ease-in-out infinite!important'),
    `status-loading-spinner dot must keep smooth ease-in-out pulse animation: ${dotRule[2]}`
  );
});

test('PR #183 lite: sidebar background running rows drop row wash & left bar while selected running rows keep dark/light highlight and spinner stays alive', () => {
  assert.equal(styleCss.includes(':has('), false, 'style.css must contain 0 :has()');
  assert.equal(styleCss.includes('ag-cs-row-breathe'), false, 'style.css must not introduce ag-cs-row-breathe keyframe');
  for (const [, body] of styleCss.matchAll(/@keyframes\s+[\w-]+\s*\{([^}]*(?:\{[^}]*\}[^}]*)*)\}/g)) {
    assert.equal(/box-shadow\s*:/.test(body), false, `no @keyframes may animate non-composited box-shadow: ${body}`);
  }

  // Keep #101 ignore-rm guard & default-mode live win-blur behavior intact (decoupled onto data-ag-cs-blur-p="1")
  assert.ok(styleCss.includes(':root:not([data-ag-cs-ignore-rm="1"])'), 'reduced-motion rule must preserve #101 :root:not([data-ag-cs-ignore-rm="1"]) guard');
  assert.ok(
    styleCss.includes('html[data-ag-cs-style][data-ag-cs-blur-p="1"]{'),
    'win-blur pause must bind strictly to decoupled data-ag-cs-blur-p="1" (only set in performance/eco) so default mode keeps running indicators alive with 0 Blink recalc'
  );

  const flatRules = [...flatStyleCss.matchAll(/([^{}]+)\{([^{}]+)\}/g)];
  const splitTopSels = (s) => {
    const out = [];
    let p = 0;
    let b = 0;
    let st = 0;
    for (let i = 0; i < s.length; i += 1) {
      const ch = s[i];
      if (ch === '(') p += 1;
      else if (ch === ')') p = Math.max(0, p - 1);
      else if (ch === '[') b += 1;
      else if (ch === ']') b = Math.max(0, b - 1);
      else if (ch === ',' && p === 0 && b === 0) {
        out.push(s.slice(st, i).trim());
        st = i + 1;
      }
    }
    out.push(s.slice(st).trim());
    return out.filter(Boolean);
  };
  const isSidebarRowSel = (sel) => sel.includes('conversation-row-sidebar') || sel.includes('agy-sidebar-row');
  const isRunningRule = (rule) =>
    splitTopSels(rule[1]).some((sel) => isSidebarRowSel(sel) && sel.includes('[data-ag-cs-row-running="1"]'));

  // 1) Unselected background running rows must NOT receive background-image wash or left ::before/::after/border-left bar
  const unselectedRunningRules = flatRules.filter(
    (rule) =>
      isRunningRule(rule) &&
      splitTopSels(rule[1]).some((sel) => isSidebarRowSel(sel) && sel.includes('[data-ag-cs-row-running="1"]') && !sel.includes('[data-selected="true"]'))
  );
  assert.ok(unselectedRunningRules.length > 0, 'flattened CSS must retain foreground running row text clarity rules');
  for (const [fullRule, sel, body] of unselectedRunningRules) {
    // Exclude motion/reduced-motion animation:none rules; inspect visual paint rules only
    if (/animation\s*:\s*none|animation-play-state\s*:\s*paused/.test(body)) continue;
    assert.equal(
      /background-image\s*:|border-left\s*:/.test(body),
      false,
      `unselected background running row rule must not apply gradient wash or border-left (${sel}): ${fullRule}`
    );
    assert.equal(
      splitTopSels(sel).some((p) => isSidebarRowSel(p) && p.includes('[data-ag-cs-row-running="1"]') && !p.includes('[data-selected="true"]') && /::(?:before|after)/.test(p)),
      false,
      `unselected background running row must not get ::before/::after bar (${sel}): ${fullRule}`
    );
  }

  // 2) Selected running rows preserve dark & light gradient wash, highlight border, and left --_rb bar
  const darkSelectedRun = flatRules.find(
    ([, sel, body]) =>
      sel.trim() === 'html[data-ag-cs-style][data-ag-cs-sidebar="on"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-ag-cs-row-running="1"][data-selected="true"]' &&
      body.includes('var(--ag-cs-run-wash)')
  );
  assert.ok(darkSelectedRun, 'dark/base selected running row must retain radial-gradient + var(--ag-cs-run-wash) and highlight box-shadow');
  assert.ok(darkSelectedRun[2].includes('radial-gradient(58% 130% at 0% 50%') && darkSelectedRun[2].includes('box-shadow:inset 0 1px 0 rgba(255,255,255,.18)'), darkSelectedRun[0]);

  const darkSelectedRunBar = flatRules.find(
    ([, sel]) =>
      sel.trim() === 'html[data-ag-cs-style][data-ag-cs-sidebar="on"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-ag-cs-row-running="1"][data-selected="true"]::before'
  );
  assert.ok(darkSelectedRunBar, 'selected running row must retain left ::before rainbow bar');
  assert.ok(darkSelectedRunBar[2].includes('background:var(--_rb)'), darkSelectedRunBar[0]);

  const lightSelectedRun = flatRules.find(
    ([, sel, body]) =>
      sel.trim() === 'html[data-ag-cs-style][data-ag-cs-theme="light"] :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"][data-ag-cs-row-running="1"]' &&
      body.includes('var(--ag-cs-run-wash)')
  );
  assert.ok(lightSelectedRun, 'light selected running row must retain radial-gradient + var(--ag-cs-run-wash) and highlight box-shadow');
  assert.ok(lightSelectedRun[2].includes('radial-gradient(54% 130% at 0% 50%') && lightSelectedRun[2].includes('box-shadow:inset 0 1px 0 #FFF'), lightSelectedRun[0]);

  // 3) Spinner animations remain intact for background & selected running rows
  const spinnerBefore = flatRules.find(([, sel]) => sel.trim() === 'html[data-ag-cs-style] [data-testid="status-loading-spinner"]::before');
  assert.ok(spinnerBefore && spinnerBefore[2].includes('animation:ag-cs-orbit-spin 2.4s linear infinite'), 'status-loading-spinner::before must keep active spin animation');
});

test('MRI Top 3 & PR #193 CSS decoupling: 0 universal * selectors in style.css & inline-diff, 0 data-ag-cs-win-blur/resizing root selectors, leaf data-ag-cs-rz contract', () => {
  const inlineDiffMod = require(path.join(ROOT, 'vendor', 'inline-diff', 'inline-diff-client.js'));

  // 1) Strictly 0 universal * selectors across flattened style.css rules (excluding [attr*=] substrings)
  const flatRules = [...flatStyleCss.matchAll(/([^{}]+)\{([^{}]+)\}/g)];
  const uniRules = [];
  for (const [, sel] of flatRules) {
    const cleaned = sel.replace(/\[[^\]]*\*[^\]]*\]/g, '');
    if (cleaned.includes('*')) uniRules.push(sel.trim());
  }
  assert.deepEqual(uniRules, [], `flattened style.css must contain strictly 0 universal * selectors, found: ${uniRules.join(' | ')}`);

  // .no-transitions session-switch freeze preserves explicit tag list without *
  assert.ok(
    styleCss.includes('html[data-ag-cs-style]:not(#_) :is(.no-transitions,.no-transitions :is(div,span,p,a,button,svg,path,circle,section,article,aside,header,footer,main,nav,ul,ol,li,pre,code,input,textarea,select,label,img,canvas,table,tr,td,th,kbd)){transition:none!important;animation:none!important}'),
    'style.css .no-transitions freeze must enumerate explicit tags with 0 universal *'
  );

  // 2) PR #193 CSS decoupling contracts in style.css
  assert.equal(styleCss.includes('data-ag-cs-win-blur'), false, 'style.css must contain 0 data-ag-cs-win-blur selectors');
  assert.equal(styleCss.includes('data-ag-cs-resizing'), false, 'style.css must contain 0 data-ag-cs-resizing selectors');
  assert.ok(
    flatStyleCss.includes('html[data-ag-cs-style][data-ag-cs-blur-p="1"] [data-testid="status-loading-spinner"]::before'),
    'flattened style.css must pause performance-mode animations via decoupled data-ag-cs-blur-p="1"'
  );
  assert.ok(
    flatStyleCss.includes('html[data-ag-cs-style] [data-ag-cs-rz="1"]{transition:none!important}'),
    'flattened style.css must freeze resize transitions via direct leaf [data-ag-cs-rz="1"] selector'
  );

  // 3) inline-diff CSS hygiene: 0 :has(, 0 universal *, 0 non-ASCII, 0 data-ag-cs-win-blur
  assert.equal(inlineDiffMod.INLINE_DIFF_CSS.includes(':has('), false, 'INLINE_DIFF_CSS must have 0 :has(');
  assert.equal(/[^\x00-\x7f]/.test(inlineDiffMod.INLINE_DIFF_CSS), false, 'INLINE_DIFF_CSS must be 100% ASCII');
  assert.equal(inlineDiffMod.INLINE_DIFF_CSS.includes('data-ag-cs-win-blur'), false, 'INLINE_DIFF_CSS must use decoupled data-ag-cs-blur-p="1"');
  assert.equal(
    inlineDiffMod.INLINE_DIFF_CSS.replace(/\[[^\]]*\*[^\]]*\]/g, '').includes('*'),
    false,
    'INLINE_DIFF_CSS must contain 0 universal * selectors'
  );
});

test('sidebar overflow [data-ag-sb-more-item="1"] and nested .pl-5 project rows avoid double left-padding', () => {
  const moreItemMatch = flatStyleCss.match(/html\[data-ag-cs-style\] \[data-ag-sb-more-item="1"\]\{([^}]+)\}/);
  assert.ok(moreItemMatch, 'flattened style.css must contain [data-ag-sb-more-item="1"] rule');
  assert.equal(
    /padding-left\s*:/.test(moreItemMatch[1]),
    false,
    'expanded [data-ag-sb-more-item="1"] must not force padding-left on wrapper divs (buttons already carry host px-2.5)'
  );
  // Keep compact rail zero-padding rules intact for both collapsed buttons and overflow items
  assert.ok(
    flatStyleCss.includes('[data-testid="sidebar-navigation-items"] :is(button,a,.ag-cs-sb-more-btn)'),
    'flattened style.css must preserve compact sidebar-navigation-items button sizing rule'
  );
  assert.ok(
    flatStyleCss.includes('[data-ag-sb-more-item="1"]{margin-left:0!important;padding-left:0!important}'),
    'flattened style.css must preserve compact [data-ag-sb-more-item="1"] zero-padding reset'
  );

  // Deduct the host's 20px .pl-5 outer indent on nested project rows so text aligns at 38px
  const nestedProjectRule = '& .pl-5 [data-testid="conversation-row-sidebar"]{padding-left:10px!important}';
  assert.ok(
    styleCss.includes(nestedProjectRule),
    'style.css must set padding-left:10px!important on nested .pl-5 project conversation rows'
  );
  assert.ok(
    flatStyleCss.includes('html[data-ag-cs-style][data-ag-cs-sidebar="on"] .pl-5 [data-testid="conversation-row-sidebar"]{padding-left:10px!important}'),
    'flattened style.css must preserve the nested .pl-5 project conversation row padding-left rule'
  );
});

test('forked conversation scroll stage uses flex-column so .agy-scroll-bottom stays above composer without overflowing', () => {
  const stageLine = styleCss.split('\n').find((l) => l.includes('[data-testid="conversation-view"]{')) || '';
  assert.ok(
    stageLine.includes('&>div.self-stretch.min-h-0{display:flex!important;flex-flow:column!important}'),
    'style.css must lay out the conversation scroll stage as a vertical flex column so flex-1 autoscroll overlay host fills remaining height below forked banner'
  );
  assert.equal(stageLine.includes(':has('), false, 'must use 0 :has()');
  assert.ok(
    flatStyleCss.includes('html[data-ag-cs-style] [data-testid="conversation-view"]>div.self-stretch.min-h-0{display:flex!important;flex-flow:column!important}'),
    'flattened style.css must contain the flex-column scroll stage rule'
  );
});

test('Issue #373: conversation-view top 22px fade mask hides under palette="host" or data-astra-engine="on" with palette="host" and 0 :has()', () => {
  const maskHideLine = styleCss.split('\n').find((l) => l.includes('[data-astra-engine="on"]')) || '';
  assert.ok(
    maskHideLine.includes('&:is([data-ag-cs-palette="host"],[data-astra-engine="on"][data-ag-cs-palette="host"]) [data-testid="conversation-view"]::before{content:none!important;display:none!important}'),
    'style.css must hide the 22px conversation-view::before gradient mask under palette="host" or data-astra-engine="on"[data-ag-cs-palette="host"]'
  );
  assert.equal(maskHideLine.includes(':has('), false, 'must use 0 :has()');
  assert.ok(
    flatStyleCss.includes('html[data-ag-cs-style]:is([data-ag-cs-palette="host"],[data-astra-engine="on"][data-ag-cs-palette="host"]) [data-testid="conversation-view"]::before{content:none!important;display:none!important}'),
    'flattened style.css must contain the top-mask hide rule for host palette and gated Ad Astra engine'
  );
});
