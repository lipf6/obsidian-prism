// 分通道无损卸载表达式集合与主帧 Isolated Context 协同静音表达式
'use strict';

const {
  SIDE_PANEL_VTABS_REMOVE_EXPRESSION,
  CUSTOM_ASSETS_REMOVE_EXPRESSION,
} = require('./builders-ch18-ch19.cjs');
const {
  PROMPT_ENHANCER_REMOVE_EXPRESSION: RAW_PROMPT_ENHANCER_REMOVE_EXPRESSION,
  CONTEXT_GUARD_REMOVE_EXPRESSION,
} = require('./builders-ch23-ch24.cjs');
const { COMPOSER_DRAFTS_REMOVE_EXPRESSION } = require('./builders-ch25.cjs');
const PROMPT_ENHANCER_REMOVE_EXPRESSION = RAW_PROMPT_ENHANCER_REMOVE_EXPRESSION.replace(
  "document.querySelectorAll?.('[data-testid^=\"prism-prompt-enhancer-\"],[data-ag-prism-pe-owned=\"1\"]')?.forEach?.((n) => n.remove?.());",
  "document.querySelectorAll?.('[data-ag-prism-pe-owned=\"1\"],[data-testid^=\"prism-prompt-enhancer-\"]')?.forEach?.((n) => { if (n?.getAttribute?.('data-ag-prism-pe-owned') === '1' || String(n?.getAttribute?.('data-testid') || '').startsWith('prism-prompt-enhancer-')) n.remove?.(); });"
);
const { MASCOT_BOND_REMOVE_EXPRESSION } = require('./builders-mascot-bond.cjs');
const {
  buildExternalPulseShadowCleanupSnippet,
  buildHiddenExternalRestoreSnippet,
} = require('./external-telemetry-restore.cjs');

const OMNI_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismOmni?.destroy?.(); } catch {}
  try { window.__agPrismOmniBridge?.dispose?.(); } catch {}
  try { document.getElementById?.('ag-prism-omni-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-artifact-polish-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('[data-ag-artifact-fm-target="1"]')?.forEach?.((n) => { n.hidden = false; n.removeAttribute?.('data-ag-artifact-fm-target'); }); } catch {}
  try { document.querySelectorAll?.('[data-ag-artifact-polished]')?.forEach?.((n) => n.removeAttribute?.('data-ag-artifact-polished')); } catch {}
  try { document.querySelectorAll?.('.ag-omni-dock, .ag-omni-menu, .ag-prism-omni-menu, .ag-prism-omni-pane, [data-ag-prism-omni-owned="1"], [data-ag-prism-artifact-polish="1"], [data-ag-artifact-owned="1"], #ag-prism-aux-portal')?.forEach?.((n) => n.remove()); } catch {}
  try { delete window.__agPrismOmni; } catch {}
  try { delete globalThis.__agPrismOmni; } catch {}
  try { delete window.__agPrismOmniArtifactPolish; } catch {}
  try { delete globalThis.__agPrismOmniArtifactPolish; } catch {}
  try { delete window.__agPrismOmniBridge; } catch {}
  try { delete window.__agPrismOmniResolve; } catch {}
  try { delete window.__agPrismOmniServerMeta; } catch {}
  try { delete window.__agPrismOmniBootCfg; delete globalThis.__agPrismOmniBootCfg; } catch {}
  try { delete window.__agPrismOmniDisableAutoBoot; delete globalThis.__agPrismOmniDisableAutoBoot; } catch {}
  return { ok: true, status: 'off' };
})()`;

const SIDEBAR_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismSidebar?.destroy?.({ preserveRuntimeState: false }); } catch {}
  try { window.__agPrismSidebarBridge?.dispose?.(); } catch {}
  try { document.getElementById?.('ag-prism-sidebar-studio-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('[data-ag-prism-sidebar-owned="1"], .ag-prism-sidebar-studio, .ag-prism-sidebar-rail, .ag-prism-sidebar-popover, .ag-prism-sidebar-modal')?.forEach?.((n) => n.remove()); } catch {}
  try {
    if (document.documentElement) {
      ['data-ag-prism-sidebar-studio', 'data-ag-prism-mode', 'data-ag-prism-chat-kind', 'data-ag-prism-chat-telemetry', 'data-ag-cs-space', 'data-ag-cs-space-palette', 'data-ag-cs-space-accent'].forEach((a) => document.documentElement.removeAttribute(a));
    }
  } catch {}
  try { delete window.__agPrismSidebar; } catch {}
  try { delete globalThis.__agPrismSidebar; } catch {}
  try { delete window.__agPrismSidebarBridge; } catch {}
  try { delete window.__agPrismSidebarResolve; } catch {}
  try { delete window.__agPrismSidebarMeta; } catch {}
  for (const k of ['__agPrismSidebarHostOps', '__agPrismSidebarI18n', '__agPrismSidebarLastSendError', '__agPrismSidebarLastStartStage', '__agPrismSidebarLastStartFallback', '__agPrismSidebarLastSendFallback']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const HOST_I18N_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismHostI18n?.destroy?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-host-i18n'); } catch {}
  try { document.querySelectorAll?.('[data-prism-anchor="appearance"]')?.forEach?.((n) => n.removeAttribute?.('data-prism-anchor')); } catch {}
  try { delete window.__agPrismHostI18n; } catch {}
  try { delete globalThis.__agPrismHostI18n; } catch {}
  try { delete window.__agPrismHostI18nFactory; } catch {}
  try { delete globalThis.__agPrismHostI18nFactory; } catch {}
  try { delete window.__agPrismHostI18nReversePatterns; } catch {}
  try { delete globalThis.__agPrismHostI18nReversePatterns; } catch {}
  return { ok: true, status: 'off' };
})()`;

// 主帧 Electron Isolated Context 外部汉化器（如 preload 注入版 yiheng8023/antigravity-chinese、yuexps/Antigravity-Hans）可逆协同静音表达式
// 零 app.asar 修改、绝不修改 Map.prototype、绝不删改词典/缓存条目，退出或切回 auto/on 时 100% 无损恢复
const ISOLATED_HOST_I18N_PAUSE_EXPRESSION = `(() => {
  try {
    const g = globalThis;
    const prev = g.__agPrismIsoHostI18nState;
    if (prev && prev.paused) {
      return { ok: true, detected: true, paused: true, alreadyPaused: true, provider: prev.provider || null };
    }
    const st = {
      paused: false,
      provider: null,
      agyCachePaused: false,
      agyCacheRef: null,
      agyOrigHasDesc: null,
      agyOrigGetDesc: null,
      hansSwitched: false,
      hansPrevLang: null,
      patchObserverPaused: false,
      patchObserverRef: null,
      patchObserverTarget: null,
      patchObserverOpts: null,
    };
    if (
      g.__AGY_CACHE__ &&
      typeof g.__AGY_CACHE__.has === 'function' &&
      typeof g.__AGY_CACHE__.get === 'function' &&
      (g.__AGY_I18N_INITIALIZED__ || g.__AGY_I18N_DATA__)
    ) {
      const cache = g.__AGY_CACHE__;
      st.agyCacheRef = cache;
      st.agyOrigHasDesc = Object.getOwnPropertyDescriptor(cache, 'has') || null;
      st.agyOrigGetDesc = Object.getOwnPropertyDescriptor(cache, 'get') || null;
      Object.defineProperty(cache, 'has', { value: () => true, configurable: true, writable: true });
      Object.defineProperty(cache, 'get', { value: () => null, configurable: true, writable: true });
      st.agyCachePaused = true;
      st.paused = true;
      st.provider = 'yiheng8023';
    }
    if (typeof g.__antigravityZhSetLang === 'function') {
      let stored = null;
      try { stored = g.localStorage && g.localStorage.getItem('antigravityHansLang'); } catch {}
      const norm = stored !== null ? String(stored).trim().toLowerCase() : '';
      if (stored === null || (norm !== 'en' && norm !== 'en-us' && norm !== 'off' && norm !== 'false' && norm !== '0')) {
        st.hansPrevLang = stored && String(stored).trim() ? String(stored).trim() : 'zh-CN';
        try {
          g.__antigravityZhSetLang('en');
          st.hansSwitched = true;
          st.paused = true;
          if (!st.provider) st.provider = 'yuexps/Antigravity-Hans';
        } catch {}
      }
    } else if (
      g.__antigravityZhPatchObserver &&
      typeof g.__antigravityZhPatchObserver.disconnect === 'function' &&
      typeof g.__antigravityZhPatchObserver.observe === 'function'
    ) {
      try {
        const obs = g.__antigravityZhPatchObserver;
        st.patchObserverRef = obs;
        st.patchObserverTarget = obs._target || obs.target || (typeof document !== 'undefined' && (document.documentElement || document.body)) || null;
        st.patchObserverOpts = obs.options || { childList: true, subtree: true, characterData: true };
        obs.disconnect();
        st.patchObserverPaused = true;
        st.paused = true;
        if (!st.provider) st.provider = 'yuexps/Antigravity-Hans';
      } catch {}
    }
    if (!st.paused) {
      return { ok: true, detected: false, paused: false, alreadyPaused: false, provider: null };
    }
    g.__agPrismIsoHostI18nState = st;
    return { ok: true, detected: true, paused: true, alreadyPaused: false, provider: st.provider };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
})()`;

const ISOLATED_HOST_I18N_RESUME_EXPRESSION = `(() => {
  try {
    const g = globalThis;
    const st = g.__agPrismIsoHostI18nState;
    if (!st || !st.paused) {
      return { ok: true, resumed: false, provider: null };
    }
    try { delete g.__agPrismIsoHostI18nState; } catch { g.__agPrismIsoHostI18nState = null; }
    if (st.agyCachePaused && st.agyCacheRef) {
      try {
        if (st.agyOrigHasDesc) Object.defineProperty(st.agyCacheRef, 'has', st.agyOrigHasDesc);
        else delete st.agyCacheRef.has;
        if (st.agyOrigGetDesc) Object.defineProperty(st.agyCacheRef, 'get', st.agyOrigGetDesc);
        else delete st.agyCacheRef.get;
      } catch {}
      try {
        if (typeof g.__AGY_RUN_FULL_SCAN__ === 'function') g.__AGY_RUN_FULL_SCAN__();
      } catch {}
    }
    if (st.patchObserverPaused && st.patchObserverRef && st.patchObserverTarget) {
      try { st.patchObserverRef.observe(st.patchObserverTarget, st.patchObserverOpts); } catch {}
    }
    if (st.hansSwitched && typeof g.__antigravityZhSetLang === 'function') {
      try { g.__antigravityZhSetLang(st.hansPrevLang || 'zh-CN'); } catch {}
    }
    return { ok: true, resumed: true, provider: st.provider || null };
  } catch (e) {
    return { ok: false, error: String(e && e.message ? e.message : e) };
  }
})()`;

const SWARM_I18N_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismSwarmI18n?.destroy?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-swarm-i18n'); } catch {}
  try { delete window.__agPrismSwarmI18n; } catch {}
  try { delete globalThis.__agPrismSwarmI18n; } catch {}
  try { delete window.__agPrismSwarmI18nFactory; } catch {}
  try { delete globalThis.__agPrismSwarmI18nFactory; } catch {}
  return { ok: true, status: 'off' };
})()`;

const THOUGHT_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismThought?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-thought-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('[data-testid="prism-thought-ai-config"], [data-testid="prism-thought-general-config"]')?.forEach?.((el) => el.remove()); } catch {}
  try { delete window.__agPrismThought; } catch {}
  try { delete globalThis.__agPrismThought; } catch {}
  try { delete window.__agPrismToolStepVerbs; } catch {}
  try { delete globalThis.__agPrismToolStepVerbs; } catch {}
  try { delete window.__agPrismThoughtSettingsUi; } catch {}
  try { delete globalThis.__agPrismThoughtSettingsUi; } catch {}
  try {
    const sec = document.getElementById?.('ag-cs-settings-sec') || document.getElementById?.('ag-prism-settings-sec');
    if (sec) {
      sec.__prismThoughtUiHandle = null;
      sec.__prismMountThoughtUi?.();
    }
  } catch {}
  return { ok: true, status: 'off' };
})()`;

const INLINE_DIFF_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismInlineDiff?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-inline-diff-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('.ag-cs-inline-diff-box, .ag-cs-diff-ctx-menu')?.forEach?.((el) => el.remove()); } catch {}
  try { delete window.__agPrismInlineDiff; } catch {}
  try { delete globalThis.__agPrismInlineDiff; } catch {}
  try { delete window.__agPrismInlineDiffFactory; } catch {}
  try { delete globalThis.__agPrismInlineDiffFactory; } catch {}
  try { delete window.__agPrismInlineDiffI18n; } catch {}
  try { delete window.__agPrismInlineDiffCss; } catch {}
  try { delete window.__agPrismInlineDiffSyntax; } catch {}
  try { delete window.__agPrismInlineDiffRenderer; } catch {}
  try { delete window.__agPrismInlineDiffResolve; } catch {}
  try { delete window.__agPrismResolveInlineDiff; delete globalThis.__agPrismResolveInlineDiff; } catch {}
  return { ok: true, status: 'off' };
})()`;

const WALLPAPER_REMOVE_EXPRESSION = `(() => {
  try {
    document.querySelectorAll?.('#ag-prism-wallpaper-root video')?.forEach?.((v) => {
      try { v.muted = true; v.volume = 0; } catch {}
      try { v.pause?.(); } catch {}
      try { v.removeAttribute?.('src'); } catch {}
      try { v.src = ''; } catch {}
      try { v.load?.(); } catch {}
    });
    document.querySelectorAll?.('#ag-prism-wallpaper-root canvas, #ag-prism-wp-hud canvas, #ag-prism-wp-fg-canvas')?.forEach?.((c) => {
      try { c.width = 0; c.height = 0; } catch {}
    });
  } catch {}
  try { (window.__agPrismWallpaperHud || globalThis.__agPrismWallpaperHud)?.destroy?.(); } catch {}
  try { (window.__agPrismWallpaper || globalThis.__agPrismWallpaper)?.destroy?.(); } catch {}
  try { (window.__agPrismWallpaperBridge || globalThis.__agPrismWallpaperBridge)?.dispose?.(); } catch {}
  [
    'ag-prism-wallpaper-root',
    'ag-prism-wallpaper-css',
    'ag-prism-wallpaper-ui-css',
    'ag-prism-wp-optics-css',
    'ag-prism-wp-vars-css',
    'ag-prism-wp-hud',
    'ag-prism-wp-hud-css',
    'ag-prism-wp-plaque',
    'ag-prism-wp-plaque-css',
    'ag-prism-wp-fg-canvas',
    'ag-prism-wp-hitl-rim',
    'ag-prism-wp-ripple-ring',
    'ag-prism-wp-split-curtain',
    'ag-prism-wp-hole-css',
  ].forEach((id) => {
    try { document.getElementById?.(id)?.remove?.(); } catch {}
  });
  try {
    ['data-ag-prism-wp-hidden', 'data-ag-wp-cutout-clear', 'data-ag-wp-cutout-bar'].forEach((a) => {
      document.querySelectorAll?.('[' + a + ']')?.forEach?.((el) => { el.removeAttribute?.(a); });
    });
  } catch {}
  try {
    const slot = document.querySelector?.('[data-testid="prism-wallpaper-slot"]');
    if (slot) {
      try { slot.__agPrismWpUiHandle?.destroy?.(); } catch {}
      slot.__agPrismWpUiHandle = null;
      while (slot.firstChild) slot.removeChild(slot.firstChild);
    }
  } catch {}
  try {
    const de = document.documentElement;
    if (de) {
      [
        'data-ag-prism-wallpaper',
        'data-ag-prism-wallpaper-hole',
        'data-ag-prism-wp-peek',
        'data-ag-prism-wp-split',
        'data-ag-prism-wp-rim',
        'data-ag-prism-wp-stage',
        'data-ag-prism-wp-scene',
        'data-ag-prism-wp-narrow',
        'data-ag-prism-wp-grain',
        'data-ag-prism-wp-breath',
        'data-ag-prism-wp-ap-right',
        'data-ag-prism-wp-ap-side',
        'data-ag-prism-wp-brand',
        'data-ag-prism-wp-amb',
        'data-ag-prism-wp-curated',
        'data-ag-wp-live',
        'data-ag-wp-video-blur',
        'data-ag-dock-open',
      ].forEach((a) => de.removeAttribute?.(a));
      if (de.attributes && typeof de.attributes.length === 'number') {
        Array.from(de.attributes).forEach((attr) => {
          if (attr && typeof attr.name === 'string' && (attr.name.startsWith('data-ag-prism-wp-') || attr.name.startsWith('data-ag-wp-'))) {
            de.removeAttribute?.(attr.name);
          }
        });
      }
      if (de.style && typeof de.style.removeProperty === 'function') {
        [
          '--ag-prism-wp-opacity',
          '--ag-prism-wp-media-opacity',
          '--ag-prism-wp-blur',
          '--ag-prism-wp-filter',
          '--ag-prism-wp-blur-pad',
          '--ag-prism-wp-dim',
          '--ag-prism-wp-fit',
          '--ag-prism-wp-scrim-rgb',
          '--ag-prism-wp-sidebar-rgb',
          '--ag-prism-wp-tint-rgb',
          '--ag-prism-wp-rim-rgb',
          '--ag-prism-wp-reading-alpha',
          '--ag-prism-wp-sidebar-alpha',
          '--ag-prism-wp-home-alpha',
          '--ag-prism-wp-shell-alpha',
          '--ag-prism-wp-split-x',
          '--ag-prism-wp-px',
          '--ag-prism-wp-py',
          '--ag-prism-wp-scale',
          '--ag-prism-wp-l0',
          '--ag-prism-wp-l1',
          '--ag-prism-wp-l2',
          '--ag-prism-wp-l3',
          '--ag-prism-wp-l4',
          '--ag-prism-wp-l0-rgb',
          '--ag-prism-wp-l1-rgb',
          '--ag-prism-wp-l2-rgb',
          '--ag-prism-wp-l3-rgb',
          '--ag-prism-wp-l4-rgb',
          '--ag-prism-wp-code-bg',
          '--ag-prism-wp-code-rgb',
          '--ag-prism-wp-code-head-rgb',
          '--ag-prism-wp-border',
          '--ag-prism-wp-border-strong',
          '--ag-prism-wp-divider',
          '--ag-prism-wp-rim-top',
          '--ag-prism-wp-shadow',
          '--ag-prism-wp-island-shadow',
          '--ag-prism-wp-surf-alpha',
          '--ag-prism-wp-comp-alpha',
          '--ag-prism-wp-code-alpha',
          '--ag-prism-wp-focal-x',
          '--ag-prism-wp-focal-y',
          '--ag-prism-wp-obj-pos',
          '--ag-prism-wp-col-left',
          '--ag-prism-wp-col-right',
          '--ag-prism-wp-col-width',
          '--ag-prism-wp-melt-bg',
          '--ag-prism-wp-sidebar-melt',
          '--ag-prism-wp-top-guard',
          '--ag-prism-wp-local-cloud',
          '--ag-prism-wp-ap-l',
          '--ag-prism-wp-ap-t',
          '--ag-prism-wp-ap-r',
          '--ag-prism-wp-ap-b',
          '--ag-prism-wp-ap-w',
          '--ag-prism-wp-ap-h',
          '--ag-prism-wp-sb-ap-t',
          '--ag-prism-wp-sb-ap-b',
          '--ag-prism-wp-sb-ap-h',
          '--ag-prism-wp-amb-rgb',
          '--ag-prism-wp-amb-top',
          '--ag-prism-wp-amb-rim',
          '--ag-prism-wp-brand-rgb',
          '--ag-prism-wp-brand-hex',
          '--ag-prism-wp-brand-fg',
          '--ag-prism-wp-brand-soft',
          '--ag-prism-wp-brand-border',
        ].forEach((p) => de.style.removeProperty(p));
        if (typeof de.style.length === 'number' && typeof de.style.item === 'function') {
          const extra = [];
          for (let i = 0; i < de.style.length; i++) {
            const k = de.style.item(i);
            if (k && (k.startsWith('--ag-prism-wp-') || k.startsWith('--ag-wp-'))) extra.push(k);
          }
          extra.forEach((p) => de.style.removeProperty(p));
        }
        ['--ag-prism-wp-opacity', '--ag-wp-prism-0-rgb', '--ag-wp-glow-0-rgb'].forEach((p) => de.style.removeProperty(p));
      }
    }
    try { document.body?.style?.removeProperty?.('--ag-prism-wp-conv-scrim'); } catch {}
    try {
      if (document.adoptedStyleSheets && typeof document.adoptedStyleSheets[Symbol.iterator] === 'function') {
        document.adoptedStyleSheets = Array.from(document.adoptedStyleSheets).filter((s) => !s || !s.__agWpSheet);
      }
    } catch {}
  } catch {}
  [
    '__agPrismWallpaper',
    '__agPrismWallpaperFactory',
    '__agPrismWallpaperRuntime',
    '__agPrismWallpaperRuntimeFactory',
    '__agPrismWallpaperSettingsUi',
    '__agPrismWallpaperSettingsI18n',
    '__agPrismWpSettingsI18n',
    '__prismMountWallpaperUi',
    '__agPrismWallpaperBridge',
    '__agPrismWallpaperResolve',
    '__agPrismWallpaperProcedural',
    '__agPrismWallpaperOpticsColor',
    '__agPrismWallpaperOpticsDna',
    '__agPrismWallpaperOpticsTokens',
    '__agPrismWallpaperOpticsCss',
    '__agPrismWallpaperOpticsLayout',
    '__agPrismWallpaperLivingStage',
    '__agPrismWallpaperHomePlaque',
    '__agPrismWallpaperHud',
    '__agPrismWallpaperHudFactory',
    '__agPrismWallpaperHudI18n',
    '__agPrismWallpaperHudStyles',
  ].forEach((k) => {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  });
  try {
    for (const k of Object.keys(window)) {
      if ((k.startsWith('__agPrismWallpaper') || k.startsWith('__agPrismWp')) && k !== '__agPrismWallpaperCall') {
        try { delete window[k]; } catch {}
        try { delete globalThis[k]; } catch {}
      }
    }
  } catch {}
  return { ok: true, status: 'off' };
})()`;

const PERIODIC_PICKER_REMOVE_EXPRESSION = `(() => {
  try { window.__agPrismPeriodicStub?.destroy?.(); } catch {}
  try { window.__agPrismPeriodicPicker?.destroy?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-periodic-picker'); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-pp-open'); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-pp-holding'); } catch {}
  try {
    document
      .querySelectorAll?.('#ag-prism-periodic-stub-css, #ag-prism-periodic-picker-css, #ag-prism-periodic-picker-root, .ag-pp-hold-ring, .ag-pp-mini-keycap')
      .forEach((n) => n.remove());
  } catch {}
  for (const k of ['__agPrismPeriodicStub', '__agPrismPeriodicStubFactory', '__agPeriodicPendingOpen', '__agPeriodicFullLoaded', '__agPeriodicStubHash', '__agPrismPeriodicPicker', '__agPrismPeriodicPickerFactory', '__prismPickerMode', '__agPeriodic2dStyle', '__agPeriodic2dView', '__agPeriodic2dPicker', '__agPeriodicI18n9Loc', '__agPrismKeyboard3D', '__agPrismPeriodicKeyboard3D', '__agPrismOledScreen', '__agPrismGrainAssets', '__agPeriodicAudioFx', '__agPeriodicModelCatalog', '__agPeriodicHostBridge', '__agPeriodicOrchLiveBadge', '__agPeriodicMockHost', '__agPeriodicBentoUi', '__agPeriodicPbrGrainAssets', '__agPeriodicOledScreen', '__agPeriodicKeyboard3D']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const SETTINGS_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismSettingsPanel || globalThis.__agPrismSettingsPanel)?.destroy?.(document); } catch {}
  try {
    const sec = document.getElementById('ag-cs-settings-sec');
    sec?.__agMascotStageApi?.dispose?.();
    sec?.remove?.();
  } catch {}
  try { (window.__agPrismSettingsExtBeta4 || globalThis.__agPrismSettingsExtBeta4)?.dispose?.(document); } catch {}
  try { document.getElementById?.('ag-prism-settings-bridge-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-settings-ext-beta4-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-settings-v101-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-local-fonts-list')?.remove?.(); } catch {}
  for (const k of ['__agSettingsReady', '__agOpenSettings', '__agToggleSettings', '__agPrismSettingsPanel', '__agPrismSettingsExtBeta4']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const MASCOT_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismMascotHop || globalThis.__agPrismMascotHop)?.dispose?.(); } catch {}
  try { window.__agDualMascotRig?.dispose?.(); } catch {}
  try { (window.__agPrism || window.__agClaudeStyle)?.sync?.(); } catch {}
  try { document.getElementById?.('ag-prism-mascot-hop-style')?.remove?.(); } catch {}
  try {
    document.querySelectorAll?.('.ag-cs-crab, .ag-cs-dual-stage, .ag-cs-crab-stage, .ag-cs-mascot-stage, .ag-v2-mascot-stage, .ag-v2-habitat-prop, .ag-prism-mascot-hop-layer').forEach((n) => {
      try { n.__agMascotApi?.dispose?.(); } catch {}
      n.remove?.();
    });
  } catch {}
  try { document.querySelectorAll?.('[data-ag-cs-crab-anchor]').forEach((n) => n.removeAttribute?.('data-ag-cs-crab-anchor')); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-cs-has-crab'); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-cs-mascot-drag'); } catch {}
  try { delete window.__agDualMascotRig; } catch {}
  try { delete globalThis.__agDualMascotRig; } catch {}
  try { delete window.__agPrismMascotArt; } catch {}
  try { delete globalThis.__agPrismMascotArt; } catch {}
  try { delete window.__agPrismMascotHop; } catch {}
  try { delete globalThis.__agPrismMascotHop; } catch {}
  try { delete window.__agPrismMascotWinterDecor; } catch {}
  try { delete globalThis.__agPrismMascotWinterDecor; } catch {}
  return { ok: true, status: 'off' };
})()`;

const SUGGESTER_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismSuggester || globalThis.__agPrismSuggester)?.destroy?.(); } catch {}
  try { (window.__agPrismSuggesterBridge || globalThis.__agPrismSuggesterBridge)?.dispose?.(); } catch {}
  try { document.getElementById?.('ag-prism-suggester-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-model-dd-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('[data-testid="prism-followup-cards"], [data-testid="prism-suggest-trigger"], [data-testid="prism-ghost-overlay"]')?.forEach?.((n) => n.remove()); } catch {}
  try {
    document.querySelectorAll?.('[data-ag-prism-ghost-active]')?.forEach?.((el) => {
      el.removeAttribute('data-ag-prism-ghost-active');
      el.style?.removeProperty?.('--ag-prism-ghost-min-h');
    });
  } catch {}
  try {
    const slot = document.querySelector?.('[data-testid="prism-suggester-slot"]');
    if (slot) {
      try { slot.__agPrismSgUiHandle?.destroy?.(); } catch {}
      slot.__agPrismSgUiHandle = null;
      while (slot.firstChild) slot.removeChild(slot.firstChild);
    }
  } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-suggester'); } catch {}
  try { delete window.__agPrismSuggester; } catch {}
  try { delete globalThis.__agPrismSuggester; } catch {}
  try { delete window.__agPrismSuggesterFactory; } catch {}
  try { delete globalThis.__agPrismSuggesterFactory; } catch {}
  try { delete window.__agPrismSuggesterSettingsUi; } catch {}
  try { delete globalThis.__agPrismSuggesterSettingsUi; } catch {}
  try { delete window.__prismMountSuggesterUi; } catch {}
  try { delete globalThis.__prismMountSuggesterUi; } catch {}
  try { delete window.__agPrismSuggesterBridge; } catch {}
  try { delete globalThis.__agPrismSuggesterBridge; } catch {}
  try { delete window.__agPrismSuggesterResolve; } catch {}
  try { delete globalThis.__agPrismSuggesterResolve; } catch {}
  return { ok: true, status: 'off' };
})()`;

const HOME_STUDIO_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrism || window.__agClaudeStyle)?.detachHomeStudio?.(); } catch {}
  try { document.getElementById?.('ag-prism-studio-v101-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('.ag-cs-home-panel-seat, .ag-cs-home-panel')?.forEach?.((n) => n.remove()); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-scope'); } catch {}
  try { delete window.__agPrismHomeStudioPanel; } catch {}
  try { delete globalThis.__agPrismHomeStudioPanel; } catch {}
  try { delete window.__agHomeStudioPanel; } catch {}
  try { delete globalThis.__agHomeStudioPanel; } catch {}
  try { delete window.__agPrismHomeStorage; } catch {}
  try { delete globalThis.__agPrismHomeStorage; } catch {}
  try { delete window.__agPrismHomeExpand; } catch {}
  try { delete globalThis.__agPrismHomeExpand; } catch {}
  try { delete window.__agPrismHomeModelsChart; } catch {}
  try { delete globalThis.__agPrismHomeModelsChart; } catch {}
  try { delete window.__agPrismHomeI18n; } catch {}
  try { delete globalThis.__agPrismHomeI18n; } catch {}
  try { delete window.__agCsUsageCore; } catch {}
  try { delete globalThis.__agCsUsageCore; } catch {}
  return { ok: true, status: 'off' };
})()`;

const TELEMETRY_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrism || window.__agClaudeStyle)?.detachTelemetry?.(); } catch {}
  try { (window.__agCsPulseBridgeInst || globalThis.__agCsPulseBridgeInst)?.destroy?.(); } catch {}
  try { (window.__agPrismTelemetry || globalThis.__agPrismTelemetry)?.destroy?.(); } catch {}
  ${buildExternalPulseShadowCleanupSnippet({ includePrismHostAttrs: true, fallbackSelector: '[data-ag-prism-fallback="1"],style[data-pv-static="1"]', wrapTry: true })}
  ${buildHiddenExternalRestoreSnippet({ camelFallback: true, wrapTry: true })}
  for (const k of ['__agPrismTelemetry','__agVialCore','__agPrismCapsuleSkin','__agCsSideQuestionCid','__agPrismSqStoreRef','__agCsPulseVialBridge','__agCsPulseBridgeInst','__agPrismMetricsBridge','__agCsPulseCardLayout','__agCsTelemetrySpeedCard', '__agPrismRendererRpc', '__agPrismLazyQuota', '__agPrismMetricsLast', '__agPrismMetricsInflight']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  for (const r of [window, globalThis]) {
    try {
      const extB = r?.__agPulseExternalBridge;
      if (extB !== undefined && (typeof extB !== 'function' || extB.__agPrismOwned === 1)) {
        delete r.__agPulseExternalBridge;
      }
    } catch {}
  }
  try {
    const extActive = Boolean(typeof window !== 'undefined' && window && (window.__agPulseDispose || (window.agPulseHost && !window.agPulseHost.__prismFallback)));
    if (typeof window !== 'undefined' && window && !extActive && window.__agPulseInlineInstalled === true) {
      window.__agPulseInlineInstalled = false;
    }
  } catch {}
  return { ok: true, status: 'off' };
})()`;

const EFFORT_SLIDER_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismEffortSlider || globalThis.__agPrismEffortSlider)?.destroy?.(); } catch {}
  try {
    if (window.__agCodexEffortSliderInstance && window.__agCodexEffortSliderInstance.__prismOwned) {
      try { window.__agCodexEffortSliderInstance.stop?.(); } catch {}
      delete window.__agCodexEffortSliderInstance;
    }
  } catch {}
  try { document.querySelector?.('#ag-codex-effort-slider-styles[data-ag-prism-slider="1"]')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-effort-slider-hide')?.remove?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ces-slider-ready'); } catch {}
  for (const k of ['__agCrystalPrismCore','__agOrchCrystalPanel','__agEffortSliderI18n','__agPrismModelSync','__agPrismEffortSlider','AntigravityCodexEffortSlider','__agCodexEffortSliderDisableAutoBoot']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const WORKBENCH_ENHANCER_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrism || window.__agClaudeStyle)?.detachHostEnhancer?.(); } catch {}
  try {
    document.querySelectorAll?.('.ag-cs-code-fold-btn,.ag-cs-nav-outline-popover,.ag-cs-nav-outline-trigger,.ag-cs-sb-more-wrap,.ag-cs-mid-scroll-reticle')?.forEach?.((n) => n.remove());
  } catch {}
  try { delete window.__agPrismHostEnhancer; } catch {}
  try { delete globalThis.__agPrismHostEnhancer; } catch {}
  try { delete window.__agPrismHostStyleIndex; } catch {}
  try { delete globalThis.__agPrismHostStyleIndex; } catch {}
  try { delete window.__agPrismSidebarMotion; } catch {}
  try { delete globalThis.__agPrismSidebarMotion; } catch {}
  try { delete window.__agPrismMiddleAutoscroll; } catch {}
  try { delete globalThis.__agPrismMiddleAutoscroll; } catch {}
  try { delete window.__agPrismMiddleScrollActive; } catch {}
  try { delete globalThis.__agPrismMiddleScrollActive; } catch {}
  return { ok: true, status: 'off' };
})()`;

const CONTEXT_MENU_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismContextMenu || globalThis.__agPrismContextMenu)?.destroy?.(); } catch {}
  try { (window.__agPrismContextMenuTurnBar || globalThis.__agPrismContextMenuTurnBar)?.destroy?.(); } catch {}
  try { document.getElementById?.('ag-prism-ctx-menu-css')?.remove?.(); } catch {}
  try { document.getElementById?.('ag-prism-share-card-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('.ag-cs-ctx-menu,.ag-cs-ctx-toast,.ag-prism-share-backdrop,[data-ag-prism-ctx-menu="1"],[data-ag-prism-turn-btn],[data-ag-prism-turn-bar="1"],.ag-prism-turn-bar-menu')?.forEach?.((n) => n.remove()); } catch {}
  try {
    const portal = document.getElementById?.('ag-prism-overlay-portal');
    if (portal && (typeof portal.childElementCount === 'number' ? portal.childElementCount === 0 : Array.isArray(portal.children) && portal.children.length === 0)) portal.remove();
  } catch {}
  for (const k of ['__agPrismContextMenu', '__agPrismContextMenuTurnBar', '__agPrismContextMenuZones', '__agPrismContextMenuShareCard', '__agPrismContextMenuShare', '__agPrismContextMenuStyles', '__agPrismContextMenuCss', '__agPrismContextMenuI18n']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const PROJECT_PARTITIONS_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismProjectPartitions || globalThis.__agPrismProjectPartitions)?.destroy?.(); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-prism-project-partitions'); } catch {}
  for (const id of ['ag-prism-project-partitions-css', 'ag-prism-part-hide-css', 'ag-prism-partitions-dnd-css']) {
    try { document.getElementById?.(id)?.remove?.(); } catch {}
  }
  try {
    document.querySelectorAll?.('.ag-pp-drag-src,.ag-pp-drop-target')?.forEach?.((n) => n.classList?.remove('ag-pp-drag-src', 'ag-pp-drop-target'));
  } catch {}
  try {
    document.querySelectorAll?.('.ag-prism-partitions-root,.ag-prism-part-add-btn,.ag-prism-part-menu-item,.ag-prism-part-menu-sep,.ag-prism-part-popup,.ag-prism-part-dialog-backdrop,.ag-pp-drop-line,.ag-pp-drag-ghost,.ag-pp-sec-expall,.ag-pp-sec-addproj')?.forEach?.((n) => n.remove());
  } catch {}
  for (const k of ['__agPrismProjectPartitions', '__agPrismProjectPartitionsFactory', '__agPrismProjectPartitionsUi', '__agPrismProjectPartitionsHost', '__agPrismPartitionsDnd']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const PRISM_DOCK_REMOVE_EXPRESSION = `(() => {
  try {
    const gen = (Number(globalThis.__agPrismDockMountGen || window.__agPrismDockMountGen) || 0) + 1;
    globalThis.__agPrismDockMountGen = gen;
    window.__agPrismDockMountGen = gen;
  } catch {}
  try { (window.__agPrismDock || globalThis.__agPrismDock)?.destroy?.(); } catch {}
  try { (window.__agPrismDockBridge || globalThis.__agPrismDockBridge)?.dispose?.(); } catch {}
  try { document.getElementById?.('ag-prism-dock-trigger-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('[data-testid="ag-prism-dock-trigger"], [data-testid="ag-prism-dock-host"], #ag-prism-theme-toggle, .ag-prism-theme-toast')?.forEach?.((n) => n.remove()); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-dock-sheet-yield'); } catch {}
  try { document.documentElement?.removeAttribute?.('data-ag-dock-right-slot-yield'); } catch {}
  try { document.documentElement?.style?.removeProperty?.('--ag-dock-user-width'); } catch {}
  try {
    const portal = document.getElementById?.('ag-prism-overlay-portal');
    if (portal && (typeof portal.childElementCount === 'number' ? portal.childElementCount === 0 : Array.isArray(portal.children) && portal.children.length === 0)) portal.remove();
  } catch {}
  for (const k of ['__agPrismDock', '__agPrismDockReopenState', '__agPrismDockModules', '__agPrismDockSlots', '__agPrismDockI18n', '__agPrismDockBridges', '__agPrismDockStore', '__agPrismDockUiKit', '__agPrismDockSpecimen', '__agPrismDockCssText', '__agPrismDockCodeHash', '__agPrismDockBridge', '__agPrismDockResolve', '__agPrismAgyDockManaged', '__agPrismHostSettingsBridge', '__agPrismDockSystemAbout', '__agPrismDockSystemModules', '__agPrismDockHostTrigger', '__agPrismDockShuttle', '__agPrismDockAiProfiles', '__agPrismDockWallpaperOptics', '__agPrismDockWeProps', '__agPrismDockWePropsHash', '__agPrismDockWePropsParser', '__agPrismDockWpGallery', '__agPrismDockWpGalleryHash', '__agPrismDockWpGalleryFilter', '__agStarTavernStage', '__agStarTavernStageHash', '__agPrismThemeToggle', '__agPrismToggleTheme']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const VISUAL_ACCENTS_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismVisualAccentsPending || globalThis.__agPrismVisualAccentsPending)?.(); } catch {}
  try { (window.__agPrismVisualAccents || globalThis.__agPrismVisualAccents)?.destroy?.(); } catch {}
  try {
    const r = document.documentElement;
    if (r) {
      r.removeAttribute?.('data-ag-prism-bubble-style');
      r.removeAttribute?.('data-ag-prism-perm-tone');
    }
  } catch {}
  try { document.getElementById?.('ag-prism-visual-accents-css')?.remove?.(); } catch {}
  try { document.querySelectorAll?.('[data-ag-prism-va-icon]')?.forEach?.((n) => n.remove?.()); } catch {}
  try { document.querySelectorAll?.('[data-ag-prism-va-orig-svg]')?.forEach?.((n) => n.removeAttribute?.('data-ag-prism-va-orig-svg')); } catch {}
  try {
    document.querySelectorAll?.('[data-ag-prism-perm-preset],[data-ag-prism-va-selected]')?.forEach?.((n) => {
      n.removeAttribute?.('data-ag-prism-perm-preset');
      n.removeAttribute?.('data-ag-prism-va-selected');
    });
  } catch {}
  for (const k of ['__agPrismVisualAccents', '__agPrismVisualAccentsFactory', '__agPrismVisualAccentsPending']) {
    try { delete window[k]; } catch {}
    try { delete globalThis[k]; } catch {}
  }
  return { ok: true, status: 'off' };
})()`;

const PROJECT_GIT_REMOVE_EXPRESSION = `(() => {
  try { (window.__agPrismProjectGit || globalThis.__agPrismProjectGit)?.destroy?.(); } catch {}
  try { document.querySelectorAll?.('[data-ag-prism-pgit]')?.forEach?.((n) => n.remove()); } catch {}
  try { document.getElementById?.('ag-prism-project-git-css')?.remove?.(); } catch {}
  try { delete window.__agPrismProjectGit; } catch {}
  try { delete globalThis.__agPrismProjectGit; } catch {}
  try { delete window.__agPrismProjectGitResolve; } catch {}
  return { ok: true, status: 'off' };
})()`;

const CHANNEL_TEARDOWN_MAP = Object.freeze({
  omni: OMNI_REMOVE_EXPRESSION,
  sidebar: SIDEBAR_REMOVE_EXPRESSION,
  hostI18n: HOST_I18N_REMOVE_EXPRESSION,
  swarmI18n: SWARM_I18N_REMOVE_EXPRESSION,
  thought: THOUGHT_REMOVE_EXPRESSION,
  inlineDiff: INLINE_DIFF_REMOVE_EXPRESSION,
  wallpaper: WALLPAPER_REMOVE_EXPRESSION,
  periodicPicker: PERIODIC_PICKER_REMOVE_EXPRESSION,
  settings: SETTINGS_REMOVE_EXPRESSION,
  mascot: MASCOT_REMOVE_EXPRESSION,
  mascotBond: MASCOT_BOND_REMOVE_EXPRESSION,
  suggester: SUGGESTER_REMOVE_EXPRESSION,
  homeStudio: HOME_STUDIO_REMOVE_EXPRESSION,
  telemetry: TELEMETRY_REMOVE_EXPRESSION,
  effortSlider: EFFORT_SLIDER_REMOVE_EXPRESSION,
  workbenchEnhancer: WORKBENCH_ENHANCER_REMOVE_EXPRESSION,
  contextMenu: CONTEXT_MENU_REMOVE_EXPRESSION,
  projectPartitions: PROJECT_PARTITIONS_REMOVE_EXPRESSION,
  sidePanelVtabs: SIDE_PANEL_VTABS_REMOVE_EXPRESSION,
  customAssets: CUSTOM_ASSETS_REMOVE_EXPRESSION,
  prismDock: PRISM_DOCK_REMOVE_EXPRESSION,
  visualAccents: VISUAL_ACCENTS_REMOVE_EXPRESSION,
  promptEnhancer: PROMPT_ENHANCER_REMOVE_EXPRESSION,
  contextGuard: CONTEXT_GUARD_REMOVE_EXPRESSION,
  composerDrafts: COMPOSER_DRAFTS_REMOVE_EXPRESSION,
  hostPerf: require('./builders-ch26.cjs').HOST_PERF_REMOVE_EXPRESSION,
  codexFlow: require('./builders-ch27.cjs').CODEX_FLOW_REMOVE_EXPRESSION,
  sideStage: require('./builders-ch28-ch29.cjs').SIDE_STAGE_REMOVE_EXPRESSION,
  nativeSkin: require('./builders-ch28-ch29.cjs').NATIVE_SKIN_REMOVE_EXPRESSION,
  projectGit: PROJECT_GIT_REMOVE_EXPRESSION,
});

module.exports = {
  OMNI_REMOVE_EXPRESSION,
  SIDEBAR_REMOVE_EXPRESSION,
  HOST_I18N_REMOVE_EXPRESSION,
  ISOLATED_HOST_I18N_PAUSE_EXPRESSION,
  ISOLATED_HOST_I18N_RESUME_EXPRESSION,
  SWARM_I18N_REMOVE_EXPRESSION,
  THOUGHT_REMOVE_EXPRESSION,
  INLINE_DIFF_REMOVE_EXPRESSION,
  WALLPAPER_REMOVE_EXPRESSION,
  PERIODIC_PICKER_REMOVE_EXPRESSION,
  SETTINGS_REMOVE_EXPRESSION,
  MASCOT_REMOVE_EXPRESSION,
  MASCOT_BOND_REMOVE_EXPRESSION,
  SUGGESTER_REMOVE_EXPRESSION,
  HOME_STUDIO_REMOVE_EXPRESSION,
  TELEMETRY_REMOVE_EXPRESSION,
  EFFORT_SLIDER_REMOVE_EXPRESSION,
  WORKBENCH_ENHANCER_REMOVE_EXPRESSION,
  CONTEXT_MENU_REMOVE_EXPRESSION,
  PROJECT_PARTITIONS_REMOVE_EXPRESSION,
  SIDE_PANEL_VTABS_REMOVE_EXPRESSION,
  CUSTOM_ASSETS_REMOVE_EXPRESSION,
  PRISM_DOCK_REMOVE_EXPRESSION,
  VISUAL_ACCENTS_REMOVE_EXPRESSION,
  PROMPT_ENHANCER_REMOVE_EXPRESSION,
  CONTEXT_GUARD_REMOVE_EXPRESSION,
  COMPOSER_DRAFTS_REMOVE_EXPRESSION,
  HOST_PERF_REMOVE_EXPRESSION: require('./builders-ch26.cjs').HOST_PERF_REMOVE_EXPRESSION,
  CODEX_FLOW_REMOVE_EXPRESSION: require('./builders-ch27.cjs').CODEX_FLOW_REMOVE_EXPRESSION,
  PROJECT_GIT_REMOVE_EXPRESSION,
  CHANNEL_TEARDOWN_MAP,
};
