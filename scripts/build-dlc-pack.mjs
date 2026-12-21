import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DLC_PARADIGM_REGISTRY, OFFICIAL_PACK_KINDS, prepareDlcZipInstall, scanCss, scanJs } from '../src/dlc/dlc-paradigm.mjs';
import { OFFICIAL_THEME_PACK_META, resolvePackIdFromThemeId, resolveThemeIdFromPackId } from '../src/channels/theme-pack-reader.cjs';
import { DLC_PACK_ID_RE, SHA256_HEX_RE, validateDlcPackManifest, sha256Hex } from '../src/dlc/dlc-integrity.mjs';
import { parseSafeZipBuffer, validateZipEntryPath } from '../src/dlc/dlc-zip.mjs';
import { assertNoSymlink } from '../src/security/net-guard.mjs';

import { buildZip } from './build-common.mjs';
import { PERIODIC_3D_ONLY_FILES } from '../src/channels/builders-studio.cjs';
import { buildDlcIntegritySignPayload } from '../src/config/dlc-trust-roots.cjs';

export const DLC_CATALOG_SCHEMA_VERSION = 1;
const PACK_ID = 'periodic-keyboard-3d';
const PACK_VERSION = '1.1.0';
const ENGINE_PACK_ID = 'wallpaper-scene-engine';
const ENGINE_PACK_VERSION = '1.1.0';
const ENGINE_BRIDGE_REL = 'bin/obsidian-prism-wgc-bridge.exe';
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER_RE = /^v?\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const isPlainObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));

function buildZipEntriesSummary(entries) {
  return entries
    .map((entry) => ({
      path: entry.name ?? entry.path,
      sha256: sha256Hex(entry.data),
      bytes: entry.data.length,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));
}

function writeJsonAtomicLf(filePath, payload) {
  const resolved = assertNoSymlink(filePath);
  const dir = path.dirname(resolved);
  fs.mkdirSync(dir, { recursive: true });
  assertNoSymlink(dir, { expectDir: true });
  const tmpPath = path.join(dir, `.${path.basename(resolved)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`);
  try {
    fs.writeFileSync(tmpPath, `${JSON.stringify(payload, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
    fs.renameSync(tmpPath, resolved);
  } catch (err) {
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    throw err;
  }
}

function findExistingZipForEntry(pack, searchDirs) {
  const candidates = [];
  try {
    const base = path.posix.basename(new URL(pack.url).pathname);
    if (base && base.endsWith('.zip')) candidates.push(base);
  } catch {}
  const canonicalName = `${pack.id}-v${pack.version}.zip`;
  if (!candidates.includes(canonicalName)) candidates.push(canonicalName);
  for (const dir of searchDirs) {
    if (!dir) continue;
    for (const name of candidates) {
      const candidate = path.join(dir, name);
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return null;
}

function validatePreservedCatalogPack(rawPack, searchDirs) {
  if (!isPlainObj(rawPack)) throw new Error('invalid_existing_dlc_pack');
  const id = typeof rawPack.id === 'string' ? rawPack.id.trim() : '';
  if (!DLC_PACK_ID_RE.test(id) || id === 'classic') throw new Error(`invalid_existing_dlc_pack_id:${id}`);
  const kind = typeof rawPack.kind === 'string' ? rawPack.kind.trim() : '';
  if (!Object.hasOwn(DLC_PARADIGM_REGISTRY, kind)) throw new Error(`invalid_existing_dlc_pack_kind:${id}`);
  const official = OFFICIAL_PACK_KINDS[id];
  if (official && kind !== official.kind) throw new Error(`invalid_existing_dlc_pack_kind:${id}`);
  const version = typeof rawPack.version === 'string' ? rawPack.version.trim() : '';
  if (!SEMVER_RE.test(version)) throw new Error(`invalid_existing_dlc_pack_version:${id}`);
  const minPrismVersion = typeof rawPack.minPrismVersion === 'string' ? rawPack.minPrismVersion.trim() : '';
  if (!SEMVER_RE.test(minPrismVersion)) throw new Error(`invalid_existing_dlc_pack_min_version:${id}`);
  const license = typeof rawPack.license === 'string' ? rawPack.license.trim() : '';
  if (!license || license.length > 80) throw new Error(`invalid_existing_dlc_pack_license:${id}`);
  const url = typeof rawPack.url === 'string' ? rawPack.url.trim() : '';
  let parsedUrl;
  try { parsedUrl = new URL(url); } catch { parsedUrl = null; }
  if (!parsedUrl || parsedUrl.protocol !== 'https:') throw new Error(`invalid_existing_dlc_pack_url:${id}`);
  const sha256 = typeof rawPack.sha256 === 'string' ? rawPack.sha256.trim().toLowerCase() : '';
  if (!SHA256_HEX_RE.test(sha256)) throw new Error(`invalid_existing_dlc_pack_sha256:${id}`);

  const hasSizeBytes = rawPack.sizeBytes !== undefined;
  const hasBytes = rawPack.bytes !== undefined;
  if (!hasSizeBytes && !hasBytes) throw new Error(`invalid_existing_dlc_pack_bytes:${id}`);
  const sizeVal = hasSizeBytes ? rawPack.sizeBytes : rawPack.bytes;
  const bytesVal = hasBytes ? rawPack.bytes : rawPack.sizeBytes;
  if (!Number.isSafeInteger(sizeVal) || sizeVal <= 0 || !Number.isSafeInteger(bytesVal) || bytesVal <= 0 || sizeVal !== bytesVal) {
    throw new Error(`invalid_existing_dlc_pack_bytes:${id}`);
  }

  if (!Array.isArray(rawPack.files) || rawPack.files.length === 0) throw new Error(`invalid_existing_dlc_pack_files:${id}`);
  const seenFiles = new Set();
  for (const rel of rawPack.files) {
    if (typeof rel !== 'string' || seenFiles.has(rel)) throw new Error(`invalid_existing_dlc_pack_files:${id}`);
    const pathCheck = validateZipEntryPath(rel, { kind, allowThemeJs: kind === 'theme' && id.startsWith('theme-') });
    if (!pathCheck.ok) throw new Error(`invalid_existing_dlc_pack_files:${id}:${rel}`);
    seenFiles.add(rel);
  }

  let normalizedEntries = null;
  if (rawPack.entries !== undefined) {
    if (!Array.isArray(rawPack.entries) || rawPack.entries.length === 0) throw new Error(`invalid_existing_dlc_pack_entries:${id}`);
    const entryMap = new Map();
    for (const ent of rawPack.entries) {
      if (!isPlainObj(ent) || typeof ent.path !== 'string') throw new Error(`invalid_existing_dlc_pack_entries:${id}`);
      const entSha = typeof ent.sha256 === 'string' ? ent.sha256.trim().toLowerCase() : '';
      if (!SHA256_HEX_RE.test(entSha) || !Number.isSafeInteger(ent.bytes) || ent.bytes < 0) {
        throw new Error(`invalid_existing_dlc_pack_entries:${id}:${ent.path}`);
      }
      if (ent.path !== 'dlc.manifest.json') {
        const pc = validateZipEntryPath(ent.path, { kind, allowThemeJs: kind === 'theme' && id.startsWith('theme-') });
        if (!pc.ok) throw new Error(`invalid_existing_dlc_pack_entries:${id}:${ent.path}`);
      }
      if (entryMap.has(ent.path)) throw new Error(`duplicate_existing_dlc_pack_entry:${id}:${ent.path}`);
      entryMap.set(ent.path, { path: ent.path, sha256: entSha, bytes: ent.bytes });
    }
    for (const rel of seenFiles) {
      if (!entryMap.has(rel)) throw new Error(`missing_existing_dlc_pack_entry:${id}:${rel}`);
    }
    normalizedEntries = [...entryMap.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  const localZipPath = findExistingZipForEntry({ id, version, url }, searchDirs);
  if (localZipPath) {
    const resolvedZip = assertNoSymlink(localZipPath);
    const st = fs.lstatSync(resolvedZip);
    if (st.isSymbolicLink() || !st.isFile()) throw new Error(`invalid_existing_dlc_zip:${id}`);
    const zipBuf = fs.readFileSync(resolvedZip);
    if (zipBuf.length !== sizeVal) throw new Error(`existing_pack_size_mismatch:${id}`);
    if (sha256Hex(zipBuf) !== sha256) throw new Error(`existing_pack_sha256_mismatch:${id}`);
    const parsedZip = parseSafeZipBuffer(zipBuf, { kind });
    if (!parsedZip.ok) throw new Error(`existing_pack_zip_invalid:${id}:${parsedZip.error}`);
    const manifestEntry = parsedZip.entries.find((e) => e.path === 'dlc.manifest.json') || parsedZip.entries.find((e) => e.path === 'manifest.json');
    if (!manifestEntry) throw new Error(`existing_pack_missing_manifest:${id}`);
    const innerManifest = JSON.parse(manifestEntry.data.toString('utf8').replace(/^\uFEFF/, ''));
    const mCheck = validateDlcPackManifest(innerManifest, {
      expectedPackId: id,
      expectedKind: kind,
      currentPrismVersion: minPrismVersion,
      ...(Array.isArray(innerManifest?.compat?.platforms) && innerManifest.compat.platforms.length ? { platform: innerManifest.compat.platforms[0] } : {}),
      ...(Array.isArray(innerManifest?.compat?.arch) && innerManifest.compat.arch.length ? { arch: innerManifest.compat.arch[0] } : {}),
    });
    if (!mCheck.ok || mCheck.manifest.version !== version) throw new Error(`existing_pack_manifest_mismatch:${id}`);
    const actualEntries = buildZipEntriesSummary(parsedZip.entries);
    const actualMap = new Map(actualEntries.map((e) => [e.path, e]));
    for (const rel of seenFiles) {
      const actual = actualMap.get(rel);
      if (!actual || innerManifest.integrity.files[rel] !== actual.sha256) {
        throw new Error(`existing_pack_entry_sha256_mismatch:${id}:${rel}`);
      }
    }
    if (normalizedEntries) {
      if (normalizedEntries.length !== actualEntries.length) throw new Error(`existing_pack_entries_mismatch:${id}`);
      for (let i = 0; i < actualEntries.length; i += 1) {
        if (
          normalizedEntries[i].path !== actualEntries[i].path ||
          normalizedEntries[i].sha256 !== actualEntries[i].sha256 ||
          normalizedEntries[i].bytes !== actualEntries[i].bytes
        ) {
          throw new Error(`existing_pack_entries_mismatch:${id}:${actualEntries[i].path}`);
        }
      }
    } else {
      normalizedEntries = actualEntries;
    }
  }

  return {
    ...rawPack,
    id,
    kind,
    version,
    minPrismVersion,
    license,
    url,
    sha256,
    sizeBytes: sizeVal,
    bytes: sizeVal,
    ...(normalizedEntries ? { entries: normalizedEntries } : {}),
  };
}

export function mergeCatalogManifest({ resolvedOut, newSummary, mergeManifest = true, mergeManifestPath = '' } = {}) {
  const outManifestPath = path.join(resolvedOut, 'manifest.json');
  const explicitSource = typeof mergeManifestPath === 'string' && mergeManifestPath.trim()
    ? path.resolve(mergeManifestPath.trim())
    : '';
  const sourcePath = mergeManifest === false ? '' : (explicitSource || (fs.existsSync(outManifestPath) ? outManifestPath : ''));

  const preserved = [];
  if (sourcePath) {
    const resolvedSource = assertNoSymlink(sourcePath);
    if (!fs.existsSync(resolvedSource)) throw new Error(`missing_merge_manifest:${resolvedSource}`);
    const st = fs.lstatSync(resolvedSource);
    if (st.isSymbolicLink() || !st.isFile()) throw new Error(`invalid_merge_manifest:${resolvedSource}`);
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(resolvedSource, 'utf8').replace(/^\uFEFF/, ''));
    } catch {
      throw new Error(`invalid_existing_dlc_manifest:${resolvedSource}`);
    }
    if (!isPlainObj(parsed) || !Array.isArray(parsed.packs)) {
      throw new Error(`invalid_existing_dlc_manifest:${resolvedSource}`);
    }
    if (parsed.schemaVersion !== undefined && parsed.schemaVersion !== DLC_CATALOG_SCHEMA_VERSION) {
      throw new Error(`unsupported_existing_dlc_manifest_schema:${parsed.schemaVersion}`);
    }
    const searchDirs = [...new Set([path.dirname(resolvedSource), resolvedOut])];
    const seenPreservedIds = new Set();
    for (const rawPack of parsed.packs) {
      const candidateId = isPlainObj(rawPack) && typeof rawPack.id === 'string' ? rawPack.id.trim() : '';
      if (candidateId === newSummary.id) continue;
      const valid = validatePreservedCatalogPack(rawPack, searchDirs);
      if (seenPreservedIds.has(valid.id)) throw new Error(`duplicate_existing_dlc_pack:${valid.id}`);
      seenPreservedIds.add(valid.id);
      preserved.push(valid);
    }
  }

  const packs = [newSummary, ...preserved].sort((a, b) => a.id.localeCompare(b.id));
  const catalog = { schemaVersion: DLC_CATALOG_SCHEMA_VERSION, packs };
  writeJsonAtomicLf(outManifestPath, catalog);
  return { manifestPath: outManifestPath, catalog };
}

function readSources(rootDir) {
  const sourceDir = path.join(rootDir, 'vendor', 'periodic-picker');
  const files = new Map();
  for (const name of PERIODIC_3D_ONLY_FILES) {
    const filePath = path.join(sourceDir, name);
    const stat = fs.lstatSync(filePath);
    if (!stat.isFile() || stat.isSymbolicLink()) throw new Error(`missing_periodic_3d_source:${name}`);
    files.set(name, fs.readFileSync(filePath));
  }
  return files;
}

function makeManifest(files) {
  return {
    id: PACK_ID,
    kind: 'ui-addon',
    parentModule: 'periodicModelPicker',
    name: '3D Periodic Keyboard',
    version: PACK_VERSION,
    compat: { minPrismVersion: '1.0.9' },
    license: 'GPL-3.0-only',
    upstream: 'https://github.com/RMvdesi/prism-periodic-console',
    repository: 'https://github.com/RMvdesi/prism-periodic-console',
    description: '3D Periodic Keyboard UI add-on (GPL-3.0-only), integrated from RMvdesi/prism-periodic-console.',
    integrity: {
      algorithm: 'sha256',
      files: Object.fromEntries([...files].map(([name, data]) => [name, sha256Hex(data)])),
    },
  };
}

export function maybeSignDlcManifest(manifest, privateKeyInput = '') {
  let keyObj = null;
  if (privateKeyInput && typeof privateKeyInput === 'object' && typeof privateKeyInput.asymmetricKeyType === 'string') {
    keyObj = privateKeyInput;
  } else {
    const raw = String(privateKeyInput ?? '').trim() || String(process.env.DLC_ED25519_PRIVATE_KEY ?? '').trim();
    if (!raw) return manifest;
    const pem = raw.includes('\\n') ? raw.replace(/\\r\\n|\\n/g, '\n') : raw;
    keyObj = crypto.createPrivateKey({ key: pem, format: 'pem' });
  }
  if (keyObj.type !== 'private' || keyObj.asymmetricKeyType !== 'ed25519') {
    throw new Error('invalid_dlc_ed25519_private_key');
  }
  manifest.integrity.sigAlg = 'ed25519';
  if (manifest.kind === 'theme') manifest.integrity.sigVersion = 2;
  const payload = buildDlcIntegritySignPayload(manifest);
  if (!payload) throw new Error('invalid_dlc_sign_payload');
  const sig = crypto.sign(null, Buffer.from(payload, 'utf8'), keyObj);
  manifest.integrity.signature = sig.toString('base64');
  return manifest;
}

export function buildPeriodic3dZip({
  rootDir = ROOT_DIR,
  outDir = null,
  mergeManifest = true,
  mergeManifestPath = '',
  ed25519PrivateKey = '',
  ed25519PublicKeys = null,
} = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedOut = path.resolve(outDir || path.join(resolvedRoot, 'dist', 'dlc'));
  const files = readSources(resolvedRoot);
  const manifest = makeManifest(files);
  maybeSignDlcManifest(manifest, ed25519PrivateKey);
  const manifestData = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const entries = [{ name: 'dlc.manifest.json', data: manifestData }, ...[...files].map(([name, data]) => ({ name, data }))];
  const zip = buildZip(entries);
  const trustedUiReleases = {
    [PACK_ID]: { files: Object.fromEntries(Object.entries(manifest.integrity.files).map(([k, v]) => [k, [v]])) },
  };
  const prepared = prepareDlcZipInstall(zip, {
    expectedPackId: PACK_ID,
    expectedKind: 'ui-addon',
    currentPrismVersion: '1.0.9',
    trustedUiReleases,
    ...(ed25519PublicKeys ? { trustedEd25519Pubkeys: ed25519PublicKeys } : {}),
  }, {
    parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath, sha256Hex,
  });
  if (!prepared.ok) throw new Error(`periodic_3d_zip_self_check_failed:${prepared.error}`);
  fs.mkdirSync(resolvedOut, { recursive: true });
  const zipPath = path.join(resolvedOut, `${PACK_ID}-v${PACK_VERSION}.zip`);
  const packageSha256 = prepared.actualSha;
  fs.writeFileSync(zipPath, zip);
  const summary = {
    id: PACK_ID, kind: manifest.kind, parentModule: manifest.parentModule, name: manifest.name,
    version: PACK_VERSION, license: manifest.license, upstream: manifest.upstream,
    repository: manifest.repository, description: manifest.description,
    minPrismVersion: manifest.compat.minPrismVersion,
    url: `https://rmvdesi.github.io/obsidian-prism/dlc/${path.basename(zipPath)}`,
    sha256: packageSha256, sizeBytes: zip.length, bytes: zip.length, files: [...files.keys()],
    entries: buildZipEntriesSummary(entries),
  };
  const { manifestPath, catalog } = mergeCatalogManifest({ resolvedOut, newSummary: summary, mergeManifest, mergeManifestPath });
  return { ...summary, fileHashes: manifest.integrity.files, ok: true, zipPath, manifestPath, schemaVersion: catalog.schemaVersion, packs: catalog.packs };
}

function collectThemePackSourceFiles(srcDir, { includeBridge = false } = {}) {
  const allowedExts = new Set(['.js', '.css', '.json', '.png', '.webp', '.woff2', '.glsl', '.md', '.txt']);
  const skippedDirs = new Set(['.git', 'node_modules']);
  const files = new Map(), realRoot = fs.realpathSync(srcDir);
  let totalBytes = 0;
  const walk = (cur, depth = 0) => {
    if (depth > 8) throw new Error(`theme_pack_depth_exceeded:${cur}`);
    for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
      if (skippedDirs.has(ent.name.toLowerCase())) continue;
      const abs = path.join(cur, ent.name), st = fs.lstatSync(abs);
      if (st.isSymbolicLink()) throw new Error(`refused_theme_symlink:${abs}`);
      if (st.isDirectory()) { walk(abs, depth + 1); continue; }
      if (!st.isFile()) continue;
      const rel = path.relative(realRoot, fs.realpathSync(abs)).split(path.sep).join('/');
      if (['dlc.manifest.json', 'manifest.json', '.dlc-meta.json'].includes(rel)) continue;
      if (!includeBridge && rel.toLowerCase() === 'borealis-asset-bridge.js') continue;
      const ext = path.posix.extname(rel).toLowerCase();
      if (!allowedExts.has(ext)) continue;
      if (files.size >= 128) throw new Error(`theme_pack_too_many_files:${srcDir}`);
      totalBytes += st.size;
      if (totalBytes > 32 * 1024 * 1024) throw new Error(`theme_pack_total_too_large:${srcDir}`);
      const buf = fs.readFileSync(abs);
      const reason = ext === '.js' ? scanJs(buf) : ext === '.css' ? scanCss(buf, rel) : null;
      if (reason) throw new Error(`theme_pack_scan_${ext.slice(1)}_failed:${rel}:${reason}`);
      files.set(rel, buf);
    }
  };
  walk(srcDir);
  if (!files.size) throw new Error(`empty_theme_pack_source:${srcDir}`);
  return files;
}

export function buildThemePackZip({
  packId = 'theme-borealis', themeId = '', srcDir = '', rootDir = ROOT_DIR, outDir = null,
  version = '', name = '', description = '', minPrismVersion = '', url = '', preview = null,
  mergeManifest = true, mergeManifestPath = '', ed25519PrivateKey = '', ed25519PublicKeys = null,
} = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const resolvedPackId = resolvePackIdFromThemeId(packId) || String(packId || '').trim();
  if (!DLC_PACK_ID_RE.test(resolvedPackId) || resolvedPackId === 'classic') throw new Error(`invalid_theme_pack_id:${packId}`);
  const meta = OFFICIAL_THEME_PACK_META[resolvedPackId] || {};
  const resolvedThemeId = resolveThemeIdFromPackId(themeId || meta.themeId || resolvedPackId);
  const resolvedSrc = path.resolve(srcDir || path.join(resolvedRoot, 'vendor', resolvedThemeId));
  if (!fs.existsSync(resolvedSrc)) throw new Error(`missing_theme_pack_source:${resolvedSrc}`);
  const files = collectThemePackSourceFiles(resolvedSrc, { includeBridge: Boolean(srcDir) });
  let existingManifest = null;
  for (const mName of ['dlc.manifest.json', 'manifest.json']) {
    const mp = path.join(resolvedSrc, mName);
    if (fs.existsSync(mp)) {
      try { existingManifest = JSON.parse(fs.readFileSync(mp, 'utf8').replace(/^\uFEFF/, '')); } catch {}
      break;
    }
  }
  const packVersion = String(version || existingManifest?.version || meta.version || '1.1.0').trim();
  const resolvedMinV = String(minPrismVersion || existingManifest?.compat?.minPrismVersion || meta.minPrismVersion || '1.1.0-beta.5').trim();
  const resolvedPreview = Array.isArray(preview) && preview.length ? preview : (Array.isArray(existingManifest?.preview) && existingManifest.preview.length ? existingManifest.preview : (meta.preview ? [...meta.preview] : undefined));
  const caps = existingManifest?.capabilities && typeof existingManifest.capabilities === 'object' ? { ...existingManifest.capabilities } : (meta.capabilities ? { ...meta.capabilities } : { palette: true, lightPreset: true, darkAura: true, accentTone: true, cornerStyle: true, logoInk: true });
  const repoUrl = String(existingManifest?.repoUrl || existingManifest?.repository || meta.repoUrl || meta.repository || '').trim();
  const entry = existingManifest?.entry && typeof existingManifest.entry === 'object' ? existingManifest.entry : undefined;
  const covers = existingManifest?.covers && typeof existingManifest.covers === 'object' ? existingManifest.covers : (meta.covers ? { ...meta.covers } : undefined);
  const manifest = {
    id: resolvedPackId, kind: 'theme', parentModule: 'appearance', themeId: resolvedThemeId,
    name: String(name || existingManifest?.name || meta.name || resolvedThemeId).trim(), version: packVersion, compat: { minPrismVersion: resolvedMinV },
    license: 'GPL-3.0-only', highResource: true, capabilities: caps, ...(resolvedPreview ? { preview: resolvedPreview } : {}),
    ...(repoUrl ? { repository: repoUrl, repoUrl } : {}),
    ...(entry ? { entry } : {}),
    ...(covers ? { covers } : {}),
    description: String(description || existingManifest?.description || meta.description || `${resolvedThemeId} theme DLC pack.`).trim(),
    integrity: { algorithm: 'sha256', files: Object.fromEntries([...files].sort((a, b) => a[0].localeCompare(b[0])).map(([rel, data]) => [rel, sha256Hex(data)])) },
  };
  maybeSignDlcManifest(manifest, ed25519PrivateKey);
  const manifestData = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const entries = [{ name: 'dlc.manifest.json', data: manifestData }, ...[...files].map(([rel, data]) => ({ name: rel, data }))];
  const zip = buildZip(entries);
  const prepared = prepareDlcZipInstall(zip, {
    expectedPackId: resolvedPackId, expectedKind: 'theme', currentPrismVersion: resolvedMinV,
    ...(ed25519PublicKeys ? { trustedEd25519Pubkeys: ed25519PublicKeys } : {}),
  }, { parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath, sha256Hex });
  if (!prepared.ok) throw new Error(`theme_pack_zip_self_check_failed:${prepared.reason || prepared.error}`);
  const resolvedOut = path.resolve(outDir || path.join(resolvedRoot, 'dist', 'dlc'));
  fs.mkdirSync(resolvedOut, { recursive: true });
  const zipName = `${resolvedPackId}-v${packVersion}.zip`, zipPath = path.join(resolvedOut, zipName);
  fs.writeFileSync(zipPath, zip);
  const summary = {
    id: resolvedPackId, kind: manifest.kind, parentModule: manifest.parentModule, themeId: manifest.themeId, name: manifest.name,
    version: packVersion, capabilities: caps, ...(resolvedPreview ? { preview: resolvedPreview } : {}),
    ...(repoUrl ? { repository: repoUrl, repoUrl } : {}),
    ...(covers ? { covers } : {}),
    license: manifest.license,
    minPrismVersion: resolvedMinV, highResource: true, description: manifest.description,
    url: String(url || '').trim() || `https://rmvdesi.github.io/obsidian-prism/dlc/${zipName}`,
    sha256: prepared.actualSha, sizeBytes: zip.length, bytes: zip.length, files: [...files.keys()].sort(), entries: buildZipEntriesSummary(entries),
  };
  const { manifestPath, catalog } = mergeCatalogManifest({ resolvedOut, newSummary: summary, mergeManifest, mergeManifestPath });
  return { ...summary, fileHashes: manifest.integrity.files, ok: true, zipPath, manifestPath, schemaVersion: catalog.schemaVersion, packs: catalog.packs };
}

const TRUST_ROOTS_REL = path.join('src', 'config', 'dlc-trust-roots.cjs');
const WGC_TRUST_ARRAY_RE = /(const\s+WGC_TRUSTED_EXE_SHA256\s*=\s*Object\.freeze\(\s*\[)([\s\S]*?)(\]\s*\)\s*;)/;

export function computeExeSha256(exePath) {
  if (typeof exePath !== 'string' || !exePath.trim() || exePath.includes('\0')) {
    throw new Error('missing_wgc_bridge_exe');
  }
  const resolvedExe = assertNoSymlink(path.resolve(exePath.trim()));
  const exeStat = fs.lstatSync(resolvedExe);
  if (exeStat.isSymbolicLink() || !exeStat.isFile() || exeStat.size <= 0) {
    throw new Error(`invalid_wgc_bridge_exe:${resolvedExe}`);
  }
  return sha256Hex(fs.readFileSync(resolvedExe));
}

export function registerWgcTrustedExeSha256(sha256, { rootDir = ROOT_DIR } = {}) {
  const raw = String(sha256 || '').trim();
  if (!/^[0-9a-f]{64}$/i.test(raw)) {
    throw new Error(`invalid_wgc_sha256:${raw}`);
  }
  const hex = raw.toLowerCase();
  const targetPath = path.join(path.resolve(rootDir), TRUST_ROOTS_REL);
  const orig = fs.readFileSync(targetPath, 'utf8');
  const match = WGC_TRUST_ARRAY_RE.exec(orig);
  if (!match) {
    throw new Error(`missing_wgc_trust_roots_anchor:${targetPath}`);
  }
  const [, prefix, body, suffix] = match;
  const existingHashes = [...body.matchAll(/['"]([0-9a-f]{64})['"]/gi)].map((m) => m[1].toLowerCase());
  if (existingHashes.includes(hex)) {
    return { ok: true, sha256: hex, updated: false, path: targetPath };
  }
  let nextBody;
  if (body.includes('// WGC_TRUSTED_EXE_SHA256_APPEND_MARKER')) {
    nextBody = body.replace(
      /([ \t]*)\/\/ WGC_TRUSTED_EXE_SHA256_APPEND_MARKER/,
      (_, indent) => `${indent}'${hex}',\n${indent}// WGC_TRUSTED_EXE_SHA256_APPEND_MARKER`,
    );
  } else {
    const trimmed = body.trim();
    const needsComma = trimmed.length > 0 && !trimmed.endsWith(',');
    nextBody = trimmed.length > 0
      ? `\n  ${trimmed.replace(/\r?\n/g, '\n')}${needsComma ? ',' : ''}\n  '${hex}',\n`
      : `\n  '${hex}',\n`;
  }
  const next = `${orig.slice(0, match.index)}${prefix}${nextBody}${suffix}${orig.slice(match.index + match[0].length)}`.replace(/\r\n/g, '\n');
  fs.writeFileSync(targetPath, next, 'utf8');
  return { ok: true, sha256: hex, updated: true, path: targetPath };
}

export function buildWallpaperSceneEngineZip({
  exePath,
  rootDir = ROOT_DIR,
  outDir = null,
  version = ENGINE_PACK_VERSION,
  releaseTag = '',
  url = '',
  allowUnregisteredDevExe = false,
  mergeManifest = true,
  mergeManifestPath = '',
  ed25519PrivateKey = '',
  ed25519PublicKeys = null,
} = {}) {
  if (typeof exePath !== 'string' || !exePath.trim() || exePath.includes('\0')) {
    throw new Error('missing_wgc_bridge_exe');
  }
  const resolvedExe = assertNoSymlink(path.resolve(exePath.trim()));
  const exeStat = fs.lstatSync(resolvedExe);
  if (exeStat.isSymbolicLink() || !exeStat.isFile() || exeStat.size <= 0) {
    throw new Error(`invalid_wgc_bridge_exe:${resolvedExe}`);
  }
  const exeData = fs.readFileSync(resolvedExe);
  const exeSha256 = sha256Hex(exeData);
  const packVersion = String(version || ENGINE_PACK_VERSION).trim() || ENGINE_PACK_VERSION;
  const manifest = {
    id: ENGINE_PACK_ID,
    kind: 'engine-dlc',
    parentModule: 'wallpaper',
    name: 'Wallpaper Scene Engine',
    version: packVersion,
    protocolVersion: 2,
    capabilities: { controlToken: true, bakeDir: true },
    compat: { minPrismVersion: '1.0.9', platforms: ['win32'], arch: ['x64'] },
    license: 'GPL-3.0-only',
    highResource: true,
    platform: 'win32',
    localBridgeSupported: true,
    integrity: {
      algorithm: 'sha256',
      files: { [ENGINE_BRIDGE_REL]: exeSha256 },
    },
  };
  maybeSignDlcManifest(manifest, ed25519PrivateKey);
  const manifestData = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  const entries = [
    { name: 'dlc.manifest.json', data: manifestData },
    { name: ENGINE_BRIDGE_REL, data: exeData },
  ];
  const zip = buildZip(entries);
  const prepareOpts = {
    expectedPackId: ENGINE_PACK_ID,
    expectedKind: 'engine-dlc',
    currentPrismVersion: '1.0.9',
    platform: 'win32',
    arch: 'x64',
    sha256Verified: true,
    ...(ed25519PublicKeys ? { trustedEd25519Pubkeys: ed25519PublicKeys } : {}),
    ...(allowUnregisteredDevExe === true
      ? { trustedEngineReleases: { [ENGINE_PACK_ID]: { files: { [ENGINE_BRIDGE_REL]: [exeSha256] } } } }
      : {}),
  };
  const prepared = prepareDlcZipInstall(zip, prepareOpts, {
    parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath, sha256Hex,
  });
  if (!prepared.ok) throw new Error(`wallpaper_scene_engine_zip_self_check_failed:${prepared.error}`);

  const resolvedRoot = path.resolve(rootDir);
  const resolvedOut = path.resolve(outDir || path.join(resolvedRoot, 'dist', 'dlc'));
  fs.mkdirSync(resolvedOut, { recursive: true });
  const zipName = `${ENGINE_PACK_ID}-v${packVersion}.zip`;
  const zipPath = path.join(resolvedOut, zipName);
  fs.writeFileSync(zipPath, zip);
  const tag = String(releaseTag || '').trim() || `v${packVersion}`;
  const resolvedUrl = String(url || '').trim()
    || `https://github.com/RMvdesi/obsidian-prism/releases/download/${encodeURIComponent(tag)}/${zipName}`;
  const summary = {
    id: ENGINE_PACK_ID,
    kind: manifest.kind,
    parentModule: manifest.parentModule,
    name: manifest.name,
    version: packVersion,
    protocolVersion: manifest.protocolVersion,
    capabilities: manifest.capabilities,
    license: manifest.license,
    minPrismVersion: manifest.compat.minPrismVersion,
    highResource: manifest.highResource,
    platform: manifest.platform,
    localBridgeSupported: manifest.localBridgeSupported,
    url: resolvedUrl,
    sha256: prepared.actualSha,
    sizeBytes: zip.length,
    bytes: zip.length,
    files: [ENGINE_BRIDGE_REL],
    entries: buildZipEntriesSummary(entries),
  };
  const { manifestPath, catalog } = mergeCatalogManifest({ resolvedOut, newSummary: summary, mergeManifest, mergeManifestPath });
  return { ...summary, fileHashes: manifest.integrity.files, ok: true, zipPath, manifestPath, schemaVersion: catalog.schemaVersion, packs: catalog.packs };
}

function parseCliArgs(args) {
  const opts = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--pack') opts.pack = args[++i] || '';
    else if (arg === '--exe') opts.exePath = args[++i] || '';
    else if (arg === '--out-dir') opts.outDir = args[++i] || '';
    else if (arg === '--version') opts.version = args[++i] || '';
    else if (arg === '--release-tag') opts.releaseTag = args[++i] || '';
    else if (arg === '--url') opts.url = args[++i] || '';
    else if (arg === '--root-dir') opts.rootDir = args[++i] || '';
    else if (arg === '--merge-manifest') opts.mergeManifestPath = args[++i] || '';
    else if (arg === '--no-merge') opts.mergeManifest = false;
    else if (arg === '--register-wgc-exe') opts.registerWgcExe = args[++i] || '';
    else if (arg === '--register-wgc-sha256') opts.registerWgcSha256 = args[++i] || '';
    else if (arg === '--allow-unregistered-dev-exe') opts.allowUnregisteredDevExe = true;
    else if (arg === '--ed25519-key') opts.ed25519Key = args[++i] || '';
    else if (arg === '--src') opts.srcDir = args[++i] || '';
    else if (arg === '--theme-id') opts.themeId = args[++i] || '';
  }
  return opts;
}

function cli() {
  const opts = parseCliArgs(process.argv.slice(2));
  const mergeOpts = {
    ...(opts.mergeManifest === false ? { mergeManifest: false } : {}),
    ...(opts.mergeManifestPath ? { mergeManifestPath: opts.mergeManifestPath } : {}),
    ...(opts.ed25519Key ? { ed25519PrivateKey: opts.ed25519Key } : {}),
  };
  let result;
  if (opts.registerWgcExe) {
    const sha256 = computeExeSha256(opts.registerWgcExe);
    registerWgcTrustedExeSha256(sha256, opts.rootDir ? { rootDir: opts.rootDir } : {});
    result = { ok: true, sha256 };
  } else if (opts.registerWgcSha256) {
    const registered = registerWgcTrustedExeSha256(opts.registerWgcSha256, opts.rootDir ? { rootDir: opts.rootDir } : {});
    result = { ok: true, sha256: registered.sha256 };
  } else if (opts.pack === PACK_ID || opts.pack === 'periodic-3d') {
    result = buildPeriodic3dZip({
      ...(opts.outDir ? { outDir: opts.outDir } : {}),
      ...mergeOpts,
    });
  } else if (opts.pack === ENGINE_PACK_ID || opts.pack === 'we-scene') {
    result = buildWallpaperSceneEngineZip({
      exePath: opts.exePath,
      ...(opts.outDir ? { outDir: opts.outDir } : {}),
      ...(opts.version ? { version: opts.version } : {}),
      ...(opts.releaseTag ? { releaseTag: opts.releaseTag } : {}),
      ...(opts.url ? { url: opts.url } : {}),
      allowUnregisteredDevExe: opts.allowUnregisteredDevExe === true,
      ...mergeOpts,
    });
  } else if (opts.pack && (opts.pack === 'borealis' || opts.pack.startsWith('theme-'))) {
    result = buildThemePackZip({
      packId: opts.pack === 'borealis' ? 'theme-borealis' : opts.pack,
      ...(opts.themeId ? { themeId: opts.themeId } : {}),
      ...(opts.srcDir ? { srcDir: opts.srcDir } : {}),
      ...(opts.rootDir ? { rootDir: opts.rootDir } : {}),
      ...(opts.outDir ? { outDir: opts.outDir } : {}),
      ...(opts.version ? { version: opts.version } : {}),
      ...(opts.url ? { url: opts.url } : {}),
      ...mergeOpts,
    });
  } else {
    throw new Error(`unsupported_pack:${opts.pack || ''}`);
  }
  process.stdout.write(`${JSON.stringify(result)}${os.EOL}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  try { cli(); } catch (error) { process.stderr.write(`${String(error?.message || error)}${os.EOL}`); process.exitCode = 1; }
}
