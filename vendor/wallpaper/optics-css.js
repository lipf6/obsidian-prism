// Obsidian Prism - Channel 7 v5 Optical Base Stylesheet & DOM Constants Module (Part 1)
// Strictly 100% pure ASCII, 0 pseudo-has, 0 stepped keyframes, 0 oklch color-mix,
// 0 broken body-attr dead rules, 0 <=4-char CSS custom properties, balanced braces.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const loadSibling = (gKey, rel) =>
    G[gKey] || (typeof window !== 'undefined' && window[gKey]) ||
    (typeof require === 'function' ? (() => { try { return require(rel); } catch { return null; } })() : null);
  const stagesMod = loadSibling('__agPrismWpOpticsCssStages', './optics-css-stages.js');
  const theaterMod = loadSibling('__agPrismWpOpticsCssTheater', './optics-css-theater.js');
  const surfacesMod = loadSibling('__agPrismWpOpticsCssSurfaces', './optics-css-surfaces.js');
  const secondaryMod = loadSibling('__agPrismWpOpticsCssSecondary', './optics-css-secondary.js');

  const WALLPAPER_ROOT_ID = 'ag-prism-wallpaper-root';
  const WALLPAPER_STYLE_ID = 'ag-prism-wallpaper-css';
  const WALLPAPER_VARS_STYLE_ID = 'ag-prism-wp-vars-css';
  const WALLPAPER_SPLIT_ID = 'ag-prism-wp-split-curtain';
  const WALLPAPER_PLAQUE_ID = 'ag-prism-wp-plaque';
  const WALLPAPER_FG_CANVAS_ID = (theaterMod && theaterMod.THEATER_ELEMENT_IDS && theaterMod.THEATER_ELEMENT_IDS.FG_CANVAS_ID) || 'ag-prism-wp-fg-canvas';
  const WALLPAPER_HITL_RIM_ID = (theaterMod && theaterMod.THEATER_ELEMENT_IDS && theaterMod.THEATER_ELEMENT_IDS.HITL_RIM_ID) || 'ag-prism-wp-hitl-rim';
  const WALLPAPER_RIPPLE_RING_ID = (theaterMod && theaterMod.THEATER_ELEMENT_IDS && theaterMod.THEATER_ELEMENT_IDS.RIPPLE_RING_ID) || 'ag-prism-wp-ripple-ring';
  const THEATER_ACT_ATTR = (theaterMod && theaterMod.THEATER_ACT_ATTR) || 'data-ag-wp-act';
  const THEATER_DEPTH_ATTR = (theaterMod && theaterMod.THEATER_DEPTH_ATTR) || 'data-ag-wp-depth-sandwich';
  const THEATER_RIPPLE_ATTR = (theaterMod && theaterMod.THEATER_RIPPLE_ATTR) || 'data-ag-wp-ripple';
  const THEATER_MOOD_ATTR = (theaterMod && theaterMod.THEATER_MOOD_ATTR) || 'data-ag-wp-mood';
  const THEATER_HTML_ATTRS = Array.isArray(theaterMod && theaterMod.THEATER_HTML_ATTRS)
    ? theaterMod.THEATER_HTML_ATTRS.slice()
    : [THEATER_ACT_ATTR, THEATER_DEPTH_ATTR, THEATER_RIPPLE_ATTR, THEATER_MOOD_ATTR];
  const WALLPAPER_HTML_ATTR = 'data-ag-prism-wallpaper';
  const WALLPAPER_LIVE_ATTR = 'data-ag-wp-live';
  const WALLPAPER_VIDEO_BLUR_ATTR = 'data-ag-wp-video-blur';
  const WALLPAPER_MICA_ATTR = 'data-ag-wp-mica';
  const WALLPAPER_HOLE_ATTR = 'data-ag-prism-wallpaper-hole';
  const WALLPAPER_PEEK_ATTR = 'data-ag-prism-wp-peek';
  const WALLPAPER_SPLIT_ATTR = 'data-ag-prism-wp-split';
  const WALLPAPER_RIM_ATTR = 'data-ag-prism-wp-rim';
  const WALLPAPER_STAGE_ATTR = 'data-ag-prism-wp-stage';
  const WALLPAPER_SCENE_ATTR = 'data-ag-prism-wp-scene';
  const WALLPAPER_NARROW_ATTR = 'data-ag-prism-wp-narrow';
  const WALLPAPER_GRAIN_ATTR = 'data-ag-prism-wp-grain';
  const WALLPAPER_BREATH_ATTR = 'data-ag-prism-wp-breath';
  const WALLPAPER_AP_RIGHT_ATTR = 'data-ag-prism-wp-ap-right';
  const WALLPAPER_AP_SIDE_ATTR = 'data-ag-prism-wp-ap-side';
  const WALLPAPER_CURATED_ATTR = 'data-ag-prism-wp-curated';
  const WALLPAPER_PAPER_VEIL_ATTR = 'data-ag-prism-wp-paper-veil';
  const WALLPAPER_BRAND_ATTR = 'data-ag-prism-wp-brand';
  const WALLPAPER_AMB_ATTR = 'data-ag-prism-wp-amb';
  const WALLPAPER_CURTAIN_ATTR = 'data-ag-prism-wp-curtain';
  const WALLPAPER_FOCUS_ATTR = 'data-ag-prism-wp-focus';
  const WALLPAPER_SURFACE_ATTR = 'data-ag-wp-surface';
  const WALLPAPER_BOTTOM_AURA_ATTR = 'data-ag-wp-bottom-aura';
  const WALLPAPER_SPLIT_PANES_ATTR = 'data-ag-wp-split-panes';
  const WALLPAPER_OVERVIEW_ATTR = 'data-ag-wp-overview';
  const WALLPAPER_DOCK_OPEN_ATTR = 'data-ag-dock-open';
  const WALLPAPER_ADAPTIVE_TINT_ATTR = 'data-ag-wp-adaptive-tint';
  const WALLPAPER_TINT_ATTR = 'data-ag-wp-tint';
  const WALLPAPER_PERSONA_ATTR = 'data-ag-wp-persona';
  const WALLPAPER_MONO_ATTR = 'data-ag-wp-mono';
  const WALLPAPER_ADMIRE_ATTR = 'data-ag-wp-admire';
  const WALLPAPER_BRIGHT_VEIL_ATTR = 'data-ag-wp-bright-veil';
  const WALLPAPER_SB_SCROLLED_ATTR = 'data-ag-wp-sb-scrolled';
  const SURFACE_HTML_ATTRS = Array.isArray(surfacesMod && surfacesMod.SURFACE_HTML_ATTRS)
    ? surfacesMod.SURFACE_HTML_ATTRS.slice()
    : [WALLPAPER_DOCK_OPEN_ATTR, WALLPAPER_ADAPTIVE_TINT_ATTR, WALLPAPER_TINT_ATTR, WALLPAPER_PERSONA_ATTR, WALLPAPER_MONO_ATTR, WALLPAPER_ADMIRE_ATTR];

  const HTML_ATTRS = [
    WALLPAPER_HTML_ATTR, WALLPAPER_LIVE_ATTR, WALLPAPER_VIDEO_BLUR_ATTR, WALLPAPER_MICA_ATTR,
    WALLPAPER_HOLE_ATTR, WALLPAPER_PEEK_ATTR, WALLPAPER_SPLIT_ATTR, WALLPAPER_RIM_ATTR,
    WALLPAPER_STAGE_ATTR, WALLPAPER_SCENE_ATTR, WALLPAPER_NARROW_ATTR, WALLPAPER_GRAIN_ATTR,
    WALLPAPER_BREATH_ATTR, WALLPAPER_AP_RIGHT_ATTR, WALLPAPER_AP_SIDE_ATTR, WALLPAPER_CURATED_ATTR,
    WALLPAPER_PAPER_VEIL_ATTR, WALLPAPER_BRAND_ATTR, WALLPAPER_AMB_ATTR, WALLPAPER_CURTAIN_ATTR,
    WALLPAPER_FOCUS_ATTR, WALLPAPER_SURFACE_ATTR, WALLPAPER_BOTTOM_AURA_ATTR, WALLPAPER_SPLIT_PANES_ATTR,
    WALLPAPER_OVERVIEW_ATTR, WALLPAPER_BRIGHT_VEIL_ATTR, WALLPAPER_SB_SCROLLED_ATTR,
    ...SURFACE_HTML_ATTRS, ...THEATER_HTML_ATTRS,
  ];

  const NO_TR_ATTRS = [
    ['translate', 'no'],
    ['data-no-translate', 'true'],
    ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'],
    ['data-antigravity-zh-skip', '1'],
    ['data-ag-no-i18n', ''],
    ['data-agi18n-ignore', 'true'],
  ];

  function markNoTrOwned(el) {
    if (el && typeof el.setAttribute === 'function') {
      for (let i = 0; i < NO_TR_ATTRS.length; i++) el.setAttribute(NO_TR_ATTRS[i][0], NO_TR_ATTRS[i][1]);
      el.setAttribute('data-ag-owned', '1');
    }
    return el;
  }

  // Tiered single-attribute live gates beating style.css !important rules with 0 :not()
  const WP_ON = 'html[data-ag-prism-wallpaper="on"]';
  const _L = '[data-ag-wp-live]';
  const WP_1 = `html${_L}`, WP_2 = `html${_L.repeat(2)}`, WP_3 = `html${_L.repeat(3)}`;
  const WP_4 = `html${_L.repeat(4)}`, WP_6 = `html${_L.repeat(6)}`, WP_7 = `html${_L.repeat(7)}`, WP_9 = `html${_L.repeat(9)}`;
  const WP_D1 = 'html[data-ag-wp-live="dark"]', WP_D2 = `${WP_D1}${_L}`, WP_D3 = `${WP_D1}${_L.repeat(2)}`;
  const WP_D4 = `${WP_D1}${_L.repeat(3)}`, WP_D5 = `${WP_D1}${_L.repeat(4)}`, WP_D7 = `${WP_D1}${_L.repeat(6)}`;
  const WP_L1 = 'html[data-ag-wp-live="light"]', WP_L4 = `${WP_L1}${_L.repeat(3)}`;
  const WP_5 = `html${_L.repeat(5)}`;
  const WP_LIVE = WP_9;
  const WP_BLEED_CLEAR = `${WP_1}[data-ag-prism-wp-scene="conv"][data-ag-wp-surface="clear"]:not([data-ag-wp-split-panes="1"],[data-ag-wp-admire="1"],[data-ag-prism-wp-peek="1"])`;
  const wpSafe = (htmlPreds = '') => `${WP_LIVE}${htmlPreds}`;
  const wpNoPeek = (htmlPreds = '') => `${WP_LIVE}${htmlPreds}`;

  const GLASS_BLUR = 'var(--ag-wp-glass-flt,blur(var(--ag-wp-glass-blur,14px)) saturate(var(--ag-wp-glass-sat,108%)))';
  const NO_TR_10 = 'html:is(.no-transitions,.ag-th-sw):not(#_):not(#_)';
  const G_RGB = 'var(--ag-wp-glass-rgb,22,26,36)';
  const G_BD = 'var(--ag-wp-glass-border,#ffffff17)';
  const G_RIM = 'var(--ag-wp-glass-rim,#ffffff1a)';
  const G_RIM9 = 'var(--ag-wp-glass-rim,#ffffff17)';
  const SH_MD = 'var(--ag-wp-sh-md,0 10px 28px -12px #0000005c)';
  const SH_LG = 'var(--ag-wp-sh-lg,0 16px 40px -14px #00000070)';
  const SH_SM = 'var(--ag-wp-sh-sm,0 2px 10px -4px #00000047)';
  const EASE_OUT = 'cubic-bezier(.16,1,.3,1)', EASE_SM = 'cubic-bezier(.22,1,.36,1)';

  // Strictly 30 zero-descendant-consumer auxiliary/legacy html vars registered with inherits:false to stop whole-DOM style recalc
  const NON_INHERITED_AUX_VARS = [
    '--ag-prism-wp-sidebar-rgb', '--ag-prism-wp-tint-rgb', '--ag-prism-wp-reading-alpha', '--ag-prism-wp-sidebar-alpha',
    '--ag-prism-wp-home-alpha', '--ag-prism-wp-shell-alpha', '--ag-prism-wp-px', '--ag-prism-wp-py', '--ag-prism-wp-scale',
    '--ag-prism-wp-l0', '--ag-prism-wp-l0-rgb', '--ag-prism-wp-l1', '--ag-prism-wp-l1-rgb', '--ag-prism-wp-l4', '--ag-prism-wp-l4-rgb',
    '--ag-prism-wp-code-bg', '--ag-prism-wp-rim-top', '--ag-prism-wp-surf-alpha', '--ag-prism-wp-comp-alpha',
    '--ag-prism-wp-focal-x', '--ag-prism-wp-focal-y', '--ag-prism-wp-col-right', '--ag-prism-wp-sidebar-melt',
    '--ag-prism-wp-ap-r', '--ag-prism-wp-ap-b', '--ag-prism-wp-sb-ap-t', '--ag-prism-wp-sb-ap-b', '--ag-prism-wp-sb-ap-h',
    '--ag-prism-wp-top-guard', '--ag-wp-titlebar-overlay-fg',
  ];

  const BASE_CSS_RULES = [
    // Houdini @property (inherits:false): 14 core root/ambilight/mica vars + 30 zero-descendant auxiliary vars
    '@property --ag-prism-wp-opacity{syntax:"<number>";inherits:false;initial-value:0.28}',
    '@property --ag-prism-wp-blur{syntax:"<length>";inherits:false;initial-value:4px}',
    '@property --ag-prism-wp-filter{syntax:"*";inherits:false;initial-value:blur(4px)}',
    '@property --ag-prism-wp-blur-pad{syntax:"<length>";inherits:false;initial-value:0px}',
    '@property --ag-prism-wp-dim{syntax:"<number>";inherits:false;initial-value:0.12}',
    '@property --ag-prism-wp-fit{syntax:"cover | contain";inherits:false;initial-value:cover}',
    '@property --ag-prism-wp-amb-rgb{syntax:"*";inherits:false;initial-value:18,20,28}',
    '@property --ag-prism-wp-amb-top{syntax:"*";inherits:false;initial-value:rgba(255,255,255,0.09)}',
    '@property --ag-prism-wp-amb-rim{syntax:"*";inherits:false;initial-value:91,137,214}',
    '@property --ag-wp-mica-top{syntax:"*";inherits:false;initial-value:none}',
    '@property --ag-wp-mica-side{syntax:"*";inherits:false;initial-value:none}',
    '@property --ag-wp-mica-aux{syntax:"*";inherits:false;initial-value:none}',
    '@property --ag-wp-mica-input{syntax:"*";inherits:false;initial-value:none}',
    '@property --ag-wp-mica-read{syntax:"*";inherits:false;initial-value:none}',
    ...NON_INHERITED_AUX_VARS.map((v) => `@property ${v}{syntax:"*";inherits:false;initial-value:initial}`),

    // Safe scroll-viewport layout/style containment + single-pane clear header bleed scroll compensation (0 mask-image/paint/content-visibility)
    `${WP_1} [data-testid="autoscroll-viewport"]{contain:layout style !important;}`,
    `${WP_BLEED_CLEAR} [data-main-content-body] [data-testid="autoscroll-viewport"]{scroll-padding-top:48px !important;}`,
    `${WP_BLEED_CLEAR} [data-main-content-body] [data-testid="autoscroll-viewport"]>:is(div.mx-auto.w-full,div.relative.flex.flex-col){padding-top:40px !important;}`,

    // Root wallpaper canvas & media stage (unified obsidian dark cinema stage)
    '#ag-prism-wallpaper-root{position:fixed;inset:0;z-index:-1;background:var(--body-background,var(--background,#0B0B0E));pointer-events:none;overflow:hidden;contain:strict;opacity:0;visibility:hidden;transition:opacity .24s;' +
      `& .ag-prism-wp-stage{position:absolute;inset:calc(-1*var(--ag-prism-wp-blur-pad,0px));width:calc(100% + 2*var(--ag-prism-wp-blur-pad,0px));height:calc(100% + 2*var(--ag-prism-wp-blur-pad,0px));z-index:0;transform:translate3d(0,0,0);will-change:transform;transition:transform .26s ease-out;pointer-events:none}` +
      `& .ag-prism-wp-media{position:absolute;inset:0;width:100%;height:100%;object-fit:var(--ag-prism-wp-fit,cover);object-position:var(--ag-prism-wp-obj-pos,center);opacity:var(--ag-prism-wp-media-opacity,var(--ag-prism-wp-opacity,1));filter:var(--ag-prism-wp-filter,blur(4px));transform:translateZ(0);pointer-events:none;user-select:none;display:block;transition:opacity .35s ease-out,filter .35s ease-out,object-position .35s ease-out}` +
      '& .ag-prism-wp-fx{position:absolute;inset:0;width:100%;height:100%;z-index:0;opacity:var(--ag-prism-wp-media-opacity,1);pointer-events:none;display:block;transition:opacity .35s}' +
      `& .ag-prism-wp-dim{position:absolute;inset:0;z-index:1;pointer-events:none;background:rgba(var(--ag-wp-glass-rgb,var(--ag-prism-wp-scrim-rgb,18,20,28)),var(--ag-wp-dim-alpha,var(--ag-prism-wp-dim,.12)));transition:opacity .35s ease-out,background-color .35s ease-out}` +
      '& .ag-prism-wp-grain{position:absolute;inset:0;z-index:1;pointer-events:none;opacity:0;background-repeat:repeat;background-size:128px 128px;mix-blend-mode:normal;transition:opacity .3s}}',
    '#ag-prism-wallpaper-root canvas.ag-prism-wp-live-scene{filter:none;}',
    `${WP_ON}:not([data-ag-theme-id="borealis"]){& #ag-prism-wallpaper-root{opacity:1;visibility:visible}&[data-ag-cs-motion="off"] #ag-prism-wallpaper-root{transition:none!important}}`,
    'html[data-ag-cs-motion="off"] #ag-prism-wallpaper-root .ag-prism-wp-stage{transition:none!important;transform:none!important}',
    `${WP_D1}[data-ag-prism-wp-grain="1"] #ag-prism-wallpaper-root .ag-prism-wp-grain{opacity:.75}`,

    // Antigravity v2.34+ outer shell, nested .agy-sheet flex-1 penetration & structural transparent baseline (0 :not())
    `${WP_6}>body{background-color:transparent !important;background-image:none !important;}`,
    `${WP_6} :is(.agy-shell,.agy-inset-shell,.agy-sheet,[data-ag-cs-home-sheet="1"],[data-main-content-body]){background:transparent !important;}`,
    `${WP_6} .agy-sheet>div.flex-1.min-h-0.flex.flex-col,${WP_6} .agy-sheet>div.flex-1.min-h-0.flex.flex-col>div.flex-1.min-w-0.h-full{background:transparent !important;}`,
    `${WP_6} :is(.agy-shell,.agy-inset-shell,.agy-sheet,[data-main-content-body],[data-testid="sidebar-split"],[data-testid="sidebar-split"]>div:first-child){background-color:transparent !important;background-image:none !important;transition:opacity .28s,margin .42s ${EASE_OUT},border-radius .42s ${EASE_OUT},box-shadow .42s ${EASE_OUT}}`,
    `${WP_6} [data-ag-cs-conv-seat="1"]{background-color:transparent !important;background-image:none !important;transition:opacity .42s ${EASE_OUT},background-color .42s ${EASE_OUT}}`,
    `${WP_6} [data-testid="subagent-tab-composer"] [data-testid="agent-input-box"]{background:transparent !important;backdrop-filter:none !important;border:0 !important;box-shadow:none !important;}`,

    // Stage-less L0 fallback scrims (active briefly before L1 stage attribute arrives)
    `${WP_D4}:not([data-ag-prism-wp-stage]) :is(aside,[data-testid="sidebar-split"]>div:first-child,.agy-shell .bg-sidebar){background-color:rgba(${G_RGB},var(--ag-wp-glass-side-a,.72)) !important;}`,
    `${WP_D4}:not([data-ag-prism-wp-stage]) [data-ag-cs-conv-seat="1"]{background-color:color-mix(in srgb,var(--background,#0B0B0E) var(--ag-prism-wp-conv-scrim,52%),transparent) !important;}`,

    // Nested .bg-sidebar / header / pane-titlebar-toolbar deduplication & Home sheet showcase
    `${WP_2} :is([data-testid="plugin-theme-home-wallpaper"],[data-plugin-theme-wallpaper],.ag-cs-ripple-host){display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important}`,
    `${WP_2}{& :is(aside,.agy-shell div.bg-sidebar:not(.shrink-0,.surface-opaque),.agy-shell aside.bg-sidebar){background:rgba(${G_RGB},var(--ag-wp-glass-side-a,.54))!important}&[data-ag-prism-wp-scene="home"] :is([data-ag-cs-home-sheet="1"],.agy-home){background:radial-gradient(54% 46% at 50% 48%,rgba(${G_RGB},.26) 0,rgba(${G_RGB},.08) 58%,#0000)!important;transition:opacity .42s ${EASE_OUT},background-color .42s ${EASE_OUT}}& [data-testid="changed-files-card"]{border-color:${G_BD}!important}& [data-testid="sidebar-split"]>div:first-child:not(.bg-sidebar),& .agy-shell :is(aside,.bg-sidebar) :is(aside,.bg-sidebar):not([data-testid="title-menu-bar"]),&[data-ag-prism-wp-scene="home"] [data-ag-cs-home-sheet="1"] .agy-home{background:transparent!important}& [data-testid="conversation-view"]::before{display:none !important;background:transparent !important;}& :is(.surface-composer-card,.ag-cs-home-panel,[data-ag-cs-overview-shell="1"]){border-radius:14px!important}& :is(.surface-composer-card,[data-testid="user-message-bubble"],.agy-user-bubble){transition:background-color .32s,border-color .26s,box-shadow .32s!important}& :is(.agy-sidebar-row,[data-testid="conversation-row-history"]):is(:hover,:focus-within) .truncate{-webkit-mask-image:linear-gradient(to right,#000 calc(100% - 76px),transparent calc(100% - 8px))!important;mask-image:linear-gradient(to right,#000 calc(100% - 76px),transparent calc(100% - 8px))!important}}`,

    // Antigravity 2.37 topbar solid clear + Code blocks (neutral C<=0.008) + tiling-splitter (@host-compat)
    `${WP_4}{& :is(.agy-shell>div.shrink-0.flex,:is(.agy-shell,.agy-inset-shell)>div.shrink-0.flex [class*="shell-canvas"],[data-testid="legacy-window-controls-reserve"],[data-testid="pane-titlebar-toolbar"]>div.absolute.right-0,[data-testid="pane-titlebar-toolbar"] [class*="shell-canvas"],[data-testid="pane-titlebar-toolbar"]>div>div,[data-testid="right-cluster-fade"],[data-testid="pane-titlebar-toolbar"] div.right-full,.agy-inset-shell div.right-full,.agy-inset-shell>div.absolute.left-0,.agy-inset-shell>div.absolute.left-0>div,.agy-inset-shell>div.absolute.left-0>*,.agy-inset-shell>div.absolute.right-0,.agy-inset-shell>div.absolute.right-0>div,.agy-inset-shell>div.absolute.right-0>*,.agy-inset-shell>div.absolute.right-0 [class*="shell-canvas"],div.browser-hole-ancestor[class*="shell-canvas"]){background:transparent!important;background-image:none!important;backdrop-filter:none!important;box-shadow:none!important}& :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]){& :is(pre:not([data-ag-cs-rich-pre="1"]),pre>div:is(.border,.bg-muted)){background:rgba(var(--ag-prism-wp-code-rgb,15,15,19),var(--ag-prism-wp-code-alpha,.88))!important;border:1px solid ${G_BD}!important;box-shadow:inset 0 1px 0 var(--ag-wp-glass-rim,#ffffff14)!important}& pre>div>:is([data-ag-cs-code-sticky="1"],div.border-b:first-child){background:rgba(var(--ag-prism-wp-code-head-rgb,21,21,26),.92)!important;border-bottom:1px solid ${G_BD}!important}}& :is([data-testid="tiling-splitter"],[data-testid="tiling-splitter"]:hover,[data-testid="tiling-splitter"]:active,[data-testid="tiling-splitter"][data-dragging]:not([data-dragging="false"])){background:var(--ag-wp-glass-border,#ffffff1a)!important;opacity:1!important}}`,

    // Unified Floating Glass Material (shared dark & light via semantic --ag-wp-* variables)
    `${WP_4} :is(.surface-composer-card,[data-testid="subagent-tab-composer"]>div.rounded-xl){background:rgba(${G_RGB},var(--ag-wp-glass-input-a,.74))!important;backdrop-filter:${GLASS_BLUR}!important;border:1px solid ${G_BD}!important;box-shadow:inset 0 1px 0 ${G_RIM},${SH_MD}!important}`,
    `${WP_3}{& .ag-cs-home-panel{background:rgba(${G_RGB},var(--ag-wp-glass-aux-a,.72))!important;backdrop-filter:${GLASS_BLUR}!important;border:1px solid ${G_BD}!important;box-shadow:inset 0 1px 0 ${G_RIM},${SH_LG}!important}& :is([data-testid="user-message-bubble"],.agy-user-bubble){background:rgba(var(--ag-prism-wp-l2-rgb,24,27,36),var(--ag-wp-card-a,.66))!important;border:1px solid ${G_BD}!important;box-shadow:inset 0 1px 0 ${G_RIM9},var(--ag-prism-wp-shadow,${SH_SM})!important}&:not([data-ag-wp-adaptive-tint="1"]) :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]{background:var(--ag-wp-sel-bg,#ffffff17)!important;border:1px solid ${G_BD}!important;box-shadow:inset 0 1px 0 ${G_RIM9}!important}}`,
    `${WP_7} [data-ag-cs-overview-shell="1"]{background:transparent!important;backdrop-filter:none!important;border:1px solid ${G_BD}!important;box-shadow:inset 0 1px 0 ${G_RIM},${SH_LG}!important}`,
    `${WP_5} [data-ag-cs-overview-shell="1"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:rgba(${G_RGB},var(--ag-wp-glass-aux-a,0.72)) !important;backdrop-filter:blur(22px) saturate(var(--ag-wp-glass-sat,108%)) !important;}`,
    `${WP_5}{& :is([data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="changed-files-card-header"]+div>div,[data-testid="running-items-panel"],[data-testid="step-plan-card"],[data-testid="step-plan"],[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],.agy-takeover-frame,[data-ag-cs-top-card="1"],[data-testid="cleared-step-notice"]){background:rgba(var(--ag-prism-wp-l2-rgb,24,27,36),var(--ag-wp-card-a,.64))!important;border:1px solid ${G_BD}!important;box-shadow:inset 0 1px 0 ${G_RIM9},var(--ag-prism-wp-shadow,${SH_SM})!important}& :is([data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card):hover{background:rgba(var(--ag-prism-wp-l3-rgb,28,32,42),var(--ag-wp-card-ha,.76))!important;border-color:var(--ag-prism-wp-border-strong,#ffffff29)!important}}`,

    // Light-Mode Luminous Veil semantic variable switch (#321: <= 2.5 KB total across all 4 modules)
    `${WP_L1}{--ag-wp-glass-flt:blur(var(--ag-wp-glass-blur,14px)) saturate(118%) brightness(1.03);--ag-wp-sh-lg:0 14px 36px -14px #0f172a24;--ag-wp-sh-md:0 10px 26px -12px #0f172a1f;--ag-wp-sh-sm:0 2px 10px -4px #0f172a14;--ag-wp-card-a:.76;--ag-wp-card-ha:.88;--ag-wp-sel-bg:#0f172a12;--ag-wp-hdr-fg:#0f172a;--ag-wp-hdr-sh:none;--ag-wp-hdr-hov:#0f172a12;--ag-wp-read-halo:0 1px 10px #ffffffbf;--ag-wp-trig-fg:#0f172a;--ag-wp-pill-bg:#f6f9ffd6;--ag-wp-pill-fg:#0f172a;--ag-wp-pill-bd:#0f172a1a;--ag-wp-mr:var(--ag-wp-veil-rgb,246,249,255);--ag-wp-sr:var(--ag-wp-glass-rgb,246,249,255);& #ag-prism-wallpaper-root{background:var(--background,#f6f8fc);& .ag-prism-wp-dim{background:rgba(var(--ag-wp-veil-rgb,246,249,255),var(--ag-wp-veil-alpha,.34))}}}`,

    // Sidebar hover action frosted micro-capsule + top-level ::before purge (0 :is(...::before) L4 trap)
    `${WP_3}{& :is(:is([data-testid="conversation-row-sidebar"],.agy-sidebar-row):hover:not([data-selected="true"]),:is([data-testid="new-conversation-button"],[data-testid="automations-button"],button[data-testid="project-header"]):hover){background:rgba(var(--ag-prism-wp-l2-rgb,24,27,36),.48)!important}& :is(.agy-sidebar-row,[data-testid="conversation-row-history"]) .agy-row-actions{top:3px!important;bottom:3px!important;right:3px!important;padding-left:5px!important;padding-right:4px!important;border-radius:8px!important;background:rgba(var(--ag-wp-surface-tint-rgb,var(--ag-wp-glass-rgb,22,26,36)),.62)!important;backdrop-filter:blur(10px) saturate(112%)!important;border:1px solid #ffffff1a!important;box-shadow:inset 0 1px 0 #ffffff1a,0 4px 12px -4px #00000052!important}& :is(.agy-sidebar-row,[data-testid="conversation-row-history"]) .agy-row-actions button:hover{background:#ffffff1f!important;border-radius:6px!important}}`,
    `${WP_4}:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-motion="off"]) :is(.agy-sidebar-row,[data-testid="conversation-row-history"]) .agy-row-actions{backdrop-filter:none !important;background:rgba(var(--ag-wp-surface-tint-rgb,var(--ag-wp-glass-rgb,22,26,36)),.82)!important}`,
    `${WP_3} :is(.agy-sidebar-row,[data-testid="conversation-row-history"]) .agy-row-actions::before,${WP_3} .agy-sidebar-row .agy-row-shortcut-badge::before{background:none !important;content:none !important;display:none !important;-webkit-mask-image:none !important;mask-image:none !important;}`,

    // Scrollbars & Settings range sliders
    `${WP_7}{& [data-testid="overlay-scrollbar"]{background:#0000!important}& :is([data-testid="overlay-scrollbar-thumb"],[data-testid="vertical-scrollbar-thumb"],[data-testid="horizontal-scrollbar-thumb"]){background:var(--ag-prism-wp-divider,#ffffff29)!important}& :is([data-testid="overlay-scrollbar"]:hover [data-testid="overlay-scrollbar-thumb"],[data-testid="overlay-scrollbar"][data-expanded="true"] [data-testid="overlay-scrollbar-thumb"],[data-testid="vertical-scrollbar-thumb"]:hover,[data-testid="horizontal-scrollbar-thumb"]:hover){background:var(--ag-prism-wp-border-strong,#ffffff42)!important}}`,
    `${WP_1}{& ::-webkit-scrollbar-track{background:#0000!important}& ::-webkit-scrollbar-thumb{background:var(--ag-prism-wp-divider,#ffffff29)!important}& ::-webkit-scrollbar-thumb:hover{background:var(--ag-prism-wp-border-strong,#ffffff42)!important}}`,
    '.ag-prism-wp-sliders{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px 18px;padding-top:2px;width:100%;}',
    '.ag-prism-wp-slider-item{display:flex;flex-direction:column;gap:5px;min-width:0;}',
    '.ag-prism-wp-slider-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--muted-foreground);}',
    '.ag-prism-wp-slider-val{font-family:var(--ag-cs-mono-stack,ui-monospace,monospace);font-size:11px;font-variant-numeric:tabular-nums;color:var(--foreground);font-weight:500;padding:1px 6px;border-radius:5px;background:var(--ag-cs-pill-bg,rgba(128,128,128,0.10));border:1px solid var(--ag-cs-border-1,rgba(128,128,128,0.18));}',
    '.ag-prism-wp-range{width:100%;margin:0;accent-color:var(--primary,#669DF6);cursor:pointer;height:18px;}',
  ];

  const STAGE_RULES = Array.isArray(stagesMod && stagesMod.STAGE_CSS_RULES) ? stagesMod.STAGE_CSS_RULES : [];
  const THEATER_RULES = Array.isArray(theaterMod && theaterMod.THEATER_CSS_LIST)
    ? theaterMod.THEATER_CSS_LIST
    : (theaterMod && typeof theaterMod.THEATER_CSS_RULES === 'string' && theaterMod.THEATER_CSS_RULES ? [theaterMod.THEATER_CSS_RULES] : []);
  const SURFACE_RULES = Array.isArray(surfacesMod && surfacesMod.SURFACE_CSS_RULES) ? surfacesMod.SURFACE_CSS_RULES : [];
  const SECONDARY_RULES = Array.isArray(secondaryMod && secondaryMod.SECONDARY_CSS_RULES) ? secondaryMod.SECONDARY_CSS_RULES : [];
  const THEATER_BRIDGE_RULES = [
    `${WP_ON}[data-ag-prism-wp-peek="1"] #ag-prism-wallpaper-root .ag-prism-wp-webgl{opacity:1 !important;filter:none !important;animation:none !important;}`,
    'html.no-transitions #ag-prism-wallpaper-root,html.no-transitions #ag-prism-wallpaper-root *,html.no-transitions .agy-shell,html.no-transitions .agy-sheet,html.no-transitions .bg-sidebar{transition:none !important;}',
    `${NO_TR_10}{& :is(#ag-prism-wallpaper-root,#ag-prism-wallpaper-root *,.agy-shell,.agy-inset-shell,.agy-sheet,.bg-sidebar,div.shrink-0.flex.bg-sidebar,[data-testid="title-menu-bar"],[data-testid="sidebar-split"]>div:first-child,[data-ag-cs-conv-seat="1"],[data-testid="aux-pane-split"]>div:last-child,.surface-composer-card,[data-testid="user-message-bubble"],.agy-user-bubble,#ag-prism-wp-plaque),& [data-ag-cs-conv-seat="1"]::before,& [data-ag-cs-conv-seat="1"]::after{transition:none!important}}`,
  ];

  const ALL_CSS_RULES = BASE_CSS_RULES.concat(STAGE_RULES, THEATER_RULES, SURFACE_RULES, SECONDARY_RULES, THEATER_BRIDGE_RULES);
  const WALLPAPER_CSS = ALL_CSS_RULES.join('\n');
  const WALLPAPER_CSS_DARK = ALL_CSS_RULES.filter((r) => !r.includes('data-ag-wp-live="light"')).join('\n');
  const getWallpaperCssForMode = (mode) => (mode === 'light' ? WALLPAPER_CSS : WALLPAPER_CSS_DARK);

  const CSS_VARS = [
    '--ag-prism-wp-opacity', '--ag-prism-wp-media-opacity', '--ag-prism-wp-blur', '--ag-prism-wp-filter',
    '--ag-prism-wp-blur-pad', '--ag-prism-wp-dim', '--ag-prism-wp-fit', '--ag-prism-wp-scrim-rgb',
    '--ag-prism-wp-sidebar-rgb', '--ag-prism-wp-tint-rgb', '--ag-prism-wp-rim-rgb', '--ag-prism-wp-reading-alpha',
    '--ag-prism-wp-sidebar-alpha', '--ag-prism-wp-home-alpha', '--ag-prism-wp-shell-alpha', '--ag-prism-wp-split-x',
    '--ag-prism-wp-px', '--ag-prism-wp-py', '--ag-prism-wp-scale', '--ag-prism-wp-l0', '--ag-prism-wp-l1',
    '--ag-prism-wp-l2', '--ag-prism-wp-l3', '--ag-prism-wp-l4', '--ag-prism-wp-l0-rgb', '--ag-prism-wp-l1-rgb',
    '--ag-prism-wp-l2-rgb', '--ag-prism-wp-l3-rgb', '--ag-prism-wp-l4-rgb', '--ag-prism-wp-code-bg',
    '--ag-prism-wp-code-rgb', '--ag-prism-wp-code-head-rgb', '--ag-prism-wp-border', '--ag-prism-wp-border-strong',
    '--ag-prism-wp-divider', '--ag-prism-wp-rim-top', '--ag-prism-wp-shadow', '--ag-prism-wp-island-shadow',
    '--ag-prism-wp-surf-alpha', '--ag-prism-wp-comp-alpha', '--ag-prism-wp-code-alpha', '--ag-prism-wp-focal-x',
    '--ag-prism-wp-focal-y', '--ag-prism-wp-obj-pos', '--ag-prism-wp-col-left', '--ag-prism-wp-col-right',
    '--ag-prism-wp-col-width', '--ag-prism-wp-melt-bg', '--ag-prism-wp-sidebar-melt', '--ag-prism-wp-ap-l',
    '--ag-prism-wp-ap-t', '--ag-prism-wp-ap-r', '--ag-prism-wp-ap-b', '--ag-prism-wp-ap-w', '--ag-prism-wp-ap-h',
    '--ag-prism-wp-sb-ap-t', '--ag-prism-wp-sb-ap-b', '--ag-prism-wp-sb-ap-h', '--ag-prism-wp-plaque-left',
    '--ag-prism-wp-top-guard', '--ag-prism-wp-local-cloud', '--ag-prism-wp-brand-rgb', '--ag-prism-wp-brand-hex',
    '--ag-prism-wp-brand-fg', '--ag-prism-wp-brand-soft', '--ag-prism-wp-brand-border', '--ag-prism-wp-amb-rgb',
    '--ag-prism-wp-amb-top', '--ag-prism-wp-amb-rim', '--ag-prism-wp-focus-media-opacity',
    '--ag-wp-glass-rgb', '--ag-wp-glass-rim', '--ag-wp-glass-border', '--ag-wp-glass-blur', '--ag-wp-glass-sat',
    '--ag-wp-glass-read-a', '--ag-wp-glass-side-a', '--ag-wp-glass-top-a', '--ag-wp-glass-aux-a', '--ag-wp-glass-input-a',
    '--ag-wp-dim-alpha', '--ag-wp-veil-rgb', '--ag-wp-veil-alpha', '--ag-wp-prism-0', '--ag-wp-prism-1', '--ag-wp-prism-2', '--ag-wp-prism-3',
    '--ag-wp-prism-0-rgb', '--ag-wp-prism-1-rgb', '--ag-wp-prism-2-rgb', '--ag-wp-prism-3-rgb',
    '--ag-wp-titlebar-overlay-bg', '--ag-wp-titlebar-overlay-rgb', '--ag-wp-titlebar-overlay-fg',
    '--ag-wp-mica-top', '--ag-wp-mica-side', '--ag-wp-mica-aux', '--ag-wp-mica-input', '--ag-wp-mica-read',
  ];

  const exported = {
    WALLPAPER_ROOT_ID, WALLPAPER_STYLE_ID, WALLPAPER_VARS_STYLE_ID, WALLPAPER_SPLIT_ID, WALLPAPER_PLAQUE_ID,
    WALLPAPER_FG_CANVAS_ID, WALLPAPER_HITL_RIM_ID, WALLPAPER_RIPPLE_RING_ID,
    THEATER_ACT_ATTR, THEATER_DEPTH_ATTR, THEATER_RIPPLE_ATTR, THEATER_MOOD_ATTR, THEATER_HTML_ATTRS,
    WALLPAPER_HTML_ATTR, WALLPAPER_LIVE_ATTR, WALLPAPER_VIDEO_BLUR_ATTR, WALLPAPER_MICA_ATTR,
    WALLPAPER_HOLE_ATTR, WALLPAPER_PEEK_ATTR, WALLPAPER_SPLIT_ATTR, WALLPAPER_RIM_ATTR,
    WALLPAPER_STAGE_ATTR, WALLPAPER_SCENE_ATTR, WALLPAPER_NARROW_ATTR, WALLPAPER_GRAIN_ATTR,
    WALLPAPER_BREATH_ATTR, WALLPAPER_AP_RIGHT_ATTR, WALLPAPER_AP_SIDE_ATTR, WALLPAPER_CURATED_ATTR,
    WALLPAPER_PAPER_VEIL_ATTR, WALLPAPER_BRAND_ATTR, WALLPAPER_AMB_ATTR, WALLPAPER_CURTAIN_ATTR,
    WALLPAPER_FOCUS_ATTR, WALLPAPER_SURFACE_ATTR, WALLPAPER_BOTTOM_AURA_ATTR, WALLPAPER_SPLIT_PANES_ATTR,
    WALLPAPER_OVERVIEW_ATTR, WALLPAPER_DOCK_OPEN_ATTR, WALLPAPER_ADAPTIVE_TINT_ATTR, WALLPAPER_TINT_ATTR,
    WALLPAPER_PERSONA_ATTR, WALLPAPER_MONO_ATTR, WALLPAPER_ADMIRE_ATTR, WALLPAPER_BRIGHT_VEIL_ATTR, WALLPAPER_SB_SCROLLED_ATTR,
    HTML_ATTRS, NO_TR_ATTRS, CSS_VARS,
    STAGE_CSS_RULES: STAGE_RULES, SURFACE_CSS_RULES: SURFACE_RULES, SECONDARY_CSS_RULES: SECONDARY_RULES,
    THEATER_CSS_LIST: THEATER_RULES, THEATER_CSS_RULES: THEATER_RULES.join('\n'),
    WALLPAPER_CSS, WALLPAPER_CSS_DARK, getWallpaperCssForMode, wpSafe, wpNoPeek, markNoTrOwned,
  };

  G.__agPrismWpOpticsCss = exported;
  if (typeof window !== 'undefined') window.__agPrismWpOpticsCss = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
