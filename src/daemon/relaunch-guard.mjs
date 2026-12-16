// Obsidian Prism 快捷方式 CDP 参数退避同步与无端口重启弹窗守卫（Tier 1，独立组合类，无原型 Mixin）
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { discoverActivePort } from './constants.mjs';
import { isAutomatedTestRuntime } from './pid-lock.mjs';

export class RelaunchGuard {
  constructor({
    rootDir = '',
    overridePort = null,
    portFile = null,
    relaunchHooks = null,
    noPortRelaunchThresholdMs = 8000,
    shortcutCheckIntervalMs = 300000,
    shortcutBackoffIntervalMs = 45 * 60 * 1000,
    getCdp = () => null,
    isRunning = () => false,
    hasLoopTimer = () => false,
    log = () => {},
  } = {}) {
    this._rootDir = rootDir;
    this._overridePort = overridePort;
    this._portFile = portFile;
    this._relaunchHooks = relaunchHooks;
    this.noPortRelaunchThresholdMs = Math.max(50, Number(noPortRelaunchThresholdMs) || 8000);
    this.shortcutCheckIntervalMs = Math.max(1000, Number(shortcutCheckIntervalMs) || 300000);
    const backoffMs = Number(shortcutBackoffIntervalMs);
    this._shortcutBackoffIntervalMs = Math.max(
      this.shortcutCheckIntervalMs,
      Number.isFinite(backoffMs) && backoffMs > 0 ? backoffMs : 45 * 60 * 1000
    );
    this._getCdp = getCdp;
    this._isRunning = isRunning;
    this._hasLoopTimer = hasLoopTimer;
    this._log = log;

    this._shortcutAllClean = false;
    this._hasActiveCdpPort = false;
    this._noPortSinceMs = 0;
    this._promptInFlight = false;
    this._lastShortcutCheckAt = 0;
    this._lastObservedHostPid = 0;
    this._lastActiveCdpPort = null;
    this._shortcutSyncInFlight = false;
    this._shortcutForcePending = false;
    this._hostDetectCache = null;
    this._promptedWatcherPids = new Set();
    this._lastWatcherPromptAt = 0;
  }

  async detectHostCandidate({ maxAgeMs = 30000 } = {}) {
    const cdp = this._getCdp?.();
    const hasHook = typeof this._relaunchHooks?.detectHost === 'function';
    if (!hasHook && isAutomatedTestRuntime() && process.env.PRISM_ENABLE_HOST_DETECT_IN_TEST !== '1' && cdp?._isMock !== true) {
      return null;
    }
    const detectFn = hasHook
      ? this._relaunchHooks.detectHost
      : typeof cdp?.detectRunningAntigravityHost === 'function'
      ? () => cdp.detectRunningAntigravityHost(this._portFile ? { portFile: this._portFile } : undefined)
      : null;
    if (!detectFn) return null;
    const now = Date.now();
    if (!hasHook && this._hostDetectCache && now - this._hostDetectCache.at < maxAgeMs) {
      return this._hostDetectCache.host;
    }
    try {
      const host = await detectFn();
      this._hostDetectCache = { at: Date.now(), host: host || null };
      return host || null;
    } catch {
      return null;
    }
  }

  setRootDir(dir) {
    this._rootDir = dir;
  }

  isRelaunchGuardAllowed() {
    if (this._relaunchHooks) return true;
    if (isAutomatedTestRuntime()) return false;
    if (process.env.PRISM_NO_RELAUNCH_PROMPT === '1') return false;
    if (this._overridePort) return false;
    return true;
  }

  readDiskRawConfig() {
    try {
      const cfgPath = path.join(this._rootDir, 'config.json');
      if (!fs.existsSync(cfgPath)) return {};
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) || {};
    } catch {
      return {};
    }
  }

  resetShortcutBackoff(reason = '') {
    const hadBackoff = Boolean(this._shortcutAllClean);
    this._shortcutAllClean = false;
    if (reason && hadBackoff) {
      this._log(`[shortcut-guard] Reset shortcut backoff (${reason})`);
    }
  }

  maybeSyncShortcuts(force = false, opts = null) {
    if (!this.isRelaunchGuardAllowed()) return null;
    if (process.env.PRISM_DISABLE_SHORTCUT_SYNC === '1' && !this._relaunchHooks?.syncShortcuts) return null;
    if (this._shortcutSyncInFlight) {
      if (force) this._shortcutForcePending = true;
      return null;
    }
    const now = Date.now();
    const hasActivePort =
      opts && typeof opts.hasActivePort === 'boolean' ? opts.hasActivePort : Boolean(this._hasActiveCdpPort);
    const effectiveIntervalMs =
      this._shortcutAllClean && hasActivePort
        ? this._shortcutBackoffIntervalMs
        : this.shortcutCheckIntervalMs;
    if (!force && this._lastShortcutCheckAt > 0 && now - this._lastShortcutCheckAt < effectiveIntervalMs) {
      return null;
    }
    const onDone = (res) => {
      if (res && !res.error) {
        this._lastShortcutCheckAt = Date.now();
        const patchedLen = Array.isArray(res.patched) ? res.patched.length : 0;
        const skippedLen = Array.isArray(res.skipped) ? res.skipped.length : 0;
        const alreadyLen = Array.isArray(res.alreadySet) ? res.alreadySet.length : 0;
        const matched = Number(res.matched || 0);
        this._shortcutAllClean = patchedLen === 0 && skippedLen === 0 && (alreadyLen > 0 || matched === 0);
      } else {
        this._shortcutAllClean = false;
      }
      if (res && Array.isArray(res.patched) && res.patched.length > 0) {
        this._log(`[shortcut-guard] Ensured --remote-debugging-port=0 on ${res.patched.length} shortcut(s)`);
      }
      return res;
    };
    const onFinally = () => {
      this._shortcutSyncInFlight = false;
      if (this._shortcutForcePending && this._isRunning()) {
        this._shortcutForcePending = false;
        void this.maybeSyncShortcuts(true);
      }
    };
    const cdp = this._getCdp?.();
    try {
      if (typeof this._relaunchHooks?.syncShortcuts === 'function') {
        const res = this._relaunchHooks.syncShortcuts({ pluginDir: this._rootDir });
        if (res && typeof res.then === 'function') {
          this._shortcutSyncInFlight = true;
          return res.then(onDone).catch(() => null).finally(onFinally);
        }
        return onDone(res);
      }
      if (typeof cdp?.ensureAntigravityShortcutsCdpFlagAsync === 'function') {
        this._shortcutSyncInFlight = true;
        return cdp
          .ensureAntigravityShortcutsCdpFlagAsync({ pluginDir: this._rootDir })
          .then(onDone)
          .catch(() => null)
          .finally(onFinally);
      }
      if (typeof cdp?.ensureAntigravityShortcutsCdpFlag === 'function') {
        return onDone(cdp.ensureAntigravityShortcutsCdpFlag({ pluginDir: this._rootDir }));
      }
      return null;
    } catch {
      this._shortcutSyncInFlight = false;
      return null;
    }
  }

  _maybeDispatchWindowsWatcherRelaunchPrompt(host, now, cdp) {
    const hooks = this._relaunchHooks;
    const plat = hooks?.platform || process.platform;
    if (plat !== 'win32' || !host?.pid) return false;
    const hasTestHook = typeof hooks?.spawnWatcherPrompt === 'function' || typeof hooks?.watcherExePath === 'string';
    if (!hasTestHook && isAutomatedTestRuntime()) return false;
    const hostAgeMs = host.startMs > 0 ? Math.max(0, now - host.startMs) : now - this._noPortSinceMs;
    if (hostAgeMs < this.noPortRelaunchThresholdMs) return false;
    if (this._promptedWatcherPids.has(host.pid)) return false;
    if (this._lastWatcherPromptAt > 0 && now - this._lastWatcherPromptAt < 300000) return false;
    const extraDirs = Array.isArray(hooks?.stateExtraDirs) ? hooks.stateExtraDirs : [];
    if (typeof cdp?.hasRelaunchBeenPromptedForHost === 'function' && cdp.hasRelaunchBeenPromptedForHost(this._rootDir, host.pid, host.startMs, extraDirs)) {
      return false;
    }
    const localAppData = String(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')).trim();
    const watcherExe = typeof hooks?.watcherExePath === 'string' ? hooks.watcherExePath.trim() : path.join(localAppData, 'obsidian-prism', 'obsidian-prism-watcher.exe');
    if (!watcherExe) return false;
    if (typeof hooks?.spawnWatcherPrompt !== 'function') {
      try {
        const lst = fs.lstatSync(watcherExe);
        if (!lst || lst.isSymbolicLink() || !lst.isFile()) return false;
      } catch {
        return false;
      }
    }
    if (this._promptedWatcherPids.size >= 128) this._promptedWatcherPids.clear();
    this._promptedWatcherPids.add(host.pid);
    this._lastWatcherPromptAt = now;
    const watcherDir = path.dirname(watcherExe);
    const args = ['--once-relaunch-prompt', '--dir', watcherDir];
    if (this._rootDir) args.push('--plugin-dir', path.resolve(this._rootDir));
    try {
      const spawnFn = typeof hooks?.spawnWatcherPrompt === 'function' ? hooks.spawnWatcherPrompt : spawn;
      const child = spawnFn(watcherExe, args, { cwd: watcherDir, detached: true, stdio: 'ignore', windowsHide: true });
      child?.on?.('error', () => {});
      child?.unref?.();
      this._log(`[relaunch-guard] Dispatched on-demand watcher --once-relaunch-prompt for pid=${host.pid}`);
      return true;
    } catch {
      return false;
    }
  }

  async handleMissingCdpPort() {
    this._hasActiveCdpPort = false;
    this._shortcutAllClean = false;
    if (!this._isRunning() || !this._hasLoopTimer() || this._promptInFlight) return;
    if (!this.isRelaunchGuardAllowed()) return;

    const now = Date.now();
    if (this._noPortSinceMs <= 0) {
      this._noPortSinceMs = now;
    }
    this.maybeSyncShortcuts(false, { hasActivePort: false });

    if (now - this._noPortSinceMs < this.noPortRelaunchThresholdMs) {
      return;
    }

    const rawCfg = this.readDiskRawConfig();
    if (rawCfg.autoPromptCdpRelaunch === false) {
      return;
    }

    const cdp = this._getCdp?.();
    const host = await this.detectHostCandidate({ maxAgeMs: 30000 });
    if (!this._isRunning()) return;
    if (!host || !host.pid) {
      this._noPortSinceMs = Date.now();
      return;
    }

    if (host.hasDebugPortSwitch || host.hasDebugPipeSwitch) {
      return;
    }

    if (host.commandLineObservable === false) {
      if (host.pid !== this._lastObservedHostPid) {
        this._lastObservedHostPid = host.pid;
        this._log(`[relaunch-guard] Host pid=${host.pid} cdp-port-unobservable; skipping relaunch prompt`);
      }
      this._maybeDispatchWindowsWatcherRelaunchPrompt(host, now, cdp);
      return;
    }

    if (host.pid !== this._lastObservedHostPid) {
      this._lastObservedHostPid = host.pid;
      this._shortcutAllClean = false;
      this.maybeSyncShortcuts(true);
    }

    const hostAgeMs = host.startMs > 0 ? Math.max(0, Date.now() - host.startMs) : now - this._noPortSinceMs;
    if (hostAgeMs < this.noPortRelaunchThresholdMs) {
      return;
    }

    const extraDirs = Array.isArray(this._relaunchHooks?.stateExtraDirs) ? this._relaunchHooks.stateExtraDirs : [];
    const alreadyPrompted =
      typeof cdp?.hasRelaunchBeenPromptedForHost === 'function'
        ? cdp.hasRelaunchBeenPromptedForHost(this._rootDir, host.pid, host.startMs, extraDirs)
        : false;
    if (alreadyPrompted) {
      return;
    }

    this._promptInFlight = true;
    try {
      if (typeof cdp?.recordRelaunchPromptState === 'function') {
        cdp.recordRelaunchPromptState(this._rootDir, host.pid, host.startMs, 'prompted', extraDirs);
      }
      this._log(`[relaunch-guard] Host pid=${host.pid} running without CDP port; prompting user once`);
      const lang = rawCfg.language || rawCfg.lang || 'auto';
      const promptFn =
        typeof this._relaunchHooks?.promptUser === 'function'
          ? this._relaunchHooks.promptUser
          : typeof cdp?.promptUserForHostRelaunch === 'function'
          ? (o) => cdp.promptUserForHostRelaunch(o)
          : async () => false;
      const confirmed = await promptFn({ lang, host });
      if (!this._isRunning()) return;
      if (!confirmed) {
        if (typeof cdp?.recordRelaunchPromptState === 'function') {
          cdp.recordRelaunchPromptState(this._rootDir, host.pid, host.startMs, 'no', extraDirs);
        }
        this._log(`[relaunch-guard] User declined immediate relaunch for pid=${host.pid}; shortcuts ready for next launch`);
        return;
      }
      const portNow = discoverActivePort(this._overridePort, this._portFile);
      if (portNow) {
        this._noPortSinceMs = 0;
        return;
      }
      if (typeof cdp?.recordRelaunchPromptState === 'function') {
        cdp.recordRelaunchPromptState(this._rootDir, host.pid, host.startMs, 'yes', extraDirs);
      }
      const spawnFn =
        typeof this._relaunchHooks?.spawnRelaunch === 'function'
          ? this._relaunchHooks.spawnRelaunch
          : typeof cdp?.spawnDetachedHostRelaunchHelper === 'function'
          ? (t) => cdp.spawnDetachedHostRelaunchHelper(t)
          : () => ({ spawned: false });
      const spawnRes = await spawnFn({
        hostPid: host.pid,
        exePath: host.exePath || '',
        pluginDir: this._rootDir,
      });
      this._log(
        `[relaunch-guard] Triggered detached relaunch helper for pid=${host.pid} (spawned=${Boolean(spawnRes?.spawned)}, method=${spawnRes?.method || 'custom'})`
      );
    } finally {
      this._promptInFlight = false;
    }
  }
}
