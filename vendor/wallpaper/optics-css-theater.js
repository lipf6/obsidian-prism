// Obsidian Prism - Channel 7 v5 Four-Act Spatial Theater & Depth Sandwich CSS Module
// Strictly 100% pure ASCII, 0 pseudo-has, 0 content-visibility:auto, 0 steps(), balanced braces.

(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const THEATER_ACT_ATTR = 'data-ag-wp-act';
  const THEATER_DEPTH_ATTR = 'data-ag-wp-depth-sandwich';
  const THEATER_RIPPLE_ATTR = 'data-ag-wp-ripple';
  const THEATER_MOOD_ATTR = 'data-ag-wp-mood';

  const THEATER_HTML_ATTRS = Object.freeze([
    THEATER_ACT_ATTR,
    THEATER_DEPTH_ATTR,
    THEATER_RIPPLE_ATTR,
    THEATER_MOOD_ATTR,
  ]);

  const THEATER_ACTS = Object.freeze([
    'home-editorial',
    'focus-coding',
    'agentic-thinking',
    'agentic-hitl',
    'idle-curtain',
  ]);

  const THEATER_ELEMENT_IDS = Object.freeze({
    FG_CANVAS_ID: 'ag-prism-wp-fg-canvas',
    HOME_PLAQUE_ID: 'ag-prism-wp-plaque',
    HITL_RIM_ID: 'ag-prism-wp-hitl-rim',
    RIPPLE_RING_ID: 'ag-prism-wp-ripple-ring',
  });

  const WP_ON = 'html[data-ag-prism-wallpaper="on"]';
  const WP_1 = 'html[data-ag-wp-live]';
  const WP_2 = 'html[data-ag-wp-live][data-ag-wp-live]';

  const THEATER_CSS_LIST = [
    // Smooth GPU-composited transitions across Four-Act Spatial Theater (opacity/transform only, zero backdrop-filter toggling)
    `${WP_ON} #ag-prism-wallpaper-root .ag-prism-wp-webgl{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;user-select:none;opacity:var(--ag-prism-wp-media-opacity,1);transform:translate3d(0,0,0);transition:opacity .42s ease-out,transform .42s ease-out}`,

    // Acts 1..2 & Depth-Sandwich visibility (nested under single WP_1)
    `${WP_1}[data-ag-wp-act="home-editorial"] #ag-prism-wallpaper-root :is(.ag-prism-wp-media,.ag-prism-wp-webgl){opacity:var(--ag-prism-wp-media-opacity,1);transform:translate3d(0,0,0) scale(1)}`,
    `${WP_1}[data-ag-wp-act="focus-coding"] #ag-prism-wallpaper-root :is(.ag-prism-wp-media,.ag-prism-wp-webgl){opacity:var(--ag-prism-wp-focus-media-opacity,var(--ag-prism-wp-media-opacity,0.92))}`,
    `${WP_1}{` +
      `&[data-ag-wp-act="home-editorial"] #ag-prism-wallpaper-root .ag-prism-wp-dim{opacity:.35;transition:opacity .42s ease-out}` +
      `&[data-ag-wp-act="focus-coding"] #ag-prism-wallpaper-root .ag-prism-wp-dim{opacity:1;transition:opacity .35s ease-out}` +
      `&:is([data-ag-wp-act="home-editorial"],[data-ag-wp-act="idle-curtain"],[data-ag-prism-wp-scene="home"]:not([data-ag-wp-act])) #ag-prism-wp-plaque{opacity:1;visibility:visible;transform:translate3d(0,0,0)}` +
      `&[data-ag-wp-depth-sandwich="on"]:is([data-ag-wp-act="home-editorial"],[data-ag-wp-act="idle-curtain"]) #ag-prism-wp-fg-canvas{opacity:1;visibility:visible}` +
      `&[data-ag-wp-depth-sandwich="off"] #ag-prism-wp-fg-canvas{opacity:0!important;visibility:hidden!important}}`,
    `${WP_2}[data-ag-wp-act="focus-coding"] .agy-shell{opacity:1;transition:opacity .35s ease-out}`,

    // Depth-Sandwich Z-Index Choreography (Layers 0..3: stage, dim, plaque, fg-canvas)
    '#ag-prism-wp-plaque{position:fixed;left:var(--ag-prism-wp-plaque-left,272px);bottom:18px;z-index:2;pointer-events:auto;user-select:none;opacity:0;visibility:hidden;transform:translate3d(0,6px,0);transition:left .18s,opacity .36s ease-out,transform .36s ease-out,visibility .36s,background-color .24s}',
    '#ag-prism-wp-fg-canvas{position:fixed;inset:0;width:100%;height:100%;z-index:3;display:block;pointer-events:none!important;user-select:none;opacity:0;visibility:hidden;transform:translate3d(0,0,0);transition:opacity .42s ease-out,transform .32s ease-out,visibility .42s}',

    // Fullscreen ripple overlay permanently suppressed while wallpaper is active (0 ripple paint, 0 residue)
    '#ag-prism-wp-ripple-ring{display:none !important;visibility:hidden!important;opacity:0!important;animation:none!important}',

    // Browser-hole & peek strict hiding for all v5 theater overlays
    ':is(body[data-has-browser-hole="true"],body[data-has-drawer-browser-hole="true"],html[data-ag-prism-wallpaper-hole="1"]) :is(#ag-prism-wp-fg-canvas,#ag-prism-wp-plaque,#ag-prism-wp-ripple-ring),html[data-ag-prism-wp-peek="1"] :is(#ag-prism-wp-fg-canvas,#ag-prism-wp-plaque){display:none!important;visibility:hidden!important;opacity:0!important;animation:none!important}',

    // Explicit motion="off" static fallback (preserves clean opacity state without motion)
    'html[data-ag-cs-motion="off"] :is(#ag-prism-wallpaper-root .ag-prism-wp-webgl,#ag-prism-wp-fg-canvas,#ag-prism-wp-plaque){animation:none!important;transition-property:opacity!important;transition-duration:.12s!important;transform:none!important}',

    // Standard OS prefers-reduced-motion: reduce (disables all animations & transforms, preserves calm static opacity)
    '@media (prefers-reduced-motion:reduce){:is(#ag-prism-wallpaper-root :is(.ag-prism-wp-webgl,.ag-prism-wp-media,.ag-prism-wp-dim),#ag-prism-wp-fg-canvas,#ag-prism-wp-plaque){animation:none!important;transition-property:opacity!important;transition-duration:.12s!important;transform:none!important}}',
  ];

  const THEATER_CSS_RULES = THEATER_CSS_LIST.join('\n');

  const exported = {
    THEATER_ACT_ATTR,
    THEATER_DEPTH_ATTR,
    THEATER_RIPPLE_ATTR,
    THEATER_MOOD_ATTR,
    THEATER_HTML_ATTRS,
    THEATER_ACTS,
    THEATER_ELEMENT_IDS,
    THEATER_CSS_LIST,
    THEATER_CSS_RULES,
  };

  G.__agPrismWpOpticsCssTheater = exported;
  if (typeof window !== 'undefined') window.__agPrismWpOpticsCssTheater = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
