// Obsidian Prism — Phase 1 Theme Override & ViewTransition Controller (11 locales, 0 innerHTML)
(function (root, factory) {
  const api = factory();
  if (root) root.__agPrismThemeToggle = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismThemeToggle = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function () {
  'use strict';

  const TI = {
    'zh-CN': '浅色|深色|右键自动|壁纸模式（深色光学） · 点击切至浅色模式|已切换浅色模式，壁纸已暂停|切回壁纸模式',
    'zh-TW': '淺色|深色|右鍵自動|桌布模式（深色光學） · 點擊切至淺色模式|已切換淺色模式，桌布已暫停|切回桌布模式',
    en: 'Light|Dark|R-click: Auto|Wallpaper mode (dark optics) · Click for Light mode|Switched to Light mode, wallpaper paused|Back to Wallpaper',
    ja: 'ライト|ダーク|右クリック自動|壁紙モード（ダーク光学） · クリックでライトへ|ライトモードに切替、壁紙を一時停止しました|壁紙モードへ戻す',
    ko: '라이트|다크|우클릭 자동|배경 모드 (다크 광학) · 클릭하여 라이트로 전환|라이트 모드로 전환됨, 배경 일시 중지|배경 모드로 복귀',
    es: 'Claro|Oscuro|Clic der.: Auto|Modo fondo (óptica oscura) · Clic para modo claro|Modo claro activado, fondo en pausa|Volver a fondo',
    fr: 'Clair|Sombre|Clic droit: Auto|Mode fond (optique sombre) · Cliquer pour le mode clair|Mode clair activé, fond en pause|Retour au fond',
    de: 'Hell|Dunkel|Rechtsklick: Auto|Hintergrundmodus (dunkle Optik) · Klicken für hellen Modus|Heller Modus aktiv, Hintergrund pausiert|Zurück zu Hintergrund',
    tr: 'Açık|Koyu|Sağ tık: Oto|Duvar kağıdı modu (koyu optik) · Açık mod için tıklayın|Açık moda geçildi, duvar kağıdı duraklatıldı|Duvar kağıdına dön',
    vi: 'Sáng|Tối|Chuột phải: Tự động|Chế độ hình nền (quang học tối) · Nhấp để sang Sáng|Đã chuyển sang chế độ Sáng, tạm dừng hình nền|Về chế độ hình nền',
    'pt-BR': 'Claro|Escuro|Botão dir.: Auto|Modo papel de parede (ótica escura) · Clique para claro|Modo claro ativado, papel de parede pausado|Voltar ao papel de parede',
  };
  const TC = 'theme-dark|theme-light|dark|light|dark-theme|light-theme'.split('|');
  const NT = 'ag-th-sw';
  const CS = 'color-scheme';

  function createThemeToggleController(ctx) {
    const { W, D, gC, sO, gL, isD, mR, aR, eO, oT, gM, sA } = ctx;
    const ST = setTimeout, CT = clearTimeout;
    const rAF = (f) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(f) : ST(f, 0));
    const de = () => D.documentElement;
    const qs = (s, r = D) => r?.querySelector?.(s) || null;
    const clHas = (e, c) => Boolean(e?.classList?.contains?.(c));
    const isExt = (e) => { const t = e?.getAttribute?.('data-ag-theme-id'); return Boolean((t && t !== 'classic') || e?.getAttribute?.('data-ag-prism-theme-pack')); };
    const sp = (e, k, v) => e?.style?.setProperty?.(k, v);
    const gp = (e, k) => e?.style?.getPropertyValue?.(k) || '';

    let sn = null, dm = '', gn = 0, pd = null, gT = 0, tT = 0, lp = 0, ld = 0, bt = null, idEl = null, idHad = false, wpSeq = 1, wg = 0, vfEl = null, ownFrz = false;
    const VF_ID = 'ag-br-vt-freeze-style';
    const setVfCss = (on) => {
      try {
        if (!vfEl && on && typeof D.createElement === 'function') {
          vfEl = D.getElementById?.(VF_ID) || D.createElement('style');
          if (vfEl) {
            if (!vfEl.id) vfEl.id = VF_ID;
            if (!vfEl.textContent) vfEl.textContent = 'button,a,svg,span{transition:none!important}';
            if (!vfEl.parentNode) (D.head || de())?.appendChild?.(vfEl);
          }
        }
        if (vfEl) vfEl.disabled = !on;
      } catch {}
    };
    const emitVt = (ev) => {
      if (typeof W.CustomEvent !== 'function') return;
      for (const tg of [W, D]) try { tg?.dispatchEvent?.(new W.CustomEvent(ev)); } catch {}
    };
    const vtFrz = (on) => {
      const h = de();
      if (h) on ? sA(h, 'data-ag-br-vt-freeze', '1') : h.removeAttribute?.('data-ag-br-vt-freeze');
      for (const s of ['[data-testid="sidebar-split"]>div:first-child', '[data-testid="pane-titlebar-toolbar"]']) {
        const el = qs(s);
        if (el) on ? sA(el, 'data-ag-br-vt-freeze', '1') : el.removeAttribute?.('data-ag-br-vt-freeze');
      }
      setVfCss(on);
    };
    const clrTr = (emitRes) => { CT(gT); gT = 0; pd = null; de()?.classList?.remove?.(NT); if (ownFrz) { ownFrz = false; vtFrz(false); if (emitRes) emitVt('ag-br:vt-resume'); } };
    const osD = () => (typeof W.matchMedia === 'function' ? W.matchMedia('(prefers-color-scheme: dark)')?.matches : undefined);
    const ov = () => gC().themeOverride || 'auto';
    const isWpOn = () => {
      const h = de(), l = h?.getAttribute?.('data-ag-wp-live');
      return Boolean(h && (h.getAttribute?.('data-ag-prism-wallpaper') === 'on' || l === '1' || l === 'dark' || l === 'light'));
    };
    const rdC = (e) => TC.filter((c) => clHas(e, c));
    const hd = (a, b) => !(a.length ? a : b).some((c) => c.includes('l'));
    const dk = () => (ov() === 'auto' ? hd(rdC(D.body), rdC(de())) : ov() === 'dark');
    const tx = () => (TI[gL()] || TI.en).split('|');

    const dom = (o, h) => {
      const es = [D.body, h || de()], au = o === 'auto';
      if (au && !sn && !idEl) return;
      if (!au && sn && dm === o && es[0] && clHas(es[0], 'theme-' + o) && (!es[1] || clHas(es[1], 'theme-' + o)) && (!idEl || clHas(idEl, 'dark') === (o === 'dark'))) return;
      if (!au) { if (!sn) sn = [rdC(es[0]), rdC(es[1]), gp(es[0], CS), gp(es[1], CS), osD()]; dm = o; }
      const co = au ? osD() : void 0, osF = au && sn && typeof co === 'boolean' && typeof sn[4] === 'boolean' && co !== sn[4], exC = au && sn && dm && es[0] && !clHas(es[0], 'theme-' + dm);
      const ap = (e, u, k) => { e?.classList?.remove?.(...TC.filter((c) => k || c.includes('l') === (u === 'dark'))); e?.classList?.add?.('theme-' + u); sp(e, CS, u); };
      if (sn && (!au || !exC)) {
        if (osF) es.forEach((e) => ap(e, co ? 'dark' : 'light', 1));
        else es.forEach((e, i) => {
          if (!e) return;
          if (!au) return ap(e, o);
          e.classList?.remove?.(...TC); e.classList?.add?.(...sn[i]);
          if (sn[i + 2]) sp(e, CS, sn[i + 2]); else e?.style?.removeProperty?.(CS);
        });
      }
      if (!au && (!idEl || idEl.isConnected === false)) { const e = qs('div.h-full.w-full.dark'); if (e && e !== D.body && e !== de()) { idEl = e; idHad = clHas(e, 'dark'); } }
      if (idEl) {
        const w = au ? (osF ? co : idHad) : o === 'dark';
        if (!(au && exC) && clHas(idEl, 'dark') !== w) w ? idEl.classList?.add?.('dark') : idEl.classList?.remove?.('dark');
        if (au) { idEl = null; idHad = false; }
      }
      if (au) { sn = null; dm = ''; }
    };

    const syncBtn = () => {
      if (!bt?.isConnected) return;
      const t = tx(), p = `${t[dk() ? 0 : 1]} (${t[2]})`;
      sA(bt, 'data-override', ov());
      sA(bt, 'title', p);
      sA(bt, 'aria-label', p);
    };

    const syncWpClient = (enabled, cfg) => {
      try {
        const wc = W?.__agPrismWallpaper;
        if (typeof wc?.applyConfig === 'function') { wc.applyConfig(cfg || { ...(wc.getState?.() || null), enabled }); return true; }
      } catch {}
      return false;
    };

    const sps = (e, s) => {
      if (e?.style) for (const p of s.split(';')) { const i = p.indexOf(':'); if (i > 0) sp(e, p.slice(0, i), p.slice(i + 1)); }
    };
    const wpSave = (enabled, preTheme) => {
      const g = ++wg, h = de();
      const payload = { enabled, ...(preTheme === 'auto' || preTheme === 'dark' || preTheme === 'light' ? { preWallpaperTheme: preTheme } : {}) };
      if (!syncWpClient(enabled, payload.preWallpaperTheme ? { ...(W?.__agPrismWallpaper?.getState?.() || null), ...payload } : null) && h) {
        if (enabled) sA(h, 'data-ag-prism-wallpaper', 'on');
        else { h.removeAttribute?.('data-ag-prism-wallpaper'); h.removeAttribute?.('data-ag-wp-live'); }
      }
      const b = ctx.wP || W?.__agPrismDockBridges?.callWallpaper || W?.__agPrismWallpaperBridge?.call;
      const call = b ? () => b('save-config', payload, W) : (typeof W?.__agPrismWallpaperCall === 'function' ? () => W.__agPrismWallpaperCall(JSON.stringify({ id: ++wpSeq, action: 'save-config', payload })) : null);
      if (!call) return Promise.resolve(null);
      try { return Promise.resolve(call()).then((r) => { if (!isD() && g === wg && r?.config) syncWpClient(enabled, r.config); return r; }).catch(() => null); } catch { return Promise.resolve(null); }
    };

    const tst = (wpPrevOv = null) => {
      try {
        let t = qs('.ag-prism-theme-toast');
        if (!t) { t = D.createElement('div'); t.className = 'ag-cs-ctx-toast ag-prism-theme-toast'; sA(t, 'data-ag-owned', 1); (D.body || de())?.appendChild?.(t); }
        while (t.firstChild) t.removeChild(t.firstChild);
        const ls = tx(), isDk = dk(), eco = gC().performanceMode === 'performance' || de()?.getAttribute?.('data-ag-cs-motion') === 'off';
        const pos = wpPrevOv !== null ? 'top:auto;bottom:24px;left:50%;transform:translateX(-50%);' : 'top:54px;bottom:auto;left:50%;transform:translateX(-50%);';
        const base = `${pos}border-radius:999px;display:flex;align-items:center;gap:10px;white-space:nowrap;backdrop-filter:${eco ? 'none' : 'blur(16px)'};` +
          (isDk
            ? 'background:rgba(20,22,28,.88);color:#f4f4f6;border:1px solid #ffffff24;box-shadow:inset 0 1px 0 #ffffff1f,0 12px 30px -8px #00000085;'
            : 'background:rgba(255,255,255,.92);color:#18181b;border:1px solid #0f172a1a;box-shadow:inset 0 1px 0 #fffffff5,0 10px 28px -8px #0f172a2e,0 2px 6px #0f172a0f;');
        if (wpPrevOv !== null) {
          sps(t, base + 'padding:7px 10px 7px 16px;pointer-events:auto');
          const msg = D.createElement('span'), rb = D.createElement('button');
          const bgN = isDk ? '#f4f4f6' : '#18181b', bgH = isDk ? '#e4e4e7' : '#27272a', fgN = isDk ? '#18181b' : '#fff';
          msg.textContent = ls[4]; rb.type = 'button'; rb.className = 'ag-prism-wp-restore-btn';
          sA(rb, 'data-testid', 'ag-prism-wp-restore-btn'); rb.textContent = ls[5];
          sps(rb, `appearance:none;border-radius:999px;padding:4px 12px;border:0;background:${bgN};color:${fgN};font:600 12px/1.3 inherit;cursor:pointer;flex:none;transition:background-color .14s ease`);
          rb.onpointerenter = () => sp(rb, 'background', bgH);
          rb.onpointerleave = () => sp(rb, 'background', bgN);
          const onRestore = (e) => {
            e?.stopPropagation?.(); CT(tT); tT = 0; try { t.remove(); } catch {}
            if (isD()) return;
            ++gn; clrTr();
            if (wpPrevOv && ov() !== wpPrevOv) { dom(wpPrevOv, de()); sO(wpPrevOv); eO(wpPrevOv); }
            void wpSave(true, wpPrevOv); aR();
            try { oT(); W.dispatchEvent?.(new CustomEvent('ag-prism-theme-switch', { detail: { mode: ov(), resolvedTheme: 'dark', themeOverride: ov(), effectiveTheme: 'dark' } })); } catch {}
          };
          if (typeof rb.addEventListener === 'function') rb.addEventListener('click', onRestore); else rb.onclick = onRestore;
          t.appendChild(msg); t.appendChild(rb); CT(tT); tT = ST(() => { tT = 0; try { t.remove(); } catch {} }, 6000);
        } else {
          sps(t, base + 'padding:7px 16px;pointer-events:none');
          t.textContent = ls[2]; CT(tT); tT = ST(() => { tT = 0; try { t.remove(); } catch {} }, 1800);
        }
      } catch {}
    };

    const tg = (m = 'toggle', ox, oy) => {
      const h = de();
      if (isD() || !h) return { ok: false };
      const nv = m === 'dark' || m === 'light' || m === 'auto' ? m : (pd ?? dk()) ? 'light' : 'dark';
      const ed = nv === 'auto' ? (sn ? hd(sn[0], sn[1]) : hd(rdC(D.body), rdC(h))) : nv === 'dark';
      const rt = ed ? 'dark' : 'light';
      const d = { mode: nv, resolvedTheme: rt, themeOverride: nv, effectiveTheme: rt };
      const g = ++gn, r = bt?.isConnected ? bt.getBoundingClientRect?.() : null, iw = W.innerWidth || 1280, ih = W.innerHeight || 800;
      const x = ox > 0 || ox === 0 ? ox : r?.width ? (r.left + r.width / 2) | 0 : iw - 110;
      const y = oy > 0 || oy === 0 ? oy : r?.height ? (r.top + r.height / 2) | 0 : 48;
      const ok = () => !isD() && g === gn;
      const ext = isExt(h);
      const isBr = h.getAttribute?.('data-ag-theme-id') === 'borealis';
      const hadFrz = ext && h.getAttribute?.('data-ag-br-vt-freeze') === '1';
      const useVt = typeof D.startViewTransition === 'function' && !mR() && gC().performanceMode !== 'performance';
      pd = ed; CT(gT);
      if (!ext) h.classList?.add?.(NT);
      else if (useVt && !hadFrz) {
        ownFrz = true; vtFrz(true);
        if (isBr) {
          const mr = Math.ceil(Math.hypot(Math.max(x, iw - x), Math.max(y, ih - y)));
          sp(h, '--vt-x', `${Math.round(x)}px`); sp(h, '--vt-y', `${Math.round(y)}px`); sp(h, '--vt-r', `${mr}px`);
          emitVt('ag-br:vt-pause');
        }
      }

      let pDone = 0;
      const persistNow = () => { if (!pDone && ok()) { pDone = 1; try { eO(nv); } catch {} } };
      const cm = () => {
        if (!ok()) return;
        dom(nv, h);
        sO(nv); aR();
        persistNow();
        try { W.dispatchEvent?.(new CustomEvent('ag-prism-theme-switch', { detail: { ...d, forceSlotSync: true, deferHeavy: Boolean(ext && (hadFrz || useVt)) } })); } catch {}
      };

      let dn = 0;
      const fn = () => {
        if (dn) return;
        dn = 1;
        if (g !== gn) return;
        clrTr(ext);
        if (!isD()) rAF(() => ST(() => { if (ok()) { persistNow(); try { oT(); } catch {} } }, 0));
      };

      if (useVt) {
        let vt;
        try { vt = D.startViewTransition(cm); } catch { cm(); }
        if (vt?.ready?.then) {
          if (!isBr) {
            const xp = ((x / iw) * 100).toFixed(2), yp = ((y / ih) * 100).toFixed(2);
            const rp = ((Math.hypot(Math.max(x, iw - x), Math.max(y, ih - y)) / (Math.hypot(iw, ih) / Math.SQRT2)) * 100).toFixed(2);
            const c = (z) => `circle(${z}% at ${xp}% ${yp}%)`;
            vt.ready.then(() => { if (ok()) h.animate({ clipPath: [c(0), c(rp)] }, { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }); }).catch(() => {});
          }
          if (vt.finished?.finally) vt.finished.finally(fn); else ST(fn, 400);
          gT = ST(fn, 900);
        } else rAF(fn);
      } else { cm(); rAF(fn); }
      return { ok: true, ...d };
    };

    const mount = () => {
      if (isD() || typeof D.createElement !== 'function') return;
      const ho = qs('[data-testid="pane-titlebar-toolbar"]') || qs('[data-testid="title-menu-bar"]');
      if (!ho) return;
      if (!bt) {
        const b = D.createElement('button'), mk = (t, a) => {
          const n = typeof D.createElementNS === 'function' ? D.createElementNS('http://www.w3.org/2000/svg', t) : D.createElement(t);
          for (const k in a) sA(n, k, a[k]);
          return n;
        }, s = mk('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }), clr = () => { CT(lp); lp = 0; }, au = () => { tg('auto'); tst(); };
        b.id = 'ag-prism-theme-toggle'; b.type = 'button'; sA(b, 'data-ag-owned', 1);
        s.appendChild(mk('path', { class: 'ag-th-moon', d: 'M20.2 12A6.2 6.2 0 0 1 12.4 4.2a7.8 7.8 0 1 0 7.8 7.8z' }));
        s.appendChild(mk('path', { class: 'ag-th-sun', d: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0M12 4v1.8m0 12.4V20M4 12h1.8m12.4 0H20M6.3 6.3l1.3 1.3m8.8 8.8 1.3 1.3m0-11.4-1.3 1.3M7.6 16.4l-1.3 1.3' }));
        b.appendChild(s);
        b.onpointerdown = (e) => { if (!e.button) { ld = 0; clr(); lp = ST(() => { lp = 0; ld = 1; au(); }, 550); } };
        b.onpointerup = b.onpointercancel = b.onpointerleave = clr;
        b.onclick = (e) => { e.stopPropagation(); if (ld) ld = 0; else tg(); };
        b.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); clr(); au(); };
        bt = b;
      }
      const ref = qs('[data-testid="ag-prism-dock-trigger"]', ho) || qs('[data-testid="toggle-overview-panel"]', ho);
      const ch = ho.children, okPos = bt.parentElement === ho && (!ref || (bt.nextElementSibling !== void 0 ? bt.nextElementSibling === ref : Array.isArray(ch) && ch.indexOf(bt) === ch.indexOf(ref) - 1));
      if (!okPos) gM(() => { if (ref) ho.insertBefore(bt, ref); else ho.appendChild(bt); });
      syncBtn();
    };

    const stop = (full) => {
      CT(gT); CT(tT); CT(lp);
      gT = tT = lp = 0;
      pd = null;
      de()?.classList?.remove?.(NT);
      if (ownFrz) { ownFrz = false; vtFrz(false); emitVt('ag-br:vt-resume'); }
      if (full) {
        try { vfEl?.remove?.(); } catch {}
        vfEl = null;
        try { bt?.remove?.(); qs('.ag-prism-theme-toast')?.remove?.(); } catch {}
        bt = null;
        dom('auto');
        try { if (W.__agPrismToggleTheme === tg) delete W.__agPrismToggleTheme; } catch {}
      }
    };

    W.__agPrismToggleTheme = tg;
    return { ov, dk, isWpOn, dom, syncBtn, mount, hasBtn: () => Boolean(bt && bt.isConnected), stop, dispose: () => stop(true) };
  }

  function mountForDock({ W, D, S, sa, patchConfig, ok, isDead, callWp }) {
    const ctl = createThemeToggleController({
      W, D, gC: () => S.config,
      sO: (v) => { S.config.themeOverride = v; ok(() => W?.__agPrism?.sync?.({ themeOverride: v })); },
      gL: () => S.lang || S.config.language || 'en', isD: isDead,
      mR: () => (W?.__agPrismReducedMotion ? !!W.__agPrismReducedMotion(D, W) : (!S.config.ignoreReducedMotion && !!ok(() => W.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches))),
      aR: () => { ctl.syncBtn(); },
      eO: (v) => patchConfig({ themeOverride: v }, { rerender: false }),
      oT: () => ok(() => W?.__agPrism?.syncHostEnhancer?.()),
      gM: (fn) => fn(), sA: sa, wP: callWp,
    });
    return {
      sync: (m = 1) => { ok(() => ctl.dom(S.config.themeOverride || 'auto', D.documentElement)); if (m) ok(() => ctl.mount()); ok(() => ctl.syncBtn()); },
      hasBtn: () => ctl.hasBtn(),
      dispose: () => ctl.dispose(),
    };
  }

  return { createThemeToggleController, mountForDock };
});
