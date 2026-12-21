import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { getDefaultArchiveDir } from '../../sidecars/daemon/conversation-archive.mjs';
import { invalidateAllProxyFetchCaches } from '../../sidecars/daemon/proxy-fetch.mjs';
import { sanitizeLogLine } from '../../sidecars/daemon/redact.mjs';
import { assertNotSymlinkSync, writeFileAtomicSync } from './fs-atomic.mjs';
import { filterValidPreferencePatch, handleSnapshotAndResetAction, isObject, safeConfig } from './prism-dock-reset.mjs';
import { readProxySnapshotSync, saveNetworkProxySync } from './network-proxy-store.mjs';
import { clearAiModuleApiKeys, disableModule, enableModule, getDlcLifecycleStatus, getModulesCatalog, readDockWidthPx, setModuleDlcEnabled, undoModuleDisable } from './module-lifecycle-service.mjs';
import { createLlmProfilesService } from './llm-profiles-service.mjs';
import { resolveWallpaperLifecycleOptions, stopWallpaperRuntime } from './wallpaper-runtime-lifecycle.mjs';
import { detectActiveThemeFromConfig } from './wallpaper-theme-rpc.mjs';
import { formatDockHumanError } from './dock-human-errors.mjs';
import { dismissStorageGuardBanners } from './storage-guard-coordinator.mjs';
import { isAutomatedTestRuntime } from './pid-lock.mjs';
import { purgeComposerDraftsFileSync } from './composer-drafts-store.mjs';
import { handlePromptEnhancerPrefsAction } from './prism-dock-enhancer-prefs.mjs';
import { readMascotBondSync, syncMascotBondSync } from './mascot-bond-store.mjs';

const require = createRequire(import.meta.url);
const { reconcileConfigAliases, syncMascotFeatureOnPatch } = require('../config/schema.cjs');
const LLM_CACHE = new Map();
const WP_LIFECYCLE_GEN = new Map();
const WP_LIFECYCLE_CHAIN = new Map();
const DOCK_TAB_ORDER = ['wallpaper', 'mascot', 'ai'];
const FAILURE_CODES = /^[a-z][a-z0-9_-]{0,63}$/i;

const DLC_MANIFEST_MISMATCH_CODES = new Set([
  'dlc_undeclared_file', 'dlc_integrity_missing', 'dlc_integrity_failed',
  'sha256_mismatch', 'invalid_manifest_json', 'missing_pack_manifest',
]);
const DLC_ZIP_TOO_LARGE_CODES = new Set(['zip_archive_too_large', 'zip_size_limit_exceeded', 'payload_too_large']);
const ARCHIVE_BUSY_CODES = new Set(['archive_busy', 'archive_in_progress', 'archive_scheduled']);
const ARCHIVE_SPAWN_FAILED_CODES = new Set(['archive_spawn_failed', 'spawn_failed', 'watcher_handoff_failed']);

function extractSafeBackendReason(error, code) {
  if (typeof error !== 'string') return '';
  const cleaned = sanitizeLogLine(error).replace(/\s+/g, ' ').trim();
  if (!cleaned || cleaned === code || cleaned === 'Unknown Prism Dock action') return '';
  if (FAILURE_CODES.test(cleaned)) return '';
  if (/(?:^|\s)(?:at\s+\S+\s+\(|(?:TypeError|ReferenceError|SyntaxError|RangeError|EvalError|URIError):)/i.test(cleaned)) return '';
  return cleaned.length > 240 ? `${cleaned.slice(0, 237)}...` : cleaned;
}

export function withDockHumanError(result, locale, action) {
  if (result?.ok !== false) return result;
  const { stack: _stack, humanError: previous, error, reason, fallback, cleanup, ...details } = result;
  const code = [details.code, error, reason].find((value) => typeof value === 'string' && FAILURE_CODES.test(value));
  const prevCode = typeof previous?.code === 'string' && FAILURE_CODES.test(previous.code) ? previous.code : code;
  const rawFriendly = prevCode?.replaceAll('-', '_');
  const lowerFriendly = String(rawFriendly || '').toLowerCase();
  let friendlyCode = rawFriendly;
  if (['EACCES', 'EPERM', 'ENOSPC', 'EROFS', 'EIO'].includes(code)) friendlyCode = 'config_write_failed';
  else if (lowerFriendly === 'host_busy') friendlyCode = 'host_busy';
  else if (ARCHIVE_BUSY_CODES.has(lowerFriendly)) friendlyCode = 'archive_busy';
  else if (lowerFriendly === 'watcher_required_win32_sidecar' || details.watcherRequired === true) friendlyCode = 'watcher_required_win32_sidecar';
  else if (ARCHIVE_SPAWN_FAILED_CODES.has(lowerFriendly)) friendlyCode = 'archive_spawn_failed';
  else if (rawFriendly === 'DLC_CORRUPTED') friendlyCode = 'dlc_integrity_failed';
  else if (rawFriendly === 'dlc_untrusted_engine_binary' || rawFriendly === 'dlc_untrusted_ui_addon') friendlyCode = 'dlc_untrusted_engine_binary';
  else if (rawFriendly === 'dlc_unknown_kind') friendlyCode = 'dlc_unsupported_kind';
  else if (rawFriendly === 'dlc_disallowed_extension') friendlyCode = 'dlc_unsupported_file_type';
  else if (DLC_MANIFEST_MISMATCH_CODES.has(rawFriendly)) friendlyCode = 'dlc_manifest_mismatch';
  else if (DLC_ZIP_TOO_LARGE_CODES.has(rawFriendly)) friendlyCode = 'dlc_zip_too_large';
  else if (rawFriendly === 'pack_http_429' || rawFriendly === 'manifest_http_429') friendlyCode = 'dlc_http_429';
  else if (/^(?:manifest_http_\d+|pack_http_\d+|manifest_fetch_failed|pack_fetch_failed)$/.test(lowerFriendly)) friendlyCode = 'dlc_download_failed';
  else if (action.startsWith('dlc-') && (['TimeoutError', 'ETIMEDOUT', 'timeout'].includes(rawFriendly) || /timeout|ETIMEDOUT/i.test(String(error || '')))) {
    friendlyCode = 'dlc_network_timeout';
  } else if (['TimeoutError', 'ETIMEDOUT', 'timeout'].includes(rawFriendly)) {
    friendlyCode = 'timeout';
  }
  if (action.startsWith('host-bridge-')) friendlyCode = 'host_bridge_unavailable';
  const hasRichPrev = Boolean(
    (!action || action.startsWith('llm-'))
    && isObject(previous)
    && typeof previous.what === 'string' && previous.what
    && typeof previous.why === 'string' && previous.why
    && typeof previous.action === 'string' && previous.action
    && typeof previous.message === 'string' && previous.message
  );
  let humanError = hasRichPrev ? previous : formatDockHumanError(friendlyCode, details, locale);
  if (!hasRichPrev && humanError.code === 'unknown_error' && lowerFriendly !== 'unknown_error') {
    const safeReason = extractSafeBackendReason(error, code);
    if (safeReason) {
      humanError = {
        ...humanError,
        why: safeReason,
        message: `${humanError.what} ${safeReason} ${humanError.action}`,
      };
    }
  }
  const safeDetail = (value) => {
    if (!isObject(value)) return value;
    const { error: detailError, stack: _detailStack, ...fields } = value;
    return detailError ? { ...fields, error: humanError.message } : fields;
  };
  return {
    ...details,
    code: code || humanError.code,
    ...(typeof reason === 'string' && FAILURE_CODES.test(reason) ? { reason } : {}),
    error: (code && code === error) || error === 'Unknown Prism Dock action' || (hasRichPrev && typeof error === 'string' && error)
      ? error
      : humanError.message,
    ...(fallback ? { fallback: safeDetail(fallback) } : {}),
    ...(cleanup ? { cleanup: safeDetail(cleanup) } : {}),
    humanError,
  };
}

function resolveSafeArchiveDir(ctx) {
  const raw = typeof ctx?.archiveDir === 'string' && ctx.archiveDir.trim() ? ctx.archiveDir.trim() : getDefaultArchiveDir();
  if (!raw || typeof raw !== 'string' || raw.includes('\0')) throw new Error('Invalid archive directory path');
  const resolved = path.resolve(raw);
  assertNotSymlinkSync(resolved, 'archive directory');
  if (!fs.existsSync(resolved)) fs.mkdirSync(resolved, { recursive: true, mode: 0o700 });
  const st = fs.lstatSync(resolved);
  if (st.isSymbolicLink() || !st.isDirectory()) throw new Error('Archive path is not a regular directory');
  return resolved;
}

async function openArchiveDirectory(ctx) {
  let resolvedDir = '';
  try {
    resolvedDir = resolveSafeArchiveDir(ctx);
  } catch (err) {
    return { ok: false, opened: false, code: 'open_archive_dir_failed', archiveDir: resolvedDir, error: String(err?.message || 'open_archive_dir_failed') };
  }
  if (typeof ctx?.openArchiveDirImpl === 'function') {
    try {
      const custom = await ctx.openArchiveDirImpl(resolvedDir);
      if (custom?.ok === false) return { ok: false, opened: false, code: 'open_archive_dir_failed', archiveDir: resolvedDir, error: custom.error || 'open_archive_dir_failed' };
      return { ok: true, opened: true, archiveDir: resolvedDir };
    } catch (err) {
      return { ok: false, opened: false, code: 'open_archive_dir_failed', archiveDir: resolvedDir, error: String(err?.message || 'open_archive_dir_failed') };
    }
  }
  const plat = ctx?.platform || process.platform;
  const cmdSpec = plat === 'win32'
    ? { cmd: 'explorer.exe', args: [resolvedDir], opts: { windowsHide: false } }
    : plat === 'darwin'
      ? { cmd: 'open', args: [resolvedDir], opts: {} }
      : plat === 'linux'
        ? { cmd: 'xdg-open', args: [resolvedDir], opts: {} }
        : null;
  if (!cmdSpec) return { ok: false, opened: false, code: 'open_archive_dir_failed', archiveDir: resolvedDir, error: 'Unsupported platform' };
  const execFn = typeof ctx?.execFileImpl === 'function' ? ctx.execFileImpl : execFile;
  return await new Promise((resolve) => {
    try {
      execFn(cmdSpec.cmd, cmdSpec.args, cmdSpec.opts, (err) => {
        if (!err) { resolve({ ok: true, opened: true, archiveDir: resolvedDir }); return; }
        // Windows explorer.exe frequently returns exit code 1 after opening the folder window cleanly.
        if (plat === 'win32' && err.code === 1 && err.errno === undefined) {
          resolve({ ok: true, opened: true, archiveDir: resolvedDir });
          return;
        }
        resolve({ ok: false, opened: false, code: 'open_archive_dir_failed', archiveDir: resolvedDir, error: String(err?.message || 'open_archive_dir_failed') });
      });
    } catch (err) {
      resolve({ ok: false, opened: false, code: 'open_archive_dir_failed', archiveDir: resolvedDir, error: String(err?.message || 'open_archive_dir_failed') });
    }
  });
}

function writeConfig(env, cfg) {
  if (typeof env.ctx.writeConfig === 'function') env.ctx.writeConfig(cfg);
  else {
    const file = path.join(env.baseDir, 'config.json');
    assertNotSymlinkSync(file, 'config.json');
    writeFileAtomicSync(file, JSON.stringify(cfg, null, 2) + '\n', { mode: 0o600 });
  }
  env.markConfig(cfg);
}

function resolveLegacyConfigDir(ctx, configDir) {
  const defaultLegacyDir = isAutomatedTestRuntime() ? configDir : path.join(os.homedir(), '.gemini', 'config');
  return path.resolve(ctx.legacyConfigDir || ctx.rpc?.legacyConfigDir || defaultLegacyDir);
}

function resolveServices(ctx) {
  return ctx?.channelServices || ctx?.rpc?.channelOrchestrator?.services || null;
}

async function resolveThoughtSvc(env) {
  if (env.ctx?.thoughtService) return env.ctx.thoughtService;
  const services = resolveServices(env.ctx);
  if (typeof services?.ensureThoughtService === 'function') {
    const svc = await services.ensureThoughtService().catch(() => null);
    if (svc) return svc;
  }
  return null;
}

async function resolveSuggesterSvc(env) {
  if (env.ctx?.suggesterService) return env.ctx.suggesterService;
  const services = resolveServices(env.ctx);
  if (typeof services?.ensureSuggesterService === 'function') {
    const svc = await services.ensureSuggesterService().catch(() => null);
    if (svc) return svc;
  }
  return null;
}

function pickThoughtPrefs(sanitized) {
  const src = isObject(sanitized) ? sanitized : {};
  const rawStyle = typeof src.stylePreset === 'string' ? src.stylePreset.trim() : '';
  const stylePreset = rawStyle === 'concise' || rawStyle === 'custom' ? rawStyle : 'technical';
  return {
    translateToolSummaries: Boolean(src.translateToolSummaries),
    translateTitles: Boolean(src.translateTitles),
    stylePreset,
    customPrompt: typeof src.customPrompt === 'string' ? src.customPrompt : '',
    viewMode: src.viewMode === 'bilingual' ? 'bilingual' : 'immersive',
  };
}

async function handleThoughtAndSuggesterMaintenance(action, payload, env) {
  if (action.startsWith('thought-')) {
    const svc = await resolveThoughtSvc(env);
    if (!svc) return { ok: false, code: 'bridge_offline', error: 'Thought translator service is unavailable' };
    if (action === 'thought-prefs-get') {
      const cfg = typeof svc.getSanitizedConfig === 'function' ? svc.getSanitizedConfig() : {};
      return { ok: true, ...pickThoughtPrefs(cfg) };
    }
    if (action === 'thought-prefs-save') {
      const patch = {};
      if (typeof payload.translateToolSummaries === 'boolean') patch.translateToolSummaries = payload.translateToolSummaries;
      if (typeof payload.translateTitles === 'boolean') patch.translateTitles = payload.translateTitles;
      if (typeof payload.stylePreset === 'string' && ['technical', 'concise', 'custom'].includes(payload.stylePreset.trim())) {
        patch.stylePreset = payload.stylePreset.trim();
      }
      if (typeof payload.customPrompt === 'string') patch.customPrompt = payload.customPrompt.slice(0, 2000);
      if (payload.viewMode === 'immersive' || payload.viewMode === 'bilingual') patch.viewMode = payload.viewMode;
      const saved = typeof svc.saveConfig === 'function' ? svc.saveConfig(patch) : null;
      if (!saved || saved.ok === false) {
        return { ok: false, code: saved?.code || 'config_write_failed', error: saved?.error || 'Failed to save thought preferences' };
      }
      try { resolveServices(env.ctx)?.reloadLlmConfig?.(); } catch {}
      return { ok: true, ...pickThoughtPrefs(saved) };
    }
    if (action === 'thought-cache-stats') {
      if (typeof svc._ensureCacheLoadedAsync === 'function') await svc._ensureCacheLoadedAsync().catch(() => {});
      const st = typeof svc.getCacheStats === 'function' ? svc.getCacheStats() : { entries: 0, diskBytes: 0, maxEntries: 0 };
      const entries = Number(st?.entries ?? st?.count) || 0;
      return { ok: true, entries, count: entries, maxEntries: Number(st?.maxEntries) || 0, diskBytes: Number(st?.diskBytes) || 0 };
    }
    if (action === 'thought-clear-cache') {
      const cleared = typeof svc.clearCache === 'function' ? svc.clearCache() : { ok: true, cleared: 0 };
      return { ok: cleared?.ok !== false, cleared: Number(cleared?.cleared) || 0, entries: 0, count: 0, diskBytes: 0 };
    }
    if (action === 'thought-diagnose') {
      if (typeof svc.diagnose !== 'function') return { ok: false, code: 'bridge_offline', error: 'Diagnostics unavailable' };
      const mode = typeof payload.mode === 'string' && payload.mode.trim()
        ? payload.mode.trim()
        : String(env.readConfig()?.thoughtTranslate || 'off');
      const diag = await svc.diagnose({ mode, timeoutMs: 8000 });
      return isObject(diag) ? { ok: diag.ok !== false, ...diag } : { ok: false, code: 'diagnose_failed' };
    }
  }
  if (action.startsWith('suggester-')) {
    const svc = await resolveSuggesterSvc(env);
    if (!svc) return { ok: false, code: 'bridge_offline', error: 'Prompt suggester service is unavailable' };
    const readStats = async () => {
      if (typeof svc.getPublicState === 'function') {
        const st = await svc.getPublicState();
        return { ttlMinutes: Number(st?.config?.ttlMinutes) || 15, cacheCount: Number(st?.cacheCount) || 0 };
      }
      const cfg = typeof svc.loadConfig === 'function' ? svc.loadConfig() : {};
      return { ttlMinutes: Number(cfg?.ttlMinutes) || 15, cacheCount: Number(svc._memCache?.size) || 0 };
    };
    if (action === 'suggester-prefs-get') {
      const st = await readStats();
      return { ok: true, ...st };
    }
    if (action === 'suggester-prefs-save') {
      const rawTtl = Number(payload.ttlMinutes);
      if (!Number.isFinite(rawTtl)) return { ok: false, code: 'invalid_config', error: 'Invalid ttlMinutes' };
      const ttlMinutes = Math.max(1, Math.min(120, Math.round(rawTtl)));
      if (typeof svc.saveConfig === 'function') svc.saveConfig({ ttlMinutes });
      else if (typeof svc.handleAction === 'function') await svc.handleAction('save-config', { ttlMinutes });
      const st = await readStats();
      return { ok: true, ttlMinutes: st.ttlMinutes, cacheCount: st.cacheCount };
    }
    if (action === 'suggester-cache-stats') {
      const st = await readStats();
      return { ok: true, count: st.cacheCount, cacheCount: st.cacheCount, ttlMinutes: st.ttlMinutes };
    }
    if (action === 'suggester-clear-cache') {
      const res = typeof svc.clearCache === 'function'
        ? svc.clearCache()
        : typeof svc.handleAction === 'function'
          ? await svc.handleAction('clear-cache', {})
          : { ok: true, cleared: 0 };
      return { ok: res?.ok !== false, cleared: Number(res?.cleared) || 0, count: 0, cacheCount: 0 };
    }
  }
  return undefined;
}

function resolveLogger(ctx) {
  if (typeof ctx?.logger?.log === 'function') return (m) => ctx.logger.log(m);
  if (typeof ctx?.rpc?.channelOrchestrator?._log === 'function') return (m) => ctx.rpc.channelOrchestrator._log(m);
  if (typeof ctx?.channelServices?._log === 'function') return (m) => ctx.channelServices._log(m);
  if (typeof ctx?.log === 'function') return (m) => ctx.log(m);
  return null;
}

function getLlmService({ ctx, configDir }) {
  if (ctx.llmProfilesService) return ctx.llmProfilesService;
  const legacyConfigDir = resolveLegacyConfigDir(ctx, configDir);
  const cacheKey = JSON.stringify([configDir, legacyConfigDir]);
  const services = resolveServices(ctx);
  const logger = resolveLogger(ctx);
  let entry = LLM_CACHE.get(cacheKey);
  if (!entry) {
    const servicesRef = { current: services };
    const loggerRef = { current: logger };
    const service = createLlmProfilesService({
      configDir,
      legacyConfigDir,
      logger: (msg) => loggerRef.current?.(msg),
      onLegacyConfigSynced: () => servicesRef.current?.reloadLlmConfig?.(),
    });
    entry = { service, servicesRef, loggerRef };
    LLM_CACHE.set(cacheKey, entry);
  } else {
    if (services) entry.servicesRef.current = services;
    if (logger) entry.loggerRef.current = logger;
  }
  return entry.service;
}

export function getSharedLlmProfilesService(ctx, configDir) {
  return getLlmService({ ctx, configDir });
}

export function refreshLegacyLlmState(ctx, configDir, thoughtMode) {
  getLlmService({ ctx, configDir }).loadStore(thoughtMode === 'ai' ? 'llm' : thoughtMode);
}

function lifecycleOptions(env, moduleId) {
  const { ctx, baseDir, configDir, getDlcService } = env;
  const service = getDlcService(ctx, baseDir);
  const installedDlcs = service.discoverDlcPacks?.(ctx.dlcOpts || {})?.installed;
  const legacyConfigDir = resolveLegacyConfigDir(ctx, configDir);
  return {
    ...(moduleId === 'wallpaper' ? resolveWallpaperLifecycleOptions(ctx, configDir) : { configDir }),
    legacyConfigDir,
    installedDlcs,
  };
}

export function annotateDlcState(state, baseDir, cfg, configDir) {
  if (state?.ok !== true || !Array.isArray(state.packs)) return state;
  const modules = getModulesCatalog(baseDir, cfg, { configDir, installedDlcs: state.installed });
  const byId = new Map(modules.flatMap(({ attachedDlcs }) => attachedDlcs.map((dlc) => [dlc.id, dlc])));
  const annotate = (pack) => {
    const dlc = byId.get(pack.id) || (pack.installed !== false ? getDlcLifecycleStatus(baseDir, pack, cfg, { configDir, installedDlcs: state.installed }) : null);
    return dlc ? { ...pack, parentModule: dlc.parentModule, verified: dlc.verified, corrupted: dlc.corrupted, enabled: dlc.enabled, disabled: dlc.disabled, sleeping: dlc.sleeping } : pack;
  };
  return { ...state, packs: state.packs.map(annotate), installed: state.installed?.map(annotate) };
}

async function moduleResult(env, result, moduleId, enabled) {
  const prevCfg = env.readConfig?.() || {};
  env.markConfig(result.config);
  if (!enabled) {
    purgeComposerDraftsIfDisabled(env.ctx, moduleId === 'composerDrafts' ? { ...prevCfg, composerDrafts: 'on' } : prevCfg, result.config);
  }
  if (moduleId === 'wallpaper') {
    const key = env.baseDir || '';
    const gen = (WP_LIFECYCLE_GEN.get(key) || 0) + 1;
    WP_LIFECYCLE_GEN.set(key, gen);
    const prev = WP_LIFECYCLE_CHAIN.get(key) || Promise.resolve();
    const run = prev.catch(() => {}).then(async () => {
      if (WP_LIFECYCLE_GEN.get(key) !== gen) return;
      const services = resolveServices(env.ctx);
      if (enabled) {
        if (services) {
          services._wallpaperStopped = false;
          await services.startWallpaperStudioServer?.()?.catch?.(() => {});
        }
      } else {
        await stopWallpaperRuntime(env.ctx, env.baseDir, env.getWeBridgeService);
      }
    }).finally(() => {
      if (WP_LIFECYCLE_CHAIN.get(key) === run) WP_LIFECYCLE_CHAIN.delete(key);
    });
    WP_LIFECYCLE_CHAIN.set(key, run);
    await run;
  }
  return { ...result, refreshed: await env.refresh() };
}

async function syncFeaturesAndAiAfterConfigWrite(env, cfg, { persistIfChanged = true, preserveExplicitDisabledFeatures = false } = {}) {
  const nextCfg = { ...cfg };
  const hiddenSet = new Set(String(nextCfg.hiddenDockTabs || '').split(',').map((s) => s.trim()).filter(Boolean));
  const prevFeatures = isObject(nextCfg.features) ? nextCfg.features : {};
  let changed = false;
  if (preserveExplicitDisabledFeatures) {
    if (prevFeatures.ai === false && !hiddenSet.has('ai')) { hiddenSet.add('ai'); changed = true; }
    if (prevFeatures.wallpaper === false && !hiddenSet.has('wallpaper')) { hiddenSet.add('wallpaper'); changed = true; }
    if (prevFeatures.mascot === false && !hiddenSet.has('mascot')) { hiddenSet.add('mascot'); changed = true; }
    if (changed) {
      nextCfg.hiddenDockTabs = [
        ...DOCK_TAB_ORDER.filter((t) => hiddenSet.has(t)),
        ...[...hiddenSet].filter((t) => !DOCK_TAB_ORDER.includes(t)),
      ].join(',');
    }
  }
  const wantAi = !hiddenSet.has('ai');
  const wantWp = !hiddenSet.has('wallpaper');
  const wantMascot = !hiddenSet.has('mascot');
  if (prevFeatures.ai !== wantAi || prevFeatures.wallpaper !== wantWp || prevFeatures.mascot !== wantMascot) {
    nextCfg.features = { ...prevFeatures, ai: wantAi, wallpaper: wantWp, mascot: wantMascot };
    changed = true;
  }
  if (changed && persistIfChanged) writeConfig(env, nextCfg);
  const services = resolveServices(env.ctx);
  if (typeof services?.syncOptionalServices === 'function') {
    await Promise.resolve(services.syncOptionalServices(nextCfg)).catch(() => {});
  }
  try {
    refreshLegacyLlmState(env.ctx, env.configDir, nextCfg.features?.ai === false ? 'off' : nextCfg.thoughtTranslate);
  } catch {}
  try { services?.reloadLlmConfig?.(); } catch {}
  return nextCfg;
}

async function reconcileWallpaperThemeAfterPatch(ctx, patchInput, nextCfg) {
  if (!Object.hasOwn(patchInput, 'themeOverride') && !Object.hasOwn(patchInput, 'skin') && !Object.hasOwn(patchInput, 'theme')) return;
  const services = resolveServices(ctx);
  if (services?._wallpaperStopped) return;
  const wpSvc = services?._lazyWallpaperService;
  if (typeof wpSvc?.reconcileActiveLiveScene !== 'function') return;
  const hasSkin = Object.hasOwn(patchInput, 'skin');
  const cfgOv = nextCfg?.themeOverride;
  const det = detectActiveThemeFromConfig({ readConfig: () => nextCfg });
  const activeTheme = !hasSkin && (!cfgOv || cfgOv === 'auto') && (ctx?.rpc?._lastHostTheme === 'light' || ctx?.rpc?._lastHostTheme === 'dark')
    ? ctx.rpc._lastHostTheme
    : det;
  await wpSvc.reconcileActiveLiveScene('theme-change', { activeTheme }).catch(() => {});
}

function resolveProxyStoreOpts(env) {
  const services = resolveServices(env.ctx);
  const thoughtConfigFile = env.ctx?.thoughtConfigFile
    || services?._lazyThoughtService?.configFile
    || env.ctx?.thoughtService?.configFile
    || undefined;
  return {
    services,
    storeOpts: {
      configDir: env.configDir,
      legacyConfigDir: resolveLegacyConfigDir(env.ctx, env.configDir),
      proxyConfigFile: env.ctx?.proxyConfigFile,
      thoughtConfigFile,
    },
  };
}

function syncResidentThoughtProxyState(env, services, proxyMode, customProxyUrl) {
  for (const svc of [env.ctx?.thoughtService, services?._lazyThoughtService, services?._suggesterTranslator]) {
    if (!svc) continue;
    if (svc._config && typeof svc._config === 'object') {
      svc._config.proxyMode = proxyMode;
      svc._config.customProxyUrl = customProxyUrl;
    }
    try { svc.invalidateProxyCache?.(); } catch {}
  }
}

function purgeComposerDraftsIfDisabled(ctx, prevCfg, nextCfg) {
  const wasOn = prevCfg?.composerDrafts === 'on' || prevCfg?.composerDrafts === true;
  const isOn = nextCfg?.composerDrafts === 'on' || nextCfg?.composerDrafts === true;
  if (!wasOn || isOn) return;
  try {
    if (typeof ctx?.rpc?.channelOrchestrator?.releaseComposerDraftsOnOff === 'function') {
      ctx.rpc.channelOrchestrator.releaseComposerDraftsOnOff({ purge: true });
    } else if (ctx?.composerDraftsStore?.purgeDraftsSync) {
      ctx.composerDraftsStore.purgeDraftsSync();
    } else if (!isAutomatedTestRuntime() || ctx?.composerDraftsFile) {
      purgeComposerDraftsFileSync(ctx?.composerDraftsFile ? { filePath: ctx.composerDraftsFile } : {});
    }
  } catch {}
}

async function dismissStorageGuardIfDisabled(ctx, prevCfg, nextCfg) {
  purgeComposerDraftsIfDisabled(ctx, prevCfg, nextCfg);
  const offNow = nextCfg?.storageGuard === 'off' || nextCfg?.storageGuard === false;
  const offBefore = prevCfg?.storageGuard === 'off' || prevCfg?.storageGuard === false;
  if (!offNow || offBefore) return;
  if (ctx?.rpc?.updateStorageSubsystem) {
    ctx.rpc.updateStorageSubsystem._storageGuardBannerShownAt = 0;
    ctx.rpc.updateStorageSubsystem._storageGuardEpoch = Number(ctx.rpc.updateStorageSubsystem._storageGuardEpoch || 0) + 1;
  }
  if (ctx?.rpc?.sessionRegistry?.sessions && !ctx?.rpc?.channelOrchestrator) {
    await dismissStorageGuardBanners(ctx.rpc.sessionRegistry.sessions);
  }
}

async function llmAction(action, payload, env) {
  const service = getLlmService(env);
  const draft = isObject(payload.profile) ? payload.profile : isObject(payload.draft) ? payload.draft : payload;
  const id = payload.id ?? payload.profileId;
  const target = draft === payload && typeof id === 'string' && payload.baseUrl === undefined && payload.apiKey === undefined &&
    payload.provider === undefined && payload.protocol === undefined && payload.clearApiKey === undefined ? id : draft;
  const opts = { ...env.ctx.llmTestOpts, locale: payload.locale };
  if (Number.isFinite(Number(payload.timeoutMs))) opts.timeoutMs = Number(payload.timeoutMs);
  const configOpts = {
    locale: payload.locale,
    getConfig: env.readConfig,
    writeConfig: (cfg) => { writeConfig(env, cfg); configChanged = true; },
  };
  let configChanged = false;
  let result;
  switch (action) {
    case 'llm-state': return { ok: true, ...service.getSanitizedState() };
    case 'llm-save-profile': result = await service.saveProfile(draft); break;
    case 'llm-save-bindings': {
      const bindings = payload.bindings ?? payload.patch ?? payload;
      result = await service.saveBindings(bindings, configOpts);
      break;
    }
    case 'llm-test-profile': return service.testProfile(target, opts);
    case 'llm-fetch-models': return service.fetchModels(target, opts);
    case 'llm-validate-and-save':
      result = await service.validateAndSaveProfile(draft, {
        ...opts,
        skipProbe: (payload.skipProbe ?? draft.skipProbe) === true,
        clearStaleOverrides: (payload.clearStaleOverrides ?? draft.clearStaleOverrides) === true,
      });
      break;
    case 'llm-delete-profile': result = await service.deleteProfile(id, configOpts); break;
    case 'llm-disable-profile': result = await service.disableProfile(id, configOpts); break;
    case 'llm-set-profile-enabled':
      if (typeof payload.enabled !== 'boolean') return { ok: false, code: 'invalid_enabled' };
      result = await service.setProfileEnabled(id, payload.enabled, configOpts);
      break;
    case 'llm-undo-delete': result = await service.undoDeleteProfile(payload.undoToken, configOpts); break;
    default: return undefined;
  }
  if (result?.ok && action !== 'llm-state' && action !== 'llm-test-profile' && action !== 'llm-fetch-models') {
    try { resolveServices(env.ctx)?.reloadLlmConfig?.(); } catch {}
  }
  if (result?.ok && configChanged) return { ...result, refreshed: await env.refresh() };
  return result;
}

async function invokeRepoActionWithFallback(ctx, reqPayload, offlineError) {
  const runner = typeof ctx.executeRepoAction === 'function'
    ? ctx.executeRepoAction
    : typeof ctx.rpc?.invokeExecuteRepoAction === 'function'
      ? (req) => ctx.rpc.invokeExecuteRepoAction(req)
      : null;
  if (!runner) return { ok: false, code: 'bridge_offline', error: offlineError };
  return await runner(reqPayload);
}

async function finalizeConfigPatchResult(env, prevCfg, nextCfg, patchInput, extra = {}) {
  const hasMascotEnablePatch = Object.hasOwn(patchInput, 'mascot') && typeof nextCfg?.mascot === 'string' && nextCfg.mascot !== 'off';
  const hasFeatureTouch = Object.hasOwn(patchInput, 'hiddenDockTabs') || Object.hasOwn(patchInput, 'features') || hasMascotEnablePatch;
  const outCfg = hasFeatureTouch
    ? await syncFeaturesAndAiAfterConfigWrite(env, nextCfg, {
        preserveExplicitDisabledFeatures: Object.hasOwn(patchInput, 'features') || !Object.hasOwn(patchInput, 'hiddenDockTabs'),
      })
    : nextCfg;
  await reconcileWallpaperThemeAfterPatch(env.ctx, patchInput, outCfg);
  await dismissStorageGuardIfDisabled(env.ctx, prevCfg, outCfg);
  return { ok: true, ...extra, config: safeConfig(outCfg), refreshed: await env.refresh() };
}

export async function handleDockActions(action, payload, env) {
  const { baseDir, configDir, ctx } = env;
  if (action.startsWith('llm-')) return llmAction(action, payload, env);
  const maintResult = await handleThoughtAndSuggesterMaintenance(action, payload, env);
  if (maintResult !== undefined) return maintResult;
  const pePrefsResult = await handlePromptEnhancerPrefsAction(action, payload, env);
  if (pePrefsResult !== undefined) return pePrefsResult;
  const resetHooks = {
    writeConfig,
    syncFeaturesAndAiAfterConfigWrite,
    dismissStorageGuardIfDisabled,
  };
  const resetResult = await handleSnapshotAndResetAction(action, payload, env, resetHooks);
  if (resetResult !== undefined) return resetResult;
  const moduleId = typeof (payload.moduleId ?? payload.id) === 'string' ? (payload.moduleId ?? payload.id).trim() : '';
  switch (action) {
    case 'get-state':
    case 'dock-state':
    case 'config': {
      const current = env.readConfig();
      return { ok: true, config: safeConfig(current), dockWidthPx: readDockWidthPx(current) };
    }
    case 'dock-set-width': {
      if (typeof payload.widthPx !== 'number' || !Number.isFinite(payload.widthPx)) return { ok: false, code: 'invalid_dock_width' };
      const dockWidthPx = Math.max(380, Math.min(560, Math.round(payload.widthPx)));
      const current = env.readConfig();
      const nextCfg = { ...current, features: { ...current.features, dockWidthPx } };
      writeConfig(env, nextCfg);
      return { ok: true, dockWidthPx, config: safeConfig(nextCfg), refreshed: await env.refresh() };
    }
    case 'modules-catalog':
    case 'module-catalog': {
      const options = lifecycleOptions(env);
      const modules = getModulesCatalog(baseDir, env.readConfig(), options);
      return { ok: true, modules };
    }
    case 'module-disable': {
      const clearApiKeys = moduleId === 'ai' && payload.clearApiKeys === true;
      const services = resolveServices(ctx);
      const prevCfg = env.readConfig();
      const result = disableModule(baseDir, moduleId, prevCfg, {
        ...lifecycleOptions(env, moduleId), clearCache: payload.clearCache === true, clearApiKeys,
        ...(clearApiKeys ? {
          resetProfiles: () => getLlmService(env).clearAllApiKeys(),
          clearThoughtCache: () => services?._lazyThoughtService?.clearCache?.(),
        } : {}),
      });
      if (clearApiKeys) { try { services?.reloadLlmConfig?.(); } catch {} }
      if (result?.ok) purgeComposerDraftsIfDisabled(ctx, prevCfg, result.config);
      return moduleResult(env, result, moduleId, false);
    }
    case 'module-enable': {
      const result = enableModule(baseDir, moduleId, env.readConfig(), lifecycleOptions(env, moduleId));
      return moduleResult(env, result, moduleId, true);
    }
    case 'module-undo': {
      const result = undoModuleDisable(baseDir, payload.undoToken, env.readConfig(), { configDir });
      return moduleResult(env, result, result.moduleId, result.enabled);
    }
    case 'ai-clear-keys': {
      const services = resolveServices(ctx);
      const result = clearAiModuleApiKeys(baseDir, env.readConfig(), {
        ...lifecycleOptions(env, 'ai'),
        resetProfiles: () => getLlmService(env).clearAllApiKeys({ pauseBindings: true }),
        clearThoughtCache: () => services?._lazyThoughtService?.clearCache?.(),
      });
      env.markConfig(result.config);
      try { services?.reloadLlmConfig?.(); } catch {}
      return { ...result, refreshed: await env.refresh() };
    }
    case 'proxy-get': {
      if (env.ctx?.thoughtService && !env.ctx.thoughtService.configFile && typeof env.ctx.thoughtService.getSanitizedConfig === 'function') {
        const cfg = env.ctx.thoughtService.getSanitizedConfig();
        return {
          ok: true,
          proxyMode: cfg?.proxyMode || 'auto',
          customProxyUrl: cfg?.customProxyUrl || '',
          hasProxyCredentials: Boolean(cfg?.hasProxyCredentials),
        };
      }
      const { storeOpts } = resolveProxyStoreOpts(env);
      const snap = readProxySnapshotSync(storeOpts);
      return {
        ok: true,
        proxyMode: snap.proxyMode,
        customProxyUrl: snap.maskedProxyUrl,
        hasProxyCredentials: snap.hasProxyCredentials,
      };
    }
    case 'proxy-save': {
      if (env.ctx?.thoughtService && !env.ctx.thoughtService.configFile && typeof env.ctx.thoughtService.saveConfig === 'function') {
        const services = resolveServices(env.ctx);
        const patch = {};
        if (payload.proxyMode !== undefined) patch.proxyMode = payload.proxyMode;
        if (payload.customProxyUrl !== undefined) patch.customProxyUrl = payload.customProxyUrl;
        const res = env.ctx.thoughtService.saveConfig(patch);
        if (!res?.ok) {
          return {
            ok: false,
            code: 'invalid_proxy_url',
            error: res?.error || 'Invalid proxy URL',
            proxyMode: res?.proxyMode || 'auto',
            customProxyUrl: res?.customProxyUrl || '',
            hasProxyCredentials: Boolean(res?.hasProxyCredentials),
          };
        }
        invalidateAllProxyFetchCaches();
        try { services?.reloadLlmConfig?.(); } catch {}
        try { services?._suggesterTranslator?.invalidateProxyCache?.(); } catch {}
        return {
          ok: true,
          proxyMode: res.proxyMode || 'auto',
          customProxyUrl: res.customProxyUrl || '',
          hasProxyCredentials: Boolean(res.hasProxyCredentials),
        };
      }
      const { services, storeOpts } = resolveProxyStoreOpts(env);
      const writeRes = saveNetworkProxySync(payload, storeOpts);
      if (!writeRes?.ok) return writeRes;
      syncResidentThoughtProxyState(env, services, writeRes.proxyMode, writeRes.rawCustomProxyUrl);
      invalidateAllProxyFetchCaches();
      try { services?.reloadLlmConfig?.(); } catch {}
      return {
        ok: true,
        proxyMode: writeRes.proxyMode,
        customProxyUrl: writeRes.customProxyUrl,
        hasProxyCredentials: writeRes.hasProxyCredentials,
      };
    }
    case 'archive-and-restart': {
      const reqPayload = {
        ...payload,
        action: 'archive-and-restart',
        confirm: payload.confirm === true,
        includeBrain: payload.includeBrain !== false,
      };
      delete reqPayload._testOverrides;
      delete reqPayload.forceBusy;
      delete reqPayload.convDir;
      delete reqPayload.archiveDir;
      return await invokeRepoActionWithFallback(ctx, reqPayload, 'Archive service is unavailable');
    }
    case 'gomemlimit-apply':
    case 'memory-flush-cache': {
      const reqPayload = { ...payload, action };
      delete reqPayload._testOverrides;
      return await invokeRepoActionWithFallback(ctx, reqPayload, 'Daemon service is unavailable');
    }
    case 'open-archive-dir': return await openArchiveDirectory(ctx);
    case 'config-patch': {
      const rawEntries = isObject(payload.entries) ? payload.entries : (isObject(payload.patch) ? payload.patch : (isObject(payload.config) ? payload.config : null));
      const patchInput = rawEntries || (typeof payload.key === 'string' ? { [payload.key]: payload.value } : null);
      if (!isObject(patchInput)) return { ok: false, code: 'invalid_config' };
      const prevCfg = env.readConfig();
      const orch = ctx.rpc?.channelOrchestrator;
      if (typeof orch?.updateConfigBatchWithResult === 'function') {
        const res = orch.updateConfigBatchWithResult(patchInput);
        if (!res.ok) return { ok: false, code: res.error || 'config_write_failed', config: res.config ? safeConfig(res.config) : safeConfig(env.readConfig()) };
        return await finalizeConfigPatchResult(env, prevCfg, res.config, patchInput);
      }
      const { patch: validPatch, appliedKeys, rejectedKeys } = filterValidPreferencePatch(patchInput);
      if (!appliedKeys.length) return { ok: false, code: 'empty_config_patch', appliedKeys, rejectedKeys };
      const reconciledPatch = reconcileConfigAliases(validPatch);
      const nextCfg = syncMascotFeatureOnPatch(prevCfg, reconciledPatch, { ...prevCfg, ...reconciledPatch });
      try { writeConfig(env, nextCfg); } catch { return { ok: false, code: 'config_write_failed', config: safeConfig(env.readConfig()) }; }
      return await finalizeConfigPatchResult(env, prevCfg, nextCfg, patchInput, { appliedKeys, rejectedKeys });
    }
    case 'dlc-set-enabled': {
      const id = payload.packId ?? payload.id;
      const baseOpts = lifecycleOptions(env, id === 'wallpaper-scene-engine' ? 'wallpaper' : '');
      const matched = baseOpts.installedDlcs?.find((item) => item?.id === id && item.installed !== false);
      const options = matched?.parentModule === 'wallpaper' && id !== 'wallpaper-scene-engine'
        ? lifecycleOptions(env, 'wallpaper')
        : baseOpts;
      const result = setModuleDlcEnabled(baseDir, id, payload.enabled, env.readConfig(), options);
      if ((id === 'wallpaper-scene-engine' || result.kind === 'engine-dlc') && !payload.enabled) {
        await ctx.rpc?.channelOrchestrator?.services?._lazyWallpaperService?.suspendSceneDlc?.();
      }
      return moduleResult(env, result, result.autoEnabledParent, true);
    }
    case 'mascot-bond-load': {
      const bondOpts = typeof ctx.mascotBondFile === 'string' && ctx.mascotBondFile.trim() ? { bondFile: ctx.mascotBondFile.trim() } : {};
      const r = readMascotBondSync(bondOpts);
      return r.ok ? { ok: true, exists: Boolean(r.exists), snapshot: r.snapshot } : { ok: false, code: r.code || 'invalid_bond_file', error: r.error || 'Failed to read mascot bond' };
    }
    case 'mascot-bond-sync': {
      const bondOpts = typeof ctx.mascotBondFile === 'string' && ctx.mascotBondFile.trim() ? { bondFile: ctx.mascotBondFile.trim() } : {};
      const r = syncMascotBondSync(isObject(payload.snapshot) ? payload.snapshot : payload, bondOpts);
      return r.ok ? { ok: true, snapshot: r.snapshot, written: Boolean(r.written) } : { ok: false, code: r.code || 'config_write_failed', error: r.error || 'Failed to sync mascot bond' };
    }
    default: return undefined;
  }
}
