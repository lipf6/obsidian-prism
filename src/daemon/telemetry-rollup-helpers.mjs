// Obsidian Prism 遥测账本汇总纯辅助模块（本地会话探测、子代理登记、摘要时间/工作区与父引用解析）
import path from 'node:path';
import { lstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import fsSafe from '../utils/fs-safe.cjs';
import { isEphemeralFork } from '../../vendor/pulse-dashboard/sidecars/panel/ephemeral-fork.mjs';
import { GUID_RE, USAGE_CACHE_MAX_SCOPES } from './constants.mjs';
import { normalizeUsageScopeKey } from './telemetry-scope.mjs';

const { resolveTrustedWindowsGeminiRootJunction } = fsSafe;

async function lstatSafe(targetPath, expectDir) {
  try {
    const stat = await lstat(targetPath);
    return !stat.isSymbolicLink() && (expectDir ? stat.isDirectory() : stat.isFile());
  } catch { return false; }
}

export async function hasAnyLocalConversationFile(ids, homeDir = homedir()) {
  if (!homeDir || typeof homeDir !== 'string' || typeof ids === 'string' || typeof ids?.[Symbol.iterator] !== 'function') return false;
  const candidates = [];
  const seen = new Set();
  for (const rawId of ids) {
    const cid = typeof rawId === 'string' ? rawId.toLowerCase() : '';
    if (!GUID_RE.test(cid) || seen.has(cid)) continue;
    seen.add(cid);
    candidates.push(cid);
    if (candidates.length >= 16) break;
  }
  if (!candidates.length) return false;
  const geminiRoot = path.join(homeDir, '.gemini');
  const rawBase = path.join(geminiRoot, 'antigravity');
  const base = resolveTrustedWindowsGeminiRootJunction(rawBase, { homeDir }) || rawBase;
  const convDir = path.join(base, 'conversations');
  if (!(await lstatSafe(geminiRoot, true)) || !(await lstatSafe(base, true)) || !(await lstatSafe(convDir, true))) return false;
  return (await Promise.all(
    candidates.flatMap((cid) => [lstatSafe(path.join(convDir, `${cid}.pb`), false), lstatSafe(path.join(convDir, `${cid}.db`), false)])
  )).some(Boolean);
}

function ensureSubagentScopeMap(tel, scopeKey) {
  const safeScope = normalizeUsageScopeKey(scopeKey) || 'local';
  if (!tel._discoveredSubagentsByScope) tel._discoveredSubagentsByScope = new Map();
  let scopeMap = tel._discoveredSubagentsByScope.get(safeScope);
  if (!scopeMap) {
    scopeMap = new Map();
    tel._discoveredSubagentsByScope.set(safeScope, scopeMap);
    while (tel._discoveredSubagentsByScope.size > USAGE_CACHE_MAX_SCOPES) {
      tel._discoveredSubagentsByScope.delete(tel._discoveredSubagentsByScope.keys().next().value);
    }
  }
  return scopeMap;
}

export function getDiscoveredSubagents(tel, scopeKey = 'local') {
  const safeScope = normalizeUsageScopeKey(scopeKey) || 'local';
  if (!tel._discoveredSubagentsByScope) return null;
  return tel._discoveredSubagentsByScope.get(safeScope) || null;
}

export function recordDiscoveredSubagents(tel, parentId, traj, parentWorkspace = '', scopeKey = 'local') {
  const steps = traj?.trajectory?.steps;
  if (!Array.isArray(steps) || !GUID_RE.test(String(parentId || ''))) return;
  const pid = String(parentId).toLowerCase();
  const scopeMap = ensureSubagentScopeMap(tel, scopeKey);
  const register = (rawChildId) => {
    const cid = String(rawChildId || '').toLowerCase();
    if (!GUID_RE.test(cid) || cid === pid) return;
    scopeMap.delete(cid);
    scopeMap.set(cid, { parentId: pid, workspace: String(parentWorkspace || '') });
    while (scopeMap.size > 512) {
      scopeMap.delete(scopeMap.keys().next().value);
    }
  };
  for (const s of steps) {
    const inv = s?.invokeSubagent;
    if (!inv || typeof inv !== 'object') continue;
    register(inv.conversationId);
    if (Array.isArray(inv.results)) {
      for (const r of inv.results) register(r?.conversationId);
    }
  }
}

export function rememberDiscoveredSubagentList(tel, items = [], scopeKey = 'local') {
  if (!Array.isArray(items) || items.length === 0) return;
  const scopeMap = ensureSubagentScopeMap(tel, scopeKey);
  for (const raw of items) {
    const cid = String(typeof raw === 'string' ? raw : raw?.id || raw?.cascadeId || '').trim().toLowerCase();
    if (!GUID_RE.test(cid)) continue;
    const pid = String(typeof raw === 'object' && raw ? raw.parentId || raw.parentConversationId || '' : '').trim().toLowerCase();
    const prev = scopeMap.get(cid);
    scopeMap.delete(cid);
    scopeMap.set(cid, {
      ...(prev || {}),
      ...(GUID_RE.test(pid) && pid !== cid ? { parentId: pid } : {}),
    });
    while (scopeMap.size > 512) {
      scopeMap.delete(scopeMap.keys().next().value);
    }
  }
}

export function isSessionBootOrHeal(s, now) {
  return Boolean(
    s &&
      !s.session?.closed &&
      (s.sidebarHostVerified === false ||
        s._healing === true ||
        s._applyingChannels === true ||
        Number(s._coldBootUntilMs || 0) > now)
  );
}

export function toSummarySec(usageCore, v) {
  if (!v) return 0;
  if (typeof usageCore?.tsSec === 'function') {
    const n = Number(usageCore.tsSec(v) || 0);
    if (n > 0) return Math.floor(n);
  }
  if (typeof v === 'object' && v.seconds !== undefined) return Math.max(0, Math.floor(Number(v.seconds) || 0));
  if (typeof v === 'string') {
    const ms = Date.parse(v);
    if (Number.isFinite(ms) && ms > 0) return Math.floor(ms / 1000);
  }
  return 0;
}

export function extractSummaryWorkspaces(sum) {
  const wsArr = sum?.workspaces || sum?.trajectoryMetadata?.workspaces;
  const out = [];
  if (Array.isArray(wsArr)) {
    for (const w of wsArr) {
      const uri = String(w?.workspaceFolderAbsoluteUri || w?.gitRootAbsoluteUri || w?.uri || w?.path || '').trim();
      if (uri) out.push(uri);
    }
  }
  const single = String(sum?.workspaceUri || sum?.workspacePath || sum?.trajectoryMetadata?.workspaceUri || '').trim();
  if (single && !out.includes(single)) out.push(single);
  let workspace = '';
  if (out.length > 0) {
    try {
      const decoded = decodeURIComponent(out[0].replace(/^file:\/\//i, '')).replace(/[\\/]+$/, '');
      workspace = decoded.split(/[\\/]/).filter(Boolean).pop() || '';
    } catch {
      workspace = out[0].replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean).pop() || '';
    }
  }
  return { workspace, workspaces: out };
}

export function resolveParentRefWorkspace(fullTraj, lowId, backendPack, diskCache) {
  const refs = Array.isArray(fullTraj?.trajectory?.parentReferences) ? fullTraj.trajectory.parentReferences : [];
  for (const ref of refs) {
    const pid = String(ref?.conversationId || '').trim().toLowerCase();
    if (!GUID_RE.test(pid) || pid === lowId) continue;
    const ws = String(backendPack?.byId?.get(pid)?.workspace || diskCache?.get(pid)?.record?.workspace || '').trim();
    if (ws) return ws;
  }
  if (isEphemeralFork(fullTraj?.trajectory)) {
    const rid = String(fullTraj?.trajectory?.metadata?.rootConversationId || '').trim().toLowerCase();
    if (GUID_RE.test(rid) && rid !== lowId) {
      const ws = String(backendPack?.byId?.get(rid)?.workspace || diskCache?.get(rid)?.record?.workspace || '').trim();
      if (ws) return ws;
    }
  }
  return '';
}

export function applyRecordMeta(rec, ws, pid, diskMeta) {
  if (!rec || typeof rec !== 'object') return;
  if (ws && !rec.workspace) rec.workspace = ws;
  if (pid && !rec.parentId) rec.parentId = pid;
  if (diskMeta?.dbMtimeSec > 0) rec.dbMtimeSec = diskMeta.dbMtimeSec;
  if (diskMeta?.dbSize > 0) rec.dbSize = diskMeta.dbSize;
}

export async function resolveHeavyTrajectoryRollupRecord({
  id,
  client,
  usageCore,
  diskHit,
  sanitizeUsageRecord,
  summaryStub,
  stepCount,
  isForkConv,
  effSubagent,
  effParentId,
  workspace,
  diskMeta,
}) {
  const peek = typeof client?.call === 'function'
    ? await client.call('PeekContextState', { cascadeId: id }).catch(() => null)
    : null;
  const metaPack = (typeof client?.call === 'function' || typeof client?._fetchMetadataOnly === 'function')
    ? await fetchFullGeneratorMetadata(client, id).catch(() => null)
    : null;
  const fetchedGms = Array.isArray(metaPack?.trajectory?.generatorMetadata)
    ? metaPack.trajectory.generatorMetadata
    : [];
  const heavySteps = Math.max(
    stepCount,
    Number(peek?.stepCount || 0) || 0,
    Number(metaPack?.numTotalSteps || 0) || 0
  );
  const diskSteps = Number(diskHit?.stepCount ?? diskHit?.record?.stepCount ?? 0) || 0;
  if (fetchedGms.length === 0 && diskHit?.record?.days && diskSteps === heavySteps) {
    const cleanHeavyRec = sanitizeUsageRecord(id, diskHit.record);
    applyRecordMeta(cleanHeavyRec, workspace, effParentId, diskMeta);
    return {
      id,
      mode: 'full',
      heavyCircuitOpen: true,
      subagent: isForkConv ? false : Boolean(cleanHeavyRec.subagent || effSubagent),
      ...(effParentId ? { parentId: effParentId } : {}),
      ...(workspace ? { workspace } : {}),
      record: cleanHeavyRec,
    };
  }
  const heavyRec = usageCore.analyzeTrajectoryForUsage(
    {
      numTotalSteps: heavySteps,
      numTotalGeneratorMetadata: fetchedGms.length,
      trajectory: { cascadeId: id, steps: [], generatorMetadata: fetchedGms },
    },
    { ...summaryStub, stepCount: heavySteps },
    id
  );
  applyRecordMeta(heavyRec, workspace, effParentId, diskMeta);
  return {
    id,
    mode: 'full',
    heavyCircuitOpen: true,
    subagent: isForkConv ? false : effSubagent,
    ...(effParentId ? { parentId: effParentId } : {}),
    ...(workspace ? { workspace } : {}),
    record: heavyRec,
  };
}

export async function fetchFullGeneratorMetadata(client, id) {
  if (typeof client._fetchMetadataOnly === 'function') {
    return await client._fetchMetadataOnly(id);
  }
  const allItems = [];
  let curOffset = 0;
  let totalGm = null;
  let totalSteps = 0;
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
    if (page?.numTotalSteps !== undefined && page?.numTotalSteps !== null) {
      totalSteps = Math.max(totalSteps, Number(page.numTotalSteps) || 0);
    }
    if (!chunk.length) break;
    allItems.push(...chunk);
    curOffset += chunk.length;
    if (totalGm !== null && curOffset >= totalGm) break;
  }
  return {
    numTotalSteps: totalSteps,
    numTotalGeneratorMetadata: totalGm !== null ? totalGm : allItems.length,
    trajectory: { cascadeId: id, steps: [], generatorMetadata: allItems },
  };
}
