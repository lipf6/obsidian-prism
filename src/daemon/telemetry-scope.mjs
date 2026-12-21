// Obsidian Prism 遥测 Scope 归一化、远程环境隔离与 Renderer LS-RPC 路由纯函数（无原型 Mixin，供 TelemetrySubsystem 调用）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  buildRendererRpcExpression,
  buildRendererRpcCallExpression,
  extractModelLabelMap,
  extractModelEnums,
  normalizeRendererUserStatus,
  normalizeRendererSummaries,
  normalizeRendererTrajectory,
} from '../../vendor/pulse-dashboard/sidecars/panel/renderer-rpc-adapter.mjs';
import { quotaAccountHash, QUOTA_ACCOUNT_ROUTE_STORAGE } from './quota-guard.mjs';
import { FORBIDDEN_SCOPE_SEGMENTS, RPC_ROUTE_STORAGE } from './constants.mjs';
import serviceLocale from '../utils/service-locale.cjs';
import storageMessages from '../utils/service-messages-storage.cjs';

const { resolveServiceLocale } = serviceLocale;
const { getStorageMessage } = storageMessages;

export const HEAVY_TRAJECTORY_DB_BYTES = 50 * 1024 * 1024;
export const HEAVY_TRAJECTORY_RPC_MS = 1200;
const HEAVY_STAT_TTL_MS = 60_000;

export function markHeavyTrajectory(tel, cascadeId, reason = '') {
  const cid = String(cascadeId || '').trim().toLowerCase();
  if (!cid || !tel || typeof tel !== 'object') return false;
  if (!(tel._heavyTrajectoryIds instanceof Set)) tel._heavyTrajectoryIds = new Set();
  const isNew = !tel._heavyTrajectoryIds.has(cid);
  tel._heavyTrajectoryIds.add(cid);
  if (isNew && typeof tel.log === 'function') {
    tel.log(`[telemetry] Heavy trajectory circuit opened for ${cid} (${reason || 'threshold'})`);
  }
  return isNew;
}

export function isHeavyTrajectory(tel, cascadeId, { dbSize = 0, conversationsDir = '' } = {}) {
  const cid = String(cascadeId || '').trim().toLowerCase();
  if (!cid || !tel || typeof tel !== 'object') return false;
  if (tel._heavyTrajectoryIds instanceof Set && tel._heavyTrajectoryIds.has(cid)) return true;
  const knownBytes = Number(dbSize || 0);
  if (Number.isFinite(knownBytes) && knownBytes > HEAVY_TRAJECTORY_DB_BYTES) {
    markHeavyTrajectory(tel, cid, `db=${Math.round(knownBytes / 1048576)}MB`);
    return true;
  }
  if (tel._disableHeavyDiskStat === true) return false;
  const convDir = conversationsDir || tel._conversationsDir || path.join(os.homedir(), '.gemini', 'antigravity', 'conversations');
  if (!convDir || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(cid)) return false;
  if (!(tel._heavyDbStatCache instanceof Map)) tel._heavyDbStatCache = new Map();
  const now = Date.now();
  const cached = tel._heavyDbStatCache.get(cid);
  if (cached && now - cached.at < HEAVY_STAT_TTL_MS) return cached.heavy;
  let heavy = false;
  try {
    const st = fs.lstatSync(path.join(convDir, `${cid}.db`));
    if (st && !st.isSymbolicLink() && st.isFile() && st.size > HEAVY_TRAJECTORY_DB_BYTES) {
      heavy = true;
      markHeavyTrajectory(tel, cid, `db=${Math.round(st.size / 1048576)}MB`);
    }
  } catch {}
  tel._heavyDbStatCache.delete(cid);
  tel._heavyDbStatCache.set(cid, { at: now, heavy });
  while (tel._heavyDbStatCache.size > 256) tel._heavyDbStatCache.delete(tel._heavyDbStatCache.keys().next().value);
  return heavy;
}

function sanitizeScopeSegment(raw) {
  let s = String(raw || '').trim();
  if (!s) return '';
  try {
    s = decodeURIComponent(s);
  } catch {}
  if (/^[0-9a-f]{8,}$/i.test(s) && s.length % 2 === 0 && s.length <= 512) {
    try {
      const decoded = Buffer.from(s, 'hex').toString('utf8');
      if (decoded.startsWith('{') && decoded.endsWith('}')) {
        const parsed = JSON.parse(decoded);
        const hostCand = parsed?.hostName || parsed?.host || parsed?.authority || '';
        if (typeof hostCand === 'string' && hostCand.trim()) s = hostCand.trim();
      }
    } catch {}
  }
  const clean = s
    .toLowerCase()
    .replace(/[^a-z0-9._:@-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (!clean || FORBIDDEN_SCOPE_SEGMENTS.has(clean)) return '';
  return clean;
}

export function extractScopeKeyFromUri(rawUri) {
  let s = String(rawUri || '').trim();
  if (!s) return '';
  try {
    s = decodeURIComponent(s);
  } catch {}
  const qm = s.match(/[?&#]remoteAuthority=([^&#\s]+)/i);
  let match = null;
  if (qm && qm[1]) {
    match = qm[1].match(/^(?:vscode-remote:\/\/)?([a-z0-9_-]+)\+([^/&#?\s]+)/i);
  } else if (/^vscode-remote:\/\//i.test(s)) {
    match = s.match(/^vscode-remote:\/\/([a-z0-9_-]+)\+([^/&#?\s]+)/i);
  } else {
    match = s.match(
      /^(ssh-remote|wsl|dev-container|attached-container|codespaces|tunnel|k8s-container|vsonline)\+([^/&#?\s]+)(?=[/?&#]|$)/i
    );
  }
  if (!match || !match[1] || !match[2]) return '';
  const kind = sanitizeScopeSegment(match[1]);
  const target = sanitizeScopeSegment(match[2]);
  if (!kind || !target) return '';
  if (kind === 'ssh-remote') return `ssh:${target}`;
  const combined = sanitizeScopeSegment(`${kind}-${target}`);
  return combined ? `remote:${combined}` : '';
}

export function extractScopeKeyFromTitle(rawTitle) {
  const s = String(rawTitle || '').trim();
  if (!s) return '';
  const sshMatch = s.match(/\[SSH:\s*([^\]]+)\]/i);
  if (sshMatch && sshMatch[1]) {
    const host = sanitizeScopeSegment(sshMatch[1]);
    return host ? `ssh:${host}` : '';
  }
  const remMatch = s.match(/\[(WSL|Dev Container|Codespaces|Tunnel|Remote):\s*([^\]]+)\]/i);
  if (remMatch && remMatch[1] && remMatch[2]) {
    const combined = sanitizeScopeSegment(`${remMatch[1]}-${remMatch[2]}`);
    return combined ? `remote:${combined}` : '';
  }
  return '';
}

export function normalizeUsageScopeKey(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const low = s.toLowerCase();
  if (low === 'local') return 'local';
  if (low.startsWith('ssh:')) {
    const host = sanitizeScopeSegment(s.slice(4));
    return host ? `ssh:${host}` : '';
  }
  if (low.startsWith('remote:')) {
    const id = sanitizeScopeSegment(s.slice(7));
    return id ? `remote:${id}` : '';
  }
  const fromUri = extractScopeKeyFromUri(s);
  if (fromUri) return fromUri;
  const fromTitle = extractScopeKeyFromTitle(s);
  if (fromTitle) return fromTitle;
  return '';
}

export function inferRemoteScopeFromSummariesOrItems(records) {
  if (!Array.isArray(records) || records.length === 0) return '';
  let remoteScope = '';
  let remoteCount = 0;
  let localFileCount = 0;
  for (const item of records) {
    if (!item || typeof item !== 'object') continue;
    const uris = [];
    if (Array.isArray(item.workspaces)) {
      for (const w of item.workspaces) {
        if (typeof w === 'string' && w) uris.push(w);
        else if (w && typeof w === 'object') {
          const u = w.workspaceFolderAbsoluteUri || w.gitRootAbsoluteUri || w.uri || w.path || '';
          if (u) uris.push(String(u));
        }
      }
    }
    for (const single of [item.workspaceUri, item.workspacePath, item.workspace]) {
      if (typeof single === 'string' && single) uris.push(single);
    }
    let itemRemote = '';
    let itemLocal = false;
    for (const u of uris) {
      const sc = extractScopeKeyFromUri(u);
      if (sc) {
        itemRemote = sc;
        break;
      }
      if (/^file:\/\//i.test(u) || /^[a-z]:[\\/]/i.test(u)) {
        itemLocal = true;
      }
    }
    if (itemRemote) {
      if (!remoteScope) remoteScope = itemRemote;
      remoteCount += 1;
    } else if (itemLocal) {
      localFileCount += 1;
    }
  }
  if (remoteScope && remoteCount > 0 && remoteCount >= localFileCount) {
    return remoteScope;
  }
  return '';
}

export function resolveUsageScopeKey({ explicitScopeKey = '', entry = null, items = null, summaries = null } = {}) {
  const explicit = normalizeUsageScopeKey(explicitScopeKey);
  if (explicit && explicit !== 'local') return explicit;
  if (entry && typeof entry === 'object') {
    const fromDetected = normalizeUsageScopeKey(entry.detectedScopeKey || entry.scopeKey || '');
    if (fromDetected && fromDetected !== 'local') return fromDetected;
    const fromUrl = extractScopeKeyFromUri(entry.url);
    if (fromUrl) return fromUrl;
    const fromTitle = extractScopeKeyFromTitle(entry.title);
    if (fromTitle) return fromTitle;
  }
  const fromItems = inferRemoteScopeFromSummariesOrItems(items);
  if (fromItems) return fromItems;
  const fromSums = inferRemoteScopeFromSummariesOrItems(summaries);
  if (fromSums) return fromSums;
  if (explicit === 'local') return 'local';
  return 'local';
}

export function sanitizeUsageRecord(id, record) {
  if (!record || typeof record !== 'object') return record;
  const self = String(id || record.cascadeId || '').trim().toLowerCase();
  if (!self) return record;
  const pid = String(record.parentId || '').trim().toLowerCase();
  const rid = String(record.rootId || '').trim().toLowerCase();
  const rcid = String(record.rootConversationId || '').trim().toLowerCase();
  const selfParent = Boolean(pid && pid === self);
  const selfRoot = Boolean(rid && rid === self);
  const selfRootConv = Boolean(rcid && rcid === self);
  if (!selfParent && !selfRoot && !selfRootConv) return record;
  const clean = { ...record };
  if (selfParent) clean.parentId = '';
  if (selfRoot) delete clean.rootId;
  if (selfRootConv) delete clean.rootConversationId;
  if (!String(clean.parentId || '').trim()) clean.subagent = false;
  return clean;
}

export function hasRealUsageRecord(record) {
  if (!record || typeof record !== 'object' || !record.days || typeof record.days !== 'object') return false;
  if (Number(record.calls || 0) > 0) return true;
  for (const d of Object.values(record.days)) {
    if (!d || typeof d !== 'object') continue;
    if (Number(d.total || d.tokens || 0) > 0 || Number(d.calls || 0) > 0) return true;
  }
  return false;
}

export function resolveEntryScopeKey(entry) {
  if (!entry || typeof entry !== 'object') return 'local';
  return resolveUsageScopeKey({ entry });
}

export function getRendererRpcCandidates(tel, opts = null) {
  const preferredEntry = opts?.preferredEntry || null;
  const explicitScope = normalizeUsageScopeKey(opts?.scopeKey || '');
  const preferredValid = Boolean(
    preferredEntry &&
      preferredEntry.session &&
      !preferredEntry.session.closed &&
      !/^(?:devtools|chrome(?:-extension)?|about|agy-(?:mcp-app|browser-stream|favicon)):/i.test(String(preferredEntry.url || ''))
  );
  if (opts?.strictEntry === true) {
    return preferredValid ? [preferredEntry] : [];
  }
  const targetScope = explicitScope || (preferredValid ? resolveEntryScopeKey(preferredEntry) : '');
  const out = [];
  if (preferredValid) out.push(preferredEntry);
  const others = [];
  const sessions = tel._getSessions();
  if (sessions && typeof sessions.values === 'function') {
    for (const entry of sessions.values()) {
      if (!entry || entry === preferredEntry || !entry.session || entry.session.closed) continue;
      const url = String(entry.url || '');
      if (/^(?:devtools|chrome(?:-extension)?|about|agy-(?:mcp-app|browser-stream|favicon)):/i.test(url)) continue;
      const entryScope = resolveEntryScopeKey(entry);
      if (targetScope && entryScope !== targetScope) continue;
      const isLocalHost = /^https?:\/\/(?:127\.0\.0\.1|localhost)(?::\d+)?\//i.test(url);
      const isLocalScope = entryScope === 'local';
      others.push({
        entry,
        score: (isLocalScope ? 4 : 0) + (isLocalHost ? 2 : 0) + (entry.healthyStreak > 0 ? 1 : 0),
      });
    }
  }
  others.sort((a, b) => b.score - a.score);
  for (const x of others) out.push(x.entry);
  return out;
}

export function createScopedRendererClient(tel, entry, scopeKey, extraOpts = null) {
  const safeScope = normalizeUsageScopeKey(scopeKey) || 'local';
  const isRemoteScope = /^(?:ssh|remote|wsl|dev-container):/i.test(safeScope);
  const routeOpts = {
    preferredEntry: entry,
    scopeKey: safeScope,
    ...(extraOpts?.strictEntry ? { strictEntry: true } : {}),
  };
  const isSettledStatus = (st) =>
    st === 1 ||
    st === 'CASCADE_RUN_STATUS_1' ||
    /IDLE|DONE|COMPLETED|CANCELLED|CANCELED|STOPPED|FAILED|ERROR/i.test(String(st || ''));
  const buildSummaryStamp = (summary) => {
    if (!summary || typeof summary !== 'object') return '';
    const lm = summary.lastModifiedTime;
    const lmStr =
      typeof lm === 'string' || typeof lm === 'number' || typeof lm === 'bigint'
        ? String(lm)
        : lm && typeof lm === 'object'
          ? `${lm.seconds ?? ''}:${lm.nanos ?? 0}`
          : '';
    const sc = summary.stepCount ?? summary.numTotalSteps ?? '';
    return lmStr || sc !== '' ? `${lmStr}|${sc}` : '';
  };
  return {
    server: { port: 0, csrf: '', pid: 0, mode: 'renderer-proxy', scopeKey: safeScope },
    discover() { return this.server; },
    call: (method, body = {}) => {
      if (!isRemoteScope || method !== 'GetAllCascadeTrajectories') {
        return tel.invokeRendererLsRpc(method, body, routeOpts);
      }
      const effectiveBody = { ...(body && typeof body === 'object' ? body : {}), excludeSubtrajectories: true, remote: true };
      const cacheKey = `${safeScope}::${entry?.pageId || ''}`;
      if (!(tel._scopedSummariesCache instanceof Map)) tel._scopedSummariesCache = new Map();
      if (!(tel._scopedSummariesInFlight instanceof Map)) tel._scopedSummariesInFlight = new Map();
      const bypass = Boolean(effectiveBody.force);
      const hit = !bypass && tel._scopedSummariesCache.get(cacheKey);
      if (hit && Date.now() - hit.at < 30000) return Promise.resolve(hit.data);
      const inFlight = !bypass && tel._scopedSummariesInFlight.get(cacheKey);
      if (inFlight) return inFlight;
      const req = tel
        .invokeRendererLsRpc(method, effectiveBody, routeOpts)
        .then((data) => {
          if (tel._scopedSummariesInFlight.get(cacheKey) === req) {
            tel._scopedSummariesCache.delete(cacheKey);
            tel._scopedSummariesCache.set(cacheKey, { at: Date.now(), data });
            while (tel._scopedSummariesCache.size > 16) tel._scopedSummariesCache.delete(tel._scopedSummariesCache.keys().next().value);
          }
          return data;
        })
        .finally(() => {
          if (tel._scopedSummariesInFlight.get(cacheKey) === req) tel._scopedSummariesInFlight.delete(cacheKey);
        });
      tel._scopedSummariesInFlight.set(cacheKey, req);
      return req;
    },
    trajectory: async (cascadeId, trajOpts = null) => {
      const cid = String(cascadeId || '').trim().toLowerCase();
      if (!cid) return tel.invokeRendererLsRpc('GetCascadeTrajectory', { cascadeId }, routeOpts);
      const bypassCache = Boolean(trajOpts && typeof trajOpts === 'object' && (trajOpts.force || trajOpts.freshContext));
      const sumStamp = buildSummaryStamp(trajOpts?.summary || null);
      const cacheKey = `${safeScope}::${entry?.pageId || ''}::${cid}`;
      if (!(tel._scopedTrajCache instanceof Map)) tel._scopedTrajCache = new Map();
      if (!(tel._scopedTrajInFlight instanceof Map)) tel._scopedTrajInFlight = new Map();
      const resolveTtl = (hit) => {
        if (isSettledStatus(hit.data?.status)) return sumStamp && hit.sumStamp && sumStamp === hit.sumStamp ? 60000 : (isRemoteScope ? 30000 : 20000);
        const steps = Number(hit.data?.numTotalSteps ?? hit.data?.trajectory?.steps?.length ?? 0) || 0;
        if (steps >= 200) return isRemoteScope ? 30000 : 20000;
        if (steps >= 80) return isRemoteScope ? 20000 : 12000;
        return isRemoteScope ? 15000 : 4000;
      };
      const now = Date.now();
      let cachedHit = null;
      const existingHit = tel._scopedTrajCache.get(cacheKey) || null;
      if (isHeavyTrajectory(tel, cid, { dbSize: Number(trajOpts?.dbSize || trajOpts?.summary?.dbSize || 0), conversationsDir: trajOpts?.conversationsDir || '' })) {
        const peek = await tel.invokeRendererLsRpc('PeekContextState', { cascadeId }, routeOpts).catch(() => null);
        const heavyGms = [];
        let heavyTotalGm = null;
        let heavyGmSteps = 0;
        let gmOffset = 0;
        for (let gmPage = 0; gmPage < 64; gmPage += 1) {
          const page = await tel
            .invokeRendererLsRpc(
              'GetCascadeTrajectoryGeneratorMetadata',
              { cascadeId, generatorMetadataOffset: gmOffset, includeMessages: false },
              routeOpts
            )
            .catch(() => null);
          const chunk = page?.generatorMetadata || page?.generatorMetadatas || [];
          if (page?.numTotalGeneratorMetadata !== undefined && page?.numTotalGeneratorMetadata !== null) {
            heavyTotalGm = Number(page.numTotalGeneratorMetadata);
          }
          if (page?.numTotalSteps !== undefined && page?.numTotalSteps !== null) {
            heavyGmSteps = Math.max(heavyGmSteps, Number(page.numTotalSteps) || 0);
          }
          if (!Array.isArray(chunk) || chunk.length === 0) break;
          heavyGms.push(...chunk);
          gmOffset += chunk.length;
          if (heavyTotalGm !== null && gmOffset >= heavyTotalGm) break;
        }
        const base = existingHit?.data && typeof existingHit.data === 'object' ? existingHit.data : null;
        const baseGms = Array.isArray(base?.trajectory?.generatorMetadata) ? base.trajectory.generatorMetadata : [];
        const gms = heavyGms.length > 0 ? heavyGms : baseGms;
        const heavySteps = Number(peek?.stepCount ?? Math.max(heavyGmSteps, Number(base?.numTotalSteps ?? trajOpts?.summary?.stepCount ?? 0) || 0)) || 0;
        return {
          ...(base || {}),
          heavyCircuitOpen: true,
          status: peek?.status ?? base?.status ?? trajOpts?.summary?.status ?? '',
          numTotalSteps: heavySteps,
          numTotalGeneratorMetadata: heavyGms.length > 0 ? (heavyTotalGm ?? heavyGms.length) : (base?.numTotalGeneratorMetadata ?? gms.length),
          ...(peek?.contextWindowUsage ? { contextWindowUsage: peek.contextWindowUsage } : {}),
          ...(Array.isArray(peek?.compactedAtStepIndices) ? { compactedAtStepIndices: peek.compactedAtStepIndices } : {}),
          trajectory: {
            ...(base?.trajectory || {}),
            cascadeId,
            steps: [],
            generatorMetadata: gms,
          },
        };
      }
      if (!bypassCache) {
        const hit = existingHit;
        if (hit) {
          cachedHit = hit;
          const stampChanged = Boolean(sumStamp && hit.sumStamp && sumStamp !== hit.sumStamp);
          const ttl = resolveTtl(hit);
          const age = now - hit.at;
          if (!stampChanged && age < ttl) {
            let peekChanged = false;
            const settled = isSettledStatus(hit.data?.status);
            const canPeek = age >= (isRemoteScope ? 12000 : 3500) && (!hit.peekAt || now - hit.peekAt >= (settled ? (isRemoteScope ? 12000 : 3500) : (isRemoteScope ? 12000 : 3000)));
            if (canPeek) {
              hit.peekAt = now;
              try {
                const peek = await tel.invokeRendererLsRpc('PeekContextState', { cascadeId }, routeOpts);
                if (peek && typeof peek === 'object') {
                  const pSteps = Number(peek.stepCount ?? hit.data?.rawTotalSteps ?? hit.data?.numTotalSteps ?? 0) || 0;
                  const cSteps = Number(hit.data?.rawTotalSteps ?? hit.data?.numTotalSteps ?? hit.data?.trajectory?.steps?.length ?? 0) || 0;
                  const pCwu = peek.contextWindowUsage ? `${peek.contextWindowUsage.estimatedTokensUsed ?? ''}:${peek.contextWindowUsage.estimatedAfterCompaction ? 1 : 0}` : '';
                  const cCwu = hit.data?.contextWindowUsage ? `${hit.data.contextWindowUsage.estimatedTokensUsed ?? ''}:${hit.data.contextWindowUsage.estimatedAfterCompaction ? 1 : 0}` : '';
                  const pCmp = Array.isArray(peek.compactedAtStepIndices) && peek.compactedAtStepIndices.length ? `${peek.compactedAtStepIndices.length}:${peek.compactedAtStepIndices[peek.compactedAtStepIndices.length - 1]}` : '';
                  const cCmp = Array.isArray(hit.data?.compactedAtStepIndices) && hit.data.compactedAtStepIndices.length ? `${hit.data.compactedAtStepIndices.length}:${hit.data.compactedAtStepIndices[hit.data.compactedAtStepIndices.length - 1]}` : '';
                  if (settled) {
                    if ((peek.stepCount !== undefined && pSteps !== cSteps) || (pCwu && pCwu !== cCwu) || (pCmp && pCmp !== cCmp) || (peek.status !== undefined && !isSettledStatus(peek.status))) peekChanged = true;
                  } else if ((peek.status !== undefined && isSettledStatus(peek.status)) || (pCmp && pCmp !== cCmp) || (pSteps !== cSteps && peek.stepCount !== undefined)) {
                    peekChanged = true;
                  }
                }
              } catch {}
            }
            if (!peekChanged) return hit.data;
          }
        }
        const inFlight = tel._scopedTrajInFlight.get(cacheKey);
        if (inFlight) return inFlight;
      }
      const reqBody = {
        cascadeId,
        ...(trajOpts?.force ? { force: true } : {}),
        ...(Number.isInteger(trajOpts?.lastStepCount) && typeof trajOpts?.lastStepSig === 'string' && trajOpts.lastStepSig
          ? { lastStepCount: trajOpts.lastStepCount, lastStepSig: trajOpts.lastStepSig }
          : {}),
      };
      const rpcStartedAt = Date.now();
      const req = tel
        .invokeRendererLsRpc('GetCascadeTrajectory', reqBody, routeOpts)
        .then((data) => {
          const rpcMs = Date.now() - rpcStartedAt;
          if (rpcMs > HEAVY_TRAJECTORY_RPC_MS) {
            markHeavyTrajectory(tel, cid, `rpc=${rpcMs}ms`);
          }
          if (data && data.unchanged === true && cachedHit?.data) {
            cachedHit.at = Date.now();
            cachedHit.peekAt = cachedHit.at;
            if (sumStamp) cachedHit.sumStamp = sumStamp;
            return cachedHit.data;
          }
          if (tel._scopedTrajInFlight.get(cacheKey) === req && data && data.unchanged !== true) {
            tel._scopedTrajCache.delete(cacheKey);
            tel._scopedTrajCache.set(cacheKey, { at: Date.now(), peekAt: Date.now(), data, sumStamp });
            while (tel._scopedTrajCache.size > 32) {
              tel._scopedTrajCache.delete(tel._scopedTrajCache.keys().next().value);
            }
          }
          return data;
        })
        .catch((err) => {
          const rpcMs = Date.now() - rpcStartedAt;
          if (rpcMs > HEAVY_TRAJECTORY_RPC_MS) {
            markHeavyTrajectory(tel, cid, `rpc-err=${rpcMs}ms`);
          }
          throw err;
        })
        .finally(() => {
          if (tel._scopedTrajInFlight.get(cacheKey) === req) {
            tel._scopedTrajInFlight.delete(cacheKey);
          }
        });
      tel._scopedTrajInFlight.set(cacheKey, req);
      return req;
    },
  };
}

export async function evalRendererRpcOnEntry(entry, method, body = {}, timeoutMs = 12000, { useSend = false } = {}) {
  const docGen = typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : 0;
  const runEval = async (expression) => {
    if (useSend) {
      const evalRes = await entry.session.send(
        'Runtime.evaluate',
        { expression, awaitPromise: true, returnByValue: true },
        timeoutMs
      );
      return evalRes?.result?.value;
    }
    return entry.session.evaluate(expression, true, timeoutMs);
  };
  if (entry._rendererRpcInstalledDocGen === docGen) {
    const fastRes = await runEval(buildRendererRpcCallExpression(method, body));
    if (!fastRes || fastRes.needInstall !== true) {
      return fastRes;
    }
    entry._rendererRpcInstalledDocGen = -1;
  }
  const fullRes = await runEval(buildRendererRpcExpression(method, body));
  const currentDocGen = typeof entry.sidebarDocument === 'number' ? entry.sidebarDocument : 0;
  if (fullRes && fullRes.ok === true && currentDocGen === docGen) {
    entry._rendererRpcInstalledDocGen = docGen;
  }
  return fullRes;
}

export function resolveActiveRpcScope(tel) {
  const asyncCtx = RPC_ROUTE_STORAGE.getStore();
  if (asyncCtx && asyncCtx.owner === tel) {
    const sc =
      normalizeUsageScopeKey(asyncCtx.scopeKey || '') ||
      (asyncCtx.preferredEntry ? resolveEntryScopeKey(asyncCtx.preferredEntry) : '');
    return sc || 'local';
  }
  return 'local';
}

export async function invokeRendererLsRpc(tel, method, body = {}, opts = null) {
  if (method === 'RetrieveUserQuotaSummary') {
    throw Object.assign(new Error('RetrieveUserQuotaSummary_removed'), { nonTransport: true });
  }
  const asyncCtx = RPC_ROUTE_STORAGE.getStore();
  const routeOpts = opts || (asyncCtx && asyncCtx.owner === tel ? asyncCtx : null);
  const quotaRouteCtx = QUOTA_ACCOUNT_ROUTE_STORAGE.getStore();
  const isStatusRpc = method === 'GetUserStatus';
  const expectedAccountHash = routeOpts?.quotaAccountHash ?? quotaRouteCtx?.accountHash ?? null;
  const rawExpectedScope = routeOpts?.scopeKey ?? quotaRouteCtx?.scopeKey ?? null;
  const expectedScopeKey = rawExpectedScope
    ? (normalizeUsageScopeKey(rawExpectedScope) || String(rawExpectedScope).trim().toLowerCase())
    : null;
  const originalEntry = routeOpts?.preferredEntry || null;
  const telLang = resolveServiceLocale(
    { lang: opts?.lang || opts?.locale || '', getConfig: () => tel?._getCdp?.()?.readConfig?.() },
    'en'
  );
  const candidates = tel.getRendererRpcCandidates(routeOpts);
  if (!candidates.length) {
    throw new Error(getStorageMessage('waitingMainWindow', telLang));
  }
  const timeoutMs = method === 'Probe' ? 2600 : method === 'GetCascadeTrajectory' ? 25000 : 12000;
  let lastErr = null;
  let failedAccountHash = null;
  for (const entry of candidates) {
    const generation = entry.sidebarDocument;
    const scopeKey = resolveEntryScopeKey(entry);
    if (isStatusRpc) {
      if (expectedScopeKey && expectedScopeKey !== 'unverified' && scopeKey !== expectedScopeKey) {
        continue;
      }
      if (expectedAccountHash) {
        if (entry.quotaAccountHash) {
          if (entry.quotaAccountHash !== expectedAccountHash) continue;
        } else if (entry !== originalEntry && (originalEntry || candidates.length !== 1)) {
          continue;
        }
      } else {
        if (failedAccountHash && (!entry.quotaAccountHash || entry.quotaAccountHash !== failedAccountHash)) {
          continue;
        }
        if (originalEntry && !originalEntry.quotaAccountHash && entry !== originalEntry) {
          continue;
        }
        if (originalEntry?.quotaAccountHash && entry !== originalEntry && entry.quotaAccountHash !== originalEntry.quotaAccountHash) {
          continue;
        }
      }
    }
    const effectiveBody = isStatusRpc
      ? {
          ...(body && typeof body === 'object' ? body : {}),
          passiveQuotaOnly: tel?._getCdp?.()?.readConfig?.()?.telemetryPassiveQuotaOnly === true,
        }
      : body;
    try {
      if (!(tel._rendererEvalInFlight instanceof Map)) tel._rendererEvalInFlight = new Map();
      const evalKey = `${entry?.pageId || ''}::${generation}::${method}::${JSON.stringify(effectiveBody || {})}`;
      let evalPromise = tel._rendererEvalInFlight.get(evalKey);
      if (!evalPromise) {
        evalPromise = evalRendererRpcOnEntry(entry, method, effectiveBody, timeoutMs, { useSend: false }).finally(() => {
          if (tel._rendererEvalInFlight.get(evalKey) === evalPromise) tel._rendererEvalInFlight.delete(evalKey);
        });
        tel._rendererEvalInFlight.set(evalKey, evalPromise);
      }
      const res = await evalPromise;
      if (entry.sidebarDocument !== generation || entry.session.closed) throw new Error('renderer_document_replaced');
      if (!res || res.ok !== true) {
        if (isStatusRpc && entry.quotaAccountHash) failedAccountHash ||= entry.quotaAccountHash;
        lastErr = new Error(String(res?.error || 'renderer_ls_unavailable'));
        continue;
      }
      const raw = typeof res.packed === 'string' ? JSON.parse(res.packed) : res.data;
      if (method === 'Probe') return raw;
      if (method === 'GetUserStatus') {
        const normalized = normalizeRendererUserStatus(raw);
        entry.quotaAccountHash = quotaAccountHash(normalized.userStatus.email);
        const labels = extractModelLabelMap(normalized);
        if (labels.size > 0) {
          if (!tel._rendererModelLabels) tel._rendererModelLabels = new Map();
          for (const [k, v] of labels.entries()) {
            if (tel._rendererModelLabels.size >= 256 && !tel._rendererModelLabels.has(k)) break;
            tel._rendererModelLabels.set(k, v);
          }
        }
        const enums = extractModelEnums(normalized);
        if (enums.size > 0) {
          if (!tel._rendererModelEnums) tel._rendererModelEnums = new Map();
          for (const [k, v] of enums.entries()) {
            if (tel._rendererModelEnums.size >= 256 && !tel._rendererModelEnums.has(k)) break;
            tel._rendererModelEnums.set(k, v);
          }
        }
        return normalized;
      }
      if (method === 'GetAllCascadeTrajectories') {
        const scopeHint = normalizeUsageScopeKey(raw?.scopeHint || '');
        const normalized = normalizeRendererSummaries(raw);
        const inferredRemote =
          (scopeHint && scopeHint !== 'local' ? scopeHint : '') ||
          inferRemoteScopeFromSummariesOrItems(Object.values(normalized?.trajectorySummaries || {}));
        if (inferredRemote) {
          entry.detectedScopeKey = inferredRemote;
          entry._usageScopeVerified = true;
          if (routeOpts?.scopeKey === 'local' && !routeOpts?.preferredEntry) {
            lastErr = new Error('renderer_scope_mismatch');
            continue;
          }
        } else if (scopeKey === 'local' && entry._usageScopeVerified !== true) {
          const hasLocalFileWs = Object.values(normalized?.trajectorySummaries || {}).some((s) =>
            Array.isArray(s?.workspaces) && s.workspaces.some((w) => {
              const u = String(w?.workspaceFolderAbsoluteUri || w?.uri || w?.path || '');
              return /^file:\/\//i.test(u) || /^[a-z]:[\\/]/i.test(u);
            })
          );
          if (scopeHint === 'local' || hasLocalFileWs) entry._usageScopeVerified = true;
        }
        if (scopeHint) {
          Object.defineProperty(normalized, '_scopeHint', {
            value: scopeHint,
            enumerable: false,
            configurable: true,
          });
        }
        return normalized;
      }
      if (method === 'GetCascadeTrajectory') {
        return normalizeRendererTrajectory(raw, body?.cascadeId, tel._rendererModelLabels || null);
      }
      return raw;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error(getStorageMessage('rendererTelemetryUnavailable', telLang));
}
