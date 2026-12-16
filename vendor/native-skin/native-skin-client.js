// Obsidian Prism -- Ch29 Native Surfaces Skin Controller (vendor/native-skin/native-skin-client.js)
// Lightweight idempotent style & attribute lifecycle controller (0 polling, 0 style.css bloat, clean destroy).
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const DEFAULT_STYLE_ID = 'ag-prism-native-skin-css';
  const LEGACY_STYLE_ID = 'ag-prism-native-skin-style';
  const ATTR_GATE = 'data-ag-prism-native-skin';
  const ATTR_PALETTE = 'data-ag-ns-palette';
  const ATTR_ACCENT = 'data-ag-ns-accent';
  const ATTR_CORNER = 'data-ag-ns-corner';
  const NO_TR = [
    ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'],
    ['data-ag-no-i18n', '1'], ['data-agi18n-ignore', 'true'], ['data-ag-owned', '1'],
  ];

  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object');
  const markOwned = (el) => { if (isFn(el?.setAttribute)) for (let i = 0; i < NO_TR.length; i++) el.setAttribute(NO_TR[i][0], NO_TR[i][1]); return el; };

  const normPalette = (raw) => {
    const s = String(raw || '').trim().toLowerCase();
    if (s === 'claude' || s === 'warm') return 'warm';
    if (s === 'host') return 'host';
    return 'obsidian';
  };
  const normAccent = (raw) => (String(raw || '').trim().toLowerCase() === 'mono' ? 'mono' : 'follow');
  const normCorner = (raw) => {
    const s = String(raw || '').trim().toLowerCase();
    if (s === 'sharp' || s === 'soft') return s;
    return 'default';
  };

  function createNativeSkinController(opts = {}) {
    const win = opts.win || opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    let enabled = opts.enabled !== false && opts.nativeSkin !== 'off' && opts.nativeSkin !== false;
    let palette = normPalette(opts.palette);
    let accent = normAccent(opts.accentTone);
    let corner = normCorner(opts.cornerStyle);
    let dead = false;
    let styleEl = null;

    const getStyleId = () => opts.styleId || win?.__agPrismNativeSkinStyleId || G.__agPrismNativeSkinStyleId || DEFAULT_STYLE_ID;
    const getCss = () => opts.css || win?.__agPrismNativeSkinCss || G.__agPrismNativeSkinCss || '';

    function applyAttrs() {
      const de = doc?.documentElement;
      if (!de || !isFn(de.setAttribute)) return;
      try {
        de.setAttribute(ATTR_GATE, '1');
        de.setAttribute(ATTR_PALETTE, palette);
        de.setAttribute(ATTR_ACCENT, accent);
        de.setAttribute(ATTR_CORNER, corner);
      } catch {}
    }

    function clearAttrs() {
      const de = doc?.documentElement;
      if (!de || !isFn(de.removeAttribute)) return;
      for (const a of [ATTR_GATE, ATTR_PALETTE, ATTR_ACCENT, ATTR_CORNER]) {
        try { de.removeAttribute(a); } catch {}
      }
    }

    function mountStyle() {
      if (dead || !enabled || !doc?.createElement) return null;
      const css = getCss();
      if (!css) return null;
      const sid = getStyleId();
      let st = isFn(doc.getElementById) ? doc.getElementById(sid) : null;
      if (!st) {
        st = markOwned(doc.createElement('style'));
        st.id = sid;
        st.textContent = css;
        (doc.head || doc.documentElement || doc.body)?.appendChild?.(st);
      } else if (st.textContent !== css) {
        st.textContent = css;
      }
      styleEl = st;
      applyAttrs();
      return st;
    }

    function unmountStyle() {
      const sid = getStyleId();
      try { (isFn(doc?.getElementById) ? doc.getElementById(sid) : styleEl)?.remove?.(); } catch {}
      if (sid !== LEGACY_STYLE_ID) {
        try { doc?.getElementById?.(LEGACY_STYLE_ID)?.remove?.(); } catch {}
      }
      styleEl = null;
      clearAttrs();
    }

    function sync(nextCfg) {
      if (dead) return;
      if (isObj(nextCfg)) {
        if ('nativeSkin' in nextCfg) enabled = nextCfg.nativeSkin !== 'off' && nextCfg.nativeSkin !== false;
        if ('enabled' in nextCfg) enabled = nextCfg.enabled !== false && nextCfg.enabled !== 'off';
        if ('palette' in nextCfg) palette = normPalette(nextCfg.palette);
        if ('accentTone' in nextCfg) accent = normAccent(nextCfg.accentTone);
        if ('cornerStyle' in nextCfg) corner = normCorner(nextCfg.cornerStyle);
      }
      if (enabled) mountStyle();
      else unmountStyle();
    }

    function destroy() {
      if (dead) return;
      dead = true;
      enabled = false;
      unmountStyle();
    }

    if (doc && enabled) mountStyle();
    return {
      sync,
      destroy,
      isEnabled: () => !dead && enabled,
      isMounted: () => Boolean(styleEl && styleEl.isConnected !== false),
      getDebugState: () => ({
        destroyed: dead,
        enabled,
        mounted: Boolean(styleEl && styleEl.isConnected !== false),
        palette,
        accent,
        corner,
      }),
    };
  }

  try { G.__agPrismNativeSkin?.destroy?.(); } catch {}
  const inst = typeof document !== 'undefined' ? createNativeSkinController() : null;
  const api = inst ? Object.assign(inst, { createNativeSkinController }) : { createNativeSkinController };
  G.__agPrismNativeSkin = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismNativeSkin = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
