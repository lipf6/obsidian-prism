// Issue #438 regression suite: zero-risk live usage writeback from MetricsStore to disk cache + Home Studio empty-placeholder de-poisoning & timely refresh
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

import { MetricsStore } from '../vendor/pulse-dashboard/sidecars/panel/store.mjs';
import {
  ensureMetricsCollector,
  getUsageDiskCacheScope,
  putUsageDiskCache,
  flushUsageDiskCache,
  flushUsageDiskCacheAsync,
  releaseIdleTelemetry,
  commitPendingLiveUsageSnapshots,
} from '../src/daemon/telemetry-cache.mjs';
import { QuotaForceRefreshGuard } from '../src/daemon/quota-guard.mjs';
import { createScopedRendererClient, resolveEntryScopeKey } from '../src/daemon/telemetry-scope.mjs';
import { TelemetrySubsystem } from '../src/daemon/telemetry-subsystem.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const usageCore = require(path.join(ROOT, 'usage-core.js'));
const homeStudioPanel = require(path.join(ROOT, 'home-studio-panel.js'));

const mkGuid = (n) => `aaaa1111-2222-4333-8444-${String(n).padStart(12, '0')}`;

test('Unreadable usage cache preserves disk and pending records across sync and async flushes', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-cache-load-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const read = fs.readFileSync;
  let locked = true;
  t.mock.method(fs, 'readFileSync', (file, ...args) => {
    if (locked && typeof file === 'string' && path.dirname(file) === dir) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    return read(file, ...args);
  });
  for (const flush of [flushUsageDiskCacheAsync, flushUsageDiskCache]) {
    const file = path.join(dir, flush.name + '.json'), tel = { _usageCacheFile: file };
    t.after(() => clearTimeout(tel._usageCacheTimer));
    const entry = { stepCount: 3, lastModifiedSec: 100, record: { days: { '2026-12-01': { total: 5 } } } };
    const original = JSON.stringify({ version: 2, scopes: { local: { [mkGuid(1)]: entry, [mkGuid(2)]: entry } } });
    fs.writeFileSync(file, original);
    locked = true;
    assert.equal(getUsageDiskCacheScope(tel).size, 0);
    putUsageDiskCache(tel, mkGuid(2), 4, 200, { days: {} });
    putUsageDiskCache(tel, mkGuid(3), 4, 200, entry.record);
    await flush(tel);
    assert.equal(read(file, 'utf8'), original);
    assert.equal(tel._usageCacheDirty, true);
    if (flush === flushUsageDiskCacheAsync) assert.ok(tel._usageCacheTimer);
    locked = false;
    await flush(tel);
    const saved = JSON.parse(read(file, 'utf8')).scopes.local;
    assert.deepEqual(Object.keys(saved).sort(), [1, 2, 3].map(mkGuid));
    assert.equal(saved[mkGuid(2)].record.days['2026-12-01'].total, 5);
    assert.equal(tel._usageCacheDirty, false);
  }
});

test('Malformed or unsupported usage cache stays untouched and read retries stop', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-cache-invalid-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'usage.json');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const raw of ['{', '{"version":3,"scopes":{}}', '{"version":2,"scopes":[]}']) {
    fs.writeFileSync(file, raw);
    const tel = { _usageCacheFile: file };
    putUsageDiskCache(tel, mkGuid(4), 1, 50, { days: {} });
    await flushUsageDiskCacheAsync(tel);
    for (const delay of [3000, 6000, 12000]) {
      assert.ok(tel._usageCacheTimer);
      t.mock.timers.tick(delay);
    }
    assert.equal(tel._usageCacheTimer, null);
    assert.equal(tel._usageCacheDirty, true);
    flushUsageDiskCache(tel);
    assert.equal(fs.readFileSync(file, 'utf8'), raw);
  }
});

function makeRawTrajectory(id, callsSpec, { workspace = 'obsidian-prism', parentConversationId = '' } = {}) {
  const steps = [];
  const generatorMetadata = [];
  callsSpec.forEach((c, idx) => {
    const iso = new Date(c.tsSec * 1000).toISOString();
    steps.push({ metadata: { createdAt: iso, completedAt: iso } });
    generatorMetadata.push({
      stepIndices: [idx],
      chatModel: {
        modelDisplayName: c.model || 'Gemini 4 Neon (XHigh)',
        chatStartMetadata: { createdAt: iso },
        usage: {
          inputTokens: String(c.input || 0),
          cacheReadTokens: String(c.cacheRead || 0),
          cacheWriteTokens: String(c.cacheWrite || 0),
          outputTokens: String(c.output || 0),
        },
      },
    });
  });
  return {
    status: 'CASCADE_RUN_STATUS_IDLE',
    numTotalSteps: steps.length,
    numTotalGeneratorMetadata: generatorMetadata.length,
    trajectory: {
      cascadeId: id,
      steps,
      generatorMetadata,
      metadata: {
        ...(workspace ? { workspaces: [{ workspaceFolderAbsoluteUri: `file:///c:/proj/${workspace}` }] } : {}),
        ...(parentConversationId ? { parentConversationId, nestingDepth: 1 } : {}),
      },
    },
  };
}

test('MetricsStore invokes onLiveUsageSnapshot on session() and delegated subagent onSource() without breaking errors', async () => {
  const mainId = mkGuid(1);
  const subId = mkGuid(2);
  const ts = Math.floor(new Date('2026-12-14T10:00:00Z').getTime() / 1000);
  const mainRaw = makeRawTrajectory(mainId, [{ tsSec: ts, input: 1200, cacheRead: 4000, cacheWrite: 300, output: 500 }]);
  mainRaw.trajectory.steps[0].invokeSubagent = { conversationId: subId };
  const subRaw = makeRawTrajectory(subId, [{ tsSec: ts + 30, input: 800, cacheRead: 2000, output: 200 }], { workspace: '' });

  const received = [];
  const client = {
    server: { port: 0, csrf: '', pid: 1, mode: 'renderer-proxy', scopeKey: 'local' },
    reader: { summaries: {} },
    discover: async () => client.server,
    call: async (method) => {
      if (method === 'GetUserStatus') return { userStatus: { email: 'dev@example.test' } };
      return {};
    },
    trajectory: async (id) => (id.toLowerCase() === subId ? subRaw : mainRaw),
  };

  const store = new MetricsStore(client, {
    background: null,
    transcripts: null,
    history: { load: async () => null, save: async () => ({ savedAt: new Date().toISOString() }) },
    onLiveUsageSnapshot: (snap) => {
      received.push(snap);
      if (received.length === 1) throw new Error('non-fatal hook error');
    },
  });

  try {
    await store.session(mainId, true);
    await store.delegated.idle();
    assert.ok(received.length >= 2, `Expected live snapshots for main + delegated subagent, got ${received.length}`);
    const mainSnap = received.find((s) => s.conversationId === mainId);
    const subSnap = received.find((s) => s.conversationId === subId);
    assert.ok(mainSnap && mainSnap.raw === mainRaw && mainSnap.fresh);
    assert.ok(subSnap && subSnap.raw === subRaw);
    assert.equal(subSnap.summary?.parentConversationId, mainId);
    assert.equal(subSnap.summary?.subagent, true);
  } finally {
    store.dispose();
  }
});

test('telemetry-cache live usage writeback: 3.5s coalesce, zero-pollution guard, monotonic delta, remote isolation, and flush on idle/exit', async (t) => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-438-live-'));
  t.after(() => fs.rmSync(tmpDir, { recursive: true, force: true }));
  const cacheFile = path.join(tmpDir, 'obsidian-prism-usage-rollup-cache.json');
  const mainId = mkGuid(10);
  const sshId = mkGuid(11);
  const unverifiedId = mkGuid(12);
  const day1Sec = Math.floor(new Date(2026, 11, 13, 12, 0, 0).getTime() / 1000);
  const day2Sec = Math.floor(new Date(2026, 11, 14, 12, 0, 0).getTime() / 1000);

  let currentRaw = makeRawTrajectory(mainId, [{ tsSec: day1Sec, input: 1000, cacheRead: 3000, cacheWrite: 200, output: 300 }]);
  let externalHttpCalls = 0;

  const tel = new TelemetrySubsystem({
    rootDir: ROOT,
    usageCachePath: cacheFile,
    getCdp: () => ({ readConfig: () => ({ telemetryModule: 'auto' }) }),
  });
  tel._telemetryDataDir = path.join(tmpDir, 'tel-data');
  tel._liveUsageCoalesceMs = 40;
  tel.invokeRendererLsRpc = async (method, body, route) => {
    if (method === 'Probe') return { available: true };
    if (method === 'GetUserStatus') return { userStatus: { email: 'dev@example.test' } };
    if (method === 'GetCascadeTrajectory') {
      if (route?.scopeKey === 'ssh:gpu-box') {
        return makeRawTrajectory(sshId, [{ tsSec: day2Sec, input: 500, output: 500 }], { workspace: 'remote-repo' });
      }
      if (body?.cascadeId?.toLowerCase() === unverifiedId) {
        return makeRawTrajectory(unverifiedId, [{ tsSec: day2Sec, input: 900, output: 100 }], { workspace: '' });
      }
      return currentRaw;
    }
    externalHttpCalls += 1;
    return {};
  };

  const verifiedLocalEntry = {
    pageId: 'p-local',
    sidebarDocument: 1,
    title: 'obsidian-prism - Antigravity',
    url: 'vscode-file://vscode-app/workbench.html',
    _usageScopeVerified: true,
    session: { closed: false },
  };

  try {
    // 1) Coalesces rapid streaming updates for same conversation and persists positive tokens via timer
    const collectLocal = await ensureMetricsCollector(tel, verifiedLocalEntry);
    await collectLocal({ conversationId: mainId, force: true, selectLatest: false, includeConversations: false });
    currentRaw = makeRawTrajectory(mainId, [
      { tsSec: day1Sec, input: 1000, cacheRead: 3000, cacheWrite: 200, output: 300 },
      { tsSec: day2Sec, input: 2000, cacheRead: 6000, cacheWrite: 500, output: 500 },
    ]);
    await collectLocal({ conversationId: mainId, force: true, selectLatest: false, includeConversations: false });

    assert.equal(tel._liveUsagePending.size, 1, 'Streaming updates for same conversation must coalesce to 1 pending entry');
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(tel._liveUsagePending.size, 0, 'Coalesce timer must drain pending snapshot');

    const hit1 = getUsageDiskCacheScope(tel, 'local', false).get(mainId);
    assert.ok(hit1 && hit1.record?.days, 'Live snapshot must populate disk cache in memory');
    const day1Key = usageCore.homeDayKey(new Date(day1Sec * 1000));
    const day2Key = usageCore.homeDayKey(new Date(day2Sec * 1000));
    assert.equal(hit1.record.days[day1Key].total, 4500);
    assert.equal(hit1.record.days[day2Key].total, 9000);
    assert.equal(hit1.wsResolved, 1);

    // 2) Zero-pollution redline: 0-token or smaller truncated snapshot must NEVER overwrite positive disk cache
    tel._usageCacheDirty = false;
    currentRaw = makeRawTrajectory(mainId, [{ tsSec: day2Sec, input: 0, cacheRead: 0, cacheWrite: 0, output: 0 }]);
    await collectLocal({ conversationId: mainId, force: true, selectLatest: false, includeConversations: false });
    assert.equal(commitPendingLiveUsageSnapshots(tel), 0, 'Zero-token live snapshot must be ignored');
    assert.equal(tel._usageCacheDirty, false, 'Zero-token snapshot must not dirty disk cache');

    currentRaw = makeRawTrajectory(mainId, [{ tsSec: day1Sec, input: 1000, cacheRead: 3000, cacheWrite: 200, output: 300 }]);
    await collectLocal({ conversationId: mainId, force: true, selectLatest: false, includeConversations: false });
    assert.equal(commitPendingLiveUsageSnapshots(tel), 0, 'Smaller regressive snapshot must never overwrite higher cached total');
    assert.equal(getUsageDiskCacheScope(tel, 'local', false).get(mainId).record.days[day2Key].total, 9000);

    // 3) Same exact usage again must not re-dirty disk cache
    currentRaw = makeRawTrajectory(mainId, [
      { tsSec: day1Sec, input: 1000, cacheRead: 3000, cacheWrite: 200, output: 300 },
      { tsSec: day2Sec, input: 2000, cacheRead: 6000, cacheWrite: 500, output: 500 },
    ]);
    await collectLocal({ conversationId: mainId, force: true, selectLatest: false, includeConversations: false });
    assert.equal(commitPendingLiveUsageSnapshots(tel), 0, 'Unchanged live snapshot must not rewrite disk cache');

    // 4) flushUsageDiskCacheAsync drains pending live snapshot immediately (before 3.5s timer)
    tel._liveUsageCoalesceMs = 60_000;
    currentRaw = makeRawTrajectory(mainId, [
      { tsSec: day1Sec, input: 1000, cacheRead: 3000, cacheWrite: 200, output: 300 },
      { tsSec: day2Sec, input: 2000, cacheRead: 6000, cacheWrite: 500, output: 500 },
      { tsSec: day2Sec + 60, input: 400, cacheRead: 1000, cacheWrite: 100, output: 500 },
    ]);
    await collectLocal({ conversationId: mainId, force: true, selectLatest: false, includeConversations: false });
    assert.equal(tel._liveUsagePending.size, 1);
    await flushUsageDiskCacheAsync(tel);
    assert.equal(tel._liveUsagePending.size, 0, 'flushUsageDiskCacheAsync must immediately commit pending live snapshots');
    const diskJson = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    assert.equal(diskJson.scopes.local[mainId].record.days[day2Key].total, 11000);

    // 5) Remote SSH isolated MetricsStore writes to ssh:gpu-box scope; unverified local window writes 0 records to local
    const sshEntry = {
      pageId: 'p-ssh',
      sidebarDocument: 1,
      detectedScopeKey: 'ssh:gpu-box',
      title: 'remote-repo [SSH: gpu-box]',
      url: 'vscode-file://vscode-app/workbench.html',
      _usageScopeVerified: false,
      session: { closed: false },
    };
    const collectSsh = await ensureMetricsCollector(tel, sshEntry);
    await collectSsh({ conversationId: sshId, force: true, selectLatest: false, includeConversations: false });

    const unverifiedEntry = {
      pageId: 'p-unv',
      sidebarDocument: 1,
      title: 'Outside of Project - Antigravity',
      url: 'vscode-file://vscode-app/workbench.html',
      _usageScopeVerified: false,
      session: { closed: false },
    };
    const collectUnv = await ensureMetricsCollector(tel, unverifiedEntry);
    await collectUnv({ conversationId: unverifiedId, force: true, selectLatest: false, includeConversations: false });

    // 6) releaseIdleTelemetry(tel, true) drains pending live snapshots & flushes atomically to disk
    releaseIdleTelemetry(tel, true);
    const finalDisk = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
    assert.equal(finalDisk.scopes['ssh:gpu-box'][sshId].record.days[day2Key].total, 1000, 'Remote SSH live snapshot must isolate into ssh:gpu-box scope');
    assert.equal(finalDisk.scopes.local[unverifiedId], undefined, 'Unverified window must NEVER pollute local disk cache');
    assert.equal(externalHttpCalls, 0, 'Must make 0 unexpected external RPC calls');
  } finally {
    await tel.disposeAll();
  }
});

test('safe usage cache retries transient failures and does not spin on persistent failures', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-cache-retry-'));
  const file = path.join(tmp, 'cache.json');
  const tel = new TelemetrySubsystem({ rootDir: ROOT, usageCachePath: file });
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => { clearTimeout(tel._usageCacheTimer); fs.rmSync(tmp, { recursive: true, force: true }); });
  putUsageDiskCache(tel, mkGuid(50), 1, 100, { days: { '2026-12-01': { total: 2 } } });
  const mkdir = fs.promises.mkdir;
  let attempts = 0;
  const fail = t.mock.method(fs.promises, 'mkdir', async (dir, ...args) => {
    if (dir === tmp) { attempts++; throw new Error('EIO'); }
    return mkdir(dir, ...args);
  });
  await flushUsageDiskCacheAsync(tel);
  assert.equal(tel._usageCacheDirty, true);
  assert.ok(tel._usageCacheTimer);
  for (const delay of [3000, 6000, 12000]) {
    t.mock.timers.tick(delay - 1);
    assert.equal(tel._usageCacheFlushPromise, null);
    t.mock.timers.tick(1);
    assert.ok(tel._usageCacheFlushPromise);
    await tel._usageCacheFlushPromise;
  }
  t.mock.timers.tick(60000);
  assert.equal(attempts, 4);
  assert.equal(tel._usageCacheTimer, null);
  assert.equal(tel._usageCacheDirty, true);
  fail.mock.restore();
  await flushUsageDiskCacheAsync(tel);
  assert.equal(tel._usageCacheDirty, false);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).scopes.local[mkGuid(50)].stepCount, 1);
});

test('safe summaries report failed enumeration instead of archiving every cached record', async () => {
  const tel = new TelemetrySubsystem({ rootDir: ROOT });
  const id = mkGuid(51);
  tel._usageDiskCache = new Map([['local', new Map([[id, { record: { days: { '2026-12-01': { total: 20 } } } }]])]]);
  tel.ensureLsClient = async () => ({ call: async () => { throw new Error('timeout'); } });
  const res = await tel.fetchUsageRollupBatch([], { action: 'list-summaries' });
  assert.equal(res.ok, false);
  assert.equal(res.records.some(r => r.archived), false);
  tel.ensureLsClient = async () => ({ call: async () => ({ trajectorySummaries: {}, truncated: true }) });
  const partial = await tel.fetchUsageRollupBatch([], { action: 'list-summaries' });
  assert.equal(partial.incomplete, true);
  assert.equal(partial.records.some(r => r.archived), false);
});

test('home-studio-panel avoids {calls:1,total:0} placeholder poisoning, self-heals legacy stubs, and refreshes immediately on hero return / step delta', async () => {
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  const prevLs = globalThis.localStorage;

  const storeMem = new Map();
  const todayKey = usageCore.homeDayKey(new Date());
  const nowSec = Math.floor(Date.now() / 1000);
  const legacyPoisonId = mkGuid(21);
  const freshActiveId = mkGuid(22);

  // Pre-seed legacy beta.3 poisoned stub with { calls: 1, total: 0 }
  storeMem.set('test:438:rollup', JSON.stringify({
    [legacyPoisonId]: {
      cascadeId: legacyPoisonId,
      stepCount: 2,
      lastModifiedSec: nowSec - 60,
      gmCount: 0,
      calls: 0,
      _do: 1,
      days: { [todayKey]: { calls: 1, total: 0, hours: { 10: 1 } } },
    },
  }));

  let listSummariesCalls = 0;
  let bridgeRecords = [];
  let reduxSummaries = {
    [legacyPoisonId]: { stepCount: 2, lastModifiedTime: { seconds: nowSec - 60 }, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c:/proj/demo' }] },
    [freshActiveId]: { stepCount: 3, lastModifiedTime: { seconds: nowSec - 10 }, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c:/proj/demo' }] },
  };

  globalThis.localStorage = {
    getItem: (k) => (storeMem.has(k) ? storeMem.get(k) : null),
    setItem: (k, v) => storeMem.set(k, String(v)),
  };
  globalThis.document = {
    title: 'demo - Antigravity',
    documentElement: { setAttribute() {}, removeAttribute() {}, getAttribute: () => null },
    body: null,
    querySelector: () => null,
    getElementById: () => null,
  };
  globalThis.window = {
    document: globalThis.document,
    __agPrismUsageBridge: {
      isOnline: () => true,
      listSummaries: async () => {
        listSummariesCalls += 1;
        return {
          ok: true,
          scopeKey: 'local',
          summaries: Object.entries(reduxSummaries).map(([id, s]) => ({ id, ...s })),
          records: bridgeRecords,
        };
      },
    },
  };

  try {
    const ctl = homeStudioPanel.createHomeStudioPanelController({
      usageCore,
      storageUsageCacheKey: 'test:438:rollup',
      isDestroyed: () => false,
      getHomeLayout: () => 'studio',
      getLang: () => 'zh-CN',
      uiText: () => ({}),
      getDisplayName: () => 'Dev',
      ensureHooks: () => ({ store: { getState: () => ({ trajectorySummaries: { summaries: reduxSummaries } }) } }),
      canMountRealCanvas: () => false,
      setAttrIfChanged: () => {},
      runGuardedMut: (fn) => fn(),
    });

    // 1) First refresh with no backend records yet: must NOT poison days with fake { calls: 1, total: 0 }, and must heal legacy stub
    await ctl.refreshUsageRollup(true);
    assert.equal(listSummariesCalls, 1);
    ctl.flushUsageCacheNow();
    const persisted1 = JSON.parse(storeMem.get('test:438:rollup') || '{}');
    assert.deepEqual(persisted1[freshActiveId].days, {}, 'Uncached active session must store empty days: {} (0 fake calls)');
    assert.deepEqual(persisted1[legacyPoisonId].days, {}, 'Legacy poisoned {calls:1,total:0} stub must self-heal to days: {}');
    const agg1 = usageCore.aggregateUsageRollup(Object.values(persisted1), 'all', 0, 'zh-CN');
    assert.equal(agg1.calls, 0, 'Zero fake calls from uncached active sessions');
    assert.equal(agg1.tokens, 0);
    assert.equal(agg1.activeDays, 0, 'Zero fake active days from uncached active sessions');

    // 2) Idle heartbeat refresh right after (within 60s, no hero return, no Redux delta) must be throttled
    await ctl.refreshUsageRollup(false);
    assert.equal(listSummariesCalls, 1, 'Idle refresh within 60s with no delta must remain throttled');

    // 3) User enters conversation (syncGreeting(false)), live snapshot writes tokens to disk, user returns to Home (syncGreeting(true))
    bridgeRecords = [{
      id: freshActiveId,
      mode: 'full',
      record: {
        cascadeId: freshActiveId,
        stepCount: 3,
        lastModifiedSec: nowSec - 10,
        gmCount: 1,
        subagent: false,
        workspace: 'demo',
        parentId: '',
        calls: 1,
        days: {
          [todayKey]: {
            calls: 1, input: 1200, output: 300, cacheRead: 4500, cacheWrite: 0, total: 6000,
            hours: { 12: 1 },
            models: { 'Gemini 4 Neon': { calls: 1, input: 1200, output: 300, cacheRead: 4500, cacheWrite: 0, total: 6000 } },
          },
        },
      },
    }];
    ctl.syncGreeting(true);
    ctl.syncGreeting(false);
    ctl.syncGreeting(true);
    await ctl.refreshUsageRollup(false);
    assert.equal(listSummariesCalls, 2, 'Returning to Home Studio must bypass 60s throttle and pull latest listSummaries');
    ctl.flushUsageCacheNow();
    const persisted2 = JSON.parse(storeMem.get('test:438:rollup') || '{}');
    assert.equal(persisted2[freshActiveId].days[todayKey].total, 6000, 'Real disk record must immediately overwrite uncached stub even at same stepCount/lastModifiedSec');

    // 4) Step count increment in Redux within 60s triggers timely sync and upgrades token totals
    reduxSummaries = {
      ...reduxSummaries,
      [freshActiveId]: { stepCount: 6, lastModifiedTime: { seconds: nowSec + 5 }, workspaces: [{ workspaceFolderAbsoluteUri: 'file:///c:/proj/demo' }] },
    };
    bridgeRecords = [{
      id: freshActiveId,
      mode: 'full',
      record: {
        ...bridgeRecords[0].record,
        stepCount: 6,
        lastModifiedSec: nowSec + 5,
        calls: 2,
        days: {
          [todayKey]: {
            calls: 2, input: 2400, output: 600, cacheRead: 9000, cacheWrite: 0, total: 12000,
            hours: { 12: 2 },
            models: { 'Gemini 4 Neon': { calls: 2, input: 2400, output: 600, cacheRead: 9000, cacheWrite: 0, total: 12000 } },
          },
        },
      },
    }];
    await ctl.refreshUsageRollup(false);
    assert.equal(listSummariesCalls, 3, 'Redux stepCount/mtime delta must trigger timely listSummaries refresh within 60s');
    ctl.flushUsageCacheNow();
    const persisted3 = JSON.parse(storeMem.get('test:438:rollup') || '{}');
    assert.equal(persisted3[freshActiveId].days[todayKey].total, 12000);

    const bridge = globalThis.window.__agPrismUsageBridge;
    delete reduxSummaries[freshActiveId];
    const readActive = () => JSON.parse(storeMem.get('test:438:rollup'))[freshActiveId];
    bridge.listSummaries = async () => ({ ok: true, incomplete: true, summaries: [], records: [] });
    await ctl.refreshUsageRollup(true);
    ctl.flushUsageCacheNow();
    assert.ok(!readActive().archived, 'partial enumeration must not archive omitted entries');
    bridge.listSummaries = async () => ({ ok: false, timeout: true, summaries: [], records: [] });
    await ctl.refreshUsageRollup(true);
    ctl.flushUsageCacheNow();
    assert.ok(!readActive().archived, 'a timeout must not archive a missing Redux entry');
    const pending = Promise.withResolvers();
    let calls = 0;
    bridge.listSummaries = () => { calls++; return pending.promise; };
    const first = ctl.refreshUsageRollup(false);
    assert.equal(calls, 1, 'timeout must not extend the successful refresh cooldown');
    const runs = [first, ctl.refreshUsageRollup(true), ctl.refreshUsageRollup(true)];
    pending.resolve({ ok: true, scopeKey: 'local', summaries: [], records: [] });
    await Promise.all(runs);
    assert.equal(calls, 1, 'retry immediately after timeout and share concurrent reads');
    ctl.flushUsageCacheNow();
    assert.equal(readActive().archived, true, 'successful list may still prune');

    const late = Promise.withResolvers();
    bridge.listSummaries = () => late.promise;
    const oldRun = ctl.refreshUsageRollup(true);
    globalThis.window.__agPrismScopeKey = 'ssh:test-host';
    bridge.listSummaries = async () => ({ ok: true, scopeKey: 'ssh:test-host', summaries: [], records: [] });
    await ctl.refreshUsageRollup(true);
    delete globalThis.window.__agPrismScopeKey;
    late.resolve({ ok: true, scopeKey: 'local', summaries: [], records: [] });
    await oldRun;
    assert.equal(ctl.getScopeKey(), 'ssh:test-host', 'late local response cannot replace a newer remote scope');

    ctl.dispose();
  } finally {
    if (prevWin === undefined) delete globalThis.window; else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document; else globalThis.document = prevDoc;
    if (prevLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = prevLs;
  }
});
