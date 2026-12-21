import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertNoSymlink } from '../security/net-guard.mjs';
import { writeFileAtomicSync } from '../utils/fs-atomic.cjs';
import fsSafe from '../utils/fs-safe.cjs';
import { DLC_PARADIGM_REGISTRY, MAX_DLC_FILE_COUNT, MAX_DLC_UNCOMPRESSED_BYTES, assertSafeEngineRuntimeCacheDir } from './dlc-paradigm.mjs';
const { copyBoundedRegularFileSync, createDirectoryBudget, iterateDirectorySync, readBoundedRegularFileSync } = fsSafe;

const MAX_LEGACY_ROOT_ENTRIES = 512;
const MAX_CACHE_BYTES = 1024 * 1024 * 1024;
const MAX_LEGACY_TREE_ENTRIES = 8192;
const MAX_LEGACY_TREE_DEPTH = 8;

const ID_RE = /^[a-z0-9][a-z0-9-]{1,63}$/;
const TOMBSTONE_FILE = '.dlc-migration-tombstones.json';
const MIGRATION_STATE_FILE = '.dlc-migration-state.json';
const rmTree = (target) => { try { fs.rmSync(target, { recursive: true, force: true }); } catch {} };
const norm = (value) => process.platform === 'win32' ? path.resolve(value).toLowerCase() : path.resolve(value);
const within = (candidate, root, allowEq = false) => { const c = norm(candidate), r = norm(root); return c === r ? allowEq : c.startsWith(r.endsWith(path.sep) ? r : `${r}${path.sep}`); };
const rootFor = (opts = {}) => {
  if (typeof opts === 'string' && opts.trim()) return path.resolve(opts.trim());
  if (typeof opts.dlcDir === 'string' && opts.dlcDir.trim()) return path.resolve(opts.dlcDir.trim());
  const base = typeof opts.baseDir === 'string' && opts.baseDir.trim() ? path.resolve(opts.baseDir.trim()) : path.join(path.resolve(opts.homeDir || os.homedir()), '.gemini', 'antigravity', 'sidecar_data', 'obsidian-prism');
  return path.join(base, 'dlc');
};
function readStateSet(optsOrDir, fileName, field) {
  const dlcDir = rootFor(optsOrDir);
  const filePath = path.join(dlcDir, fileName);
  try {
    const dirStat = fs.lstatSync(dlcDir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) return new Set();
    const parsed = JSON.parse(readBoundedRegularFileSync(filePath, 128 * 1024).toString('utf8'));
    const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.[field]) ? parsed[field] : []);
    return new Set(list.filter((item) => typeof item === 'string' && ID_RE.test(item)));
  } catch {
    return new Set();
  }
}
function writeStateSet(dlcDir, fileName, field, values) {
  try {
    const dirStat = fs.lstatSync(dlcDir);
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) return;
    assertNoSymlink(dlcDir, { expectDir: true });
    const filePath = path.join(dlcDir, fileName);
    if (fs.existsSync(filePath)) assertNoSymlink(filePath);
    if (values.size === 0) {
      if (fs.existsSync(filePath)) fs.rmSync(filePath, { force: true });
      return;
    }
    writeFileAtomicSync(filePath, `${JSON.stringify({ schemaVersion: 1, [field]: [...values].sort() }, null, 2)}\n`, { mode: 0o600 });
  } catch {}
}
export function readMigrationTombstones(optsOrDir = {}) {
  return readStateSet(optsOrDir, TOMBSTONE_FILE, 'uninstalled');
}
export function recordMigrationTombstone(packId, optsOrDir = {}) {
  if (typeof packId !== 'string' || !ID_RE.test(packId)) return;
  const dlcDir = rootFor(optsOrDir);
  if (!fs.existsSync(dlcDir)) return;
  const set = readMigrationTombstones(dlcDir);
  if (set.has(packId)) return;
  set.add(packId);
  writeStateSet(dlcDir, TOMBSTONE_FILE, 'uninstalled', set);
}
export function clearMigrationTombstone(packId, optsOrDir = {}) {
  if (typeof packId !== 'string' || !ID_RE.test(packId)) return;
  const dlcDir = rootFor(optsOrDir);
  if (!fs.existsSync(dlcDir)) return;
  const set = readMigrationTombstones(dlcDir);
  if (!set.delete(packId)) return;
  writeStateSet(dlcDir, TOMBSTONE_FILE, 'uninstalled', set);
}
export function readMigrationState(optsOrDir = {}) {
  return readStateSet(optsOrDir, MIGRATION_STATE_FILE, 'migrated');
}
export function recordMigrationState(packId, optsOrDir = {}) {
  if (typeof packId !== 'string' || !ID_RE.test(packId)) return;
  const dlcDir = rootFor(optsOrDir);
  if (!fs.existsSync(dlcDir)) return;
  const set = readMigrationState(dlcDir);
  if (set.has(packId)) return;
  set.add(packId);
  writeStateSet(dlcDir, MIGRATION_STATE_FILE, 'migrated', set);
}
export const manifestPathFor = (dir) => {
  for (const name of ['dlc.manifest.json', 'manifest.json']) {
    const file = path.join(dir, name);
    try { const stat = fs.lstatSync(file); if (stat.isFile() && !stat.isSymbolicLink() && stat.size <= 512 * 1024) return file; } catch {}
  }
  return null;
};
function copyTree(source, target, packId, visit) {
  let remainingBytes = MAX_DLC_UNCOMPRESSED_BYTES;
  let remainingCacheBytes = MAX_CACHE_BYTES;
  let remainingFiles = MAX_DLC_FILE_COUNT + 3; // Payload plus package metadata.
  const copy = (src, dst, depth, inCache) => {
    visit(depth);
    const stat = fs.lstatSync(src);
    if (stat.isSymbolicLink()) throw new Error('refused_symlink_migration');
    if (stat.isDirectory()) {
      fs.mkdirSync(dst, { mode: 0o700 });
      for (const entry of iterateDirectorySync(src)) {
        const cache = inCache || (depth === 0 && packId === 'wallpaper-scene-engine' && entry.name === 'rendered-cache');
        if (inCache && (!entry.isFile() || path.extname(entry.name).toLowerCase() !== '.mp4')) {
          throw new Error('invalid_migration_cache_entry');
        }
        copy(path.join(src, entry.name), path.join(dst, entry.name), depth + 1, cache);
      }
    } else if (stat.isFile()) {
      if (inCache) remainingCacheBytes -= copyBoundedRegularFileSync(src, dst, remainingCacheBytes);
      else {
        if (--remainingFiles < 0) throw new Error('migration_too_many_files');
        const remaining = ['dlc.manifest.json', 'manifest.json', '.dlc-meta.json'].includes(path.basename(src))
          ? Math.min(remainingBytes, 512 * 1024) : remainingBytes;
        remainingBytes -= copyBoundedRegularFileSync(src, dst, remaining);
      }
    } else throw new Error('invalid_migration_entry');
  };
  copy(source, target, 0, false);
}

function isSafePreUpgradeCacheDir(source, packId) {
  if (packId !== 'wallpaper-scene-engine') return false;
  const cacheDir = path.join(source, 'rendered-cache');
  const st = fs.lstatSync(cacheDir);
  if (st.isSymbolicLink() || !st.isDirectory()) return false;
  assertSafeEngineRuntimeCacheDir(cacheDir);
  return true;
}

function upgradeSignedLocalBridge(source, packId) {
  if (!DLC_PARADIGM_REGISTRY['engine-dlc'].officialPackIds.includes(packId)) return false;
  const metaPath = path.join(source, '.dlc-meta.json');
  const binDir = path.join(source, 'bin');
  const bridgePath = path.join(binDir, 'obsidian-prism-wgc-bridge.exe');
  try {
    const rootEntries = [];
    for (const { name } of iterateDirectorySync(source, 4)) {
      if (name === 'rendered-cache') {
        if (!isSafePreUpgradeCacheDir(source, packId)) return false;
        continue;
      }
      rootEntries.push(name);
    }
    rootEntries.sort();
    if (!['.dlc-meta.json|bin', '.dlc-meta.json|bin|manifest.json'].includes(rootEntries.join('|'))) return false;
    const metaStat = fs.lstatSync(metaPath), binStat = fs.lstatSync(binDir);
    if (!metaStat.isFile() || metaStat.isSymbolicLink() || metaStat.size > 65536 || !binStat.isDirectory() || binStat.isSymbolicLink()) return false;
    if (rootEntries.includes('manifest.json')) {
      const oldManifest = fs.lstatSync(path.join(source, 'manifest.json'));
      if (!oldManifest.isFile() || oldManifest.isSymbolicLink() || oldManifest.size > 512 * 1024) return false;
    }
    const [binary] = [...iterateDirectorySync(binDir, 1)];
    if (binary?.name !== 'obsidian-prism-wgc-bridge.exe') return false;
    assertNoSymlink(bridgePath);
    const bridgeStat = fs.lstatSync(bridgePath);
    if (!bridgeStat.isFile() || bridgeStat.size > MAX_DLC_UNCOMPRESSED_BYTES) return false;
    const meta = JSON.parse(readBoundedRegularFileSync(metaPath, 65536).toString('utf8').replace(/^\uFEFF/, ''));
    if (meta?.source !== 'local-we-bridge' || meta.id !== packId) return false;
    const digest = crypto.createHash('sha256').update(readBoundedRegularFileSync(bridgePath, MAX_DLC_UNCOMPRESSED_BYTES)).digest('hex');
    const trusted = DLC_PARADIGM_REGISTRY['engine-dlc'].officialTrustedBinaries[packId]?.files?.['bin/obsidian-prism-wgc-bridge.exe'] || [];
    if (!trusted.includes(digest)) return false;
    const version = typeof meta.version === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(meta.version) ? meta.version : '1.0.0';
    const manifest = {
      id: packId, kind: 'engine-dlc', parentModule: 'wallpaper', name: 'Wallpaper Scene Engine', version,
      minPrismVersion: '1.0.9', license: 'GPL-3.0-only',
      compat: { minPrismVersion: '1.0.9', platforms: ['win32'], arch: ['x64'] },
      integrity: { algorithm: 'sha256', files: { 'bin/obsidian-prism-wgc-bridge.exe': digest } },
    };
    writeFileAtomicSync(path.join(source, 'dlc.manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

function hasLocalBridgeSource(source) {
  try {
    const file = path.join(source, '.dlc-meta.json'), stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 65536) return false;
    return JSON.parse(readBoundedRegularFileSync(file, 65536).toString('utf8').replace(/^\uFEFF/, ''))?.source === 'local-we-bridge';
  } catch {
    return false;
  }
}

export function ensureSignedLocalBridgeManifest(source, packId) {
  if (!source || !ID_RE.test(String(packId || ''))) return false;
  if (fs.existsSync(path.join(source, 'dlc.manifest.json'))) return false;
  if (!hasLocalBridgeSource(source)) return false;
  return upgradeSignedLocalBridge(source, packId);
}

export function migrateLegacyDlcPacks(opts = {}) {
  const legacy = opts.legacyDlcDir || (opts.pluginDir ? path.join(opts.pluginDir, 'dlc') : ''), dlcDir = rootFor(opts), migrated = [], skipped = [];
  if (!legacy) return { ok: true, migrated, skipped };
  let legacyReal;
  try { if (fs.lstatSync(path.resolve(legacy)).isSymbolicLink()) return { ok: true, migrated, skipped }; legacyReal = fs.realpathSync(path.resolve(legacy)); } catch { return { ok: true, migrated, skipped }; }
  let entries;
  try {
    entries = [...iterateDirectorySync(legacyReal, MAX_LEGACY_ROOT_ENTRIES)];
    fs.mkdirSync(dlcDir, { recursive: true, mode: 0o700 });
    assertNoSymlink(dlcDir, { expectDir: true });
  } catch (err) {
    if (err.code === 'DIRECTORY_BUDGET_EXCEEDED') return { ok: false, migrated, skipped, error: 'migration_root_budget_exceeded' };
    return { ok: true, migrated, skipped };
  }
  try { if (norm(legacyReal) === norm(fs.realpathSync(dlcDir))) return { ok: true, migrated, skipped }; } catch { return { ok: true, migrated, skipped }; }
  const tombstones = readMigrationTombstones(dlcDir);
  const migratedState = readMigrationState(dlcDir);
  const visit = createDirectoryBudget(MAX_LEGACY_TREE_ENTRIES, MAX_LEGACY_TREE_DEPTH);
  for (const entry of entries) {
    if (!entry || entry.isSymbolicLink?.() || !entry.isDirectory?.() || !ID_RE.test(entry.name)) continue;
    const source = path.join(legacyReal, entry.name), target = path.join(dlcDir, entry.name);
    if (tombstones.has(entry.name) || migratedState.has(entry.name)) { skipped.push(entry.name); continue; }
    if (fs.existsSync(target)) { ensureSignedLocalBridgeManifest(target, entry.name); skipped.push(entry.name); continue; }
    if (!fs.existsSync(path.join(source, 'dlc.manifest.json')) && hasLocalBridgeSource(source) && !upgradeSignedLocalBridge(source, entry.name)) { skipped.push(entry.name); continue; }
    if (!manifestPathFor(source)) { skipped.push(entry.name); continue; }
    const staging = path.join(dlcDir, `.staging-migrate-${entry.name}-${process.pid}-${crypto.randomBytes(5).toString('hex')}`);
    try {
      copyTree(source, staging, entry.name, visit);
      if (fs.existsSync(target)) { skipped.push(entry.name); rmTree(staging); continue; }
      fs.renameSync(staging, target);
      if (manifestPathFor(target) || (fs.existsSync(target) && fs.lstatSync(target).isDirectory())) {
        recordMigrationState(entry.name, dlcDir);
        migratedState.add(entry.name);
      }
      migrated.push(entry.name);
    } catch {
      skipped.push(entry.name);
      rmTree(staging);
    }
  }
  return { ok: true, migrated, skipped };
}

function inspectRemovalTree(dirPath, inspectEntry) {
  const visit = createDirectoryBudget(MAX_LEGACY_TREE_ENTRIES, MAX_LEGACY_TREE_DEPTH);
  const walk = (target, depth) => {
    visit(depth);
    const stat = fs.lstatSync(target);
    if (stat.isSymbolicLink()) return;
    inspectEntry?.(target, stat);
    if (stat.isDirectory()) {
      for (const entry of iterateDirectorySync(target)) walk(path.join(target, entry.name), depth + 1);
    }
  };
  walk(dirPath, 0);
}

export function assertBoundedDlcRemovalTree(dirPath) {
  inspectRemovalTree(dirPath);
}

export function clearReadOnlyRecursive(dirPath, rootDir) {
  if (!within(dirPath, rootDir, true)) return;
  const chmodPlan = [];
  inspectRemovalTree(dirPath, (target, stat) => {
    if (stat.isDirectory()) chmodPlan.push([target, 0o777]);
    else if (stat.isFile() && stat.nlink === 1) chmodPlan.push([target, 0o666]);
  });
  for (const [target, mode] of chmodPlan) {
    try { fs.chmodSync(target, mode); } catch {}
  }
}

export function isLegacyDeletePendingShell(dirPath) {
  const visit = createDirectoryBudget(MAX_LEGACY_TREE_ENTRIES, MAX_LEGACY_TREE_DEPTH);
  const walk = (target, depth) => {
    visit(depth);
    try {
      const stat = fs.lstatSync(target);
      if (stat.isSymbolicLink() || !stat.isDirectory()) return false;
      for (const ent of iterateDirectorySync(target)) {
        if (!ent.isDirectory() || !walk(path.join(target, ent.name), depth + 1)) return false;
      }
      return true;
    } catch (err) {
      return ['EPERM', 'ENOENT', 'EACCES', 'EBUSY'].includes(err.code);
    }
  };
  return walk(dirPath, 0);
}
