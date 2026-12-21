// 声明式配置单一真相源（L0 契约层，零副作用、零外部依赖）
// 自动派生 DEFAULT_CONFIG、VALIDATORS、validateConfigEntry 与 reconcileConfigAliases。
'use strict';

const STYLE_ID = 'ag-prism-css';
const LEGACY_STYLE_ID = 'ag-claude-style-css';
const SETTING_BINDING = '__agPrismSetting';
const LEGACY_SETTING_BINDING = '__agClaudeStyleSetting';
const OMNI_BINDING = '__agPrismOmniCall';
const SIDEBAR_BINDING = '__agPrismSidebarCall';
const INLINE_DIFF_BINDING = '__agPrismInlineDiffCall';
const WALLPAPER_BINDING = '__agPrismWallpaperCall';
const SUGGESTER_BINDING = '__agPrismSuggestCall';
const PARTITIONS_BINDING = '__agPrismPartitionsCall';
const PRISM_DOCK_BINDING = '__agPrismDockCall';
const PROMPT_ENHANCER_BINDING = '__agPrismPromptEnhancerCall';
const COMPOSER_DRAFTS_BINDING = '__agPrismComposerDraftsRpc';
const CODEX_MEDIA_BINDING = '__agPrismCodexMediaRpc';
const VISUAL_CAPTURE_BINDING = '__agPrismVisualCaptureRpc';
const THEME_ASSET_BINDING = '__agPrismThemeAssetCall';

const CANONICAL_LANG_VALUES = Object.freeze(['auto', 'zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);
const ON_OFF_VALUES = Object.freeze(['on', 'off']);
const AUTO_ON_OFF_VALUES = Object.freeze(['auto', 'on', 'off']);

function normalizeMascotConfigValue(raw) {
  if (typeof raw !== 'string') return null;
  if (raw === 'dual') return 'crab';
  if (raw === 'off' || raw === 'crab' || raw === 'minis' || raw === 'quad' || raw === 'quad-minis') return raw;
  if (!raw.startsWith('r:') || raw.length <= 2) return null;
  const m = /^r:(?:([ckdw][0-4](?:,[ckdw][0-4])*)?(\+m)?)$/.exec(raw);
  if (!m) return null;
  const counts = { c: 0, k: 0, d: 0, w: 0 };
  const seen = new Set();
  let rawTotal = 0;
  let total = 0;
  if (m[1]) {
    for (const tok of m[1].split(',')) {
      const sp = tok[0];
      const cnt = Number(tok.slice(1));
      if (seen.has(sp) || !Number.isInteger(cnt) || cnt < 0 || cnt > 4) return null;
      seen.add(sp);
      rawTotal += cnt;
      const clamped = cnt > 0 ? 1 : 0;
      counts[sp] = clamped;
      total += clamped;
    }
  }
  if (rawTotal > 6 || total > 4) return null;
  const minis = Boolean(m[2]);
  if (total === 0 && !minis) return 'off';
  if (counts.c === 1 && counts.k === 1 && counts.d === 0 && counts.w === 0) return minis ? 'minis' : 'crab';
  if (counts.c === 1 && counts.k === 1 && counts.d === 1 && counts.w === 1) return minis ? 'quad-minis' : 'quad';
  const parts = [];
  for (const sp of ['c', 'k', 'd', 'w']) {
    if (counts[sp] > 0) parts.push(sp + counts[sp]);
  }
  return 'r:' + parts.join(',') + (minis ? '+m' : '');
}

const THEME_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const DOCK_TAB_ORDER = Object.freeze(['wallpaper', 'mascot', 'ai']);
const DEFAULT_FEATURES = Object.freeze({ wallpaper: true, mascot: true, ai: true });
const FRESH_INSTALL_CONFIG_VERSION = 2;

function normalizeThemeId(raw) {
  if (typeof raw !== 'string' || raw.length > 64) return null;
  return THEME_ID_RE.test(raw) ? raw : null;
}

function normalizeHiddenDockTabs(raw) {
  let parts;
  if (Array.isArray(raw)) {
    if (raw.length > 16) return null;
    parts = [];
    for (const item of raw) {
      if (typeof item !== 'string' || item.length > 64 || /[\0\r\n]/.test(item)) return null;
      parts.push(item);
    }
  } else if (typeof raw === 'string') {
    if (raw.length > 64 || /[\0\r\n]/.test(raw)) return null;
    const trimmed = raw.trim();
    if (!trimmed) return '';
    parts = trimmed.split(',');
  } else {
    return null;
  }
  if (parts.length === 0) return '';
  const seen = new Set();
  for (const part of parts) {
    const tok = part.trim();
    if (!tok || !DOCK_TAB_ORDER.includes(tok)) return null;
    seen.add(tok);
  }
  return DOCK_TAB_ORDER.filter((t) => seen.has(t)).join(',');
}

function validateFeaturesConfig(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') return null;
    if (key === 'wallpaper') {
      if (value === true || value === 'on' || value === 'true') out.wallpaper = true;
      else if (value === false || value === 'off' || value === 'false') out.wallpaper = false;
      else return null;
    } else if (key === 'dockWidthPx') {
      if (!Number.isInteger(value) || value < 380 || value > 560) return null;
      out.dockWidthPx = value;
    } else if (typeof value === 'boolean') {
      out[key] = value;
    } else {
      return null;
    }
  }
  return out;
}

// 声明式配置 Schema：保持字段顺序与历史 DEFAULT_CONFIG / VALIDATORS / config.example.json 100% 对齐
const CONFIG_SCHEMA = {
  language: Object.freeze({ type: 'enum', values: CANONICAL_LANG_VALUES, default: 'auto', aliasPair: 'lang', aliasKind: 'string' }),
  lang: Object.freeze({ type: 'enum', values: CANONICAL_LANG_VALUES, default: 'auto', aliasOf: 'language' }),
  palette: Object.freeze({ type: 'enum', values: Object.freeze(['host', 'obsidian', 'warm', 'claude']), default: 'obsidian', legacyMap: Object.freeze({ claude: 'warm' }) }),
  preAstraPalette: Object.freeze({ type: 'enum', values: Object.freeze(['', 'obsidian', 'warm', 'claude']), default: '', legacyMap: Object.freeze({ claude: 'warm' }) }),
  themeOverride: Object.freeze({ type: 'enum', values: Object.freeze(['auto', 'dark', 'light']), default: 'auto' }),
  lightPreset: Object.freeze({ type: 'enum', values: Object.freeze(['crystal', 'alabaster']), default: 'crystal' }),
  darkAuraStyle: Object.freeze({ type: 'enum', values: Object.freeze(['prism', 'neon']), default: 'prism' }),
  motionLevel: Object.freeze({ type: 'enum', values: Object.freeze(['off', 'subtle', 'standard', 'ultra']), default: 'ultra' }),
  performanceMode: Object.freeze({ type: 'enum', values: Object.freeze(['balanced', 'performance', 'quality', 'auto', 'eco']), default: 'balanced', legacyMap: Object.freeze({ auto: 'balanced', eco: 'performance' }) }),
  ignoreReducedMotion: Object.freeze({ type: 'boolean', default: false, stringBoolMode: 'strictOn' }),
  targetFps: Object.freeze({ type: 'enum', values: Object.freeze(['60', '120', '180', 'native']), default: '180' }),
  telemetryModule: Object.freeze({ type: 'enum', values: AUTO_ON_OFF_VALUES, default: 'auto', coerceBoolToOnOff: true }),
  telemetryQuotaMode: Object.freeze({ type: 'enum', values: Object.freeze(['compact', 'both']), default: 'compact' }),
  telemetryPassiveQuotaOnly: Object.freeze({ type: 'boolean', default: false, stringBoolMode: 'notOff', dockOnly: true }),
  effortSliderModule: Object.freeze({ type: 'enum', values: AUTO_ON_OFF_VALUES, default: 'auto', coerceBoolToOnOff: true }),
  effortMemory: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true }),
  periodicModelPicker: Object.freeze({ type: 'enum', values: Object.freeze(['standard', 'keyboard3d', 'off']), default: 'standard', legacyMap: Object.freeze({ on: 'standard', '2d': 'standard', '3d': 'keyboard3d', lowpower: 'standard' }) }),
  thoughtTranslate: Object.freeze({ type: 'enum', values: Object.freeze(['off', 'machine', 'ai']), default: 'off' }),
  thoughtTrigger: Object.freeze({ type: 'enum', values: Object.freeze(['preload', 'expand']), default: 'preload' }),
  homeLayout: Object.freeze({ type: 'enum', values: Object.freeze(['studio', 'classic', 'off']), default: 'studio', aliasPair: 'homeMode', aliasKind: 'string' }),
  homeMode: Object.freeze({ type: 'enum', values: Object.freeze(['studio', 'classic', 'off']), default: 'studio', aliasOf: 'homeLayout' }),
  homeRipple: Object.freeze({ type: 'boolean', default: true, aliasPair: 'ripple', aliasKind: 'boolOnOff' }),
  homeGlow: Object.freeze({ type: 'boolean', default: true, stringBoolMode: 'notOff' }),
  convRipple: Object.freeze({ type: 'enum', values: Object.freeze(['off', 'subtle', 'medium', 'full']), default: 'off' }),
  ripple: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', aliasOf: 'homeRipple' }),
  composerRestyle: Object.freeze({ type: 'boolean', default: true, aliasPair: 'composer', aliasKind: 'boolOnOff' }),
  composer: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', aliasOf: 'composerRestyle' }),
  placeholderStyle: Object.freeze({ type: 'enum', values: Object.freeze(['studio', 'host']), default: 'studio', aliasPair: 'promptStyle', aliasKind: 'string' }),
  promptStyle: Object.freeze({ type: 'enum', values: Object.freeze(['studio', 'host']), default: 'studio', aliasOf: 'placeholderStyle' }),
  mascot: Object.freeze({ type: 'enum', values: Object.freeze(['crab', 'minis', 'quad', 'quad-minis', 'dual', 'off']), default: 'crab', customValidate: normalizeMascotConfigValue }),
  logoInk: Object.freeze({ type: 'enum', values: Object.freeze(['accent', 'foreground']), default: 'accent' }),
  sidebarRestyle: Object.freeze({ type: 'boolean', default: true, aliasPair: 'sidebar', aliasKind: 'boolOnOff' }),
  sidebar: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', aliasOf: 'sidebarRestyle' }),
  sidebarCompact: Object.freeze({ type: 'boolean', default: false, stringBoolMode: 'strictOn' }),
  sidebarNavFold: Object.freeze({ type: 'enum', values: Object.freeze(['off', 'on']), default: 'off', coerceBoolToOnOff: true }),
  projectPartitions: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true }),
  smoothCaret: Object.freeze({ type: 'boolean', default: true, stringBoolMode: 'notOff' }),
  scrollBottomMotion: Object.freeze({ type: 'enum', values: Object.freeze(['smooth', 'instant']), default: 'smooth' }),
  contextMenu: Object.freeze({ type: 'boolean', default: true, stringBoolMode: 'notOff' }),
  accentTone: Object.freeze({ type: 'enum', values: Object.freeze(['follow', 'cobalt', 'iris', 'amber', 'mono']), default: 'follow' }),
  userBubbleStyle: Object.freeze({ type: 'enum', values: Object.freeze(['classic', 'prism', 'aura']), default: 'classic', dockOnly: true }),
  permissionIconTone: Object.freeze({ type: 'enum', values: Object.freeze(['off', 'duotone']), default: 'off', dockOnly: true }),
  cornerStyle: Object.freeze({ type: 'enum', values: Object.freeze(['sharp', 'balanced', 'soft']), default: 'balanced' }),
  chatFont: Object.freeze({ type: 'enum', values: Object.freeze(['default', 'system-sans', 'noto-sans', 'inter', 'harmony', 'custom']), default: 'default' }),
  chatFontCustom: Object.freeze({ type: 'string', default: '', maxLength: 160 }),
  uiFontSize: Object.freeze({ type: 'enum', values: Object.freeze(['default', '12px', '14px', '16px']), default: 'default', dockOnly: true }),
  codeFont: Object.freeze({ type: 'enum', values: Object.freeze(['default', 'jetbrains', 'cascadia', 'sfmono', 'custom']), default: 'default' }),
  codeFontCustom: Object.freeze({ type: 'string', default: '', maxLength: 160 }),
  codeLigatures: Object.freeze({ type: 'boolean', default: false, stringBoolMode: 'strictOn' }),
  ambientIntensity: Object.freeze({ type: 'enum', values: Object.freeze(['0', '35', '70', '100']), default: '100' }),
  darkAura: Object.freeze({ type: 'enum', values: Object.freeze(['subtle', 'balanced', 'vivid']), default: 'subtle' }),
  thoughtView: Object.freeze({ type: 'enum', values: Object.freeze(['immersive', 'bilingual']), default: 'immersive' }),
  omniModule: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true }),
  linkTarget: Object.freeze({ type: 'enum', values: Object.freeze(['builtin', 'external']), default: 'builtin' }),
  sidebarStudio: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true }),
  hostLocalization: Object.freeze({ type: 'enum', values: AUTO_ON_OFF_VALUES, default: 'auto' }),
  autoUpdate: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true }),
  updateChannel: Object.freeze({ type: 'enum', values: Object.freeze(['stable', 'beta']), default: 'stable' }),
  autoArchiveOnExit: Object.freeze({ type: 'boolean', default: false, stringBoolMode: 'strictOn' }),
  pollIntervalMs: Object.freeze({ type: 'integer', default: 2500, min: 500, max: 60000, inValidators: false }),
  configVersion: Object.freeze({ type: 'integer', default: 1, min: 1, max: 10, inValidators: false }),
  autoPromptCdpRelaunch: Object.freeze({ type: 'boolean', optional: true, strictBoolean: true, inValidators: false }),
  autoRelaunchOnBareLaunch: Object.freeze({ type: 'boolean', optional: true, strictBoolean: true, inValidators: false }),
  compatSeeded: Object.freeze({ type: 'boolean', optional: true, strictBoolean: true, inValidators: false }),
  themeId: Object.freeze({ type: 'string', default: 'classic', maxLength: 64, customValidate: normalizeThemeId }),
  themeAutoUpdate: Object.freeze({ type: 'boolean', default: true, stringBoolMode: 'notOff', dockOnly: true }),
  borealisHomePreset: Object.freeze({ type: 'enum', values: Object.freeze(['terracotta', 'porcelain', 'lilac_mint', 'deep_night']), default: 'terracotta', dockOnly: true }),
  showDownloadableContent: Object.freeze({ type: 'boolean', default: true, stringBoolMode: 'notOff' }),
  hiddenDockTabs: Object.freeze({ type: 'string', default: '', maxLength: 64, customValidate: normalizeHiddenDockTabs }),
  prismDockPinned: Object.freeze({ type: 'boolean', default: false, stringBoolMode: 'strictOn' }),
  sidePanelVerticalTabs: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true, dockOnly: true }),
  customCss: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true, dockOnly: true }),
  uiFont: Object.freeze({ type: 'enum', values: Object.freeze(['default', 'system-sans', 'noto-sans', 'inter', 'harmony', 'custom']), default: 'default', dockOnly: true }),
  uiFontCustom: Object.freeze({ type: 'string', default: '', maxLength: 160, dockOnly: true }),
  terminalFont: Object.freeze({ type: 'enum', values: Object.freeze(['default', 'jetbrains', 'cascadia', 'sfmono', 'nerd-mono', 'custom']), default: 'default', dockOnly: true }),
  terminalFontCustom: Object.freeze({ type: 'string', default: '', maxLength: 160, dockOnly: true }),
  promptEnhancer: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true, dockOnly: true }),
  contextGuard: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true, dockOnly: true }),
  compactThreshold: Object.freeze({ type: 'enum', values: Object.freeze(['off', '75', '80', '85', '90']), default: '80', dockOnly: true }),
  telemetryMetrics: Object.freeze({ type: 'string', default: '', maxLength: 160, dockOnly: true }),
  telemetrySpeedCard: Object.freeze({ type: 'boolean', default: false, stringBoolMode: 'strictOn', dockOnly: true }),
  telemetryCardOrder: Object.freeze({ type: 'string', default: '', maxLength: 160, dockOnly: true }),
  telemetryVialMode: Object.freeze({ type: 'enum', values: Object.freeze(['vial', 'bar']), default: 'vial', dockOnly: true }),
  storageGuard: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true, dockOnly: true }),
  hostPerf: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true, dockOnly: true }),
  composerDrafts: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true, dockOnly: true }),
  inlineDiff: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true, dockOnly: true }),
  strictInputFocus: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true, dockOnly: true }),
  batterySaver: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true, dockOnly: true }),
  codexFlow: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true, dockOnly: true }),
  sideStage: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true, dockOnly: true }),
  sideStageMiniPod: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'off', coerceBoolToOnOff: true, dockOnly: true }),
  nativeSkin: Object.freeze({ type: 'enum', values: ON_OFF_VALUES, default: 'on', coerceBoolToOnOff: true, dockOnly: true }),
};
Object.defineProperty(CONFIG_SCHEMA, 'features', {
  value: Object.freeze({ type: 'object', optional: true, inValidators: false, customValidate: validateFeaturesConfig }),
  enumerable: false,
});
Object.freeze(CONFIG_SCHEMA);

const DEFAULT_CONFIG = {};
const VALIDATORS = {};
const STRING_ALIAS_PAIRS = [];
const BOOL_ON_OFF_ALIAS_PAIRS = [];
const STRING_BOOL_COERCIONS = [];
const BOOL_TO_ON_OFF_KEYS = [];
const LEGACY_VALUE_MAPS = [];

for (const [key, spec] of Object.entries(CONFIG_SCHEMA)) {
  if (!spec.optional) {
    DEFAULT_CONFIG[key] = spec.default;
  }
  if (spec.inValidators !== false) {
    if (spec.type === 'boolean') {
      VALIDATORS[key] = 'boolean';
    } else if (spec.type === 'enum' && Array.isArray(spec.values)) {
      VALIDATORS[key] = [...spec.values];
    } else if (spec.type === 'string') {
      VALIDATORS[key] = 'string';
    }
  }
  if (spec.aliasPair && spec.aliasKind === 'string') {
    STRING_ALIAS_PAIRS.push([key, spec.aliasPair]);
  } else if (spec.aliasPair && spec.aliasKind === 'boolOnOff') {
    BOOL_ON_OFF_ALIAS_PAIRS.push([key, spec.aliasPair]);
  }
  if (spec.stringBoolMode) {
    STRING_BOOL_COERCIONS.push([key, spec.stringBoolMode]);
  }
  if (spec.coerceBoolToOnOff) {
    BOOL_TO_ON_OFF_KEYS.push(key);
  }
  if (spec.legacyMap) {
    LEGACY_VALUE_MAPS.push([key, spec.legacyMap]);
  }
}

function validateConfigEntry(key, value) {
  if (!Object.prototype.hasOwnProperty.call(CONFIG_SCHEMA, key)) return false;
  const spec = CONFIG_SCHEMA[key];
  if (typeof spec.customValidate === 'function') {
    return spec.customValidate(value) !== null;
  }
  if (spec.type === 'integer') {
    return typeof value === 'number' && Number.isInteger(value) && value >= spec.min && value <= spec.max;
  }
  if (spec.type === 'boolean') {
    if (spec.strictBoolean) return typeof value === 'boolean';
    return typeof value === 'boolean' || value === 'on' || value === 'off';
  }
  if (spec.type === 'enum' && Array.isArray(spec.values)) {
    return typeof value === 'string' && spec.values.includes(value);
  }
  if (spec.type === 'string') {
    if (typeof value !== 'string') return false;
    const maxLen = Number.isInteger(spec.maxLength) && spec.maxLength > 0 ? spec.maxLength : 160;
    return value.length <= maxLen && !/[\0\r\n]/.test(value);
  }
  return false;
}

const _autoPerfModeConfigs = new WeakSet();

function isPerformanceModeExplicit(rawConfig) {
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) return false;
  if (!Object.prototype.hasOwnProperty.call(rawConfig, 'performanceMode')) return false;
  const raw = rawConfig.performanceMode;
  if (typeof raw !== 'string') return false;
  const norm = raw.trim().toLowerCase();
  return norm === 'performance' || norm === 'eco' || norm === 'balanced' || norm === 'quality';
}

function wasPerformanceModeAuto(config) {
  return Boolean(config && typeof config === 'object' && _autoPerfModeConfigs.has(config));
}

function reconcileConfigAliases(raw) {
  const out = raw && typeof raw === 'object' ? { ...raw } : {};
  const has = (k) => Object.prototype.hasOwnProperty.call(out, k);
  if (has('features') && out.features && typeof out.features === 'object' && !Array.isArray(out.features)) {
    out.features = { ...out.features };
    if (Object.prototype.hasOwnProperty.call(out.features, 'wallpaper')) {
      const value = out.features.wallpaper;
      if (typeof value === 'string' && /^(?:on|true|off|false)$/i.test(value.trim())) {
        out.features.wallpaper = /^(?:on|true)$/i.test(value.trim());
      }
    }
  }
  const rawPerfAuto =
    has('performanceMode') && typeof out.performanceMode === 'string' && out.performanceMode.trim().toLowerCase() === 'auto';

  for (const [primary, alias] of STRING_ALIAS_PAIRS) {
    if (has(primary)) {
      out[alias] = out[primary];
    } else if (has(alias)) {
      out[primary] = out[alias];
    }
  }

  if (typeof out.language === 'string') {
    const lowLang = out.language.trim().toLowerCase().replace(/_/g, '-');
    if (lowLang === 'yue' || lowLang.startsWith('yue-') || lowLang === 'zh-yue' || lowLang.includes('cantonese')) {
      out.language = 'zh-CN';
      out.lang = 'zh-CN';
    }
  }

  const isFalseLike = (v) =>
    v === false || (typeof v === 'string' && /^(?:off|false)$/i.test(v.trim()));
  for (const [boolKey, onOffKey] of BOOL_ON_OFF_ALIAS_PAIRS) {
    if (has(boolKey)) {
      const on = !isFalseLike(out[boolKey]);
      out[boolKey] = on;
      out[onOffKey] = on ? 'on' : 'off';
    } else if (has(onOffKey)) {
      const on = !isFalseLike(out[onOffKey]);
      out[boolKey] = on;
      out[onOffKey] = on ? 'on' : 'off';
    }
  }

  if (has('convRipple')) {
    const rawCr = out.convRipple;
    if (rawCr === true) {
      out.convRipple = 'medium';
    } else if (rawCr === false) {
      out.convRipple = 'off';
    } else if (typeof rawCr === 'string') {
      const lowCr = rawCr.trim().toLowerCase();
      if (lowCr === 'true' || lowCr === 'on') out.convRipple = 'medium';
      else if (lowCr === 'false' || lowCr === 'off') out.convRipple = 'off';
      else if (lowCr === 'subtle' || lowCr === 'medium' || lowCr === 'full') out.convRipple = lowCr;
    }
  }

  if (has('periodicModelPicker')) {
    const rawPp = out.periodicModelPicker;
    if (rawPp === true) {
      out.periodicModelPicker = 'standard';
    } else if (rawPp === false) {
      out.periodicModelPicker = 'off';
    } else if (typeof rawPp === 'string') {
      const lowPp = rawPp.trim().toLowerCase();
      if (lowPp === 'true' || lowPp === 'on' || lowPp === '2d' || lowPp === 'lowpower' || lowPp === 'standard') {
        out.periodicModelPicker = 'standard';
      } else if (lowPp === '3d' || lowPp === 'keyboard3d') {
        out.periodicModelPicker = 'keyboard3d';
      } else if (lowPp === 'false' || lowPp === 'off') {
        out.periodicModelPicker = 'off';
      }
    }
  }

  for (const [key, mode] of STRING_BOOL_COERCIONS) {
    if (has(key) && typeof out[key] === 'string') {
      out[key] =
        mode === 'strictOn'
          ? out[key] === 'on' || out[key] === 'true'
          : out[key] !== 'off' && out[key] !== 'false';
    }
  }

  for (const key of BOOL_TO_ON_OFF_KEYS) {
    if (has(key) && typeof out[key] === 'boolean') {
      out[key] = out[key] ? 'on' : 'off';
    }
  }

  for (const [key, map] of LEGACY_VALUE_MAPS) {
    if (has(key) && typeof out[key] === 'string' && Object.prototype.hasOwnProperty.call(map, out[key])) {
      out[key] = map[out[key]];
    }
  }

  if (has('mascot') && typeof out.mascot === 'string') {
    const normMascot = normalizeMascotConfigValue(out.mascot);
    if (normMascot !== null) out.mascot = normMascot;
  }

  if (has('hiddenDockTabs') && (typeof out.hiddenDockTabs === 'string' || Array.isArray(out.hiddenDockTabs))) {
    const normTabs = normalizeHiddenDockTabs(out.hiddenDockTabs);
    if (normTabs !== null) out.hiddenDockTabs = normTabs;
  }

  // 自愈 beta.5/6 升级残留脏配置：用户保留桌宠配置且未在 hiddenDockTabs 隐藏桌宠时，翻正 features.mascot
  if (
    has('features') &&
    out.features &&
    typeof out.features === 'object' &&
    !Array.isArray(out.features) &&
    out.features.mascot === false &&
    has('mascot') &&
    typeof out.mascot === 'string' &&
    out.mascot !== 'off'
  ) {
    const hiddenList = typeof out.hiddenDockTabs === 'string'
      ? out.hiddenDockTabs.split(',').map((s) => s.trim()).filter(Boolean)
      : [];
    if (!hiddenList.includes('mascot')) {
      out.features.mascot = true;
    }
  }

  for (const strKey of ['chatFontCustom', 'codeFontCustom', 'uiFontCustom', 'terminalFontCustom']) {
    if (has(strKey)) {
      const maxLen = CONFIG_SCHEMA[strKey].maxLength || 160;
      out[strKey] = typeof out[strKey] === 'string' ? out[strKey].replace(/[\0\r\n]/g, '').slice(0, maxLen) : '';
    }
  }

  for (const listKey of ['telemetryMetrics', 'telemetryCardOrder']) {
    if (has(listKey)) {
      const maxLen = CONFIG_SCHEMA[listKey].maxLength || 160;
      const rawVal = out[listKey];
      const strVal = Array.isArray(rawVal)
        ? rawVal.map((x) => String(x || '').trim().toLowerCase()).filter(Boolean).join(',')
        : typeof rawVal === 'string'
          ? rawVal
          : '';
      out[listKey] = strVal.replace(/[\0\r\n]/g, '').slice(0, maxLen);
    }
  }

  if (rawPerfAuto) _autoPerfModeConfigs.add(out);
  return out;
}

function createFreshInstallConfig(overrides = {}) {
  const extra = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {};
  const extraFeatures = extra.features && typeof extra.features === 'object' && !Array.isArray(extra.features) ? extra.features : null;
  return reconcileConfigAliases({
    ...DEFAULT_CONFIG,
    configVersion: FRESH_INSTALL_CONFIG_VERSION,
    compatSeeded: false,
    mascot: 'off',
    homeGlow: false,
    homeRipple: false,
    convRipple: 'off',
    hiddenDockTabs: 'wallpaper,mascot,ai',
    ...extra,
    features: { ...DEFAULT_FEATURES, wallpaper: false, mascot: false, ai: false, ...(extraFeatures || {}) },
  });
}

/**
 * When a config patch explicitly sets `mascot` to a non-`'off'` preset,
 * ensure `features.mascot` is enabled and `'mascot'` is stripped from `hiddenDockTabs`.
 */
function syncMascotFeatureOnPatch(current, patch, next) {
  if (!patch || typeof patch !== 'object' || !Object.prototype.hasOwnProperty.call(patch, 'mascot')) return next;
  if (typeof patch.mascot !== 'string' || patch.mascot === 'off') return next;
  const curFeatures = current?.features && typeof current.features === 'object' && !Array.isArray(current.features) ? current.features : {};
  const patchFeatures = patch.features && typeof patch.features === 'object' && !Array.isArray(patch.features) ? patch.features : {};
  if (patchFeatures.mascot === false) return next;
  next.features = { ...curFeatures, ...patchFeatures, mascot: true };
  if (!Object.prototype.hasOwnProperty.call(patch, 'hiddenDockTabs')) {
    const hiddenList = String(next.hiddenDockTabs || '').split(',').map((s) => s.trim()).filter((t) => t && t !== 'mascot');
    const normalized = normalizeHiddenDockTabs(hiddenList);
    next.hiddenDockTabs = normalized !== null ? normalized : hiddenList.join(',');
  }
  return next;
}

/**
 * For legacy setting bindings that switch `mascot` to an active preset,
 * restore `features.mascot` and unhide the `mascot` tab on the patch via `syncMascotFeatureOnPatch`.
 */
function applyLegacyMascotTogglePatch(patch, cdp) {
  const rawMascot = typeof patch?.mascot === 'string' ? patch.mascot.trim() : '';
  const active = Boolean(
    rawMascot && !/^off$/i.test(rawMascot) && (
      typeof cdp?.validateConfigEntry === 'function'
        ? cdp.validateConfigEntry('mascot', rawMascot)
        : /^(?:crab|dual|minis|quad|quad-minis|r:(?:[ckdw][0-4](?:,[ckdw][0-4])*)?(?:\+m)?)$/i.test(rawMascot)
    )
  );
  if (!active) return patch;
  const curCfg = cdp?.readConfig?.();
  if (!curCfg || typeof curCfg !== 'object') return patch;
  const synced = syncMascotFeatureOnPatch(curCfg, patch, { ...curCfg, ...patch });
  if (!Object.hasOwn(patch, 'features') && curCfg.features?.mascot === false && synced.features?.mascot === true) {
    patch.features = synced.features;
  }
  if (!Object.hasOwn(patch, 'hiddenDockTabs') && synced.hiddenDockTabs !== curCfg.hiddenDockTabs) {
    patch.hiddenDockTabs = synced.hiddenDockTabs;
  }
  return patch;
}

module.exports = {
  STYLE_ID,
  LEGACY_STYLE_ID,
  SETTING_BINDING,
  LEGACY_SETTING_BINDING,
  OMNI_BINDING,
  SIDEBAR_BINDING,
  INLINE_DIFF_BINDING,
  WALLPAPER_BINDING,
  SUGGESTER_BINDING,
  PARTITIONS_BINDING,
  PRISM_DOCK_BINDING,
  PROMPT_ENHANCER_BINDING,
  COMPOSER_DRAFTS_BINDING,
  CODEX_MEDIA_BINDING,
  VISUAL_CAPTURE_BINDING,
  THEME_ASSET_BINDING,
  CONFIG_SCHEMA,
  DEFAULT_CONFIG,
  DEFAULT_FEATURES,
  FRESH_INSTALL_CONFIG_VERSION,
  VALIDATORS,
  normalizeMascotConfigValue,
  normalizeThemeId,
  normalizeHiddenDockTabs,
  validateFeaturesConfig,
  validateConfigEntry,
  isPerformanceModeExplicit,
  wasPerformanceModeAuto,
  reconcileConfigAliases,
  createFreshInstallConfig,
  syncMascotFeatureOnPatch,
  applyLegacyMascotTogglePatch,
};
