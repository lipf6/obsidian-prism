// 全 26 通道哈希提取一致性、子通道复用防连锁重绘与 Dock 空同步/模块页缓存防闪烁回归单测
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const VENDOR_DOCK_DIR = path.join(ROOT, 'vendor', 'prism-dock');
const cdp = require(path.join(ROOT, 'cdp.js'));

const {
  extractTargetCodeHash,
  computeChannelHash,
} = await import('../src/daemon/channel-coordinator.mjs');
const {
  PAGE_HEALTH_PROBE_EXPRESSION,
  planChannelsForHeal,
} = await import('../src/daemon/session-heal-channels.mjs');
const { PrismDaemon, ENTRY_FSM_STATES } = await import('../sidecars/daemon/main.mjs');
const { ensureEntryFsm } = await import('../src/daemon/session-fsm.mjs');

const ALL_ENABLED_CFG = Object.freeze({
  ...cdp.DEFAULT_CONFIG,
  omniModule: 'on',
  sidebarStudio: 'on',
  hostLocalization: 'on',
  language: 'zh-CN',
  thoughtTranslate: 'ai',
  periodicModelPicker: 'standard',
  mascot: 'crab',
  homeLayout: 'studio',
  telemetryModule: 'auto',
  effortSliderModule: 'on',
  contextMenu: true,
  sidebarNavFold: true,
  projectPartitions: 'on',
  userBubbleStyle: 'prism',
  permissionIconTone: 'duotone',
  scrollBottomMotion: 'on',
  sidebarRestyle: true,
  sidePanelVerticalTabs: 'on',
  customCss: 'on',
  promptEnhancer: 'on',
  contextGuard: 'on',
  composerDrafts: 'on',
  hostPerf: 'on',
  codexFlow: 'on',
  sideStage: 'on',
  nativeSkin: 'on',
  themeId: 'borealis',
});

const FORMERLY_MISMATCHED_IDS = Object.freeze([
  'prismDock',
  'mascot',
  'mascotBond',
  'telemetry',
  'workbenchEnhancer',
  'visualAccents',
  'projectPartitions',
  'customAssets',
]);

function makeHostVmSandbox(extra = {}) {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const patchEl = (node) => {
    if (!node || node.__agParityPatched) return node;
    node.__agParityPatched = true;
    const listeners = new Map();
    Object.defineProperty(node, 'childNodes', { get: () => node.children, configurable: true });
    node.focus = () => {};
    node.blur = () => {};
    node.select = () => {};
    node.scrollIntoView = () => {};
    node.getBoundingClientRect = () => ({ left: 0, top: 0, width: 420, height: 600, right: 420, bottom: 600 });
    const origAppend = node.appendChild.bind(node);
    node.appendChild = (child) => {
      if (child?.parentElement && child.parentElement !== node) child.parentElement.removeChild(child);
      return origAppend(child);
    };
    node.insertBefore = (child, ref) => {
      if (child?.parentElement) child.parentElement.removeChild(child);
      const idx = ref ? node.children.indexOf(ref) : -1;
      child.parentElement = node;
      child.parentNode = node;
      if (idx >= 0) node.children.splice(idx, 0, child);
      else node.children.push(child);
      return child;
    };
    node.replaceChildren = (...next) => {
      while (node.children.length) node.removeChild(node.children[0]);
      for (const ch of next) {
        if (typeof ch === 'string') node.appendChild(doc.createTextNode(ch));
        else if (ch) node.appendChild(ch);
      }
    };
    node.addEventListener = (ev, fn) => {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    };
    node.removeEventListener = (ev, fn) => {
      const list = listeners.get(ev);
      const idx = list ? list.indexOf(fn) : -1;
      if (idx >= 0) list.splice(idx, 1);
    };
    node.dispatchEvent = (ev) => {
      const e = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
      if (!e.target) e.target = node;
      if (!e.preventDefault) e.preventDefault = () => {};
      if (!e.stopPropagation) e.stopPropagation = () => {};
      for (const fn of [...(listeners.get(e.type) || [])]) fn(e);
      return true;
    };
    node.click = () => { if (!node.disabled) node.dispatchEvent({ type: 'click', target: node }); };
    const origClassList = node.classList;
    node.classList = {
      add(...cs) { for (const c of cs) if (c) origClassList.add(String(c)); },
      remove(...cs) { for (const c of cs) if (c) origClassList.remove(String(c)); },
      contains(c) { return origClassList.contains(String(c)); },
      toggle(c, force) {
        const on = force === undefined ? !this.contains(c) : Boolean(force);
        if (on) this.add(c);
        else this.remove(c);
        return on;
      },
    };
    const styleProps = new Map();
    node.style = {
      cssText: '',
      setProperty(k, v) { styleProps.set(String(k), String(v ?? '')); node.style[k] = String(v ?? ''); },
      removeProperty(k) { const prev = styleProps.get(String(k)) || ''; styleProps.delete(String(k)); delete node.style[k]; return prev; },
      getPropertyValue(k) { return styleProps.get(String(k)) || ''; },
    };
    node.attachShadow = ({ mode = 'open' } = {}) => {
      const sr = patchEl(origCreate('shadow-root'));
      sr.nodeType = 11;
      sr.mode = mode;
      sr.host = node;
      sr.activeElement = null;
      node.shadowRoot = sr;
      return sr;
    };
    return node;
  };

  doc.createElement = (tag) => patchEl(origCreate(tag));
  doc.createElementNS = (_ns, tag) => doc.createElement(tag);
  doc.createTextNode = (text) => ({
    nodeType: 3, tagName: '#TEXT', id: '', textContent: String(text ?? ''),
    children: [], parentElement: null, parentNode: null,
    classList: { contains: () => false }, hasAttribute: () => false, getAttribute: () => null,
    remove() { if (this.parentElement) this.parentElement.removeChild(this); },
  });
  patchEl(doc.documentElement);
  patchEl(doc.head);
  patchEl(doc.body);
  doc.title = 'Antigravity';
  doc.readyState = 'complete';
  doc.hidden = false;
  doc.activeElement = null;
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};

  const shellMarker = doc.createElement('div');
  shellMarker.className = 'agy-shell';
  doc.body.appendChild(shellMarker);

  const toolbar = doc.createElement('div');
  toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
  const overviewBtn = doc.createElement('button');
  overviewBtn.setAttribute('data-testid', 'toggle-overview-panel');
  toolbar.appendChild(overviewBtn);
  doc.body.appendChild(toolbar);

  const winListeners = new Map();
  const lsMap = new Map();
  const timers = new Set();
  const sandbox = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/index.html', protocol: 'vscode-file:', hostname: '', pathname: '/index.html' },
    navigator: { language: 'zh-CN', languages: ['zh-CN', 'en'] },
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 1,
    console,
    setTimeout: (fn, ms) => {
      const t = setTimeout(fn, Math.min(Number(ms) || 0, 50));
      timers.add(t);
      if (typeof t.unref === 'function') t.unref();
      return t;
    },
    clearTimeout: (t) => { timers.delete(t); clearTimeout(t); },
    setInterval: () => 1,
    clearInterval: () => {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
    performance: { now: () => Date.now() },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ backgroundColor: 'rgb(11, 11, 14)', getPropertyValue: () => '' }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} unobserve() {} disconnect() {} },
    IntersectionObserver: class { observe() {} disconnect() {} },
    CustomEvent: class { constructor(type, opts = {}) { this.type = type; this.detail = opts.detail ?? null; } },
    localStorage: {
      getItem: (k) => (lsMap.has(k) ? lsMap.get(k) : null),
      setItem: (k, v) => { lsMap.set(k, String(v)); },
      removeItem: (k) => { lsMap.delete(k); },
    },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    addEventListener(ev, fn) {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    },
    removeEventListener(ev, fn) {
      const list = winListeners.get(ev);
      const idx = list ? list.indexOf(fn) : -1;
      if (idx >= 0) list.splice(idx, 1);
    },
    dispatchEvent(ev) {
      const e = ev && typeof ev === 'object' ? ev : { type: String(ev || '') };
      if (!e.preventDefault) e.preventDefault = () => {};
      if (!e.stopPropagation) e.stopPropagation = () => {};
      for (const fn of [...(winListeners.get(e.type) || [])]) fn(e);
      return true;
    },
    ...extra,
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  const cleanup = () => { for (const t of timers) clearTimeout(t); timers.clear(); };
  return { doc, sandbox, ctx, cleanup };
}

test('1. All 31 CHANNEL_REGISTRY channels (+ periodicStub & mascotBondCore) extract exact codeHash without sha256 fallback and match runtime probe', () => {
  assert.equal(cdp.CHANNEL_REGISTRY.length, 31, 'Expected all 31 registered channels');

  const extractedById = new Map();
  const exprById = new Map();
  for (const ch of cdp.CHANNEL_REGISTRY) {
    const chCfg = ch.id === 'mascot' || ch.id === 'mascotBond' ? { ...ALL_ENABLED_CFG, themeId: 'classic' } : ALL_ENABLED_CFG;
    assert.equal(ch.shouldEnable(chCfg), true, `Channel ${ch.id} should be enabled under ALL_ENABLED_CFG`);
    let expr = String(ch._buildForReport(chCfg, { noDiskCache: true }) || '');
    if (ch.id === 'themePack' && !expr) {
      const cssText = ':root{--ag-sample-theme:1;}';
      const cssDigest = crypto.createHash('sha256').update(cssText, 'utf8').digest('hex');
      expr = String(cdp.buildThemePackChannel(
        { ...chCfg, themeId: 'sample-ext' },
        { noDiskCache: true, externalTheme: { id: 'sample-ext', cssText, manifest: { id: 'sample-ext', kind: 'theme', entry: 'theme.css', integrity: { algorithm: 'sha256', files: { 'theme.css': cssDigest } } } } }
      ) || '');
    }
    assert.ok(expr.length > 0, `Channel ${ch.id} must build non-empty expression`);
    const bytes = Buffer.byteLength(expr, 'utf8');
    assert.ok(bytes <= ch.budgetBytes, `Channel ${ch.id} (${bytes} B) must remain <= ${ch.budgetBytes} B`);

    const extracted = extractTargetCodeHash(expr);
    const shaFallback = crypto.createHash('sha256').update(expr).digest('hex').slice(0, 16);
    assert.match(expr, /^\/\*#h:[A-Za-z0-9._-]+\*\//, `Channel ${ch.id} must carry canonical /*#h:<hash>*/ compile-time header`);
    assert.ok(extracted.length > 0, `extractTargetCodeHash(${ch.id}) must be non-empty`);
    assert.notEqual(
      extracted,
      shaFallback,
      `Channel ${ch.id} MUST NOT fall back to sha256(expr) mismatch (got fallback ${shaFallback})`
    );
    if (ch.hashMode === 'targetHash') {
      assert.equal(
        computeChannelHash(ch, expr),
        extracted,
        `computeChannelHash(${ch.id}) must equal extractTargetCodeHash`
      );
    }
    extractedById.set(ch.id, extracted);
    exprById.set(ch.id, expr);
  }

  // Also verify Ch8 stub and Ch10.5 core-only expression
  const stubExpr = cdp.buildPeriodicPickerStubExpression(ALL_ENABLED_CFG, { noDiskCache: true });
  const stubHash = extractTargetCodeHash(stubExpr);
  assert.ok(stubHash && stubHash !== crypto.createHash('sha256').update(stubExpr).digest('hex').slice(0, 16));

  const bondCoreMod = require(path.join(ROOT, 'src', 'channels', 'builders-mascot-bond.cjs'));
  const bondCoreExpr = bondCoreMod.buildMascotBondCoreExpression({ ...ALL_ENABLED_CFG, themeId: 'classic' }, { noDiskCache: true });
  const bondCoreHash = extractTargetCodeHash(bondCoreExpr);
  assert.match(bondCoreExpr, /^\/\*#h:[A-Za-z0-9._-]+\*\//, 'Ch10.5 mascotBondCore must carry canonical /*#h:<hash>*/ header');
  assert.ok(bondCoreHash && bondCoreHash !== crypto.createHash('sha256').update(bondCoreExpr).digest('hex').slice(0, 16));

  // Also verify Ch7 L1 runtime & L2 HUD on-demand bundles carry canonical /*#h:<hash>*/ header
  const wpRtExpr = cdp.buildWallpaperRuntimeExpression(ALL_ENABLED_CFG, { noDiskCache: true });
  const wpRtHash = extractTargetCodeHash(wpRtExpr);
  assert.match(wpRtExpr, /^\/\*#h:[A-Za-z0-9._-]+\*\//, 'Ch7 wallpaperRuntime must carry canonical /*#h:<hash>*/ header');
  assert.ok(wpRtHash && wpRtHash !== crypto.createHash('sha256').update(wpRtExpr).digest('hex').slice(0, 16));

  const wpHudExpr = cdp.buildWallpaperHudExpression(ALL_ENABLED_CFG, { noDiskCache: true });
  const wpHudHash = extractTargetCodeHash(wpHudExpr);
  assert.match(wpHudExpr, /^\/\*#h:[A-Za-z0-9._-]+\*\//, 'Ch7 wallpaperHud must carry canonical /*#h:<hash>*/ header');
  assert.ok(wpHudHash && wpHudHash !== crypto.createHash('sha256').update(wpHudExpr).digest('hex').slice(0, 16));

  // Hard-assert all 6 originally failing channels + projectPartitions & customAssets via actual VM eval + PAGE_HEALTH_PROBE_EXPRESSION
  for (const id of FORMERLY_MISMATCHED_IDS) {
    const ch = cdp.findChannel(id);
    assert.ok(ch, `Registry must include ${id}`);
    const expr = exprById.get(id);
    const expected = extractedById.get(id);
    assert.match(expr, /^\/\*#h:[A-Za-z0-9._-]+\*\//, `Channel ${id} must carry canonical /*#h:<hash>*/ compile-time header`);

    const { sandbox, ctx, cleanup } = makeHostVmSandbox({
      __agPrism: {
        getState: () => ({ cfg: id === 'mascot' || id === 'mascotBond' ? { ...ALL_ENABLED_CFG, themeId: 'classic' } : { ...ALL_ENABLED_CFG } }),
        sync() {},
        syncTelemetry() {},
        syncAbsorbed() {},
        syncHostEnhancer() {},
      },
    });
    try {
      const res = vm.runInContext(expr, ctx, { filename: `parity-${id}.js` });
      assert.equal(res?.ok, true, `Channel ${id} must evaluate ok in VM (got ${JSON.stringify(res)})`);
      assert.equal(res?.codeHash, expected, `Channel ${id} eval return.codeHash must match extractTargetCodeHash`);

      const probe = vm.runInContext(PAGE_HEALTH_PROBE_EXPRESSION, ctx, { filename: `probe-${id}.js` });
      assert.equal(
        probe[ch.probeHashKey],
        expected,
        `Channel ${id} probe.${ch.probeHashKey} (${probe[ch.probeHashKey]}) MUST match extractTargetCodeHash (${expected}) 100%`
      );
      if (ch.id === 'prismDock') sandbox.__agPrismDock?.destroy?.();
      if (ch.id === 'visualAccents') sandbox.__agPrismVisualAccents?.destroy?.();
      if (ch.id === 'projectPartitions') sandbox.__agPrismProjectPartitions?.destroy?.();
      if (ch.id === 'customAssets') sandbox.__agPrismCustomAssets?.destroy?.();
      if (ch.id === 'telemetry') sandbox.__agPrismTelemetry?.destroy?.();
    } finally {
      cleanup();
    }
  }
});

test('2. Healthy window with all 6+ formerly mismatched channels reports 0 hashMismatch and increments healthyStreak for 25s backoff', async () => {
  const daemon = new PrismDaemon({
    rootDir: ROOT,
    silent: true,
    enableAutoUpdateTimer: false,
    enableStorageGuardTimer: false,
    bundleCachePath: false,
  });

  const cfg = {
    ...cdp.DEFAULT_CONFIG,
    omniModule: 'off',
    sidebarStudio: 'off',
    hostLocalization: 'off',
    thoughtTranslate: 'off',
    periodicModelPicker: 'off',
    homeLayout: 'default',
    effortSliderModule: 'off',
    contextMenu: false,
    sidePanelVerticalTabs: 'off',
    promptEnhancer: 'off',
    contextGuard: 'off',
    mascot: 'crab',
    telemetryModule: 'auto',
    sidebarNavFold: true,
    sidebarRestyle: true,
    scrollBottomMotion: 'on',
    userBubbleStyle: 'prism',
    permissionIconTone: 'duotone',
    projectPartitions: 'on',
    customCss: 'on',
    features: { wallpaper: false, mascot: true, ai: false },
  };

  daemon.cdp = { ...cdp, readConfig: () => ({ ...cfg }) };
  daemon.codeHash = 'ch1-ok-hash';
  daemon.injectExpr = '/* ch1 */';

  const orch = daemon.channelOrchestrator;
  const targetIds = ['inlineDiff', 'hostPerf', 'codexFlow', 'sideStage', 'nativeSkin', 'projectGit', ...FORMERLY_MISMATCHED_IDS];
  const probe = {
    ready: true,
    isHostDom: true,
    href: 'vscode-file://vscode-app/index.html',
    title: 'Antigravity',
    prismAttr: cdp.PLUGIN_VERSION,
    hasPrism: true,
    hasRepoBridge: true,
    hasThoughtBridge: true,
    hasUsageBridge: true,
    hasLegacyCss: false,
    codeHash: daemon.codeHash,
    hasInlineDiff: true,
    hasHostPerf: true,
    hasCodexFlow: true,
    hasSideStage: true,
    hasNativeSkin: true,
    hasProjectGit: true,
    hasPrismDock: true,
    hasMascot: true,
    hasMascotBond: true,
    hasTelemetry: true,
    hasWorkbenchEnhancer: true,
    hasVisualAccents: true,
    hasProjectPartitions: true,
    hasCustomAssets: true,
  };

  const entryEvalCalls = [];
  const entry = {
    wsUrl: 'ws://127.0.0.1:9999/devtools/page/healthy-1',
    pageId: 'healthy-1',
    url: 'vscode-file://vscode-app/index.html',
    title: 'Antigravity',
    targetType: 'page',
    targetAttached: true,
    session: {
      closed: false,
      close() { this.closed = true; },
      async send() { return { identifier: 's-1' }; },
      async evaluate(expr) {
        entryEvalCalls.push(expr);
        if (expr === PAGE_HEALTH_PROBE_EXPRESSION) return probe;
        return { ok: true, reused: true };
      },
    },
    mainFrameId: 'MAIN_F',
    hasFrameTree: true,
    contextFrames: new Map([[1, { frameId: 'MAIN_F', isDefault: true, type: 'default' }]]),
    sidebarDocument: 1,
    sidebarHostVerified: true,
    sidebarHostContextId: 1,
    lastVerifyAt: 0,
    healthyStreak: 1,
    verifyDirty: false,
    lastVerifiedCodeHash: daemon.codeHash,
    fsmState: ENTRY_FSM_STATES.HEALTHY_BACKOFF,
    channelStates: Object.create(null),
    scriptId: 'ch1-script-1',
  };
  ensureEntryFsm(entry);

  for (const id of targetIds) {
    const spec = orch.getRegisteredChannel(id);
    const expr = orch.buildChannelExpr(spec, cfg, { noDiskCache: true });
    assert.ok(expr.length > 0, `Expected expression for ${id}`);
    const hash = orch.getChannelExprHash(spec, expr);
    const sig = orch.getChannelCfgSig(spec, cfg, expr);
    if (spec.probeHashKey) probe[spec.probeHashKey] = hash;
    if (spec.fields.scriptField) entry[spec.fields.scriptField] = `script-${id}`;
    if (spec.fields.mountedField) entry[spec.fields.mountedField] = true;
    if (spec.fields.sigField) entry[spec.fields.sigField] = sig;
    if (spec.fields.scriptSigField) entry[spec.fields.scriptSigField] = sig;
  }

  // Also ensure hostI18n (off) isn't triggering heal
  entry.hostI18nMounted = true;
  entry.hostI18nScriptId = 'script-hostI18n';
  const hiSpec = orch.getRegisteredChannel('hostI18n');
  const hiExpr = orch.buildChannelExpr(hiSpec, cfg, { noDiskCache: true });
  probe.hasHostI18n = true;
  probe.hostI18nMode = 'off';
  probe.hostI18nCodeHash = extractTargetCodeHash(hiExpr);
  entry.lastHostI18nSig = orch.getChannelCfgSig(hiSpec, cfg, hiExpr);
  entry.lastHostI18nScriptSig = entry.lastHostI18nSig;
  entry.isolatedHostI18nPaused = true;

  const plan = planChannelsForHeal(orch, entry, cfg, probe, Date.now());
  for (const id of FORMERLY_MISMATCHED_IDS) {
    const item = plan.items.find((it) => it.spec.id === id);
    assert.ok(item, `Plan must include ${id}`);
    assert.equal(item.hashMismatch, false, `Healthy ${id} must report hashMismatch=false`);
    assert.equal(item.needsHeal, false, `Healthy ${id} must report needsHeal=false`);
  }

  // Two forced verify passes: 0 secondary channel evals and healthyStreak grows 1 -> 2 -> 3
  await daemon.verifyAndHealEntry(entry, true);
  assert.equal(entry.healthyStreak, 2, 'First healthy pass must increment healthyStreak to 2');
  await daemon.verifyAndHealEntry(entry, true);
  assert.equal(entry.healthyStreak, 3, 'Second healthy pass must increment healthyStreak to 3');
  assert.equal(
    entryEvalCalls.filter((e) => e !== PAGE_HEALTH_PROBE_EXPRESSION).length,
    0,
    'Healthy window must trigger 0 secondary channel re-evaluations'
  );
});

test('3. Ring 2: Ch10 mascot (and Ch15/Ch12) reuse branches do NOT unconditionally call window.__agPrism.sync()', () => {
  // 3a) Ch10 mascot: fresh mount calls sync() once; reused:true calls sync() 0 times
  let prismSyncCalls = 0;
  const ch10Expr = cdp.buildMascotChannelExpression({ ...cdp.DEFAULT_CONFIG, mascot: 'crab' }, { noDiskCache: true });
  const expectedMascotHash = extractTargetCodeHash(ch10Expr);

  const { sandbox, ctx, cleanup } = makeHostVmSandbox({
    __agPrism: {
      getState: () => ({ cfg: { ...cdp.DEFAULT_CONFIG, mascot: 'crab' } }),
      sync() { prismSyncCalls += 1; },
    },
  });
  try {
    const r1 = vm.runInContext(ch10Expr, ctx, { filename: 'mascot-mount.js' });
    assert.equal(r1.ok, true);
    assert.equal(r1.codeHash, expectedMascotHash);
    assert.equal(sandbox.__agDualMascotRig.__prismCodeHash, expectedMascotHash);
    const callsAfterMount = prismSyncCalls;
    assert.equal(callsAfterMount, 1, 'Initial mascot mount should sync host once');

    const r2 = vm.runInContext(ch10Expr, ctx, { filename: 'mascot-reuse.js' });
    assert.equal(r2.ok, true);
    assert.equal(r2.reused, true);
    assert.equal(r2.codeHash, expectedMascotHash);
    assert.equal(prismSyncCalls, callsAfterMount, 'Mascot reuse branch MUST NOT invoke window.__agPrism.sync()');
  } finally {
    cleanup();
  }

  // 3b) Ch15 workbenchEnhancer reuse does not fall back to window.__agPrism.sync()
  let enhPrismSync = 0;
  let enhDedicatedSync = 0;
  const ch15Expr = cdp.buildWorkbenchEnhancerChannelExpression(ALL_ENABLED_CFG, { noDiskCache: true });
  const ch15Hash = extractTargetCodeHash(ch15Expr);
  const env15 = makeHostVmSandbox({
    __agPrismHostEnhancer: { __prismCodeHash: ch15Hash },
    __agPrism: {
      getState: () => ({ cfg: { ...ALL_ENABLED_CFG } }),
      sync() { enhPrismSync += 1; },
      syncHostEnhancer() { enhDedicatedSync += 1; },
    },
  });
  try {
    const res15 = vm.runInContext(ch15Expr, env15.ctx);
    assert.equal(res15.ok, true);
    assert.equal(res15.reused, true);
    assert.equal(enhPrismSync, 0, 'workbenchEnhancer reuse must never call window.__agPrism.sync()');
    assert.equal(enhDedicatedSync, 1);
  } finally {
    env15.cleanup();
  }
});

test('4. Ring 3A: dock-shell.js sync(sameCfg) triggers 0 clearNode(main) rebuilds and preserves editing input focus & value', () => {
  const { doc, sandbox, ctx, cleanup } = makeHostVmSandbox({
    __agPrismDockCall(raw) {
      const req = JSON.parse(raw);
      if (req.action === 'llm-state') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, profiles: [], bindings: {} });
      } else if (req.action === 'host-bridge-probe') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, probe: { entries: [] } });
      } else if (req.action === 'modules-catalog') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, modules: [] });
      } else if (req.action === 'dlc-state') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, installed: [], packs: [] });
      } else {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true });
      }
    },
  });

  try {
    const files = [
      'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
      'dock-tab-appearance.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
      'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
      'dock-host-trigger.js', 'dock-shell.js',
    ];
    for (const f of files) {
      const fp = path.join(VENDOR_DOCK_DIR, f);
      vm.runInContext(fs.readFileSync(fp, 'utf8'), ctx, { filename: fp });
    }

    const dock = sandbox.__agPrismDock;
    const bridges = sandbox.__agPrismDockBridges;
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    const shadow = hostEl.shadowRoot;
    const mainEl = shadow.querySelector('.dock-main');
    assert.ok(mainEl, '.dock-main must exist inside Shadow DOM');

    let mainClearCount = 0;
    const origClearNode = bridges.clearNode;
    bridges.clearNode = (node) => {
      if (node === mainEl) mainClearCount += 1;
      return origClearNode(node);
    };

    // Open AI tab and simulate an active user editing input inside main
    dock.open({ tab: 'ai', skipHydrate: true });
    assert.ok(mainClearCount >= 1, 'Initial open must render into main');
    mainClearCount = 0;

    const editInput = doc.createElement('input');
    editInput.type = 'text';
    editInput.value = 'sk-draft-unsaved-key';
    mainEl.appendChild(editInput);
    shadow.activeElement = editInput;
    mainEl.scrollTop = 180;

    // 1) Repeated sync(sameCfg) with new object refs, alias keys, and __* metadata -> 0 clearNode(main)!
    const curCfg = dock.getState().config;
    for (let i = 0; i < 5; i += 1) {
      dock.sync({
        ...curCfg,
        lang: curCfg.language,
        features: { ...(curCfg.features || {}) },
        __fromFile: true,
        __ackEpoch: i + 1,
      });
    }
    assert.equal(mainClearCount, 0, 'Repeated sync(sameCfg) must call clearNode(main) 0 times');
    assert.equal(shadow.activeElement, editInput, 'Active editing input focus must survive repeated sync(sameCfg)');
    assert.equal(editInput.value, 'sk-draft-unsaved-key', 'Editing input value must survive repeated sync(sameCfg)');
    assert.equal(editInput.parentNode, mainEl, 'Editing input DOM node must not be detached/rebuilt');
    assert.equal(mainEl.scrollTop, 180, 'Scroll position must survive repeated sync(sameCfg)');

    // 2) Partial config change on an unrelated key (palette) while editing -> 0 clearNode(main)!
    dock.sync({ ...curCfg, palette: 'warm' });
    assert.equal(mainClearCount, 0, 'Unrelated key sync must NOT clearNode(main) while on AI tab');
    assert.equal(shadow.activeElement, editInput);
    assert.equal(editInput.value, 'sk-draft-unsaved-key');

    // 3) Partial config change on same tab key (thoughtView) WHILE user is actively typing in input -> 0 clearNode(main)!
    dock.sync({ ...curCfg, palette: 'warm', thoughtView: 'bilingual' });
    assert.equal(mainClearCount, 0, 'Sync while user is actively focused on text input in main must NOT destroy form');
    assert.equal(shadow.activeElement, editInput);
    assert.equal(editInput.value, 'sk-draft-unsaved-key');

    // 4) When user is NOT editing and switches to Appearance, genuine appearance key change (cornerStyle) DOES update main
    shadow.activeElement = null;
    dock.switchTab('appearance');
    mainClearCount = 0;
    const nextMotion = dock.getState().config.motionLevel === 'subtle' ? 'ultra' : 'subtle';
    dock.sync({ ...dock.getState().config, motionLevel: nextMotion });
    assert.ok(mainClearCount >= 1, 'Genuine visible-tab config change without active input focus must update main');
    assert.equal(dock.getState().config.motionLevel, nextMotion);

    // 5) Immediately syncing same Appearance config again -> 0 clearNode(main)!
    mainClearCount = 0;
    dock.sync({ ...dock.getState().config });
    assert.equal(mainClearCount, 0, 'No-op sync on Appearance tab must call clearNode(main) 0 times');

    dock.destroy();
  } finally {
    cleanup();
  }
});

test('4b. Ring 3A-P1: explicit no-arg dock.sync() (REFRESH_DOCK_AI) refreshes open AI tab while still protecting active form edits and closed state', async () => {
  let llmStateCalls = 0;
  let currentProfiles = [{ id: 'p-1', name: 'Initial Provider', protocol: 'openai', enabled: true, defaultModel: 'gpt-4o' }];

  const { doc, sandbox, ctx, cleanup } = makeHostVmSandbox({
    __agPrismDockCall(raw) {
      const req = JSON.parse(raw);
      if (req.action === 'llm-state') {
        llmStateCalls += 1;
        sandbox.__agPrismDockResolve?.(req.id, {
          ok: true,
          profiles: currentProfiles.map((p) => ({ ...p })),
          bindings: {},
        });
      } else if (req.action === 'host-bridge-probe') {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true, probe: { entries: [] } });
      } else {
        sandbox.__agPrismDockResolve?.(req.id, { ok: true });
      }
    },
  });

  try {
    const files = [
      'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js',
      'dock-tab-appearance.js', 'dock-tab-ai-profiles.js', 'dock-tab-ai.js',
      'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js',
      'dock-host-trigger.js', 'dock-shell.js',
    ];
    for (const f of files) {
      const fp = path.join(VENDOR_DOCK_DIR, f);
      vm.runInContext(fs.readFileSync(fp, 'utf8'), ctx, { filename: fp });
    }

    const dock = sandbox.__agPrismDock;
    const bridges = sandbox.__agPrismDockBridges;
    const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
    const shadow = hostEl.shadowRoot;
    const mainEl = shadow.querySelector('.dock-main');
    assert.ok(mainEl);

    let mainClearCount = 0;
    const origClearNode = bridges.clearNode;
    bridges.clearNode = (node) => {
      if (node === mainEl) mainClearCount += 1;
      return origClearNode(node);
    };

    // Open AI tab -> initial llm-state load
    dock.open({ tab: 'ai', skipHydrate: true });
    await new Promise((r) => setImmediate(r));
    assert.equal(llmStateCalls, 1, 'Initial open on AI tab loads llm-state once');
    assert.ok(mainEl.textContent.includes('Initial Provider'));

    // 1) Simulate cross-window LLM profile mutation followed by REFRESH_DOCK_AI -> zero-arg dock.sync()
    currentProfiles = [
      ...currentProfiles,
      { id: 'p-2', name: 'CrossWindow Gemini', protocol: 'gemini', enabled: true, defaultModel: 'gemini-2.5-pro' },
    ];
    mainClearCount = 0;
    shadow.activeElement = null;
    assert.equal(dock.sync(), true, 'Explicit no-arg dock.sync() must succeed');
    await new Promise((r) => setImmediate(r));
    assert.ok(mainClearCount >= 1, 'Explicit no-arg dock.sync() on open non-editing AI tab must trigger redraw');
    assert.equal(llmStateCalls, 2, 'Explicit no-arg dock.sync() must re-fetch llm-state on AI tab');
    assert.ok(
      mainEl.textContent.includes('CrossWindow Gemini'),
      'AI tab must reflect newly added LLM profile after REFRESH_DOCK_AI no-arg sync()'
    );

    // 2) Active text input focused inside .dock-main -> zero-arg dock.sync() MUST still protect form!
    const draftInput = doc.createElement('input');
    draftInput.type = 'text';
    draftInput.value = 'sk-unsaved-secret-draft';
    mainEl.appendChild(draftInput);
    shadow.activeElement = draftInput;
    mainClearCount = 0;
    const llmCallsBeforeEditSync = llmStateCalls;
    dock.sync();
    await new Promise((r) => setImmediate(r));
    assert.equal(mainClearCount, 0, 'Zero-arg dock.sync() must NOT wipe main while user is focused on an input');
    assert.equal(llmStateCalls, llmCallsBeforeEditSync, 'Zero-arg dock.sync() during active edit must skip AI tab teardown');
    assert.equal(shadow.activeElement, draftInput);
    assert.equal(draftInput.value, 'sk-unsaved-secret-draft');

    // 3) Passing sameCfg object (periodic/host syncDock path) still produces 0 redraws even when not editing
    shadow.activeElement = null;
    mainClearCount = 0;
    dock.sync({ ...dock.getState().config });
    assert.equal(mainClearCount, 0, 'Object-arg sync(sameCfg) must remain 0-redraw');

    // 4) When Dock is closed, zero-arg dock.sync() must NOT call clearNode(main)
    dock.close({ immediate: true, restoreFocus: false });
    mainClearCount = 0;
    dock.sync();
    assert.equal(mainClearCount, 0, 'Zero-arg dock.sync() while Dock is closed must not clearNode(main)');

    dock.destroy();
  } finally {
    cleanup();
  }
});

test('5. Ring 3B: dock-tab-system-modules.js caches modules-catalog/dlc-state, never flashes loading text on redraw, and diffs silently', async () => {
  const { doc, sandbox, ctx, cleanup } = makeHostVmSandbox();
  try {
    for (const f of [
      'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js',
      'dock-bridges.js', 'dock-store.js', 'dock-ui-kit.js', 'dock-tab-system-modules.js',
    ]) {
      const fp = path.join(VENDOR_DOCK_DIR, f);
      vm.runInContext(fs.readFileSync(fp, 'utf8'), ctx, { filename: fp });
    }

    const bridges = sandbox.__agPrismDockBridges;
    const sysMod = sandbox.__agPrismDockSystemModules;
    const state = { lang: 'zh-CN', activeSubtab: 'modules', config: { language: 'zh-CN', showDownloadableContent: true } };

    let nextCatalog = {
      ok: true,
      modules: [
        { id: 'wallpaper', group: 'standalone', category: 'visual', enabled: true, impactLevel: 'high-gpu', attachedDlcs: [] },
        { id: 'mascot', group: 'standalone', category: 'visual', enabled: true, impactLevel: 'medium', attachedDlcs: [] },
        { id: 'telemetry', group: 'embedded', category: 'tools', enabled: true, impactLevel: 'medium', attachedDlcs: [] },
      ],
    };
    let nextDlc = { ok: true, installed: [], packs: [] };
    let pendingResolvers = [];

    const modCtx = {
      doc,
      win: sandbox,
      lang: 'zh-CN',
      state,
      uiKit: sandbox.__agPrismDockUiKit,
      bridges,
      store: sandbox.__agPrismDockStore,
      el: bridges.createEl(doc),
      t: bridges.createTranslator(state, { doc, win: sandbox }),
      toast() {},
      showHumanError() {},
      patchConfig: () => Promise.resolve({ ok: true }),
      callDock: (action) =>
        new Promise((resolve) => {
          pendingResolvers.push(() => resolve(action === 'modules-catalog' ? nextCatalog : nextDlc));
        }),
    };

    const host = doc.createElement('div');
    // Cold first load: shows loadingModules until RPC resolves
    sysMod.renderModules(host, modCtx);
    assert.equal(host.querySelectorAll('.dock-mod-card').length, 0, 'Cold first render starts without cached cards');
    assert.ok(host.textContent.includes(modCtx.t('dock.sys.loadingModules')), 'Cold first render displays loading placeholder');

    for (const r of pendingResolvers.splice(0)) r();
    await new Promise((r) => setImmediate(r));
    assert.equal(host.querySelectorAll('.dock-mod-card').length, 2, 'First RPC populates 2 module cards');

    // Second render on same state while second RPC is still pending:
    // MUST immediately render cached cards with ZERO flash back to loadingModules!
    sysMod.renderModules(host, modCtx);
    const cardsBeforeSecondResolve = host.querySelectorAll('.dock-mod-card');
    assert.equal(cardsBeforeSecondResolve.length, 2, 'Second render must show cached cards immediately before RPC resolves');
    assert.equal(
      host.textContent.includes(modCtx.t('dock.sys.loadingModules')),
      false,
      'Second render must NEVER flash back to loadingModules text'
    );
    const firstCardRef = cardsBeforeSecondResolve[0];

    // Resolve background RPC with identical payload -> silent diff keeps existing DOM card untouched!
    for (const r of pendingResolvers.splice(0)) r();
    await new Promise((r) => setImmediate(r));
    assert.equal(
      host.querySelectorAll('.dock-mod-card')[0],
      firstCardRef,
      'Identical background RPC response must keep existing card DOM nodes intact (0 rebuild)'
    );

    // Third render where background RPC returns updated enabled state -> updates card silently!
    nextCatalog = {
      ok: true,
      modules: [
        { id: 'wallpaper', group: 'standalone', category: 'visual', enabled: false, impactLevel: 'high-gpu', attachedDlcs: [] },
        { id: 'mascot', group: 'standalone', category: 'visual', enabled: true, impactLevel: 'medium', attachedDlcs: [] },
        { id: 'telemetry', group: 'embedded', category: 'tools', enabled: true, impactLevel: 'medium', attachedDlcs: [] },
      ],
    };
    sysMod.renderModules(host, modCtx);
    for (const r of pendingResolvers.splice(0)) r();
    await new Promise((r) => setImmediate(r));
    const wpSwitch = host.querySelector('[data-module-id="wallpaper"] [role="switch"]');
    assert.equal(wpSwitch?.getAttribute('aria-checked'), 'false', 'Changed background RPC payload must update rendered card state');
  } finally {
    cleanup();
  }
});

test('Ch26 hostPerf persists full chSig via recordTrackableSkipOutcome/broadcast and heals cleanly on motion/perf change', async () => {
  const {
    recordTrackableSkipOutcome,
    healSingleChannelOnEntry,
    runBroadcastConfigRefresh,
  } = await import('../src/daemon/channel-sync-engine.mjs');
  const { getChannelState } = await import('../src/daemon/session-fsm.mjs');

  const baseOff = {
    ...cdp.DEFAULT_CONFIG,
    omniModule: 'off',
    sidebarStudio: 'off',
    hostLocalization: 'off',
    thoughtTranslate: 'off',
    inlineDiff: 'off',
    wallpaper: 'off',
    periodicModelPicker: 'off',
    mascot: 'off',
    homeLayout: 'default',
    telemetryModule: 'off',
    effortSliderModule: 'off',
    workbenchEnhancer: 'off',
    contextMenu: false,
    projectPartitions: 'off',
    sidePanelVerticalTabs: 'off',
    customCss: 'off',
    userBubbleStyle: 'classic',
    permissionIconTone: 'off',
    promptEnhancer: 'off',
    contextGuard: 'off',
    features: { wallpaper: false, mascot: false, ai: false },
  };
  const cfg1 = { ...baseOff, hostPerf: 'on', motionLevel: 'ultra', performanceMode: 'balanced' };
  const cfg2 = { ...baseOff, hostPerf: 'on', motionLevel: 'reduced', performanceMode: 'eco' };

  const daemon = Object.create(PrismDaemon.prototype);
  daemon.rootDir = ROOT;
  daemon.log = () => {};
  let activeCfg = cfg1;
  daemon.cdp = {
    ...cdp,
    readConfig: () => ({ ...activeCfg }),
    buildConfigRefreshExpression: () => '(() => ({ ok: true }))()',
  };
  daemon.codeHash = 'ch1-hp-hash';
  daemon.injectExpr = '/* ch1 */';
  const orch = daemon.channelOrchestrator;
  const spec = orch.getRegisteredChannel('hostPerf');
  try {
    // Backward compat: recordTrackableSkipOutcome still accepts string hash
    const legacyEntry = { channelStates: Object.create(null) };
    ensureEntryFsm(legacyEntry);
    await recordTrackableSkipOutcome(orch, legacyEntry, spec, { ok: true }, 'legacy-hash');
    assert.equal(legacyEntry.lastHostPerfSig, 'legacy-hash');
    assert.equal(getChannelState(legacyEntry, 'hostPerf').codeHash, 'legacy-hash');

    // Object form { codeHash, sig } persists full chSig on sigField while keeping codeHash in FSM state
    const expr1 = orch.ensureChannelExpr(spec, cfg1);
    const hash1 = orch.getChannelExprHash(spec, expr1);
    const sig1 = orch.getChannelCfgSig(spec, cfg1, expr1);
    assert.notEqual(sig1, hash1, 'hostPerf chSig includes live motion/perf flags beyond static codeHash');

    const entry = {
      wsUrl: 'ws://127.0.0.1:9999/devtools/page/hp-1',
      pageId: 'hp-1',
      url: 'vscode-file://vscode-app/index.html',
      title: 'Antigravity',
      targetType: 'page',
      targetAttached: true,
      session: {
        closed: false,
        close() { this.closed = true; },
        async send() { return { identifier: 'hp-script-2' }; },
        async evaluate() { return { ok: true }; },
      },
      mainFrameId: 'MAIN_F',
      hasFrameTree: true,
      contextFrames: new Map([[1, { frameId: 'MAIN_F', isDefault: true, type: 'default' }]]),
      sidebarDocument: 1,
      sidebarHostVerified: true,
      sidebarHostContextId: 1,
      lastVerifyAt: 0,
      healthyStreak: 1,
      verifyDirty: false,
      lastVerifiedCodeHash: daemon.codeHash,
      fsmState: ENTRY_FSM_STATES.HEALTHY_BACKOFF,
      channelStates: Object.create(null),
      scriptId: 'ch1-s1',
    };
    ensureEntryFsm(entry);
    daemon.sessions = new Map([[entry.wsUrl, entry]]);

    await runBroadcastConfigRefresh(orch, cfg1, 1);
    assert.equal(entry.lastHostPerfSig, sig1, 'Broadcast refresh must persist full chSig on entry.lastHostPerfSig');
    assert.equal(entry.lastHostPerfScriptSig, sig1);
    assert.equal(getChannelState(entry, 'hostPerf').codeHash, hash1);

    const healthyProbe = {
      ready: true,
      isHostDom: true,
      href: 'vscode-file://vscode-app/index.html',
      prismAttr: cdp.PLUGIN_VERSION,
      hasPrism: true,
      hasHostPerf: true,
    hasProjectGit: true,
      hostPerfCodeHash: hash1,
      codeHash: daemon.codeHash,
    };
    const planClean = planChannelsForHeal(orch, entry, cfg1, healthyProbe);
    const hpClean = planClean.items.find((x) => x.spec.id === 'hostPerf');
    assert.equal(hpClean.needsHeal, false, 'Healthy hostPerf with matching full chSig must trigger 0 false-positive heals');

    // Switch motion/perf config -> sigStale + scriptStale trigger heal and re-persist sig2
    activeCfg = cfg2;
    const expr2 = orch.buildChannelExpr(spec, cfg2);
    const sig2 = orch.getChannelCfgSig(spec, cfg2, expr2);
    assert.notEqual(sig2, sig1);

    const planStale = planChannelsForHeal(orch, entry, cfg2, healthyProbe);
    const hpStale = planStale.items.find((x) => x.spec.id === 'hostPerf');
    assert.equal(hpStale.needsHeal, true, 'Changed motionLevel/performanceMode must mark hostPerf stale for heal');

    await healSingleChannelOnEntry(orch, entry, spec, cfg2, healthyProbe);
    assert.equal(entry.lastHostPerfSig, sig2, 'healSingleChannelOnEntry must persist updated full chSig');
    assert.equal(entry.lastHostPerfScriptSig, sig2, 'healSingleChannelOnEntry must replace new-doc script sig');
  } finally {
    try { await daemon.channelServices?.disposeAll?.(); } catch {}
  }
});
