// Obsidian Prism — Read-only Host Renderer LS Wrapper RPC Adapter (Antigravity v2.34.0+)
// Used ONLY as a fallback when language_server no longer exposes --csrf_token on the command line.
// Strictly read-only allowlist; projects numeric/structural telemetry in-renderer and strips all prompts,
// message text, snippets, tool payloads, and token breakdown trees before crossing CDP.
import crypto from 'node:crypto';
import { RENDERER_FORK_HELPERS_SRC } from './ephemeral-fork.mjs';

const GUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_METHODS = new Set(['Probe', 'PeekContextState', 'CheckHostIdleState', 'GetUserStatus', 'GetAllCascadeTrajectories', 'GetCascadeTrajectory', 'GetCascadeTrajectoryGeneratorMetadata']);

export {
  protoTimestampToIso,
  protoDurationToObject,
  camelToUpperSnake,
  normalizeApiProvider,
  extractModelLabelMap,
  extractModelEnums,
  normalizeRendererUserStatus,
  normalizeRendererQuotaSummary,
  normalizeRendererSummaries,
  normalizeRendererTrajectory,
} from './renderer-rpc-normalizers.mjs';

function serializeJsonForEval(val) {
  const raw = JSON.stringify(val === undefined ? null : val);
  return String(raw).replace(/[<>/\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function buildRendererRpcParams(method, body = {}) {
  if (!ALLOWED_METHODS.has(method)) {
    throw new Error(`Unsupported renderer RPC method: ${String(method)}`);
  }
  const safeParams = { method };
  if (method === 'GetCascadeTrajectory' || method === 'PeekContextState' || method === 'GetCascadeTrajectoryGeneratorMetadata') {
    const cid = typeof body?.cascadeId === 'string' ? body.cascadeId.trim() : '';
    if (!GUID_RE.test(cid)) throw new Error('Invalid cascadeId for renderer RPC');
    safeParams.cascadeId = cid;
    if (method === 'GetCascadeTrajectory') {
      if (body?.force === true) safeParams.force = true;
      const lsc = body?.lastStepCount !== undefined && body?.lastStepCount !== null ? Number(body.lastStepCount) : NaN;
      if (Number.isInteger(lsc) && lsc >= 0 && lsc <= 1000000) safeParams.lastStepCount = lsc;
      if (typeof body?.lastStepSig === 'string' && body.lastStepSig.length > 0 && body.lastStepSig.length <= 512) safeParams.lastStepSig = body.lastStepSig;
    } else if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
      const off = body?.generatorMetadataOffset !== undefined && body?.generatorMetadataOffset !== null ? Number(body.generatorMetadataOffset) : 0;
      safeParams.generatorMetadataOffset = Number.isInteger(off) && off >= 0 && off <= 1000000 ? off : 0;
      safeParams.includeMessages = false;
    }
  } else if (method === 'GetAllCascadeTrajectories') {
    const rawMax = Number(body?.maxEntries);
    if (Number.isInteger(rawMax) && rawMax >= 1 && rawMax <= 4096) safeParams.maxEntries = rawMax;
    if (body?.includeVisibleMainIds === true) safeParams.includeVisibleMainIds = true;
    if (body?.signalsOnly === true) { safeParams.signalsOnly = true; safeParams.includeVisibleMainIds = true; }
    if (body?.excludeSubtrajectories === true) safeParams.excludeSubtrajectories = true;
    if (body?.remote === true) safeParams.remote = true;
  } else if (method === 'GetUserStatus') {
    safeParams.passiveQuotaOnly = body?.passiveQuotaOnly === true;
    if (body?.forceRefresh === true && !safeParams.passiveQuotaOnly) safeParams.forceRefresh = true;
  }
  return safeParams;
}

const RENDERER_RPC_DISPATCHER_FN = `(() => {
let quotaOwner, quotaSince = 0, quotaCache, quotaEpoch = 0;
let statusRequest = 0, acceptedStatus = 0;
return async (params) => {
const g = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null;
const guidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isLs = (v) => Boolean(v && typeof v === 'object' && typeof v.getUserStatus === 'function' && typeof v.getCascadeTrajectory === 'function');
const isAgentMgr = (v) => Boolean(v && typeof v === 'object' && typeof v.peek === 'function' && typeof v.getAgentStates === 'function');
const readScopeHint = () => {
  try {
    const cleanSeg = (s) => String(s || '').trim().toLowerCase().replace(/[^a-z0-9._:@-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
    const docEl = typeof document !== 'undefined' && document && document.documentElement;
    const attr = docEl && typeof docEl.getAttribute === 'function' ? String(docEl.getAttribute('data-ag-prism-scope') || '').trim() : '';
    if (/^(?:local|ssh:[a-z0-9._:@-]+|remote:[a-z0-9._:@-]+)$/i.test(attr)) return attr.toLowerCase();
    const href = typeof location !== 'undefined' && location && typeof location.href === 'string' ? location.href : '';
    if (href) {
      let dec = href;
      try { dec = decodeURIComponent(href); } catch {}
      const sshM = dec.match(/ssh-remote\\+([^/&#?\\s]+)/i);
      if (sshM && sshM[1]) { const h = cleanSeg(sshM[1]); if (h) return 'ssh:' + h; }
      const remM = dec.match(/(?:vscode-remote:\\/\\/|remoteAuthority=)([a-z0-9_-]+)\\+([^/&#?\\s]+)/i);
      if (remM && remM[1] && remM[2]) { const id = cleanSeg(remM[1] + '-' + remM[2]); if (id) return 'remote:' + id; }
    }
    const title = typeof document !== 'undefined' && document && typeof document.title === 'string' ? document.title : '';
    if (title) {
      const tSsh = title.match(/\\[SSH:\\s*([^\\]]+)\\]/i);
      if (tSsh && tSsh[1]) { const h = cleanSeg(tSsh[1]); if (h) return 'ssh:' + h; }
      const tRem = title.match(/\\[(WSL|Dev Container|Codespaces|Tunnel|Remote):\\s*([^\\]]+)\\]/i);
      if (tRem && tRem[1] && tRem[2]) { const id = cleanSeg(tRem[1] + '-' + tRem[2]); if (id) return 'remote:' + id; }
    }
  } catch {}
  return '';
};
const scopeHint = readScopeHint();
const isRemoteWin = Boolean(params.remote || /^(?:ssh|remote):/i.test(scopeHint));
const fiberMax = isRemoteWin ? 800 : 4000;
const refTtl = isRemoteWin ? 30000 : 15000;
const clearCachedRef = (key) => { try { if (g) delete g[key]; } catch {} };
const saveCachedRef = (key, v) => {
  if (!g || !v) return;
  const box = { r: typeof WeakRef === 'function' ? new WeakRef(v) : v, t: Date.now() };
  try { Object.defineProperty(g, key, { value: box, configurable: true, writable: true, enumerable: false }); }
  catch { try { g[key] = box; } catch {} }
};
const readCachedRef = (key) => {
  try {
    const entry = g && g[key];
    if (!entry) return null;
    if (entry.t && Date.now() - entry.t >= refTtl) return null;
    const ref = entry.r || entry;
    return typeof ref.deref === 'function' ? ref.deref() : ref && ref.value ? ref.value : ref;
  } catch { return null; }
};
const clearCachedLs = () => clearCachedRef('__agPrismLsRef');
const saveCachedLs = (v) => saveCachedRef('__agPrismLsRef', v);
const saveCachedStore = (st) => saveCachedRef('__agPrismStoreRef', st);
const saveCachedAgentMgr = (mgr) => saveCachedRef('__agPrismAgentMgrRef', mgr);
const rendererFiberRoot = () => {
  const root = document.getElementById('root') || document.body;
  const fk = root && Object.keys(root).find((k) => k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$'));
  return fk ? root[fk] : null;
};
const findFiberMatch = (root, match) => {
  if (!root) return null;
  const q = [root];
  let qi = 0;
  const seen = new Set();
  while (qi < q.length && seen.size < fiberMax) {
    const f = q[qi++];
    if (!f || seen.has(f)) continue;
    seen.add(f);
    const found = match(f);
    if (found) return found;
    if (f.child) q.push(f.child);
    if (f.sibling) q.push(f.sibling);
  }
  return null;
};
let usedCache = false;
const findLs = (forceRescan = false) => {
  if (!forceRescan) {
    try {
      const cached = readCachedRef('__agPrismLsRef');
      if (isLs(cached)) { usedCache = true; return cached; }
      if (g && g.__agPrismLsRef) clearCachedLs();
      const miss = g && g.__agPrismLsMiss;
      if (miss && Date.now() - miss < (isRemoteWin ? 15000 : 5000)) return null;
    } catch {}
  }
  usedCache = false;
  const root = rendererFiberRoot();
  if (!root) return null;
  const ls = findFiberMatch(root, (fiber) => {
    const v = fiber.memoizedProps && fiber.memoizedProps.value;
    return isLs(v) ? v : null;
  });
  if (ls) { saveCachedLs(ls); clearCachedRef('__agPrismLsMiss'); return ls; }
  try { if (g) g.__agPrismLsMiss = Date.now(); } catch {}
  return null;
};
const ts = (v) => {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v === 'string') return v;
  if (typeof v === 'bigint' || typeof v === 'number') {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return undefined;
    const d = new Date(n > 1e11 ? n : n * 1000);
    return Number.isFinite(d.getTime()) ? d.toISOString() : undefined;
  }
  if (typeof v === 'object' && typeof v.toISOString === 'function') {
    const ms = typeof v.getTime === 'function' ? v.getTime() : NaN;
    return Number.isFinite(ms) ? v.toISOString() : undefined;
  }
  if (typeof v === 'object' && (v.seconds !== undefined || v.nanos !== undefined)) {
    return { seconds: String(v.seconds ?? 0), nanos: Number(v.nanos ?? 0) };
  }
  return undefined;
};
const dur = (v) => {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'number') return Number.isFinite(v) && v >= 0 ? v : undefined;
  if (typeof v === 'bigint') {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  }
  if (typeof v === 'string') return v;
  if (typeof v === 'object' && (v.seconds !== undefined || v.nanos !== undefined)) {
    return { seconds: String(v.seconds ?? 0), nanos: Number(v.nanos ?? 0) };
  }
  return undefined;
};
const numStr = (v) => (v === undefined || v === null ? undefined : String(v));
const numVal = (v) => {
  if (v === undefined || v === null) return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
};
const choiceVal = (v) => {
  if (v === undefined || v === null) return undefined;
  if (typeof v === 'string') {
    const n = Number(v);
    return /^\\d+$/.test(v) && Number.isSafeInteger(n) ? n : v;
  }
  const n = Number(v);
  return Number.isFinite(n) ? n : String(v);
};
const tsSec = (v) => {
  if (v === undefined || v === null) return 0;
  if (typeof v === 'bigint' || typeof v === 'number') {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) return 0;
    return n > 1e11 ? n / 1000 : n;
  }
  if (typeof v === 'string') { const ms = Date.parse(v); return Number.isFinite(ms) ? ms / 1000 : 0; }
  if (typeof v === 'object' && v.seconds !== undefined) {
    const s = Number(v.seconds);
    const ns = Number(v.nanos ?? 0);
    if (!Number.isFinite(s) || s <= 0) return 0;
    return s + (Number.isFinite(ns) && ns > 0 ? ns / 1e9 : 0);
  }
  return 0;
};
const estStrTok = (str) => {
  if (typeof str !== 'string' || !str) return 0;
  let nonAscii = 0;
  for (let i = 0; i < str.length; i += 1) {
    if (str.charCodeAt(i) > 127) nonAscii += 1;
  }
  return Math.ceil((str.length - nonAscii) / 4 + nonAscii / 1.5);
};
${RENDERER_FORK_HELPERS_SRC}
const isReduxStore = (st) => {
  if (!st || typeof st.getState !== 'function') return false;
  try {
    const s = st.getState();
    if (!s || typeof s !== 'object') return false;
    return Boolean(
      (s.trajectorySummaries && typeof s.trajectorySummaries.summaries === 'object' && !Array.isArray(s.trajectorySummaries.summaries)) ||
      (s.modelQuotaApi && s.modelQuotaApi.queries && typeof s.modelQuotaApi.queries === 'object')
    );
  } catch {}
  return false;
};
const findReduxStore = () => {
  try {
    const cached = readCachedRef('__agPrismStoreRef');
    if (isReduxStore(cached)) return cached;
    if (g && g.__agPrismStoreRef) clearCachedRef('__agPrismStoreRef');
  } catch {}
  const pickStore = (obj) => {
    if (!obj || typeof obj !== 'object') return null;
    const st = obj.store || (obj.value && obj.value.store);
    if (isReduxStore(st)) {
      saveCachedStore(st);
      return st;
    }
    return null;
  };
  try {
    if (typeof document === 'undefined' || !document || typeof document.querySelectorAll !== 'function') return null;
    const anchors = document.querySelectorAll('[data-testid="new-conversation-button"], [data-testid="home-greeting"], [data-testid="agent-input-box"], [data-testid="conversation-view"], [data-testid="conversation-row-sidebar"]');
    for (let i = 0; i < anchors.length; i += 1) {
      const el = anchors[i];
      const fk = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
      for (let f = fk && el[fk], depth = 0; f && depth < 60; f = f.return, depth += 1) {
        const hit = pickStore(f.memoizedProps);
        if (hit) return hit;
        for (let d = f.dependencies && f.dependencies.firstContext; d; d = d.next) {
          const ctxHit = pickStore(d.memoizedValue);
          if (ctxHit) return ctxHit;
        }
      }
    }
  } catch {}
  return null;
};
const extractReduxSums = (st) => {
  if (!st || typeof st.getState !== 'function') return null;
  try {
    const s = st.getState();
    const sums = s && s.trajectorySummaries && s.trajectorySummaries.summaries;
    if (sums && typeof sums === 'object' && !Array.isArray(sums)) return sums;
  } catch {}
  return null;
};
const findReduxSummaries = () => extractReduxSums(findReduxStore());
const projectQuotaGroups = (rawGroups) => {
  if (!Array.isArray(rawGroups) || rawGroups.length === 0) return undefined;
  const safePrim = (v) => (typeof v === 'bigint' ? String(v) : typeof v === 'number' ? (Number.isFinite(v) ? v : undefined) : typeof v === 'string' ? v : undefined);
  const safeRem = (r) => {
    if (!r || typeof r !== 'object') return safePrim(r);
    const out = {};
    if (typeof r.case === 'string') out.case = r.case;
    const val = safePrim(r.value);
    if (val !== undefined) out.value = val;
    const rf = safePrim(r.remainingFraction);
    if (rf !== undefined) out.remainingFraction = rf;
    const ra = safePrim(r.remainingAmount);
    if (ra !== undefined) out.remainingAmount = ra;
    return out;
  };
  const groups = rawGroups
    .filter((gr) => gr && typeof gr === 'object')
    .slice(0, 32)
    .map((gr) => ({
      displayName: typeof gr.displayName === 'string' ? gr.displayName : '',
      description: typeof gr.description === 'string' ? gr.description : '',
      buckets: Array.isArray(gr.buckets)
        ? gr.buckets
            .filter((b) => b && typeof b === 'object')
            .slice(0, 32)
            .map((b) => {
              const rf = safePrim(b.remainingFraction);
              const ra = safePrim(b.remainingAmount);
              const rem = b.remaining !== undefined ? safeRem(b.remaining) : undefined;
              const rt = ts(b.resetTime);
              return {
                bucketId: typeof b.bucketId === 'string' ? b.bucketId : '',
                ...(typeof b.window === 'string' && b.window ? { window: b.window } : {}),
                ...(typeof b.displayName === 'string' && b.displayName ? { displayName: b.displayName } : {}),
                ...(typeof b.description === 'string' && b.description ? { description: b.description } : {}),
                disabled: b.disabled === true,
                ...(rf !== undefined ? { remainingFraction: rf } : {}),
                ...(ra !== undefined ? { remainingAmount: ra } : {}),
                ...(rem !== undefined ? { remaining: rem } : {}),
                ...(rt !== undefined ? { resetTime: rt } : {}),
              };
            })
        : [],
    }));
  return groups.length > 0 ? { groups } : undefined;
};
const inspectReduxQuota = () => {
  try {
    const st = findReduxStore();
    const s = st && typeof st.getState === 'function' ? st.getState() : null;
    const queries = s && s.modelQuotaApi && s.modelQuotaApi.queries;
    if (!queries || typeof queries !== 'object') return { summary: undefined, at: 0, emptyCold: false };
    let best = null;
    let bestScore = -1;
    let bestAt = 0;
    let hasQuotaQuery = false;
    const keys = Object.keys(queries);
    for (let i = 0; i < keys.length; i += 1) {
      const k = keys[i];
      const q = queries[k];
      if (!q || typeof q !== 'object') continue;
      const isExact = q.endpointName === 'getModelQuota' || /getModelQuota/i.test(k);
      if (isExact) hasQuotaQuery = true;
      if (q.status !== 'fulfilled' || !q.data || !Array.isArray(q.data.groups) || q.data.groups.length === 0) continue;
      const ft = Number(q.fulfilledTimeStamp || 0);
      const safeFt = Number.isFinite(ft) && ft > 0 ? ft : 0;
      const score = (isExact ? 1e15 : 0) + safeFt;
      if (score > bestScore) { bestScore = score; best = q.data.groups; bestAt = safeFt; }
    }
    if (!best) return { summary: undefined, at: 0, emptyCold: !hasQuotaQuery };
    return { summary: projectQuotaGroups(best), at: bestAt, emptyCold: false };
  } catch {}
  return { summary: undefined, at: 0, emptyCold: false };
};
const calcLiveQuotaSignals = (cfgs) => {
  if (!Array.isArray(cfgs) || cfgs.length === 0) return { sig: '', minResetMs: 0 };
  const parts = [];
  let minResetMs = 0;
  for (let i = 0; i < cfgs.length; i += 1) {
    const c = cfgs[i];
    const qi = c && c.quotaInfo;
    if (!qi || typeof qi !== 'object') continue;
    const f = Number(qi.remainingFraction);
    const fStr = Number.isFinite(f) ? f.toFixed(4) : '';
    const rtSec = tsSec(qi.resetTime);
    const rtMs = rtSec > 0 ? Math.round(rtSec * 1000) : 0;
    if (rtMs > 0 && (minResetMs === 0 || rtMs < minResetMs)) minResetMs = rtMs;
    parts.push(String((c && (c.modelId || c.label)) || i) + ':' + fStr + ':' + rtMs);
  }
  return { sig: parts.join('|'), minResetMs };
};
const calcTrajMark = () => {
  const sums = findReduxSummaries();
  if (!sums || typeof sums !== 'object') return '';
  const keys = Object.keys(sums);
  if (keys.length === 0) return '';
  let maxStep = 0;
  let maxMod = 0;
  for (let i = 0; i < keys.length; i += 1) {
    const s = sums[keys[i]];
    if (!s || typeof s !== 'object') continue;
    const st = Number(s.stepCount !== undefined ? s.stepCount : s.numTotalSteps);
    if (Number.isFinite(st) && st > maxStep) maxStep = st;
    const m = tsSec(s.lastModifiedTime);
    if (m > maxMod) maxMod = m;
  }
  return keys.length + ':' + maxStep + ':' + maxMod;
};
const isCloudSvc = (v) => Boolean(v && typeof v === 'object' && typeof v.retrieveUserQuotaSummary === 'function');
const findCloudCodeService = () => {
  try {
    const cached = readCachedRef('__agPrismCloudRef');
    if (isCloudSvc(cached)) return cached;
    if (g && g.__agPrismCloudRef) clearCachedRef('__agPrismCloudRef');
  } catch {}
  const pickCloud = (obj) => {
    if (!obj || typeof obj !== 'object') return null;
    const cand = (obj.core && obj.core.cloudCodeService) || obj.cloudCodeService || (obj.value && obj.value.core && obj.value.core.cloudCodeService) || (obj.value && obj.value.cloudCodeService);
    if (isCloudSvc(cand)) { saveCachedRef('__agPrismCloudRef', cand); return cand; }
    return null;
  };
  try {
    if (typeof document === 'undefined' || !document || typeof document.querySelectorAll !== 'function') return null;
    const anchors = document.querySelectorAll('[data-testid="new-conversation-button"], [data-testid="home-greeting"], [data-testid="agent-input-box"], [data-testid="conversation-view"], [data-testid="conversation-row-sidebar"]');
    for (let i = 0; i < anchors.length; i += 1) {
      const el = anchors[i];
      const fk = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
      for (let f = fk && el[fk], depth = 0; f && depth < 60; f = f.return, depth += 1) {
        const hit = pickCloud(f.memoizedProps);
        if (hit) return hit;
        for (let d = f.dependencies && f.dependencies.firstContext; d; d = d.next) {
          const ctxHit = pickCloud(d.memoizedValue);
          if (ctxHit) return ctxHit;
        }
      }
    }
  } catch {}
  return null;
};
const findAgentMgr = () => {
  try {
    const c = readCachedRef('__agPrismAgentMgrRef');
    if (isAgentMgr(c)) return c;
    if (g && g.__agPrismAgentMgrRef) clearCachedRef('__agPrismAgentMgrRef');
  } catch {}
  const doc = typeof document !== 'undefined' ? document : null, root = (doc && (doc.getElementById('root') || doc.body)) || null;
  const route = typeof location !== 'undefined' && location ? (location.pathname || '') + '|' + (location.hash || '') : '';
  const conv = doc && typeof doc.querySelector === 'function' ? doc.querySelector('[data-testid="conversation-view"], [data-cascade-id]') : null;
  const cid = (conv && typeof conv.getAttribute === 'function' && conv.getAttribute('data-cascade-id')) || '';
  const dr = (r) => (r && typeof r.deref === 'function' ? r.deref() : r), wr = (v) => (v && typeof WeakRef === 'function' ? new WeakRef(v) : v);
  try {
    const m = g && g.__agPrismAgentMgrMiss;
    if (m && Date.now() - m.at < 15000 && m.r === route && m.c === cid && dr(m.rt) === root && (!conv ? !m.hc : m.hc && dr(m.cv) === conv)) return null;
  } catch {}
  const hit = (v) => { saveCachedAgentMgr(v); clearCachedRef('__agPrismAgentMgrMiss'); return v; };
  try {
    if (doc && typeof doc.querySelectorAll === 'function') {
      const anchors = doc.querySelectorAll('[data-testid="conversation-view"], [data-testid="agent-input-box"], [data-testid="new-conversation-button"]');
      for (let i = 0; i < anchors.length; i += 1) {
        const el = anchors[i], fk = el && Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
        for (let f = fk && el[fk], depth = 0; f && depth < 80; f = f.return, depth += 1) {
          const v = f.memoizedProps && f.memoizedProps.value;
          if (isAgentMgr(v)) return hit(v);
          for (let d = f.dependencies && f.dependencies.firstContext; d; d = d.next) if (isAgentMgr(d.memoizedValue)) return hit(d.memoizedValue);
        }
      }
    }
    if (root) {
      const fk = Object.keys(root).find((k) => k.startsWith('__reactContainer$') || k.startsWith('__reactFiber$'));
      if (fk && root[fk]) {
        const q = [root[fk]], seen = new Set();
        for (let qi = 0, vis = 0; qi < q.length && vis < fiberMax;) {
          const f = q[qi++];
          if (!f || seen.has(f)) continue;
          seen.add(f); vis += 1;
          const v = f.memoizedProps && f.memoizedProps.value;
          if (isAgentMgr(v)) return hit(v);
          if (f.child) q.push(f.child);
          if (f.sibling) q.push(f.sibling);
        }
      }
    }
  } catch {}
  try { if (g) Object.defineProperty(g, '__agPrismAgentMgrMiss', { value: { at: Date.now(), r: route, c: cid, hc: Boolean(conv), rt: wr(root), cv: wr(conv) }, configurable: true, writable: true, enumerable: false }); } catch {}
  return null;
};
const projectContextWindowUsage = (cwu) => {
  if (!cwu || typeof cwu !== 'object') return undefined;
  const est = numVal(cwu.estimatedTokensUsed);
  if (est === undefined || est < 0) return undefined;
  const mx = numVal(cwu.maxContextTokens);
  const gmIdx = numVal(cwu.generatorMetadataIndex);
  const lastIdx = numVal(cwu.lastStepIndex);
  return {
    estimatedTokensUsed: est,
    ...(mx !== undefined && mx > 0 ? { maxContextTokens: mx } : {}),
    ...(gmIdx !== undefined && gmIdx >= 0 ? { generatorMetadataIndex: gmIdx } : {}),
    ...(lastIdx !== undefined && lastIdx >= 0 ? { lastStepIndex: lastIdx } : {}),
    estimatedAfterCompaction: Boolean(cwu.estimatedAfterCompaction),
  };
};
const projectCompactedIndices = (raw) => {
  const arr = Array.isArray(raw) ? raw : Array.isArray(raw && raw.compactedAtStepIndices) ? raw.compactedAtStepIndices : null;
  if (!arr || !arr.length) return undefined;
  const out = [];
  for (let i = 0; i < arr.length; i += 1) {
    const n = numVal(arr[i]);
    if (n !== undefined && Number.isInteger(n) && n >= 0) out.push(n);
  }
  return out.length ? out.slice(-64) : undefined;
};
const readLiveAgentState = (cid) => {
  try {
    const mgr = findAgentMgr();
    if (!mgr) return null;
    const prov = mgr.peek(cid) || mgr.peek(String(cid || '').toLowerCase());
    const st = prov && typeof prov.getState === 'function' ? prov.getState() : null;
    if (!st || typeof st !== 'object') return null;
    const contextWindowUsage = projectContextWindowUsage(st.contextWindowUsage);
    const compactedAtStepIndices = projectCompactedIndices(st.compactedAtStepIndices || st.compactionInfo);
    const totalSteps = numVal(st.trajectorySlice && st.trajectorySlice.totalStepsLength);
    const stStatus = typeof st.status === 'bigint' ? Number(st.status) : st.status;
    if (!contextWindowUsage && !compactedAtStepIndices && totalSteps === undefined && stStatus === undefined) return null;
    return {
      ...(contextWindowUsage ? { contextWindowUsage } : {}),
      ...(compactedAtStepIndices ? { compactedAtStepIndices } : {}),
      ...(totalSteps !== undefined && totalSteps >= 0 ? { stepCount: totalSteps } : {}),
      ...(stStatus !== undefined ? { status: stStatus } : {}),
    };
  } catch {
    return null;
  }
};
const isRunningStatus = (st) => {
  const n = typeof st === 'bigint' ? Number(st) : st;
  if (n === 2 || n === 'CASCADE_RUN_STATUS_2') return true;
  return /RUNNING|IN_PROGRESS|GENERATING|ACTIVE/i.test(String(n || ''));
};
const snapPreTrajSig = (live, sm) => {
  if (!live && !sm) return null;
  const sc = live && live.stepCount !== undefined ? live.stepCount : (sm ? numVal(sm.stepCount !== undefined ? sm.stepCount : sm.numTotalSteps) : undefined);
  const st = live && live.status !== undefined ? live.status : (sm ? (typeof sm.status === 'bigint' ? Number(sm.status) : sm.status) : undefined);
  const mod = sm && sm.lastModifiedTime !== undefined ? tsSec(sm.lastModifiedTime) : 0;
  const u = live && live.contextWindowUsage;
  const cwu = u ? [u.estimatedTokensUsed, u.maxContextTokens ?? '', u.estimatedAfterCompaction ? 1 : 0, u.lastStepIndex ?? ''].join(':') : '';
  const ca = live && live.compactedAtStepIndices;
  const cmp = ca && ca.length ? ca.length + ':' + ca[ca.length - 1] : '';
  if (sc === undefined && st === undefined && !mod && !cwu && !cmp) return null;
  return { sc, st, mod, cwu, cmp };
};
const getTrajPreCheckMap = () => {
  if (!g) return null;
  if (g.__agPrismTrajPreCheck instanceof Map) return g.__agPrismTrajPreCheck;
  const m = new Map();
  try { Object.defineProperty(g, '__agPrismTrajPreCheck', { value: m, configurable: true, writable: true, enumerable: false }); }
  catch { try { g.__agPrismTrajPreCheck = m; } catch { return null; } }
  return m;
};
if (params.method === 'CheckHostIdleState') {
  let runningCount = 0;
  let reason = 'idle';
  try {
    const sums = findReduxSummaries();
    if (sums && typeof sums === 'object') {
      for (const k of Object.keys(sums)) {
        if (!guidRe.test(k)) continue;
        const v = sums[k];
        if (v && isRunningStatus(v.status)) {
          runningCount += 1;
          reason = 'redux-running';
        }
      }
    }
  } catch {}
  try {
    const mgr = findAgentMgr();
    if (mgr && typeof mgr.getAgentStates === 'function') {
      const states = mgr.getAgentStates();
      const vals = states instanceof Map ? [...states.values()] : states && typeof states === 'object' ? Object.values(states) : [];
      for (let i = 0; i < vals.length; i += 1) {
        const st = vals[i] && typeof vals[i].getState === 'function' ? vals[i].getState() : vals[i];
        if (st && isRunningStatus(st.status)) {
          runningCount += 1;
          if (reason === 'idle') reason = 'agent-mgr-running';
        }
      }
    }
  } catch {}
  let domBusy = false;
  try {
if (typeof document !== 'undefined' && document) {
  const ti = (s) => '[data-testid="' + s + '"]', sp = (s) => s.split(',');
  const busySel = [
    '[data-ag-sub-running="1"]',
    ...sp('thinking,streaming,swarm').map((s) => '.ag-cs-conv-aura-host[data-state="' + s + '"]'),
    ...sp('running-row,background-task-row').flatMap((r) => [
      ...sp('[data-status="running"],[data-state="running"],[aria-busy="true"]').map((a) => ti(r) + a),
      ...sp('status-loading-spinner,status-task-running').map((c) => ti(r) + ' ' + ti(c)),
      ti(r) + ' .animate-spin',
    ]),
    ...sp('input-cancel-button,stop-button,agent-loading,stop-generation-button').map(ti),
    ti('thinking-collapsible-trigger') + '[data-op-thought-state="streaming"]',
    ti('agent-input-box') + ' ' + ti('cancel-button'),
  ].join(',');
  const isVis = (el) => {
    if (!el || el.hidden === true) return false;
    try {
      const cl = typeof el.closest === 'function' ? (s) => el.closest(s) : null;
      const rp = cl && cl(ti('running-items-panel')), z = 'grid-rows-[0fr]';
      if (cl && (sp('[hidden],[aria-hidden="true"],[data-state="closed"]').some(cl) || (rp && (rp.classList?.contains?.(z) || String(rp.className || '').includes(z))))) return false;
      if (el.style?.display === 'none' || el.style?.visibility === 'hidden') return false;
      if (typeof getComputedStyle === 'function') { const cs = getComputedStyle(el); if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return false; }
    } catch {}
    return true;
  };
  const firstMatch = typeof document.querySelector === 'function' ? document.querySelector(busySel) : null;
  const markBusy = () => { domBusy = true; if (reason === 'idle') reason = 'dom-busy'; };
  if (firstMatch && isVis(firstMatch)) markBusy();
  else if (typeof document.querySelectorAll === 'function' && (firstMatch || typeof document.querySelector !== 'function')) {
    for (const el of document.querySelectorAll(busySel)) if (isVis(el)) { markBusy(); break; }
  }
}
  } catch {}
  return { ok: true, data: { idle: runningCount === 0 && !domBusy, runningCount, domBusy, reason } };
}
if (params.method === 'PeekContextState') {
  const live = readLiveAgentState(params.cascadeId);
  const sums = findReduxSummaries();
  const lowerCid = params.cascadeId.toLowerCase();
  const sum = sums && (sums[params.cascadeId] || sums[lowerCid]) || null;
  const sumStepCount = sum ? numVal(sum.stepCount !== undefined ? sum.stepCount : sum.numTotalSteps) : undefined;
  const sumMod = sum ? ts(sum.lastModifiedTime) : undefined;
  const sumStatus = sum ? (typeof sum.status === 'bigint' ? Number(sum.status) : sum.status) : undefined;
  const stepCount =
    live && live.stepCount !== undefined && sumStepCount !== undefined
      ? Math.max(live.stepCount, sumStepCount)
      : live && live.stepCount !== undefined
        ? live.stepCount
        : sumStepCount;
  return {
    ok: true,
    data: {
      ...(stepCount !== undefined ? { stepCount } : {}),
      ...(sumMod !== undefined ? { lastModifiedTime: sumMod } : {}),
      ...(live && live.status !== undefined ? { status: live.status } : sumStatus !== undefined ? { status: sumStatus } : {}),
      ...(live && live.contextWindowUsage ? { contextWindowUsage: live.contextWindowUsage } : {}),
      ...(live && live.compactedAtStepIndices ? { compactedAtStepIndices: live.compactedAtStepIndices } : {}),
    },
  };
}
const collectVisibleMainIds = () => {
  if (!params.includeVisibleMainIds) return [];
  const seen = new Set();
  const guidScanRe = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/ig;
  const addFrom = (txt) => {
    if (typeof txt !== 'string' || txt.length < 36) return;
    const ms = txt.match(guidScanRe);
    if (ms) {
      for (let j = 0; j < ms.length && seen.size < 512; j += 1) seen.add(ms[j].toLowerCase());
    }
  };
  try {
    if (typeof location !== 'undefined' && location && typeof location.href === 'string') addFrom(location.href);
    if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') {
      // 严格限定仅采集侧栏主对话行，排除子代理子树（避免主对话内子代理卡片 UUID 混入 protectedMainIds 导致永久漏归档）
      const subTreeSel = '[data-testid="subagent-node"], [data-testid="subagent-tab-conversation"], [data-ag-sub-running]';
      const rows = document.querySelectorAll('[data-testid="conversation-row-sidebar"], nav [data-cascade-id], aside [data-cascade-id]');
      for (let i = 0; i < rows.length && i < 400 && seen.size < 512; i += 1) {
        const el = rows[i];
        if (!el || typeof el.getAttribute !== 'function') continue;
        try {
          if (typeof el.closest === 'function' && el.closest(subTreeSel)) continue;
        } catch {}
        for (const attr of ['data-cascade-id', 'data-conversation-id', 'data-id', 'href', 'id']) {
          addFrom(el.getAttribute(attr));
        }
        try {
          const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
          for (let f = fk && el[fk], d = 0; f && d < 6; f = f.return, d += 1) {
            const p = f.memoizedProps;
            if (!p || typeof p !== 'object') continue;
            for (const pk of ['cascadeId', 'conversationId', 'trajectoryId', 'id']) {
              if (typeof p[pk] === 'string' && guidRe.test(p[pk])) seen.add(p[pk].toLowerCase());
            }
          }
        } catch {}
      }
    }
  } catch {}
  return [...seen];
};
const collectVisibleSubagentIds = (mainIds) => {
  if (!params.includeVisibleMainIds) return [];
  const excludedParentIds = new Set(Array.isArray(mainIds) ? mainIds : []);
  const found = new Map();
  const guidScanRe = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/ig;
  const markExcludedParent = (rawPid) => {
    const pid = String(rawPid || '').trim().toLowerCase();
    if (guidRe.test(pid)) {
      excludedParentIds.add(pid);
      found.delete(pid);
    }
  };
  const addSub = (rawId, rawParentId) => {
    const id = String(rawId || '').trim().toLowerCase();
    const pid = String(rawParentId || '').trim().toLowerCase();
    if (guidRe.test(pid)) markExcludedParent(pid);
    if (!guidRe.test(id) || excludedParentIds.has(id) || (guidRe.test(pid) && id === pid) || found.size >= 512) return;
    const safePid = guidRe.test(pid) && pid !== id ? pid : '';
    const prev = found.get(id);
    if (!prev) found.set(id, safePid ? { id, parentId: safePid } : { id });
    else if (safePid && !prev.parentId) prev.parentId = safePid;
  };
  const addFromText = (txt, parentId) => {
    if (typeof txt !== 'string' || txt.length < 36) return;
    const ms = txt.match(guidScanRe);
    if (ms) {
      for (let j = 0; j < ms.length && found.size < 512; j += 1) addSub(ms[j], parentId);
    }
  };
  // 1) 当前对话页内已渲染的子代理卡片/标签节点（零 RPC，绝不唤醒沉睡 .db）
  try {
    if (typeof document !== 'undefined' && document && typeof document.querySelectorAll === 'function') {
      const subRoots = document.querySelectorAll('[data-testid="subagent-node"], [data-testid="subagent-tab-conversation"], [data-ag-sub-running]');
      for (let i = 0; i < subRoots.length && i < 400 && found.size < 512; i += 1) {
        const el = subRoots[i];
        if (!el || typeof el.getAttribute !== 'function') continue;
        const parentHint = el.getAttribute('data-parent-id') || el.getAttribute('data-parent-conversation-id') || '';
        markExcludedParent(parentHint);
        const scanTargets = [el];
        try {
          if (typeof el.querySelectorAll === 'function') {
            const inner = el.querySelectorAll('[data-cascade-id], [data-conversation-id], [data-subagent-id], a[href]');
            for (let k = 0; k < inner.length && k < 16; k += 1) scanTargets.push(inner[k]);
          }
        } catch {}
        for (let t = 0; t < scanTargets.length; t += 1) {
          const node = scanTargets[t];
          if (!node || typeof node.getAttribute !== 'function') continue;
          for (const attr of ['data-cascade-id', 'data-conversation-id', 'data-subagent-id', 'data-id', 'href', 'id']) {
            addFromText(node.getAttribute(attr), parentHint);
          }
        }
        try {
          const fk = Object.keys(el).find((k) => k.startsWith('__reactFiber$'));
          for (let f = fk && el[fk], d = 0; f && d < 6; f = f.return, d += 1) {
            const p = f.memoizedProps;
            if (!p || typeof p !== 'object') continue;
            const pId = p.parentConversationId || p.parentCascadeId || p.parentId || parentHint;
            markExcludedParent(pId);
            // 仅在卡片自身 Fiber(d===0)接受通用 cascadeId/conversationId，祖先层严禁把父主对话容器 ID 误当子代理
            const childKeys = d === 0
              ? ['subagentId', 'childConversationId', 'cascadeId', 'conversationId', 'trajectoryId']
              : ['subagentId', 'childConversationId'];
            for (const pk of childKeys) {
              if (typeof p[pk] === 'string' && guidRe.test(p[pk])) addSub(p[pk], pId);
            }
          }
        } catch {}
      }
    }
  } catch {}
  // 2) 当前活跃会话 AgentManager 纯内存状态中的委托子代理（零 GetCascadeTrajectory RPC）
  try {
    const mgr = findAgentMgr();
    if (mgr && typeof mgr.getAgentStates === 'function') {
      const states = mgr.getAgentStates();
      const isMapLike = states instanceof Map || Boolean(states && typeof states.entries === 'function' && typeof states.get === 'function');
      const entries = isMapLike
        ? [...states.entries()]
        : states && typeof states === 'object'
          ? Object.entries(states)
          : [];
      for (let i = 0; i < entries.length && found.size < 512; i += 1) {
        const [rawKey, rawProv] = entries[i];
        const st = rawProv && typeof rawProv.getState === 'function' ? rawProv.getState() : rawProv;
        if (!st || typeof st !== 'object') continue;
        const selfId = guidRe.test(String(st.cascadeId || ''))
          ? String(st.cascadeId).toLowerCase()
          : guidRe.test(String(rawKey || ''))
            ? String(rawKey).toLowerCase()
            : '';
        const tm = st.trajectoryMetadata && typeof st.trajectoryMetadata === 'object' ? st.trajectoryMetadata : null;
        const explicitParent = String(
          st.parentConversationId || st.parentCascadeId || (tm && (tm.parentConversationId || tm.parentCascadeId)) || ''
        ).trim().toLowerCase();
        if (!isForkSum(st) && (st.isSubagent === true || (tm && tm.isSubagent === true) || (guidRe.test(explicitParent) && explicitParent !== selfId))) {
          if (selfId) addSub(selfId, explicitParent);
        }
        const parentId = selfId;
        for (const listKey of ['delegatedConversations', 'subagentConversationIds', 'childConversationIds']) {
          const list = st[listKey];
          if (!Array.isArray(list) || list.length === 0) continue;
          markExcludedParent(parentId);
          for (let j = 0; j < list.length && found.size < 512; j += 1) {
            const entry = list[j];
            addSub(typeof entry === 'string' ? entry : (entry && (entry.id || entry.cascadeId || entry.conversationId)), parentId);
          }
        }
        const steps = (st.trajectorySlice && Array.isArray(st.trajectorySlice.steps) && st.trajectorySlice.steps) ||
          (Array.isArray(st.steps) ? st.steps : null);
        if (steps) {
          for (let j = 0; j < steps.length && found.size < 512; j += 1) {
            const step = steps[j];
            const sc = step && step.step && step.step.case;
            const inv = sc === 'invokeSubagent'
              ? (step.step && step.step.value)
              : (step && step.invokeSubagent);
            if (!inv || typeof inv !== 'object') continue;
            markExcludedParent(parentId);
            if (typeof inv.conversationId === 'string') addSub(inv.conversationId, parentId);
            if (Array.isArray(inv.results)) {
              for (let r = 0; r < inv.results.length && found.size < 512; r += 1) {
                const resItem = inv.results[r];
                if (resItem && typeof resItem.conversationId === 'string') addSub(resItem.conversationId, parentId);
              }
            }
          }
        }
      }
    }
  } catch {}
  return [...found.values()];
};
if (params.method === 'GetAllCascadeTrajectories' && params.signalsOnly) {
  const visibleMainIds = collectVisibleMainIds();
  const discoveredSubagentIds = collectVisibleSubagentIds(visibleMainIds);
  return {
    ok: true,
    data: {
      trajectorySummaries: {},
      ...(visibleMainIds.length ? { visibleMainIds } : {}),
      ...(discoveredSubagentIds.length ? { discoveredSubagentIds } : {}),
    },
  };
}
let ls = findLs(false);
if (!ls) return { ok: false, error: 'renderer_ls_unavailable' };
if (params.method === 'Probe') return { ok: true, data: { available: true } };
const execWithLs = async (activeLs, retry = false) => {
  if (params.method === 'GetUserStatus') {
    const request = ++statusRequest;
    const changed = { ok: false, error: 'Account changed during quota refresh' };
    const wantManualForce = params?.forceRefresh === true && params?.passiveQuotaOnly !== true;
    const r = await activeLs.getUserStatus(wantManualForce ? { forceRefresh: true } : {});
    // A slow status response must not reinstall the previous account or spend a cloud call.
    const us = (r && r.userStatus) || {};
    const cfgs = (us.cascadeModelConfigData && us.cascadeModelConfigData.clientModelConfigs) || [];
    const email = typeof us.email === 'string' ? us.email : '';
    if (request < acceptedStatus && quotaOwner !== email) return changed;
    acceptedStatus = Math.max(request, acceptedStatus);
    const now = Date.now();
    // Keep identity private to this dispatcher and reject snapshots predating a switch.
    if (quotaOwner !== email) {
      if (quotaOwner !== undefined) quotaSince = now;
      quotaOwner = email;
      quotaEpoch++;
      quotaCache = undefined;
    }
    const epoch = quotaEpoch;
    const lazy = quotaCache;
    const rx = inspectReduxQuota();
    const passiveQuotaOnly = params?.passiveQuotaOnly === true || us.isUsingLocalGeminiApiKey === true;
    const { sig: liveQuotaSig, minResetMs } = calcLiveQuotaSignals(cfgs);
    const trajMark = passiveQuotaOnly ? undefined : calcTrajMark();
    const saveLazy = (val) => { if (epoch === quotaEpoch) quotaCache = val; };
    const lazyAt = Number(lazy?.at || 0);
    let quotaSummary;
    let activeAt = 0;
    let bestSig = lazy?.sig;
    let bestTraj = lazy?.traj;
    if (rx.summary && (!quotaSince || rx.at >= quotaSince) && (!lazy?.summary || rx.at > lazyAt)) {
      quotaSummary = rx.summary;
      activeAt = rx.at;
      bestSig = liveQuotaSig;
      bestTraj = trajMark;
      if (rx.at > 0 && (!lazy || rx.at > lazyAt)) {
        saveLazy({
          at: rx.at,
          attemptAt: Math.max(rx.at, Number(lazy?.attemptAt || 0)),
          summary: rx.summary,
          sig: liveQuotaSig,
          traj: trajMark,
        });
      }
    } else if (lazy?.summary) {
      quotaSummary = lazy.summary;
      activeAt = lazyAt;
    }
    const consumedOrReset =
      !quotaSummary ||
      (activeAt > 0 && bestSig !== undefined && liveQuotaSig !== bestSig) ||
      (activeAt > 0 && bestTraj !== undefined && trajMark !== bestTraj) ||
      (minResetMs > 0 && activeAt > 0 && activeAt < minResetMs && now >= minResetMs);
    const isVisibleFg = !isRemoteWin && (typeof document === 'undefined' || document.visibilityState !== 'hidden');
    const lastAttempt = Math.max(activeAt, Number(lazy?.attemptAt || 0));
    if (!passiveQuotaOnly && isVisibleFg && (wantManualForce || (consumedOrReset && now - lastAttempt >= 300000))) {
      saveLazy({
        at: activeAt,
        attemptAt: now,
        summary: quotaSummary,
        sig: bestSig,
        traj: bestTraj,
      });
      try {
        const cloud = findCloudCodeService();
        if (cloud && typeof cloud.retrieveUserQuotaSummary === 'function') {
          const rawQs = await cloud.retrieveUserQuotaSummary(wantManualForce);
          if (epoch !== quotaEpoch) return changed;
          const rawGroups = (rawQs && Array.isArray(rawQs.groups) && rawQs.groups) || (rawQs && rawQs.response && Array.isArray(rawQs.response.groups) && rawQs.response.groups) || null;
          const projected = rawGroups ? projectQuotaGroups(rawGroups) : undefined;
          if (projected) {
            quotaSummary = projected;
            activeAt = now;
            saveLazy({
              at: now,
              attemptAt: now,
              summary: projected,
              sig: liveQuotaSig,
              traj: trajMark,
            });
          }
        }
      } catch {
        // A rejected lookup must not fall back to a snapshot for a superseded account.
        if (epoch !== quotaEpoch) return changed;
      }
    }
    return {
      ok: true,
      data: {
        userStatus: {
          email: typeof us.email === 'string' ? us.email : undefined,
          name: typeof us.name === 'string' ? us.name : undefined,
          ...(typeof us.isUsingLocalGeminiApiKey === 'boolean' ? { isUsingLocalGeminiApiKey: us.isUsingLocalGeminiApiKey } : {}),
          cascadeModelConfigData: {
            clientModelConfigs: cfgs.slice(0, 256).map((c) => ({
              label: c && c.label,
              modelId: c && c.modelId,
              modelOrAlias: c && c.modelOrAlias ? (c.modelOrAlias.choice ? { choice: { case: c.modelOrAlias.choice.case, value: choiceVal(c.modelOrAlias.choice.value) } } : c.modelOrAlias.model !== undefined ? { model: choiceVal(c.modelOrAlias.model) } : undefined) : undefined,
              quotaInfo: c && c.quotaInfo ? {
                remainingFraction: c.quotaInfo.remainingFraction,
                resetTime: ts(c.quotaInfo.resetTime),
                ...(typeof c.quotaInfo.window === 'string' && c.quotaInfo.window ? { window: c.quotaInfo.window } : {}),
              } : undefined,
            })),
          },
        },
        ...(quotaSummary ? { quotaSummary, ...(activeAt > 0 ? { quotaSummaryAt: activeAt } : {}) } : {}),
      },
    };
  }
  if (params.method === 'GetAllCascadeTrajectories') {
    const maxEntries = Number.isInteger(params.maxEntries) && params.maxEntries >= 1 && params.maxEntries <= 4096 ? params.maxEntries : 1024;
    const visibleMainIds = collectVisibleMainIds();
    const discoveredSubagentIds = collectVisibleSubagentIds(visibleMainIds);
    const addStrs = (src, dst, ks) => { for (const k of ks) if (typeof src[k] === 'string' && src[k]) dst[k] = src[k]; return dst; };
    const projectSummaryEntry = (v) => {
      const tm = v.trajectoryMetadata && typeof v.trajectoryMetadata === 'object' ? v.trajectoryMetadata : null;
      const vt = nnInt(v.trajectoryType), pRefs = projectParentRefs(v.parentReferences), tmt = tm ? nnInt(tm.trajectoryType) : undefined;
      return addStrs(v, {
        summary: typeof v.summary === 'string' && v.summary ? v.summary : undefined,
        stepCount: numVal(v.stepCount !== undefined ? v.stepCount : v.numTotalSteps),
        lastModifiedTime: ts(v.lastModifiedTime),
        createdTime: ts(v.createdTime),
        status: typeof v.status === 'bigint' ? Number(v.status) : v.status,
        workspaces: Array.isArray(v.workspaces) ? v.workspaces.slice(0, 4).map((w) => ({ workspaceFolderAbsoluteUri: w && w.workspaceFolderAbsoluteUri })) : undefined,
        ...(v.subagent === true ? { subagent: true } : {}),
        ...(v.isSubagent === true ? { isSubagent: true } : {}),
        ...(v.ephemeralFork === true ? { ephemeralFork: true } : {}),
        ...(vt !== undefined ? { trajectoryType: vt } : {}),
        ...(pRefs.length ? { parentReferences: pRefs } : {}),
        trajectoryMetadata: tm ? addStrs(tm, {
          parentConversationId: tm.parentConversationId,
          parentCascadeId: tm.parentCascadeId,
          rootConversationId: tm.rootConversationId,
          nestingDepth: numVal(tm.nestingDepth),
          ...(tmt !== undefined ? { trajectoryType: tmt } : {}),
          ...(tm.isSubagent === true ? { isSubagent: true } : {}),
        }, ['subagentName', 'swarmId']) : undefined,
      }, ['parentConversationId', 'parentId', 'parentCascadeId', 'rootConversationId', 'swarmId', 'subagentName']);
    };
    const isSubSum = (v, k) => {
      if (!v || typeof v !== 'object' || isForkSum(v)) return 0;
      const lo = k.toLowerCase(), tm = v.trajectoryMetadata;
      const pid = String(v.parentConversationId || tm?.parentConversationId || v.parentId || v.parentCascadeId || tm?.parentCascadeId || '').trim().toLowerCase();
      const rid = String(v.rootConversationId || tm?.rootConversationId || '').trim().toLowerCase();
      const sp = (pid && pid === lo) || (!pid && rid && rid === lo);
      return ((pid && pid !== lo) || (rid && rid !== lo) || Number(tm?.nestingDepth || 0) > 0 || (!sp && v.subagent === true) || v.isSubagent === true || tm?.isSubagent === true || v.subagentName || tm?.subagentName || v.swarmId || tm?.swarmId) ? 1 : 0;
    };
    // Only complete enumeration can prove that a missing conversation was archived.
    let truncated = false;
    const hasMore = r => Boolean(r?.truncated || r?.hasMore || r?.nextPageToken);
    const searchRows = r => {
      if (!Array.isArray(r?.results)) { truncated = true; return []; }
      truncated = hasMore(r) || r.results.length > maxEntries;
      return r.results;
    };
    const projectSummariesMap = (sums) => {
      const out = Object.create(null);
      const all = Object.keys(sums);
      const keys = all.filter((k) => guidRe.test(k) && sums[k] && typeof sums[k] === 'object')
        .sort((a, b) => isSubSum(sums[a], a) - isSubSum(sums[b], b) || tsSec(sums[b].lastModifiedTime) - tsSec(sums[a].lastModifiedTime))
        .slice(0, maxEntries);
      if (keys.length < all.length) truncated = true;
      for (const k of keys) out[k.toLowerCase()] = projectSummaryEntry(sums[k]);
      return out;
    };
    const withExtra = (payload) => ({
      ...payload,
      ...(truncated ? { truncated: true } : {}),
      ...(scopeHint ? { scopeHint } : {}),
      ...(visibleMainIds.length ? { visibleMainIds } : {}),
      ...(discoveredSubagentIds.length ? { discoveredSubagentIds } : {}),
    });
    if (typeof activeLs.getAllCascadeTrajectories === 'function') {
      const r = await activeLs.getAllCascadeTrajectories({ excludeSubtrajectories: Boolean(params.excludeSubtrajectories || isRemoteWin) });
      truncated = hasMore(r) || !r?.trajectorySummaries || typeof r.trajectorySummaries !== 'object';
      return { ok: true, data: withExtra({ trajectorySummaries: projectSummariesMap((r && r.trajectorySummaries) || {}) }) };
    }
    const reduxSums = findReduxSummaries();
    if (reduxSums && typeof reduxSums === 'object' && Object.keys(reduxSums).length > 0) {
      const merged = Object.create(null), sortSecs = Object.create(null);
      for (const rk of Object.keys(reduxSums)) {
        const v = guidRe.test(rk) ? reduxSums[rk] : null;
        if (!v || typeof v !== 'object') continue;
        const key = rk.toLowerCase();
        merged[key] = projectSummaryEntry(v);
        sortSecs[key] = tsSec(v.lastModifiedTime);
      }
      if (typeof activeLs.searchConversations === 'function') {
        try {
          const sr = await activeLs.searchConversations({ query: '' });
          for (const it of searchRows(sr)) {
            const rawCid = typeof it?.cascadeId === 'string' ? it.cascadeId.trim() : '';
            if (!rawCid || !guidRe.test(rawCid)) { truncated = true; continue; }
            const cid = rawCid.toLowerCase(), sSec = tsSec(it.lastModifiedTime);
            const title = typeof it.title === 'string' && it.title.trim() ? it.title.trim() : undefined;
            const ws = typeof it.workspaceName === 'string' ? it.workspaceName.trim() : '';
            if (merged[cid]) {
              if (!merged[cid].summary && title) merged[cid].summary = title;
              if (!merged[cid].workspaces?.length && ws) merged[cid].workspaces = [{ workspaceFolderAbsoluteUri: ws }];
              if (sSec > (sortSecs[cid] || 0)) { merged[cid].lastModifiedTime = ts(it.lastModifiedTime); sortSecs[cid] = sSec; }
            } else {
              merged[cid] = { summary: title, lastModifiedTime: ts(it.lastModifiedTime), ...(ws ? { workspaces: [{ workspaceFolderAbsoluteUri: ws }] } : {}) };
              sortSecs[cid] = sSec;
            }
          }
        } catch { truncated = true; }
      }
      const mergedKeys = Object.keys(merged);
      if (mergedKeys.length > maxEntries) truncated = true;
      const topKeys = mergedKeys
        .sort((a, b) => isSubSum(merged[a], a) - isSubSum(merged[b], b) || (sortSecs[b] || 0) - (sortSecs[a] || 0))
        .slice(0, maxEntries);
      const out = Object.create(null);
      for (const k of topKeys) out[k] = merged[k];
      return { ok: true, data: withExtra({ trajectorySummaries: out }) };
    }
    if (typeof activeLs.searchConversations === 'function') {
      const r = await activeLs.searchConversations({ query: '' });
      const rawList = searchRows(r).slice();
      rawList.sort((a, b) => tsSec(b && b.lastModifiedTime) - tsSec(a && a.lastModifiedTime));
      const list = rawList.slice(0, maxEntries);
      return {
        ok: true,
        data: withExtra({
          results: list.map((it) => ({
            cascadeId: it && it.cascadeId,
            title: it && it.title,
            workspaceName: it && it.workspaceName,
            archived: Boolean(it && it.archived),
            lastModifiedTime: ts(it && it.lastModifiedTime),
          })),
        }),
      };
    }
    if (params.includeVisibleMainIds && (visibleMainIds.length > 0 || discoveredSubagentIds.length > 0)) {
      return { ok: true, data: withExtra({ trajectorySummaries: {} }) };
    }
    return { ok: false, error: 'renderer_summaries_unavailable' };
  }
  const mapGm = (cm, si, forkBase = 0) => {
    const u = cm.usage, csm = cm.chatStartMetadata, cw = csm && csm.contextWindowMetadata;
    const cmMeta = cm.customMetadata && typeof cm.customMetadata === 'object' ? { used_claude: cm.customMetadata.used_claude, used_non_gemini_model: cm.customMetadata.used_non_gemini_model, ...(typeof cm.customMetadata.model_enum === 'string' && cm.customMetadata.model_enum ? { model_enum: cm.customMetadata.model_enum } : {}) } : undefined;
    const rawStart = csm ? numVal(csm.startStepIndex) : undefined;
    const startStepIndex = rawStart !== undefined ? (forkBase > 0 ? (rawStart >= forkBase ? rawStart - forkBase : 0) : rawStart) : undefined;
    return {
      stepIndices: si,
      chatModel: {
        model: numVal(cm.model), modelDisplayName: typeof cm.modelDisplayName === 'string' ? cm.modelDisplayName : undefined,
        responseModel: typeof cm.responseModel === 'string' ? cm.responseModel : undefined, responseModelFull: typeof cm.responseModelFull === 'string' ? cm.responseModelFull : undefined,
        customMetadata: cmMeta, timeToFirstToken: dur(cm.timeToFirstToken), streamingDuration: dur(cm.streamingDuration),
        usage: { model: numVal(u.model), inputTokens: numStr(u.inputTokens), outputTokens: numStr(u.outputTokens), thinkingOutputTokens: numStr(u.thinkingOutputTokens), responseOutputTokens: numStr(u.responseOutputTokens), cacheWriteTokens: numStr(u.cacheWriteTokens), cacheReadTokens: numStr(u.cacheReadTokens), apiProvider: u.apiProvider, messageId: typeof u.messageId === 'string' ? u.messageId : undefined, responseId: typeof u.responseId === 'string' ? u.responseId : undefined },
        retryInfos: Array.isArray(cm.retryInfos) ? cm.retryInfos.filter((ri) => ri && ri.usage).map((ri) => ({ usage: { outputTokens: numStr(ri.usage.outputTokens), responseOutputTokens: numStr(ri.usage.responseOutputTokens), thinkingOutputTokens: numStr(ri.usage.thinkingOutputTokens) } })) : [],
        chatStartMetadata: csm ? { createdAt: ts(csm.createdAt), startStepIndex, checkpointIndex: numVal(csm.checkpointIndex), stepsCoveredByCheckpoint: numVal(csm.stepsCoveredByCheckpoint), contextWindowMetadata: cw ? { estimatedTokensUsed: numVal(cw.estimatedTokensUsed ?? (cw.tokenBreakdown && cw.tokenBreakdown.totalTokens)), maxContextTokens: numVal(cw.maxContextTokens) } : undefined } : undefined,
      },
    };
  };
  if (params.method === 'GetCascadeTrajectoryGeneratorMetadata') {
    if (typeof activeLs.getCascadeTrajectoryGeneratorMetadata !== 'function') {
      return { ok: false, error: 'renderer_gm_unavailable' };
    }
    const gmOffset = Number.isInteger(params.generatorMetadataOffset) && params.generatorMetadataOffset >= 0 ? params.generatorMetadataOffset : 0;
    const page = await activeLs.getCascadeTrajectoryGeneratorMetadata({
      cascadeId: params.cascadeId,
      generatorMetadataOffset: gmOffset,
      includeMessages: false,
    });
    const rawItems = (page && (Array.isArray(page.generatorMetadata) ? page.generatorMetadata : Array.isArray(page.generatorMetadatas) ? page.generatorMetadatas : [])) || [];
    const gms = [];
    for (let i = 0; i < rawItems.length; i += 1) {
      const g = rawItems[i];
      const cm = (g && g.chatModel) || (g && g.metadata && g.metadata.case === 'chatModel' ? g.metadata.value : null);
      if (cm && cm.usage) gms.push(mapGm(cm, Array.isArray(g.stepIndices) ? g.stepIndices.map(Number) : [], 0));
    }
    const out = {
      generatorMetadata: gms,
      ...(numVal(page && page.numTotalGeneratorMetadata) !== undefined ? { numTotalGeneratorMetadata: numVal(page.numTotalGeneratorMetadata) } : {}),
      ...(numVal(page && page.numTotalSteps) !== undefined ? { numTotalSteps: numVal(page.numTotalSteps) } : {}),
    };
    return gms.length >= 128 ? { ok: true, packed: JSON.stringify(out) } : { ok: true, data: out };
  }
  if (params.method === 'GetCascadeTrajectory') {
    const lowerCid = String(params.cascadeId || '').toLowerCase();
    const preMap = getTrajPreCheckMap();
    const readPreTuple = () => {
      const lv = readLiveAgentState(params.cascadeId);
      const sms = findReduxSummaries();
      const sm = (sms && (sms[params.cascadeId] || sms[lowerCid])) || null;
      return { lv, pre: snapPreTrajSig(lv, sm) };
    };
    const saveTrajBaseline = (entryData) => {
      if (!preMap || !entryData.lastStepSig) return;
      const { pre } = readPreTuple();
      if (!pre || (pre.sc === undefined && !pre.mod)) return;
      preMap.delete(lowerCid);
      preMap.set(lowerCid, { ...entryData, ls: activeLs, pre });
      while (preMap.size > 16) preMap.delete(preMap.keys().next().value);
    };
    const preRead = params.force !== true && preMap ? readPreTuple() : null;
    const base = preRead && preMap ? preMap.get(lowerCid) : null;
    const callerBaseMatch =
      typeof params.lastStepCount === 'number' &&
      typeof params.lastStepSig === 'string' &&
      Boolean(params.lastStepSig) &&
      (params.lastStepCount === base?.totalSteps || params.lastStepCount === base?.ownStepCount) &&
      params.lastStepSig === base?.lastStepSig;
    if (
      base &&
      base.ls === activeLs &&
      base.lastStepSig &&
      callerBaseMatch &&
      preRead.pre &&
      (preRead.pre.sc !== undefined || preRead.pre.mod > 0) &&
      !isRunningStatus(preRead.pre.st) &&
      !isRunningStatus(base.rawStatus) &&
      preRead.pre.sc === base.pre.sc &&
      preRead.pre.st === base.pre.st &&
      preRead.pre.mod === base.pre.mod &&
      preRead.pre.cwu === base.pre.cwu &&
      preRead.pre.cmp === base.pre.cmp
    ) {
      const cwuHit = (preRead.lv && preRead.lv.contextWindowUsage) || base.contextWindowUsage;
      const cmpHit = (preRead.lv && preRead.lv.compactedAtStepIndices) || base.compactedAtStepIndices;
      return {
        ok: true,
        data: {
          unchanged: true,
          status: base.rawStatus,
          numTotalSteps: base.ownStepCount ?? base.totalSteps,
          numTotalGeneratorMetadata: base.ownGmCount ?? base.totalGms,
          ...(base.rawTotalSteps !== undefined ? { rawTotalSteps: base.rawTotalSteps } : {}),
          lastStepSig: base.lastStepSig,
          ...(cwuHit ? { contextWindowUsage: cwuHit } : {}),
          ...(cmpHit ? { compactedAtStepIndices: cmpHit } : {}),
        },
      };
    }
    const t = await activeLs.getCascadeTrajectory({ cascadeId: params.cascadeId });
    const traj = (t && t.trajectory) || {}, rawSteps = Array.isArray(traj.steps) ? traj.steps : [], rawGms = Array.isArray(traj.generatorMetadata) ? traj.generatorMetadata : [];
    const liveState = readLiveAgentState(params.cascadeId), rawStatus = typeof (t && t.status) === 'bigint' ? Number(t.status) : (t && t.status);
    const totalSteps = numVal(t && t.numTotalSteps) ?? rawSteps.length, totalGms = numVal(t && t.numTotalGeneratorMetadata) ?? rawGms.length;
    const selfId = String(traj.cascadeId || params.cascadeId || '').trim().toLowerCase();
    const fk = sliceForkRenderer(
      traj, selfId, rawSteps, rawGms,
      (liveState && liveState.contextWindowUsage) || projectContextWindowUsage((t && t.contextWindowUsage) || traj.contextWindowUsage),
      (liveState && liveState.compactedAtStepIndices) || projectCompactedIndices((t && (t.compactedAtStepIndices || t.compactionInfo)) || traj.compactedAtStepIndices || traj.compactionInfo)
    );
    const { forkBase, trajectoryType, rawTm, rawRefs, cwu: contextWindowUsage, cmp: compactedAtStepIndices, postGms, getCm } = fk;
    const ownStepCount = forkBase > 0 ? rawSteps.length - forkBase : totalSteps, ownGmCount = forkBase > 0 ? postGms.length : totalGms;
    const lRaw = rawSteps.length > 0 ? rawSteps[rawSteps.length - 1] : null, lM = (lRaw && lRaw.metadata) || {};
    const lGm = rawGms.length > 0 ? rawGms[rawGms.length - 1] : null, lCm = getCm(lGm), lU = lCm && lCm.usage;
    const lSt = typeof (lRaw && lRaw.status) === 'bigint' ? Number(lRaw.status) : (lRaw && lRaw.status) ?? '';
    const lastStepSig = [rawStatus ?? '', rawSteps.length, totalGms, ((lRaw && lRaw.step && lRaw.step.case) || '') + ':' + lSt + ':' + tsSec(lM.completedAt) + ':' + tsSec(lM.startedAt) + ':' + tsSec(lM.createdAt), lU ? (numStr(lU.inputTokens) || '') + ':' + (numStr(lU.outputTokens) || '') : '', contextWindowUsage ? contextWindowUsage.estimatedTokensUsed + ':' + (contextWindowUsage.maxContextTokens ?? '') + ':' + (contextWindowUsage.estimatedAfterCompaction ? 1 : 0) + ':' + (contextWindowUsage.lastStepIndex ?? '') : '', compactedAtStepIndices ? compactedAtStepIndices.length + ':' + compactedAtStepIndices[compactedAtStepIndices.length - 1] : ''].join('|');
    saveTrajBaseline({ rawStatus, totalSteps, totalGms, ownStepCount, ownGmCount, ...(forkBase > 0 ? { rawTotalSteps: totalSteps } : {}), lastStepSig, contextWindowUsage, compactedAtStepIndices });
    if (params.force !== true && typeof params.lastStepCount === 'number' && typeof params.lastStepSig === 'string' && params.lastStepSig && params.lastStepSig === lastStepSig && (params.lastStepCount === ownStepCount || params.lastStepCount === totalSteps)) {
      return { ok: true, data: { unchanged: true, status: rawStatus, numTotalSteps: ownStepCount, numTotalGeneratorMetadata: ownGmCount, ...(forkBase > 0 ? { rawTotalSteps: totalSteps } : {}), lastStepSig, ...(contextWindowUsage ? { contextWindowUsage } : {}), ...(compactedAtStepIndices ? { compactedAtStepIndices } : {}) } };
    }
    const steps = (forkBase > 0 ? rawSteps.slice(forkBase) : rawSteps).map((s) => {
      const sc = (s && s.step && s.step.case) || '';
      const sv = (s && s.step && s.step.value) || null;
      const m = (s && s.metadata) || {};
      const item = {
        type: typeof (s && s.type) === 'bigint' ? Number(s.type) : (s && s.type),
        status: typeof (s && s.status) === 'bigint' ? Number(s.status) : (s && s.status),
        stepCase: sc,
        metadata: {
          createdAt: ts(m.createdAt),
          startedAt: ts(m.startedAt),
          completedAt: ts(m.completedAt),
          hasToolCall: Boolean(m.toolCall),
        },
      };
      if (sc === 'plannerResponse' && sv && typeof sv === 'object') {
        item.hasToolCalls = Array.isArray(sv.toolCalls) && sv.toolCalls.length > 0;
        item.hasResponseText = typeof sv.response === 'string' && sv.response.trim().length > 0;
      } else if (sc === 'invokeSubagent' && sv && typeof sv === 'object') {
        const cid = typeof sv.conversationId === 'string' && guidRe.test(sv.conversationId) ? sv.conversationId : undefined;
        const res = Array.isArray(sv.results)
          ? sv.results.map((x) => (x && typeof x.conversationId === 'string' && guidRe.test(x.conversationId) ? { conversationId: x.conversationId } : null)).filter(Boolean)
          : [];
        if (cid || res.length) item.invokeSubagent = { conversationId: cid, results: res };
      } else {
        const cp = (sc === 'checkpoint' ? sv : null) || (s && s.checkpoint && typeof s.checkpoint === 'object' ? s.checkpoint : null);
        if (cp && typeof cp === 'object') {
          const sumTok =
            estStrTok(cp.userIntent) +
            estStrTok(cp.sessionSummary) +
            estStrTok(cp.codeChangeSummary) +
            estStrTok(cp.memorySummary);
          const cpCw = cp.contextWindowMetadata && typeof cp.contextWindowMetadata === 'object' ? cp.contextWindowMetadata : null;
          const cpCwEst = cpCw ? numVal(cpCw.estimatedTokensUsed ?? (cpCw.tokenBreakdown && cpCw.tokenBreakdown.totalTokens)) : undefined;
          const cpCwMax = cpCw ? numVal(cpCw.maxContextTokens) : undefined;
          item.checkpoint = {
            ...(numVal(cp.checkpointIndex) !== undefined ? { checkpointIndex: numVal(cp.checkpointIndex) } : {}),
            intentOnly: Boolean(cp.intentOnly),
            ...(numVal(cp.includedStepIndexStart) !== undefined ? { includedStepIndexStart: numVal(cp.includedStepIndexStart) } : {}),
            ...(numVal(cp.includedStepIndexEnd) !== undefined ? { includedStepIndexEnd: numVal(cp.includedStepIndexEnd) } : {}),
            ...(cp.renderLatestCheckpoint !== undefined ? { renderLatestCheckpoint: Boolean(cp.renderLatestCheckpoint) } : {}),
            ...(cp.modelSummarizationFailed !== undefined ? { modelSummarizationFailed: Boolean(cp.modelSummarizationFailed) } : {}),
            ...(cp.usedFallbackSummary !== undefined ? { usedFallbackSummary: Boolean(cp.usedFallbackSummary) } : {}),
            ...(sumTok > 0 ? { summaryTokens: sumTok } : {}),
            ...(cpCwEst !== undefined
              ? {
                  contextWindowMetadata: {
                    estimatedTokensUsed: cpCwEst,
                    ...(cpCwMax !== undefined && cpCwMax > 0 ? { maxContextTokens: cpCwMax } : {}),
                  },
                }
              : {}),
          };
        }
      }
      return item;
    });
    const gms = [];
    if (forkBase > 0) for (let i = 0; i < postGms.length; i += 1) gms.push(mapGm(postGms[i].cm, postGms[i].si, forkBase));
    else for (let i = 0; i < rawGms.length; i += 1) { const g = rawGms[i], cm = getCm(g); if (cm && cm.usage) gms.push(mapGm(cm, Array.isArray(g.stepIndices) ? g.stepIndices.map(Number) : [], 0)); }
    const trajMeta = projectTrajMeta(rawTm), parentReferences = projectParentRefs(rawRefs);
    const dataObj = {
      status: rawStatus,
      numTotalSteps: forkBase > 0 ? steps.length : numVal(t && t.numTotalSteps),
      numTotalGeneratorMetadata: forkBase > 0 ? gms.length : numVal(t && t.numTotalGeneratorMetadata),
      ...(forkBase > 0 ? { rawTotalSteps: totalSteps } : {}),
      lastStepSig,
      ...(contextWindowUsage ? { contextWindowUsage } : {}),
      ...(compactedAtStepIndices ? { compactedAtStepIndices } : {}),
      trajectory: {
        cascadeId: traj.cascadeId || params.cascadeId, steps, generatorMetadata: gms,
        ...(trajectoryType !== undefined ? { trajectoryType } : {}),
        ...(trajMeta ? { metadata: trajMeta } : {}),
        ...(parentReferences.length ? { parentReferences } : {}),
        ...(forkBase > 0 ? { _forkSliced: true } : {}),
      },
    };
    return steps.length >= 256 || gms.length >= 128 ? { ok: true, packed: JSON.stringify(dataObj) } : { ok: true, data: dataObj };
  }
  return { ok: false, error: 'unsupported_method' };
};
try {
  const firstRes = await execWithLs(ls);
  if (firstRes && !firstRes.ok && usedCache && firstRes.error === 'renderer_summaries_unavailable') {
    clearCachedLs();
    const retryLs = findLs(true);
    if (retryLs && retryLs !== ls) return await execWithLs(retryLs, true);
  }
  return firstRes;
} catch (err) {
  if (usedCache) {
    clearCachedLs();
    const retryLs = findLs(true);
    if (retryLs && retryLs !== ls) {
      try {
        return await execWithLs(retryLs, true);
      } catch (retryErr) {
        return { ok: false, error: String((retryErr && retryErr.message) || retryErr || 'renderer_rpc_failed') };
      }
    }
  }
  return { ok: false, error: String((err && err.message) || err || 'renderer_rpc_failed') };
}
};
})()`;

export const RENDERER_RPC_DISPATCHER_VERSION = crypto.createHash('sha256').update(RENDERER_RPC_DISPATCHER_FN).digest('hex').slice(0, 12);
const RENDERER_RPC_VERSION_LITERAL = serializeJsonForEval(RENDERER_RPC_DISPATCHER_VERSION);

export function buildRendererRpcCallExpression(method, body = {}) {
  const argLiteral = serializeJsonForEval(buildRendererRpcParams(method, body));
  return `((p) => { const g = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null; const fn = g && g.__agPrismRendererRpc; return typeof fn === 'function' && fn.__v === ${RENDERER_RPC_VERSION_LITERAL} ? fn(p) : { ok: false, needInstall: true }; })(${argLiteral})`;
}

export function buildRendererRpcExpression(method, body = {}) {
  const argLiteral = serializeJsonForEval(buildRendererRpcParams(method, body));
  return `((p) => {
  const g = typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null;
  let fn = g && g.__agPrismRendererRpc;
  if (typeof fn !== 'function' || fn.__v !== ${RENDERER_RPC_VERSION_LITERAL}) {
    try { if (g) delete g.__agPrismLazyQuota; } catch {}
    fn = ${RENDERER_RPC_DISPATCHER_FN};
    try { fn.__v = ${RENDERER_RPC_VERSION_LITERAL}; } catch {}
    if (g) { try { Object.defineProperty(g, '__agPrismRendererRpc', { value: fn, configurable: true, writable: true, enumerable: false }); } catch { try { g.__agPrismRendererRpc = fn; } catch {} } }
  }
  return fn(p);
})(${argLiteral})`;
}
