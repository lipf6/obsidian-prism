// Obsidian Prism — Ch23 Prompt Enhancer SSE Streaming Client (0 deps, 3-protocol SSE + SSRF-guarded outbound)
import net from 'node:net';
import { performance } from 'node:perf_hooks';
import { validateOutboundProfileUrl } from '../../src/daemon/llm-profiles-service.mjs';
import { resolveConfiguredProxy, resolveConfiguredProxyMode } from '../../src/daemon/llm-profiles-ops.mjs';
import { BLOCKED_AI_PORTS, isBlockedSsrfHost, isClashFakeIp, isExplicitLoopbackHost, isLanModelEndpoint, isPrivateOrReservedIp, verifyOutboundUrlSafety } from '../../src/security/net-guard.mjs';
import { fetchPinnedDirect, fetchViaProxy } from '../../sidecars/daemon/proxy-fetch-transport.mjs';
import { MAX_ENHANCED_CHARS, buildChatReq, clampMs, inferProto, mkErr, normUrl, redactAll } from './enhancer-helpers.mjs';

export { MAX_ENHANCED_CHARS };
export const MAX_SSE_RAW_BYTES = 512 * 1024;
export const MAX_SSE_LINE_BYTES = 64 * 1024;
export const MAX_SSE_EVENT_BYTES = 128 * 1024;

const NET_ERROR_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ECONNRESET', 'EAI_AGAIN', 'EHOSTUNREACH', 'ENETUNREACH', 'EPIPE', 'ERR_NETWORK', 'proxy_error', 'network_unreachable']);
const ANTHROPIC_IGNORE_EVENTS = new Set(['ping', 'message_start', 'content_block_start', 'content_block_stop', 'message_delta']);
const NORMAL_FINISH_REASONS = new Set(['stop', 'end_turn', 'stop_sequence', 'tool_calls', 'function_call', 'STOP']);
const TRUNCATED_FINISH_REASONS = new Set(['length', 'max_tokens', 'MAX_TOKENS']);
const SAFETY_FINISH_REASONS = new Set(['content_filter', 'refusal', 'SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII']);
const CREDENTIAL_HEADERS = new Set(['authorization', 'x-api-key', 'x-goog-api-key']);

function normStreamProto(protocol, baseUrl = '') {
  const raw = String(protocol || '').trim().toLowerCase();
  if (raw === 'openai' || raw === 'openai-compatible' || raw === 'openai-compat') return 'openai-compat';
  return inferProto(raw, baseUrl);
}

export function hasAuthCredentials(apiKey = '', headers = null) {
  if (String(apiKey || '').trim()) return true;
  if (!headers) return false;
  const entries = typeof headers.entries === 'function' ? [...headers.entries()] : Array.isArray(headers) ? headers : typeof headers === 'object' ? Object.entries(headers) : [];
  return entries.some(([k, v]) => CREDENTIAL_HEADERS.has(String(k || '').trim().toLowerCase()) && Boolean(String(v || '').trim()));
}

export function isRemoteInsecureHttpWithCredentials(rawUrl, apiKey = '', headers = null, allowInsecureHttp = false) {
  if (allowInsecureHttp === true) return false;
  try {
    const u = rawUrl instanceof URL ? rawUrl : new URL(String(rawUrl || ''));
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    return u.protocol === 'http:' && Boolean(host) && !isExplicitLoopbackHost(host) && hasAuthCredentials(apiKey, headers);
  } catch { return false; }
}

export function classifyStreamError({ status = 0, error = null, aborted = false, timedOut = false, reason = '', secrets = [], proxyInfo = null } = {}) {
  const st = Number(status || 0), code = typeof error?.code === 'string' ? error.code : '', name = typeof error?.name === 'string' ? error.name : '', rsn = String(reason || '').trim();
  const rawMsg = (typeof error === 'string' ? error : error?.message) || rsn || (st > 0 ? `HTTP ${st}` : 'Stream request failed');
  const detail = redactAll(rawMsg, secrets, proxyInfo).slice(0, 512).trim() || 'Stream request failed';
  if (code === 'insecure_http_blocked' || rsn === 'insecure_http_blocked') return { errorCode: 'insecure_http_blocked', detail };
  if (code === 'no_profile' || code === 'provider_profile_not_found' || rsn === 'no_profile' || rsn === 'provider_profile_not_found') return { errorCode: 'no_profile', detail };
  if (timedOut || name === 'TimeoutError' || code === 'ETIMEDOUT' || code === 'TimeoutError' || rsn === 'timeout' || /timed?\s*out/i.test(rawMsg)) return { errorCode: 'timeout', detail };
  if (aborted || name === 'AbortError' || rsn === 'cancelled') return { errorCode: 'cancelled', detail };
  if (st === 401 || st === 403) return { errorCode: 'auth_failed', detail };
  if (st === 429) return { errorCode: 'rate_limited', detail };
  if (NET_ERROR_CODES.has(code) || rsn === 'network_error' || /ECONNREFUSED|ENOTFOUND|ECONNRESET|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH|network|DNS|socket\s+hang\s+up|unreachable/i.test(rawMsg)) return { errorCode: 'network_error', detail };
  return { errorCode: 'provider_error', detail };
}

export function buildStreamChatReq({ baseUrl, apiKey = '', protocol = 'openai-compat', model, systemPrompt = '', messages = [], temperature = 0.3, topP, maxTokens = 2048, extraBody = null } = {}) {
  const req = buildChatReq({ baseUrl, apiKey, protocol: normStreamProto(protocol, baseUrl), model, systemPrompt, messages, temperature, topP, maxTokens, extraBody });
  req.headers.Accept = 'text/event-stream';
  if (req.protocol === 'gemini') {
    if (/:generateContent$/i.test(req.url)) req.url = req.url.replace(/:generateContent$/i, ':streamGenerateContent?alt=sse');
    else if (!/:streamGenerateContent/i.test(req.url)) req.url = `${req.url}:streamGenerateContent?alt=sse`;
    else if (!/[?&]alt=sse\b/i.test(req.url)) req.url += req.url.includes('?') ? '&alt=sse' : '?alt=sse';
  } else req.body.stream = true;
  return req;
}

export function extractSseDelta(protocol, eventName, jsonObj) {
  const proto = normStreamProto(protocol), ev = String(eventName || '').trim().toLowerCase();
  if (ev === 'error' || jsonObj?.error || jsonObj?.type === 'error') {
    const errMsg = jsonObj?.error?.message || (typeof jsonObj?.error === 'string' ? jsonObj.error : '') || jsonObj?.message || 'Upstream stream error';
    throw mkErr(String(errMsg), { code: 'provider_error', status: Number(jsonObj?.error?.code) || 0 });
  }
  if (proto === 'anthropic') {
    const kind = ev || String(jsonObj?.type || '').trim().toLowerCase();
    if (kind === 'message_stop' || jsonObj?.type === 'message_stop') return { text: '', done: true };
    if (ANTHROPIC_IGNORE_EVENTS.has(kind)) return { text: '', done: false };
    if (kind === 'content_block_delta' || !kind || jsonObj?.delta !== undefined) {
      const d = jsonObj?.delta;
      if (typeof d === 'string') return { text: d, done: false };
      if (d && typeof d.text === 'string' && (!d.type || d.type === 'text_delta')) return { text: d.text, done: false };
    }
    return { text: '', done: false };
  }
  if (proto === 'gemini') {
    const parts = jsonObj?.candidates?.[0]?.content?.parts;
    return { text: Array.isArray(parts) ? parts.filter((p) => p && p.thought !== true && typeof p.text === 'string').map((p) => p.text).join('') : '', done: false };
  }
  const content = jsonObj?.choices?.[0]?.delta?.content;
  const text = typeof content === 'string' ? content : Array.isArray(content) ? content.map((item) => (typeof item === 'string' ? item : typeof item?.text === 'string' ? item.text : '')).join('') : '';
  return { text, done: false };
}

function extractSseFinishReason(proto, jsonObj) {
  if (!jsonObj || typeof jsonObj !== 'object') return { finishReason: '', promptBlocked: '' };
  if (proto === 'anthropic') return { finishReason: String(jsonObj?.delta?.stop_reason ?? jsonObj?.message?.stop_reason ?? jsonObj?.stop_reason ?? '').trim(), promptBlocked: '' };
  if (proto === 'gemini') return { finishReason: String(jsonObj?.candidates?.[0]?.finishReason ?? jsonObj?.candidates?.[0]?.finish_reason ?? '').trim(), promptBlocked: String(jsonObj?.promptFeedback?.blockReason || '').trim() };
  return { finishReason: String(jsonObj?.choices?.[0]?.finish_reason ?? '').trim(), promptBlocked: '' };
}

async function readBoundedErrorBody(res, maxBytes = 8192) {
  if (!res) return '';
  if (res.body?.getReader) {
    const reader = res.body.getReader(), chunks = [];
    let total = 0;
    try {
      while (total < maxBytes) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value), take = Math.min(buf.byteLength, maxBytes - total);
        if (take > 0) { chunks.push(take === buf.byteLength ? buf : buf.subarray(0, take)); total += take; }
        if (total >= maxBytes) { await Promise.resolve(reader.cancel()).catch(() => {}); break; }
      }
    } finally { try { reader.releaseLock(); } catch {} }
    return Buffer.concat(chunks, total).toString('utf8');
  }
  return typeof res.text === 'function' ? String(await res.text()).slice(0, maxBytes) : '';
}

const resolveCap = (rawVal, fallback) => { const n = Number(rawVal); return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback; };

export async function streamEnhancementRequest(options = {}) {
  const {
    url, init = {}, protocol = 'openai-compat', profile = null, proxyInfo: explicitProxy = null, validateUrlFn = null,
    pinnedIp: explicitPinnedIp = '', allowTunFakeIp: explicitTunFakeIp = false, signal = null,
    firstByteTimeoutMs = 30000, totalTimeoutMs = 60000, maxChars = MAX_ENHANCED_CHARS,
    maxRawBytes = MAX_SSE_RAW_BYTES, maxLineBytes = MAX_SSE_LINE_BYTES, maxEventBytes = MAX_SSE_EVENT_BYTES,
    onDelta = null, secrets: rawSecrets = [], transport = null, fetchImpl = null, dnsLookup = null,
    networkInterfacesFn = null, env = null, platform = null, execFileAsyncFn = null, proxyResolver = null,
    proxyFetch = null, configDir = '', legacyConfigDir = '', tlsOptions = null, skipDnsLookup = false,
  } = options;

  const secrets = [...(Array.isArray(rawSecrets) ? rawSecrets : [rawSecrets]), profile?.apiKey].filter(Boolean);
  const allowInsecureHttp = Boolean(profile?.allowInsecureHttp), proto = normStreamProto(protocol, url);
  const charCap = resolveCap(maxChars, MAX_ENHANCED_CHARS), rawCap = resolveCap(maxRawBytes, MAX_SSE_RAW_BYTES);
  const lineCap = resolveCap(maxLineBytes, MAX_SSE_LINE_BYTES), eventCap = resolveCap(maxEventBytes, MAX_SSE_EVENT_BYTES);

  if (signal?.aborted) {
    const isTout = signal.reason?.name === 'TimeoutError';
    const cls = classifyStreamError({ aborted: !isTout, timedOut: isTout, error: signal.reason || 'Request aborted', secrets, proxyInfo: explicitProxy });
    return { ok: false, text: '', truncated: false, aborted: !isTout, cancelled: !isTout, errorCode: cls.errorCode, error: cls.detail, detail: cls.detail, latencyMs: 0 };
  }

  const startedAt = performance.now();
  const msElapsed = () => Math.max(0, Math.round(performance.now() - startedAt));
  const failBlocked = (code, error, errorCode = 'provider_error', extra = {}) => ({
    ok: false, blocked: true, text: '', truncated: false, aborted: false, errorCode, code, error, detail: error, latencyMs: extra.now ? msElapsed() : 0, ...extra.fields,
  });

  let cleanUrl = '', host = '';
  const validator = typeof validateUrlFn === 'function' ? validateUrlFn : validateOutboundProfileUrl;
  try {
    const u = new URL(normUrl(url));
    host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
    const port = u.port ? Number(u.port) : u.protocol === 'https:' ? 443 : 80;
    if (BLOCKED_AI_PORTS.has(port) || isBlockedSsrfHost(host)) throw new Error('Blocked endpoint (SSRF protection)');
    if (isRemoteInsecureHttpWithCredentials(u, profile?.apiKey, init?.headers, allowInsecureHttp)) {
      return failBlocked('insecure_http_blocked', 'Refused to send credentials over remote non-loopback HTTP', 'insecure_http_blocked', { fields: { reason: 'insecure_http_blocked' } });
    }
    await validator(u.toString(), { skipDnsLookup: true, allowInsecureHttp });
    await verifyOutboundUrlSafety(u.toString(), { skipDnsLookup: true, allowPrivateIp: isLanModelEndpoint(u, allowInsecureHttp) });
    cleanUrl = u.toString();
  } catch (err) {
    return failBlocked(err?.reason === 'http_requires_opt_in' ? 'invalid_url' : 'ssrf_blocked', redactAll(err?.message || String(err), secrets, explicitProxy));
  }

  const ctl = new AbortController();
  let extAborted = false, timedOut = false, firstByteTimer = null, totalTimer = null, activeReader = null, proxyInfo = explicitProxy || null;
  const clearTimers = () => { if (firstByteTimer !== null) { clearTimeout(firstByteTimer); firstByteTimer = null; } if (totalTimer !== null) { clearTimeout(totalTimer); totalTimer = null; } };
  const cancelActiveReader = () => { if (activeReader) try { void Promise.resolve(activeReader.cancel()).catch(() => {}); } catch {} };
  const onExternalAbort = () => { extAborted = true; ctl.abort(signal?.reason || mkErr('Request aborted', { name: 'AbortError' })); cancelActiveReader(); };
  if (signal) signal.addEventListener('abort', onExternalAbort, { once: true });
  const armTimer = (ms, msg) => {
    const n = Number(ms);
    if (!Number.isFinite(n) || n <= 0) return null;
    const t = setTimeout(() => { timedOut = true; ctl.abort(mkErr(`${msg} after ${clampMs(n, 120000)}ms`, { name: 'TimeoutError' })); cancelActiveReader(); }, clampMs(n, 120000));
    t.unref?.(); return t;
  };
  firstByteTimer = armTimer(firstByteTimeoutMs, 'Stream first byte timed out');
  totalTimer = armTimer(totalTimeoutMs, 'Stream timed out');

  let acc = '', truncated = false, lengthTruncated = false, safetyBlocked = false, resStatus = 0, finishReason = '';
  const failIncomplete = (errorCode, reason, error, extra = {}) => ({
    ok: false, incomplete: true, errorCode, reason, ...(finishReason ? { finishReason } : {}),
    text: acc, partialText: acc, truncated: reason === 'truncated', aborted: false,
    error, detail: extra.detail || error, ...(resStatus && extra.withStatus ? { status: resStatus } : {}), latencyMs: msElapsed(),
  });
  try {
    const hasCustomTransport = typeof transport === 'function' || typeof fetchImpl === 'function', useProxy = profile?.useProxy !== false && !isLanModelEndpoint(cleanUrl, allowInsecureHttp);
    const pOpts = { configDir: configDir || undefined, legacyConfigDir: legacyConfigDir || undefined, proxyResolver: proxyResolver || undefined, proxyFetch: proxyFetch || undefined, dnsLookup: dnsLookup || undefined, signal: ctl.signal, env: env ?? undefined, platform: platform ?? undefined, execFileAsyncFn: execFileAsyncFn ?? undefined, tlsOptions };
    if (!proxyInfo && !hasCustomTransport && useProxy) proxyInfo = await resolveConfiguredProxy(cleanUrl, pOpts);
    const effectiveProxyMode = !useProxy ? 'direct' : await resolveConfiguredProxyMode(pOpts);
    const opaqueProxy = !hasCustomTransport && useProxy && proxyFetch && typeof proxyFetch.resolveProxyForUrl !== 'function';
    if ((proxyInfo || opaqueProxy) && (isExplicitLoopbackHost(host) || (net.isIP(host) && isPrivateOrReservedIp(host)))) {
      return failBlocked('ssrf_blocked', 'Blocked proxy target (SSRF protection)', 'provider_error', { now: true });
    }

    let pinnedIp = String(explicitPinnedIp || '').trim().replace(/^\[|\]$/g, ''), allowTunFakeIp = Boolean(explicitTunFakeIp);
    if (!pinnedIp && (!hasCustomTransport || typeof dnsLookup === 'function' || typeof validateUrlFn === 'function')) {
      const safety = await validator(cleanUrl, { dnsLookup: dnsLookup || undefined, skipDnsLookup: Boolean(skipDnsLookup), allowUnresolvedForProxy: Boolean(proxyInfo), proxyMode: effectiveProxyMode, networkInterfacesFn: networkInterfacesFn || undefined, platform: platform ?? undefined, allowInsecureHttp });
      const addrs = (Array.isArray(safety?.resolvedAddresses) ? safety.resolvedAddresses : []).map((a) => String(a || '').trim().replace(/^\[|\]$/g, '')).filter(Boolean);
      pinnedIp = (proxyInfo ? addrs.filter((a) => !isClashFakeIp(a)) : addrs)[0] || '';
      allowTunFakeIp = Boolean(safety?.tunFakeIp);
    }
    if (!hasCustomTransport && !opaqueProxy && !proxyInfo && net.isIP(pinnedIp) === 0 && !skipDnsLookup) {
      return failBlocked('ssrf_blocked', 'Blocked outbound request: no validated IP for DNS pinning', 'network_error', { now: true });
    }

    const reqInit = { ...init, redirect: 'error', signal: ctl.signal };
    const res = typeof transport === 'function' ? await transport(cleanUrl, reqInit, { pinnedIp, proxyInfo, protocol: proto })
      : typeof fetchImpl === 'function' ? await fetchImpl(cleanUrl, reqInit)
      : proxyInfo ? await fetchViaProxy(cleanUrl, reqInit, proxyInfo, { pinnedIp, allowInsecureHttp, allowPrivateIp: false, unresolvedForProxy: true, dnsLookup: dnsLookup || undefined, tlsOptions })
      : opaqueProxy ? await proxyFetch(cleanUrl, reqInit)
      : await fetchPinnedDirect(cleanUrl, reqInit, pinnedIp, { allowInsecureHttp, allowPrivateIp: pinnedIp === host && isLanModelEndpoint(cleanUrl, allowInsecureHttp), allowTunFakeIp, tlsOptions });

    resStatus = Number(res?.status || 0);
    if (resStatus >= 300 && resStatus < 400) {
      if (firstByteTimer !== null) { clearTimeout(firstByteTimer); firstByteTimer = null; }
      await Promise.resolve(res.body?.cancel?.()).catch(() => {});
      return failBlocked('ssrf_blocked', `Blocked redirect response (HTTP ${resStatus})`, 'provider_error', { now: true, fields: { status: resStatus } });
    }
    if (!res.ok) {
      if (firstByteTimer !== null) { clearTimeout(firstByteTimer); firstByteTimer = null; }
      const rawText = await readBoundedErrorBody(res, 8192).catch(() => ''), cls = classifyStreamError({ status: resStatus, error: rawText, secrets, proxyInfo });
      return { ok: false, status: resStatus, rawText, text: '', truncated: false, aborted: false, errorCode: cls.errorCode, error: cls.detail, detail: cls.detail, latencyMs: msElapsed() };
    }

    const decoder = new TextDecoder('utf-8', { fatal: false });
    let lineBuf = '', lineBufBytes = 0, eventName = '', dataLines = [], eventDataBytes = 0, rawBytes = 0, streamDone = false, sawDoneMarker = false;
    const raiseLimit = (msg) => { const err = mkErr(msg, { code: 'stream_too_large' }); ctl.abort(err); throw err; };
    const flushEvent = () => {
      const ev = eventName; eventName = '';
      const payload = dataLines.join('\n').trim(); dataLines = []; eventDataBytes = 0;
      if (!payload) { if (ev === 'error') throw mkErr('Upstream stream error', { code: 'provider_error' }); return false; }
      if (payload === '[DONE]') { sawDoneMarker = true; streamDone = true; return true; }
      let obj = null;
      try { obj = JSON.parse(payload); } catch { if (ev === 'error') throw mkErr(payload.slice(0, 200) || 'Upstream stream error', { code: 'provider_error' }); return false; }
      const { text: deltaText, done } = extractSseDelta(proto, ev, obj);
      const { finishReason: fr, promptBlocked } = extractSseFinishReason(proto, obj);
      if (fr) finishReason = fr;
      if (deltaText) {
        const remaining = charCap - acc.length;
        if (remaining <= 0) { truncated = true; streamDone = true; return true; }
        const piece = deltaText.length > remaining ? deltaText.slice(0, remaining) : deltaText;
        acc += piece;
        if (deltaText.length > remaining || acc.length >= charCap) { truncated = true; streamDone = true; }
        if (typeof onDelta === 'function' && piece) onDelta(piece, acc);
      }
      if (SAFETY_FINISH_REASONS.has(fr) || SAFETY_FINISH_REASONS.has(fr.toLowerCase()) || promptBlocked) {
        if (!finishReason && promptBlocked) finishReason = promptBlocked;
        safetyBlocked = true; streamDone = true; return true;
      }
      if (TRUNCATED_FINISH_REASONS.has(fr) || TRUNCATED_FINISH_REASONS.has(fr.toLowerCase())) { lengthTruncated = true; streamDone = true; return true; }
      if (done) { sawDoneMarker = true; streamDone = true; }
      else if (NORMAL_FINISH_REASONS.has(fr) || NORMAL_FINISH_REASONS.has(fr.toLowerCase())) sawDoneMarker = true;
      return streamDone;
    };
    const feedLine = (rawLine) => {
      const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
      if (line === '') flushEvent();
      else if (line.startsWith('event:')) eventName = line.slice(6).trim().toLowerCase();
      else if (line.startsWith('data:')) {
        const v = line.slice(5), item = v.startsWith(' ') ? v.slice(1) : v;
        eventDataBytes += Buffer.byteLength(item, 'utf8') + (dataLines.length > 0 ? 1 : 0);
        if (eventDataBytes > eventCap) raiseLimit(`Stream SSE event exceeded ${eventCap} bytes`);
        dataLines.push(item);
      }
    };
    const feedDecoded = (textChunk, isEof = false) => {
      if (textChunk) {
        let pos = 0;
        for (let nl = textChunk.indexOf('\n', pos); nl !== -1 && !streamDone; nl = textChunk.indexOf('\n', pos)) {
          const part = textChunk.slice(pos, nl);
          if (lineBufBytes + Buffer.byteLength(part, 'utf8') > lineCap) raiseLimit(`Stream SSE line exceeded ${lineCap} bytes`);
          const rawLine = lineBuf + part; lineBuf = ''; lineBufBytes = 0; feedLine(rawLine); pos = nl + 1;
        }
        if (!streamDone && pos < textChunk.length) {
          const tail = textChunk.slice(pos), tailBytes = Buffer.byteLength(tail, 'utf8');
          if (lineBufBytes + tailBytes > lineCap) raiseLimit(`Stream SSE line exceeded ${lineCap} bytes`);
          lineBuf += tail; lineBufBytes += tailBytes;
        }
      }
      if (isEof && !streamDone) {
        if (lineBuf) { feedLine(lineBuf); lineBuf = ''; lineBufBytes = 0; }
        if (dataLines.length > 0 || eventName === 'error') flushEvent();
      }
    };
    const pushChunk = (rawChunk) => {
      if (firstByteTimer !== null) { clearTimeout(firstByteTimer); firstByteTimer = null; }
      if (!rawChunk) return;
      rawBytes += typeof rawChunk === 'string' ? Buffer.byteLength(rawChunk, 'utf8') : Number(rawChunk.byteLength || 0);
      if (rawBytes > rawCap) raiseLimit(`Stream response exceeded ${rawCap} bytes`);
      feedDecoded(typeof rawChunk === 'string' ? rawChunk : decoder.decode(rawChunk, { stream: true }), false);
    };

    if (res.body && typeof res.body.getReader === 'function') {
      activeReader = res.body.getReader();
      let readerEof = false;
      try {
        while (!streamDone) {
          const { done, value } = await activeReader.read();
          if (done) { readerEof = true; break; }
          pushChunk(value);
          if (streamDone || ctl.signal.aborted) break;
        }
      } finally {
        if (!readerEof) await Promise.resolve(activeReader.cancel()).catch(() => {});
        try { activeReader.releaseLock(); } catch {}
        activeReader = null;
      }
    } else if (res.body && typeof res.body[Symbol.asyncIterator] === 'function') {
      for await (const chunk of res.body) { if (streamDone || ctl.signal.aborted) break; pushChunk(chunk); if (streamDone) break; }
    } else if (typeof res.body === 'string' || Buffer.isBuffer(res.body)) pushChunk(res.body);
    else if (typeof res.text === 'function') pushChunk(await res.text());

    if (ctl.signal.aborted && !streamDone) throw ctl.signal.reason || mkErr('Request aborted', { name: 'AbortError' });
    feedDecoded(decoder.decode(), true);

    if (safetyBlocked) return failIncomplete('provider_error', 'safety-blocked', 'prompt_enhancement_blocked');
    if (truncated || lengthTruncated) return failIncomplete('truncated', 'truncated', 'prompt_enhancement_truncated');
    const hasNormalFinish = Boolean(finishReason && (NORMAL_FINISH_REASONS.has(finishReason) || NORMAL_FINISH_REASONS.has(finishReason.toLowerCase())));
    if (!sawDoneMarker && !hasNormalFinish) return failIncomplete('provider_error', 'incomplete_stream', 'Stream ended unexpectedly before completion marker');
    return { ok: true, text: acc, truncated: false, aborted: false, ...(finishReason ? { finishReason } : {}), latencyMs: msElapsed() };
  } catch (err) {
    if (err?.code === 'stream_too_large') return failIncomplete('provider_error', 'stream_too_large', 'Stream response exceeded byte limit', { detail: err.message, withStatus: true });
    const isCancelled = extAborted && !timedOut && err?.name !== 'TimeoutError';
    const cls = classifyStreamError({ status: resStatus, error: err, aborted: isCancelled, timedOut: timedOut || err?.name === 'TimeoutError' || err?.code === 'ETIMEDOUT', secrets, proxyInfo });
    return { ok: false, text: acc, truncated: false, aborted: isCancelled, cancelled: isCancelled, errorCode: cls.errorCode, error: cls.detail, detail: cls.detail, ...(resStatus ? { status: resStatus } : {}), latencyMs: msElapsed() };
  } finally {
    clearTimers();
    if (signal) try { signal.removeEventListener('abort', onExternalAbort); } catch {}
    if (activeReader) { await Promise.resolve(activeReader.cancel()).catch(() => {}); try { activeReader.releaseLock(); } catch {} activeReader = null; }
  }
}
