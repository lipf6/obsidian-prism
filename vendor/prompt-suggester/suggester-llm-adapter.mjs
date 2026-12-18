// Obsidian Prism — Channel 11 Prompt Suggester LLM Adapter
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { createLlmProfilesService, validateOutboundProfileUrl } from '../../src/daemon/llm-profiles-service.mjs';
import { cleanProfileInput, maskApiKey, requestModelsViaProxy, resolveConfiguredProxy, resolveConfiguredProxyMode } from '../../src/daemon/llm-profiles-ops.mjs';
import { isClashFakeIp, isExplicitLoopbackHost, isLanModelEndpoint, isPrivateOrReservedIp } from '../../src/security/net-guard.mjs';
import {
  adaptBody, buildChatReq, buildNoThinkingParams, clampMs, extractAssistantResult, fmtFail, inferProto, isMaskedKey,
  isReasoningModel, mkErr, normUrl, pinnedDirectReq, readBoundedText, recordRejectedParams, redactAll,
  sanitizeEnhancerTurns, stripRejectedParams,
} from '../prompt-enhancer/enhancer-helpers.mjs';
import { isKeylessAllowedEndpoint } from '../thought-translator/translator-service.mjs';

const MAX_BYTES = 256 * 1024;
const NON_CHAT_RE = /(?:^|[-_/:.])(?:embedding|embeddings|rerank|moderation|whisper|tts|transcribe|imagen|dall-e|veo|sora|lyria|aqa|native-audio|computer-use|deep-research|robotics|customtools|live-translate|nano-banana)(?:$|[-_/:.\d])|-image(?:-|$)|-live(?:-|$)|-realtime(?:-|$)|^antigravity-preview(?:-|$)|^gemini-decision(?:-|$)|^genie-(?:\d|$)|^(?:babbage|davinci)-002$/i;
const FAST_RE = /(?:^|[-_/:.])(?:flash|mini|nano|haiku|deepseek-chat|turbo|lite)(?:$|[-_/:.\d])/i;
const NET_RE = /fetch\s+failed|ECONNREFUSED|ENOTFOUND|ECONNRESET|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|EPIPE|ERR_NETWORK|proxy_error|network_unreachable|network|DNS|socket\s+hang\s+up|unreachable/i;
const CRED_HDRS = new Set(['authorization', 'x-api-key', 'x-goog-api-key']);
const hostOfUrl = (raw) => new URL(raw).hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
const uniqKeys = (...parts) => [...new Set(parts.flat().map((key) => String(key || '').trim()).filter(Boolean))];

export const redactWithKeys = (text, keys = []) => redactAll(text, keys);
export const sanitizeConversationTurns = (turns = [], keys = '') =>
  sanitizeEnhancerTurns(turns, { secretKeys: keys, maxTurns: 6, maxTurnChars: 2200, maxTotalChars: 7200 });

export function curateChatModelList(rawModels = []) {
  if (!Array.isArray(rawModels) || !rawModels.length) return [];
  const uniq = [...new Set(rawModels.map((item) => String(item || '').trim()).filter(Boolean))];
  const chat = uniq.filter((id) => !NON_CHAT_RE.test(id));
  return (chat.length ? chat : uniq).sort((left, right) => ((FAST_RE.test(left) ? 0 : 1) - (FAST_RE.test(right) ? 0 : 1)) || left.localeCompare(right));
}

export function resolveSuggesterModelForProfile(profile, cfg, binding = null) {
  if (!profile) return '';
  const own = cfg?.modelsByProfile?.[profile.id];
  if (typeof own === 'string' && own.trim()) return own.trim();
  if (binding?.profileId === profile.id && typeof binding.modelOverride === 'string' && binding.modelOverride.trim()) return binding.modelOverride.trim();
  return String(profile.defaultModel || profile.model || '').trim();
}

export function classifySuggesterError({ status = 0, error = null, aborted = false, timedOut = false, reason = '' } = {}) {
  const st = Number(status || 0), code = error?.code || error?.cause?.code || '', rsn = String(reason || '').trim();
  const msg = String((typeof error === 'string' ? error : error?.message) || error?.cause?.message || rsn || '');
  if (code === 'insecure_http_blocked' || rsn === 'insecure_http_blocked') return 'insecure_http_blocked';
  if (code === 'no_profile' || code === 'provider_profile_not_found' || rsn === 'no_profile' || rsn === 'provider_profile_not_found') return 'no_profile';
  if (timedOut || error?.name === 'TimeoutError' || code === 'ETIMEDOUT' || code === 'TimeoutError' || rsn === 'timeout' || /timed?\s*out/i.test(msg)) return 'timeout';
  if (aborted || error?.name === 'AbortError' || rsn === 'cancelled') return 'cancelled';
  if (st === 401 || st === 403) return 'auth_failed';
  if (st === 429) return 'rate_limited';
  return (rsn === 'network_error' || NET_RE.test(`${code} ${msg}`)) ? 'network_error' : 'provider_error';
}

function checkRemoteInsecureHttp(rawUrl, apiKey = '', headers = null, allowInsecureHttp = false) {
  if (allowInsecureHttp === true) return null;
  try {
    const url = new URL(normUrl(rawUrl)), host = hostOfUrl(url.href);
    if (url.protocol !== 'http:' || !host || isExplicitLoopbackHost(host)) return null;
    const rows = !headers ? [] : typeof headers.entries === 'function' ? [...headers.entries()] : Array.isArray(headers) ? headers : Object.entries(headers);
    if (!String(apiKey || '').trim() && !rows.some(([k, v]) => CRED_HDRS.has(String(k || '').toLowerCase()) && String(v || '').trim())) return null;
    return { ok: false, blocked: true, errorCode: 'insecure_http_blocked', code: 'insecure_http_blocked', reason: 'insecure_http_blocked', error: 'Refused to send credentials over remote non-loopback HTTP', latencyMs: 0 };
  } catch { return null; }
}

function sanitizePublicProfile(profile, san, cfg, binding) {
  const src = san || profile || {}, baseUrl = String(src.baseUrl ?? ''), rawKey = typeof profile?.apiKey === 'string' ? profile.apiKey : '';
  return {
    id: String(profile?.id || ''), name: String(src.name ?? profile?.id ?? ''), baseUrl, protocol: inferProto(src.protocol, baseUrl),
    model: resolveSuggesterModelForProfile({ id: profile?.id, model: src.model, defaultModel: src.defaultModel }, cfg, binding),
    defaultModel: String(src.defaultModel ?? src.model ?? ''), enabled: src.enabled !== false, useProxy: src.useProxy !== false,
    allowInsecureHttp: Boolean(src.allowInsecureHttp), timeoutMs: Number(src.timeoutMs) || 15000,
    hasApiKey: Boolean(san?.hasApiKey ?? rawKey), keylessAllowed: Boolean(san?.keylessAllowed ?? isKeylessAllowedEndpoint(baseUrl)),
    maskedKey: san?.maskedKey || (san?.apiKey && isMaskedKey(san.apiKey) ? san.apiKey : '') || maskApiKey(rawKey),
  };
}

async function resolveBackend(source, rawProfiles = [], allKeys = [], { cfg = {}, tr = null, llmSvc = null, binding = null, sanProfiles = null, preferredId = '', resolveCreds = null } = {}) {
  const probe = async (profile) => {
    const model = resolveSuggesterModelForProfile(profile, cfg, binding), creds = await resolveCreds(profile, model);
    return { ok: Boolean(!creds.baseUrlError && creds.baseUrl && model && (creds.apiKey || isKeylessAllowedEndpoint(creds.baseUrl))), creds, model, profile };
  };
  let target = rawProfiles.find((p) => p.id === cfg.activeProfileId) || rawProfiles.find((p) => p.id === preferredId) || null;
  let picked = target ? await probe(target) : null;
  if (!target && rawProfiles.length) {
    for (const p of rawProfiles) { const hit = await probe(p); if (hit.ok) { target = p; picked = hit; break; } }
    picked ||= await probe((target = rawProfiles[0]));
  }
  const creds = picked?.creds || {}, sanList = Array.isArray(sanProfiles) ? sanProfiles : [];
  return {
    source, ready: Boolean(picked?.ok), tr, llmSvc, selectedProfileId: rawProfiles.length ? String(target?.id || cfg.activeProfileId || preferredId || '').trim() : '',
    profileName: String(picked?.profile?.name || '').trim(), model: picked?.model || '',
    profiles: rawProfiles.map((p) => sanitizePublicProfile(p, sanList.find((s) => s?.id === p.id), cfg, binding)),
    baseUrl: String(creds.baseUrl || '').trim(), apiKey: String(creds.apiKey || '').trim(), protocol: String(creds.protocol || inferProto(picked?.profile?.protocol, creds.baseUrl)),
    useProxy: creds.useProxy !== false, allowInsecureHttp: Boolean(creds.allowInsecureHttp), timeoutMs: Number(picked?.profile?.timeoutMs) || 15000, allApiKeys: uniqKeys(allKeys, creds.apiKey),
  };
}

export async function inspectSuggesterBackend(svc, cfg, readDiskFn = null) {
  const hasDisk = ['_profilesConfigDir', '_legacyConfigDir'].some((d) => fs.existsSync(path.join(svc[d], 'llm-profiles.json')));
  const checkUrl = (p) => validateOutboundProfileUrl(normUrl(p.baseUrl), { skipDnsLookup: true, allowInsecureHttp: Boolean(p.allowInsecureHttp) })
    .then(() => ({ ...p, baseUrlError: '' }), (e) => ({ ...p, baseUrlError: e.message }));
  if (svc._explicitLlmProfiles || (!svc._explicitTranslator && hasDisk)) {
    const llmSvc = svc._ensureLlmProfilesService(createLlmProfilesService), store = llmSvc.loadStore(), list = (store?.profiles || []).filter(Boolean);
    if (list.length || svc._explicitLlmProfiles) {
      const binding = store?.bindings?.suggester || {};
      return resolveBackend('llm-profiles', list.filter((p) => p.enabled !== false), list.map((p) => p.apiKey), {
        cfg, llmSvc, binding, sanProfiles: llmSvc.getSanitizedState?.()?.profiles, preferredId: binding.profileId || '', resolveCreds: checkUrl,
      });
    }
  }
  const tr = await svc._resolveTranslator();
  if (tr?._resolveEffectiveCredentials) {
    try {
      const san = tr.getSanitizedConfig?.(), store = tr.loadStore?.() || {}, raw = (store?.profiles || []).filter(Boolean);
      return resolveBackend('translator', raw, raw.map((p) => p.apiKey), {
        cfg, tr, sanProfiles: san?.profiles, preferredId: store?.activeProfileId || '', resolveCreds: (p, m) => tr._resolveEffectiveCredentials({ profileId: p.id, model: m }),
      });
    } catch {}
  }
  const disk = typeof readDiskFn === 'function' ? readDiskFn(svc.configFile) : null;
  if (disk && (disk.profiles?.length || disk.baseUrl)) {
    const list = disk.profiles?.length ? disk.profiles : [{ ...disk, id: disk.activeProfileId || 'default' }];
    return resolveBackend('legacy-file', list, list.map((p) => p?.apiKey), { cfg, resolveCreds: checkUrl });
  }
  return resolveBackend('none');
}

async function sendSuggesterOutbound(svc, targetUrl, init, profile, opts = {}) {
  const timeoutMs = clampMs(opts.timeoutMs ?? profile?.timeoutMs ?? 15000, 15000), secrets = opts.secrets || [profile?.apiKey].filter(Boolean);
  const allowHttp = Boolean(profile?.allowInsecureHttp), ctl = new AbortController(), ext = opts.signal || init?.signal || null;
  const onExt = () => ctl.abort(ext?.reason || mkErr('Aborted', { name: 'AbortError' }));
  if (ext) ext.aborted ? onExt() : ext.addEventListener('abort', onExt, { once: true });
  const timer = setTimeout(() => ctl.abort(mkErr(`Timeout ${timeoutMs}ms`, { name: 'TimeoutError' })), timeoutMs);
  timer.unref?.();
  const t0 = performance.now(), { _profilesConfigDir: configDir, _legacyConfigDir: legacyConfigDir, _dnsLookup: dnsLookup, _fetchImpl } = svc || {};
  const fetchFn = typeof _fetchImpl === 'function' ? _fetchImpl : null, blockRes = (code, error, errorCode = 'provider_error', extra = {}) => ({ ok: false, blocked: true, code, errorCode, error, latencyMs: 0, ...extra });
  let proxy = null;
  try {
    const cleanUrl = normUrl(targetUrl), insecure = checkRemoteInsecureHttp(cleanUrl, profile?.apiKey, init?.headers, allowHttp);
    if (insecure) return insecure;
    const host = hostOfUrl(cleanUrl), useProxy = profile?.useProxy !== false && !isLanModelEndpoint(cleanUrl, allowHttp), proxOpts = { configDir, legacyConfigDir, dnsLookup, signal: ctl.signal, maxResponseBytes: MAX_BYTES };
    proxy = !fetchFn && useProxy ? await resolveConfiguredProxy(cleanUrl, proxOpts) : null;
    if (proxy && (isExplicitLoopbackHost(host) || (net.isIP(host) && isPrivateOrReservedIp(host)))) return blockRes('ssrf_blocked', 'Blocked proxy target (SSRF)');
    const skipDns = Boolean(fetchFn && !dnsLookup), proxyMode = !useProxy ? 'direct' : await resolveConfiguredProxyMode(proxOpts);
    const safety = await validateOutboundProfileUrl(cleanUrl, { dnsLookup, skipDnsLookup: skipDns, allowUnresolvedForProxy: Boolean(proxy), proxyMode, allowInsecureHttp: allowHttp }).catch((e) => { throw Object.assign(e, { _pre: true }); });
    const addrs = safety?.resolvedAddresses || [], pin = (proxy ? addrs.filter((ip) => !isClashFakeIp(ip)) : addrs)[0]?.trim()?.replace(/^\[|\]$/g, '') || '', fam = net.isIP(pin);
    if (!fetchFn && !proxy && !fam && !skipDns) return blockRes('ssrf_blocked', 'No validated IP', 'network_error');
    const reqInit = { ...init, redirect: 'error', signal: ctl.signal };
    const res = fetchFn ? await fetchFn(cleanUrl, reqInit)
      : proxy ? await requestModelsViaProxy(cleanUrl, reqInit, pin, { ...proxOpts, proxy, allowInsecureHttp: allowHttp, allowPrivateIp: false, unresolvedForProxy: true })
      : await pinnedDirectReq(cleanUrl, reqInit, pin, fam, { timeoutMs, signal: ctl.signal, maxResponseBytes: MAX_BYTES });
    const latencyMs = Math.max(0, Math.round(performance.now() - t0));
    if (res.status >= 300 && res.status < 400) { try { await res.body?.cancel?.(); } catch {} return blockRes('ssrf_blocked', `Blocked redirect (${res.status})`, 'provider_error', { status: res.status, latencyMs }); }
    const text = await readBoundedText(res, res.ok ? MAX_BYTES : 16384);
    if (!res.ok) { const snip = redactAll(text, secrets, proxy).slice(0, 512).trim(); return { ok: false, status: res.status, latencyMs, rawText: text, errorCode: classifySuggesterError({ status: res.status }), error: snip ? `HTTP ${res.status}: ${snip}` : `HTTP ${res.status}` }; }
    return { ok: true, status: res.status, latencyMs, text, endpoint: redactAll(cleanUrl, secrets, proxy) };
  } catch (err) {
    const latencyMs = Math.max(0, Math.round(performance.now() - t0)), sigReason = ctl.signal.reason || err;
    const safeErr = redactAll(err?.cause?.message ? `${err.message} (${err.cause.message})` : (err?.message || String(err || 'Request failed')), secrets, proxy);
    const isTout = err?.name === 'TimeoutError' || err?.code === 'ETIMEDOUT' || sigReason?.name === 'TimeoutError' || /timed?\s*out/i.test(safeErr);
    const cancelled = Boolean(ext?.aborted && !isTout), isRedir = /redirect/i.test(safeErr);
    const code = err?._pre ? (err?.reason === 'http_requires_opt_in' ? 'invalid_url' : /blocked|SSRF|private|reserved|port|protocol|credentials/i.test(safeErr) ? 'ssrf_blocked' : 'network_unreachable')
      : isTout ? 'timeout' : isRedir ? 'ssrf_blocked' : err?.code === 'proxy_error' ? 'proxy_error' : 'network_unreachable';
    return { ok: false, ...(Boolean(err?._pre || isRedir) && { blocked: true }), ...(cancelled && { cancelled: true, reason: 'cancelled' }), ...(isTout && { reason: 'timeout' }), code, errorCode: classifySuggesterError({ error: err, timedOut: isTout, aborted: cancelled }), latencyMs, error: cancelled ? 'cancelled' : safeErr };
  } finally { clearTimeout(timer); if (ext) try { ext.removeEventListener('abort', onExt); } catch {} }
}

async function sendSuggesterChat(svc, params, profile, opts = {}) {
  const baseUrl = params?.baseUrl || profile?.baseUrl || '';
  const noThink = buildNoThinkingParams(params?.model, baseUrl);
  const mergedExtra = noThink || (params?.extraBody && typeof params.extraBody === 'object' && !Array.isArray(params.extraBody))
    ? { ...(noThink || {}), ...(params?.extraBody && typeof params.extraBody === 'object' && !Array.isArray(params.extraBody) ? params.extraBody : {}) }
    : null;
  const req = buildChatReq({ ...params, extraBody: mergedExtra });
  const extraKeys = mergedExtra ? Object.keys(mergedExtra) : [];
  const post = (body) => sendSuggesterOutbound(svc, req.url, { method: 'POST', headers: req.headers, body: JSON.stringify(body) }, profile, opts);
  let res = await post(req.body);
  if (!res.ok && (res.status === 400 || res.status === 422)) {
    const errText = res.rawText || res.error || '';
    const adapted = adaptBody(req.body, req.protocol, errText, extraKeys);
    if (adapted) {
      res = await post(adapted);
      if (res.ok) recordRejectedParams(baseUrl, params?.model, req.body, adapted, errText);
    }
  }
  return { res, protocol: req.protocol };
}

async function prepareTarget(svc, payload = {}) {
  const ai = await svc._inspectAiBackend(), pid = cleanProfileInput(payload?.copyKeyFromId || payload?.activeProfileId || payload?.profileId || ai.selectedProfileId || '');
  const deps = { fetchImpl: svc._fetchImpl, dnsLookup: svc._dnsLookup }, trOpts = { profileId: pid, baseUrl: payload?.baseUrl, apiKey: payload?.apiKey, protocol: payload?.protocol, ...(typeof payload?.allowInsecureHttp === 'boolean' && { allowInsecureHttp: payload.allowInsecureHttp }) };
  let ctx;
  if (ai.source === 'translator' && ai.tr) {
    const creds = ai.tr._resolveEffectiveCredentials?.(trOpts) || ai;
    const allowHttp = typeof payload?.allowInsecureHttp === 'boolean' ? payload.allowInsecureHttp : Boolean(creds.allowInsecureHttp);
    ctx = { ai, pid, trOpts, target: { ...creds, baseUrl: payload?.baseUrl ?? creds.baseUrl, apiKey: payload?.apiKey ?? creds.apiKey, allowInsecureHttp: allowHttp }, deps };
  } else {
    const llmSvc = ai.llmSvc || svc._ensureLlmProfilesService(createLlmProfilesService);
    const draft = ai.source === 'legacy-file' ? { baseUrl: ai.baseUrl, apiKey: ai.apiKey, protocol: ai.protocol, allowInsecureHttp: ai.allowInsecureHttp, useProxy: ai.useProxy, ...payload } : { ...(pid && { profileId: pid }), ...payload };
    const resolved = llmSvc._resolveTestTarget(draft, llmSvc.loadStore());
    if (resolved.error) return { fail: { ok: false, code: resolved.code, errorCode: resolved.code === 'profile_not_found' ? 'no_profile' : 'provider_error', error: resolved.error, latencyMs: 0 } };
    ctx = { ai, llmSvc, draft, pid, trOpts, target: resolved.target, deps };
  }
  const insecure = checkRemoteInsecureHttp(ctx.target.baseUrl, ctx.target.apiKey, null, Boolean(ctx.target.allowInsecureHttp));
  return insecure ? { fail: insecure } : ctx;
}

export async function fetchSuggesterModels(svc, payload = {}) {
  const ctx = await prepareTarget(svc, payload);
  if (ctx.fail) return ctx.fail;
  const res = ctx.ai.tr?.fetchModels ? await ctx.ai.tr.fetchModels(ctx.trOpts) : await ctx.llmSvc.fetchModels(ctx.draft, ctx.deps);
  if (!res?.ok || !Array.isArray(res.models)) return res?.ok === false && !res.errorCode ? { ...res, errorCode: classifySuggesterError(res) } : res;
  const curated = curateChatModelList(res.models);
  return { ...res, models: curated, count: curated.length, rawCount: res.models.length };
}

export async function testSuggesterConnection(svc, payload = {}) {
  if (Array.isArray(payload?.profiles)) { const saved = await svc.saveWorkbenchConfig(payload); if (saved?.ok === false) return saved; }
  const ctx = await prepareTarget(svc, payload);
  if (ctx.fail) return ctx.fail;
  const model = cleanProfileInput(payload?.model || ctx.ai.model || '');
  if (ctx.ai.tr?.testConnection) return ctx.ai.tr.testConnection({ ...ctx.trOpts, model });
  if (!model) return ctx.llmSvc.testProfile(ctx.draft, ctx.deps);
  const secrets = uniqKeys(ctx.ai.allApiKeys || [], ctx.target.apiKey), { baseUrl, apiKey, protocol: proto } = ctx.target;
  const { res, protocol } = await sendSuggesterChat(svc, { baseUrl, apiKey, protocol: proto, model, messages: [{ role: 'user', content: 'Reply with OK.' }], temperature: 0.2, maxTokens: isReasoningModel(model) ? 512 : 64 }, ctx.target, { secrets });
  if (!res.ok) return fmtFail(res, { model, errorCode: res.errorCode });
  const base = { errorCode: 'provider_error', status: res.status, latencyMs: res.latencyMs, model };
  try {
    const reply = redactAll(extractAssistantResult(JSON.parse(res.text), protocol).text, secrets).trim().slice(0, 80);
    return reply ? { ok: true, status: res.status, latencyMs: res.latencyMs, protocol, model, profileId: ctx.pid, reply } : { ok: false, code: 'empty_reply', ...base, error: 'Model returned empty reply' };
  } catch { return { ok: false, code: 'invalid_response', ...base, error: 'Invalid JSON response' }; }
}

export async function requestSuggesterCompletion(svc, ai, { systemPrompt = '', chatMessages, temp, lowEffort, signal, secretKeys }) {
  const { baseUrl, apiKey, protocol: proto, model, useProxy, timeoutMs, tr } = ai;
  const insecure = checkRemoteInsecureHttp(baseUrl, apiKey, null, Boolean(ai.allowInsecureHttp));
  if (insecure) return insecure;
  const noThink = buildNoThinkingParams(model, baseUrl);
  const rawExtra = noThink || (lowEffort && typeof lowEffort === 'object' && !Array.isArray(lowEffort))
    ? stripRejectedParams({ ...(noThink || {}), ...(lowEffort && typeof lowEffort === 'object' && !Array.isArray(lowEffort) ? lowEffort : {}) }, baseUrl, model)
    : null;
  const extraBody = rawExtra && Object.keys(rawExtra).length ? rawExtra : null;
  const reqArgs = { baseUrl, apiKey, protocol: proto, model, systemPrompt, messages: chatMessages, temperature: temp, maxTokens: 512, extraBody };
  const mapFail = (res, fb) => ({ ok: false, cancelled: res.cancelled, ...(res.blocked && { blocked: true, code: res.code }), errorCode: res.errorCode || classifySuggesterError(res), reason: res.reason, error: redactAll(res.error || fb, secretKeys) });
  if (tr?.requestChatCompletion) {
    const trMessages = systemPrompt ? [{ role: 'system', content: systemPrompt }, ...(Array.isArray(chatMessages) ? chatMessages : [])] : chatMessages;
    const comp = await tr.requestChatCompletion({ ...reqArgs, messages: trMessages, signal, timeoutMs: 0, maxResponseBytes: MAX_BYTES, proxyOverride: useProxy === false ? { proxyMode: 'direct' } : null, ...(ai.allowInsecureHttp === true && { allowInsecureHttp: true }) });
    return comp.ok ? { ok: true, text: comp.text || '' } : mapFail(comp, `HTTP ${comp.status || 0}`);
  }
  const hostSvc = tr?._request ? { ...svc, _fetchImpl: tr._request.bind(tr) } : svc;
  const { res, protocol } = await sendSuggesterChat(hostSvc, reqArgs, tr?._request ? { ...ai, allowInsecureHttp: Boolean(ai.allowInsecureHttp) } : ai, { secrets: secretKeys, signal, timeoutMs });
  if (!res.ok) return mapFail(res, 'Suggestion request failed');
  try { return { ok: true, text: extractAssistantResult(JSON.parse(res.text), protocol).text || '' }; } catch { return { ok: false, errorCode: 'provider_error', error: 'Invalid JSON response' }; }
}
