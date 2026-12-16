// Manifest schema validation & per-file SHA-256 integrity verification for DLC packs
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertNoSymlink } from '../security/net-guard.mjs';
import { humanError } from './dlc-errors.mjs';
import { DLC_PARADIGM_REGISTRY, OFFICIAL_PACK_KINDS, assertSafeEngineRuntimeCacheDir, isDlcExtensionAllowed, isPlainDlcObject, validateDlcPackageFiles } from './dlc-paradigm.mjs';
import { manifestPathFor } from './dlc-migration.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

export const DLC_PACK_ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
export const SHA256_HEX_RE = /^[0-9a-f]{64}$/;
const SEMVER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/;
const THEME_CAP_KEYS = Object.freeze(['palette', 'lightPreset', 'darkAura', 'accentTone', 'cornerStyle', 'logoInk']);
const ENGINE_CAP_KEYS = Object.freeze(['controlToken', 'bakeDir']);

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

export function validateDlcPackManifest(raw, { expectedPackId = null, expectedKind = null, currentPrismVersion = null, platform = process.platform, arch = process.arch, locale = 'en' } = {}) {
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
  for (const [rel, hex] of Object.entries(integrity.files)) {
    if (!safeRelativeIntegrityPath(rel) || !isDlcExtensionAllowed(kind, rel) || path.posix.basename(rel).toLowerCase() === '.dlc-meta.json' || ['dlc.manifest.json', 'manifest.json'].includes(rel)) {
      return fail('dlc_disallowed_extension', { id, locale, file: rel });
    }
    if (typeof hex !== 'string' || !SHA256_HEX_RE.test(hex)) return fail('invalid_integrity_file', { file: rel });
  }
  if (raw.lifecycle !== undefined && !isObj(raw.lifecycle)) return fail('invalid_lifecycle');

  return {
    ok: true,
    manifest: {
      id, kind, name, parentModule, version, minPrismVersion: minV, license: lic,
      ...(hi !== undefined ? { highResource: hi } : {}), ...(plat ? { platform: plat } : {}),
      ...(lb !== undefined ? { localBridgeSupported: lb } : {}), ...(desc ? { description: desc } : {}),
      ...(up ? { upstream: up } : {}), ...(repo ? { repository: repo } : {}), ...(cap ? { capabilities: cap } : {}),
      ...(protocolVersion !== undefined ? { protocolVersion } : {}),
      ...(raw.compat ? { compat: { ...(minV ? { minPrismVersion: minV } : {}), ...(maxV ? { maxPrismVersion: maxV } : {}), ...(Array.isArray(platforms) ? { platforms: [...platforms] } : {}), ...(Array.isArray(archs) ? { arch: [...archs] } : {}) } } : {}),
      integrity: {
        algorithm: 'sha256',
        files: { ...integrity.files },
        ...(sigAlg ? { sigAlg } : {}),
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
    const check = validateDlcPackManifest(JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, '')), {
      expectedPackId: packId, currentPrismVersion: opts.currentPrismVersion, platform: opts.platform, arch: opts.arch, locale: opts.locale,
    });
    if (!check.ok && ['prism_version_too_old', 'prism_version_too_new', 'unsupported_platform', 'unsupported_arch'].includes(check.error)) {
      return { ok: false, id: packId, installed: true, corrupted: false, status: 'incompatible', code: check.error, error: check.error, compatibility: check, humanError: humanError(check.error, packId, opts.locale) };
    }
    if (!check.ok) return damaged({ manifestError: check.error, code: check.error, error: check.error, humanError: humanError(check.error, packId, opts.locale) });
    const files = new Map();
    const visit = (dir) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const abs = path.join(dir, entry.name);
        const stat = fs.lstatSync(abs);
        if (stat.isSymbolicLink()) throw new Error('zip_symlink_not_allowed');
        if (stat.isDirectory()) {
          if (dir === targetDir && check.manifest.id === 'wallpaper-scene-engine' && check.manifest.kind === 'engine-dlc' && entry.name === 'rendered-cache') {
            assertSafeEngineRuntimeCacheDir(abs, 'zip_symlink_not_allowed');
            continue;
          }
          visit(abs);
        } else if (stat.isFile()) files.set(path.relative(targetDir, abs).split(path.sep).join('/'), fs.readFileSync(abs));
        else throw new Error('invalid_entry');
      }
    };
    visit(targetDir);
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
      trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys, manifest: check.manifest,
      packVersion: check.manifest.version, zipSha256, checkZipHash, localBridgeMode, locale: opts.locale,
    });
    if (!verified.ok) return damaged({ code: verified.code, error: verified.error, file: verified.file, reason: verified.reason, missingFiles: verified.missingFiles || [], mismatchedFiles: verified.mismatchedFiles || [], humanError: verified.humanError });
    return { ok: true, id: packId, installed: true, corrupted: false, status: 'verified', version: check.manifest.version, manifest: check.manifest, installDir: targetDir, checkedFiles: Object.keys(check.manifest.integrity.files) };
  } catch (err) {
    const code = String(err?.message || 'dlc_integrity_failed');
    return damaged({ code, error: code, manifestError: code, humanError: humanError(code, packId, opts.locale) });
  }
}
