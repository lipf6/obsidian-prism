// Ch7/Ch8 声明式文件清单与共享探针/开关辅助（拆自 channel-specs.cjs 保 40 KB 上限）
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT_DIR = path.resolve(__dirname, '..', '..');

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

module.exports = {
  WALLPAPER_L0_CANDIDATE_FILES,
  WALLPAPER_CHANNEL_FILES,
  PERIODIC_PICKER_MODULE_FILES,
  PERIODIC_PICKER_2D_MODULE_FILES,
  PERIODIC_PICKER_ALL_MODULE_FILES,
  shouldEnableSuggester,
  shouldEnableWorkbenchEnhancer,
  gExpr,
  stdProbe,
};
