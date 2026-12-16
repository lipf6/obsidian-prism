import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  canonicalModelBase,
  requestCacheMetrics,
  trajectoryMetrics,
} from '../vendor/pulse-dashboard/sidecars/panel/metrics.mjs';
import { DiskStatistics } from '../vendor/pulse-dashboard/sidecars/panel/disk-statistics.mjs';
import { SessionHistory, safeMetrics, reconcileMetrics } from '../vendor/pulse-dashboard/sidecars/panel/history.mjs';
import { normalizeRendererTrajectory } from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { taskRecords, aggregateTaskUsage, safeTaskUsage } from '../vendor/pulse-dashboard/sidecars/panel/task-usage.mjs';
import { usageRecords } from '../vendor/pulse-dashboard/sidecars/panel/usage.mjs';
import { computeMetricsSnapshotSig } from '../src/daemon/metrics-delta.mjs';
import { contextMetrics, modelContextCapacity, modelContextReference, safeContext } from '../vendor/pulse-dashboard/sidecars/panel/context.mjs';

const require = createRequire(import.meta.url);

function makeGen(opts = {}) {
  const {
    stepIndices = [0],
    model = 'Gemini 4 Neon (High)',
    responseModel = 'gemini-4-neon',
    provider = 'API_PROVIDER_GOOGLE_GEMINI',
    cacheReadTokens = 18000,
    cacheWriteTokens = 0,
    thinkingOutputTokens = 400,
    responseOutputTokens = 200,
    ttft = 4,
    stream = 3,
    responseId,
  } = opts;
  const inputTokens = Object.hasOwn(opts, 'inputTokens') ? opts.inputTokens : 2000;
  const outputTokens = Object.hasOwn(opts, 'outputTokens') ? opts.outputTokens : 600;
  const usage = {
    apiProvider: provider,
    ...(outputTokens !== undefined ? { outputTokens } : {}),
    ...(inputTokens !== undefined ? { inputTokens } : {}),
    ...(cacheReadTokens !== undefined ? { cacheReadTokens } : {}),
    ...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
    ...(thinkingOutputTokens !== undefined ? { thinkingOutputTokens } : {}),
    ...(responseOutputTokens !== undefined ? { responseOutputTokens } : {}),
    ...(responseId ? { responseId } : {}),
  };
  return {
    stepIndices,
    chatModel: {
      modelDisplayName: model,
      responseModel,
      ...(ttft !== undefined ? { timeToFirstToken: ttft } : {}),
      ...(stream !== undefined ? { streamingDuration: stream } : {}),
      usage,
    },
  };
}

test('total-decode TPS includes thinking tokens, keeps responseTps, and falls back when outputTokens is absent', () => {
  const raw = {
    trajectory: {
      cascadeId: '11111111-2222-3333-4444-555555555555',
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: {} },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', plannerResponse: { response: 'ok', toolCalls: [] }, metadata: {} },
      ],
      generatorMetadata: [
        makeGen({
          stepIndices: [1],
          model: 'Gemini 4 Carbon (High)',
          outputTokens: 695,
          thinkingOutputTokens: 588,
          responseOutputTokens: 107,
          ttft: 8.0,
          stream: 7.25,
          responseId: 'r-think-1',
        }),
      ],
    },
  };

  const m = trajectoryMetrics(raw);
  assert.equal(m.rateBasis, 'total-output');
  assert.equal(m.rateVersion, 3);
  assert.ok(Math.abs(m.tps - 695 / 7.25) < 1e-6);
  assert.ok(Math.abs(m.sessionTps - 695 / 7.25) < 1e-6);
  assert.ok(Math.abs(m.windowTps - 695 / 7.25) < 1e-6);
  assert.ok(Math.abs(m.responseTps - 107 / 7.25) < 1e-6);
  assert.equal(m.counts.output, 695);
  assert.equal(m.counts.thinkingOutput, 588);
  assert.equal(m.counts.responseOutput, 107);

  // Missing outputTokens falls back cleanly to responseOutputTokens ('response' basis)
  const fallback = trajectoryMetrics({
    trajectory: {
      cascadeId: '11111111-2222-3333-4444-555555555550',
      steps: [{ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: {} }],
      generatorMetadata: [
        makeGen({ stepIndices: [0], outputTokens: undefined, thinkingOutputTokens: undefined, responseOutputTokens: 200, stream: 2.0, responseId: 'fb-1' }),
      ],
    },
  });
  assert.equal(fallback.rateBasis, 'response');
  assert.equal(fallback.tps, 100);
});

test('short-burst guard independently blocks >800 tok/s sub-second spikes and <10% tiny streams without harming real short replies', () => {
  const steps = [0, 1, 2, 3].map(() => ({
    type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE',
    plannerResponse: { response: 'ok', toolCalls: [] },
    metadata: {},
  }));
  const raw = {
    trajectory: {
      cascadeId: '11111111-2222-3333-4444-555555555556',
      steps,
      generatorMetadata: [
        // 1) Branch A ONLY (duration 0.6s < 1.0s, tps=1000 > 800, ratio=0.375 >= 0.10): must be quarantined
        makeGen({ stepIndices: [0], outputTokens: 600, thinkingOutputTokens: 100, responseOutputTokens: 500, ttft: 1.0, stream: 0.6, responseId: 'burst-tps-only' }),
        // 2) Branch B ONLY (duration 0.3s < 0.5s, tps=300 <= 800, ratio=0.3/8.3=0.036 < 0.10): must be quarantined
        makeGen({ stepIndices: [1], outputTokens: 90, thinkingOutputTokens: 40, responseOutputTokens: 50, ttft: 8.0, stream: 0.3, responseId: 'burst-ratio-only' }),
        // 3) Genuine 0.6s response after 8s prefill (tps=150 <= 800, duration >= 0.5s): must stay ok
        makeGen({ stepIndices: [2], outputTokens: 90, thinkingOutputTokens: 30, responseOutputTokens: 60, ttft: 8.0, stream: 0.6, responseId: 'ok-long-prefill' }),
        // 4) Genuine 0.3s short response (tps=100 <= 800, ratio=0.23 >= 0.10): must stay ok
        makeGen({ stepIndices: [3], outputTokens: 30, thinkingOutputTokens: 0, responseOutputTokens: 30, ttft: 1.0, stream: 0.3, responseId: 'ok-short' }),
      ],
    },
  };

  const m = trajectoryMetrics(raw);
  assert.equal(m.excludedTiming, 2);
  assert.equal(m.timingReasons['short-burst'], 2);
  assert.equal(m.measuredRequests, 2);
  assert.ok(Math.abs(m.sessionTps - (90 + 30) / (0.6 + 0.3)) < 1e-6);
  assert.equal(m.ttftSeconds, 1.0);
  assert.equal(m.latestTtftSeconds, 1.0);
  assert.equal(m.sessionTtftSeconds, (1.0 + 8.0 + 8.0 + 1.0) / 4);
});

test('active-model sliding window evicts samples beyond 5, isolates model family, and ignores tiny/compaction steps', () => {
  assert.equal(canonicalModelBase('Gemini 4 Neon (Extra High)'), 'gemini 4 neon');
  assert.equal(canonicalModelBase('Claude Opus 4.6 [1M] (High)'), 'claude opus 4 6');
  assert.equal(canonicalModelBase('Claude Opus 4.6 (High) [1M]'), 'claude opus 4 6');
  assert.equal(canonicalModelBase('ccs-proxy--Claude Opus 5.5 (High) [200k]'), 'claude opus 5 5');

  const steps = Array.from({ length: 9 }, (_, i) =>
    i === 8
      ? { type: 'CORTEX_STEP_TYPE_CHECKPOINT', checkpoint: { checkpointIndex: 1 }, metadata: {} }
      : { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: {} }
  );
  const gens = [
    // Prior slow Carbon step (50 tok/s)
    makeGen({ stepIndices: [0], model: 'Gemini 4 Carbon (High)', outputTokens: 500, thinkingOutputTokens: 200, responseOutputTokens: 300, stream: 10, responseId: 'c1' }),
    // 6 representative Neon steps: first is slow (50 tok/s) and MUST be evicted by the 5-sample window; next 5 are 150 tok/s
    makeGen({ stepIndices: [1], model: 'Gemini 4 Neon (High)', outputTokens: 500, thinkingOutputTokens: 250, responseOutputTokens: 250, stream: 10, responseId: 'n0-evicted' }),
    makeGen({ stepIndices: [2], model: 'Gemini 4 Neon (High)', outputTokens: 300, thinkingOutputTokens: 150, responseOutputTokens: 150, stream: 2, responseId: 'n1' }),
    makeGen({ stepIndices: [3], model: 'Gemini 4 Neon (Extra High)', outputTokens: 450, thinkingOutputTokens: 300, responseOutputTokens: 150, stream: 3, responseId: 'n2' }),
    makeGen({ stepIndices: [4], model: 'Gemini 4 Neon (High)', outputTokens: 300, thinkingOutputTokens: 150, responseOutputTokens: 150, stream: 2, responseId: 'n3' }),
    makeGen({ stepIndices: [5], model: 'Gemini 4 Neon (XHigh)', outputTokens: 300, thinkingOutputTokens: 150, responseOutputTokens: 150, stream: 2, responseId: 'n4' }),
    makeGen({ stepIndices: [6], model: 'Gemini 4 Neon (High)', outputTokens: 300, thinkingOutputTokens: 150, responseOutputTokens: 150, stream: 2, responseId: 'n5' }),
    // Tiny 10-token follow-up must not push out representative samples
    makeGen({ stepIndices: [7], model: 'Gemini 4 Neon (High)', outputTokens: 10, thinkingOutputTokens: 0, responseOutputTokens: 10, stream: 1, responseId: 'n-tiny' }),
    // Compaction checkpoint step with different model must not hijack activeModel, windowTps, or live cache
    makeGen({ stepIndices: [8], model: 'Gemini 4 Carbon (High)', outputTokens: 200, thinkingOutputTokens: 0, responseOutputTokens: 200, stream: 10, inputTokens: 100000, cacheReadTokens: 0, responseId: 'cp1' }),
  ];

  const m = trajectoryMetrics({ trajectory: { cascadeId: '11111111-2222-3333-4444-555555555557', steps, generatorMetadata: gens } });
  assert.equal(m.model, 'Gemini 4 Neon (High)');
  assert.ok(Math.abs(m.windowTps - 150) < 1e-6, `Expected 5-sample window to evict n0 and yield 150, got ${m.windowTps}`);
  assert.equal(m.tps, m.windowTps);
  assert.ok(m.sessionTps < 100, `Expected whole-session TPS < 100, got ${m.sessionTps}`);
  assert.equal(m.cache.latestHitRate, 0.9);
  assert.equal(m.cache.latestBreak, false);
});

test('cache breaks distinguish true prefix loss from large uncached tool outputs, and handle proto3 zero-input & provider 26 end-to-end', () => {
  // 1) Proto3 omitted inputTokens=0 across requestCacheMetrics, usageRecords (even unknown provider), and task-usage
  assert.deepEqual(
    requestCacheMetrics({ cacheReadTokens: '150000', apiProvider: 'API_PROVIDER_GOOGLE_GEMINI' }),
    { inputTokens: 150000, cachedTokens: 150000, cacheWriteTokens: 0, uncachedTokens: 0 }
  );
  assert.equal(requestCacheMetrics({ outputTokens: 100, apiProvider: 'API_PROVIDER_GOOGLE_GEMINI' }), null);
  const customUsageRows = usageRecords({
    trajectory: {
      steps: [{ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: {} }],
      generatorMetadata: [
        makeGen({ stepIndices: [0], provider: 'API_PROVIDER_CUSTOM', inputTokens: undefined, cacheReadTokens: 50000, outputTokens: 200, responseId: 'custom-0' }),
      ],
    },
  }, '11111111-2222-3333-4444-555555555551');
  assert.equal(customUsageRows[0].uncached, 0);
  assert.equal(customUsageRows[0].cacheRead, 50000);

  // 2) End-to-end normalizeRendererTrajectory with numeric Anthropic provider 26 (no model name hint)
  const normAnth = normalizeRendererTrajectory({
    status: 1,
    numTotalSteps: 1,
    numTotalGeneratorMetadata: 1,
    trajectory: {
      cascadeId: '11111111-2222-3333-4444-555555555552',
      steps: [{ type: 15, stepCase: 'plannerResponse', hasResponseText: true, metadata: {} }],
      generatorMetadata: [{
        stepIndices: [0],
        chatModel: {
          model: 1402,
          timeToFirstToken: { seconds: '1', nanos: 500000000 },
          streamingDuration: { seconds: '2', nanos: 0 },
          usage: { model: 1402, inputTokens: '1000', cacheReadTokens: '9000', outputTokens: '250', apiProvider: 26, responseId: 'anth-26' },
        },
      }],
    },
  }, '11111111-2222-3333-4444-555555555552');
  const anthMetrics = trajectoryMetrics(normAnth);
  assert.equal(anthMetrics.cache.complete, true);
  assert.equal(anthMetrics.cache.hitRate, 0.9);
  assert.equal(anthMetrics.cache.latestHitRate, 0.9);

  // 3) Anti-false-positive + separate break branches
  const steps = Array.from({ length: 6 }, () => ({ type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: {} }));
  const gens = [
    // Step 0: 90% hit (18k cached / 20k)
    makeGen({ stepIndices: [0], inputTokens: 2000, cacheReadTokens: 18000, responseId: 'b0' }),
    // Step 1: Large 30k tool output, prefix cache INTACT & GREW (20k cached / 50k = 40%): MUST NOT be a break!
    makeGen({ stepIndices: [1], inputTokens: 30000, cacheReadTokens: 20000, responseId: 'b1-intact' }),
    // Step 2: Recovered 100% cached via proto3 omitted inputTokens (50k cached / 50k = 100%)
    makeGen({ stepIndices: [2], inputTokens: undefined, cacheReadTokens: 50000, responseId: 'b2-proto3' }),
    // Step 3: Branch 1 ONLY (partial prefix loss: 50k -> 20k cached, 100% -> 40%, cached > 0): break #1
    makeGen({ stepIndices: [3], inputTokens: 30000, cacheReadTokens: 20000, responseId: 'b3-partial-break' }),
    // Step 4: Tool follow-up with 0 input (neutral, must not alter latestBreak or breakCount)
    makeGen({ stepIndices: [4], inputTokens: 0, cacheReadTokens: 0, responseId: 'b4-zero' }),
    // Step 5: Branch 2 ONLY (prevHit 40% < 50%, prevCached 20k >= 20k -> curCached 0): break #2
    makeGen({ stepIndices: [5], inputTokens: 55000, cacheReadTokens: 0, responseId: 'b5-full-wipe' }),
  ];
  const raw = { trajectory: { cascadeId: '11111111-2222-3333-4444-555555555558', steps, generatorMetadata: gens } };
  const m = trajectoryMetrics(raw);

  const expectedCum = (18000 + 20000 + 50000 + 20000) / (20000 + 50000 + 50000 + 50000 + 55000);
  assert.ok(Math.abs(m.cache.hitRate - expectedCum) < 1e-9);
  assert.equal(m.cache.latestHitRate, 0);
  assert.equal(m.cache.breakCount, 2, 'Step 1 (intact prefix) must not count; Steps 3 and 5 must each count once');
  assert.equal(m.cache.latestBreak, true);
  assert.equal(m.cache.missingRequests, 0);
  assert.equal(m.tokens.complete, true);

  // Verify intact-prefix step alone produces breakCount === 0, latestBreak === false
  const intactOnly = trajectoryMetrics({ trajectory: { cascadeId: '11111111-2222-3333-4444-555555555559', steps: steps.slice(0, 2), generatorMetadata: gens.slice(0, 2) } });
  assert.equal(intactOnly.cache.breakCount, 0);
  assert.equal(intactOnly.cache.latestBreak, false);
  assert.equal(intactOnly.cache.latestHitRate, 0.4);

  // Task usage contract stays valid with proto3 zero-input records
  const recs = taskRecords(raw, '11111111-2222-3333-4444-555555555558');
  const agg = aggregateTaskUsage(recs, [], { subagents: 0, loadedSubagents: 0, state: 'ready' });
  const safe = safeTaskUsage(agg);
  assert.ok(safe, 'safeTaskUsage must accept proto3 zero-input records');
  assert.ok(Math.abs(safe.cache.hitRate - expectedCum) < 1e-9);
});

test('DiskStatistics matches in-memory trajectoryMetrics on short-burst, checkpoint exclusion, cache breaks, and TTFT', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-disk-stats-'));
  const dbFile = path.join(dir, 'stats.sqlite');
  const cid = '22222222-3333-4444-5555-666666666666';
  const steps = [
    { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: {} },
    { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: {} },
    { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: {} },
    { type: 'CORTEX_STEP_TYPE_CHECKPOINT', checkpoint: { checkpointIndex: 1 }, metadata: {} },
  ];
  const gens = [
    makeGen({ stepIndices: [0], model: 'Gemini 4 Neon (High)', inputTokens: 2000, cacheReadTokens: 48000, outputTokens: 600, thinkingOutputTokens: 450, responseOutputTokens: 150, ttft: 5.0, stream: 3.0, responseId: 'd0' }),
    // Real cache break (48k -> 0) + short-burst (>800 tok/s at 0.6s)
    makeGen({ stepIndices: [1], model: 'Gemini 4 Neon (High)', inputTokens: 52000, cacheReadTokens: 0, outputTokens: 900, thinkingOutputTokens: 200, responseOutputTokens: 700, ttft: 2.0, stream: 0.6, responseId: 'd1' }),
    // Valid Neon step with distinct TTFT
    makeGen({ stepIndices: [2], model: 'Gemini 4 Neon (High)', inputTokens: 1000, cacheReadTokens: 52000, outputTokens: 450, thinkingOutputTokens: 300, responseOutputTokens: 150, ttft: 1.5, stream: 3.0, responseId: 'd2' }),
    // Checkpoint step must not pollute activeModel, cache, or latestTtft
    makeGen({ stepIndices: [3], model: 'Gemini 4 Carbon (High)', inputTokens: 60000, cacheReadTokens: 0, outputTokens: 200, thinkingOutputTokens: 0, responseOutputTokens: 200, ttft: 9.0, stream: 4.0, responseId: 'd3-cp' }),
  ];

  const mem = trajectoryMetrics({ trajectory: { cascadeId: cid, steps, generatorMetadata: gens } });
  const disk = new DiskStatistics({ file: dbFile, conversationId: cid });
  try {
    steps.forEach((s, i) => disk.addStep(i, s));
    gens.forEach((g, i) => disk.addGenerator(i, g));
    const { metrics: dm } = disk.finish({ numTotalSteps: steps.length, numTotalGeneratorMetadata: gens.length });
    assert.equal(dm.model, mem.model);
    assert.equal(dm.tps, mem.tps);
    assert.equal(dm.windowTps, mem.windowTps);
    assert.equal(dm.sessionTps, mem.sessionTps);
    assert.equal(dm.responseTps, mem.responseTps);
    assert.equal(dm.ttftSeconds, mem.ttftSeconds);
    assert.equal(dm.latestTtftSeconds, mem.latestTtftSeconds);
    assert.equal(dm.sessionTtftSeconds, mem.sessionTtftSeconds);
    assert.equal(dm.excludedTiming, mem.excludedTiming);
    assert.deepEqual(dm.timingReasons, mem.timingReasons);
    assert.equal(dm.cache.hitRate, mem.cache.hitRate);
    assert.equal(dm.cache.latestHitRate, mem.cache.latestHitRate);
    assert.equal(dm.cache.breakCount, 1);
    assert.equal(dm.cache.breakCount, mem.cache.breakCount);
    assert.equal(dm.cache.latestBreak, mem.cache.latestBreak);
  } finally {
    disk.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('SessionHistory round-trip, reconcileMetrics, legacy v2 invalidation, and delta signature sensitivity', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-hist-'));
  const scope = 'a'.repeat(64);
  const cid = '33333333-4444-5555-6666-777777777777';
  try {
    const legacyV2 = safeMetrics({
      rateVersion: 2,
      rateBasis: 'response',
      tps: 35,
      windowTps: 35,
      sessionTps: 35,
      responseTps: 35,
      latestTps: 35,
      measuredRequests: 3,
      cache: { inputTokens: 10000, cachedTokens: 8000, hitRate: 0.8 },
    }, cid);
    assert.equal(legacyV2.tps, null);
    assert.equal(legacyV2.windowTps, null);
    assert.equal(legacyV2.sessionTps, null);
    assert.equal(legacyV2.responseTps, null);
    assert.equal(legacyV2.rateBasis, 'all-output');
    assert.equal(legacyV2.latestRateStatus, 'legacy');
    assert.equal(legacyV2.cache.breakCount, 0);

    const history = new SessionHistory(dir);
    const freshV3 = {
      rateVersion: 3,
      rateBasis: 'total-output',
      requests: 4,
      measuredRequests: 4,
      counts: { input: 2000, output: 1600, responseOutput: 600, thinkingOutput: 1000, cacheRead: 8000, cacheWrite: 0 },
      tps: 155,
      windowTps: 155,
      sessionTps: 140,
      responseTps: 60,
      latestTps: 162,
      ttftSeconds: 1.85,
      sessionTtftSeconds: 3.1,
      latestTtftSeconds: 1.85,
      cache: { inputTokens: 10000, cachedTokens: 8000, cacheWriteTokens: 0, uncachedTokens: 2000, outputTokens: 1600, measuredRequests: 4, missingRequests: 0, totalTokens: 11600, hitRate: 0.8, latestHitRate: 0.0, latestInputTokens: 6000, latestCachedTokens: 0, latestCacheWriteTokens: 0, breakCount: 1, latestBreak: true, complete: true },
      complete: true,
    };
    const saved = await history.save(scope, cid, freshV3);
    assert.ok(saved);
    const loaded = await history.load(scope, cid);
    assert.equal(loaded.metrics.tps, 155);
    assert.equal(loaded.metrics.windowTps, 155);
    assert.equal(loaded.metrics.sessionTps, 140);
    assert.equal(loaded.metrics.responseTps, 60);
    assert.equal(loaded.metrics.ttftSeconds, 1.85);
    assert.equal(loaded.metrics.sessionTtftSeconds, 3.1);
    assert.equal(loaded.metrics.cache.latestHitRate, 0);
    assert.equal(loaded.metrics.cache.breakCount, 1);
    assert.equal(loaded.metrics.cache.latestBreak, true);

    const reconciled = reconcileMetrics(loaded.metrics, { ...freshV3, requests: 5, counts: { ...freshV3.counts, output: 2000 }, tps: 170, windowTps: 170, cache: { ...freshV3.cache, measuredRequests: 5, latestHitRate: 0.96, latestBreak: false } }, saved.savedAt);
    assert.equal(reconciled.tps, 170);
    assert.equal(reconciled.cache.latestHitRate, 0.96);
    assert.equal(reconciled.cache.latestBreak, false);

    const base = { connection: 'live', groups: [], speed: { tps: 150, windowTps: 150, ttftSeconds: 2.0, latestTtftSeconds: 2.0, cache: { hitRate: 0.85, latestHitRate: 0.98, breakCount: 0, latestBreak: false } } };
    const sigBase = computeMetricsSnapshotSig(base);
    assert.notEqual(sigBase, computeMetricsSnapshotSig({ ...base, speed: { ...base.speed, cache: { ...base.speed.cache, latestHitRate: 0.0, breakCount: 1, latestBreak: true } } }));
    assert.notEqual(sigBase, computeMetricsSnapshotSig({ ...base, speed: { ...base.speed, windowTps: 185 } }));
    assert.notEqual(sigBase, computeMetricsSnapshotSig({ ...base, speed: { ...base.speed, latestTtftSeconds: 4.5 } }));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('inline-fallback + pulse-vial-bridge co-mount stays consistent on TTFT and renders tiered cache-break warnings', async () => {
  const { createTelemetryController } = require('../vendor/pulse-dashboard/inline-fallback.js');
  const { mountPulseVialBridge } = require('../pulse-vial-bridge.js');

  class FakeEl {
    constructor(tag, doc) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.ownerDocument = doc;
      this.children = [];
      this.parentElement = null;
      this.parentNode = null;
      this.attrs = new Map();
      this.listeners = new Map();
      this.hidden = false;
      this.textContent = '';
      this.style = {
        setProperty: (k, v) => { this.style[k] = v; },
        removeProperty: (k) => { delete this.style[k]; },
        getPropertyValue: (k) => this.style[k] || '',
      };
      this.isConnected = true;
    }
    get firstChild() { return this.children[0] || null; }
    get firstElementChild() { return this.children[0] || null; }
    get nextSibling() {
      if (!this.parentElement) return null;
      const i = this.parentElement.children.indexOf(this);
      return i >= 0 ? this.parentElement.children[i + 1] || null : null;
    }
    get id() { return this.attrs.get('id') || ''; }
    set id(v) { if (v) this.attrs.set('id', String(v)); else this.attrs.delete('id'); }
    get className() { return this.attrs.get('class') || ''; }
    set className(v) { this.attrs.set('class', String(v)); }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    removeAttribute(k) { this.attrs.delete(k); }
    hasAttribute(k) { return this.attrs.has(k); }
    appendChild(child) { child.parentElement = this; child.parentNode = this; this.children.push(child); return child; }
    insertBefore(child, ref) {
      const idx = this.children.indexOf(ref);
      child.parentElement = this; child.parentNode = this;
      if (idx >= 0) this.children.splice(idx, 0, child); else this.children.push(child);
      return child;
    }
    remove() {
      if (this.parentElement) {
        const i = this.parentElement.children.indexOf(this);
        if (i >= 0) this.parentElement.children.splice(i, 1);
      }
      this.parentElement = this.parentNode = null;
      this.isConnected = false;
    }
    addEventListener(t, fn) { if (!this.listeners.has(t)) this.listeners.set(t, []); this.listeners.get(t).push(fn); }
    removeEventListener(t, fn) { const a = this.listeners.get(t); if (a) this.listeners.set(t, a.filter((x) => x !== fn)); }
    attachShadow() { this.shadowRoot = new FakeEl('#shadow', this.ownerDocument); return this.shadowRoot; }
    getElementById(id) {
      if (this.id === id) return this;
      for (const c of this.children) { const hit = c.getElementById(id); if (hit) return hit; }
      return null;
    }
    matches(sel) {
      return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
        if (p.startsWith('#')) return this.id === p.slice(1);
        if (p.startsWith('.')) return this.className.split(/\s+/).includes(p.slice(1));
        const am = p.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
        if (am) return am[2] !== undefined ? this.getAttribute(am[1]) === am[2] : this.hasAttribute(am[1]);
        return false;
      });
    }
    querySelectorAll(sel) {
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (c.matches(sel)) out.push(c);
          walk(c);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    closest(sel) {
      for (let cur = this; cur; cur = cur.parentElement) {
        if (cur.matches(sel)) return cur;
      }
      return null;
    }
    getBoundingClientRect() { return { left: 0, top: 0, right: 900, bottom: 40, width: 900, height: 40 }; }
  }

  const doc = new FakeEl('#document', null);
  doc.documentElement = new FakeEl('html', doc);
  doc.body = new FakeEl('body', doc);
  doc.appendChild(doc.documentElement);
  doc.documentElement.appendChild(doc.body);
  doc.createElement = (tag) => new FakeEl(tag, doc);

  const conv = new FakeEl('div', doc);
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', '44444444-5555-6666-7777-888888888888');
  const footer = new FakeEl('div', doc);
  footer.className = 'agy-composer-footer';
  footer.appendChild(new FakeEl('button', doc));
  footer.appendChild(new FakeEl('button', doc));
  conv.appendChild(footer);
  doc.body.appendChild(conv);

  let nextSnap = {
    connection: 'live',
    quotaContext: 'local:test',
    groups: [],
    speed: {
      model: 'Gemini 4 Neon (High)',
      tps: 158.4,
      windowTps: 158.4,
      sessionTps: 112.0,
      latestTps: 164.2,
      ttftSeconds: 3.15,
      sessionTtftSeconds: 6.2,
      latestTtftSeconds: 3.15,
      rounds: 5,
      cache: { hitRate: 0.856, latestHitRate: 0.988, breakCount: 0, latestBreak: false, totalTokens: 280000 },
      context: { model: 'Gemini 4 Neon (High)', usedTokens: 120000, maxTokens: 512000, usedFraction: 0.234, sampledAt: '2026-12-02T00:00:01.000Z' },
    },
  };

  const win = {
    document: doc,
    location: { href: 'https://app.local/c/44444444-5555-6666-7777-888888888888', pathname: '/c/44444444-5555-6666-7777-888888888888', hash: '' },
    navigator: { language: 'zh-CN' },
    innerWidth: 1200,
    addEventListener: () => {},
    removeEventListener: () => {},
    __agPrismMetricsCall: (payload) => {
      const { id } = JSON.parse(payload);
      queueMicrotask(() => win.__agPrismMetricsResolve?.(id, nextSnap));
    },
  };

  const ctl = createTelemetryController({ window: win, document: doc });
  const bridge = mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true, defaultMode: 'bar' });
  try {
    ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
    await ctl.refresh({ force: true });
    const bar = ctl.getPrimaryBar();
    const sr = bar.shadowRoot;
    sr.getElementById('context-card').hidden = false;
    await bridge.sync();

    // All three TTFT surfaces (#ttft, #context-speed, pulse-vial-bridge telemetry bar) MUST agree on 3.15s
    assert.equal(sr.getElementById('ttft').textContent, '3.15s');
    assert.match(sr.getElementById('context-speed').textContent, /158\.4 tok\/s · TTFT 3\.15s/);
    assert.match(sr.querySelector('[data-ag-pulse-telemetry]').textContent, /TTFT 3\.15s/);
    assert.equal(sr.getElementById('cache-rate').textContent, '98.8%');
    assert.equal(sr.getElementById('context-cache').textContent, '98.8% (累计 85.6%)');
    assert.equal(sr.querySelector('[data-card="cache"]').getAttribute('data-warn'), null);

    // Partial prefix break (48% hit, latestBreak=true) -> amber data-warn="1"
    nextSnap = {
      ...nextSnap,
      speed: {
        ...nextSnap.speed,
        cache: { hitRate: 0.84, latestHitRate: 0.48, breakCount: 1, latestBreak: true, totalTokens: 340000 },
        context: { ...nextSnap.speed.context, sampledAt: '2026-12-02T00:00:03.000Z' },
      },
    };
    await ctl.refresh({ force: true });
    assert.equal(sr.querySelector('[data-card="cache"]').getAttribute('data-warn'), '1');
    assert.equal(sr.getElementById('context-cache').getAttribute('data-warn'), '1');

    // Severe cache break (0% hit, latestBreak=true) -> red data-warn="2"
    nextSnap = {
      ...nextSnap,
      speed: {
        ...nextSnap.speed,
        cache: { hitRate: 0.812, latestHitRate: 0.0, breakCount: 2, latestBreak: true, totalTokens: 400000 },
        context: { ...nextSnap.speed.context, sampledAt: '2026-12-02T00:00:05.000Z' },
      },
    };
    await ctl.refresh({ force: true });
    assert.equal(sr.getElementById('cache-rate').textContent, '0.0%');
    assert.equal(sr.getElementById('context-cache').textContent, '0.0% (累计 81.2%)');
    assert.equal(sr.querySelector('[data-card="cache"]').getAttribute('data-warn'), '2');
    assert.equal(sr.getElementById('context-cache').getAttribute('data-warn'), '2');

    // English locale renders ASCII-clean 'avg'
    ctl.sync({ telemetryModule: 'on', language: 'en' });
    assert.equal(sr.getElementById('context-cache').textContent, '0.0% (avg 81.2%)');
  } finally {
    bridge.destroy();
    ctl.destroy();
  }
});

test('trajectoryMetrics tolerates tool steps with null/undefined metadata when storage is absent', () => {
  const m = trajectoryMetrics({
    trajectory: {
      cascadeId: '55555555-6666-7777-8888-999999999999',
      steps: [
        { type: 'CORTEX_STEP_TYPE_RUN_COMMAND', metadata: null },
        { type: 'CORTEX_STEP_TYPE_TOOL', metadata: undefined },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: {} },
      ],
      generatorMetadata: [
        makeGen({ stepIndices: [2], outputTokens: 120, thinkingOutputTokens: 20, responseOutputTokens: 100, ttft: 1.0, stream: 1.0, responseId: 'null-meta-1' }),
      ],
    },
  });
  assert.equal(m.steps, 3);
  assert.equal(m.toolSeconds, 0);
});

test('B7-4: context.mjs model capacities + host-first fallback & metrics.mjs same-step cwu / stale checkpoint hardening', () => {
  // 1) Modern models resolve 1M / 400K / 200K / 128K cleanly, while host maxContextTokens always takes precedence
  assert.equal(modelContextCapacity('gemini-4-neon-xhigh'), 1048576);
  assert.equal(modelContextCapacity('gemini-4-pro-high'), 1048576);
  assert.equal(modelContextCapacity('gemini-3.5-pro'), 1048576);
  assert.equal(modelContextCapacity('claude-opus-5.5'), 1000000);
  assert.equal(modelContextCapacity('claude-sonnet-4.5'), 200000);
  assert.equal(modelContextCapacity('claude-sonnet-4.5[1m]'), 1000000);
  assert.equal(modelContextCapacity('gpt-5-codex'), 400000);
  assert.equal(modelContextCapacity('gpt-4o'), 128000);
  assert.equal(modelContextCapacity('gpt-oss-120b'), 131072);
  assert.equal(modelContextReference('unknown-custom-model'), null);

  const hostReported = contextMetrics({ estimatedTokensUsed: 120000, maxContextTokens: 512000 }, { model: 'gemini-4-neon-xhigh' });
  assert.equal(hostReported.maxTokens, 512000);
  assert.equal(hostReported.capacitySource, 'host-reported');
  assert.equal(hostReported.providerMaxTokens, 1048576);

  const modelFallback = contextMetrics({ estimatedTokensUsed: 104858, maxContextTokens: null }, { model: 'gemini-4-neon-xhigh' });
  assert.equal(modelFallback.maxTokens, 1048576);
  assert.equal(modelFallback.capacitySource, 'model-reference');
  assert.ok(Math.abs(modelFallback.usedFraction - 104858 / 1048576) < 1e-6);

  const unknownCap = contextMetrics({ estimatedTokensUsed: 15000, maxContextTokens: null }, { model: 'unknown-custom-model' });
  assert.equal(unknownCap.maxTokens, null);
  assert.equal(unknownCap.usedFraction, null);

  // 2) Live cwu on the EXACT same step index (cwuLastStepIdx === anchorStepIndex) updates context occupancy
  const sameStepCwu = trajectoryMetrics({
    contextWindowUsage: {
      estimatedTokensUsed: 210000,
      maxContextTokens: 512000,
      lastStepIndex: 1,
      generatorMetadataIndex: 0,
      estimatedAfterCompaction: false,
    },
    trajectory: {
      cascadeId: '66666666-7777-4888-9999-aaaaaaaaaaaa',
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-02T00:00:00.000Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-02T00:00:05.000Z' } },
      ],
      generatorMetadata: [
        makeGen({ stepIndices: [1], inputTokens: 100000, cacheReadTokens: 20000, responseId: 'same-step-1' }),
      ],
    },
  });
  assert.equal(sameStepCwu.context.usedTokens, 210000, 'Same-step live cwu growth must update instead of skipping');

  // 3) Stale pre-compaction cwu (lastStepIndex < latestCompaction.stepIndex, estimatedAfterCompaction=false) + checkpoint generator must NOT inflate post-compact metrics
  const stalePreCompactCwu = trajectoryMetrics({
    contextWindowUsage: {
      estimatedTokensUsed: 465000,
      maxContextTokens: 512000,
      lastStepIndex: 1,
      generatorMetadataIndex: 0,
      estimatedAfterCompaction: false,
    },
    trajectory: {
      cascadeId: '66666666-7777-4888-9999-bbbbbbbbbbbb',
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-02T00:00:00.000Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-02T00:00:05.000Z' } },
        {
          type: 'CORTEX_STEP_TYPE_CHECKPOINT',
          status: 'CORTEX_STEP_STATUS_DONE',
          metadata: { createdAt: '2026-12-02T00:01:00.000Z', completedAt: '2026-12-02T00:01:02.000Z' },
          checkpoint: { checkpointIndex: 1, intentOnly: false, summaryTokens: 4200 },
        },
      ],
      generatorMetadata: [
        {
          stepIndices: [1],
          chatModel: {
            modelDisplayName: 'Gemini 4 Neon (High)',
            chatStartMetadata: { createdAt: '2026-12-02T00:00:01.000Z', contextWindowMetadata: { estimatedTokensUsed: 465000, maxContextTokens: 512000 } },
            usage: { inputTokens: 465000, cacheReadTokens: 0, outputTokens: 300, apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 'main-turn' },
          },
        },
        {
          stepIndices: [2],
          chatModel: {
            modelDisplayName: 'Gemini 4 Hydrogen (High)',
            chatStartMetadata: { createdAt: '2026-12-02T00:01:00.000Z' },
            usage: { inputTokens: 50000, cacheReadTokens: 0, outputTokens: 4200, apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 'cp-summ' },
          },
        },
      ],
    },
  });
  assert.equal(stalePreCompactCwu.context.compacted, true);
  assert.ok(stalePreCompactCwu.context.usedTokens < 50000, `Expected low post-compact estimate instead of stale 465k cwu, got ${stalePreCompactCwu.context.usedTokens}`);
  assert.equal(stalePreCompactCwu.model, 'Gemini 4 Neon (High)');
});

test('P1-5: model capacity resolution prioritizes host rawMax > explicit [200K]/[1M]/[512K]/[128K]/[100K] tag > family default and preserves capacitySource', () => {
  // 1) Explicit model capacity tags take precedence over broader family defaults (e.g. Claude 1M)
  for (const [label, expectedTokens, expectedSource] of [
    ['Claude Sonnet 4.6 [200K]', 200000, 'model-explicit'],
    ['Claude Sonnet 4.6 (Thinking) [200k-context]', 200000, 'model-explicit'],
    ['claude-sonnet-4-6-200k', 200000, 'model-explicit'],
    ['Claude Sonnet 4.6 [1M]', 1000000, 'model-explicit'],
    ['Claude Sonnet 4.6', 1000000, 'model-reference'],
    ['custom [512K]', 512000, 'model-explicit'],
    ['custom [128K]', 128000, 'model-explicit'],
    ['custom [100K]', 100000, 'model-explicit'],
  ]) {
    const ref = modelContextReference(label);
    assert.equal(ref.tokens, expectedTokens, `${label} must resolve to ${expectedTokens}`);
    assert.equal(ref.capacitySource, expectedSource, `${label} capacitySource must be ${expectedSource}`);
  }
  assert.equal(modelContextCapacity('custom [512K]'), 512000);
  assert.equal(canonicalModelBase('Claude Sonnet 4.6 [512K]'), 'claude sonnet 4 6');

  // 2) Host raw maxContextTokens > 0 always wins and reports 'host-reported'; omitting host max preserves explicit/reference source
  const explicitNoHost = contextMetrics({ estimatedTokensUsed: 180000 }, { model: 'Claude Sonnet 4.6 [200K]' });
  assert.equal(explicitNoHost.maxTokens, 200000);
  assert.equal(explicitNoHost.capacitySource, 'model-explicit');
  assert.equal(explicitNoHost.usedFraction, 0.9);
  assert.equal(explicitNoHost.providerMaxTokens, 200000);

  const hostWins = contextMetrics({ estimatedTokensUsed: 180000, maxContextTokens: 1000000 }, { model: 'Claude Sonnet 4.6 [200K]' });
  assert.equal(hostWins.maxTokens, 1000000);
  assert.equal(hostWins.capacitySource, 'host-reported');
  assert.equal(hostWins.usedFraction, 0.18);

  // 3) End-to-end trajectoryMetrics (through context-resolver.mjs) must NEVER mislabel model reference/fallback as 'host-reported'
  const explicitTraj = trajectoryMetrics({
    trajectory: {
      cascadeId: '77777777-8888-4999-8aaa-bbbbbbbbbbbb',
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-03T00:00:00.000Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-03T00:00:02.000Z' } },
      ],
      generatorMetadata: [
        {
          stepIndices: [1],
          chatModel: {
            modelDisplayName: 'Claude Sonnet 4.6 [200K]',
            chatStartMetadata: { createdAt: '2026-12-03T00:00:01.000Z', contextWindowMetadata: { estimatedTokensUsed: 180000 } },
            usage: { inputTokens: 180000, cacheReadTokens: 0, outputTokens: 0, apiProvider: 'API_PROVIDER_ANTHROPIC', responseId: 'explicit-200k' },
          },
        },
      ],
    },
  });
  assert.equal(explicitTraj.context.maxTokens, 200000);
  assert.equal(explicitTraj.context.usedFraction, 0.9);
  assert.equal(explicitTraj.context.capacitySource, 'model-explicit');

  const refTraj = trajectoryMetrics({
    trajectory: {
      cascadeId: '77777777-8888-4999-8aaa-cccccccccccc',
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-03T00:00:00.000Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-03T00:00:02.000Z' } },
      ],
      generatorMetadata: [
        {
          stepIndices: [1],
          chatModel: {
            modelDisplayName: 'Claude Sonnet 4.6',
            chatStartMetadata: { createdAt: '2026-12-03T00:00:01.000Z', contextWindowMetadata: { estimatedTokensUsed: 250000 } },
            usage: { inputTokens: 250000, cacheReadTokens: 0, outputTokens: 0, apiProvider: 'API_PROVIDER_ANTHROPIC', responseId: 'ref-1m' },
          },
        },
      ],
    },
  });
  assert.equal(refTraj.context.maxTokens, 1000000);
  assert.equal(refTraj.context.usedFraction, 0.25);
  assert.equal(refTraj.context.capacitySource, 'model-reference');

  const compactNoHostMax = trajectoryMetrics({
    trajectory: {
      cascadeId: '77777777-8888-4999-8aaa-dddddddddddd',
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-03T00:00:00.000Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-03T00:00:02.000Z' } },
        {
          type: 'CORTEX_STEP_TYPE_CHECKPOINT',
          status: 'CORTEX_STEP_STATUS_DONE',
          metadata: { createdAt: '2026-12-03T00:00:10.000Z', completedAt: '2026-12-03T00:00:11.000Z' },
          checkpoint: { checkpointIndex: 1, intentOnly: false, summaryTokens: 3200 },
        },
      ],
      generatorMetadata: [
        {
          stepIndices: [1],
          chatModel: {
            modelDisplayName: 'Totally Unknown Model',
            chatStartMetadata: { createdAt: '2026-12-03T00:00:01.000Z' },
            usage: { inputTokens: 120000, cacheReadTokens: 0, outputTokens: 200, apiProvider: 'API_PROVIDER_UNKNOWN', responseId: 'u-1' },
          },
        },
      ],
    },
  });
  assert.notEqual(compactNoHostMax.context.capacitySource, 'host-reported', 'Post-compaction estimate without host max must not claim host-reported');
  assert.equal(compactNoHostMax.context.capacitySource, null);

  // 4) safeContext round-trip idempotence & source preservation
  assert.deepEqual(safeContext(explicitTraj.context), explicitTraj.context);
  assert.deepEqual(safeContext(refTraj.context), refTraj.context);
  assert.deepEqual(safeContext(compactNoHostMax.context), compactNoHostMax.context);
  assert.equal(safeContext({ usedTokens: 1000, maxTokens: 512000, capacitySource: 'host-reported' }).capacitySource, 'host-reported');
  assert.equal(safeContext({ usedTokens: 1000, maxTokens: 200000, capacitySource: 'default-fallback' }).capacitySource, 'default-fallback');
});

test('Fix 3 regression: v2.39.0 choice.value=1427/1535 maps MODEL_PLACEHOLDER_M427/M535 cleanly with 0 false-positive routeMismatch, while real gray/cross routes warn', async () => {
  const {
    extractModelEnums,
    extractModelLabelMap,
    normalizeRendererUserStatus,
  } = await import('../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs');
  const { detectRouteMismatch } = await import('../vendor/pulse-dashboard/sidecars/panel/metrics.mjs');

  const normStatus = normalizeRendererUserStatus({
    userStatus: {
      email: 'v239-routing@example.test',
      cascadeModelConfigData: {
        clientModelConfigs: [
          { label: 'Gemini 4 Carbon (High)', modelId: 'gemini-4-carbon-high', modelOrAlias: { choice: { case: 'model', value: 1427 } } },
          { label: 'Gemini 4 Neon (XHigh)', modelId: 'gemini-4-neon-xhigh', modelOrAlias: { choice: { case: 'model', value: 1535 } } },
        ],
      },
    },
  });
  const labelMap = extractModelLabelMap(normStatus);
  const enumMap = extractModelEnums(normStatus);
  assert.equal(labelMap.get('1427'), 'Gemini 4 Carbon (High)');
  assert.equal(labelMap.get('MODEL_PLACEHOLDER_M427'), 'Gemini 4 Carbon (High)');
  assert.equal(labelMap.get('MODEL_PLACEHOLDER_M535'), 'Gemini 4 Neon (XHigh)');
  assert.equal(enumMap.get('MODEL_PLACEHOLDER_M427'), 'gemini-4-carbon-high');
  assert.equal(enumMap.get('MODEL_PLACEHOLDER_M535'), 'gemini-4-neon-xhigh');

  const mkTraj = (overrides = {}) => ({
    trajectory: {
      cascadeId: '99999999-aaaa-4bbb-8ccc-dddddddddddd',
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-12T03:00:00.000Z' } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-12-12T03:00:02.000Z', completedAt: '2026-12-12T03:00:04.000Z' } },
      ],
      generatorMetadata: [{
        stepIndices: [1],
        chatModel: {
          model: 1427,
          selectedModel: 'Gemini 4 Carbon (High)',
          responseModel: 'gemini-4-carbon',
          customMetadata: { model_enum: 'MODEL_PLACEHOLDER_M427' },
          usage: { model: 1427, inputTokens: '1500', outputTokens: '300', cacheReadTokens: '12000', apiProvider: 24, responseId: 'm427-ok' },
          ...overrides,
        },
      }],
    },
  });

  // 1) Matched clientModelConfigs placeholder -> routeMismatch === false
  const matched = trajectoryMetrics(mkTraj(), null, { knownModelEnums: enumMap, knownModelLabels: labelMap });
  assert.equal(matched.routeMismatch, false);

  // 2) Missing placeholder in knownModelEnums still passes when selectedModel & non-gray routedModel match
  const partialEnums = new Map([['1026', 'MODEL_GEMINI_3_8_FLASH_HIGH']]);
  const missingPlaceholder = trajectoryMetrics(mkTraj(), null, { knownModelEnums: partialEnums, knownModelLabels: labelMap });
  assert.equal(missingPlaceholder.routeMismatch, false);

  // 3) Real gray suffixes (-exp, -canary, -preview) and cross-model used_claude STILL trigger routeMismatch === true
  for (const suffix of ['exp', 'canary', 'preview']) {
    const gray = trajectoryMetrics(mkTraj({ responseModel: `gemini-4-carbon-${suffix}` }), null, { knownModelEnums: enumMap, knownModelLabels: labelMap });
    assert.equal(gray.routeMismatch, true, `-${suffix} must still flag routeMismatch`);
  }
  const crossClaude = trajectoryMetrics(mkTraj({
    responseModel: 'claude-sonnet-4-6',
    customMetadata: { model_enum: 'MODEL_PLACEHOLDER_M427', used_claude: 'true' },
    usage: { model: 1427, inputTokens: '1500', outputTokens: '300', cacheReadTokens: '12000', apiProvider: 26, responseId: 'm427-claude' },
  }), null, { knownModelEnums: enumMap, knownModelLabels: labelMap });
  assert.equal(crossClaude.routeMismatch, true);
  assert.equal(detectRouteMismatch({ selectedModel: 'Gemini 4 Neon (XHigh)', routedModel: 'gemini-4-neon', modelEnum: 'MODEL_PLACEHOLDER_M535', knownModelEnums: partialEnums }), false);
});
