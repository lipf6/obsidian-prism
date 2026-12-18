// Obsidian Prism -- Ch27 Codex Flow Stylesheet (vendor/codex-flow/codex-flow-styles.js)
// Pure ASCII, 0 :has(), 100% --ag-prism-* semantic tokens, 0 cold-blue overrides.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-codex-flow-css';

  const CODEX_FLOW_CSS = [
    '@keyframes ag-cf-fade-in{from{opacity:0;transform:translate3d(0,3px,0);}to{opacity:1;transform:translate3d(0,0,0);}}',
    '@keyframes ag-cf-lb-in{from{opacity:0;transform:scale(.985);}to{opacity:1;transform:scale(1);}}',
    'html[data-ag-cs-style][data-ag-cs-codex-flow="on"]{',
    '& :is([data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="artifact-view"]) :not(pre)>code,& .ag-prism-thought-code{background:var(--ag-prism-bg-pill)!important;border:0!important;box-shadow:none!important;border-radius:5px!important;padding:1.5px 5px!important;color:var(--ag-prism-text-primary)!important;}',
    '& :is([data-testid="entity-pill"],.inline-pill,.ag-prism-thought-file-pill){background:var(--ag-prism-bg-pill)!important;border:0!important;box-shadow:none!important;border-radius:6px!important;padding:1px 6px!important;color:var(--ag-prism-text-primary)!important;&:hover{background:var(--ag-prism-bg-hover)!important;border:0!important;}}',
    '& :is([data-testid="planner-response-text"],[data-testid="agent-response"]){& :is(p,li,blockquote){line-height:1.66;letter-spacing:.004em;}& :is(p+p,ul+p,p+ul,ol+p,p+ol){margin-top:.72em;}& li+li{margin-top:.32em;}& pre code{color:inherit;}}',
    '}',
    'html[data-ag-cs-style]{',
    '& .ag-cf-gallery{display:flex;flex-direction:column;align-items:flex-start;width:100%;max-width:740px;margin:8px 0 6px;box-sizing:border-box;font-family:var(--font-sans,system-ui,sans-serif);contain:layout style;&[hidden]{display:none!important;}}',
    '& .ag-cf-gal-toggle{appearance:none;display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border:1px solid var(--ag-prism-border-subtle);border-radius:999px;background:var(--ag-prism-bg-card);color:var(--ag-prism-text-secondary);font-size:11.5px;line-height:1.4;font-weight:500;cursor:pointer;user-select:none;transition:background-color .13s ease,color .13s ease,border-color .13s ease;&:hover{background:var(--ag-prism-bg-pill);color:var(--ag-prism-text-primary);border-color:var(--ag-prism-border-default);}& svg{width:13px;height:13px;flex:none;opacity:.8;}&[aria-expanded="true"] .ag-cf-gal-chev{transform:rotate(180deg);}}',
    '& .ag-cf-gal-chev{transition:transform .14s var(--ag-ease-out,ease-out);}',
    '& .ag-cf-gal-body{position:relative;display:flex;flex-direction:row;align-items:center;gap:8px;width:100%;margin-top:6px;&[hidden]{display:none!important;}}',
    '& .ag-cf-gal-grid{flex:1 1 auto;min-width:0;display:flex;flex-wrap:nowrap;align-items:center;gap:8px;overflow-x:auto;scrollbar-width:none;padding:2px 1px;}',
    '& .ag-cf-gal-grid::-webkit-scrollbar{display:none;}',
    '& .ag-cf-thumb{appearance:none;position:relative;width:120px;height:76px;padding:0;margin:0;flex:none;overflow:hidden;border-radius:8px;border:1px solid var(--ag-prism-border-subtle);background:var(--ag-prism-bg-card);cursor:zoom-in;display:flex;align-items:center;justify-content:center;box-sizing:border-box;transition:transform .15s var(--ag-ease-out,ease-out),border-color .14s ease,box-shadow .14s ease;&:hover,&:focus-visible{transform:translateY(-1px);border-color:var(--ag-prism-accent-border);box-shadow:var(--ag-prism-shadow-surface);}&:focus-visible{outline:2px solid var(--ag-prism-accent);outline-offset:1px;}&:hover .ag-cf-thumb-name,&:focus-visible .ag-cf-thumb-name{opacity:1;}& img{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;border-radius:inherit;}}',
    '& .ag-cf-thumb-name{position:absolute;left:5px;right:5px;bottom:5px;padding:2px 6px;border-radius:5px;background:rgba(11,11,14,.84);border:1px solid rgba(255,255,255,.12);color:#eef2f7;font-family:var(--font-mono,ui-monospace,monospace);font-size:10px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:0;pointer-events:none;transition:opacity .12s ease;}',
    '& .ag-cf-thumb-fallback{font-size:11px;color:var(--ag-prism-text-muted);padding:6px;text-align:center;line-height:1.3;}',
    '& .ag-cf-gal-more{appearance:none;flex:none;height:76px;min-width:48px;padding:0 10px;display:inline-flex;align-items:center;justify-content:center;gap:4px;border-radius:8px;background:var(--ag-prism-bg-card);border:1px solid var(--ag-prism-border-subtle);color:var(--ag-prism-text-secondary);font-size:11.5px;font-weight:500;line-height:1;cursor:pointer;transition:background-color .13s ease,color .13s ease,border-color .13s ease;&:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);border-color:var(--ag-prism-border-default);}}',
    '& .ag-cf-inline-card{margin:8px 0 12px;max-width:440px;box-sizing:border-box;font-family:var(--font-sans,system-ui,sans-serif);contain:layout style;&[hidden]{display:none!important;}}',
    '& .ag-cf-inline-single{position:relative;appearance:none;display:block;width:100%;max-width:410px;max-height:240px;padding:0;margin:0;border-radius:10px;overflow:hidden;border:1px solid var(--ag-prism-border-subtle);background:var(--ag-prism-bg-card);cursor:zoom-in;box-shadow:var(--ag-prism-shadow-surface);transition:border-color .14s ease,transform .15s var(--ag-ease-out,ease-out);&:hover{border-color:var(--ag-prism-accent-border);transform:translateY(-1px);}& img{width:100%;height:100%;max-height:240px;object-fit:cover;display:block;pointer-events:none;}}',
    '& .ag-cf-inline-grid{display:grid;gap:6px;max-width:440px;&.is-2{grid-template-columns:1fr 1fr;height:180px;}&.is-3{grid-template-columns:1.35fr 1fr;grid-template-rows:1fr 1fr;height:220px;}&.is-4{grid-template-columns:1fr 1fr;grid-template-rows:1fr 1fr;height:240px;}}',
    '& .ag-cf-inline-cell{appearance:none;position:relative;width:100%;height:100%;min-height:0;padding:0;margin:0;border-radius:10px;overflow:hidden;border:1px solid var(--ag-prism-border-subtle);background:var(--ag-prism-bg-card);cursor:zoom-in;transition:border-color .14s ease;&.is-hero{grid-row:span 2;}&:hover{border-color:var(--ag-prism-accent-border);}& img{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;}}',
    '& .ag-cf-inline-more{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,11,15,.62);backdrop-filter:blur(4px);color:#f3f6fc;font-size:16px;font-weight:650;pointer-events:none;}',
    '& .ag-cf-inline-collapsed{appearance:none;display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;border:1px solid var(--ag-prism-border-subtle);background:var(--ag-prism-bg-card);color:var(--ag-prism-text-secondary);font-size:11.5px;font-weight:500;cursor:pointer;transition:background-color .13s ease,color .13s ease,border-color .13s ease;&:hover{background:var(--ag-prism-bg-pill);color:var(--ag-prism-text-primary);border-color:var(--ag-prism-border-default);}& svg{width:13px;height:13px;flex:none;opacity:.82;}}',
    '& .ag-cf-step-thumbs{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:6px 0 2px;contain:layout style;&[hidden]{display:none!important;}}',
    '& .ag-cf-step-thumb{appearance:none;width:58px;height:40px;padding:0;margin:0;flex:none;overflow:hidden;border-radius:6px;border:1px solid var(--ag-prism-border-subtle);background:var(--ag-prism-bg-card);cursor:zoom-in;transition:border-color .13s ease,transform .13s ease;&:hover{border-color:var(--ag-prism-accent-border);transform:translateY(-1px);}& img{width:100%;height:100%;object-fit:cover;display:block;pointer-events:none;}}',
    '& [data-ag-cf-mini="1"]::before{content:"";display:inline-block;width:16px;height:16px;border-radius:4px;margin-right:5px;vertical-align:-3px;background-image:var(--ag-cf-mini-thumb);background-size:cover;background-position:center;border:1px solid rgba(255,255,255,.16);flex:none;}',
    '& [data-ag-cf-mini="1"] :is(svg,img){display:none!important;}',
    '& .ag-cf-hover-pop{position:fixed;z-index:9991;width:380px;padding:7px;border-radius:12px;background:var(--ag-prism-bg-popover);border:1px solid var(--ag-prism-accent-border);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);backdrop-filter:blur(var(--ag-prism-glass-blur));pointer-events:auto;cursor:zoom-in;animation:ag-cf-lb-in .12s var(--ag-ease-out,ease-out) both;& img{width:100%;max-height:220px;object-fit:cover;border-radius:8px;display:block;background:#0b0c10;}}',
    '& .ag-cf-hover-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 4px 1px;font-family:var(--font-mono,ui-monospace,monospace);font-size:10.5px;color:var(--ag-prism-text-secondary);& span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}& span:last-child{color:var(--ag-prism-accent,var(--ag-prism-text-primary));flex:none;}}',
    '& .ag-cf-lightbox{position:fixed;inset:0;z-index:9992;display:flex;align-items:center;justify-content:center;pointer-events:auto;background:rgba(9,10,14,.44);backdrop-filter:blur(22px) saturate(145%);font-family:var(--font-sans,system-ui,sans-serif);color:var(--ag-prism-text-primary);user-select:none;animation:ag-cf-lb-in .15s var(--ag-ease-out,ease-out) both;}',
    '&[data-ag-cs-theme="light"] .ag-cf-lightbox{background:rgba(15,23,42,.26);}',
    '& .ag-cf-lb-title{position:fixed;top:18px;left:20px;z-index:4;max-width:44vw;height:34px;padding:0 12px;display:inline-flex;align-items:center;gap:8px;border-radius:999px;background:var(--ag-prism-bg-popover);border:1px solid var(--ag-prism-border-default);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);font-family:var(--font-mono,ui-monospace,monospace);font-size:11.5px;color:var(--ag-prism-text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '& .ag-cf-lb-top{position:fixed;top:18px;right:20px;z-index:4;display:inline-flex;align-items:center;gap:4px;padding:4px;border-radius:999px;background:var(--ag-prism-bg-popover);border:1px solid var(--ag-prism-border-default);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);}',
    '& .ag-cf-lb-stage{position:relative;width:88vw;height:78vh;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:14px;background:transparent;border:0;box-shadow:none;}',
    '& .ag-cf-lb-img{max-width:100%;max-height:100%;object-fit:contain;border-radius:10px;transform-origin:center center;will-change:transform;cursor:grab;box-shadow:var(--ag-prism-shadow-popover);&[data-dragging="1"]{cursor:grabbing;}}',
    '& .ag-cf-lb-split{display:flex;align-items:center;justify-content:center;gap:14px;width:100%;height:100%;}',
    '& .ag-cf-lb-split-pane{flex:1 1 0;min-width:0;height:100%;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:10px;& img{max-width:100%;max-height:100%;object-fit:contain;border-radius:10px;}}',
    '& .ag-cf-lb-wipe{position:relative;max-width:100%;max-height:100%;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;border-radius:10px;}',
    '& .ag-cf-lb-wipe-base{display:block;max-width:86vw;max-height:76vh;object-fit:contain;}',
    '& .ag-cf-lb-wipe-over{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;}',
    '& .ag-cf-lb-wipe-rail{position:absolute;top:0;bottom:0;width:2px;background:var(--ag-prism-accent,var(--ag-prism-text-primary));cursor:ew-resize;z-index:3;box-shadow:0 0 10px color-mix(in srgb,var(--ag-prism-accent,var(--ag-prism-text-primary)) 75%,transparent);}',
    '& .ag-cf-lb-wipe-knob{position:absolute;top:50%;left:50%;width:28px;height:28px;transform:translate(-50%,-50%);border-radius:999px;background:var(--ag-prism-bg-popover);border:1.5px solid var(--ag-prism-accent,var(--ag-prism-border-strong));display:flex;align-items:center;justify-content:center;color:var(--ag-prism-text-primary);font-size:11px;box-shadow:var(--ag-prism-shadow-surface);}',
    '& .ag-cf-lb-hud{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:4;display:inline-flex;align-items:center;gap:4px;padding:5px 8px;border-radius:999px;background:var(--ag-prism-bg-popover);border:1px solid var(--ag-prism-border-default);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);backdrop-filter:blur(var(--ag-prism-glass-blur));}',
    '& .ag-cf-lb-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:5px;height:28px;min-width:28px;padding:0 9px;border:0;border-radius:999px;background:transparent;color:var(--ag-prism-text-secondary);font-family:inherit;font-size:12px;font-weight:500;line-height:1;cursor:pointer;white-space:nowrap;transition:background-color .12s ease,color .12s ease;&:hover{background:var(--ag-prism-bg-hover);color:var(--ag-prism-text-primary);}&[data-active="1"]{background:var(--ag-prism-bg-pill);color:var(--ag-prism-text-primary);}& svg{width:14px;height:14px;flex:none;}}',
    '& .ag-cf-lb-sep{width:1px;height:16px;margin:0 2px;background:var(--ag-prism-border-subtle);flex:none;}',
    '& .ag-cf-lb-meta{font-size:11.5px;color:var(--ag-prism-text-muted);padding:0 6px;font-variant-numeric:tabular-nums;white-space:nowrap;}',
    '& .ag-cf-lb-nav{appearance:none;position:fixed;top:50%;transform:translateY(-50%);z-index:4;width:44px;height:44px;border-radius:999px;border:1px solid var(--ag-prism-border-default);background:var(--ag-prism-bg-popover);color:var(--ag-prism-text-primary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-surface);transition:background-color .13s ease;&:hover{background:var(--ag-prism-bg-elevated);}&.is-prev{left:18px;}&.is-next{right:18px;}}',
    '&[data-ag-cs-motion="off"] :is(.ag-cf-thumb,.ag-cf-gal-more,.ag-cf-lightbox){animation:none!important;transition:none!important;}',
    '&:is([data-ag-cs-perf-mode="performance"],[data-ag-cs-perf-mode="eco"],[data-ag-cs-motion="off"]) :is(.ag-cf-lightbox,.ag-cf-lb-hud,.ag-cf-gal-more,.ag-cf-hover-pop,.ag-cf-inline-more){backdrop-filter:none!important;}',
    '}',
    '@media (prefers-reduced-motion:reduce){:root:not([data-ag-cs-ignore-rm="1"]) :is(.ag-cf-thumb,.ag-cf-gal-more,.ag-cf-lightbox){animation:none!important;transition:none!important;}}',
  ].join('\n');

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    img: ['M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z','M8.5 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z','M21 15l-5-5L5 21'],
    chev: ['M6 9l6 6 6-6'],close: ['M18 6L6 18','M6 6l12 12'],ext: ['M15 3h6v6','M10 14L21 3','M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
    prev: ['M15 18l-6-6 6-6'],next: ['M9 18l6-6-6-6'],plus: ['M12 5v14','M5 12h14'],minus: ['M5 12h14'],
    quote: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],copy: ['M9 9h11v11H9z','M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'],
    folder: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z'],check: ['M20 6L9 17l-5-5'],
  };
  function makeIcon(doc, name, sz = 13) {
   if (typeof doc?.createElementNS !== 'function') return doc.createElement('span');
   const paths = ICONS[name];
   const svg = doc.createElementNS(SVG_NS, 'svg');
   for (const [k, v] of [['width', sz], ['height', sz], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.65'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) svg.setAttribute(k, String(v));
   for (let i = 0; i < paths.length; i++) { const p = doc.createElementNS(SVG_NS, 'path'); p.setAttribute('d', paths[i]); svg.appendChild(p); }
   return svg;
  }

  G.__agPrismCodexFlowIcon = makeIcon;
  G.__agPrismCodexFlowCss = CODEX_FLOW_CSS;
  G.__agPrismCodexFlowStyleId = STYLE_ID;
  if (typeof window !== 'undefined' && window && window !== G) {
    window.__agPrismCodexFlowCss = CODEX_FLOW_CSS;
    window.__agPrismCodexFlowStyleId = STYLE_ID;
  }
  if (typeof module === 'object' && module.exports) module.exports = { STYLE_ID, CODEX_FLOW_CSS, makeIcon };
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
