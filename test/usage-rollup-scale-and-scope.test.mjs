import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import { PrismDaemon } from '../sidecars/daemon/main.mjs';
import { buildRendererRpcExpression, normalizeRendererSummaries } from '../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { buildUsageDiskCacheSerialized, ensureMetricsCollector } from '../src/daemon/telemetry-cache.mjs';
import { hasAnyLocalConversationFile } from '../src/daemon/telemetry-service.mjs';
import { RPC_ROUTE_STORAGE } from '../src/daemon/constants.mjs';
import { QuotaForceRefreshGuard } from '../src/daemon/quota-guard.mjs';
import { createScopedRendererClient, resolveEntryScopeKey } from '../src/daemon/telemetry-scope.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const usageCore = require(path.join(ROOT, 'usage-core.js'));
const homeStorage = require(path.join(ROOT, 'src', 'runtime', 'home-studio-storage.js'));

const mkGuid = (n) => `11111111-2222-4333-8444-${String(n).padStart(12, '0')}`;

function makeRec(id, { total = 10000, calls = 2, lastModifiedSec = 1796500000, subagent = false, parentId = '', day = '2026-12-05' } = {}) {
  return {
    cascadeId: id,
    stepCount: calls * 2,
    lastModifiedSec,
    gmCount: calls,
    subagent,
    parentId,
    workspace: '',
    calls,
    days: {
      [day]: {
        calls,
        input: Math.floor(total * 0.2),
        output: Math.floor(total * 0.1),
        cacheRead: total - Math.floor(total * 0.3),
        cacheWrite: 0,
        total,
        hours: { 12: calls },
        models: { 'Gemini 4 Neon': { calls, input: Math.floor(total * 0.2), output: Math.floor(total * 0.1), cacheRead: total - Math.floor(total * 0.3), cacheWrite: 0, total } },
      },
    },
  };
}

test('Outside-of-Project local window verifies scope via targeted lstat without enumerating directories for Remote-SSH windows', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-scope-oop-'));
  try {
    const cacheFile = path.join(tmpDir, 'usage-cache.json');
    const tmpHome = path.join(tmpDir, 'fake-home');
    const convDir = path.join(tmpHome, '.gemini', 'antigravity', 'conversations');
    fs.mkdirSync(convDir, { recursive: true });
    const localMainId = mkGuid(101);
    const localDiskOnlyId = mkGuid(102);
    const remoteUnknownId = mkGuid(901);
    const baseSec = 1796550000;
    fs.writeFileSync(path.join(convDir, `${localMainId}.pb`), 'pb-stub');

    const daemon = new PrismDaemon({
      rootDir: ROOT,
      usageCachePath: cacheFile,
      silent: true,
      enableStorageGuardTimer: false,
      enableAutoUpdateTimer: false,
    });
    daemon._s().telemetrySubsystem._localConversationHomeDir = tmpHome;
    daemon._putUsageDiskCache(
      localDiskOnlyId,
      20,
      baseSec - 500,
      makeRec(localDiskOnlyId, { total: 55000, calls: 5, lastModifiedSec: baseSec - 500 }),
      'local',
      { dbMtimeSec: baseSec - 500, dbSize: 4096 }
    );
    daemon._flushUsageDiskCache();

    let localDiskScanCalls = 0;
    let lastRpcBody = null;
    daemon._discoverLocalAppConversations = async () => {
      localDiskScanCalls += 1;
      return {
        conversations: [
          { id: localMainId, dbMtimeMs: baseSec * 1000, mtimeMs: baseSec * 1000, dbSize: 8192 },
          { id: localDiskOnlyId, dbMtimeMs: (baseSec - 500) * 1000, mtimeMs: (baseSec - 500) * 1000, dbSize: 4096 },
        ],
      };
    };

    const makeMockEntry = (pageId, summaries) => ({
      pageId,
      wsUrl: `ws://127.0.0.1:9222/devtools/page/${pageId}`,
      title: 'RE Mirofish - Outside of Project - Antigravity',
      url: 'vscode-file://vscode-app/workbench.html',
      mainFrameId: `f-${pageId}`,
      contextFrames: new Map([[1, { frameId: `f-${pageId}`, isDefault: true, type: 'default' }]]),
      detectedScopeKey: '',
      _usageScopeVerified: false,
      session: {
        closed: false,
        evaluate: async (expr) => {
          const m = String(expr || '').match(/\}\)\((\{[\s\S]*\})\)\s*$/);
          if (!m) return null;
          const p = JSON.parse(m[1]);
          if (p.method === 'GetAllCascadeTrajectories') {
            lastRpcBody = p;
            return { ok: true, data: { trajectorySummaries: summaries } };
          }
          return { ok: false, error: 'unsupported' };
        },
      },
    });

    // 1) Hidden Remote-SSH window with workspace-less summaries whose UUIDs do NOT exist on local disk must trigger 0 disk scans and disable disk cache
    const remoteOopEntry = makeMockEntry('page-oop-remote', {
      [remoteUnknownId]: { stepCount: 12, lastModifiedTime: { seconds: String(baseSec) } },
    });
    const remoteRes = await daemon.fetchUsageRollupBatch([], { action: 'list-summaries', entry: remoteOopEntry });
    assert.equal(remoteRes.ok, true);
    assert.equal(remoteOopEntry._usageScopeVerified, false, 'Window whose UUIDs do not exist locally must stay unverified');
    assert.equal(localDiskScanCalls, 0, 'Unverified Remote-SSH window must trigger strictly 0 discoverLocalAppConversations calls');
    assert.deepEqual(remoteRes.records, [], 'Unverified window must enforce allowDiskCache=false with zero cached records leaked');
    assert.equal(remoteRes.summaries.some((s) => s.id === localDiskOnlyId), false, 'Local disk conversations must NEVER leak into unverified remote window');
    assert.equal(remoteRes.records.some((r) => r.id === localDiskOnlyId), false, 'Local disk cache must NEVER leak into unverified remote window');

    // 2) Workspace-less local window (no scopeHint, no workspaces) proves locality via targeted lstat and scans disk once
    const localOopEntry = makeMockEntry('page-oop-local', {
      [localMainId]: { stepCount: 50, lastModifiedTime: { seconds: String(baseSec) } },
    });
    const localRes = await daemon.fetchUsageRollupBatch([], { action: 'list-summaries', entry: localOopEntry });
    assert.equal(localRes.ok, true);
    assert.equal(localRes.scopeKey, 'local');
    assert.equal(localOopEntry._usageScopeVerified, true, 'Workspace-less local window matching local .pb via targeted lstat must verify as local');
    assert.equal(localDiskScanCalls, 1, 'Verified local window must scan local disk once after lstat verification');
    assert.equal(lastRpcBody?.maxEntries, 4096, 'renderer-proxy summary fetch must request maxEntries=4096');
    assert.ok(localRes.summaries.some((s) => s.id === localDiskOnlyId), 'Disk-cached local conversation must be included once verified');
    assert.ok(localRes.records.some((r) => r.id === localDiskOnlyId), 'Disk cache records must be returned once verified');

    await daemon.stop(false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('hasAnyLocalConversationFile checks .pb/.db via lstat, rejects traversal/non-GUIDs, and caps at 16 unique UUIDs', async () => {
  const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-lstat-conv-'));
  try {
    const baseDir = path.join(tmpHome, '.gemini', 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const brainDir = path.join(baseDir, 'brain');
    const pbId = mkGuid(301);
    const dbId = mkGuid(302);
    const dirCollisionId = mkGuid(303);
    const brainOnlyId = mkGuid(304);

    assert.equal(await hasAnyLocalConversationFile([pbId], tmpHome), false, 'Missing base/conversations directories must return false');

    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(path.join(brainDir, brainOnlyId), { recursive: true });
    fs.writeFileSync(path.join(baseDir, 'secret.pb'), 'outside-conversations');
    fs.writeFileSync(path.join(convDir, `${pbId}.pb`), 'pb');
    fs.writeFileSync(path.join(convDir, `${dbId}.db`), 'db');
    fs.mkdirSync(path.join(convDir, `${dirCollisionId}.pb`), { recursive: true });

    assert.equal(await hasAnyLocalConversationFile([], tmpHome), false, 'Empty list must return false');
    assert.equal(await hasAnyLocalConversationFile(['../secret', 'not-a-guid', `${pbId} `, ''], tmpHome), false, 'Illegal/path-traversal strings must be rejected');
    assert.equal(await hasAnyLocalConversationFile([dirCollisionId, brainOnlyId], tmpHome), false, 'Directories and brain/ folders must not match .pb/.db file check');
    assert.equal(await hasAnyLocalConversationFile([pbId], tmpHome), true, '.pb conversation file must match');
    assert.equal(await hasAnyLocalConversationFile([pbId.toUpperCase()], tmpHome), true, 'Uppercase UUID must normalize to lowercase and match .pb');
    assert.equal(await hasAnyLocalConversationFile([dbId], tmpHome), true, '.db conversation file must match');

    const missing16 = Array.from({ length: 16 }, (_, idx) => mkGuid(400 + idx));
    assert.equal(await hasAnyLocalConversationFile([...missing16, pbId], tmpHome), false, '17th unique UUID beyond cap of 16 must not be probed');
    assert.equal(await hasAnyLocalConversationFile([...missing16.slice(0, 15), pbId], tmpHome), true, '16th unique UUID within cap must match');
    assert.equal(
      await hasAnyLocalConversationFile(['../secret', ...Array(18).fill(missing16[0]), pbId], tmpHome),
      true,
      'Invalid entries and duplicates must not consume the 16 unique valid UUID slots'
    );
  } finally {
    fs.rmSync(tmpHome, { recursive: true, force: true });
  }
});

test('renderer-rpc-adapter preserves older main sessions ahead of massive subagent/workflow floods under truncation and validates maxEntries bounds', async () => {
  const baseSec = 1796550000;
  const summaries = {};
  const mainIds = [];
  for (let i = 0; i < 15; i += 1) {
    const id = mkGuid(1000 + i);
    mainIds.push(id);
    summaries[id] = {
      summary: `Main Session ${i}`,
      stepCount: 200,
      lastModifiedTime: { seconds: String(baseSec - 86400 * (i + 1)) },
    };
  }
  const rootParent = mainIds[0];
  for (let i = 0; i < 1400; i += 1) {
    const id = mkGuid(5000 + i);
    summaries[id] = {
      summary: '',
      stepCount: 6,
      lastModifiedTime: { seconds: String(baseSec - i) },
      trajectoryMetadata: { rootConversationId: rootParent },
    };
  }

  const makeCtx = (lsObj, reduxStore = null) => {
    const rootNode = {
      __reactFiber$test: {
        memoizedProps: { value: lsObj },
      },
    };
    const anchorEl = reduxStore
      ? { __reactFiber$anchor: { memoizedProps: { store: reduxStore }, return: null } }
      : null;
    const ctx = {
      document: {
        title: 'Antigravity',
        documentElement: { getAttribute: () => '' },
        getElementById: (id) => (id === 'root' ? rootNode : null),
        querySelectorAll: () => (anchorEl ? [anchorEl] : []),
        body: rootNode,
      },
      location: { href: 'vscode-file://vscode-app/workbench.html' },
      Date,
      WeakRef,
    };
    ctx.window = ctx;
    ctx.globalThis = ctx;
    return ctx;
  };

  // 1) getAllCascadeTrajectories path with default 1024 cap
  const lsDirect = {
    getUserStatus: async () => ({}),
    getCascadeTrajectory: async () => ({}),
    getAllCascadeTrajectories: async () => ({ trajectorySummaries: summaries }),
  };
  const exprDirect = buildRendererRpcExpression('GetAllCascadeTrajectories', {});
  const resDirect = await vm.runInNewContext(exprDirect, makeCtx(lsDirect));
  assert.equal(resDirect.ok, true);
  const directKeys = Object.keys(resDirect.data.trajectorySummaries);
  assert.equal(directKeys.length, 1024, 'Default cap must remain 1024');
  for (const id of mainIds) {
    assert.ok(resDirect.data.trajectorySummaries[id], `Main session ${id} must not be evicted by 1400 newer workflow subagents`);
  }

  // 1b) maxEntries bounds validation: [1..4096] honored; out-of-range/non-integer falls back to 1024
  const exprMax4096 = buildRendererRpcExpression('GetAllCascadeTrajectories', { maxEntries: 4096 });
  const resMax4096 = await vm.runInNewContext(exprMax4096, makeCtx(lsDirect));
  assert.equal(Object.keys(resMax4096.data.trajectorySummaries).length, 1415);

  const exprMaxZero = buildRendererRpcExpression('GetAllCascadeTrajectories', { maxEntries: 0 });
  const resMaxZero = await vm.runInNewContext(exprMaxZero, makeCtx(lsDirect));
  assert.equal(Object.keys(resMaxZero.data.trajectorySummaries).length, 1024, 'maxEntries=0 must fall back to 1024');

  const exprMaxOver = buildRendererRpcExpression('GetAllCascadeTrajectories', { maxEntries: 4097 });
  const resMaxOver = await vm.runInNewContext(exprMaxOver, makeCtx(lsDirect));
  assert.equal(Object.keys(resMaxOver.data.trajectorySummaries).length, 1024, 'maxEntries>4096 must fall back to 1024');

  // 2) Redux + searchConversations merged path
  const lsRedux = {
    getUserStatus: async () => ({}),
    getCascadeTrajectory: async () => ({}),
  };
  const reduxStore = {
    getState: () => ({ trajectorySummaries: { summaries } }),
    dispatch: () => {},
  };
  const resRedux = await vm.runInNewContext(exprDirect, makeCtx(lsRedux, reduxStore));
  assert.equal(resRedux.ok, true);
  // Antigravity 2.41.1 can return search results on an empty home page.
  const search = async (fn, store) => {
    const res = await vm.runInNewContext(exprMax4096, makeCtx({ ...lsRedux, searchConversations: fn }, store));
    assert.equal(res.ok, true);
    return normalizeRendererSummaries(res.data);
  };
  const valid = await search(async () => ({ results: [{ cascadeId: mainIds[0] }] }));
  assert.ok(valid.trajectorySummaries[mainIds[0]]);
  assert.ok(!valid.truncated);
  assert.equal((await search(async () => ({}))).truncated, true);
  assert.equal((await search(async () => ({ results: [], hasMore: true }))).truncated, true);
  const failedMerge = await search(async () => { throw new Error('offline'); }, reduxStore);
  assert.equal(failedMerge.truncated, true);
  assert.ok(failedMerge.trajectorySummaries[mainIds[0]]);
  assert.equal(normalizeRendererSummaries(resDirect.data).truncated, true);
  assert.ok(!normalizeRendererSummaries(resMax4096.data).truncated);
  const reduxKeys = Object.keys(resRedux.data.trajectorySummaries);
  assert.equal(reduxKeys.length, 1024);
  for (const id of mainIds) {
    assert.ok(resRedux.data.trajectorySummaries[id], `Merged Redux path must keep main session ${id} ahead of subagent flood`);
  }
});

test('home-studio-storage and disk cache prioritize main sessions over subagent floods under record caps (with self-parent guard)', () => {
  const nowDate = new Date('2026-12-06T12:00:00Z');
  const baseSec = Math.floor(nowDate.getTime() / 1000);
  const inputMap = new Map();
  const mainIds = [];
  for (let i = 0; i < 10; i += 1) {
    const id = mkGuid(2000 + i);
    mainIds.push(id);
    inputMap.set(id, makeRec(id, { total: 100000, calls: 10, lastModifiedSec: baseSec - 86400 * (i + 2), subagent: false, day: '2026-11-25' }));
  }
  for (let i = 0; i < 150; i += 1) {
    const id = mkGuid(8000 + i);
    inputMap.set(id, makeRec(id, { total: 5000, calls: 1, lastModifiedSec: baseSec - i * 10, subagent: true, parentId: mainIds[0], day: '2026-12-06' }));
  }

  // 1) Frontend tiered storage preserves all main sessions in fullEntries when subagents exceed maxRecords
  const payload = homeStorage.buildTieredLocalPayload(inputMap, { maxRecords: 50, hotMax: 20 });
  assert.ok(payload.json.length <= homeStorage.LS_CHAR_BUDGET);
  assert.equal(payload.fullEntries.length, 50);
  assert.equal(payload.evictedIds.length, 110);

  const keptIds = new Set(payload.fullEntries.map(([id]) => id));
  for (const id of mainIds) {
    assert.ok(keptIds.has(id), `Main session ${id} must remain in fullEntries ahead of subagent overflow`);
  }

  const keptRecs = payload.fullEntries.map(([, r]) => r);
  const expectedKept = usageCore.aggregateUsageRollup(keptRecs, 'all', 0.07, 'zh-CN', nowDate, { includeArchived: true });
  const recovered = usageCore.aggregateUsageRollup(Object.values(JSON.parse(payload.json)), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: true });
  assert.equal(recovered.sessions, 10, 'All 10 main sessions must remain counted');
  assert.equal(recovered.tokens, expectedKept.tokens, 'Hot + cold folded payload must preserve 100% of kept tokens');

  // 2) Backend disk cache trimming preserves older main sessions (including self-parented legacy record) ahead of 1250 newer subagents
  const diskBucket = new Map();
  for (const id of mainIds) {
    const rec = inputMap.get(id);
    diskBucket.set(id, { stepCount: rec.stepCount, lastModifiedSec: rec.lastModifiedSec, record: rec });
  }
  const selfPoisonId = mkGuid(2999);
  const selfPoisonRec = makeRec(selfPoisonId, {
    total: 90000,
    calls: 9,
    lastModifiedSec: baseSec - 86400 * 30,
    subagent: true,
    parentId: selfPoisonId,
    day: '2026-11-10',
  });
  diskBucket.set(selfPoisonId, { stepCount: selfPoisonRec.stepCount, lastModifiedSec: selfPoisonRec.lastModifiedSec, record: selfPoisonRec });
  for (let i = 0; i < 1250; i += 1) {
    const id = mkGuid(9000 + i);
    const rec = makeRec(id, { total: 4000, calls: 1, lastModifiedSec: baseSec - i, subagent: true, parentId: mainIds[0], day: '2026-12-06' });
    diskBucket.set(id, { stepCount: rec.stepCount, lastModifiedSec: rec.lastModifiedSec, record: rec });
  }
  const fakeTel = { _usageDiskCache: new Map([['local', diskBucket]]) };
  const serialized = buildUsageDiskCacheSerialized(fakeTel);
  assert.ok(serialized, 'Serialized disk cache must fit within 4MB budget');
  const parsed = JSON.parse(serialized);
  const savedLocal = parsed.scopes.local;
  assert.equal(Object.keys(savedLocal).length, 1200, 'Per-scope disk cache cap remains 1200');
  for (const id of mainIds) {
    assert.ok(savedLocal[id], `Disk cache trim must preserve older main session ${id} ahead of 1250 newer subagents`);
  }
  assert.ok(savedLocal[selfPoisonId], 'Self-parented record must be treated as main session rather than evicted as subagent');
});

test('#352: ensureMetricsCollector pre-verifies unverified local entries by conversationId on disk (including trusted Windows junction) while keeping remote/missing/symlink strictly isolated', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-352-scope-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  const tmpHome = path.join(tmpRoot, 'home');
  const convDir = path.join(tmpHome, '.gemini', 'antigravity', 'conversations');
  fs.mkdirSync(convDir, { recursive: true });
  const localPbId = mkGuid(7101);
  const localDbId = mkGuid(7102);
  const missingId = mkGuid(7103);
  const dirCollisionId = mkGuid(7104);
  fs.writeFileSync(path.join(convDir, `${localPbId}.pb`), 'pb-stub');
  fs.writeFileSync(path.join(convDir, `${localDbId}.db`), 'db-stub');
  fs.mkdirSync(path.join(convDir, `${dirCollisionId}.pb`), { recursive: true });

  const makeEntry = (pageId, detectedScopeKey = '', extra = {}) => ({
    pageId,
    sidebarDocument: 1,
    detectedScopeKey,
    _usageScopeVerified: false,
    title: extra.title || 'Outside of Project - Antigravity',
    url: extra.url || 'vscode-file://vscode-app/workbench.html',
    session: { closed: false },
  });

  const makeTel = (homeDir) => {
    let isolatedRpcCalls = 0;
    let lazyCalls = 0;
    let lastLazyRoute = null;
    const tel = {
      _localConversationHomeDir: homeDir,
      _telemetryDataDir: path.join(tmpRoot, 'tel-data'),
      _entryStores: new Map(),
      _quotaForceRefreshGuard: new QuotaForceRefreshGuard(),
      resolveEntryScopeKey: (e) => resolveEntryScopeKey(e),
      createScopedRendererClient: (entry, scopeKey, extraOpts) => createScopedRendererClient(tel, entry, scopeKey, extraOpts),
      invokeRendererLsRpc: async (method, _body, route) => {
        isolatedRpcCalls += 1;
        if (method === 'GetUserStatus') return { userStatus: { email: 'remote@example.test' } };
        if (method === 'RetrieveUserQuotaSummary') return { response: { groups: [{ displayName: route.scopeKey || 'local', buckets: [] }] } };
        return {};
      },
      _lazyStore: {
        client: { server: { mode: 'daemon-json' } },
        async snapshot(input) {
          lazyCalls += 1;
          lastLazyRoute = RPC_ROUTE_STORAGE.getStore();
          return {
            connection: 'live',
            groups: [],
            speed: { conversationId: input.conversationId, context: { usedTokens: 32000, maxTokens: 512000 } },
          };
        },
      },
      getStats: () => ({ isolatedRpcCalls, lazyCalls, lastLazyRoute }),
    };
    return tel;
  };

  // 1) Unverified local entry with .pb on disk immediately routes VERY FIRST call to _lazyStore (0 isolated renderer-proxy calls)
  const telLocal = makeTel(tmpHome);
  const localEntry = makeEntry('page-local-pb');
  const collectPb = await ensureMetricsCollector(telLocal, localEntry);
  const resPb = await collectPb({ conversationId: localPbId });
  assert.equal(localEntry._usageScopeVerified, true);
  assert.equal(telLocal.getStats().isolatedRpcCalls, 0, 'First call for verified local .pb must execute 0 isolated renderer-proxy calls');
  assert.equal(telLocal.getStats().lazyCalls, 1, 'First call must route directly to _lazyStore');
  assert.equal(telLocal.getStats().lastLazyRoute?.preferredEntry, localEntry);
  assert.equal(telLocal.getStats().lastLazyRoute?.scopeKey, 'local');
  assert.equal(telLocal._entryStores.size, 0, 'Pre-verified entry must dispose isolated slot immediately');
  assert.notEqual(resPb.transport, 'renderer-proxy');

  // 2) Unverified local entry with .db on disk also pre-verifies cleanly (plus concurrent reuse of same collector)
  const telDb = makeTel(tmpHome);
  const dbEntry = makeEntry('page-local-db');
  const [c1, c2] = await Promise.all([ensureMetricsCollector(telDb, dbEntry), ensureMetricsCollector(telDb, dbEntry)]);
  const [r1, r2] = await Promise.all([c1({ conversationId: localDbId }), c2({ conversationId: localDbId })]);
  assert.equal(dbEntry._usageScopeVerified, true);
  assert.equal(telDb.getStats().isolatedRpcCalls, 0);
  assert.equal(telDb.getStats().lazyCalls, 2);
  assert.equal(r1.speed.conversationId, localDbId);
  assert.equal(r2.speed.conversationId, localDbId);

  // 3) Remote SSH entry, non-local resolveUsageScopeKey, missing UUID, and dir collision MUST remain strictly isolated
  const sshEntry = makeEntry('page-ssh', 'ssh:prod-box', { title: 'repo [SSH: prod-box]' });
  const telSsh = makeTel(tmpHome);
  const collectSsh = await ensureMetricsCollector(telSsh, sshEntry);
  const resSsh = await collectSsh({ conversationId: localPbId });
  assert.equal(sshEntry._usageScopeVerified, false);
  assert.equal(resSsh.scopeKey, 'ssh:prod-box');
  assert.equal(resSsh.transport, 'renderer-proxy');
  assert.equal(telSsh.getStats().lazyCalls, 0, 'Remote SSH entry must NEVER reach _lazyStore even if local UUID collides');
  assert.ok(telSsh.getStats().isolatedRpcCalls > 0);

  const urlRemoteEntry = makeEntry('page-url-remote', '', { url: 'vscode-file://vscode-app/?remoteAuthority=ssh-remote%2Bprod-box' });
  const telUrlRem = makeTel(tmpHome);
  const collectUrlRem = await ensureMetricsCollector(telUrlRem, urlRemoteEntry);
  const resUrlRem = await collectUrlRem({ conversationId: localPbId });
  assert.equal(urlRemoteEntry._usageScopeVerified, false);
  assert.equal(resUrlRem.scopeKey, 'ssh:prod-box');
  assert.equal(telUrlRem.getStats().lazyCalls, 0);

  for (const [label, badCid] of [['missing', missingId], ['dir-collision', dirCollisionId]]) {
    const badEntry = makeEntry(`page-${label}`);
    const telBad = makeTel(tmpHome);
    const collectBad = await ensureMetricsCollector(telBad, badEntry);
    const resBad = await collectBad({ conversationId: badCid });
    assert.equal(badEntry._usageScopeVerified, false, `${label} UUID must remain unverified`);
    assert.equal(resBad.transport, 'renderer-proxy', `${label} UUID must remain on isolated renderer-proxy`);
    assert.equal(telBad.getStats().lazyCalls, 0);
  }

  // 4) Windows trusted NTFS junction at ~/.gemini/antigravity passes, while untrusted conversations junction / file symlink stays isolated
  if (process.platform === 'win32') {
    const juncHome = path.join(tmpRoot, 'junc-home');
    const juncGemini = path.join(juncHome, '.gemini');
    const realAgy = path.join(tmpRoot, 'real-agy');
    const realConvDir = path.join(realAgy, 'conversations');
    fs.mkdirSync(juncGemini, { recursive: true });
    fs.mkdirSync(realConvDir, { recursive: true });
    const juncCid = mkGuid(7201);
    const linkFileCid = mkGuid(7202);
    const outsideTarget = path.join(tmpRoot, 'outside.pb');
    fs.writeFileSync(path.join(realConvDir, `${juncCid}.pb`), 'junc-pb');
    fs.writeFileSync(outsideTarget, 'outside');
    fs.symlinkSync(realAgy, path.join(juncGemini, 'antigravity'), 'junction');

    const telJunc = makeTel(juncHome);
    const juncEntry = makeEntry('page-win-junc');
    const collectJunc = await ensureMetricsCollector(telJunc, juncEntry);
    await collectJunc({ conversationId: juncCid });
    assert.equal(juncEntry._usageScopeVerified, true, 'Trusted Windows ~/.gemini/antigravity junction must pre-verify');
    assert.equal(telJunc.getStats().isolatedRpcCalls, 0);
    assert.equal(telJunc.getStats().lazyCalls, 1);

    // Symlinked/junctioned conversations dir or symlinked .pb inside conversations must be rejected
    let symlinkCreated = false;
    try {
      fs.symlinkSync(outsideTarget, path.join(realConvDir, `${linkFileCid}.pb`), 'file');
      symlinkCreated = true;
    } catch {}
    if (symlinkCreated) {
      assert.equal(await hasAnyLocalConversationFile([linkFileCid], juncHome), false, 'Symlinked .pb file must be rejected');
      const symEntry = makeEntry('page-sym-file');
      const telSym = makeTel(juncHome);
      const collectSym = await ensureMetricsCollector(telSym, symEntry);
      const resSym = await collectSym({ conversationId: linkFileCid });
      assert.equal(symEntry._usageScopeVerified, false);
      assert.equal(resSym.transport, 'renderer-proxy');
      assert.equal(telSym.getStats().lazyCalls, 0);
    }

    const evilJuncHome = path.join(tmpRoot, 'evil-conv-junc-home');
    const evilAgy = path.join(evilJuncHome, '.gemini', 'antigravity');
    fs.mkdirSync(evilAgy, { recursive: true });
    fs.symlinkSync(realConvDir, path.join(evilAgy, 'conversations'), 'junction');
    assert.equal(await hasAnyLocalConversationFile([juncCid], evilJuncHome), false, 'Untrusted conversations/ junction must be rejected');
    const evilEntry = makeEntry('page-evil-conv-junc');
    const telEvil = makeTel(evilJuncHome);
    const collectEvil = await ensureMetricsCollector(telEvil, evilEntry);
    const resEvil = await collectEvil({ conversationId: juncCid });
    assert.equal(evilEntry._usageScopeVerified, false);
    assert.equal(resEvil.transport, 'renderer-proxy');
    assert.equal(telEvil.getStats().lazyCalls, 0);
  }
});
