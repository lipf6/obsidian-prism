import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ChannelServiceManager } from '../src/daemon/channel-services.mjs';
import { executePrismDockAction } from '../src/daemon/prism-dock-rpc.mjs';
import { RpcDispatcher } from '../src/daemon/rpc-dispatcher.mjs';
import { PRISM_DOCK_BINDING, SUGGESTER_BINDING, THOUGHT_BINDING } from '../src/daemon/constants.mjs';
import { withCrossProcessConfigLock } from '../src/daemon/llm-legacy-sync.mjs';
import { parseModels, requestModelsViaProxy, resolveConfiguredProxy } from '../src/daemon/llm-profiles-ops.mjs';
import { ThoughtTranslatorService } from '../vendor/thought-translator/translator-service.mjs';
import { createPromptSuggesterService } from '../vendor/prompt-suggester/suggester-service.mjs';

import {
  DEFAULT_LLM_PROFILES_FILENAME,
  LEGACY_THOUGHT_FILENAME,
  LEGACY_SUGGESTER_FILENAME,
  LlmProfilesService,
  createLlmProfilesService,
  maskApiKey,
  redactProfileSecrets,
  validateOutboundProfileUrl,
} from '../src/daemon/llm-profiles-service.mjs';
import { verifyOutboundUrlSafety } from '../src/security/net-guard.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const { PROTECTED_USER_PATHS, isProtectedUserPath } = require(path.join(ROOT, 'src', 'platform', 'install-manifest.cjs'));

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('legacy RPC saves refresh Dock state and a Dock save reloads both legacy services across config directories', async (t) => {
  const baseDir = mkTmp('prism-llm-rpc-');
  const legacyConfigDir = path.join(baseDir, 'legacy');
  fs.mkdirSync(legacyConfigDir);
  const thoughtService = new ThoughtTranslatorService({ configFile: path.join(legacyConfigDir, LEGACY_THOUGHT_FILENAME) });
  const suggesterService = createPromptSuggesterService({ configDir: legacyConfigDir, translatorService: thoughtService });
  const services = new ChannelServiceManager({ thoughtService, suggesterService });
  t.after(async () => { await services.disposeAll(); fs.rmSync(baseDir, { recursive: true, force: true }); });
  const evals = [];
  const entry = {
    mainFrameId: 'main', sidebarHostVerified: true, sidebarHostContextId: 1,
    contextFrames: new Map([[1, { frameId: 'main', isDefault: true, type: 'default' }]]),
    session: { send: async (_method, params) => { evals.push(params.expression); } },
  };
  const rpc = new RpcDispatcher({
    sessionRegistry: { sessions: new Map([[1, entry]]) },
    channelOrchestrator: { _rootDir: baseDir, isRunning: () => true, services,
      ensureThoughtService: () => services.ensureThoughtService(),
      ensureSuggesterService: () => services.ensureSuggesterService() },
  });
  rpc.legacyConfigDir = legacyConfigDir;
  const call = (name, action, payload = {}) => rpc.handleBindingCall(entry, {
    name, payload: JSON.stringify({ id: 1, action, payload, input: payload }), executionContextId: 1,
  });
  const profile = { id: 'legacy-test', baseUrl: 'https://example.com/v1', apiKey: 'test-key-secret', model: 'old-model' };
  await call(THOUGHT_BINDING, 'save-config', { profiles: [profile], activeProfileId: profile.id });
  await call(SUGGESTER_BINDING, 'save-config', { enabled: true, activeProfileId: profile.id });
  const state = await call(PRISM_DOCK_BINDING, 'llm-state');
  assert.equal(state.bindings.thought.profileId, profile.id);
  assert.equal(state.bindings.suggester.enabled, true);
  assert.equal(state.profiles[0].apiKey, 'tes****ret');
  assert.ok(evals.some((expr) => expr.includes('__agPrismDock.sync()')));
  const saved = await call(PRISM_DOCK_BINDING, 'llm-save-profile', { ...profile, model: 'new-model', apiKey: 'new-test-key' });
  assert.equal(saved.ok, true);
  assert.equal(thoughtService.loadStore().profiles[0].apiKey, 'new-test-key');
  assert.equal(thoughtService.loadStore().profiles[0].model, 'new-model');
  assert.equal(suggesterService.getConfigSync().activeProfileId, profile.id);
  const bindings = await call(PRISM_DOCK_BINDING, 'llm-save-bindings', { thought: { modelOverride: 'translation-only' } });
  assert.equal(bindings.ok, true);
  assert.equal(thoughtService.loadStore().profiles[0].model, 'translation-only');
  assert.equal((await suggesterService.getPublicState()).backend.model, 'new-model');
  assert.ok(evals.some((expr) => expr.includes('__prismThoughtUiHandle?.reloadConfig')));
  assert.ok(evals.every((expr) => !expr.includes('new-test-key') && !expr.includes('test-key-secret')));
});

test('首次加载无感迁移旧版 multi-profile thought + suggester 配置且绝不删除旧文件', () => {
  const dir = mkTmp('prism-llm-mig-multi-');
  try {
    const legacyThoughtPath = path.join(dir, LEGACY_THOUGHT_FILENAME);
    const legacySugPath = path.join(dir, LEGACY_SUGGESTER_FILENAME);
    const thoughtRaw = JSON.stringify(
      {
        version: 1,
        proxyMode: 'direct',
        activeProfileId: 'gem',
        profiles: [
          {
            id: 'openai',
            name: 'OpenAI Main',
            baseUrl: 'https://api.openai.com/v1',
            apiKey: 'sk-openai-legacy-secret-111111',
            model: 'gpt-4o-mini',
          },
          {
            id: 'gem',
            name: 'Gemini Cloud',
            baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
            apiKey: 'AIzaSyLegacyGeminiKey1234567890',
            model: 'gemini-2.5-flash',
          },
        ],
      },
      null,
      2
    );
    const sugRaw = JSON.stringify(
      {
        version: 1,
        enabled: true,
        activeProfileId: 'openai',
        modelsByProfile: {
          openai: 'gpt-4.1-nano',
        },
      },
      null,
      2
    );
    fs.writeFileSync(legacyThoughtPath, thoughtRaw, 'utf8');
    fs.writeFileSync(legacySugPath, sugRaw, 'utf8');

    const svc = createLlmProfilesService({ configDir: dir });
    const state = svc.getSanitizedState();

    // 1) 两个旧 profile 均正确迁移且推断协议/代理
    assert.equal(state.profiles.length, 2);
    const pOpenai = state.profiles.find((p) => p.id === 'openai');
    const pGem = state.profiles.find((p) => p.id === 'gem');
    assert.ok(pOpenai && pGem);
    assert.equal(pOpenai.protocol, 'openai-compat');
    assert.equal(pOpenai.defaultModel, 'gpt-4o-mini');
    assert.equal(pOpenai.useProxy, false);
    assert.equal(pOpenai.hasApiKey, true);
    assert.ok(pOpenai.apiKey.includes('****'));
    assert.equal(pOpenai.apiKey.includes('legacy-secret'), false);

    assert.equal(pGem.protocol, 'gemini');
    assert.equal(pGem.defaultModel, 'gemini-2.5-flash');
    assert.equal(pGem.hasApiKey, true);

    // 2) bindings 正确映射 thought 与 suggester
    assert.equal(state.bindings.thought.mode, 'llm');
    assert.equal(state.bindings.thought.profileId, 'gem');
    assert.equal(state.bindings.suggester.enabled, true);
    assert.equal(state.bindings.suggester.profileId, 'openai');
    assert.equal(state.bindings.suggester.modelOverride, 'gpt-4.1-nano');
    assert.equal(state.bindings.promptEnhancer.enabled, false);
    assert.deepEqual(pGem.usedBy, ['thought']);
    assert.deepEqual(pOpenai.usedBy, ['suggester']);

    // 3) 自动落盘新文件，且旧文件完好无损未删除
    const newPath = path.join(dir, DEFAULT_LLM_PROFILES_FILENAME);
    assert.equal(fs.existsSync(newPath), true);
    assert.equal(fs.readFileSync(legacyThoughtPath, 'utf8'), thoughtRaw);
    assert.equal(fs.readFileSync(legacySugPath, 'utf8'), sugRaw);

    // 4) 真实密文通过内部接口可读取
    assert.equal(svc.getProfileSecret('openai')?.apiKey, 'sk-openai-legacy-secret-111111');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('legacy LLM settings import changed files and mirror new profile credentials without dropping custom fields', () => {
  const dir = mkTmp('prism-llm-bidirectional-');
  try {
    const thoughtPath = path.join(dir, LEGACY_THOUGHT_FILENAME);
    const suggesterPath = path.join(dir, LEGACY_SUGGESTER_FILENAME);
    fs.writeFileSync(thoughtPath, JSON.stringify({
      mode: 'llm',
      activeProfileId: 'thought-main',
      customPrompt: 'retain this template',
      profiles: [{ id: 'thought-main', name: 'Thought', baseUrl: 'https://api.example.com/v1', apiKey: 'old-secret-key-111', model: 'old-model', customField: 'keep' }],
    }, null, 2));
    fs.writeFileSync(suggesterPath, JSON.stringify({
      enabled: true,
      activeProfileId: 'suggest-main',
      modelsByProfile: { 'suggest-main': 'suggest-old-model' },
      triggerRules: ['keep'],
      profiles: [{ id: 'suggest-main', baseUrl: 'https://api.example.net/v1', apiKey: 'suggest-secret-key-222', model: 'suggest-old-model' }],
    }, null, 2));

    let reloads = 0;
    const svc = createLlmProfilesService({ configDir: dir, onLegacyConfigSynced: () => { reloads += 1; } });
    const imported = svc.getSanitizedState();
    assert.equal(imported.profiles.length, 2);
    assert.equal(imported.bindings.thought.mode, 'llm');
    assert.equal(imported.bindings.suggester.enabled, true);
    assert.equal(imported.profiles.find((profile) => profile.id === 'thought-main').legacyOrigin, 'thought');
    assert.equal(imported.profiles.find((profile) => profile.id === 'suggest-main').legacyOrigin, 'suggester');
    assert.equal(imported.profiles.find((profile) => profile.id === 'thought-main').apiKey, 'old****111');
    assert.equal(fs.readFileSync(thoughtPath, 'utf8').includes('retain this template'), true);

    const saved = svc.saveProfile({
      id: 'thought-main', name: 'Thought', baseUrl: 'https://api.example.com/v1',
      apiKey: 'new-plain-key-333', defaultModel: 'new-model', protocol: 'openai-compat', timeoutMs: 9000, useProxy: false,
    });
    assert.equal(saved.ok, true);
    const thoughtRaw = JSON.parse(fs.readFileSync(thoughtPath, 'utf8'));
    assert.equal(thoughtRaw.customPrompt, 'retain this template');
    assert.equal(thoughtRaw.profiles[0].customField, 'keep');
    assert.equal(thoughtRaw.profiles[0].apiKey, 'new-plain-key-333');
    assert.equal(thoughtRaw.profiles[0].model, 'new-model');
    assert.equal(thoughtRaw.profiles[0].timeoutMs, 9000);
    assert.equal(thoughtRaw.profiles[0].useProxy, false);
    assert.equal(JSON.parse(fs.readFileSync(suggesterPath, 'utf8')).triggerRules[0], 'keep');
    assert.equal(svc.getSanitizedState().profiles.find((profile) => profile.id === 'thought-main').apiKey.includes('new-plain-key-333'), false);

    const future = Date.now() + 5000;
    const updated = JSON.parse(fs.readFileSync(thoughtPath, 'utf8'));
    updated.profiles[0].apiKey = 'changed-from-legacy-444';
    updated.profiles[0].model = 'external-model';
    fs.writeFileSync(thoughtPath, JSON.stringify(updated, null, 2));
    fs.utimesSync(thoughtPath, new Date(future), new Date(future));
    const refreshed = svc.getSanitizedState();
    assert.equal(refreshed.profiles.find((profile) => profile.id === 'thought-main').defaultModel, 'external-model');
    assert.equal(svc.getProfileSecret('thought-main').apiKey, 'changed-from-legacy-444');
    assert.ok(reloads >= 3);
    if (process.platform !== 'win32') assert.equal(fs.statSync(path.join(dir, DEFAULT_LLM_PROFILES_FILENAME)).mode & 0o777, 0o600);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('legacy profiles sharing an endpoint and ID preserve their separate credentials', (t) => {
  const dir = mkTmp('prism-llm-legacy-collision-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const raw = { id: 'default', baseUrl: 'https://example.com/v1', model: 'model' };
  fs.writeFileSync(path.join(dir, LEGACY_THOUGHT_FILENAME), JSON.stringify({ ...raw, apiKey: 'thought-key' }));
  const file = path.join(dir, LEGACY_SUGGESTER_FILENAME);
  fs.writeFileSync(file, JSON.stringify({ ...raw, apiKey: 'suggester-key', enabled: true }));
  const svc = createLlmProfilesService({ configDir: dir });
  const { thought, suggester } = svc.getSanitizedState().bindings;
  assert.notEqual(suggester.profileId, thought.profileId);
  fs.writeFileSync(file, JSON.stringify({ ...raw, apiKey: 'updated-suggester-key', enabled: true }));
  assert.equal(svc.resolveBinding('suggester').profile.apiKey, 'updated-suggester-key');
  assert.equal(svc.resolveBinding('thought').profile.apiKey, 'thought-key');
});

test('首次加载兼容单配置格式旧版 obsidian-prism-thought.json 无感迁移', () => {
  const dir = mkTmp('prism-llm-mig-single-');
  try {
    const legacyThoughtPath = path.join(dir, LEGACY_THOUGHT_FILENAME);
    fs.writeFileSync(
      legacyThoughtPath,
      JSON.stringify({
        name: 'Claude Direct',
        baseUrl: 'https://api.anthropic.com/v1',
        apiKey: 'sk-ant-single-secret-999999',
        model: 'claude-3-5-haiku-latest',
      }),
      'utf8'
    );

    const svc = new LlmProfilesService({ configDir: dir });
    const state = svc.getSanitizedState();
    assert.equal(state.profiles.length, 1);
    assert.equal(state.profiles[0].id, 'default');
    assert.equal(state.profiles[0].protocol, 'anthropic');
    assert.equal(state.profiles[0].defaultModel, 'claude-3-5-haiku-latest');
    assert.equal(state.bindings.thought.profileId, 'default');
    assert.equal(state.bindings.thought.mode, 'llm');
    assert.equal(fs.existsSync(legacyThoughtPath), true, '旧配置文件必须保留作为退路备份');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('0o600 原子写盘（无 .tmp 残留）与符号链接目录/文件严格拒绝', () => {
  const dir = mkTmp('prism-llm-atomic-');
  try {
    const cfgDir = path.join(dir, 'cfg');
    const svc = createLlmProfilesService({ configDir: cfgDir });
    const saved = svc.saveProfile({
      id: 'local-ollama',
      name: 'Local Ollama',
      protocol: 'openai-compat',
      baseUrl: 'http://127.0.0.1:11434/v1',
      apiKey: 'sk-local-test-123456',
      defaultModel: 'qwen2.5:7b',
      timeoutMs: 8000,
      useProxy: false,
    });
    assert.equal(saved.ok, true);

    const filePath = path.join(cfgDir, DEFAULT_LLM_PROFILES_FILENAME);
    assert.equal(fs.existsSync(filePath), true);
    const entries = fs.readdirSync(cfgDir);
    assert.equal(entries.some((n) => n.endsWith('.tmp')), false, '原子写后不得遗留 .tmp 临时文件');

    if (process.platform !== 'win32') {
      const mode = fs.statSync(filePath).mode & 0o777;
      assert.equal(mode, 0o600, `POSIX 权限必须为 0o600，实测 0o${mode.toString(8)}`);
    }

    // 符号链接防御测试：Windows 用目录 junction（无需管理员权限），POSIX 用文件 symlink
    const realTargetDir = path.join(dir, 'real-target');
    fs.mkdirSync(realTargetDir, { recursive: true });
    const linkDir = path.join(dir, 'link-dir');
    fs.symlinkSync(realTargetDir, linkDir, process.platform === 'win32' ? 'junction' : 'dir');

    const linkedSvc = createLlmProfilesService({ configDir: linkDir });
    assert.throws(
      () =>
        linkedSvc.saveProfile({
          id: 'evil',
          name: 'Evil',
          protocol: 'openai-compat',
          baseUrl: 'https://api.openai.com/v1',
          apiKey: 'sk-1234567890',
        }),
      /symbolic link/i
    );

    // 若环境支持文件 symlink，额外验证文件级 symlink 也被拒绝
    const realFile = path.join(dir, 'outside-secret.json');
    fs.writeFileSync(realFile, '{"profiles":[]}\n', 'utf8');
    const fileLinkPath = path.join(dir, 'linked-profiles.json');
    let createdFileLink = false;
    try {
      fs.symlinkSync(realFile, fileLinkPath, 'file');
      createdFileLink = true;
    } catch {}
    if (createdFileLink) {
      const fileLinkSvc = createLlmProfilesService({ filePath: fileLinkPath });
      assert.throws(() => fileLinkSvc.loadStore(), /symbolic link/i);
      assert.throws(
        () =>
          fileLinkSvc.saveProfile({
            id: 'p1',
            name: 'P1',
            protocol: 'openai-compat',
            baseUrl: 'https://api.openai.com/v1',
          }),
        /symbolic link/i
      );
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('apiKey 掩码展示、编辑保留原密文、显式 clearApiKey 与 clearAllApiKeys', () => {
  const dir = mkTmp('prism-llm-mask-');
  try {
    const svc = createLlmProfilesService({ configDir: dir });
    const secret1 = 'sk-proj-RealSecretKey987654321';
    const secret2 = 'shortkey';

    svc.saveProfile({
      id: 'p1',
      name: 'Primary',
      protocol: 'openai-compat',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: secret1,
      defaultModel: 'gpt-4o-mini',
    });
    svc.saveProfile({
      id: 'p2',
      name: 'Secondary',
      protocol: 'gemini',
      baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      apiKey: secret2,
      defaultModel: 'gemini-2.5-flash',
    });

    const s1 = svc.getSanitizedState();
    const p1 = s1.profiles.find((p) => p.id === 'p1');
    const p2 = s1.profiles.find((p) => p.id === 'p2');
    assert.equal(p1.hasApiKey, true);
    assert.equal(p1.apiKey, maskApiKey(secret1));
    assert.ok(p1.apiKey.includes('****'));
    assert.equal(p1.apiKey.includes('RealSecretKey'), false);
    assert.equal(p2.apiKey, '****');

    // 1) 编辑时传空串 apiKey -> 保留原密文
    svc.saveProfile({ id: 'p1', name: 'Primary Renamed', apiKey: '' });
    assert.equal(svc.getProfileSecret('p1')?.apiKey, secret1);

    // 2) 编辑时回传掩码值 -> 保留原密文
    svc.saveProfile({ id: 'p1', defaultModel: 'gpt-4.1-mini', apiKey: p1.apiKey });
    assert.equal(svc.getProfileSecret('p1')?.apiKey, secret1);

    // 3) 编辑时传自定义含 **** 掩码 -> 保留原密文
    svc.saveProfile({ id: 'p1', apiKey: 'sk-****keep' });
    assert.equal(svc.getProfileSecret('p1')?.apiKey, secret1);

    // 4) 编辑时传新真实密文 -> 正确更新
    const rotated = 'sk-proj-RotatedSecret555555';
    svc.saveProfile({ id: 'p1', apiKey: rotated });
    assert.equal(svc.getProfileSecret('p1')?.apiKey, rotated);

    // 5) 显式 clearApiKey: true -> 清空该项密文
    svc.saveProfile({ id: 'p1', clearApiKey: true });
    assert.equal(svc.getProfileSecret('p1')?.apiKey, '');
    assert.equal(svc.getSanitizedState().profiles.find((p) => p.id === 'p1')?.hasApiKey, false);

    // 6) clearAllApiKeys -> 清空全部密文
    svc.saveProfile({ id: 'p1', apiKey: rotated });
    const cleared = svc.clearAllApiKeys();
    assert.equal(cleared.ok, true);
    assert.equal(cleared.clearedCount, 2);
    assert.equal(svc.getProfileSecret('p1')?.apiKey, '');
    assert.equal(svc.getProfileSecret('p2')?.apiKey, '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('usedBy 引用追踪、saveBindings 完整性校验与 deleteProfile 自动安全暂停绑定', () => {
  const dir = mkTmp('prism-llm-refs-');
  try {
    const svc = createLlmProfilesService({ configDir: dir });
    svc.saveProfile({
      id: 'shared',
      name: 'Shared Provider',
      protocol: 'openai-compat',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-shared-1234567890',
      defaultModel: 'gpt-4o-mini',
    });
    svc.saveProfile({
      id: 'backup',
      name: 'Backup Provider',
      protocol: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: 'sk-ant-backup-1234567890',
      defaultModel: 'claude-3-5-haiku-latest',
    });

    // 引用不存在的 profileId 必须被拒绝
    const badBind = svc.saveBindings({ suggester: { enabled: true, profileId: 'missing-id' } });
    assert.equal(badBind.ok, false);

    // 同时绑定全部三个功能槽位
    const bound = svc.saveBindings({
      thought: { mode: 'llm', profileId: 'shared', modelOverride: 'gpt-4.1-mini' },
      suggester: { enabled: true, profileId: 'shared', modelOverride: 'gpt-4.1-nano' },
      promptEnhancer: { enabled: true, profileId: 'shared', modelOverride: '' },
    });
    assert.equal(bound.ok, true);

    const pShared = bound.state.profiles.find((p) => p.id === 'shared');
    const pBackup = bound.state.profiles.find((p) => p.id === 'backup');
    assert.deepEqual(pShared.usedBy, ['thought', 'suggester', 'promptEnhancer']);
    assert.deepEqual(pBackup.usedBy, []);

    const resolved = svc.resolveBinding('suggester');
    assert.equal(resolved?.effectiveModel, 'gpt-4.1-nano');
    assert.equal(resolved?.profile.apiKey, 'sk-shared-1234567890');

    // 删除被占用的 profile -> 存在可用备选渠道时按 Frecency 自动重绑至下一个可用启用渠道，不误暂停
    const del = svc.deleteProfile('shared');
    assert.equal(del.ok, true);
    assert.deepEqual(del.pausedBindings, []);
    assert.deepEqual(del.fallbackSummary?.rebound, {
      thought: 'backup',
      suggester: 'backup',
      promptEnhancer: 'backup',
    });
    assert.deepEqual(del.fallbackSummary?.degraded, {});
    assert.equal(del.state.bindings.thought.mode, 'llm');
    assert.equal(del.state.bindings.thought.profileId, 'backup');
    assert.equal(del.state.bindings.thought.modelOverride, '');
    assert.equal(del.state.bindings.suggester.enabled, true);
    assert.equal(del.state.bindings.suggester.profileId, 'backup');
    assert.equal(del.state.bindings.suggester.modelOverride, '');
    assert.equal(del.state.bindings.promptEnhancer.enabled, true);
    assert.equal(del.state.bindings.promptEnhancer.profileId, 'backup');
    assert.equal(del.state.bindings.promptEnhancer.modelOverride, '');

    // 无可用备选时删除最后可用 profile -> thought 退回 machine，suggester/promptEnhancer 进入 PAUSED_NEEDS_PROFILE
    const delLast = svc.deleteProfile('backup');
    assert.equal(delLast.ok, true);
    assert.deepEqual(delLast.pausedBindings, ['suggester', 'promptEnhancer']);
    assert.deepEqual(delLast.fallbackSummary?.rebound, {});
    assert.deepEqual(delLast.fallbackSummary?.degraded, {
      thought: 'machine',
      suggester: 'PAUSED_NEEDS_PROFILE',
      promptEnhancer: 'PAUSED_NEEDS_PROFILE',
    });
    assert.equal(delLast.state.bindings.thought.mode, 'machine');
    assert.equal(delLast.state.bindings.thought.profileId, '');
    assert.equal(delLast.state.bindings.thought.modelOverride, '');
    assert.equal(delLast.state.bindings.suggester.enabled, true);
    assert.equal(delLast.state.bindings.suggester.status, 'PAUSED_NEEDS_PROFILE');
    assert.equal(delLast.state.bindings.suggester.profileId, '');
    assert.equal(delLast.state.bindings.promptEnhancer.enabled, true);
    assert.equal(delLast.state.bindings.promptEnhancer.status, 'PAUSED_NEEDS_PROFILE');
    assert.equal(delLast.state.bindings.promptEnhancer.profileId, '');

    // 撤销后将 thought 设为 machine 模式再删除最后一个 profile：清空 profileId 但保持 machine 模式
    assert.equal(svc.undoDeleteProfile(delLast.undoToken).ok, true);
    svc.saveBindings({
      thought: { mode: 'machine', profileId: 'backup' },
      suggester: { enabled: false, profileId: '' },
      promptEnhancer: { enabled: false, profileId: '' },
    });
    const delBackup = svc.deleteProfile('backup');
    assert.equal(delBackup.ok, true);
    assert.deepEqual(delBackup.pausedBindings, []);
    assert.equal(delBackup.state.bindings.thought.mode, 'machine');
    assert.equal(delBackup.state.bindings.thought.profileId, '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('testProfile SSRF 拦截（放行 127.0.0.1 / 拦截 http://example.com 与 169.254.169.254）与错误/日志彻底脱敏', async () => {
  const dir = mkTmp('prism-llm-ssrf-');
  const logs = [];
  try {
    const svc = createLlmProfilesService({
      configDir: dir,
      logger: (line) => logs.push(line),
    });

    // 1) 放行显式本地回环 http://127.0.0.1
    let calledUrl = '';
    let calledHeaders = null;
    const okLocal = await svc.testProfile(
      {
        protocol: 'openai-compat',
        baseUrl: 'http://127.0.0.1:11434/v1',
        apiKey: 'sk-local-ollama-secret',
      },
      {
        fetchImpl: async (url, init) => {
          calledUrl = url;
          calledHeaders = init.headers;
          return { ok: true, status: 200, text: async () => '{"data":[]}' };
        },
      }
    );
    assert.equal(okLocal.ok, true);
    assert.equal(okLocal.status, 200);
    assert.equal(calledUrl, 'http://127.0.0.1:11434/v1/models');
    assert.equal(calledHeaders.Authorization, 'Bearer sk-local-ollama-secret');

    // 2) 拦截远端明文 http://example.com（绝不调用 fetchImpl）
    let fetchCalledOnBlocked = false;
    const blockedHttp = await svc.testProfile(
      {
        protocol: 'openai-compat',
        baseUrl: 'http://example.com/v1',
        apiKey: 'sk-remote-plain-http-key',
      },
      {
        fetchImpl: async () => {
          fetchCalledOnBlocked = true;
          return { ok: true, status: 200 };
        },
      }
    );
    assert.equal(blockedHttp.ok, false);
    assert.equal(blockedHttp.blocked, true);
    assert.match(blockedHttp.error, /HTTPS/i);
    assert.equal(fetchCalledOnBlocked, false);

    // 3) 拦截云元数据 http://169.254.169.254 与内网私有 IP https://10.0.0.5/v1
    for (const badUrl of [
      'http://169.254.169.254/latest/meta-data',
      'https://169.254.169.254/v1',
      'https://10.0.0.5/v1',
      'https://metadata.google.internal/v1',
    ]) {
      const res = await svc.testProfile(
        { protocol: 'openai-compat', baseUrl: badUrl },
        {
          fetchImpl: async () => {
            fetchCalledOnBlocked = true;
            return { ok: true, status: 200 };
          },
        }
      );
      assert.equal(res.ok, false, `Expected SSRF URL to be blocked: ${badUrl}`);
      assert.equal(res.blocked, true, `Expected blocked=true for ${badUrl}`);
    }
    assert.equal(fetchCalledOnBlocked, false);

    // 4) DNS Rebinding 拦截（远端域名解析为 127.0.0.1）
    const rebind = await svc.testProfile(
      { protocol: 'openai-compat', baseUrl: 'https://rebind.example/v1' },
      {
        dnsLookup: async () => [{ address: '127.0.0.1', family: 4 }],
        fetchImpl: async () => {
          fetchCalledOnBlocked = true;
          return { ok: true, status: 200 };
        },
      }
    );
    assert.equal(rebind.ok, false);
    assert.equal(rebind.blocked, true);
    assert.equal(fetchCalledOnBlocked, false);

    // 5) 3xx 重定向防绕过拦截
    const redir = await svc.testProfile(
      { protocol: 'openai-compat', baseUrl: 'https://api.openai.com/v1' },
      {
        dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
        fetchImpl: async () => ({ ok: false, status: 302 }),
      }
    );
    assert.equal(redir.ok, false);
    assert.equal(redir.blocked, true);

    // 6) 错误响应与抛异常彻底脱敏（涵盖 sk-*、AIza*、自定义密钥与 URL query key）
    const customSecret = 'custom-tok-verysecret9999';
    const openaiSecret = 'sk-leaktest-abcdef123456';
    const geminiSecret = 'AIzaSyLeakTestSecret1234567890';
    svc.saveProfile({
      id: 'cloud',
      name: 'Cloud',
      protocol: 'openai-compat',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: customSecret,
    });

    const errHttp = await svc.testProfile('cloud', {
      dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
      fetchImpl: async () => ({
        ok: false,
        status: 401,
        text: async () =>
          `Invalid token ${customSecret} / Bearer ${openaiSecret} / https://api.example.com?key=${geminiSecret}`,
      }),
    });
    assert.equal(errHttp.ok, false);
    assert.equal(errHttp.status, 401);
    for (const secret of [customSecret, openaiSecret, geminiSecret]) {
      assert.equal(errHttp.error.includes(secret), false, `Returned error leaked secret: ${secret}`);
    }

    const errThrow = await svc.testProfile(
      { protocol: 'gemini', baseUrl: 'https://generativelanguage.googleapis.com', apiKey: geminiSecret },
      {
        dnsLookup: async () => [{ address: '142.250.190.74', family: 4 }],
        fetchImpl: async () => {
          throw new Error(`connect ECONNREFUSED using key=${geminiSecret} and ${openaiSecret}`);
        },
      }
    );
    assert.equal(errThrow.ok, false);
    assert.equal(errThrow.error.includes(geminiSecret), false);
    assert.equal(errThrow.error.includes(openaiSecret), false);

    // 全部日志行同样绝不能泄漏明文密钥
    assert.ok(logs.length > 0);
    for (const line of logs) {
      for (const secret of [customSecret, openaiSecret, geminiSecret, 'sk-remote-plain-http-key']) {
        assert.equal(line.includes(secret), false, `Log line leaked secret ${secret}: ${line}`);
      }
    }

    // 辅助函数直测
    await assert.rejects(() => validateOutboundProfileUrl('http://example.com/v1'), /HTTPS/i);
    assert.equal(redactProfileSecrets(`err ${customSecret}`, [customSecret]).includes(customSecret), false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('PROTECTED_USER_PATHS 与 sensitive-path-rules.json 覆盖新配置资产且无重复', () => {
  assert.ok(PROTECTED_USER_PATHS.includes('llm-profiles.json'));
  assert.ok(PROTECTED_USER_PATHS.includes('dlc/'));
  assert.ok(PROTECTED_USER_PATHS.includes('backups/snapshots/'));

  assert.equal(isProtectedUserPath('llm-profiles.json'), true);
  assert.equal(isProtectedUserPath('LLM-PROFILES.JSON'), true);
  assert.equal(isProtectedUserPath('llm-profiles.json.example'), false);
  assert.equal(isProtectedUserPath('dlc/pack-a/manifest.json'), true);
  assert.equal(isProtectedUserPath('dlc-extra/file.json'), false);
  assert.equal(isProtectedUserPath('backups/snapshots/snap-1.json'), true);

  const rules = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'sidecars', 'daemon', 'sensitive-path-rules.json'), 'utf8')
  );
  assert.ok(rules.basenames.includes('obsidian-prism-thought.json'));
  assert.ok(rules.basenames.includes('llm-profiles.json'));
  assert.equal(new Set(rules.basenames).size, rules.basenames.length, 'basenames 不得含重复条目');
});

test('Profile probe uses the validated address and keeps Host/SNI', async () => {
  const tmpDir = mkTmp('ag-prism-p14-pin-');
  try {
    const svc = createLlmProfilesService({ configDir: tmpDir });
    let dnsCalls = 0;
    let capturedOpts = null;
    const pinnedRes = await svc.testProfile(
      { protocol: 'openai-compat', baseUrl: 'https://rebind.example/v1', apiKey: 'sk-pin-secret-123456' },
      {
        dnsLookup: async () => {
          dnsCalls += 1;
          return dnsCalls === 1 ? [{ address: '93.184.216.34', family: 4 }] : [{ address: '127.0.0.1', family: 4 }];
        },
        requestImpl: (reqOpts, onRes) => {
          capturedOpts = reqOpts;
          const req = new EventEmitter();
          req.destroy = () => {};
          req.end = () => {
            const res = new EventEmitter();
            res.statusCode = 200;
            res.resume = () => {};
            res.destroy = () => {};
            process.nextTick(() => onRes(res));
          };
          return req;
        },
      }
    );
    assert.equal(pinnedRes.ok, true);
    assert.equal(pinnedRes.status, 200);
    assert.equal(dnsCalls, 1);
    assert.ok(capturedOpts && typeof capturedOpts.lookup === 'function');
    assert.equal(capturedOpts.headers.Host, 'rebind.example');
    assert.equal(capturedOpts.servername, 'rebind.example');
    assert.equal(capturedOpts.agent, false);
    const singleLookup = await new Promise((resolve, reject) =>
      capturedOpts.lookup('rebind.example', {}, (err, addr, fam) => (err ? reject(err) : resolve({ addr, fam })))
    );
    assert.deepEqual(singleLookup, { addr: '93.184.216.34', fam: 4 });
    const allLookup = await new Promise((resolve, reject) =>
      capturedOpts.lookup('rebind.example', { all: true }, (err, list) => (err ? reject(err) : resolve(list)))
    );
    assert.deepEqual(allLookup, [{ address: '93.184.216.34', family: 4 }]);
    assert.equal(dnsCalls, 1);
    let reqCalledOnEmpty = false;
    const emptyRes = await svc.testProfile(
      { protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1' },
      {
        skipDnsLookup: true,
        requestImpl: () => {
          reqCalledOnEmpty = true;
          throw new Error('must_not_connect_without_pinned_ip');
        },
      }
    );
    assert.equal(emptyRes.ok, false);
    assert.equal(emptyRes.blocked, true);
    assert.equal(reqCalledOnEmpty, false);
    let receivedAuth = '';
    let receivedHost = '';
    const srv = http.createServer((req, res) => {
      receivedAuth = String(req.headers.authorization || '');
      receivedHost = String(req.headers.host || '');
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"data":[]}');
    });
    await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
    try {
      const { port } = srv.address();
      const liveRes = await svc.testProfile({
        protocol: 'openai-compat',
        baseUrl: `http://127.0.0.1:${port}/v1`,
        apiKey: 'sk-live-loopback-999',
      });
      assert.equal(liveRes.ok, true);
      assert.equal(liveRes.status, 200);
      assert.equal(receivedAuth, 'Bearer sk-live-loopback-999');
      assert.equal(receivedHost, `127.0.0.1:${port}`);
    } finally {
      await new Promise((resolve) => srv.close(resolve));
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Profile undo keeps one entry per profile and evicts the oldest entry at 24', (t) => {
  const baseDir = mkTmp('prism-llm-undo-');
  t.after(() => fs.rmSync(baseDir, { recursive: true, force: true }));
  const service = createLlmProfilesService({ configDir: baseDir });
  for (let i = 0; i < 25; i += 1) {
    assert.equal(service.saveProfile({ id: `profile-${i}`, baseUrl: 'https://example.com/v1', model: 'm' }).ok, true);
  }
  const disable = (id) => service.disableProfile(id, { readConfig: () => ({}) }).undoToken;
  const original = disable('profile-0');
  assert.ok(original);
  const duplicate = disable('profile-0');
  assert.ok(duplicate);
  assert.equal(service._profileUndo.has(original), false);
  assert.equal(service._profileUndo.size, 1);
  for (let i = 1; i < 25; i += 1) assert.ok(disable(`profile-${i}`));
  assert.equal(service._profileUndo.size, 24);
  assert.equal(service._profileUndo.has(duplicate), false);
});

test('A1: 旧面板删号切换与清空同步移除 Dock 凭据并安全降级绑定（损坏/ENOENT 不误删，升级自动回填 legacySyncedIds）', (t) => {
  const dir = mkTmp('prism-llm-a1-del-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const thoughtPath = path.join(dir, LEGACY_THOUGHT_FILENAME);
  const storePath = path.join(dir, DEFAULT_LLM_PROFILES_FILENAME);
  const bumpWrite = (file, data) => {
    const content = typeof data === 'string' ? data : JSON.stringify(data, null, 2);
    const prevMtime = fs.existsSync(file) ? fs.statSync(file).mtimeMs : Date.now();
    fs.writeFileSync(file, content, 'utf8');
    const nextTime = new Date(Math.max(Date.now(), prevMtime) + 2000);
    fs.utimesSync(file, nextTime, nextTime);
  };

  bumpWrite(thoughtPath, {
    mode: 'llm',
    activeProfileId: 'acct-a',
    profiles: [
      { id: 'acct-a', name: 'Account A', baseUrl: 'https://a.example.com/v1', apiKey: 'sk-secret-a-111', model: 'model-a' },
      { id: 'acct-b', name: 'Account B', baseUrl: 'https://b.example.com/v1', apiKey: 'sk-secret-b-222', model: 'model-b' },
    ],
  });
  const svc = createLlmProfilesService({ configDir: dir });
  assert.equal(svc.loadStore().profiles.length, 2);
  assert.equal(svc.saveBindings({
    suggester: { enabled: true, profileId: 'acct-a' },
    promptEnhancer: { enabled: true, profileId: 'acct-a' },
  }).ok, true);

  // 1) 模拟旧文件已升级自无 legacySyncedIds 的旧版 store：先擦除 legacySyncedIds 后 reload，应能按 legacyOrigin 回填
  const rawStore = JSON.parse(fs.readFileSync(storePath, 'utf8'));
  delete rawStore.legacySyncedIds;
  fs.writeFileSync(storePath, JSON.stringify(rawStore, null, 2), 'utf8');
  const upgraded = svc.reload();
  assert.deepEqual(upgraded.legacySyncedIds.thought.sort(), ['acct-a', 'acct-b']);

  // 2) 旧 Thought 删除 acct-a 并切换到 acct-b -> Dock loadStore() 移除 acct-a 凭据且无法再绑定 acct-a
  bumpWrite(thoughtPath, {
    mode: 'llm',
    activeProfileId: 'acct-b',
    profiles: [
      { id: 'acct-b', name: 'Account B', baseUrl: 'https://b.example.com/v1', apiKey: 'sk-secret-b-222', model: 'model-b' },
    ],
  });
  const afterSwitch = svc.loadStore();
  assert.deepEqual(afterSwitch.profiles.map((p) => p.id), ['acct-b']);
  assert.equal(svc.getProfileSecret('acct-a'), null);
  assert.equal(afterSwitch.bindings.thought.profileId, 'acct-b');
  assert.equal(afterSwitch.bindings.suggester.profileId, 'acct-b');
  assert.equal(afterSwitch.bindings.promptEnhancer.profileId, 'acct-b');
  assert.deepEqual(afterSwitch.legacySyncedIds.thought, ['acct-b']);
  const rebindMissing = svc.saveBindings({ thought: { mode: 'llm', profileId: 'acct-a' } });
  assert.equal(rebindMissing.ok, false);
  assert.equal(svc.saveBindings({ thought: { mode: 'llm', profileId: 'acct-b' } }).ok, true);
  assert.equal(JSON.parse(fs.readFileSync(thoughtPath, 'utf8')).profiles.some((p) => p.id === 'acct-a'), false);

  // 3) JSON 损坏或 ENOENT 时绝不误删旧同步账号
  bumpWrite(thoughtPath, '{broken json');
  assert.equal(svc.loadStore().profiles.length, 1);
  fs.unlinkSync(thoughtPath);
  assert.equal(svc.loadStore().profiles.length, 1);

  // 4) 旧文件存在且用户主动删空 profiles: [] 且无 baseUrl -> 清理独占档案并按规约降级全部绑定
  bumpWrite(thoughtPath, { mode: 'llm', activeProfileId: '', profiles: [] });
  const emptied = svc.loadStore();
  assert.equal(emptied.profiles.length, 0);
  assert.deepEqual(emptied.legacySyncedIds.thought, []);
  assert.deepEqual(emptied.bindings.thought, { mode: 'machine', profileId: '', modelOverride: '' });
  assert.deepEqual(emptied.bindings.suggester, { enabled: false, profileId: '', modelOverride: '', status: 'PAUSED_NEEDS_PROFILE' });
  assert.deepEqual(emptied.bindings.promptEnhancer, { enabled: false, profileId: '', modelOverride: '', status: 'PAUSED_NEEDS_PROFILE' });
});

test('A2: 禁用与删除唯一启用 Thought 档案在 writeConfig 抛错时逐字节精准回滚并还原内存与扩展字段', (t) => {
  for (const op of ['disableProfile', 'deleteProfile']) {
    const dir = mkTmp(`prism-llm-a2-${op}-`);
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const thoughtPath = path.join(dir, LEGACY_THOUGHT_FILENAME);
    const sugPath = path.join(dir, LEGACY_SUGGESTER_FILENAME);
    const storePath = path.join(dir, DEFAULT_LLM_PROFILES_FILENAME);
    const cfgPath = path.join(dir, 'config.json');

    const initialThoughtText = JSON.stringify({
      mode: 'llm',
      activeProfileId: 'only-one',
      customBanner: { keep: true, note: 'retain-exact-fields' },
      profiles: [
        { id: 'only-one', name: 'Only One', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-only-secret-111', model: 'm1', customRowTag: 'vip-ext' },
      ],
    }, null, 4); // 故意使用 4 空格缩进且无末尾换行，校验字节级原样回滚
    const initialSugText = JSON.stringify({ enabled: true, activeProfileId: 'only-one', customRule: 'keep-sug' }, null, 2);
    fs.writeFileSync(thoughtPath, initialThoughtText, 'utf8');
    fs.writeFileSync(sugPath, initialSugText, 'utf8');
    fs.writeFileSync(cfgPath, JSON.stringify({ thoughtTranslate: 'ai' }), 'utf8');

    const svc = createLlmProfilesService({ configDir: dir });
    const beforeStoreObj = structuredClone(svc.loadStore());
    const beforeStoreText = fs.readFileSync(storePath, 'utf8');

    const res = svc[op]('only-one', {
      getConfig: () => JSON.parse(fs.readFileSync(cfgPath, 'utf8')),
      writeConfig: () => { throw new Error('simulated_write_config_failure'); },
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'config_write_failed');
    assert.equal(fs.readFileSync(thoughtPath, 'utf8'), initialThoughtText);
    assert.equal(fs.readFileSync(sugPath, 'utf8'), initialSugText);
    assert.equal(fs.readFileSync(storePath, 'utf8'), beforeStoreText);
    assert.deepEqual(svc._store, beforeStoreObj);
    assert.equal(svc.resolveBinding('thought')?.profile.id, 'only-one');

    // 回滚后修订状态与磁盘仍保持同步，后续正常提交应可直接成功
    const okAfter = svc[op]('only-one');
    assert.equal(okAfter.ok, true);
    assert.equal(JSON.parse(fs.readFileSync(cfgPath, 'utf8')).thoughtTranslate, 'machine');
  }
});

test('A2: 写入前与回滚期并发修订漂移均拒绝静默覆写外部变更且不泄露密钥', (t) => {
  const dir = mkTmp('prism-llm-a2-cas-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const thoughtPath = path.join(dir, LEGACY_THOUGHT_FILENAME);
  const storePath = path.join(dir, DEFAULT_LLM_PROFILES_FILENAME);
  const logs = [];
  const secret = 'sk-cas-secret-999888';

  fs.writeFileSync(thoughtPath, JSON.stringify({
    mode: 'llm',
    activeProfileId: 'p1',
    profiles: [{ id: 'p1', name: 'P1', baseUrl: 'https://api.example.com/v1', apiKey: secret, model: 'm1', tag: 'AAA' }],
  }, null, 2), 'utf8');

  const svc = createLlmProfilesService({ configDir: dir, logger: (line) => logs.push(line) });
  const beforeStore = structuredClone(svc.loadStore());
  const beforeStoreText = fs.readFileSync(storePath, 'utf8');

  // 1) 写入前并发漂移：getConfig 阶段外部修改旧文件 -> 拒绝覆盖并返回 config_write_conflict
  const externalBeforeWrite = JSON.stringify({
    mode: 'llm',
    activeProfileId: 'p1',
    profiles: [{ id: 'p1', name: 'P1', baseUrl: 'https://api.example.com/v1', apiKey: secret, model: 'm1', tag: 'EXT' }],
  }, null, 2);
  const driftRes = svc.disableProfile('p1', {
    getConfig: () => {
      fs.writeFileSync(thoughtPath, externalBeforeWrite, 'utf8');
      return { thoughtTranslate: 'ai' };
    },
    writeConfig: () => { throw new Error('must_not_reach_writeConfig'); },
  });
  assert.equal(driftRes.ok, false);
  assert.equal(driftRes.code, 'config_write_conflict');
  assert.equal(fs.readFileSync(thoughtPath, 'utf8'), externalBeforeWrite);
  assert.equal(fs.readFileSync(storePath, 'utf8'), beforeStoreText);
  assert.deepEqual(svc._store, beforeStore);

  // 重载同步后，再测 2) 回滚期并发漂移：writeConfig 期间外部覆写旧文件后抛错 -> 不覆盖外部新修订，仅还原未冲突的 llm-profiles.json
  svc.reload();
  const syncedStoreText = fs.readFileSync(storePath, 'utf8');
  const syncedStore = structuredClone(svc._store);
  const externalMidRollback = JSON.stringify({
    mode: 'llm',
    activeProfileId: 'p1',
    profiles: [{ id: 'p1', name: 'P1', baseUrl: 'https://api.example.com/v1', apiKey: secret, model: 'm1', tag: 'NEW' }],
  }, null, 2);
  const midRes = svc.disableProfile('p1', {
    getConfig: () => ({ thoughtTranslate: 'ai' }),
    writeConfig: () => {
      fs.writeFileSync(thoughtPath, externalMidRollback, 'utf8');
      throw new Error('cfg_write_boom');
    },
  });
  assert.equal(midRes.ok, false);
  assert.equal(midRes.code, 'config_write_conflict');
  assert.equal(fs.readFileSync(thoughtPath, 'utf8'), externalMidRollback);
  assert.equal(fs.readFileSync(storePath, 'utf8'), syncedStoreText);
  assert.deepEqual(svc._store, syncedStore);
  assert.ok(logs.some((line) => line.includes('rollback-conflict')));
  assert.equal(logs.some((line) => line.includes(secret)), false);
  assert.equal(JSON.stringify(midRes).includes(secret), false);

  // 3) llm-profiles.json 本身发生写入前漂移 -> 同样拒绝静默覆写
  svc.reload();
  const extStoreText = JSON.stringify({ ...svc._store, lastLegacySyncAt: 999999 }, null, 2) + '\n';
  const storeDrift = svc.saveBindings({ thought: { mode: 'machine' } }, {
    getConfig: () => {
      fs.writeFileSync(storePath, extStoreText, 'utf8');
      return { thoughtTranslate: 'ai' };
    },
    writeConfig: () => {},
  });
  assert.equal(storeDrift.ok, false);
  assert.equal(storeDrift.code, 'config_write_conflict');
  assert.equal(fs.readFileSync(storePath, 'utf8'), extStoreText);
});

function createSelfSignedTlsPair(dnsName = 'api.openai.com') {
  const derLen = (len) => {
    if (len < 0x80) return Buffer.from([len]);
    const bytes = [];
    for (let n = len; n > 0; n >>= 8) bytes.unshift(n & 0xff);
    return Buffer.from([0x80 | bytes.length, ...bytes]);
  };
  const derTag = (tag, content) => {
    const body = Buffer.isBuffer(content) ? content : Buffer.concat(content);
    return Buffer.concat([Buffer.from([tag]), derLen(body.length), body]);
  };
  const derSeq = (...items) => derTag(0x30, items);
  const derSet = (...items) => derTag(0x31, items);
  const derInt = (val) => {
    const b = Buffer.isBuffer(val) ? val : Buffer.from([val]);
    return derTag(0x02, b[0] & 0x80 ? Buffer.concat([Buffer.from([0]), b]) : b);
  };
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const spki = publicKey.export({ type: 'spki', format: 'der' });
  const algId = derSeq(derTag(0x06, Buffer.from([0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x0b])), Buffer.from([0x05, 0x00]));
  const name = derSeq(derSet(derSeq(derTag(0x06, Buffer.from([0x55, 0x04, 0x03])), derTag(0x0c, Buffer.from('PrismLlmTestCA', 'utf8')))));
  const validity = derSeq(derTag(0x17, Buffer.from('240101000000Z', 'ascii')), derTag(0x17, Buffer.from('350101000000Z', 'ascii')));
  const exts = derTag(0xa3, derSeq(
    derSeq(derTag(0x06, Buffer.from([0x55, 0x1d, 0x11])), derTag(0x04, derSeq(derTag(0x82, Buffer.from(dnsName, 'ascii')))))
  ));
  // Serial must be a minimally-encoded positive DER INTEGER: masking the top bit can leave a leading
  // 0x00 followed by a byte with its high bit clear, which OpenSSL rejects as ERR_OSSL_ASN1_ILLEGAL_PADDING
  let serialBytes = crypto.randomBytes(8);
  serialBytes[0] &= 0x7f;
  while (serialBytes.length > 1 && serialBytes[0] === 0) serialBytes = serialBytes.subarray(1);
  const tbs = derSeq(derTag(0xa0, derInt(2)), derInt(serialBytes), algId, name, validity, name, spki, exts);
  const derCert = derSeq(tbs, algId, derTag(0x03, Buffer.concat([Buffer.from([0]), crypto.sign('sha256', tbs, privateKey)])));
  const b64 = derCert.toString('base64').match(/.{1,64}/g).join('\n');
  return { cert: `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`, key: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
}

test('Task B2: testProfile succeeds via proxy when local DNS fails while skipDnsLookup without proxy remains blocked', async (t) => {
  const dir = mkTmp('prism-llm-proxy-nodns-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const tlsPair = createSelfSignedTlsPair('api.openai.com');
  const originServer = https.createServer({ key: tlsPair.key, cert: tlsPair.cert }, (req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: [{ id: 'gpt-proxy-model' }] }));
  });
  await new Promise((r) => originServer.listen(0, '127.0.0.1', r));
  const originAddr = originServer.address();
  t.after(() => new Promise((r) => { try { originServer.closeAllConnections?.(); } catch {} originServer.close(r); }));

  const expectedAuth = `Basic ${Buffer.from('puser:pSecret#99', 'utf8').toString('base64')}`;
  const connectTargets = [];
  const activeSockets = new Set();
  const proxyServer = http.createServer((_req, res) => { res.writeHead(405); res.end(); });
  proxyServer.on('connect', (req, clientSocket, head) => {
    activeSockets.add(clientSocket);
    clientSocket.once('close', () => activeSockets.delete(clientSocket));
    connectTargets.push(req.url);
    if (req.headers['proxy-authorization'] !== expectedAuth) {
      clientSocket.end('HTTP/1.1 407 Proxy Authentication Required\r\n\r\n');
      return;
    }
    const upstream = net.connect(originAddr.port, '127.0.0.1', () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head?.length) upstream.write(head);
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
    activeSockets.add(upstream);
    upstream.once('close', () => { activeSockets.delete(upstream); if (!clientSocket.destroyed) clientSocket.destroy(); });
    clientSocket.once('close', () => { if (!upstream.destroyed) upstream.destroy(); });
    upstream.on('error', () => clientSocket.destroy());
    clientSocket.on('error', () => upstream.destroy());
  });
  await new Promise((r) => proxyServer.listen(0, '127.0.0.1', r));
  const proxyAddr = proxyServer.address();
  t.after(async () => {
    for (const s of activeSockets) try { s.destroy(); } catch {}
    await new Promise((r) => { try { proxyServer.closeAllConnections?.(); } catch {} proxyServer.close(r); });
  });

  // Configure Ch5 custom proxy in obsidian-prism-thought.json
  fs.writeFileSync(path.join(dir, LEGACY_THOUGHT_FILENAME), JSON.stringify({
    proxyMode: 'custom',
    customProxyUrl: `http://puser:pSecret%2399@127.0.0.1:${proxyAddr.port}`,
  }), 'utf8');

  const failingDns = async () => { throw Object.assign(new Error('ENOTFOUND api.openai.com'), { code: 'ENOTFOUND' }); };
  const svc = createLlmProfilesService({ configDir: dir, dnsLookup: failingDns });

  // 1) Configured proxy + local DNS fails (ENOTFOUND) -> resolves proxy from thought.json & fetches models via CONNECT tunnel
  const okRes = await svc.fetchModels(
    { protocol: 'openai-compat', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-test-proxy-key', useProxy: true },
    { env: {}, platform: 'linux', tlsOptions: { ca: tlsPair.cert } }
  );
  assert.equal(okRes.ok, true, okRes.error);
  assert.deepEqual(okRes.models, ['gpt-proxy-model']);
  assert.deepEqual(connectTargets, ['api.openai.com:443']);

  // 2) SSRF URLs and DNS rebinding remain blocked even when proxy is configured
  const ssrfRes = await svc.testProfile(
    { protocol: 'openai-compat', baseUrl: 'https://metadata.google.internal/v1', useProxy: true },
    { env: {}, platform: 'linux' }
  );
  assert.equal(ssrfRes.ok, false);
  assert.equal(ssrfRes.blocked, true);

  // 3) No proxy (useProxy: false or direct env) + skipDnsLookup STILL fails closed with blocked: true
  const noProxyBlocked = await svc.testProfile(
    { protocol: 'openai-compat', baseUrl: 'https://api.openai.com/v1', useProxy: false },
    { skipDnsLookup: true, env: {}, platform: 'linux' }
  );
  assert.equal(noProxyBlocked.ok, false);
  assert.equal(noProxyBlocked.blocked, true);

  // 4) Proxy failure wraps with code='proxy_error' and redacts proxy password
  const badRes = await svc.testProfile(
    { protocol: 'openai-compat', baseUrl: 'https://api.openai.com/v1', useProxy: true },
    {
      env: { HTTPS_PROXY: `http://puser:WrongSecret99@127.0.0.1:${proxyAddr.port}` },
      platform: 'linux',
      tlsOptions: { ca: tlsPair.cert },
    }
  );
  assert.equal(badRes.ok, false);
  assert.equal(badRes.code, 'proxy_error');
  assert.equal(badRes.error.includes('WrongSecret99'), false);

  // 5) Direct helper resolveConfiguredProxy & requestModelsViaProxy sanity check
  const resolvedProxy = await resolveConfiguredProxy('https://api.openai.com/v1', { configDir: dir, env: {}, platform: 'linux' });
  assert.equal(resolvedProxy?.port, proxyAddr.port);
  await assert.rejects(
    () => requestModelsViaProxy('https://api.openai.com/v1/models', { method: 'GET' }, '', {
      env: { HTTPS_PROXY: `http://puser:WrongSecret99@127.0.0.1:${proxyAddr.port}` },
      tlsOptions: { ca: tlsPair.cert },
    }),
    (err) => err?.code === 'proxy_error' && !err.message.includes('WrongSecret99')
  );
});

test('Task B3: withCrossProcessConfigLock enforces wx mutual exclusion, reentrancy, nonce safety, stale recovery, and symlink refusal', async (t) => {
  const dir = mkTmp('prism-llm-lock-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const target = path.join(dir, 'llm-profiles.json');
  const lockFile = `${target}.lock`;

  // 1) Reentrant calls inside fn() do not self-deadlock and release lock only on outermost exit
  const reentrantVal = withCrossProcessConfigLock(target, () => {
    assert.equal(fs.existsSync(lockFile), true);
    return withCrossProcessConfigLock(target, () => {
      assert.equal(fs.existsSync(lockFile), true);
      return 'ok-reentrant';
    });
  });
  assert.equal(reentrantVal, 'ok-reentrant');
  assert.equal(fs.existsSync(lockFile), false);

  // 2) Active lock held by live PID causes timeout with code='config_write_conflict'
  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, nonce: 'other-nonce', acquiredAt: Date.now() }), 'utf8');
  assert.throws(
    () => withCrossProcessConfigLock(target, () => 'never', { lockTimeoutMs: 60, staleTtlMs: 10_000 }),
    (err) => err?.code === 'config_write_conflict'
  );
  fs.unlinkSync(lockFile);

  // 3) Stale lock cleanup: dead PID (>100ms old) and corrupt old lock are reclaimed; live PID is NEVER stolen on staleTtlMs alone
  fs.writeFileSync(lockFile, JSON.stringify({ pid: 999999991, nonce: 'dead-pid', acquiredAt: Date.now() }), 'utf8');
  const back200 = new Date(Date.now() - 250);
  fs.utimesSync(lockFile, back200, back200);
  assert.equal(withCrossProcessConfigLock(target, () => 'cleaned-dead-pid', { lockTimeoutMs: 200 }), 'cleaned-dead-pid');
  assert.equal(fs.existsSync(lockFile), false);

  fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, nonce: 'live-old-ts', acquiredAt: Date.now() - 5000 }), 'utf8');
  assert.throws(
    () => withCrossProcessConfigLock(target, () => 'never-steal-live', { lockTimeoutMs: 60, staleTtlMs: 500 }),
    (err) => err?.code === 'config_write_conflict'
  );
  assert.equal(fs.existsSync(lockFile), true);
  assert.equal(JSON.parse(fs.readFileSync(lockFile, 'utf8')).nonce, 'live-old-ts');
  fs.unlinkSync(lockFile);

  fs.writeFileSync(lockFile, '{corrupt', 'utf8');
  const back2s = new Date(Date.now() - 2000);
  fs.utimesSync(lockFile, back2s, back2s);
  assert.equal(withCrossProcessConfigLock(target, () => 'cleaned-corrupt', { lockTimeoutMs: 200, staleTtlMs: 500 }), 'cleaned-corrupt');
  assert.equal(fs.existsSync(lockFile), false);

  // 4) Nonce guard in finally never unlinks another owner's lock
  withCrossProcessConfigLock(target, () => {
    fs.writeFileSync(lockFile, JSON.stringify({ pid: process.pid, nonce: 'newer-owner', acquiredAt: Date.now() }), 'utf8');
  });
  assert.equal(fs.existsSync(lockFile), true);
  assert.equal(JSON.parse(fs.readFileSync(lockFile, 'utf8')).nonce, 'newer-owner');
  fs.unlinkSync(lockFile);

  // 5) Symlink lock target (or symlink dir) is rejected without deleting symlink
  const realOther = path.join(dir, 'outside.txt');
  fs.writeFileSync(realOther, 'keep-me', 'utf8');
  let symLockCreated = false;
  try { fs.symlinkSync(realOther, lockFile, 'file'); symLockCreated = true; } catch {}
  if (symLockCreated) {
    assert.throws(() => withCrossProcessConfigLock(target, () => 'never', { lockTimeoutMs: 50 }), /symbolic link/i);
    assert.equal(fs.lstatSync(lockFile).isSymbolicLink(), true);
    fs.unlinkSync(lockFile);
  }

  // 6) True cross-process contention: two child processes increment shared counter safely under lock
  const counterFile = path.join(dir, 'counter.json');
  fs.writeFileSync(counterFile, JSON.stringify({ count: 0 }), 'utf8');
  const syncModUrl = pathToFileURL(path.join(ROOT, 'src', 'daemon', 'llm-legacy-sync.mjs')).href;
  const workerScript = [
    `import fs from 'node:fs';`,
    `import { withCrossProcessConfigLock } from ${JSON.stringify(syncModUrl)};`,
    `const target = process.argv[1];`,
    `for (let i = 0; i < 8; i++) {`,
    `  withCrossProcessConfigLock(target, () => {`,
    `    const data = JSON.parse(fs.readFileSync(target, 'utf8'));`,
    `    data.count += 1;`,
    `    fs.writeFileSync(target, JSON.stringify(data), 'utf8');`,
    `  }, { lockTimeoutMs: 4000 });`,
    `}`,
  ].join('\n');
  const runChild = () => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--input-type=module', '-e', workerScript, counterFile], { stdio: 'pipe', windowsHide: true });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`child exit ${code}: ${stderr}`))));
  });
  await Promise.all([runChild(), runChild()]);
  assert.equal(JSON.parse(fs.readFileSync(counterFile, 'utf8')).count, 16);

  // 7) Carbon P1-2 regression: recoverLock EEXIST & Windows EPERM/EBUSY contention MUST respect lockTimeoutMs with backoff (0 busy-spin)
  const recoverTarget = path.join(dir, 'recover-race.json');
  const recoverLockFile = `${recoverTarget}.lock`;
  const recoverGuardFile = `${recoverLockFile}.recover`;
  fs.writeFileSync(recoverLockFile, JSON.stringify({ pid: 999999991, nonce: 'stale-dead-pid', acquiredAt: Date.now() - 500 }), 'utf8');
  const stalePast = new Date(Date.now() - 300);
  fs.utimesSync(recoverLockFile, stalePast, stalePast);
  fs.writeFileSync(recoverGuardFile, JSON.stringify({ pid: process.pid, nonce: 'active-recoverer', at: Date.now() }), 'utf8');

  const origOpenSync = fs.openSync;
  let recoverOpenCount = 0;
  fs.openSync = function spyOpenSync(p, flags, mode) {
    if (String(p) === recoverGuardFile && flags === 'wx') recoverOpenCount += 1;
    return origOpenSync.call(fs, p, flags, mode);
  };
  try {
    const t0 = Date.now();
    assert.throws(
      () => withCrossProcessConfigLock(recoverTarget, () => 'never', { lockTimeoutMs: 180, staleTtlMs: 100 }),
      (err) => err?.code === 'config_write_conflict'
    );
    const elapsed = Date.now() - t0;
    assert.ok(elapsed >= 120 && elapsed < 1500, `recoverLock EEXIST timeout elapsed out of range: ${elapsed}ms`);
    assert.ok(recoverOpenCount >= 2 && recoverOpenCount <= 25, `recoverLock EEXIST must backoff without 0ms CPU spin (saw ${recoverOpenCount} opens)`);
  } finally {
    fs.openSync = origOpenSync;
  }
  fs.unlinkSync(recoverGuardFile);

  // Simulated Windows EPERM on recoverLock also falls through to deadline + backoff instead of spinning
  if (process.platform === 'win32') {
    let epermCount = 0;
    fs.openSync = function spyWinRaceOpenSync(p, flags, mode) {
      if (String(p) === recoverGuardFile && flags === 'wx') {
        epermCount += 1;
        throw Object.assign(new Error('EPERM: simulated NTFS DELETE_PENDING'), { code: 'EPERM' });
      }
      return origOpenSync.call(fs, p, flags, mode);
    };
    try {
      const t0 = Date.now();
      assert.throws(
        () => withCrossProcessConfigLock(recoverTarget, () => 'never', { lockTimeoutMs: 70, staleTtlMs: 100 }),
        (err) => err?.code === 'config_write_conflict'
      );
      const elapsed = Date.now() - t0;
      assert.ok(elapsed >= 55 && elapsed < 1000, `recoverLock EPERM timeout elapsed out of range: ${elapsed}ms`);
      assert.ok(epermCount >= 2 && epermCount <= 12, `recoverLock EPERM must backoff without 0ms CPU spin (saw ${epermCount} opens)`);
    } finally {
      fs.openSync = origOpenSync;
    }

    // Transient EPERM on primary lockFile wx open still recovers cleanly on next attempt
    const transientTarget = path.join(dir, 'transient-eperm.json');
    const transientLock = `${transientTarget}.lock`;
    let firstEperm = true;
    fs.openSync = function spyTransientOpenSync(p, flags, mode) {
      if (String(p) === transientLock && flags === 'wx' && firstEperm) {
        firstEperm = false;
        throw Object.assign(new Error('EPERM: transient DELETE_PENDING'), { code: 'EPERM' });
      }
      return origOpenSync.call(fs, p, flags, mode);
    };
    try {
      assert.equal(withCrossProcessConfigLock(transientTarget, () => 'recovered-win-race', { lockTimeoutMs: 200 }), 'recovered-win-race');
    } finally {
      fs.openSync = origOpenSync;
    }
    assert.equal(fs.existsSync(transientLock), false);
  }
  try { fs.unlinkSync(recoverLockFile); } catch {}
});

test('P1-3 & P1-4: module-disable AI clearApiKeys succeeds without CAS rollback, and loadStore cache refreshes external master writes before legacy sync', async (t) => {
  const dir = mkTmp('prism-llm-p1-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // P1-3: real LlmProfilesService already loaded in memory + module-disable clearApiKeys:true clears keys irreversibly
  fs.writeFileSync(path.join(dir, 'config.json'), JSON.stringify({ thoughtTranslate: 'ai', omniModule: 'on' }), 'utf8');
  fs.writeFileSync(path.join(dir, LEGACY_THOUGHT_FILENAME), JSON.stringify({
    enabled: true, protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-legacy-wipe', model: 'gpt-4o',
  }), 'utf8');
  const svc = createLlmProfilesService({ configDir: dir });
  const initialState = svc.getSanitizedState();
  assert.equal(initialState.profiles.length, 1);
  assert.equal(initialState.profiles[0].hasApiKey, true);

  const disRes = await executePrismDockAction('module-disable', { id: 'ai', clearApiKeys: true }, { baseDir: dir, llmProfilesService: svc });
  assert.equal(disRes.ok, true);
  assert.equal(disRes.apiKeysCleared, true);
  const llmDisk = JSON.parse(fs.readFileSync(path.join(dir, DEFAULT_LLM_PROFILES_FILENAME), 'utf8'));
  const legDisk = JSON.parse(fs.readFileSync(path.join(dir, LEGACY_THOUGHT_FILENAME), 'utf8'));
  assert.equal(llmDisk.profiles[0].apiKey, '');
  assert.equal(legDisk.apiKey, '');
  assert.equal(svc.getSanitizedState().profiles[0].hasApiKey, false);

  // P1-4: Instance A holds cached store; Instance B writes a new profile to llm-profiles.json; legacy changes -> A reloads disk master first
  const dirB = mkTmp('prism-llm-p14-');
  t.after(() => fs.rmSync(dirB, { recursive: true, force: true }));
  const svcA = createLlmProfilesService({ configDir: dirB });
  const svcB = createLlmProfilesService({ configDir: dirB });
  const saveA = svcA.saveProfile({ id: 'p-first', name: 'First', protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-first-secret-1111', defaultModel: 'm1' });
  assert.equal(saveA.ok, true);
  assert.equal(svcB.getSanitizedState().profiles.length, 1);
  const saveB = svcB.saveProfile({ id: 'p-second', name: 'Second', protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-second-secret-2222', defaultModel: 'm2' });
  assert.equal(saveB.ok, true);
  fs.writeFileSync(path.join(dirB, LEGACY_THOUGHT_FILENAME), JSON.stringify({
    enabled: true, protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-leg-3333', model: 'm3',
  }), 'utf8');

  const mergedOnA = svcA.getSanitizedState();
  const ids = mergedOnA.profiles.map((p) => p.id);
  assert.equal(ids.includes('p-first'), true);
  assert.equal(ids.includes('p-second'), true, 'Instance A must NOT overwrite Instance B external master profile');
});

test('P1-D & P1-F: split legacyConfigDir clears suggester/thought/profiles without clobbering external writes, and concurrent stale recovery stays race-free', async (t) => {
  // P1-D: split baseDir vs legacyConfigDir with obsidian-prism-suggester.json
  const baseDir = mkTmp('prism-llm-split-base-');
  const legacyDir = mkTmp('prism-llm-split-leg-');
  t.after(() => { fs.rmSync(baseDir, { recursive: true, force: true }); fs.rmSync(legacyDir, { recursive: true, force: true }); });
  fs.writeFileSync(path.join(baseDir, 'config.json'), JSON.stringify({ thoughtTranslate: 'ai', omniModule: 'on' }), 'utf8');
  fs.writeFileSync(path.join(legacyDir, LEGACY_THOUGHT_FILENAME), JSON.stringify({
    enabled: true, protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-thought-split', model: 'm1',
  }), 'utf8');
  fs.writeFileSync(path.join(legacyDir, LEGACY_SUGGESTER_FILENAME), JSON.stringify({
    enabled: true, protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-sugg-split', model: 'm2',
  }), 'utf8');

  const svc = createLlmProfilesService({ configDir: baseDir, legacyConfigDir: legacyDir });
  assert.equal(svc.getSanitizedState().profiles.length, 2);
  const disRes = await executePrismDockAction('module-disable', { id: 'ai', clearApiKeys: true }, {
    baseDir, legacyConfigDir: legacyDir, llmProfilesService: svc,
  });
  assert.equal(disRes.ok, true);
  const llmDisk = JSON.parse(fs.readFileSync(path.join(baseDir, DEFAULT_LLM_PROFILES_FILENAME), 'utf8'));
  const thoughtDisk = JSON.parse(fs.readFileSync(path.join(legacyDir, LEGACY_THOUGHT_FILENAME), 'utf8'));
  const suggDisk = JSON.parse(fs.readFileSync(path.join(legacyDir, LEGACY_SUGGESTER_FILENAME), 'utf8'));
  assert.equal(llmDisk.profiles.every((p) => p.apiKey === ''), true);
  assert.equal(thoughtDisk.apiKey, '');
  assert.equal(suggDisk.apiKey, '');

  // P1-F: concurrent dead-PID stale lock recovery across 2 racing child processes never unlinks winner's new lock
  const lockDir = mkTmp('prism-llm-recover-');
  t.after(() => fs.rmSync(lockDir, { recursive: true, force: true }));
  const target = path.join(lockDir, 'shared.json');
  const lockFile = `${target}.lock`;
  fs.writeFileSync(target, JSON.stringify({ count: 0 }), 'utf8');
  fs.writeFileSync(lockFile, JSON.stringify({ pid: 999999991, nonce: 'dead-race', acquiredAt: Date.now() - 5000 }), 'utf8');
  const oldTime = new Date(Date.now() - 5000);
  fs.utimesSync(lockFile, oldTime, oldTime);
  const syncModUrl = pathToFileURL(path.join(ROOT, 'src', 'daemon', 'llm-legacy-sync.mjs')).href;
  const raceScript = [
    `import fs from 'node:fs';`,
    `import { withCrossProcessConfigLock } from ${JSON.stringify(syncModUrl)};`,
    `const t = process.argv[1];`,
    `withCrossProcessConfigLock(t, () => {`,
    `  const d = JSON.parse(fs.readFileSync(t, 'utf8'));`,
    `  d.count += 1;`,
    `  const end = Date.now() + 20; while (Date.now() < end) {}`,
    `  fs.writeFileSync(t, JSON.stringify(d), 'utf8');`,
    `}, { lockTimeoutMs: 5000 });`,
  ].join('\n');
  const spawnOne = () => new Promise((resolve, reject) => {
    const c = spawn(process.execPath, ['--input-type=module', '-e', raceScript, target], { stdio: 'pipe', windowsHide: true });
    let err = ''; c.stderr.on('data', (d) => { err += d; });
    c.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`exit ${code}: ${err}`))));
  });
  await Promise.all([spawnOne(), spawnOne(), spawnOne()]);
  assert.equal(JSON.parse(fs.readFileSync(target, 'utf8')).count, 3);
  assert.equal(fs.existsSync(lockFile), false);
  assert.equal(fs.existsSync(`${lockFile}.recover`), false);
});

test('Changing endpoint origin with empty or masked apiKey rejects old key reuse with ai_reenter_key_for_new_url', async (t) => {
  const dir = mkTmp('prism-llm-origin-guard-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fetchedUrls = [];
  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
    fetchImpl: async (url) => {
      fetchedUrls.push(String(url));
      return { ok: true, status: 200, text: async () => '{"data":[{"id":"m1"}]}' };
    },
  });
  const secret = 'sk-origin-guard-secret-887766';
  const created = svc.saveProfile({
    id: 'orig1', name: 'Orig', protocol: 'openai-compat',
    baseUrl: 'https://api.alpha.example/v1', apiKey: secret, defaultModel: 'm1',
  });
  assert.equal(created.ok, true);

  for (const keyVal of ['', '****', maskApiKey(secret), undefined]) {
    const saveBlocked = svc.saveProfile({ id: 'orig1', baseUrl: 'https://evil.beta.example/v1', apiKey: keyVal });
    assert.equal(saveBlocked.ok, false);
    assert.equal(saveBlocked.code, 'ai_reenter_key_for_new_url');

    const testBlocked = await svc.testProfile({ profileId: 'orig1', baseUrl: 'https://evil.beta.example/v1', apiKey: keyVal });
    assert.equal(testBlocked.ok, false);
    assert.equal(testBlocked.code, 'ai_reenter_key_for_new_url');

    const fetchBlocked = await svc.fetchModels({ profileId: 'orig1', baseUrl: 'https://api.alpha.example:8443/v1', apiKey: keyVal }, { locale: 'zh-CN' });
    assert.equal(fetchBlocked.ok, false);
    assert.equal(fetchBlocked.code, 'ai_reenter_key_for_new_url');
    assert.equal(fetchBlocked.humanError.code, 'ai_reenter_key_for_new_url');
    assert.equal(fetchBlocked.humanError.actionId, 'review-key');

    const valSaveBlocked = await svc.validateAndSaveProfile({ id: 'orig1', baseUrl: 'https://evil.beta.example/v1', apiKey: keyVal }, { locale: 'en' });
    assert.equal(valSaveBlocked.ok, false);
    assert.equal(valSaveBlocked.code, 'ai_reenter_key_for_new_url');
    assert.equal(valSaveBlocked.humanError.code, 'ai_reenter_key_for_new_url');
  }
  assert.equal(fetchedUrls.length, 0, 'Must never send outbound probe when origin changed without new key');

  // Same-origin path edit keeps existing key
  const sameOriginOk = svc.saveProfile({ id: 'orig1', baseUrl: 'https://api.alpha.example/v2', apiKey: '****' });
  assert.equal(sameOriginOk.ok, true);
  assert.equal(svc.getProfileSecret('orig1').apiKey, secret);

  // Explicit new key on new origin succeeds
  const newKeyOk = await svc.validateAndSaveProfile({ id: 'orig1', baseUrl: 'https://api.gamma.example/v1', apiKey: 'sk-brand-new-999' });
  assert.equal(newKeyOk.ok, true);
  assert.equal(svc.getProfileSecret('orig1').apiKey, 'sk-brand-new-999');

  // Explicit clearApiKey: true on new origin succeeds with empty key
  const clearOk = svc.saveProfile({ id: 'orig1', baseUrl: 'http://127.0.0.1:11434/v1', clearApiKey: true });
  assert.equal(clearOk.ok, true);
  assert.equal(svc.getProfileSecret('orig1').apiKey, '');
});

test('Clearing baseUrl or binding a new baseUrl onto an empty-URL legacy profile without re-entering apiKey returns ai_reenter_key_for_new_url', async (t) => {
  const dir = mkTmp('prism-llm-clear-url-guard-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fetchedUrls = [];
  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
    fetchImpl: async (url) => {
      fetchedUrls.push(String(url));
      return { ok: true, status: 200, text: async () => '{"data":[{"id":"m1"}]}' };
    },
  });
  const secret = 'sk-clear-url-guard-secret-998877';
  const origUrl = 'https://api.alpha.example/v1';
  assert.equal(svc.saveProfile({ id: 'orig2', name: 'Orig2', protocol: 'openai-compat', baseUrl: origUrl, apiKey: secret, defaultModel: 'm1' }).ok, true);

  for (const keyVal of ['', '****', maskApiKey(secret), undefined]) {
    const saveCleared = svc.saveProfile({ id: 'orig2', baseUrl: '', apiKey: keyVal });
    assert.equal(saveCleared.ok, false);
    assert.equal(saveCleared.code, 'ai_reenter_key_for_new_url');

    const testCleared = await svc.testProfile({ profileId: 'orig2', baseUrl: '', apiKey: keyVal });
    assert.equal(testCleared.ok, false);
    assert.equal(testCleared.code, 'ai_reenter_key_for_new_url');

    const fetchCleared = await svc.fetchModels({ profileId: 'orig2', baseUrl: '', apiKey: keyVal }, { locale: 'en' });
    assert.equal(fetchCleared.ok, false);
    assert.equal(fetchCleared.code, 'ai_reenter_key_for_new_url');

    const valSaveCleared = await svc.validateAndSaveProfile({ id: 'orig2', baseUrl: '', apiKey: keyVal }, { locale: 'en' });
    assert.equal(valSaveCleared.ok, false);
    assert.equal(valSaveCleared.code, 'ai_reenter_key_for_new_url');
  }
  const rpcCtx = { baseDir: dir, configDir: dir, llmProfilesService: svc };
  for (const action of ['llm-save-profile', 'llm-test-profile', 'llm-fetch-models', 'llm-validate-and-save']) {
    const rpcRes = await executePrismDockAction(action, { id: 'orig2', baseUrl: '', apiKey: '' }, rpcCtx);
    assert.equal(rpcRes.ok, false, `${action} must reject clearing baseUrl without re-entering key`);
    assert.equal(rpcRes.code, 'ai_reenter_key_for_new_url');
    assert.equal(rpcRes.humanError?.code, 'ai_reenter_key_for_new_url');
  }
  const intact = svc.getProfileSecret('orig2');
  assert.equal(intact.baseUrl, origUrl);
  assert.equal(intact.apiKey, secret);

  // Legacy profile with empty baseUrl + stored apiKey cannot be bound to a new baseUrl without re-entering key
  const legacySecret = 'sk-empty-url-legacy-secret-554433';
  assert.equal(svc.saveProfile({ id: 'legacyEmpty', name: 'LegacyEmpty', protocol: 'openai-compat', baseUrl: '', apiKey: legacySecret }).ok, true);
  for (const keyVal of ['', '****', maskApiKey(legacySecret), undefined]) {
    assert.equal(svc.saveProfile({ id: 'legacyEmpty', baseUrl: 'https://api.beta.example/v1', apiKey: keyVal }).code, 'ai_reenter_key_for_new_url');
    assert.equal((await svc.testProfile({ profileId: 'legacyEmpty', baseUrl: 'https://api.beta.example/v1', apiKey: keyVal })).code, 'ai_reenter_key_for_new_url');
    assert.equal((await svc.fetchModels({ profileId: 'legacyEmpty', baseUrl: 'https://api.beta.example/v1', apiKey: keyVal })).code, 'ai_reenter_key_for_new_url');
    assert.equal((await svc.validateAndSaveProfile({ id: 'legacyEmpty', baseUrl: 'https://api.beta.example/v1', apiKey: keyVal })).code, 'ai_reenter_key_for_new_url');
  }
  assert.equal(fetchedUrls.length, 0, 'Must never perform outbound fetch when key re-entry is required');
  assert.equal(svc.getProfileSecret('legacyEmpty').baseUrl, '');
  assert.equal(svc.getProfileSecret('legacyEmpty').apiKey, legacySecret);
});

test('Remote plain HTTP requires explicit allowInsecureHttp opt-in while restricted ports, metadata and DNS rebinding stay blocked', async (t) => {
  const dir = mkTmp('prism-llm-insecure-http-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fetched = [];
  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '216.36.109.246', family: 4 }],
    fetchImpl: async (url) => {
      fetched.push(String(url));
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ id: 'relay-gpt-4o' }] }) };
    },
  });

  // 1) Default remote plain http:// is rejected across saveProfile / testProfile / fetchModels / validateAndSaveProfile / validateOutboundProfileUrl
  const draft = { id: 'relay1', name: 'Relay', protocol: 'openai-compat', baseUrl: 'http://example.com/v1', defaultModel: 'relay-gpt-4o' };
  const saveDenied = svc.saveProfile(draft);
  assert.equal(saveDenied.ok, false);
  assert.equal(saveDenied.code, 'invalid_url');
  assert.equal(saveDenied.reason, 'http_requires_opt_in');
  assert.match(saveDenied.error, /HTTPS/i);

  const testDenied = await svc.testProfile(draft);
  assert.equal(testDenied.ok, false);
  assert.equal(testDenied.blocked, true);
  assert.equal(testDenied.reason, 'http_requires_opt_in');
  assert.match(testDenied.error, /HTTPS/i);

  const fetchDenied = await svc.fetchModels(draft);
  assert.equal(fetchDenied.ok, false);
  assert.equal(fetchDenied.code, 'invalid_url');
  assert.equal(fetchDenied.reason, 'http_requires_opt_in');
  assert.match(fetchDenied.error, /HTTPS/i);

  const valSaveDenied = await svc.validateAndSaveProfile(draft);
  assert.equal(valSaveDenied.ok, false);
  assert.equal(valSaveDenied.code, 'invalid_url');
  assert.equal(valSaveDenied.reason, 'http_requires_opt_in');
  assert.match(valSaveDenied.error, /HTTPS/i);

  await assert.rejects(() => validateOutboundProfileUrl('http://example.com/v1'), /HTTPS/i);
  assert.equal(fetched.length, 0);

  // #437: explicit allowInsecureHttp allows keyed requests on RFC1918/Tailscale LAN IPv4 (never link-local 169.254.* or public HTTP)
  const lanKeyed = { id: 'lan-437', name: 'LAN Ollama', protocol: 'openai-compat', baseUrl: 'http://192.168.1.10:11434/v1', apiKey: 'sk-lan-437-key', defaultModel: 'qwen', allowInsecureHttp: true, useProxy: false };
  const lanSaveOk = svc.saveProfile(lanKeyed);
  assert.equal(lanSaveOk.ok, true, lanSaveOk.error);
  const linkLocalBlocked = svc.saveProfile({ ...lanKeyed, id: 'll-blocked', baseUrl: 'http://169.254.169.254/v1' });
  assert.equal(linkLocalBlocked.ok, false);
  assert.match(linkLocalBlocked.error, /Invalid or unsupported endpoint URL|SSRF|Blocked/i);

  // Explicit allowInsecureHttp: true allows keyed requests on non-loopback plain HTTP; false/omitted refuses them.
  const optInDraft = { ...draft, allowInsecureHttp: true };
  for (const protocol of ['openai-compat', 'gemini', 'anthropic']) {
    const deniedKeyed = { ...draft, protocol, apiKey: 'test-only-key', allowInsecureHttp: false };
    for (const refusal of [
      svc.saveProfile(deniedKeyed), await svc.testProfile(deniedKeyed),
      await svc.fetchModels(deniedKeyed), await svc.validateAndSaveProfile(deniedKeyed),
    ]) {
      assert.equal(refusal.ok, false);
      assert.equal(refusal.code, 'insecure_http_blocked');
      assert.match(refusal.error, /credentials require HTTPS/i);
      assert.doesNotMatch(JSON.stringify(refusal), /test-only-key/);
    }
    const allowedKeyed = svc.saveProfile({ ...optInDraft, id: `opt-${protocol}`, protocol, apiKey: 'test-only-key' });
    assert.equal(allowedKeyed.ok, true, allowedKeyed.error);
    svc.deleteProfile(`opt-${protocol}`);
  }
  assert.equal(fetched.length, 0);
  const valSaveOk = await svc.validateAndSaveProfile(optInDraft);
  assert.equal(valSaveOk.ok, true, valSaveOk.error);
  assert.equal(valSaveOk.profile.allowInsecureHttp, true);
  assert.equal(svc.getSanitizedState().profiles[0].allowInsecureHttp, true);

  const testOk = await svc.testProfile('relay1');
  assert.equal(testOk.ok, true);
  const fetchOk = await svc.fetchModels('relay1');
  assert.equal(fetchOk.ok, true);
  assert.deepEqual(fetchOk.models, ['relay-gpt-4o']);

  const saveEditOk = svc.saveProfile({ id: 'relay1', name: 'Relay Updated' });
  assert.equal(saveEditOk.ok, true);
  assert.equal(saveEditOk.profile.allowInsecureHttp, true);

  // 3) The explicit LAN opt-in covers HTTP port 80, not restricted services.
  const local = { ...optInDraft, id: 'local-http', baseUrl: 'http://10.0.0.5/v1', apiKey: '' };
  assert.equal(svc.saveProfile({ ...local, allowInsecureHttp: false }).ok, false);
  assert.equal(svc.saveProfile(local).ok, true);
  assert.equal((await svc.testProfile(local)).ok, true);
  assert.ok(fetched.some(url => url.startsWith('http://10.0.0.5/')));
  let fetchCalledOnSsrf = false;
  for (const badUrl of [
    'http://169.254.169.254/latest/meta-data',
    'http://10.0.0.5:135/v1',
    'http://metadata.google.internal/v1',
  ]) {
    const saveSsrf = svc.saveProfile({ id: 'bad-ssrf', baseUrl: badUrl, allowInsecureHttp: true });
    assert.equal(saveSsrf.ok, false, `saveProfile must block SSRF even with allowInsecureHttp: ${badUrl}`);
    assert.equal(saveSsrf.code, 'ssrf_blocked');

    const testSsrf = await svc.testProfile(
      { protocol: 'openai-compat', baseUrl: badUrl, allowInsecureHttp: true },
      { fetchImpl: async () => { fetchCalledOnSsrf = true; return { ok: true, status: 200 }; } }
    );
    assert.equal(testSsrf.ok, false);
    assert.equal(testSsrf.blocked, true);

    await assert.rejects(() => validateOutboundProfileUrl(badUrl, { allowInsecureHttp: true }));
  }

  const rebindSsrf = await svc.testProfile(
    { protocol: 'openai-compat', baseUrl: 'http://rebind.example/v1', allowInsecureHttp: true },
    {
      dnsLookup: async () => [{ address: '127.0.0.1', family: 4 }],
      fetchImpl: async () => { fetchCalledOnSsrf = true; return { ok: true, status: 200 }; },
    }
  );
  assert.equal(rebindSsrf.ok, false);
  assert.equal(rebindSsrf.blocked, true);
  assert.equal(fetchCalledOnSsrf, false);
});

test('Legacy persisted non-loopback http profiles default allowInsecureHttp to false unless explicitly opted in', async (t) => {
  const dir = mkTmp('prism-llm-legacy-http-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // 1) Existing llm-profiles.json on disk: omitted allowInsecureHttp stays false; explicit true is preserved
  const storePath = path.join(dir, DEFAULT_LLM_PROFILES_FILENAME);
  fs.writeFileSync(storePath, JSON.stringify({
    version: 1,
    profiles: [
      {
        id: 'legacy-relay',
        name: 'Legacy Relay',
        protocol: 'openai-compat',
        baseUrl: 'http://216.36.109.246/v1',
        apiKey: '',
        defaultModel: 'old-relay-model',
        timeoutMs: 12000,
        useProxy: true,
        enabled: true,
        legacyOrigin: 'thought',
      },
      {
        id: 'legacy-opted-in',
        name: 'Legacy Opted In',
        protocol: 'openai-compat',
        baseUrl: 'http://216.36.109.246/v1',
        apiKey: 'sk-legacy-opted-in-6666',
        defaultModel: 'old-relay-model',
        timeoutMs: 12000,
        useProxy: true,
        allowInsecureHttp: true,
        enabled: true,
        legacyOrigin: 'thought',
      },
      {
        id: 'explicit-denied',
        name: 'Explicit Denied',
        protocol: 'openai-compat',
        baseUrl: 'http://216.36.109.246/v1',
        apiKey: '',
        defaultModel: 'm1',
        allowInsecureHttp: false,
        enabled: true,
      },
    ],
    bindings: {
      thought: { mode: 'llm', profileId: 'legacy-relay', modelOverride: '' },
      suggester: { enabled: false, profileId: '', modelOverride: '' },
      promptEnhancer: { enabled: false, profileId: '', modelOverride: '' },
    },
  }, null, 2), 'utf8');

  const svc = createLlmProfilesService({
    configDir: dir,
    fetchImpl: async (url) => {
      assert.equal(String(url), 'http://216.36.109.246/v1/models');
      return { ok: true, status: 200, text: async () => JSON.stringify({ data: [{ id: 'new-relay-model' }] }) };
    },
  });

  const state = svc.getSanitizedState();
  const migratedOmitted = state.profiles.find((p) => p.id === 'legacy-relay');
  const migratedOptedIn = state.profiles.find((p) => p.id === 'legacy-opted-in');
  const explicitFalse = state.profiles.find((p) => p.id === 'explicit-denied');
  assert.equal(migratedOmitted.allowInsecureHttp, false);
  assert.equal(migratedOptedIn.allowInsecureHttp, true);
  assert.equal(explicitFalse.allowInsecureHttp, false);

  const blockedOmitted = await svc.fetchModels('legacy-relay');
  assert.equal(blockedOmitted.ok, false);
  assert.equal(blockedOmitted.reason, 'http_requires_opt_in');

  const allowedOptedIn = await svc.fetchModels('legacy-opted-in');
  assert.equal(allowedOptedIn.ok, true, allowedOptedIn.error);
  assert.deepEqual(allowedOptedIn.models, ['new-relay-model']);
  assert.equal(svc.getSanitizedState().profiles.find(p => p.id === 'legacy-opted-in').hasApiKey, true);

  const edited = svc.saveProfile({ id: 'legacy-opted-in', defaultModel: 'new-relay-model', clearApiKey: true });
  const fetched = await svc.fetchModels('legacy-opted-in');
  assert.equal(fetched.ok, true, fetched.error);
  assert.deepEqual(fetched.models, ['new-relay-model']);
  assert.equal(edited.ok, true);
  assert.equal(edited.profile.allowInsecureHttp, true);
  assert.equal(edited.profile.defaultModel, 'new-relay-model');

  const deniedFetch = await svc.fetchModels('explicit-denied');
  assert.equal(deniedFetch.ok, false);
  assert.equal(deniedFetch.reason, 'http_requires_opt_in');

  // 2) Migrating directly from legacy obsidian-prism-thought.json with remote http:// defaults allowInsecureHttp to false unless explicitly true
  const legacyDir = mkTmp('prism-llm-legacy-thought-http-');
  t.after(() => fs.rmSync(legacyDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(legacyDir, LEGACY_THOUGHT_FILENAME), JSON.stringify({
    mode: 'llm',
    activeProfileId: 't-http',
    profiles: [
      { id: 't-http', name: 'Thought HTTP', baseUrl: 'http://216.36.109.246/v1', apiKey: 'sk-thought-http-999', model: 'm-http' },
      { id: 't-http-opt', name: 'Thought HTTP Opt', baseUrl: 'http://216.36.109.246/v1', apiKey: 'sk-thought-opt-999', model: 'm-http-opt', allowInsecureHttp: true },
    ],
  }, null, 2), 'utf8');
  const svcLegacy = createLlmProfilesService({
    configDir: legacyDir,
    fetchImpl: async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ data: [{ id: 'm-http-opt' }] }) }),
  });
  const imported = svcLegacy.getSanitizedState();
  assert.equal(imported.profiles.find((p) => p.id === 't-http')?.allowInsecureHttp, false);
  assert.equal(imported.profiles.find((p) => p.id === 't-http-opt')?.allowInsecureHttp, true);
  assert.equal((await svcLegacy.fetchModels('t-http')).reason, 'insecure_http_blocked');
  const legacyOptRes = await svcLegacy.fetchModels('t-http-opt');
  assert.equal(legacyOptRes.ok, true, legacyOptRes.error);
  assert.deepEqual(legacyOptRes.models, ['m-http-opt']);

  // 3) P1-2: Non-legacy profile in llm-profiles.json omitting allowInsecureHttp keeps false and is blocked on fetch/test
  const nonLegacyDir = mkTmp('prism-llm-nonlegacy-http-');
  t.after(() => fs.rmSync(nonLegacyDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(nonLegacyDir, DEFAULT_LLM_PROFILES_FILENAME), JSON.stringify({
    version: 1,
    profiles: [
      {
        id: 'manual-http',
        name: 'Manual HTTP',
        protocol: 'openai-compat',
        baseUrl: 'http://216.36.109.246/v1',
        apiKey: '',
        defaultModel: 'm-manual',
        enabled: true,
      },
    ],
    bindings: {
      thought: { mode: 'off', profileId: '', modelOverride: '' },
      suggester: { enabled: false, profileId: '', modelOverride: '' },
      promptEnhancer: { enabled: false, profileId: '', modelOverride: '' },
    },
  }, null, 2), 'utf8');
  let nonLegacyFetchCalled = false;
  const svcNonLegacy = createLlmProfilesService({
    configDir: nonLegacyDir,
    fetchImpl: async () => { nonLegacyFetchCalled = true; return { ok: true, status: 200 }; },
  });
  assert.equal(svcNonLegacy.getSanitizedState().profiles[0].allowInsecureHttp, false);
  const nonLegacyTest = await svcNonLegacy.testProfile('manual-http');
  assert.equal(nonLegacyTest.ok, false);
  assert.equal(nonLegacyTest.reason, 'http_requires_opt_in');
  const nonLegacyFetch = await svcNonLegacy.fetchModels('manual-http');
  assert.equal(nonLegacyFetch.ok, false);
  assert.equal(nonLegacyFetch.reason, 'http_requires_opt_in');
  assert.equal(nonLegacyFetchCalled, false);

  // 4) P1-2: Re-syncing obsidian-prism-thought.json does NOT flip an existing profile's allowInsecureHttp: false back to true
  const resyncDir = mkTmp('prism-llm-resync-http-');
  t.after(() => fs.rmSync(resyncDir, { recursive: true, force: true }));
  const resyncThoughtPath = path.join(resyncDir, LEGACY_THOUGHT_FILENAME);
  fs.writeFileSync(resyncThoughtPath, JSON.stringify({
    mode: 'llm',
    activeProfileId: 't-resync',
    profiles: [
      { id: 't-resync', name: 'Thought Resync', baseUrl: 'http://216.36.109.246/v1', apiKey: 'sk-resync-111', model: 'm-1' },
    ],
  }, null, 2), 'utf8');
  fs.writeFileSync(path.join(resyncDir, DEFAULT_LLM_PROFILES_FILENAME), JSON.stringify({
    version: 1,
    profiles: [
      {
        id: 't-resync',
        name: 'Thought Resync',
        protocol: 'openai-compat',
        baseUrl: 'http://216.36.109.246/v1',
        apiKey: 'sk-resync-111',
        defaultModel: 'm-1',
        allowInsecureHttp: false,
        enabled: true,
        legacyOrigin: 'thought',
        legacyProfileId: 't-resync',
      },
    ],
    bindings: {
      thought: { mode: 'llm', profileId: 't-resync', modelOverride: '' },
      suggester: { enabled: false, profileId: '', modelOverride: '' },
      promptEnhancer: { enabled: false, profileId: '', modelOverride: '' },
    },
    legacySyncedIds: { thought: ['t-resync'], suggester: [] },
  }, null, 2), 'utf8');
  const svcResync = createLlmProfilesService({ configDir: resyncDir });
  assert.equal(svcResync.getSanitizedState().profiles.find((p) => p.id === 't-resync')?.allowInsecureHttp, false);
  const futureResync = new Date(Date.now() + 5000);
  fs.writeFileSync(resyncThoughtPath, JSON.stringify({
    mode: 'llm',
    activeProfileId: 't-resync',
    profiles: [
      { id: 't-resync', name: 'Thought Resync', baseUrl: 'http://216.36.109.246/v1', apiKey: 'sk-resync-111', model: 'm-2' },
    ],
  }, null, 2), 'utf8');
  fs.utimesSync(resyncThoughtPath, futureResync, futureResync);
  const afterResync = svcResync.getSanitizedState().profiles.find((p) => p.id === 't-resync');
  assert.equal(afterResync?.defaultModel, 'm-2');
  assert.equal(afterResync?.allowInsecureHttp, false, 'Re-sync must preserve existing allowInsecureHttp: false');
  assert.equal((await svcResync.fetchModels('t-resync')).reason, 'insecure_http_blocked');

  // 5) P1-2: Legacy file with root allowInsecureHttp: false keeps migrated profiles allowInsecureHttp: false
  const rootDeniedDir = mkTmp('prism-llm-legacy-root-denied-');
  t.after(() => fs.rmSync(rootDeniedDir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(rootDeniedDir, LEGACY_THOUGHT_FILENAME), JSON.stringify({
    mode: 'llm',
    allowInsecureHttp: false,
    activeProfileId: 't-root-denied',
    profiles: [
      { id: 't-root-denied', name: 'Root Denied', baseUrl: 'http://216.36.109.246/v1', apiKey: 'sk-root-denied-222', model: 'm-root' },
    ],
  }, null, 2), 'utf8');
  const svcRootDenied = createLlmProfilesService({ configDir: rootDeniedDir });
  const rootDeniedState = svcRootDenied.getSanitizedState();
  assert.equal(rootDeniedState.profiles.length, 1);
  assert.equal(rootDeniedState.profiles[0].allowInsecureHttp, false);
  assert.equal((await svcRootDenied.testProfile('t-root-denied')).reason, 'insecure_http_blocked');
});

test('Proxied remote http endpoint tolerates Clash fake-ip / ENOTFOUND while still blocking DNS rebinding and proxy loopback SSRF', async (t) => {
  const dir = mkTmp('prism-llm-proxy-http-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  const seenRequests = [];
  const proxyServer = http.createServer((req, res) => {
    seenRequests.push({ method: req.method, url: req.url, auth: req.headers.authorization || '', proxyAuth: req.headers['proxy-authorization'] || '' });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: [{ id: 'proxied-http-model' }] }));
  });
  await new Promise((resolve) => proxyServer.listen(0, '127.0.0.1', resolve));
  const proxyPort = proxyServer.address().port;
  t.after(() => new Promise((resolve) => { try { proxyServer.closeAllConnections?.(); } catch {} proxyServer.close(resolve); }));

  let dnsMode = 'fakeip';
  let dnsCalls = 0;
  const dynamicDns = async () => {
    dnsCalls += 1;
    if (dnsMode === 'fakeip') return [{ address: '198.18.0.42', family: 4 }];
    if (dnsMode === 'enotfound') throw Object.assign(new Error('ENOTFOUND relay.unresolvable.example'), { code: 'ENOTFOUND' });
    if (dnsMode === 'metadata') return [{ address: '169.254.169.254', family: 4 }];
    if (dnsMode === 'private') return [{ address: '10.0.0.1', family: 4 }];
    return [{ address: '93.184.216.34', family: 4 }];
  };
  const svc = createLlmProfilesService({ configDir: dir, dnsLookup: dynamicDns });

  const proxyEnv = { HTTP_PROXY: `http://puser:pPass%2342@127.0.0.1:${proxyPort}` };

  // (a1) Clash fake-ip 198.18.0.42 succeeds via proxy and forwards original hostname (never dials 198.18.0.42)
  const fakeIpRes = await svc.fetchModels(
    {
      protocol: 'openai-compat',
      baseUrl: 'http://relay.unresolvable.example/v1',
      useProxy: true,
      allowInsecureHttp: true,
    },
    { env: proxyEnv, platform: 'linux' }
  );
  assert.equal(fakeIpRes.ok, true, fakeIpRes.error);
  assert.deepEqual(fakeIpRes.models, ['proxied-http-model']);
  assert.ok(dnsCalls >= 1, 'Local DNS lookup must still run for SSRF / DNS rebinding inspection');
  assert.equal(seenRequests.length, 1);
  assert.equal(seenRequests[0].url, 'http://relay.unresolvable.example/v1/models');
  assert.equal(seenRequests[0].auth, '');
  assert.ok(seenRequests[0].proxyAuth.startsWith('Basic '));

  // (a2) ENOTFOUND succeeds via proxy and forwards original hostname
  dnsMode = 'enotfound';
  const enotfoundRes = await svc.fetchModels(
    {
      protocol: 'openai-compat',
      baseUrl: 'http://relay.unresolvable.example/v1',
      useProxy: true,
      allowInsecureHttp: true,
    },
    { env: proxyEnv, platform: 'linux' }
  );
  assert.equal(enotfoundRes.ok, true, enotfoundRes.error);
  assert.equal(seenRequests.length, 2);
  assert.equal(seenRequests[1].url, 'http://relay.unresolvable.example/v1/models');

  // (b) Proxied hostname resolving to 169.254.169.254 or 10.0.0.1 is BLOCKED with 0 proxy requests sent
  for (const mode of ['metadata', 'private']) {
    dnsMode = mode;
    const beforeCount = seenRequests.length;
    const blockedRes = await svc.testProfile(
      {
        protocol: 'openai-compat',
        baseUrl: 'http://rebind-proxy.example/v1',
        useProxy: true,
        allowInsecureHttp: true,
      },
      { env: proxyEnv, platform: 'linux' }
    );
    assert.equal(blockedRes.ok, false, `Proxied DNS rebinding (${mode}) must be blocked`);
    assert.equal(blockedRes.blocked, true);
    assert.equal(blockedRes.code, 'ssrf_blocked');
    assert.equal(seenRequests.length, beforeCount, `0 proxy requests must be sent for ${mode}`);
  }

  // (c) Custom proxyResolver cannot be tricked into probing loopback or private IP literals through a proxy
  const customResolver = async () => ({
    href: `http://127.0.0.1:${proxyPort}/`,
    protocol: 'http:',
    hostname: '127.0.0.1',
    port: proxyPort,
    username: '',
    password: '',
  });
  for (const badTarget of ['http://127.0.0.1:11434/v1', 'http://localhost:11434/v1', 'http://10.0.0.1:445/v1']) {
    const beforeCount = seenRequests.length;
    const blockedLoopback = await svc.testProfile(
      { protocol: 'openai-compat', baseUrl: badTarget, useProxy: true, allowInsecureHttp: true },
      { proxyResolver: customResolver }
    );
    assert.equal(blockedLoopback.ok, false, `Custom proxy resolver must block ${badTarget}`);
    assert.equal(blockedLoopback.blocked, true);
    assert.equal(blockedLoopback.code, 'ssrf_blocked');
    assert.equal(seenRequests.length, beforeCount);
  }

  // (d) Valid resolved public IP (even alongside Clash fake-ip) pins CONNECT target to public IP while keeping Host/SNI
  const tlsPair = createSelfSignedTlsPair('api.openai.com');
  const httpsOrigin = https.createServer({ key: tlsPair.key, cert: tlsPair.cert }, (req, res) => {
    assert.equal(req.headers.host, 'api.openai.com');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: [{ id: 'pinned-connect-model' }] }));
  });
  await new Promise((r) => httpsOrigin.listen(0, '127.0.0.1', r));
  const originPort = httpsOrigin.address().port;
  t.after(() => new Promise((r) => { try { httpsOrigin.closeAllConnections?.(); } catch {} httpsOrigin.close(r); }));

  const connectAuthorities = [];
  const tunnelSockets = new Set();
  const trackTunnelSocket = (sock) => {
    tunnelSockets.add(sock);
    sock.once('close', () => tunnelSockets.delete(sock));
  };
  const connectProxy = http.createServer((_req, res) => { res.writeHead(405); res.end(); });
  connectProxy.on('connect', (req, clientSocket, head) => {
    trackTunnelSocket(clientSocket);
    connectAuthorities.push(req.url);
    const upstream = net.connect(originPort, '127.0.0.1', () => {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head?.length) upstream.write(head);
      upstream.pipe(clientSocket);
      clientSocket.pipe(upstream);
    });
    trackTunnelSocket(upstream);
    upstream.on('error', () => clientSocket.destroy());
    clientSocket.on('error', () => upstream.destroy());
  });
  await new Promise((r) => connectProxy.listen(0, '127.0.0.1', r));
  const connectProxyPort = connectProxy.address().port;
  t.after(() => new Promise((r) => {
    for (const s of tunnelSockets) { try { s.destroy(); } catch {} }
    try { connectProxy.closeAllConnections?.(); } catch {}
    connectProxy.close(r);
  }));

  const svcMixed = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '198.18.0.42', family: 4 }, { address: '93.184.216.34', family: 4 }],
  });
  const pinnedConnectRes = await svcMixed.fetchModels(
    { protocol: 'openai-compat', baseUrl: 'https://api.openai.com/v1', apiKey: 'sk-pin-connect-99', useProxy: true },
    { env: { HTTPS_PROXY: `http://127.0.0.1:${connectProxyPort}` }, platform: 'linux', tlsOptions: { ca: tlsPair.cert } }
  );
  assert.equal(pinnedConnectRes.ok, true, pinnedConnectRes.error);
  assert.deepEqual(pinnedConnectRes.models, ['pinned-connect-model']);
  assert.deepEqual(connectAuthorities, ['93.184.216.34:443']);

  // Direct (no proxy) with skipDnsLookup: true must STILL fail closed
  const directBlocked = await svc.testProfile(
    {
      protocol: 'openai-compat',
      baseUrl: 'http://relay.unresolvable.example/v1',
      useProxy: false,
      allowInsecureHttp: true,
    },
    { skipDnsLookup: true, env: {}, platform: 'linux' }
  );
  assert.equal(directBlocked.ok, false);
  assert.equal(directBlocked.blocked, true);
});

test('fetchModels preserves real HTTP error codes, invalid_response details without leaking secrets, and parseModels supports array and data[].model', async (t) => {
  const dir = mkTmp('prism-llm-http-errors-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const secret = 'sk-leak-guard-secret-554433';
  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
  });

  // 1) Upstream 400 / 404 / 405 / 500 / 502 / 503 return real http_<status> with redacted detail (never swallowed as network_unreachable)
  for (const status of [400, 404, 405, 500, 502, 503]) {
    const res = await svc.fetchModels(
      { protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: secret },
      {
        fetchImpl: async () => ({
          ok: false,
          status,
          text: async () => `Upstream error ${status} for ${secret}`,
        }),
      }
    );
    assert.equal(res.ok, false);
    assert.equal(res.code, `http_${status}`);
    assert.equal(res.status, status);
    assert.match(res.error, new RegExp(`HTTP ${status}: Upstream error ${status}`));
    assert.match(res.humanError.why, new RegExp(`HTTP ${status}`));
    assert.equal(res.error.includes(secret), false, 'HTTP error detail must redact API key');
    assert.equal(JSON.stringify(res).includes(secret), false);
  }

  // 2) Upstream 200 with invalid JSON returns code='invalid_response' with redacted snippet
  const invalidJsonRes = await svc.fetchModels(
    { protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: secret },
    {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        text: async () => `<html>Bad Gateway ${secret}</html>`,
      }),
    }
  );
  assert.equal(invalidJsonRes.ok, false);
  assert.equal(invalidJsonRes.code, 'invalid_response');
  assert.equal(invalidJsonRes.status, 200);
  assert.match(invalidJsonRes.error, /Invalid JSON response/i);
  assert.match(invalidJsonRes.humanError.why, /Invalid JSON response/i);
  assert.equal(JSON.stringify(invalidJsonRes).includes(secret), false);

  // 3) parseModels supports pure arrays (strings + objects), data[].model / id / name, models[].name, and empty-id fallback
  const fromArray = await parseModels({
    text: async () => JSON.stringify(['gpt-4o-mini', { id: 'claude-3-7-sonnet' }, { model: 'deepseek-r1' }, { name: 'gemini-2.5-pro' }, { id: '', model: 'qwen-max' }]),
  });
  assert.deepEqual(fromArray, ['claude-3-7-sonnet', 'deepseek-r1', 'gemini-2.5-pro', 'gpt-4o-mini', 'qwen-max']);

  const fromDataModel = await parseModels({
    text: async () => JSON.stringify({ data: [{ model: 'llama-3.3-70b' }, { id: 'o3-mini' }, { id: '  ', model: 'mistral-large' }] }),
  });
  assert.deepEqual(fromDataModel, ['llama-3.3-70b', 'mistral-large', 'o3-mini']);

  const fromModels = await parseModels({
    text: async () => JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash' }, { name: 'models/gemini-2.5-pro' }, { id: 'gemini-2.5-pro' }, { id: 'g-id' }, { model: 'g-model' }] }),
  });
  assert.deepEqual(fromModels, ['g-id', 'g-model', 'gemini-2.5-flash', 'gemini-2.5-pro']);

  // 4) P2: redactProfileSecrets redacts inline x-api-key / x-goog-api-key / apiKey, and redacts BEFORE truncation across boundary
  const inlineRedacted = redactProfileSecrets(
    'Failed with x-api-key: "customApiKeyVal123", x-goog-api-key=googKeyVal456; {"apiKey":"jsonApiKey789","api_key":"snakeKey012"}',
    []
  );
  for (const leaked of ['customApiKeyVal123', 'googKeyVal456', 'jsonApiKey789', 'snakeKey012']) {
    assert.equal(inlineRedacted.includes(leaked), false, `Inline key ${leaked} must be redacted`);
  }

  const boundarySecret = 'sk-boundary-secret-xyz987654321';
  const boundaryCustom = 'myCustomBoundarySecret999999';
  const pad500 = 'A'.repeat(500);
  const longHttpErr = await svc.fetchModels(
    { protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: boundaryCustom },
    {
      fetchImpl: async () => ({
        ok: false,
        status: 500,
        text: async () => `${pad500} x-api-key=${boundarySecret} ${boundaryCustom}`,
      }),
    }
  );
  assert.equal(longHttpErr.ok, false);
  assert.equal(longHttpErr.error.includes('sk-boundary'), false, 'Long HTTP body secret spanning 512B boundary must be redacted before slicing');
  assert.equal(longHttpErr.error.includes('myCustomBoundary'), false, 'Long HTTP body custom secret must be redacted before slicing');

  const pad150 = 'B'.repeat(150);
  const longInvalidJson = await svc.fetchModels(
    { protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: boundaryCustom },
    {
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        text: async () => `${pad150} ${boundarySecret} ${boundaryCustom}`,
      }),
    }
  );
  assert.equal(longInvalidJson.ok, false);
  assert.equal(longInvalidJson.code, 'invalid_response');
  assert.equal(longInvalidJson.error.includes('sk-boundary'), false, 'Invalid JSON body secret spanning 160-char boundary must be redacted before slicing');
  assert.equal(longInvalidJson.error.includes('myCustomBoundary'), false, 'Invalid JSON custom secret spanning 160-char boundary must be redacted before slicing');
});

test('Editing defaultModel skips probe on validateAndSaveProfile and clears stale modelOverride across bindings and legacy files', async (t) => {
  const dir = mkTmp('prism-llm-model-smooth-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  let probeCount = 0;
  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
    fetchImpl: async () => {
      probeCount += 1;
      return { ok: true, status: 200, text: async () => '{"data":[{"id":"gpt-4.1"}]}' };
    },
  });

  // Create initial profile via validateAndSaveProfile -> must probe
  const created = await svc.validateAndSaveProfile({
    id: 'main',
    name: 'Main',
    protocol: 'openai-compat',
    baseUrl: 'https://api.example.com/v1',
    apiKey: 'sk-smooth-secret-123',
    defaultModel: 'gpt-4o-mini',
  });
  assert.equal(created.ok, true);
  assert.equal(probeCount, 1);

  // Bind thought (stale override === oldModel), suggester (custom override !== oldModel), promptEnhancer (empty override)
  const bound = svc.saveBindings({
    thought: { mode: 'llm', profileId: 'main', modelOverride: 'gpt-4o-mini' },
    suggester: { enabled: true, profileId: 'main', modelOverride: 'custom-fast-model' },
    promptEnhancer: { enabled: true, profileId: 'main', modelOverride: '' },
  });
  assert.equal(bound.ok, true);

  // Edit ONLY defaultModel -> skips online probe, clears stale thought override (=== oldModel), preserves custom suggester override
  const updated = await svc.validateAndSaveProfile({
    id: 'main',
    defaultModel: 'gpt-4.1',
  });
  assert.equal(updated.ok, true);
  assert.equal(probeCount, 1, 'Editing only defaultModel must skip online /models probe');
  assert.equal(updated.bindings.thought.modelOverride, '');
  assert.equal(updated.bindings.suggester.modelOverride, 'custom-fast-model');
  assert.equal(svc.resolveBinding('thought').effectiveModel, 'gpt-4.1');
  assert.equal(svc.resolveBinding('suggester').effectiveModel, 'custom-fast-model');
  assert.equal(svc.resolveBinding('promptEnhancer').effectiveModel, 'gpt-4.1');

  const thoughtDisk = JSON.parse(fs.readFileSync(path.join(dir, LEGACY_THOUGHT_FILENAME), 'utf8'));
  assert.equal(thoughtDisk.model, 'gpt-4.1');
  assert.equal(thoughtDisk.modelOverride, '');

  // Explicit clearStaleOverrides: true clears ALL bound overrides including custom ones
  const forceCleared = await svc.validateAndSaveProfile({
    id: 'main',
    defaultModel: 'gpt-4.1',
    clearStaleOverrides: true,
  });
  assert.equal(forceCleared.ok, true);
  assert.equal(probeCount, 1);
  assert.equal(forceCleared.bindings.suggester.modelOverride, '');
  assert.equal(svc.resolveBinding('suggester').effectiveModel, 'gpt-4.1');

  // Changing connection parameters (useProxy / apiKey / baseUrl) or passing requireProbe: true triggers probe again
  const requireProbeRes = await svc.validateAndSaveProfile({ id: 'main', name: 'Main Renamed' }, { requireProbe: true });
  assert.equal(requireProbeRes.ok, true);
  assert.equal(probeCount, 2);

  const proxyChangedRes = await svc.validateAndSaveProfile({ id: 'main', useProxy: false });
  assert.equal(proxyChangedRes.ok, true);
  assert.equal(probeCount, 3);
});

test('mergeThought preserves global proxyMode instead of overwriting it when a profile has useProxy=false', (t) => {
  for (const initialMode of ['custom', 'auto', 'direct']) {
    const dir = mkTmp(`prism-llm-proxymode-${initialMode}-`);
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const thoughtPath = path.join(dir, LEGACY_THOUGHT_FILENAME);
    fs.writeFileSync(thoughtPath, JSON.stringify({
      mode: 'llm',
      proxyMode: initialMode,
      customProxyUrl: 'http://127.0.0.1:7890',
      activeProfileId: 'p-cloud',
      profiles: [
        { id: 'p-cloud', name: 'Cloud', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-cloud-111', model: 'gpt-4o-mini', useProxy: true },
      ],
    }, null, 2), 'utf8');

    const svc = createLlmProfilesService({ configDir: dir });
    // Save a local profile with useProxy: false and bind thought to it
    assert.equal(svc.saveProfile({
      id: 'p-local',
      name: 'Local Ollama',
      protocol: 'openai-compat',
      baseUrl: 'http://127.0.0.1:11434/v1',
      apiKey: '',
      defaultModel: 'qwen2.5:7b',
      useProxy: false,
    }).ok, true);
    assert.equal(svc.saveBindings({ thought: { mode: 'llm', profileId: 'p-local' } }).ok, true);

    const diskAfterLocal = JSON.parse(fs.readFileSync(thoughtPath, 'utf8'));
    assert.equal(diskAfterLocal.proxyMode, initialMode, `Global proxyMode '${initialMode}' must NOT be overwritten by profile.useProxy=false`);
    assert.equal(diskAfterLocal.customProxyUrl, 'http://127.0.0.1:7890');
    assert.equal(diskAfterLocal.useProxy, false);

    // Also verify switching back to useProxy: true does NOT clobber 'direct' or 'custom'
    assert.equal(svc.saveBindings({ thought: { mode: 'llm', profileId: 'p-cloud' } }).ok, true);
    const diskAfterCloud = JSON.parse(fs.readFileSync(thoughtPath, 'utf8'));
    assert.equal(diskAfterCloud.proxyMode, initialMode, `Global proxyMode '${initialMode}' must remain intact after rebinding`);
  }
});

test('Redteam R2 P1-1 & P1-4: 198.18.0.0/15 literal/direct SSRF blocked, allowUnresolvedForProxy only allows ENOTFOUND/EAI_AGAIN, HTTP proxy pins public IP, and legacy origin change clears apiKey', async (t) => {
  const dir = mkTmp('prism-r2-p1-1-4-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  // P1-1(a): 198.18.0.0/15 literal & direct DNS blocked
  for (const badLit of ['http://198.18.0.42/v1', 'http://198.19.255.1/v1', 'http://[::ffff:198.18.0.42]/v1']) {
    await assert.rejects(
      () => verifyOutboundUrlSafety(badLit, { allowUnresolvedForProxy: true }),
      /private or reserved|SSRF/i,
      `Literal ${badLit} must be blocked even with allowUnresolvedForProxy`
    );
  }
  await assert.rejects(
    () => verifyOutboundUrlSafety('https://fakeip-direct.example/v1', {
      allowUnresolvedForProxy: false,
      dnsLookup: async () => [{ address: '198.18.0.42', family: 4 }],
    }),
    /SSRF|DNS-resolved/i
  );

  // P1-1(b): allowUnresolvedForProxy rejects ECONNREFUSED & empty DNS []
  await assert.rejects(
    () => verifyOutboundUrlSafety('https://broken-dns.example/v1', {
      allowUnresolvedForProxy: true,
      dnsLookup: async () => { throw Object.assign(new Error('ECONNREFUSED'), { code: 'ECONNREFUSED' }); },
    }),
    /ECONNREFUSED/
  );
  await assert.rejects(
    () => verifyOutboundUrlSafety('https://empty-dns.example/v1', {
      allowUnresolvedForProxy: true,
      dnsLookup: async () => [],
    }),
    /no addresses/i
  );

  // P1-1(c): HTTP proxy request with resolved public IP preserves RFC 9112 §3.2.2 hostname URL & Host header after validating DNS,
  // and SOCKS5 with Clash fake-ip (198.18.0.1) passes via createConfiguredProxyFetch while rejecting ECONNREFUSED
  const seenProxyReqs = [];
  const httpProxy = http.createServer((req, res) => {
    seenProxyReqs.push({ url: req.url, host: req.headers.host });
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: [{ id: 'pinned-http-proxy-model' }] }));
  });
  await new Promise((r) => httpProxy.listen(0, '127.0.0.1', r));
  const hpPort = httpProxy.address().port;
  t.after(() => new Promise((r) => { try { httpProxy.closeAllConnections?.(); } catch {} httpProxy.close(r); }));

  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
  });
  const pinnedHttpRes = await svc.fetchModels(
    { protocol: 'openai-compat', baseUrl: 'http://api.example.com/v1', useProxy: true, allowInsecureHttp: true },
    { env: { HTTP_PROXY: `http://127.0.0.1:${hpPort}` }, platform: 'linux' }
  );
  assert.equal(pinnedHttpRes.ok, true, pinnedHttpRes.error);
  assert.deepEqual(pinnedHttpRes.models, ['pinned-http-proxy-model']);
  assert.equal(seenProxyReqs.length, 1);
  assert.equal(seenProxyReqs[0].url, 'http://api.example.com/v1/models');
  assert.equal(seenProxyReqs[0].host, 'api.example.com');

  // P1-1(d): SOCKS5 via proxy-fetch.mjs tolerates pure Clash fake-ip 198.18.0.1 and rejects ECONNREFUSED
  const socksConnects = [];
  const targetSrv = http.createServer((_req, res) => {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ data: [{ id: 'socks5-fakeip-ok' }] }));
  });
  await new Promise((r) => targetSrv.listen(0, '127.0.0.1', r));
  const tPort = targetSrv.address().port;
  t.after(() => new Promise((r) => { try { targetSrv.closeAllConnections?.(); } catch {} targetSrv.close(r); }));
  const socksConns = new Set();
  const s5Srv = net.createServer((sock) => {
    socksConns.add(sock);
    sock.once('close', () => socksConns.delete(sock));
    let stage = 0;
    sock.on('data', (chunk) => {
      if (stage === 0) { stage = 1; sock.write(Buffer.from([0x05, 0x00])); return; }
      if (stage === 1) {
        stage = 2;
        const atyp = chunk[3];
        let dest = '';
        if (atyp === 0x03) dest = chunk.subarray(5, 5 + chunk[4]).toString('utf8');
        socksConnects.push({ atyp, dest });
        const up = net.connect(tPort, '127.0.0.1', () => {
          sock.write(Buffer.from([0x05, 0x00, 0x00, 0x01, 127, 0, 0, 1, 0, 80]));
          up.pipe(sock); sock.pipe(up);
        });
        socksConns.add(up);
        up.once('close', () => { socksConns.delete(up); if (!sock.destroyed) sock.destroy(); });
        up.on('error', () => sock.destroy());
      }
    });
    sock.on('error', () => {});
  });
  await new Promise((r) => s5Srv.listen(0, '127.0.0.1', r));
  const s5Port = s5Srv.address().port;
  t.after(() => new Promise((r) => { for (const c of socksConns) try { c.destroy(); } catch {} s5Srv.close(r); }));

  const svcFakeS5 = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '198.18.0.1', family: 4 }],
  });
  const s5FakeRes = await svcFakeS5.fetchModels(
    { protocol: 'openai-compat', baseUrl: 'http://fakeip-s5.example/v1', useProxy: true, allowInsecureHttp: true },
    { env: { ALL_PROXY: `socks5://127.0.0.1:${s5Port}` }, platform: 'linux' }
  );
  assert.equal(s5FakeRes.ok, true, s5FakeRes.error);
  assert.deepEqual(s5FakeRes.models, ['socks5-fakeip-ok']);
  assert.equal(socksConnects[0].atyp, 0x03);
  assert.equal(socksConnects[0].dest, 'fakeip-s5.example');

  // P1-4: legacy import changing baseUrl origin without providing new apiKey must NOT inherit old secret
  // (also rejects **** star mask sentinel as new secret)
  const dirLeg = mkTmp('prism-r2-p1-4-legacy-');
  t.after(() => fs.rmSync(dirLeg, { recursive: true, force: true }));
  const legThoughtPath = path.join(dirLeg, LEGACY_THOUGHT_FILENAME);
  fs.writeFileSync(legThoughtPath, JSON.stringify({
    mode: 'llm',
    activeProfileId: 'relay1',
    profiles: [{ id: 'relay1', name: 'Relay A', baseUrl: 'https://api-a.example.com/v1', apiKey: 'sk-secret-from-a', model: 'm1' }],
  }, null, 2), 'utf8');

  const legSvc = createLlmProfilesService({ configDir: dirLeg });
  const initialState = legSvc.getSanitizedState();
  const profBefore = initialState.profiles.find((p) => p.id === 'relay1');
  assert.equal(profBefore?.hasApiKey, true);

  // Simulate legacy file changing origin to api-b.example.com WITHOUT apiKey field
  fs.writeFileSync(legThoughtPath, JSON.stringify({
    mode: 'llm',
    activeProfileId: 'relay1',
    profiles: [{ id: 'relay1', name: 'Relay B', baseUrl: 'https://api-b.example.com/v1', model: 'm1' }],
  }, null, 2), 'utf8');
  const futureTime = new Date(Date.now() + 5000);
  fs.utimesSync(legThoughtPath, futureTime, futureTime);

  const afterOriginChange = legSvc.getSanitizedState();
  const profAfter = afterOriginChange.profiles.find((p) => p.id === 'relay1');
  assert.equal(profAfter?.baseUrl, 'https://api-b.example.com/v1');
  assert.equal(profAfter?.hasApiKey, false, 'Cross-origin legacy update without new apiKey must clear old secret');
  const diskStore = JSON.parse(fs.readFileSync(path.join(dirLeg, DEFAULT_LLM_PROFILES_FILENAME), 'utf8'));
  assert.equal(diskStore.profiles.find((p) => p.id === 'relay1')?.apiKey, '');

  // R3 P2: star-masked **** key in cross-origin legacy import must NOT be stored as literal apiKey
  fs.writeFileSync(legThoughtPath, JSON.stringify({
    mode: 'llm',
    activeProfileId: 'relay1',
    profiles: [{ id: 'relay1', name: 'Relay C', baseUrl: 'https://api-c.example.com/v1', apiKey: 'sk-****m-a', model: 'm1' }],
  }, null, 2), 'utf8');
  const futureTime2 = new Date(Date.now() + 9000);
  fs.utimesSync(legThoughtPath, futureTime2, futureTime2);
  const afterStarMask = legSvc.getSanitizedState();
  assert.equal(afterStarMask.profiles.find((p) => p.id === 'relay1')?.hasApiKey, false);
  const diskStore2 = JSON.parse(fs.readFileSync(path.join(dirLeg, DEFAULT_LLM_PROFILES_FILENAME), 'utf8'));
  assert.equal(diskStore2.profiles.find((p) => p.id === 'relay1')?.apiKey, '');
});

test('testProfile classifies aborted/timed-out probe as code="timeout" rather than network_unreachable', async (t) => {
  const dir = mkTmp('prism-llm-timeout-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
    fetchImpl: async (_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(Object.assign(new Error('The operation was aborted due to timeout'), { name: 'AbortError' }));
      }, { once: true });
    }),
  });
  const res = await svc.testProfile(
    { protocol: 'openai-compat', baseUrl: 'https://api.example.com/v1', apiKey: 'sk-timeout-test' },
    { timeoutMs: 20 }
  );
  assert.equal(res.ok, false);
  assert.equal(res.code, 'timeout');
});

test('Google endpoint protocol inference: /v1beta/openai uses Bearer while /v1beta uses x-goog-api-key', async (t) => {
  const dir = mkTmp('prism-llm-google-protocol-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const svc = createLlmProfilesService({ configDir: dir });

  // 1) OpenAI-compatible route (no explicit protocol) must infer openai-compat and use Authorization: Bearer.
  const openaiSaved = svc.saveProfile({
    id: 'google-openai',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    apiKey: 'AIza-openai-route-key',
  });
  assert.equal(openaiSaved.ok, true);
  assert.equal(svc.loadStore().profiles.find((p) => p.id === 'google-openai')?.protocol, 'openai-compat');

  const openaiCalls = [];
  const openaiModels = await svc.fetchModels('google-openai', {
    skipDnsLookup: true,
    fetchImpl: async (url, init) => {
      openaiCalls.push({ url, headers: init.headers });
      return { ok: true, status: 200, text: async () => '{"data":[{"id":"gemini-2.5-pro"}]}' };
    },
  });
  assert.equal(openaiModels.ok, true);
  assert.deepEqual(openaiModels.models, ['gemini-2.5-pro']);
  const openaiCall = openaiCalls.at(-1);
  assert.match(openaiCall.url, /\/v1beta\/openai\/models$/);
  assert.equal(openaiCall.headers.Authorization, 'Bearer AIza-openai-route-key');
  assert.equal(openaiCall.headers['x-goog-api-key'], undefined);

  // 2) Native Gemini route must infer gemini and use x-goog-api-key (no Bearer).
  const geminiSaved = svc.saveProfile({
    id: 'google-gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    apiKey: 'AIza-gemini-route-key',
  });
  assert.equal(geminiSaved.ok, true);
  assert.equal(svc.loadStore().profiles.find((p) => p.id === 'google-gemini')?.protocol, 'gemini');

  const geminiCalls = [];
  const geminiModels = await svc.fetchModels('google-gemini', {
    skipDnsLookup: true,
    fetchImpl: async (url, init) => {
      geminiCalls.push({ url, headers: init.headers });
      return { ok: true, status: 200, text: async () => '{"models":[{"name":"models/gemini-2.5-flash"}]}' };
    },
  });
  assert.equal(geminiModels.ok, true);
  assert.deepEqual(geminiModels.models, ['gemini-2.5-flash']);
  const geminiCall = geminiCalls.at(-1);
  assert.match(geminiCall.url, /\/v1beta\/models$/);
  assert.equal(geminiCall.headers['x-goog-api-key'], 'AIza-gemini-route-key');
  assert.equal(geminiCall.headers.Authorization, undefined);
});

test('llm-profiles-ops has no translator-service coupling and requestModelsViaProxy fails closed on unsafe targets', async () => {
  const opsSource = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'llm-profiles-ops.mjs'), 'utf8');
  assert.equal(/translator-service/.test(opsSource), false, 'llm-profiles-ops.mjs must not reference translator-service');

  const proxy = { protocol: 'http:', hostname: '127.0.0.1', port: 7890 };
  await assert.rejects(
    () => requestModelsViaProxy('http://api.example.com/v1/models', {}, '93.184.216.34', { proxy }),
    (err) => err?.code === 'proxy_error' && /Plain HTTP requires allowInsecureHttp/.test(err.message),
  );
  await assert.rejects(
    () => requestModelsViaProxy('https://api.example.com/v1/models', {}, '10.0.0.1', { proxy }),
    (err) => err?.code === 'proxy_error' && /SSRF/.test(err.message),
  );
});

test('inferProtocol via saveProfile handles trailing DNS root dot and rejects substring host spoofing', (t) => {
  const dir = mkTmp('prism-llm-trailing-dot-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const svc = createLlmProfilesService({ configDir: dir });

  assert.equal(svc.saveProfile({ id: 'ant-dot', baseUrl: 'https://api.anthropic.com./v1', apiKey: 'sk-ant-dot-123456' }).ok, true);
  assert.equal(svc.saveProfile({ id: 'gem-dot', baseUrl: 'https://generativelanguage.googleapis.com./v1beta', apiKey: 'AIza-gem-dot-123456' }).ok, true);
  assert.equal(svc.saveProfile({ id: 'gem-oai-dot', baseUrl: 'https://generativelanguage.googleapis.com./v1beta/openai', apiKey: 'AIza-oai-dot-123456' }).ok, true);
  assert.equal(svc.saveProfile({ id: 'spoof-host', baseUrl: 'https://api.anthropic.com.evil.example/v1', apiKey: 'sk-spoof-123456' }).ok, true);

  const profiles = svc.loadStore().profiles;
  assert.equal(profiles.find((p) => p.id === 'ant-dot')?.protocol, 'anthropic');
  assert.equal(profiles.find((p) => p.id === 'gem-dot')?.protocol, 'gemini');
  assert.equal(profiles.find((p) => p.id === 'gem-oai-dot')?.protocol, 'openai-compat');
  assert.equal(profiles.find((p) => p.id === 'spoof-host')?.protocol, 'openai-compat');
});

test('Issue #347: LlmProfilesService preserves custom routes without /v1 and probes bare-origin /models with 404 /v1/models fallback', async (t) => {
  const dir = mkTmp('prism-llm-347-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const svc = createLlmProfilesService({
    configDir: dir,
    dnsLookup: async () => [{ address: '93.184.216.34', family: 4 }],
  });

  const sBare = svc.saveProfile({ id: 'bare', name: 'Bare', baseUrl: 'https://relay.example.com/', apiKey: 'sk-bare-123456' });
  const sV3 = svc.saveProfile({ id: 'v3', name: 'V3', baseUrl: 'https://relay.example.com/api/v3/', apiKey: 'sk-v3-123456' });
  const sAnthV3 = svc.saveProfile({ id: 'ant-v3', name: 'AnthV3', protocol: 'anthropic', baseUrl: 'https://anth.example.com/api/v3/', apiKey: 'sk-ant-123456' });
  assert.equal(sBare.profile.baseUrl, 'https://relay.example.com');
  assert.equal(sV3.profile.baseUrl, 'https://relay.example.com/api/v3');
  assert.equal(sAnthV3.profile.baseUrl, 'https://anth.example.com/api/v3');

  const hitUrls = [];
  const fetchImpl = async (url) => {
    hitUrls.push(url);
    if (url === 'https://relay.example.com/models') {
      return { ok: false, status: 404, text: async () => 'not found' };
    }
    return {
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ data: [{ id: 'm-ok' }] }),
    };
  };

  const rV3 = await svc.fetchModels('v3', { fetchImpl });
  assert.equal(rV3.ok, true);
  assert.equal(rV3.endpoint, 'https://relay.example.com/api/v3/models');

  const rAnthV3 = await svc.fetchModels('ant-v3', { fetchImpl });
  assert.equal(rAnthV3.ok, true);
  assert.equal(rAnthV3.endpoint, 'https://anth.example.com/api/v3/models');

  const rBare = await svc.fetchModels('bare', { fetchImpl });
  assert.equal(rBare.ok, true);
  assert.equal(rBare.endpoint, 'https://relay.example.com/v1/models');
  assert.equal(svc.loadStore().profiles.find((p) => p.id === 'bare')?.baseUrl, 'https://relay.example.com');
  assert.deepEqual(hitUrls, [
    'https://relay.example.com/api/v3/models',
    'https://anth.example.com/api/v3/models',
    'https://relay.example.com/models',
    'https://relay.example.com/v1/models',
  ]);
});

test('Profile probe passes all validated dual-stack addresses with autoSelectFamily while keeping DNS single-lookup', async () => {
  const tmpDir = mkTmp('ag-prism-dual-pin-');
  try {
    const svc = createLlmProfilesService({ configDir: tmpDir });
    let dnsCalls = 0;
    let capturedOpts = null;
    const res = await svc.testProfile(
      { protocol: 'openai-compat', baseUrl: 'https://dual.example/v1', apiKey: 'sk-dual-123456', useProxy: false },
      {
        dnsLookup: async () => {
          dnsCalls += 1;
          return [
            { address: '2606:4700::6812:b42', family: 6 },
            { address: '104.18.10.66', family: 4 },
          ];
        },
        requestImpl: (reqOpts, onRes) => {
          capturedOpts = reqOpts;
          const req = new EventEmitter();
          req.destroy = () => {};
          req.end = () => {
            const incoming = new EventEmitter();
            incoming.statusCode = 200;
            incoming.complete = true;
            incoming.resume = () => {};
            incoming.destroy = () => {};
            process.nextTick(() => onRes(incoming));
          };
          return req;
        },
      }
    );
    assert.equal(res.ok, true);
    assert.equal(dnsCalls, 1);
    assert.equal(capturedOpts.autoSelectFamily, true);
    assert.equal(capturedOpts.autoSelectFamilyAttemptTimeout, 250);
    assert.equal(capturedOpts.headers.Host, 'dual.example');
    assert.equal(capturedOpts.servername, 'dual.example');
    const allAddrs = await new Promise((resolve, reject) =>
      capturedOpts.lookup('dual.example', { all: true }, (err, list) => (err ? reject(err) : resolve(list)))
    );
    assert.deepEqual(allAddrs, [
      { address: '2606:4700::6812:b42', family: 6 },
      { address: '104.18.10.66', family: 4 },
    ]);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
