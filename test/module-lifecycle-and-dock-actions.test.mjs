// 模块生命周期、Dock 动作/RPC、代理独立解耦与守护热重载综合单测
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  WALLPAPER_ALLOWED_ACTIONS,
  WALLPAPER_MUTATING_ACTIONS,
} from '../src/daemon/constants.mjs';
import {
  clearAiModuleApiKeys,
  disableModule,
  undoModuleDisable,
} from '../src/daemon/module-lifecycle-service.mjs';
import {
  executePrismDockAction,
  handlePrismDockBinding,
} from '../src/daemon/prism-dock-rpc.mjs';
import { ChannelServiceManager } from '../src/daemon/channel-services.mjs';
import { DaemonLoop } from '../src/daemon/daemon-loop.mjs';
import { PrismDaemon } from '../src/daemon/index.mjs';
import { createProxyFetch } from '../sidecars/daemon/proxy-fetch.mjs';

const require = createRequire(import.meta.url);
const { DEFAULT_CONFIG, createFreshInstallConfig } = require('../src/config/schema.cjs');

function makeTmpDir(prefix = 'prism-lifecycle-dock-') {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function makeFakeOrchestrator(rootDir, cfgRef) {
  return {
    _rootDir: rootDir,
    isRunning: () => true,
    _configFingerprintTracker: { recordSelfWrite() {} },
    services: {
      _wallpaperStopped: false,
      reloadCalls: 0,
      syncCalls: [],
      reloadLlmConfig() { this.reloadCalls += 1; },
      syncOptionalServices(cfg) { this.syncCalls.push(cfg); },
    },
    broadcastConfigRefresh: async () => {},
  };
}

test('constants whitelist includes reset-media-preset in both allowed and mutating wallpaper sets', () => {
  assert.equal(WALLPAPER_ALLOWED_ACTIONS.has('reset-media-preset'), true);
  assert.equal(WALLPAPER_MUTATING_ACTIONS.has('reset-media-preset'), true);
});

test('disableModule("wallpaper") restores preWallpaperTheme into themeOverride, records memory, and undo reverts it', (t) => {
  const dir = makeTmpDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const wpCfgPath = path.join(dir, 'obsidian-prism-wallpaper.json');
  fs.writeFileSync(wpCfgPath, JSON.stringify({ version: 2, enabled: true, preWallpaperTheme: 'light' }), 'utf8');

  const initialCfg = { ...DEFAULT_CONFIG, themeOverride: 'dark', features: { wallpaper: true, ai: true } };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(initialCfg, null, 2), 'utf8');

  const res = disableModule(dir, 'wallpaper', initialCfg);
  assert.equal(res.ok, true);
  assert.equal(res.config.themeOverride, 'light');
  assert.equal(res.config.features.wallpaper, false);
  assert.equal(res.memory.config.themeOverride, 'dark');

  const onDisk = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
  assert.equal(onDisk.themeOverride, 'light');

  const undone = undoModuleDisable(dir, res.undoToken, onDisk);
  assert.equal(undone.ok, true);
  assert.equal(undone.config.themeOverride, 'dark');
  assert.equal(undone.config.features.wallpaper, true);

  // Invalid preWallpaperTheme must be ignored
  fs.writeFileSync(wpCfgPath, JSON.stringify({ version: 2, enabled: true, preWallpaperTheme: 'neon-invalid' }), 'utf8');
  const resInvalid = disableModule(dir, 'wallpaper', { ...DEFAULT_CONFIG, themeOverride: 'dark' });
  assert.equal(resInvalid.config.themeOverride, 'dark');
});

test('clearAiModuleApiKeys and disableModule("ai", { clearApiKeys: true }) delete thought cache + .tmp safely and invoke clearThoughtCache', (t) => {
  const dir = makeTmpDir();
  const legacyDir = makeTmpDir('prism-legacy-');
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(legacyDir, { recursive: true, force: true });
  });

  const writeAiFixture = () => {
    fs.writeFileSync(path.join(dir, 'llm-profiles.json'), JSON.stringify({
      version: 1,
      profiles: [{ id: 'p1', apiKey: 'sk-secret-123' }],
      bindings: { thought: { mode: 'llm', profileId: 'p1' }, suggester: { enabled: true, profileId: 'p1' } },
    }), 'utf8');
    fs.writeFileSync(path.join(dir, 'obsidian-prism-thought.json'), JSON.stringify({ mode: 'llm', apiKey: 'sk-old' }), 'utf8');
    fs.writeFileSync(path.join(dir, 'obsidian-prism-suggester.json'), JSON.stringify({ enabled: true, apiKey: 'sk-sugg' }), 'utf8');
    fs.writeFileSync(path.join(dir, 'obsidian-prism-thought-cache.json'), '{"a":"b"}', 'utf8');
    fs.writeFileSync(path.join(dir, 'obsidian-prism-thought-cache.json.tmp'), '{"tmp":1}', 'utf8');
    fs.writeFileSync(path.join(legacyDir, 'obsidian-prism-thought-cache.json'), '{"legacy":1}', 'utf8');
    fs.writeFileSync(path.join(legacyDir, 'obsidian-prism-thought-cache.json.tmp'), '{"legacyTmp":1}', 'utf8');
  };

  // 1) clearAiModuleApiKeys
  writeAiFixture();
  let memCleared = 0;
  const clearRes = clearAiModuleApiKeys(dir, { ...DEFAULT_CONFIG, thoughtTranslate: 'ai' }, {
    legacyConfigDir: legacyDir,
    clearThoughtCache: () => { memCleared += 1; },
  });
  assert.equal(clearRes.ok, true);
  assert.equal(clearRes.apiKeysCleared, true);
  assert.equal(memCleared, 1);
  assert.equal(fs.existsSync(path.join(dir, 'obsidian-prism-thought-cache.json')), false);
  assert.equal(fs.existsSync(path.join(dir, 'obsidian-prism-thought-cache.json.tmp')), false);
  assert.equal(fs.existsSync(path.join(legacyDir, 'obsidian-prism-thought-cache.json')), false);
  assert.equal(fs.existsSync(path.join(legacyDir, 'obsidian-prism-thought-cache.json.tmp')), false);

  // 2) disableModule('ai', { clearApiKeys: true, clearCache: false })
  writeAiFixture();
  let disableMemCleared = 0;
  const disRes = disableModule(dir, 'ai', { ...DEFAULT_CONFIG, thoughtTranslate: 'ai' }, {
    legacyConfigDir: legacyDir,
    clearApiKeys: true,
    clearCache: false,
    clearThoughtCache: () => { disableMemCleared += 1; },
  });
  assert.equal(disRes.ok, true);
  assert.equal(disRes.apiKeysCleared, true);
  assert.equal(disableMemCleared, 1);
  assert.equal(fs.existsSync(path.join(dir, 'obsidian-prism-thought-cache.json')), false);
  assert.equal(fs.existsSync(path.join(dir, 'obsidian-prism-thought-cache.json.tmp')), false);
  assert.equal(fs.existsSync(path.join(legacyDir, 'obsidian-prism-thought-cache.json')), false);

  // 3) Rollback failure must NOT delete thought cache or call clearThoughtCache
  writeAiFixture();
  let rolledBackMemCleared = 0;
  assert.throws(() => clearAiModuleApiKeys(dir, { ...DEFAULT_CONFIG, thoughtTranslate: 'ai' }, {
    legacyConfigDir: legacyDir,
    clearThoughtCache: () => { rolledBackMemCleared += 1; },
    writeFileAtomicSync: () => { throw new Error('disk full'); },
  }));
  assert.equal(rolledBackMemCleared, 0);
  assert.equal(fs.existsSync(path.join(dir, 'obsidian-prism-thought-cache.json')), true);
});

test('getLlmService refreshes servicesRef & loggerRef across calls so reloadLlmConfig and logger never drop', async (t) => {
  const dir = makeTmpDir();
  const legacyDir = makeTmpDir('prism-llm-leg-');
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(legacyDir, { recursive: true, force: true });
  });

  // First call without channelServices or logger (simulates early call before services attach)
  const first = await executePrismDockAction('llm-state', {}, {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: legacyDir,
    readConfig: () => ({ ...DEFAULT_CONFIG }),
  });
  assert.equal(first.ok, true);

  // Second call WITH channelServices and logger -> cached singleton must refresh both refs!
  let reloadCount = 0;
  const logs = [];
  const saved = await executePrismDockAction('llm-save-profile', {
    profile: {
      id: 'prof-1',
      name: 'Test',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-test-key',
    },
  }, {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: legacyDir,
    channelServices: { reloadLlmConfig: () => { reloadCount += 1; } },
    logger: { log: (m) => logs.push(m) },
    readConfig: () => ({ ...DEFAULT_CONFIG }),
  });
  assert.equal(saved.ok, true);
  assert.ok(reloadCount >= 1, 'onLegacyConfigSynced must forward to refreshed servicesRef.reloadLlmConfig');

  // Trigger a logger call via llm-test-profile with invalid/unreachable URL or mock failure
  const failedTest = await executePrismDockAction('llm-test-profile', {
    profile: {
      id: 'prof-1',
      baseUrl: 'http://169.254.169.254/v1',
      model: 'gpt-4o-mini',
      apiKey: 'sk-secret-must-redact',
    },
  }, {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: legacyDir,
    channelServices: { reloadLlmConfig: () => { reloadCount += 1; } },
    logger: { log: (m) => logs.push(m) },
    readConfig: () => ({ ...DEFAULT_CONFIG }),
  });
  assert.equal(failedTest.ok, false);
  // Ensure no secret leaked in any captured logs
  for (const line of logs) {
    assert.equal(String(line).includes('sk-secret-must-redact'), false);
  }
});

test('module-enable for wallpaper awaits startWallpaperStudioServer BEFORE broadcast refresh', async (t) => {
  const dir = makeTmpDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let currentCfg = { ...DEFAULT_CONFIG, hiddenDockTabs: 'wallpaper', features: { wallpaper: false, ai: true } };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(currentCfg), 'utf8');

  const order = [];
  const services = {
    _wallpaperStopped: true,
    startWallpaperStudioServer: async () => {
      await new Promise((r) => setTimeout(r, 25));
      order.push('studio-started');
      return { started: true, port: 43210 };
    },
  };

  const res = await executePrismDockAction('module-enable', { moduleId: 'wallpaper' }, {
    baseDir: dir,
    configDir: dir,
    channelServices: services,
    readConfig: () => currentCfg,
    writeConfig: (c) => { currentCfg = c; },
    broadcastConfigRefresh: async () => { order.push('refresh'); },
  });
  assert.equal(res.ok, true);
  assert.equal(services._wallpaperStopped, false);
  assert.deepEqual(order, ['studio-started', 'refresh']);
});

test('config-patch coordinates wallpaper live scene on themeOverride/skin/theme in both orchestrator and fallback paths', async (t) => {
  const dir = makeTmpDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let currentCfg = { ...DEFAULT_CONFIG, themeOverride: 'dark' };
  const reconcileCalls = [];

  const services = {
    _wallpaperStopped: false,
    _lazyWallpaperService: {
      reconcileActiveLiveScene: async (reason, opts) => {
        reconcileCalls.push({ reason, opts });
      },
    },
  };

  // 1) Fallback path (no updateConfigBatchWithResult)
  const r1 = await executePrismDockAction('config-patch', { patch: { themeOverride: 'light' } }, {
    baseDir: dir,
    configDir: dir,
    channelServices: services,
    readConfig: () => currentCfg,
    writeConfig: (c) => { currentCfg = c; },
    broadcastConfigRefresh: async () => {},
  });
  assert.equal(r1.ok, true);
  assert.equal(reconcileCalls.length, 1);
  assert.equal(reconcileCalls[0].reason, 'theme-change');
  assert.equal(reconcileCalls[0].opts.activeTheme, 'light');

  // 2) Orchestrator updateConfigBatchWithResult path
  const orch = {
    _rootDir: dir,
    services,
    updateConfigBatchWithResult: (patch) => {
      currentCfg = { ...currentCfg, ...patch };
      return { ok: true, config: currentCfg };
    },
  };
  const r2 = await executePrismDockAction('config-patch', { patch: { themeOverride: 'dark' } }, {
    baseDir: dir,
    configDir: dir,
    rpc: { channelOrchestrator: orch },
    readConfig: () => currentCfg,
    broadcastConfigRefresh: async () => {},
  });
  assert.equal(r2.ok, true);
  assert.equal(reconcileCalls.length, 2);
  assert.equal(reconcileCalls[1].opts.activeTheme, 'dark');

  // 3) Stopped wallpaper skips reconciliation
  services._wallpaperStopped = true;
  const r3 = await executePrismDockAction('config-patch', { patch: { themeOverride: 'light' } }, {
    baseDir: dir,
    configDir: dir,
    channelServices: services,
    readConfig: () => currentCfg,
    writeConfig: (c) => { currentCfg = c; },
    broadcastConfigRefresh: async () => {},
  });
  assert.equal(r3.ok, true);
  assert.equal(reconcileCalls.length, 2);
});

test('config-reset, config-import, and snapshot-restore align features with hiddenDockTabs and refresh optional/LLM services', async (t) => {
  const dir = makeTmpDir();
  const legacyDir = makeTmpDir('prism-reset-leg-');
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(legacyDir, { recursive: true, force: true });
  });

  let currentCfg = {
    ...DEFAULT_CONFIG,
    hiddenDockTabs: 'wallpaper,ai',
    thoughtTranslate: 'off',
    themeOverride: 'light',
    uiFontSize: 16,
    features: { ai: false, wallpaper: false, dockWidthPx: 480 },
  };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(currentCfg, null, 2), 'utf8');

  const services = {
    syncCalls: [],
    reloadCount: 0,
    syncOptionalServices: (c) => { services.syncCalls.push(c); },
    reloadLlmConfig: () => { services.reloadCount += 1; },
  };
  const ctx = {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: legacyDir,
    channelServices: services,
    readConfig: () => currentCfg,
    writeConfig: (c) => {
      currentCfg = c;
      fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(c, null, 2), 'utf8');
    },
    broadcastConfigRefresh: async () => {},
  };

  // Create snapshot with disabled ai & wallpaper
  const snapRes = await executePrismDockAction('snapshot-create', { reason: 'before-test' }, ctx);
  assert.equal(snapRes.ok, true);

  // 1) config-reset must reset hiddenDockTabs='' AND restore features.ai=true, features.wallpaper=true, and drop dockWidthPx
  const resetRes = await executePrismDockAction('config-reset', {}, ctx);
  assert.equal(resetRes.ok, true);
  assert.equal(resetRes.config.hiddenDockTabs, '');
  assert.equal(resetRes.config.features.ai, true);
  assert.equal(resetRes.config.features.wallpaper, true);
  assert.equal(resetRes.config.features.dockWidthPx, undefined);
  assert.equal(resetRes.config.themeOverride, DEFAULT_CONFIG.themeOverride);
  assert.equal(resetRes.config.uiFontSize, DEFAULT_CONFIG.uiFontSize);
  assert.ok(services.syncCalls.length >= 1);
  assert.ok(services.reloadCount >= 1);

  // 2) config-import hiding 'ai' aligns features.ai=false, features.wallpaper=true, preserves dockWidthPx
  currentCfg = { ...currentCfg, features: { ai: true, wallpaper: true, dockWidthPx: 450 } };
  const impRes = await executePrismDockAction('config-import', { config: { hiddenDockTabs: 'ai' } }, ctx);
  assert.equal(impRes.ok, true);
  assert.equal(impRes.config.features.ai, false);
  assert.equal(impRes.config.features.wallpaper, true);
  assert.equal(impRes.config.features.dockWidthPx, 450);

  // 3) snapshot-restore restores hiddenDockTabs='wallpaper,ai' and aligns features.ai=false, features.wallpaper=false
  const restoreRes = await executePrismDockAction('snapshot-restore', { id: snapRes.id }, ctx);
  assert.equal(restoreRes.ok, true);
  assert.equal(restoreRes.config.hiddenDockTabs, 'wallpaper,ai');
  assert.equal(restoreRes.config.features.ai, false);
  assert.equal(restoreRes.config.features.wallpaper, false);
  assert.ok(services.syncCalls.length >= 3);
  assert.ok(services.reloadCount >= 3);
});

test('proxy-get and proxy-save work independently when thoughtTranslate="off" and immediately invalidate global proxyFetch caches', async (t) => {
  const dir = makeTmpDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const thoughtFile = path.join(dir, 'obsidian-prism-thought.json');

  const { ThoughtTranslatorService } = await import('../vendor/thought-translator/translator-service.mjs');
  const svc = new ThoughtTranslatorService({ configDir: dir });

  // Warm up a proxyFetch reading from the same thoughtFile with OS proxy available
  const pf = createProxyFetch({
    env: {},
    platform: 'win32',
    thoughtConfigFile: thoughtFile,
    nowFn: () => 10_000,
    execFileAsyncFn: async () => '    ProxyEnable    REG_DWORD    0x1\r\n    ProxyServer    REG_SZ    127.0.0.1:9999\r\n',
  });
  assert.equal((await pf.resolveProxyForUrl('https://api.example.com/a'))?.port, 9999);

  let reloadCount = 0;
  const ctx = {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: dir,
    thoughtService: svc,
    channelServices: {
      _thoughtStopped: true,
      _lazyThoughtService: svc,
      reloadLlmConfig: () => { reloadCount += 1; },
    },
    readConfig: () => ({ ...DEFAULT_CONFIG, thoughtTranslate: 'off', features: { ai: false, wallpaper: true } }),
  };

  // proxy-get defaults to auto
  const g0 = await executePrismDockAction('proxy-get', {}, ctx);
  assert.equal(g0.ok, true);
  assert.equal(g0.proxyMode, 'auto');

  // proxy-save custom proxy -> immediately invalidates pf cache
  const s1 = await executePrismDockAction('proxy-save', {
    proxyMode: 'custom',
    customProxyUrl: 'http://user:pass@127.0.0.1:7890',
  }, ctx);
  assert.equal(s1.ok, true);
  assert.equal(s1.proxyMode, 'custom');
  assert.equal(s1.hasProxyCredentials, true);
  assert.equal(s1.customProxyUrl.includes('pass'), false, 'saved response must mask credentials');
  assert.ok(reloadCount >= 1);
  assert.equal((await pf.resolveProxyForUrl('https://api.example.com/a'))?.port, 7890);

  // proxy-save direct -> immediately blocks OS proxy without waiting 30s TTL
  const s2 = await executePrismDockAction('proxy-save', { proxyMode: 'direct' }, ctx);
  assert.equal(s2.ok, true);
  assert.equal(s2.proxyMode, 'direct');
  assert.equal(await pf.resolveProxyForUrl('https://api.example.com/a'), null);

  // proxy-save invalid URL returns ok:false
  const sBad = await executePrismDockAction('proxy-save', { proxyMode: 'custom', customProxyUrl: 'ftp://127.0.0.1:21' }, ctx);
  assert.equal(sBad.ok, false);
  assert.equal(sBad.code, 'invalid_proxy_url');
});

test('handlePrismDockBinding clears renderer thought localStorage cache and calls reloadLlmConfig on AI mutations & config resets', async (t) => {
  const dir = makeTmpDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(DEFAULT_CONFIG), 'utf8');
  fs.writeFileSync(path.join(dir, 'llm-profiles.json'), JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: 'sk-1' }], bindings: {} }), 'utf8');

  const evals = [];
  const orch = makeFakeOrchestrator(dir);
  const rpc = {
    channelOrchestrator: orch,
    legacyConfigDir: dir,
    sessionRegistry: { sessions: new Map() },
  };
  const entry = { session: { closed: false }, sidebarDocument: 1 };

  const res = await handlePrismDockBinding(
    rpc,
    entry,
    JSON.stringify({ id: 7, action: 'ai-clear-keys', payload: {} }),
    42,
    {
      isTrustedHostContext: () => true,
      resolveTrustedBroadcastContextId: () => ({ ok: true, contextId: 42 }),
      sendFireAndForgetEval: async (_session, expr) => { evals.push(expr); },
    }
  );
  assert.equal(res.ok, true);
  assert.ok(orch.services.reloadCalls >= 1);
  const refreshCall = evals.find((e) => e.includes('__agPrismThought'));
  assert.ok(refreshCall, 'must send renderer thought refresh eval');
  assert.ok(refreshCall.includes('clearLocalCache'), 'ai-clear-keys must clear renderer local thought cache');
  assert.ok(refreshCall.includes('ag_prism_thought_zh_cache_v1'), 'ai-clear-keys must clear localStorage thought cache key');
  assert.ok(refreshCall.includes('reloadConfig'));
  assert.ok(refreshCall.includes('scan'));

  // config-reset must also trigger reloadLlmConfig and renderer reload/scan
  evals.length = 0;
  const resetRes = await handlePrismDockBinding(
    rpc,
    entry,
    JSON.stringify({ id: 8, action: 'config-reset', payload: {} }),
    42,
    {
      isTrustedHostContext: () => true,
      resolveTrustedBroadcastContextId: () => ({ ok: true, contextId: 42 }),
      sendFireAndForgetEval: async (_session, expr) => { evals.push(expr); },
    }
  );
  assert.equal(resetRes.ok, true);
  assert.ok(evals.some((e) => e.includes('__agPrismThought?.reloadConfig')));
});

test('ChannelServiceManager decouples ensureThoughtService from thoughtTranslate="off" while respecting markStopping/disposeAll', async () => {
  let created = 0;
  let disposed = 0;
  const ctorOpts = [];
  class FakeThoughtService {
    constructor(opts = {}) { created += 1; ctorOpts.push(opts); }
    dispose() { disposed += 1; }
  }

  const mgr = new ChannelServiceManager({ rootDir: '' });
  mgr.loadTranslator = async () => FakeThoughtService;

  const s1 = await mgr.ensureThoughtService();
  assert.ok(s1 instanceof FakeThoughtService);
  assert.equal(created, 1);
  assert.equal(ctorOpts[0].allowInsecureHttp, false);
  assert.equal(ctorOpts[0].allowPrivateIp, false);

  // syncOptionalServices with thoughtTranslate='off' disposes idle service, sets _thoughtStopped=true, NOT _disposing
  await mgr.syncOptionalServices({ ...DEFAULT_CONFIG, thoughtTranslate: 'off', features: { ai: false } });
  assert.equal(mgr._thoughtStopped, true);
  assert.equal(mgr._disposing, false);
  assert.equal(disposed, 1);
  assert.equal(mgr._lazyThoughtService, null);

  // External proxy panel RPC can still lazily create ThoughtTranslatorService while daemon is running!
  const s2 = await mgr.ensureThoughtService();
  assert.ok(s2 instanceof FakeThoughtService);
  assert.equal(created, 2);

  // markStopping / disposeAll sets _disposing=true and blocks ensureThoughtService
  await mgr.disposeAll();
  assert.equal(mgr._disposing, true);
  assert.equal(disposed, 2);
  assert.equal(await mgr.ensureThoughtService(), null);

  // markStarted resets _disposing=false
  mgr.markStarted();
  assert.equal(mgr._disposing, false);
  const s3 = await mgr.ensureThoughtService();
  assert.ok(s3 instanceof FakeThoughtService);
});

test('DaemonLoop dynamically updates pollIntervalMs, watches AI config files (incl. legacyConfigDir), and cleans up on stop', async (t) => {
  const dir = makeTmpDir();
  const legacyDir = makeTmpDir('prism-loop-leg-');
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(legacyDir, { recursive: true, force: true });
  });

  const cfgPath = path.join(dir, 'config.json');
  fs.writeFileSync(cfgPath, JSON.stringify({ ...DEFAULT_CONFIG, pollIntervalMs: 3000 }), 'utf8');
  fs.writeFileSync(path.join(dir, 'llm-profiles.json'), JSON.stringify({ version: 1, profiles: [], bindings: {} }), 'utf8');
  const legacyThoughtPath = path.join(legacyDir, 'obsidian-prism-thought.json');
  fs.writeFileSync(legacyThoughtPath, JSON.stringify({ proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:8123' }), 'utf8');

  let livePollMs = 4500;
  let reloadLlmCalls = 0;
  let watchedCfgCalls = 0;
  const fakeServices = {
    _wallpaperStopped: true,
    markStarted() {},
    markStopping() {},
    reloadLlmConfig() { reloadLlmCalls += 1; },
    disposeAll: async () => {},
  };
  const loop = new DaemonLoop({
    pollIntervalMs: 3000,
    getPollIntervalMs: () => livePollMs,
    legacyConfigDir: legacyDir,
    getRootDir: () => dir,
    getOverridePort: () => null,
    getPortFile: () => path.join(dir, 'nonexistent.port'),
    getCdp: () => ({ readConfig: () => ({ ...DEFAULT_CONFIG, features: { wallpaper: false }, pollIntervalMs: livePollMs }) }),
    pidLock: { claimOwnership() {}, isCurrentOwner: () => true, releaseOwnership() {} },
    relaunchGuard: { _noPortSinceMs: 0, resetShortcutBackoff() {}, handleMissingCdpPort: async () => {} },
    sessionRegistry: {
      hostFsmState: 'IDLE',
      sessions: new Map(),
      clearAllTimers() {},
      closeBrowserDiscovery() {},
      detachAll: async () => {},
      scheduleImmediateTick() {},
    },
    channelOrchestrator: {
      services: fakeServices,
      swarmManager: { swarmSessions: new Map() },
      rebuildBundle() {},
      resolveWatchedConfigPath: () => cfgPath,
      syncConfigFingerprintFromDisk() {},
      isWatchedConfigUnchangedPeek: () => false,
      handleWatchedConfigChange: async () => { watchedCfgCalls += 1; },
      clearFlushTimer() {},
    },
    telemetrySubsystem: { flushUsageDiskCache() {}, disposeAll: async () => {}, releaseIdle() {}, isDisabled: () => true },
    updateStorageSubsystem: { startTimers() {}, stopTimers() {}, triggerDetachedExitArchiveSync() {} },
    enableCompileCacheGuard: false,
  });

  // Dynamic poll interval updates from valid 500..60000 and ignores invalid values
  assert.equal(loop._computeNextPollDelayMs(), 4500);
  assert.equal(loop.pollIntervalMs, 4500);
  livePollMs = 999999;
  assert.equal(loop._computeNextPollDelayMs(), 4500);
  livePollMs = 1500;
  assert.equal(loop._computeNextPollDelayMs(), 1500);

  // Warm up proxyFetch against legacyThoughtPath
  const pf = createProxyFetch({
    env: {},
    platform: 'linux',
    thoughtConfigFile: legacyThoughtPath,
    nowFn: () => 20_000,
  });
  assert.equal((await pf.resolveProxyForUrl('https://api.example.com/x'))?.port, 8123);

  loop.start({ claimPid: false, watchFiles: true });
  try {
    assert.ok(loop.fsw, 'config dir watcher must be active');
    assert.equal(loop._legacyAiWatcher, undefined, 'must NOT open second fs.watch on legacy dir (single watcher law)');
    assert.ok(loop._legacyThoughtFile, 'legacy thought file path must be tracked for lightweight mtime drift check');

    // Editing legacy obsidian-prism-thought.json triggers AI reload + proxyFetch cache invalidation via tick drift check
    loop._skipFirstLegacyThoughtCheck = false;
    loop._lastLegacyThoughtCheckAt = 0;
    fs.writeFileSync(legacyThoughtPath, JSON.stringify({ proxyMode: 'direct', customProxyUrl: '' }), 'utf8');
    fs.utimesSync(legacyThoughtPath, new Date(), new Date(Date.now() + 2000));
    assert.equal(loop._checkLegacyThoughtDrift(), true);
    assert.ok(reloadLlmCalls >= 1, 'legacy thought config edit must trigger reloadLlmConfig');
    assert.equal(await pf.resolveProxyForUrl('https://api.example.com/x'), null, 'proxyFetch cache must be invalidated by drift check');

    // Editing config.json triggers handleWatchedConfigChange and reschedules poll timer with updated pollIntervalMs
    livePollMs = 2200;
    fs.writeFileSync(cfgPath, JSON.stringify({ ...DEFAULT_CONFIG, pollIntervalMs: 2200 }), 'utf8');
    await new Promise((r) => setTimeout(r, 350));
    assert.ok(watchedCfgCalls >= 1);
    assert.equal(loop.pollIntervalMs, 2200);
  } finally {
    await loop.stop(false, { skipAutoArchive: true });
  }
  assert.equal(loop.fsw, null);
  assert.equal(loop._legacyThoughtFile, '');
  assert.equal(loop._aiReloadTimer, null);
  assert.equal(loop.timer, null);
});

test('Red-team P2 regressions: atomic AI disable rollback, ephemeral proxy service, snapshot features preserve, and wallpaper lifecycle gen guard', async (t) => {
  const dir = makeTmpDir('prism-p0a-p2-');
  const legacyDir = makeTmpDir('prism-p0a-p2-leg-');
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(legacyDir, { recursive: true, force: true });
  });

  // 1) Atomic disableModule('ai', { clearApiKeys: true, resetProfiles }) rolls back llm-profiles.json if sidecar write fails
  const llmPath = path.join(dir, 'llm-profiles.json');
  const thoughtPath = path.join(dir, 'obsidian-prism-thought.json');
  const cfgPath = path.join(dir, 'config.json');
  const origLlm = JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: 'sk-orig-1234' }], bindings: {} }, null, 2);
  fs.writeFileSync(llmPath, origLlm, 'utf8');
  fs.writeFileSync(thoughtPath, '{broken-json', 'utf8');
  fs.writeFileSync(cfgPath, JSON.stringify({ ...DEFAULT_CONFIG, features: { ai: true, wallpaper: true } }), 'utf8');

  let resetCalled = 0;
  assert.throws(() => disableModule(dir, 'ai', { ...DEFAULT_CONFIG, features: { ai: true, wallpaper: true } }, {
    legacyConfigDir: legacyDir,
    clearApiKeys: true,
    resetProfiles: () => {
      resetCalled += 1;
      fs.writeFileSync(llmPath, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: '' }], bindings: {} }), 'utf8');
      return { ok: true };
    },
  }));
  assert.equal(resetCalled, 0, 'broken sidecar JSON fails pre-check before touching llm-profiles.json');
  assert.equal(fs.readFileSync(llmPath, 'utf8'), origLlm);

  // Mid-way write failure after resetProfiles mutates llm-profiles.json rolls back llm-profiles.json
  fs.writeFileSync(thoughtPath, JSON.stringify({ mode: 'llm', apiKey: 'sk-side-999' }), 'utf8');
  assert.throws(() => disableModule(dir, 'ai', { ...DEFAULT_CONFIG, features: { ai: true, wallpaper: true } }, {
    legacyConfigDir: legacyDir,
    clearApiKeys: true,
    writeFileAtomicSync: (fp) => { if (String(fp).endsWith('obsidian-prism-thought.json')) throw new Error('disk io error'); },
    resetProfiles: () => {
      fs.writeFileSync(llmPath, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: '' }], bindings: {} }), 'utf8');
      return { ok: true };
    },
  }));
  assert.equal(fs.readFileSync(llmPath, 'utf8'), origLlm, 'llm-profiles.json must roll back when sidecar write fails');

  // Successful atomic disableModule('ai', { clearApiKeys: true }) clears keys while keeping mode='off' & enabled=false
  const suggPath = path.join(dir, 'obsidian-prism-suggester.json');
  fs.writeFileSync(suggPath, JSON.stringify({ enabled: true, apiKey: 'sk-sugg-777' }), 'utf8');
  const disOk = disableModule(dir, 'ai', { ...DEFAULT_CONFIG, features: { ai: true, wallpaper: true } }, {
    legacyConfigDir: legacyDir,
    clearApiKeys: true,
    resetProfiles: () => {
      fs.writeFileSync(llmPath, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: '' }], bindings: {} }), 'utf8');
      return { ok: true };
    },
  });
  assert.equal(disOk.ok, true);
  const thoughtDisk = JSON.parse(fs.readFileSync(thoughtPath, 'utf8'));
  const suggDisk = JSON.parse(fs.readFileSync(suggPath, 'utf8'));
  assert.equal(thoughtDisk.mode, 'off');
  assert.equal(thoughtDisk.apiKey, '');
  assert.equal(suggDisk.enabled, false);
  assert.equal(suggDisk.apiKey, '');

  // 2) proxy-get / proxy-save when _thoughtStopped uses ephemeral service without keeping _lazyThoughtService resident
  const servicesStopped = { _thoughtStopped: true, _lazyThoughtService: null, reloadLlmConfig() {} };
  const proxyCtx = {
    baseDir: dir, configDir: dir, legacyConfigDir: legacyDir,
    channelServices: servicesStopped,
    readConfig: () => ({ ...DEFAULT_CONFIG, thoughtTranslate: 'off' }),
  };
  const epGet = await executePrismDockAction('proxy-get', {}, proxyCtx);
  assert.equal(epGet.ok, true);
  assert.equal(servicesStopped._lazyThoughtService, null);
  const epSave = await executePrismDockAction('proxy-save', { proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:7895' }, proxyCtx);
  assert.equal(epSave.ok, true);
  assert.equal(servicesStopped._lazyThoughtService, null, 'proxy-save while stopped must not keep resident ThoughtTranslatorService');

  // 3) snapshot-restore, config-import & config-patch preserve explicit features.ai=false even if hiddenDockTabs lacked 'ai', and syncOptionalServices
  let syncCalls = 0;
  let curCfg = { ...DEFAULT_CONFIG, hiddenDockTabs: '', features: { ai: false, wallpaper: true } };
  fs.writeFileSync(cfgPath, JSON.stringify(curCfg), 'utf8');
  const snapCtx = {
    baseDir: dir, configDir: dir, legacyConfigDir: legacyDir,
    channelServices: { syncOptionalServices() { syncCalls += 1; }, reloadLlmConfig() {} },
    readConfig: () => curCfg,
    writeConfig: (c) => { curCfg = c; fs.writeFileSync(cfgPath, JSON.stringify(c), 'utf8'); },
    broadcastConfigRefresh: async () => {},
  };
  const snap = await executePrismDockAction('snapshot-create', { reason: 'manual' }, snapCtx);
  curCfg = { ...DEFAULT_CONFIG, hiddenDockTabs: '', features: { ai: true, wallpaper: true } };
  const rest = await executePrismDockAction('snapshot-restore', { id: snap.id }, snapCtx);
  assert.equal(rest.ok, true);
  assert.equal(rest.config.features.ai, false, 'snapshot-restore must preserve disabled features.ai');
  assert.ok(rest.config.hiddenDockTabs.includes('ai'));

  curCfg = { ...DEFAULT_CONFIG, hiddenDockTabs: '', features: { ai: true, wallpaper: true } };
  const imp = await executePrismDockAction('config-import', { config: { hiddenDockTabs: '', features: { ai: false, wallpaper: true } } }, snapCtx);
  assert.equal(imp.ok, true);
  assert.equal(imp.config.features.ai, false, 'config-import must preserve explicit features.ai=false');
  assert.ok(imp.config.hiddenDockTabs.includes('ai'));

  syncCalls = 0;
  curCfg = { ...DEFAULT_CONFIG, hiddenDockTabs: '', features: { ai: true, wallpaper: true } };
  const patched = await executePrismDockAction('config-patch', { patch: { hiddenDockTabs: '', features: { ai: false, wallpaper: true } } }, snapCtx);
  assert.equal(patched.ok, true);
  assert.equal(patched.config.features.ai, false, 'config-patch must preserve explicit features.ai=false');
  assert.ok(patched.config.hiddenDockTabs.includes('ai'));
  assert.ok(syncCalls >= 1, 'config-patch must sync optional services');

  // 4) Rapid wallpaper disable -> enable serializes cleanly even with async weBridge stopAll delay
  let wpSvc = { _wallpaperStopped: false, starts: 0, async startWallpaperStudioServer() { this.starts += 1; return { started: true }; } };
  let wpCfg = { ...DEFAULT_CONFIG, features: { ai: true, wallpaper: true } };
  const wpEvents = [];
  const wpCtx = {
    baseDir: dir, configDir: dir, channelServices: wpSvc,
    getWeBridgeService: () => ({ async stopAll() { await new Promise((r) => setTimeout(r, 25)); wpEvents.push('we-stopped'); } }),
    readConfig: () => wpCfg, writeConfig: (c) => { wpCfg = c; }, broadcastConfigRefresh: async () => {},
  };
  const pDisable = executePrismDockAction('module-disable', { moduleId: 'wallpaper' }, wpCtx);
  await new Promise((r) => setTimeout(r, 5));
  const pEnable = executePrismDockAction('module-enable', { moduleId: 'wallpaper' }, wpCtx);
  await Promise.all([pDisable, pEnable]);
  assert.equal(wpSvc._wallpaperStopped, false);
  assert.ok(wpSvc.starts >= 1);
});

test('PrismDaemon wires dynamic getPollIntervalMs when pollIntervalMs omitted or dynamicPollInterval=true, and respects fixed test overrides', () => {
  const dDefault = new PrismDaemon({ silent: true, enableAutoUpdateTimer: false, enableStorageGuardTimer: false });
  assert.equal(typeof dDefault.daemonLoop._getPollIntervalMs, 'function');

  const dFixed = new PrismDaemon({ pollIntervalMs: 250, silent: true, enableAutoUpdateTimer: false, enableStorageGuardTimer: false });
  assert.equal(dFixed.daemonLoop._getPollIntervalMs, null);
  assert.equal(dFixed.daemonLoop._computeNextPollDelayMs(), 250);

  const dCli = new PrismDaemon({ pollIntervalMs: 3000, dynamicPollInterval: true, silent: true, enableAutoUpdateTimer: false, enableStorageGuardTimer: false });
  assert.equal(typeof dCli.daemonLoop._getPollIntervalMs, 'function');
});

test('Redteam R2 P1-5: proxy-get and proxy-save patch ONLY proxyMode/customProxyUrl without rewriting legacy top-level credentials or synthesizing profiles', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-r2-p1-5-proxy-legacy-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const thoughtFile = path.join(dir, 'obsidian-prism-thought.json');
  const proxyFile = path.join(dir, 'obsidian-prism-proxy.json');
  const legacyPayload = {
    baseUrl: 'https://legacy-relay.example.com/v1',
    apiKey: 'sk-legacy-top-9999',
    model: 'legacy-m1',
    stylePreset: 'technical',
    customFieldKeep: 42,
  };
  fs.writeFileSync(thoughtFile, JSON.stringify(legacyPayload, null, 2) + '\n', 'utf8');
  const thoughtRawBefore = fs.readFileSync(thoughtFile, 'utf8');

  const services = { _thoughtStopped: true, _lazyThoughtService: null, reloadLlmConfigCalled: 0, reloadLlmConfig() { this.reloadLlmConfigCalled += 1; } };
  const ctx = {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: dir,
    channelServices: services,
    readConfig: () => ({ ...DEFAULT_CONFIG }),
    writeConfig: () => {},
  };

  const g0 = await executePrismDockAction('proxy-get', {}, ctx);
  assert.equal(g0.ok, true);
  assert.equal(g0.proxyMode, 'auto');
  assert.equal(g0.customProxyUrl, '');
  assert.equal(fs.existsSync(proxyFile), false, 'legacy thought config without proxy fields must NOT synthesize obsidian-prism-proxy.json');

  const s1 = await executePrismDockAction('proxy-save', {
    proxyMode: 'custom',
    customProxyUrl: 'http://user1:pwSecret1@127.0.0.1:7899',
  }, ctx);
  assert.equal(s1.ok, true);
  assert.equal(s1.proxyMode, 'custom');
  assert.equal(s1.customProxyUrl, 'http://••••@127.0.0.1:7899');
  assert.equal(s1.hasProxyCredentials, true);
  assert.equal(services._lazyThoughtService, null);
  assert.ok(services.reloadLlmConfigCalled >= 1);

  // proxy-save writes ONLY the dedicated SSOT file; obsidian-prism-thought.json stays byte-for-byte untouched
  const onDiskProxy1 = JSON.parse(fs.readFileSync(proxyFile, 'utf8'));
  assert.equal(onDiskProxy1.proxyMode, 'custom');
  assert.equal(onDiskProxy1.customProxyUrl, 'http://user1:pwSecret1@127.0.0.1:7899');
  const onDisk1 = JSON.parse(fs.readFileSync(thoughtFile, 'utf8'));
  assert.equal(onDisk1.profiles, undefined, 'proxy-save must NOT synthesize profiles onto legacy top-level thought config');
  assert.equal(onDisk1.proxyMode, undefined, 'proxy-save must NOT write proxyMode into obsidian-prism-thought.json');
  assert.equal(onDisk1.baseUrl, legacyPayload.baseUrl);
  assert.equal(onDisk1.apiKey, legacyPayload.apiKey);
  assert.equal(onDisk1.model, legacyPayload.model);
  assert.equal(onDisk1.stylePreset, legacyPayload.stylePreset);
  assert.equal(onDisk1.customFieldKeep, 42);
  assert.deepEqual(onDisk1, legacyPayload, 'obsidian-prism-thought.json must remain the exact original legacy payload');
  assert.equal(fs.readFileSync(thoughtFile, 'utf8'), thoughtRawBefore, 'thought config bytes must remain untouched after proxy-save');

  const g1 = await executePrismDockAction('proxy-get', {}, ctx);
  assert.equal(g1.proxyMode, 'custom');
  assert.equal(g1.customProxyUrl, 'http://••••@127.0.0.1:7899');
  assert.equal(g1.hasProxyCredentials, true);

  // Saving masked sentinel back while switching to direct must retain stored credentials in the proxy SSOT only
  const s2 = await executePrismDockAction('proxy-save', {
    proxyMode: 'direct',
    customProxyUrl: 'http://••••@127.0.0.1:7899',
  }, ctx);
  assert.equal(s2.ok, true);
  assert.equal(s2.proxyMode, 'direct');
  assert.equal(s2.hasProxyCredentials, true);
  const onDiskProxy2 = JSON.parse(fs.readFileSync(proxyFile, 'utf8'));
  assert.equal(onDiskProxy2.proxyMode, 'direct');
  assert.equal(onDiskProxy2.customProxyUrl, 'http://user1:pwSecret1@127.0.0.1:7899');
  const onDisk2 = JSON.parse(fs.readFileSync(thoughtFile, 'utf8'));
  assert.equal(onDisk2.profiles, undefined);
  assert.equal(onDisk2.proxyMode, undefined);
  assert.equal(onDisk2.apiKey, legacyPayload.apiKey);
  assert.equal(onDisk2.customProxyUrl, undefined, 'proxy URL must never leak into obsidian-prism-thought.json');
  assert.deepEqual(onDisk2, legacyPayload, 'obsidian-prism-thought.json must remain the exact original legacy payload');
  assert.equal(fs.readFileSync(thoughtFile, 'utf8'), thoughtRawBefore, 'thought config bytes must remain untouched after switching proxy mode');
});

test('Redteam R2 P1-5: proxy-get one-time migrates legacy thought proxy into obsidian-prism-proxy.json without mutating thought config, and DaemonLoop drift watches the proxy SSOT', async (t) => {
  const dir = makeTmpDir('prism-r2-p1-5-proxy-migrate-');
  const legacyDir = makeTmpDir('prism-r2-p1-5-proxy-migrate-leg-');
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(legacyDir, { recursive: true, force: true });
  });

  const thoughtFile = path.join(legacyDir, 'obsidian-prism-thought.json');
  const proxyFile = path.join(legacyDir, 'obsidian-prism-proxy.json');
  const legacyPayload = { proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:7891', apiKey: 'sk-old' };
  const legacyRaw = JSON.stringify(legacyPayload, null, 2) + '\n';
  fs.writeFileSync(thoughtFile, legacyRaw, 'utf8');

  // 1) proxy-get migrates legacy proxy fields into the dedicated SSOT file exactly once
  const ctx = {
    baseDir: legacyDir,
    configDir: legacyDir,
    legacyConfigDir: legacyDir,
    channelServices: { _thoughtStopped: true, _lazyThoughtService: null, reloadLlmConfig() {} },
    readConfig: () => ({ ...DEFAULT_CONFIG }),
    writeConfig: () => {},
  };
  const g0 = await executePrismDockAction('proxy-get', {}, ctx);
  assert.equal(g0.ok, true);
  assert.equal(g0.proxyMode, 'custom');
  assert.equal(g0.customProxyUrl, 'http://127.0.0.1:7891');
  assert.equal(g0.hasProxyCredentials, false);
  assert.deepEqual(JSON.parse(fs.readFileSync(proxyFile, 'utf8')), {
    version: 1,
    proxyMode: 'custom',
    customProxyUrl: 'http://127.0.0.1:7891',
  });
  assert.equal(fs.readFileSync(thoughtFile, 'utf8'), legacyRaw, 'one-time migration must never rewrite obsidian-prism-thought.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(thoughtFile, 'utf8')), legacyPayload);

  // Subsequent reads come from the proxy SSOT and do not migrate again
  const migratedRaw = fs.readFileSync(proxyFile, 'utf8');
  const g1 = await executePrismDockAction('proxy-get', {}, ctx);
  assert.equal(g1.ok, true);
  assert.equal(g1.proxyMode, 'custom');
  assert.equal(g1.customProxyUrl, 'http://127.0.0.1:7891');
  assert.equal(fs.readFileSync(proxyFile, 'utf8'), migratedRaw, 'proxy-get must not rewrite an existing proxy SSOT file');

  // 2) DaemonLoop drift check watches both obsidian-prism-thought.json and obsidian-prism-proxy.json
  const cfgPath = path.join(dir, 'config.json');
  fs.writeFileSync(cfgPath, JSON.stringify({ ...DEFAULT_CONFIG, pollIntervalMs: 3000 }), 'utf8');
  fs.writeFileSync(proxyFile, JSON.stringify({ version: 1, proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:8123' }, null, 2) + '\n', 'utf8');

  let reloadLlmCalls = 0;
  const fakeServices = {
    _wallpaperStopped: true,
    markStarted() {},
    markStopping() {},
    reloadLlmConfig() { reloadLlmCalls += 1; },
    disposeAll: async () => {},
  };
  const loop = new DaemonLoop({
    pollIntervalMs: 3000,
    legacyConfigDir: legacyDir,
    getRootDir: () => dir,
    getOverridePort: () => null,
    getPortFile: () => path.join(dir, 'nonexistent.port'),
    getCdp: () => ({ readConfig: () => ({ ...DEFAULT_CONFIG, features: { wallpaper: false }, pollIntervalMs: 3000 }) }),
    pidLock: { claimOwnership() {}, isCurrentOwner: () => true, releaseOwnership() {} },
    relaunchGuard: { _noPortSinceMs: 0, resetShortcutBackoff() {}, handleMissingCdpPort: async () => {} },
    sessionRegistry: {
      hostFsmState: 'IDLE',
      sessions: new Map(),
      clearAllTimers() {},
      closeBrowserDiscovery() {},
      detachAll: async () => {},
      scheduleImmediateTick() {},
    },
    channelOrchestrator: {
      services: fakeServices,
      swarmManager: { swarmSessions: new Map() },
      rebuildBundle() {},
      resolveWatchedConfigPath: () => cfgPath,
      syncConfigFingerprintFromDisk() {},
      isWatchedConfigUnchangedPeek: () => false,
      handleWatchedConfigChange: async () => {},
      clearFlushTimer() {},
    },
    telemetrySubsystem: { flushUsageDiskCache() {}, disposeAll: async () => {}, releaseIdle() {}, isDisabled: () => true },
    updateStorageSubsystem: { startTimers() {}, stopTimers() {}, triggerDetachedExitArchiveSync() {} },
    enableCompileCacheGuard: false,
  });

  loop.start({ claimPid: false, watchFiles: true });
  try {
    assert.equal(fs.realpathSync.native(loop._legacyThoughtFile).toLowerCase(), fs.realpathSync.native(thoughtFile).toLowerCase());
    assert.equal(fs.realpathSync.native(loop._legacyProxyFile).toLowerCase(), fs.realpathSync.native(proxyFile).toLowerCase(), 'DaemonLoop must track obsidian-prism-proxy.json for drift');

    const pf = createProxyFetch({ env: {}, platform: 'linux', proxyConfigFile: loop._legacyProxyFile, nowFn: () => 20_000 });
    assert.equal((await pf.resolveProxyForUrl('https://api.example.com/x'))?.port, 8123);

    // Editing the dedicated proxy SSOT triggers AI reload + proxyFetch cache invalidation
    loop._skipFirstLegacyThoughtCheck = false;
    loop._lastLegacyThoughtCheckAt = 0;
    const reloadsBeforeProxyEdit = reloadLlmCalls;
    fs.writeFileSync(loop._legacyProxyFile, JSON.stringify({ version: 1, proxyMode: 'direct', customProxyUrl: '' }, null, 2) + '\n', 'utf8');
    fs.utimesSync(loop._legacyProxyFile, new Date(), new Date(Date.now() + 2000));
    assert.equal(loop._checkLegacyThoughtDrift(), true);
    assert.ok(reloadLlmCalls > reloadsBeforeProxyEdit, 'proxy SSOT edit must trigger reloadLlmConfig');
    assert.equal(await pf.resolveProxyForUrl('https://api.example.com/x'), null, 'proxyFetch cache must be invalidated by proxy SSOT drift');

    // Legacy thought config edits are still detected by the same drift check
    loop._lastLegacyThoughtCheckAt = 0;
    fs.writeFileSync(loop._legacyThoughtFile, JSON.stringify({ proxyMode: 'custom', customProxyUrl: 'http://127.0.0.1:7891' }, null, 2) + '\n', 'utf8');
    fs.utimesSync(loop._legacyThoughtFile, new Date(), new Date(Date.now() + 4000));
    assert.equal(loop._checkLegacyThoughtDrift(), true);
    assert.ok(reloadLlmCalls >= reloadsBeforeProxyEdit + 2, 'legacy thought edit must still trigger reloadLlmConfig');
  } finally {
    await loop.stop(false, { skipAutoArchive: true });
  }
  assert.equal(loop._legacyProxyFile, '');
});

test('config-reset preserves v2 FRE defaults for configVersion>=2 and supports Ch18/19/22/23/24 module lifecycle', async (t) => {
  const dir = makeTmpDir('prism-v2-reset-mods-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  let currentCfg = {
    ...createFreshInstallConfig(),
    palette: 'warm',
    mascot: 'crab',
    homeGlow: true,
    sidePanelVerticalTabs: 'on',
    customCss: 'on',
    uiFont: 'inter',
    userBubbleStyle: 'aura',
    permissionIconTone: 'duotone',
    promptEnhancer: 'on',
    contextGuard: 'on',
    composerDrafts: 'on',
    hiddenDockTabs: '',
    features: { wallpaper: true, mascot: true, ai: true, dockWidthPx: 460 },
  };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(currentCfg, null, 2), 'utf8');

  const ctx = {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: dir,
    readConfig: () => currentCfg,
    writeConfig: (c) => {
      currentCfg = c;
      fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(c, null, 2), 'utf8');
    },
    broadcastConfigRefresh: async () => {},
  };

  // 1) v2 config-reset returns to createFreshInstallConfig() instead of v1 DEFAULT_CONFIG
  const resetRes = await executePrismDockAction('config-reset', {}, ctx);
  assert.equal(resetRes.ok, true);
  assert.equal(resetRes.config.configVersion, 2);
  assert.equal(resetRes.config.mascot, 'off');
  assert.equal(resetRes.config.homeGlow, false);
  assert.equal(resetRes.config.homeRipple, false);
  assert.equal(resetRes.config.convRipple, 'off');
  assert.equal(resetRes.config.hiddenDockTabs, 'wallpaper,mascot,ai');
  assert.equal(resetRes.config.sidePanelVerticalTabs, 'off');
  assert.deepEqual(resetRes.config.features, { wallpaper: false, mascot: false, ai: false });

  // 2) Ch18/19/22/23/24 embedded modules support catalog/disable/enable/undo
  currentCfg = {
    ...currentCfg,
    sidePanelVerticalTabs: 'on',
    customCss: 'on',
    uiFont: 'inter',
    userBubbleStyle: 'aura',
    permissionIconTone: 'duotone',
    promptEnhancer: 'on',
    contextGuard: 'on',
    composerDrafts: 'on',
  };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(currentCfg, null, 2), 'utf8');

  for (const [modId, key, offExpected, activeExpected] of [
    ['sidePanelVtabs', 'sidePanelVerticalTabs', 'off', 'on'],
    ['customAssets', 'customCss', 'off', 'on'],
    ['visualAccents', 'userBubbleStyle', 'classic', 'aura'],
    ['promptEnhancer', 'promptEnhancer', 'off', 'on'],
    ['contextGuard', 'contextGuard', 'off', 'on'],
    ['composerDrafts', 'composerDrafts', 'off', 'on'],
  ]) {
    const dis = await executePrismDockAction('module-disable', { id: modId }, ctx);
    assert.equal(dis.ok, true, `disable ${modId}`);
    assert.equal(dis.config[key], offExpected);
    if (modId === 'visualAccents') assert.equal(dis.config.permissionIconTone, 'off');
    if (modId === 'customAssets') assert.equal(dis.config.uiFont, 'default');
    const en = await executePrismDockAction('module-enable', { id: modId }, ctx);
    assert.equal(en.ok, true, `enable ${modId}`);
    assert.equal(en.config[key], activeExpected);
    if (modId === 'visualAccents') assert.equal(en.config.permissionIconTone, 'duotone');
    if (modId === 'customAssets') assert.equal(en.config.uiFont, 'inter');
  }

  // 2b) Codex Experience Suite composite disable/enable links codexFlow + sideStage + nativeSkin atomically (graduated from Beta)
  currentCfg = { ...currentCfg, codexFlow: 'on', sideStage: 'on', nativeSkin: 'on' };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(currentCfg, null, 2), 'utf8');
  const cat0 = await executePrismDockAction('modules-catalog', {}, ctx);
  const suiteEntry = cat0.modules.find((m) => m.id === 'codexSuite');
  assert.ok(suiteEntry && suiteEntry.enabled === true && !suiteEntry.beta);
  assert.equal(cat0.modules.some((m) => m.id === 'nativeSkin'), false, 'nativeSkin must not be exposed as a module');

  const suiteDis = await executePrismDockAction('module-disable', { id: 'codexSuite' }, ctx);
  assert.equal(suiteDis.ok, true);
  assert.equal(suiteDis.config.codexFlow, 'off');
  assert.equal(suiteDis.config.sideStage, 'off');
  assert.equal(suiteDis.config.nativeSkin, 'off');

  const suiteEn = await executePrismDockAction('module-enable', { id: 'codexSuite' }, ctx);
  assert.equal(suiteEn.ok, true);
  assert.equal(suiteEn.config.codexFlow, 'on');
  assert.equal(suiteEn.config.sideStage, 'on');
  assert.equal(suiteEn.config.nativeSkin, 'on');

  // 3) Sub-key-only enabled customAssets (customCss='off', uiFont='inter') preserves customCss='off' on disable->enable
  currentCfg = { ...currentCfg, customCss: 'off', uiFont: 'inter', configVersion: 3 };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(currentCfg, null, 2), 'utf8');
  const subDis = await executePrismDockAction('module-disable', { id: 'customAssets' }, ctx);
  assert.equal(subDis.config.uiFont, 'default');
  const subEn = await executePrismDockAction('module-enable', { id: 'customAssets' }, ctx);
  assert.equal(subEn.config.customCss, 'off');
  assert.equal(subEn.config.uiFont, 'inter');

  const v3Reset = await executePrismDockAction('config-reset', {}, ctx);
  assert.equal(v3Reset.config.configVersion, 3);
  assert.equal(v3Reset.config.mascot, 'off');
});

test('codexSuite bidirectional toggle on fresh default config syncs codexFlow, sideStage & nativeSkin (0 B when off) even with empty module-memory.json', async (t) => {
  const dir = makeTmpDir('prism-codex-suite-fresh-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  let currentCfg = createFreshInstallConfig();
  assert.equal(currentCfg.codexFlow, 'on');
  assert.equal(currentCfg.sideStage, 'on');
  assert.equal(currentCfg.nativeSkin, 'on');
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(currentCfg, null, 2), 'utf8');

  const memPath = path.join(dir, 'backups', 'snapshots', 'module-memory.json');
  const ctx = {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: dir,
    readConfig: () => currentCfg,
    writeConfig: (c) => {
      currentCfg = c;
      fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(c, null, 2), 'utf8');
    },
    broadcastConfigRefresh: async () => {},
  };

  // 1) Disable codexSuite from fresh default config -> codexFlow, sideStage & nativeSkin all switch to 'off' (0 B)
  const disRes = await executePrismDockAction('module-disable', { id: 'codexSuite' }, ctx);
  assert.equal(disRes.ok, true);
  assert.equal(disRes.config.codexFlow, 'off');
  assert.equal(disRes.config.sideStage, 'off');
  assert.equal(disRes.config.nativeSkin, 'off');
  const cdp = require('../cdp.js');
  for (const chId of ['codexFlow', 'sideStage', 'nativeSkin']) {
    const ch = cdp.findChannel(chId);
    assert.equal(ch.shouldEnable(disRes.config), false, `${chId} must disable with codexSuite`);
    assert.equal(ch.build(disRes.config, { noDiskCache: true }), '', `${chId} must build 0 B when codexSuite disabled`);
  }

  // 2) Clear module-memory.json completely -> re-enabling codexSuite still restores codexFlow, sideStage & nativeSkin to 'on'
  fs.writeFileSync(memPath, JSON.stringify({ version: 1, modules: {}, sleepingDlcs: {}, disabledDlcs: {} }), 'utf8');
  const enFromEmptyMem = await executePrismDockAction('module-enable', { id: 'codexSuite' }, ctx);
  assert.equal(enFromEmptyMem.ok, true);
  assert.equal(enFromEmptyMem.memoryRestored, false);
  assert.equal(enFromEmptyMem.config.codexFlow, 'on');
  assert.equal(enFromEmptyMem.config.sideStage, 'on');
  assert.equal(enFromEmptyMem.config.nativeSkin, 'on');
  for (const chId of ['codexFlow', 'sideStage', 'nativeSkin']) {
    const ch = cdp.findChannel(chId);
    assert.equal(ch.shouldEnable(enFromEmptyMem.config), true, `${chId} must re-enable with codexSuite`);
    assert.ok(ch.build(enFromEmptyMem.config, { noDiskCache: true }).length > 0, `${chId} must build >0 B when codexSuite enabled`);
  }

  // 3) Starting with missing module-memory.json and all 3 keys 'off' -> enable -> disable syncs all 3 'on' then 'off'
  fs.rmSync(memPath, { force: true });
  currentCfg = { ...createFreshInstallConfig(), codexFlow: 'off', sideStage: 'off', nativeSkin: 'off' };
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify(currentCfg, null, 2), 'utf8');

  const enMissingMem = await executePrismDockAction('module-enable', { id: 'codexSuite' }, ctx);
  assert.equal(enMissingMem.ok, true);
  assert.equal(enMissingMem.memoryRestored, false);
  assert.equal(enMissingMem.config.codexFlow, 'on');
  assert.equal(enMissingMem.config.sideStage, 'on');
  assert.equal(enMissingMem.config.nativeSkin, 'on');

  fs.rmSync(memPath, { force: true });
  const disMissingMem = await executePrismDockAction('module-disable', { id: 'codexSuite' }, ctx);
  assert.equal(disMissingMem.ok, true);
  assert.equal(disMissingMem.config.codexFlow, 'off');
  assert.equal(disMissingMem.config.sideStage, 'off');
  assert.equal(disMissingMem.config.nativeSkin, 'off');
});
