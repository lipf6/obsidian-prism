// Upstream: ATtacK030130/antigrative-dashboard v0.9.1 (MIT License — Copyright (c) 2026 AG Pulse contributors)
// Integrated & adapted for Obsidian Prism under GPL-3.0-only compatibility terms.
// Supports isolated dataDir & cdpPort options and enriches listConversations with subagent/workspace metadata.
import { BackgroundStatistics } from './background-statistics.mjs';
import { dirname, join } from 'node:path';
import { collectionFailure } from './collection-state.mjs';
import { createHash } from 'node:crypto';
import { quotaAccountHash, quotaContextKey } from '../../../../src/daemon/quota-guard.mjs';
import { AntigravityClient } from './client.mjs';
import { quotaMetrics, trajectoryMetrics } from './metrics.mjs';
import { extractModelEnums, extractModelLabelMap } from './renderer-rpc-normalizers.mjs';
import { SessionHistory, usableMetrics, reconcileMetrics, safeMetrics } from './history.mjs';
import { TranscriptReader } from './transcript.mjs';
import { DelegatedUsage } from './delegated-usage.mjs';
import { safeTaskUsage } from './task-usage.mjs';
import { delegatedIds } from './delegation.mjs';
import { platformPaths } from '../../compat/platform.mjs';

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCAL_SCOPE = createHash('sha256').update('ag-pulse:local-unauthenticated').digest('hex');
const BACKGROUND_RECHECK_MS = 5 * 60 * 1000, BACKGROUND_MANUAL_COOLDOWN_MS = 10 * 1000;

function extractWorkspaceName(sum) {
  if (!sum || typeof sum !== 'object') return '';
  const wsList = sum.workspaces || sum.trajectoryMetadata?.workspaces;
  const first = Array.isArray(wsList) && wsList.length ? wsList[0] : null;
  const raw = String(first?.workspaceFolderAbsoluteUri || first?.gitRootAbsoluteUri || first?.uri || first?.path || sum.workspaceUri || sum.workspacePath || sum.trajectoryMetadata?.workspaceUri || '').trim();
  if (!raw) return '';
  try { return decodeURIComponent(raw.replace(/^file:\/\//i, '')).replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean).at(-1) || ''; }
  catch { return raw.replace(/[\\/]+$/, '').split(/[\\/]/).filter(Boolean).at(-1) || ''; }
}

function toIsoResetTime(raw) {
  if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(raw)) return raw;
  if (raw && typeof raw === 'object' && raw.seconds !== undefined) {
    const sec = Number(raw.seconds), nanos = Number(raw.nanos ?? 0);
    if (Number.isFinite(sec) && sec > 0) return new Date(sec * 1000 + Math.floor((Number.isFinite(nanos) ? nanos : 0) / 1e6)).toISOString();
  }
  if (typeof raw === 'number' || typeof raw === 'bigint') {
    const n = Number(raw);
    if (Number.isFinite(n) && n > 0) return new Date(n > 1e11 ? n : n * 1000).toISOString();
  }
  return null;
}

const QUOTA_CLAUDE_RE = /claude|anthropic|sonnet|opus|haiku|gpt|openai|\bo[134]\b|(?:^|[-_\s])3p(?:$|[-_\s])|third[-_\s]?party/i;
const QUOTA_GEMINI_RE = /gemini|google|neon|carbon|hydrogen|argon|helium|orchestrator|wtu|pro|flash/i;
const parseResetMs = (w) => { const ms = typeof w?.resetAt === 'string' ? Date.parse(w.resetAt) : NaN; return Number.isFinite(ms) ? ms : NaN; };
const isUsableWin = (w) => Boolean(w && w.available === true && w.disabled !== true && (w.remaining !== null || w.amount !== null));
const canonicalQuotaPoolKey = (g) => {
  if (!g || typeof g !== 'object') return '';
  const m = (s) => (QUOTA_CLAUDE_RE.test(s) ? 'claude' : QUOTA_GEMINI_RE.test(s) ? 'gemini' : '');
  return m([g.id, g.groupId, g.name, g.label, g.displayName, g.windows?.['5h']?.id, g.windows?.weekly?.id].filter(Boolean).join(' ')) || (g.description ? m(g.description) : '') || String(g.id || '').trim();
};
const canonicalPoolName = (key, fallback) => (key === 'claude' ? 'Claude / GPT' : key === 'gemini' ? 'Gemini' : fallback);
const pickQuotaWindow = (sgWin, lgWin, rollingFallback) => {
  if (!isUsableWin(lgWin)) return sgWin || lgWin;
  if (!isUsableWin(sgWin)) return lgWin;
  const lgReset = parseResetMs(lgWin), sgReset = parseResetMs(sgWin);
  if (rollingFallback && Number.isFinite(lgReset) && Number.isFinite(sgReset)) {
    if (!sgWin.expired && lgReset > sgReset && sgWin.remaining !== null && lgWin.remaining >= sgWin.remaining) return sgWin;
    if (!lgWin.expired && sgReset > lgReset && lgWin.remaining !== null && sgWin.remaining >= lgWin.remaining) return lgWin;
  }
  if (Number.isFinite(lgReset) && Number.isFinite(sgReset) && lgReset !== sgReset) return lgReset > sgReset ? lgWin : sgWin;
  return lgWin.remaining !== null && (sgWin.remaining === null || lgWin.remaining <= sgWin.remaining) ? lgWin : sgWin;
};
const mergeQuotaPair = (base, incoming, fromStatus = false) => {
  const windows = { ...(base.windows || {}) };
  for (const k of ['5h', 'weekly']) {
    const p = pickQuotaWindow(base.windows?.[k], incoming.windows?.[k], fromStatus && k === '5h');
    if (p) windows[k] = p;
  }
  return { ...base, name: canonicalPoolName(base.id, base.name || incoming.name), description: base.description || incoming.description || '', windows };
};
const normalizeQuotaList = (groups) => {
  const byKey = new Map(), unnamed = [];
  for (const raw of groups) {
    if (!raw || typeof raw !== 'object') continue;
    const key = canonicalQuotaPoolKey(raw), name = canonicalPoolName(key, raw.name);
    const norm = key && (raw.id !== key || raw.name !== name) ? { ...raw, id: key, name } : raw;
    if (!key) { unnamed.push(norm); continue; }
    const prev = byKey.get(key);
    byKey.set(key, prev ? mergeQuotaPair(prev, norm) : norm);
  }
  return [...byKey.values(), ...unnamed];
};

export function fallbackQuotaFromUserStatus(user, now = Date.now()) {
  const configs = user?.userStatus?.cascadeModelConfigData?.clientModelConfigs;
  if (!Array.isArray(configs) || !configs.length) return [];
  const groups = new Map();
  for (const cfg of configs) {
    const qi = cfg?.quotaInfo;
    if (!qi || typeof qi !== 'object') continue;
    const resetTime = toIsoResetTime(qi.resetTime ?? qi.resetAt);
    const resetMs = resetTime ? Date.parse(resetTime) : NaN;
    const rawFrac = qi.remainingFraction ?? qi.remaining?.remainingFraction ?? qi.remaining;
    let fracNum = typeof rawFrac === 'number' || (typeof rawFrac === 'string' && rawFrac.trim() !== '') ? Number(rawFrac) : NaN;
    if (rawFrac == null && Number.isFinite(resetMs) && resetMs > now) fracNum = 0;
    if (!Number.isFinite(fracNum) || fracNum < 0 || fracNum > 1) continue;
    if (fracNum === 0 && !resetTime && qi.remainingAmount === undefined) continue;
    const label = String(cfg.label || cfg.displayName || cfg.modelId || cfg.modelOrAlias?.model || cfg.model || cfg.id || '').trim();
    const modelId = String(cfg.modelId || cfg.modelOrAlias?.choice?.value || cfg.modelOrAlias?.model || cfg.model || cfg.id || '').trim();
    const hay = `${label} ${modelId}`.toLowerCase();
    let family = 'model';
    let displayName = label || modelId || 'Quota Pool';
    if (QUOTA_CLAUDE_RE.test(hay)) { family = 'claude'; displayName = 'Claude / GPT'; }
    else if (QUOTA_GEMINI_RE.test(hay)) { family = 'gemini'; displayName = 'Gemini'; }
    else if (modelId || label) { family = (modelId || label).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'model'; }
    let winKey = '5h';
    if (typeof qi.window === 'string' && qi.window.trim()) {
      winKey = /week|7d|7_days/i.test(qi.window) ? 'weekly' : '5h';
    } else if (resetTime) {
      const resetMs = Date.parse(resetTime);
      if (Number.isFinite(resetMs) && resetMs - now > 6 * 3600 * 1000) {
        winKey = 'weekly';
      }
    }
    const bucket = {
      bucketId: `${family}-${winKey}`,
      window: winKey,
      remainingFraction: fracNum,
      ...(qi.remainingAmount !== undefined ? { remainingAmount: qi.remainingAmount } : {}),
      ...(resetTime ? { resetTime } : {}),
      disabled: qi.disabled === true,
      description: displayName,
    };
    let g = groups.get(family);
    if (!g) groups.set(family, g = { displayName, description: '', buckets: new Map() });
    const prev = g.buckets.get(winKey), exp = Number.isFinite(resetMs) && resetMs <= now, pExp = prev && Number.isFinite(prev._rm) && prev._rm <= now;
    if (!prev || (pExp && !exp) || (pExp === exp && fracNum < prev.remainingFraction)) { bucket._rm = resetMs; g.buckets.set(winKey, bucket); }
  }
  if (!groups.size) return [];
  return quotaMetrics({ groups: [...groups.values()].map((g) => ({ displayName: g.displayName, description: g.description, buckets: [...g.buckets.values()] })) }, now);
}

export class MetricsStore {
  constructor(clientOrOpts = undefined, maybeOpts = {}) {
    const isClientInstance = clientOrOpts && typeof clientOrOpts.call === 'function';
    const opts = isClientInstance ? (maybeOpts || {}) : (clientOrOpts || maybeOpts || {});
    const resolvedDataDir = opts.dataDir || platformPaths().data;
    const cdpPort = opts.cdpPort ?? opts.debugPort ?? null;
    const client = isClientInstance
      ? clientOrOpts
      : (opts.client || new AntigravityClient({ quotaGuard: opts.quotaGuard, ...(cdpPort ? { cdpPort } : {}), ...(typeof opts.rendererRpc === 'function' ? { rendererRpc: opts.rendererRpc } : {}), ...(opts.dataDir ? { paths: () => platformPaths({ dataDir: resolvedDataDir }) } : {}) }));
    if (cdpPort && typeof client.setCdpPort === 'function') client.setCdpPort(cdpPort);

    const history = opts.history || new SessionHistory(join(resolvedDataDir, 'history-v1'));
    const background = opts.background, owns = opts.owns || (() => true);
    this.dataDir = resolvedDataDir;
    this.client = client;
    this._quotaForceRefreshGuard = isClientInstance ? (opts.quotaGuard || null) : null;
    this._lastQuotaCooldownMs = 0;
    this.quotaScopeKey = opts.quotaScopeKey;
    this.history = history;
    this.onTrajectory = opts.onTrajectory || null;
    this.onBackgroundResult = opts.onBackgroundResult || null;
    this.onLiveUsageSnapshot = typeof opts.onLiveUsageSnapshot === 'function' ? opts.onLiveUsageSnapshot : null;
    this.transcripts = opts.transcripts;
    this.owns = owns;
    this.background = background === undefined ? (typeof client.streamTrajectoryPage === 'function' && history.directory ? new BackgroundStatistics({ directory: join(dirname(history.directory), 'collection-jobs'), owns: () => this.owned(), onComplete: (...args) => this.acceptBackground(...args) }) : null) : background;
    if (this.background && client.reader) client.reader.isBackgroundManaged = id => this.sessions.get(id)?.backgroundOnly === true;
    this.delegated = new DelegatedUsage(client, {
      owns,
      maxAgents: 24,
      refreshMs: 30000,
      onSource: async (scope, id, raw, options = {}) => {
        if (!this.owned() || scope !== this.storageScope() || (options.isCurrent && options.isCurrent() !== true)) return;
        if (this.onTrajectory) await this.onTrajectory(scope, id, raw, options);
        const parentId = options?.guardKey?.id, baseSum = this._findSummary(id);
        const summary = parentId && parentId !== id ? { ...(baseSum || {}), parentConversationId: baseSum?.parentConversationId || parentId, subagent: true } : baseSum;
        this._emitLiveUsage(scope, id, raw, null, summary);
      },
      onUpdate: async (scope, id, taskUsage, delegatedConversations) => {
        const entry = this.sessions.get(id);
        if (!this.owned() || scope !== this.storageScope() || !entry?.data) return;
        const identity = this.identity, epoch = this.epoch;
        const current = () => this.owned() && identity === this.identity && epoch === this.epoch && this.sessions.get(id) === entry;
        entry.data = { ...entry.data, taskUsage, delegatedConversations };
        try {
          const saved = await this.history.save(scope, id, entry.data, { isCurrent: current });
          if (saved && current()) entry.savedAt = saved.savedAt;
        } catch {
          if (current()) this.persistenceError = '统计暂时无法保存到本地';
        }
      },
    });
  }

  setCdpPort(port) { if (this.client && typeof this.client.setCdpPort === 'function') this.client.setCdpPort(port); }
  _findSummary(id) {
    const low = String(id || '').toLowerCase(), map = this.client?.reader?.summaries;
    return this.summaries.find((s) => s?.id?.toLowerCase?.() === low) || map?.[id] || map?.[low] || null;
  }
  _emitLiveUsage(scope, conversationId, raw, fresh = null, summary = null) {
    if (!this.onLiveUsageSnapshot || !raw || raw.unchanged === true) return;
    try { const r = this.onLiveUsageSnapshot({ scope, conversationId, raw, fresh, summary }); if (r && typeof r.catch === 'function') r.catch(() => {}); } catch {}
  }

  storageScope(identity = this.identity) { return identity || LOCAL_SCOPE; }
  userStatus = null;
  userStatusAt = 0;
  isUsingLocalGeminiApiKey = false;
  _identityEmail = null;
  quota = null;
  quotaAt = 0;
  quotaDegraded = false;
  quotaDegradedCount = 0;
  quotaDegradedRetryAfter = 0;
  quotaStaleReason = null;
  lastResetRefreshAttemptAt = 0;
  quotaFailureCount = 0;
  quotaRetryAfter = 0;
  quotaLastError = null;
  quotaPending = null;
  identity = null;
  serverPid = null;
  summaries = [];
  summariesAt = 0;
  sessions = new Map();
  persistenceError = null;
  usagePersistenceError = false;
  usagePersistenceFailures = new Set();
  usagePersistenceFailureVersions = new Map();
  usagePersistenceFailureSerial = 0;
  epoch = 0;
  disposed = false;

  _resetAccount(clearUser) {
    this.epoch++;
    this.knownModelEnums = null;
    this.knownModelLabels = null;
    this.background?.reset();
    this.delegated.reset();
    this.transcripts?.reset();
    this.client.resetTrajectories?.();
    this.quota = null;
    this.quotaAt = 0;
    this.lastResetRefreshAttemptAt = 0;
    this._resetQuotaState(clearUser);
    this.identity = null;
    this.sessions.clear();
    this.summaries = [];
    this.summariesAt = 0;
    this.summariesPending = null;
    this.clearUsagePersistenceErrors();
  }

  _resetQuotaState(clearUser = false) {
    if (clearUser) {
      this.userStatus = null;
      this.userStatusAt = 0;
      this.isUsingLocalGeminiApiKey = false;
      this._identityEmail = null;
      this.quotaPending = null;
    }
    this.quotaDegraded = false;
    this.quotaDegradedCount = 0;
    this.quotaDegradedRetryAfter = 0;
    this.quotaStaleReason = null;
    this.quotaFailureCount = 0;
    this.quotaRetryAfter = 0;
    this.quotaLastError = null;
  }

  owned() { return !this.disposed && this.owns() === true; }
  setUsagePersistenceError(source, failed) {
    if (failed) {
      this.usagePersistenceFailures.add(source);
      this.usagePersistenceFailureVersions.set(source, ++this.usagePersistenceFailureSerial);
    } else {
      this.usagePersistenceFailures.delete(source);
      this.usagePersistenceFailureVersions.delete(source);
    }
    this.usagePersistenceError = this.usagePersistenceFailures.size > 0;
  }
  usageFailureVersion(source) { return this.usagePersistenceFailureVersions.get(source) || 0; }
  clearUsagePersistenceErrors() { this.usagePersistenceFailures.clear(); this.usagePersistenceFailureVersions.clear(); this.usagePersistenceError = false; }

  evictSessions(keepId = null) {
    if (this.sessions.size > 32) {
      for (const [oldId, oldEntry] of this.sessions) {
        if (this.sessions.size <= 32) break;
        if (oldId === keepId || oldEntry?.pending) continue;
        if (oldEntry?.backgroundOnly && this.background?.state(oldId)?.state === 'processing') continue;
        this.sessions.delete(oldId);
      }
    }
  }

  async cachedSession(id) {
    if (!this.owned() || !GUID.test(id)) return null;
    id = id.toLowerCase();
    const identity = this.identity, scope = this.storageScope(identity), epoch = this.epoch;
    const entry = this.sessions.get(id);
    if (usableMetrics(entry?.data)) return { ...entry.data, transcriptRestoredFromHistory: !!entry.data.transcriptStats, restoredFromHistory: true, savedAt: entry.savedAt || null };
    const saved = await this.history.load(scope, id);
    if (!this.owned() || identity !== this.identity || epoch !== this.epoch) return null;
    if (!saved) return null;
    if (!this.sessions.has(id)) {
      this.sessions.set(id, { data: saved.metrics, savedAt: saved.savedAt, updatedAt: 0 });
      this.evictSessions(id);
    }
    return { ...saved.metrics, transcriptRestoredFromHistory: !!saved.metrics.transcriptStats, restoredFromHistory: true, savedAt: saved.savedAt };
  }

  async refreshQuota(force = false, opts = null) {
    if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
    const now = Date.now();
    this._lastQuotaCooldownMs = 0;
    let manualForce = opts?.manualForce === true && !this.isUsingLocalGeminiApiKey, guardScope = this.quotaScopeKey || this.client?.server?.scopeKey || 'local';
    if (manualForce && this._quotaForceRefreshGuard && !this.client?._quotaForceRefreshGuard) {
      const prep = this._quotaForceRefreshGuard.prepare({ forceRefresh: true }, quotaContextKey(guardScope, this.identity || 'anon'), false);
      if (prep.downgraded) { manualForce = false; this._lastQuotaCooldownMs = prep.remainingMs || 0; }
    }
    const USER_STATUS_TTL_MS = 60000;
    const resetDue =
      now - (this.lastResetRefreshAttemptAt || 0) >= USER_STATUS_TTL_MS &&
      Array.isArray(this.quota) &&
      this.quota.some((g) => ['5h', 'weekly'].some((k) => {
        const w = g?.windows?.[k];
        if (!w || w.available === false || w.disabled === true) return false;
        const ms = parseResetMs(w);
        return Number.isFinite(ms) && ms <= now && this.quotaAt < ms;
      }));
    const applyLiveExpiry = (groups) => {
      if (!Array.isArray(groups)) return groups;
      let changed = false;
      const next = groups.map((g) => {
        if (!g?.windows) return g;
        let gChanged = false;
        const nextWin = { ...g.windows };
        for (const k of ['5h', 'weekly']) {
          const w = nextWin[k];
          if (!w || w.available === false || w.disabled === true || w.expired) continue;
          const ms = parseResetMs(w);
          if (Number.isFinite(ms) && ms <= now) {
            nextWin[k] = { ...w, expired: true };
            gChanged = true;
          }
        }
        if (!gChanged) return g;
        changed = true;
        return { ...g, windows: nextWin };
      });
      return changed ? next : groups;
    };
    if (force) {
      this.userStatus = null;
      this.userStatusAt = 0;
      this.quotaRetryAfter = 0;
      this.quotaDegradedRetryAfter = 0;
    } else {
      if (now < this.quotaRetryAfter) {
        if (this.quota) this.quota = applyLiveExpiry(this.quota);
        throw (this.quotaLastError || new Error('GetUserStatus temporarily unavailable'));
      }
      if (this.quotaDegraded && now < this.quotaDegradedRetryAfter) {
        if (this.quota) this.quota = applyLiveExpiry(this.quota);
        return;
      }
      const freshAt = this.userStatusAt || this.quotaAt || 0;
      if (!resetDue && !this.quotaDegraded && this.quota && now - freshAt < USER_STATUS_TTL_MS) {
        this.quota = applyLiveExpiry(this.quota);
        return;
      }
    }
    if (this.quotaPending) return this.quotaPending;
    if (resetDue) this.lastResetRefreshAttemptAt = now;
    const epoch = this.epoch;
    const pending = (async () => {
      let userStatus;
      const backoffs = [5000, 15000, 30000, 60000];
      try {
        userStatus = await this.client.call('GetUserStatus', manualForce ? { forceRefresh: true } : {});
      } catch (err) {
        if (!this.owned() || epoch !== this.epoch) throw new Error('后台已重新连接，请等待刷新');
        if (err?.message === 'Account changed during quota refresh') {
          this._resetAccount(true);
          throw err;
        }
        this.quotaFailureCount = Math.min((this.quotaFailureCount || 0) + 1, 4);
        const cooldownMs = backoffs[this.quotaFailureCount - 1] ?? 60000;
        this.quotaRetryAfter = Date.now() + cooldownMs;
        this.quotaLastError = err;
        if (this.quota) this.quota = applyLiveExpiry(this.quota);
        throw err;
      }
      if (!this.owned() || epoch !== this.epoch) throw new Error('后台已重新连接，请等待刷新');
      this.quotaFailureCount = 0;
      this.quotaRetryAfter = 0;
      this.quotaLastError = null;
      const nowTs = Date.now();
      this.userStatus = userStatus;
      this.userStatusAt = nowTs;
      this.isUsingLocalGeminiApiKey = Boolean(userStatus?.userStatus?.isUsingLocalGeminiApiKey);
      const prevEmail = this._identityEmail || null;
      const nextEmail = userStatus?.userStatus?.email || null;
      const identity = quotaAccountHash(nextEmail);
      if (identity !== this.identity || (prevEmail && nextEmail && prevEmail !== nextEmail)) {
        this._resetAccount(false);
      }
      this.identity = identity;
      if (manualForce && this._quotaForceRefreshGuard && !this.client?._quotaForceRefreshGuard) {
        this._quotaForceRefreshGuard.recordSuccess(userStatus, quotaContextKey(guardScope, identity || 'anon'));
      }
      this._identityEmail = nextEmail;
      const enums = extractModelEnums(userStatus);
      if (enums.size > 0) this.knownModelEnums = enums;
      const labels = extractModelLabelMap(userStatus);
      if (labels.size > 0) this.knownModelLabels = labels;
      const summaryQuota = userStatus?.quotaSummary?.groups?.length ? normalizeQuotaList(quotaMetrics(userStatus.quotaSummary, nowTs)) : [];
      const hasValidSummary = summaryQuota.some((g) => ['5h', 'weekly'].some((k) => isUsableWin(g?.windows?.[k])));
      const liveUsQuota = normalizeQuotaList(fallbackQuotaFromUserStatus(userStatus, nowTs));
      const summaryAt = Number(userStatus?.quotaSummaryAt || 0);
      const isCachedSummary = summaryAt > 0 && summaryAt < nowTs - 2000;
      let fbQuota = !hasValidSummary ? liveUsQuota : (!isCachedSummary || !liveUsQuota.length) ? summaryQuota : null;
      if (!fbQuota) {
        const liveById = new Map();
        for (const g of liveUsQuota) if (g?.id) liveById.set(g.id, g);
        fbQuota = summaryQuota.map((sg) => {
          const lg = sg?.id ? liveById.get(sg.id) : null;
          if (!lg) return sg;
          liveById.delete(sg.id);
          return mergeQuotaPair(sg, lg, true);
        });
        for (const lg of liveById.values()) fbQuota.push(lg);
      }
      if (fbQuota.length >= 1) {
        this.quota = fbQuota;
        this.quotaAt = nowTs;
        this.quotaDegraded = false;
        this.quotaDegradedCount = 0;
        this.quotaDegradedRetryAfter = 0;
        this.quotaStaleReason = null;
        return;
      }
      if (this.isUsingLocalGeminiApiKey) {
        this.quota = [];
        this.quotaAt = nowTs;
        this.quotaDegraded = false;
        this.quotaDegradedCount = 0;
        this.quotaDegradedRetryAfter = 0;
        this.quotaStaleReason = 'local_gemini_api_key';
        return;
      }
      const hasUsablePool = (groups) => Array.isArray(groups) && groups.some((g) => g?.windows && (g.windows['5h']?.available || g.windows.weekly?.available));
      this.quotaDegraded = true;
      this.quotaStaleReason = 'empty_quota_groups';
      this.quotaDegradedCount = Math.min((this.quotaDegradedCount || 0) + 1, 4);
      this.quotaDegradedRetryAfter = nowTs + (backoffs[this.quotaDegradedCount - 1] ?? 60000);
      if (!hasUsablePool(this.quota)) { this.quota = []; this.quotaAt = 0; }
    })().finally(() => { if (this.quotaPending === pending) this.quotaPending = null; });
    this.quotaPending = pending;
    return pending;
  }

  _isRemoteScope() {
    return /^(?:ssh|remote|wsl|dev-container):/i.test(String(this.quotaScopeKey || this.client?.server?.scopeKey || ''));
  }

  async listConversations(force = false) {
    if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
    const isRemote = this._isRemoteScope();
    if (!force && Date.now() - this.summariesAt < (isRemote ? 60000 : 12000)) return this.summaries;
    if (this.summariesPending) return this.summariesPending;
    const scope = this.identity, epoch = this.epoch;
    const p = (async () => {
      const response = await this.client.call('GetAllCascadeTrajectories', {
        excludeSubtrajectories: isRemote,
        ...(isRemote ? { remote: true } : {}),
      });
      if (!this.owned() || scope !== this.identity || epoch !== this.epoch) throw new Error('后台已重新连接，请等待刷新');
      const toEpochMs = (t) => {
        if (t === undefined || t === null || t === '') return 0;
        if (typeof t === 'bigint' || typeof t === 'number') {
          const n = Number(t);
          if (!Number.isFinite(n) || n <= 0) return 0;
          return n > 1e11 ? n : n * 1000;
        }
        if (typeof t === 'string') return Date.parse(t) || 0;
        if (typeof t === 'object' && t.seconds !== undefined) {
          const s = Number(t.seconds || 0);
          return Number.isFinite(s) && s > 0 ? s * 1000 : 0;
        }
        return 0;
      };
      this.summaries = Object.entries(response.trajectorySummaries || {})
        .map(([id, value]) => {
          const meta = value?.trajectoryMetadata || {};
          const subagent = Boolean(meta.parentConversationId) || Number(meta.nestingDepth || 0) > 0;
          const modMs = toEpochMs(value?.lastModifiedTime);
          const modIso = typeof value?.lastModifiedTime === 'string'
            ? value.lastModifiedTime
            : (modMs > 0 ? new Date(modMs).toISOString() : null);
          return {
            id,
            title: value?.summary || '未命名会话',
            modifiedAt: modIso || value?.lastModifiedTime,
            lastModifiedTime: value?.lastModifiedTime,
            createdTime: value?.createdTime,
            status: value?.status,
            stepCount: value?.stepCount,
            lastUserInputStepIndex: value?.lastUserInputStepIndex,
            trajectoryMetadata: meta,
            subagent,
            parentConversationId: meta.parentConversationId || null,
            rootConversationId: meta.rootConversationId || null,
            workspace: extractWorkspaceName(value),
            _sortMs: toEpochMs(value?.lastModifiedTime),
        };
      })
      .sort((a, b) => b._sortMs - a._sortMs);
      this.summariesAt = Date.now();
      return this.summaries;
    })();
    this.summariesPending = p;
    try { return await p; } finally { if (this.summariesPending === p) this.summariesPending = null; }
  }

  async acceptBackground(scope, id, result, { database, revision, isCurrent }) {
    const entry = this.sessions.get(id), epoch = this.epoch, identity = this.identity;
    const current = () => isCurrent() && this.owned() && scope === this.storageScope(identity) && identity === this.identity && epoch === this.epoch && this.sessions.get(id) === entry;
    if (!entry || !current()) return;
    const fresh = safeMetrics(result.metrics, id);
    fresh.delegatedConversations = [...new Set([...(result.delegatedIds || []), ...(entry.data?.delegatedConversations || [])])].filter(x => GUID.test(x)).slice(0, 128);
    const previousTask = safeTaskUsage(entry.data?.previousTaskUsage) || safeTaskUsage(entry.data?.taskUsage);
    if (previousTask) fresh.previousTaskUsage = previousTask;
    if (fresh.delegatedConversations.length || result.delegatedTruncated) {
      fresh.taskUsage = {
        tokens: { ...fresh.tokens, outputAvailable: fresh.tokens.outputRequests > 0, complete: false },
        cache: { ...fresh.cache, complete: false },
        ownTokens: fresh.tokens.totalTokens,
        subagentTokens: 0,
        subagents: Math.max(1, fresh.delegatedConversations.length),
        loadedSubagents: 0,
        state: 'partial',
        complete: false,
      };
    }
    if (this.onBackgroundResult) {
      try {
        await this.onBackgroundResult(scope, id, database, { isCurrent: current });
        if (current()) {
          this.setUsagePersistenceError('background:' + id, false);
          entry.backgroundUsageComplete = true;
        }
      } catch (error) {
        if (current()) {
          this.setUsagePersistenceError('background:' + id, true);
          entry.backgroundUsageComplete = false;
          throw error;
        }
        return;
      }
    }
    if (!current()) return;
    entry.data = { ...reconcileMetrics(entry.data, fresh, entry.savedAt || null), ...(previousTask ? { previousTaskUsage: previousTask } : {}), conversationId: id };
    entry.collection = null;
    entry.backgroundRevision = revision;
    entry.backgroundCheckedAt = Date.now();
    entry.backgroundCompletedAt = Date.now();
    entry.backgroundReady = true;
    entry.updatedAt = Date.now();
    entry.lastSuccessAt = new Date().toISOString();
    try {
      const saved = await this.history.save(scope, id, entry.data, { isCurrent: current });
      if (saved && current()) entry.savedAt = saved.savedAt;
    } catch {
      if (current()) this.persistenceError = '统计暂时无法保存到本地';
    }
  }

  startBackground(scope, id, entry, current) {
    const ep = this.client.server || this.client.reader?.endpoint;
    if (!ep || ep.mode === 'renderer-proxy' || !ep.csrf) return false;
    const started = this.background?.request(scope, id, ep, { summary: this.client.reader?.summaries?.[id], isCurrent: current });
    if (started) {
      entry.backgroundOnly = true;
      entry.backgroundReady = false;
    }
    return started;
  }

  async session(id, force = false, opts = null) {
    if (!GUID.test(id)) throw new Error('会话标识无效');
    if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
    id = id.toLowerCase();
    const freshContext = Boolean(opts?.freshContext);
    const identity = this.identity, scope = this.storageScope(identity), epoch = this.epoch;
    let entry = this.sessions.get(id);
    if (entry?.pending) {
      if (!freshContext || entry.pendingFreshContext) return entry.pending;
      try { await entry.pending; } catch {}
      if (!this.owned() || identity !== this.identity || epoch !== this.epoch) throw new Error('后台已重新连接，请等待刷新');
      entry = this.sessions.get(id);
      if (entry?.pending) return entry.pending;
    }
    const isSettledProxy = this.client?.server?.mode === 'renderer-proxy' && Boolean(this.client?._isProxySettled?.(entry?.data));
    if (!force && !freshContext && entry?.data && ((!this._isRemoteScope() && (Date.now() - entry.updatedAt < 4500 || (isSettledProxy && Date.now() - entry.updatedAt < 10000))) || (this._isRemoteScope() && Date.now() - entry.updatedAt < 15000))) return entry.data;
    entry ||= {};
    this.sessions.delete(id);
    this.sessions.set(id, entry);
    this.evictSessions(id);
    const current = () => this.owned() && identity === this.identity && epoch === this.epoch && this.sessions.get(id) === entry;
    entry.pendingFreshContext = freshContext;
    entry.pending = (async () => {
      if (!entry.data) {
        const saved = await this.history.load(scope, id);
        if (!current()) throw new Error('后台已重新连接，请等待刷新');
        if (saved) {
          entry.data = saved.metrics;
          entry.savedAt = saved.savedAt;
          entry.lastSuccessAt = saved.savedAt;
        }
      }
      if (entry.backgroundOnly && this.background) {
        const state = this.background.state(id);
        if (state?.state === 'processing') return entry.data || null;
        if (entry.backgroundReady) {
          const age = Date.now() - (entry.backgroundCompletedAt || 0);
          if (force && !freshContext && age < BACKGROUND_MANUAL_COOLDOWN_MS) return entry.data;
          if (!force && !freshContext && Date.now() - entry.backgroundCheckedAt < 30000) return entry.data;
          const summary = await this.client.reader.summary(id, null, force, freshContext);
          if (!current()) throw Error('后台已重新连接，请等待刷新');
          entry.backgroundCheckedAt = Date.now();
          const revision = JSON.stringify([summary.stepCount ?? null, summary.lastModifiedTime ?? null, summary.status ?? null, summary.lastUserInputStepIndex ?? null]);
          if (revision === entry.backgroundRevision && age < (force || freshContext ? BACKGROUND_MANUAL_COOLDOWN_MS : BACKGROUND_RECHECK_MS)) return entry.data;
        }
        this.startBackground(scope, id, entry, current);
        return entry.data || null;
      }
      const useIncremental = !force && Boolean(entry.data && entry.lastStepSig && Number.isInteger(entry.lastStepCount));
      let raw = await this.client.trajectory(id, {
        force,
        freshContext,
        isCurrent: current,
        ...(useIncremental ? { lastStepCount: entry.lastStepCount, lastStepSig: entry.lastStepSig } : {}),
      });
      if (!current()) throw new Error('后台已重新连接，请等待刷新');
      if (raw && raw.unchanged === true && !entry.data) {
        raw = await this.client.trajectory(id, { force: true, freshContext: true, isCurrent: current });
        if (!current()) throw new Error('后台已重新连接，请等待刷新');
      }
      if (raw && raw.unchanged === true && entry.data) {
        entry.collection = null;
        entry.updatedAt = Date.now();
        entry.lastSuccessAt = new Date().toISOString();
        if (Number.isInteger(raw.numTotalSteps) && raw.numTotalSteps >= 0) entry.lastStepCount = raw.numTotalSteps;
        if (typeof raw.lastStepSig === 'string' && raw.lastStepSig) entry.lastStepSig = raw.lastStepSig;
        return entry.data;
      }
      if (this.onTrajectory) {
        try {
          const result = await this.onTrajectory(scope, id, raw, { isCurrent: current, guardKey: entry });
          if (current() && result?.deferred !== true) this.setUsagePersistenceError('foreground:' + id, false);
        } catch {
          if (current()) this.setUsagePersistenceError('foreground:' + id, true);
        }
      }
      if (!current()) throw new Error('后台已重新连接，请等待刷新');
      entry.collection = null;
      entry.lastSuccessAt = new Date().toISOString();
      const rawStepsCount = Number(raw?.numTotalSteps ?? raw?.trajectory?.steps?.length);
      if (Number.isSafeInteger(rawStepsCount) && rawStepsCount >= 0) entry.lastStepCount = rawStepsCount;
      if (typeof raw?.lastStepSig === 'string' && raw.lastStepSig) entry.lastStepSig = raw.lastStepSig;
      const fresh = trajectoryMetrics(raw, null, (this.knownModelEnums || this.knownModelLabels)
        ? { knownModelEnums: this.knownModelEnums, knownModelLabels: this.knownModelLabels }
        : null);
      fresh.delegatedConversations = [...new Set([...delegatedIds(id, raw, this.client.reader?.summaries || {}), ...(entry.data?.delegatedConversations || [])])].slice(0, 128);
      fresh.taskUsage = this.delegated.request(scope, id, raw, { saved: entry.data?.taskUsage, knownIds: fresh.delegatedConversations, force, isCurrent: current });
      try {
        if (this.transcripts) fresh.transcriptStats = this.transcripts.request(scope, id, raw);
      } catch {}
      entry.data = { ...reconcileMetrics(entry.data, fresh, entry.savedAt || null), conversationId: id };
      entry.updatedAt = Date.now();
      try {
        const saved = await this.history.save(scope, id, entry.data, { isCurrent: current });
        if (saved && current()) entry.savedAt = saved.savedAt;
        if (current()) this.persistenceError = null;
      } catch {
        if (current()) this.persistenceError = '统计暂时无法保存到本地';
      }
      if (!current()) throw new Error('后台已重新连接，请等待刷新');
      this._emitLiveUsage(scope, id, raw, fresh, this._findSummary(id));
      return entry.data;
    })()
      .catch(error => {
        if (current()) {
          entry.collection = collectionFailure(error);
          if (entry.collection && entry.collection.kind !== 'field') this.startBackground(scope, id, entry, current);
        }
        if (current() && usableMetrics(entry.data)) {
          entry.updatedAt = Date.now();
          entry.data = { ...entry.data, transcriptRestoredFromHistory: !!entry.data.transcriptStats, restoredFromHistory: true, savedAt: entry.savedAt || null };
          return entry.data;
        }
        throw error;
      })
      .finally(() => { entry.pending = null; entry.pendingFreshContext = false; });
    return entry.pending;
  }

  async snapshot({ conversationId, force = false, freshContext = false, quotaRefresh = false, manualQuotaForceRefresh = false, selectLatest = true, cdpPort = null, includeConversations = true } = {}) {
    if (cdpPort) this.setCdpPort(cdpPort);
    let connection = 'live', error = null, speed = null, sessionError = null, collection = null;
    try {
      if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
      const server = await this.client.discover();
      if (!this.owned()) throw new Error('后台已重新连接，请等待刷新');
      if (server.pid !== this.serverPid) {
        this._resetAccount(true);
        this.serverPid = server.pid;
      }
      try {
        await this.refreshQuota(force || quotaRefresh, { manualForce: manualQuotaForceRefresh });
      } catch (e) {
        connection = this.quota ? 'stale' : 'offline';
        error = e.message;
      }
      let summaries = this.summaries;
      if (!conversationId && selectLatest !== false) {
        try {
          summaries = await this.listConversations(force);
        } catch (e) {
          connection = this.quota ? 'stale' : 'offline';
          error ||= e.message;
        }
      }
      const selected = conversationId || (selectLatest !== false ? summaries[0]?.id : null);
      if (selected) {
        try {
          speed = await this.session(selected, force, { freshContext });
        } catch (e) {
          sessionError = e.message;
        }
        const entry = this.sessions.get(selected.toLowerCase());
        if (entry?.collection || this.background?.state(selected.toLowerCase())) {
          collection = { ...entry?.collection, ...this.background?.state(selected.toLowerCase()), freshness: usableMetrics(speed) ? 'saved' : 'unavailable', lastSuccessAt: entry.lastSuccessAt || null };
        }
      }
    } catch (e) {
      connection = this.quota ? 'stale' : 'offline';
      error = e.message;
      if (conversationId) speed = await this.cachedSession(conversationId);
    }
    if (!collection && conversationId) {
      const entry = this.sessions.get(conversationId.toLowerCase());
      if (entry?.collection || this.background?.state(conversationId.toLowerCase())) {
        collection = { ...entry?.collection, ...this.background?.state(conversationId.toLowerCase()), freshness: usableMetrics(speed) ? 'saved' : 'unavailable', lastSuccessAt: entry.lastSuccessAt || null };
      }
    }
    if (this.quotaDegraded && connection === 'live') {
      connection = 'degraded';
    }
    const stale = Boolean(this.quotaDegraded || connection !== 'live');
    const rawCd = this.client?._lastQuotaCooldownMs || this._lastQuotaCooldownMs || 0;
    const quotaCooldownMs = manualQuotaForceRefresh && rawCd > 0 ? rawCd : 0;
    return {
      connection,
      error,
      stale,
      ...(quotaCooldownMs > 0 ? { quotaCooldownMs } : {}),
      ...(this.quotaStaleReason && error == null ? { quotaError: this.quotaStaleReason } : {}),
      sessionError,
      collection,
      serverTime: new Date().toISOString(),
      quotaContext: quotaContextKey(this.quotaScopeKey || this.client.server?.scopeKey || 'local', this.identity),
      quotaUpdatedAt: this.quotaAt ? new Date(this.quotaAt).toISOString() : null,
      groups: this.quota || [],
      ...(this.isUsingLocalGeminiApiKey ? { isUsingLocalGeminiApiKey: true } : {}),
      speed,
      conversations: includeConversations === false ? [] : this.summaries,
      persistenceError: this.persistenceError,
      source: 'Antigravity local API',
    };
  }

  dispose() {
    this.disposed = true;
    this._resetQuotaState(true);
    this.background?.dispose();
    this.delegated.dispose();
    this.transcripts?.reset();
    this.client?.dispose?.();
    this.sessions.clear();
    this.summaries = [];
    this.summariesAt = 0;
    this.summariesPending = null;
    this.epoch++;
  }
}
