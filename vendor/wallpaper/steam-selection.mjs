export function createSteamSelectionService(deps = {}) {
  const {
    enqueueWrite, getConfig, getSteamCache, getSwitchEpoch, bumpSwitchEpoch, getConfigSync,
    getActiveTheme, detectEnvironment, resolveItem, isSceneDlcReady, prepareSceneProps,
    getWgcRunner, getWeBridge, getWeSceneRpc, getSteamSlotMediaUrl, getLiveSceneState,
    setLiveSlotState, toPublicLiveScene, stopLiveScene, savePatchUnlocked, log,
    resolveSceneSize, failConfig, getWorkshopId, getValidateOpts,
  } = deps;

  function superseded() {
    return { ok: false, code: 'superseded', superseded: true, config: getConfigSync('dark') };
  }

  async function selectSteamItemUnlocked(payload, hookTheme, envInfo, epoch) {
    const id = getWorkshopId(payload);
    const slotKey = 'dark';
    const config = getConfig();
    const hostTheme = hookTheme || payload.activeTheme || getActiveTheme() || '';
    const willEnable = payload.autoEnable !== false ? true : Boolean(config.enabled);
    const item = resolveItem(getSteamCache(), config.steam?.authorizedRoot || '', id, getValidateOpts());
    if (!item.ok) return failConfig(item.status === 403 ? 'steam-not-authorized' : 'steam-item-not-found', item.error || 'Steam workshop item not available');
    const info = item.internal;
    if (info.type === 'web') return failConfig('steam-web-unsupported', 'Web wallpapers are disabled for security');

    if (info.type === 'scene') {
      if (!isSceneDlcReady()) return failConfig('scene-dlc-required', 'Wallpaper Scene Engine DLC is required', undefined, {
        requiresSceneDlc: true, steamId: id, title: info.title,
      });
      const { diffApplyProps, propsHash, cacheHit } = prepareSceneProps(id, info.projectJsonPath, {
        lang: payload.lang || 'zh-CN', weExe: envInfo?.weExe || '', projectMeta: { projectDir: item.itemRealDir },
      });
      const common = { steamId: id, slot: slotKey, sceneSelected: true, propsHash, hasProperties: Boolean(info.hasProperties) };
      if (!cacheHit && !payload.preferBaked && envInfo && envInfo.supported !== false) {
        if (envInfo.weFound === false) {
          return {
            ok: false, code: 'we_not_found', missingDependency: 'we',
            weFound: false, ffmpegFound: Boolean(envInfo.ffmpegFound), readyToRender: false,
            steamId: id, error: 'Wallpaper Engine is missing', config: getConfigSync(slotKey),
          };
        }
        if (envInfo.ffmpegFound === false) {
          return {
            ok: false, code: 'ffmpeg_not_found', missingDependency: 'ffmpeg',
            weFound: Boolean(envInfo.weFound), ffmpegFound: false, readyToRender: false,
            steamId: id, error: 'FFmpeg executable is missing', config: getConfigSync(slotKey),
          };
        }
      }
      const runner = getWgcRunner();
      let fallbackReason = '';
      if (!payload.preferBaked && runner) {
        const ready = Boolean((envInfo?.supported !== false && (envInfo?.wgcAvailable || runner.isWgcBridgeReady?.()))
          || (runner.isWgcBridgeReady?.() && deps.hasInjectedWgcRunner()));
        if (ready) {
          if (!willEnable) {
            const saved = await savePatchUnlocked({
              enabled: payload.autoEnable !== false ? true : config.enabled,
              slots: { [slotKey]: { mediaType: 'live-scene', source: {
                kind: 'steam', steamId: id, path: info.preview?.realPath || '', mediaType: 'scene',
                sceneId: id, bakedScene: false, scenePendingBake: false,
              } } },
            }, { rotateOnPathChange: true, activeTheme: hostTheme || slotKey, keepLiveScene: false });
            return { ...saved, ...common, bakedScene: false, needsBake: false, engineMode: 'live-wgc', deferredUntilSlotActive: true, previewPath: info.preview?.realPath || '' };
          }
          const liveResult = await runner.startLiveBridge({
            workshopId: id, projectJsonPath: info.projectJsonPath, projectDir: item.itemRealDir || '',
            weExe: envInfo?.weExe, ffmpegExe: envInfo?.ffmpegExe,
            preferredEncoder: envInfo?.preferredEncoder || 'libx264', ...resolveSceneSize(payload), fps: payload.fps || 30,
            savedProps: diffApplyProps, ...(Object.keys(diffApplyProps).length ? { wePayload: diffApplyProps } : {}),
            previewUrl: getSteamSlotMediaUrl(slotKey) || '', windowTitle: payload.windowTitle,
          }).catch((error) => {
            const message = String(error?.message || error || 'wgc_start_exception');
            log?.(`[wallpaper] live-wgc startLiveBridge threw for ${id}: ${message}`);
            return { ok: false, code: 'wgc_start_exception', error: message };
          });
          if (epoch !== getSwitchEpoch()) {
            await runner.stopLiveBridge?.({ closeWeWindow: true, forceCloseWeWindow: true, weExe: envInfo?.weExe || '', standby: false, reason: 'superseded' }).catch(() => {});
            return superseded();
          }
          if (liveResult?.ok) {
            setLiveSlotState(slotKey, { ...liveResult, workshopId: id });
            const liveScene = toPublicLiveScene(getLiveSceneState());
            const saved = await savePatchUnlocked({
              enabled: payload.autoEnable !== false ? true : config.enabled,
              slots: { [slotKey]: { mediaType: 'live-scene', source: {
                kind: 'steam', steamId: id, path: info.preview?.realPath || '', mediaType: 'scene',
                sceneId: id, bakedScene: false, scenePendingBake: false,
              } } },
            }, { rotateOnPathChange: true, activeTheme: hostTheme || slotKey, keepLiveScene: true });
            if (!saved?.ok) { await stopLiveScene({ closeWeWindow: true, forceCloseWeWindow: true, weExe: envInfo?.weExe || '' }); return saved; }
            return { ...saved, ...common, bakedScene: false, needsBake: false, engineMode: 'live-wgc', liveScene, previewPath: info.preview?.realPath || '' };
          }
          if ((liveResult?.code === 'we_not_found' || liveResult?.code === 'ffmpeg_not_found') && !cacheHit) {
            if (willEnable || getLiveSceneState()?.slot === slotKey) {
              await stopLiveScene({
                closeWeWindow: true,
                forceCloseWeWindow: true,
                weExe: envInfo?.weExe || '',
                standby: false,
                reason: liveResult.code,
              });
            }
            return {
              ok: false,
              code: liveResult.code,
              missingDependency: liveResult.code === 'we_not_found' ? 'we' : 'ffmpeg',
              weFound: liveResult.code !== 'we_not_found' && Boolean(envInfo?.weFound),
              ffmpegFound: liveResult.code !== 'ffmpeg_not_found' && Boolean(envInfo?.ffmpegFound),
              readyToRender: false,
              steamId: id,
              error: liveResult.error || liveResult.code,
              config: getConfigSync(slotKey),
            };
          }
          fallbackReason = liveResult?.code || 'wgc-rebind-fallback';
          log?.(`[wallpaper] live-wgc fallback to baked-loop for ${id}: code=${liveResult?.code || 'unknown'} error=${liveResult?.error || 'unknown'}`);
        }
      }
      if (willEnable || getLiveSceneState()?.slot === slotKey || fallbackReason) {
        await stopLiveScene({
          closeWeWindow: true,
          forceCloseWeWindow: Boolean(fallbackReason),
          weExe: envInfo?.weExe || '',
          standby: false,
          reason: fallbackReason || 'select-other',
        });
      }
      if (cacheHit) {
        const saved = await savePatchUnlocked(deps.bakedSlotPatch(slotKey, id, cacheHit.realPath, payload.autoEnable !== false), {
          rotateOnPathChange: true, activeTheme: hostTheme || slotKey,
        });
        return { ...saved, ...common, bakedScene: true, needsBake: false, cached: true, bakedPath: cacheHit.realPath };
      }
      if (info.preview?.realPath) {
        const saved = await savePatchUnlocked({
          enabled: payload.autoEnable !== false ? true : config.enabled,
          slots: { [slotKey]: { mediaType: 'scene', source: {
            kind: 'steam', steamId: id, path: info.preview.realPath, mediaType: 'scene', sceneId: id,
            scenePendingBake: true, bakedScene: false,
          } } },
        }, { rotateOnPathChange: true, activeTheme: hostTheme || slotKey });
        return { ...saved, ...common, needsBake: true, bakedScene: false, scenePendingBake: true };
      }
      return { ok: true, ...common, needsBake: true, bakedScene: false, scenePendingBake: true, config: getConfigSync(slotKey) };
    }

    if (willEnable || getLiveSceneState()?.slot === slotKey) {
      await stopLiveScene({ closeWeWindow: true, standby: false, reason: 'select-other' });
    }
    const chosen = info.type === 'video' && info.video ? info.video : (info.preview || null);
    const coverOnly = !(info.type === 'video' && info.video) && Boolean(info.preview);
    if (!chosen?.realPath) return failConfig('steam-item-unplayable', 'Selected Steam workshop item has no playable video or preview image');
    const saved = await savePatchUnlocked({
      enabled: payload.autoEnable !== false ? true : config.enabled,
      slots: { [slotKey]: { source: { kind: 'steam', steamId: id, path: chosen.realPath, ...(coverOnly ? { coverOnly: true } : {}) } } },
    }, { rotateOnPathChange: true, activeTheme: hostTheme || slotKey });
    return { ...saved, steamId: id, slot: slotKey, coverOnly };
  }

  function selectSteamItem(payload = {}, hookTheme = '') {
    const epoch = bumpSwitchEpoch();
    const id = getWorkshopId(payload);
    const item = resolveItem(getSteamCache(), getConfig().steam?.authorizedRoot || '', id, getValidateOpts());
    if (!item.ok) return Promise.resolve(failConfig(item.status === 403 ? 'steam-not-authorized' : 'steam-item-not-found', item.error || 'Steam workshop item not available'));
    const needsEnvironment = item.internal.type === 'scene' && !payload.preferBaked && getWgcRunner();
    const envRequest = needsEnvironment ? detectEnvironment(false).catch(() => null) : Promise.resolve(null);
    return Promise.resolve(envRequest).then((envInfo) => {
      if (epoch !== getSwitchEpoch()) return superseded();
      return enqueueWrite(() => {
        if (epoch !== getSwitchEpoch()) return superseded();
        return selectSteamItemUnlocked(payload, hookTheme, envInfo, epoch);
      });
    });
  }

  function selectRecent(payload = {}, hookTheme = '') {
    const epoch = bumpSwitchEpoch();
    return enqueueWrite(() => {
      if (epoch !== getSwitchEpoch()) return superseded();
      const id = String(payload.id || '').trim();
      if (!deps.isRecentId(id)) return failConfig('invalid-recent-id', 'Invalid recent media ID');
      const config = getConfig();
      const entry = (config.library?.recent || []).find((item) => item.id === id);
      if (!entry?.path) return failConfig('recent-not-found', 'Recent media entry not found');
      const slotKey = 'dark';
      const hostTheme = deps.resolveHostTheme(payload, hookTheme);
      return savePatchUnlocked({ slot: slotKey, mediaPath: entry.path, enabled: payload.autoEnable !== false ? true : config.enabled }, {
        rotateOnPathChange: true, activeTheme: hostTheme || slotKey,
      });
    });
  }

  return { selectSteamItem, selectRecent };
}
