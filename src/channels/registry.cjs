// 声明式多通道微内核注册表（全仓 26 通道唯一真相源：CHANNEL_REGISTRY / 磁盘缓存格式 / 探针片段 / 打包清单 / 预算报表）
'use strict';

const { reconcileConfigAliases } = require('../config/schema.cjs');
const { buildPageHealthProbeExpression: buildHealthProbe } = require('./channel-health-probe.cjs');
const {
  PERIODIC_PICKER_MODULE_FILES,
  PERIODIC_PICKER_2D_MODULE_FILES,
  resolvePeriodicPickerMode,
  shouldEnableSuggester,
  shouldEnableWorkbenchEnhancer,
  CHANNEL_STATIC_SPECS,
  CHANNEL_CACHE_NAMES,
  CHANNEL_CACHE_FORMAT_MAP,
  RUNTIME_TIER_CHANNEL_IDS,
} = require('./channel-specs.cjs');

// 从 CHANNEL_REGISTRY 声明式 probeExpr 自动拼装整页健康探针表达式（零手工复制粘贴）
function buildPageHealthProbeExpression(specs = CHANNEL_STATIC_SPECS) {
  return buildHealthProbe(specs);
}

function createChannelRegistry({ builders, readConfig, teardownMap = null }) {
  const alwaysEnabled = () => true;
  const specMap = new Map(CHANNEL_STATIC_SPECS.map((s) => [s.id, s]));

  const bindEntry = (id, shouldEnable, build, buildForReport) => {
    const spec = specMap.get(id);
    const resolvedShouldEnable =
      typeof shouldEnable === 'function'
        ? shouldEnable
        : (cfg) => spec.defaultShouldEnable(cfg && typeof cfg === 'object' ? reconcileConfigAliases(cfg) : readConfig());
    const teardownExpr =
      (teardownMap && teardownMap[id]) ||
      (builders && spec.fields.cdpRemoveConst && builders[spec.fields.cdpRemoveConst]) ||
      '';
    return Object.freeze({
      ...spec,
      shouldEnable: resolvedShouldEnable,
      build,
      teardown: teardownExpr,
      _buildForReport: buildForReport || ((cfg, opts) => build(cfg, opts)),
    });
  };

  const CHANNEL_REGISTRY = Object.freeze([
    bindEntry(
      'omni',
      null,
      builders.buildOmniClientExpression,
      (_cfg, opts) => builders.buildOmniClientExpression(null, null, opts)
    ),
    bindEntry(
      'sidebar',
      null,
      builders.buildSidebarStudioExpression,
      (cfg, opts) => builders.buildSidebarStudioExpression(null, null, { ...(opts || {}), config: cfg })
    ),
    bindEntry('hostI18n', builders.shouldEnableHostI18n, builders.buildHostI18nExpression, (cfg, opts) => builders.buildHostI18nExpression(cfg, null, opts)),
    bindEntry('swarmI18n', builders.shouldEnableSwarmI18n, builders.buildSwarmI18nExpression, (cfg, opts) => builders.buildSwarmI18nExpression(cfg, null, opts)),
    bindEntry('thought', builders.shouldEnableThought, builders.buildThoughtExpression),
    bindEntry('inlineDiff', builders.shouldEnableInlineDiff, builders.buildInlineDiffInjectExpression),
    bindEntry('wallpaper', builders.shouldEnableWallpaper, builders.buildWallpaperExpression),
    bindEntry('periodicPicker', builders.shouldEnablePeriodicPicker, builders.buildPeriodicPickerExpression),
    bindEntry('settings', alwaysEnabled, builders.buildSettingsChannelExpression),
    bindEntry('mascot', builders.shouldEnableMascot, builders.buildMascotChannelExpression),
    bindEntry('mascotBond', builders.shouldEnableMascotBond, builders.buildMascotBondChannelExpression),
    bindEntry('suggester', builders.shouldEnableSuggester, builders.buildSuggesterExpression),
    bindEntry('homeStudio', builders.shouldEnableHomeStudio, builders.buildHomeStudioChannelExpression),
    bindEntry('telemetry', builders.shouldEnableTelemetry, builders.buildTelemetryChannelExpression),
    bindEntry('effortSlider', builders.shouldEnableEffortSlider, builders.buildEffortSliderChannelExpression),
    bindEntry('workbenchEnhancer', builders.shouldEnableWorkbenchEnhancer, builders.buildWorkbenchEnhancerChannelExpression),
    bindEntry('contextMenu', builders.shouldEnableContextMenu, builders.buildContextMenuChannelExpression),
    bindEntry('projectPartitions', builders.shouldEnableProjectPartitions, builders.buildProjectPartitionsExpression),
    bindEntry('sidePanelVtabs', builders.shouldEnableSidePanelVtabs, builders.buildSidePanelVtabsChannel),
    bindEntry('customAssets', builders.shouldEnableCustomAssets, builders.buildCustomAssetsChannel),
    bindEntry('prismDock', alwaysEnabled, builders.buildPrismDockExpression),
    bindEntry('visualAccents', builders.shouldEnableVisualAccents, builders.buildVisualAccentsExpression),
    bindEntry('promptEnhancer', builders.shouldEnablePromptEnhancer, builders.buildPromptEnhancerChannel),
    bindEntry('contextGuard', builders.shouldEnableContextGuard, builders.buildContextGuardChannel),
    bindEntry('composerDrafts', builders.shouldEnableComposerDrafts, builders.buildComposerDraftsChannel),
    bindEntry('hostPerf', builders.shouldEnableHostPerf, builders.buildHostPerfChannel),
    bindEntry('codexFlow', builders.shouldEnableCodexFlow, builders.buildCodexFlowChannel),
    bindEntry('sideStage', builders.shouldEnableSideStage, builders.buildSideStageChannel),
    bindEntry('nativeSkin', builders.shouldEnableNativeSkin, builders.buildNativeSkinChannel),
    bindEntry('themePack', builders.shouldEnableThemePack, builders.buildThemePackChannel),
    bindEntry('projectGit', alwaysEnabled, builders.buildProjectGitChannelExpression),
  ]);

  const registryById = new Map(CHANNEL_REGISTRY.map((ch) => [ch.id, ch]));
  const findChannel = (id) => (typeof id === 'string' && id ? registryById.get(id) || null : null);
  const getChannelsByTier = (tier) => CHANNEL_REGISTRY.filter((ch) => ch.tier === tier);
  const getChannelsByInjectMode = (injectMode) => CHANNEL_REGISTRY.filter((ch) => ch.injectMode === injectMode);
  const getChannelDescriptors = () =>
    CHANNEL_REGISTRY.map((ch) => ({
      id: ch.id,
      cacheKey: ch.cacheKey,
      channelNumber: ch.channelNumber,
      order: ch.order,
      tier: ch.tier,
      injectMode: ch.injectMode,
      label: ch.label,
      mountGlobal: ch.mountGlobal,
      probeKey: ch.probeKey,
      configKeys: [...ch.configKeys],
      files: [...ch.files],
      budgetBytes: ch.budgetBytes,
      hasTeardown: typeof ch.teardown === 'string' && ch.teardown.length > 0,
    }));

  function getChannelBudgetReport(config = null, opts = null) {
    const cfg = config && typeof config === 'object' ? reconcileConfigAliases(config) : readConfig();
    const buildOpts = opts && typeof opts === 'object' ? opts : { noDiskCache: true };
    const channels = [];
    const overBudgetChannels = [];
    let totalBytes = 0;
    let totalBudgetBytes = 0;

    for (const ch of CHANNEL_REGISTRY) {
      const enabled = Boolean(ch.shouldEnable(cfg));
      const expr = enabled ? String(ch._buildForReport(cfg, buildOpts) || '') : '';
      const bytes = Buffer.byteLength(expr, 'utf8');
      const withinBudget = bytes <= ch.budgetBytes;
      totalBytes += bytes;
      totalBudgetBytes += ch.budgetBytes;
      if (!withinBudget) overBudgetChannels.push(ch.id);
      channels.push({
        id: ch.id,
        channelNumber: ch.channelNumber,
        label: ch.label,
        enabled,
        bytes,
        budgetBytes: ch.budgetBytes,
        withinBudget,
        files: [...ch.files],
        configKeys: [...ch.configKeys],
      });
    }

    return { ok: overBudgetChannels.length === 0, totalBytes, totalBudgetBytes, overBudgetChannels, channels };
  }

  return {
    CHANNEL_REGISTRY,
    CHANNEL_CACHE_NAMES,
    RUNTIME_TIER_CHANNEL_IDS,
    buildPageHealthProbeExpression,
    findChannel,
    getChannelsByTier,
    getChannelsByInjectMode,
    getChannelDescriptors,
    getChannelBudgetReport,
  };
}

module.exports = {
  PERIODIC_PICKER_MODULE_FILES,
  PERIODIC_PICKER_2D_MODULE_FILES,
  resolvePeriodicPickerMode,
  shouldEnableSuggester,
  shouldEnableWorkbenchEnhancer,
  CHANNEL_STATIC_SPECS,
  CHANNEL_CACHE_NAMES,
  CHANNEL_CACHE_FORMAT_MAP,
  RUNTIME_TIER_CHANNEL_IDS,
  buildPageHealthProbeExpression,
  createChannelRegistry,
};
