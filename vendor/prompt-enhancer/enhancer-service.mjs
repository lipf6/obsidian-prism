// Obsidian Prism — Ch23 Prompt Enhancer Service (0 deps, llm-profiles.json + SSRF-hardened outbound + SSE stream)
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createLlmProfilesService, validateOutboundProfileUrl } from '../../src/daemon/llm-profiles-service.mjs';
import { cleanProfileInput, parseModels, requestModelsViaProxy, resolveConfiguredProxy, resolveConfiguredProxyMode } from '../../src/daemon/llm-profiles-ops.mjs';
import { assertNoSymlink, atomicWriteFileExclusiveSync, BLOCKED_AI_PORTS, isBlockedSsrfHost, isClashFakeIp, isExplicitLoopbackHost, isLanModelEndpoint, isPrivateOrReservedIp, verifyOutboundUrlSafety } from '../../src/security/net-guard.mjs';
import { createProxyFetch } from '../../sidecars/daemon/proxy-fetch.mjs';
import {
  PROMPT_ENHANCER_ACTIONS,
  DEFAULT_PROMPT_ENHANCER_CONFIG,
  MAX_PROMPT_CHARS,
  MAX_ENHANCED_CHARS,
  MAX_RESPONSE_BYTES,
  ISSUE_MAP,
  isReasoningModel,
  clampMs,
  mkErr,
  fileRev,
  fmtFail,
  inferProto,
  normUrl,
  originOf,
  isMaskedKey,
  redactAll,
  classifyEnhancementTask,
  buildEnhancementSystemPrompt,
  sanitizeEnhancerTurns,
  sanitizePromptEnhancerConfig,
  extractAssistantResult,
  cleanEnhancedOutput,
  restoreMissingUrls,
  preservesProtectedTokens,
  detectOutputIssue,
  buildModelsReq,
  buildChatReq,
  adaptBody,
  recordRejectedParams,
  pinnedDirectReq,
  readBoundedText,
} from './enhancer-helpers.mjs';
import {
  DEFAULT_PRESET_ID,
  PROMPT_ENHANCER_PRESETS,
  getPresetSpec,
  normalizePresetId,
} from './enhancer-presets.mjs';
import {
  buildStreamChatReq,
  classifyStreamError,
  isRemoteInsecureHttpWithCredentials,
  streamEnhancementRequest,
} from './enhancer-stream.mjs';

export {
  PROMPT_ENHANCER_ACTIONS,
  DEFAULT_PROMPT_ENHANCER_CONFIG,
  MAX_PROMPT_CHARS,
  MAX_ENHANCED_CHARS,
  MAX_RESPONSE_BYTES,
  isReasoningModel,
  buildNoThinkingParams,
  classifyEnhancementTask,
  buildEnhancementSystemPrompt,
  compactContextText,
  sanitizeEnhancerTurns,
  sanitizePromptEnhancerConfig,
  extractAssistantResult,
  stripPromptAsterisks,
  cleanEnhancedOutput,
  extractUrls,
  restoreMissingUrls,
  extractProtectedTokens,
  preservesProtectedTokens,
  detectOutputIssue,
} from './enhancer-helpers.mjs';
export { DEFAULT_PRESET_ID, PROMPT_ENHANCER_PRESETS, getPresetSpec, normalizePresetId } from './enhancer-presets.mjs';

export class PromptEnhancerService {
  constructor(o = {}) {
    const exp = o.configDir ? path.resolve(o.configDir) : o.configFile ? path.dirname(path.resolve(o.configFile)) : '';
    this.configDir = exp || o.llmProfilesService?.configDir || path.join(os.homedir(), '.gemini', 'config', 'plugins', 'obsidian-prism');
    this.legacyConfigDir = o.legacyConfigDir ? path.resolve(o.legacyConfigDir) : exp || path.join(os.homedir(), '.gemini', 'config');
    this.configFile = o.configFile ? path.resolve(o.configFile) : path.join(this.configDir, 'obsidian-prism-prompt-enhancer.json');
    this._fetchImpl = typeof o.fetchImpl === 'function' ? o.fetchImpl : null;
    this._requestImpl = typeof o.requestImpl === 'function' ? o.requestImpl : null;
    this._streamTransport = typeof o.streamTransport === 'function' ? o.streamTransport : null;
    this._dnsLookup = typeof o.dnsLookup === 'function' ? o.dnsLookup : null;
    this._networkInterfacesFn = typeof o.networkInterfacesFn === 'function' ? o.networkInterfacesFn : null;
    this._env = o.env || null;
    this._platform = o.platform || null;
    this._execFileAsyncFn = typeof o.execFileAsyncFn === 'function' ? o.execFileAsyncFn : null;
    this._proxyResolver = o.proxyResolver || null;
    this._proxyFetch = typeof o.proxyFetch === 'function' ? o.proxyFetch : null;
    this._getEnabled = typeof o.getEnabled === 'function' ? o.getEnabled : null;
    this._requestTimeoutMs = o.requestTimeoutMs !== undefined ? clampMs(o.requestTimeoutMs) : null;
    this._logger = typeof o.logger === 'function' ? o.logger : null;
    this._llmProfilesService = o.llmProfilesService || createLlmProfilesService({
      ...(exp && { configDir: exp }), ...(o.legacyConfigDir && { legacyConfigDir: o.legacyConfigDir }),
      ...(this._fetchImpl && { fetchImpl: this._fetchImpl }), ...(this._dnsLookup && { dnsLookup: this._dnsLookup }), ...(this._logger && { logger: this._logger }),
    });
    this._config = null;
    this._configRev = undefined;
    this._activeControllers = new Map();
    this._inflight = this._activeControllers;
    this._cancelledRequestIds = new Set();
    this._seq = 0;
  }

  _secrets(extra = []) {
    const list = (this._llmProfilesService?.loadStore?.()?.profiles || []).map((p) => p?.apiKey).filter(Boolean);
    for (const s of Array.isArray(extra) ? extra : [extra]) if (s) list.push(s);
    return list;
  }
  _log(tag, msg, extra = [], pxy = null) { if (this._logger) try { this._logger(`[prompt-enhancer] ${tag}: ${redactAll(msg, this._secrets(extra), pxy)}`); } catch {} }
  loadConfig() {
    const rev = fileRev(this.configFile);
    if (this._config && rev === this._configRev) return { ...this._config };
    try { if (rev !== null) { this._config = sanitizePromptEnhancerConfig(JSON.parse(fs.readFileSync(assertNoSymlink(this.configFile), 'utf8').replace(/^\uFEFF/, ''))); this._configRev = rev; return { ...this._config }; } }
    catch (e) { this._log('config-load', e?.message || String(e)); }
    this._config = sanitizePromptEnhancerConfig(DEFAULT_PROMPT_ENHANCER_CONFIG); this._configRev = null;
    return { ...this._config };
  }
  getConfigSync() { return this.loadConfig(); }
  saveConfig(patch = {}) {
    const next = sanitizePromptEnhancerConfig({ ...this.loadConfig(), ...(patch && typeof patch === 'object' && !Array.isArray(patch) ? patch : {}) });
    assertNoSymlink(this.configFile);
    atomicWriteFileExclusiveSync(this.configFile, JSON.stringify(next, null, 2) + '\n', 0o600);
    this._config = next; this._configRev = fileRev(this.configFile);
    return { ok: true, config: { ...next }, ...next };
  }
  reloadConfig() { this._config = null; this._configRev = undefined; this._llmProfilesService?.reload?.(); return this.loadConfig(); }
  _isEnabled(store, payload = {}) { const f = this._getEnabled?.(); return f === false ? false : f === true || Boolean(store?.bindings?.promptEnhancer?.enabled) || payload?.enabled === true; }

  _resolveBackend(payload = {}) {
    const store = this._llmProfilesService.loadStore(), cfg = this.loadConfig();
    const binding = store?.bindings?.promptEnhancer || { enabled: false, profileId: '', modelOverride: '' };
    const profiles = Array.isArray(store?.profiles) ? store.profiles : [], secrets = profiles.map((p) => p?.apiKey).filter(Boolean);
    const reqPid = cleanProfileInput(payload?.profileId || cfg.profileId || binding.profileId || '');
    const profile = reqPid ? profiles.find((p) => p && p.id === reqPid && p.enabled !== false) || null : null;
    const hasDraft = typeof payload?.baseUrl === 'string' && cleanProfileInput(payload.baseUrl) !== '';
    const fail = (code, error, ex) => ({ ok: false, ready: false, code, reason: code, error, store, cfg, binding, secrets, profile: null, profileId: '', profileName: '', protocol: 'openai-compat', model: '', ...ex });
    if (!profile && !hasDraft) return fail('provider_profile_not_found', 'provider_profile_not_found');

    let baseUrl = profile?.baseUrl || '', apiKey = profile?.apiKey || '';
    if (hasDraft) {
      const cur = reqPid ? profiles.find((p) => p && p.id === reqPid) || null : null;
      if (cur?.apiKey && payload.clearApiKey !== true && isMaskedKey(payload.apiKey, cur.apiKey)) {
        const a = originOf(cur.baseUrl), b = originOf(payload.baseUrl);
        if (a ? (!b || b !== a) : true) return fail('ai_reenter_key_for_new_url', 'Re-enter API key when changing endpoint URL', { profile: cur, profileId: cur.id, profileName: cur.name, protocol: inferProto(payload?.protocol ?? cur.protocol, payload.baseUrl) });
      }
      baseUrl = cleanProfileInput(payload.baseUrl);
      apiKey = payload.clearApiKey === true ? '' : !isMaskedKey(payload.apiKey, cur?.apiKey) ? cleanProfileInput(payload.apiKey) : (cur?.apiKey || '');
    } else if (payload?.apiKey !== undefined && !isMaskedKey(payload.apiKey, profile?.apiKey)) apiKey = cleanProfileInput(payload.apiKey);

    const protocol = inferProto(payload?.protocol ?? profile?.protocol, baseUrl);
    const model = cleanProfileInput(payload?.model || cfg.model || binding.modelOverride || profile?.defaultModel || '');
    const code = baseUrl ? (model ? '' : 'missing_model') : 'invalid_url';
    return {
      ok: Boolean(baseUrl), ready: Boolean(baseUrl && model), code, reason: code, error: code === 'invalid_url' ? 'Base URL is required' : code,
      store, cfg, binding, secrets: apiKey ? [...new Set([...secrets, apiKey])] : secrets,
      profile: { id: profile?.id || reqPid || 'draft', name: profile?.name || 'Draft', protocol, baseUrl, apiKey, defaultModel: profile?.defaultModel || '', timeoutMs: clampMs(payload?.timeoutMs ?? profile?.timeoutMs), useProxy: typeof payload?.useProxy === 'boolean' ? payload.useProxy : profile ? profile.useProxy !== false : true, allowInsecureHttp: typeof payload?.allowInsecureHttp === 'boolean' ? payload.allowInsecureHttp : Boolean(profile?.allowInsecureHttp) },
      profileId: profile?.id || '', profileName: profile?.name || '', protocol, model,
    };
  }

  getPublicState() {
    const store = this._llmProfilesService.loadStore(), san = this._llmProfilesService.getSanitizedState(), cfg = this.loadConfig(), b = this._resolveBackend();
    return { ok: true, enabled: this._isEnabled(store), config: { ...cfg }, binding: { ...(store?.bindings?.promptEnhancer || { enabled: false, profileId: '', modelOverride: '' }) }, profiles: san.profiles, backend: { ready: b.ready, profileId: b.profileId, profileName: b.profileName, protocol: b.protocol, model: b.model, ...(b.ready ? {} : { code: b.code }) } };
  }

  async _prepareOutboundTarget(targetUrl, profile, opts = {}) {
    const secrets = opts.secrets || this._secrets(profile?.apiKey), allowHttp = Boolean(profile?.allowInsecureHttp);
    const blk = (code, error, ex) => ({ ok: false, blocked: true, code, error, latencyMs: 0, ...ex });
    const blkErr = (e, pxy = null, netFb = false) => {
      const safe = redactAll(e?.message || String(e), secrets, pxy);
      const code = e?.reason === 'http_requires_opt_in' ? 'invalid_url' : /blocked|SSRF|private|reserved|port|protocol|credentials/i.test(safe) ? 'ssrf_blocked' : netFb ? 'network_unreachable' : 'invalid_url';
      return blk(code, safe, e?.reason && { reason: e.reason });
    };
    let cleanUrl, host;
    try {
      const u = new URL(normUrl(targetUrl));
      host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
      if (BLOCKED_AI_PORTS.has(u.port ? Number(u.port) : u.protocol === 'https:' ? 443 : 80) || isBlockedSsrfHost(host)) throw new Error('Blocked endpoint (SSRF protection)');
      await validateOutboundProfileUrl(u.toString(), { skipDnsLookup: true, allowInsecureHttp: allowHttp });
      await verifyOutboundUrlSafety(u.toString(), { skipDnsLookup: true, allowPrivateIp: isLanModelEndpoint(u, allowHttp) });
      cleanUrl = u.toString();
    } catch (e) { return blkErr(e); }

    const customFetch = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : this._fetchImpl;
    const customReq = typeof opts.requestImpl === 'function' ? opts.requestImpl : this._requestImpl;
    const customTransport = typeof opts.transport === 'function' ? opts.transport : null;
    const timeoutMs = clampMs(opts.timeoutMs ?? this._requestTimeoutMs ?? profile?.timeoutMs);
    const maxBytes = Number(opts.maxResponseBytes) > 0 ? Number(opts.maxResponseBytes) : MAX_RESPONSE_BYTES;
    const dnsLookup = opts.dnsLookup || this._dnsLookup || undefined;
    const pOpts = {
      configDir: this.configDir,
      legacyConfigDir: this.legacyConfigDir,
      proxyResolver: this._proxyResolver || undefined,
      proxyFetch: this._proxyFetch || undefined,
      dnsLookup,
      signal: opts.signal,
      env: opts.env ?? this._env ?? undefined,
      platform: opts.platform ?? this._platform ?? undefined,
      execFileAsyncFn: opts.execFileAsyncFn ?? this._execFileAsyncFn ?? undefined,
      tlsOptions: opts.tlsOptions,
      maxResponseBytes: maxBytes,
    };
    const useProxy = profile?.useProxy !== false && !isLanModelEndpoint(cleanUrl, allowHttp);
    const proxy = !customFetch && !customReq && !customTransport && useProxy ? await resolveConfiguredProxy(cleanUrl, pOpts) : null;
    const effectiveProxyMode = !useProxy ? 'direct' : await resolveConfiguredProxyMode(pOpts);
    const opaque = !customFetch && !customReq && !customTransport && useProxy && this._proxyFetch && typeof this._proxyFetch.resolveProxyForUrl !== 'function';
    if ((proxy || opaque) && (isExplicitLoopbackHost(host) || (net.isIP(host) && isPrivateOrReservedIp(host)))) {
      this._log('outbound-blocked', 'Blocked proxy target (SSRF protection)', secrets, proxy);
      return blk('ssrf_blocked', 'Blocked proxy target (SSRF protection)');
    }
    const skipDns = Boolean(opts.skipDnsLookup || (customTransport && !dnsLookup));
    let safety;
    try {
      safety = await validateOutboundProfileUrl(cleanUrl, {
        dnsLookup,
        skipDnsLookup: skipDns,
        allowUnresolvedForProxy: Boolean(opts.allowUnresolvedForProxy || proxy),
        proxyMode: effectiveProxyMode,
        networkInterfacesFn: opts.networkInterfacesFn || this._networkInterfacesFn || undefined,
        platform: opts.platform ?? this._platform ?? undefined,
        allowInsecureHttp: allowHttp,
      });
    } catch (e) {
      const out = blkErr(e, proxy, true);
      this._log('outbound-blocked', out.error, secrets, proxy);
      return out;
    }

    const addrs = (Array.isArray(safety?.resolvedAddresses) ? safety.resolvedAddresses : []).map((a) => String(a || '').trim().replace(/^\[|\]$/g, '')).filter(Boolean);
    const ip = (proxy ? addrs.filter((a) => !isClashFakeIp(a)) : addrs)[0] || '', fam = net.isIP(ip);
    if (!customFetch && !customTransport && !opaque && !opts.allowUnresolvedForProxy && !proxy && fam !== 4 && fam !== 6 && !skipDns) {
      this._log('outbound-blocked', 'Blocked outbound request: no validated IP for DNS pinning', secrets);
      return blk('ssrf_blocked', 'Blocked outbound request: no validated IP for DNS pinning');
    }
    return { ok: true, cleanUrl, host, proxy, opaque, ip, fam, safety, pOpts, secrets, allowHttp, timeoutMs, maxBytes, customFetch, customReq, skipDnsLookup: skipDns };
  }

  async _sendOutbound(targetUrl, init, profile, opts = {}) {
    const timeoutMs = clampMs(opts.timeoutMs ?? this._requestTimeoutMs ?? profile?.timeoutMs);
    const ctl = new AbortController(), ext = opts.signal || init?.signal || null;
    const onExt = () => ctl.abort(ext?.reason || mkErr('Request aborted', { name: 'AbortError' }));
    if (ext) { if (ext.aborted) onExt(); else ext.addEventListener('abort', onExt, { once: true }); }
    const timer = setTimeout(() => ctl.abort(mkErr(`Request timed out after ${timeoutMs}ms`, { name: 'TimeoutError' })), timeoutMs);
    timer.unref?.();

    const t0 = performance.now();
    let prep = null;
    try {
      prep = await this._prepareOutboundTarget(targetUrl, profile, { ...opts, timeoutMs, signal: ctl.signal });
      if (!prep.ok) return prep;
      const { cleanUrl, proxy, opaque, ip, fam, pOpts, secrets, allowHttp, maxBytes, customFetch, customReq } = prep;
      const reqInit = { ...init, redirect: 'error', signal: ctl.signal };
      const res = customFetch ? await customFetch(cleanUrl, reqInit)
        : proxy ? (await requestModelsViaProxy(cleanUrl, reqInit, ip, { ...pOpts, proxy, allowInsecureHttp: allowHttp, allowPrivateIp: false }) || await createProxyFetch({ env: {}, config: { proxyMode: 'custom', customProxyUrl: proxy.href || `${proxy.protocol}//${proxy.hostname}:${proxy.port}/` }, dnsLookup: pOpts.dnsLookup, tlsOptions: opts.tlsOptions, maxResponseBytes: maxBytes, allowInsecureHttp: allowHttp, allowPrivateIp: false, directFetchFn: () => { throw new Error('Proxy unavailable'); } })(cleanUrl, reqInit))
        : opaque ? await this._proxyFetch(cleanUrl, reqInit)
        : await pinnedDirectReq(cleanUrl, reqInit, ip, fam, { timeoutMs, signal: ctl.signal, requestImpl: customReq, maxResponseBytes: maxBytes });

      const latencyMs = Math.max(0, Math.round(performance.now() - t0));
      if (res.status >= 300 && res.status < 400) {
        try { await res.body?.cancel?.(); } catch {}
        const msg = `Blocked redirect response (HTTP ${res.status})`;
        this._log('outbound-redirect', msg, secrets, proxy);
        return { ok: false, blocked: true, code: 'ssrf_blocked', error: msg, status: res.status, latencyMs };
      }
      const text = await readBoundedText(res, res.ok ? maxBytes : Math.min(maxBytes, 16384));
      if (!res.ok) {
        const snip = redactAll(text, secrets, proxy).slice(0, 512).trim(), safe = snip ? `HTTP ${res.status}: ${snip}` : `HTTP ${res.status}`;
        this._log('outbound-http', safe, secrets, proxy);
        return { ok: false, status: res.status, latencyMs, rawText: text, error: safe };
      }
      return { ok: true, status: res.status, latencyMs, text, endpoint: redactAll(cleanUrl, secrets, proxy) };
    } catch (e) {
      const secrets = prep?.secrets || opts.secrets || this._secrets(profile?.apiKey), proxy = prep?.proxy || null;
      const latencyMs = Math.max(0, Math.round(performance.now() - t0)), raw = e?.message || String(e || 'Request failed');
      const safe = redactAll(e?.cause?.message ? `${raw} (${e.cause.message})` : raw, secrets, proxy);
      if (ext?.aborted && e?.name !== 'TimeoutError') return { ok: false, cancelled: true, reason: 'cancelled', latencyMs, error: 'cancelled' };
      if (e?.name === 'TimeoutError' || /timed out/i.test(safe)) return { ok: false, code: 'timeout', reason: 'timeout', latencyMs, error: safe };
      if (/redirect/i.test(safe)) return { ok: false, blocked: true, code: 'ssrf_blocked', error: safe, latencyMs };
      if (e?.code === 'response_too_large') return { ok: false, code: 'response_too_large', reason: 'response-too-large', latencyMs, error: safe };
      this._log('outbound-error', safe, secrets, proxy);
      return { ok: false, code: e?.code === 'proxy_error' ? 'proxy_error' : 'network_unreachable', latencyMs, error: safe };
    } finally { clearTimeout(timer); if (ext) try { ext.removeEventListener('abort', onExt); } catch {} }
  }

  async _sendChat(params, profile, opts = {}) {
    const req = buildChatReq(params), extraKeys = params.extraBody && typeof params.extraBody === 'object' ? Object.keys(params.extraBody) : [];
    let res = await this._sendOutbound(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(req.body) }, profile, opts);
    if (!res.ok && (res.status === 400 || res.status === 422)) {
      const errText = res.rawText || res.error || '';
      const adapted = adaptBody(req.body, req.protocol, errText, extraKeys);
      if (adapted) {
        res = await this._sendOutbound(req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(adapted) }, profile, opts);
        if (res.ok) recordRejectedParams(params.baseUrl, params.model, req.body, adapted, errText);
      }
    }
    return { res, protocol: req.protocol };
  }

  async _probeModels(r) {
    const probe = buildModelsReq(r.profile);
    let res = await this._sendOutbound(probe.url, { method: 'GET', headers: probe.headers }, r.profile, { secrets: r.secrets, timeoutMs: r.profile.timeoutMs });
    if (res.status === 404 && probe.protocol === 'openai-compat' && !/\/models$/i.test(r.profile.baseUrl)) {
      let bare = false;
      const b = normUrl(r.profile.baseUrl);
      try { bare = new URL(b).pathname.replace(/\/+$/, '') === ''; } catch {}
      if (bare) {
        const fbRes = await this._sendOutbound(`${b}/v1/models`, { method: 'GET', headers: probe.headers }, r.profile, { secrets: r.secrets, timeoutMs: r.profile.timeoutMs }).catch(() => null);
        if (fbRes?.ok) res = fbRes;
      }
    }
    return { probe, res };
  }

  async fetchModels(payload = {}) {
    const r = this._resolveBackend(payload);
    if (!r.ok) return { ok: false, code: r.code, reason: r.reason, error: r.error };
    const { probe, res } = await this._probeModels(r);
    if (!res.ok) return fmtFail(res);
    try {
      const models = (await parseModels({ text: async () => res.text }, r.secrets)).filter((m) => !r.secrets.some((s) => s && m.includes(s)));
      return { ok: true, models, count: models.length, endpoint: res.endpoint, protocol: probe.protocol, latencyMs: res.latencyMs };
    } catch (e) { return { ok: false, code: e?.code === 'invalid_response' ? 'invalid_response' : 'network_unreachable', status: res.status, latencyMs: res.latencyMs, error: redactAll(e?.message || String(e), r.secrets) }; }
  }

  async testConnection(payload = {}) {
    const r = this._resolveBackend(payload);
    if (!r.profile || r.code === 'ai_reenter_key_for_new_url' || r.code === 'invalid_url') return { ok: false, code: r.code, reason: r.reason, error: r.error, latencyMs: 0 };
    if (!r.model) { const { probe, res } = await this._probeModels(r); return res.ok ? { ok: true, status: res.status, latencyMs: res.latencyMs, protocol: probe.protocol, endpoint: res.endpoint } : fmtFail(res); }
    const { res, protocol } = await this._sendChat({ baseUrl: r.profile.baseUrl, apiKey: r.profile.apiKey, protocol: r.protocol, model: r.model, messages: [{ role: 'user', content: 'Reply with OK.' }], temperature: 0.2, maxTokens: isReasoningModel(r.model) ? 512 : 64 }, r.profile, { secrets: r.secrets, timeoutMs: r.profile.timeoutMs });
    if (!res.ok) return fmtFail(res, { model: r.model });
    let parsed;
    try { parsed = JSON.parse(res.text); } catch { return { ok: false, code: 'invalid_response', status: res.status, latencyMs: res.latencyMs, model: r.model, error: 'Invalid JSON response' }; }
    const ex = extractAssistantResult(parsed, protocol);
    if (ex.truncated && !ex.text.trim()) return { ok: false, reason: 'truncated', error: 'prompt_enhancement_truncated', status: res.status, latencyMs: res.latencyMs, model: r.model };
    const reply = redactAll(cleanEnhancedOutput(ex.text), r.secrets, null).slice(0, 80);
    return reply ? { ok: true, status: res.status, latencyMs: res.latencyMs, protocol, model: r.model, profileId: r.profileId, reply } : { ok: false, code: 'empty_reply', status: res.status, latencyMs: res.latencyMs, model: r.model, error: 'Model returned empty reply' };
  }

  cancel(requestId = '') {
    const id = String((typeof requestId === 'object' && requestId !== null ? requestId.requestId : requestId) || '').trim();
    if (!id) {
      let count = 0;
      for (const [key, ctl] of this._activeControllers.entries()) {
        this._cancelledRequestIds.add(key);
        try { ctl.abort(mkErr('Request cancelled', { name: 'AbortError' })); count += 1; } catch {}
      }
      this._activeControllers.clear();
      return { ok: true, cancelled: true, count };
    }
    this._cancelledRequestIds.delete(id);
    const ctl = this._activeControllers.get(id);
    if (!ctl) return { ok: true, cancelled: false };
    this._cancelledRequestIds.add(id);
    this._activeControllers.delete(id);
    try { ctl.abort(mkErr('Request cancelled', { name: 'AbortError' })); } catch {}
    return { ok: true, cancelled: true };
  }
  cancelRequest(id = '') { return this.cancel(id); }

  _finalizeEnhancedOutput(rawText, original, r, meta) {
    const { taskType, preset, reqId, protocol, latencyMs, streamed, finishReason = '', streamTruncated = false, hasRecentContext = false, maxExpansionRatio } = meta;
    const fail = (reason, error, ex = {}) => ({ ok: false, errorCode: 'provider_error', reason, error, latencyMs, requestId: reqId, ...ex });
    let enhanced = cleanEnhancedOutput(rawText);
    if (!streamTruncated && enhanced.length > MAX_ENHANCED_CHARS) {
      return fail('truncated', 'prompt_enhancement_truncated');
    }
    enhanced = restoreMissingUrls(original, enhanced);
    if (!streamTruncated && enhanced.length > MAX_ENHANCED_CHARS) {
      return fail('truncated', 'prompt_enhancement_truncated');
    }
    if (streamTruncated && enhanced.length > MAX_ENHANCED_CHARS) {
      enhanced = enhanced.slice(0, MAX_ENHANCED_CHARS);
    }
    enhanced = redactAll(enhanced, r.secrets, null);
    const contentIssue = detectOutputIssue(original, enhanced, { truncated: false, blocked: false, preset, maxExpansionRatio, hasRecentContext: Boolean(hasRecentContext) });
    if (contentIssue && ISSUE_MAP[contentIssue] && (!streamTruncated || contentIssue !== 'truncated')) {
      return fail(ISSUE_MAP[contentIssue][0], ISSUE_MAP[contentIssue][1]);
    }
    const SOFT_WARNINGS = new Set(['has-placeholder', 'over-expanded', 'missing-tokens', 'language-mismatch']);
    const warnings = [];
    if (streamTruncated) warnings.push('truncated');
    if (SOFT_WARNINGS.has(contentIssue) && !warnings.includes(contentIssue)) warnings.push(contentIssue);
    const warning = streamTruncated ? 'truncated' : (warnings[0] || '');
    const tokensPreserved = contentIssue !== 'missing-tokens' && preservesProtectedTokens(original, enhanced);
    return {
      ok: true,
      requestId: reqId,
      preset,
      enhanced,
      original,
      taskType,
      streamed: Boolean(streamed),
      ...(streamTruncated ? { truncated: true } : {}),
      durationMs: latencyMs,
      latencyMs,
      model: r.model,
      protocol,
      profileId: r.profileId,
      profileName: r.profileName,
      tokensPreserved,
      ...(warning && { warning, warnings }),
      ...(finishReason && { finishReason }),
    };
  }

  async enhance(payload = {}, hooks = {}) {
    const store = this._llmProfilesService.loadStore();
    if (!this._isEnabled(store, payload)) return { ok: false, errorCode: 'provider_error', reason: 'disabled', error: 'prompt_enhancer_disabled' };
    const raw = payload?.prompt ?? payload?.text ?? payload?.input ?? '', original = typeof raw === 'string' ? raw : String(raw ?? '');
    if (!original.trim()) return { ok: false, errorCode: 'empty_prompt', reason: 'empty-prompt', error: 'prompt_empty' };
    if (original.length > MAX_PROMPT_CHARS) return { ok: false, errorCode: 'prompt_too_long', reason: 'input-too-long', error: 'prompt_too_long', maxChars: MAX_PROMPT_CHARS, actualChars: original.length };
    const r = this._resolveBackend(payload);
    if (!r.ready) return { ok: false, errorCode: 'no_profile', code: r.code, reason: r.reason, error: r.error };

    const incCtx = typeof payload?.includeRecentContext === 'boolean' ? payload.includeRecentContext : Boolean(r.cfg.includeRecentContext);
    const rawCtxCnt = payload?.recentContextCount !== undefined && payload?.recentContextCount !== null && payload?.recentContextCount !== '' ? Number(payload.recentContextCount) : Number(r.cfg.recentContextCount);
    const ctxCnt = Number.isFinite(rawCtxCnt) ? Math.max(1, Math.min(5, Math.round(rawCtxCnt))) : 3;
    const rawTurns = payload?.turns ?? payload?.recentContext ?? payload?.contextTurns;
    const turns = incCtx && Array.isArray(rawTurns) && rawTurns.length ? sanitizeEnhancerTurns(rawTurns, { secretKeys: r.secrets, maxTurns: ctxCnt * 2 }) : [];
    const rawChanged = incCtx
      ? (Array.isArray(payload?.changedFiles)
        ? payload.changedFiles.filter((x) => typeof x === 'string').join(', ')
        : typeof payload?.changedFiles === 'string'
          ? payload.changedFiles
          : '')
      : '';
    const cleanChangedFiles = incCtx && rawChanged
      ? redactAll(
          rawChanged.replace(/\r\n?/g, '\n').replace(/<\/?(?:raw_prompt|recent_context|changed_files|conversation_transcript|workspace_context|current_draft)\b[^>]*>/gi, ''),
          r.secrets,
          null
        ).trim().slice(0, 480)
      : '';
    const hasRecentContext = Boolean(turns.length || cleanChangedFiles);
    const preset = normalizePresetId(payload?.preset ?? r.cfg.defaultPreset, DEFAULT_PRESET_ID);
    const presetSpec = getPresetSpec(preset);
    const taskType = classifyEnhancementTask(original);
    const systemPrompt = buildEnhancementSystemPrompt(preset, {
      preset,
      lang: payload?.lang,
      languageHint: payload?.lang,
      includeRecentContext: hasRecentContext,
      hasRecentContext,
      draftLength: original.length,
    });
    const safeOutboundPrompt = redactAll(original, r.secrets, null);
    const msgParts = [];
    if (turns.length) msgParts.push(`<recent_context>\n${turns.map((t) => `[${t.role}]\n${t.text}`).join('\n\n')}\n</recent_context>`);
    if (cleanChangedFiles) msgParts.push(`<changed_files>\n${cleanChangedFiles}\n</changed_files>`);
    msgParts.push(`<raw_prompt>\n${safeOutboundPrompt}\n</raw_prompt>`);
    const userMessage = msgParts.join('\n\n');

    const reqId = String(payload?.requestId || `enh_${Date.now()}_${++this._seq}`).trim();
    this._cancelledRequestIds.delete(reqId);
    this._activeControllers.get(reqId)?.abort?.(mkErr('Replaced', { name: 'AbortError' }));
    const ctl = new AbortController();
    this._activeControllers.set(reqId, ctl);
    const ext = payload?.signal || null, onExt = () => ctl.abort(ext?.reason || mkErr('Request cancelled', { name: 'AbortError' }));
    if (ext) { if (ext.aborted) onExt(); else ext.addEventListener('abort', onExt, { once: true }); }

    try {
      const maxTokens = isReasoningModel(r.model) ? Math.min(8192, Math.max(2048, Math.ceil(original.length * 2))) : Math.min(4096, Math.max(1536, Math.ceil(original.length * 1.5)));
      const useStream = payload?.stream === true;

      if (useStream) {
        const transport = typeof hooks?.transport === 'function' ? hooks.transport : this._streamTransport;
        const streamReq = buildStreamChatReq({
          baseUrl: r.profile.baseUrl,
          apiKey: r.profile.apiKey,
          protocol: r.protocol,
          model: r.model,
          systemPrompt,
          messages: [{ role: 'user', content: userMessage }],
          temperature: presetSpec.temperature,
          maxTokens,
          extraBody: payload?.extraBody || null,
        });
        let parsedStreamUrl = null;
        try { parsedStreamUrl = new URL(normUrl(streamReq.url)); } catch {}
        if (parsedStreamUrl) {
          const sHost = parsedStreamUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
          const sPort = parsedStreamUrl.port ? Number(parsedStreamUrl.port) : parsedStreamUrl.protocol === 'https:' ? 443 : 80;
          if (!BLOCKED_AI_PORTS.has(sPort) && !isBlockedSsrfHost(sHost) && isRemoteInsecureHttpWithCredentials(parsedStreamUrl, r.profile?.apiKey, streamReq.headers, Boolean(r.profile?.allowInsecureHttp))) {
            return {
              ok: false,
              blocked: true,
              errorCode: 'insecure_http_blocked',
              code: 'insecure_http_blocked',
              reason: 'insecure_http_blocked',
              error: 'Refused to send credentials over remote non-loopback HTTP',
              requestId: reqId,
              latencyMs: 0,
            };
          }
        }
        const prep = await this._prepareOutboundTarget(streamReq.url, r.profile, {
          secrets: r.secrets,
          signal: ctl.signal,
          timeoutMs: r.profile.timeoutMs,
          transport,
        });
        if (!prep.ok) {
          const cls = classifyStreamError({ status: prep.status, error: prep.error, reason: prep.reason, secrets: r.secrets });
          return { ...prep, errorCode: prep.errorCode || cls.errorCode, requestId: reqId };
        }
        const extraKeys = payload?.extraBody && typeof payload.extraBody === 'object' ? Object.keys(payload.extraBody) : [];
        let emittedChunks = false;
        const runStream = (bodyObj) => streamEnhancementRequest({
          url: prep.cleanUrl,
          init: { method: 'POST', headers: streamReq.headers, body: JSON.stringify(bodyObj) },
          protocol: streamReq.protocol,
          profile: r.profile,
          proxyInfo: prep.proxy,
          pinnedIp: prep.ip,
          allowTunFakeIp: Boolean(prep.safety?.tunFakeIp),
          validateUrlFn: (u, o) => validateOutboundProfileUrl(u, o),
          signal: ctl.signal,
          firstByteTimeoutMs: clampMs(payload?.firstByteTimeoutMs ?? prep.timeoutMs, prep.timeoutMs),
          totalTimeoutMs: clampMs(payload?.totalTimeoutMs ?? (this._requestTimeoutMs !== null ? this._requestTimeoutMs : (prep.timeoutMs >= 5000 ? Math.max(55000, prep.timeoutMs) : prep.timeoutMs)), prep.timeoutMs),
          maxChars: MAX_ENHANCED_CHARS,
          secrets: r.secrets,
          transport,
          fetchImpl: this._fetchImpl,
          dnsLookup: this._dnsLookup,
          networkInterfacesFn: this._networkInterfacesFn,
          env: this._env,
          platform: this._platform,
          execFileAsyncFn: this._execFileAsyncFn,
          proxyResolver: this._proxyResolver,
          proxyFetch: this._proxyFetch,
          configDir: this.configDir,
          legacyConfigDir: this.legacyConfigDir,
          skipDnsLookup: prep.skipDnsLookup,
          onDelta: (delta, text) => {
            emittedChunks = true;
            if (typeof hooks?.onChunk === 'function') {
              hooks.onChunk({
                requestId: reqId,
                delta: redactAll(delta, r.secrets, null),
                text: redactAll(text, r.secrets, null),
              });
            }
          },
        });
        let sRes = await runStream(streamReq.body);
        if (!sRes.ok && !emittedChunks && (sRes.status === 400 || sRes.status === 422)) {
          const errText = sRes.rawText || sRes.error || '';
          const adapted = adaptBody(streamReq.body, streamReq.protocol, errText, extraKeys);
          if (adapted) {
            sRes = await runStream(adapted);
            if (sRes.ok) recordRejectedParams(r.profile.baseUrl, r.model, streamReq.body, adapted, errText);
          }
        }
        if (sRes.aborted || sRes.cancelled || this._cancelledRequestIds.has(reqId)) {
          return { ok: false, cancelled: true, errorCode: 'cancelled', reason: 'cancelled', error: 'cancelled', requestId: reqId };
        }
        if (!sRes.ok) {
          const safePartial = sRes.partialText !== undefined ? redactAll(sRes.partialText, r.secrets, null) : undefined;
          return {
            ok: false,
            errorCode: sRes.errorCode || 'provider_error',
            reason: sRes.reason || (sRes.errorCode === 'timeout' ? 'timeout' : 'upstream-error'),
            error: sRes.error,
            ...(sRes.incomplete ? { incomplete: true } : {}),
            ...(sRes.finishReason ? { finishReason: sRes.finishReason } : {}),
            ...(safePartial !== undefined ? { partialText: safePartial } : {}),
            ...(sRes.status ? { status: sRes.status } : {}),
            ...(sRes.blocked ? { blocked: true, code: sRes.code } : {}),
            latencyMs: sRes.latencyMs,
            requestId: reqId,
          };
        }
        return this._finalizeEnhancedOutput(sRes.text, original, r, {
          taskType,
          preset,
          reqId,
          protocol: streamReq.protocol,
          latencyMs: sRes.latencyMs,
          streamed: true,
          streamTruncated: Boolean(sRes.truncated),
          hasRecentContext,
          maxExpansionRatio: presetSpec.maxExpansionRatio,
        });
      }

      const { res, protocol } = await this._sendChat({
        baseUrl: r.profile.baseUrl,
        apiKey: r.profile.apiKey,
        protocol: r.protocol,
        model: r.model,
        systemPrompt,
        messages: [{ role: 'user', content: userMessage }],
        temperature: presetSpec.temperature,
        maxTokens,
        extraBody: payload?.extraBody || null,
      }, r.profile, { secrets: r.secrets, signal: ctl.signal, timeoutMs: r.profile.timeoutMs });
      const fail = (reason, error, ex) => ({ ok: false, errorCode: 'provider_error', reason, error, latencyMs: res.latencyMs, requestId: reqId, ...ex });
      if (!res.ok) {
        if (res.cancelled || this._cancelledRequestIds.has(reqId)) {
          return { ok: false, cancelled: true, errorCode: 'cancelled', reason: 'cancelled', error: 'cancelled', requestId: reqId };
        }
        const cls = classifyStreamError({
          status: res.status,
          error: res.error,
          timedOut: res.reason === 'timeout' || res.code === 'timeout',
          reason: res.reason,
          secrets: r.secrets,
        });
        if (res.blocked) return fmtFail(res, { errorCode: cls.errorCode, requestId: reqId });
        if (res.reason === 'timeout') return fail('timeout', res.error, { code: 'timeout', errorCode: 'timeout' });
        return fmtFail(res, { reason: 'upstream-error', errorCode: cls.errorCode, requestId: reqId });
      }
      let parsed;
      try { parsed = JSON.parse(res.text); } catch { return fail('invalid_response', 'Invalid JSON response', { code: 'invalid_response', status: res.status }); }
      const ex = extractAssistantResult(parsed, protocol);
      if (ex.truncated) return fail('truncated', 'prompt_enhancement_truncated', { finishReason: ex.finishReason });
      if (ex.blocked) return fail('safety-blocked', ex.blockReason || 'prompt_enhancement_blocked', { finishReason: ex.finishReason });
      return this._finalizeEnhancedOutput(ex.text, original, r, {
        taskType,
        preset,
        reqId,
        protocol,
        latencyMs: res.latencyMs,
        streamed: false,
        finishReason: ex.finishReason,
        hasRecentContext,
        maxExpansionRatio: presetSpec.maxExpansionRatio,
      });
    } finally {
      if (ext) try { ext.removeEventListener('abort', onExt); } catch {}
      this._cancelledRequestIds.delete(reqId);
      if (this._activeControllers.get(reqId) === ctl) this._activeControllers.delete(reqId);
    }
  }

  async handleAction(action, payload = {}, hooks = {}) {
    if (!PROMPT_ENHANCER_ACTIONS.has(action)) {
      return { ok: false, error: `Unsupported prompt enhancer action: ${String(action || '')}` };
    }
    const map = {
      'get-config': () => this.getPublicState(),
      'save-config': () => (this.saveConfig(payload), this.getPublicState()),
      'fetch-models': () => this.fetchModels(payload),
      'test-connection': () => this.testConnection(payload),
      enhance: () => this.enhance(payload, hooks),
      cancel: () => this.cancel(payload),
    };
    return map[action]();
  }

  dispose() { this.cancel(); this._cancelledRequestIds.clear(); }
}

export function createPromptEnhancerService(options = {}) { return new PromptEnhancerService(options); }
export default createPromptEnhancerService;
