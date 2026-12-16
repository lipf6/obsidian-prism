import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

import { TrajectoryJson } from '../vendor/pulse-dashboard/sidecars/panel/trajectory-json.mjs';
import {
  buildRendererRpcExpression,
  normalizeRendererUserStatus,
  normalizeRendererTrajectory,
  extractModelLabelMap,
  extractModelEnums,
} from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import {
  canonicalModelBase,
  detectRouteMismatch,
  trajectoryMetrics,
} from '../vendor/pulse-dashboard/sidecars/panel/metrics.mjs';
import { contextMetrics, modelContextCapacity, safeContext } from '../vendor/pulse-dashboard/sidecars/panel/context.mjs';
import { safeMetrics, reconcileMetrics } from '../vendor/pulse-dashboard/sidecars/panel/history.mjs';
import { MetricsStore } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import { usageRecords } from '../vendor/pulse-dashboard/sidecars/panel/usage.mjs';
import { DiskStatistics } from '../vendor/pulse-dashboard/sidecars/panel/disk-statistics.mjs';
import { buildMetricsBindingReply } from '../src/daemon/metrics-delta.mjs';

const require = createRequire(import.meta.url);
const usageCore = require('../usage-core.js');
const CID = '12345678-1234-4123-8123-123456789abc';

test('S109-2: canonicalModelBase & zero-false-positive detectRouteMismatch across variants and cross-routes', () => {
  assert.equal(canonicalModelBase('Gemini 4 Neon (Default)'), 'gemini 4 neon');
  assert.equal(canonicalModelBase('Claude Sonnet 4.6 (Thinking)'), 'claude sonnet 4 6');
  assert.equal(canonicalModelBase('claude-opus-4-6-thinking'), 'claude opus 4 6');

  // Zero false positives on same model variants / Auto / missing / opaque IDs
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (High)', routedModel: 'gemini-4-neon-xhigh' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (Default)', routedModel: 'gemini-4-carbon-thinking' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Claude Sonnet 4.6 (Thinking)', routedModel: 'claude-sonnet-4-6-20250514' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Claude Opus 4.6 (Thinking) [200K]', routedModel: 'MODEL_PLACEHOLDER_M26' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Auto', routedModel: 'claude-sonnet-4-6' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (High)', routedModel: null }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (High)', routedModel: '1427' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (High)', routedModel: 'opaque-internal-v2' }), false);

  // Genuine cross-family, gray-test suffixes, non-public enum & explicit flag mismatches return true
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (High)', routedModel: 'claude-sonnet-4-6' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Claude Sonnet 4.6', routedModel: 'gemini-3.8-flash' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (High)', routedModel: 'gemini-3.8-flash' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (High)', routedModel: 'gemini-4-carbon-tiered' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (High)', routedModel: 'gemini-4-carbon-canary' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (High)', routedModel: 'gemini-4-carbon-exp' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (High)', routedModel: 'gemini-4-carbon-preview' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (High)', routedModel: 'gemini-4-carbon-ab' }), true);
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Carbon (High)',
      routedModel: 'gemini-4-carbon',
      modelEnum: 'MODEL_GEMINI_4_CARBON_SHADOW',
      knownModelEnums: new Map([['1035', 'MODEL_GEMINI_4_CARBON_HIGH']]),
    }),
    true
  );
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Carbon (High)',
      routedModel: 'gemini-4-carbon',
      modelEnum: 'MODEL_PLACEHOLDER_M427',
      knownModelEnums: new Map([['1035', 'MODEL_GEMINI_4_CARBON_HIGH']]),
    }),
    false
  );
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Carbon (High)',
      routedModel: 'gemini-4-carbon',
      modelEnum: 'MODEL_GEMINI_4_CARBON_HIGH',
      knownModelEnums: new Map([['1035', 'MODEL_GEMINI_4_CARBON_HIGH']]),
    }),
    false
  );
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (High)', routedModel: '', customMetadata: { used_claude: 'true' } }), true);
  // Session-sticky used_claude / used_non_gemini_model must NOT false-alarm when current step proves Google Gemini
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Neon (High)',
      routedModel: 'gemini-4-neon',
      apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
      customMetadata: { used_claude: 'true', used_non_gemini_model: 'true' },
    }),
    false
  );
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Neon (High)',
      routedModel: 'MODEL_PLACEHOLDER_M535',
      modelEnum: 'MODEL_PLACEHOLDER_M535',
      knownModelEnums: new Set(['MODEL_PLACEHOLDER_M535']),
      apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
      customMetadata: { used_claude: 'true' },
    }),
    false
  );
  // Generic selected "Gemini 4" allows concrete routed tier, but specific "Gemini 4 Neon" downgraded to stripped "gemini-4" is flagged
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4', routedModel: 'gemini-4-neon' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (High)', routedModel: 'gemini-4' }), true);

  // Secondary-account switch guard: GetUserStatus lacks higher-tier Gemini enum, but request/response confirm matching non-gray Gemini model -> NO false-positive
  const lowerAccountEnums = new Map([['1026', 'MODEL_GEMINI_3_8_FLASH_HIGH']]);
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Neon (High)',
      routedModel: 'gemini-4-neon',
      modelEnum: 'MODEL_GEMINI_4_NEON_HIGH',
      knownModelEnums: lowerAccountEnums,
      requestedEnum: 'MODEL_GEMINI_4_NEON_HIGH',
    }),
    false
  );
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Neon (High)',
      routedModel: 'gemini-4-neon',
      modelEnum: 'MODEL_GEMINI_4_NEON_HIGH',
      knownModelEnums: lowerAccountEnums,
    }),
    false
  );
  assert.equal(
    detectRouteMismatch({
      selectedModel: null,
      routedModel: 'gemini-4-neon',
      modelEnum: 'MODEL_GEMINI_4_NEON_HIGH',
      knownModelEnums: lowerAccountEnums,
      apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
      requestedEnum: 'MODEL_GEMINI_4_NEON_HIGH',
    }),
    false
  );
  // Unknown non-Gemini enum, gray suffix on enum/routed/selected, or cross-family mismatch MUST still flag true
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Neon (High)',
      routedModel: 'gemini-4-neon-exp',
      modelEnum: 'MODEL_GEMINI_4_NEON_HIGH',
      knownModelEnums: lowerAccountEnums,
      requestedEnum: 'MODEL_GEMINI_4_NEON_HIGH',
    }),
    true
  );
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Neon (High)',
      routedModel: 'gemini-4-neon',
      modelEnum: 'MODEL_GEMINI_4_NEON_CANARY',
      knownModelEnums: lowerAccountEnums,
      requestedEnum: 'MODEL_GEMINI_4_NEON_CANARY',
    }),
    true
  );
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Claude Sonnet 4.6',
      routedModel: 'gemini-4-neon',
      modelEnum: 'MODEL_GEMINI_4_NEON_HIGH',
      knownModelEnums: lowerAccountEnums,
      requestedEnum: 'MODEL_GEMINI_4_NEON_HIGH',
    }),
    true
  );
  assert.equal(
    detectRouteMismatch({
      selectedModel: 'Gemini 4 Neon (High)',
      routedModel: 'claude-sonnet-4-6',
      modelEnum: 'MODEL_PLACEHOLDER_M530',
      knownModelEnums: lowerAccountEnums,
      requestedEnum: 'MODEL_PLACEHOLDER_M530',
    }),
    true
  );
});

test('S109-2: TrajectoryJson, RPC adapter, normalizers, MetricsStore, metrics-delta & usage ledger dual-track passthrough', async (t) => {
  // 1) TrajectoryJson retains responseModelFull + customMetadata scalars and drops prompt-like custom keys
  const proj = new TrajectoryJson();
  proj.write(JSON.stringify({
    trajectory: {
      cascadeId: CID,
      steps: [{ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: { seconds: 1000, nanos: 0 } } }],
      generatorMetadata: [{
        stepIndices: [0],
        chatModel: {
          model: 1035,
          responseModel: 'claude-sonnet-4-6',
          responseModelFull: 'claude-sonnet-4-6-20250514',
          customMetadata: { used_claude: 'true', used_non_gemini_model: 'true', model_enum: 'MODEL_PLACEHOLDER_M35', secretPrompt: 'DROP' },
          usage: { inputTokens: '2000', outputTokens: '300', cacheReadTokens: '18000', apiProvider: 26, responseId: 'r1' },
        },
      }],
    },
  }));
  const projected = proj.end();
  const pChat = projected.trajectory.generatorMetadata[0].chatModel;
  assert.equal(pChat.responseModelFull, 'claude-sonnet-4-6-20250514');
  assert.equal(pChat.customMetadata.model_enum, 'MODEL_PLACEHOLDER_M35');
  assert.equal(pChat.customMetadata.secretPrompt, undefined);

  // 2) Renderer RPC GetUserStatus accepts modelOrAlias.model flat shape & extractModelEnums works
  const fakeUserStatusRaw = {
    userStatus: {
      email: 'dev@example.com',
      cascadeModelConfigData: {
        clientModelConfigs: [
          { label: 'Gemini 4 Neon (High)', modelId: 'MODEL_GEMINI_4_NEON_HIGH', modelOrAlias: { model: 1035 } },
        ],
      },
    },
  };
  const rpcSb = {
    Date, Math, Number, String, Boolean, Array, Object, Map, Set, WeakRef, JSON, RegExp, Promise,
    document: {
      getElementById: () => ({
        __reactContainer$test: {
          memoizedProps: {
            value: {
              getUserStatus: async () => fakeUserStatusRaw,
              getCascadeTrajectory: async () => projected,
            },
          },
          child: null,
          sibling: null,
        },
      }),
    },
    location: { href: 'http://localhost/' },
  };
  rpcSb.globalThis = rpcSb;
  rpcSb.window = rpcSb;

  const userRes = await vm.runInNewContext(buildRendererRpcExpression('GetUserStatus', {}), rpcSb);
  assert.equal(userRes.ok, true);
  const normUser = normalizeRendererUserStatus(userRes.data);
  const labelMap = extractModelLabelMap(normUser);
  const enumMap = extractModelEnums(normUser);
  assert.equal(labelMap.get('1035'), 'Gemini 4 Neon (High)');
  assert.equal(enumMap.get('1035'), 'MODEL_GEMINI_4_NEON_HIGH');

  const trajRpc = await vm.runInNewContext(buildRendererRpcExpression('GetCascadeTrajectory', { cascadeId: CID }), rpcSb);
  assert.equal(trajRpc.ok, true);
  const normTraj = normalizeRendererTrajectory(trajRpc.data, CID, labelMap);
  const normChat = normTraj.trajectory.generatorMetadata[0].chatModel;
  // modelDisplayName must NOT be synthesized from labelMap; selectedModel carries labelMap selection
  assert.equal(normChat.modelDisplayName, undefined);
  assert.equal(normChat.selectedModel, 'Gemini 4 Neon (High)');
  assert.equal(normChat.responseModelFull, 'claude-sonnet-4-6-20250514');
  assert.equal(normChat.customMetadata.model_enum, 'MODEL_PLACEHOLDER_M35');

  // 3) trajectoryMetrics computes routedModel, selectedModel, modelEnum, routeMismatch, cache rates & safeContext parity
  const met = trajectoryMetrics(normTraj, null, { knownModelEnums: enumMap, knownModelLabels: labelMap });
  assert.equal(met.routedModel, 'claude-sonnet-4-6-20250514');
  assert.equal(met.selectedModel, 'Gemini 4 Neon (High)');
  assert.equal(met.modelEnum, 'MODEL_PLACEHOLDER_M35');
  assert.equal(met.routeMismatch, true);
  assert.equal(met.model, 'Claude Sonnet 4.6');
  assert.equal(met.latestCacheRate, 0.9);
  assert.equal(met.avgCacheRate, 0.9);
  assert.equal(modelContextCapacity(met.context.model), 1000000);
  assert.equal(met.context.routedModel, 'claude-sonnet-4-6-20250514');
  assert.equal(met.context.selectedModel, 'Gemini 4 Neon (High)');
  assert.equal(met.context.modelEnum, 'MODEL_PLACEHOLDER_M35');
  assert.equal(met.context.routeMismatch, true);
  assert.deepEqual(safeContext(met.context), met.context);

  const safeHist = safeMetrics(met, CID);
  assert.equal(safeHist.routedModel, 'claude-sonnet-4-6-20250514');
  assert.equal(safeHist.selectedModel, 'Gemini 4 Neon (High)');
  assert.equal(safeHist.modelEnum, 'MODEL_PLACEHOLDER_M35');
  assert.equal(safeHist.routeMismatch, true);
  assert.equal(safeHist.latestCacheRate, 0.9);
  assert.equal(safeHist.avgCacheRate, 0.9);
  assert.equal(reconcileMetrics(null, met).routedModel, 'claude-sonnet-4-6-20250514');

  // 4) Opaque internal routedModel falls back to selectedModel for capacity without breaking modelContextCapacity
  const opaqueRes = trajectoryMetrics({
    trajectory: {
      cascadeId: CID,
      steps: [{ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-07T00:00:00Z' } }],
      generatorMetadata: [{
        stepIndices: [0],
        chatModel: {
          selectedModel: 'Gemini 4 Argon (High)',
          responseModel: 'rev19-uic3-internal',
          usage: { inputTokens: '5000', outputTokens: '200', cacheReadTokens: '45000', apiProvider: 24, responseId: 'op1' },
        },
      }],
    },
  });
  assert.equal(opaqueRes.routeMismatch, false);
  assert.equal(opaqueRes.routedModel, 'rev19-uic3-internal');
  assert.equal(opaqueRes.selectedModel, 'Gemini 4 Argon (High)');
  assert.equal(opaqueRes.model, 'Gemini 4 Argon (High)');
  assert.equal(opaqueRes.context.maxTokens, 1048576);

  // 5) metrics-delta picks up routeMismatch / routedModel / cacheRate transitions cleanly
  const baseSnap = { connection: 'live', speed: met, groups: [] };
  const firstReply = buildMetricsBindingReply(baseSnap, { lastSig: 'none' });
  const mutatedReply = buildMetricsBindingReply(
    { ...baseSnap, speed: { ...met, latestCacheRate: 0.5, routeMismatch: false } },
    { lastSig: firstReply.sig }
  );
  assert.notEqual(mutatedReply.unchanged, true);

  // 6) usage.mjs normalizes slug via formatModelName (#403) while usage-core preserves raw key & coalesces on aggregateUsageRollup
  const uRows = usageRecords({
    trajectory: {
      steps: [{ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-07T00:00:00.000Z' } }],
      generatorMetadata: [{
        stepIndices: [0],
        chatModel: {
          modelDisplayName: 'Gemini 4 Neon (High)',
          responseModel: 'claude-sonnet-4-6',
          responseModelFull: 'claude-sonnet-4-6-20250514',
          usage: { inputTokens: '100', outputTokens: '20', responseId: 'u-full' },
        },
      }],
    },
  }, CID);
  assert.equal(uRows[0].model, 'Claude Sonnet 4.6');
  const ucRec = usageCore.analyzeTrajectoryForUsage({
    trajectory: {
      steps: [{ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-07T00:00:00.000Z' } }],
      generatorMetadata: [{
        stepIndices: [0],
        chatModel: {
          modelDisplayName: 'Gemini 4 Neon (High)',
          responseModel: 'claude-sonnet-4-6',
          responseModelFull: 'claude-sonnet-4-6-20250514',
          usage: { inputTokens: 100, outputTokens: 20 },
        },
      }],
    },
  }, {}, CID);
  assert.ok(ucRec.days['2026-12-07'].models['claude-sonnet-4-6-20250514']);
  const coalesced = usageCore.aggregateUsageRollup(
    [
      {
        cascadeId: 'coalesce-1',
        stepCount: 2,
        lastModifiedSec: 1765065600,
        subagent: false,
        calls: 2,
        days: {
          '2026-12-07': {
            calls: 2,
            input: 100,
            output: 20,
            cacheRead: 0,
            cacheWrite: 0,
            total: 120,
            hours: new Array(24).fill(0),
            models: {
              'gemini-4-neon': { input: 60, output: 10, cacheRead: 0, cacheWrite: 0, total: 70, calls: 1 },
              'Gemini 4 Neon': { input: 40, output: 10, cacheRead: 0, cacheWrite: 0, total: 50, calls: 1 },
            },
          },
        },
      },
    ],
    'all',
    0.1,
    false,
    new Date('2026-12-07T12:00:00Z')
  );
  assert.equal(coalesced.models.length, 1);
  assert.equal(coalesced.models[0].id, 'Gemini 4 Neon');
  assert.equal(coalesced.models[0].tokens, 120);

  // 7) MetricsStore caches knownModelEnums from GetUserStatus across transports
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'prism-store-enum-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));
  const mockClient = {
    server: { mode: 'renderer-proxy' },
    trajectory: async () => normalizeRendererTrajectory(projected, CID, labelMap),
    call: async (method) => {
      if (method === 'GetUserStatus') return normUser;
      if (method === 'RetrieveUserQuotaSummary') {
        return { response: { groups: [{ displayName: 'Claude', buckets: [{ window: '5h', remainingFraction: 0.7 }] }] } };
      }
      return {};
    },
    reader: { summaries: {} },
  };
  const store = new MetricsStore(mockClient, { dataDir: tmpDir });
  await store.refreshQuota(true);
  assert.equal(store.knownModelEnums.get('1035'), 'MODEL_GEMINI_4_NEON_HIGH');
});

test('S109-3: context numerator prioritizes valid API baseline and resists inflated rough estimation on failed/aborted/rate-limited steps', async (t) => {
  // 1) Step 0-1 succeeded (API prompt=100,000 + output=500 = 100,500), then Step 2 failed with inflated rough CWU=440,000 & CW=450,000
  const failedAfterValid = {
    status: 'CASCADE_RUN_STATUS_IDLE',
    contextWindowUsage: { estimatedTokensUsed: 440000, maxContextTokens: 512000, lastStepIndex: 2, estimatedAfterCompaction: false },
    trajectory: {
      cascadeId: CID,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: '2026-12-07T01:00:00Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: '2026-12-07T01:00:05Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_ERROR', metadata: { createdAt: '2026-12-07T01:00:10Z' } },
      ],
      generatorMetadata: [
        {
          stepIndices: [1],
          chatModel: {
            modelDisplayName: 'Gemini 4 Neon (High)',
            chatStartMetadata: { createdAt: '2026-12-07T01:00:01Z', startStepIndex: 0 },
            usage: { inputTokens: '15000', cacheReadTokens: '85000', outputTokens: '500', apiProvider: 24, responseId: 'ok-1' },
          },
        },
        {
          stepIndices: [2],
          chatModel: {
            modelDisplayName: 'Gemini 4 Neon (High)',
            chatStartMetadata: { createdAt: '2026-12-07T01:00:08Z', startStepIndex: 2, contextWindowMetadata: { estimatedTokensUsed: 450000, maxContextTokens: 512000 } },
            usage: { inputTokens: '0', cacheReadTokens: '0', outputTokens: '0', apiProvider: 24, responseId: 'err-2' },
          },
        },
      ],
    },
  };
  const failedRes = trajectoryMetrics(failedAfterValid);
  assert.equal(failedRes.context.usedTokens, 100500, 'failed/zero-prompt step must preserve prior API baseline instead of 440k/450k rough estimate');

  // 2) Aborted/cancelled step without emitting a new generator must still reject inflated failed-step CWU
  const trailingAbortedStep = {
    status: 'CASCADE_RUN_STATUS_IDLE',
    contextWindowUsage: { estimatedTokensUsed: 480000, maxContextTokens: 512000, lastStepIndex: 2, estimatedAfterCompaction: false },
    trajectory: {
      cascadeId: CID,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: '2026-12-07T01:00:00Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: '2026-12-07T01:00:05Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_CANCELLED', metadata: { createdAt: '2026-12-07T01:00:12Z' } },
      ],
      generatorMetadata: [
        {
          stepIndices: [1],
          chatModel: {
            modelDisplayName: 'Gemini 4 Neon (High)',
            chatStartMetadata: { createdAt: '2026-12-07T01:00:01Z', startStepIndex: 0 },
            usage: { inputTokens: '20000', cacheReadTokens: '100000', outputTokens: '400', apiProvider: 24, responseId: 'ok-1b' },
          },
        },
      ],
    },
  };
  const abortedRes = trajectoryMetrics(trailingAbortedStep);
  assert.equal(abortedRes.context.usedTokens, 120400, 'cancelled trailing step must preserve 120,400 valid API baseline');

  // 3) DiskStatistics incremental SQLite path matches full trajectoryMetrics.context bit-for-bit
  const dbDir = await fs.mkdtemp(path.join(os.tmpdir(), 'prism-disk-s109-'));
  t.after(() => fs.rm(dbDir, { recursive: true, force: true }));
  const ds = new DiskStatistics({ file: path.join(dbDir, 'stats.sqlite'), conversationId: CID });
  try {
    failedAfterValid.trajectory.steps.forEach((s, i) => ds.addStep(i, s));
    failedAfterValid.trajectory.generatorMetadata.forEach((g, i) => ds.addGenerator(i, g));
    const diskOut = ds.finish({
      status: failedAfterValid.status,
      numTotalSteps: failedAfterValid.trajectory.steps.length,
      numTotalGeneratorMetadata: failedAfterValid.trajectory.generatorMetadata.length,
      contextWindowUsage: failedAfterValid.contextWindowUsage,
    });
    assert.deepEqual(diskOut.metrics.context, failedRes.context);
    assert.deepEqual(safeContext(failedRes.context), failedRes.context);
  } finally {
    ds.close();
  }
});

test('#352: post-compaction Path 3 falls back to lastActiveAt when createdAt is undefined and never reverts to pre-compaction baseline across failed steps', async (t) => {
  const t0 = '2026-12-08T10:00:00.000Z';
  const tCp = '2026-12-08T10:01:00.000Z';
  const tErr = '2026-12-08T10:01:20.000Z';
  const tNext = '2026-12-08T10:02:00.000Z';
  const tRecover = '2026-12-08T10:03:00.000Z';
  const preGen = {
    stepIndices: [1],
    chatModel: {
      modelDisplayName: 'Gemini 4 Neon (High)',
      chatStartMetadata: { createdAt: t0, startStepIndex: 0, contextWindowMetadata: { estimatedTokensUsed: 450000, maxContextTokens: 512000 } },
      usage: { inputTokens: '450000', cacheReadTokens: '0', outputTokens: '500', apiProvider: 24, responseId: 'pre-352' },
    },
  };
  const cpStep = {
    type: 'CORTEX_STEP_TYPE_CHECKPOINT',
    status: 'CORTEX_STEP_STATUS_DONE',
    metadata: { createdAt: tCp, completedAt: tCp },
    checkpoint: { checkpointIndex: 1, intentOnly: false, summaryTokens: 20000 },
  };
  const preSteps = [
    { type: 'CORTEX_STEP_TYPE_USER_INPUT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: t0 } },
    { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: t0, completedAt: t0 } },
    cpStep,
  ];

  // A) normal -> /compact (Path 2) -> normal turn with createdAt=undefined and no cwu (daemon-json)
  const postCompactEst = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: preSteps.length,
    trajectory: { cascadeId: CID, steps: preSteps, generatorMetadata: [preGen] },
  });
  assert.equal(postCompactEst.context.compacted, true);
  assert.equal(postCompactEst.context.sampledAt, tCp);
  assert.ok(postCompactEst.context.usedTokens < 40000);

  const postNoCreatedAt = {
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 5,
    trajectory: {
      cascadeId: CID,
      steps: [
        ...preSteps,
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: tNext } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: tNext, completedAt: tNext } },
      ],
      generatorMetadata: [
        preGen,
        {
          stepIndices: [4],
          chatModel: {
            modelDisplayName: 'Gemini 4 Neon (High)',
            chatStartMetadata: { startStepIndex: 3 },
            usage: { inputTokens: '4400', cacheReadTokens: '27600', outputTokens: '400', apiProvider: 24, responseId: 'post-352' },
          },
        },
      ],
    },
  };
  const postRes = trajectoryMetrics(postNoCreatedAt);
  assert.equal(postRes.context.usedTokens, 32400);
  assert.equal(postRes.context.compacted, undefined);
  assert.equal(postRes.context.sampledAt, tNext, 'Path 3 must fall back to lastActiveAt (>= compaction.timeIso) when chatStartMetadata.createdAt is undefined');
  assert.ok(Date.parse(postRes.context.sampledAt) >= Date.parse(postCompactEst.context.sampledAt));

  // Verify DiskStatistics bit-for-bit parity on postNoCreatedAt
  const dbDir = await fs.mkdtemp(path.join(os.tmpdir(), 'prism-disk-352-'));
  t.after(() => fs.rm(dbDir, { recursive: true, force: true }));
  const ds = new DiskStatistics({ file: path.join(dbDir, 'stats.sqlite'), conversationId: CID });
  try {
    postNoCreatedAt.trajectory.steps.forEach((s, i) => ds.addStep(i, s));
    postNoCreatedAt.trajectory.generatorMetadata.forEach((g, i) => ds.addGenerator(i, g));
    const diskOut = ds.finish({
      status: postNoCreatedAt.status,
      numTotalSteps: postNoCreatedAt.trajectory.steps.length,
      numTotalGeneratorMetadata: postNoCreatedAt.trajectory.generatorMetadata.length,
    });
    assert.deepEqual(diskOut.metrics.context, postRes.context);
  } finally {
    ds.close();
  }

  // B1) /compact -> failed step WITH generatorMetadata & inflated cw (no cwu): must preserve compaction estimate, NEVER revert to pre-compact 450k
  const errStep = { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_ERROR', metadata: { createdAt: tErr, completedAt: tErr } };
  const errGen = {
    stepIndices: [3],
    chatModel: {
      modelDisplayName: 'Gemini 4 Neon (High)',
      chatStartMetadata: { startStepIndex: 3, contextWindowMetadata: { estimatedTokensUsed: 460000, maxContextTokens: 512000 } },
      usage: { inputTokens: '0', cacheReadTokens: '0', outputTokens: '0', apiProvider: 24, responseId: 'err-352' },
    },
  };
  const compactThenFail = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 4,
    trajectory: { cascadeId: CID, steps: [...preSteps, errStep], generatorMetadata: [preGen, errGen] },
  });
  assert.equal(compactThenFail.context.compacted, true, 'Failed step after /compact must not hide compaction checkpoint');
  assert.ok(compactThenFail.context.usedTokens < 40000, `Expected post-compaction estimate instead of 450k/460k, got ${compactThenFail.context.usedTokens}`);
  assert.equal(compactThenFail.context.sampledAt, tCp);

  // B2) /compact -> failed step -> valid post-compaction API turn (createdAt=undefined) cleanly reports fresh tokens and lastActiveAt
  const recoveredRes = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 6,
    trajectory: {
      cascadeId: CID,
      steps: [
        ...preSteps,
        errStep,
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: tRecover } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: tRecover, completedAt: tRecover } },
      ],
      generatorMetadata: [
        preGen,
        errGen,
        {
          stepIndices: [5],
          chatModel: {
            modelDisplayName: 'Gemini 4 Neon (High)',
            chatStartMetadata: { startStepIndex: 4 },
            usage: { inputTokens: '3500', cacheReadTokens: '24500', outputTokens: '500', apiProvider: 24, responseId: 'rec-352' },
          },
        },
      ],
    },
  });
  assert.equal(recoveredRes.context.usedTokens, 28500);
  assert.equal(recoveredRes.context.compacted, undefined);
  assert.equal(recoveredRes.context.sampledAt, tRecover);

  // B3) Post-compaction valid turn without cw followed by another failed step still preserves post-compaction 28.5k (never rolls back to pre-compaction 450k cw)
  const postThenFailRes = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 7,
    trajectory: {
      cascadeId: CID,
      steps: [
        ...preSteps,
        errStep,
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: tRecover } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: tRecover, completedAt: tRecover } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_ERROR', metadata: { createdAt: '2026-12-08T10:03:20.000Z', completedAt: '2026-12-08T10:03:20.000Z' } },
      ],
      generatorMetadata: [
        preGen,
        errGen,
        {
          stepIndices: [5],
          chatModel: {
            modelDisplayName: 'Gemini 4 Neon (High)',
            chatStartMetadata: { startStepIndex: 4 },
            usage: { inputTokens: '3500', cacheReadTokens: '24500', outputTokens: '500', apiProvider: 24, responseId: 'rec-352' },
          },
        },
        {
          stepIndices: [6],
          chatModel: {
            modelDisplayName: 'Gemini 4 Neon (High)',
            chatStartMetadata: { startStepIndex: 6, contextWindowMetadata: { estimatedTokensUsed: 470000, maxContextTokens: 512000 } },
            usage: { inputTokens: '0', cacheReadTokens: '0', outputTokens: '0', apiProvider: 24, responseId: 'err2-352' },
          },
        },
      ],
    },
  });
  assert.equal(postThenFailRes.context.usedTokens, 28500, 'Post-compaction failure must keep 28.5k API baseline instead of pre-compaction 450k cw');
});

test('Secondary-account switch via trajectoryMetrics: missing higher-tier Gemini enum with matching chat.model does not flag routeMismatch, while gray suffix flags true', () => {
  const lowerEnums = new Map([['1026', 'MODEL_GEMINI_3_8_FLASH_HIGH']]);
  const lowerLabels = new Map([['1026', 'Gemini 3.8 Flash (High)']]);
  const baseSteps = [
    { type: 'CORTEX_STEP_TYPE_USER_INPUT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: '2026-12-09T10:00:00.000Z' } },
    { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: '2026-12-09T10:00:01.000Z', completedAt: '2026-12-09T10:00:03.000Z' } },
  ];

  const validRes = trajectoryMetrics(
    {
      status: 'CASCADE_RUN_STATUS_IDLE',
      numTotalSteps: 2,
      trajectory: {
        cascadeId: CID,
        steps: baseSteps,
        generatorMetadata: [{
          stepIndices: [1],
          chatModel: {
            model: 'MODEL_GEMINI_4_NEON_HIGH',
            selectedModel: 'Gemini 4 Neon (High)',
            responseModelFull: 'gemini-4-neon',
            customMetadata: { model_enum: 'MODEL_GEMINI_4_NEON_HIGH' },
            usage: { inputTokens: '1200', outputTokens: '200', cacheReadTokens: '800', apiProvider: 24, responseId: 'sec-1' },
          },
        }],
      },
    },
    { knownModelEnums: lowerEnums, knownModelLabels: lowerLabels }
  );
  assert.equal(validRes.routeMismatch, false, 'secondary account missing higher-tier Gemini enum must not trigger false routeMismatch');

  const grayRes = trajectoryMetrics(
    {
      status: 'CASCADE_RUN_STATUS_IDLE',
      numTotalSteps: 2,
      trajectory: {
        cascadeId: CID,
        steps: baseSteps,
        generatorMetadata: [{
          stepIndices: [1],
          chatModel: {
            model: 'MODEL_GEMINI_4_NEON_EXP',
            selectedModel: 'Gemini 4 Neon (High)',
            responseModelFull: 'gemini-4-neon-exp',
            customMetadata: { model_enum: 'MODEL_GEMINI_4_NEON_EXP' },
            usage: { inputTokens: '1200', outputTokens: '200', cacheReadTokens: '800', apiProvider: 24, responseId: 'sec-2' },
          },
        }],
      },
    },
    { knownModelEnums: lowerEnums, knownModelLabels: lowerLabels }
  );
  assert.equal(grayRes.routeMismatch, true, 'gray suffix must still flag routeMismatch even on secondary account');
});

test('-tiered 3-gate routing: non-fixed-tier same-family -tiered passes, while explicit tier drops, cross-family, used_claude, and canary/exp stay flagged', () => {
  assert.equal(detectRouteMismatch({ selectedModel: null, routedModel: 'gemini-4-neon-tiered' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon', routedModel: 'gemini-4-neon-tiered' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon', modelEnum: 'MODEL_GEMINI_4_NEON_TIERED' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (Default)', routedModel: 'gemini-4-carbon-tiered' }), false);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon', routedModel: 'gemini-4-neon-tiered', customMetadata: [{ key: 'used_gemini', value: 'true' }] }), false);

  // Explicit fixed tier dropped to -tiered MUST still warn
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Carbon (High)', routedModel: 'gemini-4-carbon-tiered' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (Low)', routedModel: 'gemini-4-neon-tiered' }), true);

  // Cross-family, used_claude downgrade, and gray -canary/-exp/-preview/-ab MUST still warn
  assert.equal(detectRouteMismatch({ selectedModel: 'Claude Opus 4.6', routedModel: 'gemini-4-neon-tiered' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon', routedModel: 'claude-sonnet-4-6', customMetadata: { used_claude: 'true' } }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon', routedModel: '', customMetadata: { used_claude: 'true' } }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon', routedModel: 'gemini-4-neon-canary' }), true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon', routedModel: 'gemini-4-neon-exp' }), true);
});
