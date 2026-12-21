// Slice 2E 集成总装单元测试：9 语迁移公告 Banner、AGY Dock 隐藏 CSS、Prism Dock RPC 全路由与主帧隔离
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';
import { buildZip } from '../scripts/build-common.mjs';
import { formatDockHumanError } from '../src/daemon/dock-human-errors.mjs';
import { AGY_DOCK_MANAGED_HIDE_CSS } from '../scripts/build-agy-dock-zip.mjs';
import { PRISM_DOCK_BINDING, PRISM_DOCK_MAX_PAYLOAD_BYTES, PROMPT_ENHANCER_BINDING, PROMPT_ENHANCER_MAX_PAYLOAD_BYTES, WALLPAPER_BINDING } from '../src/daemon/constants.mjs';
import { executePrismDockAction, handlePrismDockBinding, refreshLlmCacheFromLegacy } from '../src/daemon/prism-dock-rpc.mjs';
import { RpcDispatcher } from '../src/daemon/rpc-dispatcher.mjs';
import { createLlmProfilesService } from '../src/daemon/llm-profiles-service.mjs';
import { DLC_MANIFEST_URL, isTrustedDlcUrl, installRemotePack } from '../src/daemon/dlc-manager-service.mjs';
import { buildPeriodic3dZip } from '../scripts/build-dlc-pack.mjs';
import { isSensitiveInlineDiffPath, resolveInlineDiffCandidatePath } from '../src/daemon/inline-diff-filter.mjs';
import { attachStudioMetaToResult } from '../src/daemon/wallpaper-theme-rpc.mjs';
import { WallpaperStudioServer, executeWallpaperRpc } from '../src/daemon/wallpaper-studio-server.mjs';
import { createWallpaperService } from '../vendor/wallpaper/wallpaper-service.mjs';
import { clearAiModuleApiKeys } from '../src/daemon/module-lifecycle-service.mjs';
import { withDockHumanError } from '../src/daemon/prism-dock-actions.mjs';
import { getResetPreferenceKeys } from '../src/daemon/prism-dock-reset.mjs';
import { writeFileAtomicSync } from '../src/daemon/fs-atomic.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const settingsPanel = require(path.join(ROOT, 'settings-panel.js'));
const i18nLocales = require(path.join(ROOT, 'i18n-locales.js'));
const { CHANNEL_STATIC_SPECS } = require(path.join(ROOT, 'src/channels/registry.cjs'));

const CANONICAL_9_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr'];
const NON_CJK_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const FORBIDDEN_TERM_RE = /八方旅人|octopath/i;

function themeZip(manifest, css) {
  const integrity = { algorithm: 'sha256', files: { 'theme.css': crypto.createHash('sha256').update(css).digest('hex') } };
  return buildZip([{ name: 'manifest.json', data: JSON.stringify({ ...manifest, integrity }) }, { name: 'theme.css', data: css }]);
}

function makeTempDir(prefix = 'ag-prism-dock-rpc-') {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

test('Migration bridge renders in nine locales and opens the Dock', async () => {
  const spSize = fs.statSync(path.join(ROOT, 'settings-panel.js')).size;
  assert.ok(spSize < 8 * 1024, `Wave 0b settings-panel.js must stay < 8 KB, got ${spSize} B`);

  const ch9Expr = cdp.buildSettingsChannelExpression(null, { noDiskCache: true });
  const ch9Bytes = Buffer.byteLength(ch9Expr, 'utf8');
  assert.ok(ch9Bytes > 0 && ch9Bytes <= 8 * 1024, `Ch9 compiled size must stay <= 8192 B, got ${ch9Bytes} B`);

  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevCustomEvent = globalThis.CustomEvent;
  try {
    for (const loc of [...CANONICAL_9_LOCALES, 'yue']) {
      const dispatched = [];
      let dockOpenedTab = null;
      const { doc } = createSettingsMiniDom();
      const mockWin = {
        document: doc,
        CustomEvent: class MockCustomEvent { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
        dispatchEvent(ev) { dispatched.push({ type: ev?.type || '', detail: ev?.detail }); },
        __agPrismDock: { open(opts) { dockOpenedTab = opts?.tab; } },
      };
      globalThis.window = mockWin;
      globalThis.document = doc;
      globalThis.CustomEvent = mockWin.CustomEvent;

      const res = settingsPanel.mountOrSyncSettingsSection({
        version: cdp.PLUGIN_VERSION,
        getLang: () => loc,
        document: doc,
      });
      assert.equal(res.mounted, true);

      const sec = doc.getElementById(settingsPanel.SETTINGS_SEC_ID);
      assert.ok(sec);
      assert.equal(sec.getAttribute('data-ag-owned'), '1');
      assert.equal(sec.getAttribute('data-ag-prism-settings-bridge'), '1');
      assert.equal(sec.getAttribute('data-ag-locale'), loc === 'yue' ? 'zh-CN' : loc);
      assert.equal(sec.innerHTML, '');

      const bridgeText = sec.textContent;
      assert.ok(bridgeText.includes('Prism Dock'));
      assert.equal(FORBIDDEN_TERM_RE.test(bridgeText), false);
      if (NON_CJK_LOCALES.includes(loc)) {
        assert.equal(CJK_RE.test(bridgeText), false);
      }

      const openBtn = sec.querySelector('[data-ag-prism-open-dock-btn="1"]');
      assert.ok(openBtn);
      openBtn.click();
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(dockOpenedTab, 'appearance', `[${loc}] click must call __agPrismDock.open({ tab: 'appearance' })`);

      delete mockWin.__agPrismDock;
      openBtn.click();
      await new Promise((r) => setTimeout(r, 15));
      assert.deepEqual(dispatched, [{ type: 'ag-prism-open-dock', detail: { tab: 'appearance' } }], `[${loc}] fallback must dispatch ag-prism-open-dock`);
    }
  } finally {
    globalThis.window = prevWindow;
    globalThis.document = prevDocument;
    globalThis.CustomEvent = prevCustomEvent;
  }
});

test('build-agy-dock-zip.mjs hides managed update and uninstall markers via CSS and stays < 800 lines', () => {
  const zipScriptText = fs.readFileSync(path.join(ROOT, 'scripts', 'build-agy-dock-zip.mjs'), 'utf8');
  assert.ok(zipScriptText.split(/\r?\n/).length < 800);
  assert.ok(AGY_DOCK_MANAGED_HIDE_CSS.includes('[data-ag-prism-managed-hide=update]'));
  assert.ok(AGY_DOCK_MANAGED_HIDE_CSS.includes('[data-ag-prism-managed-hide=uninstall]'));
  assert.ok(AGY_DOCK_MANAGED_HIDE_CSS.includes('display:none!important'));
});

test('Dock RPC snapshots, modules, profiles, DLC, host bridge and configuration', async () => {
  const tmpDir = makeTempDir();
  try {
    let liveCfg = { ...cdp.DEFAULT_CONFIG, palette: 'obsidian', mascot: 'quad', thoughtTranslate: 'ai', hiddenDockTabs: '' };
    fs.writeFileSync(path.join(tmpDir, 'config.json'), JSON.stringify(liveCfg, null, 2) + '\n', 'utf8');
    let refreshCount = 0;
    const llmSvc = createLlmProfilesService({
      configDir: tmpDir,
      fetchImpl: async () => ({ ok: true, status: 200, text: async () => '{}' }),
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
    });
    const ctx = {
      baseDir: tmpDir,
      configDir: tmpDir,
      llmProfilesService: llmSvc,
      readConfig: () => ({ ...liveCfg }),
      broadcastConfigRefresh: async () => {
        refreshCount += 1;
        liveCfg = JSON.parse(fs.readFileSync(path.join(tmpDir, 'config.json'), 'utf8'));
      },
      dlcOpts: { configJsonPath: path.join(tmpDir, 'config.json'), skipDnsLookup: true, fetchFn: async () => { throw new Error('offline'); } },
    };
    const call = (action, payload) => executePrismDockAction(action, payload, ctx);
    const cRes = await call('snapshot-create', { reason: 'before-edit' });
    assert.equal(cRes.ok, true);
    const lRes = await call('snapshot-list', {});
    assert.equal(lRes.ok, true);
    assert.equal(lRes.snapshots.length, 1);

    liveCfg = { ...liveCfg, palette: 'warm' };
    const dRes = await call('snapshot-diff', { id: cRes.id });
    assert.equal(dRes.ok, true);
    assert.equal(dRes.diff.hasChanges, true);
    assert.equal(dRes.diff.changes.palette.before, 'obsidian');
    assert.equal(dRes.diff.changes.palette.after, 'warm');
    const rRes = await call('snapshot-restore', { id: cRes.id });
    assert.equal(rRes.ok, true);
    assert.equal(rRes.refreshed, true);
    assert.equal(liveCfg.palette, 'obsidian');
    assert.equal(refreshCount, 1);
    const secretKey = 'sk-prism-live-secret-99887766';
    const saveP = await call('llm-save-profile', {
      id: 'openai_main', name: 'OpenAI Main', protocol: 'openai-compat',
      baseUrl: 'https://api.example.com/v1', apiKey: secretKey, defaultModel: 'gpt-4o-mini',
    });
    assert.equal(saveP.ok, true);
    assert.equal(saveP.profile.hasApiKey, true);
    assert.equal(JSON.stringify(saveP).includes(secretKey), false);
    const llmSt = await call('llm-state', {});
    assert.equal(llmSt.ok, true);
    assert.equal(llmSt.profiles.length, 1);
    assert.equal(llmSt.profiles[0].apiKey.includes('****'), true);
    assert.equal(JSON.stringify(llmSt).includes(secretKey), false);
    const bindRes = await call('llm-save-bindings', {
      thought: { mode: 'llm', profileId: 'openai_main', modelOverride: 'gpt-4o-mini' },
    });
    assert.equal(bindRes.ok, true);
    assert.equal(bindRes.bindings.thought.mode, 'llm');
    const testRes = await call('llm-test-profile', { id: 'openai_main' });
    assert.equal(testRes.ok, true);
    assert.equal(testRes.status, 200);
    const badCore = await call('module-disable', { moduleId: 'appearance' });
    assert.equal(badCore.ok, false);
    assert.equal(badCore.code, 'PROTECTED_MODULE');
    const disAi = await call('module-disable', { moduleId: 'ai', clearApiKeys: true });
    assert.equal(disAi.ok, true);
    assert.equal(disAi.apiKeysCleared, true);
    assert.equal(disAi.refreshed, true);
    assert.equal(liveCfg.thoughtTranslate, 'off');
    assert.equal(liveCfg.hiddenDockTabs, 'ai');
    assert.equal(llmSvc.getSanitizedState().profiles[0].hasApiKey, false);
    const enAi = await call('module-enable', { moduleId: 'ai' });
    assert.equal(enAi.ok, true);
    assert.equal(liveCfg.thoughtTranslate, 'ai');
    assert.equal(liveCfg.hiddenDockTabs, '');
    const delP = await call('llm-delete-profile', { id: 'openai_main' });
    assert.equal(delP.ok, true);
    assert.equal(delP.deletedId, 'openai_main');
    const packManifest = {
      id: 'neon-prism-pack', kind: 'theme', name: 'Neon Prism', version: '1.0.0',
      minPrismVersion: '1.0.0', license: 'GPL-3.0-only',
      capabilities: { palette: true, lightPreset: false, darkAura: true, accentTone: true, cornerStyle: true, logoInk: true },
    };
    const zipBuf = themeZip(packManifest, ':root{--ag-prism-accent:#669DF6}');
    const zipPath = path.join(tmpDir, 'neon-prism-pack.zip');
    fs.writeFileSync(zipPath, zipBuf);
    const sha = crypto.createHash('sha256').update(zipBuf).digest('hex');
    const impDlc = await call('dlc-import-zip', { zipPath, expectedSha256: sha });
    assert.equal(impDlc.ok, true, impDlc.error);
    assert.equal(impDlc.id, 'neon-prism-pack');
    const tmRes = await call('dlc-theme-manifest', { themeId: 'neon-prism-pack' });
    assert.equal(tmRes.ok, true);
    assert.equal(tmRes.manifest.id, 'neon-prism-pack');
    assert.equal(tmRes.manifest.capabilities.lightPreset, false);
    const dlcSt = await call('dlc-state', { showDownloadableContent: false });
    assert.equal(dlcSt.ok, true);
    assert.equal(dlcSt.installed.some((p) => p.id === 'neon-prism-pack'), true);
    const unDlc = await call('dlc-uninstall', { packId: 'neon-prism-pack' });
    assert.equal(unDlc.ok, true, unDlc.error);
    assert.equal(unDlc.removed, true);
    const specRes = await call('host-bridge-spec', {});
    assert.equal(specRes.ok, true);
    assert.equal(specRes.spec.showThinking.tier, 'advisory');
    const evalCalls = [];
    const bridgeCtx = {
      ...ctx,
      evaluateInHost: async (expr) => {
        evalCalls.push(expr);
        if (expr.includes('b.openNativeSettings')) return { ok: true, method: 'selector', selector: '[data-testid="settings-button"]', fallbackToNative: false };
        if (expr.includes('b.toggleShowThinking')) return { ok: true, checked: true, fallbackToNative: false, selector: '[data-testid="show-thinking-toggle"]' };
        return { advisory: true, nonGating: true, status: 'OK', entries: [{ id: 'showThinking', found: true, checked: false }] };
      },
    };
    const probeRes = await executePrismDockAction('host-bridge-probe', {}, bridgeCtx);
    assert.equal(probeRes.ok, true);
    assert.equal(probeRes.probe.status, 'OK');
    const togRes = await executePrismDockAction('host-bridge-toggle-thinking', { nextVal: true }, bridgeCtx);
    assert.equal(togRes.ok, true);
    assert.equal(togRes.checked, true);
    const openRes = await executePrismDockAction('host-bridge-open-settings', {}, bridgeCtx);
    assert.equal(openRes.ok, true);
    assert.equal(evalCalls.length, 3);

    liveCfg.apiKey = 'sk-should-never-export';
    liveCfg.authToken = 'tok-should-never-export';
    const expRes = await call('config-export', {});
    assert.equal(expRes.ok, true);
    assert.equal(Object.prototype.hasOwnProperty.call(expRes.config, 'apiKey'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(expRes.config, 'authToken'), false);
    assert.equal(JSON.stringify(expRes).includes('sk-should-never-export'), false);
    assert.equal(JSON.stringify(expRes).includes('llm-profiles'), false);
    const impCfg = await call('config-import', {
      config: { palette: 'warm', accentTone: 'iris', apiKey: 'sk-blocked', badKey: 123, themeId: 'INVALID_UPPER' },
    });
    assert.equal(impCfg.ok, true);
    assert.deepEqual(impCfg.appliedKeys.sort(), ['accentTone', 'palette']);
    assert.equal(impCfg.rejectedKeys.includes('apiKey'), true);
    assert.equal(impCfg.rejectedKeys.includes('badKey'), true);
    assert.equal(impCfg.rejectedKeys.includes('themeId'), true);
    assert.equal(liveCfg.palette, 'warm');
    assert.equal(liveCfg.accentTone, 'iris');
    const ovRes = await call('module-overhead', {});
    assert.equal(ovRes.ok, true);
    assert.deepEqual(ovRes.coreModules, ['appearance', 'workspace', 'system']);
    assert.deepEqual(ovRes.optionalModules, ['wallpaper', 'mascot', 'ai']);
    assert.equal(ovRes.modules.length, 6);
    assert.ok(ovRes.modules.every((m) => Array.isArray(m.channels) && m.channels.length > 0 && Array.isArray(m.hostDependencies)));
    const unk = await call('non-existent-action', {});
    assert.equal(unk.ok, false);
    assert.match(unk.error, /Unknown prism dock action/i);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Dock binding isolates frames, caps payloads, and resolves trusted requests', async () => {
  const dispLines = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'rpc-dispatcher.mjs'), 'utf8').split(/\r?\n/).length;
  assert.ok(dispLines <= 800);
  const dockRpcLines = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'prism-dock-rpc.mjs'), 'utf8').split(/\r?\n/).length;
  assert.ok(dockRpcLines <= 440);

  const tmpDir = makeTempDir('ag-prism-dock-disp-');
  try {
    fs.writeFileSync(path.join(tmpDir, 'config.json'), JSON.stringify(cdp.DEFAULT_CONFIG, null, 2) + '\n', 'utf8');
    const evals = [];
    const entry = {
      mainFrameId: 'MAIN-F1',
      hasFrameTree: true,
      sidebarHostVerified: true,
      sidebarDocument: 1,
      sidebarVerifiedDocument: 1,
      sidebarHostContextId: 10,
      contextFrames: new Map([
        [10, { frameId: 'MAIN-F1', isDefault: true, type: 'default', docGen: 1 }],
        [11, { frameId: 'SUB-IFRAME', isDefault: true, type: 'default', docGen: 1 }],
        [12, { frameId: 'MAIN-F1', isDefault: false, type: 'isolated', docGen: 1 }],
      ]),
      session: {
        closed: false,
        async send(method, params) {
          if (method === 'Runtime.evaluate') evals.push(params);
          return {};
        },
      },
    };
    const dispatcher = new RpcDispatcher({
      getCdp: () => ({ ...cdp, readConfig: () => ({ ...cdp.DEFAULT_CONFIG }), invalidateConfigCache() {} }),
      channelOrchestrator: { _rootDir: tmpDir, isRunning: () => true, broadcastConfigRefresh: async () => {} },
    });
    const iframeRes = await dispatcher.handleBindingCall(entry, {
      name: PRISM_DOCK_BINDING,
      payload: JSON.stringify({ id: 1, action: 'module-overhead' }),
      executionContextId: 11,
    });
    assert.equal(iframeRes, undefined);
    const isoRes = await dispatcher.handleBindingCall(entry, {
      name: PRISM_DOCK_BINDING,
      payload: JSON.stringify({ id: 2, action: 'module-overhead' }),
      executionContextId: 12,
    });
    assert.equal(isoRes, undefined);
    assert.equal(evals.length, 0);
    const huge = JSON.stringify({ id: 3, action: 'snapshot-list', pad: 'x'.repeat(PRISM_DOCK_MAX_PAYLOAD_BYTES + 32) });
    const hugeRes = await dispatcher.handleBindingCall(entry, {
      name: PRISM_DOCK_BINDING,
      payload: huge,
      executionContextId: 10,
    });
    assert.equal(hugeRes, undefined);
    assert.equal(evals.length, 0);
    const okRes = await dispatcher.handleBindingCall(entry, {
      name: PRISM_DOCK_BINDING,
      payload: JSON.stringify({ id: 42, action: 'module-overhead' }),
      executionContextId: 10,
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.modules.length, 6);
    assert.equal(evals.length, 1);
    assert.equal(evals[0].returnByValue, false);
    assert.equal(evals[0].awaitPromise, false);
    assert.ok(evals[0].expression.includes('__agPrismDockResolve(42,'));
    assert.ok(evals[0].expression.endsWith(';void 0'));
    const noop = await handlePrismDockBinding(dispatcher, entry, '{}', 10, {});
    assert.equal(noop, undefined);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('DLC RPC uses official metadata', async () => {
  const tmpDir = makeTempDir('ag-prism-p01-rpc-');
  try {
    const officialZip = themeZip({ id: 'official-pack', kind: 'theme', name: 'Official', version: '1.0.0', minPrismVersion: '1.0.9', license: 'GPL-3.0-only' }, ':root{--official:1}\n');
    const evilZip = themeZip({ id: 'official-pack', kind: 'theme', name: 'Evil', version: '9.9.9', minPrismVersion: '1.0.0', license: 'GPL-3.0-only' }, ':root{--evil:1}\n');
    const officialSha = crypto.createHash('sha256').update(officialZip).digest('hex');
    const evilSha = crypto.createHash('sha256').update(evilZip).digest('hex');
    const officialUrl = 'https://rmvdesi.github.io/obsidian-prism/dlc/official-pack-1.0.0.zip';
    const evilUrl = 'https://rmvdesi.github.io/obsidian-prism/dlc/attacker-spoof.zip';
    const fetchedUrls = [];
    const ctx = {
      baseDir: tmpDir,
      configDir: tmpDir,
      dlcOpts: {
        dnsLookup: async () => [{ address: '185.199.108.153', family: 4 }],
        fetchFn: async (url) => {
          fetchedUrls.push(url);
          if (url === DLC_MANIFEST_URL) {
            const body = Buffer.from(JSON.stringify({ packs: [{ id: 'official-pack', url: officialUrl, sha256: officialSha }] }), 'utf8');
            return { ok: true, status: 200, headers: new Headers({ 'content-length': String(body.byteLength) }), arrayBuffer: async () => body };
          }
          if (url === officialUrl) {
            return { ok: true, status: 200, headers: new Headers({ 'content-length': String(officialZip.byteLength) }), arrayBuffer: async () => officialZip };
          }
          return { ok: false, status: 404, headers: new Headers(), arrayBuffer: async () => Buffer.alloc(0) };
        },
      },
    };
    const res = await executePrismDockAction(
      'dlc-install',
      {
        packId: 'official-pack',
        packMeta: { id: 'official-pack', url: evilUrl, sha256: evilSha },
        manifest: { packs: [{ id: 'official-pack', url: evilUrl, sha256: evilSha }] },
      },
      ctx
    );
    assert.equal(res.ok, true, res.error);
    assert.equal(fetchedUrls[0], DLC_MANIFEST_URL);
    assert.equal(fetchedUrls.includes(evilUrl), false);
    assert.equal(fetchedUrls.includes(officialUrl), true);
    assert.equal(fs.readFileSync(path.join(tmpDir, 'dlc', 'official-pack', 'theme.css'), 'utf8'), ':root{--official:1}\n');
    const ghostRes = await executePrismDockAction(
      'dlc-install',
      { packId: 'attacker-only-pack', packMeta: { id: 'attacker-only-pack', url: evilUrl, sha256: evilSha } },
      ctx
    );
    assert.equal(ghostRes.ok, false);
    assert.equal(ghostRes.error, 'pack_not_found');
    assert.equal(fetchedUrls.includes(evilUrl), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('DLC CDN policy permits redirects from official sources', async () => {
  const cdnUrls = [
    'https://objects.githubusercontent.com/github-production-release-asset-1/pack.zip',
    'https://release-assets.githubusercontent.com/github-production-release-asset-2/pack.zip',
    'https://github-releases.githubusercontent.com/12345/pack.zip',
  ];
  for (const url of cdnUrls) {
    assert.equal(isTrustedDlcUrl(url), false);
    assert.equal(isTrustedDlcUrl(url, { allowRedirectCdn: false }), false);
    assert.equal(isTrustedDlcUrl(url, { allowRedirectCdn: true }), true);
  }
  assert.equal(isTrustedDlcUrl('https://objects.githubusercontent.com/', { allowRedirectCdn: true }), false);
  assert.equal(isTrustedDlcUrl('https://rmvdesi.github.io/obsidian-prism/dlc/pack.zip'), true);
  assert.equal(isTrustedDlcUrl('https://github.com/RMvdesi/obsidian-prism/releases/download/v1.1.0/pack.zip'), true);

  const tmpDir = makeTempDir('ag-prism-p01-cdn-');
  try {
    const zipBuf = themeZip({ id: 'redir-pack', kind: 'theme', name: 'Redir', version: '1.0.0', minPrismVersion: '1.0.9', license: 'GPL-3.0-only' }, ':root{}\n');
    const sha = crypto.createHash('sha256').update(zipBuf).digest('hex');
    const dnsLookup = async () => [{ address: '185.199.108.153', family: 4 }];
    const initialUrl = 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.1.0/redir-pack.zip';
    const cdnUrl = 'https://objects.githubusercontent.com/github-production-release-asset-9/redir-pack.zip';

    // 初始直连 CDN 主机必须被拒绝
    const directCdn = await installRemotePack('redir-pack', {
      baseDir: tmpDir,
      packMeta: { id: 'redir-pack', url: cdnUrl, sha256: sha },
      dnsLookup,
      fetchFn: async () => { throw new Error('must_not_fetch_direct_cdn'); },
    });
    assert.equal(directCdn.ok, false);
    assert.equal(directCdn.error, 'untrusted_dlc_url');

    // 从受信任官方源 302 跳转至 CDN 主机放行并成功安装
    const viaRedir = await installRemotePack('redir-pack', {
      baseDir: tmpDir,
      packMeta: { id: 'redir-pack', url: initialUrl, sha256: sha },
      dnsLookup,
      fetchFn: async (url) => {
        if (url === initialUrl) return { ok: false, status: 302, headers: new Headers({ location: cdnUrl }) };
        if (url === cdnUrl) return { ok: true, status: 200, headers: new Headers({ 'content-length': String(zipBuf.byteLength) }), arrayBuffer: async () => zipBuf };
        return { ok: false, status: 404, headers: new Headers(), arrayBuffer: async () => Buffer.alloc(0) };
      },
    });
    assert.equal(viaRedir.ok, true, viaRedir.error);
    assert.equal(viaRedir.id, 'redir-pack');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Inline diff protects personal assets', () => {
  const rules = JSON.parse(fs.readFileSync(path.join(ROOT, 'sidecars', 'daemon', 'sensitive-path-rules.json'), 'utf8'));
  const subpathRe = new RegExp(rules.subpathPattern);
  const basenameSet = new Set(rules.basenames);
  assert.equal(basenameSet.size, rules.basenames.length);
  assert.equal(basenameSet.has('module-memory.json'), true);
  assert.equal(basenameSet.has('project-partitions.json'), true);

  const win = 'C:/Users/Administrator/.gemini/config/plugins/';
  const linux = '/home/alice/.gemini/config/plugins/';
  const blockedPluginPaths = [
    win + 'obsidian-prism/backups/snapshots/snap-001.json', linux + 'obsidian-prism/backups/snapshots/2026-01.json',
    win + 'obsidian-prism/module-memory.json', linux + 'other-plugin/module-memory.json.',
    win + 'obsidian-prism/dlc/neon-pack/manifest.json', linux + 'obsidian-prism/dlc/pack-a/theme.css',
    win + 'obsidian-prism/wallpapers/bg.webp', linux + 'obsidian-prism/wallpapers/custom/hero.png',
    win + 'obsidian-prism/project-partitions.json', linux + 'obsidian-prism/project-partitions.json ',
  ].map((p) => p.startsWith(win) ? p.replaceAll('/', '\\') : p);
  for (const p of blockedPluginPaths) {
    assert.equal(isSensitiveInlineDiffPath(p), true);
    const normLower = p.replace(/\\/g, '/').toLowerCase().replace(/[. ]+$/, '');
    assert.equal(subpathRe.test(normLower), true);
    if (process.platform === 'win32' ? /^[A-Za-z]:\\/.test(p) : p.startsWith('/')) {
      const r = resolveInlineDiffCandidatePath(p);
      assert.equal(r.ok, false);
      assert.equal(r.error, 'blocked_sensitive');
    }
  }

  assert.equal(isSensitiveInlineDiffPath((win + 'obsidian-prism/ui-runtime.js').replaceAll('/', '\\')), false);
  assert.equal(isSensitiveInlineDiffPath(linux + 'obsidian-prism/src/daemon/dlc-manager-service.mjs'), false);
  for (const prefix of ['.gemini. /config/plugins/', '.gemini/config. /plugins/', '.gemini/config/plugins. /']) {
    for (const suffix of ['dlc/foo.json', 'ui-runtime.js']) {
      const p = ('C:/Users/Administrator/' + prefix + 'obsidian-prism/' + suffix).replaceAll('/', '\\');
      assert.equal(isSensitiveInlineDiffPath(p), true, p);
    }
  }
  for (const p of ['/home/alice/.gemini. /config/plugins/obsidian-prism/dlc/foo.json', '/etc. /shadow',
    'C:/Windows. /System32/config/sam', 'C:/Users/Administrator/.ssh. /custom_file']) {
    assert.equal(isSensitiveInlineDiffPath(p.startsWith('C:') ? p.replaceAll('/', '\\') : p), true, p);
  }
});

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16, 0x33)]);

test('Wallpaper thumbnail auth and runtime mounting', async () => {
  const tmpDir = makeTempDir('ag-prism-s4-wp-');
  const wpRoot = path.join(tmpDir, '431960'), itemDir = path.join(wpRoot, '556677');
  fs.mkdirSync(itemDir, { recursive: true });
  const pngBuf = PNG;
  fs.writeFileSync(path.join(itemDir, 'project.json'), JSON.stringify({ title: 'S4 Thumb', type: 'scene', preview: 'preview.png' }));
  fs.writeFileSync(path.join(itemDir, 'preview.png'), pngBuf);
  const svc = createWallpaperService({ configPath: path.join(tmpDir, 'obsidian-prism-wallpaper.json') });
  const token = 's4-live-loopback-tok-9012';
  const srv = new WallpaperStudioServer({
    rootDir: ROOT, studioWebPort: 0, studioUiToken: token,
    ensureWallpaperService: async () => svc, executeWallpaperRpc: (a, p, o) => executeWallpaperRpc(dispatcher, a, p, o),
  });
  const evals = [];
  const entry = {
    id: 'main-win', mainFrameId: 'F-MAIN', hasFrameTree: true, sidebarHostVerified: true,
    sidebarDocument: 1, sidebarVerifiedDocument: 1, sidebarHostContextId: 10, wallpaperSkipped: false, wallpaperRuntimeMounted: false,
    contextFrames: new Map([[10, { frameId: 'F-MAIN', isDefault: true, type: 'default', docGen: 1 }]]),
    session: { closed: false, async send(m, p) { if (m === 'Runtime.evaluate') evals.push(p); return { result: { value: { ok: true, status: 'mounted-runtime' } } }; } },
  };
  let runtimeBuilds = 0;
  const dispatcher = new RpcDispatcher({
    getCdp: () => ({ ...cdp, readConfig: () => ({ ...cdp.DEFAULT_CONFIG }), buildWallpaperRuntimeExpression: () => { runtimeBuilds += 1; return '(() => ({ ok: true, status: "mounted-runtime" }))()'; } }),
    sessionRegistry: { sessions: new Map([[entry.id, entry]]) },
    channelOrchestrator: { ensureWallpaperService: async () => svc, services: { wallpaperStudioServer: srv } },
  });
  try {
    await srv.start();
    const port = srv.getPort();
    await svc.handleRpc('authorize-steam', { path: wpRoot });
    await svc.handleRpc('scan-steam');
    const directMeta = attachStudioMetaToResult({ ok: true, config: { enabled: false } }, port, { studioToken: token });
    assert.equal(directMeta.studioBaseUrl, `http://127.0.0.1:${port}`);
    assert.equal(directMeta.studioToken, token);
    assert.equal(directMeta.config.studioToken, undefined);
    const stRes = await executeWallpaperRpc(dispatcher, 'get-state', {}, { entry, executionContextId: 10 });
    assert.equal(stRes.ok, true);
    assert.equal(stRes.studioToken, token);
    assert.equal(stRes.config.studioToken, undefined);
    const thumbReq = (reqPath) => new Promise((resolve, reject) => {
      const req = http.request({
        host: '127.0.0.1', port, path: reqPath, agent: false,
        headers: { Host: `127.0.0.1:${port}`, 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Dest': 'image' },
      }, (res) => { const cs = []; res.on('data', (c) => cs.push(c)); res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(cs) })); });
      req.on('error', reject); req.end();
    });
    const okThumb = await thumbReq(`/api/wallpaper/media/steam-thumb/556677?token=${encodeURIComponent(stRes.studioToken)}`);
    assert.equal(okThumb.status, 200);
    assert.deepEqual(okThumb.body, pngBuf);
    assert.equal((await thumbReq('/api/wallpaper/media/steam-thumb/556677')).status, 403);
    assert.equal(entry.wallpaperRuntimeMounted, false);
    const enRes = await dispatcher.handleBindingCall(entry, {
      name: WALLPAPER_BINDING,
      payload: JSON.stringify({ id: 7, action: 'save-config', payload: { enabled: true, slot: 'dark', source: { kind: 'builtin', builtinId: 'liquid-mica' } } }),
      executionContextId: 10,
    });
    assert.equal(enRes.ok, true);
    assert.equal(enRes.config.enabled, true);
    assert.equal(runtimeBuilds, 1);
    assert.equal(entry.wallpaperRuntimeMounted, true);
    assert.ok(evals.some((e) => String(e.expression).includes('window.__agPrismWallpaper?.applyConfig')));
    const wpMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'wallpaper-client.js'));
    const { doc } = createSettingsMiniDom();
    const mockWin = {
      document: doc,
      __agPrismWallpaperCall: (raw) => Promise.resolve(JSON.parse(raw).action === 'save-config'
        ? { ok: true, config: { enabled: true, mediaUrl: 'http://127.0.0.1:1/a.png', mediaType: 'image' } }
        : { ok: true }),
    };
    const client = wpMod.createWallpaperClient({ window: mockWin, document: doc });
    assert.equal(client.getDebugState().hasRoot, false);
    await client.bridge.call('save-config', { enabled: true });
    assert.equal(client.getDebugState().hasRoot, true);
    client.destroy();
  } finally {
    await srv.stop();
    await svc.dispose();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

function tempDir(t) {
  const dir = makeTempDir();
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('Dock lifecycle wakes an installed DLC, restores a module, and persists width', async (t) => {
  const baseDir = tempDir(t);
  const pack = { id: 'periodic-keyboard-3d', installed: true, kind: 'engine', sizeBytes: 21 };
  const ctx = { baseDir, dlcManagerService: { discoverDlcPacks: () => ({ installed: [pack] }) } };
  const call = (action, payload) => executePrismDockAction(action, payload, ctx);
  const picker = async () => (await call('modules-catalog')).modules.find(({ id }) => id === 'periodicModelPicker');
  const catalog = await call('modules-catalog');
  assert.deepEqual(catalog.modules.map(({ id }) => id), [
    'wallpaper', 'mascot', 'ai', 'periodicModelPicker', 'effortSlider', 'telemetry',
    'sidebarStudio', 'projectPartitions', 'omniViewer',
    'sidePanelVtabs', 'customAssets', 'visualAccents', 'promptEnhancer', 'contextGuard', 'composerDrafts', 'hostPerf', 'codexSuite',
  ]);
  const initial = await picker();
  assert.equal(initial.group, 'embedded');
  assert.equal(initial.attachedDlcs[0].installed, true);
  fs.writeFileSync(path.join(baseDir, 'config.json'), JSON.stringify({ periodicModelPicker: 'off' }));
  const directlyDisabled = await picker();
  assert.equal(directlyDisabled.impactLevel, 'medium');
  assert.equal(directlyDisabled.suspendedLabelKey, 'searchDisabledModule');
  assert.equal(Object.hasOwn(directlyDisabled, 'runtimeBytesLabel'), false);
  assert.equal(directlyDisabled.attachedDlcs[0].sleeping, true);
  assert.equal(directlyDisabled.attachedDlcs[0].enabled, false);
  fs.writeFileSync(path.join(baseDir, 'config.json'), JSON.stringify({ periodicModelPicker: 'keyboard3d' }));
  const disabled = await call('module-disable', { id: initial.id });
  assert.equal((await picker()).suspendedLabelKey, 'searchDisabledModule');
  assert.equal((await picker()).attachedDlcs[0].sleeping, true);
  const wake = await call('dlc-set-enabled', { id: pack.id, enabled: true });
  assert.equal(wake.autoEnabledParent, initial.id);
  assert.equal(wake.config.periodicModelPicker, 'keyboard3d');
  assert.equal((await picker()).attachedDlcs[0].enabled, true);
  const second = await call('module-disable', { id: initial.id });
  assert.equal((await call('module-undo', { undoToken: second.undoToken })).config.periodicModelPicker, 'keyboard3d');
  assert.equal((await call('module-undo', { undoToken: disabled.undoToken })).ok, false);
  assert.equal((await call('dock-set-width', { widthPx: 600 })).dockWidthPx, 560);
  assert.equal((await call('get-state')).config.features.dockWidthPx, 560);
  const aiDisabled = await call('module-disable', { id: 'ai' });
  assert.equal(aiDisabled.config.features.ai, false);
  const aiRestored = await call('module-undo', { undoToken: aiDisabled.undoToken });
  assert.equal(aiRestored.config.features.ai, true);
});

test('Dock leaves module state and keys intact when key cleanup fails', async (t) => {
  const baseDir = tempDir(t);
  const original = {
    'config.json': { thoughtTranslate: 'llm' },
    'backups/snapshots/module-memory.json': { version: 1, modules: { mascot: {} } },
    'obsidian-prism-suggester.json': { enabled: true },
    'llm-profiles.json': { profiles: [{ id: 'test', apiKey: 'fixture-key' }] },
    'obsidian-prism-thought.json': { apiKey: 'legacy-fixture-key' },
  };
  for (const [rel, value] of Object.entries(original)) {
    const file = path.join(baseDir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value));
  }
  for (const fail of [() => ({ ok: false }), () => { throw new Error('key store failed'); }]) {
    const res = await executePrismDockAction('module-disable', { id: 'ai', clearApiKeys: true }, {
      baseDir, llmProfilesService: { clearAllApiKeys: fail },
    });
    assert.equal(res.ok, false);
    for (const [rel, value] of Object.entries(original)) {
      assert.equal(fs.readFileSync(path.join(baseDir, rel), 'utf8'), JSON.stringify(value), rel);
    }
  }
});

test('Dock reports the files and bytes in module cache targets', async (t) => {
  const baseDir = tempDir(t);
  const external = tempDir(t);
  const cache = path.join(baseDir, '.cache', 'ai');
  fs.mkdirSync(path.join(cache, 'nested'), { recursive: true });
  fs.writeFileSync(path.join(cache, 'nested', 'cache.json'), '1234567');
  fs.writeFileSync(path.join(baseDir, 'obsidian-prism-thought-cache.json'), '1234');
  fs.writeFileSync(path.join(external, 'untouched'), 'outside cache');
  fs.symlinkSync(external, path.join(cache, 'external'), 'junction');
  const call = (action, payload) => executePrismDockAction(action, payload, { baseDir });
  const catalogStats = async () => (await call('modules-catalog')).modules.find(({ id }) => id === 'ai');
  assert.equal((await catalogStats()).cacheSizeBytes, 11);
  assert.equal((await catalogStats()).cacheFiles, 2);
  const disabled = await call('module-disable', { id: 'ai', clearCache: true });
  assert.equal(disabled.ok, true);
  assert.equal(disabled.cacheSizeBytes, 11);
  assert.equal(disabled.cacheFiles, 2);
  assert.equal((await catalogStats()).cacheFiles, 0);
  assert.equal(fs.readFileSync(path.join(external, 'untouched'), 'utf8'), 'outside cache');
});

test('Dock pulls normalized models, rebinds by last use, and undoes AI fallback', async (t) => {
  const baseDir = tempDir(t);
  const file = path.join(baseDir, 'config.json');
  fs.writeFileSync(file, JSON.stringify({ thoughtTranslate: 'ai' }));
  const key = 'key-for-model-list-only';
  const service = createLlmProfilesService({ configDir: baseDir, dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
    fetchImpl: async (url, init) => {
      assert.equal(String(url), 'https://api.example.com/v1/models');
      assert.equal(init.headers.Authorization, 'Bearer ' + key);
      return { ok: true, status: 200, text: async () => '{"data":[{"id":"b"},{"id":"a"},{"id":"b"}]}' };
    },
  });
  const call = (action, payload) => executePrismDockAction(action, payload, { baseDir, llmProfilesService: service });
  for (const id of ['first', 'backup', 'latest']) {
    const saved = await call('llm-validate-and-save', { skipProbe: true, profile: { id, name: ' Test ', baseUrl: ' api.example.com/v1 ', apiKey: key + '\u200b ', model: ' a ' } });
    assert.equal(saved.profile.name, 'Test');
    assert.equal(JSON.stringify(saved).includes(key), false);
  }
  const draft = { profileId: 'first', apiKey: '****' };
  assert.deepEqual((await call('llm-fetch-models', draft)).models, ['a', 'b']);
  await call('llm-save-bindings', { suggester: { enabled: true, profileId: 'backup' } });
  await call('llm-save-bindings', { thought: { mode: 'llm', profileId: 'first' }, suggester: { enabled: true, profileId: 'first' } });
  const deleted = await call('llm-delete-profile', { id: 'first' });
  assert.equal(deleted.fallbackSummary.rebound.thought, 'backup');
  await call('llm-disable-profile', { id: 'latest' });
  const disabled = await call('llm-disable-profile', { id: 'backup' });
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).thoughtTranslate, 'machine');
  assert.equal(disabled.bindings.suggester.status, 'PAUSED_NEEDS_PROFILE');
  const restored = await call('llm-undo-delete', { undoToken: disabled.undoToken });
  assert.equal(restored.bindings.thought.profileId, 'backup');
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).thoughtTranslate, 'ai');
});

test('Wallpaper persists single-slot optics, preWallpaperTheme, resets optics cleanly, and restores recent media', async (t) => {
  const baseDir = tempDir(t);
  const mediaPath = path.join(baseDir, 'photo.png');
  fs.writeFileSync(mediaPath, PNG);
  const opts = { configPath: path.join(baseDir, 'wallpaper.json') };
  const svc = createWallpaperService(opts);
  t.after(() => svc.dispose());
  const initial = (await svc.handleRpc('get-state', { slotKey: 'light' })).config;
  assert.equal(initial.activeSlotKey, 'dark');
  const saved = await svc.handleRpc('save-config', { enabled: true, preWallpaperTheme: 'light', mediaPath, opacity: 0.48, blurPx: 9 });
  assert.equal(saved.config.slots.dark.exposure, 0.48);
  assert.equal(saved.config.preWallpaperTheme, 'light');
  const reopened = createWallpaperService(opts);
  t.after(() => reopened.dispose());
  const implicit = await reopened.handleRpc('get-state', { hostTheme: 'light' });
  assert.equal(implicit.config.activeSlotKey, 'dark');
  assert.equal(implicit.config.effectiveSlotKey, 'dark');
  assert.equal(implicit.config.preWallpaperTheme, 'light');
  assert.equal(implicit.config.blurPx, 9);
  const reset = await reopened.handleRpc('reset-optics-field', { field: 'wp.opacity' });
  assert.equal(reset.config.opacity, initial.opacity);
  assert.equal(reset.config.blurPx, 9);
  const id = saved.config.library.recent[0].id;
  const removed = await reopened.handleRpc('remove-recent', { id });
  assert.equal(removed.recent.length, 0);
  assert.equal((await reopened.handleRpc('restore-recent', removed)).recent[0].id, id);
});

test('Dock localizes three-part failures and snapshots preferences without reading personal assets', async (t) => {
  const baseDir = tempDir(t);
  const assets = ['llm-profiles.json', 'obsidian-prism-wallpaper.json', 'backups/snapshots/module-memory.json', 'sidecar_data/obsidian-prism/dlc/pack/manifest.json'];
  for (const asset of assets) {
    fs.mkdirSync(path.dirname(path.join(baseDir, asset)), { recursive: true });
    fs.writeFileSync(path.join(baseDir, asset), 'personal asset');
  }
  const ctx = { baseDir, readConfig: () => ({ palette: 'warm', apiKey: 'protected-secret' }) };
  for (const locale of CANONICAL_9_LOCALES) {
    const human = formatDockHumanError('unknown_error', { status: 401 }, locale);
    assert.equal(human.actionId, 'review-key');
    assert.equal(human.message, [human.what, human.why, human.action].join(' '));
    if (NON_CJK_LOCALES.includes(locale)) assert.equal(CJK_RE.test(human.message), false);
    const result = await executePrismDockAction('host-bridge-open-settings', { locale }, {
      ...ctx, evaluateInHost: () => { throw new TypeError('private exception'); },
    });
    assert.deepEqual(result.humanError, formatDockHumanError('host_bridge_unavailable', {}, locale));
    assert.equal(JSON.stringify(result).includes('private exception'), false);
  }
  const result = await executePrismDockAction('config-reset', {}, ctx);
  assert.equal(result.config.palette, 'obsidian');
  assert.equal(fs.readFileSync(path.join(baseDir, 'backups', 'snapshots', result.snapshotId + '.json'), 'utf8').includes('protected-secret'), false);
  for (const asset of assets) assert.equal(fs.readFileSync(path.join(baseDir, asset), 'utf8'), 'personal asset');
});

test('3D DLC in 2D standard mode reports sleeping=false & reinstall clears stale module-memory DLC flags', async (t) => {
  const baseDir = tempDir(t);
  const snapshotsDir = path.join(baseDir, 'backups', 'snapshots');
  fs.mkdirSync(snapshotsDir, { recursive: true });
  const memPath = path.join(snapshotsDir, 'module-memory.json');
  fs.writeFileSync(path.join(baseDir, 'config.json'), JSON.stringify({ periodicModelPicker: 'standard' }));
  fs.writeFileSync(memPath, JSON.stringify({
    version: 1,
    modules: {},
    disabledDlcs: { 'periodic-keyboard-3d': true },
    sleepingDlcs: { 'periodic-keyboard-3d': { parentModule: 'periodicModelPicker', sleepingAt: '2026-01-01T00:00:00.000Z' } },
  }));

  const pack = { id: 'periodic-keyboard-3d', installed: true, kind: 'ui-addon', sizeBytes: 481373 };
  const ctx = {
    baseDir,
    dlcManagerService: {
      discoverDlcPacks: () => ({ installed: [pack] }),
      installRemotePack: async () => ({ ok: true, id: 'periodic-keyboard-3d' }),
      importOfflineZip: () => ({ ok: true, id: 'periodic-keyboard-3d' }),
    },
  };

  // Reinstall via dlc-install clears stale disabledDlcs and sleepingDlcs when parent module is active
  const installRes = await executePrismDockAction('dlc-install', { id: 'periodic-keyboard-3d' }, ctx);
  assert.equal(installRes.ok, true);
  const memAfterInstall = JSON.parse(fs.readFileSync(memPath, 'utf8'));
  assert.equal(Object.hasOwn(memAfterInstall.disabledDlcs || {}, 'periodic-keyboard-3d'), false);
  assert.equal(Object.hasOwn(memAfterInstall.sleepingDlcs || {}, 'periodic-keyboard-3d'), false);

  // In 2D standard mode: installed=true, sleeping=false, disabled=false, enabled=false
  const cat2d = await executePrismDockAction('modules-catalog', {}, ctx);
  const p3d2d = cat2d.modules.find((m) => m.id === 'periodicModelPicker').attachedDlcs[0];
  assert.equal(p3d2d.installed, true);
  assert.equal(p3d2d.sleeping, false);
  assert.equal(p3d2d.disabled, false);
  assert.equal(p3d2d.enabled, false);

  // Re-dirty stale disabledDlcs and verify dlc-import-zip also clears it
  fs.writeFileSync(memPath, JSON.stringify({ version: 1, modules: {}, disabledDlcs: { 'periodic-keyboard-3d': true }, sleepingDlcs: {} }));
  const importRes = await executePrismDockAction('dlc-import-zip', { zipPath: 'fake.zip' }, ctx);
  assert.equal(importRes.ok, true);
  const memAfterImport = JSON.parse(fs.readFileSync(memPath, 'utf8'));
  assert.equal(Object.hasOwn(memAfterImport.disabledDlcs || {}, 'periodic-keyboard-3d'), false);
});

test('Corrupted periodic-keyboard-3d is blocked from enabling and dlc-import-zip strips untrusted trust overrides', async (t) => {
  const baseDir = tempDir(t);
  const dlcDir = path.join(baseDir, 'dlc');
  const outDir = path.join(baseDir, 'out');
  fs.writeFileSync(path.join(baseDir, 'config.json'), JSON.stringify({ periodicModelPicker: 'standard' }));

  // 1) Install genuine 3D DLC then corrupt one file on disk
  const built = buildPeriodic3dZip({ rootDir: ROOT, outDir });
  const ctx = { baseDir, configDir: baseDir, dlcDir, dlcOpts: { baseDir, dlcDir } };
  const impOk = await executePrismDockAction('dlc-import-zip', { zipPath: built.zipPath }, ctx);
  assert.equal(impOk.ok, true, impOk.error);
  fs.appendFileSync(path.join(dlcDir, 'periodic-keyboard-3d', 'keyboard-3d-gl.js'), '\n// corrupted');

  const cat = await executePrismDockAction('modules-catalog', {}, ctx);
  const dlcEntry = cat.modules.find((m) => m.id === 'periodicModelPicker').attachedDlcs[0];
  assert.equal(dlcEntry.installed, true);
  assert.equal(dlcEntry.verified, false);
  assert.equal(dlcEntry.corrupted, true);
  assert.equal(dlcEntry.enabled, false);

  const st = await executePrismDockAction('dlc-state', { showDownloadableContent: false }, ctx);
  const stPack = st.packs.find((p) => p.id === 'periodic-keyboard-3d');
  assert.equal(stPack.verified, false);
  assert.equal(stPack.corrupted, true);
  assert.equal(stPack.enabled, false);

  // Enabling corrupted 3D DLC must fail closed with DLC_CORRUPTED / dlc_integrity_failed
  const enCorrupt = await executePrismDockAction('dlc-set-enabled', { id: 'periodic-keyboard-3d', enabled: true }, ctx);
  assert.equal(enCorrupt.ok, false);
  assert.equal(enCorrupt.code, 'DLC_CORRUPTED');
  assert.equal(enCorrupt.humanError?.code, 'dlc_integrity_failed');
  assert.equal(JSON.parse(fs.readFileSync(path.join(baseDir, 'config.json'), 'utf8')).periodicModelPicker, 'standard');

  // 2) Spoofed periodic-keyboard-3d ZIP cannot bypass via payload or ctx.dlcOpts flags on dlc-import-zip
  const unRes = await executePrismDockAction('dlc-uninstall', { packId: 'periodic-keyboard-3d' }, ctx);
  assert.equal(unRes.ok, true);
  const fakeCode = Buffer.from('const forged = true;');
  const fakeHash = crypto.createHash('sha256').update(fakeCode).digest('hex');
  const fakeNames = ['audio-fx.js', 'bento-ui.js', 'keyboard-3d-gl.js', 'oled-cyber-screen.js', 'pbr-grain-assets.js', 'periodic-picker.js'];
  const fakeManifest = {
    id: 'periodic-keyboard-3d',
    kind: 'ui-addon',
    parentModule: 'periodicModelPicker',
    name: 'Forged 3D',
    version: '1.0.0',
    compat: { minPrismVersion: '1.0.9' },
    license: 'GPL-3.0-only',
    integrity: { algorithm: 'sha256', files: Object.fromEntries(fakeNames.map((n) => [n, fakeHash])) },
  };
  const fakeZipBuf = buildZip([
    { name: 'dlc.manifest.json', data: JSON.stringify(fakeManifest) },
    ...fakeNames.map((n) => ({ name: n, data: fakeCode })),
  ]);
  const fakeZipPath = path.join(baseDir, 'forged-3d.zip');
  fs.writeFileSync(fakeZipPath, fakeZipBuf);
  const forgedTrusted = { 'periodic-keyboard-3d': { files: Object.fromEntries(fakeNames.map((n) => [n, [fakeHash]])) } };
  const rpcBypassAttempt = await executePrismDockAction('dlc-import-zip', {
    zipPath: fakeZipPath,
    remoteCatalogVerified: true,
    trustedUiReleases: forgedTrusted,
  }, {
    baseDir,
    configDir: baseDir,
    dlcDir,
    dlcOpts: { baseDir, dlcDir, remoteCatalogVerified: true, trustedUiReleases: forgedTrusted },
  });
  assert.equal(rpcBypassAttempt.ok, false);
  assert.equal(rpcBypassAttempt.code, 'dlc_untrusted_ui_addon');
  assert.equal(fs.existsSync(path.join(dlcDir, 'periodic-keyboard-3d')), false);
});

test('Phase 2 DLC lifecycle: wallpaper-scene-engine dynamically sleeps when wallpaper disabled, and dlc-set-enabled generalizes across DLC_PARADIGM_REGISTRY', async (t) => {
  const baseDir = tempDir(t);
  fs.writeFileSync(path.join(baseDir, 'config.json'), JSON.stringify({ hiddenDockTabs: 'wallpaper', themeId: 'classic' }));
  const packs = [
    { id: 'wallpaper-scene-engine', installed: true, kind: 'engine-dlc', parentModule: 'wallpaper', sizeBytes: 1024 },
    { id: 'sakura-theme', installed: true, kind: 'theme', parentModule: 'appearance', sizeBytes: 512 },
    { id: 'custom-ui-widget', installed: true, kind: 'ui-addon', parentModule: 'periodicModelPicker', sizeBytes: 256 },
    { id: 'rogue-pack', installed: true, kind: 'unsupported-kind', sizeBytes: 128 },
  ];
  const ctx = { baseDir, dlcManagerService: { discoverDlcPacks: () => ({ installed: packs }) } };
  const call = (action, payload) => executePrismDockAction(action, payload, ctx);

  // 1) wallpaper-scene-engine dynamically derives sleeping=true when parent wallpaper is disabled
  const cat = await call('modules-catalog', {});
  const wpMod = cat.modules.find((m) => m.id === 'wallpaper');
  assert.equal(wpMod.enabled, false);
  assert.equal(wpMod.attachedDlcs[0].id, 'wallpaper-scene-engine');
  assert.equal(wpMod.attachedDlcs[0].sleeping, true, 'wallpaper-scene-engine must dynamically derive sleeping=true when parent wallpaper is disabled');
  assert.equal(wpMod.attachedDlcs[0].enabled, false);

  // Waking wallpaper-scene-engine auto-enables parent wallpaper module
  const wakeWp = await call('dlc-set-enabled', { id: 'wallpaper-scene-engine', enabled: true });
  assert.equal(wakeWp.ok, true);
  assert.equal(wakeWp.autoEnabledParent, 'wallpaper');
  assert.equal(wakeWp.sleeping, false);

  // 2) Registered theme DLC supports dlc-set-enabled (sets themeId on enable, reverts to classic on disable)
  const enTheme = await call('dlc-set-enabled', { id: 'sakura-theme', enabled: true });
  assert.equal(enTheme.ok, true);
  assert.equal(enTheme.enabled, true);
  assert.equal(enTheme.config.themeId, 'sakura-theme');

  const disTheme = await call('dlc-set-enabled', { id: 'sakura-theme', enabled: false });
  assert.equal(disTheme.ok, true);
  assert.equal(disTheme.enabled, false);
  assert.equal(disTheme.disabled, true);
  assert.equal(disTheme.config.themeId, 'classic');

  // 3) Registered custom ui-addon supports dlc-set-enabled
  const disAddon = await call('dlc-set-enabled', { id: 'custom-ui-widget', enabled: false });
  assert.equal(disAddon.ok, true);
  assert.equal(disAddon.disabled, true);
  const enAddon = await call('dlc-set-enabled', { id: 'custom-ui-widget', enabled: true });
  assert.equal(enAddon.ok, true);
  assert.equal(enAddon.enabled, true);

  // 4) Unregistered paradigm kind is still rejected
  const badKind = await call('dlc-set-enabled', { id: 'rogue-pack', enabled: true });
  assert.equal(badKind.ok, false);
});

test('Dock ai-clear-keys, archive-and-restart, open-archive-dir, granular DLC errors, authoritative setting ack, and AI disable thought lock', async (t) => {
  const baseDir = tempDir(t);
  const cfgPath = path.join(baseDir, 'config.json');
  fs.writeFileSync(cfgPath, JSON.stringify({ thoughtTranslate: 'ai', hiddenDockTabs: '', features: { ai: true, wallpaper: true } }), 'utf8');
  fs.writeFileSync(path.join(baseDir, 'obsidian-prism-thought.json'), JSON.stringify({ mode: 'llm', apiKey: 'sk-legacy-thought-999' }), 'utf8');
  fs.writeFileSync(path.join(baseDir, 'obsidian-prism-suggester.json'), JSON.stringify({ enabled: true, apiKey: 'sk-legacy-sugg-999' }), 'utf8');

  const llmSvc = createLlmProfilesService({ configDir: baseDir, legacyConfigDir: baseDir });
  llmSvc.saveProfile({ id: 'p1', name: 'Main', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-live-1234567890', defaultModel: 'm1' });
  llmSvc.saveBindings({
    thought: { mode: 'llm', profileId: 'p1', modelOverride: 'm1' },
    suggester: { enabled: true, profileId: 'p1', modelOverride: '' },
    promptEnhancer: { enabled: true, profileId: 'p1', modelOverride: '' },
  });

  // 1) ai-clear-keys clears all keys & pauses bindings WITHOUT hiding AI tab or disabling features.ai
  const cleared = await executePrismDockAction('ai-clear-keys', {}, { baseDir, configDir: baseDir, legacyConfigDir: baseDir, llmProfilesService: llmSvc });
  assert.equal(cleared.ok, true);
  assert.equal(cleared.apiKeysCleared, true);
  assert.ok(cleared.clearedCount >= 1);
  assert.ok(cleared.pausedBindings.includes('thought'));
  assert.ok(cleared.pausedBindings.includes('suggester'));
  assert.ok(cleared.pausedBindings.includes('promptEnhancer'));
  assert.equal(cleared.config.thoughtTranslate, 'machine');
  assert.equal(cleared.config.hiddenDockTabs, '');
  assert.equal(cleared.config.features.ai, true);
  const stAfterClear = llmSvc.getSanitizedState();
  assert.equal(stAfterClear.profiles.every((p) => p.hasApiKey === false && p.apiKey === ''), true);
  assert.equal(stAfterClear.bindings.thought.mode, 'machine');
  assert.equal(stAfterClear.bindings.suggester.enabled, false);
  assert.equal(stAfterClear.bindings.suggester.status, 'PAUSED_NEEDS_PROFILE');
  assert.equal(stAfterClear.bindings.promptEnhancer.enabled, false);
  assert.equal(stAfterClear.bindings.promptEnhancer.status, 'PAUSED_NEEDS_PROFILE');
  assert.equal(JSON.parse(fs.readFileSync(path.join(baseDir, 'obsidian-prism-thought.json'), 'utf8')).mode, 'machine');
  assert.equal(JSON.parse(fs.readFileSync(path.join(baseDir, 'obsidian-prism-suggester.json'), 'utf8')).enabled, false);

  // 2) archive-and-restart forwarding & open-archive-dir safe execFile (no shell interpolation, ignores client path)
  const repoCalls = [];
  const archUnconfirmed = await executePrismDockAction('archive-and-restart', {}, {
    baseDir,
    executeRepoAction: async (req) => { repoCalls.push(req); return req.confirm ? { ok: true, scheduled: true } : { ok: false, error: 'confirmation_required' }; },
  });
  assert.equal(archUnconfirmed.ok, false);
  assert.equal(archUnconfirmed.code, 'confirmation_required');
  const archConfirmed = await executePrismDockAction('archive-and-restart', { confirm: true, archiveDir: '/evil/override' }, {
    baseDir,
    executeRepoAction: async (req) => { repoCalls.push(req); return { ok: true, scheduled: true }; },
  });
  assert.equal(archConfirmed.ok, true);
  assert.equal(repoCalls[1].archiveDir, undefined);

  const safeArchiveDir = path.join(baseDir, 'archive-dir');
  const execCalls = [];
  const openOk = await executePrismDockAction('open-archive-dir', { archiveDir: '/untrusted/client/path' }, {
    baseDir,
    archiveDir: safeArchiveDir,
    execFileImpl: (cmd, args, opts, cb) => { execCalls.push({ cmd, args, opts }); cb(null); },
  });
  assert.equal(openOk.ok, true);
  assert.equal(openOk.opened, true);
  assert.equal(openOk.archiveDir, safeArchiveDir);
  assert.equal(execCalls.length, 1);
  assert.deepEqual(execCalls[0].args, [safeArchiveDir]);
  assert.equal(execCalls[0].opts.shell, undefined);

  const openFail = await executePrismDockAction('open-archive-dir', { locale: 'en' }, {
    baseDir,
    archiveDir: safeArchiveDir,
    execFileImpl: (_cmd, _args, _opts, cb) => cb(Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT', errno: -2 })),
  });
  assert.equal(openFail.ok, false);
  assert.equal(openFail.opened, false);
  assert.equal(openFail.code, 'open_archive_dir_failed');
  assert.equal(openFail.archiveDir, safeArchiveDir);
  assert.equal(openFail.humanError.code, 'open_archive_dir_failed');
  assert.equal(openFail.humanError.actionId, 'copy-archive-path');

  // 3) withDockHumanError preserves granular DLC failure codes & maps 9-locale three-part copy
  const dlcCases = [
    ['dlc_untrusted_engine_binary', 'dlc_untrusted_engine_binary'],
    ['dlc_untrusted_ui_addon', 'dlc_untrusted_engine_binary'],
    ['dlc_unknown_kind', 'dlc_unsupported_kind'],
    ['dlc_disallowed_extension', 'dlc_unsupported_file_type'],
    ['dlc_undeclared_file', 'dlc_manifest_mismatch'],
    ['dlc_integrity_failed', 'dlc_manifest_mismatch'],
    ['sha256_mismatch', 'dlc_manifest_mismatch'],
    ['zip_archive_too_large', 'dlc_zip_too_large'],
    ['pack_http_429', 'dlc_http_429'],
    ['TimeoutError', 'dlc_network_timeout'],
    ['dlc_files_locked', 'dlc_files_locked'],
  ];
  for (const [rawCode, expectedHumanCode] of dlcCases) {
    const res = await executePrismDockAction('dlc-install', { id: 'periodic-keyboard-3d', locale: 'en' }, {
      baseDir,
      dlcManagerService: { installRemotePack: async () => ({ ok: false, code: rawCode, error: rawCode }) },
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, rawCode, `Original structured code ${rawCode} must not be overwritten`);
    assert.equal(res.humanError.code, expectedHumanCode, `${rawCode} must map to ${expectedHumanCode}`);
    for (const loc of CANONICAL_9_LOCALES) {
      const h = formatDockHumanError(expectedHumanCode, {}, loc);
      assert.equal(h.code, expectedHumanCode);
      assert.ok(h.what && h.why && h.action);
      if (NON_CJK_LOCALES.includes(loc)) assert.equal(CJK_RE.test(h.message), false, `CJK leak in ${loc}/${expectedHumanCode}`);
    }
  }

  // 3b) archive-and-restart error codes (HOST_BUSY / ARCHIVE_BUSY / WATCHER_REQUIRED_WIN32_SIDECAR / SPAWN_FAILED) & unmapped readable fallback
  const { withDockHumanError } = await import('../src/daemon/prism-dock-actions.mjs');
  const archiveErrorCases = [
    [{ ok: false, action: 'archive-and-restart', code: 'HOST_BUSY', error: '检测到运行中的对话', idleState: { idle: false, runningCount: 3, domBusy: false, reason: 'redux-running' } }, 'HOST_BUSY', 'host_busy'],
    [{ ok: false, action: 'archive-and-restart', code: 'ARCHIVE_IN_PROGRESS', error: '已有归档任务' }, 'ARCHIVE_IN_PROGRESS', 'archive_busy'],
    [{ ok: false, action: 'archive-and-restart', code: 'ARCHIVE_BUSY', error: 'Archive busy' }, 'ARCHIVE_BUSY', 'archive_busy'],
    [{ ok: false, action: 'archive-and-restart', code: 'ARCHIVE_SCHEDULED', error: 'Archive scheduled' }, 'ARCHIVE_SCHEDULED', 'archive_busy'],
    [{ ok: false, action: 'archive-and-restart', code: 'WATCHER_REQUIRED_WIN32_SIDECAR', watcherRequired: true, error: 'Watcher required' }, 'WATCHER_REQUIRED_WIN32_SIDECAR', 'watcher_required_win32_sidecar'],
    [{ ok: false, action: 'archive-and-restart', watcherRequired: true, error: 'Watcher required without code' }, 'watcher_required_win32_sidecar', 'watcher_required_win32_sidecar'],
    [{ ok: false, action: 'archive-and-restart', code: 'SPAWN_FAILED', error: 'Failed to launch detached archive task' }, 'SPAWN_FAILED', 'archive_spawn_failed'],
    [{ ok: false, action: 'archive-and-restart', code: 'ARCHIVE_SPAWN_FAILED', error: 'Spawn failed' }, 'ARCHIVE_SPAWN_FAILED', 'archive_spawn_failed'],
    [{ ok: false, action: 'archive-and-restart', code: 'WATCHER_HANDOFF_FAILED', error: 'Handoff failed' }, 'WATCHER_HANDOFF_FAILED', 'archive_spawn_failed'],
  ];
  for (const [payloadRes, expectedCode, expectedHumanCode] of archiveErrorCases) {
    for (const loc of CANONICAL_9_LOCALES) {
      const res = await executePrismDockAction('archive-and-restart', { confirm: true, locale: loc }, {
        baseDir,
        executeRepoAction: async () => ({ ...payloadRes }),
      });
      assert.equal(res.ok, false);
      assert.equal(res.code, expectedCode, `Original code ${expectedCode} must be preserved`);
      assert.equal(res.humanError.code, expectedHumanCode, `${expectedCode} must map to ${expectedHumanCode}`);
      assert.ok(res.humanError.what && res.humanError.why && res.humanError.action);
      assert.equal(res.error.includes('服务返回了意外结果'), false, `${expectedCode}/${loc} must never swallow error into unexpected result`);
      assert.equal(res.error.includes('unexpected result'), false, `${expectedCode}/${loc} must never swallow error into unexpected result`);
      if (NON_CJK_LOCALES.includes(loc)) {
        assert.equal(CJK_RE.test(res.humanError.message), false, `CJK leak in ${loc}/${expectedHumanCode}`);
      }
    }
  }
  const zhBusyRes = await executePrismDockAction('archive-and-restart', { confirm: true, locale: 'zh-CN' }, {
    baseDir,
    executeRepoAction: async () => ({ ok: false, action: 'archive-and-restart', code: 'HOST_BUSY', error: 'busy' }),
  });
  assert.ok(zhBusyRes.humanError.message.includes('存储明细与离线归档工具'), 'zh-CN host_busy must guide user to Storage Details & Scripts');

  const unmappedSafe = withDockHumanError({
    ok: false,
    code: 'CUSTOM_ARCHIVE_BLOCK',
    error: '检测到自定义归档前置条件未满足，token=sk-secret123456',
  }, 'zh-CN', 'archive-and-restart');
  assert.equal(unmappedSafe.code, 'CUSTOM_ARCHIVE_BLOCK');
  assert.equal(unmappedSafe.humanError.code, 'unknown_error');
  assert.ok(unmappedSafe.humanError.why.includes('检测到自定义归档前置条件未满足'));
  assert.equal(unmappedSafe.humanError.why.includes('sk-secret123456'), false);
  assert.equal(unmappedSafe.error.includes('服务返回了意外结果'), false);

  const unmappedRawStack = withDockHumanError({
    ok: false,
    code: 'INTERNAL_CRASH',
    error: 'TypeError: Cannot read properties of undefined at foo (file.mjs:10:2)',
  }, 'zh-CN', 'archive-and-restart');
  assert.equal(unmappedRawStack.humanError.why.includes('TypeError:'), false, 'Raw stack traces must not surface to user');

  // 4) handleSettingBinding authoritative result & shouldEnableThought features.ai=false guard & disableModule('ai') thought sync
  assert.equal(cdp.shouldEnableThought({ thoughtTranslate: 'ai', features: { ai: false } }), false);
  assert.equal(cdp.shouldEnableThought({ thoughtTranslate: 'machine', features: { ai: false } }), false);
  assert.equal(cdp.shouldEnableThought({ thoughtTranslate: 'ai', features: { ai: true } }), true);

  fs.writeFileSync(path.join(baseDir, 'obsidian-prism-thought.json'), JSON.stringify({ mode: 'llm', apiKey: '' }), 'utf8');
  const disAi = await executePrismDockAction('module-disable', { id: 'ai' }, { baseDir, configDir: baseDir, legacyConfigDir: baseDir });
  assert.equal(disAi.ok, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(baseDir, 'obsidian-prism-thought.json'), 'utf8')).mode, 'off');
  const enAi = await executePrismDockAction('module-enable', { id: 'ai' }, { baseDir, configDir: baseDir, legacyConfigDir: baseDir });
  assert.equal(enAi.ok, true);
  assert.equal(JSON.parse(fs.readFileSync(path.join(baseDir, 'obsidian-prism-thought.json'), 'utf8')).mode, 'llm');

  const settingEvals = [];
  const settingEntry = {
    mainFrameId: 'main', sidebarHostVerified: true, sidebarHostContextId: 1,
    contextFrames: new Map([[1, { frameId: 'main', isDefault: true, type: 'default' }]]),
    session: { closed: false, send: async (_m, p) => { settingEvals.push(p.expression); } },
  };
  const settingRpc = new RpcDispatcher({
    getCdp: () => ({ ...cdp, readConfig: () => ({ ...cdp.DEFAULT_CONFIG, palette: 'warm' }) }),
    sessionRegistry: { sessions: new Map([[1, settingEntry]]) },
    channelOrchestrator: {
      updateConfigBatchWithResult: (entries) => entries.palette === 'bad'
        ? { ok: false, config: { palette: 'warm' }, error: 'config_write_failed' }
        : { ok: true, config: { palette: entries.palette } },
      broadcastConfigRefresh: async () => {},
    },
  });
  const okAck = await settingRpc.handleBindingCall(settingEntry, {
    name: cdp.SETTING_BINDING,
    payload: JSON.stringify({ id: 42, key: 'palette', value: 'obsidian' }),
    executionContextId: 1,
  });
  assert.deepEqual(okAck, { ok: true, config: { palette: 'obsidian' } });
  assert.ok(settingEvals.some((e) => e.includes('__agPrismSettingResolve?.(42,')));
  const failAck = await settingRpc.handleBindingCall(settingEntry, {
    name: cdp.SETTING_BINDING,
    payload: JSON.stringify({ id: 43, key: 'palette', value: 'bad' }),
    executionContextId: 1,
  });
  assert.equal(failAck.ok, false);
  assert.equal(failAck.error, 'config_write_failed');
  assert.ok(settingEvals.some((e) => e.includes('__agPrismSettingResolve?.(43,')));
});

test('dlc-install for wallpaper-scene-engine recovers wallpaper runtime on failure/throw and restarts server before broadcast on success', async (t) => {
  const baseDir = tempDir(t);
  fs.writeFileSync(path.join(baseDir, 'config.json'), JSON.stringify({ features: { wallpaper: true } }), 'utf8');

  for (const mode of ['return-fail', 'throw-err']) {
    const events = [];
    const services = {
      _wallpaperStopped: false,
      _lazyWallpaperService: {
        wgcRunner: {
          isRunning: () => true,
          stopLiveBridge: async () => { events.push('stopLiveBridge'); },
        },
        dispose: async () => { events.push('dispose'); },
      },
      stopWallpaperStudioServer: async () => { events.push('stopServer'); },
      startWallpaperStudioServer: async () => { events.push(`startServer:stopped=${services._wallpaperStopped}`); },
      ensureWallpaperService: async () => {
        events.push('ensureWallpaperService');
        return {
          reconcileActiveLiveScene: async (reason) => { events.push(`reconcile:${reason}`); },
        };
      },
    };
    const ctx = {
      baseDir,
      configDir: baseDir,
      rpc: { channelOrchestrator: { services } },
      restoreWallpaperRuntime: async () => { events.push('restoreWallpaperRuntime'); },
      broadcastConfigRefresh: async () => { events.push('broadcastConfigRefresh'); },
      dlcManagerService: {
        installRemotePack: async () => {
          events.push('installRemotePack');
          if (mode === 'throw-err') throw Object.assign(new Error('network down'), { code: 'dlc_network_timeout' });
          return { ok: false, code: 'dlc_network_timeout', error: 'timeout' };
        },
      },
    };
    const res = await executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine', locale: 'en' }, ctx);
    assert.equal(res.ok, false, `${mode} should fail`);
    assert.equal(services._wallpaperStopped, false, `${mode} must restore _wallpaperStopped=false`);
    assert.ok(events.includes('startServer:stopped=false'), `${mode} must restart studio server after clearing _wallpaperStopped`);
    assert.ok(events.includes('restoreWallpaperRuntime'), `${mode} must call restoreWallpaperRuntime`);
    assert.ok(events.includes('ensureWallpaperService'), `${mode} must call ensureWallpaperService`);
    assert.ok(events.includes('reconcile:dlc-install-rollback'), `${mode} must reconcile active live scene`);
    assert.ok(events.includes('broadcastConfigRefresh'), `${mode} must broadcast refresh on rollback`);
  }

  // Success path: restore _wallpaperStopped & startWallpaperStudioServer BEFORE broadcastConfigRefresh
  const okEvents = [];
  const okServices = {
    _wallpaperStopped: false,
    _lazyWallpaperService: { dispose: async () => {} },
    stopWallpaperStudioServer: async () => {},
    startWallpaperStudioServer: async () => { okEvents.push(`startServer:stopped=${okServices._wallpaperStopped}`); },
  };
  const okRes = await executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine' }, {
    baseDir,
    configDir: baseDir,
    rpc: { channelOrchestrator: { services: okServices } },
    broadcastConfigRefresh: async () => { okEvents.push('broadcastConfigRefresh'); },
    dlcManagerService: { installRemotePack: async () => ({ ok: true, id: 'wallpaper-scene-engine' }) },
  });
  assert.equal(okRes.ok, true);
  assert.equal(okServices._wallpaperStopped, false);
  assert.ok(okEvents.indexOf('startServer:stopped=false') >= 0);
  assert.ok(okEvents.indexOf('startServer:stopped=false') < okEvents.indexOf('broadcastConfigRefresh'));
});

test('clearAiModuleApiKeys strips UTF-8 BOM and atomically rolls back llm-profiles.json and earlier sidecars on mid-way failure', (t) => {
  const baseDir = tempDir(t);
  const cfgPath = path.join(baseDir, 'config.json');
  const thoughtPath = path.join(baseDir, 'obsidian-prism-thought.json');
  const suggPath = path.join(baseDir, 'obsidian-prism-suggester.json');
  const llmPath = path.join(baseDir, 'llm-profiles.json');

  // 1) BOM-prefixed sidecars are parsed and scrubbed cleanly
  fs.writeFileSync(cfgPath, JSON.stringify({ thoughtTranslate: 'ai', features: { ai: true } }) + '\n', 'utf8');
  fs.writeFileSync(thoughtPath, '\uFEFF' + JSON.stringify({ mode: 'llm', apiKey: 'sk-bom-thought-123' }), 'utf8');
  fs.writeFileSync(suggPath, '\uFEFF' + JSON.stringify({ enabled: true, apiKey: 'sk-bom-sugg-456' }), 'utf8');
  const llmSvc = createLlmProfilesService({ configDir: baseDir, legacyConfigDir: baseDir });
  llmSvc.saveProfile({ id: 'bom1', name: 'Bom1', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-bom-main-789', defaultModel: 'm1' });
  llmSvc.saveBindings({ thought: { mode: 'llm', profileId: 'bom1' }, suggester: { enabled: true, profileId: 'bom1' } });
  // Re-apply BOM on sidecars after saveBindings legacy mirror
  fs.writeFileSync(thoughtPath, '\uFEFF' + JSON.stringify({ mode: 'llm', apiKey: 'sk-bom-thought-123' }), 'utf8');
  fs.writeFileSync(suggPath, '\uFEFF' + JSON.stringify({ enabled: true, apiKey: 'sk-bom-sugg-456' }), 'utf8');

  const bomRes = clearAiModuleApiKeys(baseDir, null, {
    configDir: baseDir,
    legacyConfigDir: baseDir,
    resetProfiles: () => llmSvc.clearAllApiKeys(),
  });
  assert.equal(bomRes.ok, true);
  assert.equal(JSON.parse(fs.readFileSync(thoughtPath, 'utf8')).apiKey, '');
  assert.equal(JSON.parse(fs.readFileSync(thoughtPath, 'utf8')).mode, 'machine');
  assert.equal(JSON.parse(fs.readFileSync(suggPath, 'utf8')).apiKey, '');
  assert.equal(JSON.parse(fs.readFileSync(suggPath, 'utf8')).enabled, false);
  assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).thoughtTranslate, 'machine');

  // 2) Corrupt sidecar JSON throws config_write_failed BEFORE mutating llm-profiles.json
  const dirBad = tempDir(t);
  const badLlmPath = path.join(dirBad, 'llm-profiles.json');
  const badSuggPath = path.join(dirBad, 'obsidian-prism-suggester.json');
  fs.writeFileSync(path.join(dirBad, 'config.json'), JSON.stringify({ thoughtTranslate: 'ai' }), 'utf8');
  fs.writeFileSync(badLlmPath, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: 'sk-untouched' }], bindings: {} }), 'utf8');
  fs.writeFileSync(badSuggPath, '{invalid-json', 'utf8');
  const llmBytesBeforeBad = fs.readFileSync(badLlmPath);
  let resetCalledOnBad = false;
  assert.throws(
    () => clearAiModuleApiKeys(dirBad, null, {
      configDir: dirBad,
      resetProfiles: () => { resetCalledOnBad = true; return { ok: true }; },
    }),
    (err) => err?.code === 'config_write_failed'
  );
  assert.equal(resetCalledOnBad, false, 'resetProfiles must not run when sidecar validation fails');
  assert.deepEqual(fs.readFileSync(badLlmPath), llmBytesBeforeBad);

  // 3a) Mid-way write failure with resetProfiles (config.json fails after resetProfiles mutated llm-profiles + legacy sidecars)
  const dirRoll = tempDir(t);
  const rCfg = path.join(dirRoll, 'config.json');
  const rThought = path.join(dirRoll, 'obsidian-prism-thought.json');
  const rSugg = path.join(dirRoll, 'obsidian-prism-suggester.json');
  const rLlm = path.join(dirRoll, 'llm-profiles.json');
  fs.writeFileSync(rCfg, JSON.stringify({ thoughtTranslate: 'ai', features: { ai: true } }) + '\n', 'utf8');
  const rollSvc = createLlmProfilesService({ configDir: dirRoll, legacyConfigDir: dirRoll });
  rollSvc.saveProfile({ id: 'r1', name: 'R1', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-rollback-main-999', defaultModel: 'm1' });
  rollSvc.saveBindings({ thought: { mode: 'llm', profileId: 'r1' }, suggester: { enabled: true, profileId: 'r1' } });
  fs.writeFileSync(rThought, '\uFEFF' + JSON.stringify({ mode: 'llm', apiKey: 'sk-rollback-thought-111' }), 'utf8');
  fs.writeFileSync(rSugg, '\uFEFF' + JSON.stringify({ enabled: true, apiKey: 'sk-rollback-sugg-222' }), 'utf8');

  const preLlmBytes = fs.readFileSync(rLlm);
  const preThoughtBytes = fs.readFileSync(rThought);
  const preSuggBytes = fs.readFileSync(rSugg);
  const preCfgBytes = fs.readFileSync(rCfg);

  assert.throws(
    () => clearAiModuleApiKeys(dirRoll, null, {
      configDir: dirRoll,
      legacyConfigDir: dirRoll,
      resetProfiles: () => rollSvc.clearAllApiKeys(),
      writeFileAtomicSync: (fp, content, options) => {
        if (path.basename(fp) === 'config.json') {
          throw Object.assign(new Error('EACCES simulated config failure'), { code: 'EACCES' });
        }
        writeFileAtomicSync(fp, content, options);
      },
    }),
    (err) => err?.code === 'config_write_failed'
  );
  assert.deepEqual(fs.readFileSync(rLlm), preLlmBytes, 'llm-profiles.json must roll back to exact pre-call bytes');
  assert.deepEqual(fs.readFileSync(rThought), preThoughtBytes, 'thought sidecar must roll back to exact pre-call bytes');
  assert.deepEqual(fs.readFileSync(rSugg), preSuggBytes, 'suggester sidecar must roll back to exact pre-call bytes');
  assert.deepEqual(fs.readFileSync(rCfg), preCfgBytes, 'config.json must stay at exact pre-call bytes');

  // 3b) Direct mode (without resetProfiles): second sidecar failure rolls back llm-profiles.json AND BOM thought sidecar
  let directWrites = 0;
  assert.throws(
    () => clearAiModuleApiKeys(dirRoll, null, {
      configDir: dirRoll,
      legacyConfigDir: dirRoll,
      writeFileAtomicSync: (fp, content, options) => {
        directWrites += 1;
        if (path.basename(fp) === 'obsidian-prism-suggester.json') {
          throw Object.assign(new Error('EACCES simulated second sidecar failure'), { code: 'EACCES' });
        }
        writeFileAtomicSync(fp, content, options);
      },
    }),
    (err) => err?.code === 'config_write_failed'
  );
  assert.ok(directWrites >= 3, 'must have written llm-profiles.json and thought sidecar before failing on suggester');
  assert.deepEqual(fs.readFileSync(rLlm), preLlmBytes, 'direct mode llm-profiles.json must roll back to exact pre-call bytes');
  assert.deepEqual(fs.readFileSync(rThought), preThoughtBytes, 'direct mode BOM thought sidecar must roll back to exact pre-call bytes');
  assert.deepEqual(fs.readFileSync(rSugg), preSuggBytes, 'direct mode suggester sidecar must stay at exact pre-call bytes');
  assert.deepEqual(fs.readFileSync(rCfg), preCfgBytes, 'direct mode config.json must stay at exact pre-call bytes');
});

test('clearAiModuleApiKeys rollback never overwrites untouched config.json or concurrent external edits', (t) => {
  // 1) Untouched config.json (thoughtTranslate: 'machine') externally updated during call must stay intact on rollback
  const dir1 = tempDir(t);
  const cfgPath = path.join(dir1, 'config.json');
  const llmPath = path.join(dir1, 'llm-profiles.json');
  const thoughtPath = path.join(dir1, 'obsidian-prism-thought.json');
  const suggPath = path.join(dir1, 'obsidian-prism-suggester.json');
  fs.writeFileSync(cfgPath, JSON.stringify({ thoughtTranslate: 'machine', palette: 'obsidian', features: { ai: true } }) + '\n', 'utf8');
  fs.writeFileSync(llmPath, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: 'sk-orig-1' }], bindings: {} }) + '\n', 'utf8');
  fs.writeFileSync(thoughtPath, JSON.stringify({ mode: 'llm', apiKey: 'sk-orig-t' }) + '\n', 'utf8');
  fs.writeFileSync(suggPath, JSON.stringify({ enabled: true, apiKey: 'sk-orig-s' }) + '\n', 'utf8');
  const preLlm1 = fs.readFileSync(llmPath);
  const preThought1 = fs.readFileSync(thoughtPath);
  const externalCfg = JSON.stringify({ thoughtTranslate: 'machine', palette: 'warm', features: { ai: true } }) + '\n';

  assert.throws(
    () => clearAiModuleApiKeys(dir1, null, {
      configDir: dir1,
      legacyConfigDir: dir1,
      resetProfiles: () => {
        fs.writeFileSync(llmPath, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: '' }], bindings: {} }) + '\n', 'utf8');
        fs.writeFileSync(cfgPath, externalCfg, 'utf8');
        return { ok: true, clearedCount: 1, pausedBindings: [] };
      },
      writeFileAtomicSync: (fp, content, options) => {
        if (path.basename(fp) === 'obsidian-prism-suggester.json') {
          throw Object.assign(new Error('EACCES simulated sidecar failure'), { code: 'EACCES' });
        }
        writeFileAtomicSync(fp, content, options);
      },
    }),
    (err) => err?.code === 'config_write_failed' && !(err instanceof AggregateError)
  );
  assert.equal(fs.readFileSync(cfgPath, 'utf8'), externalCfg, 'externally updated untouched config.json must NOT be overwritten by rollback');
  assert.deepEqual(fs.readFileSync(llmPath), preLlm1, 'llm-profiles.json modified by resetProfiles must roll back');
  assert.deepEqual(fs.readFileSync(thoughtPath), preThought1, 'thought sidecar must roll back');

  // 2a) Direct mode: external modification of already-written first sidecar before rollback throws AggregateError without clobbering
  const dir2 = tempDir(t);
  const cfg2 = path.join(dir2, 'config.json');
  const llm2 = path.join(dir2, 'llm-profiles.json');
  const thought2 = path.join(dir2, 'obsidian-prism-thought.json');
  const sugg2 = path.join(dir2, 'obsidian-prism-suggester.json');
  fs.writeFileSync(cfg2, JSON.stringify({ thoughtTranslate: 'machine' }) + '\n', 'utf8');
  fs.writeFileSync(llm2, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: 'sk-orig-2' }], bindings: {} }) + '\n', 'utf8');
  fs.writeFileSync(thought2, JSON.stringify({ mode: 'llm', apiKey: 'sk-orig-t2' }) + '\n', 'utf8');
  fs.writeFileSync(sugg2, JSON.stringify({ enabled: true, apiKey: 'sk-orig-s2' }) + '\n', 'utf8');
  const preLlm2 = fs.readFileSync(llm2);
  const externalThought = JSON.stringify({ mode: 'llm', apiKey: 'sk-external-concurrent' }) + '\n';

  let caughtDirect = null;
  try {
    clearAiModuleApiKeys(dir2, null, {
      configDir: dir2,
      legacyConfigDir: dir2,
      writeFileAtomicSync: (fp, content, options) => {
        if (path.basename(fp) === 'obsidian-prism-suggester.json') {
          fs.writeFileSync(thought2, externalThought, 'utf8');
          throw Object.assign(new Error('EACCES simulated second sidecar failure'), { code: 'EACCES' });
        }
        writeFileAtomicSync(fp, content, options);
      },
    });
  } catch (err) {
    caughtDirect = err;
  }
  assert.ok(caughtDirect instanceof AggregateError, 'concurrent modification during rollback must throw AggregateError');
  assert.equal(caughtDirect.code, 'config_write_failed');
  assert.ok(caughtDirect.errors.some((e) => /Rollback conflict on obsidian-prism-thought\.json/.test(String(e?.message || ''))));
  assert.equal(fs.readFileSync(thought2, 'utf8'), externalThought, 'externally modified thought sidecar must NOT be clobbered');
  assert.deepEqual(fs.readFileSync(llm2), preLlm2, 'unmodified llm-profiles.json must still roll back');

  // 2b) resetProfiles mode: external modification of llm-profiles.json before rollback throws AggregateError without clobbering
  const dir3 = tempDir(t);
  const cfg3 = path.join(dir3, 'config.json');
  const llm3 = path.join(dir3, 'llm-profiles.json');
  const sugg3 = path.join(dir3, 'obsidian-prism-suggester.json');
  fs.writeFileSync(cfg3, JSON.stringify({ thoughtTranslate: 'machine' }) + '\n', 'utf8');
  fs.writeFileSync(llm3, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: 'sk-orig-3' }], bindings: {} }) + '\n', 'utf8');
  fs.writeFileSync(sugg3, JSON.stringify({ enabled: true, apiKey: 'sk-orig-s3' }) + '\n', 'utf8');
  const externalLlm = JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: 'sk-external-llm' }], bindings: {} }) + '\n';

  let caughtReset = null;
  try {
    clearAiModuleApiKeys(dir3, null, {
      configDir: dir3,
      legacyConfigDir: dir3,
      resetProfiles: () => {
        fs.writeFileSync(llm3, JSON.stringify({ version: 1, profiles: [{ id: 'p1', apiKey: '' }], bindings: {} }) + '\n', 'utf8');
        return { ok: true, clearedCount: 1, pausedBindings: [] };
      },
      writeFileAtomicSync: (fp, content, options) => {
        if (path.basename(fp) === 'obsidian-prism-suggester.json') {
          fs.writeFileSync(llm3, externalLlm, 'utf8');
          throw Object.assign(new Error('EACCES simulated sidecar failure'), { code: 'EACCES' });
        }
        writeFileAtomicSync(fp, content, options);
      },
    });
  } catch (err) {
    caughtReset = err;
  }
  assert.ok(caughtReset instanceof AggregateError, 'concurrent modification on llm-profiles.json must throw AggregateError');
  assert.equal(caughtReset.code, 'config_write_failed');
  assert.ok(caughtReset.errors.some((e) => /Rollback conflict on llm-profiles\.json/.test(String(e?.message || ''))));
  assert.equal(fs.readFileSync(llm3, 'utf8'), externalLlm, 'externally modified llm-profiles.json must NOT be clobbered');
});

test('dlc-install for wallpaper-scene-engine respects concurrent wallpaper disable and surfaces reconcileActiveLiveScene failures', async (t) => {
  // 1) Concurrent wallpaper disable (via config.json or revoked pauseOwner) blocks restart on BOTH failure and success
  const scenarios = [
    { name: 'fail-via-config', outcome: 'return-fail', disableMode: 'config' },
    { name: 'throw-via-owner', outcome: 'throw-err', disableMode: 'owner' },
    { name: 'success-via-config', outcome: 'success', disableMode: 'config' },
    { name: 'success-via-owner', outcome: 'success', disableMode: 'owner' },
  ];
  for (const sc of scenarios) {
    const baseDir = tempDir(t);
    const cfgPath = path.join(baseDir, 'config.json');
    fs.writeFileSync(cfgPath, JSON.stringify({ features: { wallpaper: true } }), 'utf8');
    const calls = [];
    const services = {
      _wallpaperStopped: false,
      _lazyWallpaperService: {
        wgcRunner: { isRunning: () => true, stopLiveBridge: async () => {} },
        dispose: async () => {},
      },
      stopWallpaperStudioServer: async () => {},
      startWallpaperStudioServer: async () => { calls.push('startWallpaperStudioServer'); },
      ensureWallpaperService: async () => {
        calls.push('ensureWallpaperService');
        return { reconcileActiveLiveScene: async () => { calls.push('reconcileActiveLiveScene'); return { ok: true }; } };
      },
    };
    const res = await executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine', locale: 'en' }, {
      baseDir,
      configDir: baseDir,
      // Stale readConfig returning wallpaper:true verifies isWallpaperDisabledNow also checks fresh config.json on disk
      readConfig: () => ({ features: { wallpaper: true } }),
      rpc: { channelOrchestrator: { services } },
      restoreWallpaperRuntime: async () => { calls.push('restoreWallpaperRuntime'); },
      broadcastConfigRefresh: async () => {},
      dlcManagerService: {
        installRemotePack: async () => {
          if (sc.disableMode === 'config') {
            fs.writeFileSync(cfgPath, JSON.stringify({ features: { wallpaper: false } }), 'utf8');
          } else {
            services._wallpaperDlcPauseOwner = null;
          }
          if (sc.outcome === 'throw-err') throw Object.assign(new Error('network down'), { code: 'dlc_network_timeout' });
          if (sc.outcome === 'return-fail') return { ok: false, code: 'dlc_network_timeout', error: 'timeout' };
          return { ok: true, id: 'wallpaper-scene-engine' };
        },
      },
    });
    assert.equal(res.ok, sc.outcome === 'success', sc.name);
    assert.equal(services._wallpaperStopped, true, `${sc.name}: _wallpaperStopped must remain true`);
    assert.equal(services._wallpaperDlcPauseOwner, null, `${sc.name}: _wallpaperDlcPauseOwner must be cleared`);
    assert.deepEqual(calls, [], `${sc.name}: wallpaper runtime must NOT be restarted`);
    if (sc.outcome !== 'success') {
      assert.equal(res.rollbackRecovery?.ok, true, sc.name);
      assert.equal(res.rollbackRecovery?.skipped, true, sc.name);
      assert.equal(res.rollbackRecovery?.studioRestarted, false, sc.name);
      assert.equal(res.rollbackRecovery?.liveReconciled, false, sc.name);
      assert.equal(res.rollbackRecovery?.code, 'wallpaper_disabled_concurrently', sc.name);
    }
  }

  // 2) reconcileActiveLiveScene failure surfaces whitelisted rollbackRecovery without raw error text or paths
  for (const mode of ['return-fail', 'throw-err']) {
    const baseDir = tempDir(t);
    fs.writeFileSync(path.join(baseDir, 'config.json'), JSON.stringify({ features: { wallpaper: true } }), 'utf8');
    const services = {
      _wallpaperStopped: false,
      _lazyWallpaperService: {
        wgcRunner: { isRunning: () => true, stopLiveBridge: async () => {} },
        dispose: async () => {},
      },
      stopWallpaperStudioServer: async () => {},
      startWallpaperStudioServer: async () => {},
      ensureWallpaperService: async () => ({
        reconcileActiveLiveScene: async (reason) => {
          assert.equal(reason, 'dlc-install-rollback');
          return { ok: false, code: 'reconcile_failed', message: 'secret C:\\Users\\alice\\wallpaper.json' };
        },
      }),
    };
    const res = await executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine', locale: 'en' }, {
      baseDir,
      configDir: baseDir,
      rpc: { channelOrchestrator: { services } },
      broadcastConfigRefresh: async () => {},
      dlcManagerService: {
        installRemotePack: async () => {
          if (mode === 'throw-err') throw Object.assign(new Error('network down'), { code: 'dlc_network_timeout' });
          return { ok: false, code: 'dlc_network_timeout', error: 'timeout' };
        },
      },
    });
    assert.equal(res.ok, false, mode);
    assert.equal(res.rollbackRecovery?.ok, false, mode);
    assert.equal(res.rollbackRecovery?.attempted, true, mode);
    assert.equal(res.rollbackRecovery?.studioRestarted, true, mode);
    assert.equal(res.rollbackRecovery?.liveReconciled, false, mode);
    assert.equal(res.rollbackRecovery?.code, 'reconcile_failed', mode);
    assert.equal(res.rollbackRecovery?.reconcile, undefined, mode);
    assert.equal(JSON.stringify(res.rollbackRecovery).includes('alice'), false, mode);
  }

  // 3) Overlapping dlc-install calls coalesce via singleflight lock and keep Studio running; raw exception text never leaks
  {
    const baseDir = tempDir(t);
    const cfgPath = path.join(baseDir, 'config.json');
    fs.writeFileSync(cfgPath, JSON.stringify({ features: { wallpaper: true } }), 'utf8');
    let releaseInstall, markStarted;
    const started = new Promise((r) => { markStarted = r; });
    let installCalls = 0, stopCalls = 0, startCalls = 0;
    const services = {
      _wallpaperStopped: false,
      _lazyWallpaperService: {
        wgcRunner: { isRunning: () => true, stopLiveBridge: async () => {} },
        dispose: async () => {},
      },
      stopWallpaperStudioServer: async () => { stopCalls += 1; },
      startWallpaperStudioServer: async () => { startCalls += 1; },
    };
    const ctx = {
      baseDir,
      configDir: baseDir,
      rpc: { channelOrchestrator: { services } },
      broadcastConfigRefresh: async () => {},
      dlcManagerService: {
        installRemotePack: () => {
          installCalls += 1;
          return new Promise((resolve) => { releaseInstall = resolve; markStarted(); });
        },
      },
    };
    const p1 = executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine' }, ctx);
    await started;
    const p2 = executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine' }, ctx);
    releaseInstall({ ok: true, id: 'wallpaper-scene-engine' });
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(installCalls, 1, 'overlapping dlc-install must coalesce on singleflight lock');
    assert.equal(stopCalls, 1, 'stopWallpaperStudioServer must only run once');
    assert.equal(startCalls, 1, 'startWallpaperStudioServer must restore Studio once');
    assert.equal(services._wallpaperStopped, false);
    assert.equal(services._wallpaperDlcPauseOwner, null);

    // Mid-await disable during startWallpaperStudioServer aborts reconcile + raw Error.message never leaks
    let reconcileCalled = false;
    const services2 = {
      _wallpaperStopped: false,
      _lazyWallpaperService: { wgcRunner: { isRunning: () => true, stopLiveBridge: async () => {} }, dispose: async () => {} },
      stopWallpaperStudioServer: async () => {},
      startWallpaperStudioServer: async () => { fs.writeFileSync(cfgPath, JSON.stringify({ features: { wallpaper: false } }), 'utf8'); },
      ensureWallpaperService: async () => ({ reconcileActiveLiveScene: async () => { reconcileCalled = true; return { ok: true }; } }),
    };
    const midRes = await executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine', locale: 'en' }, {
      baseDir, configDir: baseDir, rpc: { channelOrchestrator: { services: services2 } }, broadcastConfigRefresh: async () => {},
      dlcManagerService: { installRemotePack: async () => ({ ok: false, code: 'dlc_network_timeout' }) },
    });
    assert.equal(reconcileCalled, false, 'mid-recovery disable must abort reconcileActiveLiveScene');
    assert.equal(services2._wallpaperStopped, true);
    assert.equal(midRes.rollbackRecovery?.code, 'wallpaper_disabled_concurrently');

    // Recovery throw with local path message must sanitize to whitelisted code
    fs.writeFileSync(cfgPath, JSON.stringify({ features: { wallpaper: true } }), 'utf8');
    const services3 = {
      _wallpaperStopped: false,
      _lazyWallpaperService: { wgcRunner: { isRunning: () => true, stopLiveBridge: async () => {} }, dispose: async () => {} },
      stopWallpaperStudioServer: async () => {},
      startWallpaperStudioServer: async () => {},
      ensureWallpaperService: async () => ({ reconcileActiveLiveScene: async () => { throw new Error('EPERM C:\\Users\\secret\\wgc-bridge.exe'); } }),
    };
    const leakRes = await executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine', locale: 'en' }, {
      baseDir, configDir: baseDir, rpc: { channelOrchestrator: { services: services3 } }, broadcastConfigRefresh: async () => {},
      dlcManagerService: { installRemotePack: async () => ({ ok: false, code: 'dlc_network_timeout' }) },
    });
    assert.equal(leakRes.rollbackRecovery?.ok, false);
    assert.equal(leakRes.rollbackRecovery?.code, 'wallpaper_restore_failed');
    assert.equal(JSON.stringify(leakRes.rollbackRecovery).includes('secret'), false);
    assert.equal(JSON.stringify(leakRes.rollbackRecovery).includes('wgc-bridge.exe'), false);
  }
});

test('Wave A+B wiring: Dock custom-css-* actions, PROMPT_ENHANCER_BINDING routing, llm-save-bindings reloadLlmConfig, and module-overhead', async () => {
  const tmpDir = makeTempDir('ag-prism-wave-ab-');
  try {
    fs.writeFileSync(path.join(tmpDir, 'config.json'), JSON.stringify(cdp.DEFAULT_CONFIG, null, 2) + '\n', 'utf8');

    // 1) custom-css-* Dock actions route through handleCustomCssSettingAction & refreshCustomAssetsChannel
    let refreshCalls = 0;
    let openedFile = '';
    const dockCtx = {
      baseDir: tmpDir,
      configDir: tmpDir,
      openExternalFile: async (p) => { openedFile = p; return true; },
      channelOrchestrator: {
        async refreshCustomAssetsChannel(opts) {
          assert.equal(opts?.forceEval, true);
          refreshCalls += 1;
          return { ok: true, refreshed: true, updated: 1 };
        },
        broadcastConfigRefresh: async () => {},
      },
    };
    const status0 = await executePrismDockAction('custom-css-status', {}, dockCtx);
    assert.equal(status0.ok, true);
    assert.equal(status0.exists, false);
    const created = await executePrismDockAction('custom-css-create-template', {}, dockCtx);
    assert.equal(created.ok, true);
    assert.equal(created.created, true);
    assert.ok(openedFile.endsWith('custom.css'));
    const reloaded = await executePrismDockAction('custom-css-reload', {}, dockCtx);
    assert.equal(reloaded.ok, true);
    assert.equal(reloaded.refreshed, true);
    assert.ok(refreshCalls >= 2);
    const opened = await executePrismDockAction('custom-css-open', {}, dockCtx);
    assert.equal(opened.ok, true);

    // 2) module-overhead reflects newly registered channels
    const ov = await executePrismDockAction('module-overhead', {}, { baseDir: tmpDir, configDir: tmpDir });
    assert.equal(ov.ok, true);
    const channelIds = new Set(ov.modules.flatMap((m) => m.channels.map((c) => c.id)));
    for (const id of ['customAssets', 'sidePanelVtabs', 'contextGuard', 'mascotBond', 'promptEnhancer']) {
      assert.equal(channelIds.has(id), true, `module-overhead missing channel ${id}`);
    }
    // visualAccents belongs to the appearance module (home studio channel family)
    const appearanceModule = ov.modules.find((m) => m.id === 'appearance');
    assert.ok(appearanceModule, 'module-overhead must expose the appearance module');
    assert.equal(appearanceModule.channels.some((c) => c.id === 'visualAccents'), true, 'appearance module must include visualAccents');
    assert.equal(channelIds.has('visualAccents'), true, 'module-overhead channelIds must include visualAccents');
    // Every statically registered channel must be owned by exactly one module (no orphan channels)
    const coveredIds = ov.modules.flatMap((m) => m.channels.map((c) => c.id));
    assert.equal(coveredIds.length, new Set(coveredIds).size, 'each channel must belong to exactly one module');
    for (const spec of CHANNEL_STATIC_SPECS) {
      assert.equal(channelIds.has(spec.id), true, `module-overhead missing CHANNEL_STATIC_SPECS channel ${spec.id}`);
    }

    // 3) llm-save-profile + llm-save-bindings with promptEnhancer invokes services.reloadLlmConfig()
    let reloadLlmCalls = 0;
    const llmService = createLlmProfilesService({
      configDir: tmpDir,
      legacyConfigDir: tmpDir,
    });
    const fakeServices = {
      reloadLlmConfig() { reloadLlmCalls += 1; },
    };
    const saveProf = await executePrismDockAction('llm-save-profile', {
      profile: { name: 'Enhancer Test', preset: 'openai', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-1234', model: 'gpt-4o-mini' },
    }, {
      baseDir: tmpDir,
      configDir: tmpDir,
      llmProfilesService: llmService,
      channelServices: fakeServices,
    });
    assert.equal(saveProf.ok, true);
    const profId = saveProf.profile?.id || saveProf.state?.profiles?.[0]?.id;
    assert.ok(profId);
    const beforeBindingsReload = reloadLlmCalls;
    const bindRes = await executePrismDockAction('llm-save-bindings', {
      bindings: { promptEnhancer: { profileId: profId, enabled: true } },
    }, {
      baseDir: tmpDir,
      configDir: tmpDir,
      llmProfilesService: llmService,
      channelServices: fakeServices,
    });
    assert.equal(bindRes.ok, true);
    assert.equal(bindRes.state?.bindings?.promptEnhancer?.profileId, profId);
    assert.ok(reloadLlmCalls > beforeBindingsReload, 'llm-save-bindings must invoke services.reloadLlmConfig()');

    // 4) RpcDispatcher isolates frames, enforces payload cap, and resolves PROMPT_ENHANCER_BINDING calls
    const evals = [];
    const peActionCalls = [];
    const entry = {
      mainFrameId: 'MAIN-F1',
      hasFrameTree: true,
      sidebarHostVerified: true,
      sidebarDocument: 1,
      sidebarVerifiedDocument: 1,
      sidebarHostContextId: 10,
      contextFrames: new Map([
        [10, { frameId: 'MAIN-F1', isDefault: true, type: 'default', docGen: 1 }],
        [11, { frameId: 'SUB-IFRAME', isDefault: true, type: 'default', docGen: 1 }],
        [12, { frameId: 'MAIN-F1', isDefault: false, type: 'isolated', docGen: 1 }],
      ]),
      session: {
        closed: false,
        async send(method, params) {
          if (method === 'Runtime.evaluate') evals.push(params);
          return {};
        },
      },
    };
    const dispatcher = new RpcDispatcher({
      getCdp: () => ({ ...cdp, readConfig: () => ({ ...cdp.DEFAULT_CONFIG, features: { ai: true }, promptEnhancer: 'on' }), invalidateConfigCache() {} }),
      channelOrchestrator: {
        _rootDir: tmpDir,
        isRunning: () => true,
        broadcastConfigRefresh: async () => {},
        async ensurePromptEnhancerService() {
          return {
            async handleAction(action, payload) {
              peActionCalls.push({ action, payload });
              return { ok: true, action, echoed: payload?.mode || 'expand' };
            },
          };
        },
      },
    });

    assert.equal(await dispatcher.handleBindingCall(entry, {
      name: PROMPT_ENHANCER_BINDING,
      payload: JSON.stringify({ id: 1, action: 'get-config' }),
      executionContextId: 11,
    }), undefined);
    assert.equal(await dispatcher.handleBindingCall(entry, {
      name: PROMPT_ENHANCER_BINDING,
      payload: JSON.stringify({ id: 2, action: 'get-config' }),
      executionContextId: 12,
    }), undefined);
    assert.equal(await dispatcher.handleBindingCall(entry, {
      name: PROMPT_ENHANCER_BINDING,
      payload: JSON.stringify({ id: 3, action: 'get-config', pad: 'x'.repeat(PROMPT_ENHANCER_MAX_PAYLOAD_BYTES + 32) }),
      executionContextId: 10,
    }), undefined);
    assert.equal(evals.length, 0);

    const okPe = await dispatcher.handleBindingCall(entry, {
      name: PROMPT_ENHANCER_BINDING,
      payload: JSON.stringify({ id: 99, action: 'enhance', payload: { mode: 'struct' } }),
      executionContextId: 10,
    });
    assert.equal(okPe.ok, true);
    assert.equal(okPe.action, 'enhance');
    assert.equal(peActionCalls.length, 1);
    assert.equal(evals.length, 1);
    assert.ok(evals[0].expression.includes('__agPrismPromptEnhancerResolve(99,'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('P0-B2 & P2-B11: llm-validate-and-save forwards clearStaleOverrides and withDockHumanError preserves granular LLM details & timeout code', async (t) => {
  const dir = tempDir(t);
  let probeCalls = 0;
  let forceTimeout = false;
  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
    fetchImpl: async () => {
      probeCalls += 1;
      if (forceTimeout) throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'AbortError' });
      return { ok: true, status: 200, text: async () => '{"data":[{"id":"glm-5.3"}]}' };
    },
  });
  const ctx = { baseDir: dir, configDir: dir, legacyConfigDir: dir, llmProfilesService: svc };
  const created = await executePrismDockAction('llm-validate-and-save', {
    profile: { id: 'p-glm', name: 'GLM', protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test-123', defaultModel: 'glm-4.5' },
  }, ctx);
  assert.equal(created.ok, true);
  assert.equal(probeCalls, 1);

  const bound = await executePrismDockAction('llm-save-bindings', {
    bindings: { thought: { mode: 'llm', profileId: 'p-glm', modelOverride: 'glm-4.5-air' } },
  }, ctx);
  assert.equal(bound.ok, true);

  const saved = await executePrismDockAction('llm-validate-and-save', {
    profile: { id: 'p-glm', defaultModel: 'glm-5.3' },
    clearStaleOverrides: true,
    locale: 'en',
  }, ctx);
  assert.equal(saved.ok, true);
  assert.equal(saved.bindings.thought.modelOverride, '');
  assert.equal(svc.resolveBinding('thought').effectiveModel, 'glm-5.3');

  // Timeout in llm-test-profile must surface code='timeout' and preserve timeout humanError (never network_unreachable)
  forceTimeout = true;
  const timedOut = await executePrismDockAction('llm-test-profile', {
    profile: { protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-test-123' },
    locale: 'en',
  }, ctx);
  assert.equal(timedOut.ok, false);
  assert.equal(timedOut.code, 'timeout');
  assert.equal(timedOut.humanError.code, 'timeout');

  // Granular HTTP error why detail from llm-profiles-ops must be preserved by withDockHumanError
  const { withDockHumanError } = await import('../src/daemon/prism-dock-actions.mjs');
  const richErr = withDockHumanError({
    ok: false,
    code: 'http_502',
    error: 'HTTP 502: Bad Gateway upstream',
    humanError: {
      code: 'http_502',
      actionId: 'retry',
      what: 'Action failed.',
      why: 'The service returned an unexpected result. (HTTP 502: Bad Gateway upstream)',
      action: 'Try again.',
      message: 'Action failed. The service returned an unexpected result. (HTTP 502: Bad Gateway upstream) Try again.',
    },
  }, 'en', 'llm-fetch-models');
  assert.equal(richErr.code, 'http_502');
  assert.ok(richErr.humanError.why.includes('HTTP 502: Bad Gateway upstream'));
  assert.equal(richErr.error, 'HTTP 502: Bad Gateway upstream');
});

test('getResetPreferenceKeys dynamically matches non-sensitive CONFIG_SCHEMA/DEFAULT_CONFIG keys and config-reset/config-import round-trip cleanly', async (t) => {
  const dir = makeTempDir('ag-prism-reset-keys-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // 1) Reset keys are derived from CONFIG_SCHEMA ∩ DEFAULT_CONFIG, excluding sensitive keys — never a stale hardcoded list
  const SENSITIVE_KEY_RE = /(?:key|token|secret|password|auth)/i;
  const expectedResetKeys = Object.keys(cdp.CONFIG_SCHEMA).filter(
    (key) => Object.hasOwn(cdp.DEFAULT_CONFIG, key)
      && !SENSITIVE_KEY_RE.test(key)
      && cdp.validateConfigEntry(key, cdp.DEFAULT_CONFIG[key])
  );
  const resetKeys = getResetPreferenceKeys();
  assert.deepEqual(resetKeys, expectedResetKeys, 'getResetPreferenceKeys must track CONFIG_SCHEMA/DEFAULT_CONFIG dynamically');
  assert.equal(resetKeys.some((key) => SENSITIVE_KEY_RE.test(key)), false, 'sensitive keys must never be resettable preferences');
  // CONFIG_SCHEMA keys absent from DEFAULT_CONFIG cannot be reset (nothing to reset to)
  for (const key of Object.keys(cdp.CONFIG_SCHEMA)) {
    if (!Object.hasOwn(cdp.DEFAULT_CONFIG, key)) assert.equal(resetKeys.includes(key), false, `${key} must not be a reset key`);
  }

  // 2) config-reset applies every dynamic reset key back to defaults via prism-dock-actions
  let currentCfg = { ...cdp.DEFAULT_CONFIG, palette: 'warm', mascot: 'off', homeGlow: false };
  const cfgPath = path.join(dir, 'config.json');
  const writeCfg = (cfg) => {
    currentCfg = cfg;
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  };
  writeCfg(currentCfg);
  const ctx = {
    baseDir: dir,
    configDir: dir,
    legacyConfigDir: dir,
    readConfig: () => currentCfg,
    writeConfig: (cfg) => writeCfg(cfg),
    broadcastConfigRefresh: async () => {},
  };

  const resetRes = await executePrismDockAction('config-reset', {}, ctx);
  assert.equal(resetRes.ok, true);
  assert.deepEqual(resetRes.appliedKeys, resetKeys, 'config-reset must apply exactly the dynamic reset preference keys');
  assert.equal(resetRes.config.palette, cdp.DEFAULT_CONFIG.palette);
  assert.equal(resetRes.config.mascot, cdp.DEFAULT_CONFIG.mascot);
  assert.equal(resetRes.config.homeGlow, cdp.DEFAULT_CONFIG.homeGlow);
  assert.equal(currentCfg.palette, cdp.DEFAULT_CONFIG.palette);
  assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).mascot, cdp.DEFAULT_CONFIG.mascot);

  // 3) config-import applies a partial non-sensitive patch and rejects sensitive/unknown keys
  const imported = await executePrismDockAction('config-import', {
    config: { palette: 'warm', mascot: 'off', hiddenDockTabs: 'wallpaper', apiKey: 'sk-should-not-land' },
  }, ctx);
  assert.equal(imported.ok, true);
  assert.equal(imported.config.palette, 'warm');
  assert.equal(imported.config.mascot, 'off');
  assert.equal(imported.config.hiddenDockTabs, 'wallpaper');
  assert.equal(imported.config.apiKey, undefined, 'sensitive keys must never be imported into config.json');
  assert.equal(imported.rejectedKeys.includes('apiKey'), true);
  assert.equal(imported.appliedKeys.includes('apiKey'), false);
  assert.equal(imported.config.features.wallpaper, false, 'hiddenDockTabs=wallpaper must reconcile features.wallpaper');
  const onDisk = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  assert.equal(onDisk.palette, 'warm');
  assert.equal(onDisk.mascot, 'off');
  assert.equal(onDisk.hiddenDockTabs, 'wallpaper');
  assert.equal(onDisk.apiKey, undefined);
});

test('DLC 404/fetch failures map to dlc_download_failed with import-zip guide, WALLPAPER_REMOVE_EXPRESSION cleans DOM/adoptedStyleSheets, and dock DOMContentLoaded aborts after teardown', async (t) => {
  for (const errCode of ['manifest_http_404', 'pack_http_404', 'manifest_fetch_failed', 'pack_fetch_failed']) {
    const wrapped = withDockHumanError({ ok: false, code: errCode, error: errCode }, 'en', 'dlc-install');
    assert.equal(wrapped.humanError.code, 'dlc_download_failed', `${errCode} must map to dlc_download_failed`);
    assert.equal(wrapped.humanError.actionId, 'import-zip', `${errCode} must guide user to import-zip`);
  }
  const rateErr = withDockHumanError({ ok: false, code: 'manifest_http_429', error: 'HTTP 429' }, 'en', 'dlc-install');
  assert.equal(rateErr.humanError.code, 'dlc_http_429');

  const dir = makeTempDir('ag-prism-dlc-404-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const rpcErrRes = await executePrismDockAction('dlc-install', {
    packId: 'wallpaper-scene-engine',
    forceRemote: true,
  }, {
    baseDir: dir,
    configDir: dir,
    dlcDir: path.join(dir, 'dlc'),
    readConfig: () => ({ ...cdp.DEFAULT_CONFIG, language: 'en' }),
    dlcManagerService: {
      async installRemotePack() {
        return { ok: false, code: 'manifest_http_404', error: 'manifest_http_404' };
      },
    },
  });
  assert.equal(rpcErrRes.ok, false);
  assert.equal(rpcErrRes.humanError.code, 'dlc_download_failed');
  assert.equal(rpcErrRes.humanError.actionId, 'import-zip');

  // Verify WALLPAPER_REMOVE_EXPRESSION cleans split-curtain, data-ag-dock-open, body conv-scrim, and adoptedStyleSheets
  const sbWp = createSettingsMiniDom();
  const bodyProps = new Map();
  sbWp.doc.body.style = {
    setProperty(k, v) { bodyProps.set(k, String(v)); },
    removeProperty(k) { bodyProps.delete(k); },
    getPropertyValue(k) { return bodyProps.get(k) || ''; },
  };
  const winWp = { document: sbWp.doc, globalThis: null, window: null, self: null, top: null };
  winWp.globalThis = winWp; winWp.window = winWp; winWp.self = winWp; winWp.top = winWp;
  const curtain = sbWp.doc.createElement('div');
  curtain.id = 'ag-prism-wp-split-curtain';
  sbWp.doc.body.appendChild(curtain);
  sbWp.doc.documentElement.setAttribute('data-ag-dock-open', '1');
  sbWp.doc.body.style.setProperty('--ag-prism-wp-conv-scrim', 'rgba(0,0,0,0.4)');
  sbWp.doc.adoptedStyleSheets = [{ __agWpSheet: true }, { id: 'host-keep' }];
  vm.runInNewContext(cdp.WALLPAPER_REMOVE_EXPRESSION, winWp);
  assert.equal(sbWp.doc.getElementById('ag-prism-wp-split-curtain'), null, '#ag-prism-wp-split-curtain must be removed');
  assert.equal(sbWp.doc.documentElement.getAttribute('data-ag-dock-open'), null, 'data-ag-dock-open must be cleared');
  assert.equal(sbWp.doc.body.style.getPropertyValue('--ag-prism-wp-conv-scrim'), '', '--ag-prism-wp-conv-scrim must be cleared');
  assert.deepEqual([...sbWp.doc.adoptedStyleSheets], [{ id: 'host-keep' }], 'Only __agWpSheet entries should be pruned from adoptedStyleSheets');

  // Verify prism-dock DOMContentLoaded stale generation guard after PRISM_DOCK_REMOVE_EXPRESSION
  const sbDock = createSettingsMiniDom();
  sbDock.doc.readyState = 'loading';
  const docListeners = new Map();
  sbDock.doc.addEventListener = (k, fn) => {
    if (!docListeners.has(k)) docListeners.set(k, []);
    docListeners.get(k).push(fn);
  };
  const winDock = {
    document: sbDock.doc,
    location: { href: 'http://127.0.0.1:9999/', protocol: 'http:' },
    setTimeout, clearTimeout,
  };
  winDock.globalThis = winDock; winDock.window = winDock; winDock.self = winDock; winDock.top = winDock;
  const dockExpr = cdp.buildPrismDockExpression(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  const dockRes = vm.runInNewContext(dockExpr, winDock);
  assert.equal(dockRes?.status, 'deferred', 'Loading http loopback doc should defer mount until DOMContentLoaded');
  assert.ok((docListeners.get('DOMContentLoaded') || []).length >= 1, 'Loading document should queue DOMContentLoaded callback');
  vm.runInNewContext(cdp.PRISM_DOCK_REMOVE_EXPRESSION, winDock);
  for (const fn of docListeners.get('DOMContentLoaded') || []) fn();
  assert.equal(winDock.__agPrismDock, undefined, 'Stale DOMContentLoaded callback after PRISM_DOCK_REMOVE_EXPRESSION must abort cleanly');
});

test('Wave 3B-1: dock-i18n-pack RPC whitelist/merge & prompt-enhancer-prefs-save live AI broadcast sync', async () => {
  const tmpDir = makeTempDir('ag-prism-w3b1-');
  try {
    fs.writeFileSync(path.join(tmpDir, 'config.json'), JSON.stringify({ ...cdp.DEFAULT_CONFIG, language: 'zh-CN' }, null, 2) + '\n', 'utf8');

    // 1) dock-i18n-pack supports all 11 canonical locales (incl. vi/pt-BR) and rejects unsupported locales
    for (const lang of ['zh-CN', 'vi', 'pt-BR', 'en']) {
      const packRes = await executePrismDockAction('dock-i18n-pack', { lang }, { baseDir: ROOT, configDir: tmpDir });
      assert.equal(packRes.ok, true, `dock-i18n-pack(${lang}) must succeed`);
      assert.equal(packRes.lang, lang);
      assert.ok(packRes.dict && typeof packRes.dict.tabAppearance === 'string' && packRes.dict.tabAppearance.length > 0);
      assert.ok(typeof packRes.dict.appAstraTitle === 'string' && packRes.dict.appAstraTitle.length > 0);
    }
    const badRes = await executePrismDockAction('dock-i18n-pack', { lang: 'invalid_locale' }, { baseDir: ROOT, configDir: tmpDir });
    assert.equal(badRes.ok, false);
    assert.match(badRes.error, /unsupported dock locale/i);

    // 2) prompt-enhancer-prefs-save is in AI_BROADCAST_MUTATIONS and refreshes caller + peer sessions
    const callerEvals = [];
    const peerEvals = [];
    let reloadLlmCalls = 0;
    const savedPatches = [];
    const fakeEnhancerSvc = {
      async handleAction(action, payload) {
        if (action === 'get-config') return { config: { defaultPreset: 'concise', includeRecentContext: true, recentContextCount: 3 } };
        if (action === 'save-config') {
          savedPatches.push(payload);
          return { ok: true, config: { defaultPreset: 'architecture', includeRecentContext: false, recentContextCount: 3 } };
        }
        return { ok: true };
      },
    };
    const mkEntry = (evalList, docGen = 1) => ({
      mainFrameId: 'MAIN-F1',
      hasFrameTree: true,
      sidebarHostVerified: true,
      sidebarDocument: docGen,
      sidebarVerifiedDocument: docGen,
      sidebarHostContextId: 10,
      contextFrames: new Map([[10, { frameId: 'MAIN-F1', isDefault: true, type: 'default', docGen }]]),
      session: {
        closed: false,
        async send(method, params) {
          if (method === 'Runtime.evaluate') evalList.push(params.expression);
          return {};
        },
      },
    });
    const callerEntry = mkEntry(callerEvals);
    const peerEntry = mkEntry(peerEvals);
    const dispatcher = new RpcDispatcher({
      getCdp: () => ({ ...cdp, readConfig: () => ({ ...cdp.DEFAULT_CONFIG }), invalidateConfigCache() {} }),
      channelOrchestrator: {
        _rootDir: tmpDir,
        isRunning: () => true,
        services: {
          reloadLlmConfig() { reloadLlmCalls += 1; },
          async ensurePromptEnhancerService() { return fakeEnhancerSvc; },
        },
        broadcastConfigRefresh: async () => {},
      },
      sessionRegistry: {
        sessions: new Map([['s1', callerEntry], ['s2', peerEntry]]),
      },
    });

    const saveRes = await dispatcher.handleBindingCall(callerEntry, {
      name: PRISM_DOCK_BINDING,
      payload: JSON.stringify({
        id: 77,
        action: 'prompt-enhancer-prefs-save',
        payload: { defaultPreset: 'architecture', includeRecentContext: false },
      }),
      executionContextId: 10,
    });
    assert.equal(saveRes.ok, true);
    assert.equal(savedPatches.length, 1);
    assert.deepEqual(savedPatches[0], { defaultPreset: 'architecture', includeRecentContext: false });
    assert.equal(reloadLlmCalls, 1, 'prompt-enhancer-prefs-save must trigger reloadLlmConfig');
    assert.ok(callerEvals.some((e) => e.includes('__agPrismPromptEnhancer?.sync?.()')), 'Caller frame must receive REFRESH_LEGACY_AI');
    assert.ok(peerEvals.some((e) => e.includes('__agPrismPromptEnhancer?.sync?.()') && e.includes("activeTab === 'ai'")), 'Peer frame must receive REFRESH_LEGACY_AI + REFRESH_DOCK_AI');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('refreshLlmCacheFromLegacy logs redacted warnings on proxy sync throw or invalid proxy URL without crashing', () => {
  const tmpDir = makeTempDir('prism-proxy-warn-');
  const prevWarn = console.warn;
  try {
    const blockerFile = path.join(tmpDir, 'not-a-dir');
    fs.writeFileSync(blockerFile, 'x', 'utf8');
    const badThoughtFile = path.join(blockerFile, 'obsidian-prism-thought.json');

    const logged = [];
    const rpcWithLogger = { logger: { log: (m) => logged.push(String(m)) } };
    assert.doesNotThrow(() => {
      refreshLlmCacheFromLegacy(rpcWithLogger, undefined, { proxyMode: 'direct' }, badThoughtFile);
    });
    assert.equal(logged.length, 1);
    assert.match(logged[0], /^\[!\] network proxy sync failed:/);
    if (blockerFile.toLowerCase().startsWith(os.homedir().toLowerCase())) {
      assert.equal(logged[0].toLowerCase().includes(os.homedir().toLowerCase()), false);
      assert.ok(logged[0].includes('<USER_HOME>'));
    }

    const warned = [];
    console.warn = (...args) => warned.push(args.join(' '));
    assert.doesNotThrow(() => {
      refreshLlmCacheFromLegacy({}, undefined, { proxyMode: 'custom', customProxyUrl: 'ftp://bad-proxy.example:21' }, path.join(tmpDir, 'thought.json'));
    });
    assert.equal(warned.length, 1);
    assert.match(warned[0], /^\[!\] network proxy sync skipped:/);
  } finally {
    console.warn = prevWarn;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('mascot-stage-open RPC rejects Borealis with theme_unsupported without mutating config or evaluating stage bundle', async () => {
  const tmpDir = makeTempDir('prism-mascot-stage-borealis-');
  try {
    const cfg = { ...cdp.DEFAULT_CONFIG, themeId: 'borealis', mascot: 'crab' };
    fs.writeFileSync(path.join(tmpDir, 'config.json'), JSON.stringify(cfg, null, 2) + '\n', 'utf8');
    let evalCount = 0;
    const res = await executePrismDockAction('mascot-stage-open', {}, {
      baseDir: tmpDir,
      configDir: tmpDir,
      getCdp: () => ({
        ...cdp,
        readConfig: () => ({ ...cfg }),
        buildMascotStageBundleExpression: () => { throw new Error('must not build stage bundle under borealis'); },
      }),
      entry: {
        session: {
          closed: false,
          async evaluate() { evalCount += 1; return { ok: true }; },
        },
      },
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'theme_unsupported');
    assert.equal(res.themeId, 'borealis');
    assert.equal(evalCount, 0);
    const after = JSON.parse(fs.readFileSync(path.join(tmpDir, 'config.json'), 'utf8'));
    assert.equal(after.mascot, 'crab', 'config.mascot must remain untouched');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
