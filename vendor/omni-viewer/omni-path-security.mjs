// Obsidian Prism — Omni Path Security, MIME/Kind Detection & Safe File Slice Helpers

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_TEXT_SLICE_BYTES = 2 * 1024 * 1024;
export const DEFAULT_HEAD_BYTES = 262144;

export const SUPPORTED_VIEWER_LANGS = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
export function normalizeViewerLang(raw) {
  const s = String(raw || '').trim();
  if (!s) return 'zh-CN';
  const lo = s.toLowerCase().replace(/_/g, '-');
  if (lo === 'yue' || lo.startsWith('yue-') || lo === 'zh-yue' || lo.includes('cantonese')) return 'zh-CN';
  if (lo === 'zh-hk' || lo === 'zh-mo' || lo === 'zh-tw' || lo.startsWith('zh-hant')) return 'zh-TW';
  if (lo === 'tr' || lo.startsWith('tr-') || lo === 'turkish' || lo === 'türkçe') return 'tr';
  if (lo === 'vi' || lo.startsWith('vi-') || lo === 'vietnamese' || lo === 'tiếng việt' || lo === 'tieng viet') return 'vi';
  if (lo === 'pt' || lo.startsWith('pt-') || lo === 'portuguese' || lo === 'português' || lo === 'portugues') return 'pt-BR';
  return SUPPORTED_VIEWER_LANGS.includes(s) ? s : 'zh-CN';
}

export const MIME_BY_EXT = Object.freeze({
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.mov': 'video/quicktime',
  '.webm': 'video/webm',
  '.mkv': 'video/x-matroska',
  '.ogv': 'video/ogg',
  '.avi': 'video/x-msvideo',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  '.pdf': 'application/pdf',
  '.csv': 'text/csv; charset=utf-8',
  '.tsv': 'text/tab-separated-values; charset=utf-8',
  '.jsonl': 'application/x-ndjson; charset=utf-8',
  '.ndjson': 'application/x-ndjson; charset=utf-8',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.mmd': 'text/plain; charset=utf-8',
  '.mermaid': 'text/plain; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.cjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.xml': 'application/xml; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mdx': 'text/markdown; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.log': 'text/plain; charset=utf-8',
  '.yml': 'text/yaml; charset=utf-8',
  '.yaml': 'text/yaml; charset=utf-8',
  '.jsonc': 'application/json; charset=utf-8',
});

export const KIND_BY_EXT = Object.freeze({
  '.mp4': 'video',
  '.m4v': 'video',
  '.mov': 'video',
  '.webm': 'video',
  '.mkv': 'video',
  '.ogv': 'video',
  '.avi': 'video',
  '.mp3': 'audio',
  '.wav': 'audio',
  '.ogg': 'audio',
  '.opus': 'audio',
  '.m4a': 'audio',
  '.aac': 'audio',
  '.flac': 'audio',
  '.svg': 'svg',
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.webp': 'image',
  '.gif': 'image',
  '.ico': 'image',
  '.avif': 'image',
  '.bmp': 'image',
  '.html': 'html',
  '.htm': 'html',
  '.pdf': 'pdf',
  '.csv': 'table',
  '.tsv': 'table',
  '.jsonl': 'table',
  '.ndjson': 'table',
  '.ttf': 'font',
  '.otf': 'font',
  '.woff': 'font',
  '.woff2': 'font',
  '.mmd': 'mermaid',
  '.mermaid': 'mermaid',
  '.md': 'markdown',
  '.mdx': 'markdown',
  '.json': 'data',
  '.jsonc': 'data',
  '.yaml': 'data',
  '.yml': 'data',
});

export const BLOCKED_EXTERNAL_EXEC_EXTS = new Set([
  '.bat', '.cmd', '.ps1', '.psm1', '.psd1', '.vbs', '.vbe', '.wsf', '.wsh', '.ws', '.sct',
  '.hta', '.scr', '.pif', '.com', '.msi', '.msp', '.reg', '.lnk', '.url', '.scf', '.exe',
  '.dll', '.cpl', '.msc', '.jar', '.jse', '.js', '.cjs', '.mjs', '.appref-ms', '.search-ms',
  '.library-ms', '.app', '.command', '.terminal', '.chm', '.iso', '.img', '.vhd', '.vhdx', '.inf',
]);

const SENSITIVE_PATH_RULES = JSON.parse(
  fs.readFileSync(new URL('../../sidecars/daemon/sensitive-path-rules.json', import.meta.url), 'utf8')
);

const EXTRA_SENSITIVE_BASENAMES = [
  '.envrc',
  '.pgpass',
  '.bash_history',
  'consolehost_history.txt',
  'hosts.yml',
  'logins.json',
  'key4.db',
];

const SENSITIVE_BASENAMES = new Set([
  ...(Array.isArray(SENSITIVE_PATH_RULES.basenames) ? SENSITIVE_PATH_RULES.basenames : []),
  ...EXTRA_SENSITIVE_BASENAMES,
]);

const SENSITIVE_EXTS = new Set([
  '.env', '.pem', '.key', '.pfx', '.p12', '.kdbx', '.jks', '.keystore', '.ppk', '.ovpn',
  ...(Array.isArray(SENSITIVE_PATH_RULES.extensions) ? SENSITIVE_PATH_RULES.extensions : []),
]);

const SENSITIVE_DIR_SEGMENTS = new Set(
  Array.isArray(SENSITIVE_PATH_RULES.directories)
    ? SENSITIVE_PATH_RULES.directories
    : ['.ssh', '.aws', '.gnupg', '.kube', '.gemini', '.azure', '.claude', '.codex']
);
const SENSITIVE_SSH_KEYS = new Set(
  Array.isArray(SENSITIVE_PATH_RULES.sshKeyNames)
    ? SENSITIVE_PATH_RULES.sshKeyNames
    : ['id_rsa', 'id_ed25519', 'id_ecdsa', 'id_dsa', 'id_ed25519_sk', 'id_ecdsa_sk']
);
const SENSITIVE_SYS_PREFIX_RE = new RegExp(SENSITIVE_PATH_RULES.sysPrefixPattern);
const SENSITIVE_SUBPATH_RE = new RegExp(SENSITIVE_PATH_RULES.subpathPattern);
const SENSITIVE_SYS_SUFFIXES = Array.isArray(SENSITIVE_PATH_RULES.sysSuffixes)
  ? SENSITIVE_PATH_RULES.sysSuffixes
  : [];

const ARCHIVE_TOPLEVEL_SCRIPT_EXTS = new Set(['.mjs', '.js', '.cmd', '.sh', '.md']);
const BLOCKED_GEMINI_PLUGIN_SEGMENTS = new Set([
  'dlc',
  'wallpapers',
  'module-memory.json',
  'module-memory.json.tmp',
  'project-partitions.json',
  'project-partitions.json.tmp',
]);

export function isWindowsShortNameSegment(seg) {
  const idx = seg.lastIndexOf('~');
  if (idx < 0 || idx === seg.length - 1) return false;
  for (let i = idx + 1; i < seg.length; i++) {
    const code = seg.charCodeAt(i);
    if (code < 48 || code > 57) return false;
  }
  return true;
}

export function hasWindowsShortNameSegment(candidatePath) {
  const s = String(candidatePath || '');
  if (process.platform !== 'win32' && !/^\/?[a-zA-Z]:[\\/]/.test(s)) {
    return false;
  }
  const segs = s.replace(/\\/g, '/').toLowerCase().split('/');
  for (let i = 0; i < segs.length; i++) {
    if (segs[i] && isWindowsShortNameSegment(segs[i])) {
      return true;
    }
  }
  return false;
}

function hasUserShortNameOutsideOsTmp(candidatePath) {
  const s = String(candidatePath || '');
  if (!hasWindowsShortNameSegment(s)) return false;
  if (process.platform === 'win32') {
    try {
      const tmp = path.resolve(os.tmpdir()).replace(/[\\/]+$/, '');
      const resolved = path.resolve(s);
      if (
        tmp &&
        hasWindowsShortNameSegment(tmp) &&
        (resolved.toLowerCase() === tmp.toLowerCase() ||
          resolved.toLowerCase().startsWith(tmp.toLowerCase() + path.sep))
      ) {
        return hasWindowsShortNameSegment(resolved.slice(tmp.length));
      }
    } catch {}
  }
  return true;
}

function isBlockedGeminiPluginSubpath(segs, geminiIdx) {
  const relSegs = segs.slice(geminiIdx + 3).map((seg) => String(seg || '').replace(/[. ]+$/, ''));
  for (let i = 0; i < relSegs.length; i += 1) {
    const cur = relSegs[i];
    if (BLOCKED_GEMINI_PLUGIN_SEGMENTS.has(cur)) return true;
    if (cur === 'backups' && relSegs[i + 1] === 'snapshots') return true;
  }
  return false;
}

function isAllowedGeminiSubpath(segs, geminiIdx) {
  if (geminiIdx + 3 >= segs.length) return false;
  const s1 = segs[geminiIdx + 1];
  const s2 = segs[geminiIdx + 2];
  if (s1 === 'config' && s2 === 'plugins') {
    return !isBlockedGeminiPluginSubpath(segs, geminiIdx);
  }
  if (s1 === 'config' && (s2 === 'skills' || s2 === 'rules')) return true;
  if (s1 === 'antigravity' && (s2 === 'worktrees' || s2 === 'brain')) return true;
  if (s1 === 'antigravity' && s2 === 'conversations_archive' && segs.length === geminiIdx + 4) {
    const leaf = String(segs[geminiIdx + 3] || '').replace(/[. ]+$/, '');
    const ext = path.posix.extname(leaf);
    if (ext && ARCHIVE_TOPLEVEL_SCRIPT_EXTS.has(ext)) return true;
  }
  return false;
}

// 拦截远程 Windows UNC / SMB 路径（防 NetNTLMv2 哈希泄露，仅放行本地盘符或 WSL 回路）
export function isBlockedUncPath(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return false;
  let s = rawInput.trim();
  if (!s) return false;
  if (s.startsWith('@') && s.length > 1 && !s.startsWith('@/')) s = s.slice(1).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  if (/^file:\/\//i.test(s)) {
    const afterScheme = s.slice(7);
    if (!afterScheme.startsWith('/')) {
      const host = afterScheme.split(/[/?#\\]/)[0].toLowerCase();
      if (
        host &&
        host !== 'localhost' &&
        host !== '127.0.0.1' &&
        host !== '[::1]' &&
        host !== 'wsl.localhost' &&
        host !== 'wsl$' &&
        !/^[a-z]:$/i.test(host)
      ) {
        return true;
      }
    }
    try {
      s = decodeURIComponent(afterScheme);
    } catch {
      s = afterScheme;
    }
  }
  if (/^[\\/]{2}/.test(s)) {
    const rest = s.replace(/^[\\/]+/, '');
    if (/^[?.][\\/]/.test(rest)) {
      const inner = rest.slice(2).replace(/^[\\/]+/, '');
      if (/^[A-Za-z]:(?:[\\/]|$)/.test(inner)) {
        return false;
      }
      const uncMatch = inner.match(/^(?:global[\\/]+)*unc[\\/]+(.+)$/i);
      if (uncMatch) {
        const uncHost = uncMatch[1].split(/[\\/]/)[0].toLowerCase();
        return uncHost !== 'localhost' && uncHost !== '127.0.0.1' && uncHost !== 'wsl.localhost' && uncHost !== 'wsl$';
      }
      // 除本地盘符与本地回环 UNC 白名单外，拦截全部 NT 设备路径（如 GLOBALROOT\Device\LanmanRedirector / WebDavRedirector / Mup 等）
      return true;
    }
    const host = rest.split(/[\\/]/)[0].toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1' || host === 'wsl.localhost' || host === 'wsl$') {
      return false;
    }
    return true;
  }
  return false;
}

// 敏感凭据文件统一黑名单校验
export function isSensitiveFilePath(filePath) {
  if (!filePath || typeof filePath !== 'string') return false;
  let normalized = filePath.replace(/\\/g, '/');
  while (normalized.endsWith('/')) normalized = normalized.slice(0, -1);
  if (!normalized) return false;
  const lower = normalized.toLowerCase();
  const base = path.posix.basename(lower);
  if (!base) return false;
  // 防 Windows 末尾点/空格归一化绕过（例如 secrets.json. / .env ）
  const cleanBase = base.replace(/[. ]+$/, '');
  const basesToCheck = cleanBase && cleanBase !== base ? [base, cleanBase] : [base];
  for (const b of basesToCheck) {
    if (b.startsWith('.env')) return true;
    if (b.endsWith('_history')) return true;
    if (/^transcript.*\.jsonl$/.test(b)) return true;
    if (
      /^obsidian-prism-(?:thought|suggester|wallpaper|sidebar|storage-guard|usage-rollup).*\.json(?:\.tmp)?$/.test(b)
    ) {
      return true;
    }
    if (/^config\.backup(?:\.|$)/.test(b)) return true;
    if (SENSITIVE_BASENAMES.has(b)) return true;
    if (SENSITIVE_SSH_KEYS.has(b)) return true;
    if (/^id_(?:rsa|ed25519|ecdsa|dsa)(?:_sk)?(?:\.pem|\.key)?$/.test(b)) return true;
    const ext = path.posix.extname(b);
    if (ext && SENSITIVE_EXTS.has(ext)) return true;
  }
  const cleanLower = lower.replace(/[. ]+$/, '');
  if (
    SENSITIVE_SYS_PREFIX_RE.test(lower) ||
    SENSITIVE_SYS_PREFIX_RE.test(cleanLower) ||
    SENSITIVE_SUBPATH_RE.test(lower) ||
    SENSITIVE_SUBPATH_RE.test(cleanLower)
  ) {
    return true;
  }
  const rawSegs = lower.split('/').filter(Boolean);
  const segPairs = rawSegs
    .map((raw) => ({ raw, clean: raw.replace(/[. ]+$/, '') }))
    .filter((p) => p.clean);
  const segs = segPairs.map((p) => p.clean);
  const cleanRelPath = (lower.startsWith('/') ? '/' : '') + segs.join('/');
  if (
    cleanRelPath !== lower &&
    (SENSITIVE_SYS_PREFIX_RE.test(cleanRelPath) || SENSITIVE_SUBPATH_RE.test(cleanRelPath))
  ) {
    return true;
  }
  for (let i = 0; i < segs.length; i += 1) {
    const seg = segs[i];
    if (seg === '.gemini') {
      if (
        segPairs[i].raw !== '.gemini' ||
        (segPairs[i + 1] && segPairs[i + 1].raw !== segPairs[i + 1].clean) ||
        (segPairs[i + 2] && segPairs[i + 2].raw !== segPairs[i + 2].clean) ||
        !isAllowedGeminiSubpath(segs, i)
      ) {
        return true;
      }
      continue;
    }
    if (SENSITIVE_DIR_SEGMENTS.has(seg)) return true;
    if (seg === 'thought-translator' && basesToCheck.some((b) => b.endsWith('.json'))) return true;
  }
  for (const suffix of SENSITIVE_SYS_SUFFIXES) {
    if (
      lower === suffix ||
      lower.endsWith(suffix) ||
      cleanLower === suffix ||
      cleanLower.endsWith(suffix) ||
      cleanRelPath === suffix ||
      cleanRelPath.endsWith(suffix)
    ) {
      return true;
    }
  }
  return false;
}

export function detectPreviewKind(filePath, mime = '') {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (KIND_BY_EXT[ext]) return KIND_BY_EXT[ext];
  const lowMime = String(mime || '').toLowerCase();
  if (lowMime.startsWith('video/')) return 'video';
  if (lowMime.startsWith('audio/')) return 'audio';
  if (lowMime === 'image/svg+xml') return 'svg';
  if (lowMime.startsWith('image/')) return 'image';
  if (lowMime.startsWith('text/html')) return 'html';
  if (lowMime === 'application/pdf') return 'pdf';
  if (lowMime === 'text/markdown' || lowMime === 'text/x-markdown') return 'markdown';
  if (lowMime === 'application/json' || lowMime === 'text/yaml' || lowMime === 'application/yaml' || lowMime === 'application/x-yaml') return 'data';
  if (lowMime.startsWith('font/')) return 'font';
  return 'text';
}

export function lookupMimeType(filePath, isBinary = false) {
  const ext = path.extname(String(filePath || '')).toLowerCase();
  if (MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
  return isBinary ? 'application/octet-stream' : 'text/plain; charset=utf-8';
}

// 解析本地路径、file:// URI 以及 #L10-L20 / :10:5 / (10,5) 行号定位
export function parseRawPathInput(rawInput, workspaceHint = '') {
  let raw = String(rawInput || '').trim();
  if (!raw || raw.includes('\0')) {
    return { cleanPath: '', blockedUnc: false, lineStart: null, lineEnd: null, col: null };
  }
  if (isBlockedUncPath(raw)) {
    return { cleanPath: '', blockedUnc: true, lineStart: null, lineEnd: null, col: null };
  }
  if (raw.startsWith('@') && raw.length > 1 && !raw.startsWith('@/')) {
    raw = raw.slice(1).trim();
  }
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    raw = raw.slice(1, -1).trim();
  }

  let lineStart = null;
  let lineEnd = null;
  const hashMatch = /#L?(\d+)(?:-(?:L)?(\d+))?$/i.exec(raw);
  if (hashMatch) {
    lineStart = parseInt(hashMatch[1], 10);
    lineEnd = hashMatch[2] ? parseInt(hashMatch[2], 10) : lineStart;
    raw = raw.slice(0, hashMatch.index);
  }

  if (/^file:\/\//i.test(raw)) {
    try {
      const u = new URL(raw);
      raw = fileURLToPath(u);
    } catch {
      try {
        raw = decodeURIComponent(raw.replace(/^file:\/\/\/?/i, ''));
      } catch {
        return { cleanPath: '', blockedUnc: false, lineStart, lineEnd, col: null };
      }
      if (process.platform === 'win32' && /^\/[A-Za-z]:/.test(raw)) {
        raw = raw.slice(1);
      }
    }
  } else {
    try {
      if (/%[0-9A-Fa-f]{2}/.test(raw)) raw = decodeURIComponent(raw);
    } catch {}
  }

  if (isBlockedUncPath(raw)) {
    return { cleanPath: '', blockedUnc: true, lineStart, lineEnd, col: null };
  }

  let col = null;
  if (lineStart === null) {
    const parenMatch = /\((\d+)(?:,\s*(\d+))?\)$/.exec(raw);
    if (parenMatch) {
      lineStart = parseInt(parenMatch[1], 10);
      lineEnd = lineStart;
      if (parenMatch[2]) col = parseInt(parenMatch[2], 10);
      raw = raw.slice(0, parenMatch.index);
    } else {
      const colonMatch = /^(.*?):(\d+)(?:(?:-(\d+))|(?::(\d+)))?$/.exec(raw);
      if (colonMatch && colonMatch[1] && !/^[A-Za-z]$/.test(colonMatch[1])) {
        raw = colonMatch[1];
        lineStart = parseInt(colonMatch[2], 10);
        lineEnd = colonMatch[3] ? parseInt(colonMatch[3], 10) : lineStart;
        if (colonMatch[4]) col = parseInt(colonMatch[4], 10);
      }
    }
  }

  raw = raw.trim();
  if (!raw) return { cleanPath: '', blockedUnc: false, lineStart, lineEnd, col };
  if (isBlockedUncPath(raw)) {
    return { cleanPath: '', blockedUnc: true, lineStart, lineEnd, col };
  }

  let wsRoot = '';
  if (workspaceHint && typeof workspaceHint === 'string' && !isBlockedUncPath(workspaceHint)) {
    const parsedWs = /^file:\/\//i.test(workspaceHint.trim())
      ? parseRawPathInput(workspaceHint.trim(), '').cleanPath
      : workspaceHint.trim();
    if (parsedWs && !isBlockedUncPath(parsedWs)) wsRoot = path.resolve(parsedWs);
  }

  let absPath;
  if (path.isAbsolute(raw) || (process.platform === 'win32' && /^[A-Za-z]:[\\/]/.test(raw))) {
    absPath = path.resolve(raw);
  } else if (wsRoot) {
    absPath = path.resolve(wsRoot, raw);
  } else {
    absPath = path.resolve(raw);
  }

  if (isBlockedUncPath(absPath)) {
    return { cleanPath: '', blockedUnc: true, lineStart, lineEnd, col };
  }

  let relPath = '';
  if (wsRoot) {
    const rel = path.relative(wsRoot, absPath);
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
      relPath = rel.replace(/\\/g, '/');
    }
  }

  return { cleanPath: absPath, blockedUnc: false, wsRoot, relPath, lineStart, lineEnd, col };
}

export function constantTimeTokenMatch(expectedHex, providedStr) {
  if (typeof expectedHex !== 'string' || typeof providedStr !== 'string') return false;
  if (expectedHex.length === 0 || expectedHex.length !== providedStr.length) return false;
  const a = Buffer.from(expectedHex, 'utf8');
  const b = Buffer.from(providedStr, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// 回退切片尾部未闭合的 UTF-8 多字节序列（1~3 字节），避免跨分片拼接出现 \uFFFD 乱码
export function trimIncompleteUtf8Tail(buf) {
  const len = buf.length;
  if (len < 4) return len;
  let contCount = 0;
  let idx = len - 1;
  while (idx >= 0 && contCount < 3 && (buf[idx] & 0xc0) === 0x80) {
    contCount++;
    idx--;
  }
  if (idx < 0) return len;
  const lead = buf[idx];
  if (lead < 0x80) {
    // 若最后几个是孤立延续字节，保留原长；正常 ASCII 结尾无需截断
    return len;
  }
  let expectedTotal = 0;
  if (lead >= 0xc2 && lead <= 0xdf) expectedTotal = 2;
  else if (lead >= 0xe0 && lead <= 0xef) expectedTotal = 3;
  else if (lead >= 0xf0 && lead <= 0xf4) expectedTotal = 4;
  else return len;

  const actualBytes = 1 + contCount;
  if (actualBytes < expectedTotal && idx > 0) {
    return idx;
  }
  return len;
}

export async function resolveSafeFileRealPath(absPath, { allowDir = false } = {}) {
  if (!absPath || isBlockedUncPath(absPath)) {
    const err = new Error('Blocked unsafe or remote UNC path');
    err.statusCode = 403;
    throw err;
  }
  if (hasUserShortNameOutsideOsTmp(absPath) || isSensitiveFilePath(absPath)) {
    const err = new Error('Access to sensitive file blocked');
    err.statusCode = 403;
    throw err;
  }
  let realTarget;
  try {
    realTarget = await fs.promises.realpath(absPath);
  } catch (e) {
    const err = new Error('Target file not found');
    err.code = e?.code || 'ENOENT';
    err.statusCode = 404;
    throw err;
  }
  if (isBlockedUncPath(realTarget) || hasWindowsShortNameSegment(realTarget) || isSensitiveFilePath(realTarget)) {
    const err = new Error('Access to sensitive target blocked');
    err.statusCode = 403;
    throw err;
  }
  const st = await fs.promises.stat(realTarget);
  if (!st.isFile() && !(allowDir && st.isDirectory())) {
    const err = new Error('Target is not a regular file');
    err.statusCode = 400;
    throw err;
  }
  return { realTarget, stat: st };
}

export async function readSafeFileSlice(absPath, offset = 0, maxBytes = DEFAULT_HEAD_BYTES) {
  const { realTarget, stat: st } = await resolveSafeFileRealPath(absPath, { allowDir: false });
  const rawOff = Math.floor(Number(offset) || 0);
  const safeOffset = rawOff > 0 ? (rawOff < st.size ? rawOff : st.size) : 0;
  const rawMax = Math.floor(Number(maxBytes) || DEFAULT_HEAD_BYTES);
  const clampedMax = rawMax > 0 && rawMax <= MAX_TEXT_SLICE_BYTES ? rawMax : DEFAULT_HEAD_BYTES;
  const avail = st.size > safeOffset ? st.size - safeOffset : 0;
  const toRead = avail < clampedMax ? avail : clampedMax;
  if (!(toRead >= 0 && toRead <= MAX_TEXT_SLICE_BYTES)) {
    throw new RangeError('Slice size out of bounds');
  }

  const buf = Buffer.alloc(toRead);
  let fh = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      fh = await fs.promises.open(realTarget, 'r');
      break;
    } catch (e) {
      if (attempt < 2 && (e?.code === 'EBUSY' || e?.code === 'EPERM')) {
        await new Promise((r) => setTimeout(r, 15));
        continue;
      }
      throw e;
    }
  }
  let bytesRead = 0;
  try {
    if (toRead > 0) {
      const res = await fh.read(buf, 0, toRead, safeOffset);
      bytesRead = res.bytesRead;
    }
  } finally {
    await fh.close();
  }

  let sliceBuf = buf.subarray(0, bytesRead);
  let hasNullByte = false;
  const probeLen = Math.min(sliceBuf.length, 4096);
  for (let i = 0; i < probeLen; i++) {
    if (sliceBuf[i] === 0) {
      hasNullByte = true;
      break;
    }
  }

  const rawTruncated = safeOffset + bytesRead < st.size;
  if (!hasNullByte && rawTruncated) {
    const cleanLen = trimIncompleteUtf8Tail(sliceBuf);
    if (cleanLen > 0 && cleanLen < sliceBuf.length) {
      sliceBuf = sliceBuf.subarray(0, cleanLen);
      bytesRead = cleanLen;
    }
  }

  const nextOffset = safeOffset + bytesRead;
  const truncated = nextOffset < st.size;
  return {
    realTarget,
    stat: st,
    buffer: sliceBuf,
    hasNullByte,
    offset: safeOffset,
    bytesRead,
    truncated,
    nextOffset: truncated ? nextOffset : null,
  };
}

export function parseHttpByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== 'string' || !rangeHeader.startsWith('bytes=')) {
    return null;
  }
  if (totalSize <= 0) return { unsatisfiable: true };
  const spec = rangeHeader.slice('bytes='.length).split(',')[0].trim();
  const m = /^(\d*)-(\d*)$/.exec(spec);
  if (!m || (m[1] === '' && m[2] === '')) return { unsatisfiable: true };

  let start;
  let end;
  if (m[1] === '') {
    const suffixLen = parseInt(m[2], 10);
    if (!Number.isFinite(suffixLen) || suffixLen <= 0) return { unsatisfiable: true };
    start = Math.max(0, totalSize - suffixLen);
    end = totalSize - 1;
  } else {
    start = parseInt(m[1], 10);
    end = m[2] !== '' ? parseInt(m[2], 10) : totalSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
      return { unsatisfiable: true };
    }
    end = Math.min(end, totalSize - 1);
  }
  return { start, end, length: end - start + 1 };
}

export function buildFallbackViewerHtml(ctx) {
  const esc = (s) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  return `<!doctype html><html lang="${esc(ctx.lang || 'zh-CN')}" data-theme="${esc(ctx.theme || 'dark')}" data-ag-cs-corners="${esc(ctx.corners || 'balanced')}"><head><meta charset="utf-8"><title>${esc(ctx.name || 'Omni Workbench')}</title></head><body><main data-kind="${esc(ctx.kind)}" data-stream="${esc(ctx.streamUrl || '')}">${esc(ctx.name || ctx.kind)}</main></body></html>`;
}
