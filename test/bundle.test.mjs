import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cdp = require('../cdp.js');

test('buildInjectExpression and REMOVE_EXPRESSION compile cleanly and stay within budget (< 690 KiB)', () => {
  const injectExpr = cdp.buildInjectExpression();
  const removeExpr = cdp.REMOVE_EXPRESSION;
  const payloadBytes = Buffer.byteLength(injectExpr, 'utf8');
  assert.doesNotThrow(() => new vm.Script(injectExpr));
  assert.doesNotThrow(() => new vm.Script(removeExpr));
  assert.ok(payloadBytes < 690 * 1024, `Expected unified Prism payload < 690KB, got ${payloadBytes} bytes`);
  assert.ok(injectExpr.includes('ag-prism-css'));
  assert.ok(injectExpr.includes('ag-cs-home-panel'));
  assert.equal(injectExpr.includes('__agCsPerfAssets'), false);
  assert.equal(injectExpr.includes('__agCsEffortCore'), false);
  assert.ok(removeExpr.includes('window.__agPrism.destroy'));
  for (const token of [
    'data-ag-cs-scroll-bottom',
    'data-ag-cs-sb-fold',
    '__agPrismInlineDiffResolve',
    '__agPrismInlineDiff',
    '__agPrismInlineDiffFactory',
    'ag-prism-inline-diff-css',
    'data-pv-warn',
    'data-ag-inline-diff-open',
    'data-ag-inline-diff-host',
    'data-ag-sb-more-hidden',
    'data-ag-sb-more-item',
    'data-ag-scrolling',
    '.ag-cs-inline-diff-box',
    '.ag-cs-sb-more-wrap',
    '.ag-v2-habitat-prop',
  ]) {
    assert.ok(removeExpr.includes(token), `REMOVE_EXPRESSION must clean ${token}`);
  }
  assert.equal(removeExpr.includes('data-ag-perm-hosted'), false, 'REMOVE_EXPRESSION must drop obsolete data-ag-perm-hosted');
  assert.equal(removeExpr.includes('.ag-cs-perm-deck'), false, 'REMOVE_EXPRESSION must drop obsolete .ag-cs-perm-deck');
});

test('inject expression mounts cleanly without model-button or telemetry conflict, and REMOVE_EXPRESSION restores DOM', async () => {
  function makeNode(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const listeners = new Map();
    const children = [];
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const node = {
      tagName: tag.toUpperCase(),
      id: opts.id || '',
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = String(v); },
        getPropertyValue(k) { return this._props[k] || ''; },
        removeProperty(k) { delete this._props[k]; },
      },
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      get className() { return Array.from(classes).join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      children,
      parentElement: null,
      parentNode: null,
      isConnected: true,
      _text: opts.text || '',
      get textContent() {
        return children.length ? children.map((c) => c.textContent).join('') : this._text;
      },
      set textContent(v) {
        children.length = 0;
        this._text = String(v);
      },
      set innerHTML(html) {
        children.length = 0;
        this._html = html;
      },
      get innerHTML() { return this._html || ''; },
      get childElementCount() { return children.length; },
      get firstChild() { return children[0] || null; },
      get nextSibling() {
        if (!this.parentElement) return null;
        const idx = this.parentElement.children.indexOf(this);
        return idx >= 0 ? this.parentElement.children[idx + 1] || null : null;
      },
      get lastElementChild() { return children[children.length - 1] || null; },
      clientWidth: opts.clientWidth ?? 900,
      clientHeight: opts.clientHeight ?? 700,
      width: 0,
      height: 0,
      appendChild(ch) {
        ch.parentElement = this;
        ch.parentNode = this;
        children.push(ch);
        return ch;
      },
      insertBefore(ch, ref) {
        ch.parentElement = this;
        ch.parentNode = this;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, ch);
        else children.push(ch);
        return ch;
      },
      removeChild(ch) {
        const idx = children.indexOf(ch);
        if (idx >= 0) children.splice(idx, 1);
        ch.parentElement = null;
        ch.parentNode = null;
        return ch;
      },
      remove() {
        if (this.parentElement) this.parentElement.removeChild(this);
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') this.id = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      toggleAttribute(k, force) {
        const on = force === undefined ? !attrs.has(k) : Boolean(force);
        if (on) attrs.set(k, ''); else attrs.delete(k);
        return on;
      },
      addEventListener(ev, cb) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(cb);
      },
      removeEventListener(ev, cb) {
        const arr = listeners.get(ev);
        if (!arr) return;
        const idx = arr.indexOf(cb);
        if (idx >= 0) arr.splice(idx, 1);
      },
      dispatch(ev, payload = {}) {
        const list = listeners.get(ev) || [];
        for (const fn of [...list]) fn({ type: ev, stopPropagation() {}, preventDefault() {}, ...payload });
      },
      getContext() { return null; },
      getBoundingClientRect() { return { left: 0, top: 0, right: 480, bottom: 300, width: 480, height: 300 }; },
      animate() { return { cancel() {}, finished: Promise.resolve() }; },
      closest(sel) {
        let cur = this;
        while (cur) {
          if (matches(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (matches(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
    };
    return node;
  }

  function matchesSimple(node, simple) {
    let rest = simple.trim();
    if (!rest) return false;
    const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
    if (tagMatch) {
      if (node.tagName !== tagMatch[0].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    while (rest.length > 0) {
      if (rest[0] === '#') {
        const m = /^#([a-zA-Z0-9_-]+)/.exec(rest);
        if (!m || node.id !== m[1]) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '.') {
        const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
        if (!m || !node.classList.contains(m[1])) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '[') {
        const m = /^\[([^\]=]+)(?:="([^"]*)")?\]/.exec(rest);
        if (!m) return false;
        const ok = m[2] === undefined ? node.hasAttribute(m[1]) : node.getAttribute(m[1]) === m[2];
        if (!ok) return false;
        rest = rest.slice(m[0].length);
      } else {
        return false;
      }
    }
    return true;
  }

  function matches(node, selector) {
    return selector.split(',').some((part) => {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      if (tokens.length === 0) return false;
      if (!matchesSimple(node, tokens[tokens.length - 1])) return false;
      let cur = node.parentElement;
      let idx = tokens.length - 2;
      while (cur && idx >= 0) {
        if (matchesSimple(cur, tokens[idx])) idx--;
        cur = cur.parentElement;
      }
      return idx < 0;
    });
  }

  const html = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body', { className: 'theme-dark' });
  html.appendChild(head);
  html.appendChild(body);

  // Build simulated Antigravity Home DOM
  const home = makeNode('div', { className: 'agy-home' });
  const scrollWrap = makeNode('div');
  const scrollCol = makeNode('div');
  const greeting = makeNode('div', { attrs: { 'data-testid': 'home-greeting' } });
  const h1 = makeNode('h1', { className: 'home-greeting-title', text: 'Welcome back, girl. Where should we pick up?' });
  greeting.appendChild(h1);
  scrollCol.appendChild(greeting);
  scrollWrap.appendChild(scrollCol);
  home.appendChild(scrollWrap);

  const inputBox = makeNode('div', { id: 'antigravity.agentSidePanelInputBox', attrs: { 'data-testid': 'agent-input-box' } });
  const queuedWrap = makeNode('div', { className: 'relative z-[1] flex flex-col gap-2 w-full hidden-if-empty mb-2' });
  const queuedCard = makeNode('div', { text: '排队中的消息 1 · 智能体完成后发送' });
  queuedWrap.appendChild(queuedCard);
  inputBox.appendChild(queuedWrap);
  const composerShell = makeNode('div', { id: 'antigravity.agentSidePanelInputBox', className: 'surface-composer' });
  const card = makeNode('div', { className: 'surface-composer-card' });
  const editorWrap = makeNode('div', { className: 'relative w-full' });
  const placeholder = makeNode('p', { className: 'pointer-events-none', text: '有问题尽管问' });
  const editorEl = makeNode('div', { attrs: { contenteditable: 'true', 'data-lexical-editor': 'true' } });
  editorWrap.appendChild(placeholder);
  editorWrap.appendChild(editorEl);
  const footer = makeNode('div', { className: 'agy-composer-footer' });
  const modelBtn = makeNode('button', { attrs: { 'data-testid': 'model-selector-trigger' } });
  const modelSpan = makeNode('span', { text: 'Gemini 4 Argon' });
  const effortSpan = makeNode('span', { className: 'opacity-70', text: ' Low' });
  modelSpan.appendChild(effortSpan);
  modelBtn.appendChild(modelSpan);
  footer.appendChild(modelBtn);
  card.appendChild(editorWrap);
  card.appendChild(footer);
  composerShell.appendChild(card);
  inputBox.appendChild(composerShell);
  home.appendChild(inputBox);
  body.appendChild(home);

  // Simulated Settings dialog containing General BEFORE Appearance
  const dialog = makeNode('div', { attrs: { role: 'dialog' } });
  const generalPanel = makeNode('div', { className: 'p-6 flex flex-col gap-4' });
  const generalH2 = makeNode('h2', { text: '常规' });
  const generalSec = makeNode('div', { className: 'space-y-2' });
  generalPanel.appendChild(generalH2);
  generalPanel.appendChild(generalSec);
  const appearancePanel = makeNode('div', { className: 'p-6 flex flex-col gap-4' });
  const appearanceH2 = makeNode('h2', { text: '外观' });
  const appearanceWrap = makeNode('div', { className: 'flex flex-col gap-8' });
  const appearanceSec = makeNode('div', { className: 'space-y-2' });
  appearanceWrap.appendChild(appearanceSec);
  appearancePanel.appendChild(appearanceH2);
  appearancePanel.appendChild(appearanceWrap);
  dialog.appendChild(generalPanel);
  dialog.appendChild(appearancePanel);
  body.appendChild(dialog);

  const docListeners = new Map();
  const doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    createElement: (t) => makeNode(t),
    getElementById: (id) => html.querySelector('#' + id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = docListeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
  };

  const timers = new Set();
  const winListeners = new Map();
  const sandbox = {
    window: null,
    globalThis: null,
    document: doc,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/' },
    addEventListener(ev, cb) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(cb);
    },
    removeEventListener(ev, cb) {
      const arr = winListeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(cb);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchWin(ev, payload = {}) {
      for (const fn of [...(winListeners.get(ev) || [])]) fn({ type: ev, ...payload });
    },
    // Inject stale legacy localStorage flags to assert DISABLED_LEGACY_FLAGS locks them off
    localStorage: {
      _m: {
        'agClaudeStyle.settings.v1': JSON.stringify({
          palette: 'host',
          composerRestyle: false,
        }),
        'agClaudeStyle.settings.v3': JSON.stringify({
        }),
      },
      getItem(k) { return this._m[k] || null; },
      setItem(k, v) { this._m[k] = String(v); },
    },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn) => { const id = setTimeout(() => fn(typeof fakeNow === 'number' ? fakeNow : Date.now()), 8); timers.add(id); return id; },
    cancelAnimationFrame: (id) => { timers.delete(id); clearTimeout(id); },
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, Uint8Array, Float32Array, Intl,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  try {
    const zhCfg = { ...cdp.DEFAULT_CONFIG, language: 'zh-CN' };
    const res = vm.runInNewContext(cdp.buildInjectExpression(zhCfg), sandbox);
    assert.equal(res.status, 'ok');
    // Load Channel 10 Mascot, Channel 12 Home Studio, Channel 9 Settings & Phase 3B offloaded Channels 13~16 on demand
    vm.runInNewContext(cdp.buildMascotChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildHomeStudioChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildSettingsChannelExpression(), sandbox);
    vm.runInNewContext(cdp.buildTelemetryChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildEffortSliderChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildWorkbenchEnhancerChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildContextMenuChannelExpression(zhCfg), sandbox);
    assert.equal(html.getAttribute('data-ag-cs-style'), '1');
    assert.equal(html.getAttribute('data-ag-cs-palette'), 'obsidian');
    assert.equal(html.getAttribute('data-ag-cs-home'), 'studio');
    assert.equal(h1.textContent, '接下来做什么？');
    assert.equal(placeholder.getAttribute('data-ag-cs-placeholder'), '描述任务或提出问题');

    // Coexistence & zero-interference guarantees
    assert.equal(sandbox.window.__agCsI18n, undefined);
    assert.equal(sandbox.globalThis.__agCsEffortCore, undefined);
    assert.equal(sandbox.globalThis.__agCsPerfAssets, undefined);
    assert.equal(sandbox.window.__agClaudeStyle.openEffortPopover, undefined);
    assert.equal(sandbox.window.__agClaudeStyle.openContextPopover, undefined);
    assert.equal(effortSpan.hasAttribute('data-ag-cs-effort'), false);
    assert.equal(effortSpan.classList.contains('ag-cs-effort-badge'), false);
    assert.equal(
      body.querySelectorAll('.ag-cs-inline-stats, .ag-cs-context-ring, .ag-cs-ctx-popover, .ag-cs-effort-popover, .ag-cs-turn-bar, .ag-cs-perf-backdrop').length,
      0
    );

    // Ensure document does NOT register click/mousedown/keydown capture interceptors for model selector
    assert.equal((docListeners.get('click') || []).length, 0);
    assert.equal((docListeners.get('mousedown') || []).length, 0);
    let stopped = false;
    let prevented = false;
    for (const fn of docListeners.get('pointerdown') || []) {
      fn({
        type: 'pointerdown',
        target: effortSpan,
        stopPropagation() { stopped = true; },
        stopImmediatePropagation() { stopped = true; },
        preventDefault() { prevented = true; },
      });
    }
    assert.equal(stopped, false);
    assert.equal(prevented, false);

    // Legacy telemetry flags forced off even when stored in localStorage
    assert.ok(sandbox.window.__agPrism, 'Expected window.__agPrism exposed');
    assert.equal(sandbox.window.__agClaudeStyle, sandbox.window.__agPrism, 'Expected legacy alias pointing to __agPrism');
    const st = sandbox.window.__agPrism.getState();
    assert.equal(st.version, cdp.PLUGIN_VERSION);
    assert.equal(html.getAttribute('data-ag-prism'), cdp.PLUGIN_VERSION);
    assert.equal(html.getAttribute('data-ag-cs-light-preset'), 'crystal');
    assert.equal(html.getAttribute('data-ag-cs-telemetry'), 'auto');
    assert.equal(html.getAttribute('data-ag-cs-effort-slider'), 'auto');
    assert.equal(st.cfg.palette, 'obsidian');

    // Home UI mounts, optical glyph & prism rim mount (without hairline orbital backdrop), and Clawd queued clearance works
    assert.ok(head.querySelector('#ag-prism-css'));
    assert.ok(home.querySelector('.ag-cs-home-panel'));
    assert.equal(home.querySelector('.ag-cs-orbital-backdrop'), null, 'Home Studio must not inject hairline .ag-cs-orbital-backdrop');
    assert.ok(home.querySelector('.ag-cs-ripple-host'));
    assert.ok(home.querySelector('.ag-cs-brand-glow'));
    assert.ok(home.querySelector('.ag-cs-ripple-canvas'));
    assert.ok(card.querySelector('.ag-cs-crab'));
    assert.equal(card.getAttribute('data-ag-cs-prism-box'), '1');
    assert.equal(modelBtn.querySelector('.ag-cs-model-glyph'), null, 'Legacy .ag-cs-model-glyph must not be injected in 2.38.0+');
    assert.deepEqual(sandbox.window.__agClaudeStyle.getState().modelInfo?.brand, 'gemini');
    assert.deepEqual(sandbox.window.__agClaudeStyle.getState().modelInfo?.tier, 'low');
    assert.equal(queuedWrap.getAttribute('data-ag-cs-queued'), '1');
    assert.equal(queuedWrap.style.getPropertyValue('margin-bottom'), '46px');

    // Smooth typing caret overlay is mounted on editor host
    assert.equal(editorWrap.getAttribute('data-ag-cs-caret-host'), '1');
    assert.ok(editorWrap.querySelector('.ag-cs-smooth-caret'));

    // Prismatic CSS tokens & GPU compositor blur purge rules
    const injectedCss = head.querySelector('#ag-prism-css')?.textContent || '';
    assert.equal(injectedCss.includes('blur(20px) saturate(140%)'), false, 'Heavy composer backdrop-filter must be purged');
    assert.ok(
      injectedCss.includes('border-radius: 4px') ||
        injectedCss.includes('border-radius:4px') ||
        injectedCss.includes('--ag-cs-r-sm:4px') ||
        injectedCss.includes('--ag-cs-r-sm: 4px')
    );
    assert.ok(injectedCss.includes('margin-bottom: 46px !important') || injectedCss.includes('margin-bottom:46px!important'));
    assert.ok(injectedCss.includes('z-index: 12 !important') || injectedCss.includes('z-index:12!important'));
    assert.equal(injectedCss.includes('.ag-cs-effort-popover'), false);
    assert.equal(injectedCss.includes('.ag-cs-ctx-popover'), false);

    // Settings section mounts ONLY in Appearance via lightweight Dock bridge Channel (Ch9)
    assert.equal(sandbox.window.__agPrism.brand, 'Obsidian Prism');
    vm.runInNewContext(cdp.buildSettingsChannelExpression(), sandbox);
    assert.equal(generalPanel.querySelector('#ag-cs-settings-sec'), null);
    const settingsSec = appearancePanel.querySelector('#ag-cs-settings-sec');
    assert.ok(settingsSec);
    assert.equal(sandbox.window.__agSettingsReady, true);
    assert.equal(typeof sandbox.window.__agOpenSettings, 'function');
    assert.equal(typeof sandbox.window.__agToggleSettings, 'function');
    assert.equal(settingsSec.getAttribute('data-ag-owned'), '1');
    assert.equal(settingsSec.getAttribute('data-ag-prism-settings-bridge'), '1');
    assert.equal(settingsSec.getAttribute('data-ag-no-i18n'), '1');
    assert.ok(sandbox.document.getElementById('ag-prism-settings-bridge-css'), 'Expected bridge style node on mount');

    // Clicking the bridge CTA opens Prism Dock (via __agPrismDock or fallback custom event)
    const openDockBtn = settingsSec.querySelector('[data-ag-prism-open-dock-btn="1"]');
    assert.ok(openDockBtn, 'Expected Open Prism Dock button inside #ag-cs-settings-sec');
    let dockOpenCalls = [];
    sandbox.window.__agPrismDock = {
      open(opts) { dockOpenCalls.push(opts); },
      toggle() { dockOpenCalls.push({ toggled: true }); },
    };
    openDockBtn.dispatch('click');
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(dockOpenCalls.length, 1);
    assert.equal(dockOpenCalls[0]?.tab, 'appearance');
    sandbox.window.__agOpenSettings('ai');
    assert.equal(dockOpenCalls.length, 2);
    assert.equal(dockOpenCalls[1]?.tab, 'ai');

    assert.equal(sandbox.window.__agPrismThought, undefined, 'Default off mode must have 0 thought runtime');
    assert.equal(sandbox.window.__agPrismThoughtSettingsUi, undefined, 'Default off mode must have 0 thought UI runtime');

    // Hot-plug Channel 5 while settings panel is already open
    sandbox.window.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, thoughtTranslate: 'ai' });
    const thoughtExprAi = cdp.buildThoughtExpression({ ...cdp.DEFAULT_CONFIG, thoughtTranslate: 'ai' });
    assert.ok(thoughtExprAi.length > 0, 'Expected non-empty Channel 5 expression in ai mode');
    const thoughtMountRes = vm.runInNewContext(thoughtExprAi, sandbox);
    assert.equal(thoughtMountRes.ok, true);
    assert.equal(thoughtMountRes.status, 'mounted');

    // Verify all 9 languages switch settings bridge copy natively, plus runtime/Home with locales loaded
    const bindingCalls = [];
    sandbox[cdp.SETTING_BINDING] = (payload) => bindingCalls.push(JSON.parse(payload));
    const CJK_BRIDGE_RE = /[\u4e00-\u9fff\u3400-\u4dbf]/;
    for (const loc of ['zh-TW', 'ko', 'es', 'fr', 'de', 'tr', 'en', 'ja', 'zh-CN']) {
      sandbox.window.__agPrism.saveSettingsBatch({ language: loc });
      assert.equal(html.getAttribute('data-ag-cs-lang'), loc);
      const secLoc = appearancePanel.querySelector('#ag-cs-settings-sec');
      assert.equal(secLoc.getAttribute('data-ag-locale'), loc);
      const btnText = secLoc.querySelector('[data-ag-prism-open-dock-btn="1"]')?.textContent || '';
      assert.ok(btnText.trim().length > 0);
      if (['ko', 'es', 'fr', 'de', 'tr', 'en'].includes(loc)) {
        assert.equal(CJK_BRIDGE_RE.test(btnText), false, `CJK leak in Ch9 bridge ${loc}: ${btnText}`);
      }
    }
    bindingCalls.length = 0;
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'i18n-tr-locale.js'), 'utf8'), sandbox);
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'i18n-locales.js'), 'utf8'), sandbox);
    const checkLangSwitch = (targetLang, hostTitle, expectedOverviewTab, expectedGreeting, expectedPlaceholder) => {
      appearanceH2.textContent = hostTitle;
      sandbox.window.__agPrism.saveSettingsBatch({ language: targetLang });
      assert.equal(html.getAttribute('data-ag-cs-lang'), targetLang);
      const secNow = appearancePanel.querySelector('#ag-cs-settings-sec');
      assert.ok(secNow);
      assert.equal(secNow.getAttribute('data-ag-locale'), targetLang);
      assert.ok(secNow.querySelector('[data-ag-prism-open-dock-btn="1"]')?.textContent.trim().length > 0);
      assert.equal(home.querySelector('.ag-cs-home-tab[data-tab="overview"]')?.textContent, expectedOverviewTab);
      assert.equal(h1.textContent, expectedGreeting);
      assert.equal(placeholder.getAttribute('data-ag-cs-placeholder'), expectedPlaceholder);
    };

    checkLangSwitch('zh-TW', '外觀', '概覽', '接下來做什麼？', '描述任務或提出問題');
    checkLangSwitch('ko', 'Appearance', '개요', '다음은 무엇을 할까요?', '작업 설명이나 질문을 입력하세요');
    assert.equal(html.getAttribute('data-ag-cs-cjk'), '1');
    checkLangSwitch('es', 'Appearance', 'Resumen', '¿Qué hacemos ahora?', 'Describe una tarea o haz una pregunta');
    assert.equal(html.hasAttribute('data-ag-cs-cjk'), false);
    checkLangSwitch('fr', 'Appearance', 'Aperçu', 'Que faisons-nous ensuite ?', 'Décrivez une tâche ou posez une question');
    assert.equal(html.hasAttribute('data-ag-cs-cjk'), false);
    checkLangSwitch('de', 'Appearance', 'Übersicht', 'Was steht als Nächstes an?', 'Aufgabe beschreiben oder Frage stellen');
    assert.equal(html.hasAttribute('data-ag-cs-cjk'), false);
    checkLangSwitch('tr', 'Appearance', 'Genel bakış', 'Sırada ne var?', 'Bir görev açıklayın veya soru sor...');
    assert.equal(html.hasAttribute('data-ag-cs-cjk'), false);
    checkLangSwitch('en', 'Appearance', 'Overview', "What's up next?", 'How can I help you today?');
    assert.equal(html.hasAttribute('data-ag-cs-cjk'), false);
    checkLangSwitch('ja', '外観', '概要', '次は何をしますか？', 'タスクの説明や質問を入力してください');
    assert.equal(html.getAttribute('data-ag-cs-cjk'), '1');
    checkLangSwitch('zh-CN', '外观', '概览', '接下来做什么？', '描述任务或提出问题');

    assert.deepEqual(
      bindingCalls.map((c) => [c.action, c.entries?.language]),
      [
        ['patch-batch', 'zh-TW'],
        ['patch-batch', 'ko'],
        ['patch-batch', 'es'],
        ['patch-batch', 'fr'],
        ['patch-batch', 'de'],
        ['patch-batch', 'tr'],
        ['patch-batch', 'en'],
        ['patch-batch', 'ja'],
        ['patch-batch', 'zh-CN'],
      ]
    );
    appearanceH2.textContent = '外观';

    // Switching palette externally syncs root attrs & normalizes claude -> warm
    sandbox.window.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'claude' });
    assert.equal(html.getAttribute('data-ag-cs-palette'), 'warm');

    // Verify Wave 2 6 new settings root attributes, saveSettingsBatch (`patch-batch`), and hostEnhancer integration
    assert.equal(sandbox.window.__agPrism.getState().hasHostEnhancer, true);
    assert.equal(html.getAttribute('data-ag-cs-accent'), 'follow');
    assert.equal(html.getAttribute('data-ag-cs-corners'), 'balanced');
    assert.equal(html.getAttribute('data-ag-cs-code-font'), 'default');
    assert.equal(html.getAttribute('data-ag-cs-ligatures'), '0');
    assert.equal(html.getAttribute('data-ag-cs-ambient'), '1');
    assert.equal(html.getAttribute('data-ag-prism-thought-view'), null);

    const beforeBatchLen = bindingCalls.length;
    sandbox.window.__agPrism.saveSettingsBatch({
      accentTone: 'iris',
      cornerStyle: 'soft',
      codeFont: 'jetbrains',
      codeLigatures: true,
      ambientIntensity: '70',
      thoughtTranslate: 'machine',
      thoughtView: 'bilingual',
    });
    assert.equal(html.getAttribute('data-ag-cs-accent'), 'iris');
    assert.equal(html.getAttribute('data-ag-cs-corners'), 'soft');
    assert.equal(html.getAttribute('data-ag-cs-code-font'), 'jetbrains');
    assert.equal(html.getAttribute('data-ag-cs-ligatures'), '1');
    assert.equal(html.getAttribute('data-ag-cs-ambient'), '0.7');
    assert.equal(html.getAttribute('data-ag-prism-thought-view'), 'bilingual');
    const batchCall = bindingCalls.slice(beforeBatchLen).find((c) => c.action === 'patch-batch');
    assert.ok(batchCall, 'Expected patch-batch payload over setting binding');
    assert.equal(batchCall.entries.accentTone, 'iris');
    assert.equal(batchCall.entries.ambientIntensity, '70');
    assert.equal(html.getAttribute('data-ag-cs-target-fps'), '180');

    // HS-1: mascot 'minis' ("双宠+三蟹") must be preserved verbatim over wire (never downgraded to 'crab')
    const beforeMinisLen = bindingCalls.length;
    sandbox.window.__agPrism.saveSettingsBatch({ mascot: 'minis', targetFps: '120' });
    const minisBatch = bindingCalls.slice(beforeMinisLen).find((c) => c.action === 'patch-batch');
    assert.equal(minisBatch?.entries?.mascot, 'minis');
    assert.equal(html.getAttribute('data-ag-cs-target-fps'), '120');

    // HS-5: disabling sidebarRestyle unlocks any active `[` collapsed attribute
    html.setAttribute('data-ag-cs-sidebar-collapsed', '1');
    sandbox.window.__agPrism.saveSettingsBatch({ sidebarRestyle: false });
    assert.equal(html.hasAttribute('data-ag-cs-sidebar-collapsed'), false);

    // CP-2: file-driven config refresh updates mutable base config so cross-window `storage` events & zero-arg refreshConfig() never roll back to boot defaults
    sandbox.window.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'warm', accentTone: 'cobalt', __fromFile: true, __ackEpoch: sandbox.window.__agPrismWriteEpoch });
    assert.equal(html.getAttribute('data-ag-cs-palette'), 'warm');
    assert.equal(html.getAttribute('data-ag-cs-accent'), 'cobalt');
    sandbox.dispatchWin('storage', { key: 'ag-prism:config' });
    assert.equal(html.getAttribute('data-ag-cs-palette'), 'warm', 'Cross-window storage sync must not revert file-refreshed palette');
    sandbox.window.__agPrism.refreshConfig();
    assert.equal(html.getAttribute('data-ag-cs-palette'), 'warm', 'Zero-arg refreshConfig() must not revert file-refreshed palette');
    assert.equal(html.getAttribute('data-ag-cs-accent'), 'cobalt');

    // Verify sidebarNavFold defaults to 'off', toggles data-ag-cs-sb-fold & getState().cfg, and REMOVE_EXPRESSION cleans it + __agPrismInlineDiffResolve
    assert.equal(html.getAttribute('data-ag-cs-sb-fold'), 'off');
    assert.equal(sandbox.window.__agPrism.getState().cfg.sidebarNavFold, 'off');
    assert.equal(sandbox.window.__agPrism.getState().cfg.periodicModelPicker, 'standard');
    sandbox.window.__agPrism.saveSettingsBatch({ sidebarNavFold: 'on' });
    assert.equal(html.getAttribute('data-ag-cs-sb-fold'), 'on');
    assert.equal(sandbox.window.__agPrism.getState().cfg.sidebarNavFold, 'on');
    sandbox.window.__agPrismInlineDiffResolve = () => {};

    // Verify html[data-ag-pp-open="1"] toggles mascot peek & window.__agPrism.sync() notifies __agPrismPeriodicPicker.onHostTriggerChanged()
    let ppTriggerHits = 0;
    let ppDestroyed = false;
    sandbox.window.__agPrismPeriodicPicker = {
      onHostTriggerChanged() { ppTriggerHits += 1; },
      destroy() { ppDestroyed = true; },
    };
    const crabStage = card.querySelector('.ag-cs-crab');
    assert.ok(crabStage, 'Mascot stage must mount on primary composer card');
    // Remove queuedWrap fixture temporarily so we isolate data-ag-pp-open as the sole peek trigger
    inputBox.removeChild(queuedWrap);
    sandbox.window.__agPrism.sync();
    assert.equal(crabStage.getAttribute('data-ag-mascot-peek'), null, 'Mascot must not peek while periodic picker is closed');
    html.setAttribute('data-ag-pp-open', '1');
    sandbox.window.__agPrism.sync();
    assert.equal(crabStage.getAttribute('data-ag-mascot-peek'), '1', 'html[data-ag-pp-open="1"] must switch mascot into peek mode');
    assert.ok(ppTriggerHits >= 1, 'window.__agPrism.sync() must notify __agPrismPeriodicPicker.onHostTriggerChanged()');
    html.removeAttribute('data-ag-pp-open');
    sandbox.window.__agPrism.sync();
    assert.equal(crabStage.getAttribute('data-ag-mascot-peek'), null, 'Removing data-ag-pp-open must exit mascot peek mode');
    html.setAttribute('data-ag-pp-open', '1');
    html.setAttribute('data-ag-prism-periodic-picker', '1');
    const ppRootNode = makeNode('div', { id: 'ag-prism-periodic-picker-root' });
    body.appendChild(ppRootNode);

    // Teardown cleanly removes everything and restores host greeting text
    const rem = vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
    assert.ok(rem.removed >= 1);
    assert.equal(ppDestroyed, true, 'REMOVE_EXPRESSION must destroy __agPrismPeriodicPicker');
    assert.equal(html.hasAttribute('data-ag-pp-open'), false);
    assert.equal(html.hasAttribute('data-ag-prism-periodic-picker'), false);
    assert.equal(doc.getElementById('ag-prism-periodic-picker-root'), null);
    assert.equal(sandbox.window.__agPrismPeriodicPicker, undefined);
    assert.equal(html.hasAttribute('data-ag-prism'), false);
    assert.equal(html.hasAttribute('data-ag-cs-sb-fold'), false);
    assert.equal(sandbox.window.__agPrismInlineDiffResolve, undefined);
    assert.equal(html.hasAttribute('data-ag-cs-target-fps'), false);
    assert.equal(html.hasAttribute('data-ag-cs-style'), false);
    assert.equal(html.hasAttribute('data-ag-cs-light-preset'), false);
    assert.equal(html.hasAttribute('data-ag-cs-telemetry'), false);
    assert.equal(html.hasAttribute('data-ag-cs-effort-slider'), false);
    assert.equal(html.hasAttribute('data-ag-cs-thought-translate'), false);
    assert.equal(html.hasAttribute('data-ag-cs-accent'), false);
    assert.equal(html.hasAttribute('data-ag-cs-corners'), false);
    assert.equal(html.hasAttribute('data-ag-cs-code-font'), false);
    assert.equal(html.hasAttribute('data-ag-cs-ligatures'), false);
    assert.equal(html.hasAttribute('data-ag-cs-ambient'), false);
    assert.equal(html.hasAttribute('data-ag-prism-thought-view'), false);
    assert.equal(sandbox.window.__agPrismThought, undefined);
    assert.equal(sandbox.globalThis.__agPrismHostEnhancer, undefined);
    assert.equal(html.hasAttribute('data-ag-cs-lang'), false);
    assert.equal(html.hasAttribute('data-ag-cs-cjk'), false);
    assert.equal(sandbox.globalThis.__agCsCleanups, undefined);
    assert.equal(h1.textContent, 'Welcome back, girl. Where should we pick up?');
    assert.equal(placeholder.hasAttribute('data-ag-cs-placeholder'), false);
    assert.equal(effortSpan.hasAttribute('data-ag-cs-effort'), false);
    assert.equal(home.querySelector('.ag-cs-home-panel'), null);
    assert.equal(home.querySelector('.ag-cs-orbital-backdrop'), null);
    assert.equal(home.querySelector('.ag-cs-ripple-host'), null);
    assert.equal(home.querySelector('.ag-cs-brand-glow'), null);
    assert.equal(home.querySelector('.ag-cs-ripple-canvas'), null);
    assert.equal(card.querySelector('.ag-cs-crab'), null);
    assert.equal(card.hasAttribute('data-ag-cs-prism-box'), false);
    assert.equal(modelBtn.querySelector('.ag-cs-model-glyph'), null);
    assert.equal(sandbox.globalThis.__agDualMascotRig, undefined);
    assert.equal(sandbox.globalThis.__agCrystalPrismCore, undefined);
    assert.equal(sandbox.globalThis.__agVialCore, undefined);
    assert.equal(sandbox.globalThis.__agMotionEngine, undefined);
    assert.equal(sandbox.globalThis.__agAnimatedIcons, undefined);
    assert.equal(sandbox.globalThis.__agCsPulseVialBridge, undefined);
    assert.equal(dialog.querySelector('#ag-cs-settings-sec'), null);
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('buildInjectExpression defers cleanly when documentElement is null at document-start and mounts on DOMContentLoaded', () => {
  const docListeners = new Map();
  let htmlEl = null;
  let headEl = null;
  let bodyEl = null;
  const attrs = new Map();
  const makeStub = (tag) => ({
    tagName: tag.toUpperCase(),
    id: '',
    children: [],
    parentNode: null,
    parentElement: null,
    classList: { contains: () => false, add() {}, remove() {} },
    get lastElementChild() { return this.children[this.children.length - 1] || null; },
    appendChild(c) { c.parentNode = this; c.parentElement = this; this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); c.parentNode = null; c.parentElement = null; return c; },
    remove() { if (this.parentElement) this.parentElement.removeChild(this); },
    setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') this.id = String(v); },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    hasAttribute(k) { return attrs.has(k); },
    removeAttribute(k) { attrs.delete(k); },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    style: { setProperty() {}, getPropertyValue() { return ''; }, removeProperty() {} },
  });

  const doc = {
    get documentElement() { return htmlEl; },
    get head() { return headEl; },
    get body() { return bodyEl; },
    hidden: false,
    readyState: 'loading',
    createElement: (t) => makeStub(t),
    getElementById(id) {
      return headEl?.children?.find((c) => c.id === id) || htmlEl?.children?.find((c) => c.id === id) || null;
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(ev, fn) {
      if (!docListeners.has(ev)) docListeners.set(ev, []);
      docListeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const arr = docListeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(fn);
      if (idx >= 0) arr.splice(idx, 1);
    },
  };

  const observedNodes = [];
  const timers = new Set();
  const winListeners = new Map();
  const sandbox = {
    window: null,
    globalThis: null,
    document: doc,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/' },
    addEventListener(ev, cb) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(cb);
    },
    removeEventListener(ev, cb) {
      const arr = winListeners.get(ev);
      if (!arr) return;
      const idx = arr.indexOf(cb);
      if (idx >= 0) arr.splice(idx, 1);
    },
    dispatchWin(ev, payload = {}) {
      for (const fn of [...(winListeners.get(ev) || [])]) fn({ type: ev, ...payload });
    },
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false }),
    MutationObserver: class {
      observe(node) {
        if (!node) throw new TypeError('parameter 1 is not of type Node');
        observedNodes.push(node);
      }
      disconnect() {}
    },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn) => { const id = setTimeout(() => fn(typeof fakeNow === 'number' ? fakeNow : Date.now()), 8); timers.add(id); return id; },
    cancelAnimationFrame: (id) => { timers.delete(id); clearTimeout(id); },
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, Uint8Array, Float32Array, Intl,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  try {
    const res = vm.runInNewContext(cdp.buildInjectExpression(), sandbox);
    assert.equal(res.status, 'deferred');
    assert.equal(sandbox.window.__agClaudeStyle, undefined);

    htmlEl = makeStub('html');
    headEl = makeStub('head');
    bodyEl = makeStub('body');
    htmlEl.appendChild(headEl);
    htmlEl.appendChild(bodyEl);
    doc.readyState = 'interactive';
    for (const fn of [...(docListeners.get('DOMContentLoaded') || [])]) fn();

    assert.ok(sandbox.window.__agPrism, 'Expected __agPrism to mount after DOMContentLoaded');
    assert.ok(observedNodes.includes(htmlEl), 'Expected root observer to observe htmlEl');
    assert.ok(headEl.children.some((c) => c.id === cdp.STYLE_ID));
    assert.equal(attrs.get('data-ag-cs-style'), '1');

    vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
    assert.equal(sandbox.window.__agClaudeStyle, undefined);
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('Q&A takeover card, side-question panel, and running tasks clear Clawd mascot without double spacing', async () => {
  const timers = new Set();
  const makeEl = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const children = [];
    const matchesSimple = (node, simple) => {
      let rest = simple.trim();
      if (!rest) return false;
      const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
      if (tagMatch) {
        if (node.tagName !== tagMatch[0].toUpperCase()) return false;
        rest = rest.slice(tagMatch[0].length);
      }
      while (rest.length > 0) {
        if (rest[0] === '#') {
          const m = /^#((?:\\.|[a-zA-Z0-9_-])+)/.exec(rest);
          if (!m || node.id !== m[1].replace(/\\/g, '')) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '.') {
          const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
          if (!m || !node.classList.contains(m[1])) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '[') {
          const m = /^\[([^\]=]+)(?:="([^"]*)")?\]/.exec(rest);
          if (!m) return false;
          const ok = m[2] === undefined ? node.hasAttribute(m[1]) : node.getAttribute(m[1]) === m[2];
          if (!ok) return false;
          rest = rest.slice(m[0].length);
        } else {
          return false;
        }
      }
      return true;
    };
    const matchesChain = (node, selector) =>
      selector.split(',').some((part) => {
        const tokens = part.trim().split(/\s+/).filter(Boolean);
        if (tokens.length === 0 || !matchesSimple(node, tokens[tokens.length - 1])) return false;
        let cur = node.parentElement;
        let idx = tokens.length - 2;
        while (cur && idx >= 0) {
          if (matchesSimple(cur, tokens[idx])) idx -= 1;
          cur = cur.parentElement;
        }
        return idx < 0;
      });
    const node = {
      tagName: tag.toUpperCase(),
      id: attrs.get('id') || opts.id || '',
      children,
      parentElement: null,
      parentNode: null,
      isConnected: true,
      _text: opts.text || '',
      clientWidth: 640,
      offsetWidth: 640,
      clientHeight: 40,
      offsetHeight: 40,
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = String(v); },
        getPropertyValue(k) { return this._props[k] || ''; },
        removeProperty(k) { delete this._props[k]; },
      },
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      get className() { return Array.from(classes).join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      get textContent() { return children.length ? children.map((c) => c.textContent).join('') : this._text; },
      set textContent(v) { children.length = 0; this._text = String(v); },
      get childElementCount() { return children.length; },
      get firstChild() { return children[0] || null; },
      get nextSibling() {
        if (!this.parentElement) return null;
        const i = this.parentElement.children.indexOf(this);
        return i >= 0 ? this.parentElement.children[i + 1] || null : null;
      },
      get lastElementChild() { return children[children.length - 1] || null; },
      appendChild(c) { c.parentElement = this; c.parentNode = this; children.push(c); return c; },
      insertBefore(c, ref) {
        c.parentElement = this;
        c.parentNode = this;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, c);
        else children.push(c);
        return c;
      },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); c.parentElement = null; c.parentNode = null; return c; },
      remove() { if (this.parentElement) this.parentElement.removeChild(this); },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') node.id = String(v);
        if (k === 'class') node.className = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener() {},
      removeEventListener() {},
      getContext() { return null; },
      getBoundingClientRect() { return { left: 0, top: 0, right: 640, bottom: 40, width: 640, height: 40 }; },
      animate() { return { cancel() {}, finished: Promise.resolve() }; },
      closest(sel) { let cur = this; while (cur) { if (matchesChain(cur, sel)) return cur; cur = cur.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (matchesChain(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
    };
    return node;
  };

  const html = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body', { className: 'theme-dark' });
  html.appendChild(head);
  html.appendChild(body);

  const convView = makeEl('div', { attrs: { 'data-testid': 'conversation-view' } });
  const rtcWrap = makeEl('div', { className: 'relative z-10 flex flex-col gap-1 min-h-0' });
  const takeoverWrap = makeEl('div', { className: 'relative z-[1] mb-1 flex flex-col min-h-0' });
  const takeoverCard = makeEl('div', { className: 'agy-takeover-frame', attrs: { 'data-testid': 'interaction-takeover-card' } });
  takeoverWrap.appendChild(takeoverCard);

  const contentsWrap = makeEl('div', { className: 'contents' });
  const inputBox = makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const queuedWrap = makeEl('div', { className: 'relative z-[1] flex flex-col gap-2 w-full hidden-if-empty mb-2' });
  const composerShell = makeEl('div', { id: 'antigravity.agentSidePanelInputBox', className: 'surface-composer' });
  const runningWrap = makeEl('div', { className: 'relative z-[1]' });
  const runningPanel = makeEl('div', { className: 'grid grid-rows-[0fr]', attrs: { 'data-testid': 'running-items-panel' } });
  runningWrap.appendChild(runningPanel);
  const card = makeEl('div', { className: 'surface-composer-card' });
  const footer = makeEl('div', { className: 'agy-composer-footer' });
  card.appendChild(footer);
  composerShell.appendChild(runningWrap);
  composerShell.appendChild(card);
  inputBox.appendChild(queuedWrap);
  inputBox.appendChild(composerShell);
  contentsWrap.appendChild(inputBox);

  rtcWrap.appendChild(takeoverWrap);
  rtcWrap.appendChild(contentsWrap);
  convView.appendChild(rtcWrap);
  body.appendChild(convView);

  const doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    readyState: 'complete',
    createElement: (t) => makeEl(t),
    getElementById: (id) => {
      const find = (n) => (n.id === id ? n : n.children.map(find).find(Boolean) || null);
      return find(html);
    },
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };

  const sandbox = {
    window: null,
    globalThis: null,
    document: doc,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/' },
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 5),
    cancelAnimationFrame: (id) => clearTimeout(id),
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, Uint8Array, Float32Array, Intl,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  try {
    const zhCfg = { ...cdp.DEFAULT_CONFIG, language: 'zh-CN' };
    const res = vm.runInNewContext(cdp.buildInjectExpression(zhCfg), sandbox);
    assert.equal(res.status, 'ok');
    // Load Channel 10 Mascot, Channel 12 Home Studio, Channel 9 Settings & Phase 3B offloaded Channels 13~16 on demand
    vm.runInNewContext(cdp.buildMascotChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildHomeStudioChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildSettingsChannelExpression(), sandbox);
    vm.runInNewContext(cdp.buildTelemetryChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildEffortSliderChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildWorkbenchEnhancerChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildContextMenuChannelExpression(zhCfg), sandbox);

    // 1. Q&A takeover card alone: wrapper raised by 46px with data-ag-cs-takeover="1"
    assert.equal(takeoverWrap.getAttribute('data-ag-cs-takeover'), '1');
    assert.equal(takeoverWrap.style.getPropertyValue('margin-bottom'), '46px');
    assert.equal(queuedWrap.hasAttribute('data-ag-cs-queued'), false);
    assert.equal(runningWrap.hasAttribute('data-ag-cs-queued'), false);

    // 2. When queued message is also present, queuedWrap takes the 46px clearance and takeoverWrap avoids double spacing
    const queuedItem = makeEl('div', { text: '排队中的消息' });
    queuedWrap.appendChild(queuedItem);
    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(queuedWrap.getAttribute('data-ag-cs-queued'), '1');
    assert.equal(queuedWrap.style.getPropertyValue('margin-bottom'), '46px');
    assert.equal(takeoverWrap.hasAttribute('data-ag-cs-takeover'), false);
    assert.equal(takeoverWrap.style.getPropertyValue('margin-bottom'), '');

    // 3. When queued clears and side-question-panel sits below takeoverWrap, side-question-panel takes clearance
    queuedItem.remove();
    const sideQ = makeEl('div', { attrs: { 'data-testid': 'side-question-panel' } });
    rtcWrap.insertBefore(sideQ, contentsWrap);
    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(sideQ.getAttribute('data-ag-cs-takeover'), '1');
    assert.equal(sideQ.style.getPropertyValue('margin-bottom'), '46px');
    assert.equal(takeoverWrap.hasAttribute('data-ag-cs-takeover'), false);

    // 4. When running-items-panel expands (grid-rows-[1fr]), its wrapper takes the 46px clearance
    runningPanel.className = 'grid grid-rows-[1fr]';
    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(runningWrap.getAttribute('data-ag-cs-queued'), '1');
    assert.equal(runningWrap.style.getPropertyValue('margin-bottom'), '46px');
    assert.equal(sideQ.hasAttribute('data-ag-cs-takeover'), false);
    assert.equal(takeoverWrap.hasAttribute('data-ag-cs-takeover'), false);

    // 5. Turning mascot off clears all takeover/queued clearances cleanly
    runningPanel.className = 'grid grid-rows-[0fr]';
    sideQ.remove();
    sandbox.window.__agClaudeStyle.refreshConfig({ ...cdp.DEFAULT_CONFIG, mascot: 'off' });
    assert.equal(takeoverWrap.hasAttribute('data-ag-cs-takeover'), false);
    assert.equal(takeoverWrap.style.getPropertyValue('margin-bottom'), '');
    assert.equal(runningWrap.hasAttribute('data-ag-cs-queued'), false);

    // 6. Re-enable crab, verify takeover clearance returns, then verify REMOVE_EXPRESSION tears down cleanly
    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(takeoverWrap.getAttribute('data-ag-cs-takeover'), '1');
    assert.equal(takeoverWrap.style.getPropertyValue('margin-bottom'), '46px');
    vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
    assert.equal(takeoverWrap.hasAttribute('data-ag-cs-takeover'), false);
    assert.equal(takeoverWrap.style.getPropertyValue('margin-bottom'), '');

    const injectedCss = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
    assert.ok(injectedCss.includes('interaction-takeover-card'));
    assert.ok(injectedCss.includes('side-question-panel'));
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('v3.5.1 mounts dual mascot stage, brand optical glyphs, Orchestrator crystal bar, thinking spark, sidebar shortcut, and Pulse vial bridge', async () => {
  const timers = new Set();
  const winListeners = new Map();

  function makeCanvasCtx2D() {
    return {
      canvas: { width: 96, height: 84 },
      save() {},
      restore() {},
      clearRect() {},
      fillRect() {},
      strokeRect() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      arcTo() {},
      roundRect() {},
      setLineDash() {},
      ellipse() {},
      quadraticCurveTo() {},
      bezierCurveTo() {},
      clip() {},
      fill() {},
      stroke() {},
      translate() {},
      rotate() {},
      scale() {},
      setTransform() {},
      drawImage() {},
      fillText() {},
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
      createImageData(w, h) {
        return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h };
      },
      getImageData(x, y, w, h) {
        return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h };
      },
      putImageData() {},
    };
  }

  let docRef = null;
  function makeNode(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const listeners = new Map();
    const children = [];
    const dataset = new Proxy(
      {},
      {
        get(_, prop) {
          const k = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
          return attrs.has(k) ? attrs.get(k) : undefined;
        },
        set(_, prop, val) {
          const k = 'data-' + String(prop).replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
          attrs.set(k, String(val));
          return true;
        },
      }
    );

    const matchesSimple = (node, simple) => {
      let rest = simple.trim();
      if (!rest) return false;
      const cleanIdx = rest.indexOf(':not(');
      let negSel = null;
      if (cleanIdx >= 0 && rest.endsWith(')')) {
        negSel = rest.slice(cleanIdx + 5, -1);
        rest = rest.slice(0, cleanIdx);
      }
      const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
      if (tagMatch) {
        if (node.tagName !== tagMatch[0].toUpperCase()) return false;
        rest = rest.slice(tagMatch[0].length);
      }
      while (rest.length > 0) {
        if (rest[0] === '#') {
          const m = /^#((?:\\.|[a-zA-Z0-9_-])+)/.exec(rest);
          if (!m || node.id !== m[1].replace(/\\/g, '')) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '.') {
          const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
          if (!m || !node.classList.contains(m[1])) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '[') {
          const m = /^\[([^\]=]+)(?:="([^"]*)")?\]/.exec(rest);
          if (!m) return false;
          const ok = m[2] === undefined ? node.hasAttribute(m[1]) : node.getAttribute(m[1]) === m[2];
          if (!ok) return false;
          rest = rest.slice(m[0].length);
        } else {
          return false;
        }
      }
      if (negSel && matchesSimple(node, negSel)) return false;
      return true;
    };

    const matchesChain = (node, selector) =>
      selector.split(',').some((part) => {
        const tokens = part.trim().split(/\s+/).filter(Boolean);
        if (tokens.length === 0 || !matchesSimple(node, tokens[tokens.length - 1])) return false;
        let cur = node.parentElement;
        let idx = tokens.length - 2;
        while (cur && idx >= 0) {
          if (matchesSimple(cur, tokens[idx])) idx--;
          cur = cur.parentElement;
        }
        return idx < 0;
      });

    const node = {
      tagName: tag.toUpperCase(),
      id: attrs.get('id') || opts.id || '',
      dataset,
      get ownerDocument() { return docRef; },
      children,
      parentElement: null,
      parentNode: null,
      isConnected: true,
      hidden: Boolean(opts.hidden),
      shadowRoot: null,
      attachShadow() {
        this.shadowRoot = makeNode('div');
        return this.shadowRoot;
      },
      _text: opts.text || '',
      clientWidth: opts.clientWidth ?? 720,
      clientHeight: opts.clientHeight ?? 480,
      offsetWidth: opts.clientWidth ?? 720,
      offsetHeight: opts.clientHeight ?? 48,
      width: opts.width ?? 96,
      height: opts.height ?? 84,
      style: {
        _props: {},
        display: '',
        transform: '',
        transition: '',
        zIndex: '',
        opacity: '',
        width: '',
        height: '',
        setProperty(k, v) { this._props[k] = String(v); },
        getPropertyValue(k) { return this._props[k] || ''; },
        removeProperty(k) { delete this._props[k]; },
      },
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      get className() { return Array.from(classes).join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      get textContent() { return children.length ? children.map((c) => c.textContent).join('') : this._text; },
      set textContent(v) { children.length = 0; this._text = String(v); },
      set innerHTML(h) { children.length = 0; this._html = String(h); },
      get innerHTML() { return this._html || ''; },
      get childElementCount() { return children.length; },
      get firstChild() { return children[0] || null; },
      get lastElementChild() { return children[children.length - 1] || null; },
      get nextSibling() {
        if (!this.parentElement) return null;
        const i = this.parentElement.children.indexOf(this);
        return i >= 0 ? this.parentElement.children[i + 1] || null : null;
      },
      appendChild(c) { c.parentElement = this; c.parentNode = this; children.push(c); return c; },
      insertBefore(c, ref) {
        c.parentElement = this;
        c.parentNode = this;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, c);
        else children.push(c);
        return c;
      },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); c.parentElement = null; c.parentNode = null; return c; },
      remove() { if (this.parentElement) this.parentElement.removeChild(this); },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') node.id = String(v);
        if (k === 'class') node.className = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      toggleAttribute(k, f) {
        const on = f === undefined ? !attrs.has(k) : Boolean(f);
        if (on) attrs.set(k, ''); else attrs.delete(k);
        return on;
      },
      addEventListener(ev, cb) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(cb); },
      removeEventListener(ev, cb) { const a = listeners.get(ev); if (a) { const i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); } },
      getContext(kind) { return kind === '2d' ? makeCanvasCtx2D() : null; },
      getBoundingClientRect() { return { left: 20, top: 20, right: 620, bottom: 104, width: 600, height: 84 }; },
      animate() { return { cancel() {}, finished: Promise.resolve() }; },
      closest(sel) { let cur = this; while (cur) { if (matchesChain(cur, sel)) return cur; cur = cur.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children) { if (matchesChain(c, sel)) out.push(c); walk(c); } };
        walk(this);
        return out;
      },
      getElementById(id) {
        const find = (n) => (n.id === id ? n : n.children.map(find).find(Boolean) || null);
        return find(this);
      },
    };
    return node;
  }

  const html = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body', { className: 'theme-dark' });
  html.appendChild(head);
  html.appendChild(body);

  // Conversation view with thinking trigger & composer
  const convView = makeNode('div', { attrs: { 'data-testid': 'conversation-view' } });
  const thinkTrig = makeNode('button', { attrs: { 'data-testid': 'thinking-collapsible-trigger' } });
  thinkTrig.appendChild(makeNode('span', { text: '正在推演...' }));
  convView.appendChild(thinkTrig);

  const inputBox = makeNode('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const card = makeNode('div', { className: 'surface-composer-card' });
  const editorWrap = makeNode('div', { className: 'relative w-full' });
  const editorEl = makeNode('div', { attrs: { contenteditable: 'true', 'data-lexical-editor': 'true' } });
  editorWrap.appendChild(editorEl);
  const footer = makeNode('div', { className: 'agy-composer-footer' });
  const modelBtn = makeNode('button', { attrs: { 'data-testid': 'model-selector-trigger', 'aria-label': 'Select model, current: Orchestrator' } });
  const modelSpan = makeNode('span', { text: 'Orchestrator' });
  modelBtn.appendChild(modelSpan);
  footer.appendChild(modelBtn);
  card.appendChild(editorWrap);
  card.appendChild(footer);
  inputBox.appendChild(card);
  convView.appendChild(inputBox);
  body.appendChild(convView);

  // Model selector panel with .ces-ag-section, .ces-ag-effort-row, live menuitem structure & non-model row
  const modelPanel = makeNode('div', { attrs: { 'data-testid': 'model-selector-panel' } });
  const hoverHydrogenOpt = makeNode('button', { attrs: { 'aria-selected': 'true', 'data-highlighted': '' }, text: 'Gemini 4 Hydrogen Extra' });
  const orchOpt = makeNode('button', { attrs: { 'data-selected': 'true' }, text: 'Orchestrator (Carbon)' });
  const claudeMenuItem = makeNode('div', {
    className: 'agy-overlay-item text-secondary-foreground hover:text-foreground',
    attrs: { role: 'menuitem', 'data-ces-model-selected': 'false' },
  });
  const claudeLead = makeNode('span', { className: 'flex items-center gap-1.5 min-w-0' });
  const claudeName = makeNode('span', { attrs: { 'data-testid': 'model-selector-effort-group' }, text: 'Claude Sonnet 4.6' });
  const claudeBadge = makeNode('span', { className: 'rounded-full', text: '新建' });
  claudeLead.appendChild(claudeName);
  claudeMenuItem.appendChild(claudeLead);
  claudeMenuItem.appendChild(claudeBadge);
  const usageMenuItem = makeNode('div', { className: 'agy-overlay-item', attrs: { role: 'menuitem' }, text: '查看用量明细' });
  const cesSec = makeNode('div', { className: 'ces-ag-section' });
  const cesRow = makeNode('div', { className: 'ces-ag-effort-row' });
  cesSec.appendChild(cesRow);
  modelPanel.appendChild(hoverHydrogenOpt);
  modelPanel.appendChild(orchOpt);
  modelPanel.appendChild(claudeMenuItem);
  modelPanel.appendChild(usageMenuItem);
  modelPanel.appendChild(cesSec);
  body.appendChild(modelPanel);

  // Telemetry bar is mounted dynamically inside footer by inline-fallback when standalone (__prismFallback)

  docRef = {
    documentElement: html,
    head,
    body,
    hidden: false,
    defaultView: null,
    createElement: (t) => makeNode(t),
    getElementById: (id) => html.getElementById(id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };

  const sandbox = {
    window: null,
    globalThis: null,
    document: docRef,
    devicePixelRatio: 1,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/' },
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } },
    agPulseHost: {
      __prismFallback: true,
      async getMetrics() {
        return {
          speed: {
            tps: 68.5,
            latestTps: 72.4,
            ttftSeconds: 0.34,
            modelSeconds: 4.2,
            toolSeconds: 1.4,
            context: { usedTokens: 107520, maxTokens: 256000, usedFraction: 0.42, model: 'Gemini 4 Carbon' },
          },
        };
      },
    },
    addEventListener(ev, cb) { if (!winListeners.has(ev)) winListeners.set(ev, []); winListeners.get(ev).push(cb); },
    removeEventListener(ev, cb) { const a = winListeners.get(ev); if (a) { const i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn) => { const id = setTimeout(() => fn(typeof fakeNow === 'number' ? fakeNow : Date.now()), 8); timers.add(id); return id; },
    cancelAnimationFrame: (id) => { timers.delete(id); clearTimeout(id); },
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    Uint8ClampedArray,
    Math, Date, JSON, Map, Set, WeakMap, WeakSet, Array, Object, String, Number, Boolean, Promise, Uint8Array, Uint32Array, Int32Array, Float32Array, Intl, RegExp, Error, TypeError, encodeURIComponent, parseInt, parseFloat, isFinite, isNaN,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  docRef.defaultView = sandbox;

  try {
    const zhCfg = { ...cdp.DEFAULT_CONFIG, language: 'zh-CN' };
    const res = vm.runInNewContext(cdp.buildInjectExpression(zhCfg), sandbox);
    assert.equal(res.status, 'ok');
    // Load Channel 10 Mascot, Channel 12 Home Studio, Channel 9 Settings & Phase 3B offloaded Channels 13~16 on demand
    vm.runInNewContext(cdp.buildMascotChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildHomeStudioChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildSettingsChannelExpression(), sandbox);
    vm.runInNewContext(cdp.buildTelemetryChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildEffortSliderChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildWorkbenchEnhancerChannelExpression(zhCfg), sandbox);
    vm.runInNewContext(cdp.buildContextMenuChannelExpression(zhCfg), sandbox);

    // 1. Dual mascot stage mounts 2 real actor canvases (Clawd & Cat, 96x84)
    const stageEl = card.querySelector('.ag-cs-crab');
    assert.ok(stageEl && stageEl.classList.contains('ag-cs-dual-stage'));
    const actorCanvases = stageEl.querySelectorAll('.ag-v2-mascot-canvas');
    assert.equal(actorCanvases.length, 2);
    assert.equal(actorCanvases[0].width, 96);
    assert.equal(actorCanvases[0].height, 84);
    assert.equal(sandbox.window.__agClaudeStyle.getState().hasDualRig, true);

    // 2. Legacy trigger/panel glyph injection is retired (native 2.38.0 model-selector-icon used), while model parsing stays active
    assert.equal(modelBtn.querySelector('.ag-cs-model-glyph'), null);
    assert.equal(sandbox.window.__agClaudeStyle.getState().modelInfo?.brand, 'antigravity');
    assert.equal(sandbox.window.__agClaudeStyle.getState().modelInfo?.tier, 'auto');

    // 3. Orchestrator effort bar stays locked & model-selector-panel rows inject zero legacy .ag-cs-panel-row-glyph
    const orchBar = modelPanel.querySelector('[data-testid="orchestrator-effort-bar"]');
    assert.ok(orchBar);
    assert.equal(modelPanel.getAttribute('data-ag-cs-orch-active'), '1');
    assert.equal(orchBar.getAttribute('data-row-hidden'), 'false');
    assert.equal(cesRow.getAttribute('data-row-hidden'), 'true');
    assert.equal(modelPanel.querySelectorAll('.ag-cs-panel-row-glyph').length, 0);
    assert.equal(claudeName.textContent, 'Claude Sonnet 4.6');
    assert.equal(claudeBadge.textContent, '新建');
    assert.equal(usageMenuItem.querySelector('.ag-cs-panel-row-glyph'), null, 'Non-model menu item must be skipped');

    // Verify live Base UI selection updates model state cleanly while keeping panel rows free of legacy glyphs
    orchOpt.setAttribute('data-selected', 'false');
    claudeMenuItem.setAttribute('data-ces-model-selected', 'true');
    claudeMenuItem.className = 'agy-overlay-item text-foreground';
    modelBtn.setAttribute('aria-label', 'Select model, current: Claude Sonnet 4.6');
    modelSpan.textContent = 'Claude Sonnet 4.6';
    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(sandbox.window.__agClaudeStyle.getState().modelInfo?.brand, 'claude');
    assert.equal(modelPanel.querySelectorAll('.ag-cs-panel-row-glyph').length, 0);
    claudeMenuItem.setAttribute('data-ces-model-selected', 'false');
    claudeMenuItem.className = 'agy-overlay-item text-secondary-foreground hover:text-foreground';

    // Switching to a normal model releases crystal controls and restores the native effort row.
    orchOpt.setAttribute('data-selected', 'false');
    hoverHydrogenOpt.setAttribute('data-selected', 'true');
    modelBtn.setAttribute('aria-label', 'Select model, current: Gemini 4 Hydrogen Extra');
    modelSpan.textContent = 'Gemini 4 Hydrogen Extra';
    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(sandbox.window.__agClaudeStyle.getState().modelInfo?.brand, 'gemini');
    assert.equal(sandbox.window.__agClaudeStyle.getState().modelInfo?.tier, 'xhigh');
    assert.equal(modelPanel.hasAttribute('data-ag-cs-orch-active'), false);
    assert.equal(modelPanel.querySelector('[data-testid="orchestrator-effort-bar"]'), null);
    assert.notEqual(cesRow.getAttribute('data-row-hidden'), 'true');
    assert.notEqual(cesRow.getAttribute('aria-hidden'), 'true');

    // Toggling composerRestyle keeps panel rows free of legacy glyphs
    sandbox.window.__agClaudeStyle.refreshConfig({ ...cdp.DEFAULT_CONFIG, composerRestyle: false });
    assert.equal(modelPanel.querySelectorAll('.ag-cs-panel-row-glyph').length, 0);
    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(modelPanel.querySelectorAll('.ag-cs-panel-row-glyph').length, 0);

    // 4. Thinking spark mounts on thinking-collapsible-trigger
    const spark = thinkTrig.querySelector('.ag-cs-thinking-spark');
    assert.ok(spark);
    assert.equal(spark.getAttribute('data-brand'), 'gemini');
    assert.equal(spark.getAttribute('data-state'), 'streaming');

    // 5. Window '[' keydown toggles sidebar collapsed attribute only outside editors
    for (const fn of winListeners.get('keydown') || []) {
      fn({ key: '[', target: editorEl });
    }
    assert.equal(html.hasAttribute('data-ag-cs-sidebar-collapsed'), false);
    for (const fn of winListeners.get('keydown') || []) {
      fn({ key: '[', target: body });
    }
    assert.equal(html.getAttribute('data-ag-cs-sidebar-collapsed'), '1');

    // 6. Prism #ag-prism-pulse-bar mounts in footer & shadowRoot bridges cleanly with vial rail & toggle button
    sandbox.window.__agClaudeStyle.refreshConfig({ ...cdp.DEFAULT_CONFIG, telemetryModule: 'on' });
    await new Promise((r) => setTimeout(r, 20));
    const pulseHost = docRef.getElementById('ag-prism-pulse-bar');
    const shadowRoot = pulseHost?.shadowRoot;
    const ctxCard = shadowRoot?.getElementById('context-card');
    assert.ok(pulseHost && shadowRoot && ctxCard, 'standalone inline-fallback must mount #ag-prism-pulse-bar');
    ctxCard.hidden = false;
    sandbox.window.__agCsPulseBridgeInst?.setVialEnabled?.(false);
    sandbox.window.__agCsPulseBridgeInst?.setVialEnabled?.(true);
    await sandbox.window.__agCsPulseBridgeInst?.sync?.();
    assert.equal(sandbox.window.__agClaudeStyle.getState().hasPulseBridge, true);
    assert.equal(pulseHost.getAttribute('data-pv-mode'), 'vial');
    assert.equal(ctxCard.getAttribute('data-ag-pulse-vial-mode'), 'vial');
    assert.ok(shadowRoot.querySelector('[data-ag-pulse-vial-toggle="1"]'));
    assert.ok(shadowRoot.querySelector('canvas[data-vial-canvas="true"]'));

    // 7. Full teardown via REMOVE_EXPRESSION restores host & cleans all v3.5.1 / v3.6 nodes
    vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
    assert.equal(html.hasAttribute('data-ag-cs-sidebar-collapsed'), false);
    assert.equal(card.querySelector('.ag-cs-crab'), null);
    assert.equal(modelBtn.querySelector('.ag-cs-model-glyph'), null);
    assert.equal(modelPanel.querySelectorAll('.ag-cs-panel-row-glyph').length, 0);
    assert.equal(orchOpt.textContent, 'Orchestrator (Carbon)');
    assert.equal(hoverHydrogenOpt.textContent, 'Gemini 4 Hydrogen Extra');
    assert.equal(modelPanel.querySelector('[data-testid="orchestrator-effort-bar"]'), null);
    assert.equal(modelPanel.hasAttribute('data-ag-cs-orch-active'), false);
    assert.equal(thinkTrig.querySelector('.ag-cs-thinking-spark'), null);
    assert.equal(docRef.getElementById('ag-prism-pulse-bar'), null);
    assert.equal(pulseHost.hasAttribute('data-pv-mode'), false);
    assert.equal(ctxCard.hasAttribute('data-ag-pulse-vial-mode'), false);
    assert.equal(shadowRoot.querySelector('[data-ag-pulse-vial-toggle="1"]'), null);
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('v3.6.1 auto-unfolds inner thinking & tool collapsibles idempotently and drives 4-state conversation horizon aura (< 690 KiB)', async () => {
  const injectExpr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  const totalBytes = Buffer.byteLength(injectExpr, 'utf8');
  assert.ok(totalBytes < 690 * 1024, `Expected total bundle < 690KB, got ${totalBytes}`);

  const timers = new Set();
  const winListeners = new Map();
  let fakeNow = 10000;
  let disposedGlowCount = 0;

  function makeCtx2D() {
    return {
      canvas: { width: 120, height: 80 },
      save() {},
      restore() {},
      clearRect() {},
      fillRect() {},
      strokeRect() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arc() {},
      arcTo() {},
      roundRect() {},
      setLineDash() {},
      ellipse() {},
      quadraticCurveTo() {},
      bezierCurveTo() {},
      clip() {},
      fill() {},
      stroke() {},
      translate() {},
      rotate() {},
      scale() {},
      setTransform() {},
      drawImage() {},
      fillText() {},
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
      createImageData(w, h) {
        return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h };
      },
      getImageData(x, y, w, h) {
        return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h };
      },
      putImageData() {},
    };
  }

  let docRef = null;
  function makeNode(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const listeners = new Map();
    const children = [];

    const matchesSimple = (node, simple) => {
      let rest = simple.trim();
      if (!rest) return false;
      const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
      if (tagMatch) {
        if (node.tagName !== tagMatch[0].toUpperCase()) return false;
        rest = rest.slice(tagMatch[0].length);
      }
      while (rest.length > 0) {
        if (rest[0] === '#') {
          const m = /^#((?:\\.|[a-zA-Z0-9_-])+)/.exec(rest);
          if (!m || node.id !== m[1].replace(/\\/g, '')) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '.') {
          const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
          if (!m || !node.classList.contains(m[1])) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '[') {
          const m = /^\[([^\]=]+)(?:="([^"]*)")?\]/.exec(rest);
          if (!m) return false;
          const ok = m[2] === undefined ? node.hasAttribute(m[1]) : node.getAttribute(m[1]) === m[2];
          if (!ok) return false;
          rest = rest.slice(m[0].length);
        } else {
          return false;
        }
      }
      return true;
    };

    const matchesChain = (node, selector) =>
      selector.split(',').some((part) => {
        const tokens = part.trim().split(/\s+/).filter(Boolean);
        if (tokens.length === 0 || !matchesSimple(node, tokens[tokens.length - 1])) return false;
        let cur = node.parentElement;
        let idx = tokens.length - 2;
        while (cur && idx >= 0) {
          if (matchesSimple(cur, tokens[idx])) idx--;
          cur = cur.parentElement;
        }
        return idx < 0;
      });

    const node = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      id: attrs.get('id') || opts.id || '',
      dataset: {},
      get ownerDocument() { return docRef; },
      children,
      parentElement: null,
      parentNode: null,
      isConnected: true,
      hidden: false,
      disabled: false,
      _text: opts.text || '',
      _clicks: 0,
      clientWidth: 960,
      clientHeight: 640,
      width: 120,
      height: 80,
      style: {
        _props: {},
        display: '',
        visibility: '',
        opacity: '',
        setProperty(k, v) { this._props[k] = String(v); },
        getPropertyValue(k) { return this._props[k] || ''; },
        removeProperty(k) { delete this._props[k]; },
      },
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      get className() { return Array.from(classes).join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      get textContent() { return children.length ? children.map((c) => c.textContent).join('') : this._text; },
      set textContent(v) { children.length = 0; this._text = String(v); },
      set innerHTML(h) { children.length = 0; this._html = String(h); },
      get innerHTML() { return this._html || ''; },
      get childElementCount() { return children.length; },
      get firstChild() { return children[0] || null; },
      get lastElementChild() { return children[children.length - 1] || null; },
      get nextElementSibling() {
        if (!this.parentElement) return null;
        const i = this.parentElement.children.indexOf(this);
        return i >= 0 ? this.parentElement.children[i + 1] || null : null;
      },
      get nextSibling() { return this.nextElementSibling; },
      appendChild(c) { c.parentElement = this; c.parentNode = this; children.push(c); return c; },
      insertBefore(c, ref) {
        c.parentElement = this;
        c.parentNode = this;
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, c);
        else children.push(c);
        return c;
      },
      removeChild(c) {
        const i = children.indexOf(c);
        if (i >= 0) children.splice(i, 1);
        c.parentElement = null;
        c.parentNode = null;
        c.isConnected = false;
        return c;
      },
      remove() { if (this.parentElement) this.parentElement.removeChild(this); },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') node.id = String(v);
        if (k === 'class') node.className = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) {
        if (k === 'webglcontextlost') disposedGlowCount++;
        attrs.delete(k);
      },
      toggleAttribute(k, f) {
        const on = f === undefined ? !attrs.has(k) : Boolean(f);
        if (on) attrs.set(k, ''); else attrs.delete(k);
        return on;
      },
      click() {
        this._clicks += 1;
        if (this.hasAttribute('aria-expanded')) {
          this.setAttribute('aria-expanded', this.getAttribute('aria-expanded') === 'true' ? 'false' : 'true');
        }
      },
      addEventListener(ev, cb) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(cb); },
      removeEventListener(ev, cb) {
        if (ev === 'webglcontextlost') disposedGlowCount++;
        const a = listeners.get(ev);
        if (a) { const i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); }
      },
      getContext(kind) { return kind === '2d' ? makeCtx2D() : null; },
      getBoundingClientRect() { return { left: 0, top: 0, right: 960, bottom: 640, width: 960, height: 640 }; },
      closest(sel) { let cur = this; while (cur) { if (matchesChain(cur, sel)) return cur; cur = cur.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children) { if (matchesChain(c, sel)) out.push(c); walk(c); } };
        walk(this);
        return out;
      },
      getElementById(id) {
        const find = (n) => (n.id === id ? n : n.children.map(find).find(Boolean) || null);
        return find(this);
      },
    };
    return node;
  }

  const html = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body', { className: 'theme-dark' });
  html.appendChild(head);
  html.appendChild(body);

  const stageWrap = makeNode('div', { className: 'conv-shell' });
  const convView = makeNode('div', { attrs: { 'data-testid': 'conversation-view' } });

  // Build 2-tier worked-for collapsible structure
  const turnWrap = makeNode('div');
  const workedBtn = makeNode('button', {
    attrs: { 'data-testid': 'worked-for-collapsible', 'aria-expanded': 'false' },
    text: 'Worked for 12s',
  });
  const workedBody = makeNode('div');
  const thinkChild = makeNode('button', {
    attrs: { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'false' },
    text: 'Thought for 6s',
  });
  const toolChild = makeNode('button', {
    attrs: { 'data-testid': 'tool-group-collapsible', 'aria-expanded': 'false' },
    text: 'Ran 3 tools',
  });
  workedBody.appendChild(thinkChild);
  workedBody.appendChild(toolChild);
  turnWrap.appendChild(workedBtn);
  turnWrap.appendChild(workedBody);
  convView.appendChild(turnWrap);

  // Composer with send-button initially
  const inputBox = makeNode('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const card = makeNode('div', { className: 'surface-composer-card' });
  const sendBtn = makeNode('button', { attrs: { 'data-testid': 'send-button' } });
  card.appendChild(sendBtn);
  inputBox.appendChild(card);
  convView.appendChild(inputBox);
  stageWrap.appendChild(convView);
  body.appendChild(stageWrap);

  docRef = {
    documentElement: html,
    head,
    body,
    hidden: false,
    defaultView: null,
    createElement: (t) => makeNode(t),
    getElementById: (id) => html.getElementById(id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };

  const sandbox = {
    window: null,
    globalThis: null,
    document: docRef,
    devicePixelRatio: 1,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/c/12345678-1234-1234-1234-1234567890ab' },
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } },
    addEventListener(ev, cb) { if (!winListeners.has(ev)) winListeners.set(ev, []); winListeners.get(ev).push(cb); },
    removeEventListener(ev, cb) { const a = winListeners.get(ev); if (a) { const i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn) => { const id = setTimeout(() => fn(typeof fakeNow === 'number' ? fakeNow : Date.now()), 8); timers.add(id); return id; },
    cancelAnimationFrame: (id) => { timers.delete(id); clearTimeout(id); },
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => fakeNow },
    Uint8ClampedArray,
    Math, Date, JSON, Map, Set, WeakMap, WeakSet, Array, Object, String, Number, Boolean, Promise, Uint8Array, Uint32Array, Int32Array, Float32Array, Intl, RegExp, Error, TypeError, Function, encodeURIComponent, parseInt, parseFloat, isFinite, isNaN,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  docRef.defaultView = sandbox;

  try {
    const res = vm.runInNewContext(injectExpr, sandbox);
    assert.equal(res.status, 'ok');

    // 1. Conversation aura mounts idempotently at convView.parentElement head in 'idle' phase
    const auraHost = stageWrap.querySelector('.ag-cs-conv-aura-host');
    assert.ok(auraHost, 'Expected .ag-cs-conv-aura-host mounted on conversation parent');
    assert.equal(stageWrap.firstChild, auraHost);
    assert.ok(auraHost.querySelector('canvas.ag-cs-conv-glow'));
    assert.equal(sandbox.window.__agClaudeStyle.getState().hasConvAura, true);
    assert.equal(sandbox.window.__agClaudeStyle.getState().convAuraPhase, 'idle');

    // 2. While worked-for-collapsible is collapsed, inner triggers stay untouched
    assert.equal(thinkChild.getAttribute('aria-expanded'), 'false');
    assert.equal(toolChild.getAttribute('aria-expanded'), 'false');
    assert.equal(thinkChild._clicks, 0);
    assert.equal(toolChild._clicks, 0);

    // 3. Opening worked-for-collapsible auto-unfolds tool-group-collapsible ONLY, keeping thinking collapsed by default
    workedBtn.setAttribute('aria-expanded', 'true');
    for (const fn of winListeners.get('click') || []) {
      fn({ target: workedBtn });
    }
    await new Promise((r) => setTimeout(r, 42));
    assert.equal(workedBtn.getAttribute('data-ag-cs-outer-open'), '1');
    assert.equal(thinkChild.getAttribute('aria-expanded'), 'false', 'Thinking block must stay collapsed by default');
    assert.equal(toolChild.getAttribute('aria-expanded'), 'true', 'Tool group must auto-unfold to avoid 3-tier nesting');
    assert.equal(thinkChild.hasAttribute('data-ag-cs-auto-unfolded'), false);
    assert.equal(toolChild.getAttribute('data-ag-cs-auto-unfolded'), '1');
    assert.equal(thinkChild._clicks, 0);
    assert.equal(toolChild._clicks, 1);

    // 4. Respect manual collapse: user folds toolChild back -> subsequent sync() MUST NOT re-open it
    toolChild.click();
    assert.equal(toolChild.getAttribute('aria-expanded'), 'false');
    sandbox.window.__agClaudeStyle.sync();
    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(toolChild.getAttribute('aria-expanded'), 'false');
    assert.equal(toolChild._clicks, 2, 'Plugin must never override manual secondary collapse');

    // 5. Reset mechanism: closing outer worked-for-collapsible and re-opening allows fresh auto-unfold of toolChild
    workedBtn.setAttribute('aria-expanded', 'false');
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(workedBtn.hasAttribute('data-ag-cs-outer-open'), false);
    assert.equal(toolChild.hasAttribute('data-ag-cs-auto-unfolded'), false);
    workedBtn.setAttribute('aria-expanded', 'true');
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(toolChild.getAttribute('aria-expanded'), 'true');
    assert.equal(thinkChild.getAttribute('aria-expanded'), 'false');

    // 6. 4-State Conversation Aura transitions: idle -> start -> running -> complete -> idle
    const cancelBtn = makeNode('button', { attrs: { 'data-testid': 'input-cancel-button' } });
    card.appendChild(cancelBtn);
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(sandbox.window.__agClaudeStyle.getState().convAuraPhase, 'start');
    assert.equal(auraHost.getAttribute('data-aura-phase'), 'start');

    // Advance past 1.15s start surge -> enters steady running state
    fakeNow += 1200;
    assert.equal(sandbox.window.__agClaudeStyle.getState().convAuraPhase, 'running');
    assert.equal(auraHost.getAttribute('data-aura-phase'), 'running');

    // Cancel button disappears -> enters 1.40s complete chime state
    cancelBtn.remove();
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(sandbox.window.__agClaudeStyle.getState().convAuraPhase, 'complete');
    assert.equal(auraHost.getAttribute('data-aura-phase'), 'complete');

    // Advance past 1.40s complete chime -> settles back to quiet idle state
    fakeNow += 1450;
    assert.equal(sandbox.window.__agClaudeStyle.getState().convAuraPhase, 'idle');
    assert.equal(auraHost.getAttribute('data-aura-phase'), 'idle');

    // Clicking send-button also sparks start surge immediately
    for (const fn of winListeners.get('click') || []) {
      fn({ target: sendBtn });
    }
    assert.equal(sandbox.window.__agClaudeStyle.getState().convAuraPhase, 'start');

    // 7. REMOVE_EXPRESSION disposes aura and cleans all DOM nodes & marker attributes
    vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
    assert.equal(stageWrap.querySelector('.ag-cs-conv-aura-host'), null);
    assert.ok(disposedGlowCount >= 1, 'Expected glow.dispose() to clean up canvas listeners');
    assert.equal(workedBtn.hasAttribute('data-ag-cs-outer-open'), false);
    assert.equal(thinkChild.hasAttribute('data-ag-cs-auto-unfolded'), false);
    assert.equal(toolChild.hasAttribute('data-ag-cs-auto-unfolded'), false);
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('v3.7 orchestrates 4-tier motionLevel, Hero A~E optical transitions, dual-track streaming 250ms unwrap, cryo-lens, and lossless host icons', async () => {
  const injectExpr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  const timers = new Set();
  const winListeners = new Map();
  const docListeners = new Map();
  const activeObservers = [];
  let fakeNow = 20000;

  function makeCtx2D() {
    return {
      canvas: { width: 200, height: 120 },
      save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
      beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
      roundRect() {}, setLineDash() {}, ellipse() {}, quadraticCurveTo() {}, bezierCurveTo() {},
      clip() {}, fill() {}, stroke() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
      drawImage() {}, fillText() {},
      createLinearGradient() { return { addColorStop() {} }; },
      createRadialGradient() { return { addColorStop() {} }; },
      createImageData(w, h) { return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h }; },
      getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h }; },
      putImageData() {},
    };
  }

  let docRef = null;
  function makeTextNode(text) {
    return {
      nodeType: 3,
      nodeName: '#text',
      parentNode: null,
      parentElement: null,
      nodeValue: String(text ?? ''),
      get textContent() { return this.nodeValue; },
      set textContent(v) { this.nodeValue = String(v ?? ''); },
      get nextSibling() {
        if (!this.parentNode) return null;
        const arr = this.parentNode.childNodes;
        const i = arr.indexOf(this);
        return i >= 0 ? arr[i + 1] || null : null;
      },
    };
  }

  function makeNode(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const listeners = new Map();
    const childNodes = [];
    let rectBox = opts.rect || { left: 100, top: 200, right: 500, bottom: 260, width: 400, height: 60 };

    const matchesSimple = (node, simple) => {
      if (!node || node.nodeType !== 1) return false;
      let rest = simple.trim();
      if (!rest) return false;
      const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
      if (tagMatch) {
        if (node.tagName !== tagMatch[0].toUpperCase()) return false;
        rest = rest.slice(tagMatch[0].length);
      }
      while (rest.length > 0) {
        if (rest[0] === '#') {
          const m = /^#((?:\\.|[a-zA-Z0-9_-])+)/.exec(rest);
          if (!m || node.id !== m[1].replace(/\\/g, '')) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '.') {
          const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
          if (!m || !node.classList.contains(m[1])) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '[') {
          const m = /^\[([^\]=]+)(?:="([^"]*)")?\]/.exec(rest);
          if (!m) return false;
          const ok = m[2] === undefined ? node.hasAttribute(m[1]) : node.getAttribute(m[1]) === m[2];
          if (!ok) return false;
          rest = rest.slice(m[0].length);
        } else {
          return false;
        }
      }
      return true;
    };

    const matchesChain = (node, selector) =>
      selector.split(',').some((part) => {
        const tokens = part.trim().split(/\s+/).filter(Boolean);
        if (tokens.length === 0 || !matchesSimple(node, tokens[tokens.length - 1])) return false;
        let cur = node.parentElement;
        let idx = tokens.length - 2;
        while (cur && idx >= 0) {
          if (matchesSimple(cur, tokens[idx])) idx--;
          cur = cur.parentElement;
        }
        return idx < 0;
      });

    const node = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      id: attrs.get('id') || opts.id || '',
      dataset: {},
      get ownerDocument() { return docRef; },
      childNodes,
      get children() { return childNodes.filter((n) => n.nodeType === 1); },
      parentElement: null,
      parentNode: null,
      isConnected: true,
      hidden: false,
      disabled: false,
      scrollTop: 0,
      clientWidth: rectBox.width || 960,
      clientHeight: rectBox.height || 640,
      width: 120,
      height: 80,
      _setRect(r) { rectBox = r; },
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = String(v); },
        getPropertyValue(k) { return this._props[k] || ''; },
        removeProperty(k) { delete this._props[k]; },
      },
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
      },
      get className() { return Array.from(classes).join(' '); },
      set className(v) { classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      get textContent() { return childNodes.map((c) => c.textContent).join(''); },
      set textContent(v) {
        childNodes.length = 0;
        const s = String(v ?? '');
        if (s.length > 0) this.appendChild(makeTextNode(s));
      },
      set innerHTML(h) {
        childNodes.length = 0;
        this._html = String(h ?? '');
      },
      get innerHTML() { return this._html || ''; },
      get childElementCount() { return this.children.length; },
      get firstChild() { return childNodes[0] || null; },
      get firstElementChild() { return this.children[0] || null; },
      get lastElementChild() { const ch = this.children; return ch[ch.length - 1] || null; },
      get nextSibling() {
        if (!this.parentNode) return null;
        const i = this.parentNode.childNodes.indexOf(this);
        return i >= 0 ? this.parentNode.childNodes[i + 1] || null : null;
      },
      get nextElementSibling() {
        if (!this.parentElement) return null;
        const elSibs = this.parentElement.children;
        const i = elSibs.indexOf(this);
        return i >= 0 ? elSibs[i + 1] || null : null;
      },
      get previousElementSibling() {
        if (!this.parentElement) return null;
        const elSibs = this.parentElement.children;
        const i = elSibs.indexOf(this);
        return i > 0 ? elSibs[i - 1] || null : null;
      },
      appendChild(c) {
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentElement = this;
        c.parentNode = this;
        c.isConnected = true;
        childNodes.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentElement = this;
        c.parentNode = this;
        c.isConnected = true;
        const idx = ref ? childNodes.indexOf(ref) : -1;
        if (idx >= 0) childNodes.splice(idx, 0, c);
        else childNodes.push(c);
        return c;
      },
      removeChild(c) {
        const i = childNodes.indexOf(c);
        if (i >= 0) childNodes.splice(i, 1);
        c.parentElement = null;
        c.parentNode = null;
        c.isConnected = false;
        return c;
      },
      remove() { if (this.parentNode) this.parentNode.removeChild(this); },
      normalize() {
        for (let i = 0; i < childNodes.length; i++) {
          const cur = childNodes[i];
          if (cur.nodeType === 3) {
            if (!cur.nodeValue) {
              childNodes.splice(i, 1);
              i--;
              continue;
            }
            while (i + 1 < childNodes.length && childNodes[i + 1].nodeType === 3) {
              cur.nodeValue += childNodes[i + 1].nodeValue;
              childNodes[i + 1].parentNode = null;
              childNodes[i + 1].parentElement = null;
              childNodes.splice(i + 1, 1);
            }
          }
        }
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') node.id = String(v);
        if (k === 'class') node.className = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      toggleAttribute(k, f) {
        const on = f === undefined ? !attrs.has(k) : Boolean(f);
        if (on) attrs.set(k, ''); else attrs.delete(k);
        return on;
      },
      animate(kf, o) {
        this._lastAnim = { kf, o };
        return { finished: Promise.resolve(), cancel() {}, commitStyles() {} };
      },
      addEventListener(ev, cb) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(cb); },
      removeEventListener(ev, cb) {
        const a = listeners.get(ev);
        if (a) { const i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); }
      },
      dispatch(ev, payload = {}) {
        const evObj = { type: ev, target: this, ...payload };
        for (const cb of listeners.get(ev) || []) cb(evObj);
      },
      matches(sel) { return matchesChain(this, sel); },
      getContext(kind) { return kind === '2d' ? makeCtx2D() : null; },
      getBoundingClientRect() { return { ...rectBox }; },
      closest(sel) { let cur = this; while (cur) { if (matchesChain(cur, sel)) return cur; cur = cur.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children) { if (matchesChain(c, sel)) out.push(c); walk(c); } };
        walk(this);
        return out;
      },
      getElementById(id) {
        const find = (n) => (n.id === id ? n : n.children.map(find).find(Boolean) || null);
        return find(this);
      },
    };
    if (opts.text) node.textContent = opts.text;
    return node;
  }

  const html = makeNode('html');
  const head = makeNode('head');
  const body = makeNode('body', { className: 'theme-dark' });
  html.appendChild(head);
  html.appendChild(body);

  // Sidebar with 2 conversation rows + real host <a data-testid="new-conversation-button"> & non-sidebar buttons
  const sidebar = makeNode('aside', { rect: { left: 0, top: 0, right: 240, bottom: 800, width: 240, height: 800 } });
  const newConvBtn = makeNode('a', { attrs: { 'data-testid': 'new-conversation-button', href: '/' } });
  newConvBtn.appendChild(makeNode('svg', { attrs: { width: '16', height: '16' } }));
  const sidebarToggleBtn = makeNode('button', { attrs: { 'data-testid': 'sidebar-toggle-button' } });
  sidebarToggleBtn.appendChild(makeNode('svg', { attrs: { width: '16', height: '16' } }));
  const addProjBtn = makeNode('button', {
    attrs: { 'data-testid': 'sidebar-add-project-button', 'aria-label': '新建项目', 'data-ag-cs-icon-injected': 'panel-left' },
  });
  addProjBtn.appendChild(makeNode('svg', { className: 'ag-anim-icon' }));
  addProjBtn.appendChild(makeNode('svg', { attrs: { width: '16', height: '16', hidden: '', 'data-ag-cs-orig-svg': '1' } }));
  const overviewToggleBtn = makeNode('button', {
    attrs: { 'data-testid': 'toggle-overview-panel', 'aria-label': '切换概览面板' },
  });
  overviewToggleBtn.appendChild(makeNode('svg', { attrs: { width: '16', height: '16' } }));
  const autoBtn = makeNode('button', { attrs: { 'data-testid': 'automations-button' } });
  autoBtn.appendChild(makeNode('svg', { attrs: { width: '16', height: '16' } }));
  const copyMsgBtn = makeNode('button', { attrs: { 'aria-label': 'Copy message' } });
  copyMsgBtn.appendChild(makeNode('svg', { attrs: { width: '15', height: '15' } }));
  // B7-15 ②: 最右侧辅助栏开关必须渲染右轨 panel-right；[data-side-panel-body] 内部抽屉按钮严禁被全局侧栏规则劫持
  const auxSidebarBtn = makeNode('button', { attrs: { 'data-testid': 'toggle-aux-sidebar' } });
  auxSidebarBtn.appendChild(makeNode('svg', { attrs: { width: '15', height: '15' } }));
  const sidePanelBody = makeNode('div', { attrs: { 'data-side-panel-body': 'true' } });
  const spbDrawerBtn = makeNode('button', { attrs: { 'aria-label': 'Toggle side panel' } });
  spbDrawerBtn.appendChild(makeNode('svg', { className: 'lucide lucide-panel-left', attrs: { width: '15', height: '15' } }));
  const spbZhBtn = makeNode('button', { attrs: { 'aria-label': '切换侧边栏' } });
  spbZhBtn.appendChild(makeNode('svg', { attrs: { width: '15', height: '15' } }));
  const spbTidBtn = makeNode('button', { attrs: { 'data-testid': 'sidebar-toggle' } });
  spbTidBtn.appendChild(makeNode('svg', { attrs: { width: '15', height: '15' } }));
  sidePanelBody.appendChild(spbDrawerBtn);
  sidePanelBody.appendChild(spbZhBtn);
  sidePanelBody.appendChild(spbTidBtn);
  sidebar.appendChild(newConvBtn);
  sidebar.appendChild(sidebarToggleBtn);
  sidebar.appendChild(addProjBtn);
  sidebar.appendChild(overviewToggleBtn);
  sidebar.appendChild(autoBtn);
  sidebar.appendChild(copyMsgBtn);
  sidebar.appendChild(auxSidebarBtn);
  sidebar.appendChild(sidePanelBody);

  const rowList = makeNode('div', { rect: { left: 8, top: 100, right: 232, bottom: 500, width: 224, height: 400 } });
  const row0 = makeNode('div', {
    attrs: { 'data-testid': 'conversation-row-sidebar', 'data-selected': 'true' },
    rect: { left: 8, top: 110, right: 232, bottom: 138, width: 224, height: 28 },
  });
  const row1 = makeNode('div', {
    attrs: { 'data-testid': 'conversation-row-sidebar', 'data-selected': 'false' },
    rect: { left: 8, top: 144, right: 232, bottom: 172, width: 224, height: 28 },
  });
  rowList.appendChild(row0);
  rowList.appendChild(row1);
  sidebar.appendChild(rowList);
  body.appendChild(sidebar);

  // Start on .agy-home for Hero A liftoff test
  const stageShell = makeNode('div', { rect: { left: 240, top: 0, right: 1280, bottom: 800, width: 1040, height: 800 } });
  const home = makeNode('div', { className: 'agy-home', rect: { left: 240, top: 0, right: 1280, bottom: 800, width: 1040, height: 800 } });
  const homeGreet = makeNode('div', { attrs: { 'data-testid': 'home-greeting' } });
  homeGreet.appendChild(makeNode('h1', { text: 'Hello' }));
  const homeInputBox = makeNode('div', {
    attrs: { 'data-testid': 'agent-input-box' },
    rect: { left: 420, top: 420, right: 1100, bottom: 510, width: 680, height: 90 },
  });
  const homeCard = makeNode('div', { className: 'surface-composer-card' });
  const homeSendBtn = makeNode('button', { attrs: { 'data-testid': 'input-send-button' } });
  homeSendBtn.appendChild(makeNode('svg', { attrs: { width: '15', height: '15' } }));
  homeCard.appendChild(homeSendBtn);
  homeInputBox.appendChild(homeCard);
  home.appendChild(homeGreet);
  home.appendChild(homeInputBox);
  stageShell.appendChild(home);
  body.appendChild(stageShell);

  // Settings dialog for motionLevel & group glide test
  const dialog = makeNode('div', { attrs: { role: 'dialog' }, rect: { left: 320, top: 100, right: 960, bottom: 700, width: 640, height: 600 } });
  const appPanel = makeNode('div', { className: 'p-6' });
  appPanel.appendChild(makeNode('h2', { text: '外观' }));
  appPanel.appendChild(makeNode('div', { className: 'space-y-2' }));
  dialog.appendChild(appPanel);
  body.appendChild(dialog);

  docRef = {
    documentElement: html,
    head,
    body,
    hidden: false,
    defaultView: null,
    createElement: (t) => makeNode(t),
    createTextNode: (t) => makeTextNode(t),
    getElementById: (id) => html.getElementById(id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener(ev, cb) { if (!docListeners.has(ev)) docListeners.set(ev, []); docListeners.get(ev).push(cb); },
    removeEventListener(ev, cb) { const a = docListeners.get(ev); if (a) { const i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); } },
  };

  const sandbox = {
    window: null,
    globalThis: null,
    document: docRef,
    innerWidth: 1280,
    innerHeight: 800,
    devicePixelRatio: 1,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/' },
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } },
    addEventListener(ev, cb) { if (!winListeners.has(ev)) winListeners.set(ev, []); winListeners.get(ev).push(cb); },
    removeEventListener(ev, cb) { const a = winListeners.get(ev); if (a) { const i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); } },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    MutationObserver: class {
      constructor(cb) { this.cb = cb; this.target = null; }
      observe(target, opts) { this.target = target; this.opts = opts; activeObservers.push(this); }
      disconnect() { const i = activeObservers.indexOf(this); if (i >= 0) activeObservers.splice(i, 1); this.target = null; }
    },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn) => { const id = setTimeout(() => fn(typeof fakeNow === 'number' ? fakeNow : Date.now()), 8); timers.add(id); return id; },
    cancelAnimationFrame: (id) => { timers.delete(id); clearTimeout(id); },
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => fakeNow },
    CSS: { supports: () => true },
    Uint8ClampedArray,
    Math, Date, JSON, Map, Set, WeakMap, WeakSet, Array, Object, String, Number, Boolean, Promise, Uint8Array, Uint32Array, Int32Array, Float32Array, Intl, RegExp, Error, TypeError, Function, encodeURIComponent, parseInt, parseFloat, isFinite, isNaN,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  docRef.defaultView = sandbox;

  const fireWinClick = (target) => {
    for (const cb of winListeners.get('click') || []) cb({ type: 'click', target });
  };
  const fireDocDown = (target, x = 400, y = 300) => {
    for (const cb of docListeners.get('pointerdown') || []) cb({ type: 'pointerdown', target, clientX: x, clientY: y, button: 0 });
  };

  try {
    const res = vm.runInNewContext(injectExpr, sandbox);
    assert.equal(res.status, 'ok');

    // 1. Default motionLevel = 'ultra' & host icons non-destructively hydrated (including <a data-testid="new-conversation-button">)
    assert.equal(html.getAttribute('data-ag-cs-motion'), 'ultra');
    assert.equal(newConvBtn.getAttribute('data-ag-cs-icon-injected'), 'sparkles-pen');
    assert.equal(sidebarToggleBtn.getAttribute('data-ag-cs-icon-injected'), 'panel-left');
    assert.equal(addProjBtn.hasAttribute('data-ag-cs-icon-injected'), false, 'sidebar-add-project-button must self-heal and never become panel-left');
    assert.equal(addProjBtn.querySelector('.ag-anim-icon'), null);
    assert.equal(addProjBtn.querySelector('svg')?.hasAttribute('hidden'), false);
    assert.equal(overviewToggleBtn.hasAttribute('data-ag-cs-icon-injected'), false, 'toggle-overview-panel must not become panel-left');
    assert.equal(autoBtn.getAttribute('data-ag-cs-icon-injected'), 'zap-bolt');
    assert.equal(homeSendBtn.getAttribute('data-ag-cs-icon-injected'), 'arrow-up-launch');
    assert.equal(copyMsgBtn.getAttribute('data-ag-cs-icon-injected'), 'copy-check');
    assert.ok(newConvBtn.querySelector('.ag-anim-icon'));
    assert.equal(newConvBtn.querySelector('[data-ag-cs-orig-svg]')?.hasAttribute('hidden'), true);

    // B7-15 ②: toggle-aux-sidebar -> panel-right (右轨 M14.8 4v16)；sidebar-toggle 保持 panel-left (左轨 M9.2 4v16)
    assert.equal(sidebarToggleBtn.getAttribute('data-ag-cs-icon-injected'), 'panel-left');
    assert.equal(auxSidebarBtn.getAttribute('data-ag-cs-icon-injected'), 'panel-right', 'toggle-aux-sidebar must render panel-right');
    assert.equal(auxSidebarBtn.querySelector('.ag-anim-icon')?.getAttribute('data-anim-icon'), 'panel-right');
    assert.equal(auxSidebarBtn.querySelector('.ag-anim-icon')?.classList.contains('ag-icon-panel-right'), true);
    assert.equal(sidebarToggleBtn.querySelector('.ag-anim-icon')?.classList.contains('ag-icon-panel-left'), true);
    assert.equal(auxSidebarBtn.querySelector('[data-ag-cs-orig-svg]')?.hasAttribute('hidden'), true);
    // [data-side-panel-body] 内部的子抽屉按钮：无论 lucide-panel-left 类、切换侧边栏文案还是 sidebar-toggle testid，一律不得注入
    for (const [label, btn] of [['lucide-panel-left', spbDrawerBtn], ['aria 切换侧边栏', spbZhBtn], ['testid sidebar-toggle', spbTidBtn]]) {
      assert.equal(btn.hasAttribute('data-ag-cs-icon-injected'), false, `[data-side-panel-body] inner button (${label}) must never be hijacked`);
      assert.equal(btn.querySelector('.ag-anim-icon'), null, `[data-side-panel-body] inner button (${label}) must keep its native icon`);
      assert.equal(btn.querySelector('svg')?.hasAttribute('hidden'), false, `[data-side-panel-body] inner button (${label}) native SVG must stay visible`);
    }

    // Clicking copy button plays check icon state
    fireWinClick(copyMsgBtn);
    assert.equal(copyMsgBtn.querySelector('.ag-anim-icon')?.getAttribute('data-icon-state'), 'check');

    // Settings Ch9 mounts lightweight Dock bridge & refreshConfig switches motionLevel tier; 'off' restores original host SVGs!
    vm.runInNewContext(cdp.buildSettingsChannelExpression(), sandbox);
    assert.ok(appPanel.querySelector('#ag-cs-settings-sec[data-ag-prism-settings-bridge="1"]'));
    sandbox.window.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, mascot: 'off', motionLevel: 'standard' });
    assert.equal(html.getAttribute('data-ag-cs-motion'), 'standard');
    sandbox.window.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, mascot: 'off', motionLevel: 'off' });
    assert.equal(html.getAttribute('data-ag-cs-motion'), 'off');
    assert.equal(newConvBtn.hasAttribute('data-ag-cs-icon-injected'), false, 'Motion off must restore original SVG');
    assert.equal(newConvBtn.querySelector('.ag-anim-icon'), null);
    sandbox.window.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, mascot: 'off', motionLevel: 'ultra' });
    assert.equal(html.getAttribute('data-ag-cs-motion'), 'ultra');
    assert.equal(newConvBtn.getAttribute('data-ag-cs-icon-injected'), 'sparkles-pen');

    // 2. Hero A: Liftoff from .agy-home -> formal [data-testid="conversation-view"]
    fireWinClick(homeSendBtn);
    home.remove();
    const convView = makeNode('div', {
      attrs: { 'data-testid': 'conversation-view' },
      rect: { left: 240, top: 0, right: 1280, bottom: 800, width: 1040, height: 800 },
    });
    const viewport = makeNode('div', { attrs: { 'data-testid': 'autoscroll-viewport' } });
    const turn0 = makeNode('div', { attrs: { 'data-testid': 'user-input-step' } });
    const turn1 = makeNode('div', { attrs: { 'data-testid': 'user-input-step' } });
    const firstBubble = makeNode('div', { attrs: { 'data-testid': 'user-message-bubble' }, text: 'Launch!' });
    turn0.appendChild(firstBubble);
    viewport.appendChild(turn0);
    viewport.appendChild(turn1);
    convView.appendChild(viewport);

    const navWrap = makeNode('div');
    const navTurn0 = makeNode('button', { attrs: { 'data-testid': 'conversation-navigator-turn', 'data-turn-index': '0' } });
    const navTurn1 = makeNode('button', { attrs: { 'data-testid': 'conversation-navigator-turn', 'data-turn-index': '1' } });
    navWrap.appendChild(navTurn0);
    navWrap.appendChild(navTurn1);
    convView.appendChild(navWrap);

    const convInputBox = makeNode('div', {
      attrs: { 'data-testid': 'agent-input-box' },
      rect: { left: 420, top: 700, right: 1100, bottom: 780, width: 680, height: 80 },
    });
    const convCard = makeNode('div', { className: 'surface-composer-card' });
    const modelTrigger = makeNode('button', {
      attrs: { 'data-testid': 'model-selector-trigger' },
      text: 'Gemini 4 Carbon High',
      rect: { left: 430, top: 702, right: 610, bottom: 730, width: 180, height: 28 },
    });
    convCard.appendChild(modelTrigger);
    convInputBox.appendChild(convCard);
    convView.appendChild(convInputBox);
    stageShell.appendChild(convView);

    sandbox.window.__agClaudeStyle.sync();
    const liftoffVeil = body.querySelector('.ag-cs-liftoff-veil');
    assert.ok(liftoffVeil, 'Expected .ag-cs-liftoff-veil mounted on Hero A liftoff');
    assert.ok(liftoffVeil.querySelector('.ag-cs-liftoff-ring'));
    assert.equal(liftoffVeil.style.getPropertyValue('--ag-lift-x'), '760px');
    assert.equal(liftoffVeil.style.getPropertyValue('--ag-lift-y'), '465px');
    assert.equal(firstBubble.getAttribute('data-ag-cs-liftoff-bubble'), '1');
    assert.ok(convInputBox._lastAnim, 'Expected FLIP spring dock animation on bottom agent-input-box');
    const stAfterLiftoff = sandbox.window.__agClaudeStyle.getState();
    assert.ok(
      stAfterLiftoff.convAuraOptics.strength > 0.05 && stAfterLiftoff.convAuraOptics.strength <= 0.15 && stAfterLiftoff.convAuraOptics.prism <= 0.05,
      `Expected 720ms lens-focus lift to start as whisper-thin cool mist without flash jump, got ${JSON.stringify(stAfterLiftoff.convAuraOptics)}`
    );
    fakeNow += 360;
    let stMidLiftoff = sandbox.window.__agClaudeStyle.getState();
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 15));
      stMidLiftoff = sandbox.window.__agClaudeStyle.getState();
      if (stMidLiftoff.convAuraOptics.strength > stAfterLiftoff.convAuraOptics.strength + 0.2 && stMidLiftoff.convAuraOptics.prism > stAfterLiftoff.convAuraOptics.prism + 0.1) break;
    }
    assert.ok(
      stMidLiftoff.convAuraOptics.strength > stAfterLiftoff.convAuraOptics.strength + 0.2 && stMidLiftoff.convAuraOptics.prism > stAfterLiftoff.convAuraOptics.prism + 0.1,
      `Expected 720ms lens-focus lift to bloom monotonically at 360ms, got ${JSON.stringify(stMidLiftoff.convAuraOptics)}`
    );
    fakeNow += 360;
    let stSettledLiftoff = sandbox.window.__agClaudeStyle.getState();
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 15));
      stSettledLiftoff = sandbox.window.__agClaudeStyle.getState();
      if (stSettledLiftoff.convAuraOptics.strength >= 0.30 && Math.abs(stSettledLiftoff.convAuraOptics.prism - 0.76) < 1e-6) break;
    }
    assert.ok(
      stSettledLiftoff.convAuraOptics.strength >= 0.30 &&
        stSettledLiftoff.convAuraOptics.strength <= 0.40 &&
        Math.abs(stSettledLiftoff.convAuraOptics.prism - 0.76) < 1e-6,
      `Expected 720ms lens-focus lift to settle crisply into subtle default dark aura (prism=0.76) at 720ms, got ${JSON.stringify(stSettledLiftoff.convAuraOptics)}`
    );

    // 3. Hero B2: Sidebar session switch -> .ag-cs-sidebar-glide-pill + data-ag-cs-stage-glide="up"
    row0.setAttribute('data-selected', 'false');
    row1.setAttribute('data-selected', 'true');
    sandbox.window.__agClaudeStyle.sync();
    assert.ok(body.querySelector('.ag-cs-sidebar-glide-pill'), 'Expected .ag-cs-sidebar-glide-pill on row switch');
    assert.equal(viewport.getAttribute('data-ag-cs-stage-glide'), 'up');

    row1.setAttribute('data-selected', 'false');
    row0.setAttribute('data-selected', 'true');
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(viewport.getAttribute('data-ag-cs-stage-glide'), 'down');

    // 4. Hero C: Changed files card caustic + >= 6000ms long-run completion caustic
    const changedHdr = makeNode('div', {
      attrs: { 'data-testid': 'changed-files-card-header' },
      rect: { left: 420, top: 260, right: 980, bottom: 300, width: 560, height: 40 },
    });
    viewport.appendChild(changedHdr);
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(changedHdr.getAttribute('data-ag-cs-caustic'), '1');

    // Short run (< 6000ms) MUST NOT trigger composer caustic
    const cancelBtn = makeNode('button', { attrs: { 'data-testid': 'input-cancel-button' } });
    convCard.appendChild(cancelBtn);
    sandbox.window.__agClaudeStyle.sync();
    fakeNow += 2500;
    cancelBtn.remove();
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(convCard.hasAttribute('data-ag-cs-caustic'), false, 'Short <6s run must not trigger composer caustic');

    // Long run (>= 6000ms) MUST trigger composer caustic
    convCard.appendChild(cancelBtn);
    sandbox.window.__agClaudeStyle.sync();
    fakeNow += 6500;

    // 5. While streaming in ultra tier: Dual-Track Streaming + 250ms pure-text unwrap guard!
    const thinkTrig = makeNode('button', {
      attrs: { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true' },
      text: 'Thinking...',
    });
    const thinkBody = makeNode('div');
    const proseArt = makeNode('div', { attrs: { 'data-testid': 'planner-response-text' } });
    const codePre = makeNode('pre');
    proseArt.appendChild(codePre);
    viewport.appendChild(thinkTrig);
    viewport.appendChild(thinkBody);
    viewport.appendChild(proseArt);
    sandbox.window.__agClaudeStyle.sync();

    assert.equal(thinkBody.getAttribute('data-ag-cs-thought-streaming'), '1');
    const streamObs = activeObservers.find((o) => o.target === convView);
    assert.ok(streamObs, 'Expected dedicated streaming MutationObserver attached to conversation-view');

    // Emit thought chunk, code line, and natural language prose paragraph
    const thoughtP = makeNode('p', { text: 'Analyzing optics...' });
    thinkBody.appendChild(thoughtP);
    const codeLine = makeNode('span', { text: 'const x = 42;' });
    codePre.appendChild(codeLine);
    const proseP = makeNode('p', { text: 'Hello crystal world' });
    proseArt.appendChild(proseP);
    fakeNow += 40;
    streamObs.cb([
      { type: 'childList', target: thinkBody, addedNodes: [thoughtP] },
      { type: 'childList', target: codePre, addedNodes: [codeLine] },
      { type: 'childList', target: proseArt, addedNodes: [proseP] },
    ]);

    assert.equal(thoughtP.classList.contains('ag-cs-thought-chunk'), true);
    assert.equal(codeLine.classList.contains('ag-cs-code-scan'), true, 'Code block additions must use zero-blur .ag-cs-code-scan');
    assert.equal(codeLine.querySelector('.ag-cs-stream-chunk'), null, 'Code block must NEVER be blurred with .ag-cs-stream-chunk');
    assert.equal(proseP.classList.contains('ag-cs-stream-chunk'), true, 'Natural prose element must be tagged with .ag-cs-stream-chunk');
    assert.equal(proseP.childNodes.length, 1, 'Must NEVER splice React TextNodes or insert wrapper spans');
    assert.equal(proseP.childNodes[0].nodeType, 3, 'React TextNode must remain untouched');
    assert.equal(proseP.textContent, 'Hello crystal world');

    // Wait > 250ms -> .ag-cs-stream-chunk class MUST auto-remove cleanly with zero DOM tree mutation!
    for (let w = 0; w < 24 && proseP.classList.contains('ag-cs-stream-chunk'); w++) {
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.equal(proseP.classList.contains('ag-cs-stream-chunk'), false, 'Stream chunk class must clear within 250ms');
    assert.equal(proseP.childNodes.length, 1);
    assert.equal(proseP.childNodes[0].nodeType, 3, 'Text node remains untouched');
    assert.equal(proseP.textContent, 'Hello crystal world');

    // Finish >= 6000ms run -> triggers Hero C composer caustic & cleans thought-streaming immediately
    cancelBtn.remove();
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(convCard.getAttribute('data-ag-cs-caustic'), '1', 'Long >=6s run completion must trigger composer caustic');
    assert.equal(thinkBody.hasAttribute('data-ag-cs-thought-streaming'), false);

    // 6. Hero D: Switching model signature triggers data-ag-cs-fiber-camp
    assert.equal(convCard.hasAttribute('data-ag-cs-fiber-camp'), false, 'Initial mount must not trigger fiber pulse');
    modelTrigger.textContent = 'Claude Opus 4.6 Thinking';
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(convCard.getAttribute('data-ag-cs-fiber-camp'), 'claude');

    modelTrigger.textContent = 'Orchestrator';
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(convCard.getAttribute('data-ag-cs-fiber-camp'), 'antigravity');

    // 7. Hero E: Clicking timeline navigator turn triggers sonar on its own split-pane conversation-view
    fireWinClick(navTurn1);
    assert.equal(turn1.getAttribute('data-ag-cs-sonar'), '1');
    assert.equal(turn0.hasAttribute('data-ag-cs-sonar'), false);

    const convViewRight = makeNode('div', { attrs: { 'data-testid': 'conversation-view' } });
    const rightTurn0 = makeNode('div', { attrs: { 'data-testid': 'user-input-step' } });
    const rightNav0 = makeNode('button', { attrs: { 'data-testid': 'conversation-navigator-turn', 'data-turn-index': '0' } });
    convViewRight.appendChild(rightTurn0);
    convViewRight.appendChild(rightNav0);
    stageShell.appendChild(convViewRight);
    fireWinClick(rightNav0);
    assert.equal(rightTurn0.getAttribute('data-ag-cs-sonar'), '1', 'Right split-pane navigator must target right pane turn');
    assert.equal(turn0.hasAttribute('data-ag-cs-sonar'), false, 'Left pane turn0 must not be hit by right pane navigator');
    convViewRight.remove();

    // 8. Anchor Cryo-Lens overlay origin & --ag-row-i stagger injection
    fireDocDown(modelTrigger, 520, 710);
    const overlay = makeNode('div', {
      className: 'agy-overlay',
      rect: { left: 420, top: 440, right: 740, bottom: 700, width: 320, height: 260 },
    });
    for (let i = 0; i < 4; i++) {
      overlay.appendChild(makeNode('div', { attrs: { role: 'menuitem' }, text: `Item ${i}` }));
    }
    body.appendChild(overlay);
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(overlay.style.getPropertyValue('--ag-origin-x'), '100px');
    assert.equal(overlay.style.getPropertyValue('--ag-origin-y'), '276px');
    assert.equal(overlay.children[0].style.getPropertyValue('--ag-row-i'), '0');
    assert.equal(overlay.children[3].style.getPropertyValue('--ag-row-i'), '3');

    // 9. Hero B1: Returning from formal conversation -> .agy-home triggers tide swell
    convView.remove();
    stageShell.appendChild(home);
    sandbox.window.__agClaudeStyle.sync();
    assert.equal(sandbox.window.__agClaudeStyle.getState().hasRipple, true);

    // Clean teardown via REMOVE_EXPRESSION
    vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
    assert.equal(html.hasAttribute('data-ag-cs-motion'), false);
    assert.equal(body.querySelector('.ag-cs-liftoff-veil'), null);
    assert.equal(body.querySelector('.ag-cs-sidebar-glide-pill'), null);
    assert.equal(newConvBtn.hasAttribute('data-ag-cs-icon-injected'), false);
    assert.equal(newConvBtn.querySelector('.ag-anim-icon'), null);
    assert.equal(newConvBtn.querySelector('svg')?.hasAttribute('hidden'), false);
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('Prism v1.0 regression guard: Thought Translator overlay (.ag-prism-thought-overlay & .ag-prism-thought-raw-toggle) suffers 0 child mutations, 0 normalize, and 0 flicker; lightPreset & 0fps idle aura sleep work cleanly', async () => {
  const injectExpr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  const timers = new Set();
  const activeObservers = [];
  let fakeNow = 50000;

  let docRef = null;
  function makeTextNode(text) {
    return {
      nodeType: 3,
      nodeName: '#text',
      parentNode: null,
      parentElement: null,
      nodeValue: String(text ?? ''),
      get textContent() { return this.nodeValue; },
      set textContent(v) { this.nodeValue = String(v ?? ''); },
      get nextSibling() {
        if (!this.parentNode) return null;
        const arr = this.parentNode.childNodes;
        const i = arr.indexOf(this);
        return i >= 0 ? arr[i + 1] || null : null;
      },
    };
  }

  function makeNode(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
    const listeners = new Map();
    const childNodes = [];
    let rectBox = opts.rect || { left: 0, top: 0, right: 1000, bottom: 750, width: 1000, height: 750 };

    const matchesSimple = (node, simple) => {
      if (!node || node.nodeType !== 1) return false;
      let rest = simple.trim();
      if (!rest) return false;
      const tagMatch = /^[a-zA-Z0-9_-]+/.exec(rest);
      if (tagMatch) {
        if (node.tagName !== tagMatch[0].toUpperCase()) return false;
        rest = rest.slice(tagMatch[0].length);
      }
      while (rest.length > 0) {
        if (rest[0] === '#') {
          const m = /^#((?:\\.|[a-zA-Z0-9_-])+)/.exec(rest);
          if (!m || node.id !== m[1].replace(/\\/g, '')) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '.') {
          const m = /^\.([a-zA-Z0-9_-]+)/.exec(rest);
          if (!m || !node.classList.contains(m[1])) return false;
          rest = rest.slice(m[0].length);
        } else if (rest[0] === '[') {
          const m = /^\[([^\]=]+)(?:="([^"]*)")?\]/.exec(rest);
          if (!m) return false;
          const ok = m[2] === undefined ? node.hasAttribute(m[1]) : node.getAttribute(m[1]) === m[2];
          if (!ok) return false;
          rest = rest.slice(m[0].length);
        } else {
          return false;
        }
      }
      return true;
    };

    const matchesChain = (node, selector) =>
      selector.split(',').some((part) => {
        const tokens = part.trim().split(/\s+/).filter(Boolean);
        if (tokens.length === 0 || !matchesSimple(node, tokens[tokens.length - 1])) return false;
        let cur = node.parentElement;
        let idx = tokens.length - 2;
        while (cur && idx >= 0) {
          if (matchesSimple(cur, tokens[idx])) idx--;
          cur = cur.parentElement;
        }
        return idx < 0;
      });

    const node = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      id: attrs.get('id') || opts.id || '',
      dataset: {},
      get ownerDocument() { return docRef; },
      childNodes,
      get children() { return childNodes.filter((n) => n.nodeType === 1); },
      parentElement: null,
      parentNode: null,
      isConnected: true,
      hidden: Boolean(opts.hidden),
      disabled: false,
      clientWidth: rectBox.width || 1000,
      clientHeight: rectBox.height || 750,
      width: 120,
      height: 80,
      _normalizeCalls: 0,
      _attrMutations: 0,
      _classMutations: 0,
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = String(v); },
        getPropertyValue(k) { return this._props[k] || ''; },
        removeProperty(k) { delete this._props[k]; },
      },
      classList: {
        contains: (c) => classes.has(c),
        add: (c) => { node._classMutations += 1; classes.add(c); },
        remove: (c) => { node._classMutations += 1; classes.delete(c); },
      },
      get className() { return Array.from(classes).join(' '); },
      set className(v) { node._classMutations += 1; classes.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => classes.add(c)); },
      get textContent() { return childNodes.map((c) => c.textContent).join(''); },
      set textContent(v) {
        childNodes.length = 0;
        const s = String(v ?? '');
        if (s.length > 0) this.appendChild(makeTextNode(s));
      },
      set innerHTML(h) { childNodes.length = 0; this._html = String(h ?? ''); },
      get innerHTML() { return this._html || ''; },
      get childElementCount() { return this.children.length; },
      get firstChild() { return childNodes[0] || null; },
      get firstElementChild() { return this.children[0] || null; },
      get lastElementChild() { const ch = this.children; return ch[ch.length - 1] || null; },
      get nextElementSibling() {
        if (!this.parentElement) return null;
        const elSibs = this.parentElement.children;
        const i = elSibs.indexOf(this);
        return i >= 0 ? elSibs[i + 1] || null : null;
      },
      get previousElementSibling() {
        if (!this.parentElement) return null;
        const elSibs = this.parentElement.children;
        const i = elSibs.indexOf(this);
        return i > 0 ? elSibs[i - 1] || null : null;
      },
      appendChild(c) {
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentElement = this;
        c.parentNode = this;
        c.isConnected = true;
        childNodes.push(c);
        return c;
      },
      insertBefore(c, ref) {
        if (c.parentNode) c.parentNode.removeChild(c);
        c.parentElement = this;
        c.parentNode = this;
        c.isConnected = true;
        const idx = ref ? childNodes.indexOf(ref) : -1;
        if (idx >= 0) childNodes.splice(idx, 0, c);
        else childNodes.push(c);
        return c;
      },
      removeChild(c) {
        const i = childNodes.indexOf(c);
        if (i >= 0) childNodes.splice(i, 1);
        c.parentElement = null;
        c.parentNode = null;
        c.isConnected = false;
        return c;
      },
      remove() { if (this.parentNode) this.parentNode.removeChild(this); },
      normalize() { this._normalizeCalls += 1; },
      setAttribute(k, v) { node._attrMutations += 1; attrs.set(k, String(v)); if (k === 'id') node.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { node._attrMutations += 1; attrs.delete(k); },
      toggleAttribute(k, f) {
        node._attrMutations += 1;
        const on = f === undefined ? !attrs.has(k) : Boolean(f);
        if (on) attrs.set(k, ''); else attrs.delete(k);
        return on;
      },
      addEventListener(ev, cb) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(cb); },
      removeEventListener(ev, cb) { const a = listeners.get(ev); if (a) { const i = a.indexOf(cb); if (i >= 0) a.splice(i, 1); } },
      dispatch(ev, payload = {}) {
        const evObj = { type: ev, target: this, ...payload };
        for (const cb of listeners.get(ev) || []) cb(evObj);
      },
      getContext(kind) {
        if (kind !== '2d') return null;
        return {
          canvas: { width: 200, height: 100 },
          save() {}, restore() {}, clearRect() {}, fillRect() {}, strokeRect() {},
          beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {}, arcTo() {},
          roundRect() {}, setLineDash() {}, ellipse() {}, quadraticCurveTo() {}, bezierCurveTo() {},
          clip() {}, fill() {}, stroke() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
          drawImage() {}, fillText() {},
          createLinearGradient() { return { addColorStop() {} }; },
          createRadialGradient() { return { addColorStop() {} }; },
          createImageData(w, h) { return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h }; },
          getImageData(x, y, w, h) { return { data: new Uint8ClampedArray(Math.max(4, w * h * 4)), width: w, height: h }; },
          putImageData() {},
        };
      },
      getBoundingClientRect() { return { ...rectBox }; },
      closest(sel) { let cur = this; while (cur) { if (matchesChain(cur, sel)) return cur; cur = cur.parentElement; } return null; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children) { if (matchesChain(c, sel)) out.push(c); walk(c); } };
        walk(this);
        return out;
      },
      getElementById(id) {
        const find = (n) => (n.id === id ? n : n.children.map(find).find(Boolean) || null);
        return find(this);
      },
    };
    if (opts.text) node.textContent = opts.text;
    return node;
  }

  const html = makeNode('html', {
    attrs: { 'data-ag-prism-thought-owner': 'obsidian-prism-thought' },
  });
  const head = makeNode('head');
  const body = makeNode('body', { className: 'theme-light' });
  html.appendChild(head);
  html.appendChild(body);

  const stageShell = makeNode('div', { rect: { left: 0, top: 0, right: 1000, bottom: 750, width: 1000, height: 750 } });
  const convView = makeNode('div', {
    attrs: { 'data-testid': 'conversation-view' },
    rect: { left: 0, top: 0, right: 1000, bottom: 750, width: 1000, height: 750 },
  });

  // Construct Thought Chinese Thought Translation DOM inside expanded thinking panel
  const thinkTrig = makeNode('button', {
    attrs: { 'data-testid': 'thinking-collapsible-trigger', 'aria-expanded': 'true', 'data-op-thought-state': 'streaming' },
    text: '正在思考...',
  });
  const thinkPanel = makeNode('div', {
    attrs: { 'data-op-zh-ready': '1' },
  });
  const thoughtOverlay = makeNode('div', { className: 'ag-prism-thought-overlay' });
  const thoughtBody = makeNode('span', { className: 'ag-prism-thought-body', text: '正在规划增量调度...' });
  const thoughtRawToggle = makeNode('button', { className: 'ag-prism-thought-raw-toggle', attrs: { 'aria-label': 'Copy / 查看原文' } });
  thoughtRawToggle.appendChild(makeNode('svg', { className: 'lucide-copy', attrs: { width: '14', height: '14' } }));
  thoughtRawToggle.appendChild(makeTextNode('原文'));
  thoughtOverlay.appendChild(thoughtBody);
  thoughtOverlay.appendChild(thoughtRawToggle);
  const hiddenEngP = makeNode('p', { hidden: true, text: 'Planning incremental scheduler...' });
  thinkPanel.appendChild(thoughtOverlay);
  thinkPanel.appendChild(hiddenEngP);
  convView.appendChild(thinkTrig);
  convView.appendChild(thinkPanel);

  const inputBox = makeNode('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const card = makeNode('div', { className: 'surface-composer-card' });
  const sendBtn = makeNode('button', { attrs: { 'data-testid': 'send-button' } });
  card.appendChild(sendBtn);
  inputBox.appendChild(card);
  convView.appendChild(inputBox);
  stageShell.appendChild(convView);
  body.appendChild(stageShell);

  // Settings dialog for lightPreset & absorbed module switches
  const dialog = makeNode('div', { attrs: { role: 'dialog' } });
  const appPanel = makeNode('div', { className: 'p-6' });
  appPanel.appendChild(makeNode('h2', { text: '外观' }));
  appPanel.appendChild(makeNode('div', { className: 'space-y-2' }));
  dialog.appendChild(appPanel);
  body.appendChild(dialog);

  docRef = {
    documentElement: html,
    head,
    body,
    hidden: false,
    defaultView: null,
    createElement: (t) => makeNode(t),
    createTextNode: (t) => makeTextNode(t),
    getElementById: (id) => html.getElementById(id),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };

  const telemetrySyncCalls = [];
  const sliderSyncCalls = [];

  const sandbox = {
    window: null,
    globalThis: null,
    document: docRef,
    innerWidth: 1000,
    innerHeight: 750,
    devicePixelRatio: 1,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/c/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee' },
    localStorage: {
      _m: {
        // Seed legacy colon storage to verify migration -> ag-prism:config
        'ag-claude-style:config': JSON.stringify({ palette: 'obsidian', lightPreset: 'crystal' }),
      },
      getItem(k) { return this._m[k] || null; },
      setItem(k, v) { this._m[k] = String(v); },
    },
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    MutationObserver: class {
      constructor(cb) { this.cb = cb; this.target = null; }
      observe(target, opts) { this.target = target; this.opts = opts; activeObservers.push(this); }
      disconnect() { const i = activeObservers.indexOf(this); if (i >= 0) activeObservers.splice(i, 1); this.target = null; }
    },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: (fn) => { const id = setTimeout(() => fn(typeof fakeNow === 'number' ? fakeNow : Date.now()), 8); timers.add(id); return id; },
    cancelAnimationFrame: (id) => { timers.delete(id); clearTimeout(id); },
    setTimeout: (fn, ms) => { const id = setTimeout(fn, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => fakeNow },
    CSS: { supports: () => true },
    Uint8ClampedArray,
    Math, Date, JSON, Map, Set, WeakMap, WeakSet, Array, Object, String, Number, Boolean, Promise, Uint8Array, Uint32Array, Int32Array, Float32Array, Intl, RegExp, Error, TypeError, Function, encodeURIComponent, parseInt, parseFloat, isFinite, isNaN,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  docRef.defaultView = sandbox;

  try {
    // Make conversation initially idle (temporarily clear streaming attr on thinkTrig) to test 0fps idle sleep first!
    thinkTrig.removeAttribute('data-op-thought-state');
    thinkTrig.textContent = '已思考 4 秒';

    const res = vm.runInNewContext(injectExpr, sandbox);
    assert.equal(res.status, 'ok');

    // ── Check 0: Legacy storage migrated to localStorage['ag-prism:config'] ──
    assert.ok(sandbox.localStorage.getItem('ag-prism:config'), 'Expected legacy ag-claude-style:config migrated to ag-prism:config');

    // ── Check ③: Conversation horizon aura 32% height + 20fps~45fps living flow in standard/ultra + 0fps sleep in subtle/off ──
    const auraHost = stageShell.querySelector('.ag-cs-conv-aura-host');
    assert.ok(auraHost, 'Expected .ag-cs-conv-aura-host mounted');
    assert.equal(auraHost.style.getPropertyValue('height'), '32%');
    assert.equal(auraHost.style.getPropertyValue('bottom'), '0');
    assert.equal(auraHost.hasAttribute('data-aura-sleep'), false, 'Ultra/Standard idle aura must keep breathing (never frozen)');

    const stIdle = sandbox.window.__agPrism.getState();
    assert.equal(stIdle.convAuraPhase, 'idle');
    assert.equal(stIdle.convAuraSleeping, false, 'Expected convAuraSleeping === false in ultra idle living flow');
    assert.equal(stIdle.convAuraCanvasSize.height, Math.round(750 * 0.32), 'Canvas height must be 32% of parent (68% pixel savings)');
    assert.equal(stIdle.convAuraOptics.frameMs, 110, 'Idle living flow runs at low-power 110ms (~9fps)');
    assert.equal(stIdle.convAuraOptics.speed, 0.72, 'Idle living flow speed must be 0.72');
    assert.ok(Math.abs(stIdle.convAuraOptics.strength - 0.52) < 0.05, 'Daylight idle aura base strength must breathe around 0.52');
    const drawsAtMount = stIdle.convAuraDrawCount;
    assert.ok(drawsAtMount >= 1);

    // Advance clock & poll up to 600ms -> continuous living flow draws new frames cleanly even on loaded CI runners
    fakeNow += 180;
    let drawsAfterFlow = drawsAtMount;
    for (let w = 0; w < 24; w++) {
      await new Promise((r) => setTimeout(r, 25));
      drawsAfterFlow = sandbox.window.__agPrism.getState().convAuraDrawCount;
      if (drawsAfterFlow > drawsAtMount) break;
    }
    assert.ok(drawsAfterFlow > drawsAtMount, `Expected continuous living aura frames in ultra idle (${drawsAfterFlow} > ${drawsAtMount})`);

    // Switch motionLevel to 'subtle' -> enters true 0fps static sleep!
    sandbox.window.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, lightPreset: 'crystal', motionLevel: 'subtle' });
    assert.equal(sandbox.window.__agPrism.getState().convAuraSleeping, true, 'Subtle motion tier must sleep at 0fps');
    assert.equal(auraHost.getAttribute('data-aura-sleep'), '1');
    const drawsWhenSleeping = sandbox.window.__agPrism.getState().convAuraDrawCount;
    fakeNow += 1500;
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(sandbox.window.__agPrism.getState().convAuraDrawCount, drawsWhenSleeping, 'Subtle/off aura must draw 0 extra frames while sleeping');

    // Switch back to 'ultra' -> wakes living flow immediately!
    sandbox.window.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, lightPreset: 'crystal', motionLevel: 'ultra' });
    assert.equal(sandbox.window.__agPrism.getState().convAuraSleeping, false);

    // Verify Ch9 lightweight Dock bridge mounts & routes to Prism Dock tabs cleanly
    vm.runInNewContext(cdp.buildSettingsChannelExpression(), sandbox);
    const bridgeOpenBtn = appPanel.querySelector('#ag-cs-settings-sec [data-ag-prism-open-dock-btn="1"]');
    assert.ok(bridgeOpenBtn, 'Expected Open Prism Dock button inside #ag-cs-settings-sec');
    const openedDockTabs = [];
    sandbox.window.__agPrismDock = { open(opts) { openedDockTabs.push(opts?.tab); } };
    bridgeOpenBtn.dispatch('click');
    await new Promise((r) => setTimeout(r, 15));
    sandbox.window.__agOpenSettings('system');
    assert.deepEqual(openedDockTabs, ['appearance', 'system']);

    // ── Check ①: Thought Chinese thought translation 100% isolation & zero raw-toggle button flicker ──
    const rawToggleMutBefore = thoughtRawToggle._attrMutations + thoughtRawToggle._classMutations;
    const overlayMutBefore = thoughtOverlay._attrMutations + thoughtOverlay._classMutations;
    assert.equal(thoughtRawToggle.hasAttribute('data-ag-cs-icon-injected'), false, 'Raw toggle button must NEVER be hijacked by host icon injector');
    assert.equal(thoughtRawToggle.querySelector('.ag-anim-icon'), null);

    // Enter streaming state
    thinkTrig.setAttribute('data-op-thought-state', 'streaming');
    thinkTrig.textContent = '正在思考...';
    const cancelBtn = makeNode('button', { attrs: { 'data-testid': 'input-cancel-button' } });
    card.appendChild(cancelBtn);
    sandbox.window.__agPrism.sync();

    // Outer shell gets comet streaming marker, while inner nodes remain untouched; verify start/running optics
    assert.equal(thinkPanel.getAttribute('data-ag-cs-thought-streaming'), '1', 'Outer panel shell should carry streaming comet attribute');
    const stStart = sandbox.window.__agPrism.getState();
    assert.equal(stStart.convAuraPhase, 'start');
    assert.equal(stStart.convAuraOptics.frameMs, 22);
    assert.equal(stStart.convAuraOptics.speed, 1.95);
    assert.equal(stStart.convAuraOptics.surge, 0.5);
    fakeNow += 1500;
    sandbox.window.__agPrism.sync();
    const stRunning = sandbox.window.__agPrism.getState();
    assert.equal(stRunning.convAuraPhase, 'running');
    assert.equal(stRunning.convAuraOptics.frameMs, 32);
    assert.equal(stRunning.convAuraOptics.speed, 1.45);
    assert.equal(stRunning.convAuraOptics.prism, 0.7);
    const rootObs = activeObservers.find((o) => o.target === html);
    const streamObs = activeObservers.find((o) => o.target === convView);
    assert.ok(rootObs && streamObs, 'Expected root and stream MutationObservers');

    const syncCountBeforeThought = sandbox.window.__agPrism.getState().perf.syncCount;

    // Simulate continuous Thought Chinese overlay updates + hidden native English streaming chunks
    for (let step = 0; step < 5; step++) {
      fakeNow += 80;
      const newEngSpan = makeNode('span', { text: ` English step ${step}` });
      hiddenEngP.appendChild(newEngSpan);
      const newZhText = makeTextNode(` 中文思考增量 ${step}`);
      thoughtBody.appendChild(newZhText);

      // Fire root observer with Thought mutations -> must be 100% ignored (0 sync!)
      rootObs.cb([
        { type: 'childList', target: thoughtBody, addedNodes: [newZhText], removedNodes: [] },
        { type: 'attributes', target: thoughtRawToggle, attributeName: 'class' },
      ]);

      // Fire streaming observer with both Thought overlay & hidden English child inside Thought-managed panel -> 0 chunks, 0 normalize!
      streamObs.cb([
        { type: 'childList', target: thoughtBody, addedNodes: [newZhText], removedNodes: [] },
        { type: 'childList', target: hiddenEngP, addedNodes: [newEngSpan], removedNodes: [] },
        { type: 'childList', target: thinkPanel, addedNodes: [newEngSpan], removedNodes: [] },
      ]);
    }

    await new Promise((r) => setTimeout(r, 280));
    assert.equal(sandbox.window.__agPrism.getState().perf.syncCount, syncCountBeforeThought, 'Thought overlay mutations must trigger 0 root syncs');
    assert.equal(thinkPanel.querySelectorAll('.ag-cs-thought-chunk, .ag-cs-stream-chunk').length, 0, '0 chunk spans allowed inside Thought thought panel');
    assert.equal(thinkPanel._normalizeCalls, 0, '0 normalize() calls allowed on Thought thought panel');
    assert.equal(hiddenEngP._normalizeCalls, 0, '0 normalize() calls allowed on hidden English node inside Thought panel');
    assert.equal(thoughtOverlay._normalizeCalls, 0, '0 normalize() calls allowed on Thought overlay');
    assert.equal(
      thoughtRawToggle._attrMutations + thoughtRawToggle._classMutations,
      rawToggleMutBefore,
      'Thought "原文" toggle button must experience 0 attribute/class mutations (zero flicker!)'
    );
    assert.equal(
      thoughtOverlay._attrMutations + thoughtOverlay._classMutations,
      overlayMutBefore,
      'Thought overlay container must experience 0 attribute/class mutations'
    );

    // Also verify incremental button queue on non-Thought button insertion
    const fullRunsBefore = sandbox.window.__agPrism.getState().perf.iconFullRuns;
    const incRunsBefore = sandbox.window.__agPrism.getState().perf.iconIncrementalRuns;
    const dynamicCopyBtn = makeNode('button', { attrs: { 'aria-label': 'Copy snippet' } });
    dynamicCopyBtn.appendChild(makeNode('svg', { attrs: { width: '15', height: '15' } }));
    convView.appendChild(dynamicCopyBtn);
    rootObs.cb([{ type: 'childList', target: convView, addedNodes: [dynamicCopyBtn], removedNodes: [] }]);
    for (let w = 0; w < 16 && !dynamicCopyBtn.getAttribute('data-ag-cs-icon-injected'); w++) {
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.equal(dynamicCopyBtn.getAttribute('data-ag-cs-icon-injected'), 'copy-check');
    assert.equal(sandbox.window.__agPrism.getState().perf.iconFullRuns, fullRunsBefore, 'Incremental button mutation must NOT run full-page button scan');
    assert.ok(sandbox.window.__agPrism.getState().perf.iconIncrementalRuns > incRunsBefore, 'Expected incremental button hydration run');

    // B7-15 ① (PR #341): React 重绘内部 <svg> 时必须走纯增量补挂，不得留下双图标叠影，也不得触发全页扫描
    assert.equal(dynamicCopyBtn.querySelectorAll('.ag-anim-icon').length, 1, 'Precondition: exactly 1 injected animated icon');
    const origSvgBefore = dynamicCopyBtn.querySelector('[data-ag-cs-orig-svg]');
    assert.ok(origSvgBefore, 'Precondition: original host SVG is marked data-ag-cs-orig-svg');
    // 模拟 React 重绘：移除旧原生 <svg>（连同其标记），在同一按钮内新挂 span.flex.shrink-0 > svg
    origSvgBefore.remove();
    const reactWrap = makeNode('span', { className: 'flex shrink-0' });
    const reactSvg = makeNode('svg', { attrs: { width: '15', height: '15' } });
    reactWrap.appendChild(reactSvg);
    dynamicCopyBtn.appendChild(reactWrap);
    assert.equal(dynamicCopyBtn.querySelectorAll('[data-ag-cs-orig-svg]').length, 0, 'Precondition: no original SVG marker before the mutation');
    rootObs.cb([{ type: 'childList', target: dynamicCopyBtn, addedNodes: [reactWrap], removedNodes: [origSvgBefore] }]);
    for (let w = 0; w < 24 && !reactSvg.hasAttribute('data-ag-cs-orig-svg'); w++) {
      await new Promise((r) => setTimeout(r, 25));
    }
    assert.equal(dynamicCopyBtn.querySelectorAll('.ag-anim-icon').length, 1, 'React re-render must leave exactly 1 animated icon (no double-icon ghosting)');
    assert.equal(reactSvg.getAttribute('data-ag-cs-orig-svg'), '1', 'New React <svg> must be marked as the original host SVG');
    assert.equal(reactSvg.hasAttribute('hidden'), true, 'New React <svg> must be hidden behind the animated icon');
    assert.equal(dynamicCopyBtn.getAttribute('data-ag-cs-icon-injected'), 'copy-check');
    assert.equal(sandbox.window.__agPrism.getState().perf.iconFullRuns, fullRunsBefore, 'React re-render must stay incremental (0 full-page button scan)');

    // ── Check ②: Dual lightPreset ('crystal' / 'alabaster') & absorbed module switches sync root attrs + controllers ──
    sandbox.window.__agPrismTelemetry = { sync: (c) => telemetrySyncCalls.push(c.telemetryModule), destroy() {} };
    sandbox.window.__agPrismEffortSlider = { sync: (c) => sliderSyncCalls.push(c.effortSliderModule), destroy() {} };

    sandbox.window.__agPrism.saveSettingsBatch({ lightPreset: 'alabaster' });
    assert.equal(html.getAttribute('data-ag-cs-light-preset'), 'alabaster');

    sandbox.window.__agPrism.saveSettingsBatch({ lightPreset: 'crystal' });
    assert.equal(html.getAttribute('data-ag-cs-light-preset'), 'crystal');

    sandbox.window.__agPrism.saveSettingsBatch({ telemetryModule: 'off', effortSliderModule: 'on' });
    assert.equal(html.getAttribute('data-ag-cs-telemetry'), 'off');
    assert.equal(html.getAttribute('data-ag-cs-effort-slider'), 'on');
    assert.ok(telemetrySyncCalls.includes('off'), 'Expected __agPrismTelemetry.sync called with "off"');
    assert.ok(sliderSyncCalls.includes('on'), 'Expected __agPrismEffortSlider.sync called with "on"');

    vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('v1.0.1 compiler safety fixes, unified shared string pool (< 690 KiB CI budget), warm cache < 35ms, and 6-module microkernel + Omni second channel', async () => {
  // 1. Property keyword `.in / w / 2` division must NOT be mis-tokenized as regex literal
  const propKeywordSrc = `
    function compute(state, width) {
      const half = state.in / width / 2;
      const opt = state?.return / width / 2;
      return half + opt;
    }
  `;
  const minProp = cdp.minifyJs(propKeywordSrc);
  const propFn = vm.runInNewContext(`(${minProp})`, {});
  assert.equal(propFn({ in: 40, return: 20 }, 5), 6);

  // 2. Outer undeclared free variable must NOT be mangled when inner function shadows same name
  const freeVarSrc = `
    function outerRead() {
      const a = externalFreeGlobal.count;
      function innerHelper(externalFreeGlobal) {
        return externalFreeGlobal * 2;
      }
      return a + innerHelper(5);
    }
  `;
  const minFree = cdp.minifyJs(freeVarSrc);
  const freeFn = vm.runInNewContext(`(${minFree})`, { externalFreeGlobal: { count: 7 } });
  assert.equal(freeFn(), 17);

  // 3. Template interpolation `${...}` & spread `...obj` must keep bracket stack balanced so locals mangle cleanly
  const tplSpreadSrc = `
    function buildSummary(baseConfig) {
      const tag = \`v-\${baseConfig.ver}\`;
      const longInternalCounter = 10;
      const mergedConfig = { ...baseConfig, count: longInternalCounter + longInternalCounter };
      return \`\${tag}:\${mergedConfig.count}\`;
    }
  `;
  const minTplSpread = cdp.minifyJs(tplSpreadSrc);
  assert.equal(minTplSpread.includes('longInternalCounter'), false, 'Expected local after template interpolation to be mangled');
  assert.equal(minTplSpread.includes('mergedConfig'), false, 'Expected spread-assigned local to be mangled');
  const tplSpreadFn = vm.runInNewContext(`(${minTplSpread})`, {});
  assert.equal(tplSpreadFn({ ver: '1.0.1' }), 'v-1.0.1:20');

  // 4. Balanced-brace embedded CSS template minification + Unicode `\u{...}` & class string field safety
  const unicodeAndClassSrc = `
    (() => {
      class Bucket {
        'raw-key' = 'keep';
        static 'stat-key' = 42;
      }
      const emoji = '\\u{1F52E}';
      const b = new Bucket();
      return b['raw-key'] + ':' + Bucket['stat-key'] + ':' + emoji.codePointAt(0);
    })()
  `;
  const partOut = cdp.prepareRuntimePart('synthetic-test.js', unicodeAndClassSrc);
  assert.equal(vm.runInNewContext(partOut, {}), 'keep:42:128302');

  // 5. Unified shared pool payload < 690 KiB CI hard ceiling (updated for Settings Uninstall & 5-lang Thought Translator) & warm config rebuild cache hit
  const expr1 = cdp.buildInjectExpression();
  const payloadBytes = Buffer.byteLength(expr1, 'utf8');
  assert.ok(
    payloadBytes < 690 * 1024,
    `Expected unified bundle payload < ${690 * 1024} bytes (690 KiB), got ${payloadBytes}`
  );
  // Omni & Channel 5 Thought modules must never bloat static RUNTIME_PARTS
  for (const part of cdp.RUNTIME_PARTS) {
    assert.equal(part.includes('omni-viewer'), false, `Omni module ${part} must load via second channel, not RUNTIME_PARTS`);
    assert.equal(part.includes('thought-translator'), false, `Thought module ${part} must load via Channel 5, not RUNTIME_PARTS`);
  }
  assert.equal(
    cdp.RUNTIME_PARTS.includes('vendor/thought-translator/thought-client.js'),
    false,
    'vendor/thought-translator/thought-client.js must not appear in cdp.RUNTIME_PARTS'
  );
  assert.equal(
    cdp.RUNTIME_PARTS.includes('vendor/thought-translator/thought-settings-ui.js'),
    false,
    'vendor/thought-translator/thought-settings-ui.js must not appear in cdp.RUNTIME_PARTS'
  );
  const cacheStatsBeforeWarm = cdp.getBundleCacheStats();
  const tWarm0 = performance.now();
  const expr2 = cdp.buildInjectExpression({ palette: 'warm', motionLevel: 'subtle', accentTone: 'iris' });
  const warmElapsed = performance.now() - tWarm0;
  const cacheStatsAfterWarm = cdp.getBundleCacheStats();
  // Deterministic verification that warm config rebuild reuses the compiled template cache
  // without re-running unified compilation, JS mangling, or CSS minification.
  assert.equal(
    cacheStatsAfterWarm.compileUnifiedRuns,
    cacheStatsBeforeWarm.compileUnifiedRuns,
    'Warm config rebuild must reuse compiled unified template cache without recompiling'
  );
  assert.equal(
    cacheStatsAfterWarm.mangledUnitRuns,
    cacheStatsBeforeWarm.mangledUnitRuns,
    'Warm config rebuild must not re-mangle runtime units'
  );
  assert.equal(
    cacheStatsAfterWarm.cssMinifyRuns,
    cacheStatsBeforeWarm.cssMinifyRuns,
    'Warm config rebuild must not re-minify style.css'
  );
  // Relax absolute latency bound to 750ms to avoid GC/CPU-steal flakes on shared
  // Windows/macOS Intel CI runners (observed 426ms under 4x concurrency) while still catching full-compile regressions (~1500ms+).
  assert.ok(warmElapsed < 750, `Expected warm config rebuild < 750ms, got ${warmElapsed.toFixed(2)}ms`);
  assert.ok(expr2.includes('"palette":"warm"'));
  assert.ok(expr2.includes('"accentTone":"iris"'));

  // 6. Extracted/Wave2/Phase3B microkernel domain modules registered in RUNTIME_PARTS or DEFERRED_ROOT_MODULES & SYNC_ROOT_FILES
  for (const offMod of ['home-studio-panel.js', 'vial-core.js', 'pulse-vial-bridge.js', 'host-workbench-enhancer.js', 'context-menu-btw.js']) {
    assert.equal(cdp.RUNTIME_PARTS.includes(offMod), false, `${offMod} must be split out of Channel 1 RUNTIME_PARTS into a declarative channel`);
    assert.ok(cdp.DEFERRED_ROOT_MODULES.includes(offMod), `Missing ${offMod} in DEFERRED_ROOT_MODULES`);
    assert.ok(cdp.SYNC_ROOT_FILES.includes(offMod), `Missing ${offMod} in SYNC_ROOT_FILES`);
  }
  for (const modName of [
    'home-ripple-host.js',
    'model-glyph-crystal.js',
    'stream-choreography.js',
    'prism-rim-canvas.js',
  ]) {
    assert.ok(cdp.RUNTIME_PARTS.includes(modName), `Missing ${modName} in RUNTIME_PARTS`);
    assert.ok(cdp.SYNC_ROOT_FILES.includes(modName), `Missing ${modName} in SYNC_ROOT_FILES`);
  }

  // 7. Lightweight config refresh expression + thought/usage bridge enhancements
  const refreshExpr = cdp.buildConfigRefreshExpression({ palette: 'warm', lightPreset: 'alabaster', accentTone: 'cobalt' });
  assert.ok(Buffer.byteLength(refreshExpr, 'utf8') < 6144);
  assert.ok(refreshExpr.includes('refreshConfig'));

  // 8. CP-1 & CP-2: Target eligibility guard, in-page foreign preview guard, and bidirectional alias reconciliation
  assert.equal(
    cdp.isEligibleTarget({ type: 'page', title: 'Workspace - Antigravity', url: 'https://127.0.0.1:3053/c/123', webSocketDebuggerUrl: 'ws://127.0.0.1:3014/1' }),
    true
  );
  assert.equal(
    cdp.isEligibleTarget({ type: 'page', title: 'AI Rap Video Generator', url: 'http://127.0.0.1:3115/', webSocketDebuggerUrl: 'ws://127.0.0.1:3014/2' }),
    false,
    'Plain HTTP user preview webapp without Antigravity title must be rejected'
  );
  assert.equal(
    cdp.isEligibleTarget({ type: 'page', title: 'Antigravity', url: 'https://evil.example.com/', webSocketDebuggerUrl: 'ws://127.0.0.1:3014/3' }),
    false,
    'External non-loopback origin must always be rejected even with spoofed title'
  );
  assert.equal(
    cdp.isEligibleTarget({
      type: 'page',
      title: 'antigravity-spec.md · Prism Omni',
      url: 'http://127.0.0.1:5169/viewer?token=abc&path=antigravity-spec.md',
      webSocketDebuggerUrl: 'ws://127.0.0.1:3014/4',
    }),
    false,
    'Omni /viewer gateway pages must always be rejected even when filename contains antigravity'
  );
  assert.equal(
    cdp.isEligibleTarget({
      type: 'page',
      title: 'Antigravity Sandbox Preview',
      url: 'http://127.0.0.1:5169/sandbox/abcd1234/index.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:3014/5',
    }),
    false,
    'Omni /sandbox pages must always be rejected'
  );
  // #304/#310: Swarm "Full View" ("Untitled Conversation - ... - Antigravity") & Untitled/launchpad file tabs MUST remain eligible!
  assert.equal(
    cdp.isEligibleTarget({
      type: 'page',
      title: 'Untitled Conversation - antigravity - Antigravity',
      url: 'https://127.0.0.1:14472/c/11111111-2222-4333-8444-555555555555',
      webSocketDebuggerUrl: 'ws://127.0.0.1:14470/swarm-fullview',
    }),
    true,
    'Swarm Full View ("Untitled Conversation - ... - Antigravity") must never be rejected'
  );
  assert.equal(
    cdp.isEligibleTarget({
      type: 'page',
      title: 'Untitled.md - my-launchpad - Antigravity',
      url: 'https://127.0.0.1:14472/c/123?project=my-launchpad&tab=file__Untitled.md',
      webSocketDebuggerUrl: 'ws://127.0.0.1:14470/file-tab',
    }),
    true,
    'Workbench tabs or project names containing Untitled/launchpad must remain eligible'
  );
  assert.equal(
    cdp.isEligibleTarget({
      type: 'page',
      title: 'Untitled',
      url: 'vscode-file://vscode-app/blank.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:14470/bare-untitled',
    }),
    false,
    'Bare auxiliary "Untitled" shell page must still be rejected'
  );
  assert.equal(
    cdp.isEligibleTarget({
      type: 'page',
      title: 'Antigravity',
      url: 'vscode-file://vscode-app/out/vs/code/electron-sandbox/launchpad/launchpad.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:14470/launchpad',
    }),
    false,
    'Legacy launchpad.html target must still be rejected'
  );
  for (const badScheme of ['agy-mcp-app://server/app.html', 'agy-browser-stream://tab/1', 'agy-favicon://host/icon']) {
    assert.equal(
      cdp.isEligibleTarget({ type: 'page', title: 'Antigravity', url: badScheme, webSocketDebuggerUrl: 'ws://127.0.0.1:14470/bad-scheme' }),
      false,
      `2.42.0 custom scheme ${badScheme} must be rejected`
    );
  }

  // #306/#310: REMOVE_EXPRESSION restores all 9 offscreen HIDE_PROPS on external Pulse & cleans CSS.highlights
  {
    const removedProps = [];
    const hlMap = new Map([
      ['ag-stream-f0', new Set()],
      ['ag-stream-f4', new Set()],
      ['ag-omni-url', new Set()],
      ['host-custom-hl', new Set()],
    ]);
    const hiddenExtBar = {
      removeAttribute(k) {
        if (k === 'data-ag-prism-hidden') this._unhidden = true;
      },
      style: {
        removeProperty(p) {
          removedProps.push(p);
        },
      },
    };
    const remDoc = {
      documentElement: null,
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: (sel) => (sel === '[data-ag-prism-hidden="1"]' ? [hiddenExtBar] : []),
    };
    const remWin = { __agPulseInlineInstalled: true, document: remDoc };
    vm.runInNewContext(cdp.REMOVE_EXPRESSION, {
      window: remWin,
      document: remDoc,
      globalThis: remWin,
      CSS: { highlights: hlMap },
    });
    assert.equal(hiddenExtBar._unhidden, true);
    assert.equal(remWin.__agPulseInlineInstalled, false, 'REMOVE_EXPRESSION must release __agPulseInlineInstalled guard when __agPulseDispose is absent');
    for (const prop of ['display', 'position', 'left', 'top', 'width', 'height', 'opacity', 'pointer-events', 'visibility', 'overflow']) {
      assert.ok(removedProps.includes(prop), `REMOVE_EXPRESSION must removeProperty('${prop}') on [data-ag-prism-hidden="1"]`);
    }
    assert.equal(hlMap.has('ag-stream-f0'), false);
    assert.equal(hlMap.has('ag-stream-f4'), false);
    assert.equal(hlMap.has('ag-omni-url'), false);
    assert.equal(hlMap.has('host-custom-hl'), true, 'Host non-Prism highlights must remain untouched');
  }

  // #304/#310: PrismDaemon.tick() must NEVER fire REMOVE_EXPRESSION on a live session whose in-page DOM is still a valid workbench
  {
    const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');
    const daemon = new PrismDaemon({ overridePort: 14470, enabledCheck: () => true, silent: true });
    daemon.running = true;
    daemon.isCurrentOwner = () => true;
    daemon.cdp = {
      ...cdp,
      listPages: async () => [], // Simulate transient moment where target dropped out of static listPages
    };
    let removeFired = false;
    let hostDomPresent = true;
    const mockSession = {
      closed: false,
      send: async () => ({}),
      evaluate: async (expr) => {
        if (expr === cdp.REMOVE_EXPRESSION) removeFired = true;
        return {
          ready: true,
          isHostDom: hostDomPresent,
          href: 'https://127.0.0.1:14472/c/child-subagent',
          prismAttr: cdp.PLUGIN_VERSION,
          hasPrism: true,
          hasRepoBridge: true,
          hasThoughtBridge: true,
          hasUsageBridge: true,
          hasOmniBridge: true,
          hasOmniServerMeta: true,
          hasOmni: true,
          omniMode: 'off',
          codeHash: daemon.codeHash || '',
          hasLegacyCss: false,
          needsDashboardSync: false,
        };
      },
      close() {
        this.closed = true;
      },
    };
    daemon.sessions.set('ws://127.0.0.1:14470/live-workbench', {
      wsUrl: 'ws://127.0.0.1:14470/live-workbench',
      pageId: 'live-1',
      url: 'https://127.0.0.1:14472/c/parent',
      title: 'Parent - Antigravity',
      session: mockSession,
      scriptId: '1',
      omniScriptId: null,
    });
    await daemon.tick();
    assert.equal(removeFired, false, 'Daemon must NEVER send REMOVE_EXPRESSION while live in-page workbench DOM is present');
    assert.equal(daemon.sessions.has('ws://127.0.0.1:14470/live-workbench'), true);

    hostDomPresent = false;
    await daemon.tick();
    assert.equal(removeFired, true, 'Once non-host page lacks workbench DOM, daemon cleanly detaches with REMOVE_EXPRESSION');
    assert.equal(daemon.sessions.has('ws://127.0.0.1:14470/live-workbench'), false);
  }
  const reconciledLegacy = cdp.reconcileConfigAliases({ ripple: 'off', convRipple: 'on', homeMode: 'classic', lang: 'en', sidebar: 'off' });
  assert.equal(reconciledLegacy.homeRipple, false);
  assert.equal(reconciledLegacy.convRipple, 'medium');
  assert.equal(cdp.reconcileConfigAliases({ convRipple: true }).convRipple, 'medium');
  assert.equal(cdp.reconcileConfigAliases({ convRipple: false }).convRipple, 'off');
  assert.equal(cdp.reconcileConfigAliases({ convRipple: 'full' }).convRipple, 'full');
  assert.equal(reconciledLegacy.homeLayout, 'classic');
  assert.equal(reconciledLegacy.language, 'en');
  assert.equal(reconciledLegacy.sidebarRestyle, false);
  assert.equal(cdp.DEFAULT_CONFIG.convRipple, 'off');
  for (const tier of ['off', 'subtle', 'medium', 'full']) {
    assert.equal(cdp.validateConfigEntry('convRipple', tier), true);
  }
  assert.equal(cdp.validateConfigEntry('convRipple', 'invalid'), false);
  for (const k of ['setConvRippleTitle', 'setConvRippleDesc', 'optConvRippleOff', 'optConvRippleSubtle', 'optConvRippleMedium', 'optConvRippleFull']) {
    assert.equal(expr1.includes(k), false);
  }

  // In-page host identity guard aborts cleanly on foreign user preview pages
  const foreignStyles = [];
  const foreignDoc = {
    title: 'AI Rap Video Generator',
    readyState: 'complete',
    documentElement: { setAttribute() {}, hasAttribute: () => false, removeAttribute() {} },
    head: { appendChild: (el) => foreignStyles.push(el) },
    body: { classList: { contains: () => false } },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  const foreignWin = { location: { href: 'http://127.0.0.1:3115/' }, document: foreignDoc, addEventListener() {} };
  const foreignSandbox = { window: foreignWin, document: foreignDoc, globalThis: foreignWin, setTimeout, clearTimeout };
  const foreignRes = vm.runInNewContext(expr1, foreignSandbox);
  assert.equal(foreignRes.status, 'skipped-non-host');
  assert.equal(foreignStyles.length, 0);
  assert.equal(foreignWin.__agPrism, undefined);

  // 9. 26-key Omni validators & second-channel buildOmniClientExpression lifecycle
  for (const k of Object.keys(cdp.VALIDATORS)) {
    assert.ok(Object.prototype.hasOwnProperty.call(cdp.DEFAULT_CONFIG, k), `Missing default config for ${k}`);
  }
  assert.ok(Object.keys(cdp.VALIDATORS).includes('omniModule') && Object.keys(cdp.VALIDATORS).includes('linkTarget'));
  assert.equal(cdp.validateConfigEntry('omniModule', 'on'), true);
  assert.equal(cdp.validateConfigEntry('omniModule', 'off'), true);
  assert.equal(cdp.validateConfigEntry('omniModule', 'invalid'), false);
  assert.equal(cdp.validateConfigEntry('linkTarget', 'builtin'), true);
  assert.equal(cdp.validateConfigEntry('linkTarget', 'external'), true);
  assert.equal(cdp.validateConfigEntry('linkTarget', 'popup'), false);

  const syntheticOmniClient = `
    (() => {
      let syncCalls = 0;
      let destroyed = false;
      let enabled = false;
      window.__agPrismOmni = {
        version: '1.0.1',
        sync(cfg, meta) {
          syncCalls += 1;
          enabled = !(cfg && cfg.omniModule === 'off');
          if (enabled) destroyed = false;
          this.lastCfg = cfg;
          this.lastMeta = meta;
        },
        destroy() {
          destroyed = true;
          enabled = false;
        },
        stats() {
          return { syncCalls, destroyed, enabled };
        }
      };
    })();
  `;
  const fakeMeta = { baseUrl: 'http://127.0.0.1:45678', port: 45678, token: 'a'.repeat(64), version: '1.0.1' };
  const omniExpr = cdp.buildOmniClientExpression(fakeMeta, syntheticOmniClient);
  const rpcPayloads = [];
  const hostDoc = {
    title: 'Obsidian Prism - Antigravity',
    readyState: 'complete',
    documentElement: { setAttribute() {}, hasAttribute: () => true, removeAttribute() {} },
    body: { classList: { contains: (c) => c === 'monaco-workbench' } },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const hostWin = {
    location: { href: 'vscode-file://vscode-app/workbench.html' },
    document: hostDoc,
    __agPrism: { getState: () => ({ cfg: { omniModule: 'on', linkTarget: 'builtin' } }) },
    [cdp.OMNI_BINDING]: (raw) => rpcPayloads.push(JSON.parse(raw)),
  };
  hostWin.window = hostWin;
  const omniSandbox = { window: hostWin, document: hostDoc, location: hostWin.location, globalThis: hostWin, setTimeout, clearTimeout };

  const mountRes = vm.runInNewContext(omniExpr, omniSandbox);
  assert.equal(mountRes.ok, true);
  assert.equal(mountRes.status, 'mounted');
  assert.equal(hostWin.__agPrismOmniServerMeta.port, 45678);
  assert.equal(hostWin.__agPrismOmni.lastMeta.token, 'a'.repeat(64));
  assert.equal(hostWin.__agPrismOmni.stats().syncCalls, 1);
  assert.equal(hostWin.__agPrismOmni.stats().enabled, true);

  // Fast codeHash reuse path only invokes sync() without re-mounting
  const syncRes = vm.runInNewContext(omniExpr, omniSandbox);
  assert.equal(syncRes.status, 'synced');
  assert.equal(hostWin.__agPrismOmni.stats().syncCalls, 2);

  // Bridge RPC roundtrip
  const pendingRpc = hostWin.__agPrismOmniBridge.resolvePath({ rawPath: 'README.md#L5' });
  assert.equal(rpcPayloads.length, 1);
  assert.equal(rpcPayloads[0].action, 'resolvePath');
  hostWin.__agPrismOmniBridge.resolve(rpcPayloads[0].id, { ok: true, exists: true, line: 5 });
  const rpcResult = await pendingRpc;
  assert.equal(rpcResult.ok, true);
  assert.equal(rpcResult.line, 5);

  // Disabling omniModule puts window.__agPrismOmni into dormant state while keeping handle alive for re-enable
  hostWin.__agPrism = { getState: () => ({ cfg: { omniModule: 'off', linkTarget: 'external' } }) };
  const disableRes = vm.runInNewContext(omniExpr, omniSandbox);
  assert.equal(disableRes.status, 'disabled');
  assert.ok(hostWin.__agPrismOmni, 'Dormant handle must remain registered for instant re-entry');
  assert.equal(hostWin.__agPrismOmni.stats().enabled, false);

  // Cold boot with initial omniModule: 'off' still registers dormant handle so pure in-page off -> on wakes without re-injection
  const coldOffWin = {
    location: { href: 'vscode-file://vscode-app/workbench.html' },
    document: hostDoc,
    __agPrism: { getState: () => ({ cfg: { omniModule: 'off', linkTarget: 'builtin' } }) },
  };
  coldOffWin.window = coldOffWin;
  const coldOffSandbox = { window: coldOffWin, document: hostDoc, location: coldOffWin.location, globalThis: coldOffWin, setTimeout, clearTimeout };
  const coldOffRes = vm.runInNewContext(omniExpr, coldOffSandbox);
  assert.equal(coldOffRes.status, 'disabled');
  assert.ok(coldOffWin.__agPrismOmni, 'Cold-off boot must still register __agPrismOmni');
  assert.equal(coldOffWin.__agPrismOmni.stats().enabled, false);
  coldOffWin.__agPrismOmni.sync({ omniModule: 'on', linkTarget: 'builtin' }, coldOffWin.__agPrismOmniServerMeta);
  assert.equal(coldOffWin.window.__agPrismOmni.stats().enabled, true, 'In-page off -> on toggle must wake immediately without re-injection');

  // 10. Compiler cross-token `0.x -> .x` safety, SAFE_ALIAS_GLOBALS destructuring shadow guard, & JSON lockfile PID reader
  const decMin = cdp.minifyJs('const r = a ? 0.5 : 0.25; const tag = "v0.5"; const obj = { v0: 0.75 }; return [r, tag, obj.v0];');
  assert.equal(new Function('a', decMin)(true).join(','), '0.5,v0.5,0.75');
  assert.ok(decMin.includes('.5') && decMin.includes('"v0.5"'), '0.5 should compact to .5 without touching string literals');

  const shadowSrc = `(() => {
    const [Map] = [42];
    const fn = (Error) => [Error, Math.max(1, 3), Math.min(2, 5), Math.abs(-7), Math.floor(1.9)];
    return Map + fn(8)[0] + fn(8)[4];
  })()`;
  const shadowPacked = cdp.prepareRuntimePart('__synthetic-shadow-check.js', shadowSrc);
  assert.equal(vm.runInNewContext(shadowPacked, { Math }), 51, 'Destructured/parameter globals must never collide with SAFE_ALIAS_GLOBALS');

  const tmpPidDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-pid-parse-'));
  try {
    const jsonPidFile = path.join(tmpPidDir, '.daemon.pid');
    fs.writeFileSync(jsonPidFile, JSON.stringify({ pid: 54321, token: 'abc' }), 'utf8');
    assert.equal(cdp.readPidFromLockFile(jsonPidFile), 54321);
    const plainPidFile = path.join(tmpPidDir, '.watch.pid');
    fs.writeFileSync(plainPidFile, '65432\n', 'utf8');
    assert.equal(cdp.readPidFromLockFile(plainPidFile), 65432);
  } finally {
    fs.rmSync(tmpPidDir, { recursive: true, force: true });
  }

  // 11. Native Sidecar process signature verification (Windows/macOS/Linux) & plain-HTTP title-spoof Omni token guard
  assert.equal(cdp.matchesExpectedDaemonSignature('node.exe', 'node watch.js'), true);
  assert.equal(cdp.matchesExpectedDaemonSignature('obsidian-prism-watcher.exe', ''), true);
  assert.equal(
    cdp.matchesExpectedDaemonSignature(
      'Antigravity.exe',
      '"C:\\Programs\\Antigravity\\Antigravity.exe" --import=file:///app/sidecar_sdk/register_loader.js C:\\plugins\\obsidian-prism\\sidecars\\daemon\\main.mjs'
    ),
    true,
    'Host-spawned Antigravity.exe running obsidian-prism/sidecars/daemon/main.mjs must be recognized'
  );
  assert.equal(
    cdp.matchesExpectedDaemonSignature(
      '/Applications/Antigravity.app/Contents/MacOS/Antigravity',
      '/Applications/Antigravity.app/Contents/MacOS/Antigravity --import=file:///sidecar_sdk/register_loader.js /Users/dev/.gemini/config/plugins/obsidian-prism/sidecars/daemon/main.mjs'
    ),
    true,
    'macOS host-spawned Antigravity sidecar daemon must be recognized'
  );
  assert.equal(
    cdp.matchesExpectedDaemonSignature('Antigravity.exe', '"C:\\Programs\\Antigravity\\Antigravity.exe" --remote-debugging-port=3014'),
    false,
    'Main Antigravity GUI process must NEVER be treated as Prism daemon'
  );
  assert.equal(
    cdp.matchesExpectedDaemonSignature(
      'Antigravity.exe',
      '"C:\\Programs\\Antigravity\\Antigravity.exe" --type=renderer --field-trial-handle=1234'
    ),
    false,
    'Electron renderer process must NEVER be treated as Prism daemon'
  );
  assert.equal(
    cdp.matchesExpectedDaemonSignature(
      'Antigravity.exe',
      '"C:\\Programs\\Antigravity\\Antigravity.exe" --import=file:///app/register_loader.js C:\\plugins\\antigravity-pulse\\sidecars\\panel\\main.mjs'
    ),
    false,
    'Sibling plugin sidecar must NEVER be treated as Prism daemon'
  );
  assert.equal(
    cdp.isExpectedDaemonProcess(999991, () => ({
      imageName: 'Antigravity.exe',
      commandLine: 'Antigravity.exe --import=register_loader.js /plugins/obsidian-prism/sidecars/daemon/main.mjs',
    })),
    true
  );
  assert.equal(
    cdp.isExpectedDaemonProcess(999992, () => ({
      imageName: 'Antigravity.exe',
      commandLine: 'Antigravity.exe',
    })),
    false
  );
  assert.equal(
    cdp.matchesExpectedDaemonSignature(
      'Antigravity',
      '"Antigravity.exe" --import=file:///lib/sidecar_sdk/register_loader.js main.mjs',
      { matchedLockPid: true, lockStartedAt: 1794981121743, processStartMs: 1794981119683 }
    ),
    true,
    'Host relative-cwd sidecar matching .daemon.pid startedAt window must be recognized'
  );
  assert.equal(
    cdp.matchesExpectedDaemonSignature(
      'Antigravity',
      '"Antigravity.exe" --import=file:///lib/sidecar_sdk/register_loader.js main.mjs',
      { matchedLockPid: true, lockStartedAt: 1794900000000, processStartMs: 1794981119683 }
    ),
    false,
    'Stale .daemon.pid after reboot/PID reuse must be rejected via processStartMs mismatch'
  );

  // Plain-HTTP wcvBrowser webapp with "Antigravity" in document.title must be rejected by both bundles (0 token leak)
  const spoofAppDoc = {
    title: 'My Antigravity Clone WebApp',
    readyState: 'complete',
    documentElement: { setAttribute() {}, hasAttribute: () => false, removeAttribute() {} },
    head: { appendChild() {} },
    body: { classList: { contains: () => false } },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  const spoofAppWin = { location: { href: 'http://127.0.0.1:5173/dashboard' }, document: spoofAppDoc, addEventListener() {} };
  spoofAppWin.window = spoofAppWin;
  const spoofAppSandbox = { window: spoofAppWin, document: spoofAppDoc, location: spoofAppWin.location, globalThis: spoofAppWin, setTimeout, clearTimeout };
  const spoofMainRes = vm.runInNewContext(expr1, spoofAppSandbox);
  assert.equal(spoofMainRes.status, 'skipped-non-host');
  const spoofOmniRes = vm.runInNewContext(omniExpr, spoofAppSandbox);
  assert.equal(spoofOmniRes.status, 'skipped-non-host');
  assert.equal(spoofAppWin.__agPrismOmniServerMeta, undefined, 'Omni server token must NEVER be injected into non-host wcvBrowser pages');
});

test('Antigravity v2.33.0+ dual-layer CDP opt-in guard: shortcut lossless patch/restore, main-host filter, single-prompt dedup & single-instance-lock safe relaunch', async () => {
  const { execFileSync } = require('node:child_process');
  const { installPlugin, uninstallPlugin } = require('../tools/install-plugin.cjs');
  const { PrismDaemon } = await import('../sidecars/daemon/main.mjs');

  // 1. Target filtering & lossless argument append/strip (preserving inner quotes & existing custom port)
  assert.equal(cdp.isAntigravityShortcutTarget('C:\\Users\\Dev\\AppData\\Local\\Programs\\antigravity\\Antigravity.exe'), true);
  assert.equal(cdp.isAntigravityShortcutTarget('C:\\Tools\\antigravity-tools.exe'), false);
  assert.equal(cdp.isAntigravityShortcutTarget('C:\\Programs\\antigravity\\Uninstall Antigravity.exe'), false);

  assert.deepEqual(cdp.appendCdpFlagToArguments(''), {
    args: '--remote-debugging-port=0',
    changed: true,
  });
  assert.deepEqual(cdp.appendCdpFlagToArguments('--disable-gpu --user-data-dir="C:\\My   Profile"'), {
    args: '--disable-gpu --user-data-dir="C:\\My   Profile" --remote-debugging-port=0',
    changed: true,
  });
  assert.deepEqual(cdp.appendCdpFlagToArguments('--remote-debugging-port=9222'), {
    args: '--remote-debugging-port=9222',
    changed: false,
  });
  assert.deepEqual(
    cdp.stripCdpFlagFromArguments('--disable-gpu --remote-debugging-port=0 --user-data-dir="C:\\My   Profile"'),
    {
      args: '--disable-gpu --user-data-dir="C:\\My   Profile"',
      changed: true,
    }
  );
  assert.deepEqual(cdp.stripCdpFlagFromArguments('--remote-debugging-port=9222'), {
    args: '--remote-debugging-port=9222',
    changed: false,
  });

  // 2. Main host process signature filtering (excludes --type= children, sidecar_sdk daemons, and antigravity-tools)
  const mixedCandidates = [
    {
      pid: 20010,
      imageName: 'Antigravity.exe',
      startMs: 1795046342000,
      exePath: 'C:\\Programs\\antigravity\\Antigravity.exe',
      commandLine: '"C:\\Programs\\antigravity\\Antigravity.exe" --import=file:///lib/sidecar_sdk/register_loader.js main.mjs',
    },
    {
      pid: 20011,
      imageName: 'Antigravity.exe',
      startMs: 1795046341000,
      exePath: 'C:\\Programs\\antigravity\\Antigravity.exe',
      commandLine: '"C:\\Programs\\antigravity\\Antigravity.exe" --type=renderer --lang=zh-CN',
    },
    {
      pid: 20012,
      imageName: 'antigravity-tools.exe',
      startMs: 1795046300000,
      exePath: 'C:\\Tools\\antigravity-tools.exe',
      commandLine: '"C:\\Tools\\antigravity-tools.exe"',
    },
    {
      pid: 111868,
      imageName: 'Antigravity.exe',
      startMs: 1795046338000,
      exePath: 'C:\\Programs\\antigravity\\Antigravity.exe',
      commandLine: '"C:\\Programs\\antigravity\\Antigravity.exe" --updated',
    },
  ];
  const detectedHost = cdp.detectRunningAntigravityHostSync({
    nowMs: 1795046350000,
    probeProcesses: () => mixedCandidates,
  });
  assert.ok(detectedHost);
  assert.equal(detectedHost.pid, 111868);
  assert.equal(detectedHost.hasDebugPortSwitch, false);

  // 3. Single-instance-lock safe relaunch sequence: MUST wait for old host exit before spawning new host
  const events = [];
  let pollCount = 0;
  const seqRes = await cdp.executeHostRelaunchSequence(
    { hostPid: 111868, exePath: '/Applications/Antigravity.app', maxWaitMs: 2000, pollMs: 10, settleMs: 0 },
    {
      sleep: async () => {},
      requestGracefulQuit: async (pid) => {
        events.push(`quit:${pid}`);
      },
      isHostStillRunning: async () => {
        pollCount += 1;
        events.push(`poll:${pollCount}`);
        return pollCount < 4;
      },
      launchWithCdpFlag: async (exe, args) => {
        events.push(`launch:${exe}:${args.join(',')}`);
      },
    }
  );
  assert.equal(seqRes.relaunched, true);
  assert.deepEqual(events, [
    'quit:111868',
    'poll:1',
    'poll:2',
    'poll:3',
    'poll:4',
    'launch:/Applications/Antigravity.app:--remote-debugging-port=0',
  ]);

  const abortEvents = [];
  const abortRes = await cdp.executeHostRelaunchSequence(
    { hostPid: 111868, exePath: 'Antigravity.exe', maxWaitMs: 30, pollMs: 10, settleMs: 0 },
    {
      sleep: async () => new Promise((r) => setTimeout(r, 12)),
      requestGracefulQuit: async () => abortEvents.push('quit'),
      isHostStillRunning: async () => true,
      launchWithCdpFlag: async () => abortEvents.push('launch-should-not-run'),
    }
  );
  assert.equal(abortRes.relaunched, false);
  assert.equal(abortRes.reason, 'host-did-not-exit');
  assert.deepEqual(abortEvents, ['quit']);

  // 4. Sandbox installPlugin (--defer-relaunch-prompt + shortcut patch/restore) & PrismDaemon boot log + single-prompt dedup
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-v233-guard-'));
  try {
    const pluginDir = path.join(tmpRoot, 'plugins', 'obsidian-prism');
    const hostCfgDir = path.join(tmpRoot, 'host-cfg');
    const watcherStateDir = path.join(tmpRoot, 'watcher-state');
    const missingPortFile = path.join(tmpRoot, 'DevToolsActivePort-missing');
    fs.mkdirSync(watcherStateDir, { recursive: true });

    const mockShortcuts = new Map([
      ['Desktop/Antigravity.lnk', { targetPath: 'C:\\Programs\\antigravity\\Antigravity.exe', arguments: '' }],
      ['StartMenu/Antigravity.lnk', { targetPath: 'C:\\Programs\\antigravity\\Antigravity.exe', arguments: '--disable-gpu' }],
      ['StartMenu/Antigravity Tools.lnk', { targetPath: 'C:\\Tools\\antigravity-tools.exe', arguments: '' }],
      ['TaskBar/Antigravity.lnk', { targetPath: 'C:\\Programs\\antigravity\\Antigravity.exe', arguments: '--remote-debugging-port=9222' }],
    ]);
    const shortcutAdapter = () => ({
      entries: Array.from(mockShortcuts.entries()).map(([lnkPath, v]) => ({
        lnkPath,
        targetPath: v.targetPath,
        arguments: v.arguments,
      })),
      applyUpdates(updates) {
        const applied = [];
        for (const u of updates) {
          const item = mockShortcuts.get(u.lnkPath);
          if (item) {
            item.arguments = u.arguments;
            applied.push(u.lnkPath);
          }
        }
        return { applied, skipped: [] };
      },
    });

    const hostStartMs = Date.now() - 20000;
    const installRes = await installPlugin({
      targetDir: pluginDir,
      hostConfigDir: hostCfgDir,
      startDaemon: false,
      platformOverride: 'win32',
      portFile: missingPortFile,
      shortcutAdapter,
      stateExtraDirs: [watcherStateDir],
      hostProbe: () => [
        {
          pid: 334455,
          imageName: 'Antigravity.exe',
          startMs: hostStartMs,
          exePath: 'C:\\Programs\\antigravity\\Antigravity.exe',
          commandLine: '"C:\\Programs\\antigravity\\Antigravity.exe" --updated',
        },
      ],
    });
    assert.equal(installRes.ok, true);
    assert.equal(installRes.shortcuts.patched.length, 2);
    assert.equal(mockShortcuts.get('Desktop/Antigravity.lnk').arguments, '--remote-debugging-port=0');
    assert.equal(mockShortcuts.get('StartMenu/Antigravity.lnk').arguments, '--disable-gpu --remote-debugging-port=0');
    assert.equal(mockShortcuts.get('StartMenu/Antigravity Tools.lnk').arguments, '', 'Third-party Antigravity Tools.lnk must NOT be touched');
    assert.equal(mockShortcuts.get('TaskBar/Antigravity.lnk').arguments, '--remote-debugging-port=9222', 'Custom debug port must be preserved');
    assert.deepEqual(installRes.deferredRelaunchHost, { pid: 334455, startMs: hostStartMs });

    // Real Windows COM .lnk round-trip verification with >=2 dirs & >=2 .lnk files inside isolated temp folder
    if (process.platform === 'win32') {
      const lnkDirA = path.join(tmpRoot, 'real-shortcuts-desktop');
      const lnkDirB = path.join(tmpRoot, 'real-shortcuts-programs');
      const subDirB = path.join(lnkDirB, 'Antigravity');
      fs.mkdirSync(lnkDirA, { recursive: true });
      fs.mkdirSync(subDirB, { recursive: true });
      const realAgyLnk1 = path.join(lnkDirA, 'Antigravity.lnk');
      const realAgyLnk2 = path.join(subDirB, 'Antigravity.lnk');
      const realToolsLnk = path.join(lnkDirB, 'Antigravity Tools.lnk');
      const createLnkPs = [
        '$ProgressPreference = "SilentlyContinue"',
        '$ws = New-Object -ComObject WScript.Shell',
        '$s1 = $ws.CreateShortcut($env:TEST_AGY_LNK1); $s1.TargetPath = "C:\\Windows\\System32\\Antigravity.exe"; $s1.Arguments = ""; $s1.Save()',
        '$s2 = $ws.CreateShortcut($env:TEST_AGY_LNK2); $s2.TargetPath = "C:\\Windows\\System32\\Antigravity.exe"; $s2.Arguments = "--foo"; $s2.Save()',
        '$s3 = $ws.CreateShortcut($env:TEST_TOOLS_LNK); $s3.TargetPath = "C:\\Windows\\System32\\antigravity-tools.exe"; $s3.Arguments = ""; $s3.Save()',
      ].join('\n');
      execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(createLnkPs, 'utf16le').toString('base64')],
        {
          env: { ...process.env, TEST_AGY_LNK1: realAgyLnk1, TEST_AGY_LNK2: realAgyLnk2, TEST_TOOLS_LNK: realToolsLnk },
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'ignore'],
        }
      );
      const realEnsure = cdp.ensureAntigravityShortcutsCdpFlag({ pluginDir, searchDirs: [lnkDirA, lnkDirB] });
      assert.equal(realEnsure.patched.length, 2);
      assert.equal(realEnsure.skipped.length, 0);
      const readPatchedPs =
        '$ProgressPreference = "SilentlyContinue"; $ws = New-Object -ComObject WScript.Shell; Write-Output ($ws.CreateShortcut($env:TEST_AGY_LNK1).Arguments + "|" + $ws.CreateShortcut($env:TEST_AGY_LNK2).Arguments + "|" + $ws.CreateShortcut($env:TEST_TOOLS_LNK).Arguments)';
      const patchedState = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(readPatchedPs, 'utf16le').toString('base64')],
        {
          env: { ...process.env, TEST_AGY_LNK1: realAgyLnk1, TEST_AGY_LNK2: realAgyLnk2, TEST_TOOLS_LNK: realToolsLnk },
          encoding: 'utf8',
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'ignore'],
        }
      ).trim();
      assert.equal(patchedState, '--remote-debugging-port=0|--foo --remote-debugging-port=0|');
      const realRestore = cdp.restoreAntigravityShortcutsCdpFlag({ pluginDir, searchDirs: [lnkDirA, lnkDirB] });
      assert.equal(realRestore.restored.length, 2);
      const readBack = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(readPatchedPs, 'utf16le').toString('base64')],
        {
          env: { ...process.env, TEST_AGY_LNK1: realAgyLnk1, TEST_AGY_LNK2: realAgyLnk2, TEST_TOOLS_LNK: realToolsLnk },
          encoding: 'utf8',
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'ignore'],
        }
      ).trim();
      assert.equal(readBack, '|--foo|');
    }

    // PrismDaemon boot heartbeat log + deferred PID skip + single-prompt dedup + relaunch spawn on fresh host PID
    let activeMockHost = {
      pid: 334455,
      startMs: hostStartMs + 2500, // 2.5s clock jitter tolerance between installer & daemon/watcher
      exePath: 'C:\\Programs\\antigravity\\Antigravity.exe',
      hasDebugPortSwitch: false,
    };
    let promptCalls = 0;
    let promptDecision = false;
    const spawnedTasks = [];

    const daemon = new PrismDaemon({
      rootDir: pluginDir,
      portFile: missingPortFile,
      pollIntervalMs: 200,
      noPortRelaunchThresholdMs: 60,
      relaunchHooks: {
        stateExtraDirs: [watcherStateDir],
        syncShortcuts: () => ({ supported: true, patched: [] }),
        detectHost: async () => activeMockHost,
        promptUser: async () => {
          promptCalls += 1;
          return promptDecision;
        },
        spawnRelaunch: async (task) => {
          spawnedTasks.push(task);
          return { spawned: true, method: 'mock-breakaway' };
        },
      },
    });

    daemon.start({ claimPid: false, watchFiles: false });
    try {
      await new Promise((r) => setTimeout(r, 160));
      await daemon.tick();
      const logContent = fs.readFileSync(path.join(pluginDir, 'daemon.log'), 'utf8');
      assert.match(logContent, /\[boot\] PrismDaemon started \(pid=\d+, activePort=none,/);
      assert.equal(promptCalls, 0, 'Host pre-recorded by --defer-relaunch-prompt must NOT trigger a prompt');

      // Simulate client auto-update spawning a new bare host PID 445566; user clicks "Later" -> prompts ONCE only
      activeMockHost = {
        pid: 445566,
        startMs: Date.now() - 15000,
        exePath: 'C:\\Programs\\antigravity\\Antigravity.exe',
        hasDebugPortSwitch: false,
      };
      promptDecision = false;
      await daemon.tick();
      await daemon.tick();
      await daemon.tick();
      assert.equal(promptCalls, 1, 'Same bare host PID must prompt at most once even across repeated ticks');
      assert.equal(spawnedTasks.length, 0);

      // Simulate another bare launch PID 556677 where user confirms "Yes" -> spawns detached relaunch helper once
      activeMockHost = {
        pid: 556677,
        startMs: Date.now() - 15000,
        exePath: 'C:\\Programs\\antigravity\\Antigravity.exe',
        hasDebugPortSwitch: false,
      };
      promptDecision = true;
      await daemon.tick();
      await daemon.tick();
      assert.equal(promptCalls, 2);
      assert.equal(spawnedTasks.length, 1);
      assert.equal(spawnedTasks[0].hostPid, 556677);
    } finally {
      await daemon.stop(false);
    }

    // Uninstall restores patched shortcuts cleanly while preserving user flags
    const uninstRes = await uninstallPlugin({
      targetDir: pluginDir,
      hostConfigDir: hostCfgDir,
      noCdp: true,
      platformOverride: 'win32',
      shortcutAdapter,
    });
    assert.equal(uninstRes.ok, true);
    assert.equal(uninstRes.shortcuts.restored.length, 2);
    assert.equal(mockShortcuts.get('Desktop/Antigravity.lnk').arguments, '');
    assert.equal(mockShortcuts.get('StartMenu/Antigravity.lnk').arguments, '--disable-gpu');
    assert.equal(mockShortcuts.get('TaskBar/Antigravity.lnk').arguments, '--remote-debugging-port=9222');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Channel 1 budget (< 684,500 B), periodicModelPicker default standard, style.css peek rule & 0 top-level :has(', () => {
  assert.equal(cdp.DEFAULT_CONFIG.periodicModelPicker, 'standard');
  assert.equal(cdp.shouldEnablePeriodicPicker(cdp.DEFAULT_CONFIG), true);
  assert.equal(cdp.shouldEnablePeriodicPicker({ periodicModelPicker: 'keyboard3d' }), true);
  assert.equal(cdp.shouldEnablePeriodicPicker({ periodicModelPicker: 'off' }), false);
  assert.equal(cdp.buildPeriodicPickerExpression({ ...cdp.DEFAULT_CONFIG, periodicModelPicker: 'off' }), '');
  assert.deepEqual(cdp.PERIODIC_PICKER_2D_MODULE_FILES, [
    'model-catalog.js',
    'host-bridge.js',
    'orch-live-badge.js',
    'periodic-2d-style.js',
    'periodic-2d-view.js',
    'periodic-2d-sync.js',
    'periodic-2d-picker.js',
  ]);
  assert.deepEqual(cdp.PERIODIC_PICKER_MODULE_FILES, [
    'pbr-grain-assets.js',
    'audio-fx.js',
    'model-catalog.js',
    'host-bridge.js',
    'orch-live-badge.js',
    'oled-cyber-screen.js',
    'keyboard-3d-gl.js',
    'bento-ui.js',
    'periodic-picker.js',
  ]);

  const expr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  const ch1Bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(ch1Bytes < 684500, `Channel 1 bundle must stay strictly < 684,500 B (got ${ch1Bytes} B)`);

  const css = fs.readFileSync(path.join(path.dirname(require.resolve('../cdp.js')), 'style.css'), 'utf8');
  assert.ok(
    /\.ag-cs-crab\[data-ag-mascot-peek="1"\][^{]*html\[data-ag-pp-open="1"\] \.ag-cs-crab[^{]*\{z-index:8 !important;pointer-events:none !important;user-select:none !important;/.test(css),
    'style.css must include html[data-ag-pp-open="1"] .ag-cs-crab in the mascot peek pass-through rule'
  );
  const topLevelHas = css
    .split('\n')
    .filter((line) => !/^\s*(?:&|@|\/\*)/.test(line) && /:has\(/.test(line));
  assert.equal(topLevelHas.length, 0, 'style.css must contain 0 top-level :has() rules');
});

test('Issue #175 / PR #114: home toolbarPlacement="top" stays compact (no 46px gap), raises z-index:26 with pointer pass-through, and auto-peeks on narrow width & resize', () => {
  const timers = new Set();
  const rafQueue = [];
  const winListeners = new Map();
  function makeEl(tag, opts = {}) {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const styles = new Map();
    const rectBox = opts.rect || { top: 0, left: 0, right: 640, bottom: 80, width: 640, height: 80 };
    const node = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      id: opts.id || '',
      className: opts.className || '',
      hidden: false,
      children: [],
      parentElement: null,
      parentNode: null,
      textContent: opts.text || '',
      _rect: rectBox,
      style: {
        setProperty(k, v) { styles.set(k, String(v)); },
        getPropertyValue(k) { return styles.get(k) || ''; },
        removeProperty(k) { styles.delete(k); },
      },
      classList: {
        contains: (c) => String(node.className).split(/\s+/).includes(c),
        add: (...cs) => { node.className = Array.from(new Set([...String(node.className).split(/\s+/).filter(Boolean), ...cs])).join(' '); },
        remove: (...cs) => { node.className = String(node.className).split(/\s+/).filter((c) => !cs.includes(c)).join(' '); },
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') node.id = String(v);
        if (k === 'class') node.className = String(v);
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); if (k === 'id') node.id = ''; },
      appendChild(c) { c.parentElement = node; c.parentNode = node; node.children.push(c); return c; },
      removeChild(c) { node.children = node.children.filter((x) => x !== c); c.parentElement = null; c.parentNode = null; return c; },
      remove() { if (node.parentElement) node.parentElement.removeChild(node); },
      contains(target) { let cur = target; while (cur) { if (cur === node) return true; cur = cur.parentElement; } return false; },
      getBoundingClientRect() { return node._rect; },
      matches(sel) {
        const matchOne = (el, part) => {
          if (part.startsWith('#')) return el.id === part.slice(1).replace(/\\\./g, '.');
          if (part.startsWith('.')) return el.classList.contains(part.slice(1));
          const am = part.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
          if (am) return am[2] !== undefined ? el.getAttribute(am[1]) === am[2] : el.hasAttribute(am[1]);
          if (/^[a-z0-9_-]+$/i.test(part)) return el.tagName.toLowerCase() === part.toLowerCase();
          return false;
        };
        return sel.split(',').some((raw) => {
          const parts = raw.trim().split(/\s+/).filter(Boolean);
          if (!parts.length || !matchOne(node, parts[parts.length - 1])) return false;
          let cur = node.parentElement;
          for (let i = parts.length - 2; i >= 0; i--) {
            while (cur && !matchOne(cur, parts[i])) cur = cur.parentElement;
            if (!cur) return false;
            cur = cur.parentElement;
          }
          return true;
        });
      },
      closest(sel) { let c = node; while (c) { if (c.matches(sel)) return c; c = c.parentElement; } return null; },
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
      querySelectorAll(sel) {
        const out = [];
        const visit = (cur) => { for (const c of cur.children) { if (c.matches(sel)) out.push(c); visit(c); } };
        visit(node);
        return out;
      },
      addEventListener() {},
      removeEventListener() {},
    };
    return node;
  }

  const html = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body', { className: 'theme-dark' });
  html.appendChild(head);
  html.appendChild(body);

  const home = makeEl('div', { className: 'agy-home' });
  const inputBox = makeEl('div', { attrs: { 'data-testid': 'agent-input-box' } });
  const composerShell = makeEl('div', { id: 'antigravity.agentSidePanelInputBox', className: 'surface-composer' });
  const topToolbarWrap = makeEl('div', { className: 'relative z-[1]' });
  const topToolbar = makeEl('div', { attrs: { 'data-testid': 'input-box-bottom-toolbar' } });
  topToolbar.appendChild(makeEl('button', { text: 'This Computer', rect: { top: 0, left: 0, right: 110, bottom: 28, width: 110, height: 28 } }));
  topToolbar.appendChild(makeEl('button', { text: 'Workspace', rect: { top: 0, left: 118, right: 210, bottom: 28, width: 92, height: 28 } }));
  topToolbar.appendChild(makeEl('button', { text: 'Local checkout', rect: { top: 0, left: 218, right: 310, bottom: 28, width: 92, height: 28 } }));
  topToolbarWrap.appendChild(topToolbar);
  const card = makeEl('div', { className: 'surface-composer-card' });
  card.appendChild(makeEl('div', { className: 'agy-composer-footer' }));
  composerShell.appendChild(topToolbarWrap);
  composerShell.appendChild(card);
  inputBox.appendChild(composerShell);
  home.appendChild(inputBox);
  body.appendChild(home);

  const doc = {
    documentElement: html,
    head,
    body,
    hidden: false,
    readyState: 'complete',
    createElement: (t) => makeEl(t),
    getElementById: (id) => {
      const find = (n) => (n.id === id ? n : n.children.map(find).find(Boolean) || null);
      return find(html);
    },
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    addEventListener() {},
    removeEventListener() {},
  };

  const sandbox = {
    window: null,
    globalThis: null,
    document: doc,
    navigator: { language: 'zh-CN' },
    location: { pathname: '/' },
    localStorage: { _m: {}, getItem(k) { return this._m[k] || null; }, setItem(k, v) { this._m[k] = String(v); } },
    getComputedStyle: () => ({ display: 'flex', visibility: 'visible', position: 'relative', getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    addEventListener(ev, fn) { if (!winListeners.has(ev)) winListeners.set(ev, new Set()); winListeners.get(ev).add(fn); },
    removeEventListener(ev, fn) { winListeners.get(ev)?.delete(fn); },
    requestAnimationFrame: (fn) => { rafQueue.push(fn); return rafQueue.length; },
    cancelAnimationFrame: () => {},
    setTimeout: (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; },
    clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    Node: { ELEMENT_NODE: 1 },
    HTMLElement: function () {},
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, Uint8Array, Float32Array, Intl,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const flushRaf = () => { while (rafQueue.length) rafQueue.shift()(Date.now()); };

  try {
    const res = vm.runInNewContext(cdp.buildInjectExpression(cdp.DEFAULT_CONFIG), sandbox);
    assert.equal(res.status, 'ok');
    vm.runInNewContext(cdp.buildMascotChannelExpression(cdp.DEFAULT_CONFIG), sandbox);
    assert.equal(topToolbarWrap.getAttribute('data-ag-cs-top-toolbar'), '1', 'home top toolbar wrapper must get data-ag-cs-top-toolbar');
    assert.equal(topToolbarWrap.style.getPropertyValue('margin-bottom'), '', 'home top toolbar wrapper must stay compact without 46px gap');
    const crabStage = card.querySelector('.ag-cs-crab');
    assert.ok(crabStage, 'mascot stage must mount on home composer card');
    assert.equal(crabStage.getAttribute('data-ag-mascot-peek'), null, 'wide home top toolbar must keep mascot full-height (non-peek) in open right space');

    // Narrow viewport resize where toolbar buttons leave < 104px free runway: compact layout remains & mascot auto-peeks via window resize
    card._rect = { top: 0, left: 0, right: 360, bottom: 80, width: 360, height: 80 };
    for (const fn of winListeners.get('resize') || []) fn();
    flushRaf();
    assert.equal(topToolbarWrap.style.getPropertyValue('margin-bottom'), '', 'narrow home top toolbar must still avoid 46px gap');
    assert.equal(crabStage.getAttribute('data-ag-mascot-peek'), '1', 'narrow home top toolbar must auto-peek mascot on resize so pills stay unobstructed');

    card._rect = { top: 0, left: 0, right: 640, bottom: 80, width: 640, height: 80 };
    for (const fn of winListeners.get('resize') || []) fn();
    flushRaf();
    assert.equal(crabStage.getAttribute('data-ag-mascot-peek'), null, 'widening home composer on resize must restore full-height mascot');

    const cssSrc = fs.readFileSync(path.join(path.dirname(require.resolve('../cdp.js')), 'style.css'), 'utf8');
    assert.ok(
      cssSrc.includes('[data-ag-cs-top-toolbar="1"]{position:relative!important;z-index:26!important;pointer-events:none!important;& :is(button,[role="button"],a){pointer-events:auto!important}}') &&
        !cssSrc.includes('[data-ag-cs-top-toolbar="1"]{margin-bottom:46px'),
      'style.css must remove 46px margin-bottom and elevate top toolbar to z-index:26 with pointer-events pass-through'
    );

    sandbox.window.__agClaudeStyle.refreshConfig({ ...cdp.DEFAULT_CONFIG, mascot: 'off' });
    assert.equal(topToolbarWrap.hasAttribute('data-ag-cs-top-toolbar'), false, 'mascot=off must clear data-ag-cs-top-toolbar');
    assert.equal(topToolbarWrap.style.getPropertyValue('margin-bottom'), '', 'mascot=off must clear margin-bottom');

    sandbox.window.__agClaudeStyle.refreshConfig(cdp.DEFAULT_CONFIG);
    assert.equal(topToolbarWrap.getAttribute('data-ag-cs-top-toolbar'), '1');
    vm.runInNewContext(cdp.REMOVE_EXPRESSION, sandbox);
    assert.equal(topToolbarWrap.hasAttribute('data-ag-cs-top-toolbar'), false, 'REMOVE_EXPRESSION must strip data-ag-cs-top-toolbar');
    assert.equal(topToolbarWrap.style.getPropertyValue('margin-bottom'), '', 'REMOVE_EXPRESSION must clear margin-bottom');
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('SSOT sync (#258 light cold-start, shared __agPrismWriteEpoch, __fromFile wins over stale localStorage, pollIntervalMs kept, syncDock, effortMemory attr, RPC Dock epoch)', async () => {
  const { RpcDispatcher } = await import('../src/daemon/rpc-dispatcher.mjs');
  const timers = new Set();
  const makeEnv = ({ colorScheme = '', computedBg = '', matchesDark = false, lsInit = {} } = {}) => {
    const attrs = new Map();
    const bodyAttrs = new Map();
    const headChildren = [];
    const bodyChildren = [];
    const winListeners = new Map();
    const dockSyncs = [];
    const wireCalls = [];
    const makeNode = (tag) => {
      const m = new Map();
      const ch = [];
      return {
        nodeType: 1, tagName: tag.toUpperCase(), style: { colorScheme: '', setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
        classList: { contains: () => false, add() {}, remove() {} },
        children: ch, childNodes: ch,
        appendChild(n) { ch.push(n); n.parentElement = this; n.parentNode = this; return n; },
        remove() {},
        setAttribute(k, v) { m.set(k, String(v)); }, getAttribute(k) { return m.get(k) ?? null; },
        hasAttribute(k) { return m.has(k); }, removeAttribute(k) { m.delete(k); },
        querySelector: () => null, querySelectorAll: () => [], closest: () => null,
      };
    };
    const html = makeNode('html');
    html.style.colorScheme = colorScheme;
    const head = makeNode('head');
    const body = makeNode('body');
    const doc = {
      readyState: 'complete', hidden: false, documentElement: html, head, body,
      createElement: (t) => makeNode(t),
      getElementById: (id) => headChildren.find((x) => x.id === id) || null,
      querySelector: () => null, querySelectorAll: () => [],
      addEventListener() {}, removeEventListener() {},
    };
    const sb = {
      document: doc, navigator: { language: 'en' }, location: { pathname: '/' },
      innerWidth: 1200, innerHeight: 800, devicePixelRatio: 1,
      localStorage: { _m: { ...lsInit }, getItem(k) { return this._m[k] ?? null; }, setItem(k, v) { this._m[k] = String(v); }, removeItem(k) { delete this._m[k]; } },
      matchMedia: (q) => ({ matches: String(q).includes('light') ? !matchesDark : matchesDark, addEventListener() {}, removeEventListener() {} }),
      getComputedStyle: () => ({ backgroundColor: computedBg, getPropertyValue: () => '' }),
      MutationObserver: class { observe() {} disconnect() {} }, ResizeObserver: class { observe() {} disconnect() {} },
      addEventListener(ev, fn) { if (!winListeners.has(ev)) winListeners.set(ev, new Set()); winListeners.get(ev).add(fn); },
      removeEventListener(ev, fn) { winListeners.get(ev)?.delete(fn); },
      requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
      setTimeout: (fn, ms) => { const id = setTimeout(() => { timers.delete(id); fn(); }, ms); timers.add(id); return id; },
      clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
      setInterval: () => 1, clearInterval: () => {},
      performance: { now: () => Date.now() },
      __agPrismDock: { sync: (c) => dockSyncs.push(c) },
      __agPrismSetting: (raw) => wireCalls.push(JSON.parse(raw)),
      Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, RegExp, Uint8Array, Float32Array, Intl,
    };
    sb.window = sb; sb.globalThis = sb;
    return { sb, html, doc, dockSyncs, wireCalls, winListeners };
  };

  try {
    // 1) #258 cold start: colorScheme='light' without theme classes -> light theme (not dark)
    const e1 = makeEnv({ colorScheme: 'light', matchesDark: true });
    vm.runInNewContext(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'en' }, { noDiskCache: true }), e1.sb);
    assert.equal(e1.html.getAttribute('data-ag-cs-theme'), 'light', 'colorScheme="light" with no theme class must resolve to light theme');

    // 2) #258 cold start: no classes, no colorScheme, matchMedia dark=false -> light theme
    const e2 = makeEnv({
      colorScheme: '', matchesDark: false,
      lsInit: { 'ag-prism:config': JSON.stringify({ palette: 'warm', effortMemory: 'on', pollIntervalMs: 30000 }) },
    });
    vm.runInNewContext(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', effortMemory: 'off', pollIntervalMs: 45000, language: 'en' }, { noDiskCache: true }), e2.sb);
    assert.equal(e2.html.getAttribute('data-ag-cs-theme'), 'light', 'matchMedia prefers-color-scheme:dark=false must resolve to light theme');
    // __fromFile wins over stale localStorage and retains pollIntervalMs
    const state = e2.sb.__agPrism.getState().cfg;
    assert.equal(state.palette, 'obsidian', '__fromFile config.json must overwrite stale localStorage');
    assert.equal(state.pollIntervalMs, 45000, 'stripRuntimeMetaKeys must retain pollIntervalMs');
    assert.equal(e2.html.getAttribute('data-ag-cs-effort-memory'), 'off', 'effortMemory=off must stamp data-ag-cs-effort-memory="off"');

    // 3) Shared __agPrismWriteEpoch advances monotonically and syncDock is called on saveSettingsBatch, storage, and sync
    e2.sb.__agPrismWriteEpoch = 5;
    e2.sb.__agPrism.saveSettingsBatch({ palette: 'warm' });
    assert.equal(e2.wireCalls[0].clientEpoch, 6, 'saveSettingsBatch must advance shared window.__agPrismWriteEpoch (5 -> 6)');
    assert.equal(e2.sb.__agPrismWriteEpoch, 6);
    assert.equal(e2.dockSyncs.at(-1)?.palette, 'warm', 'applyLocalPatch must notify __agPrismDock.sync');

    const syncCountBeforeStorage = e2.dockSyncs.length;
    for (const fn of e2.winListeners.get('storage') || []) fn({ key: 'ag-prism:config' });
    assert.ok(e2.dockSyncs.length > syncCountBeforeStorage, 'onWinStorage must notify __agPrismDock.sync');

    const syncCountBeforeApiSync = e2.dockSyncs.length;
    e2.sb.__agPrism.sync({ cornerStyle: 'soft' });
    assert.ok(e2.dockSyncs.length > syncCountBeforeApiSync, 'api.sync must notify __agPrismDock.sync');

    // 3b) #258 / PR #274: explicit colorScheme / prefers-color-scheme:light beats cold-start dark placeholder bg; without them, computed backgroundColor luma resolves light/dark before dark fallback
    const eCsLight = makeEnv({ computedBg: 'rgb(11, 11, 14)', colorScheme: 'light', matchesDark: true });
    vm.runInNewContext(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'en' }, { noDiskCache: true }), eCsLight.sb);
    assert.equal(eCsLight.html.getAttribute('data-ag-cs-theme'), 'light', 'Explicit colorScheme="light" must beat cold-start dark placeholder backgroundColor');
    const eMmLight = makeEnv({ computedBg: 'rgb(11, 11, 14)', colorScheme: '', matchesDark: false });
    vm.runInNewContext(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'en' }, { noDiskCache: true }), eMmLight.sb);
    assert.equal(eMmLight.html.getAttribute('data-ag-cs-theme'), 'light', 'prefers-color-scheme:light must beat cold-start dark placeholder backgroundColor');
    const eBgLight = makeEnv({ computedBg: 'rgb(245, 245, 247)', colorScheme: '', matchesDark: true });
    vm.runInNewContext(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'en' }, { noDiskCache: true }), eBgLight.sb);
    assert.equal(eBgLight.html.getAttribute('data-ag-cs-theme'), 'light', 'Light computed backgroundColor must beat dark fallback when colorScheme/prefers-light unset');
    const eBgDark = makeEnv({ computedBg: 'rgb(11, 11, 14)', colorScheme: '', matchesDark: true });
    vm.runInNewContext(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'en' }, { noDiskCache: true }), eBgDark.sb);
    assert.equal(eBgDark.html.getAttribute('data-ag-cs-theme'), 'dark', 'Dark computed backgroundColor must resolve dark');
    eCsLight.sb.__agPrism.destroy();
    eMmLight.sb.__agPrism.destroy();
    eBgLight.sb.__agPrism.destroy();
    eBgDark.sb.__agPrism.destroy();

    // 3c) P1-Stale: __fromFile with __ackEpoch=0 must not clobber unacked in-flight local write, localStorage, K_LC, or K_FCFG (even when other keys changed on disk, without __agEp, or across CODE_HASH rebuild)
    e2.sb.localStorage.setItem('ag-prism:lastFileConfig', JSON.stringify({ palette: 'obsidian', accentTone: 'follow', __s: 1 }));
    e2.sb.localStorage.setItem('ag-claude-style:config', JSON.stringify({ palette: 'warm' }));
    e2.sb.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', accentTone: 'cobalt', __fromFile: true });
    assert.equal(e2.sb.__agPrism.getState().cfg.palette, 'warm', 'Unacked __fromFile snapshot must not clobber in-flight local write');
    assert.equal(e2.sb.__agPrism.getState().cfg.accentTone, 'follow', 'Unacked __fromFile snapshot must skip disk writeback while local write is pending');
    assert.equal(JSON.parse(e2.sb.localStorage.getItem('ag-prism:config')).palette, 'warm', 'In-flight localStorage must stay preserved');
    assert.ok(e2.sb.localStorage.getItem('ag-claude-style:config'), 'pL early return must not prematurely delete legacy K_LC');
    assert.equal(JSON.parse(e2.sb.localStorage.getItem('ag-prism:lastFileConfig')).__s, 1, 'Unacked refresh must not advance K_FCFG');
    // Rebuild ui-runtime with different codeHash while epoch 6 is still unacked (also verify legacy __agPrismWriteEpoch without __agEp)
    delete e2.sb.__agEp;
    e2.sb.__agPrism.codeHash = 'old-hash-1';
    vm.runInNewContext(cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian' }, { noDiskCache: true }), e2.sb);
    assert.equal(e2.sb.__agPrism.getState().cfg.palette, 'warm', 'Reinject with legacy __agPrismWriteEpoch > 0 (even without __agEp) must preserve in-flight local write');
    assert.equal(e2.sb.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', accentTone: 'cobalt', __fromFile: true, __ackEpoch: 6 }), true, 'Acked snapshot >= localWriteEpoch must clear pending window');
    assert.equal(e2.sb.__agPrism.getState().cfg.palette, 'obsidian');
    assert.equal(e2.sb.__agPrism.getState().cfg.accentTone, 'cobalt');

    // destroy() cleans data-ag-cs-effort-memory
    e2.sb.__agPrism.destroy();
    assert.equal(e2.html.hasAttribute('data-ag-cs-effort-memory'), false, 'destroy() must remove data-ag-cs-effort-memory');

    // 4) dispatchPrismDockBinding sets entry.pendingAckEpoch only for write actions (after persistence / before broadcast, never re-filling after broadcast zeroes it)
    const entry = {
      session: { closed: false, send: async () => ({}) },
      mainFrameId: 'f1',
      sidebarHostVerified: true,
      contextFrames: new Map([[1, { frameId: 'f1', isDefault: true, type: 'default' }]]),
      pendingAckEpoch: 2,
    };
    let resolveSlowDock = null, slowMode = false, observedAckInBroadcast = 0;
    const rpc = new RpcDispatcher({
      getCdp: () => ({ SETTING_BINDING: '__agPrismSetting', readConfig: () => ({}) }),
      sessionRegistry: { sessions: new Map([['t1', entry]]), getEntry: () => entry },
      invokeBroadcastConfigRefresh: async () => {
        observedAckInBroadcast = entry.pendingAckEpoch;
        entry.pendingAckEpoch = 0; // simulate channel-sync-engine consuming & clearing pendingAckEpoch
      },
      channelOrchestrator: {
        isRunning: () => true,
        verifyAndHealEntry: async () => {},
        ensureWallpaperService: () => (slowMode
          ? new Promise((r) => { resolveSlowDock = r; })
          : Promise.resolve({ handleAction: async () => ({ ok: true }) })),
      },
    });
    await rpc.handleBindingCall(entry, {
      name: '__agPrismDockCall',
      payload: JSON.stringify({ id: 1, action: 'unknown-bad-action', clientEpoch: 9 }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 2, 'Failed Dock RPC must never advance pendingAckEpoch');
    await rpc.handleBindingCall(entry, {
      name: '__agPrismDockCall',
      payload: JSON.stringify({ id: 10, action: 'host-bridge-spec', clientEpoch: 99 }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 2, 'Read-only Dock RPC must never advance pendingAckEpoch');
    await rpc.handleBindingCall(entry, {
      name: '__agPrismDockCall',
      payload: JSON.stringify({ id: 2, action: 'we-scene-apply-baked', payload: { clientEpoch: 5 } }),
      executionContextId: 1,
    });
    assert.equal(observedAckInBroadcast, 5, 'Nested payload.clientEpoch on write action must deliver pendingAckEpoch=5 to broadcast');
    assert.equal(entry.pendingAckEpoch, 0, 'Consumed pendingAckEpoch=5 must stay 0 after broadcast');
    entry.pendingAckEpoch = 5;
    await rpc.handleBindingCall(entry, {
      name: '__agPrismDockCall',
      payload: JSON.stringify({ id: 3, action: 'unknown-bad-action', clientEpoch: 9 }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 5, 'Failed Dock RPC after epoch 5 must keep pendingAckEpoch at 5');
    slowMode = true;
    const inFlightRpc = rpc.handleBindingCall(entry, {
      name: '__agPrismDockCall',
      payload: JSON.stringify({ id: 4, action: 'we-scene-switch-mode', clientEpoch: 12 }),
      executionContextId: 1,
    });
    await new Promise((r) => setTimeout(r, 15));
    assert.equal(entry.pendingAckEpoch, 5, 'pendingAckEpoch must NOT be pre-written while Dock RPC await is still pending');
    resolveSlowDock({ handleAction: async (_a, _p, hooks) => { await hooks?.onConfigChanged?.({}); return { ok: true }; } });
    await inFlightRpc;
    assert.equal(observedAckInBroadcast, 12, 'First-round broadcast triggered after persistence must already observe pendingAckEpoch=12');
    assert.equal(entry.pendingAckEpoch, 0, 'Once broadcast consumes pendingAckEpoch=12, handleBindingCall return must NOT re-fill 12');

    // 5) channel-sync-engine preserves entryAck when fast refresh returns refreshed:false and falls back to injectSnap
    const { runBroadcastConfigRefresh } = await import('../src/daemon/channel-sync-engine.mjs');
    const syncEvals = [];
    const syncEntry = {
      session: { closed: false, send: async () => ({}), evaluate: async (expr) => { syncEvals.push(expr); return expr === 'FAST_EXPR' ? { refreshed: false } : { status: 'ok' }; } },
      pendingAckEpoch: 7,
      channelStates: {},
    };
    await runBroadcastConfigRefresh({
      _broadcastPending: true,
      _broadcastRunning: false,
      _broadcastWaiters: [],
      _configSeq: 1,
      injectExpr: '(() => __agCsUiMain({"palette":"obsidian","__fromFile":true}))()',
      sessionRegistry: { sessions: new Map([['s1', syncEntry]]), runExclusive: async (_e, fn) => fn() },
      getCdp: () => ({
        readConfig: () => ({ ...cdp.DEFAULT_CONFIG }),
        buildConfigRefreshExpression: (_c, meta) => (meta?.__ackEpoch === 7 ? 'FAST_EXPR' : 'BAD'),
        buildInjectExpression: () => '(() => __agCsUiMain({"palette":"obsidian","__fromFile":true}))()',
      }),
      services: { syncOptionalServices: async () => {}, stopOmniServer: async () => {} },
      isChannelEnabled: () => false,
      getRegisteredChannel: () => null,
      getChannelExpr: () => '',
      buildChannelExpr: () => '',
      setChannelExpr: () => {},
      getChannelExprHash: () => '',
      getChannelCfgSig: () => '',
      invokeRebuildBundle: () => {},
      swarmManager: { syncSwarmSessionsForConfig: async () => {}, syncIsolatedHostI18n: async () => {} },
      syncChannelsForEntry: async () => {},
    });
    assert.ok(syncEvals.some((e) => e.includes('"__ackEpoch":7,"__fromFile":true')), 'injectSnap fallback must carry __ackEpoch:7');
    assert.equal(syncEntry.pendingAckEpoch, 0);
  } finally {
    for (const id of timers) clearTimeout(id);
  }
});

test('P0-2 epoch dispatcher paths (ai-clear-keys & WALLPAPER_BINDING) and two-window onWinStorage anti-ping-pong', async () => {
  const { RpcDispatcher } = await import('../src/daemon/rpc-dispatcher.mjs');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-p02-epoch-'));
  const timers = new Set();

  try {
    // 1) RpcDispatcher: ai-clear-keys & handleWallpaperBinding clientEpoch handling
    const entry = {
      session: { closed: false, send: async () => ({}) },
      mainFrameId: 'f1',
      sidebarHostVerified: true,
      contextFrames: new Map([[1, { frameId: 'f1', isDefault: true, type: 'default' }]]),
      pendingAckEpoch: 0,
    };
    let observedAckInBroadcast = 0;
    const rpc = new RpcDispatcher({
      getCdp: () => ({
        SETTING_BINDING: '__agPrismSetting',
        WALLPAPER_BINDING: '__agPrismWallpaperCall',
        readConfig: () => ({ ...cdp.DEFAULT_CONFIG }),
      }),
      sessionRegistry: { sessions: new Map([['t1', entry]]), getEntry: () => entry },
      invokeBroadcastConfigRefresh: async () => {
        observedAckInBroadcast = entry.pendingAckEpoch;
        entry.pendingAckEpoch = 0;
      },
      channelOrchestrator: {
        _rootDir: tmpDir,
        isRunning: () => true,
        services: {},
      },
    });

    await rpc.handleBindingCall(entry, {
      name: '__agPrismDockCall',
      payload: JSON.stringify({ id: 21, action: 'ai-clear-keys', clientEpoch: 15 }),
      executionContextId: 1,
    });
    assert.equal(observedAckInBroadcast, 15, 'ai-clear-keys must deliver pendingAckEpoch=15 during broadcast');
    assert.equal(entry.pendingAckEpoch, 0, 'entry.pendingAckEpoch must reset to 0 after broadcast consumes it');

    // WALLPAPER_BINDING set-theme mutating success -> advances pendingAckEpoch monotonically
    entry.pendingAckEpoch = 10;
    rpc.executeWallpaperRpc = async () => ({ ok: true });
    await rpc.handleBindingCall(entry, {
      name: '__agPrismWallpaperCall',
      payload: JSON.stringify({ id: 220, action: 'set-theme', clientEpoch: 4 }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 10, 'WALLPAPER_BINDING set-theme must preserve higher pendingAckEpoch via Math.max');

    entry.pendingAckEpoch = 0;
    await rpc.handleBindingCall(entry, {
      name: '__agPrismWallpaperCall',
      payload: JSON.stringify({ id: 22, action: 'set-theme', clientEpoch: 18 }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 18, 'WALLPAPER_BINDING set-theme ok:true must advance pendingAckEpoch to 18');

    // WALLPAPER_BINDING set-theme failure -> reverts pendingAckEpoch to prevAck (3)
    entry.pendingAckEpoch = 3;
    rpc.executeWallpaperRpc = async () => ({ ok: false, error: 'boom' });
    await rpc.handleBindingCall(entry, {
      name: '__agPrismWallpaperCall',
      payload: JSON.stringify({ id: 23, action: 'set-theme', clientEpoch: 18 }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 3, 'WALLPAPER_BINDING set-theme ok:false must revert pendingAckEpoch to prevAck=3');

    // P0-1: WALLPAPER_BINDING save-config must NOT write pendingAckEpoch (isolated wpEp=1 must not pollute main config ack)
    entry.pendingAckEpoch = 0;
    rpc.executeWallpaperRpc = async () => ({ ok: true });
    await rpc.handleBindingCall(entry, {
      name: '__agPrismWallpaperCall',
      payload: JSON.stringify({ id: 231, action: 'save-config', clientEpoch: 1, payload: { enabled: false } }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 0, 'WALLPAPER_BINDING save-config must NOT touch entry.pendingAckEpoch');

    entry.pendingAckEpoch = 3;
    await rpc.handleBindingCall(entry, {
      name: '__agPrismWallpaperCall',
      payload: JSON.stringify({ id: 232, action: 'save-config', clientEpoch: 99, payload: { enabled: true } }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 3, 'WALLPAPER_BINDING save-config must leave existing entry.pendingAckEpoch=3 untouched');

    // WALLPAPER_BINDING read-only action (get-state) -> must NOT advance pendingAckEpoch
    rpc.executeWallpaperRpc = async () => ({ ok: true, config: { enabled: false } });
    await rpc.handleBindingCall(entry, {
      name: '__agPrismWallpaperCall',
      payload: JSON.stringify({ id: 24, action: 'get-state', clientEpoch: 99 }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 3, 'Read-only WALLPAPER_BINDING get-state must NOT advance pendingAckEpoch');

    // P0-1 end-to-end: main config write (ce=5) -> wallpaper save-config (wpEp=1) -> subsequent main broadcast refresh NOT skippedStale
    entry.pendingAckEpoch = 0;
    observedAckInBroadcast = 0;
    let livePalette = 'obsidian';
    rpc.getCdp = () => ({
      SETTING_BINDING: '__agPrismSetting',
      WALLPAPER_BINDING: '__agPrismWallpaperCall',
      readConfig: () => ({ ...cdp.DEFAULT_CONFIG, palette: livePalette }),
    });
    rpc.channelOrchestrator.updateConfigBatchWithResult = (entries) => {
      if (entries?.palette) livePalette = entries.palette;
      return { ok: true, config: { ...cdp.DEFAULT_CONFIG, palette: livePalette } };
    };
    await rpc.handleBindingCall(entry, {
      name: '__agPrismSetting',
      payload: JSON.stringify({ id: 101, key: 'palette', value: 'warm', clientEpoch: 5 }),
      executionContextId: 1,
    });
    assert.equal(observedAckInBroadcast, 5, 'Main config write must broadcast with pendingAckEpoch=5');
    assert.equal(entry.pendingAckEpoch, 0, 'Main config broadcast must clear pendingAckEpoch');
    await rpc.handleBindingCall(entry, {
      name: '__agPrismWallpaperCall',
      payload: JSON.stringify({ id: 25, action: 'save-config', clientEpoch: 1, payload: { enabled: false } }),
      executionContextId: 1,
    });
    assert.equal(entry.pendingAckEpoch, 0, 'Wallpaper save-config with clientEpoch=1 must NOT re-arm pendingAckEpoch=1');

    // 2) Two-window shared localStorage onWinStorage zero write-back & zero ping-pong
    const sharedLs = new Map();
    const writes = [];
    const w2StorageWrites = [];
    let inW2StorageHandler = false;
    const windows = [];

    const makeWinSandbox = (winId) => {
      const winListeners = new Map();
      const makeNode = (tag) => {
        const m = new Map();
        const ch = [];
        return {
          nodeType: 1,
          tagName: tag.toUpperCase(),
          style: { colorScheme: '', setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
          classList: { contains: () => false, add() {}, remove() {} },
          children: ch,
          childNodes: ch,
          appendChild(n) { ch.push(n); n.parentElement = this; n.parentNode = this; return n; },
          remove() {},
          setAttribute(k, v) { m.set(k, String(v)); },
          getAttribute(k) { return m.get(k) ?? null; },
          hasAttribute(k) { return m.has(k); },
          removeAttribute(k) { m.delete(k); },
          querySelector: () => null,
          querySelectorAll: () => [],
          closest: () => null,
        };
      };
      const html = makeNode('html');
      const head = makeNode('head');
      const body = makeNode('body');
      const doc = {
        readyState: 'complete',
        hidden: false,
        documentElement: html,
        head,
        body,
        createElement: (t) => makeNode(t),
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
      };
      const sb = {
        document: doc,
        navigator: { language: 'en' },
        location: { pathname: '/' },
        innerWidth: 1200,
        innerHeight: 800,
        devicePixelRatio: 1,
        localStorage: {
          getItem(k) { return sharedLs.has(k) ? sharedLs.get(k) : null; },
          setItem(k, v) {
            const strVal = String(v);
            writes.push({ winId, key: k, value: strVal });
            if (winId === 'w2' && inW2StorageHandler) {
              w2StorageWrites.push({ key: k, value: strVal });
            }
            sharedLs.set(k, strVal);
            for (const peer of windows) {
              if (peer.id === winId) continue;
              const prevInW2 = inW2StorageHandler;
              if (peer.id === 'w2') inW2StorageHandler = true;
              try {
                for (const fn of [...(peer.winListeners.get('storage') || [])]) {
                  fn({ key: k, newValue: strVal });
                }
              } finally {
                inW2StorageHandler = prevInW2;
              }
            }
          },
          removeItem(k) { sharedLs.delete(k); },
        },
        matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
        getComputedStyle: () => ({ backgroundColor: 'rgb(11, 11, 14)', getPropertyValue: () => '' }),
        MutationObserver: class { observe() {} disconnect() {} },
        ResizeObserver: class { observe() {} disconnect() {} },
        addEventListener(ev, fn) {
          if (!winListeners.has(ev)) winListeners.set(ev, new Set());
          winListeners.get(ev).add(fn);
        },
        removeEventListener(ev, fn) { winListeners.get(ev)?.delete(fn); },
        requestAnimationFrame: () => 0,
        cancelAnimationFrame: () => {},
        setTimeout: (fn, ms) => {
          const id = setTimeout(() => { timers.delete(id); fn(); }, ms);
          timers.add(id);
          return id;
        },
        clearTimeout: (id) => { timers.delete(id); clearTimeout(id); },
        setInterval: () => 1,
        clearInterval: () => {},
        performance: { now: () => Date.now() },
        Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, RegExp, Uint8Array, Float32Array, Intl,
      };
      sb.window = sb;
      sb.globalThis = sb;
      const winObj = { id: winId, sb, winListeners };
      windows.push(winObj);
      return winObj;
    };

    const w1 = makeWinSandbox('w1');
    const w2 = makeWinSandbox('w2');
    const bootExpr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', language: 'en' }, { noDiskCache: true });
    vm.runInNewContext(bootExpr, w1.sb);
    vm.runInNewContext(bootExpr, w2.sb);
    assert.equal(w1.sb.__agPrism.getState().cfg.palette, 'obsidian');
    assert.equal(w2.sb.__agPrism.getState().cfg.palette, 'obsidian');

    writes.length = 0;
    w2StorageWrites.length = 0;

    w1.sb.__agPrism.refreshConfig({
      ...cdp.DEFAULT_CONFIG,
      palette: 'warm',
      accentTone: 'cobalt',
      __fromFile: true,
      __ackEpoch: 0,
    });

    assert.equal(w2.sb.__agPrism.getState().cfg.palette, 'warm', 'w2 must adopt palette=warm via storage event');
    assert.equal(w2.sb.__agPrism.getState().cfg.accentTone, 'cobalt', 'w2 must adopt accentTone=cobalt via storage event');
    assert.equal(w2StorageWrites.length, 0, 'w2 must perform 0 localStorage.setItem calls inside onWinStorage');
    assert.equal(writes.filter((w) => w.winId === 'w2').length, 0, 'w2 must never write back to localStorage or ping-pong w1');
    assert.equal(w1.sb.__agPrism.getState().cfg.palette, 'warm', 'w1 palette must stay warm without rollback');

    w1.sb.__agPrism.destroy();
    w2.sb.__agPrism.destroy();
  } finally {
    for (const id of timers) clearTimeout(id);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P0-2 ui-runtime sendWire failure, exception, timeout, and multi-inflight guard prevent permanent preserveLocal lockup', async () => {
  const prevTimers = new Map();
  let nextTimerId = 1;
  const clearedIds = [];
  const lsMap = new Map();
  let prevResolveCalledWith = null;
  const makeNode = (tag) => {
    const m = new Map();
    const ch = [];
    return {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      style: { colorScheme: '', setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
      classList: { contains: () => false, add() {}, remove() {} },
      children: ch,
      childNodes: ch,
      appendChild(n) { ch.push(n); n.parentElement = this; n.parentNode = this; return n; },
      remove() {},
      setAttribute(k, v) { m.set(k, String(v)); },
      getAttribute(k) { return m.get(k) ?? null; },
      hasAttribute(k) { return m.has(k); },
      removeAttribute(k) { m.delete(k); },
      querySelector: () => null,
      querySelectorAll: () => [],
      closest: () => null,
    };
  };
  const doc = {
    readyState: 'complete',
    hidden: false,
    documentElement: makeNode('html'),
    head: makeNode('head'),
    body: makeNode('body'),
    createElement: (t) => makeNode(t),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  let settingHandler = () => {};
  const timers15s = [];
  const sb = {
    document: doc,
    navigator: { language: 'en' },
    location: { pathname: '/' },
    innerWidth: 1200,
    innerHeight: 800,
    devicePixelRatio: 1,
    localStorage: {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => lsMap.set(k, String(v)),
      removeItem: (k) => lsMap.delete(k),
    },
    matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor: 'rgb(11, 11, 14)', getPropertyValue: () => '' }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    setTimeout: (fn, ms) => {
      const id = nextTimerId++;
      const rec = { id, fn, ms };
      prevTimers.set(id, rec);
      if (ms === 15000) timers15s.push(rec);
      return id;
    },
    clearTimeout: (id) => {
      clearedIds.push(id);
      prevTimers.delete(id);
    },
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    __agPrismSetting: (raw) => settingHandler(raw),
    __agPrismSettingResolve: (a, b) => { prevResolveCalledWith = [a, b]; return 'prev'; },
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, RegExp, Uint8Array, Float32Array, Intl,
  };
  sb.window = sb;
  sb.globalThis = sb;

  const bootExpr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', accentTone: 'cobalt', language: 'en' }, { noDiskCache: true });
  vm.runInNewContext(bootExpr, sb);

  // Unknown id delegates to prior resolver
  assert.equal(sb.__agPrismSettingResolve(999, { ok: true }), 'prev');
  assert.deepEqual(prevResolveCalledWith, [999, { ok: true }]);

  // 1) Synchronous throw in __agPrismSetting -> advances ack immediately, no preserveLocal lockup
  settingHandler = () => { throw new Error('binding_disconnected'); };
  sb.__agPrism.saveSettingsBatch({ palette: 'warm' });
  assert.equal(sb.__agPrismWriteEpoch, 1);
  assert.equal(
    sb.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', __fromFile: true, __ackEpoch: 0 }),
    true,
  );
  assert.equal(sb.__agPrism.getState().cfg.palette, 'obsidian', 'External file refresh must apply after sendWire sync throw');

  // 2) __agPrismSettingResolve({ id: String(id), ok: false }) unlocks after failure while inflight still preserves local
  const sent = [];
  settingHandler = (raw) => { sent.push(JSON.parse(raw)); };
  sb.__agPrism.saveSettingsBatch({ palette: 'warm' });
  const p2 = sent.at(-1);
  assert.equal(p2.clientEpoch, 2);
  assert.equal(
    sb.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', __fromFile: true, __ackEpoch: 0 }),
    true,
  );
  assert.equal(sb.__agPrism.getState().cfg.palette, 'warm', 'In-flight write must still preserve local before resolve');

  assert.equal(sb.__agPrismSettingResolve({ id: String(p2.id), ok: false, error: 'disk_err' }), true);
  sb.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', __fromFile: true, __ackEpoch: 0 });
  assert.equal(sb.__agPrism.getState().cfg.palette, 'obsidian', 'Explicit failure resolve must release preserveLocal');

  // 3) Promise rejection in __agPrismSetting unlocks preserveLocal
  settingHandler = () => Promise.reject(new Error('ipc_closed'));
  sb.__agPrism.saveSettingsBatch({ accentTone: 'amber' });
  await Promise.resolve();
  await Promise.resolve();
  sb.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, accentTone: 'cobalt', __fromFile: true, __ackEpoch: 0 });
  assert.equal(sb.__agPrism.getState().cfg.accentTone, 'cobalt', 'Rejected sendWire Promise must release preserveLocal');

  // 4) 15s timeout fallback & multi-inflight guard
  timers15s.length = 0;
  settingHandler = (raw) => { sent.push(JSON.parse(raw)); };
  sb.__agPrism.saveSettingsBatch({ palette: 'warm' });
  sb.__agPrism.saveSettingsBatch({ accentTone: 'emerald' });
  assert.equal(timers15s.length, 2, 'Two pending writes must arm two 15000ms fallback timers');

  // Timeout #1 fires while #2 is still inflight -> must NOT drop preserveLocal yet
  timers15s[0].fn();
  sb.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', accentTone: 'cobalt', __fromFile: true, __ackEpoch: 0 });
  assert.equal(sb.__agPrism.getState().cfg.palette, 'warm', 'First timeout while second write still pending must keep preserveLocal');

  // Timeout #2 drains wPd -> ack advances to epS.p and releases preserveLocal
  timers15s[1].fn();
  sb.__agPrism.refreshConfig({ ...cdp.DEFAULT_CONFIG, palette: 'obsidian', accentTone: 'cobalt', __fromFile: true, __ackEpoch: 0 });
  assert.equal(sb.__agPrism.getState().cfg.palette, 'obsidian', 'Final timeout draining wPd must release preserveLocal');
  assert.equal(sb.__agPrism.getState().cfg.accentTone, 'cobalt');

  // 5) Positional resolve (id, { ok: true, epoch }) + teardownCore cleans pending timers and restores previous resolver
  sb.__agPrism.saveSettingsBatch({ palette: 'warm' });
  const p5 = sent.at(-1);
  assert.equal(sb.__agPrismSettingResolve(p5.id, { ok: true, epoch: 9 }), true);
  sb.__agPrism.saveSettingsBatch({ accentTone: 'amber' });
  const sizeBeforeDestroy = prevTimers.size;
  assert.ok(sizeBeforeDestroy >= 1);
  sb.__agPrism.destroy();
  assert.equal(typeof sb.__agPrismSettingResolve, 'function');
  assert.equal(sb.__agPrismSettingResolve(1, { ok: true }), 'prev', 'destroy() must restore prior __agPrismSettingResolve');
  assert.ok(clearedIds.length > 0, 'destroy() must clear pending sendWire timeout timers');
});
