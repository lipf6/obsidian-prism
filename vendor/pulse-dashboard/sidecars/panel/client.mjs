// Upstream: ATtacK030130/antigrative-dashboard v0.9.1 (MIT License — Copyright (c) 2026 AG Pulse contributors)
// Integrated & adapted for Obsidian Prism under GPL-3.0-only compatibility terms.
// Risk #0 Hardened: 100% Host In-Renderer renderer-proxy transport (zero bare node:http LS connections or process/log token probing).
import { TrajectoryReader } from './trajectory-reader.mjs';
import { quotaAccountHash, quotaContextKey } from '../../../../src/daemon/quota-guard.mjs';

const MAX_PROXY_BYTES = 8 * 1024 * 1024;
const PROXY_BYTES_EXACT_MARGIN = 512 * 1024;
const HEAVY_TRAJECTORY_DB_BYTES = 50 * 1024 * 1024;
const HEAVY_TRAJECTORY_RPC_MS = 1200;
const HEAVY_TRAJECTORY_STEP_THRESHOLD = 2000;
const HEAVY_GM_MAX_PAGES = 64;
const NON_TRANSPORT_PROXY_ERR_RE = /超过采集上限|Invalid cascadeId|Unsupported renderer RPC|RetrieveUserQuotaSummary_removed|Account changed during quota refresh|renderer_quota_summary_unavailable|renderer_gm_unavailable|会话暂时没有可用统计|会话统计分页|后台已重新连接/i;

function estimateJsonBytes(root, stopAt) {
  if (root === null || root === undefined) return 4;
  const stack = [root];
  let est = 0;
  while (stack.length > 0) {
    const cur = stack.pop();
    const t = typeof cur;
    if (cur === null || cur === undefined) est += 4;
    else if (t === 'string') est += Buffer.byteLength(cur, 'utf8') + 2;
    else if (t === 'number' || t === 'bigint') est += 10;
    else if (t === 'boolean') est += cur ? 4 : 5;
    else if (Array.isArray(cur)) {
      est += 2 + cur.length;
      for (let i = cur.length - 1; i >= 0; i -= 1) stack.push(cur[i]);
    } else if (t === 'object') {
      est += 2;
      const keys = Object.keys(cur);
      for (let i = keys.length - 1; i >= 0; i -= 1) {
        const k = keys[i], v = cur[k];
        if (v !== undefined) { est += k.length + 4; stack.push(v); }
      }
    }
    if (est > stopAt) return est;
  }
  return est;
}

export class AntigravityClient {
  constructor({ paths = null, readLog = null, logStat = null, processes = null, readDaemonRecords = null, env = undefined, now = Date.now, onRpc = null, cdpPort = null, debugPort = null, rendererRpc = null, scopeResolver = null, quotaGuard = null } = {}) {
    this.paths = paths; this.readLog = readLog; this.logStat = logStat; this.processes = processes;
    this.readDaemonRecords = readDaemonRecords;
    this.env = env !== undefined ? env : null;
    this.now = now; this.onRpc = onRpc;
    this.cdpPort = cdpPort ?? debugPort ?? null;
    this.rendererRpc = typeof rendererRpc === 'function' ? rendererRpc : null;
    this.scopeResolver = typeof scopeResolver === 'function' ? scopeResolver : null;
    this._scopedDiscovery = new Map(); this._proxyTrajCache = new Map(); this._proxyTrajInFlight = new Map();
    this._heavyTrajectoryIds = new Set();
    this.reader = new TrajectoryReader(this);
    this._rendererOwnsQuotaGuard = !!quotaGuard;
    this._quotaForceRefreshGuard = quotaGuard || null;
  }
  server = null; discoveredAt = 0; discovering = null; lastScanAt = -Infinity; _lastRescanAt = -Infinity;
  retryAt = 0; discoveryFailures = 0; discoveryError = null; _proxyCdpPort = null;

  setRendererRpc(fn) {
    this.rendererRpc = typeof fn === 'function' ? fn : null;
  }

  setScopeResolver(fn) {
    this.scopeResolver = typeof fn === 'function' ? fn : null;
  }

  _resolveScopeKey(explicitScope = '') {
    const raw = typeof explicitScope === 'string' ? explicitScope.trim() : '';
    if (raw) return raw;
    if (typeof this.scopeResolver === 'function') {
      try {
        const resolved = this.scopeResolver();
        if (typeof resolved === 'string' && resolved.trim()) return resolved.trim();
      } catch {}
    }
    return 'local';
  }

  _discoverySlot(scope = 'local') {
    if (!scope || scope === 'local') return this;
    let slot = this._scopedDiscovery.get(scope);
    if (!slot) {
      slot = { server: null, discoveredAt: 0, discovering: null, lastScanAt: -Infinity, _lastRescanAt: -Infinity, retryAt: 0, discoveryFailures: 0, discoveryError: null };
      this._scopedDiscovery.set(scope, slot);
      while (this._scopedDiscovery.size > 32) this._scopedDiscovery.delete(this._scopedDiscovery.keys().next().value);
    }
    return slot;
  }

  setCdpPort(port) {
    const next = typeof port === 'function' ? port : (Number.isInteger(Number(port)) && Number(port) > 0 ? Number(port) : null);
    if (next !== this.cdpPort) {
      this.cdpPort = next;
      if (this.server?.mode === 'renderer-proxy') { this.discoveredAt = 0; this._proxyCdpPort = null; }
    }
  }

  _resolveCdpPort() {
    const raw = typeof this.cdpPort === 'function' ? this.cdpPort() : this.cdpPort;
    const p = Number(raw);
    return Number.isInteger(p) && p > 0 && p <= 65535 ? p : null;
  }

  async discover(force = false, explicitScope = '') {
    const scope = this._resolveScopeKey(explicitScope);
    const slot = this._discoverySlot(scope);
    const cacheTtl = 120000;
    if (!force && slot.server && this.now() - slot.discoveredAt < cacheTtl) return slot.server;
    if (slot.discovering) return slot.discovering;
    if (!force && slot.discoveryError && this.now() < slot.retryAt) throw slot.discoveryError;
    slot.lastScanAt = this.now();
    slot.discovering = this.discoverNow(scope, slot)
      .then(server => {
        slot.discoveredAt = this.now();
        slot.discoveryFailures = 0;
        slot.discoveryError = null;
        slot.retryAt = 0;
        return server;
      })
      .catch(error => {
        slot.discoveryError = error;
        slot.discoveryFailures++;
        slot.retryAt = this.now() + Math.min(30000, 3000 * 2 ** Math.min(4, slot.discoveryFailures - 1));
        throw error;
      })
      .finally(() => {
        slot.discovering = null;
      });
    return slot.discovering;
  }

  async discoverNow(scope = 'local', slot = this) {
    slot.server = null;
    const cdpPort = this._resolveCdpPort();
    if (typeof this.rendererRpc !== 'function') {
      throw new Error('当前版本未提供可用的本地检测凭据');
    }
    let probe = null;
    try {
      probe = await this.rendererRpc('Probe', {});
    } catch {}
    if (!probe || !probe.available) {
      throw new Error(
        scope && scope !== 'local'
          ? `远程窗口 ${scope} 渲染器通道暂不可用`
          : '等待 Antigravity 渲染器通道就绪'
      );
    }
    slot.server = { port: 0, csrf: '', pid: cdpPort || 1, mode: 'renderer-proxy', scopeKey: scope || 'local' };
    slot._proxyCdpPort = cdpPort ?? null;
    slot.discoveredAt = this.now();
    return slot.server;
  }

  _isProxySettled(data) {
    const st = data?.status;
    if (st === 1 || st === 'CASCADE_RUN_STATUS_1') return true;
    return /IDLE|DONE|COMPLETED|CANCELLED|CANCELED|STOPPED|FAILED|ERROR/i.test(String(st || ''));
  }

  _proxySummaryStamp(summary) {
    if (!summary || typeof summary !== 'object') return '';
    const lm = summary.lastModifiedTime;
    const lmStr =
      typeof lm === 'string'
        ? lm
        : typeof lm === 'bigint' || typeof lm === 'number'
          ? String(lm)
          : lm && typeof lm === 'object'
            ? `${lm.seconds ?? ''}:${lm.nanos ?? 0}`
            : '';
    const sc = summary.stepCount ?? '';
    return lmStr || sc !== '' ? `${lmStr}|${sc}` : '';
  }

  _proxyTimeMs(val) {
    if (val === undefined || val === null || val === '') return 0;
    if (typeof val === 'number' || typeof val === 'bigint') {
      const n = Number(val);
      return Number.isFinite(n) && n > 0 ? (n > 1e11 ? n : n * 1000) : 0;
    }
    if (typeof val === 'string') { const ms = Date.parse(val); return Number.isFinite(ms) && ms > 0 ? ms : 0; }
    if (typeof val === 'object' && val.seconds !== undefined) {
      const s = Number(val.seconds), ns = Number(val.nanos ?? 0);
      return Number.isFinite(s) && s > 0 ? s * 1000 + (Number.isFinite(ns) && ns > 0 ? Math.floor(ns / 1e6) : 0) : 0;
    }
    return 0;
  }

  _proxyLastStepMs(data) {
    const steps = data?.trajectory?.steps;
    let best = 0;
    if (Array.isArray(steps)) {
      for (let i = steps.length - 1, stop = Math.max(0, steps.length - 8); i >= stop; i -= 1) {
        const m = steps[i]?.metadata;
        if (!m) continue;
        const t = this._proxyTimeMs(m.completedAt) || this._proxyTimeMs(m.startedAt) || this._proxyTimeMs(m.createdAt);
        if (t > best) best = t;
      }
    }
    return best;
  }

  _proxyContextSig(data) {
    if (!data || typeof data !== 'object') return { steps: 0, cwu: '', compact: '', used: null, afterCompact: false };
    const stepsRaw = data.rawTotalSteps ?? data.numTotalSteps ?? data.stepCount ?? data.trajectory?.steps?.length ?? 0;
    const steps = Number.isFinite(Number(stepsRaw)) && Number(stepsRaw) >= 0 ? Number(stepsRaw) : 0;
    const cwuObj = data.contextWindowUsage || data.trajectory?.contextWindowUsage;
    const cwu = cwuObj && typeof cwuObj === 'object'
      ? `${cwuObj.estimatedTokensUsed ?? ''}:${cwuObj.maxContextTokens ?? ''}:${cwuObj.estimatedAfterCompaction ? 1 : 0}:${cwuObj.lastStepIndex ?? ''}:${cwuObj.generatorMetadataIndex ?? ''}`
      : '';
    let used = cwuObj && typeof cwuObj === 'object' && Number.isFinite(Number(cwuObj.estimatedTokensUsed)) ? Number(cwuObj.estimatedTokensUsed) : null;
    if (used === null && Array.isArray(data.trajectory?.generatorMetadata)) {
      for (let i = data.trajectory.generatorMetadata.length - 1; i >= 0; i -= 1) {
        const est = data.trajectory.generatorMetadata[i]?.chatModel?.chatStartMetadata?.contextWindowMetadata?.estimatedTokensUsed;
        if (est !== undefined && est !== null && Number.isFinite(Number(est))) { used = Number(est); break; }
      }
    }
    const compArr = data.compactedAtStepIndices || data.compactionInfo?.compactedAtStepIndices || data.trajectory?.compactedAtStepIndices;
    const compact = Array.isArray(compArr) && compArr.length ? `${compArr.length}:${compArr[compArr.length - 1]}` : '';
    return { steps, cwu, compact, used, afterCompact: Boolean(cwuObj && cwuObj.estimatedAfterCompaction === true) };
  }

  _resolveProxyTrajectoryTtl(cached, sumStamp, isRemote = false) {
    const ref = cached.data || cached;
    if (this._isProxySettled(ref)) return sumStamp && cached.sumStamp && sumStamp === cached.sumStamp ? 60000 : (isRemote ? 30000 : 20000);
    // 运行中对话按轨迹体量动态拉长全量 GetCascadeTrajectory TTL（12s~20s；远端 15s~30s），避免长对话每 4s 触发 LS 整树反序列化
    const steps = Number(cached.ctxSig?.steps ?? ref?.numTotalSteps ?? cached.lastStepCount ?? 0) || 0;
    const bytes = Number(cached.bytes || 0) || 0;
    if (steps >= 200 || bytes >= 768 * 1024) return isRemote ? 30000 : 20000;
    if (steps >= 80 || bytes >= 256 * 1024) return isRemote ? 20000 : 12000;
    return isRemote ? 15000 : 4000;
  }

  _markHeavyProxyTrajectory(key) {
    if (!key) return;
    this._heavyTrajectoryIds.add(key);
    while (this._heavyTrajectoryIds.size > 256) this._heavyTrajectoryIds.delete(this._heavyTrajectoryIds.values().next().value);
  }

  _isHeavyProxyTrajectory(key, opts = null) {
    if (key && this._heavyTrajectoryIds.has(key)) return true;
    if (opts?.heavyCircuitOpen === true || opts?.summary?.heavyCircuitOpen === true) {
      this._markHeavyProxyTrajectory(key);
      return true;
    }
    const dbSize = Number(opts?.dbSize ?? opts?.summary?.dbSize ?? 0);
    if (Number.isFinite(dbSize) && dbSize > HEAVY_TRAJECTORY_DB_BYTES) {
      this._markHeavyProxyTrajectory(key);
      return true;
    }
    const stepCount = Number(opts?.stepCount ?? opts?.summary?.stepCount ?? opts?.summary?.numTotalSteps ?? 0);
    if (Number.isFinite(stepCount) && stepCount >= HEAVY_TRAJECTORY_STEP_THRESHOLD) {
      this._markHeavyProxyTrajectory(key);
      return true;
    }
    return false;
  }

  async _fetchHeavyProxyTrajectory(cascadeId, cached, optsObj) {
    const peek = await this.rendererRpc('PeekContextState', { cascadeId }).catch(() => null);
    const heavyGms = [];
    let totalGm = null;
    let gmSteps = 0;
    let offset = 0;
    for (let pageIdx = 0; pageIdx < HEAVY_GM_MAX_PAGES; pageIdx += 1) {
      const page = await this.rendererRpc('GetCascadeTrajectoryGeneratorMetadata', {
        cascadeId,
        generatorMetadataOffset: offset,
        includeMessages: false,
      }).catch(() => null);
      const chunk = page?.generatorMetadata || page?.generatorMetadatas || [];
      if (page?.numTotalGeneratorMetadata !== undefined && page?.numTotalGeneratorMetadata !== null) {
        totalGm = Number(page.numTotalGeneratorMetadata);
      }
      if (page?.numTotalSteps !== undefined && page?.numTotalSteps !== null) {
        gmSteps = Math.max(gmSteps, Number(page.numTotalSteps) || 0);
      }
      if (!Array.isArray(chunk) || chunk.length === 0) break;
      heavyGms.push(...chunk);
      offset += chunk.length;
      if (totalGm !== null && offset >= totalGm) break;
    }
    const base = cached?.data && typeof cached.data === 'object' ? cached.data : null;
    const baseGms = Array.isArray(base?.trajectory?.generatorMetadata) ? base.trajectory.generatorMetadata : [];
    const gms = heavyGms.length > 0 ? heavyGms : baseGms;
    const stepCount = Number(peek?.stepCount ?? Math.max(gmSteps, Number(base?.numTotalSteps ?? optsObj?.summary?.stepCount ?? optsObj?.stepCount ?? 0) || 0)) || 0;
    return {
      ...(base || {}),
      heavyCircuitOpen: true,
      status: peek?.status ?? base?.status ?? optsObj?.summary?.status ?? '',
      numTotalSteps: stepCount,
      numTotalGeneratorMetadata: heavyGms.length > 0 ? (totalGm ?? heavyGms.length) : (base?.numTotalGeneratorMetadata ?? gms.length),
      ...(peek?.contextWindowUsage ? { contextWindowUsage: peek.contextWindowUsage } : {}),
      ...(Array.isArray(peek?.compactedAtStepIndices) ? { compactedAtStepIndices: peek.compactedAtStepIndices } : {}),
      trajectory: {
        ...(base?.trajectory || {}),
        cascadeId,
        steps: [],
        generatorMetadata: gms,
        _metadataOnly: true,
      },
    };
  }

  async _getProxyTrajectory(cascadeId, force = false, summaryOrOpts = null) {
    const isOptsObj = Boolean(summaryOrOpts && typeof summaryOrOpts === 'object' && ('summary' in summaryOrOpts || 'isCurrent' in summaryOrOpts || 'scopeKey' in summaryOrOpts || 'freshContext' in summaryOrOpts || 'lastStepCount' in summaryOrOpts || 'lastStepSig' in summaryOrOpts || 'allowOversize' in summaryOrOpts || 'requireFull' in summaryOrOpts || 'dbSize' in summaryOrOpts || 'heavyCircuitOpen' in summaryOrOpts || 'stepCount' in summaryOrOpts));
    const optsObj = isOptsObj ? summaryOrOpts : { summary: summaryOrOpts || null };
    const scope = this._resolveScopeKey(isOptsObj && typeof summaryOrOpts.scopeKey === 'string' ? summaryOrOpts.scopeKey : '');
    const freshContext = Boolean(isOptsObj && summaryOrOpts.freshContext);
    const requireFull = Boolean(isOptsObj && summaryOrOpts.requireFull);
    const key = `${scope}::${String(cascadeId || '').toLowerCase()}`;
    const now = this.now();
    const sumStamp = this._proxySummaryStamp(optsObj.summary || null);
    const isHeavyNow = this._isHeavyProxyTrajectory(key, optsObj);
    const rawCached = !force ? this._proxyTrajCache.get(key) : null;
    const cached = rawCached && (!isHeavyNow || rawCached.data?.heavyCircuitOpen === true) ? rawCached : null;
    let peekChanged = false;
    if (cached && (cached.data || (cached.oversize && !requireFull))) {
      const age = now - cached.at;
      const stampChanged = Boolean(sumStamp && cached.sumStamp && sumStamp !== cached.sumStamp);
      if (!stampChanged) {
        const settled = this._isProxySettled(cached.data || cached);
        const isRemote = /^(?:ssh|remote|wsl|dev-container):/i.test(scope);
        const ttl = this._resolveProxyTrajectoryTtl(cached, sumStamp, isRemote);
        if (age < ttl) {
          const canSettledPeek = settled && !sumStamp && (freshContext || (age >= (isRemote ? 12000 : 3500) && (!cached.peekAt || now - cached.peekAt >= (isRemote ? 12000 : 3500))));
          const canActivePeek = !settled && (freshContext || (ttl >= 12000 && age >= (isRemote ? 12000 : 3500) && (!cached.peekAt || now - cached.peekAt >= (isRemote ? 12000 : 3000))));
          if (canSettledPeek || canActivePeek) {
            cached.peekAt = now;
            try {
              const peek = await this.rendererRpc('PeekContextState', { cascadeId });
              if (peek && typeof peek === 'object') {
                const pSig = this._proxyContextSig(peek);
                const cSig = cached.ctxSig || this._proxyContextSig(cached.data);
                const peekMod = this._proxySummaryStamp({ lastModifiedTime: peek.lastModifiedTime });
                const peekModMs = this._proxyTimeMs(peek.lastModifiedTime);
                const hasPeekSteps = peek.stepCount !== undefined && peek.stepCount !== null;
                const hasAnySignal = Boolean(hasPeekSteps || pSig.cwu || pSig.compact || peekMod || peek.status !== undefined);
                if (canSettledPeek) {
                  // 1) 已结束会话：用零 LS-RPC 内存态探针秒级感知 /compact 变化；freshContext 绕过 3.5s 门禁
                  const stepsChanged = hasPeekSteps && (pSig.steps !== cSig.steps || (cached.peekSteps !== undefined && pSig.steps !== cached.peekSteps));
                  const modAdvanced = Boolean(peekMod && ((cached.peekMod && peekMod !== cached.peekMod) || (!cached.peekMod && cached.lastStepMs > 0 && peekModMs > cached.lastStepMs + 1000)));
                  const becameRunning = peek.status !== undefined && !this._isProxySettled(peek);
                  if (stepsChanged || (pSig.cwu && pSig.cwu !== cSig.cwu) || (pSig.compact && pSig.compact !== cSig.compact) || modAdvanced || becameRunning || (freshContext && !hasAnySignal && age >= 800)) {
                    peekChanged = true;
                  } else {
                    if (hasPeekSteps) cached.peekSteps = pSig.steps;
                    if (peekMod && !cached.peekMod) cached.peekMod = peekMod;
                  }
                } else {
                  // 2) 运行中会话：优先原地刷新水位；遇压缩完成/水位骤降/结束态/freshContext 变化立即击穿 12s~20s TTL
                  const becameSettled = peek.status !== undefined && this._isProxySettled(peek);
                  const compactedChanged = Boolean(pSig.compact && pSig.compact !== cSig.compact);
                  const afterCompactHit = Boolean(pSig.afterCompact && pSig.cwu && pSig.cwu !== cSig.cwu);
                  const sharpDrop = Boolean(cSig.used !== null && cSig.used >= 20000 && pSig.used !== null && pSig.used < cSig.used * 0.7 && cSig.used - pSig.used >= 10000);
                  const freshProgress = Boolean(freshContext && ((hasPeekSteps && pSig.steps !== cSig.steps) || (pSig.cwu && pSig.cwu !== cSig.cwu) || (!hasAnySignal && age >= 800)));
                  if (becameSettled || compactedChanged || afterCompactHit || sharpDrop || freshProgress) {
                    peekChanged = true;
                  } else if (cached.data && typeof cached.data === 'object') {
                    if (peek.contextWindowUsage && typeof peek.contextWindowUsage === 'object') cached.data.contextWindowUsage = peek.contextWindowUsage;
                    if (Array.isArray(peek.compactedAtStepIndices) && peek.compactedAtStepIndices.length) cached.data.compactedAtStepIndices = peek.compactedAtStepIndices;
                    if (pSig.steps > cSig.steps) cached.data.numTotalSteps = pSig.steps;
                    cached.ctxSig = this._proxyContextSig(cached.data);
                  }
                }
              } else if (freshContext && age >= 800) {
                peekChanged = true;
              }
            } catch {
              if (freshContext && age >= 800) peekChanged = true;
            }
          }
          if (!peekChanged) return cached.data || { unchanged: true, status: cached.status, numTotalSteps: cached.lastStepCount, numTotalGeneratorMetadata: cached.lastGmCount, lastStepSig: cached.lastStepSig, ...(cached.cwu ? { contextWindowUsage: cached.cwu } : {}), ...(cached.cmp ? { compactedAtStepIndices: cached.cmp } : {}) };
        }
      }
    }
    const existing = this._proxyTrajInFlight.get(key);
    if (existing) return existing;

    const req = (async () => {
      if (isHeavyNow || this._isHeavyProxyTrajectory(key, optsObj)) {
        const heavyData = await this._fetchHeavyProxyTrajectory(cascadeId, rawCached, optsObj);
        const fetchedAt = this.now();
        const ctxSig = this._proxyContextSig(heavyData);
        this._proxyTrajCache.delete(key);
        this._proxyTrajCache.set(key, { at: fetchedAt, data: heavyData, bytes: 0, sumStamp, ctxSig, lastStepMs: 0, peekAt: fetchedAt, peekMod: '' });
        while (this._proxyTrajCache.size > 32) this._proxyTrajCache.delete(this._proxyTrajCache.keys().next().value);
        return heavyData;
      }
      const allowDelta = !force && !peekChanged && !freshContext && !requireFull;
      const reqSteps = allowDelta && isOptsObj && Number.isInteger(summaryOrOpts.lastStepCount) ? summaryOrOpts.lastStepCount : (allowDelta && Number.isInteger(cached?.data?.numTotalSteps) ? cached.data.numTotalSteps : (allowDelta && Number.isInteger(cached?.lastStepCount) ? cached.lastStepCount : null));
      const reqSig = allowDelta && isOptsObj && typeof summaryOrOpts.lastStepSig === 'string' && summaryOrOpts.lastStepSig ? summaryOrOpts.lastStepSig : (allowDelta && typeof cached?.data?.lastStepSig === 'string' ? cached.data.lastStepSig : (allowDelta && cached?.lastStepSig ? cached.lastStepSig : ''));
      const rpcBody = { cascadeId, ...(force ? { force: true } : {}), ...(reqSteps !== null && reqSig ? { lastStepCount: reqSteps, lastStepSig: reqSig } : {}) };
      const rpcStartedAt = this.now();
      let data;
      try {
        data = await this.rendererRpc('GetCascadeTrajectory', rpcBody);
      } catch (err) {
        if (this.now() - rpcStartedAt > HEAVY_TRAJECTORY_RPC_MS) {
          this._markHeavyProxyTrajectory(key);
        }
        throw err;
      }
      if (this.now() - rpcStartedAt > HEAVY_TRAJECTORY_RPC_MS) {
        this._markHeavyProxyTrajectory(key);
      }
      if (data && data.unchanged === true) {
        const fetchedAt = this.now();
        if (cached) { cached.at = fetchedAt; cached.peekAt = fetchedAt; if (sumStamp) cached.sumStamp = sumStamp; }
        return cached?.data || data;
      }
      if (data?.heavyCircuitOpen === true || Number(data?.numTotalSteps || 0) >= HEAVY_TRAJECTORY_STEP_THRESHOLD) {
        this._markHeavyProxyTrajectory(key);
      }
      let bytes = estimateJsonBytes(data || {}, MAX_PROXY_BYTES + PROXY_BYTES_EXACT_MARGIN);
      if (bytes >= MAX_PROXY_BYTES - PROXY_BYTES_EXACT_MARGIN && bytes <= MAX_PROXY_BYTES + PROXY_BYTES_EXACT_MARGIN) {
        bytes = Buffer.byteLength(JSON.stringify(data || {}));
      }
      const oversize = bytes > MAX_PROXY_BYTES;
      if (bytes > HEAVY_TRAJECTORY_DB_BYTES) {
        this._markHeavyProxyTrajectory(key);
      }
      if (oversize && !(isOptsObj && summaryOrOpts.allowOversize)) {
        throw Object.assign(new Error('接口响应超过采集上限'), { nonTransport: true, code: 'PROXY_PAYLOAD_LIMIT' });
      }
      const fetchedAt = this.now();
      const ctxSig = this._proxyContextSig(data);
      const lastStepMs = this._proxyLastStepMs(data);
      this._proxyTrajCache.delete(key);
      this._proxyTrajCache.set(key, oversize
        ? { at: fetchedAt, peekAt: fetchedAt, oversize: true, bytes, ctxSig, sumStamp, lastStepMs, status: data?.status, lastStepCount: data?.numTotalSteps, lastGmCount: data?.numTotalGeneratorMetadata, lastStepSig: data?.lastStepSig, cwu: data?.contextWindowUsage, cmp: data?.compactedAtStepIndices }
        : { at: fetchedAt, data, bytes, sumStamp, ctxSig, lastStepMs, peekAt: fetchedAt, peekMod: '' });
      while (this._proxyTrajCache.size > 32) this._proxyTrajCache.delete(this._proxyTrajCache.keys().next().value);
      return data;
    })().finally(() => { if (this._proxyTrajInFlight.get(key) === req) this._proxyTrajInFlight.delete(key); });
    this._proxyTrajInFlight.set(key, req);
    return req;
  }

  async _callRendererProxy(method, body = {}, scope = 'local') {
    if (typeof this.rendererRpc !== 'function') {
      throw new Error('当前版本未提供可用的本地检测凭据');
    }
    if (method === 'GetAllCascadeTrajectories' && /^(?:ssh|remote|wsl|dev-container):/i.test(scope)) {
      const c = (this._proxySumsCache ||= new Map()), inf = (this._proxySumsInFlight ||= new Map()), reqBody = { ...body, excludeSubtrajectories: true, remote: true };
      const hit = !reqBody.force && c.get(scope);
      if (hit && this.now() - hit.at < 30000) return hit.data;
      if (!reqBody.force && inf.has(scope)) return inf.get(scope);
      const p = Promise.resolve(this.rendererRpc(method, reqBody)).then((d) => (c.set(scope, { at: this.now(), data: d }), d)).finally(() => { if (inf.get(scope) === p) inf.delete(scope); });
      inf.set(scope, p);
      return p;
    }
    if (method === 'GetCascadeTrajectory') {
      return this._getProxyTrajectory(body?.cascadeId, Boolean(body?.force), body);
    }
    if (method === 'GetCascadeTrajectorySteps') {
      const offset = Math.max(0, Math.floor(Number(body?.stepOffset || 0)));
      const full = await this._getProxyTrajectory(body?.cascadeId, Boolean(body?.force));
      const all = Array.isArray(full?.trajectory?.steps) ? full.trajectory.steps : [];
      return {
        steps: offset < all.length ? all.slice(offset) : [],
        numTotalSteps: full?.numTotalSteps ?? all.length,
      };
    }
    if (method === 'GetCascadeTrajectoryGeneratorMetadata') {
      const offset = Math.max(0, Math.floor(Number(body?.generatorMetadataOffset || 0)));
      const key = `${scope}::${String(body?.cascadeId || '').toLowerCase()}`;
      if (this._isHeavyProxyTrajectory(key, body)) {
        return this.rendererRpc('GetCascadeTrajectoryGeneratorMetadata', {
          cascadeId: body?.cascadeId,
          generatorMetadataOffset: offset,
          includeMessages: false,
        });
      }
      const full = await this._getProxyTrajectory(body?.cascadeId, false);
      const all = Array.isArray(full?.trajectory?.generatorMetadata) ? full.trajectory.generatorMetadata : [];
      const allSteps = Array.isArray(full?.trajectory?.steps) ? full.trajectory.steps : [];
      return {
        generatorMetadata: offset < all.length ? all.slice(offset) : [],
        numTotalGeneratorMetadata: full?.numTotalGeneratorMetadata ?? all.length,
        numTotalSteps: full?.numTotalSteps ?? allSteps.length,
      };
    }
    return this.rendererRpc(method, body);
  }

  async call(method, body = {}, retry = true) {
    if (method === 'RetrieveUserQuotaSummary') {
      throw Object.assign(new Error('RetrieveUserQuotaSummary_removed'), { nonTransport: true });
    }
    const scope = this._resolveScopeKey();
    const slot = this._discoverySlot(scope);
    const server = await this.discover(false, scope);
    let reqBody = body, guardKey = '';
    if (method === 'GetUserStatus' && body?.forceRefresh === true && this._quotaForceRefreshGuard) {
      guardKey = quotaContextKey(scope, slot.accountHash || 'anon');
      const prep = this._quotaForceRefreshGuard.prepare(body, guardKey, false);
      reqBody = prep.body;
      this._lastQuotaCooldownMs = prep.downgraded && prep.remainingMs > 0 ? prep.remainingMs : 0;
    } else if (method === 'GetUserStatus') {
      this._lastQuotaCooldownMs = 0;
    }
    try {
      const result = await this._callRendererProxy(method, reqBody, scope);
      if (method === 'GetUserStatus') {
        slot.accountHash = quotaAccountHash(result?.userStatus?.email);
        if (reqBody?.forceRefresh === true && this._quotaForceRefreshGuard) {
          this._quotaForceRefreshGuard.recordSuccess(result, quotaContextKey(scope, slot.accountHash || 'anon'));
        }
      }
      return result;
    } catch (error) {
      if (error?.nonTransport || NON_TRANSPORT_PROXY_ERR_RE.test(String(error?.message || ''))) throw error;
      if (slot.server === server) { slot.server = null; slot.discoveryError = error; }
      if (retry) {
        await this.discover(true, scope);
        return this.call(method, body, false);
      }
      throw error;
    }
  }

  // Backward-compatible lightweight metadata-only fetcher used by PrismDaemon.fetchUsageRollupBatch
  async _fetchMetadataOnly(id) {
    const generatorMetadata = [];
    let total = null;
    while (true) {
      const page = await this.call('GetCascadeTrajectoryGeneratorMetadata', {
        cascadeId: id,
        generatorMetadataOffset: generatorMetadata.length,
        includeMessages: false,
      });
      const items = page?.generatorMetadata || page?.generatorMetadatas || [];
      if (page?.numTotalGeneratorMetadata !== undefined && page?.numTotalGeneratorMetadata !== null) {
        total = Number(page.numTotalGeneratorMetadata);
      }
      if (!items.length) {
        if (generatorMetadata.length === 0 && total === null) throw new Error('会话暂时没有可用统计');
        if (total !== null && generatorMetadata.length < total) throw new Error('完整会话统计分页暂不可用');
        break;
      }
      generatorMetadata.push(...items);
      if (total !== null && generatorMetadata.length >= total) break;
    }
    const inferredSteps = generatorMetadata.reduce((max, g) => {
      for (const i of g.stepIndices || []) if (Number.isInteger(i) && i >= max) max = i + 1;
      return max;
    }, 0);
    return {
      numTotalSteps: inferredSteps,
      numTotalGeneratorMetadata: generatorMetadata.length,
      trajectory: {
        cascadeId: id,
        steps: [],
        generatorMetadata,
        _metadataOnly: true,
      },
    };
  }

  resetTrajectories() {
    this._proxyTrajCache?.clear?.();
    this._proxyTrajInFlight?.clear?.();
    this._heavyTrajectoryIds?.clear?.();
    this.reader.reset();
  }
  async trajectory(id, options = {}) {
    const scope = this._resolveScopeKey(options?.scopeKey || '');
    const server = await this.discover(false, scope);
    if (server && server.mode === 'renderer-proxy') {
      if (options?.isCurrent && options.isCurrent() !== true) {
        throw new Error('后台已重新连接，请等待刷新');
      }
      const data = await this._getProxyTrajectory(id, Boolean(options?.force), {
        summary: options?.summary || null, scopeKey: scope, freshContext: Boolean(options?.freshContext), allowOversize: true, requireFull: Boolean(options?.requireFull),
        ...(options?.dbSize !== undefined ? { dbSize: options.dbSize } : {}),
        ...(options?.heavyCircuitOpen !== undefined ? { heavyCircuitOpen: options.heavyCircuitOpen } : {}),
        ...(options?.stepCount !== undefined ? { stepCount: options.stepCount } : {}),
        ...(Number.isInteger(options?.lastStepCount) && typeof options?.lastStepSig === 'string' && options.lastStepSig ? { lastStepCount: options.lastStepCount, lastStepSig: options.lastStepSig } : {}),
      });
      if (options?.isCurrent && options.isCurrent() !== true) {
        throw new Error('后台已重新连接，请等待刷新');
      }
      return data;
    }
    return this.reader.read(id, options);
  }
  dispose() {
    this._scopedDiscovery?.clear?.();
    this._proxyTrajCache?.clear?.();
    this._proxyTrajInFlight?.clear?.();
    this._heavyTrajectoryIds?.clear?.();
    this._proxySumsCache?.clear?.();
    this._proxySumsInFlight?.clear?.();
    this.reader?.reset?.();
  }
}
