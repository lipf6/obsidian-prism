import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PRISM_DOCK_MAX_PAYLOAD_BYTES } from './constants.mjs';
import { formatJsonArgForEval } from './fs-atomic.mjs';
import { ALLOWED_DOCK_MODULES, PROTECTED_CORE_MODULES, clearStaleDlcLifecycleMemory } from './module-lifecycle-service.mjs';
import { createDlcManagerService } from './dlc-manager-service.mjs';
import { createWeBridgeService } from './wallpaper-we-bridge.mjs';
import { executeSceneDlcInstall, executeSceneDlcUninstall, resolveDlcContextOptions } from './wallpaper-runtime-lifecycle.mjs';
import { annotateDlcState, handleDockActions, refreshLegacyLlmState, withDockHumanError } from './prism-dock-actions.mjs';
import { handleCustomCssSettingAction } from './custom-css-loader.mjs';
import { saveNetworkProxySync } from './network-proxy-store.mjs';
const require = createRequire(import.meta.url);
const { DEFAULT_CONFIG } = require('../config/schema.cjs');
const { CHANNEL_STATIC_SPECS } = require('../channels/registry.cjs');
const { HOST_SETTINGS_BRIDGE_SPEC, buildLiveBridgeProbeExpression, buildOpenAppearanceSettingsExpression } = require('../compat/host-settings-bridge.cjs');
const { buildMascotStageBundleExpression, buildWePropsBundleExpression, buildWpGalleryBundleExpression } = require('../channels/builders-prism-dock.cjs');
const { extractDockI18nDict } = require('../channels/builders-prism-dock-i18n.cjs');
const REPO_ROOT_DIR = path.resolve(import.meta.dirname, '..', '..');
const DOCK_RPC_DLC_CACHE = new WeakMap();
const DOCK_RPC_WE_BRIDGE_CACHE = new WeakMap();

const CHANNEL_MODULE_OVERRIDES = Object.freeze({
  homeStudio: 'appearance', periodicPicker: 'appearance', customAssets: 'appearance', visualAccents: 'appearance',
  settings: 'system', hostI18n: 'system', swarmI18n: 'system', prismDock: 'system',
  wallpaper: 'wallpaper',
  mascot: 'mascot', mascotBond: 'mascot',
  thought: 'ai', suggester: 'ai', promptEnhancer: 'ai',
});
const CHANNEL_IDS_BY_MODULE = Object.freeze(
  Object.fromEntries(
    ['appearance', 'workspace', 'system', 'wallpaper', 'mascot', 'ai'].map((modId) => [
      modId,
      Object.freeze(CHANNEL_STATIC_SPECS.filter((s) => (CHANNEL_MODULE_OVERRIDES[s.id] || 'workspace') === modId).map((s) => s.id)),
    ])
  )
);
const MODULE_OVERHEAD_DEFINITIONS = Object.freeze([
  Object.freeze({ id: 'appearance', tier: 'core', removable: false, channelIds: CHANNEL_IDS_BY_MODULE.appearance, hostDependencies: Object.freeze(['document.documentElement[data-theme]', '.agy-home', '[data-testid="model-selector-trigger"]']) }),
  Object.freeze({ id: 'workspace', tier: 'core', removable: false, channelIds: CHANNEL_IDS_BY_MODULE.workspace, hostDependencies: Object.freeze(['.agy-shell', '[data-testid="conversation-view"]', '[data-testid="agent-input-box"]']) }),
  Object.freeze({ id: 'system', tier: 'core', removable: false, channelIds: CHANNEL_IDS_BY_MODULE.system, hostDependencies: Object.freeze(['[role="dialog"]', 'config.json', 'backups/snapshots/']) }),
  Object.freeze({ id: 'wallpaper', tier: 'optional', removable: true, channelIds: CHANNEL_IDS_BY_MODULE.wallpaper, hostDependencies: Object.freeze(['__agPrismWallpaperCall', 'obsidian-prism-wallpaper.json', 'wallpapers/']) }),
  Object.freeze({ id: 'mascot', tier: 'optional', removable: true, channelIds: CHANNEL_IDS_BY_MODULE.mascot, hostDependencies: Object.freeze(['[data-testid="agent-input-box"]', 'dual-mascot-rig']) }),
  Object.freeze({ id: 'ai', tier: 'optional', removable: true, channelIds: CHANNEL_IDS_BY_MODULE.ai, hostDependencies: Object.freeze(['__agPrismThoughtCall', '__agPrismSuggestCall', 'llm-profiles.json']) }),
]);

const isPlainObject = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
function resolveBaseDir(ctx) {
  if (typeof ctx.baseDir === 'string' && ctx.baseDir.trim()) return path.resolve(ctx.baseDir.trim());
  const orchRoot = ctx.rpc?.channelOrchestrator?._rootDir;
  if (typeof orchRoot === 'string' && orchRoot.trim()) return path.resolve(orchRoot.trim());
  const cdp = ctx.cdp || ctx.rpc?.getCdp?.();
  if (typeof cdp?.CONFIG_PATH === 'string' && cdp.CONFIG_PATH.trim()) return path.dirname(path.resolve(cdp.CONFIG_PATH));
  return process.cwd();
}
function resolveConfigDir(ctx, baseDir) {
  return typeof ctx.configDir === 'string' && ctx.configDir.trim() ? path.resolve(ctx.configDir.trim()) : baseDir;
}

export function refreshLlmCacheFromLegacy(rpc, thoughtMode, proxyInput = null, thoughtConfigFile = '') {
  if (proxyInput && (proxyInput.proxyMode !== undefined || proxyInput.customProxyUrl !== undefined)) {
    try { saveNetworkProxySync({ ...(proxyInput.proxyMode !== undefined && { proxyMode: proxyInput.proxyMode }), ...(proxyInput.customProxyUrl !== undefined && { customProxyUrl: proxyInput.customProxyUrl }) }, { thoughtConfigFile }); } catch {}
  }
  if (!rpc?.channelOrchestrator?._rootDir) return;
  const ctx = { rpc };
  try { refreshLegacyLlmState(ctx, resolveBaseDir(ctx), thoughtMode); } catch {}
}

export const REFRESH_DOCK_AI = "if (window.__agPrismDock?.getState?.()?.activeTab === 'ai') window.__agPrismDock.sync();";
function buildRefreshLegacyAiExpr(clearThoughtCache = false) {
  const clearStmt = clearThoughtCache
    ? "  try { window.__agPrismThought?.clearLocalCache?.(); } catch {}\n  try { localStorage?.removeItem?.('ag_prism_thought_zh_cache_v1'); } catch {}\n"
    : '';
  return `(() => {
  try { window.__agPrismSuggesterSettingsUi?.reloadProfiles?.(); } catch {}
  try { window.__agPrismSuggester?.sync?.(); } catch {}
  try { window.__agPrismPromptEnhancer?.sync?.(); } catch {}
${clearStmt}  try { window.__agPrismThought?.reloadConfig?.(); } catch {}
  try { window.__agPrismThought?.getConfig?.()?.catch?.(() => {}); } catch {}
  try { window.__agPrismThought?.scan?.(); } catch {}
  try { (document.getElementById('ag-cs-settings-sec') || document.getElementById('ag-prism-settings-sec'))?.__prismThoughtUiHandle?.reloadConfig?.(); } catch {}
})()`;
}
const REFRESH_LEGACY_AI = buildRefreshLegacyAiExpr(false);
const LLM_SETTINGS_MUTATIONS = new Set(['llm-save-profile', 'llm-save-bindings', 'llm-validate-and-save',
  'llm-delete-profile', 'llm-disable-profile', 'llm-set-profile-enabled', 'llm-undo-delete', 'ai-clear-keys']);
const AI_BROADCAST_MUTATIONS = new Set([
  ...LLM_SETTINGS_MUTATIONS,
  'prompt-enhancer-prefs-save', 'config-reset', 'config-reset-preferences', 'config-import', 'snapshot-restore', 'proxy-save',
]);
function readCurrentConfig(ctx, baseDir) {
  if (typeof ctx.readConfig === 'function') {
    const c = ctx.readConfig();
    if (isPlainObject(c)) return { ...DEFAULT_CONFIG, ...c };
  }
  const cdp = ctx.cdp || ctx.rpc?.getCdp?.();
  if (typeof cdp?.readConfig === 'function') {
    try { const c = cdp.readConfig(); if (isPlainObject(c)) return { ...DEFAULT_CONFIG, ...c }; } catch {}
  }
  const cfgPath = path.join(baseDir, 'config.json');
  try {
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, ''));
      if (isPlainObject(parsed)) return { ...DEFAULT_CONFIG, ...parsed };
    }
  } catch {}
  return { ...DEFAULT_CONFIG };
}
function markSelfWriteAndInvalidate(ctx, nextCfg) {
  try { ctx.rpc?.channelOrchestrator?._configFingerprintTracker?.recordSelfWrite?.(nextCfg); } catch {}
  try { (ctx.cdp || ctx.rpc?.getCdp?.())?.invalidateConfigCache?.(); } catch {}
}
async function triggerBroadcastRefresh(ctx) {
  if (typeof ctx.broadcastConfigRefresh === 'function') { await ctx.broadcastConfigRefresh(); return true; }
  if (typeof ctx.rpc?.invokeBroadcastConfigRefresh === 'function') { await ctx.rpc.invokeBroadcastConfigRefresh(); return true; }
  if (typeof ctx.rpc?.channelOrchestrator?.broadcastConfigRefresh === 'function') { await ctx.rpc.channelOrchestrator.broadcastConfigRefresh(); return true; }
  return false;
}
function getDlcService(ctx, baseDir) {
  if (ctx.dlcManagerService) return ctx.dlcManagerService;
  const dlcOpts = resolveDlcContextOptions(ctx, baseDir);
  if (ctx.rpc && typeof ctx.rpc === 'object' && !ctx.dlcDir && !ctx.dlcOpts) {
    const key = `${baseDir}|${dlcOpts.baseDir}`;
    const cached = DOCK_RPC_DLC_CACHE.get(ctx.rpc);
    if (cached && cached.key === key) return cached.svc;
    const svc = createDlcManagerService(dlcOpts);
    DOCK_RPC_DLC_CACHE.set(ctx.rpc, { key, svc });
    return svc;
  }
  return createDlcManagerService(dlcOpts);
}
function getWeBridgeService(ctx, baseDir, dlcDirOverride = '') {
  if (ctx.weBridgeService) return ctx.weBridgeService;
  const dlcCtx = resolveDlcContextOptions(ctx, baseDir);
  const dlcDir = dlcDirOverride || dlcCtx.dlcDir || path.join(dlcCtx.baseDir, 'dlc');
  const opts = { baseDir: dlcCtx.baseDir, dlcDir, ...(isPlainObject(ctx.weBridgeOpts) ? ctx.weBridgeOpts : {}) };
  if (ctx.rpc && typeof ctx.rpc === 'object' && !ctx.weBridgeOpts) {
    const cacheKey = `${dlcCtx.baseDir}|${dlcDir}`;
    const cached = DOCK_RPC_WE_BRIDGE_CACHE.get(ctx.rpc);
    if (cached && cached.cacheKey === cacheKey) return cached.svc;
    const svc = createWeBridgeService(opts);
    DOCK_RPC_WE_BRIDGE_CACHE.set(ctx.rpc, { cacheKey, svc });
    return svc;
  }
  return createWeBridgeService(opts);
}

const DOCK_WE_SCENE_MUTATING = new Set(['we-scene-switch-mode', 'we-scene-apply-baked']);

async function handleWeSceneAction(act, payload, ctx, _baseDir) {
  const wpSvc = typeof ctx.rpc?.channelOrchestrator?.ensureWallpaperService === 'function'
    ? await ctx.rpc.channelOrchestrator.ensureWallpaperService().catch(() => null)
    : null;
  if (!wpSvc || typeof wpSvc.handleAction !== 'function') {
    return { ok: false, code: 'wallpaper_service_unavailable', error: 'Wallpaper service is unavailable' };
  }
  let broadcasted = false;
  const res = await wpSvc.handleAction(act, payload, {
    onConfigChanged: async (cfgSnap) => {
      broadcasted = true;
      await triggerBroadcastRefresh(ctx);
      if (typeof ctx.onWallpaperConfigChanged === 'function') {
        await Promise.resolve(ctx.onWallpaperConfigChanged(cfgSnap)).catch(() => {});
      }
    },
  });
  if (!broadcasted && res?.ok && (DOCK_WE_SCENE_MUTATING.has(act) || (act === 'we-scene-render' && res.applied === true))) {
    await triggerBroadcastRefresh(ctx);
  }
  return res;
}

async function evalInHostContext(ctx, expression, timeoutMs = 3500, awaitPromise = false) {
  if (typeof ctx.evaluateInHost === 'function') return ctx.evaluateInHost(expression, timeoutMs, awaitPromise);
  const entry = ctx.entry;
  if (!entry || !entry.session || entry.session.closed) {
    return { ok: false, fallbackToNative: true, reason: 'no_active_host_session' };
  }
  const params = { expression, returnByValue: true, awaitPromise: Boolean(awaitPromise) };
  if (typeof ctx.executionContextId === 'number' && ctx.executionContextId > 0) params.contextId = ctx.executionContextId;
  const res = await entry.session.send('Runtime.evaluate', params, timeoutMs);
  if (res?.exceptionDetails) return { ok: false, fallbackToNative: true, reason: 'host_eval_exception' };
  return res?.result?.value;
}

function buildModuleOverheadReport(cfg) {
  const specMap = new Map(CHANNEL_STATIC_SPECS.map((s) => [s.id, s]));
  const hiddenSet = new Set(String(cfg.hiddenDockTabs || '').split(',').map((s) => s.trim()).filter(Boolean));
  const modules = MODULE_OVERHEAD_DEFINITIONS.map((def) => {
    const channels = def.channelIds
      .map((cid) => specMap.get(cid))
      .filter(Boolean)
      .map((ch) => ({ id: ch.id, channelNumber: ch.channelNumber, label: ch.label, budgetBytes: ch.budgetBytes, configKeys: [...ch.configKeys] }));
    const totalBudgetBytes = channels.reduce((sum, ch) => sum + (Number(ch.budgetBytes) || 0), 0);
    return {
      id: def.id, tier: def.tier, removable: def.removable,
      enabled: def.removable ? (!hiddenSet.has(def.id) && cfg.features?.[def.id] !== false) : true,
      channels, totalBudgetBytes, hostDependencies: [...def.hostDependencies],
    };
  });
  return { ok: true, coreModules: [...PROTECTED_CORE_MODULES], optionalModules: [...ALLOWED_DOCK_MODULES], modules };
}

function buildToggleThinkingExpression(nextVal) {
  const arg = nextVal === true ? 'true' : nextVal === false ? 'false' : 'undefined';
  const cfgJson = formatJsonArgForEval({
    ignored: HOST_SETTINGS_BRIDGE_SPEC.ignoredAncestors,
    selectors: HOST_SETTINGS_BRIDGE_SPEC.showThinking.selectors,
    controlSelector: HOST_SETTINGS_BRIDGE_SPEC.showThinking.controlSelector,
    terms: Object.values(HOST_SETTINGS_BRIDGE_SPEC.showThinking.labelKeywords).flat().map((s) => s.toLowerCase()),
  });
  return `(() => { const b = window.__agPrismHostSettingsBridge || globalThis.__agPrismHostSettingsBridge; if (b && typeof b.toggleShowThinking === 'function') return b.toggleShowThinking(document, ${arg}); const c = ${cfgJson}, nextVal = ${arg}; const qsa = (s) => { try { return Array.from(document.querySelectorAll(s)); } catch { return []; } }; const ign = (e) => c.ignored.some((s) => { try { return Boolean(e.closest(s)); } catch { return false; } }); const vis = (e) => !(!e || e.hidden || e.getAttribute('aria-hidden') === 'true'); const chk = (e) => { for (const a of ['aria-checked','aria-pressed','data-checked']) { const v = e.getAttribute(a); if (v === 'true') return true; if (v === 'false') return false; } return typeof e.checked === 'boolean' ? e.checked : null; }; let node = null, sel = ''; for (const s of c.selectors) { const h = qsa(s).find((n) => !ign(n) && vis(n)); if (h) { node = h; sel = s; break; } } if (!node) { node = qsa(c.controlSelector).find((e) => !ign(e) && vis(e) && c.terms.some((k) => ((e.getAttribute('aria-label') || '') + ' ' + (e.textContent || '')).toLowerCase().includes(k))); sel = node ? 'semantic:showThinking' : ''; } if (!node) return { ok: false, fallbackToNative: true, reason: 'anchor_missing' }; const cur = chk(node); if (cur === null) return { ok: false, fallbackToNative: true, reason: 'state_unreadable', selector: sel }; if (typeof nextVal === 'boolean' && cur === nextVal) return { ok: true, checked: cur, fallbackToNative: false, selector: sel }; if (typeof node.click !== 'function') return { ok: false, fallbackToNative: true, reason: 'not_clickable', selector: sel }; node.click(); const after = chk(node); const desired = typeof nextVal === 'boolean' ? nextVal : !cur; return after === desired ? { ok: true, checked: after, fallbackToNative: false, selector: sel } : { ok: false, fallbackToNative: true, reason: 'state_unchanged', checked: after, selector: sel }; })()`;
}

function buildOpenNativeSettingsExpression() {
  const cfgJson = formatJsonArgForEval({
    ignored: HOST_SETTINGS_BRIDGE_SPEC.ignoredAncestors,
    selectors: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.selectors,
    iconSelectors: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.iconSelectors,
    triggerSelector: HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.triggerSelector,
    terms: Object.values(HOST_SETTINGS_BRIDGE_SPEC.openNativeSettings.labelKeywords).flat().map((s) => s.toLowerCase()),
  });
  return `(() => { const b = window.__agPrismHostSettingsBridge || globalThis.__agPrismHostSettingsBridge; if (b && typeof b.openNativeSettings === 'function') return b.openNativeSettings(document); const c = ${cfgJson}; const qsa = (s) => { try { return Array.from(document.querySelectorAll(s)); } catch { return []; } }; const ign = (e) => c.ignored.some((s) => { try { return Boolean(e.closest(s)); } catch { return false; } }); const vis = (e) => !(!e || e.hidden || e.disabled || e.getAttribute('aria-hidden') === 'true' || e.getAttribute('aria-disabled') === 'true'); for (const s of c.selectors) { const h = qsa(s).find((n) => !ign(n) && vis(n)); if (h && typeof h.click === 'function') { h.click(); return { ok: true, method: 'selector', selector: s, fallbackToNative: false }; } } const ts = new Set(c.terms); for (const e of qsa(c.triggerSelector)) { if (ign(e) || !vis(e) || typeof e.click !== 'function') continue; const ic = c.iconSelectors.find((s) => { try { return Boolean(e.querySelector(s)); } catch { return false; } }); if (ic) { e.click(); return { ok: true, method: 'icon', selector: ic, fallbackToNative: false }; } if ([e.getAttribute('aria-label'), e.getAttribute('title'), e.textContent].some((x) => ts.has(String(x || '').replace(/\\s+/g, ' ').trim().toLowerCase()))) { e.click(); return { ok: true, method: 'semantic-label', selector: 'semantic:openNativeSettings', fallbackToNative: false }; } } return { ok: false, fallbackToNative: true, reason: 'trigger_missing' }; })()`;
}

async function dispatchPrismDockAction(act, payload, ctx, baseDir, configDir) {
  const result = await handleDockActions(act, payload, {
    ctx, baseDir, configDir, getDlcService, getWeBridgeService,
    readConfig: () => readCurrentConfig(ctx, baseDir),
    markConfig: (cfg) => markSelfWriteAndInvalidate(ctx, cfg),
    refresh: () => triggerBroadcastRefresh(ctx),
  });
  if (result !== undefined) return result;
  switch (act) {
    case 'dlc-state': {
      const cfg = readCurrentConfig(ctx, baseDir);
      const showDownloadableContent = payload.showDownloadableContent !== undefined ? Boolean(payload.showDownloadableContent) : cfg.showDownloadableContent !== false;
      const state = await getDlcService(ctx, baseDir).getDlcState({ ...(ctx.dlcOpts || {}), showDownloadableContent });
      return annotateDlcState(state, baseDir, cfg, configDir);
    }
    case 'dlc-theme-manifest': {
      const cfg = readCurrentConfig(ctx, baseDir);
      const rawTid = payload.themeId ?? payload.id;
      const themeId = typeof rawTid === 'string' && rawTid.trim() ? rawTid.trim() : cfg.themeId || 'classic';
      return { ok: true, themeId, manifest: getDlcService(ctx, baseDir).getThemeManifest(themeId, ctx.dlcOpts || {}) };
    }
    case 'dlc-install': {
      // 严禁透传不可信 CDP/RPC 客户端提交的 payload.packMeta / payload.manifest / trustedUiReleases / remoteCatalogVerified
      const safeDlcOpts = isPlainObject(ctx.dlcOpts) ? { ...ctx.dlcOpts } : {};
      delete safeDlcOpts.packMeta; delete safeDlcOpts.manifest;
      safeDlcOpts.remoteCatalogVerified = false; safeDlcOpts.trustedUiReleases = undefined;
      const rawPackId = payload.packId ?? payload.id;
      const packId = typeof rawPackId === 'string' ? rawPackId.trim() : rawPackId;
      return await executeSceneDlcInstall({
        ctx, baseDir, configDir, packId, payload, safeDlcOpts, getDlcService, getWeBridgeService, readCurrentConfig, triggerBroadcastRefresh,
      });
    }
    case 'dlc-install-status': {
      const packId = payload.packId ?? payload.id ?? 'wallpaper-scene-engine';
      return getDlcService(ctx, baseDir).getInstallStatus(packId, ctx.dlcOpts || {});
    }
    case 'dlc-import-zip': {
      const safeDlcOpts = isPlainObject(ctx.dlcOpts) ? { ...ctx.dlcOpts } : {};
      delete safeDlcOpts.packMeta;
      delete safeDlcOpts.manifest;
      delete safeDlcOpts.remoteCatalogVerified;
      delete safeDlcOpts.trustedUiReleases;
      const importRes = getDlcService(ctx, baseDir).importOfflineZip(payload.zipPath ?? payload.path, {
        ...safeDlcOpts,
        remoteCatalogVerified: false,
        trustedUiReleases: undefined,
        ...(typeof payload.expectedSha256 === 'string' ? { expectedSha256: payload.expectedSha256 } : {}),
      });
      if (importRes?.ok) {
        clearStaleDlcLifecycleMemory(baseDir, importRes.id, readCurrentConfig(ctx, baseDir), { configDir });
        await triggerBroadcastRefresh(ctx);
      }
      return importRes;
    }
    case 'dlc-uninstall': {
      const packId = typeof (payload.packId ?? payload.id) === 'string' ? String(payload.packId ?? payload.id).trim() : '';
      return await executeSceneDlcUninstall({ ctx, baseDir, configDir, packId, payload, getDlcService, getWeBridgeService, triggerBroadcastRefresh });
    }
    case 'we-scene-env':
    case 'we-scene-props-get':
    case 'we-scene-props-set':
    case 'we-scene-props-sync-we':
    case 'we-scene-props-reset':
    case 'we-scene-render':
    case 'we-scene-render-status':
    case 'we-scene-apply-baked':
    case 'we-scene-switch-mode':
    case 'we-scene-viewport':
    case 'we-scene-pause':
    case 'we-scene-throttle':
    case 'we-scene-close':
      return await handleWeSceneAction(act, payload, ctx, baseDir);
    case 'host-bridge-spec': return { ok: true, spec: HOST_SETTINGS_BRIDGE_SPEC };
    case 'host-bridge-probe': {
      const probe = await evalInHostContext(ctx, buildLiveBridgeProbeExpression(), 3500);
      if (isPlainObject(probe) && Array.isArray(probe.entries)) {
        const showTh = probe.entries.find((e) => e?.id === 'showThinking');
        const migrated = !showTh || showTh.found === false;
        return {
          ok: true, probe, fallbackToNative: probe.status === 'UNAVAILABLE',
          ...(migrated ? { status: 'migrated_to_appearance', targetTab: 'Appearance' } : {}),
        };
      }
      return { ok: true, fallbackToNative: true, status: 'migrated_to_appearance', targetTab: 'Appearance', probe: { advisory: true, nonGating: true, status: 'UNAVAILABLE', entries: [] } };
    }
    case 'host-bridge-toggle-thinking': {
      const nextVal = typeof payload.nextVal === 'boolean' ? payload.nextVal : typeof payload.value === 'boolean' ? payload.value : undefined;
      const res = await evalInHostContext(ctx, buildToggleThinkingExpression(nextVal), 3500);
      if (isPlainObject(res)) {
        const migrated = !res.ok && res.reason === 'anchor_missing';
        return { ok: Boolean(res.ok), ...res, ...(migrated ? { status: 'migrated_to_appearance', targetTab: 'Appearance' } : {}) };
      }
      return { ok: false, fallbackToNative: true, reason: 'anchor_missing', status: 'migrated_to_appearance', targetTab: 'Appearance' };
    }
    case 'host-bridge-open-settings': {
      const res = await evalInHostContext(ctx, buildOpenNativeSettingsExpression(), 3500);
      return isPlainObject(res) ? { ok: Boolean(res.ok), ...res } : { ok: false, fallbackToNative: true, reason: 'trigger_missing' };
    }
    case 'host-bridge-open-appearance': {
      const res = await evalInHostContext(ctx, buildOpenAppearanceSettingsExpression(), 3500, true);
      if (isPlainObject(res) && res.ok === true && res.navigated === true) return { ok: true, ...res };
      const reason = String((isPlainObject(res) && (res.reason || res.status)) || 'appearance_nav_missing');
      const status = String((isPlainObject(res) && (res.status || res.reason)) || 'appearance_nav_missing');
      return { ok: false, navigated: false, openedSettings: Boolean(res?.openedSettings), fallbackToNative: true, status, reason };
    }
    case 'mascot-stage-open': {
      const expr = buildMascotStageBundleExpression({ rootDir: baseDir });
      if (!expr) return { ok: false, fallbackToNative: true, reason: 'stage_bundle_missing' };
      const res = await evalInHostContext(ctx, expr, 6000);
      if (isPlainObject(res)) {
        if (res.ok && res.hasStageEngine !== false) {
          return { ok: true, injected: res.injected !== false, reused: Boolean(res.reused), hasStageEngine: true, ...(res.codeHash ? { codeHash: res.codeHash } : {}) };
        }
        return { ok: false, fallbackToNative: true, reason: String(res.reason || res.error || 'stage_inject_failed') };
      }
      return { ok: false, fallbackToNative: true, reason: 'stage_eval_empty' };
    }
    case 'we-scene-props-open': {
      const expr = buildWePropsBundleExpression({ rootDir: baseDir });
      if (!expr) return { ok: false, reason: 'we_props_bundle_missing' };
      const res = await evalInHostContext(ctx, expr, 6000);
      if (isPlainObject(res)) {
        if (res.ok && res.hasWeProps !== false) {
          return { ok: true, injected: res.injected !== false, reused: Boolean(res.reused), hasWeProps: true, ...(res.codeHash ? { codeHash: res.codeHash } : {}) };
        }
        return { ok: false, reason: String(res.reason || res.error || 'we_props_inject_failed') };
      }
      return { ok: false, reason: 'we_props_eval_empty' };
    }
    case 'wp-gallery-open': {
      const expr = buildWpGalleryBundleExpression({ rootDir: baseDir });
      if (!expr) return { ok: false, reason: 'wp_gallery_bundle_missing' };
      const res = await evalInHostContext(ctx, expr, 6000);
      if (isPlainObject(res)) {
        if (res.ok && res.hasWpGallery !== false) {
          return { ok: true, injected: res.injected !== false, reused: Boolean(res.reused), hasWpGallery: true, ...(res.codeHash ? { codeHash: res.codeHash } : {}) };
        }
        return { ok: false, reason: String(res.reason || res.error || 'wp_gallery_inject_failed') };
      }
      return { ok: false, reason: 'wp_gallery_eval_empty' };
    }
    case 'custom-css-open':
    case 'custom-css-create-template':
    case 'custom-css-status':
    case 'custom-css-reload': {
      const rpcArg = ctx.rpc || { channelOrchestrator: ctx.channelOrchestrator, rootDir: baseDir, getRootDir: () => baseDir };
      const depsArg = { pluginRoot: baseDir, rootDir: baseDir, openExternalFile: ctx.openExternalFile };
      return await handleCustomCssSettingAction(rpcArg, act, depsArg);
    }
    case 'module-overhead': return buildModuleOverheadReport(readCurrentConfig(ctx, baseDir));
    case 'dock-i18n-pack': {
      const dictRoot = fs.existsSync(path.join(baseDir, 'vendor', 'prism-dock', 'dock-i18n-cjk.js')) ? baseDir : REPO_ROOT_DIR;
      return extractDockI18nDict(dictRoot, payload.lang ?? payload.locale ?? '');
    }
    default: return { ok: false, error: 'Unknown Prism Dock action' };
  }
}

/** Execute one Dock action and return only safe failure details. */
export async function executePrismDockAction(action, actionPayload = {}, ctx = {}) {
  const act = typeof action === 'string' ? action.trim() : '';
  const payload = isPlainObject(actionPayload) ? actionPayload : {};
  let locale = payload.locale;
  try {
    const baseDir = resolveBaseDir(ctx);
    const configDir = resolveConfigDir(ctx, baseDir);
    locale ||= readCurrentConfig(ctx, baseDir).language;
    return withDockHumanError(await dispatchPrismDockAction(act, { ...payload, locale }, ctx, baseDir, configDir), locale, act);
  } catch (err) {
    return withDockHumanError({ ok: false, code: err?.code, ...(err?.rollbackRecovery ? { rollbackRecovery: err.rollbackRecovery } : {}) }, locale, act);
  }
}

/** 处理主帧 `__agPrismDockCall` CDP 绑定调用（含主帧隔离、载荷上限校验与结果回调）。 */
export async function handlePrismDockBinding(rpc, entry, payload, executionContextId, { isTrustedHostContext, resolveTrustedBroadcastContextId, sendFireAndForgetEval } = {}) {
  if (typeof isTrustedHostContext !== 'function' || typeof resolveTrustedBroadcastContextId !== 'function' || typeof sendFireAndForgetEval !== 'function') return;
  const expectedDocGen = typeof entry?.sidebarDocument === 'number' ? entry.sidebarDocument : null;
  const expectedContext = typeof executionContextId === 'number' ? entry?.contextFrames?.get?.(executionContextId) : undefined;
  const checkCtx = () => isTrustedHostContext(entry, executionContextId, expectedDocGen, {
    expectedContext, stopped: Boolean(rpc?.channelOrchestrator && !rpc.channelOrchestrator.isRunning?.()),
  });
  if (!checkCtx()) return;
  if (typeof payload !== 'string' || payload.length > PRISM_DOCK_MAX_PAYLOAD_BYTES || Buffer.byteLength(payload, 'utf8') > PRISM_DOCK_MAX_PAYLOAD_BYTES) return;
  let parsed;
  try { parsed = JSON.parse(payload); } catch { return; }
  if (!isPlainObject(parsed)) return;
  const reqId = Number.isSafeInteger(parsed.id) && parsed.id >= 0 ? parsed.id : null;
  const action = typeof parsed.action === 'string' ? parsed.action.trim() : '';
  let actionPayload = {};
  if (isPlainObject(parsed.payload)) actionPayload = parsed.payload;
  else if (isPlainObject(parsed.input)) actionPayload = parsed.input;
  else { actionPayload = { ...parsed }; delete actionPayload.id; delete actionPayload.action; }
  const result = await executePrismDockAction(action, actionPayload, { rpc, entry, executionContextId });
  if (reqId !== null && checkCtx()) {
    const safeId = Number(reqId) | 0;
    const resolveExpr = `(() => { const r = ${formatJsonArgForEval(result)}; if (typeof window.__agPrismDockResolve === 'function') window.__agPrismDockResolve(${safeId}, r); else if (window.__agPrismDockBridge && typeof window.__agPrismDockBridge.resolve === 'function') window.__agPrismDockBridge.resolve(${safeId}, r); })()`;
    await sendFireAndForgetEval(entry.session, resolveExpr, executionContextId);
  }
  const isAiDisableClear = action === 'module-disable' && (actionPayload.moduleId ?? actionPayload.id) === 'ai' && actionPayload.clearApiKeys === true;
  if (result?.ok && (AI_BROADCAST_MUTATIONS.has(action) || isAiDisableClear)) {
    try { rpc?.channelOrchestrator?.services?.reloadLlmConfig?.(); } catch {}
    const refreshExpr = (LLM_SETTINGS_MUTATIONS.has(action) || isAiDisableClear) ? buildRefreshLegacyAiExpr(true) : REFRESH_LEGACY_AI;
    const tasks = [];
    if (checkCtx()) tasks.push(sendFireAndForgetEval(entry.session, refreshExpr, executionContextId, 1000));
    for (const other of rpc?.sessionRegistry?.sessions?.values() || []) {
      const target = other !== entry && resolveTrustedBroadcastContextId(other);
      if (target?.ok) {
        tasks.push(sendFireAndForgetEval(other.session, `(() => { ${refreshExpr}; ${REFRESH_DOCK_AI} })()`, target.contextId, 1000));
      }
    }
    await Promise.allSettled(tasks);
  }
  return result;
}
