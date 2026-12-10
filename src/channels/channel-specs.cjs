// 声明式多通道静态规格表（Ch2~Ch26 通道元数据唯一真相源，供 registry.cjs 装配与门禁预算校验）
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { defineSpec, resolveChannelLocaleSig, resolvePeriodicPickerMode } = require('./channel-spec.cjs');

const REPO_ROOT_DIR = path.resolve(__dirname, '..', '..');

// Ch7 Wallpaper L0 声明文件列表（settings-ui-i18n.js 存在时自动并入，未合并时优雅回退两文件确保单分支门禁全绿）
const WALLPAPER_L0_CANDIDATE_FILES = Object.freeze([
  'vendor/wallpaper/wallpaper-client.js',
  'vendor/wallpaper/settings-ui-i18n.js',
  'vendor/wallpaper/wallpaper-settings-ui.js',
]);
const WALLPAPER_CHANNEL_FILES = Object.freeze(
  WALLPAPER_L0_CANDIDATE_FILES.filter(
    (rel) => rel !== 'vendor/wallpaper/settings-ui-i18n.js' || fs.existsSync(path.join(REPO_ROOT_DIR, rel))
  )
);

// Ch8 3D 元素周期表模块文件清单（唯一声明源，打破 registry <-> builders-studio 环依赖）
const PERIODIC_PICKER_MODULE_FILES = Object.freeze([
  'pbr-grain-assets.js',
  'audio-fx.js',
  'model-catalog.js',
  'host-bridge.js',
  'orch-live-badge.js',
  'oled-cyber-screen.js',
  'keyboard-3d-gl.js',
  'bento-ui.js',
  'periodic-picker.js',
]);

// Ch8 低功耗 2D 标准元素周期表模块文件清单（默认模式，0 WebGL2 / 0 AudioContext）
const PERIODIC_PICKER_2D_MODULE_FILES = Object.freeze([
  'model-catalog.js',
  'host-bridge.js',
  'orch-live-badge.js',
  'periodic-2d-style.js',
  'periodic-2d-view.js',
  'periodic-2d-sync.js',
  'periodic-2d-picker.js',
]);

const PERIODIC_PICKER_ALL_MODULE_FILES = Object.freeze([
  ...new Set([...PERIODIC_PICKER_MODULE_FILES, ...PERIODIC_PICKER_2D_MODULE_FILES]),
]);

function shouldEnableSuggester(cfg) {
  const hidden = Array.isArray(cfg?.hiddenDockTabs) ? cfg.hiddenDockTabs : String(cfg?.hiddenDockTabs || '').split(',');
  return cfg?.features?.ai !== false && !hidden.includes('ai');
}

function shouldEnableWorkbenchEnhancer(cfg) {
  if (cfg?.workbenchEnhancer === 'off' || cfg?.workbenchEnhancer === false) return false;
  return !(
    cfg?.sidebarRestyle === false &&
    (cfg.sidebarNavFold === 'off' || cfg.sidebarNavFold === false) &&
    (cfg.scrollBottomMotion === 'instant' || cfg.scrollBottomMotion === 'off') &&
    ['off', 'subtle', 'minimal'].includes(cfg.motionLevel)
  );
}

const gExpr = (g) => `(window.${g} || globalThis.${g})`;
const stdProbe = (hasKey, hashKey, g, extra = '') => [
  `${hasKey}: Boolean(${gExpr(g)}${extra ? ` && ${extra.replace(/\$g/g, gExpr(g))}` : ''})`,
  `${hashKey}: String(${gExpr(g)}?.__prismCodeHash || '')`,
];

// 静态元数据清单（全部 26 条延迟/按需通道 Ch2~Ch26 唯一真相源）
const CHANNEL_STATIC_SPECS = Object.freeze([
  defineSpec({
    id: 'omni', cacheFormat: 'minCode', channelNumber: 2, order: 20, tier: 'core', topLevelPack: true,
    label: 'Omni File Viewer', configKeys: ['omniModule', 'linkTarget'],
    files: ['vendor/omni-viewer/omni-client.js'], mountGlobal: '__agPrismOmni', bindingConst: 'OMNI_BINDING',
    probeHashKey: '', probeExtraKeys: ['hasOmniBridge', 'hasOmniServerMeta'], hashMode: 'none', budgetBytes: 80 * 1024,
    probeLines: [
      "hasOmniBridge: Boolean(window.__agPrismOmniBridge && typeof window.__agPrismOmniBridge.call === 'function')",
      'hasOmniServerMeta: Boolean(window.__agPrismOmniServerMeta && window.__agPrismOmniServerMeta.baseUrl && window.__agPrismOmniServerMeta.token)',
      'hasOmni: Boolean(window.__agPrismOmni)',
      'omniMode',
    ],
    fieldOverrides: {
      hashField: '', hashSrcField: '', mountedField: '', sigField: 'lastOmniExpr', scriptSigField: 'lastOmniExpr',
      bindingAddedField: 'omniBindingAdded',
      probeHashField: '', cdpShouldFn: '', cdpBuildFn: 'buildOmniClientExpression', cdpRemoveConst: 'OMNI_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.omniModule !== 'off' && cfg?.omniModule !== false,
    cfgSig: (cfg) => (cfg?.omniModule === 'off' || cfg?.omniModule === false ? 'off' : String(cfg?.omniModule || 'on')),
  }),
  defineSpec({
    id: 'sidebar', cacheFormat: 'minCode', channelNumber: 3, order: 30, tier: 'addon', topLevelPack: true,
    label: 'Sidebar Studio', configKeys: ['sidebarStudio', 'language'],
    files: ['vendor/sidebar-studio/sidebar-client.js', 'vendor/sidebar-studio/sidebar-i18n.json'], mountGlobal: '__agPrismSidebar', bindingConst: 'SIDEBAR_BINDING',
    probeHashKey: '', probeExtraKeys: ['hasSidebarBridge'], hashMode: 'none', budgetBytes: 144 * 1024,
    probeLines: [
      "hasSidebarBridge: Boolean(window.__agPrismSidebarBridge && typeof window.__agPrismSidebarBridge.call === 'function')",
      'hasSidebar: Boolean(window.__agPrismSidebar)',
      'sidebarMode',
    ],
    fieldOverrides: {
      hashField: '', hashSrcField: '', sigField: '', scriptSigField: '', bindingAddedField: 'sidebarBindingAdded',
      probeHashField: '', cdpShouldFn: '', cdpBuildFn: 'buildSidebarStudioExpression', cdpRemoveConst: 'SIDEBAR_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.sidebarStudio === 'on',
    cfgSig: (cfg) => {
      const mode = cfg?.sidebarStudio === 'on' ? 'on' : 'off';
      if (mode !== 'on') return 'off';
      const lang = resolveChannelLocaleSig(cfg);
      return lang ? `${mode}:${lang}` : mode;
    },
  }),
  defineSpec({
    id: 'hostI18n', cacheFormat: 'runtimeAndDict', channelNumber: 4, order: 40, tier: 'i18n',
    label: 'Host UI Localization', configKeys: ['hostLocalization', 'language'],
    files: ['vendor/host-i18n/reverse-patterns.js', 'vendor/host-i18n/host-i18n-runtime.js', 'vendor/host-i18n/zh-CN.json', 'vendor/host-i18n/tr.json'],
    mountGlobal: '__agPrismHostI18n', respectSkippedByLiveCfg: true, budgetBytes: 560 * 1024,
    probeLines: [
      'hasHostI18n: Boolean(window.__agPrismHostI18n)',
      "hostI18nMode: String(window.__agPrismHostI18n?.getStatus?.()?.mode || '')",
      "hostI18nCodeHash: String(window.__agPrismHostI18n?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      hashField: '', hashSrcField: '', cdpShouldFn: 'shouldEnableHostI18n',
      cdpBuildFn: 'buildHostI18nExpression', cdpRemoveConst: 'HOST_I18N_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: () => false,
    cfgSig: (cfg) => `${cfg?.hostLocalization || 'auto'}:${cfg?.language || cfg?.lang || 'auto'}`,
  }),
  defineSpec({
    id: 'swarmI18n', cacheFormat: 'runtimeAndDict', channelNumber: 4.5, order: 45, tier: 'i18n',
    injectMode: 'oopif-swarm', precompileOnBoot: false,
    label: 'Swarm Board Localization', configKeys: ['hostLocalization', 'language'],
    files: ['vendor/host-i18n/swarm-i18n-runtime.js', 'vendor/host-i18n/swarm-zh-CN.json', 'vendor/host-i18n/swarm-tr.json'],
    mountGlobal: '__agPrismSwarmI18n', probeKey: '', probeHashKey: '', probeExpr: '', budgetBytes: 48 * 1024,
    fieldOverrides: {
      hashSrcField: '', scriptField: '', mountedField: '', sigField: '', scriptSigField: '',
      probeHasField: '', probeHashField: '', cdpShouldFn: 'shouldEnableSwarmI18n',
      cdpBuildFn: 'buildSwarmI18nExpression', cdpRemoveConst: 'SWARM_I18N_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: () => false,
    cfgSig: (cfg) => `${cfg?.hostLocalization || 'auto'}:${cfg?.language || cfg?.lang || 'auto'}`,
  }),
  defineSpec({
    id: 'thought', cacheFormat: 'clientAndUi', channelNumber: 5, order: 50, tier: 'addon', topLevelPack: true,
    label: 'Thought Stream Translator', configKeys: ['thoughtTranslate', 'thoughtTrigger', 'thoughtView'],
    files: [
      'vendor/thought-translator/tool-step-verbs.js',
      'vendor/thought-translator/thought-client.js',
      'vendor/thought-translator/thought-settings-ui.js',
    ],
    mountGlobal: '__agPrismThought', bindingConst: 'THOUGHT_BINDING',
    probeHashKey: '', probeExtraKeys: ['hasThoughtSettingsUi'], hashMode: 'sha256', budgetBytes: 160 * 1024,
    probeLines: [
      'hasThought: Boolean(window.__agPrismThought)',
      'hasThoughtSettingsUi: Boolean(window.__agPrismThoughtSettingsUi)',
    ],
    fieldOverrides: {
      bindingAddedField: 'thoughtBindingAdded',
      probeHashField: '', cdpShouldFn: 'shouldEnableThought',
      cdpBuildFn: 'buildThoughtExpression', cdpRemoveConst: 'THOUGHT_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => {
      const m = typeof cfg?.thoughtTranslate === 'string' ? cfg.thoughtTranslate.trim().toLowerCase() : 'off';
      return Boolean(m && m !== 'off');
    },
    cfgSig: (cfg) => {
      const m = typeof cfg?.thoughtTranslate === 'string' ? cfg.thoughtTranslate.trim().toLowerCase() : 'off';
      return m && m !== 'off' ? `1:${m}` : '';
    },
  }),
  defineSpec({
    id: 'inlineDiff', cacheFormat: 'minCode', channelNumber: 6, order: 60, tier: 'core', topLevelPack: true,
    label: 'Inline Diff Preview', configKeys: ['inlineDiff'], files: ['vendor/inline-diff/inline-diff-client.js'],
    mountGlobal: '__agPrismInlineDiff', bindingConst: 'INLINE_DIFF_BINDING',
    probeHashKey: '', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 56 * 1024,
    probeExpr: 'hasInlineDiff: Boolean(window.__agPrismInlineDiff && !window.__agPrismInlineDiff.getDebugState?.()?.destroyed)',
    fieldOverrides: {
      sigField: 'lastInlineDiffHash', scriptSigField: 'lastInlineDiffScriptHash',
      skippedField: 'inlineDiffSkipped', bindingAddedField: 'inlineDiffBindingAdded',
      probeHashField: '', cdpShouldFn: 'shouldEnableInlineDiff', cdpBuildFn: 'buildInlineDiffInjectExpression', cdpRemoveConst: 'INLINE_DIFF_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.inlineDiff !== 'off' && cfg?.inlineDiff !== false,
    cfgSig: (cfg) => (cfg?.inlineDiff === 'off' || cfg?.inlineDiff === false ? 'off' : 'on'),
  }),
  defineSpec({
    id: 'wallpaper', cacheFormat: 'clientAndUi', channelNumber: 7, order: 70, tier: 'studio', topLevelPack: true,
    label: 'Background Wallpaper Studio',
    files: WALLPAPER_CHANNEL_FILES,
    mountGlobal: '__agPrismWallpaper', bindingConst: 'WALLPAPER_BINDING',
    probeExtraKeys: ['hasWallpaperUi'], tracksSkippedNonHost: true, budgetBytes: 64 * 1024,
    probeLines: [
      'hasWallpaper: Boolean(window.__agPrismWallpaper && !window.__agPrismWallpaper.getDebugState?.()?.destroyed)',
      "hasWallpaperUi: Boolean(typeof window.__prismMountWallpaperUi === 'function')",
      "wallpaperCodeHash: String((window.__agPrismWallpaper || globalThis.__agPrismWallpaper)?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      sigField: 'lastWallpaperHash', scriptSigField: 'lastWallpaperScriptHash',
      skippedField: 'wallpaperSkipped', bindingAddedField: 'wallpaperBindingAdded',
      cdpShouldFn: 'shouldEnableWallpaper', cdpBuildFn: 'buildWallpaperExpression', cdpRemoveConst: 'WALLPAPER_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.features?.wallpaper !== false,
    cfgSig: (cfg) => (cfg?.features?.wallpaper === false ? 'off' : 'on'),
  }),
  defineSpec({
    id: 'periodicPicker', channelNumber: 8, order: 80, tier: 'studio',
    label: 'Periodic Model Picker', configKeys: ['periodicModelPicker', 'effortMemory', 'language'],
    files: [
      'vendor/periodic-picker/periodic-picker-stub.js',
      'vendor/periodic-picker/periodic-i18n-9loc.js',
      ...PERIODIC_PICKER_ALL_MODULE_FILES.map((name) => `vendor/periodic-picker/${name}`),
    ],
    mountGlobal: '__agPrismPeriodicPicker', budgetBytes: 820 * 1024,
    probeLines: [
      "hasPeriodicPicker: Boolean((window.__agPrismPeriodicPicker && window.__agPrismPeriodicPicker.getStatus?.()?.status !== 'destroyed' && window.__agPrismPeriodicPicker.getStatus?.()?.status !== 'off') || (window.__agPrismPeriodicStub && window.__agPrismPeriodicStub.getStatus?.()?.status !== 'destroyed' && window.__agPrismPeriodicStub.getStatus?.()?.status !== 'off'))",
      "periodicPickerCodeHash: String((window.__agPeriodicFullLoaded && window.__agPeriodicStubHash) || window.__agPrismPeriodicPicker?.__prismCodeHash || window.__agPrismPeriodicStub?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      cdpShouldFn: 'shouldEnablePeriodicPicker',
      cdpBuildFn: 'buildPeriodicPickerStubExpression',
      cdpFullBuildFn: 'buildPeriodicPickerExpression',
      cdpRemoveConst: 'PERIODIC_PICKER_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => resolvePeriodicPickerMode(cfg) !== 'off',
    cfgSig: (cfg) => {
      const mode = resolvePeriodicPickerMode(cfg);
      if (mode === 'off') return 'off';
      const memSuffix = cfg?.effortMemory === 'off' || cfg?.effortMemory === false ? ':memOff' : '';
      if (mode !== 'keyboard3d') return `${mode}${memSuffix}`;
      const lang = resolveChannelLocaleSig(cfg);
      return `${lang ? `${mode}:${lang}` : mode}${memSuffix}`;
    },
  }),
  defineSpec({
    id: 'settings', channelNumber: 9, order: 90, tier: 'addon', injectMode: 'on-demand-rpc', precompileOnBoot: false,
    label: 'Settings Panel & Full Locales',
    configKeys: ['language', 'performanceMode', 'ignoreReducedMotion', 'chatFont', 'chatFontCustom', 'codeFont', 'codeFontCustom', 'telemetryQuotaMode', 'homeGlow', 'projectPartitions'],
    files: [
      'src/runtime/i18n-tr-locale.js', 'i18n-locales.js', 'assets/brand-mark-svg.js', 'vendor/clawd-mascot/tavern-atlas-data.js',
      'vendor/clawd-mascot/octopath-stage-webgl.js', 'src/runtime/i18n-ext-beta4.js',
      'settings-panel.js', 'src/runtime/settings-ext-beta4.js',
    ],
    mountGlobal: '__agPrismSettingsPanel', probeKey: 'hasSettingsPanel',
    probeExtraKeys: ['needsSettingsChannel'], budgetBytes: 500 * 1024,
    probeLines: [
      "hasSettingsPanel: Boolean((window.__agPrismSettingsPanel || globalThis.__agPrismSettingsPanel) && window.__agCsLocales && window.__agCsLocales.__isFullLocales && typeof (window.__agPrismSettingsExtBeta4 || globalThis.__agPrismSettingsExtBeta4)?.isSettingButtonMatch === 'function')",
      "hasSettingsDialog: Boolean(document.querySelector('[role=\"dialog\"]') || document.getElementById('ag-cs-settings-sec'))",
      "settingsCodeHash: String((window.__agPrismSettingsPanel || globalThis.__agPrismSettingsPanel)?.__prismCodeHash || '')",
      "needsSettingsChannel: Boolean((document.querySelector('[role=\"dialog\"]') || document.getElementById('ag-cs-settings-sec')) && (!window.__agPrismSettingsPanel || !(window.__agCsLocales && window.__agCsLocales.__isFullLocales) || typeof (window.__agPrismSettingsExtBeta4 || globalThis.__agPrismSettingsExtBeta4)?.isSettingButtonMatch !== 'function'))",
    ],
    fieldOverrides: {
      scriptField: '', mountedField: 'settingsChannelDelivered', sigField: '', scriptSigField: '',
      probeHasField: 'hasSettingsPanel', cdpShouldFn: '',
      cdpBuildFn: 'buildSettingsChannelExpression', cdpRemoveConst: 'SETTINGS_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: () => true,
    cfgSig: () => 'on',
  }),
  defineSpec({
    id: 'mascot', channelNumber: 10, order: 100, tier: 'addon',
    label: 'Dual Mascot Rig', configKeys: ['mascot'], files: ['src/runtime/mascot-hop-transition.js', 'src/runtime/mascot-winter-decor.js', 'dual-mascot-rig.js'],
    mountGlobal: '__agDualMascotRig', budgetBytes: 144 * 1024,
    probeLines: stdProbe('hasMascot', 'mascotCodeHash', '__agDualMascotRig'),
    fieldOverrides: {
      cdpShouldFn: 'shouldEnableMascot', cdpBuildFn: 'buildMascotChannelExpression',
      cdpRemoveConst: 'MASCOT_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.features?.mascot !== false && cfg?.mascot !== 'off' && cfg?.mascot !== false,
    cfgSig: (cfg) => (cfg?.features?.mascot === false || cfg?.mascot === 'off' || cfg?.mascot === false ? 'off' : String(cfg?.mascot || 'crab')),
  }),
  defineSpec({
    id: 'mascotBond', channelNumber: 10.5, order: 105, tier: 'addon', topLevelPack: true,
    label: 'Mascot Bond & Codex UI', configKeys: ['mascot'],
    files: ['src/runtime/mascot-bond-core.js', 'src/runtime/mascot-bond-i18n.js', 'src/runtime/mascot-codex-ui.js'],
    mountGlobal: '__agPrismMascotBond', budgetBytes: 64 * 1024,
    probeLines: stdProbe('hasMascotBond', 'mascotBondCodeHash', '__agPrismMascotBond'),
    fieldOverrides: { cdpShouldFn: 'shouldEnableMascotBond', cdpBuildFn: 'buildMascotBondChannelExpression', cdpRemoveConst: 'MASCOT_BOND_REMOVE_EXPRESSION' },
    defaultShouldEnable: (cfg) => cfg?.features?.mascot !== false && cfg?.mascot !== 'off' && cfg?.mascot !== false,
    cfgSig: (cfg) => (cfg?.features?.mascot === false || cfg?.mascot === 'off' || cfg?.mascot === false ? 'off' : String(cfg?.mascot || 'crab')),
  }),
  defineSpec({
    id: 'suggester', cacheFormat: 'clientAndUi', channelNumber: 11, order: 110, tier: 'addon', topLevelPack: true,
    label: 'Prompt Suggester', configKeys: ['hiddenDockTabs'],
    files: ['vendor/prompt-suggester/suggester-client.js', 'vendor/prompt-suggester/suggester-settings-ui.js'],
    mountGlobal: '__agPrismSuggester', bindingConst: 'SUGGESTER_BINDING',
    probeHashKey: '', probeExtraKeys: ['hasSuggesterUi'], tracksSkippedNonHost: true, budgetBytes: 72 * 1024,
    probeLines: [
      'hasSuggester: Boolean(window.__agPrismSuggester && !window.__agPrismSuggester.getDebugState?.()?.destroyed)',
      "hasSuggesterUi: Boolean(typeof window.__prismMountSuggesterUi === 'function')",
    ],
    fieldOverrides: {
      sigField: 'lastSuggesterHash', scriptSigField: 'lastSuggesterScriptHash',
      skippedField: 'suggesterSkipped', bindingAddedField: 'suggesterBindingAdded',
      probeHashField: '', cdpShouldFn: 'shouldEnableSuggester', cdpBuildFn: 'buildSuggesterExpression', cdpRemoveConst: 'SUGGESTER_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: shouldEnableSuggester,
    cfgSig: (cfg) => shouldEnableSuggester(cfg) ? 'on' : 'off',
  }),
  defineSpec({
    id: 'homeStudio', channelNumber: 12, order: 120, tier: 'studio',
    label: 'Home Studio Dashboard', configKeys: ['homeLayout', 'language'], files: ['usage-core.js', 'src/runtime/home-studio-storage.js', 'src/runtime/home-studio-expand.js', 'home-studio-panel.js'],
    mountGlobal: '__agPrismHomeStudioPanel', probeExtraKeys: ['needsHomeStudioChannel'],
    respectSkippedByLiveCfg: true, budgetBytes: 72 * 1024,
    probeLines: [
      'hasHomeStudio: Boolean(window.__agPrismHomeStudioPanel || globalThis.__agPrismHomeStudioPanel || window.__agHomeStudioPanel || globalThis.__agHomeStudioPanel)',
      "homeStudioCodeHash: String((window.__agPrismHomeStudioPanel || globalThis.__agPrismHomeStudioPanel || window.__agHomeStudioPanel || globalThis.__agHomeStudioPanel)?.__prismCodeHash || '')",
      "needsHomeStudioChannel: Boolean(st?.cfg?.homeLayout === 'studio' && document.querySelector('.agy-home') && !(window.__agPrismHomeStudioPanel || globalThis.__agPrismHomeStudioPanel || window.__agHomeStudioPanel || globalThis.__agHomeStudioPanel))",
    ],
    fieldOverrides: {
      cdpShouldFn: 'shouldEnableHomeStudio', cdpBuildFn: 'buildHomeStudioChannelExpression',
      cdpRemoveConst: 'HOME_STUDIO_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => (cfg?.homeLayout || cfg?.homeMode || 'studio') === 'studio',
    cfgSig: (cfg) => {
      if ((cfg?.homeLayout || cfg?.homeMode || 'studio') !== 'studio') return 'off';
      const lang = resolveChannelLocaleSig({ language: cfg?.language || cfg?.lang });
      return `studio:${lang || 'auto'}`;
    },
  }),
  defineSpec({
    id: 'telemetry', channelNumber: 13, order: 130, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    label: 'Telemetry Bar & Physical Vial',
    configKeys: ['telemetryModule', 'telemetryQuotaMode', 'telemetryMetrics', 'telemetrySpeedCard', 'telemetryCardOrder', 'language'],
    files: [
      'vial-core.js', 'vendor/pulse-dashboard/capsule-skin.js',
      'vendor/pulse-dashboard/telemetry-popover-layout.js', 'vendor/pulse-dashboard/telemetry-speed-card.js',
      'vendor/pulse-dashboard/side-question-cid.js', 'pulse-vial-bridge.js',
      'vendor/pulse-dashboard/inline-fallback.js',
    ],
    mountGlobal: '__agPrismTelemetry', respectSkippedByLiveCfg: true, budgetBytes: 144 * 1024,
    probeLines: stdProbe('hasTelemetry', 'telemetryCodeHash', '__agPrismTelemetry', `${gExpr('__agVialCore')} && ${gExpr('__agCsPulseVialBridge')}`),
    defaultShouldEnable: (cfg) => cfg?.telemetryModule !== 'off' && cfg?.telemetryModule !== false,
    cfgSig: (cfg) => (cfg?.telemetryModule === 'off' || cfg?.telemetryModule === false ? 'off' : String(cfg?.telemetryModule || 'auto')),
  }),
  defineSpec({
    id: 'effortSlider', channelNumber: 14, order: 140, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    // effortMemory 同时供 Ch8 periodicPicker 消费：effortSliderModule==='off' 时不阻断 Ch8 独立使用 effortMemory
    label: 'Reasoning Effort Slider', configKeys: ['effortSliderModule', 'effortMemory'],
    files: ['crystal-prism-core.js', 'src/runtime/orch-crystal-panel.js', 'vendor/effort-slider/model-sync-helper.js', 'vendor/effort-slider/upstream-client.js', 'vendor/effort-slider/slider-coexist.js'],
    mountGlobal: '__agPrismEffortSlider', respectSkippedByLiveCfg: true, budgetBytes: 144 * 1024,
    probeLines: stdProbe('hasEffortSlider', 'effortSliderCodeHash', '__agPrismEffortSlider'),
    defaultShouldEnable: (cfg) => {
      const raw = cfg?.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg?.effortSlider;
      return raw !== 'off' && raw !== false;
    },
    cfgSig: (cfg) => {
      const raw = cfg?.effortSliderModule !== undefined ? cfg.effortSliderModule : cfg?.effortSlider;
      if (raw === 'off' || raw === false) return 'off';
      const mem = cfg?.effortMemory === 'off' || cfg?.effortMemory === false ? 'off' : 'on';
      return `${String(raw || 'auto')}:${mem}`;
    },
  }),
  defineSpec({
    id: 'workbenchEnhancer', channelNumber: 15, order: 150, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    label: 'Workbench Deep-Surface Enhancer',
    configKeys: ['sidebarNavFold', 'scrollBottomMotion', 'sidebarRestyle', 'motionLevel'],
    files: ['src/runtime/host-style-index.js', 'src/runtime/sidebar-motion.js', 'src/runtime/middle-autoscroll.js', 'host-workbench-enhancer.js'], mountGlobal: '__agPrismHostEnhancer',
    respectSkippedByLiveCfg: true, budgetBytes: 72 * 1024,
    probeLines: stdProbe('hasWorkbenchEnhancer', 'workbenchEnhancerCodeHash', '__agPrismHostEnhancer'),
    defaultShouldEnable: shouldEnableWorkbenchEnhancer,
    cfgSig: (cfg) => shouldEnableWorkbenchEnhancer(cfg) ? 'on' : 'off',
  }),
  defineSpec({
    id: 'contextMenu', channelNumber: 16, order: 160, tier: 'runtime', topLevelPack: true, staticRuntimePack: true,
    label: 'Context Menu & /btw Side Chat', configKeys: ['contextMenu', 'language', 'motionLevel'],
    files: ['context-menu-btw.js'], mountGlobal: '__agPrismContextMenu',
    respectSkippedByLiveCfg: true, budgetBytes: 28 * 1024,
    probeLines: stdProbe('hasContextMenu', 'contextMenuCodeHash', '__agPrismContextMenu', '!$g.getState?.()?.destroyed'),
    defaultShouldEnable: (cfg) => cfg?.contextMenu !== false && cfg?.contextMenu !== 'off',
    cfgSig: (cfg) => (cfg?.contextMenu === false || cfg?.contextMenu === 'off' ? 'off' : 'on'),
  }),
  defineSpec({
    id: 'projectPartitions', channelNumber: 17, order: 170, tier: 'addon', topLevelPack: true,
    label: 'Project Partitions 3-Level Hierarchy', configKeys: ['projectPartitions', 'language'],
    files: ['vendor/project-partitions/partitions-ui.js', 'vendor/project-partitions/partitions-host.js', 'vendor/project-partitions/partitions-client.js'],
    mountGlobal: '__agPrismProjectPartitions', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 64 * 1024,
    probeLines: stdProbe('hasProjectPartitions', 'projectPartitionsCodeHash', '__agPrismProjectPartitions', "$g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: {
      skippedField: 'projectPartitionsSkipped',
      bindingAddedField: 'projectPartitionsBindingAdded',
      cdpShouldFn: 'shouldEnableProjectPartitions',
      cdpBuildFn: 'buildProjectPartitionsExpression',
      cdpRemoveConst: 'PROJECT_PARTITIONS_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) => cfg?.projectPartitions === 'on' || cfg?.projectPartitions === true,
    cfgSig: (cfg) => (cfg?.projectPartitions === 'on' || cfg?.projectPartitions === true ? 'on' : 'off'),
  }),
  defineSpec({
    id: 'sidePanelVtabs', channelNumber: 18, order: 180, tier: 'addon', topLevelPack: true,
    label: 'Side Panel Vertical Tabs', configKeys: ['sidePanelVerticalTabs'],
    files: [
      'vendor/side-panel-vtabs/vtabs-constants.js',
      'vendor/side-panel-vtabs/vtabs-dom.js',
      'vendor/side-panel-vtabs/vtabs-dom-actions.js',
      'vendor/side-panel-vtabs/vtabs-fiber.js',
      'vendor/side-panel-vtabs/vtabs-sash.js',
      'vendor/side-panel-vtabs/vtabs-collapsed-ux.js',
      'vendor/side-panel-vtabs/vtabs-motion.js',
      'vendor/side-panel-vtabs/vtabs-controller.js',
      'vendor/side-panel-vtabs/vtabs-layout.css',
      'vendor/side-panel-vtabs/vtabs-layout-cluster.css',
      'vendor/side-panel-vtabs/vtabs-theme.css',
      'vendor/side-panel-vtabs/vtabs-theme-light.css',
    ],
    mountGlobal: '__agPrismSidePanelVtabs', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 112 * 1024,
    probeLines: stdProbe('hasSidePanelVtabs', 'sidePanelVtabsCodeHash', '__agPrismSidePanelVtabs', "!$g.getState?.()?.destroyed && $g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: { skippedField: 'sidePanelVtabsSkipped', cdpShouldFn: 'shouldEnableSidePanelVtabs', cdpBuildFn: 'buildSidePanelVtabsChannel', cdpRemoveConst: 'SIDE_PANEL_VTABS_REMOVE_EXPRESSION' },
    defaultShouldEnable: (cfg) => cfg?.sidePanelVerticalTabs === 'on' || cfg?.sidePanelVerticalTabs === true,
    cfgSig: (cfg) => (cfg?.sidePanelVerticalTabs === 'on' || cfg?.sidePanelVerticalTabs === true ? 'on' : 'off'),
  }),
  defineSpec({
    id: 'customAssets', channelNumber: 19, order: 190, tier: 'addon', topLevelPack: true,
    label: 'Custom CSS & Global UI/Terminal Fonts',
    configKeys: ['customCss', 'uiFont', 'uiFontCustom', 'terminalFont', 'terminalFontCustom', 'chatFont', 'chatFontCustom', 'codeFont', 'codeFontCustom', 'language'],
    files: ['vendor/custom-assets/custom-assets-i18n.js', 'vendor/custom-assets/terminal-font-sync.js', 'vendor/custom-assets/custom-assets-client.js'],
    mountGlobal: '__agPrismCustomAssets', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 48 * 1024,
    probeLines: stdProbe('hasCustomAssets', 'customAssetsCodeHash', '__agPrismCustomAssets', "!$g.getState?.()?.destroyed && $g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: { skippedField: 'customAssetsSkipped', cdpShouldFn: 'shouldEnableCustomAssets', cdpBuildFn: 'buildCustomAssetsChannel', cdpRemoveConst: 'CUSTOM_ASSETS_REMOVE_EXPRESSION' },
    defaultShouldEnable: (cfg) => Boolean(cfg?.customCss === 'on' || cfg?.customCss === true || (typeof cfg?.uiFont === 'string' && cfg.uiFont.trim() !== '' && cfg.uiFont.trim() !== 'default') || (typeof cfg?.terminalFont === 'string' && cfg.terminalFont.trim() !== '' && cfg.terminalFont.trim() !== 'default')),
    cfgSig: (cfg) => {
      const cssOn = cfg?.customCss === 'on' || cfg?.customCss === true;
      const ui = typeof cfg?.uiFont === 'string' && cfg.uiFont.trim() ? cfg.uiFont.trim() : 'default';
      const term = typeof cfg?.terminalFont === 'string' && cfg.terminalFont.trim() ? cfg.terminalFont.trim() : 'default';
      return !cssOn && ui === 'default' && term === 'default' ? 'off' : `${cssOn ? 1 : 0}:${ui}:${cfg?.uiFontCustom || ''}:${term}:${cfg?.terminalFontCustom || ''}:${resolveChannelLocaleSig(cfg)}`;
    },
  }),
  defineSpec({
    id: 'prismDock', channelNumber: 20, order: 200, tier: 'core', topLevelPack: true,
    label: 'Unified Prism Dock & Settings Studio',
    configKeys: ['language', 'themeOverride', 'themeId', 'showDownloadableContent', 'hiddenDockTabs', 'prismDockPinned'],
    files: [
      'vendor/prism-dock/dock-shell.js',
      'vendor/prism-dock/dock-tokens.css',
      'vendor/prism-dock/dock-layout.css',
      'vendor/prism-dock/dock-components.css',
      'vendor/prism-dock/dock-i18n-cjk.js',
      'vendor/prism-dock/dock-i18n-latin.js',
      'vendor/prism-dock/dock-i18n-v2-cjk.js',
      'vendor/prism-dock/dock-i18n-v2-latin.js',
      'vendor/prism-dock/dock-bridges.js',
      'vendor/prism-dock/dock-store.js',
      'vendor/prism-dock/dock-ui-kit.js',
      'vendor/prism-dock/dock-tab-appearance.js',
      'vendor/prism-dock/dock-tab-wallpaper-optics.js',
      'vendor/prism-dock/dock-tab-wallpaper.js',
      'vendor/prism-dock/dock-tab-workspace.js',
      'vendor/prism-dock/dock-tab-mascot.js',
      'vendor/prism-dock/dock-tab-ai-profiles.js',
      'vendor/prism-dock/dock-tab-ai.js',
      'vendor/prism-dock/dock-tab-system-modules.js',
      'vendor/prism-dock/dock-tab-system-about.js',
      'vendor/prism-dock/dock-tab-system.js',
      'src/runtime/theme-toggle.js',
      'vendor/prism-dock/dock-host-trigger.js',
    ],
    mountGlobal: '__agPrismDock', bindingConst: 'PRISM_DOCK_BINDING',
    tracksSkippedNonHost: true, budgetBytes: 288 * 1024,
    probeLines: [
      'hasPrismDock: Boolean(window.__agPrismDock && !window.__agPrismDock.getState?.()?.destroyed)',
      "prismDockCodeHash: String((window.__agPrismDock || globalThis.__agPrismDock)?.__prismCodeHash || '')",
    ],
    fieldOverrides: {
      skippedField: 'prismDockSkipped',
      bindingAddedField: 'prismDockBindingAdded',
      cdpShouldFn: '',
      cdpBuildFn: 'buildPrismDockExpression',
      cdpRemoveConst: 'PRISM_DOCK_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: () => true,
    cfgSig: (cfg) => {
      const lang = resolveChannelLocaleSig(cfg);
      return lang ? `on:${lang}` : 'on';
    },
  }),
  defineSpec({
    id: 'visualAccents', channelNumber: 22, order: 220, tier: 'addon', topLevelPack: true,
    label: 'Visual Accents (Bubble Material & Duotone Permission Icons)',
    configKeys: ['userBubbleStyle', 'permissionIconTone', 'themeOverride', 'palette', 'lightPreset', 'accentTone', 'performanceMode', 'motionLevel'],
    files: ['src/runtime/visual-accents.js'],
    mountGlobal: '__agPrismVisualAccents', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 40 * 1024,
    probeLines: stdProbe('hasVisualAccents', 'visualAccentsCodeHash', '__agPrismVisualAccents', "$g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: {
      skippedField: 'visualAccentsSkipped',
      cdpShouldFn: 'shouldEnableVisualAccents',
      cdpBuildFn: 'buildVisualAccentsExpression',
      cdpRemoveConst: 'VISUAL_ACCENTS_REMOVE_EXPRESSION',
    },
    defaultShouldEnable: (cfg) =>
      cfg?.userBubbleStyle === 'prism' || cfg?.userBubbleStyle === 'aura' || cfg?.permissionIconTone === 'duotone',
    cfgSig: (cfg) => {
      const b = cfg?.userBubbleStyle === 'prism' || cfg?.userBubbleStyle === 'aura' ? cfg.userBubbleStyle : 'classic';
      const p = cfg?.permissionIconTone === 'duotone' ? 'duotone' : 'off';
      return b === 'classic' && p === 'off' ? 'off' : `${b}:${p}`;
    },
  }),
  defineSpec({
    id: 'promptEnhancer', channelNumber: 23, order: 230, tier: 'addon', topLevelPack: true,
    label: 'Prompt Enhancer', configKeys: ['promptEnhancer', 'hiddenDockTabs', 'language', 'motionLevel', 'performanceMode'],
    files: ['vendor/prompt-enhancer/prompt-enhancer-i18n.js', 'vendor/prompt-enhancer/prompt-enhancer-panel.js', 'vendor/prompt-enhancer/prompt-enhancer-client.js'],
    mountGlobal: '__agPrismPromptEnhancer', bindingConst: 'PROMPT_ENHANCER_BINDING', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 64 * 1024,
    probeLines: stdProbe('hasPromptEnhancer', 'promptEnhancerCodeHash', '__agPrismPromptEnhancer', "!$g.getDebugState?.()?.destroyed && $g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: { skippedField: 'promptEnhancerSkipped', bindingAddedField: 'promptEnhancerBindingAdded', cdpShouldFn: 'shouldEnablePromptEnhancer', cdpBuildFn: 'buildPromptEnhancerChannel', cdpRemoveConst: 'PROMPT_ENHANCER_REMOVE_EXPRESSION' },
    defaultShouldEnable: (cfg) => Boolean((cfg?.promptEnhancer === 'on' || cfg?.promptEnhancer === true) && shouldEnableSuggester(cfg)),
    cfgSig: (cfg) => ((cfg?.promptEnhancer === 'on' || cfg?.promptEnhancer === true) && shouldEnableSuggester(cfg) ? (resolveChannelLocaleSig(cfg) ? `on:${resolveChannelLocaleSig(cfg)}` : 'on') : 'off'),
  }),
  defineSpec({
    id: 'contextGuard', channelNumber: 24, order: 240, tier: 'addon', topLevelPack: true,
    label: 'Context Guard & Auto-Compact', configKeys: ['contextGuard', 'compactThreshold', 'language', 'motionLevel', 'performanceMode'],
    files: ['vendor/context-guard/context-guard-i18n.js', 'vendor/context-guard/context-guard-shield.js', 'vendor/context-guard/context-guard-client.js'],
    mountGlobal: '__agPrismContextGuard', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 64 * 1024,
    probeLines: stdProbe('hasContextGuard', 'contextGuardCodeHash', '__agPrismContextGuard', "!$g.getDebugState?.()?.destroyed && $g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: { skippedField: 'contextGuardSkipped', cdpShouldFn: 'shouldEnableContextGuard', cdpBuildFn: 'buildContextGuardChannel', cdpRemoveConst: 'CONTEXT_GUARD_REMOVE_EXPRESSION' },
    defaultShouldEnable: (cfg) => cfg?.contextGuard === 'on' || cfg?.contextGuard === true,
    cfgSig: (cfg) => (cfg?.contextGuard === 'on' || cfg?.contextGuard === true ? `on:${String(cfg?.compactThreshold || '80')}:${resolveChannelLocaleSig(cfg)}` : 'off'),
  }),
  defineSpec({
    id: 'composerDrafts', channelNumber: 25, order: 250, tier: 'addon', topLevelPack: true,
    label: 'Composer Draft Persistence', configKeys: ['composerDrafts', 'language'],
    files: ['vendor/composer-drafts/composer-drafts-dom.js', 'vendor/composer-drafts/composer-drafts-client.js'],
    mountGlobal: '__agPrismComposerDrafts', bindingConst: 'COMPOSER_DRAFTS_BINDING',
    respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 32768,
    probeLines: stdProbe('hasComposerDrafts', 'composerDraftsCodeHash', '__agPrismComposerDrafts', "!$g.getDebugState?.()?.destroyed && $g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: { skippedField: 'composerDraftsSkipped', bindingAddedField: 'composerDraftsBindingAdded', cdpShouldFn: 'shouldEnableComposerDrafts', cdpBuildFn: 'buildComposerDraftsChannel', cdpRemoveConst: 'COMPOSER_DRAFTS_REMOVE_EXPRESSION' },
    defaultShouldEnable: (cfg) => cfg?.composerDrafts === 'on' || cfg?.composerDrafts === true,
    cfgSig: (cfg) => (cfg?.composerDrafts === 'on' || cfg?.composerDrafts === true ? (resolveChannelLocaleSig(cfg) ? `on:${resolveChannelLocaleSig(cfg)}` : 'on') : 'off'),
  }),
  defineSpec({
    id: 'hostPerf', channelNumber: 26, order: 260, tier: 'runtime', topLevelPack: true,
    label: 'Antigravity Host Performance Accelerator', configKeys: ['hostPerf', 'motionLevel', 'performanceMode'],
    files: ['src/runtime/host-perf-accelerator.js', 'src/runtime/host-media-reclaim.js'],
    mountGlobal: '__agPrismHostPerf', respectSkippedByLiveCfg: true, tracksSkippedNonHost: true, budgetBytes: 32 * 1024,
    probeLines: stdProbe('hasHostPerf', 'hostPerfCodeHash', '__agPrismHostPerf', "!$g.getDebugState?.()?.destroyed && $g.getStatus?.()?.status !== 'destroyed'"),
    fieldOverrides: { skippedField: 'hostPerfSkipped', cdpShouldFn: 'shouldEnableHostPerf', cdpBuildFn: 'buildHostPerfChannel', cdpRemoveConst: 'HOST_PERF_REMOVE_EXPRESSION' },
    defaultShouldEnable: (cfg) => cfg?.hostPerf !== 'off' && cfg?.hostPerf !== false,
    cfgSig: (cfg) => (cfg?.hostPerf === 'off' || cfg?.hostPerf === false ? 'off' : `on:${String(cfg?.motionLevel || 'ultra')}:${String(cfg?.performanceMode || 'balanced')}`),
  }),
  defineSpec({
    id: 'projectGit', channelNumber: 27, order: 270, tier: 'addon', topLevelPack: true,
    label: 'Project Git Status Badge', configKeys: ['language'],
    files: ['vendor/project-git/project-git-client.js'], mountGlobal: '__agPrismProjectGit',
    budgetBytes: 16 * 1024,
    probeLines: [
      'hasProjectGit: Boolean((window.__agPrismProjectGit || globalThis.__agPrismProjectGit) && !(window.__agPrismProjectGit || globalThis.__agPrismProjectGit).getState?.()?.destroyed)',
      "projectGitCodeHash: String((window.__agPrismProjectGit || globalThis.__agPrismProjectGit)?.__prismCodeHash || '')",
    ],
    fieldOverrides: { cdpShouldFn: '' },
    defaultShouldEnable: () => true,
    cfgSig: () => 'on',
  }),
]);

// 从唯一真相源自动派生：磁盘缓存键清单、缓存格式映射、Runtime 下沉通道 ID 清单
const CHANNEL_CACHE_NAMES = Object.freeze(CHANNEL_STATIC_SPECS.map((s) => s.cacheKey));
const CHANNEL_CACHE_FORMAT_MAP = Object.freeze(
  Object.fromEntries(CHANNEL_STATIC_SPECS.map((s) => [s.cacheKey, s.cacheFormat]))
);
const RUNTIME_TIER_CHANNEL_IDS = Object.freeze(
  CHANNEL_STATIC_SPECS.filter((s) => s.tier === 'runtime').map((s) => s.id)
);

module.exports = {
  WALLPAPER_L0_CANDIDATE_FILES,
  WALLPAPER_CHANNEL_FILES,
  PERIODIC_PICKER_MODULE_FILES,
  PERIODIC_PICKER_2D_MODULE_FILES,
  PERIODIC_PICKER_ALL_MODULE_FILES,
  resolvePeriodicPickerMode,
  shouldEnableSuggester,
  shouldEnableWorkbenchEnhancer,
  CHANNEL_STATIC_SPECS,
  CHANNEL_CACHE_NAMES,
  CHANNEL_CACHE_FORMAT_MAP,
  RUNTIME_TIER_CHANNEL_IDS,
};
