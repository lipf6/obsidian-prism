// Obsidian Prism Dock -- Studio Product Cover Loader, Theme README Preview & Classic Detail (On-Demand)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;
  const NS = 'http://www.w3.org/2000/svg';
  const Fn = (v) => typeof v === 'function', S = String, A = Array.isArray;
  const DEFAULT_BOREALIS_REPO = 'https://github.com/RMvdesi/prism-borealis-console';
  const SAFE_REPO_RE = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/.*)?$/;
  const ACCENT_DOTS = Object.freeze({
    follow: 'linear-gradient(135deg,#60a5fa,#a78bfa,#38bdf8)',
    cobalt: '#60a5fa',
    iris: '#a78bfa',
    amber: '#f2b84b',
    mono: '#94a3b8',
  });
  const BR_PALS = Object.freeze({
    dark: {
      terracotta: { sh: '#151211', cv: '#1c1816', sf: '#26211e', wl: '#191513', bu: '#302723', sa: '#3a271d', ac: '#e6915c', o1: '#fbe0c8', o3: '#9a4f26', i1: '#f5efea', i2: '#aea29a' },
      porcelain: { sh: '#101514', cv: '#161d1b', sf: '#202a27', wl: '#131a18', bu: '#24312d', sa: '#1a322c', ac: '#5ec4a6', o1: '#cbf7ea', o3: '#1d7a62', i1: '#edf5f2', i2: '#9cb0a9' },
      lilac_mint: { sh: '#131118', cv: '#1a1721', sf: '#24202e', wl: '#17141d', bu: '#2a2437', sa: '#2e2345', ac: '#a98ef5', o1: '#7aece0', o3: '#6a4ec4', i1: '#f2eff9', i2: '#a49cb7' },
      deep_night: { sh: '#101318', cv: '#171b22', sf: '#212733', wl: '#141820', bu: '#252e3c', sa: '#1c2f42', ac: '#4fc3e8', o1: '#aef0ff', o3: '#1c6e9e', i1: '#f0f4f8', i2: '#9ba8b8' },
    },
    light: {
      terracotta: { sh: '#efe9e2', cv: '#f8f5f0', sf: '#ffffff', wl: '#ede7de', bu: '#ece3d9', sa: '#f4e1d0', ac: '#c25e28', o1: '#f7c89e', o3: '#8a4319', i1: '#241d19', i2: '#6b5e54' },
      porcelain: { sh: '#e8f0ed', cv: '#f4f8f6', sf: '#ffffff', wl: '#e4eeea', bu: '#dde9e4', sa: '#d5efe6', ac: '#1d836b', o1: '#9ae3cd', o3: '#115e4b', i1: '#162420', i2: '#4d645d' },
      lilac_mint: { sh: '#ede9f5', cv: '#f7f5fb', sf: '#ffffff', wl: '#eae5f4', bu: '#e4ddf2', sa: '#e6dcf9', ac: '#7350c4', o1: '#68dfd4', o3: '#4a2d8f', i1: '#201a2e', i2: '#5d5274' },
      deep_night: { sh: '#e9eef4', cv: '#f4f7fa', sf: '#ffffff', wl: '#e4ecf3', bu: '#dde6f0', sa: '#d8e8f6', ac: '#2b76a8', o1: '#9ecbe8', o3: '#1a5276', i1: '#15202b', i2: '#4e6175' },
    },
  });

  let gidSeq = 0;
  const uid = (p) => `${p}-${++gidSeq}`;
  const mks = (doc, tag, attrs = null, kids = null) => {
    const n = Fn(doc?.createElementNS) ? doc.createElementNS(NS, tag) : doc.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v != null && v !== false) n.setAttribute?.(k, S(v));
      }
    }
    if (A(kids)) for (const c of kids) if (c) n.appendChild(c);
    return n;
  };
  const stop = (doc, off, col, op = 1) => mks(doc, 'stop', { offset: off, 'stop-color': col, 'stop-opacity': op });
  const isHex = (v) => typeof v === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(v.trim());
  const sanitizeRepoUrl = (raw, fallback = '') => {
    const u = S(raw || '').trim();
    if (SAFE_REPO_RE.test(u)) return u;
    return SAFE_REPO_RE.test(fallback) ? fallback : '';
  };

  // Pure ambient studio tonal canvas (0fps idle, zero fake-window/orb doodles; yields immediately to WebP poster)
  function renderThemeCover(doc, opts = {}) {
    if (!doc || !Fn(doc.createElement)) return null;
    const tid = S(opts.themeId || 'classic').trim().toLowerCase();
    const isL = opts.isDark === false;
    const idBg = uid('pd-fb-bg');
    let bg0, bg1;
    if (tid === 'classic') {
      const alab = isL && opts.lightPreset === 'alabaster';
      bg0 = isL ? (alab ? '#f4f0e8' : '#f1f5fb') : '#0d1017';
      bg1 = isL ? (alab ? '#ece6dc' : '#e7eef8') : '#151b28';
    } else if (tid === 'borealis') {
      bg0 = isL ? '#edd2bc' : '#221612';
      bg1 = isL ? '#dfc0a7' : '#140d0b';
    } else if (tid === 'astra') {
      bg0 = isL ? '#eef1f6' : '#0b101b';
      bg1 = isL ? '#dde3ed' : '#151c2c';
    } else {
      const raw = A(opts.preview) ? opts.preview.filter(isHex) : [];
      bg0 = isL ? '#edf1f7' : '#111622';
      bg1 = raw[1] || (isL ? '#e2e8f2' : '#1b2234');
    }
    const defs = mks(doc, 'defs', null, [
      mks(doc, 'linearGradient', { id: idBg, x1: '0%', y1: '0%', x2: '100%', y2: '100%' }, [
        stop(doc, '0%', bg0, 1), stop(doc, '100%', bg1, 1),
      ]),
    ]);
    return mks(doc, 'svg', {
      class: `pd-cover-svg pd-cover-${tid}`,
      viewBox: '0 0 340 158',
      preserveAspectRatio: 'xMidYMid slice',
      'aria-hidden': 'true',
    }, [defs, mks(doc, 'rect', { x: 0, y: 0, width: 340, height: 158, fill: `url(#${idBg})` })]);
  }

  // Decode base64 cover payload into Blob URL and manage strict revokeObjectURL lifecycle
  function base64ToBlobUrl(win, base64, mimeType) {
    try {
      const URLApi = win?.URL || G.URL;
      const BlobCtor = win?.Blob || G.Blob;
      const atobFn = win?.atob || G.atob;
      if (!URLApi || !Fn(URLApi.createObjectURL) || !BlobCtor || !Fn(atobFn)) return '';
      const raw = S(base64 || '').replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '');
      if (!raw) return '';
      const bin = atobFn(raw);
      const len = bin.length;
      const u8 = new Uint8Array(len);
      for (let i = 0; i < len; i += 1) u8[i] = bin.charCodeAt(i);
      return URLApi.createObjectURL(new BlobCtor([u8], { type: S(mimeType || 'image/webp') }));
    } catch { return ''; }
  }

  function createCoverLoader(ctx, win) {
    const urls = new Map();
    const inflight = new Map();
    let dead = false;
    const URLApi = win?.URL || G.URL;
    const revokeOne = (u) => {
      if (u && u.startsWith('blob:') && URLApi && Fn(URLApi.revokeObjectURL)) {
        try { URLApi.revokeObjectURL(u); } catch {}
      }
    };
    const revokeAll = () => {
      dead = true;
      for (const u of urls.values()) revokeOne(u);
      urls.clear();
      inflight.clear();
    };
    const prunePolarity = (activePol) => {
      const keepSuffix = `:${activePol}`;
      for (const [k, u] of urls.entries()) {
        if (!k.endsWith(keepSuffix)) { revokeOne(u); urls.delete(k); }
      }
    };
    const resolveUrl = (themeId, polarity) => {
      const key = `${themeId}:${polarity}`;
      if (urls.has(key)) return Promise.resolve(urls.get(key));
      if (inflight.has(key)) return inflight.get(key);
      if (!Fn(ctx?.callDock)) return Promise.resolve('');
      const p = Promise.resolve(ctx.callDock('cover-asset', { themeId, polarity })).then((r) => {
        inflight.delete(key);
        if (dead || !r || r.ok === false) return '';
        let u = '';
        if (typeof r.base64 === 'string' && r.base64.trim()) {
          u = base64ToBlobUrl(win, r.base64, r.mimeType || 'image/webp');
        } else if (typeof r.dataUrl === 'string' && /^data:image\/(webp|png|jpeg);base64,/i.test(r.dataUrl)) {
          u = base64ToBlobUrl(win, r.dataUrl, r.mimeType || 'image/webp');
        }
        if (!u) return '';
        if (dead) { revokeOne(u); return ''; }
        const prev = urls.get(key);
        if (prev && prev !== u) revokeOne(prev);
        urls.set(key, u);
        return u;
      }, () => { inflight.delete(key); return ''; });
      inflight.set(key, p);
      return p;
    };
    const bindImage = (box, imgEl, themeId, polarity) => {
      if (!box || !imgEl) return;
      prunePolarity(polarity);
      const apply = (u, instant = false) => {
        if (!u || dead) return;
        const onOk = () => {
          if (dead) return;
          imgEl.classList?.add?.('is-loaded');
          box.classList?.add?.('has-poster');
        };
        if (instant) imgEl.classList?.add?.('is-instant');
        imgEl.addEventListener?.('load', onOk, { once: true });
        imgEl.setAttribute?.('src', u);
        if (instant || (imgEl.complete && Number(imgEl.naturalWidth) > 0)) onOk();
      };
      const cached = urls.get(`${themeId}:${polarity}`);
      if (cached) { apply(cached, true); return; }
      void resolveUrl(themeId, polarity).then((u) => {
        if (!u || dead || imgEl.isConnected === false) return;
        apply(u, false);
      });
    };
    return { bindImage, revokeAll, prunePolarity };
  }

  const getReadme = (win) => {
    const r = win?.__agPrismThemeReadme || G.__agPrismThemeReadme || null;
    if (r && Fn(r.renderThemeReadmeCard)) return r;
    if (typeof require === 'function') {
      try { const m = require('./dock-theme-readme.js'); if (m && Fn(m.renderThemeReadmeCard)) return m; } catch {}
    }
    return null;
  };
  const renderThemeReadmeCard = (el, ctx, opts = {}) => {
    const rm = getReadme(ctx?.win || G.window || G);
    if (Fn(rm?.renderThemeReadmeCard)) return rm.renderThemeReadmeCard(el, ctx, { fallbackDesc: lt(ctx, 'extTag'), ...opts });
    return null;
  };

  // Classic Obsidian dedicated detail settings studio
  function renderClassicDetail(host, ctx, helpers = {}) {
    const K = ctx?.uiKit || G.__agPrismDockUiKit;
    const B = ctx?.bridges || G.__agPrismDockBridges;
    const SP = ctx?.specimen || G.__agPrismDockSpecimen;
    if (!host || !ctx || !K) return null;
    const cfg = ctx.state?.config || ctx.config || {};
    const isDark = helpers.isDark !== false;
    const wpOn = Boolean(helpers.isWallpaperOn);
    const tx = (k, fb) => (Fn(B?.tx) ? B.tx(ctx, k, fb) : (Fn(ctx.t) ? ctx.t(k, fb) : (fb || k)));
    const patch = (entries) => (Fn(helpers.patchForTheme) ? helpers.patchForTheme('classic', entries) : ctx.patchConfig?.(entries));
    const opts = (s) => s.split(' ').map((p) => { const [v, k] = p.split(':'); return [v, tx(`ao.${k || v}`, v)]; });
    const sR = (k, lk, oS, ex) => {
      const isAcc = k === 'accentTone';
      const os = opts(oS).map(([v, l]) => (isAcc ? { value: v, label: l, dot: ACCENT_DOTS[v] } : [v, l]));
      const val = cfg[k] || os[0][0] || os[0].value;
      const curO = ex && typeof ex === 'object' ? ex : {};
      const tId = curO.testId || `prism-dock-ctrl-${k}`;
      const r = K.segmentRow(ctx, {
        key: k, title: tx(lk), value: val, defaultValue: k === 'palette' ? 'obsidian' : (os[0][0] || os[0].value),
        options: os, ...(isAcc ? { segClass: 'seg-group is-row-5' } : null), onChange: (nx) => void patch({ [k]: nx }), ...curO,
        attrs: { 'data-testid': tId, ...(curO.attrs || null) },
      });
      if (r && (k === 'palette' || k === 'lightPreset' || isAcc)) {
        const bs = r.querySelectorAll?.('button') || [];
        for (const bt of bs) {
          const pv = bt.getAttribute?.('data-value');
          if (!pv) continue;
          if (k === 'palette' || k === 'lightPreset') bt.setAttribute?.('data-testid', `prism-dock-${k}-${pv}`);
          if (isAcc && ACCENT_DOTS[pv]) {
            const dot = K.mk(ctx, 'span', { class: 'accent-dot', style: `background:${ACCENT_DOTS[pv]}`, 'aria-hidden': 'true' });
            if (Fn(bt.insertBefore)) bt.insertBefore(dot, bt.firstChild || null);
            else bt.appendChild?.(dot);
          }
        }
      }
      return r;
    };

    const wrap = K.mk(ctx, 'div', { class: 'pd-classic-detail', 'data-testid': 'pd-classic-detail-studio' });
    if (Fn(SP?.renderLiveOpticalSpecimen)) {
      const sp = SP.renderLiveOpticalSpecimen(ctx);
      if (sp) wrap.appendChild(sp);
    }
    const showPalHint = (cfg.palette || 'obsidian') !== 'host';
    const colorItems = [
      sR('palette', 'appPalette', isDark ? 'host obsidian:obs warm' : 'host obsidian:obs'),
      showPalHint ? K.mk(ctx, 'p', { class: 'ctrl-desc', text: tx('appPaletteHostHint', 'Using Prism palette; switch to Host to use Antigravity built-in themes'), 'data-testid': 'prism-palette-host-hint' }) : null,
      isDark
        ? sR('darkAuraStyle', 'appDarkAuraStyle', 'prism neon', wpOn ? { disabled: true } : null)
        : sR('lightPreset', 'appLightPreset', 'crystal:crys alabaster:alab'),
      isDark ? sR('darkAura', 'appDarkAura', 'subtle balanced:bal vivid', wpOn ? { disabled: true } : null) : null,
      sR('accentTone', 'appAccentTone', 'follow cobalt iris amber mono'),
    ];
    const sec1 = K.section(ctx, {
      id: 'classic-colors',
      className: 'dock-group is-spacious',
      title: `01 / ${helpers.colorsTitle || tx('appGrpAtmosphere', 'Colors & Optics')}`,
      children: colorItems.filter(Boolean),
    });
    const sec2 = K.section(ctx, {
      id: 'classic-shape',
      className: 'dock-group',
      title: `02 / ${helpers.shapeTitle || tx('swSecOpticsFine', 'Geometry & Mark')}`,
      children: [
        sR('cornerStyle', 'appCornerStyle', 'sharp balanced:bal soft'),
        sR('logoInk', 'appLogoInk', 'accent foreground:fg'),
      ],
    });
    wrap.appendChild(sec1);
    wrap.appendChild(sec2);
    host.appendChild(wrap);
    return wrap;
  }

  // Zero idle animations (0fps at rest); subtle hover-only lift + photography sheen
  const GAL_CSS = '@keyframes pdThemePushIn{from{opacity:0;transform:translate3d(18px,0,0)}to{opacity:1;transform:none}}'
    + '@keyframes pdThemePopIn{from{opacity:0;transform:translate3d(-14px,0,0)}to{opacity:1;transform:none}}'
    + '.pd-theme-gallery{display:flex;flex-direction:column;gap:12px;padding:12px 16px 16px}'
    + '.pd-theme-gallery.is-push{animation:pdThemePushIn 210ms cubic-bezier(.22,1,.36,1) both}'
    + '.pd-theme-gallery.is-pop{animation:pdThemePopIn 190ms cubic-bezier(.22,1,.36,1) both}'
    + '.pd-theme-sec-head{display:flex;align-items:center;justify-content:space-between;padding:0 2px;min-height:18px}'
    + '.pd-theme-sec-title{margin:0;font-size:11.5px;font-weight:600;letter-spacing:.03em;line-height:1.4;color:var(--ink-muted)}'
    + '.pd-theme-card{display:flex;flex-direction:column;border-radius:16px;overflow:hidden;background:var(--group-bg);box-shadow:inset 0 0 0 1px var(--hairline),var(--br-is,0 0 0 transparent);transition:transform 200ms cubic-bezier(.22,1,.36,1),box-shadow 200ms ease,background 160ms ease}'
    + '.pd-theme-card.is-clickable{cursor:pointer}'
    + '.pd-theme-card.is-clickable:hover{transform:translate3d(0,-2px,0);box-shadow:inset 0 0 0 1px var(--hairline-strong),var(--br-e1,0 12px 26px -12px rgba(0,0,0,.48))}'
    + ':host([data-theme="light"]) .pd-theme-card.is-clickable:hover{box-shadow:inset 0 0 0 1px var(--hairline-strong),var(--br-e1,0 12px 24px -12px rgba(15,23,42,.18))}'
    + '.pd-theme-card.is-active{box-shadow:inset 0 0 0 1.5px var(--ink-primary),var(--br-e1,0 8px 22px -14px rgba(0,0,0,.42))}'
    + ':host([data-theme="light"]) .pd-theme-card.is-active{box-shadow:inset 0 0 0 1.5px var(--ink-primary),var(--br-e1,0 8px 20px -12px rgba(15,23,42,.16))}'
    + '.pd-theme-card:focus-visible{outline:2px solid var(--ink-primary);outline-offset:2px}'
    + '.pd-theme-cover{position:relative;width:100%;height:158px;overflow:hidden;background:var(--recessed);border-bottom:1px solid var(--hairline)}'
    + '.pd-theme-cover[data-cover-tone="classic-dark"]{background:#0c1018}'
    + '.pd-theme-cover[data-cover-tone="classic-light"]{background:#edf1f7}'
    + '.pd-theme-cover[data-cover-tone="borealis-dark"]{background:#221612}'
    + '.pd-theme-cover[data-cover-tone="borealis-light"]{background:#e6c2a6}'
    + '.pd-theme-cover[data-cover-tone="astra-dark"]{background:#0b101b}'
    + '.pd-theme-cover[data-cover-tone="astra-light"]{background:#eef1f6}'
    + '.pd-detail-hero .pd-theme-cover{height:166px;border-bottom:0}'
    + '.pd-cover-svg{position:absolute;inset:0;display:block;width:100%;height:100%;transition:opacity 180ms ease}'
    + '.pd-theme-cover.has-poster .pd-cover-svg{opacity:0;pointer-events:none}'
    + '.pd-cover-img{position:relative;z-index:1;display:block;width:100%;height:100%;object-fit:cover;object-position:center;opacity:0;transition:opacity 180ms ease,transform 320ms cubic-bezier(.22,1,.36,1)}'
    + '.pd-cover-img.is-loaded{opacity:1}'
    + '.pd-cover-img.is-instant{opacity:1;transition:transform 320ms cubic-bezier(.22,1,.36,1)}'
    + '.pd-theme-card.is-clickable:hover .pd-cover-img.is-loaded{transform:scale(1.022)}'
    + '.pd-theme-cover::after{content:"";position:absolute;inset:0;z-index:2;pointer-events:none;background:linear-gradient(115deg,transparent 26%,rgba(255,255,255,.16) 50%,transparent 74%);opacity:0;transform:translateX(-105%);transition:transform 520ms cubic-bezier(.22,1,.36,1),opacity 220ms ease}'
    + ':host([data-theme="light"]) .pd-theme-cover::after{background:linear-gradient(115deg,transparent 26%,rgba(255,255,255,.32) 50%,transparent 74%)}'
    + '.pd-theme-card.is-clickable:hover .pd-theme-cover::after{opacity:1;transform:translateX(105%)}'
    + '.pd-cover-badges{position:absolute;top:9px;right:9px;display:inline-flex;align-items:center;gap:5px;z-index:3;pointer-events:none}'
    + '.pd-cover-pill{display:inline-flex;align-items:center;gap:4px;height:20px;padding:0 8px;border-radius:999px;font-size:10.5px;font-weight:560;letter-spacing:.01em;background:rgba(15,18,24,.74);color:#eef2f6;border:1px solid rgba(255,255,255,.15);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);white-space:nowrap}'
    + ':host([data-theme="light"]) .pd-cover-pill{background:rgba(255,255,255,.86);color:#18202c;border-color:rgba(15,23,42,.10)}'
    + '.pd-cover-pill.is-ok{background:rgba(16,38,28,.84);color:#86efac;border-color:rgba(134,239,172,.28)}'
    + ':host([data-theme="light"]) .pd-cover-pill.is-ok{background:rgba(232,248,239,.94);color:#146c43;border-color:rgba(20,108,67,.20)}'
    + '.pd-cover-pill.is-danger{background:rgba(68,18,22,.86);color:#fda4af;border-color:rgba(253,164,175,.30)}'
    + '.pd-theme-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;min-width:0}'
    + '.pd-theme-meta{display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 auto}'
    + '.pd-theme-title-row{display:flex;align-items:baseline;gap:6px;min-width:0}'
    + '.pd-theme-name{font-size:13.5px;font-weight:620;line-height:1.3;color:var(--ink-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.pd-theme-ver{font-family:var(--font-mono);font-size:10.5px;color:var(--ink-muted);flex:none}'
    + '.pd-theme-ver.is-beta{font-family:inherit;font-size:10px;font-weight:600;letter-spacing:.03em;padding:1px 6px;border-radius:999px;background:var(--recessed);color:var(--ink-secondary);border:1px solid var(--hairline)}'
    + '.pd-theme-tagline{margin:0;font-size:11.5px;line-height:1.4;color:var(--ink-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.pd-theme-act{display:inline-flex;align-items:center;gap:6px;flex:none}'
    + '.pd-theme-act>button{height:28px;padding:0 12px;border-radius:999px;font-size:11.5px;white-space:nowrap}'
    + '.pd-theme-act>button:disabled{opacity:.48;cursor:not-allowed}'
    + '.pd-theme-active-chip{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 11px;border-radius:999px;font-size:11.5px;font-weight:580;background:var(--ok-soft);color:var(--ok);white-space:nowrap}'
    + '.pd-theme-active-chev{font-size:13px;line-height:1;opacity:.68;transition:transform 160ms ease}'
    + '.pd-theme-card.is-clickable:hover .pd-theme-active-chev{transform:translateX(2px);opacity:1}'
    + '.pd-theme-card-extra{display:flex;flex-direction:column;gap:8px;padding:0 13px 12px}'
    + '.dock-dlc-error{padding:9px 11px;border-radius:10px;background:var(--danger-soft);border:1px solid color-mix(in srgb,var(--danger) 36%,transparent);color:var(--danger);font-size:11.5px;line-height:1.45;word-break:break-word}'
    + '.dock-dlc-error .err-what{margin:0;font-weight:520}'
    + '.pd-detail-actions>button:disabled{opacity:.48;cursor:not-allowed}'
    + '.pd-detail-bar{display:flex;flex-direction:column;gap:8px;padding:2px 0 8px;border-bottom:1px solid var(--hairline)}'
    + '.pd-detail-nav{display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0}'
    + '.pd-detail-back{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px 0 8px;border-radius:999px;background:var(--group-bg);border:1px solid var(--hairline);box-shadow:var(--br-is,none);color:var(--ink-primary);font-size:12px;font-weight:550;cursor:pointer;white-space:nowrap;transition:background 140ms ease,border-color 140ms ease}'
    + '.pd-detail-back:hover{background:var(--group-hover);border-color:var(--hairline-strong)}'
    + '.pd-detail-head{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 2px;min-width:0}'
    + '.pd-detail-title-wrap{display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;flex:1 1 auto}'
    + '.pd-detail-title{margin:0;font-size:15px;font-weight:640;line-height:1.25;color:var(--ink-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'
    + '.pd-detail-actions{display:inline-flex;align-items:center;gap:6px;flex:none;flex-wrap:wrap;justify-content:flex-end}'
    + '.pd-detail-actions>button{height:28px;padding:0 12px;border-radius:999px;font-size:11.5px;white-space:nowrap}'
    + '.pd-detail-body{display:flex;flex-direction:column;gap:12px;min-width:0}'
    + '.pd-classic-detail{display:flex;flex-direction:column;gap:12px;min-width:0}'
    + '.pd-classic-detail .swiss-hero-band{padding:0!important;margin:0!important;border:0!important}'
    + '.pd-classic-detail .dock-group{margin:0!important}'
    + '.pd-theme-ext-slot{display:flex;flex-direction:column;min-width:0}'
    + '.pd-theme-ext-slot.is-detail{margin:0;padding:0;border:0}'
    + '.pd-detail-loading{padding:18px 14px;border-radius:14px;background:var(--group-bg);color:var(--ink-muted);font-size:12px;text-align:center}'
    + '.pd-detail-hero{border-radius:16px;overflow:hidden;background:var(--group-bg);box-shadow:inset 0 0 0 1px var(--hairline),var(--br-is,0 0 0 transparent)}'
    + '.pd-theme-update-card,.pd-readme-card{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:16px;background:var(--group-bg);box-shadow:inset 0 0 0 1px var(--hairline),var(--br-is,0 0 0 transparent)}'
    + '.pd-theme-update-card :is(.dock-switch,.prism-switch):not([aria-checked="true"])::after{background:#c8cdd8;box-shadow:0 1px 2px rgba(0,0,0,.35)}'
    + ':host([data-theme="light"]) .pd-theme-update-card :is(.dock-switch,.prism-switch):not([aria-checked="true"])::after{background:#fbf9f4;box-shadow:0 1px 2px rgba(24,24,22,.16)}'
    + '.pd-theme-update-card .ctrl-row,.pd-theme-update-card .dock-row{margin:0;padding:0}'
    + '.pd-theme-update-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--hairline)}'
    + '.pd-theme-update-banner>button{height:26px;padding:0 11px;border-radius:999px;font-size:11.5px;white-space:nowrap;flex:none}'
    + '.pd-readme-head{display:flex;align-items:center;justify-content:space-between;gap:8px}'
    + '.pd-readme-title{margin:0;font-size:12px;font-weight:620;letter-spacing:.02em;color:var(--ink-primary)}'
    + '.pd-readme-lead{margin:0;font-size:12px;line-height:1.55;color:var(--ink-secondary)}'
    + '.pd-readme-list{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:8px}'
    + '.pd-readme-item{display:flex;align-items:flex-start;gap:8px;min-width:0}'
    + '.pd-readme-dot{width:5px;height:5px;border-radius:50%;background:var(--accent,var(--ink-secondary));margin-top:6px;flex:none;opacity:.88}'
    + '.pd-readme-copy{display:flex;flex-direction:column;gap:1.5px;min-width:0;flex:1}'
    + '.pd-readme-h{font-size:12px;font-weight:600;line-height:1.35;color:var(--ink-primary)}'
    + '.pd-readme-d{font-size:11px;line-height:1.45;color:var(--ink-muted)}'
    + '.pd-readme-foot{padding-top:8px;border-top:1px solid var(--hairline);display:flex;align-items:center}'
    + '.pd-repo-link{display:flex;align-items:center;justify-content:space-between;gap:5px;width:100%;min-width:0;padding:7px 8px;border-radius:10px;background:var(--recessed);color:var(--ink-primary);text-decoration:none;font-size:10.5px;font-weight:560;transition:background 140ms ease}'
    + '.pd-repo-link:hover{background:var(--group-hover)}'
    + '.pd-repo-label{white-space:nowrap;flex:none}'
    + '.pd-repo-slug{font-family:var(--font-mono);font-size:9.5px;letter-spacing:-.02em;color:var(--ink-secondary);white-space:nowrap;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis}'
    + '.pd-repo-arrow{flex:none;font-size:10px;line-height:1;color:var(--ink-secondary)}'
    + ':host([data-motion="off"]) .pd-theme-gallery,:host([data-motion="off"]) .pd-theme-gallery *,:host([data-motion="off"]) .pd-theme-cover::after,:host([data-dock-open="0"]) .pd-theme-gallery *,:host-context(html.ag-th-sw) .pd-theme-gallery,:host-context(html.ag-th-sw) .pd-theme-gallery *{animation:none!important;transition:none!important}'
    + '@media (prefers-reduced-motion:reduce){.pd-theme-gallery,.pd-theme-gallery *,.pd-theme-cover::after{animation:none!important;transition:none!important}}';

  const KEYS = 'secTitle|classicName|classicTag|borealisTag|extTag|activeBadge|builtinBadge|installedBadge|notInstalledBadge|corruptedBadge|devLocalBadge|standaloneBadge|previewBadge|downloadEnable|enableBtn|enableThisBtn|backAll|importZip|zipPh|zipApply|uninstallBtn|repairBtn|forceUninst|uninstTitle|uninstActiveHint|confirmUninst|errTitle|retryBtn|phaseConn|phaseDown|phaseVer|phaseExt|offlineOnlyHint|loadingStudio|colorsSec|shapeSec|autoUpdateTitle|autoUpdateDesc|updateNowBtn|updateAvailHint|standaloneHint'.split('|');
  const ROWS = {
    'zh-CN': '主题画廊|Classic Obsidian|黑曜石光学与棱镜微光|温润陶瓷画室与四季极光|外部扩展主题包|已启用|内置|已安装|未安装|已损坏|本地开发|独立版来源|预览中|下载|启用|启用此主题|所有主题|离线 ZIP|输入主题 DLC ZIP 路径…|导入|卸载主题|修复|强制卸载|卸载主题扩展包|将先自动切回 Classic Obsidian，再清理缓存与 DLC 文件（{size}）。|确认卸载|主题包安装失败|重试|正在连接…|正在下载… {info}|正在校验签名…|正在解压启用…|已关闭在线下载，可从本地导入官方签名主题 ZIP。|正在加载主题专属画室…|色彩与光晕|形态与徽标|自动更新主题包|后台自动验签并热更新官方主题包；关闭后仅提示手动更新。|更新至 v{ver}|发现官方新版本 v{ver}|已识别本机独立版 Borealis 的主题包。如需移除，请在独立版中操作。',
    'zh-TW': '主題畫廊|Classic Obsidian|黑曜石光學與棱鏡微光|溫潤陶瓷畫室與四季極光|外部擴充主題包|已啟用|內建|已安裝|未安裝|已損壞|本機開發|獨立版已接管|預覽中|下載|啟用|啟用此主題|所有主題|離線 ZIP|輸入主題 DLC ZIP 路徑…|匯入|移除主題|修復|強制移除|移除主題擴充包|將先自動切回 Classic Obsidian，再清理快取與 DLC 檔案（{size}）。|確認移除|主題包安裝失敗|重試|正在連線…|正在下載… {info}|正在驗證簽章…|正在解壓啟用…|已關閉線上下載，可從本機匯入官方簽章主題 ZIP。|正在載入主題專屬畫室…|色彩與光暈|形態與標誌|自動更新主題包|背景自動驗簽並熱更新官方主題包；關閉後僅提示手動更新。|更新至 v{ver}|發現官方新版本 v{ver}|已辨識本機獨立版 Borealis 的主題包。如需移除，請在獨立版中操作。',
    en: 'Theme Gallery|Classic Obsidian|Obsidian optics & subtle prism sheen|Warm ceramic studios & seasonal aurora|External theme pack|Active|Built-in|Installed|Not Installed|Corrupted|Dev Local|Standalone|Preview|Download|Enable|Enable Theme|All Themes|Import ZIP|Enter theme DLC ZIP path...|Import|Uninstall|Repair|Force Uninstall|Uninstall Theme Pack|Will switch back to Classic Obsidian first, then clear cache & DLC files ({size}).|Uninstall|Theme install failed|Retry|Connecting...|Downloading... {info}|Verifying signature...|Extracting...|Downloads disabled; import an official signed theme ZIP offline.|Loading theme studio...|Colors & Optics|Geometry & Mark|Auto-Update Theme Packs|Verify and hot-update official theme packs in background; turn off for manual updates.|Update to v{ver}|New official release v{ver} available|Theme pack detected in a local standalone Borealis installation. Remove it from the standalone edition.',
    ja: 'テーマギャラリー|Classic Obsidian|黒曜石の光学と繊細なプリズム光沢|温かなセラミック空間と四季のオーロラ|外部テーマパック|有効|内蔵|導入済み|未導入|破損|ローカル開発|独立版連携|プレビュー|取得|有効化|このテーマを有効化|すべてのテーマ|ZIP 読込|テーマ ZIP パスを入力…|読込|削除|修復|強制削除|テーマパックを削除|Classic Obsidian へ戻してからキャッシュと DLC を削除します（{size}）。|削除する|テーマ導入失敗|再試行|接続中…|ダウンロード中… {info}|署名を検証中…|展開中…|オンライン取得が無効です。署名済み ZIP を直接読み込めます。|テーマ設定を読み込み中…|色彩と光彩|造形とロゴ|テーマパックを自動更新|公式テーマの署名検証と更新を自動で実行。オフ時は手動通知のみ。|v{ver} に更新|公式新版 v{ver} が利用可能|ローカルの独立版 Borealis からテーマパックを検出しました。削除は独立版で行ってください。',
    ko: '테마 갤러리|Classic Obsidian|흑요석 광학과 은은한 프리즘 광채|따뜻한 세라믹 스튜디오와 사계 오로라|외부 테마 팩|활성|내장|설치됨|미설치|손상됨|로컬 개발|독립판 연동|미리보기|다운로드|활성화|이 테마 활성화|모든 테마|ZIP 가져오기|테마 DLC ZIP 경로 입력…|가져오기|제거|복구|강제 제거|테마 팩 제거|먼저 Classic Obsidian으로 전환한 뒤 캐시와 DLC를 삭제합니다({size}).|제거|테마 설치 실패|다시 시도|연결 중…|다운로드 중… {info}|서명 검증 중…|압축 해제 중…|온라인 다운로드가 꺼져 있습니다. 공식 서명된 ZIP을 가져오세요.|테마 스튜디오 불러오는 중…|색상 및 광학|형태 및 로고|테마 팩 자동 업데이트|공식 테마 서명 검증 및 자동 업데이트를 수행하며 끄면 수동 안내만 표시합니다.|v{ver}로 업데이트|새 공식 버전 v{ver} 출시|로컬 독립판 Borealis의 테마 팩을 감지했습니다. 독립판에서 제거하세요.',
    es: 'Galería de temas|Classic Obsidian|Óptica obsidiana y sutil brillo prismático|Estudios cerámicos cálidos y aurora estacional|Paquete de tema externo|Activo|Integrado|Instalado|No instalado|Dañado|Dev local|Independiente|Vista previa|Descargar|Activar|Activar tema|Todos los temas|ZIP local|Ruta del ZIP del tema...|Importar|Desinstalar|Reparar|Forzar eliminación|Desinstalar paquete de tema|Volverá a Classic Obsidian y limpiará caché y DLC ({size}).|Desinstalar|Error al instalar|Reintentar|Conectando...|Descargando... {info}|Verificando firma...|Extrayendo...|Descargas desactivadas; importa un ZIP firmado sin conexión.|Cargando estudio del tema...|Colores y óptica|Geometría y marca|Actualizar paquetes automáticamente|Verifica y actualiza paquetes oficiales en segundo plano; desactívalo para avisos manuales.|Actualizar a v{ver}|Nueva versión v{ver} disponible|Paquete detectado en la edición independiente de Borealis. Desinstálalo desde esa edición.',
    fr: 'Galerie de thèmes|Classic Obsidian|Optique obsidienne et éclat prismatique|Ateliers céramiques chauds et aurores|Pack de thème externe|Actif|Intégré|Installé|Non installé|Corrompu|Dev local|Autonome|Aperçu|Télécharger|Activer|Activer ce thème|Tous les thèmes|ZIP local|Chemin du ZIP du thème...|Importer|Désinstaller|Réparer|Forcer suppression|Désinstaller le thème|Reviendra sur Classic Obsidian puis supprimera cache et DLC ({size}).|Désinstaller|Échec d\'installation|Réessayer|Connexion...|Téléchargement... {info}|Vérification...|Extraction...|Téléchargements désactivés ; importez un ZIP signé local.|Chargement du studio...|Couleurs et optique|Forme et icône|Mise à jour automatique des packs|Vérifie et met à jour les thèmes officiels en arrière-plan ; désactivez pour mise à jour manuelle.|Mettre à jour vers v{ver}|Nouvelle version v{ver} disponible|Pack détecté dans Borealis autonome. Désinstallez-le depuis cette édition.',
    de: 'Theme-Galerie|Classic Obsidian|Obsidian-Optik & feiner Prismen-Schimmer|Warme Keramik-Studios & Polarlicht|Externes Theme-Paket|Aktiv|Integriert|Installiert|Nicht installiert|Beschädigt|Lokal-Dev|Eigenständig|Vorschau|Laden|Aktivieren|Theme aktivieren|Alle Themes|ZIP-Import|Pfad zur Theme-ZIP...|Importieren|Entfernen|Reparieren|Erzwingen|Theme-Paket entfernen|Wechselt zurück zu Classic Obsidian und löscht Cache & DLC ({size}).|Entfernen|Installation fehlgeschlagen|Erneut|Verbinde...|Lade... {info}|Signatur prüfen...|Entpacke...|Downloads deaktiviert; signiertes Theme-ZIP lokal importieren.|Theme-Studio wird geladen...|Farben & Optik|Form & Logo|Theme-Pakete automatisch aktualisieren|Prüft und aktualisiert offizielle Themes automatisch; deaktivieren für manuelle Hinweise.|Auf v{ver} aktualisieren|Neue Version v{ver} verfügbar|Theme-Paket in der eigenständigen Borealis-Installation gefunden. Entferne es dort.',
    tr: 'Tema Galerisi|Classic Obsidian|Obsidyen optiği ve zarif prizma parıltısı|Sıcak seramik stüdyolar ve mevsimsel aurora|Harici tema paketi|Etkin|Yerleşik|Kurulu|Kurulu değil|Bozuk|Yerel Gel.|Bağımsız|Önizleme|İndir|Etkinleştir|Temayı Etkinleştir|Tüm Temalar|ZIP İçe Aktar|Tema DLC ZIP yolu...|İçe Aktar|Kaldır|Onar|Zorla Kaldır|Tema Paketini Kaldır|Önce Classic Obsidian\'a döner, sonra önbellek ve DLC\'yi temizler ({size}).|Kaldır|Tema kurulumu başarısız|Tekrar Dene|Bağlanılıyor...|İndiriliyor... {info}|İmza doğrulanıyor...|Çıkarılıyor...|İndirmeler kapalı; imzalı tema ZIP dosyasını yerel yükleyin.|Tema stüdyosu yükleniyor...|Renkler ve Optik|Geometri ve Simge|Tema paketlerini otomatik güncelle|Resmi tema paketlerini arka planda doğrular ve günceller; kapatınca manuel uyarır.|v{ver} sürümüne güncelle|Yeni sürüm v{ver} hazır|Tema paketi yerel bağımsız Borealis kurulumunda bulundu. Paketi bağımsız sürümden kaldırın.',
    vi: 'Thư viện giao diện|Classic Obsidian|Quang học hắc diện thạch và ánh lăng kính|Xưởng gốm ấm áp và cực quang bốn mùa|Gói giao diện mở rộng|Đang bật|Tích hợp|Đã cài|Chưa cài|Bị lỗi|Dev nội bộ|Bản độc lập|Xem trước|Tải về|Bật|Bật giao diện này|Tất cả giao diện|Nhập ZIP|Nhập đường dẫn ZIP giao diện...|Nhập|Gỡ cài đặt|Sửa chữa|Gỡ bắt buộc|Gỡ gói giao diện|Sẽ chuyển về Classic Obsidian rồi xóa bộ nhớ đệm và DLC ({size}).|Gỡ cài đặt|Cài giao diện thất bại|Thử lại|Đang kết nối...|Đang tải... {info}|Đang xác minh chữ ký...|Đang giải nén...|Đã tắt tải trực tuyến; hãy nhập tệp ZIP đã ký ngoại tuyến.|Đang tải không gian giao diện...|Màu sắc & Quang học|Hình khối & Biểu trưng|Tự động cập nhật các gói giao diện|Tự động xác minh chữ ký và cập nhật gói chính thức; tắt để nhận thông báo thủ công.|Cập nhật lên v{ver}|Có bản chính thức mới v{ver}|Đã phát hiện gói giao diện trong Borealis độc lập. Hãy gỡ trong phiên bản đó.',
    'pt-BR': 'Galeria de temas|Classic Obsidian|Óptica obsidiana e brilho prismático sutil|Estúdios cerâmicos quentes e aurora sazonal|Pacote de tema externo|Ativo|Integrado|Instalado|Não instalado|Corrompido|Dev local|Independente|Prévia|Baixar|Ativar|Ativar tema|Todos os temas|ZIP local|Caminho do ZIP do tema...|Importar|Desinstalar|Reparar|Forçar remoção|Desinstalar pacote de tema|Voltará para Classic Obsidian e limpará cache e DLC ({size}).|Desinstalar|Falha na instalação|Tentar novamente|Conectando...|Baixando... {info}|Verificando assinatura...|Extraindo...|Downloads desativados; importe um ZIP assinado localmente.|Carregando estúdio do tema...|Cores e Óptica|Geometria e Marca|Atualizar pacotes automaticamente|Verifica e atualiza pacotes oficiais em segundo plano; desative para aviso manual.|Atualizar para v{ver}|Nova versão v{ver} disponível|Pacote detectado no Borealis independente. Remova-o nessa edição.',
  };
  const DICT = Object.freeze(Object.fromEntries(Object.entries(ROWS).map(([l, row]) => {
    const vals = row.split('|'), map = {};
    for (let i = 0; i < KEYS.length; i += 1) map[KEYS[i]] = vals[i] || '';
    return [l, Object.freeze(map)];
  })));
  const normLang = (raw) => {
    const s = S(raw || 'en').trim().toLowerCase();
    return /^zh-(tw|hk)|hant/.test(s) ? 'zh-TW' : s.startsWith('zh') ? 'zh-CN' : s.startsWith('pt') ? 'pt-BR' : (['ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi'].find((k) => s.startsWith(k)) || 'en');
  };
  const lt = (ctx, key, vars) => {
    const l = normLang(ctx?.state?.lang || ctx?.state?.config?.language);
    let txt = (DICT[l] || DICT.en)[key] || DICT.en[key] || '';
    if (!txt) { const rm = getReadme(ctx?.win || G.window || G); txt = (rm?.DICT?.[l] || rm?.DICT?.en)?.[key] || key; }
    if (vars) txt = txt.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? S(vars[k]) : ''));
    return txt;
  };

  const api = Object.freeze({
    renderThemeCover,
    renderClassicDetail,
    renderThemeReadmeCard,
    createCoverLoader,
    sanitizeRepoUrl,
    DEFAULT_BOREALIS_REPO,
    BR_PALS,
    GAL_CSS,
    DICT,
    lt,
    normLang,
  });
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismThemeCovers = api;
  if (typeof window !== 'undefined' && window) window.__agPrismThemeCovers = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
