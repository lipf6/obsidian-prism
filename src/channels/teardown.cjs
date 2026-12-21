// 全量卸载清理表达式（REMOVE_EXPRESSION）与磁盘数据清理白名单（与 install-manifest.cjs 严格对齐）
'use strict';

const { STYLE_ID, LEGACY_STYLE_ID } = require('../config/schema.cjs');
const channelTeardowns = require('./channel-teardowns.cjs');
const {
  buildExternalPulseShadowCleanupSnippet,
  buildHiddenExternalRestoreSnippet,
} = require('./external-telemetry-restore.cjs');

// 与 src/platform/install-manifest.cjs 中 PURGE_DATA_FILES 保持完全一致
const PURGE_DATA_FILES = Object.freeze([
  'obsidian-prism-config.backup.json',
  'obsidian-prism-thought.json',
  'obsidian-prism-thought-cache.json',
  'obsidian-prism-usage-rollup-cache.json',
  'obsidian-prism-storage-guard-state.json',
  'obsidian-prism-sidebar.json',
  'obsidian-prism-sidebar.json.lock',
  'obsidian-prism-wallpaper.json',
  'obsidian-prism-suggester.json',
  'llm-profiles.json',
  'project-partitions.json',
  'obsidian-prism-proxy.json',
  'obsidian-prism-network-proxy.json',
  'obsidian-prism-we-props.json',
  'obsidian-prism-drafts.json',
  'obsidian-prism-mascot-bond.json',
]);

const REMOVE_EXPRESSION = `(() => {
  const _hadStyleOrRt = Boolean(document.getElementById?.(${JSON.stringify(STYLE_ID)}) || window.__agPrism || window.__agClaudeStyle || window.__agPrismCssMgr);
${Object.values(channelTeardowns.CHANNEL_TEARDOWN_MAP).map((expr) => `  try { ${expr}; } catch {}`).join('\n')}
  if (Array.isArray(globalThis.__agCsCleanups)) {
    while (globalThis.__agCsCleanups.length) {
      const fn = globalThis.__agCsCleanups.pop();
      try { if (typeof fn === 'function') fn(); } catch {}
    }
  }
  delete globalThis.__agCsCleanups;
  try { (window.__agPrismDomBus || globalThis.__agPrismDomBus)?.dispose?.(document, window); } catch {}
  try { (window.__agPrismFontCustomizer || globalThis.__agPrismFontCustomizer)?.dispose?.(document); } catch {}
  try { (window.__agPrismReducedMotionGuard || globalThis.__agPrismReducedMotionGuard)?.dispose?.(document); } catch {}
  try { (window.__agPrismBatteryPowerGuard || globalThis.__agPrismBatteryPowerGuard)?.dispose?.(document, window); } catch {}
  try { (window.__agPrismStrictInputFocus || globalThis.__agPrismStrictInputFocus)?.dispose?.(document, window); } catch {}
  try { (window.__agPrismThirdPartyGuard || globalThis.__agPrismThirdPartyGuard)?.cancelCompatSeedProbe?.(); } catch {}
  try { (window.__agPrismSettingsExtBeta4 || globalThis.__agPrismSettingsExtBeta4)?.dispose?.(document); } catch {}
  try { (window.__agPrismRippleWorker || globalThis.__agPrismRippleWorker)?.disposeAll?.(); } catch {}
  try {
    if (window.__agPrism && typeof window.__agPrism.destroy === 'function') window.__agPrism.destroy();
    else if (window.__agClaudeStyle && typeof window.__agClaudeStyle.destroy === 'function') window.__agClaudeStyle.destroy();
  } catch {}
  try { window.__agCsI18n?.destroy?.(); } catch {}
  try { document.querySelectorAll?.('[data-prism-anchor="appearance"]')?.forEach?.((n) => n.removeAttribute?.('data-prism-anchor')); } catch {}
  for (const b of ['__agPrismRepoBridge', '__agPrismThoughtBridge', '__agPrismUsageBridge']) {
    try { window[b]?.dispose?.(); } catch {}
  }
  delete globalThis.__agCsUiMain;
  for (const k of [
    '__agPrism', '__agClaudeStyle', '__agCsI18n', '__agSP', '__agM', '__agCsLocales',
    '__agPrismRendererRpc', '__agPrismLazyQuota', '__agPrismMetricsLast', '__agPrismMetricsInflight',
    '__agPrismMetricsResolve', '__agPrismRepoBridge', '__agPrismRepoResolve',
    '__agPrismThoughtBridge', '__agPrismThoughtOnChunk', '__agPrismThoughtResolve',
    '__agPrismUsageBridge', '__agPrismUsageResolve', '__agPrismBrandLogoSvg',
    '__agPrismHomeRippleHost', '__agPrismModelGlyphCrystal', '__agPrismStreamChoreography',
    '__agPrismRimCanvas', '__agPrismConvAura', '__agPrismSmoothCaret', '__agPrismSvgUtil', '__agPrismRipple', '__agRippleForce2D',
    '__agMotionEngine', '__agAnimatedIcons', '__agCsRippleCore', '__agCsUsageCore', '__agCsI18nCore',
    '__agPrismDomBus', '__agPrismPerfCaps', '__agPrismReducedMotion', '__agPrismApplyIgnoreReducedMotion',
    '__agPrismReducedMotionGuard', '__agPrismBatteryPowerGuard', '__agPrismFontCustomizer', '__agPrismStrictInputFocus', '__agPrismThirdPartyGuard', '__agPrismCompatSeededDone', '__agPrismI18nExtBeta4', '__agPrismT2OwnIg',
    '__agPrismSettingsExtBeta4', '__agPrismSettingsPanel', '__agSettingsReady', '__agOpenSettings', '__agToggleSettings', '__agPrismRippleWorker', '__agPrismThemeToggle', '__agPrismToggleTheme', '__agPrismHostLsBridge', '__agPrismAnnotationBasket',
  ]) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  const root = document.documentElement;
  if (root) {
    [
      'data-ag-prism', 'data-ag-cs-style', 'data-ag-cs-theme', 'data-ag-cs-palette', 'data-ag-cs-light-preset',
      'data-ag-cs-motion', 'data-ag-cs-battery-saving', 'data-ag-cs-ignore-rm', 'data-ag-cs-perf-mode', 'data-ag-perf-busy', 'data-ag-cs-stream-active',
      'data-ag-cs-target-fps', 'data-ag-cs-telemetry', 'data-ag-cs-effort-slider', 'data-ces-slider-ready',
      'data-ag-cs-thought-translate', 'data-ag-prism-thought-owner', 'data-ag-cs-home', 'data-ag-cs-composer',
      'data-ag-cs-logo-ink', 'data-ag-cs-sidebar', 'data-ag-cs-sidebar-compact', 'data-ag-cs-sidebar-collapsed',
      'data-ag-cs-sb-fold', 'data-ag-cs-has-crab', 'data-ag-cs-model-menu', 'data-ag-cs-takeover-open', 'data-ag-cs-lang',
      'data-ag-prism-lang', 'data-ag-prism-lang-owned', 'data-ag-cs-cjk', 'data-ag-cs-effort-accent',
      'data-ag-cs-perf-backdrop', 'data-ag-cs-accent', 'data-ag-cs-corners', 'data-ag-cs-chat-font',
      'data-ag-cs-code-font', 'data-ag-cs-ligatures', 'data-ag-cs-ambient', 'data-ag-cs-dark-aura',
      'data-ag-cs-dark-aura-style', 'data-ag-prism-thought-view', 'data-ag-prism-omni', 'data-ag-prism-link-target',
      'data-ag-prism-sidebar-studio', 'data-ag-prism-host-i18n', 'data-ag-prism-periodic-picker', 'data-ag-prism-project-partitions',
      'data-ag-prism-bubble-style', 'data-ag-prism-perm-tone', 'data-ag-pp-open',
      'data-ag-prism-mode', 'data-ag-prism-chat-kind', 'data-ag-prism-chat-telemetry',
      'data-ag-prism-sidebar-host-sync', 'data-ag-prism-sidebar-space', 'data-ag-prism-scope',
      'data-ag-cs-space', 'data-ag-cs-space-palette', 'data-ag-cs-space-accent',
      'data-ag-cs-win-blur', 'data-ag-cs-blur-p', 'data-ag-cs-doc-hidden', 'data-ag-cs-scroll-bottom', 'data-ag-cs-resizing', 'data-ag-cs-mascot-drag',
      'data-ag-prism-wallpaper', 'data-ag-prism-wallpaper-hole', 'data-ag-prism-suggester', 'data-ag-dock-sheet-yield', 'data-ag-dock-right-slot-yield', 'data-ag-prism-mutex',
      'data-ag-cs-side-panel-vertical-tabs', 'data-ag-cs-ui-font', 'data-ag-cs-terminal-font', 'data-ag-prism-custom-css',
      'data-ag-prism-prompt-enhancer', 'data-ag-cs-telemetry-speed-card', 'data-ag-cs-telemetry-card-order', 'data-ag-cs-telemetry-metrics', 'data-ag-cs-telemetry-vial-mode',
      'data-ag-prism-side-stage', 'data-ag-prism-native-skin',
      'data-ag-hp-blur', 'data-ag-hp-hidden', 'data-ag-cs-codex-flow', 'data-ag-prism-codex-flow',
    ].forEach((attr) => root.removeAttribute(attr));
    if (root.attributes && typeof root.attributes.length === 'number') {
      Array.from(root.attributes).forEach((attr) => {
        if (attr && typeof attr.name === 'string' && (attr.name.startsWith('data-ag-prism-wp-') || attr.name.startsWith('data-ag-wp-'))) {
          root.removeAttribute(attr.name);
        }
      });
    }
    // Note: Intentionally do NOT remove documentElement[data-theme] — Prism only reads it for host light/dark detection and never writes it to <html>.
    if (root.getAttribute('data-ag-cjk') === '1') root.removeAttribute('data-ag-cjk');
    if (root.style && typeof root.style.removeProperty === 'function') {
      root.style.removeProperty('--ag-spring-sidebar-ease');
      root.style.removeProperty('--ag-spring-sidebar-dur');
    }
  }
  const chunkParents = new Set();
  Array.from(document.querySelectorAll('.ag-cs-stream-chunk, .ag-cs-thought-chunk, .ag-cs-code-scan'))
    .reverse()
    .forEach((el) => {
      const p = el.parentNode;
      if (el.classList) {
        el.classList.remove('ag-cs-stream-chunk', 'ag-cs-thought-chunk', 'ag-cs-code-scan');
      }
      const isPureSpan =
        el.tagName === 'SPAN' &&
        (!el.classList || el.classList.length === 0) &&
        (!el.attributes ||
          Array.from(el.attributes).every(
            (a) => a.name === 'class' || a.name.startsWith('data-ag-cs-')
          ));
      if (isPureSpan && p) {
        while (el.firstChild) p.insertBefore(el.firstChild, el);
        el.remove();
        chunkParents.add(p);
      } else {
        if (el.getAttribute && el.getAttribute('class') === '') el.removeAttribute('class');
        if (typeof el.normalize === 'function') el.normalize();
      }
    });
  chunkParents.forEach((p) => {
    if (p && typeof p.normalize === 'function') p.normalize();
  });
  document.querySelectorAll('[data-ag-cs-icon-injected]').forEach((btn) => {
    btn.querySelectorAll('.ag-anim-icon').forEach((ic) => ic.remove());
    btn.querySelectorAll('[data-ag-cs-orig-svg]').forEach((svg) => {
      svg.hidden = false;
      svg.removeAttribute('hidden');
      svg.removeAttribute('data-ag-cs-orig-svg');
    });
    btn.removeAttribute('data-ag-cs-icon-injected');
  });
  document.querySelectorAll('[data-ag-row-stagger]').forEach((el) => {
    if (el.style && typeof el.style.removeProperty === 'function') {
      el.style.removeProperty('--ag-row-i');
    }
  });
  document.querySelectorAll('[data-ag-cs-overview-shell]').forEach((el) => {
    el.removeAttribute('data-ag-cs-overview-shell');
    if (el.style && typeof el.style.removeProperty === 'function') {
      el.style.removeProperty('--ag-origin-x');
      el.style.removeProperty('--ag-origin-y');
    }
  });
  [
    'data-ag-cs-caustic',
    'data-ag-cs-fiber-camp',
    'data-ag-cs-sonar',
    'data-ag-cs-stage-glide',
    'data-ag-cs-liftoff-bubble',
    'data-ag-cs-thought-streaming',
    'data-ag-cs-spark-streaming',
    'data-ag-cs-prism-cv',
    'data-ag-cs-prism-mirror',
    'data-ag-cs-prism-reflect',
    'data-ag-cs-settings-dlg',
    'data-ag-cs-settings-nav',
    'data-ag-cs-nav-active',
    'data-ag-cs-code-folded',
    'data-ag-cs-aux-dual',
    'data-ag-cs-rz',
    'data-ag-no-thead',
    'data-ag-cs-model-overlay',
    'data-ag-cs-model-submenu',
    'data-ag-cs-orch-l2',
    'data-ag-cs-orch-l3',
    'data-ces-orch-row',
    'data-ces-model-selected',
    'data-ag-cs-row-running',
    'data-ag-row-stagger',
    'data-ces-orch-b',
    'data-ces-orch-tunable',
    'data-pv-warn',
    'data-ag-inline-diff-open',
    'data-ag-inline-diff-host',
    'data-ag-sb-more-hidden',
    'data-ag-sb-more-item',
    'data-ag-scrolling',
    'data-ag-diff-chip',
    'data-ag-diff-chip-file',
    'data-ag-diff-chip-row',
    'data-ag-diff-stat',
    'data-ag-perm-selected',
    'data-ag-perm-sandbox-sep',
    'data-ag-sub-running',
    'data-ag-sub-sec-running',
    'data-ag-overview-running',
    'data-ag-queued-act',
    'data-ag-ov-sec-anim',
    'data-ag-ov-sec-closing',
    'data-ag-diff-anim',
    'data-ag-diff-state',
    'data-ag-cs-inline-diff',
    'data-ag-prism-scope',
    'data-ag-cs-crab-anchor',
    'data-ag-mascot-hop',
    'data-ag-mascot-hop-mode',
    'data-ag-mascot-hop-self',
    'data-ag-sp-running',
    'data-ag-cs-queued',
    'data-ag-cs-conv-seat',
    'data-ag-cs-home-sheet',
    'data-ag-cs-input-layer',
    'data-ag-cs-vp-wrap',
    'data-ag-cs-native-footer-right',
    'data-ag-ext-plugin',
    'data-ag-st',
    'data-ag-prism-main-tab',
    'data-ag-prism-browser-hole',
  ].forEach((attr) => {
    document.querySelectorAll('[' + attr + ']').forEach((el) => el.removeAttribute(attr));
  });
  document.querySelectorAll('.ag-cs-inline-diff-box, .ag-cs-diff-ctx-menu, .ag-cs-sb-more-wrap').forEach((n) => n.remove());
  document.querySelectorAll('[data-ag-cs-top-toolbar]').forEach((el) => {
    el.removeAttribute('data-ag-cs-top-toolbar');
    if (el.style && typeof el.style.removeProperty === 'function') {
      el.style.removeProperty('margin-bottom');
    }
  });
  document.querySelectorAll('[data-ag-cs-prism-box]').forEach((el) => {
    el.removeAttribute('data-ag-cs-prism-box');
    if (el.style && typeof el.style.removeProperty === 'function') {
      el.style.removeProperty('--ag-px');
      el.style.removeProperty('--ag-py');
    }
  });
  document.querySelectorAll('[data-ag-cs-orch-active]').forEach((el) => el.removeAttribute('data-ag-cs-orch-active'));
  document.querySelectorAll('[data-ag-cs-auto-unfolded]').forEach((el) => el.removeAttribute('data-ag-cs-auto-unfolded'));
  document.querySelectorAll('[data-ag-prism-ghost-active]').forEach((el) => {
    el.removeAttribute('data-ag-prism-ghost-active');
    if (el.style && typeof el.style.removeProperty === 'function') {
      el.style.removeProperty('--ag-prism-ghost-min-h');
    }
  });
  // Only remove Prism-owned fallback nodes & styles; NEVER touch external Pulse or external Effort Slider instances!
  const extActive = Boolean(typeof window !== 'undefined' && window && (window.__agPulseDispose || (window.agPulseHost && !window.agPulseHost.__prismFallback)));
  if (typeof window !== 'undefined' && window && !extActive && window.__agPulseInlineInstalled === true) {
    window.__agPulseInlineInstalled = false;
  }
  ${buildExternalPulseShadowCleanupSnippet({ includePrismHostAttrs: false, fallbackSelector: '[data-ag-prism-fallback="1"]', wrapTry: false })}
  ${buildHiddenExternalRestoreSnippet({ camelFallback: true, wrapTry: false })}
  try {
    if (typeof CSS !== 'undefined' && CSS && CSS.highlights && typeof CSS.highlights.delete === 'function') {
      ['ag-stream-f0', 'ag-stream-f1', 'ag-stream-f2', 'ag-stream-f3', 'ag-stream-f4'].forEach((k) => CSS.highlights.delete(k));
      if (typeof CSS.highlights.keys === 'function') {
        for (const k of Array.from(CSS.highlights.keys())) {
          if (typeof k === 'string' && k.startsWith('ag-omni-')) CSS.highlights.delete(k);
        }
      }
    }
  } catch (e) {}
  const prismSliderStyle = document.querySelector('#ag-codex-effort-slider-styles[data-ag-prism-slider="1"]');
  if (prismSliderStyle) prismSliderStyle.remove();
  const prismHideSlider = document.getElementById('ag-prism-effort-slider-hide');
  if (prismHideSlider) prismHideSlider.remove();
  document.querySelectorAll('style[data-ag-turbo-dedup]').forEach((s) => {
    s.disabled = false;
    try { if (s.sheet) s.sheet.disabled = false; } catch (e) {}
    s.removeAttribute('data-ag-turbo-dedup');
  });
  document.querySelectorAll('img[data-ag-turbo-img]').forEach((img) => img.removeAttribute('data-ag-turbo-img'));
  document.querySelectorAll('[data-ag-prism-va-orig-svg]').forEach((el) => el.removeAttribute('data-ag-prism-va-orig-svg'));
  document.querySelectorAll('[data-ag-prism-perm-preset],[data-ag-prism-va-selected]').forEach((el) => {
    el.removeAttribute('data-ag-prism-perm-preset');
    el.removeAttribute('data-ag-prism-va-selected');
  });
  document.querySelectorAll('[data-ag-artifact-fm-target="1"]').forEach((el) => {
    el.hidden = false;
    el.removeAttribute('data-ag-artifact-fm-target');
  });
  document.querySelectorAll('[data-ag-artifact-polished]').forEach((el) => el.removeAttribute('data-ag-artifact-polished'));
  document.querySelectorAll('[data-ag-af-fold-bound],[data-ag-af-expanded]').forEach((el) => {
    el.classList?.remove('ag-af-perm-folded', 'ag-af-perm-item-hidden');
    el.removeAttribute('data-ag-af-fold-bound');
    el.removeAttribute('data-ag-af-expanded');
  });
  document.querySelectorAll('.ag-af-perm-item-hidden').forEach((el) => el.classList?.remove('ag-af-perm-item-hidden'));
  document.querySelectorAll('[data-ag-cf-mini]').forEach((el) => {
    el.removeAttribute('data-ag-cf-mini');
    try { el.style?.removeProperty?.('--ag-cf-mini-thumb'); } catch {}
  });
  document.querySelectorAll('.ag-pp-drag-src,.ag-pp-drop-target').forEach((el) => el.classList?.remove('ag-pp-drag-src', 'ag-pp-drop-target'));
  const nodes = document.querySelectorAll(
    '#' + ${JSON.stringify(STYLE_ID)} +
    ', #' + ${JSON.stringify(LEGACY_STYLE_ID)} +
    ', #ag-prism-host-alert-css, #ag-prism-st-css, #ag-prism-telemetry-ext-guard, #ag-prism-motion-off-css, #ag-prism-mascot-hop-style, .ag-prism-mascot-hop-layer, #ag-prism-custom-fonts-style, #ag-prism-ui-font-style, #ag-prism-custom-css, #ag-prism-user-custom-css, #ag-prism-side-panel-vtabs-css, #ag-prism-prompt-enhancer-css, #ag-prism-context-guard-cd-css, #ag-prism-codex-flow-css, #ag-prism-antifrustration-css, #ag-prism-cust-nav-css, [data-ag-prism-codex-flow-owned="1"], [data-ag-cf-inline="1"], .ag-cf-hover-pop, .ag-af-new-out-dot, .ag-af-recall-btn, .ag-af-perm-toggle, .ag-af-side-bar, .ag-af-subagent-badge, .ag-cf-cust-back, #ag-prism-side-stage-css, [data-ag-prism-side-stage-owned="1"], .ag-ss-main-tab, .ag-ss-native-tab, .ag-ss-icon-btn, .ag-ss-cap-layer, #ag-prism-native-skin-css, [data-ag-prism-native-skin-owned="1"], #ag-prism-artifact-polish-css, [data-ag-prism-artifact-polish="1"], [data-ag-artifact-owned="1"], #ag-prism-mascot-codex-css, [data-ag-mascot-codex-modal="1"], [data-ag-mascot-codex-panel="1"], #ag-prism-settings-bridge-css, #ag-prism-settings-ext-beta4-css, #ag-prism-local-fonts-list, #ag-prism-settings-v101-css, #ag-prism-studio-v101-css, #ag-prism-omni-css, #ag-prism-sidebar-studio-css, #ag-prism-periodic-stub-css, #ag-prism-periodic-picker-css, #ag-prism-periodic-picker-root, .ag-pp-hold-ring, .ag-pp-mini-keycap, #ag-prism-project-partitions-css, #ag-prism-part-hide-css, #ag-prism-partitions-dnd-css, .ag-prism-partitions-root, .ag-prism-part-add-btn, .ag-prism-part-menu-item, .ag-prism-part-menu-sep, .ag-prism-part-popup, .ag-prism-part-dialog-backdrop, .ag-pp-drop-line, .ag-pp-drag-ghost, .ag-pp-sec-expall, .ag-pp-sec-addproj, #ag-prism-visual-accents-css, [data-ag-prism-va-icon], #ag-prism-inline-diff-css, #ag-prism-ctx-menu-css, #ag-prism-share-card-css, #ag-prism-annotation-basket-css, .ag-ab-dock, .ag-cf-gallery, .ag-cf-lightbox, .ag-prism-share-backdrop, #ag-prism-wallpaper-root, #ag-prism-wallpaper-css, #ag-prism-wallpaper-ui-css, #ag-prism-wp-optics-css, #ag-prism-wp-hud, #ag-prism-wp-hud-css, #ag-prism-wp-plaque, #ag-prism-wp-plaque-css, #ag-prism-suggester-css, #ag-prism-model-dd-css, [data-testid="prism-followup-cards"], [data-testid="prism-suggest-trigger"], [data-testid="prism-ghost-overlay"], #ag-prism-storage-guard, #ag-prism-storage-guard-css, #ag-prism-dock-trigger-css, [data-testid="ag-prism-dock-trigger"], [data-testid="ag-prism-dock-host"], #ag-prism-overlay-portal, #ag-prism-aux-portal, #ag-cs-settings-sec, [data-testid="prism-thought-ai-config"], [data-testid="prism-thought-general-config"], .ag-omni-dock, .ag-omni-menu, .ag-prism-omni-menu, .ag-prism-omni-pane, [data-ag-prism-omni-owned="1"], [data-ag-prism-sidebar-owned="1"], .ag-prism-sidebar-studio, .ag-prism-sidebar-rail, .ag-prism-sidebar-popover, .ag-prism-sidebar-modal, .ag-cs-home-panel, .ag-cs-home-panel-seat, .ag-cs-ripple-layer, .ag-cs-ripple-host, .ag-cs-conv-aura-host, .ag-cs-crab, .ag-cs-dual-stage, .ag-cs-crab-stage, .ag-cs-mascot-stage, .ag-cs-mascot, .ag-v2-mascot-stage, .ag-v2-habitat-prop, .ag-cs-crystal-bar, [data-testid="orchestrator-effort-bar"], .ag-cs-prism-rim-cv, .ag-cs-snow-shed-cv, .ag-cs-code-fold-btn, .ag-cs-nav-outline-popover, .ag-cs-nav-outline-trigger, .ag-cs-smooth-caret, .ag-cs-perf-backdrop, .ag-cs-ctx-menu, .ag-cs-ctx-toast'
  );
  nodes.forEach((n) => n.remove());
  try { (window.__agPrismStGuard || globalThis.__agPrismStGuard)?.destroy?.(document); } catch (e) {}
  try { (window.__agPrismTitleBarOverlay || globalThis.__agPrismTitleBarOverlay)?.dispose?.(document, window); } catch (e) {}
  for (const k of ['__agPrismTitleBarOverlay', '__agPrismStGuard']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { removed: nodes.length || (_hadStyleOrRt ? 1 : 0) };
})()`;

function getChannelTeardownExpression(channelId) {
  return channelTeardowns.CHANNEL_TEARDOWN_MAP[channelId] || '';
}

module.exports = {
  ...channelTeardowns,
  PURGE_DATA_FILES,
  REMOVE_EXPRESSION,
  getChannelTeardownExpression,
};
