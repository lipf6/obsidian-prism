// 第三方生态共存兼容唯一数据源（L1 纯静态只读注册表与探测函数，0 副作用、0 外部依赖）
'use strict';

const p = (id, selectors, styleIds, globals, extra = null) =>
  Object.freeze({
    id,
    selectors: Object.freeze(selectors),
    styleIds: Object.freeze(styleIds),
    globals: Object.freeze(globals),
    ...(extra || {}),
  });

const CTX_PROVIDERS = Object.freeze([
  p(
    'antigravity-pulse',
    ['#ag-pulse-status-bar', '[data-ag-pulse-bar="true"]', '[data-pulse-widget="true"]'],
    [],
    ['__agPulseRuntimeBridge', '__agPulseRuntimeOwner', '__agPulseDispose'],
    { hostGlobal: 'agPulseHost', category: 'ctx' }
  ),
  p(
    'antigravity-context-viewer',
    [
      '#ag-context-meter',
      '#ag-om-main-capsule-host',
      '#ag-context-meter-radial-host',
      '#ag-context-meter-modal-host',
      '#ag-session-status-pill-host',
      '[data-testid="ag-autoguard-fallback-trigger"]',
    ],
    ['ag-topbar-host-fix', 'ag-composer-glow-styles'],
    ['__AGContextMeter', '__AGContextMeterCore', '__AGContextMeterLive'],
    { category: 'ctx' }
  ),
  p(
    'antigravity-usage-monitor',
    ['#ag-usage-monitor-capsule', '#ag-usage-monitor-portal', '[data-composer-push="1"]'],
    [],
    ['__AGUsageMonitorOverlay', '__AGUsageMonitorBridge'],
    { category: 'ctx' }
  ),
  p(
    'agy-capsule',
    ['#agy-capsule-host', '[data-agy-capsule-main]', '[data-agy-capsule-subagent]', '[data-agy-input-pet]', '[data-deck-model-bubble]'],
    [],
    ['__agyCapsuleDeck', '__agyCapsulePresentation'],
    { category: 'ctx' }
  ),
  p(
    'context-window-monitor',
    ['#acm-cdp-composer-host', '#acm-cdp-topbar-host'],
    [],
    ['__ACM_CDP_OVERLAY_V1__', '__ACM_BRIDGE__'],
    { category: 'ctx' }
  ),
  p(
    'agy-telemetry',
    ['[data-agy-telemetry-bar]', '#agy-telemetry-popover'],
    ['agy-telemetry-style'],
    ['__agy_telemetry_dispose'],
    { category: 'ctx' }
  ),
  p(
    'agy-quota-badge',
    ['[data-agy-quota-badge]', '[data-agy-quota-tooltip]'],
    [],
    ['__agy_quota_badge_dispose'],
    { category: 'ctx' }
  ),
]);

const I18N_PROVIDERS = Object.freeze([
  p('antigravity-langpack', ['#agi18n-language-row', '#agi18n-language-popover'], [], ['__AGI18N_RUNTIME__', '__AGI18N_BOOT__'], { category: 'i18n' }),
  p('antigravity-yijianhanhua', [], [], ['__AGY_ZH_ACTIVE__'], { category: 'i18n' }),
  p('antigravity2-cn', ['[data-ag-icon-fallback]'], [], ['__agCnRuntimeStart'], { category: 'i18n' }),
  p('antigravity-desktop-zhcn', ['[data-agy-zhcn-pack-panel="1"]'], [], ['__AGY_ZHCN__'], { category: 'i18n' }),
  p('antigravity-cn-community', [], [], ['__antigravityZhPatchInstalled'], { category: 'i18n' }),
  p('antigravity-hans', ['[data-agy-hans-ui]', '[data-agy-hans-titlebar]', '#agy-hans-tooltip'], [], [], { category: 'i18n' }),
  p('antigravity-zh-legacy', ['#antigravity-translation-audit'], [], ['__AGY_I18N_DATA__'], { category: 'i18n' }),
  p('easyag-i18n', [], [], ['__easyagI18n'], { category: 'i18n' }),
  p('gravitybox-i18n', ['[data-gravitybox-loc]'], [], ['__GRAVITYBOX_ENGINE_V1__'], { category: 'i18n' }),
  p('antigravity-proxy-i18n', [], [], ['__AGP_I18N_ENGINE__'], { category: 'i18n' }),
  p('antigravity-rtl', ['#rtl-topbar-wrapper', '#rtl-dropdown-panel'], ['rtl-widget-style'], ['__antigravityRtlCore'], { category: 'i18n', isRtl: true }),
]);

const COEXIST_B_PROVIDERS = Object.freeze([
  p(
    'agy-powertools',
    [
      '[data-agy-powertools-root]',
      '[data-agy-management-page]',
      '[data-testid="agy-powertools-page"]',
      '[data-agy-sidebar-drawers]',
      '[data-testid="agy-context-ring-trigger"]',
      '[data-testid="agy-speed-stats-trigger"]',
      '[data-testid="agy-context-popup"]',
      '[data-testid="agy-subagent-popover"]',
      '[data-testid="agy-stats-popup"]',
    ],
    [],
    ['__agyPowertools', '__agyNativeAdapter'],
    { category: 'coexistB' }
  ),
  p(
    'antigravity-observer',
    ['#gemini-neko-stats-bar', '#gemini-neko-pet-root', '#gemini-neko-observer-modal', '#gemini-neko-daily-modal'],
    ['gemini-neko-hud-style'],
    ['__GEMINI_NEKO_PRELOAD_HUD__', '__GEMINI_NEKO_MAIN_BRIDGE__'],
    { category: 'coexistB' }
  ),
  p('easy-antigravity', ['#easyag-context-monitor'], [], ['__easyagContext', '__easyagMountGeneration'], { category: 'coexistB' }),
]);

const MUTEX_C_PROVIDERS = Object.freeze([
  p('agy-claude-style', ['#ag-claude-style-theme-vars'], ['ag-claude-style-theme-vars'], ['__agCsOpenControlRoom', '__agCsThemeEngine'], { severity: 'warn' }),
  p('office-viewer', ['#ag-office-container-v6', '#ag-office-container-v5'], [], ['__ag_office_dispose'], { category: 'omni', severity: 'warn' }),
  p('antigravity-proxy', ['#agp-load-toast'], [], ['__agpSummary', '__agpOptimizer'], { severity: 'info' }),
  p('gravitybox', ['[data-gravitybox-protect]', '[data-gravitybox-ui]', '.__gravitybox_hud_host__'], ['__gravitybox_micro_patch__'], ['__GRAVITYBOX_BOOT__', '__GRAVITYBOX_HUD_V1__'], { severity: 'warn' }),
  p('atom', ['#atom-mascot', '#atom-lab'], [], ['__atom'], { category: 'mascot', severity: 'info' }),
  p('chuanban', ['#ag-live-metrics-pill', '#ag-titlebar-quota-pill', '#ag-sidebar-quota-wrap', '#ag-theme-bridge-vars', 'html[data-ag-preset]'], [], ['__ag_patch_version'], { isHeavyTheme: true, severity: 'high' }),
  p('codex-theme', ['#ag-codex-theme', '#ag-activity-view', '#ag-settings-nav-btn'], [], ['__AG_CODEX_CTX__'], { isHeavyTheme: true, severity: 'high' }),
  p('agy-monitor', ['#agy-monitor-native-hud', '#agy-monitor-native-hud-portal', '#agy-monitor-overview-card', '#agy-monitor-cdp-theme'], [], ['__agyMonitorNativeHud'], { isHeavyTheme: true, severity: 'high' }),
  p('agy-beautify', ['#agy-beautify-capsule-host', '#agy-beautify-model-host', '#agy-beautify-sidebar-dock', '#agy-beautify-wallpaper-layer', '#agy-beautify-util-style'], [], ['__agyBeautifyRuntime'], { isHeavyTheme: true, severity: 'high' }),
  p('gemineko-hive', ['#gemineko-cdp-composer-dock', '#gemineko-dock-minibar', '#gemineko-telemetry-deck-trigger', '#gemineko-model-selector-pop', '#gemineko-home-stage', '[data-gemineko-own]', '#gemineko-cdp-style-v3'], [], ['__GEMINEKO_THEME_API__'], { isHeavyTheme: true, severity: 'high' }),
  p('bettergravity', ['html[data-bettergravity]', '[data-bettergravity-menu]', '[data-bettergravity-button]'], [], ['__betterGravityHooks'], { isHeavyTheme: true, severity: 'high' }),
  p('agy-max', ['[data-agy-max-aux-host]', 'html[data-agy-composer-restyle]'], [], ['__agyModuleBus'], { isHeavyTheme: true, severity: 'high' }),
]);

const hasAttr = (el, k) => Boolean(el && (typeof el.hasAttribute === 'function' ? el.hasAttribute(k) : typeof el.getAttribute === 'function' && el.getAttribute(k) !== null));

const isPrismOwnEl = (el) => {
  if (!el) return true;
  if (el.id === 'ag-prism-pulse-bar' || el.id === 'ag-claude-style-css') return true;
  return el.getAttribute?.('data-ag-prism-fallback') === '1' || hasAttr(el, 'data-ag-prism-pulse-bar') || hasAttr(el, 'data-ag-owned');
};

function isAcePanelOnly(win) {
  try {
    return Boolean(win && typeof win === 'object' && (win.__AGY_ZHCN_PANEL_ONLY__ === true || (win.__AGY_ZHCN__ && win.__AGY_ZHCN__.strategy === 'panel-only')));
  } catch {
    return false;
  }
}

function matchProvider(entry, doc, win) {
  try {
    if (entry.id === 'antigravity-desktop-zhcn' && isAcePanelOnly(win)) return false;
    if (win) {
      for (const g of entry.globals) {
        try {
          if (g === '__agClaudeStyle') continue;
          const v = win[g];
          if (v !== undefined && v !== null && v !== false) return true;
        } catch {}
      }
      if (entry.hostGlobal) {
        try {
          const hv = win[entry.hostGlobal];
          if (hv && !hv.__prismFallback) return true;
        } catch {}
      }
    }
    if (doc) {
      for (const sid of entry.styleIds) {
        try {
          const el = (typeof doc.getElementById === 'function' ? doc.getElementById(sid) : null) || doc.querySelector?.(`#${sid}`);
          if (el && !isPrismOwnEl(el)) return true;
        } catch {}
      }
      for (const sel of entry.selectors) {
        try {
          const list = typeof doc.querySelectorAll === 'function'
            ? Array.from(doc.querySelectorAll(sel) || [])
            : (typeof doc.querySelector === 'function' ? [doc.querySelector(sel)].filter(Boolean) : []);
          if (list.some((el) => el && !isPrismOwnEl(el))) return true;
        } catch {}
      }
    }
  } catch {}
  return false;
}

function summarizeProvider(entry) {
  return {
    id: entry.id,
    ...(entry.category ? { category: entry.category } : {}),
    ...(entry.isRtl ? { isRtl: true } : {}),
    ...(entry.isHeavyTheme ? { isHeavyTheme: true } : {}),
    ...(entry.severity ? { severity: entry.severity } : {}),
  };
}

// 供编译器向 src/runtime/third-party-guard.js 静态注入的紧凑 33 条元组表 [grp, id, sels, sids, globs, opts?]（100% 源自上方唯一真相源）
function buildGuardProvidersTable() {
  const groups = [
    ['ctx', CTX_PROVIDERS],
    ['i18n', I18N_PROVIDERS],
    ['coexistB', COEXIST_B_PROVIDERS],
    ['mutex', MUTEX_C_PROVIDERS],
  ];
  const rows = [];
  for (const [grp, list] of groups) {
    for (const entry of list) {
      const opts = {};
      if (entry.hostGlobal) opts.hostGlobal = entry.hostGlobal;
      if (entry.category && entry.category !== grp) opts.category = entry.category;
      if (entry.isRtl) opts.isRtl = true;
      if (entry.isHeavyTheme) opts.isHeavyTheme = true;
      if (entry.severity) opts.severity = entry.severity;
      const row = [grp, entry.id, [...entry.selectors], [...entry.styleIds], [...entry.globals]];
      if (Object.keys(opts).length > 0) row.push(opts);
      rows.push(row);
    }
  }
  return rows;
}

function detectExternalPlugins(doc, win) {
  const out = { ctx: [], i18n: [], omni: [], coexistB: [], mutex: [], heavyThemes: [] };
  try {
    for (const e of CTX_PROVIDERS) if (matchProvider(e, doc, win)) out.ctx.push(summarizeProvider(e));
    for (const e of I18N_PROVIDERS) if (matchProvider(e, doc, win)) out.i18n.push(summarizeProvider(e));
    for (const e of COEXIST_B_PROVIDERS) if (matchProvider(e, doc, win)) out.coexistB.push(summarizeProvider(e));
    for (const e of MUTEX_C_PROVIDERS) {
      if (!matchProvider(e, doc, win)) continue;
      const item = summarizeProvider(e);
      out.mutex.push(item);
      if (e.category === 'omni') out.omni.push(item);
      if (e.isHeavyTheme) out.heavyThemes.push(item);
    }
  } catch {}
  return out;
}

module.exports = {
  CTX_PROVIDERS,
  I18N_PROVIDERS,
  COEXIST_B_PROVIDERS,
  MUTEX_C_PROVIDERS,
  buildGuardProvidersTable,
  isAcePanelOnly,
  detectExternalPlugins,
};
