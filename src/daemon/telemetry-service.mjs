// Obsidian Prism 遥测账本汇总引擎（UsageService：轨迹摘要、子代理发现与批量增量 Rollup，无原型 Mixin，供 TelemetrySubsystem 调用）
import path from 'node:path';
import { createRequire } from 'node:module';
import { discoverLocalConversations } from '../../vendor/pulse-dashboard/sidecars/panel/local-conversations.mjs';
import { isEphemeralFork, resolveForkBase, sliceOwnGeneratorMetadata } from '../../vendor/pulse-dashboard/sidecars/panel/ephemeral-fork.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import { GUID_RE, RPC_ROUTE_STORAGE, LOCAL_COLD_WAKEUP_CAP } from './constants.mjs';
import {
  normalizeUsageScopeKey,
  resolveUsageScopeKey,
  sanitizeUsageRecord,
  hasRealUsageRecord,
  createScopedRendererClient,
  HEAVY_TRAJECTORY_DB_BYTES,
  isHeavyTrajectory,
  markHeavyTrajectory,
} from './telemetry-scope.mjs';
import { getUsageDiskCacheScope, putUsageDiskCache } from './telemetry-cache.mjs';
import {
  hasAnyLocalConversationFile,
  getDiscoveredSubagents,
  recordDiscoveredSubagents,
  rememberDiscoveredSubagentList,
  isSessionBootOrHeal,
  toSummarySec,
  extractSummaryWorkspaces,
  resolveParentRefWorkspace,
  applyRecordMeta,
  resolveHeavyTrajectoryRollupRecord,
  fetchFullGeneratorMetadata,
} from './telemetry-rollup-helpers.mjs';

export {
  hasAnyLocalConversationFile,
  getDiscoveredSubagents,
  recordDiscoveredSubagents,
  rememberDiscoveredSubagentList,
  fetchFullGeneratorMetadata,
};

const require = createRequire(import.meta.url);

export function discoverLocalAppConversations() {
  return discoverLocalConversations({ host: 'app' });
}

export async function fetchBackendTrajectorySummaries(tel, client, usageCore, force = false, ctx = null) {
  const now = Date.now();
  const entry = ctx?.entry || null;
  let scopeKey = resolveUsageScopeKey({ explicitScopeKey: ctx?.scopeKey, entry });
  const makeBucketKey = (sc) => (entry?.pageId ? `${sc}::${entry.pageId}` : sc);
  const initialBucketKey = makeBucketKey(scopeKey);
  if (!force && tel._backendSummariesCache instanceof Map) {
    const hit = tel._backendSummariesCache.get(initialBucketKey);
    if (hit && now - hit.at < 15000) {
      return hit.pack;
    }
  }
  const sessions = typeof tel?._getSessions === 'function' ? tel._getSessions() : null;
  let hasActiveBootOrHealSession = isSessionBootOrHeal(entry, now);
  if (!hasActiveBootOrHealSession && sessions && typeof sessions.values === 'function') {
    for (const s of sessions.values()) {
      if (isSessionBootOrHeal(s, now)) {
        hasActiveBootOrHealSession = true;
        break;
      }
    }
  }
  if (!force && (ctx?.deferColdStart === true || hasActiveBootOrHealSession)) {
    if (tel._backendSummariesCache instanceof Map) {
      const staleHit = tel._backendSummariesCache.get(initialBucketKey);
      if (staleHit && now - staleHit.at < 120000) {
        return staleHit.pack;
      }
    }
    return { list: [], byId: new Map(), rawMap: {}, deferred: true };
  }
  try {
    const listBody = client?.server?.mode === 'renderer-proxy' ? { maxEntries: 4096 } : {};
    const raw = await client.call('GetAllCascadeTrajectories', listBody);
    const mapOrList = raw?.trajectorySummaries || {};
    const entries = Array.isArray(mapOrList)
      ? mapOrList.map((sum) => [sum?.cascadeId || sum?.id || '', sum])
      : Object.entries(mapOrList);
    const list = [];
    const byId = new Map();
    const forkParentCandidates = [];
    for (const [rawId, sum] of entries) {
      const id = String(rawId || sum?.cascadeId || sum?.id || '').trim();
      if (!GUID_RE.test(id) || !sum || typeof sum !== 'object') continue;
      const meta = sum.trajectoryMetadata && typeof sum.trajectoryMetadata === 'object' ? sum.trajectoryMetadata : {};
      const isFork = isEphemeralFork(sum);
      const rawParentId = isFork
        ? ''
        : String(
            sum.parentConversationId ||
              meta.parentConversationId ||
              sum.parentId ||
              sum.parentCascadeId ||
              sum.parentTrajectoryId ||
              meta.parentCascadeId ||
              meta.parentTrajectoryId ||
              ''
          ).trim();
      const lowId = id.toLowerCase();
      const parentId = rawParentId && rawParentId.toLowerCase() !== lowId ? rawParentId : '';
      const rawRootId = isFork
        ? ''
        : String(
            sum.rootConversationId || meta.rootConversationId || sum.rootId || sum.rootCascadeId || meta.rootCascadeId || ''
          ).trim();
      const rootId = rawRootId && rawRootId.toLowerCase() !== lowId ? rawRootId : '';
      const selfPoisonSum = Boolean(
        (rawParentId && rawParentId.toLowerCase() === lowId) ||
          (!parentId && rawRootId && rawRootId.toLowerCase() === lowId)
      );
      const subagent = isFork
        ? false
        : Boolean(
            (typeof usageCore?.isSubagentSummary === 'function' && usageCore.isSubagentSummary(sum, id)) ||
              parentId ||
              rootId ||
              Number(meta.nestingDepth || sum.nestingDepth || 0) > 0 ||
              (!selfPoisonSum && sum.subagent === true) ||
              sum.isSubagent === true ||
              meta.isSubagent === true ||
              sum.subagentName ||
              meta.subagentName ||
              sum.swarmId ||
              meta.swarmId
          );
      const rawStepCount = Math.max(0, Number(sum.stepCount ?? sum.numTotalSteps ?? 0) || 0);
      const forkBase = isFork
        ? resolveForkBase(
            {
              ...sum,
              trajectoryType: sum.trajectoryType ?? meta.trajectoryType,
              parentReferences: sum.parentReferences || meta.parentReferences,
            },
            id,
            rawStepCount
          )
        : 0;
      const stepCount = forkBase > 0 ? Math.max(0, rawStepCount - forkBase) : rawStepCount;
      const lastModifiedSec = toSummarySec(usageCore, sum.lastModifiedTime || sum.modifiedAt || sum.updatedAt);
      const createdSec = toSummarySec(usageCore, sum.createdTime || sum.createdAt) || lastModifiedSec;
      const { workspace, workspaces } = extractSummaryWorkspaces(sum);
      const item = {
        id,
        stepCount,
        lastModifiedSec,
        createdSec,
        subagent,
        ...(isFork ? { isFork: true, ...(forkBase > 0 ? { forkBase } : {}) } : {}),
        ...(parentId ? { parentId } : {}),
        ...(rootId ? { rootId } : {}),
        ...(workspace ? { workspace } : {}),
        ...(workspaces.length ? { workspaces } : {}),
        title: String(sum.summary || sum.title || '').slice(0, 140),
        status: String(sum.status || ''),
      };
      if (isFork && !workspace) {
        const refIds = [];
        const refs = Array.isArray(sum.parentReferences) ? sum.parentReferences : Array.isArray(meta.parentReferences) ? meta.parentReferences : [];
        for (const r of refs) {
          const pid = String(r?.conversationId || '').trim().toLowerCase();
          if (GUID_RE.test(pid) && pid !== lowId) refIds.push(pid);
        }
        const forkRid = String(sum.rootConversationId || meta.rootConversationId || '').trim().toLowerCase();
        if (GUID_RE.test(forkRid) && forkRid !== lowId && !refIds.includes(forkRid)) refIds.push(forkRid);
        if (refIds.length) forkParentCandidates.push({ item, refIds });
      }
      list.push(item);
      byId.set(lowId, item);
    }
    for (const { item, refIds } of forkParentCandidates) {
      if (item.workspace) continue;
      for (const pid of refIds) {
        const parentItem = byId.get(pid);
        if (parentItem?.workspace) {
          item.workspace = parentItem.workspace;
          if (!item.workspaces?.length && parentItem.workspaces?.length) item.workspaces = [...parentItem.workspaces];
          break;
        }
      }
    }

    if (scopeKey === 'local') {
      const inferredScope = resolveUsageScopeKey({
        explicitScopeKey: raw?._scopeHint || entry?.detectedScopeKey || '',
        entry,
        summaries: list,
      });
      if (inferredScope && inferredScope !== 'local') {
        scopeKey = inferredScope;
        if (entry && typeof entry === 'object') {
          entry.detectedScopeKey = scopeKey;
          entry._usageScopeVerified = true;
        }
      } else if (entry && typeof entry === 'object') {
        const hasExplicitLocalHint = normalizeUsageScopeKey(raw?._scopeHint || '') === 'local';
        const hasLocalFileWs = list.some(
          (it) =>
            Array.isArray(it.workspaces) &&
            it.workspaces.some((u) => /^file:\/\//i.test(String(u || '')) || /^[a-z]:[\\/]/i.test(String(u || '')))
        );
        if (hasExplicitLocalHint || hasLocalFileWs) {
          entry._usageScopeVerified = true;
        } else if (client?.server?.mode === 'renderer-proxy' && list.length > 0 && entry._usageScopeVerified !== true) {
          // Workspace-less ("Outside of Project") local windows have no file:// URIs and strip data-ag-prism-scope;
          // prove locality via targeted lstat of up to 16 UUIDs without enumerating local directories.
          try {
            const candidateIds = list.slice(0, 16).map((it) => it.id);
            if (await hasAnyLocalConversationFile(candidateIds, tel._localConversationHomeDir || undefined)) {
              entry._usageScopeVerified = true;
            }
          } catch {}
        }
      }
    } else if (entry && typeof entry === 'object') {
      entry._usageScopeVerified = true;
    }

    if (client?.server?.mode === 'renderer-proxy') {
      const subMap = getDiscoveredSubagents(tel, scopeKey);
      const allowLocalDiskScan = scopeKey === 'local' && (!entry || entry._usageScopeVerified === true);
      if (allowLocalDiskScan) {
        try {
          const diskCache = getUsageDiskCacheScope(tel, scopeKey, false);
          const localRes = await tel.discoverLocalAppConversations();
          const coldCandidates = [];
          for (const localEntry of localRes?.conversations || []) {
            const lid = String(localEntry?.id || '').toLowerCase();
            if (!GUID_RE.test(lid)) continue;
            const hasDbMtime = Number.isFinite(localEntry?.dbMtimeMs) && localEntry.dbMtimeMs > 0;
            const rawMtimeMs = hasDbMtime
              ? localEntry.dbMtimeMs
              : Number.isFinite(localEntry?.mtimeMs)
              ? localEntry.mtimeMs
              : 0;
            const mtimeSec = rawMtimeMs > 0 ? Math.floor(rawMtimeMs / 1000) : 0;
            const dbSize = Number.isFinite(localEntry?.dbSize) && localEntry.dbSize > 0 ? Math.floor(localEntry.dbSize) : 0;
            const knownSub = subMap?.get(lid) || null;
            const diskHit = diskCache.get(lid) || null;

            const diskUnchanged = Boolean(
              diskHit &&
                diskHit.record?.days &&
                ((diskHit.dbMtimeSec > 0 &&
                  diskHit.dbSize > 0 &&
                  mtimeSec > 0 &&
                  dbSize > 0 &&
                  diskHit.dbMtimeSec === mtimeSec &&
                  diskHit.dbSize === dbSize) ||
                  (dbSize === 0 && diskHit.lastModifiedSec > 0 && mtimeSec > 0 && diskHit.lastModifiedSec === mtimeSec) ||
                  (!diskHit.dbSize && diskHit.lastModifiedSec > 0 && mtimeSec > 0 && mtimeSec <= diskHit.lastModifiedSec))
            );

            const existingItem = byId.get(lid);
            if (existingItem) {
              if (mtimeSec > 0 && !existingItem.dbMtimeSec) existingItem.dbMtimeSec = mtimeSec;
              if (dbSize > 0 && !existingItem.dbSize) existingItem.dbSize = dbSize;
              const sameRpcMod = Boolean(
                diskHit &&
                  diskHit.record?.days &&
                  existingItem.lastModifiedSec > 0 &&
                  diskHit.lastModifiedSec === existingItem.lastModifiedSec &&
                  (diskHit.stepCount > 0 || hasRealUsageRecord(diskHit.record))
              );
              if (existingItem.stepCount === 0 && (diskUnchanged || sameRpcMod)) {
                existingItem.stepCount = Math.max(0, Number(diskHit.stepCount || diskHit.record?.stepCount || 0));
                existingItem.diskUnchanged = true;
              }
              continue;
            }

            const needsWsHeal = Boolean(
              diskHit && !diskHit.wsResolved && hasRealUsageRecord(diskHit.record) &&
                !String(diskHit.record?.workspace || '').trim() && !knownSub?.workspace
            );
            if (diskUnchanged && !needsWsHeal) {
              const cleanDiskRec = sanitizeUsageRecord(lid, diskHit.record);
              const rawCachedPid = String(knownSub?.parentId || cleanDiskRec?.parentId || '').trim();
              const safeCachedPid = rawCachedPid && rawCachedPid.toLowerCase() !== lid ? rawCachedPid : '';
              const cachedItem = {
                id: lid,
                stepCount: Math.max(0, Number(diskHit.stepCount || cleanDiskRec?.stepCount || 0)),
                lastModifiedSec: Number(diskHit.lastModifiedSec || mtimeSec),
                createdSec: Number(diskHit.lastModifiedSec || mtimeSec),
                ...(mtimeSec > 0 ? { dbMtimeSec: mtimeSec } : {}),
                ...(dbSize > 0 ? { dbSize } : {}),
                diskUnchanged: true,
                subagent: Boolean(knownSub || cleanDiskRec?.subagent),
                ...(safeCachedPid ? { parentId: safeCachedPid } : {}),
                ...(knownSub?.workspace || cleanDiskRec?.workspace ? { workspace: knownSub?.workspace || cleanDiskRec?.workspace } : {}),
                title: '',
                status: '',
              };
              Object.defineProperty(cachedItem, '_localDisk', { value: { dbMtimeSec: mtimeSec, dbSize } });
              list.push(cachedItem);
              byId.set(lid, cachedItem);
            } else {
              coldCandidates.push({ lid, mtimeSec, dbSize, knownSub, diskHit, needsWsHeal });
            }
          }
          coldCandidates.sort(
            (a, b) => Number(Boolean(a.knownSub)) - Number(Boolean(b.knownSub)) || (b.mtimeSec || 0) - (a.mtimeSec || 0)
          );
          for (let i = 0; i < coldCandidates.length; i += 1) {
            const { lid, mtimeSec, dbSize, knownSub, diskHit, needsWsHeal } = coldCandidates[i];
            const isDormant = i >= LOCAL_COLD_WAKEUP_CAP;
            const healActive = needsWsHeal && !isDormant;
            const prevStep = Math.max(0, Number(diskHit?.stepCount || diskHit?.record?.stepCount || 0));
            const localItem = {
              id: lid,
              stepCount: healActive ? Math.max(1, prevStep + 1) : 0,
              lastModifiedSec: mtimeSec,
              createdSec: mtimeSec,
              ...(!healActive && mtimeSec > 0 ? { dbMtimeSec: mtimeSec } : {}),
              ...(!healActive && dbSize > 0 ? { dbSize } : {}),
              ...(isDormant ? { dormant: true } : {}),
              subagent: Boolean(knownSub),
              ...(knownSub?.parentId ? { parentId: knownSub.parentId } : {}),
              ...(knownSub?.workspace ? { workspace: knownSub.workspace } : {}),
              title: '',
              status: '',
            };
            Object.defineProperty(localItem, '_localDisk', { value: { dbMtimeSec: mtimeSec, dbSize, wsHeal: needsWsHeal } });
            list.push(localItem);
            byId.set(lid, localItem);
          }
        } catch {}
      }
      if (subMap && subMap.size > 0) {
        for (const item of list) {
          const info = subMap.get(item.id.toLowerCase());
          if (!info) continue;
          if (!item.subagent) item.subagent = true;
          if (!item.parentId && info.parentId) item.parentId = info.parentId;
          if (!item.workspace && info.workspace) item.workspace = info.workspace;
        }
      }
      list.sort((a, b) => (b.lastModifiedSec || 0) - (a.lastModifiedSec || 0));
    }

    const pack = { list, byId, scopeKey };
    if (!(tel._backendSummariesCache instanceof Map)) {
      tel._backendSummariesCache = new Map();
    }
    const finalBucketKey = makeBucketKey(scopeKey);
    tel._backendSummariesCache.delete(finalBucketKey);
    tel._backendSummariesCache.set(finalBucketKey, { pack, at: now });
    while (tel._backendSummariesCache.size > 32) {
      tel._backendSummariesCache.delete(tel._backendSummariesCache.keys().next().value);
    }
    tel._backendSummariesAt = now;
    return pack;
  } catch {
    return { list: [], byId: new Map(), scopeKey };
  }
}

export async function fetchUsageRollupBatch(tel, rawItems, opts = {}) {
  const usageCore = require(path.join(tel._rootDir, 'usage-core.js'));
  const entry = opts?.entry || null;
  const action = opts?.action || 'fetch-batch';
  const wantSummaries = action === 'list-summaries' || Boolean(opts?.includeSummaries);
  let scopeKey = resolveUsageScopeKey({
    explicitScopeKey: opts?.scopeKey || '',
    entry,
    items: Array.isArray(rawItems) ? rawItems : null,
  });
  const routeState = { owner: tel, preferredEntry: entry, scopeKey };

  return RPC_ROUTE_STORAGE.run(routeState, async () => {
    const hasEntrySession = Boolean(entry && entry.session && !entry.session.closed);
    const entryScopeVerified = Boolean(entry && entry._usageScopeVerified === true);
    let client =
      hasEntrySession && (scopeKey !== 'local' || !entryScopeVerified)
        ? createScopedRendererClient(tel, entry, scopeKey, { strictEntry: !entryScopeVerified })
        : await tel.ensureLsClient();

    const backendPack = await fetchBackendTrajectorySummaries(tel, client, usageCore, action === 'list-summaries', {
      entry,
      scopeKey,
    });
    const resolvedScope = normalizeUsageScopeKey(backendPack?.scopeKey || '') || scopeKey;
    if (resolvedScope !== scopeKey) {
      scopeKey = resolvedScope;
      routeState.scopeKey = scopeKey;
      if (scopeKey !== 'local' && hasEntrySession && client?.server?.scopeKey !== scopeKey) {
        client = createScopedRendererClient(tel, entry, scopeKey);
      }
    }
    const allowDiskCache = !(hasEntrySession && scopeKey === 'local' && entry?._usageScopeVerified !== true);
    const diskCache = allowDiskCache ? getUsageDiskCacheScope(tel, scopeKey, false) : new Map();

    if (action === 'list-summaries') {
      const cachedRecords = [];
      const presentIds = new Set();
      for (const s of backendPack.list) {
        const sid = String(s?.id || '').trim();
        if (!sid) continue;
        const lowerId = sid.toLowerCase();
        presentIds.add(lowerId);
        const hit = diskCache.get(lowerId);
        if (hit?.record?.days && !(s.isFork && !hit.forkSliced)) {
          cachedRecords.push({ id: sid, mode: 'full', record: sanitizeUsageRecord(sid, hit.record) });
        }
      }
      for (const [key, hit] of diskCache.entries()) {
        if (presentIds.has(key)) continue;
        if (hit?.record?.days && hasRealUsageRecord(hit.record)) {
          const cleanArchived = sanitizeUsageRecord(hit.record.cascadeId || key, hit.record);
          cachedRecords.push({ id: cleanArchived.cascadeId || key, mode: 'full', archived: true, record: cleanArchived });
        }
      }
      return { ok: true, scopeKey, records: cachedRecords, summaries: backendPack.list };
    }

    const list = Array.isArray(rawItems) ? rawItems.slice(0, 16) : [];
    if (list.length === 0) {
      return wantSummaries
        ? { ok: true, scopeKey, records: [], summaries: backendPack.list }
        : { ok: true, scopeKey, records: [] };
    }

    const records = [];
    let healedAnyWs = false;
    for (const item of list) {
      const id = String(item?.id || '');
      if (!GUID_RE.test(id)) continue;
      const lowId = id.toLowerCase();
      const backendSum = backendPack.byId.get(lowId) || null;
      const hasRpcSum = Boolean(backendSum && !backendSum._localDisk);
      const stepCount = Math.max(0, Number(item.stepCount || backendSum?.stepCount || 0));
      const lastModifiedSec = Math.max(0, Number(item.lastModifiedSec || backendSum?.lastModifiedSec || 0));
      const createdSec = Math.max(0, Number(item.createdSec || backendSum?.createdSec || lastModifiedSec || 0));
      const itemDbMtimeSec = Math.max(0, Number(item.dbMtimeSec || backendSum?.dbMtimeSec || backendSum?._localDisk?.dbMtimeSec || 0));
      const itemDbSize = Math.max(0, Number(item.dbSize || backendSum?.dbSize || backendSum?._localDisk?.dbSize || 0));
      if (itemDbSize > HEAVY_TRAJECTORY_DB_BYTES) {
        markHeavyTrajectory(tel, lowId, `db=${Math.round(itemDbSize / 1048576)}MB`);
      }
      const rawItemPid = String(item.parentId || '').trim();
      const rawItemRid = String(item.rootId || '').trim();
      const itemSelfPoison = Boolean(
        (rawItemPid && rawItemPid.toLowerCase() === lowId) || (!rawItemPid && rawItemRid && rawItemRid.toLowerCase() === lowId)
      );
      const isForkConv = Boolean(isEphemeralFork(item) || backendSum?.isFork);
      const forkBase = Math.max(0, Number(backendSum?.forkBase || item?.forkBase || 0));
      const rawPid = String((itemSelfPoison ? '' : rawItemPid) || backendSum?.parentId || '').trim();
      const parentId = rawPid && rawPid.toLowerCase() !== lowId ? rawPid : '';
      const rawRid = String((itemSelfPoison ? '' : rawItemRid) || backendSum?.rootId || '').trim();
      const rootId = rawRid && rawRid.toLowerCase() !== lowId ? rawRid : '';
      const subagent = Boolean((itemSelfPoison ? false : item.subagent) || backendSum?.subagent || parentId || rootId);
      const effParentId = isForkConv ? '' : parentId;
      const effRootId = isForkConv ? '' : rootId;
      const effSubagent = isForkConv ? false : subagent;
      const workspace = String(item.workspace || backendSum?.workspace || '');
      const workspaces =
        Array.isArray(item.workspaces) && item.workspaces.length ? item.workspaces : backendSum?.workspaces || [];
      const gmOffset = Math.max(0, Math.floor(Number(item.gmOffset || 0)));
      const diskHit = diskCache.get(lowId) || null;
      if (opts?.cachedOnly === true) {
        if (diskHit?.record?.days && !(isForkConv && !diskHit.forkSliced)) {
          const cleanHitRec = sanitizeUsageRecord(id, diskHit.record);
          records.push({
            id, mode: 'full', subagent: isForkConv ? false : Boolean(cleanHitRec.subagent || effSubagent),
            ...(effParentId ? { parentId: effParentId } : {}), ...(workspace ? { workspace } : {}), record: cleanHitRec,
          });
        }
        continue;
      }
      const needsWsHeal = Boolean(
        !hasRpcSum && diskHit && !diskHit.wsResolved && hasRealUsageRecord(diskHit.record) &&
          !String(diskHit.record?.workspace || '').trim() && !workspace
      );
      const needsForkHeal = Boolean(isForkConv && diskHit && !diskHit.forkSliced);
      const writeDbMtime = itemDbMtimeSec || (needsWsHeal ? Number(diskHit?.dbMtimeSec || 0) : 0);
      const writeDbSize = itemDbSize || (needsWsHeal ? Number(diskHit?.dbSize || 0) : 0);
      const diskMeta = writeDbMtime > 0 || writeDbSize > 0 ? { dbMtimeSec: writeDbMtime, dbSize: writeDbSize } : null;
      const writeMeta = { ...(diskMeta || {}), wsResolved: 1, ...(isForkConv ? { forkSliced: 1 } : {}) };
      if (!opts?.force && !needsWsHeal && !needsForkHeal && diskHit && diskHit.record?.days) {
        const hitByStepAndMtime =
          stepCount > 0 && lastModifiedSec > 0 && diskHit.stepCount === stepCount && diskHit.lastModifiedSec === lastModifiedSec;
        const hitByDbFingerprint =
          itemDbMtimeSec > 0 && itemDbSize > 0 && diskHit.dbMtimeSec === itemDbMtimeSec && diskHit.dbSize === itemDbSize;
        const hitByLegacyZeroStep =
          stepCount === 0 &&
          lastModifiedSec > 0 &&
          diskHit.lastModifiedSec === lastModifiedSec &&
          (diskHit.stepCount > 0 || hasRealUsageRecord(diskHit.record));
        if (hitByStepAndMtime || hitByDbFingerprint || hitByLegacyZeroStep) {
          const cleanHitRec = sanitizeUsageRecord(id, diskHit.record);
          records.push({
            id,
            mode: 'full',
            subagent: isForkConv ? false : Boolean(cleanHitRec.subagent || effSubagent),
            ...(effParentId ? { parentId: effParentId } : {}),
            ...(workspace ? { workspace } : {}),
            record: cleanHitRec,
          });
          continue;
        }
      }
      const wsMeta = workspaces.map((uri) => ({ workspaceFolderAbsoluteUri: uri }));
      const summaryStub = {
        stepCount,
        lastModifiedTime: lastModifiedSec > 0 ? { seconds: lastModifiedSec } : undefined,
        createdTime: createdSec > 0 ? { seconds: createdSec } : undefined,
        ...(effParentId ? { parentConversationId: effParentId, parentId: effParentId } : {}),
        ...(effRootId ? { rootConversationId: effRootId, rootId: effRootId } : {}),
        ...(wsMeta.length ? { workspaces: wsMeta } : {}),
        trajectoryMetadata: {
          ...(effSubagent ? { nestingDepth: 1 } : {}),
          ...(effParentId ? { parentConversationId: effParentId } : {}),
          ...(effRootId ? { rootConversationId: effRootId } : {}),
          ...(wsMeta.length ? { workspaces: wsMeta } : {}),
        },
      };
      try {
        if (isHeavyTrajectory(tel, id, { dbSize: itemDbSize })) {
          records.push(await resolveHeavyTrajectoryRollupRecord({
            id, client, usageCore, diskHit, sanitizeUsageRecord, summaryStub,
            stepCount, isForkConv, effSubagent, effParentId, workspace, diskMeta,
          }));
          continue;
        }
        if (client?.server?.mode === 'renderer-proxy' && typeof client.trajectory === 'function') {
          let fullTraj = await client.trajectory(id, { force: Boolean(opts?.force), summary: summaryStub, requireFull: true });
          if (fullTraj?.unchanged === true && !fullTraj?.trajectory) {
            fullTraj = await client.trajectory(id, { force: true, summary: summaryStub, requireFull: true });
          }
          if (fullTraj?.unchanged === true && !fullTraj?.trajectory) {
            throw new Error('trajectory_body_missing');
          }
          recordDiscoveredSubagents(tel, id, fullTraj, workspace, scopeKey);
          const isForkTraj = isEphemeralFork(fullTraj?.trajectory);
          const effFork = isForkConv || isForkTraj;
          const effSub = effFork ? false : effSubagent;
          const effPid = effFork ? '' : effParentId;
          const forkSliceNeeded = Boolean(effFork && diskHit && !diskHit.forkSliced);
          const forkWriteMeta = effFork ? { ...writeMeta, forkSliced: 1 } : writeMeta;
          const allSteps = Array.isArray(fullTraj?.trajectory?.steps) ? fullTraj.trajectory.steps : [];
          const allGms = Array.isArray(fullTraj?.trajectory?.generatorMetadata) ? fullTraj.trajectory.generatorMetadata : [];
          const baseStepCount = needsWsHeal || needsForkHeal || forkSliceNeeded ? 0 : stepCount;
          const realStepCount =
            isForkTraj && fullTraj?.trajectory?._forkSliced === true
              ? Math.max(0, Number(fullTraj?.numTotalSteps ?? allSteps.length), allSteps.length)
              : Math.max(baseStepCount, Number(fullTraj?.numTotalSteps || 0), allSteps.length);
          const totalGm = Math.max(Number(fullTraj?.numTotalGeneratorMetadata || 0), allGms.length);
          const firstStepTs = allSteps.find((s) => s?.metadata?.createdAt)?.metadata?.createdAt;
          let lastStepTs = null;
          for (let si = allSteps.length - 1; si >= 0; si -= 1) {
            const stepMeta = allSteps[si]?.metadata;
            if (stepMeta && (stepMeta.completedAt || stepMeta.createdAt)) {
              lastStepTs = allSteps[si];
              break;
            }
          }
          const realLastModSec =
            lastModifiedSec ||
            (lastStepTs ? Math.floor((Date.parse(lastStepTs.metadata.completedAt || lastStepTs.metadata.createdAt) || 0) / 1000) : 0);
          const realCreatedSec =
            (firstStepTs ? Math.floor((Date.parse(firstStepTs) || 0) / 1000) : 0) || createdSec || realLastModSec;
          const baseStub = effFork
            ? {
                ...(wsMeta.length ? { workspaces: wsMeta } : {}),
                trajectoryMetadata: wsMeta.length ? { workspaces: wsMeta } : {},
              }
            : summaryStub;
          const enrichedStub = {
            ...baseStub,
            stepCount: realStepCount,
            ...(realLastModSec > 0 ? { lastModifiedTime: { seconds: realLastModSec } } : {}),
            ...(realCreatedSec > 0 ? { createdTime: { seconds: realCreatedSec } } : {}),
          };
          if (!needsWsHeal && !needsForkHeal && !forkSliceNeeded && gmOffset > 0 && totalGm >= gmOffset) {
            const deltaItems = allGms.slice(gmOffset);
            const deltaRec = usageCore.analyzeTrajectoryForUsage(
              {
                numTotalSteps: realStepCount,
                numTotalGeneratorMetadata: totalGm,
                trajectory: {
                  cascadeId: id, steps: allSteps, generatorMetadata: deltaItems,
                  ...(fullTraj?.trajectory?.metadata ? { metadata: fullTraj.trajectory.metadata } : {}),
                  ...(fullTraj?.trajectory?.parentReferences ? { parentReferences: fullTraj.trajectory.parentReferences } : {}),
                },
              },
              enrichedStub,
              id
            );
            const recWs = String(deltaRec?.workspace || '').trim() || workspace || resolveParentRefWorkspace(fullTraj, lowId, backendPack, diskCache);
            if (recWs && deltaRec && typeof deltaRec === 'object' && !deltaRec.workspace) deltaRec.workspace = recWs;
            if (effPid && deltaRec && typeof deltaRec === 'object' && !deltaRec.parentId) deltaRec.parentId = effPid;
            if (allowDiskCache && diskHit?.record?.days && typeof usageCore.mergeUsageRecordDelta === 'function') {
              const effSteps = Math.max(baseStepCount, realStepCount);
              const effModSec = Math.max(lastModifiedSec, realLastModSec);
              const merged = usageCore.mergeUsageRecordDelta(sanitizeUsageRecord(id, diskHit.record), deltaRec, {
                cascadeId: id, stepCount: effSteps, lastModifiedSec: effModSec, gmCount: totalGm, subagent: effSub,
                ...(recWs ? { workspace: recWs } : {}), parentId: effPid,
              });
              putUsageDiskCache(tel, id, effSteps, effModSec, merged, scopeKey, forkWriteMeta);
            }
            records.push({
              id, mode: 'delta', gmCount: totalGm, stepCount: realStepCount, lastModifiedSec: realLastModSec, subagent: effSub,
              ...(effPid ? { parentId: effPid } : {}), ...(recWs ? { workspace: recWs } : {}), delta: deltaRec,
            });
          } else {
            const fullRec = usageCore.analyzeTrajectoryForUsage(fullTraj, enrichedStub, id);
            const recWs = String(fullRec?.workspace || '').trim() || workspace || resolveParentRefWorkspace(fullTraj, lowId, backendPack, diskCache);
            applyRecordMeta(fullRec, recWs, effPid, diskMeta);
            if (allowDiskCache) {
              putUsageDiskCache(tel, id, Math.max(baseStepCount, realStepCount), Math.max(lastModifiedSec, realLastModSec), fullRec, scopeKey, forkWriteMeta);
              if (needsWsHeal) healedAnyWs = true;
            }
            records.push({
              id, mode: 'full', subagent: effSub, ...(effPid ? { parentId: effPid } : {}), ...(recWs ? { workspace: recWs } : {}), record: fullRec,
            });
          }
        } else if (isForkConv) {
          let effForkBase = forkBase;
          let effCreatedSec = createdSec;
          let rawStepsLen = 0;
          let trajRes = null;
          let rawMetaRes = null;
          if (effForkBase <= 0 && !isHeavyTrajectory(tel, id, { dbSize: itemDbSize })) {
            trajRes = await client.call('GetCascadeTrajectory', { cascadeId: id }).catch(() => null);
            const trajObj = trajRes?.trajectory;
            if (trajObj && typeof trajObj === 'object') {
              rawStepsLen = Math.max(Number(trajRes.numTotalSteps || 0), Array.isArray(trajObj.steps) ? trajObj.steps.length : 0);
              effForkBase = resolveForkBase(trajObj, id, rawStepsLen || stepCount);
              if (!effCreatedSec) {
                effCreatedSec = toSummarySec(usageCore, trajObj.metadata?.createdAt || trajObj.createdTime) || createdSec;
              }
              if (Array.isArray(trajObj.generatorMetadata) && trajObj.generatorMetadata.length > 0) {
                rawMetaRes = trajRes;
              }
            }
          }
          if (!rawMetaRes) {
            rawMetaRes = await fetchFullGeneratorMetadata(client, id);
          }
          const allRawGms = Array.isArray(rawMetaRes?.trajectory?.generatorMetadata) ? rawMetaRes.trajectory.generatorMetadata : [];
          const ownGms = sliceOwnGeneratorMetadata(allRawGms, effForkBase, effCreatedSec);
          const lsTotalSteps = Math.max(rawStepsLen, Number(rawMetaRes?.numTotalSteps || 0));
          const ownLsSteps = effForkBase > 0 && lsTotalSteps > 0 ? Math.max(0, lsTotalSteps - effForkBase) : lsTotalSteps;
          const realStepCount = Math.max(needsWsHeal || needsForkHeal ? 0 : stepCount, ownLsSteps);
          const totalOwnGm = ownGms.length;
          const forkSummaryStub = {
            ...summaryStub,
            stepCount: realStepCount,
            ...(effCreatedSec > 0 ? { createdTime: { seconds: effCreatedSec } } : {}),
          };
          if (!needsWsHeal && !needsForkHeal && gmOffset > 0 && totalOwnGm >= gmOffset) {
            const deltaItems = ownGms.slice(gmOffset);
            const deltaSummary = {
              ...forkSummaryStub,
              lastModifiedTime: lastModifiedSec > 0 ? { seconds: lastModifiedSec } : { seconds: Math.floor(Date.now() / 1000) },
            };
            const deltaRec = usageCore.analyzeTrajectoryForUsage(
              { numTotalSteps: realStepCount, numTotalGeneratorMetadata: totalOwnGm, trajectory: { cascadeId: id, steps: [], generatorMetadata: deltaItems } },
              deltaSummary,
              id
            );
            const recWs = String(deltaRec?.workspace || '').trim() || workspace || resolveParentRefWorkspace(trajRes || rawMetaRes, lowId, backendPack, diskCache);
            applyRecordMeta(deltaRec, recWs, '', null);
            if (allowDiskCache && diskHit?.record?.days && typeof usageCore.mergeUsageRecordDelta === 'function') {
              const merged = usageCore.mergeUsageRecordDelta(sanitizeUsageRecord(id, diskHit.record), deltaRec, {
                cascadeId: id, stepCount: realStepCount, lastModifiedSec, gmCount: totalOwnGm, subagent: false,
                ...(recWs ? { workspace: recWs } : {}), parentId: '',
              });
              putUsageDiskCache(tel, id, realStepCount, lastModifiedSec, merged, scopeKey, writeMeta);
            }
            records.push({
              id, mode: 'delta', gmCount: totalOwnGm, stepCount: realStepCount, lastModifiedSec, subagent: false,
              ...(recWs ? { workspace: recWs } : {}), delta: deltaRec,
            });
          } else {
            const fullRec = usageCore.analyzeTrajectoryForUsage(
              { numTotalSteps: realStepCount, numTotalGeneratorMetadata: totalOwnGm, trajectory: { cascadeId: id, steps: [], generatorMetadata: ownGms } },
              forkSummaryStub,
              id
            );
            const recWs = String(fullRec?.workspace || '').trim() || workspace || resolveParentRefWorkspace(trajRes || rawMetaRes, lowId, backendPack, diskCache);
            applyRecordMeta(fullRec, recWs, '', diskMeta);
            if (allowDiskCache) {
              putUsageDiskCache(tel, id, realStepCount, lastModifiedSec, fullRec, scopeKey, writeMeta);
              if (needsWsHeal) healedAnyWs = true;
            }
            records.push({
              id, mode: 'full', subagent: false, ...(recWs ? { workspace: recWs } : {}), record: fullRec,
            });
          }
        } else if (!needsWsHeal && gmOffset > 0) {
          const deltaItems = [];
          let curOffset = gmOffset;
          let totalGm = null;
          while (true) {
            const page = await client.call('GetCascadeTrajectoryGeneratorMetadata', {
              cascadeId: id,
              generatorMetadataOffset: curOffset,
              includeMessages: false,
            });
            const chunk = page?.generatorMetadata || page?.generatorMetadatas || [];
            if (page?.numTotalGeneratorMetadata !== undefined && page?.numTotalGeneratorMetadata !== null) {
              totalGm = Number(page.numTotalGeneratorMetadata);
            }
            if (!chunk.length) break;
            deltaItems.push(...chunk);
            curOffset += chunk.length;
            if (totalGm !== null && curOffset >= totalGm) break;
          }
          if (totalGm !== null && totalGm < gmOffset) {
            const fullMeta = await fetchFullGeneratorMetadata(client, id);
            const realStepCount = Math.max(stepCount, Number(fullMeta?.numTotalSteps || 0));
            const fullRec = usageCore.analyzeTrajectoryForUsage(fullMeta, { ...summaryStub, stepCount: realStepCount }, id);
            applyRecordMeta(fullRec, workspace, parentId, diskMeta);
            if (allowDiskCache) putUsageDiskCache(tel, id, realStepCount, lastModifiedSec, fullRec, scopeKey, writeMeta);
            records.push({
              id, mode: 'full', subagent, ...(parentId ? { parentId } : {}), ...(workspace ? { workspace } : {}), record: fullRec,
            });
          } else {
            const nextGmCount = totalGm !== null ? Math.max(gmOffset + deltaItems.length, totalGm) : gmOffset + deltaItems.length;
            const deltaSummary = {
              ...summaryStub,
              lastModifiedTime: lastModifiedSec > 0 ? { seconds: lastModifiedSec } : { seconds: Math.floor(Date.now() / 1000) },
              createdTime: lastModifiedSec > 0 ? { seconds: lastModifiedSec } : undefined,
            };
            const deltaRec = usageCore.analyzeTrajectoryForUsage(
              { numTotalSteps: stepCount, numTotalGeneratorMetadata: nextGmCount, trajectory: { cascadeId: id, steps: [], generatorMetadata: deltaItems } },
              deltaSummary,
              id
            );
            applyRecordMeta(deltaRec, workspace, parentId, null);
            if (allowDiskCache && diskHit?.record?.days && typeof usageCore.mergeUsageRecordDelta === 'function') {
              const merged = usageCore.mergeUsageRecordDelta(sanitizeUsageRecord(id, diskHit.record), deltaRec, {
                cascadeId: id, stepCount, lastModifiedSec, gmCount: nextGmCount, subagent, workspace, parentId,
              });
              putUsageDiskCache(tel, id, stepCount, lastModifiedSec, merged, scopeKey, diskMeta);
            }
            records.push({
              id, mode: 'delta', gmCount: nextGmCount, stepCount, lastModifiedSec, subagent,
              ...(parentId ? { parentId } : {}), ...(workspace ? { workspace } : {}), delta: deltaRec,
            });
          }
        } else {
          const fullMeta = await fetchFullGeneratorMetadata(client, id);
          const realStepCount = Math.max(needsWsHeal ? 0 : stepCount, Number(fullMeta?.numTotalSteps || 0));
          const fullRec = usageCore.analyzeTrajectoryForUsage(fullMeta, { ...summaryStub, stepCount: realStepCount }, id);
          const recWs = String(fullRec?.workspace || '').trim() || workspace || resolveParentRefWorkspace(fullMeta, lowId, backendPack, diskCache);
          applyRecordMeta(fullRec, recWs, parentId, diskMeta);
          if (allowDiskCache) {
            putUsageDiskCache(tel, id, realStepCount, lastModifiedSec, fullRec, scopeKey, writeMeta);
            if (needsWsHeal) healedAnyWs = true;
          }
          records.push({
            id, mode: 'full', subagent, ...(parentId ? { parentId } : {}), ...(recWs ? { workspace: recWs } : {}), record: fullRec,
          });
        }
      } catch (err) {
        records.push({ id, mode: 'error', error: sanitizeSecretText(err?.message || 'fetch failed') });
      }
    }
    if (healedAnyWs && tel._backendSummariesCache instanceof Map) tel._backendSummariesCache.clear();
    return wantSummaries ? { ok: true, scopeKey, records, summaries: backendPack.list } : { ok: true, scopeKey, records };
  });
}
