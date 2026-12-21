// Obsidian Prism 模块目录与影响分级静态定义（由 module-lifecycle-service.mjs 消费，保持 <= 800 行 / 40 KB）
import { DLC_PARADIGM_REGISTRY } from '../dlc/dlc-paradigm.mjs';

export const ALLOWED_DOCK_MODULES = Object.freeze(['wallpaper', 'mascot', 'ai']);
export const PROTECTED_CORE_MODULES = Object.freeze(['appearance', 'workspace', 'system']);

export const EMBEDDED_MODULES = Object.freeze({
  telemetry: { configKey: 'telemetryModule', onValue: 'auto', offValue: 'off', tags: ['canvas-gpu', 'host-dom'] },
  periodicModelPicker: { configKey: 'periodicModelPicker', onValue: 'standard', offValue: 'off', tags: ['host-dom'] },
  effortSlider: { configKey: 'effortSliderModule', onValue: 'on', offValue: 'off', tags: ['host-dom'] },
  projectPartitions: { configKey: 'projectPartitions', onValue: 'on', offValue: 'off', tags: ['host-dom'] },
  omniViewer: { configKey: 'omniModule', onValue: 'on', offValue: 'off', tags: ['pure-css'] },
  sidebarStudio: { configKey: 'sidebarStudio', onValue: 'on', offValue: 'off', tags: ['host-dom'] },
  sidePanelVtabs: { configKey: 'sidePanelVerticalTabs', onValue: 'on', offValue: 'off', tags: ['host-dom'] },
  customAssets: {
    configKey: 'customCss',
    onValue: 'on',
    offValue: 'off',
    extraOffDefaults: Object.freeze({ uiFont: 'default', terminalFont: 'default' }),
    tags: ['pure-css'],
  },
  visualAccents: {
    configKey: 'userBubbleStyle',
    onValue: 'prism',
    offValue: 'classic',
    extraOffDefaults: Object.freeze({ permissionIconTone: 'off' }),
    tags: ['pure-css'],
  },
  promptEnhancer: { configKey: 'promptEnhancer', onValue: 'on', offValue: 'off', tags: ['host-dom'] },
  contextGuard: { configKey: 'contextGuard', onValue: 'on', offValue: 'off', tags: ['host-dom'] },
  composerDrafts: { configKey: 'composerDrafts', onValue: 'on', offValue: 'off', tags: ['host-dom'] },
  hostPerf: { configKey: 'hostPerf', onValue: 'on', offValue: 'off', tags: ['host-dom'] },
  codexSuite: {
    configKey: 'codexFlow',
    onValue: 'on',
    offValue: 'off',
    extraOnDefaults: Object.freeze({ sideStage: 'on', nativeSkin: 'on' }),
    extraOffDefaults: Object.freeze({ sideStage: 'off', nativeSkin: 'off' }),
    tags: ['host-dom'],
  },
});

export const DOCK_CATALOG_MODULES = Object.freeze([
  'wallpaper', 'mascot', 'ai', 'periodicModelPicker', 'effortSlider', 'telemetry',
  'sidebarStudio', 'projectPartitions', 'omniViewer',
  'sidePanelVtabs', 'customAssets', 'visualAccents', 'promptEnhancer', 'contextGuard', 'composerDrafts', 'hostPerf', 'codexSuite',
]);

export const MODULE_IMPACT_LEVELS = Object.freeze({
  wallpaper: 'high-gpu',
  mascot: 'medium',
  ai: 'medium',
  periodicModelPicker: 'medium',
  effortSlider: 'light',
  telemetry: 'medium',
  sidebarStudio: 'medium',
  projectPartitions: 'light',
  omniViewer: 'light',
  sidePanelVtabs: 'light',
  customAssets: 'light',
  visualAccents: 'light',
  promptEnhancer: 'medium',
  contextGuard: 'light',
  composerDrafts: 'light',
  hostPerf: 'light',
  codexSuite: 'medium',
});

export const DLC_PARENTS = Object.freeze({
  'wallpaper-scene-engine': 'wallpaper',
  'periodic-keyboard-3d': 'periodicModelPicker',
  'theme-borealis': 'appearance',
});

export const isManageableParentModule = (id) =>
  Boolean(id && (ALLOWED_DOCK_MODULES.includes(id) || Object.hasOwn(EMBEDDED_MODULES, id)));

export const isRegisteredDlcKind = (kind) =>
  typeof kind === 'string' && Object.hasOwn(DLC_PARADIGM_REGISTRY, kind);
