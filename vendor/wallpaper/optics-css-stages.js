// Obsidian Prism - Channel 7 v5 Unified Dark Cinema Smoked-Glass Stage CSS Rules (Part 2)
// Strictly 100% pure ASCII, 0 pseudo-has, 0 stepped keyframes, 0 oklch color-mix, 0 :is(...::before/after), balanced braces.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const WP_ON = 'html[data-ag-prism-wallpaper="on"]';
  const _L = '[data-ag-wp-live]';
  const WP_1 = `html${_L}`, WP_2 = `html${_L.repeat(2)}`, WP_3 = `html${_L.repeat(3)}`;
  const WP_4 = `html${_L.repeat(4)}`, WP_6 = `html${_L.repeat(6)}`, WP_7 = `html${_L.repeat(7)}`, WP_9 = `html${_L.repeat(9)}`;
  const WP_D1 = 'html[data-ag-wp-live="dark"]', WP_D2 = `${WP_D1}${_L}`, WP_D3 = `${WP_D1}${_L.repeat(2)}`;
  const WP_D4 = `${WP_D1}${_L.repeat(3)}`, WP_D6 = `${WP_D1}${_L.repeat(5)}`, WP_D7 = `${WP_D1}${_L.repeat(6)}`;
  const WP_L1 = 'html[data-ag-wp-live="light"]', WP_L4 = `${WP_L1}${_L.repeat(3)}`;
  const WP_HOME_D = `${WP_1}[data-ag-prism-wp-scene="home"]`;
  const WP_CONV = `${WP_4}[data-ag-prism-wp-scene="conv"]`;
  const WP_CONV_D1 = `${WP_1}[data-ag-prism-wp-scene="conv"]`;
  const WP_CLEAR_CONV_D = `${WP_1}[data-ag-prism-wp-scene="conv"][data-ag-wp-surface="clear"]`;
  const WP_CLEAR_IMM = `${WP_6}[data-ag-wp-surface="clear"][data-ag-wp-mood="immersive"]`;
  const WP_BLEED_CLEAR = `${WP_4}[data-ag-prism-wp-scene="conv"][data-ag-wp-surface="clear"]:not([data-ag-wp-split-panes="1"],[data-ag-wp-admire="1"],[data-ag-prism-wp-peek="1"])`;
  const WP_SMOKED_D = `${WP_6}[data-ag-wp-surface="smoked"]`;
  const WP_SMOKED_CONV = `${WP_2}[data-ag-prism-wp-scene="conv"][data-ag-wp-surface="smoked"]`;
  const WP_SMOKED_CONV_D = `${WP_2}[data-ag-prism-wp-scene="conv"][data-ag-wp-surface="smoked"]`;
  const WP_SMOKED_MELT_D = `${WP_2}[data-ag-prism-wp-stage="melt"][data-ag-prism-wp-scene="conv"][data-ag-wp-surface="smoked"]`;
  const WP_ISLAND_WIDE = `${WP_1}[data-ag-prism-wp-stage="island"][data-ag-prism-wp-scene="conv"][data-ag-prism-wp-narrow="0"]`;
  const WP_ISLAND_NARROW = `${WP_1}[data-ag-prism-wp-stage="island"][data-ag-prism-wp-scene="conv"][data-ag-prism-wp-narrow="1"]`;
  const WP_APERTURE_SMOKED_RIGHT = `${WP_1}[data-ag-prism-wp-stage="aperture"][data-ag-prism-wp-scene="conv"][data-ag-prism-wp-narrow="0"][data-ag-prism-wp-ap-right="1"][data-ag-wp-surface="smoked"]`;
  const WP_BRAND_1 = `${WP_1}[data-ag-prism-wp-brand="1"]`, WP_BRAND_2 = `${WP_2}[data-ag-prism-wp-brand="1"]`;
  const WP_BRAND_6 = `${WP_6}[data-ag-prism-wp-brand="1"]`, WP_BRAND_7 = `${WP_7}[data-ag-prism-wp-brand="1"]`;
  const WP_FOCUS_SMOKED_D = `${WP_2}[data-ag-prism-wp-scene="conv"][data-ag-prism-wp-focus="1"][data-ag-wp-surface="smoked"]`;
  const MICA_GATE = '[data-ag-wp-mica="1"]:not([data-ag-cs-perf-mode="performance"],[data-ag-cs-motion="off"],[data-ag-prism-wp-peek="1"],[data-ag-wp-admire="1"])';
  const WP_MICA_ALL = `${WP_3}${MICA_GATE}`, WP_MICA_D2 = `${WP_2}${MICA_GATE}`, WP_MICA_D3 = `${WP_3}${MICA_GATE}`;
  const ECO_GATE = ':is([data-ag-cs-perf-mode="performance"],[data-ag-cs-motion="off"])';
  const WP_ECO = `${WP_7}${ECO_GATE}`, WP_ECO_D6 = `${WP_6}${ECO_GATE}`, WP_ECO_SMOKED_D = `${WP_3}[data-ag-wp-surface="smoked"]${ECO_GATE}`;

  const RGB_D = 'var(--ag-wp-glass-rgb,22,26,36)', RIM_D = 'var(--ag-wp-glass-rim,#ffffff17)', BD_D = 'var(--ag-wp-glass-border,#ffffff14)';
  const SEAT = '[data-ag-cs-conv-seat="1"]', SB1 = '[data-testid="sidebar-split"]>div:first-child';
  const SB_STICKY = '[data-testid="conversation-list-sidebar"] [data-sidebar-section-drop-id][style*="sticky"]';
  const SB_STICKY_EXTRA = ':is([data-testid="conversation-list-sidebar"] :is([data-sidebar-section-drop-id][class*="sticky"],[data-testid="pinned-section-header"],[class*="sticky"],[style*="sticky"]),[data-testid="pinned-section-header"])';
  const SB_INNER_CLEAR = ':is(aside,.bg-sidebar,.bg-background,.bg-ide-sidebar-background,[data-testid="pinned-section-header"],[data-testid="section-header"],[data-testid="coordinator-section-header"],[data-sidebar-section-drop-id],[class*="sticky"],[style*="sticky"]):not([data-testid="title-menu-bar"])';
  const AUX = '[data-testid="aux-pane-split"]>div:last-child', HDR = '[data-main-content-header="true"]';
  const PLQ = '#ag-prism-wp-plaque', WPR = '#ag-prism-wallpaper-root', TLP = '[data-split-panes] [data-tiling-pane]';
  const TI = 'transparent !important';
  const BLUR_D = 'blur(var(--ag-wp-glass-blur,14px)) saturate(var(--ag-wp-glass-sat,108%))';
  const BLUR_TOP_D = 'blur(12px) saturate(var(--ag-wp-glass-sat,108%))';
  const BLUR_HDR_D = 'blur(18px) saturate(122%)';
  const BF_D = `backdrop-filter:${BLUR_D}!important;`, BF_TOP_D = `backdrop-filter:${BLUR_TOP_D} !important;`, BF_HDR_D = `backdrop-filter:${BLUR_HDR_D} !important;`;
  const BF_LIGHT_SIDE_D = 'backdrop-filter:blur(6px) saturate(108%)!important;';
  const BF_NONE = 'backdrop-filter:none !important;', BF_NONE_MICA = 'backdrop-filter:none !important;-webkit-backdrop-filter:none!important;';
  const SH_D = '0 14px 36px -14px #0006';
  const BRAND_RGB = 'var(--ag-prism-wp-brand-rgb,var(--ag-prism-wp-rim-rgb,91,137,214))';
  const TOP_ROW_CORE = ':is(:is(.agy-shell,.agy-inset-shell)>div.shrink-0.flex:not(.absolute),.agy-shell>div:not([data-testid="sidebar-split"])>div.shrink-0.flex.bg-sidebar:not(.absolute),.agy-shell [data-testid="title-menu-bar"])';
  const TOP_ROW_SEL = (p) => `${p} ${TOP_ROW_CORE}`;
  const TB_BTNS = ':is(button[data-testid="toggle-overview-panel"],button[data-testid="toggle-aux-sidebar"],button[data-testid="titlebar-more-actions"])';
  const TB_ACTIVE = ':is(:hover,:focus-visible,.bg-secondary,[aria-expanded="true"],[aria-pressed="true"],[data-state="open"],[data-popup-open])';
  const BC_TEXT = ':is([data-testid="breadcrumb-segment"],[data-testid="breadcrumb-segment"] .truncate,[data-testid="breadcrumb-segment"]~span,[data-testid="breadcrumb-segment"]+svg)';
  const TOP_GRAD_D = `linear-gradient(180deg,rgba(${RGB_D},min(0.94,calc(var(--ag-wp-glass-top-a,0.68)*1.08))) 0,rgba(${RGB_D},min(0.90,calc(var(--ag-wp-glass-top-a,0.68)*0.96))))`;
  const TOP_FEATHER_D = 'var(--ag-wp-top-f,linear-gradient(#0000,#0000))';

  const STAGE_CSS_RULES = [
    // Top 30px Title Menu Bar: anchored glass (>= sidebar & header) + native-overlay-only right feather (@host-compat)
    `${WP_1}{--ag-wp-top-f:linear-gradient(90deg,transparent calc(100% - 260px),rgba(var(--ag-wp-titlebar-overlay-rgb,var(--ag-wp-sr,18,22,30)),0.72) calc(100% - 145px),var(--ag-wp-titlebar-overlay-bg,var(--ag-wp-pill-bg,#09090b)) calc(100% - 137px));&[data-ag-custom-win-controls="1"]{--ag-wp-top-f:linear-gradient(#0000,#0000);}}`,
    `${TOP_ROW_SEL(WP_7)}{position:relative!important;z-index:55!important;overflow:visible!important;background:${TI};background-image:${TOP_FEATHER_D},${TOP_GRAD_D} !important;${BF_TOP_D}border-bottom:none !important;box-shadow:none !important;}`,
    `${WP_9} .agy-shell div.shrink-0.flex.flex [data-testid="title-menu-bar"]{background:${TI};${BF_NONE}border-bottom:none!important;box-shadow:none!important}`,

    // Header Breadcrumb Bar (y=30..70) + shared WP_1 structural rules (0 mask-image on autoscroll-viewport)
    `${WP_1}{& ${HDR}{position:relative !important;z-index:40 !important;isolation:isolate!important;overflow:visible!important;background:${TI};border-bottom:none!important;box-shadow:none!important}& ${HDR}::before{content:"";position:absolute;inset:0 0 -14px 0;z-index:-1;pointer-events:none;-webkit-mask-image:linear-gradient(to bottom,#000 58%,transparent 100%);mask-image:linear-gradient(to bottom,#000 58%,transparent 100%);transition:opacity .32s ease}& ${HDR} ${BC_TEXT}{color:var(--ag-wp-hdr-fg,rgba(246,247,251,0.96))!important;text-shadow:var(--ag-wp-hdr-sh,0 1px 4px #000000b8)!important}& ${HDR} [data-testid="breadcrumb-segment"]:hover{background:var(--ag-wp-hdr-hov,#ffffff1a)!important}& ${TB_BTNS}{background:${TI};border:none!important;box-shadow:none!important;border-radius:8px!important;transition:background .14s,color .14s!important;color:var(--ag-wp-hdr-fg,#f6f7fbeb)!important;&${TB_ACTIVE}{background:var(--ag-wp-hdr-hov,rgba(255,255,255,0.12))!important;border:none!important;border-radius:8px!important;box-shadow:none!important}}&[data-ag-prism-wp-scene="home"] ${WPR} .ag-prism-wp-media{filter:none!important}&[data-ag-prism-wp-scene="conv"] ${SEAT}::before{content:"";position:absolute;inset:0;border-radius:0;border:none;box-shadow:none;pointer-events:none;z-index:0;transition:opacity .42s ease-out,left .24s,width .24s,right .24s,background-color .32s,border-color .28s}&[data-ag-prism-wp-scene="conv"] [data-testid="agent-input-box"]{background:${TI}}& [data-side-panel-strip]{border-bottom:1px solid var(--ag-wp-glass-border,#80889824)!important}& [data-testid="subagent-tab-sidebar"]{border-right:1px solid var(--ag-wp-glass-border,#80889824)!important}}`,
    `${WP_4} :is([data-testid="sidebar-split"],[data-testid="aux-pane-split"])>div:nth-child(2):not([data-sash-handle]){background:${TI};opacity:0 !important;}`,
    `${WP_2} ${HDR}::before{background:${TI};background-image:linear-gradient(180deg,rgba(${RGB_D},min(0.88,calc(var(--ag-wp-glass-top-a,0.68)*0.96))) 0,rgba(${RGB_D},min(0.78,calc(var(--ag-wp-glass-top-a,0.68)*0.82))) 58%,rgba(${RGB_D},min(.28,calc(var(--ag-wp-glass-top-a,.68)*.30))) 86%,#0000)!important;${BF_HDR_D}}`,
    // Single-pane clear floating frosted-glass pass-through under header (works with Overview open; gated off for split-panes/admire/peek)
    `${WP_BLEED_CLEAR}{& [data-main-content-body]{margin-top:-40px !important;padding-top:0 !important;}& [data-testid="overview-panel-host-gutter"]{top:calc(40px + 0.75rem) !important;max-height:calc(100% - 94px) !important;}& [data-testid="overview-panel-host-sibling"]{padding-top:40px !important;}& [data-main-content-body] :is([data-testid="overlay-scrollbar"],nav[data-testid="conversation-navigator"],[data-ag-cs-code-sticky="1"]){top:40px !important;}& [data-main-content-body] pre>div>:is([data-ag-cs-code-sticky="1"],div.border-b:first-child){top:40px !important;}}`,

    // Left Sidebar: seamless full-height flush + scroll-gated soft frosted veil ONLY on active sticky section header (@host-compat)
    `${WP_7} ${SB1}{margin:0 !important;height:100% !important;border-radius:0 !important;overflow:hidden!important;background:rgba(${RGB_D},var(--ag-wp-glass-side-a,.54))!important;${BF_LIGHT_SIDE_D}border:none!important;box-shadow:none!important;transition:background .32s!important}`,
    `${WP_7}[data-ag-cs-sidebar-collapsed="1"] ${SB1}{margin:0 !important;height:100% !important;border-radius:0 !important;border:none !important;box-shadow:none !important;}`,
    `${WP_CLEAR_IMM} :is(${SB1},${AUX}){${BF_NONE}}`,
    `${WP_SMOKED_D} ${SB1}{${BF_D}}`,
    `${WP_4}[data-ag-prism-wallpaper="on"]:not([data-ag-wp-sb-scrolled="1"]){& :is(${SB1},[data-testid="conversation-list-sidebar"]) ${SB_INNER_CLEAR},& :is([data-testid="pinned-section-header"],[data-testid="pinned-section-header"].bg-sidebar,[data-testid="section-header"].bg-sidebar,[data-testid="coordinator-section-header"].bg-sidebar){background:${TI};background-color:${TI};${BF_NONE}}}`,
    `${WP_4}[data-ag-wp-sb-scrolled="1"] ${SB1} ${SB_STICKY},${WP_4}[data-ag-wp-sb-scrolled="1"] ${SB1} ${SB_STICKY_EXTRA}{background:linear-gradient(180deg,rgba(${RGB_D},0.74) 62%,rgba(${RGB_D},0.28) 88%,transparent) !important;backdrop-filter:blur(14px) saturate(110%) !important;border-radius:6px;}`,
    `${WP_4}[data-ag-wp-sb-scrolled="1"]${ECO_GATE} ${SB1} :is(${SB_STICKY},${SB_STICKY_EXTRA}){${BF_NONE}background:linear-gradient(180deg,rgba(${RGB_D},0.84) 70%,transparent) !important;}`,

    // Shared WP_2 inner clear, host ::after seam removal, bottom conv-aura gate & brand-glow hide
    `${WP_2}[data-ag-wp-bottom-aura="0"] :is(.ag-cs-conv-aura-host,.ag-cs-conv-glow){display:none !important;visibility:hidden!important;opacity:0!important}`,
    `${WP_2} :is([data-main-content-body],[data-side-panel-body])::after{box-shadow:none !important;border:none !important;background:${TI};background-image:none !important;content:none !important;}`,
    `${WP_4} ${SB1} :is(aside,.bg-sidebar,.bg-background,.bg-ide-sidebar-background,[data-testid="section-header"],[data-testid="coordinator-section-header"]):not([data-testid="title-menu-bar"],[data-sidebar-section-drop-id],[class*="sticky"],[style*="sticky"]){background:${TI};background-color:${TI};${BF_NONE}}`,
    `${WP_2}{& .ag-cs-brand-glow{display:none !important;visibility:hidden!important;opacity:0!important}&[data-ag-prism-wp-scene="conv"] [data-testid="aux-pane-split"]>div:first-child,& [data-testid="subagent-tab-conversation"] div.pointer-events-none[class*="bottom-0"]{background:${TI}}& ${AUX}{border-left:1px solid var(--ag-wp-glass-border,#8088981f)!important;border-top:0!important;border-right:0!important;border-bottom:0!important;overflow:hidden!important;box-shadow:inset 1px 0 0 ${RIM_D}!important}& ${AUX} :is([data-side-panel-strip],[data-side-panel-focus-scope="true"],[data-testid="subagent-tab-content"],[data-testid="subagent-tab-sidebar"],[data-testid="subagent-tab-composer"],aside,.bg-sidebar,:is(.bg-background,.bg-card):not(.surface-composer-card),[class*="shell-canvas"],div.flex-grow.basis-0.overflow-hidden:not([data-has-browser-hole="true"])){background:${TI};${BF_NONE}}& ${TLP}::after,& ${TLP} :is(.bg-background:not(.surface-composer-card),[class*="shell-canvas"]){background:${TI};${BF_NONE}}}`,
    // Home Theater Mode + Center Conversation Clear Full-Bleed Canvas
    `${WP_9}[data-ag-prism-wp-scene="home"]{& ${TOP_ROW_CORE}{background:${TI};background-image:none!important;${BF_NONE}}& ${HDR}::before{opacity:0!important;${BF_NONE}}& [data-testid="aux-pane-split"]>div:first-child{background:linear-gradient(180deg,rgba(${RGB_D},.12) 0,rgba(${RGB_D},.05) 36px,#0000 78px)!important}}`,
    `:where(html[data-ag-wp-live][data-ag-prism-wp-scene="conv"] ${SEAT}>*){position:relative;z-index:1}`,
    `${WP_CONV} ${SEAT}{position:relative!important;isolation:auto!important;box-sizing:border-box!important;padding:0!important;background:${TI};overflow:hidden!important}`,
    `${WP_CONV_D1} ${SEAT}::before{background:transparent;background-image:var(--ag-prism-wp-melt-bg,radial-gradient(66% 58% at 48% 46%,rgba(${RGB_D},var(--ag-wp-glass-read-a,.36)) 0%,rgba(${RGB_D},.14) 56%,transparent 100%)),var(--ag-prism-wp-local-cloud,none);${BF_NONE}}`,
    `${WP_CLEAR_CONV_D} ${SEAT} [data-testid="conversation-view"]{text-shadow:var(--ag-wp-read-halo,0 1px 3px rgba(0,0,0,0.62),0 0 10px rgba(0,0,0,0.28))!important;& :is(pre,pre *,code,.surface-composer-card,.surface-composer-card p,.surface-composer-card span,.surface-composer-card button,.surface-composer-card [data-lexical-editor="true"],p[data-lexical-placeholder="true"][data-ag-cs-placeholder],[data-testid="user-message-bubble"],.agy-user-bubble,[data-testid="artifact-card"],[data-testid="bubble-artifact-card"],.artifact-card,[data-testid="step-plan-card"],[data-testid="step-plan"],[data-testid="running-items-panel"]){text-shadow:none!important}}`,

    // SMOKED Unified Floating Glass Stage & Variants (MELT sheen, FOCUS shadow, ISLAND wide/narrow, APERTURE)
    `${WP_SMOKED_CONV}{& ${SEAT}{padding:6px 8px 8px 6px!important;&>.ag-cs-conv-aura-host{clip-path:inset(0 8px 8px 6px round 0 0 14px 14px) !important;}&::before{inset:6px 8px 8px 6px;border-radius:14px;background:rgba(${RGB_D},var(--ag-wp-glass-read-a,.74));background-image:var(--ag-prism-wp-local-cloud,none);${BF_D}border:1px solid ${BD_D};box-shadow:inset 0 1px 0 ${RIM_D},${SH_D}}}&[data-ag-prism-wp-stage="melt"] ${SEAT}::before{inset:6px 8px 8px 6px;border-radius:14px;background-image:linear-gradient(128deg,${RIM_D} 0,#0000 26%,#0000 76%,rgba(${RGB_D},.12)),var(--ag-prism-wp-local-cloud,none)}&[data-ag-prism-wp-focus="1"] ${SEAT}::before{box-shadow:inset 0 1px 0 ${RIM_D},var(--ag-prism-wp-island-shadow,0 16px 40px -14px #00000075)!important}}`,
    `${WP_ISLAND_WIDE} ${SEAT}{padding:10px 0 12px!important;&::before{inset:auto;left:calc(var(--ag-prism-wp-col-left,96px) - 24px);top:10px;bottom:12px;width:calc(var(--ag-prism-wp-col-width,768px) + 48px);max-width:calc(100% - 24px);border-radius:16px;box-shadow:inset 0 1px 0 ${RIM_D},var(--ag-prism-wp-island-shadow,0 18px 42px -16px #00000075)}}`,
    `${WP_ISLAND_NARROW} ${SEAT}{padding:6px 8px 8px 6px!important;&::before{inset:6px 8px 8px 6px;border-radius:14px}}`,
    `${WP_APERTURE_SMOKED_RIGHT} ${SEAT}{padding:6px 0 8px 6px!important;&::before{inset:auto;left:6px;top:6px;bottom:8px;width:calc(var(--ag-prism-wp-ap-l,72%) - 18px);max-width:calc(100% - 14px);border-radius:14px}&::after{content:"";position:absolute;left:var(--ag-prism-wp-ap-l,72%);top:var(--ag-prism-wp-ap-t,18px);width:var(--ag-prism-wp-ap-w,320px);height:var(--ag-prism-wp-ap-h,420px);border-radius:14px;background:linear-gradient(155deg,${RIM_D} 0,#0000 28%,#0000 78%,rgba(var(--ag-prism-wp-rim-rgb,91,137,214),.08));border:1px solid ${BD_D};box-shadow:inset 0 1px 0 ${RIM_D};pointer-events:none;z-index:0;transition:opacity .42s ease-out,top .24s,height .24s}}`,

    // Right Auxiliary Workbench, Subagent Detail & Split Tiling Panes (@host-compat)
    `${WP_D4} ${AUX}{margin:0 !important;height:100% !important;border-radius:0 !important;}`,
    `${WP_D4} :is(${AUX},${TLP}){background:rgba(${RGB_D},var(--ag-wp-glass-aux-a,0.54)) !important;${BF_LIGHT_SIDE_D}border-color:${BD_D}!important}`,
    `${WP_D4} [data-side-panel-body]{background:${TI};${BF_NONE}}`,
    `${WP_D4} ${AUX} :is([data-testid="subagent-tab-conversation"],[data-testid="terminal-panel"],.xterm-viewport){background:rgba(${RGB_D},0.22)!important;${BF_NONE}}`,
    `${WP_D4} ${AUX} :is(.xterm,.xterm-viewport,[data-testid="terminal-panel"],[class*="bg-black"]){background:rgba(10,12,18,0.62) !important;${BF_NONE}}`,
    `${WP_D4} [data-side-panel-maximized] [data-side-panel-body]{background:rgba(${RGB_D},max(.92,min(.96,calc(var(--ag-wp-glass-aux-a,.56) + .34))))!important;${BF_D}}`,
    `${WP_6}[data-ag-wp-surface="smoked"] ${AUX}{${BF_D}}`,

    // Wave K1 Video/Static Mica Mode: disable live DOM backdrop-filter on persistent shells + sticky sidebar header (keep live frosted glass on HDR::before & .ag-cs-home-panel)
    `${WP_MICA_ALL} :is(:is(.agy-shell,.agy-inset-shell)>div.shrink-0.flex:not(.absolute),.agy-shell>div:not([data-testid="sidebar-split"])>div.shrink-0.flex.bg-sidebar:not(.absolute),.agy-shell [data-testid="title-menu-bar"],${SB1},${AUX},${TLP},[data-side-panel-maximized] [data-side-panel-body],.surface-composer-card){${BF_NONE_MICA}background-size:100% 100%!important}`,
    `${WP_MICA_ALL} ${SEAT}::before{${BF_NONE_MICA}background-size:100% 100%!important}`,
    `${TOP_ROW_SEL(WP_MICA_D3)}{background-color:rgba(${RGB_D},min(.88,calc(var(--ag-wp-glass-top-a,.68) + .1)))!important;background-image:${TOP_FEATHER_D},var(--ag-wp-mica-top,none)!important;${BF_NONE}}`,
    `${WP_MICA_D3} ${SB1}{background-color:rgba(${RGB_D},min(.84,calc(var(--ag-wp-glass-side-a,.54) + .08)))!important;background-image:var(--ag-wp-mica-side,none)!important;${BF_NONE}}`,
    `${WP_MICA_D3}[data-ag-wp-sb-scrolled="1"] ${SB1} :is(${SB_STICKY},${SB_STICKY_EXTRA}){${BF_NONE_MICA}background:linear-gradient(180deg,rgba(${RGB_D},.72) 60%,rgba(${RGB_D},.26) 88%,transparent)!important;border-radius:6px}`,
    `${WP_MICA_D2} :is(${AUX},${TLP}){background-color:rgba(${RGB_D},min(.84,calc(var(--ag-wp-glass-aux-a,.56) + .08)))!important;background-image:var(--ag-wp-mica-aux,none)!important;${BF_NONE}}`,
    `${WP_MICA_D2}[data-ag-prism-wp-scene="conv"][data-ag-wp-surface="smoked"] ${SEAT}::before{--ag-wp-mica-read:inherit;background-color:rgba(${RGB_D},min(.88,calc(var(--ag-wp-glass-read-a,.74) + .06)))!important;background-image:var(--ag-wp-mica-read,var(--ag-prism-wp-local-cloud,none))!important;${BF_NONE}}`,

    // Hold-to-Peek (instant unobstructed artwork reveal)
    `${WP_ON}[data-ag-prism-wp-peek="1"]{& .agy-shell{opacity:.08!important;transition:opacity .18s!important}& :is(.agy-inset-shell,.agy-sheet,.bg-sidebar,[data-testid="title-menu-bar"],${HDR},[data-ag-cs-home-sheet="1"],[data-main-content-body],[data-side-panel-body],${SEAT},${SB1},[data-testid="aux-pane-split"]>div:first-child,${AUX},[data-testid="agent-input-box"],.surface-composer-card,[data-ag-cs-overview-shell="1"],.ag-cs-home-panel){background:${TI};${BF_NONE}box-shadow:none!important;border-color:${TI}}& ${SEAT}::before,& ${SEAT}::after,& ${HDR}::before,& :is(.ag-cs-conv-aura-host,.ag-cs-conv-glow){opacity:0!important;${BF_NONE}}& ${WPR} .ag-prism-wp-media{opacity:1!important;filter:none!important;animation:none!important}& ${WPR} :is(.ag-prism-wp-dim,.ag-prism-wp-grain){opacity:0!important}}`,

    // Split Curtain Blade Compare (pure ASCII)
    `${WP_1}[data-ag-prism-wp-split="1"]{& :is(.agy-shell,.agy-inset-shell),& ${WPR} .ag-prism-wp-dim{clip-path:inset(0 0 0 var(--ag-prism-wp-split-x,50%))!important}& ${WPR} .ag-prism-wp-raw-mirror{position:absolute;inset:0;width:100%;height:100%;object-fit:var(--ag-prism-wp-fit,cover);object-position:var(--ag-prism-wp-obj-pos,center);opacity:1;filter:none;clip-path:inset(0 calc(100% - var(--ag-prism-wp-split-x,50%)) 0 0);pointer-events:none;display:block}}`,
    '#ag-prism-wp-split-curtain{position:fixed;inset:0;z-index:2147483590;pointer-events:none;& .ag-prism-wp-blade{position:absolute;top:0;bottom:0;left:var(--ag-prism-wp-split-x,50%);width:2px;margin-left:-1px;background-image:linear-gradient(180deg,#4c8df6,#9b72cb 36%,#d96570 70%,#f2b84b);box-shadow:0 0 12px #4c8df68c;pointer-events:none}& .ag-prism-wp-blade-knob{position:absolute;top:50%;left:var(--ag-prism-wp-split-x,50%);width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:999px;border:1px solid #ffffff6b;background:#0e1016db;box-shadow:0 4px 18px #00000073;display:flex;align-items:center;justify-content:center;cursor:ew-resize;pointer-events:auto;touch-action:none;color:#eef2ff;font-size:11px;font-weight:600;user-select:none}}',

    // Site-Wide Brand Resonance & Scoped Video Ambilight Layer
    `${WP_BRAND_6}{&,&>body{--primary:var(--ag-prism-wp-brand-hex,#5b89d6)!important;--primary-foreground:var(--ag-prism-wp-brand-fg,#fff)!important;--ag-cs-accent:var(--ag-prism-wp-brand-hex,#5b89d6)!important;--primary-soft:var(--ag-prism-wp-brand-soft,rgba(91,137,214,.16))!important;--primary-border:var(--ag-prism-wp-brand-border,rgba(91,137,214,.36))!important}}`,
    `${WP_BRAND_7}{& :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]{border-color:var(--ag-prism-wp-brand-border,rgba(91,137,214,.34))!important;box-shadow:inset 0 1px 0 ${RIM_D}!important}& :is([data-testid="overlay-scrollbar"]:hover [data-testid="overlay-scrollbar-thumb"],[data-testid="overlay-scrollbar"][data-expanded="true"] [data-testid="overlay-scrollbar-thumb"],[data-testid="vertical-scrollbar-thumb"]:hover,[data-testid="horizontal-scrollbar-thumb"]:hover),& ::-webkit-scrollbar-thumb:hover{background:rgba(var(--ag-prism-wp-brand-rgb,91,137,214),.52)!important}}`,
    `${WPR} .ag-prism-wp-ambient{position:absolute;inset:0;z-index:1;pointer-events:none;transition:opacity .7s,background-image .9s}`,

    // Living Stage 4: Home Minimalist Gallery Plaque (nested child rules; keeps blur in Mica)
    `${PLQ}{display:none;flex-direction:column;gap:7px;min-width:196px;max-width:296px;padding:10px 12px;border-radius:12px;background:rgba(${RGB_D},.72);backdrop-filter:${BLUR_D};border:1px solid ${BD_D};box-shadow:inset 0 1px 0 ${RIM_D},0 10px 26px -12px #0007;color:#f4f5f8eb;font:11.5px/1.35 system-ui,sans-serif;` +
      `& .ag-wp-plq-head,& .ag-wp-plq-row{display:flex;align-items:center;justify-content:space-between;gap:8px}` +
      `& .ag-wp-plq-title{font-weight:600;letter-spacing:.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:170px}` +
      `& .ag-wp-plq-badge{font-size:10.5px;opacity:.74;white-space:nowrap;flex-shrink:0}` +
      `& .ag-wp-plq-swatches{display:flex;align-items:center;gap:6px}` +
      `& .ag-wp-plq-dot{width:14px;height:14px;padding:0;border-radius:999px;border:1.5px solid #fff5;cursor:pointer;transition:.14s;appearance:none;&:hover{transform:scale(1.14)}&[aria-pressed="true"]{box-shadow:0 0 0 2px #fffe,0 0 0 3.5px #0006;transform:scale(1.1)}}` +
      `& .ag-wp-plq-actions{display:flex;align-items:center;gap:5px;max-height:0;opacity:0;overflow:hidden;transition:.18s;margin-top:0}` +
      `&:is(:hover,:focus-within) .ag-wp-plq-actions{max-height:28px;opacity:1;margin-top:2px}` +
      `& .ag-wp-plq-btn{appearance:none;border:1px solid ${BD_D};background:#fff1;color:inherit;font-size:10.5px;line-height:1;padding:4px 8px;border-radius:999px;cursor:pointer;white-space:nowrap;transition:.14s;&:hover{background:rgba(${BRAND_RGB},.24);border-color:rgba(${BRAND_RGB},.5)}}}`,
    `html[data-ag-cs-sidebar-collapsed="1"] ${PLQ}{left:var(--ag-prism-wp-plaque-left,68px)}`,
    `${WP_1}[data-ag-prism-wp-scene="home"] ${PLQ}{display:flex}`,

    // 300Hz Eco & Reduced-Motion Guardrail: ONLY performance mode or motion="off" removes blur + raises alpha (WP_7 beats WP_TINT_D6)
    `${WP_ECO}{& :is(div.shrink-0.flex:not(.absolute),[data-testid="title-menu-bar"],${SB1},${AUX},[data-side-panel-maximized] [data-side-panel-body],.surface-composer-card,.ag-cs-home-panel,${PLQ}),& [data-ag-cs-overview-shell="1"]::before{${BF_NONE}}}`,
    `${WP_3}${ECO_GATE}{& ${SEAT}::before,& ${HDR}::before{${BF_NONE}}&[data-ag-wp-surface="smoked"] ${SEAT}::before{background:rgba(${RGB_D},min(.92,calc(var(--ag-wp-glass-read-a,.74) + .12)))!important}}`,
    `${WP_ECO_D6}{& ${TOP_ROW_CORE}{background:rgba(${RGB_D},min(.94,calc(var(--ag-wp-glass-top-a,.68) + .12)))!important}& ${SB1}{background:rgba(${RGB_D},min(.92,calc(var(--ag-wp-glass-side-a,.54) + .12)))!important}& :is(${AUX},.ag-cs-home-panel),& [data-ag-cs-overview-shell="1"]::before{background:rgba(${RGB_D},min(.92,calc(var(--ag-wp-glass-aux-a,.56) + .12)))!important}& .surface-composer-card{background:rgba(${RGB_D},min(.94,calc(var(--ag-wp-glass-input-a,.65) + .12)))!important}& ${PLQ}{background:rgba(${RGB_D},.84)!important}}`,
    `${WP_9}${ECO_GATE} .agy-shell div.shrink-0.flex.flex [data-testid="title-menu-bar"]{background:${TI}}`,

    // Light-Mode Aux & Plaque compact override (~220 B)
    `${WP_L4}{& ${PLQ}{color:var(--foreground,#0f172a);box-shadow:inset 0 1px 0 ${RIM_D},0 10px 26px -12px #0f172a24}& :is(${AUX},${TLP}){background:rgba(${RGB_D},var(--ag-wp-glass-aux-a,.72))!important;${BF_LIGHT_SIDE_D}border-color:${BD_D}!important}& [data-side-panel-body]{background:${TI};${BF_NONE}}}`,

    `${WP_ON}[data-ag-cs-motion="off"]{& :is(.agy-shell,.agy-inset-shell,${SEAT},${SB1},${WPR} .ag-prism-wp-media,${PLQ}),& ${SEAT}::before,& ${SEAT}::after,& ${SB1}::before,& ${SB1}::after{transition:none!important;animation:none!important}}`,
    `:is(body[data-has-drawer-browser-hole="true"],html[data-ag-prism-wallpaper-hole="1"]) :is(${WPR},#ag-prism-wp-split-curtain,${PLQ}),body[data-has-browser-hole="true"] :is(#ag-prism-wp-split-curtain,${PLQ}){display:none!important;visibility:hidden!important;opacity:0!important}`,
  ];

  const exported = { STAGE_CSS_RULES };
  G.__agPrismWpOpticsCssStages = exported;
  if (typeof window !== 'undefined') window.__agPrismWpOpticsCssStages = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
