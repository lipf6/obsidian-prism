// Obsidian Prism — Single-Slot Wallpaper Mode State Snapshot Builder
export function createWallpaperStateSnapshots(deps = {}) {
  const {
    getConfig, getLiveSceneState, toPublicLiveScene, slotMedia, streamCtrl,
    getMediaError, getPlatform, getValidateOpts, getSchemaVersion, getConfigPresets,
    getSlotFields, getSteamSummary,
  } = deps;

  function getDiagnostics() {
    const validateOpts = getValidateOpts();
    return {
      schemaVersion: getSchemaVersion(), serverRunning: streamCtrl.isRunning(), serverPort: streamCtrl.getPort(),
      rev: streamCtrl.getRev(), mediaError: getMediaError(), platform: getPlatform(),
      maxBlobBytes: validateOpts.maxBlobBytes,
      maxImageBytes: validateOpts.maxImageBytes, maxVideoBytes: validateOpts.maxVideoBytes,
    };
  }

  function getConfigSync() {
    const config = getConfig();
    const liveState = getLiveSceneState();
    const darkSlot = config.slots.dark;
    const resolveLiveScene = () => {
      if (!config.enabled || !liveState) return null;
      if (darkSlot?.mediaType === 'live-scene' && darkSlot?.source?.kind === 'steam'
        && darkSlot?.source?.steamId === liveState.workshopId) {
        return toPublicLiveScene(liveState);
      }
      return null;
    };
    const liveScene = resolveLiveScene();
    const media = slotMedia.dark;
    const companions = streamCtrl.getSlotCompanionUrls('dark');
    const darkMeta = (!media && !liveScene) ? null : {
      mediaType: liveScene ? 'live-scene' : media.mediaType,
      ...(media ? { mimeType: media.mimeType, size: media.size } : {}),
      companionFgUrl: companions.companionFgUrl,
      companionDepthUrl: companions.companionDepthUrl,
      ...(liveScene ? { liveScene, previewUrl: streamCtrl.getSlotMediaUrl('dark') || '' } : {}),
      ...(!liveScene && (media?.isBakedSceneVideo || darkSlot?.source?.bakedScene) ? { isBakedSceneVideo: true, bakedScene: true } : {}),
      ...(!liveScene && (media?.scenePendingBake || darkSlot?.source?.scenePendingBake) ? { scenePendingBake: true } : {}),
    };
    const darkUrl = streamCtrl.getSlotMediaUrl('dark');
    const mediaPath = config.mediaPath || '';
    const recipes = {};
    for (const key of Object.keys(config.mediaRecipes || {})) {
      const value = config.mediaRecipes[key];
      if (getConfigPresets().isValidMediaRecipeKey(key) && value && typeof value === 'object' && !Array.isArray(value)) {
        recipes[key] = { ...value };
      }
    }
    return {
      version: 1, schemaVersion: getSchemaVersion(), singleSlotMigrated: Boolean(config.singleSlotMigrated),
      enabled: Boolean(config.enabled), preWallpaperTheme: config.preWallpaperTheme || '',
      syncLightDarkSlot: Boolean(config.syncLightDarkSlot),
      adaptiveTint: config.adaptiveTint !== false, activeSlotKey: 'dark', effectiveSlotKey: 'dark',
      pauseOnBlur: Boolean(config.pauseOnBlur), peekHotkey: config.peekHotkey || 'Alt+Shift+P',
      mediaPath, path: mediaPath,
      mediaType: darkMeta?.mediaType || config.mediaType || '',
      mediaUrl: darkUrl ? streamCtrl.buildMediaUrl() : '',
      opacity: config.opacity,
      blurPx: config.blurPx,
      dimOverlay: config.dimOverlay,
      convOverlay: config.convOverlay ?? null,
      fit: config.fit,
      slotMediaUrls: { dark: darkUrl, light: '' },
      slotMediaMeta: { dark: darkMeta, light: null },
      ...(liveScene ? { liveScene } : {}),
      steam: { authorizedRoot: config.steam?.authorizedRoot || '', filter: config.steam?.filter || 'all' },
      library: {
        recent: (config.library?.recent || []).map((entry) => ({ ...entry })),
        favorites: [...(config.library?.favorites || [])],
      },
      slots: {
        dark: { ...darkSlot, source: { ...darkSlot.source }, advanced: { ...darkSlot.advanced } },
        light: { ...config.slots.light, source: { ...config.slots.light.source }, advanced: { ...config.slots.light.advanced } },
      },
      mediaRecipes: recipes,
      mediaPresets: getConfigPresets().cloneMediaPresetsMap(config.mediaPresets),
      rev: streamCtrl.getRev(), serverRunning: streamCtrl.isRunning(), mediaError: getMediaError(),
      configMutSeq: deps.getMutationSeq(), configMutEpoch: typeof deps.getMutationEpoch === 'function' ? deps.getMutationEpoch() : '', switchEpoch: deps.getSwitchEpoch(),
    };
  }

  function getStateSync() {
    const config = getConfigSync();
    return {
      ok: true, config, activeTheme: 'dark', ...getSlotFields(config), steam: getSteamSummary(),
      diagnostics: getDiagnostics(), serverRunning: config.serverRunning,
      configMutSeq: deps.getMutationSeq(), configMutEpoch: typeof deps.getMutationEpoch === 'function' ? deps.getMutationEpoch() : '', switchEpoch: deps.getSwitchEpoch(),
    };
  }

  return { getDiagnostics, getConfigSync, getStateSync };
}
