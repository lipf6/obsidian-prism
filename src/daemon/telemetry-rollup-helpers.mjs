// Obsidian Prism 遥测账本汇总纯辅助模块（本地会话探测、子代理登记、摘要时间/工作区与父引用解析）
import path from 'node:path';
import { createReadStream } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { StringDecoder } from 'node:string_decoder';
import fsSafe from '../utils/fs-safe.cjs';
import { isEphemeralFork } from '../../vendor/pulse-dashboard/sidecars/panel/ephemeral-fork.mjs';
import { GUID_RE, LOCAL_COLD_WAKEUP_CAP, USAGE_CACHE_MAX_SCOPES } from './constants.mjs';
import { normalizeUsageScopeKey, hasRealUsageRecord, sanitizeUsageRecord } from './telemetry-scope.mjs';

export const MAX_TRANSCRIPT_BYTES = 64 * 1024 * 1024;
export const MAX_TRANSCRIPT_LINE_BYTES = 512 * 1024;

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

export function buildRollupSummaryStub({
  stepCount,
  lastModifiedSec,
  createdSec,
  effParentId,
  effRootId,
  effSubagent,
  workspaces,
}) {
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
  return { wsMeta, summaryStub };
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
  tel = null,
  scopeKey = 'local',
  lastModifiedSec = 0,
  allowDiskCache = false,
  writeMeta = null,
  putUsageDiskCache = null,
  homeDir = undefined,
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
  if (
    fetchedGms.length === 0 &&
    diskHit?.record?.days &&
    diskSteps === heavySteps &&
    (diskSteps === 0 || hasRealUsageRecord(diskHit.record))
  ) {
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
  if (fetchedGms.length === 0 && scopeKey === 'local' && !isForkConv) {
    const txRec = await analyzeLocalTranscriptForUsage(id, {
      stepCount: heavySteps,
      lastModifiedSec,
      subagent: effSubagent,
      workspace,
      parentId: effParentId,
      homeDir: homeDir || tel?._localConversationHomeDir || undefined,
    }).catch(() => null);
    if (txRec && hasRealUsageRecord(txRec)) {
      applyRecordMeta(txRec, workspace, effParentId, diskMeta);
      if (allowDiskCache && typeof putUsageDiskCache === 'function' && tel) {
        putUsageDiskCache(
          tel,
          id,
          Math.max(heavySteps, txRec.stepCount),
          Math.max(lastModifiedSec, txRec.lastModifiedSec),
          txRec,
          scopeKey,
          writeMeta
        );
      }
      return {
        id,
        mode: 'full',
        heavyCircuitOpen: true,
        subagent: effSubagent,
        ...(effParentId ? { parentId: effParentId } : {}),
        ...(txRec.workspace ? { workspace: txRec.workspace } : {}),
        record: txRec,
      };
    }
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
  if (allowDiskCache && typeof putUsageDiskCache === 'function' && tel && hasRealUsageRecord(heavyRec)) {
    putUsageDiskCache(
      tel,
      id,
      Math.max(heavySteps, heavyRec.stepCount || 0),
      Math.max(lastModifiedSec, heavyRec.lastModifiedSec || 0),
      heavyRec,
      scopeKey,
      writeMeta
    );
  }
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

const pad2 = (v) => (v < 10 ? `0${v}` : String(v));
const toFinNum = (v) => {
  const n = typeof v === 'number' || typeof v === 'bigint' || typeof v === 'string' ? Number(v) : 0;
  return Number.isFinite(n) ? n : 0;
};

export async function resolveLocalTranscriptPath(id, homeDir = homedir()) {
  const cid = String(id || '').trim().toLowerCase();
  if (!homeDir || typeof homeDir !== 'string' || !GUID_RE.test(cid)) return null;
  const geminiRoot = path.join(homeDir, '.gemini');
  const rawBase = path.join(geminiRoot, 'antigravity');
  const base = resolveTrustedWindowsGeminiRootJunction(rawBase, { homeDir }) || rawBase;
  const brainDir = path.join(base, 'brain');
  const convDir = path.join(brainDir, cid);
  const sysDir = path.join(convDir, '.system_generated');
  const logsDir = path.join(sysDir, 'logs');
  if (
    !(await lstatSafe(geminiRoot, true)) ||
    !(await lstatSafe(base, true)) ||
    !(await lstatSafe(brainDir, true)) ||
    !(await lstatSafe(convDir, true)) ||
    !(await lstatSafe(sysDir, true)) ||
    !(await lstatSafe(logsDir, true))
  ) {
    return null;
  }
  const filePath = path.join(logsDir, 'transcript.jsonl');
  try {
    const st = await lstat(filePath);
    if (st.isSymbolicLink() || !st.isFile()) return null;
    return {
      path: filePath,
      size: Number(st.size || 0),
      mtimeMs: Number(st.mtimeMs || 0),
    };
  } catch {
    return null;
  }
}

export async function analyzeLocalTranscriptForUsage(id, opts = {}) {
  const {
    stepCount = 0,
    lastModifiedSec = 0,
    subagent = false,
    workspace = '',
    parentId = '',
    homeDir = homedir(),
    transcriptInfo = null,
  } = opts || {};
  const info = transcriptInfo || (await resolveLocalTranscriptPath(id, homeDir));
  if (!info || !info.path) return null;
  const maxFileBytes = Number.isFinite(Number(opts?.maxFileBytes)) && Number(opts.maxFileBytes) > 0 ? Number(opts.maxFileBytes) : MAX_TRANSCRIPT_BYTES;
  const maxLineBytes = Number.isFinite(Number(opts?.maxLineBytes)) && Number(opts.maxLineBytes) > 0 ? Number(opts.maxLineBytes) : MAX_TRANSCRIPT_LINE_BYTES;
  if (Number(info.size || 0) > maxFileBytes) return null;

  const days = {};
  let calls = 0;
  let maxStepIdx = -1;
  let maxTsSec = 0;
  const fallbackTsMs = lastModifiedSec > 0 ? lastModifiedSec * 1000 : info.mtimeMs;

  const processLine = (rawLine) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (!line || line[0] !== '{') return;
    if (!line.includes('input_tokens') && !line.includes('output_tokens')) return;
    let o;
    try { o = JSON.parse(line); } catch { return; }
    if (!o || typeof o !== 'object') return;
    const i0 = toFinNum(o.input_tokens);
    const cr = toFinNum(o.cache_read_tokens);
    const cw = toFinNum(o.cache_write_tokens);
    const o0 = toFinNum(o.output_tokens);
    const tot = i0 + cr + cw + o0;
    if (tot <= 0 && !i0 && !o0) return;
    if (Number.isSafeInteger(o.step_index) && o.step_index >= 0 && o.step_index > maxStepIdx) maxStepIdx = o.step_index;
    const parsedTs = o.created_at ? Date.parse(o.created_at) : 0;
    const tsMs = Number.isFinite(parsedTs) && parsedTs > 0 ? parsedTs : fallbackTsMs;
    if (!tsMs || !Number.isFinite(tsMs) || tsMs <= 0) return;
    const d = new Date(tsMs);
    const dk = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const model = o.model ? String(o.model).trim() || 'unknown' : 'unknown';
    const day = (days[dk] ||= { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, calls: 0, hours: new Array(24).fill(0), models: {} });
    const mod = (day.models[model] ||= { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, calls: 0 });
    for (const bucket of [day, mod]) {
      bucket.calls += 1;
      bucket.input += i0;
      bucket.output += o0;
      bucket.cacheRead += cr;
      bucket.cacheWrite += cw;
      bucket.total += tot;
    }
    day.hours[d.getHours()] = (day.hours[d.getHours()] || 0) + 1;
    calls += 1;
    const tsSecVal = Math.floor(tsMs / 1000);
    if (tsSecVal > maxTsSec) maxTsSec = tsSecVal;
  };

  const stream = createReadStream(info.path, { highWaterMark: 64 * 1024 });
  const decoder = new StringDecoder('utf8');
  let pendingParts = [];
  let pendingBytes = 0;
  let skippingLongLine = false;
  let totalBytes = 0;
  let abortedForSize = false;
  try {
    for await (const rawChunk of stream) {
      const chunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk);
      totalBytes += chunk.length;
      if (totalBytes > maxFileBytes) { abortedForSize = true; break; }
      let start = 0;
      while (start < chunk.length) {
        const nl = chunk.indexOf(0x0a, start);
        if (nl === -1) {
          if (!skippingLongLine) {
            const tail = chunk.subarray(start);
            if (pendingBytes + tail.length > maxLineBytes) { pendingParts = []; pendingBytes = 0; skippingLongLine = true; }
            else { pendingParts.push(tail); pendingBytes += tail.length; }
          }
          break;
        }
        const seg = chunk.subarray(start, nl);
        start = nl + 1;
        if (skippingLongLine) { skippingLongLine = false; continue; }
        if (pendingBytes + seg.length > maxLineBytes) { pendingParts = []; pendingBytes = 0; continue; }
        const fullBuf = pendingParts.length ? (pendingParts.push(seg), Buffer.concat(pendingParts, pendingBytes + seg.length)) : seg;
        pendingParts = [];
        pendingBytes = 0;
        processLine(decoder.write(fullBuf) + decoder.end());
      }
    }
    if (!abortedForSize && !skippingLongLine && pendingBytes > 0 && pendingBytes <= maxLineBytes) {
      const tailBuf = pendingParts.length > 1 ? Buffer.concat(pendingParts, pendingBytes) : pendingParts[0];
      processLine(decoder.write(tailBuf) + decoder.end());
    }
  } finally {
    pendingParts = [];
    stream.destroy();
  }
  if (abortedForSize) return null;

  if (calls === 0) return null;
  return {
    cascadeId: String(id),
    stepCount: Math.max(Number(stepCount || 0), maxStepIdx + 1),
    lastModifiedSec: Math.max(Number(lastModifiedSec || 0), maxTsSec, Math.floor((info.mtimeMs || 0) / 1000)),
    gmCount: calls,
    subagent: Boolean(subagent),
    workspace: String(workspace || ''),
    parentId: String(parentId || ''),
    calls,
    days,
  };
}

export async function resolveLocalTranscriptRollupRecord(ctx, onlyIfLarge = false) {
  const {
    tel,
    id,
    stepCount = 0,
    lastModifiedSec = 0,
    isForkConv = false,
    effSubagent = false,
    effParentId = '',
    workspace = '',
    diskMeta = null,
    scopeKey = 'local',
    allowDiskCache = false,
    writeMeta = null,
    putUsageDiskCache = null,
  } = ctx || {};
  if (scopeKey !== 'local' || isForkConv) return null;
  const homeDir = tel?._localConversationHomeDir || undefined;
  const tInfo = await resolveLocalTranscriptPath(id, homeDir);
  if (!tInfo) return null;
  if (onlyIfLarge && tInfo.size < 4 * 1024 * 1024 && stepCount < 1000) return null;
  const rec = await analyzeLocalTranscriptForUsage(id, {
    stepCount,
    lastModifiedSec,
    subagent: effSubagent,
    workspace,
    parentId: effParentId,
    homeDir,
    transcriptInfo: tInfo,
  });
  if (!rec || !hasRealUsageRecord(rec)) return null;
  applyRecordMeta(rec, workspace, effParentId, diskMeta);
  if (allowDiskCache && typeof putUsageDiskCache === 'function' && tel) {
    putUsageDiskCache(
      tel,
      id,
      Math.max(stepCount, rec.stepCount),
      Math.max(lastModifiedSec, rec.lastModifiedSec),
      rec,
      scopeKey,
      writeMeta
    );
  }
  return {
    id,
    mode: 'full',
    subagent: effSubagent,
    ...(effParentId ? { parentId: effParentId } : {}),
    ...(rec.workspace ? { workspace: rec.workspace } : {}),
    record: rec,
  };
}

export async function enrichLocalDiskSummaries(tel, scopeKey, entry, list, byId, getUsageDiskCacheScope) {
  let incomplete = false;
  const subMap = getDiscoveredSubagents(tel, scopeKey);
  const allowLocalDiskScan = scopeKey === 'local' && (!entry || entry._usageScopeVerified === true);
  if (allowLocalDiskScan) {
    try {
      const diskCache = getUsageDiskCacheScope(tel, scopeKey, false);
      const localRes = await tel.discoverLocalAppConversations();
      if (localRes?.errors || !Array.isArray(localRes?.conversations)) incomplete = true;
      const coldCandidates = [];
      for (const localEntry of localRes?.conversations || []) {
        const lid = String(localEntry?.id || '').toLowerCase();
        if (!GUID_RE.test(lid)) continue;
        const hasDbMtime = Number.isFinite(localEntry?.dbMtimeMs) && localEntry.dbMtimeMs > 0;
        const rawMtimeMs = hasDbMtime ? localEntry.dbMtimeMs : Number.isFinite(localEntry?.mtimeMs) ? localEntry.mtimeMs : 0;
        const mtimeSec = rawMtimeMs > 0 ? Math.floor(rawMtimeMs / 1000) : 0;
        const dbSize = Number.isFinite(localEntry?.dbSize) && localEntry.dbSize > 0 ? Math.floor(localEntry.dbSize) : 0;
        const knownSub = subMap?.get(lid) || null;
        const diskHit = diskCache.get(lid) || null;
        const diskUnchanged = Boolean(
          diskHit &&
            diskHit.record?.days &&
            ((diskHit.dbMtimeSec > 0 && diskHit.dbSize > 0 && mtimeSec > 0 && dbSize > 0 && diskHit.dbMtimeSec === mtimeSec && diskHit.dbSize === dbSize) ||
              (dbSize === 0 && diskHit.lastModifiedSec > 0 && mtimeSec > 0 && diskHit.lastModifiedSec === mtimeSec) ||
              (!diskHit.dbSize && diskHit.lastModifiedSec > 0 && mtimeSec > 0 && mtimeSec <= diskHit.lastModifiedSec))
        );
        const existingItem = byId.get(lid);
        if (existingItem) {
          if (mtimeSec > 0 && !existingItem.dbMtimeSec) existingItem.dbMtimeSec = mtimeSec;
          if (dbSize > 0 && !existingItem.dbSize) existingItem.dbSize = dbSize;
          const sameRpcMod = Boolean(
            diskHit && diskHit.record?.days && existingItem.lastModifiedSec > 0 && diskHit.lastModifiedSec === existingItem.lastModifiedSec && (diskHit.stepCount > 0 || hasRealUsageRecord(diskHit.record))
          );
          if (existingItem.stepCount === 0 && (diskUnchanged || sameRpcMod)) {
            existingItem.stepCount = Math.max(0, Number(diskHit.stepCount || diskHit.record?.stepCount || 0));
            existingItem.diskUnchanged = true;
          }
          continue;
        }
        const needsWsHeal = Boolean(
          diskHit && !diskHit.wsResolved && hasRealUsageRecord(diskHit.record) && !String(diskHit.record?.workspace || '').trim() && !knownSub?.workspace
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
      coldCandidates.sort((a, b) => Number(Boolean(a.knownSub)) - Number(Boolean(b.knownSub)) || (b.mtimeSec || 0) - (a.mtimeSec || 0));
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
    } catch { incomplete = true; }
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
  return incomplete;
}
