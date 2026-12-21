// Pure Node ZIP archive validation/parsing & trusted HTTPS fetch helpers for DLC packages
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createProxyFetch } from '../../sidecars/daemon/proxy-fetch.mjs';
import { verifyOutboundUrlSafety } from '../security/net-guard.mjs';
import { DLC_PARADIGM_REGISTRY, MAX_DLC_FILE_COUNT, MAX_DLC_UNCOMPRESSED_BYTES, isDlcExtensionAllowed, isOfficialSignedTheme } from './dlc-paradigm.mjs';

export { MAX_DLC_FILE_COUNT, MAX_DLC_UNCOMPRESSED_BYTES } from './dlc-paradigm.mjs';

export const UA = 'Obsidian-Prism-DlcManager';
export const MAX_DLC_ZIP_BYTES = 64 * 1024 * 1024;
export const MAX_DLC_MANIFEST_BYTES = 512 * 1024;
export const DEFAULT_DLC_MANIFEST_TIMEOUT_MS = 6_000;
export const DEFAULT_DLC_ZIP_TIMEOUT_MS = 90_000;
export const MAX_REDIRECTS = 5;

export const BLOCKED_DLC_EXTENSIONS = Object.freeze([
  '.exe', '.dll', '.so', '.dylib', '.cmd', '.bat', '.ps1', '.sh', '.vbs', '.msi', '.com', '.scr', '.node', '.cjs', '.mjs',
]);
export const ENGINE_DLC_ALLOWED_EXTENSIONS = DLC_PARADIGM_REGISTRY['engine-dlc'].allowedExtensions;

export const TRUSTED_DLC_HOSTS = Object.freeze([
  'rmvdesi.github.io', 'github.com', 'raw.githubusercontent.com',
  'objects.githubusercontent.com', 'release-assets.githubusercontent.com', 'github-releases.githubusercontent.com',
]);
const TRUSTED_HOST_SET = new Set(TRUSTED_DLC_HOSTS);
const REDIRECT_ONLY_CDN_HOSTS = new Set(TRUSTED_DLC_HOSTS.slice(3));
const HOST_PREFIX_ALLOWLIST = Object.freeze({
  'rmvdesi.github.io': ['/obsidian-prism/', '/prism-periodic-console/', '/prism-borealis-console/', '/borealis/'],
  'github.com': ['/rmvdesi/obsidian-prism/', '/rmvdesi/prism-periodic-console/', '/rmvdesi/prism-borealis-console/', '/rmvdesi/borealis/'],
  'raw.githubusercontent.com': ['/rmvdesi/obsidian-prism/', '/rmvdesi/prism-periodic-console/', '/rmvdesi/prism-borealis-console/', '/rmvdesi/borealis/'],
});

const EXPLICIT_PORT_RE = /^https:\/\/[^/?#]*:\d+(?:[/?#]|$)/i;
const ENCODED_TRAVERSAL_RE = /(?:%2e|%5c|%00)/i;
const WIN_BAD_SEG_RE = /[<>:"|?*]/;
const WIN_RESERVED_RE = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

const fail = (error, extra) => (extra ? { ok: false, error, ...extra } : { ok: false, error });
export const cancelRes = async (res) => { try { await res?.body?.cancel?.(); } catch {} };

let crcTable = null;
function computeCrc32(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let j = 0; j < 8; j += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[i] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) crc = crcTable[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function getHeaderVal(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') return String(headers.get(name) || '');
  const low = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) if (k.toLowerCase() === low) return String(v || '');
  return '';
}

export function isTrustedDlcUrl(rawUrl, opts = {}) {
  const s = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!s || s.length > 4096 || /[\x00-\x1f\x7f\s\\]/.test(s) || EXPLICIT_PORT_RE.test(s)) return false;
  let u;
  try { u = new URL(s); } catch { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  const host = u.hostname.toLowerCase();
  if (!TRUSTED_HOST_SET.has(host)) return false;
  if (REDIRECT_ONLY_CDN_HOSTS.has(host) && opts?.allowRedirectCdn !== true) return false;
  const pStart = s.indexOf('/', s.indexOf('://') + 3);
  if (pStart < 0) return false;
  const rawPath = s.slice(pStart).split(/[?#]/)[0];
  if (ENCODED_TRAVERSAL_RE.test(rawPath) || rawPath.split('/').some((seg) => seg === '..' || seg === '.')) return false;
  if (!u.pathname || u.pathname.includes('\\') || u.pathname.includes('\0') || u.pathname.split('/').some((seg) => seg === '..' || seg === '.')) return false;
  if (REDIRECT_ONLY_CDN_HOSTS.has(host)) return u.pathname.length > 1;
  const prefixes = HOST_PREFIX_ALLOWLIST[host];
  return Array.isArray(prefixes) && prefixes.some((pre) => u.pathname.toLowerCase().startsWith(pre) && u.pathname.length > pre.length);
}

function validateZipEntryPathInternal(rawName, { isDir = false, kind = 'ui-addon', checkExtension = true, allowThemeJs = false } = {}) {
  if (typeof rawName !== 'string' || !rawName || rawName.length > 256) return fail('invalid_zip_entry_path');
  if (/[\x00-\x1f\x7f]/.test(rawName) || rawName.includes('\\') || rawName.startsWith('/') || /^[a-zA-Z]:/.test(rawName) || rawName.includes(':')) {
    return fail('zip_slip_detected');
  }
  const trimmed = isDir ? rawName.replace(/\/+$/, '') : rawName;
  if (!trimmed) return isDir ? { ok: true, normalized: '', segments: [], isDir: true } : fail('invalid_zip_entry_path');
  if (trimmed.endsWith('/') || path.isAbsolute(trimmed) || path.posix.isAbsolute(trimmed) || path.win32.isAbsolute(trimmed)) return fail('zip_slip_detected');
  const segments = trimmed.split('/');
  if (!segments.length || segments.length > 16) return fail('invalid_zip_entry_path');
  for (const seg of segments) {
    if (!seg || seg === '.' || seg === '..') return fail('zip_slip_detected');
    if (WIN_BAD_SEG_RE.test(seg) || seg.endsWith('.') || seg.endsWith(' ')) return fail('invalid_zip_entry_path');
    if (WIN_RESERVED_RE.test(seg) || seg.toLowerCase() === '.git') return fail('forbidden_zip_entry_path');
  }
  const normalized = segments.join('/');
  if (!isDir) {
    const ext = path.posix.extname(normalized);
    if (checkExtension && !isDlcExtensionAllowed(kind, normalized, { allowThemeJs })) return fail('dlc_disallowed_extension', { file: normalized, ext });
    if (path.posix.basename(normalized).toLowerCase() === '.dlc-meta.json') return fail('reserved_dlc_filename', { file: normalized });
  }
  return { ok: true, normalized, segments, isDir };
}

export function validateZipEntryPath(rawName, opts = {}) {
  const kind = Object.hasOwn(opts, 'kind') ? opts.kind : (opts.allowEngineBinaries ? 'engine-dlc' : 'ui-addon');
  if (!Object.hasOwn(DLC_PARADIGM_REGISTRY, kind)) return fail('dlc_unknown_kind');
  return validateZipEntryPathInternal(rawName, { isDir: opts.isDir, kind, allowThemeJs: opts.allowThemeJs === true });
}

/** Pure Node (zlib.inflateRawSync + Buffer) safe ZIP parser blocking Zip-Slip, symlinks, blocked exts, and Zip bombs. */
export function parseSafeZipBuffer(z, { maxBytes: requestedBytes, maxFiles: requestedFiles, kind = null, allowEngineBinaries = false, trustedEd25519Pubkeys = null } = {}) {
  if (kind !== null && !Object.hasOwn(DLC_PARADIGM_REGISTRY, kind)) return fail('dlc_unknown_kind');
  const maxBytes = Math.floor(Math.min(MAX_DLC_UNCOMPRESSED_BYTES, Math.max(1, Number(requestedBytes) || MAX_DLC_UNCOMPRESSED_BYTES)));
  const maxFiles = Math.floor(Math.min(MAX_DLC_FILE_COUNT, Math.max(1, Number(requestedFiles) || MAX_DLC_FILE_COUNT)));
  if (!Buffer.isBuffer(z) || z.byteLength < 22) return fail('invalid_zip_buffer');
  if (z.byteLength > MAX_DLC_ZIP_BYTES) return fail('zip_archive_too_large');
  const u16 = (o) => z.readUInt16LE(o), u32 = (o) => z.readUInt32LE(o);
  let eocd = -1;
  for (let i = z.byteLength - 22, min = Math.max(0, z.byteLength - 65557); i >= min; i -= 1) {
    if (u32(i) === 0x06054b50 && i + 22 + u16(i + 20) === z.byteLength) { eocd = i; break; }
  }
  if (eocd < 0) return fail('invalid_zip_eocd');
  const nEnt = u16(eocd + 10), cdSize = u32(eocd + 12), cdOff = u32(eocd + 16);
  if (u16(eocd + 4) !== 0 || u16(eocd + 6) !== 0 || u16(eocd + 8) !== nEnt) return fail('unsupported_multipart_zip');
  if (nEnt === 0xffff || cdSize === 0xffffffff || cdOff === 0xffffffff) return fail('zip_size_limit_exceeded');
  if (nEnt === 0) return fail('empty_zip_archive');
  if (nEnt > maxFiles) return fail('zip_too_many_entries');
  if (cdOff + cdSize > eocd) return fail('corrupt_zip_central_dir');

  const entries = [], seen = new Set();
  let totU = 0, p = cdOff;
  for (let i = 0; i < nEnt; i += 1) {
    if (p + 46 > cdOff + cdSize || u32(p) !== 0x02014b50) return fail('corrupt_zip_entry');
    const fl = u16(p + 8), meth = u16(p + 10), crc = u32(p + 16), cSz = u32(p + 20), uSz = u32(p + 24);
    const nLen = u16(p + 28), eLen = u16(p + 30), cLen = u16(p + 32), attr = u32(p + 38), lfh = u32(p + 42);
    const nx = p + 46 + nLen + eLen + cLen;
    if (nx > cdOff + cdSize) return fail('corrupt_zip_entry');
    const raw = z.subarray(p + 46, p + 46 + nLen).toString('utf8');
    p = nx;
    if (fl & 1) return fail('zip_encrypted_entry', { file: raw });
    if (cSz === 0xffffffff || uSz === 0xffffffff || lfh === 0xffffffff) return fail('zip_size_limit_exceeded', { file: raw });
    const um = (attr >>> 16) & 0o170000;
    if (um === 0o120000) return fail('zip_symlink_not_allowed', { file: raw });
    if (um !== 0 && um !== 0o100000 && um !== 0o040000) return fail('zip_special_file_not_allowed', { file: raw });
    const isDir = raw.endsWith('/') || um === 0o040000;
    const pc = validateZipEntryPathInternal(raw, { isDir, checkExtension: false });
    if (!pc.ok) return fail(pc.error, { file: raw });
    if (isDir) continue;
    const nm = pc.normalized, low = nm.toLowerCase();
    if (seen.has(low)) return fail('duplicate_zip_entry', { file: nm });
    seen.add(low);
    const cap = low === 'dlc.manifest.json' || low === 'manifest.json'
      ? Math.min(maxBytes - totU, MAX_DLC_MANIFEST_BYTES) : maxBytes - totU;
    if (uSz > cap) return fail('zip_size_limit_exceeded', { file: nm });
    if (lfh + 30 > cdOff || u32(lfh) !== 0x04034b50) return fail('corrupt_zip_local_header', { file: nm });
    const ds = lfh + 30 + u16(lfh + 26) + u16(lfh + 28);
    if (ds + cSz > cdOff) return fail('corrupt_zip_data_bounds', { file: nm });
    const slice = z.subarray(ds, ds + cSz);
    let data;
    if (meth === 0) {
      if (cSz !== uSz) return fail('corrupt_zip_stored_size', { file: nm });
      data = Buffer.from(slice);
    } else if (meth === 8) {
      try { data = zlib.inflateRawSync(slice, { maxOutputLength: Math.max(1, uSz) }); } catch (e) {
        return fail(e?.code === 'ERR_BUFFER_TOO_LARGE' || /maxOutputLength|too large/i.test(String(e?.message || '')) ? 'zip_size_limit_exceeded' : 'zip_inflate_failed', { file: nm });
      }
    } else return fail('zip_unsupported_method', { file: nm });
    if ((totU += data.byteLength) > maxBytes) return fail('zip_size_limit_exceeded', { file: nm });
    if (data.byteLength !== uSz) return fail('zip_size_mismatch', { file: nm });
    if (computeCrc32(data) !== crc) return fail('zip_crc_mismatch', { file: nm });
    entries.push({ path: nm, segments: pc.segments, data, size: data.byteLength });
  }
  let packageKind = kind || null;
  let parsedRawManifest = null;
  const manifestEntry = entries.find((entry) => entry.path === 'dlc.manifest.json') || entries.find((entry) => entry.path === 'manifest.json');
  if (manifestEntry) {
    try {
      parsedRawManifest = JSON.parse(manifestEntry.data.toString('utf8').replace(/^\uFEFF/, '') || '{}');
      if (!packageKind && typeof parsedRawManifest?.kind === 'string') packageKind = parsedRawManifest.kind;
    } catch {}
  }
  if (!packageKind) packageKind = allowEngineBinaries ? 'engine-dlc' : 'ui-addon';
  const allowThemeJs = packageKind === 'theme' && isOfficialSignedTheme(parsedRawManifest, trustedEd25519Pubkeys);
  if (Object.hasOwn(DLC_PARADIGM_REGISTRY, packageKind)) {
    for (const entry of entries) {
      const extensionCheck = validateZipEntryPath(entry.path, { kind: packageKind, allowThemeJs });
      if (!extensionCheck.ok) return fail(extensionCheck.error, { file: entry.path, ext: extensionCheck.ext });
    }
  }
  return { ok: true, entries, totalBytes: totU };
}

export async function readResWithLimit(res, maxBytes, onProg = null) {
  const cl = Number(getHeaderVal(res.headers, 'content-length')), hint = Number.isFinite(cl) && cl > 0 ? cl : 0;
  if (Number.isFinite(cl) && cl > maxBytes) { await cancelRes(res); throw new Error('payload_too_large'); }
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader(), chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const buf = Buffer.from(value);
        if ((total += buf.byteLength) > maxBytes) { try { await reader.cancel(); } catch {} throw new Error('payload_too_large'); }
        chunks.push(buf);
        if (typeof onProg === 'function') onProg(total, hint);
      }
    } finally { try { reader.releaseLock(); } catch {} }
    return Buffer.concat(chunks, total);
  }
  if (typeof res.arrayBuffer === 'function') {
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > maxBytes) throw new Error('payload_too_large');
    if (typeof onProg === 'function') onProg(buf.byteLength, hint || buf.byteLength);
    return buf;
  }
  throw new Error('unsupported_response_body');
}

export async function safeTrustedFetch(rawUrl, opts = {}, rc = 0) {
  if (!isTrustedDlcUrl(rawUrl, { allowRedirectCdn: rc > 0 })) throw new Error(rc > 0 ? 'untrusted_redirect_url' : 'untrusted_dlc_url');
  const hasCustomFetch = typeof opts.fetchFn === 'function';
  const proxyFetch = hasCustomFetch
    ? null
    : (typeof opts.proxyFetch === 'function'
      ? opts.proxyFetch
      : createProxyFetch({
          env: opts.env,
          platform: opts.platform,
          execFileFn: opts.execFileFn,
          execFileAsyncFn: opts.execFileAsyncFn,
          thoughtConfigFile: opts.thoughtConfigFile,
          readFileFn: opts.readFileFn,
          getConfig: opts.getConfig,
          config: opts.proxyConfig,
          dnsLookup: opts.dnsLookup,
          directFetchFn: opts.directFetchFn || globalThis.fetch,
          tlsOptions: opts.tlsOptions,
        }));
  const fetchFn = hasCustomFetch ? opts.fetchFn : proxyFetch;
  if (typeof fetchFn !== 'function') throw new Error('fetch_unavailable');
  const timeoutMs = Math.max(500, Number(opts.timeoutMs) || 15_000);
  const timeoutSig = typeof AbortSignal?.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined;
  const sig = opts.signal && timeoutSig && typeof AbortSignal?.any === 'function'
    ? AbortSignal.any([opts.signal, timeoutSig])
    : (opts.signal || timeoutSig);
  const proxyInfo = !hasCustomFetch && typeof proxyFetch.resolveProxyForUrl === 'function'
    ? await proxyFetch.resolveProxyForUrl(rawUrl, sig)
    : null;
  const proxyMode = opts.proxyMode
    || (!hasCustomFetch && typeof proxyFetch.resolveProxyMode === 'function' ? await proxyFetch.resolveProxyMode(rawUrl, sig) : undefined);
  const sf = await verifyOutboundUrlSafety(rawUrl, {
    dnsLookup: opts.dnsLookup,
    skipDnsLookup: !!opts.skipDnsLookup,
    allowUnresolvedForProxy: Boolean(opts.allowUnresolvedForProxy || proxyInfo),
    ...(!proxyInfo && proxyMode ? { proxyMode } : {}),
    networkInterfacesFn: opts.networkInterfacesFn,
    platform: opts.platform,
  });
  if (!sf?.ok || sf.loopback) throw new Error('blocked_outbound_url');
  const res = await fetchFn(rawUrl, { method: 'GET', headers: opts.headers || { 'User-Agent': UA }, ...(sig ? { signal: sig } : {}), redirect: 'manual' });
  if ([301, 302, 303, 307, 308].includes(Number(res?.status || 0))) {
    await cancelRes(res);
    if (rc >= MAX_REDIRECTS) throw new Error('too_many_redirects');
    const loc = getHeaderVal(res.headers, 'location').trim();
    if (!loc || (/^https?:\/\//i.test(loc) && EXPLICIT_PORT_RE.test(loc))) throw new Error('untrusted_redirect_url');
    let nextUrl;
    try { nextUrl = new URL(loc, rawUrl).toString(); } catch { throw new Error('untrusted_redirect_url'); }
    const nh = { ...(opts.headers || {}) };
    for (const h of ['Authorization', 'authorization', 'Cookie', 'cookie']) delete nh[h];
    return safeTrustedFetch(nextUrl, { ...opts, headers: nh, ...(hasCustomFetch ? {} : { proxyFetch }) }, rc + 1);
  }
  return res;
}
