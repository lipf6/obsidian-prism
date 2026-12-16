// Obsidian Prism 遥测服务懒加载、闲置释放与 4MB LRU 磁盘缓存引擎（无原型 Mixin，供 TelemetrySubsystem 组合调用）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import {
  GUID_RE, RPC_ROUTE_STORAGE, USAGE_CACHE_MAX_BYTES, USAGE_CACHE_MAX_PER_SCOPE,
  USAGE_CACHE_MAX_SCOPES, USAGE_CACHE_MAX_TOTAL_RECORDS, resolveUsageCachePath, discoverActivePort,
} from './constants.mjs';
import { assertNotSymlinkSync, assertNotSymlinkAsync, writeFileAtomicSync, writeFileAtomicAsync } from './fs-atomic.mjs';
import { normalizeUsageScopeKey, resolveUsageScopeKey, sanitizeUsageRecord, hasRealUsageRecord } from './telemetry-scope.mjs';
import { hasAnyLocalConversationFile, resolveParentRefWorkspace } from './telemetry-rollup-helpers.mjs';

const require = createRequire(import.meta.url);
const ACTIVE_WINDOW_TELEMETRY_GRACE_MS = 300_000;
const LIVE_USAGE_COALESCE_MS = 3500;
const LIVE_USAGE_PENDING_CAP = 64;
let cachedUsageCore = null;

function loadUsageCore(tel) {
  if (tel?._usageCore && typeof tel._usageCore.analyzeTrajectoryForUsage === 'function') return tel._usageCore;
  if (tel?._rootDir) {
    try { return require(path.join(tel._rootDir, 'usage-core.js')); } catch {}
  }
  return (cachedUsageCore ||= require('../../usage-core.js'));
}

function toLiveEpochSec(v) {
  if (v === undefined || v === null || v === '') return 0;
  if (typeof v === 'number' || typeof v === 'bigint') {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.floor(n > 1e11 ? n / 1000 : n) : 0;
  }
  if (typeof v === 'string') {
    const ms = Date.parse(v);
    if (Number.isFinite(ms) && ms > 0) return Math.floor(ms / 1000);
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.floor(n > 1e11 ? n / 1000 : n) : 0;
  }
  if (typeof v === 'object' && v.seconds !== undefined) {
    const s = Number(v.seconds || 0);
    return Number.isFinite(s) && s > 0 ? Math.floor(s) : 0;
  }
  return 0;
}

function summarizeUsageDays(record) {
  let total = 0, calls = 0;
  const dayTotals = new Map();
  const days = record?.days;
  if (days && typeof days === 'object' && !Array.isArray(days)) {
    for (const dk of Object.keys(days)) {
      const d = days[dk];
      if (!d || typeof d !== 'object') continue;
      const dt = Number(d.total || d.tokens || 0) || 0;
      const dc = Number(d.calls || 0) || 0;
      if (dt > 0) dayTotals.set(dk, dt);
      total += dt;
      calls += dc;
    }
  }
  return { total, calls, dayTotals };
}

function buildLiveUsageSummary(raw, summary) {
  const steps = Array.isArray(raw?.trajectory?.steps) ? raw.trajectory.steps : [];
  const gms = Array.isArray(raw?.trajectory?.generatorMetadata) ? raw.trajectory.generatorMetadata : [];
  let firstStepSec = 0, lastStepSec = 0, lastGmSec = 0;
  for (let i = 0; i < steps.length; i += 1) {
    const sec = toLiveEpochSec(steps[i]?.metadata?.createdAt || steps[i]?.createdAt);
    if (sec > 0) { firstStepSec = sec; break; }
  }
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const m = steps[i]?.metadata;
    const sec = toLiveEpochSec(m?.completedAt || m?.createdAt || steps[i]?.createdAt);
    if (sec > 0) { lastStepSec = sec; break; }
  }
  for (let i = gms.length - 1; i >= 0; i -= 1) {
    const val = gms[i]?.metadata?.value || gms[i]?.chatModel;
    const sec = toLiveEpochSec(val?.chatStartMetadata?.createdAt);
    if (sec > 0) { lastGmSec = sec; break; }
  }
  const sumModSec = toLiveEpochSec(summary?.lastModifiedSec || summary?.lastModifiedTime || summary?.modifiedAt || summary?.updatedAt);
  const sumCreSec = toLiveEpochSec(summary?.createdSec || summary?.createdTime || summary?.createdAt);
  const stepCount = Math.max(0, Number(summary?.stepCount || 0), Number(raw?.numTotalSteps || 0), steps.length);
  const lastModifiedSec = Math.max(sumModSec, lastStepSec, lastGmSec) || Math.floor(Date.now() / 1000);
  const createdSec = firstStepSec || sumCreSec || toLiveEpochSec(raw?.trajectory?.metadata?.createdAt) || lastModifiedSec;
  const enrichedSummary = {
    ...(summary && typeof summary === 'object' ? summary : {}),
    stepCount,
    lastModifiedSec,
    lastModifiedTime: { seconds: lastModifiedSec },
    ...(createdSec > 0 ? { createdTime: { seconds: createdSec } } : {}),
  };
  return { enrichedSummary, stepCount, lastModifiedSec };
}

function resolveLiveSnapshotScope(tel, snap) {
  if (snap?.entry) {
    const entryScope = normalizeUsageScopeKey(tel.resolveEntryScopeKey?.(snap.entry) || snap.scopeKey || '');
    if (entryScope && entryScope !== 'local') return entryScope;
    return snap.entry._usageScopeVerified === true ? 'local' : '';
  }
  return normalizeUsageScopeKey(snap?.scopeKey || '') || 'local';
}

function applyLiveUsageSnapshot(tel, snap) {
  const id = String(snap?.conversationId || '').trim();
  if (!tel || !GUID_RE.test(id) || !snap?.raw || typeof snap.raw !== 'object' || snap.raw.unchanged === true) return false;
  const safeScope = resolveLiveSnapshotScope(tel, snap);
  if (!safeScope) return false;
  const usageCore = loadUsageCore(tel);
  if (typeof usageCore?.analyzeTrajectoryForUsage !== 'function') return false;
  const { enrichedSummary, stepCount, lastModifiedSec } = buildLiveUsageSummary(snap.raw, snap.summary);
  const rec = sanitizeUsageRecord(id, usageCore.analyzeTrajectoryForUsage(snap.raw, enrichedSummary, id));
  if (!hasRealUsageRecord(rec)) return false;
  const next = summarizeUsageDays(rec);
  if (!(next.total > 0)) return false;
  const lowId = id.toLowerCase();
  const scopeCache = getUsageDiskCacheScope(tel, safeScope, false);
  const existing = scopeCache.get(lowId) || null;
  const isForkSliced = Boolean(snap.raw?.trajectory?._forkSliced === true);
  if (!rec.workspace) {
    const refWs = existing?.record?.workspace || resolveParentRefWorkspace(snap.raw, lowId, null, scopeCache) || (rec.parentId ? scopeCache.get(rec.parentId.toLowerCase())?.record?.workspace : '');
    if (refWs) rec.workspace = refWs;
  }
  if (existing?.record) {
    if (!rec.parentId && existing.record.parentId && existing.record.parentId.toLowerCase() !== lowId) {
      rec.parentId = existing.record.parentId;
      if (existing.record.subagent) rec.subagent = true;
    }
    const prev = summarizeUsageDays(existing.record);
    if (prev.total > 0 && !(isForkSliced && !existing.forkSliced)) {
      if (next.total < prev.total) return false;
      let hasDayDelta = false;
      for (const [dk, dt] of next.dayTotals) {
        if (dt > (prev.dayTotals.get(dk) || 0)) { hasDayDelta = true; break; }
      }
      if (!(next.total > prev.total || hasDayDelta || next.calls > prev.calls)) return false;
    }
  }
  const finalSc = Math.max(stepCount, Number(rec.stepCount || 0), Number(existing?.stepCount || 0));
  const finalLm = Math.max(lastModifiedSec, Number(rec.lastModifiedSec || 0), Number(existing?.lastModifiedSec || 0));
  rec.stepCount = finalSc;
  rec.lastModifiedSec = finalLm;
  const wsResolved = Boolean(rec.workspace || existing?.wsResolved);
  putUsageDiskCache(tel, id, finalSc, finalLm, rec, safeScope, {
    ...(wsResolved ? { wsResolved: 1 } : {}),
    ...(isForkSliced ? { forkSliced: 1 } : {}),
  });
  return true;
}

export function enqueueLiveUsageSnapshot(tel, snap) {
  const id = String(snap?.conversationId || '').trim();
  if (!tel || !GUID_RE.test(id) || !snap?.raw || typeof snap.raw !== 'object' || snap.raw.unchanged === true) return false;
  const qScope = snap.entry ? `e:${snap.entry.pageId || '0'}` : (normalizeUsageScopeKey(snap.scopeKey || '') || 'local');
  const qKey = `${qScope}::${id.toLowerCase()}`;
  if (!(tel._liveUsagePending instanceof Map)) tel._liveUsagePending = new Map();
  tel._liveUsagePending.delete(qKey);
  tel._liveUsagePending.set(qKey, snap);
  while (tel._liveUsagePending.size > LIVE_USAGE_PENDING_CAP) {
    tel._liveUsagePending.delete(tel._liveUsagePending.keys().next().value);
  }
  if (!tel._liveUsageTimer) {
    const delayMs = Number.isFinite(tel._liveUsageCoalesceMs) && tel._liveUsageCoalesceMs >= 0 ? tel._liveUsageCoalesceMs : LIVE_USAGE_COALESCE_MS;
    tel._liveUsageTimer = setTimeout(() => {
      tel._liveUsageTimer = null;
      commitPendingLiveUsageSnapshots(tel);
    }, delayMs);
    tel._liveUsageTimer.unref?.();
  }
  return true;
}

export function commitPendingLiveUsageSnapshots(tel) {
  if (!tel) return 0;
  if (tel._liveUsageTimer) {
    clearTimeout(tel._liveUsageTimer);
    tel._liveUsageTimer = null;
  }
  if (!(tel._liveUsagePending instanceof Map) || tel._liveUsagePending.size === 0) return 0;
  const items = Array.from(tel._liveUsagePending.values());
  tel._liveUsagePending.clear();
  let applied = 0;
  for (const snap of items) {
    try { if (applyLiveUsageSnapshot(tel, snap)) applied += 1; } catch {}
  }
  return applied;
}

export function isTelemetryDisabled(tel, cfgOverride = null) {
  try {
    const cfg = cfgOverride || tel._getCdp?.()?.readConfig?.();
    return cfg?.telemetryModule === 'off';
  } catch {
    return false;
  }
}

function hasRecentlyVisitedOpenWindow(tel, now) {
  const sessions = tel._getSessions?.();
  if (!sessions || typeof sessions.values !== 'function') return false;
  for (const entry of sessions.values()) {
    if (!entry || entry.session?.closed) continue;
    const touchedAt = entry._lastTelemetryTouchAt || 0;
    if (touchedAt > 0 && now - touchedAt < ACTIVE_WINDOW_TELEMETRY_GRACE_MS) return true;
  }
  return false;
}

export function releaseIdleTelemetry(tel, force = false) {
  const hasAny = tel._entryStores.size || tel._lazyStore || tel._lazyUsage || tel._lazyLsClient || tel._backendSummariesCache || tel._scopedTrajCache?.size || tel._usageDiskCache || tel._liveUsagePending?.size;
  if (!hasAny) return false;
  if ((tel._telemetryInFlight || 0) > 0 || tel._lazyUsage?.syncing || tel._lazyUsage?.ledger?.diskWrites > 0 || tel._lazyUsage?.ledger?.diskSummaryPending || tel._lazyStore?.background?.active) {
    return false;
  }
  if (!force) {
    const now = Date.now();
    const idleMs = now - (tel._lastTelemetryActivityAt || 0);
    if (idleMs < 60000 || tel._usageCacheFlushPromise) return false;
    for (const [entry, slot] of [...tel._entryStores.entries()]) {
      const closed = Boolean(entry?.session?.closed);
      const lastUsedAt = slot?.lastUsedAt || entry?._lastTelemetryTouchAt || 0;
      if (closed || !lastUsedAt || now - lastUsedAt >= ACTIVE_WINDOW_TELEMETRY_GRACE_MS) disposeEntryMetrics(tel, entry);
    }
    if (tel._entryStores.size > 0 || hasRecentlyVisitedOpenWindow(tel, now)) return false;
  }
  for (const entry of [...tel._entryStores.keys()]) disposeEntryMetrics(tel, entry);
  const storeClient = tel._lazyStore?.client || null;
  const lsClient = tel._lazyLsClient && tel._lazyLsClient !== storeClient ? tel._lazyLsClient : null;
  const targets = [tel._lazyUsage, tel._lazyStore, lsClient];
  tel._lazyUsage = null;
  tel._lazyStore = null;
  tel._lazyLsClient = null;
  tel._backendSummariesCache = null;
  tel._backendSummariesAt = 0;
  tel._scopedTrajCache?.clear?.();
  tel._scopedTrajInFlight?.clear?.();
  flushUsageDiskCache(tel);
  // 无论内存缓存是否已为空，均再次确保飞行中异步刷盘代数失效并解除引用，杜绝释后晚到覆盖
  if (tel._usageCacheFlushPromise || tel._usageCacheTimer) {
    if (tel._usageCacheTimer) { clearTimeout(tel._usageCacheTimer); tel._usageCacheTimer = null; }
    invalidateInFlightUsageFlush(tel);
  }
  tel._usageDiskCache = null;
  for (const svc of targets) {
    if (!svc) continue;
    try {
      if (typeof svc.dispose === 'function') svc.dispose();
      else if (typeof svc.close === 'function') svc.close();
    } catch {}
  }
  return true;
}

export function resolveTelemetryDataDir(tel) {
  if (tel._telemetryDataDir) return tel._telemetryDataDir;
  const dir = path.join(os.homedir(), '.gemini', 'antigravity', 'sidecar_data', 'obsidian-prism', 'telemetry');
  try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); } catch {}
  return (tel._telemetryDataDir = dir);
}

export function syncClientCdpPort(tel, clientOrStore) {
  if (!clientOrStore) return null;
  const activePort = discoverActivePort(tel._overridePort, tel._portFile);
  if (activePort) {
    if (typeof clientOrStore.setCdpPort === 'function') clientOrStore.setCdpPort(activePort);
    else { clientOrStore.cdpPort = activePort; if (clientOrStore.client) clientOrStore.client.cdpPort = activePort; }
  }
  return activePort;
}

export async function ensureLazyDesktopUsage(tel) {
  if (tel._lazyUsage || !tel._lazyStore) return tel._lazyUsage;
  const { DesktopUsage } = await import(new URL('../../vendor/pulse-dashboard/sidecars/panel/usage.mjs', import.meta.url).href);
  tel._lazyUsage = new DesktopUsage(tel._lazyStore, { dataDir: resolveTelemetryDataDir(tel) });
  tel._lazyStore.onTrajectory = (scope, id, raw, options) =>
    typeof tel._lazyUsage.ingestLive === 'function' ? tel._lazyUsage.ingestLive(scope, id, raw, options) : tel._lazyUsage.ingest(scope, id, raw);
  tel._lazyStore.onBackgroundResult = (scope, id, jobDb, options) =>
    typeof tel._lazyUsage.ingestDisk === 'function' ? tel._lazyUsage.ingestDisk(scope, id, jobDb, options) : undefined;
  return tel._lazyUsage;
}

function createRendererHistory() {
  const records = new Map();
  return {
    load(scope, id) { return records.get(scope + '/' + id); },
    save(scope, id, metrics, { isCurrent }) {
      if (!isCurrent()) return null;
      const key = scope + '/' + id, record = { metrics, savedAt: new Date().toISOString() };
      records.delete(key); records.set(key, record);
      if (records.size > 32) records.delete(records.keys().next().value);
      return record;
    },
    clear() { records.clear(); },
  };
}

export function disposeEntryMetrics(tel, entry) {
  commitPendingLiveUsageSnapshots(tel);
  const slot = tel._entryStores.get(entry);
  if (!slot) return;
  tel._entryStores.delete(entry);
  return slot.storePromise.then(store => { store.history.clear(); store.dispose(); }, () => {});
}

async function ensureLazySharedMetricsStore(tel) {
  if (!tel._lazyStore) {
    const { MetricsStore } = await import('../../vendor/pulse-dashboard/sidecars/panel/store.mjs');
    const activePort = discoverActivePort(tel._overridePort, tel._portFile);
    tel._lazyStore ??= new MetricsStore({
      dataDir: resolveTelemetryDataDir(tel),
      rendererRpc: (m, b) => {
        const ctx = RPC_ROUTE_STORAGE.getStore();
        return tel.invokeRendererLsRpc(m, b, ctx && ctx.owner === tel ? { ...ctx, scopeKey: ctx.scopeKey || 'local' } : { scopeKey: 'local' });
      },
      quotaGuard: tel._quotaForceRefreshGuard,
      onLiveUsageSnapshot: ({ conversationId, raw, fresh, summary }) => {
        const ctx = RPC_ROUTE_STORAGE.getStore();
        const scopeKey = normalizeUsageScopeKey(ctx?.owner === tel ? ctx.scopeKey : '') || 'local';
        enqueueLiveUsageSnapshot(tel, { conversationId, raw, fresh, summary, scopeKey });
      },
      ...(activePort ? { cdpPort: activePort } : {}),
    });
  }
  return tel._lazyStore;
}

export async function ensureMetricsCollector(tel, entry = null) {
  const now = Date.now();
  tel._lastTelemetryActivityAt = now;
  if (entry) entry._lastTelemetryTouchAt = now;
  if (tel._customMetricsProvider) return tel._customMetricsProvider;
  const scopeKey = entry && tel.resolveEntryScopeKey(entry);
  const isolated = entry && (scopeKey !== 'local' || entry._usageScopeVerified !== true);
  let store, isolatedSlot = null;
  if (isolated) {
    const documentGeneration = entry.sidebarDocument;
    let slot = tel._entryStores.get(entry);
    if (slot?.documentGeneration !== documentGeneration || slot?.scopeKey !== scopeKey) {
      disposeEntryMetrics(tel, entry);
      const owns = () => tel._entryStores.get(entry) === slot && entry.sidebarDocument === documentGeneration && !entry.session.closed;
      const storePromise = import('../../vendor/pulse-dashboard/sidecars/panel/store.mjs').then(({ MetricsStore }) => {
        if (!owns()) throw new Error('renderer_document_replaced');
        const client = tel.createScopedRendererClient(entry, scopeKey, { strictEntry: true, metricsStore: true });
        return new MetricsStore(client, {
          owns, quotaScopeKey: scopeKey === 'local' ? 'unverified' : scopeKey,
          background: null, transcripts: null, history: createRendererHistory(),
          onLiveUsageSnapshot: ({ conversationId, raw, fresh, summary }) => enqueueLiveUsageSnapshot(tel, { conversationId, raw, fresh, summary, scopeKey, entry }),
        });
      });
      slot = { documentGeneration, scopeKey, storePromise, lastUsedAt: now };
      tel._entryStores.set(entry, slot);
    } else slot.lastUsedAt = now;
    isolatedSlot = slot;
    store = await slot.storePromise;
  } else {
    if (entry) disposeEntryMetrics(tel, entry);
    store = await ensureLazySharedMetricsStore(tel);
  }
  return async (input) => {
    const callNow = Date.now();
    tel._lastTelemetryActivityAt = callNow;
    if (entry) entry._lastTelemetryTouchAt = callNow;
    if (isolatedSlot) isolatedSlot.lastUsedAt = callNow;
    let isIsolatedCall = Boolean(isolated);
    let activeStore = store;
    const safeId = input?.conversationId && GUID_RE.test(input.conversationId) ? input.conversationId : null;
    if (isIsolatedCall && scopeKey === 'local' && entry && resolveUsageScopeKey({ entry }) === 'local') {
      const alreadyVerified = entry._usageScopeVerified === true;
      const verifiedByDisk = !alreadyVerified && Boolean(safeId) &&
        (await hasAnyLocalConversationFile([safeId], tel._localConversationHomeDir || os.homedir()));
      if (alreadyVerified || verifiedByDisk) {
        if (verifiedByDisk) entry._usageScopeVerified = true;
        isIsolatedCall = false;
        disposeEntryMetrics(tel, entry);
        activeStore = await ensureLazySharedMetricsStore(tel);
      }
    }
    if (!isIsolatedCall) syncClientCdpPort(tel, activeStore);
    const snapParams = {
      conversationId: safeId,
      force: Boolean(input?.force),
      freshContext: Boolean(input?.freshContext),
      quotaRefresh: Boolean(input?.quotaRefresh),
      selectLatest: input?.selectLatest === false ? false : true,
      includeConversations: input?.includeConversations !== false,
    };
    const base = !isIsolatedCall && entry
      ? await RPC_ROUTE_STORAGE.run({ owner: tel, preferredEntry: entry, scopeKey: 'local' }, () => activeStore.snapshot(snapParams))
      : await activeStore.snapshot(snapParams);
    if (isIsolatedCall && !activeStore.owned()) throw new Error('renderer_document_replaced');
    if (isIsolatedCall && scopeKey === 'local' && entry && entry._usageScopeVerified !== true && (base?.connection === 'live' || base?.connection === 'degraded') && resolveUsageScopeKey({ entry }) === 'local') {
      const ids = [safeId, ...(Array.isArray(base?.conversations) ? base.conversations.slice(0, 8).map((c) => c?.id) : [])];
      if (await hasAnyLocalConversationFile(ids, tel._localConversationHomeDir || os.homedir())) {
        entry._usageScopeVerified = true;
        disposeEntryMetrics(tel, entry);
        if (base?.connection === 'degraded') {
          const localMetrics = await ensureMetricsCollector(tel, entry).catch(() => null);
          if (localMetrics) {
            const upgraded = await localMetrics(input).catch(() => null);
            if (upgraded && upgraded.connection === 'live') return upgraded;
          }
        }
      }
    }
    let usageSnap = null;
    if (!isIsolatedCall && input?.includeUsage === true) {
      if (!tel._lazyUsage) {
        await ensureLazyDesktopUsage(tel).catch(() => null);
      }
      if (tel._lazyUsage) {
        if (input?.force) void tel._lazyUsage.sync(true);
        usageSnap = await tel._lazyUsage
          .snapshot({ groups: Array.isArray(base?.groups) ? base.groups : null })
          .catch(() => null);
      }
    }
    const transportMode = activeStore.client?.server?.mode === 'renderer-proxy' ? 'renderer-proxy' : '';
    const scopeTag = isIsolatedCall && scopeKey && scopeKey !== 'local' ? { scopeKey } : {};
    return { ...base, ...(transportMode ? { transport: transportMode } : {}), ...scopeTag, usage: usageSnap };
  };
}

export async function ensureLsClient(tel) {
  if (tel._lazyLsClient) {
    syncClientCdpPort(tel, tel._lazyLsClient);
    return tel._lazyLsClient;
  }
  if (tel._lazyStore && tel._lazyStore.client) {
    tel._lazyLsClient = tel._lazyStore.client;
    tel._lazyLsClient.setScopeResolver?.(() => tel.resolveActiveRpcScope());
    syncClientCdpPort(tel, tel._lazyLsClient);
    return tel._lazyLsClient;
  }
  const activePort = discoverActivePort(tel._overridePort, tel._portFile);
  const clientModUrl = new URL('../../vendor/pulse-dashboard/sidecars/panel/client.mjs', import.meta.url);
  const { AntigravityClient } = await import(clientModUrl.href);
  tel._lazyLsClient = new AntigravityClient({
    rendererRpc: (m, b) => tel.invokeRendererLsRpc(m, b),
    scopeResolver: () => tel.resolveActiveRpcScope(),
    quotaGuard: tel._quotaForceRefreshGuard,
    ...(activePort ? { cdpPort: activePort } : {}),
  });
  return tel._lazyLsClient;
}

export function resolveActiveUsageCachePath(tel) {
  if (typeof tel._usageCacheFile === 'string' && tel._usageCacheFile.trim()) {
    return path.resolve(tel._usageCacheFile.trim());
  }
  return resolveUsageCachePath(tel._usageCachePathOpt);
}

export function loadUsageDiskCache(tel) {
  if (tel._usageDiskCache instanceof Map) return tel._usageDiskCache;
  const scopesMap = new Map(), cacheFile = resolveActiveUsageCachePath(tel);
  let healedAny = false;
  const parseScopeEntries = (obj) => {
    const m = new Map();
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return m;
    for (const [k, v] of Object.entries(obj)) {
      if (m.size >= USAGE_CACHE_MAX_PER_SCOPE) break;
      const sc = Number(v?.stepCount || 0), lm = Number(v?.lastModifiedSec || 0);
      const dbMtimeSec = Number(v?.dbMtimeSec || 0), dbSize = Number(v?.dbSize || 0);
      if (GUID_RE.test(k) && v?.record?.days && lm > 0 && (sc > 0 || (dbMtimeSec > 0 && dbSize > 0) || hasRealUsageRecord(v.record))) {
        const clean = sanitizeUsageRecord(k, v.record);
        if (clean !== v.record) healedAny = true;
        m.set(k.toLowerCase(), {
          stepCount: Math.max(0, sc), lastModifiedSec: lm,
          ...(dbMtimeSec > 0 ? { dbMtimeSec } : {}), ...(dbSize > 0 ? { dbSize } : {}),
          ...(v.wsResolved ? { wsResolved: 1 } : {}), ...(v.forkSliced ? { forkSliced: 1 } : {}), record: clean,
        });
      }
    }
    return m;
  };
  try {
    const dir = path.dirname(cacheFile);
    if (fs.existsSync(cacheFile)) {
      const dirStat = fs.lstatSync(dir), lst = fs.lstatSync(cacheFile);
      if (!dirStat.isSymbolicLink() && dirStat.isDirectory() && !lst.isSymbolicLink() && lst.isFile() && lst.size > 0 && lst.size <= USAGE_CACHE_MAX_BYTES) {
        const raw = JSON.parse(fs.readFileSync(cacheFile, 'utf8'));
        if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
          if (raw.version === 2 && raw.scopes && typeof raw.scopes === 'object' && !Array.isArray(raw.scopes)) {
            for (const [rawScope, bucketObj] of Object.entries(raw.scopes)) {
              if (scopesMap.size >= USAGE_CACHE_MAX_SCOPES) break;
              const sc = normalizeUsageScopeKey(rawScope);
              if (!sc) continue;
              const parsedBucket = parseScopeEntries(bucketObj);
              if (parsedBucket.size > 0) scopesMap.set(sc, parsedBucket);
            }
          } else {
            const localBucket = parseScopeEntries(raw);
            if (localBucket.size > 0) scopesMap.set('local', localBucket);
          }
        }
      }
    }
  } catch {}
  tel._usageDiskCache = scopesMap;
  if (healedAny) {
    tel._usageCacheDirty = true;
    if (!tel._usageCacheTimer) {
      tel._usageCacheTimer = setTimeout(() => { tel._usageCacheTimer = null; void flushUsageDiskCacheAsync(tel); }, 1500);
      tel._usageCacheTimer.unref?.();
    }
  }
  return scopesMap;
}

export function getUsageDiskCacheScope(tel, scopeKey = 'local', create = false) {
  const safeScope = normalizeUsageScopeKey(scopeKey) || 'local';
  const scopesMap = loadUsageDiskCache(tel);
  let bucket = scopesMap.get(safeScope);
  if (!bucket && create) {
    bucket = new Map();
    scopesMap.set(safeScope, bucket);
    while (scopesMap.size > USAGE_CACHE_MAX_SCOPES) {
      const oldestKey = scopesMap.keys().next().value;
      if (oldestKey === safeScope) break;
      scopesMap.delete(oldestKey);
    }
  }
  return bucket || new Map();
}

function computeUsageRecordDigest(rec) {
  if (!rec || typeof rec !== 'object') return '';
  let dayCount = 0, totalTok = 0, totalCalls = 0;
  const days = rec.days;
  if (days && typeof days === 'object' && !Array.isArray(days)) {
    for (const k in days) {
      if (!Object.prototype.hasOwnProperty.call(days, k)) continue;
      const d = days[k];
      dayCount += 1;
      if (d && typeof d === 'object') {
        totalTok += Number(d.total || d.tokens || 0) || 0;
        totalCalls += Number(d.calls || 0) || 0;
      }
    }
  }
  return `${rec.cascadeId || ''}|${rec.stepCount || 0}|${rec.lastModifiedSec || 0}|${rec.dbMtimeSec || 0}|${rec.dbSize || 0}|${rec.calls || 0}|${rec.subagent ? 1 : 0}|${rec.parentId || ''}|${rec.title || ''}|${rec.workspace || ''}|${dayCount}:${totalTok}:${totalCalls}`;
}

function isPlainValueEqual(a, b, depth = 0) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return Number.isNaN(a) && Number.isNaN(b);
  if (depth > 12) return false;
  const isArrA = Array.isArray(a);
  if (isArrA !== Array.isArray(b)) return false;
  if (isArrA) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) if (!isPlainValueEqual(a[i], b[i], depth + 1)) return false;
    return true;
  }
  let countA = 0, countB = 0;
  for (const k in a) {
    if (!Object.prototype.hasOwnProperty.call(a, k) || a[k] === undefined) continue;
    countA += 1;
    if (!Object.prototype.hasOwnProperty.call(b, k) || b[k] === undefined || !isPlainValueEqual(a[k], b[k], depth + 1)) return false;
  }
  for (const k in b) if (Object.prototype.hasOwnProperty.call(b, k) && b[k] !== undefined) countB += 1;
  return countA === countB;
}

function isUsageCacheEntryEqual(a, b) {
  if (a === b) return true;
  if (!a || !b) return false;
  if ((a.stepCount || 0) !== (b.stepCount || 0) || (a.lastModifiedSec || 0) !== (b.lastModifiedSec || 0) || (a.dbMtimeSec || 0) !== (b.dbMtimeSec || 0) || (a.dbSize || 0) !== (b.dbSize || 0) || Boolean(a.wsResolved) !== Boolean(b.wsResolved) || Boolean(a.forkSliced) !== Boolean(b.forkSliced)) return false;
  if (a.record === b.record) return true;
  if (!a.record || !b.record || typeof a.record !== 'object' || typeof b.record !== 'object') return false;
  if (computeUsageRecordDigest(a.record) !== computeUsageRecordDigest(b.record)) return false;
  return isPlainValueEqual(a.record, b.record, 0);
}

export function putUsageDiskCache(tel, id, stepCount, lastModifiedSec, record, scopeKey = 'local', diskMeta = null) {
  if (!id || !GUID_RE.test(id) || !record?.days) return;
  const cleanRec = sanitizeUsageRecord(id, record);
  const sc = Math.max(0, Number(stepCount || cleanRec.stepCount || 0));
  const lm = Math.max(0, Number(lastModifiedSec || cleanRec.lastModifiedSec || 0));
  const dbMtimeSec = Math.max(0, Number(diskMeta?.dbMtimeSec || cleanRec.dbMtimeSec || 0));
  const dbSize = Math.max(0, Number(diskMeta?.dbSize || cleanRec.dbSize || 0));
  if (lm <= 0) return;
  const safeScope = normalizeUsageScopeKey(scopeKey) || 'local';
  const key = id.toLowerCase();
  const existing = getUsageDiskCacheScope(tel, safeScope, false).get(key);
  if (sc <= 0 && !(dbMtimeSec > 0 && dbSize > 0) && !hasRealUsageRecord(cleanRec) && !(diskMeta?.forkSliced && existing)) return;
  const bucket = getUsageDiskCacheScope(tel, safeScope, true);
  const wsResolved = Boolean(diskMeta?.wsResolved || existing?.wsResolved);
  const forkSliced = Boolean(diskMeta?.forkSliced || existing?.forkSliced);
  if (existing && !(diskMeta?.forkSliced && !existing.forkSliced) && hasRealUsageRecord(existing.record) && !hasRealUsageRecord(cleanRec)) {
    const nextReal = {
      ...existing,
      ...(dbMtimeSec > 0 ? { dbMtimeSec } : {}), ...(dbSize > 0 ? { dbSize } : {}),
      ...(wsResolved ? { wsResolved: 1 } : {}), ...(forkSliced ? { forkSliced: 1 } : {}),
      record: sanitizeUsageRecord(id, existing.record),
    };
    if (!isUsageCacheEntryEqual(existing, nextReal)) { bucket.set(key, nextReal); tel._usageCacheDirty = true; }
    return;
  }
  const nextRecord = dbMtimeSec > 0 || dbSize > 0
    ? { ...cleanRec, ...(dbMtimeSec > 0 ? { dbMtimeSec } : {}), ...(dbSize > 0 ? { dbSize } : {}) }
    : cleanRec;
  const nextEntry = {
    stepCount: sc, lastModifiedSec: lm,
    ...(dbMtimeSec > 0 ? { dbMtimeSec } : existing?.dbMtimeSec > 0 ? { dbMtimeSec: existing.dbMtimeSec } : {}),
    ...(dbSize > 0 ? { dbSize } : existing?.dbSize > 0 ? { dbSize: existing.dbSize } : {}),
    ...(wsResolved ? { wsResolved: 1 } : {}), ...(forkSliced ? { forkSliced: 1 } : {}), record: nextRecord,
  };
  // 字段等值 dirty diff 守卫：无变化严禁设 _usageCacheDirty 与触发 fsync 写盘
  if (existing && isUsageCacheEntryEqual(existing, nextEntry)) return;
  bucket.set(key, nextEntry);
  tel._usageCacheDirty = true;
  if (!tel._usageCacheTimer) {
    tel._usageCacheTimer = setTimeout(() => { tel._usageCacheTimer = null; void flushUsageDiskCacheAsync(tel); }, 1500);
    tel._usageCacheTimer.unref?.();
  }
}

function isUsageCacheSubagentEntry(key, val) {
  const rec = val?.record;
  if (!rec || typeof rec !== 'object') return 0;
  const self = String(key || rec.cascadeId || '').trim().toLowerCase();
  const pid = String(rec.parentId || '').trim().toLowerCase();
  const rid = String(rec.rootId || rec.rootConversationId || '').trim().toLowerCase();
  if ((pid && pid === self) || (!pid && rid && rid === self)) return 0;
  if ((pid && pid !== self) || (rid && rid !== self)) return 1;
  return rec.subagent ? 1 : 0;
}

function compareUsageCacheEntryPriority(aKey, aVal, bKey, bVal) {
  const aSub = isUsageCacheSubagentEntry(aKey, aVal), bSub = isUsageCacheSubagentEntry(bKey, bVal);
  return aSub !== bSub ? aSub - bSub : (bVal?.lastModifiedSec || 0) - (aVal?.lastModifiedSec || 0);
}

function maxLastModifiedSec(entries) {
  let newest = 0;
  for (const [, v] of entries) { const lm = v?.lastModifiedSec || 0; if (lm > newest) newest = lm; }
  return newest;
}

export function buildUsageDiskCacheSerialized(tel) {
  const normalizedScopes = [];
  let totalCount = 0;
  for (const [rawScope, bucket] of tel._usageDiskCache.entries()) {
    const sc = normalizeUsageScopeKey(rawScope);
    if (!sc || !(bucket instanceof Map) || bucket.size === 0) continue;
    let entries = Array.from(bucket.entries());
    entries.sort((a, b) => compareUsageCacheEntryPriority(a[0], a[1], b[0], b[1]));
    if (entries.length > USAGE_CACHE_MAX_PER_SCOPE) {
      entries = entries.slice(0, USAGE_CACHE_MAX_PER_SCOPE);
      tel._usageDiskCache.set(sc, new Map(entries));
    }
    normalizedScopes.push({ scope: sc, entries, newestSec: maxLastModifiedSec(entries) });
    totalCount += entries.length;
  }
  normalizedScopes.sort((a, b) => b.newestSec - a.newestSec);
  if (normalizedScopes.length > USAGE_CACHE_MAX_SCOPES) normalizedScopes.length = USAGE_CACHE_MAX_SCOPES;
  if (totalCount > USAGE_CACHE_MAX_TOTAL_RECORDS) {
    const allItems = [];
    for (const s of normalizedScopes) for (const [k, v] of s.entries) allItems.push({ scope: s.scope, key: k, val: v });
    allItems.sort((a, b) => compareUsageCacheEntryPriority(a.key, a.val, b.key, b.val));
    const byScope = new Map();
    for (const it of allItems.slice(0, USAGE_CACHE_MAX_TOTAL_RECORDS)) {
      let arr = byScope.get(it.scope);
      if (!arr) byScope.set(it.scope, (arr = []));
      arr.push([it.key, it.val]);
    }
    normalizedScopes.length = 0;
    for (const [sc, entries] of byScope.entries()) normalizedScopes.push({ scope: sc, entries, newestSec: maxLastModifiedSec(entries) });
  }
  normalizedScopes.sort((a, b) => (b.newestSec || 0) - (a.newestSec || 0));
  const buildPayload = () => {
    const scopesObj = Object.create(null);
    for (const s of normalizedScopes) {
      if (!s.entries.length) continue;
      const bucketObj = Object.create(null);
      for (const [k, v] of s.entries) bucketObj[k] = v;
      scopesObj[s.scope] = bucketObj;
    }
    return JSON.stringify({ version: 2, scopes: scopesObj });
  };
  let serialized = buildPayload();
  while (Buffer.byteLength(serialized, 'utf8') > USAGE_CACHE_MAX_BYTES) {
    let trimmed = false;
    for (const s of normalizedScopes) {
      if (s.entries.length > 1) { s.entries = s.entries.slice(0, Math.max(1, Math.floor(s.entries.length * 0.8))); trimmed = true; }
    }
    if (!trimmed) {
      for (let i = normalizedScopes.length - 1; i >= 0; i--) {
        if (normalizedScopes[i].entries.length > 0) { normalizedScopes[i].entries.pop(); trimmed = true; break; }
      }
    }
    if (!trimmed) break;
    serialized = buildPayload();
  }
  return Buffer.byteLength(serialized, 'utf8') <= USAGE_CACHE_MAX_BYTES ? serialized : null;
}

function bumpUsageFlushGen(tel) {
  const next = Math.max(tel._usageCacheFlushGen || 0, tel._usageCacheFlushEpoch || 0) + 1;
  tel._usageCacheFlushGen = next;
  tel._usageCacheFlushEpoch = next;
  return next;
}

function invalidateInFlightUsageFlush(tel) {
  const gen = bumpUsageFlushGen(tel);
  if (tel._usageCacheFlushPromise) {
    if (!(tel._usageCacheRetiredPromises instanceof Set)) tel._usageCacheRetiredPromises = new Set();
    const stale = tel._usageCacheFlushPromise;
    tel._usageCacheRetiredPromises.add(stale);
    stale.finally(() => { tel._usageCacheRetiredPromises?.delete?.(stale); }).catch(() => {});
    tel._usageCacheFlushPromise = null;
  }
  return gen;
}

export function flushUsageDiskCache(tel) {
  commitPendingLiveUsageSnapshots(tel);
  if (tel._usageCacheTimer) { clearTimeout(tel._usageCacheTimer); tel._usageCacheTimer = null; }
  const hadInFlight = Boolean(tel._usageCacheFlushPromise);
  if (!tel._usageCacheDirty && !hadInFlight) return;
  // 先行递增 flushGen/epoch 并解绑飞行中异步刷盘，确保旧异步写在 rename/copyFile 前中止
  invalidateInFlightUsageFlush(tel);
  if (!(tel._usageDiskCache instanceof Map)) { tel._usageCacheDirty = false; return; }
  tel._usageCacheDirty = false;
  try {
    const cacheFile = resolveActiveUsageCachePath(tel), dir = path.dirname(cacheFile);
    assertNotSymlinkSync(cacheFile, 'usage cache file');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    assertNotSymlinkSync(dir, 'usage cache directory');
    const serialized = buildUsageDiskCacheSerialized(tel);
    if (serialized !== null) {
      if (tel._lastFlushedUsageJson === serialized && fs.existsSync(cacheFile)) return;
      writeFileAtomicSync(cacheFile, serialized, { mode: 0o600 });
      tel._lastFlushedUsageJson = serialized;
    }
  } catch { tel._usageCacheDirty = true; }
}

export function flushUsageDiskCacheAsync(tel) {
  commitPendingLiveUsageSnapshots(tel);
  if (tel._usageCacheTimer) { clearTimeout(tel._usageCacheTimer); tel._usageCacheTimer = null; }
  if (tel._usageCacheFlushPromise) return tel._usageCacheFlushPromise;
  if (!tel._usageCacheDirty || !(tel._usageDiskCache instanceof Map)) return Promise.resolve();
  tel._usageCacheDirty = false;
  const flushGen = bumpUsageFlushGen(tel);
  const isStale = () => flushGen !== tel._usageCacheFlushGen || flushGen !== tel._usageCacheFlushEpoch;
  const cacheFile = resolveActiveUsageCachePath(tel), dir = path.dirname(cacheFile);
  let serialized = null;
  try { serialized = buildUsageDiskCacheSerialized(tel); } catch { return Promise.resolve(); }
  if (serialized === null) return Promise.resolve();
  const task = (async () => {
    try {
      await assertNotSymlinkAsync(cacheFile, 'usage cache file');
      if (isStale()) return;
      await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
      await assertNotSymlinkAsync(dir, 'usage cache directory');
      if (isStale()) return;
      if (tel._lastFlushedUsageJson === serialized) {
        try { await fs.promises.access(cacheFile); return; } catch {}
      }
      if (isStale()) return;
      const wrote = await writeFileAtomicAsync(cacheFile, serialized, { mode: 0o600, shouldAbort: isStale });
      if (wrote) {
        if (!isStale()) {
          tel._lastFlushedUsageJson = serialized;
        } else if (typeof tel._lastFlushedUsageJson === 'string' && tel._lastFlushedUsageJson && tel._lastFlushedUsageJson !== serialized) {
          // 极端 libuv 线程池竞态兜底：若旧 rename 已派发并在同步写之后完成，立即写回最新已确认快照
          const latestGen = tel._usageCacheFlushGen, latestJson = tel._lastFlushedUsageJson;
          await writeFileAtomicAsync(cacheFile, latestJson, {
            mode: 0o600,
            shouldAbort: () => latestGen !== tel._usageCacheFlushGen || latestGen !== tel._usageCacheFlushEpoch,
          });
        }
      }
    } catch {
    } finally {
      if (tel._usageCacheFlushPromise === task) tel._usageCacheFlushPromise = null;
      if (!tel._usageCacheFlushPromise && tel._usageCacheDirty && tel._usageDiskCache instanceof Map) void flushUsageDiskCacheAsync(tel);
    }
  })();
  tel._usageCacheFlushPromise = task;
  return task;
}
