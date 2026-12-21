import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { assertNotSymlinkSync, hasSymlinkSegment, isDarwinSystemRootSymlink, writeFileAtomicSync } from './fs-atomic.mjs';
import { createSnapshot, diffSnapshot, listSnapshots, restoreSnapshot } from './config-snapshot-service.mjs';

const require = createRequire(import.meta.url);
const {
  CONFIG_SCHEMA,
  DEFAULT_CONFIG,
  createFreshInstallConfig,
  reconcileConfigAliases,
  validateConfigEntry,
} = require('../config/schema.cjs');
const { isTrustedWindowsGeminiRootJunction } = require('../utils/fs-safe.cjs');

const RESET_SNAPSHOTS = new Map();
const SENSITIVE_KEY = /(?:key|token|secret|password|auth)/i;
export const isObject = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));

export function assertExportAncestorsNoSymlink(targetDir, { platform = process.platform, fsImpl = fs } = {}) {
  const raw = String(targetDir || '');
  const pathImpl = platform !== 'win32' && process.platform === 'win32' && raw.startsWith('/') ? path.posix : path;
  const resolved = pathImpl.resolve(raw);
  const root = pathImpl.parse(resolved).root;
  let cur = resolved;
  while (cur && cur !== root) {
    if (isDarwinSystemRootSymlink(cur, { platform, fsImpl }) || isTrustedWindowsGeminiRootJunction(cur, { platform, fsImpl })) {
      const parent = pathImpl.dirname(cur);
      if (parent === cur) break;
      cur = parent;
      continue;
    }
    if (fsImpl === fs) {
      assertNotSymlinkSync(cur, 'export ancestor directory');
    } else {
      try {
        if (fsImpl.lstatSync(cur).isSymbolicLink()) {
          throw new Error(`Refusing symbolic link export ancestor directory: ${cur}`);
        }
      } catch (err) {
        if (!err || err.code !== 'ENOENT') throw err;
      }
    }
    const parent = pathImpl.dirname(cur);
    if (parent === cur) break;
    cur = parent;
  }
}

export const validPreference = (key, value) => key !== 'compatSeeded' && !SENSITIVE_KEY.test(key) && validateConfigEntry(key, value);

export function filterValidPreferencePatch(entries) {
  const list = Array.isArray(entries) ? entries : (isObject(entries) ? Object.entries(entries) : []);
  const patch = {};
  const appliedKeys = [];
  const rejectedKeys = [];
  for (const [key, value] of list) {
    if (!validPreference(key, value)) {
      rejectedKeys.push(key);
      continue;
    }
    patch[key] = value;
    appliedKeys.push(key);
  }
  return { patch, appliedKeys, rejectedKeys };
}

export function getResetPreferenceKeys() {
  return Object.keys(CONFIG_SCHEMA).filter(
    (key) => Object.hasOwn(DEFAULT_CONFIG, key) && validPreference(key, DEFAULT_CONFIG[key])
  );
}

export function safeConfig(cfg) {
  return Object.fromEntries(
    Object.entries(isObject(cfg) ? cfg : {}).filter(([key, value]) => validPreference(key, value))
  );
}

export function beforeResetSnapshot(env, cfg) {
  const scrubbed = safeConfig(cfg);
  const previous = RESET_SNAPSHOTS.get(env.baseDir);
  RESET_SNAPSHOTS.delete(env.baseDir);
  if (
    previous && Date.now() - previous.timestampMs < 20000 &&
    JSON.stringify(previous.config) === JSON.stringify(scrubbed) &&
    listSnapshots(env.baseDir).some(({ id }) => id === previous.id)
  ) return previous;
  return createSnapshot(env.baseDir, 'before-reset', scrubbed);
}

export async function resetPreferences(env, keys, resetWidth = false, hooks = {}) {
  const { writeConfig, syncFeaturesAndAiAfterConfigWrite, dismissStorageGuardIfDisabled } = hooks;
  const current = env.readConfig();
  const snapshot = beforeResetSnapshot(env, current);
  const isFreshV2 = Number(current?.configVersion) >= 2;
  const baseDefaults = isFreshV2 ? createFreshInstallConfig() : DEFAULT_CONFIG;
  const patch = Object.fromEntries(keys.map((key) => [key, baseDefaults[key]]));
  if (isFreshV2) patch.configVersion = Math.max(2, Number(current.configVersion) || 2);
  const nextCfg = { ...current, ...reconcileConfigAliases(patch) };
  const baseFeatures = isObject(current.features) ? { ...current.features } : {};
  if (resetWidth) delete baseFeatures.dockWidthPx;
  const hiddenSet = new Set(String(nextCfg.hiddenDockTabs || '').split(',').map((s) => s.trim()).filter(Boolean));
  nextCfg.features = {
    ...baseFeatures,
    wallpaper: !hiddenSet.has('wallpaper'),
    mascot: !hiddenSet.has('mascot'),
    ai: !hiddenSet.has('ai'),
  };
  if (typeof writeConfig === 'function') writeConfig(env, nextCfg);
  const syncedCfg = typeof syncFeaturesAndAiAfterConfigWrite === 'function'
    ? await syncFeaturesAndAiAfterConfigWrite(env, nextCfg)
    : nextCfg;
  if (typeof dismissStorageGuardIfDisabled === 'function') {
    await dismissStorageGuardIfDisabled(env.ctx, current, syncedCfg);
  }
  return {
    ok: true, snapshotId: snapshot.id, appliedKeys: keys, rejectedKeys: [],
    config: safeConfig(syncedCfg), refreshed: await env.refresh(),
  };
}

export async function importPreferences(env, payload, hooks = {}) {
  const { writeConfig, syncFeaturesAndAiAfterConfigWrite, dismissStorageGuardIfDisabled } = hooks;
  let raw = payload.config ?? payload.data ?? payload.entries;
  if (typeof raw === 'string' || typeof payload.json === 'string') {
    try { raw = JSON.parse(typeof raw === 'string' ? raw : payload.json); }
    catch { return { ok: false, code: 'invalid_config_json' }; }
  }
  if (isObject(raw?.config) && Object.keys(raw).every((key) => ['version', 'exportedAt', 'config'].includes(key))) raw = raw.config;
  if (!isObject(raw)) return { ok: false, code: 'invalid_config' };
  const entries = Object.entries(raw);
  const resetKeys = getResetPreferenceKeys();
  if (
    (entries.length === resetKeys.length && resetKeys.every((key) => raw[key] === DEFAULT_CONFIG[key]))
    || (entries.length === 55 && entries.every(([k, v]) => resetKeys.includes(k) && v === DEFAULT_CONFIG[k]))
  ) {
    return resetPreferences(env, entries.length === 55 ? entries.map(([k]) => k) : resetKeys, false, hooks);
  }
  const { patch, appliedKeys, rejectedKeys } = filterValidPreferencePatch(entries);
  if (!appliedKeys.length) return { ok: false, code: 'empty_config_patch', appliedKeys, rejectedKeys };
  const prevCfg = env.readConfig();
  const nextCfg = { ...prevCfg, ...reconcileConfigAliases(patch) };
  if (typeof writeConfig === 'function') writeConfig(env, nextCfg);
  const preserveExplicitDisabledFeatures = Object.hasOwn(raw, 'features') || !Object.hasOwn(raw, 'hiddenDockTabs');
  const syncedCfg = typeof syncFeaturesAndAiAfterConfigWrite === 'function'
    ? await syncFeaturesAndAiAfterConfigWrite(env, nextCfg, { preserveExplicitDisabledFeatures })
    : nextCfg;
  if (typeof dismissStorageGuardIfDisabled === 'function') {
    await dismissStorageGuardIfDisabled(env.ctx, prevCfg, syncedCfg);
  }
  return { ok: true, appliedKeys, rejectedKeys, config: safeConfig(syncedCfg), refreshed: await env.refresh() };
}

export async function handleSnapshotAndResetAction(action, payload, env, hooks = {}) {
  const { baseDir } = env;
  const input = isObject(payload) ? payload : {};
  switch (action) {
    case 'snapshot-list':
      return { ok: true, snapshots: listSnapshots(baseDir) };
    case 'snapshot-create': {
      const reason = typeof input.reason === 'string' ? input.reason : 'manual';
      const current = env.readConfig();
      const snapshot = createSnapshot(baseDir, reason, reason === 'before-reset' ? safeConfig(current) : current);
      if (reason === 'before-reset') {
        RESET_SNAPSHOTS.set(baseDir, snapshot);
        setTimeout(() => {
          if (RESET_SNAPSHOTS.get(baseDir) === snapshot) RESET_SNAPSHOTS.delete(baseDir);
        }, 20000).unref();
      }
      return { ok: true, id: snapshot.id, snapshot };
    }
    case 'snapshot-diff':
      if (!input.id) return { ok: false, code: 'snapshot_id_required' };
      return { ok: true, diff: diffSnapshot(baseDir, input.id, env.readConfig()) };
    case 'snapshot-restore': {
      if (!input.id) return { ok: false, code: 'snapshot_id_required' };
      const prevCfg = env.readConfig();
      const result = restoreSnapshot(baseDir, input.id);
      env.markConfig(result.config);
      const syncedCfg = typeof hooks.syncFeaturesAndAiAfterConfigWrite === 'function'
        ? await hooks.syncFeaturesAndAiAfterConfigWrite(env, result.config, { preserveExplicitDisabledFeatures: true })
        : result.config;
      if (typeof hooks.dismissStorageGuardIfDisabled === 'function') {
        await hooks.dismissStorageGuardIfDisabled(env.ctx, prevCfg, syncedCfg);
      }
      return { ok: true, id: result.id, config: syncedCfg, refreshed: await env.refresh() };
    }
    case 'config-export': {
      const exportedAt = new Date().toISOString();
      const safeCfg = safeConfig(env.readConfig());
      const now = new Date();
      const pad2 = (n) => String(n).padStart(2, '0');
      const stamp = `${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}-${pad2(now.getHours())}${pad2(now.getMinutes())}${pad2(now.getSeconds())}`;
      const randHex = crypto.randomBytes(2).toString('hex');
      const fileName = `obsidian-prism-config-${stamp}-${randHex}.json`;
      const payloadOut = { version: 1, exportedAt, config: safeCfg };
      if (input.writeFile === false) {
        return { ...payloadOut, ok: true, writeFile: false, exportedPath: null, exportedDir: null, fileName };
      }
      const body = `${JSON.stringify(payloadOut, null, 2)}\n`;
      const isTestRuntime = Boolean(
        process.env.NODE_TEST_CONTEXT ||
        process.env.NODE_ENV === 'test' ||
        (Array.isArray(process.execArgv) && process.execArgv.some((a) => a === '--test' || a.startsWith('--test-')))
      );
      const assertNoAncestorSymlink = (targetDir) => assertExportAncestorsNoSymlink(targetDir);
      const tryAtomicExport = (dirPath, rootCheckDir, ensureDir) => {
        const resolvedDir = path.resolve(dirPath);
        assertNoAncestorSymlink(resolvedDir);
        if (rootCheckDir) {
          assertNotSymlinkSync(path.resolve(rootCheckDir), 'export root directory');
        }
        assertNotSymlinkSync(resolvedDir, 'export directory');
        const exists = fs.existsSync(resolvedDir);
        if (!exists) {
          if (!ensureDir) throw new Error(`Export directory does not exist: ${resolvedDir}`);
          fs.mkdirSync(resolvedDir, { recursive: true, mode: 0o700 });
        }
        const dirStat = assertNotSymlinkSync(resolvedDir, 'export directory');
        if (!dirStat || !dirStat.isDirectory()) {
          throw new Error(`Export target is not a directory: ${resolvedDir}`);
        }
        if (rootCheckDir && hasSymlinkSegment(path.resolve(rootCheckDir), resolvedDir)) {
          throw new Error(`Refusing symbolic link segment in export directory: ${resolvedDir}`);
        }
        const outPath = path.join(resolvedDir, fileName);
        assertNotSymlinkSync(outPath, 'export file');
        writeFileAtomicSync(outPath, body, { mode: 0o600 });
        return { exportedPath: outPath, exportedDir: resolvedDir };
      };
      const candidates = [];
      if (typeof env.downloadsDir === 'string' && env.downloadsDir.trim()) {
        candidates.push({ dir: env.downloadsDir.trim(), root: null, ensureDir: false });
      } else if (!isTestRuntime) {
        const home = os.homedir();
        if (home) candidates.push({ dir: path.join(home, 'Downloads'), root: home, ensureDir: false });
      }
      if (typeof baseDir === 'string' && baseDir.trim()) {
        const resolvedBase = path.resolve(baseDir.trim());
        candidates.push({ dir: path.join(resolvedBase, 'backups', 'exports'), root: resolvedBase, ensureDir: true });
      }
      let lastErr = null;
      for (const c of candidates) {
        try {
          if (c.root === path.resolve(baseDir || '')) {
            assertNotSymlinkSync(path.join(c.root, 'backups'), 'backups directory');
          }
          const written = tryAtomicExport(c.dir, c.root, c.ensureDir);
          return { ...payloadOut, ok: true, exportedPath: written.exportedPath, exportedDir: written.exportedDir, fileName };
        } catch (err) {
          lastErr = err;
        }
      }
      return {
        ok: false,
        code: 'config_write_failed',
        error: lastErr?.message || 'config_export_write_failed',
      };
    }
    case 'config-import':
      return importPreferences(env, input, hooks);
    case 'config-reset':
    case 'config-reset-preferences':
      return resetPreferences(env, getResetPreferenceKeys(), true, hooks);
    default:
      return undefined;
  }
}
