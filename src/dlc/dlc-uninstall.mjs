// Uninstall finalization and retry tail helpers for DLC Manager
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertNoSymlink } from '../security/net-guard.mjs';
import { humanError } from './dlc-errors.mjs';
import { DLC_PARADIGM_REGISTRY } from './dlc-paradigm.mjs';
import { recordMigrationTombstone } from './dlc-migration.mjs';

export function finalizeUninstallSyncOrTail(id, opts, rmRes, runtimeStopped, windowsCleaned, packKind, periodicPackId = 'periodic-keyboard-3d') {
  recordMigrationTombstone(id, opts);
  for (const dir of opts.cacheDirs || []) {
    try { assertNoSymlink(dir, { expectDir: true }); fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
  const verifiedRemoved = Boolean(rmRes.verifiedRemoved ?? (rmRes.remainingDirs?.length === 0 && rmRes.legacyPendingDirs?.length === 0));
  const fallbackOpts = id === periodicPackId && opts.pluginDir && !opts.configJsonPath && !opts.configPath
    ? { ...opts, configJsonPath: path.join(opts.pluginDir, 'config.json') } : opts;
  const fallback = DLC_PARADIGM_REGISTRY[packKind]?.uninstallFallback({ id, opts: fallbackOpts }) || { reverted: [] };
  if (fallback.error) {
    return { ok: false, id, removed: true, verifiedRemoved, freedBytes: rmRes.freedBytes, code: 'dlc_config_fallback_failed', error: fallback.error, fallback, humanError: humanError('dlc_config_fallback_failed', id, opts.locale) };
  }
  const cfgDir = opts.geminiConfigDir || path.join(opts.homeDir || os.homedir(), '.gemini', 'config');
  const prefsPath = opts.wePropsConfigPath || path.join(cfgDir, 'obsidian-prism-we-props.json');
  let prefsPurged = false;
  if (opts.purgePrefs === true && fs.existsSync(prefsPath)) {
    try { assertNoSymlink(prefsPath); fs.unlinkSync(prefsPath); prefsPurged = true; } catch (err) {
      return { ok: false, id, removed: true, verifiedRemoved, freedBytes: rmRes.freedBytes, code: 'dlc_preferences_purge_failed', error: String(err?.message || err), humanError: humanError('dlc_preferences_purge_failed', id, opts.locale) };
    }
  }
  return { ok: true, id, removed: Boolean(rmRes.targetDir), verifiedRemoved, freedBytes: rmRes.freedBytes, purgePrefs: Boolean(opts.purgePrefs), prefsPurged, runtimeStopped, windowsCleaned, fallback };
}

export async function finishUninstallAsync(id, opts, initialRm, runtimeStopped, windowsCleaned, packKind, deps) {
  const { statusKey, getEpoch, tryRemovePackOnce, periodicPackId } = deps;
  const key = statusKey(id, opts);
  const expectedEpoch = getEpoch(key);
  let rmRes = initialRm;
  let totalFreedBytes = initialRm.freedBytes || 0;
  const delays = Array.isArray(opts.retryDelaysMs) ? opts.retryDelaysMs : [150, 300, 500, 700, 850];
  for (const ms of delays) {
    if (rmRes.ok) break;
    if (getEpoch(key) !== expectedEpoch) {
      return { ok: false, id, removed: false, verifiedRemoved: false, code: 'dlc_uninstall_superseded', error: 'dlc_uninstall_superseded' };
    }
    const waitMs = Math.max(0, Number(ms) || 0);
    if (waitMs > 0) await new Promise((r) => setTimeout(r, waitMs));
    if (getEpoch(key) !== expectedEpoch) {
      return { ok: false, id, removed: false, verifiedRemoved: false, code: 'dlc_uninstall_superseded', error: 'dlc_uninstall_superseded' };
    }
    rmRes = tryRemovePackOnce(id, opts, key);
    totalFreedBytes += rmRes.freedBytes || 0;
  }
  if (rmRes.remainingDirs?.length > 0) {
    const lockedPath = rmRes.remainingDirs[0] || rmRes.targetDir;
    return { ok: false, id, removed: false, verifiedRemoved: false, freedBytes: 0, code: 'dlc_files_locked', error: 'dlc_files_locked', lockedPath, humanError: humanError('dlc_files_locked', id, opts.locale) };
  }
  const legacyCleanupPending = Array.isArray(rmRes.legacyPendingDirs) && rmRes.legacyPendingDirs.length > 0;
  const mergedRm = { ...rmRes, freedBytes: totalFreedBytes };
  const res = finalizeUninstallSyncOrTail(id, opts, mergedRm, runtimeStopped, windowsCleaned, packKind, periodicPackId);
  if (typeof opts.fallbackConfig === 'function') {
    try {
      const fbRes = await opts.fallbackConfig({ id, purgePrefs: Boolean(opts.purgePrefs), wallpaperConfigPath: res.fallback?.wallpaperConfigPath, reverted: res.fallback?.reverted || [] });
      if (fbRes && fbRes.ok === false && res.ok) {
        const code = fbRes.code || 'dlc_preferences_purge_failed';
        return { ok: false, id, removed: Boolean(mergedRm.targetDir), verifiedRemoved: res.verifiedRemoved, freedBytes: mergedRm.freedBytes, code, error: fbRes.error || code, ...(fbRes.lockedPath ? { lockedPath: fbRes.lockedPath } : {}), humanError: humanError(code, id, opts.locale) };
      }
    } catch (err) {
      if (res.ok) {
        const code = err?.code === 'dlc_preferences_purge_failed' || err?.code === 'dlc_config_fallback_failed' ? err.code : 'dlc_uninstall_failed';
        return { ok: false, id, removed: Boolean(mergedRm.targetDir), verifiedRemoved: res.verifiedRemoved, freedBytes: mergedRm.freedBytes, code, error: String(err?.message || code), ...(err?.lockedPath ? { lockedPath: err.lockedPath } : {}), humanError: humanError(code, id, opts.locale) };
      }
    }
  }
  return legacyCleanupPending ? { ...res, legacyCleanupPending: true } : res;
}
