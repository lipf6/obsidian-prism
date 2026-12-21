// Obsidian Prism 守护进程主循环、fs.watch 端口/配置实时唤醒、24h 自适应退避与启停生命周期（Tier 3，独立组合类）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import * as conversationArchive from '../../sidecars/daemon/conversation-archive.mjs';
import { invalidateAllProxyFetchCaches } from '../../sidecars/daemon/proxy-fetch.mjs';
import { refreshLegacyLlmState } from './prism-dock-actions.mjs';
import { NETWORK_PROXY_FILENAME } from './network-proxy-store.mjs';
import { DEFAULT_ROOT_DIR, resolvePortFileCandidates, discoverActivePort, isPluginEnabledInHostConfig } from './constants.mjs';
import { HOST_FSM_STATES, ENTRY_FSM_STATES, transitionEntryState } from './session-fsm.mjs';
import { evalFireAndForgetSafe } from './channel-sync-engine.mjs';
import { isAutomatedTestRuntime } from './pid-lock.mjs';
import { cleanupAllSceneWindows } from './wallpaper-scene-ledger.mjs';
import { DEFAULT_COMPILE_CACHE_CLEANUP_DELAY_MS, cancelEarlyCompileCacheFlush, resolveDefaultCompileCacheDir, scheduleCompileCacheMaintenance } from './compile-cache-guard.mjs';

const require = createRequire(import.meta.url);
const runInBgRecovery = require('../platform/run-in-bg-recovery.cjs');
const { extractRemoteDebuggingPort, hasRemoteDebuggingPipeSwitch } = require('../platform/shortcut-flags.cjs');
const isFn = (v) => typeof v === 'function';

export function classifyMissingCdpDiagnostic(host, reason) {
  const cmd = String(host?.commandLine || '');
  const pipeFlag = Boolean(host?.hasDebugPipeSwitch || hasRemoteDebuggingPipeSwitch(cmd));
  const parsedPort = extractRemoteDebuggingPort(cmd);
  const explicitPort = Number(host?.debugPort);
  const hostPort = Number.isInteger(explicitPort) && explicitPort > 0
    ? explicitPort
    : Number.isInteger(parsedPort) && parsedPort > 0
    ? parsedPort
    : 0;
  const portFlag = Boolean(host?.hasDebugPortSwitch || hostPort > 0 || (parsedPort !== null && parsedPort >= 0));
  let code = 'cdp-port-unreachable';
  if (pipeFlag) code = 'cdp-pipe-mode';
  else if (reason === 'port-unreachable' || portFlag) code = 'cdp-port-unreachable';
  else if (host?.pid && host?.commandLineObservable === false && !host?.hasDebugPipeSwitch && !host?.hasDebugPortSwitch) code = 'cdp-port-unobservable';
  else if (host?.pid) code = 'cdp-flag-stripped';
  return { code, hostAlive: Boolean(host?.pid), portFlag, pipeFlag };
}
const trimNonEmpty = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
const INVOKE_HOOKS = [
  'IsCurrentOwner', 'Stop', 'DetachAll', 'RebuildBundle', 'Tick',
  'ScheduleImmediateTick', 'ReleaseOwnership', 'ApplyToEntry', 'VerifyAndHealEntry', 'Log',
];
const LEGACY_MTIME_PAIRS = [
  ['_legacyThoughtFile', '_legacyThoughtMtimeMs'],
  ['_legacyProxyFile', '_legacyProxyMtimeMs'],
];
const readMtimeMs = (filePath) => {
  try { return fs.statSync(filePath).mtimeMs || 0; } catch { return 0; }
};

// Windows Node 24 下 fs.watch 收到 8.3 短路径（如 ADMINI~1）会触发 libuv 断言崩溃，调用前必须 realpathSync.native 归一化
export function resolveSafeWatchDir(dirPath) {
  if (!dirPath || typeof dirPath !== 'string') return '';
  try {
    return typeof fs.realpathSync?.native === 'function' ? fs.realpathSync.native(dirPath) : fs.realpathSync(dirPath);
  } catch {
    return path.resolve(dirPath);
  }
}

function isPortFileCompleteAndValid(filePath) {
  try {
    const st = fs.lstatSync(filePath);
    if (st.isSymbolicLink() || !st.isFile() || st.size <= 0 || st.size > 4096) return false;
    const text = fs.readFileSync(filePath, 'utf8');
    if (!text.includes('\n')) return false;
    const firstLine = text.split(/\r?\n/, 1)[0]?.trim() || '';
    const port = Number.parseInt(firstLine, 10);
    return Number.isInteger(port) && port >= 1 && port <= 65535;
  } catch {
    return false;
  }
}

export class DaemonLoop {
  constructor(opts = {}) {
    const {
      pollIntervalMs = 3000, getPollIntervalMs = null, legacyConfigDir = '',
      enabledCheck = () => isPluginEnabledInHostConfig(), pendingRunInBgMarkerPath = '',
      getRootDir = () => DEFAULT_ROOT_DIR, getOverridePort = () => null, getPortFile = () => null, getCdp = () => null,
      logger = null, pidLock = null, relaunchGuard = null, sessionRegistry = null,
      channelOrchestrator = null, telemetrySubsystem = null, updateStorageSubsystem = null,
      enableCompileCacheGuard = !isAutomatedTestRuntime(), compileCacheDir = '',
      compileCacheAllowedBaseDir = '', compileCacheCleanupDelayMs = DEFAULT_COMPILE_CACHE_CLEANUP_DELAY_MS,
    } = opts;
    Object.assign(this, {
      pollIntervalMs: Math.max(200, Number(pollIntervalMs) || 3000),
      _getPollIntervalMs: isFn(getPollIntervalMs) ? getPollIntervalMs : null,
      _legacyConfigDir: trimNonEmpty(legacyConfigDir),
      enabledCheck,
      _pendingRunInBgMarkerPath: typeof pendingRunInBgMarkerPath === 'string' ? pendingRunInBgMarkerPath : '',
      _getRootDir: getRootDir, _getOverridePort: getOverridePort, _getPortFile: getPortFile, _getCdp: getCdp,
      logger, pidLock, relaunchGuard, sessionRegistry, channelOrchestrator, telemetrySubsystem, updateStorageSubsystem,
      running: false, busy: false, timer: null, fsw: null,
      _portWatchers: [], _portRetryTimers: new Set(),
      _reloadTimer: null, _aiReloadTimer: null, _scheduleAiReload: null, _pendingTick: false,
      _enableCompileCacheGuard: Boolean(enableCompileCacheGuard),
      _compileCacheDir: trimNonEmpty(compileCacheDir),
      _compileCacheAllowedBaseDir: trimNonEmpty(compileCacheAllowedBaseDir),
      _compileCacheCleanupDelayMs: Math.max(0, Number(compileCacheCleanupDelayMs) || 0),
      _compileCacheMaint: null,
    });
    for (const k of INVOKE_HOOKS) this[`_invoke${k}`] = opts[`invoke${k}`] ?? null;
    this._lastReusedHostPort = null;
    this._lastMissingCdpDiagKey = '';
    this._resetLegacyWatchState();
  }

  async _tryReuseLiveHostPort(rg, cdp, failedPort = 0) {
    if (!rg || !isFn(rg.detectHostCandidate)) return { port: 0, host: null };
    const host = await rg.detectHostCandidate({ maxAgeMs: failedPort > 0 ? 0 : 30000 });
    if (!host) return { port: 0, host: null };
    const explicitPort = Number(host.debugPort);
    const parsedPort = extractRemoteDebuggingPort(host.commandLine);
    const candPort = Number.isInteger(explicitPort) && explicitPort > 0
      ? explicitPort
      : Number.isInteger(parsedPort) && parsedPort > 0
      ? parsedPort
      : 0;
    if (!Number.isInteger(candPort) || candPort < 1 || candPort > 65535 || candPort === failedPort) {
      return { port: 0, host };
    }
    if (isFn(cdp?.probeLoopbackCdpVersionAsync)) {
      let alive = false;
      try { alive = Boolean(await cdp.probeLoopbackCdpVersionAsync(candPort)); } catch {}
      if (!alive) return { port: 0, host };
    }
    if (host.commandLineObservable === false && isFn(cdp?.listPages)) {
      try {
        const pages = await cdp.listPages(candPort);
        if (!Array.isArray(pages) || pages.length === 0) return { port: 0, host };
      } catch {
        return { port: 0, host };
      }
    }
    return { port: candPort, host };
  }

  _logMissingCdpDiagnostic(reason, host) {
    if (!host?.pid && reason !== 'port-unreachable') return;
    const diag = classifyMissingCdpDiagnostic(host, reason);
    const key = `${diag.code}|${reason}|${diag.hostAlive ? 1 : 0}`;
    if (this._lastMissingCdpDiagKey === key) return;
    this._lastMissingCdpDiagKey = key;
    const hint = diag.code === 'cdp-pipe-mode'
      ? 'launch host with --remote-debugging-port=0 instead of --remote-debugging-pipe'
      : diag.code === 'cdp-port-unobservable'
      ? 'command line args unobservable via tasklist and no live CDP port responded on loopback'
      : 'launch host with --remote-debugging-port=0';
    this.log(`[cdp-diag] code=${diag.code} reason=${reason} hostAlive=${diag.hostAlive} hasPortFlag=${diag.portFlag} hasPipeFlag=${diag.pipeFlag} hint="${hint}"`);
  }

  _resetLegacyWatchState() {
    this._legacyThoughtFile = ''; this._legacyThoughtMtimeMs = 0;
    this._legacyProxyFile = ''; this._legacyProxyMtimeMs = 0;
    this._lastLegacyThoughtCheckAt = 0; this._skipFirstLegacyThoughtCheck = false;
  }

  _clearTimer(prop) {
    if (!this[prop]) return;
    clearTimeout(this[prop]);
    this[prop] = null;
  }

  log(msg) { return isFn(this._invokeLog) ? this._invokeLog(msg) : this.logger?.log(msg); }
  redact(text) { return this.logger ? this.logger.redactSensitiveText(text) : String(text || ''); }
  _isCurrentOwner() { return isFn(this._invokeIsCurrentOwner) ? this._invokeIsCurrentOwner() : this.pidLock.isCurrentOwner(); }
  _stop(cleanPageDom, opts) { return isFn(this._invokeStop) ? this._invokeStop(cleanPageDom, opts) : this.stop(cleanPageDom, opts); }
  _detachAll(cleanPageDom) { return isFn(this._invokeDetachAll) ? this._invokeDetachAll(cleanPageDom) : this.sessionRegistry.detachAll(cleanPageDom); }
  _rebuildBundle(opts) { return isFn(this._invokeRebuildBundle) ? this._invokeRebuildBundle(opts) : this.channelOrchestrator.rebuildBundle(opts); }
  _tick() { return isFn(this._invokeTick) ? this._invokeTick() : this.tick(); }
  _scheduleImmediateTick(delayMs) { return isFn(this._invokeScheduleImmediateTick) ? this._invokeScheduleImmediateTick(delayMs) : this.sessionRegistry.scheduleImmediateTick(delayMs); }
  _releaseOwnership() { return isFn(this._invokeReleaseOwnership) ? this._invokeReleaseOwnership() : this.pidLock.releaseOwnership(); }
  _applyToEntry(entry) { return isFn(this._invokeApplyToEntry) ? this._invokeApplyToEntry(entry) : this.channelOrchestrator.applyToEntry(entry); }
  _verifyAndHealEntry(entry, force = false) { return isFn(this._invokeVerifyAndHealEntry) ? this._invokeVerifyAndHealEntry(entry, force) : this.channelOrchestrator.verifyAndHealEntry(entry, force); }

  recoverPendingRunInBackgroundOnBoot() {
    runInBgRecovery.recoverPendingForDaemonBoot({
      rootDir: this._getRootDir(),
      defaultRootDir: DEFAULT_ROOT_DIR,
      extraMarkerPath: this._pendingRunInBgMarkerPath,
      getDefaultAppStoragePath: conversationArchive.getDefaultWindowsAppStoragePath,
      log: (m) => this.log(m),
    });
  }

  // 24h 长期驻留自适应轮询退避：事件通道在线时拉长至 20-25s，由 fs.watch / Target 事件即时唤醒
  _computeNextPollDelayMs() {
    if (this._getPollIntervalMs) {
      try {
        const dyn = this._getPollIntervalMs();
        if (typeof dyn === 'number' && Number.isInteger(dyn) && dyn >= 500 && dyn <= 60000) this.pollIntervalMs = dyn;
      } catch {}
    }
    if (this.pollIntervalMs < 1000) return this.pollIntervalMs;
    const reg = this.sessionRegistry, rg = this.relaunchGuard;
    if (reg.hostFsmState === HOST_FSM_STATES.MISSING_CDP) {
      const noPortWaitActive = rg && rg._noPortSinceMs > 0
        && Date.now() - rg._noPortSinceMs < (Number(rg.noPortRelaunchThresholdMs) || 8000);
      return noPortWaitActive ? this.pollIntervalMs : Math.max(this.pollIntervalMs, 20000);
    }
    if (
      reg.hostFsmState === HOST_FSM_STATES.ATTACHED && reg.sessions.size > 0
      && reg.browserSession && !reg.browserSession.closed && reg._browserDiscoverySubscribed
    ) {
      let allHealthyBackoff = true;
      for (const entry of reg.sessions.values()) {
        if (!entry || entry.session?.closed || entry.verifyDirty
          || entry.fsmState !== ENTRY_FSM_STATES.HEALTHY_BACKOFF || (entry.healthyStreak || 0) < 2) {
          allHealthyBackoff = false;
          break;
        }
      }
      if (allHealthyBackoff) return Math.max(this.pollIntervalMs, 25000);
    }
    return this.pollIntervalMs;
  }

  _scheduleNextPollTimer() {
    if (!this.running) return;
    this._clearTimer('timer');
    const delayMs = this._computeNextPollDelayMs();
    this.timer = setTimeout(async () => {
      if (!this.running) return;
      try { await this._tick(); } catch (err) {
        this._tickErrors = (this._tickErrors || 0) + 1;
        if (this._tickErrors === 1 || this._tickErrors % 20 === 0) this.log(`[!] tick failed (#${this._tickErrors}): ${this.redact(err?.message || err)}`);
      }
      if (this.running) this._scheduleNextPollTimer();
    }, delayMs);
  }

  _verifyPortFileAndWake(filesForDir, attempt = 0) {
    if (!this.running) return;
    for (const filePath of filesForDir) {
      if (isPortFileCompleteAndValid(filePath)) {
        this._scheduleImmediateTick(0);
        return;
      }
    }
    if (attempt >= 3) return;
    const tid = setTimeout(() => {
      this._portRetryTimers.delete(tid);
      this._verifyPortFileAndWake(filesForDir, attempt + 1);
    }, 20);
    if (typeof tid.unref === 'function') tid.unref();
    this._portRetryTimers.add(tid);
  }

  _startPortFileWatchers() {
    this._stopPortFileWatchers();
    const explicitPortFile = this._getPortFile();
    if (this._getOverridePort() && !explicitPortFile) return;

    const candidates = explicitPortFile ? [explicitPortFile] : resolvePortFileCandidates();
    const byDir = new Map();
    for (const rawFile of candidates) {
      if (!rawFile || typeof rawFile !== 'string') continue;
      const absFile = path.resolve(rawFile);
      const rawDir = path.dirname(absFile);
      if (!fs.existsSync(rawDir)) continue;
      const realDir = resolveSafeWatchDir(rawDir);
      if (!realDir) continue;
      let entry = byDir.get(realDir);
      if (!entry) {
        entry = { files: [], names: new Set() };
        byDir.set(realDir, entry);
      }
      entry.files.push(path.join(realDir, path.basename(absFile)));
      entry.names.add(path.basename(absFile).toLowerCase());
    }

    for (const [realDir, info] of byDir.entries()) {
      try {
        const watcher = fs.watch(realDir, { persistent: false }, (_eventType, filename) => {
          if (!this.running) return;
          const base = filename ? path.basename(String(filename)).toLowerCase() : '';
          if (base && !info.names.has(base)) return;
          this._verifyPortFileAndWake(info.files, 0);
        });
        watcher.on?.('error', () => {
          try { watcher.close(); } catch {}
          const idx = this._portWatchers.indexOf(watcher);
          if (idx >= 0) this._portWatchers.splice(idx, 1);
        });
        if (typeof watcher.unref === 'function') watcher.unref();
        this._portWatchers.push(watcher);
      } catch {}
    }
  }

  _stopPortFileWatchers() {
    for (const tid of this._portRetryTimers) clearTimeout(tid);
    this._portRetryTimers.clear();
    for (const w of this._portWatchers) try { w.close(); } catch {}
    this._portWatchers = [];
  }

  _reloadAiConfigNow() {
    if (!this.running) return;
    const ch = this.channelOrchestrator;
    try {
      invalidateAllProxyFetchCaches();
      ch.services?.reloadLlmConfig?.();
      ch.services?._lazyThoughtService?.invalidateProxyCache?.();
      ch.services?._suggesterTranslator?.invalidateProxyCache?.();
    } catch {}
    try {
      const c = this._getCdp?.()?.readConfig?.() || {};
      refreshLegacyLlmState(
        { channelServices: ch.services, legacyConfigDir: this._legacyConfigDir || undefined },
        path.dirname(ch.resolveWatchedConfigPath()),
        c?.features?.ai === false ? 'off' : c?.thoughtTranslate,
      );
    } catch {}
  }

  _checkLegacyThoughtDrift() {
    if (!this.running || (!this._legacyThoughtFile && !this._legacyProxyFile)) return false;
    if (this._skipFirstLegacyThoughtCheck) {
      this._skipFirstLegacyThoughtCheck = false;
      return false;
    }
    const now = Date.now();
    if (this._lastLegacyThoughtCheckAt > 0 && now - this._lastLegacyThoughtCheckAt < 250) return false;
    this._lastLegacyThoughtCheckAt = now;
    let changed = false;
    for (const [fileKey, mtimeKey] of LEGACY_MTIME_PAIRS) {
      if (!this[fileKey]) continue;
      const nextMtime = readMtimeMs(this[fileKey]);
      if (nextMtime !== this[mtimeKey]) {
        this[mtimeKey] = nextMtime;
        changed = true;
      }
    }
    if (!changed) return false;
    this._reloadAiConfigNow();
    return true;
  }

  _markZeroSessionsAndArchive(reg, upd) {
    if (reg._prevAttachedCount > 0) {
      reg._disconnectedAllSessions = true;
      reg._prevAttachedCount = 0;
    }
    if (upd._sawLiveHost && upd.getAutoArchiveOnExitSetting() && !upd._autoArchiveInFlight && !upd._autoArchiveExitRan) {
      void upd.maybeRunAutoArchiveOnExit().catch(() => {});
    }
  }

  async tick() {
    const reg = this.sessionRegistry, ch = this.channelOrchestrator;
    const tel = this.telemetrySubsystem, upd = this.updateStorageSubsystem;
    const rg = this.relaunchGuard, cdp = this._getCdp();

    if (!this.running) return { attached: reg.sessions.size };
    if (this.busy) {
      this._pendingTick = true;
      return { attached: reg.sessions.size };
    }
    this.busy = true;
    this._pendingTick = false;
    try {
      if (!this._isCurrentOwner()) {
        await this._stop(false, { skipAutoArchive: true });
        return { attached: 0, superseded: true };
      }

      if (!this.enabledCheck()) {
        reg.hostFsmState = HOST_FSM_STATES.IDLE;
        this._lastMissingCdpDiagKey = '';
        this._lastReusedHostPort = null;
        rg._noPortSinceMs = 0;
        rg._hasActiveCdpPort = false;
        if (reg.sessions.size > 0 || ch.swarmManager.swarmSessions.size > 0 || reg.browserSession) {
          await this._detachAll(true);
        }
        return { attached: 0, disabled: true };
      }

      this._checkLegacyThoughtDrift();

      const overridePort = this._getOverridePort();
      let port = discoverActivePort(overridePort, this._getPortFile());
      let probedHost = null;
      let portReusedFromHost = false;
      if (!port && !overridePort) {
        const reused = await this._tryReuseLiveHostPort(rg, this._getCdp(), 0);
        probedHost = reused.host;
        if (reused.port > 0) {
          port = reused.port;
          portReusedFromHost = true;
        }
      }
      if (!port) {
        reg.hostFsmState = HOST_FSM_STATES.MISSING_CDP;
        rg._hasActiveCdpPort = false;
        rg.resetShortcutBackoff('no-port');
        if (reg.sessions.size === 0) this._markZeroSessionsAndArchive(reg, upd);
        await rg.handleMissingCdpPort();
        const diagHost = probedHost || rg._hostDetectCache?.host || null;
        this._logMissingCdpDiagnostic('no-port', diagHost);
        return { attached: 0, port: null };
      }

      const now = Date.now();
      const canSkipListPoll = this.timer != null
        && Boolean(reg.browserSession && !reg.browserSession.closed && reg._browserDiscoverySubscribed)
        && reg.browserPort === port && reg.sessions.size > 0 && !reg._forceListPagesNextTick
        && reg._lastListPagesAt > 0 && now - reg._lastListPagesAt < reg._listPagesFallbackIntervalMs;

      if (canSkipListPoll) {
        this._lastMissingCdpDiagKey = '';
        rg._noPortSinceMs = 0;
        rg._hasActiveCdpPort = true;
        rg._hostDetectCache = null;
        if (this._lastReusedHostPort !== port) {
          rg.maybeSyncShortcuts(false, { hasActivePort: true });
        }

        const liveEntries = [];
        for (const [wsUrl, entry] of reg.sessions.entries()) {
          if (entry.session.closed) reg.sessions.delete(wsUrl);
          else liveEntries.push(entry);
        }

        if (liveEntries.length > 0) {
          await Promise.allSettled(liveEntries.map((entry) => this._verifyAndHealEntry(entry)));
          if (reg.sessions.size > 0) {
            reg.hostFsmState = HOST_FSM_STATES.ATTACHED;
            upd.markHostLive();
          } else if (reg._prevAttachedCount > 0) {
            reg.hostFsmState = HOST_FSM_STATES.DISCOVERING;
            reg._disconnectedAllSessions = true;
          }
          reg._prevAttachedCount = reg.sessions.size;
          tel.releaseIdle(Boolean(tel.isDisabled()));
          try { upd.checkDiskCoreDriftAndRestart?.({ force: false, reason: 'core-runtime-upgrade' }); } catch {}
          return {
            attached: reg.sessions.size, port,
            pages: [...reg.sessions.values()].map((e) => this.redact(e.title || e.url)),
            skippedListPoll: true,
          };
        }
        if (reg._prevAttachedCount > 0) {
          reg._disconnectedAllSessions = true;
          reg._prevAttachedCount = 0;
        }
      }

      let rawPages = [];
      let listOk = false;
      try {
        rawPages = await cdp.listPages(port);
        listOk = true;
      } catch {
        if (!portReusedFromHost && !overridePort) {
          const reused = await this._tryReuseLiveHostPort(rg, cdp, port);
          probedHost = reused.host;
          if (reused.port > 0) {
            try {
              rawPages = await cdp.listPages(reused.port);
              port = reused.port;
              portReusedFromHost = true;
              listOk = true;
            } catch {}
          }
        }
      }
      if (!listOk) {
        reg.hostFsmState = HOST_FSM_STATES.MISSING_CDP;
        rg._hasActiveCdpPort = false;
        rg.resetShortcutBackoff('port-unreachable');
        reg.closeBrowserDiscovery();
        if (reg.sessions.size === 0) {
          this._markZeroSessionsAndArchive(reg, upd);
          await rg.handleMissingCdpPort();
        }
        const diagHost = probedHost || rg._hostDetectCache?.host || await rg.detectHostCandidate?.({ maxAgeMs: 30000 });
        this._logMissingCdpDiagnostic('port-unreachable', diagHost || null);
        return { attached: reg.sessions.size, port, unreachable: true };
      }
      reg._lastListPagesAt = Date.now();
      reg._forceListPagesNextTick = false;
      this._lastMissingCdpDiagKey = '';
      if (portReusedFromHost && this._lastReusedHostPort !== port) {
        this._lastReusedHostPort = port;
        this.log(`[cdp-reuse] Reusing live host CDP port=${port}`);
      } else if (!portReusedFromHost) {
        this._lastReusedHostPort = null;
      }

      rg._noPortSinceMs = 0;
      rg._hasActiveCdpPort = true;
      const prevActivePort = rg._lastActiveCdpPort;
      const portChanged = prevActivePort !== null && prevActivePort !== port;
      rg._lastActiveCdpPort = port;
      const prevSessionCount = reg.sessions.size;
      const canSyncShortcuts = Boolean(this.timer || isFn(rg._relaunchHooks?.syncShortcuts));
      let forcedSync = false;
      const deferBootHousekeeping = prevSessionCount === 0 && !portChanged;
      if (portChanged) {
        rg.resetShortcutBackoff(`port-changed:${prevActivePort}->${port}`);
        if (canSyncShortcuts && !portReusedFromHost) {
          forcedSync = true;
          rg.maybeSyncShortcuts(true, { hasActivePort: true });
        }
        try { upd.checkDiskCoreDriftAndRestart?.({ force: true, reason: 'port-changed-core-drift' }); } catch {}
      } else if (this.timer && !deferBootHousekeeping) {
        if (!portReusedFromHost) rg.maybeSyncShortcuts(false, { hasActivePort: true });
        try { upd.checkDiskCoreDriftAndRestart?.({ force: false, reason: 'core-runtime-upgrade' }); } catch {}
      }

      if (this.timer && !deferBootHousekeeping) void reg.ensureBrowserDiscovery(port);

      const eligible = rawPages.filter((t) => reg.isEligibleDaemonTarget(t));
      const activeUrls = new Set(eligible.map((t) => t.webSocketDebuggerUrl));

      for (const [wsUrl, entry] of reg.sessions.entries()) {
        if (entry.session.closed) {
          reg.sessions.delete(wsUrl);
          continue;
        }
        if (!activeUrls.has(wsUrl)) {
          const check = await this._verifyAndHealEntry(entry, true);
          if (check && check.alive && (!check.ready || check.isHostDom)) continue;
          if (!entry.session.closed) {
            await ch.teardownAllEntryChannelScripts(entry, entry.session, { removeBindings: true });
            await evalFireAndForgetSafe(entry.session, cdp.REMOVE_EXPRESSION, 0);
            if (entry._isoPauseTimers) {
              for (const tid of entry._isoPauseTimers) clearTimeout(tid);
              entry._isoPauseTimers.clear();
            }
            if (entry.isolatedHostI18nPaused) {
              await ch.swarmManager.syncIsolatedHostI18n(entry, false).catch(() => {});
            }
          }
          transitionEntryState(entry, ENTRY_FSM_STATES.DETACHED, 'target-gone');
          entry.session.close();
          reg.sessions.delete(wsUrl);
        }
      }

      if (!ch.injectExpr) {
        this._rebuildBundle({ ch1Only: reg.sessions.size === 0 });
        const tickCfg = this._getCdp?.()?.readConfig?.() || {};
        const tpSpec = ch?.getRegisteredChannel?.('themePack');
        if (tpSpec && ch?.isChannelEnabled?.(tpSpec, tickCfg)) ch.ensureChannelExpr?.(tpSpec, tickCfg);
      }

      await Promise.allSettled(
        eligible.map((target) => (
          !reg.sessions.has(target.webSocketDebuggerUrl)
            ? reg.attachTarget(target)
            : this._verifyAndHealEntry(reg.sessions.get(target.webSocketDebuggerUrl))
        )),
      );

      // 首轮冷启将快捷方式扫描、核心漂移巡检与 Browser/Swarm 发现延后至主窗首次附着之后，避免抢占首屏 I/O 与 CDP 带宽
      if (this.timer && deferBootHousekeeping) {
        void reg.ensureBrowserDiscovery(port);
        if (!portReusedFromHost) rg.maybeSyncShortcuts(false, { hasActivePort: true });
        try { upd.checkDiskCoreDriftAndRestart?.({ force: false, reason: 'core-runtime-upgrade' }); } catch {}
      }

      const attachedCount = reg.sessions.size;
      reg.hostFsmState = attachedCount > 0 ? HOST_FSM_STATES.ATTACHED : HOST_FSM_STATES.DISCOVERING;
      if (attachedCount > 0) upd.markHostLive();
      if (attachedCount === 0) {
        if (reg._prevAttachedCount > 0 || prevSessionCount > 0) reg._disconnectedAllSessions = true;
      } else {
        const recoveredAll = reg._disconnectedAllSessions;
        const recoveredZero = prevSessionCount === 0 && rg._lastShortcutCheckAt > 0;
        if (recoveredAll) reg._disconnectedAllSessions = false;
        if ((recoveredAll || recoveredZero) && !forcedSync) {
          rg.resetShortcutBackoff(recoveredAll ? 'all-windows-reconnected' : 'active-windows-recovered-from-zero');
          if (canSyncShortcuts && !portReusedFromHost) rg.maybeSyncShortcuts(true, { hasActivePort: true });
        }
      }
      reg._prevAttachedCount = attachedCount;

      tel.releaseIdle(Boolean(tel.isDisabled()));

      return { attached: reg.sessions.size, port, pages: eligible.map((p) => this.redact(p.title || p.url)) };
    } finally {
      this.busy = false;
      reg._lastTickFinishedAt = Date.now();
      if (this._pendingTick && this.running) {
        this._pendingTick = false;
        this._scheduleImmediateTick(45);
      }
    }
  }

  start({ claimPid = true, watchFiles = true } = {}) {
    if (this.running) return;
    const reg = this.sessionRegistry, ch = this.channelOrchestrator, upd = this.updateStorageSubsystem;
    const rootDir = this._getRootDir();

    ch.services.markStarted();
    this.running = true;
    reg.hostFsmState = HOST_FSM_STATES.DISCOVERING;
    if (claimPid) this.pidLock.claimOwnership();
    this.recoverPendingRunInBackgroundOnBoot();
    const initialPort = discoverActivePort(this._getOverridePort(), this._getPortFile());
    this.log(`[boot] PrismDaemon started (pid=${process.pid}, activePort=${initialPort || 'none'}, root=${rootDir})`);
    if (watchFiles && claimPid && !fs.existsSync(path.join(rootDir, '.git'))) {
      try { this._getCdp?.()?.ensureConfigExists?.(); } catch {}
    }
    this._rebuildBundle({ ch1Only: true });
    const bootCfg = this._getCdp?.()?.readConfig?.() || {};
    const tpSpec = ch?.getRegisteredChannel?.('themePack');
    if (tpSpec && ch?.isChannelEnabled?.(tpSpec, bootCfg)) ch.ensureChannelExpr?.(tpSpec, bootCfg);
    this._lastWallpaperFeatureEnabled = bootCfg?.features?.wallpaper !== false;
    if (!this._lastWallpaperFeatureEnabled) {
      if (ch?.services) ch.services._wallpaperStopped = true;
    } else {
      if (ch?.services) ch.services._wallpaperStopped = false;
      void ch.services?.startWallpaperStudioServer?.()?.catch?.(() => {});
    }
    void cleanupAllSceneWindows({ weExe: this._lastKnownWeExe || '' })
      .then((res) => { if (res?.weExe && !this._lastKnownWeExe) this._lastKnownWeExe = res.weExe; })
      .catch(() => {});
    const configPath = ch.resolveWatchedConfigPath();
    ch.syncConfigFingerprintFromDisk(configPath);

    if (watchFiles) {
      let pendingCodeChange = false;
      const devWatch = process.env.AG_PRISM_DEV_WATCH === '1';
      const watchTargetDir = resolveSafeWatchDir(devWatch ? rootDir : path.dirname(configPath));
      const configBaseName = path.basename(configPath);
      const aiWatchFiles = new Set(['llm-profiles.json', 'obsidian-prism-thought.json', NETWORK_PROXY_FILENAME]);
      const scheduleAiReload = () => {
        if (!this.running) return;
        this._clearTimer('_aiReloadTimer');
        this._aiReloadTimer = setTimeout(() => {
          this._aiReloadTimer = null;
          this._reloadAiConfigNow();
        }, 120);
        this._aiReloadTimer?.unref?.();
      };
      let lastConfigMtimeMs = readMtimeMs(configPath);
      try {
        this.fsw = fs.watch(watchTargetDir, devWatch ? { recursive: true } : { persistent: false }, (_, filename) => {
          if (!this.running) return;
          const base = filename ? path.basename(String(filename)) : '';
          const baseLower = base.toLowerCase();
          if (baseLower && aiWatchFiles.has(baseLower)) {
            scheduleAiReload();
            return;
          }
          if (!devWatch) {
            if (base && baseLower !== configBaseName.toLowerCase()) return;
            if (!base) {
              const nextMtime = readMtimeMs(configPath);
              if (nextMtime === lastConfigMtimeMs && ch.isWatchedConfigUnchangedPeek(configPath)) return;
              lastConfigMtimeMs = nextMtime;
            } else {
              lastConfigMtimeMs = readMtimeMs(configPath);
            }
            if (ch.isWatchedConfigUnchangedPeek(configPath)) return;
          } else {
            if (!base || base.startsWith('.') || !/\.(css|c?js|mjs|json)$/i.test(base)) return;
            if (base === 'daemon.log' || base === 'watch.log' || base === 'repo-meta.json') return;
            if (baseLower === configBaseName.toLowerCase()) {
              if (ch.isWatchedConfigUnchangedPeek(configPath)) return;
            } else pendingCodeChange = true;
          }
          this._clearTimer('_reloadTimer');
          const delayMs = pendingCodeChange ? 180 : 120;
          this._reloadTimer = setTimeout(async () => {
            this._reloadTimer = null;
            if (!this.running) return;
            const isCodeChange = pendingCodeChange;
            pendingCodeChange = false;
            try {
              if (!isCodeChange) {
                await ch.handleWatchedConfigChange(configPath);
                const nextCfg = this._getCdp?.()?.readConfig?.() || {};
                const nextWp = nextCfg?.features?.wallpaper !== false;
                const wasStopped = Boolean(ch?.services?._wallpaperStopped);
                if (!nextWp && (this._lastWallpaperFeatureEnabled || !wasStopped)) {
                  this._lastWallpaperFeatureEnabled = false;
                  await this.stopAllWallpaperRuntime();
                } else if (nextWp && (!this._lastWallpaperFeatureEnabled || wasStopped)) {
                  this._lastWallpaperFeatureEnabled = true;
                  if (ch?.services) {
                    ch.services._wallpaperStopped = false;
                    void ch.services.startWallpaperStudioServer?.()?.catch?.(() => {});
                  }
                }
                this._scheduleNextPollTimer();
                return;
              }
              this._rebuildBundle();
              const activeItems = [...reg.sessions.values()].filter((e) => e && !e.session.closed);
              await Promise.allSettled(activeItems.map((entry) => this._applyToEntry(entry)));
            } catch {}
          }, delayMs);
          this._reloadTimer?.unref?.();
        });
        this.fsw.on?.('error', () => {
          try { this.fsw?.close(); } catch {}
          this.fsw = null;
        });
        this.fsw?.unref?.();
      } catch {}

      const rawLegacyDir = this._legacyConfigDir || path.join(os.homedir(), '.gemini', 'config');
      this._resetLegacyWatchState();
      try {
        const safeLegacyDir = resolveSafeWatchDir(rawLegacyDir);
        if (safeLegacyDir && safeLegacyDir.toLowerCase() !== watchTargetDir.toLowerCase()) {
          this._legacyThoughtFile = path.join(safeLegacyDir, 'obsidian-prism-thought.json');
          this._legacyProxyFile = path.join(safeLegacyDir, NETWORK_PROXY_FILENAME);
          this._legacyThoughtMtimeMs = readMtimeMs(this._legacyThoughtFile);
          this._legacyProxyMtimeMs = readMtimeMs(this._legacyProxyFile);
          this._skipFirstLegacyThoughtCheck = true;
        }
      } catch {}

      this._startPortFileWatchers();
    }

    this._scheduleNextPollTimer();
    void this._tick();
    upd.startTimers();
    if (this._enableCompileCacheGuard) {
      const ccDir = this._compileCacheDir || resolveDefaultCompileCacheDir();
      const ccAllowedBase = this._compileCacheAllowedBaseDir || path.dirname(path.resolve(ccDir));
      this._compileCacheMaint?.cancel?.();
      this._compileCacheMaint = scheduleCompileCacheMaintenance({
        dirPath: ccDir,
        allowedBaseDir: ccAllowedBase,
        delayMs: this._compileCacheCleanupDelayMs,
        isRunning: () => this.running,
        log: (m) => this.log(m),
      });
    }
  }

  async stop(cleanPageDom = false, _testOverrides = null) {
    const reg = this.sessionRegistry, ch = this.channelOrchestrator;
    const tel = this.telemetrySubsystem, upd = this.updateStorageSubsystem;

    reg.hostFsmState = HOST_FSM_STATES.STOPPING;
    tel.flushUsageDiskCache();
    upd.triggerDetachedExitArchiveSync(conversationArchive, cleanPageDom, _testOverrides);

    ch.services.markStopping();
    this.running = false;
    this._compileCacheMaint?.cancel?.();
    this._compileCacheMaint = null;
    cancelEarlyCompileCacheFlush();
    upd.stopTimers();
    this._clearTimer('timer');
    this._clearTimer('_reloadTimer');
    this._clearTimer('_aiReloadTimer');
    this._resetLegacyWatchState();
    this._stopPortFileWatchers();
    ch.clearFlushTimer();
    reg.clearAllTimers();
    if (this.fsw) { try { this.fsw.close(); } catch {} this.fsw = null; }
    await this._detachAll(cleanPageDom);
    await tel.disposeAll();
    await ch.services.disposeAll();
    try { await ch.shutdownComposerDrafts?.(); } catch (err) { this.log?.(`[composer-drafts] shutdown flush failed: ${err?.message || err}`); }
    this._releaseOwnership();
    this.logger?.flush?.();
    reg.hostFsmState = HOST_FSM_STATES.IDLE;
  }

  async stopAllWallpaperRuntime() {
    const services = this.channelOrchestrator?.services;
    if (services) services._wallpaperStopped = true;
    await services?._wallpaperServicePromise?.catch?.(() => null);
    const wpSvc = services?._lazyWallpaperService;
    let weExe = trimNonEmpty(this._lastKnownWeExe);
    if (!weExe && typeof wpSvc?.weBridge?.detectEnvironment === 'function') {
      try {
        const envInfo = await wpSvc.weBridge.detectEnvironment(false);
        const found = trimNonEmpty(envInfo?.weExe);
        if (found) {
          weExe = found;
          this._lastKnownWeExe = weExe;
        }
      } catch {}
    }
    if (services) services._lazyWallpaperService = null;
    await wpSvc?.dispose?.().catch?.(() => {});
    await services?.stopWallpaperStudioServer?.();
    const cleanRes = await cleanupAllSceneWindows({ weExe }).catch(() => null);
    if (cleanRes?.weExe && !this._lastKnownWeExe) this._lastKnownWeExe = cleanRes.weExe;
  }
}
