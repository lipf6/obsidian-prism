import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { PRISM_DOCK_MAX_PAYLOAD_BYTES } from './constants.mjs';
import { formatJsonArgForEval } from './fs-atomic.mjs';
import { ALLOWED_DOCK_MODULES, PROTECTED_CORE_MODULES, clearStaleDlcLifecycleMemory } from './module-lifecycle-service.mjs';
import { createDlcManagerService } from './dlc-manager-service.mjs';
import { createWeBridgeService } from './wallpaper-we-bridge.mjs';
import { executeSceneDlcInstall, executeSceneDlcUninstall, resolveDlcContextOptions } from './wallpaper-runtime-lifecycle.mjs';
import { annotateDlcState, handleDockActions, withDockHumanError } from './prism-dock-actions.mjs';
import { handleCustomCssSettingAction } from './custom-css-loader.mjs';
import { resolveCoverAssetPayloadAsync } from './theme-asset-rpc.mjs';
import { getPendingThemeUpdates } from './theme-auto-updater.mjs';
import { CHANNEL_STATIC_SPECS, MODULE_OVERHEAD_DEFINITIONS, resolveDockBaseDir, refreshLlmCacheFromLegacy, REFRESH_DOCK_AI, buildRefreshLegacyAiExpr } from './prism-dock-legacy-sync.mjs';
export { refreshLlmCacheFromLegacy, REFRESH_DOCK_AI };
const require = createRequire(import.meta.url);
const { DEFAULT_CONFIG } = require('../config/schema.cjs');
const { HOST_SETTINGS_BRIDGE_SPEC, buildLiveBridgeProbeExpression, buildOpenAppearanceSettingsExpression } = require('../compat/host-settings-bridge.cjs');
const { buildMascotStageBundleExpression, buildWePropsBundleExpression, buildWpGalleryBundleExpression, buildThemeGalleryBundleExpression, buildThemeSlotBundleExpression } = require('../channels/builders-prism-dock.cjs');
const { extractDockI18nDict } = require('../channels/builders-prism-dock-i18n.cjs');
const REPO_ROOT_DIR = path.resolve(import.meta.dirname, '..', '..');
const DOCK_RPC_DLC_CACHE = new WeakMap();
const DOCK_RPC_WE_BRIDGE_CACHE = new WeakMap();

const isPlainObject = (v) => Boolean(v && typeof v === 'object' && !Array.isArray(v));
const resolveBaseDir = resolveDockBaseDir;
function resolveConfigDir(ctx, baseDir) {
  return typeof ctx.configDir === 'string' && ctx.configDir.trim() ? path.resolve(ctx.configDir.trim()) : baseDir;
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

async function openAuxDockBundle(ctx, expr, { prefix, readyKey, fallbackToNative = false }) {
  const nativeFb = fallbackToNative ? { fallbackToNative: true } : null;
  if (!expr) return { ok: false, ...nativeFb, reason: `${prefix}_bundle_missing` };
  const res = await evalInHostContext(ctx, expr, 6000);
  if (!isPlainObject(res)) return { ok: false, ...nativeFb, reason: `${prefix}_eval_empty` };
  if (res.ok && res[readyKey] !== false) {
    return { ok: true, injected: res.injected !== false, reused: Boolean(res.reused), [readyKey]: true, ...(res.codeHash ? { codeHash: res.codeHash } : {}) };
  }
  return { ok: false, ...nativeFb, reason: String(res.reason || res.error || `${prefix}_inject_failed`) };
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
      const dlcCtx = resolveDlcContextOptions(ctx, baseDir);
      const state = await getDlcService(ctx, baseDir).getDlcState({ ...dlcCtx, ...(ctx.dlcOpts || {}), showDownloadableContent });
      const annotated = annotateDlcState(state, baseDir, cfg, configDir);
      const pending = getPendingThemeUpdates(baseDir);
      if (annotated?.ok && Array.isArray(annotated.packs) && Object.keys(pending).length) {
        annotated.packs = annotated.packs.map((p) => (p && Object.hasOwn(pending, p.id) && p.source === 'dlc' ? { ...p, ...pending[p.id] } : p));
      }
      return annotated;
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
      const res = await executeSceneDlcInstall({
        ctx, baseDir, configDir, packId, payload, safeDlcOpts, getDlcService, getWeBridgeService, readCurrentConfig, triggerBroadcastRefresh,
      });
      return res?.ok && !res.config ? { ...res, config: readCurrentConfig(ctx, baseDir) } : res;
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
        return { ...importRes, config: readCurrentConfig(ctx, baseDir) };
      }
      return importRes;
    }
    case 'dlc-uninstall': {
      const packId = typeof (payload.packId ?? payload.id) === 'string' ? String(payload.packId ?? payload.id).trim() : '';
      const res = await executeSceneDlcUninstall({ ctx, baseDir, configDir, packId, payload, getDlcService, getWeBridgeService, triggerBroadcastRefresh });
      return res?.ok && !res.config ? { ...res, config: readCurrentConfig(ctx, baseDir) } : res;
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
      const cfg = readCurrentConfig(ctx, baseDir);
      const tid = typeof cfg?.themeId === 'string' && cfg.themeId.trim() ? cfg.themeId.trim() : 'classic';
      if (tid !== 'classic') {
        const mf = getDlcService(ctx, baseDir).getThemeManifest(tid, ctx.dlcOpts || {});
        if (mf?.capabilities?.supportsMascot !== true) return { ok: false, code: 'theme_unsupported', themeId: tid, error: 'Active theme does not support mascot stage' };
      }
      return await openAuxDockBundle(ctx, buildMascotStageBundleExpression({ rootDir: baseDir }), { prefix: 'stage', readyKey: 'hasStageEngine', fallbackToNative: true });
    }
    case 'we-scene-props-open':
      return await openAuxDockBundle(ctx, buildWePropsBundleExpression({ rootDir: baseDir }), { prefix: 'we_props', readyKey: 'hasWeProps' });
    case 'wp-gallery-open':
      return await openAuxDockBundle(ctx, buildWpGalleryBundleExpression({ rootDir: baseDir }), { prefix: 'wp_gallery', readyKey: 'hasWpGallery' });
    case 'theme-gallery-open':
      return await openAuxDockBundle(ctx, buildThemeGalleryBundleExpression({ rootDir: baseDir }), { prefix: 'theme_gallery', readyKey: 'hasThemeGallery' });
    case 'cover-asset': {
      const dlcCtx = resolveDlcContextOptions(ctx, baseDir);
      return await resolveCoverAssetPayloadAsync({
        themeId: payload.themeId ?? payload.id,
        polarity: payload.polarity,
        rootDir: baseDir,
        gitRepoDir: dlcCtx.gitRepoDir || '',
        dlcOpts: { ...dlcCtx, ...(isPlainObject(ctx.dlcOpts) ? ctx.dlcOpts : {}) },
      });
    }
    case 'theme-slot-open': {
      const tid = typeof payload.themeId === 'string' ? payload.themeId.trim().toLowerCase() : '';
      const dlcCtx = resolveDlcContextOptions(ctx, baseDir);
      const expr = buildThemeSlotBundleExpression(tid, { ...dlcCtx, rootDir: baseDir, ...(isPlainObject(ctx.dlcOpts) ? ctx.dlcOpts : {}) });
      if (!expr) return { ok: false, code: 'theme_slot_unavailable', themeId: tid, error: 'Theme Dock slot unavailable' };
      return await openAuxDockBundle(ctx, expr, { prefix: 'theme_slot', readyKey: 'hasThemeSlot' });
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
