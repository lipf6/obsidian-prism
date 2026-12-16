// Obsidian Prism Ch27 Codex Flow 媒体白名单校验与本地受控只读流网关（127.0.0.1:0）
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { sanitizeSecretText } from '../../sidecars/daemon/redact.mjs';
import {
  isSensitiveInlineDiffPath,
  hasBlockedInlineDiffUnc,
  hasDotDotPathSegment,
} from './inline-diff-filter.mjs';
import {
  validateWallpaperMediaPath,
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_MEDIA_EXTENSIONS,
  MAX_IMAGE_FILE_BYTES,
  CONTROL_CHAR_RE,
  URL_SCHEME_RE,
  isUncOrDevicePath,
  hasWindowsShortNameSegment,
  hasSymlinkInChain,
  isStrictlyWithinDir,
  isSystemOrBlockedSubpath,
  hasRedlineSegment,
  realpathNativeCleanSync,
  verifyMediaMagicBytes,
} from '../../vendor/wallpaper/media-security.mjs';

const LOOPBACK_HOST = '127.0.0.1';
const MAX_ENTRIES = 1024;
const MAX_REGISTER_PATHS = 32;
const MAX_SVG_BYTES = 2 * 1024 * 1024;
const MEDIA_ROUTE_PREFIX = '/api/codex-media/';
const MEDIA_ID_RE = /^[0-9a-f]{32}$/;
const SAFE_CASCADE_ID_RE = /^[A-Za-z0-9][A-Za-z0-9_-]{3,63}$/;
const LOOPBACK_HOST_HEADER_RE = /^(?:127\.0\.0\.1|localhost)(?::\d{1,5})?$/i;
const ALLOWED_ORIGIN_RE =
  /^(?:https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?|(?:vscode-file|app):\/\/[a-z0-9._-]+)$/i;
const DB_EXT_RE = /\.(?:db|vscdb|sqlite|sqlite3)(?:$|#|\.)/i;
const SVG_DANGEROUS_RE =
  /<\s*(?:script|foreignObject|iframe|object|embed)\b|on[a-z]+\s*=|javascript:|vbscript:|data:text\/html|data:image\/svg\+xml|<!(?:DOCTYPE|ENTITY)\b|(?:href|xlink:href)\s*=\s*['"]?\s*(?:https?:|\/\/)/i;

function constantTimeMatch(expected, actual) {
  if (typeof expected !== 'string' || typeof actual !== 'string' || !expected || !actual) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function redactUserHome(text, homeDir) {
  let out = String(text || '');
  if (homeDir) {
    const posixHome = homeDir.replace(/\\/g, '/').replace(/\/+$/, '');
    const nativeHome = homeDir.replace(/[\\/]+$/, '');
    for (const h of [nativeHome, posixHome]) {
      if (!h) continue;
      const esc = h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      out = out.replace(new RegExp(esc, process.platform === 'win32' ? 'gi' : 'g'), '<USER_HOME>');
    }
  }
  return sanitizeSecretText(out);
}

function isHardBlockedRawPath(rawPath) {
  if (typeof rawPath !== 'string') return true;
  const trimmed = rawPath.trim();
  if (!trimmed || trimmed.length > 4096) return true;
  if (CONTROL_CHAR_RE.test(trimmed) || URL_SCHEME_RE.test(trimmed)) return true;
  if (hasBlockedInlineDiffUnc(trimmed) || isUncOrDevicePath(trimmed) || hasDotDotPathSegment(trimmed)) return true;
  const lower = trimmed.replace(/\\/g, '/').toLowerCase();
  if (/(?:^|\/)\.system_generated\/logs(?:\/|$)/.test(lower)) return true;
  if (/(?:^|\/)conversations\/[^/]+$/i.test(lower) || DB_EXT_RE.test(path.posix.basename(lower))) return true;
  return isSensitiveInlineDiffPath(trimmed);
}

function isAuthorizedGeminiPathAllowed(realPath, matchedRoot) {
  const norm = realPath.replace(/\\/g, '/').toLowerCase();
  if (/(?:^|\/)\.system_generated\/logs(?:\/|$)/.test(norm)) return false;
  if (/(?:^|\/)conversations\/[^/]+$/i.test(norm) || DB_EXT_RE.test(path.posix.basename(norm))) return false;
  if (isSensitiveInlineDiffPath(realPath) || isSystemOrBlockedSubpath(realPath) || hasRedlineSegment(realPath)) return false;
  const segs = norm.split('/').filter(Boolean);
  for (let i = 0; i < segs.length; i += 1) {
    if (segs[i] === '.gemini') {
      const s1 = segs[i + 1], s2 = segs[i + 2];
      const okBrain = matchedRoot.kind === 'brain' && s1 === 'antigravity' && s2 === 'brain';
      const okWorktree = matchedRoot.kind === 'workspace' && s1 === 'antigravity' && s2 === 'worktrees';
      if (!okBrain && !okWorktree) return false;
    }
  }
  return true;
}

function parseSvgSafety(buf) {
  if (!Buffer.isBuffer(buf) || buf.length === 0 || buf.length > MAX_SVG_BYTES) {
    return { ok: false, code: buf?.length > MAX_SVG_BYTES ? 'file-too-large' : 'empty-file' };
  }
  let text = buf.toString('utf8').replace(/^\uFEFF/, '');
  text = text.replace(/^(?:\s|<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->)+/i, '');
  if (!/^<svg(?:[\s>/]|$)/i.test(text)) return { ok: false, code: 'invalid-magic-bytes' };
  if (SVG_DANGEROUS_RE.test(text)) return { ok: false, code: 'unsafe-svg-content' };
  return { ok: true };
}

function readSingleFdWithInodeCheck(realPath, maxBytes, onBytes) {
  let lstat;
  try { lstat = fs.lstatSync(realPath); }
  catch (err) { return { ok: false, code: err?.code === 'ENOENT' ? 'file-not-found' : 'file-unreadable' }; }
  if (lstat.isSymbolicLink() || !lstat.isFile()) {
    return { ok: false, code: lstat.isSymbolicLink() ? 'symlink-not-allowed' : 'not-a-regular-file' };
  }
  let fd = null;
  try {
    fd = fs.openSync(realPath, 'r');
    const stat = fs.fstatSync(fd);
    if (!stat.isFile()) return { ok: false, code: 'not-a-regular-file' };
    if (lstat.ino && stat.ino && (lstat.ino !== stat.ino || lstat.dev !== stat.dev)) return { ok: false, code: 'file-unreadable' };
    if (stat.size <= 0) return { ok: false, code: 'empty-file' };
    if (stat.size > maxBytes) return { ok: false, code: 'file-too-large' };
    return onBytes(fd, stat);
  } catch {
    return { ok: false, code: 'file-unreadable' };
  } finally {
    if (fd !== null) { try { fs.closeSync(fd); } catch {} }
  }
}

function validateSvgFile(realPath) {
  return readSingleFdWithInodeCheck(realPath, MAX_SVG_BYTES, (fd, stat) => {
    const buf = Buffer.allocUnsafe(stat.size);
    let readTotal = 0;
    while (readTotal < stat.size) {
      const n = fs.readSync(fd, buf, readTotal, stat.size - readTotal, readTotal);
      if (n <= 0) break;
      readTotal += n;
    }
    const safe = parseSvgSafety(buf.subarray(0, readTotal));
    if (!safe.ok) return safe;
    return { ok: true, realPath, ext: '.svg', mimeType: 'image/svg+xml', isSvg: true, size: stat.size, ino: stat.ino, dev: stat.dev };
  });
}

function validateBmpFile(realPath) {
  return readSingleFdWithInodeCheck(realPath, MAX_IMAGE_FILE_BYTES, (fd, stat) => {
    const header = Buffer.alloc(16);
    const n = fs.readSync(fd, header, 0, header.length, 0);
    if (n < 14 || header[0] !== 0x42 || header[1] !== 0x4d) return { ok: false, code: 'invalid-magic-bytes' };
    return { ok: true, realPath, ext: '.bmp', mimeType: 'image/bmp', isSvg: false, size: stat.size, ino: stat.ino, dev: stat.dev };
  });
}

function validateRasterSingleFd(realPath, ext, spec) {
  return readSingleFdWithInodeCheck(realPath, MAX_IMAGE_FILE_BYTES, (fd, stat) => {
    const header = Buffer.alloc(64);
    const bytesRead = fs.readSync(fd, header, 0, header.length, 0);
    if (!verifyMediaMagicBytes(ext, header, bytesRead)) return { ok: false, code: 'invalid-magic-bytes' };
    return { ok: true, realPath, ext, mimeType: spec.mimeType, isSvg: false, size: stat.size, ino: stat.ino, dev: stat.dev };
  });
}

export class CodexMediaService {
  constructor({ homeDir = os.homedir(), logger = () => {}, maxEntries = MAX_ENTRIES } = {}) {
    this._homeDir = homeDir ? path.resolve(homeDir) : os.homedir();
    this._log = typeof logger === 'function' ? logger : () => {};
    this._maxEntries = Math.max(8, Math.min(1024, Number(maxEntries) || MAX_ENTRIES));
    this._token = crypto.randomBytes(32).toString('hex');
    this._entries = new Map();
    this._sockets = new Set();
    this.server = null;
    this.port = 0;
    this.baseUrl = '';
    this._startingPromise = null;
  }

  get running() { return Boolean(this.server?.listening && this.port > 0); }
  _redact(msg) { return redactUserHome(msg, this._homeDir); }

  _resolveAuthorizedRoots({ workspaceRoot = '', workspaceRoots = [], cascadeId = '' } = {}) {
    const roots = [];
    const seen = new Set();
    const hasCleanChain = (cand, realRoot) => {
      if (!hasSymlinkInChain(cand)) return true;
      // On macOS, /var -> /private/var and /tmp -> /private/tmp are OS firmlinks/symlinks.
      if (process.platform === 'darwin' && /^\/(?:var|tmp|etc)(?:\/|$)/.test(cand)) {
        return realRoot === `/private${cand}` && !hasSymlinkInChain(realRoot);
      }
      return false;
    };
    const tryAddWorkspaceRoot = (rawWs) => {
      if (typeof rawWs !== 'string' || !rawWs.trim() || isHardBlockedRawPath(rawWs)) return;
      try {
        const cand = path.resolve(rawWs.trim());
        const lst = fs.lstatSync(cand);
        if (!lst.isSymbolicLink() && lst.isDirectory()) {
          const realRoot = realpathNativeCleanSync(cand);
          if (!hasCleanChain(cand, realRoot)) return;
          if (seen.has(realRoot)) return;
          const candidateMeta = { kind: 'workspace', realRoot, rawRoot: cand };
          if (!isUncOrDevicePath(realRoot) && !hasWindowsShortNameSegment(realRoot) &&
            isAuthorizedGeminiPathAllowed(path.join(realRoot, 'probe.png'), candidateMeta)) {
            seen.add(realRoot);
            roots.push(candidateMeta);
          }
        }
      } catch {}
    };
    tryAddWorkspaceRoot(workspaceRoot);
    if (Array.isArray(workspaceRoots)) {
      for (const extraWs of workspaceRoots.slice(0, 16)) tryAddWorkspaceRoot(extraWs);
    }
    const cid = typeof cascadeId === 'string' ? cascadeId.trim() : '';
    if (cid && SAFE_CASCADE_ID_RE.test(cid)) {
      try {
        const brainBase = path.join(this._homeDir, '.gemini', 'antigravity', 'brain');
        const brainDir = path.join(brainBase, cid);
        const lst = fs.lstatSync(brainDir);
        if (!lst.isSymbolicLink() && lst.isDirectory()) {
          const realBase = realpathNativeCleanSync(brainBase);
          const realBrain = realpathNativeCleanSync(brainDir);
          if (!isUncOrDevicePath(realBrain) && !hasWindowsShortNameSegment(realBrain) && isStrictlyWithinDir(realBrain, realBase)) {
            roots.push({ kind: 'brain', realRoot: realBrain, rawRoot: path.resolve(brainDir) });
          }
        }
      } catch {}
    }
    return roots;
  }

  _validateMediaCandidate(rawPath, authorizedRoots) {
    if (isHardBlockedRawPath(rawPath)) return { ok: false, code: 'blocked-path' };
    const resolved = path.resolve(rawPath.trim());
    if (isHardBlockedRawPath(resolved)) return { ok: false, code: 'blocked-path' };
    let lstat;
    try { lstat = fs.lstatSync(resolved); }
    catch (err) { return { ok: false, code: err?.code === 'ENOENT' ? 'file-not-found' : 'file-unreadable' }; }
    if (lstat.isSymbolicLink()) return { ok: false, code: 'symlink-not-allowed' };
    if (!lstat.isFile()) return { ok: false, code: 'not-a-regular-file' };

    let realPath;
    try { realPath = realpathNativeCleanSync(resolved); }
    catch { return { ok: false, code: 'file-unreadable' }; }
    if (isUncOrDevicePath(realPath) || hasWindowsShortNameSegment(realPath)) return { ok: false, code: 'blocked-path' };

    const matchedRoot = authorizedRoots.find((r) => isStrictlyWithinDir(realPath, r.realRoot));
    if (!matchedRoot) return { ok: false, code: 'path-outside-root' };
    const symlinkStopRoot = isStrictlyWithinDir(resolved, matchedRoot.realRoot)
      ? matchedRoot.realRoot
      : (matchedRoot.rawRoot && isStrictlyWithinDir(resolved, matchedRoot.rawRoot) ? matchedRoot.rawRoot : '');
    if (!symlinkStopRoot || hasSymlinkInChain(resolved, symlinkStopRoot)) {
      return { ok: false, code: 'symlink-not-allowed' };
    }
    if (!isAuthorizedGeminiPathAllowed(realPath, matchedRoot)) return { ok: false, code: 'blocked-sensitive-path' };

    const ext = path.extname(realPath).toLowerCase();
    if (ext === '.svg') return validateSvgFile(realPath);
    if (ext === '.bmp') return validateBmpFile(realPath);

    const rasterSpec = ALLOWED_IMAGE_EXTENSIONS.has(ext) && Object.prototype.hasOwnProperty.call(ALLOWED_MEDIA_EXTENSIONS, ext)
      ? ALLOWED_MEDIA_EXTENSIONS[ext]
      : null;
    if (!rasterSpec) return { ok: false, code: 'unsupported-extension' };

    const wpRes = validateWallpaperMediaPath(resolved, { expectedRootDir: matchedRoot.realRoot, maxImageBytes: MAX_IMAGE_FILE_BYTES });
    if (wpRes.ok) return validateRasterSingleFd(wpRes.realPath, wpRes.ext, { mimeType: wpRes.mimeType });
    if (wpRes.code === 'blocked-sensitive-path' && (matchedRoot.kind === 'brain' || matchedRoot.kind === 'workspace')) {
      return validateRasterSingleFd(realPath, ext, rasterSpec);
    }
    return { ok: false, code: wpRes.code || 'invalid-media' };
  }

  _putEntry(entry) {
    if (this._entries.has(entry.mediaId)) this._entries.delete(entry.mediaId);
    else if (this._entries.size >= this._maxEntries) {
      const oldest = this._entries.keys().next().value;
      if (oldest !== undefined) this._entries.delete(oldest);
    }
    this._entries.set(entry.mediaId, entry);
  }

  async registerPaths({ paths = [], cascadeId = '', workspaceRoot = '', workspaceRoots = [] } = {}) {
    if (!Array.isArray(paths)) return { ok: false, error: 'invalid_paths', items: [] };
    const info = await this.start();
    if (!info.ok) return { ok: false, error: 'media_server_unavailable', items: [] };
    const roots = this._resolveAuthorizedRoots({ workspaceRoot, workspaceRoots, cascadeId });
    const items = paths.slice(0, MAX_REGISTER_PATHS).map((rawPath, index) => {
      if (roots.length === 0) return { index, ok: false, code: 'no-authorized-root' };
      const res = this._validateMediaCandidate(rawPath, roots);
      if (!res.ok) return { index, ok: false, code: res.code };
      const mediaId = crypto.randomBytes(16).toString('hex');
      this._putEntry({ mediaId, realPath: res.realPath, ext: res.ext, mimeType: res.mimeType, isSvg: Boolean(res.isSvg), size: res.size, ino: res.ino, dev: res.dev });
      return { index, ok: true, mediaId, url: `${this.baseUrl}${MEDIA_ROUTE_PREFIX}${mediaId}?token=${this._token}`, mimeType: res.mimeType, isSvg: Boolean(res.isSvg), size: res.size };
    });
    return { ok: true, items };
  }

  revokeMediaIds(mediaIds = []) {
    if (!Array.isArray(mediaIds)) return { ok: false, revokedCount: 0 };
    let revokedCount = 0;
    for (const rawId of mediaIds.slice(0, MAX_ENTRIES)) {
      const id = typeof rawId === 'string' ? rawId.trim() : '';
      if (MEDIA_ID_RE.test(id) && this._entries.delete(id)) revokedCount += 1;
    }
    return { ok: true, revokedCount };
  }

  _hdr(req, name) { const v = req?.headers?.[name]; return typeof v === 'string' ? v.trim() : ''; }

  _isTrustedRequest(req, method) {
    const host = this._hdr(req, 'host');
    if (!host || host.length > 64 || !LOOPBACK_HOST_HEADER_RE.test(host)) return { ok: false, reason: 'forbidden_host', echoOrigin: '' };
    const origin = this._hdr(req, 'origin');
    let echoOrigin = '';
    if (origin) {
      if (origin.length > 160 || !ALLOWED_ORIGIN_RE.test(origin)) return { ok: false, reason: 'forbidden_origin', echoOrigin: '' };
      echoOrigin = origin;
    }
    const site = this._hdr(req, 'sec-fetch-site').toLowerCase();
    if (site && site !== 'none' && site !== 'same-origin' && site !== 'same-site') {
      if (site !== 'cross-site') return { ok: false, reason: 'forbidden_fetch_site', echoOrigin: '' };
      const dest = this._hdr(req, 'sec-fetch-dest').toLowerCase();
      const ref = this._hdr(req, 'referer');
      const refOrigin = ref ? ((/^([a-z][a-z0-9+.-]*:\/\/[^/?#]+)/i.exec(ref) || [])[1] || '') : '';
      if (ref && (!refOrigin || !ALLOWED_ORIGIN_RE.test(refOrigin))) return { ok: false, reason: 'forbidden_referer', echoOrigin: '' };
      if (!((method === 'GET' || method === 'HEAD') && (Boolean(echoOrigin) || dest === 'image' || dest === 'empty' || Boolean(refOrigin)))) {
        return { ok: false, reason: 'forbidden_fetch_site', echoOrigin: '' };
      }
    }
    return { ok: true, echoOrigin };
  }

  _sendJson(res, status, obj, echoOrigin = '', headOnly = false) {
    if (res.headersSent) return;
    const body = Buffer.from(JSON.stringify(obj), 'utf8');
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Length': String(body.length),
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      ...(echoOrigin ? { 'Access-Control-Allow-Origin': echoOrigin, Vary: 'Origin' } : {}),
    });
    res.end(headOnly ? undefined : body);
  }

  async _handleHttpRequest(req, res) {
    const method = String(req.method || 'GET').toUpperCase();
    const headOnly = method === 'HEAD';
    const trust = this._isTrustedRequest(req, method);
    if (!trust.ok) return this._sendJson(res, 403, { ok: false, error: trust.reason }, '', headOnly);
    const echoOrigin = trust.echoOrigin;
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Content-Length': '0',
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'no-referrer',
        ...(echoOrigin ? { 'Access-Control-Allow-Origin': echoOrigin, Vary: 'Origin', 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, X-Prism-Token, X-Codex-Media-Token' } : {}),
      });
      res.end();
      return;
    }
    if (method !== 'GET' && method !== 'HEAD') return this._sendJson(res, 405, { ok: false, error: 'method_not_allowed' }, echoOrigin);

    let urlObj;
    try { urlObj = new URL(String(req.url || '/'), `http://${LOOPBACK_HOST}`); }
    catch { return this._sendJson(res, 400, { ok: false, error: 'bad_url' }, echoOrigin, headOnly); }

    const tok = this._hdr(req, 'x-codex-media-token') || this._hdr(req, 'x-prism-token') || String(urlObj.searchParams.get('token') || '').trim();
    if (!constantTimeMatch(this._token, tok)) return this._sendJson(res, 403, { ok: false, error: 'forbidden_token' }, echoOrigin, headOnly);
    if (!urlObj.pathname.startsWith(MEDIA_ROUTE_PREFIX)) return this._sendJson(res, 404, { ok: false, error: 'not_found' }, echoOrigin, headOnly);

    const mediaId = urlObj.pathname.slice(MEDIA_ROUTE_PREFIX.length);
    if (!MEDIA_ID_RE.test(mediaId)) return this._sendJson(res, 400, { ok: false, error: 'invalid_media_id' }, echoOrigin, headOnly);
    const entry = this._entries.get(mediaId);
    if (!entry) return this._sendJson(res, 404, { ok: false, error: 'media_not_found' }, echoOrigin, headOnly);
    this._entries.delete(mediaId);
    this._entries.set(mediaId, entry);

    let fd = null;
    try {
      const lstat = fs.lstatSync(entry.realPath);
      if (lstat.isSymbolicLink() || !lstat.isFile()) { this._entries.delete(mediaId); return this._sendJson(res, 403, { ok: false, error: 'symlink_not_allowed' }, echoOrigin, headOnly); }
      fd = fs.openSync(entry.realPath, 'r');
      const stat = fs.fstatSync(fd);
      if (!stat.isFile() || (entry.ino && stat.ino && (entry.ino !== stat.ino || entry.dev !== stat.dev))) {
        this._entries.delete(mediaId); try { fs.closeSync(fd); } catch {}
        return this._sendJson(res, 403, { ok: false, error: 'file_changed' }, echoOrigin, headOnly);
      }
      const maxAllowed = entry.isSvg ? MAX_SVG_BYTES : MAX_IMAGE_FILE_BYTES;
      if (stat.size <= 0 || stat.size > maxAllowed) { try { fs.closeSync(fd); } catch {} return this._sendJson(res, 403, { ok: false, error: 'invalid_size' }, echoOrigin, headOnly); }
      const hdrs = {
        'Content-Type': entry.mimeType,
        'Content-Length': String(stat.size),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Content-Security-Policy': entry.isSvg ? "default-src 'none'; sandbox" : "default-src 'none'",
        ...(echoOrigin ? { 'Access-Control-Allow-Origin': echoOrigin, Vary: 'Origin' } : {}),
      };
      if (entry.isSvg) {
        const buf = Buffer.allocUnsafe(stat.size);
        let readTotal = 0;
        while (readTotal < stat.size) {
          const n = fs.readSync(fd, buf, readTotal, stat.size - readTotal, readTotal);
          if (n <= 0) break;
          readTotal += n;
        }
        try { fs.closeSync(fd); } catch {} fd = null;
        const safe = parseSvgSafety(buf.subarray(0, readTotal));
        if (!safe.ok) { this._entries.delete(mediaId); return this._sendJson(res, 403, { ok: false, error: safe.code }, echoOrigin, headOnly); }
        res.writeHead(200, hdrs);
        res.end(headOnly ? undefined : buf.subarray(0, readTotal));
        return;
      }
      if (headOnly) { try { fs.closeSync(fd); } catch {} fd = null; res.writeHead(200, hdrs); res.end(); return; }
      res.writeHead(200, hdrs);
      const stream = fs.createReadStream(null, { fd, autoClose: true });
      fd = null;
      const cleanup = () => { if (!stream.destroyed) stream.destroy(); };
      req.once('close', cleanup);
      res.once('close', cleanup);
      stream.on('error', () => { cleanup(); if (!res.destroyed) res.destroy(); });
      stream.pipe(res);
    } catch (err) {
      if (fd !== null) { try { fs.closeSync(fd); } catch {} }
      this._log(`[codex-media] serve error: ${this._redact(err?.message || err)}`);
      return this._sendJson(res, 404, { ok: false, error: 'media_unavailable' }, echoOrigin, headOnly);
    }
  }

  async start() {
    if (this.server?.listening && this.port > 0) return { ok: true, port: this.port, baseUrl: this.baseUrl };
    if (this._startingPromise) return this._startingPromise;
    this._startingPromise = (async () => {
      const srv = http.createServer((req, res) => {
        void this._handleHttpRequest(req, res).catch(() => { if (!res.headersSent) this._sendJson(res, 500, { ok: false, error: 'internal_error' }); });
      });
      srv.on('connection', (sock) => { this._sockets.add(sock); sock.on('close', () => this._sockets.delete(sock)); });
      const ok = await new Promise((resolve) => {
        const onErr = (err) => { this._log(`[!] CodexMediaService failed to bind ${LOOPBACK_HOST}:0: ${this._redact(err?.message || err)}`); resolve(false); };
        srv.once('error', onErr);
        srv.listen(0, LOOPBACK_HOST, () => { srv.removeListener('error', onErr); resolve(true); });
      });
      if (!ok) { try { srv.close(); } catch {} return { ok: false, port: 0, baseUrl: '' }; }
      const addr = srv.address();
      this.server = srv;
      this.port = addr && typeof addr === 'object' ? addr.port : 0;
      this.baseUrl = `http://${LOOPBACK_HOST}:${this.port}`;
      srv.unref?.();
      return { ok: true, port: this.port, baseUrl: this.baseUrl };
    })();
    try { return await this._startingPromise; } finally { this._startingPromise = null; }
  }

  async close() {
    const srv = this.server;
    this.server = null; this.port = 0; this.baseUrl = '';
    this._entries.clear();
    for (const sock of this._sockets) { try { sock.destroy(); } catch {} }
    this._sockets.clear();
    if (srv) await new Promise((resolve) => srv.close(() => resolve()));
  }

  async dispose() { await this.close(); }
}
