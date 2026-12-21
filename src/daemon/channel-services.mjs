// Obsidian Prism 通道专属本地后端服务懒启停管理器（Omni / Sidebar / Thought / Wallpaper / Suggester，无原型 Mixin）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { OmniServer } from '../../vendor/omni-viewer/omni-server.mjs';
import { PKG_VERSION, SIDEBAR_BINDING } from './constants.mjs';
import { detectActiveThemeFromConfig } from './wallpaper-theme-rpc.mjs';
import registry from '../channels/registry.cjs';
import { getSharedLlmProfilesService, refreshLegacyLlmState } from './prism-dock-actions.mjs';
import { startPrismMasterSignal } from './theme-interop.mjs';
import { isAutomatedTestRuntime } from './pid-lock.mjs';

async function disposeService(service) {
  const dispose = service?.dispose || service?.close || service?.stop;
  try { await dispose?.call(service); } catch {}
}

export class ChannelServiceManager {
  constructor({
    rootDir = '',
    getCdp = () => null,
    log = () => {},
    pickActiveSidebarHostEntry = () => null,
    onOmniServerStarted = null,
    onSidebarServiceStarted = null,
    omniExecHooks = null,
    sidebarService = null,
    thoughtService = null,
    wallpaperService = null,
    wallpaperStudioServer = null,
    suggesterService = null,
    promptEnhancerService = null,
    sidecarDataDir = '',
    dlcDir = '',
  } = {}) {
    this._rootDir = rootDir;
    this._sidecarDataDir = typeof sidecarDataDir === 'string' && sidecarDataDir.trim() ? path.resolve(sidecarDataDir.trim()) : '';
    this._dlcDir = typeof dlcDir === 'string' && dlcDir.trim() ? path.resolve(dlcDir.trim()) : '';
    this._getCdp = getCdp;
    this._log = log;
    this._pickActiveSidebarHostEntry = pickActiveSidebarHostEntry;
    this._onOmniServerStarted = onOmniServerStarted;
    this._onSidebarServiceStarted = onSidebarServiceStarted;
    this._omniExecHooks = omniExecHooks;

    this.omniServer = null;
    this._omniServerPromise = null;
    this.sidebarService = sidebarService;
    this._sidebarServicePromise = null;
    this._sidebarStopped = false;
    this._lazyThoughtService = thoughtService;
    this._thoughtServicePromise = null;
    this._thoughtStopped = false;
    this._suggesterTranslator = null;
    this._lazyWallpaperService = wallpaperService;
    this._wallpaperServicePromise = null;
    this._wallpaperStopped = false;
    this.wallpaperStudioServer = wallpaperStudioServer;
    this._lazySuggesterService = suggesterService;
    this._suggesterServicePromise = null;
    this._suggesterStopped = false;
    this._llmProfilesService = null;
    this._lazyPromptEnhancerService = promptEnhancerService;
    this._promptEnhancerServicePromise = null;
    this._promptEnhancerStopped = false;
    this._composerDraftsStopped = false;
    this._lazyCodexMediaService = null;
    this._codexMediaServicePromise = null;
    this._codexMediaStopped = false;
    this._disposing = false;
    this._themeMasterSignal = null;
  }

  setRootDir(dir) {
    this._rootDir = dir;
    this.wallpaperStudioServer?.setRootDir?.(dir);
  }

  attachWallpaperStudioServer(server) {
    this.wallpaperStudioServer = server || null;
  }

  async startWallpaperStudioServer() {
    if (this._wallpaperStopped || !this.wallpaperStudioServer) {
      return { started: false, port: 0 };
    }
    return this.wallpaperStudioServer.start();
  }

  async stopWallpaperStudioServer() {
    if (!this.wallpaperStudioServer) return;
    await this.wallpaperStudioServer.stop?.().catch?.(() => {});
  }

  markStarted() {
    this._disposing = false;
    this._sidebarStopped = false;
    this._thoughtStopped = false;
    this._wallpaperStopped = false;
    this._suggesterStopped = false;
    this._promptEnhancerStopped = false;
    this._composerDraftsStopped = false;
    this._codexMediaStopped = false;
    if (this._rootDir) {
      try { refreshLegacyLlmState({ channelServices: this }, this._rootDir); } catch {}
    }
    if (!isAutomatedTestRuntime()) {
      this._themeMasterSignal ||= startPrismMasterSignal(() => this._getCdp?.()?.readConfig?.()?.themeId);
    }
  }

  markStopping() {
    this._disposing = true;
    this._sidebarStopped = true;
    this._thoughtStopped = true;
    this._wallpaperStopped = true;
    this._suggesterStopped = true;
    this._promptEnhancerStopped = true;
    this._composerDraftsStopped = true;
    this._codexMediaStopped = true;
    this._themeMasterSignal?.stop();
    this._themeMasterSignal = null;
  }

  getSidebarServerMeta() {
    const cdp = this._getCdp?.();
    return {
      binding: SIDEBAR_BINDING,
      version: cdp?.PLUGIN_VERSION || PKG_VERSION,
      schemaVersion: 2,
      serviceReady:
        !this._sidebarStopped &&
        typeof this.sidebarService?.handleRpc === 'function' &&
        !this.sidebarService.getBootDiagnostic?.(),
    };
  }

  async loadTranslator() {
    const { ThoughtTranslatorService } = await import('../../vendor/thought-translator/translator-service.mjs');
    return ThoughtTranslatorService;
  }

  async ensureThoughtService() {
    if (this._disposing) return null;
    if (this._lazyThoughtService) return this._lazyThoughtService;
    if (this._thoughtServicePromise) return this._thoughtServicePromise;
    this._thoughtServicePromise = (async () => {
      const ThoughtTranslatorService = await this.loadTranslator();
      if (this._disposing) return null;
      this._lazyThoughtService = new ThoughtTranslatorService({
        getLanguage: () => this._getCdp?.()?.readConfig?.()?.language || '',
        allowInsecureHttp: false,
        allowPrivateIp: false,
      });
      return this._lazyThoughtService;
    })();
    try {
      return await this._thoughtServicePromise;
    } finally {
      this._thoughtServicePromise = null;
    }
  }

  async stopThoughtService() {
    this._thoughtStopped = true;
    await this._thoughtServicePromise?.catch(() => null);
    const service = this._lazyThoughtService;
    this._lazyThoughtService = null;
    await disposeService(service);
  }

  reloadLlmConfig() {
    if (this._lazyThoughtService) this._lazyThoughtService._config = null;
    if (this._suggesterTranslator) this._suggesterTranslator._config = null;
    if (this._lazySuggesterService) this._lazySuggesterService._configCache = null;
    this._lazyPromptEnhancerService?.reloadConfig?.();
  }

  async resolveSuggesterTranslator() {
    if (this._suggesterStopped) return null;
    if (!this._thoughtStopped) return this.ensureThoughtService();
    if (this._suggesterTranslator) return this._suggesterTranslator;
    const ThoughtTranslatorService = await this.loadTranslator();
    if (this._suggesterStopped) return null;
    if (!this._thoughtStopped) return this.ensureThoughtService();
    return (this._suggesterTranslator ||= new ThoughtTranslatorService({ allowInsecureHttp: false, allowPrivateIp: false }));
  }

  async stopWallpaperService() {
    this._wallpaperStopped = true;
    this._wallpaperDlcPauseOwner = null;
    await this._wallpaperServicePromise?.catch(() => null);
    const wpSvc = this._lazyWallpaperService;
    let weExe = '';
    try {
      const environment = await wpSvc?.weBridge?.detectEnvironment?.(false);
      weExe = typeof environment?.weExe === 'string' ? environment.weExe : '';
    } catch {}
    this._lazyWallpaperService = null;
    await disposeService(wpSvc);
    await this.stopWallpaperStudioServer();
    try {
      const { cleanupAllSceneWindows } = await import('./wallpaper-scene-ledger.mjs');
      await cleanupAllSceneWindows({
        ...(this._sidecarDataDir ? { sidecarDataDir: this._sidecarDataDir } : {}),
        ...(weExe ? { weExe } : {}),
      }).catch(() => {});
    } catch {}
  }

  mirrorBorealisPreset(preset) {
    return this._themeMasterSignal?.writePreset(preset);
  }

  syncOptionalServices(cfg) {
    this._themeMasterSignal?.refresh(cfg?.themeId);
    const aiEnabled = registry.shouldEnableSuggester(cfg);
    this._thoughtStopped = !aiEnabled || cfg.thoughtTranslate === 'off' || cfg.thoughtTranslate === false;
    this._suggesterStopped = !aiEnabled;
    const peEnabled =
      typeof registry.shouldEnablePromptEnhancer === 'function'
        ? Boolean(registry.shouldEnablePromptEnhancer(cfg))
        : Boolean(aiEnabled && (cfg?.promptEnhancer === 'on' || cfg?.promptEnhancer === true));
    this._promptEnhancerStopped = !peEnabled;
    this._composerDraftsStopped = !(cfg?.composerDrafts === 'on' || cfg?.composerDrafts === true);
    this._codexMediaStopped = cfg?.codexFlow === 'off' || cfg?.codexFlow === false;
    this._sidebarStopped = cfg.sidebarStudio !== 'on';
    const hiddenTabs = Array.isArray(cfg?.hiddenDockTabs)
      ? cfg.hiddenDockTabs.map((s) => String(s || '').trim())
      : String(cfg?.hiddenDockTabs || '').split(',').map((s) => s.trim());
    const wallpaperDisabled = cfg?.features?.wallpaper === false || hiddenTabs.includes('wallpaper');
    const wasWallpaperStopped = this._wallpaperStopped;
    this._wallpaperStopped = wallpaperDisabled;
    const shouldStartWallpaper =
      !wallpaperDisabled &&
      wasWallpaperStopped &&
      !this._disposing &&
      !this._wallpaperDlcPauseOwner &&
      Boolean(this.wallpaperStudioServer);
    const oldTransport = !this._thoughtStopped ? this._suggesterTranslator : null;
    if (oldTransport) this._suggesterTranslator = null;
    return Promise.all([
      oldTransport && disposeService(oldTransport),
      this._thoughtStopped && this.stopThoughtService(),
      this._suggesterStopped && this.stopSuggesterService(),
      this._promptEnhancerStopped && this.stopPromptEnhancerService(),
      this._codexMediaStopped && this.stopCodexMediaService(),
      this._sidebarStopped && this.stopSidebarService(),
      wallpaperDisabled && this.stopWallpaperService(),
      shouldStartWallpaper && this.startWallpaperStudioServer(),
    ]);
  }

  async ensureWallpaperService() {
    if (this._wallpaperStopped) return null;
    if (this._lazyWallpaperService) return this._lazyWallpaperService;
    if (this._wallpaperServicePromise) return this._wallpaperServicePromise;
    this._wallpaperServicePromise = (async () => {
      const svcPath = path.join(this._rootDir, 'vendor', 'wallpaper', 'wallpaper-service.mjs');
      if (!fs.existsSync(svcPath)) return null;
      const mod = await import(pathToFileURL(svcPath).href);
      const factory = mod?.createWallpaperService || mod?.default;
      if (this._wallpaperStopped || typeof factory !== 'function') return null;
      const sidecarDataDir = this._sidecarDataDir || path.join(os.homedir(), '.gemini', 'antigravity', 'sidecar_data', 'obsidian-prism');
      const dlcDir = this._dlcDir || path.join(sidecarDataDir, 'dlc');
      const svc = factory({
        logger: (m) => this._log(m),
        rootDir: this._rootDir,
        pluginDir: this._rootDir,
        sidecarDataDir,
        baseDir: sidecarDataDir,
        dlcDir,
        ...(this._rootDir ? { legacyDlcDir: path.join(this._rootDir, 'dlc') } : {}),
        getActiveTheme: () => detectActiveThemeFromConfig(this._getCdp?.()),
      });
      if (this._wallpaperStopped) {
        try {
          if (typeof svc?.dispose === 'function') await svc.dispose();
        } catch {}
        return null;
      }
      this._lazyWallpaperService = svc;
      return svc;
    })();
    try {
      return await this._wallpaperServicePromise;
    } finally {
      this._wallpaperServicePromise = null;
    }
  }

  resolveSharedLlmProfilesService() {
    if (this._llmProfilesService) return this._llmProfilesService;
    if (!this._rootDir) return null;
    this._llmProfilesService = getSharedLlmProfilesService({ channelServices: this }, this._rootDir);
    return this._llmProfilesService;
  }

  async ensureSuggesterService() {
    if (this._suggesterStopped) return null;
    if (this._lazySuggesterService) return this._lazySuggesterService;
    if (this._suggesterServicePromise) return this._suggesterServicePromise;
    this._suggesterServicePromise = (async () => {
      const svcPath = path.join(this._rootDir, 'vendor', 'prompt-suggester', 'suggester-service.mjs');
      if (!fs.existsSync(svcPath)) return null;
      const mod = await import(pathToFileURL(svcPath).href);
      const factory = mod?.createPromptSuggesterService || mod?.default;
      if (this._suggesterStopped || typeof factory !== 'function') return null;
      const sharedLlm = this.resolveSharedLlmProfilesService();
      const svc = factory({
        getTranslatorService: () => this.resolveSuggesterTranslator(),
        ...(sharedLlm ? { llmProfilesService: sharedLlm } : {}),
      });
      if (this._suggesterStopped) {
        try {
          if (typeof svc?.dispose === 'function') await svc.dispose();
        } catch {}
        return null;
      }
      this._lazySuggesterService = svc;
      return svc;
    })();
    try {
      return await this._suggesterServicePromise;
    } finally {
      this._suggesterServicePromise = null;
    }
  }

  async ensureSidebarService() {
    if (this._sidebarStopped) return null;
    if (this.sidebarService) return this.sidebarService;
    if (this._sidebarServicePromise) return this._sidebarServicePromise;
    this._sidebarServicePromise = (async () => {
      const svcPath = path.join(this._rootDir, 'vendor', 'sidebar-studio', 'sidebar-service.mjs');
      if (!fs.existsSync(svcPath)) return null;
      const mod = await import(pathToFileURL(svcPath).href);
      const Ctor = mod?.SidebarStudioService || mod?.default;
      if (this._sidebarStopped || typeof Ctor !== 'function') return null;

      let hostAdapter = null;
      const adapterPath = path.join(this._rootDir, 'vendor', 'sidebar-studio', 'live-host-adapter.mjs');
      if (fs.existsSync(adapterPath)) {
        try {
          const adapterMod = await import(pathToFileURL(adapterPath).href);
          if (typeof adapterMod?.createLiveHostAdapter === 'function') {
            hostAdapter = adapterMod.createLiveHostAdapter({
              logger: (m) => this._log(m),
              evaluateInHost: async (expr, timeoutMs = 4500) => {
                const entry = this._pickActiveSidebarHostEntry();
                if (!entry || entry.session.closed) return { ok: false, error: 'no-verified-host-window' };
                return entry.session.evaluate(expr, true, timeoutMs);
              },
            });
          }
        } catch {}
      }

      if (this._sidebarStopped) return null;
      const svc = new Ctor({
        logger: (m) => this._log(m),
        hostAdapter,
        getLanguage: () => this._getCdp?.()?.readConfig?.()?.language || '',
      });
      this.sidebarService = svc;
      this._onSidebarServiceStarted?.(svc);
      return svc;
    })();
    try {
      return await this._sidebarServicePromise;
    } finally {
      this._sidebarServicePromise = null;
    }
  }

  async stopSidebarService() {
    this._sidebarStopped = true;
    await this._sidebarServicePromise?.catch(() => null);
    const service = this.sidebarService;
    this.sidebarService = null;
    await disposeService(service);
  }

  async ensureOmniServer() {
    if (this.omniServer && this.omniServer.running) return this.omniServer;
    if (this._omniServerPromise) return this._omniServerPromise;
    this._omniServerPromise = (async () => {
      const srv = new OmniServer({ rootDir: this._rootDir, execHooks: this._omniExecHooks });
      await srv.start();
      this.omniServer = srv;
      this._onOmniServerStarted?.(srv);
      return srv;
    })();
    try {
      return await this._omniServerPromise;
    } finally {
      this._omniServerPromise = null;
    }
  }

  async stopOmniServer() {
    if (!this.omniServer) return;
    const oldSrv = this.omniServer;
    this.omniServer = null;
    this._omniServerPromise = null;
    await oldSrv.stop?.().catch?.(() => {});
  }

  async ensurePromptEnhancerService() {
    if (this._promptEnhancerStopped || this._disposing) return null;
    if (this._lazyPromptEnhancerService) return this._lazyPromptEnhancerService;
    if (this._promptEnhancerServicePromise) return this._promptEnhancerServicePromise;
    this._promptEnhancerServicePromise = (async () => {
      const svcPath = this._rootDir
        ? path.join(this._rootDir, 'vendor', 'prompt-enhancer', 'enhancer-service.mjs')
        : '';
      const mod = svcPath && fs.existsSync(svcPath)
        ? await import(pathToFileURL(svcPath).href)
        : await import('../../vendor/prompt-enhancer/enhancer-service.mjs');
      const factory = mod?.createPromptEnhancerService || mod?.default;
      if (this._promptEnhancerStopped || this._disposing || typeof factory !== 'function') return null;
      const svc = factory({
        getEnabled: () => {
          const cfg = this._getCdp?.()?.readConfig?.();
          if (!cfg) return !this._promptEnhancerStopped;
          const hidden = Array.isArray(cfg.hiddenDockTabs)
            ? cfg.hiddenDockTabs
            : String(cfg.hiddenDockTabs || '').split(',').map((s) => s.trim());
          return (
            !this._promptEnhancerStopped &&
            (cfg.promptEnhancer === 'on' || cfg.promptEnhancer === true) &&
            cfg.features?.ai !== false &&
            !hidden.includes('ai')
          );
        },
        logger: (m) => this._log(m),
      });
      if (this._promptEnhancerStopped || this._disposing) {
        await disposeService(svc);
        return null;
      }
      this._lazyPromptEnhancerService = svc;
      return svc;
    })();
    try {
      return await this._promptEnhancerServicePromise;
    } finally {
      this._promptEnhancerServicePromise = null;
    }
  }

  async stopPromptEnhancerService() {
    this._promptEnhancerStopped = true;
    await this._promptEnhancerServicePromise?.catch(() => null);
    const service = this._lazyPromptEnhancerService;
    this._lazyPromptEnhancerService = null;
    await disposeService(service);
  }

  async stopSuggesterService() {
    this._suggesterStopped = true;
    await this._suggesterServicePromise?.catch(() => null);
    const service = this._lazySuggesterService;
    const translator = this._suggesterTranslator;
    this._lazySuggesterService = null;
    this._suggesterTranslator = null;
    await disposeService(service);
    await disposeService(translator);
  }

  async ensureCodexMediaService() {
    if (this._codexMediaStopped || this._disposing) return null;
    if (this._lazyCodexMediaService) return this._lazyCodexMediaService;
    if (this._codexMediaServicePromise) return this._codexMediaServicePromise;
    this._codexMediaServicePromise = (async () => {
      const { CodexMediaService } = await import('./codex-media-service.mjs');
      if (this._codexMediaStopped || this._disposing) return null;
      const svc = new CodexMediaService({ logger: (m) => this._log(m) });
      this._lazyCodexMediaService = svc;
      return svc;
    })();
    try {
      return await this._codexMediaServicePromise;
    } finally {
      this._codexMediaServicePromise = null;
    }
  }

  async stopCodexMediaService() {
    this._codexMediaStopped = true;
    await this._codexMediaServicePromise?.catch(() => null);
    const service = this._lazyCodexMediaService;
    this._lazyCodexMediaService = null;
    await disposeService(service);
  }

  async disposeAll() {
    this.markStopping();
    await this.stopThoughtService();
    await this.stopOmniServer();
    await this.stopCodexMediaService();
    await this.stopWallpaperStudioServer();
    await this.stopSidebarService();
    await this._wallpaperServicePromise?.catch(() => null);
    if (this._lazyWallpaperService) {
      const wp = this._lazyWallpaperService;
      this._lazyWallpaperService = null;
      try {
        if (typeof wp.dispose === 'function') await wp.dispose();
      } catch {}
    }
    await this.stopSuggesterService();
    await this.stopPromptEnhancerService();
  }
}
