import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { handleThemeAssetBinding, resolveThemeAssetPayload } from '../src/daemon/theme-asset-rpc.mjs';
import { resolveVerifiedDevRepoFromMeta } from '../src/daemon/repo-update-coordinator.mjs';
import { getDlcState, getThemeManifest } from '../src/dlc/dlc-manager.mjs';
import { createWorkbenchServer } from '../workbench/server.cjs';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const cdp = require('../cdp.js');
const ch30 = require('../src/channels/builders-ch30.cjs');
const ROOT = path.resolve(import.meta.dirname, '..');
const BOREALIS_SRC_DIR = process.env.PRISM_BOREALIS_SRC_DIR || path.resolve(ROOT, '../../prism-borealis-console/prism-dlc');
const HAS_BOREALIS_SRC = fs.existsSync(path.join(BOREALIS_SRC_DIR, 'borealis-client.js'));
if (process.env.PRISM_BOREALIS_SRC_DIR) {
  assert.ok(HAS_BOREALIS_SRC, 'PRISM_BOREALIS_SRC_DIR must point to the Borealis prism-dlc sources');
}
const borealisSourceOnly = { skip: HAS_BOREALIS_SRC ? false : 'external Borealis sources not present' };
const borealisDevBuild = { rootDir: ROOT, noCache: true, forceDevLocal: true };
const borealisDevAsset = { rootDir: ROOT, dlcOpts: { forceDevLocal: true } };
const bPath = (rel) => (rel === 'borealis-asset-bridge.js' ? path.join(ROOT, 'src/runtime/theme-asset-bridge.js') : path.join(BOREALIS_SRC_DIR, ...rel.split('/')));

function writePack(dlcDir, id, cssText, { extraFiles = {}, tamperCss = false } = {}) {
  const packDir = path.join(dlcDir, id);
  fs.mkdirSync(packDir, { recursive: true });
  const files = { 'theme.css': Buffer.from(cssText, 'utf8'), ...extraFiles };
  for (const [rel, value] of Object.entries(files)) {
    const absolute = path.join(packDir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(absolute), { recursive: true });
    fs.writeFileSync(absolute, value);
  }
  const digests = Object.fromEntries(Object.entries(files).map(([rel, value]) => [
    rel,
    crypto.createHash('sha256').update(value).digest('hex'),
  ]));
  const manifest = {
    id,
    name: 'Test Theme',
    kind: 'theme',
    version: '1.0.0',
    minPrismVersion: '1.0.9',
    license: 'MIT',
    entry: 'theme.css',
    integrity: { algorithm: 'sha256', files: digests },
  };
  fs.writeFileSync(path.join(packDir, 'dlc.manifest.json'), JSON.stringify(manifest), 'utf8');
  if (tamperCss) fs.appendFileSync(path.join(packDir, 'theme.css'), '\nhtml{color:red}');
  return { packDir, manifest };
}

function createFakeDocument() {
  const elements = new Set();
  class FakeElement {
    constructor(tagName = 'div') {
      this.tagName = tagName;
      this.id = '';
      this.textContent = '';
      this.children = [];
      this.parentNode = null;
      this._attributes = new Map();
      this.classList = { contains: (name) => name === 'theme-standalone' };
    }
    get attributes() {
      return [...this._attributes].map(([name, value]) => ({ name, value }));
    }
    setAttribute(name, value) { this._attributes.set(name, String(value)); }
    getAttribute(name) { return this._attributes.get(name) ?? null; }
    removeAttribute(name) { this._attributes.delete(name); }
    appendChild(child) { child.parentNode = this; this.children.push(child); elements.add(child); return child; }
    remove() {
      if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((item) => item !== this);
      elements.delete(this);
    }
  }
  const html = new FakeElement('html');
  const head = new FakeElement('head');
  const body = new FakeElement('body');
  const document = {
    title: 'Antigravity',
    readyState: 'complete',
    documentElement: html,
    head,
    body,
    createElement: (tagName) => new FakeElement(tagName),
    getElementById: (id) => [...elements].find((element) => element.id === id) || null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
  };
  return { document, html, elements };
}

function runExpression(expression, { assetCall = null } = {}) {
  const { document, html, elements } = createFakeDocument();
  const revoked = [];
  const root = {
    document,
    location: { href: 'file:///C:/Antigravity/index.html' },
    addEventListener() {},
    removeEventListener() {},
    cancelAnimationFrame() {},
    URL: {
      createObjectURL: () => 'blob:theme-asset-1',
      revokeObjectURL: (value) => revoked.push(value),
    },
    __agPrismThemeAssetCall: assetCall,
  };
  root.window = root;
  root.self = root;
  root.top = root;
  const context = {
    window: root,
    globalThis: root,
    document,
    URL: root.URL,
    URLSearchParams,
    Blob,
    atob,
    setTimeout,
    clearTimeout,
    fetch: async () => { throw new Error('unexpected_fetch'); },
    console,
  };
  const result = vm.runInNewContext(expression, context);
  return { result, root, html, elements, revoked, document, context };
}

test('Classic keeps the registered Ch30 themePack at zero bytes', () => {
  const spec = cdp.findChannel('themePack');
  assert.equal(spec.channelNumber, 30);
  assert.equal(spec.order, 300);
  assert.deepEqual(spec.configKeys, ['themeId', 'borealisHomePreset', 'themeOverride', 'language', 'motionLevel', 'performanceMode']);
  assert.equal(ch30.shouldEnableThemePack({ themeId: 'classic' }), false);
  assert.equal(ch30.buildThemePackChannel({ themeId: 'classic' }), '');
  const report = cdp.getChannelBudgetReport({ ...cdp.DEFAULT_CONFIG, themeId: 'classic' }, { noDiskCache: true });
  const themeRow = report.channels.find((row) => row.id === 'themePack');
  assert.equal(themeRow.enabled, false);
  assert.equal(themeRow.bytes, 0);

  assert.equal(ch30.shouldEnableThemePack({ themeId: 'borealis' }), true);
});

test('Borealis Ch30 build injects its stylesheet within the channel budget', borealisSourceOnly, () => {
  const spec = cdp.findChannel('themePack');
  const config = { ...cdp.DEFAULT_CONFIG, themeId: 'borealis', borealisHomePreset: 'porcelain' };
  const expression = ch30.buildThemePackChannel(config, borealisDevBuild);
  assert.ok(expression);
  assert.ok(Buffer.byteLength(expression, 'utf8') <= spec.budgetBytes);
  const runtime = runExpression(expression);
  try {
    const styleEl = runtime.document.getElementById('ag-prism-theme-pack-css');
    assert.ok(styleEl, 'Ch30 runtime must inject #ag-prism-theme-pack-css');
    assert.match(styleEl.textContent, /data-ag-borealis-preset/);
  } finally {
    runtime.root.__agPrismThemePack?.destroy?.();
  }
});

test('Borealis mounts its preset, loads assets through the binding, and removes styles, globals, and blob URLs', borealisSourceOnly, async () => {
  const requests = [];
  const expression = ch30.buildThemePackChannel({
    ...cdp.DEFAULT_CONFIG,
    themeId: 'borealis',
    borealisHomePreset: 'porcelain',
  }, borealisDevBuild);
  const runtime = runExpression(expression, {
    assetCall(raw) {
      const request = JSON.parse(raw);
      requests.push(request);
      runtime.root.__agPrismThemeAssetResolve(request.reqId, {
        ok: true,
        mimeType: 'image/png',
        base64: Buffer.from('asset').toString('base64'),
      });
    },
  });
  assert.equal(runtime.result.status, 'mounted');
  assert.equal(runtime.html.getAttribute('data-ag-theme-id'), 'borealis');
  assert.equal(runtime.html.getAttribute('data-ag-borealis-preset'), 'porcelain');
  assert.ok(runtime.document.getElementById('ag-prism-theme-pack-css'));
  assert.ok(runtime.root.__agPrismBorealisOrbEngine);
  assert.equal(typeof runtime.root.__agPrismBorealisOrbEngine.createBorealisOrbHost, 'function');
  assert.ok(runtime.root.__agPrismBorealisProps3DEngine);
  assert.equal(typeof runtime.root.__agPrismBorealisProps3DEngine.createProps3DStage, 'function');
  assert.ok(runtime.root.__agPrismBorealisKitEngine);
  assert.equal(typeof runtime.root.__agPrismBorealisKitEngine.createBorealisBrandMark, 'function');
  assert.equal(typeof runtime.root.__agPrismBorealisKitEngine.SidebarStatusEngine, 'function');
  assert.equal(typeof runtime.root.__agPrismBorealisKitEngine.runThemeCircularReveal, 'function');
  assert.ok(runtime.root.__agPrismBorealisFluidEngine);
  assert.equal(typeof runtime.root.__agPrismBorealisFluidEngine.createFluidBackdrop, 'function');
  assert.equal(typeof runtime.root.__agPrismBorealisFluidEngine.createHomeV4StatsPopovers, 'function');
  assert.equal(typeof runtime.root.__agPrismBorealisFluidEngine.createThinkingTheater, 'function');
  await runtime.root.__agPrismBorealisAssetBridge.loadAssetObjectUrl('sticker_banana.png');
  assert.equal(requests[0].themeId, 'borealis');
  assert.equal(requests[0].assetPath, 'sticker_banana.png');
  vm.runInNewContext(ch30.THEME_PACK_REMOVE_EXPRESSION, runtime.context);
  assert.equal(runtime.document.getElementById('ag-prism-theme-pack-css'), null);
  assert.equal(runtime.html.getAttribute('data-ag-theme-id'), null);
  assert.equal(runtime.html.getAttribute('data-ag-borealis-preset'), null);
  assert.equal(runtime.root.__agPrismThemePack, undefined);
  assert.equal(runtime.root.__agPrismBorealisAssetBridge, undefined);
  assert.equal(runtime.root.__agPrismBorealisOrbEngine, undefined);
  assert.equal(runtime.root.__agPrismBorealisProps3DEngine, undefined);
  assert.equal(runtime.root.__agPrismBorealisKitEngine, undefined);
  assert.equal(runtime.root.__agPrismBorealisFluidEngine, undefined);
  assert.deepEqual(runtime.revoked, ['blob:theme-asset-1']);
});

test('external theme CSS is integrity checked, static only, and local asset URLs are routed through the asset bridge', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-theme-pack-'));
  const dlcDir = path.join(tempDir, 'dlc');
  fs.mkdirSync(dlcDir);
  try {
    const image = Buffer.from('webp-static-asset');
    const valid = writePack(dlcDir, 'sample-theme', 'html { background-image: url("assets/tile.webp"); }', {
      extraFiles: { 'assets/tile.webp': image },
    });
    const cfg = { ...cdp.DEFAULT_CONFIG, themeId: 'sample-theme' };
    const expression = ch30.buildThemePackChannel(cfg, { rootDir: ROOT, dlcDir, noCache: true });
    assert.ok(expression);
    assert.match(expression, /ag-prism-theme-pack-css/);
    assert.match(expression, /loadAssetObjectUrl/);
    assert.match(expression, /__AG_THEME_ASSET_0__/);
    assert.doesNotMatch(expression, /sample-theme-pack-executable/);

    const manifest = JSON.parse(fs.readFileSync(path.join(valid.packDir, 'dlc.manifest.json'), 'utf8'));
    manifest.integrity.files['theme.css'] = '0'.repeat(64);
    fs.writeFileSync(path.join(valid.packDir, 'dlc.manifest.json'), JSON.stringify(manifest));
    assert.equal(ch30.buildThemePackChannel(cfg, { rootDir: ROOT, dlcDir, noCache: true }), '');

    for (const css of [
      'html:has(body) { color: red; }',
      'html { color: red; } /* snowman: \u2603 */',
      'html { background: url(http://example.invalid/theme.png); }',
      '@import url(https://example.invalid/theme.css);',
    ]) {
      writePack(dlcDir, 'sample-theme', css);
      assert.equal(ch30.buildThemePackChannel(cfg, { rootDir: ROOT, dlcDir, noCache: true }), '');
    }
    writePack(dlcDir, 'sample-theme', 'html { color: red; }', {
      extraFiles: { 'theme-client.js': Buffer.from('window.sampleThemeExecuted=true;') },
    });
    assert.equal(ch30.buildThemePackChannel(cfg, { rootDir: ROOT, dlcDir, noCache: true }), '');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
    ch30.clearThemePackMemCache();
  }
});

test('Borealis asset RPC resolves the private sticker', borealisSourceOnly, () => {
  const sticker = resolveThemeAssetPayload({ themeId: 'borealis', assetPath: 'sticker_banana.png', ...borealisDevAsset });
  assert.equal(sticker.ok, true);
  assert.equal(sticker.mimeType, 'image/png');
  assert.ok(sticker.base64.length > 100);
});

test('theme asset RPC resolves verified DLC blobs and rejects unsafe paths, extensions, size, context, and Classic', async () => {
  assert.equal(resolveThemeAssetPayload({ themeId: 'classic', assetPath: 'sticker_banana.png', rootDir: ROOT }).ok, false);
  assert.equal(resolveThemeAssetPayload({ themeId: 'borealis', assetPath: '../package.json', rootDir: ROOT }).ok, false);
  assert.equal(resolveThemeAssetPayload({ themeId: 'borealis', assetPath: 'client.js', rootDir: ROOT }).ok, false);
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-theme-asset-'));
  const dlcDir = path.join(tempDir, 'dlc');
  const rootDir = path.join(tempDir, 'repo');
  fs.mkdirSync(dlcDir);
  fs.mkdirSync(path.join(rootDir, 'vendor', 'borealis', 'assets'), { recursive: true });
  try {
    const externalBytes = Buffer.from('verified external image');
    writePack(dlcDir, 'external-theme', 'html { color: #333; }', {
      extraFiles: { 'assets/mark.png': externalBytes },
    });
    const external = resolveThemeAssetPayload({
      themeId: 'external-theme',
      assetPath: 'assets/mark.png',
      dlcOpts: { dlcDir },
      rootDir,
    });
    assert.equal(external.ok, true);
    assert.equal(Buffer.from(external.base64, 'base64').toString(), externalBytes.toString());

    fs.writeFileSync(path.join(rootDir, 'vendor', 'borealis', 'assets', 'large.webp'), Buffer.alloc(8 * 1024 * 1024 + 1));
    assert.equal(resolveThemeAssetPayload({ themeId: 'borealis', assetPath: 'large.webp', rootDir, dlcOpts: { dlcDir, standaloneDirs: [] } }).error, 'asset_unavailable');
    fs.mkdirSync(path.join(rootDir, '.git'));
    assert.equal(resolveThemeAssetPayload({ themeId: 'borealis', assetPath: 'large.webp', rootDir, dlcOpts: { dlcDir, standaloneDirs: [] } }).error, 'asset_unavailable');
    assert.equal(resolveThemeAssetPayload({ themeId: 'borealis', assetPath: 'large.webp', rootDir, dlcOpts: { dlcDir, forceDevLocal: true } }).error, 'asset_too_large');

    const calls = [];
    const context = { isDefault: true, type: 'default', frameId: 'main' };
    const entry = {
      sidebarDocument: 4,
      contextFrames: new Map([[7, context]]),
      session: { closed: false },
    };
    const rpc = { channelOrchestrator: { _rootDir: ROOT, _deps: { dlcOpts: { dlcDir } } } };
    const helpers = {
      isTrustedHostContext: (_entry, _ctx, _doc, options) => {
        calls.push(options);
        return options.expectedContext === context && options.requireTrackedFrames === true;
      },
      sendFireAndForgetEval: async (_session, expression) => calls.push(expression),
    };
    const result = await handleThemeAssetBinding(
      rpc,
      entry,
      JSON.stringify({ reqId: 17, themeId: 'external-theme', assetPath: 'assets/mark.png' }),
      7,
      helpers,
    );
    assert.equal(result.ok, true);
    assert.ok(calls.some((item) => typeof item === 'string' && item.includes('__agPrismThemeAssetResolve?.(17')));
    const blocked = await handleThemeAssetBinding(
      rpc,
      entry,
      JSON.stringify({ reqId: 18, themeId: 'classic', assetPath: 'sticker_banana.png' }),
      7,
      helpers,
    );
    assert.equal(blocked.error, 'invalid_theme_id');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('Borealis is a builtin theme and all dock v3 locales expose its labels and presets', () => {
  const first = getThemeManifest('borealis');
  assert.deepEqual(first.capabilities, {
    palette: false,
    lightPreset: false,
    darkAura: false,
    accentTone: false,
    cornerStyle: false,
    logoInk: true,
    supportsWallpaper: false,
    supportsMascot: false,
  });
  const { OFFICIAL_THEME_PACK_META } = require('../src/channels/theme-pack-reader.cjs');
  assert.equal(OFFICIAL_THEME_PACK_META['theme-borealis'].capabilities.supportsWallpaper, false);
  assert.equal(OFFICIAL_THEME_PACK_META['theme-borealis'].capabilities.supportsMascot, false);
  first.capabilities.logoInk = false;
  assert.equal(getThemeManifest('borealis').capabilities.logoInk, true);
  const appearance = fs.readFileSync(path.join(ROOT, 'vendor/prism-dock/dock-tab-appearance.js'), 'utf8');
  const themesTab = fs.readFileSync(path.join(ROOT, 'vendor/prism-dock/dock-tab-themes.js'), 'utf8');
  assert.match(themesTab, /id:'borealis',value:'borealis'/);
  assert.match(themesTab, /supportsMascot:(?:false|!1)/);
  assert.match(themesTab, /borealisHomePreset/);
  assert.match(appearance, /palette:(?:false|!1),lightPreset:(?:false|!1),darkAura:(?:false|!1),accentTone:(?:false|!1),cornerStyle:(?:false|!1),supportsWallpaper:(?:false|!1),supportsMascot:(?:false|!1)/);
  const required = [
    'appThemeBorealis',
    'appBorealisHomePreset',
    'ao.borealisTerracotta',
    'ao.borealisPorcelain',
    'ao.borealisLilacMint',
    'ao.borealisDeepNight',
    'tabThemes',
    'themesExtHint',
    'masUnsupportedTitle',
    'masUnsupportedDesc',
    'modThemeUnsupported',
  ];
  for (const file of ['dock-i18n-v3-cjk.js', 'dock-i18n-v3-latin.js']) {
    const source = fs.readFileSync(path.join(ROOT, 'vendor/prism-dock', file), 'utf8');
    for (const key of required) assert.ok(source.includes(key), `${file} missing ${key}`);
  }
  const latin = fs.readFileSync(path.join(ROOT, 'vendor/prism-dock/dock-i18n-v3-latin.js'), 'utf8');
  assert.doesNotMatch(latin, /[\u4e00-\u9fff]/);
});

test('offline Workbench injects Ch30 and serves Borealis assets', borealisSourceOnly, async (t) => {
  const previous = process.env.PRISM_LOCAL_DLC_DEV;
  process.env.PRISM_LOCAL_DLC_DEV = '1';
  t.after(() => {
    if (previous === undefined) delete process.env.PRISM_LOCAL_DLC_DEV;
    else process.env.PRISM_LOCAL_DLC_DEV = previous;
  });
  const server = createWorkbenchServer({ watch: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    const base = `http://127.0.0.1:${address.port}`;
    const bundle = await fetch(`${base}/api/prism-inject.js?themeId=borealis&borealisHomePreset=porcelain`);
    assert.equal(bundle.status, 200);
    const expression = await bundle.text();
    assert.match(expression, /porcelain/);
    const runtime = runExpression(expression);
    try {
      const styleEl = runtime.document.getElementById('ag-prism-theme-pack-css');
      assert.ok(styleEl, 'Workbench Ch30 bundle must inject #ag-prism-theme-pack-css');
      assert.match(styleEl.textContent, /data-ag-borealis-preset/);
    } finally {
      runtime.root.__agPrismThemePack?.destroy?.();
    }

    const asset = await fetch(`${base}/api/theme-asset?themeId=borealis&path=velvet_micro_pile_2k.webp`);
    assert.equal(asset.status, 200);
    assert.equal(asset.headers.get('content-type'), 'image/webp');
    assert.ok(Number(asset.headers.get('content-length')) > 100);

  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('offline Workbench bounds the theme asset route to its configured directory', async () => {
  const server = createWorkbenchServer({ watch: false });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const invalid = await fetch(`${base}/api/theme-asset?themeId=classic&path=preview.webp`);
    assert.equal(invalid.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('asset bridge deduplicates concurrent requests and revokes all ObjectURLs cleanly across destroy/revokeAll', async () => {
  const bridgeSrc = fs.readFileSync(path.join(ROOT, 'src/runtime/theme-asset-bridge.js'), 'utf8');
  let urlSeq = 0;
  const created = new Set();
  const revoked = new Set();
  const requests = [];
  const win = {
    __agPrismThemeAssetCall(raw) {
      requests.push(JSON.parse(raw));
    },
  };
  const ctx = vm.createContext({
    window: win,
    globalThis: win,
    Blob: class FakeBlob { constructor(parts, opts) { this.parts = parts; this.type = opts?.type || ''; } },
    URL: {
      createObjectURL() { const u = `blob:test-${++urlSeq}`; created.add(u); return u; },
      revokeObjectURL(u) { revoked.add(u); },
    },
    URLSearchParams,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    setTimeout,
    clearTimeout,
  });
  ctx.globalThis = win;
  vm.runInContext(bridgeSrc, ctx);

  const bridge = win.__agPrismBorealisAssetBridge;
  const p1 = bridge.loadAssetObjectUrl('velvet_micro_pile_2k.webp', 'borealis');
  const p2 = bridge.loadAssetObjectUrl('velvet_micro_pile_2k.webp', 'borealis');
  assert.equal(requests.length, 1);
  win.__agPrismThemeAssetResolve(requests[0].reqId, {
    ok: true,
    mimeType: 'image/webp',
    base64: Buffer.from('pile').toString('base64'),
  });
  const [u1, u2] = await Promise.all([p1, p2]);
  assert.equal(u1, u2);
  assert.equal(created.size, 1);

  const p3 = bridge.loadAssetObjectUrl('velvet_micro_normal_2k.webp', 'borealis');
  assert.equal(requests.length, 2);
  bridge.revokeAll();
  await assert.rejects(p3, /theme_asset_cancelled/);
  win.__agPrismThemeAssetResolve(requests[1].reqId, {
    ok: true,
    mimeType: 'image/webp',
    base64: Buffer.from('normal').toString('base64'),
  });
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual([...revoked], [...created]);
  bridge.destroy();
});

test('themePack computeSpecCfgSig and planChannelsForHeal detect borealisHomePreset changes live', async () => {
  const { computeSpecCfgSig, CHANNEL_STATIC_SPECS } = await import('../src/daemon/channel-coordinator.mjs');
  const { planChannelsForHeal } = await import('../src/daemon/session-heal-channels.mjs');
  const spec = CHANNEL_STATIC_SPECS.find((s) => s.id === 'themePack');
  assert.ok(spec);

  const cfgA = { themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'dark', language: 'zh-CN', motionLevel: 'ultra', performanceMode: false };
  const cfgB = { ...cfgA, borealisHomePreset: 'deep_night' };
  const sigA = computeSpecCfgSig(spec, cfgA, 'same-expr-hash');
  const sigB = computeSpecCfgSig(spec, cfgB, 'same-expr-hash');
  assert.notEqual(sigA, sigB);
  assert.ok(sigB.includes('deep_night'));

  const exprB = '/*__PRISM_HASH__:same-expr-hash*/void 0';
  const mockOrch = {
    isChannelEnabled: () => true,
    hasChannelFile: () => true,
    getChannelExpr: () => exprB,
    buildChannelExpr: () => exprB,
    getChannelExprHash: () => 'same-expr-hash',
    getChannelCfgSig: (s, c) => computeSpecCfgSig(s, c, 'same-expr-hash'),
    isChannelEligible: () => true,
    getCdp: () => ({}),
  };
  const entry = {
    themePackMounted: true,
    themePackScriptId: 'script-1',
    lastThemePackSig: sigA,
    lastThemePackScriptSig: sigA,
    channelStates: Object.create(null),
  };
  const probe = {
    ready: true,
    isHostDom: true,
    hasThemePack: true,
    themePackCodeHash: 'same-expr-hash',
  };
  const plan = planChannelsForHeal(mockOrch, entry, cfgB, probe);
  const item = plan.items.find((x) => x.spec.id === 'themePack');
  assert.ok(item);
  assert.equal(item.needsHeal, true);
});

test('asset bridge hot-reload revokeAll and destroy allow new instance asset loads to succeed cleanly', async () => {
  const bridgeSrc = fs.readFileSync(path.join(ROOT, 'src/runtime/theme-asset-bridge.js'), 'utf8');
  let urlSeq = 0;
  const activeUrls = new Set();
  const revokedUrls = new Set();
  const requests = [];
  const win = {
    __agPrismThemeAssetCall(raw) {
      requests.push(JSON.parse(raw));
    },
  };
  const ctx = vm.createContext({
    window: win,
    globalThis: win,
    Blob: class FakeBlob { constructor(parts, opts) { this.parts = parts; this.type = opts?.type || ''; } },
    URL: {
      createObjectURL() { const u = `blob:reload-${++urlSeq}`; activeUrls.add(u); return u; },
      revokeObjectURL(u) { activeUrls.delete(u); revokedUrls.add(u); },
    },
    URLSearchParams,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    setTimeout,
    clearTimeout,
  });
  ctx.globalThis = win;
  vm.runInContext(bridgeSrc, ctx);

  const b1 = win.__agPrismBorealisAssetBridge;
  const oldReq = b1.loadAssetObjectUrl('velvet_micro_pile_2k.webp', 'borealis');
  assert.equal(requests.length, 1);

  // Simulate outgoing instance calling revokeAll() while new mount immediately fetches the same asset
  b1.revokeAll();
  const newReq = b1.loadAssetObjectUrl('velvet_micro_pile_2k.webp', 'borealis');
  assert.equal(requests.length, 2);

  await assert.rejects(oldReq, /theme_asset_cancelled/);
  // Late response for cancelled old request must be ignored; new request resolves cleanly
  win.__agPrismThemeAssetResolve(requests[0].reqId, {
    ok: true,
    mimeType: 'image/webp',
    base64: Buffer.from('stale').toString('base64'),
  });
  win.__agPrismThemeAssetResolve(requests[1].reqId, {
    ok: true,
    mimeType: 'image/webp',
    base64: Buffer.from('fresh').toString('base64'),
  });
  const freshUrl = await newReq;
  assert.equal(freshUrl, 'blob:reload-1');
  assert.ok(activeUrls.has(freshUrl));

  // Full destroy clears global so re-running bridge script produces a live non-destroyed bridge
  b1.destroy();
  assert.ok(revokedUrls.has(freshUrl));
  assert.equal(win.__agPrismBorealisAssetBridge, undefined);
  vm.runInContext(bridgeSrc, ctx);
  const b2 = win.__agPrismBorealisAssetBridge;
  const postDestroyReq = b2.loadAssetObjectUrl('velvet_micro_normal_2k.webp', 'borealis');
  win.__agPrismThemeAssetResolve(requests[2].reqId, {
    ok: true,
    mimeType: 'image/webp',
    base64: Buffer.from('normal2').toString('base64'),
  });
  assert.equal(await postDestroyReq, 'blob:reload-2');
  b2.destroy();
});

test('Ch30 Borealis in-place syncConfig preserves live instance when code hash matches, and still tears down on classic', borealisSourceOnly, async () => {
  const { isSpecEnabledForConfig } = await import('../src/daemon/channel-coordinator.mjs');
  assert.equal(isSpecEnabledForConfig(cdp, { id: 'wallpaper' }, { themeId: 'borealis' }), false);
  assert.equal(isSpecEnabledForConfig(cdp, { id: 'wallpaper', defaultShouldEnable: () => true }, { themeId: 'classic' }), true);

  const { extractTaggedChannelHash } = require('../src/channels/channel-spec.cjs');
  const exprA = ch30.buildThemePackChannel({ themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light' }, borealisDevBuild);
  const exprB = ch30.buildThemePackChannel({ themeId: 'borealis', borealisHomePreset: 'deep_night', themeOverride: 'dark' }, borealisDevBuild);
  const hashA = extractTaggedChannelHash(exprA);
  const hashB = extractTaggedChannelHash(exprB);
  assert.ok(hashA && hashB && hashA === hashB, 'Borealis codeHash must remain identical across preset/polarity changes');

  let destroyCount = 0;
  const syncCalls = [];
  const win = {
    __agPrismThemePack: {
      __prismCodeHash: hashA,
      getStatus: () => ({ status: 'mounted' }),
      syncConfig: (cfg) => { syncCalls.push(cfg); },
      destroy: () => { destroyCount += 1; },
    },
  };
  const doc = {
    documentElement: { removeAttribute() {}, setAttribute() {} },
    getElementById: () => null,
  };
  const ctx = vm.createContext({ window: win, globalThis: win, document: doc, JSON, Object, Boolean, String });
  ctx.globalThis = win;
  const syncRes = vm.runInContext(exprB, ctx);
  assert.equal(syncRes.ok, true);
  assert.equal(syncRes.syncedInPlace, true);
  assert.equal(destroyCount, 0, 'Preset/polarity switch must NOT destroy WebGL2 themePack instance');
  assert.equal(syncCalls.length, 1);
  assert.equal(syncCalls[0].borealisHomePreset, 'deep_night');
  assert.equal(syncCalls[0].themeOverride, 'dark');

  const removeRes = vm.runInContext(ch30.THEME_PACK_REMOVE_EXPRESSION, ctx);
  assert.equal(removeRes.ok, true);
  assert.equal(destroyCount, 1);
});

test('borealis-client uses __agPrismSetting patch-batch and ag-prism-theme-switch bidirectional sync (0 __agPrismConfigWrite)', borealisSourceOnly, () => {
  const clientSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  assert.equal(clientSrc.includes('__agPrismConfigWrite'), false);

  const storage = new Map();
  const settingCalls = [];
  const toggleCalls = [];
  const winListeners = new Map();
  const htmlAttrs = new Map();
  const html = {
    style: { setProperty() {}, removeProperty() {} },
    classList: { contains: () => false },
    setAttribute: (k, v) => htmlAttrs.set(k, String(v)),
    getAttribute: (k) => (htmlAttrs.has(k) ? htmlAttrs.get(k) : null),
    removeAttribute: (k) => htmlAttrs.delete(k),
    hasAttribute: (k) => htmlAttrs.has(k),
  };
  const doc = {
    documentElement: html,
    body: { classList: { contains: () => false } },
    head: { appendChild() {} },
    getElementById: () => null,
    createElement: (tag) => ({ tagName: tag.toUpperCase(), style: {}, setAttribute() {}, remove() {} }),
  };
  const win = {
    document: doc,
    localStorage: { getItem: (k) => storage.get(k) ?? null, setItem: (k, v) => storage.set(k, String(v)) },
    __agPrismSetting: (raw) => settingCalls.push(JSON.parse(raw)),
    __agPrismToggleTheme: (pol, x, y) => toggleCalls.push({ pol, x, y }),
    addEventListener: (ev, fn) => {
      if (!winListeners.has(ev)) winListeners.set(ev, new Set());
      winListeners.get(ev).add(fn);
    },
    removeEventListener: (ev, fn) => winListeners.get(ev)?.delete(fn),
    __agPrismBorealisCss: 'html{color:inherit}',
    __agPrismBorealisModules: {},
  };
  let nowMs = 10000;
  const FakeDate = { now: () => nowMs };
  const ctx = vm.createContext({ window: win, globalThis: win, document: doc, localStorage: win.localStorage, Date: FakeDate, JSON, Map, Set, Object, String, Boolean, Number, Math });
  ctx.globalThis = win;
  vm.runInContext(clientSrc, ctx);

  win.__agPrismBorealis.syncConfig({ themeId: 'borealis', borealisHomePreset: 'porcelain', themeOverride: 'light', borealisHomeStage: true });
  win.__agPrismBorealis.setHomePreset('deep_night', { originX: 12, originY: 34 });
  assert.equal(settingCalls.length, 1);
  assert.equal(settingCalls[0].action, 'patch-batch');
  assert.deepEqual(settingCalls[0].entries, { borealisHomePreset: 'deep_night' });
  assert.equal(toggleCalls.length, 0, 'setHomePreset without syncPolarity:true must preserve polarity');
  assert.equal(html.getAttribute('data-ag-borealis-polarity'), 'light');

  // Host switches to dark -> preserves user-selected preset ('deep_night' or 'lilac_mint') independently (4x2 decoupled)
  win.__agPrismBorealis.setHomePreset('lilac_mint');
  html.setAttribute('data-ag-cs-theme', 'dark');
  for (const fn of winListeners.get('ag-prism-theme-switch') || []) fn({ detail: { theme: 'dark' } });
  assert.equal(html.getAttribute('data-ag-borealis-polarity'), 'dark');
  assert.equal(html.getAttribute('data-ag-borealis-preset'), 'lilac_mint', 'polarity switch must preserve studio preset');

  win.__agPrismBorealis.destroy();
});

test('Borealis theme fuses Prism Ch1 effects, sidebar-motion, orch-crystal-panel, and Ch7 optics-css cleanly', () => {
  const opticsCss = require('../vendor/wallpaper/optics-css.js');
  assert.equal(opticsCss.WALLPAPER_CSS.includes('html[data-ag-prism-wallpaper="on"]:not([data-ag-theme-id="borealis"])'), true);

  const sidebarMotionSrc = fs.readFileSync(path.join(ROOT, 'src/runtime/sidebar-motion.js'), 'utf8');
  assert.equal(sidebarMotionSrc.includes("getAttribute?.('data-ag-theme-id') === 'borealis'"), true);

  const orchPanelSrc = fs.readFileSync(path.join(ROOT, 'src/runtime/orch-crystal-panel.js'), 'utf8');
  assert.equal(orchPanelSrc.includes("ga(getRootHtml(), 'data-ag-theme-id') === 'borealis'"), true);

  const uiRuntimeSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  assert.equal(uiRuntimeSrc.includes("const isExtTheme = () => ga(de(), 'data-ag-theme-id') === 'borealis'"), true);
  assert.equal(uiRuntimeSrc.includes('isCaretOn = () => !isExtTheme()'), true);
});

test('Round 9: Google Sans Flex woff2 RPC, FontFace registration, Omni viewer theme, Codex Shadow DOM & Ch22/Ch3 yield', borealisSourceOnly, async () => {
  // 1. WOFF2 asset payload & FontFace lifecycle
  const fontRes = resolveThemeAssetPayload({
    themeId: 'borealis',
    assetPath: 'google-sans-flex-latin-full-normal.woff2',
    ...borealisDevAsset,
  });
  assert.equal(fontRes.ok, true);
  assert.equal(fontRes.mimeType, 'font/woff2');
  assert.ok(fontRes.bytes > 1000000);

  const clientSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  const addedFaces = [];
  const deletedFaces = [];
  const htmlAttrs = new Map();
  const doc = {
    documentElement: {
      style: { setProperty() {}, removeProperty() {} },
      classList: { contains: () => false },
      setAttribute: (k, v) => htmlAttrs.set(k, String(v)),
      getAttribute: (k) => (htmlAttrs.has(k) ? htmlAttrs.get(k) : null),
      removeAttribute: (k) => htmlAttrs.delete(k),
      hasAttribute: (k) => htmlAttrs.has(k),
    },
    body: { classList: { contains: () => false } },
    head: { appendChild() {} },
    fonts: { add: (f) => addedFaces.push(f), delete: (f) => deletedFaces.push(f) },
    getElementById: () => null,
    createElement: (tag) => ({ tagName: tag.toUpperCase(), style: {}, setAttribute() {}, remove() {} }),
  };
  class FakeFontFace {
    constructor(family, src, desc) { this.family = family; this.src = src; this.desc = desc; }
    async load() { return this; }
  }
  const win = {
    document: doc,
    FontFace: FakeFontFace,
    __agPrismBorealisCss: 'html{color:inherit}',
    __agPrismBorealisModules: {},
    __agPrismBorealisAssetBridge: { loadAssetObjectUrl: async () => 'blob:flex-woff2', revokeAll() {} },
    addEventListener() {},
    removeEventListener() {},
  };
  const ctx = vm.createContext({ window: win, globalThis: win, document: doc, FontFace: FakeFontFace, Promise, JSON, Map, Set, Object, String, Boolean, Number, Math });
  ctx.globalThis = win;
  vm.runInContext(clientSrc, ctx);
  win.__agPrismBorealis.syncConfig({ themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light' });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(addedFaces.length, 1);
  assert.equal(addedFaces[0].family, 'Google Sans Flex');
  win.__agPrismBorealis.destroy();
  assert.equal(deletedFaces.length, 1);

});

test('Borealis compatibility guards in main-tree Omni, mascot, sidebar, and visual effects', async () => {
  const { document: doc } = createFakeDocument();
  const win = { document: doc };
  // 2. A-09 Omni Viewer workbench theme tokens & HUD blur removal
  const wbStyles = await import('../vendor/omni-viewer/workbench-styles.mjs');
  assert.ok(wbStyles.WORKBENCH_CSS.includes('html[data-ag-theme-id="borealis"] .wb-float-hud'));
  assert.ok(wbStyles.WORKBENCH_CSS.includes('backdrop-filter: none !important'));
  const wbPageSrc = fs.readFileSync(path.join(ROOT, 'vendor/omni-viewer/workbench-page.mjs'), 'utf8');
  assert.ok(wbPageSrc.includes("htmlEl.setAttribute('data-ag-theme-id', state.themeId)"));

  // 3. A-10 Codex Shadow DOM style injection
  const codexSrc = fs.readFileSync(path.join(ROOT, 'src/runtime/mascot-codex-ui.js'), 'utf8');
  assert.ok(codexSrc.includes(':host-context(html[data-ag-theme-id="borealis"])'));
  assert.ok(codexSrc.includes('syncShadowStyle'));

  // 4. A-12/A-13 visualAccents & A-06 Ch3 minimal CSS yield
  const { isSpecEnabledForConfig } = await import('../src/daemon/channel-coordinator.mjs');
  assert.equal(isSpecEnabledForConfig(cdp, { id: 'visualAccents' }, { themeId: 'borealis' }), false);
  const vaMod = require('../src/runtime/visual-accents.js');
  doc.documentElement.setAttribute('data-ag-theme-id', 'borealis');
  const vaCtl = vaMod.mountVisualAccents({ doc, root: win, config: { userBubbleStyle: 'prism', permissionIconTone: 'duotone' } });
  assert.equal(vaCtl.getStatus().status, 'destroyed');
  assert.equal(doc.documentElement.getAttribute('data-ag-prism-bubble-style'), null);
  const sbSrc = fs.readFileSync(path.join(ROOT, 'vendor/sidebar-studio/sidebar-client.js'), 'utf8');
  assert.ok(sbSrc.includes('isBor ? CHAT_PULSE_MINIMAL_SHADOW_CSS.replace('));
});

test('Round 11 Ch30 manifests register icon-kit, swarm-glyphs, and account-hero in topological order and borealis-client wires lifecycle cleanly', borealisSourceOnly, () => {
  const { BOREALIS_FILES } = require('../src/channels/builders-ch30.cjs');
  const { THEME_PACK_SPECS } = require('../src/channels/channel-specs-theme-pack.cjs');
  const { cacheSourcePaths } = require('../workbench/theme-pack-routes.cjs');
  const routeFiles = cacheSourcePaths(ROOT).map((p) => path.relative(ROOT, p).replace(/\\/g, '/'));

  for (const list of [BOREALIS_FILES]) {
    const idxIconKit = list.indexOf('borealis-icon-kit.js');
    const idxIconsStatus = list.indexOf('borealis-icons-status.js');
    const idxSwarmGlyphs = list.indexOf('borealis-swarm-glyphs.js');
    const idxMasthead = list.indexOf('borealis-session-masthead.js');
    const idxAccountHero = list.indexOf('borealis-account-hero.js');
    const idxClient = list.indexOf('borealis-client.js');
    assert.ok(idxIconKit >= 0 && idxIconKit < idxIconsStatus, 'borealis-icon-kit.js must precede borealis-icons-status.js');
    assert.ok(idxSwarmGlyphs >= 0 && idxSwarmGlyphs < idxMasthead, 'borealis-swarm-glyphs.js must precede borealis-session-masthead.js');
    assert.ok(idxAccountHero >= 0 && idxAccountHero < idxClient, 'borealis-account-hero.js must precede borealis-client.js');
  }

  const clientSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  const calls = { iconKitSync: 0, iconKitSusp: [], iconKitDestroy: 0, heroSync: 0, heroSusp: [], heroDestroy: 0, compatSusp: [] };
  const htmlAttrs = new Map();
  const doc = {
    hidden: false,
    documentElement: {
      setAttribute: (k, v) => htmlAttrs.set(k, String(v)),
      getAttribute: (k) => (htmlAttrs.has(k) ? htmlAttrs.get(k) : null),
      removeAttribute: (k) => htmlAttrs.delete(k),
      hasAttribute: (k) => htmlAttrs.has(k),
    },
    body: { classList: { contains: () => false } },
    head: { appendChild() {} },
    getElementById: () => null,
    createElement: (tag) => ({ tagName: tag.toUpperCase(), style: {}, setAttribute() {}, remove() {} }),
  };
  const win = {
    document: doc,
    __agPrismBorealisCss: 'html{color:inherit}',
    __agPrismBorealisModules: {
      createPrismCompatController: () => ({ sync() {}, setSuspended: (s) => calls.compatSusp.push(s), destroy() {} }),
      createIconKitController: () => ({ sync: () => { calls.iconKitSync += 1; }, setSuspended: (s) => calls.iconKitSusp.push(s), destroy: () => { calls.iconKitDestroy += 1; }, getDebugState: () => ({ ok: true }) }),
      createAccountHeroController: () => ({ sync: () => { calls.heroSync += 1; }, setSuspended: (s) => calls.heroSusp.push(s), destroy: () => { calls.heroDestroy += 1; }, getDebugState: () => ({ ok: true }) }),
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const ctx = vm.createContext({ window: win, globalThis: win, document: doc, Promise, JSON, Map, Set, Object, String, Boolean, Number, Math });
  ctx.globalThis = win;
  vm.runInContext(clientSrc, ctx);
  win.__agPrismBorealis.syncConfig({ themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light', performanceMode: false });
  assert.ok(calls.iconKitSync >= 1 && calls.heroSync >= 1);
  win.__agPrismBorealis.syncConfig({ themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light', performanceMode: true });
  assert.equal(calls.iconKitSusp.at(-1), true);
  assert.equal(calls.heroSusp.at(-1), true);
  assert.equal(calls.compatSusp.at(-1), true);
  const dbg = win.__agPrismBorealis.getDebugState();
  assert.deepEqual(dbg.iconKit, { ok: true });
  assert.deepEqual(dbg.accountHero, { ok: true });
  win.__agPrismBorealis.destroy();
  assert.equal(calls.iconKitDestroy, 1);
  assert.equal(calls.heroDestroy, 1);
});

test('Round 13 Phase A: userProfile contract, borealis-client Dirty-Zone Router, Ch1/enhancer source-gates, and Ch17 waiting passthrough', borealisSourceOnly, async () => {
  const { BOREALIS_FILES } = require('../src/channels/builders-ch30.cjs');
  const { THEME_PACK_SPECS } = require('../src/channels/channel-specs-theme-pack.cjs');
  const { cacheSourcePaths } = require('../workbench/theme-pack-routes.cjs');
  const routeFiles = cacheSourcePaths(ROOT).map((p) => path.relative(ROOT, p).replace(/\\/g, '/'));
  for (const list of [BOREALIS_FILES]) {
    const idxProfile = list.indexOf('borealis-user-profile.js');
    assert.ok(idxProfile >= 0);
    assert.ok(idxProfile < list.indexOf('borealis-icons-status.js'));
    assert.ok(idxProfile < list.indexOf('borealis-quick-settings.js'));
    assert.ok(idxProfile < list.indexOf('borealis-account-hero.js'));
  }

  // 1) userProfile singleton store cache, official avatar + privacy gate (0 custom avatar)
  const profileSrc = fs.readFileSync(bPath('borealis-user-profile.js'), 'utf8');
  assert.ok(Buffer.byteLength(profileSrc, 'utf8') <= 10240);
  const storeMap = new Map();
  let getStateCalls = 0;
  const officialAv = 'https://lh3.googleusercontent.com/a/official-avatar';
  const fakeStore = {
    getState: () => {
      getStateCalls += 1;
      return {
        userStatus: {
          name: 'Lorina Nakasone',
          email: 'lorinanakasone@gmail.com',
          avatarUrl: officialAv,
          hideNameAndEmail: false,
          userTier: { name: 'Google AI Ultra' },
        },
      };
    },
  };
  const fiberRoot = { __reactFiber$test: { memoizedProps: { store: fakeStore }, return: null } };
  const dispatched = [];
  const doc = {
    querySelectorAll: (sel) => (sel === '.agy-home' ? [fiberRoot] : []),
    querySelector: () => null,
    dispatchEvent: (ev) => dispatched.push(ev),
  };
  const win = {
    document: doc,
    localStorage: { getItem: (k) => storeMap.get(k) ?? null, setItem: (k, v) => storeMap.set(k, String(v)), removeItem: (k) => storeMap.delete(k) },
    CustomEvent: class { constructor(t, init) { this.type = t; this.detail = init?.detail; } },
    dispatchEvent: (ev) => dispatched.push(ev),
  };
  const pCtx = vm.createContext({ window: win, globalThis: win, document: doc, CustomEvent: win.CustomEvent, Promise, JSON, Map, Set, Object, String, Boolean, Number, Array, RegExp });
  pCtx.globalThis = win;
  vm.runInContext(profileSrc, pCtx);
  const up = win.__agPrismBorealisModules.userProfile;
  assert.ok(up);
  const p1 = up.getProfile(doc);
  assert.equal(p1.name, 'Lorina Nakasone');
  assert.equal(p1.initials, 'LN');
  assert.equal(p1.initial1, 'L');
  assert.equal(p1.plans[0], 'Google AI Ultra');
  assert.equal(p1.privacyHidden, false);
  assert.equal(p1.avatarUrl, officialAv);
  assert.equal(p1.effectiveAvatarUrl, officialAv);
  assert.equal(up.pickCustomAvatar, undefined);
  assert.equal(up.clearCustomAvatar, undefined);
  assert.equal(up.getCustomAvatar, undefined);
  assert.equal(up.onAvatarChange, undefined);
  assert.equal(up.STORAGE_KEY, undefined);
  // Store stays cached across calls even when DOM query returns empty; stale custom storage is ignored
  doc.querySelectorAll = () => [];
  storeMap.set('ag_br_custom_avatar_v1', 'data:image/webp;base64,' + 'A'.repeat(32));
  const p2 = up.getProfile(doc);
  assert.equal(p2.effectiveAvatarUrl, officialAv);
  assert.ok(getStateCalls >= 2);

  // 2) borealis-client Dirty-Zone Router: body MO drops 'style', conversation mutation skips sidebar/home/settings/actionOrb
  const clientSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  const obsCalls = [];
  let moCb = null;
  class FakeMO {
    constructor(cb) { moCb = cb; }
    observe(target, opts) { obsCalls.push({ target, opts }); }
    disconnect() {}
  }
  const cCalls = { home: 0, sb: 0, hero: 0, orb: 0, conv: 0, ik: [] };
  const cHtmlAttrs = new Map();
  const cDoc = {
    hidden: false,
    documentElement: {
      setAttribute: (k, v) => cHtmlAttrs.set(k, String(v)),
      getAttribute: (k) => (cHtmlAttrs.has(k) ? cHtmlAttrs.get(k) : null),
      removeAttribute: (k) => cHtmlAttrs.delete(k),
      hasAttribute: (k) => cHtmlAttrs.has(k),
    },
    body: { classList: { contains: () => false } },
    head: { appendChild() {} },
    getElementById: () => null,
    createElement: (tag) => ({ tagName: tag.toUpperCase(), style: {}, setAttribute() {}, remove() {} }),
  };
  const cWin = {
    document: cDoc,
    MutationObserver: FakeMO,
    queueMicrotask: (fn) => Promise.resolve().then(fn),
    setTimeout,
    clearTimeout,
    __agPrismBorealisCss: 'html{color:inherit}',
    __agPrismBorealisModules: {
      createIconKitController: () => ({ sync: (_p, sc) => { cCalls.ik.push(sc || null); }, setSuspended() {}, destroy() {} }),
      createIconsStatusController: () => ({ sync: () => { cCalls.sb += 1; }, setSuspended() {}, destroy() {} }),
      createAccountHeroController: () => ({ sync: () => { cCalls.hero += 1; }, setSuspended() {}, destroy() {} }),
      createActionOrbController: () => ({ syncDom: () => { cCalls.orb += 1; }, pause() {}, resume() {}, destroy() {} }),
      createConversationFxController: () => ({ sync: () => { cCalls.conv += 1; }, setSuspended() {}, destroy() {} }),
      homeStage: { createHomeStageController: () => ({ setPolarity() {}, setPreset() {}, setReducedMotion() {}, setSuspended() {}, syncVisibility: () => { cCalls.home += 1; }, destroy() {} }) },
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const cCtx = vm.createContext({ window: cWin, globalThis: cWin, document: cDoc, MutationObserver: FakeMO, queueMicrotask: cWin.queueMicrotask, setTimeout, clearTimeout, Promise, JSON, Map, Set, Object, String, Boolean, Number, Math, Array });
  cCtx.globalThis = cWin;
  vm.runInContext(clientSrc, cCtx);
  cWin.__agPrismBorealis.syncConfig({ themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light' });
  const bodyObs = obsCalls.find((o) => o.target === cDoc.body);
  assert.ok(bodyObs && bodyObs.opts.attributeFilter.includes('style') === false, 'doc.body MO must NOT watch style');
  const before = { ...cCalls, ikLen: cCalls.ik.length };
  const convNode = { nodeType: 1, closest: (s) => (s.includes('conversation-view') ? convNode : null) };
  moCb([{ type: 'childList', target: convNode, addedNodes: [] }]);
  await new Promise((r) => setTimeout(r, 120));
  assert.ok(cCalls.conv > before.conv, 'conversationFx must sync on Z_CONV');
  assert.equal(cCalls.home, before.home, 'homeStage must NOT sync on Z_CONV');
  assert.equal(cCalls.sb, before.sb, 'iconsStatus must NOT sync on Z_CONV');
  assert.equal(cCalls.hero, before.hero, 'accountHero must NOT sync on Z_CONV');
  assert.equal(cCalls.orb, before.orb, 'actionOrb must NOT sync on Z_CONV');

  // Overview childList triggers fast microtask iconKit sync with subtree scope BEFORE 80ms timer
  const ovNode = { nodeType: 1, isConnected: true, closest: (s) => (s.includes('overview-panel') ? ovNode : null) };
  const childEl = { nodeType: 1, closest: (s) => (s.includes('overview-panel') ? ovNode : null), matches: () => false };
  moCb([{ type: 'childList', target: ovNode, addedNodes: [childEl] }]);
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(cCalls.ik.at(-1), ovNode, 'Overview childList must trigger fast-path iconKit.sync with exact subtree scope');
  cWin.__agPrismBorealis.destroy();

});

test('Main-tree Borealis gates retain Ch1 effects and project waiting state', () => {
  // 3) V3-02 source-gates + V3-03 Ch17 waiting passthrough markers exist
  const uiSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  assert.ok(uiSrc.includes('!isExtTheme() ? hostIcons.sync?.(roots) : undefined'));
  assert.ok(uiSrc.includes('!skipSparks && !isExtTheme()'));
  const hweSrc = fs.readFileSync(path.join(ROOT, 'host-workbench-enhancer.js'), 'utf8');
  assert.ok(hweSrc.includes('isBorealisTheme()'));
  const partHostSrc = fs.readFileSync(path.join(ROOT, 'vendor/project-partitions/partitions-host.js'), 'utf8');
  const partUiSrc = fs.readFileSync(path.join(ROOT, 'vendor/project-partitions/partitions-ui.js'), 'utf8');
  assert.ok(partHostSrc.includes('resolveWaitingState'));
  assert.ok(partUiSrc.includes("'data-ag-pp-waiting'"));
});

test('Wave 1.1 Clean Boot: Ch1 skips 201KB style.css on external theme with 0-reload classic restore, Tier 1.5 themePack ordering, and Snow/Crab/TitleBar guards', async () => {
  const { createSettingsMiniDom } = await import('./helpers/mini-dom.mjs');

  // 1) Ch1 document_start attribute stamp + Classic style.css bypass + 0-reload roundtrip
  const { doc, makeEl } = createSettingsMiniDom();
  const html = doc.documentElement;
  const body = doc.body;
  body.className = 'theme-dark';
  body.appendChild(makeEl('div', doc)).setAttribute('data-testid', 'conversation-view');
  const hostSheet = { tag: 'host' };
  doc.hidden = false;
  doc.readyState = 'complete';
  doc.adoptedStyleSheets = [hostSheet];
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};
  class FakeCssSheet {
    constructor() { this.text = ''; this.replaceCalls = 0; }
    replaceSync(t) { this.text = t; this.replaceCalls += 1; }
  }
  const origRaf = () => 1;
  const sandbox = {
    document: doc,
    CSSStyleSheet: FakeCssSheet,
    navigator: { language: 'en-US' },
    location: { pathname: '/', href: 'vscode-file://vscode-app/index.html' },
    addEventListener() {},
    removeEventListener() {},
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    matchMedia: () => ({ matches: false }),
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    requestAnimationFrame: origRaf,
    cancelAnimationFrame() {},
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    performance: { now: () => 1000 },
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, Promise, Uint8Array, Float32Array, Intl, Symbol,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;

  const borealisCfg = { ...cdp.DEFAULT_CONFIG, themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light', holidaySnow: 'on', mascot: 'crab' };
  const res = vm.runInNewContext(cdp.buildInjectExpression(borealisCfg, { noDiskCache: true }), sandbox);
  assert.equal(res.status, 'ok');
  assert.equal(html.getAttribute('data-ag-theme-id'), 'borealis');
  assert.equal(html.getAttribute('data-ag-borealis-preset'), 'terracotta');
  assert.equal(html.getAttribute('data-ag-borealis-polarity'), 'light');
  assert.equal(sandbox.window.__agPrismCssMgr.mode, 'bypass');
  assert.equal(sandbox.window.__agPrismCssMgr.activeBytes, 0);
  assert.deepEqual(Array.from(doc.adoptedStyleSheets), [hostSheet], 'Borealis cold boot must mount 0 Classic CSS sheets');
  assert.equal(doc.getElementById('ag-prism-css'), null, 'Borealis cold boot must create 0 #ag-prism-css style nodes');
  assert.equal(sandbox.window.requestAnimationFrame, origRaf, 'SnowEnhancer must not hook window.requestAnimationFrame under Borealis');
  assert.equal(html.getAttribute('data-ag-cs-has-crab'), null, 'Crab mascot must not mount under Borealis');

  // Switch to classic -> 0-reload Classic style.css mount
  const classicCfg = { ...cdp.DEFAULT_CONFIG, themeId: 'classic' };
  const refClassic = vm.runInNewContext(cdp.buildConfigRefreshExpression(classicCfg), sandbox);
  assert.equal(refClassic.refreshed, true);
  assert.equal(sandbox.window.__agPrismCssMgr.mode, 'adopted');
  assert.ok(sandbox.window.__agPrismCssMgr.activeBytes > 100000);
  assert.equal(doc.adoptedStyleSheets.length, 2);

  // Switch back to borealis -> Classic sheet evicted
  const refBor = vm.runInNewContext(cdp.buildConfigRefreshExpression(borealisCfg), sandbox);
  assert.equal(refBor.refreshed, true);
  assert.equal(sandbox.window.__agPrismCssMgr.mode, 'bypass');
  assert.equal(sandbox.window.__agPrismCssMgr.activeBytes, 0);
  assert.deepEqual(Array.from(doc.adoptedStyleSheets), [hostSheet]);
  sandbox.window.__agPrism.destroy();

  // 2) EXTERNAL_THEME_DISABLED_CHANNELS disables Ch8/10/10.5/12/14/29 on borealis & external themes, preserves on classic
  const { EXTERNAL_THEME_DISABLED_CHANNELS, isSpecEnabledForConfig } = await import('../src/daemon/channel-coordinator.mjs');
  for (const chId of ['periodicPicker', 'mascot', 'mascotBond', 'homeStudio', 'effortSlider', 'nativeSkin']) {
    assert.ok(EXTERNAL_THEME_DISABLED_CHANNELS.has(chId));
    assert.equal(isSpecEnabledForConfig(cdp, { id: chId, defaultShouldEnable: () => true }, { themeId: 'borealis' }), false);
    assert.equal(isSpecEnabledForConfig(cdp, { id: chId, defaultShouldEnable: () => true }, { themeId: 'nord-custom' }), false);
    assert.equal(isSpecEnabledForConfig(cdp, { id: chId, defaultShouldEnable: () => true }, { themeId: 'classic' }), true);
  }

  // 3) Tier 1.5 injects themePack immediately after Ch1 BEFORE bgServices/t2, and DaemonLoop precompiles themePack on cold start
  const { applyAllChannelsToEntry } = await import('../src/daemon/channel-sync-engine.mjs');
  const order = [];
  const tpSpec = {
    id: 'themePack',
    injectMode: 'main-page-persistent',
    order: 300,
    tier: 'addon',
    tracksSkippedNonHost: true,
    fields: { scriptField: 'themePackScriptId', scriptSigField: 'themePackScriptSig', sigField: 'themePackSig', mountedField: 'themePackMounted', skippedField: 'themePackSkipped', bindingAddedField: 'themePackBindingAdded', cdpShouldFn: 'shouldEnableThemePack' },
  };
  const t2Spec = { id: 'hostI18n', injectMode: 'main-page-persistent', tier: 'i18n', order: 40, fields: { scriptField: 'hostI18nScriptId', scriptSigField: 'lastHostI18nSig', mountedField: 'hostI18nMounted' } };
  const fakeEntry = {
    sidebarDocument: 1,
    session: {
      closed: false,
      evaluate: async (expr) => {
        if (expr === 'CH1_EXPR') { order.push('ch1'); return { status: 'ok' }; }
        if (expr === 'TP_EXPR') { order.push('themePack'); return { result: { value: { ok: true, reused: false } } }; }
        if (expr === 'HI_EXPR') { order.push('hostI18n'); return { result: { value: { ok: true } } }; }
        return { result: { value: { ok: true } } };
      },
      send: async (method) => {
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'id-1' };
        return {};
      },
    },
  };
  const fakeOrch = {
    _configSeq: 1,
    codeHash: 'h1',
    injectExpr: 'CH1_EXPR',
    services: {},
    sessionRegistry: {
      runExclusive: (_e, fn) => fn(),
      markSidebarHostVerified() {},
    },
    getCdp: () => ({ readConfig: () => ({ ...cdp.DEFAULT_CONFIG, themeId: 'borealis' }), shouldEnableThemePack: () => true, THEME_ASSET_BINDING: '__agPrismThemeAssetCall' }),
    getRegisteredChannel: (id) => (id === 'themePack' ? tpSpec : id === 'hostI18n' ? t2Spec : { id, injectMode: 'main-page-persistent', tier: 'core', order: 20, fields: {} }),
    isChannelEnabled: (s) => s?.id === 'themePack' || s?.id === 'omni' || s?.id === 'hostI18n',
    hasChannelFile: () => true,
    getChannelExpr: () => '',
    setChannelExpr() {},
    buildChannelExpr: () => '',
    ensureChannelExpr: (s) => (s?.id === 'themePack' ? 'TP_EXPR' : s?.id === 'hostI18n' ? 'HI_EXPR' : ''),
    getChannelExprHash: () => 'tp-hash',
    getChannelCfgSig: () => 'tp-sig',
    ensureOmniServer: async () => { await new Promise((r) => setTimeout(r, 40)); order.push('omniServerResolved'); return null; },
    ensureSidebarService: async () => null,
    swarmManager: {},
  };
  await applyAllChannelsToEntry(fakeOrch, fakeEntry);
  assert.ok(order.indexOf('ch1') === 0 && order.indexOf('themePack') === 1 && order.indexOf('omniServerResolved') > 1 && order.indexOf('hostI18n') > 1, `Expected Ch1 -> themePack (Tier 1.5) before bgServices & Tier 2, got ${JSON.stringify(order)}`);

  const loopSrc = fs.readFileSync(path.join(ROOT, 'src/daemon/daemon-loop.mjs'), 'utf8');
  assert.match(loopSrc, /getRegisteredChannel\?\.\('themePack'\)[\s\S]*ensureChannelExpr\?\.\(tpSpec/);

  // 4) ui-runtime guards syncCrab / syncTitleBarOv / syncSnowEnh with isExtTheme()
  const uiSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  assert.ok(uiSrc.includes('if (!isMascotEnabled() || isExtTheme()) return unmountCrab()'));
  assert.ok(uiSrc.includes('teardown: td || isExtTheme()'));
  assert.ok(uiSrc.includes('if (isExtTheme()) return cur && (dstr(cur), delete W.__agPrismSnowEnhancer)'));
});

test('Wave 5.5 Sol P1 regression lock: dark cold-boot home polarity, slim >body Tailwind bridge, and positive O(1) browser-hole guards', borealisSourceOnly, () => {
  const readBorealis = (name) => fs.readFileSync(path.join(BOREALIS_SRC_DIR, name), 'utf8');
  const homeCss = readBorealis('borealis-styles-home.css');
  const homeStageJs = readBorealis('borealis-home-stage.js');
  const tokensCss = readBorealis('borealis-styles-tokens.css');
  const hostNativeCss = readBorealis('borealis-styles-host-native.css');
  const prismAddonsCss = readBorealis('borealis-styles-prism-addons.css');
  const workspaceCss = readBorealis('borealis-styles-workspace.css');
  const sidebarCss = readBorealis('borealis-styles-sidebar.css');

  // Stage 2 4x2 harmony: All 4 home presets are defined independently under both light and dark polarities
  const lightBlockMatch = homeCss.match(/&\[data-ag-borealis-polarity="light"\]\{([\s\S]*?)\n\s*\}\n\s*&\[data-ag-borealis-polarity="dark"\]/);
  assert.ok(lightBlockMatch, 'home.css must nest light presets inside &[data-ag-borealis-polarity="light"] followed by &[data-ag-borealis-polarity="dark"]');
  for (const preset of ['terracotta', 'porcelain', 'lilac_mint', 'deep_night']) {
    assert.ok(lightBlockMatch[1].includes(`&[data-ag-borealis-preset="${preset}"]`), `${preset} must exist inside light polarity block`);
  }
  assert.match(homeStageJs, /effPreset\s*=\s*\(\)\s*=>\s*st\.presetId/);

  // Sol-P1-2: tokens.css bridges ONLY the 12 core Tailwind vars onto &,&>body (never 100+ --b-*/--ag-prism-*)
  const bodyBridgeMatch = tokensCss.match(/&,&>body\{([^}]*)\}/);
  assert.ok(bodyBridgeMatch, 'tokens.css must include slim &,&>body Tailwind bridge block');
  for (const prop of ['--background:', '--card:', '--popover:', '--foreground:', '--secondary:', '--muted:', '--border:', '--accent:']) {
    assert.ok(bodyBridgeMatch[1].includes(prop), `tokens.css &,&>body must bridge ${prop}`);
  }
  assert.equal(bodyBridgeMatch[1].includes('--b-sh:'), false, 'tokens.css &,&>body must NOT duplicate --b-* aliases');
  assert.equal(bodyBridgeMatch[1].includes('--ag-prism-'), false, 'tokens.css &,&>body must NOT duplicate --ag-prism-* tokens');
  assert.ok(tokensCss.includes('>body.theme-light{'), 'tokens.css must include >body.theme-light first-frame light guard');

  // Sol-P1-3: Positive O(1) Bloom-filter browser-hole guards (0 body:not(data-has-*-browser-hole) ancestor wrappers)
  assert.ok(tokensCss.includes('[data-browser-hole]:not([data-browser-hole="false"])'));
  assert.ok(tokensCss.includes('&>body[data-has-drawer-browser-hole="true"]'));
  assert.ok(hostNativeCss.includes('&>body[data-has-drawer-browser-hole="true"]'));
  assert.ok(prismAddonsCss.includes('&>body[data-has-drawer-browser-hole="true"]'));
  assert.ok(workspaceCss.includes('body:is([data-has-drawer-browser-hole="true"],[data-has-browser-hole="true"])'));
  assert.ok(sidebarCss.includes('&>body[data-has-drawer-browser-hole="true"]'));
  assert.match(homeCss, /&>body\[data-has-drawer-browser-hole="true"\][\s\S]*\.ag-br-home-stage-layer\{display:none!important\}/);
  for (const [fname, css] of [
    ['borealis-styles-host-native.css', hostNativeCss],
    ['borealis-styles-prism-addons.css', prismAddonsCss],
    ['borealis-styles-workspace.css', workspaceCss],
    ['borealis-styles-sidebar.css', sidebarCss],
    ['borealis-styles-home.css', homeCss],
  ]) {
    assert.equal(css.includes('body:not([data-has-drawer-browser-hole="true"])'), false, `${fname} must NOT use body:not([data-has-drawer-browser-hole="true"]) ancestor wrapper`);
    assert.equal(css.includes('body:not([data-has-browser-hole="true"])'), false, `${fname} must NOT use body:not([data-has-browser-hole="true"]) ancestor wrapper`);
  }
});

test('R21 Final-P2-2 regression lock: CSS universal_rules_ <= 4, overlay isolation, light syntax !important, Ch27 gallery exemption, and Z_OV/delayed-card behavior', borealisSourceOnly, () => {
  const { minifyCss } = require('../src/compiler/css-pack.cjs');
  const readBorealis = (name) => fs.readFileSync(path.join(BOREALIS_SRC_DIR, name), 'utf8');

  // 1) Blink universal_rules_ regression guard across all 8 Borealis CSS modules (rightmost :is/:where + multi-parent kPseudoParent <= 4)
  const splitTop = (str, sep) => {
    const out = [];
    let start = 0, p = 0, br = 0;
    for (let i = 0; i < str.length; i += 1) {
      const c = str[i];
      if (c === '(') p += 1;
      else if (c === ')') p = Math.max(0, p - 1);
      else if (c === '[') br += 1;
      else if (c === ']') br = Math.max(0, br - 1);
      else if (c === sep && p === 0 && br === 0) { out.push(str.slice(start, i).trim()); start = i + 1; }
    }
    out.push(str.slice(start).trim());
    return out.filter(Boolean);
  };
  const rightmostCompound = (sel) => {
    let last = -1, p = 0, br = 0;
    for (let i = 0; i < sel.length; i += 1) {
      const c = sel[i];
      if (c === '(') p += 1;
      else if (c === ')') p = Math.max(0, p - 1);
      else if (c === '[') br += 1;
      else if (c === ']') br = Math.max(0, br - 1);
      else if (p === 0 && br === 0 && (c === ' ' || c === '>' || c === '+' || c === '~')) last = i;
    }
    return sel.slice(last + 1).trim();
  };
  const countUniversalBucket = (css) => {
    const s = minifyCss(css).replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
    const hits = [];
    const walk = (str, parentSels) => {
      let i = 0;
      const ownDecls = [];
      while (i < str.length) {
        let j = i, p = 0, br = 0;
        while (j < str.length) {
          const ch = str[j];
          if (ch === '(') p += 1;
          else if (ch === ')') p = Math.max(0, p - 1);
          else if (ch === '[') br += 1;
          else if (ch === ']') br = Math.max(0, br - 1);
          else if (p === 0 && br === 0 && (ch === '{' || ch === ';')) break;
          j += 1;
        }
        if (j >= str.length) {
          const tail = str.slice(i).trim();
          if (/^[a-zA-Z_-][a-zA-Z0-9_-]*\s*:/.test(tail)) ownDecls.push(tail);
          break;
        }
        const head = str.slice(i, j).trim();
        if (str[j] === ';') {
          if (/^[a-zA-Z_-][a-zA-Z0-9_-]*\s*:/.test(head)) ownDecls.push(head);
          i = j + 1;
          continue;
        }
        let k = j + 1, bd = 1;
        while (k < str.length && bd > 0) {
          if (str[k] === '{') bd += 1;
          else if (str[k] === '}') bd -= 1;
          k += 1;
        }
        const body = str.slice(j + 1, k - 1);
        if (/^@(?:media|supports|layer|container|scope|document)/i.test(head)) {
          walk(body, parentSels);
        } else if (!/^@/i.test(head)) {
          const sels = splitTop(head, ',');
          const childDecls = walk(body, sels);
          if (childDecls.length > 0) {
            for (const sel of sels) {
              const rm = rightmostCompound(sel);
              let top = '', p2 = 0, br2 = 0;
              for (let m = 0; m < rm.length; m += 1) {
                const c = rm[m];
                if (c === '[') { if (p2 === 0 && br2 === 0) top += '['; br2 += 1; }
                else if (c === ']') { br2 = Math.max(0, br2 - 1); if (p2 === 0 && br2 === 0) top += ']'; }
                else if (c === '(') p2 += 1;
                else if (c === ')') p2 = Math.max(0, p2 - 1);
                else if (p2 === 0 && br2 === 0) top += c;
              }
              const hasKey = /(?:^|\s)[a-zA-Z_]|[#.\[]/.test(top.replace(/::?[a-zA-Z0-9_-]+/g, ''));
              const bareIs = !hasKey && /:is\(|:where\(/.test(rm) && !rm.includes('&');
              const multiParentAmp = Boolean(parentSels && parentSels.length > 1 && rm.includes('&') && !hasKey);
              if (bareIs || multiParentAmp) hits.push({ sel, rm, bareIs, multiParentAmp });
            }
          }
        }
        i = k;
      }
      return ownDecls;
    };
    walk(s, null);
    return hits;
  };
  const cssFiles = fs.readdirSync(BOREALIS_SRC_DIR).filter((f) => f.endsWith('.css')).sort();
  assert.equal(cssFiles.length, 10, 'Expected all 10 Borealis CSS modules (including borealis-styles-living.css)');
  let totalUniversal = 0;
  for (const f of cssFiles) totalUniversal += countUniversalBucket(readBorealis(f)).length;
  assert.ok(totalUniversal <= 4, `Expected total rightmost :is / multi-parent kPseudoParent across 10 CSS files <= 4, got ${totalUniversal}`);
  assert.equal(countUniversalBucket(readBorealis('borealis-styles-workspace.css')).length, 0);
  assert.equal(countUniversalBucket(readBorealis('borealis-styles-living.css')).length, 0);

  // 2) Third-party plugin overlay & dialog isolation (:not([data-ag-ext-plugin="1"]))
  const hostNativeCss = readBorealis('borealis-styles-host-native.css');
  for (const pat of [
    '.agy-overlay:not([data-testid="model-selector-panel"],[data-ag-ext-plugin="1"])',
    '.surface-glass:not([data-testid="model-selector-panel"],[data-ag-ext-plugin="1"])',
    '[role="menu"]:not([data-ag-ext-plugin="1"])',
    '[role="listbox"]:not(.ag-br-mp-sheet-top,[data-testid="model-selector-panel"],[data-ag-ext-plugin="1"])',
    '[data-radix-menu-content]:not([data-ag-ext-plugin="1"])',
    '[data-testid="context-menu-popup"]:not([data-ag-ext-plugin="1"])',
    '[data-hover-card-popup]:not([data-ag-ext-plugin="1"])',
    '.agy-dialog:not([data-ag-ext-plugin="1"])',
    'div[role="dialog"]:not(.agy-overlay,[data-ag-ext-plugin="1"])',
    '[role="alertdialog"]:not([data-ag-ext-plugin="1"])',
  ]) {
    assert.ok(hostNativeCss.includes(pat), `host-native.css must retain ${pat}`);
  }

  // 3) Light/Dark Review Diff syntax !important seal + Ch27 gallery button exemption
  const tokensCss = readBorealis('borealis-styles-tokens.css');
  const workspaceCss = readBorealis('borealis-styles-workspace.css');
  assert.match(tokensCss, /&:is\(\[data-ag-borealis-polarity="light"\],\[data-ag-cs-theme="light"\],\.theme-light\)\{&>body,\.theme-dark,\.theme-light\{[^}]*--code-foreground:#1e293b!important[^}]*--syntax-keyword:#0a4da2!important[^}]*\}\}/);
  assert.match(tokensCss, /&:is\(\[data-ag-borealis-polarity="dark"\],\[data-ag-cs-theme="dark"\]\)\{&>body,\.theme-light,\.theme-dark\{[^}]*--code-foreground:#d7ba7d!important[^}]*--syntax-keyword:#78c8ff!important[^}]*\}\}/);
  assert.ok(hostNativeCss.includes('.token.keyword{color:var(--syntax-keyword)!important}'));
  assert.ok(hostNativeCss.includes('.token.punctuation{color:var(--syntax-punctuation)!important}'));
  assert.ok(hostNativeCss.includes('.token.macro,.token.title,.token.important{color:var(--syntax-regex)!important}'));
  assert.ok(hostNativeCss.includes('.code-line code,.code-block code,.code-block pre{text-shadow:none!important}'));
  assert.ok(workspaceCss.includes('&>div:not([data-ag-prism-theme-pack-owned="1"]):not([data-ag-owned="1"]):not(.ag-cf-gallery)'));
  assert.ok(workspaceCss.includes('button:not(.ag-br-completion-badge):not([data-testid="idle-status-text"]):not([data-ag-br-subagent-bar="1"]):not([data-ag-owned="1"]):not(.ag-cf-gal-toggle):not(.ag-cf-thumb):not(.ag-cf-gal-more)'));
  assert.ok(workspaceCss.includes('.ag-cf-gal-toggle{width:auto!important;max-width:100%;white-space:nowrap!important;flex:0 0 auto}'));

  // 4) Behavioral VM locks: Z_OV glyphsOnly Swarm count sync + delayed changed-files-card / toolKind upgrade
  const splitParens = (str, sep) => splitTop(str, sep);
  const matchCompound = (el, comp) => {
    if (!el || el.nodeType !== 1) return false;
    let rest = comp.trim();
    const nots = [];
    rest = rest.replace(/:not\(([^()]*)\)/g, (_, inner) => { nots.push(inner); return ''; });
    const tm = rest.match(/^[a-zA-Z0-9_-]+/);
    if (tm) {
      if (el.tagName !== tm[0].toUpperCase()) return false;
      rest = rest.slice(tm[0].length);
    }
    for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
      if (!el.classList.contains(m[1])) return false;
    }
    for (const m of rest.matchAll(/\[([^\]=*^$~|]+)(?:([*^$]?=)"([^"]*)")?(?:\s+i)?\]/g)) {
      const k = m[1], op = m[2], val = m[3];
      if (!el.hasAttribute(k)) return false;
      if (op === '=' && el.getAttribute(k) !== val) return false;
      if (op === '*=' && !String(el.getAttribute(k)).toLowerCase().includes(val.toLowerCase())) return false;
    }
    for (const nList of nots) {
      if (splitParens(nList, ',').some((sub) => matchSingle(el, sub))) return false;
    }
    return true;
  };
  const matchSingle = (el, sel) => {
    const tokens = [];
    let cur = '', p = 0, br = 0;
    for (let i = 0; i < sel.length; i += 1) {
      const c = sel[i];
      if (c === '(') p += 1;
      else if (c === ')') p = Math.max(0, p - 1);
      else if (c === '[') br += 1;
      else if (c === ']') br = Math.max(0, br - 1);
      if (p === 0 && br === 0 && (c === ' ' || c === '>' || c === '+')) {
        if (cur.trim()) tokens.push(cur.trim());
        if (c === '>' || c === '+') tokens.push(c);
        else if (tokens[tokens.length - 1] !== '>' && tokens[tokens.length - 1] !== '+') tokens.push(' ');
        cur = '';
      } else {
        cur += c;
      }
    }
    if (cur.trim()) tokens.push(cur.trim());
    if (!tokens.length || !matchCompound(el, tokens[tokens.length - 1])) return false;
    let node = el;
    for (let i = tokens.length - 2; i >= 0; i -= 1) {
      const tok = tokens[i];
      if (tok === '>') {
        node = node.parentElement;
        i -= 1;
        if (!node || !matchCompound(node, tokens[i])) return false;
      } else if (tok === '+') {
        node = node.previousElementSibling;
        i -= 1;
        if (!node || !matchCompound(node, tokens[i])) return false;
      } else if (tok === ' ') {
        i -= 1;
        let pNode = node.parentElement;
        while (pNode && !matchCompound(pNode, tokens[i])) pNode = pNode.parentElement;
        if (!pNode) return false;
        node = pNode;
      }
    }
    return true;
  };
  const matchesAny = (el, selList) => splitParens(selList, ',').some((s) => matchSingle(el, s));
  const mkDoc = () => {
    const doc = { hidden: false, documentElement: null, body: null, listeners: new Map() };
    const mkEl = (tag) => {
      const attrs = new Map();
      const listeners = new Map();
      const el = {
        tagName: String(tag).toUpperCase(),
        nodeType: 1,
        id: '',
        hidden: false,
        type: '',
        className: '',
        _text: '',
        ownerDocument: doc,
        parentNode: null,
        parentElement: null,
        children: [],
        style: {
          _props: new Map(),
          setProperty(k, v) { this._props.set(k, String(v)); },
          getPropertyValue(k) { return this._props.get(k) || ''; },
        },
        classList: {
          add(c) { if (!el.className.split(/\s+/).includes(c)) el.className = `${el.className} ${c}`.trim(); },
          remove(c) { el.className = el.className.split(/\s+/).filter((x) => x !== c).join(' '); },
          contains(c) { return el.className.split(/\s+/).includes(c); },
        },
        get isConnected() { let cur = el; while (cur) { if (cur === doc.documentElement) return true; cur = cur.parentElement; } return false; },
        get firstChild() { return el.children[0] || null; },
        get lastElementChild() { return el.children[el.children.length - 1] || null; },
        get nextElementSibling() {
          if (!el.parentElement) return null;
          const idx = el.parentElement.children.indexOf(el);
          return idx >= 0 ? (el.parentElement.children[idx + 1] || null) : null;
        },
        get previousElementSibling() {
          if (!el.parentElement) return null;
          const idx = el.parentElement.children.indexOf(el);
          return idx > 0 ? el.parentElement.children[idx - 1] : null;
        },
        get textContent() { return el.children.length ? el._text + el.children.map((c) => c.textContent).join('') : el._text; },
        set textContent(v) { el._text = String(v ?? ''); el.children.length = 0; },
        setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); },
        getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
        hasAttribute(k) { return attrs.has(k); },
        removeAttribute(k) { attrs.delete(k); },
        appendChild(c) { c.parentElement = el; c.parentNode = el; el.children.push(c); return c; },
        insertBefore(c, ref) {
          c.parentElement = el; c.parentNode = el;
          const idx = ref ? el.children.indexOf(ref) : -1;
          if (idx >= 0) el.children.splice(idx, 0, c);
          else el.children.push(c);
          return c;
        },
        removeChild(c) { el.children = el.children.filter((x) => x !== c); c.parentElement = null; c.parentNode = null; return c; },
        remove() { el.parentElement?.removeChild(el); },
        contains(other) { let cur = other; while (cur) { if (cur === el) return true; cur = cur.parentElement; } return false; },
        matches: (s) => matchesAny(el, s),
        closest(s) { let cur = el; while (cur) { if (matchesAny(cur, s)) return cur; cur = cur.parentElement; } return null; },
        querySelectorAll(s) {
          const out = [];
          const walk = (n) => {
            for (const c of n.children) { if (matchesAny(c, s)) out.push(c); walk(c); }
          };
          walk(el);
          return out;
        },
        querySelector(s) { return el.querySelectorAll(s)[0] || null; },
        addEventListener(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, []); listeners.get(ev).push(fn); },
        removeEventListener() {},
      };
      return el;
    };
    doc.createElement = (t) => mkEl(t);
    doc.createElementNS = (_ns, t) => mkEl(t);
    doc.addEventListener = () => {};
    doc.removeEventListener = () => {};
    doc.documentElement = mkEl('html');
    doc.body = mkEl('body');
    doc.documentElement.appendChild(doc.body);
    doc.querySelector = (s) => doc.documentElement.querySelector(s);
    doc.querySelectorAll = (s) => doc.documentElement.querySelectorAll(s);
    return doc;
  };

  // 4a) sessionMasthead Z_OV { glyphsOnly: true } dynamic Swarm count sync + onSwarmCountChange
  const mhDoc = mkDoc();
  const cv = mhDoc.createElement('div');
  cv.setAttribute('data-testid', 'conversation-view');
  const vp = mhDoc.createElement('div');
  vp.setAttribute('data-testid', 'autoscroll-viewport');
  const inn = mhDoc.createElement('div');
  const existingMsg = mhDoc.createElement('div');
  existingMsg.setAttribute('data-testid', 'agent-response');
  inn.appendChild(existingMsg);
  vp.appendChild(inn);
  cv.appendChild(vp);
  mhDoc.body.appendChild(cv);
  const ovPanel = mhDoc.createElement('div');
  ovPanel.setAttribute('data-testid', 'overview-panel');
  mhDoc.body.appendChild(ovPanel);

  const swEvents = [];
  const mhWin = {
    document: mhDoc,
    setTimeout: () => 0,
    clearTimeout() {},
    __agPrismBorealisModules: {},
  };
  const mhCtx = vm.createContext({ window: mhWin, globalThis: mhWin, document: mhDoc, Map, Set, Array, Object, String, Boolean, Number, Math, Date, RegExp });
  mhCtx.globalThis = mhWin;
  vm.runInContext(readBorealis('borealis-session-masthead.js'), mhCtx);
  const mhCtrl = mhWin.__agPrismBorealisModules.createSessionMastheadController(mhDoc, {
    getPolarity: () => 'light',
    onSwarmCountChange: (act, tot) => swEvents.push([act, tot]),
  });
  mhCtrl.sync('light', false);
  const swBtnText = () => mhDoc.querySelector('[data-testid="borealis-session-masthead"] .is-swarm .v4-masthead-bean-text')?.textContent;
  assert.equal(swBtnText(), 'Swarm \u5f85\u547d');

  // Add active subagent in overview-panel -> glyphsOnly fast-path syncs badge & callback
  const sub1 = mhDoc.createElement('div');
  sub1.setAttribute('data-testid', 'subagent-node');
  sub1.setAttribute('data-state', 'running');
  ovPanel.appendChild(sub1);
  const res1 = mhCtrl.sync('light', false, { glyphsOnly: true });
  assert.deepEqual({ ...res1 }, { swarmChanged: true, activeSwarm: 1, totalSwarm: 1 });
  assert.equal(swBtnText(), 'Swarm \u00b7 1 \u6d3b\u8dc3');
  assert.deepEqual(swEvents, [[1, 1]]);

  // Steady-state repeat -> swarmChanged: false, no duplicate callback
  const resSteady = mhCtrl.sync('light', false, { glyphsOnly: true });
  assert.deepEqual({ ...resSteady }, { swarmChanged: false, activeSwarm: 1, totalSwarm: 1 });
  assert.equal(swEvents.length, 1);

  // Subagent completes -> returns to Swarm standby (totalSwarm stays 1 while node remains)
  sub1.removeAttribute('data-state');
  const resIdle = mhCtrl.sync('light', false, { glyphsOnly: true });
  assert.deepEqual({ ...resIdle }, { swarmChanged: true, activeSwarm: 0, totalSwarm: 1 });
  assert.equal(swBtnText(), 'Swarm \u5f85\u547d');
  assert.deepEqual(swEvents, [[1, 1], [0, 1]]);
  // Subagent node removed -> totalSwarm drops to 0
  sub1.remove();
  const res0 = mhCtrl.sync('light', false, { glyphsOnly: true });
  assert.deepEqual({ ...res0 }, { swarmChanged: true, activeSwarm: 0, totalSwarm: 0 });
  assert.deepEqual(swEvents, [[1, 1], [0, 1], [0, 0]]);
  mhCtrl.destroy();

  // 4b) conversationFx syncFooters skips Ch27 .ag-cf-gallery, upgrades Completion Badge on delayed changed-files-card, and syncTools upgrades delayed toolKind
  const fxDoc = mkDoc();
  const fxCv = fxDoc.createElement('div');
  fxCv.setAttribute('data-testid', 'conversation-view');
  const turn = fxDoc.createElement('div');
  turn.setAttribute('data-testid', 'turn-container');
  const rp = fxDoc.createElement('div');
  rp.setAttribute('data-testid', 'agent-response');
  const ch27Gal = fxDoc.createElement('div');
  ch27Gal.className = 'ag-cf-gallery';
  ch27Gal.setAttribute('data-ag-owned', '1');
  const ch27Btn = fxDoc.createElement('button');
  ch27Btn.className = 'ag-cf-gal-toggle';
  ch27Btn.textContent = '\u8fc7\u7a0b\u56fe\u7247 \u00b7 46 \u5f20';
  ch27Gal.appendChild(ch27Btn);
  const tb = fxDoc.createElement('div');
  tb.setAttribute('data-testid', 'cascade-system-message-toolbar');
  tb.appendChild(fxDoc.createElement('button'));
  const tlRow = fxDoc.createElement('div');
  tlRow.setAttribute('data-testid', 'tool-call-row');
  tlRow.setAttribute('data-running', 'true');
  tlRow.textContent = 'Running...';
  turn.appendChild(tlRow);
  turn.appendChild(rp);
  turn.appendChild(ch27Gal);
  turn.appendChild(tb);
  fxCv.appendChild(turn);
  fxDoc.body.appendChild(fxCv);

  const fxWin = { document: fxDoc, setTimeout: () => 0, clearTimeout() {}, __agPrismBorealisModules: {} };
  const fxCtx = vm.createContext({ window: fxWin, globalThis: fxWin, document: fxDoc, Map, Set, WeakMap, WeakSet, Array, Object, String, Boolean, Number, Math, RegExp });
  fxCtx.globalThis = fxWin;
  vm.runInContext(readBorealis('borealis-conversation-fx.js'), fxCtx);
  const fxCtrl = fxWin.__agPrismBorealisModules.createConversationFxController(fxDoc);
  fxCtrl.sync('light', false);
  assert.equal(ch27Gal.hasAttribute('data-ag-br-msg-footer'), false, 'findFt must skip Ch27 .ag-cf-gallery[data-ag-owned="1"]');
  assert.equal(tb.querySelector('[data-testid="borealis-completion-badge"]')?.getAttribute('data-variant'), 'plain');
  assert.equal(tlRow.querySelector('.ag-br-tool-icon')?.getAttribute('data-tool-kind'), 'generic');

  // Delayed mount of changed-files-card + delayed tool text resolution
  const card = fxDoc.createElement('div');
  card.setAttribute('data-testid', 'changed-files-card');
  const fRow = fxDoc.createElement('div');
  fRow.setAttribute('data-testid', 'changed-file-row');
  fRow.textContent = 'foo.js +12 -3';
  card.appendChild(fRow);
  turn.insertBefore(card, tb);
  tlRow.textContent = 'Running git status';
  fxCtrl.sync('light', false);

  const badgeAfter = tb.querySelector('[data-testid="borealis-completion-badge"]');
  assert.equal(badgeAfter?.getAttribute('data-variant'), 'files', 'Delayed changed-files-card must upgrade Completion Badge to files variant');
  assert.equal(badgeAfter?.tagName, 'BUTTON');
  assert.ok(badgeAfter?.textContent.includes('+12') && badgeAfter?.textContent.includes('-3'));
  assert.equal(tlRow.querySelector('.ag-br-tool-icon')?.getAttribute('data-tool-kind'), 'terminal-run', 'Delayed tool text must upgrade generic icon to terminal-run');
  const tool = tlRow.querySelector('.ag-br-tool-icon');
  const glyph = tool.firstChild;
  fxCtrl.sync('dark', false);
  assert.equal(tlRow.querySelector('.ag-br-tool-icon')?.firstChild, glyph, 'palette changes reuse the same tool SVG');
  tool.remove();
  fxCtrl.sync('dark', false);
  assert.equal(tlRow.firstChild, tool, 'restore the icon if the host replaces the row contents');
  tlRow.setAttribute('data-tool-name', 'read_file');
  tlRow.textContent = 'Reading file';
  fxCtrl.sync('light', false);
  assert.equal(tlRow.querySelector('.ag-br-tool-icon')?.getAttribute('data-tool-kind'), 'web-research');
  fxCtrl.destroy();
});

test('R22 regression lock: Model Picker 4th effort tier is XHigh, every hand-written Borealis file <= 40 KB / 800 L, and Ch30 < 1,920,000 B', borealisSourceOnly, () => {
  const fiberSrc = fs.readFileSync(path.join(BOREALIS_SRC_DIR, 'borealis-model-fiber.js'), 'utf8');
  const pickerSrc = fs.readFileSync(path.join(BOREALIS_SRC_DIR, 'borealis-model-picker.js'), 'utf8');
  const mfWin = { __agPrismBorealisModules: {} };
  const mfCtx = vm.createContext({ window: mfWin, globalThis: mfWin, Map, Set, Array, Object, String, Boolean, Number, Math, RegExp });
  mfCtx.globalThis = mfWin;
  vm.runInContext(fiberSrc, mfCtx);
  const effortLabels = mfWin.__agPrismBorealisModules.modelFiber?.EFFORT_LABELS;
  assert.equal(effortLabels?.xhigh, 'XHigh', 'modelFiber EFFORT_LABELS.xhigh must be XHigh');
  assert.match(pickerSrc, /EFFORT_LABELS\s*=[\s\S]*?xhigh:\s*'XHigh'/);
  assert.equal(/EFFORT_LABELS[\s\S]{0,120}xhigh:\s*'Extra'/.test(pickerSrc), false, 'picker fallback must not truncate xhigh to Extra');

  const borealisDir = BOREALIS_SRC_DIR;
  const handWritten = fs.readdirSync(borealisDir).filter((f) => /\.(js|css)$/.test(f)).sort();
  assert.ok(handWritten.length >= 24, 'Expected full set of hand-written Borealis JS/CSS modules');
  for (const f of handWritten) {
    const abs = path.join(borealisDir, f);
    const buf = fs.readFileSync(abs);
    const lines = buf.toString('utf8').split('\n').length;
    assert.ok(buf.byteLength <= 40960, `${f} exceeded 40,960 B (${buf.byteLength} B)`);
    assert.ok(lines <= 800, `${f} exceeded 800 lines (${lines} L)`);
  }

  const expr = ch30.buildThemePackChannel({ ...cdp.DEFAULT_CONFIG, themeId: 'borealis', borealisHomePreset: 'terracotta' }, borealisDevBuild);
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes < 1920000, `Ch30 themePack must stay < 1,920,000 B, got ${bytes} B`);
});

test('F-03/F-04/F-05 JS fixes: 0 custom avatar, menu/hover dual icons preserve chevron-right, and scrollbar scroll MO zero-churn', borealisSourceOnly, async () => {
  // F-05: no custom avatar upload/storage/reset artifacts across Borealis JS
  for (const rel of ['borealis-user-profile.js', 'borealis-account-hero.js', 'borealis-quick-settings.js', 'borealis-icons-status.js']) {
    const src = fs.readFileSync(bPath(rel), 'utf8');
    assert.equal(/ag_br_custom_avatar|pickCustomAvatar|clearCustomAvatar|onAvatarChange|ag-br-avatar-change|borealis-avatar-upload|borealis-avatar-reset|borealis-qs-avatar/.test(src), false, `${rel} must not contain custom avatar code`);
  }

  // Minimal DOM helper to exercise borealis-icon-kit menu + hover action behavior
  const mkNode = (tag, attrs = {}, text = '') => {
    const stMap = new Map();
    const el = {
      nodeType: 1, tagName: tag.toUpperCase(), _attrs: new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)])),
      _kids: [], parentNode: null, parentElement: null, isConnected: true, hidden: false,
      textContent: text,
      style: {
        setProperty(k, v, p) { stMap.set(k, p ? `${v}!${p}` : String(v)); },
        removeProperty(k) { stMap.delete(k); },
        getPropertyValue(k) { return stMap.get(k) || ''; },
      },
      get children() { return this._kids; },
      get firstChild() { return this._kids[0] || null; },
      get lastElementChild() { return this._kids[this._kids.length - 1] || null; },
      get className() { return this._attrs.get('class') || ''; },
      set className(v) { this._attrs.set('class', String(v)); },
      getAttribute(k) { return k === 'class' ? this.className || null : (this._attrs.get(k) ?? null); },
      setAttribute(k, v) { this._attrs.set(k, String(v)); },
      removeAttribute(k) { this._attrs.delete(k); },
      hasAttribute(k) { return this._attrs.has(k); },
      appendChild(c) { c.parentNode = c.parentElement = this; this._kids.push(c); return c; },
      insertBefore(c, ref) {
        c.parentNode = c.parentElement = this;
        const i = ref ? this._kids.indexOf(ref) : -1;
        if (i >= 0) this._kids.splice(i, 0, c); else this._kids.push(c);
        return c;
      },
      remove() {
        if (!this.parentNode) return;
        const i = this.parentNode._kids.indexOf(this);
        if (i >= 0) this.parentNode._kids.splice(i, 1);
        this.parentNode = this.parentElement = null;
      },
      matches(sel) {
        const parts = sel.split(',');
        for (const raw of parts) {
          const s = raw.trim();
          if (!s) continue;
          if (s === 'svg' && this.tagName === 'SVG') return true;
          if (s === 'button' && this.tagName === 'BUTTON') return true;
          if (s === '[role="menuitem"]' && this.getAttribute('role') === 'menuitem') return true;
          if (s === '[data-testid="conversation-row-sidebar"] button' && this.tagName === 'BUTTON' && this.closest('[data-testid="conversation-row-sidebar"]')) return true;
          if (s === '[role="menu"] [role="menuitem"]' && this.getAttribute('role') === 'menuitem' && this.closest('[role="menu"]')) return true;
          if (s === '[data-base-ui-portal] [role="menuitem"]' && this.getAttribute('role') === 'menuitem' && this.closest('[data-base-ui-portal]')) return true;
          if (s === '[data-testid*="overlay-scrollbar"]' && (this.getAttribute('data-testid') || '').includes('overlay-scrollbar')) return true;
          if (s.startsWith('.') && this.className.split(/\s+/).includes(s.slice(1).split('.')[0])) return true;
          const am = s.match(/^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i);
          if (am && (am[2] === undefined ? this.hasAttribute(am[1]) : this.getAttribute(am[1]) === am[2])) return true;
        }
        return false;
      },
      closest(sel) {
        for (let cur = this; cur; cur = cur.parentElement) if (cur.matches(sel)) return cur;
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n._kids) {
            if (c.matches(sel)) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    };
    return el;
  };

  // F-04: Menu items get Borealis dual glyphs while preserving trailing submenu chevron SVG
  const ikSrc = fs.readFileSync(bPath('borealis-icon-kit.js'), 'utf8');
  const rootEl = mkNode('html');
  const bodyEl = mkNode('body');
  const portal = mkNode('div', { 'data-base-ui-portal': '' });
  const menu = mkNode('div', { role: 'menu' });
  const copyLead = mkNode('svg', { width: '16', height: '16', class: 'shrink-0' });
  const copyChev = mkNode('svg', { width: '14', height: '14', class: 'lucide-chevron-right' });
  const copyItem = mkNode('div', { role: 'menuitem', 'data-testid': 'conversation-copy-submenu' }, 'Copy');
  copyItem.appendChild(copyLead); copyItem.appendChild(copyChev);
  const archSvg = mkNode('svg', { width: '16', height: '16' });
  const archItem = mkNode('div', { role: 'menuitem', 'data-testid': 'conversation-archive-menu-item' }, 'Archive');
  archItem.appendChild(archSvg);
  const pinProjSvg = mkNode('svg', { width: '16', height: '16' });
  const pinProjItem = mkNode('div', { role: 'menuitem' }, 'Pin Entire Project');
  pinProjItem.appendChild(pinProjSvg);
  menu.appendChild(copyItem); menu.appendChild(archItem); menu.appendChild(pinProjItem);
  portal.appendChild(menu); bodyEl.appendChild(portal);

  const row = mkNode('div', { 'data-testid': 'conversation-row-sidebar' });
  const rowTitleBtn = mkNode('button', {}, 'Fix archive pipeline');
  const rowHoverArch = mkNode('button', { 'aria-label': 'Archive' });
  rowHoverArch.appendChild(mkNode('svg', { width: '14', height: '14' }));
  row.appendChild(rowTitleBtn); row.appendChild(rowHoverArch);
  bodyEl.appendChild(row);

  const ikDoc = {
    documentElement: rootEl,
    body: bodyEl,
    createElement: (t) => mkNode(t),
    createElementNS: (_ns, t) => mkNode(t),
    querySelectorAll: (s) => bodyEl.querySelectorAll(s),
    querySelector: (s) => bodyEl.querySelector(s),
  };
  const ikWin = { document: ikDoc, __agPrismBorealisModules: {} };
  const ikCtx = vm.createContext({ window: ikWin, globalThis: ikWin, document: ikDoc, Object, Array, Set, Map, String, Boolean, Number, RegExp });
  ikCtx.globalThis = ikWin;
  vm.runInContext(ikSrc, ikCtx);
  const ikCtrl = ikWin.__agPrismBorealisModules.createIconKitController(ikDoc);
  ikCtrl.sync('light', portal);
  ikCtrl.sync('light', row);
  assert.equal(copyLead.getAttribute('data-ag-br-orig-icon-hidden'), '1', 'leading action svg must be hidden');
  assert.equal(copyChev.getAttribute('data-ag-br-orig-icon-hidden'), null, 'trailing submenu chevron must remain visible');
  assert.equal(copyItem.querySelector('[data-micro-dual]')?.getAttribute('data-micro-dual'), 'copy');
  assert.equal(archItem.querySelector('[data-micro-dual]')?.getAttribute('data-micro-dual'), 'archive');
  assert.equal(pinProjItem.querySelector('[data-micro-dual]')?.getAttribute('data-micro-dual'), 'folder-pin');
  assert.equal(rowHoverArch.querySelector('[data-micro-dual]')?.getAttribute('data-micro-dual'), 'archive');
  assert.equal(rowTitleBtn.querySelector('[data-micro-dual]'), null, 'conversation title button must not match action icon');
  ikCtrl.destroy();

  // F-03: borealis-client MO skips overlay-scrollbar & wrapper class churn while fast-routing portal menus
  const clientSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  let moFn = null;
  class SpyMO {
    constructor(cb) { moFn = cb; }
    observe() {}
    disconnect() {}
  }
  const sbRoot = mkNode('div', { 'data-testid': 'conversation-list-sidebar' });
  const sbRow = mkNode('div', { 'data-testid': 'conversation-row-sidebar' });
  const sbWrap = mkNode('div', { class: 'w-full relative' });
  const sbBar = mkNode('div', { 'data-testid': 'overlay-scrollbar' });
  sbWrap.appendChild(sbRow);
  sbRoot.appendChild(sbWrap);
  sbRoot.appendChild(sbBar);
  bodyEl.appendChild(sbRoot);

  const timers = [];
  const calls = { ik: [], sb: 0 };
  const clDoc = {
    hidden: false,
    documentElement: { ...rootEl, setAttribute() {}, getAttribute: () => null, removeAttribute() {}, attributes: [] },
    body: { ...bodyEl, getAttribute: () => null },
    getElementById: () => null,
    createElement: (t) => mkNode(t),
    querySelectorAll: (s) => bodyEl.querySelectorAll(s),
    querySelector: (s) => bodyEl.querySelector(s),
  };
  const clWin = {
    document: clDoc,
    MutationObserver: SpyMO,
    requestAnimationFrame: (fn) => { timers.push(fn); return timers.length; },
    cancelAnimationFrame() {},
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout() {},
    __agPrismBorealisModules: {
      createIconKitController: () => ({ sync: (_p, sc) => calls.ik.push(sc || null), setSuspended() {}, destroy() {} }),
      createIconsStatusController: () => ({ sync: () => { calls.sb += 1; }, setSuspended() {}, destroy() {} }),
    },
  };
  const clCtx = vm.createContext({ window: clWin, globalThis: clWin, document: clDoc, Object, Array, Set, Map, String, Number, Boolean, RegExp, Date });
  clCtx.globalThis = clWin;
  vm.runInContext(clientSrc, clCtx);
  clWin.__agPrismBorealis.init({ borealisHomePreset: 'terracotta' });
  while (timers.length) timers.shift()();
  const baseIk = calls.ik.length, baseSb = calls.sb;
  moFn([
    { type: 'attributes', attributeName: 'class', target: sbBar },
    { type: 'attributes', attributeName: 'class', target: sbWrap },
    { type: 'childList', target: sbWrap, addedNodes: [sbBar], removedNodes: [] },
  ]);
  while (timers.length) timers.shift()();
  assert.equal(calls.ik.length, baseIk, 'overlay-scrollbar and wrapper class noise must not trigger iconKit');
  assert.equal(calls.sb, baseSb, 'overlay-scrollbar and wrapper class noise must not trigger iconsStatus');
  moFn([{ type: 'childList', target: clDoc.body, addedNodes: [portal], removedNodes: [] }]);
  await Promise.resolve();
  while (timers.length) timers.shift()();
  await Promise.resolve();
  assert.ok(calls.ik.includes(portal), 'portal menu mount must fast-route to iconKit with portal scope');
  assert.equal(calls.sb, baseSb, 'portal menu fast-path must not unnecessarily run iconsStatus');
  clWin.__agPrismBorealis.destroy();
});

test('F-15 deadlock guard: shutdown/disable cleans DOM via stop(true), detachAll(true) never hangs on dead CDP, and REMOVE_EXPRESSION purges all Borealis artifacts', async () => {
  const { pathToFileURL } = await import('node:url');
  const { SessionRegistry } = await import(pathToFileURL(path.join(ROOT, 'src', 'daemon', 'session-registry.mjs')).href);
  const { DaemonLoop } = await import(pathToFileURL(path.join(ROOT, 'src', 'daemon', 'daemon-loop.mjs')).href);
  const { configureManagedDaemon } = await import(pathToFileURL(path.join(ROOT, 'scripts', 'agy-dock-entry.mjs')).href);

  // 1) agy-dock-entry shutdown path must call daemon.stop(true)
  const dockEntrySrc = fs.readFileSync(path.join(ROOT, 'scripts', 'agy-dock-entry.mjs'), 'utf8');
  assert.match(dockEntrySrc, /daemon\.stop\(\s*true\b/);

  // 2) SessionRegistry.detachAll(true) evaluates REMOVE_EXPRESSION concurrently and enforces bounded timeout on hung CDP
  const evalExprs = [];
  let closedHealthy = false;
  let closedHung = false;
  const reg = new SessionRegistry({
    getCdp: () => cdp,
    onDetachAllSwarmSessions: async () => {},
    onTeardownEntry: async () => {},
    onCleanupSwarmSubFrames: async () => {},
    onSyncIsolatedHostI18n: async () => {},
    log: () => {},
    redact: (s) => s,
  });
  reg.sessions.set('ws://healthy', {
    targetId: 't-ok',
    session: {
      closed: false,
      evaluate: async (expr) => { evalExprs.push(expr); return { ok: true }; },
      close() { closedHealthy = true; this.closed = true; },
    },
  });
  reg.sessions.set('ws://hung', {
    targetId: 't-hung',
    session: {
      closed: false,
      evaluate: () => new Promise(() => {}),
      close() { closedHung = true; this.closed = true; },
    },
  });
  const t0 = Date.now();
  const keepAlive = setTimeout(() => {}, 3300);
  try {
    await reg.detachAll(true);
  } finally {
    clearTimeout(keepAlive);
  }
  const elapsedMs = Date.now() - t0;
  assert.equal(evalExprs.length, 1, 'healthy session must run REMOVE_EXPRESSION');
  assert.equal(evalExprs[0], cdp.REMOVE_EXPRESSION);
  assert.equal(closedHealthy, true);
  assert.equal(closedHung, true);
  assert.equal(reg.sessions.size, 0);
  assert.ok(elapsedMs < 3200, `detachAll(true) must stay bounded when a session hangs (got ${elapsedMs}ms)`);

  // 3) configureManagedDaemon detects explicit host disable and DaemonLoop.tick runs _detachAll(true)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-f15-cfg-'));
  const hostConfigPath = path.join(tmpDir, 'config.json');
  try {
    fs.writeFileSync(hostConfigPath, JSON.stringify({ plugins: { 'obsidian-prism': { enabled: false } } }), 'utf8');
    let detachedCleanFlag = null;
    const fakeLoop = new DaemonLoop({
      getCdp: () => cdp,
      sessionRegistry: {
        sessions: new Map([['ws://1', {}]]),
        browserSession: null,
        hostFsmState: 'IDLE',
      },
      channelOrchestrator: { swarmManager: { swarmSessions: new Map() } },
      relaunchGuard: { _noPortSinceMs: 0, _hasActiveCdpPort: false },
      invokeIsCurrentOwner: () => true,
      invokeDetachAll: async (clean) => { detachedCleanFlag = clean; },
      invokeStop: async () => {},
    });
    const fakeDaemon = { daemonLoop: fakeLoop, enabledCheck: () => true };
    configureManagedDaemon(fakeDaemon, '1.0.8', { hostConfigPath });
    assert.equal(fakeDaemon.enabledCheck(), false);
    fakeLoop.running = true;
    const tickRes = await fakeLoop.tick();
    assert.equal(tickRes.disabled, true);
    assert.equal(detachedCleanFlag, true, 'explicit disable must invoke _detachAll(true)');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // 4) REMOVE_EXPRESSION thoroughly purges ThemePack + Borealis CSS, runtime, attributes, owned/ag-br-* nodes, shadow styles & restores hidden native icons
  let tpDestroyed = 0;
  let brDestroyed = 0;
  let revoked = 0;
  const makeFakeEl = (id = '', cls = '', attrs = {}, sr = null) => {
    const aMap = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
    if (id) aMap.set('id', id);
    if (cls) aMap.set('class', cls);
    return {
      removed: false,
      hidden: Boolean(aMap.has('hidden')),
      shadowRoot: sr,
      style: { removeProperty() {} },
      get id() { return aMap.get('id') || ''; },
      get className() { return aMap.get('class') || ''; },
      get attributes() { return [...aMap.entries()].map(([name, value]) => ({ name, value })); },
      getAttribute(k) { return aMap.get(k) ?? null; },
      hasAttribute(k) { return aMap.has(k); },
      removeAttribute(k) { aMap.delete(k); },
      remove() { this.removed = true; },
    };
  };
  const cssEl = makeFakeEl('ag-prism-theme-pack-css', '', { 'data-ag-prism-theme-pack-owned': '1' });
  const rtEl = makeFakeEl('ag-prism-theme-pack-runtime');
  const brHero = makeFakeEl('ag-br-account-hero', 'ag-br-account-hero', { 'data-ag-prism-theme-pack-owned': '1' });
  const brStray = makeFakeEl('', 'ag-br-status-slot');
  const nativeSvg = makeFakeEl('', '', { hidden: '', 'data-ag-br-orig-icon-hidden': '1' });
  const pulseStyle = makeFakeEl('ag-br-pulse-ceramic-css');
  const pulseHost = makeFakeEl('ag-prism-pulse-bar', '', { 'data-br-managed': '1' }, { getElementById: (id) => (id === 'ag-br-pulse-ceramic-css' ? pulseStyle : null) });
  const htmlAttrs = new Map([
    ['data-ag-theme-id', 'borealis'],
    ['data-ag-borealis-preset', 'terracotta'],
    ['data-ag-borealis-polarity', 'light'],
    ['data-ag-br-view', 'workspace'],
  ]);
  const rootEl = {
    style: { removeProperty() {} },
    get attributes() { return [...htmlAttrs.entries()].map(([name, value]) => ({ name, value })); },
    getAttribute(k) { return htmlAttrs.get(k) ?? null; },
    removeAttribute(k) { htmlAttrs.delete(k); },
  };
  const allEls = [cssEl, rtEl, brHero, brStray, nativeSvg, pulseHost];
  const docMock = {
    documentElement: rootEl,
    body: null,
    head: null,
    getElementById(id) { return allEls.find((e) => !e.removed && e.id === id) || null; },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    querySelectorAll(sel) {
      const parts = sel.split(',').map((s) => s.trim());
      return allEls.filter((e) => !e.removed && parts.some((p) => {
        if (p === '[data-ag-prism-theme-pack-owned="1"]') return e.getAttribute('data-ag-prism-theme-pack-owned') === '1';
        if (p === '[id^="ag-br-"]') return e.id.startsWith('ag-br-');
        if (p === '[class^="ag-br-"]') return e.className.startsWith('ag-br-');
        if (p === '[class*=" ag-br-"]') return e.className.includes(' ag-br-');
        if (p === '#ag-prism-pulse-bar') return e.id === 'ag-prism-pulse-bar';
        const am = p.match(/^\[([a-z0-9-]+)\]$/i);
        return Boolean(am && e.hasAttribute(am[1]));
      }));
    },
  };
  const sbWin = {
    document: docMock,
    __agPrismThemePack: { destroy() { tpDestroyed += 1; } },
    __agPrismBorealis: { destroy() { brDestroyed += 1; } },
    __agPrismBorealisAssetBridge: { revokeAll() { revoked += 1; } },
  };
  const sbCtx = vm.createContext({ window: sbWin, globalThis: sbWin, document: docMock, CSS: undefined, Array, Set, Map, Object, String, Boolean });
  sbCtx.globalThis = sbWin;
  vm.runInContext(cdp.REMOVE_EXPRESSION, sbCtx);
  assert.equal(tpDestroyed, 1);
  assert.equal(brDestroyed, 1);
  assert.equal(revoked, 1);
  assert.equal(cssEl.removed, true, '#ag-prism-theme-pack-css must be removed');
  assert.equal(rtEl.removed, true, '#ag-prism-theme-pack-runtime must be removed');
  assert.equal(brHero.removed, true, '#ag-br-account-hero must be removed');
  assert.equal(brStray.removed, true, 'stray .ag-br-* node must be removed');
  assert.equal(pulseStyle.removed, true, 'shadow #ag-br-pulse-ceramic-css must be removed');
  assert.equal(pulseHost.hasAttribute('data-br-managed'), false, 'data-br-managed must be stripped');
  assert.equal(nativeSvg.hidden, false, 'hidden native svg must be restored');
  assert.equal(nativeSvg.hasAttribute('data-ag-br-orig-icon-hidden'), false);
  assert.equal(htmlAttrs.size, 0, 'all html[data-ag-theme-id], data-ag-borealis-*, data-ag-br-* must be stripped');
  assert.equal(sbWin.__agPrismThemePack, undefined);
  assert.equal(sbWin.__agPrismBorealis, undefined);
});

test('Stage 1 Batch 2 JS fixes: F-12 unsteer, F-14 pulse focus/hide, F-15 watchdog, F-16/21 subagent & icons, F-17 drawer composer, F-20 wavy collapse', borealisSourceOnly, async () => {
  const readB = (f) => fs.readFileSync(path.join(BOREALIS_SRC_DIR, f), 'utf8');

  // 1) F-14b & F-22a in borealis-prism-compat.js
  const compatSrc = readB('borealis-prism-compat.js');
  assert.match(compatSrc, /PingFang SC.*Microsoft YaHei UI.*Noto Sans SC/);
  assert.equal(compatSrc.includes(':host #context-card[data-pvl="1"]:not([hidden])'), false, '#context-card layout must not drop on [hidden] toggle');
  assert.ok(compatSrc.includes('transition:opacity .12s ease,transform .12s ease!important') || compatSrc.includes('transition:opacity .12s ease,transform .12s ease$!'));

  // 2) F-12 & F-17 in borealis-action-orb.js
  const orbSrc = readB('borealis-action-orb.js');
  assert.match(orbSrc, /p === 'steer' && n === 'running'\)\s*return 'unsteer'/);
  assert.match(orbSrc, /subagent-tab-composer/);
  assert.match(orbSrc, /button\[type="submit"\]/);

  // 3) F-16 & F-21 in borealis-swarm-glyphs.js + borealis-session-masthead.js
  const sgWin = { __agPrismBorealisModules: {} };
  const sgCtx = vm.createContext({ window: sgWin, globalThis: sgWin, Math, Object, Array, String, Number, Boolean, RegExp });
  sgCtx.globalThis = sgWin;
  vm.runInContext(readB('borealis-swarm-glyphs.js'), sgCtx);
  const mkSimpleEl = (ns, tag) => {
    const attrs = new Map();
    return {
      tagName: tag.toUpperCase(), _attrs: attrs, _kids: [],
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      appendChild(c) { this._kids.push(c); return c; },
      querySelectorAll(sel) { return this._kids.filter((k) => k.tagName.toLowerCase() === sel); },
    };
  };
  const sgDoc = { createElementNS: mkSimpleEl };
  const subDoneSvg = sgWin.__agPrismBorealisModules.swarmGlyphs.createStaticSubagentSvg(sgDoc, 'subagent', 'coder', 18);
  assert.equal(subDoneSvg.getAttribute('width'), '18');
  const circles = subDoneSvg.querySelectorAll('circle');
  assert.equal(circles.length, 1, 'completed subagent must render centered optical ring');
  assert.equal(circles[0].getAttribute('cx'), '9');
  assert.equal(circles[0].getAttribute('cy'), '9');
  const paths = subDoneSvg.querySelectorAll('path');
  assert.equal(paths.length, 1);
  assert.equal(paths[0].getAttribute('d'), 'M5.65 9.25L7.95 11.55L12.55 6.45');

  const mhSrc = readB('borealis-session-masthead.js');
  assert.match(mhSrc, /const run = isSubRun\(n\), sz = 18;/);
  assert.match(mhSrc, /subagent-tab-/);
  assert.match(mhSrc, /\.agy-scroll-bottom/);

  // 4) F-14a in borealis-workspace-fx.js
  const wfSrc = readB('borealis-workspace-fx.js');
  assert.match(wfSrc, /isComposerTextTarget/);
  assert.match(wfSrc, /ag-prism-pulse-bar/);

  // 5) F-15 watchdog & F-17 zoneOf in borealis-client.js
  const clSrc = readB('borealis-client.js');
  assert.match(clSrc, /subagent-tab-composer/);
  assert.match(clSrc, /subagent-tab-conversation/);
  assert.match(clSrc, /missBind >= 2/);

  // 6) F-20 & F-10b in borealis-conversation-fx.js
  const cfSrc = readB('borealis-conversation-fx.js');
  assert.match(cfSrc, /subagent-tab-conversation/);
  assert.match(cfSrc, /sa\(wr, 'data-active', 'false'\)/);
  assert.match(cfSrc, /const gk = r\.parentNode \|\| doc\.body;/);
});

test('Perf isolation: subagent drawer zoneOf separates Z_CV/Z_CP from Z_OV, sidebar childList scroll skips duplicate zonedScan, and portal dialog routes to Z_ST', borealisSourceOnly, async () => {
  const vm = await import('node:vm');
  const mkNode = (tag, attrs = {}) => {
    const _attrs = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
    const el = {
      tagName: String(tag || 'div').toUpperCase(), nodeType: 1, _attrs, _kids: [], parentNode: null, parentElement: null, isConnected: true, hidden: false,
      style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
      get children() { return this._kids; },
      get className() { return this._attrs.get('class') || ''; },
      set className(v) { this._attrs.set('class', String(v)); },
      getAttribute(k) { return k === 'class' ? (this.className || null) : (this._attrs.get(k) ?? null); },
      setAttribute(k, v) { this._attrs.set(k, String(v)); },
      removeAttribute(k) { this._attrs.delete(k); },
      hasAttribute(k) { return this._attrs.has(k); },
      appendChild(c) { c.parentNode = c.parentElement = this; this._kids.push(c); return c; },
      matches(sel) {
        for (const raw of String(sel || '').split(',')) {
          const s = raw.trim();
          if (!s) continue;
          if (s.startsWith('.') && this.className.split(/\s+/).includes(s.slice(1).split('.')[0])) return true;
          const am = s.match(/^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i);
          if (am && (am[2] === undefined ? this.hasAttribute(am[1]) : this.getAttribute(am[1]) === am[2])) return true;
        }
        return false;
      },
      closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c; return null; },
      querySelectorAll(sel) { const o = []; const w = (n) => { for (const c of n._kids) { if (c.matches(sel)) o.push(c); w(c); } }; w(this); return o; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    };
    return el;
  };
  const clientSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  let moFn = null;
  class SpyMO {
    constructor(cb) { moFn = cb; }
    observe() {}
    disconnect() {}
  }
  const htmlEl = mkNode('html');
  const bodyEl = mkNode('body');
  htmlEl.appendChild(bodyEl);
  const spBody = mkNode('div', { 'data-side-panel-body': '1' });
  const subConv = mkNode('div', { 'data-testid': 'subagent-tab-conversation' });
  const subConvInner = mkNode('div');
  subConv.appendChild(subConvInner);
  const subComp = mkNode('div', { 'data-testid': 'subagent-tab-composer' });
  const subCompInner = mkNode('div');
  subComp.appendChild(subCompInner);
  spBody.appendChild(subConv);
  spBody.appendChild(subComp);
  const sbList = mkNode('div', { 'data-testid': 'conversation-list-sidebar' });
  const sbCanvas = mkNode('div');
  const sbRow1 = mkNode('div', { 'data-testid': 'conversation-row-sidebar' });
  const sbRow2 = mkNode('div', { 'data-testid': 'conversation-row-sidebar' });
  sbList.appendChild(sbCanvas);
  bodyEl.appendChild(spBody);
  bodyEl.appendChild(sbList);

  const portalDlg = mkNode('div', { 'data-base-ui-portal': '1' });
  const dlg = mkNode('div', { role: 'dialog' });
  const dlgTab = mkNode('div', { 'data-testid': 'settings-main-scroller' });
  dlg.appendChild(dlgTab);
  portalDlg.appendChild(dlg);
  bodyEl.appendChild(portalDlg);

  const timers = [];
  const calls = { ov: 0, cv: 0, cp: 0, pc: 0, ik: [], sb: 0, hsVis: 0, st: 0 };
  const doc = {
    hidden: false,
    documentElement: htmlEl,
    body: bodyEl,
    getElementById: () => null,
    createElement: (t) => mkNode(t),
    querySelectorAll: (s) => htmlEl.querySelectorAll(s),
    querySelector: (s) => htmlEl.querySelector(s),
  };
  const win = {
    document: doc,
    MutationObserver: SpyMO,
    requestAnimationFrame: (fn) => { timers.push(fn); return timers.length; },
    cancelAnimationFrame() {},
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout() {},
    __agPrismBorealisModules: {
      createWorkspaceFxController: () => ({ sync: () => { calls.ov += 1; }, setSuspended() {}, destroy() {} }),
      createConversationFxController: () => ({ sync: () => { calls.cv += 1; }, setSuspended() {}, destroy() {} }),
      createActionOrbController: () => ({ syncDom: () => { calls.cp += 1; }, destroy() {} }),
      createPrismCompatController: () => ({ sync: () => { calls.pc += 1; }, setSuspended() {}, destroy() {} }),
      createHomeStageController: undefined,
      homeStage: { createHomeStageController: () => ({ syncVisibility: () => { calls.hsVis += 1; }, setPolarity() {}, setPreset() {}, setReducedMotion() {}, destroy() {} }) },
      createIconKitController: () => ({ sync: (_p, sc) => calls.ik.push(sc || null), setSuspended() {}, destroy() {} }),
      createIconsStatusController: () => ({ sync: () => { calls.sb += 1; }, setSuspended() {}, destroy() {} }),
      createAccountHeroController: () => ({ sync: () => { calls.st += 1; }, destroy() {} }),
    },
  };
  const ctx = vm.createContext({ window: win, globalThis: win, document: doc, Object, Array, Set, Map, String, Number, Boolean, RegExp, Date });
  ctx.globalThis = win;
  vm.runInContext(clientSrc, ctx);
  win.__agPrismBorealis.init({ borealisHomePreset: 'terracotta' });
  while (timers.length) timers.shift()();
  await Promise.resolve();
  const snap = () => ({
    ov: calls.ov, cv: calls.cv, cp: calls.cp, pc: calls.pc, ik: calls.ik.length, sb: calls.sb, st: calls.st,
    rt: { ...win.__agPrismBorealis.getDebugState().routeTelemetry },
  });

  // 1) Subagent conversation streaming inside [data-side-panel-body] -> ONLY Z_CV (never Z_OV iconsStatus or Z_CP actionOrb/prismCompat)
  const s0 = snap();
  moFn([{ type: 'childList', target: subConvInner, addedNodes: [mkNode('span')], removedNodes: [] }]);
  while (timers.length) timers.shift()();
  await Promise.resolve();
  const s1 = snap();
  assert.ok(s1.cv > s0.cv, 'subagent conversation mutation must trigger conversationFx');
  assert.equal(s1.sb, s0.sb, 'subagent conversation streaming must NOT trigger Z_OV iconsStatus');
  assert.equal(s1.cp, s0.cp, 'subagent conversation streaming must NOT trigger Z_CP actionOrb');
  assert.equal(s1.pc, s0.pc, 'subagent conversation streaming must NOT trigger Z_CP prismCompat');

  // 2) Subagent composer typing inside [data-side-panel-body] -> ONLY Z_CP (never Z_OV iconsStatus or Z_CV conversationFx)
  moFn([{ type: 'childList', target: subCompInner, addedNodes: [mkNode('span')], removedNodes: [] }]);
  while (timers.length) timers.shift()();
  await Promise.resolve();
  const s2 = snap();
  assert.ok(s2.cp > s1.cp, 'subagent composer mutation must trigger actionOrb');
  assert.equal(s2.sb, s1.sb, 'subagent composer mutation must NOT trigger Z_OV iconsStatus');
  assert.equal(s2.cv, s1.cv, 'subagent composer mutation must NOT trigger Z_CV conversationFx');

  // 3) Sidebar virtualizer scroll row insertion -> fastFlush per-row scopes with 0 duplicate zonedScan
  const ikBefore = calls.ik.length;
  sbCanvas.appendChild(sbRow1);
  sbCanvas.appendChild(sbRow2);
  moFn([{ type: 'childList', target: sbCanvas, addedNodes: [sbRow1, sbRow2], removedNodes: [] }]);
  await Promise.resolve();
  while (timers.length) timers.shift()();
  await Promise.resolve();
  const s3 = snap();
  assert.equal(s3.rt.fastFlushes, s2.rt.fastFlushes + 1, 'sidebar virtual scroll must use single fastFlush');
  assert.equal(s3.rt.zonedScans, s2.rt.zonedScans, 'sidebar virtual scroll must NOT duplicate with 80ms zonedScan');
  assert.deepEqual(calls.ik.slice(ikBefore), [sbRow1, sbRow2], 'iconKit fastFlush must scope strictly to newly added rows');
  assert.equal(s3.sb, s2.sb + 1, 'iconsStatus must sync once per fastFlush batch');

  // 4) Settings dialog inside [data-base-ui-portal] must NOT be swallowed by S_MENU -> must reach Z_ST accountHero
  moFn([{ type: 'childList', target: dlgTab, addedNodes: [mkNode('div')], removedNodes: [] }]);
  while (timers.length) timers.shift()();
  await Promise.resolve();
  const s4 = snap();
  assert.ok(s4.st > s3.st, 'settings tab change inside [data-base-ui-portal] must trigger Z_ST');
  win.__agPrismBorealis.destroy();
});

test('Round 2 fixes: R2-12a/12b Orb running-lock & Voice standby, R2-13 theme polLock zero-flash, R2-14 Z_CV homeLeave & ghost-exit', borealisSourceOnly, async () => {
  const vm = await import('node:vm');
  const { createThemeToggleController } = require(path.join(ROOT, 'src', 'runtime', 'theme-toggle.js'));

  const mkEl = (tag = 'div', attrs = {}, rect = { left: 10, top: 20, width: 320, height: 80 }) => {
    const _a = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
    const _ls = new Map();
    const el = {
      tagName: String(tag).toUpperCase(), nodeType: 1, _a, _kids: [], _ls, parentNode: null, parentElement: null,
      isConnected: true, hidden: false, disabled: false, textContent: '', value: undefined,
      style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
      classList: {
        _set() { return new Set(String(_a.get('class') || '').split(/\s+/).filter(Boolean)); },
        add(...cs) { const s = this._set(); cs.forEach((c) => c && s.add(c)); _a.set('class', [...s].join(' ')); },
        remove(...cs) { const s = this._set(); cs.forEach((c) => s.delete(c)); _a.set('class', [...s].join(' ')); },
        contains(c) { return this._set().has(c); },
      },
      get id() { return _a.get('id') || ''; },
      set id(v) { _a.set('id', String(v)); },
      get className() { return _a.get('class') || ''; },
      set className(v) { _a.set('class', String(v)); },
      classList: { contains: (c) => String(_a.get('class') || '').split(/\s+/).includes(c) },
      get attributes() { return [..._a].map(([name, value]) => ({ name, value })); },
      getAttribute(k) { return _a.get(k) ?? null; },
      setAttribute(k, v) { _a.set(k, String(v)); if (k === 'hidden') this.hidden = true; },
      removeAttribute(k) { _a.delete(k); if (k === 'hidden') this.hidden = false; },
      hasAttribute(k) { return _a.has(k); },
      appendChild(c) { c.parentNode = c.parentElement = this; this._kids.push(c); return c; },
      insertBefore(c, r) { c.parentNode = c.parentElement = this; const i = this._kids.indexOf(r); if (i >= 0) this._kids.splice(i, 0, c); else this._kids.push(c); return c; },
      remove() { if (this.parentNode) { const i = this.parentNode._kids.indexOf(this); if (i >= 0) this.parentNode._kids.splice(i, 1); } this.parentNode = this.parentElement = null; this.isConnected = false; },
      cloneNode(deep) { const cl = mkEl(this.tagName, Object.fromEntries(_a), rect); cl.textContent = this.textContent; if (deep) for (const k of _kidsOf(this)) cl.appendChild(k.cloneNode(true)); return cl; },
      addEventListener(n, f) { if (!_ls.has(n)) _ls.set(n, []); _ls.get(n).push(f); },
      removeEventListener(n, f) { const arr = _ls.get(n) || []; const i = arr.indexOf(f); if (i >= 0) arr.splice(i, 1); },
      dispatchEvent(ev) { for (const f of [...(_ls.get(ev.type) || [])]) f(ev); },
      click() { this.clicked = (this.clicked || 0) + 1; this.dispatchEvent({ type: 'click', target: this, preventDefault() {}, stopPropagation() {} }); },
      getBoundingClientRect: () => ({ ...rect, right: rect.left + rect.width, bottom: rect.top + rect.height }),
      checkVisibility: () => !el.hidden && el.style.display !== 'none',
      matches(sel) {
        for (const raw of String(sel || '').split(',')) {
          let s = raw.trim();
          if (!s) continue;
          const notMatches = [...s.matchAll(/:not\(([^)]+)\)/g)];
          if (notMatches.length) {
            s = s.replace(/:not\([^)]+\)/g, '').trim();
            if (notMatches.some((m) => this.matches(m[1]))) continue;
          }
          if (s.startsWith('.') && this.className.split(/\s+/).includes(s.slice(1).split('.')[0])) return true;
          if (/^button/i.test(s) && this.tagName !== 'BUTTON') continue;
          const br = s.replace(/^button/i, '');
          const am = br.match(/^\[([a-z0-9-]+)(?:(\*)?="([^"]*)"\s*(i)?)?\]$/i);
          if (am) {
            const val = this.getAttribute(am[1]);
            if (val === null) continue;
            if (am[3] === undefined) return true;
            if (am[2] === '*') {
              const hit = am[4] ? val.toLowerCase().includes(am[3].toLowerCase()) : val.includes(am[3]);
              if (hit) return true;
            } else if (am[4] ? val.toLowerCase() === am[3].toLowerCase() : val === am[3]) return true;
          }
        }
        return false;
      },
      closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c; return null; },
      querySelectorAll(sel) { const o = []; const w = (n) => { for (const c of n._kids) { if (c.matches(sel)) o.push(c); w(c); } }; w(this); return o; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    };
    const _kidsOf = (x) => x._kids;
    return el;
  };

  // 1) R2-12a + R2-12b: Action Orb stops false running lock & renders Voice standby on empty composer
  const orbSrc = fs.readFileSync(bPath('borealis-action-orb.js'), 'utf8');
  const orbDoc = {
    hidden: false, documentElement: mkEl('html'), body: mkEl('body'),
    createElement: (t) => mkEl(t), createElementNS: (_n, t) => mkEl(t),
    querySelectorAll: (s) => orbDoc.body.querySelectorAll(s), querySelector: (s) => orbDoc.body.querySelector(s),
    addEventListener() {}, removeEventListener() {},
  };
  const convView = mkEl('div', { 'data-testid': 'conversation-view' });
  const offSpin = mkEl('span', { 'data-testid': 'status-loading-spinner', 'data-ag-offscreen': '1' });
  const repSpin = mkEl('span', { class: 'animate-spin', 'data-ag-br-status-replaced': '1' });
  const selRow = mkEl('div', { 'data-testid': 'conversation-row-sidebar', 'data-selected': 'true', 'data-ag-cs-row-running': '1' });
  const compBox = mkEl('div', { 'data-testid': 'agent-input-box' });
  const footer = mkEl('div', { class: 'agy-composer-footer' });
  const ed = mkEl('div', { contenteditable: 'true' });
  const cancelBtn = mkEl('button', { 'data-testid': 'input-cancel-button', hidden: '' });
  cancelBtn.hidden = true;
  const voicePill = mkEl('span', { 'data-testid': 'voice-live-pill' });
  const voiceStart = mkEl('button', { 'data-testid': 'voice-start-button', 'aria-label': 'Start Voice mode' });
  voicePill.appendChild(voiceStart);
  footer.appendChild(cancelBtn);
  footer.appendChild(voicePill);
  compBox.appendChild(ed);
  compBox.appendChild(footer);
  convView.appendChild(offSpin);
  convView.appendChild(repSpin);
  convView.appendChild(compBox);
  orbDoc.body.appendChild(selRow);
  orbDoc.body.appendChild(convView);

  let homeSendCalls = 0;
  const orbWin = {
    document: orbDoc, __agPrismBorealisModules: {},
    __agBrTriggerHomeSend: () => { homeSendCalls += 1; },
    setTimeout, clearTimeout,
  };
  const orbCtx = vm.createContext({ window: orbWin, globalThis: orbWin, document: orbDoc, Object, Array, Set, Map, String, Number, Boolean, RegExp, Math, Date });
  orbCtx.globalThis = orbWin;
  vm.runInContext(orbSrc, orbCtx);
  const orb = orbWin.__agPrismBorealisModules.createActionOrbController({
    isReducedMotion: () => true, isSuspended: () => false, getPreset: () => 'terracotta', getPolarity: () => 'light', triggerSendRipple() {},
  });
  orb.syncDom();
  const slot = compBox.querySelector('.ag-br-orb-slot');
  const orbBtn = compBox.querySelector('[data-testid="borealis-action-orb"]');
  assert.equal(slot.getAttribute('data-orb-state'), 'voice', 'empty idle composer with hidden cancel & stale spinners must enter voice standby, not running');
  assert.equal(orbBtn.getAttribute('aria-label'), 'Start Voice mode');
  assert.equal(slot.getAttribute('data-voice-live'), null);
  assert.equal(orb.hasActive(), false);
  orbBtn.click();
  assert.equal(voiceStart.clicked, 1, 'clicking idle voice orb must forward click to native voice-start-button');

  // Typing draft switches voice -> ready; clearing switches ready -> voice
  ed.textContent = 'hello';
  orb.syncDom();
  assert.equal(slot.getAttribute('data-orb-state'), 'ready');
  ed.textContent = '';
  orb.syncDom();
  assert.equal(slot.getAttribute('data-orb-state'), 'voice');

  // Visible cancel button enters running -> hiding cancel immediately returns from running -> settling
  cancelBtn.removeAttribute('hidden');
  orb.syncDom();
  assert.equal(slot.getAttribute('data-orb-state'), 'running');
  assert.equal(orb.hasActive(), true);
  cancelBtn.setAttribute('hidden', '');
  orb.syncDom();
  assert.equal(slot.getAttribute('data-orb-state'), 'settling', 'hiding input-cancel-button must settle orb immediately');
  assert.equal(orb.hasActive(), false);

  // Home send double-insurance triggers __agBrTriggerHomeSend
  const homeWrap = mkEl('div', { class: 'agy-home' });
  convView.remove();
  homeWrap.appendChild(compBox);
  orbDoc.body.appendChild(homeWrap);
  ed.textContent = 'go';
  orb.syncDom();
  assert.equal(slot.getAttribute('data-orb-state'), 'ready');
  orbBtn.click();
  assert.equal(homeSendCalls, 1, 'clicking ready orb in Home must invoke __agBrTriggerHomeSend');
  orb.destroy();

  // 2) R2-13: theme-toggle persists eO synchronously inside ViewTransition commit & borealis-client polLock rejects stale echo
  const tgDoc = mkEl('document');
  tgDoc.documentElement = mkEl('html');
  tgDoc.body = mkEl('body', { class: 'theme-dark' });
  tgDoc.createElement = (t) => mkEl(t);
  tgDoc.querySelector = () => null;
  let resolveVt;
  tgDoc.startViewTransition = (cb) => { cb(); return { ready: Promise.resolve(), finished: new Promise((r) => { resolveVt = r; }) }; };
  const tgCfg = { themeOverride: 'dark', language: 'en', performanceMode: 'balanced' };
  const eOCalls = [];
  const tgWin = { innerWidth: 1280, innerHeight: 800, dispatchEvent() {} };
  const tgCtl = createThemeToggleController({
    W: tgWin, D: tgDoc, gC: () => tgCfg, sO: (v) => { tgCfg.themeOverride = v; }, gL: () => 'en',
    isD: () => false, mR: () => false, aR: () => {}, eO: (v) => { eOCalls.push(v); tgCfg.themeOverride = v; },
    oT: () => {}, gM: (fn) => fn(), sA: (e, k, v) => e.setAttribute(k, v),
  });
  tgWin.__agPrismToggleTheme('light');
  assert.deepEqual(eOCalls, ['light'], 'theme-toggle must persist eO(nv) immediately in cm() BEFORE vt.finished resolves');
  resolveVt();
  await Promise.resolve();

  const clSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  const clHtml = mkEl('html');
  const clDoc = {
    hidden: false, documentElement: clHtml, body: mkEl('body'),
    getElementById: () => null, createElement: (t) => mkEl(t),
    querySelectorAll: () => [], querySelector: () => null,
    addEventListener() {}, removeEventListener() {},
    startViewTransition: (cb) => { cb(); return { ready: Promise.resolve(), finished: Promise.resolve() }; },
  };
  let nowT = 20000;
  const clWin = {
    document: clDoc,
    __agPrismSetting() {},
    __agPrismToggleTheme: (p) => { clWin._lastPol = p; clWin._sw?.({ detail: { resolvedTheme: p } }); },
    addEventListener: (ev, fn) => { if (ev === 'ag-prism-theme-switch') clWin._sw = fn; },
    removeEventListener() {},
    __agPrismBorealisCss: 'html{color:inherit}',
    __agPrismBorealisModules: {},
  };
  const clCtx = vm.createContext({
    window: clWin, globalThis: clWin, document: clDoc, MutationObserver: class { observe() {} disconnect() {} },
    Date: { now: () => nowT }, JSON, Map, Set, Object, String, Boolean, Number, Math, setTimeout, clearTimeout,
  });
  clCtx.globalThis = clWin;
  vm.runInContext(clSrc, clCtx);
  clWin.__agPrismBorealis.syncConfig({ themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light' });
  clWin.__agPrismBorealis.setHomePreset('deep_night', { syncPolarity: true });
  assert.equal(clHtml.getAttribute('data-ag-borealis-polarity'), 'dark');
  // Stale config push arrives while lock active -> MUST stay dark (no flash-back)
  clWin.__agPrismBorealis.syncConfig({ themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light' });
  assert.equal(clHtml.getAttribute('data-ag-borealis-polarity'), 'dark', 'polLock must block stale light config flash-back');
  assert.equal(clHtml.getAttribute('data-ag-borealis-preset'), 'deep_night');
  clWin.__agPrismBorealis.destroy();

  // 3) R2-14: workspaceFx static exit ghost clone on card removal (0 innerHTML)
  const fxSrc = fs.readFileSync(bPath('borealis-workspace-fx.js'), 'utf8');
  let fxMoCb = null;
  class FxSpyMO { constructor(cb) { fxMoCb = cb; } observe() {} disconnect() {} }
  const fxDoc = {
    documentElement: mkEl('html'), body: mkEl('body'),
    getElementById: () => null, createElement: (t) => mkEl(t), createElementNS: (_n, t) => mkEl(t),
    querySelectorAll: (s) => fxDoc.body.querySelectorAll(s), querySelector: (s) => fxDoc.body.querySelector(s),
    addEventListener() {}, removeEventListener() {},
  };
  const qCard = mkEl('div', { id: 'q-orig', 'data-testid': 'queued-messages-card' }, { left: 100, top: 700, width: 420, height: 64 });
  fxDoc.body.appendChild(qCard);
  const fxTimers = [];
  const fxST = (fn) => { fxTimers.push(fn); return fxTimers.length; };
  const fxWin = {
    document: fxDoc, MutationObserver: FxSpyMO, setTimeout: fxST, clearTimeout() {},
    getComputedStyle: () => ({ backgroundColor: 'rgb(255, 255, 255)', color: 'rgb(24, 25, 28)', borderRadius: '16px', boxShadow: 'none', padding: '8px', fontFamily: 'sans-serif' }),
    addEventListener() {}, removeEventListener() {},
  };
  const fxCtx = vm.createContext({
    window: fxWin, globalThis: fxWin, document: fxDoc, MutationObserver: FxSpyMO,
    setTimeout: fxST, clearTimeout() {},
    Object, Array, Set, Map, WeakMap, String, Number, Boolean, Math, Date,
  });
  fxCtx.globalThis = fxWin;
  vm.runInContext(fxSrc, fxCtx);
  const fxCtl = fxWin.__agPrismBorealisModules.createWorkspaceFxController({ isSuspended: () => false });
  fxCtl.sync();
  qCard.remove();
  fxMoCb([{ addedNodes: [], removedNodes: [qCard] }]);
  const ghost = fxDoc.body.querySelector('.ag-br-ghost-exit');
  assert.ok(ghost, 'removing queued-messages-card must spawn fixed .ag-br-ghost-exit clone');
  assert.equal(ghost.getAttribute('id'), null, 'exit ghost must strip duplicate id');
  assert.equal(ghost.style.width, '420px');
  while (fxTimers.length) fxTimers.shift()();
  assert.equal(fxDoc.body.querySelector('.ag-br-ghost-exit'), null, 'exit ghost must auto-remove after animation');
  fxCtl.destroy();
});

test('Round 3 fixes: B1 pv-rail macro, B2/B3 client+orb sync & silent voice, U2b icon-kit sizes', borealisSourceOnly, async () => {
  const vm = await import('node:vm');
  const mkNode = (tag = 'div', attrs = {}) => {
    const _a = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
    const _ls = new Map();
    const n = {
      tagName: String(tag).toUpperCase(), nodeType: 1, _a, _kids: [], _ls,
      parentNode: null, parentElement: null, isConnected: true, hidden: false, disabled: false, textContent: '', value: undefined,
      style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
      get id() { return _a.get('id') || ''; },
      set id(v) { _a.set('id', String(v)); },
      get className() { return _a.get('class') || ''; },
      set className(v) { _a.set('class', String(v)); },
      classList: { contains: (c) => String(_a.get('class') || '').split(/\s+/).includes(c) },
      get children() { return this._kids; },
      get firstChild() { return this._kids[0] || null; },
      get lastChild() { return this._kids[this._kids.length - 1] || null; },
      get attributes() { return [..._a].map(([name, value]) => ({ name, value })); },
      getAttribute(k) { return _a.get(k) ?? null; },
      setAttribute(k, v) { _a.set(k, String(v)); if (k === 'hidden') this.hidden = true; },
      removeAttribute(k) { _a.delete(k); if (k === 'hidden') this.hidden = false; },
      hasAttribute(k) { return _a.has(k); },
      appendChild(c) { c.parentNode = c.parentElement = this; this._kids.push(c); return c; },
      insertBefore(c, r) { c.parentNode = c.parentElement = this; const i = this._kids.indexOf(r); if (i >= 0) this._kids.splice(i, 0, c); else this._kids.push(c); return c; },
      remove() { if (this.parentNode) { const i = this.parentNode._kids.indexOf(this); if (i >= 0) this.parentNode._kids.splice(i, 1); } this.parentNode = this.parentElement = null; this.isConnected = false; },
      addEventListener(k, f) { if (!_ls.has(k)) _ls.set(k, []); _ls.get(k).push(f); },
      removeEventListener(k, f) { const a = _ls.get(k) || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); },
      dispatchEvent(ev) { for (const f of [...(_ls.get(ev.type) || [])]) f(ev); },
      click() { this.clicked = (this.clicked || 0) + 1; this.dispatchEvent({ type: 'click', target: this, preventDefault() {}, stopPropagation() {} }); },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 38, height: 38, right: 38, bottom: 38 }),
      checkVisibility: () => !n.hidden && n.style.display !== 'none',
      matches(sel) {
        const hitOne = (el, s) => {
          if (!el || !s) return false;
          if (s.startsWith('#')) return el.id === s.slice(1);
          if (s.startsWith('.')) return el.className.split(/\s+/).includes(s.slice(1).split('.')[0]);
          if (/^[a-z0-9-]+$/i.test(s)) return el.tagName === s.toUpperCase();
          const m = s.match(/^([a-z0-9-]+)?\[([a-z0-9-]+)(?:(\^|\*)?="([^"]*)")?\]$/i);
          if (!m || (m[1] && el.tagName !== m[1].toUpperCase())) return false;
          const v = el.getAttribute(m[2]);
          if (v === null) return false;
          return m[4] === undefined ? true : (m[3] === '^' ? v.startsWith(m[4]) : (m[3] === '*' ? v.includes(m[4]) : v === m[4]));
        };
        for (const raw of String(sel || '').split(',')) {
          const pts = raw.trim().replace(/:not\([^)]+\)/g, '').split(/\s+/).filter(Boolean);
          if (!pts.length || !hitOne(this, pts[pts.length - 1])) continue;
          let cur = this, ok = true;
          for (let i = pts.length - 2; i >= 0; i -= 1) {
            cur = cur.parentElement;
            while (cur && !hitOne(cur, pts[i])) cur = cur.parentElement;
            if (!cur) { ok = false; break; }
          }
          if (ok) return true;
        }
        return false;
      },
      closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c; return null; },
      querySelectorAll(sel) { const o = []; const w = (x) => { for (const c of x._kids) { if (c.matches(sel)) o.push(c); w(c); } }; w(this); return o; },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      getElementById(id) { return this.querySelector(`#${id}`); },
    };
    return n;
  };

  // 1) B1: prismCompat mkPulse hides .pv-rail and never emits .pv-qrowrail
  const pcSrc = fs.readFileSync(bPath('borealis-prism-compat.js'), 'utf8');
  const sr = mkNode('div');
  const bar = mkNode('div', { class: 'bar' });
  const card = mkNode('div', { id: 'context-card', 'data-pvl': '1' });
  sr.appendChild(bar); sr.appendChild(card);
  const pulseHost = mkNode('div', { id: 'ag-prism-pulse-bar' });
  pulseHost.shadowRoot = sr;
  const pcDoc = { documentElement: mkNode('html'), body: mkNode('body'), createElement: (t) => mkNode(t), querySelectorAll: (s) => (s.includes('ag-prism-pulse-bar') ? [pulseHost] : []) };
  const pcWin = { document: pcDoc, __agPrismBorealisModules: {} };
  const pcCtx = vm.createContext({ window: pcWin, globalThis: pcWin, document: pcDoc, Object, Array, Set, Map, String, Boolean, Number, Math, parseFloat });
  pcCtx.globalThis = pcWin;
  vm.runInContext(pcSrc, pcCtx);
  const pc = pcWin.__agPrismBorealisModules.createPrismCompatController(pcDoc);
  pc.sync('light', false);
  const pulseStyle = sr.getElementById('ag-br-pulse-ceramic-css');
  assert.ok(pulseStyle && pulseStyle.textContent.includes(':host .pv-rail,:host #context-card .pv-rail'), 'mkPulse must hide .pv-rail cleanly');
  assert.equal(pulseStyle.textContent.includes('.pv-qrowrail'), false, 'mkPulse must never emit typo selector .pv-qrowrail');
  pc.destroy();

  // 2) B2 & B3: borealis-client MO removedNodes .agy-home + dark transition setPreset before setPolarity
  const clSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  let clMo = null;
  class ClMO { constructor(cb) { clMo = cb; } observe() {} disconnect() {} }
  const hsCalls = [];
  const clHtml = mkNode('html');
  const clDoc = {
    hidden: false, documentElement: clHtml, body: mkNode('body'),
    getElementById: () => null, createElement: (t) => mkNode(t),
    querySelectorAll: () => [], querySelector: () => null,
    addEventListener() {}, removeEventListener() {},
  };
  const clWin = {
    document: clDoc, MutationObserver: ClMO, __agPrismSetting() {},
    __agPrismBorealisCss: 'html{color:inherit}',
    addEventListener: (ev, fn) => { if (ev === 'ag-prism-theme-switch') clWin._sw = fn; },
    removeEventListener() {},
    __agPrismBorealisModules: {
      homeStage: {
        createHomeStageController: () => ({
          setPolarity: (p) => hsCalls.push(['setPolarity', p]),
          setPreset: (p) => hsCalls.push(['setPreset', p]),
          setReducedMotion() {}, syncVisibility: () => hsCalls.push(['syncVisibility']),
          getDebugState: () => ({ homeVisible: true }), destroy() {},
        }),
      },
    },
  };
  const clCtx = vm.createContext({ window: clWin, globalThis: clWin, document: clDoc, MutationObserver: ClMO, Date, JSON, Map, Set, Object, String, Boolean, Number, Math, setTimeout, clearTimeout });
  clCtx.globalThis = clWin;
  vm.runInContext(clSrc, clCtx);
  clWin.__agPrismBorealis.syncConfig({ themeId: 'borealis', borealisHomePreset: 'terracotta', themeOverride: 'light' });
  hsCalls.length = 0;
  clWin._sw({ detail: { resolvedTheme: 'dark' } });
  const iPre = hsCalls.findIndex(([k, v]) => k === 'setPreset' && v === 'terracotta');
  const iPol = hsCalls.findIndex(([k, v]) => k === 'setPolarity' && v === 'dark');
  assert.ok(iPre >= 0 && iPol >= 0, 'dark theme switch must keep selected studio preset and sync dark polarity to homeStage');
  const beforeRem = hsCalls.filter(([k]) => k === 'syncVisibility').length;
  const remHome = mkNode('div', { class: 'agy-home' });
  clMo([{ type: 'childList', target: clDoc.body, addedNodes: [], removedNodes: [remHome] }]);
  assert.ok(hsCalls.filter(([k]) => k === 'syncVisibility').length > beforeRem, 'removing .agy-home must synchronously invoke homeStage.syncVisibility()');
  clWin.__agPrismBorealis.destroy();

  // 3) B2 & voice silent: action-orb dormant voice stops rAF, hover wakes rAF, click before debounce sends in Home
  const orbSrc = fs.readFileSync(bPath('borealis-action-orb.js'), 'utf8');
  const orbDoc = { hidden: false, documentElement: mkNode('html'), body: mkNode('body'), createElement: (t) => mkNode(t), createElementNS: (_n, t) => mkNode(t), querySelectorAll: (s) => orbDoc.body.querySelectorAll(s), querySelector: (s) => orbDoc.body.querySelector(s), addEventListener() {}, removeEventListener() {} };
  const homeHost = mkNode('div', { class: 'agy-home' });
  const comp = mkNode('div', { 'data-testid': 'agent-input-box' });
  const lex = mkNode('div', { 'data-lexical-editor': 'true', contenteditable: 'true' });
  const vsBtn = mkNode('button', { 'data-testid': 'voice-start-button' });
  comp.appendChild(lex); comp.appendChild(vsBtn); homeHost.appendChild(comp); orbDoc.body.appendChild(homeHost);
  let rafSeq = 1, sends = 0;
  const rafQ = new Map();
  const orbWin = {
    document: orbDoc, __agPrismBorealisModules: {}, __agBrTriggerHomeSend: () => { sends += 1; },
    requestAnimationFrame: (fn) => { const id = rafSeq++; rafQ.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { rafQ.delete(id); },
    setTimeout, clearTimeout,
  };
  let perfT = 1000;
  const orbCtx = vm.createContext({ window: orbWin, globalThis: orbWin, document: orbDoc, Object, Array, Set, Map, String, Number, Boolean, RegExp, Math, Date, performance: { now: () => perfT } });
  orbCtx.globalThis = orbWin;
  vm.runInContext(orbSrc, orbCtx);
  const orb = orbWin.__agPrismBorealisModules.createActionOrbController({ isReducedMotion: () => false, isSuspended: () => false, getPreset: () => 'terracotta', getPolarity: () => 'light', triggerSendRipple() {} });
  orb.syncDom();
  const orbSlot = comp.querySelector('.ag-br-orb-slot'), orbBtn = comp.querySelector('[data-testid="borealis-action-orb"]');
  assert.equal(orbSlot.getAttribute('data-orb-state'), 'voice');
  perfT += 500;
  while (rafQ.size) { const [id, fn] = rafQ.entries().next().value; rafQ.delete(id); perfT += 40; fn(perfT); }
  assert.equal(orb.getStateSummary().rafActive, false, 'dormant non-hovered voice orb must settle and stop rAF loop');
  orbBtn.dispatchEvent({ type: 'pointerenter' });
  assert.equal(orb.getStateSummary().rafActive, true, 'hovering dormant voice orb must wake rAF aurora');
  lex.textContent = 'hello home';
  orbBtn.click();
  assert.equal(sends, 1, 'clicking orb in Home with draft before 80ms syncDom debounce must promote state and call __agBrTriggerHomeSend');
  orb.destroy();

  // 4) U2b: borealis-icon-kit enlarged dimensions
  const ikSrc = fs.readFileSync(bPath('borealis-icon-kit.js'), 'utf8');
  const ikBody = mkNode('div');
  const setNav = mkNode('div', { 'data-testid': 'settings-sidebar' });
  const setItem = mkNode('button', { 'data-testid': 'settings-nav-item-general' }); setNav.appendChild(setItem);
  const ovPanel = mkNode('div', { 'data-testid': 'overview-panel' });
  const ovRow = mkNode('div', { 'data-testid': 'overview-panel-row-diff' }); ovRow.appendChild(mkNode('svg')); ovPanel.appendChild(ovRow);
  const sbTog = mkNode('button', { 'data-testid': 'sidebar-toggle' });
  const gemBtn = mkNode('button', { 'data-testid': 'ag-prism-dock-trigger' });
  const srchBtn = mkNode('button', { 'data-testid': 'sidebar-search-button' });
  const filtBtn = mkNode('button', { 'data-testid': 'conversation-filter-button' });
  const menuWrap = mkNode('div', { role: 'menu' });
  const menuItem = mkNode('div', { role: 'menuitem', 'aria-label': 'Archive' }); menuItem.appendChild(mkNode('svg')); menuWrap.appendChild(menuItem);
  const ppProjBtn = mkNode('button', { class: 'ag-prism-part-proj-btn', 'aria-expanded': 'true' });
  const ppProjIcon = mkNode('span', { class: 'ag-prism-part-proj-icon' }); ppProjIcon.appendChild(mkNode('svg')); ppProjBtn.appendChild(ppProjIcon);
  [setNav, ovPanel, sbTog, gemBtn, srchBtn, filtBtn, menuWrap, ppProjBtn].forEach((x) => ikBody.appendChild(x));
  const ikDoc = { documentElement: mkNode('html'), body: ikBody, createElement: (t) => mkNode(t), createElementNS: (_n, t) => mkNode(t), querySelectorAll: (s) => ikBody.querySelectorAll(s), querySelector: (s) => ikBody.querySelector(s) };
  const ikWin = { document: ikDoc, __agPrismBorealisModules: {} };
  const ikCtx = vm.createContext({ window: ikWin, globalThis: ikWin, document: ikDoc, Object, Array, Set, Map, String, Boolean, Number, RegExp });
  ikCtx.globalThis = ikWin;
  vm.runInContext(ikSrc, ikCtx);
  const ik = ikWin.__agPrismBorealisModules.createIconKitController(ikDoc);
  ik.sync('light');
  const getSz = (host) => host.querySelector('svg[data-ag-br-kit-svg="1"]')?.getAttribute('width');
  assert.equal(getSz(setItem), '19', 'settings nav icon must be 19px');
  assert.equal(getSz(ovRow), '17', 'overview row icon must be 17px');
  assert.equal(getSz(sbTog), '18', 'sidebar toggle icon must be 18px');
  assert.equal(getSz(gemBtn), '19', 'topbar prism gem icon must be 19px');
  assert.equal(getSz(srchBtn), '17', 'sidebar search icon must be 17px');
  assert.equal(getSz(filtBtn), '16', 'filter icon must be 16px');
  assert.equal(getSz(menuItem), '18', 'context menu item icon must be 18px');
  assert.equal(getSz(ppProjIcon), '17', 'Ch17 project folder icon must match native 17px');
  assert.equal(ppProjIcon.getAttribute('data-ag-br-proj-open'), '1', 'Ch17 project folder icon must track aria-expanded');
  ik.destroy();

  // 5) R4: borealis-icons-status tags localized timestamps (<= 18 chars) & Ch17 pin under active status
  const isSrc = fs.readFileSync(bPath('borealis-icons-status.js'), 'utf8');
  const sbBody = mkNode('div');
  const natRow = mkNode('div', { 'data-testid': 'conversation-row-sidebar', 'data-ag-cs-row-running': '1' });
  const natTm = mkNode('span'); natTm.textContent = '12 mins ago';
  const natSp = mkNode('span', { 'data-testid': 'status-loading-spinner' });
  natRow.appendChild(natTm); natRow.appendChild(natSp);
  const ppRow = mkNode('button', { class: 'ag-prism-part-conv-row', 'data-ag-pp-waiting': '1' });
  const ppMeta = mkNode('span', { class: 'ag-prism-part-conv-meta' });
  const ppPin = mkNode('span', { class: 'ag-prism-part-pin' }); ppPin.appendChild(mkNode('svg'));
  const ppTm = mkNode('span', { class: 'ag-prism-part-conv-time' }); ppTm.textContent = 'Yesterday';
  ppMeta.appendChild(ppPin); ppMeta.appendChild(ppTm); ppRow.appendChild(ppMeta);
  sbBody.appendChild(natRow); sbBody.appendChild(ppRow);
  const isDoc = { documentElement: mkNode('html'), body: sbBody, createElement: (t) => mkNode(t), createElementNS: (_n, t) => mkNode(t), querySelectorAll: (s) => sbBody.querySelectorAll(s), querySelector: (s) => sbBody.querySelector(s), addEventListener() {}, removeEventListener() {} };
  const isWin = {
    document: isDoc,
    __agPrismBorealisModules: {},
    __agPrismBorealisKitEngine: {
      SidebarStatusEngine: class {
        constructor() { this.m = new Map(); }
        registerThread(id, slot) { this.m.set(id, { state: 'idle', slotEl: slot }); }
        getThreadState(id) { return this.m.get(id)?.state || 'idle'; }
        setThreadState(id, st) { const r = this.m.get(id); if (r) r.state = st; }
        beginSettle() {}
        setTheme() {}
        setSuspended() {}
        syncRafLoop() {}
        refreshReducedMotion() {}
        destroyAll() {}
      },
    },
    addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
  };
  const isCtx = vm.createContext({ window: isWin, globalThis: isWin, document: isDoc, Object, Array, Set, Map, WeakMap, String, Boolean, Number, Math, Date, RegExp, setTimeout, clearTimeout });
  isCtx.globalThis = isWin;
  vm.runInContext(isSrc, isCtx);
  const stCtrl = isWin.__agPrismBorealisModules.createIconsStatusController(isDoc, { isSuspended: () => false });
  stCtrl.sync('light', false);
  assert.equal(natRow.getAttribute('data-ag-br-row-active-status'), '1');
  assert.equal(natTm.getAttribute('data-ag-br-row-time'), '1', 'localized "12 mins ago" timestamp must be tagged for hiding');
  assert.equal(ppRow.getAttribute('data-ag-br-row-active-status'), '1');
  assert.equal(ppTm.getAttribute('data-ag-br-row-time'), '1', 'Ch17 conv time must be tagged under waiting state');
  assert.equal(ppPin.getAttribute('data-ag-br-row-time'), '1', 'Ch17 pin inside conv-meta must be tagged to prevent crowding');
  stCtrl.destroy();

  // 6) R4: conversation-fx mounts 18x18 3-state Todo glyphs (SidebarStatusEngine arc / 8-scallop done / hollow pending) & stops idle arc
  const cfxSrc = fs.readFileSync(bPath('borealis-conversation-fx.js'), 'utf8');
  const cvBody = mkNode('div');
  const cvWrap = mkNode('div', { 'data-testid': 'conversation-view' });
  const planCard = mkNode('div', { 'data-testid': 'step-plan-card' });
  const tdDone = mkNode('div', { 'data-testid': 'step-plan-item', 'data-status': 'done' });
  const tdRun = mkNode('div', { 'data-testid': 'step-plan-item', 'data-status': 'in_progress' });
  const tdPend = mkNode('div', { 'data-testid': 'step-plan-item', 'data-status': 'pending' });
  [tdDone, tdRun, tdPend].forEach((n) => { n.appendChild(mkNode('svg')); planCard.appendChild(n); });
  cvWrap.appendChild(planCard); cvBody.appendChild(cvWrap);
  const cfxDoc = { documentElement: mkNode('html'), body: cvBody, createElement: (t) => mkNode(t), createElementNS: (_n, t) => mkNode(t), querySelectorAll: (s) => cvBody.querySelectorAll(s), querySelector: (s) => cvBody.querySelector(s) };
  const engCalls = [];
  let engInst = null;
  const cfxWin = {
    document: cfxDoc,
    __agPrismBorealisModules: {},
    __agPrismBorealisKitEngine: {
      SidebarStatusEngine: class {
        constructor() { this.entries = new Map(); engInst = this; }
        registerThread(id, el, st) { this.entries.set(id, { slotEl: el, state: st }); engCalls.push(['reg', id, st]); }
        setThreadState(id, st) { const r = this.entries.get(id); if (r) r.state = st; engCalls.push(['set', id, st]); }
        clearSettleTimer() {}
        syncRafLoop() { engCalls.push(['syncRaf', this.entries.size]); }
        setTheme() {}
        refreshReducedMotion() {}
        destroy() { engCalls.push(['destroy']); this.entries.clear(); }
      },
    },
    setTimeout, clearTimeout,
  };
  const cfxCtx = vm.createContext({ window: cfxWin, globalThis: cfxWin, document: cfxDoc, Object, Array, Set, Map, WeakMap, WeakSet, String, Boolean, Number, Math, Date, RegExp, setTimeout, clearTimeout });
  cfxCtx.globalThis = cfxWin;
  vm.runInContext(cfxSrc, cfxCtx);
  const cfx = cfxWin.__agPrismBorealisModules.createConversationFxController(cfxDoc, { isSuspended: () => false });
  cfx.sync('light', false);
  assert.equal(tdDone.getAttribute('data-ag-br-todo-managed'), '1');
  assert.equal(tdDone.querySelector('.ag-br-todo-glyph')?.getAttribute('data-ag-br-todo-state'), 'done');
  assert.equal(tdDone.querySelectorAll('.ag-br-todo-glyph svg path').length, 2, 'done glyph must contain 8-scallop path + white checkmark path');
  assert.equal(tdRun.querySelector('.ag-br-todo-glyph')?.getAttribute('data-ag-br-todo-state'), 'in_progress');
  assert.ok(tdRun.querySelector('.ag-br-todo-arc'), 'in_progress must mount SidebarStatusEngine arc host');
  assert.equal(engInst.entries.size, 1);
  assert.equal(tdPend.querySelector('.ag-br-todo-glyph')?.getAttribute('data-ag-br-todo-state'), 'pending');
  const pendRect = tdPend.querySelector('.ag-br-todo-glyph svg rect');
  assert.equal(pendRect?.getAttribute('width'), '18.2', 'pending superellipse must match unified 15px visual diameter');
  assert.equal(pendRect?.getAttribute('fill-opacity'), '0.06', 'pending glyph must have subtle ceramic inner tint');
  // Transition in_progress -> done unregisters engine entry and halts rAF immediately
  tdRun.setAttribute('data-status', 'done');
  cfx.sync('light', false);
  assert.equal(tdRun.querySelector('.ag-br-todo-glyph')?.getAttribute('data-ag-br-todo-state'), 'done');
  assert.equal(engInst.entries.size, 0, 'completed todo item must unregister from SidebarStatusEngine with 0 idle rAF');
  cfx.destroy();
  assert.equal(tdDone.getAttribute('data-ag-br-todo-managed'), null);
});

test('Stage 2 Material You 4x2: Quick Settings 4 swatches, Shadow DOM compat & Swarm dynamic palettes', borealisSourceOnly, () => {
  const mkEl = (tag, attrs = {}) => {
    const ch = [];
    const el = {
      tagName: tag.toUpperCase(), attributes: Object.entries(attrs).map(([name, value]) => ({ name, value: String(value) })),
      children: ch, style: { _p: {}, setProperty(k, v) { this._p[k] = String(v); }, removeProperty(k) { delete this._p[k]; } },
      className: attrs.class || '', id: attrs.id || '', textContent: '', parentNode: null, parentElement: null, isConnected: true, shadowRoot: null,
      _ls: new Map(),
      addEventListener(e, f) { if (!this._ls.has(e)) this._ls.set(e, []); this._ls.get(e).push(f); },
      removeEventListener() {},
      dispatchEvent(ev) { for (const f of this._ls.get(ev.type) || []) f(ev); },
      click() { this.dispatchEvent({ type: 'click', target: this }); },
      getAttribute(k) { if (k === 'class') return this.className || null; const f = this.attributes.find((a) => a.name === k); return f ? f.value : null; },
      hasAttribute(k) { return this.attributes.some((a) => a.name === k); },
      setAttribute(k, v) { if (k === 'class') this.className = String(v); const f = this.attributes.find((a) => a.name === k); if (f) f.value = String(v); else this.attributes.push({ name: k, value: String(v) }); },
      removeAttribute(k) { this.attributes = this.attributes.filter((a) => a.name !== k); },
      appendChild(n) { n.parentNode = this; n.parentElement = this; ch.push(n); return n; },
      insertBefore(n, r) { n.parentNode = this; n.parentElement = this; const i = ch.indexOf(r); if (i >= 0) ch.splice(i, 0, n); else ch.push(n); return n; },
      get firstChild() { return ch[0] || null; },
      closest(s) { let c = this; while (c) { if (c.matches?.(s)) return c; c = c.parentElement || c.parentNode; } return null; },
      remove() { if (this.parentNode) { const i = this.parentNode.children.indexOf(this); if (i >= 0) this.parentNode.children.splice(i, 1); this.parentNode = this.parentElement = null; } },
      matches(s) {
        return s.split(',').map((x) => x.trim()).some((p) => {
          if (p.startsWith('.')) return String(this.className).split(/\s+/).includes(p.slice(1));
          if (p.startsWith('#')) return this.id === p.slice(1);
          const m = p.match(/\[([^\]=]+)="([^"]+)"\]/);
          return m ? this.getAttribute(m[1]) === m[2] : false;
        });
      },
      querySelectorAll(s) {
        const out = [];
        const walk = (n) => { for (const c of n.children || []) { if (c.matches(s)) out.push(c); walk(c); } };
        walk(this); return out;
      },
      querySelector(s) { return this.querySelectorAll(s)[0] || null; },
      getElementById(id) { return this.querySelector(`#${id}`); },
      getBoundingClientRect: () => ({ left: 10, top: 600, width: 32, height: 32, right: 42, bottom: 632 }),
    };
    return el;
  };

  // 1) Quick Settings 4 swatches + decoupled polarity toggle
  const qsSrc = fs.readFileSync(bPath('borealis-quick-settings.js'), 'utf8');
  const html = mkEl('html', { 'data-ag-borealis-preset': 'terracotta', 'data-ag-borealis-polarity': 'light' });
  const body = mkEl('body'), head = mkEl('head');
  const qsDoc = { documentElement: html, head, body, createElement: (t) => mkEl(t), createElementNS: (_n, t) => mkEl(t), getElementById: (id) => head.getElementById(id) || body.getElementById(id), querySelectorAll: (s) => body.querySelectorAll(s), querySelector: (s) => body.querySelector(s), addEventListener() {}, removeEventListener() {} };
  const calls = [];
  const qsWin = {
    document: qsDoc, navigator: { platform: 'Win32' }, innerWidth: 1280, innerHeight: 800,
    __agPrismBorealisModules: {},
    __agPrismBorealis: { setHomePreset: (p, m) => { calls.push(['preset', p, m]); html.setAttribute('data-ag-borealis-preset', p); } },
    __agPrismToggleTheme: (pol) => { calls.push(['pol', pol]); html.setAttribute('data-ag-borealis-polarity', pol); },
    __agPrismSetting: (raw) => { calls.push(['set', JSON.parse(raw).entries]); },
    addEventListener() {}, removeEventListener() {}, setTimeout, clearTimeout,
  };
  const qsCtx = vm.createContext({ window: qsWin, globalThis: qsWin, document: qsDoc, Object, Array, Map, Set, String, Boolean, Number, Math, Date, RegExp, JSON, setTimeout, clearTimeout });
  qsCtx.globalThis = qsWin;
  vm.runInContext(qsSrc, qsCtx);
  const qs = qsWin.__agPrismBorealisModules.createQuickSettingsController(qsDoc, { getPolarity: () => 'light' });
  qs.open();
  const sws = body.querySelectorAll('.ag-br-qs-swatch');
  assert.equal(sws.length, 4, 'Quick Settings must render 4 studio swatches');
  const lilacBtn = body.querySelector('[data-preset="lilac_mint"]');
  lilacBtn.click();
  assert.equal(html.getAttribute('data-ag-borealis-preset'), 'lilac_mint');
  assert.equal(html.getAttribute('data-ag-borealis-polarity'), 'light');
  assert.equal(qs.getDebugState().open, true, 'clicking swatch keeps Quick Settings open for live preview');
  assert.deepEqual(JSON.parse(JSON.stringify(calls.find((c) => c[0] === 'preset'))), ['preset', 'lilac_mint', { syncPolarity: false }]);
  body.querySelector('[data-qs-key="themeDark"]').click();
  assert.equal(html.getAttribute('data-ag-borealis-polarity'), 'dark');
  assert.equal(html.getAttribute('data-ag-borealis-preset'), 'lilac_mint', 'Appearance tile must toggle polarity without overriding studio');
  qs.destroy();

  // 2) Shadow DOM prism-compat 4x2 dynamic CSS & Swarm Glyphs 8-state PALETTE
  const pcSrc = fs.readFileSync(bPath('borealis-prism-compat.js'), 'utf8');
  const pcHtml = mkEl('html', { 'data-ag-borealis-preset': 'terracotta' }), pcBody = mkEl('body');
  const pulseHost = mkEl('div', { id: 'ag-prism-pulse-bar' });
  pulseHost.shadowRoot = mkEl('div');
  pcBody.appendChild(pulseHost);
  const pcDoc = { documentElement: pcHtml, body: pcBody, createElement: (t) => mkEl(t), createElementNS: (_n, t) => mkEl(t), querySelectorAll: (s) => pcBody.querySelectorAll(s), querySelector: (s) => pcBody.querySelector(s) };
  const pcWin = { document: pcDoc, __agPrismBorealisModules: {} };
  const pcCtx = vm.createContext({ window: pcWin, globalThis: pcWin, document: pcDoc, Object, Array, Map, Set, String, Boolean, Number, Math, JSON, Date, RegExp });
  pcCtx.globalThis = pcWin;
  vm.runInContext(pcSrc, pcCtx);
  const pc = pcWin.__agPrismBorealisModules.createPrismCompatController(pcDoc);
  pc.sync('light', false);
  const terraCss = pulseHost.shadowRoot.getElementById('ag-br-pulse-ceramic-css')?.textContent || '';
  assert.ok(terraCss.includes('#c25e28') && !terraCss.includes('#246bfd'), 'light:terracotta Shadow DOM must use warm terracotta #c25e28 instead of #246bfd');
  pcHtml.setAttribute('data-ag-borealis-preset', 'porcelain');
  pc.sync('light', false);
  const porcCss = pulseHost.shadowRoot.getElementById('ag-br-pulse-ceramic-css')?.textContent || '';
  assert.ok(porcCss.includes('#1d836b'), 'light:porcelain Shadow DOM must use porcelain jade #1d836b');
  pcHtml.setAttribute('data-ag-borealis-preset', 'terracotta');
  pc.sync('dark', false);
  const darkTerraCss = pulseHost.shadowRoot.getElementById('ag-br-pulse-ceramic-css')?.textContent || '';
  assert.ok(darkTerraCss.includes('#e6915c'), 'dark:terracotta Shadow DOM must use warm amber-terracotta #e6915c');
  pc.destroy();

  const sgSrc = fs.readFileSync(bPath('borealis-swarm-glyphs.js'), 'utf8');
  const sgHtml = mkEl('html', { 'data-ag-borealis-preset': 'terracotta' });
  const sgWin = { document: { documentElement: sgHtml }, __agPrismBorealisModules: {} };
  const sgCtx = vm.createContext({ window: sgWin, globalThis: sgWin, Object, Array, Map, Set, String, Boolean, Number, Math });
  sgCtx.globalThis = sgWin;
  vm.runInContext(sgSrc, sgCtx);
  assert.equal(sgWin.__agPrismBorealisModules.swarmGlyphs.PALETTE.light.sky, '#0EA5E9');
  assert.equal(sgWin.__agPrismBorealisModules.swarmGlyphs.PALETTE.light.cobalt, '#2563EB');
  assert.equal(sgWin.__agPrismBorealisModules.swarmGlyphs.PALETTE.dark.sky, '#38BDF8');
  assert.equal(sgWin.__agPrismBorealisModules.swarmGlyphs.PALETTE.dark.cobalt, '#5B9BFF');
  sgHtml.setAttribute('data-ag-borealis-preset', 'lilac_mint');
  assert.equal(sgWin.__agPrismBorealisModules.swarmGlyphs.PALETTE.light.cobalt, '#2563EB');
  assert.equal(sgWin.__agPrismBorealisModules.swarmGlyphs.PALETTE.dark.cobalt, '#5B9BFF');

  // 3) Home studio 4x2 polarity-matched wing ink, surge DPR <= 1.5 & sidebar nav suppresses leave surge
  const hpSrc = fs.readFileSync(bPath('borealis-home-popovers.js'), 'utf8');
  const hpWin = { document: { documentElement: mkEl('html') }, __agPrismBorealisModules: {}, devicePixelRatio: 2 };
  const hpCtx = vm.createContext({ window: hpWin, globalThis: hpWin, document: hpWin.document, Object, Array, Map, Set, String, Boolean, Number, Math, Date, RegExp, JSON });
  hpCtx.globalThis = hpWin;
  vm.runInContext(hpSrc, hpCtx);
  const { resolveStudio } = hpWin.__agPrismBorealisModules.homeHelpers;
  for (const pid of ['terracotta', 'porcelain', 'lilac_mint']) {
    const dSt = resolveStudio(pid, 'dark');
    assert.equal(dSt.polarity, 'dark');
    assert.ok(dSt.wingRestRgba[0] >= 230 && dSt.wingRestRgba[1] >= 230 && dSt.wingRestRgba[2] >= 230, `dark:${pid} wing text must stay light ink, got ${dSt.wingRestRgba}`);
    assert.notEqual(dSt.fluid.baseBg, '#f6efe7');
  }
  const lDn = resolveStudio('deep_night', 'light');
  assert.equal(lDn.polarity, 'light');
  assert.ok(lDn.wingRestRgba[0] <= 50 && lDn.wingRestRgba[1] <= 50 && lDn.wingRestRgba[2] <= 50, `light:deep_night wing text must stay dark ink, got ${lDn.wingRestRgba}`);
  assert.equal(/ag-br-home-surge-canvas/.test(hpSrc), false, 'Wave 3 replaces 2D surge canvas with pure GPU ceramic veil');
  assert.match(hpSrc, /gpu-ceramic-veil/, 'home-popovers surge controller must expose gpu-ceramic-veil engine');
  const hsSrc = fs.readFileSync(bPath('borealis-home-stage.js'), 'utf8');
  assert.match(hsSrc, /hasIntent\s*=\s*lastDraftAt\s*>\s*0\s*&&\s*now\s*-\s*lastDraftAt\s*<\s*3500/, 'leave fallback must require recent send intent');
  assert.match(hsSrc, /\.ag-prism-part-conv-row.*a\[href\*="\/c\/"\]/, 'sidebar nav guard must intercept partition & /c/ links');
  assert.equal(/skinId\s*=\s*eo\?\.getSkin/.test(hsSrc), false, 'syncDock must use authoritative skinId instead of overwriting from eo.getSkin');
  assert.match(hsSrc, /appPol\s*!==\s*st\.polarity[\s\S]{0,160}applyStudio/, 'cached Home wake-up must re-apply studio & wing piano colors when polarity changed');

  // 4) Thinking live attr lifecycle: remains "1" through settling and clears in toDone()
  const cfxSrc = fs.readFileSync(bPath('borealis-conversation-fx.js'), 'utf8');
  let phase = 'thinking';
  const thHost = mkEl('button', { 'data-testid': 'thinking-collapsible-trigger', 'data-streaming': 'true' });
  const cfxView = mkEl('div', { 'data-testid': 'conversation-view' });
  const cfxSpan = mkEl('span'); cfxSpan.textContent = 'Thinking'; thHost.appendChild(cfxSpan); cfxView.appendChild(thHost);
  const cfxBody = mkEl('div'); cfxBody.appendChild(cfxView);
  const cfxHtml = mkEl('html');
  const cfxDoc = { documentElement: cfxHtml, body: cfxBody, createElement: (t) => mkEl(t), createElementNS: (_n, t) => mkEl(t), querySelectorAll: (s) => cfxBody.querySelectorAll(s), querySelector: (s) => cfxBody.querySelector(s) };
  const fakeTheater = () => {
    const headRow = mkEl('div'), pref = mkEl('span', { class: 'v4-thinking-prefix' }), wavyRail = mkEl('span', { class: 'v4-wavy-rail' });
    headRow.appendChild(pref);
    return { headRow, wavyRail, getPhase: () => phase, setDemoLocked() {}, finishNow() { if (phase === 'thinking') phase = 'settling'; }, replay() { phase = 'thinking'; }, tick() {}, destroy() {} };
  };
  const cfxWin = { document: cfxDoc, __agPrismBorealisModules: {}, __agPrismBorealisFluidEngine: { createThinkingTheater: fakeTheater }, setTimeout, clearTimeout, requestAnimationFrame: () => 0, cancelAnimationFrame() {} };
  const cfxCtx = vm.createContext({ window: cfxWin, globalThis: cfxWin, document: cfxDoc, Object, Array, Map, Set, String, Boolean, Number, Math, JSON, Date, RegExp, setTimeout, clearTimeout });
  cfxCtx.globalThis = cfxWin;
  vm.runInContext(cfxSrc, cfxCtx);
  const cfx = cfxWin.__agPrismBorealisModules.createConversationFxController(cfxDoc);
  cfx.sync('light', false);
  assert.equal(thHost.getAttribute('data-ag-br-thinking-live'), '1', 'thinking phase sets live attr');
  thHost.removeAttribute('data-streaming');
  cfxSpan.textContent = 'Thought for 3s';
  cfx.sync('light', false);
  assert.equal(phase, 'settling');
  assert.equal(thHost.getAttribute('data-ag-br-thinking-live'), '1', 'settling phase must retain data-ag-br-thinking-live="1"');
  phase = 'done';
  cfx.sync('light', false);
  assert.equal(thHost.getAttribute('data-ag-br-thinking-live'), null, 'done phase must clear data-ag-br-thinking-live');
  cfx.destroy();
});

test('Stage 2 Wave 1 regression locks: ceramic audio default-off & teardown, Fiber bridge, Update exemption, 0.001ms motion & scoped portal MO', borealisSourceOnly, async () => {
  // 1) BOREALIS_FILES registration + motion CSS & ceramic audio module present
  assert.ok(ch30.BOREALIS_FILES.includes('borealis-styles-motion.css'));
  assert.ok(ch30.BOREALIS_FILES.includes('borealis-ceramic-audio.js'));
  assert.ok(ch30.BOREALIS_FILES.includes('borealis-dock-themes-slot.js'));

  // 2) borealis-ceramic-audio default OFF, toggle persistence, reduced-motion silence & clean destroy
  const audioSrc = fs.readFileSync(bPath('borealis-ceramic-audio.js'), 'utf8');
  const store = new Map();
  const aHtml = {
    _attrs: new Map([['data-ag-borealis-motion', 'full']]),
    getAttribute(k) { return this._attrs.get(k) ?? null; },
    setAttribute(k, v) { this._attrs.set(k, String(v)); },
    removeAttribute(k) { this._attrs.delete(k); },
  };
  let closedCtx = 0;
  const freqs = [];
  class FakeAudioCtx {
    constructor() { this.state = 'running'; this.currentTime = 0; this.destination = {}; }
    createBiquadFilter() { return { type: '', frequency: { value: 0 }, Q: { value: 0 }, connect() {} }; }
    createOscillator() { return { type: '', frequency: { setValueAtTime: (v) => freqs.push(v), exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createGain() { return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    close() { closedCtx += 1; return Promise.resolve(); }
  }
  const aWin = {
    document: { documentElement: aHtml, hidden: false },
    localStorage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)) },
    AudioContext: FakeAudioCtx,
    __agPrismBorealisModules: {},
  };
  const aCtx = vm.createContext({ window: aWin, globalThis: aWin, Math, Date, Promise, Object, String, Boolean, Number });
  aCtx.globalThis = aWin;
  vm.runInContext(audioSrc, aCtx);
  const ctl = aWin.__agPrismBorealisModules.createCeramicAudioController({});
  assert.equal(ctl.isEnabled(), false, 'ceramic audio must default to OFF');
  assert.equal(aHtml.getAttribute('data-ag-br-audio'), 'off');
  assert.equal(aWin.__agBrAudio.play('tap'), false, 'must stay silent while OFF');
  assert.equal(aWin.__agBrAudio.setEnabled(true), true);
  assert.equal(store.get('ag-br-ceramic-audio'), 'on');
  assert.equal(aHtml.getAttribute('data-ag-br-audio'), 'on');
  assert.equal(aWin.__agBrAudio.play('tap'), true);
  assert.equal(aWin.__agBrAudio.play('toy', { pitch: 0.8 }), true);
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(aWin.__agBrAudio.play('toy', { pitch: 1.3 }), true);
  assert.ok(freqs.every((f) => f >= 1300 && f <= 3600), 'ceramic oscillator frequencies must clamp inside 1300..3600 Hz');
  aHtml.setAttribute('data-ag-borealis-motion', 'reduced');
  assert.equal(aWin.__agBrAudio.play('tap'), false, 'reduced motion must silence audio');
  ctl.destroy();
  assert.equal(closedCtx, 1, 'destroy must close AudioContext');
  assert.equal(aHtml.getAttribute('data-ag-br-audio'), null);
  assert.equal(aWin.__agBrAudio, undefined);

  // 3) host-workbench-enhancer exposes read-only Fiber subagent bridge under Borealis
  const hweSrc = fs.readFileSync(path.join(ROOT, 'host-workbench-enhancer.js'), 'utf8');
  assert.ok(hweSrc.includes('getActiveFiberSubagents'), 'host-workbench-enhancer must expose getActiveFiberSubagents');
  assert.ok(hweSrc.includes('hasActiveFiberSubagents'));

  // 4) CSS guards: Update/Restart exemption, 0 :has(, 0 -webkit-text-stroke, 0.001ms reduced-motion keepalive
  const wsCss = fs.readFileSync(bPath('borealis-styles-workspace.css'), 'utf8');
  const motCss = fs.readFileSync(bPath('borealis-styles-motion.css'), 'utf8');
  const tokCss = fs.readFileSync(bPath('borealis-styles-tokens.css'), 'utf8');
  assert.match(wsCss, /\[data-testid\*="update" i\]/);
  assert.match(wsCss, /aria-label\*="Restart" i/i);
  assert.match(wsCss, /-webkit-app-region:no-drag/);
  for (const [fn, src] of [['motion.css', motCss], ['tokens.css', tokCss], ['workspace.css', wsCss]]) {
    assert.equal(src.includes(':has('), false, `${fn} must have 0 :has(`);
    assert.equal(src.includes('-webkit-text-stroke'), false, `${fn} must have 0 -webkit-text-stroke`);
  }
  assert.match(motCss, /0?\.001ms/);
  assert.match(tokCss, /0?\.001ms/);

  // 5) borealis-workspace-fx.js must NOT observe doc.body with subtree:true
  const wfxSrc = fs.readFileSync(bPath('borealis-workspace-fx.js'), 'utf8');
  assert.equal(/observe\(\s*doc\.body\s*,\s*\{[^}]*subtree\s*:\s*true/.test(wfxSrc), false, 'workspace-fx must never observe doc.body with subtree:true');
  assert.ok(wfxSrc.includes('data-ag-br-ai-beat'));
  assert.ok(wfxSrc.includes('data-base-ui-portal'));

  // 6) THEME_PACK_REMOVE_EXPRESSION cleans __agPrismThemeDockSlots.borealis & shadow ag-br-dock-slot-css
  let slotUnmounted = 0;
  let slotCssRemoved = 0;
  const fakeDoc = {
    documentElement: {
      attributes: [],
      removeAttribute() {},
      classList: { remove() {} },
      style: { removeProperty() {} },
    },
    getElementById: () => null,
    querySelectorAll: (sel) => (sel.includes('data-ag-prism-owned')
      ? [{ shadowRoot: { getElementById: (id) => (id === 'ag-br-dock-slot-css' ? { remove() { slotCssRemoved += 1; } } : null) }, attributes: [] }]
      : []),
  };
  const rmWin = {
    document: fakeDoc,
    __agPrismThemeDockSlots: { borealis: { unmount() { slotUnmounted += 1; } }, other: { mount() {} } },
  };
  const rmCtx = vm.createContext({ window: rmWin, globalThis: rmWin, document: fakeDoc, Object, Array, String });
  rmCtx.globalThis = rmWin;
  vm.runInContext(ch30.THEME_PACK_REMOVE_EXPRESSION, rmCtx);
  assert.equal(slotUnmounted, 1);
  assert.equal(slotCssRemoved, 1);
  assert.equal(rmWin.__agPrismThemeDockSlots.borealis, undefined);
  assert.ok(rmWin.__agPrismThemeDockSlots.other, 'teardown must leave unrelated external theme slots intact');
});

test('Wave 3 & #687 UI hotfix regression locks (icon kit, ctx-menu guard, sidebar headers, 8-petal flower, xterm exemption, Home machine filter)', borealisSourceOnly, () => {
  const iconKitSrc = fs.readFileSync(bPath('borealis-icon-kit.js'), 'utf8');
  assert.equal(iconKitSrc.includes('0:close-x'), true, 'MENU_TAB close entry must map to 0:close-x');
  assert.equal(/close\|关闭\|0:close(?!-x)/.test(iconKitSrc), false, 'MENU_TAB must not regress to missing 0:close glyph');
  assert.match(iconKitSrc, /btw\|追问\|旁路\|0:ask-bubble/, 'MENU_TAB must include btw entry for turn-bar alignment');
  assert.match(iconKitSrc, /folder-plus/, 'DUAL_GLYPHS and partition add-btn must provide folder-plus');
  assert.match(iconKitSrc, /:sidebar-add-project-button",0,"plus"/);
  assert.match(iconKitSrc, /\.ag-pp-sec-addproj",0,"plus"/);
  assert.match(iconKitSrc, /\.ag-prism-part-add-btn",0,"folder-plus"/);
  assert.match(iconKitSrc, /:sidebar-toggle,:toggle-sidebar-button",0,"sidebar",18/);
  assert.ok(iconKitSrc.includes('arrow-up') && iconKitSrc.includes('arrow-down'));

  const addonsCss = fs.readFileSync(bPath('borealis-styles-prism-addons.css'), 'utf8');
  assert.match(addonsCss, /\.ag-cs-ctx-menu[\s\S]*span:not\(\.ag-br-kit-icon/);
  assert.match(addonsCss, /\.ag-cs-ctx-menu[\s\S]*svg:not\(\[data-ag-br-kit-svg="1"\]\)/);
  assert.match(addonsCss, /\.ag-br-kit-icon\{flex:0 0 auto!important/);

  const sbCss = fs.readFileSync(bPath('borealis-styles-sidebar.css'), 'utf8');
  assert.match(sbCss, /button\[data-testid="app-logo-menu-trigger"\]\{width:auto!important/);
  assert.match(sbCss, /\[data-testid="section-header"\]>div:first-child\{width:100%!important;flex:1 1 auto!important/);

  const convFxSrc = fs.readFileSync(bPath('borealis-conversation-fx.js'), 'utf8');
  assert.ok(convFxSrc.includes("'data-done-flower': '8'"), 'thought completion seal must use 8-petal flower');

  const hostNativeCss = fs.readFileSync(bPath('borealis-styles-host-native.css'), 'utf8');
  assert.ok(hostNativeCss.includes('[data-testid="bottom-terminal-panel"]'));
  assert.ok(hostNativeCss.includes('[data-testid="terminal-output"]'));
  assert.equal(/\.(?:xterm|xterm-viewport|xterm-screen|xterm-cursor-layer)(?![\w-])/.test(hostNativeCss), false, 'host-native.css must exempt .xterm internals');

  const homeTheaterSrc = fs.readFileSync(bPath('borealis-home-theater.js'), 'utf8');
  assert.ok(homeTheaterSrc.includes('this\\s+(?:computer'));
  assert.match(homeTheaterSrc, /MACH_RE\s*=\s*\/machine\|computer/);

  const motCss = fs.readFileSync(bPath('borealis-styles-motion.css'), 'utf8');
  const workedRule = motCss.match(/\[data-testid="worked-for-collapsible"\]\+div\{[^}]*\}/)?.[0] || '';
  assert.ok(workedRule.length > 0, 'motion.css must contain worked-for-collapsible+div rule');
  assert.equal(/overflow\s*:\s*clip/i.test(workedRule), false, 'worked-for-collapsible+div must never force overflow:clip');
});

test('Wave 4 regression locks (Redux getSwarmLiveStats, app-update-button avoidance, settings-button guard, color swatches, Google Sans Code, ag-br:motion-change)', borealisSourceOnly, () => {
  const upSrc = fs.readFileSync(bPath('borealis-user-profile.js'), 'utf8');
  assert.ok(upSrc.includes('getSwarmLiveStats'), 'userProfile must export getSwarmLiveStats');
  assert.ok(upSrc.includes('activeSubagentsByParent'), 'getSwarmLiveStats must read Redux activeSubagentsByParent');

  const wfxSrc = fs.readFileSync(bPath('borealis-workspace-fx.js'), 'utf8');
  assert.ok(wfxSrc.includes('[data-testid="app-update-button"]'), 'UPD_SEL must match div[role="button"][data-testid="app-update-button"]');
  assert.ok(wfxSrc.includes('[data-testid="manual-update-button"]'), 'UPD_SEL must match manual-update-button');

  const htSrc = fs.readFileSync(bPath('borealis-home-theater.js'), 'utf8');
  assert.ok(htSrc.includes("T('settings-button')"), 'RIGHT_GUARD_SEL must exempt settings-button on Home');
  assert.ok(htSrc.includes("T('open-settings-button')"), 'RIGHT_GUARD_SEL must exempt open-settings-button on Home');

  const hnCss = fs.readFileSync(bPath('borealis-styles-host-native.css'), 'utf8');
  assert.ok(hnCss.includes('[style*="background"]'), 'host-native.css must exempt inline swatch background');
  assert.ok(hnCss.includes('[type="color"]'), 'host-native.css must exempt native color input');
  assert.match(hnCss, /\[data-testid="autoscroll-viewport"\]\{[^}]*background:transparent!important/);

  const clSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  assert.ok(clSrc.includes('Google Sans Code'), 'borealis-client.js must apply Google Sans Code for default terminalFont');
  assert.ok(clSrc.includes('ag-br:motion-change'), 'borealis-client.js must emit ag-br:motion-change on motionLevel changes');

  const wsCss = fs.readFileSync(bPath('borealis-styles-workspace.css'), 'utf8');
  assert.ok(/#2563eb/i.test(wsCss) && /#5b9bff/i.test(wsCss), 'workspace CSS must align thinking & stamp to Google matte cobalt');
  assert.ok(wsCss.includes('[data-testid="app-update-button"]'), 'workspace CSS must exempt host app-update-button');
});

test('Wave 5 regression locks: living CSS, ambientStage WebGL2 SDF, action-orb 5 states, celebrateFx 4-tier tree & teardown', borealisSourceOnly, () => {
  const ch30 = require('../src/channels/builders-ch30.cjs');
  const idxMot = ch30.BOREALIS_FILES.indexOf('borealis-styles-motion.css');
  const idxLiv = ch30.BOREALIS_FILES.indexOf('borealis-styles-living.css');
  const idxAmb = ch30.BOREALIS_FILES.indexOf('borealis-ambient-stage.js');
  const idxCel = ch30.BOREALIS_FILES.indexOf('borealis-celebrate-fx.js');
  const idxCli = ch30.BOREALIS_FILES.indexOf('borealis-client.js');
  assert.ok(idxLiv > idxMot, 'borealis-styles-living.css must follow motion.css');
  assert.ok(idxAmb > 0 && idxCel > idxAmb && idxCli > idxCel, 'ambient-stage & celebrate-fx must precede borealis-client.js');

  const livCss = fs.readFileSync(bPath('borealis-styles-living.css'), 'utf8');
  assert.equal(/overflow(?:-x|-y)?\s*:\s*clip/i.test(livCss), false, 'living.css must not use overflow: clip');
  assert.equal(/\[data-ag-br-tree-lvl[^\n]*overflow(?:-x|-y)?\s*:/i.test(livCss), false, 'living.css must never override host tree overflow (prevents text overlap)');
  assert.equal(/:has\s*\(/i.test(livCss), false, 'living.css must have zero :has()');
  assert.equal(/ag-br-lv-spine-flow|ag-br-lv-node-pulse/.test(livCss), false, 'living.css must keep quiet static 4-layer tree rails without flow/pulse animation');
  assert.ok(livCss.includes('[data-ag-br-tree-lvl="0"]') && livCss.includes('.ag-br-ambient-host'), 'living.css must define tree & ambient host');

  const ambSrc = fs.readFileSync(bPath('borealis-ambient-stage.js'), 'utf8');
  assert.equal(ambSrc.includes("'webgl2'"), false, 'ambient-stage must remove WebGL2 fluid context in Wave 3');
  assert.ok(ambSrc.includes("'svg-css-gpu'") && ambSrc.includes('WAVE_PALETTE'), 'ambient-stage must implement SVG/CSS GPU dual wave engine');
  assert.ok(ambSrc.includes('#FF8D7E') && ambSrc.includes('#58C0F8') && !ambSrc.includes('#5E3A2A'), 'ambient-stage must use translucent high-luminance dark coral/aqua palette (no muddy brown)');
  assert.ok(ambSrc.includes('ag-br-ambient-dots-canvas') && ambSrc.includes('DOT_R_FAR') && ambSrc.includes('DOT_PARALLAX'), 'ambient-stage must include 60fps wide-depth 2D capsule field with scroll parallax');
  assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(ambSrc), false, 'ambient-stage must not set preserveDrawingBuffer: true');

  const orbSrc = fs.readFileSync(bPath('borealis-action-orb.js'), 'utf8');
  for (const sym of ['voiceIdle', 'voiceHover', 'uStrk', 'uPls', 'uFlsh']) {
    assert.ok(orbSrc.includes(sym), `action-orb.js must include ${sym}`);
  }
  assert.equal(/preserveDrawingBuffer\s*:\s*true/.test(orbSrc), false, 'action-orb.js must not set preserveDrawingBuffer: true');

  const celSrc = fs.readFileSync(bPath('borealis-celebrate-fx.js'), 'utf8');
  assert.ok(celSrc.includes('data-ag-br-tree-lvl') && celSrc.includes('data-ag-br-tree-live') && celSrc.includes('triggerMoment'));
  for (const m of ['complete', 'send', 'approve', 'artifact', 'like', 'copy']) {
    assert.ok(celSrc.includes(`'${m}'`), `celebrate-fx.js must handle ${m} moment`);
  }

  const clSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  assert.ok(clSrc.includes('__agBrLiving'), 'borealis-client.js must expose window.__agBrLiving');

  for (const td of ['.ag-br-ambient-host', '.ag-br-celebrate-burst', '.ag-br-masthead-particle', 'data-ag-br-tree-lvl', 'data-ag-br-tree-live', '__agBrLiving']) {
    assert.ok(ch30.THEME_PACK_REMOVE_EXPRESSION.includes(td), `THEME_PACK_REMOVE_EXPRESSION must clean ${td}`);
  }
});

test('ordinary installation never loads dev-local themes from a linked repository without explicit opt-in', async (t) => {
  const previous = process.env.PRISM_LOCAL_DLC_DEV;
  delete process.env.PRISM_LOCAL_DLC_DEV;
  t.after(() => {
    if (previous !== undefined) process.env.PRISM_LOCAL_DLC_DEV = previous;
    else delete process.env.PRISM_LOCAL_DLC_DEV;
  });
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-theme-mode-'));
  const pluginDir = path.join(tempDir, 'plugin');
  const gitRepoDir = path.join(tempDir, 'repo');
  const dlcDir = path.join(tempDir, 'dlc');
  const vendor = path.join(gitRepoDir, 'vendor', 'borealis');
  fs.mkdirSync(path.join(vendor, 'assets'), { recursive: true });
  fs.mkdirSync(path.join(gitRepoDir, '.git'));
  fs.mkdirSync(pluginDir);
  fs.mkdirSync(dlcDir);
  try {
    assert.equal(resolveVerifiedDevRepoFromMeta(pluginDir), null);
    fs.writeFileSync(path.join(pluginDir, 'repo-meta.json'), JSON.stringify({ sourceRepoDir: gitRepoDir }));
    const linkedRepo = resolveVerifiedDevRepoFromMeta(pluginDir);
    assert.equal(linkedRepo, fs.realpathSync(gitRepoDir));

    const png = Buffer.from('fixture-image');
    fs.writeFileSync(path.join(vendor, 'assets', 'sample.png'), png);
    const opts = { dlcDir, standaloneDirs: [], gitRepoDir: linkedRepo };
    const buildOpts = { ...opts, rootDir: pluginDir, noCache: true };
    const theme = { ...cdp.DEFAULT_CONFIG, themeId: 'borealis' };
    assert.equal(ch30.buildThemePackChannel(theme, buildOpts), '');
    assert.equal(getThemeManifest('borealis', opts).id, 'classic');
    assert.equal((await getDlcState({ ...opts, showDownloadableContent: false })).packs.length, 0);

    const readAsset = (dlcOpts) => resolveThemeAssetPayload({
      themeId: 'borealis', assetPath: 'sample.png', rootDir: pluginDir, dlcOpts,
    });
    assert.equal(readAsset(opts).error, 'asset_unavailable');
    const devOpts = { ...opts, forceDevLocal: true };
    const devAsset = readAsset(devOpts);
    assert.equal(devAsset.ok, true);
    assert.deepEqual(Buffer.from(devAsset.base64, 'base64'), png);
    assert.equal(getThemeManifest('borealis', devOpts).source, 'dev-local');
    assert.ok((await getDlcState({ ...devOpts, showDownloadableContent: false })).packs.some((p) => (
      p.id === 'theme-borealis' && p.source === 'dev-local' && !p.removable
    )));
    assert.equal(readAsset({ ...devOpts, gitRepoDir: pluginDir }).error, 'asset_unavailable');
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('R43 hotfix regression locks: aux-pane sidebar-toggle collision immunity & complete Swarm background-task purge', borealisSourceOnly, () => {
  const mkNode = (tag, attrs = {}) => {
    const map = new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)]));
    const node = {
      tagName: String(tag).toUpperCase(),
      nodeType: 1,
      isConnected: true,
      hidden: false,
      children: [],
      childNodes: [],
      parentElement: null,
      parentNode: null,
      textContent: '',
      className: attrs.class || '',
      style: {
        _m: new Map(),
        setProperty(k, v) { this._m.set(k, String(v)); this[k] = String(v); },
        removeProperty(k) { this._m.delete(k); delete this[k]; },
      },
      classList: {
        contains: (c) => String(node.className || '').split(/\s+/).includes(c),
        add: (c) => { const s = new Set(String(node.className || '').split(/\s+/).filter(Boolean)); s.add(c); node.className = [...s].join(' '); },
        remove: (c) => { node.className = String(node.className || '').split(/\s+/).filter((x) => x && x !== c).join(' '); },
      },
      getAttribute: (k) => (map.has(k) ? map.get(k) : null),
      hasAttribute: (k) => map.has(k),
      setAttribute: (k, v) => { map.set(k, String(v)); if (k === 'class') node.className = String(v); },
      removeAttribute: (k) => { map.delete(k); },
      appendChild(ch) { ch.parentElement = node; ch.parentNode = node; node.children.push(ch); node.childNodes.push(ch); return ch; },
      insertBefore(ch, ref) {
        ch.parentElement = node; ch.parentNode = node;
        const i = node.children.indexOf(ref);
        if (i >= 0) { node.children.splice(i, 0, ch); node.childNodes.splice(i, 0, ch); }
        else { node.children.push(ch); node.childNodes.push(ch); }
        return ch;
      },
      removeChild(ch) {
        const i = node.children.indexOf(ch); if (i >= 0) node.children.splice(i, 1);
        const j = node.childNodes.indexOf(ch); if (j >= 0) node.childNodes.splice(j, 1);
        ch.parentElement = null; ch.parentNode = null;
      },
      remove() { if (node.parentNode?.removeChild) node.parentNode.removeChild(node); },
      get firstChild() { return node.children[0] || null; },
      get lastElementChild() { return node.children[node.children.length - 1] || null; },
      contains(other) { for (let c = other; c; c = c.parentNode) if (c === node) return true; return false; },
      addEventListener() {},
      removeEventListener() {},
      matches(sel) {
        return String(sel || '').split(',').map((s) => s.trim()).filter(Boolean).some((part) => {
          if (part.includes('>')) {
            const segs = part.split('>').map((s) => s.trim()).filter(Boolean);
            if (!node.matches(segs[segs.length - 1])) return false;
            let cur = node.parentElement;
            for (let idx = segs.length - 2; idx >= 0; idx -= 1) {
              if (!cur || !cur.matches(segs[idx])) return false;
              cur = cur.parentElement;
            }
            return true;
          }
          if (part.includes(' ')) {
            const segs = part.split(/\s+/).filter(Boolean);
            const last = segs[segs.length - 1];
            if (!node.matches(last)) return false;
            let cur = node.parentElement;
            for (let idx = segs.length - 2; idx >= 0; idx -= 1) {
              while (cur && !cur.matches(segs[idx])) cur = cur.parentElement;
              if (!cur) return false;
              cur = cur.parentElement;
            }
            return true;
          }
          let rem = part;
          const tagM = rem.match(/^([a-z0-9-]+)(?=[.#\[]|$)/i);
          if (tagM) { if (node.tagName !== tagM[1].toUpperCase()) return false; rem = rem.slice(tagM[0].length); }
          const idM = rem.match(/#([a-z0-9_-]+)/i);
          if (idM && node.getAttribute('id') !== idM[1]) return false;
          const clsRe = /\.([a-z0-9_-]+)/gi;
          let m;
          while ((m = clsRe.exec(rem))) if (!node.classList.contains(m[1])) return false;
          const attrRe = /\[([^\]=*~^$|]+)(?:([*~^$|]?=)"([^"]*)"(?:\s+([iI]))?)?\]/g;
          while ((m = attrRe.exec(rem))) {
            const [, k, op, val, fl] = m;
            if (!op) { if (!node.hasAttribute(k)) return false; }
            else {
              let actual = node.getAttribute(k);
              if (actual == null) return false;
              let exp = val;
              if (fl) { actual = actual.toLowerCase(); exp = exp.toLowerCase(); }
              if (op === '=') { if (actual !== exp) return false; }
              else if (op === '*=') { if (!actual.includes(exp)) return false; }
              else if (op === '^=') { if (!actual.startsWith(exp)) return false; }
              else if (op === '$=') { if (!actual.endsWith(exp)) return false; }
              else return false;
            }
          }
          return true;
        });
      },
      closest(sel) { for (let c = node; c; c = c.parentElement) if (c.matches?.(sel)) return c; return null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const ch of n.children || []) {
            if (ch.matches?.(sel)) out.push(ch);
            walk(ch);
          }
        };
        walk(node);
        return out;
      },
      querySelector(sel) { return node.querySelectorAll(sel)[0] || null; },
    };
    return node;
  };

  // --- Bug 1: right-pane TOC [data-testid="sidebar-toggle"][aria-expanded="false"] BEFORE real left toggle ---
  const html1 = mkNode('html');
  const body1 = mkNode('div');
  const sbSplit = mkNode('div', { 'data-testid': 'sidebar-split' });
  const auxSplit = mkNode('div', { 'data-testid': 'aux-pane-split' });
  const sidePanelBody = mkNode('div', { 'data-side-panel-body': 'true' });
  const innerTocToggle = mkNode('button', { 'data-testid': 'sidebar-toggle', 'aria-expanded': 'false' });
  innerTocToggle.appendChild(mkNode('svg'));
  sidePanelBody.appendChild(innerTocToggle);
  auxSplit.appendChild(sidePanelBody);
  sbSplit.appendChild(auxSplit);
  const outerShell = mkNode('div', { class: 'agy-inset-shell' });
  const realLeftToggle = mkNode('button', { 'data-testid': 'sidebar-toggle', 'aria-expanded': 'true' });
  realLeftToggle.appendChild(mkNode('svg'));
  outerShell.appendChild(realLeftToggle);
  body1.appendChild(sbSplit);
  body1.appendChild(outerShell);

  let mockSbOpen = true;
  let storeSub = null;
  const mockStore = {
    getState: () => ({ sideBar: { isOpen: mockSbOpen }, sidePanel: null, sidePanelV2: { open: true } }),
    subscribe: (fn) => { storeSub = fn; return () => { storeSub = null; }; },
    dispatch() {},
  };
  const doc1 = {
    documentElement: html1,
    body: body1,
    createElement: (t) => mkNode(t),
    createElementNS: (_n, t) => mkNode(t),
    querySelectorAll: (s) => body1.querySelectorAll(s),
    querySelector: (s) => body1.querySelector(s),
    addEventListener() {},
    removeEventListener() {},
  };
  const win1 = {
    innerWidth: 1920,
    document: doc1,
    __agPrismBorealisModules: { userProfile: { getCachedStore: () => mockStore } },
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
  };
  const ctx1 = vm.createContext({ window: win1, globalThis: win1, document: doc1, Object, Array, Set, Map, WeakMap, String, Number, Boolean, Math, Date, RegExp, Promise, setTimeout, clearTimeout });
  ctx1.globalThis = win1;
  vm.runInContext(fs.readFileSync(bPath('borealis-icons-status.js'), 'utf8'), ctx1);
  vm.runInContext(fs.readFileSync(bPath('borealis-icon-kit.js'), 'utf8'), ctx1);

  const st1 = win1.__agPrismBorealisModules.createIconsStatusController(doc1, { isSuspended: () => false });
  st1.sync('dark', false);
  assert.equal(html1.getAttribute('data-ag-borealis-sidebar-collapsed'), null, 'Opening right-pane doc with inner sidebar-toggle[aria-expanded=false] must NOT collapse left sidebar at 1920px');
  assert.equal(st1.getDebugState().isCollapsed, false);
  assert.equal(typeof storeSub, 'function', 'bindStore must subscribe to Redux store');

  // Also test pure DOM fallback (no Redux store): gTb() must skip sidePanelBody and read outer realLeftToggle
  win1.__agPrismBorealisModules.userProfile = { getCachedStore: () => null };
  st1.sync('dark', false);
  assert.equal(html1.getAttribute('data-ag-borealis-sidebar-collapsed'), null, 'DOM fallback gTb() must ignore inner aux sidebar-toggle');
  realLeftToggle.setAttribute('aria-expanded', 'false');
  st1.sync('dark', false);
  assert.equal(html1.getAttribute('data-ag-borealis-sidebar-collapsed'), '1', 'Collapsing outer left sidebar-toggle must still collapse rail');
  st1.destroy();

  // Icon-kit must NOT overwrite right-pane inner TOC sidebar-toggle, while still upgrading real outer sidebar-toggle
  const ik1 = win1.__agPrismBorealisModules.createIconKitController(doc1);
  ik1.sync('dark');
  assert.equal(innerTocToggle.getAttribute('data-ag-br-icon-swapped'), null, 'icon-kit must leave right-pane TOC sidebar-toggle native');
  assert.equal(realLeftToggle.getAttribute('data-ag-br-icon-swapped'), '1', 'icon-kit must upgrade outer left sidebar-toggle');
  ik1.destroy();

  // --- Bug 2: complete Swarm background-task purge across Redux, swarm-glyphs, workspace-fx & session-masthead ---
  const html2 = mkNode('html');
  const body2 = mkNode('div');
  const titlebar = mkNode('div', { 'data-testid': 'pane-titlebar-toolbar' });
  const convView = mkNode('div', { 'data-testid': 'conversation-view' });
  const vp = mkNode('div', { 'data-testid': 'autoscroll-viewport' });
  const inn = mkNode('div');
  vp.appendChild(inn);
  convView.appendChild(vp);
  // Leak vectors inside conversation-view & side-panel:
  const pillSvg = mkNode('svg', { 'data-testid': 'conversation-pill-icon-subagent' });
  const zhBgBtn = mkNode('button', { 'aria-expanded': 'false' }); zhBgBtn.textContent = '已启动后台任务 npm run dev';
  const enBgBtn = mkNode('button', { 'aria-expanded': 'false' }); enBgBtn.textContent = 'Started background task dev-server';
  const zhTimerBtn = mkNode('button', { 'aria-expanded': 'false' }); zhTimerBtn.textContent = '启动了定时任务 heartbeat';
  const bgTaskWrap = mkNode('div', { 'data-testid': 'running-items-tasks' });
  const bgRow = mkNode('div', { 'data-testid': 'background-task-row' });
  bgRow.appendChild(mkNode('svg', { 'data-testid': 'status-task-running' }));
  bgTaskWrap.appendChild(bgRow);
  const subNodeWithOnlyTaskIcon = mkNode('div', { 'data-testid': 'subagent-node' });
  subNodeWithOnlyTaskIcon.appendChild(mkNode('svg', { 'data-testid': 'status-task-running' }));
  [pillSvg, zhBgBtn, enBgBtn, zhTimerBtn, bgTaskWrap, subNodeWithOnlyTaskIcon].forEach((n) => convView.appendChild(n));
  const spb2 = mkNode('div', { 'data-side-panel-body': 'true' });
  const spBg = mkNode('div', { 'data-testid': 'background-task-row' });
  spBg.appendChild(mkNode('svg', { 'data-testid': 'status-task-running' }));
  spb2.appendChild(spBg);
  body2.appendChild(titlebar);
  body2.appendChild(convView);
  body2.appendChild(spb2);

  let mockState2 = {
    conversation: { convoState: { cascadeId: 'conv-main' } },
    trajectorySummaries: {
      indexes: {
        active: { 'conv-main': true, 'child-bg-only': true, 'child-killed': true },
        byParent: { 'conv-main': { 'child-bg-only': true, 'child-killed': true } },
        activeSubagentsByParent: { 'conv-main': { 'child-bg-only': true, 'child-killed': true } },
      },
      summaries: {
        'conv-main': { status: 3, notFullyIdle: true, backgroundTaskCount: 1, hasRunningSubagents: false, hasActiveChildren: true },
        'child-bg-only': { status: 3, notFullyIdle: true, backgroundTaskCount: 2, waitingSteps: 0, hasRunningSubagents: false, hasActiveChildren: false },
        'child-killed': { status: 2, killed: true, notFullyIdle: true },
      },
    },
  };
  const reduxStore2 = { getState: () => mockState2 };
  // Attach Redux store on conversation-view fiber so getCachedStore finds it
  convView.__reactFiber$test = { memoizedProps: { store: reduxStore2 } };

  const doc2 = {
    documentElement: html2,
    body: body2,
    hidden: false,
    createElement: (t) => mkNode(t),
    createElementNS: (_n, t) => mkNode(t),
    querySelectorAll: (s) => body2.querySelectorAll(s),
    querySelector: (s) => body2.querySelector(s),
    addEventListener() {},
    removeEventListener() {},
  };
  const win2 = {
    document: doc2,
    __agPrismBorealisModules: {},
    // Simulate a coarse stale fiber count that must NOT override authoritative Redux store
    __agPrismHostEnhancer: { getActiveFiberSubagents: () => ({ activeCount: 2, activeRootIds: ['conv-other'], hasActive: true }) },
    addEventListener() {},
    removeEventListener() {},
    setTimeout,
    clearTimeout,
  };
  const ctx2 = vm.createContext({ window: win2, globalThis: win2, document: doc2, Object, Array, Set, Map, WeakMap, WeakSet, String, Number, Boolean, Math, Date, RegExp, setTimeout, clearTimeout });
  ctx2.globalThis = win2;
  vm.runInContext(fs.readFileSync(bPath('borealis-user-profile.js'), 'utf8'), ctx2);
  vm.runInContext(fs.readFileSync(bPath('borealis-swarm-glyphs.js'), 'utf8'), ctx2);
  vm.runInContext(fs.readFileSync(bPath('borealis-workspace-fx.js'), 'utf8'), ctx2);
  vm.runInContext(fs.readFileSync(bPath('borealis-session-masthead.js'), 'utf8'), ctx2);

  const up = win2.__agPrismBorealisModules.userProfile;
  const sg = win2.__agPrismBorealisModules.swarmGlyphs;

  // 2a) Redux getSwarmLiveStats purges bgOnly & killed even when present in idx.active & activeSubagentsByParent
  const rdx0 = up.getSwarmLiveStats(doc2);
  assert.equal(rdx0.hasStore, true);
  assert.equal(rdx0.activeCount, 0, 'bgOnly & killed children must yield activeCount === 0');
  assert.equal(rdx0.hasRunning, false);

  // 2b) swarm-glyphs rejects <svg>, conversation-pill-icon-subagent, zh/en background tasks, timers, and status-task-running
  assert.equal(sg.isSubagentLaunchRow(pillSvg), false, '<svg conversation-pill-icon-subagent> must never match');
  assert.equal(sg.isSubagentLaunchRow(zhBgBtn), false, 'Chinese background task row must never match');
  assert.equal(sg.isSubagentLaunchRow(enBgBtn), false, 'English background task row must never match');
  assert.equal(sg.isSubagentLaunchRow(zhTimerBtn), false, 'Chinese timer task row must never match');
  assert.equal(sg.isSubagentLaunchRow(bgRow), false, 'background-task-row must never match');
  assert.equal(sg.hasLiveNativeSpinner(subNodeWithOnlyTaskIcon), false, 'status-task-running must NOT count as Swarm running spinner');

  // 2c) Masthead & topbar Swarm pill both report standby (0 active) under background tasks + coarse stale fiber
  const wfx2 = win2.__agPrismBorealisModules.createWorkspaceFxController({ isSuspended: () => true });
  const mh2 = win2.__agPrismBorealisModules.createSessionMastheadController(doc2, { isSuspended: () => true });
  try {
    mh2.sync('dark', true);
    wfx2.sync();
    assert.equal(pillSvg.getAttribute('data-ag-br-swarm-glyph'), null, 'conversation-pill-icon-subagent SVG must NEVER get data-ag-br-swarm-glyph');
    assert.equal(zhBgBtn.getAttribute('data-ag-br-swarm-glyph'), null, 'Chinese background task row must NEVER get Swarm glyph');
    const mhSwBtn = convView.querySelector('.v4-masthead-bean.is-swarm');
    assert.equal(mhSwBtn?.getAttribute('data-active'), 'false', 'Masthead Swarm bean must stay standby under background tasks');
    const tbPill0 = titlebar.querySelector('[data-testid="borealis-topbar-swarm-pill"]');
    assert.ok(!tbPill0 || tbPill0.getAttribute('data-standby') === 'true', 'Topbar Swarm pill must stay standby (0 active) under background tasks');

    // 2d) Real running subagent DOES activate Swarm cleanly
    mockState2.trajectorySummaries.indexes.byParent['conv-main']['child-real'] = true;
    mockState2.trajectorySummaries.indexes.activeSubagentsByParent['conv-main']['child-real'] = true;
    mockState2.trajectorySummaries.summaries['child-real'] = { status: 2, notFullyIdle: true, backgroundTaskCount: 1 };
    const rdx1 = up.getSwarmLiveStats(doc2);
    assert.equal(rdx1.activeCount, 1, 'Real running subagent (status=2) must yield activeCount === 1');
    assert.equal(rdx1.hasRunning, true);
    mh2.sync('dark', true);
    wfx2.sync();
    assert.equal(mhSwBtn?.getAttribute('data-active'), 'true', 'Masthead Swarm bean must activate for real running subagent');
    const tbPill1 = titlebar.querySelector('[data-testid="borealis-topbar-swarm-pill"]');
    assert.ok(tbPill1 && tbPill1.getAttribute('data-standby') !== 'true', 'Topbar Swarm pill must activate for real running subagent');
  } finally {
    mh2.destroy();
    wfx2.destroy();
  }

  // 2e) Static locks for client LIVE_RUN_SEL and host-workbench-enhancer fiber scoping
  const clSrc = fs.readFileSync(bPath('borealis-client.js'), 'utf8');
  const liveRunLine = clSrc.split('\n').find((l) => l.includes('LIVE_RUN_SEL =')) || '';
  assert.equal(liveRunLine.includes('running-row'), false, 'borealis-client LIVE_RUN_SEL must not include background running-row');
  const hweSrc = fs.readFileSync(path.join(ROOT, 'host-workbench-enhancer.js'), 'utf8');
  const probeBlock = hweSrc.slice(hweSrc.indexOf('function probeActiveFiberSubagents'), hweSrc.indexOf('let cachedFiberBridge'));
  assert.equal(probeBlock.includes('running-items-panel'), false, 'probeActiveFiberSubagents must not anchor on running-items-panel');
  assert.ok(probeBlock.includes('backgroundTaskCount'), 'probeActiveFiberSubagents must filter bgOnly trajectories');
});

test('Borealis keeps Prism mascot channels disabled', () => {
  // 1) Mascot & MascotBond channels compile to 0 B under Borealis while staying active under Classic
  const borCfg = { ...cdp.DEFAULT_CONFIG, themeId: 'borealis', mascot: 'crab' };
  const clsCfg = { ...cdp.DEFAULT_CONFIG, themeId: 'classic', mascot: 'crab' };
  assert.equal(cdp.shouldEnableMascot(borCfg), false);
  assert.equal(cdp.buildMascotChannelExpression(borCfg, { noDiskCache: true }), '');
  assert.equal(cdp.shouldEnableMascotBond(borCfg), false);
  assert.equal(cdp.buildMascotBondChannelExpression(borCfg, { noDiskCache: true }), '');
  assert.equal(cdp.shouldEnableMascot(clsCfg), true);
  assert.ok(cdp.buildMascotChannelExpression(clsCfg, { noDiskCache: true }).length > 0);
  assert.equal(cdp.shouldEnableMascotBond(clsCfg), true);
  assert.ok(cdp.buildMascotBondChannelExpression(clsCfg, { noDiskCache: true }).length > 0);
  const uiRtSrc = fs.readFileSync(path.join(ROOT, 'ui-runtime.js'), 'utf8');
  assert.match(uiRtSrc, /const isMascotEnabled\s*=\s*\(\)\s*=>\s*!isExtTheme\(\)\s*&&/);

});

test('Private Borealis quota refresh and localized icon-kit compatibility', borealisSourceOnly, async () => {
  // 2) Borealis Quotas 60s manual force-refresh button & compat helper
  const { doc: qDoc } = createSettingsMiniDom();
  const metricCalls = [];
  let updatedSnap = null;
  let passiveCfg = false;
  const qWin = {
    document: qDoc,
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    __agPrism: { getState: () => ({ cfg: { telemetryPassiveQuotaOnly: passiveCfg } }) },
    __agPrismTelemetry: { updateSnapshot: (s) => { updatedSnap = s; } },
    agPulseHost: {
      async getMetrics(req) {
        metricCalls.push(req);
        return { groups: [{ id: 'gemini', remainingPercent: 88 }], quotaCooldownMs: 60000, quotaContextKey: 'acct-a' };
      },
    },
  };
  const qCtx = vm.createContext({ window: qWin, globalThis: qWin, document: qDoc, Date, Math, Promise, Map, Set, Object, Array, Number, String, Boolean, RegExp, setTimeout, clearTimeout, setInterval, clearInterval });
  qCtx.globalThis = qWin;
  vm.runInContext(fs.readFileSync(bPath('borealis-prism-compat.js'), 'utf8'), qCtx);
  const pc = qWin.__agPrismBorealisModules.prismCompat;

  const qDock = qDoc.createElement('div');
  const qHead = qDoc.createElement('div'); qHead.className = 'hv4-island-head';
  const qClose = qDoc.createElement('button'); qClose.className = 'hv4-island-close';
  const qMeta = qDoc.createElement('div'); qMeta.className = 'hv4-island-live-meta';
  const qSpan = qDoc.createElement('span'); qSpan.textContent = '5h / 周双窗';
  qMeta.appendChild(qSpan); qHead.appendChild(qClose); qDock.appendChild(qHead); qDock.appendChild(qMeta);
  let hydrated = 0;
  const rfCtl = pc.mountQuotaRefreshBtn(qDoc, qDock, { isVisible: () => true, onHydrate: () => { hydrated += 1; } });
  const rfBtn = qHead.querySelector('[data-testid="borealis-quota-refresh-btn"]');
  assert.ok(rfBtn, 'mountQuotaRefreshBtn must mount [data-testid="borealis-quota-refresh-btn"]');

  // Untrusted synthetic click is ignored
  rfBtn.dispatchEvent?.({ type: 'click', isTrusted: false, stopPropagation() {} });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(metricCalls.length, 0, 'Untrusted click must not invoke getMetrics');

  // Passive mode returns reason: 'passive' without invoking getMetrics
  passiveCfg = true;
  const passRes = await pc.forceRefreshQuotas();
  assert.deepEqual({ ...passRes }, { ok: false, reason: 'passive', cooldownMs: 0 });
  assert.equal(metricCalls.length, 0);

  // Active mode sends exact manualQuotaForceRefresh payload & locks 60s cooldown
  passiveCfg = false;
  const okRes = await pc.forceRefreshQuotas();
  assert.equal(okRes.ok, true);
  assert.equal(okRes.reason, 'ok');
  assert.ok(okRes.cooldownMs > 50000);
  assert.deepEqual({ ...metricCalls[0] }, { conversationId: null, force: true, quotaRefresh: true, manualQuotaForceRefresh: true, selectLatest: false });
  assert.ok(updatedSnap && Array.isArray(updatedSnap.groups));
  const cdRes = await pc.forceRefreshQuotas();
  assert.equal(cdRes.ok, false);
  assert.equal(cdRes.reason, 'cooldown');
  assert.equal(metricCalls.length, 1, 'Cooldown must block duplicate forceRefreshQuotas');
  rfCtl.sync();
  assert.equal(rfBtn.disabled, true, 'Refresh button must be disabled during 60s cooldown');
  assert.ok(hydrated >= 0);
  rfCtl.destroy();

  // 3) borealis-icon-kit NAV_SCREENS whitelist + 11-locale Workspaces/Projects h2 exclusion
  const mkINode = (tag, attrs = {}, text = '') => {
    const stMap = new Map();
    const el = {
      nodeType: 1, tagName: tag.toUpperCase(), _attrs: new Map(Object.entries(attrs).map(([k, v]) => [k, String(v)])),
      _kids: [], parentNode: null, parentElement: null, isConnected: true, hidden: false, textContent: text,
      style: { setProperty(k, v) { stMap.set(k, String(v)); }, removeProperty(k) { stMap.delete(k); }, getPropertyValue(k) { return stMap.get(k) || ''; } },
      get children() { return this._kids; },
      get firstChild() { return this._kids[0] || null; },
      get previousElementSibling() {
        const p = this.parentNode;
        if (!p) return null;
        const i = p._kids.indexOf(this);
        return i > 0 ? p._kids[i - 1] : null;
      },
      get className() { return this._attrs.get('class') || ''; },
      set className(v) { this._attrs.set('class', String(v)); },
      getAttribute(k) { return k === 'class' ? this.className || null : (this._attrs.get(k) ?? null); },
      setAttribute(k, v) { this._attrs.set(k, String(v)); },
      removeAttribute(k) { this._attrs.delete(k); },
      hasAttribute(k) { return this._attrs.has(k); },
      appendChild(c) { c.parentNode = c.parentElement = this; this._kids.push(c); return c; },
      insertBefore(c, ref) { c.parentNode = c.parentElement = this; const i = ref ? this._kids.indexOf(ref) : -1; if (i >= 0) this._kids.splice(i, 0, c); else this._kids.push(c); return c; },
      remove() { if (!this.parentNode) return; const i = this.parentNode._kids.indexOf(this); if (i >= 0) this.parentNode._kids.splice(i, 1); this.parentNode = this.parentElement = null; },
      matches(sel) {
        for (const raw of sel.split(',')) {
          const s = raw.trim();
          if (!s) continue;
          if (s === 'h2' && this.tagName === 'H2') return true;
          if (s === 'svg' && this.tagName === 'SVG') return true;
          if (s === 'img' && this.tagName === 'IMG') return true;
          if (s === 'button' && this.tagName === 'BUTTON') return true;
          if (s === '[data-testid="settings-sidebar"] button' && this.tagName === 'BUTTON' && this.closest('[data-testid="settings-sidebar"]')) return true;
          if (s === '[data-testid^="settings-nav-item-"]' && (this.getAttribute('data-testid') || '').startsWith('settings-nav-item-')) return true;
          if (s.startsWith('.') && this.className.split(/\s+/).includes(s.slice(1).split('.')[0])) return true;
          const am = s.match(/^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i);
          if (am && (am[2] === undefined ? this.hasAttribute(am[1]) : this.getAttribute(am[1]) === am[2])) return true;
        }
        return false;
      },
      closest(sel) { for (let c = this; c; c = c.parentElement) if (c.matches(sel)) return c; return null; },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const k of n._kids) { if (k.matches(sel)) out.push(k); walk(k); } };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    };
    return el;
  };
  const iBody = mkINode('body');
  const iDoc = {
    body: iBody,
    documentElement: mkINode('html'),
    createElement: (t) => mkINode(t),
    createElementNS: (_ns, t) => mkINode(t),
    querySelectorAll: (s) => iBody.querySelectorAll(s),
    querySelector: (s) => iBody.querySelector(s),
  };
  const sidebar = mkINode('div', { 'data-testid': 'settings-sidebar' });
  const btns = {};
  const mkSection = (heading, items) => {
    const hdWrap = mkINode('div');
    hdWrap.appendChild(mkINode('h2', {}, heading));
    const grp = mkINode('div');
    const inner = mkINode('div');
    for (const tid of items) {
      const b = mkINode('button', { 'data-testid': `settings-nav-item-${tid}` });
      b.appendChild(mkINode('svg'));
      inner.appendChild(b);
      btns[`${heading}:${tid}`] = b;
    }
    grp.appendChild(inner); sidebar.appendChild(hdWrap); sidebar.appendChild(grp);
  };
  mkSection('General', ['account', 'models']);
  mkSection('Projekte', ['account', 'conversations']);
  mkSection('工作区', ['models']);
  iBody.appendChild(sidebar);
  const iWin = { document: iDoc, getComputedStyle: () => ({ display: 'flex', visibility: 'visible' }) };
  const iCtx = vm.createContext({ window: iWin, globalThis: iWin, document: iDoc, Map, Set, Object, Array, String, Number, Boolean, RegExp, Math });
  iCtx.globalThis = iWin;
  vm.runInContext(fs.readFileSync(bPath('borealis-icon-kit.js'), 'utf8'), iCtx);
  const ik = iWin.__agPrismBorealisModules.createIconKitController(iDoc);
  try {
    ik.sync('dark');
    assert.ok(btns['General:account'].querySelector('.ag-br-kit-icon'), 'General Account item must receive Borealis icon');
    assert.ok(btns['General:models'].querySelector('.ag-br-kit-icon'), 'General Models item must receive Borealis icon');
    assert.equal(btns['Projekte:account'].querySelector('.ag-br-kit-icon'), null, 'German Projekte user item colliding with NAV_SCREENS must be skipped');
    assert.ok(btns['Projekte:conversations'].querySelector('.ag-br-kit-icon'), 'conversations under Projekte remains allowed');
    assert.equal(btns['工作区:models'].querySelector('.ag-br-kit-icon'), null, 'Chinese 工作区 user item must be skipped');
  } finally {
    ik.destroy();
  }
});
