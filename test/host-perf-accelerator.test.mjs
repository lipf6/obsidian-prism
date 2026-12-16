// Ch26 hostPerf 加速通道、visual-accents 动态暴瘦与 style.css 跨通道迁移综合回归单测
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const hostPerf = require(path.join(ROOT, 'src', 'runtime', 'host-perf-accelerator.js'));
const visualAccents = require(path.join(ROOT, 'src', 'runtime', 'visual-accents.js'));

function createMockHostDom() {
  const observerRecords = { ioOpts: null, ioCalls: 0, ioUnobserved: [], ioDisconnected: false, moInstances: [] };

  function makeEl(tagName) {
    const attrs = new Map();
    const children = [];
    const el = {
      nodeType: 1,
      tagName: String(tagName || 'div').toUpperCase(),
      id: '',
      className: '',
      textContent: '',
      parentNode: null,
      parentElement: null,
      children,
      childNodes: children,
      isConnected: true,
      style: { setProperty() {}, removeProperty() {} },
      classList: {
        contains: (cls) => String(el.className || '').split(/\s+/).filter(Boolean).includes(cls),
      },
      setAttribute(k, v) {
        const val = String(v);
        attrs.set(k, val);
        if (k === 'id') el.id = val;
        if (k === 'class') el.className = val;
      },
      getAttribute(k) {
        return attrs.has(k) ? attrs.get(k) : null;
      },
      hasAttribute(k) {
        return attrs.has(k);
      },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'id') el.id = '';
        if (k === 'class') el.className = '';
      },
      appendChild(child) {
        if (!child) return child;
        if (child.parentNode && typeof child.remove === 'function') child.remove();
        child.parentNode = el;
        child.parentElement = el;
        child.isConnected = el.isConnected;
        children.push(child);
        return child;
      },
      remove() {
        el.isConnected = false;
        if (el.parentNode) {
          const i = el.parentNode.children.indexOf(el);
          if (i >= 0) el.parentNode.children.splice(i, 1);
          el.parentNode = null;
          el.parentElement = null;
        }
      },
      querySelector(sel) {
        return queryAll(el, sel)[0] || null;
      },
      querySelectorAll(sel) {
        return queryAll(el, sel);
      },
    };
    return el;
  }

  function matchesToken(el, raw) {
    const tok = raw.trim();
    if (!tok) return false;
    if (tok.startsWith('#')) return el.id === tok.slice(1);
    if (tok.startsWith('.')) return el.classList.contains(tok.slice(1));
    const mAttr = tok.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
    if (mAttr) {
      const [, attr, val] = mAttr;
      const actual = el.getAttribute(attr);
      if (actual === null) return false;
      return val === undefined ? true : actual === val;
    }
    return false;
  }

  function queryAll(rootNode, selector) {
    const out = [];
    const tokens = String(selector || '').split(',').map((s) => s.trim()).filter(Boolean);
    const walk = (cur) => {
      for (const ch of cur.children) {
        for (const tok of tokens) {
          if (matchesToken(ch, tok)) {
            if (!out.includes(ch)) out.push(ch);
            break;
          }
        }
        walk(ch);
      }
    };
    walk(rootNode);
    return out;
  }

  const html = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body');
  html.setAttribute('data-ag-cs-style', '1');
  html.appendChild(head);
  html.appendChild(body);

  class MockIntersectionObserver {
    constructor(cb, opts) {
      this.cb = cb;
      observerRecords.ioOpts = opts;
      this.targets = new Set();
    }
    observe(el) {
      observerRecords.ioCalls += 1;
      this.targets.add(el);
    }
    unobserve(el) {
      observerRecords.ioUnobserved.push(el);
      this.targets.delete(el);
    }
    disconnect() {
      observerRecords.ioDisconnected = true;
      this.targets.clear();
    }
    trigger(entries) {
      this.cb(entries);
    }
  }

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.target = null;
      this.opts = null;
      this.disconnected = false;
      observerRecords.moInstances.push(this);
    }
    observe(target, opts) {
      this.target = target;
      this.opts = opts;
    }
    disconnect() {
      this.disconnected = true;
    }
    trigger(records = []) {
      this.cb(records);
    }
  }

  const doc = {
    readyState: 'complete',
    title: 'Antigravity',
    documentElement: html,
    head,
    body,
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => queryAll(html, '#' + id)[0] || null,
    querySelector: (sel) => queryAll(html, sel)[0] || null,
    querySelectorAll: (sel) => queryAll(html, sel),
  };

  return { doc, html, head, body, makeEl, MockIntersectionObserver, MockMutationObserver, observerRecords };
}

test('Ch26 hostPerf schema, channel budget, strict 0 B off-state, and Law 2 file limits', () => {
  assert.equal(cdp.DEFAULT_CONFIG.hostPerf, 'on');
  assert.equal(cdp.shouldEnableHostPerf({ ...cdp.DEFAULT_CONFIG, hostPerf: 'on' }), true);
  assert.equal(cdp.shouldEnableHostPerf({ ...cdp.DEFAULT_CONFIG, hostPerf: 'off' }), false);
  assert.equal(cdp.shouldEnableHostPerf({ ...cdp.DEFAULT_CONFIG, hostPerf: false }), false);

  const offExpr = cdp.buildHostPerfChannel({ ...cdp.DEFAULT_CONFIG, hostPerf: 'off' }, { noDiskCache: true });
  assert.equal(offExpr, '', 'Ch26 hostPerf=off must compile strictly 0 B');

  const onExpr = cdp.buildHostPerfChannel(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  const onBytes = Buffer.byteLength(onExpr, 'utf8');
  assert.ok(onBytes > 0 && onBytes <= 32768, `Ch26 compiled payload (${onBytes} B) must be <= 32,768 B`);
  assert.doesNotThrow(() => new vm.Script(onExpr));
  assert.equal(onExpr.includes(':has('), false);
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(onExpr), false);

  const report = cdp.getChannelBudgetReport(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  const ch26Entry = report.channels.find((c) => c.id === 'hostPerf');
  assert.ok(ch26Entry && ch26Entry.channelNumber === 26 && ch26Entry.enabled === true && ch26Entry.withinBudget === true);

  const srcPath = path.join(ROOT, 'src', 'runtime', 'host-perf-accelerator.js');
  const srcText = fs.readFileSync(srcPath, 'utf8');
  assert.equal(srcText.charCodeAt(0) === 0xfeff, false, 'host-perf-accelerator.js must have 0 BOM');
  assert.equal(srcText.includes('\r\n'), false, 'host-perf-accelerator.js must use LF line endings');
  assert.ok(srcText.split('\n').length <= 500, 'host-perf-accelerator.js must remain <= 500 lines');
  assert.ok(Buffer.byteLength(srcText, 'utf8') <= 24576, 'host-perf-accelerator.js must remain <= 24 KB');
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(srcText), false);
  assert.equal(srcText.includes(':has('), false);
});

test('Ch26 hostPerf enforces 300Hz safety redlines (0 contain:paint/strict, 0 content-visibility:auto)', () => {
  const css = hostPerf.HOST_PERF_CSS;
  assert.equal(/[^\x00-\x7F]/.test(css), false, 'Ch26 CSS must be 100% ASCII');
  assert.equal(css.includes(':has('), false);
  assert.equal(/contain\s*:\s*(?:paint|strict)/i.test(css), false, 'Ch26 must never use contain:paint or contain:strict');
  assert.equal(/content-visibility\s*:/i.test(css), false, 'Ch26 must never use content-visibility:auto');
  assert.equal(/backdrop-filter/i.test(css), false);
  assert.equal(/steps\s*\(/i.test(css), false);
  assert.ok(css.includes('contain:layout style'), 'Sidebar/history rows must use safe contain:layout style');
  assert.ok(css.includes('animation-play-state:paused!important'));
});

test('Ch26 IO (rootMargin 120px) pauses offscreen animations while exempting running indicators & active inputs', () => {
  const { doc, html, body, makeEl, MockIntersectionObserver, MockMutationObserver, observerRecords } = createMockHostDom();
  const win = {
    document: doc,
    IntersectionObserver: MockIntersectionObserver,
    MutationObserver: MockMutationObserver,
    setTimeout,
    clearTimeout,
  };

  const normalSpin = makeEl('div'); normalSpin.className = 'animate-spin';
  const normalShimmer = makeEl('span'); normalShimmer.className = 'shimmer-text-mask';

  const runRow = makeEl('div'); runRow.setAttribute('data-ag-cs-row-running', '1');
  const runRowDot = makeEl('span'); runRowDot.setAttribute('data-agent-state-dot', '1');
  runRow.appendChild(runRowDot);

  const subRow = makeEl('div'); subRow.setAttribute('data-ag-sub-running', '1');
  const subDot = makeEl('span'); subDot.setAttribute('data-agent-state-dot', '1');
  subRow.appendChild(subDot);

  const ovBox = makeEl('div'); ovBox.setAttribute('data-ag-overview-running', '1');
  const ovSpin = makeEl('div'); ovSpin.className = 'animate-spin';
  ovBox.appendChild(ovSpin);

  const glidePill = makeEl('div'); glidePill.className = 'ag-cs-sidebar-glide-pill'; glidePill.setAttribute('data-ag-cs-glide-running', '1');
  const glidePulse = makeEl('div'); glidePulse.className = 'animate-pulse';
  glidePill.appendChild(glidePulse);

  const hostSpinner = makeEl('div'); hostSpinner.setAttribute('data-testid', 'status-loading-spinner');
  const hostDot = makeEl('span'); hostDot.setAttribute('data-agent-state-dot', '1');
  hostSpinner.appendChild(hostDot);

  const cancelBtn = makeEl('button'); cancelBtn.setAttribute('data-testid', 'input-cancel-button');
  const cancelSpin = makeEl('span'); cancelSpin.className = 'animate-spin';
  cancelBtn.appendChild(cancelSpin);

  const composer = makeEl('div'); composer.setAttribute('data-testid', 'composer-input');
  const composerShimmer = makeEl('span'); composerShimmer.className = 'shimmer-text-track';
  composer.appendChild(composerShimmer);

  const textArea = makeEl('textarea');
  const textAreaBounce = makeEl('span'); textAreaBounce.className = 'animate-bounce';
  textArea.appendChild(textAreaBounce);

  for (const node of [normalSpin, normalShimmer, runRow, subRow, ovBox, glidePill, hostSpinner, cancelBtn, composer, textArea]) {
    body.appendChild(node);
  }

  const ctrl = hostPerf.mountHostPerfAccelerator({ doc, root: win, config: cdp.DEFAULT_CONFIG });
  assert.deepEqual(observerRecords.ioOpts, { rootMargin: '120px 0px', threshold: 0 });
  assert.ok(doc.getElementById(hostPerf.STYLE_ID), 'Must inject host-perf style tag');
  assert.equal(html.getAttribute('data-ag-cs-host-perf'), '1');

  const statusBefore = ctrl.getStatus();
  assert.equal(statusBefore.observedCount, 10);

  // Simulate everything leaving viewport
  ctrl._onIntersect([
    { target: normalSpin, isIntersecting: false },
    { target: normalShimmer, isIntersecting: false },
    { target: runRowDot, isIntersecting: false },
    { target: subDot, isIntersecting: false },
    { target: ovSpin, isIntersecting: false },
    { target: glidePulse, isIntersecting: false },
    { target: hostDot, isIntersecting: false },
    { target: cancelSpin, isIntersecting: false },
    { target: composerShimmer, isIntersecting: false },
    { target: textAreaBounce, isIntersecting: false },
  ]);

  assert.equal(normalSpin.getAttribute('data-ag-hp-offscreen'), '1');
  assert.equal(normalShimmer.getAttribute('data-ag-hp-offscreen'), '1');
  assert.equal(ctrl.getStatus().offscreenCount, 2);

  for (const exemptNode of [runRowDot, subDot, ovSpin, glidePulse, hostDot, cancelSpin, composerShimmer, textAreaBounce]) {
    assert.equal(exemptNode.getAttribute('data-ag-hp-offscreen'), null, 'Exempt node must never be paused');
  }

  // Simulate normalSpin scrolling back into view
  ctrl._onIntersect([{ target: normalSpin, isIntersecting: true }]);
  assert.equal(normalSpin.getAttribute('data-ag-hp-offscreen'), null);
  assert.equal(ctrl.getStatus().offscreenCount, 1);

  ctrl.destroy();
});

test('Ch26 streaming history turn offload marks earlier turns (except last 2 & active), cleans on stream end & destroy', () => {
  const { doc, html, body, makeEl, MockIntersectionObserver, MockMutationObserver } = createMockHostDom();
  const win = {
    document: doc,
    IntersectionObserver: MockIntersectionObserver,
    MutationObserver: MockMutationObserver,
    setTimeout,
    clearTimeout,
  };

  const convView = makeEl('div');
  convView.setAttribute('data-testid', 'conversation-view');
  const turns = Array.from({ length: 5 }, (_, i) => {
    const t = makeEl('div');
    t.setAttribute('data-turn-idx', String(i));
    convView.appendChild(t);
    return t;
  });
  body.appendChild(convView);

  html.setAttribute('data-ag-cs-stream-active', '1');
  const ctrl = hostPerf.mountHostPerfAccelerator({ doc, root: win, config: cdp.DEFAULT_CONFIG });

  assert.equal(html.getAttribute('data-ag-hp-streaming'), '1');
  assert.equal(ctrl.getStatus().streamingActive, true);
  assert.equal(ctrl.getStatus().histTurnsCount, 3);
  assert.equal(turns[0].getAttribute('data-ag-hp-hist'), '1');
  assert.equal(turns[1].getAttribute('data-ag-hp-hist'), '1');
  assert.equal(turns[2].getAttribute('data-ag-hp-hist'), '1');
  assert.equal(turns[3].getAttribute('data-ag-hp-hist'), null, 'Second-to-last turn must stay un-offloaded');
  assert.equal(turns[4].getAttribute('data-ag-hp-hist'), null, 'Latest active turn must stay un-offloaded');

  // Stream finishes -> clear history attributes
  html.removeAttribute('data-ag-cs-stream-active');
  ctrl.scanNow();
  assert.equal(html.getAttribute('data-ag-hp-streaming'), null);
  assert.equal(ctrl.getStatus().streamingActive, false);
  assert.equal(ctrl.getStatus().histTurnsCount, 0);
  for (const t of turns) {
    assert.equal(t.getAttribute('data-ag-hp-hist'), null);
  }

  // Re-enable stream, then test destroy zero-residue
  html.setAttribute('data-ag-cs-stream-active', '1');
  ctrl.scanNow();
  assert.equal(ctrl.getStatus().histTurnsCount, 3);

  ctrl.destroy();
  const dbg = ctrl.getDebugState();
  assert.equal(dbg.destroyed, true);
  assert.equal(dbg.hasIo, false);
  assert.equal(dbg.hasRootMo, false);
  assert.equal(dbg.hasViewMo, false);
  assert.equal(doc.getElementById(hostPerf.STYLE_ID), null);
  assert.equal(html.getAttribute('data-ag-cs-host-perf'), null);
  assert.equal(html.getAttribute('data-ag-hp-streaming'), null);
  for (const t of turns) {
    assert.equal(t.getAttribute('data-ag-hp-hist'), null);
  }
});

test('Ch26 compiled mount + HOST_PERF_REMOVE_EXPRESSION executes cleanly with zero residue', () => {
  const { doc, html, body, makeEl, MockIntersectionObserver, MockMutationObserver } = createMockHostDom();
  const spin = makeEl('div'); spin.className = 'animate-spin';
  body.appendChild(spin);

  const sandbox = {
    window: null,
    document: doc,
    setTimeout,
    clearTimeout,
    IntersectionObserver: MockIntersectionObserver,
    MutationObserver: MockMutationObserver,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);

  const expr = cdp.buildHostPerfChannel(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  const mounted = vm.runInContext(expr, ctx);
  assert.equal(mounted.ok, true);
  assert.equal(mounted.status, 'mounted');
  assert.ok(doc.getElementById('ag-prism-host-perf-css'));
  assert.equal(html.getAttribute('data-ag-cs-host-perf'), '1');
  assert.ok(sandbox.__agPrismHostPerf);

  const removed = vm.runInContext(cdp.HOST_PERF_REMOVE_EXPRESSION, ctx);
  assert.equal(removed.ok, true);
  assert.equal(removed.status, 'off');
  assert.equal(doc.getElementById('ag-prism-host-perf-css'), null);
  assert.equal(html.getAttribute('data-ag-cs-host-perf'), null);
  assert.equal(sandbox.__agPrismHostPerf, undefined);
});

test('visual-accents dynamic slimming shrinks active CSS > 70% (<= 12,288 B) and reacts live to theme/accent switches', () => {
  const fullCss = visualAccents.buildVisualAccentsCss();
  const fullBytes = Buffer.byteLength(fullCss, 'utf8');
  assert.ok(fullBytes > 40000, `Expected full backward-compat CSS >= 40KB, got ${fullBytes} B`);

  const cases = [
    { theme: 'dark', palette: 'obsidian', accent: 'follow', bubbleStyle: 'prism', permTone: 'off' },
    { theme: 'dark', palette: 'obsidian', accent: 'cobalt', bubbleStyle: 'prism', permTone: 'off' },
    { theme: 'light', palette: 'obsidian', lightPreset: 'crystal', accent: 'follow', bubbleStyle: 'aura', permTone: 'off' },
    { theme: 'dark', palette: 'obsidian', accent: 'follow', bubbleStyle: 'prism', permTone: 'duotone' },
  ];
  for (const opt of cases) {
    const css = visualAccents.buildVisualAccentsCss(opt);
    const bytes = Buffer.byteLength(css, 'utf8');
    assert.ok(bytes <= 12288, `Active CSS (${bytes} B) for ${JSON.stringify(opt)} must be <= 12,288 B (>70% reduction vs ${fullBytes} B)`);
    assert.equal(/[^\x00-\x7F]/.test(css), false);
    assert.equal(css.includes(':has('), false);
  }

  const { doc, html, MockMutationObserver, observerRecords } = createMockHostDom();
  html.setAttribute('data-ag-cs-theme', 'dark');
  html.setAttribute('data-ag-cs-palette', 'obsidian');
  html.setAttribute('data-ag-cs-accent', 'follow');
  const win = { document: doc, MutationObserver: MockMutationObserver, setTimeout, clearTimeout };

  const ctrl = visualAccents.mountVisualAccents({
    doc,
    root: win,
    config: { userBubbleStyle: 'prism', permissionIconTone: 'off', accentTone: 'follow' },
  });
  const styleEl = doc.getElementById(visualAccents.STYLE_ID);
  assert.ok(styleEl);
  const darkCss = styleEl.textContent;
  assert.ok(Buffer.byteLength(darkCss, 'utf8') <= 12288);
  assert.ok(darkCss.includes('--ag-prism-va-prism-fill'));
  assert.equal(darkCss.includes('[data-ag-cs-theme="light"]'), false, 'Dark obsidian follow mode must not emit light blocks');

  // Switch theme to light -> root MO triggers re-emit with light palette
  html.setAttribute('data-ag-cs-theme', 'light');
  observerRecords.moInstances.forEach((m) => m.trigger());
  const lightCss = styleEl.textContent;
  assert.notEqual(lightCss, darkCss);
  assert.ok(lightCss.includes('[data-ag-cs-theme="light"]'));
  assert.ok(Buffer.byteLength(lightCss, 'utf8') <= 12288);

  ctrl.destroy();
});

test('style.css & migrated channels (Ch1/Ch5/Ch9/Ch12) maintain reduced budgets & rule integrity', () => {
  const styleCss = fs.readFileSync(path.join(ROOT, 'style.css'), 'utf8');
  const styleBytes = Buffer.byteLength(styleCss, 'utf8');
  assert.ok(styleBytes < 202000, `Migrated style.css (${styleBytes} B) should be < 202,000 B (down from 204,509 B)`);
  assert.equal(styleCss.includes('.ag-cs-home-stats{'), false);
  assert.equal(styleCss.includes('.ag-prism-thought-pending-hint:not([hidden]){'), false);
  assert.equal(styleCss.includes('& .ag-cs-update-badge{'), false);
  assert.ok(styleCss.includes('.ag-cs-home-stat[data-skeleton] .ag-cs-home-stat-value{'), 'w6-css-turbo-perf locked skeleton pulse rule must remain in style.css');

  const homeStudioText = fs.readFileSync(path.join(ROOT, 'home-studio-panel.js'), 'utf8');
  const homeStudioModelsChartText = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'home-studio-models-chart.js'), 'utf8');
  assert.ok(Buffer.byteLength(homeStudioText, 'utf8') <= 63268);
  assert.ok((homeStudioText + '\n' + homeStudioModelsChartText).includes('.ag-cs-home-stats{'));

  const settingsPanelText = fs.readFileSync(path.join(ROOT, 'settings-panel.js'), 'utf8');
  assert.ok(Buffer.byteLength(settingsPanelText, 'utf8') <= 8192);
  assert.equal(settingsPanelText.includes('.ag-cs-update-badge{'), false);
  assert.ok(settingsPanelText.includes('ag-prism-settings-bridge-css'));
  assert.ok(settingsPanelText.includes('ag-prism-open-dock'));

  const thoughtText = fs.readFileSync(path.join(ROOT, 'vendor', 'thought-translator', 'thought-client.js'), 'utf8');
  assert.ok(Buffer.byteLength(thoughtText, 'utf8') <= 172032);
  assert.ok(thoughtText.includes('ag-prism-thought-css'));

  const ch1Expr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, homePanelMode: 'studio', thoughtTranslate: 'ai' }, { noDiskCache: true });
  const ch1Bytes = Buffer.byteLength(ch1Expr, 'utf8');
  assert.ok(ch1Bytes <= 450000, `Ch1 runtime bundle (${ch1Bytes} B) must stay <= 450,000 B`);

  const rep = cdp.getChannelBudgetReport(
    { ...cdp.DEFAULT_CONFIG, thoughtTranslate: 'ai', homeLayout: 'studio', userBubbleStyle: 'prism', permissionIconTone: 'duotone' },
    { noDiskCache: true }
  );
  for (const ch of rep.channels) {
    assert.equal(ch.withinBudget, true, `Channel ${ch.id} (${ch.bytes} B) exceeded budget (${ch.budgetBytes} B)`);
  }
});

test('Ch26 resolves nested autoscroll-viewport turns, excludes composer/running turns, and CSS pauses non-exempt hist anims', () => {
  const { doc, html, body, makeEl, MockIntersectionObserver, MockMutationObserver } = createMockHostDom();
  const win = {
    document: doc,
    IntersectionObserver: MockIntersectionObserver,
    MutationObserver: MockMutationObserver,
    setTimeout,
    clearTimeout,
  };

  const convView = makeEl('section');
  convView.setAttribute('data-testid', 'conversation-view');
  const viewport = makeEl('div');
  viewport.setAttribute('data-testid', 'autoscroll-viewport');
  const loadOlderBtn = makeEl('button');
  loadOlderBtn.setAttribute('data-testid', 'load-older-messages-button');
  const turnsInner = makeEl('div');
  turnsInner.className = 'mx-auto w-full';

  const msg0 = makeEl('div'); msg0.setAttribute('data-testid', 'user-message');
  const msg1 = makeEl('div'); msg1.setAttribute('data-testid', 'assistant-message');
  const msg1Pulse = makeEl('span'); msg1Pulse.className = 'animate-pulse'; msg1.appendChild(msg1Pulse);
  const msg2Running = makeEl('div'); msg2Running.setAttribute('data-testid', 'assistant-message');
  const taskRunBadge = makeEl('div'); taskRunBadge.setAttribute('data-testid', 'status-task-running');
  msg2Running.appendChild(taskRunBadge);
  const msg3 = makeEl('div'); msg3.setAttribute('data-testid', 'user-message');
  const msg4 = makeEl('div'); msg4.setAttribute('data-testid', 'assistant-message');
  for (const m of [msg0, msg1, msg2Running, msg3, msg4]) turnsInner.appendChild(m);

  viewport.appendChild(loadOlderBtn);
  viewport.appendChild(turnsInner);

  const composer = makeEl('div');
  composer.className = 'surface-composer-card';
  const composerShimmer = makeEl('span'); composerShimmer.className = 'shimmer-text-track';
  composer.appendChild(composerShimmer);

  convView.appendChild(viewport);
  convView.appendChild(composer);
  body.appendChild(convView);

  html.setAttribute('data-ag-cs-stream-active', '1');
  const ctrl = hostPerf.mountHostPerfAccelerator({ doc, root: win, config: cdp.DEFAULT_CONFIG });

  const resolved = hostPerf.resolveTurnContainerAndTurns(doc);
  assert.equal(resolved.container, turnsInner);
  assert.deepEqual(resolved.turns, [msg0, msg1, msg2Running, msg3, msg4]);

  assert.equal(msg0.getAttribute('data-ag-hp-hist'), '1');
  assert.equal(msg1.getAttribute('data-ag-hp-hist'), '1');
  assert.equal(msg2Running.getAttribute('data-ag-hp-hist'), null, 'Hist turn with status-task-running must be exempted');
  assert.equal(msg3.getAttribute('data-ag-hp-hist'), null);
  assert.equal(msg4.getAttribute('data-ag-hp-hist'), null);
  assert.equal(composer.getAttribute('data-ag-hp-hist'), null, 'Composer card must never be treated as a history turn');
  assert.equal(ctrl.getStatus().histTurnsCount, 2);

  const css = hostPerf.HOST_PERF_CSS;
  assert.ok(
    css.includes('html[data-ag-cs-host-perf="1"][data-ag-hp-streaming="1"] [data-testid="conversation-view"] [data-ag-hp-hist="1"]') &&
      css.includes('animation-play-state:paused!important'),
    'Streaming CSS must pause non-exempt animations inside [data-ag-hp-hist="1"]'
  );
  for (const ex of [
    'data-ag-hp-active-turn="1"',
    'data-ag-cs-streaming-turn="1"',
    'data-ag-cs-row-running="1"',
    'data-ag-sub-running="1"',
    'data-ag-overview-running="1"',
    'data-ag-sp-running="1"',
    'status-task-running',
    'status-loading-spinner',
    'input-cancel-button',
  ]) {
    assert.ok(css.includes(ex), `HOST_PERF_CSS must exempt ${ex}`);
  }
  ctrl.destroy();
});

test('Ch26 bidirectional offscreen reconciliation & status-task-running via incremental DOM Bus without full doc rescan', () => {
  const { doc, body, makeEl, MockIntersectionObserver, MockMutationObserver } = createMockHostDom();
  let busHandler = null;
  const origQsa = doc.querySelectorAll;
  let fullAnimScanCount = 0;
  doc.querySelectorAll = (sel) => {
    if (sel === hostPerf.ANIM_SELECTOR) fullAnimScanCount += 1;
    return origQsa(sel);
  };
  const win = {
    document: doc,
    IntersectionObserver: MockIntersectionObserver,
    MutationObserver: MockMutationObserver,
    setTimeout,
    clearTimeout,
    __agPrismDomBus: {
      subscribe(_id, cb) {
        busHandler = cb;
        return () => { busHandler = null; };
      },
    },
  };

  const taskRow = makeEl('div');
  taskRow.setAttribute('data-testid', 'status-task-running');
  const taskSpin = makeEl('span');
  taskSpin.className = 'animate-spin';
  taskRow.appendChild(taskSpin);
  const plainSpin = makeEl('div');
  plainSpin.className = 'animate-pulse';
  body.appendChild(taskRow);
  body.appendChild(plainSpin);

  const ctrl = hostPerf.mountHostPerfAccelerator({ doc, root: win, config: cdp.DEFAULT_CONFIG });
  assert.equal(fullAnimScanCount, 1);
  assert.equal(typeof busHandler, 'function');

  ctrl._onIntersect([
    { target: taskSpin, isIntersecting: false },
    { target: plainSpin, isIntersecting: false },
  ]);
  assert.equal(taskSpin.getAttribute('data-ag-hp-offscreen'), null);
  assert.equal(plainSpin.getAttribute('data-ag-hp-offscreen'), '1');
  assert.equal(ctrl.getStatus().offscreenCount, 1);

  // Removing status-task-running incrementally reconciles offscreen pause without another full doc scan
  taskRow.removeAttribute('data-testid');
  busHandler([{ type: 'attributes', target: taskRow, attributeName: 'data-testid' }]);
  assert.equal(fullAnimScanCount, 1, 'Incremental attr update must NOT trigger full doc.querySelectorAll(ANIM_SELECTOR)');
  assert.equal(taskSpin.getAttribute('data-ag-hp-offscreen'), '1');
  assert.equal(ctrl.getStatus().offscreenCount, 2);

  // Re-adding status-task-running immediately lifts offscreen pause
  taskRow.setAttribute('data-testid', 'status-task-running');
  busHandler([{ type: 'attributes', target: taskRow, attributeName: 'data-testid' }]);
  assert.equal(taskSpin.getAttribute('data-ag-hp-offscreen'), null);
  assert.equal(ctrl.getStatus().offscreenCount, 1);

  ctrl.destroy();
});

test('Ch26 handles node remove/re-insert observedSet lifecycle, destroy->sync re-observation, stale IO guard & viewMo cleanup', () => {
  const { doc, html, body, makeEl, MockMutationObserver } = createMockHostDom();
  const ioInstances = [];
  class TrackingIO {
    constructor(cb, opts) {
      this.cb = cb;
      this.opts = opts;
      this.observed = [];
      this.unobserved = [];
      this.disconnected = false;
      ioInstances.push(this);
    }
    observe(el) { this.observed.push(el); }
    unobserve(el) { this.unobserved.push(el); }
    disconnect() { this.disconnected = true; }
    trigger(entries) { this.cb(entries); }
  }
  let busHandler = null;
  const win = {
    document: doc,
    IntersectionObserver: TrackingIO,
    MutationObserver: MockMutationObserver,
    setTimeout,
    clearTimeout,
    __agPrismDomBus: {
      subscribe(_id, cb) {
        busHandler = cb;
        return () => { busHandler = null; };
      },
    },
  };

  const convView = makeEl('div');
  convView.setAttribute('data-testid', 'conversation-view');
  for (let i = 0; i < 4; i += 1) {
    const t = makeEl('div');
    t.setAttribute('data-turn', String(i));
    convView.appendChild(t);
  }
  const reusableSpin = makeEl('span');
  reusableSpin.className = 'animate-spin';
  body.appendChild(convView);
  body.appendChild(reusableSpin);

  html.setAttribute('data-ag-cs-stream-active', '1');
  const ctrl = hostPerf.mountHostPerfAccelerator({ doc, root: win, config: cdp.DEFAULT_CONFIG });
  assert.equal(ioInstances.length, 1);
  assert.equal(ioInstances[0].observed.length, 1);
  assert.equal(ctrl.getDebugState().hasViewMo, true);
  assert.equal(ctrl.getDebugState().observedView, convView);

  // Remove node via DOM Bus then re-insert same node -> must unobserve and re-observe via observedSet.delete
  reusableSpin.remove();
  busHandler([{ type: 'childList', target: body, addedNodes: [], removedNodes: [reusableSpin] }]);
  assert.equal(ioInstances[0].unobserved.includes(reusableSpin), true);
  assert.equal(ctrl.getStatus().observedCount, 0);

  body.appendChild(reusableSpin);
  busHandler([{ type: 'childList', target: body, addedNodes: [reusableSpin], removedNodes: [] }]);
  assert.equal(ioInstances[0].observed.length, 2, 'Re-inserted node must be observed again on current IO');
  assert.equal(ctrl.getStatus().observedCount, 1);

  // Ending stream detaches & nulls viewMo; removing conversation-view during active stream also clears viewMo
  html.removeAttribute('data-ag-cs-stream-active');
  ctrl.scanNow();
  assert.equal(ctrl.getDebugState().hasViewMo, false);
  assert.equal(ctrl.getDebugState().observedView, null);

  html.setAttribute('data-ag-cs-stream-active', '1');
  ctrl.scanNow();
  assert.equal(ctrl.getDebugState().hasViewMo, true);
  convView.remove();
  ctrl.scanNow();
  assert.equal(ctrl.getDebugState().hasViewMo, false);
  assert.equal(ctrl.getDebugState().observedView, null);

  // Destroy then re-sync same controller instance -> creates fresh IO & ignores stale IO callbacks
  ctrl.destroy();
  assert.equal(ioInstances[0].disconnected, true);
  ctrl.sync(cdp.DEFAULT_CONFIG);
  assert.equal(ioInstances.length, 2);
  assert.equal(ioInstances[1].observed.includes(reusableSpin), true);

  ioInstances[0].trigger([{ target: reusableSpin, isIntersecting: false }]);
  assert.equal(reusableSpin.getAttribute('data-ag-hp-offscreen'), null, 'Stale IO instance must be ignored');
  ioInstances[1].trigger([{ target: reusableSpin, isIntersecting: false }]);
  assert.equal(reusableSpin.getAttribute('data-ag-hp-offscreen'), '1');

  ctrl.destroy();
});

test('Optimization 3: viewMo coalesces burst mutations per frame via rAF (and 16ms fallback) and cancels pending work on destroy/detach', () => {
  const { doc, html, body, makeEl, MockIntersectionObserver, MockMutationObserver, observerRecords } = createMockHostDom();
  const rafs = new Map();
  let nextRafId = 1;
  const cancelledRafs = [];
  let qsaConvCalls = 0;
  const origQsa = doc.querySelector.bind(doc);
  doc.querySelector = (sel) => {
    if (sel === '[data-testid="conversation-view"]') qsaConvCalls += 1;
    return origQsa(sel);
  };

  const win = {
    document: doc,
    IntersectionObserver: MockIntersectionObserver,
    MutationObserver: MockMutationObserver,
    requestAnimationFrame: (fn) => { const id = nextRafId++; rafs.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { cancelledRafs.push(id); rafs.delete(id); },
    setTimeout,
    clearTimeout,
  };

  const convView = makeEl('div');
  convView.setAttribute('data-testid', 'conversation-view');
  for (let i = 0; i < 4; i += 1) {
    const t = makeEl('div');
    t.setAttribute('data-turn-idx', String(i));
    convView.appendChild(t);
  }
  body.appendChild(convView);
  html.setAttribute('data-ag-cs-stream-active', '1');

  const ctrl = hostPerf.mountHostPerfAccelerator({ doc, root: win, config: cdp.DEFAULT_CONFIG });
  const viewMo = observerRecords.moInstances.find((m) => m.target === convView);
  assert.ok(viewMo, 'viewMo must observe streaming turn container');

  // Append a new streaming turn and trigger 20 synchronous viewMo bursts in 1 frame
  const newTurn = makeEl('div');
  newTurn.setAttribute('data-turn-idx', '4');
  convView.appendChild(newTurn);

  qsaConvCalls = 0;
  for (let i = 0; i < 20; i += 1) viewMo.trigger([{ type: 'childList', target: convView }]);
  assert.equal(qsaConvCalls, 0, 'Burst viewMo mutations must not scan turns synchronously');
  assert.equal(rafs.size, 1, '20 burst viewMo callbacks must coalesce into 1 rAF');

  // Flush the single queued rAF -> runs turn scan ONCE and updates history turns
  for (const [id, fn] of [...rafs.entries()]) { rafs.delete(id); fn(); }
  assert.equal(qsaConvCalls, 1, 'Coalesced rAF must scan turn container once');
  assert.equal(ctrl.getStatus().histTurnsCount, 3, 'Offloaded history turn count must reflect new turn after rAF');

  // Queue another viewMo burst then destroy() -> pending rAF is canceled cleanly & 0 post-destroy scans run
  viewMo.trigger([{ type: 'childList', target: convView }]);
  assert.equal(rafs.size, 1);
  ctrl.destroy();
  assert.equal(rafs.size, 0, 'destroy() must cancel pending viewMo rAF');
  assert.equal(cancelledRafs.length, 1);

  // Fallback without requestAnimationFrame uses setTimeout(..., 16) and cancels cleanly on destroy
  const timers = new Map();
  let nextTid = 1;
  const clearedTimers = [];
  const winNoRaf = {
    document: doc,
    IntersectionObserver: MockIntersectionObserver,
    MutationObserver: MockMutationObserver,
    setTimeout: (fn, ms) => { const id = nextTid++; timers.set(id, { fn, ms }); return id; },
    clearTimeout: (id) => { clearedTimers.push(id); timers.delete(id); },
  };
  const ctrl2 = hostPerf.mountHostPerfAccelerator({ doc, root: winNoRaf, config: cdp.DEFAULT_CONFIG });
  const viewMo2 = observerRecords.moInstances.at(-1);
  viewMo2.trigger([]);
  viewMo2.trigger([]);
  assert.equal(timers.size, 1, 'Without rAF, burst viewMo must coalesce onto 1 fallback timer');
  assert.equal([...timers.values()][0].ms, 16);
  ctrl2.destroy();
  assert.equal(timers.size, 0, 'destroy() must clear fallback viewMo timer');
  assert.ok(clearedTimers.length >= 1);
});

test('Wave 4 Slice 4-A: host-perf fast-paths connected lastTurnContainer & tracks data-ag-hp-hidden across all perf modes when doc.hidden=true', () => {
  const { doc, html, body, makeEl, MockIntersectionObserver, MockMutationObserver } = createMockHostDom();
  const docListeners = new Map();
  doc.hidden = false;
  doc.addEventListener = (t, fn) => { if (!docListeners.has(t)) docListeners.set(t, []); docListeners.get(t).push(fn); };
  doc.removeEventListener = (t, fn) => { const a = docListeners.get(t); if (a) docListeners.set(t, a.filter((f) => f !== fn)); };
  doc.dispatchEvent = (ev) => { for (const fn of [...(docListeners.get(ev.type) || [])]) fn(ev); };

  let busHandler = null;
  let convQueries = 0;
  const origQs = doc.querySelector.bind(doc);
  doc.querySelector = (sel) => {
    if (sel === '[data-testid="conversation-view"]') convQueries += 1;
    return origQs(sel);
  };

  const winListeners = new Map();
  const win = {
    document: doc,
    IntersectionObserver: MockIntersectionObserver,
    MutationObserver: MockMutationObserver,
    setTimeout,
    clearTimeout,
    addEventListener(t, fn) { if (!winListeners.has(t)) winListeners.set(t, []); winListeners.get(t).push(fn); },
    removeEventListener(t, fn) { const a = winListeners.get(t); if (a) winListeners.set(t, a.filter((f) => f !== fn)); },
    dispatchEvent(ev) { for (const fn of [...(winListeners.get(ev.type) || [])]) fn(ev); },
    __agPrismDomBus: {
      subscribe(_id, cb) { busHandler = cb; return () => { busHandler = null; }; },
    },
  };

  const convView = makeEl('section');
  convView.setAttribute('data-testid', 'conversation-view');
  const vp = makeEl('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  const turnsInner = makeEl('div');
  for (let i = 0; i < 4; i++) {
    const m = makeEl('div');
    m.setAttribute('data-testid', 'assistant-message');
    turnsInner.appendChild(m);
  }
  vp.appendChild(turnsInner);
  convView.appendChild(vp);
  body.appendChild(convView);

  const ctrl = hostPerf.mountHostPerfAccelerator({ doc, root: win, config: { hostPerf: 'on', performanceMode: 'balanced' } });
  try {
    // Verify HOST_PERF_CSS includes hidden animation pause rule while preserving balanced/quality foreground visuals
    assert.ok(hostPerf.HOST_PERF_CSS.includes('html[data-ag-cs-host-perf="1"][data-ag-hp-hidden="1"] :is('));
    assert.equal(html.getAttribute('data-ag-hp-hidden'), null);

    // Unfocused window while visible in balanced mode MUST NOT set data-ag-hp-hidden or data-ag-hp-blur
    win.dispatchEvent({ type: 'blur' });
    assert.equal(html.getAttribute('data-ag-hp-hidden'), null, 'Visible unfocused window must keep 300Hz animations');
    assert.equal(html.getAttribute('data-ag-hp-blur'), null, 'Balanced mode must keep visible unfocused animations');

    // Minimized / doc.hidden === true sets data-ag-hp-hidden="1" across ALL perf modes (balanced, quality, performance)
    for (const mode of ['balanced', 'quality', 'performance']) {
      ctrl.sync({ hostPerf: 'on', performanceMode: mode });
      doc.hidden = true;
      doc.dispatchEvent({ type: 'visibilitychange' });
      assert.equal(html.getAttribute('data-ag-hp-hidden'), '1', `doc.hidden=true must set data-ag-hp-hidden in ${mode} mode`);
      doc.hidden = false;
      doc.dispatchEvent({ type: 'visibilitychange' });
      assert.equal(html.getAttribute('data-ag-hp-hidden'), null, `doc.hidden=false must clear data-ag-hp-hidden in ${mode} mode`);
    }

    // Fast-path handleDomBusRecords reads elChildren(lastTurnContainer) without re-querying conversation-view or wrapper search
    convQueries = 0;
    const extraTurn = makeEl('div');
    extraTurn.setAttribute('data-testid', 'assistant-message');
    turnsInner.appendChild(extraTurn);
    busHandler([{ type: 'childList', target: turnsInner, addedNodes: [extraTurn], removedNodes: [] }]);
    assert.equal(convQueries, 0, 'Connected lastTurnContainer fast-path must skip full conversation-view wrapper search');

    // destroy() clears data-ag-hp-hidden cleanly
    doc.hidden = true;
    doc.dispatchEvent({ type: 'visibilitychange' });
    assert.equal(html.getAttribute('data-ag-hp-hidden'), '1');
  } finally {
    ctrl.destroy();
  }
  assert.equal(html.getAttribute('data-ag-hp-hidden'), null, 'destroy() must remove data-ag-hp-hidden');
});
