// Obsidian Prism -- Ch29 Native 2.40.0 Surfaces Skin (vendor/native-skin/native-skin-styles.js)
// Plan A (Optical Restraint): style.css aligned neutral/warm/crystal/mono/host tokens,
// 0 cold-blue overrides, 0 plastic glass-sheen, 0 warning left-stripes, 0 double-frame boxes, 0 :has(), pure ASCII.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-native-skin-css';

  const NATIVE_SKIN_CSS = [
    'html[data-ag-prism-native-skin="1"]{',
    '--ag-ns-rc:var(--ag-cs-r-lg,14px);--ag-ns-ri:var(--ag-cs-r-md,10px);--ag-ns-rs:var(--ag-cs-r-sm,8px);',
    '--ag-ns-cta-bg:var(--primary);--ag-ns-cta-fg:var(--primary-foreground,#FFFFFF);',
    '--ag-ns-nav-bg:var(--ag-cs-pill-bg,var(--secondary));--ag-ns-nav-fg:var(--foreground);',
    '--ag-ns-fbd:var(--_fr,var(--primary));--ag-ns-fring:var(--_fh,color-mix(in srgb,var(--primary) 14%,transparent));',
    '&[data-ag-ns-corner="sharp"]{--ag-ns-rc:6px;--ag-ns-ri:4px;--ag-ns-rs:3px;}',
    '&[data-ag-ns-corner="soft"]{--ag-ns-rc:16px;--ag-ns-ri:12px;--ag-ns-rs:10px;}',
    '&[data-ag-ns-accent="mono"]{--ag-ns-cta-bg:#F4F4F5;--ag-ns-cta-fg:#09090B;--ag-ns-nav-bg:#FFFFFF1A;--ag-ns-nav-fg:#FFFFFF;--ag-ns-fbd:#FFFFFF7A;--ag-ns-fring:#FFFFFF22;}',
    '&[data-ag-cs-theme="light"][data-ag-ns-accent="mono"]{--ag-ns-cta-bg:#111113;--ag-ns-cta-fg:#FFFFFF;--ag-ns-nav-bg:#00000012;--ag-ns-nav-fg:#09090B;--ag-ns-fbd:#0000006E;--ag-ns-fring:#0000001E;}',
    '/* 1. Native Full-Page Settings (/settings & /settings-standalone) */',
    '&:not([data-ag-ns-palette="host"]) [data-testid="settings-sidebar"]{background:var(--ag-cs-sidebar,var(--sidebar));border-right:1px solid var(--_kb,var(--border));color:var(--muted-foreground);}',
    '& [data-testid="settings-sidebar"] :is(button,a,[role="tab"],[data-testid^="settings-nav-item-"]){border-radius:var(--ag-ns-rs);border:1px solid transparent;transition:background-color .14s ease,color .14s ease;}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="settings-sidebar"] :is(button,a,[role="tab"],[data-testid^="settings-nav-item-"]){color:var(--secondary-foreground,var(--muted-foreground));}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="settings-sidebar"] :is(button,a,[role="tab"],[data-testid^="settings-nav-item-"]):hover{background:var(--ag-cs-hover-wash,var(--secondary));color:var(--foreground);}',
    '& [data-testid="settings-sidebar"] :is(button,a,[role="tab"],[data-testid^="settings-nav-item-"]):is([aria-current="page"],[aria-selected="true"],[data-active="true"],[data-selected="true"]){background:var(--ag-ns-nav-bg);color:var(--ag-ns-nav-fg);font-weight:600;box-shadow:none;}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="settings-main-scroller"]{background:var(--content,var(--background));color:var(--foreground);}',
    '& [data-testid="settings-main-scroller"] :is(.rounded-xl,.rounded-lg,.bg-card,[data-testid="settings-app-version-card"],[data-testid="api-keys-section"],[data-testid^="voice-settings-"],[data-testid^="settings-"][data-testid$="-card"],[data-testid^="settings-"][data-testid$="-section"]){border-radius:var(--ag-ns-rc);box-shadow:none;}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="settings-main-scroller"] :is(.rounded-xl,.bg-card,[data-testid="settings-app-version-card"],[data-testid="api-keys-section"],[data-testid^="voice-settings-"],[data-testid^="settings-"][data-testid$="-card"],[data-testid^="settings-"][data-testid$="-section"]){background:var(--_k0,var(--card));border:1px solid var(--_kb,var(--border));color:var(--foreground);}',
    '& [data-testid="settings-main-scroller"] :is(.rounded-xl,.bg-card) :is(.rounded-xl,.bg-card){border-color:transparent;background:transparent;box-shadow:none;}',
    '& :is([data-testid="settings-search-input"],[data-testid="settings-main-scroller"] input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),[data-testid="settings-main-scroller"] select,[data-testid="settings-main-scroller"] textarea,[data-testid="settings-main-scroller"] [role="combobox"]){border-radius:var(--ag-ns-ri);box-shadow:none;transition:border-color .14s ease,box-shadow .14s ease;}',
    '&:not([data-ag-ns-palette="host"]) :is([data-testid="settings-search-input"],[data-testid="settings-main-scroller"] input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),[data-testid="settings-main-scroller"] select,[data-testid="settings-main-scroller"] textarea,[data-testid="settings-main-scroller"] [role="combobox"]){background:var(--_k1,var(--muted));border:1px solid var(--_kb,var(--border));color:var(--foreground);}',
    '& [data-testid="settings-search-input"]::placeholder{color:var(--placeholder,var(--muted-foreground));}',
    '& :is([data-testid="settings-search-input"],[data-testid="settings-main-scroller"] input:not([type="checkbox"]):not([type="radio"]):not([type="range"]),[data-testid="settings-main-scroller"] select,[data-testid="settings-main-scroller"] textarea,[data-testid="settings-main-scroller"] [role="combobox"]):is(:focus,:focus-within){border-color:var(--ag-ns-fbd);box-shadow:0 0 0 2px var(--ag-ns-fring);outline:0;}',
    '& [data-testid="settings-search-results"]{border-radius:var(--ag-ns-rc);}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="settings-search-results"]{background:var(--ag-cs-popover-bg,var(--card));border:1px solid var(--ag-cs-border-2,var(--border));box-shadow:var(--_cx,0 12px 28px rgba(0,0,0,.32));color:var(--foreground);}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="settings-search-empty"]{color:var(--muted-foreground);}',
    '/* 2. Right Review Changes Panel */',
    '& [data-testid="vcs-commit-message"]{border-radius:var(--ag-ns-ri);box-shadow:none;transition:border-color .14s ease,box-shadow .14s ease;}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="vcs-commit-message"]{background:var(--_k1,var(--muted));border:1px solid var(--_kb,var(--border));color:var(--foreground);}',
    '& [data-testid="vcs-commit-message"]::placeholder{color:var(--placeholder,var(--muted-foreground));}',
    '& [data-testid="vcs-commit-message"]:focus{border-color:var(--ag-ns-fbd);box-shadow:0 0 0 2px var(--ag-ns-fring);outline:0;}',
    '& :is([data-testid="vcs-commit-submit"],[data-testid="vcs-primary-action"]){border-radius:var(--ag-ns-ri);background:var(--ag-ns-cta-bg);color:var(--ag-ns-cta-fg);border:1px solid transparent;font-weight:600;box-shadow:none;transition:filter .14s ease,opacity .14s ease;}',
    '& :is([data-testid="vcs-commit-submit"],[data-testid="vcs-primary-action"]):hover:not(:disabled){filter:brightness(1.06);}',
    '& :is([data-testid="vcs-commit-submit"],[data-testid="vcs-primary-action"]):disabled{opacity:.42;}',
    '& :is([data-testid="diff-view-mode-trigger"],[data-testid="vcs-stage-all"],[data-testid="vcs-discard-all"],[data-testid="vcs-secondary-action"]){border-radius:var(--ag-ns-rs);background:transparent;border:1px solid var(--_kb,var(--border));transition:background-color .14s ease,border-color .14s ease,color .14s ease;}',
    '&:not([data-ag-ns-palette="host"]) :is([data-testid="diff-view-mode-trigger"],[data-testid="vcs-stage-all"],[data-testid="vcs-discard-all"],[data-testid="vcs-secondary-action"]){color:var(--secondary-foreground,var(--foreground));}',
    '& :is([data-testid="diff-view-mode-trigger"],[data-testid="vcs-stage-all"],[data-testid="vcs-discard-all"],[data-testid="vcs-secondary-action"]):is(:hover,[aria-expanded="true"]){background:var(--ag-cs-hover-wash,var(--secondary));border-color:var(--ag-cs-border-2,var(--border));color:var(--foreground);}',
    '& [data-testid="diff-view-mode-option"]{border-radius:var(--ag-ns-rs);color:var(--foreground);}',
    '& [data-testid="diff-view-mode-option"]:is(:hover,[data-highlighted],[aria-selected="true"]){background:var(--ag-cs-hover-wash,var(--secondary));}',
    '& [data-testid="diff-gutter-strip"]{background:transparent;border-right:1px solid var(--_kb,var(--border));color:var(--muted-foreground);}',
    '& :is([data-testid="file-diff-accordion-toggle"],[data-testid^="file-tree-row"]){border-radius:var(--ag-ns-rs);background:transparent;border:1px solid transparent;transition:background-color .12s ease;}',
    '&:not([data-ag-ns-palette="host"]) :is([data-testid="file-diff-accordion-toggle"],[data-testid^="file-tree-row"]){color:var(--foreground);}',
    '& :is([data-testid="file-diff-accordion-toggle"],[data-testid^="file-tree-row"]):hover{background:var(--ag-cs-hover-wash,var(--secondary));}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="file-tree-vcs-dot"]{box-shadow:0 0 0 1.5px var(--ag-cs-sidebar,var(--background));}',
    '/* 3. Conversation Permission Cards & Status Banners */',
    '& :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]){border-radius:var(--ag-ns-rc);box-shadow:none;}',
    '&:not([data-ag-ns-palette="host"]) :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]){background:var(--_k0,var(--card));border:1px solid var(--_kb,var(--border));color:var(--foreground);}',
    '& :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]) :is(pre,code,[data-testid*="command" i],[data-testid*="path" i]){border-radius:var(--ag-ns-rs);}',
    '&:not([data-ag-ns-palette="host"]) :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]) :is(pre,code,[data-testid*="command" i],[data-testid*="path" i]){background:var(--_k1,var(--muted));border:1px solid var(--_kb,var(--border));}',
    '& :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]) button{border-radius:var(--ag-ns-rs);transition:background-color .14s ease,border-color .14s ease,filter .14s ease;}',
    '& :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]) button:is([data-testid*="allow" i],[data-testid*="approve" i],[data-testid*="confirm" i],[data-testid*="accept" i],[data-testid*="proceed" i],[data-variant="primary"],.bg-primary){background:var(--ag-ns-cta-bg);color:var(--ag-ns-cta-fg);border:1px solid transparent;font-weight:600;}',
    '& :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]) button:is([data-testid*="allow" i],[data-testid*="approve" i],[data-testid*="confirm" i],[data-testid*="accept" i],[data-testid*="proceed" i],[data-variant="primary"],.bg-primary):hover:not(:disabled){filter:brightness(1.06);}',
    '& :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]) button:is([data-testid*="reject" i],[data-testid*="deny" i],[data-testid*="cancel" i],[data-testid*="decline" i],[data-variant="secondary"],[data-variant="outline"],[data-variant="ghost"]){background:transparent;border:1px solid var(--_kb,var(--border));color:var(--secondary-foreground,var(--foreground));}',
    '& :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]) button:is([data-testid*="reject" i],[data-testid*="deny" i],[data-testid*="cancel" i],[data-testid*="decline" i],[data-variant="secondary"],[data-variant="outline"],[data-variant="ghost"]):hover:not(:disabled){background:var(--ag-cs-hover-wash,var(--secondary));color:var(--foreground);}',
    '& :is(.agy-takeover-frame,[data-testid="interaction-takeover-card"]) :is([data-testid="inline-permission-card"],[data-testid="computer-confirmation-card"],[data-testid="computer-permissions-card"]){background:transparent !important;border:0 !important;box-shadow:none !important;border-radius:var(--ag-ns-ri) !important;padding:0 !important;}',
    '& [data-testid="input-box-notification-card"]{border-radius:var(--ag-ns-ri);box-shadow:none;}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="input-box-notification-card"]{background:var(--_k0,var(--card));border:1px solid var(--_kb,var(--border));color:var(--foreground);}',
    '& [data-testid="workspace-trust-modal"]{border-radius:var(--ag-ns-rc);}',
    '&:not([data-ag-ns-palette="host"]) [data-testid="workspace-trust-modal"]{background:var(--ag-cs-popover-bg,var(--card));border:1px solid var(--ag-cs-border-2,var(--border));box-shadow:var(--_cx,0 18px 44px rgba(0,0,0,.35));color:var(--foreground);}',
    '& :is([data-testid^="workspace-trust-banner"],[data-testid="fork-banner-deleted-parent"],[data-testid="archived-chat-banner"]){border-radius:var(--ag-ns-ri);box-shadow:none;}',
    '&:not([data-ag-ns-palette="host"]) :is([data-testid^="workspace-trust-banner"],[data-testid="fork-banner-deleted-parent"],[data-testid="archived-chat-banner"]){background:var(--ag-cs-pill-bg,var(--muted));border:1px solid var(--_kb,var(--border));color:var(--secondary-foreground,var(--muted-foreground));}',
    '}',
  ].join('\n');

  G.__agPrismNativeSkinCss = NATIVE_SKIN_CSS;
  G.__agPrismNativeSkinStyleId = STYLE_ID;
  if (typeof window !== 'undefined' && window && window !== G) {
    window.__agPrismNativeSkinCss = NATIVE_SKIN_CSS;
    window.__agPrismNativeSkinStyleId = STYLE_ID;
  }
  if (typeof module === 'object' && module.exports) module.exports = { STYLE_ID, NATIVE_SKIN_CSS };
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
