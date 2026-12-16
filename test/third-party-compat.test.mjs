import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { ChannelOrchestrator } from '../src/daemon/channel-orchestrator.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

const compat = require(path.join(ROOT_DIR, 'src', 'compat', 'third-party-compat.cjs'));
const guard = require(path.join(ROOT_DIR, 'src', 'runtime', 'third-party-guard.js'));
const hostSelectors = require(path.join(ROOT_DIR, 'src', 'compat', 'host-selectors.cjs'));
const { preprocessPartToUnits } = require(path.join(ROOT_DIR, 'src', 'compiler', 'part-preprocess.cjs'));
const schema = require(path.join(ROOT_DIR, 'src', 'config', 'schema.cjs'));
const syncManifest = require(path.join(ROOT_DIR, 'src', 'utils', 'sync-manifest.cjs'));
const inlineFallback = require(path.join(ROOT_DIR, 'vendor', 'pulse-dashboard', 'inline-fallback.js'));
const bridgeMod = require(path.join(ROOT_DIR, 'pulse-vial-bridge.js'));
const vialCore = require(path.join(ROOT_DIR, 'vial-core.js'));
const teardowns = require(path.join(ROOT_DIR, 'src', 'channels', 'channel-teardowns.cjs'));
const teardownMain = require(path.join(ROOT_DIR, 'src', 'channels', 'teardown.cjs'));

function createMockElement(tag, ownerDoc) {
  const attrs = new Map();
  const children = [];
  const styleStore = new Map();
  const style = {
    setProperty(k, v, pri = '') {
      if (v === '' || v == null) styleStore.delete(k);
      else styleStore.set(k, { value: String(v), priority: String(pri || '') });
    },
    getPropertyValue(k) {
      return styleStore.get(k)?.value || '';
    },
    getPropertyPriority(k) {
      return styleStore.get(k)?.priority || '';
    },
    removeProperty(k) {
      styleStore.delete(k);
    },
  };
  for (const prop of ['display', 'position', 'visibility', 'opacity', 'pointerEvents', 'width', 'height', 'left', 'top', 'overflow']) {
    const cssName = prop.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase());
    Object.defineProperty(style, prop, {
      enumerable: true,
      get() { return styleStore.get(cssName)?.value || ''; },
      set(v) { style.setProperty(cssName, v, ''); },
    });
  }

  const el = {
    nodeType: 1,
    tagName: String(tag || 'div').toUpperCase(),
    parentNode: null,
    parentElement: null,
    children,
    childNodes: children,
    style,
    shadowRoot: null,
    hidden: false,
    isConnected: true,
    ownerDocument: ownerDoc,
    classList: {
      contains(c) {
        return String(attrs.get('class') || '').split(/\s+/).filter(Boolean).includes(c);
      },
      add(c) {
        const set = new Set(String(attrs.get('class') || '').split(/\s+/).filter(Boolean));
        set.add(c);
        attrs.set('class', [...set].join(' '));
      },
      remove(c) {
        const set = new Set(String(attrs.get('class') || '').split(/\s+/).filter(Boolean));
        set.delete(c);
        attrs.set('class', [...set].join(' '));
      },
    },
    get id() { return attrs.get('id') || ''; },
    set id(v) {
      if (v) attrs.set('id', String(v));
      else attrs.delete('id');
    },
    get firstChild() { return children[0] || null; },
    get firstElementChild() { return children[0] || null; },
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 ? this.parentNode.children[idx + 1] || null : null;
    },
    setAttribute(k, v) {
      attrs.set(String(k), String(v));
    },
    getAttribute(k) {
      return attrs.has(String(k)) ? attrs.get(String(k)) : null;
    },
    hasAttribute(k) {
      return attrs.has(String(k));
    },
    removeAttribute(k) {
      attrs.delete(String(k));
    },
    appendChild(child) {
      if (!child) return child;
      child.parentNode = this;
      child.parentElement = this;
      children.push(child);
      return child;
    },
    insertBefore(child, ref) {
      if (!child) return child;
      child.parentNode = this;
      child.parentElement = this;
      const idx = ref ? children.indexOf(ref) : -1;
      if (idx >= 0) children.splice(idx, 0, child);
      else children.push(child);
      return child;
    },
    remove() {
      if (!this.parentNode) return;
      const idx = this.parentNode.children.indexOf(this);
      if (idx >= 0) this.parentNode.children.splice(idx, 1);
      this.parentNode = null;
      this.parentElement = null;
      this.isConnected = false;
    },
    attachShadow() {
      const srChildren = [];
      const sr = {
        mode: 'open',
        host: el,
        children: srChildren,
        childNodes: srChildren,
        get firstChild() { return srChildren[0] || null; },
        get firstElementChild() { return srChildren[0] || null; },
        appendChild(c) {
          c.parentNode = sr;
          srChildren.push(c);
          return c;
        },
        insertBefore(c, ref) {
          c.parentNode = sr;
          const idx = ref ? srChildren.indexOf(ref) : -1;
          if (idx >= 0) srChildren.splice(idx, 0, c);
          else srChildren.push(c);
          return c;
        },
        querySelector(sel) { return matchOne(srChildren, sel); },
        querySelectorAll(sel) { return matchAll(srChildren, sel); },
        getElementById(id) { return matchOne(srChildren, `#${id}`); },
      };
      el.shadowRoot = sr;
      return sr;
    },
    matches(sel) {
      return String(sel).split(',').some((part) => matchSingleSelector(el, part.trim()));
    },
    closest(sel) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(sel) {
      return matchOne(children, sel);
    },
    querySelectorAll(sel) {
      return matchAll(children, sel);
    },
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 120, height: 28, right: 120, bottom: 28 };
    },
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent() { return true; },
  };
  return el;
}

function matchSingleSelector(el, sel) {
  if (!sel || !el || el.nodeType !== 1) return false;
  let rest = sel.trim();
  const tagMatch = rest.match(/^[a-zA-Z0-9_-]+/);
  if (tagMatch && !rest.startsWith('#') && !rest.startsWith('.') && !rest.startsWith('[')) {
    if (el.tagName.toLowerCase() !== tagMatch[0].toLowerCase()) return false;
    rest = rest.slice(tagMatch[0].length);
  }
  const idMatches = [...rest.matchAll(/#([a-zA-Z0-9_-]+)/g)];
  for (const m of idMatches) {
    if (el.id !== m[1]) return false;
  }
  const clsMatches = [...rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)];
  for (const m of clsMatches) {
    if (!el.classList.contains(m[1])) return false;
  }
  const attrMatches = [...rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)];
  for (const m of attrMatches) {
    if (m[2] !== undefined) {
      if (el.getAttribute(m[1]) !== m[2]) return false;
    } else if (!el.hasAttribute(m[1])) {
      return false;
    }
  }
  return Boolean(tagMatch || idMatches.length || clsMatches.length || attrMatches.length);
}

function matchAll(roots, sel) {
  const out = [];
  const walk = (list) => {
    for (const node of list) {
      if (!node || node.nodeType !== 1) continue;
      if (node.matches(sel)) out.push(node);
      if (node.children?.length) walk(node.children);
    }
  };
  walk(roots);
  return out;
}

function matchOne(roots, sel) {
  return matchAll(roots, sel)[0] || null;
}

function createCompatEnv() {
  const doc = {
    hidden: false,
    readyState: 'complete',
    documentElement: null,
    body: null,
    createElement(tag) { return createMockElement(tag, doc); },
    getElementById(id) { return matchOne([doc.documentElement], `#${id}`); },
    querySelector(sel) { return matchOne([doc.documentElement], sel); },
    querySelectorAll(sel) { return matchAll([doc.documentElement], sel); },
    addEventListener() {},
    removeEventListener() {},
  };
  doc.documentElement = createMockElement('html', doc);
  doc.body = createMockElement('body', doc);
  doc.documentElement.appendChild(doc.body);

  const storageMap = new Map();
  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    innerWidth: 1440,
    innerHeight: 900,
    location: { href: 'http://localhost/workspace', pathname: '/workspace' },
    localStorage: {
      getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
      setItem: (k, v) => storageMap.set(k, String(v)),
      removeItem: (k) => storageMap.delete(k),
    },
    getComputedStyle: (el) => ({ display: el?.style?.display || 'flex' }),
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    addEventListener() {},
    removeEventListener() {},
  };
  return { doc, win };
}

test('third-party-compat SSOT covers all 4 plugin groups, is included in sync manifest, and aligns with runtime guard', () => {
  assert.equal(compat.CTX_PROVIDERS.length, 7);
  assert.ok(compat.I18N_PROVIDERS.some((p) => p.id === 'antigravity-langpack'));
  assert.ok(compat.I18N_PROVIDERS.some((p) => p.id === 'antigravity-rtl' && p.isRtl === true));
  assert.ok(compat.COEXIST_B_PROVIDERS.some((p) => p.id === 'agy-powertools'));
  assert.ok(compat.COEXIST_B_PROVIDERS.some((p) => p.id === 'antigravity-observer'));
  assert.ok(compat.COEXIST_B_PROVIDERS.some((p) => p.id === 'easy-antigravity'));
  assert.ok(compat.MUTEX_C_PROVIDERS.some((p) => p.id === 'agy-claude-style'));
  assert.ok(compat.MUTEX_C_PROVIDERS.some((p) => p.id === 'office-viewer'));

  // sync-manifest recursively gathers src/, ensuring src/compat/third-party-compat.cjs & src/runtime/third-party-guard.js ship
  const syncedFiles = syncManifest.collectManagedSubdirFiles(ROOT_DIR, 'src');
  assert.ok(syncedFiles.includes('src/compat/third-party-compat.cjs'));
  assert.ok(syncedFiles.includes('src/runtime/third-party-guard.js'));

  // SSOT <-> runtime guard parity on Ace2025001 panel-only exclusion and 0DNANCY non-self-collision
  const { doc, win } = createCompatEnv();
  win.__AGY_ZHCN__ = { strategy: 'panel-only', active: true };
  assert.equal(compat.isAcePanelOnly(win), true);
  assert.equal(guard.isAcePanelOnly(win), true);

  // Prism's own CSS handle (#ag-claude-style-css) must NEVER self-trigger agy-claude-style detection!
  const ownStyleEl = doc.createElement('style');
  ownStyleEl.id = 'ag-claude-style-css';
  doc.documentElement.appendChild(ownStyleEl);

  const ssotRes = compat.detectExternalPlugins(doc, win);
  const guardRes = guard.detectExternalPlugins(doc, win);
  assert.deepEqual(ssotRes.i18n, []);
  assert.deepEqual(guardRes.i18n, []);
  assert.deepEqual(ssotRes.mutex, []);
  assert.deepEqual(guardRes.mutex, []);

  // Actual 0DNANCY/agy-claude-style token/runtime symbols must trigger detection
  win.__agCsThemeEngine = {};
  assert.ok(compat.detectExternalPlugins(doc, win).mutex.some((m) => m.id === 'agy-claude-style'));
  assert.ok(guard.detectExternalPlugins(doc, win).mutex.some((m) => m.id === 'agy-claude-style'));
});

test('isForeignPluginNode / isForeignMutation guard external roots, descendant trees, and WeakMap cache cleanly', () => {
  const { doc } = createCompatEnv();
  const hostComposer = doc.createElement('div');
  const extRoot = doc.createElement('div');
  extRoot.id = 'ag-usage-monitor-capsule';
  const extInner = doc.createElement('span');
  extRoot.appendChild(extInner);
  hostComposer.appendChild(extRoot);

  const qxIconFallback = doc.createElement('span');
  qxIconFallback.setAttribute('data-ag-icon-fallback', '1');
  hostComposer.appendChild(qxIconFallback);

  const prismBar = doc.createElement('div');
  prismBar.id = 'ag-prism-pulse-bar';
  prismBar.setAttribute('data-ag-prism-fallback', '1');
  hostComposer.appendChild(prismBar);

  assert.equal(guard.isForeignPluginNode(extRoot), true);
  assert.equal(guard.isForeignPluginNode(extInner), true);
  assert.equal(guard.isForeignPluginNode(qxIconFallback), true);
  assert.equal(guard.isForeignPluginNode(prismBar), false);
  assert.equal(guard.isForeignPluginNode(hostComposer), false);
  assert.equal(guard.isForeignMutation({ target: extInner }), true);
  assert.equal(guard.isForeignMutation({ target: prismBar }), false);
});

test('tagNativeFooterRight tags ONLY the native right-control wrapper, letting unknown 3rd-party footer bars pass untouched', () => {
  const { doc } = createCompatEnv();
  const footer = doc.createElement('div');
  footer.className = 'agy-composer-footer';

  const leftWrap = doc.createElement('div');
  const thirdPartyBar = doc.createElement('div');
  thirdPartyBar.id = 'some-brand-new-3p-bar';
  const rightWrap = doc.createElement('div');
  const sendBtn = doc.createElement('button');
  sendBtn.setAttribute('data-testid', 'send-button');
  rightWrap.appendChild(sendBtn);

  footer.appendChild(leftWrap);
  footer.appendChild(thirdPartyBar);
  footer.appendChild(rightWrap);

  guard.tagNativeFooterRight(footer);
  assert.equal(rightWrap.getAttribute('data-ag-cs-native-footer-right'), '1');
  assert.equal(leftWrap.hasAttribute('data-ag-cs-native-footer-right'), false);
  assert.equal(thirdPartyBar.hasAttribute('data-ag-cs-native-footer-right'), false);
});

test('telemetryModule="off" never hides external #ag-pulse-status-bar, restores orig-disp/orig-pos, and preserves external runtime owner', async () => {
  const { doc, win } = createCompatEnv();
  const footer = doc.createElement('div');
  footer.className = 'agy-composer-footer';
  const extBar = doc.createElement('div');
  extBar.id = 'ag-pulse-status-bar';
  extBar.setAttribute('data-ag-pulse-bar', 'true');
  extBar.style.display = 'inline-flex';
  extBar.style.position = 'relative';
  // Simulate legacy Prism hidden state with saved snapshot attributes
  extBar.setAttribute('data-ag-prism-hidden', '1');
  extBar.setAttribute('data-ag-prism-orig-disp', 'inline-flex');
  extBar.setAttribute('data-ag-prism-orig-pos', 'relative');
  extBar.style.setProperty('display', 'none');
  extBar.style.setProperty('position', 'fixed');
  const extSr = extBar.attachShadow({ mode: 'open' });
  const stalePt = doc.createElement('style');
  stalePt.setAttribute('data-pt', '1');
  extSr.appendChild(stalePt);
  footer.appendChild(extBar);
  doc.body.appendChild(footer);

  // External active runtime host must survive Prism Ch13 teardown
  const extBridge = { version: 'ext-1.0' };
  win.agPulseHost = { getMetrics: async () => ({}) };
  win.__agPulseRuntimeBridge = extBridge;
  win.__agPulseRuntimeOwner = 'antigravity-pulse';

  const ctl = inlineFallback.createTelemetryController({ window: win, document: doc });
  try {
    ctl.sync({ telemetryModule: 'off' });
    assert.equal(extBar.hasAttribute('data-ag-prism-hidden'), false);
    assert.equal(extBar.style.display, 'inline-flex');
    assert.equal(extBar.style.position, 'relative');
  } finally {
    ctl.destroy();
  }

  // Verify Ch13 teardown expression preserves active external runtime globals while purging stale Prism styles on external bar
  const tdEnv = createCompatEnv();
  const tdBar = tdEnv.doc.createElement('div');
  tdBar.id = 'ag-pulse-status-bar';
  tdBar.setAttribute('data-ag-pulse-bar', 'true');
  tdBar.setAttribute('data-ag-prism-hidden', '1');
  tdBar.setAttribute('data-ag-prism-orig-disp', 'flex');
  tdBar.setAttribute('data-ag-prism-orig-pos', 'static');
  tdBar.style.display = 'none';
  tdBar.style.position = 'fixed';
  const tdSr = tdBar.attachShadow({ mode: 'open' });
  const tdStyle = tdEnv.doc.createElement('style');
  tdStyle.setAttribute('data-ag-cs-pulse-style', '1');
  tdSr.appendChild(tdStyle);
  tdEnv.doc.body.appendChild(tdBar);

  tdEnv.win.agPulseHost = { getMetrics: async () => ({}) };
  tdEnv.win.__agPulseRuntimeBridge = { keep: true };
  tdEnv.win.__agPulseRuntimeOwner = 'antigravity-pulse';

  const tdScript = teardowns.TELEMETRY_REMOVE_EXPRESSION;
  const btSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'builders-telemetry.cjs'), 'utf8');
  const restoreHelperSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'external-telemetry-restore.cjs'), 'utf8');
  assert.ok(btSrc.includes("require('./external-telemetry-restore.cjs')"), 'builders-telemetry must consume shared external-telemetry-restore helper');
  assert.ok(restoreHelperSrc.includes('data-ag-prism-orig-disp') && restoreHelperSrc.includes('#ag-pulse-status-bar,[data-ag-pulse-bar="true"]'), 'external-telemetry-restore must cleanly strip Prism leftovers and restore orig-disp on external bars');
  vm.runInNewContext(`(function(window, document, globalThis){ ${tdScript} })(window, document, globalThis);`, {
    window: tdEnv.win,
    document: tdEnv.doc,
    globalThis: tdEnv.win,
    setTimeout,
    clearTimeout,
  });

  assert.equal(tdBar.hasAttribute('data-ag-prism-hidden'), false);
  assert.equal(tdBar.style.display, 'flex');
  assert.equal(tdBar.style.position, 'static');
  assert.equal(tdSr.querySelector('style[data-ag-cs-pulse-style="1"]'), null);
  assert.deepEqual(tdEnv.win.__agPulseRuntimeBridge, { keep: true });
  assert.equal(tdEnv.win.__agPulseRuntimeOwner, 'antigravity-pulse');

  // Verify pulse-vial-bridge never mounts onto external #ag-pulse-status-bar
  const { doc: pvDoc, win: pvWin } = createCompatEnv();
  const foreignPulse = pvDoc.createElement('div');
  foreignPulse.id = 'ag-pulse-status-bar';
  foreignPulse.setAttribute('data-ag-pulse-bar', 'true');
  const foreignSr = foreignPulse.attachShadow({ mode: 'open' });
  pvDoc.body.appendChild(foreignPulse);
  const bridge = bridgeMod.mountPulseVialBridge({ win: pvWin, doc: pvDoc, vialCore, autoPoll: false, allowMultiple: true });
  try {
    const dbg = await bridge.sync();
    assert.equal(dbg.attached, false);
    assert.equal(foreignSr.querySelector('style[data-ag-cs-pulse-style="1"]'), null);
  } finally {
    bridge.destroy();
  }
});

test('Scheme X compatSeedProbe fires once after DOM ready for fresh users (compatSeeded:false) and never touches legacy users', async () => {
  // 1) Legacy user without compatSeeded must NEVER trigger
  const legacyEnv = createCompatEnv();
  legacyEnv.win.__AGContextMeter = {};
  let legacyApplied = 0;
  const scheduledLegacy = guard.scheduleCompatSeedProbe({
    doc: legacyEnv.doc,
    win: legacyEnv.win,
    getCfg: () => ({ telemetryModule: 'auto', hostLocalization: 'on', omniModule: 'on' }),
    isDestroyed: () => false,
    onApply: () => { legacyApplied++; },
    delayMs: 5,
  });
  assert.equal(scheduledLegacy, false);

  // 2) Fresh user (compatSeeded:false) with external CTX + I18N seeds off and marks compatSeeded:true once
  const freshEnv = createCompatEnv();
  const homeGreeting = freshEnv.doc.createElement('div');
  homeGreeting.setAttribute('data-testid', 'home-greeting');
  freshEnv.doc.body.appendChild(homeGreeting);
  freshEnv.win.__AGContextMeter = {};
  freshEnv.win.__AGI18N_RUNTIME__ = {};
  let appliedPatch = null;
  let applyCount = 0;
  const scheduledFresh = guard.scheduleCompatSeedProbe({
    doc: freshEnv.doc,
    win: freshEnv.win,
    getCfg: () => ({ compatSeeded: false, telemetryModule: 'on', hostLocalization: 'on', omniModule: 'on' }),
    isDestroyed: () => false,
    onApply: async (patch) => { applyCount++; appliedPatch = patch; return true; },
    delayMs: 10,
  });
  assert.equal(scheduledFresh, true);
  // Re-entrant call while timer is armed must be blocked
  assert.equal(guard.scheduleCompatSeedProbe({
    doc: freshEnv.doc,
    win: freshEnv.win,
    getCfg: () => ({ compatSeeded: false }),
    isDestroyed: () => false,
    onApply: () => { applyCount++; },
    delayMs: 10,
  }), false);

  await new Promise((r) => setTimeout(r, 40));
  assert.equal(applyCount, 1);
  assert.deepEqual(appliedPatch, {
    compatSeeded: true,
    telemetryModule: 'off',
    hostLocalization: 'off',
    omniModule: 'on',
  });
  assert.equal(legacyApplied, 0);
  guard.cancelCompatSeedProbe();
});

test('Stage 3 & Stage 4: data-agi18n-ignore, B-tier settings-button guard, C-tier zero-destroy mutex & thirdPartyDiagnostics', () => {
  const { doc, win } = createCompatEnv();
  doc.title = 'Antigravity';
  doc.head = doc.createElement('head');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.setAttribute('data-agy-account-switcher', '1');
  const settingsBtn = doc.createElement('button');
  settingsBtn.setAttribute('data-testid', 'settings-button');
  settingsBtn.setAttribute('aria-label', 'Settings');
  settingsBtn.hidden = true;
  doc.body.appendChild(settingsBtn);

  // C-tier agy-claude-style & office-viewer + heavy theme present with mock destroy/dispose traps
  let extDestroyCalls = 0;
  let officeDisposeCalls = 0;
  win.__agCsThemeEngine = { destroy() { extDestroyCalls += 1; } };
  win.__ag_office_dispose = () => { officeDisposeCalls += 1; };
  const officeContainerV6 = doc.createElement('div');
  officeContainerV6.id = 'ag-office-container-v6';
  doc.body.appendChild(officeContainerV6);
  const chuanbanEl = doc.createElement('div');
  chuanbanEl.id = 'ag-live-metrics-pill';
  doc.body.appendChild(chuanbanEl);

  const guardRaw = fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'third-party-guard.js'), 'utf8');
  const guardSrc = preprocessPartToUnits('src/runtime/third-party-guard.js', guardRaw)[0].src;
  const uiSrc = fs.readFileSync(path.join(ROOT_DIR, 'ui-runtime.js'), 'utf8');
  doc.styleSheets = [];
  doc.getElementsByTagName = (t) => doc.querySelectorAll(t);
  win.window = win;
  win.document = doc;
  const sb = {
    window: win,
    document: doc,
    localStorage: win.localStorage,
    navigator: win.navigator,
    location: win.location,
    performance: { now: () => 1 },
    MutationObserver: function () { return { observe() {}, disconnect() {}, takeRecords() { return []; } }; },
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    getComputedStyle: win.getComputedStyle,
    setTimeout,
    clearTimeout,
    setInterval: () => 0,
    clearInterval: () => {},
    HTMLStyleElement: function () {},
    Element: function () {},
    Node: function () {},
    CSS: { escape: (s) => String(s) },
  };
  sb.globalThis = sb;
  vm.runInNewContext(guardSrc, sb, { filename: 'third-party-guard.js' });
  sb.module = { exports: {} };
  vm.runInNewContext(uiSrc, sb, { filename: 'ui-runtime.js' });
  const factory = sb.module.exports || sb.__agCsUiMain || win.__agCsUiMain;
  assert.equal(typeof factory, 'function');
  factory({ features: {}, language: 'en' });

  const api = win.__agPrism;
  assert.ok(api, '__agPrism API must mount cleanly');
  const st = api.getState();
  assert.ok(st.thirdPartyDiagnostics, 'getState() must expose thirdPartyDiagnostics');
  assert.ok(st.thirdPartyDiagnostics.mutex.some((m) => m.id === 'agy-claude-style'), 'thirdPartyDiagnostics.mutex must report agy-claude-style');
  assert.ok(st.thirdPartyDiagnostics.mutex.some((m) => m.id === 'office-viewer'), 'thirdPartyDiagnostics.mutex must report office-viewer');
  assert.ok(st.thirdPartyDiagnostics.omni.some((m) => m.id === 'office-viewer'), 'thirdPartyDiagnostics.omni must report office-viewer');
  assert.ok(st.thirdPartyDiagnostics.heavyThemes.some((m) => m.id === 'chuanban'), 'thirdPartyDiagnostics.heavyThemes must report chuanban');
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-mutex'), 'agy-claude-style', 'read-only mutex attr must stamp on <html>');
  assert.equal(extDestroyCalls, 0, 'Prism must NEVER call external agy-claude-style destroy()');
  assert.equal(officeDisposeCalls, 0, 'Prism must NEVER call window.__ag_office_dispose()');
  assert.equal(settingsBtn.querySelector('.ag-anim-icon'), null, 'hidden AGY Powertools settings-button must stay untouched');

  // Verify omni-client excludes #ag-office-container-v6 / #ag-office-container-v5 and stamps data-agi18n-ignore="true"
  const omniSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'omni-viewer', 'omni-client.js'), 'utf8');
  assert.ok(omniSrc.includes("'#ag-office-container-v6'"), 'omni-client STATIC_EXCLUDED_SELECTOR must exclude #ag-office-container-v6');
  assert.ok(omniSrc.includes("'#ag-office-container-v5'"), 'omni-client STATIC_EXCLUDED_SELECTOR must exclude #ag-office-container-v5');
  assert.ok(omniSrc.includes("id === 'ag-office-container-v6' || id === 'ag-office-container-v5'"), 'omni-client isIgnoredMutationTarget must skip office-viewer containers');
  assert.ok(omniSrc.includes("['data-agi18n-ignore', 'true']"), 'omni-client NO_TRANSLATE_ATTRS must include data-agi18n-ignore=true');
  assert.equal(omniSrc.includes('__ag_office_dispose'), false, 'omni-client must never invoke __ag_office_dispose');
  assert.ok(uiSrc.includes("['data-agi18n-ignore', 'true']"), 'ui-runtime must stamp data-agi18n-ignore=true on owned overlays');

  api.destroy();
  assert.equal(doc.documentElement.hasAttribute('data-ag-prism-mutex'), false, 'destroy() must remove data-ag-prism-mutex');
  const teardownCjs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'teardown.cjs'), 'utf8');
  assert.ok(teardownCjs.includes("'data-ag-prism-mutex'"), 'teardown.cjs must include data-ag-prism-mutex in cleanup list');
});

test('P1 #2: atomic compatSeeded guard in channel-orchestrator, main-UI anchor + max-3 ACK retries in guard, and localStorage isolation in ui-runtime', async () => {
  // 1) ChannelOrchestrator.updateConfigBatchWithResult skips seed write unless disk compatSeeded === false
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-seed-guard-'));
  try {
    const cfgPath = path.join(tmpDir, 'config.json');
    const writeDisk = (obj) => fs.writeFileSync(cfgPath, JSON.stringify(obj, null, 2) + '\n', 'utf8');
    const orch = new ChannelOrchestrator({
      rootDir: tmpDir,
      sessionRegistry: { sessions: new Map(), pickActiveSidebarHostEntry: () => null },
      getCdp: () => ({
        validateConfigEntry: schema.validateConfigEntry,
        reconcileConfigAliases: schema.reconcileConfigAliases,
        readConfig: () => JSON.parse(fs.readFileSync(cfgPath, 'utf8')),
        invalidateConfigCache() {},
      }),
    });

    // Legacy user (compatSeeded omitted / undefined) -> skip disk write
    writeDisk({ telemetryModule: 'on', hostLocalization: 'on', omniModule: 'on' });
    const legacyRes = orch.updateConfigBatchWithResult({ compatSeeded: true, telemetryModule: 'off' });
    assert.deepEqual({ ok: legacyRes.ok, seedSkipped: legacyRes.seedSkipped }, { ok: true, seedSkipped: true });
    assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).telemetryModule, 'on');

    // Fresh user (compatSeeded: false) -> writes once, then rejects concurrent second seed
    writeDisk({ compatSeeded: false, telemetryModule: 'on', hostLocalization: 'on', omniModule: 'on' });
    const firstSeed = orch.updateConfigBatchWithResult({ compatSeeded: true, telemetryModule: 'off' });
    assert.equal(firstSeed.ok, true);
    assert.equal(firstSeed.seedSkipped, undefined);
    assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).compatSeeded, true);
    assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).telemetryModule, 'off');

    const raceSeed = orch.updateConfigBatchWithResult({ compatSeeded: true, telemetryModule: 'on' });
    assert.deepEqual({ ok: raceSeed.ok, seedSkipped: raceSeed.seedSkipped }, { ok: true, seedSkipped: true });
    assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).telemetryModule, 'off');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 2) scheduleCompatSeedProbe: requires main UI anchor, max 3 retries, sets __agPrismCompatSeededDone ONLY after ACK, cancel aborts cleanly
  guard.cancelCompatSeedProbe();
  const noAnchorEnv = createCompatEnv();
  let noAnchorApplies = 0;
  assert.equal(guard.scheduleCompatSeedProbe({
    doc: noAnchorEnv.doc,
    win: noAnchorEnv.win,
    getCfg: () => ({ compatSeeded: false }),
    isDestroyed: () => false,
    onApply: async () => { noAnchorApplies++; return true; },
    delayMs: 5,
  }), true);
  await new Promise((r) => setTimeout(r, 60));
  guard.cancelCompatSeedProbe();
  assert.equal(noAnchorApplies, 0);
  assert.equal(noAnchorEnv.win.__agPrismCompatSeededDone, undefined);

  const retryEnv = createCompatEnv();
  let retryCalls = 0;
  assert.equal(guard.scheduleCompatSeedProbe({
    doc: retryEnv.doc,
    win: retryEnv.win,
    getCfg: () => ({ compatSeeded: false }),
    isDestroyed: () => false,
    onApply: async () => {
      retryCalls += 1;
      if (retryCalls === 1) return false;
      return { ok: true };
    },
    delayMs: 8,
  }), true);
  // Attempt 1: anchor absent -> retry; mount anchor before attempt 2 -> ACK=false -> retry; attempt 3 -> ACK={ ok:true }
  await new Promise((r) => setTimeout(r, 12));
  assert.equal(retryCalls, 0);
  assert.equal(retryEnv.win.__agPrismCompatSeededDone, undefined);
  const convAnchor = retryEnv.doc.createElement('div');
  convAnchor.setAttribute('data-testid', 'conversation-view');
  retryEnv.doc.body.appendChild(convAnchor);
  for (let w = 0; w < 20 && retryEnv.win.__agPrismCompatSeededDone !== true; w++) {
    await new Promise((r) => setTimeout(r, 15));
  }
  assert.equal(retryCalls, 2);
  assert.equal(retryEnv.win.__agPrismCompatSeededDone, true);
  guard.cancelCompatSeedProbe();

  // Cancel while onApply promise is pending must abort without setting __agPrismCompatSeededDone
  const cancelEnv = createCompatEnv();
  const cancelAnchor = cancelEnv.doc.createElement('div');
  cancelAnchor.setAttribute('data-testid', 'agent-input-box');
  cancelEnv.doc.body.appendChild(cancelAnchor);
  let resolvePendingAck = null;
  assert.equal(guard.scheduleCompatSeedProbe({
    doc: cancelEnv.doc,
    win: cancelEnv.win,
    getCfg: () => ({ compatSeeded: false }),
    isDestroyed: () => false,
    onApply: () => new Promise((r) => { resolvePendingAck = r; }),
    delayMs: 5,
  }), true);
  for (let w = 0; w < 20 && typeof resolvePendingAck !== 'function'; w++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.equal(typeof resolvePendingAck, 'function');
  guard.cancelCompatSeedProbe();
  resolvePendingAck(true);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(cancelEnv.win.__agPrismCompatSeededDone, undefined);

  // 3) ui-runtime.js excludes compatSeeded from localStorage and awaits ACK via saveSettingsBatchWithAck
  const { doc, win } = createCompatEnv();
  doc.title = 'Antigravity';
  doc.head = doc.createElement('head');
  doc.documentElement.appendChild(doc.head);
  doc.styleSheets = [];
  doc.getElementsByTagName = (t) => doc.querySelectorAll(t);
  win.localStorage.setItem('ag-prism:config', JSON.stringify({ compatSeeded: true, palette: 'warm' }));
  win.localStorage.setItem('ag-claude-style:config', JSON.stringify({ compatSeeded: true }));
  let wireResult = { ok: false };
  win.__agPrismSetting = () => Promise.resolve(wireResult);
  const guardRaw = fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'third-party-guard.js'), 'utf8');
  const guardSrc = preprocessPartToUnits('src/runtime/third-party-guard.js', guardRaw)[0].src;
  const uiSrc = fs.readFileSync(path.join(ROOT_DIR, 'ui-runtime.js'), 'utf8');
  const sb = {
    window: win, document: doc, localStorage: win.localStorage, navigator: win.navigator, location: win.location,
    performance: { now: () => 1 },
    MutationObserver: function () { return { observe() {}, disconnect() {}, takeRecords() { return []; } }; },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, getComputedStyle: win.getComputedStyle,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    HTMLStyleElement: function () {}, Element: function () {}, Node: function () {}, CSS: { escape: (s) => String(s) },
  };
  sb.globalThis = sb; win.window = win; win.document = doc;
  vm.runInNewContext(guardSrc, sb, { filename: 'third-party-guard.js' });
  sb.module = { exports: {} };
  vm.runInNewContext(uiSrc, sb, { filename: 'ui-runtime.js' });
  const factory = sb.module.exports || sb.__agCsUiMain || win.__agCsUiMain;
  factory({ binding: '__agPrismSetting', compatSeeded: false, language: 'en' });
  const api = win.__agPrism;
  try {
    assert.equal(api.getState().cfg.compatSeeded, false, 'stale localStorage compatSeeded:true must be ignored');
    assert.equal(await api.saveSettingsBatchWithAck({ compatSeeded: true, telemetryModule: 'off' }), false);
    assert.equal(api.getState().cfg.compatSeeded, false, 'failed ACK must NOT mark cfg.compatSeeded=true');
    wireResult = { ok: true };
    assert.equal(await api.saveSettingsBatchWithAck({ compatSeeded: true, telemetryModule: 'off' }), true);
    assert.equal(api.getState().cfg.compatSeeded, true, 'verified ACK must update cfg.compatSeeded=true');
    assert.equal(JSON.parse(win.localStorage.getItem('ag-prism:config')).compatSeeded, undefined, 'localStorage must exclude compatSeeded');
    assert.equal(api.getState().cfg.palette, 'warm');
  } finally {
    guard.cancelCompatSeedProbe();
    api.destroy();
  }
});

test('P1 #3: pure-Bridge __agPulseRuntimeBridge preserved on teardown, __agPulseDispose never invoked, and 10-prop inline style lossless restore', () => {
  // 1) Pure-Bridge external Pulse (NO __agPulseDispose, NO agPulseHost) must survive both TELEMETRY_REMOVE_EXPRESSION & REMOVE_EXPRESSION
  for (const [label, expr] of [
    ['TELEMETRY_REMOVE_EXPRESSION', teardowns.TELEMETRY_REMOVE_EXPRESSION],
    ['REMOVE_EXPRESSION', teardownMain.REMOVE_EXPRESSION],
  ]) {
    const env = createCompatEnv();
    const extBar = env.doc.createElement('div');
    extBar.id = 'ag-pulse-status-bar';
    extBar.setAttribute('data-ag-pulse-bar', 'true');
    extBar.setAttribute('data-t', '1 2');
    extBar.setAttribute('data-wide', '1');
    env.doc.body.appendChild(extBar);
    let bridgeDisposed = 0;
    env.win.__agPulseRuntimeBridge = { dispose() { bridgeDisposed += 1; } };
    env.win.__agPulseRuntimeOwner = 'antigravity-pulse';
    vm.runInNewContext(`(function(window, document, globalThis){ ${expr} })(window, document, globalThis);`, {
      window: env.win, document: env.doc, globalThis: env.win, setTimeout, clearTimeout,
    });
    assert.equal(bridgeDisposed, 0, `${label}: pure-Bridge __agPulseRuntimeBridge.dispose() must NEVER be called`);
    assert.ok(env.win.__agPulseRuntimeBridge, `${label}: __agPulseRuntimeBridge must survive`);
    assert.equal(env.win.__agPulseRuntimeOwner, 'antigravity-pulse', `${label}: __agPulseRuntimeOwner must survive`);
    assert.equal(extBar.getAttribute('data-t'), '1 2', `${label}: data-t on external bar must survive`);
    assert.equal(extBar.getAttribute('data-wide'), '1', `${label}: data-wide on external bar must survive`);
  }

  // 2) inline-fallback telemetryModule="on" never calls __agPulseDispose and losslessly restores all 10 props + priorities
  const env = createCompatEnv();
  const footer = env.doc.createElement('div');
  footer.className = 'agy-composer-footer';
  const extBar = env.doc.createElement('div');
  extBar.id = 'ag-pulse-status-bar';
  extBar.setAttribute('data-ag-pulse-bar', 'true');
  const expected = [
    ['display', 'inline-flex', 'important'],
    ['position', 'relative', ''],
    ['left', '12px', 'important'],
    ['top', '4px', ''],
    ['width', '180px', 'important'],
    ['height', '24px', ''],
    ['opacity', '0.92', 'important'],
    ['pointer-events', 'auto', ''],
    ['visibility', 'visible', 'important'],
    ['overflow', 'clip', ''],
  ];
  for (const [p, v, pri] of expected) extBar.style.setProperty(p, v, pri);
  footer.appendChild(extBar);
  env.doc.body.appendChild(footer);

  let disposeCalls = 0;
  env.win.__agPulseDispose = () => { disposeCalls += 1; };
  env.win.__agPulseRuntimeBridge = { keep: true };
  const ctl = inlineFallback.createTelemetryController({ window: env.win, document: env.doc });
  try {
    ctl.sync({ telemetryModule: 'on' });
    assert.equal(disposeCalls, 0, 'inline-fallback must NEVER invoke __agPulseDispose');
    assert.equal(extBar.getAttribute('data-ag-prism-hidden'), '1');
    const savedOrig = JSON.parse(extBar.getAttribute('data-ag-prism-orig-st'));
    assert.deepEqual(savedOrig, expected);
    ctl.sync({ telemetryModule: 'off' });
    assert.equal(extBar.hasAttribute('data-ag-prism-hidden'), false);
    assert.equal(extBar.hasAttribute('data-ag-prism-orig-st'), false);
    for (const [p, v, pri] of expected) {
      assert.equal(extBar.style.getPropertyValue(p), v, `value restored for ${p}`);
      assert.equal(extBar.style.getPropertyPriority(p), pri, `priority restored for ${p}`);
    }
  } finally {
    ctl.destroy();
  }
});

test('P1 #4 & #5: idle voice-start-button positive tagging, style.css L422 overflow:hidden, and O(1) onRootMutations foreign plugin marking', () => {
  // 1) Idle voice-start-button (direct child & wrapped) + record tooltip + stop-button get tagged
  const { doc, win } = createCompatEnv();
  const ft = doc.createElement('div');
  ft.className = 'agy-composer-footer';
  const left = doc.createElement('div');
  const voiceDirectBtn = doc.createElement('button');
  voiceDirectBtn.setAttribute('data-testid', 'voice-start-button');
  const rightTooltipWrap = doc.createElement('span');
  const tipBtn = doc.createElement('button');
  tipBtn.setAttribute('data-tooltip-id', 'input-send-button-record-tooltip');
  rightTooltipWrap.appendChild(tipBtn);
  ft.appendChild(left);
  ft.appendChild(voiceDirectBtn);
  ft.appendChild(rightTooltipWrap);
  guard.tagNativeFooterRight(ft);
  assert.equal(voiceDirectBtn.getAttribute('data-ag-cs-native-footer-right'), '1');
  assert.equal(rightTooltipWrap.getAttribute('data-ag-cs-native-footer-right'), '1');
  assert.equal(left.hasAttribute('data-ag-cs-native-footer-right'), false);

  // 2) style.css L422 overflow:hidden!important and L449 without #ag-pulse-status-bar
  const css = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.ok(css.includes('&>div:nth-child(1):not([data-ag-ext-plugin="1"]){display:inline-flex!important;align-items:center!important;gap:6px!important;flex:auto!important;min-width:0!important;overflow:hidden!important;'), 'style.css L422 must enforce overflow:hidden!important and exempt foreign nodes');
  assert.equal(css.includes(':is(#ag-prism-pulse-bar,[data-ag-prism-pulse-bar],#ag-pulse-status-bar)'), false, 'style.css L449 must exclude #ag-pulse-status-bar');

  // 3) Dynamic onRootMutations stamps data-ag-ext-plugin="1" on #gemini-neko-observer-modal & [data-agy-powertools-root]
  let capturedMoCb = null;
  doc.title = 'Antigravity';
  doc.head = doc.createElement('head');
  doc.documentElement.appendChild(doc.head);
  doc.styleSheets = [];
  doc.getElementsByTagName = (t) => doc.querySelectorAll(t);
  const guardRaw = fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'third-party-guard.js'), 'utf8');
  const guardSrc = preprocessPartToUnits('src/runtime/third-party-guard.js', guardRaw)[0].src;
  const uiSrc = fs.readFileSync(path.join(ROOT_DIR, 'ui-runtime.js'), 'utf8');
  const sb = {
    window: win, document: doc, localStorage: win.localStorage, navigator: win.navigator, location: win.location,
    performance: { now: () => 1 },
    MutationObserver: function (cb) { capturedMoCb = cb; return { observe() {}, disconnect() {}, takeRecords() { return []; } }; },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, getComputedStyle: win.getComputedStyle,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    HTMLStyleElement: function () {}, Element: function () {}, Node: function () {}, CSS: { escape: (s) => String(s) },
  };
  sb.globalThis = sb; win.window = win; win.document = doc;
  vm.runInNewContext(guardSrc, sb, { filename: 'third-party-guard.js' });
  sb.module = { exports: {} };
  vm.runInNewContext(uiSrc, sb, { filename: 'ui-runtime.js' });
  const factory = sb.module.exports || sb.__agCsUiMain || win.__agCsUiMain;
  factory({ features: {}, language: 'en' });
  try {
    assert.equal(typeof capturedMoCb, 'function');
    const nekoModal = doc.createElement('div');
    nekoModal.id = 'gemini-neko-observer-modal';
    nekoModal.setAttribute('role', 'dialog');
    doc.body.appendChild(nekoModal);

    const portalWrap = doc.createElement('div');
    const ptRoot = doc.createElement('div');
    ptRoot.setAttribute('data-agy-powertools-root', '1');
    const ptDlg = doc.createElement('div');
    ptDlg.setAttribute('role', 'dialog');
    ptRoot.appendChild(ptDlg);
    portalWrap.appendChild(ptRoot);
    doc.body.appendChild(portalWrap);

    capturedMoCb([
      { type: 'childList', target: doc.body, addedNodes: [nekoModal, portalWrap], removedNodes: [] },
    ]);
    assert.equal(nekoModal.getAttribute('data-ag-ext-plugin'), '1');
    assert.equal(ptRoot.getAttribute('data-ag-ext-plugin'), '1');
    assert.equal(ptDlg.getAttribute('data-ag-ext-plugin'), '1');
  } finally {
    win.__agPrism?.destroy?.();
  }
});

test('Audit A1-A5 & B1-B3: teardown bridge preservation, executionContextCreated gating, Ch13/noTr budget, CSS exemptions, Swift pipe check, reset/atomic/linkage guards', async () => {
  // [A1] TELEMETRY_REMOVE_EXPRESSION must preserve window.__agPulseExternalBridge
  const a1Env = createCompatEnv();
  const extBridgeFn = () => 'ext-bridge';
  a1Env.win.__agPulseExternalBridge = extBridgeFn;
  assert.equal(teardowns.TELEMETRY_REMOVE_EXPRESSION.includes("'__agPulseExternalBridge'"), false);
  vm.runInNewContext(`(function(window, document, globalThis){ ${teardowns.TELEMETRY_REMOVE_EXPRESSION} })(window, document, globalThis);`, {
    window: a1Env.win, document: a1Env.doc, globalThis: a1Env.win, setTimeout, clearTimeout,
  });
  assert.equal(a1Env.win.__agPulseExternalBridge, extBridgeFn);

  // [A2] SessionRegistry executionContextCreated aligns with inject.js: skip on hostLocalization==='off' && compatSeeded===true
  const { SessionRegistry } = await import('../src/daemon/session-registry.mjs');
  let syncIsoCalls = 0;
  let currentCfg = { hostLocalization: 'off', compatSeeded: true };
  const fakeListeners = new Map();
  const fakeSession = {
    closed: false,
    on(ev, fn) {
      if (!fakeListeners.has(ev)) fakeListeners.set(ev, []);
      fakeListeners.get(ev).push(fn);
    },
    async send(method) {
      if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'F1', url: 'vscode-file://vscode-app/workbench.html' } } };
      return {};
    },
    async evaluate() { return {}; },
    close() { this.closed = true; },
  };
  const reg = new SessionRegistry({
    getCdp: () => ({ PLUGIN_VERSION: '1.0.9', readConfig: () => currentCfg, CdpSession: { connect: async () => fakeSession } }),
    getConfig: () => currentCfg,
    isRunning: () => true,
    onApplyEntry: async () => ({ status: 'ok' }),
    onVerifyAndHealEntry: async () => {},
    onTeardownEntry: async () => {},
    onSyncIsolatedHostI18n: async () => { syncIsoCalls += 1; },
    onForceMainWorldHostI18nOffRescan: async () => {},
    attachAllTargets: () => {},
    redact: (s) => s,
    log: () => {},
  });
  await reg.attachTarget({
    id: 'p-a2',
    type: 'page',
    title: 'Antigravity',
    url: 'vscode-file://vscode-app/workbench.html',
    webSocketDebuggerUrl: 'ws://127.0.0.1:9999/devtools/page/p-a2',
  });
  for (const fn of fakeListeners.get('Runtime.executionContextCreated') || []) {
    fn({ context: { id: 11, origin: 'vscode-file://vscode-app', auxData: { isDefault: false, type: 'isolated', frameId: 'F1' } } });
  }
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(syncIsoCalls, 0, 'SessionRegistry must skip isolated host-i18n injection when hostLocalization=off && compatSeeded=true');

  currentCfg = { hostLocalization: 'off', compatSeeded: undefined };
  for (const fn of fakeListeners.get('Runtime.executionContextCreated') || []) {
    fn({ context: { id: 12, origin: 'vscode-file://vscode-app', auxData: { isDefault: false, type: 'isolated', frameId: 'F1' } } });
  }
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(syncIsoCalls, 1, 'SessionRegistry must still pause isolated host-i18n for legacy hostLocalization=off when compatSeeded!==true');

  // [A3] Ch13 budget <= 147456 even with telemetrySpeedCard=true, markNoTranslate, inline-fallback HOST_ATTRS & foreign overlay marking
  const { createTelemetryChannelBuilders } = require(path.join(ROOT_DIR, 'src', 'channels', 'builders-telemetry.cjs'));
  const telemetryBuilders = createTelemetryChannelBuilders({ rootDir: ROOT_DIR, readConfig: () => ({}) });
  const ch13SpeedExpr = telemetryBuilders.buildTelemetryChannelExpression({ telemetryModule: 'auto', telemetrySpeedCard: true });
  assert.ok(Buffer.byteLength(ch13SpeedExpr, 'utf8') <= 147456, `Ch13 telemetrySpeedCard=true must stay <= 147456 B, got ${Buffer.byteLength(ch13SpeedExpr, 'utf8')}`);
  const capsuleSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'pulse-dashboard', 'capsule-skin.js'), 'utf8');
  assert.equal(/\bfunction\s+(?:fx|qW|cS|hP)\b/.test(capsuleSrc), false, 'capsule-skin.js must avoid ADR-008 short names');

  const a3Env = createCompatEnv();
  const markEl = a3Env.doc.createElement('div');
  guard.markNoTranslate(markEl, { 'data-custom': 'yes' });
  assert.equal(markEl.getAttribute('data-agi18n-ignore'), 'true');
  assert.equal(markEl.getAttribute('translate'), 'no');
  assert.equal(markEl.getAttribute('data-custom'), 'yes');

  const realSkin = require(path.join(ROOT_DIR, 'vendor', 'pulse-dashboard', 'capsule-skin.js'));
  let capturedHostAttrs = null;
  a3Env.win.__agPrismCapsuleSkin = {
    ...realSkin,
    createFallbackDom(docArg, hostAttrsArg, strArg) {
      capturedHostAttrs = hostAttrsArg;
      const host = docArg.createElement('div');
      for (const [k, v] of Object.entries(hostAttrsArg || {})) host.setAttribute(k, v);
      const sr = docArg.createElement('div');
      const card = docArg.createElement('div');
      sr.appendChild(card);
      host.shadowRoot = sr;
      return { host, sr, fC: card, wC: card, xD: card, sD: card };
    },
  };
  const convView = a3Env.doc.createElement('div');
  convView.setAttribute('data-testid', 'conversation-view');
  const fbFooter = a3Env.doc.createElement('div');
  fbFooter.className = 'agy-composer-footer';
  fbFooter.classList.add('agy-composer-footer');
  convView.appendChild(fbFooter);
  a3Env.doc.body.appendChild(convView);
  const fbCtl = inlineFallback.createTelemetryController({ window: a3Env.win, document: a3Env.doc });
  try {
    fbCtl.sync({ telemetryModule: 'on', __fallbackDelayMs: 0 });
    assert.equal(capturedHostAttrs?.['data-agi18n-ignore'], 'true');
    const bar = a3Env.doc.getElementById('ag-prism-pulse-bar');
    assert.ok(bar, 'inline-fallback must mount #ag-prism-pulse-bar');
    assert.equal(bar.getAttribute('data-agi18n-ignore'), 'true');
  } finally {
    fbCtl.destroy();
  }

  const foreignHost = a3Env.doc.createElement('div');
  foreignHost.id = 'gemini-neko-observer-modal';
  const extMenu = a3Env.doc.createElement('div');
  extMenu.setAttribute('data-testid', 'context-menu-popup');
  const extSubmenu = a3Env.doc.createElement('div');
  extSubmenu.setAttribute('data-testid', 'context-menu-submenu-popup');
  const extGlass = a3Env.doc.createElement('div');
  extGlass.classList.add('surface-glass');
  foreignHost.appendChild(extMenu);
  foreignHost.appendChild(extSubmenu);
  foreignHost.appendChild(extGlass);
  guard.stampForeignMutation({ target: a3Env.doc.body, addedNodes: [foreignHost] });
  assert.equal(foreignHost.getAttribute('data-ag-ext-plugin'), '1');
  assert.equal(extMenu.getAttribute('data-ag-ext-plugin'), '1');
  assert.equal(extSubmenu.getAttribute('data-ag-ext-plugin'), '1');
  assert.equal(extGlass.getAttribute('data-ag-ext-plugin'), '1');

  // [A4] style.css footer & dark/light overlay/menu selectors exempt foreign plugins
  const styleCss = fs.readFileSync(path.join(ROOT_DIR, 'style.css'), 'utf8');
  assert.ok(styleCss.includes('&>div:nth-child(1):not([data-ag-ext-plugin="1"])'));
  assert.ok(styleCss.includes('[data-testid="context-menu-popup"],[data-testid="context-menu-submenu-popup"]):not([data-ag-ext-plugin="1"]'));
  assert.ok(styleCss.includes('.agy-overlay:not([data-hover-card-popup]):not([data-testid="model-selector-panel"]),.surface-glass:not([data-hover-card-popup])'));

  // [A5] LaunchGuard.swift checks --remote-debugging-pipe cleanly
  const launchGuardSwift = fs.readFileSync(path.join(ROOT_DIR, 'installer', 'macos', 'Common', 'LaunchGuard.swift'), 'utf8');
  assert.ok(launchGuardSwift.includes('static func hasRemoteDebuggingPipeFlag'));
  assert.ok(launchGuardSwift.includes('hasRemoteDebuggingPipeFlag(cmd)'));

  // [B1] prism-dock-reset.mjs rejects compatSeeded from preferences import/sanitization
  const dockReset = await import('../src/daemon/prism-dock-reset.mjs');
  assert.equal(dockReset.validPreference('compatSeeded', true), false);
  assert.equal(dockReset.safeConfig({ compatSeeded: true, palette: 'warm' }).compatSeeded, undefined);

  // [B2] inject.js + CdpClient.cs + CdpClient.swift atomic compatSeeded guard
  const installTool = require(path.join(ROOT_DIR, 'tools', 'install-plugin.cjs'));
  const injectTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-inject-seed-'));
  const pluginDir = path.join(injectTmp, 'plugin');
  const isoInjectPath = path.join(pluginDir, 'inject.js');
  const isoCdpPath = path.join(pluginDir, 'cdp.js');
  try {
    const inst = await installTool.installPlugin({
      sourceDir: ROOT_DIR,
      targetDir: pluginDir,
      startDaemon: false,
      syncShortcuts: false,
    });
    assert.equal(inst.ok, true);
    delete require.cache[require.resolve(isoCdpPath)];
    delete require.cache[require.resolve(isoInjectPath)];
    const isoCdp = require(isoCdpPath);
    const isoInject = require(isoInjectPath);
    const injectCfgPath = isoCdp.CONFIG_PATH;

    fs.writeFileSync(injectCfgPath, JSON.stringify({ telemetryModule: 'on', palette: 'cool' }), 'utf8');
    isoCdp.invalidateConfigCache();
    assert.equal(isoInject.updateConfigBatch({ compatSeeded: true, telemetryModule: 'off' }), true);
    assert.equal(JSON.parse(fs.readFileSync(injectCfgPath, 'utf8')).telemetryModule, 'on', 'legacy config must skip compatSeeded write');

    fs.writeFileSync(injectCfgPath, JSON.stringify({ compatSeeded: false, telemetryModule: 'on' }), 'utf8');
    isoCdp.invalidateConfigCache();
    assert.equal(isoInject.updateConfigBatch({ compatSeeded: true, telemetryModule: 'off' }), true);
    assert.equal(JSON.parse(fs.readFileSync(injectCfgPath, 'utf8')).compatSeeded, true);
    assert.equal(JSON.parse(fs.readFileSync(injectCfgPath, 'utf8')).telemetryModule, 'off');

    assert.equal(isoInject.updateConfigBatch({ compatSeeded: true, telemetryModule: 'on' }), true);
    assert.equal(JSON.parse(fs.readFileSync(injectCfgPath, 'utf8')).telemetryModule, 'off', 'second compatSeeded write must skip');
  } finally {
    try { delete require.cache[require.resolve(isoInjectPath)]; } catch {}
    try { delete require.cache[require.resolve(isoCdpPath)]; } catch {}
    fs.rmSync(injectTmp, { recursive: true, force: true });
  }
  const cdpCs = fs.readFileSync(path.join(ROOT_DIR, 'installer', 'common', 'CdpClient.cs'), 'utf8');
  assert.ok(cdpCs.includes('"compatSeeded"') && cdpCs.includes('compatSeeded') && cdpCs.includes('return true;'));
  const cdpSwift = fs.readFileSync(path.join(ROOT_DIR, 'installer', 'macos', 'Common', 'CdpClient.swift'), 'utf8');
  assert.ok(cdpSwift.includes('reconciledPatch["compatSeeded"]?.boolValue == true && next["compatSeeded"]?.boolValue != false { return true }'));

  // [B3] ChannelSpecs + fastpath + ui-runtime compatSeeded linkage & __AGY_ZHCN_PANEL_ONLY__
  const specsMod = require(path.join(ROOT_DIR, 'src', 'channels', 'channel-specs.cjs'));
  const hostSpec = specsMod.CHANNEL_STATIC_SPECS.find((s) => s.id === 'hostI18n');
  const swarmSpec = specsMod.CHANNEL_STATIC_SPECS.find((s) => s.id === 'swarmI18n');
  assert.ok(hostSpec.configKeys.includes('compatSeeded'));
  assert.ok(swarmSpec.configKeys.includes('compatSeeded'));
  assert.notEqual(hostSpec.cfgSig({ hostLocalization: 'off', compatSeeded: false }), hostSpec.cfgSig({ hostLocalization: 'off', compatSeeded: true }));
  assert.notEqual(swarmSpec.cfgSig({ hostLocalization: 'off', compatSeeded: false }), swarmSpec.cfgSig({ hostLocalization: 'off', compatSeeded: true }));

  const { syncBundleForConfigRefresh } = await import('../src/daemon/channel-refresh-fastpath.mjs');
  let injectBuilds = 0;
  const mockOrch = {
    injectExpr: '/* mock */',
    _lastBroadcastCfg: { compatSeeded: false, hostLocalization: 'off' },
    _cdpFileSig: 'sig-1',
    readCdpFileSig: () => 'sig-1',
    getChannelCacheOpts: () => ({}),
    isChannelEnabled: () => false,
    getChannelExpr: () => '',
    setChannelExpr: () => {},
    buildChannelExpr: () => '',
    invokeRebuildBundle: () => { injectBuilds += 1; },
    getCdp: () => ({
      buildInjectExpression: () => {
        injectBuilds += 1;
        return '/* rebuilt-ch1 */';
      },
      readConfig: () => ({ compatSeeded: true, hostLocalization: 'off' }),
    }),
  };
  const fpRes = syncBundleForConfigRefresh(mockOrch, { compatSeeded: false, hostLocalization: 'off' }, specsMod.CHANNEL_STATIC_SPECS, () => false);
  assert.equal(fpRes.changedKeys.has('compatSeeded'), true);
  assert.ok(injectBuilds >= 1, 'compatSeeded change must rebuild Ch1 inject expression on config refresh fastpath');

  const uiRuntimeSrc = fs.readFileSync(path.join(ROOT_DIR, 'ui-runtime.js'), 'utf8');
  assert.ok(uiRuntimeSrc.includes('+(cfg.compatSeeded === true)'));
  const compatCjs = require(path.join(ROOT_DIR, 'src', 'compat', 'third-party-compat.cjs'));
  assert.equal(compatCjs.isAcePanelOnly({ __AGY_ZHCN_PANEL_ONLY__: true }), true);
  assert.equal(guard.isAcePanelOnly({ __AGY_ZHCN_PANEL_ONLY__: true }), true);
});

test('Audit fixes: __agPrismT2OwnIg lifecycle, lazy getComputedStyle, syncPopupOverlayMirrors skip, zh-TW typo, SSOT providers & selector parity', () => {
  // 1) BUG 1: win.__agPrismT2OwnIg overwrite on remount, safe owner-checked destroy, and teardown.cjs cleanup
  const { doc, win } = createCompatEnv();
  const detSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'host-i18n', 'host-i18n-detect.js'), 'utf8');
  const engSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'host-i18n', 'host-i18n-engine.js'), 'utf8');
  const rtSrc = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'host-i18n', 'host-i18n-runtime.js'), 'utf8');
  const runHostI18nFactory = () => {
    const sb = {
      window: win, document: doc, require: undefined,
      MutationObserver: function () { return { observe() {}, disconnect() {}, takeRecords() { return []; } }; },
      requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
      setTimeout, clearTimeout, WeakMap, WeakSet, Map, Set, Array, Object, RegExp, Date, Math, String, Number, Boolean,
    };
    sb.globalThis = sb;
    vm.runInNewContext(detSrc, sb, { filename: 'host-i18n-detect.js' });
    vm.runInNewContext(engSrc, sb, { filename: 'host-i18n-engine.js' });
    vm.runInNewContext(rtSrc, sb, { filename: 'host-i18n-runtime.js' });
    return sb.__agPrismHostI18nFactory;
  };
  const staleOwnIg = new WeakSet();
  win.__agPrismT2OwnIg = staleOwnIg;
  const f1 = runHostI18nFactory();
  const inst1 = f1.mountHostI18n({ root: win, doc, mode: 'off' });
  const ws1 = win.__agPrismT2OwnIg;
  assert.ok(ws1 instanceof WeakSet && ws1 !== staleOwnIg, 'mountHostI18n must overwrite stale win.__agPrismT2OwnIg');

  // Detach __agPrismHostI18n ref to simulate overlapping remount, then verify inst2 overwrites ws1 and inst1.destroy() does not clobber ws2
  win.__agPrismHostI18n = null;
  const f2 = runHostI18nFactory();
  const inst2 = f2.mountHostI18n({ root: win, doc, mode: 'off' });
  const ws2 = win.__agPrismT2OwnIg;
  assert.ok(ws2 instanceof WeakSet && ws2 !== ws1, 'second mount must overwrite win.__agPrismT2OwnIg with new WeakSet');
  inst1.destroy();
  assert.equal(win.__agPrismT2OwnIg, ws2, 'stale instance destroy() must NOT delete newer win.__agPrismT2OwnIg');
  inst2.destroy();
  assert.equal(win.__agPrismT2OwnIg, undefined, 'active instance destroy() must delete win.__agPrismT2OwnIg');

  const teardownSrc = fs.readFileSync(path.join(ROOT_DIR, 'src', 'channels', 'teardown.cjs'), 'utf8');
  assert.ok(teardownSrc.includes("'__agPrismT2OwnIg'"), 'teardown.cjs must clean __agPrismT2OwnIg');
  const tdEnv = createCompatEnv();
  tdEnv.win.__agPrismT2OwnIg = new WeakSet();
  vm.runInNewContext(`(function(window, document, globalThis){ ${teardownMain.REMOVE_EXPRESSION} })(window, document, globalThis);`, {
    window: tdEnv.win, document: tdEnv.doc, globalThis: tdEnv.win, setTimeout, clearTimeout,
  });
  assert.equal(tdEnv.win.__agPrismT2OwnIg, undefined);

  // 2) PERF 2: animated-icons lazily evaluates getComputedStyle ONLY for settings-button / open-settings-button when cheap checks pass
  const animIcons = require(path.join(ROOT_DIR, 'animated-icons.js'));
  let gcsCalls = 0;
  const perfDoc = createCompatEnv().doc;
  const perfWin = {
    getComputedStyle(el) {
      gcsCalls += 1;
      return { display: el.getAttribute('data-mock-disp') || 'flex' };
    },
  };
  const iconCtl = animIcons.createHostIconController({ doc: perfDoc, win: perfWin });
  const copyBtn = perfDoc.createElement('button');
  copyBtn.setAttribute('aria-label', 'Copy');
  const copySvg = perfDoc.createElement('svg');
  copySvg.classList.add('lucide-copy');
  copyBtn.appendChild(copySvg);
  assert.equal(iconCtl.detectHostIconTarget(copyBtn), 'copy-check');
  assert.equal(gcsCalls, 0, 'non-settings button must perform 0 getComputedStyle calls');

  const hiddenAttrSettings = perfDoc.createElement('button');
  hiddenAttrSettings.setAttribute('data-testid', 'settings-button');
  hiddenAttrSettings.setAttribute('aria-hidden', 'true');
  assert.equal(iconCtl.detectHostIconTarget(hiddenAttrSettings), '');
  assert.equal(gcsCalls, 0, 'aria-hidden settings button must short-circuit before getComputedStyle');

  const computedHiddenSettings = perfDoc.createElement('button');
  computedHiddenSettings.setAttribute('data-testid', 'open-settings-button');
  computedHiddenSettings.setAttribute('data-mock-disp', 'none');
  assert.equal(iconCtl.detectHostIconTarget(computedHiddenSettings), '');
  assert.equal(gcsCalls, 1, 'visible-attr settings button evaluates getComputedStyle lazily once');

  // 3) PERF 2: ui-runtime syncPopupOverlayMirrors skips already tagged data-ag-ext-plugin="1" nodes without calling isForeignPluginNode
  const { doc: ovDoc, win: ovWin } = createCompatEnv();
  ovDoc.title = 'Antigravity';
  ovDoc.head = ovDoc.createElement('head');
  ovDoc.documentElement.appendChild(ovDoc.head);
  ovDoc.styleSheets = [];
  ovDoc.getElementsByTagName = (t) => ovDoc.querySelectorAll(t);
  const taggedMenu = ovDoc.createElement('div');
  taggedMenu.setAttribute('role', 'menu');
  taggedMenu.setAttribute('data-ag-ext-plugin', '1');
  ovDoc.body.appendChild(taggedMenu);
  const untaggedDialog = ovDoc.createElement('div');
  untaggedDialog.setAttribute('role', 'dialog');
  ovDoc.body.appendChild(untaggedDialog);
  const isForeignCalls = [];
  ovWin.__agPrismThirdPartyGuard = {
    isForeignPluginNode(el) {
      isForeignCalls.push(el);
      return false;
    },
    isForeignMutation: () => false,
    stampForeignMutation() {},
    detectExternalPlugins: () => ({ ctx: [], i18n: [], omni: [], coexistB: [], mutex: [], heavyThemes: [] }),
    syncThirdPartyMutex: () => ({ ctx: [], i18n: [], omni: [], coexistB: [], mutex: [], heavyThemes: [] }),
    clearThirdPartyMutex() {},
    scheduleCompatSeedProbe: () => false,
    cancelCompatSeedProbe() {},
    tagNativeFooterRight() {},
    getThirdPartyDiagnostics: () => ({ ctx: [], i18n: [], omni: [], coexistB: [], mutex: [], heavyThemes: [] }),
  };
  const uiSrc = fs.readFileSync(path.join(ROOT_DIR, 'ui-runtime.js'), 'utf8');
  const ovSb = {
    window: ovWin, document: ovDoc, localStorage: ovWin.localStorage, navigator: ovWin.navigator, location: ovWin.location,
    performance: { now: () => 1 },
    MutationObserver: function () { return { observe() {}, disconnect() {}, takeRecords() { return []; } }; },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, getComputedStyle: ovWin.getComputedStyle,
    setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
    HTMLStyleElement: function () {}, Element: function () {}, Node: function () {}, CSS: { escape: (s) => String(s) },
  };
  ovSb.globalThis = ovSb; ovWin.window = ovWin; ovWin.document = ovDoc;
  ovSb.module = { exports: {} };
  vm.runInNewContext(uiSrc, ovSb, { filename: 'ui-runtime.js' });
  const uiFactory = ovSb.module.exports || ovSb.__agCsUiMain || ovWin.__agCsUiMain;
  uiFactory({ features: {}, language: 'en' });
  try {
    assert.equal(isForeignCalls.includes(taggedMenu), false, 'syncPopupOverlayMirrors must skip nodes already tagged data-ag-ext-plugin="1"');
    assert.equal(isForeignCalls.includes(untaggedDialog), true, 'untagged dialog still checks isForeignPluginNode');
  } finally {
    ovWin.__agPrism?.destroy?.();
  }

  // 4) TYPO: dock-i18n-v2-cjk.js zh-TW fixed
  const dockCjk = require(path.join(ROOT_DIR, 'vendor', 'prism-dock', 'dock-i18n-v2-cjk.js'));
  assert.equal(dockCjk.packs['zh-TW'].appBatterySaver, '離電自動省電');
  assert.equal(fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'prism-dock', 'dock-i18n-v2-cjk.js'), 'utf8').includes('離電自動省電力'), false);

  // 5) SSOT: third-party-compat.cjs <-> compiled third-party-guard.js 33-provider parity + Ch1 compiled bundle zero fallback leak
  const ssotTable = compat.buildGuardProvidersTable();
  const expectedProviders = [
    ...compat.CTX_PROVIDERS.map((e) => ['ctx', e]),
    ...compat.I18N_PROVIDERS.map((e) => ['i18n', e]),
    ...compat.COEXIST_B_PROVIDERS.map((e) => ['coexistB', e]),
    ...compat.MUTEX_C_PROVIDERS.map((e) => ['mutex', e]),
  ];
  assert.equal(ssotTable.length, 33);
  assert.equal(ssotTable.length, expectedProviders.length);
  for (let i = 0; i < expectedProviders.length; i++) {
    const [grp, e] = expectedProviders[i];
    const row = ssotTable[i];
    assert.equal(row[0], grp);
    assert.equal(row[1], e.id);
    assert.deepEqual(row[2], e.selectors);
    assert.deepEqual(row[3], e.styleIds);
    assert.deepEqual(row[4], e.globals);
    const opts = row[5] || {};
    if (e.hostGlobal) assert.equal(opts.hostGlobal, e.hostGlobal);
    if (e.category && e.category !== grp) assert.equal(opts.category, e.category);
    else assert.equal(opts.category, undefined);
    if (e.isRtl) assert.equal(opts.isRtl, true);
    if (e.isHeavyTheme) assert.equal(opts.isHeavyTheme, true);
    if (e.severity) assert.equal(opts.severity, e.severity);
  }

  const guardRaw = fs.readFileSync(path.join(ROOT_DIR, 'src', 'runtime', 'third-party-guard.js'), 'utf8');
  const compiledGuard = preprocessPartToUnits('src/runtime/third-party-guard.js', guardRaw)[0].src;
  assert.equal(compiledGuard.includes('third-party-compat.cjs'), false, 'compiled guard must strip Node require fallback');
  assert.equal(compiledGuard.includes('__agPrismCompatProviders'), false, 'compiled guard must inline static table');
  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
  const ch1Auto = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'auto' }, { noDiskCache: true });
  assert.equal(ch1Auto.includes('third-party-compat.cjs'), false, 'Ch1 must not contain compat require');
  assert.equal(ch1Auto.includes('__agPrismCompatProviders'), false, 'Ch1 must not contain runtime providers fallback');

  // Verify compiled guard detects every single one of the 33 providers identically to SSOT
  const compiledSb = { ...createCompatEnv(), setTimeout, clearTimeout };
  compiledSb.window = compiledSb.win;
  compiledSb.document = compiledSb.doc;
  compiledSb.globalThis = compiledSb;
  vm.runInNewContext(compiledGuard, compiledSb, { filename: 'third-party-guard.compiled.js' });
  const compiledApi = compiledSb.__agPrismThirdPartyGuard;
  for (const [grp, entry] of expectedProviders) {
    const pEnv = createCompatEnv();
    if (entry.globals.length) pEnv.win[entry.globals[0]] = true;
    else if (entry.styleIds.length) {
      const s = pEnv.doc.createElement('style');
      s.id = entry.styleIds[0];
      pEnv.doc.body.appendChild(s);
    } else if (entry.selectors.length) {
      const sel = entry.selectors[0];
      if (sel.startsWith('#')) {
        const el = pEnv.doc.createElement('div');
        el.id = sel.slice(1);
        pEnv.doc.body.appendChild(el);
      } else if (sel.startsWith('[')) {
        const m = sel.match(/^\[([^\]=]+)(?:="([^"]*)")?\]$/);
        const el = pEnv.doc.createElement('div');
        el.setAttribute(m[1], m[2] ?? '1');
        pEnv.doc.body.appendChild(el);
      }
    }
    const ssotOut = compat.detectExternalPlugins(pEnv.doc, pEnv.win)[grp];
    const guardOut = compiledApi.detectExternalPlugins(pEnv.doc, pEnv.win)[grp];
    assert.ok(ssotOut.some((x) => x.id === entry.id), `SSOT must detect ${entry.id}`);
    assert.ok(guardOut.some((x) => x.id === entry.id), `compiled guard must detect ${entry.id}`);
  }

  // 6) Host selectors parity: third-party-guard.js 4 fixed selector groups strictly match HOST_INTERACTION_SELECTORS
  const hSel = hostSelectors.HOST_INTERACTION_SELECTORS;
  const nativeRightMatch = guardRaw.match(/const NATIVE_RIGHT_SEL\s*=\s*'([^']+)'/);
  const mainAnchorMatch = guardRaw.match(/const MAIN_ANCHOR_SEL\s*=\s*'([^']+)'/);
  const extSubMatch = guardRaw.match(/const EXT_SUB_SEL\s*=\s*'([^']+)'/);
  const msgSubtreeMatch = guardRaw.match(/m\.target\?\.closest\?\.\('([^']+)'\)/);
  assert.equal(nativeRightMatch?.[1], hSel.nativeFooterRightButtons);
  assert.equal(mainAnchorMatch?.[1], hSel.thirdPartyMainAnchors);
  assert.equal(extSubMatch?.[1], hSel.externalPluginSubtreeMirrors);
  assert.equal(msgSubtreeMatch?.[1], hSel.conversationMessageSubtrees);
});

