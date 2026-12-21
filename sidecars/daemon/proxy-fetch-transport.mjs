// Pure Node >= 22 zero-dependency proxy URL, SSRF-guarded tunnel & pinned transport helpers.
// L3 sidecar leaf module: depends ONLY on Node builtins and src/security/net-guard.mjs (zero cycles).

import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { Readable, Transform } from 'node:stream';
import tls from 'node:tls';
import zlib from 'node:zlib';
import {
  BLOCKED_AI_PORTS, parseIpv4Octets, parseIpv6Hextets,
  isExplicitLoopbackHost, isBlockedSsrfHost, isClashFakeIp, isPrivateOrReservedIp,
  normalizePinnedAddresses, createPinnedLookup,
} from '../../src/security/net-guard.mjs';

export const DEFAULT_MAX_RESPONSE_BYTES = 64 * 1024 * 1024;
export const ALLOWED_PROXY_PROTOCOLS = new Set(['http:', 'https:', 'socks5:', 'socks5h:']);

const MAX_CONNECT_HEADER_BYTES = 16 * 1024;
const DEFAULT_HANDSHAKE_TIMEOUT_MS = 15_000;
const SOCKS5_DNS_LOOKUP_TIMEOUT_MS = 3_000;
const URL_USERINFO_RE = /([a-zA-Z][a-zA-Z0-9+.-]*:\/\/)[^@\s/"'<>]+@/gi;
const BASIC_AUTH_HEADER_RE = /((?:Proxy-)?Authorization\s*:\s*Basic\s+)[A-Za-z0-9+/=]{4,}/gi;
const SOCKS5_REP_ERRORS = Object.freeze({
  1: 'general SOCKS server failure', 2: 'connection not allowed by ruleset', 3: 'network unreachable',
  4: 'host unreachable', 5: 'connection refused', 6: 'TTL expired', 7: 'command not supported', 8: 'address type not supported',
});

export function redactProxySecrets(text, proxyInfo = null) {
  let out = String(text || '').replace(URL_USERINFO_RE, '$1***@').replace(BASIC_AUTH_HEADER_RE, '$1***REDACTED***');
  if (!proxyInfo || typeof proxyInfo !== 'object') return out;
  for (const part of [proxyInfo.username, proxyInfo.password]) {
    if (typeof part !== 'string' || !part) continue;
    if (part.length >= 3) out = out.split(part).join('***REDACTED***');
    try { const enc = encodeURIComponent(part); if (enc !== part && enc.length >= 3) out = out.split(enc).join('***REDACTED***'); } catch {}
  }
  if (proxyInfo.username || proxyInfo.password) {
    const b64 = Buffer.from(`${proxyInfo.username || ''}:${proxyInfo.password || ''}`, 'utf8').toString('base64');
    if (b64 && out.includes(b64)) out = out.split(b64).join('***REDACTED***');
  }
  return out;
}

export function redactProxyError(err, proxyInfo = null) {
  const clean = new Error(redactProxySecrets(err?.message || String(err || 'proxy_error'), proxyInfo));
  if (err && typeof err.code === 'string' && err.code) clean.code = err.code;
  if (err && typeof err.name === 'string' && err.name && err.name !== 'Error') clean.name = err.name;
  return clean;
}

function decodeCred(raw) {
  try { return decodeURIComponent(raw || ''); } catch { return raw || ''; }
}

export function validateProxyUrl(rawProxy) {
  const fail = (reason, error) => ({ ok: false, reason, error });
  const rawStr = String(rawProxy || '');
  if (/[\r\n\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(rawStr)) return fail('control-chars', 'Invalid proxy URL (control characters)');
  const s = rawStr.trim();
  if (!s) return { ok: true, proxy: null };
  if (/[\u0000-\u001f\u007f]/.test(s)) return fail('control-chars', 'Invalid proxy URL (control characters)');
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s)) {
    if (!/^(?:https?|socks5h?):\/\//i.test(s)) return fail('unsupported-protocol', 'Unsupported proxy protocol');
  } else if (s.includes('=') || /^[a-zA-Z][a-zA-Z0-9+.-]*:(?!\d+$)/.test(s)) {
    return fail('invalid-format', 'Invalid proxy URL format');
  }
  try {
    const u = new URL(/^(?:https?|socks5h?):\/\//i.test(s) ? s : `http://${s}`);
    if (!ALLOWED_PROXY_PROTOCOLS.has(u.protocol)) return fail('unsupported-protocol', `Unsupported proxy protocol: ${u.protocol}`);
    const hostname = u.hostname.replace(/^\[|\]$/g, '');
    if (!hostname || /[\u0000-\u001f\u007f\s=@/?#]/.test(hostname)) return fail('invalid-host', 'Invalid proxy host');
    if (isBlockedSsrfHost(hostname)) return fail('blocked-ssrf-host', 'Blocked proxy host (SSRF)');
    if (u.port && !/^\d{1,5}$/.test(u.port)) return fail('invalid-port', 'Invalid proxy port');
    const defaultPort = u.protocol === 'https:' ? 443 : u.protocol === 'socks5:' || u.protocol === 'socks5h:' ? 1080 : 80;
    const port = u.port ? Number(u.port) : defaultPort;
    if (!Number.isInteger(port) || port < 1 || port > 65535) return fail('invalid-port', 'Invalid proxy port');
    const username = decodeCred(u.username);
    const password = decodeCred(u.password);
    if (/[\u0000-\u001f\u007f]/.test(username) || /[\u0000-\u001f\u007f]/.test(password)) return fail('control-chars', 'Invalid proxy credentials');
    if ((u.protocol === 'socks5:' || u.protocol === 'socks5h:') && (Buffer.byteLength(username, 'utf8') > 255 || Buffer.byteLength(password, 'utf8') > 255)) {
      return fail('credentials-too-long', 'SOCKS5 credentials exceed 255-byte limit');
    }
    return { ok: true, proxy: { href: u.href, protocol: u.protocol, hostname, port, username, password } };
  } catch {
    return fail('invalid-url', 'Invalid proxy URL format');
  }
}

export function parseProxyUrl(rawProxy) {
  const res = validateProxyUrl(rawProxy);
  return res.ok ? res.proxy : null;
}

export function maskProxyUrl(rawProxy) {
  const parsed = parseProxyUrl(String(rawProxy || '').trim());
  if (!parsed) return '';
  const hostPart = parsed.hostname.includes(':') ? `[${parsed.hostname}]` : parsed.hostname;
  return parsed.username || parsed.password ? `${parsed.protocol}//***@${hostPart}:${parsed.port}` : `${parsed.protocol}//${hostPart}:${parsed.port}`;
}

export function maskDockProxyUrl(rawProxy) {
  const s = String(rawProxy || '').trim();
  if (!s) return '';
  const parsed = parseProxyUrl(s);
  if (!parsed) return '';
  const hostPart = parsed.hostname.includes(':') ? `[${parsed.hostname}]` : parsed.hostname;
  return parsed.username || parsed.password
    ? `${parsed.protocol}//\u2022\u2022\u2022\u2022@${hostPart}:${parsed.port}`
    : `${parsed.protocol}//${hostPart}:${parsed.port}`;
}

export function parseNoProxyList(rawList) {
  if (Array.isArray(rawList)) return rawList.map((s) => String(s || '').trim()).filter(Boolean);
  return String(rawList || '').split(/[,;\s]+/).map((s) => s.trim()).filter(Boolean);
}

export function isLoopbackOrLocalHost(rawHost) {
  const host = String(rawHost || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  if (!host || host.endsWith('.local') || isExplicitLoopbackHost(host)) return true;
  if (host.includes(':')) {
    const h = parseIpv6Hextets(host);
    if (h && h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff && (h[6] >> 8) === 127) return true;
  }
  return false;
}

function matchIpv4Cidr(host, rule) {
  const m = /^(\d{1,3}(?:\.\d{1,3}){0,3})\/(\d{1,2})$/.exec(rule);
  if (!m) return false;
  const hostOctets = parseIpv4Octets(host);
  const prefix = Number(m[2]);
  if (!hostOctets || !Number.isInteger(prefix) || prefix < 0 || prefix > 32) return false;
  const rawParts = m[1].split('.');
  while (rawParts.length < 4) rawParts.push('0');
  const ruleOctets = parseIpv4Octets(rawParts.join('.'));
  if (!ruleOctets) return false;
  const hostInt = (((hostOctets[0] << 24) >>> 0) | (hostOctets[1] << 16) | (hostOctets[2] << 8) | hostOctets[3]) >>> 0;
  const ruleInt = (((ruleOctets[0] << 24) >>> 0) | (ruleOctets[1] << 16) | (ruleOctets[2] << 8) | ruleOctets[3]) >>> 0;
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  return (hostInt & mask) === (ruleInt & mask);
}

function splitRuleHostPort(pat) {
  if (pat.startsWith('[')) {
    const closeIdx = pat.indexOf(']');
    if (closeIdx > 0) {
      const rest = pat.slice(closeIdx + 1);
      return { ruleHost: pat.slice(1, closeIdx), rulePort: rest.startsWith(':') && /^\d+$/.test(rest.slice(1)) ? Number(rest.slice(1)) : null };
    }
  }
  const c1 = pat.indexOf(':'), c2 = pat.lastIndexOf(':');
  if (c1 > 0 && c1 === c2 && /^\d+$/.test(pat.slice(c2 + 1))) return { ruleHost: pat.slice(0, c2), rulePort: Number(pat.slice(c2 + 1)) };
  return { ruleHost: pat, rulePort: null };
}

export function shouldBypassProxy(targetUrl, bypassEntries = []) {
  let parsed;
  try { parsed = targetUrl instanceof URL ? targetUrl : new URL(String(targetUrl || '')); } catch { return true; }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  const targetPort = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
  if (isLoopbackOrLocalHost(host)) return true;
  for (const rawEntry of parseNoProxyList(bypassEntries)) {
    if (!rawEntry || rawEntry.length > 256) continue;
    const pat = rawEntry.toLowerCase();
    if (pat === '*') return true;
    if (pat === '<local>') { if (!host.includes('.')) return true; continue; }
    if (pat.includes('/') && matchIpv4Cidr(host, pat)) return true;
    const { ruleHost: rawRuleHost, rulePort } = splitRuleHostPort(pat);
    if (rulePort !== null && rulePort !== targetPort) continue;
    const ruleHost = rawRuleHost.replace(/^\[|\]$/g, '').replace(/\.$/, '');
    if (!ruleHost) continue;
    if (ruleHost.includes('*')) {
      const esc = ruleHost.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*+/g, '.*');
      if (new RegExp(`^${esc}$`, 'i').test(host)) return true;
    } else if (ruleHost.startsWith('.')) {
      const sfx = ruleHost.slice(1);
      if (sfx && (host === sfx || host.endsWith(`.${sfx}`))) return true;
    } else if (net.isIP(ruleHost)) { if (host === ruleHost) return true; }
    else if (host === ruleHost || host.endsWith(`.${ruleHost}`)) return true;
  }
  return false;
}

function normalizeProxyRequestHeaders(rawHeaders) {
  const out = {};
  if (!rawHeaders) return out;
  const entries = typeof rawHeaders.forEach === 'function'
    ? (() => { const a = []; rawHeaders.forEach((v, k) => a.push([k, v])); return a; })()
    : Array.isArray(rawHeaders) ? rawHeaders : Object.entries(rawHeaders);
  for (const [k, v] of entries) {
    if (v === undefined || v === null) continue;
    const key = String(k).trim(), val = String(v);
    if (key && !/[\r\n\0]/.test(key) && !/[\r\n\0]/.test(val)) out[key] = val;
  }
  return out;
}

const hasHeaderIgnoreCase = (headersObj, targetLower) => Object.keys(headersObj).some((k) => k.toLowerCase() === targetLower);

export function extractConfiguredProxy(cfg) {
  if (!cfg || typeof cfg !== 'object') return { disabled: false, proxy: null };
  if (cfg.proxyMode === 'direct' || cfg.thoughtProxyEnabled === false) return { disabled: true, proxy: null };
  if (cfg.proxyMode !== undefined && cfg.proxyMode !== 'custom') return { disabled: false, proxy: null };
  const raw = typeof cfg.customProxyUrl === 'string' && cfg.customProxyUrl.trim()
    ? cfg.customProxyUrl
    : typeof cfg.thoughtProxyUrl === 'string' && cfg.thoughtProxyUrl.trim() ? cfg.thoughtProxyUrl : '';
  return { disabled: false, proxy: raw ? parseProxyUrl(raw) || null : null };
}

export async function resolveSocks5ConnectHost(proxyInfo, targetHost, signal, dnsLookup) {
  if (proxyInfo.protocol !== 'socks5:' || net.isIP(targetHost)) return targetHost;
  if (signal?.aborted) throw new Error('Request aborted');
  const lookupFn = typeof dnsLookup === 'function' ? dnsLookup : dns.promises.lookup;
  let lookupResult = null, timer = null;
  try {
    const p = Promise.resolve().then(() => lookupFn(targetHost, { all: true, verbatim: true }));
    p.catch(() => {});
    lookupResult = await Promise.race([p, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('DNS lookup timeout')), SOCKS5_DNS_LOOKUP_TIMEOUT_MS);
      if (timer.unref) timer.unref();
    })]);
  } catch (err) {
    if (err?.code === 'ENOTFOUND' || err?.code === 'EAI_AGAIN') return targetHost;
    throw err;
  } finally { if (timer) clearTimeout(timer); }
  if (signal?.aborted) throw new Error('Request aborted');
  const list = (Array.isArray(lookupResult) ? lookupResult : [lookupResult])
    .map((x) => (typeof x === 'string' ? x : x?.address || '')).filter((ip) => ip && net.isIP(ip) !== 0);
  if (list.length === 0) throw new Error('SOCKS5 DNS resolution returned no valid IP');
  const usable = [];
  for (const ip of list) {
    if (isClashFakeIp(ip)) continue;
    if (isBlockedSsrfHost(ip) || isPrivateOrReservedIp(ip)) throw new Error('Blocked target host for proxy request (SSRF protection)');
    usable.push(ip);
  }
  return usable[0] || targetHost;
}

function buildSocks5ConnectRequest(targetHost, targetPort) {
  const ipVer = net.isIP(targetHost);
  let addr;
  if (ipVer === 4) {
    const oct = parseIpv4Octets(targetHost);
    if (!oct) throw new Error('Invalid SOCKS5 IPv4');
    addr = Buffer.from([0x01, ...oct]);
  } else if (ipVer === 6) {
    const hex = parseIpv6Hextets(targetHost);
    if (!hex) throw new Error('Invalid SOCKS5 IPv6');
    addr = Buffer.alloc(17);
    addr[0] = 0x04;
    for (let i = 0; i < 8; i++) addr.writeUInt16BE(hex[i], 1 + i * 2);
  } else {
    const hb = Buffer.from(targetHost, 'utf8');
    if (hb.length < 1 || hb.length > 255) throw new Error('Invalid SOCKS5 domain');
    addr = Buffer.concat([Buffer.from([0x03, hb.length]), hb]);
  }
  return Buffer.concat([Buffer.from([0x05, 0x01, 0x00]), addr, Buffer.from([(targetPort >> 8) & 0xff, targetPort & 0xff])]);
}

function runTunnelHandshake(socket, { connectEvent = 'connect', signal, timeoutMs, timeoutMsg, prematureMsg, proxyInfo, onReady, onChunk }) {
  return new Promise((resolve, reject) => {
    let settled = false, timer = null;
    const cleanup = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      socket.removeListener(connectEvent, onConnect).removeListener('data', onData).removeListener('error', fail)
        .removeListener('end', onClose).removeListener('close', onClose);
      if (signal?.removeEventListener) try { signal.removeEventListener('abort', onAbort); } catch {}
    };
    const fail = (err) => {
      if (settled) return;
      settled = true; cleanup(); socket.on('error', () => {});
      try { socket.destroy(); } catch {}
      reject(redactProxyError(err, proxyInfo));
    };
    const succeed = (rem) => {
      if (settled) return;
      settled = true; cleanup();
      socket.on('error', (err) => { if (!socket.__opHandoverErr) socket.__opHandoverErr = err; });
      socket.pause();
      if (rem?.length > 0) socket.unshift(rem);
      resolve(socket);
    };
    const onAbort = () => fail(new Error('Request aborted'));
    const onClose = () => fail(new Error(prematureMsg));
    const onConnect = () => { if (!settled) onReady(fail); };
    const onData = (c) => { if (!settled) onChunk(c, fail, succeed); };

    timer = setTimeout(() => fail(new Error(timeoutMsg)), timeoutMs);
    if (timer.unref) timer.unref();
    if (signal?.addEventListener) signal.addEventListener('abort', onAbort, { once: true });
    socket.once(connectEvent, onConnect).on('data', onData).once('error', fail).once('end', onClose).once('close', onClose);
  });
}

export function openSocks5Tunnel(proxyInfo, targetHost, targetPort, signal, timeoutMs) {
  if (signal?.aborted) return Promise.reject(new Error('Request aborted'));
  if (!targetHost || /[\u0000-\u001f\u007f\s]/.test(targetHost) || !Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535) {
    return Promise.reject(new Error('Invalid SOCKS5 target'));
  }
  const hasAuth = Boolean(proxyInfo.username || proxyInfo.password);
  const userBuf = hasAuth ? Buffer.from(proxyInfo.username || '', 'utf8') : Buffer.alloc(0);
  const passBuf = hasAuth ? Buffer.from(proxyInfo.password || '', 'utf8') : Buffer.alloc(0);
  if (userBuf.length > 255 || passBuf.length > 255) return Promise.reject(new Error('SOCKS5 credentials exceed 255B'));
  let connectReq;
  try { connectReq = buildSocks5ConnectRequest(targetHost, targetPort); } catch (err) { return Promise.reject(err); }

  const socket = net.connect({ host: proxyInfo.hostname, port: proxyInfo.port });
  let stage = 'greeting', needTail = 0, rxBuf = Buffer.alloc(0);
  return runTunnelHandshake(socket, {
    signal, timeoutMs, proxyInfo, timeoutMsg: 'SOCKS5 handshake timed out', prematureMsg: 'SOCKS5 proxy closed during handshake',
    onReady: () => socket.write(hasAuth ? Buffer.from([0x05, 0x02, 0x00, 0x02]) : Buffer.from([0x05, 0x01, 0x00])),
    onChunk: (chunk, fail, succeed) => {
      rxBuf = rxBuf.length ? Buffer.concat([rxBuf, chunk]) : Buffer.from(chunk);
      if (rxBuf.length > 4096) return fail(new Error('SOCKS5 handshake exceeded size limit'));
      while (true) {
        if (stage === 'greeting') {
          if (rxBuf.length < 2) return;
          const [ver, method] = rxBuf; rxBuf = rxBuf.subarray(2);
          if (ver !== 0x05) return fail(new Error(`Invalid SOCKS5 version: ${ver}`));
          if (method === 0x00) { stage = 'connect-head'; socket.write(connectReq); }
          else if (method === 0x02) {
            if (!hasAuth) return fail(new Error('SOCKS5 proxy requires auth'));
            stage = 'auth';
            socket.write(Buffer.concat([Buffer.from([0x01, userBuf.length]), userBuf, Buffer.from([passBuf.length]), passBuf]));
          } else return fail(new Error(`SOCKS5 auth rejected (0x${method.toString(16)})`));
        } else if (stage === 'auth') {
          if (rxBuf.length < 2) return;
          const [authVer, status] = rxBuf; rxBuf = rxBuf.subarray(2);
          if (authVer !== 0x01 || status !== 0x00) return fail(new Error(`SOCKS5 auth failed (${status})`));
          stage = 'connect-head'; socket.write(connectReq);
        } else if (stage === 'connect-head') {
          if (rxBuf.length < 4) return;
          const [ver, rep, , atyp] = rxBuf; rxBuf = rxBuf.subarray(4);
          if (ver !== 0x05) return fail(new Error(`Invalid SOCKS5 reply version: ${ver}`));
          if (rep !== 0x00) return fail(new Error(`SOCKS5 CONNECT rejected (${SOCKS5_REP_ERRORS[rep] || `0x${rep.toString(16)}`})`));
          if (atyp === 0x01) { needTail = 6; stage = 'connect-tail'; }
          else if (atyp === 0x04) { needTail = 18; stage = 'connect-tail'; }
          else if (atyp === 0x03) stage = 'connect-domain-len';
          else return fail(new Error(`Unsupported SOCKS5 ATYP: 0x${atyp.toString(16)}`));
        } else if (stage === 'connect-domain-len') {
          if (rxBuf.length < 1) return;
          needTail = rxBuf[0] + 2; rxBuf = rxBuf.subarray(1); stage = 'connect-tail';
        } else {
          if (rxBuf.length < needTail) return;
          return succeed(rxBuf.subarray(needTail));
        }
      }
    },
  });
}

export function openConnectTunnel(proxyInfo, authority, proxyAuthHeader, signal, timeoutMs, tlsOptions) {
  if (signal?.aborted) return Promise.reject(new Error('Request aborted'));
  if (!authority || /[\r\n\0\s]/.test(authority)) return Promise.reject(new Error('Invalid CONNECT target authority'));
  const isHttpsProxy = proxyInfo.protocol === 'https:';
  const socket = isHttpsProxy
    ? tls.connect({ host: proxyInfo.hostname, port: proxyInfo.port, servername: net.isIP(proxyInfo.hostname) ? undefined : proxyInfo.hostname, ...(tlsOptions || {}), rejectUnauthorized: true })
    : net.connect({ host: proxyInfo.hostname, port: proxyInfo.port });
  let headerBuf = Buffer.alloc(0);

  return runTunnelHandshake(socket, {
    connectEvent: isHttpsProxy ? 'secureConnect' : 'connect',
    signal, timeoutMs, proxyInfo, timeoutMsg: 'Proxy CONNECT timed out', prematureMsg: 'Proxy closed during CONNECT',
    onReady: () => {
      const lines = [`CONNECT ${authority} HTTP/1.1`, `Host: ${authority}`, 'Proxy-Connection: Keep-Alive'];
      if (proxyAuthHeader) lines.push(`Proxy-Authorization: ${proxyAuthHeader}`);
      socket.write(`${lines.join('\r\n')}\r\n\r\n`);
    },
    onChunk: (chunk, fail, succeed) => {
      headerBuf = headerBuf.length ? Buffer.concat([headerBuf, chunk]) : Buffer.from(chunk);
      let sepIdx = headerBuf.indexOf('\r\n\r\n'), sepLen = 4;
      if (sepIdx === -1) { sepIdx = headerBuf.indexOf('\n\n'); sepLen = 2; }
      if (sepIdx === -1) { if (headerBuf.length > MAX_CONNECT_HEADER_BYTES) fail(new Error('CONNECT header too large')); return; }
      const statusLine = headerBuf.subarray(0, sepIdx).toString('latin1').split(/\r?\n/)[0] || '';
      const m = /^HTTP\/\d\.\d\s+(\d{3})(?:\s+(.*))?$/i.exec(statusLine.trim());
      const code = m ? Number(m[1]) : 0;
      if (code !== 200) return fail(new Error(`Proxy CONNECT rejected (HTTP ${code || 'invalid'}${m?.[2] ? ` ${m[2].trim()}` : ''})`));
      succeed(headerBuf.subarray(sepIdx + sepLen));
    },
  });
}

export function buildDecodedBodyStream(incomingRes, maxBytes) {
  const enc = String(incomingRes.headers['content-encoding'] || '').trim().toLowerCase();
  const decompressor = enc === 'gzip' || enc === 'x-gzip' ? zlib.createGunzip({ maxOutputLength: maxBytes })
    : enc === 'deflate' ? zlib.createInflate({ maxOutputLength: maxBytes })
    : enc === 'br' ? zlib.createBrotliDecompress({ maxOutputLength: maxBytes }) : null;
  if (!decompressor) return { streamForBody: incomingRes, decompressor: null };

  let totalBytes = 0;
  const limiter = new Transform({
    transform(chunk, _encoding, cb) {
      totalBytes += chunk.byteLength;
      if (totalBytes > maxBytes) {
        const err = new Error(`Decompressed response exceeded ${maxBytes} bytes`);
        if (!decompressor.destroyed) decompressor.destroy(err);
        if (!incomingRes.destroyed) incomingRes.destroy();
        return cb(err);
      }
      cb(null, chunk);
    },
  });
  incomingRes.on('error', (err) => { if (!decompressor.destroyed) decompressor.destroy(err); if (!limiter.destroyed) limiter.destroy(err); });
  decompressor.on('error', (err) => { if (!limiter.destroyed) limiter.destroy(err); });
  const streamForBody = incomingRes.pipe(decompressor).pipe(limiter);
  streamForBody.once('close', () => { if (!decompressor.destroyed) decompressor.destroy(); });
  return { streamForBody, decompressor };
}

export function buildProxyResponse(incomingRes, streamForBody, status, maxBytes, cleanupAbort) {
  const headers = new Headers();
  for (const [k, v] of Object.entries(incomingRes.headers || {})) {
    if (v === undefined) continue;
    if (Array.isArray(v)) v.forEach((item) => headers.append(k, String(item)));
    else headers.append(k, String(v));
  }
  const webBody = Readable.toWeb(streamForBody);
  let consumed = false;
  const readAllBuffer = async () => {
    if (consumed) throw new Error('Body already consumed');
    consumed = true;
    const reader = webBody.getReader(), chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        total += buf.byteLength;
        if (total > maxBytes) { try { await reader.cancel(); } catch {} throw new Error(`Response exceeded ${maxBytes} bytes`); }
        chunks.push(buf);
      }
    } finally { try { reader.releaseLock(); } catch {} cleanupAbort(); }
    return Buffer.concat(chunks, total);
  };
  return {
    ok: status >= 200 && status < 300, status, statusText: String(incomingRes.statusMessage || ''), headers, body: webBody,
    async arrayBuffer() { const b = await readAllBuffer(); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); },
    async text() { return (await readAllBuffer()).toString('utf8'); },
    async json() { return JSON.parse((await readAllBuffer()).toString('utf8')); },
  };
}

function encodeBodyBuffer(rawBody) {
  if (rawBody === undefined || rawBody === null) return null;
  if (typeof rawBody === 'string') return Buffer.from(rawBody, 'utf8');
  if (Buffer.isBuffer(rawBody)) return rawBody;
  if (ArrayBuffer.isView(rawBody)) return Buffer.from(rawBody.buffer, rawBody.byteOffset, rawBody.byteLength);
  return Buffer.from(String(rawBody), 'utf8');
}

function destroyResources(list) {
  for (const s of list) { if (s) { s.on?.('error', () => {}); if (!s.destroyed) try { s.destroy(); } catch {} } }
}

function parseTargetAndHeaders(urlStr, init) {
  let target;
  try { target = new URL(String(urlStr || '')); } catch { throw new Error('Invalid request URL'); }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') throw new Error(`Unsupported protocol: ${target.protocol}`);
  const targetHost = target.hostname.replace(/^\[|\]$/g, '');
  const defaultPort = target.protocol === 'https:' ? 443 : 80;
  const targetPort = target.port ? Number(target.port) : defaultPort;
  if (!targetHost || /[\r\n\0\s]/.test(targetHost) || !Number.isInteger(targetPort) || targetPort < 1 || targetPort > 65535) {
    throw new Error('Invalid target host or port');
  }
  if (isBlockedSsrfHost(targetHost)) throw new Error('Blocked target host (SSRF)');
  if (BLOCKED_AI_PORTS.has(targetPort)) throw new Error(`Blocked target port: ${targetPort}`);
  const reqHeaders = normalizeProxyRequestHeaders(init?.headers);
  const formattedHost = targetHost.includes(':') ? `[${targetHost}]` : targetHost;
  if (!hasHeaderIgnoreCase(reqHeaders, 'host')) reqHeaders.Host = targetPort === defaultPort ? formattedHost : `${formattedHost}:${targetPort}`;
  if (!hasHeaderIgnoreCase(reqHeaders, 'accept-encoding')) reqHeaders['Accept-Encoding'] = 'identity';
  if (!hasHeaderIgnoreCase(reqHeaders, 'connection')) reqHeaders.Connection = 'close';
  const bodyBuf = encodeBodyBuffer(init?.body);
  if (bodyBuf && !hasHeaderIgnoreCase(reqHeaders, 'content-length')) reqHeaders['Content-Length'] = String(bodyBuf.byteLength);
  return { target, targetHost, targetPort, formattedHost, reqHeaders, bodyBuf };
}

function dispatchNodeHttpRequest({ init, bodyBuf, maxBytes, formatErr, getExtraResources, createRequest }) {
  const signal = init?.signal || null;
  const safeFormat = typeof formatErr === 'function' ? formatErr : (err) => err;
  return new Promise((resolve, reject) => {
    let settled = false, activeReq = null, activeIncomingRes = null, activeBodyStream = null, decompressorRef = null, abortAttached = false;
    const extras = () => (typeof getExtraResources === 'function' ? getExtraResources() : []);
    const destroyTransport = () => destroyResources([activeIncomingRes, activeReq, ...extras()]);
    const destroyAll = (err = null) => {
      if (activeBodyStream && !activeBodyStream.destroyed) {
        activeBodyStream.on?.('error', () => {});
        try { activeBodyStream.destroy(err || undefined); } catch {}
      }
      destroyResources([decompressorRef, activeIncomingRes, activeReq, ...extras()]);
    };
    const cleanupAbort = () => { if (abortAttached && signal?.removeEventListener) { abortAttached = false; try { signal.removeEventListener('abort', onAbort); } catch {} } };
    const failBeforeResponse = (err) => { if (!settled) { settled = true; cleanupAbort(); destroyAll(); reject(safeFormat(err)); } };
    const makeAbortErr = () => (signal?.reason?.name === 'TimeoutError' ? signal.reason : new Error('Request aborted'));
    const onAbort = () => { const err = makeAbortErr(); if (!settled) failBeforeResponse(err); else { cleanupAbort(); destroyAll(err); } };
    if (signal) {
      if (signal.aborted) return failBeforeResponse(makeAbortErr());
      if (signal.addEventListener) { signal.addEventListener('abort', onAbort, { once: true }); abortAttached = true; }
    }
    const onResponse = (incomingRes) => {
      if (settled) { incomingRes.on('error', () => {}); incomingRes.destroy(); return; }
      activeIncomingRes = incomingRes;
      const status = Number(incomingRes.statusCode) || 0;
      if ((init?.redirect || 'error') !== 'manual' && status >= 300 && status < 400) return failBeforeResponse(new Error(`Redirect blocked (HTTP ${status})`));
      const { streamForBody, decompressor } = buildDecodedBodyStream(incomingRes, maxBytes);
      decompressorRef = decompressor; activeBodyStream = streamForBody;
      streamForBody.once('end', () => { cleanupAbort(); setImmediate(destroyTransport); });
      streamForBody.once('close', () => { cleanupAbort(); destroyAll(); });
      settled = true;
      resolve(buildProxyResponse(incomingRes, streamForBody, status, maxBytes, cleanupAbort));
    };
    try { activeReq = createRequest(onResponse); } catch (err) { return failBeforeResponse(err); }
    activeReq.on('error', (err) => {
      if (!settled) failBeforeResponse(err);
      else if (activeBodyStream && !activeBodyStream.destroyed) activeBodyStream.destroy(safeFormat(err));
    });
    if (bodyBuf?.byteLength > 0) activeReq.write(bodyBuf);
    activeReq.end();
  });
}

export async function fetchViaProxy(urlStr, init = {}, proxyInfo, opts = {}) {
  const signal = init?.signal || null;
  if (signal?.aborted) throw new Error('Request aborted');
  const { target, targetHost, targetPort, formattedHost, reqHeaders, bodyBuf } = parseTargetAndHeaders(urlStr, init);

  if (opts.allowInsecureHttp === false && target.protocol === 'http:' && !isExplicitLoopbackHost(targetHost)) {
    throw new Error('Plain HTTP requires allowInsecureHttp');
  }
  if (!isExplicitLoopbackHost(targetHost) && net.isIP(targetHost) && (isClashFakeIp(targetHost) || (opts.allowPrivateIp === false && isPrivateOrReservedIp(targetHost)))) {
    throw new Error('Blocked target host for proxy request (SSRF protection)');
  }

  const cleanPin = String(opts.pinnedIp || '').replace(/^\[|\]$/g, '').trim();
  let validPin = '';
  if (cleanPin) {
    if (net.isIP(cleanPin) === 0) throw new Error('Invalid pinned IP address');
    if (isBlockedSsrfHost(cleanPin) || (opts.allowPrivateIp === false && isPrivateOrReservedIp(cleanPin))) {
      throw new Error('Blocked target host for proxy request (SSRF protection)');
    }
    validPin = !isBlockedSsrfHost(cleanPin) && !isPrivateOrReservedIp(cleanPin) ? cleanPin : '';
  }
  const pinAuthHost = validPin ? (validPin.includes(':') ? `[${validPin}]` : validPin) : '';

  const method = String(init?.method || 'GET').toUpperCase(), isHttpsTarget = target.protocol === 'https:';
  const isSocks5 = proxyInfo.protocol === 'socks5:' || proxyInfo.protocol === 'socks5h:';
  const proxyAuthHeader = !isSocks5 && (proxyInfo.username || proxyInfo.password)
    ? `Basic ${Buffer.from(`${proxyInfo.username}:${proxyInfo.password}`, 'utf8').toString('base64')}` : '';
  const connectTimeoutMs = Math.max(100, Number(opts.connectTimeoutMs) || DEFAULT_HANDSHAKE_TIMEOUT_MS);
  const socks5TimeoutMs = Math.max(100, Number(opts.socks5TimeoutMs) || DEFAULT_HANDSHAKE_TIMEOUT_MS);
  const maxBytes = Math.max(1024, Number(opts.maxResponseBytes) || DEFAULT_MAX_RESPONSE_BYTES);
  const tlsOptions = opts.tlsOptions || null;

  let tunnelSocket = null, tlsSocket = null;
  if (isSocks5) {
    const socksConnectHost = validPin || (opts.unresolvedForProxy ? targetHost : await resolveSocks5ConnectHost(proxyInfo, targetHost, signal, opts.dnsLookup));
    tunnelSocket = await openSocks5Tunnel(proxyInfo, socksConnectHost, targetPort, signal, socks5TimeoutMs);
  } else if (isHttpsTarget) {
    tunnelSocket = await openConnectTunnel(proxyInfo, `${pinAuthHost || formattedHost}:${targetPort}`, proxyAuthHeader, signal, connectTimeoutMs, tlsOptions);
  }
  if (tunnelSocket && (tunnelSocket.__opHandoverErr || tunnelSocket.destroyed)) {
    const err = tunnelSocket.__opHandoverErr || new Error('Proxy tunnel closed');
    try { tunnelSocket.destroy(); } catch {}
    throw redactProxyError(err, proxyInfo);
  }

  return await dispatchNodeHttpRequest({
    init, bodyBuf, maxBytes,
    formatErr: (err) => redactProxyError(err, proxyInfo),
    getExtraResources: () => [tlsSocket, tunnelSocket],
    createRequest: (onResponse) => {
      if (isHttpsTarget || isSocks5) {
        return http.request({
          host: targetHost, port: targetPort, method, path: `${target.pathname || '/'}${target.search || ''}`, headers: reqHeaders,
          createConnection: () => {
            if (!isHttpsTarget) { process.nextTick(() => { if (tunnelSocket && !tunnelSocket.destroyed) tunnelSocket.resume(); }); return tunnelSocket; }
            tlsSocket = tls.connect({ socket: tunnelSocket, servername: net.isIP(targetHost) ? undefined : targetHost, ...(tlsOptions || {}), rejectUnauthorized: true });
            tlsSocket.once('close', () => { if (tunnelSocket && !tunnelSocket.destroyed) tunnelSocket.destroy(); });
            return tlsSocket;
          },
        }, onResponse);
      }
      const httpHeaders = { ...reqHeaders };
      if (proxyAuthHeader && !hasHeaderIgnoreCase(httpHeaders, 'proxy-authorization')) httpHeaders['Proxy-Authorization'] = proxyAuthHeader;
      const reqFn = proxyInfo.protocol === 'https:' ? https.request : http.request;
      return reqFn({
        host: proxyInfo.hostname, port: proxyInfo.port, method, path: target.href, headers: httpHeaders, agent: false,
        ...(proxyInfo.protocol === 'https:' ? { servername: net.isIP(proxyInfo.hostname) ? '' : proxyInfo.hostname, ...(tlsOptions || {}), rejectUnauthorized: true } : {}),
      }, onResponse);
    },
  });
}

export async function fetchPinnedDirect(targetUrl, init = {}, pinnedIp, opts = {}) {
  const signal = init?.signal || null;
  if (signal?.aborted) throw new Error('Request aborted');
  const { target, targetHost, targetPort, reqHeaders, bodyBuf } = parseTargetAndHeaders(targetUrl, init);

  if (opts.allowInsecureHttp === false && target.protocol === 'http:' && !isExplicitLoopbackHost(targetHost)) {
    throw new Error('Plain HTTP requires allowInsecureHttp');
  }
  const cleanIp = String(pinnedIp || '').replace(/^\[|\]$/g, '').trim();
  if (!cleanIp || net.isIP(cleanIp) === 0) throw new Error('Invalid pinned IP address');
  if (net.isIP(targetHost) !== 0 && isClashFakeIp(targetHost)) {
    throw new Error('Blocked target host (SSRF)');
  }
  const pinnedList = normalizePinnedAddresses(
    Array.isArray(opts.pinnedAddresses) && opts.pinnedAddresses.length > 0 ? [cleanIp, ...opts.pinnedAddresses] : [cleanIp]
  );
  for (const { address } of pinnedList) {
    if (isBlockedSsrfHost(address)) throw new Error('Blocked target host (SSRF)');
    const tunFakeIpOk = opts.allowTunFakeIp === true && net.isIP(targetHost) === 0 && isClashFakeIp(address);
    if (opts.allowPrivateIp === false && !isExplicitLoopbackHost(targetHost) && isPrivateOrReservedIp(address) && !tunFakeIpOk) {
      throw new Error('Blocked target host (SSRF)');
    }
  }

  const method = String(init?.method || 'GET').toUpperCase(), isHttps = target.protocol === 'https:';
  const reqFn = isHttps ? https.request : http.request;
  const servername = net.isIP(targetHost) ? '' : targetHost;
  const maxBytes = Math.max(1024, Number(opts.maxResponseBytes) || DEFAULT_MAX_RESPONSE_BYTES);
  const tlsOptions = opts.tlsOptions || null;
  const multi = pinnedList.length > 1 && net.isIP(targetHost) === 0;

  return await dispatchNodeHttpRequest({
    init, bodyBuf, maxBytes,
    createRequest: (onResponse) => reqFn({
      ...(multi
        ? { hostname: targetHost, lookup: createPinnedLookup(pinnedList), autoSelectFamily: true, autoSelectFamilyAttemptTimeout: 250 }
        : { host: cleanIp }),
      port: targetPort, method, path: `${target.pathname || '/'}${target.search || ''}`, headers: reqHeaders, agent: false,
      ...(isHttps ? { servername, ...(tlsOptions || {}), rejectUnauthorized: true } : {}),
    }, onResponse),
  });
}
