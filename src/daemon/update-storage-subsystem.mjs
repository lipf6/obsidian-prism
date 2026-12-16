// Obsidian Prism 更新与存储守卫子系统（UpdateStorageSubsystem：封装更新检查、Git 热更、存储体检弹窗、退出归档、GoMemLimit、Addons 与卸载，无原型 Mixin）
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { isAutomatedTestRuntime } from './pid-lock.mjs';
import { CHANNEL_STATIC_SPECS } from './channel-coordinator.mjs';
import { UpdateService } from '../../sidecars/daemon/update-service.mjs';
import { AddonRegistry } from '../../sidecars/daemon/addon-registry.mjs';
import { PKG_VERSION, resolveStorageGuardStatePath } from './constants.mjs';
import {
  resolveGitRepoDir,
  getAutoUpdateSetting,
  inspectGitRepoState,
  executeGitPullHotReload,
  getUpdateChannelSetting,
  syncUpdateServiceChannel,
  extractExplicitUpdateChannel,
  buildCombinedUpdateStatus,
  runUpdateCheck,
  executeRepoAction,
} from './repo-update-coordinator.mjs';
import {
  getAutoArchiveOnExitSetting,
  readStorageGuardState,
  writeStorageGuardState,
  rememberVisibleMainIds,
  collectArchiveExtraSignals,
  flushCatalogIndexFromMemory,
  checkActiveHostIdleState,
  snapshotUsageBeforeArchive,
  resolveCdpQuitTarget,
  isLocalWatcherAlive,
  handleStorageAction,
} from './storage-guard-actions.mjs';
import {
  handleRestoreArchiveAction,
  handleStorageSnoozeAction,
  handleGoMemLimitAction,
  handleMemoryFlushCacheAction,
  handleAddonsAction,
  resolveStorageGuardLanguage,
  checkStorageGuardAndNotify,
  maybeRunAutoArchiveOnExit,
  handleUninstallAction,
} from './storage-guard-coordinator.mjs';

const CORE_ESM_SCAN_SUBDIRS = Object.freeze([
  ['sidecars', 'daemon'],
  ['src', 'daemon'],
  ['src', 'security'],
  ['vendor', 'pulse-dashboard', 'sidecars'],
  ['vendor', 'omni-viewer'],
  ['vendor', 'sidebar-studio'],
  ['vendor', 'thought-translator'],
  ['vendor', 'wallpaper'],
  ['vendor', 'prompt-suggester'],
]);
const CORE_DRIFT_CHECK_INTERVAL_MS = 60000;
const ELECTRON_HOST_BIN_RE = /^(?:antigravity|electron|agy|code|cursor)(?:\.exe)?$/i;

function computeChannelRegistryIdsSig(cdpMod) {
  const list =
    Array.isArray(cdpMod?.CHANNEL_REGISTRY) && cdpMod.CHANNEL_REGISTRY.length > 0
      ? cdpMod.CHANNEL_REGISTRY
      : CHANNEL_STATIC_SPECS;
  return list
    .map((spec) => String(spec?.id || '').trim())
    .filter(Boolean)
    .sort()
    .join(',');
}

function readDiskPackageVersion(rootDir) {
  if (!rootDir) return '';
  try {
    const pkgPath = path.join(rootDir, 'package.json');
    const st = fs.lstatSync(pkgPath);
    if (st.isSymbolicLink() || !st.isFile() || st.size > 131072) return '';
    const parsed = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
    return typeof parsed?.version === 'string' ? parsed.version.trim() : '';
  } catch {
    return '';
  }
}

export function computeCoreEsmSignature(rootDir) {
  if (!rootDir || typeof rootDir !== 'string') return '';
  const parts = [];
  const record = (rel, abs) => {
    try {
      const st = fs.lstatSync(abs);
      if (!st.isSymbolicLink() && st.isFile()) parts.push(`${rel}:${st.mtimeMs}:${st.size}`);
    } catch {}
  };
  record('package.json', path.join(rootDir, 'package.json'));
  const walkMjs = (dirAbs, relPrefix, depth = 0) => {
    if (depth > 4) return;
    let ents = [];
    try {
      ents = fs.readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }
    ents.sort((a, b) => a.name.localeCompare(b.name));
    for (const ent of ents) {
      if (ent.isSymbolicLink()) continue;
      const childAbs = path.join(dirAbs, ent.name);
      const childRel = `${relPrefix}/${ent.name}`;
      if (ent.isDirectory()) walkMjs(childAbs, childRel, depth + 1);
      else if (ent.isFile() && ent.name.endsWith('.mjs')) record(childRel, childAbs);
    }
  };
  for (const segs of CORE_ESM_SCAN_SUBDIRS) {
    walkMjs(path.join(rootDir, ...segs), segs.join('/'));
  }
  if (parts.length === 0) return '';
  return crypto.createHash('sha256').update(parts.join('\n')).digest('hex').slice(0, 24);
}

function isSafeEntrypointInsideRoot(rootDir, entryScript) {
  if (!entryScript || typeof entryScript !== 'string') return false;
  try {
    const absEntry = path.resolve(entryScript);
    const st = fs.lstatSync(absEntry);
    if (st.isSymbolicLink() || !st.isFile()) return false;
    if (!rootDir) return true;
    const realRoot = fs.realpathSync(path.resolve(rootDir));
    const realEntry = fs.realpathSync(absEntry);
    const rel = path.relative(realRoot, realEntry);
    return Boolean(rel && !rel.startsWith('..') && !path.isAbsolute(rel));
  } catch {
    return false;
  }
}

export class UpdateStorageSubsystem {
  constructor({
    rootDir = '',
    gitRepoDir = null,
    overridePort = null,
    portFile = null,
    _testUpdateService = null,
    _testAddonRegistry = null,
    _testRestartHooks = null,
    addonsDir = null,
    updateCheckInitialDelayMs = 45000,
    updateCheckIntervalMs = 6 * 60 * 60 * 1000,
    enableAutoUpdateTimer = true,
    storageGuardStatePath = null,
    storageGuardInitialDelayMs = 35000,
    storageGuardIntervalMs = 300000,
    enableStorageGuardTimer = true,
    getCdp = () => null,
    isRunning = () => false,
    log = () => {},
    sessionRegistry = null,
    channelOrchestrator = null,
    telemetry = null,
    getInspectGitRepoHook = null,
    invokeRebuildBundle = null,
    invokeApplyToEntry = null,
    invokeBroadcastConfigRefresh = null,
    invokeStop = null,
    getCdpPort = () => 0,
  } = {}) {
    this.rootDir = rootDir;
    this.gitRepoDir = gitRepoDir;
    this._overridePort = overridePort;
    this._portFile = portFile;
    this._getCdp = getCdp;
    this._isRunning = isRunning;
    this._log = log;
    this.sessionRegistry = sessionRegistry;
    this.channelOrchestrator = channelOrchestrator;
    this.telemetry = telemetry;
    this._getInspectGitRepoHook = getInspectGitRepoHook;
    this._invokeRebuildBundle = invokeRebuildBundle;
    this._invokeApplyToEntry = invokeApplyToEntry;
    this._invokeBroadcastConfigRefresh = invokeBroadcastConfigRefresh;
    this._invokeStop = invokeStop;
    this._getCdpPort = getCdpPort;

    this._storageHealthCache = null;
    this._storageHealthAt = 0;
    this._storageGuardStateFile = resolveStorageGuardStatePath(storageGuardStatePath);
    this._enableStorageGuardTimer = enableStorageGuardTimer !== false;
    const sgInit = Number(storageGuardInitialDelayMs);
    this._storageGuardInitialDelayMs = Number.isFinite(sgInit) ? Math.max(0, sgInit) : 35000;
    const sgInt = Number(storageGuardIntervalMs);
    this._storageGuardIntervalMs = Number.isFinite(sgInt) ? Math.max(5000, sgInt) : 300000;
    this._storageGuardInitialTimer = null;
    this._storageGuardIntervalTimer = null;
    this._storageGuardBannerShownAt = 0;
    this._lastStorageIndexRefreshAt = 0;
    this._lastVisibleMainIds = null;
    this._sawLiveHost = false;
    this._autoArchiveExitRan = false;
    this._autoArchiveInFlight = false;
    this._archiveActionInFlight = false;
    this._archiveScheduledAt = 0;
    this._isUninstalling = false;

    this._enableAutoUpdateTimer = enableAutoUpdateTimer !== false;
    const initDelayNum = Number(updateCheckInitialDelayMs);
    this._updateCheckInitialDelayMs = Number.isFinite(initDelayNum) ? Math.max(0, initDelayNum) : 45000;
    const intervalNum = Number(updateCheckIntervalMs);
    this._updateCheckIntervalMs = Number.isFinite(intervalNum) ? Math.max(1000, intervalNum) : 6 * 60 * 60 * 1000;
    this._updateInitialTimer = null;
    this._updateIntervalTimer = null;
    this._lastUpdateState = null;
    this._updateCheckInFlight = null;
    this._updateCheckInFlightChannel = null;
    this._testRestartHooks = _testRestartHooks;
    this._restartScheduled = false;
    this._restartTimer = null;
    this._driftConfirmTimer = null;
    this._pendingDriftSig = '';
    this._lastDriftCheckAt = 0;
    this._suppressAutoDriftRestart = false;

    const initialUpdateChannel = getUpdateChannelSetting(this);
    const cdp = this.getCdp();
    this._bootPluginVersion = String(cdp?.PLUGIN_VERSION || readDiskPackageVersion(this.rootDir) || PKG_VERSION || '');
    this._bootChannelIdsSig = computeChannelRegistryIdsSig(cdp);
    this._bootCoreEsmSig = computeCoreEsmSignature(this.rootDir);
    this.updateService =
      _testUpdateService ||
      new UpdateService({
        currentVersion: cdp?.PLUGIN_VERSION || PKG_VERSION,
        channel: initialUpdateChannel,
        targetDir: this.rootDir,
      });
    if (_testUpdateService && typeof _testUpdateService.setChannel === 'function') {
      try {
        _testUpdateService.setChannel(initialUpdateChannel);
      } catch {}
    }
    this.addonRegistry =
      _testAddonRegistry ||
      new AddonRegistry({
        rootDir: this.rootDir,
        ...(addonsDir ? { addonsDir } : {}),
      });
  }

  getCdp() { return this._getCdp(); }
  isRunning() { return Boolean(this._isRunning?.()); }
  log(m) { this._log?.(m); }
  getSessions() { return this.sessionRegistry?.sessions || new Map(); }
  getBrowserPort() { return this.sessionRegistry?.browserPort || 0; }
  getOverridePort() { return this._overridePort; }
  getPortFile() { return this._portFile; }
  getCdpPort() { return this._getCdpPort?.() || 0; }

  setRootDir(dir) {
    this.rootDir = dir;
  }

  invalidateStorageHealthCache() {
    this._storageHealthCache = null;
    this._storageHealthAt = 0;
  }

  markHostLive() {
    this._sawLiveHost = true;
    if (!(this._archiveScheduledAt > 0 && Date.now() - this._archiveScheduledAt < 60000)) {
      this._autoArchiveExitRan = false;
    }
  }

  updateConfigSetting(key, value) {
    return this.channelOrchestrator.updateConfigSetting(key, value);
  }

  invokeRebuildBundle(opts) {
    if (typeof this._invokeRebuildBundle === 'function') return this._invokeRebuildBundle(opts);
    return this.channelOrchestrator.rebuildBundle(opts);
  }

  invokeApplyToEntry(entry) {
    if (typeof this._invokeApplyToEntry === 'function') return this._invokeApplyToEntry(entry);
    return this.channelOrchestrator.applyToEntry(entry);
  }

  invokeBroadcastConfigRefresh() {
    if (typeof this._invokeBroadcastConfigRefresh === 'function') return this._invokeBroadcastConfigRefresh();
    return this.channelOrchestrator.broadcastConfigRefresh();
  }

  invokeStop(cleanPageDom, opts = null) {
    if (typeof this._invokeStop === 'function') return this._invokeStop(cleanPageDom, opts);
    return Promise.resolve();
  }

  detectCoreRuntimeDrift({ latestCdp = null, checkDiskEsm = false } = {}) {
    const cdp = latestCdp || this.getCdp();
    const diskPkgVer = readDiskPackageVersion(this.rootDir);
    const nextVersion = String(cdp?.PLUGIN_VERSION || diskPkgVer || '');
    if (this._bootPluginVersion && nextVersion && nextVersion !== this._bootPluginVersion) {
      return {
        drifted: true,
        reason: 'esm-version-drift',
        fromVersion: this._bootPluginVersion,
        toVersion: nextVersion,
      };
    }
    if (this._bootPluginVersion && diskPkgVer && diskPkgVer !== this._bootPluginVersion) {
      return {
        drifted: true,
        reason: 'pkg-version-drift',
        fromVersion: this._bootPluginVersion,
        toVersion: diskPkgVer,
      };
    }
    if (Array.isArray(cdp?.CHANNEL_REGISTRY) && cdp.CHANNEL_REGISTRY.length > 0) {
      const nextChanSig = computeChannelRegistryIdsSig(cdp);
      if (this._bootChannelIdsSig && nextChanSig && nextChanSig !== this._bootChannelIdsSig) {
        return { drifted: true, reason: 'esm-channels-drift' };
      }
    }
    if (checkDiskEsm && this._bootCoreEsmSig) {
      const curCoreSig = computeCoreEsmSignature(this.rootDir);
      if (curCoreSig && curCoreSig !== this._bootCoreEsmSig) {
        return { drifted: true, reason: 'core-esm-drift', sig: curCoreSig };
      }
    }
    return { drifted: false };
  }

  handleCdpReloaded(freshCdp) {
    if (this._suppressAutoDriftRestart || this._restartScheduled) return { drifted: false, suppressed: true };
    const drift = this.detectCoreRuntimeDrift({ latestCdp: freshCdp, checkDiskEsm: false });
    if (!drift.drifted) return drift;
    const sched = this.scheduleDaemonRestart({ reason: drift.reason });
    return { ...drift, scheduled: Boolean(sched?.scheduled) };
  }

  checkDiskCoreDriftAndRestart({ force = false, reason = 'core-runtime-upgrade', confirmMs = null } = {}) {
    if (this._suppressAutoDriftRestart || this._restartScheduled) {
      return { drifted: false, skipped: 'busy_or_scheduled' };
    }
    const hooks = this._testRestartHooks;
    const hasHooks = Boolean(hooks && (hooks.allowInTest || typeof hooks.spawn === 'function'));
    if (isAutomatedTestRuntime() && !hasHooks) {
      return { drifted: false, skipped: 'test_runtime' };
    }
    if (!hasHooks && this.channelOrchestrator?.isGitSourceDir?.(this.rootDir)) {
      return { drifted: false, skipped: 'git_source_dir' };
    }
    const now = Date.now();
    if (!force && this._lastDriftCheckAt > 0 && now - this._lastDriftCheckAt < CORE_DRIFT_CHECK_INTERVAL_MS) {
      return { drifted: false, skipped: 'throttled' };
    }
    this._lastDriftCheckAt = now;

    const drift = this.detectCoreRuntimeDrift({ checkDiskEsm: true });
    if (!drift.drifted) {
      if (this._driftConfirmTimer) {
        clearTimeout(this._driftConfirmTimer);
        this._driftConfirmTimer = null;
        this._pendingDriftSig = '';
      }
      return drift;
    }

    const driftSig = `${drift.reason}:${drift.toVersion || ''}:${drift.sig || ''}`;
    const rawWait = Number(hooks?.driftConfirmMs ?? confirmMs);
    const settleMs = Number.isFinite(rawWait) && rawWait >= 0 ? rawWait : 500;
    if (settleMs === 0) {
      const sched = this.scheduleDaemonRestart({ reason: drift.reason || reason });
      return { ...drift, scheduled: Boolean(sched?.scheduled) };
    }

    if (this._driftConfirmTimer && this._pendingDriftSig === driftSig) {
      return { ...drift, confirming: true };
    }
    if (this._driftConfirmTimer) {
      clearTimeout(this._driftConfirmTimer);
      this._driftConfirmTimer = null;
    }
    this._pendingDriftSig = driftSig;
    this._driftConfirmTimer = setTimeout(() => {
      this._driftConfirmTimer = null;
      this._pendingDriftSig = '';
      if (this._restartScheduled) return;
      const recheck = this.detectCoreRuntimeDrift({ checkDiskEsm: true });
      const nextSig = `${recheck.reason || ''}:${recheck.toVersion || ''}:${recheck.sig || ''}`;
      if (recheck.drifted && nextSig === driftSig) {
        this.scheduleDaemonRestart({ reason: recheck.reason || reason });
      }
    }, settleMs);
    if (!hooks) this._driftConfirmTimer?.unref?.();
    return { ...drift, confirming: true };
  }

  /**
   * 源码或核心通道热更新后，待 RPC 响应回传完毕再优雅停机并拉起新 ESM 守护进程。
   * 绝不触碰宿主 Antigravity.exe 或 language_server，仅优雅退出并重启当前插件自身旧 ESM 进程。
   */
  scheduleDaemonRestart({ reason = 'hot-reload', delayMs = null } = {}) {
    if (this._restartScheduled) {
      return { scheduled: true, alreadyScheduled: true, reason };
    }
    const hooks = this._testRestartHooks;
    const rawArgv = Array.isArray(hooks?.argv) ? hooks.argv : process.argv;
    if (rawArgv.includes('--once')) {
      return { scheduled: false, skipped: 'once_mode', reason };
    }
    if (isAutomatedTestRuntime() && !hooks?.allowInTest && typeof hooks?.spawn !== 'function') {
      this.log(`[↻] Skipping daemon auto-restart in test runtime (${reason})`);
      return { scheduled: false, skipped: 'test_runtime', reason };
    }

    const execPath = hooks?.execPath || process.execPath;
    const execArgv = Array.isArray(hooks?.execArgv) ? [...hooks.execArgv] : [...process.execArgv];
    const hasEntryArg = typeof rawArgv[1] === 'string' && rawArgv[1].trim().length > 0;
    const bootCandidate = path.join(this.rootDir || '.', 'sidecars', 'daemon', 'boot.mjs');
    const fallbackScript = fs.existsSync(bootCandidate)
      ? bootCandidate
      : path.join(this.rootDir || '.', 'sidecars', 'daemon', 'main.mjs');
    const scriptAndArgs = hasEntryArg
      ? rawArgv.slice(1)
      : [
          fallbackScript,
          ...(this.rootDir ? ['--root', this.rootDir] : []),
          ...(this._overridePort ? ['--port', String(this._overridePort)] : []),
        ];
    const entryScript = scriptAndArgs[0];
    if (typeof hooks?.spawn !== 'function') {
      if (!entryScript || !fs.existsSync(entryScript)) {
        this.log(`[!] Skipping daemon auto-restart: missing entrypoint (${entryScript || 'unknown'})`);
        return { scheduled: false, skipped: 'missing_entrypoint', reason };
      }
      if (!isSafeEntrypointInsideRoot(this.rootDir, entryScript)) {
        this.log(`[!] Skipping daemon auto-restart: unsafe entrypoint outside plugin root (${entryScript})`);
        return { scheduled: false, skipped: 'unsafe_entrypoint', reason };
      }
    }

    const resolvedDelay = Number(hooks?.delayMs ?? delayMs);
    const waitMs = Number.isFinite(resolvedDelay) && resolvedDelay >= 0 ? resolvedDelay : 180;
    const spawnFn = typeof hooks?.spawn === 'function' ? hooks.spawn : spawn;
    const exitFn = typeof hooks?.exit === 'function' ? hooks.exit : (code) => process.exit(code);
    const stopFn =
      typeof hooks?.stop === 'function'
        ? hooks.stop
        : () => this.invokeStop(false, { skipAutoArchive: true });
    const spawnCwd =
      hooks?.cwd ||
      (this.rootDir && fs.existsSync(this.rootDir)
        ? this.rootDir
        : entryScript && fs.existsSync(path.dirname(entryScript))
          ? path.dirname(entryScript)
          : undefined);
    const spawnArgs = [...execArgv, ...scriptAndArgs];
    const execBaseName = String(execPath || '').split(/[\\/]/).pop() || '';
    const isElectronHost = ELECTRON_HOST_BIN_RE.test(execBaseName);
    const spawnEnv =
      hooks?.env && typeof hooks.env === 'object'
        ? hooks.env
        : isElectronHost
          ? { ...process.env, ELECTRON_RUN_AS_NODE: '1' }
          : undefined;

    this._restartScheduled = true;
    this.log(`[↻] Scheduling seamless daemon restart (${reason}) in ${waitMs}ms...`);
    const timer = setTimeout(() => {
      this._restartTimer = null;
      Promise.resolve()
        .then(() => stopFn())
        .catch(() => {})
        .then(() => {
          let exitCode = 0;
          try {
            const child = spawnFn(execPath, spawnArgs, {
              detached: true,
              ...(spawnCwd ? { cwd: spawnCwd } : {}),
              ...(spawnEnv ? { env: spawnEnv } : {}),
              stdio: 'ignore',
              windowsHide: true,
            });
            child?.on?.('error', () => {});
            child?.unref?.();
            this.log(`[✓] Spawned replacement daemon process (${reason}); exiting old process`);
          } catch (err) {
            exitCode = 1;
            this.log(`[!] Failed to spawn replacement daemon process: ${err?.message || err}`);
          }
          exitFn(exitCode);
        });
    }, waitMs);
    this._restartTimer = timer;
    if (!hooks) timer.unref?.();
    return { scheduled: true, reason, delayMs: waitMs };
  }

  resolveGitRepoDir() { return resolveGitRepoDir(this); }
  getAutoUpdateSetting() { return getAutoUpdateSetting(this); }
  async inspectGitRepoState(opts = {}) {
    if (typeof this._getInspectGitRepoHook === 'function') {
      const hook = this._getInspectGitRepoHook();
      if (typeof hook === 'function') return hook(opts);
    }
    return inspectGitRepoState(this, opts);
  }
  executeGitPullHotReload(gitState, actionName = 'pull') { return executeGitPullHotReload(this, gitState, actionName); }
  getUpdateChannelSetting(cfgOverride = null) { return getUpdateChannelSetting(this, cfgOverride); }
  syncUpdateServiceChannel(cfgOverride = null) { return syncUpdateServiceChannel(this, cfgOverride); }
  extractExplicitUpdateChannel(rawInput) { return extractExplicitUpdateChannel(rawInput); }
  buildCombinedUpdateStatus(opts = {}) { return buildCombinedUpdateStatus(this, opts); }
  runUpdateCheck(opts = {}) { return runUpdateCheck(this, opts); }
  executeRepoAction(rawInput = {}, secondArg = undefined) {
    const req = typeof rawInput === 'string' ? { ...(secondArg || {}), action: rawInput } : rawInput;
    if (req?.action === 'gomemlimit-apply') return this.handleGoMemLimitAction('gomemlimit-apply', req);
    if (req?.action === 'memory-flush-cache') return this.handleMemoryFlushCacheAction(req);
    return executeRepoAction(this, rawInput, secondArg);
  }
  handleMemoryFlushCacheAction(rawInput = {}) { return handleMemoryFlushCacheAction(this, rawInput); }

  getAutoArchiveOnExitSetting() { return getAutoArchiveOnExitSetting(this); }
  readStorageGuardState() { return readStorageGuardState(this); }
  writeStorageGuardState(patch = {}) { return writeStorageGuardState(this, patch); }
  rememberVisibleMainIds(ids = []) { return rememberVisibleMainIds(this, ids); }
  collectArchiveExtraSignals(convDir, visibleMainIds = [], extraSubagents = null) {
    return collectArchiveExtraSignals(this, convDir, visibleMainIds, extraSubagents);
  }
  flushCatalogIndexFromMemory(arch, convDir, archiveDir) {
    return flushCatalogIndexFromMemory(this, arch, convDir, archiveDir);
  }
  checkActiveHostIdleState(_testOverrides = null) { return checkActiveHostIdleState(this, _testOverrides); }
  snapshotUsageBeforeArchive(candidateItems = [], opts = {}) { return snapshotUsageBeforeArchive(this, candidateItems, opts); }
  resolveCdpQuitTarget(_testOverrides = null) { return resolveCdpQuitTarget(this, _testOverrides); }
  handleStorageAction(action, _testOverrides = null, rawInput = {}) {
    return handleStorageAction(this, action, _testOverrides, rawInput);
  }

  handleRestoreArchiveAction(rawInput = {}, _testOverrides = null) {
    return handleRestoreArchiveAction(this, rawInput, _testOverrides);
  }
  handleStorageSnoozeAction(rawInput = {}) { return handleStorageSnoozeAction(this, rawInput); }
  handleGoMemLimitAction(action, rawInput = {}) { return handleGoMemLimitAction(action, rawInput); }
  handleAddonsAction(action, rawInput = {}) { return handleAddonsAction(this, action, rawInput); }
  resolveStorageGuardLanguage(targetEntry, cfg = null, _testOverrides = null) {
    return resolveStorageGuardLanguage(this, targetEntry, cfg, _testOverrides);
  }
  checkStorageGuardAndNotify(_testOverrides = null) { return checkStorageGuardAndNotify(this, _testOverrides); }
  maybeRunAutoArchiveOnExit(_testOverrides = null) { return maybeRunAutoArchiveOnExit(this, _testOverrides); }
  handleUninstallAction(rawInput = {}) { return handleUninstallAction(this, rawInput); }

  triggerDetachedExitArchiveSync(arch, cleanPageDom = false, _testOverrides = null) {
    const autoArchiveEnabled =
      _testOverrides?.autoArchiveOnExit !== undefined
        ? Boolean(_testOverrides.autoArchiveOnExit)
        : this.getAutoArchiveOnExitSetting();
    const hasRecentManualArchive = this._archiveScheduledAt > 0 && Date.now() - this._archiveScheduledAt < 60000;
    if (
      cleanPageDom ||
      _testOverrides?.skipAutoArchive ||
      this._isUninstalling ||
      !this._sawLiveHost ||
      this._autoArchiveExitRan ||
      this._autoArchiveInFlight ||
      hasRecentManualArchive ||
      !autoArchiveEnabled
    ) {
      return false;
    }
    this._autoArchiveExitRan = true;
    try {
      const mod = _testOverrides?.arch || arch;
      const convDir = _testOverrides?.convDir || mod.getDefaultConversationsDir();
      const archiveDir = _testOverrides?.archiveDir || mod.getDefaultArchiveDir();
      this.flushCatalogIndexFromMemory(mod, convDir, archiveDir);
      const taskPayload = {
        action: 'auto-exit-archive',
        ...(_testOverrides?.convDir ? { convDir } : {}),
        ...(_testOverrides?.archiveDir ? { archiveDir } : {}),
        gracefulQuit: false,
        relaunch: false,
        mode: 'subagents',
        subagentMaxAgeHours: mod.AUTO_ARCHIVE_SUBAGENT_MAX_AGE_HOURS,
        settleMs: 4000,
        waitExitTimeoutMs: 30000,
      };
      const targetPlatform = _testOverrides?.platform || process.platform;
      if (targetPlatform === 'win32' && isLocalWatcherAlive(_testOverrides) && typeof mod.writePendingArchiveTask === 'function') {
        mod.writePendingArchiveTask(archiveDir, { ...taskPayload, convDir, archiveDir });
        return true;
      }
      const scriptPath = path.join(this.rootDir, 'sidecars', 'daemon', 'conversation-archive.mjs');
      mod.spawnDetachedArchiveTask(taskPayload, {
        scriptPath,
        spawnHook: _testOverrides?.spawnHook,
        disableWmiBreakaway: Boolean(_testOverrides?.disableWmiBreakaway),
      });
      return true;
    } catch {
      return false;
    }
  }

  startTimers() {
    if (this._enableAutoUpdateTimer) {
      this._updateInitialTimer = setTimeout(() => {
        this._updateInitialTimer = null;
        if (this.isRunning() && this.getAutoUpdateSetting() === 'on') {
          void this.runUpdateCheck({ force: false, manual: false, allowAutoApply: true }).catch((err) => { this.log(`[!] Scheduled auto-update check failed: ${err?.message || err}`); });
        }
      }, this._updateCheckInitialDelayMs);
      this._updateInitialTimer?.unref?.();

      this._updateIntervalTimer = setInterval(() => {
        if (this.isRunning() && this.getAutoUpdateSetting() === 'on') {
          void this.runUpdateCheck({ force: false, manual: false, allowAutoApply: true }).catch((err) => { this.log(`[!] Scheduled auto-update check failed: ${err?.message || err}`); });
        }
      }, this._updateCheckIntervalMs);
      this._updateIntervalTimer?.unref?.();
    }

    if (this._enableStorageGuardTimer) {
      this._storageGuardInitialTimer = setTimeout(() => {
        this._storageGuardInitialTimer = null;
        if (this.isRunning()) {
          void this.checkStorageGuardAndNotify().catch(() => {});
        }
      }, this._storageGuardInitialDelayMs);
      this._storageGuardInitialTimer?.unref?.();

      this._storageGuardIntervalTimer = setInterval(() => {
        if (this.isRunning()) {
          void this.checkStorageGuardAndNotify().catch(() => {});
        }
      }, this._storageGuardIntervalMs);
      this._storageGuardIntervalTimer?.unref?.();
    }
  }

  stopTimers() {
    if (this._storageGuardInitialTimer) {
      clearTimeout(this._storageGuardInitialTimer);
      this._storageGuardInitialTimer = null;
    }
    if (this._storageGuardIntervalTimer) {
      clearInterval(this._storageGuardIntervalTimer);
      this._storageGuardIntervalTimer = null;
    }
    if (this._updateInitialTimer) {
      clearTimeout(this._updateInitialTimer);
      this._updateInitialTimer = null;
    }
    if (this._updateIntervalTimer) {
      clearInterval(this._updateIntervalTimer);
      this._updateIntervalTimer = null;
    }
    if (this._restartTimer) {
      clearTimeout(this._restartTimer);
      this._restartTimer = null;
    }
    if (this._driftConfirmTimer) {
      clearTimeout(this._driftConfirmTimer);
      this._driftConfirmTimer = null;
      this._pendingDriftSig = '';
    }
  }
}
