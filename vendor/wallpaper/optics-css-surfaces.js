// Obsidian Prism - Channel 7 L1 Unified Dark Cinema Adaptive Surfaces, Spatial Field, Chrome Fusion & Admire CSS Module
// Strictly 100% pure ASCII, 0 pseudo-has, 0 universal selector, 0 stepped keyframes, 0 :is(...::before/after), balanced braces.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const _L = '[data-ag-wp-live]';
  const WP_1 = `html${_L}`, WP_2 = `html${_L.repeat(2)}`, WP_5 = `html${_L.repeat(5)}`;
  const WP_6 = `html${_L.repeat(6)}`, WP_7 = `html${_L.repeat(7)}`, WP_8 = `html${_L.repeat(8)}`;
  const WP_D1 = 'html[data-ag-wp-live="dark"]', WP_D2 = `${WP_D1}${_L}`, WP_D4 = `${WP_D1}${_L.repeat(3)}`;
  const WP_D6 = `${WP_D1}${_L.repeat(5)}`;
  const WP_L1 = 'html[data-ag-wp-live="light"]', WP_L2 = `${WP_L1}${_L}`;
  const LG_RGB = 'var(--ag-wp-glass-rgb,246,249,255)', LG_RIM = 'var(--ag-wp-glass-rim,rgba(255,255,255,0.78))', LG_BD = 'var(--ag-wp-glass-border,rgba(15,23,42,0.09))';
  const TINT_S = '[data-ag-wp-tint="1"]', ACH_M = '[data-ag-wp-persona="achromatic-silver"]';
  const ECO = ':is([data-ag-cs-perf-mode="performance"],[data-ag-cs-motion="off"])';
  const MICA_GATE = '[data-ag-wp-mica="1"]:not([data-ag-cs-perf-mode="performance"],[data-ag-cs-motion="off"],[data-ag-prism-wp-peek="1"],[data-ag-wp-admire="1"])';
  const WP_TINT_1 = `${WP_1}${TINT_S}`, WP_TINT_2 = `${WP_2}${TINT_S}`, WP_TINT_6 = `${WP_6}${TINT_S}`, WP_TINT_7 = `${WP_7}${TINT_S}`;
  const WP_TINT_D1 = `${WP_D1}${TINT_S}`, WP_TINT_D2 = `${WP_D2}${TINT_S}`, WP_TINT_D4 = `${WP_D4}${TINT_S}`, WP_TINT_D6 = `${WP_D6}${TINT_S}`;
  const WP_MICA_D = `${WP_D1}${MICA_GATE}`, WP_MONO_D2 = `${WP_D2}${ACH_M}`, WP_ADMIRE_1 = `${WP_1}[data-ag-wp-admire="1"]`;
  const WP_ECO_COMMON = `${WP_TINT_6}${ECO}`, WP_ECO_D = `${WP_TINT_D6}${ECO}`;

  const V_RGB_DEF = 'var(--ag-wp-vibrant-rgb,154,161,173)', M_RGB_DEF = 'var(--ag-wp-muted-rgb,24,27,34)';
  const S_RGB_DEF = 'var(--ag-wp-surface-tint-rgb,24,27,34)', SG_RGB_DEF = 'var(--ag-wp-glass-rgb,22,26,36)';
  const S_BD = 'var(--ag-wp-surface-border,rgba(255,255,255,.12))';
  const P0 = 'var(--ag-wp-prism-0,#E2E8F0)', P1 = 'var(--ag-wp-prism-1,#E2E8F0)', P2 = 'var(--ag-wp-prism-2,#E2E8F0)', P3 = 'var(--ag-wp-prism-3,#E2E8F0)';
  const C0 = 'var(--ag-prism-cobalt)', C1 = 'var(--ag-prism-iris)', C2 = 'var(--ag-prism-coral)', C3 = 'var(--ag-prism-amber)';
  const P0_RGB_DEF = 'var(--ag-wp-prism-0-rgb,154,161,173)', P1_RGB = 'var(--ag-wp-prism-1-rgb,154,161,173)', P2_RGB = 'var(--ag-wp-prism-2-rgb,154,161,173)', P3_RGB = 'var(--ag-wp-prism-3-rgb,154,161,173)';
  const G0_DEF = `var(--ag-wp-glow-0,${P0})`, G1_DEF = `var(--ag-wp-glow-1,${P1})`, G2_DEF = `var(--ag-wp-glow-2,${P2})`, G3_DEF = `var(--ag-wp-glow-3,${P3})`;
  const G0R_DEF = `var(--ag-wp-glow-0-rgb,${P0_RGB_DEF})`, G1R_DEF = `var(--ag-wp-glow-1-rgb,${P1_RGB})`, G2R_DEF = `var(--ag-wp-glow-2-rgb,${P2_RGB})`, G3R_DEF = `var(--ag-wp-glow-3-rgb,${P3_RGB})`;
  const V_RGB = 'var(--ag-vr)', M_RGB = 'var(--ag-mr)', S_RGB = 'var(--ag-sr)', SG_RGB = 'var(--ag-sgr)', P0_RGB = 'var(--ag-p0r)';
  const G0 = 'var(--ag-g0)', G1 = 'var(--ag-g1)', G2 = 'var(--ag-g2)', G3 = 'var(--ag-g3)';
  const G0_RGB = 'var(--ag-g0r)', G1_RGB = 'var(--ag-g1r)', G2_RGB = 'var(--ag-g2r)', G3_RGB = 'var(--ag-g3r)';
  const ROW_SCOPE = ':is([data-testid="conversation-row-sidebar"],.agy-sidebar-row,[data-testid^="overview-panel-row-"],[data-testid="subagent-node"],[data-testid="running-row"],[data-testid="background-task-row"])';
  const SUB_RUN = ':is([data-testid="subagent-node"],[data-testid="running-row"],[data-testid="background-task-row"])[data-ag-sub-running="1"]';
  const DONE_DOT = ':is([data-agent-state-dot],[data-testid="unread-dot"],[data-testid="unread-indicator"],[data-testid="conversation-unread-dot"],:is(span,div).rounded-full.bg-primary,span.rounded-full:is([class*="bg-blue-"],[class*="bg-sky-"],[class*="bg-emerald-"],[class*="bg-green-"]))';
  const DONE_ICO = ':is([data-testid="status-done"],[data-testid="status-completed"],[data-testid="status-task-done"],[data-testid="status-task-completed"])';
  const INLINE_PILL = ':is([data-testid="entity-pill"],.inline-pill,[data-testid="best-of-n-inline"],[data-testid="best-of-n-forks"],[data-testid="live-docked"],.agy-live-dock-slot,[data-testid="autonomous-mode-inline"],[data-testid="resource-link"],.ag-prism-thought-file-pill,a[href^="sidecar://"],button[data-sidecar],[data-testid="sidecar-pill"],[data-testid="plugin-nav-pill"],[data-testid="attached-context-pill"],[data-testid="input-attachment"],[data-testid="user-message-document-chip"])';
  const COMP_ALL = ':is(.surface-composer-card,[data-testid="subagent-tab-composer"]>div.rounded-xl)';
  const COMP_TRIGGERS = ':is(.agy-composer-footer>div:nth-child(1)>button[aria-haspopup="menu"],.agy-composer-footer [data-testid="model-selector-trigger"])';
  const SIDE_SEL = ':is([data-testid="conversation-row-sidebar"][data-selected="true"],.agy-sidebar-row[data-selected="true"],[data-testid="subagent-tab-sidebar"] :is([data-selected="true"],[aria-selected="true"],[aria-current="true"]))';
  const T_SMOOTH = '.35s ease-out';
  const BLUR_D = 'backdrop-filter:blur(var(--ag-wp-glass-blur,14px)) saturate(108%) !important;';
  const BLUR_NONE = 'backdrop-filter:none !important;';
  const BLUR_NONE_MICA = 'backdrop-filter:none !important;-webkit-backdrop-filter:none !important;';

  // 4-zone borderless feathered spatial luminance cloud (dark cinema stage)
  const ZONE_CLOUD_D = [
    `linear-gradient(180deg,rgba(${M_RGB},var(--ag-wp-zone-top-a,0)),rgba(${M_RGB},calc(var(--ag-wp-zone-top-a,0)*.42)) 9%,#0000 19%)`,
    `linear-gradient(90deg,rgba(${M_RGB},var(--ag-wp-zone-left-a,0)),rgba(${M_RGB},calc(var(--ag-wp-zone-left-a,0)*.48)) 14%,#0000 26%)`,
    `radial-gradient(56% 52% at 50% 48%,rgba(${M_RGB},var(--ag-wp-zone-center-a,0)),rgba(${M_RGB},calc(var(--ag-wp-zone-center-a,0)*.42)) 58%,#0000)`,
    `linear-gradient(0deg,rgba(${M_RGB},var(--ag-wp-zone-bottom-a,0)),rgba(${M_RGB},calc(var(--ag-wp-zone-bottom-a,0)*.46)) 12%,#0000 24%)`,
  ].join(',');

  const SURFACE_HTML_ATTRS = Object.freeze([
    'data-ag-dock-open', 'data-ag-wp-adaptive-tint', 'data-ag-wp-tint',
    'data-ag-wp-persona', 'data-ag-wp-mono', 'data-ag-wp-admire',
  ]);

  const SURFACE_CSS_RULES = [
    // Moat 1 & 2: Video Filter Split & Overview Host Protection (separate entries for contract clarity)
    `${WP_1} #ag-prism-wallpaper-root :is(video:not(.ag-prism-wp-raw-mirror),canvas.ag-prism-wp-live-scene){filter:none !important;}`,
    `${WP_1}[data-ag-wp-video-blur="1"]:not([data-ag-wp-admire="1"]) #ag-prism-wallpaper-root :is(video:not(.ag-prism-wp-raw-mirror),canvas.ag-prism-wp-live-scene){filter:blur(var(--ag-prism-wp-blur,0px)) !important;}`,
    `${WP_1} [data-testid="overview-panel-host"]{background:transparent !important;${BLUR_NONE}border:none!important;box-shadow:none!important}`,

    // Shared WP_1 rules: Subject Yield, Model Dropdown, Reasoning Effort Slider & 2D Periodic Picker (@host-compat)
    `${WP_1}{` +
      `&[data-ag-cs-motion="off"] #ag-prism-wallpaper-root .ag-prism-wp-media{transition:none!important}` +
      `& #ag-prism-wallpaper-root .ag-prism-wp-media{object-position:calc(var(--ag-wp-focal-x,50%) + var(--ag-wp-yield-shift-x,0%)) var(--ag-wp-focal-y,50%)!important;transition:opacity ${T_SMOOTH},filter ${T_SMOOTH},object-position ${T_SMOOTH}!important}` +
      `& #ag-prism-wallpaper-root .ag-prism-wp-raw-mirror{object-position:calc(var(--ag-wp-focal-x,50%) + var(--ag-wp-yield-shift-x,0%)) var(--ag-wp-focal-y,50%)!important}` +
      `& :is(.agy-overlay[data-ag-cs-model-overlay="1"],[data-testid="model-selector-panel"]) :is([data-testid="model-selector-effort-group"]+span,[data-ces-eff-key]),& [data-ag-cs-model-submenu="1"] :is([data-ces-orch-row="1"],[data-testid="orchestrator-picker-row"]) span.opacity-70{color:color-mix(in srgb,${P0} 72%,#fff)!important;opacity:.94!important}` +
      `& [data-testid="model-selector-panel"] [data-ces-model-selected="true"] :is([data-testid="model-selector-effort-group"]+span,[data-ces-eff-key]){color:color-mix(in srgb,${P0} 84%,#fff)!important;text-shadow:0 0 8px rgba(${P0_RGB},.34)!important;opacity:1!important}` +
      `& .ces-ag-effort-row:not([data-ag-orch-p]) :is(.ces-ag-effort-value,[data-ces-part="value"]){color:color-mix(in srgb,${G0} 76%,#fff)!important;--ces-glow-color:rgba(${G0_RGB},.88)!important;text-shadow:0 0 10px rgba(${G0_RGB},.42)!important}` +
      `& :is(.ag-cs-orch-value,.ces-ag-effort-row[data-ag-orch-p] .ces-ag-effort-value){background:linear-gradient(90deg,${G3},${G0},${G2})!important;-webkit-background-clip:text!important;background-clip:text!important}` +
      `& .ces-track{background:rgba(${S_RGB},.56)!important;box-shadow:inset 0 1px 2px #00000057,inset 0 0 0 1px rgba(${P0_RGB},.22)!important}` +
      `& .ces-root[data-energy="1"] .ces-track{box-shadow:0 0 calc(var(--ces-energy,.6) * 14px) rgba(${G0_RGB},.52),inset 0 1px 2px #00000052,inset 0 0 0 1px rgba(${G0_RGB},.40)!important}` +
      `& :is(.ces-fill,.ces-energy){background:linear-gradient(90deg,${G3},${G0},${G2})!important}` +
      `& .ces-star__dot{background:#fff!important;box-shadow:0 0 6px rgba(${G0_RGB},.92)!important}` +
      `& .ces-ag-effort-row:not([data-ag-orch-p]) .ces-knob{background:linear-gradient(#fff,color-mix(in srgb,${G0} 18%,#F4F6FA))!important;box-shadow:0 0 0 1.5px rgba(${G0_RGB},.68),0 0 13px -1px rgba(${G0_RGB},.66),0 2px 6px #00000066!important}` +
      `& .ces-root[data-theme="claude"] .ces-knob-notch{background:color-mix(in srgb,${G0} 44%,#11141c)!important}` +
      `& .ces-set{background:rgba(${SG_RGB},.86)!important;border-color:rgba(${P0_RGB},.26)!important;& .ces-set-opt.is-on{background:rgba(${P0_RGB},.24)!important;border-color:rgba(${P0_RGB},.68)!important}}` +
      `& #ag-prism-periodic-picker-root[data-in-flow="0"] .ag-pp2d-shell{background:rgba(${SG_RGB},.76)!important;background-image:linear-gradient(164deg,#ffffff14,#0000 48%)!important;backdrop-filter:blur(18px) saturate(118%)!important;border-color:rgba(${P0_RGB},.26)!important;box-shadow:inset 0 1px 0 rgba(${P0_RGB},.18),0 20px 48px -14px #0000008a!important}` +
      `& :is(a[href^="sidecar://"],button[data-sidecar],[data-testid="sidecar-pill"],[data-testid="plugin-nav-pill"]){text-decoration:none!important;border-radius:999px!important}` +
      `--ag-vr:${V_RGB_DEF};--ag-mr:var(--ag-wp-mr,${M_RGB_DEF});--ag-sr:var(--ag-wp-sr,${S_RGB_DEF});--ag-sgr:var(--ag-wp-sr,${SG_RGB_DEF});--ag-p0r:${P0_RGB_DEF};--ag-g0:${G0_DEF};--ag-g1:${G1_DEF};--ag-g2:${G2_DEF};--ag-g3:${G3_DEF};--ag-g0r:${G0R_DEF};--ag-g1r:${G1R_DEF};--ag-g2r:${G2R_DEF};--ag-g3r:${G3R_DEF}}`,
    `${WP_D1} #ag-prism-wallpaper-root .ag-prism-wp-dim{background-image:${ZONE_CLOUD_D};transition:opacity ${T_SMOOTH},background-color ${T_SMOOTH},background-image ${T_SMOOTH} !important;}`,
    `${WP_TINT_D4},${WP_TINT_D4}>body{--ag-prism-cobalt:${G0}!important;--ag-prism-iris:${G1}!important;--ag-prism-coral:${G2}!important;--ag-prism-amber:${G3}!important;--_x4:conic-gradient(${C0},${C1} 95deg,${C2} 185deg,${C3} 275deg,${C0})!important;--_ks:0 0 13px -2px rgba(${G0_RGB},.58),0 2px 6px #00000066!important;--_sb:linear-gradient(180deg,${C0},${C1} 36%,${C2} 70%,${C3})!important;--_rb:linear-gradient(180deg,${C3},${C2} 28%,${C1} 64%,${C0})!important;--ag-cs-run-star:${C0}!important;--_na:${C0}!important;--_ps:#FFFFFFE8,${C0} 24%,${C1} 50%,${C2} 75%,${C3} 92%,transparent!important;--_sg:0 0 11px rgba(${G0_RGB},.84),0 0 5px rgba(${G2_RGB},.58),0 0 2px #ffffff5e!important;--ag-cs-run-wash:linear-gradient(90deg,rgba(${G0_RGB},.18),rgba(${G1_RGB},.09) 55%,transparent)!important;--_rr:conic-gradient(rgba(${G0_RGB},.34),${C0} 112deg,${C1} 204deg,${C2} 276deg,${C3} 330deg,rgba(${G0_RGB},.34))!important;--ag-cs-run-core:rgba(${S_RGB},.92)!important;--_rs:0 0 8px rgba(${G0_RGB},.86)!important;--_ro:0 0 10px rgba(${G0_RGB},.48)!important;--_nd:color-mix(in srgb,${C1} 42%,#ecf0f878)!important;--_ng:0 0 9px rgba(${G0_RGB},.78),0 0 3px #ffffff52!important;--_cb:${C0}!important;--_cs:0 0 9px rgba(${G0_RGB},.84)!important;--_s1:rgba(${G0_RGB},.44)!important;--_s2:rgba(${G1_RGB},.24)!important;--_s3:rgba(${G0_RGB},.07)!important}`,
    `${WP_TINT_6} nav[data-testid="conversation-navigator"] :is([data-active="true"],[aria-current="true"])>span{background:linear-gradient(135deg,${C0},${C1})!important;box-shadow:var(--_ng)!important}`,

    // Shared WP_TINT_1 / WP_TINT_2 / WP_TINT_7 / WP_TINT_D1 adaptive surface chrome
    `${WP_TINT_1}{& :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row,[data-ag-cs-overview-shell="1"],.surface-composer-card,[data-testid="queued-messages-card"],[data-testid="side-question-panel"],[data-testid="side-question-card"],[data-testid="interaction-takeover-card"],.agy-takeover-frame,[data-ag-cs-top-card="1"],[data-hover-card-popup],[role="menu"],.ag-cs-ctx-menu,.ag-cs-diff-ctx-menu,[role="dialog"]){transition:background-color ${T_SMOOTH},border-color ${T_SMOOTH},box-shadow ${T_SMOOTH}!important}&[data-ag-pp-open="1"] :is(.ag-pp-modal,.ag-pp-panel,.ag-pp-shell,.ag-pp-card){border-color:rgba(${P0_RGB},.30)!important;box-shadow:0 0 0 1px rgba(${P0_RGB},.16),0 20px 48px -16px #00000085!important}& #ag-prism-periodic-picker-root .ag-pp2d-shell{border-color:rgba(${P0_RGB},.28)!important}& ::-webkit-scrollbar-thumb{background:rgba(${V_RGB},.28)!important}& ::-webkit-scrollbar-thumb:hover{background:rgba(${V_RGB},.56)!important}}`,
    `${WP_TINT_2}{& :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-selected="true"]:not([data-ag-cs-row-running="1"])::after{background:var(--_sb)!important;box-shadow:var(--_sg)!important}& :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row)[data-ag-cs-row-running="1"][data-selected="true"]::before{background:var(--_rb)!important;box-shadow:0 0 9px rgba(${G0_RGB},.64)!important}& :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row):hover:not([data-selected="true"]){background:rgba(${P0_RGB},.08)!important}& :is(.ag-pp-key,.ag-pp-mini-keycap,.ag-pp-tile):is(:hover,[data-selected="true"]){background:rgba(${P0_RGB},.22)!important;border-color:rgba(${P0_RGB},.66)!important;box-shadow:inset 0 1px 0 #ffffff3d,0 0 14px -3px rgba(${P0_RGB},.48)!important}& [data-testid="model-selector-panel"] [data-ces-model-selected="true"]{background:rgba(${P0_RGB},.16)!important;box-shadow:inset 0 0 0 1px rgba(${P0_RGB},.28)!important}}`,
    `${WP_TINT_7}{& :is([data-testid="overlay-scrollbar-thumb"],[data-testid="vertical-scrollbar-thumb"],[data-testid="horizontal-scrollbar-thumb"]){background:rgba(${V_RGB},.28)!important;transition:background-color .18s!important}& :is([data-testid="overlay-scrollbar"]:hover [data-testid="overlay-scrollbar-thumb"],[data-testid="overlay-scrollbar"][data-expanded="true"] [data-testid="overlay-scrollbar-thumb"],[data-testid="vertical-scrollbar-thumb"]:hover,[data-testid="horizontal-scrollbar-thumb"]:hover){background:rgba(${V_RGB},.56)!important}}`,
    `${WP_TINT_D1}{& [data-main-content-header="true"]::before{background-image:linear-gradient(180deg,rgba(${S_RGB},min(0.88,calc(var(--ag-wp-glass-top-a,.68)*.96))) 0,rgba(${S_RGB},min(0.78,calc(var(--ag-wp-glass-top-a,.68)*.82))) 58%,rgba(${S_RGB},min(0.28,calc(var(--ag-wp-glass-top-a,.68)*.30))) 86%,#0000)!important}& ::selection{background:rgba(${V_RGB},.32)!important;color:inherit}}`,

    // Moat 3 - Surface 1 (Ordinary chrome on prism-0; isolated from --ag-g0)
    `${WP_TINT_D2}{& ${SIDE_SEL}{background:rgba(${P0_RGB},.15)!important;background-image:linear-gradient(108deg,rgba(${P0_RGB},.22),rgba(${P1_RGB},.12) 48%,rgba(${P2_RGB},.08) 82%,#0000)!important;border-color:rgba(${P0_RGB},.42)!important;box-shadow:inset 0 1px 0 #ffffff24,0 0 16px -6px rgba(${P0_RGB},.52)!important}& [data-side-panel-strip] :is([aria-selected="true"],[data-state="active"]){border-bottom-color:${P0}!important}& :is([role="menu"] [role="menuitem"]:is(:hover,[data-highlighted]),.ag-cs-ctx-menu .ag-cs-ctx-item:hover,:is([data-testid*="slash"],[class*="slash"]) :is([role="option"]:hover,[aria-selected="true"])){background:rgba(${V_RGB},.20)!important;color:inherit!important}}`,

    // Breakout glow rules for running/completion badges, spinners, Sidebar Studio, step-plan & overview inner rows
    `${WP_TINT_D2}{` +
      `& .ag-cs-sidebar-glide-pill[data-ag-cs-glide-running="1"]::after,& .ag-cs-sidebar-glide-pill[data-ag-cs-glide-from-running="1"]::before{background:var(--_rb)!important;box-shadow:0 0 7px rgba(${G0_RGB},.52)!important}` +
      `& :is([data-ag-cs-row-running="1"],[data-ag-sub-running="1"],[data-ag-sp-running="1"]){box-shadow:0 0 16px -6px rgba(${G0_RGB},.50)!important;transition:box-shadow ${T_SMOOTH}!important;& svg{color:${G0}!important}}` +
      `& [data-testid="status-loading-spinner"]{background:var(--ag-cs-run-core)!important;box-shadow:var(--_ro)!important;&::before{background:var(--_rr)!important}&::after{background:var(--ag-cs-run-core)!important}& [data-agent-state-dot]{background:var(--ag-cs-run-star)!important;box-shadow:var(--_rs)!important}}` +
      `& .ag-prism-sb-spin{border-color:rgba(${G0_RGB},.24)!important;border-top-color:${G0}!important;border-right-color:${G1}!important}` +
      `& ${ROW_SCOPE} ${DONE_DOT},& .ag-prism-sb-dot:is([data-status="running"],[data-status="done"],[data-status="completed"],[data-status="unread"],[data-unread="1"]){background:${G0}!important;box-shadow:0 0 8px rgba(${G0_RGB},.80),0 0 2px #ffffff5c!important}` +
      `& ${ROW_SCOPE} ${DONE_ICO},& [data-testid="status-task-running"]{color:${G0}!important;filter:drop-shadow(0 0 5px rgba(${G0_RGB},.58))!important}` +
      `& [data-testid="step-plan-item"][data-status="done"]{--_sc:${G0}!important}` +
      `& [data-testid="step-plan-chip"]>svg circle:last-child{stroke:${G0}!important}` +
      `& [data-testid="overview-panel"] .p-1>button[data-ag-sub-sec-running="1"]{background-image:radial-gradient(88px 140% at 14px 50%,rgba(${G0_RGB},.18),rgba(${G1_RGB},.07) 52%,#0000)!important}` +
      `& ${SUB_RUN}{background-image:radial-gradient(92px 150% at 18px 50%,rgba(${G0_RGB},.18),rgba(${G1_RGB},.09) 48%,#0000),linear-gradient(90deg,rgba(${G0_RGB},.10),rgba(${G1_RGB},.05) 56%,#0000)!important;box-shadow:inset 0 1px 0 rgba(${G0_RGB},.18),0 0 16px -6px rgba(${G0_RGB},.44)!important;& [data-testid="status-loading-spinner"]{box-shadow:0 0 7px rgba(${G0_RGB},.56),0 0 13px -2px rgba(${G1_RGB},.40)!important}&::before{background:linear-gradient(#0000,rgba(${G0_RGB},.88) 30%,rgba(${G1_RGB},.84) 70%,#0000)!important;box-shadow:0 0 8px rgba(${G0_RGB},.50)!important}}` +
      `& [data-testid="step-plan"][data-ag-sp-running="1"]{border-color:rgba(${G0_RGB},.40)!important;background-image:radial-gradient(114% 76px at 50% 0,rgba(${G0_RGB},.18),rgba(${G1_RGB},.11) 48%,#0000 80%),linear-gradient(rgba(${G2_RGB},.07),#0000 38%)!important;box-shadow:inset 0 1px 0 rgba(${G0_RGB},.42),0 4px 12px -6px #00000061,0 1px 2px #00000038!important;&::after{background:radial-gradient(96% 64px at 50% 0,rgba(${G0_RGB},.26),rgba(${G1_RGB},.14) 50%,#0000 82%)!important}}` +
      `& [data-ag-cs-caustic="1"]::after{background:linear-gradient(90deg,#0000,rgba(${G0_RGB},.88) 34%,#fffffff5 50%,rgba(${G2_RGB},.82) 66%,#0000) 0 0/100% 1px no-repeat,linear-gradient(115deg,#0000 8%,rgba(${G0_RGB},.26) 30%,rgba(${G1_RGB},.22) 50%,rgba(${G2_RGB},.24) 70%,#0000 92%)!important}` +
      `& .ag-cs-liftoff-ring::after{border-color:rgba(${G0_RGB},.64)!important;box-shadow:0 0 24px rgba(${G0_RGB},.44)!important}}`,

    // Moat 3 - Surface 2 (Overview Panel & Dialog)
    `${WP_TINT_D6}{& [data-ag-cs-overview-shell="1"]{background:transparent!important;${BLUR_NONE}border-radius:14px!important;border-color:rgba(${P0_RGB_DEF},.26)!important;box-shadow:inset 0 1px 0 rgba(${P0_RGB},.20),0 16px 40px -14px #00000070!important}& [data-ag-cs-overview-shell="1"]::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:rgba(${S_RGB},.58)!important;background-image:linear-gradient(168deg,rgba(${V_RGB},.12),#0000 48%)!important;backdrop-filter:blur(22px) saturate(108%)!important}& [role="dialog"]{background:rgba(${S_RGB},.84)!important;${BLUR_D}border-color:rgba(${V_RGB},.22)!important;box-shadow:inset 0 1px 0 #ffffff1f,0 22px 54px -16px #0000008a!important}}`,
    `${WP_TINT_D6} [data-ag-cs-overview-shell="1"][data-ag-overview-running="1"]{border-color:rgba(${P0_RGB_DEF},.34)!important;box-shadow:inset 0 1px 0 rgba(${P0_RGB},.28),0 22px 48px -14px #000000b8!important;&::before{background-image:radial-gradient(114% 76px at 50% 0,rgba(${G0_RGB},.22) 0,rgba(${G1_RGB},.12) 48%,#0000 80%),linear-gradient(rgba(${G2_RGB},.08),#0000 38%)!important}&::after{background:radial-gradient(96% 64px at 50% 0,rgba(${G0_RGB},.26),rgba(${G1_RGB},.14) 50%,#0000 82%)!important}}`,

    // Moat 3 - Surface 3 & 4 (Composer, Queued/Ask Cards, Menus & Video Mica Input)
    `${WP_TINT_D4}{& ${COMP_ALL}{position:relative!important;background-color:rgba(${S_RGB},var(--ag-wp-glass-input-a,.70))!important;border-color:rgba(${P0_RGB},.44)!important;box-shadow:inset 0 1px 0 #ffffff36,inset 0 0 0 1px rgba(${P0_RGB},.14),0 0 12px -2px rgba(${P0_RGB},.22),0 10px 28px -12px #0000005c!important;&:focus-within{border-color:rgba(${P0_RGB},.58)!important;box-shadow:inset 0 1px 0 #ffffff47,inset 0 0 0 1px rgba(${P0_RGB},.16),0 10px 32px -12px rgba(${G0_RGB},.34),0 4px 20px -8px rgba(${G2_RGB},.24)!important}}& :is([data-testid="queued-messages-card"],[data-testid="side-question-panel"],[data-testid="side-question-card"],[data-testid="interaction-takeover-card"],.agy-takeover-frame,[data-ag-cs-top-card="1"]){position:relative!important;background:rgba(${S_RGB},.74)!important;${BLUR_D}border-color:rgba(${P0_RGB},.28)!important;box-shadow:inset 0 1px 0 #ffffff24,0 10px 26px -12px #0000006b!important}& :is([role="menu"],[data-testid="title-menu-bar"] [data-browser-occluder="true"],.ag-cs-ctx-menu,.ag-cs-diff-ctx-menu,[data-testid*="slash"],[class*="slash"][role="listbox"],[class*="slash-menu"]){background:rgba(${S_RGB},.82)!important;${BLUR_D}border-color:rgba(${V_RGB},.22)!important;box-shadow:inset 0 1px 0 #ffffff1f,0 14px 36px -12px #0008!important}}`,
    `${WP_MICA_D} :is(.surface-composer-card,[data-testid="subagent-tab-composer"]>div.rounded-xl)[class]{background-color:rgba(${S_RGB},min(.88,calc(var(--ag-wp-glass-input-a,.74) + .08)))!important;background-image:var(--ag-wp-mica-input,none)!important;background-size:100% 100%!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important;border:1px solid ${S_BD}!important;box-shadow:inset 0 1px 0 var(--ag-wp-glass-rim,#ffffff1a),0 10px 28px -12px #0006!important}`,

    // Composer Triggers (+ button, model selector), Hover Preview Card, Model Overlay, Effort Row & Periodic Keycap (@host-compat)
    `${WP_6}{& ${COMP_TRIGGERS}{background:rgba(${SG_RGB},var(--ag-wp-card-a,.42))!important;border-color:rgba(${P0_RGB},.22)!important;box-shadow:inset 0 1px 0 var(--ag-wp-glass-rim,#ffffff1c)!important;color:var(--ag-wp-trig-fg,#f1f5f9eb)!important}& :is([data-hover-card-popup],.agy-overlay[data-ag-cs-model-overlay="1"],[data-ag-cs-model-submenu="1"],[data-ag-cs-model-submenu="1"] .agy-overlay){background:rgba(${SG_RGB},var(--ag-wp-card-ha,.78))!important;background-image:linear-gradient(160deg,#ffffff14,transparent 48%)!important;backdrop-filter:blur(18px) saturate(118%)!important;border:1px solid rgba(${P0_RGB},.24)!important;box-shadow:inset 0 1px 0 var(--ag-wp-glass-rim,rgba(${P0_RGB},.18)),var(--ag-wp-sh-lg,0 18px 46px -14px #0000008a)!important}}`,
    `${WP_7} ${COMP_TRIGGERS}:is(:hover:not(:disabled),[aria-expanded="true"]){background:rgba(${P0_RGB},.16)!important;border-color:rgba(${P0_RGB},.44)!important;box-shadow:inset 0 1px 0 var(--ag-wp-glass-rim,#ffffff2e),0 0 12px -4px rgba(${P0_RGB},.34)!important;color:var(--ag-wp-trig-fg,#fff)!important}`,
    `${WP_8}{& [data-hover-card-popup]{background-color:rgba(${SG_RGB},0.72) !important;}& [data-ag-diff-chip-file="1"] :is([data-testid="entity-pill"],.inline-pill){background:transparent!important;${BLUR_NONE}border:0!important;box-shadow:none!important}}`,
    `${WP_5} [data-testid="model-selector-panel"] [data-testid="orchestrator-effort-bar"]{background:#ffffff0c!important;border:1px solid rgba(${P0_RGB},.22)!important;box-shadow:inset 0 1px 0 rgba(${P0_RGB},.14)!important}`,
    `${WP_2}{& [data-testid="model-selector-trigger"] [data-ces-part="trigger-effort"]{color:color-mix(in srgb,${P0} 78%,#F1F5F9)!important;opacity:.94!important}& .ag-pp-mini-keycap{background:rgba(${P0_RGB_DEF},.14)!important;border-color:rgba(${P0_RGB},.32)!important;color:color-mix(in srgb,${P0} 36%,#F8FAFC)!important;box-shadow:inset 0 1px 0 #ffffff26,0 0 10px -4px rgba(${P0_RGB},.30)!important}& :is(.ces-ag-effort-row,[data-ces-effort-row="true"])[data-ces-max="true"]{background:rgba(${G0_RGB},.08)!important;box-shadow:inset 0 0 0 1px rgba(${G0_RGB},.44),0 0 14px -4px rgba(${G0_RGB},.46)!important}& .ces-root[data-theme="claude"] .ces-fill{background:linear-gradient(90deg,rgba(${G3_RGB},.20),rgba(${G0_RGB},.30))!important}& .ces-root[data-theme="claude"][data-energy="1"] .ces-fill{background:transparent!important}}`,

    // Persona refinement: Moonlight Opal sidebar whisper + crisp zero-blur inline/sidecar/plugin pills
    `${WP_MONO_D2}{& ${SIDE_SEL}{background:rgba(220,226,236,0.11)!important;background-image:radial-gradient(58% 130% at 0 50%,rgba(${P0_RGB},.16),#0000 68%)!important;border-color:rgba(${P0_RGB},.34)!important;box-shadow:inset 0 1px 0 #ffffff24,0 0 12px -6px rgba(${P0_RGB},.32)!important}& :is([data-testid="conversation-row-sidebar"],.agy-sidebar-row):hover:not([data-selected="true"]){background:#dce2ec12!important}}`,
    `${WP_1}${_L.repeat(3)} ${INLINE_PILL}{background:var(--ag-wp-pill-bg,rgba(${S_RGB},.80))!important;border:1px solid var(--ag-wp-pill-bd,#ffffff29)!important;box-shadow:inset 0 1px 0 var(--ag-wp-glass-rim,#ffffff24),var(--ag-wp-sh-sm,0 2px 8px -3px #00000057)!important;color:var(--ag-wp-pill-fg,#EEF3FA)!important;opacity:1!important;text-shadow:none!important;&:hover{background:var(--ag-wp-pill-bg,rgba(${S_RGB},.86))!important;border-color:rgba(${P0_RGB},.56)!important;color:var(--ag-wp-pill-fg,#fff)!important}& :is(span,svg,a,code){color:inherit!important;opacity:1!important;text-shadow:none!important}}`,

    // Moat 5: Hold-to-Admire (Alt+Shift+V / double-click blank area -> 220ms fade to silhouette)
    `${WP_ADMIRE_1}{& .agy-shell{opacity:.05!important;transition:.22s ease-out!important}& :is([data-testid="sidebar-split"]>div:first-child,[data-ag-cs-conv-seat="1"],[data-testid="aux-pane-split"]>div:last-child){transition:.22s ease-out!important}& [data-ag-cs-conv-seat="1"]::before,& [data-main-content-header="true"]::before,& :is(.ag-cs-conv-aura-host,.ag-cs-conv-glow){opacity:0!important}& #ag-prism-wallpaper-root :is(.ag-prism-wp-media,.ag-prism-wp-webgl){opacity:1!important;filter:none!important;transition:.22s ease-out!important}& #ag-prism-wallpaper-root :is(.ag-prism-wp-dim,.ag-prism-wp-grain){opacity:0!important;transition:.22s ease-out!important}}`,

    // Light-Mode Luminous Veil Compact Ink & Menu Overrides (~290 B)
    `${WP_L2}{& [data-testid="model-selector-trigger"] [data-ces-part="trigger-effort"],& .ces-ag-effort-row:not([data-ag-orch-p]) :is(.ces-ag-effort-value,[data-ces-part="value"]){color:color-mix(in srgb,${P0} 82%,#0f172a)!important;text-shadow:none!important}& :is([role="menu"],[role="dialog"],.ces-set){background:rgba(${LG_RGB},.92)!important;border-color:${LG_BD}!important;box-shadow:inset 0 1px 0 ${LG_RIM},0 14px 36px -14px #0f172a24!important}}`,

    `${WP_ECO_COMMON}{& :is(.surface-composer-card,[data-testid="queued-messages-card"],[data-testid="side-question-panel"],[data-testid="side-question-card"],[data-ag-cs-top-card="1"],[role="menu"],[data-testid="title-menu-bar"] [data-browser-occluder="true"],.ag-cs-ctx-menu,[role="dialog"]){${BLUR_NONE}}&[data-ag-wp-live="dark"] [data-ag-cs-overview-shell="1"]::before{${BLUR_NONE}background:rgba(${S_RGB},.84)!important}}`,
    `${WP_7}${ECO} :is([data-hover-card-popup],.agy-overlay[data-ag-cs-model-overlay="1"],[data-ag-cs-model-submenu="1"]){${BLUR_NONE}background:rgba(${SG_RGB},.88)!important}`,
    `${WP_1}${ECO} #ag-prism-periodic-picker-root[data-in-flow="0"] .ag-pp2d-shell{${BLUR_NONE}background:rgba(${SG_RGB},.90)!important}`,
    '@media (prefers-reduced-motion:reduce){html[data-ag-prism-wallpaper="on"] #ag-prism-wallpaper-root :is(.ag-prism-wp-media,.ag-prism-wp-dim),html[data-ag-wp-admire="1"] .agy-shell{transition:none!important;animation:none!important}}',
  ];

  const exported = { SURFACE_HTML_ATTRS, SURFACE_CSS_RULES };
  G.__agPrismWpOpticsCssSurfaces = exported;
  if (typeof window !== 'undefined') window.__agPrismWpOpticsCssSurfaces = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
