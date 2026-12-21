// Manifest schema validation & per-file SHA-256 integrity verification for DLC packs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fsSafe from '../utils/fs-safe.cjs';
import { assertNoSymlink } from '../security/net-guard.mjs';
import { humanError } from './dlc-errors.mjs';
import { DLC_MANIFEST_FILES, DLC_PARADIGM_REGISTRY, MAX_DLC_FILE_COUNT, MAX_DLC_UNCOMPRESSED_BYTES, OFFICIAL_PACK_KINDS, assertSafeEngineRuntimeCacheDir, isDlcExtensionAllowed, isOfficialSignedTheme, isPlainDlcObject, validateDlcPackageFiles } from './dlc-paradigm.mjs';
import { manifestPathFor } from './dlc-migration.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DLC_PACK_ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;
const THEME_CAP_KEYS = Object.freeze(['palette', 'lightPreset', 'darkAura', 'accentTone', 'cornerStyle', 'logoInk', 'supportsWallpaper', 'supportsMascot']);
const ENGINE_CAP_KEYS = Object.freeze(['controlToken', 'bakeDir']);
const MAX_DLC_DIR_DEPTH = 8;
const MAX_DLC_DIRECTORY_ENTRIES = MAX_DLC_FILE_COUNT * 4;
const MAX_LOCAL_DLC_METADATA_BYTES = 512 * 1024;
const FORBIDDEN_DLC_DIRS = new Set(['.git', 'node_modules']);

const fail = (error, extra = {}) => ({
  ok: false, error, ...(error.startsWith('dlc_') ? { code: error, humanError: humanError(error, extra.id || 'package', extra.locale) } : {}), ...extra,
});
const strT = (v) => (typeof v === 'string' ? v.trim() : '');
const isObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const compareSemver = (a, b) => (a[0] - b[0]) || (a[1] - b[1]) || (a[2] - b[2]);
const normCmp = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
export const sha256Hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
export const isWithinDir = (cand, root, allowEq = false) => {
  const c = normCmp(cand), r = normCmp(root);
  return c === r ? allowEq : c.startsWith(r.endsWith(path.sep) ? r : r + path.sep);
};

let cachedPrismVer = null;
function parseSemverCore(raw) {
  const s = strT(raw);
  const m = s && s.length <= 128 ? SEMVER_RE.exec(s) : null;
  if (!m) return null;
  const nums = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (nums.some((n) => !Number.isSafeInteger(n))) return null;
  if ((m[4] && m[4].split('.').some((p) => !p)) || (m[5] && m[5].split('.').some((p) => !p))) return null;
  return nums;
}

function getCurrentPrismVersion(override = null) {
  if (typeof override === 'string' && parseSemverCore(override)) return override.trim();
  if (cachedPrismVer) return cachedPrismVer;
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
    if (parseSemverCore(pkg?.version)) return (cachedPrismVer = pkg.version.trim());
  } catch {}
  return '1.0.9';
}

export function safeRelativeIntegrityPath(raw) {
  const rel = typeof raw === 'string' ? raw.trim() : '';
  if (!rel || rel.includes('\0') || rel.includes('\\') || /^[A-Za-z]:/.test(rel) || rel.startsWith('/') || rel.split('/').some((part) => !part || part === '..' || part === '.')) return false;
  return rel;
}

export function validateDlcPackManifest(raw, { expectedPackId = null, expectedKind = null, currentPrismVersion = null, platform = process.platform, arch = process.arch, locale = 'en', trustedEd25519Pubkeys = null } = {}) {
  if (!isObj(raw)) return fail('invalid_manifest_object');
  const kind = typeof raw.kind === 'string' ? raw.kind : '';
  if (!Object.hasOwn(DLC_PARADIGM_REGISTRY, kind)) return fail('dlc_unknown_kind', { id: strT(raw.id) || 'package', locale });
  const id = strT(raw.id);
  if (!DLC_PACK_ID_RE.test(id) || id === 'classic') return fail('invalid_pack_id');
  if (expectedPackId && id !== String(expectedPackId).trim()) return fail('pack_id_mismatch');
  const official = OFFICIAL_PACK_KINDS[id];
  if ((official && kind !== official.kind) || (expectedKind !== null && kind !== expectedKind)) {
    return fail('dlc_unknown_kind', { id, locale });
  }
  const version = strT(raw.version);
  if (!parseSemverCore(version)) return fail('invalid_pack_version');

  const compat = raw.compat === undefined ? {} : raw.compat;
  if (!isObj(compat)) return fail('invalid_compat');
  const minV = strT(compat.minPrismVersion || raw.minPrismVersion), minCore = parseSemverCore(minV);
  if (!minCore) return fail('invalid_min_prism_version');
  const curV = getCurrentPrismVersion(currentPrismVersion), curCore = parseSemverCore(curV);
  if (curCore && compareSemver(curCore, minCore) < 0) return fail('prism_version_too_old', { required: minV, current: curV });

  const maxV = strT(compat.maxPrismVersion);
  if (maxV) {
    const maxCore = parseSemverCore(maxV);
    if (!maxCore) return fail('invalid_max_prism_version');
    if (curCore && compareSemver(curCore, maxCore) > 0) return fail('prism_version_too_new', { maximum: maxV, current: curV });
  }
  const platforms = compat.platforms === undefined ? null : compat.platforms;
  if (platforms !== null && (!Array.isArray(platforms) || platforms.some((p) => typeof p !== 'string'))) return fail('invalid_compat_platforms');
  if (kind === 'engine-dlc' && (!Array.isArray(platforms) || platforms.length === 0)) return fail('unsupported_platform', { platform, platforms: [] });
  if (Array.isArray(platforms) && platforms.length && !platforms.includes(String(platform))) return fail('unsupported_platform', { platform, platforms });
  if (!Array.isArray(platforms) && strT(raw.platform) && strT(raw.platform) !== String(platform)) {
    return fail('unsupported_platform', { platform, requiredPlatform: strT(raw.platform) });
  }
  const archs = compat.arch === undefined ? null : compat.arch;
  if (archs !== null && (!Array.isArray(archs) || archs.some((a) => typeof a !== 'string'))) return fail('invalid_compat_arch');
  if (kind === 'engine-dlc' && (!Array.isArray(archs) || archs.length === 0)) return fail('unsupported_arch', { arch, architectures: [] });
  if (Array.isArray(archs) && archs.length && !archs.includes(String(arch))) return fail('unsupported_arch', { arch, architectures: archs });

  const lic = strT(raw.license);
  if (!lic || lic.length > 80) return fail('invalid_pack_license');
  const name = raw.name !== undefined ? String(raw.name).trim() : id;
  if (!name || name.length > 120) return fail('invalid_pack_name');
  const parentModule = official?.parentModule
    || (kind === 'ui-addon' && strT(raw.parentModule)) || DLC_PARADIGM_REGISTRY[kind].parentModule;
  if (!/^[A-Za-z][A-Za-z0-9_-]{0,79}$/.test(parentModule)) return fail('invalid_parent_module');

  const desc = strT(raw.description).slice(0, 500), up = strT(raw.upstream).slice(0, 160), repo = strT(raw.repository).slice(0, 200), plat = strT(raw.platform).slice(0, 32);
  const hi = raw.highResource !== undefined ? Boolean(raw.highResource) : undefined, lb = raw.localBridgeSupported !== undefined ? Boolean(raw.localBridgeSupported) : undefined;
  const capKeys = kind === 'theme' ? THEME_CAP_KEYS : [...THEME_CAP_KEYS, ...ENGINE_CAP_KEYS];
  let cap = null;
  if (raw.capabilities !== undefined) {
    if (!isObj(raw.capabilities)) return fail('invalid_theme_capabilities');
    cap = Object.fromEntries(
      capKeys
        .filter((k) => kind === 'theme' || raw.capabilities[k] !== undefined)
        .map((k) => [k, Boolean(raw.capabilities[k])])
    );
  }
  const protocolVersion = Number.isInteger(raw.protocolVersion) && raw.protocolVersion > 0
    ? raw.protocolVersion
    : undefined;
  if ((/prism-periodic-console/i.test(up) || /prism-periodic-console/i.test(repo)) && !/^GPL-3\.0/i.test(lic)) return fail('gpl3_license_required');

  const integrity = raw.integrity;
  if (!isPlainDlcObject(integrity) || integrity.algorithm !== 'sha256' || !isPlainDlcObject(integrity.files) || Object.keys(integrity.files).length === 0) {
    return fail('dlc_integrity_missing', { id, locale });
  }
  let sigAlg;
  if (integrity.sigAlg !== undefined) {
    if (integrity.sigAlg !== 'ed25519') return fail('dlc_integrity_failed', { id, locale });
    sigAlg = integrity.sigAlg;
  }
  if (integrity.sigVersion !== undefined && (integrity.sigVersion !== 2 || kind !== 'theme')) {
    return fail('dlc_integrity_failed', { id, locale });
  }
  let signature;
  if (integrity.signature !== undefined) {
    if (typeof integrity.signature !== 'string') return fail('dlc_integrity_failed', { id, locale });
    const trimmedSig = integrity.signature.trim();
    if (!trimmedSig || trimmedSig.length > 256 || !/^[A-Za-z0-9+/]+={0,2}$/.test(trimmedSig) || trimmedSig.length % 4 === 1) {
      return fail('dlc_integrity_failed', { id, locale });
    }
    if (Buffer.from(trimmedSig, 'base64').length === 0) return fail('dlc_integrity_failed', { id, locale });
    signature = trimmedSig;
  }
  const allowThemeJs = kind === 'theme' && isOfficialSignedTheme(raw, trustedEd25519Pubkeys);
  for (const [rel, hex] of Object.entries(integrity.files)) {
    if (!safeRelativeIntegrityPath(rel) || !isDlcExtensionAllowed(kind, rel, { allowThemeJs }) || path.posix.basename(rel).toLowerCase() === '.dlc-meta.json' || ['dlc.manifest.json', 'manifest.json'].includes(rel)) {
      return fail('dlc_disallowed_extension', { id, locale, file: rel });
    }
    if (typeof hex !== 'string' || !SHA256_HEX_RE.test(hex)) return fail('invalid_integrity_file', { file: rel });
  }
  if (raw.lifecycle !== undefined && !isObj(raw.lifecycle)) return fail('invalid_lifecycle');
  const themeId = kind === 'theme' && strT(raw.themeId) && DLC_PACK_ID_RE.test(strT(raw.themeId)) ? strT(raw.themeId) : undefined;
  const preview = Array.isArray(raw.preview) ? raw.preview.filter((c) => typeof c === 'string' && /^#[0-9a-f]{3,8}$/i.test(c.trim())).slice(0, 8) : undefined;
  const repoUrl = strT(raw.repoUrl || raw.repository).slice(0, 200);
  const safePathList = (arr) => (Array.isArray(arr) ? arr.filter((p) => typeof p === 'string' && safeRelativeIntegrityPath(p)) : []);
  let entry;
  if (kind === 'theme' && isPlainDlcObject(raw.entry)) {
    const rawStyles = raw.entry.styles;
    const styles = Array.isArray(rawStyles)
      ? safePathList(rawStyles)
      : (isPlainDlcObject(rawStyles) ? {
        core: safePathList(rawStyles.core),
        home: safePathList(rawStyles.home),
        workspace: safePathList(rawStyles.workspace),
      } : undefined);
    const engines = safePathList(raw.entry.engines);
    const scripts = safePathList(raw.entry.scripts);
    const dockSlot = typeof raw.entry.dockSlot === 'string' && safeRelativeIntegrityPath(raw.entry.dockSlot) ? raw.entry.dockSlot.trim() : undefined;
    const covers = isPlainDlcObject(raw.entry.covers)
      ? Object.fromEntries(['dark', 'light'].filter((k) => typeof raw.entry.covers[k] === 'string' && safeRelativeIntegrityPath(raw.entry.covers[k])).map((k) => [k, raw.entry.covers[k].trim()]))
      : undefined;
    entry = {
      ...(styles ? { styles } : {}),
      ...(engines.length ? { engines } : {}),
      ...(scripts.length ? { scripts } : {}),
      ...(dockSlot ? { dockSlot } : {}),
      ...(covers && Object.keys(covers).length ? { covers } : {}),
    };
  }
  const covers = kind === 'theme' && isPlainDlcObject(raw.covers)
    ? Object.fromEntries(['dark', 'light'].filter((k) => typeof raw.covers[k] === 'string' && safeRelativeIntegrityPath(raw.covers[k])).map((k) => [k, raw.covers[k].trim()]))
    : undefined;

  return {
    ok: true,
    signedTheme: allowThemeJs,
    manifest: {
      id, kind, name, parentModule, version, minPrismVersion: minV, license: lic,
      ...(themeId ? { themeId } : {}), ...(preview?.length ? { preview } : {}),
      ...(hi !== undefined ? { highResource: hi } : {}), ...(plat ? { platform: plat } : {}),
      ...(lb !== undefined ? { localBridgeSupported: lb } : {}), ...(desc ? { description: desc } : {}),
      ...(up ? { upstream: up } : {}), ...(repo ? { repository: repo } : {}), ...(repoUrl ? { repoUrl } : {}),
      ...(cap ? { capabilities: cap } : {}), ...(entry && Object.keys(entry).length ? { entry } : {}),
      ...(covers && Object.keys(covers).length ? { covers } : {}),
      ...(protocolVersion !== undefined ? { protocolVersion } : {}),
      ...(raw.compat ? { compat: { ...(minV ? { minPrismVersion: minV } : {}), ...(maxV ? { maxPrismVersion: maxV } : {}), ...(Array.isArray(platforms) ? { platforms: [...platforms] } : {}), ...(Array.isArray(archs) ? { arch: [...archs] } : {}) } } : {}),
      integrity: {
        algorithm: 'sha256',
        files: { ...integrity.files },
        ...(sigAlg ? { sigAlg } : {}),
        ...(integrity.sigVersion === 2 ? { sigVersion: 2 } : {}),
        ...(signature ? { signature } : {}),
      },
      ...(raw.provides !== undefined ? { provides: raw.provides } : {}),
      ...(raw.lifecycle !== undefined ? { lifecycle: raw.lifecycle } : {}),
    },
  };
}

export function verifyInstalledPackDir(packId, targetDir, opts = {}) {
  const damaged = (extra = {}) => {
    const code = extra.code || extra.error || 'dlc_integrity_failed';
    return {
      ok: false, id: packId, installed: true, corrupted: true, status: 'corrupted',
      code, error: code, missingFiles: [], mismatchedFiles: [], humanError: humanError(code, packId, opts.locale), ...extra,
    };
  };
  try {
    assertNoSymlink(targetDir, { expectDir: true });
    const manifestPath = manifestPathFor(targetDir);
    if (!manifestPath) return damaged({ missingFiles: ['dlc.manifest.json'] });
    const manifestBytes = fsSafe.readBoundedRegularFileSync(manifestPath, MAX_LOCAL_DLC_METADATA_BYTES);
    const check = validateDlcPackManifest(JSON.parse(manifestBytes.toString('utf8').replace(/^\uFEFF/, '')), {
      expectedPackId: packId, currentPrismVersion: opts.currentPrismVersion, platform: opts.platform, arch: opts.arch, locale: opts.locale,
      trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys,
    });
    if (!check.ok && ['prism_version_too_old', 'prism_version_too_new', 'unsupported_platform', 'unsupported_arch'].includes(check.error)) {
      return { ok: false, id: packId, installed: true, corrupted: false, status: 'incompatible', code: check.error, error: check.error, compatibility: check, humanError: humanError(check.error, packId, opts.locale) };
    }
    if (!check.ok) return damaged({ manifestError: check.error, code: check.error, error: check.error, humanError: humanError(check.error, packId, opts.locale) });
    const files = new Map();
    const pending = [];
    const declared = check.manifest.integrity.files;
    const allowThemeJs = check.signedTheme;
    const isMeta = (rel) => DLC_MANIFEST_FILES.includes(rel) || rel === '.dlc-meta.json';
    let fileCount = 0;
    let scannedEntries = 0;
    let totalBytes = 0;
    const visit = (dir, depth = 0) => {
      if (depth > MAX_DLC_DIR_DEPTH) throw new Error('dlc_depth_exceeded');
      for (const entry of fsSafe.iterateDirectorySync(dir)) {
        if (++scannedEntries > MAX_DLC_DIRECTORY_ENTRIES) throw new Error('dlc_too_many_entries');
        if (FORBIDDEN_DLC_DIRS.has(entry.name.toLowerCase())) throw new Error('dlc_forbidden_dir');
        const abs = path.join(dir, entry.name);
        const stat = fs.lstatSync(abs);
        if (stat.isSymbolicLink()) throw new Error('zip_symlink_not_allowed');
        if (stat.isDirectory()) {
          if (dir === targetDir && check.manifest.id === 'wallpaper-scene-engine' && check.manifest.kind === 'engine-dlc' && entry.name === 'rendered-cache') {
            assertSafeEngineRuntimeCacheDir(abs, 'zip_symlink_not_allowed');
            continue;
          }
          visit(abs, depth + 1);
        } else if (stat.isFile()) {
          const rel = path.relative(targetDir, abs).split(path.sep).join('/');
          fileCount += 1;
          if (fileCount > MAX_DLC_FILE_COUNT) throw new Error('dlc_too_many_files');
          totalBytes += stat.size;
          if (totalBytes > MAX_DLC_UNCOMPRESSED_BYTES) throw new Error('dlc_total_too_large');
          if (!isMeta(rel)) {
            if (!isDlcExtensionAllowed(check.manifest.kind, rel, { allowThemeJs })) throw new Error('dlc_disallowed_extension');
            if (!Object.hasOwn(declared, rel)) throw new Error('dlc_undeclared_file');
          }
          pending.push({ rel, abs });
        } else throw new Error('invalid_entry');
      }
    };
    visit(targetDir);
    let remaining = MAX_DLC_UNCOMPRESSED_BYTES;
    for (const { rel, abs } of pending) {
      const cap = isMeta(rel) ? Math.min(remaining, MAX_LOCAL_DLC_METADATA_BYTES) : remaining;
      const data = abs === manifestPath ? manifestBytes : fsSafe.readBoundedRegularFileSync(abs, cap);
      if (data.length > cap) throw new Error('dlc_total_too_large');
      remaining -= data.length;
      files.set(rel, data);
    }
    for (const required of opts.requiredFiles || []) {
      if (!safeRelativeIntegrityPath(required) || !Object.hasOwn(check.manifest.integrity.files, required)) {
        return damaged({ code: 'dlc_integrity_failed', missingFiles: [required] });
      }
    }
    const meta = files.get('.dlc-meta.json');
    let zipSha256 = '', checkZipHash = true, localBridgeMode = false;
    if (meta) {
      try {
        const parsedMeta = JSON.parse(meta.toString('utf8'));
        zipSha256 = parsedMeta.sha256 || '';
        checkZipHash = parsedMeta.mode !== 'local-we-bridge';
        localBridgeMode = parsedMeta.source === 'local-we-bridge' && parsedMeta.mode === 'local-we-bridge';
      } catch {}
    }
    const verified = validateDlcPackageFiles(check.manifest, files, {
      sha256Hex, trustedEngineReleases: opts.trustedEngineReleases, trustedUiReleases: opts.trustedUiReleases,
      signedTheme: check.signedTheme, trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys, manifest: check.manifest,
      packVersion: check.manifest.version, zipSha256, checkZipHash, localBridgeMode, locale: opts.locale,
    });
    if (!verified.ok) return damaged({ code: verified.code, error: verified.error, file: verified.file, reason: verified.reason, missingFiles: verified.missingFiles || [], mismatchedFiles: verified.mismatchedFiles || [], humanError: verified.humanError });
    return { ok: true, id: packId, installed: true, corrupted: false, status: 'verified', version: check.manifest.version, manifest: check.manifest, installDir: targetDir, checkedFiles: Object.keys(check.manifest.integrity.files) };
  } catch (err) {
    const code = String(err?.message || 'dlc_integrity_failed');
    return damaged({ code, error: code, manifestError: code, humanError: humanError(code, packId, opts.locale) });
  }
}
