// Obsidian Prism - L2 Single-Row Fresnel Optical HUD Styles & Pure DOM SVG Icon Factory
// Strictly pure ASCII, zero relational pseudo-class selectors, zero oklch color-mix, single-layer glass, visible focus rings
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const HUD_ROOT_ID = 'ag-prism-wp-hud';
  const HUD_STYLE_ID = 'ag-prism-wp-hud-css';
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const NO_TR_ATTRS = [
    ['translate', 'no'],
    ['data-no-translate', 'true'],
    ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'],
    ['data-antigravity-zh-skip', '1'],
    ['data-ag-no-i18n', ''],
    ['data-agi18n-ignore', 'true'],
  ];

  // Single-layer Fresnel capsule (no Glass-on-Glass, zero 1px border cages, APCA |Lc| >= 68)
  const HUD_CSS = [
    '#ag-prism-wp-hud{position:fixed;right:20px;bottom:22px;z-index:2147483610;max-width:calc(100vw - 32px);border-radius:999px;background-color:rgba(15,17,24,0.82);backdrop-filter:blur(16px) saturate(135%);-webkit-backdrop-filter:blur(16px) saturate(135%);box-shadow:inset 0 1px 0 rgba(255,255,255,0.16),0 16px 38px -10px rgba(0,0,0,0.62);color:#f4f5f8;font-family:"Google Sans","Inter","Segoe UI Variable","PingFang SC","Noto Sans SC",system-ui,sans-serif;font-size:12px;line-height:1.45;user-select:none;box-sizing:border-box;overflow:visible;}',
    '#ag-prism-wp-hud *{box-sizing:border-box;}',
    '#ag-prism-wp-hud[data-adv-open="1"]{border-radius:16px;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud,html>body:is(.theme-light,.light-theme,.light) #ag-prism-wp-hud{background-color:rgba(250,248,243,0.86);color:#181613;box-shadow:inset 0 1px 0 rgba(255,255,255,0.92),0 14px 34px -10px rgba(24,22,19,0.20);}',
    'html[data-ag-prism-wallpaper-hole="1"] #ag-prism-wp-hud,body[data-has-browser-hole="true"] #ag-prism-wp-hud,body[data-has-drawer-browser-hole="true"] #ag-prism-wp-hud{display:none !important;}',
    '#ag-prism-wp-hud .hud-fresnel-pill{display:flex;align-items:center;gap:4px;padding:5px 7px;cursor:grab;touch-action:none;flex-wrap:wrap;}',
    '#ag-prism-wp-hud .hud-fresnel-pill:active{cursor:grabbing;}',
    '#ag-prism-wp-hud[data-collapsed="1"] .hud-fresnel-pill{display:none;}',
    '#ag-prism-wp-hud .ag-wp-hud-mini{display:none;align-items:center;gap:5px;padding:5px 9px;cursor:grab;touch-action:none;}',
    '#ag-prism-wp-hud[data-collapsed="1"] .ag-wp-hud-mini{display:flex;}',
    '#ag-prism-wp-hud .ag-wp-hud-mini-lbl{font-size:12px;font-weight:600;white-space:nowrap;padding-right:2px;}',
    '#ag-prism-wp-hud .ag-wp-hud-sep{width:1px;height:16px;background-color:rgba(255,255,255,0.14);margin:0 2px;flex-shrink:0;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-sep{background-color:rgba(24,22,19,0.14);}',
    '#ag-prism-wp-hud .ag-wp-hud-moods{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:999px;background-color:rgba(255,255,255,0.07);}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-moods{background-color:rgba(24,22,19,0.07);}',
    '#ag-prism-wp-hud .ag-wp-hud-chip{height:26px;padding:0 9px;border:0;border-radius:999px;background-color:transparent;color:#d2d6e4;font-family:inherit;font-size:11.5px;font-weight:500;display:inline-flex;align-items:center;justify-content:center;gap:4px;cursor:pointer;white-space:nowrap;transition:background-color 140ms ease,color 140ms ease;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-chip{color:#3c3730;}',
    '#ag-prism-wp-hud .ag-wp-hud-chip:hover{background-color:rgba(255,255,255,0.12);color:#ffffff;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-chip:hover{background-color:rgba(24,22,19,0.09);color:#0f172a;}',
    '#ag-prism-wp-hud .ag-wp-hud-chip[data-active="1"]{background-color:#2e62cc;color:#ffffff;font-weight:600;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-chip[data-active="1"]{background-color:#1d58d8;color:#ffffff;}',
    '#ag-prism-wp-hud .ag-wp-hud-ico{width:26px;height:26px;padding:0;border:0;border-radius:999px;background-color:transparent;color:#d2d6e4;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color 140ms ease,color 140ms ease;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-ico{color:#3c3730;}',
    '#ag-prism-wp-hud .ag-wp-hud-ico:hover{background-color:rgba(255,255,255,0.12);color:#ffffff;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-ico:hover{background-color:rgba(24,22,19,0.09);color:#0f172a;}',
    '#ag-prism-wp-hud .ag-wp-hud-ico[data-active="1"]{background-color:#2e62cc;color:#ffffff;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-ico[data-active="1"]{background-color:#1d58d8;color:#ffffff;}',
    '#ag-prism-wp-hud .ag-wp-hud-adv{display:none;flex-direction:column;gap:9px;padding:10px 12px 11px 12px;background-color:rgba(255,255,255,0.04);}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-adv{background-color:rgba(24,22,19,0.04);}',
    '#ag-prism-wp-hud .ag-wp-hud-adv[data-open="1"]{display:flex;}',
    '#ag-prism-wp-hud[data-collapsed="1"] .ag-wp-hud-adv{display:none;}',
    '#ag-prism-wp-hud .ag-wp-hud-adv-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;}',
    '#ag-prism-wp-hud .ag-wp-hud-seg{display:inline-flex;align-items:center;gap:2px;padding:2px;border-radius:8px;background-color:rgba(255,255,255,0.07);}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-seg{background-color:rgba(24,22,19,0.07);}',
    '#ag-prism-wp-hud .ag-wp-hud-seg-btn{height:24px;padding:0 8px;border:0;border-radius:6px;background-color:transparent;color:inherit;font-family:inherit;font-size:11px;font-weight:500;cursor:pointer;}',
    '#ag-prism-wp-hud .ag-wp-hud-seg-btn[data-active="1"]{background-color:#2e62cc;color:#ffffff;font-weight:600;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-seg-btn[data-active="1"]{background-color:#1d58d8;color:#ffffff;}',
    '#ag-prism-wp-hud .ag-wp-hud-sw{display:inline-flex;align-items:center;gap:6px;}',
    '#ag-prism-wp-hud .ag-wp-hud-gdot{width:16px;height:16px;padding:0;border:0;border-radius:999px;cursor:pointer;box-shadow:inset 0 1px 1px rgba(255,255,255,0.45);transition:transform 140ms ease;}',
    '#ag-prism-wp-hud .ag-wp-hud-gdot:hover{transform:scale(1.14);}',
    '#ag-prism-wp-hud .ag-wp-hud-gdot[data-active="1"]{transform:scale(1.12);box-shadow:0 0 0 2px rgba(15,17,24,0.9),0 0 0 4px #7eb0ff;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-gdot[data-active="1"]{box-shadow:0 0 0 2px #faf8f3,0 0 0 4px #1d58d8;}',
    '#ag-prism-wp-hud .ag-wp-hud-tgrid{display:flex;flex-wrap:wrap;gap:5px;}',
    '#ag-prism-wp-hud .ag-wp-hud-tchip{height:24px;padding:0 8px;border:0;border-radius:999px;background-color:rgba(255,255,255,0.08);color:#d2d6e4;font-family:inherit;font-size:11px;font-weight:500;cursor:pointer;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-tchip{background-color:rgba(24,22,19,0.08);color:#34302a;}',
    '#ag-prism-wp-hud .ag-wp-hud-tchip[data-active="1"]{background-color:#2e62cc;color:#ffffff;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-tchip[data-active="1"]{background-color:#1d58d8;color:#ffffff;}',
    '#ag-prism-wp-hud .ag-wp-hud-toast{display:none;padding:4px 10px 7px 10px;color:#9fc2ff;font-size:11px;font-weight:500;text-align:center;}',
    '#ag-prism-wp-hud .ag-wp-hud-toast[data-show="1"]{display:block;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud .ag-wp-hud-toast{color:#1d58d8;}',
    '#ag-prism-wp-hud button:focus-visible{outline:2px solid #82b3ff;outline-offset:2px;}',
    'html[data-ag-cs-theme="light"] #ag-prism-wp-hud button:focus-visible{outline:2px solid #1d58d8;outline-offset:2px;}',
    '@media (forced-colors: active){#ag-prism-wp-hud button:focus-visible{outline:2px solid Highlight;outline-offset:2px;}}',
    '@media (prefers-reduced-motion: reduce){#ag-prism-wp-hud,#ag-prism-wp-hud *{transition:none !important;animation:none !important;}}',
  ].join('\n');

  const ICON_DEFS = {
    prism: [
      ['polygon', { points: '8,1.5 14.5,8 8,14.5 1.5,8', stroke: 'currentColor', 'stroke-width': '1.4', fill: 'none' }],
      ['polygon', { points: '8,4.6 11.4,8 8,11.4 4.6,8', fill: 'currentColor' }],
    ],
    power: [
      ['path', { d: 'M8 2.2v5.4', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round' }],
      ['path', { d: 'M4.8 4.4a5.2 5.2 0 1 0 6.4 0', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round' }],
    ],
    eye: [
      ['path', { d: 'M1.5 8s2.4-4 6.5-4 6.5 4 6.5 4-2.4 4-6.5 4-6.5-4-6.5-4z', stroke: 'currentColor', 'stroke-width': '1.35' }],
      ['circle', { cx: '8', cy: '8', r: '1.8', fill: 'currentColor' }],
    ],
    studio: [
      ['rect', { x: '2.2', y: '2.8', width: '11.6', height: '10.4', rx: '2', stroke: 'currentColor', 'stroke-width': '1.35' }],
      ['line', { x1: '9.6', y1: '3', x2: '9.6', y2: '13', stroke: 'currentColor', 'stroke-width': '1.35' }],
    ],
    tune: [
      ['line', { x1: '2.5', y1: '5', x2: '13.5', y2: '5', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round' }],
      ['circle', { cx: '6', cy: '5', r: '1.6', fill: 'currentColor' }],
      ['line', { x1: '2.5', y1: '11', x2: '13.5', y2: '11', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round' }],
      ['circle', { cx: '10.2', cy: '11', r: '1.6', fill: 'currentColor' }],
    ],
    reset: [
      ['path', { d: 'M3.2 6.8a5.2 5.2 0 1 1 1.1 4.6', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round' }],
      ['polyline', { points: '3.2 3.4 3.2 7 6.8 7', stroke: 'currentColor', 'stroke-width': '1.4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }],
    ],
    fold: [['line', { x1: '3.5', y1: '8', x2: '12.5', y2: '8', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round' }]],
    expand: [['path', { d: 'M5 10l3-3 3 3', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }]],
    close: [['path', { d: 'M4 4l8 8M12 4l-8 8', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round' }]],
  };

  function markNoTrOwned(el) {
    if (el && typeof el.setAttribute === 'function') {
      for (let i = 0; i < NO_TR_ATTRS.length; i++) el.setAttribute(NO_TR_ATTRS[i][0], NO_TR_ATTRS[i][1]);
      el.setAttribute('data-ag-owned', '1');
    }
    return el;
  }

  function makeSvgIcon(doc, kind) {
    if (typeof doc.createElementNS !== 'function') {
      const sp = doc.createElement('span');
      sp.textContent = kind === 'eye' ? 'O' : kind === 'fold' ? '-' : kind === 'close' ? 'x' : '*';
      return sp;
    }
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('viewBox', '0 0 16 16');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('aria-hidden', 'true');
    const spec = ICON_DEFS[kind] || ICON_DEFS.close;
    for (const [tag, attrs] of spec) {
      const n = doc.createElementNS(SVG_NS, tag);
      for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      svg.appendChild(n);
    }
    return svg;
  }

  const exported = { HUD_ROOT_ID, HUD_STYLE_ID, SVG_NS, NO_TR_ATTRS, HUD_CSS, markNoTrOwned, makeSvgIcon };
  G.__agPrismWallpaperHudStyles = exported;
  if (typeof window !== 'undefined') window.__agPrismWallpaperHudStyles = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
