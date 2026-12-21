// Obsidian Prism — 双层 LLM 配置文件中心服务（0 外部依赖，L3 守护进程模块）
// 独立存盘 <configDir>/llm-profiles.json（0o600 原子写 + 防符号链接），支持旧版无感迁移与 SSRF 防护。
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import {
  assertNoSymlink,
  atomicWriteFileExclusiveSync,
  BLOCKED_AI_PORTS,
  isBlockedSsrfHost,
  isClashFakeIp,
  isExplicitLoopbackHost,
  isPrivateOrReservedIp,
  isLanModelEndpoint,
  isRemoteInsecureHttpWithCredentials,
  REMOTE_HTTP_CREDENTIALS_ERROR,
  verifyOutboundUrlSafety,
} from '../security/net-guard.mjs';
import {
  applyProviderCompatHeaders, changeProfileAvailability, cleanProfileInput, clearAllProfileApiKeys, commitBindings, fetchModels,
  maskApiKey, PAUSED_NEEDS_PROFILE, pinnedProbeRequest, reconcileProfileModelOverrides,
  redactProfileSecrets, requestModelsViaProxy, resolveConfiguredProxy, resolveConfiguredProxyMode, undoDeleteProfile, validateAndSaveProfile,
} from './llm-profiles-ops.mjs';
import {
  captureFileSnapshot, fileStamp, LEGACY_SUGGESTER_FILENAME, LEGACY_THOUGHT_FILENAME,
  matchesDiskSnapshot, runLegacyPersistTransaction, syncFromLegacyFiles,
} from './llm-legacy-sync.mjs';

export const DEFAULT_LLM_PROFILES_FILENAME = 'llm-profiles.json';
export { LEGACY_SUGGESTER_FILENAME, LEGACY_THOUGHT_FILENAME, maskApiKey, redactProfileSecrets };
export const VALID_PROTOCOLS = Object.freeze(['openai-compat', 'gemini', 'anthropic']);
export const VALID_THOUGHT_MODES = Object.freeze(['off', 'machine', 'llm']);
export const BINDING_KEYS = Object.freeze(['thought', 'suggester', 'promptEnhancer']);

const DEFAULT_TIMEOUT_MS = 60000;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 120000;
const MAX_PROFILES = 32;
const MAX_ERROR_BODY_BYTES = 512;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const CTRL_CHAR_RE = /[\r\n\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;

export function createDefaultBindings() {
  return {
    thought: { mode: 'off', profileId: '', modelOverride: '' },
    suggester: { enabled: false, profileId: '', modelOverride: '' },
    promptEnhancer: { enabled: false, profileId: '', modelOverride: '' },
  };
}

export function createDefaultStore() {
  return {
    version: 1,
    profiles: [],
    bindings: createDefaultBindings(),
    lastLegacySyncAt: 0,
    legacySyncedIds: { thought: [], suggester: [] },
  };
}

function cloneBindings(b) {
  return { thought: { ...b.thought }, suggester: { ...b.suggester }, promptEnhancer: { ...b.promptEnhancer } };
}

function isMaskedOrEmptyApiKey(rawVal, existingSecret = '') {
  if (rawVal === undefined || rawVal === null) return true;
  const s = cleanProfileInput(rawVal);
  return !s || s.includes('****') || Boolean(existingSecret && s === maskApiKey(existingSecret));
}

function resolveEndpointOrigin(rawUrl) {
  try { const norm = normalizeBaseUrl(rawUrl); return norm ? new URL(norm).origin : ''; } catch { return ''; }
}
function requiresKeyReentryOnOriginChange(draft, existing) {
  if (!existing || !existing.apiKey || draft.clearApiKey === true || draft.baseUrl === undefined) return false;
  if (!isMaskedOrEmptyApiKey(draft.apiKey, existing.apiKey)) return false;
  const rawNext = cleanProfileInput(draft.baseUrl);
  const prevOrigin = resolveEndpointOrigin(existing.baseUrl), nextOrigin = rawNext ? resolveEndpointOrigin(rawNext) : '';
  return prevOrigin ? (!rawNext || !nextOrigin || nextOrigin !== prevOrigin) : (!existing.baseUrl && Boolean(rawNext));
}

function resolveEffectiveApiKey(draft, existing = null) {
  if (draft.clearApiKey === true) return '';
  const key = isMaskedOrEmptyApiKey(draft.apiKey, existing?.apiKey) ? existing?.apiKey : draft.apiKey;
  return cleanProfileInput(key);
}

function hostOf(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const withScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(s) ? s : `https://${s}`;
    return new URL(withScheme).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return '';
  }
}

function inferProtocol(rawProtocol, baseUrl = '') {
  const p = String(rawProtocol || '').trim().toLowerCase();
  if (VALID_PROTOCOLS.includes(p)) return p;
  const u = String(baseUrl || '').trim().toLowerCase();
  const h = hostOf(u);
  if (h === 'generativelanguage.googleapis.com' && !/\/openai(?:\/|$)/i.test(u)) return 'gemini';
  if (h === 'api.anthropic.com') return 'anthropic';
  return 'openai-compat';
}

function clampTimeoutMs(raw, fallback = DEFAULT_TIMEOUT_MS) {
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, Math.round(n))) : fallback;
}

function sanitizeProfileId(rawId, fallback = '') {
  const cleaned = String(rawId || '').trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned && !FORBIDDEN_KEYS.has(cleaned) ? cleaned : fallback || `prof_${crypto.randomBytes(4).toString('hex')}`;
}

function normalizeBaseUrl(rawUrl) {
  let s = cleanProfileInput(rawUrl);
  if (!s) return '';
  if (CTRL_CHAR_RE.test(s)) throw new Error('Base URL must not contain control characters or newlines');
  if (!/^[a-z][a-z\d+.-]*:\/\//i.test(s)) {
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(?=[:/]|$)/i.test(s);
    s = (local ? 'http://' : 'https://') + s;
  }
  return s.replace(/\/+$/, '');
}

function parseProfileBaseUrl(text) {
  if (!text || CTRL_CHAR_RE.test(text) || text.length > 1024) throw new Error('Invalid endpoint URL');
  const parsed = new URL(text);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error('Unsupported endpoint protocol');
  if (parsed.username || parsed.password || parsed.search || parsed.hash) throw new Error('Endpoint URL must not embed credentials, a query or a fragment');
  return parsed;
}

function parseProfileEndpoint(text, allowInsecureHttp, apiKey) {
  const parsed = parseProfileBaseUrl(text);
  if (isRemoteInsecureHttpWithCredentials(parsed, apiKey, null, allowInsecureHttp === true)) {
    throw Object.assign(new Error(REMOTE_HTTP_CREDENTIALS_ERROR), { reason: 'insecure_http_blocked' });
  }
  if (parsed.protocol === 'http:' && !allowInsecureHttp && !isExplicitLoopbackHost(parsed.hostname)) {
    throw Object.assign(
      new Error('Remote endpoints must use HTTPS (plain HTTP is only allowed for 127.0.0.1 / localhost unless allowInsecureHttp is enabled)'),
      { reason: 'http_requires_opt_in' }
    );
  }
  return parsed;
}

function assertStaticProfileSafety(url, allowHttp) {
  const hostname = url.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const port = Number(url.port || (url.protocol === 'https:' ? 443 : 80));
  if (BLOCKED_AI_PORTS.has(port) || isBlockedSsrfHost(hostname)
    || (!isExplicitLoopbackHost(hostname) && net.isIP(hostname) && isPrivateOrReservedIp(hostname) && !isLanModelEndpoint(url, allowHttp))) {
    throw new Error('Blocked endpoint (SSRF protection)');
  }
}

function normalizeProfileRecord(raw, index = 0, fallbackUseProxy = true) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const baseUrl = normalizeBaseUrl(src.baseUrl);
  return {
    id: sanitizeProfileId(src.id, `prof_${index + 1}`),
    name: cleanProfileInput(src.name).slice(0, 64) || `Profile ${index + 1}`,
    protocol: inferProtocol(src.protocol, baseUrl),
    baseUrl,
    apiKey: typeof src.apiKey === 'string' ? cleanProfileInput(src.apiKey) : '',
    defaultModel: cleanProfileInput(src.defaultModel ?? src.model).slice(0, 140),
    timeoutMs: clampTimeoutMs(src.timeoutMs, DEFAULT_TIMEOUT_MS),
    useProxy: typeof src.useProxy === 'boolean' ? src.useProxy : Boolean(fallbackUseProxy),
    allowInsecureHttp: Boolean(src.allowInsecureHttp),
    enabled: src.enabled !== false,
    lastUsedAt: Number(src.lastUsedAt) || 0,
    updatedAt: Number(src.updatedAt) || 0,
    ...(src.legacyOrigin === 'thought' || src.legacyOrigin === 'suggester' ? { legacyOrigin: src.legacyOrigin } : {}),
    ...(typeof src.legacyProfileId === 'string' ? { legacyProfileId: src.legacyProfileId.slice(0, 64) } : {}),
  };
}

function normalizeToggleBinding(raw, validIds) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const pid = typeof src.profileId === 'string' ? src.profileId.trim() : '';
  const validPid = pid && validIds.has(pid) ? pid : '';
  const paused = !validPid && src.status === PAUSED_NEEDS_PROFILE;
  return {
    enabled: Boolean(src.enabled) && Boolean(validPid || paused),
    profileId: validPid,
    modelOverride: validPid && typeof src.modelOverride === 'string' ? src.modelOverride.trim().slice(0, 140) : '',
    ...(paused ? { status: PAUSED_NEEDS_PROFILE } : {}),
  };
}

function normalizeBindings(rawBindings, validIds) {
  const src = rawBindings && typeof rawBindings === 'object' && !Array.isArray(rawBindings) ? rawBindings : {};
  const rawThought = src.thought && typeof src.thought === 'object' ? src.thought : {};
  const thoughtPid = typeof rawThought.profileId === 'string' ? rawThought.profileId.trim() : '';
  const validThoughtPid = thoughtPid && validIds.has(thoughtPid) ? thoughtPid : '';
  let thoughtMode = VALID_THOUGHT_MODES.includes(rawThought.mode) ? rawThought.mode : 'off';
  if (thoughtMode === 'llm' && !validThoughtPid) thoughtMode = 'off';
  return {
    thought: {
      mode: thoughtMode,
      profileId: validThoughtPid,
      modelOverride:
        validThoughtPid && typeof rawThought.modelOverride === 'string' ? rawThought.modelOverride.trim().slice(0, 140) : '',
    },
    suggester: normalizeToggleBinding(src.suggester, validIds),
    promptEnhancer: normalizeToggleBinding(src.promptEnhancer, validIds),
  };
}

function normalizeLegacySyncedIds(rawSynced, profiles) {
  const validIds = new Set(profiles.map((p) => p.id));
  const out = {};
  for (const origin of ['thought', 'suggester']) {
    if (Array.isArray(rawSynced?.[origin])) {
      out[origin] = [...new Set(rawSynced[origin].filter((id) => typeof id === 'string' && validIds.has(id)))];
    } else {
      out[origin] = profiles.filter((p) => p.legacyOrigin === origin).map((p) => p.id);
    }
  }
  return out;
}

function normalizeStore(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const profiles = [];
  const seen = new Set();
  for (const item of Array.isArray(src.profiles) ? src.profiles : []) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    try {
      const rec = normalizeProfileRecord(item, profiles.length);
      if (seen.has(rec.id)) continue;
      seen.add(rec.id);
      profiles.push(rec);
      if (profiles.length >= MAX_PROFILES) break;
    } catch {}
  }
  return {
    version: 1,
    profiles,
    bindings: normalizeBindings(src.bindings, new Set(profiles.filter((p) => p.enabled).map((p) => p.id))),
    lastLegacySyncAt: Number(src.lastLegacySyncAt) || 0,
    legacyRevisions: Object.fromEntries(['thought', 'suggester'].filter((key) => typeof src.legacyRevisions?.[key] === 'string')
      .map((key) => [key, src.legacyRevisions[key]])),
    legacySyncedIds: normalizeLegacySyncedIds(src.legacySyncedIds, profiles),
  };
}

/**
 * 出网安全校验：仅放行显式 127.0.0.1 / localhost / [::1] 走明文 http://，远端严格要求 https://，
 * 并复用 net-guard.mjs 拦截内网 IP、云元数据（169.254.169.254 等）与 DNS Rebinding。
 */
export async function validateOutboundProfileUrl(rawUrl, opts = {}) {
  const text = String(rawUrl || '').trim();
  if (!text || CTRL_CHAR_RE.test(text)) throw new Error('Invalid endpoint URL');
  let parsed;
  try { parsed = new URL(text); } catch { throw new Error('Invalid endpoint URL'); }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new Error(`Unsupported protocol: ${parsed.protocol}`);
  if (parsed.username || parsed.password) throw new Error('Endpoint URL must not embed credentials');
  if (parsed.protocol === 'http:' && !isExplicitLoopbackHost(parsed.hostname) && opts.allowInsecureHttp !== true) {
    throw Object.assign(
      new Error('Remote endpoints must use HTTPS (plain HTTP is only allowed for 127.0.0.1 / localhost unless allowInsecureHttp is enabled)'),
      { reason: 'http_requires_opt_in' }
    );
  }
  const safety = await verifyOutboundUrlSafety(parsed.toString(), {
    allowPrivateIp: isLanModelEndpoint(parsed, opts.allowInsecureHttp),
    dnsLookup: opts.dnsLookup,
    skipDnsLookup: opts.skipDnsLookup,
    allowUnresolvedForProxy: opts.allowUnresolvedForProxy,
    proxyMode: opts.proxyMode,
    allowTunFakeIp: opts.allowTunFakeIp,
    networkInterfacesFn: opts.networkInterfacesFn,
    platform: opts.platform,
  });
  let resolvedAddresses = Array.isArray(safety.resolvedAddresses) ? safety.resolvedAddresses : [];
  if (resolvedAddresses.length === 0 && safety.loopback) {
    if (net.isIP(safety.host) !== 0) resolvedAddresses = [safety.host];
    else if (!opts.skipDnsLookup) resolvedAddresses = ['127.0.0.1'];
  }
  return { ok: true, url: parsed.toString(), ...safety, ...(resolvedAddresses.length > 0 ? { resolvedAddresses } : {}) };
}

function buildProbeRequest(profile, cleanBase) {
  const protocol = inferProtocol(profile.protocol, cleanBase);
  const headers = applyProviderCompatHeaders({ Accept: 'application/json' }, cleanBase);
  let url;
  if (protocol === 'gemini') {
    url = /\/models$/i.test(cleanBase) ? cleanBase : /\/v\d+(?:alpha|beta)?$/i.test(cleanBase) ? `${cleanBase}/models` : `${cleanBase}/v1beta/models`;
    if (profile.apiKey) headers['x-goog-api-key'] = profile.apiKey;
  } else if (protocol === 'anthropic') {
    url = /\/models$/i.test(cleanBase) ? cleanBase : /\/v\d+(?:alpha|beta)?$/i.test(cleanBase) ? `${cleanBase}/models` : `${cleanBase}/v1/models`;
    headers['anthropic-version'] = '2023-06-01';
    if (profile.apiKey) headers['x-api-key'] = profile.apiKey;
  } else {
    url = /\/models$/i.test(cleanBase) ? cleanBase : `${cleanBase}/models`;
    if (profile.apiKey) headers.Authorization = `Bearer ${profile.apiKey}`;
  }
  return { protocol, url, headers };
}

export class LlmProfilesService {
  constructor(opts = {}) {
    const homeDir = opts.homeDir || os.homedir();
    const defaultDir = path.join(homeDir, '.gemini', 'config', 'plugins', 'obsidian-prism');
    this.configDir = opts.configDir
      ? path.resolve(opts.configDir)
      : opts.filePath
      ? path.dirname(path.resolve(opts.filePath))
      : defaultDir;
    this.filePath = opts.filePath ? path.resolve(opts.filePath) : path.join(this.configDir, DEFAULT_LLM_PROFILES_FILENAME);

    this.legacyConfigDir = opts.legacyConfigDir
      ? path.resolve(opts.legacyConfigDir)
      : opts.configDir || opts.filePath
        ? path.dirname(this.filePath)
        : path.join(homeDir, '.gemini', 'config');
    this._legacySearchDirs = [...new Set([this.legacyConfigDir, path.dirname(this.filePath)])];
    this._fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : null;
    this._dnsLookup = typeof opts.dnsLookup === 'function' ? opts.dnsLookup : null;
    this._networkInterfacesFn = typeof opts.networkInterfacesFn === 'function' ? opts.networkInterfacesFn : null;
    this._logger = typeof opts.logger === 'function' ? opts.logger : null;
    this._onLegacyConfigSynced = typeof opts.onLegacyConfigSynced === 'function' ? opts.onLegacyConfigSynced : null;
    this._store = null;
    this._storeRevision = undefined;
    this._storeText = undefined;
    this._expectedLegacyRevisions = null;
    this._profileUndo = new Map();
  }

  _collectAllSecrets(extra = '') {
    const keys = (this._store || createDefaultStore()).profiles.map((p) => p.apiKey).filter(Boolean);
    if (extra) keys.push(extra);
    return keys;
  }

  _logError(context, message, extraSecret = '') {
    if (!this._logger) return;
    try {
      this._logger(`[llm-profiles] ${context}: ${redactProfileSecrets(message, this._collectAllSecrets(extraSecret))}`);
    } catch {}
  }

  _writeStore(store) {
    assertNoSymlink(this.filePath);
    const nextText = JSON.stringify(store, null, 2) + '\n';
    atomicWriteFileExclusiveSync(this.filePath, nextText, 0o600);
    const stamp = fileStamp(this.filePath);
    this._store = store;
    this._storeRevision = stamp.revision;
    this._storeText = nextText;
    return { revision: stamp.revision, text: nextText };
  }

  _notifyLegacySync() {
    try { this._onLegacyConfigSynced?.(); } catch {}
  }

  /** 基于磁盘原始字节快照与修订 CAS 的跨文件事务落盘；任意阶段抛错时按逆序精准还原。 */
  _persistTransaction(store, afterPersistFn = null, opts = {}) {
    const previous = opts.previous || this._store || createDefaultStore();
    try {
      const { nextState, expectedLegacyRevisions } = runLegacyPersistTransaction({
        filePath: this.filePath,
        legacyConfigDir: this.legacyConfigDir,
        state: { ...previous, ...store },
        previous,
        prevStoreRev: this._storeRevision,
        prevStoreText: this._storeText,
        prevExpectedLegacy: this._expectedLegacyRevisions ? { ...this._expectedLegacyRevisions } : null,
        writeStore: (next) => this._writeStore(next),
        afterPersistFn,
        logError: (ctx, msg) => this._logError(ctx, msg),
      });
      this._expectedLegacyRevisions = expectedLegacyRevisions;
      this._notifyLegacySync();
      return nextState;
    } catch (error) {
      const meta = error?._rollbackMeta || error?.errors?.[0]?._rollbackMeta;
      this._store = previous;
      if (meta) {
        this._storeRevision = meta.storeRevision;
        this._storeText = meta.storeText;
        this._expectedLegacyRevisions = meta.expectedLegacyRevisions;
      }
      throw error;
    }
  }

  _persist(store) {
    return this._persistTransaction(store);
  }

  loadStore(thoughtMode) {
    const refreshFromDisk = () => {
      const snap = captureFileSnapshot(this.filePath);
      if (!this._store || snap.revision !== this._storeRevision || (snap.existed && snap.text !== this._storeText)) {
        this._store = null;
        this._storeRevision = snap.existed ? snap.revision : null;
        this._storeText = snap.existed ? snap.text : '';
        if (snap.existed) {
          try {
            const parsed = JSON.parse(snap.text.replace(/^\uFEFF/, ''));
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) this._store = normalizeStore(parsed);
          } catch (err) { this._logError('load', err?.message || String(err)); }
        }
        this._store ||= createDefaultStore();
        this._expectedLegacyRevisions = null;
      }
      return this._store;
    };
    refreshFromDisk();
    syncFromLegacyFiles({
      legacyConfigDir: this._legacySearchDirs,
      state: this._store,
      resolveState: refreshFromDisk,
      thoughtMode,
      lockFilePath: this.filePath,
      normalizeProfile: (record, index) => {
        const profile = normalizeProfileRecord(record, index);
        assertStaticProfileSafety(parseProfileBaseUrl(profile.baseUrl), profile.allowInsecureHttp);
        return profile;
      },
      onPrimaryRevisions: (revs) => { this._expectedLegacyRevisions = revs; },
      saveState: (next) => {
        if (!matchesDiskSnapshot(this.filePath, this._storeRevision, this._storeRevision !== null ? this._storeText : undefined)) {
          throw Object.assign(new Error('Profile store changed before legacy sync write'), { code: 'config_write_conflict' });
        }
        this._writeStore(next);
        this._notifyLegacySync();
      },
    });
    return this._store;
  }

  reload() {
    this._store = null;
    this._storeRevision = undefined;
    this._storeText = undefined;
    this._expectedLegacyRevisions = null;
    return this.loadStore();
  }

  _sanitizeProfile(p, bindings) {
    return {
      id: p.id, name: p.name, protocol: p.protocol, baseUrl: p.baseUrl,
      apiKey: maskApiKey(p.apiKey), hasApiKey: Boolean(p.apiKey),
      defaultModel: p.defaultModel, timeoutMs: p.timeoutMs, useProxy: Boolean(p.useProxy),
      allowInsecureHttp: Boolean(p.allowInsecureHttp), enabled: p.enabled !== false,
      lastUsedAt: p.lastUsedAt, updatedAt: p.updatedAt,
      usedBy: BINDING_KEYS.filter((k) => bindings[k] && bindings[k].profileId === p.id),
      ...(p.legacyOrigin ? { legacyOrigin: p.legacyOrigin } : {}),
    };
  }

  getSanitizedState() {
    const store = this.loadStore();
    return { version: store.version, profiles: store.profiles.map((p) => this._sanitizeProfile(p, store.bindings)), bindings: cloneBindings(store.bindings) };
  }

  getProfileSecret(profileId) {
    const hit = this.loadStore().profiles.find((p) => p.id === profileId);
    return hit ? { ...hit } : null;
  }

  resolveBinding(bindingKey) {
    if (!BINDING_KEYS.includes(bindingKey)) return null;
    const store = this.loadStore();
    const binding = store.bindings[bindingKey];
    const profile = binding?.profileId ? store.profiles.find((p) => p.id === binding.profileId) : null;
    return profile && profile.enabled !== false ? { binding: { ...binding }, profile: { ...profile }, effectiveModel: binding.modelOverride || profile.defaultModel } : null;
  }

  _prepareProfile(draft) {
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) return { ok: false, code: 'invalid_url', error: 'Profile draft must be an object' };
    const store = this.loadStore();
    const rawId = cleanProfileInput(draft.id ?? draft.profileId);
    const existingIdx = rawId ? store.profiles.findIndex((p) => p.id === rawId) : -1;
    const existing = existingIdx >= 0 ? store.profiles[existingIdx] : null;
    if (!existing && store.profiles.length >= MAX_PROFILES) return { ok: false, error: `Maximum profile limit (${MAX_PROFILES}) reached` };
    const protocol = draft.protocol ?? (draft.provider === 'openai' ? 'openai-compat' : draft.provider);
    if (protocol !== undefined && !VALID_PROTOCOLS.includes(cleanProfileInput(protocol).toLowerCase())) {
      return { ok: false, code: 'invalid_url', error: 'Unsupported protocol' };
    }

    const allowInsecureHttp = typeof draft.allowInsecureHttp === 'boolean' ? draft.allowInsecureHttp : Boolean(existing?.allowInsecureHttp);
    if (requiresKeyReentryOnOriginChange(draft, existing)) {
      return { ok: false, code: 'ai_reenter_key_for_new_url', error: 'Re-enter API key when changing endpoint URL' };
    }
    const apiKey = resolveEffectiveApiKey(draft, existing);
    let nextBaseUrl;
    try {
      nextBaseUrl = draft.baseUrl !== undefined ? normalizeBaseUrl(draft.baseUrl) : existing?.baseUrl || '';
      if (nextBaseUrl) assertStaticProfileSafety(parseProfileEndpoint(nextBaseUrl, allowInsecureHttp, apiKey), allowInsecureHttp);
    } catch (err) {
      if (err?.reason === 'insecure_http_blocked') return { ok: false, code: err.reason, reason: err.reason, error: err.message };
      if (err?.reason === 'http_requires_opt_in') return { ok: false, code: 'invalid_url', reason: err.reason, error: err.message };
      const code = err.message.includes('SSRF protection') ? 'ssrf_blocked' : 'invalid_url';
      return { ok: false, code, error: 'Invalid or unsupported endpoint URL' };
    }

    const rawModel = draft.defaultModel !== undefined ? draft.defaultModel : draft.model;
    const nextRecord = {
      id: existing ? existing.id : sanitizeProfileId(rawId),
      name: cleanProfileInput(draft.name ?? existing?.name).slice(0, 64) || `Profile ${store.profiles.length + 1}`,
      protocol: inferProtocol(protocol ?? existing?.protocol, nextBaseUrl),
      baseUrl: nextBaseUrl,
      apiKey,
      defaultModel: cleanProfileInput(rawModel ?? existing?.defaultModel).slice(0, 140),
      timeoutMs: draft.timeoutMs !== undefined ? clampTimeoutMs(draft.timeoutMs, DEFAULT_TIMEOUT_MS) : existing ? existing.timeoutMs : DEFAULT_TIMEOUT_MS,
      useProxy: typeof draft.useProxy === 'boolean' ? draft.useProxy : existing ? existing.useProxy : true,
      allowInsecureHttp,
      enabled: existing?.enabled !== false,
      ...(existing?.legacyOrigin ? { legacyOrigin: existing.legacyOrigin, legacyProfileId: existing.legacyProfileId } : {}),
      lastUsedAt: Date.now(),
      updatedAt: Date.now(),
    };
    return { ok: true, record: nextRecord, previous: existing, existingIdx, store };
  }

  _insertPreparedProfile(candidate, opts = {}) {
    const { record: nextRecord, existingIdx, store } = candidate;
    const nextProfiles = [...store.profiles];
    if (existingIdx >= 0) nextProfiles[existingIdx] = nextRecord;
    else nextProfiles.push(nextRecord);
    const nextBindings = reconcileProfileModelOverrides(store.bindings, candidate, Boolean(opts.clearStaleOverrides));
    const nextStore = { ...store, version: 1, profiles: nextProfiles, bindings: nextBindings };
    this._persist(nextStore);
    return { ok: true, profile: this._sanitizeProfile(nextRecord, nextStore.bindings), state: this.getSanitizedState() };
  }

  saveProfile(draft, opts = {}) {
    const candidate = this._prepareProfile(draft);
    return candidate.ok
      ? this._insertPreparedProfile(candidate, { clearStaleOverrides: Boolean(opts.clearStaleOverrides || draft?.clearStaleOverrides) })
      : candidate;
  }

  deleteProfile(id, opts) { return changeProfileAvailability(this, id, 'delete', opts); }
  disableProfile(id, opts) { return changeProfileAvailability(this, id, 'disable', opts); }
  setProfileEnabled(id, enabled, opts) { return changeProfileAvailability(this, id, enabled ? 'enable' : 'disable', opts); }
  undoDeleteProfile(token, opts) { return undoDeleteProfile(this, token, opts); }
  fetchModels(draftOrId, opts) { return fetchModels(this, draftOrId, opts); }
  validateAndSaveProfile(draft, opts) { return validateAndSaveProfile(this, draft, opts); }

  saveBindings(patch, opts) {
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return { ok: false, error: 'Bindings patch must be an object' };
    const store = this.loadStore();
    const validIds = new Set(store.profiles.filter((p) => p.enabled !== false).map((p) => p.id));
    const nextBindings = cloneBindings(store.bindings);
    const usedIds = new Set();

    for (const key of BINDING_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
      const part = patch[key];
      if (!part || typeof part !== 'object' || Array.isArray(part)) return { ok: false, error: `Invalid binding patch for ${key}` };
      if (part.profileId !== undefined) {
        const pid = String(part.profileId || '').trim();
        if (pid && !validIds.has(pid)) return { ok: false, error: `Referenced profile not found for ${key}: ${pid}` };
        nextBindings[key].profileId = pid;
        if (pid) usedIds.add(pid);
      }
      if (part.modelOverride !== undefined) nextBindings[key].modelOverride = String(part.modelOverride || '').trim().slice(0, 140);
      if (key === 'thought') {
        if (part.mode !== undefined) {
          if (!VALID_THOUGHT_MODES.includes(part.mode)) return { ok: false, error: `Invalid thought mode: ${String(part.mode)}` };
          nextBindings.thought.mode = part.mode;
        }
        if (nextBindings.thought.mode === 'llm' && !nextBindings.thought.profileId) return { ok: false, error: 'Thought LLM mode requires a valid profileId' };
      } else {
        if (part.enabled !== undefined) nextBindings[key].enabled = Boolean(part.enabled);
        if (nextBindings[key].profileId || part.enabled === false) delete nextBindings[key].status;
        if (nextBindings[key].enabled && !nextBindings[key].profileId && nextBindings[key].status !== PAUSED_NEEDS_PROFILE) {
          return { ok: false, error: `Enabling ${key} requires a valid profileId` };
        }
      }
    }

    const profiles = store.profiles.map((p) => usedIds.has(p.id) ? { ...p, lastUsedAt: Date.now() } : p);
    try {
      commitBindings(this, store, profiles, nextBindings, Boolean(opts && patch.thought?.mode !== undefined), opts || {});
    } catch (err) {
      return { ok: false, code: err?.code === 'config_write_conflict' ? 'config_write_conflict' : 'config_write_failed' };
    }
    return { ok: true, bindings: cloneBindings(nextBindings), state: this.getSanitizedState() };
  }

  clearAllApiKeys(opts = {}) { return clearAllProfileApiKeys(this, opts); }

  _resolveTestTarget(profileIdOrDraft, store) {
    if (typeof profileIdOrDraft === 'string') {
      const hit = store.profiles.find((p) => p.id === profileIdOrDraft.trim());
      return hit ? { target: hit } : { code: 'profile_not_found', error: 'Profile not found' };
    }
    if (!profileIdOrDraft || typeof profileIdOrDraft !== 'object' || Array.isArray(profileIdOrDraft)) {
      return { error: 'Profile ID or draft is required' };
    }
    const lookupId = cleanProfileInput(profileIdOrDraft.profileId ?? profileIdOrDraft.id);
    const existing = lookupId ? store.profiles.find((p) => p.id === lookupId) : null;
    if (profileIdOrDraft.profileId && !existing) return { code: 'profile_not_found', error: 'Profile not found' };
    if (requiresKeyReentryOnOriginChange(profileIdOrDraft, existing)) {
      return { code: 'ai_reenter_key_for_new_url', error: 'Re-enter API key when changing endpoint URL' };
    }
    return {
      target: {
        id: existing ? existing.id : String(profileIdOrDraft.id || 'draft'),
        protocol: inferProtocol(profileIdOrDraft.protocol ?? profileIdOrDraft.provider ?? existing?.protocol, profileIdOrDraft.baseUrl ?? existing?.baseUrl),
        baseUrl: cleanProfileInput(profileIdOrDraft.baseUrl ?? existing?.baseUrl),
        apiKey: resolveEffectiveApiKey(profileIdOrDraft, existing),
        timeoutMs: clampTimeoutMs(profileIdOrDraft.timeoutMs ?? existing?.timeoutMs, DEFAULT_TIMEOUT_MS),
        useProxy: profileIdOrDraft.useProxy ?? existing?.useProxy ?? true,
        allowInsecureHttp: typeof profileIdOrDraft.allowInsecureHttp === 'boolean'
          ? profileIdOrDraft.allowInsecureHttp : Boolean(existing?.allowInsecureHttp),
      },
    };
  }

  async testProfile(profileIdOrDraft, opts = {}) {
    const resolved = this._resolveTestTarget(profileIdOrDraft, this.loadStore());
    if (resolved.error) return { ok: false, code: resolved.code, error: resolved.error, latencyMs: 0 };
    const { target } = resolved;
    const secrets = this._collectAllSecrets(target.apiKey);
    if (!target.baseUrl) return { ok: false, code: 'invalid_url', error: 'Base URL is required', latencyMs: 0 };
    const allowInsecureHttp = Boolean(target.allowInsecureHttp);

    let probe, safety;
    try {
      const cleanBase = normalizeBaseUrl(target.baseUrl);
      parseProfileEndpoint(cleanBase, allowInsecureHttp, target.apiKey);
      probe = buildProbeRequest(target, cleanBase);
    } catch (err) {
      return {
        ok: false, code: err?.reason === 'insecure_http_blocked' ? err.reason : 'invalid_url', blocked: true,
        ...(err?.reason ? { reason: err.reason } : {}),
        error: redactProfileSecrets(err?.message || String(err), secrets), latencyMs: 0,
      };
    }
    const customFetch = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : this._fetchImpl;
    const timeoutMs = clampTimeoutMs(opts.timeoutMs ?? target.timeoutMs, DEFAULT_TIMEOUT_MS);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`Request timed out after ${timeoutMs}ms`)), timeoutMs);
    const startedAt = performance.now();
    try {
      const proxyOpts = {
        ...opts,
        configDir: this.configDir,
        legacyConfigDir: this.legacyConfigDir,
        dnsLookup: opts.dnsLookup || this._dnsLookup || undefined,
        signal: controller.signal,
      };
      const useProxy = target.useProxy && !isLanModelEndpoint(probe.url, allowInsecureHttp);
      const activeProxy = !customFetch && !opts.requestImpl && useProxy
        ? await resolveConfiguredProxy(probe.url, proxyOpts)
        : null;
      const effectiveProxyMode = !useProxy ? 'direct' : await resolveConfiguredProxyMode(proxyOpts);
      const probeHost = new URL(probe.url).hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
      if (activeProxy && (isExplicitLoopbackHost(probeHost) || (net.isIP(probeHost) && isPrivateOrReservedIp(probeHost)))) {
        const safeErr = 'Blocked proxy target (SSRF protection)';
        this._logError('test-blocked', safeErr, target.apiKey);
        return { ok: false, code: 'ssrf_blocked', blocked: true, error: safeErr, latencyMs: 0 };
      }
      try {
        safety = await validateOutboundProfileUrl(probe.url, {
          dnsLookup: proxyOpts.dnsLookup,
          skipDnsLookup: Boolean(opts.skipDnsLookup),
          allowUnresolvedForProxy: Boolean(opts.allowUnresolvedForProxy || activeProxy),
          proxyMode: effectiveProxyMode,
          networkInterfacesFn: opts.networkInterfacesFn || this._networkInterfacesFn || undefined,
          platform: opts.platform,
          allowInsecureHttp,
          signal: controller.signal,
        });
      } catch (err) {
        const safeErr = redactProfileSecrets(err?.message || String(err), secrets);
        this._logError('test-blocked', safeErr, target.apiKey);
        const timedOut = Boolean(controller.signal.aborted || err?.name === 'AbortError' || err?.name === 'TimeoutError' || err?.code === 'ETIMEDOUT' || err?.code === 'TimeoutError');
        return { ok: false, code: /blocked|SSRF/i.test(safeErr) ? 'ssrf_blocked' : timedOut ? 'timeout' : 'network_unreachable', blocked: true, error: safeErr, latencyMs: 0 };
      }
      let pinnedIp = '', pinnedFamily = 0, pinnedAddrs = [];
      if (!customFetch) {
        const rawAddrs = Array.isArray(safety?.resolvedAddresses)
          ? safety.resolvedAddresses.map((addr) => String(addr || '').trim().replace(/^\[|\]$/g, '')).filter(Boolean)
          : [];
        pinnedAddrs = activeProxy ? rawAddrs.filter((ip) => !isClashFakeIp(ip)) : rawAddrs;
        pinnedIp = pinnedAddrs[0] || '';
        pinnedFamily = net.isIP(pinnedIp);
        const willUseProxy = Boolean(activeProxy);
        if (!willUseProxy && pinnedFamily !== 4 && pinnedFamily !== 6) {
          const safeErr = 'Blocked outbound request: no validated resolved IP address for DNS pinning';
          this._logError('test-blocked', safeErr, target.apiKey);
          return { ok: false, blocked: true, error: safeErr, latencyMs: 0 };
        }
      }
      const sendProbeOnce = async (targetUrl) => {
        const init = { method: 'GET', headers: probe.headers, redirect: 'manual', signal: controller.signal };
        const proxyResponse = !customFetch && !opts.requestImpl && useProxy &&
          await requestModelsViaProxy(targetUrl, init, pinnedIp, { ...proxyOpts, proxy: activeProxy, allowInsecureHttp, allowPrivateIp: false });
        return customFetch
          ? await customFetch(targetUrl, init)
          : proxyResponse || await pinnedProbeRequest(targetUrl, probe.headers, pinnedIp, pinnedFamily, {
              timeoutMs, signal: controller.signal, requestImpl: opts.requestImpl, maxResponseBytes: opts.maxResponseBytes, pinnedAddresses: pinnedAddrs,
            });
      };
      let activeProbeUrl = probe.url;
      let res = await sendProbeOnce(activeProbeUrl);
      const normBase = normalizeBaseUrl(target.baseUrl);
      const isBareOpenAi = probe.protocol === 'openai-compat' && !/\/models$/i.test(normBase) && (() => {
        try { return new URL(normBase).pathname.replace(/\/+$/, '') === ''; } catch { return false; }
      })();
      if (res.status === 404 && isBareOpenAi) {
        const fbUrl = `${normBase}/v1/models`;
        const fbRes = await sendProbeOnce(fbUrl).catch(() => null);
        if (fbRes && fbRes.ok) {
          res = fbRes;
          activeProbeUrl = fbUrl;
        }
      }
      const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
      if (res.status >= 300 && res.status < 400) {
        const msg = `Blocked redirect response (HTTP ${res.status})`;
        this._logError('test-redirect', msg, target.apiKey);
        return { ok: false, blocked: true, status: res.status, latencyMs, error: msg };
      }
      if (!res.ok) {
        let rawBody = '';
        try { if (typeof res.text === 'function') rawBody = (await res.text()).slice(0, 4096); } catch {}
        const snippet = redactProfileSecrets(rawBody, secrets).slice(0, MAX_ERROR_BODY_BYTES).trim();
        const safeErr = snippet ? `HTTP ${res.status}: ${snippet}` : `HTTP ${res.status}`;
        this._logError('test-http', safeErr, target.apiKey);
        return { ok: false, status: res.status, latencyMs, error: safeErr };
      }
      let models;
      if (opts.readModels) {
        try {
          models = (await opts.readModels(res, secrets)).filter((model) => !secrets.some((secret) => secret && model.includes(secret)));
        } catch (err) {
          const safeErr = redactProfileSecrets(err?.message || String(err), secrets);
          this._logError('test-parse', safeErr, target.apiKey);
          const timedOut = Boolean(controller.signal.aborted || err?.name === 'AbortError' || err?.name === 'TimeoutError' || err?.code === 'ETIMEDOUT' || err?.code === 'TimeoutError');
          return { ok: false, code: err?.code === 'invalid_response' ? 'invalid_response' : timedOut ? 'timeout' : 'network_unreachable', status: res.status, latencyMs, error: safeErr };
        }
      }
      return { ok: true, status: res.status, latencyMs, protocol: probe.protocol,
        endpoint: redactProfileSecrets(activeProbeUrl, secrets), ...(models ? { models } : {}) };
    } catch (err) {
      const latencyMs = Math.max(0, Math.round(performance.now() - startedAt));
      const safeErr = redactProfileSecrets(err?.message || String(err), secrets);
      this._logError('test-fetch', safeErr, target.apiKey);
      const isTimeout = Boolean(
        controller.signal.aborted
        || err?.name === 'AbortError'
        || err?.name === 'TimeoutError'
        || err?.code === 'ETIMEDOUT'
        || err?.code === 'TimeoutError'
      );
      return {
        ok: false,
        code: isTimeout ? 'timeout' : err?.code === 'proxy_error' ? 'proxy_error' : 'network_unreachable',
        latencyMs,
        error: safeErr,
      };
    } finally {
      clearTimeout(timer);
    }
  }
}

export function createLlmProfilesService(opts = {}) {
  return new LlmProfilesService(opts);
}
