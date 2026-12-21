// Obsidian Prism - Standard 2D Periodic Model Picker Styles & Precision Drawer Motion (v6)
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && typeof module.exports === 'object') module.exports = api;
  if (root && typeof root === 'object') root.__agPeriodic2dStyle = api;
  if (typeof globalThis === 'object' && globalThis) globalThis.__agPeriodic2dStyle = api;
  if (typeof window === 'object' && window) window.__agPeriodic2dStyle = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var STYLE_ID = 'ag-prism-periodic-picker-css';
  var ROOT_ID = 'ag-prism-periodic-picker-root';
  var ROOT_MARKER_ATTR = 'data-ag-prism-periodic-picker';
  var SVG_NS = 'http://www.w3.org/2000/svg';
  var K = '.ag-pp2d-', R = '#' + ROOT_ID, P = R + ' ' + K, C = P + 'cell', A = C + '.is-avail';
  var N = R + '[data-compact="narrow"] ' + K, X = R + '[data-compact="xs"] ' + K, S = R + '[data-short-viewport="1"] ' + K;
  var V = 'var(--p2-', G = 'linear-gradient(', B = 'cubic-bezier(', PN = 'pointer-events:none';
  var TR = 'transparent', IM = ' !important', W = 'rgba(255,255,255,', WV = 'var(--ag-wp-prism-';
  var M_EL = ':is(' + ['shell', 'veil', 'spot', 'well', 'effort-cursor', 'effort-btn', 'cell', 'num', 'ripple', 'aux-btn', 'close-btn'].map(function (c) { return K + c; }).join(',') + ')';
  function noAnim(pre) { return pre + ' ' + M_EL + ',' + pre + ' ' + K + 'veil::before,' + pre + ' ' + K + 'cell::before,' + pre + ' ' + K + 'cell::after'; }
  function M(t, sel) { return R + '[data-motion="' + t + '"]' + (sel || ''); }
  var EL_F = 'fg,prism,sel,sel-bd,glow,rgb'.split(',');
  function elDef(k, fg, pr, s1, s2, sb, gl, rgb) {
    var p = '--p2-el' + k, vs = [fg, pr, G + '158deg,' + s1 + ' 0%,' + s2 + ' 100%) ' + s2, sb, gl, rgb];
    return EL_F.map(function (f, i) { return p + '-' + f + ':' + vs[i] + ';'; }).join('');
  }
  function elMap(z) { return EL_F.map(function (f) { return '--p2-el-' + f + ':' + V + 'el' + z + '-' + f + ');'; }).join(''); }
  function elBind(z) { return A + '[data-z="' + z + '"]{' + elMap(z) + '}'; }
  function followBind(z) { return R + '[data-accent="follow"][data-active-z="' + z + '"]{--p2-cursor:' + V + 'el' + z + '-prism);--p2-active-rgb:' + V + 'el' + z + '-rgb);}'; }
  function shortCss(p) {
    return p + 'shell{min-height:198px;max-height:232px;padding:7px 9px 5px;gap:5px;}' +
      p + 'grid{grid-template-rows:repeat(7,minmax(19px,1fr));gap:1.5px;}' + p + 'well-sub{display:none;}';
  }
  var WP = 'html[data-ag-prism-wallpaper="on"][data-ag-wp-tint="1"] ' + R;
  var WP_FB = ['#38BDF8|56,189,248', '#4F8BFF|79,139,255', '#F0784C|240,120,76', '#9370F8|147,112,248'].map(function (s) { return s.split('|'); });
  function wpElDef(k, i, j, lt) {
    var p = '--p2-el' + k, cm = 'color-mix(in srgb,', a = WV + i + ',' + WP_FB[i][0] + ')', b = WV + j + ',' + WP_FB[j][0] + ')', r = WV + i + '-rgb,' + WP_FB[i][1] + ')';
    var vs = [
      cm + a + (lt ? ' 58%,#0F172A)' : ' 38%,#F8FAFC)'),
      lt ? cm + a + ' 88%,#FFFFFF)' : a,
      G + '158deg,' + cm + a + (lt ? ' 88%,#FFFFFF),' + cm + b + ' 84%,#FFFFFF))' : ' 74%,#0F172A),' + cm + b + ' 62%,#0B1120))'),
      'rgba(' + r + (lt ? ',.76)' : ',.72)'),
      'rgba(' + r + (lt ? ',.22)' : ',.28)'),
      r,
    ];
    return EL_F.map(function (f, idx) { return p + '-' + f + ':' + vs[idx] + ';'; }).join('');
  }
  function wpFam(lt) { return [[1, 0, 1], [2, 0, 3], [6, 1, 2], [10, 2, 3], [18, 3, 0], ['f', 0, 2]].map(function (m) { return wpElDef(m[0], m[1], m[2], lt); }).join(''); }

  var KIT_KEYS = ('float-bg,glass-bg,glass-sheen,glass-bd,glass-shadow,spot-rgb,hairline,float-shadow,fg,sub,aux-idle,dim,blind-fg,blind-num,blind-hover-bg,blind-hover-ring,blind-hover-fg,near1-bg,near1-fg,near1-num,near2-bg,near2-fg,near2-num,rail-line,cursor,focus,aux-accent,lock-dash,lock-dot,lock-fg,hover-wash,idle-bg,idle-hover,idle-bevel').split(',');
  function kitVars(vals) {
    var out = '';
    for (var i = 0; i < KIT_KEYS.length; i += 1) if (vals[i] !== undefined) out += '--p2-' + KIT_KEYS[i] + ':' + vals[i] + ';';
    return out;
  }

  var OBSIDIAN_KIT = kitVars([
    'rgba(16,18,25,0.96)', 'rgba(17,19,27,0.78)', G + '180deg,rgba(214,228,255,0.085) 0%,' + W + '0.015) 28%,rgba(0,0,0,0) 58%)',
    'rgba(218,228,255,0.14)', 'inset 0 1px 0 rgba(235,243,255,0.13),0 22px 48px -16px rgba(0,0,0,0.76),0 4px 14px -4px rgba(0,0,0,0.5)', '186,214,255', 'rgba(218,228,255,0.12)', '0 22px 48px -14px rgba(0,0,0,0.78),0 4px 14px -4px rgba(0,0,0,0.52)',
    '#F1F2F6', '#B4B9C9', '#A6AEBF', '#9CA4B8', '#667088', '#4A5368', 'rgba(210,224,255,0.075)', 'rgba(218,228,255,0.16)', '#DCE6F7',
    'rgba(196,218,255,0.022)', '#9AA9C2', '#7686A1', TR, '#738099', '#566278',
    'rgba(210,224,255,0.13)', '#669DF6', '#60A5FA', '#E08A5B', 'rgba(154,166,184,0.32)', '#7E8A9E', '#6E7A8E',
    'rgba(218,232,255,0.075)', W + '0.042)', W + '0.09)', W + '0.085)'
  ]);
  var WARM_KIT = kitVars([
    'rgba(24,22,19,0.96)', 'rgba(26,24,21,0.80)', G + '180deg,rgba(252,236,214,0.08) 0%,rgba(255,244,228,0.015) 28%,rgba(0,0,0,0) 58%)',
    'rgba(245,232,212,0.145)', 'inset 0 1px 0 rgba(255,244,228,0.12),0 22px 48px -16px rgba(0,0,0,0.78),0 4px 14px -4px rgba(0,0,0,0.52)', '246,222,196', 'rgba(245,232,212,0.13)', '0 22px 48px -14px rgba(0,0,0,0.80),0 4px 14px -4px rgba(0,0,0,0.54)',
    '#F2EFE9', '#C2BBB0', '#B4ACA0', '#A59D90', '#756B60', '#585046', 'rgba(245,230,210,0.075)', 'rgba(245,232,212,0.16)', '#EFE4D8',
    'rgba(245,228,205,0.022)', '#B0A394', '#897C6E', TR, '#82766A', '#665C52',
    'rgba(240,220,196,0.14)', '#D97757', '#E59A6E', '#E08A5B', 'rgba(196,178,158,0.34)', '#9A8B7C', '#807467',
    'rgba(245,232,212,0.072)', 'rgba(245,230,210,0.042)', 'rgba(245,230,210,0.09)', 'rgba(255,244,228,0.085)'
  ]);
  var CRYSTAL_KIT = kitVars([
    'rgba(248,251,255,0.97)', 'rgba(250,252,255,0.80)', G + '180deg,' + W + '0.88) 0%,rgba(244,248,255,0.32) 32%,' + W + '0) 64%)',
    'rgba(15,23,42,0.125)', 'inset 0 1px 0 ' + W + '0.94),0 18px 40px -14px rgba(15,23,42,0.16),0 2px 8px -2px rgba(15,23,42,0.06)', '37,99,235', 'rgba(15,23,42,0.11)', '0 18px 42px -12px rgba(15,23,42,0.20),0 2px 8px -2px rgba(15,23,42,0.08)',
    '#0F172A', '#45556C', '#4D5C73', '#53637A', '#7A889E', '#98A5B9', 'rgba(15,23,42,0.055)', 'rgba(15,23,42,0.13)', '#1E293B',
    'rgba(37,99,235,0.022)', '#4E5D75', '#708097', TR, '#707E95', '#919DB1',
    'rgba(15,23,42,0.12)', '#2563EB', '#2563EB', '#C25929', 'rgba(71,85,105,0.34)', '#64748B', '#68768C',
    'rgba(15,23,42,0.052)', W + '0.72)', W + '0.96)', W + '0.85)'
  ]);
  var ALABASTER_KIT = kitVars([
    'rgba(250,248,242,0.97)', 'rgba(252,250,244,0.82)', G + '180deg,rgba(255,254,250,0.88) 0%,rgba(248,244,234,0.34) 32%,' + W + '0) 64%)',
    'rgba(52,40,26,0.13)', 'inset 0 1px 0 rgba(255,254,250,0.94),0 18px 40px -14px rgba(42,32,20,0.16),0 2px 8px -2px rgba(42,32,20,0.06)', '180,104,52', 'rgba(52,40,26,0.12)', '0 18px 42px -12px rgba(42,32,20,0.20),0 2px 8px -2px rgba(42,32,20,0.08)',
    '#1C1814', '#4E463D', '#564D43', '#5C5349', '#857B6F', '#A59B8E', 'rgba(42,32,20,0.058)', 'rgba(42,32,20,0.14)', '#2A241E',
    'rgba(180,104,52,0.022)', '#5D5246', '#807465', TR, '#7E7468', '#9B9285',
    'rgba(52,40,26,0.13)', '#C25934', '#B45309', '#B54D28', 'rgba(98,88,74,0.34)', '#78716C', '#746C61',
    'rgba(42,32,20,0.054)', 'rgba(255,253,249,0.74)', W + '0.96)', W + '0.86)'
  ]);

  /* 100% Pure ASCII CSS, 0 :has(), Compositor Frosted Glass ::before + Zero-Reflow Transition */
  var PICKER_2D_CSS = [
R + '{position:relative;inset:auto;z-index:24;flex:0 0 auto;width:100%;box-sizing:border-box;display:flex;justify-content:center;align-items:stretch;padding:6px 10px 7px;overflow:visible;isolation:isolate;contain:layout style;font-family:"Inter","SF Pro Display",-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Noto Sans SC",sans-serif;',
OBSIDIAN_KIT,
'--p2-active-rgb:90,148,248;--p2-spot-alpha:0.095;--p2-spot-mid:0.030;--p2-veil-alpha:0.13;--p2-sheen:' + W + '0.34);--p2-cur-glow:0.32;',
'--p2-el-ey:0.36;--p2-el-ex:0.14;--p2-el-hey:0.58;--p2-el-hex:0.28;--p2-sel-facet:' + W + '0.44);--p2-sel-sheen:' + W + '0.18);',
elDef(1, '#93DCFD', '#38BDF8', '#1E9CE0', '#0B6EA8', 'rgba(158,229,255,0.68)', 'rgba(56,189,248,0.36)', '56,189,248'),
elDef(2, '#8CF0D8', '#2DD4BF', '#149E8E', '#0B6B65', 'rgba(140,242,222,0.68)', 'rgba(45,212,191,0.34)', '45,212,191'),
elDef(6, '#B8D4FE', '#5A94F8', '#3D7FF0', '#2152C4', 'rgba(173,209,255,0.68)', 'rgba(90,148,248,0.38)', '90,148,248'),
elDef(10, '#FCD0BA', '#EC7E52', '#E26B3E', '#B4421A', 'rgba(255,202,175,0.68)', 'rgba(236,126,82,0.36)', '236,126,82'),
elDef(18, '#D8C7FE', '#9674F6', '#8660EE', '#5F38C2', 'rgba(220,204,255,0.68)', 'rgba(150,116,246,0.38)', '150,116,246'),
elDef('f', '#CBD5E1', '#669DF6', '#3B82F6', '#2563EB', 'rgba(165,204,255,0.64)', 'rgba(59,130,246,0.30)', '102,157,246'),
'--p2-orch-fg:#EDD6A8;--p2-orch-line:' + G + '90deg,#9B7DF7 0%,#DFA94B 100%);--p2-sel-ink:#FFFFFF;--p2-radius:13px;--p2-cell-r:5px;',
'--p2-open-dur:190ms;--p2-close-dur:165ms;--p2-open-ease:' + B + '0.22,1,0.36,1);--p2-close-ease:' + B + '0.4,0,0.2,1);',
'--p2-cur-dur:150ms;--p2-cur-ease:' + B + '0.2,0,0,1);--p2-cell-dur:120ms;--p2-swap-dur:130ms;}',
'@starting-style{' + R + '[data-open="1"] ' + K + 'shell{opacity:0;transform:translate3d(0,8px,0);}}',
R + '[data-closing="1"]{' + PN + ';}',
P + 'drawer{min-height:0;width:100%;display:flex;justify-content:center;align-items:stretch;}',
M('off') + '{--p2-open-dur:0ms;--p2-close-dur:0ms;--p2-cur-dur:0ms;--p2-cell-dur:0ms;--p2-swap-dur:0ms;transition:none' + IM + ';}',
noAnim(M('off')) + ',html[data-ag-cs-motion="off"] ' + R + ',' + noAnim('html[data-ag-cs-motion="off"] ' + R) + '{transition:none' + IM + ';animation:none' + IM + ';}',
M('off', ' ' + K + 'shell') + '{transform:none' + IM + ';}',
M('off', ' :is(' + K + 'spot,' + K + 'veil,' + K + 'ripple)') + '{display:none' + IM + ';}',
M('subtle') + '{--p2-open-dur:130ms;--p2-close-dur:110ms;--p2-open-ease:ease-out;--p2-close-ease:ease-in;--p2-cur-dur:120ms;--p2-cur-ease:ease-out;--p2-cell-dur:100ms;}',
M('subtle', ' ' + K + 'shell') + '{transform:none;}',
M('subtle', ' :is(' + K + 'spot,' + K + 'veil)') + ',' + M('standard', ' :is(' + K + 'spot,' + K + 'veil)') + '{display:none;}',
M('ultra') + '{--p2-open-dur:230ms;--p2-close-dur:200ms;--p2-open-ease:' + B + '0.22,1,0.36,1);--p2-close-ease:' + B + '0.4,0,0.2,1);--p2-cur-dur:180ms;--p2-cur-ease:' + B + '0.22,1.24,0.36,1);--p2-cell-dur:130ms;--p2-swap-dur:140ms;}',
R + '[data-in-flow="0"]{position:fixed;left:0;right:0;bottom:8px;top:auto;z-index:2147483640;padding:4px 12px 8px;}',
R + '[data-in-flow="0"] ' + K + 'shell{box-shadow:' + V + 'float-shadow),' + V + 'glass-shadow);}',
R + '[data-corners="sharp"]{--p2-radius:4px;--p2-cell-r:2px;}',
R + '[data-corners="soft"]{--p2-radius:16px;--p2-cell-r:7px;}',
R + '[data-kit="warm-dark"]{' + WARM_KIT + '}',
R + '[data-theme="light"]{--p2-spot-alpha:0.095;--p2-spot-mid:0.036;--p2-veil-alpha:0.14;--p2-sheen:' + W + '0.56);--p2-cur-glow:0.20;--p2-el-ey:0.36;--p2-el-ex:0.16;--p2-el-hey:0.58;--p2-el-hex:0.30;' +
  elDef(1, '#0369A1', '#0284C7', '#0EA5E9', '#0369A1', 'rgba(2,132,199,0.74)', 'rgba(2,132,199,0.28)', '2,132,199') +
  elDef(2, '#0F766E', '#0D9488', '#0F9B8E', '#0F6D66', 'rgba(15,118,110,0.74)', 'rgba(13,148,136,0.26)', '13,148,136') +
  elDef(6, '#1D4ED8', '#2563EB', '#3B82F6', '#1D4ED8', 'rgba(29,78,216,0.74)', 'rgba(37,99,235,0.30)', '37,99,235') +
  elDef(10, '#B54715', '#D95D24', '#EA6738', '#C2410C', 'rgba(194,65,12,0.74)', 'rgba(217,93,36,0.28)', '217,93,36') +
  elDef(18, '#5B21B6', '#7C3AED', '#7C3AED', '#5B21B6', 'rgba(91,33,182,0.74)', 'rgba(109,40,217,0.30)', '124,58,237') +
  elDef('f', '#1E40AF', '#2563EB', '#3B82F6', '#1D4ED8', 'rgba(29,78,216,0.70)', 'rgba(37,99,235,0.24)', '37,99,235') +
  '--p2-orch-fg:#5B21B6;--p2-orch-line:' + G + '90deg,#7C3AED 0%,#D97706 100%);}',
R + '[data-kit="crystal-light"]{' + CRYSTAL_KIT + '}',
R + '[data-kit="alabaster-light"]{' + ALABASTER_KIT + elDef(10, '#A84318', '#C25934', '#D96538', '#A8401B', 'rgba(168,64,27,0.74)', 'rgba(194,89,52,0.28)', '194,89,52') + '--p2-orch-line:' + G + '90deg,#7C3AED 0%,#B45309 100%);}',
[1, 2, 6, 10, 18].map(followBind).join('\n'),
R + '[data-accent="follow"][data-active-kind="aux"]{--p2-cursor:' + V + 'aux-accent);--p2-active-rgb:224,138,91;}',
R + '[data-accent="follow"][data-theme="light"][data-active-kind="aux"]{--p2-active-rgb:194,89,41;}',
R + '[data-accent="cobalt"]{--p2-cursor:#3B82F6;--p2-focus:#3B82F6;--p2-aux-accent:#3B82F6;--p2-active-rgb:59,130,246;}',
R + '[data-accent="iris"]{--p2-cursor:#8B5CF6;--p2-focus:#8B5CF6;--p2-aux-accent:#8B5CF6;--p2-active-rgb:139,92,246;}',
R + '[data-accent="amber"]{--p2-cursor:#D97706;--p2-focus:#F59E0B;--p2-aux-accent:#D97706;--p2-active-rgb:217,119,6;}',
R + '[data-accent="mono"][data-theme="dark"]{--p2-cursor:#E2E8F0;--p2-cur-glow:0.18;--p2-focus:#CBD5E1;--p2-aux-accent:#E2E8F0;--p2-orch-fg:#F4F6FA;--p2-orch-line:' + G + '90deg,#E2E8F0 0%,#94A3B8 100%);--p2-sel-ink:#0F172A;--p2-sel-facet:' + W + '0.72);--p2-sel-sheen:' + W + '0.22);--p2-active-rgb:218,224,234;}',
R + '[data-accent="mono"][data-theme="dark"] ' + K + 'cell.is-avail{--p2-el-fg:#D8DCE4;--p2-el-prism:#CBD5E1;--p2-el-sel:' + G + '158deg,#F1F4F8 0%,#C9CFD9 100%);--p2-el-sel-bd:#F8FAFC;--p2-el-glow:rgba(226,232,240,0.22);--p2-el-rgb:214,218,226;}',
R + '[data-accent="mono"][data-theme="light"]{--p2-cursor:#1E293B;--p2-cur-glow:0.12;--p2-focus:#334155;--p2-aux-accent:#1E293B;--p2-orch-fg:#0F172A;--p2-orch-line:' + G + '90deg,#475569 0%,#0F172A 100%);--p2-sel-ink:#F8FAFC;--p2-active-rgb:30,41,59;}',
R + '[data-accent="mono"][data-theme="light"] ' + K + 'cell.is-avail{--p2-el-fg:#1E293B;--p2-el-prism:#334155;--p2-el-sel:' + G + '158deg,#475569 0%,#1E293B 100%);--p2-el-sel-bd:#0F172A;--p2-el-glow:rgba(15,23,42,0.18);--p2-el-rgb:30,41,59;}',
P + 'shell{position:relative;isolation:isolate;width:min(100%,760px);min-height:248px;max-height:296px;margin:0;box-sizing:border-box;display:flex;flex-direction:column;gap:9px;padding:12px 12px 9px;background:' + TR + ';border:1px solid ' + V + 'glass-bd);border-radius:' + V + 'radius);box-shadow:' + V + 'glass-shadow);color:' + V + 'fg);overflow:visible;opacity:0;transform:translate3d(0,8px,0);transition:opacity ' + V + 'open-dur) ' + V + 'open-ease),transform ' + V + 'open-dur) ' + V + 'open-ease);}',
P + 'shell::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;' + PN + ';transform:translateZ(0);contain:layout style paint;background-color:' + V + 'glass-bg);background-image:' + V + 'glass-sheen);backdrop-filter:blur(20px) saturate(145%);-webkit-backdrop-filter:blur(20px) saturate(145%);}',
'html[data-ag-cs-perf-mode="performance"] ' + P + 'shell::before,html[data-ag-cs-perf-mode="eco"] ' + P + 'shell::before,html[data-ag-cs-motion="off"] ' + P + 'shell::before,' + M('off', ' ' + K + 'shell::before') + '{backdrop-filter:none' + IM + ';-webkit-backdrop-filter:none' + IM + ';background-color:' + V + 'float-bg);}',
R + '[data-open="1"] ' + K + 'shell{opacity:1;transform:translate3d(0,0,0);}',
R + '[data-closing="1"] ' + K + 'shell{opacity:0;transform:translate3d(0,6px,0);transition-duration:' + V + 'close-dur);transition-timing-function:' + V + 'close-ease);}',
P + 'veil{display:none;position:absolute;inset:0;border-radius:inherit;overflow:hidden;z-index:3;' + PN + ';}',
P + 'veil::before{content:"";position:absolute;inset:0;opacity:0;transform:translateX(-100%);background:' + G + '108deg,' + TR + ' 18%,rgba(' + V + 'active-rgb),' + V + 'veil-alpha)) 48%,' + W + '0.06) 54%,' + TR + ' 82%);}',
M('ultra', '[data-enter="1"] ' + K + 'veil') + '{display:block;}',
M('ultra', '[data-enter="1"] ' + K + 'veil::before') + '{animation:agPp2dVeil 240ms ' + B + '0.18,0.85,0.32,1) both;}',
P + 'spot{display:none;position:absolute;inset:0;border-radius:inherit;z-index:1;' + PN + ';opacity:' + V + 'spot-op,0);transition:opacity 180ms ease;background:radial-gradient(156px circle at ' + V + 'mx,50%) ' + V + 'my,50%),rgba(' + V + 'spot-rgb),' + V + 'spot-alpha)) 0%,rgba(' + V + 'spot-rgb),' + V + 'spot-mid)) 46%,' + TR + ' 74%);}',
M('ultra', '[data-spot="1"] ' + K + 'spot') + '{display:block;}',
P + 'grid{position:relative;z-index:2;display:grid;grid-template-columns:repeat(18,minmax(0,1fr));grid-template-rows:repeat(7,minmax(27px,1fr));gap:2.5px;flex:1 1 auto;min-height:0;align-items:stretch;}',
P + 'well{grid-column:3 / 13;grid-row:1 / 4;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;padding:4px 14px;min-width:0;min-height:0;text-align:center;border:none;background:' + TR + ';}',
M('standard', ' ' + K + 'well.is-swap-a') + ',' + M('ultra', ' ' + K + 'well.is-swap-a') + '{animation:agPp2dSwapA ' + V + 'swap-dur) ' + B + '0.2,0,0,1) both;}',
M('standard', ' ' + K + 'well.is-swap-b') + ',' + M('ultra', ' ' + K + 'well.is-swap-b') + '{animation:agPp2dSwapB ' + V + 'swap-dur) ' + B + '0.2,0,0,1) both;}',
P + 'well-title{max-width:100%;font-size:14.5px;font-weight:640;line-height:1.25;letter-spacing:-0.015em;font-feature-settings:"chws" 1;color:' + V + 'fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
P + 'well-sub{max-width:100%;font-size:11px;font-weight:450;line-height:1.65;letter-spacing:0.005em;color:' + V + 'sub);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
P + 'effort-row{display:flex;align-items:center;justify-content:center;gap:6px;margin-top:4px;min-height:23px;max-width:100%;}',
P + 'effort-row[hidden],' + P + 'effort-bar[hidden],' + P + 'effort-note[hidden]{display:none;}',
P + 'effort-bar{position:relative;display:inline-flex;align-items:center;gap:3px;padding:0 2px 3px;border:none;border-bottom:1px solid ' + V + 'rail-line);background:' + TR + ';max-width:100%;}',
P + 'effort-cursor{position:absolute;left:0;bottom:-1px;height:2px;width:0;border-radius:1px;background:' + V + 'cursor);box-shadow:0 0 8px rgba(' + V + 'active-rgb),' + V + 'cur-glow));opacity:0;' + PN + ';transform:translateX(0);transition:transform ' + V + 'cur-dur) ' + V + 'cur-ease),width ' + V + 'cur-dur) ' + V + 'cur-ease),opacity 110ms ease,background-color 140ms ease;}',
P + 'effort-bar[data-cursor-ready="1"] ' + K + 'effort-cursor{opacity:1;}',
P + 'effort-btn{position:relative;appearance:none;border:none;background:' + TR + ';color:' + V + 'sub);font-family:inherit;font-size:11px;font-weight:500;line-height:1.25;padding:2px 9px 3px;border-radius:4px;cursor:pointer;white-space:nowrap;transition:color ' + V + 'cell-dur) ease;}',
P + 'effort-btn:hover{color:' + V + 'fg);}',
P + 'effort-btn.is-active{color:' + V + 'fg);font-weight:640;}',
P + 'effort-bar:not([data-cursor-ready="1"]) ' + K + 'effort-btn.is-active::after{content:"";position:absolute;left:5px;right:5px;bottom:-3px;height:2px;border-radius:1px;background:' + V + 'cursor);}',
P + 'effort-note{font-size:10.5px;font-weight:450;line-height:1.65;color:' + V + 'dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;}',
C + '{position:relative;appearance:none;margin:0;padding:1px;min-width:0;min-height:0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;border-radius:' + V + 'cell-r);background:' + TR + ';border:1px solid ' + TR + ';color:' + V + 'blind-fg);font-family:inherit;cursor:default;user-select:none;-webkit-user-select:none;transition:background-color ' + V + 'cell-dur) ease,border-color ' + V + 'cell-dur) ease,color ' + V + 'cell-dur) ease,transform ' + V + 'cell-dur) ease,box-shadow ' + V + 'cell-dur) ease;}',
C + '.is-blind:hover{background:' + V + 'blind-hover-bg);box-shadow:inset 0 0 0 1px ' + V + 'blind-hover-ring);color:' + V + 'blind-hover-fg);}',
C + '.is-blind:hover ' + K + 'num{color:' + V + 'sub);}',
M('ultra', ' ' + K + 'cell.is-blind[data-near="1"]') + '{background:' + V + 'near1-bg);color:' + V + 'near1-fg);}',
M('ultra', ' ' + K + 'cell.is-blind[data-near="1"] ' + K + 'num') + '{color:' + V + 'near1-num);}',
M('ultra', ' ' + K + 'cell.is-blind[data-near="2"]') + '{background:' + V + 'near2-bg);color:' + V + 'near2-fg);}',
M('ultra', ' ' + K + 'cell.is-blind[data-near="2"] ' + K + 'num') + '{color:' + V + 'near2-num);}',
P + 'num{position:absolute;top:2px;left:3px;font-family:var(--ag-cs-mono-stack,"JetBrains Mono","SF Mono",Consolas,ui-monospace,monospace);font-size:7.5px;font-weight:550;line-height:1;color:' + V + 'blind-num);font-variant-numeric:tabular-nums;' + PN + ';letter-spacing:-0.02em;transition:color ' + V + 'cell-dur) ease,opacity ' + V + 'cell-dur) ease;}',
P + 'sym{font-size:10.5px;font-weight:560;line-height:1;margin-top:4px;' + PN + ';letter-spacing:-0.01em;}',
A + '{' + elMap('f') + 'cursor:pointer;overflow:hidden;background:' + V + 'idle-bg);border-style:solid;border-width:1px;border-top-color:rgba(' + V + 'el-rgb),' + V + 'el-ey));border-bottom-color:rgba(' + V + 'el-rgb),' + V + 'el-ey));border-left-color:rgba(' + V + 'el-rgb),' + V + 'el-ex));border-right-color:rgba(' + V + 'el-rgb),' + V + 'el-ex));box-shadow:inset 0 1px 0 ' + V + 'idle-bevel);color:' + V + 'el-fg);}',
[1, 2, 6, 10, 18].map(elBind).join('\n'),
M('ultra', '[data-enter="1"] ' + K + 'cell.is-avail') + '{animation:agPp2dCrystalIn 175ms ' + B + '0.22,1,0.36,1) ' + V + 'stagger,0ms) both;}',
A + '::before{content:"";position:absolute;left:20%;right:20%;bottom:1.5px;height:1.5px;border-radius:1px;background:' + V + 'el-prism);opacity:0.85;' + PN + ';transition:opacity ' + V + 'cell-dur) ease,left ' + V + 'cell-dur) ease,right ' + V + 'cell-dur) ease;}',
A + '::after{content:"";position:absolute;inset:-4px -60%;' + PN + ';opacity:0;transform:translateX(-110%) skewX(-24deg);background:' + G + '90deg,' + TR + ',' + V + 'sheen) 50%,' + TR + ');}',
M('ultra', ' ' + K + 'cell.is-avail.is-sheen::after') + '{animation:agPp2dSheen 280ms ' + B + '0.2,0.8,0.3,1) both;}',
M('standard', ' :is(' + K + 'cell.is-avail,' + K + 'aux-btn).is-press') + ',' + M('ultra', ' :is(' + K + 'cell.is-avail,' + K + 'aux-btn).is-press') + '{animation:agPp2dPress 220ms ' + B + '0.22,0.9,0.34,1) both;}',
P + 'ripple{position:absolute;left:50%;top:50%;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:999px;' + PN + ';background:radial-gradient(circle,' + W + '0.38) 0%,rgba(' + V + 'el-rgb,' + V + 'active-rgb)),0.44) 44%,' + TR + ' 72%);animation:agPp2dRipple 320ms ' + B + '0.16,0.82,0.28,1) forwards;}',
A + ' ' + K + 'num{color:currentColor;opacity:0.78;font-size:8.5px;}',
A + ' ' + K + 'sym{font-size:12px;font-weight:680;margin-top:4px;}',
A + ':hover{background:' + V + 'idle-hover);border-top-color:rgba(' + V + 'el-rgb),' + V + 'el-hey));border-bottom-color:rgba(' + V + 'el-rgb),' + V + 'el-hey));border-left-color:rgba(' + V + 'el-rgb),' + V + 'el-hex));border-right-color:rgba(' + V + 'el-rgb),' + V + 'el-hex));transform:translateY(-0.5px);}',
M('subtle', ' ' + K + 'cell.is-avail:hover') + ',' + M('off', ' ' + K + 'cell.is-avail:hover') + '{transform:none;}',
A + ':hover::before{opacity:1;left:12%;right:12%;}',
A + '.is-selected{background:' + G + '180deg,' + V + 'sel-sheen) 0%,' + W + '0.03) 34%,' + TR + ' 36%),' + V + 'el-sel);border-color:' + V + 'el-sel-bd);color:' + V + 'sel-ink);box-shadow:inset 0 1px 0 ' + V + 'sel-facet),inset 0 2px 5px ' + W + '0.14),inset 0 -1px 0 rgba(0,0,0,0.18),0 4px 14px -3px ' + V + 'el-glow);}',
A + '.is-selected::before{left:22%;right:22%;bottom:1.5px;opacity:0.90;background:' + W + '0.72);}',
R + '[data-accent="mono"][data-theme="dark"] ' + K + 'cell.is-avail.is-selected::before{background:rgba(15,23,42,0.42);}',
A + '.is-selected ' + K + 'num{opacity:0.92;}',
C + '.is-orch-locked{background:' + TR + ';border:1px dashed ' + V + 'lock-dash);color:' + V + 'lock-fg);opacity:0.60;cursor:not-allowed;box-shadow:none;}',
C + '.is-orch-locked::after{content:"";position:absolute;top:2.5px;right:2.5px;width:3.5px;height:3.5px;border-radius:999px;background:' + V + 'lock-dot);' + PN + ';}',
P + 'aux-rail{position:relative;z-index:2;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:7px;flex:0 0 auto;min-height:25px;}',
P + 'aux-rail::before{content:"";position:absolute;top:0;left:4px;right:4px;height:1px;background:' + G + '90deg,' + TR + ',' + V + 'hairline) 14%,' + V + 'hairline) 86%,' + TR + ');' + PN + ';}',
P + 'aux-list{display:flex;align-items:center;gap:4px;min-width:0;flex:1 1 auto;overflow-x:auto;scrollbar-width:none;}',
P + 'aux-list::-webkit-scrollbar{display:none;}',
P + 'aux-btn{position:relative;overflow:hidden;appearance:none;flex:0 0 auto;height:23px;padding:0 7px;border-radius:5px;display:inline-flex;align-items:center;gap:4px;box-sizing:border-box;background:' + TR + ';border:none;color:' + V + 'aux-idle);font-family:inherit;font-size:10.5px;font-weight:500;line-height:1.25;cursor:pointer;white-space:nowrap;transition:color ' + V + 'cell-dur) ease,background-color ' + V + 'cell-dur) ease;}',
P + 'aux-btn:hover:not(.is-orch-locked){color:' + V + 'fg);background:' + V + 'hover-wash);}',
P + 'aux-btn.is-selected{color:' + V + 'fg);font-weight:620;background:' + V + 'hover-wash);}',
P + 'aux-btn.is-selected::before{content:"";position:absolute;left:7px;right:7px;bottom:0;height:1.5px;border-radius:1px;background:' + V + 'aux-accent);' + PN + ';}',
P + 'aux-btn.is-orch-latched{color:' + V + 'orch-fg);font-weight:620;background:' + V + 'hover-wash);}',
P + 'aux-btn.is-orch-latched::before{content:"";position:absolute;left:7px;right:7px;bottom:0;height:1.5px;border-radius:1px;background:' + V + 'orch-line);' + PN + ';}',
P + 'aux-btn.is-orch-locked{background:' + TR + ';border:none;border-radius:0;color:' + V + 'lock-fg);opacity:0.56;padding-right:12px;cursor:not-allowed;}',
P + 'aux-btn.is-orch-locked::before{content:"";position:absolute;left:6px;right:10px;bottom:1px;height:0;border-bottom:1px dashed ' + V + 'lock-dash);' + PN + ';}',
P + 'aux-btn.is-orch-locked::after{content:"";position:absolute;top:5px;right:4px;width:3px;height:3px;border-radius:999px;background:' + V + 'lock-dot);' + PN + ';}',
P + 'aux-meta{display:flex;align-items:center;flex:0 0 auto;}',
P + 'close-btn{appearance:none;width:22px;height:22px;padding:0;border-radius:5px;border:1px solid ' + TR + ';background:' + TR + ';color:' + V + 'sub);display:inline-flex;align-items:center;justify-content:center;cursor:pointer;transition:background-color 110ms ease,color 110ms ease;}',
P + 'close-btn:hover{background:' + V + 'hover-wash);color:' + V + 'fg);}',
R + ' :is(' + ['cell', 'effort-btn', 'aux-btn', 'close-btn'].map(function (c) { return K + c; }).join(',') + '):focus-visible{outline:2px solid ' + V + 'focus);outline-offset:1px;z-index:2;}',
N + 'shell,' + X + 'shell{padding:9px 9px 7px;gap:6px;}',
N + 'grid,' + X + 'grid{gap:1.5px;}',
N + 'num,' + X + 'num{display:none;}',
N + 'sym{margin-top:0;font-size:9.5px;}',
N + 'cell.is-avail ' + K + 'sym{margin-top:0;font-size:10.5px;}',
N + 'well{padding:2px 8px 3px;}',
R + '[data-compact="xs"]{padding:4px 6px 5px;}',
X + 'shell{min-height:218px;padding:8px 7px 6px;gap:5px;}',
X + 'grid{gap:1.5px;grid-template-rows:repeat(7,minmax(22px,1fr));}',
X + 'cell{padding:0;}',
X + 'sym{margin-top:0;font-size:8.8px;letter-spacing:-0.02em;}',
X + 'cell.is-avail ' + K + 'sym{margin-top:0;font-size:9.5px;}',
X + 'well{padding:1px 4px 2px;gap:2px;}',
X + 'well-title{font-size:12.5px;}',
X + 'well-sub{font-size:10px;}',
X + 'effort-row{margin-top:2px;min-height:20px;}',
X + 'effort-bar{gap:2px;}',
X + 'effort-btn{font-size:10px;padding:2px 6px 2px;}',
X + 'aux-list{gap:2px;}',
X + 'aux-btn{font-size:10px;height:21px;padding:0 5px;}',
shortCss(S),
'@keyframes agPp2dVeil{0%{opacity:0;transform:translateX(-85%);}35%{opacity:1;}100%{opacity:0;transform:translateX(105%);}}',
'@keyframes agPp2dCrystalIn{0%{opacity:0.42;transform:translateY(3px) scale(0.96);}100%{opacity:1;transform:translateY(0) scale(1);}}',
'@keyframes agPp2dPress{0%{transform:scale(1);}38%{transform:scale(0.93);}100%{transform:scale(1);}}',
'@keyframes agPp2dRipple{0%{opacity:0.85;transform:scale(0.5);}100%{opacity:0;transform:scale(4.6);}}',
'@keyframes agPp2dSheen{0%{opacity:0;transform:translateX(-110%) skewX(-24deg);}35%{opacity:0.95;}100%{opacity:0;transform:translateX(135%) skewX(-24deg);}}',
['A', 'B'].map(function (k) { return '@keyframes agPp2dSwap' + k + '{0%{opacity:0.68;transform:translateY(2.5px);}100%{opacity:1;transform:translateY(0);}}'; }).join('\n'),
'@media (max-height:360px){' + shortCss(P) + '}',
'.ag-pp-hold-ring{position:fixed;' + PN + ';z-index:2147483645;box-sizing:border-box;}',
'.ag-pp-hold-ring svg{display:block;width:100%;height:100%;overflow:visible;}',
'.ag-pp-mini-keycap{position:relative;display:inline-flex;align-items:center;justify-content:center;gap:0.5px;height:16px;padding:0 5px;margin:0 3px 0 0;border-radius:4px;box-sizing:border-box;flex:0 0 auto;background:var(--mk-bg,' + W + '0.045));color:var(--mk-fg,var(--secondary-foreground,#C8D0DF));border:1px solid var(--mk-border,rgba(218,228,255,0.19));box-shadow:none;font-family:var(--ag-cs-mono-stack,"JetBrains Mono","SF Mono",Consolas,ui-monospace,monospace);font-size:9.5px;font-weight:600;line-height:1;vertical-align:middle;' + PN + ';user-select:none;-webkit-user-select:none;font-variant-numeric:tabular-nums;letter-spacing:0.015em;}',
'.ag-pp-mk-z{position:relative;font-size:8.5px;font-weight:600;line-height:1;opacity:0.78;letter-spacing:0.01em;}',
'.ag-pp-mk-z:empty{display:none;}',
'.ag-pp-mk-sym{position:relative;font-size:10px;font-weight:660;line-height:1;letter-spacing:0.015em;}',
'html[data-ag-pp-holding="1"] [role="tooltip"],html[data-ag-pp-open="1"] [role="tooltip"]{opacity:0' + IM + ';visibility:hidden' + IM + ';' + PN + IM + ';}',
'@media (prefers-reduced-motion:reduce){:root:not([data-ag-cs-ignore-rm="1"]) ' + R + ',' + noAnim(':root:not([data-ag-cs-ignore-rm="1"]) ' + R) + '{transition:none' + IM + ';animation:none' + IM + ';}}',
WP + '{--p2-spot-rgb:' + WV + '0-rgb,186,214,255);--p2-cursor:' + WV + '0,#669DF6);--p2-focus:' + WV + '1,#60A5FA);--p2-active-rgb:' + WV + '0-rgb,79,139,255);--p2-orch-line:' + G + '90deg,' + WV + '0,#A78BFA),' + WV + '1,#60A5FA) 52%,' + WV + '2,#EAB308));--p2-wp-bar:' + G + '90deg,' + WV + '0,#669DF6),' + WV + '1,#9B72CB),' + WV + '2,#EA4335),' + WV + '3,#FBBC04));' + wpFam(false) + '}',
WP + '[data-theme="light"]{--p2-spot-rgb:' + WV + '0-rgb,37,99,235);--p2-cursor:' + WV + '0,#2563EB);--p2-focus:' + WV + '1,#2563EB);--p2-active-rgb:' + WV + '0-rgb,37,99,235);' + wpFam(true) + '}',
WP + ' ' + K + 'spot{background:radial-gradient(156px circle at ' + V + 'mx,50%) ' + V + 'my,50%),rgba(' + V + 'spot-rgb),' + V + 'spot-alpha)),rgba(' + WV + '1-rgb,' + V + 'spot-rgb)),' + V + 'spot-mid)) 46%,' + TR + ' 74%);}',
WP + ' ' + K + 'cell.is-avail:not(.is-selected){background:' + G + '162deg,rgba(' + V + 'el-rgb),.11),rgba(' + V + 'el-rgb),.03)),' + V + 'idle-bg);}',
WP + '[data-theme="light"] ' + K + 'cell.is-avail:not(.is-selected){background:' + G + '162deg,rgba(' + V + 'el-rgb),.09),rgba(' + V + 'el-rgb),.025)),' + V + 'idle-bg);}',
WP + ' ' + K + 'cell.is-avail:not(.is-selected):hover{box-shadow:inset 0 1px 0 #FFFFFF38,0 0 10px -2px ' + V + 'el-glow);}',
WP + ' ' + K + 'cell.is-avail:not(.is-selected):hover::before{background:' + V + 'wp-bar);}',
  ].join('\n');

  function buildPicker2dCss() { return PICKER_2D_CSS; }

  function safeRemove(n) {
    if (!n) return;
    if (typeof n.remove === 'function') n.remove();
    else if (n.parentNode && typeof n.parentNode.removeChild === 'function') n.parentNode.removeChild(n);
    else if (n.parentElement && typeof n.parentElement.removeChild === 'function') n.parentElement.removeChild(n);
  }
  function setStyleVar(el, prop, val) {
    if (!el || !el.style) return;
    if (val === null || val === undefined || val === '') {
      if (typeof el.style.removeProperty === 'function') el.style.removeProperty(prop); else delete el.style[prop];
      return;
    }
    if (typeof el.style.setProperty === 'function') el.style.setProperty(prop, String(val)); else el.style[prop] = String(val);
  }
  function mkEl(doc, tag, cls, txt) {
    var el = doc.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined && txt !== null) el.textContent = String(txt);
    return el;
  }
  function mkSvg(doc, tag, attrs) {
    var el = typeof doc.createElementNS === 'function' ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag);
    if (attrs) { var ks = Object.keys(attrs); for (var i = 0; i < ks.length; i += 1) el.setAttribute(ks[i], String(attrs[ks[i]])); }
    return el;
  }
  function markPeriodicOwnedRoot(el) {
    if (!el || typeof el !== 'object') return el;
    if (typeof el.setAttribute === 'function') {
      el.setAttribute('data-ag-no-i18n', ''); el.setAttribute('data-ag-owned', '1'); el.setAttribute('translate', 'no');
      el.setAttribute('data-no-translate', '1'); el.setAttribute('data-ag-localization-skip', 'true');
      el.setAttribute('data-agy-no-translate', 'true'); el.setAttribute('data-antigravity-zh-skip', '1');
    }
    if (el.classList && typeof el.classList.add === 'function') { if (!el.classList.contains('notranslate')) el.classList.add('notranslate'); }
    else if (!/(?:^|\s)notranslate(?:\s|$)/.test(String(el.className || ''))) el.className = el.className ? el.className + ' notranslate' : 'notranslate';
    return el;
  }
  function ensureStyles(doc) {
    if (!doc) return null;
    var ex = typeof doc.getElementById === 'function' ? doc.getElementById(STYLE_ID) : null;
    if (ex) {
      if (ex.getAttribute && ex.getAttribute('data-p2d') !== '6') { ex.textContent = PICKER_2D_CSS; ex.setAttribute('data-p2d', '6'); }
      return ex;
    }
    var st = doc.createElement('style');
    st.id = STYLE_ID; st.setAttribute('id', STYLE_ID); st.setAttribute('data-p2d', '6'); st.textContent = PICKER_2D_CSS;
    var t = doc.head || doc.documentElement;
    if (t && typeof t.appendChild === 'function') t.appendChild(st);
    return st;
  }
  function cleanupUiResiduals(doc) {
    if (!doc) return;
    try {
      var de = doc.documentElement;
      if (de && typeof de.removeAttribute === 'function') { de.removeAttribute(ROOT_MARKER_ATTR); de.removeAttribute('data-ag-pp-open'); de.removeAttribute('data-ag-pp-holding'); }
    } catch (e) {}
    try {
      if (typeof doc.getElementById === 'function') { safeRemove(doc.getElementById(STYLE_ID)); safeRemove(doc.getElementById(ROOT_ID)); }
      if (typeof doc.querySelectorAll === 'function') {
        var list = doc.querySelectorAll('#' + STYLE_ID + ', #' + ROOT_ID + ', .ag-pp-hold-ring, .ag-pp-mini-keycap');
        for (var i = 0; i < list.length; i += 1) safeRemove(list[i]);
      }
    } catch (e2) {}
  }

  var cachedComputedThemeByDoc = typeof WeakMap === 'function' ? new WeakMap() : null;
  function invalidateComputedThemeCache(doc) { if (cachedComputedThemeByDoc && doc && typeof doc === 'object') cachedComputedThemeByDoc.delete(doc); }

  function detectLightDarkMode(doc, rt) {
    try {
      var de = doc && doc.documentElement;
      if (de && typeof de.getAttribute === 'function') {
        var ex = de.getAttribute('data-ag-cs-theme') || de.getAttribute('data-theme') || '';
        if (ex === 'light' || ex === 'dark') return ex;
      }
      if (de && de.classList && typeof de.classList.contains === 'function') {
        if (de.classList.contains('light') && !de.classList.contains('dark')) return 'light';
        if (de.classList.contains('dark')) return 'dark';
      }
      if (cachedComputedThemeByDoc && doc && typeof doc === 'object') {
        var hit = cachedComputedThemeByDoc.get(doc);
        if (hit === 'light' || hit === 'dark') return hit;
      }
      if (rt && typeof rt.getComputedStyle === 'function' && (doc.body || de)) {
        var bg = rt.getComputedStyle(doc.body || de).backgroundColor || '';
        var m = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)/i.exec(bg);
        if (m && (m[4] === undefined || parseFloat(m[4]) > 0.1)) {
          var res = 0.299 * Number(m[1]) + 0.587 * Number(m[2]) + 0.114 * Number(m[3]) > 145 ? 'light' : 'dark';
          if (cachedComputedThemeByDoc) cachedComputedThemeByDoc.set(doc, res);
          return res;
        }
      }
      var fb = rt && typeof rt.matchMedia === 'function' && rt.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
      if (cachedComputedThemeByDoc && doc && typeof doc === 'object') cachedComputedThemeByDoc.set(doc, fb);
      return fb;
    } catch (e) { return 'dark'; }
  }

  function resolvePrismThemeProfile(doc, rt) {
    var de = doc && doc.documentElement;
    var ga = function (a) { try { return de && typeof de.getAttribute === 'function' ? de.getAttribute(a) || '' : ''; } catch (e) { return ''; } };
    var rawP = ga('data-ag-cs-palette').toLowerCase();
    var palette = rawP === 'warm' || rawP === 'claude' || rawP === 'host' || rawP === 'obsidian' ? rawP : 'obsidian';
    var theme = detectLightDarkMode(doc, rt), isLight = theme === 'light';
    var lightPreset = ga('data-ag-cs-light-preset').toLowerCase() === 'alabaster' ? 'alabaster' : 'crystal';
    var rawA = ga('data-ag-cs-accent').toLowerCase();
    var accent = rawA === 'cobalt' || rawA === 'iris' || rawA === 'amber' || rawA === 'mono' || rawA === 'follow' ? rawA : 'follow';
    var rawC = ga('data-ag-cs-corners').toLowerCase();
    var corners = rawC === 'sharp' || rawC === 'soft' ? rawC : 'balanced';
    var isWarm = palette === 'warm' || palette === 'claude';
    var kitId = isLight ? (isWarm || lightPreset === 'alabaster' ? 'alabaster-light' : 'crystal-light') : (isWarm ? 'warm-dark' : 'obsidian-dark');
    var primaryHex = accent === 'cobalt' ? (isLight ? '#2563EB' : '#669DF6') : accent === 'iris' ? (isLight ? '#7C3AED' : '#A58AF8') : accent === 'amber' ? (isLight ? '#D97706' : '#F2B84B') : accent === 'mono' ? (isLight ? '#334155' : '#D4D7E0') : kitId === 'warm-dark' ? '#D97757' : kitId === 'alabaster-light' ? '#B45309' : kitId === 'crystal-light' ? '#2563EB' : '#669DF6';
    return { id: kitId, theme: theme, isLight: isLight, palette: palette, lightPreset: lightPreset, accent: accent, isMono: accent === 'mono', corners: corners, primaryHex: primaryHex };
  }

  function resolveEffectiveMotion(doc, rt) {
    try {
      var de = doc && doc.documentElement;
      var ga = function (a) { return de && typeof de.getAttribute === 'function' ? String(de.getAttribute(a) || '').trim().toLowerCase() : ''; };
      var rawM = ga('data-ag-cs-motion'), perf = ga('data-ag-cs-perf-mode'), ignoreRm = ga('data-ag-cs-ignore-rm') === '1';
      var sysRm = Boolean(rt && typeof rt.matchMedia === 'function' && rt.matchMedia('(prefers-reduced-motion: reduce)').matches);
      if (rawM === 'off' || (sysRm && !ignoreRm)) return 'off';
      var tier = rawM === 'subtle' || rawM === 'standard' || rawM === 'ultra' ? rawM : 'standard';
      if ((perf === 'performance' || perf === 'eco') && (tier === 'standard' || tier === 'ultra')) return 'subtle';
      return tier;
    } catch (e) { return 'standard'; }
  }

  function isReducedMotion(doc, rt) { return resolveEffectiveMotion(doc, rt) === 'off'; }

  return {
    STYLE_ID: STYLE_ID, ROOT_ID: ROOT_ID, ROOT_MARKER_ATTR: ROOT_MARKER_ATTR, PICKER_2D_CSS: PICKER_2D_CSS,
    buildPicker2dCss: buildPicker2dCss, safeRemove: safeRemove, setStyleVar: setStyleVar, mkEl: mkEl, mkSvg: mkSvg,
    markPeriodicOwnedRoot: markPeriodicOwnedRoot, ensureStyles: ensureStyles, cleanupUiResiduals: cleanupUiResiduals,
    invalidateComputedThemeCache: invalidateComputedThemeCache, detectLightDarkMode: detectLightDarkMode,
    resolvePrismThemeProfile: resolvePrismThemeProfile, resolveEffectiveMotion: resolveEffectiveMotion,
    isReducedMotion: isReducedMotion,
  };
});
