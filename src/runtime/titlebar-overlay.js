// Electron native Windows titleBarOverlay synchronization (prevents dark/light race on theme switches)
(function (r, f) {
  const a = f(r);
  if (r) r.__agPrismTitleBarOverlay = a;
  if (typeof window !== 'undefined' && window && window !== r) window.__agPrismTitleBarOverlay = a;
  if (typeof module === 'object' && module.exports) module.exports = a;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (G) {
  'use strict';

  let lO = null, lW = '', cvC = null, bW = null, sO = null, rT = 0;
  const gW = (w) => w || (typeof window !== 'undefined' ? window : G);
  const CA = 'data-ag-custom-win-controls', CB = '--ag-prism-winbar-bg', CF = '--ag-prism-winbar-fg';
  const wc = (h, c, f) => {
    const s = h?.style;
    if (c) { h?.setAttribute?.(CA, '1'); s?.setProperty?.(CB, c); s?.setProperty?.(CF, f); }
    else { h?.removeAttribute?.(CA); s?.removeProperty?.(CB); s?.removeProperty?.(CF); }
  };
  const sw = (en, bg, td) => {
    const f = en?.wcvBrowser?.setThemeColor;
    if (typeof f !== 'function' || !bg || (!td && bg === lW)) return;
    lW = td ? '' : bg;
    try { Promise.resolve(f.call(en.wcvBrowser, bg)).catch(() => {}); } catch {}
  };

  const rS = () => { if (sO) syncTitleBarOverlay({ ...sO, isDark: undefined }); };
  const oR = () => {
    if (!sO || rT || typeof bW?.setTimeout !== 'function') return;
    rT = bW.setTimeout(() => { rT = 0; rS(); }, 180);
  };
  function ub() {
    if (rT) try { bW?.clearTimeout?.(rT); } catch {}
    rT = 0;
    if (bW?.removeEventListener) try { bW.removeEventListener('focus', rS); bW.removeEventListener('resize', oR); } catch {}
    bW = sO = null;
  }

  const cl = (v, m) => Math.max(0, Math.min(m, v));
  const cl8 = (v) => cl(Math.round(v), 255);
  const hex2 = (n) => cl8(n).toString(16).padStart(2, '0');
  const rgbToHex = (c) => '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);
  const pNum = (t, sc = 1, a = 0) => {
    const s = String(t ?? '').trim(), p = s.endsWith('%'), v = parseFloat(s);
    return Number.isFinite(v) ? (a ? cl(p ? v / 100 : v, 1) : p ? v * 2.55 : v * sc) : a ? 1 : NaN;
  };

  function parseOverlayRgb(raw, base, doc, aC = true) {
    const s = String(raw || '').trim();
    if (!s || s.toLowerCase() === 'transparent') return null;
    let q = null;
    if (s[0] === '#') {
      const h = s.slice(1), n = h.length, k = n > 4 ? 2 : 1;
      if (/^[0-9a-f]{3,4}$|^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h)) {
        const hx = (i) => parseInt(k > 1 ? h.slice(i * 2, i * 2 + 2) : h[i] + h[i], 16);
        q = [hx(0), hx(1), hx(2), n === k * 4 ? hx(3) / 255 : 1];
      }
    } else {
      const m = /^(?:rgba?\(|color\(\s*srgb\s+)([^)]+)\)$/i.exec(s);
      if (m) {
        const sc = s[0] === 'c' || s[0] === 'C' ? 255 : 1, sl = m[1].split('/'), ch = sl[0].trim().split(/[\s,]+/).filter(Boolean);
        if (ch.length >= 3) {
          const rgb = [0, 1, 2].map((i) => pNum(ch[i], sc));
          if (rgb.every(Number.isFinite)) q = [...rgb, pNum(sl.length > 1 ? sl[1] : ch[3], 1, 1)];
        }
      } else if (aC && doc?.createElement) {
        if (cvC === null) try { cvC = doc.createElement('canvas')?.getContext?.('2d') || false; } catch { cvC = false; }
        if (cvC) {
          cvC.fillStyle = '#010203'; cvC.fillStyle = s;
          const n = String(cvC.fillStyle || '');
          if (n && n !== '#010203') return parseOverlayRgb(n, base, doc, false);
        }
      }
    }
    if (!q || q[3] <= 0) return null;
    const a = q[3];
    if (a < 1 && !base) return null;
    return [0, 1, 2].map((i) => (a < 1 ? Math.round(q[i] * a + base[i] * (1 - a)) : cl8(q[i])));
  }

  function dDk(doc, win) {
    const es = [doc?.body, doc?.documentElement], has = (c, s) => s.split('|').some((k) => c.contains(k));
    for (const e of es) {
      const c = e?.classList;
      if (c?.contains) {
        if (has(c, 'theme-light|light-theme|light')) return false;
        if (has(c, 'theme-dark|dark|dark-theme')) return true;
      }
    }
    let cs = '';
    for (const e of es) {
      let g = '';
      try { g = e && win?.getComputedStyle?.(e)?.getPropertyValue?.('color-scheme') || ''; } catch {}
      cs += ' ' + String(e?.style?.colorScheme || e?.style?.getPropertyValue?.('color-scheme') || g).toLowerCase();
    }
    if (cs.includes('light') !== cs.includes('dark')) return cs.includes('dark');
    try {
      if (win?.matchMedia) {
        const q = (s) => win.matchMedia(`(prefers-color-scheme: ${s})`)?.matches, d = q('dark');
        if (q('light') === true && d !== true) return false;
        if (typeof d === 'boolean') return d;
      }
    } catch {}
    return true;
  }

  function syncTitleBarOverlay(opts = {}) {
    const win = gW(opts.win);
    const doc = opts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    const en = win?.electronNative, h = doc?.documentElement || null, td = opts.teardown === true;
    if (!en) return td && wc(h), null;
    const cc = en.customWindowControls === true || Boolean(doc?.querySelector?.('[data-testid="custom-window-controls"]'));
    const hasWcv = typeof en.wcvBrowser?.setThemeColor === 'function';
    if (!cc && typeof en.setTitleBarOverlay !== 'function' && !hasWcv) return wc(h), null;
    if (td && cc && !hasWcv) return ub(), wc(h), lO = null;

    const ga = (k) => h?.getAttribute?.(k);
    const pal = td ? 'host' : String(opts.palette || 'obsidian'), lp = String(opts.lightPreset || 'crystal'), sId = String(opts.styleId || 'ag-prism-css');
    const okC = td || pal === 'host' || Boolean(doc?.getElementById?.(sId)?.sheet);
    const lv = ga('data-ag-wp-live'), wpOn = !td && (ga('data-ag-prism-wallpaper') === 'on' || lv === '1' || lv === 'dark' || lv === 'light') && ga('data-ag-prism-wallpaper-hole') !== '1';
    const dk = typeof opts.isDark === 'boolean' ? opts.isDark : dDk(doc, win);
    const inVt = !td && h && (h.classList?.contains?.('ag-th-sw') || ga('data-ag-br-vt-freeze') === '1');
    if (inVt && lO && !opts.force) return cc ? (wc(h, lO.color, lO.symbolColor), null) : { ...lO };
    if (td) ub();
    else {
      if (bW !== win) {
        ub();
        if (win?.addEventListener) try { win.addEventListener('focus', rS); win.addEventListener('resize', oR); bW = win; } catch {}
      }
      sO = { win, doc, palette: pal, lightPreset: lp, styleId: sId };
    }

    const [fbBg, fbSym] = pal === 'warm'
      ? (dk ? ['#10100f', '#cec8bc'] : ['#ebe6dc', '#3f3830'])
      : pal === 'host'
        ? (dk ? ['#131313', '#fafafa'] : ['#ffffff', '#000000'])
        : (dk ? ['#09090b', '#c4c4ce'] : lp === 'alabaster' ? ['#ebe6dc', '#3f3830'] : ['#e8eef6', '#334155']);

    let cs = null;
    if (!inVt && h && (okC || wpOn) && win?.getComputedStyle) try { cs = win.getComputedStyle(h); } catch {}
    const pC = (k, b) => parseOverlayRgb(String(cs?.getPropertyValue?.(k) || h?.style?.getPropertyValue?.(k) || '').trim(), b, doc);
    const wpBg = wpOn ? pC('--ag-wp-titlebar-overlay-bg') : null;
    const wpFg = wpBg ? pC('--ag-wp-titlebar-overlay-fg', wpBg) : null;
    const b0 = wpBg ? null : (okC && pC('--background')) || (dk ? [19, 19, 19] : [255, 255, 255]);
    const sC = wpBg || (okC ? pC('--sidebar', b0) : null);
    const color = sC ? rgbToHex(sC) : fbBg, f0 = sC || parseOverlayRgb(color, null, doc);
    const sF = wpBg ? wpFg : (okC ? pC('--secondary-foreground', f0) : null);
    const symbolColor = sF ? rgbToHex(sF) : wpBg ? (dk ? '#fafafa' : '#18181b') : fbSym;

    const wvC = wpBg ? (okC && pC('--background')) || wpBg : b0;
    if (hasWcv && wvC) sw(en, rgbToHex(wvC).toUpperCase(), td);
    if (cc) return td ? (ub(), wc(h), (lO = null)) : wc(h, color, symbolColor), null;
    wc(h);
    if (typeof en.setTitleBarOverlay !== 'function') return (lO = null);
    lO = td ? null : { color, symbolColor };
    try { en.setTitleBarOverlay({ color, symbolColor }); } catch {}
    return { color, symbolColor };
  }

  return {
    parseOverlayRgb,
    rgbToHex,
    syncTitleBarOverlay,
    getLastOverlay: () => (lO ? { ...lO } : null),
    dispose: (doc, win) => {
      ub();
      syncTitleBarOverlay({ win: gW(win), doc, teardown: true });
      lO = cvC = null;
      lW = '';
    },
  };
});
