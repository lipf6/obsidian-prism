// Obsidian Prism — Ch7 极简壁纸设置卡片（4 档导演气质 + 单条 HUD 入口 + 黄金三件套文案 + 折叠微调，纯 DOM 构建）
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const UI_STYLE_ID = 'ag-prism-wallpaper-ui-css';
  const NO_TR = [['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'], ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', ''], ['data-agi18n-ignore', 'true']];
  const i18nMod = G.__agPrismWallpaperSettingsI18n || (typeof require === 'function' ? (() => { try { return require('./settings-ui-i18n.js'); } catch { return null; } })() : null);
  const FB = { title: 'Custom Static / Live Wallpaper', desc: 'Auto-curated director moods, built-in optical masters, and local media.', on: 'On', off: 'Off', stIdle: 'Wallpaper disabled.', stOffline: 'Daemon offline.', errGeneric: 'Action failed.' };
  const WALLPAPER_I18N = i18nMod?.WALLPAPER_I18N || { en: FB };
  const normalizeLang = i18nMod?.normalizeLang || ((r) => (String(r || '').toLowerCase().startsWith('en') ? 'en' : ''));
  const resolveLang = i18nMod?.resolveLang || ((doc, ctx) => normalizeLang(ctx?.lang || ctx?.getLang?.() || doc?.documentElement?.getAttribute?.('data-ag-cs-lang')) || 'en');

  const SETTINGS_UI_CSS = [
    '[data-testid="prism-wallpaper-slot"]{margin-top:10px}',
    '.ag-prism-wp-card,.ag-prism-wp-compat,.ag-prism-wp-meta,.ag-prism-wp-thumb-info,.ag-prism-wp-slider-item{display:flex;flex-direction:column}',
    '.ag-prism-wp-card{gap:10px;padding:12px 14px;border-radius:var(--ag-cs-r-md,10px);background:var(--ag-cs-tonal-2,rgba(20,22,28,.72))}',
    'html[data-ag-cs-theme="light"] .ag-prism-wp-card,html>body:is(.theme-light,.light-theme,.light) .ag-prism-wp-card{background:var(--ag-cs-tonal-2,rgba(255,255,255,.88))}',
    '.ag-prism-wp-row,.ag-prism-wp-summary,.ag-prism-wp-hud-cta{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
    '.ag-prism-wp-meta{gap:2px;flex:1 1 200px;min-width:0}',
    '.ag-prism-wp-title{font-size:13.5px;font-weight:600;color:var(--foreground);line-height:1.35}',
    '.ag-prism-wp-desc{font-size:12px;color:var(--muted-foreground);line-height:1.5}',
    '.ag-prism-wp-summary{padding:9px 11px;border-radius:var(--ag-cs-r-sm,8px);background:var(--ag-cs-tonal-1,rgba(10,11,15,.44))}',
    'html[data-ag-cs-theme="light"] .ag-prism-wp-summary{background:rgba(226,232,242,.72)}',
    '.ag-prism-wp-thumb-wrap,.ag-prism-wp-actions,.ag-prism-wp-path-row{display:flex;align-items:center}',
    '.ag-prism-wp-thumb-wrap{gap:9px;min-width:0;flex:1 1 160px}',
    '.ag-prism-wp-thumb{width:38px;height:24px;border-radius:6px;background-image:linear-gradient(135deg,#141a2b 0%,#2e62cc 55%,#7ca6f0 100%);flex:0 0 auto}',
    '.ag-prism-wp-thumb-info{min-width:0}',
    '.ag-prism-wp-thumb-name{font-size:12px;font-weight:500;color:var(--foreground);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.ag-prism-wp-thumb-sub{font-size:11px;color:var(--muted-foreground)}',
    '.ag-prism-wp-actions,.ag-prism-wp-path-row{gap:6px;flex-wrap:wrap}',
    '.ag-prism-wp-hud-btn{height:30px;padding:0 12px;border:0;border-radius:var(--ag-cs-r-sm,7px);background:var(--primary,#2e62cc);color:#ffffff;font-size:12px;font-weight:600;cursor:pointer}',
    '.ag-prism-wp-hud-btn:hover{opacity:.92}',
    '.ag-prism-wp-studio-hint,.ag-prism-wp-status{color:var(--muted-foreground);line-height:1.48;border-radius:var(--ag-cs-r-sm,7px)}',
    '.ag-prism-wp-studio-hint{font-size:11.5px;padding:7px 10px;background:var(--ag-cs-tonal-1,rgba(10,11,15,.30))}',
    '.ag-prism-wp-status{font-size:11.5px;padding:6px 10px;background:var(--ag-cs-pill-bg,rgba(128,128,128,.08))}',
    '.ag-prism-wp-status[data-tone="ok"]{color:var(--foreground)}',
    '.ag-prism-wp-status[data-tone="warn"]{color:#d97706}',
    '.ag-prism-wp-status[data-tone="error"]{color:#ef4444}',
    '.ag-prism-wp-fold-toggle{align-self:flex-start;padding:2px 0;border:0;background:transparent;color:var(--muted-foreground);font-size:11.5px;cursor:pointer}',
    '.ag-prism-wp-fold-toggle:hover{color:var(--foreground)}',
    '.ag-prism-wp-compat{display:none;gap:8px;padding-top:8px}',
    '.ag-prism-wp-compat[data-open="1"]{display:flex}',
    '.ag-prism-wp-path-row{width:100%}',
    '.ag-prism-wp-path-input{flex:1 1 180px;min-width:0;height:28px;padding:0 9px;border-radius:var(--ag-cs-r-sm,6px);border:1px solid var(--ag-cs-border-1,rgba(128,128,128,.28));background:var(--ag-cs-tonal-1,rgba(10,11,15,.45));color:var(--foreground);font-size:11.5px}',
    'html[data-ag-cs-theme="light"] .ag-prism-wp-path-input{background:rgba(241,245,249,.75)}',
    '.ag-prism-wp-card :is(button,input):focus-visible{outline:2px solid var(--primary,#669df6);outline-offset:2px}',
    '@media (forced-colors: active){.ag-prism-wp-card :is(button,input):focus-visible{outline:2px solid Highlight;outline-offset:2px}}',
    '.ag-prism-wp-sliders{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px 18px;padding-top:2px;width:100%}',
    '.ag-prism-wp-slider-item{display:flex;flex-direction:column;gap:5px;min-width:0}',
    '.ag-prism-wp-slider-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:11.5px;color:var(--muted-foreground)}',
    '.ag-prism-wp-slider-val{font-family:var(--ag-cs-mono-stack,ui-monospace,monospace);font-size:11px;font-variant-numeric:tabular-nums;color:var(--foreground);font-weight:500;padding:1px 6px;border-radius:5px;background:var(--ag-cs-pill-bg,rgba(128,128,128,0.10));border:1px solid var(--ag-cs-border-1,rgba(128,128,128,0.18))}',
    '.ag-prism-wp-range{width:100%;margin:0;accent-color:var(--primary,#669DF6);cursor:pointer;height:18px}',
  ].join('\n');

  const ERRS = { 'unsupported-extension': 'errUnsupportedExt', 'blocked-sensitive-path': 'errSensitivePath', 'symlink-not-allowed': 'errSymlink', 'blocked-unc-or-device': 'errUncDevice', 'invalid-scheme': 'errUncDevice', 'file-not-found': 'errNotFound', 'not-a-regular-file': 'errNotFound', 'file-unreadable': 'errNotFound', 'empty-file': 'errNotFound', 'invalid-magic-bytes': 'errInvalidMagic', 'file-too-large': 'errTooLarge', 'blob-size-limit-exceeded': 'errBlobTooLarge', 'blob-image-only': 'stVideoBlocked', 'video-stream-blocked': 'stVideoBlocked', 'manual-input-required': 'stManualLinux', 'bridge-offline': 'stOffline', 'bridge-disposed': 'stOffline' };
  const WORLD_KEY = { 'obsidian-caustics': 'worldCaustics', 'daylight-blinds': 'worldBlinds', 'liquid-mica': 'worldMica', 'obsidian-facets': 'worldFacets', 'monolith-meridian': 'worldMeridian' };
  const seg = (mk, kids) => mk('div', 'ag-cs-seg-group', null, { role: 'group' }, kids);

  const markOwned = (el) => {
    if (el?.setAttribute) { for (const [k, v] of NO_TR) el.setAttribute(k, v); el.setAttribute('data-ag-owned', '1'); }
    return el;
  };
  const ensureCss = (doc) => {
    if (!doc?.head) return;
    let st = doc.getElementById?.(UI_STYLE_ID);
    if (!st) { st = doc.createElement('style'); st.id = UI_STYLE_ID; markOwned(st); st.textContent = SETTINGS_UI_CSS; doc.head.appendChild(st); }
    else if (st.textContent !== SETTINGS_UI_CSS) st.textContent = SETTINGS_UI_CSS;
  };
  const baseName = (p) => { const s = String(p || '').trim(); const i = Math.max(s.lastIndexOf('/'), s.lastIndexOf('\\')); return i >= 0 ? s.slice(i + 1) : s; };

  function mountWallpaperUi(slotEl, ctx = {}) {
    if (!slotEl) return null;
    const win = ctx.window || (typeof window !== 'undefined' ? window : G);
    const doc = ctx.document || slotEl.ownerDocument || win?.document || (typeof document !== 'undefined' ? document : null);
    if (!doc) return null;
    ensureCss(doc);

    const guard = typeof ctx.runGuardedMut === 'function' ? ctx.runGuardedMut : (fn) => fn();
    const getC = () => win?.__agPrismWallpaper || G.__agPrismWallpaper || null;
    const getB = () => win?.__agPrismWallpaperBridge || G.__agPrismWallpaperBridge || getC()?.bridge || null;

    const prev = slotEl.__agPrismWpUiHandle;
    if (prev?.root?.parentElement === slotEl) {
      prev.updateLang(resolveLang(doc, ctx));
      const c = getC(); if (c?.getState) prev.syncState(c.getState());
      return prev;
    }
    try { prev?.destroy?.(); } catch {}

    const P = 'ag-prism-wp-', T = 'prism-wp-';
    const mk = (tag, cls, txt, attrs, kids) => {
      const n = doc.createElement(tag);
      if (cls) n.className = cls;
      if (txt != null) n.textContent = String(txt);
      if (attrs) for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v));
      if (kids) for (const k of kids) if (k) n.appendChild(k);
      return n;
    };
    const btn = (cls, tid, txt) => { const b = mk('button', cls, txt, { 'data-prism-ignore': '1', ...(tid ? { 'data-testid': tid } : {}) }); b.type = 'button'; return b; };
    const segCls = ctx.btnClass || 'ag-cs-seg-btn data-[pressed]:bg-secondary data-[pressed]:text-foreground';

    let lang = resolveLang(doc, ctx), pack = WALLPAPER_I18N[lang] || WALLPAPER_I18N.en || FB, busy = false, compatOpen = false, custSt = null;
    let st = { enabled: false, mediaPath: '', mediaType: '', opacity: 0.36, blurPx: 0, dimOverlay: 0.45, convOverlay: null, fit: 'cover', pauseOnBlur: true, renderMode: 'idle', lastError: '', activeSlotKey: 'dark', activeSlot: { stage: 'melt', directorMood: 'auto', source: { kind: 'builtin', builtinId: 'obsidian-caustics', path: '' } }, bridgeOnline: Boolean(getB()?.isOnline?.()) };

    const tx = (k) => pack[k] || FB[k] || '';
    const sw = (pfx, onVal) => {
      const bOn = btn(segCls, `${pfx}-on`, tx('on')), bOff = btn(segCls, `${pfx}-off`, tx('off'));
      const grp = mk('div', 'ag-cs-seg-group', null, { role: 'group', 'data-ui-kind': 'switch', 'data-switch-on': onVal ? '1' : '0' }, [mk('span', 'ag-cs-switch-thumb', null, { 'aria-hidden': 'true' }), bOn, bOff]);
      return { grp, bOn, bOff };
    };

    const tEl = mk('span', `${P}title`, tx('title')), dEl = mk('span', `${P}desc`, tx('desc')), enSw = sw(`${T}enable`, false);
    const thSw = mk('div', `${P}thumb`, null, { 'aria-hidden': 'true' }), thName = mk('span', `${P}thumb-name`, tx('worldCaustics')), thSub = mk('span', `${P}thumb-sub`, 'Prism Dock (Alt+Shift+P)');
    const pickB = btn('ag-cs-thought-btn', `${T}pick-btn`, tx('pickBtn')), clrB = btn('ag-cs-thought-btn', `${T}clear-btn`, tx('clearBtn'));
    const moodB = {
      auto: btn(segCls, `${T}mood-auto`, tx('moodAuto')),
      editorial: btn(segCls, `${T}mood-editorial`, tx('moodEditorial')),
      focus: btn(segCls, `${T}mood-focus`, tx('moodFocus')),
      immersive: btn(segCls, `${T}mood-immersive`, tx('moodImmersive')),
    };
    const hudB = btn(`${P}hud-btn`, `${T}open-hud-btn`, tx('openHudBtn'));
    const hintEl = mk('div', `${P}studio-hint`, tx('studioHint'), { 'data-testid': `${T}studio-hint` });
    const stEl = mk('div', `${P}status`, tx('stIdle'), { 'data-testid': `${T}status`, role: 'status', 'data-tone': 'idle' });
    const foldB = btn(`${P}fold-toggle`, `${T}more-toggle`, `${tx('moreFold')} ▾`);
    const pInp = mk('input', `${P}path-input`, null, { 'data-testid': `${T}path-input`, placeholder: tx('pathPh'), autocomplete: 'off', spellcheck: 'false' }); pInp.type = 'text';
    const appB = btn('ag-cs-thought-btn', `${T}apply-btn`, tx('applyBtn'));
    const dv = (c, kids) => mk('div', c, null, null, kids), slGrid = dv(`${P}sliders`);
    const mkSl = (tid, txt, min, max, step, vTxt) => {
      const lbl = mk('span', '', txt), val = mk('span', `${P}slider-val`, vTxt), inp = mk('input', `${P}range`, null, { 'data-testid': tid, 'data-prism-ignore': '1' });
      inp.type = 'range'; inp.min = String(min); inp.max = String(max); inp.step = String(step);
      slGrid.appendChild(dv(`${P}slider-item`, [dv(`${P}slider-head`, [lbl, val]), inp]));
      return { lbl, val, inp };
    };
    const opC = mkSl(`${T}opacity`, tx('opacityLabel'), 0.05, 0.95, 0.01, '36%'), blC = mkSl(`${T}blur`, tx('blurLabel'), 0, 24, 1, '0'), dmC = mkSl(`${T}dim`, tx('dimLabel'), 0, 0.85, 0.01, '45%'), coC = mkSl(`${T}conv-overlay`, tx('convOverlayLabel'), 0, 1, 0.01, '52%');
    const fitLbl = mk('span', `${P}desc`, tx('fitLabel')), covB = btn(segCls, `${T}fit-cover`, tx('fitCover')), conB = btn(segCls, `${T}fit-contain`, tx('fitContain'));
    const pzLbl = mk('span', `${P}desc`, tx('pauseBlurLabel')), pzSw = sw(`${T}pause-blur`, true);
    const cmpBox = mk('div', `${P}compat`, null, { 'data-open': '0' }, [dv(`${P}path-row`, [pInp, appB]), slGrid, dv(`${P}row`, [fitLbl, seg(mk, [covB, conB])]), dv(`${P}row`, [pzLbl, pzSw.grp])]);
    const card = markOwned(mk('div', `${P}card`, null, { 'data-testid': 'prism-wallpaper-card', 'data-ag-cs-lang': lang }, [
      dv(`${P}row`, [dv(`${P}meta`, [tEl, dEl]), enSw.grp]),
      dv(`${P}summary`, [dv(`${P}thumb-wrap`, [thSw, dv(`${P}thumb-info`, [thName, thSub])]), dv(`${P}actions`, [pickB, clrB])]),
      dv(`${P}hud-cta`, [seg(mk, [moodB.auto, moodB.editorial, moodB.focus, moodB.immersive]), hudB]),
      hintEl, stEl, foldB, cmpBox,
    ]));

    const setPr = (b, on) => { b.setAttribute('aria-pressed', on ? 'true' : 'false'); if (on) b.setAttribute('data-pressed', ''); else b.removeAttribute('data-pressed'); };
    const applyCfg = (cfg) => { const c = getC(); st = c?.applyConfig ? c.applyConfig(cfg) : { ...st, ...cfg, lastError: '' }; };
    const errText = (code) => tx(ERRS[code] || 'errGeneric');
    const setSt = (tone, key) => { custSt = key ? { tone, text: tx(key) } : null; };

    function statusView() {
      if (custSt) return custSt;
      const on = st.bridgeOnline !== undefined ? st.bridgeOnline : Boolean(getB()?.isOnline?.());
      if (!on) return { tone: 'warn', text: tx('stOffline') };
      if (st.lastError || st.mediaError) return { tone: 'error', text: errText(st.lastError || st.mediaError) };
      if (!st.enabled) return { tone: 'idle', text: tx('stIdle') };
      if (st.renderMode === 'blob-fallback') return { tone: 'warn', text: tx('stBlobFallback') };
      if (st.renderMode === 'builtin' || st.renderMode === 'fallback-builtin') return { tone: 'ok', text: tx('stActiveBuiltin') };
      return st.mediaType === 'video' ? { tone: 'ok', text: tx('stActiveVid') } : st.mediaType === 'image' ? { tone: 'ok', text: tx('stActiveImg') } : { tone: 'idle', text: tx('stIdle') };
    }

    function render() {
      guard(() => {
        enSw.grp.setAttribute('data-switch-on', st.enabled ? '1' : '0'); setPr(enSw.bOn, st.enabled); setPr(enSw.bOff, !st.enabled);
        const sl = st.slots?.dark || st.activeSlot || {}, src = sl.source || {};
        const worldKey = WORLD_KEY[src.builtinId] || 'worldCaustics';
        const displayName = src.kind === 'builtin'
          ? tx(worldKey)
          : src.kind === 'steam' && src.steamId
            ? `Steam #${src.steamId}`
            : src.kind === 'local' && src.path
              ? baseName(src.path)
              : src.kind === 'none'
                ? tx('noSource')
                : src.path
                  ? baseName(src.path)
                  : st.mediaPath
                    ? baseName(st.mediaPath)
                    : tx('noSource');
        thName.textContent = displayName;
        thSub.textContent = 'Prism Dock (Alt+Shift+P)';
        if (st.swatches?.[0]?.hex) thSw.style.backgroundImage = `linear-gradient(135deg,#12151f 0%,${st.swatches[0].hex} 100%)`;

        const mood = ['auto', 'editorial', 'focus', 'immersive'].includes(sl.directorMood) ? sl.directorMood : 'auto';
        for (const [k, b] of Object.entries(moodB)) setPr(b, mood === k);
        const slotPath = src.kind === 'local' ? (src.path || '') : src.kind ? '' : (st.mediaPath || '');
        if (doc.activeElement !== pInp && pInp.value !== slotPath) pInp.value = slotPath;

        const num = (v, fb) => (Number.isFinite(Number(v)) ? Number(v) : fb);
        const op = num(sl.exposure ?? st.opacity, 0.36), bl = num(sl.blurPx ?? st.blurPx, 0), dm = num(st.dimOverlay, 0.45);
        const coDef = 0.52;
        const co = st.convOverlay === null || st.convOverlay === undefined ? coDef : num(st.convOverlay, coDef);
        opC.inp.value = String(op); opC.val.textContent = `${Math.round(op * 100)}%`;
        blC.inp.value = String(bl); blC.val.textContent = `${Math.round(bl)}`;
        dmC.inp.value = String(dm); dmC.val.textContent = `${Math.round(dm * 100)}%`;
        coC.inp.value = String(co); coC.val.textContent = `${Math.round(co * 100)}%`;

        const isCon = (sl.fit || st.fit) === 'contain'; setPr(covB, !isCon); setPr(conB, isCon);
        const pBl = st.pauseOnBlur !== false; pzSw.grp.setAttribute('data-switch-on', pBl ? '1' : '0'); setPr(pzSw.bOn, pBl); setPr(pzSw.bOff, !pBl);
        pickB.disabled = appB.disabled = clrB.disabled = busy;
        const sv = statusView(); stEl.setAttribute('data-tone', sv.tone); stEl.textContent = sv.text;
      });
    }

    function updateLang(raw) {
      const nav = (win && 'navigator' in win && win.navigator) || (G && 'navigator' in G && G.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
      const next = normalizeLang(raw) || normalizeLang(nav?.language || '') || 'en';
      if (next === lang) return;
      lang = next; pack = WALLPAPER_I18N[lang] || WALLPAPER_I18N.en || FB; custSt = null;
      guard(() => {
        card.setAttribute('data-ag-cs-lang', lang);
        for (const [n, k] of [[tEl, 'title'], [dEl, 'desc'], [enSw.bOn, 'on'], [enSw.bOff, 'off'], [pickB, 'pickBtn'], [clrB, 'clearBtn'], [moodB.auto, 'moodAuto'], [moodB.editorial, 'moodEditorial'], [moodB.focus, 'moodFocus'], [moodB.immersive, 'moodImmersive'], [hudB, 'openHudBtn'], [hintEl, 'studioHint'], [appB, 'applyBtn'], [opC.lbl, 'opacityLabel'], [blC.lbl, 'blurLabel'], [dmC.lbl, 'dimLabel'], [coC.lbl, 'convOverlayLabel'], [fitLbl, 'fitLabel'], [covB, 'fitCover'], [conB, 'fitContain'], [pzLbl, 'pauseBlurLabel'], [pzSw.bOn, 'on'], [pzSw.bOff, 'off']]) n.textContent = tx(k);
        foldB.textContent = `${tx('moreFold')} ${compatOpen ? '▴' : '▾'}`;
        pInp.setAttribute('placeholder', tx('pathPh'));
      });
      render();
    }

    const syncState = (next) => { if (next && typeof next === 'object') { st = { ...st, ...next }; render(); } };
    async function savePatch(patch, opts = {}) {
      const b = getB();
      if (!b?.isOnline()) { setSt('warn', 'stOffline'); render(); return { ok: false, offline: true }; }
      if (!opts.silentBusy) { busy = true; setSt('idle', 'stSaving'); render(); }
      try {
        const res = await b.saveConfig(patch);
        if (res?.ok && res.config) { custSt = null; applyCfg(res.config); }
        else { custSt = { tone: 'error', text: errText(res?.code) }; if (res?.config) st = { ...st, ...res.config }; }
        return res;
      } finally { busy = false; render(); }
    }

    const clampN = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
    const buildRecipePatch = (sk, nextSlot) => {
      const src = nextSlot?.source && typeof nextSlot.source === 'object' ? nextSlot.source : {};
      const mk =
        (typeof st.curator?.mediaKey === 'string' && st.curator.mediaKey) ||
        (src.kind === 'steam' && src.steamId ? `steam:${src.steamId}` : '') ||
        (src.kind === 'local' ? (src.assetId ? `local:${src.assetId}` : src.path ? `path:${String(src.path).toLowerCase()}` : '') : '') ||
        (st.mediaPath ? `path:${String(st.mediaPath).toLowerCase()}` : '') ||
        `builtin:${src.builtinId || 'obsidian-caustics'}`;
      if (!mk || mk.length > 512 || mk === '__proto__' || mk === 'constructor' || mk === 'prototype') return null;
      const adv = nextSlot?.advanced || {};
      const fm = adv.focalMode === 'left' || adv.focalMode === 'center' || adv.focalMode === 'right' ? adv.focalMode : 'auto';
      const dm = ['auto', 'editorial', 'focus', 'immersive'].includes(nextSlot?.directorMood) ? nextSlot.directorMood : 'auto';
      return {
        [mk]: {
          stage: nextSlot?.stage === 'island' || nextSlot?.stage === 'aperture' ? nextSlot.stage : 'melt',
          directorMood: dm,
          depthSandwich: adv.depthSandwich === 'off' || adv.depthSandwich === false ? 'off' : 'auto',
          exposure: Number(clampN(Number(nextSlot?.exposure ?? st.opacity ?? 0.36), 0.05, 0.95).toFixed(2)),
          blurPx: Math.round(clampN(Number(nextSlot?.blurPx ?? st.blurPx ?? 0), 0, 24)),
          focalMode: fm,
          selectedSwatchIndex: Math.round(clampN(Number(adv.selectedSwatchIndex ?? 0), 0, 3)),
          customized: true,
          updatedAt: Date.now(),
        },
      };
    };

    const on = (n, ev, fn) => n.addEventListener(ev, fn);
    on(foldB, 'click', () => { compatOpen = !compatOpen; cmpBox.setAttribute('data-open', compatOpen ? '1' : '0'); foldB.textContent = `${tx('moreFold')} ${compatOpen ? '▴' : '▾'}`; });
    on(enSw.bOn, 'click', () => { const tp = String(pInp.value || '').trim(); void savePatch(tp && tp !== st.mediaPath ? { enabled: true, mediaPath: tp } : { enabled: true }); });
    on(enSw.bOff, 'click', () => void savePatch({ enabled: false }));
    for (const [k, b] of Object.entries(moodB)) {
      on(b, 'click', () => {
        const sk = 'dark', cs = st.slots?.dark || st.activeSlot || {}, ns = { ...cs, directorMood: k };
        const rec = buildRecipePatch(sk, ns);
        getC()?.previewVisualVars?.({ directorMood: k });
        void savePatch({ enabled: true, slot: sk, slots: { [sk]: ns }, ...(rec ? { mediaRecipes: rec } : {}) }, { silentBusy: true });
      });
    }
    on(hudB, 'click', async () => { const r = await getC()?.openHud?.(true); if (!r?.ok) await getB()?.dispatchUi?.({ command: 'open-hud' }); });
    const runB = async (stKey, fn) => {
      if (busy) return;
      const b = getB(); if (!b?.isOnline()) { setSt('warn', 'stOffline'); render(); return; }
      busy = true; if (stKey) setSt('idle', stKey); render();
      try { await fn(b); } finally { busy = false; render(); }
    };
    on(pickB, 'click', () => void runB('stPicking', async (b) => {
      const res = await b.pickMedia({ autoEnable: true, slot: 'dark' });
      if (res?.canceled) setSt('idle', 'stCanceled');
      else if (res?.manualRequired) { compatOpen = true; cmpBox.setAttribute('data-open', '1'); foldB.textContent = `${tx('moreFold')} ▴`; setSt('warn', 'stManualLinux'); try { pInp.focus?.(); } catch {} }
      else if (res?.ok && res.config) { custSt = null; pInp.value = res.config.mediaPath || ''; applyCfg(res.config); }
      else custSt = { tone: 'error', text: errText(res?.code) };
    }));
    on(appB, 'click', () => { const tp = String(pInp.value || '').trim(); void savePatch(tp ? { mediaPath: tp, enabled: true } : { mediaPath: '', enabled: false }); });
    on(pInp, 'keydown', (ev) => { if (ev?.key === 'Enter') { ev.preventDefault?.(); appB.click?.(); } });
    on(clrB, 'click', () => void runB('', async (b) => {
      const res = await b.clearMedia();
      if (res?.ok && res.config) { pInp.value = ''; setSt('idle', 'stCleared'); applyCfg(res.config); }
      else custSt = { tone: 'error', text: errText(res?.code) };
    }));

    const bindSl = (ctrl, key, fmt) => {
      on(ctrl.inp, 'input', () => { const v = Number(ctrl.inp.value); if (Number.isFinite(v)) { st[key] = v; ctrl.val.textContent = fmt(v); getC()?.previewVisualVars?.({ [key]: v }); } });
      on(ctrl.inp, 'change', () => {
        const v = Number(ctrl.inp.value);
        if (!Number.isFinite(v)) return;
        const sk = 'dark', cs = st.slots?.dark || st.activeSlot || {};
        const ns = { ...cs, ...(key === 'opacity' ? { exposure: v } : key === 'blurPx' ? { blurPx: v } : {}) };
        const rec = buildRecipePatch(sk, ns);
        void savePatch({ slot: sk, [key]: v, ...(rec ? { mediaRecipes: rec } : {}) }, { silentBusy: true });
      });
    };
    bindSl(opC, 'opacity', (v) => `${Math.round(v * 100)}%`);
    bindSl(blC, 'blurPx', (v) => `${Math.round(v)}`);
    bindSl(dmC, 'dimOverlay', (v) => `${Math.round(v * 100)}%`);
    bindSl(coC, 'convOverlay', (v) => `${Math.round(v * 100)}%`);
    for (const [b, f] of [[covB, 'cover'], [conB, 'contain']]) on(b, 'click', () => { getC()?.previewVisualVars?.({ fit: f }); void savePatch({ slot: 'dark', fit: f }, { silentBusy: true }); });
    for (const [b, v] of [[pzSw.bOn, true], [pzSw.bOff, false]]) on(b, 'click', () => void savePatch({ pauseOnBlur: v }, { silentBusy: true }));

    let unsub = null; const c = getC();
    if (c) {
      if (c.getState) st = { ...st, ...c.getState() };
      if (c.subscribe) unsub = c.subscribe((nx) => { if (card.isConnected === false) { try { unsub?.(); } catch {} unsub = null; return; } syncState(nx); });
    }
    guard(() => { while (slotEl.firstChild) slotEl.removeChild(slotEl.firstChild); slotEl.hidden = false; slotEl.removeAttribute?.('hidden'); slotEl.appendChild(card); });
    render();

    const b = getB();
    if (b?.isOnline() && !st.mediaPath && !st.enabled) void b.getConfig().then((r) => { if (r?.ok && r.config) { const lc = getC(); syncState(lc?.applyConfig ? lc.applyConfig(r.config) : { ...r.config, bridgeOnline: true }); } });

    const handle = { root: card, updateLang, syncState, destroy() { try { unsub?.(); } catch {} unsub = null; try { card.remove?.(); } catch {} if (slotEl.__agPrismWpUiHandle === handle) slotEl.__agPrismWpUiHandle = null; } };
    slotEl.__agPrismWpUiHandle = handle;
    return handle;
  }

  const exported = { UI_STYLE_ID, SETTINGS_UI_CSS, WALLPAPER_I18N, mountWallpaperUi };
  G.__prismMountWallpaperUi = mountWallpaperUi; G.__agPrismWallpaperSettingsUi = exported;
  if (typeof window !== 'undefined') { window.__prismMountWallpaperUi = mountWallpaperUi; window.__agPrismWallpaperSettingsUi = exported; }
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
