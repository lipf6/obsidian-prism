(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.__agPrismCapsuleSkin = factory();
})(globalThis, function () {
  'use strict';

  const C = {
    mono: ['475569 94a3b8 cbd5e1', '334155 475569 64748b'],
    iris: ['5b21b6 8b5cf6 c084fc', '5b21b6 7c3aed a855f7'],
    amber: ['92400e f59e0b fcd34d', '92400e d97706 ea580c'],
    cobalt: ['1b49b2 3186ff 5cc6fc', '1d4ed8 2563eb 0284c7'],
    critical: ['c75714 f59e0b ffdb47', '7c3aed ea580c f59e0b'],
  };

  const WP_EVENT = 'ag-prism-wp-vars-updated';
  const WP_ATTRS = Object.freeze(['data-ag-wp-live', 'data-ag-wp-tint']);
  const OFF = Object.freeze({ on: false, sig: 'off', base: null, glow: null, hex: null, f32: null });
  const cache = new WeakMap(), FN_TYPE = 'function', SPAN_TAG = 'span', WARN_ATTR = 'data-warn', CACHE_KEY = 'cache';
  const isN = (v) => typeof v === 'number' && Number.isFinite(v), isS = (v) => typeof v === 'string', isFn = (v) => typeof v === FN_TYPE, mx = Math.max, mn = Math.min, rd = Math.round, formatDecimal = (v, n = 1) => v.toFixed(n);
  const gA = (e, k) => e?.getAttribute?.(k), sA = (e, k, v) => e?.setAttribute?.(k, String(v)), rA = (e, k) => e?.removeAttribute?.(k);
  const cl = (n) => mx(0, mn(255, rd(n)));
  const toHex = (c) => '#' + c.map((n) => cl(n).toString(16).padStart(2, '0')).join('');
  const toF32 = (c) => new Float32Array([cl(c[0]) / 255, cl(c[1]) / 255, cl(c[2]) / 255]);

  const parseRgb = (raw) => {
    if (typeof raw !== 'string') return null;
    const s = raw.trim();
    if (!s) return null;
    if (s[0] === '#') {
      const h = s.slice(1), n = h.length;
      const x = n === 3 || n === 4 ? h.replace(/./g, '$&$&') : n === 6 || n === 8 ? h : '';
      const v = x ? parseInt(x.slice(0, 6), 16) : NaN;
      return Number.isFinite(v) ? [(v >> 16) & 255, (v >> 8) & 255, v & 255] : null;
    }
    const m = s.match(/^(?:rgba?\s*\(\s*)?(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)[,\s]+(\d+(?:\.\d+)?)/i);
    return m ? [cl(+m[1]), cl(+m[2]), cl(+m[3])] : null;
  };

  const liveOf = (h) => (h && (typeof h.hasAttribute === 'function' ? h.hasAttribute(WP_ATTRS[0]) : gA(h, WP_ATTRS[0]) != null) ? (gA(h, WP_ATTRS[0]) || '1') : '');
  const isWpActive = (d) => Boolean(liveOf(d?.documentElement) && gA(d?.documentElement, WP_ATTRS[1]) !== '0');
  const invalidateWpCache = (d) => { const r = cache.get(d || (typeof document !== 'undefined' ? document : null)); if (r) r.d = 1; };

  const SPECS = ['prism-0,vibrant,vibrant-hex', 'prism-1,prism-0,vibrant', 'glow-0,prism-2,prism-0', 'glow-1,prism-1', 'glow-2,prism-2'];
  const pick = (st, spec) => {
    if (!st) return null;
    const gp = isFn(st.getPropertyValue);
    for (const k of spec.split(',')) {
      for (const sfx of k.endsWith('-hex') ? [''] : ['-rgb', '']) {
        try { const p = parseRgb(gp ? st.getPropertyValue('--ag-wp-' + k + sfx) : st['--ag-wp-' + k + sfx]); if (p) return p; } catch {}
      }
    }
    return null;
  };

  const readWpVialState = (doc, win) => {
    const d = doc || (typeof document !== 'undefined' ? document : null), h = d?.documentElement;
    if (!h) return OFF;
    const lv = liveOf(h), tt = gA(h, WP_ATTRS[1]) ?? '';
    let r = cache.get(d);
    if (r && !r.d && r.lv === lv && r.tt === tt) return r.v;
    if (!r) cache.set(d, r = { d: 1, lv: '', tt: '', v: OFF });
    r.lv = lv; r.tt = tt; r.d = 0;
    if (!lv || tt === '0') return (r.v = OFF);

    const o = SPECS.map((sp) => pick(h.style, sp));
    if (o.some((x) => !x)) {
      const gcs = (win || d.defaultView || (typeof window !== 'undefined' ? window : null))?.getComputedStyle || (typeof getComputedStyle === FN_TYPE ? getComputedStyle : null);
      if (isFn(gcs)) {
        try { const cs = gcs(h); for (let i = 0; i < 5; i++) if (!o[i]) o[i] = pick(cs, SPECS[i]); } catch {}
      }
    }
    const base = o[0] || o[2], g0 = o[2] || base;
    if (!base || !g0) return (r.v = OFF);
    const b1 = o[1] || base, g1 = o[3] || g0, g2 = o[4] || g1, hex = [toHex(base), toHex(b1), toHex(g0)];
    return (r.v = Object.freeze({
      on: true, sig: hex.join('') + toHex(g1) + toHex(g2), base, glow: [g0, g1, g2], hex,
      f32: { base: toF32(base), g0: toF32(g0), g1: toF32(g1), g2: toF32(g2) },
    }));
  };

  const palette = (dark, theme, accent, critical, doc, win) => {
    if (doc) { const wp = readWpVialState(doc, win); if (wp.on) return wp.hex.slice(); }
    const tone = critical ? 'critical' : accent === 'follow' ? (theme === 'warm' ? 'amber' : 'cobalt') : accent;
    return (C[tone] || C.cobalt)[dark ? 0 : 1].split(' ').map((x) => '#' + x);
  };

  const hostPal = (dark, theme, accent, critical, fill, doc, win) => {
    const wp = readWpVialState(doc, win);
    const k1 = wp.on ? wp.hex : palette(dark, theme, accent, 0);
    const cs = wp.on ? wp.hex : (critical ? palette(dark, theme, accent, 1) : k1);
    const ti = wp.on ? 0 : 1;
    return [cs, [k1[0], k1[1], k1[2], k1[ti] + (dark ? '29' : '1f'), cs[ti], Math.max(0, Math.min(100, (fill || 0) * 100)).toFixed(1) + '%'], wp.on];
  };

  const bindWp = (win, doc, fn) => {
    if (!win?.addEventListener) return () => {};
    const h = () => { invalidateWpCache(doc); fn(); };
    win.addEventListener(WP_EVENT, h);
    return () => { try { win.removeEventListener(WP_EVENT, h); } catch {} };
  };

  const isDark = (host, doc) => {
    const s = gA(host, 'data-pulse-theme') || gA(doc?.documentElement, 'data-ag-cs-theme') || host?.style?.getPropertyValue?.('--pulse-scheme')?.trim?.();
    if (s === 'light' || s === 'dark') return s === 'dark';
    return !/(?:^|\s)(?:theme-light|light-theme|light)(?:\s|$)/.test([doc?.body, doc?.documentElement].map((e) => gA(e, 'class')).join(' '));
  };

  const DIAG = 'linear-gradient(-45deg,rgba(8,10,16,.44) 25%,$t 25% 50%,rgba(8,10,16,.44) 50% 75%,$t 75%)';
  const wpCss = ('@keyframes pv-wp-pulse{0%,100%{$b0 0 0 1px var(--w1),0 0 8px -2px var(--w2)}50%{$b0 0 0 1.25px $mvar(--em) 88%,#fff),0 0 15px -1px var(--w2)}}$w{--w1:$mvar(--em) 74%,#fff);--w2:$mvar(--em) 62%,$t);--w3:$mvar(--em) 42%,$t);--wg:linear-gradient(90deg,var(--g0),var(--ac) 58%,var(--em));--wd:' + DIAG + '}$w .pv-cb>i{background:var(--wg)}$w .pv-btn::before{background:var(--em);$b0 0 6px var(--w2)}$w .pv-btn[data-mode="bar"]::before{background:var(--g0)}$w :is(.pv-btn:hover,.pv-btn[data-mode="bar"],.group-trigger:hover,select:hover){border-color:var(--w3)}$w :is(.pv-btn:hover,.pv-btn[data-mode="bar"]){background:$mvar(--g0) 18%,$t)}$w .pv-th{background:var(--w1);$b0 0 5px var(--w2)}$w .pv-cmp{border-color:var(--w1);background:var(--wd) 0 0/8px 8px,$mvar(--g0) 24%,$t);color:var(--w1);$b0 0 10px -2px var(--w2)}$w .pv-cmp:hover{background:var(--wd) 0 0/8px 8px,var(--w3)}$c #context-percent,$w .pv-hd strong[data-warn="1"]{color:var(--w1);text-shadow:0 0 10px var(--w2)}$c :is(#context-ring,.pv-cb,.pv-cmp,.pv-well),$w .pv-bw[data-warn="1"] .pv-trk{$b0 0 0 1px var(--w1),0 0 10px -1px var(--w2);animation:pv-wp-pulse 1.5s ease-in-out infinite}$c .pv-cb>i{background:var(--wd) 0 0/7px 7px,var(--wg)}$w .pv-bw[data-warn="1"] .pv-seg{background-image:var(--wd),linear-gradient(#fff4,$t 78%);background-size:8px 8px,100% 100%}$c .pv-well{border:1px solid var(--w3);border-radius:calc(var(--cr,10px) - 2px)}:host(:is([data-pv-motion="off"],[data-pv-motion="subtle"])) $s{animation:none!important}@media (prefers-reduced-motion:reduce){:host(:not([data-pv-ignore-rm="1"])) $s{animation:none!important}}')
    .replace(/\$m/g, 'color-mix(in srgb,')
    .replace(/\$t/g, 'transparent')
    .replace(/\$b/g, 'box-shadow:')
    .replace(/\$w/g, ':host([data-pv-wp="1"])')
    .replace(/\$c/g, ':host([data-pv-wp="1"][data-pv-crit="1"])')
    .replace(/\$s/g, ':is(.pv-trk,.pv-cmp,.pv-well,#context-ring,.pv-cb)');

  const CAP = '#context-ring{display:inline-block!important;position:relative;width:18px!important;height:5px!important;flex:none;border-radius:999px!important;overflow:hidden;box-shadow:inset 0 1px 1.5px #0006;transform:none!important;transition:none!important;will-change:auto!important;background:var(--pulse-track,#94a3b840)!important}#context-ring::after{content:"";position:absolute;inset:0 auto 0 0;height:100%;border-radius:inherit;background:linear-gradient(90deg,var(--capsule-base),var(--capsule-tint))!important;width:var(--capsule-fill)}';
  const WCAP = '#context-ring{box-shadow:0 0 0 1px var(--capsule-em),0 0 8px -1px var(--capsule-tint)!important}#context-ring::after{background:' + DIAG.replace(/\$t/g, 'transparent') + ' 0 0/7px 7px,linear-gradient(90deg,var(--capsule-base),var(--capsule-tint),var(--capsule-em))!important}';

  const TIER_CSS = [
    '[hidden]{display:none!important}:host{--e:cubic-bezier(.22,1,.36,1);--pt-c:var(--pv-tint,var(--pulse-ring,#3186ff))}',
    '.bar{transition:gap .28s var(--e)}.bar>:is(.chip,.dot){overflow:hidden;white-space:nowrap;max-width:132px;opacity:1;transform-origin:right;transition:max-width .28s var(--e),opacity .17s ease-out,padding .28s var(--e),margin .28s var(--e),gap .28s var(--e),transform .28s var(--e),background .16s,border-color .22s,box-shadow .22s}',
    '.bar>[data-card="cache"]{max-width:240px}.bar>[data-card="context"]{max-width:136px}.bar>.dot{max-width:16px}',
    ':where(.bar>.chip>*:not(.context-ring):not(svg)){overflow:hidden;white-space:nowrap;max-width:108px;flex-shrink:0;opacity:1;transform-origin:right;transition:max-width .28s var(--e),opacity .17s ease-out,margin .28s var(--e),padding .28s var(--e),transform .28s var(--e)}',
    '.context-ring{transition:transform .28s var(--e)}.context-ring[data-anim="1"]{will-change:transform}',
    ':host(:not([data-show-tok="1"])[data-t~="1"]) :is(.cache-total,.sub-badge,[data-card="cache"] .dim,.countdown),:host([data-t~="4"]) [data-card="context"] .context-label,:host([data-t~="5"]) [data-card="context"]>:not(.context-ring){max-width:0!important;flex-shrink:1!important;opacity:0!important;margin:0!important;padding:0!important;transform:scale(.9) translateX(4px);pointer-events:none!important}',
    ':host(:not([data-show-speed="1"])[data-t~="1"]) .bar>:is([data-card="speed"],.dot),:host([data-t~="4"]) .bar>:is([data-card="speed"],[data-card="ttft"]),:host([data-t~="2"]) .bar>[data-card="cache"],:host([data-t~="3"]) .bar>:is([data-card="week"],[data-card="five"]){max-width:0!important;min-width:0!important;flex-shrink:1!important;opacity:0!important;padding:0!important;margin:0!important;gap:0!important;border:0!important;transform:scale(.9) translateX(4px);pointer-events:none!important}',
    ':host(:not([data-show-speed="1"])[data-t~="1"]) .bar>[data-card="speed"]::before,:host([data-t~="4"]) .bar>[data-card="speed"]::before,:host([data-t~="4"]) .bar>[data-card="ttft"]::before,:host([data-t~="2"]) .bar>[data-card="cache"]::before,:host([data-t~="3"]) .bar>[data-card="week"]::before,:host([data-t~="3"]) .bar>[data-card="five"]::before,:host([data-t~="3"]) .bar>[data-card="context"]::before,:host([data-no-q="1"][data-t~="1"]) .bar>[data-card="cache"]::before,:host([data-no-q="1"][data-t~="2"]) .bar>[data-card="context"]::before{opacity:0!important;content:none!important}',
    ':host([data-t~="3"]) .bar>[data-card="context"],:host([data-no-q="1"][data-t~="1"]) .bar>[data-card="cache"],:host([data-no-q="1"][data-t~="2"]) .bar>[data-card="context"]{margin-left:0!important}:host([data-t~="3"]) .bar{gap:0}',
    ':host([data-t~="5"]) [data-card="context"]{width:28px!important;min-width:28px!important;height:28px!important;padding:0!important;gap:0!important;border-radius:999px!important;justify-content:center!important;background:color-mix(in srgb,var(--pt-c) 9%,transparent);border:1px solid color-mix(in srgb,var(--pt-c) 28%,rgba(148,163,184,.28))}',
    ':host([data-t~="5"]) [data-card="context"]:is(:hover,[aria-expanded="true"]){background:color-mix(in srgb,var(--pt-c) 17%,transparent);border-color:color-mix(in srgb,var(--pt-c) 48%,rgba(148,163,184,.4));box-shadow:0 0 10px -2px color-mix(in srgb,var(--pt-c) 45%,transparent)}',
    ':host([data-t~="5"][data-pv-wp="1"][data-pv-crit="1"]) [data-card="context"]{border-color:var(--em,var(--pt-c));box-shadow:0 0 11px -1px color-mix(in srgb,var(--pt-c) 64%,transparent)}',
    ':host([data-pv-wp="1"][data-pv-crit="1"]) .track>i{background:linear-gradient(-45deg,rgba(8,10,16,.44) 25%,transparent 25% 50%,rgba(8,10,16,.44) 50% 75%,transparent 75%) 0 0/7px 7px,linear-gradient(90deg,var(--g0),var(--pt-c),var(--em))}',
    ':host([data-t~="5"]) .context-ring{transform:scale(1.27)}:host(:is([data-pv-motion="off"],[data-pv-resizing="1"])) :is(.bar,.bar *){transition:none!important}@media (prefers-reduced-motion:reduce){:host(:not([data-pv-ignore-rm="1"])) :is(.bar,.bar *){transition:none!important}}',
  ].join('');

  const SHADOW_BASE_CSS = [
    ':host,*,::before,::after{box-sizing:border-box}:host,.bar,.chip{display:inline-flex;align-items:center}',
    ':host{--ch:#dae2f0db;--mu:#94a0b6b8;--f:#eef1f7;--pv-tint:#3186ff;flex:0 0 auto;position:relative;font:11px/16px Inter,system-ui,-apple-system,"Segoe UI",sans-serif;font-variant-numeric:tabular-nums;color:var(--ch);user-select:none;z-index:20}',
    ':host([data-pv-light="1"]){--ch:#1e293b;--mu:#475569;--f:#0f172a;--pv-tint:#2563eb;--pv-w1:#d97706;--pv-w2:#dc2626}',
    ':host([hidden]),.sub-badge[hidden],:host(:not([data-wide="1"]):not([data-show-tok="1"])) .sub-badge,.card[hidden],.footnote[hidden],.footnote:empty,:host([data-layout="blocked"])>.bar{display:none!important}',
    ':host([data-layout="blocked"]){position:fixed!important;left:-9999px!important;top:-9999px!important;width:0!important;height:0!important;margin:0!important;padding:0!important;overflow:hidden!important;visibility:hidden!important;pointer-events:none!important}',
    '.bar{gap:2px;flex:none}.bar .chip{flex:none;white-space:nowrap;gap:3.5px;height:24px;padding:0 5px;border:0;border-radius:5px;background:transparent;color:var(--ch);font:inherit;line-height:16px;font-size:11px;cursor:pointer;overflow:visible;font-variant-numeric:tabular-nums;transition:background .15s,color .15s}',
    '.bar .chip:is(:hover,[aria-expanded="true"]){background:rgba(255,255,255,.05);color:var(--f)}:host([data-pv-light="1"]) .bar .chip:is(:hover,[aria-expanded="true"]){background:rgba(15,23,42,.05)}',
    '.bar .chip strong{font-weight:600}.bar .chip[data-warn="1"] strong,dd[data-warn="1"]{color:var(--pv-w1,#f59e0b)}.bar .chip[data-warn="2"] strong,dd[data-warn="2"]{color:var(--pv-w2,#f87171)}',
    '.chip svg{width:12px;height:12px;stroke:currentColor;stroke-width:1.5;fill:none;opacity:.75;flex:none}.bar .chip .dim{color:var(--mu);opacity:.66;font-size:9.5px}',
    '.bar .chip :is([data-i18n="cache"],[data-i18n="five"],[data-i18n="week"],[data-i18n="ttft"]){opacity:.62}.bar .chip[data-card="speed"]>span:last-child{opacity:.66;font-size:10px}',
    ':host(:not(.icons-only)) :is(.chip[data-card="speed"]>:is(svg,.rounds),.chip[data-card="cache"]>svg:first-child,.chip[data-card="context"]>.context-label){display:none!important}',
    ':host(:not(.icons-only):not([data-show-tok="1"])) .chip[data-card="cache"]>:is(.cache-total,.dim){display:none!important}',
    ':host([data-show-tok="1"]:not(.icons-only)) .bar .chip[data-card="cache"]>:is(.cache-total,.sub-badge:not([hidden])){display:inline!important}',
    ':host([data-show-tok="1"]:not([data-hide-cache="1"]):not(.icons-only)) .bar .chip[data-card="cache"]>.dim{display:inline!important}',
    ':host([data-hide-cache="1"]) .chip[data-card="cache"]>:is([data-i18n="cache"],#cache-rate,.dim){display:none!important}',
    ':host(:not(.icons-only)) .bar .chip:not([hidden])~.chip:not([hidden]){position:relative;margin-left:6px}',
    ':host(:not(.icons-only)) .bar .chip:not([hidden])~.chip:not([hidden])::before{content:"\\00b7";position:absolute;left:-4px;top:50%;transform:translate(-50%,-50%);color:var(--mu);opacity:.32;pointer-events:none}',
    '.sub-badge{font-size:10px;opacity:.82;color:var(--em,var(--primary,#38bdf8));font-weight:500;margin-right:2px}',
    '.context-ring{width:11px;height:11px;border-radius:50%;background:conic-gradient(var(--pv-tint,#3186ff) var(--used-angle,36deg),rgba(148,163,184,.28) 0);display:inline-block;position:relative;flex:none}',
    '.context-ring::after{content:"";position:absolute;inset:2.2px;border-radius:50%;background:var(--card,#141720)}:host([data-pv-light="1"]) .context-ring::after{background:var(--card,#f8fafc)}',
    '.card{position:absolute;right:0;left:auto;bottom:calc(100% + 10px);width:min(304px,calc(100vw - 24px));padding:12px 13px;border-radius:10px;border:1px solid rgba(148,163,184,.22);background:var(--card,#12151ef5);color:var(--foreground,#eef1f7);box-shadow:0 16px 40px rgba(0,0,0,.36);z-index:9999}',
    '.card::after{content:"";position:absolute;left:0;right:0;top:100%;height:12px}:host([data-t~="4"]) .card{right:-84px;width:min(296px,calc(100vw - 32px))}',
    '.heading{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:11px;font-weight:600;margin-bottom:6px}.heading>span:first-child{white-space:nowrap}',
    '#context-summary{display:block;font-size:13px;font-weight:600;margin-bottom:2px}#context-tokens{margin:0 0 8px;font-size:11px;opacity:.76}',
    '.track{height:5px;border-radius:999px;background:rgba(148,163,184,.18);overflow:hidden;margin:6px 0 10px}.track>i{display:block;height:100%;width:0%;border-radius:999px;background:linear-gradient(90deg,var(--g0,#2563eb),var(--pv-tint,#38bdf8))}',
    'dl{display:grid;grid-template-columns:auto 1fr;gap:4px 10px;margin:8px 0;font-size:11px}dt{opacity:.64}dd{margin:0;text-align:right;font-weight:500;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.footnote{margin:6px 0 0;font-size:10px;opacity:.58}',
  ].join('');

  const RM_CSS = '.route-mm{color:#f59e0b;background:rgba(245,158,11,.15);border:1px solid rgba(245,158,11,.36);border-radius:4px;padding:0 3px;margin-left:2px;font:600 9.5px/1.25 var(--ui,inherit);display:inline-flex;align-items:center;flex:none}:host([data-pv-light="1"]) .route-mm{color:#b45309;background:rgba(217,119,6,.12);border-color:rgba(180,83,9,.32)}.route-mm[hidden]{display:none!important}#context-model[data-mismatch="1"]{color:var(--wn,#f59e0b)}:host([data-pv-light="1"]) #context-model[data-mismatch="1"]{color:var(--pv-w1,#b45309)}';
  const SHADOW_CSS = SHADOW_BASE_CSS + RM_CSS + TIER_CSS;

  const FB_ROWS = {
    'zh-CN': '缓存|吞吐速率|首字延迟|最近速率|上下文窗口|当前模型|已用|剩余|代理|5h|周|5h 配额|周配额|累计|当前使用本地 Gemini API Key',
    'zh-TW': '快取|吞吐速率|首字延遲|最近速率|上下文視窗|目前模型|已用|剩餘|代理|5h|週|5h 額度|週額度|累計|目前使用本機 Gemini API Key',
    en: 'Cache|Throughput|TTFT|Latest Rate|Context Window|Active Model|used|free| sub|5h|Wk|5h Quota|Weekly Quota|avg|Using local Gemini API Key',
    ja: 'キャッシュ|スループット|初回応答|最新速度|コンテキスト|現在のモデル|使用|残り| サブ|5h|週|5h 枠|週間枠|累計|ローカル Gemini API Key を使用中',
    ko: '캐시|처리 속도|첫 토큰 지연|최근 속도|컨텍스트 창|현재 모델|사용|여유| 서브|5h|주|5h 할당|주간 할당|누적|로컬 Gemini API Key 사용 중',
    es: 'Caché|Rendimiento|TTFT|Velocidad rec.|Ventana de ctx|Modelo activo|usado|libre| sub|5h|Sem|Cuota 5h|Cuota sem.|acum.|Usando API Key local de Gemini',
    fr: 'Cache|Débit|TTFT|Dernier débit|Fenêtre ctx|Modèle actif|utilisé|libre| sous|5h|Heb|Quota 5h|Quota hebdo|cum.|Clé API Gemini locale active',
    de: 'Cache|Durchsatz|TTFT|Akt. Rate|Kontextfenster|Aktives Modell|belegt|frei| Sub|5h|W|5h-Kontingent|Wochenkontingent|ges.|Lokaler Gemini-API-Key aktiv',
    tr: 'Önbellek|Verim|TTFT|Son Hız|Bağlam|Aktif Model|dolu|boş| alt|5h|Hf|5s Kota|Haftalık Kota|ort.|Yerel Gemini API Key etkin',
    vi: 'Cache|Thông lượng|TTFT|Tốc độ gần nhất|Khung ngữ cảnh|Mô hình chạy|đã dùng|trống| phụ|5h|Tuần|Quota 5h|Quota tuần|TB|Đang dùng Gemini API Key cục bộ',
    'pt-BR': 'Cache|Vazão|TTFT|Taxa recente|Janela de ctx|Modelo ativo|usado|livre| sub|5h|Sem|Cota 5h|Cota sem.|méd.|Usando API Key local do Gemini',
  };

  const FB_I18N = Object.fromEntries(
    Object.entries(FB_ROWS).map(([lk, s]) => {
      const r = s.split('|');
      return [lk, {
        cache: r[0], speedHeading: r[1], ttft: r[2], latestRate: r[3], ctxHeading: r[4], curModel: r[5],
        fiveShort: r[9], weekShort: r[10], fiveQuota: r[11], weekQuota: r[12], cum: r[13], apiKeyHint: r[14],
        summary: (p, rem) => `${p}% ${r[6]} · ${rem}% ${r[7]}`,
        agents: (n) => `${n}${r[8]}`,
      }];
    })
  );

  const WP_VARS = ['--g0', '--ac', '--em', '--pv-tint'];
  const syncAttr = (el, k, v) => { if (gA(el, k) !== v) sA(el, k, v); };
  const syncHostSkin = (host, doc, win) => {
    const de = doc?.documentElement;
    if (!host || !de) return;
    const th = gA(de, 'data-ag-cs-theme');
    if (th === 'light') syncAttr(host, 'data-pv-light', '1');
    else if (th === 'dark' && gA(host, 'data-pv-light') === '1') rA(host, 'data-pv-light');
    for (const k of ['resizing', 'ignore-rm']) {
      if (gA(de, 'data-ag-cs-' + k) === '1') syncAttr(host, 'data-pv-' + k, '1');
      else if (gA(host, 'data-pv-' + k) != null) rA(host, 'data-pv-' + k);
    }
    const wp = readWpVialState(doc, win), st = host.style, br = gA(host, 'data-pv-mode');
    if (wp?.on) {
      syncAttr(host, 'data-pv-wp', '1');
      if (!br && st?.setProperty) WP_VARS.forEach((p, i) => st.setProperty(p, wp.hex[i === 3 ? 0 : i]));
    } else if (wp && !br) {
      if (gA(host, 'data-pv-wp') != null) rA(host, 'data-pv-wp');
      if (st?.removeProperty) WP_VARS.forEach((p) => st.removeProperty(p));
    }
  };

  const HIST_SYM = Symbol.for('agPrism.historyHook');
  const hookHistory = (w, fn) => {
    const h = w?.history, P = 'pushState', R = 'replaceState', ps = h?.[P], rs = h?.[R];
    if (!h || (!isFn(ps) && !isFn(rs))) return null;
    let hk = w[HIST_SYM];
    const ok = hk && (!isFn(ps) || ps === hk.wrapPush) && (!isFn(rs) || rs === hk.wrapReplace);
    if (!ok) {
      const oP = isFn(ps) ? ps : null, oR = isFn(rs) ? rs : null;
      const em = () => { for (const cb of [...hk.listeners]) try { cb(); } catch {} };
      const mkW = (o) => function () { const r = o.apply(this, arguments); em(); return r; };
      hk = { origPush: oP, origReplace: oR, wrapPush: oP ? mkW(oP) : null, wrapReplace: oR ? mkW(oR) : null, listeners: new Set() };
      try { oP && (h[P] = hk.wrapPush); oR && (h[R] = hk.wrapReplace); } catch { return null; }
      w[HIST_SYM] = hk;
    }
    hk.listeners.add(fn);
    return () => {
      hk.listeners.delete(fn);
      if (!hk.listeners.size) {
        try {
          if (hk.origPush && h[P] === hk.wrapPush) h[P] = hk.origPush;
          if (hk.origReplace && h[R] === hk.wrapReplace) h[R] = hk.origReplace;
        } catch {}
        if (w[HIST_SYM] === hk) delete w[HIST_SYM];
      }
    };
  };

  const sOpt = (e, k, v) => (v ? sA(e, k, v) : rA(e, k));
  const routeTip = (rm, sm, me, fb = '—') => ((rm || sm || me) ? `Selected: ${sm || fb} | Routed: ${rm || fb}${me ? ` (${me})` : ''}` : '');
  const sT = (e, v) => { const s = String(v); if (e && e.textContent !== s) e.textContent = s; };
  const wLvl = (e, r) => (r <= 0.15 ? sA(e, WARN_ATTR, '2') : r <= 0.35 ? sA(e, WARN_ATTR, '1') : rA(e, WARN_ATTR));
  const fmtTok = (n) => (!isN(n) || n < 0 ? '—' : n >= 1e6 ? `${formatDecimal(n / 1e6).replace(/\.0$/, '')}M` : n >= 1e3 ? `${rd(n / 1e3)}K` : String(rd(n)));
  const qRt = (r) => { const ms = typeof r === 'number' ? (r > 1e11 ? r : r * 1e3) : Date.parse(r || ''); return isN(ms) ? ms : NaN; };
  const qEta = (r) => {
    const d0 = qRt(r) - Date.now();
    if (!isN(d0) || d0 <= 0) return '';
    const s = mx(1, rd(d0 / 1e3)), d = (s / 86400) | 0, h = ((s % 86400) / 3600) | 0;
    return d ? `${d}d${h}h` : h ? `${h}h${((s % 3600) / 60) | 0}m` : `${mx(1, (s / 60) | 0)}m`;
  };
  const qWin = (b) => {
    if (!b || typeof b !== 'object' || b.available === false || b.disabled) return null;
    const t = b.resetAt ?? b.resetTime, ms = qRt(t);
    if (b.expired || (isN(ms) && ms <= Date.now())) return { r: 1, t };
    const n = +(b.remaining ?? b.remainingFraction);
    return isN(n) ? { r: mx(0, mn(1, n)), t } : null;
  };
  const readQuotaWindow = (group, winKey, legacyKey) => qWin(group?.windows?.[winKey] || group?.[legacyKey]);
  const hasQWin = (g) => !!(readQuotaWindow(g, '5h', 'fiveHour') || readQuotaWindow(g, 'weekly', 'weekly'));
  const Q_CL = /claude|anthropic|gpt|openai/i, Q_GM = /gemini|google|neon|carbon|hydrogen|argon|helium|orchestrator|wtu/i;
  const qKind = (g) => {
    if (!g || typeof g !== 'object') return 'other';
    const w = g.windows, m = (s) => (Q_CL.test(s) ? 'claude' : Q_GM.test(s) ? 'gemini' : '');
    return m([g.id, g.groupId, g.name, g.label, g.displayName, w?.['5h']?.id || g.fiveHour?.id, w?.weekly?.id || g.weekly?.id].join(' '))
      || (g.description && m(g.description)) || 'other';
  };
  const chooseQuotaGroupFallback = (groups, model) => {
    const list = Array.isArray(groups) ? groups.filter((g) => g && typeof g === 'object') : [];
    if (!list.length) return null;
    const byK = (k) => list.find((g) => qKind(g) === k), ms = String(model || '').toLowerCase();
    const pickG = /claude|anthropic|sonnet|opus|haiku|gpt|openai|\bo[134]\b/.test(ms) ? byK('claude')
      : /gemini|carbon|hydrogen|neon|argon|helium|orchestrator|pro|flash/.test(ms) ? byK('gemini') : null;
    return pickG || list.find(hasQWin) || byK('gemini') || list[0];
  };
  const resolveQuotaGroup = (gs, m, w) => {
    if (!Array.isArray(gs) || !gs.length) return null;
    const uc = w?.__agCsUsageCore;
    if (uc?.chooseQuotaGroup) try { const hit = uc.chooseQuotaGroup(gs, m); if (hit) return hit; } catch {}
    return chooseQuotaGroupFallback(gs, m);
  };

  const cfm = new WeakMap();
  const clearCardFit = (c) => {
    cfm.delete(c);
    const s = c?.style;
    if (s?.removeProperty) for (const p of ['margin-right', 'max-width']) s.removeProperty(p);
    else if (s) s.marginRight = s.maxWidth = '';
  };
  const fitCardPopup = (it, c, win, convSel) => {
    const s = c?.style;
    if (!it || !c || c.hidden || !it.host || !s?.setProperty) return;
    const hr = it.host.getBoundingClientRect?.();
    if (!hr || (!hr.width && !hr.left && !hr.right)) return;
    const mr = parseFloat(s.getPropertyValue?.('margin-right')) || 0;
    const be = it.host.closest?.(convSel + ',[data-main-content-body],[data-side-panel-body],.surface-composer-card') || it.anc;
    const br = be?.getBoundingClientRect?.(), cr = c.getBoundingClientRect?.(), vw = Number(win?.innerWidth) || 0;
    const isT4 = /(?:^|\s)4(?:\s|$)/.test(gA(it.host, 'data-t') || ''), hb = !!(br && br.width > 0);
    const minL = mx(8, (hb ? br.left : 0) + 8), maxR = mn(vw > 0 ? vw - 8 : 9e4, (hb ? br.right : (vw || 9e4)) - 8);
    if (maxR <= minL) return;
    const av = rd(mx(200, maxR - minL)), rawW = cr && cr.width > 0 ? cr.width : 0, meta = cfm.get(c);
    const cap = isT4 ? (vw > 0 ? mn(296, mx(0, vw - 32)) : 296) : (vw > 0 ? mn(304, mx(0, vw - 24)) : 304);
    const uw = rawW ? (meta?.mw > 0 && rawW >= meta.mw - 1 ? (meta.t4 !== isT4 ? cap : mx(rawW, meta.uw || cap)) : rawW) : cap;
    const cw = mn(uw, av), uR = rawW ? cr.left + rawW + mr : hr.right + (isT4 ? 84 : 0), nL = uR - cw;
    const tL = mx(minL, mn(nL, maxR - cw)), wM = rd(nL - tL);
    cfm.set(c, { mw: av, uw, t4: isT4 });
    s.setProperty('max-width', av + 'px', 'important');
    if (Math.abs(wM) > 1) s.setProperty('margin-right', wM + 'px', 'important');
    else s.removeProperty?.('margin-right');
  };

  const mkFbEl = (doc, tag, attrs, kids) => {
    const el = doc.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null) continue;
        if (k === 'text') sT(el, v);
        else if (k === 'cls') el.className = String(v);
        else if (k === 'hidden') el.hidden = !!v;
        else sA(el, k, v);
      }
    }
    if (kids) for (const c of kids) if (c) el.appendChild(c);
    return el;
  };
  const applyFbLabels = (sr, str) => {
    if (!sr || !str) return;
    for (const n of sr.querySelectorAll?.('[data-fb-i18n]') || []) { const k = gA(n, 'data-fb-i18n'); if (k && isS(str[k])) sT(n, str[k]); }
  };
  const createFallbackDom = (doc, hostAttrs, str) => {
    const E = (t, a, k) => mkFbEl(doc, t, a, k), S = (a, k) => E(SPAN_TAG, a, k), host = E('div', hostAttrs);
    if (!isFn(host.attachShadow)) return null;
    const sr = host.attachShadow({ mode: 'open' }), DI = 'data-i18n', FBI = 'data-fb-i18n', C2 = 'context-';
    sr.appendChild(E('style', { text: SHADOW_CSS }));
    const S0 = (id) => E('strong', { id, text: '—' });
    const btn = (c, k, ex) => E('button', { type: 'button', cls: 'chip', 'data-card': c, 'aria-expanded': 'false', ...ex }, k);
    const dl = (rs) => E('dl', null, rs.flatMap(([k, id]) => [E('dt', { [FBI]: k, text: str[k] }), E('dd', { id, text: '—' })]));
    const qC = (k, k2, id) => btn(k, [S({ [DI]: k, [FBI]: k2, text: str[k2] }), S0(id)], { hidden: true });
    const fC = qC('five', 'fiveShort', 'five-balance'), wC = qC('week', 'weekShort', 'week-balance');
    const sC = btn('speed', [S({ cls: 'rounds dim', id: 'rounds', text: '—' }), S0('tps'), S({ cls: 'dim', text: 'tok/s' })]);
    const tC = btn('ttft', [S({ [DI]: 'ttft', text: 'TTFT' }), S0('ttft-val')], { hidden: true });
    const cC = btn(CACHE_KEY, [S({ cls: 'cache-total', id: 'cache-total', text: '—' }), S({ cls: 'sub-badge', id: 'subagent-badge', hidden: true, text: '' }), S({ cls: 'dim', text: '·' }), S({ [DI]: CACHE_KEY, [FBI]: CACHE_KEY, text: str.cache }), S0('cache-rate')]);
    const xC = btn('context', [S({ cls: C2 + 'ring', id: C2 + 'ring' }), S({ cls: C2 + 'label dim', [DI]: 'contextShort', text: 'Ctx' }), S0(C2 + 'percent'), S({ cls: 'route-mm', id: C2 + 'route-mm', hidden: true, 'aria-hidden': 'true', text: '\u26a1' })]);
    const sD = E('section', { cls: 'card', id: 'speed-card', hidden: true }, [E('div', { cls: 'heading' }, [S({ [FBI]: 'speedHeading', text: str.speedHeading })]), dl([['ttft', 'ttft'], ['latestRate', 'latest-rate']])]);
    const xD = E('section', { cls: 'card ' + C2 + 'card', id: C2 + 'card', hidden: true }, [
      E('div', { cls: 'heading' }, [S({ [FBI]: 'ctxHeading', text: str.ctxHeading })]),
      S0(C2 + 'summary'), E('p', { id: C2 + 'tokens', text: '—' }),
      E('div', { cls: 'track', id: C2 + 'track' }, [E('i', { id: C2 + 'fill' })]),
      dl([['curModel', C2 + 'model'], ['fiveQuota', C2 + 'five-quota'], ['weekQuota', C2 + 'week-quota'], ['speedHeading', C2 + 'speed'], [CACHE_KEY, C2 + CACHE_KEY]]),
      E('p', { cls: 'footnote', id: C2 + 'note', hidden: true }),
    ]);
    [E('div', { cls: 'bar' }, [fC, wC, sC, tC, cC, xC]), sD, xD].forEach((n) => sr.appendChild(n));
    return { host, sr, fC, wC, sC, tC, cC, xC, sD, xD };
  };

  const paintFallbackDom = (it, sn, clr, opts) => {
    const { win, str, mSet, qm, isLe, cardOpen } = opts;
    const sr = it.sr, fbEl = it.host, sp = sn?.speed || {}, ctx = sp.context || {}, gE = (id) => sr.getElementById(id), tId = (id, v) => sT(gE(id), v), C2 = 'context-';
    sOpt(fbEl, 'data-ag-prism-cid', !clr && !isLe && it.cid);
    const mT = ctx.maxTokens > 0 ? ctx.maxTokens : null, uT = isN(ctx.usedTokens) ? ctx.usedTokens : null;
    const uf = isN(ctx.usedFraction) ? mx(0, mn(1, ctx.usedFraction)) : (uT !== null && mT ? mn(1, uT / mT) : null);
    const uT0 = uT ?? (uf != null && mT ? rd(uf * mT) : null), pct = uf != null ? rd(uf * 100) : null;
    const okS = (v) => (isS(v) && (v = v.trim()) && v !== '—' ? v : ''), f = (k) => okS(ctx[k]) || okS(sp[k]);
    const rm = f('routedModel'), sm = f('selectedModel'), me = f('modelEnum');
    const mm = ctx.routeMismatch === true || sp.routeMismatch === true;
    const ca = sp.cache, qModel = okS(ctx.model) || okS(sp.model) || sm || rm || '—', dModel = rm || sm || qModel, subs = Number(sp.taskUsage?.subagents || 0);
    const rTip = routeTip(rm, sm, me, qModel);
    const tot = sp.taskUsage?.total?.totalTokens ?? sp.tokens?.totalTokens ?? ca?.totalTokens ?? sp.totalTokens ?? 0;
    const ch = isN(sp.avgCacheRate) ? sp.avgCacheRate : isN(ca?.hitRate) ? ca.hitRate : isN(sp.cacheHitRate) ? sp.cacheHitRate : null;
    const lh = isN(sp.latestCacheRate) ? sp.latestCacheRate : isN(ca?.latestHitRate) ? ca.latestHitRate : null, hit = isN(lh) ? lh : ch;
    const hS = isN(lh) && isN(ch) && Math.abs(lh - ch) >= 0.005;
    const hB = ca?.latestBreak === true && isN(hit) ? (hit < 0.45 ? '2' : '1') : '';
    sOpt(fbEl, 'data-collection', sn?.collection?.state === 'processing' && 'processing');
    applyFbLabels(sr, str);
    const tps = isN(sp.tps) && sp.tps > 0 ? formatDecimal(sp.tps) : '';
    tId('rounds', sp.rounds > 0 ? sp.rounds + 'r' : '—');
    tId('tps', tps || '—');
    const kt = tot > 0 ? tot : uT0, subagentLabel = subs > 0 ? str.agents(subs) : '';
    tId('cache-total', kt != null ? `${fmtTok(kt)} tok` : '—');
    const hitPctText = isN(hit) ? `${formatDecimal(hit * 100)}%` : '';
    tId('cache-rate', hitPctText || '—');
    const sb = gE('subagent-badge');
    if (sb) { sb.hidden = !subagentLabel; subagentLabel && sT(sb, subagentLabel); }
    tId(C2 + 'percent', pct != null ? pct + '%' : '—');
    const tf = isN(sp.ttftSeconds) ? `${formatDecimal(sp.ttftSeconds, 2)}s` : '', tfs = tf || '—';
    tId('ttft', tfs); tId('ttft-val', tfs);
    tId('latest-rate', isN(sp.latestTps) ? `${formatDecimal(sp.latestTps)} tok/s` : '—');
    tId(C2 + 'summary', pct != null ? str.summary(pct, mx(0, 100 - pct)) : '—');
    tId(C2 + 'tokens', uT0 != null && mT != null ? `${fmtTok(uT0)} / ${fmtTok(mT)} tok` : uT0 != null ? `${fmtTok(uT0)} tok` : '—');
    const mEl = gE(C2 + 'model'), mmEl = gE(C2 + 'route-mm');
    sT(mEl, mm && rm ? `${sm && sm !== rm ? `${sm} \u2192 ` : ''}\u26a1 ${rm}` : dModel);
    sOpt(mEl, 'data-mismatch', mm && rm && '1'); sOpt(mEl, 'title', rTip);
    if (mmEl) { mmEl.hidden = !mm; sOpt(mmEl, 'title', mm && rTip); }
    if (it.xC) { sOpt(it.xC, 'data-route-mismatch', mm && '1'); sOpt(it.xC, 'title', mm && !cardOpen && rTip); }
    const nE = gE(C2 + 'note'), isAk = sn?.isUsingLocalGeminiApiKey === true;
    if (nE) { nE.hidden = !isAk; sT(nE, isAk ? (str.apiKeyHint || 'Using local Gemini API Key') : ''); sOpt(nE, 'data-ag-ak', isAk && '1'); }
    const fl = gE(C2 + 'fill');
    if (fl?.style) fl.style.width = (pct ?? 0) + '%';
    gE(C2 + 'ring')?.style?.setProperty?.('--used-angle', rd((uf || 0) * 360) + 'deg');
    gA(fbEl, 'data-pv-mode') || sOpt(fbEl, 'data-pv-crit', uf >= 0.85 && '1');
    const qGs = Array.isArray(sn?.groups) && (sn.groups.length || (!clr && !isLe)) ? (it.lG = sn.groups) : it.lG;
    const g = resolveQuotaGroup(qGs, qModel, win), gn = g?.name || g?.id || '';
    const w5 = readQuotaWindow(g, '5h', 'fiveHour'), wW = readQuotaWindow(g, 'weekly', 'weekly');
    const hasM = (k) => mSet?.has(k), exp = mSet && (!hasM('auto') || (hasM('five') && hasM('week')));
    let s5 = !!w5 && (!exp || hasM('five')), sW = !!wW && (!exp || hasM('week'));
    if (w5 && wW && !exp && (mSet || qm !== 'both')) { if (wW.r < w5.r) s5 = false; else sW = false; }
    for (const [chip, id, qId, w0, lbl, vis] of [[it.fC, 'five-balance', C2 + 'five-quota', w5, str.fiveShort, s5], [it.wC, 'week-balance', C2 + 'week-quota', wW, str.weekShort, sW]]) {
      const qEl = gE(qId);
      if (!w0) {
        if (chip) { chip.hidden = true; rA(chip, WARN_ATTR); rA(chip, 'aria-label'); rA(chip, 'title'); tId(id, '—'); }
        if (qEl) { sT(qEl, '—'); rA(qEl, WARN_ATTR); }
        continue;
      }
      const p = rd(w0.r * 100), e = qEta(w0.t), lb = `${gn ? gn + ' · ' : ''}${lbl} ${p}%${e ? ` (${e})` : ''}`;
      if (chip) {
        chip.hidden = !vis; tId(id, p + '%'); wLvl(chip, w0.r); sA(chip, 'aria-label', lb);
        sOpt(chip, 'title', !it.nT && !cardOpen && lb);
      }
      if (qEl) { sT(qEl, `${p}%${e ? ` · ${e}` : ''}`); wLvl(qEl, w0.r); }
    }
    sA(fbEl, 'data-quota-mode', qm);
    const sR = tps ? `${tps} tok/s` : isN(sp.latestTps) && sp.latestTps > 0 ? `${formatDecimal(sp.latestTps)} tok/s` : '';
    const sF = tf ? `TTFT ${tf}` : '';
    tId(C2 + 'speed', sR && sF ? `${sR} · ${sF}` : sR || sF || '—');
    const cH = hitPctText ? (hS ? `${hitPctText} (${str.cum} ${formatDecimal(ch * 100)}%)` : hitPctText) : '';
    tId(C2 + CACHE_KEY, cH && subagentLabel ? `${cH} · ${subagentLabel}` : cH || subagentLabel || '—');
    for (const el of [it.cC, gE(C2 + CACHE_KEY)]) sOpt(el, WARN_ATTR, hB);
    return { s5, sW };
  };

  const createStaticSkins = (doc, theme, accent) => {
    const m = new Map();
    const remove = (h) => { const e = m.get(h); e?.s?.remove?.(); m.delete(h); return e; };
    const paint = (h, frac, warn) => {
      const rt = h?.shadowRoot;
      if (!rt) return;
      const lb = (rt.getElementById?.('context-percent') || rt.querySelector?.('#context-percent'))?.textContent;
      let k = m.get(h);
      if (!k) {
        if (!doc?.createElement) return;
        const s = doc.createElement('style'); sA(s, 'data-pv-static', '1'); rt.appendChild(s);
        m.set(h, k = { s, f: 0 });
      }
      if (frac != null) k.f = frac; else if (lb !== k.l) k.f = (parseFloat(lb) || 0) / 100;
      k.l = lb; k.w = warn ?? (k.w ? k.f > .78 : k.f >= .8);
      const wp = readWpVialState(doc).on, [b, t, e] = palette(isDark(h, doc), theme(), accent(), k.w, doc);
      const css = CAP + (wp && k.w ? WCAP : '') + `#context-ring{--capsule-base:${b};--capsule-tint:${t}${e ? ';--capsule-em:' + e : ''};--capsule-fill:${formatDecimal(mx(0, mn(100, k.f * 100)))}%}`;
      if (k.s.textContent !== css) k.s.textContent = css;
    };
    return {
      paint, remove,
      clear() { for (const h of m.keys()) remove(h); },
      refresh() { for (const h of m.keys()) h.isConnected === false ? remove(h) : paint(h); },
      reconcile(hs, sel, prev, vis) {
        const ls = Array.isArray(hs) ? hs : [];
        for (const h of m.keys()) if (!ls.includes(h) || !vis(h)) remove(h);
        for (const h of ls) if (h !== sel && h !== prev && vis(h)) paint(h);
      },
    };
  };

  const OPX = 'data-ag-prism-orig-', HA = 'data-ag-prism-hidden', EXT_HP = 'position:fixed|left:-9999px|top:-9999px|width:1px|height:1px|opacity:0|pointer-events:none|visibility:hidden|overflow:hidden'.split('|').map((s) => s.split(':')), HP_KEYS = ['display', ...EXT_HP.map((x) => x[0])];
  const syncExtBarHide = (b, hide) => {
    const s = b?.style;
    if (!b) return;
    const ap = (p, v, r = '') => (s.setProperty ? s.setProperty(p, v, r) : (s[p === 'pointer-events' ? 'pointerEvents' : p] = v));
    if (hide) {
      if (gA(b, HA) !== '1' && s) {
        const t = HP_KEYS.map((p) => { const v = s.getPropertyValue?.(p); return v && [p, v, s.getPropertyPriority?.(p) || '']; }).filter(Boolean);
        if (t.length) sA(b, OPX + 'st', JSON.stringify(t));
      }
      sA(b, HA, '1');
      if (s) { s.removeProperty?.('display'); for (const [p, v] of EXT_HP) ap(p, v, 'important'); }
      return;
    }
    rA(b, HA);
    const os = gA(b, OPX + 'st'), od = gA(b, OPX + 'disp'), op = gA(b, OPX + 'pos');
    if (s) {
      for (const p of HP_KEYS) s.removeProperty ? s.removeProperty(p) : ap(p, '');
      let ok = 0;
      if (os) try { for (const [p, v, r] of JSON.parse(os)) if (p) { ok = 1; ap(p, v ?? '', r || ''); } } catch {}
      if (!ok) { od && ap('display', od); op && ap('position', op); }
    }
    for (const a of ['st', 'disp', 'pos']) rA(b, OPX + a);
  };
  return {
    WP_ATTRS, wpCss, rmCss: RM_CSS, TIER_CSS, SHADOW_CSS, FB_ROWS, FB_I18N,
    parseRgb, isWpActive, invalidateWpCache, readWpVialState, palette, hostPal, bindWp, isDark,
    createStaticSkins, syncHostSkin, hookHistory,
    syncExtBarHide,
    qKind, chooseQuotaGroupFallback, resolveQuotaGroup, qRt, qEta, qWin, fmtTok, routeTip,
    clearCardFit, fitCardPopup, applyFbLabels, createFallbackDom, paintFallbackDom,
  };
});
