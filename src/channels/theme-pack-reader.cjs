// Ch30 / Theme DLC 0-TOCTOU 签名验证读取器与单一 ID 映射（L1，供 channels/dlc/daemon/scripts 共用）
'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  DLC_OFFICIAL_ED25519_PUBKEYS,
  OFFICIAL_THEME_PACKS,
  buildDlcIntegritySignPayload,
  buildDlcThemeMetadataPayload,
  LEGACY_THEME_MANIFEST_METADATA_SHA256,
} = require('../config/dlc-trust-roots.cjs');
const { assertSafeRegularFileSync, iterateDirectorySync, readBoundedRegularFileSync } = require('../utils/fs-safe.cjs');

const MAX_THEME_PACK_FILE_BYTES = 16 * 1024 * 1024;
const MAX_THEME_PACK_FILE_COUNT = 128;
const MAX_THEME_PACK_TOTAL_BYTES = 32 * 1024 * 1024;
const MAX_THEME_PACK_METADATA_BYTES = 128 * 1024;
const MAX_THEME_PACK_DIR_DEPTH = 8;
const MAX_THEME_PACK_DIRECTORY_ENTRIES = 512;
const FORBIDDEN_THEME_DIRS = new Set(['.git', 'node_modules']);
const PACK_ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');
const META_FILES = new Set(['dlc.manifest.json', 'manifest.json', '.dlc-meta.json']);

const OFFICIAL_THEME_PACK_META = Object.freeze({
  'theme-borealis': Object.freeze({
    id: 'theme-borealis',
    kind: 'theme',
    parentModule: 'appearance',
    themeId: 'borealis',
    name: 'Borealis',
    version: '0.1.0-beta.1',
    minPrismVersion: '1.1.0-beta.5',
    license: 'GPL-3.0-only',
    repoUrl: 'https://github.com/RMvdesi/prism-borealis-console',
    repository: 'https://github.com/RMvdesi/prism-borealis-console',
    covers: Object.freeze({ dark: 'covers/borealis-dark.webp', light: 'covers/borealis-light.webp' }),
    coverUrls: Object.freeze({
      dark: 'https://raw.githubusercontent.com/RMvdesi/prism-borealis-console/main/prism-dlc/covers/borealis-dark.webp',
      light: 'https://raw.githubusercontent.com/RMvdesi/prism-borealis-console/main/prism-dlc/covers/borealis-light.webp',
    }),
    highResource: true,
    estimatedBytes: 6_300_000,
    preview: Object.freeze(['#D46B43', '#23344D', '#D9CCE8', '#0D131D']),
    capabilities: Object.freeze({
      palette: false, lightPreset: false, darkAura: false, accentTone: false, cornerStyle: false, logoInk: true, supportsWallpaper: false, supportsMascot: false,
    }),
    description: 'Material You ceramic theme pack with 4x2 seasonal studios, WebGL2 Living Orb and acoustic feedback.',
  }),
});

const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;

function parseSemverParts(raw) {
  if (typeof raw !== 'string') return null;
  const m = SEMVER_RE.exec(raw.trim());
  if (!m) return null;
  const core = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (!core.every(Number.isSafeInteger)) return null;
  const pre = m[4] ? m[4].split('.') : [];
  if (pre.some((id) => !id)) return null;
  if (m[5] && m[5].split('.').some((id) => !id)) return null;
  return { core, pre };
}

function comparePrereleaseId(a, b) {
  const aNum = /^\d+$/.test(a);
  const bNum = /^\d+$/.test(b);
  if (aNum && bNum) {
    const na = BigInt(a);
    const nb = BigInt(b);
    return na < nb ? -1 : na > nb ? 1 : 0;
  }
  if (aNum !== bNum) return aNum ? -1 : 1; // numeric < non-numeric per SemVer 2.0.0
  return a < b ? -1 : a > b ? 1 : 0;
}

// Standard SemVer 2.0.0 comparison (core + prerelease, ignoring build metadata); keeps export name for callers.
function compareSemverCore(a, b) {
  const pa = parseSemverParts(a);
  const pb = parseSemverParts(b);
  if (!pa || !pb) return 0;
  const coreCmp = (pa.core[0] - pb.core[0]) || (pa.core[1] - pb.core[1]) || (pa.core[2] - pb.core[2]);
  if (coreCmp !== 0) return coreCmp < 0 ? -1 : 1;
  if (!pa.pre.length && !pb.pre.length) return 0;
  if (!pa.pre.length) return 1;
  if (!pb.pre.length) return -1;
  const len = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < len; i += 1) {
    if (i >= pa.pre.length) return -1;
    if (i >= pb.pre.length) return 1;
    const cmp = comparePrereleaseId(pa.pre[i], pb.pre[i]);
    if (cmp !== 0) return cmp;
  }
  return 0;
}

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex').toLowerCase();

function parseEd25519PublicKey(entry) {
  if (!entry) return null;
  try {
    if (typeof entry === 'object' && typeof entry.asymmetricKeyType === 'string') {
      return entry.type === 'public' && entry.asymmetricKeyType === 'ed25519' ? entry : null;
    }
    if (Buffer.isBuffer(entry) || entry instanceof Uint8Array) {
      if (entry.length !== 32) return null;
      return crypto.createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, Buffer.from(entry)]), format: 'der', type: 'spki' });
    }
    if (typeof entry !== 'string') return null;
    const s = entry.trim();
    if (!s) return null;
    if (s.includes('BEGIN PUBLIC KEY')) {
      const keyObj = crypto.createPublicKey({ key: s, format: 'pem', type: 'spki' });
      return keyObj.asymmetricKeyType === 'ed25519' ? keyObj : null;
    }
    const raw = /^[0-9a-f]{64}$/i.test(s)
      ? Buffer.from(s, 'hex')
      : (/^[A-Za-z0-9+/]+={0,2}$/.test(s) ? Buffer.from(s, 'base64') : null);
    if (!raw || raw.length !== 32) return null;
    return crypto.createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, raw]), format: 'der', type: 'spki' });
  } catch {
    return null;
  }
}

function verifyManifestEd25519SignatureSync(manifest, extraPubkeys = null) {
  const integrity = manifest?.integrity;
  if (!integrity || typeof integrity !== 'object' || Array.isArray(integrity)) return false;
  if (integrity.sigAlg !== undefined && integrity.sigAlg !== 'ed25519') return false;
  if (typeof integrity.signature !== 'string') return false;
  const sigStr = integrity.signature.trim();
  if (!sigStr || sigStr.length > 256 || !/^[A-Za-z0-9+/]+={0,2}$/.test(sigStr)) return false;
  const sigBuf = Buffer.from(sigStr, 'base64');
  if (sigBuf.length !== 64 || sigBuf.toString('base64').replace(/=+$/, '') !== sigStr.replace(/=+$/, '')) return false;
  let payload, useOfficialKeys;
  try {
    payload = buildDlcIntegritySignPayload(manifest);
    const legacyTheme = manifest.kind === 'theme' && integrity.sigVersion === undefined;
    useOfficialKeys = !legacyTheme
      || sha256(Buffer.from(buildDlcThemeMetadataPayload(manifest))) === LEGACY_THEME_MANIFEST_METADATA_SHA256;
  } catch { return false; }
  if (!payload) return false;
  const payloadBuf = Buffer.from(payload, 'utf8');
  const extras = Array.isArray(extraPubkeys)
    ? extraPubkeys
    : (typeof extraPubkeys === 'string' || Buffer.isBuffer(extraPubkeys) || (extraPubkeys && typeof extraPubkeys === 'object' && extraPubkeys.type === 'public') ? [extraPubkeys] : []);
  for (const entry of [...extras, ...(useOfficialKeys ? DLC_OFFICIAL_ED25519_PUBKEYS : [])]) {
    const keyObj = parseEd25519PublicKey(entry);
    if (!keyObj) continue;
    try {
      if (crypto.verify(null, payloadBuf, keyObj, sigBuf)) return true;
    } catch {}
  }
  return false;
}

function resolveThemeIdFromPackId(packId, manifest = null) {
  const mTid = typeof manifest?.themeId === 'string' ? manifest.themeId.trim() : '';
  if (mTid && mTid !== 'classic' && PACK_ID_RE.test(mTid)) return mTid;
  const raw = typeof packId === 'string' ? packId.trim() : '';
  if (!raw || raw === 'classic') return 'classic';
  if (Object.hasOwn(OFFICIAL_THEME_PACKS, raw)) return OFFICIAL_THEME_PACKS[raw].themeId;
  if (raw.startsWith('theme-') && raw.length > 6) return raw.slice(6);
  return raw;
}

function resolvePackIdFromThemeId(themeId) {
  const raw = typeof themeId === 'string' ? themeId.trim() : '';
  if (!raw || raw === 'classic' || !PACK_ID_RE.test(raw)) return '';
  if (raw.startsWith('theme-')) return raw;
  const candidate = `theme-${raw}`;
  return PACK_ID_RE.test(candidate) ? candidate : '';
}

function isSafeThemeRelPath(rel) {
  if (typeof rel !== 'string' || !rel || rel.includes('\0') || rel.includes('\\') || /^[A-Za-z]:/.test(rel) || rel.startsWith('/')) {
    return false;
  }
  return !rel.split('/').some((seg) => !seg || seg === '.' || seg === '..');
}

function readSafeFileOnce(file, maxBytes) {
  assertSafeRegularFileSync(file, maxBytes);
  return readBoundedRegularFileSync(file, maxBytes);
}

function collectVerifiedDiskFiles(dirPath, realBaseDir, { allowedKeys = null } = {}) {
  const diskFiles = new Map();
  let fileCount = 0;
  let scannedEntries = 0;
  let totalBytes = 0;
  const walk = (cur, depth) => {
    if (depth > MAX_THEME_PACK_DIR_DEPTH) throw new Error('theme_dlc_depth_exceeded');
    for (const ent of iterateDirectorySync(cur)) {
      if (++scannedEntries > MAX_THEME_PACK_DIRECTORY_ENTRIES) throw new Error('theme_dlc_too_many_entries');
      if (FORBIDDEN_THEME_DIRS.has(ent.name.toLowerCase())) throw new Error('theme_dlc_forbidden_dir');
      const abs = path.join(cur, ent.name);
      const st = fs.lstatSync(abs);
      if (st.isSymbolicLink()) throw new Error('theme_dlc_symlink_forbidden');
      if (st.isDirectory()) {
        const realSub = fs.realpathSync(abs);
        const rel = path.relative(realBaseDir, realSub);
        if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('theme_dlc_escape');
        walk(abs, depth + 1);
      } else if (st.isFile()) {
        const rel = path.relative(realBaseDir, fs.realpathSync(abs)).split(path.sep).join('/');
        if (!isSafeThemeRelPath(rel) || st.nlink > 1) throw new Error('invalid_theme_dlc_file');
        if (META_FILES.has(rel)) continue;
        fileCount += 1;
        if (fileCount > MAX_THEME_PACK_FILE_COUNT) throw new Error('theme_dlc_too_many_files');
        if (st.size > MAX_THEME_PACK_FILE_BYTES) throw new Error('theme_dlc_file_too_large');
        totalBytes += st.size;
        if (totalBytes > MAX_THEME_PACK_TOTAL_BYTES) throw new Error('theme_dlc_total_too_large');
        if (allowedKeys && !allowedKeys.has(rel)) throw new Error('theme_dlc_undeclared_file');
        diskFiles.set(rel, null);
      } else {
        throw new Error('invalid_theme_dlc_entry');
      }
    }
  };
  walk(dirPath, 0);
  if (allowedKeys && diskFiles.size !== allowedKeys.size) throw new Error('theme_dlc_file_set_mismatch');
  let remaining = MAX_THEME_PACK_TOTAL_BYTES;
  for (const rel of diskFiles.keys()) {
    const abs = path.join(realBaseDir, ...rel.split('/'));
    const bytes = readSafeFileOnce(abs, Math.min(remaining, MAX_THEME_PACK_FILE_BYTES));
    remaining -= bytes.length;
    diskFiles.set(rel, bytes);
  }
  return diskFiles;
}

function readSignedThemeAssets(realDir, declared, assetPaths, maxAssetBytes) {
  const files = new Map();
  for (const rel of assetPaths) {
    if (!isSafeThemeRelPath(rel) || !Object.hasOwn(declared, rel) || files.has(rel)) continue;
    const parts = rel.split('/');
    let abs = realDir;
    for (const [index, part] of parts.entries()) {
      abs = path.join(abs, part);
      const st = fs.lstatSync(abs);
      if (st.isSymbolicLink() || (index < parts.length - 1 && !st.isDirectory())) {
        throw new Error('invalid_theme_asset_path');
      }
    }
    if (path.relative(abs, fs.realpathSync(abs))) throw new Error('invalid_theme_asset_path');
    const buf = readSafeFileOnce(abs, Math.min(maxAssetBytes, MAX_THEME_PACK_FILE_BYTES));
    if (sha256(buf) !== declared[rel].toLowerCase()) throw new Error('invalid_theme_asset_digest');
    files.set(rel, buf);
    break;
  }
  return files;
}

function tryReadVerifiedThemeDir({
  packId, themeId, dir, expectedParent = null, source = 'dlc', lifecycleBaseDir = '',
  trustedEd25519Pubkeys = null, selectAssetPaths = null, maxAssetBytes = 0,
}) {
  try {
    const dirStat = fs.lstatSync(dir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) return null;
    const realDir = fs.realpathSync(dir);
    if (expectedParent) {
      const rootStat = fs.lstatSync(expectedParent);
      if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return null;
      const realRoot = fs.realpathSync(expectedParent);
      const rel = path.relative(realRoot, realDir);
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return null;
    }

    if (source === 'dlc' && lifecycleBaseDir) {
      const lifecyclePath = path.join(lifecycleBaseDir, 'backups', 'snapshots', 'module-memory.json');
      try {
        const lifecycle = JSON.parse(readSafeFileOnce(lifecyclePath, MAX_THEME_PACK_METADATA_BYTES).toString('utf8'));
        if (lifecycle?.sleepingDlcs?.[packId] || lifecycle?.disabledDlcs?.[packId]) return null;
      } catch (err) {
        if (err?.code !== 'ENOENT') return null;
      }
    }

    let manifestData = null;
    for (const mName of ['dlc.manifest.json', 'manifest.json']) {
      try {
        manifestData = readSafeFileOnce(path.join(dir, mName), MAX_THEME_PACK_METADATA_BYTES);
        break;
      } catch (err) {
        if (err?.code !== 'ENOENT') return null;
      }
    }
    if (!manifestData) return null;
    const manifestHash = sha256(manifestData);
    const manifest = JSON.parse(manifestData.toString('utf8').replace(/^\uFEFF/, ''));

    let meta = null;
    try {
      meta = JSON.parse(readSafeFileOnce(path.join(dir, '.dlc-meta.json'), MAX_THEME_PACK_METADATA_BYTES).toString('utf8'));
    } catch (err) {
      if (err?.code !== 'ENOENT') return null;
    }
    if (meta !== null) {
      if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
      if (meta.id !== packId || meta.sleeping === true) return null;
      if (meta.version && meta.version !== manifest?.version) return null;
      if (meta.manifestSha256 && meta.manifestSha256 !== manifestHash) return null;
    }

    if (manifest?.id !== packId || manifest.kind !== 'theme' || manifest.sleeping === true || manifest.integrity?.algorithm !== 'sha256') {
      return null;
    }
    if (!verifyManifestEd25519SignatureSync(manifest, trustedEd25519Pubkeys)) return null;

    const declared = manifest.integrity.files;
    if (!declared || typeof declared !== 'object' || Array.isArray(declared)) return null;
    const declaredKeys = Object.keys(declared);
    if (!declaredKeys.length || declaredKeys.length > MAX_THEME_PACK_FILE_COUNT) return null;
    for (const rel of declaredKeys) {
      if (!isSafeThemeRelPath(rel) || META_FILES.has(rel)) return null;
      const expectedHex = String(declared[rel] || '').trim().toLowerCase();
      if (!SHA256_HEX_RE.test(expectedHex)) return null;
    }
    const assetOnly = typeof selectAssetPaths === 'function';
    const files = assetOnly
      ? readSignedThemeAssets(realDir, declared, selectAssetPaths(manifest), maxAssetBytes)
      : collectVerifiedDiskFiles(dir, realDir, { allowedKeys: new Set(declaredKeys) });
    if (!assetOnly && (files.size !== declaredKeys.length
      || declaredKeys.some((rel) => !files.has(rel) || sha256(files.get(rel)) !== declared[rel].toLowerCase()))) {
      return null;
    }
    return {
      source,
      packId,
      themeId: resolveThemeIdFromPackId(packId, manifest) || themeId,
      version: String(manifest.version || ''),
      manifest,
      installDir: realDir,
      removable: source === 'dlc',
      files,
    };
  } catch {
    return null;
  }
}

function tryReadVerifiedThemeDlc({ packId, themeId, dlcRoot, lifecycleBaseDir, trustedEd25519Pubkeys, selectAssetPaths, maxAssetBytes }) {
  try {
    const rootStat = fs.lstatSync(dlcRoot);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) return null;
    const dir = path.resolve(dlcRoot, packId);
    const dirStat = fs.lstatSync(dir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) return null;
    const realRoot = fs.realpathSync(dlcRoot);
    if (path.relative(path.join(realRoot, packId), fs.realpathSync(dir))) return null;
    return tryReadVerifiedThemeDir({
      packId, themeId, dir, expectedParent: dlcRoot, source: 'dlc', lifecycleBaseDir, trustedEd25519Pubkeys,
      selectAssetPaths, maxAssetBytes,
    });
  } catch {
    return null;
  }
}

function resolveStandaloneCandidateDirs(themeId, opts = {}) {
  if (Array.isArray(opts.standaloneDirs)) {
    return opts.standaloneDirs.filter((d) => typeof d === 'string' && d.trim()).map((d) => path.resolve(d.trim()));
  }
  const homeDir = opts.homeDir || os.homedir();
  const cfgDir = opts.geminiConfigDir || path.join(path.resolve(homeDir), '.gemini', 'config');
  const pluginsDir = path.join(cfgDir, 'plugins');
  const names = themeId === 'borealis' ? ['borealis', 'prism-borealis-console'] : [themeId, `prism-${themeId}-console`];
  const out = [];
  for (const name of names) {
    out.push(path.join(pluginsDir, name));
    out.push(path.join(pluginsDir, name, 'prism-dlc'));
  }
  return out;
}

function tryReadStandaloneThemePack({ packId, themeId, opts = {} }) {
  const candidates = resolveStandaloneCandidateDirs(themeId, opts);
  for (const dir of candidates) {
    const parent = path.dirname(dir);
    const verified = tryReadVerifiedThemeDir({
      packId,
      themeId,
      dir,
      expectedParent: fs.existsSync(parent) ? parent : null,
      source: 'standalone',
      trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys,
      selectAssetPaths: opts.selectAssetPaths,
      maxAssetBytes: opts.maxAssetBytes,
    });
    if (verified) return verified;
  }
  return null;
}

function discoverStandaloneThemePacks(opts = {}) {
  const out = [];
  for (const [packId, meta] of Object.entries(OFFICIAL_THEME_PACK_META)) {
    const hit = tryReadStandaloneThemePack({ packId, themeId: meta.themeId, opts });
    if (hit) out.push(hit);
  }
  return out;
}

function isValidLocalGitDir(dirPath) {
  if (typeof dirPath !== 'string' || !dirPath.trim()) return false;
  const raw = dirPath.trim();
  if (/^(?:\\\\|\/\/)/.test(raw)) return false;
  const resolved = path.resolve(raw);
  try {
    const st = fs.lstatSync(resolved);
    if (st.isSymbolicLink() || !st.isDirectory()) return false;
    const gitMarker = path.join(resolved, '.git');
    if (!fs.existsSync(gitMarker)) return false;
    const gst = fs.lstatSync(gitMarker);
    return !gst.isSymbolicLink() && (gst.isDirectory() || gst.isFile());
  } catch {
    return false;
  }
}

function tryReadLocalDevThemeFiles({ packId, themeId, repoRoot, gitRepoDir, devVendorSubdir }) {
  try {
    const candidate = (typeof gitRepoDir === 'string' && gitRepoDir.trim())
      ? gitRepoDir.trim()
      : (repoRoot || path.join(__dirname, '..', '..'));
    if (/^(?:\\\\|\/\/)/.test(candidate)) return null;
    const repo = path.resolve(candidate);
    if (!isValidLocalGitDir(repo)) return null;
    const sub = typeof devVendorSubdir === 'string' && devVendorSubdir.trim() ? devVendorSubdir.trim() : themeId;
    if (!sub || sub.includes('..') || /[\\/]/.test(sub)) return null;
    const vendorDir = path.join(repo, 'vendor', sub);
    if (fs.existsSync(vendorDir)) {
      const repoStat = fs.lstatSync(repo);
      const vParentStat = fs.lstatSync(path.join(repo, 'vendor'));
      const dirStat = fs.lstatSync(vendorDir);
      if (!repoStat.isSymbolicLink() && !vParentStat.isSymbolicLink() && !dirStat.isSymbolicLink() && dirStat.isDirectory()) {
        const realRepo = fs.realpathSync(repo);
        const realDir = fs.realpathSync(vendorDir);
        const rel = path.relative(realRepo, realDir);
        if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) {
          const files = collectVerifiedDiskFiles(vendorDir, realDir);
          if (files.size) return { source: 'dev-local', packId, themeId, version: 'dev-local', installDir: realDir, files };
        }
      }
    }
    if (sub === 'borealis') {
      const envDir = process.env.PRISM_BOREALIS_SRC_DIR ? path.resolve(process.env.PRISM_BOREALIS_SRC_DIR) : '';
      const sibCandidates = [envDir, path.join(path.dirname(repo), 'prism-borealis-console', 'prism-dlc'), path.join(path.dirname(path.dirname(repo)), 'prism-borealis-console', 'prism-dlc')].filter(Boolean);
      for (const sibDir of sibCandidates) {
        try {
          if (!fs.existsSync(sibDir)) continue;
          const st = fs.lstatSync(sibDir);
          if (st.isSymbolicLink() || !st.isDirectory()) continue;
          const realDir = fs.realpathSync(sibDir);
          const files = collectVerifiedDiskFiles(sibDir, realDir);
          if (!files.size) continue;
          let manifest = null;
          try {
            const mp = path.join(sibDir, 'dlc.manifest.json');
            if (fs.existsSync(mp)) manifest = JSON.parse(readSafeFileOnce(mp, MAX_THEME_PACK_METADATA_BYTES).toString('utf8'));
          } catch {}
          return { source: 'dev-local', packId, themeId, version: 'dev-local', installDir: realDir, manifest, files };
        } catch {}
      }
    }
    return null;
  } catch {
    return null;
  }
}

function readVerifiedThemePackFiles(themeIdOrPackId, opts = {}) {
  const themeId = resolveThemeIdFromPackId(themeIdOrPackId);
  const packId = resolvePackIdFromThemeId(themeIdOrPackId);
  if (!themeId || themeId === 'classic' || !packId) return null;
  const homeDir = opts.homeDir || os.homedir();
  const baseDir = opts.userDataDir || opts.baseDir || path.join(homeDir, '.gemini', 'antigravity', 'sidecar_data', 'obsidian-prism');
  const dlcRoot = opts.dlcDir || path.join(baseDir, 'dlc');
  const repoRoot = opts.repoRoot || opts.rootDir || path.join(__dirname, '..', '..');
  const gitRepoDir = typeof opts.gitRepoDir === 'string' ? opts.gitRepoDir : '';

  if (opts.forceDevLocal !== true) {
    const dlc = tryReadVerifiedThemeDlc({
      packId,
      themeId,
      dlcRoot,
      lifecycleBaseDir: opts.baseDir || opts.rootDir || '',
      trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys,
      selectAssetPaths: opts.selectAssetPaths,
      maxAssetBytes: opts.maxAssetBytes,
    });
    if (dlc) return dlc;
    const standalone = tryReadStandaloneThemePack({ packId, themeId, opts });
    if (standalone) return standalone;
  }
  if (opts.forceDevLocal !== true && process.env.PRISM_LOCAL_DLC_DEV !== '1') return null;
  return tryReadLocalDevThemeFiles({
    packId,
    themeId,
    repoRoot,
    gitRepoDir,
    devVendorSubdir: opts.devVendorSubdir || themeId,
  });
}

module.exports = {
  MAX_THEME_PACK_FILE_BYTES,
  MAX_THEME_PACK_FILE_COUNT,
  MAX_THEME_PACK_TOTAL_BYTES,
  MAX_THEME_PACK_METADATA_BYTES,
  OFFICIAL_THEME_PACK_META,
  compareSemverCore,
  isValidLocalGitDir,
  verifyManifestEd25519SignatureSync,
  resolveThemeIdFromPackId,
  resolvePackIdFromThemeId,
  discoverStandaloneThemePacks,
  readVerifiedThemePackFiles,
};
