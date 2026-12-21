import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  resolveLocalTranscriptPath,
  analyzeLocalTranscriptForUsage,
  resolveHeavyTrajectoryRollupRecord,
  MAX_TRANSCRIPT_BYTES,
  MAX_TRANSCRIPT_LINE_BYTES,
} from '../src/daemon/telemetry-rollup-helpers.mjs';
import { fetchUsageRollupBatch } from '../src/daemon/telemetry-service.mjs';
import { createScopedRendererClient, HEAVY_TRAJECTORY_DB_BYTES } from '../src/daemon/telemetry-scope.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const usageCore = require(path.join(ROOT, 'usage-core.js'));

const mkGuid = (n) => `aaaaaaaa-bbbb-4ccc-8ddd-${String(n).padStart(12, '0')}`;

function writeTranscriptLines(homeDir, cid, lines) {
  const logsDir = path.join(homeDir, '.gemini', 'antigravity', 'brain', cid, '.system_generated', 'logs');
  fs.mkdirSync(logsDir, { recursive: true });
  const filePath = path.join(logsDir, 'transcript.jsonl');
  fs.writeFileSync(filePath, lines.join('\n') + '\n', 'utf8');
  return filePath;
}

function makeMockTel(homeDir, { summaries = {}, onTrajectory = null, scopeKey = 'local' } = {}) {
  const diskCache = new Map();
  const entry = {
    pageId: 'page-tx-test',
    sidebarDocument: 1,
    _usageScopeVerified: true,
    ...(scopeKey !== 'local' ? { detectedScopeKey: scopeKey } : {}),
    session: {
      closed: false,
      evaluate: async (expr) => {
        const m = String(expr || '').match(/\}\)\((\{[\s\S]*\})\)\s*$/);
        if (!m) return null;
        const p = JSON.parse(m[1]);
        if (p.method === 'GetAllCascadeTrajectories') {
          return { ok: true, data: { trajectorySummaries: summaries } };
        }
        if (p.method === 'GetCascadeTrajectory') {
          if (typeof onTrajectory === 'function') return onTrajectory(p.body);
          throw new Error('unexpected GetCascadeTrajectory call');
        }
        return { ok: false, error: 'unsupported' };
      },
    },
  };
  const tel = {
    _rootDir: ROOT,
    _localConversationHomeDir: homeDir,
    _disableHeavyDiskStat: true,
    _scopedTrajCache: new Map(),
    _scopedTrajInFlight: new Map(),
    _backendSummariesCache: new Map(),
    _usageDiskCache: new Map([['local', diskCache]]),
    _quotaForceRefreshGuard: { prepare: (b) => ({ action: 'proceed', body: b }), recordSuccess: () => Date.now() },
    _getSessions: () => new Map([['page-tx-test', entry]]),
    getUsageDiskCacheScope: (sc) => {
      const key = sc || 'local';
      if (!diskCache._byScope) diskCache._byScope = new Map([['local', diskCache]]);
      if (!diskCache._byScope.has(key)) diskCache._byScope.set(key, new Map());
      return diskCache._byScope.get(key);
    },
    getRendererRpcCandidates: () => [entry],
    discoverLocalAppConversations: async () => ({ conversations: [] }),
    invokeRendererLsRpc: async (method, body) => {
      if (method === 'GetAllCascadeTrajectories') {
        return { trajectorySummaries: summaries };
      }
      if (method === 'GetCascadeTrajectory') {
        if (typeof onTrajectory === 'function') return onTrajectory(body);
        throw new Error('GetCascadeTrajectory timeout');
      }
      return {};
    },
  };
  const client = createScopedRendererClient(tel, entry, scopeKey, { strictEntry: true });
  tel.ensureLsClient = async () => client;
  return { entry, diskCache, tel };
}

test('resolveLocalTranscriptPath locates valid transcript.jsonl and rejects invalid/missing inputs', async (t) => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-tx-path-'));
  t.after(() => fs.rmSync(tmpHome, { recursive: true, force: true }));

  const validId = mkGuid(1);
  const missingId = mkGuid(2);
  const txPath = writeTranscriptLines(tmpHome, validId, ['{"step_index":0}']);

  assert.equal(await resolveLocalTranscriptPath('../bad-id', tmpHome), null);
  assert.equal(await resolveLocalTranscriptPath('', tmpHome), null);
  assert.equal(await resolveLocalTranscriptPath(missingId, tmpHome), null);

  const info = await resolveLocalTranscriptPath(validId.toUpperCase(), tmpHome);
  assert.ok(info);
  assert.equal(info.path, txPath);
  assert.ok(info.size > 0);
});

test('analyzeLocalTranscriptForUsage aggregates multi-day/multi-model usage and skips malformed/zero lines', async (t) => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-tx-agg-'));
  t.after(() => fs.rmSync(tmpHome, { recursive: true, force: true }));

  const cid = mkGuid(10);
  const emptyCid = mkGuid(11);
  writeTranscriptLines(tmpHome, emptyCid, [
    '{"step_index":0,"type":"USER_INPUT","content":"hello"}',
    '{"step_index":1,"input_tokens":0,"output_tokens":0}',
  ]);
  assert.equal(await analyzeLocalTranscriptForUsage(emptyCid, { homeDir: tmpHome }), null);

  const ts1 = new Date('2026-11-20T10:15:00+08:00').toISOString();
  const ts2 = new Date('2026-11-23T14:30:00+08:00').toISOString();
  writeTranscriptLines(tmpHome, cid, [
    'not-json-line',
    '{"step_index":0,"type":"USER_INPUT","content":"prompt"}',
    '{broken-json-with-input_tokens-and-output_tokens',
    JSON.stringify({
      step_index: 1,
      created_at: ts1,
      model: 'gemini-4-neon-medium',
      input_tokens: 1000,
      cache_read_tokens: 2000,
      cache_write_tokens: 500,
      output_tokens: 250,
    }),
    JSON.stringify({
      step_index: 5,
      created_at: ts2,
      model: 'gemini-3.8-flash-high',
      input_tokens: 300,
      cache_read_tokens: 700,
      output_tokens: 100,
    }),
  ]);

  const rec = await analyzeLocalTranscriptForUsage(cid, {
    homeDir: tmpHome,
    workspace: 'my-proj',
    stepCount: 2,
  });
  assert.ok(rec);
  assert.equal(rec.cascadeId, cid);
  assert.equal(rec.calls, 2);
  assert.equal(rec.stepCount, 6);
  assert.equal(rec.workspace, 'my-proj');

  const agg = usageCore.aggregateUsageRollup([rec], 'all', 0.07, 'zh-CN');
  assert.equal(agg.calls, 2);
  assert.equal(agg.tokens, 4850);
  assert.equal(agg.activeDays, 2);
  assert.equal(agg.models.length, 2);
});

test('fetchUsageRollupBatch uses proactive fast-path for stepCount>=1000 and heals 0-token disk cache placeholders', async (t) => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-tx-fast-'));
  t.after(() => fs.rmSync(tmpHome, { recursive: true, force: true }));

  const cid = mkGuid(20);
  const ts = new Date('2026-12-01T12:00:00Z').toISOString();
  const baseSec = Math.floor(Date.parse(ts) / 1000);
  writeTranscriptLines(tmpHome, cid, [
    JSON.stringify({
      step_index: 1005,
      created_at: ts,
      model: 'gemini-4-hydrogen-high',
      input_tokens: 4000,
      cache_read_tokens: 16000,
      output_tokens: 500,
    }),
  ]);

  let trajRpcCalls = 0;
  const { tel, entry, diskCache } = makeMockTel(tmpHome, {
    summaries: { [cid]: { stepCount: 1006, lastModifiedTime: { seconds: String(baseSec) } } },
    onTrajectory: async () => {
      trajRpcCalls += 1;
      throw new Error('should_not_call_trajectory');
    },
  });

  // Seed a stale 0-token placeholder matching stepCount & lastModifiedSec
  diskCache.set(cid, {
    stepCount: 1006,
    lastModifiedSec: baseSec,
    record: { cascadeId: cid, stepCount: 1006, lastModifiedSec: baseSec, calls: 0, days: {} },
  });

  const res = await fetchUsageRollupBatch(
    tel,
    [{ id: cid, stepCount: 1006, lastModifiedSec: baseSec }],
    { entry, scopeKey: 'local' }
  );
  assert.equal(res.ok, true);
  assert.equal(res.records.length, 1);
  assert.equal(res.records[0].mode, 'full');
  assert.equal(res.records[0].record.calls, 1);
  assert.equal(trajRpcCalls, 0, 'stepCount >= 1000 must bypass CDP GetCascadeTrajectory via local transcript fast-path');
  assert.equal(diskCache.get(cid).record.calls, 1, 'Disk cache 0-token placeholder must be healed');
});

test('fetchUsageRollupBatch falls back to local transcript.jsonl on RPC timeout and resolves heavy empty-GM trajectories', async (t) => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-tx-err-'));
  t.after(() => fs.rmSync(tmpHome, { recursive: true, force: true }));

  const cid = mkGuid(30);
  const heavyCid = mkGuid(31);
  const ts = new Date('2026-12-07T09:00:00Z').toISOString();
  const baseSec = Math.floor(Date.parse(ts) / 1000);
  writeTranscriptLines(tmpHome, cid, [
    JSON.stringify({
      step_index: 12,
      created_at: ts,
      model: 'gemini-4-neon-medium',
      input_tokens: 800,
      cache_read_tokens: 1200,
      output_tokens: 150,
    }),
  ]);
  writeTranscriptLines(tmpHome, heavyCid, [
    JSON.stringify({
      step_index: 500,
      created_at: ts,
      model: 'gemini-3.8-flash-high',
      input_tokens: 5000,
      cache_read_tokens: 25000,
      output_tokens: 1000,
    }),
  ]);

  let trajRpcCalls = 0;
  const { tel, entry } = makeMockTel(tmpHome, {
    summaries: { [cid]: { stepCount: 20, lastModifiedTime: { seconds: String(baseSec) } } },
    onTrajectory: async () => {
      trajRpcCalls += 1;
      throw new Error('Runtime.evaluate timeout');
    },
  });

  const res = await fetchUsageRollupBatch(
    tel,
    [{ id: cid, stepCount: 20, lastModifiedSec: baseSec }],
    { entry, scopeKey: 'local' }
  );
  assert.equal(trajRpcCalls, 1);
  assert.equal(res.ok, true);
  assert.equal(res.records[0].mode, 'full');
  assert.equal(res.records[0].record.calls, 1);

  // Heavy trajectory whose GM RPC fails/returns empty without matching diskHit recovers from local transcript.jsonl
  const heavyRes = await resolveHeavyTrajectoryRollupRecord({
    id: heavyCid,
    client: {
      call: async (method) => {
        if (method === 'PeekContextState') return { stepCount: 501 };
        throw new Error('gm_timeout');
      },
    },
    usageCore,
    diskHit: null,
    sanitizeUsageRecord: (_id, r) => r,
    summaryStub: { stepCount: 501 },
    stepCount: 501,
    isForkConv: false,
    effSubagent: false,
    effParentId: '',
    workspace: 'proj',
    diskMeta: { dbSize: HEAVY_TRAJECTORY_DB_BYTES + 1024, dbMtimeSec: baseSec },
    scopeKey: 'local',
    homeDir: tmpHome,
    lastModifiedSec: baseSec,
  });
  assert.equal(heavyRes.heavyCircuitOpen, true);
  assert.equal(heavyRes.record.calls, 1);
  assert.equal(heavyRes.record.workspace, 'proj');
});

test('remote ssh scope and ephemeral /btw forks never fall back to local transcript.jsonl', async (t) => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-tx-iso-'));
  t.after(() => fs.rmSync(tmpHome, { recursive: true, force: true }));

  const cid = mkGuid(40);
  const forkId = mkGuid(41);
  const ts = new Date('2026-12-08T10:00:00Z').toISOString();
  const baseSec = Math.floor(Date.parse(ts) / 1000);
  for (const id of [cid, forkId]) {
    writeTranscriptLines(tmpHome, id, [
      JSON.stringify({
        step_index: 1200,
        created_at: ts,
        model: 'gemini-4-neon-medium',
        input_tokens: 999,
        output_tokens: 111,
      }),
    ]);
  }

  // 1) Remote ssh scope must NOT read local transcript.jsonl
  const remoteTel = makeMockTel(tmpHome, {
    summaries: { [cid]: { stepCount: 1201, lastModifiedTime: { seconds: String(baseSec) } } },
    onTrajectory: async () => {
      throw new Error('remote_rpc_timeout');
    },
  });
  remoteTel.entry.detectedScopeKey = 'ssh:devbox';
  const remoteRes = await fetchUsageRollupBatch(
    remoteTel.tel,
    [{ id: cid, stepCount: 1201, lastModifiedSec: baseSec }],
    { entry: remoteTel.entry, scopeKey: 'ssh:devbox' }
  );
  assert.equal(remoteRes.records[0].mode, 'error');

  // 2) Ephemeral fork (/btw) must NOT read full parent+fork transcript.jsonl
  const forkTel = makeMockTel(tmpHome, {
    summaries: {
      [forkId]: {
        stepCount: 1201,
        lastModifiedTime: { seconds: String(baseSec) },
        trajectoryMetadata: { trajectoryType: 22 },
      },
    },
    onTrajectory: async () => {
      throw new Error('fork_rpc_timeout');
    },
  });
  const forkRes = await fetchUsageRollupBatch(
    forkTel.tel,
    [{ id: forkId, stepCount: 1201, lastModifiedSec: baseSec, trajectoryType: 22 }],
    { entry: forkTel.entry, scopeKey: 'local' }
  );
  assert.equal(forkRes.records[0].mode, 'error');
});

test('PR #462: analyzeLocalTranscriptForUsage enforces MAX_TRANSCRIPT_LINE_BYTES & MAX_TRANSCRIPT_BYTES without OOM', async (t) => {
  assert.equal(MAX_TRANSCRIPT_BYTES, 64 * 1024 * 1024);
  assert.equal(MAX_TRANSCRIPT_LINE_BYTES, 512 * 1024);

  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-tx-cap-'));
  t.after(() => fs.rmSync(tmpHome, { recursive: true, force: true }));

  const ts = new Date('2026-12-10T09:00:00Z').toISOString();
  const cidLineCap = mkGuid(50);
  const giantLine = '{"step_index":1,"input_tokens":999999,"payload":"' + 'x'.repeat(600 * 1024) + '"}';
  writeTranscriptLines(tmpHome, cidLineCap, [
    JSON.stringify({ step_index: 0, created_at: ts, model: 'gemini-4-neon', input_tokens: 100, output_tokens: 50 }),
    giantLine,
    JSON.stringify({ step_index: 2, created_at: ts, model: 'gemini-4-neon', input_tokens: 200, output_tokens: 75 }),
  ]);

  const rec = await analyzeLocalTranscriptForUsage(cidLineCap, { homeDir: tmpHome });
  assert.ok(rec, 'Valid lines before/after oversized >512KB line must still parse');
  assert.equal(rec.calls, 2);
  const dk = Object.keys(rec.days)[0];
  assert.equal(rec.days[dk].input, 300);
  assert.equal(rec.days[dk].output, 125);

  const cidFileCap = mkGuid(51);
  writeTranscriptLines(tmpHome, cidFileCap, [
    JSON.stringify({ step_index: 0, created_at: ts, model: 'gemini-4-neon', input_tokens: 100, output_tokens: 50 }),
  ]);
  assert.equal(await analyzeLocalTranscriptForUsage(cidFileCap, { homeDir: tmpHome, maxFileBytes: 10 }), null, 'Oversized transcript exceeding file cap must be skipped cleanly');
});
