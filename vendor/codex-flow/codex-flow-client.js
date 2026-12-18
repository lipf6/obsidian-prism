// Obsidian Prism -- Ch27 Codex Flow Client: Quiet Trace & Inline Image Gallery Host (vendor/codex-flow/codex-flow-client.js)
// Legacy tool-step folding retired in favor of Antigravity 2.39.0 native worked-for / tool-group collapsibles. Zero innerHTML.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const ATTR_FLOW_ON = 'data-ag-cs-codex-flow';
  const NO_TR = [['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'], ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', ''], ['data-agi18n-ignore', 'true'], ['data-ag-owned', '1']];
  const NAV_SEL = '[data-testid="conversation-navigator"],[data-testid="conversation-navigator-turn"]';
  const TURN_SCOPE = '[data-testid="conversation-turn"],[data-ag-cf-turn="1"],[data-turn-index]';
  const TURN_CONTENT_SEL = '[data-testid="planner-response-text"],[data-testid="agent-response"],[data-testid="user-message"],[data-testid="user-message-bubble"],[data-testid="worked-for-collapsible"]';
  const MUT_ATTR_FILTER = ['aria-expanded', 'data-status', 'data-state', 'data-error', 'href', 'src', 'alt', 'data-uri', 'data-path', 'title', 'data-ag-turn-running'];
  const PRISM_OVERLAY_RE = /(?:^|\s)ag-(?:cs|prism)-/;
  const HOST_TURN_TIDS = new Set(['conversation-turn', 'conversation-view', 'autoscroll-viewport', 'planner-response-text', 'agent-response']);
  const unwrapCache = new WeakMap();

  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object');
  const ga = (el, k) => (isFn(el?.getAttribute) ? el.getAttribute(k) : null);
  const sa = (el, k, v) => { if (isFn(el?.setAttribute)) el.setAttribute(k, String(v)); };
  const ra = (el, k) => { if (isFn(el?.removeAttribute)) el.removeAttribute(k); };
  const isEl = (n) => Boolean(n && (n.nodeType === 1 || (n.nodeType === undefined && typeof n.tagName === 'string')));
  const markOwned = (el) => { for (let i = 0; i < NO_TR.length; i++) sa(el, NO_TR[i][0], NO_TR[i][1]); return el; };

  function isPrismOwnedNode(el) {
    if (!isEl(el)) return false;
    const tid = ga(el, 'data-testid') || '';
    if (tid && HOST_TURN_TIDS.has(tid)) return false;
    if (ga(el, 'data-ag-owned') === '1' || ga(el, 'data-prism-i18n') !== null || ga(el, 'data-ag-no-i18n') !== null) return true;
    const cls = typeof el.className === 'string' ? el.className : '';
    return Boolean(cls && PRISM_OVERLAY_RE.test(cls));
  }

  function isInPrismOwnedSubtree(el) {
    for (let cur = el, d = 0; cur && d < 8; cur = cur.parentElement || cur.parentNode, d++) {
      if (!isEl(cur)) break;
      const tid = ga(cur, 'data-testid') || '';
      if (tid && HOST_TURN_TIDS.has(tid)) return false;
      if (isPrismOwnedNode(cur)) return true;
    }
    return false;
  }

  function isNavDotOrJunk(el) {
    if (!isEl(el)) return true;
    const tid = String(ga(el, 'data-testid') || '');
    if (tid === 'conversation-navigator' || tid === 'conversation-navigator-turn') return true;
    if (el.closest?.(NAV_SEL)) return true;
    if (String(el.tagName || '').toUpperCase() === 'BUTTON') return true;
    const cls = String(el.className || '');
    if (/(?:^|\s)sr-only(?:\s|$)/.test(cls)) return true;
    return false;
  }

  function unwrapFlexRowTurn(el) {
    if (!isEl(el) || !el.children || el.children.length !== 1) return el;
    const ch = el.children[0];
    const cached = unwrapCache.get(el);
    if (cached && cached.child === ch) return cached.res;
    if (!isEl(ch)) return el;
    const cls = String(el.className || '');
    const chCls = String(ch.className || '');
    const res = (/\bflex-col\b/.test(chCls) && (/\bitems-start\b/.test(cls) || ch.querySelector?.(TURN_CONTENT_SEL))) ? ch : el;
    unwrapCache.set(el, { child: ch, res });
    return res;
  }

  function createCodexFlowClient(opts = {}) {
    const win = opts.win || opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    let cfg = isObj(opts.config) ? { ...opts.config } : {};

    const i18n = opts.i18n || G.__agPrismCodexFlowI18n || (typeof module === 'object' && typeof require === 'function' ? require('./codex-flow-i18n.js') : null);
    const stylesMod = opts.styles || (G.__agPrismCodexFlowCss ? { STYLE_ID: G.__agPrismCodexFlowStyleId || 'ag-prism-codex-flow-css', CODEX_FLOW_CSS: G.__agPrismCodexFlowCss } : (typeof module === 'object' && typeof require === 'function' ? require('./codex-flow-styles.js') : null));
    const galleryMod = opts.galleryMod || G.__agPrismCodexFlowGallery || (typeof module === 'object' && typeof require === 'function' ? require('./codex-flow-gallery.js') : null);
    const inlineMod = opts.inlineMod || G.__agPrismCodexFlowInline || (typeof module === 'object' && typeof require === 'function' ? require('./codex-flow-inline.js') : null);
    const antiMod = opts.antiFrustrationMod || win?.__agPrismCodexFlowAntiFrustration || G.__agPrismCodexFlowAntiFrustration || (typeof module === 'object' && typeof require === 'function' ? require('./codex-flow-antifrustration.js') : null);
    const custNavMod = opts.custNavMod || win?.__agPrismCodexFlowCustNav || G.__agPrismCodexFlowCustNav || (typeof module === 'object' && typeof require === 'function' ? require('./codex-flow-customizations-nav.js') : null);

    let dead = false, observer = null, domBusUnsub = null, syncTimer = 0, syncRaf = 0, styleEl = null;
    let pendingVisibleSync = false, visBound = false, needsDiscovery = true, lastConvEl = null, lastTurns = [], lastActiveTurnEl = null;
    let lastTurnSet = new Set();
    const dirtyTurns = new Set();

    const getLang = () => (i18n ? i18n.resolveLang(doc, win, cfg) : 'en');
    const gallery = galleryMod?.createCodexFlowGallery ? galleryMod.createCodexFlowGallery({ win, doc, i18n, config: cfg, getLang }) : null;
    const inlineCtl = inlineMod?.createCodexFlowInline ? inlineMod.createCodexFlowInline({ win, doc, i18n, galleryMod, gallery, config: cfg, getLang }) : null;
    const anti = antiMod?.createAntiFrustrationController ? antiMod.createAntiFrustrationController({ win, doc, getLang, config: cfg }) : null;
    const custNav = custNavMod?.createCustomizationsNavController ? custNavMod.createCustomizationsNavController({ win, doc, getLang, config: cfg }) : null;

    function ensureStyle() {
      if (dead || !doc || !isFn(doc.createElement) || !stylesMod?.CODEX_FLOW_CSS) return null;
      const sid = stylesMod.STYLE_ID || 'ag-prism-codex-flow-css';
      const ex = isFn(doc.getElementById) ? doc.getElementById(sid) : null;
      if (ex) { if (ex.textContent !== stylesMod.CODEX_FLOW_CSS) ex.textContent = stylesMod.CODEX_FLOW_CSS; styleEl = ex; return ex; }
      const target = doc.head || doc.documentElement || doc.body;
      if (!target || !isFn(target.appendChild)) return null;
      const st = markOwned(doc.createElement('style'));
      st.id = sid; st.textContent = stylesMod.CODEX_FLOW_CSS;
      target.appendChild(st);
      styleEl = st;
      return st;
    }

    function findTurnElements() {
      if (!doc || !isFn(doc.querySelectorAll)) return [];
      const conv = doc.querySelector?.('[data-testid="conversation-view"]') || doc.body;
      if (!conv) return [];
      const explicit = Array.from(conv.querySelectorAll(TURN_SCOPE))
        .filter((el) => !isNavDotOrJunk(el));
      if (explicit.length) return explicit.map(unwrapFlexRowTurn);

      const vp = conv.querySelector?.('[data-testid="autoscroll-viewport"]') || conv;
      const msgList = vp.querySelector?.('.flex.flex-col.gap-y-3');
      if (msgList) {
        const rows = Array.from(msgList.children || []).filter((c) => !isNavDotOrJunk(c) && (c.children?.length || 0) > 0);
        if (rows.length) return rows.map(unwrapFlexRowTurn);
      }

      let cur = vp;
      for (let d = 0; cur && d < 5; d++) {
        const kids = Array.from(cur.children || []).filter((c) => !isNavDotOrJunk(c) && (c.children?.length || 0) > 0);
        if (!kids.length) break;
        // We only descend after ruling out turn content in the entire subtree.
        // A second query at the same or a deeper level would repeat that scan.
        if (d === 0) {
          const contentRows = kids.filter((c) => c.querySelector?.(TURN_CONTENT_SEL));
          if (contentRows.length) return contentRows.map(unwrapFlexRowTurn);
        }
        if (kids.length > 1) return kids.map(unwrapFlexRowTurn);
        cur = kids[0];
      }
      return [conv];
    }

    function findActiveTurnEl(conv, turns) {
      if (!conv || !turns.length) return null;
      let runNode = ga(conv, 'data-ag-turn-running') === '1' ? conv : null;
      if (!runNode && isFn(conv.querySelector)) {
        runNode = conv.querySelector('[data-testid="status-loading-spinner"],[data-ag-turn-running="1"]');
      }
      if (!runNode) return null;
      const turnSet = new Set(turns);
      for (let cur = runNode; cur && cur !== doc?.documentElement; cur = cur.parentElement || cur.parentNode) {
        if (turnSet.has(cur)) return cur;
      }
      return turns.find((t) => t === runNode || ga(t, 'data-ag-turn-running') === '1' || t.contains?.(runNode)) || null;
    }

    function syncNow(forceFull = false) {
      if (dead || !doc) return;
      // Read phase FIRST (zero Write->Read forced reflow)
      const scrollSnap = anti?.readScrollSnapshot?.() || null;
      const conv = doc.querySelector?.('[data-testid="conversation-view"]') || doc.body || null;
      const turns = findTurnElements();
      const activeTurnEl = findActiveTurnEl(conv, turns);
      if (scrollSnap) scrollSnap.streaming = Boolean(activeTurnEl);

      const convChanged = conv !== lastConvEl;
      const sameOrder = turns.length === lastTurns.length && turns.every((el, idx) => el === lastTurns[idx]);
      if (lastActiveTurnEl && lastActiveTurnEl !== activeTurnEl) dirtyTurns.add(lastActiveTurnEl);
      let useDirty = null;
      if (!forceFull && !convChanged && (dirtyTurns.size > 0 || needsDiscovery)) {
        useDirty = new Set(dirtyTurns);
        if (!sameOrder) {
          for (let i = 0; i < turns.length; i++) if (!lastTurnSet.has(turns[i])) useDirty.add(turns[i]);
        }
        if (activeTurnEl) useDirty.add(activeTurnEl);
      }
      dirtyTurns.clear();
      needsDiscovery = false;
      lastConvEl = conv;
      lastTurns = turns.slice();
      lastActiveTurnEl = activeTurnEl;
      lastTurnSet = new Set(turns);

      // Write phase AFTER reads
      ensureStyle();
      sa(doc.documentElement, ATTR_FLOW_ON, 'on');
      const preScannedMap = new Map();
      const inlineMap = inlineCtl ? inlineCtl.syncTurns(turns, { activeTurnEl, dirtyTurns: useDirty, preScannedMap }) : null;
      if (gallery) {
        const galOpts = inlineMap
          ? { excludeMap: inlineMap, preScannedMap: inlineMap.preScannedMap || preScannedMap, processOnly: true, activeTurnEl, dirtyTurns: useDirty }
          : { activeTurnEl, dirtyTurns: useDirty };
        gallery.syncTurns(turns, galOpts);
      }
      if (anti) anti.sync(scrollSnap);
      if (custNav) custNav.sync();
    }

    function onVisibilityChange() {
      if (dead || doc?.hidden) return;
      if (pendingVisibleSync) {
        pendingVisibleSync = false;
        scheduleSync();
      }
    }

    function scheduleSync() {
      if (dead) return;
      if (doc?.hidden) { pendingVisibleSync = true; return; }
      if (syncTimer) return;
      syncTimer = setTimeout(() => {
        syncTimer = 0;
        if (dead) return;
        if (doc?.hidden) { pendingVisibleSync = true; return; }
        if (isFn(win?.requestAnimationFrame)) {
          syncRaf = win.requestAnimationFrame(() => {
            syncRaf = 0;
            if (dead) return;
            if (doc?.hidden) { pendingVisibleSync = true; return; }
            syncNow(false);
          });
        } else syncNow(false);
      }, 160);
    }

    function resolveDirtyTurnFromTarget(t) {
      if (!isEl(t)) return null;
      const scoped = t.closest?.(TURN_SCOPE);
      if (scoped) return unwrapFlexRowTurn(scoped);
      for (let cur = t, d = 0; cur && d < 12; cur = cur.parentElement || cur.parentNode, d++) {
        if (lastTurnSet.has(cur)) return cur;
      }
      return null;
    }

    function handleMutationRecords(records) {
      if (dead || !Array.isArray(records)) return;
      let anyRelevant = false;
      for (let i = 0; i < records.length; i++) {
        const r = records[i], t = r?.target;
        if (!t || isInPrismOwnedSubtree(t)) continue;
        if (r.type === 'childList') {
          const added = r.addedNodes || [], removed = r.removedNodes || [];
          let nonOwned = false;
          for (let j = 0; j < added.length; j++) {
            const n = added[j];
            if (n && (n.nodeType !== 3 || /\.(?:png|jpe?g|webp|gif|bmp|avif|svg)\b/i.test(n.nodeValue || '')) && !isPrismOwnedNode(n)) { nonOwned = true; break; }
          }
          if (!nonOwned && removed.length) {
            for (let j = 0; j < removed.length; j++) {
              const n = removed[j];
              if (n && n.nodeType !== 3 && !isPrismOwnedNode(n)) { nonOwned = true; break; }
            }
          }
          if (!nonOwned) continue;
        }
        anyRelevant = true;
        const turnHit = resolveDirtyTurnFromTarget(t);
        if (turnHit) dirtyTurns.add(turnHit);
        else needsDiscovery = true;
      }
      if (anyRelevant) scheduleSync();
    }

    function startObserver() {
      if (dead || !doc) return;
      if (!visBound && isFn(doc.addEventListener)) {
        try { doc.addEventListener('visibilitychange', onVisibilityChange); visBound = true; } catch {}
      }
      if (domBusUnsub || observer) return;
      const bus = win?.__agDomBus || win?.__agPrismDomBus || G.__agDomBus || G.__agPrismDomBus || null;
      if (bus && isFn(bus.subscribe)) {
        try {
          domBusUnsub = bus.subscribe('codex-flow', handleMutationRecords, {
            doc, win, priority: 'low', throttleMs: 180, ignoreEditor: true,
            observeOptions: { childList: true, subtree: true, attributes: true, attributeFilter: MUT_ATTR_FILTER },
          });
          return;
        } catch { domBusUnsub = null; }
      }
      const MO = win?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
      if (!MO || !doc.body) return;
      observer = new MO(handleMutationRecords);
      try { observer.observe(doc.body, { childList: true, subtree: true, attributes: true, attributeFilter: MUT_ATTR_FILTER }); } catch {}
    }

    function destroy() {
      if (dead) return;
      dead = true;
      pendingVisibleSync = false;
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
      if (syncRaf) { try { win?.cancelAnimationFrame?.(syncRaf); } catch {} syncRaf = 0; }
      if (visBound && isFn(doc?.removeEventListener)) {
        try { doc.removeEventListener('visibilitychange', onVisibilityChange); } catch {}
      }
      visBound = false;
      if (domBusUnsub) { try { domBusUnsub(); } catch {} domBusUnsub = null; }
      if (observer) { try { observer.disconnect(); } catch {} observer = null; }
      dirtyTurns.clear();
      lastTurnSet.clear();
      lastTurns = [];
      lastConvEl = null;
      lastActiveTurnEl = null;
      needsDiscovery = true;
      if (inlineCtl) inlineCtl.destroy();
      if (gallery) gallery.destroy();
      if (anti) anti.destroy();
      if (custNav) custNav.destroy();
      try { ra(doc?.documentElement, ATTR_FLOW_ON); } catch {}
      try { (isFn(doc?.getElementById) ? doc.getElementById(stylesMod?.STYLE_ID || 'ag-prism-codex-flow-css') : styleEl)?.remove?.(); } catch {}
      styleEl = null;
      if (win && win.__agPrismCodexFlow === api) try { delete win.__agPrismCodexFlow; } catch {}
      if (G && G.__agPrismCodexFlow === api) try { delete G.__agPrismCodexFlow; } catch {}
    }

    const api = {
      sync(nextCfg) { if (dead) return; if (isObj(nextCfg)) cfg = { ...cfg, ...nextCfg }; syncNow(true); },
      destroy,
      findTurnElements,
      getDebugState: () => ({ destroyed: dead, legacyFoldRetired: true, usingDomBus: Boolean(domBusUnsub), styleMounted: Boolean(doc?.getElementById?.(stylesMod?.STYLE_ID || 'ag-prism-codex-flow-css')), inline: inlineCtl?.getStats?.() || null, gallery: gallery?.getStats?.() || null, antiFrustration: anti?.getDebugState?.() || null, custNav: custNav?.getDebugState?.() || null }),
    };

    ensureStyle();
    startObserver();
    syncNow(true);
    return api;
  }

  const W = typeof window !== 'undefined' ? window : G;
  const D = typeof document !== 'undefined' ? document : W?.document || null;
  if (W) try { W.__agPrismCodexFlowFactory = createCodexFlowClient; } catch {}
  if (G && G !== W) try { G.__agPrismCodexFlowFactory = createCodexFlowClient; } catch {}
  if (W && D && isFn(D.createElement)) {
    try { W.__agPrismCodexFlow?.destroy?.(); } catch {}
    try { const inst = createCodexFlowClient({ win: W, doc: D }); W.__agPrismCodexFlow = inst; if (G && G !== W) G.__agPrismCodexFlow = inst; } catch {}
  }

  if (typeof module === 'object' && module.exports) {
    module.exports = { ATTR_FLOW_ON, createCodexFlowClient };
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
