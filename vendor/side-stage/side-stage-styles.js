// Obsidian Prism -- Ch28 Side Stage Frameless Capture & CleanShot X Spotlight Styles (vendor/side-stage/side-stage-styles.js)
// Pure ASCII, 0 :has(), 100% --ag-prism-* tokens, NEVER paints [data-side-panel-body] (preserves Browser Hole).
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-side-stage-css';

  const SIDE_STAGE_CSS = [
    '@keyframes ag-ss-fade{from{opacity:0;}to{opacity:1;}}',
    '@keyframes ag-ss-hud-in{from{opacity:0;transform:translate3d(-50%,-6px,0) scale(.97);}to{opacity:1;transform:translate3d(-50%,0,0) scale(1);}}',
    '@keyframes ag-ss-ed-in{from{opacity:0;transform:translate3d(0,6px,0) scale(.96);}to{opacity:1;transform:translate3d(0,0,0) scale(1);}}',
    'html[data-ag-cs-style]{',
    '& .ag-ss-icon-btn{',
    'appearance:none;display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;padding:0;margin:0 2px;',
    'border:0;border-radius:6px;background:transparent;color:var(--ag-prism-text-secondary);opacity:.72;cursor:pointer;flex:none;',
    'transition:background-color .11s cubic-bezier(.16,1,.3,1),color .11s cubic-bezier(.16,1,.3,1),opacity .11s cubic-bezier(.16,1,.3,1),transform .08s cubic-bezier(.4,0,1,1);',
    '&:hover,&[aria-pressed="true"]{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);opacity:1;}',
    '&:active{transform:scale(.95);}',
    '&:focus-visible{outline:1.5px solid var(--ag-prism-accent-border);outline-offset:1px;}',
    '& svg{width:15px;height:15px;flex:none;}}',
    '& .ag-ss-cap-layer{',
    'position:fixed;inset:0;z-index:9996;pointer-events:auto;cursor:crosshair;background:rgba(0,0,0,.12);user-select:none;',
    'transition:background-color .16s cubic-bezier(.16,1,.3,1);animation:ag-ss-fade .16s cubic-bezier(.16,1,.3,1) both;',
    '&.has-spotlight{background:transparent;}}',
    '& .ag-ss-cap-hud{',
    'position:fixed;top:14px;left:50%;transform:translate3d(-50%,0,0);z-index:9998;display:flex;align-items:center;gap:10px;',
    'padding:7px 12px;border-radius:12px;background:var(--ag-prism-bg-popover);',
    'backdrop-filter:blur(var(--ag-prism-glass-blur));border:1px solid var(--ag-prism-border-default);',
    'box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);',
    'color:var(--ag-prism-text-primary);font:500 12px/1.3 var(--font-sans,system-ui,sans-serif);cursor:default;',
    'will-change:opacity,transform;animation:ag-ss-hud-in .18s cubic-bezier(.16,1,.3,1) both;}',
    '& .ag-ss-cap-count{font:500 11px/1 var(--ag-cs-mono-stack,ui-monospace,monospace);color:var(--ag-prism-text-muted);font-variant-numeric:tabular-nums;}',
    '& .ag-ss-cap-btn{',
    'appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:26px;padding:0 10px;border-radius:8px;',
    'border:1px solid var(--ag-prism-border-subtle);background:var(--ag-prism-bg-pill);color:var(--ag-prism-text-secondary);',
    'font:500 11.5px/1 var(--font-sans,system-ui,sans-serif);cursor:pointer;white-space:nowrap;',
    'transition:background-color .11s cubic-bezier(.16,1,.3,1),color .11s cubic-bezier(.16,1,.3,1),border-color .11s cubic-bezier(.16,1,.3,1),transform .08s cubic-bezier(.4,0,1,1);',
    '&:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);border-color:var(--ag-prism-border-default);}',
    '&:active{transform:scale(.96);}',
    '&.is-primary{border-color:var(--ag-prism-border-default);color:var(--ag-prism-text-primary);}}',
    '& .ag-ss-stage-frame{',
    'position:fixed;box-sizing:border-box;border:1.5px solid var(--ag-prism-border-strong);border-radius:10px;',
    'background:transparent;pointer-events:none;z-index:9996;box-shadow:0 0 0 9999px rgba(0,0,0,.46);}',
    '& .ag-ss-cap-box{',
    'position:fixed;box-sizing:border-box;border:1.5px solid var(--ag-prism-accent);border-radius:8px;',
    'background:transparent;pointer-events:none;z-index:9997;',
    'transition:border-color .16s cubic-bezier(.16,1,.3,1),box-shadow .16s cubic-bezier(.16,1,.3,1);',
    '&.is-spotlight{border-color:rgba(255,255,255,.92);box-shadow:0 0 0 9999px rgba(0,0,0,.36),0 0 0 1px rgba(0,0,0,.22);}}',
    '& .ag-ss-cap-echo{',
    'position:fixed;box-sizing:border-box;border:1.5px dashed var(--ag-prism-text-secondary);border-radius:8px;',
    'background:var(--ag-prism-bg-hover);pointer-events:none;z-index:9997;opacity:0;',
    'transition:opacity .12s ease;&.is-visible{opacity:1;}}',
    '& .ag-ss-cap-pin{',
    'appearance:none;position:fixed;width:24px;height:24px;padding:0;border-radius:999px;z-index:9998;',
    'background:var(--ag-prism-text-primary);border:2px solid var(--ag-prism-bg-popover);color:var(--ag-prism-bg-popover);',
    'font:700 12px/1 var(--font-sans,system-ui,sans-serif);display:inline-flex;align-items:center;justify-content:center;',
    'box-shadow:0 3px 10px rgba(0,0,0,.45);cursor:pointer;pointer-events:auto;',
    'transition:transform .1s ease;&:hover{transform:scale(1.1);}}',
    '& .ag-ss-cap-badge{',
    'position:absolute;top:-11px;left:-11px;min-width:22px;height:22px;padding:0 5px;border-radius:999px;',
    'background:var(--ag-prism-bg-popover);border:1.5px solid var(--ag-prism-accent);color:var(--ag-prism-text-primary);',
    'font:600 12px/20px var(--font-sans,system-ui,sans-serif);text-align:center;box-shadow:var(--ag-prism-shadow-surface);}',
    '& .ag-ss-cap-editor{',
    'position:fixed;z-index:9999;width:276px;padding:10px;border-radius:14px;background:var(--ag-prism-bg-popover);',
    'backdrop-filter:blur(var(--ag-prism-glass-blur));border:1px solid var(--ag-prism-border-default);',
    'box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);',
    'display:flex;flex-direction:column;gap:8px;cursor:default;',
    'will-change:opacity,transform;animation:ag-ss-ed-in .18s cubic-bezier(.16,1,.3,1) both;}',
    '& .ag-ss-cap-ta{',
    'width:100%;min-height:60px;box-sizing:border-box;padding:7px 9px;border-radius:8px;',
    'border:1px solid var(--ag-prism-border-default);background:var(--ag-prism-bg-card);',
    'color:var(--ag-prism-text-primary);font:400 12.5px/1.4 var(--font-sans,system-ui,sans-serif);resize:vertical;outline:0;',
    '&:focus{border-color:var(--ag-prism-border-strong);}}',
    '& .ag-ss-cap-row{display:flex;align-items:center;justify-content:flex-end;gap:6px;}',
    '& .ag-ss-native-tab{',
    'appearance:none;display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 10px;margin:0 4px 0 0;',
    'border-radius:8px;border:1px solid transparent;background:transparent;color:var(--ag-prism-text-secondary);',
    'font:500 12px/1 var(--font-sans,system-ui,sans-serif);white-space:nowrap;cursor:pointer;flex:none;-webkit-app-region:no-drag;app-region:no-drag;',
    'transition:background-color .12s ease,color .12s ease,border-color .12s ease;',
    '&:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);}',
    '& svg{width:13px;height:13px;flex:none;opacity:.85;}}',
    '& [data-side-panel-strip="true"],& .agy-aux-tab{position:relative;z-index:45;-webkit-app-region:no-drag;app-region:no-drag;}',
    '& [data-testid="side-panel-tab-strip-scroller"],& .agy-aux-tab .agy-hover-actions,& .agy-aux-tab .agy-hover-actions button,& [data-ag-vtabs-tab="1"]{-webkit-app-region:no-drag;app-region:no-drag;}',
    '& [data-testid="side-panel-drag-spacer"]{-webkit-app-region:drag;app-region:drag;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"] [data-testid="aux-pane-split"]>div:first-child{display:flex !important;visibility:visible !important;opacity:1 !important;pointer-events:auto !important;position:relative !important;flex:1 1 100% !important;width:100% !important;min-width:0 !important;max-width:none !important;height:100% !important;padding-top:46px !important;box-sizing:border-box !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"] [data-testid="aux-pane-split"]>[data-split-sash]{display:none !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"] [data-testid="aux-pane-split"]>div:last-child{position:absolute !important;top:0 !important;left:0 !important;right:0 !important;bottom:auto !important;width:100% !important;max-width:none !important;height:46px !important;min-height:46px !important;z-index:45 !important;border-left:0 !important;overflow:visible !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"] [data-side-panel-focus-scope="true"]{height:auto !important;min-height:0 !important;flex:0 0 auto !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"]:not([data-ag-prism-browser-hole="1"]) [data-side-panel-body]{display:none !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"][data-ag-prism-browser-hole="1"] [data-side-panel-body]{visibility:hidden !important;pointer-events:none !important;height:0 !important;min-height:0 !important;max-height:0 !important;overflow:hidden !important;flex:0 0 0 !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"] [data-testid="aux-pane-floating-composer"]{display:none !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"] [data-ag-prism-aux-portal="1"]{display:none !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"] [data-side-panel-strip] :is([role="tab"],[data-tab-id],.agy-aux-tab,[data-ag-vtabs-tab="1"]):not([data-ag-ss-main-tab-btn="1"]){opacity:.72 !important;background:transparent !important;border-color:transparent !important;box-shadow:none !important;}',
    '& .agy-sheet[data-side-panel-maximized="true"][data-ag-prism-main-tab="1"] [data-ag-ss-main-tab-btn="1"]{background:var(--ag-prism-bg-card) !important;color:var(--ag-prism-text-primary) !important;border-color:var(--ag-prism-border-default) !important;}',
    '&[data-ag-cs-motion="off"] :is(.ag-ss-icon-btn,.ag-ss-native-tab,.ag-ss-cap-layer,.ag-ss-cap-hud,.ag-ss-cap-editor,.ag-ss-cap-btn,.ag-ss-cap-box){animation:none !important;transition:none !important;}',
    '&:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-perf-mode="eco"],[data-ag-cs-motion="off"]) :is(.ag-ss-cap-hud,.ag-ss-cap-editor){backdrop-filter:none !important;}',
    '}',
    '@media (prefers-reduced-motion:reduce){html[data-ag-cs-style] :is(.ag-ss-icon-btn,.ag-ss-cap-layer,.ag-ss-cap-hud,.ag-ss-cap-editor,.ag-ss-cap-btn,.ag-ss-cap-box){animation:none !important;transition:none !important;}}',
  ].join('\n');

  const ICONS = {
    target: ['M12 2v4', 'M12 18v4', 'M2 12h4', 'M18 12h4', 'M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0'],
    chat: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  };

  G.__agPrismSideStageCss = SIDE_STAGE_CSS;
  G.__agPrismSideStageStyleId = STYLE_ID;
  G.__agPrismSideStageIcons = ICONS;
  if (typeof window !== 'undefined' && window && window !== G) {
    window.__agPrismSideStageCss = SIDE_STAGE_CSS;
    window.__agPrismSideStageStyleId = STYLE_ID;
    window.__agPrismSideStageIcons = ICONS;
  }
  if (typeof module === 'object' && module.exports) module.exports = { STYLE_ID, SIDE_STAGE_CSS, ICONS };
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
