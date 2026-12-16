// Obsidian Prism - Channel 7 L1 Unified Dark Cinema Secondary Stream (A2 Single-Hairline Timeline), Bare Action Bar & Scrollable Inset Trough CSS
// Strictly 100% pure ASCII, 0 pseudo-has, 0 universal selector, 0 stepped keyframes, balanced braces.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const _L = '[data-ag-wp-live]';
  const WP_1 = `html${_L}`, WP_2 = `html${_L.repeat(2)}`;
  const WP_D1 = 'html[data-ag-wp-live="dark"]', WP_D2 = `${WP_D1}${_L}`, WP_D3 = `${WP_D1}${_L.repeat(2)}`;
  const WP_D4 = `${WP_D1}${_L.repeat(3)}`, WP_D7 = `${WP_D1}${_L.repeat(6)}`, WP_D9 = `${WP_D1}${_L.repeat(8)}`;
  const WP_L1 = 'html[data-ag-wp-live="light"]', WP_L4 = `${WP_L1}${_L.repeat(3)}`;
  const L_GLASS = 'var(--ag-wp-glass-rgb,246,249,255)';
  const WP_D7_THINK = `${WP_D7}[data-ag-wp-act="agentic-thinking"]`, WP_TINT_D2 = `${WP_D2}[data-ag-wp-tint="1"]`;

  const GUIDE_D = 'var(--ag-wp-prism-0-rgb,148,163,184)';
  const G0 = 'var(--ag-wp-glow-0,var(--ag-wp-prism-0,#E2E8F0))';
  const G0_RGB = 'var(--ag-wp-glow-0-rgb,var(--ag-wp-prism-0-rgb,148,163,184))';
  const BLUR_NONE = 'backdrop-filter:none !important;';
  const NO_BOX = `background:transparent !important;${BLUR_NONE}border:0 !important;border-left:0 !important;border-radius:0 !important;box-shadow:none !important;`;
  const DARK_SHADOW = '0 1px 2px rgba(6,8,14,0.52)';

  const MSG_TOOLBAR = ':is([data-testid="cascade-system-message-toolbar"],[data-testid="user-message-actions"])';
  const SEC_COLLAPSE = ':is([data-testid="thinking-collapsible-trigger"],[data-testid="worked-for-collapsible"],[data-testid="tool-group-collapsible"])';
  const SEC_EXPAND = ':is([data-testid="thinking-collapsible-trigger"][aria-expanded="true"]+div,[data-testid="worked-for-collapsible"][aria-expanded="true"]+div,[data-testid="tool-group-collapsible"][aria-expanded="true"]+div)';
  const STEP_MUTED_GUARD = 'div.flex.text-muted-foreground:not([data-testid="cascade-system-message-toolbar"]):not([data-testid="user-message-actions"]):not([role="toolbar"])';
  const SEC_STEP_ROW = `:is([data-step-rows="true"]>[data-step-index]>div.min-w-0.grow>div.flex.flex-col>div.group.min-h-8,[data-step-rows="true"]>[data-step-index]>div.min-w-0.grow>div.flex.flex-col>${STEP_MUTED_GUARD})`;
  const NESTED_STRIP = `:is(${SEC_COLLAPSE},${SEC_COLLAPSE}[aria-expanded="true"]+div,[data-step-rows="true"]>[data-step-index]>div.min-w-0.grow>div.flex.flex-col>:is(div.group.min-h-8,${STEP_MUTED_GUARD}))`;
  const STEP_CARD = ':is([data-step-index] .rounded-xl.border,[data-step-index]>div.min-w-0.grow>div.rounded-xl.border)';
  const CODE_SCOPE = ':is([data-testid="conversation-view"],[data-markdown-root],[data-testid="artifact-view"])';
  const MD_SCOPE = ':is([data-markdown-root],[data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"])';
  const MD_TBL_WRAP = ':is(.agy-md-table,.agy-md-table.md-table-frame,.md-table-frame,.md-table-host,.md-table-host>.md-table-scroll)';
  const SCROLL_INSET_Y = ':is([data-step-index] .rounded-xl.border,[data-step-index] pre,.ag-prism-thought-overlay)';
  const SCROLL_INSET = ':is([data-step-index] .rounded-xl.border,[data-step-index] pre,.ag-prism-thought-overlay,.agy-md-table,.md-table-frame,.md-table-host,.md-table-host>.md-table-scroll)';

  const SECONDARY_CSS_RULES = [
    // T1.1: Bare message action toolbars & inset scrollable overscroll/hairline scrollbars
    `${WP_1}{& ${MSG_TOOLBAR}{${NO_BOX}opacity:1!important}& ${SCROLL_INSET_Y}{overscroll-behavior:contain;}& ${MD_TBL_WRAP}{overscroll-behavior-x:contain;overscroll-behavior-y:auto;}& ${SCROLL_INSET}{&::-webkit-scrollbar{width:4px;height:4px;}&::-webkit-scrollbar-track{background:transparent!important}}}`,
    `${WP_D4}{` +
      `& ${MSG_TOOLBAR}{color:#CBD5E6!important;opacity:1!important;& :is(button,a,svg){color:#CBD5E6!important;opacity:1!important;text-shadow:${DARK_SHADOW}!important}& :is(span,time,.text-muted-foreground){color:#B8C3D6!important;opacity:1!important;text-shadow:${DARK_SHADOW}!important}& :is(button,a) :is(span,svg){color:inherit!important;opacity:1!important}& :is(button,a):hover{background:#ffffff1a!important;color:#F2F6FC!important;opacity:1!important}}` +
      `& ${SEC_COLLAPSE} :is(span,div,button,.text-muted-foreground){color:#DCE3EE!important;opacity:1!important;text-shadow:${DARK_SHADOW}!important}` +
      `& ${SEC_EXPAND}{& :is(p,div,span,li,.ag-prism-thought-overlay,span.ag-prism-thought-body,.text-muted-foreground){color:#B8C3D6!important;opacity:1!important}& :is(div[aria-expanded],button[aria-expanded]:not([data-testid]),button){color:#DCE3EE!important;opacity:1!important;${BLUR_NONE}}}}`,

    // T1.2: Dark A2 boxless single-hairline timeline (0 gradient boxes, 0 blur, single outer 1px guide)
    `${WP_D9} ${SEC_COLLAPSE}{background:transparent !important;${BLUR_NONE}border:0 !important;border-radius:6px!important;box-shadow:none!important;color:#DCE3EE !important;opacity:1!important;text-shadow:${DARK_SHADOW} !important;transition:color .16s,background-color .16s!important}`,
    `${WP_D7}{& ${SEC_COLLAPSE}:hover{background:#ffffff0d!important;color:#F0F4FA!important}& [data-testid="thinking-collapsible-trigger"]:is([data-op-thought-state="streaming"],[data-ag-cs-spark-streaming="1"]){color:#EEF3FC!important}&[data-ag-wp-act="agentic-thinking"] ${SEC_COLLAPSE}[aria-expanded="true"]{color:#EEF3FC!important}}`,
    `${WP_D7} ${SEC_EXPAND}{background:transparent!important;${BLUR_NONE}border:0!important;border-left:1px solid rgba(${GUIDE_D},.24)!important;border-radius:0!important;box-shadow:none!important;padding-left:12px !important;margin-top:4px!important;color:#B8C3D6!important;opacity:1!important;text-shadow:${DARK_SHADOW}!important}`,
    `${WP_TINT_D2} .ag-cs-thinking-spark[data-state="streaming"]{color:${G0}!important;filter:drop-shadow(0 0 6px rgba(${G0_RGB},.62))!important}`,

    // T1.4: Descendant stripping iron law (must follow SEC_EXPAND; guarantees strictly 1 outer hairline at any nesting depth)
    `${WP_2}{& ${SEC_EXPAND} ${NESTED_STRIP}{${NO_BOX}padding-left:0 !important;padding-right:0!important;margin:0 !important;}& :is(${MD_TBL_WRAP},${MD_SCOPE} ${MD_TBL_WRAP}){background:transparent!important;${BLUR_NONE}border:0!important;box-shadow:none!important;border-radius:8px!important}}`,

    // T2: Recessed soft troughs, step rows, Markdown tables & 4px hover-reveal scrollbar thumb
    `${WP_D1}{` +
      `& ${SEC_STEP_ROW}{${NO_BOX}color:#B8C3D6!important;opacity:1!important;text-shadow:${DARK_SHADOW}!important;& :is(span,div,button,.text-muted-foreground){color:#B8C3D6!important;opacity:1!important;text-shadow:${DARK_SHADOW}!important}}` +
      `& ${STEP_CARD},& ${SEC_EXPAND} :is(pre,.ag-prism-thought-pre,.ag-prism-thought-overlay){background:rgba(10,13,20,0.44) !important;${BLUR_NONE}border:0!important;box-shadow:none!important;border-radius:8px!important;color:#DCE3EE!important;opacity:1!important;text-shadow:none!important}` +
      `& ${STEP_CARD} pre{background-color:transparent!important;background-image:none!important;border:0!important;border-radius:0!important;box-shadow:none!important;color:inherit!important}` +
      `& ${MD_SCOPE}{& table thead{background:rgba(16,20,30,0.54) !important;}& :is(tbody,tr,th,td,thead th){background:transparent!important;border-color:#ffffff14!important}& table tbody tr:hover td{background:#ffffff0d!important}}` +
      `& ${SCROLL_INSET}{&::-webkit-scrollbar-thumb{background:#94a3b829!important;border-radius:999px!important;transition:background .16s!important}&:hover::-webkit-scrollbar-thumb{background:rgba(${GUIDE_D},.46)!important}}}`,
    `${WP_D3} ${CODE_SCOPE}{& :is(code,.ag-prism-thought-code){background:rgba(255,255,255,0.09) !important;${BLUR_NONE}border:1px solid #ffffff1a!important;border-radius:4px!important;box-shadow:none!important;color:#E8EEF8!important;opacity:1!important;text-shadow:none!important}& pre :is(code,.ag-prism-thought-code){background-color:transparent !important;background-image:none!important;border:0!important;border-radius:0!important;box-shadow:none!important;color:inherit!important}}`,
    `${WP_D2} ${MD_SCOPE} :is(table,table.md-table-el){background:#0a0d1470!important;${BLUR_NONE}border:0!important;box-shadow:none!important;border-radius:8px!important}`,

    // Light-Mode Luminous Veil Secondary Stream (~290 B; crisp dark ink, 0 black text-shadow)
    `${WP_L1}{& :is([data-testid="thinking-collapsible-trigger"],[data-testid="worked-for-collapsible"]){color:#334155!important;text-shadow:none!important}& :is([data-step-index] .rounded-xl.border,[data-markdown-root] table){background:rgba(${L_GLASS},.78)!important;border:1px solid #0f172a14!important;color:#1e293b!important;text-shadow:none!important}& [data-markdown-root] code{background:#0f172a0f!important;color:#0f172a!important}}`,
  ];

  const exported = { SECONDARY_CSS_RULES };
  G.__agPrismWpOpticsCssSecondary = exported;
  if (typeof window !== 'undefined') window.__agPrismWpOpticsCssSecondary = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
