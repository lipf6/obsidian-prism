// Obsidian Prism -- Ch27 S3 Customizations In-Page Back & Scroll Restore (vendor/codex-flow/codex-flow-customizations-nav.js)
// #225: mounts in-page [<- Back] button on /customizations/* detail views & restores list scrollTop on return.
// Pure DOM APIs only, SVG setAttribute('class', ...), pure ASCII CSS, 0 :has(), 100% --ag-prism-*, 11 locales (0 CJK in non-CJK).
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const STYLE_ID = 'ag-prism-cust-nav-css';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const LIST_RE = /^\/customizations\/?$/i;
  const DETAIL_RE = /^\/customizations\/.+$/i;
  const LIST_SCROLLER_SEL = '[data-testid="customizations-list"],[data-testid="customizations-view"],[data-testid="autoscroll-viewport"],main';
  const DETAIL_MOUNT_SEL = '[data-testid="customizations-detail-header"],[data-testid="customizations-detail"],main';
  const NO_TR = 'translate:no,data-no-translate:true,data-ag-localization-skip:true,data-agy-no-translate:true,data-antigravity-zh-skip:1,data-ag-no-i18n:1,data-agi18n-ignore:true,data-ag-owned:1'.split(',').map((s) => s.split(':'));
  const SUPPORTED_LOCALES = Object.freeze(['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']);

  const I18N = Object.freeze({
    'zh-CN': { back: '返回', backTitle: '返回自定义列表' },
    'zh-TW': { back: '返回', backTitle: '返回自訂清單' },
    en: { back: 'Back', backTitle: 'Back to Customizations' },
    ja: { back: '戻る', backTitle: 'カスタマイズ一覧へ戻る' },
    ko: { back: '뒤로', backTitle: '사용자 지정 목록으로 돌아가기' },
    es: { back: 'Volver', backTitle: 'Volver a Personalizaciones' },
    fr: { back: 'Retour', backTitle: 'Retour aux personnalisations' },
    de: { back: 'Zurueck', backTitle: 'Zurueck zu Anpassungen' },
    tr: { back: 'Geri', backTitle: 'Ozellestirmelere don' },
    vi: { back: 'Quay lai', backTitle: 'Quay lai Tuy chinh' },
    'pt-BR': { back: 'Voltar', backTitle: 'Voltar para Personalizacoes' },
  });

  const CUST_NAV_CSS = [
    'html[data-ag-cs-style]{',
    '& .ag-cf-cust-back{appearance:none;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;margin:0 0 8px 0;border-radius:10px;background:var(--ag-prism-bg-elevated);border:1px solid var(--ag-prism-border-default);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-surface);color:var(--ag-prism-text-primary);font:500 12.5px/1.2 var(--font-sans,system-ui,sans-serif);cursor:pointer;transition:background-color .14s ease,border-color .14s ease,transform .14s ease;&:hover{background:var(--ag-prism-bg-hover);border-color:var(--ag-prism-accent-border);transform:translateX(-1px);}}',
    '& .ag-cf-cust-back[data-floating="1"]{position:fixed;top:52px;left:286px;z-index:9935;background:var(--ag-prism-bg-popover);box-shadow:inset 0 1px 0 var(--ag-prism-glass-sheen),var(--ag-prism-shadow-popover);}',
    '}',
  ].join('\n');

  const isFn = (v) => typeof v === 'function';
  const markOwned = (el) => { if (isFn(el?.setAttribute)) for (let i = 0; i < NO_TR.length; i++) el.setAttribute(NO_TR[i][0], NO_TR[i][1]); return el; };

  function normalizeLang(raw, win) {
    let s = String(raw || '').trim().toLowerCase().replace(/_/g, '-');
    if (!s || s === 'auto') s = String(win?.navigator?.language || 'en').toLowerCase().replace(/_/g, '-');
    if (s === 'yue' || s.startsWith('yue-')) return 'zh-CN';
    if (s.startsWith('zh')) return /tw|hk|mo|hant/.test(s) ? 'zh-TW' : 'zh-CN';
    for (const loc of ['ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi']) if (s.startsWith(loc)) return loc;
    return s.startsWith('pt') ? 'pt-BR' : 'en';
  }

  const t = (lang, key) => (I18N[I18N[lang] ? lang : normalizeLang(lang)] || I18N.en)[key] || I18N.en[key] || key;

  function mkBackSvg(doc) {
    if (!isFn(doc?.createElementNS)) return doc.createElement('span');
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'ag-cf-cust-back-ico');
    for (const [k, v] of [['width', '13'], ['height', '13'], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.9'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) svg.setAttribute(k, v);
    for (const d of ['M19 12H5', 'M12 19l-7-7 7-7']) { const p = doc.createElementNS(SVG_NS, 'path'); p.setAttribute('d', d); svg.appendChild(p); }
    return svg;
  }

  function getRoutePath(win) {
    const p = String(win?.location?.pathname || '');
    if (LIST_RE.test(p) || DETAIL_RE.test(p)) return p;
    const h = String(win?.location?.hash || '').replace(/^#/, '');
    return LIST_RE.test(h) || DETAIL_RE.test(h) ? h : p;
  }

  function createCustomizationsNavController(opts = {}) {
    const win = opts.win || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || win?.document || (typeof document !== 'undefined' ? document : null);
    const getLang = isFn(opts.getLang) ? opts.getLang : () => 'en';
    const tr = (k) => t(getLang(), k);

    let dead = false, styleEl = null, btnEl = null, scrollerEl = null;
    let lastRoute = '', savedListScrollTop = 0, enteredFromList = false, pendingRestore = false, restoreRaf = 0;
    let origPushState = null, origReplaceState = null, wrappedPush = null, wrappedReplace = null;
    const unsubs = [];

    function ensureStyle() {
      if (dead || !doc?.createElement) return null;
      let st = isFn(doc.getElementById) ? doc.getElementById(STYLE_ID) : null;
      if (!st) { st = markOwned(doc.createElement('style')); st.id = STYLE_ID; st.textContent = CUST_NAV_CSS; (doc.head || doc.documentElement || doc.body)?.appendChild?.(st); }
      else if (st.textContent !== CUST_NAV_CSS) st.textContent = CUST_NAV_CSS;
      return (styleEl = st);
    }

    const onListScroll = () => { if (!dead && scrollerEl && LIST_RE.test(getRoutePath(win))) savedListScrollTop = Number(scrollerEl.scrollTop) || 0; };
    function bindListScroller() {
      const el = doc?.querySelector?.(LIST_SCROLLER_SEL) || null;
      if (el === scrollerEl) return;
      if (scrollerEl && isFn(scrollerEl.removeEventListener)) try { scrollerEl.removeEventListener('scroll', onListScroll); } catch {}
      scrollerEl = el;
      if (scrollerEl && isFn(scrollerEl.addEventListener)) scrollerEl.addEventListener('scroll', onListScroll, { passive: true });
    }
    const removeBackBtn = () => { try { btnEl?.remove?.(); } catch {} btnEl = null; };

    function scheduleRestoreScroll() {
      if (restoreRaf) { try { win?.cancelAnimationFrame?.(restoreRaf); } catch {} restoreRaf = 0; }
      const apply = () => {
        restoreRaf = 0;
        if (dead || !LIST_RE.test(getRoutePath(win))) return;
        bindListScroller();
        if (scrollerEl) { scrollerEl.scrollTop = savedListScrollTop; pendingRestore = false; }
      };
      if (isFn(win?.requestAnimationFrame)) restoreRaf = win.requestAnimationFrame(apply);
      else apply();
    }

    function navigateBackToList() {
      if (dead) return;
      pendingRestore = true;
      if (enteredFromList && isFn(win?.history?.back)) {
        enteredFromList = false;
        try { win.history.back(); return; } catch {}
      }
      if (isFn(origPushState || win?.history?.pushState)) try { (origPushState || win.history.pushState).call(win.history, null, '', '/customizations'); } catch {}
      try { const Ev = win?.PopStateEvent || win?.Event || G.Event; if (isFn(Ev) && isFn(win?.dispatchEvent)) win.dispatchEvent(new Ev('popstate')); } catch {}
      sync();
    }

    function ensureBackBtn() {
      if (dead || !doc?.createElement) return;
      ensureStyle();
      const mount = doc.querySelector?.(DETAIL_MOUNT_SEL) || doc.body;
      if (!mount) return;
      const isFloating = mount === doc.body;
      if (!btnEl || btnEl.isConnected === false || btnEl.parentNode !== mount) {
        removeBackBtn();
        btnEl = markOwned(doc.createElement('button'));
        btnEl.type = 'button'; btnEl.className = 'ag-cf-cust-back';
        btnEl.setAttribute('data-ag-cs-prism-box', '1'); btnEl.setAttribute('data-ag-cs-prism-reflect', 'bottom');
        btnEl.addEventListener('click', (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); navigateBackToList(); });
        if (!isFloating && mount.firstChild && isFn(mount.insertBefore)) mount.insertBefore(btnEl, mount.firstChild);
        else mount.appendChild(btnEl);
      }
      btnEl.setAttribute('data-floating', isFloating ? '1' : '0');
      const lbl = tr('back'), tip = tr('backTitle');
      btnEl.setAttribute('title', tip); btnEl.setAttribute('aria-label', tip);
      while (btnEl.firstChild) btnEl.removeChild(btnEl.firstChild);
      btnEl.appendChild(mkBackSvg(doc));
      const sp = doc.createElement('span'); sp.textContent = lbl; btnEl.appendChild(sp);
    }

    function sync() {
      if (dead || !doc) return;
      const route = getRoutePath(win), isList = LIST_RE.test(route), isDetail = DETAIL_RE.test(route);
      if (LIST_RE.test(lastRoute) && isDetail) {
        if (scrollerEl) savedListScrollTop = Number(scrollerEl.scrollTop) || savedListScrollTop;
        enteredFromList = true;
      }
      if (DETAIL_RE.test(lastRoute) && isList) pendingRestore = true;
      lastRoute = route;
      if (isDetail) { ensureBackBtn(); return; }
      removeBackBtn();
      if (isList) { bindListScroller(); if (pendingRestore) scheduleRestoreScroll(); }
    }

    function installHistoryHooks() {
      const h = win?.history;
      if (h && isFn(h.pushState) && !wrappedPush) {
        let basePush = h.pushState;
        while (basePush && isFn(basePush.__agPrismCustOrig)) basePush = basePush.__agPrismCustOrig;
        origPushState = basePush;
        const prevPush = basePush;
        wrappedPush = function agPrismPushState() {
          if (!dead && LIST_RE.test(getRoutePath(win)) && scrollerEl) savedListScrollTop = Number(scrollerEl.scrollTop) || savedListScrollTop;
          const res = prevPush.apply(this, arguments);
          if (!dead) sync();
          return res;
        };
        wrappedPush.__agPrismCustOrig = prevPush;
        try { h.pushState = wrappedPush; } catch { origPushState = null; wrappedPush = null; }
      }
      if (h && isFn(h.replaceState) && !wrappedReplace) {
        let baseRep = h.replaceState;
        while (baseRep && isFn(baseRep.__agPrismCustOrig)) baseRep = baseRep.__agPrismCustOrig;
        origReplaceState = baseRep;
        const prevRep = baseRep;
        wrappedReplace = function agPrismReplaceState() {
          const res = prevRep.apply(this, arguments);
          if (!dead) sync();
          return res;
        };
        wrappedReplace.__agPrismCustOrig = prevRep;
        try { h.replaceState = wrappedReplace; } catch { origReplaceState = null; wrappedReplace = null; }
      }
      if (isFn(win?.addEventListener)) {
        const onPop = () => sync();
        win.addEventListener('popstate', onPop); win.addEventListener('hashchange', onPop);
        unsubs.push(() => win.removeEventListener('popstate', onPop), () => win.removeEventListener('hashchange', onPop));
      }
    }

    function destroy() {
      if (dead) return;
      dead = true;
      if (restoreRaf) { try { win?.cancelAnimationFrame?.(restoreRaf); } catch {} restoreRaf = 0; }
      if (scrollerEl && isFn(scrollerEl.removeEventListener)) try { scrollerEl.removeEventListener('scroll', onListScroll); } catch {}
      scrollerEl = null;
      while (unsubs.length) try { unsubs.pop()(); } catch {}
      const h = win?.history;
      if (h && wrappedPush && h.pushState === wrappedPush) try { h.pushState = origPushState; } catch {}
      if (h && wrappedReplace && h.replaceState === wrappedReplace) try { h.replaceState = origReplaceState; } catch {}
      origPushState = null; wrappedPush = null; origReplaceState = null; wrappedReplace = null;
      removeBackBtn();
      try { (isFn(doc?.getElementById) ? doc.getElementById(STYLE_ID) : styleEl)?.remove?.(); } catch {}
      styleEl = null;
    }

    installHistoryHooks();
    sync();
    return { sync, destroy, getDebugState: () => ({ destroyed: dead, route: lastRoute, savedListScrollTop, hasBackBtn: Boolean(btnEl && btnEl.isConnected !== false) }) };
  }

  const api = { STYLE_ID, CUST_NAV_CSS, SUPPORTED_LOCALES, I18N, normalizeLang, t, createCustomizationsNavController };
  G.__agPrismCodexFlowCustNav = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismCodexFlowCustNav = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
