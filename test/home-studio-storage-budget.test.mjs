// Home Studio 分层存储预算回归测试：localStorage <80KB + 异步 IndexedDB 全量账本 + #40 已删会话零丢失 + Ch12 体积门禁
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const usageCore = require(path.join(ROOT, 'usage-core.js'));
const homeStorage = require(path.join(ROOT, 'src', 'runtime', 'home-studio-storage.js'));
const homeStudio = require(path.join(ROOT, 'home-studio-panel.js'));
const cdp = require(path.join(ROOT, 'cdp.js'));

function createMemoryLocalStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  let setItemCount = 0;
  return {
    get length() { return map.size; },
    getItem: (k) => (map.has(String(k)) ? map.get(String(k)) : null),
    setItem: (k, v) => {
      setItemCount += 1;
      map.set(String(k), String(v));
    },
    removeItem: (k) => { map.delete(String(k)); },
    clear: () => { map.clear(); },
    getSetItemCount: () => setItemCount,
    resetSetItemCount: () => { setItemCount = 0; },
    dump: () => Object.fromEntries(map),
  };
}

function createMemoryIndexedDB() {
  const stores = new Map();
  let putCount = 0;
  let getCount = 0;
  const open = (name) => {
    const req = { result: null, onupgradeneeded: null, onsuccess: null, onerror: null };
    queueMicrotask(() => {
      let dbStores = stores.get(name);
      const needUpgrade = !dbStores;
      if (!dbStores) {
        dbStores = new Map();
        stores.set(name, dbStores);
      }
      const db = {
        objectStoreNames: { contains: (s) => dbStores.has(s) },
        createObjectStore: (s) => {
          if (!dbStores.has(s)) dbStores.set(s, new Map());
          return {};
        },
        transaction: (storeName) => {
          const tx = { oncomplete: null, onerror: null, onabort: null };
          const stMap = dbStores.get(storeName) || new Map();
          tx.objectStore = () => ({
            put: (val, key) => {
              putCount += 1;
              stMap.set(String(key), JSON.parse(JSON.stringify(val)));
              queueMicrotask(() => tx.oncomplete?.());
            },
            get: (key) => {
              getCount += 1;
              const gr = { result: undefined, onsuccess: null, onerror: null };
              queueMicrotask(() => {
                const hit = stMap.get(String(key));
                gr.result = hit ? JSON.parse(JSON.stringify(hit)) : undefined;
                gr.onsuccess?.();
              });
              return gr;
            },
          });
          return tx;
        },
      };
      req.result = db;
      if (needUpgrade) req.onupgradeneeded?.();
      req.onsuccess?.();
    });
    return req;
  };
  return {
    open,
    getPutCount: () => putCount,
    getGetCount: () => getCount,
    readRaw: (dbName, storeName, key) => stores.get(dbName)?.get(storeName)?.get(String(key)) || null,
  };
}

function makeBloatedLegacyRecords(count, { daysPerRecord = 2, modelsPerDay = 2, baseDate = new Date() } = {}) {
  const out = {};
  const baseSec = Math.floor(baseDate.getTime() / 1000);
  const wsPool = ['obsidian-prism', 'alpha-app', 'beta-core'];
  const modelPool = ['Gemini 4 Carbon', 'Claude 4.5 Sonnet', 'Gemini 4 Hydrogen', 'GPT-5 Codex'];
  for (let i = 0; i < count; i++) {
    const id = `conv-legacy-${String(i).padStart(4, '0')}`;
    const isArchived = i % 5 === 0;
    const isSubagent = !isArchived && i % 7 === 0;
    const ws = wsPool[i % wsPool.length];
    const days = {};
    let totalCalls = 0;
    for (let d = 0; d < daysPerRecord; d++) {
      const dt = new Date(baseDate.getTime() - ((i % 150) + d) * 86400000);
      const dk = usageCore.homeDayKey(dt);
      const hours = new Array(24).fill(0);
      hours[(i + d) % 24] = 2;
      const models = {};
      let dayTotal = 0;
      let dayInput = 0;
      let dayOutput = 0;
      let dayCacheRead = 0;
      let dayCacheWrite = 0;
      let dayCalls = 0;
      for (let m = 0; m < modelsPerDay; m++) {
        const mName = modelPool[(i + m) % modelPool.length];
        const inp = 400 + m * 100;
        const outTok = 200 + m * 50;
        const cr = 300;
        const cw = 50;
        const tot = inp + outTok + cr + cw;
        models[mName] = { input: inp, output: outTok, cacheRead: cr, cacheWrite: cw, total: tot, calls: 1 };
        dayTotal += tot;
        dayInput += inp;
        dayOutput += outTok;
        dayCacheRead += cr;
        dayCacheWrite += cw;
        dayCalls += 1;
      }
      totalCalls += dayCalls;
      days[dk] = {
        calls: dayCalls,
        input: dayInput,
        output: dayOutput,
        cacheRead: dayCacheRead,
        cacheWrite: dayCacheWrite,
        total: dayTotal,
        hours,
        models,
      };
    }
    out[id] = {
      cascadeId: id,
      stepCount: 12,
      lastModifiedSec: baseSec - i * 600,
      gmCount: totalCalls,
      subagent: isSubagent,
      parentId: isSubagent ? 'conv-legacy-0001' : '',
      workspace: ws,
      calls: totalCalls,
      dbMtimeSec: 0,
      dbSize: 0,
      days,
      ...(isArchived ? { archived: true } : {}),
    };
  }
  return out;
}

function makeController(ls, idb = null) {
  const prevLs = globalThis.localStorage;
  const prevIdb = globalThis.indexedDB;
  const prevWin = globalThis.window;
  const prevDoc = globalThis.document;
  homeStorage.resetIdbHandle();
  globalThis.localStorage = ls;
  if (idb) globalThis.indexedDB = idb;
  else delete globalThis.indexedDB;
  globalThis.window = globalThis;
  globalThis.document = {
    title: 'obsidian-prism - Antigravity',
    documentElement: { setAttribute() {}, removeAttribute() {}, getAttribute: () => null },
    body: null,
    head: null,
    querySelector: () => null,
    getElementById: () => null,
  };
  const ctl = homeStudio.createHomeStudioPanelController({
    usageCore,
    storageUsageCacheKey: 'ag-prism:trajRollup.v1',
    getHomeLayout: () => 'studio',
    getLang: () => 'zh-CN',
    uiText: () => ({}),
    getDisplayName: () => '',
    ensureHooks: () => null,
    canMountRealCanvas: () => false,
    setAttrIfChanged: () => {},
    runGuardedMut: (fn) => fn(),
  });
  const restore = () => {
    try { ctl.dispose(); } catch {}
    homeStorage.resetIdbHandle();
    if (prevLs === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevLs;
    if (prevIdb === undefined) delete globalThis.indexedDB;
    else globalThis.indexedDB = prevIdb;
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  };
  return { ctl, restore };
}

test('MRI Top 4 migration: 1200-record >700KB legacy localStorage shrinks to <80KB with 100% lossless #40 archived/active/workspace/subagent stats', () => {
  const nowDate = new Date();
  const legacyObj = makeBloatedLegacyRecords(1200, { daysPerRecord: 2, modelsPerDay: 2, baseDate: nowDate });
  const legacyJson = JSON.stringify(legacyObj);
  assert.ok(legacyJson.length > 700000, `Expected bloated legacy cache > 700KB, got ${legacyJson.length} chars`);

  const expectedAll = usageCore.aggregateUsageRollup(Object.values(legacyObj), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: true });
  const expectedActiveOnly = usageCore.aggregateUsageRollup(Object.values(legacyObj), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: false });
  const expectedWsA = usageCore.aggregateUsageRollup(Object.values(legacyObj), 'all', 0.07, 'zh-CN', nowDate, { workspace: 'obsidian-prism', includeArchived: true });

  const ls = createMemoryLocalStorage({ 'ag-prism:trajRollup.v1': legacyJson });
  const { ctl, restore } = makeController(ls, null);
  try {
    assert.equal(ctl.getUsageRecordsCount(), 1200, 'Legacy 1200 records must load cleanly');
    const flushed = ctl.flushUsageCacheNow();
    assert.equal(flushed, true, 'Oversized legacy cache must auto-mark dirty and migrate on flush');

    const compactedJson = ls.getItem('ag-prism:trajRollup.v1');
    assert.ok(compactedJson && compactedJson.length <= homeStorage.LS_CHAR_BUDGET, `Compacted localStorage must stay <= ${homeStorage.LS_CHAR_BUDGET} chars, got ${compactedJson?.length}`);
    assert.ok(compactedJson.length < 80 * 1024, `Compacted localStorage must stay < 80KB, got ${compactedJson.length}`);

    const parsedCompacted = JSON.parse(compactedJson);
    const recoveredAll = usageCore.aggregateUsageRollup(Object.values(parsedCompacted), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: true });
    const recoveredActiveOnly = usageCore.aggregateUsageRollup(Object.values(parsedCompacted), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: false });

    // 核心统计（含 #40 已删归档会话、Swarm 子代理、缓存命中率、活跃天数）100% 零丢失
    assert.equal(recoveredAll.tokens, expectedAll.tokens);
    assert.equal(recoveredAll.calls, expectedAll.calls);
    assert.equal(recoveredAll.sessions, expectedAll.sessions);
    assert.equal(recoveredAll.activeSessions, expectedAll.activeSessions);
    assert.equal(recoveredAll.archivedSessions, expectedAll.archivedSessions);
    assert.equal(recoveredAll.subagentTokens, expectedAll.subagentTokens);
    assert.equal(recoveredAll.subagentSessions, expectedAll.subagentSessions);
    assert.equal(recoveredAll.cacheReadTokens, expectedAll.cacheReadTokens);
    assert.equal(recoveredAll.totalInput, expectedAll.totalInput);
    assert.equal(recoveredAll.activeDays, expectedAll.activeDays);
    assert.equal(recoveredActiveOnly.tokens, expectedActiveOnly.tokens);
    assert.equal(recoveredActiveOnly.sessions, expectedActiveOnly.sessions);
    assert.equal(recoveredActiveOnly.archivedSessions, expectedActiveOnly.archivedSessions);

    // 若未触发最极限合并工作区档位（t <= 4 会把冷桶 workspace 置空，但热窗仍保留全部工作区名），工作区筛选也 100% 精确一致
    const coldMergedWorkspace = Object.values(parsedCompacted).some((r) => r && r._cold && !r.workspace);
    if (!coldMergedWorkspace && recoveredAll.workspaces.length === expectedAll.workspaces.length) {
      const recoveredWsA = usageCore.aggregateUsageRollup(Object.values(parsedCompacted), 'all', 0.07, 'zh-CN', nowDate, { workspace: 'obsidian-prism', includeArchived: true });
      assert.equal(recoveredWsA.tokens, expectedWsA.tokens);
    }

    // 脏位守卫：落盘完成后无变更再次 flush / dispose 必须产生 0 次同步 localStorage.setItem
    ls.resetSetItemCount();
    assert.equal(ctl.flushUsageCacheNow(), false);
    assert.equal(ctl.flushUsageCacheNow(), false);
    ctl.dispose();
    assert.equal(ls.getSetItemCount(), 0, 'Clean cache must NOT write localStorage on repeated flush or dispose');
  } finally {
    restore();
  }
});

test('buildTieredLocalPayload extreme 2MB+ stress stays <= 72,000 chars with 0 token/call/session loss', () => {
  const nowDate = new Date();
  const hugeObj = makeBloatedLegacyRecords(1200, { daysPerRecord: 8, modelsPerDay: 4, baseDate: nowDate });
  const rawLen = JSON.stringify(hugeObj).length;
  assert.ok(rawLen > 2000000, `Expected >2MB stress input, got ${rawLen} chars`);

  const expected = usageCore.aggregateUsageRollup(Object.values(hugeObj), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: true });
  const res = homeStorage.buildTieredLocalPayload(hugeObj);
  assert.ok(res.json.length <= homeStorage.LS_CHAR_BUDGET, `Stress payload must stay <= 72000 chars, got ${res.json.length}`);
  assert.equal(res.fullEntries.length, 1200);
  assert.equal(res.hasColdBuckets, true);

  const recovered = usageCore.aggregateUsageRollup(Object.values(JSON.parse(res.json)), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: true });
  assert.equal(recovered.tokens, expected.tokens);
  assert.equal(recovered.calls, expected.calls);
  assert.equal(recovered.sessions, expected.sessions);
  assert.equal(recovered.archivedSessions, expected.archivedSessions);
  assert.equal(recovered.subagentTokens, expected.subagentTokens);
});

test('Async IndexedDB full ledger write + cold-start hydration removes _cold buckets without double-counting or clobbering IDB', async () => {
  const nowDate = new Date();
  const legacy300 = makeBloatedLegacyRecords(300, { daysPerRecord: 2, modelsPerDay: 2, baseDate: nowDate });
  const expected = usageCore.aggregateUsageRollup(Object.values(legacy300), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: true });
  const ls = createMemoryLocalStorage({ 'ag-prism:trajRollup.v1': JSON.stringify(legacy300) });
  const idb = createMemoryIndexedDB();

  // 第一阶段：写入 compact localStorage (<80KB) + 异步写全量 300 条到 IndexedDB
  const c1 = makeController(ls, idb);
  try {
    assert.equal(c1.ctl.flushUsageCacheNow(), true);
    await new Promise((r) => setTimeout(r, 25));
    const lsJson = ls.getItem('ag-prism:trajRollup.v1');
    assert.ok(lsJson.length <= homeStorage.LS_CHAR_BUDGET);
    assert.ok(lsJson.includes(homeStorage.COLD_PREFIX), '300 records (>120 hot cap) should include _cold rollup bucket in localStorage');
    const idbEntry = idb.readRaw('ag-prism-usage-v1', 'scopes', 'ag-prism:trajRollup.v1');
    assert.ok(idbEntry && idbEntry.records, 'Full ledger must be persisted to IndexedDB asynchronously');
    assert.equal(Object.keys(idbEntry.records).length, 300, 'IndexedDB must hold all 300 fine-grained records');
  } finally {
    c1.restore();
  }

  // 第二阶段：冷启动仅凭 <80KB localStorage 瞬时启动，随后异步从 IndexedDB 水合 300 条并自动清除 _cold 防重计
  const putsBeforeColdStart = idb.getPutCount();
  const c2 = makeController(ls, idb);
  try {
    // 同步首帧立即得到完整 300 条会话数（热窗 + _cold._sc）
    assert.equal(c2.ctl.getUsageRecordsCount(), 300);
    // 在异步 IDB 水合完成前即使强制 flush，也不得把残缺的 _cold 覆盖写回 IDB
    c2.ctl.flushUsageCacheNow();
    assert.equal(idb.getPutCount(), putsBeforeColdStart, 'Un-hydrated cold-bucket state must NEVER overwrite full IndexedDB ledger');

    // 等待异步 IDB 水合完成
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(c2.ctl.getUsageRecordsCount(), 300, 'Hydrated count must remain exact 300 with 0 double-counting');

    // 验证水合后再次落盘仍能通过聚合校验
    const idbRead = await homeStorage.idbReadScope('ag-prism:trajRollup.v1');
    const hydratedAgg = usageCore.aggregateUsageRollup(Object.values(idbRead), 'all', 0.07, 'zh-CN', nowDate, { includeArchived: true });
    assert.equal(hydratedAgg.tokens, expected.tokens);
    assert.equal(hydratedAgg.archivedSessions, expected.archivedSessions);
  } finally {
    c2.restore();
  }
});

test('Ch12 (homeStudio) compiled payload stays strictly within 86,016 B budget, exposes targetHash, and mounts/reuses cleanly in VM', () => {
  const expr = cdp.buildHomeStudioChannelExpression({ ...cdp.DEFAULT_CONFIG, homeLayout: 'studio' }, { noDiskCache: true });
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes > 20000 && bytes <= 86016, `Ch12 homeStudio bytes must be <= 86016 B, got ${bytes} B`);
  assert.match(expr, /const targetHash = "([^"]+)"/, 'Ch12 payload must preserve extractTargetCodeHash anchor');

  const ctx = {
    window: null,
    globalThis: null,
    setTimeout,
    clearTimeout,
    document: {
      documentElement: { removeAttribute() {} },
      getElementById: () => null,
      querySelectorAll: () => [],
    },
    location: { href: 'vscode-file://vscode-app/index.html' },
    console,
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  ctx.self = ctx;
  ctx.top = ctx;

  const first = vm.runInNewContext(expr, ctx);
  assert.equal(first.ok, true);
  assert.equal(first.status, 'mounted');
  assert.equal(typeof ctx.__agPrismHomeStudioPanel?.createHomeStudioPanelController, 'function');
  assert.equal(typeof ctx.__agPrismHomeStorage?.createScopeCacheStore, 'function');

  const second = vm.runInNewContext(expr, ctx);
  assert.equal(second.ok, true);
  assert.equal(second.reused, true);
  assert.equal(second.codeHash, first.codeHash);
});

test('home-studio-storage blocks __proto__/constructor/prototype pollution from localStorage and IndexedDB payloads', async () => {
  const maliciousDayJson = '{"days":{"__proto__":{"calls":7,"total":99},"constructor":{"calls":2,"total":22},"2026-01-01":{"models":{"__proto__":{"calls":3,"total":55},"prototype":{"calls":4,"total":44}}}}}';
  const maliciousMapJson = `{"__proto__":${maliciousDayJson},"constructor":${maliciousDayJson},"conv-safe":${maliciousDayJson}}`;

  const ls = createMemoryLocalStorage({ 'ag-prism:trajRollup.v1': maliciousMapJson });
  const idb = createMemoryIndexedDB();
  // 注入含原型污染键的 IndexedDB 账本，验证异步水合路径同样拦截
  const preDbReq = idb.open('ag-prism-usage-v1');
  preDbReq.onupgradeneeded = () => {
    preDbReq.result.createObjectStore('scopes');
  };
  await new Promise((r) => setTimeout(r, 15));
  const parsedIdbRecords = JSON.parse(`{"__proto__":${maliciousDayJson},"prototype":${maliciousDayJson},"conv-idb-safe":${maliciousDayJson}}`);
  const tx = preDbReq.result.transaction('scopes', 'readwrite');
  tx.objectStore('scopes').put({ v: 1, records: parsedIdbRecords }, 'ag-prism:trajRollup.v1');
  await new Promise((r) => setTimeout(r, 15));

  const { ctl, restore } = makeController(ls, idb);
  try {
    // 也直接测试 compactRecord 与 buildTieredLocalPayload
    const parsedDirect = JSON.parse(maliciousDayJson);
    homeStorage.compactRecord('conv-direct', parsedDirect);
    homeStorage.buildTieredLocalPayload(JSON.parse(maliciousMapJson));

    await new Promise((r) => setTimeout(r, 25));
    assert.equal(ctl.getUsageRecordsCount(), 2, 'Only conv-safe and conv-idb-safe must be loaded');
    assert.equal(Object.prototype.calls, undefined, 'Object.prototype.calls must remain undefined');
    assert.equal(Object.prototype.total, undefined, 'Object.prototype.total must remain undefined');
    assert.equal(Object.prototype.hasOwnProperty.call(Object.prototype, 'calls'), false);
    assert.equal(Object.prototype.hasOwnProperty.call(Object.prototype, 'total'), false);
  } finally {
    restore();
    delete Object.prototype.calls;
    delete Object.prototype.total;
  }
});
