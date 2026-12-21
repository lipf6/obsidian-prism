// Obsidian Prism 通道编排子系统（ChannelOrchestrator：唯一消费 CHANNEL_REGISTRY，封装 17 通道编译态、盘缓存、配置广播、自愈与后端服务）
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { clearCdpRequireCache } from '../platform/repo-sync.cjs';
import { writeFileAtomicSync } from './fs-atomic.mjs';
import {
  ConfigFingerprintTracker,
  computeConfigFingerprint,
  resetAllChannelCircuits,
} from './session-fsm.mjs';
import {
  CHANNEL_STATIC_SPECS,
  lookupRegistryChannel,
  readCdpTreeSig,
  resolveChannelTeardown,
  computeChannelHash,
  computeSpecCfgSig,
  buildSidebarCleanupExpression,
} from './channel-coordinator.mjs';
import { ChannelServiceManager } from './channel-services.mjs';
import { getDlcRootDir, verifyDlcPackage } from './dlc-manager-service.mjs';
import { ComposerDraftsStore, purgeComposerDraftsFileSync } from './composer-drafts-store.mjs';
import { SwarmSessionManager } from './swarm-session-manager.mjs';
import {
  ensureChannelBinding,
  removeChannelBinding,
  replaceEntryNewDocScript,
  cleanupChannelOnEntry,
  teardownAllEntryChannelScripts,
  healSingleChannelOnEntry,
  applyAllChannelsToEntry,
  runBroadcastConfigRefresh,
} from './channel-sync-engine.mjs';
import {
  readCdpFileSig,
  isGitSourceDir,
  isWritableCacheDir,
  resolveBundleCachePath,
  scheduleBundleCacheFlush,
  clearFlushTimer,
  getChannelCacheOpts,
  hasSafeV2SidebarClientFile,
  hasChannelAssetCached,
  isChannelEnabledForOrch,
} from './channel-bundle-cache.mjs';
import {
  deliverSettingsChannelToEntry,
  deliverHomeStudioChannelToEntry,
  syncChannelOnEntry,
  refreshCustomAssetsChannel,
} from './channel-entry-deliver.mjs';
import { verifyAndHealEntry, verifyAndHealEntryUnlocked } from './session-heal.mjs';

const require = createRequire(import.meta.url);
const { syncMascotFeatureOnPatch } = require('../config/schema.cjs');

export class ChannelOrchestrator {
  constructor(deps = {}) {
    this._deps = deps;
    this._rootDir = deps.rootDir || '';
    this._gitRepoDir = deps.gitRepoDir || null;
    this._bundleCachePathOpt = deps.bundleCachePath;

    this.injectExpr = '';
    this.codeHash = '';
    this._channelStore = new Map();
    for (const spec of CHANNEL_STATIC_SPECS) {
      this._channelStore.set(spec.id, { expr: '', hash: '', hashSrc: '' });
    }
    this._cdpFileSig = readCdpTreeSig(this._rootDir);
    this._bundleCacheFlushTimer = null;
    this._safeSidebarFileCache = null;
    this._clientFileExistsCache = new Map();

    this._configFingerprintTracker = new ConfigFingerprintTracker();
    this._configSeq = 0;
    this._broadcastRunning = false;
    this._broadcastPending = false;
    this._broadcastWaiters = [];
    this._configConvergenceDirty = false;

    this._fileCheckOverrides = new Map();
    this._enabledCheckOverrides = new Map();
    this._readCdpFileSigOverride = null;

    this.services = new ChannelServiceManager({
      rootDir: this._rootDir,
      getCdp: () => this.getCdp(),
      log: (m) => this.log(m),
      pickActiveSidebarHostEntry: () => this.sessionRegistry.pickActiveSidebarHostEntry(),
      omniExecHooks: deps.omniExecHooks || null,
      sidebarService: deps.sidebarService || null,
      thoughtService: deps.thoughtService || null,
      wallpaperService: deps.wallpaperService || null,
      suggesterService: deps.suggesterService || null,
      promptEnhancerService: deps.promptEnhancerService || null,
      onOmniServerStarted: (srv) => {
        const cdp = this.getCdp();
        if (typeof cdp?.buildOmniClientExpression === 'function') {
          const opts = this.getChannelCacheOpts(true);
          const expr = opts
            ? cdp.buildOmniClientExpression(srv.getServerInfo(), null, opts)
            : cdp.buildOmniClientExpression(srv.getServerInfo());
          this.setChannelExpr('omni', expr);
          if (opts && this.isRunning()) this.scheduleBundleCacheFlush();
        }
      },
      onSidebarServiceStarted: () => {
        const cdp = this.getCdp();
        if (typeof cdp?.buildSidebarStudioExpression === 'function') {
          this.setChannelExpr('sidebar', this.buildSidebarExprForCurrentClient());
        }
      },
    });

    this.swarmManager = new SwarmSessionManager({
      getCdp: () => this.getCdp(),
      isRunning: () => this.isRunning(),
      log: (m) => this.log(m),
      redact: (t) => this.redact(t),
      getBrowserSession: () => this.sessionRegistry.browserSession,
      getSessions: () => this.sessionRegistry.sessions,
      getManagedTimers: () => this.sessionRegistry._managedTimers,
      getChannelCacheOpts: (defer) => this.getChannelCacheOpts(defer),
      scheduleBundleCacheFlush: () => this.scheduleBundleCacheFlush(),
    });
  }

  get sessionRegistry() { return this._deps.sessionRegistry; }
  getCdp() { return this._deps.getCdp(); }
  isRunning() { return Boolean(this._deps.isRunning?.()); }
  log(m) { this._deps.log?.(m); }
  redact(t) { return this._deps.redact ? this._deps.redact(t) : String(t || ''); }
  onTelemetryDisabled() { this._deps.onTelemetryDisabled?.(); }
  onConfigRefreshed(cfg) { this._deps.onConfigRefreshed?.(cfg); }
  invokeRebuildBundle(opts) {
    if (typeof this._deps.invokeRebuildBundle === 'function') return this._deps.invokeRebuildBundle(opts);
    return this.rebuildBundle(opts);
  }

  setRootDir(dir) {
    this._rootDir = dir;
    this.services.setRootDir(dir);
    this._safeSidebarFileCache = null;
    this._clientFileExistsCache?.clear?.();
  }

  getRegisteredChannel(id) {
    return lookupRegistryChannel(this.getCdp(), id);
  }

  _getSlot(id) {
    let slot = this._channelStore.get(id);
    if (!slot) {
      slot = { expr: '', hash: '', hashSrc: '' };
      this._channelStore.set(id, slot);
    }
    return slot;
  }

  getChannelExpr(id) {
    if (id === 'swarmI18n') return this.swarmManager.swarmI18nExpr;
    return this._getSlot(id).expr;
  }

  setChannelExpr(id, expr) {
    const next = typeof expr === 'string' ? expr : expr === null || expr === undefined ? '' : expr;
    if (id === 'swarmI18n') {
      this.swarmManager.swarmI18nExpr = next;
    } else {
      const spec = this.getRegisteredChannel(id);
      const slot = this._getSlot(id);
      slot.expr = next;
      slot.hashSrc = '';
      slot.hash = typeof next === 'string' && next ? computeChannelHash(spec, next) : '';
    }
    return next;
  }

  getChannelHash(id) {
    if (id === 'swarmI18n') return this.swarmManager.swarmI18nCodeHash;
    return this._getSlot(id).hash;
  }

  setChannelHash(id, hash) {
    if (id === 'swarmI18n') {
      this.swarmManager.swarmI18nCodeHash = String(hash || '');
      return;
    }
    this._getSlot(id).hash = String(hash || '');
  }

  getChannelHashSource(id) {
    const slot = this._getSlot(id);
    return slot.hashSrc || slot.expr || '';
  }

  setChannelHashSource(id, src) {
    const slot = this._getSlot(id);
    const next = String(src || '');
    slot.hashSrc = next === slot.expr ? '' : next;
  }

  getChannelExprHash(specOrId, exprOverride = undefined) {
    const spec = typeof specOrId === 'string' ? this.getRegisteredChannel(specOrId) : specOrId;
    if (!spec) return '';
    const slot = this._getSlot(spec.id);
    const str = typeof exprOverride === 'string' ? exprOverride : typeof slot.expr === 'string' ? slot.expr : '';
    if (!str) return '';
    if (slot.hash && (str === slot.expr || str === slot.hashSrc)) return slot.hash;
    const hash = computeChannelHash(spec, str);
    if (str === slot.expr) {
      slot.hashSrc = '';
      slot.hash = hash;
    }
    return hash;
  }

  getChannelCfgSig(specOrId, cfgOverride = null, exprOverride = undefined) {
    const spec = typeof specOrId === 'string' ? this.getRegisteredChannel(specOrId) : specOrId;
    if (!spec) return '';
    const cdp = this.getCdp();
    const cfg = cfgOverride || (typeof cdp?.readConfig === 'function' ? cdp.readConfig() : {}) || {};
    if (spec.id === 'thought' && !this.isChannelEnabled(spec, cfg)) return '';
    const hash = spec.hashMode !== 'none' ? this.getChannelExprHash(spec, exprOverride) : '';
    return computeSpecCfgSig(spec, cfg, hash);
  }

  getChannelCleanupExpression(specOrId) {
    const id = typeof specOrId === 'string' ? specOrId : specOrId?.id || '';
    if (id === 'sidebar') return buildSidebarCleanupExpression(true);
    return resolveChannelTeardown(this.getCdp(), specOrId);
  }

  readCdpTreeSig() { return readCdpTreeSig(this._rootDir); }
  readCdpFileSig() { return readCdpFileSig(this); }
  isGitSourceDir(dirPath) { return isGitSourceDir(dirPath, this._gitRepoDir); }
  isWritableCacheDir(dirPath) { return isWritableCacheDir(dirPath); }
  resolveBundleCachePath() { return resolveBundleCachePath(this); }
  scheduleBundleCacheFlush() { return scheduleBundleCacheFlush(this); }
  clearFlushTimer() { return clearFlushTimer(this); }
  getChannelCacheOpts(deferCacheWrite = true) { return getChannelCacheOpts(this, deferCacheWrite); }
  hasSafeV2SidebarClientFile() { return hasSafeV2SidebarClientFile(this); }
  hasChannelFile(specOrId, opts = {}) { return hasChannelAssetCached(this, specOrId, opts); }
  isChannelEnabled(specOrId, cfgOverride = null) { return isChannelEnabledForOrch(this, specOrId, cfgOverride); }

  buildSidebarExprForCurrentClient(cacheOpts = undefined, cfgOverride = null) {
    const cdp = this.getCdp();
    if (typeof cdp?.buildSidebarStudioExpression !== 'function') return '';
    const meta = this.services.getSidebarServerMeta();
    if (!this.hasSafeV2SidebarClientFile()) {
      return cdp.buildSidebarStudioExpression(meta, '');
    }
    const opts = cacheOpts !== undefined ? cacheOpts : this.getChannelCacheOpts(true);
    const buildOpts = cfgOverride && typeof cfgOverride === 'object'
      ? { ...(opts && typeof opts === 'object' ? opts : {}), config: cfgOverride }
      : opts;
    const expr = buildOpts ? cdp.buildSidebarStudioExpression(meta, null, buildOpts) : cdp.buildSidebarStudioExpression(meta);
    if (cacheOpts === undefined && opts && this.isRunning()) this.scheduleBundleCacheFlush();
    return expr;
  }

  buildChannelExpr(specOrId, cfgOverride = null, cacheOpts = undefined, { allowSidebarWithoutReadConfig = false } = {}) {
    const spec = typeof specOrId === 'string' ? this.getRegisteredChannel(specOrId) : specOrId;
    if (!spec) return '';
    const id = spec.id;
    const cdp = this.getCdp();
    const hasReadConfig = typeof cdp?.readConfig === 'function';
    const cfg = cfgOverride || (hasReadConfig ? cdp.readConfig() : null);
    const buildFnName = spec.fields?.cdpBuildFn;
    const reg = this.getRegisteredChannel(id);
    const cdpBuildFn = buildFnName && typeof cdp?.[buildFnName] === 'function' ? cdp[buildFnName] : null;
    const buildFn = cdpBuildFn || (typeof reg?.build === 'function' ? reg.build : null);

    if (id === 'omni') {
      if (typeof cdp?.buildOmniClientExpression !== 'function' || !this.isChannelEnabled(spec, cfg)) {
        return this.setChannelExpr('omni', '');
      }
      const meta = this.services.omniServer && this.services.omniServer.running ? this.services.omniServer.getServerInfo() : null;
      const opts = cacheOpts !== undefined ? cacheOpts : this.getChannelCacheOpts(true);
      const expr = opts ? buildFn(meta, null, opts) : buildFn(meta);
      if (cacheOpts === undefined && opts && this.isRunning()) this.scheduleBundleCacheFlush();
      return this.setChannelExpr('omni', expr);
    }

    if (id === 'sidebar') {
      const shouldBuild =
        typeof cdp?.buildSidebarStudioExpression === 'function' &&
        ((allowSidebarWithoutReadConfig && !hasReadConfig) || this.isChannelEnabled(spec, cfg));
      return this.setChannelExpr('sidebar', shouldBuild ? this.buildSidebarExprForCurrentClient(cacheOpts, cfg) : '');
    }

    if (id === 'hostI18n') {
      if (typeof cdp?.buildHostI18nExpression !== 'function' || !this.isChannelEnabled(spec, cfg)) {
        return this.setChannelExpr('hostI18n', '');
      }
      const opts = cacheOpts !== undefined ? cacheOpts : this.getChannelCacheOpts(true);
      const expr = opts ? buildFn(cfg, null, opts) : buildFn(cfg);
      if (cacheOpts === undefined && opts && this.isRunning()) this.scheduleBundleCacheFlush();
      return this.setChannelExpr('hostI18n', expr);
    }

    if (id === 'themePack') {
      if (typeof cdpBuildFn !== 'function' || !this.isChannelEnabled(spec, cfg)) {
        return this.setChannelExpr(id, '');
      }
      const opts = cacheOpts !== undefined ? cacheOpts : this.getChannelCacheOpts(true);
      const themeId = String(cfg?.themeId || '');
      const dlcOpts = this._deps.dlcOpts && typeof this._deps.dlcOpts === 'object' ? this._deps.dlcOpts : {};
      const dlcDir = getDlcRootDir(dlcOpts);
      const { readVerifiedThemePackFiles } = createRequire(import.meta.url)('../channels/theme-pack-reader.cjs');
      const signedVerified = readVerifiedThemePackFiles(themeId, {
        ...dlcOpts,
        dlcDir,
        repoRoot: this._rootDir,
        ...(this._gitRepoDir ? { gitRepoDir: this._gitRepoDir } : {}),
      });
      let externalTheme = null;
      if (!signedVerified) {
        let verified;
        try {
          verified = verifyDlcPackage(themeId, { ...dlcOpts, dlcDir });
        } catch {
          return this.setChannelExpr(id, '');
        }
        if (!verified?.ok || verified.manifest?.kind !== 'theme' || verified.manifest?.id !== themeId) {
          return this.setChannelExpr(id, '');
        }
        externalTheme = {
          id: themeId,
          manifest: verified.manifest,
          installDir: verified.installDir,
        };
      }
      const buildOpts = {
        ...(opts || {}),
        ...dlcOpts,
        rootDir: this._rootDir,
        ...(this._gitRepoDir ? { gitRepoDir: this._gitRepoDir } : {}),
        dlcDir,
        verifiedThemePack: signedVerified,
        externalTheme,
      };
      const expr = cdpBuildFn(cfg, buildOpts);
      if (cacheOpts === undefined && opts && this.isRunning()) this.scheduleBundleCacheFlush();
      return this.setChannelExpr(id, expr);
    }

    if (typeof cdpBuildFn !== 'function') {
      return this.setChannelExpr(id, '');
    }
    const isAlwaysOnTrackable = Boolean(spec.tracksSkippedNonHost && !spec.fields?.cdpShouldFn);
    const needFileGuard = !isAlwaysOnTrackable && id !== 'thought';
    if ((!isAlwaysOnTrackable && !this.isChannelEnabled(spec, cfg)) || (needFileGuard && !this.hasChannelFile(spec))) {
      return this.setChannelExpr(id, '');
    }

    let opts = cacheOpts !== undefined ? cacheOpts : this.getChannelCacheOpts(true);
    if (id === 'wallpaper' && opts && typeof opts === 'object' && Object.prototype.hasOwnProperty.call(opts, 'initialWallpaperConfig')) {
      const { initialWallpaperConfig: _stripped, ...rest } = opts;
      opts = Object.keys(rest).length > 0 ? rest : undefined;
    }
    const expr = opts ? cdpBuildFn(cfg, opts) : cdpBuildFn(cfg);
    if (cacheOpts === undefined && opts && this.isRunning()) this.scheduleBundleCacheFlush();
    return this.setChannelExpr(id, expr);
  }

  ensureChannelExpr(specOrId, cfgOverride = null, cacheOpts = undefined) {
    const spec = typeof specOrId === 'string' ? this.getRegisteredChannel(specOrId) : specOrId;
    if (!spec) return '';
    const existing = this.getChannelExpr(spec.id);
    if (existing) return existing;
    return this.buildChannelExpr(spec, cfgOverride, cacheOpts);
  }

  ensureSettingsExpr(cacheOpts = undefined) {
    const existing = this.getChannelExpr('settings');
    if (existing) return existing;
    const cdp = this.getCdp();
    if (typeof cdp?.buildSettingsChannelExpression !== 'function') return '';
    const opts = cacheOpts !== undefined ? cacheOpts : this.getChannelCacheOpts(true);
    const expr = opts ? cdp.buildSettingsChannelExpression(null, opts) : cdp.buildSettingsChannelExpression();
    if (cacheOpts === undefined && opts && this.isRunning()) this.scheduleBundleCacheFlush();
    return this.setChannelExpr('settings', typeof expr === 'string' ? expr : '');
  }

  rebuildBundle({ forceReloadCdp = false, deferDiskCacheWrite = false, ch1Only = false } = {}) {
    this._clientFileExistsCache?.clear?.();
    const cdpPath = path.join(this._rootDir, 'cdp.js');
    const nextSig = this.readCdpFileSig();
    if (forceReloadCdp || !this.getCdp() || (nextSig && nextSig !== this._cdpFileSig)) {
      this.clearFlushTimer();
      try {
        clearCdpRequireCache(this._rootDir);
      } catch {}
      const freshCdp = require(cdpPath);
      this._deps.setCdp?.(freshCdp);
      this._cdpFileSig = nextSig;
      try {
        this._deps.onCdpReloaded?.(freshCdp);
      } catch {}
    }

    const cdp = this.getCdp();
    const hasReadConfig = typeof cdp?.readConfig === 'function';
    const cfg = hasReadConfig ? cdp.readConfig() : null;
    if (cfg && this._configFingerprintTracker) {
      this._configFingerprintTracker.recordApplied(cfg);
    }

    const bundleCachePath = this.resolveBundleCachePath();
    const canBatchFlush = Boolean(bundleCachePath && typeof cdp?.flushPendingBundleCache === 'function');
    const useDeferWrite = Boolean(deferDiskCacheWrite || canBatchFlush);
    const cacheOpts = bundleCachePath
      ? useDeferWrite
        ? { cachePath: bundleCachePath, deferCacheWrite: true }
        : { cachePath: bundleCachePath }
      : null;

    // One synchronous source snapshot per rebuild. Never carry it across a flush or a failed build.
    const batchStats = cacheOpts && typeof cdp.beginStatEpoch === 'function' && typeof cdp.endStatEpoch === 'function';
    if (batchStats) cdp.beginStatEpoch();
    try {
      this.injectExpr = cacheOpts ? cdp.buildInjectExpression(cfg || undefined, cacheOpts) : cdp.buildInjectExpression(cfg || undefined);
      const m = typeof this.injectExpr === 'string' ? this.injectExpr.match(/"codeHash":"([^"]+)"/) : null;
      this.codeHash = m ? m[1] : '';

      // 表驱动统一预编译全部 precompileOnBoot 通道；ch1Only 首屏快启模式延后至 Tier 1 Ch1 上屏后再按需编译
      for (const spec of CHANNEL_STATIC_SPECS) {
        if (ch1Only || !spec.precompileOnBoot) {
          if (spec.id === 'swarmI18n') this.swarmManager.resetCompiledCache();
          else this.setChannelExpr(spec.id, '');
          continue;
        }
        this.buildChannelExpr(spec, cfg, cacheOpts, { allowSidebarWithoutReadConfig: true });
      }
    } finally {
      if (batchStats) cdp.endStatEpoch();
    }

    if (bundleCachePath) {
      if (deferDiskCacheWrite) {
        this.scheduleBundleCacheFlush();
      } else if (canBatchFlush) {
        try {
          cdp.flushPendingBundleCache();
        } catch {}
      }
    }
    return this.injectExpr;
  }

  resolveWatchedConfigPath() {
    const cdp = this.getCdp();
    return typeof cdp?.CONFIG_PATH === 'string' && cdp.CONFIG_PATH
      ? path.resolve(cdp.CONFIG_PATH)
      : path.join(this._rootDir, 'config.json');
  }

  syncConfigFingerprintFromDisk(configPath = null) {
    const targetPath = configPath || this.resolveWatchedConfigPath();
    try {
      if (fs.existsSync(targetPath)) {
        const raw = fs.readFileSync(targetPath, 'utf8');
        if (raw && raw.trim()) return this._configFingerprintTracker.recordApplied(raw) || '';
      }
    } catch {}
    try {
      const cfg = this.getCdp()?.readConfig?.();
      if (cfg && typeof cfg === 'object') return this._configFingerprintTracker.recordApplied(cfg) || '';
    } catch {}
    return '';
  }

  isWatchedConfigUnchangedPeek(configPath = null) {
    const targetPath = configPath || this.resolveWatchedConfigPath();
    try {
      const raw = fs.readFileSync(targetPath, 'utf8');
      if (!raw || !raw.trim()) return false;
      const hash = computeConfigFingerprint(raw);
      const last = this._configFingerprintTracker.getLastHash() || '';
      return Boolean(hash && last && hash === last);
    } catch {
      return false;
    }
  }

  async handleWatchedConfigChange(configPath = null) {
    const targetPath = configPath || this.resolveWatchedConfigPath();
    let raw = '';
    try {
      raw = fs.readFileSync(targetPath, 'utf8');
    } catch {
      return { applied: false, reason: 'read-failed' };
    }
    const res = this._configFingerprintTracker.checkExternalChange(raw);
    if (!res.changed) return { applied: false, reason: 'fingerprint-unchanged', hash: res.hash };
    this.getCdp()?.invalidateConfigCache?.();
    this._configSeq += 1;
    for (const entry of this.sessionRegistry.sessions.values()) {
      resetAllChannelCircuits(entry);
    }
    await (typeof this._deps.invokeBroadcastConfigRefresh === 'function'
      ? this._deps.invokeBroadcastConfigRefresh()
      : this.broadcastConfigRefresh());
    return { applied: true, hash: res.hash, configSeq: this._configSeq };
  }

  updateConfigBatchWithResult(entriesObj) {
    const cdp = this.getCdp();
    if (!entriesObj || typeof entriesObj !== 'object' || Array.isArray(entriesObj)) {
      return { ok: false, config: cdp?.readConfig?.() || null, error: 'invalid_config' };
    }
    const validPatch = {};
    let count = 0;
    for (const [k, v] of Object.entries(entriesObj)) {
      if (cdp.validateConfigEntry(k, v)) {
        validPatch[k] = v;
        count += 1;
      }
    }
    const current = cdp.readConfig();
    if (count === 0) return { ok: false, config: current, error: 'empty_config_patch' };
    if (Object.prototype.hasOwnProperty.call(validPatch, 'compatSeeded') && validPatch.compatSeeded === true && current?.compatSeeded !== false) {
      return { ok: true, config: current, seedSkipped: true };
    }
    const cfgPath = path.join(this._rootDir, 'config.json');
    const expandedPatch = typeof cdp.reconcileConfigAliases === 'function' ? cdp.reconcileConfigAliases(validPatch) : validPatch;
    const next = syncMascotFeatureOnPatch(current, expandedPatch, { ...current, ...expandedPatch });
    try {
      this._configFingerprintTracker.recordSelfWrite(next);
      writeFileAtomicSync(cfgPath, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
      cdp?.invalidateConfigCache?.();
      if (Object.hasOwn(validPatch, 'borealisHomePreset')) {
        this.services.mirrorBorealisPreset(next.borealisHomePreset);
      }
      if (Object.prototype.hasOwnProperty.call(expandedPatch, 'autoArchiveOnExit')) {
        this._deps.onAutoArchiveSettingChanged?.();
      }
      this._configSeq += 1;
      for (const entry of this.sessionRegistry.sessions.values()) {
        resetAllChannelCircuits(entry);
      }
      if (expandedPatch.composerDrafts === 'off' || ((current?.composerDrafts === 'on' || current?.composerDrafts === true) && next?.composerDrafts !== 'on' && next?.composerDrafts !== true)) {
        try { this.releaseComposerDraftsOnOff({ purge: true }); } catch {}
      } else if (this.services && !this.services._disposing && (next?.composerDrafts === 'on' || next?.composerDrafts === true)) {
        this.services._composerDraftsStopped = false;
      }
      return { ok: true, config: next };
    } catch {
      return { ok: false, config: current, error: 'config_write_failed' };
    }
  }

  updateConfigBatch(entriesObj) {
    return this.updateConfigBatchWithResult(entriesObj).ok;
  }

  updateConfigSetting(key, value) {
    return this.updateConfigBatch({ [key]: value });
  }

  deliverSettingsChannelToEntry(entry, executionContextId = null) { return deliverSettingsChannelToEntry(this, entry, executionContextId); }
  deliverHomeStudioChannelToEntry(entry, executionContextId = null) { return deliverHomeStudioChannelToEntry(this, entry, executionContextId); }
  ensureBinding(entry, channelId, timeoutMs = 2600, force = false) { return ensureChannelBinding(this, entry, channelId, timeoutMs, force); }
  removeBinding(entry, channelId, timeoutMs = 2000) { return removeChannelBinding(this, entry, channelId, timeoutMs); }
  replaceEntryNewDocScript(entry, prop, source) { return replaceEntryNewDocScript(entry, prop, source); }
  cleanupChannelOnEntry(entry, spec, opts) { return cleanupChannelOnEntry(this, entry, spec, opts); }
  healSingleChannelOnEntry(entry, spec, cfg, probe, opts) { return healSingleChannelOnEntry(this, entry, spec, cfg, probe, opts); }
  syncChannelOnEntry(id, entry, cfgOverride = null, opts = {}) { return syncChannelOnEntry(this, id, entry, cfgOverride, opts); }
  teardownAllEntryChannelScripts(entry, session, opts) { return teardownAllEntryChannelScripts(this, entry, session, opts); }
  applyToEntry(entry) { return applyAllChannelsToEntry(this, entry); }
  broadcastConfigRefresh() { return runBroadcastConfigRefresh(this); }
  verifyAndHealEntry(entry, force = false) { return verifyAndHealEntry(this, entry, force); }
  verifyAndHealEntryUnlocked(entry, force = false) { return verifyAndHealEntryUnlocked(this, entry, force); }

  ensureOmniServer() { return typeof this._deps.ensureOmniServer === 'function' ? this._deps.ensureOmniServer() : this.services.ensureOmniServer(); }
  ensureSidebarService() { return typeof this._deps.ensureSidebarService === 'function' ? this._deps.ensureSidebarService() : this.services.ensureSidebarService(); }
  ensureThoughtService() { return this.services.ensureThoughtService(); }
  ensureWallpaperService() { return this.services.ensureWallpaperService(); }
  ensureSuggesterService() { return this.services.ensureSuggesterService(); }
  ensurePromptEnhancerService() { return this.services.ensurePromptEnhancerService(); }
  ensureCodexMediaService() { return this.services.ensureCodexMediaService(); }
  ensureComposerDraftsStore() {
    if (this.services?._disposing || this.services?._composerDraftsStopped) return null;
    if (this._deps && this._deps.composerDraftsStore) {
      return this._deps.composerDraftsStore;
    }
    const cfg = this.getCdp()?.readConfig?.();
    if (cfg && cfg.composerDrafts !== 'on' && cfg.composerDrafts !== true) {
      return null;
    }
    if (!this._composerDraftsStore) this._composerDraftsStore = new ComposerDraftsStore();
    return this._composerDraftsStore;
  }
  getComposerDraftsStore() { return this.ensureComposerDraftsStore(); }
  async shutdownComposerDrafts() {
    const store = this._deps?.composerDraftsStore || this._composerDraftsStore;
    if (store) await (store.shutdown?.() ?? store.flush?.());
    if (this._composerDraftsPurgePromise) await this._composerDraftsPurgePromise.catch(() => {});
  }
  releaseComposerDraftsOnOff({ purge = false } = {}) {
    if (this.services) this.services._composerDraftsStopped = true;
    const store = this._deps?.composerDraftsStore || this._composerDraftsStore;
    this._composerDraftsStore = null;
    try { this.setChannelExpr('composerDrafts', ''); } catch {}
    try { this.getCdp()?.clearComposerDraftsMemCache?.(); } catch {}
    if (!purge) { store?.dispose?.({ flush: false }); return Promise.resolve({ ok: true, deleted: false }); }
    const p = store?.disableAndPurgeAsync ? store.disableAndPurgeAsync() : Promise.resolve(purgeComposerDraftsFileSync());
    const tracked = p.catch(() => ({ ok: false })).finally(() => { if (this._composerDraftsPurgePromise === tracked) this._composerDraftsPurgePromise = null; });
    this._composerDraftsPurgePromise = tracked;
    return tracked;
  }

  refreshCustomAssetsChannel(opts = {}) { return refreshCustomAssetsChannel(this, opts); }
}
