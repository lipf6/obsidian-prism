(function (root, factory) {
  const api = factory(root);
  if (root) root.__agAnimatedIcons = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root) {
  'use strict';

  /** Google Brand Studio 官方高饱和四色色板（亮暗双适配、零渐变 ID 冲突） */
  const GOOGLE_COLORS = Object.freeze({
    blue: '#4285F4',
    red: '#EA4335',
    yellow: '#FBBC04',
    green: '#34A853',
    coreLight: '#FFFFFF',
  });

  const esc = (v) =>
    String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  function extraAttrs(attrs) {
    if (!attrs || typeof attrs !== 'object') return '';
    let out = '';
    for (const [k, v] of Object.entries(attrs)) {
      if (v != null && v !== false) out += v === true ? ` ${k}` : ` ${k}="${esc(v)}"`;
    }
    return out;
  }

  /** 正统 Google Gemini 高斯柔光四色单体星（零固定 ID 冲突） */
  const OFFICIAL_GEMINI_SPARK_D =
    'M12 1.2c.25 0 .47.17.53.41c.21.79.48 1.56.8 2.31c1.23 2.86 3.39 5.02 6.25 6.25c.75.32 1.52.59 2.31.8c.24.06.41.28.41.53s-.17.47-.41.53a16 16 0 0 0-2.31.8c-2.86 1.23-5.02 3.39-6.25 6.25c-.32.75-.59 1.52-.8 2.31a.55.55 0 0 1-.53.41a.55.55 0 0 1-.53-.41a16 16 0 0 0-.8-2.31c-1.23-2.86-3.39-5.02-6.25-6.25a16 16 0 0 0-2.31-.8A.55.55 0 0 1 1.2 12c0-.25.17-.47.41-.53c.79-.21 1.56-.48 2.31-.8c2.86-1.23 5.02-3.39 6.25-6.25c.32-.75.59-1.52.8-2.31c.06-.24.28-.41.53-.41Z';

  function renderGoogleSparkOrbitSvg(opts = {}) {
  const size = +opts.size > 0 ? +opts.size : 16;
  const tier = String(opts.tier || 'auto').toLowerCase();
  const mono = Boolean(opts.monochrome || tier === 'fixed');
  const cls = opts.className ? ` ${esc(opts.className)}` : '';
  const xmlns = opts.xmlns ? ' xmlns="http://www.w3.org/2000/svg"' : '';
  const anim = opts.animIcon === false ? '' : ' data-anim-icon="google-spark-orbit"';

  const lock = tier === 'fixed'
    ? '<g class="ai-part-lock" opacity="0.82"><rect x="15.8" y="16.4" width="6.4" height="5.2" rx="1.3" fill="currentColor"/><path d="M17.4 16.4V15a1.6 1.6 0 0 1 3.2 0v1.4" stroke="currentColor" stroke-width="1.35" fill="none"/></g>'
    : '';

  if (mono) {
    const fillOp = tier === 'low' ? '0.45' : '0.88';
    return (
      `<svg class="ag-spark-orbit-svg${cls}"${xmlns}${anim} data-brand="antigravity" data-tier="${esc(tier)}" data-monochrome="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"${extraAttrs(opts.attrs)}>` +
      `<g class="ai-part-spark-core"><path d="${OFFICIAL_GEMINI_SPARK_D}" fill="currentColor" fill-opacity="${fillOp}"/></g>${lock}</svg>`
    );
  }

  // 饱满四色单层合并柔光：零固定 ID 冲突，单个合并层 1 次滤镜替代 4 次独立高斯模糊（直降 75% 光栅开销）
  const meshBody =
    `<path d="${OFFICIAL_GEMINI_SPARK_D}" fill="${GOOGLE_COLORS.blue}"/>` +
    `<g style="clip-path:path('${OFFICIAL_GEMINI_SPARK_D}')"><g style="filter:blur(2.7px)">` +
    `<ellipse cx="9.4" cy="4.4" rx="7.0" ry="6.0" fill="${GOOGLE_COLORS.red}"/>` +
    `<ellipse cx="4.6" cy="13.2" rx="6.2" ry="5.6" fill="${GOOGLE_COLORS.yellow}"/>` +
    `<ellipse cx="10.4" cy="20.2" rx="6.6" ry="5.6" fill="${GOOGLE_COLORS.green}"/>` +
    `<ellipse cx="18.0" cy="10.8" rx="6.8" ry="6.4" fill="#3B82F6"/>` +
    `</g></g>`;

  const xGlow = tier === 'xhigh'
    ? `<path class="ai-part-orbit-outer" d="${OFFICIAL_GEMINI_SPARK_D}" stroke="#4285F4" stroke-width="0.95" opacity="0.62" transform="scale(1.06)" style="transform-origin:12px 12px"/>`
    : '';

  return (
    `<svg class="ag-spark-orbit-svg${cls}"${xmlns}${anim} data-brand="antigravity" data-tier="${esc(tier)}" data-monochrome="false" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" aria-hidden="true"${extraAttrs(opts.attrs)}>` +
    `${xGlow}<g class="ai-part-spark-core">${meshBody}</g>${lock}</svg>`
  );
  }

  function renderGoogleSparkOrbitDataUri(opts = {}) {
  return `data:image/svg+xml,${encodeURIComponent(
      renderGoogleSparkOrbitSvg({ size: opts.size || 32, tier: opts.tier || 'auto', monochrome: Boolean(opts.monochrome), xmlns: true, animIcon: false })
    )}`;
  }

  const GEAR_PATH =
    'M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4Zm7.4 6.2a1.6 1.6 0 0 0 .32 1.76l.06.06a1.9 1.9 0 1 1-2.68 2.68l-.06-.06a1.6 1.6 0 0 0-1.76-.32 1.6 1.6 0 0 0-.98 1.46V21a1.9 1.9 0 1 1-3.8 0v-.08a1.6 1.6 0 0 0-.98-1.46 1.6 1.6 0 0 0-1.76.32l-.06.06a1.9 1.9 0 1 1-2.68-2.68l.06-.06a1.6 1.6 0 0 0 .32-1.76 1.6 1.6 0 0 0-1.46-.98H3a1.9 1.9 0 1 1 0-3.8h.08a1.6 1.6 0 0 0 1.46-.98 1.6 1.6 0 0 0-.32-1.76l-.06-.06a1.9 1.9 0 1 1 2.68-2.68l.06.06a1.6 1.6 0 0 0 1.76.32h.08a1.6 1.6 0 0 0 .98-1.46V3a1.9 1.9 0 1 1 3.8 0v.08a1.6 1.6 0 0 0 .98 1.46h.08a1.6 1.6 0 0 0 1.76-.32l.06-.06a1.9 1.9 0 1 1 2.68 2.68l-.06.06a1.6 1.6 0 0 0-.32 1.76v.08a1.6 1.6 0 0 0 1.46.98H21a1.9 1.9 0 1 1 0 3.8h-.08a1.6 1.6 0 0 0-1.46.98Z';

  const pt = (c, d, ex = '') => `<path class="ai-part-${c}" d="${d}"${ex}/>`;
  const gp = (c, inner) => `<g class="ai-part-${c}">${inner}</g>`;

  /** 22 枚 lucide-animated & line-md 微动态 SVG 图标模板 */
  const TEMPLATES = Object.freeze({
  'panel-left': () => '<rect class="ai-part-frame" x="3" y="4" width="18" height="16" rx="3"/>' + pt('rail', 'M9.2 4v16'),
  'panel-right': () => '<rect class="ai-part-frame" x="3" y="4" width="18" height="16" rx="3"/>' + pt('rail', 'M14.8 4v16'),
  'sparkles-pen': () =>
    pt('board', 'M11 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5V13') +
    gp('pen', '<path d="M16.4 3.9a1.9 1.9 0 0 1 2.7 2.7L11.5 14.2l-3.4.8.8-3.4 7.5-7.7Z"/>') +
    pt('spark', 'M19 2.2v2.6M17.7 3.5h2.6', ' stroke-width="1.6"'),
  search: () => gp('lens', '<circle cx="10.8" cy="10.8" r="6.6"/><path d="m15.7 15.7 4.5 4.5"/>'),
  pin: () => gp('pin', '<path d="M9 4h6l-1 5.2 2.8 2.5v1.5H7.2v-1.5L10 9.2 9 4Z"/><path d="M12 13.2V20"/>'),
  'clock-history': () => gp('dial', '<path d="M3.4 11a8.8 8.8 0 1 1 2 6.2"/><path d="M3.2 6.8V11h4.2"/>') + pt('hand', 'M12 7.4V12l3.1 1.9'),
  'folder-workspace': () =>
    pt('back', 'M3.5 18.5V6.5A2 2 0 0 1 5.5 4.5h4.1l2 2.2h6.9a2 2 0 0 1 2 2v9.8a1.5 1.5 0 0 1-1.5 1.5h-14a1.5 1.5 0 0 1-1.5-1.5Z') +
    pt('flap', 'M3.7 10.6h16.6'),
  'settings-gear': () => gp('gear', `<path d="${GEAR_PATH}"/>`),
  'trash-sweep': () =>
    gp('lid', '<path d="M4 6.5h16"/><path d="M9 6.5V4.8c0-.7.6-1.3 1.3-1.3h3.4c.7 0 1.3.6 1.3 1.3v1.7"/>') +
    gp('bin', '<path d="M6.2 6.5 7 19.2c.06 1 .88 1.8 1.9 1.8h6.2c1.02 0 1.84-.8 1.9-1.8L17.8 6.5"/><path d="M10 10.5v6M14 10.5v6"/>'),
  'copy-check': (o) => {
    const ck = Boolean(o && o.active);
    return (
      `<g class="ai-part-copy" style="opacity:${ck ? 0 : 1}">` +
      pt('copy-back', 'M8 8V5.8C8 4.8 8.8 4 9.8 4h8.4C19.2 4 20 4.8 20 5.8v8.4c0 1-.8 1.8-1.8 1.8H16') +
      '<rect class="ai-part-copy-front" x="4" y="8" width="12" height="12" rx="2"/></g>' +
      pt('check', 'M5 12.8l4.4 4.4L19.4 7.2', ` data-path-length="22" style="opacity:${ck ? 1 : 0}"`)
    );
  },
  'plus-spin': () => gp('plus', '<path d="M12 5v14M5 12h14"/>'),
  'arrow-up-launch': () => gp('arrow', '<path d="M12 19V5"/><path d="m6.2 10.8 5.8-5.8 5.8 5.8"/>'),
  'chevron-right': () => pt('chevron', 'm9 6 6 6-6 6'),
  'chevron-down': () => pt('chevron', 'm6 9 6 6 6-6'),
  'more-horizontal': () =>
    [5.5, 12, 18.5].map((cx, i) => `<circle class="ai-part-d${i + 1}" cx="${cx}" cy="12" r="1.35" fill="currentColor"/>`).join(''),
  'radar-pulse': () =>
    '<circle class="ai-part-core" cx="12" cy="12" r="2.3"/>' +
    gp('wave', '<path d="M7.6 7.6a6.2 6.2 0 0 0 0 8.8M16.4 7.6a6.2 6.2 0 0 1 0 8.8"/><path d="M4.6 4.6a10.4 10.4 0 0 0 0 14.8M19.4 4.6a10.4 10.4 0 0 1 0 14.8"/>'),
  'sliders-tune': () =>
    gp('tracks', '<path d="M4 6.5h16M4 12h16M4 17.5h16" stroke-opacity="0.72"/>') +
    [[9, 6.5], [15, 12], [10, 17.5]].map(([x, y], i) => `<circle class="ai-part-k${i + 1}" cx="${x}" cy="${y}" r="2.1" fill="var(--card,var(--bg-elevated,#141518))"/>`).join(''),
  'sun-moon': () =>
    gp('celestial', '<path d="M12 7.6a4.4 4.4 0 1 0 4.4 4.4 3.4 3.4 0 0 1-4.4-4.4Z"/>') +
    gp('rays', '<path d="M12 2.8v1.8M12 19.4v1.8M4.2 12H2.4M21.6 12h-1.8M6.1 6.1 4.8 4.8M19.2 19.2l-1.3-1.3M17.9 6.1l1.3-1.3M4.8 19.2l1.3-1.3"/>'),
  'layers-stack': () => pt('top', 'M12 3.5 3.2 8 12 12.5 20.8 8 12 3.5Z') + pt('mid', 'm3.2 12 8.8 4.5 8.8-4.5') + pt('bot', 'm3.2 16 8.8 4.5 8.8-4.5'),
  'zap-bolt': () => pt('bolt', 'M13.2 2.8 4.8 13.4h6.3L10.3 21.2l8.9-10.6h-6.3l.3-7.8Z'),
  'alert-triangle': () => gp('triangle', '<path d="M10.3 4.2 2.9 17.2a2 2 0 0 0 1.7 3h14.8a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0Z"/>' + pt('mark', 'M12 9.5v4.2M12 17h.01')),
  'x-close': () => gp('cross', '<path d="M17.5 6.5 6.5 17.5M6.5 6.5l11 11"/>'),
  });

  const ICON_ALIASES = Object.freeze({
  trash: 'trash-sweep', copy: 'copy-check', settings: 'settings-gear', clock: 'clock-history',
  history: 'clock-history', folder: 'folder-workspace', plus: 'plus-spin', 'arrow-up': 'arrow-up-launch',
  send: 'arrow-up-launch', sliders: 'sliders-tune', layers: 'layers-stack', zap: 'zap-bolt',
  alert: 'alert-triangle', close: 'x-close', x: 'x-close', sidebar: 'panel-left',
  'new-chat': 'sparkles-pen', automations: 'zap-bolt',
  });

  const tf = (...a) => a.map((transform) => ({ transform }));
  const TX0 = 'translateX(0px)', TY0 = 'translateY(0px)', TR0 = 'translate(0px,0px)', S1 = 'scale(1)', R0 = 'rotate(0deg)', R90 = 'rotate(90deg)', R180 = 'rotate(180deg)';
  const tx = (d) => tf(TX0, `translateX(${d}px)`, TX0);
  const ty = (d) => tf(TY0, `translateY(${d}px)`, TY0);
  const st = (p, origin, keyframes, ex) => ({ part: p[0] === '.' ? p : '.ai-part-' + p, origin, keyframes, ...ex });
  const C = '12px 12px', SR0 = `${S1} ${R0}`, RS0 = `${R0} ${S1}`, O_PL = '9.2px 12px', O_PR = '14.8px 12px', FF = { fill: 'forwards' };

  const ICON_SPECS = Object.freeze({
  'google-spark-orbit': {
    hover: [
      st('spark-core', C, tf(SR0, 'scale(1.1) rotate(8deg)', SR0), { stiffness: 360, damping: 22 }),
    ],
  },
  'panel-left': {
    hover: [st('rail', O_PL, tx(1.9))],
    states: {
      collapse: [st('rail', O_PL, tx(-2.2))],
      expand: [st('rail', O_PL, tf('translateX(-2px)', 'translateX(2.2px)', TX0))],
    },
  },
  'panel-right': {
    hover: [st('rail', O_PR, tx(-1.9))],
    states: {
      collapse: [st('rail', O_PR, tx(2.2))],
      expand: [st('rail', O_PR, tf('translateX(2px)', 'translateX(-2.2px)', TX0))],
    },
  },
  'sparkles-pen': {
    hover: [
      st('pen', '11.5px 14px', tf(R0, 'rotate(-9deg) translate(0.6px,-0.6px)', 'rotate(4deg)', R0), { damping: 20 }),
      st('spark', '19px 3.5px', tf(SR0, 'scale(1.32) rotate(22deg)', SR0), { delay: 40, damping: 18 }),
    ],
  },
  search: { hover: [st('lens', '10.8px 10.8px', tf(SR0, 'scale(1.08) rotate(-11deg)', SR0))] },
  pin: { hover: [st('pin', C, ty(2.2), { stiffness: 460, damping: 20 })] },
  'clock-history': { hover: [st('hand', C, tf(R0, 'rotate(360deg)'), { stiffness: 280, damping: 24 })] },
  'folder-workspace': { hover: [st('flap', '12px 19px', tf(`${TY0} scaleY(1)`, 'translateY(1.2px) scaleY(0.88)', `${TY0} scaleY(1)`))] },
  'settings-gear': { hover: [st('gear', C, tf(R0, 'rotate(65deg)', R0), { stiffness: 320 })] },
  'trash-sweep': {
    hover: [st('lid', '5px 6.5px', tf(`${TY0} ${R0}`, 'translateY(-1.6px) rotate(-16deg)', `${TY0} ${R0}`), { damping: 18 })],
    states: {
      sweep: [
        st('lid', '5px 6.5px', tf(`${TY0} ${R0}`, 'translateY(-2.4px) rotate(-20deg)', 'translateY(-1px) rotate(-8deg)', `${TY0} ${R0}`), { damping: 16 }),
        st('bin', '12px 14px', tf(R0, 'rotate(3.5deg)', 'rotate(-2.5deg)', R0), { delay: 35 }),
      ],
    },
  },
  'copy-check': {
    hover: [
      st('copy-front', '10px 14px', tf(TR0, 'translate(-1.1px,1.1px)', TR0)),
      st('copy-back', '14px 10px', tf(TR0, 'translate(1.1px,-1.1px)', TR0)),
    ],
    states: {
      check: [st('check', C, tf('scale(0.84)', 'scale(1.06)', S1), { drawStroke: true, stiffness: 340 })],
      copy: [st('copy', C, [{ transform: 'scale(0.9)', opacity: 0.5 }, { transform: S1, opacity: 1 }])],
    },
  },
  'plus-spin': { hover: [st('plus', C, tf(R0, R90), { stiffness: 380 })] },
  'arrow-up-launch': {
    hover: [st('arrow', C, ty(-2.2))],
    states: { launch: [st('arrow', C, tf(`${TY0} ${S1}`, 'translateY(2.4px) scale(0.92)', 'translateY(-4.6px) scale(1.06)', `${TY0} ${S1}`), { stiffness: 460, damping: 19 })] },
  },
  'chevron-right': {
    hover: [st('chevron', C, tx(1.9))],
    states: {
      open: [st('chevron', C, tf(R0, R90), FF)],
      close: [st('chevron', C, tf(R90, R0), FF)],
    },
  },
  'chevron-down': {
    hover: [st('chevron', C, ty(1.8))],
    states: {
      open: [st('chevron', C, tf(R0, R180), FF)],
      close: [st('chevron', C, tf(R180, R0), FF)],
    },
  },
  'more-horizontal': {
    hover: [
      st('d1', '5.5px 12px', ty(-2.4), { delay: 0, damping: 20 }),
      st('d2', C, ty(-2.4), { delay: 55, damping: 20 }),
      st('d3', '18.5px 12px', ty(-2.4), { delay: 110, damping: 20 }),
    ],
  },
  'radar-pulse': { hover: [st('wave', C, [{ transform: S1, opacity: 1 }, { transform: 'scale(1.13)', opacity: 0.72 }, { transform: S1, opacity: 1 }], { stiffness: 340, damping: 19 })] },
  'sliders-tune': {
    hover: [
      st('k1', '9px 6.5px', tx(3.2)),
      st('k2', '15px 12px', tx(-3.6), { delay: 25 }),
      st('k3', '10px 17.5px', tx(2.8), { delay: 50 }),
    ],
  },
  'sun-moon': {
    hover: [
      st('celestial', C, tf(RS0, 'rotate(-24deg) scale(1.08)', RS0), { stiffness: 360, damping: 20 }),
      st('rays', C, tf(RS0, 'rotate(35deg) scale(1.08)', RS0), { stiffness: 340 }),
    ],
  },
  'layers-stack': { hover: [st('top', '12px 8px', ty(-1.9)), st('bot', '12px 18px', ty(1.9))] },
  'zap-bolt': { hover: [st('bolt', C, tf(SR0, 'scale(1.15) rotate(-7deg)', 'scale(0.97) rotate(3deg)', SR0), { stiffness: 480, damping: 18 })] },
  'alert-triangle': { hover: [st('triangle', '12px 13px', tf(R0, 'rotate(-9deg)', 'rotate(8deg)', 'rotate(-4deg)', R0), { stiffness: 460, damping: 16 })] },
  'x-close': { hover: [st('cross', C, tf(RS0, `${R90} scale(1.06)`, `${R90} ${S1}`))] },
  });

  const ICON_NAMES = Object.freeze(Object.keys(TEMPLATES));
  const resolveIconName = (name) => {
  const raw = String(name || '').trim();
  return TEMPLATES[raw] ? raw : ICON_ALIASES[raw] || '';
  };

  function renderIcon(name, opts = {}) {
  const id = resolveIconName(name);
  if (!id) return '';
  const size = +opts.size > 0 ? +opts.size : 15;
  const sw = +opts.strokeWidth > 0 ? +opts.strokeWidth : 1.8;
  const active = Boolean(opts.active);
  const cls = opts.className ? ` ${esc(opts.className)}` : '';
  const stAttr = id === 'copy-check' ? ` data-icon-state="${active ? 'check' : 'copy'}"` : active ? ' data-icon-state="active"' : '';
  return (
    `<svg class="ag-anim-icon ag-icon-${id}${active ? ' is-active' : ''}${cls}" data-anim-icon="${id}"${stAttr} ` +
    `width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
    `stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extraAttrs(opts.attrs)}>` +
    TEMPLATES[id](opts) +
    `</svg>`
  );
  }

  const EXT_ZH_UI_SEL = '[data-agy-hans-ui],#agy-theme-switcher,#agy-theme-menu,#antigravity-quota-widget,#antigravity-translation-audit, #ag-usage-monitor-capsule, #ag-usage-monitor-portal, #ag-pulse-status-bar, [data-ag-pulse-bar="true"], [data-testid="agy-context-ring-trigger"], [data-testid="agy-speed-stats-trigger"], [data-testid="agy-context-popup"], [data-testid="agy-subagent-popover"], [data-testid="agy-stats-popup"]';
  const A_IC = 'data-ag-cs-icon-injected';
  const A_OS = 'data-ag-cs-orig-svg';
  const A_OD = 'data-ag-cs-orig-disp';
  const TID_ICON_MAP = { 'sidebar-search-button': 'search', 'conversation-filter-button': 'search', 'new-conversation-button': 'sparkles-pen', 'automations-button': 'zap-bolt', 'input-send-button': 'arrow-up-launch' };
  const HOST_BTN_QUERY = 'button,[role="button"],a[data-testid="new-conversation-button"]';

  function createHostIconController(deps = {}) {
    const GT = root || (typeof globalThis !== 'undefined' ? globalThis : null);
    const getDoc = () => deps.doc || (typeof document !== 'undefined' ? document : GT?.document || null);
    const getWin = () => deps.win || (typeof window !== 'undefined' ? window : GT?.window || GT || null);
    const getAi = () => (typeof deps.getAnimatedIcons === 'function' ? deps.getAnimatedIcons() : null) || GT?.__agAnimatedIcons || getWin()?.__agAnimatedIcons || api;
    const getTpGuard = () => (typeof deps.getTpGuard === 'function' ? deps.getTpGuard() : null) || GT?.__agPrismThirdPartyGuard || getWin()?.__agPrismThirdPartyGuard || null;
    const isFn = (v) => typeof v === 'function';
    const isS = (v) => typeof v === 'string';
    const isA = Array.isArray;
    const isF = Number.isFinite;
    const lcw = (s) => String(s || '').toLowerCase();
    const ga = (e, k) => e?.getAttribute?.(k);
    const sa = (e, k, v = '') => e?.setAttribute?.(k, String(v));
    const sas = (e, a) => { for (const [k, v] of a) sa(e, k, v); };
    const ha = (e, k) => !!(e?.hasAttribute?.(k));
    const ra = (e, k) => e?.removeAttribute?.(k);
    const qs = (e, s) => e?.querySelector?.(s) || null;
    const qa = (e, s) => e?.querySelectorAll?.(s) || [];
    const cl = (e, s) => e?.closest?.(s) || null;
    const qaE = (r, s, f) => { for (const e of qa(r, s)) f(e); };
    const gp = (e, p) => e?.style?.getPropertyValue?.(p) || e?.style?.[p] || '';
    const sp = (e, k, v, p) => e?.style?.setProperty?.(k, v, p);
    const rp = (e, k) => e?.style?.removeProperty?.(k);
    const clHas = (e, c) => !!(e?.classList?.contains?.(c));
    const tidOf = (e) => String(ga(e, 'data-testid') || '');
    const tagU = (e) => String(e?.tagName || '').toUpperCase();
    const isElementLike = (n) => !!(n && (n.nodeType === 1 || (n.nodeType === undefined && isS(n.tagName))));
    const isThoughtIsolatedNode = isFn(deps.isThoughtIsolatedNode) ? deps.isThoughtIsolatedNode : () => false;
    const isMotionStandardOrUltra = isFn(deps.isMotionStandardOrUltra) ? deps.isMotionStandardOrUltra : () => false;
    const ignDlgSel = deps.ignoredDialogSel || '#ag-cs-settings-sec,#ag-prism-periodic-picker-root,[role="dialog"]';
    const oebSel = deps.effortBarSel || '[data-testid="orchestrator-effort-bar"]';
    const ibSel = deps.inputBoxSel || '[data-testid="agent-input-box"]';
    const ccSel = deps.composerCardSel || '.surface-composer-card';
    const iconPendSig = new WeakMap();
    const iconSigMap = new WeakMap();

    const findOriginalHostSvg = (btn) => {
      if (!btn || !btn.querySelectorAll) return null;
      for (const svg of qa(btn, 'svg')) {
        if (clHas(svg, 'ag-anim-icon') || ha(svg, 'data-ag-br-kit-svg')) continue;
        return svg;
      }
      return null;
    };

    const detectHostIconTarget = (btn) => {
      if (!btn || clHas(btn, 'ag-prism-thought-raw-toggle') || cl(btn, '.ag-prism-thought-overlay') || getTpGuard()?.isForeignPluginNode?.(btn) || ha(btn, 'data-ag-br-icon-swapped') || qs(btn, '[data-ag-icon-fallback], .ag-br-kit-icon')) return '';
      const tid = lcw(tidOf(btn));
      if (/^(?:model-selector-trigger|app-icon-new-conversation-button|app-logo-menu-trigger|input-cancel-button|stop-button|sidebar-add-project-button|toggle-overview-panel)$/.test(tid)) return '';
      if (cl(btn, '[data-testid="app-logo-menu-trigger"]')) return '';
      if (cl(btn, `${ignDlgSel},.ag-cs-home-panel,${oebSel},.ag-cs-crab,${EXT_ZH_UI_SEL}`)) return '';
      if (qs(btn, '.ag-spark-orbit-svg,.ag-cs-thinking-spark')) return '';
      if (ha(btn, 'data-ag-cs-filter-btn')) return 'search';
      if (TID_ICON_MAP[tid]) return TID_ICON_MAP[tid];
      if (tid === 'toggle-aux-sidebar') return 'panel-right';
      if (!cl(btn, '[data-side-panel-body]') && /^(?:sidebar-toggle|toggle-sidebar)(?:-button)?$/.test(tid)) return 'panel-left';

      const lc = (k) => lcw(ga(btn, k)).trim(), aria = lc('aria-label'), title = lc('title'), tip = lc('data-tooltip-id');
      const origSvg = findOriginalHostSvg(btn);
      if (ha(origSvg, 'data-ag-icon-fallback')) return '';
      const svgCls = lcw(ga(origSvg, 'class') || (isS(origSvg?.className) ? origSvg.className : origSvg?.className?.baseVal));
      const rawLbl = aria || title, okTxt = !/\blucide-/.test(svgCls) && rawLbl.length <= 32 && !/[:：\r\n]/.test(rawLbl) && !/[:：\r\n]/.test(tip);
      const shortMeta = `${tid} ${rawLbl} ${tip}`, labelMeta = `${rawLbl} ${tip}`;

      if (/\blucide-copy\b/.test(svgCls) || (okTxt && /\bcopy\b|复制|複製|コピー/.test(shortMeta))) return 'copy-check';
      if (!cl(btn, '[data-side-panel-body]') && (/\blucide-panel-left\b/.test(svgCls) || (okTxt && /(?:toggle|open|close|show|hide)\s+(?:the\s+)?(?:side\s*panel|sidebar)|切换侧边栏|切換側邊欄|折叠侧边栏|展开侧边栏|サイドバー/.test(labelMeta)))) return 'panel-left';
      const role = ga(btn, 'role'), isSettingsBtn = tid === 'settings-button' || tid === 'open-settings-button';
      if (isSettingsBtn) {
        const de = getDoc()?.documentElement, W = getWin();
        if (ha(de, 'data-agy-account-switcher') || btn.hidden || ha(btn, 'hidden') || ga(btn, 'aria-hidden') === 'true' || gp(btn, 'display') === 'none') return '';
        try { if (W?.getComputedStyle?.(btn)?.display === 'none') return ''; } catch {}
      }
      if (isSettingsBtn || /\blucide-settings\b/.test(svgCls) || (okTxt && (/^(?:open\s+)?settings$|^(?:打开)?设置$|^設定$/.test(rawLbl) || (!rawLbl && /^(?:open[-_\s]?)?settings(?:\b|[-_])/.test(tip))) && role !== 'menuitem' && role !== 'tab')) return 'settings-gear';
      if (!cl(btn, '.agy-composer-footer') && cl(btn, `${ibSel},${ccSel}`) && !/\blucide-(?:x|trash|minus|circle-x)\b/.test(svgCls) && !/\b(?:remove|delete|close|clear|dismiss)\b|移除|删除|刪除|关闭|關閉/.test(shortMeta) && (/^(?:attachment|add-context|composer-plus|input-add)-button$/.test(tid) || /\blucide-plus\b/.test(svgCls) || (okTxt && /\battach|\badd\b|upload|context|附件|添加/.test(shortMeta)))) return 'plus-spin';
      return '';
    };

    const applySingle = (btn, iconName, origSvg, size, eqSig) => {
      const ai = getAi(), D = getDoc();
      if (!btn || btn.isConnected === false || !origSvg?.parentNode || !ai || !isFn(ai.renderIcon) || ga(btn, A_IC) || qs(btn, '.ag-anim-icon')) return;
      const htmlStr = ai.renderIcon(iconName, { size });
      if (!htmlStr) return;

      const prevDisp = gp(origSvg, 'display');
      if (prevDisp) sa(origSvg, A_OD, prevDisp);
      sas(origSvg, [['hidden', ''], [A_OS, '1']]); origSvg.hidden = true;
      sp(origSvg, 'display', 'none', 'important');

      let animSvg = isFn(deps.cloneCachedSvgElement) ? deps.cloneCachedSvgElement(`icon:${iconName}:${size}`, htmlStr) : null;
      if (!animSvg) {
        animSvg = D?.createElementNS?.('http://www.w3.org/2000/svg', 'svg') || D?.createElement?.('svg');
        if (!animSvg) return;
        animSvg.className = `ag-anim-icon ag-icon-${iconName}`;
        sas(animSvg, [['data-anim-icon', iconName], ['width', size], ['height', size], ['viewBox', '0 0 24 24'], ['aria-hidden', 'true']]);
        if (iconName === 'copy-check') sa(animSvg, 'data-icon-state', 'copy');
      }
      sa(animSvg, 'data-ag-owned', '1');
      origSvg.parentNode.insertBefore(animSvg, origSvg);
      sa(btn, A_IC, iconName);
      const sig = eqSig || iconPendSig.get(btn);
      iconPendSig.delete(btn);
      if (sig) iconSigMap.set(btn, { s: sig, p: btn.parentElement, v: origSvg });
    };

    const restoreHostButtonIcon = (btn) => {
      if (!btn) return;
      qaE(btn, '.ag-anim-icon', (n) => n.remove());
      qaE(btn, `[${A_OS}]`, (orig) => {
        ra(orig, 'hidden'); orig.hidden = false;
        const d = ga(orig, A_OD);
        if (d) { sp(orig, 'display', d); ra(orig, A_OD); } else rp(orig, 'display');
        ra(orig, A_OS);
      });
      ra(btn, A_IC);
      iconPendSig.delete(btn);
    };

    const restoreAll = () => {
      const D = getDoc();
      if (D) qaE(D, `[${A_IC}]`, restoreHostButtonIcon);
    };

    const isHostButtonCandidate = (el) => {
      if (!isElementLike(el)) return false;
      const tag = tagU(el);
      return tag === 'BUTTON' || ga(el, 'role') === 'button' || (tag === 'A' && tidOf(el) === 'new-conversation-button');
    };

    const hasAncestorInSet = (el, rootSet) => {
      for (let c = el?.parentElement; c; c = c.parentElement) if (rootSet.has(c)) return true;
      return false;
    };

    function sync(roots = null) {
      const ai = getAi(), D = getDoc(), W = getWin();
      if (!ai || !isFn(ai.renderIcon) || !isMotionStandardOrUltra()) { restoreAll(); return; }
      if (!D) return;

      let buttons;
      if (isA(roots)) {
        if (deps.perfStats) deps.perfStats.iconIncrementalRuns += 1;
        const rootSet = roots.length > 1 ? new Set(roots) : null, set = new Set();
        for (const r of roots) {
          if (!r || r.isConnected === false || isThoughtIsolatedNode(r) || (rootSet && hasAncestorInSet(r, rootSet))) continue;
          if (isHostButtonCandidate(r)) set.add(r);
          for (const el of qa(r, HOST_BTN_QUERY)) if (!isThoughtIsolatedNode(el)) set.add(el);
        }
        if (!set.size) return;
        buttons = set;
      } else {
        if (deps.perfStats) deps.perfStats.iconFullRuns += 1;
        buttons = qa(D, HOST_BTN_QUERY);
      }

      const pending = [];
      for (const btn of buttons) {
        if (isThoughtIsolatedNode(btn)) continue;
        const ex = ga(btn, A_IC), origSvg = findOriginalHostSvg(btn);
        if (!ex && !origSvg) continue;
        const rawSvgCls = origSvg ? (ga(origSvg, 'class') || (isS(origSvg.className) ? origSvg.className : origSvg.className?.baseVal) || '') : '-';
        const bSig = `${tidOf(btn)}|${ga(btn, 'aria-label') || ''}|${ga(btn, 'title') || ''}|${ga(btn, 'data-tooltip-id') || ''}|${ga(btn, 'role') || ''}|${+ha(btn, 'data-ag-cs-filter-btn')}|${rawSvgCls}`;
        const eqSig = '=' + bSig, hit = iconSigMap.get(btn), p = btn.parentElement, origOk = !origSvg || ha(origSvg, A_OS), hasAnim = !!(ex && qs(btn, '.ag-anim-icon'));
        if (hit && hit.s === (ex ? eqSig : bSig) && hit.p === p && hit.v === origSvg && (!ex || (origOk && hasAnim))) continue;
        const iconName = detectHostIconTarget(btn);
        if (ex) {
          if (ex !== iconName || !origOk) restoreHostButtonIcon(btn);
          else if (hasAnim) { iconSigMap.set(btn, { s: eqSig, p, v: origSvg }); continue; }
          else ra(btn, A_IC);
        }
        if (!iconName) { iconSigMap.set(btn, { s: bSig, p, v: origSvg }); continue; }
        if (!origSvg?.parentNode) continue;
        const rawSize = parseInt(ga(origSvg, 'width') || '15', 10), size = isF(rawSize) && rawSize >= 12 && rawSize <= 20 ? rawSize : 15;
        pending.push({ btn, iconName, origSvg, size, eqSig });
      }

      const runIc = (it) => applySingle(it.btn, it.iconName, it.origSvg, it.size, it.eqSig);
      if (pending.length <= 20 || !isFn(W?.requestAnimationFrame)) {
        for (const it of pending) runIc(it);
      } else {
        const s = pending.length - 16;
        for (let i = s; i < pending.length; i++) runIc(pending[i]);
        const def = pending.slice(0, s);
        for (const it of def) iconPendSig.set(it.btn, it.eqSig);
        deps.enqueueDeferredIcons?.(def);
      }
    }

    return { applySingle, restoreAll, sync, findOriginalHostSvg, detectHostIconTarget };
  }

  const api = Object.freeze({
    GOOGLE_COLORS,
    ICON_NAMES,
    ICON_ALIASES,
    ICON_SPECS,
    EXT_ZH_UI_SEL,
    resolveIconName,
    renderGoogleSparkOrbitSvg,
    renderGoogleSparkOrbitDataUri,
    renderIcon,
    createHostIconController,
  });
  return api;
});
