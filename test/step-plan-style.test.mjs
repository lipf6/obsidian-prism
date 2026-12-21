import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cdp = require('../cdp.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('step-plan checklist card and home-panel align with Obsidian Prism floating overview-shell optics across light and dark themes', () => {
  const rawBuf = fs.readFileSync(path.join(ROOT, 'style.css'));
  assert.equal(rawBuf[0] === 0xef && rawBuf[1] === 0xbb && rawBuf[2] === 0xbf, false, 'style.css must have 0 UTF-8 BOM');
  const css = rawBuf.toString('utf8');
  assert.equal(css.includes('\r'), false, 'style.css must have 0 CRLF');

  const lightBlockIdx = css.indexOf('html[data-ag-cs-style][data-ag-cs-theme="light"]');
  assert.ok(lightBlockIdx > 0, 'style.css must contain light-theme override block');

  const baseSection = css.slice(0, lightBlockIdx);
  const lightSection = css.slice(lightBlockIdx);

  const spLine = css.split('\n').find((l) => l.includes('[data-testid="step-plan-item"]{')) || '';
  assert.ok(spLine.length > 0, 'must style step-plan-item');

  // PR #43 + v1.0.8 layered monochrome mirror optics & 5-state obsidian star-core icons on step-plan
  assert.ok(spLine.includes('& [data-testid="step-plan"]{'), 'must style step-plan card');
  assert.match(spLine, /border-radius:13px\s*!important;/, 'step-plan must match overview-shell 13px radius');
  assert.ok(spLine.includes('var(--ag-cs-menu-bg,var(--ag-cs-panel-bg,rgba(14,16,22,.94)))'), 'step-plan must share overview-shell dark obsidian surface');
  assert.match(spLine, /radial-gradient\(108% 52px at 50% 0%?,rgba\(168,200,255,\.048\)(?: 0%)?,transparent 74%\),var\(--ag-cs-menu-sheen\)/, 'step-plan must layer restrained cool-silver top diffusion over sheen');
  assert.ok(spLine.includes('var(--ag-cs-menu-bd)'), 'step-plan must share overview-shell 1px stepped border');
  assert.ok(spLine.includes('inset 0 1px 0 rgba(235,243,255,.14)'), 'step-plan must render crisp icy-silver top specular edge');
  assert.ok(spLine.includes('&[data-ag-sp-running="1"]{') && spLine.includes('rgba(56,176,255,.15)'), 'running step-plan must render nebula cyan-violet top ambient glow');
  assert.ok(spLine.includes('& [data-testid="step-plan-chip"]{'), 'must style step-plan-chip');
  assert.ok(spLine.includes('&[data-status="in_progress"]{--_sc:var(--warning);') && spLine.includes('&>svg{'), 'must differentiate paused in_progress svg with static amber obsidian core');
  assert.ok(spLine.includes('&[data-status="done"]{--_sc:var(--success);') && !spLine.includes('drop-shadow(') && spLine.includes('border:solid color-mix('), 'done state must render obsidian star-core emerald ring + zero-filter checkmark highlight');
  assert.ok(spLine.includes('&[data-status="pending"]{') && spLine.includes('width:3.5px;height:3.5px;'), 'pending state must render obsidian well + centered 3.5px dormant star dot');
  assert.ok(spLine.includes('&[data-status="failed"]{--_sc:var(--error);'), 'failed state must render obsidian core + crimson ring + cross');
  assert.ok(spLine.includes('&[data-status="skipped"]{') && spLine.includes('width:6px;height:1.5px;'), 'skipped state must render dashed ring + centered 6x1.5px dash');
  assert.match(spLine, /translate:-50% -50%;?/, 'pseudo-element centering must use individual translate before individual rotate');
  assert.equal(spLine.includes('transform:translate('), false, 'pseudo-element centering must avoid shorthand transform:translate(');
  assert.equal(spLine.includes('opacity:'), false, 'step-plan-item text must not stack low opacity over --muted-foreground');

  // Overview-shell & step-plan 4s GPU opacity breathing ambient + strict pause guards
  assert.ok(baseSection.includes('@keyframes ag-ov-br{'), 'must define GPU-only opacity breathing keyframe for running ambient');
  assert.match(baseSection, /animation:ag-ov-br 4s (?:steps\(24\)|ease-in-out) infinite;?/, 'running overview-shell & step-plan ::after must breathe over 4s');
  assert.ok(baseSection.includes('[data-ag-overview-running="1"]::after,& [data-ag-sp-running="1"]::after,') && baseSection.includes('animation-play-state:paused !important;'), 'win-blur/pp-open must pause running ambient breathing');
  assert.match(baseSection, /html\[data-ag-cs-style\]:not\(#_\) :is\(\.no-transitions,\.no-transitions :is\([a-z0-9,]+\)\)\{transition:none\s*!important;animation:none\s*!important;?\}/, 'must preserve v2.35.1 .no-transitions session-switch freeze with zero universal *');
  assert.match(baseSection, /& \[data-lexical-editor="true"\]\{min-height:40px\s*!important;font-size:14px\s*!important;line-height:22px\s*!important;transition:none\s*!important;?\}/, 'must disable lexical editor 100ms collapse transition');
  assert.ok(baseSection.includes(':not([data-testid*="home-wallpaper"]):not([data-plugin-theme-wallpaper]):not(.home-wallpaper):not(.plugin-theme-home-wallpaper)'), 'must yield to v2.35.1+ / v2.42.0 native home-wallpaper layers with 0 [class*=]');

  // State transition keyframe, reduced-motion (--_sa:none), and Windows High Contrast fallback
  const kfLine = css.split('\n').find((l) => l.includes('@keyframes ag-sp-in{')) || '';
  assert.ok(kfLine.length > 0, 'must define restrained ag-sp-in transition keyframe');
  assert.equal(kfLine.includes('scale(1.08)'), false, 'step-plan transition must avoid bounce overshoot');
  assert.match(baseSection, /@media \(forced-colors:active\)\{\[data-testid="step-plan-item"\]>:first-child\{&>svg\{display:block\s*!important;/, 'forced-colors must restore native SVG icons');
  assert.ok(baseSection.includes('--ag-spring-sidebar:linear;--_sa:none;'), 'motion="off" must disable step-plan state animations via --_sa:none');
  assert.match(
    baseSection,
    /@media \(prefers-reduced-motion:reduce\)\{:root:not\(\[data-ag-cs-ignore-rm="1"\]\)\{&\[data-ag-cs-style\]\{--_sa:none;?\}/,
    'prefers-reduced-motion must disable step-plan state animations via --_sa:none unless data-ag-cs-ignore-rm="1" is explicitly enabled'
  );
  assert.ok(baseSection.includes('--ag-cs-run-core:#FFFFFF;--_si:#000;'), 'light theme must flip inner glyph tint polarity via --_si:#000');

  // Home panel upgraded to floating overview-shell material while preserving backdrop-filter:none & zero blur(
  const homePanelLine = css.split('\n').find((l) => l.startsWith('.ag-cs-home-panel{')) || '';
  assert.ok(homePanelLine.includes('border-radius:13px;'), '.ag-cs-home-panel must share overview-shell 13px radius');
  assert.ok(homePanelLine.includes('var(--ag-cs-menu-bg,'), '.ag-cs-home-panel must share overview-shell obsidian surface');
  assert.ok(homePanelLine.includes('var(--ag-cs-menu-sheen)'), '.ag-cs-home-panel must share overview-shell top-light sheen');
  assert.ok(homePanelLine.includes('backdrop-filter:none') && !homePanelLine.includes('blur('), '.ag-cs-home-panel must keep backdrop-filter:none with zero blur(');

  // Shared inset:0 prism-rim canvas positioning for overview-shell, step-plan, and home-panel
  assert.ok(baseSection.includes('[data-ag-cs-prism-mirror="1"]>.ag-cs-prism-rim-cv,& [data-testid="step-plan"]>.ag-cs-prism-rim-cv,& .ag-cs-home-panel>.ag-cs-prism-rim-cv{'), 'step-plan and home-panel must mount inset:0 prism-rim canvas');

  // Light theme crystal floating surface alignment
  assert.ok(lightSection.includes('& [data-testid="step-plan"]{background-color:var(--ag-cs-menu-bg-l,'), 'light theme must align step-plan with crystal overview-shell');
  assert.ok(lightSection.includes('& .ag-cs-home-panel{background-color:var(--ag-cs-menu-bg-l,'), 'light theme must align home-panel with crystal overview-shell');

  // CSS hygiene & brace balance & Channel 1 budget
  assert.equal(/:has\(/.test(css), false, 'style.css must have 0 :has() selectors');
  assert.equal(/[^\x00-\x7F]/.test(css), false, 'style.css must remain pure ASCII');
  let depth = 0;
  for (const ch of css) {
    if (ch === '{') depth++;
    else if (ch === '}') depth--;
    assert.ok(depth >= 0, 'style.css must never close unopened brace');
  }
  assert.equal(depth, 0, 'style.css braces must be balanced');

  const minified = cdp.minifyCss(css);
  assert.ok(minified.includes('[data-testid="step-plan"]'), 'minified CSS must retain step-plan rules');
  assert.ok(minified.includes('[data-testid="step-plan-item"]'), 'minified CSS must retain step-plan-item rules');
  for (const lang of ['auto', 'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de']) {
    const ch1Bytes = Buffer.byteLength(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: lang }, { bundleCachePath: '' }), 'utf8');
    assert.ok(ch1Bytes < 549500, `Channel 1 (${lang}) bundle (${ch1Bytes} B) must stay < 549,500 B`);
  }
});

test('prism-rim-canvas caps step-plan rims to newest 2 visible expanded cards, mounts/recycles home-panel rim, and honors pp-open & motion=off 0fps sleep', () => {
  const rimSrc = fs.readFileSync(path.join(ROOT, 'prism-rim-canvas.js'), 'utf8');
  let now = 1000;
  let rafSeq = 1;
  const rafs = new Map();
  let ioCb = null;
  const ioObserved = new Set();

  const makeEl = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const kids = [];
    const el = {
      tagName: tag.toUpperCase(),
      className: opts.className || '',
      isConnected: true,
      hidden: false,
      parentElement: null,
      style: {
        display: '',
        visibility: '',
        setProperty() {},
        removeProperty() {},
      },
      _rect: opts.rect || { left: 100, top: 100, right: 500, bottom: 260, width: 400, height: 160 },
      get children() { return kids; },
      get firstElementChild() { return kids[0] || null; },
      get nextElementSibling() {
        const p = this.parentElement;
        if (!p) return null;
        const idx = p.children.indexOf(this);
        return idx >= 0 ? p.children[idx + 1] || null : null;
      },
      classList: { contains: (c) => el.className.split(/\s+/).includes(c) },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => attrs.set(k, String(v)),
      hasAttribute: (k) => attrs.has(k),
      removeAttribute: (k) => attrs.delete(k),
      appendChild(c) { c.parentElement = el; c.isConnected = true; kids.push(c); return c; },
      remove() {
        this.isConnected = false;
        if (this.parentElement) {
          const i = this.parentElement.children.indexOf(this);
          if (i >= 0) this.parentElement.children.splice(i, 1);
          this.parentElement = null;
        }
      },
      querySelector: (s) => (s === '.ag-cs-prism-rim-cv' ? kids.find((k) => k.classList.contains('ag-cs-prism-rim-cv')) || null : null),
      getBoundingClientRect: () => el._rect,
    };
    if (tag === 'canvas') {
      el.width = 0;
      el.height = 0;
      el._strokeStops = [];
      el.getContext = (t) => (t === '2d' ? {
        globalAlpha: 1,
        lineWidth: 1,
        strokeStyle: null,
        fillStyle: null,
        save() {},
        restore() {},
        clip() {},
        fillRect() {},
        translate() {},
        clearRect() {},
        beginPath() {},
        roundRect() {},
        moveTo() {},
        lineTo() {},
        closePath() {},
        fill() {},
        stroke() { if (this.strokeStyle?._stops) el._strokeStops = this.strokeStyle._stops.slice(); },
        createRadialGradient: () => { const _stops = []; return { _stops, addColorStop(o, c) { _stops.push([o, c]); } }; },
        createLinearGradient: () => ({ addColorStop() {} }),
      } : null);
    }
    return el;
  };

  // 4 step-plan cards: sp0 (oldest, visible), sp1 (visible), sp2 (newest visible), sp3 (offscreen below viewport)
  const sp0 = makeEl('div', { attrs: { 'data-testid': 'step-plan' }, rect: { left: 80, top: 60, right: 480, bottom: 180, width: 400, height: 120 } });
  const sp1 = makeEl('div', { attrs: { 'data-testid': 'step-plan' }, rect: { left: 80, top: 220, right: 480, bottom: 340, width: 400, height: 120 } });
  const sp2 = makeEl('div', { attrs: { 'data-testid': 'step-plan' }, rect: { left: 80, top: 380, right: 480, bottom: 500, width: 400, height: 120 } });
  const sp3 = makeEl('div', { attrs: { 'data-testid': 'step-plan' }, rect: { left: 80, top: 1200, right: 480, bottom: 1320, width: 400, height: 120 } });
  const homePanel = makeEl('section', { className: 'ag-cs-home-panel', attrs: { 'data-ag-cs-prism-box': '1' }, rect: { left: 120, top: 120, right: 640, bottom: 440, width: 520, height: 320 } });
  const allPlans = [sp0, sp1, sp2, sp3];
  const allHosts = () => [...allPlans, homePanel].filter((e) => e.isConnected);

  const htmlAttrs = new Map([['data-ag-cs-motion', 'standard'], ['data-ag-cs-ambient', '1']]);
  const htmlEl = {
    getAttribute: (k) => (htmlAttrs.has(k) ? htmlAttrs.get(k) : null),
    setAttribute: (k, v) => htmlAttrs.set(k, String(v)),
    removeAttribute: (k) => htmlAttrs.delete(k),
    addEventListener() {},
    removeEventListener() {},
  };

  const fakeDoc = {
    hidden: false,
    documentElement: htmlEl,
    createElement: (t) => makeEl(t),
    getElementById: () => null,
    addEventListener() {},
    removeEventListener() {},
    querySelectorAll(sel) {
      if (sel.includes('[data-testid="step-plan"]')) return allPlans.filter((e) => e.isConnected);
      if (sel.includes('[data-ag-cs-prism-box="1"]')) return allHosts().filter((e) => e.getAttribute('data-ag-cs-prism-box') === '1');
      if (sel.includes('.ag-cs-prism-rim-cv')) return allHosts().map((h) => h.querySelector('.ag-cs-prism-rim-cv')).filter(Boolean);
      if (sel.includes('[data-ag-cs-prism-cv]')) return allHosts().filter((h) => h.hasAttribute('data-ag-cs-prism-cv'));
      return [];
    },
  };

  const flushRaf = (dt = 16) => {
    now += dt;
    const list = [...rafs.values()];
    rafs.clear();
    list.forEach((fn) => fn(now));
  };

  const sb = {
    document: fakeDoc,
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 1,
    performance: { now: () => now },
    requestAnimationFrame: (fn) => { const id = rafSeq++; rafs.set(id, fn); return id; },
    cancelAnimationFrame: (id) => rafs.delete(id),
    setTimeout: () => 0,
    clearTimeout() {},
    getComputedStyle: () => ({ borderTopLeftRadius: '13px' }),
    IntersectionObserver: class {
      constructor(cb) { ioCb = cb; }
      observe(el) { ioObserved.add(el); }
      unobserve(el) { ioObserved.delete(el); }
      disconnect() { ioObserved.clear(); }
    },
    addEventListener() {},
    removeEventListener() {},
    Set, WeakSet, Map, Array, Math, Number, String, Boolean,
  };
  sb.window = sb;
  sb.globalThis = sb;
  vm.runInNewContext(rimSrc, sb);

  const ctl = sb.__agPrismRimCanvas.createPrismRimCanvasController({
    isDestroyed: () => false,
    isDarkTheme: () => true,
    motionReduced: () => false,
    getMinFrameGapMs: () => 0,
    getAmbientIntensity: () => 1,
    getAccentTone: () => 'follow',
    canMountRealCanvas: () => true,
    setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
    runGuardedMut: (fn) => fn(),
  });

  // 1) Initial pointer move mounts ONLY newest 2 visible expanded step-plans (sp2, sp1) + homePanel with monochrome ice-silver mirror rim
  ctl.onPointerMove({ clientX: 200, clientY: 300 });
  flushRaf();
  assert.equal(sp2.getAttribute('data-ag-cs-prism-box'), '1');
  assert.equal(sp1.getAttribute('data-ag-cs-prism-box'), '1');
  assert.equal(sp2.getAttribute('data-ag-cs-prism-mirror'), '1', 'mounted step-plan must enable monochrome mirror rim');
  assert.equal(sp1.getAttribute('data-ag-cs-prism-mirror'), '1', 'mounted step-plan must enable monochrome mirror rim');
  assert.equal(homePanel.getAttribute('data-ag-cs-prism-mirror'), '1', 'home-panel must enable monochrome mirror rim');
  assert.equal(sp0.getAttribute('data-ag-cs-prism-box'), null, '3rd older step-plan must not mount rim canvas');
  assert.equal(sp0.getAttribute('data-ag-cs-prism-mirror'), null, 'unmounted step-plan must not carry prism-mirror');
  assert.equal(sp3.getAttribute('data-ag-cs-prism-box'), null, 'offscreen step-plan must not mount rim canvas');
  assert.ok(sp2.querySelector('.ag-cs-prism-rim-cv'));
  assert.ok(sp1.querySelector('.ag-cs-prism-rim-cv'));
  assert.equal(sp0.querySelector('.ag-cs-prism-rim-cv'), null);
  const homeCv1 = homePanel.querySelector('.ag-cs-prism-rim-cv');
  assert.ok(homeCv1 && homeCv1.width === 520 && homeCv1.height === 320, 'home-panel rim canvas must mount at exact inset:0 bounds');
  assert.ok(homeCv1._strokeStops.some(([, c]) => c === 'rgba(232,240,252,0.56)'), 'home-panel rim must stroke ice-silver monochrome mirror edge (no rainbow)');
  assert.ok(sp1.querySelector('.ag-cs-prism-rim-cv')._strokeStops.some(([, c]) => c === 'rgba(232,240,252,0.56)'), 'step-plan rim must stroke ice-silver monochrome mirror edge (no rainbow)');

  // 2) Scrolling sp2 out of viewport via IntersectionObserver immediately unmounts & reclaims 0x0 VRAM, promoting sp0
  const sp2Cv = sp2.querySelector('.ag-cs-prism-rim-cv');
  ioCb([
    { target: sp0, isIntersecting: true, boundingClientRect: sp0._rect },
    { target: sp1, isIntersecting: true, boundingClientRect: sp1._rect },
    { target: sp2, isIntersecting: false, boundingClientRect: { left: 80, top: -200, right: 480, bottom: -80, width: 400, height: 120 } },
    { target: sp3, isIntersecting: false, boundingClientRect: sp3._rect },
  ]);
  assert.equal(sp2.getAttribute('data-ag-cs-prism-box'), null, 'scrolled-out step-plan must lose prism-box immediately');
  assert.equal(sp2.getAttribute('data-ag-cs-prism-mirror'), null, 'scrolled-out step-plan must lose prism-mirror immediately');
  assert.equal(sp2.querySelector('.ag-cs-prism-rim-cv'), null, 'scrolled-out step-plan canvas must be removed immediately');
  assert.equal(sp2Cv.width, 0, 'scrolled-out step-plan canvas VRAM must shrink to 0x0');
  assert.equal(sp0.getAttribute('data-ag-cs-prism-box'), '1', 'visible expanded sp0 should be promoted into top-2 slot');
  assert.equal(sp0.getAttribute('data-ag-cs-prism-mirror'), '1', 'promoted sp0 must gain prism-mirror immediately');

  // 3) Collapsing sp1 immediately unmounts its rim canvas on markDirty()
  const sp1Cv = sp1.querySelector('.ag-cs-prism-rim-cv');
  sp1.setAttribute('aria-expanded', 'false');
  ctl.markDirty();
  assert.equal(sp1.getAttribute('data-ag-cs-prism-box'), null, 'collapsed step-plan must lose prism-box immediately');
  assert.equal(sp1.getAttribute('data-ag-cs-prism-mirror'), null, 'collapsed step-plan must lose prism-mirror immediately');
  assert.equal(sp1.querySelector('.ag-cs-prism-rim-cv'), null);
  assert.equal(sp1Cv.width, 0, 'collapsed step-plan canvas VRAM must shrink to 0x0');

  // 4) Periodic picker open (data-ag-pp-open="1") keeps prism/mirror rims responsive while win-blur/hidden still sleeps & reclaims
  ctl.onPointerMove({ clientX: 210, clientY: 140 });
  flushRaf();
  assert.ok(homePanel.querySelector('.ag-cs-prism-rim-cv').width > 0);
  htmlEl.setAttribute('data-ag-pp-open', '1');
  ctl.pauseForOverlay();
  assert.ok(homePanel.querySelector('.ag-cs-prism-rim-cv').width > 0, 'pp-open must keep prism/mirror rim canvases active');
  ctl.onPointerMove({ clientX: 220, clientY: 160 });
  assert.ok(rafs.size > 0, 'pp-open must stay responsive on pointermove');
  flushRaf();
  assert.ok(homePanel.querySelector('.ag-cs-prism-rim-cv').width > 0);
  // Real window blur / document hidden still pauses 0fps & reclaims VRAM
  htmlEl.setAttribute('data-ag-cs-win-blur', '1');
  ctl.pauseForOverlay();
  ctl.onPointerMove({ clientX: 225, clientY: 165 });
  assert.equal(rafs.size, 0, 'win-blur must stay 0fps on pointermove');
  fakeDoc.hidden = true;
  ctl.pauseForOverlay();
  assert.equal(homePanel.querySelector('.ag-cs-prism-rim-cv').width, 0, 'hidden document must reclaim rim canvas to 0x0');
  fakeDoc.hidden = false;
  htmlEl.removeAttribute('data-ag-cs-win-blur');
  htmlEl.removeAttribute('data-ag-pp-open');

  // 5) Home panel innerHTML reset (tab switch) self-heals rim canvas on next move, and detaching home-panel reclaims immediately
  homePanel.querySelector('.ag-cs-prism-rim-cv').remove();
  ctl.onPointerMove({ clientX: 240, clientY: 200 });
  flushRaf();
  const homeCv2 = homePanel.querySelector('.ag-cs-prism-rim-cv');
  assert.ok(homeCv2 && homeCv2 !== homeCv1 && homeCv2.width === 520, 'home-panel rim canvas must self-heal after tab re-render');

  homePanel.isConnected = false;
  ctl.markDirty();
  assert.equal(homeCv2.width, 0, 'leaving home view must immediately reclaim home-panel rim canvas to 0x0');

  // 6) motion="off" immediately reclaims all canvases to 0x0 & stops rAF
  htmlEl.setAttribute('data-ag-cs-motion', 'off');
  ctl.markDirty();
  assert.equal(sp0.querySelector('.ag-cs-prism-rim-cv'), null);
  ctl.onPointerMove({ clientX: 240, clientY: 100 });
  assert.equal(rafs.size, 0, 'motion=off must stay 0fps');

  ctl.teardown();
});

test('model-selector trigger uses flexible 100% container cap (Issue #97) and excludes .ag-pp-mini-keycap badge from truncation/collapse', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  // 1) Issue #97: 外层容器放宽至 100% 弹性可用空间，空间充裕时完整展示长模型名与键帽，窄窗按 flex:0 1 auto 收缩
  assert.ok(
    css.includes('div.no-focus-agent-input{flex:0 1 auto !important;min-width:0 !important;max-width:100% !important;overflow:hidden !important;}'),
    'no-focus-agent-input must use flex:0 1 auto and flexible max-width:100% (Issue #97)',
  );
  // 2) 常规与窄窗 data-t~="1" 折叠规则均排除 [data-testid="model-selector-icon"] 与 .ag-pp-mini-keycap，防止官方图标或迷你快捷键徽章被截断或隐藏
  assert.ok(
    css.includes('& [data-testid="model-selector-trigger"]>span:not([data-testid="model-selector-icon"]):not(.ag-pp-mini-keycap){'),
    'normal model-selector label span rule must exclude official model-selector-icon and .ag-pp-mini-keycap',
  );
  assert.ok(
    css.includes('&[data-t~="1"] [data-testid="model-selector-trigger"]>span:not([data-testid="model-selector-icon"]):not(.ag-pp-mini-keycap),&[data-t~="2"] [data-testid="permissions-selector-trigger"]>span{'),
    'compact data-t~="1" collapse rule must exclude official model-selector-icon and .ag-pp-mini-keycap',
  );
});

test('host-workbench-enhancer detects status-task-running, enforces grid-rows-[1fr], stamps data-ag-sp-running on active step-plan, and cleans up on destroy', () => {
  const enhancerMod = require('../host-workbench-enhancer.js');
  const makeNode = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const kids = [];
    const n = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      className: opts.className || '',
      parentElement: null,
      children: kids,
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => attrs.set(k, String(v)),
      hasAttribute: (k) => attrs.has(k),
      removeAttribute: (k) => attrs.delete(k),
      appendChild(c) { c.parentElement = n; kids.push(c); return c; },
      remove() {},
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((part) => {
          const tokens = part.split(/\s+/);
          const leaf = tokens[tokens.length - 1];
          const matchLeaf = (el, expr) => {
            if (!el) return false;
            let rem = expr;
            const cls = [];
            rem = rem.replace(/\.((?:\\.|[^.\[\s])+)/g, (_, c) => { cls.push(c.replace(/\\/g, '')); return ''; });
            const attrRe = /\[([^=\]]+)(?:="([^"]*)")?\]/g;
            let m;
            while ((m = attrRe.exec(rem))) {
              if (m[2] !== undefined ? el.getAttribute(m[1]) !== m[2] : !el.hasAttribute(m[1])) return false;
            }
            const tagPart = rem.replace(attrRe, '').trim();
            if (tagPart && el.tagName !== tagPart.toUpperCase()) return false;
            const cList = String(el.className || '').split(/\s+/).filter(Boolean);
            return cls.every((c) => cList.includes(c));
          };
          if (!matchLeaf(n, leaf)) return false;
          if (tokens.length === 1) return true;
          let cur = n.parentElement;
          for (let i = tokens.length - 2; i >= 0; i--) {
            while (cur && !matchLeaf(cur, tokens[i])) cur = cur.parentElement;
            if (!cur) return false;
            cur = cur.parentElement;
          }
          return true;
        });
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (x) => { for (const c of x.children) { if (c.matches(sel)) out.push(c); walk(c); } };
        walk(n);
        return out;
      },
      querySelector(sel) { return n.querySelectorAll(sel)[0] || null; },
    };
    return n;
  };

  const doc = makeNode('document');
  const html = makeNode('html');
  const body = makeNode('body');
  doc.appendChild(html);
  html.appendChild(body);
  doc.documentElement = html;
  doc.body = body;

  // 1) Collapsed running-items-panel (grid-rows-[0fr]) containing a task-running icon must NOT falsely trigger overview-running
  const runPanel = makeNode('div', { className: 'grid grid-rows-[0fr]', attrs: { 'data-testid': 'running-items-panel' } });
  const bgRowHidden = makeNode('div', { attrs: { 'data-testid': 'background-task-row' } });
  bgRowHidden.appendChild(makeNode('svg', { attrs: { 'data-testid': 'status-task-running' } }));
  runPanel.appendChild(bgRowHidden);

  const ovShell = makeNode('div', { attrs: { 'data-ag-cs-overview-shell': '1' } });
  const ovPanel = makeNode('div', { attrs: { 'data-testid': 'overview-panel' } });
  const sec = makeNode('div', { className: 'p-1' });
  const secBtn = makeNode('button');
  const bgRowOv = makeNode('div', { attrs: { 'data-testid': 'background-task-row' } });
  sec.appendChild(secBtn);
  sec.appendChild(bgRowOv);
  ovPanel.appendChild(sec);
  ovShell.appendChild(ovPanel);

  // 2) Two step-plan cards: spActive has in_progress + status-loading-spinner; spPaused has in_progress + static svg only
  const spActive = makeNode('div', { attrs: { 'data-testid': 'step-plan' } });
  const itemActive = makeNode('div', { attrs: { 'data-testid': 'step-plan-item', 'data-status': 'in_progress' } });
  itemActive.appendChild(makeNode('span', { attrs: { 'data-testid': 'status-loading-spinner' } }));
  spActive.appendChild(itemActive);

  const spPaused = makeNode('div', { attrs: { 'data-testid': 'step-plan' } });
  const itemPaused = makeNode('div', { attrs: { 'data-testid': 'step-plan-item', 'data-status': 'in_progress' } });
  itemPaused.appendChild(makeNode('svg'));
  spPaused.appendChild(itemPaused);

  body.appendChild(runPanel);
  body.appendChild(ovShell);
  body.appendChild(spActive);
  body.appendChild(spPaused);

  const ctl = enhancerMod.createHostEnhancerController({
    doc,
    win: { addEventListener() {}, removeEventListener() {}, matchMedia: () => ({ matches: false }) },
    getConfig: () => ({}),
    isDestroyed: () => false,
    runGuardedMut: (fn) => fn(),
  });

  ctl.sync({ o: true });
  assert.equal(ovShell.getAttribute('data-ag-overview-running'), null, 'collapsed 0fr running-items-panel must not trigger overview-running');
  assert.equal(spActive.getAttribute('data-ag-sp-running'), '1', 'active step-plan with spinner must receive data-ag-sp-running="1"');
  assert.equal(spPaused.getAttribute('data-ag-sp-running'), null, 'paused step-plan without spinner must not receive data-ag-sp-running');

  // Expanding running-items-panel to grid-rows-[1fr] or mounting status-task-running inside overview activates ambient
  runPanel.className = 'grid grid-rows-[1fr]';
  ctl.sync({ o: true });
  assert.equal(ovShell.getAttribute('data-ag-overview-running'), '1', 'expanded 1fr running-items-panel with status-task-running must activate overview-running');

  runPanel.className = 'grid grid-rows-[0fr]';
  bgRowOv.appendChild(makeNode('svg', { attrs: { 'data-testid': 'status-task-running' } }));
  ctl.sync({ o: true });
  assert.equal(bgRowOv.getAttribute('data-ag-sub-running'), '1', 'background-task-row with status-task-running must get data-ag-sub-running="1"');
  assert.equal(secBtn.getAttribute('data-ag-sub-sec-running'), '1');
  assert.equal(ovShell.getAttribute('data-ag-overview-running'), '1');

  ctl.destroy();
  assert.equal(spActive.getAttribute('data-ag-sp-running'), null, 'destroy() must strip data-ag-sp-running');
  assert.equal(ovShell.getAttribute('data-ag-overview-running'), null, 'destroy() must strip data-ag-overview-running');
});

test('stream-choreography decouples triggerHeroALiftoff / triggerHeroBHomeReturn from v2.35.1 animate-fade-in & no-transitions', () => {
  const scMod = require('../stream-choreography.js');
  const springCalls = [];
  const staggerCalls = [];
  const motionEngine = {
    spring(el, kfs, opts) { springCalls.push({ el, kfs, opts }); },
    stagger(els, kfs, opts) { staggerCalls.push({ els, kfs, opts }); },
  };

  const makeEl = (attrs = {}, cls = '', rect = { left: 0, top: 600, width: 640, height: 100 }) => {
    const m = new Map(Object.entries(attrs));
    const el = {
      nodeType: 1,
      tagName: 'DIV',
      className: cls,
      parentElement: null,
      children: [],
      style: { setProperty() {}, removeProperty() {} },
      classList: { contains: (c) => String(el.className || '').split(/\s+/).includes(c), remove() {} },
      getAttribute: (k) => (m.has(k) ? m.get(k) : null),
      setAttribute: (k, v) => m.set(k, String(v)),
      hasAttribute: (k) => m.has(k),
      removeAttribute: (k) => m.delete(k),
      appendChild(c) { c.parentElement = el; el.children.push(c); return c; },
      remove() {},
      getBoundingClientRect: () => rect,
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).some((s) => {
          if (s.startsWith('.')) return el.classList.contains(s.slice(1));
          const am = s.match(/^\[([^=\]]+)="([^"]*)"\]$/);
          return am ? el.getAttribute(am[1]) === am[2] : false;
        });
      },
      closest(sel) { let c = el; while (c) { if (c.matches(sel)) return c; c = c.parentElement; } return null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (x) => { for (const c of x.children) { if (c.matches(sel)) out.push(c); walk(c); } };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
    };
    return el;
  };

  const prevDoc = globalThis.document;
  const body = makeEl();
  const home = makeEl({}, 'agy-home animate-fade-in');
  home.appendChild(makeEl({ 'data-testid': 'home-greeting' }, '', { left: 0, top: 120, width: 520, height: 40 }));
  home.appendChild(makeEl({}, 'ag-cs-home-panel', { left: 0, top: 180, width: 520, height: 280 }));
  home.appendChild(makeEl({ 'data-testid': 'agent-input-box' }, '', { left: 0, top: 480, width: 520, height: 96 }));

  const conv = makeEl({ 'data-testid': 'conversation-view' });
  const fadeWrap = makeEl({}, 'w-full transition-opacity animate-fade-in');
  const convInput = makeEl({ 'data-testid': 'agent-input-box' }, '', { left: 0, top: 820, width: 640, height: 96 });
  fadeWrap.appendChild(convInput);
  conv.appendChild(fadeWrap);
  body.appendChild(home);
  body.appendChild(conv);

  globalThis.document = {
    body,
    documentElement: makeEl(),
    createElement: () => makeEl(),
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
  };

  try {
    const ctl = scMod.createStreamChoreographyController({
      motionEngine,
      isDestroyed: () => false,
      isMotionStandardOrUltra: () => true,
      isMotionUltra: () => true,
      setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
      runGuardedMut: (fn) => fn(),
    });
    // 1) Initialize in Home -> samples home composer rect (top=480)
    ctl.syncHeroRouteChoreography({ inHome: true, formalConv: null, checkCaustics: false });
    // 2) Transition Home -> Conv (input wrapped in v2.35.1 .animate-fade-in) -> triggers triggerHeroALiftoff with clamped dy
    ctl.syncHeroRouteChoreography({ inHome: false, formalConv: conv, convInputRect: { left: 0, top: 820, width: 640, height: 96 }, checkCaustics: false });
    assert.equal(springCalls.length, 1);
    const dyMatch = springCalls[0].kfs[0].transform.match(/translateY\((-?\d+)px\)/);
    assert.ok(dyMatch, 'liftoff spring must animate translateY');
    const dy = Number(dyMatch[1]);
    assert.ok(dy >= -24 && dy <= 0, `liftoff under .animate-fade-in must clamp dy to [-24, 0], got ${dy}`);

    // 3) Transition Conv -> Home -> triggers triggerHeroBHomeReturn without conflicting opacity keyframe
    ctl.syncHeroRouteChoreography({ inHome: true, formalConv: null, checkCaustics: false });
    assert.equal(staggerCalls.length, 1);
    assert.equal('opacity' in staggerCalls[0].kfs[0], false, 'triggerHeroBHomeReturn must omit conflicting opacity keyframe');
    assert.equal('opacity' in staggerCalls[0].kfs[1], false, 'triggerHeroBHomeReturn must omit conflicting opacity keyframe');
    ctl.flushAllStreamArtifacts();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('PR #153 安全拆拣：两段切页 GPU 动效、双分屏滑入、发送发射动效、model-overlay 防冲突、Wave P3-B 毛玻璃保留及 performance/motion=off 降级', () => {
  const scMod = require('../stream-choreography.js');
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const scSrc = fs.readFileSync(path.join(ROOT, 'stream-choreography.js'), 'utf8');
  const uiSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');

  // 1) 已根治孤儿锁（style.css 不含 data-ag-cs-swapping/vp-live 硬隐藏），且 100% 保留 Wave P3-B overview-shell 静态 ::before 毛玻璃（绝无画质降级）
  assert.equal(styleCss.includes('data-ag-cs-swapping'), false, 'style.css 不应残留 data-ag-cs-swapping 孤儿锁规则');
  assert.equal(styleCss.includes('data-ag-cs-vp-live'), false, 'style.css 不应残留 data-ag-cs-vp-live 孤儿锁规则');
  assert.match(styleCss, /:is\(\[data-ag-cs-overview-shell="1"\],\.animate-overview-panel\)\{[^}]*&::before\{[^}]*contain:layout style paint;[^}]*backdrop-filter:blur\(16px\)/, 'Wave P3-B overview-shell 静态 ::before 毛玻璃必须完整保留');
  assert.ok(scSrc.includes("setAttrIfChanged(p, 'data-ag-cs-prism-box', '1')") && scSrc.includes("setAttrIfChanged(p, 'data-ag-cs-prism-mirror', '1')"), 'overview-panel prism 边框与镜面必须保留');
  assert.ok(scSrc.includes('if (idx >= 12) break;'), '弹窗交错入场必须保持 12 条上限');
  assert.ok(
    uiSrc.includes("tidOf(ov) === 'model-selector-panel'") && !uiSrc.includes("ga(ov, 'data-ag-cs-model-overlay') === '1'"),
    'syncPopupOverlayMirrors 必须仅跳过内层 model-selector-panel 避免双重镜像，同时恢复外层 model-overlay 棱镜边框'
  );
  assert.ok(
    styleCss.includes('position:relative;') && styleCss.includes('.agy-overlay:not([data-hover-card-popup]):not([data-testid="model-selector-panel"])'),
    'style.css 必须为外层 .agy-overlay 提供非 !important 的 position:relative 以锚定 ::before 毛玻璃与 prism-rim-cv'
  );
  assert.ok(uiSrc.includes('const maybeBumpAuxResize ='), 'ui-runtime 必须使用 maybeBumpAuxResize 避免单击分屏误触发 resizing 脉冲');
  const auraSrc = fs.readFileSync(path.join(ROOT, 'conv-aura.js'), 'utf8');
  assert.equal(auraSrc.includes('!switchedPane'), false, 'conv-aura 切入第 2 分屏必须避免 !switchedPane 同步回流强制阻断');
  assert.ok(scSrc.includes('const [t, br, s, il, sg] = sparkQueue.pop()') && scSrc.includes("if (s === 'done' && !il) doneSparkCache.set(t, sg)"), 'stepHydration 消费 sparkQueue 必须解构 5 元组并回写 doneSparkCache');

  // 2) 构建轻量 DOM + 可观测 WAAPI（含 cancel()） + 单 rAF 队列
  const anims = [];
  const makeEl = (tag = 'DIV', attrs = {}, cls = '', rect = { left: 0, top: 0, width: 300, height: 40 }) => {
    const m = new Map(Object.entries(attrs));
    const el = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      id: attrs.id || '',
      className: cls,
      parentElement: null,
      children: [],
      isConnected: true,
      style: { cssText: '', setProperty() {}, removeProperty() {} },
      classList: { contains: (c) => String(el.className || '').split(/\s+/).includes(c), add() {}, remove() {} },
      getAttribute: (k) => (m.has(k) ? m.get(k) : null),
      setAttribute: (k, v) => m.set(k, String(v)),
      hasAttribute: (k) => m.has(k),
      removeAttribute: (k) => m.delete(k),
      appendChild(c) { c.parentElement = el; el.children.push(c); return c; },
      remove() { if (el.parentElement) { const i = el.parentElement.children.indexOf(el); if (i >= 0) el.parentElement.children.splice(i, 1); el.parentElement = null; } },
      getBoundingClientRect: () => rect,
      animate(kfs, opts) {
        const rec = {
          el, kfs, opts, paused: false, played: false, canceled: false,
          pause() { this.paused = true; },
          play() { this.played = true; },
          cancel() { this.canceled = true; },
        };
        anims.push(rec);
        return rec;
      },
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).some((s) => {
          if (s.startsWith('.')) return el.classList.contains(s.slice(1));
          if (s.startsWith('#')) return el.id === s.slice(1);
          const am = s.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
          return am ? (am[2] !== undefined ? el.getAttribute(am[1]) === am[2] : el.hasAttribute(am[1])) : false;
        });
      },
      closest(sel) { let c = el; while (c) { if (c.matches(sel)) return c; c = c.parentElement; } return null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (x) => { for (const c of x.children) { if (c.matches(sel)) out.push(c); walk(c); } };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
    };
    return el;
  };

  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevCaf = globalThis.cancelAnimationFrame;
  const rafs = [];
  let rafId = 1;
  const flushRafFrame = () => { const list = rafs.splice(0, rafs.length); for (const fn of list) fn(); };

  const html = makeEl('HTML', { 'data-ag-cs-motion': 'ultra', 'data-ag-cs-perf-mode': 'balanced' });
  const body = makeEl('BODY');
  html.appendChild(body);

  const list = makeEl('DIV');
  const rowA = makeEl('DIV', { 'data-testid': 'conversation-row-sidebar', 'data-selected': 'true', 'data-cascade-id': 'cid-a' }, '', { left: 10, top: 40, width: 220, height: 34 });
  const rowB = makeEl('DIV', { 'data-testid': 'conversation-row-sidebar', 'data-selected': 'false', 'data-cascade-id': 'cid-b' }, '', { left: 10, top: 82, width: 220, height: 34 });
  list.appendChild(rowA);
  list.appendChild(rowB);
  body.appendChild(list);

  const seat = makeEl('DIV', { 'data-ag-cs-conv-seat': '1' });
  const conv = makeEl('DIV', { 'data-testid': 'conversation-view', 'data-cascade-id': 'cid-a' });
  const vpWrap = makeEl('DIV', { 'data-ag-cs-vp-wrap': '1' });
  const vp = makeEl('DIV', { 'data-testid': 'autoscroll-viewport' });
  const oldBubble = makeEl('DIV', { 'data-testid': 'user-message-bubble' });
  vp.appendChild(oldBubble);
  vpWrap.appendChild(vp);
  const inputBox = makeEl('DIV', { 'data-testid': 'agent-input-box' });
  const card = makeEl('DIV', {}, 'surface-composer-card');
  const sendBtn = makeEl('BUTTON', { 'data-testid': 'input-send-button' });
  card.appendChild(sendBtn);
  inputBox.appendChild(card);
  conv.appendChild(vpWrap);
  conv.appendChild(inputBox);
  seat.appendChild(conv);
  body.appendChild(seat);

  const split = makeEl('DIV', { 'data-testid': 'aux-pane-split' });
  const paneL = makeEl('DIV');
  const paneSep = makeEl('DIV');
  const paneR = makeEl('DIV');
  split.appendChild(paneL);
  split.appendChild(paneSep);
  split.appendChild(paneR);
  body.appendChild(split);

  globalThis.document = {
    documentElement: html,
    body,
    getElementById: (id) => body.querySelector(`#${id}`),
    createElement: (t) => makeEl(t),
    querySelector: (s) => body.querySelector(s),
    querySelectorAll: (s) => body.querySelectorAll(s),
  };
  globalThis.requestAnimationFrame = (fn) => { rafs.push(fn); return rafId++; };
  globalThis.cancelAnimationFrame = () => {};

  const glideCalls = [];
  const ctl = scMod.createStreamChoreographyController({
    motionEngine: { glideIndicator: (...a) => glideCalls.push(a) },
    isDestroyed: () => false,
    isMotionStandardOrUltra: () => html.getAttribute('data-ag-cs-motion') !== 'off',
    isMotionUltra: () => html.getAttribute('data-ag-cs-motion') === 'ultra',
    isConvRunning: () => false,
    setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
    runGuardedMut: (fn) => fn(),
  });

  try {
    // 2a) 初始化侧栏基线后测试单行 90ms press-dip -> 取消(必 cancel forwards) -> exit(无 scale/无孤儿锁) -> React 复用视口切页必 cancel 退场 forwards
    ctl.syncSidebarSelectionGlide(ctl.measureSidebarSelectionSnapshot());
    anims.length = 0;

    ctl.prepareConvPressDip(rowB);
    assert.equal(anims.length, 1, '按下未选中侧栏行应仅对单个 row 启动 90ms 轻按反馈');
    assert.equal(anims[0].el, rowB, 'prepareConvPressDip 不得按压整页视口，只能作用于目标侧栏行');
    assert.equal(anims[0].opts.duration, 90);
    assert.equal(anims[0].opts.fill, 'forwards');
    const dipAnim = anims[0];

    ctl.prepareConvPressDip(null);
    assert.equal(dipAnim.canceled, true, '指针取消/抬起时必须显式 cancel() 悬挂的 fill:forwards dip 动画');
    assert.equal(anims.length, 2, '指针取消/抬起时应回弹恢复原位');
    assert.equal(anims[1].el, rowB);

    ctl.prepareConvSwitchExit(rowB);
    assert.equal(seat.getAttribute('data-ag-cs-swapping'), null, '切页退场不再写入 data-ag-cs-swapping 孤儿锁');
    assert.equal(vp.getAttribute('data-ag-cs-vp-live'), null, '切页退场不再写入 data-ag-cs-vp-live 孤儿锁');
    assert.equal(anims.length, 3, '切页退场应启动纯 translate3d+opacity WAAPI exit 动画');
    const exitAnim = anims[2];
    assert.equal(exitAnim.el, vpWrap);
    assert.equal(exitAnim.opts.fill, 'forwards');
    assert.ok(exitAnim.kfs.every((k) => !String(k.transform || '').includes('scale(')), '巨型视口退场严禁使用 scale() 触发重光栅化');
    assert.ok(
      exitAnim.kfs.every((k) => k.opacity == null || k.opacity >= 0.9),
      'Issue #264 防黑闪：切页退场关键帧 opacity 必须 >= 0.90，严禁 <= 0.5 暗闪压黑'
    );

    // 模拟切换完成至 cid-b（React 复用同一 vpWrap/vp DOM）
    rowA.setAttribute('data-selected', 'false');
    rowB.setAttribute('data-selected', 'true');
    conv.setAttribute('data-cascade-id', 'cid-b');
    anims.length = 0;
    ctl.syncSidebarSelectionGlide(ctl.measureSidebarSelectionSnapshot());

    assert.equal(exitAnim.canceled, true, 'P0 回归门禁：切页入场前必须显式 cancel() 退场 fill:forwards 句柄，绝不残留退场悬停态');
    const portal = body.querySelector('#ag-prism-overlay-portal');
    assert.ok(portal && portal.querySelector('.ag-cs-sidebar-glide-pill'), '侧栏滑轨胶囊必须仍挂载在 #ag-prism-overlay-portal 内');
    assert.equal(vp.getAttribute('data-ag-cs-stage-glide'), 'up', 'Hero B2 data-ag-cs-stage-glide 必须保持完整');
    assert.equal(oldBubble.getAttribute('data-ag-cs-glide-item'), null, '冗余 data-ag-cs-glide-item 必须已清理');
    assert.equal(anims.length, 1, '新对话入场应创建单条 Frame 0 backwards translate3d+opacity WAAPI');
    assert.equal(anims[0].opts.duration, 240);
    assert.equal(anims[0].opts.fill, 'backwards');
    assert.ok(
      anims[0].kfs[0].opacity >= 0.9 && anims[0].kfs.every((k) => k.opacity == null || k.opacity >= 0.9),
      'Issue #264 防黑闪：切页入场关键帧 opacity 必须 >= 0.90，严禁 <= 0.5 黑屏淡入'
    );
    assert.ok(anims[0].kfs.every((k) => !String(k.transform || '').includes('scale(')), '巨型视口入场严禁使用 scale()');
    assert.equal(anims[0].paused, false, '已有视口入场直接播放，不额外暂停一帧');

    flushRafFrame();
    assert.equal(anims[0].played, false, '后续 rAF 不得重复启动正在播放的动画');

    // 2a-2) P0 回归：React 复用同一视口切回原对话 cid-a，以及切回 .agy-home / 无 sidebarSnap 的 sw 必清理全部 forwards 句柄
    anims.length = 0;
    ctl.prepareConvSwitchExit(rowA);
    assert.equal(anims.length, 1);
    const exitBackAnim = anims[0];
    assert.equal(exitBackAnim.opts.fill, 'forwards');
    rowB.setAttribute('data-selected', 'false');
    rowA.setAttribute('data-selected', 'true');
    conv.setAttribute('data-cascade-id', 'cid-a');
    anims.length = 0;
    ctl.syncSidebarSelectionGlide(ctl.measureSidebarSelectionSnapshot());
    assert.equal(exitBackAnim.canceled, true, 'React 复用同一视口切回原对话后，退场 fill:forwards 必须被 cancel()');
    const entryBackAnim = anims[0];
    assert.ok(entryBackAnim && !entryBackAnim.paused);
    // 入场期间切回主页，立即取消句柄，后续 rAF 不得复活它。
    ctl.syncHeroRouteChoreography({ inHome: true, formalConv: null, checkCaustics: false });
    assert.equal(entryBackAnim.canceled, true, '切回 .agy-home 必须立即 cancel() 残留 swap 句柄');
    flushRafFrame();
    assert.equal(entryBackAnim.played, false, '已取消的句柄绝不能被滞后 rAF 复活');
    assert.equal(seat.getAttribute('data-ag-cs-swapping'), null, '切回 .agy-home 无残留 swapping 锁');
    assert.equal(vp.getAttribute('data-ag-cs-vp-live'), null, '切回 .agy-home 无残留 vp-live 锁');

    // 再测：exit 启动后立刻切回 .agy-home，或发生无 sidebarSnap 的 sw 路由跳转，均必 cancel 退场 forwards 句柄
    anims.length = 0;
    ctl.prepareConvSwitchExit(rowB);
    const exitToHomeAnim = anims[0];
    assert.equal(exitToHomeAnim.opts.fill, 'forwards');
    ctl.syncHeroRouteChoreography({ inHome: true, formalConv: null, checkCaustics: false });
    assert.equal(exitToHomeAnim.canceled, true, '退场期间切回 .agy-home 必须显式 cancel() 退场 forwards 句柄');

    anims.length = 0;
    ctl.prepareConvSwitchExit(rowB);
    const exitNoSnapAnim = anims[0];
    ctl.syncHeroRouteChoreography({ inHome: false, formalConv: conv, sw: true, sidebarSnap: null, checkCaustics: false });
    assert.equal(exitNoSnapAnim.canceled, true, '无 sidebarSnap 的 sw 路由跳转必须显式 cancel() 退场 forwards 句柄');

    // 2b) 双分屏 GPU 滑入 / 收回（零 paneL 重光栅化 + 单 rAF + splitAnims 追踪取消）
    anims.length = 0;
    ctl.triggerSplitTransition(split, true);
    assert.equal(anims.length, 2, '开启双分屏应仅创建右栏位(240ms 纯位移淡入)与分隔线(180ms 淡入)共 2 条 GPU WAAPI，不碰 3000-el 左主栏');
    assert.equal(anims[0].el, paneR);
    assert.equal(anims[0].opts.duration, 240);
    assert.equal(anims[0].opts.delay, 0);
    assert.ok(anims[0].kfs.every((k) => !String(k.transform || '').includes('scale(')), '分屏右栏位严禁使用 scale()');
    assert.equal(anims[1].el, paneSep);
    assert.equal(anims[1].opts.duration, 180);
    assert.ok(anims.every((a) => a.el !== paneL), '严禁对左主栏 paneL 执行动画');
    assert.ok(anims.every((a) => a.paused && !a.played));
    flushRafFrame();
    assert.ok(anims.every((a) => a.played), '单 rAF 后必须统一 play() 分屏动画');
    const prevSplitAnims = [...anims];

    anims.length = 0;
    ctl.triggerSplitTransition(split, false);
    assert.equal(anims.length, 0, '关闭双分屏不动画 3000-el 左主栏 paneL，0 WAAPI 创建');
    assert.ok(prevSplitAnims.every((a) => a.canceled), '关闭双分屏必须取消并清空 splitAnims');

    // 2c) 发送发射动效 + 新发送气泡浮入
    anims.length = 0;
    ctl.triggerSendLaunch(sendBtn, sendBtn);
    assert.equal(anims.length, 2, 'triggerSendLaunch 应驱动输入框卡片微沉与按钮上扬 2 条 GPU WAAPI');
    const freshBubble = makeEl('DIV', { 'data-testid': 'user-message-bubble' });
    vp.appendChild(freshBubble);
    ctl.syncHeroRouteChoreography({ inHome: false, formalConv: conv, checkCaustics: false });
    assert.equal(anims.length, 3, '新发送用户气泡应通过 markFreshSentBubble 触发 1 条浮入 WAAPI');
    assert.equal(anims[2].el, freshBubble);
    // 再次 sync 不重复播放
    ctl.syncHeroRouteChoreography({ inHome: false, formalConv: conv, checkCaustics: false });
    assert.equal(anims.length, 3, '同一已播气泡绝不重复触发发射动画');

    // 2d) performance 模式与 motion="off" 优雅降级：0 WAAPI、0 残留锁
    for (const [attr, val] of [['data-ag-cs-perf-mode', 'performance'], ['data-ag-cs-motion', 'off']]) {
      html.setAttribute('data-ag-cs-perf-mode', 'balanced');
      html.setAttribute('data-ag-cs-motion', 'ultra');
      html.setAttribute(attr, val);
      anims.length = 0;
      ctl.prepareConvPressDip(rowB);
      ctl.prepareConvSwitchExit(rowB);
      ctl.triggerSplitTransition(split, true);
      ctl.triggerSendLaunch(sendBtn, sendBtn);
      assert.equal(anims.length, 0, `${attr}="${val}" 下必须完全降级：0 WAAPI 创建`);
      assert.equal(seat.getAttribute('data-ag-cs-swapping'), null, `${attr}="${val}" 下严禁残留 data-ag-cs-swapping`);
    }

    // 2e) 380ms 兜底定时触发时必先 cancel() 退场 fill:forwards 句柄再恢复，且 clearTransientTimers / destroy 必清空全部悬挂动画
    html.setAttribute('data-ag-cs-perf-mode', 'balanced');
    html.setAttribute('data-ag-cs-motion', 'ultra');
    const prevSetTimeout = globalThis.setTimeout;
    const prevClearTimeout = globalThis.clearTimeout;
    const capturedTimers = [];
    try {
      globalThis.setTimeout = (fn, ms) => { const id = capturedTimers.length + 1; capturedTimers.push({ id, fn, ms, cleared: false }); return id; };
      globalThis.clearTimeout = (id) => { const t = capturedTimers.find((x) => x.id === id); if (t) t.cleared = true; };
      anims.length = 0;
      ctl.prepareConvSwitchExit(rowB);
      assert.equal(anims.length, 1);
      const fallbackExitAnim = anims[0];
      assert.equal(fallbackExitAnim.opts.fill, 'forwards');
      const fallbackTimer = capturedTimers.find((t) => !t.cleared && t.ms === 380);
      assert.ok(fallbackTimer, 'prepareConvSwitchExit 必须设置 380ms 兜底恢复定时器');
      fallbackTimer.fn();
      assert.equal(fallbackExitAnim.canceled, true, '380ms 兜底触发前必须显式 cancel() 退场 forwards 句柄');
      assert.equal(anims.length, 2, '380ms 兜底取消退场句柄后应播恢复动画回到 opacity:1');
      assert.equal(anims[1].el, vpWrap);
      assert.ok(
        anims[1].kfs.every((k) => k.opacity == null || k.opacity >= 0.9),
        'Issue #264 防黑闪：380ms 兜底恢复关键帧 opacity 必须 >= 0.90，严禁 <= 0.5 暗闪'
      );
    } finally {
      globalThis.setTimeout = prevSetTimeout;
      globalThis.clearTimeout = prevClearTimeout;
    }

    anims.length = 0;
    ctl.prepareConvSwitchExit(rowB);
    ctl.triggerSplitTransition(split, true);
    assert.equal(anims.length, 3);
    ctl.clearTransientTimers();
    assert.ok(anims.every((a) => a.canceled), 'clearTransientTimers 必须显式 cancel() 全部悬挂 swapAnims 与 splitAnims');
    ctl.flushAllStreamArtifacts(true);
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.cancelAnimationFrame = prevCaf;
  }
});

test('composer horizontal inset and narrow footer 28px rail alignment contracts', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  assert.ok(
    css.includes('&>div.relative.w-full{position:relative!important;') &&
      css.includes('padding:2px 0!important;') &&
      css.includes('& :is([data-lexical-editor="true"],p.pointer-events-none){padding-inline:6px!important}') &&
      css.includes('& p.pointer-events-none{inset-inline:0!important}'),
    'composer editor wrapper must tighten horizontal inset to 14px total and keep placeholder aligned'
  );
  assert.ok(
    css.includes('& :is([data-testid="send-button"],[data-testid="input-cancel-button"]){position:relative!important;inset:auto!important;width:28px!important;height:28px!important;min-width:28px!important;'),
    'send/cancel button must match the 28px footer rail'
  );
  assert.equal(css.includes('&[data-t~="5"]'), false, 'dead data-t~="5" footer rule must be replaced');
  assert.ok(
    css.includes('&[data-t~="2"]{gap:4px!important;&>div,&>div>div.flex{gap:4px!important}}'),
    'narrow footer data-t~="2" must tighten footer gaps'
  );
  assert.ok(
    css.includes('&[data-t~="2"] [data-testid="permissions-selector-trigger"]{gap:0!important;width:28px!important;min-width:28px!important;padding:0!important;justify-content:center!important}'),
    'narrow permissions trigger must center shield icon in a 28px square'
  );
  assert.ok(
    css.includes('& :is([data-testid="voice-live-pill"],[data-tooltip-id="input-send-button-record-tooltip"]){display:inline-flex!important;align-items:center!important;justify-content:center!important;flex-shrink:0!important;height:28px!important;width:28px!important;'),
    'voice-live-pill must center its child button cleanly via inline-flex'
  );
  const pillLine = css.split('\n').find((l) => l.includes(':is([data-testid="entity-pill"],.inline-pill){text-decoration:none')) || '';
  assert.ok(
    pillLine.includes('max-width:100%!important') &&
      pillLine.includes('min-width:0!important') &&
      pillLine.includes('overflow:hidden!important') &&
      pillLine.includes('text-overflow:ellipsis!important') &&
      pillLine.includes('& :is(svg,img){flex-shrink:0}'),
    'entity-pill and inline-pill must truncate cleanly inside narrow panes without clipping border or shrinking icons'
  );
  const toolGroupLine = css.split('\n').find((l) => l.includes(':is([data-testid="tool-group-collapsible"],[data-testid="worked-for-collapsible"])+div{')) || '';
  assert.ok(
    toolGroupLine.includes('& .flex.flex-row{min-width:0;max-width:100%}'),
    'tool-group flex rows must allow horizontal shrinking within narrow panes'
  );
  const spBase = css.split('\n').find((l) => l.includes('[data-testid="step-plan-item"]{')) || '';
  assert.equal(spBase.includes('0 16px 38px'), false, 'inline step-plan card must not cast oversized 38px dark drop shadow across neighboring rows');
  const spLight = css.split('\n').find((l) => l.includes('& [data-testid="step-plan"]{background-color:var(--ag-cs-menu-bg-l,')) || '';
  assert.ok(spLight.includes('--ag-prism-sps:') && spLight.includes('var(--ag-prism-sps)!important'), 'light-mode step-plan must use tight grounded shadow (--ag-prism-sps) instead of bare --_fs2');
  assert.ok(
    css.includes('&[data-t~="2"] [data-testid="model-selector-trigger"]{gap:3px!important;padding:0 6px!important;&>svg:last-of-type{display:none!important}}') &&
      css.includes('&>svg,&>[data-testid="model-selector-icon"]{flex-shrink:0!important}'),
    'narrow data-t~="2" model trigger must keep SVG and official icon unshrunk and hide trailing chevron so quota gauge does not clip during running tasks'
  );
  const modelTrigBase = css.split('\n').find((l) => l.startsWith('& [data-testid="model-selector-trigger"]{')) || '';
  assert.ok(
    modelTrigBase.includes('display:flex!important;') && modelTrigBase.includes('min-width:28px!important;'),
    'model-selector-trigger must use display:flex (avoid block wrapper baseline offset) and min-width:28px'
  );
  assert.ok(
    css.includes(
      '&[data-t~="2"] [data-testid="model-selector-trigger"]{min-width:28px!important;padding:0 4px!important;justify-content:center!important;&>span:not([data-testid="model-selector-icon"]):not(.ag-pp-mini-keycap){display:none!important;margin:0!important}&>.ag-pp-mini-keycap{margin-right:0!important}}'
    ),
    'narrow data-t~="2" model trigger must remove zero-width text span & keycap right margin and center icon symmetrically'
  );
});

test('L6 v2.37 default-tier style.css covers 6 native selectors across dark/light and matrix.md tracks convergence', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const lightIdx = css.indexOf('html[data-ag-cs-style][data-ag-cs-theme="light"]');
  assert.ok(lightIdx > 0);
  const base = css.slice(0, lightIdx);
  const light = css.slice(lightIdx);

  for (const sel of [
    '[data-testid^="ask-"][data-testid$="-entry-readonly"]',
    '[data-testid="step-plan-chip"]',
    '[data-testid="overview-decorator-row"]',
    '[data-testid="overview-panel-row-review-detail"]',
    '.agy-sheet .rounded-xl.bg-card',
    '[data-testid="load-older-messages-button"]',
    '[data-testid="system-message-row"]',
  ]) {
    assert.ok(base.includes(sel), `style.css base block must include ${sel}`);
    assert.ok(light.includes(sel), `style.css light block must include ${sel}`);
  }

  const matrixMd = fs.readFileSync(path.join(ROOT, 'docs', 'host-compat', 'matrix.md'), 'utf8');
  assert.ok(matrixMd.includes('AGY_CUSTOM_WINDOW_CONTROLS') && matrixMd.includes('已补齐'));
  assert.ok(matrixMd.includes('ask-question-entry-readonly') && matrixMd.includes('load-older-messages-button') && matrixMd.includes('system-message-row'));
  assert.ok(matrixMd.includes('data-ag-perm-sandbox-sep="1"'));
});

test('2.38.0 holiday snow/frost seamless composer alignment, official model-selector-icon anchor & custom-window-controls CSS', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const cssFlatten = require('../src/compiler/css-flatten.cjs');
  const cssPack = require('../src/compiler/css-pack.cjs');
  const flat = cssPack.minifyCss(cssFlatten.flattenNestedCss(cssPack.minifyCss(css)));

  assert.equal(css.includes('.ag-cs-model-glyph'), false, 'Legacy .ag-cs-model-glyph CSS must be completely retired');
  assert.equal(css.includes('.ag-cs-panel-row-glyph'), false, 'Legacy .ag-cs-panel-row-glyph CSS must be completely retired');
  assert.equal(css.includes(':has('), false, 'style.css must contain 0 :has(');
  assert.ok(
    flat.includes('html[data-ag-cs-style][data-ag-cs-composer="on"] #antigravity\\.agentSidePanelInputBox [data-testid="holiday-snow-overlay"]{top:var(--ag-cs-snow-top,0px)!important}') &&
      flat.includes('html[data-ag-cs-style][data-ag-cs-composer="on"] #antigravity\\.agentSidePanelInputBox [data-testid="holiday-snow-overlay"]>canvas{contain:strict;transform:translateY(4px) translateZ(0)!important}') &&
      flat.includes('html[data-ag-cs-style][data-ag-cs-composer="on"] #antigravity\\.agentSidePanelInputBox [data-testid="holiday-snow-overlay"] [data-testid="holiday-snow-ridge-hit"]{transform:translateY(4px)!important}') &&
      flat.includes('html[data-ag-cs-style][data-ag-cs-composer="on"] #antigravity\\.agentSidePanelInputBox [data-testid="holiday-snow-overlay"] [data-testid="holiday-frost-dismiss-button"]{top:-30px!important;left:8px!important;right:auto!important;') &&
      flat.includes('html[data-ag-cs-style][data-ag-cs-composer="on"] #antigravity\\.agentSidePanelInputBox[data-ag-cs-snow-off="1"] [data-testid="holiday-snow-overlay"] [data-testid="holiday-frost-dismiss-button"]{top:-72px!important}') &&
      flat.includes('.ag-cs-snow-shed-cv{position:absolute!important;left:0!important;top:var(--ag-cs-snow-top,0px)!important;'),
    'Flattened CSS must align 2.38.0 holiday snow overlay, relocate dismiss button off dual mascots, isolate GPU layer, and style transient shed canvas'
  );
  assert.ok(
    flat.includes('html[data-ag-cs-style][data-ag-cs-composer="on"] #antigravity\\.agentSidePanelInputBox [data-testid="input-box-bottom-toolbar"]{padding:0 0 12px!important;'),
    'Home input-box-bottom-toolbar must reserve 12px bottom clearance above the 6px snow ridge peaks'
  );
  assert.ok(
    flat.includes('html[data-ag-cs-style][data-ag-cs-composer="on"] .surface-composer-card>[data-testid="holiday-frost-overlay"]{z-index:0!important;border-radius:inherit!important;overflow:hidden!important;opacity:1!important;filter:brightness(1.22) contrast(1.14);contain:layout style;transform:translateZ(0)}') &&
      flat.includes('[data-ag-cs-palette="warm"] .surface-composer-card>[data-testid="holiday-frost-overlay"]{opacity:.92!important;filter:brightness(1.14) contrast(1.08) saturate(.84) sepia(.1)}') &&
      flat.includes('html[data-ag-cs-style][data-ag-cs-theme="light"] .surface-composer-card>[data-testid="holiday-frost-overlay"]{opacity:1!important;filter:contrast(1.12) saturate(1.1)}') &&
      flat.includes('[data-ag-cs-doc-hidden="1"] :is([data-testid="holiday-snow-overlay"],[data-testid="holiday-frost-overlay"],.ag-cs-snow-shed-cv){display:none!important}'),
    'Flattened CSS must lift/clip holiday-frost-overlay, rescue frost visibility across dark/light/warm palettes, and hide snow/frost on doc-hidden'
  );
  assert.ok(
    css.includes('position:relative!important;z-index:auto!important;contain:style;') &&
      !css.includes('position:relative!important;z-index:auto!important;contain:layout'),
    '.surface-composer-card must use contain:style (never contain:layout) so z-index:22 mascots are never trapped under z-index:2 snow overlay'
  );
  assert.ok(
    css.includes('z-index:20!important;contain:strict;transform:translateZ(0);') &&
      css.includes('z-index:7 !important;contain:strict;transform:translateZ(0);') &&
      css.includes('.ag-cs-smooth-caret{position:absolute;inset:0 auto auto 0;width:2px;height:20px;border-radius:1px;contain:layout style;will-change:transform,opacity;'),
    '300Hz GPU compositing isolation must cover .ag-cs-prism-rim-cv and .ag-cs-smooth-caret'
  );
  assert.ok(
    css.includes('[data-testid="custom-window-controls"] button'),
    'style.css must cover 2.38.0 [data-testid="custom-window-controls"] buttons under data-ag-custom-win-controls="1"'
  );
});

test('Home snow --ag-cs-snow-top sync (mascot-independent), targetFps native fallback, and same-frame caret coalescing in ui-runtime.js', () => {
  const uiSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  assert.ok(
    uiSrc.includes("const getTargetFps = () => cfg.targetFps || (curPm() === 'performance' ? '180' : 'native');"),
    'getTargetFps() must default to native (0ms gap) in balanced/quality modes'
  );

  // Self-contained minimal DOM sandbox for ui-runtime.js Home snow + same-frame caret coalescing
  let nowMs = 1000, rafSeq = 1, timerSeq = 1, docRef = null;
  const rafs = new Map(), timers = new Map(), docLs = new Map(), mos = [];
  const makeEl = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const cls = new Set(String(opts.className || '').split(/\s+/).filter(Boolean));
    const st = new Map();
    const el = {
      nodeType: 1, tagName: tag.toUpperCase(), id: opts.id || '', children: [], childNodes: [], parentElement: null, isConnected: true, dataset: {},
      get ownerDocument() { return docRef; },
      classList: { contains: (c) => cls.has(c), add: (c) => cls.add(c), remove: (c) => cls.delete(c) },
      get className() { return [...cls].join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); },
      style: {
        setProperty: (k, v) => st.set(k, String(v)),
        getPropertyValue: (k) => st.get(k) || '',
        removeProperty: (k) => st.delete(k),
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => attrs.set(k, String(v)),
      hasAttribute: (k) => attrs.has(k),
      removeAttribute: (k) => attrs.delete(k),
      appendChild(c) { c.parentElement = this; this.children.push(c); this.childNodes.push(c); return c; },
      removeChild(c) { this.children = this.children.filter((x) => x !== c); this.childNodes = this.childNodes.filter((x) => x !== c); c.parentElement = null; return c; },
      remove() { if (this.parentElement) { this.parentElement.children = this.parentElement.children.filter((x) => x !== this); this.parentElement = null; } },
      contains(x) { for (let p = x; p; p = p.parentElement) if (p === this) return true; return false; },
      get firstElementChild() { return this.children[0] || null; },
      getContext: tag.toLowerCase() === 'canvas' ? () => ({}) : undefined,
      getBoundingClientRect: () => ({ top: 0, left: 0, right: 600, bottom: 80, width: 600, height: 80 }),
    };
    const matchOne = (n, sel) => {
      const s = sel.trim();
      if (!s) return false;
      if (s === '*') return true;
      if (s.includes(' ')) {
        const parts = s.split(/\s+/);
        if (!matchOne(n, parts[parts.length - 1])) return false;
        let cur = n.parentElement;
        for (let i = parts.length - 2; i >= 0; i--) {
          while (cur && !matchOne(cur, parts[i])) cur = cur.parentElement;
          if (!cur) return false;
          cur = cur.parentElement;
        }
        return true;
      }
      if (s.startsWith('#')) return n.id === s.slice(1).replace(/\\/g, '');
      if (s.startsWith('.')) return n.classList.contains(s.slice(1));
      const am = /^\[([^\]=]+)(?:="([^"]*)")?\]$/.exec(s);
      if (am) return am[2] !== undefined ? n.getAttribute(am[1]) === am[2] : n.hasAttribute(am[1]);
      return n.tagName === s.toUpperCase();
    };
    el.matches = (sel) => String(sel).split(',').some((p) => matchOne(el, p));
    el.closest = (sel) => { for (let p = el; p; p = p.parentElement) if (p.matches?.(sel)) return p; return null; };
    el.querySelectorAll = (sel) => {
      const out = [];
      const walk = (n) => { for (const c of n.children || []) { if (c.matches?.(sel)) out.push(c); walk(c); } };
      walk(el);
      return out;
    };
    el.querySelector = (sel) => el.querySelectorAll(sel)[0] || null;
    return el;
  };

  const html = makeEl('html'), head = makeEl('head'), body = makeEl('body');
  html.appendChild(head); html.appendChild(body);
  const inputBox = makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const shell = makeEl('div', { id: 'antigravity.agentSidePanelInputBox', className: 'surface-composer' });
  const snowOv = makeEl('div', { attrs: { 'data-testid': 'holiday-snow-overlay' } });
  const topTb = makeEl('div', { attrs: { 'data-testid': 'input-box-bottom-toolbar' } });
  const card = makeEl('div', { className: 'surface-composer-card' });
  const ed = makeEl('div', { attrs: { contenteditable: 'true', 'data-lexical-editor': 'true' } });
  card.appendChild(ed); shell.appendChild(snowOv); shell.appendChild(topTb); shell.appendChild(card); inputBox.appendChild(shell); body.appendChild(inputBox);

  let mockOffsetTop = 40;
  Object.defineProperty(card, 'offsetTop', { configurable: true, get: () => mockOffsetTop });
  Object.defineProperty(card, 'offsetParent', { configurable: true, get: () => shell });

  const doc = {
    documentElement: html, head, body, hidden: false, activeElement: null,
    hasFocus: () => true,
    getElementById: (id) => html.querySelectorAll('*').concat([html]).find((x) => x.id === id) || null,
    createElement: (t) => makeEl(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener: (t, fn) => { if (!docLs.has(t)) docLs.set(t, new Set()); docLs.get(t).add(fn); },
    removeEventListener: (t, fn) => docLs.get(t)?.delete(fn),
    dispatch: (t, ev) => { for (const fn of [...(docLs.get(t) || [])]) fn({ type: t, ...ev }); },
  };
  docRef = doc;
  class FakeMO {
    constructor(cb) { this.cb = cb; this.active = false; this.target = null; mos.push(this); }
    observe(t) { this.target = t; this.active = true; }
    disconnect() { this.active = false; }
    takeRecords() { return []; }
    emit(recs) { if (this.active) this.cb(recs); }
  }
  const caretQueueCalls = [];
  let caretInvalidateCalls = 0;
  const typedPayloads = [];
  const win = {
    document: doc, location: { pathname: '/' }, navigator: { language: 'zh-CN' },
    performance: { now: () => nowMs },
    HTMLCanvasElement: function () {},
    MutationObserver: FakeMO,
    requestAnimationFrame: (fn) => { const id = rafSeq++; rafs.set(id, fn); return id; },
    cancelAnimationFrame: (id) => rafs.delete(id),
    setTimeout: (fn, ms) => { const id = timerSeq++; timers.set(id, { fn, due: nowMs + (ms || 0) }); return id; },
    clearTimeout: (id) => timers.delete(id),
    setInterval: () => 0, clearInterval: () => {},
    addEventListener: () => {}, removeEventListener: () => {},
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', position: 'relative' }),
    __agPrismStreamChoreography: {
      createStreamChoreographyController: () => ({
        heroState: {},
        measureSidebarSelectionSnapshot: () => null,
      }),
    },
    __agPrismSmoothCaret: {
      createSmoothCaretController: () => ({
        queue(isTyping, force, focusIn, scroll) { caretQueueCalls.push({ isTyping, force, focusIn, scroll }); },
        invalidateSelection() { caretInvalidateCalls += 1; },
        measureSnapshot() { return null; },
        applyMutations() {}, sync() {}, bumpMetricsEpoch() {}, teardown() {},
      }),
    },
    __agDualMascotRig: {
      mountDualMascotStage: () => ({ setState() {}, notify() {}, syncPowerState() {}, onUserType(s) { typedPayloads.push(s); }, dispose() {} }),
    },
    Set, Map, WeakMap, WeakSet, Array, Object, Number, Math, String, Boolean, RegExp, Date, JSON, Promise, Error,
  };
  win.window = win; win.globalThis = win;
  const flushRafs = () => { nowMs += 16; const q = [...rafs.entries()]; rafs.clear(); for (const [, fn] of q) fn(nowMs); };
  const advanceTimers = (ms) => { nowMs += ms; for (const [id, t] of [...timers.entries()]) { if (t.due <= nowMs) { timers.delete(id); t.fn(); } } };

  // 1) Verify --ag-cs-snow-top works even when mascot is OFF
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'smooth-caret.js'), 'utf8'), win);
  win.__agPrismSmoothCaret = {
    ...win.__agPrismSmoothCaret,
    createSmoothCaretController: () => ({
      queue(isTyping, force, focusIn, scroll) { caretQueueCalls.push({ isTyping, force, focusIn, scroll }); },
      invalidateSelection() { caretInvalidateCalls += 1; },
      measureSnapshot() { return null; },
      applyMutations() {}, sync() {}, bumpMetricsEpoch() {}, teardown() {},
    }),
  };
  vm.runInNewContext(uiSrc, win);
  win.__agCsUiMain({ ...cdp.DEFAULT_CONFIG, mascot: 'off', composerRestyle: true, smoothCaret: true });
  flushRafs();
  assert.equal(shell.style.getPropertyValue('--ag-cs-snow-top'), '40px', 'Home composer with top toolbar must stamp --ag-cs-snow-top:40px even when mascot=off');

  mockOffsetTop = 0;
  win.__agPrism.sync();
  assert.equal(shell.style.getPropertyValue('--ag-cs-snow-top'), '', 'Normal conversation (offsetTop=0) must clear --ag-cs-snow-top');

  // 2) Same-frame caret coalescing (input + selectionchange + keyup + in-editor MO -> 1 queue call!)
  caretQueueCalls.length = 0;
  caretInvalidateCalls = 0;
  doc.activeElement = ed;
  const rootMo = mos.find((m) => m.active && m.target === html);
  assert.ok(rootMo, 'ui-runtime root MO must be active');
  doc.dispatch('input', { target: ed, data: 'a' });
  doc.dispatch('selectionchange', { target: doc });
  doc.dispatch('keyup', { target: ed, key: 'a' });
  const pNode = makeEl('p');
  ed.appendChild(pNode);
  rootMo.emit([{ type: 'childList', target: ed, addedNodes: [pNode], removedNodes: [] }]);
  assert.equal(caretQueueCalls.length, 1, 'Same-frame input + selectionchange + keyup + MO must coalesce to 1 smoothCaretCtl.queue call');
  assert.equal(caretQueueCalls[0].isTyping, true);
  assert.equal(caretInvalidateCalls, 1, 'in-editor MO must still invoke invalidateSelection()');

  // Next frame after rAF clears caretTypingFrame -> selectionchange queues normally again
  flushRafs();
  doc.dispatch('selectionchange', { target: doc });
  assert.equal(caretQueueCalls.length, 2, 'Next frame selectionchange must queue smoothCaretCtl normally');

  // 3) Mascot onUserType rapid burst throttling vs immediate punctuation
  win.__agPrism.sync({ mascot: 'crab' });
  flushRafs();
  typedPayloads.length = 0;
  nowMs += 100;
  doc.dispatch('input', { target: ed, data: 'a' });
  nowMs += 10;
  doc.dispatch('input', { target: ed, data: 'b' });
  nowMs += 10;
  doc.dispatch('input', { target: ed, data: 'c' });
  assert.deepEqual(typedPayloads, ['a'], 'Rapid non-punctuation keystrokes within 60ms must coalesce mascot onUserType');
  advanceTimers(60);
  assert.deepEqual(typedPayloads, ['a', 'c'], 'Trailing non-punctuation tail must flush once after 60ms');
  nowMs += 5;
  doc.dispatch('input', { target: ed, data: '?' });
  assert.deepEqual(typedPayloads, ['a', 'c', '?'], 'Punctuation (?/!) must bypass 60ms throttle immediately');

  // 4) destroy() cleans up --ag-cs-snow-top
  mockOffsetTop = 40;
  win.__agPrism.sync();
  assert.equal(shell.style.getPropertyValue('--ag-cs-snow-top'), '40px');
  win.__agPrism.destroy();
  assert.equal(shell.style.getPropertyValue('--ag-cs-snow-top'), '', 'destroy() must remove --ag-cs-snow-top');
});

test('Round 3 polish (#1753/#1755): Overview close+reopen restores subagent ambient glow, Ctrl+Enter/cross-node caret invalidateLayout, applyRootAttrs idempotency, doc-hidden pause without freezing win-blur', () => {
  const uiSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  const enhancerMod = require('../host-workbench-enhancer.js');
  const scMod = require('../stream-choreography.js');

  let nowMs = 2000, rafSeq = 1, timerSeq = 1, docRef = null, htmlSetAttrCount = 0;
  const rafs = new Map(), timers = new Map(), docLs = new Map(), winLs = new Map(), mos = [];
  const makeEl = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const cls = new Set(String(opts.className || '').split(/\s+/).filter(Boolean));
    const st = new Map();
    const el = {
      nodeType: 1, tagName: tag.toUpperCase(), id: opts.id || '', children: [], childNodes: [], parentElement: null, isConnected: true, dataset: {},
      get ownerDocument() { return docRef; },
      classList: { contains: (c) => cls.has(c), add: (c) => cls.add(c), remove: (c) => cls.delete(c) },
      get className() { return [...cls].join(' '); },
      set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); },
      style: {
        setProperty: (k, v) => st.set(k, String(v)),
        getPropertyValue: (k) => st.get(k) || '',
        removeProperty: (k) => st.delete(k),
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => { if (el === html) htmlSetAttrCount += 1; attrs.set(k, String(v)); },
      hasAttribute: (k) => attrs.has(k),
      removeAttribute: (k) => attrs.delete(k),
      appendChild(c) { c.parentElement = this; c.isConnected = this.isConnected; this.children.push(c); this.childNodes.push(c); return c; },
      removeChild(c) { this.children = this.children.filter((x) => x !== c); this.childNodes = this.childNodes.filter((x) => x !== c); c.parentElement = null; c.isConnected = false; return c; },
      remove() { if (this.parentElement) this.parentElement.removeChild(this); },
      contains(x) { for (let p = x; p; p = p.parentElement) if (p === this) return true; return false; },
      get firstElementChild() { return this.children[0] || null; },
      getBoundingClientRect: () => ({ top: 0, left: 0, right: 600, bottom: 80, width: 600, height: 80 }),
    };
    const matchOne = (n, sel) => {
      const s = sel.trim();
      if (!s) return false;
      if (s === '*') return true;
      if (s.includes(' ')) {
        const parts = s.split(/\s+/);
        if (!matchOne(n, parts[parts.length - 1])) return false;
        let cur = n.parentElement;
        for (let i = parts.length - 2; i >= 0; i--) {
          while (cur && !matchOne(cur, parts[i])) cur = cur.parentElement;
          if (!cur) return false;
          cur = cur.parentElement;
        }
        return true;
      }
      if (s.startsWith('#')) return n.id === s.slice(1).replace(/\\/g, '');
      if (s.startsWith('.')) return n.classList.contains(s.slice(1));
      const am = /^\[([^\]=]+)(?:="([^"]*)")?\]$/.exec(s);
      if (am) return am[2] !== undefined ? n.getAttribute(am[1]) === am[2] : n.hasAttribute(am[1]);
      return n.tagName === s.toUpperCase();
    };
    el.matches = (sel) => String(sel).split(',').some((p) => matchOne(el, p));
    el.closest = (sel) => { for (let p = el; p; p = p.parentElement) if (p.matches?.(sel)) return p; return null; };
    el.querySelectorAll = (sel) => {
      const out = [];
      const walk = (n) => { for (const c of n.children || []) { if (c.matches?.(sel)) out.push(c); walk(c); } };
      walk(el);
      return out;
    };
    el.querySelector = (sel) => el.querySelectorAll(sel)[0] || null;
    return el;
  };

  const html = makeEl('html'), head = makeEl('head'), body = makeEl('body');
  html.appendChild(head); html.appendChild(body);
  const inputBox = makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const card = makeEl('div', { className: 'surface-composer-card' });
  const ed = makeEl('div', { attrs: { contenteditable: 'true' } });
  const line1 = makeEl('p'), line2 = makeEl('p');
  ed.appendChild(line1); ed.appendChild(line2); card.appendChild(ed); inputBox.appendChild(card); body.appendChild(inputBox);

  const buildOverviewSubtree = () => {
    const gutter = makeEl('div', { attrs: { 'data-testid': 'overview-panel-host-gutter' } });
    const panel = makeEl('div', { attrs: { 'data-testid': 'overview-panel' } });
    const subNode = makeEl('div', { attrs: { 'data-testid': 'subagent-node' } });
    const spinner = makeEl('span', { attrs: { 'data-testid': 'status-loading-spinner' } });
    subNode.appendChild(spinner);
    panel.appendChild(subNode);
    gutter.appendChild(panel);
    return { gutter, panel, subNode };
  };
  const ov1 = buildOverviewSubtree();
  body.appendChild(ov1.gutter);

  let selNode = line1;
  const doc = {
    documentElement: html, head, body, hidden: false, activeElement: ed,
    hasFocus: () => true,
    getSelection: () => ({ focusNode: selNode, rangeCount: 0 }),
    getElementById: (id) => html.querySelectorAll('*').concat([html]).find((x) => x.id === id) || null,
    createElement: (t) => makeEl(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener: (t, fn) => { if (!docLs.has(t)) docLs.set(t, new Set()); docLs.get(t).add(fn); },
    removeEventListener: (t, fn) => docLs.get(t)?.delete(fn),
    dispatch: (t, ev) => { for (const fn of [...(docLs.get(t) || [])]) fn({ type: t, ...ev }); },
  };
  docRef = doc;
  class FakeMO {
    constructor(cb) { this.cb = cb; this.active = false; this.target = null; mos.push(this); }
    observe(t) { this.target = t; this.active = true; }
    disconnect() { this.active = false; }
    takeRecords() { return []; }
    emit(recs) { if (this.active) this.cb(recs); }
  }
  let invalidateLayoutCalls = 0;
  const caretQueueCalls = [];
  const win = {
    document: doc, location: { pathname: '/c/11111111-1111-1111-1111-111111111111' }, navigator: { language: 'zh-CN' },
    performance: { now: () => nowMs },
    HTMLCanvasElement: function () {},
    MutationObserver: FakeMO,
    requestAnimationFrame: (fn) => { const id = rafSeq++; rafs.set(id, fn); return id; },
    cancelAnimationFrame: (id) => rafs.delete(id),
    setTimeout: (fn, ms) => { const id = timerSeq++; timers.set(id, { fn, due: nowMs + (ms || 0) }); return id; },
    clearTimeout: (id) => timers.delete(id),
    setInterval: () => 0, clearInterval: () => {},
    addEventListener: (t, fn) => { if (!winLs.has(t)) winLs.set(t, new Set()); winLs.get(t).add(fn); },
    removeEventListener: (t, fn) => winLs.get(t)?.delete(fn),
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', position: 'relative' }),
    __agPrismStreamChoreography: scMod,
    __agPrismHostEnhancer: enhancerMod,
    __agPrismSmoothCaret: {
      createSmoothCaretController: () => ({
        queue(isTyping, force, focusIn, scroll) { caretQueueCalls.push({ isTyping, force, focusIn, scroll }); },
        invalidateSelection() {},
        invalidateLayout() { invalidateLayoutCalls += 1; },
        measureSnapshot() { return null; },
        applyMutations() {}, sync() {}, bumpMetricsEpoch() {}, teardown() {},
      }),
    },
    Set, Map, WeakMap, WeakSet, Array, Object, Number, Math, String, Boolean, RegExp, Date, JSON, Promise, Error,
  };
  win.window = win; win.globalThis = win;
  const flushRafs = () => {
    for (let k = 0; k < 4 && rafs.size; k++) {
      nowMs += 16;
      const q = [...rafs.entries()]; rafs.clear();
      for (const [, fn] of q) fn(nowMs);
    }
  };
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    vm.runInNewContext(uiSrc, win);
    win.__agCsUiMain({ ...cdp.DEFAULT_CONFIG, mascot: 'off', performanceMode: 'balanced', smoothCaret: true });
    flushRafs();
    assert.equal(ov1.gutter.getAttribute('data-ag-cs-overview-shell'), '1', 'Initial overview gutter stamped');
    assert.equal(ov1.gutter.getAttribute('data-ag-overview-running'), '1', 'Initial overview receives running horizon glow');
    assert.equal(ov1.subNode.getAttribute('data-ag-sub-running'), '1', 'Initial subagent row receives running glow');

    // 1) #1755: Simulate closing Overview panel (remove) and reopening (new gutter/panel/subagent-node appended)
    const rootMo = mos.find((m) => m.active && m.target === html);
    assert.ok(rootMo, 'root MO active');
    body.removeChild(ov1.gutter);
    rootMo.emit([{ type: 'childList', target: body, addedNodes: [], removedNodes: [ov1.gutter] }]);
    flushRafs();
    const ov2 = buildOverviewSubtree();
    body.appendChild(ov2.gutter);
    rootMo.emit([{ type: 'childList', target: body, addedNodes: [ov2.gutter], removedNodes: [] }]);
    flushRafs();
    assert.equal(ov2.gutter.getAttribute('data-ag-cs-overview-shell'), '1', 'Reopened overview gutter must immediately regain overview-shell');
    assert.equal(ov2.gutter.getAttribute('data-ag-overview-running'), '1', 'Reopened overview gutter must immediately regain data-ag-overview-running="1" without switching conversation');
    assert.equal(ov2.subNode.getAttribute('data-ag-sub-running'), '1', 'Reopened subagent row must immediately regain data-ag-sub-running="1"');

    // 2) Ctrl+Enter keyup & cross-node selectionchange bypass caretTypingFrame and invoke invalidateLayout
    caretQueueCalls.length = 0;
    invalidateLayoutCalls = 0;
    selNode = line1;
    doc.dispatch('input', { target: ed, data: '\n' });
    assert.equal(caretQueueCalls.length, 1);
    selNode = line2;
    doc.dispatch('selectionchange', { target: doc });
    assert.equal(caretQueueCalls.length, 2, 'Cross-node selectionchange on newline must NOT be swallowed by caretTypingFrame');
    doc.dispatch('keyup', { target: ed, key: 'Enter', ctrlKey: true });
    assert.equal(caretQueueCalls.length, 3, 'Enter keyup must NOT be swallowed by caretTypingFrame');
    assert.ok(invalidateLayoutCalls >= 1, 'Enter keyup must invoke smoothCaretCtl.invalidateLayout()');

    // 3) applyRootAttrs idempotency (0 html.setAttribute writes on unchanged sync)
    flushRafs();
    htmlSetAttrCount = 0;
    win.__agPrism.sync();
    assert.equal(htmlSetAttrCount, 0, 'Unchanged sync must perform 0 root html.setAttribute writes (zero-FSL idempotency)');

    // 4) document.hidden pauses animations via data-ag-cs-doc-hidden + data-ag-cs-blur-p, while balanced win-blur stays live
    doc.hidden = true;
    doc.dispatch('visibilitychange', { target: doc });
    assert.equal(html.getAttribute('data-ag-cs-doc-hidden'), '1');
    assert.equal(html.getAttribute('data-ag-cs-blur-p'), '1');
    html.setAttribute('data-ag-cs-win-blur', '1');
    doc.hidden = false;
    doc.dispatch('visibilitychange', { target: doc });
    assert.equal(html.hasAttribute('data-ag-cs-doc-hidden'), false);
    assert.equal(html.hasAttribute('data-ag-cs-blur-p'), false, 'Balanced win-blur when visible must NOT keep data-ag-cs-blur-p="1" (dual-monitor live indicators)');

    win.__agPrism.destroy();
  } finally {
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }
});

test('#1790 overview-panel floating geometry guard: zero position:relative clobber on overview/drawer/toast, compact auto-height + max-height clearance, static .agy-overlay containment, and frosted-glass preservation', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const vaSrc = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'visual-accents.js'), 'utf8');
  const cssFlatten = require('../src/compiler/css-flatten.cjs');
  const cssPack = require('../src/compiler/css-pack.cjs');
  const flat = cssPack.minifyCss(cssFlatten.flattenNestedCss(cssPack.minifyCss(css)));

  // 1) Parse flattened top-level rules and verify NO rule matching overview-shell / animate-overview-panel / aux-drawer-popup / agy-toast / toast-root forces position:relative
  const offending = [];
  for (const m of flat.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
    const sel = m[1];
    const body = m[2];
    if (/(?:^|;)\s*position\s*:\s*relative\b/.test(body)) {
      if (/(?:data-ag-cs-overview-shell|animate-overview-panel|aux-drawer-popup|agy-toast|toast-root)/.test(sel) && !/::(?:before|after)/.test(sel)) {
        offending.push(`${sel}{${body}}`);
      }
    }
  }
  assert.deepEqual(offending, [], `Overview/drawer/toast must NEVER be forced to position:relative (breaks native absolute floating & stretches/squishes layout): ${offending.join(' | ')}`);

  // 2) Static Base UI popups (.agy-overlay without .absolute/.fixed) still get position:relative for ::before frosted glass & prism rim
  assert.ok(
    css.includes('& .agy-overlay:not([data-hover-card-popup]):not(.absolute):not(.fixed){position:relative}'),
    'Static Base UI popups (.agy-overlay without .absolute/.fixed) must retain position:relative for ::before frosted glass'
  );

  // 3) Overview shell enforces compact auto-height, align-self:flex-start, and max-height clearance above bottom-right pill
  const ovShellLine = css.split('\n').find((l) => l.includes('& [data-ag-cs-overview-shell="1"]{')) || '';
  assert.ok(ovShellLine.includes('height:auto!important;bottom:auto!important;align-self:flex-start!important;max-height:calc(100% - 54px)!important;'), 'overview-shell must lock auto-height, align-self:flex-start, and bottom clearance max-height');

  // 4) .agy-sheet .rounded-xl.bg-card must exclude overview shell in both style.css and visual-accents.js so frosted-glass ::before is not painted over
  assert.ok(css.includes('.agy-sheet .rounded-xl.bg-card:not([data-ag-cs-overview-shell="1"]):not(.animate-overview-panel)'), 'style.css .rounded-xl.bg-card must exclude overview shell');
  assert.ok(vaSrc.includes('.agy-sheet .rounded-xl.bg-card:not([data-ag-cs-overview-shell="1"]):not(.animate-overview-panel)'), 'visual-accents.js .rounded-xl.bg-card must exclude overview shell');
});

test('voice recording button and voice-live-pill preserve red active surface and contrast against light themes', () => {
  const css = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const cssFlatten = require('../src/compiler/css-flatten.cjs');
  const cssPack = require('../src/compiler/css-pack.cjs');
  const flat = cssPack.minifyCss(cssFlatten.flattenNestedCss(cssPack.minifyCss(css)));

  const flattenedRules = [];
  for (const m of flat.matchAll(/([^{}@]+)\{([^{}]+)\}/g)) {
    flattenedRules.push({ sel: m[1], body: m[2] });
  }

  // 1) Any rule clearing background to 0 0 / transparent or hover-wash on record-tooltip / voice-live-pill must exclude .bg-red-500 & .bg-red-600
  const unsafeBgOverrides = flattenedRules.filter(
    ({ sel, body }) =>
      /(?:input-send-button-record-tooltip|voice-live-pill)/.test(sel) &&
      /background(?:-color)?\s*:\s*(?:0\s+0|transparent|var\(--ag-cs-hover-wash\))/.test(body) &&
      !(sel.includes(':not(.bg-red-500,.bg-red-600)') || (sel.includes(':not(.bg-red-500)') && sel.includes(':not(.bg-red-600)')))
  );
  assert.deepEqual(
    unsafeBgOverrides,
    [],
    `Idle transparent/hover-wash rules on voice buttons must exclude .bg-red-500 and .bg-red-600: ${JSON.stringify(unsafeBgOverrides)}`
  );

  // 2) Active voice-live-pill unlocks width:auto and protects its 2nd child slot from forced 28px lock
  assert.ok(
    flat.includes('[data-testid="voice-live-pill"].bg-red-600{width:auto!important}'),
    'Active voice-live-pill must unlock width:auto'
  );
  assert.ok(
    flat.includes('[data-testid="voice-live-pill"]:not(.bg-red-600)>span:nth-child(2)'),
    'voice-live-pill 28px child lock must apply only when idle (not .bg-red-600)'
  );
});
