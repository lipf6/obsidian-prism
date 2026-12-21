import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DEFAULT_ROOT_DIR, THEME_ASSET_MAX_PAYLOAD_BYTES } from './constants.mjs';
import { assertNotSymlinkSync, formatJsonArgForEval } from './fs-atomic.mjs';
import fsSafe from '../utils/fs-safe.cjs';
import { getDefaultDlcBaseDir, verifyDlcPackage } from './dlc-manager-service.mjs';
import { UA, cancelRes, readResWithLimit, safeTrustedFetch } from '../dlc/dlc-zip.mjs';

const require = createRequire(import.meta.url);
const { OFFICIAL_THEME_PACK_META, readVerifiedThemePackFiles, resolvePackIdFromThemeId } = require('../channels/theme-pack-reader.cjs');

const THEME_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const ASSET_EXTENSIONS = new Set(['.webp', '.png', '.woff2', '.glsl']);
const MAX_ASSET_BYTES = 8 * 1024 * 1024;

function normalizeAssetPath(raw, themeId) {
  if (typeof raw !== 'string' || !raw || raw.length > 240) return '';
  if (raw.includes('\\') || /[\0-\x1f\x7f]/.test(raw) || /^(?:[a-z][a-z\d+.-]*:|\/\/|\/|[a-z]:)/i.test(raw)) return '';
  if (!/^[a-zA-Z0-9._/-]+$/.test(raw) || raw.split('/').some((part) => !part || part === '.' || part === '..')) return '';
  const normalized = themeId === 'borealis' ? raw.replace(/^assets\//, '') : raw;
  if (!normalized || !ASSET_EXTENSIONS.has(path.posix.extname(normalized).toLowerCase())) return '';
  return normalized;
}

function isWithin(root, target) {
  const relative = path.relative(root, target);
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

function assertSafeDirectoryTree(rootDir, relativePath) {
  let current = path.resolve(rootDir);
  const rootStat = fs.lstatSync(current);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) throw new Error('unsafe_root');
  for (const segment of relativePath.split('/')) {
    current = path.join(current, segment);
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('unsafe_root');
  }
  return current;
}

function readRegularFile(rootDir, relativePath, maxBytes = MAX_ASSET_BYTES) {
  const root = path.resolve(rootDir);
  let current = root;
  const rootStat = fs.lstatSync(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('unsafe_root');
  const parts = relativePath.split('/');
  for (let index = 0; index < parts.length; index += 1) {
    current = path.join(current, parts[index]);
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink()) throw new Error('asset_symlink');
    if (index < parts.length - 1 && !stat.isDirectory()) throw new Error('asset_path_invalid');
    if (index === parts.length - 1 && (!stat.isFile() || stat.nlink > 1)) {
      throw new Error('asset_file_invalid');
    }
    if (index === parts.length - 1 && stat.size > maxBytes) throw new Error('asset_too_large');
  }
  const realRoot = fs.realpathSync(root);
  const realFile = fs.realpathSync(current);
  if (!isWithin(realRoot, realFile) || realRoot === realFile) throw new Error('asset_path_escape');
  return fsSafe.readBoundedRegularFileSync(current, maxBytes);
}

function resolveThemeAssetPayloadUnsafe({ themeId, assetPath, rootDir, gitRepoDir, dlcOpts }) {
  if (typeof themeId !== 'string' || !THEME_ID_RE.test(themeId) || themeId === 'classic') {
    return { ok: false, error: 'invalid_theme_id' };
  }
  const relative = normalizeAssetPath(assetPath, themeId);
  if (!relative) return { ok: false, error: 'invalid_asset_path' };

  let fileRoot;
  let declaredDigest = '';
  const responsePath = relative;
  let bytes = null;
  if (themeId === 'borealis') {
    const subPath = 'assets/' + relative;
    const dOpts = dlcOpts && typeof dlcOpts === 'object' ? dlcOpts : {};
    const verified = readVerifiedThemePackFiles('borealis', {
      dlcDir: dOpts.dlcDir,
      userDataDir: dOpts.baseDir,
      baseDir: dOpts.baseDir,
      repoRoot: rootDir || DEFAULT_ROOT_DIR,
      gitRepoDir: gitRepoDir || dOpts.gitRepoDir || '',
      trustedEd25519Pubkeys: dOpts.trustedEd25519Pubkeys,
      standaloneDirs: dOpts.standaloneDirs,
      forceDevLocal: dOpts.forceDevLocal === true,
      selectAssetPaths: () => [subPath, relative],
      maxAssetBytes: MAX_ASSET_BYTES,
    });
    if (!verified || !verified.files) return { ok: false, error: 'asset_unavailable' };
    const vBuf = verified.files.get(subPath) || verified.files.get(relative);
    if (!vBuf) return { ok: false, error: 'asset_unavailable' };
    bytes = vBuf;
  } else {
    const dOpts = dlcOpts && typeof dlcOpts === 'object' ? dlcOpts : {};
    let verified = verifyDlcPackage(themeId, dOpts);
    if (!verified?.ok) {
      const pId = resolvePackIdFromThemeId(themeId);
      if (pId && pId !== themeId) verified = verifyDlcPackage(pId, dOpts);
    }
    if (!verified?.ok || verified.manifest?.kind !== 'theme') {
      return { ok: false, error: 'theme_unverified' };
    }
    const files = verified.manifest?.integrity?.files;
    if (verified.manifest?.integrity?.algorithm !== 'sha256' || !files || !Object.hasOwn(files, relative)) {
      return { ok: false, error: 'asset_not_declared' };
    }
    fileRoot = verified.installDir;
    declaredDigest = String(files[relative] || '').toLowerCase();
  }

  if (!bytes) {
    try {
      bytes = readRegularFile(fileRoot, relative);
    } catch (error) {
      return { ok: false, error: error?.message === 'asset_too_large' ? 'asset_too_large' : 'asset_unavailable' };
    }
  }
  if (bytes.byteLength > MAX_ASSET_BYTES) return { ok: false, error: 'asset_too_large' };
  if (declaredDigest) {
    const digest = crypto.createHash('sha256').update(bytes).digest('hex');
    if (digest !== declaredDigest) return { ok: false, error: 'asset_integrity_mismatch' };
  }
  const extension = path.posix.extname(responsePath).toLowerCase();
  const mimeType = extension === '.webp' ? 'image/webp'
    : extension === '.png' ? 'image/png'
      : extension === '.woff2' ? 'font/woff2' : 'text/plain';
  return {
    ok: true,
    themeId,
    assetPath: responsePath,
    mimeType,
    bytes: bytes.byteLength,
    base64: bytes.toString('base64'),
  };
}

export function resolveThemeAssetPayload(input = {}) {
  try {
    return resolveThemeAssetPayloadUnsafe(input);
  } catch {
    return { ok: false, error: 'asset_unavailable' };
  }
}

const MAX_COVER_BYTES = 2 * 1024 * 1024;
const DEFAULT_COVER_TIMEOUT_MS = 8_000;
const INFLIGHT_COVER_FETCHES = new Map();

function isValidWebpBuffer(buf) {
  return Buffer.isBuffer(buf)
    && buf.byteLength >= 12
    && buf.byteLength <= MAX_COVER_BYTES
    && buf.toString('ascii', 0, 4) === 'RIFF'
    && buf.toString('ascii', 8, 12) === 'WEBP';
}

function resolveCoverCacheDir(dOpts = {}) {
  if (dOpts.disableCoverCache === true) return '';
  if (typeof dOpts.coverCacheDir === 'string' && dOpts.coverCacheDir.trim()) return path.resolve(dOpts.coverCacheDir.trim());
  const base = typeof dOpts.baseDir === 'string' && dOpts.baseDir.trim()
    ? path.resolve(dOpts.baseDir.trim())
    : (typeof dOpts.dlcDir === 'string' && dOpts.dlcDir.trim()
      ? path.dirname(path.resolve(dOpts.dlcDir.trim()))
      : getDefaultDlcBaseDir());
  return base ? path.join(base, 'cover-cache') : '';
}

function resolveRemoteCoverUrl(tid, pol, remoteCoverUrl, dOpts = {}) {
  if (typeof remoteCoverUrl === 'string' && remoteCoverUrl.trim()) return remoteCoverUrl.trim();
  const explicit = dOpts.coverUrls?.[pol];
  if (typeof explicit === 'string' && explicit.trim()) return explicit.trim();
  const packId = resolvePackIdFromThemeId(tid);
  const meta = (packId && OFFICIAL_THEME_PACK_META[packId]) || OFFICIAL_THEME_PACK_META[tid] || null;
  const metaUrl = meta?.coverUrls?.[pol];
  return typeof metaUrl === 'string' ? metaUrl.trim() : '';
}

function writeCoverCacheAtomic(cacheDir, fileName, buf) {
  if (!cacheDir || !isValidWebpBuffer(buf)) return false;
  let fd = null;
  let tmp = '';
  try {
    const resolvedDir = path.resolve(cacheDir);
    const parentDir = path.dirname(resolvedDir);
    if (fs.existsSync(parentDir)) assertNotSymlinkSync(parentDir, 'cover cache parent', { allowTrustedGeminiJunction: true });
    if (fs.existsSync(resolvedDir)) {
      const st = assertNotSymlinkSync(resolvedDir, 'cover cache dir', { allowTrustedGeminiJunction: true });
      if (!st.isDirectory()) return false;
    } else {
      fs.mkdirSync(resolvedDir, { recursive: true, mode: 0o700 });
      const created = assertNotSymlinkSync(resolvedDir, 'cover cache dir', { allowTrustedGeminiJunction: true });
      if (!created.isDirectory()) return false;
    }
    const target = path.join(resolvedDir, fileName);
    if (fs.existsSync(target)) assertNotSymlinkSync(target, 'cover cache file');
    tmp = path.join(resolvedDir, `.${fileName}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
    fd = fs.openSync(tmp, 'wx', 0o600);
    fs.writeFileSync(fd, buf);
    fs.closeSync(fd);
    fd = null;
    if (fs.existsSync(target)) assertNotSymlinkSync(target, 'cover cache file');
    fs.renameSync(tmp, target);
    tmp = '';
    return true;
  } catch {
    if (fd !== null) { try { fs.closeSync(fd); } catch {} }
    if (tmp) { try { fs.unlinkSync(tmp); } catch {} }
    return false;
  }
}

export function resolveCoverAssetPayload({ themeId, polarity = 'dark', rootDir, gitRepoDir, dlcOpts } = {}) {
  try {
    const tid = typeof themeId === 'string' ? themeId.trim().toLowerCase() : '';
    const pol = polarity === 'light' ? 'light' : (polarity === 'dark' ? 'dark' : '');
    if (!THEME_ID_RE.test(tid) || !pol) return { ok: false, error: 'invalid_cover_request' };

    let bytes = null;
    let source = 'builtin';
    if (tid !== 'classic' && tid !== 'astra') {
      const dOpts = dlcOpts && typeof dlcOpts === 'object' ? dlcOpts : {};
      const coverPaths = (manifest) => [
        manifest?.entry?.covers?.[pol] || manifest?.covers?.[pol],
        'cover-' + pol + '.webp',
        'covers/' + pol + '.webp',
        'covers/' + tid + '-' + pol + '.webp',
      ].filter((rel) => typeof rel === 'string' && path.posix.extname(rel).toLowerCase() === '.webp');
      const verified = readVerifiedThemePackFiles(tid, {
        dlcDir: dOpts.dlcDir,
        userDataDir: dOpts.baseDir,
        baseDir: dOpts.baseDir,
        repoRoot: rootDir || DEFAULT_ROOT_DIR,
        gitRepoDir: gitRepoDir || dOpts.gitRepoDir || '',
        trustedEd25519Pubkeys: dOpts.trustedEd25519Pubkeys,
        standaloneDirs: dOpts.standaloneDirs,
        forceDevLocal: dOpts.forceDevLocal === true,
        selectAssetPaths: coverPaths,
        maxAssetBytes: MAX_COVER_BYTES,
      });
      if (verified?.files) {
        for (const rel of coverPaths(verified.manifest)) {
          if (rel.includes('..') || rel.includes('\\') || rel.startsWith('/')) continue;
          const buf = verified.files.get(rel);
          if (buf && buf.byteLength > 0 && buf.byteLength <= MAX_COVER_BYTES) {
            bytes = buf;
            source = verified.source || 'dlc';
            break;
          }
        }
      }
    }

    if (!bytes) {
      const roots = [rootDir, DEFAULT_ROOT_DIR].filter((r) => typeof r === 'string' && r.trim());
      for (const r of roots) {
        const coversDir = path.join(path.resolve(r), 'assets', 'covers');
        if (!fs.existsSync(coversDir)) continue;
        try {
          bytes = readRegularFile(coversDir, `${tid}-${pol}.webp`, MAX_COVER_BYTES);
          if (bytes.byteLength <= MAX_COVER_BYTES) {
            source = 'builtin';
            break;
          }
          bytes = null;
        } catch {}
      }
    }
    if (!bytes || !bytes.byteLength || bytes.byteLength > MAX_COVER_BYTES) {
      return { ok: false, error: 'cover_unavailable' };
    }
    return {
      ok: true,
      themeId: tid,
      polarity: pol,
      source,
      mimeType: 'image/webp',
      bytes: bytes.byteLength,
      base64: bytes.toString('base64'),
    };
  } catch {
    return { ok: false, error: 'cover_unavailable' };
  }
}

export async function resolveCoverAssetPayloadAsync({ themeId, polarity = 'dark', rootDir, gitRepoDir, dlcOpts, remoteCoverUrl = '' } = {}) {
  try {
    const tid = typeof themeId === 'string' ? themeId.trim().toLowerCase() : '';
    const pol = polarity === 'light' ? 'light' : (polarity === 'dark' ? 'dark' : '');
    if (!THEME_ID_RE.test(tid) || !pol) return { ok: false, error: 'invalid_cover_request' };

    const local = resolveCoverAssetPayload({ themeId: tid, polarity: pol, rootDir, gitRepoDir, dlcOpts });
    if (local.ok) return local;

    const dOpts = dlcOpts && typeof dlcOpts === 'object' ? dlcOpts : {};
    const cacheDir = resolveCoverCacheDir(dOpts);
    const cacheFile = `${tid}-${pol}.webp`;
    if (cacheDir && fs.existsSync(cacheDir)) {
      try {
        const cached = readRegularFile(cacheDir, cacheFile, MAX_COVER_BYTES);
        if (isValidWebpBuffer(cached)) {
          return { ok: true, themeId: tid, polarity: pol, source: 'cache', mimeType: 'image/webp', bytes: cached.byteLength, base64: cached.toString('base64') };
        }
      } catch {}
    }

    if (dOpts.allowRemoteCover === false) return { ok: false, error: 'cover_unavailable' };
    const url = resolveRemoteCoverUrl(tid, pol, remoteCoverUrl, dOpts);
    if (!url) return { ok: false, error: 'cover_unavailable' };

    const inflightKey = `${tid}|${pol}|${url}|${cacheDir || 'nocache'}`;
    if (INFLIGHT_COVER_FETCHES.has(inflightKey)) return await INFLIGHT_COVER_FETCHES.get(inflightKey);

    const job = (async () => {
      try {
        const timeoutMs = Math.max(500, Number(dOpts.coverTimeoutMs) || DEFAULT_COVER_TIMEOUT_MS);
        const res = await safeTrustedFetch(url, {
          ...dOpts,
          timeoutMs,
          headers: { Accept: 'image/webp, image/*;q=0.8', 'User-Agent': UA },
        });
        if (!res.ok) { await cancelRes(res); return { ok: false, error: 'cover_unavailable' }; }
        const buf = await readResWithLimit(res, MAX_COVER_BYTES);
        if (!isValidWebpBuffer(buf)) return { ok: false, error: 'cover_invalid_format' };
        writeCoverCacheAtomic(cacheDir, cacheFile, buf);
        return { ok: true, themeId: tid, polarity: pol, source: 'remote', mimeType: 'image/webp', bytes: buf.byteLength, base64: buf.toString('base64') };
      } catch {
        return { ok: false, error: 'cover_unavailable' };
      } finally {
        INFLIGHT_COVER_FETCHES.delete(inflightKey);
      }
    })();
    INFLIGHT_COVER_FETCHES.set(inflightKey, job);
    return await job;
  } catch {
    return { ok: false, error: 'cover_unavailable' };
  }
}

export async function handleThemeAssetBinding(
  rpc,
  entry,
  payload,
  executionContextId,
  { isTrustedHostContext, sendFireAndForgetEval } = {},
) {
  if (typeof isTrustedHostContext !== 'function' || typeof sendFireAndForgetEval !== 'function') return;
  const initialContext = typeof executionContextId === 'number'
    ? entry?.contextFrames?.get?.(executionContextId)
    : undefined;
  const expectedDocGen = typeof entry?.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const isTrusted = () => isTrustedHostContext(entry, executionContextId, expectedDocGen, {
    expectedContext: initialContext,
    requireTrackedFrames: true,
  });
  if (!isTrusted() || typeof payload !== 'string' ||
      Buffer.byteLength(payload, 'utf8') > THEME_ASSET_MAX_PAYLOAD_BYTES) return;

  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  const reqId = Number.isSafeInteger(parsed.reqId) && parsed.reqId >= 0
    ? parsed.reqId
    : Number.isSafeInteger(parsed.id) && parsed.id >= 0 ? parsed.id : null;
  if (reqId === null) return;

  const result = resolveThemeAssetPayload({
    themeId: parsed.themeId,
    assetPath: parsed.assetPath,
    rootDir: rpc?.channelOrchestrator?._rootDir,
    gitRepoDir: rpc?.channelOrchestrator?._gitRepoDir,
    dlcOpts: rpc?.channelOrchestrator?._deps?.dlcOpts,
  });
  if (!isTrusted() || entry?.session?.closed) return result;
  await sendFireAndForgetEval(
    entry.session,
    `window.__agPrismThemeAssetResolve?.(${reqId},${formatJsonArgForEval(result)})`,
    executionContextId,
  );
  return result;
}

export const handleThemeAssetRpcBinding = handleThemeAssetBinding;
