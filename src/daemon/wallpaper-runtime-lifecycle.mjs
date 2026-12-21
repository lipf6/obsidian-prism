import fs from 'node:fs';
import path from 'node:path';
import { getDefaultDlcBaseDir } from './dlc-manager-service.mjs';
import { clearStaleDlcLifecycleMemory, cleanupWallpaperSceneDlcOnUninstall } from './module-lifecycle-service.mjs';
import { cleanupAllSceneWindows } from './wallpaper-scene-ledger.mjs';
import { resolveWallpaperConfigPath } from '../../vendor/wallpaper/media-security.mjs';
import { assertNotSymlinkSync } from './fs-atomic.mjs';

export function resolveDlcContextOptions(ctx, baseDir) {
  const dlcOpts = ctx?.dlcOpts && typeof ctx.dlcOpts === 'object' ? ctx.dlcOpts : {};
  const explicitBase = typeof dlcOpts.baseDir === 'string' && dlcOpts.baseDir.trim()
    ? path.resolve(dlcOpts.baseDir.trim())
    : (typeof ctx?.sidecarDataDir === 'string' && ctx.sidecarDataDir.trim()
      ? path.resolve(ctx.sidecarDataDir.trim())
      : (typeof ctx?.baseDir === 'string' && ctx.baseDir.trim()
        ? path.resolve(ctx.baseDir.trim())
        : getDefaultDlcBaseDir()));
  const explicitDlcDir = typeof ctx?.dlcDir === 'string' && ctx.dlcDir.trim()
    ? path.resolve(ctx.dlcDir.trim())
    : (typeof dlcOpts.dlcDir === 'string' && dlcOpts.dlcDir.trim() ? path.resolve(dlcOpts.dlcDir.trim()) : '');
  const legacyDlcDir = path.join(baseDir, 'dlc');
  const gitRepoDir = typeof dlcOpts.gitRepoDir === 'string' && dlcOpts.gitRepoDir.trim()
    ? dlcOpts.gitRepoDir.trim()
    : (typeof ctx?.rpc?.channelOrchestrator?._gitRepoDir === 'string' && ctx.rpc.channelOrchestrator._gitRepoDir.trim()
      ? ctx.rpc.channelOrchestrator._gitRepoDir.trim()
      : '');
  return {
    ...dlcOpts,
    baseDir: explicitBase,
    ...(explicitDlcDir ? { dlcDir: explicitDlcDir } : {}),
    ...(gitRepoDir ? { gitRepoDir } : {}),
    pluginDir: dlcOpts.pluginDir || baseDir,
    legacyDlcDir: dlcOpts.legacyDlcDir || legacyDlcDir,
  };
}

export async function executeSceneDlcUninstall({
  ctx, baseDir, configDir, packId, payload, getDlcService, getWeBridgeService, triggerBroadcastRefresh,
}) {
  const purgePrefs = payload?.purgePrefs === true;
  const dlcOpts = resolveDlcContextOptions(ctx, baseDir);
  const lifecycleOptions = resolveWallpaperLifecycleOptions(ctx, configDir);
  const dlcDir = dlcOpts.dlcDir || path.join(dlcOpts.baseDir, 'dlc');
  const dlcService = getDlcService(ctx, baseDir);
  if (packId !== 'wallpaper-scene-engine') {
    const res = await dlcService.uninstallDlcPackage(packId, {
      ...dlcOpts,
      purgePrefs,
      wallpaperConfigPath: lifecycleOptions.wallpaperConfigPath,
      geminiConfigDir: lifecycleOptions.sidecarConfigDir,
      configJsonPath: path.join(baseDir, 'config.json'),
      stopRuntime: async () => { await triggerBroadcastRefresh(ctx); },
    });
    if (res?.ok) res.refreshed = await triggerBroadcastRefresh(ctx);
    return res;
  }

  const services = ctx.rpc?.channelOrchestrator?.services;
  let wpSvc = services?._lazyWallpaperService || null;
  if (!wpSvc && typeof ctx.rpc?.channelOrchestrator?.ensureWallpaperService === 'function') {
    wpSvc = await ctx.rpc.channelOrchestrator.ensureWallpaperService().catch(() => null);
  }

  let bridgeCleanup = null;
  const stopRuntime = async () => {
    if (bridgeCleanup) return;
    await wpSvc?.wgcRunner?.stopLiveBridge?.({ closeWeWindow: true, forceCloseWeWindow: true, reason: 'dlc-uninstall' }).catch(() => {});
    if (wpSvc && typeof wpSvc.cleanupSceneDlc === 'function') bridgeCleanup = await wpSvc.cleanupSceneDlc({ clearProps: false });
    else if (wpSvc?.weBridge?.cleanupForUninstall) bridgeCleanup = await wpSvc.weBridge.cleanupForUninstall({ clearProps: false });
    else bridgeCleanup = await getWeBridgeService(ctx, baseDir, dlcDir)?.cleanupForUninstall?.({ clearProps: false });
  };
  const cleanupSceneWindows = async () => {
    let weExe = '';
    try {
      const envInfo = await (wpSvc?.weBridge || getWeBridgeService(ctx, baseDir, dlcDir))?.detectEnvironment?.(false);
      weExe = typeof envInfo?.weExe === 'string' ? envInfo.weExe : '';
    } catch {}
    const cleanRes = await cleanupAllSceneWindows({
      keepTitle: '',
      weExe,
      ...(ctx?.sceneLedgerOpts && typeof ctx.sceneLedgerOpts === 'object' ? ctx.sceneLedgerOpts : {}),
    });
    if (cleanRes && cleanRes.ok === false) {
      const failed = Array.isArray(cleanRes.failedTitles) ? cleanRes.failedTitles.join(', ') : '';
      const err = new Error(failed ? `scene_windows_cleanup_failed:${failed}` : 'scene_windows_cleanup_failed');
      err.code = 'scene_windows_cleanup_failed';
      err.cleanup = cleanRes;
      throw err;
    }
    return cleanRes;
  };
  const fallbackConfig = async () => {
    await wpSvc?.revertSceneConfigOnDlcUninstall?.().catch(() => {});
    if (purgePrefs) {
      const rmFn = typeof ctx.rmSyncImpl === 'function' ? ctx.rmSyncImpl : fs.rmSync;
      for (const dir of new Set([path.join(dlcOpts.baseDir, 'we-scene-props'), path.join(baseDir, 'we-scene-props')])) {
        if (!fs.existsSync(dir)) continue;
        try {
          assertNotSymlinkSync(dir, 'scene properties dir');
          rmFn(dir, { recursive: true, force: true });
        } catch (err) {
          const error = new Error(String(err?.message || err || 'dlc_preferences_purge_failed'));
          error.code = 'dlc_preferences_purge_failed';
          error.lockedPath = dir;
          throw error;
        }
        if (fs.existsSync(dir)) {
          const error = new Error(`scene_props_dir_still_exists:${dir}`);
          error.code = 'dlc_preferences_purge_failed';
          error.lockedPath = dir;
          throw error;
        }
      }
    }
  };

  const res = await dlcService.uninstallDlcPackage(packId, {
    ...dlcOpts,
    purgePrefs,
    wallpaperConfigPath: lifecycleOptions.wallpaperConfigPath,
    geminiConfigDir: lifecycleOptions.sidecarConfigDir,
    stopRuntime,
    cleanupSceneWindows,
    fallbackConfig,
  });
  if (!res?.ok) return { ...res, bridgeCleanup, refreshed: false };

  const lifecycleCleanup = cleanupWallpaperSceneDlcOnUninstall(baseDir, { ...lifecycleOptions, dlcDir });
  const mergedReverted = [...new Set([...(res.fallback?.reverted || []), ...(lifecycleCleanup?.revertedSlots || [])])];
  lifecycleCleanup.revertedSlots = mergedReverted;
  return { ...res, bridgeCleanup, lifecycleCleanup, refreshed: await triggerBroadcastRefresh(ctx) };
}

export function resolveWallpaperLifecycleOptions(ctx, configDir) {
  const options = { configDir };
  if (Object.prototype.hasOwnProperty.call(ctx, 'configDir')) {
    if (typeof ctx.wallpaperConfigPath === 'string' && ctx.wallpaperConfigPath.trim()) {
      options.wallpaperConfigPath = path.resolve(ctx.wallpaperConfigPath.trim());
      options.sidecarConfigDir = path.dirname(options.wallpaperConfigPath);
    }
    return options;
  }
  const wallpaperConfigPath = resolveWallpaperConfigPath(
    typeof ctx.wallpaperConfigPath === 'string' && ctx.wallpaperConfigPath.trim()
      ? { configPath: ctx.wallpaperConfigPath }
      : {}
  );
  options.wallpaperConfigPath = wallpaperConfigPath;
  options.sidecarConfigDir = path.dirname(wallpaperConfigPath);
  return options;
}

const DOCK_SCENE_DLC_INFLIGHT = new WeakMap();
const isPlainObj = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const safeRecoveryCode = (v, fb = 'wallpaper_restore_failed') => (typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,47}$/i.test(v.trim()) ? v.trim() : fb);

function isWallpaperDisabledNow(ctx, baseDir, readCurrentConfig) {
  const isOff = (c) => isPlainObj(c) && (c.features?.wallpaper === false || (Array.isArray(c.hiddenDockTabs) ? c.hiddenDockTabs : typeof c.hiddenDockTabs === 'string' ? c.hiddenDockTabs.split(',') : []).some((s) => String(s || '').trim() === 'wallpaper'));
  if (isOff(readCurrentConfig(ctx, baseDir))) return true;
  try { const p = path.join(baseDir, 'config.json'); return fs.existsSync(p) && isOff(JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''))); } catch { return false; }
}

export async function executeSceneDlcInstall({
  ctx, baseDir, configDir, packId, payload, safeDlcOpts, getDlcService, getWeBridgeService, readCurrentConfig, triggerBroadcastRefresh,
}) {
  const isSceneEngine = packId === 'wallpaper-scene-engine', services = ctx.rpc?.channelOrchestrator?.services;
  const dlcSvc = getDlcService(ctx, baseDir), flightHost = isSceneEngine ? (services || dlcSvc) : null;
  if (flightHost && DOCK_SCENE_DLC_INFLIGHT.has(flightHost)) return await DOCK_SCENE_DLC_INFLIGHT.get(flightHost);
  const runInstall = async () => {
    const wasWallpaperStopped = Boolean(services?._wallpaperStopped);
    let pauseOwner = null;
    if (isSceneEngine) {
      try { await services?._lazyWallpaperService?.wgcRunner?.stopLiveBridge?.({ closeWeWindow: true, forceCloseWeWindow: true, reason: 'dlc-upgrade' }).catch?.(() => {}); } catch {}
      try { await stopWallpaperRuntime(ctx, baseDir, getWeBridgeService); } catch {}
      if (services && !wasWallpaperStopped) { pauseOwner = Symbol('dlc-install'); services._wallpaperDlcPauseOwner = pauseOwner; }
    }
    const canRestore = () => !wasWallpaperStopped && (!services || !pauseOwner || services._wallpaperDlcPauseOwner === pauseOwner) && !isWallpaperDisabledNow(ctx, baseDir, readCurrentConfig);
    const releaseOwner = () => { if (services && pauseOwner && services._wallpaperDlcPauseOwner === pauseOwner) services._wallpaperDlcPauseOwner = null; };
    const abortDisabled = async (attempted) => {
      if (services) { services._wallpaperStopped = true; try { await services.stopWallpaperStudioServer?.(); } catch {} }
      releaseOwner();
      return { ok: true, skipped: true, attempted, studioRestarted: false, liveReconciled: false, code: 'wallpaper_disabled_concurrently' };
    };
    const recoverSceneEngine = async () => {
      if (!isSceneEngine) return null;
      if (!canRestore()) return await abortDisabled(false);
      if (!services && typeof ctx.restoreWallpaperRuntime !== 'function') return null;
      let errCode = '', studioRestarted = false, liveReconciled = false, recRes = null;
      if (services) {
        services._wallpaperStopped = false;
        try { await services.startWallpaperStudioServer?.(); studioRestarted = true; } catch (e) { errCode ||= safeRecoveryCode(e?.code); }
        if (!canRestore()) return await abortDisabled(true);
      }
      if (typeof ctx.restoreWallpaperRuntime === 'function') {
        try { await ctx.restoreWallpaperRuntime(); } catch (e) { errCode ||= safeRecoveryCode(e?.code); }
        if (!canRestore()) return await abortDisabled(true);
      }
      if (typeof services?.ensureWallpaperService === 'function') {
        let restoredSvc = null;
        try { restoredSvc = await services.ensureWallpaperService(); } catch (e) { errCode ||= safeRecoveryCode(e?.code); }
        if (!canRestore()) return await abortDisabled(true);
        try { recRes = await restoredSvc?.reconcileActiveLiveScene?.('dlc-install-rollback'); } catch (e) { errCode ||= safeRecoveryCode(e?.code); }
        if (!canRestore()) return await abortDisabled(true);
        liveReconciled = Boolean(recRes?.ok);
      }
      releaseOwner();
      try { await triggerBroadcastRefresh(ctx); } catch {}
      const recFailed = Boolean(recRes && recRes.ok === false && !recRes.skipped);
      if (errCode || recFailed) return { ok: false, attempted: true, studioRestarted, liveReconciled: false, code: safeRecoveryCode((recFailed && (recRes?.code || recRes?.reason)) || errCode) };
      return { ok: true, attempted: true, studioRestarted, liveReconciled, code: 'recovered' };
    };
    const useLocalBridge = payload.forceRemote !== true && (payload.localBridge === true || payload.mode === 'local-we-bridge');
    let res;
    try {
      if (useLocalBridge) {
        if (payload.forceLocalReceipt === true || payload.repair === true) { safeDlcOpts.forceLocalReceipt = true; safeDlcOpts.overwrite = true; }
        res = dlcSvc.installLocalEngineDlc(packId, safeDlcOpts);
      } else res = await dlcSvc.installRemotePack(packId, safeDlcOpts);
    } catch (err) {
      const recovery = await recoverSceneEngine();
      if (recovery && err && typeof err === 'object') try { err.rollbackRecovery = recovery; } catch {}
      throw err;
    }
    if (res?.ok === true) {
      if (isSceneEngine && services) {
        if (canRestore()) {
          services._wallpaperStopped = false;
          try { await services.startWallpaperStudioServer?.(); } catch {}
          if (!canRestore()) { services._wallpaperStopped = true; try { await services.stopWallpaperStudioServer?.(); } catch {} }
        } else services._wallpaperStopped = true;
        releaseOwner();
      }
      clearStaleDlcLifecycleMemory(baseDir, res.id || packId, readCurrentConfig(ctx, baseDir), { configDir });
      await triggerBroadcastRefresh(ctx);
    } else { const recovery = await recoverSceneEngine(); if (recovery && isPlainObj(res)) res = { ...res, rollbackRecovery: recovery }; }
    return res;
  };
  if (!flightHost) return await runInstall();
  const flight = runInstall();
  DOCK_SCENE_DLC_INFLIGHT.set(flightHost, flight);
  try { return await flight; } finally { if (DOCK_SCENE_DLC_INFLIGHT.get(flightHost) === flight) DOCK_SCENE_DLC_INFLIGHT.delete(flightHost); }
}

export async function stopWallpaperRuntime(ctx, baseDir, getWeBridgeService) {
  if (typeof ctx.stopAllWallpaperRuntime === 'function') {
    await ctx.stopAllWallpaperRuntime();
    return;
  }
  const services = ctx.rpc?.channelOrchestrator?.services;
  if (!services) return;
  services._wallpaperStopped = true;
  services._wallpaperDlcPauseOwner = null;
  await services._wallpaperServicePromise?.catch?.(() => null);
  const wpSvc = services._lazyWallpaperService;
  let weExe = '';
  try {
    const environment = await wpSvc?.weBridge?.detectEnvironment?.(false);
    weExe = typeof environment?.weExe === 'string' ? environment.weExe : '';
  } catch {}
  services._lazyWallpaperService = null;
  await wpSvc?.dispose?.().catch?.(() => {});
  await services.stopWallpaperStudioServer?.();
  await cleanupAllSceneWindows({ weExe }).catch(() => {});
  if (!weExe) {
    try {
      const environment = await getWeBridgeService(ctx, baseDir)?.detectEnvironment?.(false);
      weExe = typeof environment?.weExe === 'string' ? environment.weExe : '';
      if (weExe) await cleanupAllSceneWindows({ weExe }).catch(() => {});
    } catch {}
  }
}
