import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import { assertNoSymlink, atomicWriteFileExclusiveSync, isExplicitLoopbackHost } from '../security/net-guard.mjs';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import { createProxyFetch, fetchViaProxy, redactProxySecrets } from '../../sidecars/daemon/proxy-fetch.mjs';
import { readNetworkProxyForFetchAsync } from './network-proxy-store.mjs';
import { formatDockHumanError } from './dock-human-errors.mjs';

const BINDINGS = ['thought', 'suggester', 'promptEnhancer'];
const CONFIG_KEYS = ['thoughtTranslate', 'suggester', 'promptEnhancer'];
const UNDO_TTL_MS = 20_000;
const MAX_UNDO_ENTRIES = 24;
const MAX_MODELS_BODY_BYTES = 4 * 1024 * 1024;
const MAX_PROBE_RESPONSE_BYTES = 8192;
const OPENCODE_SESSION_ID = `ses_${crypto.randomBytes(13).toString('hex')}`;
export const PAUSED_NEEDS_PROFILE = 'PAUSED_NEEDS_PROFILE';

// OpenCode Go (/zen/go/v1) rejects requests lacking a per-session x-opencode-session header with HTTP 400 MissingSessionID.
export function applyProviderCompatHeaders(headers, rawUrl) {
  if (!headers || typeof headers !== 'object') return headers;
  const s = String(rawUrl || '').trim();
  if (!s) return headers;
  try {
    const h = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(s) ? s : `https://${s}`).hostname.toLowerCase().replace(/\.$/, '');
    if ((h === 'opencode.ai' || h.endsWith('.opencode.ai')) && !Object.keys(headers).some((k) => k.toLowerCase() === 'x-opencode-session')) {
      headers['x-opencode-session'] = OPENCODE_SESSION_ID;
    }
  } catch {}
  return headers;
}

export function cleanProfileInput(value) {
  return String(value ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
}

export function isNonLoopbackHttpUrl(rawUrl) {
  try {
    const u = new URL(String(rawUrl || ''));
    return u.protocol === 'http:' && !isExplicitLoopbackHost(u.hostname);
  } catch {
    return false;
  }
}

/** 掩码展示 API Key（绝不返回明文）：短密钥返回 ****，长密钥仅保留前后 3 字符。 */
export function maskApiKey(rawKey) {
  const s = String(rawKey || '').trim();
  return !s ? '' : s.length <= 8 ? '****' : `${s.slice(0, 3)}****${s.slice(-3)}`;
}

/** 结合已知明文 API Key 与全局正则规则彻底脱敏，防止自定义格式密钥泄漏。 */
export function redactProfileSecrets(text, secrets = []) {
  let out = String(text || '');
  const list = Array.from(
    new Set((Array.isArray(secrets) ? secrets : [secrets]).map((k) => String(k || '').trim()).filter((k) => k.length >= 4))
  ).sort((a, b) => b.length - a.length);
  for (const secret of list) {
    out = out.replace(new RegExp(secret.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g'), '***REDACTED***');
  }
  out = out.replace(
    /(['"]?(?:x-api-key|x-goog-api-key|api_?key)['"]?\s*[:=]\s*['"]?)([^\s'",;}]{6,})(['"]?)/gi,
    '$1***REDACTED***$3'
  );
  return sanitizeSecretText(out);
}

export function reconcileProfileModelOverrides(bindings, candidate, forceClear = false) {
  const next = {
    thought: { ...bindings.thought },
    suggester: { ...bindings.suggester },
    promptEnhancer: { ...bindings.promptEnhancer },
  };
  const prev = candidate?.previous;
  const rec = candidate?.record;
  if (!prev || !rec) return next;
  const oldModel = String(prev.defaultModel || '');
  const modelChanged = oldModel !== String(rec.defaultModel || '');
  if (!modelChanged && !forceClear) return next;
  for (const key of BINDINGS) {
    const b = next[key];
    if (!b || b.profileId !== rec.id) continue;
    if (forceClear || !b.modelOverride || b.modelOverride === oldModel) {
      next[key] = { ...b, modelOverride: '' };
    }
  }
  return next;
}

export function profileFailure(result, opts = {}) {
  let code = result.code;
  if (!code) {
    if (result.status === 401 || result.status === 403) code = 'auth_invalid';
    else if (result.status === 429) code = 'rate_limited';
    else if (Number(result.status) >= 400) code = `http_${Number(result.status)}`;
    else if (result.blocked) code = 'ssrf_blocked';
    else code = 'network_unreachable';
  }
  const humanCode = code === 'config_write_conflict' ? 'config_write_failed' : code;
  const baseHuman = formatDockHumanError(humanCode, { status: result.status }, opts.locale);
  const detail = typeof result.error === 'string' ? result.error.trim() : '';
  const attachDetail = Boolean(
    detail && (code.startsWith('http_') || code === 'invalid_response' || result.reason === 'http_requires_opt_in' || /fake-ip-filter/i.test(detail))
  );
  const humanError = attachDetail
    ? { ...baseHuman, why: `${baseHuman.why} (${detail})`, message: `${baseHuman.what} ${baseHuman.why} (${detail}) ${baseHuman.action}` }
    : baseHuman;
  return {
    ok: false,
    code,
    humanError,
    error: attachDetail ? detail : humanError.message,
    ...(detail ? { detail } : {}),
    ...(result.reason ? { reason: result.reason } : {}),
    ...(result.status ? { status: result.status } : {}),
    ...(result.blocked ? { blocked: true } : {}),
    ...(result.latencyMs !== undefined ? { latencyMs: result.latencyMs } : {}),
  };
}

function writeErrorCode(err) {
  return err?.code === 'config_write_conflict' ? 'config_write_conflict' : 'config_write_failed';
}

function makeInvalidResponseError(detail = '', secrets = []) {
  const safe = redactProfileSecrets(String(detail || '').slice(0, 4096), secrets);
  const snippet = safe.replace(/\s+/g, ' ').trim().slice(0, 160);
  return Object.assign(
    new Error(snippet ? `Invalid JSON response: ${snippet}` : 'Invalid JSON response'),
    { code: 'invalid_response' }
  );
}

export async function parseModels(response, secrets = []) {
  let body;
  if (typeof response.text === 'function') {
    const text = await response.text();
    if (Buffer.byteLength(text) > MAX_MODELS_BODY_BYTES) throw new Error('Model response exceeds size limit');
    try { body = JSON.parse(text); } catch { throw makeInvalidResponseError(text, secrets); }
  } else if (typeof response.json === 'function') {
    try { body = await response.json(); } catch (err) { throw makeInvalidResponseError(err?.message || '', secrets); }
  } else {
    throw makeInvalidResponseError('Missing response body', secrets);
  }
  if (!body || typeof body !== 'object') throw makeInvalidResponseError(String(body), secrets);
  const pick = (entry, preferName = false) => {
    if (typeof entry === 'string') return entry;
    const order = preferName ? [entry?.name, entry?.id, entry?.model] : [entry?.id, entry?.model, entry?.name];
    return order.find((v) => typeof v === 'string' && v.trim()) || '';
  };
  const models = Array.isArray(body)
    ? body.map((entry) => pick(entry, false))
    : [
        ...(Array.isArray(body.data) ? body.data.map((entry) => pick(entry, false)) : []),
        ...(Array.isArray(body.models) ? body.models.map((entry) => pick(entry, true)) : []),
      ];
  return [
    ...new Set(
      models
        .filter((id) => typeof id === 'string')
        .map((id) => id.trim().replace(/^models\//, '').trim())
        .filter(Boolean)
    ),
  ].sort();
}

/** 将已校验的 resolvedAddresses[0] 钉死在真实 TCP/TLS 连接中，防 DNS Rebinding TOCTOU，同时保留原始 Host 与 TLS SNI。 */
export function pinnedProbeRequest(probeUrl, headers, pinnedIp, family, { timeoutMs, signal, requestImpl, maxResponseBytes } = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(probeUrl);
    const isHttps = parsed.protocol === 'https:';
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
    const port = parsed.port ? Number(parsed.port) : isHttps ? 443 : 80;
    const reqFn = typeof requestImpl === 'function' ? requestImpl : isHttps ? https.request : http.request;
    const pinnedLookup = (_host, lookupOpts, cb) => {
      const callback = typeof lookupOpts === 'function' ? lookupOpts : cb;
      if (typeof callback !== 'function') return;
      process.nextTick(() => {
        if (lookupOpts && typeof lookupOpts === 'object' && lookupOpts.all) {
          callback(null, [{ address: pinnedIp, family }]);
        } else {
          callback(null, pinnedIp, family);
        }
      });
    };
    const reqOptions = {
      protocol: parsed.protocol,
      hostname,
      port,
      path: `${parsed.pathname}${parsed.search}`,
      method: 'GET',
      headers: { ...headers, Host: parsed.host },
      agent: false,
      autoSelectFamily: false,
      lookup: pinnedLookup,
      timeout: timeoutMs,
      ...(isHttps && net.isIP(hostname) === 0 ? { servername: hostname } : {}),
    };

    let settled = false;
    let req = null;
    const cleanup = () => {
      if (signal) {
        try { signal.removeEventListener('abort', onAbort); } catch {}
      }
    };
    const finishResolve = (val) => { if (settled) return; settled = true; cleanup(); resolve(val); };
    const finishReject = (err) => { if (settled) return; settled = true; cleanup(); reject(err); };
    const onAbort = () => {
      const reason = signal?.reason instanceof Error ? signal.reason : new Error(`Request timed out after ${timeoutMs}ms`);
      if (req && typeof req.destroy === 'function') req.destroy(reason);
      finishReject(reason);
    };
    if (signal?.aborted) {
      onAbort();
      return;
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true });

    try {
      req = reqFn(reqOptions, (res) => {
        const status = Number(res?.statusCode || 0);
        const ok = status >= 200 && status < 300;
        if ((ok && !maxResponseBytes) || (status >= 300 && status < 400)) {
          try { res.resume?.(); res.destroy?.(); } catch {}
          finishResolve({ ok, status, text: async () => '' });
          return;
        }
        const chunks = [];
        let total = 0;
        const bodyLimit = ok ? maxResponseBytes : MAX_PROBE_RESPONSE_BYTES;
        const doneBody = () => {
          const textStr = Buffer.concat(chunks, total).toString('utf8');
          finishResolve({ ok, status, text: async () => textStr });
        };
        res.on('data', (chunk) => {
          if (settled) return;
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          const rem = bodyLimit - total;
          if (ok && buf.byteLength > rem) {
            finishReject(new Error('Model response exceeds size limit'));
            res.destroy?.();
            return;
          }
          if (rem > 0) {
            const slice = buf.byteLength > rem ? buf.subarray(0, rem) : buf;
            chunks.push(slice);
            total += slice.byteLength;
          }
          if (!ok && total >= bodyLimit) {
            try { res.destroy?.(); } catch {}
            doneBody();
          }
        });
        res.on('end', doneBody);
        res.on('close', () => { if (ok && !res.complete) finishReject(new Error('Incomplete model response')); else doneBody(); });
        res.on('error', (err) => {
          if (total > 0) doneBody();
          else finishReject(err);
        });
      });
      req.on('timeout', () => {
        const err = new Error(`Request timed out after ${timeoutMs}ms`);
        req.destroy(err);
        finishReject(err);
      });
      req.on('error', finishReject);
      req.end();
    } catch (err) {
      finishReject(err);
    }
  });
}

function formatProxyOverrideConfig(proxy) {
  if (!proxy || typeof proxy !== 'object') return null;
  let url = proxy.href || '';
  if (!url && proxy.protocol && proxy.hostname && proxy.port) {
    const auth = proxy.username || proxy.password
      ? `${encodeURIComponent(proxy.username || '')}:${encodeURIComponent(proxy.password || '')}@`
      : '';
    const host = proxy.hostname.includes(':') && !proxy.hostname.startsWith('[') ? `[${proxy.hostname}]` : proxy.hostname;
    url = `${proxy.protocol}//${auth}${host}:${proxy.port}/`;
  }
  return url ? { proxyMode: 'custom', customProxyUrl: url } : null;
}

function createConfiguredProxyFetch(opts = {}, proxyOverride = null) {
  const overrideCfg = formatProxyOverrideConfig(proxyOverride);
  // 网络代理 SSOT：obsidian-prism-proxy.json 优先，缺失时只读回退/单次迁移旧 thought 配置。
  return createProxyFetch({
    env: overrideCfg ? {} : (opts.env || process.env),
    platform: opts.platform,
    execFileFn: opts.execFileFn,
    execFileAsyncFn: opts.execFileAsyncFn,
    proxyConfigFile: opts.proxyConfigFile,
    thoughtConfigFile: opts.thoughtConfigFile,
    configDir: opts.configDir,
    legacyConfigDir: opts.legacyConfigDir,
    readFileFn: opts.readFileFn,
    getConfig: overrideCfg ? undefined : opts.getConfig,
    config: overrideCfg || opts.proxyConfig || undefined,
    dnsLookup: opts.dnsLookup,
    tlsOptions: opts.tlsOptions,
    maxResponseBytes: opts.maxResponseBytes,
    allowInsecureHttp: opts.allowInsecureHttp === true,
    allowPrivateIp: opts.allowPrivateIp === true,
    directFetchFn: () => { throw new Error('Proxy unavailable'); },
  });
}

export async function resolveConfiguredProxy(url, opts = {}) {
  if (opts.proxyResolver) {
    if (typeof opts.proxyResolver === 'function') return opts.proxyResolver(url, opts.signal);
    if (typeof opts.proxyResolver.resolveProxyForUrl === 'function') return opts.proxyResolver.resolveProxyForUrl(url, opts.signal);
    if (typeof opts.proxyResolver._resolveProxyForUrlAsync === 'function') return opts.proxyResolver._resolveProxyForUrlAsync(url, opts.signal);
  }
  const pf = typeof opts.proxyFetch === 'function' ? opts.proxyFetch : createConfiguredProxyFetch(opts);
  if (typeof pf.resolveProxyForUrl === 'function') return pf.resolveProxyForUrl(url, opts.signal);
  return null;
}

export async function resolveConfiguredProxyMode(opts = {}) {
  if (opts.proxyMode === 'auto' || opts.proxyMode === 'custom' || opts.proxyMode === 'direct') return opts.proxyMode;
  const cfg = typeof opts.getConfig === 'function' ? opts.getConfig() : opts.proxyConfig;
  if (cfg?.proxyMode === 'direct' || cfg?.thoughtProxyEnabled === false) return 'direct';
  if (cfg?.proxyMode === 'auto' || cfg?.proxyMode === 'custom') return cfg.proxyMode;
  if (typeof opts.proxyFetch?.resolveProxyMode === 'function') return opts.proxyFetch.resolveProxyMode();
  const disk = await readNetworkProxyForFetchAsync({
    proxyConfigFile: opts.proxyConfigFile,
    thoughtConfigFile: opts.thoughtConfigFile,
    configDir: opts.configDir,
    legacyConfigDir: opts.legacyConfigDir,
    readFileFn: opts.readFileFn,
  }).catch(() => null);
  if (disk?.proxyMode === 'direct' || disk?.thoughtProxyEnabled === false) return 'direct';
  if (disk?.proxyMode === 'auto' || disk?.proxyMode === 'custom') return disk.proxyMode;
  return disk?.customProxyUrl || disk?.thoughtProxyUrl ? 'custom' : 'auto';
}

export async function requestModelsViaProxy(url, init = {}, pinnedIp = '', opts = {}) {
  const proto = new URL(url).protocol;
  if (proto !== 'http:' && proto !== 'https:') return null;
  const proxy = opts.proxy !== undefined ? opts.proxy : await resolveConfiguredProxy(url, { ...opts, signal: init?.signal });
  const hasCustomProxyFetch = typeof opts.proxyFetch === 'function';
  const customFetchFallback = hasCustomProxyFetch && typeof opts.proxyFetch.resolveProxyForUrl !== 'function' && Boolean(opts.allowUnresolvedForProxy);
  if (!proxy && !customFetchFallback) return null;
  if (!pinnedIp && !proxy && !opts.allowUnresolvedForProxy) return null;

  const reqInit = { ...init, redirect: 'manual' };
  try {
    if (hasCustomProxyFetch) {
      return await opts.proxyFetch(url, reqInit);
    }
    const cleanPinned = String(pinnedIp || '').replace(/^\[|\]$/g, '').trim();
    if (cleanPinned && net.isIP(cleanPinned) !== 0) {
      // Keep validation, TLS verification and Host on the original URL. Only the
      // proxy destination uses the public IP vetted by the outbound guard.
      return await fetchViaProxy(url, reqInit, proxy, {
        pinnedIp: cleanPinned,
        allowInsecureHttp: opts.allowInsecureHttp === true,
        allowPrivateIp: opts.allowPrivateIp === true,
        unresolvedForProxy: Boolean(opts.unresolvedForProxy),
        dnsLookup: opts.dnsLookup,
        tlsOptions: opts.tlsOptions,
        maxResponseBytes: opts.maxResponseBytes,
        connectTimeoutMs: opts.connectTimeoutMs,
        socks5TimeoutMs: opts.socks5TimeoutMs,
      });
    }
    const pf = createConfiguredProxyFetch(opts, proxy);
    return await pf(url, reqInit);
  } catch (err) {
    const safeMsg = redactProxySecrets(err?.message || String(err || 'Proxy request failed'), proxy);
    throw Object.assign(new Error(safeMsg || 'Proxy request failed'), { code: 'proxy_error' });
  }
}

export async function fetchModels(service, draftOrId, opts = {}) {
  try {
    const result = await service.testProfile(draftOrId, { ...opts, readModels: parseModels, maxResponseBytes: MAX_MODELS_BODY_BYTES });
    if (!result.ok) return profileFailure(result, opts);
    return { ok: true, models: result.models, endpoint: result.endpoint };
  } catch (err) {
    const secrets = typeof service?._collectAllSecrets === 'function' ? service._collectAllSecrets(draftOrId?.apiKey) : [];
    const safeErr = redactProfileSecrets(err?.message || String(err || ''), secrets);
    return profileFailure({ code: err?.code || 'network_unreachable', error: safeErr }, opts);
  }
}

function connectionUnchanged(prev, next) {
  return Boolean(
    prev
    && prev.baseUrl === next.baseUrl
    && prev.protocol === next.protocol
    && prev.apiKey === next.apiKey
    && Boolean(prev.useProxy) === Boolean(next.useProxy)
    && Boolean(prev.allowInsecureHttp) === Boolean(next.allowInsecureHttp)
  );
}

export async function validateAndSaveProfile(service, draft, opts = {}) {
  try {
    let candidate = service._prepareProfile(draft);
    if (!candidate.ok) return profileFailure(candidate, opts);
    const shouldSkipProbe = opts.skipProbe === true
      || (opts.requireProbe !== true && connectionUnchanged(candidate.previous, candidate.record));
    if (!shouldSkipProbe) {
      const verified = await service.testProfile({ ...candidate.record, clearApiKey: !candidate.record.apiKey }, opts);
      if (!verified.ok) return profileFailure(verified, opts);
    }
    // Recompute on completion so overlapping probes cannot overwrite a newer store.
    // Reject a candidate that was edited while its outbound request was pending.
    if (service.loadStore() !== candidate.store) {
      const current = service._prepareProfile({ ...draft, id: candidate.record.id });
      if (!current.ok || current.previous !== candidate.previous) {
        return profileFailure({ code: 'config_write_failed' }, opts);
      }
      candidate = { ...current, record: candidate.record };
    }
    const result = service._insertPreparedProfile(candidate, {
      clearStaleOverrides: Boolean(opts.clearStaleOverrides || draft?.clearStaleOverrides),
    });
    return result.ok ? { ...result, ...result.state } : profileFailure(result, opts);
  } catch (err) {
    return profileFailure({ code: writeErrorCode(err) }, opts);
  }
}

function configAccess(service, opts) {
  const file = opts.configPath || path.join(service.configDir, 'config.json');
  return {
    read: opts.getConfig || (() => {
      assertNoSymlink(file);
      return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
    }),
    write: opts.writeConfig || ((value) => {
      assertNoSymlink(file);
      atomicWriteFileExclusiveSync(file, JSON.stringify(value, null, 2) + '\n', 0o600);
    }),
  };
}

function commitProfileChange(service, store, previous, nextCfg, writeConfig) {
  service._persistTransaction(store, nextCfg ? () => writeConfig(nextCfg) : null, { previous });
}

export function commitBindings(service, previous, profiles, bindings, thoughtPatched, opts) {
  const access = configAccess(service, opts);
  const cfg = thoughtPatched ? access.read() : null;
  const mode = bindings.thought.mode === 'llm' ? 'ai' : bindings.thought.mode;
  const hidden = Array.isArray(cfg?.hiddenDockTabs) ? cfg.hiddenDockTabs : String(cfg?.hiddenDockTabs || '').split(',');
  const nextCfg = cfg && cfg.features?.ai !== false && !hidden.includes('ai') && cfg.thoughtTranslate !== mode
    ? { ...cfg, thoughtTranslate: mode } : null;
  commitProfileChange(service, { ...previous, profiles, bindings }, previous, nextCfg, access.write);
}

function deleteUndo(service, token) {
  clearTimeout(service._profileUndo.get(token)?.timer);
  service._profileUndo.delete(token);
}

function rememberUndo(service, snapshot) {
  for (const [token, entry] of service._profileUndo) {
    if (entry.profile.id === snapshot.profile.id) deleteUndo(service, token);
  }
  if (service._profileUndo.size >= MAX_UNDO_ENTRIES) {
    deleteUndo(service, service._profileUndo.keys().next().value);
  }
  const token = crypto.randomUUID();
  const timer = setTimeout(() => deleteUndo(service, token), UNDO_TTL_MS).unref();
  const entry = { ...snapshot, expiresAt: Date.now() + UNDO_TTL_MS, timer };
  service._profileUndo.set(token, entry);
  return token;
}

function saveResult(service, extra) {
  const state = service.getSanitizedState();
  return { ok: true, ...extra, profiles: state.profiles, bindings: state.bindings, state };
}

function rankProfiles(a, b) {
  return b.lastUsedAt - a.lastUsedAt || b.updatedAt - a.updatedAt;
}

export function changeProfileAvailability(service, profileId, operation, opts = {}) {
  try {
    const id = cleanProfileInput(profileId);
    const previous = service.loadStore();
    const profile = previous.profiles.find((item) => item.id === id);
    if (!profile) return profileFailure({ code: 'profile_not_found' }, opts);
    if (operation === 'enable') {
      service._persist({ ...previous, profiles: previous.profiles.map((item) =>
        item === profile ? { ...item, enabled: true } : item) });
      return saveResult(service, { enabledId: id });
    }

    let profiles = operation === 'delete'
      ? previous.profiles.filter((item) => item.id !== id)
      : previous.profiles.map((item) => item === profile ? { ...item, enabled: false } : item);
    const fallback = profiles.filter((item) => item.enabled !== false).sort(rankProfiles)[0];
    const bindings = { ...previous.bindings };
    const rebound = {};
    const degraded = {};
    const undoBindings = {};
    for (const key of BINDINGS) {
      const binding = bindings[key];
      if (binding.profileId !== id) continue;
      undoBindings[key] = binding;
      if (fallback) {
        bindings[key] = { ...binding, profileId: fallback.id, modelOverride: '' };
        rebound[key] = fallback.id;
      } else if (key === 'thought') {
        bindings[key] = { ...binding, profileId: '', modelOverride: '', mode: 'machine' };
        degraded[key] = 'machine';
      } else {
        bindings[key] = { ...binding, profileId: '', modelOverride: '', status: PAUSED_NEEDS_PROFILE };
        degraded[key] = PAUSED_NEEDS_PROFILE;
      }
    }

    if (Object.keys(rebound).length) {
      profiles = profiles.map((item) => item === fallback ? { ...item, lastUsedAt: Date.now() } : item);
    }
    const access = configAccess(service, opts);
    const cfg = access.read();
    const undoConfig = Object.fromEntries(CONFIG_KEYS.map((key) => [key, cfg[key]]));
    const nextCfg = degraded.thought && cfg.thoughtTranslate !== 'machine'
      ? { ...cfg, thoughtTranslate: 'machine' } : null;
    commitProfileChange(service, { ...previous, profiles, bindings }, previous, nextCfg, access.write);
    const undoToken = rememberUndo(service, {
      profile, index: previous.profiles.indexOf(profile), undoBindings, undoConfig,
      committedProfile: profiles.find((item) => item.id === id),
      committedBindings: Object.fromEntries(Object.keys(undoBindings).map((key) => [key, bindings[key]])),
      changedThoughtConfig: Boolean(nextCfg),
    });
    return saveResult(service, {
      [operation === 'delete' ? 'deletedId' : 'disabledId']: id,
      pausedBindings: Object.keys(degraded).filter((key) => key !== 'thought'),
      undoToken, fallbackSummary: { rebound, degraded },
    });
  } catch (err) {
    return profileFailure({ code: writeErrorCode(err) }, opts);
  }
}

export function undoDeleteProfile(service, token, opts = {}) {
  const snapshot = service._profileUndo.get(token);
  if (!snapshot || snapshot.expiresAt <= Date.now()) {
    deleteUndo(service, token);
    return profileFailure({ code: 'undo_expired' }, opts);
  }
  try {
    const previous = service.loadStore();
    const index = previous.profiles.findIndex((item) => item.id === snapshot.profile.id);
    if (previous.profiles[index] !== snapshot.committedProfile
      || Object.entries(snapshot.committedBindings).some(([key, binding]) =>
        JSON.stringify(previous.bindings[key]) !== JSON.stringify(binding))) {
      return profileFailure({ code: 'undo_conflict' }, opts);
    }
    const profiles = [...previous.profiles];
    if (index < 0) profiles.splice(snapshot.index, 0, snapshot.profile);
    else profiles[index] = snapshot.profile;
    const bindings = { ...previous.bindings, ...snapshot.undoBindings };
    const access = configAccess(service, opts);
    const cfg = access.read();
    let nextCfg = null;
    if (snapshot.changedThoughtConfig && cfg.thoughtTranslate === 'machine') {
      nextCfg = { ...cfg };
      const original = snapshot.undoConfig.thoughtTranslate;
      if (original === undefined) delete nextCfg.thoughtTranslate;
      else nextCfg.thoughtTranslate = original;
    }
    commitProfileChange(service, { ...previous, profiles, bindings }, previous, nextCfg, access.write);
    deleteUndo(service, token);
    return saveResult(service, { restoredId: snapshot.profile.id });
  } catch (err) {
    return profileFailure({ code: writeErrorCode(err) }, opts);
  }
}

export function clearAllProfileApiKeys(service, opts = {}) {
  const store = service.loadStore();
  let clearedCount = 0;
  const nextProfiles = store.profiles.map((p) => {
    if (p.apiKey) clearedCount += 1;
    return { ...p, apiKey: '' };
  });
  const nextBindings = {
    thought: { ...store.bindings.thought },
    suggester: { ...store.bindings.suggester },
    promptEnhancer: { ...store.bindings.promptEnhancer },
  };
  const pausedBindings = [];
  if (opts?.pauseBindings !== false) {
    if (nextBindings.thought.mode === 'llm') {
      nextBindings.thought = { ...nextBindings.thought, mode: 'machine', profileId: '', modelOverride: '' };
      pausedBindings.push('thought');
    }
    for (const key of ['suggester', 'promptEnhancer']) {
      if (nextBindings[key].enabled || nextBindings[key].profileId) {
        nextBindings[key] = { enabled: false, profileId: '', modelOverride: '', status: PAUSED_NEEDS_PROFILE };
        pausedBindings.push(key);
      }
    }
  }
  const nextStore = { ...store, version: 1, profiles: nextProfiles, bindings: nextBindings };
  if (typeof opts?.getConfig === 'function' && typeof opts?.writeConfig === 'function') {
    const cfg = opts.getConfig();
    const nextCfg = cfg && cfg.thoughtTranslate === 'ai' ? { ...cfg, thoughtTranslate: 'machine' } : null;
    commitProfileChange(service, nextStore, store, nextCfg, opts.writeConfig);
  } else {
    service._persist(nextStore);
  }
  service._profileUndo.clear();
  return { ok: true, clearedCount, pausedBindings, state: service.getSanitizedState() };
}
