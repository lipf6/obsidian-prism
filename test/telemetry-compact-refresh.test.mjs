import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

import { AntigravityClient } from '../vendor/pulse-dashboard/sidecars/panel/client.mjs';
import { MetricsStore } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import { TrajectoryReader } from '../vendor/pulse-dashboard/sidecars/panel/trajectory-reader.mjs';
import { trajectoryMetrics } from '../vendor/pulse-dashboard/sidecars/panel/metrics.mjs';
import { ensureMetricsCollector } from '../src/daemon/telemetry-cache.mjs';
import { createScopedRendererClient } from '../src/daemon/telemetry-scope.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const inlineMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'inline-fallback.js'));

const CID_1 = '11111111-2222-4333-8444-555555555555';
const CID_2 = '22222222-3333-4444-8555-666666666666';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function makeChatGen(stepIdx, createdIso, usedTokens, maxTokens = 512000, respId = 'r-1') {
  return {
    stepIndices: [stepIdx],
    chatModel: {
      model: 1427,
      modelDisplayName: 'Gemini 4 Carbon (High)',
      responseModel: 'gemini-4-carbon',
      timeToFirstToken: { seconds: 1, nanos: 100000000 },
      streamingDuration: { seconds: 3, nanos: 0 },
      usage: {
        model: 1427,
        inputTokens: '4000',
        outputTokens: '500',
        responseOutputTokens: '350',
        thinkingOutputTokens: '150',
        cacheReadTokens: '28000',
        cacheWriteTokens: '0',
        apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
        responseId: respId,
      },
      chatStartMetadata: {
        createdAt: createdIso,
        startStepIndex: Math.max(0, stepIdx - 1),
        contextWindowMetadata: { estimatedTokensUsed: usedTokens, maxContextTokens: maxTokens },
      },
    },
  };
}

function makeTrajectory(cid, {
  status = 'CASCADE_RUN_STATUS_IDLE',
  numTotalSteps = 4,
  usedTokens = 460800,
  maxTokens = 512000,
  createdIso = '2026-11-26T10:00:00.000Z',
  completedIso = '2026-11-26T10:00:05.000Z',
  checkpoint = null,
  cwu = null,
} = {}) {
  const steps = [
    { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: createdIso } },
    {
      type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE',
      metadata: { createdAt: createdIso, completedAt: completedIso },
      plannerResponse: { response: 'ok', toolCalls: [] },
    },
  ];
  if (checkpoint) steps.push(checkpoint);
  return {
    status,
    numTotalSteps,
    numTotalGeneratorMetadata: 1,
    ...(cwu ? { contextWindowUsage: cwu } : {}),
    trajectory: { cascadeId: cid, steps, generatorMetadata: [makeChatGen(1, createdIso, usedTokens, maxTokens)] },
  };
}

function createProxyClient(rendererRpc) {
  const client = new AntigravityClient({ rendererRpc });
  client.server = { mode: 'renderer-proxy', pid: 0, port: 0, csrf: '' };
  client.discoveredAt = client.now();
  return client;
}

// 1. 后端 Renderer-Proxy：freshContext 立即穿透 4.5s store 冷却 + 3.5s client peek 门禁，且 0 次触发配额/会话列表强刷
test('U9 Backend: freshContext bypasses 4.5s store cache & 3.5s client peek gate without forcing quota refresh', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-u9-store-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  let getUserStatusCalls = 0, listConvCalls = 0, peekCalls = 0, getTrajCalls = 0, compacted = false;
  const store = new MetricsStore({
    dataDir: tmpDir,
    rendererRpc: async (method) => {
      if (method === 'GetUserStatus') {
        getUserStatusCalls++;
        return {
          userStatus: {
            cascadeModelConfigData: {
              clientModelConfigs: [{
                label: 'Gemini 4 Carbon (High)',
                modelOrAlias: { model: 'gemini-4-carbon' },
                quotaInfo: { remainingFraction: 0.82, resetTime: '2026-11-26T15:00:00.000Z' },
              }],
            },
          },
        };
      }
      if (method === 'GetAllCascadeTrajectories') {
        listConvCalls++;
        return {
          trajectorySummaries: {
            [CID_1]: {
              cascadeId: CID_1,
              summary: 'Compact test',
              status: 'CASCADE_RUN_STATUS_IDLE',
              stepCount: compacted ? 5 : 4,
              lastModifiedTime: compacted ? '2026-11-26T10:01:00.000Z' : '2026-11-26T10:00:05.000Z',
            },
          },
        };
      }
      if (method === 'PeekContextState') {
        peekCalls++;
        return compacted
          ? {
            status: 'CASCADE_RUN_STATUS_IDLE',
            stepCount: 5,
            lastModifiedTime: '2026-11-26T10:01:00.000Z',
            contextWindowUsage: { estimatedTokensUsed: 26000, maxContextTokens: 512000, estimatedAfterCompaction: true, lastStepIndex: 4 },
          }
          : {
            status: 'CASCADE_RUN_STATUS_IDLE',
            stepCount: 4,
            lastModifiedTime: '2026-11-26T10:00:05.000Z',
            contextWindowUsage: { estimatedTokensUsed: 460800, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 1 },
          };
      }
      if (method === 'GetCascadeTrajectory') {
        getTrajCalls++;
        if (compacted) {
          return makeTrajectory(CID_1, {
            numTotalSteps: 5,
            usedTokens: 460800,
            completedIso: '2026-11-26T10:00:05.000Z',
            checkpoint: {
              type: 'CORTEX_STEP_TYPE_CHECKPOINT',
              status: 'CORTEX_STEP_STATUS_DONE',
              metadata: { createdAt: '2026-11-26T10:01:00.000Z', completedAt: '2026-11-26T10:01:00.000Z' },
              checkpoint: { checkpointIndex: 1, intentOnly: false, summaryTokens: 26000 },
            },
            cwu: { estimatedTokensUsed: 26000, maxContextTokens: 512000, estimatedAfterCompaction: true, lastStepIndex: 4 },
          });
        }
        return makeTrajectory(CID_1, { numTotalSteps: 4, usedTokens: 460800 });
      }
      return null;
    },
  });
  store.client.server = { mode: 'renderer-proxy', pid: 0, port: 0, csrf: '' };
  store.client.discoveredAt = store.client.now();
  t.after(() => store.dispose());

  const snap1 = await store.snapshot({ conversationId: CID_1 });
  assert.equal(snap1.speed.context.usedTokens, 460800);
  const initListCalls = listConvCalls;
  assert.equal(getUserStatusCalls, 1);
  assert.equal(getTrajCalls, 1);

  // 模拟 /compact 在 50ms 后完成（远短于 4.5s store 冷却与 3.5s client peek 门禁）
  compacted = true;
  await sleep(50);

  // 普通 snapshot 仍命中 4.5s 热缓存（空闲 0 额外开销）
  const cachedSnap = await store.snapshot({ conversationId: CID_1, force: false });
  assert.equal(cachedSnap.speed.context.usedTokens, 460800);
  assert.equal(getTrajCalls, 1);

  // freshContext: true 立即击穿 store 4.5s 缓存 + client 3.5s 门禁并回落水位
  const freshSnap = await store.snapshot({ conversationId: CID_1, freshContext: true });
  assert.equal(freshSnap.speed.context.usedTokens, 26000);
  assert.equal(freshSnap.speed.context.compacted, true);
  assert.ok(freshSnap.speed.context.usedFraction < 0.06);
  assert.equal(peekCalls, 1, 'should execute 1 lightweight PeekContextState');
  assert.equal(getTrajCalls, 2, 'should re-fetch trajectory immediately on compaction');
  assert.equal(getUserStatusCalls, 1, 'freshContext must NEVER trigger quota force-refresh');
  assert.equal(listConvCalls, initListCalls, 'freshContext must NEVER force listConversations');
});

// 2. 长对话运行中（>=200 步，20s 动态 TTL）：普通 token 上升原地复用，/compact 或骤降立即击穿
test('U9 Backend: long running conversation (>=200 steps) keeps 20s TTL on normal growth but breaks immediately on compaction or sharp drop', async () => {
  let trajCalls = 0, trajUsed = 380000, trajCwu = null;
  let peekState = {
    status: 'CASCADE_RUN_STATUS_RUNNING',
    stepCount: 220,
    lastModifiedTime: '2026-11-26T10:05:00.000Z',
    contextWindowUsage: { estimatedTokensUsed: 395000, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 219 },
  };
  const client = createProxyClient(async (method) => {
    if (method === 'PeekContextState') return peekState;
    if (method === 'GetCascadeTrajectory') {
      trajCalls++;
      return makeTrajectory(CID_1, { status: peekState.status, numTotalSteps: peekState.stepCount, usedTokens: trajUsed, cwu: trajCwu });
    }
    return null;
  });

  const t1 = await client.trajectory(CID_1);
  assert.equal(trajCalls, 1);
  assert.equal(t1.numTotalSteps, 220);

  // 普通 token 增长（380k -> 395k）原地刷新，不重拉全量轨迹
  const cacheKey = `local::${CID_1.toLowerCase()}`;
  const entry = client._proxyTrajCache.get(cacheKey);
  entry.at = Date.now() - 5000;
  entry.peekAt = Date.now() - 5000;
  const t2 = await client.trajectory(CID_1);
  assert.equal(trajCalls, 1, 'normal token growth must reuse cached trajectory in-place');
  assert.equal(t2.contextWindowUsage.estimatedTokensUsed, 395000);

  // 场景 A：estimatedAfterCompaction=true 立即击穿 20s TTL
  trajUsed = 395000;
  trajCwu = { estimatedTokensUsed: 28000, maxContextTokens: 512000, estimatedAfterCompaction: true, lastStepIndex: 220 };
  peekState = { status: 'CASCADE_RUN_STATUS_RUNNING', stepCount: 221, lastModifiedTime: '2026-11-26T10:05:08.000Z', contextWindowUsage: trajCwu };
  const t3 = await client.trajectory(CID_1, { freshContext: true });
  assert.equal(trajCalls, 2, 'estimatedAfterCompaction must immediately bust 20s TTL');
  assert.equal(t3.contextWindowUsage.estimatedTokensUsed, 28000);

  // 场景 B：无 estimatedAfterCompaction 布尔值，但 token 骤降 >=30% 且 >=10k -> 同样击穿 20s TTL
  const entry2 = client._proxyTrajCache.get(cacheKey);
  entry2.ctxSig.used = 300000;
  entry2.ctxSig.afterCompact = false;
  entry2.at = Date.now() - 4000;
  entry2.peekAt = Date.now() - 4000;
  trajCwu = { estimatedTokensUsed: 32000, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 221 };
  peekState = { status: 'CASCADE_RUN_STATUS_RUNNING', stepCount: 222, lastModifiedTime: '2026-11-26T10:05:15.000Z', contextWindowUsage: trajCwu };
  const t4 = await client.trajectory(CID_1);
  assert.equal(trajCalls, 3, 'sharp token drop (>=30% & >=10k) must bust 20s TTL even without freshContext');
  assert.equal(t4.contextWindowUsage.estimatedTokensUsed, 32000);
});

// 3. settled 缓存首次 peekMod 变更 & IDLE -> RUNNING 转换不再被空 peekMod 吞掉
test('U9 Backend: settled cache detects first lastModifiedTime change and IDLE->RUNNING transition', async () => {
  let trajCalls = 0;
  let peekPayload = { status: 'CASCADE_RUN_STATUS_IDLE', stepCount: 4, lastModifiedTime: '2026-11-26T10:00:05.000Z', contextWindowUsage: null };
  const client = createProxyClient(async (method) => {
    if (method === 'PeekContextState') return peekPayload;
    if (method === 'GetCascadeTrajectory') {
      trajCalls++;
      return makeTrajectory(CID_1, { status: peekPayload.status, numTotalSteps: peekPayload.stepCount, completedIso: '2026-11-26T10:00:05.000Z' });
    }
    return null;
  });

  await client.trajectory(CID_1);
  assert.equal(trajCalls, 1);

  peekPayload = { status: 'CASCADE_RUN_STATUS_IDLE', stepCount: 4, lastModifiedTime: '2026-11-26T10:00:20.000Z', contextWindowUsage: null };
  await client.trajectory(CID_1, { freshContext: true });
  assert.equal(trajCalls, 2, 'first peekMod newer than lastStepMs must invalidate settled cache');

  peekPayload = { status: 'CASCADE_RUN_STATUS_RUNNING', stepCount: 4, lastModifiedTime: '2026-11-26T10:00:20.000Z', contextWindowUsage: null };
  await client.trajectory(CID_1, { freshContext: true });
  assert.equal(trajCalls, 3, 'IDLE -> RUNNING transition must invalidate settled cache');
});

// 4. metrics.mjs cwuSharpDrop 兜底 & 新回合无缝恢复
test('U9 Metrics: cwuSharpDrop recovers context occupancy without estimatedAfterCompaction flag and restores on next chat turn', () => {
  const t0 = '2026-11-26T10:00:00.000Z', t2 = '2026-11-26T10:01:00.000Z';
  const dropped = trajectoryMetrics(makeTrajectory(CID_1, {
    usedTokens: 460800,
    createdIso: t0,
    completedIso: t0,
    cwu: { estimatedTokensUsed: 25600, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 1 },
  }));
  assert.equal(dropped.context.usedTokens, 25600);
  assert.equal(dropped.context.compacted, true);

  const nextTurn = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 4,
    numTotalGeneratorMetadata: 2,
    contextWindowUsage: { estimatedTokensUsed: 25600, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 1 },
    trajectory: {
      cascadeId: CID_1,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t0 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t0, completedAt: t0 }, plannerResponse: { response: 'a', toolCalls: [] } },
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t2 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t2, completedAt: t2 }, plannerResponse: { response: 'b', toolCalls: [] } },
      ],
      generatorMetadata: [makeChatGen(1, t0, 460800, 512000, 'r-1'), makeChatGen(3, t2, 52000, 512000, 'r-2')],
    },
  });
  assert.equal(nextTurn.context.usedTokens, 52000);
  assert.equal(nextTurn.context.compacted, undefined);
});

// 5. HTTP 直连 TrajectoryReader + backgroundOnly 30s 冷却绕过 + 进行中 CHECKPOINT 同步数回退重采
test('U9 HTTP Direct: TrajectoryReader freshContext bypasses 6s/30s summary throttle, rewinds pending CHECKPOINT, and MetricsStore bypasses 30s backgroundOnly cooldown', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-u9-http-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));

  let summaryCalls = 0, checkpointDone = false, nowMs = 1795600000000;
  const stepsCallOffsets = [];
  const mockClient = {
    now: () => nowMs,
    async discover() { return { pid: 100, port: 43210, csrf: 'tok' }; },
    async call(method, body) {
      if (method === 'GetAllCascadeTrajectories') {
        summaryCalls++;
        return {
          trajectorySummaries: {
            [CID_1]: {
              cascadeId: CID_1,
              stepCount: 4,
              status: checkpointDone ? 'CASCADE_RUN_STATUS_IDLE' : 'CASCADE_RUN_STATUS_RUNNING',
              lastModifiedTime: checkpointDone ? '2026-11-26T10:02:10.000Z' : '2026-11-26T10:02:00.000Z',
            },
          },
        };
      }
      if (method === 'GetCascadeTrajectorySteps') {
        const offset = Number(body?.stepOffset || 0);
        stepsCallOffsets.push(offset);
        const all = [
          { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-11-26T10:00:00.000Z' } },
          { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-11-26T10:00:02.000Z', completedAt: '2026-11-26T10:00:05.000Z' }, plannerResponse: { response: 'hi', toolCalls: [] } },
          {
            type: 'CORTEX_STEP_TYPE_CHECKPOINT',
            status: checkpointDone ? 'CORTEX_STEP_STATUS_DONE' : 'CORTEX_STEP_STATUS_RUNNING',
            metadata: { createdAt: '2026-11-26T10:02:00.000Z', ...(checkpointDone ? { completedAt: '2026-11-26T10:02:10.000Z' } : {}) },
            checkpoint: { checkpointIndex: 1, intentOnly: false, summaryTokens: 18000 },
          },
          { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: '2026-11-26T10:02:05.000Z', completedAt: '2026-11-26T10:02:06.000Z' }, plannerResponse: { response: 'next', toolCalls: [] } },
        ];
        return { steps: all.slice(offset), numTotalSteps: all.length };
      }
      if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
        const offset = Number(body?.generatorMetadataOffset || 0);
        // 末条 generatorMetadata 指向 step 3：若无 pending CHECKPOINT 扫描，增量 offset=3 会跳过 step 2
        const all = [makeChatGen(3, '2026-11-26T10:02:05.000Z', 420000)];
        return { generatorMetadata: all.slice(offset), numTotalGeneratorMetadata: all.length };
      }
      return {};
    },
  };

  const reader = new TrajectoryReader(mockClient);
  const r1 = await reader.read(CID_1, { force: false });
  assert.equal(summaryCalls, 1);
  assert.equal(r1.trajectory.steps[2].status, 'CORTEX_STEP_STATUS_RUNNING');

  checkpointDone = true;
  nowMs += 500;
  const r2 = await reader.read(CID_1, { force: false, freshContext: true });
  assert.equal(summaryCalls, 2, 'freshContext must bypass 6s summary cache & 30s force throttle');
  assert.ok(stepsCallOffsets.includes(2), 'pending CHECKPOINT at index 2 must rewind stepOffset from 3 back to 2');
  assert.equal(r2.trajectory.steps[2].status, 'CORTEX_STEP_STATUS_DONE');

  // MetricsStore backgroundOnly 30s 冷却绕过验证
  const bgSummaryFreshArgs = [];
  let bgStarted = 0;
  const bgStore = new MetricsStore({ dataDir: tmpDir });
  t.after(() => bgStore.dispose());
  bgStore.client.server = { pid: 100, port: 43210, csrf: 'tok' };
  bgStore.client.reader.summary = async (_id, _prov, force, freshContext) => {
    bgSummaryFreshArgs.push({ force, freshContext });
    return { stepCount: 1801, lastModifiedTime: '2026-11-26T10:03:00.000Z', status: 'CASCADE_RUN_STATUS_IDLE' };
  };
  bgStore.background = { state: () => ({ state: 'idle' }), request: () => { bgStarted++; return true; }, dispose: () => {} };
  bgStore.sessions.set(CID_1, {
    data: { context: { usedTokens: 450000, maxTokens: 512000, usedFraction: 0.88 } },
    updatedAt: Date.now() - 5000,
    backgroundOnly: true,
    backgroundReady: true,
    backgroundCompletedAt: Date.now() - 1000,
    backgroundCheckedAt: Date.now() - 100,
    backgroundRevision: JSON.stringify([1800, '2026-11-26T10:00:00.000Z', 'CASCADE_RUN_STATUS_IDLE', null]),
    pending: null,
  });

  await bgStore.session(CID_1, false, { freshContext: true });
  assert.equal(bgSummaryFreshArgs.length, 1, 'freshContext must bypass 30s backgroundOnly cooldown');
  assert.equal(bgSummaryFreshArgs[0].freshContext, true);
  assert.equal(bgStarted, 1, 'changed revision under freshContext must immediately restart background refresh');
});

// 6. Daemon telemetry-cache.mjs：向 _lazyStore.snapshot 透传 freshContext 且不误置 force
test('U9 Daemon: ensureMetricsCollector forwards freshContext to _lazyStore.snapshot without escalating force', async () => {
  const received = [];
  const collect = await ensureMetricsCollector({
    _lazyStore: {
      async snapshot(input) {
        received.push(input);
        return { groups: [], speed: { context: { usedTokens: 20000, maxTokens: 512000, usedFraction: 0.04 } } };
      },
    },
  });
  await collect({ conversationId: CID_1, force: false, freshContext: true });
  assert.equal(received.length, 1);
  assert.equal(received[0].freshContext, true);
  assert.equal(received[0].force, false);
  assert.equal(received[0].conversationId, CID_1);
});

// 7 & 8. 前端 inline-fallback.js 完整事件驱动快刷、早停、二次压缩、busy 结束复核、竞态防回滚、mRes 联动与零泄漏
function createCompactMockEnv({ cid = CID_1 } = {}) {
  const winListeners = new Map(), docListeners = new Map(), mos = [];
  const addL = (m, t, f) => { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(f); };
  const remL = (m, t, f) => { m.get(t)?.delete(f); };
  const emitL = (m, t, ev = {}) => { for (const f of [...(m.get(t) || [])]) f({ type: t, ...ev }); };

  function matchSingle(el, part) {
    let s = part.trim();
    if (!s) return false;
    const tagM = s.match(/^[a-zA-Z0-9-]+/);
    if (tagM) { if (el.tagName !== tagM[0].toUpperCase()) return false; s = s.slice(tagM[0].length); }
    for (const m of s.matchAll(/#([a-zA-Z0-9_-]+)/g)) if (el.id !== m[1]) return false;
    for (const m of s.matchAll(/\.([a-zA-Z0-9_-]+)/g)) if (!(el.className || '').split(/\s+/).includes(m[1])) return false;
    for (const m of s.matchAll(/\[([a-zA-Z0-9_-]+)(?:(\^)?=["']?([^"'\]]+)["']?)?\]/g)) {
      if (!el.hasAttribute(m[1])) return false;
      const got = el.getAttribute(m[1]) || '';
      if (m[3] !== undefined && (m[2] === '^' ? !got.startsWith(m[3]) : got !== m[3])) return false;
    }
    return true;
  }

  function matchSel(el, sel) {
    return String(sel).split(',').some((raw) => {
      const parts = raw.trim().split(/\s+/).filter(Boolean);
      if (!parts.length || !matchSingle(el, parts.at(-1))) return false;
      let cur = el.parentElement;
      for (let i = parts.length - 2; i >= 0; i--) {
        let ok = false;
        while (cur) { if (matchSingle(cur, parts[i])) { ok = true; cur = cur.parentElement; break; } cur = cur.parentElement; }
        if (!ok) return false;
      }
      return true;
    });
  }

  const walk = (root, fn) => { for (const c of root.children || []) { fn(c); walk(c, fn); } };
  function mkEl(tag) {
    const attrs = new Map(), styleProps = new Map();
    const style = {
      setProperty(k, v) { styleProps.set(k, String(v)); this[k] = String(v); },
      removeProperty(k) { styleProps.delete(k); delete this[k]; },
    };
    const el = {
      nodeType: 1, tagName: String(tag).toUpperCase(), children: [], parentNode: null, parentElement: null,
      shadowRoot: null, isConnected: true, textContent: '', value: undefined, hidden: false, style,
      get id() { return attrs.get('id') || ''; },
      set id(v) { if (v) attrs.set('id', String(v)); else attrs.delete('id'); },
      get className() { return attrs.get('class') || ''; },
      set className(v) { attrs.set('class', String(v || '')); },
      get firstElementChild() { return el.children[0] || null; },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'hidden') el.hidden = true; },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); if (k === 'hidden') el.hidden = false; },
      appendChild(c) {
        if (c.parentNode) c.remove();
        c.parentNode = el; c.parentElement = el.tagName === '#SHADOW-ROOT' ? null : el; c.isConnected = el.isConnected;
        el.children.push(c); return c;
      },
      insertBefore(c, ref) {
        if (!ref) return el.appendChild(c);
        const i = el.children.indexOf(ref);
        if (i < 0) return el.appendChild(c);
        if (c.parentNode) c.remove();
        c.parentNode = el; c.parentElement = el.tagName === '#SHADOW-ROOT' ? null : el; c.isConnected = el.isConnected;
        el.children.splice(i, 0, c); return c;
      },
      remove() {
        if (el.parentNode) {
          const i = el.parentNode.children.indexOf(el);
          if (i >= 0) el.parentNode.children.splice(i, 1);
          el.parentNode = el.parentElement = null;
        }
        el.isConnected = false;
      },
      contains(n) { let cur = n; while (cur) { if (cur === el) return true; cur = cur.parentNode || cur.parentElement; } return false; },
      matches: (s) => matchSel(el, s),
      closest(s) { let cur = el; while (cur) { if (matchSel(cur, s)) return cur; cur = cur.parentElement; } return null; },
      querySelector(s) { let hit = null; walk(el, (c) => { if (!hit && matchSel(c, s)) hit = c; }); return hit; },
      querySelectorAll(s) { const out = []; walk(el, (c) => { if (matchSel(c, s)) out.push(c); }); return out; },
      getElementById(id) { let hit = null; walk(el, (c) => { if (!hit && c.id === id) hit = c; }); return hit; },
      attachShadow() { const sr = mkEl('#SHADOW-ROOT'); el.shadowRoot = sr; return sr; },
      addEventListener() {}, removeEventListener() {},
      getBoundingClientRect: () => ({ width: 960, height: 32 }),
    };
    return el;
  }

  const documentElement = mkEl('html'), body = mkEl('body'), conv = mkEl('div'), inputBox = mkEl('div'), editor = mkEl('div'), footer = mkEl('div'), sendBtn = mkEl('button');
  documentElement.appendChild(body);
  conv.setAttribute('data-testid', 'conversation-view'); conv.setAttribute('data-cascade-id', cid);
  inputBox.setAttribute('data-testid', 'agent-input-box');
  editor.setAttribute('contenteditable', 'true');
  footer.className = 'agy-composer-footer';
  sendBtn.setAttribute('data-testid', 'input-send-button');
  footer.appendChild(sendBtn); inputBox.appendChild(editor); inputBox.appendChild(footer); conv.appendChild(inputBox); body.appendChild(conv);

  const slashMenu = mkEl('div'), slashCompactOpt = mkEl('div');
  slashMenu.setAttribute('role', 'listbox');
  slashCompactOpt.id = 'typeahead-item-0'; slashCompactOpt.setAttribute('role', 'option');
  slashCompactOpt.textContent = '/compact Summarize conversation context';
  slashMenu.appendChild(slashCompactOpt); body.appendChild(slashMenu);

  const document = {
    hidden: false, documentElement, body, activeElement: editor, createElement: mkEl,
    querySelector: (s) => documentElement.querySelector(s),
    querySelectorAll: (s) => documentElement.querySelectorAll(s),
    getElementById: (id) => documentElement.getElementById(id),
    addEventListener: (t, f) => addL(docListeners, t, f),
    removeEventListener: (t, f) => remL(docListeners, t, f),
  };
  class MockMutationObserver {
    constructor(cb) { this.cb = cb; this.active = false; this.target = null; mos.push(this); }
    observe(target) { this.active = true; this.target = target; }
    disconnect() { this.active = false; }
    trigger(recs = [{ type: 'childList', target: footer, addedNodes: [], removedNodes: [] }]) { if (this.active) this.cb(recs); }
  }
  const window = {
    document,
    location: { href: `https://local/c/${cid}`, pathname: `/c/${cid}`, hash: '' },
    history: { pushState() {}, replaceState() {} },
    navigator: { language: 'zh-CN', languages: ['zh-CN'] },
    MutationObserver: MockMutationObserver,
    requestAnimationFrame: (cb) => { cb(); return 1; },
    cancelAnimationFrame() {},
    addEventListener: (t, f) => addL(winListeners, t, f),
    removeEventListener: (t, f) => remL(winListeners, t, f),
  };
  return {
    window, document, body, footer, editor, sendBtn, slashCompactOpt, mkEl, mos, winListeners, docListeners,
    emitWin: (t, ev) => emitL(winListeners, t, ev),
    emitDoc: (t, ev) => emitL(docListeners, t, ev),
  };
}

function makeSnap(usedTokens, { maxTokens = 512000, compacted = false, sampledAt = new Date().toISOString() } = {}) {
  return {
    connection: 'renderer-proxy',
    groups: [{ id: 'gemini', name: 'Gemini', windows: { '5h': { remaining: 0.85 } } }],
    speed: {
      model: 'Gemini 4 Carbon (High)', rounds: 6, tps: 55.2, latestTps: 60.1, ttftSeconds: 1.1, cacheHitRate: 0.88,
      context: { model: 'Gemini 4 Carbon (High)', usedTokens, maxTokens, usedFraction: usedTokens / maxTokens, compacted, sampledAt },
    },
  };
}

test('U9 Frontend: /compact Enter, send click, slash option & Stop-button removal trigger fast freshContext refresh and auto-stop on drop (incl. second /compact)', async () => {
  const env = createCompactMockEnv({ cid: CID_1 });
  const calls = [];
  let currentSnap = makeSnap(460800, { compacted: false, sampledAt: '2026-11-26T10:00:00.000Z' });
  let freshCount = 0;

  env.window.__agPrismMetricsCall = (raw) => {
    const { id, input } = JSON.parse(raw);
    calls.push(input);
    if (input.freshContext) {
      freshCount++;
      if (freshCount === 2) currentSnap = makeSnap(25600, { compacted: true, sampledAt: '2026-11-26T10:00:02.000Z' });
      if (freshCount === 3) currentSnap = makeSnap(153600, { compacted: true, sampledAt: '2026-11-26T10:01:01.000Z' });
      if (freshCount === 4) currentSnap = makeSnap(30720, { compacted: true, sampledAt: '2026-11-26T10:01:02.000Z' });
    }
    queueMicrotask(() => env.window.__agPrismMetricsResolve(id, currentSnap));
  };

  const ctl = inlineMod.createTelemetryController({ window: env.window, document: env.document });
  ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
  await sleep(30);
  const bar = ctl.getPrimaryBar();
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '90%');

  // 1) Enter 提交 /compact：~1.2s 内回落至 5% 并自动早停
  env.editor.textContent = '/compact';
  env.emitDoc('keydown', { key: 'Enter', target: env.editor });
  await sleep(1300);
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '5%');
  assert.equal(freshCount, 2, 'burst must auto-stop immediately after compacted drop');
  await sleep(1050);
  assert.equal(freshCount, 2, 'no extra freshContext polling after auto-stop');

  // 2) 二次 /compact（基准已为 compacted=true、30%）不得因 sampledAt 变化误早停
  currentSnap = makeSnap(153600, { compacted: true, sampledAt: '2026-11-26T10:01:00.000Z' });
  await ctl.refresh({ immediate: true });
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '30%');
  ctl.notifyCompact(CID_1, [40, 50, 80, 100]);
  await sleep(160);
  assert.equal(freshCount, 4, 'second /compact must NOT prematurely stop before tokens drop');
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '6%');

  // 3) 点击发送按钮 & 斜杠菜单 /compact
  const beforeSend = freshCount;
  env.editor.textContent = '/compact';
  env.emitDoc('click', { target: env.sendBtn });
  await sleep(520);
  assert.ok(freshCount > beforeSend, 'clicking send button with /compact must trigger burst');

  const beforeSlash = freshCount;
  env.emitDoc('click', { target: env.slashCompactOpt });
  await sleep(780);
  assert.ok(freshCount > beforeSlash, 'clicking slash /compact option must trigger burst');

  // 4) Stop/Cancel 按钮消失（wasBusy -> !nowBusy）自动触发 180ms 快速复核
  currentSnap = makeSnap(435200, { compacted: false, sampledAt: '2026-11-26T10:02:00.000Z' });
  await ctl.refresh({ immediate: true });
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '85%');

  const stopBtn = env.mkEl('button');
  stopBtn.setAttribute('data-testid', 'input-cancel-button');
  env.footer.appendChild(stopBtn);
  const seatMo = env.mos.find((m) => m.active && m.target === env.body);
  seatMo.trigger([{ type: 'childList', target: env.footer, addedNodes: [stopBtn], removedNodes: [] }]);

  currentSnap = makeSnap(35840, { compacted: true, sampledAt: '2026-11-26T10:02:02.000Z' });
  stopBtn.remove();
  const beforeBusyDone = freshCount;
  seatMo.trigger([{ type: 'childList', target: env.footer, addedNodes: [], removedNodes: [stopBtn] }]);
  await sleep(260);
  assert.ok(freshCount > beforeBusyDone, 'busy->idle transition must trigger fast freshContext recheck');
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '7%');
  assert.ok(calls.filter((c) => c.freshContext).every((c) => c.force === false), 'freshContext bursts must never set force=true');

  ctl.destroy();
});

test('U9 Frontend: reqGen prevents stale slow poll rollback, mRes syncs UI immediately without cross-session bleed, blur suspends burst & destroy leaks 0 listeners', async () => {
  const env = createCompactMockEnv({ cid: CID_1 });
  const resolvers = [];
  let burstCalls = 0;
  env.window.__agPrismMetricsCall = (raw) => {
    const { id, input } = JSON.parse(raw);
    if (input.freshContext) burstCalls++;
    resolvers.push({ id, input, resolve: (snap) => env.window.__agPrismMetricsResolve(id, snap) });
  };

  const ctl = inlineMod.createTelemetryController({ window: env.window, document: env.document });
  ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
  resolvers.shift().resolve(makeSnap(450560, { sampledAt: '2026-11-26T10:00:00.000Z' }));
  await sleep(10);
  const bar = ctl.getPrimaryBar();
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '88%');

  // 1) 竞态防回滚：慢普通请求晚于 freshContext 快刷到达，reqGen 丢弃 88% 旧包
  const slowP = ctl.refresh({ immediate: true });
  const fastP = ctl.refresh({ immediate: true, freshContext: true });
  assert.equal(resolvers.length, 2, 'freshContext must bypass normal in-flight single-flight dedupe');
  const [slowReq, fastReq] = [resolvers.shift(), resolvers.shift()];
  fastReq.resolve(makeSnap(25600, { compacted: true, sampledAt: '2026-11-26T10:00:05.000Z' }));
  await fastP;
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '5%');
  slowReq.resolve(makeSnap(450560, { compacted: false, sampledAt: '2026-11-26T10:00:01.000Z' }));
  await slowP;
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '5%');

  // 2) mRes 跨桥即时同步渲染 + 防旧 sampledAt 回滚 + 防跨会话串台
  const pNew = env.window.agPulseHost.getMetrics({ conversationId: CID_1 });
  resolvers.shift().resolve(makeSnap(20480, { compacted: true, sampledAt: '2026-11-26T10:00:06.000Z' }));
  await pNew;
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '4%');

  const pOld = env.window.agPulseHost.getMetrics({ conversationId: CID_1 });
  resolvers.shift().resolve(makeSnap(400000, { compacted: false, sampledAt: '2026-11-26T10:00:02.000Z' }));
  await pOld;
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '4%');

  const pOther = env.window.agPulseHost.getMetrics({ conversationId: CID_2 });
  resolvers.shift().resolve(makeSnap(358400, { compacted: false, sampledAt: '2026-11-26T10:00:09.000Z' }));
  await pOther;
  assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '4%');

  // 3) 失焦/隐藏 0 后台开销 & destroy() 100% 清理监听器
  const beforeBlur = burstCalls;
  ctl.notifyCompact(CID_1, [60, 60]);
  env.emitWin('blur');
  await sleep(140);
  assert.equal(burstCalls, beforeBlur, 'active burst must cancel immediately on window blur');
  assert.equal(ctl.notifyCompact(CID_1, [30]), false, 'notifyCompact must no-op while blurred');

  ctl.destroy();
  assert.equal([...env.winListeners.values()].reduce((a, s) => a + s.size, 0), 0);
  assert.equal([...env.docListeners.values()].reduce((a, s) => a + s.size, 0), 0);
});

test('U9 Frontend: burstGen prevents same-session re-arm race (no early-clear or parallel timer chains) & isStaleResult never pollutes snapByCid', async () => {
  const env = createCompactMockEnv({ cid: CID_1 });
  const pending = [];
  let freshCalls = 0;
  env.window.__agPrismMetricsCall = (raw) => {
    const { id, input } = JSON.parse(raw);
    if (input.freshContext) freshCalls++;
    pending.push({ id, input, resolve: (snap) => env.window.__agPrismMetricsResolve(id, snap) });
  };

  const ctl = inlineMod.createTelemetryController({ window: env.window, document: env.document });
  try {
    ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
    pending.shift().resolve(makeSnap(450560, { compacted: false, sampledAt: '2026-11-26T10:00:00.000Z' }));
    await sleep(10);
    const bar = ctl.getPrimaryBar();
    const conv = env.document.querySelector('[data-testid="conversation-view"]');
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '88%');

    // 1) 同会话二次 armCompactBurst：旧代际在途请求返回“已压缩”结果绝不能误清第 2 代际定时链
    ctl.notifyCompact(CID_1, [20, 40, 40]);
    await sleep(35);
    assert.equal(freshCalls, 1, 'gen-1 first tick should be in-flight');
    const gen1Req = pending.shift();

    // 在 gen-1 请求挂起期间，同会话触发第 2 次 burst（burstGen 递增）
    ctl.notifyCompact(CID_1, [45, 50]);
    // gen-1 返回已压缩快照（若无 burstGen 校验，将命中 isCompactedDrop 并误调 clrBurst() 清掉 gen-2！）
    gen1Req.resolve(makeSnap(25600, { compacted: true, sampledAt: '2026-11-26T10:00:02.000Z' }));
    await sleep(70);
    assert.equal(freshCalls, 2, 'gen-1 compacted reply must NOT clear gen-2 burst timer');

    // 2) 同会话再次重装：旧代际在途请求返回未压缩结果绝不能启动并行第二条定时链
    const gen2Req = pending.shift();
    ctl.notifyCompact(CID_1, [80, 200]);
    // gen-2 返回未压缩快照（若无 burstGen 校验，将继续 stTm(tick, ...) 形成并行定时链！）
    gen2Req.resolve(makeSnap(450560, { compacted: false, sampledAt: '2026-11-26T10:00:01.000Z' }));
    await sleep(110);
    assert.equal(freshCalls, 3, 'gen-2 stale reply must NOT spawn a parallel timer chain');
    // 清理 gen-3 在途请求并让其早停
    pending.shift().resolve(makeSnap(25600, { compacted: true, sampledAt: '2026-11-26T10:00:05.000Z' }));
    await sleep(30);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '5%');

    // 3) isStaleResult 拦截过期回包时直接返回，绝不写回 snapByCid（含 groups=[] 与 groups=[...] 两种形态）
    const slowP1 = ctl.refresh({ immediate: true });
    const fastP1 = ctl.refresh({ immediate: true, freshContext: true });
    const slowReq1 = pending.shift();
    const fastReq1 = pending.shift();
    fastReq1.resolve(makeSnap(20480, { compacted: true, sampledAt: '2026-11-26T10:00:10.000Z' }));
    await fastP1;
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '4%');

    // 过期慢回包携带 groups: []（绕过 mRes L253）直达 L712 isStaleResult，不得污染 snapByCid
    slowReq1.resolve({
      connection: 'renderer-proxy',
      groups: [],
      speed: {
        model: 'Gemini 4 Carbon (High)',
        context: { model: 'Gemini 4 Carbon (High)', usedTokens: 450560, maxTokens: 512000, usedFraction: 0.88, compacted: false, sampledAt: '2026-11-26T10:00:09.000Z' },
      },
    });
    await slowP1;
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '4%');
    assert.equal(ctl.getSnapshotForBar(CID_1)?.speed?.context?.usedTokens, 20480, 'stale reply (groups=[]) must NOT overwrite snapByCid');

    // 过期慢回包携带 groups=[...] 且较旧 sampledAt，同样不得污染 snapByCid
    const slowP2 = ctl.refresh({ immediate: true });
    const fastP2 = ctl.refresh({ immediate: true, freshContext: true });
    const slowReq2 = pending.shift();
    const fastReq2 = pending.shift();
    fastReq2.resolve(makeSnap(25600, { compacted: true, sampledAt: '2026-11-26T10:00:15.000Z' }));
    await fastP2;
    slowReq2.resolve(makeSnap(440320, { compacted: false, sampledAt: '2026-11-26T10:00:12.000Z' }));
    await slowP2;
    assert.equal(ctl.getSnapshotForBar(CID_1)?.speed?.context?.usedTokens, 25600, 'stale reply (older sampledAt) must NOT overwrite snapByCid');

    // 切到 CID_2 再切回 CID_1：0ms 瞬显必须保持 5%，绝不短暂闪回 86%/88% 旧值
    conv.setAttribute('data-cascade-id', CID_2);
    env.window.location.pathname = `/c/${CID_2}`;
    env.window.location.href = `https://local/c/${CID_2}`;
    env.emitWin('popstate');
    conv.setAttribute('data-cascade-id', CID_1);
    env.window.location.pathname = `/c/${CID_1}`;
    env.window.location.href = `https://local/c/${CID_1}`;
    env.emitWin('popstate');
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '5%', 'returning to CID_1 must render 5% from LRU without flashing stale value');
  } finally {
    ctl.destroy();
  }
});

test('Scoped renderer trajectory cache keeps the newer refresh after an older response arrives', async () => {
  const pending = [];
  const client = createScopedRendererClient({
    invokeRendererLsRpc: () => new Promise((resolve) => pending.push(resolve)),
  }, { pageId: 'page-1' }, 'local');
  const older = client.trajectory(CID_1);
  const refresh = client.trajectory(CID_1, { force: true });
  assert.equal(pending.length, 2);

  const newerData = { version: 2, status: 'CASCADE_RUN_STATUS_IDLE' };
  pending[1](newerData);
  assert.equal(await refresh, newerData);

  const olderData = { version: 1, status: 'CASCADE_RUN_STATUS_IDLE' };
  pending[0](olderData);
  assert.equal(await older, olderData);

  const cached = client.trajectory(CID_1);
  assert.equal(pending.length, 2);
  assert.equal(await cached, newerData);
});

test('Scoped renderer trajectory cache guards freshContext & older-first completion against stale overwrite', async () => {
  const pending = [];
  const client = createScopedRendererClient({
    invokeRendererLsRpc: () => new Promise((resolve) => pending.push(resolve)),
  }, { pageId: 'page-2' }, 'local');

  // 1) freshContext refresh completes before older read -> late older response must not clobber cache
  const older1 = client.trajectory(CID_1);
  const fresh1 = client.trajectory(CID_1, { freshContext: true });
  assert.equal(pending.length, 2);

  const v2 = { version: 2, status: 'CASCADE_RUN_STATUS_IDLE' };
  const v1 = { version: 1, status: 'CASCADE_RUN_STATUS_IDLE' };
  pending[1](v2);
  assert.equal(await fresh1, v2);
  pending[0](v1);
  assert.equal(await older1, v1);
  assert.equal(await client.trajectory(CID_1), v2);
  assert.equal(pending.length, 2);

  // 2) older read completes BEFORE superseded force refresh -> must not pre-populate cache with stale data
  const older2 = client.trajectory(CID_2);
  const force2 = client.trajectory(CID_2, { force: true });
  assert.equal(pending.length, 4);

  const stale2 = { version: 10, status: 'CASCADE_RUN_STATUS_IDLE' };
  const fresh2 = { version: 11, status: 'CASCADE_RUN_STATUS_IDLE' };
  pending[2](stale2);
  assert.equal(await older2, stale2);
  // Concurrent read while force2 is still in-flight must coalesce onto force2 rather than returning stale2
  const joined = client.trajectory(CID_2);
  assert.equal(pending.length, 4);
  pending[3](fresh2);
  assert.equal(await force2, fresh2);
  assert.equal(await joined, fresh2);
  assert.equal(await client.trajectory(CID_2), fresh2);
});

test('Telemetry footer bar tier cuts (Issue #146): 750px/768px show tok/s in compact & both modes, narrow widths fold cleanly with 0-reflow mode switch', async () => {
  const env = createCompactMockEnv({ cid: CID_1 });
  let rectCalls = 0;
  let curW = 750;
  const ros = [];
  env.footer.getBoundingClientRect = () => {
    rectCalls += 1;
    return { left: 0, top: 0, width: curW, height: 32, right: curW, bottom: 32 };
  };
  env.window.ResizeObserver = class {
    constructor(cb) { this.cb = cb; ros.push(this); }
    observe() {}
    disconnect() {}
  };
  env.window.__agPrismMetricsCall = (raw) => {
    const { id } = JSON.parse(raw);
    const snap = makeSnap(102400, { sampledAt: '2026-11-27T12:00:00.000Z' });
    snap.groups[0].windows.weekly = { available: true, remaining: 0.61 };
    queueMicrotask(() => env.window.__agPrismMetricsResolve(id, snap));
  };

  const ctl = inlineMod.createTelemetryController({ window: env.window, document: env.document });
  try {
    ctl.sync({ telemetryModule: 'on', telemetryQuotaMode: 'compact', language: 'zh-CN' });
    await sleep(20);
    const bar = ctl.getPrimaryBar();
    const ro = ros[0];
    assert.ok(bar && ro, 'bar and ResizeObserver must be mounted');

    const resizeTo = (w) => {
      curW = w;
      ro.cb([{ borderBoxSize: [{ inlineSize: w }] }]);
    };

    // Standard desktop composer widths (750px footer / 768px composer) must show tok/s (tier 0)
    assert.equal(env.footer.getAttribute('data-t'), '0');
    assert.equal(bar.getAttribute('data-t'), '0', '750px desktop footer must render tier 0 (tok/s visible)');
    assert.equal(bar.shadowRoot.getElementById('tps').textContent, '55.2');

    resizeTo(768);
    assert.equal(bar.getAttribute('data-t'), '0', '768px desktop width must render tier 0 (tok/s visible)');

    // Compact mode graceful multi-tier collapse: 700 -> 0, 650 -> 1, 600 -> 1 2, 480 -> 1 2 3, 400 -> 1 2 3 4, 340 -> 1 2 3 4 5
    resizeTo(700);
    assert.equal(bar.getAttribute('data-t'), '0', '700px compact must keep tok/s visible');
    resizeTo(650);
    assert.equal(env.footer.getAttribute('data-t'), '0');
    assert.equal(bar.getAttribute('data-t'), '1', '650px compact folds tok/s first');
    resizeTo(600);
    assert.equal(env.footer.getAttribute('data-t'), '0');
    assert.equal(bar.getAttribute('data-t'), '1 2', '600px compact folds cache next');
    resizeTo(480);
    assert.equal(env.footer.getAttribute('data-t'), '0');
    assert.equal(bar.getAttribute('data-t'), '1 2 3', '480px compact folds quota while keeping model intact');
    resizeTo(400);
    assert.equal(env.footer.getAttribute('data-t'), '1');
    assert.equal(bar.getAttribute('data-t'), '1 2 3 4');
    resizeTo(340);
    assert.equal(env.footer.getAttribute('data-t'), '1 2');
    assert.equal(bar.getAttribute('data-t'), '1 2 3 4 5');

    // Rebounding from 340px back to 750px must clear +12px hysteresis and restore tok/s
    resizeTo(750);
    assert.equal(env.footer.getAttribute('data-t'), '0');
    assert.equal(bar.getAttribute('data-t'), '0', 'Rebounding from narrow to 750px must restore tier 0 (tok/s)');

    // Both-quota mode: 750px/768px still show tok/s (even after narrow rebound to 744px), while 700px folds tok/s with 0 sync rect reads
    const readsBeforeModeSwitch = rectCalls;
    ctl.sync({ telemetryModule: 'on', telemetryQuotaMode: 'both', language: 'zh-CN' });
    assert.equal(rectCalls, readsBeforeModeSwitch, 'Switching quota mode on observed footer must perform 0 getBoundingClientRect reads');
    assert.equal(bar.getAttribute('data-t'), '0', '750px both-quota mode must still show tok/s');

    resizeTo(700);
    assert.equal(bar.getAttribute('data-t'), '1', '700px both-quota mode folds tok/s earlier to protect composer controls');
    resizeTo(620);
    assert.equal(bar.getAttribute('data-t'), '1 2');
    resizeTo(540);
    assert.equal(bar.getAttribute('data-t'), '1 2 3');
    resizeTo(340);
    assert.equal(bar.getAttribute('data-t'), '1 2 3 4 5');
    resizeTo(744);
    assert.equal(bar.getAttribute('data-t'), '0', 'Both-quota rebound to 744px standard footer must clear +12px hysteresis and restore tok/s');

    // Live switch back to compact at 700px immediately restores tier 0 without needing another resize
    resizeTo(700);
    assert.equal(bar.getAttribute('data-t'), '1');
    ctl.sync({ telemetryModule: 'on', telemetryQuotaMode: 'compact', language: 'zh-CN' });
    assert.equal(bar.getAttribute('data-t'), '0', 'Switching both -> compact at 700px must immediately restore tok/s');
    assert.equal(rectCalls, readsBeforeModeSwitch, 'All RO resizes & mode toggles must trigger 0 sync getBoundingClientRect calls');
  } finally {
    ctl.destroy();
  }
});

test('Telemetry { unchanged: true } broadcasts shared __agPrismMetricsLast snapshot to sibling instances with 0 extra RPCs (P2-4)', async () => {
  const env = createCompactMockEnv({ cid: CID_1 });

  // Add a second split-pane composer sharing CID_1, and a third pane on CID_2 (must stay isolated)
  const addPane = (cid) => {
    const cv = env.mkEl('div');
    cv.setAttribute('data-testid', 'conversation-view');
    cv.setAttribute('data-cascade-id', cid);
    const box = env.mkEl('div');
    box.setAttribute('data-testid', 'agent-input-box');
    const ft = env.mkEl('div');
    ft.className = 'agy-composer-footer';
    const send = env.mkEl('button');
    send.setAttribute('data-testid', 'input-send-button');
    ft.appendChild(send);
    box.appendChild(ft);
    cv.appendChild(box);
    env.body.appendChild(cv);
    return { cv, ft };
  };
  const pane2 = addPane(CID_1);
  const pane3 = addPane(CID_2);

  let rpcCalls = 0;
  let replyUnchanged = false;
  const snap1 = makeSnap(102400, { sampledAt: '2026-11-27T12:00:00.000Z' });
  snap1.sig = 'sig-v1-000000001';
  const snap2 = makeSnap(204800, { sampledAt: '2026-11-27T12:00:05.000Z' });
  snap2.sig = 'sig-v2-000000002';
  snap2.speed.tps = 77.7;
  const snapOther = makeSnap(51200, { sampledAt: '2026-11-27T12:00:00.000Z' });
  snapOther.sig = 'sig-c2-000000001';

  const renderEvents = [];
  env.window.__agPulseExternalBridge = (ev) => {
    if (ev?.event === 'render') renderEvents.push(ev);
  };
  env.window.__agPrismMetricsCall = (raw) => {
    rpcCalls += 1;
    const { id, input } = JSON.parse(raw);
    if (replyUnchanged && input.conversationId === CID_1) {
      queueMicrotask(() => env.window.__agPrismMetricsResolve(id, { unchanged: true, sig: snap2.sig, transport: 'renderer-proxy' }));
      return;
    }
    const payload = input.conversationId === CID_2 ? snapOther : snap1;
    queueMicrotask(() => env.window.__agPrismMetricsResolve(id, payload));
  };

  const ctl = inlineMod.createTelemetryController({ window: env.window, document: env.document });
  try {
    ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
    await sleep(30);

    const bar1 = ctl.getBarForView(env.footer);
    const bar2 = ctl.getBarForView(pane2.ft);
    const bar3 = ctl.getBarForView(pane3.ft);
    assert.ok(bar1 && bar2 && bar3, 'All 3 panes must mount telemetry bars');
    assert.equal(bar1.shadowRoot.getElementById('context-percent').textContent, '20%');
    assert.equal(bar2.shadowRoot.getElementById('context-percent').textContent, '20%');
    assert.equal(bar3.shadowRoot.getElementById('context-percent').textContent, '10%');

    // Simulate shared __agPrismMetricsLast already holding newer snap2 (e.g. written by bridge/sibling),
    // then next bridge call receives { unchanged: true } -> both CID_1 sibling bars sync to snap2 with 0 extra RPCs!
    env.window.__agPrismMetricsLast.set(CID_1, { at: Date.now(), snap: snap2, inc: true, sig: snap2.sig, tr: 'renderer-proxy' });
    replyUnchanged = true;
    renderEvents.length = 0;
    const callsBefore = rpcCalls;

    const got = await env.window.__agPrismMetricsBridge.getMetrics({ conversationId: CID_1, includeConversations: true });
    assert.equal(got, snap2);
    assert.equal(rpcCalls, callsBefore + 1, 'Unchanged response must issue exactly 1 RPC and 0 follow-up RPCs');
    assert.equal(bar1.shadowRoot.getElementById('context-percent').textContent, '40%', 'Pane 1 must refresh from shared snapshot on unchanged');
    assert.equal(bar2.shadowRoot.getElementById('context-percent').textContent, '40%', 'Sibling Pane 2 must refresh from shared snapshot on unchanged');
    assert.equal(bar2.shadowRoot.getElementById('tps').textContent, '77.7');
    assert.equal(bar3.shadowRoot.getElementById('context-percent').textContent, '10%', 'Unrelated CID_2 pane must NOT be polluted');

    // Subsequent { unchanged: true } when siblings already hold snap2 must perform 0 redundant DOM renders
    renderEvents.length = 0;
    const callsBefore2 = rpcCalls;
    await env.window.__agPrismMetricsBridge.getMetrics({ conversationId: CID_1, includeConversations: true });
    assert.equal(rpcCalls, callsBefore2 + 1);
    assert.equal(renderEvents.length, 0, 'Siblings already rendering snap2 must skip redundant DOM updates');
  } finally {
    ctl.destroy();
  }
});

test('PR #217 store TTL guard & #402: 0 GetUserStatus/RetrieveUserQuotaSummary RPCs inside 60s TTL; quotaRefresh replaces quota on account switch', async (t) => {
  const futureReset = new Date(Date.now() + 5 * 86400_000).toISOString();
  let email = 'first@example.test', remaining = 0.2, userStatusCalls = 0, quotaSummaryCalls = 0;
  const store = new MetricsStore({
    async discover() { return { pid: 1, mode: 'renderer-proxy' }; },
    async call(method) {
      if (method === 'GetUserStatus') {
        userStatusCalls++;
        return {
          userStatus: {
            email,
            cascadeModelConfigData: {
              clientModelConfigs: [{ label: 'Gemini 4 Neon', modelOrAlias: { model: 'MODEL_GEMINI_4_NEON' }, quotaInfo: { remainingFraction: remaining, resetTime: futureReset } }],
            },
          },
        };
      }
      if (method === 'RetrieveUserQuotaSummary') quotaSummaryCalls++;
      return {};
    },
  }, { background: null, transcripts: null });
  t.after(() => store.dispose());
  const snapshot = (opts = {}) => store.snapshot({ selectLatest: false, ...opts });
  const a = await snapshot();
  assert.equal(userStatusCalls, 1);
  assert.equal(quotaSummaryCalls, 0);
  // Routine snapshot inside 60s TTL must hit TTL guard before GetUserStatus (0 RPCs)
  assert.equal((await snapshot()).quotaContext, a.quotaContext);
  assert.equal(userStatusCalls, 1, 'Routine snapshot inside 60s TTL must NOT call GetUserStatus');
  // Account switch with explicit quotaRefresh replaces quota & updates quotaContext
  email = 'second@example.test';
  remaining = 0.8;
  const b = await snapshot({ quotaRefresh: true });
  assert.equal(userStatusCalls, 2);
  assert.equal(quotaSummaryCalls, 0);
  assert.equal(b.groups[0].windows.weekly.remaining, 0.8);
  assert.notEqual(a.quotaContext, b.quotaContext);
  assert.match(b.quotaContext, /^[a-f0-9]{64}$/);
});

test('Issue #221: multimodal PDF 512K context calibrates non-compacted usage while preserving post-compaction drop and checkpoint isolation', () => {
  const t0 = '2026-11-30T10:00:00.000Z';
  const t1 = '2026-11-30T10:00:10.000Z';
  const tCp = '2026-11-30T10:01:00.000Z';

  // 1) Branch 3 (default chatStartMetadata): host under-reports 30.6K during 82-page PDF, usage = 3278 + 154065 + 0 + 5657 = 163000
  const pdfChatGen = (stepIdx, estTokens, usageOverride = {}) => ({
    stepIndices: [stepIdx],
    chatModel: {
      model: 1427,
      modelDisplayName: 'Gemini 4 Carbon (High)',
      responseModel: 'gemini-4-carbon',
      usage: {
        model: 1427,
        inputTokens: '3278',
        cacheReadTokens: '154065',
        cacheWriteTokens: '0',
        outputTokens: '6000',
        responseOutputTokens: '5657',
        thinkingOutputTokens: '343',
        apiProvider: 'API_PROVIDER_GOOGLE_GEMINI',
        responseId: `pdf-${stepIdx}`,
        ...usageOverride,
      },
      chatStartMetadata: {
        createdAt: t0,
        startStepIndex: Math.max(0, stepIdx - 1),
        contextWindowMetadata: { estimatedTokensUsed: estTokens, maxContextTokens: 512000 },
      },
    },
  });

  const pdfBranch3 = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 2,
    numTotalGeneratorMetadata: 1,
    trajectory: {
      cascadeId: CID_1,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t0 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t1, completedAt: t1 }, plannerResponse: { response: 'summary', toolCalls: [] } },
      ],
      generatorMetadata: [pdfChatGen(1, 30600)],
    },
  });
  assert.equal(pdfBranch3.context.usedTokens, 163000);
  assert.equal(pdfBranch3.context.maxTokens, 512000);
  assert.ok(Math.abs(pdfBranch3.context.usedFraction - 163000 / 512000) < 1e-6);

  // 2) Branch 1 (non-compacted live cwu newer step): still calibrates upward via Math.max
  const pdfBranch1 = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 3,
    numTotalGeneratorMetadata: 1,
    contextWindowUsage: { estimatedTokensUsed: 32000, maxContextTokens: 512000, estimatedAfterCompaction: false, lastStepIndex: 2 },
    trajectory: {
      cascadeId: CID_1,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t0 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t1, completedAt: t1 }, plannerResponse: { response: 'summary', toolCalls: [] } },
        { type: 'CORTEX_STEP_TYPE_READ_FILE', metadata: { createdAt: t1, completedAt: t1 } },
      ],
      generatorMetadata: [pdfChatGen(1, 30600)],
    },
  });
  assert.equal(pdfBranch1.context.usedTokens, 163000);
  assert.equal(pdfBranch1.context.compacted, undefined);

  // 3) Cap at maxContextTokens (512000) if usage total exceeds 512000
  const capped = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 2,
    numTotalGeneratorMetadata: 1,
    trajectory: {
      cascadeId: CID_1,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t0 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t1, completedAt: t1 }, plannerResponse: { response: 'x', toolCalls: [] } },
      ],
      generatorMetadata: [pdfChatGen(1, 40000, { inputTokens: '500000', cacheReadTokens: '30000', responseOutputTokens: '5000', outputTokens: '5000' })],
    },
  });
  assert.equal(capped.context.usedTokens, 512000);

  // 4) Post-compaction pass-through: cwuAfterCompact=true keeps low 26K despite prior 163K PDF usage
  const postCompact = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 3,
    numTotalGeneratorMetadata: 1,
    contextWindowUsage: { estimatedTokensUsed: 26000, maxContextTokens: 512000, estimatedAfterCompaction: true, lastStepIndex: 2 },
    trajectory: {
      cascadeId: CID_1,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t0 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t1, completedAt: t1 }, plannerResponse: { response: 'summary', toolCalls: [] } },
        { type: 'CORTEX_STEP_TYPE_CHECKPOINT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: tCp, completedAt: tCp }, checkpoint: { checkpointIndex: 1, intentOnly: false, summaryTokens: 26000 } },
      ],
      generatorMetadata: [pdfChatGen(1, 30600)],
    },
  });
  assert.equal(postCompact.context.usedTokens, 26000);
  assert.equal(postCompact.context.compacted, true);

  // 5) Non-main CHECKPOINT generator must NOT pollute main PLANNER_RESPONSE usage calibration
  const intentCpOnly = trajectoryMetrics({
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: 3,
    numTotalGeneratorMetadata: 2,
    trajectory: {
      cascadeId: CID_1,
      steps: [
        { type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: t0 } },
        { type: 'CORTEX_STEP_TYPE_PLANNER_RESPONSE', metadata: { createdAt: t1, completedAt: t1 }, plannerResponse: { response: 'summary', toolCalls: [] } },
        { type: 'CORTEX_STEP_TYPE_CHECKPOINT', status: 'CORTEX_STEP_STATUS_DONE', metadata: { createdAt: tCp, completedAt: tCp }, checkpoint: { checkpointIndex: 1, intentOnly: true } },
      ],
      generatorMetadata: [
        pdfChatGen(1, 30600),
        {
          stepIndices: [2],
          chatModel: {
            model: 1427,
            usage: { inputTokens: '900000', cacheReadTokens: '0', cacheWriteTokens: '0', outputTokens: '500', responseOutputTokens: '500', apiProvider: 'API_PROVIDER_GOOGLE_GEMINI', responseId: 'cp-2' },
            chatStartMetadata: { createdAt: tCp, startStepIndex: 2 },
          },
        },
      ],
    },
  });
  assert.equal(intentCpOnly.context.usedTokens, 163000, 'Checkpoint generator must not override main PLANNER_RESPONSE calibration');
});

test('fetchBackendTrajectorySummaries defers GetAllCascadeTrajectories during cold boot / unverified session heal unless force=true', async () => {
  const { fetchBackendTrajectorySummaries } = await import('../src/daemon/telemetry-service.mjs');
  let lsCalls = 0;
  const fakeClient = {
    async call(method) {
      if (method === 'GetAllCascadeTrajectories') lsCalls += 1;
      return {
        trajectorySummaries: {
          [CID_1]: { stepCount: 5, lastModifiedTime: { seconds: '1700000000' } },
        },
      };
    },
  };
  const liveSession = { wsUrl: 'ws://127.0.0.1:8837/page/1', sidebarHostVerified: false, _coldBootUntilMs: Date.now() + 12000 };
  const tel = {
    _getSessions: () => new Map([[liveSession.wsUrl, liveSession]]),
    _backendSummariesCache: new Map(),
  };

  const deferredPack = await fetchBackendTrajectorySummaries(tel, fakeClient, null, false, { scopeKey: 'local' });
  assert.equal(lsCalls, 0, 'Background summary fetch must defer GetAllCascadeTrajectories while session is booting/unverified');
  assert.equal(deferredPack.deferred, true);
  assert.equal(deferredPack.list.length, 0);

  const forcedPack = await fetchBackendTrajectorySummaries(tel, fakeClient, null, true, { scopeKey: 'local' });
  assert.equal(lsCalls, 1, 'Explicit force=true summary fetch must still query GetAllCascadeTrajectories');
  assert.equal(forcedPack.list.length, 1);

  // Subsequent deferred call inside 120s must return stale cached forcedPack without calling LS again
  const cachedPack = await fetchBackendTrajectorySummaries(tel, fakeClient, null, false, { scopeKey: 'local' });
  assert.equal(lsCalls, 1);
  assert.equal(cachedPack.list.length, 1);
});

test('B7-4: inline-fallback clears uncached switches to neutral dash, pulse-vial-bridge drops late/ambiguous replies, telemetry-cache binds multi-window entries & reader avoids double RPC', async () => {
  const { releaseIdleTelemetry } = await import('../src/daemon/telemetry-cache.mjs');
  const { RPC_ROUTE_STORAGE } = await import('../src/daemon/constants.mjs');
  const bridgeMod = require(path.join(ROOT, 'pulse-vial-bridge.js'));

  // 1) TrajectoryReader avoids double RPC on repeated subtrajectory read & fresh switch missing entry
  let summaryRpcCount = 0;
  let clock = 100000;
  const reader = new TrajectoryReader({
    now: () => clock,
    discover: async () => ({ pid: 7, port: 5151, csrf: 'tok-7' }),
    call: async (method, body) => {
      if (method === 'GetAllCascadeTrajectories') {
        summaryRpcCount++;
        return body.excludeSubtrajectories
          ? { trajectorySummaries: { [CID_1]: { stepCount: 1, status: 'CASCADE_RUN_STATUS_IDLE', lastModifiedTime: 't1' } } }
          : { trajectorySummaries: { [CID_1]: { stepCount: 1, status: 'CASCADE_RUN_STATUS_IDLE', lastModifiedTime: 't1' }, [CID_2]: { stepCount: 1, status: 'CASCADE_RUN_STATUS_IDLE', lastModifiedTime: 't2' } } };
      }
      return {
        status: 'CASCADE_RUN_STATUS_IDLE',
        numTotalSteps: 1,
        numTotalGeneratorMetadata: 0,
        steps: [{ type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-01T00:00:00Z' } }],
        trajectory: { cascadeId: body.cascadeId, steps: [{ type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-01T00:00:00Z' } }], generatorMetadata: [] },
      };
    },
  });
  await reader.read(CID_1);
  assert.equal(summaryRpcCount, 1);
  // First read of subtrajectory CID_2 falls back to sub bucket cleanly
  await reader.read(CID_2);
  assert.equal(summaryRpcCount, 2);
  // Switching back to CID_1 then again to CID_2 within 6s hits cached sub bucket with 0 extra RPCs!
  clock += 1500;
  await reader.read(CID_1, { force: false });
  await reader.read(CID_2, { force: false });
  assert.equal(summaryRpcCount, 2, 'Repeat subtrajectory switch must hit sub cache without triggering double nosub+sub RPC');

  // 2) telemetry-cache protects recently touched open window from 60s soft release AND propagates preferredEntry in RPC_ROUTE_STORAGE
  const routeCalls = [];
  const winA = { pageId: 'win-a', sidebarDocument: 1, _usageScopeVerified: true, session: { closed: false } };
  const winB = { pageId: 'win-b', sidebarDocument: 2, _usageScopeVerified: true, session: { closed: false } };
  const telMock = {
    _entryStores: new Map(),
    _lazyStore: null,
    _lazyUsage: null,
    _lazyLsClient: null,
    _backendSummariesCache: null,
    _backendSummariesAt: 0,
    _scopedTrajCache: new Map(),
    _scopedTrajInFlight: new Map(),
    _usageDiskCache: null,
    _telemetryInFlight: 0,
    _lastTelemetryActivityAt: 0,
    _getSessions: () => new Map([['a', winA], ['b', winB]]),
    resolveEntryScopeKey: () => 'local',
    invokeRendererLsRpc: async (_method, _body, routeOpts) => {
      routeCalls.push(routeOpts?.preferredEntry?.pageId || RPC_ROUTE_STORAGE.getStore()?.preferredEntry?.pageId || null);
      return {};
    },
    _getCdp: () => ({ readConfig: () => ({}) }),
  };
  const colA = await ensureMetricsCollector(telMock, winA);
  const colB = await ensureMetricsCollector(telMock, winB);
  assert.ok(telMock._lazyStore);
  // Exercise rendererRpc inside _lazyStore to prove winB / winA preferredEntry propagates via RPC_ROUTE_STORAGE
  telMock._lazyStore.client.discover = async () => ({ pid: 1, port: 0, csrf: '', mode: 'renderer-proxy' });
  telMock._lazyStore.serverPid = 1;
  telMock._lazyStore.quotaAt = Date.now();
  telMock._lazyStore.quota = [];
  await colB({ conversationId: CID_2, force: true, includeConversations: false }).catch(() => {});
  await colA({ conversationId: CID_1, force: true, includeConversations: false }).catch(() => {});
  assert.ok(routeCalls.includes('win-b') && routeCalls.includes('win-a'), `Expected multi-window preferredEntry routing (win-b, win-a), got ${JSON.stringify(routeCalls)}`);
  // Wait > 65s while open winB was touched recently (< 300s): soft idle release keeps warm caches
  telMock._lastTelemetryActivityAt = Date.now() - 65000;
  winA._lastTelemetryTouchAt = Date.now() - 65000;
  winB._lastTelemetryTouchAt = Date.now() - 65000;
  assert.equal(releaseIdleTelemetry(telMock, false), false, 'Recently visited open windows must survive 60s soft idle check');
  // Once > 5m (300s) idle, soft release disposes cleanly
  winA._lastTelemetryTouchAt = Date.now() - 320000;
  winB._lastTelemetryTouchAt = Date.now() - 320000;
  assert.equal(releaseIdleTelemetry(telMock, false), true, 'Open windows past 5m grace must release cleanly');

  // 3) inline-fallback & pulse-vial-bridge: uncached switch clears DOM to '—' (no 4% / 512K), passes selectLatest: false on cid=null, and rejects late out-of-order bridge replies
  const listeners = new Map();
  const makeNode = (tag = 'div', id = '') => {
    const attrs = new Map();
    const children = [];
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      id,
      className: '',
      children,
      childNodes: children,
      parentNode: null,
      parentElement: null,
      hidden: false,
      isConnected: true,
      style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
      textContent: '',
      shadowRoot: null,
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { c.parentNode = c.parentElement = el; children.push(c); return c; },
      insertBefore(c) { c.parentNode = c.parentElement = el; children.unshift(c); return c; },
      remove() { el.isConnected = false; },
      contains(n) { return n === el || children.some((c) => c === n || c.contains?.(n)); },
      attachShadow() {
        const sr = makeNode('shadow-root');
        sr.getElementById = (tid) => sr.querySelector(`#${tid}`);
        el.shadowRoot = sr;
        return sr;
      },
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
          if (p.startsWith('#')) return el.id === p.slice(1);
          if (p.startsWith('.')) return el.className.split(/\s+/).includes(p.slice(1));
          const m = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(p);
          if (m) return m[2] !== undefined ? el.getAttribute(m[1]) === m[2] : el.hasAttribute(m[1]);
          return el.tagName.toLowerCase() === p.toLowerCase();
        });
      },
      closest(sel) {
        for (let cur = el; cur; cur = cur.parentNode) if (cur.matches?.(sel)) return cur;
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => { for (const c of n.children || []) { if (c.matches?.(sel)) out.push(c); walk(c); } };
        walk(el);
        return out;
      },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 32, right: 640, bottom: 32 }),
      addEventListener() {},
      removeEventListener() {},
    };
    return el;
  };
  const html = makeNode('html');
  const body = makeNode('body');
  html.appendChild(body);
  const conv = makeNode('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', CID_1);
  const footer = makeNode('div');
  footer.className = 'agy-composer-footer';
  conv.appendChild(footer);
  body.appendChild(conv);
  const doc = {
    hidden: false, documentElement: html, body,
    createElement: (t) => makeNode(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener() {}, removeEventListener() {},
  };
  const win = {
    document: doc,
    innerWidth: 1200,
    location: { href: `https://127.0.0.1/c/${CID_1}`, pathname: `/c/${CID_1}`, hash: '' },
    history: {
      pushState(_s, _t, u) { if (u) { win.location.pathname = String(u); win.location.href = 'https://127.0.0.1' + String(u); } },
      replaceState(_s, _t, u) { if (u) { win.location.pathname = String(u); win.location.href = 'https://127.0.0.1' + String(u); } },
    },
    addEventListener(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); },
    removeEventListener(ev, fn) { listeners.get(ev)?.delete(fn); },
    MutationObserver: class { observe() {} disconnect() {} },
  };
  const pendingResolvers = [];
  const sentInputs = [];
  win.__agPrismMetricsCall = (raw) => {
    const req = JSON.parse(raw);
    sentInputs.push(req.input);
    pendingResolvers.push({ id: req.id, cid: req.input.conversationId });
  };
  const ctl = inlineMod.createTelemetryController({ window: win, document: doc });
  try {
    ctl.sync({ telemetryModule: 'on' });
    await sleep(15);
    const bar = doc.getElementById('ag-prism-pulse-bar');
    assert.ok(bar?.shadowRoot);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '—', 'Initial placeholder must not show fake 0% / 4%');
    // Resolve CID_1 at 78%
    const r1 = pendingResolvers.shift();
    win.__agPrismMetricsResolve(r1.id, {
      quotaContext: 'acct-1',
      speed: { conversationId: CID_1, model: 'Gemini 4 Neon', context: { model: 'Gemini 4 Neon', usedTokens: 400000, maxTokens: 512000, usedFraction: 0.78125, sampledAt: Date.now() } },
    });
    await sleep(15);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '78%');

    // Switch to uncached empty new conversation (cid = null): clears DOM synchronously to '—' and sends selectLatest: false
    conv.removeAttribute('data-cascade-id');
    win.history.pushState({}, '', '/workspace');
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '—', 'Switch to uncached/null conv must clear stale 78% immediately');
    assert.equal(bar.shadowRoot.getElementById('context-tokens').textContent, '—');
    await sleep(50);
    const lastInp = sentInputs.at(-1);
    assert.equal(lastInp.conversationId, null);
    assert.equal(lastInp.selectLatest, false, 'cid=null fetch must explicitly pass selectLatest: false');

    // Bridge test: reqSeq + cid guard drops stale slow response for CID_1 after switching to CID_2
    let resolveSlowCid1;
    const bridgeCalls = [];
    win.agPulseHost = {
      getMetrics: (inp) => {
        bridgeCalls.push(inp);
        if (inp.conversationId === CID_1) {
          return new Promise((r) => { resolveSlowCid1 = r; });
        }
        return Promise.resolve({
          quotaContext: 'acct-1',
          speed: { conversationId: CID_2, model: 'Claude Opus 5.5', context: { model: 'Claude Opus 5.5', usedTokens: 200000, maxTokens: 1000000, usedFraction: 0.2, sampledAt: Date.now() + 50 } },
        });
      },
    };
    conv.setAttribute('data-cascade-id', CID_1);
    win.location.pathname = '/c/' + CID_1;
    const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
    const pSlow = bridge.sync();
    conv.setAttribute('data-cascade-id', CID_2);
    win.history.pushState({}, '', '/c/' + CID_2);
    await bridge.sync();
    resolveSlowCid1?.({
      quotaContext: 'acct-1',
      speed: { conversationId: CID_1, context: { usedTokens: 490000, maxTokens: 512000, usedFraction: 0.96, sampledAt: Date.now() + 5000 } },
    });
    await pSlow;
    const dbg = bridge.getDebugState();
    assert.equal(dbg.usedTokens, 200000, 'Late CID_1 response must be discarded even with newer sampledAt timestamp');
    assert.equal(dbg.maxTokens, 1000000);
    bridge.destroy();
  } finally {
    ctl.destroy();
  }
});

test('P1-2: inline-fallback guards single-pane URL navigation against lagging [data-cascade-id] DOM mutations and drops late rapid-switch replies', async () => {
  const CID_3 = '33333333-4444-4555-8666-777777777777';
  const listeners = new Map();
  const mos = [];
  const makeNode = (tag) => {
    const attrs = new Map();
    const kids = [];
    let txt = '';
    const el = {
      tagName: tag.toUpperCase(), nodeType: 1, id: '', className: '', children: kids, childNodes: kids,
      parentNode: null, get parentElement() { return el.parentNode; }, hidden: false,
      style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
      isConnected: true, shadowRoot: null,
      get textContent() { return txt || kids.map((c) => c.textContent).join(''); },
      set textContent(v) { txt = String(v ?? ''); },
      setAttribute(k, v) { attrs.set(String(k), String(v)); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { c.parentNode = el; kids.push(c); return c; },
      remove() { const i = el.parentNode?.children?.indexOf(el) ?? -1; if (i >= 0) el.parentNode.children.splice(i, 1); el.parentNode = null; },
      contains(n) { return n === el || kids.some((c) => c === n || c.contains?.(n)); },
      attachShadow() { const sr = makeNode('shadow-root'); sr.getElementById = (tid) => sr.querySelector(`#${tid}`); el.shadowRoot = sr; return sr; },
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
          if (p.startsWith('#')) return el.id === p.slice(1);
          if (p.startsWith('.')) return el.className.split(/\s+/).includes(p.slice(1));
          const m = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(p);
          if (m) return m[2] !== undefined ? el.getAttribute(m[1]) === m[2] : el.hasAttribute(m[1]);
          return el.tagName.toLowerCase() === p.toLowerCase();
        });
      },
      closest(sel) { for (let c = el; c; c = c.parentNode) if (c.matches?.(sel)) return c; return null; },
      querySelectorAll(sel) { const o = []; const w = (n) => { for (const c of n.children || []) { if (c.matches?.(sel)) o.push(c); w(c); } }; w(el); return o; },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 32, right: 640, bottom: 32 }),
      addEventListener() {}, removeEventListener() {},
    };
    return el;
  };
  const html = makeNode('html');
  const body = makeNode('body');
  html.appendChild(body);
  const conv = makeNode('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', CID_1);
  const footer = makeNode('div');
  footer.className = 'agy-composer-footer';
  conv.appendChild(footer);
  body.appendChild(conv);
  const doc = {
    hidden: false, documentElement: html, body,
    createElement: (t) => makeNode(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener() {}, removeEventListener() {},
  };
  const win = {
    document: doc, innerWidth: 1200,
    location: { href: `https://127.0.0.1/c/${CID_1}`, pathname: `/c/${CID_1}`, hash: '' },
    history: {
      pushState(_s, _t, u) { if (u) { win.location.pathname = String(u); win.location.href = 'https://127.0.0.1' + String(u); } },
      replaceState(_s, _t, u) { if (u) { win.location.pathname = String(u); win.location.href = 'https://127.0.0.1' + String(u); } },
    },
    addEventListener(ev, fn) { if (!listeners.has(ev)) listeners.set(ev, new Set()); listeners.get(ev).add(fn); },
    removeEventListener(ev, fn) { listeners.get(ev)?.delete(fn); },
    MutationObserver: class {
      constructor(cb) { this.cb = cb; mos.push(this); }
      observe() {}
      disconnect() {}
    },
  };
  const pending = [];
  win.__agPrismMetricsCall = (raw) => {
    const req = JSON.parse(raw);
    pending.push({ id: req.id, cid: req.input.conversationId });
  };
  const ctl = inlineMod.createTelemetryController({ window: win, document: doc });
  try {
    ctl.sync({ telemetryModule: 'on' });
    await sleep(15);
    const bar = doc.getElementById('ag-prism-pulse-bar');
    assert.ok(bar?.shadowRoot);
    const r1 = pending.shift();
    assert.equal(r1.cid, CID_1);
    win.__agPrismMetricsResolve(r1.id, {
      quotaContext: 'acct-1',
      speed: { conversationId: CID_1, model: 'Gemini 4 Neon', context: { model: 'Gemini 4 Neon', usedTokens: 390000, maxTokens: 500000, usedFraction: 0.78, sampledAt: 10000 } },
    });
    await sleep(15);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '78%');

    // Navigate to CID_2 via URL while [data-cascade-id] in DOM STILL lags on CID_1
    win.history.pushState({}, '', `/c/${CID_2}`);
    // Simulate intermediate DOM mutation scan firing before React commits data-cascade-id = CID_2
    for (const mo of mos) mo.cb([{ type: 'attributes', attributeName: 'data-cascade-id', target: conv }]);
    await sleep(50);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '—', 'Lagging CID_1 DOM attribute must not revert UI back to stale 78%');

    const r2 = pending.filter((p) => p.cid === CID_2).pop();
    assert.ok(r2, 'Controller must fetch metrics for pendingNavCid CID_2');
    // Resolve CID_2 while DOM STILL lags on CID_1 -> must apply and hold 24%!
    win.__agPrismMetricsResolve(r2.id, {
      quotaContext: 'acct-1',
      speed: { conversationId: CID_2, model: 'Claude Sonnet 4.6', context: { model: 'Claude Sonnet 4.6', usedTokens: 120000, maxTokens: 500000, usedFraction: 0.24, sampledAt: 20000 } },
    });
    await sleep(15);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '24%', 'Valid CID_2 reply must be accepted and rendered despite lagging DOM CID_1');

    // DOM catches up cleanly without flicker or reverted percentage
    conv.setAttribute('data-cascade-id', CID_2);
    for (const mo of mos) mo.cb([{ type: 'attributes', attributeName: 'data-cascade-id', target: conv }]);
    await sleep(20);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '24%');

    // Rapid switch CID_2 -> CID_3 while CID_2 re-fetch is in flight and DOM lags on CID_2
    pending.length = 0;
    void ctl.refresh({ force: true });
    await sleep(10);
    const r2Late = pending.shift();
    assert.equal(r2Late?.cid, CID_2);
    win.history.pushState({}, '', `/c/${CID_3}`);
    await sleep(50);
    const r3 = pending.find((p) => p.cid === CID_3);
    assert.ok(r3, 'Rapid navigation must start request for CID_3');
    // Late CID_2 reply arrives first -> must NOT overwrite UI for CID_3!
    win.__agPrismMetricsResolve(r2Late.id, {
      quotaContext: 'acct-1',
      speed: { conversationId: CID_2, model: 'Claude Sonnet 4.6', context: { model: 'Claude Sonnet 4.6', usedTokens: 275000, maxTokens: 500000, usedFraction: 0.55, sampledAt: 30000 } },
    });
    await sleep(15);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '—', 'Stale CID_2 reply after CID_3 navigation must not repaint UI');

    win.__agPrismMetricsResolve(r3.id, {
      quotaContext: 'acct-1',
      speed: { conversationId: CID_3, model: 'Gemini 4 Neon', context: { model: 'Gemini 4 Neon', usedTokens: 60000, maxTokens: 500000, usedFraction: 0.12, sampledAt: 25000 } },
    });
    await sleep(15);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '12%');
  } finally {
    ctl.destroy();
  }
});

test('P1-3: non-local-estimate snapshot unconditionally supersedes newer local-estimate without resurrection in inline-fallback & pulse-vial-bridge', async () => {
  const bridgeMod = require(path.join(ROOT, 'pulse-vial-bridge.js'));
  const makeNode = (tag) => {
    const attrs = new Map();
    const kids = [];
    let txt = '';
    const el = {
      tagName: tag.toUpperCase(), nodeType: 1, id: '', className: '', children: kids, childNodes: kids,
      parentNode: null, get parentElement() { return el.parentNode; }, hidden: false,
      style: { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } },
      isConnected: true, shadowRoot: null,
      get textContent() { return txt || kids.map((c) => c.textContent).join(''); },
      set textContent(v) { txt = String(v ?? ''); },
      setAttribute(k, v) { attrs.set(String(k), String(v)); if (k === 'id') el.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) { c.parentNode = el; kids.push(c); return c; },
      insertBefore(c, ref) { c.parentNode = el; const i = kids.indexOf(ref); if (i >= 0) kids.splice(i, 0, c); else kids.unshift(c); return c; },
      remove() { const i = el.parentNode?.children?.indexOf(el) ?? -1; if (i >= 0) el.parentNode.children.splice(i, 1); el.parentNode = null; },
      contains(n) { return n === el || kids.some((c) => c === n || c.contains?.(n)); },
      attachShadow() { const sr = makeNode('shadow-root'); sr.getElementById = (tid) => sr.querySelector(`#${tid}`); el.shadowRoot = sr; return sr; },
      matches(sel) {
        return String(sel).split(',').map((s) => s.trim()).filter(Boolean).some((p) => {
          if (p.startsWith('#')) return el.id === p.slice(1);
          if (p.startsWith('.')) return el.className.split(/\s+/).includes(p.slice(1));
          const m = /^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/.exec(p);
          if (m) return m[2] !== undefined ? el.getAttribute(m[1]) === m[2] : el.hasAttribute(m[1]);
          return el.tagName.toLowerCase() === p.toLowerCase();
        });
      },
      closest(sel) { for (let c = el; c; c = c.parentNode) if (c.matches?.(sel)) return c; return null; },
      querySelectorAll(sel) { const o = []; const w = (n) => { for (const c of n.children || []) { if (c.matches?.(sel)) o.push(c); w(c); } }; w(el); return o; },
      querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 32, right: 640, bottom: 32 }),
      addEventListener() {}, removeEventListener() {},
    };
    return el;
  };
  const html = makeNode('html');
  const body = makeNode('body');
  html.appendChild(body);
  const conv = makeNode('div');
  conv.setAttribute('data-testid', 'conversation-view');
  conv.setAttribute('data-cascade-id', CID_1);
  const footer = makeNode('div');
  footer.className = 'agy-composer-footer';
  conv.appendChild(footer);
  body.appendChild(conv);
  const doc = {
    hidden: false, documentElement: html, body,
    createElement: (t) => makeNode(t),
    querySelector: (s) => html.querySelector(s),
    querySelectorAll: (s) => html.querySelectorAll(s),
    getElementById: (id) => html.querySelector(`#${id}`),
    addEventListener() {}, removeEventListener() {},
  };
  const win = {
    document: doc, innerWidth: 1200,
    location: { href: `https://127.0.0.1/c/${CID_1}`, pathname: `/c/${CID_1}`, hash: '' },
    history: { pushState() {}, replaceState() {} },
    addEventListener() {}, removeEventListener() {},
    MutationObserver: class { observe() {} disconnect() {} },
  };
  const now = Date.now();
  const pending = [];
  win.__agPrismMetricsCall = (raw) => {
    const req = JSON.parse(raw);
    pending.push({ id: req.id, cid: req.input.conversationId });
  };
  const ctl = inlineMod.createTelemetryController({ window: win, document: doc });
  try {
    ctl.sync({ telemetryModule: 'on' });
    await sleep(15);
    const bar = doc.getElementById('ag-prism-pulse-bar');
    assert.ok(bar?.shadowRoot);

    // 1) local-estimate arrives with future sampledAt (now + 60s)
    const rEst = pending.shift();
    win.__agPrismMetricsResolve(rEst.id, {
      connection: 'local-estimate',
      speed: { conversationId: CID_1, model: 'Gemini 4', context: { model: 'Gemini 4', usedTokens: 9000, maxTokens: null, usedFraction: null, sampledAt: now + 60000 } },
      groups: [],
    });
    await sleep(15);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '—');

    // 2) Real renderer-proxy snapshot arrives with OLDER sampledAt (now - 120s) -> must still supersede local-estimate!
    void ctl.refresh({ force: true });
    await sleep(10);
    const rReal = pending.shift();
    win.__agPrismMetricsResolve(rReal.id, {
      connection: 'live',
      quotaContext: 'acct-1',
      speed: { conversationId: CID_1, model: 'Gemini 4 Neon', context: { model: 'Gemini 4 Neon', usedTokens: 150000, maxTokens: 500000, usedFraction: 0.3, sampledAt: now - 120000 } },
      groups: [],
    });
    await sleep(15);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '30%');
    assert.equal(bar.shadowRoot.getElementById('context-tokens').textContent, '150K / 500K tok');

    // 3) Even newer local-estimate (now + 180s) must NEVER resurrect or overwrite real snapshot!
    void ctl.refresh({ force: true });
    await sleep(10);
    const rEstLate = pending.shift();
    win.__agPrismMetricsResolve(rEstLate.id, {
      connection: 'local-estimate',
      source: 'local-estimate',
      speed: { conversationId: CID_1, model: 'Gemini 4', context: { model: 'Gemini 4', usedTokens: 9000, maxTokens: null, usedFraction: null, sampledAt: now + 180000 } },
      groups: [],
    });
    await sleep(15);
    assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '30%');
    assert.notEqual(ctl.getSnapshotForBar(bar)?.connection, 'local-estimate');

    // 4) pulse-vial-bridge also enforces authority ordering regardless of sampledAt
    let step = 0;
    win.agPulseHost = {
      getMetrics: async () => {
        step += 1;
        if (step === 1) return { connection: 'local-estimate', speed: { conversationId: CID_1, context: { usedTokens: 8000, maxTokens: null, usedFraction: null, sampledAt: now + 60000 } } };
        if (step === 2) return { connection: 'renderer-proxy', quotaContext: 'acct-1', speed: { conversationId: CID_1, context: { usedTokens: 210000, maxTokens: 500000, usedFraction: 0.42, sampledAt: now - 60000 } } };
        return { source: 'local-estimate', connection: 'local-estimate', speed: { conversationId: CID_1, context: { usedTokens: 8000, maxTokens: null, usedFraction: null, sampledAt: now + 90000 } } };
      },
    };
    const bridge = bridgeMod.mountPulseVialBridge({ win, doc, autoPoll: false, allowMultiple: true });
    try {
      await bridge.sync();
      await bridge.sync();
      assert.equal(bridge.getDebugState().usedFraction, 0.42, 'Real snapshot with older timestamp must replace newer local-estimate in bridge');
      await bridge.sync();
      assert.equal(bridge.getDebugState().usedFraction, 0.42, 'Newer local-estimate must never overwrite real snapshot in bridge');
    } finally {
      bridge.destroy();
    }
  } finally {
    ctl.destroy();
  }
});

test('P1-6: TrajectoryReader resolves parallel callers >512 from raw un-truncated RPC map and avoids false subOnlyIds', async () => {
  const nosubMap = {};
  const subMap = {};
  for (let i = 0; i < 520; i++) {
    const id = `cid-${String(i).padStart(4, '0')}`;
    const entry = { summary: { stepCount: 1, status: 'IDLE', lastModifiedTime: new Date(1700000000000 + i * 1000).toISOString() } };
    nosubMap[id] = entry;
    subMap[id] = entry;
  }
  const trueSubId = 'cid-true-subagent-only';
  subMap[trueSubId] = { summary: { stepCount: 1, status: 'IDLE', lastModifiedTime: new Date(1700000600000).toISOString() } };

  let clock = 1700000600000;
  const fakeRpc = {
    now: () => clock,
    async discover() { return { pid: 1, port: 5151, csrf: 'tok-p1-6', mode: 'http' }; },
    async call(method, body) {
      if (method === 'GetAllCascadeTrajectories') {
        await sleep(5);
        return { trajectorySummaries: body?.excludeSubtrajectories ? nosubMap : subMap };
      }
      if (method === 'GetCascadeTrajectory') {
        const steps = [{ type: 'CORTEX_STEP_TYPE_USER_INPUT', metadata: { createdAt: '2026-12-03T00:00:00.000Z' } }];
        return {
          status: 'CASCADE_RUN_STATUS_IDLE',
          numTotalSteps: 1,
          numTotalGeneratorMetadata: 0,
          steps,
          trajectory: { cascadeId: body.cascadeId, steps, generatorMetadata: [] },
        };
      }
      return {};
    },
  };
  const reader = new TrajectoryReader(fakeRpc, { maxSummaryEntries: 512 });

  // Fire parallel reads including entries past index 512 + entry 0
  const [r0, r518, r519] = await Promise.all([
    reader.read('cid-0000'),
    reader.read('cid-0518'),
    reader.read('cid-0519'),
  ]);
  assert.equal(r0.trajectory.cascadeId, 'cid-0000');
  assert.equal(r518.trajectory.cascadeId, 'cid-0518');
  assert.equal(r519.trajectory.cascadeId, 'cid-0519');
  assert.equal(Boolean(reader.subOnlyIds?.has('cid-0518')), false, 'Trajectory >512 present in raw nosub response must not be misclassified as subOnly');
  assert.equal(Boolean(reader.subOnlyIds?.has('cid-0519')), false);

  // Reading cid-0517 (evicted/truncated out of 512 cache) and trueSubId (absent from raw nosub)
  const r517 = await reader.read('cid-0517');
  assert.equal(r517.trajectory.cascadeId, 'cid-0517');
  const rSub = await reader.read(trueSubId);
  assert.equal(rSub.trajectory.cascadeId, trueSubId);
  assert.equal(reader.subOnlyIds.has(trueSubId), true);
  assert.equal(reader.subOnlyIds.has('cid-0517'), false);
  assert.equal(reader.subOnlyIds.has('cid-0518'), false);
  assert.equal(reader.subOnlyIds.has('cid-0519'), false);
});

test('Ch13 telemetry reuse checks __agPrismCapsuleSkin (GK[2]), builder requires capsule-skin.js, and inline-fallback refuses empty shell without skin', () => {
  const cdp = require(path.join(ROOT, 'cdp.js'));
  const { createTelemetryChannelBuilders } = require(path.join(ROOT, 'src', 'channels', 'builders-telemetry.cjs'));

  // 1) Missing capsule-skin.js returns empty assets
  const tmpMissing = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-tel-noskin-'));
  try {
    fs.copyFileSync(path.join(ROOT, 'vial-core.js'), path.join(tmpMissing, 'vial-core.js'));
    fs.copyFileSync(path.join(ROOT, 'pulse-vial-bridge.js'), path.join(tmpMissing, 'pulse-vial-bridge.js'));
    fs.mkdirSync(path.join(tmpMissing, 'vendor', 'pulse-dashboard'), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'vendor', 'pulse-dashboard', 'inline-fallback.js'), path.join(tmpMissing, 'vendor', 'pulse-dashboard', 'inline-fallback.js'));
    const b = createTelemetryChannelBuilders({
      rootDir: tmpMissing,
      readConfig: () => ({ ...cdp.DEFAULT_CONFIG }),
      bundleCache: null,
    });
    assert.equal(b.readCompiledTelemetryAssets().codeHash, '', 'Missing capsule-skin.js must invalidate telemetry assets');
  } finally {
    fs.rmSync(tmpMissing, { recursive: true, force: true });
  }

  // 2) Ch13 mR reuse guard checks GK[2] (__agPrismCapsuleSkin)
  const ch13Expr = cdp.buildTelemetryChannelExpression({ ...cdp.DEFAULT_CONFIG, telemetryModule: 'auto' }, { noDiskCache: true });
  const hashMatch = /\/\*#h:([A-Za-z0-9._-]+)\*\//.exec(ch13Expr);
  assert.ok(hashMatch && hashMatch[1]);
  const vm = require('node:vm');
  const sb = {
    location: { href: 'vscode-file://vscode-app/index.html' },
    navigator: { language: 'en-US', languages: ['en-US'] },
    document: {
      title: 'Antigravity',
      documentElement: { getAttribute: () => null, setAttribute() {}, removeAttribute() {}, style: { removeProperty() {} } },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {},
      removeEventListener() {},
    },
    setTimeout: () => 1,
    clearTimeout() {},
    setInterval: () => 1,
    clearInterval() {},
    requestAnimationFrame: () => 1,
    cancelAnimationFrame() {},
    addEventListener() {},
    removeEventListener() {},
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    performance: { now: () => 0 },
    console,
  };
  sb.window = sb;
  sb.globalThis = sb;
  sb.self = sb;
  sb.top = sb;
  sb.__agPrismTelemetry = { __prismCodeHash: hashMatch[1], sync() {}, destroy() {} };
  sb.__agVialCore = { ok: true };
  sb.__agCsPulseVialBridge = { ok: true };
  // Deliberately omit __agPrismCapsuleSkin -> must NOT reuse; must remount skin!
  const remountRes = vm.runInNewContext(ch13Expr, sb);
  assert.equal(remountRes.ok, true);
  assert.equal(remountRes.reused, undefined, 'Missing __agPrismCapsuleSkin must bypass reuse guard');
  assert.equal(typeof sb.__agPrismCapsuleSkin?.createFallbackDom, 'function');
  sb.__agPrismTelemetry?.destroy?.();

  // 3) inline-fallback with missing or incomplete skin never mounts empty #ag-prism-pulse-bar
  const makeNode = (tag) => {
    const attrs = new Map();
    const n = {
      nodeType: 1,
      tagName: tag.toUpperCase(),
      children: [],
      childNodes: [],
      parentElement: null,
      parentNode: null,
      isConnected: false,
      style: { setProperty() {}, removeProperty() {} },
      setAttribute(k, v) { attrs.set(k, String(v)); if (k === 'id') n.id = String(v); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) { attrs.delete(k); if (k === 'id') n.id = ''; },
      appendChild(c) { c.parentElement = c.parentNode = n; c.isConnected = n.isConnected; n.children.push(c); n.childNodes.push(c); return c; },
      insertBefore(c, r) { return n.appendChild(c); },
      remove() {},
      contains(x) { return x === n || n.children.some((c) => c.contains?.(x)); },
      matches(s) {
        return String(s).split(',').some((p) => {
          const t = p.trim();
          if (t.startsWith('.')) return String(n.className || '').split(/\s+/).includes(t.slice(1));
          if (t.startsWith('#')) return n.id === t.slice(1);
          const am = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(t);
          if (am) return am[2] === undefined ? n.hasAttribute(am[1]) : n.getAttribute(am[1]) === am[2];
          return false;
        });
      },
      closest(s) { let cur = n; while (cur) { if (cur.matches?.(s)) return cur; cur = cur.parentElement; } return null; },
      querySelectorAll(s) { const o = []; const w = (x) => { for (const c of x.children) { if (c.matches?.(s)) o.push(c); w(c); } }; w(n); return o; },
      querySelector(s) { return n.querySelectorAll(s)[0] || null; },
      attachShadow() { const sr = makeNode('shadow-root'); n.shadowRoot = sr; return sr; },
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 640, height: 40, right: 640, bottom: 40 }),
    };
    return n;
  };
  for (const badSkin of [null, {}, { createFallbackDom: (d) => ({ host: d.createElement('div'), sr: d.createElement('div').attachShadow() }) }]) {
    const html = makeNode('html');
    html.isConnected = true;
    const body = makeNode('body');
    const cv = makeNode('div');
    cv.setAttribute('data-testid', 'conversation-view');
    const ft = makeNode('div');
    ft.className = 'agy-composer-footer';
    cv.appendChild(ft);
    body.appendChild(cv);
    html.appendChild(body);
    const d = {
      documentElement: html,
      body,
      createElement: (t) => makeNode(t),
      querySelectorAll: (s) => html.querySelectorAll(s),
      querySelector: (s) => html.querySelector(s),
      getElementById: (id) => html.querySelector(`#${id}`),
    };
    const w = {
      document: d,
      location: { pathname: '/c/11111111-2222-4333-8444-555555555555' },
      __agPrismCapsuleSkin: badSkin,
    };
    const ctl = inlineMod.createTelemetryController({ window: w, document: d });
    const st = ctl.sync({ telemetryModule: 'on' });
    assert.equal(st.mountedFallback, false, 'Missing/incomplete skin must keep mountedFallback=false');
    assert.equal(st.mountedCount, 0);
    assert.equal(d.querySelectorAll('[data-ag-prism-fallback="1"]').length, 0, 'Must never mount empty #ag-prism-pulse-bar shell');
    ctl.destroy();
  }
});

test('#352: telemetry-speed-card, inline-fallback, and pulse-vial-bridge never drop sampledAt=null snapshots against finite prevTs while still rejecting finite out-of-order regressions', async () => {
  const speedCardMod = require(path.join(ROOT, 'vendor', 'pulse-dashboard', 'telemetry-speed-card.js'));
  const bridgeMod = require(path.join(ROOT, 'pulse-vial-bridge.js'));
  const tOld = '2026-12-08T10:00:00.000Z';
  const tNew = '2026-12-08T10:02:00.000Z';
  const prevFinite = makeSnap(460800, { compacted: true, sampledAt: tNew });
  const nextNullTs = makeSnap(30720, { compacted: false, sampledAt: null });
  const olderFinite = makeSnap(409600, { compacted: false, sampledAt: tOld });

  // 1) Unit contract for telemetry-speed-card.isValidSnap
  assert.equal(speedCardMod.isValidSnap(CID_1, nextNullTs, prevFinite), true, 'sampledAt:null must NOT be coerced to 0 and dropped against finite prevTs');
  assert.equal(speedCardMod.isValidSnap(CID_1, prevFinite, nextNullTs), true);
  assert.equal(speedCardMod.isValidSnap(CID_1, olderFinite, prevFinite), false, 'Finite older timestamp must still be rejected against finite newer timestamp');

  // 2) End-to-end inline-fallback controller (both without speedCard loaded & with speedCard loaded)
  for (const withSpeedCard of [false, true]) {
    const env = createCompactMockEnv({ cid: CID_1 });
    if (!withSpeedCard) env.window.__agCsTelemetrySpeedCard = null;
    let currentSnap = prevFinite;
    env.window.__agPrismMetricsCall = (raw) => {
      const { id } = JSON.parse(raw);
      queueMicrotask(() => env.window.__agPrismMetricsResolve(id, currentSnap));
    };
    const ctl = inlineMod.createTelemetryController({ window: env.window, document: env.document });
    try {
      ctl.sync({ telemetryModule: 'on', language: 'zh-CN' });
      await sleep(25);
      const bar = ctl.getPrimaryBar();
      assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '90%');

      // Upstream snapshot arrives with sampledAt: null -> must update UI immediately to 6%
      currentSnap = nextNullTs;
      await ctl.refresh({ immediate: true, force: true });
      await sleep(20);
      assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '6%');

      // Restore finite newer snapshot (50%), then push stale finite older snapshot (80%) -> regression must be rejected
      currentSnap = makeSnap(256000, { compacted: false, sampledAt: tNew });
      await ctl.refresh({ immediate: true, force: true });
      await sleep(20);
      assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '50%');

      currentSnap = olderFinite;
      await ctl.refresh({ immediate: true, force: true });
      await sleep(20);
      assert.equal(bar.shadowRoot.getElementById('context-percent').textContent, '50%', 'Finite out-of-order regression must still be rejected');
    } finally {
      ctl.destroy();
    }
  }

  // 3) pulse-vial-bridge also accepts sampledAt: null and still rejects finite older timestamps
  const envB = createCompactMockEnv({ cid: CID_1 });
  const extBar = envB.mkEl('div');
  extBar.id = 'ag-prism-pulse-bar';
  extBar.setAttribute('data-ag-prism-fallback', '1');
  const extSr = extBar.attachShadow({ mode: 'open' });
  extSr.getElementById = (id) => extSr.querySelector(`#${id}`);
  const extPct = envB.mkEl('strong');
  extPct.id = 'context-percent';
  extPct.textContent = '90%';
  extSr.appendChild(extPct);
  const extCard = envB.mkEl('section');
  extCard.id = 'context-card';
  extCard.className = 'card';
  const extHeading = envB.mkEl('div');
  extHeading.className = 'heading';
  extCard.appendChild(extHeading);
  extSr.appendChild(extCard);
  envB.footer.appendChild(extBar);
  envB.window.innerWidth = 1280;
  let nextBridgeSnap = { ...prevFinite, quotaContext: 'acct-1' };
  envB.window.agPulseHost = {
    __prismFallback: true,
    getMetrics: async () => nextBridgeSnap,
  };
  const bridge = bridgeMod.mountPulseVialBridge({ win: envB.window, doc: envB.document, autoPoll: false, allowMultiple: true });
  try {
    await bridge.sync();
    assert.equal(bridge.getDebugState().usedTokens, 460800);
    nextBridgeSnap = { ...nextNullTs, quotaContext: 'acct-1' };
    await bridge.sync();
    assert.equal(bridge.getDebugState().usedTokens, 30720, 'pulse-vial-bridge must accept sampledAt: null snapshot');
    nextBridgeSnap = { ...makeSnap(256000, { compacted: false, sampledAt: tNew }), quotaContext: 'acct-1' };
    await bridge.sync();
    assert.equal(bridge.getDebugState().usedTokens, 256000);
    nextBridgeSnap = { ...olderFinite, quotaContext: 'acct-1' };
    await bridge.sync();
    assert.equal(bridge.getDebugState().usedTokens, 256000, 'pulse-vial-bridge must still reject finite older timestamp');
  } finally {
    bridge.destroy();
  }
});
