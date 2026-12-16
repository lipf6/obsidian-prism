// Obsidian Prism — Wallpaper Engine 场景属性、环境体检、实时 WGC 桥与录播 RPC 协同助手（Tier 2 ESM）
import fs from 'node:fs';
import path from 'node:path';
import {
  WORKSHOP_ID_RE,
  isPlainObject,
  isStrictlyWithinDir,
} from '../../vendor/wallpaper/media-security.mjs';
import { validateBakedSceneVideoPath } from '../../vendor/wallpaper/media-stream.mjs';
import { resolveAuthorizedSteamItem } from '../../vendor/wallpaper/steam-connector.mjs';
import {
  buildWeApplyPropertiesPayload,
  normalizePropertyValues,
  parseWeProjectProperties,
} from './wallpaper-we-properties.mjs';
import { createWePropsStore } from './wallpaper-we-props-store.mjs';
import { createWeSceneReconciler } from './wallpaper-we-scene-reconcile.mjs';
import { createWeSceneBakeHandler } from './wallpaper-we-scene-bake.mjs';
import { resolveSceneBridgeSize } from './wallpaper-wgc-runner.mjs';
import { createProjectSchemaCache } from './wallpaper-project-schema-cache.mjs';
import { verifyDlcPackage } from './dlc-manager-service.mjs';

/**
 * 构建 Wallpaper Engine 场景 DLC RPC 协调器，避免 wallpaper-service.mjs 体积膨胀。
 */
export function createWeSceneRpcHelper(deps) {
  const {
    configPath, baseDir, sidecarDataDir, homeDir, weConfigPath, legacyDirs, pluginDir, legacyDlcDir, dlcDir, renderedCacheDir,
    platform = process.platform, arch,
    validateOpts, weBridge, wgcRunner = null, setLiveSlotState = null, clearLiveSlotState = null,
    getLiveSceneState = null, toPublicLiveScene = null, getSlotMediaUrl = null, getActiveTheme = null,
    hasLiveReconcileMocks = false, allowMockWgcReady = false, getConfig, getSteamCache, scanSteamLibrary,
    normalizeSlotName, getConfigSync, savePatch, isDisposed,
  } = deps;
  const parseProjectSchema = createProjectSchemaCache(parseWeProjectProperties);

  const propsStore = deps.propsStore || createWePropsStore({
    configPath, baseDir, sidecarDataDir, homeDir, weConfigPath, legacyDirs,
  });

  const pendingApplyByJobId = new Map();
  let sceneSessionEpoch = 0;
  let activeSceneRenderCount = 0;
  let lastViewport = { width: 0, height: 0 };
  const noteViewport = (p) => {
    const vw = Number(p?.viewportWidth), vh = Number(p?.viewportHeight);
    if (Number.isFinite(vw) && Number.isFinite(vh) && vw > 0 && vh > 0) lastViewport = { width: Math.round(vw), height: Math.round(vh) };
    return lastViewport;
  };
  const resolveSceneSize = (p = {}) => {
    noteViewport(p);
    return resolveSceneBridgeSize({ width: p?.width, height: p?.height, viewportWidth: p?.viewportWidth || lastViewport.width, viewportHeight: p?.viewportHeight || lastViewport.height }, wgcRunner?.getActiveBridge?.() || null);
  };
  const dlcErr = (sk) => ({ ok: false, code: 'scene-dlc-required', requiresSceneDlc: true, error: 'Wallpaper Scene Engine DLC is required', config: getConfigSync(sk) });
  const notSceneErr = (sk) => ({ ok: false, code: 'steam-item-not-scene', error: 'Selected Steam workshop item is not a scene', config: getConfigSync(sk) });
  const toWePayload = (p, v) => (p.properties.length > 0 ? buildWeApplyPropertiesPayload(p, v) : { ...v });
  const isTestEnv = Boolean(
    process.env.NODE_TEST_CONTEXT
    || (Array.isArray(process.execArgv) && process.execArgv.some((a) => a === '--test' || a.startsWith('--test-')))
  );

  function isSceneDlcInstalled() {
    try {
      return Boolean(verifyDlcPackage('wallpaper-scene-engine', { dlcDir, pluginDir, legacyDlcDir, platform, arch }).ok);
    } catch { return false; }
  }

  function invalidatePendingSceneOps() {
    sceneSessionEpoch += 1;
    const hadPending = pendingApplyByJobId.size > 0 || activeSceneRenderCount > 0;
    pendingApplyByJobId.clear();
    if (hadPending) {
      try { Promise.resolve(weBridge?.cancelRender?.()).catch(() => {}); } catch {}
    }
    return sceneSessionEpoch;
  }

  function isPathUnderRenderedCache(rawPath) {
    if (typeof rawPath !== 'string' || !rawPath.trim()) return false;
    if (path.extname(rawPath.trim()).toLowerCase() !== '.mp4') return false;
    try { return isStrictlyWithinDir(path.resolve(rawPath.trim()), path.resolve(renderedCacheDir)); } catch { return false; }
  }

  function resolveSteamSceneItem(workshopId) {
    const idStr = String(workshopId || '').trim();
    if (!WORKSHOP_ID_RE.test(idStr)) return { ok: false, code: 'invalid-workshop-id', error: 'Invalid Steam workshop ID' };
    const authRoot = getConfig()?.steam?.authorizedRoot || '';
    if (!authRoot) return { ok: false, code: 'steam-not-authorized', error: 'Steam workshop library is not authorized' };
    let cache = getSteamCache();
    let resolved = resolveAuthorizedSteamItem(cache, authRoot, idStr, validateOpts);
    if (!resolved.ok && (cache.scannedAt <= 0 || cache.root !== authRoot)) {
      scanSteamLibrary();
      cache = getSteamCache();
      resolved = resolveAuthorizedSteamItem(cache, authRoot, idStr, validateOpts);
    }
    if (!resolved.ok) {
      return {
        ok: false,
        code: resolved.status === 403 ? 'steam-not-authorized' : 'steam-item-not-found',
        error: resolved.error || 'Steam workshop item not available',
      };
    }
    return { ok: true, id: idStr, info: resolved.internal, itemRealDir: resolved.itemRealDir };
  }

  async function detectWeExeSafe() {
    try {
      const envInfo = await weBridge.detectEnvironment?.(false);
      return typeof envInfo?.weExe === 'string' ? envInfo.weExe : '';
    } catch {
      return '';
    }
  }

  function buildProjectMeta(projectJsonPath, itemRealDir = '', extraMeta = null) {
    if (isPlainObject(extraMeta)) return extraMeta;
    const projectDir = itemRealDir || (projectJsonPath ? path.dirname(projectJsonPath) : '');
    return projectDir ? { projectDir } : {};
  }

  function buildLiveSceneDescriptor(startRes, workshopId) {
    const desc = {
      port: startRes.port, token: startRes.token, width: startRes.width, height: startRes.height, fps: startRes.fps, workshopId: String(workshopId),
    };
    if (Number.isInteger(startRes.switchSeq)) desc.switchSeq = startRes.switchSeq;
    if (startRes.reusedBridge !== undefined || startRes.reused !== undefined) desc.reusedBridge = Boolean(startRes.reusedBridge ?? startRes.reused);
    if (typeof startRes.captureBackend === 'string' && startRes.captureBackend) desc.captureBackend = startRes.captureBackend;
    if (typeof startRes.encoderBackend === 'string' && startRes.encoderBackend) desc.encoderBackend = startRes.encoderBackend;
    if (typeof startRes.borderDisabled === 'boolean') desc.borderDisabled = startRes.borderDisabled;
    return desc;
  }

  function computeDiffApplyProps(parsed, wePayload, defWe, { baselineOverrides = null, extraKeys = null } = {}) {
    const hasOwnProp = (obj, k) => Object.prototype.hasOwnProperty.call(obj, k);
    const diff = {};
    for (const [k, v] of Object.entries(wePayload)) {
      if (!hasOwnProp(defWe, k) || defWe[k] !== v) diff[k] = v;
    }
    if (isPlainObject(baselineOverrides) && Object.keys(baselineOverrides).length > 0) {
      const baseWe = toWePayload(parsed, baselineOverrides);
      for (const k of Object.keys(baselineOverrides)) {
        if (hasOwnProp(wePayload, k) && !hasOwnProp(diff, k) && (!hasOwnProp(baseWe, k) || baseWe[k] !== wePayload[k])) {
          diff[k] = wePayload[k];
        }
      }
    }
    if (Array.isArray(extraKeys)) {
      for (const k of extraKeys) {
        if (typeof k === 'string' && hasOwnProp(wePayload, k) && !hasOwnProp(diff, k)) {
          diff[k] = wePayload[k];
        }
      }
    }
    return diff;
  }

  function prepareSceneProps(
    idStr,
    projectJsonPath,
    { lang = 'zh-CN', incoming = null, reset = false, save = false, weExe = '', projectMeta = null } = {}
  ) {
    const parsed = projectJsonPath
      ? parseProjectSchema(projectJsonPath, lang)
      : { title: '', wallpaperType: 'scene', lang, properties: [], byKey: {}, defaults: {}, warnings: [] };
    const meta = buildProjectMeta(projectJsonPath, '', projectMeta);
    const loaded = propsStore.load(idStr, { parsedSchema: parsed, weExe, projectMeta: meta });
    let saved = isPlainObject(loaded.saved) ? loaded.saved : {};
    let propsSource = loaded.source || 'default';
    let explicitReset = Boolean(loaded.explicitReset);
    let resetKeys = Array.isArray(loaded.resetKeys) ? loaded.resetKeys : [];
    let hasWeNativeOverrides = Boolean(loaded.hasWeNativeOverrides);
    let weNativeOverrides = isPlainObject(loaded.weNativeOverrides) ? loaded.weNativeOverrides : null;
    let weNativeMonitor = loaded.weNativeMonitor || null;

    let values;
    if (reset) {
      if (save) {
        const rr = propsStore.reset(idStr, { parsedSchema: parsed, weExe, projectMeta: meta });
        values = rr.values;
        saved = {};
        propsSource = 'default';
        explicitReset = true;
        resetKeys = Array.isArray(rr.resetKeys) ? rr.resetKeys : [];
        hasWeNativeOverrides = Boolean(rr.hasWeNativeOverrides);
        weNativeOverrides = isPlainObject(rr.weNativeOverrides) ? rr.weNativeOverrides : weNativeOverrides;
        weNativeMonitor = rr.weNativeMonitor || null;
      } else {
        values = parsed.properties.length > 0 ? normalizePropertyValues(parsed, parsed.defaults) : { ...parsed.defaults };
        saved = {};
        propsSource = 'default';
        explicitReset = true;
      }
    } else {
      const baseVals = isPlainObject(loaded.values) ? loaded.values : {};
      const rawMerged = incoming ? { ...baseVals, ...incoming } : baseVals;
      values = parsed.properties.length > 0 ? normalizePropertyValues(parsed, rawMerged) : { ...rawMerged };
      if (save) {
        const sr = propsStore.save(idStr, values, { parsedSchema: parsed, source: 'prism', weExe, projectMeta: meta });
        values = sr.values;
        saved = sr.saved;
        propsSource = 'prism';
        explicitReset = false;
        resetKeys = [];
        hasWeNativeOverrides = Boolean(sr.hasWeNativeOverrides);
        weNativeOverrides = isPlainObject(sr.weNativeOverrides) ? sr.weNativeOverrides : weNativeOverrides;
        weNativeMonitor = sr.weNativeMonitor || null;
      }
    }

    const wePayload = toWePayload(parsed, values);
    const defWe = toWePayload(parsed, parsed.defaults);
    const overrideProps = {};
    for (const [k, v] of Object.entries(wePayload)) {
      if (!Object.prototype.hasOwnProperty.call(defWe, k) || defWe[k] !== v) overrideProps[k] = v;
    }
    const diffApplyProps = computeDiffApplyProps(parsed, wePayload, defWe, {
      baselineOverrides: weNativeOverrides,
      extraKeys: explicitReset ? resetKeys : null,
    });
    const propsHash = weBridge.computePropertiesHash(wePayload);
    const savedHash = weBridge.computePropertiesHash(saved);
    const checkHash = (h) => {
      const checked = validateBakedSceneVideoPath(path.join(renderedCacheDir, `${idStr}_${h}.mp4`), renderedCacheDir, validateOpts);
      return checked.ok ? { ...checked, propsHash: h } : null;
    };
    const cacheHit = checkHash(propsHash) || (!incoming && !reset && savedHash !== propsHash ? checkHash(savedHash) : null);
    return {
      parsed, saved, values, wePayload, overrideProps, diffApplyProps, propsSource, explicitReset,
      hasWeNativeOverrides, weNativeMonitor,
      propsHash: cacheHit ? cacheHit.propsHash : propsHash, cacheHit,
    };
  }

  function inspectScenePropsAndCache(idStr, projectJsonPath, lang = 'zh-CN', extra = {}) {
    return prepareSceneProps(idStr, projectJsonPath, { lang, ...extra });
  }

  async function stopLiveBridgeClean({ closeWeWindow = true, forceCloseWeWindow = false, weExe = '', standby = false, reason = 'switch-away' } = {}) {
    const hadActive = Boolean(getLiveSceneState?.() || wgcRunner?.getActiveBridge?.() || wgcRunner?.getState?.()?.starting || forceCloseWeWindow);
    try { clearLiveSlotState?.(); } catch {}
    if (!hadActive) return;
    if (standby && !forceCloseWeWindow && wgcRunner && typeof wgcRunner.enterWarmStandby === 'function') {
      try { await wgcRunner.enterWarmStandby({ standbyMs: 45000, reason }); return; } catch {}
    }
    if (wgcRunner && typeof wgcRunner.stopLiveBridge === 'function') {
      try { await wgcRunner.stopLiveBridge({ closeWeWindow, forceCloseWeWindow, weExe, reason }); } catch {}
    }
  }

  const { applyBakedSceneToSlot, handleBakeAction } = createWeSceneBakeHandler({
    renderedCacheDir, validateOpts, wgcRunner, weBridge, normalizeSlotName, getConfig, getConfigSync,
    isDisposed, getSceneSessionEpoch: () => sceneSessionEpoch, invalidatePendingSceneOps,
    onRenderEnter: () => { activeSceneRenderCount += 1; },
    onRenderLeave: () => { activeSceneRenderCount = Math.max(0, activeSceneRenderCount - 1); },
    isSceneDlcInstalled, dlcErr, notSceneErr,
    resolveSteamSceneItem, buildProjectMeta, detectWeExeSafe, prepareSceneProps, inspectScenePropsAndCache,
    resolveSceneSize, buildLiveSceneDescriptor, setLiveSlotState, stopLiveBridgeClean, savePatch, pendingApplyByJobId,
  });

  async function handleAction(act, input = {}, safeHooks = {}, opts = {}) {
    noteViewport(input);
    if (act === 'we-scene-viewport') return { ok: true, ...resolveSceneSize(input), viewport: { ...lastViewport } };
    const cfg = getConfig();
    const hookTheme = typeof safeHooks.getActiveTheme === 'function' ? safeHooks.getActiveTheme() : '';
    const hostTheme = hookTheme || (typeof getActiveTheme === 'function' ? getActiveTheme() : '') || (typeof input.activeTheme === 'string' && input.activeTheme.trim() ? input.activeTheme.trim() : '');
    const activeEffSlot = 'dark';
    const resolveTargetSlot = () => 'dark';
    const isActiveSlot = (sk) => normalizeSlotName(sk) === 'dark';
    const notifyBroadcast = async (cfgSnap) => {
      if (!cfgSnap || typeof cfgSnap !== 'object') return;
      if (typeof safeHooks.onConfigChanged === 'function') await Promise.resolve(safeHooks.onConfigChanged(cfgSnap)).catch(() => {});
      else if (typeof opts.onConfigChanged === 'function') await Promise.resolve(opts.onConfigChanged(cfgSnap)).catch(() => {});
    };

    if (act === 'we-scene-env') {
      const forceRefresh = Boolean(input.force === true || input.forceRefresh === true);
      const envInfo = await weBridge.detectEnvironment(forceRefresh ? { forceRefresh: true } : false);
      const supported = envInfo?.supported !== false;
      const weFound = supported && Boolean(envInfo?.weFound !== undefined ? envInfo.weFound : envInfo?.weExe);
      const ffmpegFound = supported && Boolean(envInfo?.ffmpegFound !== undefined ? envInfo.ffmpegFound : envInfo?.ffmpegExe);
      const readyToRender = supported && Boolean(envInfo?.readyToRender !== undefined ? envInfo.readyToRender : (weFound && ffmpegFound));
      const envPlatform = typeof envInfo?.platform === 'string' && envInfo.platform ? envInfo.platform : String(platform || process.platform);
      const wgcBridgeReady = supported && Boolean(envInfo?.wgcAvailable || wgcRunner?.isWgcBridgeReady?.());
      const wgcBridgePath = supported ? (envInfo?.wgcBridgeExe || wgcRunner?.resolveExePath?.() || null) : null;
      const activeBridge = wgcRunner?.getActiveBridge?.() || null;
      const liveActiveWorkshopId = activeBridge?.workshopId || '';
      const engineMode = supported ? (wgcBridgeReady ? 'live-wgc' : 'baked-loop') : 'unsupported';
      return {
        ...envInfo, ok: envInfo?.ok !== false, supported, platform: envPlatform,
        weFound, ffmpegFound, readyToRender,
        dlcInstalled: isSceneDlcInstalled(), renderedCacheDir,
        wgcBridgeReady, wgcBridgePath, liveActiveWorkshopId, engineMode,
        captureBackend: activeBridge?.captureBackend ?? null,
        encoderBackend: activeBridge?.encoderBackend ?? null,
        borderDisabled: typeof activeBridge?.borderDisabled === 'boolean' ? activeBridge.borderDisabled : null,
      };
    }

    if (act === 'we-scene-props-get') {
      const idStr = String(input.workshopId || input.steamId || input.id || '').trim();
      const item = resolveSteamSceneItem(idStr);
      if (!item.ok) return { ok: false, code: item.code, error: item.error, dlcInstalled: isSceneDlcInstalled() };
      const weExe = await detectWeExeSafe();
      const { parsed, saved, values, propsHash, cacheHit, propsSource, hasWeNativeOverrides, weNativeMonitor } = prepareSceneProps(
        item.id,
        item.info.projectJsonPath,
        { lang: input.lang || 'zh-CN', weExe, projectMeta: buildProjectMeta(item.info.projectJsonPath, item.itemRealDir) }
      );
      return {
        ok: true, workshopId: item.id, steamId: item.id, title: parsed.title || item.info.title || '',
        schema: parsed.properties, properties: parsed.properties, defaults: parsed.defaults, saved, values, propsHash,
        propsSource, hasWeNativeOverrides, weNativeMonitor,
        cached: Boolean(cacheHit), bakedPath: cacheHit ? cacheHit.realPath : null,
        dlcInstalled: isSceneDlcInstalled(), warnings: parsed.warnings,
      };
    }

    const buildPropsMutationResp = (itemId, parsed, vals, propsSource, hasWeNativeOverrides, weNativeMonitor, livePreviewResult) => {
      const wePayload = toWePayload(parsed, vals);
      const propsHash = weBridge.computePropertiesHash(wePayload);
      const cacheHit = validateBakedSceneVideoPath(path.join(renderedCacheDir, `${itemId}_${propsHash}.mp4`), renderedCacheDir, validateOpts);
      return {
        ok: true, workshopId: itemId, steamId: itemId, values: vals, properties: vals,
        propsSource, hasWeNativeOverrides: Boolean(hasWeNativeOverrides), weNativeMonitor: weNativeMonitor || null,
        propsHash, cached: Boolean(cacheHit.ok), bakedPath: cacheHit.ok ? cacheHit.realPath : null,
        dlcInstalled: isSceneDlcInstalled(), livePreviewApplied: Boolean(livePreviewResult?.ok),
        ...(livePreviewResult ? { livePreviewResult } : {}),
      };
    };

    const applyLivePreviewIfMatch = async (itemId, diffPayload, delayMs) => {
      const br = wgcRunner?.getActiveBridge?.() || null;
      const match = Boolean(br && br.workshopId === itemId && br.state !== 'WARM_STANDBY');
      if (!isSceneDlcInstalled() || !Object.keys(diffPayload).length || !((match && input.livePreview !== false) || (!br && input.livePreview === true))) return null;
      return weBridge.applyPropertiesDebounced(itemId, diffPayload, { delayMs, persist: false, windowTitle: input.windowTitle || br?.windowTitle });
    };

    async function loadPropsCtx(rawId, lang) {
      const item = resolveSteamSceneItem(rawId);
      if (!item.ok) return { err: { ok: false, code: item.code, error: item.error } };
      return {
        item,
        parsed: parseProjectSchema(item.info.projectJsonPath, lang || 'zh-CN'),
        weExe: await detectWeExeSafe(),
        meta: buildProjectMeta(item.info.projectJsonPath, item.itemRealDir),
      };
    }

    if (act === 'we-scene-props-sync-we') {
      const cx = await loadPropsCtx(input.workshopId || input.steamId || input.id, input.lang);
      if (cx.err) return cx.err;
      const { item, parsed, weExe, meta } = cx;
      const prevLoaded = propsStore.load(item.id, { parsedSchema: parsed, weExe, projectMeta: meta }), synced = propsStore.syncFromWeNative(item.id, { parsedSchema: parsed, weExe, projectMeta: meta });
      if (!synced.ok) return { ok: false, code: synced.code || 'we-native-overrides-not-found', error: synced.error || 'No native Wallpaper Engine overrides found for this wallpaper', workshopId: item.id, steamId: item.id, hasWeNativeOverrides: false };
      const wePayload = toWePayload(parsed, synced.values);
      const defWe = toWePayload(parsed, parsed.defaults);
      const diffPayload = computeDiffApplyProps(parsed, wePayload, defWe, { baselineOverrides: prevLoaded?.saved || null });
      const livePreviewResult = await applyLivePreviewIfMatch(item.id, diffPayload, input.delayMs ?? 0);
      return buildPropsMutationResp(item.id, parsed, synced.values, 'we-imported', true, synced.weNativeMonitor, livePreviewResult);
    }

    if (act === 'we-scene-props-reset') {
      const cx = await loadPropsCtx(input.workshopId || input.steamId || input.id, input.lang);
      if (cx.err) return cx.err;
      const { item, parsed, weExe, meta } = cx;
      const resetRes = propsStore.reset(item.id, { parsedSchema: parsed, weExe, projectMeta: meta });
      if (!resetRes.ok) return resetRes;
      const defWe = toWePayload(parsed, parsed.defaults);
      const diffPayload = computeDiffApplyProps(parsed, defWe, defWe, { extraKeys: resetRes.resetKeys });
      const livePreviewResult = await applyLivePreviewIfMatch(item.id, diffPayload, input.delayMs ?? 0);
      return buildPropsMutationResp(item.id, parsed, resetRes.values, 'default', resetRes.hasWeNativeOverrides, resetRes.weNativeMonitor, livePreviewResult);
    }

    if (act === 'we-scene-props-set') {
      if (input.syncFromWe === true) return handleAction('we-scene-props-sync-we', input, safeHooks, opts);
      if (input.reset === true) return handleAction('we-scene-props-reset', input, safeHooks, opts);
      const cx = await loadPropsCtx(input.workshopId || input.steamId || input.id, input.lang);
      if (cx.err) return cx.err;
      const { item, parsed, weExe, meta } = cx;
      const prevVals = propsStore.load(item.id, { parsedSchema: parsed, weExe, projectMeta: meta })?.values || {};
      const incoming = isPlainObject(input.properties) ? input.properties : (isPlainObject(input.values) ? input.values : {});
      let dirtyPatch = incoming;
      if (Array.isArray(input.dirtyKeys)) {
        dirtyPatch = {};
        for (const rawKey of input.dirtyKeys) {
          if (typeof rawKey !== 'string' || !rawKey || rawKey === '__proto__' || rawKey === 'constructor' || rawKey === 'prototype') continue;
          if (Object.prototype.hasOwnProperty.call(incoming, rawKey)) dirtyPatch[rawKey] = incoming[rawKey];
        }
      }
      const mergedVals = { ...prevVals, ...dirtyPatch };
      const normalized = parsed.properties.length > 0 ? normalizePropertyValues(parsed, mergedVals) : mergedVals;
      const savedEntry = propsStore.save(item.id, normalized, { parsedSchema: parsed, source: 'prism', weExe, projectMeta: meta });
      if (!savedEntry.ok) return savedEntry;
      const wePayload = toWePayload(parsed, normalized);
      const br = wgcRunner?.getActiveBridge?.() || null, liveMatches = Boolean(br && br.workshopId === item.id && br.state !== 'WARM_STANDBY');
      let livePreviewResult = null;
      if (input.livePreview === true && isSceneDlcInstalled() && (!br || liveMatches)) {
        const prevWe = toWePayload(parsed, { ...parsed.defaults, ...prevVals });
        const previewProps = {};
        if (isPlainObject(input.liveProps) && Object.keys(input.liveProps).length > 0) {
          for (const k of Object.keys(input.liveProps)) if (Object.prototype.hasOwnProperty.call(wePayload, k)) previewProps[k] = wePayload[k];
        } else {
          for (const [k, v] of Object.entries(wePayload)) if (!Object.prototype.hasOwnProperty.call(prevWe, k) || prevWe[k] !== v) previewProps[k] = v;
        }
        if (Object.keys(previewProps).length > 0) {
          livePreviewResult = await weBridge.applyPropertiesDebounced(item.id, previewProps, { delayMs: input.delayMs ?? 100, persist: false, windowTitle: input.windowTitle || br?.windowTitle });
        }
      }
      return buildPropsMutationResp(item.id, parsed, normalized, 'prism', savedEntry.hasWeNativeOverrides, savedEntry.weNativeMonitor, livePreviewResult);
    }

    if (act === 'we-scene-render' || act === 'we-scene-switch-mode' || act === 'we-scene-render-status' || act === 'we-scene-apply-baked') {
      return handleBakeAction(act, input, { cfg, hookTheme, hostTheme, resolveTargetSlot, isActiveSlot, notifyBroadcast });
    }

    const validateControlTarget = (br, allowRecovery = false) => {
      const activeLive = typeof getLiveSceneState === 'function' ? getLiveSceneState() : null;
      const canRecover = allowRecovery && (!br || br.exited) && wgcRunner?.hasPendingHostRecovery?.() === true;
      const recInfo = canRecover ? (wgcRunner.getPendingHostRecoveryInfo?.() || {}) : null;
      if ((!br || br.exited) && !canRecover) {
        return { ok: false, code: 'wgc_not_running', reason: 'wgc_not_running', state: wgcRunner?.getState?.()?.state || 'IDLE' };
      }
      if (input.viewerId !== undefined && (typeof input.viewerId !== 'string' || !input.viewerId.trim() || input.viewerId.length > 128)) {
        return { ok: false, code: 'invalid_params', error: 'viewerId must be a non-empty string' };
      }
      const reqWid = typeof input.workshopId === 'string' ? input.workshopId.trim() : (typeof input.steamId === 'string' ? input.steamId.trim() : '');
      const activeWid = String((canRecover ? recInfo?.workshopId : br?.workshopId) || activeLive?.workshopId || '').trim();
      if (reqWid && activeWid && reqWid !== activeWid) {
        return { ok: false, stale: true, code: 'stale_scene_control', reason: 'workshop_id_mismatch', activeWorkshopId: activeWid };
      }
      const activeSeq = canRecover
        ? (Number(recInfo?.switchSeq) || 0)
        : Math.max(Number(br?.switchSeq) || 0, Number(activeLive?.switchSeq) || 0);
      if (input.switchSeq !== undefined) {
        if (!Number.isSafeInteger(input.switchSeq) || input.switchSeq <= 0) {
          return { ok: false, code: 'invalid_params', error: 'switchSeq must be a positive safe integer' };
        }
        if (activeSeq > 0 && input.switchSeq !== activeSeq) {
          return {
            ok: false,
            stale: true,
            code: 'stale_scene_control',
            reason: input.switchSeq < activeSeq ? 'switch_seq_stale' : 'switch_seq_mismatch',
            activeSwitchSeq: activeSeq,
          };
        }
      } else if (activeSeq > 0) {
        return { ok: false, stale: true, code: 'stale_scene_control', reason: 'switch_seq_required', activeSwitchSeq: activeSeq };
      }
      return null;
    };

    if (act === 'we-scene-pause') {
      if (typeof input.paused !== 'boolean') {
        return { ok: false, code: 'invalid_params', error: 'paused must be a boolean' };
      }
      if (!wgcRunner || typeof wgcRunner.setPaused !== 'function') {
        return { ok: false, code: 'wgc_runner_unavailable', error: 'WGC runner is unavailable' };
      }
      const br = wgcRunner.getActiveBridge?.() || null;
      const staleErr = validateControlTarget(br, input.paused === false);
      if (staleErr) return staleErr;
      const reqWid = typeof input.workshopId === 'string' ? input.workshopId.trim() : '';
      const viewerId = typeof input.viewerId === 'string' && input.viewerId.trim() ? input.viewerId.trim() : '';
      const res = await wgcRunner.setPaused(input.paused, {
        standby: input.standby === true,
        release: input.release === true,
        ...(viewerId ? { viewerId } : {}),
        ...(reqWid ? { workshopId: reqWid } : {}),
        ...(Number.isSafeInteger(input.switchSeq) && input.switchSeq > 0 ? { switchSeq: input.switchSeq } : {}),
        ...(typeof input.reason === 'string' && input.reason.trim() ? { reason: input.reason.trim() } : {}),
      });
      if (res?.ok && res.recovered && res.workshopId) {
        const desc = buildLiveSceneDescriptor(res, res.workshopId);
        setLiveSlotState?.(resolveTargetSlot(), desc);
        const pub = typeof toPublicLiveScene === 'function' ? toPublicLiveScene(desc) : desc;
        await notifyBroadcast(typeof getConfigSync === 'function' ? getConfigSync() : cfg);
        return { ...res, liveScene: pub };
      }
      return res;
    }

    if (act === 'we-scene-throttle') {
      if (!Number.isSafeInteger(input.fps) || input.fps < 0) {
        return { ok: false, code: 'invalid_params', error: 'fps must be a non-negative safe integer' };
      }
      if (!wgcRunner || typeof wgcRunner.setThrottle !== 'function') {
        return { ok: false, code: 'wgc_runner_unavailable', error: 'WGC runner is unavailable' };
      }
      const br = wgcRunner.getActiveBridge?.() || null;
      const staleErr = validateControlTarget(br, false);
      if (staleErr) return staleErr;
      const reqWid = typeof input.workshopId === 'string' ? input.workshopId.trim() : '';
      const viewerId = typeof input.viewerId === 'string' && input.viewerId.trim() ? input.viewerId.trim() : '';
      return await wgcRunner.setThrottle({
        fps: input.fps,
        ...(input.throttled !== undefined ? { throttled: Boolean(input.throttled) } : {}),
        ...(viewerId ? { viewerId } : {}),
        ...(reqWid ? { workshopId: reqWid } : {}),
        ...(Number.isSafeInteger(input.switchSeq) && input.switchSeq > 0 ? { switchSeq: input.switchSeq } : {}),
      });
    }

    if (act === 'we-scene-close') {
      if (input.cancelRender === true) { wgcRunner?.cancelBake?.('we_scene_close'); await weBridge.cancelRender(); }
      clearLiveSlotState?.();
      if (wgcRunner && typeof wgcRunner.stopLiveBridge === 'function') return { ok: true, closed: true, ...(await wgcRunner.stopLiveBridge({ closeWeWindow: true })) };
      return weBridge.closeSceneWindow(input.windowTitle);
    }

    return null;
  }

  const reconcileActiveLiveScene = createWeSceneReconciler({
    isDisposed, isTestEnv, hasLiveReconcileMocks, allowMockWgcReady, getConfig, getActiveTheme, normalizeSlotName, getLiveSceneState,
    setLiveSlotState, toPublicLiveScene, getSlotMediaUrl, wgcRunner, weBridge, isSceneDlcInstalled, resolveSteamSceneItem,
    prepareSceneProps, buildProjectMeta, buildLiveSceneDescriptor, stopLiveBridgeClean,
  });

  function clearPending() { pendingApplyByJobId.clear(); }

  return {
    propsStore, isSceneDlcInstalled, isPathUnderRenderedCache, prepareSceneProps, inspectScenePropsAndCache,
    reconcileActiveLiveScene, handleAction, clearPending, invalidatePendingSceneOps,
    getSceneSessionEpoch: () => sceneSessionEpoch, noteViewport, resolveSceneSize,
  };
}
