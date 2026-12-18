// Obsidian Prism -- Ch16 Gemini Web 16px Context Menu & Turn Bar Styles (vendor/context-menu/context-menu-styles.js)
// Pure ASCII, 0 :has(), 0 cold-blue overrides, 0 blue-box primary highlight, 100% --ag-prism-* tokens.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-ctx-menu-css';

  const CONTEXT_MENU_CSS = [
    '@keyframes ag-cm-pop{from{opacity:0;transform:scale3d(.965,.965,1) translate3d(0,3px,0);}to{opacity:1;transform:scale3d(1,1,1) translate3d(0,0,0);}}',
    '@keyframes ag-cm-pop-up{from{opacity:0;transform:scale3d(.965,.965,1) translate3d(0,5px,0);}to{opacity:1;transform:scale3d(1,1,1) translate3d(0,0,0);}}',
    '@keyframes ag-cm-sub-in{from{opacity:0;transform:scale3d(.97,.97,1) translate3d(-4px,0,0);}to{opacity:1;transform:scale3d(1,1,1) translate3d(0,0,0);}}',
    '@keyframes ag-cm-out{from{opacity:1;transform:scale3d(1,1,1);}to{opacity:0;transform:scale3d(.97,.97,1);}}',
    'html[data-ag-cs-style]{',
    '& :is(.ag-cs-ctx-menu,.ag-cs-ctx-submenu){',
    'position:fixed;z-index:9993;box-sizing:border-box;min-width:176px;max-width:248px;padding:5px !important;',
    'border-radius:12px !important;background:var(--ag-prism-bg-popover) !important;background-image:none !important;',
    'backdrop-filter:blur(var(--ag-prism-glass-blur)) saturate(140%) !important;',
    'border:1px solid var(--ag-prism-border-default) !important;',
    'box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover) !important;',
    'color:var(--ag-prism-text-primary) !important;font-family:var(--font-sans,system-ui,sans-serif) !important;',
    'font-size:13px !important;line-height:1.35 !important;user-select:none;outline:0;pointer-events:auto;',
    'display:flex;flex-direction:column;gap:2px;contain:layout style;will-change:opacity,transform;animation:ag-cm-pop .16s cubic-bezier(.16,1,.3,1) both;}',
    '& .ag-cs-ctx-menu[data-ag-ctx-dir="up"]{animation-name:ag-cm-pop-up;}',
    '& :is(.ag-cs-ctx-menu,.ag-cs-ctx-submenu)[data-closing="1"]{pointer-events:none;animation:ag-cm-out .11s cubic-bezier(.4,0,1,1) forwards;}',
    '& .ag-cs-ctx-submenu{z-index:9994;min-width:196px;max-width:260px;animation:ag-cm-sub-in .15s cubic-bezier(.16,1,.3,1) both;}',
    '& .ag-cs-ctx-submenu[data-closing="1"]{pointer-events:none;animation:ag-cm-out .1s cubic-bezier(.4,0,1,1) forwards;}',
    '& .ag-cs-ctx-rail{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:4px;padding:2px 2px 3px;}',
    '& .ag-cs-ctx-rail-btn{',
    'appearance:none;height:42px;min-width:0;padding:4px;gap:2px;border:0 !important;border-radius:8px !important;',
    'background:var(--ag-prism-bg-pill) !important;color:var(--ag-prism-text-secondary) !important;box-shadow:none !important;',
    'display:inline-flex;flex-direction:column;align-items:center;justify-content:center;font:450 10.5px/1.15 inherit;cursor:pointer;outline:0;',
    'transition:background-color .12s ease,color .12s ease,transform .1s ease;',
    '&:hover,&:focus-visible,&[data-active="1"]{background:var(--ag-prism-bg-hover) !important;color:var(--ag-prism-text-primary) !important;}',
    '&:active{transform:scale(.96);}& svg{width:14px;height:14px;flex:none;color:inherit;}}',
    '& .ag-cs-ctx-rail[data-count="1"] .ag-cs-ctx-rail-btn{flex-direction:row;height:28px;gap:6px;padding:0 9px;font:450 12.5px/1.3 inherit;}',
    '& .ag-cs-ctx-rail-lbl{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '& :is(.ag-cs-ctx-menu,.ag-cs-ctx-submenu)>[role="separator"]{',
    'height:1px !important;border:0 !important;margin:4px 6px !important;background:var(--ag-prism-border-subtle) !important;}',
    '& :is(.ag-cs-ctx-menu,.ag-cs-ctx-submenu)>.ag-cs-ctx-item{',
    'appearance:none;width:100%;height:28px !important;min-height:28px !important;padding:5px 9px !important;',
    'border:0 !important;border-radius:8px !important;background:transparent !important;box-shadow:none !important;',
    'color:var(--ag-prism-text-primary) !important;font:450 12.5px/1.3 inherit !important;text-align:left;',
    'display:flex !important;align-items:center !important;gap:8px !important;cursor:pointer;outline:0;',
    'transition:background-color .12s ease,color .12s ease;',
    '&:hover,&[data-active="1"],&:focus-visible{background:var(--ag-prism-bg-hover) !important;box-shadow:none !important;color:var(--ag-prism-text-primary) !important;}',
    '&[disabled]{opacity:.42;pointer-events:none;}',
    '& svg{width:14px;height:14px;flex:none;color:var(--ag-prism-text-muted);transition:color .12s ease;}',
    '&:hover svg,&[data-active="1"] svg{color:var(--ag-prism-text-primary) !important;}',
    '& .ag-cs-ctx-lbl{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '& .ag-cs-ctx-kbd{flex:none;border:0 !important;background:transparent !important;box-shadow:none !important;padding:0 !important;height:auto !important;font:400 11px/1 var(--ag-cs-mono-stack,ui-monospace,monospace) !important;color:var(--ag-prism-text-muted) !important;opacity:.7;}',
    '& .ag-cs-ctx-chev{flex:none;width:13px;height:13px;margin-left:auto;color:var(--ag-prism-text-muted);opacity:.65;}}',
    '& .ag-cs-ctx-quote{margin:2px 4px 4px;padding:6px 10px;border-radius:10px;background:var(--ag-prism-bg-pill);color:var(--ag-prism-text-secondary);font-size:11.5px;line-height:1.35;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
    '& .ag-cs-ctx-toast{',
    'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9995;max-width:min(420px,calc(100vw - 32px));',
    'padding:8px 14px;border-radius:12px !important;background:var(--ag-prism-bg-popover) !important;background-image:none !important;',
    'border:1px solid var(--ag-prism-border-default) !important;color:var(--ag-prism-text-primary) !important;',
    'box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover) !important;',
    'font:500 12.5px/1.35 var(--font-sans,system-ui,sans-serif);pointer-events:none;',
    '&[data-tone="warn"]{border-color:var(--ag-prism-status-warning) !important;}',
    '&[data-tone="ok"]{border-color:var(--ag-prism-status-success) !important;}}',
    '& .ag-cs-turn-diff-btn,& .ag-cs-turn-more-btn{',
    'appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:26px;min-width:26px;',
    'padding:0 7px;margin:0;border:0;border-radius:8px;background:transparent;color:var(--ag-prism-text-muted);',
    'font-family:var(--font-sans,system-ui,sans-serif);font-size:12px;font-weight:450;line-height:1;cursor:pointer;',
    'white-space:nowrap;transition:background-color .12s ease,color .12s ease;',
    '&:hover,&[aria-expanded="true"]{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);}',
    '&:focus-visible{outline:1.5px solid var(--ag-prism-accent-border);outline-offset:1px;}',
    '& svg{width:14px;height:14px;flex:none;}}',
    '& .ag-cs-turn-more-btn{width:26px;padding:0;}',
    '&[data-ag-cs-motion="off"] :is(.ag-cs-ctx-menu,.ag-cs-ctx-submenu,.ag-cs-ctx-toast){animation:none !important;transition:none !important;}',
    '&:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-perf-mode="eco"],[data-ag-cs-motion="off"]) :is(.ag-cs-ctx-menu,.ag-cs-ctx-submenu){backdrop-filter:none !important;}',
    '}',
    '@media (prefers-reduced-motion:reduce){:root:not([data-ag-cs-ignore-rm="1"]) :is(.ag-cs-ctx-menu,.ag-cs-ctx-submenu,.ag-cs-ctx-toast){animation:none !important;transition:none !important;}}',
  ].join('\n');

  const ICONS = {
    copy: ['M9 9h11v11H9z', 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
    link: ['M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7', 'M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7'],
    markdown: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5'],
    quote: ['M10 11H6a2 2 0 0 1-2-2V6h6v7a5 5 0 0 1-5 5', 'M20 11h-4a2 2 0 0 1-2-2V6h6v7a5 5 0 0 1-5 5'],
    sparkle: ['M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z'],
    'git-fork': ['M6 3v12', 'M18 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M6 21a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', 'M18 9a9 9 0 0 1-9 9'],
    plus: ['M12 5v14', 'M5 12h14'],
    clipboard: ['M9 2h6v4H9z', 'M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2'],
    maximize: ['M15 3h6v6', 'M9 21H3v-6', 'M21 3l-7 7', 'M3 21l7-7'],
    exitFullscreen: ['M8 3v3a2 2 0 0 1-2 2H3', 'M21 8h-3a2 2 0 0 1-2-2V3', 'M3 16h3a2 2 0 0 1 2 2v3', 'M16 21v-3a2 2 0 0 1 2-2h3'],
    widthToggle: ['M4 12h16', 'M8 8l-4 4 4 4', 'M16 8l4 4-4 4'],
    togglePreviewSource: ['M16 18l6-6-6-6', 'M8 6l-6 6 6 6'],
    refresh: ['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'],
    openExternal: ['M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6', 'M15 3h6v6', 'M10 14L21 3'],
    toc: ['M8 6h13', 'M8 12h13', 'M8 18h13', 'M3 6h.01', 'M3 12h.01', 'M3 18h.01'],
    exportMd: ['M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4', 'M7 10l5 5 5-5', 'M12 15V3'],
    save: ['M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z', 'M17 21v-8H7v8', 'M7 3v5h8'],
    plan: ['M9 11l3 3L22 4', 'M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11'],
    eye: ['M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
    chev: ['M9 18l6-6-6-6'],
    btw: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
    capture: ['M4 8V5a1 1 0 0 1 1-1h3', 'M16 4h3a1 1 0 0 1 1 1v3', 'M20 16v3a1 1 0 0 1-1 1h-3', 'M8 20H5a1 1 0 0 1-1-1v-3', 'M9 9h6v6H9z'],
    diff: ['M7 16V4m0 0L3 8m4-4l4 4', 'M17 8v12m0 0l4-4m-4 4l-4-4'],
    share: ['M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7', 'M16 6l-4-4-4 4', 'M12 2v13'],
    slash: ['M7 20l10-16'],
    trash: ['M3 6h18', 'M8 6V4h8v2', 'M6 6l1 14h10l1-14'],
    revealFolder: ['M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
    play: ['M6 4l13 8-13 8V4z'],
    globe: ['M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z', 'M2 12h20', 'M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z'],
    atSign: ['M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8', 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z'],
    relPath: ['M4 17l6-6-6-6', 'M12 19h8'],
    sidebarPanel: ['M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z', 'M14 4v16'],
    editorCode: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
    scissors: ['M6 6a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M6 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6z', 'M20 4L8.1 15.9', 'M14.5 14.5L20 20', 'M8.1 8.1L12 12'],
    selectAll: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  };

  const ICON_RULES = [
    [/cut/i, 'scissors'], [/selectall/i, 'selectAll'], [/paste/i, 'clipboard'], [/copy/i, 'copy'], [/fork/i, 'git-fork'], [/diff/i, 'diff'], [/quote/i, 'quote'], [/btw/i, 'btw'],
    [/capture/i, 'capture'], [/source/i, 'togglePreviewSource'], [/sidebar/i, 'sidebarPanel'], [/editor/i, 'editorCode'],
    [/reveal/i, 'revealFolder'], [/builtin|systembrowser/i, 'globe'],
    [/externalrun/i, 'play'], [/mention/i, 'atSign'], [/relpath/i, 'relPath'], [/external|openlink/i, 'openExternal'], [/toc/i, 'toc'],
    [/width/i, 'widthToggle'], [/exitfull/i, 'exitFullscreen'], [/export/i, 'exportMd'], [/markdown/i, 'markdown'],
    [/save/i, 'save'], [/share/i, 'share'], [/lightbox/i, 'eye'], [/link/i, 'link'], [/slash|compact|learn|grill/i, 'slash'],
    [/plan/i, 'plan'], [/delete|clear|close/i, 'trash'], [/fullscreen|maximize/i, 'maximize'], [/new/i, 'plus'],
  ];
  const inferIcon = (id, ex, map) => (ex && map?.[ex] ? ex : ICON_RULES.find(([r]) => r.test(id))?.[1] || 'sparkle');

  G.__agPrismContextMenuCss = CONTEXT_MENU_CSS;
  G.__agPrismContextMenuStyleId = STYLE_ID;
  G.__agPrismContextMenuIcons = ICONS;
  G.__agPrismContextMenuInferIcon = inferIcon;
  if (typeof window !== 'undefined' && window && window !== G) {
    window.__agPrismContextMenuCss = CONTEXT_MENU_CSS;
    window.__agPrismContextMenuStyleId = STYLE_ID;
    window.__agPrismContextMenuIcons = ICONS;
    window.__agPrismContextMenuInferIcon = inferIcon;
  }
  if (typeof module === 'object' && module.exports) module.exports = { STYLE_ID, CONTEXT_MENU_CSS, ICONS, inferIcon };
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
