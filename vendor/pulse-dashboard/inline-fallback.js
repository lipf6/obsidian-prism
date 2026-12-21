(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root, require('./capsule-skin.js'), require('./telemetry-speed-card.js'), require('./side-question-cid.js'));
  } else {
    try { root.__agPrismTelemetry?.destroy?.(); } catch {}
    if (typeof window !== 'undefined' && window !== root) {
      try { window.__agPrismTelemetry?.destroy?.(); } catch {}
    }
    const api = factory(root, root.__agPrismCapsuleSkin, root.__agCsTelemetrySpeedCard, root.__agCsSideQuestionCid);
    root.__agPrismTelemetry = api;
    if (typeof window !== 'undefined') window.__agPrismTelemetry = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (globalRoot, skinDep, speedCardDep, sqDep) {
  'use strict';

  const now = Date.now, mx = Math.max, mn = Math.min, rd = Math.round, isArr = Array.isArray;
  const isT = (v, t) => typeof v === t, isFn = (v) => isT(v, 'function'), isStr = (v) => isT(v, 'string'), isObj = (v) => !!(v && isT(v, 'object')), isNum = (v) => isT(v, 'number') && Number.isFinite(v);
  const gA = (e, k) => e?.getAttribute?.(k), sA = (e, k, v) => e?.setAttribute?.(k, v), rA = (e, k) => e?.removeAttribute?.(k);
  const syncA = (e, k, v) => { if (gA(e, k) !== v) sA(e, k, v); };
  const togA = (e, k, on) => (on ? sA(e, k, '1') : rA(e, k));
  const qs = (e, s) => e?.querySelector?.(s), qsa = (e, s) => e?.querySelectorAll?.(s), cl = (e, s) => e?.closest?.(s);
  const qAll = (d, s) => {
    const r = [...(qsa(d, s) || [])];
    if (!r.length) { const o = qs(d, s); if (o) r.push(o); }
    return r;
  };
  const gBR = (e) => e?.getBoundingClientRect?.();
  const cTry = (f) => { try { f(); } catch {} return null; };
  const emitBridge = (w, p) => { try { w?.__agPulseExternalBridge?.(p); } catch {} };
  const tid = (s) => `[data-testid="${s}"]`, tids = (s) => s.split('|').map(tid).join(',');
  const clrT = (t) => (t !== null && clearTimeout(t), null);
  const later = (fn, ms) => { const t = setTimeout(fn, ms); t?.unref?.(); return t; };
  const on = (e, t, f, c) => (e?.addEventListener?.(t, f, c), () => e?.removeEventListener?.(t, f, c));
  const onM = (e, vs, f) => { const fs = vs.map((v) => on(e, v, f)); return () => fs.forEach(cTry); };
  const lruSet = (m, k, v, cap) => { m.delete(k); m.set(k, v); if (m.size > cap) m.delete(m.keys().next().value); };
  const mkTier = (anc, host) => ({ anc, host, ro: null, raf: 0, fT: 0, bT: 0, pW: 0, hW: !1, lW: 0, lF: '', lB: '', lD: !1 });

  const BI = 'ag-pulse-status-bar', PI = 'ag-prism-pulse-bar', PA = 'data-ag-prism-pulse-bar', FA = 'data-ag-prism-fallback', HA = 'data-ag-prism-hidden', MB = '__agPrismMetricsCall';
  const WM = 1500, GM = 3500, SWM = 30, HOM = 180, HCM = 220, LMX = 32;
  const GRE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
  const TA = 'data-t', TVS = ['0', '1', '1 2', '1 2 3', '1 2 3 4', '1 2 3 4 5'], FVS = ['0', '1', '1 2'];
  const CID_A = 'data-cascade-id', CID_S = `[${CID_A}]`, CV_S = tid('conversation-view'), AE_A = 'aria-expanded', IB_S = tid('agent-input-box'), MS_S = tid('model-selector-trigger');
  const SPB = '[data-side-panel-body]', SQ_S = tids('side-question-panel|side-question-tab-content'), AF = [CID_A, 'data-tab-id', 'data-active-tab-id', 'data-side-panel-maximized', 'data-mode'];
  const LE = 'local-estimate', RP = 'renderer-proxy', AG = 'data-ag-cs-', CK = 'conversationId', IK = 'includeConversations', QC = 'quotaContext';
  const FTC = [440, 360], BRC = [680, 620, 530, 440, 360], BRB = [720, 650, 560, 440, 360], WDC = 1080;
  const FT_S = '.agy-composer-footer,' + tid('input-box-bottom-toolbar'), HC_A = 'data-hover-card-popup', QMA = AG + 'telemetry-quota';
  const FC_S = tid('aux-pane-floating-composer'), HS = '.agy-home,' + tid('home-greeting'), HA_S = '.agy-home,aside,' + tids('conversation-list-sidebar|conversation-row-sidebar') + ',[hidden],[inert]';
  const SB_S = 'aside,' + tid('sidebar-split') + '>div:first-child,' + tids('conversation-row-sidebar|project-header') + `,[${HC_A}]`;
  const IGN_S = tids('autoscroll-viewport|planner-response-text|agent-response|background-task-command|running-items-card')
    + ',[data-markdown-root],' + SB_S
    + ',[data-op-thought="1"],.ag-prism-thought-overlay,.ag-cs-conv-aura-host,.ag-cs-crab,.ag-cs-prism-rim-cv,.ag-anim-icon,.ag-cs-thinking-spark,[data-agy-hans-ui],#agy-theme-switcher,#agy-theme-menu,#antigravity-quota-widget,#antigravity-translation-audit,#ag-usage-monitor-capsule,#ag-usage-monitor-portal';
  const BST = [450, 700, 900, 1100, 1400, 1800, 2200, 2500], BSY_S = tids('input-cancel-button|stop-button|cancel-button|stop-generation-button');
  const SND_S = tids('input-send-button|send-button') + ',' + IB_S + ' button[type="submit"]';
  const SLO_S = '[id^="typeahead-item-"][role="option"],' + tid('slash-command-menu') + ' [role="option"],[role="listbox"] [role="option"]';
  const PT_S = tids('agy-context-ring-trigger|agy-speed-stats-trigger'), UM_S = '[data-agy-capsule-main],[data-agy-telemetry-bar],[data-agy-quota-badge]', CMP_RE = /^\/compact(?:\s|$)/i;
  const MET_ATTR = AG + 'telemetry-metrics', SC_ATTR = AG + 'telemetry-speed-card', ORD_ATTR = AG + 'telemetry-card-order';

  const HOST_ATTRS = Object.freeze({
    [FA]: '1', [PA]: 'true', 'data-ag-owned': '1', 'data-ag-no-i18n': '', translate: 'no',
    'data-no-translate': 'true', 'data-ag-localization-skip': 'true', 'data-agy-no-translate': 'true',
    'data-antigravity-zh-skip': '1', 'data-agi18n-ignore': 'true',
  });

  const depOf = (w, k, fb, own = !1) => (own && w && Object.hasOwn(w, k) ? w[k] : w?.[k] || globalRoot?.[k] || (typeof window < 'u' ? window[k] : null) || fb || null);
  const skinOf = (w) => depOf(w, '__agPrismCapsuleSkin', skinDep, !0);
  const hasSkin = (w = gW()) => { const s = skinOf(w); return !!(s && isFn(s.createFallbackDom) && isFn(s.paintFallbackDom) && s.TIER_CSS); };
  const speedCardOf = (w) => depOf(w, '__agCsTelemetrySpeedCard', speedCardDep);
  const qKind = (g) => skinOf()?.qKind?.(g) || 'other';
  const chooseQuotaGroupFallback = (gs, m) => skinOf()?.chooseQuotaGroupFallback?.(gs, m) || null;
  const normLang = (raw, win) => speedCardOf(win)?.normalizeLang?.(raw, win) || 'en';

  const stepTier = (cur, w, cuts) => {
    let t = cur;
    while (t < cuts.length && w < cuts[t]) t++;
    while (t > 0 && w >= cuts[t - 1] + 12) t--;
    return t;
  };
  const readEntryW = (e) => (isArr(e?.borderBoxSize) ? e.borderBoxSize[0] : e?.borderBoxSize)?.inlineSize
    ?? (isArr(e?.contentBoxSize) ? e.contentBoxSize[0] : e?.contentBoxSize)?.inlineSize ?? e?.contentRect?.width;

  const isConn = (d, e) => {
    if (!e || e.isConnected === !1) return !1;
    if (e.isConnected === !0) return !0;
    if (!e.parentNode && !e.parentElement) return !1;
    if (d && isFn(d.getElementById) && e.id && !isFn(d.querySelectorAll)) { const b = d.getElementById(e.id); if (b && b !== e) return !1; }
    return !0;
  };
  const hA = (e, k) => !!e?.hasAttribute?.(k);
  const isVisHost = (e, c = !1) => {
    for (let x = e, i = 0; x && (x.nodeType == null || x.nodeType === 1) && i < 16; x = x.parentElement, i++) {
      if (x.hidden || x.inert || hA(x, 'hidden') || hA(x, 'inert') || gA(x, 'aria-hidden') === 'true' || x.style?.display === 'none' || x.style?.visibility === 'hidden' || (c && (x.classList?.contains?.('hidden') || ` ${x.className || ''} `.includes(' hidden ')))) return !1;
    }
    return !!e;
  };
  const isConv = (d, w, anc) => {
    if (!d || cl(anc, '.agy-home')) return !1;
    const h = qs(d, HS);
    if (h && (isVisHost(h) || [...qsa(d, HS) || []].some((e) => e !== h && isVisHost(e)))) return !1;
    const pn = w?.location?.pathname;
    return !(isStr(pn) && pn && !/\/c\/[0-9a-f-]{8,}/i.test(pn) && !cl(anc, CID_S) && !qs(d, `${CV_S},${CID_S},${FC_S}`));
  };
  const findExtBars = (d) => {
    if (!d) return [];
    const b0 = d.getElementById?.(BI), out = b0 ? [b0] : [];
    for (const e of qAll(d, `[data-ag-pulse-bar="true"],[id^="${BI}"]`)) if (e && e !== b0 && (String(e.id || '').startsWith(BI) || gA(e, 'data-ag-pulse-bar') === 'true')) out.push(e);
    return out;
  };
  const usableExtBar = (d, b, allowBody = !1) => !!(b && gA(b, FA) !== '1' && isConn(d, b) && gA(b, HA) !== '1' && gA(b, 'data-layout') !== 'blocked'
    && b.hidden !== !0 && b.style?.display !== 'none' && (allowBody || !d?.body || (b.parentElement !== d.body && b.parentNode !== d.body)) && !cl(b, '.agy-home'));
  const isHidAnc = (e) => !e || !isVisHost(e, !0) || !!cl(e, HA_S);
  const canUseMb = (mb, d, w, kC) => { const a = mb?.parentElement, c = a && String(a.className || '').trim(); return a && !isHidAnc(mb) && !(c && /\bmin-w-0\b/.test(c) && !/\b(?:flex|inline-flex|agy-composer-footer)\b/.test(c)) && (kC || isConv(d, w, mb)) ? a : null; };

  const findAnchors = (d, w, kC = !1, one = !1) => {
    if (!d || (!kC && !isConv(d, w))) return [];
    const okF = (f) => f && !isHidAnc(f) && (kC || isConv(d, w, f));
    if (one && okF(qs(d, FT_S))) return [1];
    const out = [], sn = new Set(), bm = new Map(), iF = (e) => /\bagy-composer-footer\b/.test(String(e.className || ''));
    for (const ft of qAll(d, FT_S)) {
      if (sn.has(ft) || !okF(ft)) continue;
      if (one) return [ft];
      const bx = cl(ft, IB_S) || null;
      if (bx) {
        const pv = bm.get(bx);
        if (pv) {
          if (iF(ft) && !iF(pv)) { const i = out.indexOf(pv); if (i >= 0) out[i] = ft; sn.delete(pv); sn.add(ft); bm.set(bx, ft); }
          continue;
        }
        bm.set(bx, ft);
      }
      sn.add(ft); out.push(ft);
    }
    if (out.length) return out;
    for (const mb of qAll(d, MS_S)) { const a = canUseMb(mb, d, w, kC); if (a && !sn.has(a)) { sn.add(a); out.push(a); if (one) break; } }
    return out;
  };
  const safeInsertBar = (anc, el) => {
    if (!anc || !el) return !1;
    const k = anc.children || [];
    if (/\bagy-composer-footer\b/.test(String(anc.className || '')) && k.length >= 2 && isFn(anc.insertBefore)) {
      const l = k[k.length - 1];
      if (l && l !== el) { anc.insertBefore(el, l); return !0; }
    }
    anc.appendChild(el);
    return !0;
  };
  const isHoverPopup = (e) => {
    if (!e || e.tagName === 'BODY' || e.tagName === 'HTML') return !1;
    const f = e.firstElementChild;
    return hA(e, HC_A) || hA(f, HC_A) || hA(f?.firstElementChild, HC_A) || (hA(e, 'data-base-ui-portal') && !!qs(e, `[${HC_A}]`));
  };
  const ignNd = (t) => { const e = t?.nodeType === 1 ? t : t?.parentElement; return !!(e && (isHoverPopup(e) || (!cl(e, FT_S) && cl(e, IGN_S)))); };

  let reqSeq = 0;
  const defWin = () => (typeof window < 'u' ? window : globalRoot);

  function createTelemetryController(envOpts) {
    const W = envOpts?.window || defWin();
    let D = envOpts?.document || W?.document || null;
    const syncD = () => (D ||= envOpts?.document || W?.document || null), DE = () => D?.documentElement;
    const gSC = () => speedCardOf(W), gSQ = () => depOf(W, '__agCsSideQuestionCid', sqDep);
    const iC = (e) => isConn(D, e), emit = (p) => emitBridge(W, p), skW = () => skinOf(W);
    const iSP = (n) => !!gSQ()?.isSidePanelNode?.(n), parseMet = (s) => gSC()?.parseMetrics?.(s) || null;
    const mainViews = () => lvI().filter((x) => !iSP(x.host));
    const isMultiMain = () => mainViews().length > 1;
    const mlFor = (n) => iSP(n) || isMultiMain();
    const isLE = (s) => gSC()?.isLocalEst?.(s) ?? !!(s?.connection === LE || s?.source === LE);
    const isValidSnap = (c, s, p) => gSC()?.isValidSnap?.(c, s, p) ?? !!(s && isObj(s) && (!s.speed?.[CK] || s.speed[CK] === c) && (!p || !isLE(s) || isLE(p)));

    let md = 'auto', qm = 'compact', mStr = '', scOn = !1, ordStr = '';
    const off = () => md === 'off';
    let wTm = null, rTm = null, pTm = null, swTm = null, bTm = null, bIdx = 0, bGen = 0, bBase = null, bCid = null, cOff = null, pCmAt = 0, wBsy = !1, pxM = !1;
    let hHost = !1, yld = !1, lSg = '', dAt = 0, lHlAt = 0, dOff = null, pOff = null, wrOff = null, lS = null, mApi = null, mRes = null, sObs = null, hTm = null;
    let eLng = '', aH = null, wBl = !1, pSp = !1, bOff = null, bObs = null, eGH = !1;
    const qBox = { q: null }, nav = { lHr: '', lUC: '', pNC: null, pNE: 0, pNA: 0, nEp: 0, pNS: new Set() };
    const PD = new Map(), LT = new Map(), IF = new Map(), LM = new Map(), IS = new Map(), IH = new WeakMap(), ET = new Map(), SC = new Map(), LS = new WeakMap();

    const cPN = () => gSC()?.clearNavPend?.(nav);
    const syQG = (s, fr = !1) => gSC()?.syncQuotaGroups?.(s, qBox, fr) || s;
    const pCS = (c, s) => {
      if (!c || !isObj(s)) return;
      s = syQG(s, !1);
      const p = SC.get(c);
      if (p && !isValidSnap(c, s, p)) return;
      lruSet(SC, c, s, LMX);
    };
    const gCS = (c) => { if (!c || !SC.has(c)) return null; const v = syQG(SC.get(c), !1); lruSet(SC, c, v, LMX); return v; };

    const iV = () => IS.values();
    const lvI = () => { const o = []; for (const it of iV()) if (iC(it.host)) o.push(it); return o; };
    const gPI = () => { const ls = lvI(); return ls.find((it) => it.host.id === PI) || ls[0] || null; };
    const iCO = (it) => !!(it && ((it.xD && !it.xD.hidden) || (it.sD && !it.sD.hidden)));
    const actIn = () => {
      const ls = lvI();
      for (const it of ls) if (iCO(it)) return it;
      if (aH && iC(aH)) { const h = IH.get(aH); if (h) return h; }
      const cv = cl(D?.activeElement, `${CV_S},${IB_S},${SQ_S},${SPB},${FC_S},.agy-floating-composer-pill`);
      if (cv) for (const it of ls) if (cv === it.anc || cv.contains?.(it.anc)) return it;
      return gPI();
    };
    const syPI = () => { const ls = lvI(), p = ls.find((it) => it.host.id === PI) || ls[0] || null; for (const it of iV()) { if (it === p) { if (it.host.id !== PI) sA(it.host, 'id', PI); } else if (it.host.id) { rA(it.host, 'id'); if (it.host.id) it.host.id = ''; } } };
    const syH = (h) => skW()?.syncHostSkin?.(h, D, W);
    const syAH = () => { for (const it of iV()) syH(it.host); };
    const pRA = (tier) => { const r = tier?.sr?.getElementById?.('context-ring'); if (!r) return; tier.ringTm = clrT(tier.ringTm); syncA(r, 'data-anim', '1'); tier.ringTm = later(() => { tier.ringTm = null; rA(r, 'data-anim'); }, 320); };
    const fitC = (it, c) => skW()?.fitCardPopup?.(it, c, W, CV_S);
    const apT = (tier, force = !1) => {
      tier.raf = 0; const ft = !off() && tier.anc && iC(tier.anc) ? tier.anc : null, w = tier.hW ? tier.pW : gBR(ft)?.width;
      tier.pW = 0; tier.hW = !1; if (!ft || !isNum(w) || w <= 0) return; tier.lW = w;
      const pB = tier.lB, fT = FVS[(tier.fT = stepTier(tier.fT, w, FTC))] || '0', bT = TVS[(tier.bT = stepTier(tier.bT, w, qm === 'both' ? BRB : BRC))] || '0', iW = w >= WDC;
      const fitOpen = () => { if (tier.xD && !tier.xD.hidden) fitC(tier, tier.xD); if (tier.sD && !tier.sD.hidden) fitC(tier, tier.sD); };
      if (!force && fT === tier.lF && gA(ft, TA) === fT && bT === tier.lB && iW === tier.lD) { if (tier.host && gA(tier.host, HA) !== '1') fitOpen(); return; }
      tier.lF = fT; tier.lB = bT; tier.lD = iW; syncA(ft, TA, fT);
      if (tier.host && gA(tier.host, HA) !== '1') { syncA(tier.host, TA, bT); if (pB && pB.includes('5') !== bT.includes('5')) pRA(tier); togA(tier.host, 'data-wide', iW); fitOpen(); }
    };
    const gBus = () => W?.__agDomBus || W?.__agPrismDomBus || null;
    const subMo = (id, root, opt, fn, pri) => { const b = gBus(); if (b?.subscribe) return { disconnect: b.subscribe(id, fn, { doc: D, win: W, priority: pri, observeOptions: opt }) }; if (!isFn(W?.MutationObserver) || !root) return null; const mo = new W.MutationObserver(fn); cTry(() => mo.observe(root, opt)); return mo; };
    const scT = (tier, es) => {
      if (es && typeof es.length === 'number') { let rw = NaN; for (let i = es.length - 1; i >= 0; i--) { const w0 = readEntryW(es[i]); if (isNum(w0) && w0 >= 0) { rw = w0; break; } } if (isNum(rw)) { tier.pW = rw; tier.hW = !0; } } else tier.hW = !1;
      if (!tier.raf && !off()) { if (W?.requestAnimationFrame) { let rn = !1; const id = W.requestAnimationFrame(() => { rn = !0; apT(tier, !1); }); tier.raf = rn ? 0 : id; } else apT(tier, !1); }
    };
    const eWR = () => { if (!wrOff && W && isFn(W.addEventListener)) wrOff = on(W, 'resize', () => { for (const it of iV()) scT(it, null); for (const et of ET.values()) scT(et, null); }, { passive: !0 }); };
    const atT = (tier) => {
      if (!W || !tier?.anc || off()) return;
      if (!tier.ro) { const b = gBus(); if (b?.observeSize) { cTry(() => { tier.ro = { disconnect: b.observeSize(tier.anc, (sz, en) => scT(tier, [en || { borderBoxSize: [{ inlineSize: sz.width }] }])) }; }); } else if (isFn(W.ResizeObserver)) { cTry(() => { tier.ro = new W.ResizeObserver((es) => scT(tier, es)); tier.ro.observe(tier.anc); }); } }
      eWR(); if (!tier.lB || !tier.ro) apT(tier, !0);
    };
    const dtT = (tier) => {
      if (!tier) return;
      cTry(() => { if (tier.raf) W?.cancelAnimationFrame?.(tier.raf); tier.ringTm = clrT(tier.ringTm); tier.ro?.disconnect?.(); rA(tier.anc, TA); if (tier.host) rA(tier.host, 'data-wide'); });
      Object.assign(tier, { raf: 0, ro: null, fT: 0, bT: 0, pW: 0, hW: !1, lW: 0, lF: '', lB: '', lD: !1 });
    };
    const reT = () => { for (const r of [...iV(), ...ET.values()]) { r.bT = 0; if (r.lW > 0) { r.pW = r.lW; r.hW = !0; } apT(r, !0); } };
    const cET = () => { for (const et of ET.values()) dtT(et); ET.clear(); };
    const cTr = () => { for (const it of iV()) dtT(it); cET(); if (wrOff) wrOff = cTry(wrOff); for (const b of qsa(D, `#${PI},[${PA}]`) || []) cTry(() => { rA(b, TA); rA(b, 'data-wide'); }); };
    const eTO = () => {
      if (!D || off()) return;
      if (IS.size > 0) { cET(); for (const it of iV()) atT(it); return; }
      const fts = findAnchors(D, W, !0), fs = new Set(fts);
      for (const [anc, et] of ET) if (!fs.has(anc) || !iC(anc)) { dtT(et); ET.delete(anc); }
      for (const ft of fts) { let et = ET.get(ft); if (!et) ET.set(ft, et = mkTier(ft, null)); atT(et); }
    };

    const gMap = (k, fb) => (W ? (W[k] ||= new Map()) : fb);
    const gLm = () => gMap('__agPrismMetricsLast', LM);
    const iCd = (c) => !!(c && !SC.has(c) && !gLm().get(c)?.snap);
    const iRm = () => !!gSC()?.isRemoteHost?.(W, D, gLm(), lS);
    const pLm = (cid, sn, inc, sig, tr) => {
      const res = gSC()?.recordLastMetrics?.(gLm(), qBox, cid, sn, inc, sig, tr);
      if (!res) return;
      if (res.px !== null) pxM = res.px;
      if (res.resched && pTm !== null) sPl();
    };
    const bHk = () => {
      if (!W) return;
      if (!mRes) {
        mRes = (id, pl) => {
          const it = PD.get(id);
          if (!it) {
            const lt = LT.get(id);
            if (!lt) return;
            LT.delete(id);
            const cache = gLm(), ctx = pl?.[QC];
            if (now() - lt.at > 30000 || !pl || isLE(pl) || pl.unchanged || !isValidSnap(lt.cid, pl, null) || (ctx && cache[QC] && ctx !== cache[QC])) return;
            pLm(lt.cid, pl, !0, pl?.sig, pl?.transport); pCS(lt.cid, pl);
            for (const x of lvI()) if (x.cid === lt.cid) apSn(x, pl);
            return;
          }
          clrT(it.timer); PD.delete(id);
          const fin = (v) => { it.onSettle?.(); it.resolve(v); }, cache = gLm(), ctx = pl?.[QC];
          const prev = cache.get(it.cid || '')?.snap, gPv = () => (it.cid && SC.get(it.cid)) || (!it.cid ? lS : null);
          const stGl = (s) => {
            if (it.cid) pCS(it.cid, s);
            let hS = !1, hM = !1;
            if (it.cid) for (const x of lvI()) if (x.cid === it.cid) { if (iSP(x.host)) hS = !0; else hM = !0; }
            const act = actIn();
            if (!it.side && !(hS && !hM) && (!lS || ((!act || !iSP(act.host)) && (!it.cid || act?.cid === it.cid)))) lS = s;
          };
          if (!isValidSnap(it.cid, pl, prev?.[QC] === ctx ? prev : null)) {
            return fin(prev?.[QC] === ctx && isValidSnap(it.cid, prev, null) ? prev : null);
          }
          if (ctx && ctx !== cache[QC]) { if (it.context !== cache[QC]) return fin(eSn()); cache.clear(); cache[QC] = ctx; qBox.q = null; }
          if (ctx && ctx !== lS?.[QC]) {
            SC.clear(); lS = null; qBox.q = null;
            for (const ins of iV()) if (ins.snap && ins.snap[QC] !== ctx) apSn(ins, { [QC]: ctx, groups: [] });
          }
          let sy = pl, uc = !1;
          if (pl?.unchanged === !0) {
            if (pl.transport === RP) pxM = !0;
            const ck = it.cid || '', rc = cache.get(ck), pv = rc?.snap || gPv();
            if (pv && pv[QC] === ctx && (!rc || rc.sig === pl.sig)) {
              uc = !0; sy = syQG(pv, !1);
              if (rc) { rc.snap = sy; rc.at = now(); if (isStr(pl.sig) && pl.sig) rc.sig = pl.sig; }
              else pLm(it.cid, sy, it.inc, pl.sig, pl.transport);
              stGl(sy);
            } else sy = eSn();
          }
          if (!uc) {
            if (sy && !isLE(sy) && (sy[QC] || sy.groups?.length > 0)) {
              sy = gSC()?.mergeCarrySnap?.(sy, gPv(), ctx, qBox) || syQG(sy, !0);
              stGl(sy);
            }
            if (sy && !isLE(sy)) pLm(it.cid, sy, it.inc, pl?.sig, pl?.transport);
          }
          if ((it.syncUi || uc) && sy && !isLE(sy) && sy.speed?.context && IS.size > 0) {
            const mm = isMultiMain();
            syPN(mm);
            for (const ins of iV()) {
              if (!iC(ins.host)) continue;
              const side = iSP(ins.host), ml = side || mm, lc = dCd(ins.host, ml);
              if ((it.cid ? (ins.cid === it.cid && lc === it.cid && (ml || !it.ne || it.ne === nav.nEp)) : (!side && !mm && !ins.cid && !it.side)) && ins.snap !== sy) apSn(ins, sy);
            }
          }
          fin(sy);
        };
      }
      if (W.__agPrismMetricsResolve !== mRes) W.__agPrismMetricsResolve = mRes;
    };

    const cWt = () => { wTm = clrT(wTm); rTm = clrT(rTm); };
    const cSw = () => { swTm = clrT(swTm); };
    const cBs = () => { bGen++; bTm = clrT(bTm); bIdx = 0; bBase = bCid = null; };
    const cPl = () => { pTm = clrT(pTm); };
    const clCW = () => { if (cOff) cOff = cTry(cOff); pCmAt = 0; wBsy = !1; };
    const iBl = () => !!(D?.hidden || gA(DE(), AG + 'win-blur') === '1' || wBl);
    const syncDocCfg = (cfg, de = DE()) => {
      const ho = (k) => cfg && Object.hasOwn(cfg, k), rd = (k, ak) => (ho(k) ? cfg[k] : gA(de, ak)), g = (v) => (isArr(v) ? v.join(',') : String(v || '')).trim();
      let chg = 0, q = rd('telemetryQuotaMode', QMA);
      if (ho('telemetryQuotaMode')) q = q === 'both' ? 'both' : 'compact';
      if ((q === 'both' || q === 'compact') && q !== qm) { qm = q; chg = 1; }
      const ms = rd('telemetryMetrics', MET_ATTR);
      if (ms != null) { const v = g(ms); if (v !== mStr) { mStr = v; chg = 1; } }
      const sa = rd('telemetrySpeedCard', SC_ATTR);
      if (sa != null) { const v = sa === !0 || sa === '1'; if (v !== scOn) { scOn = v; chg = 1; if (!scOn) for (const it of iV()) if (it.sD && !it.sD.hidden) clC(it, !0); } }
      const or = rd('telemetryCardOrder', ORD_ATTR);
      if (or != null) { const v = g(or); if (v !== ordStr) { ordStr = v; chg = 1; } }
      return chg;
    };
    const cBl = () => { cTry(() => { bOff?.(); bObs?.disconnect?.(); }); bOff = bObs = null; wBl = pSp = !1; };
    const hasBs = (d = D) => !!gSC()?.hasBusyButton?.(d, BSY_S);
    const hasAct = () => { for (const it of iV()) if (iCO(it)) return !0; return hasBs(D); };
    const gPM = () => (iRm() ? (hasAct() ? 15000 : 20000) : (hasAct() ? 2800 : (pxM ? 6000 : 5000)));
    const rPoll = () => { if (IS.size && !off() && !iBl()) sPl(); };
    const chkPoll = (cl) => (!IS.size || off() ? (cPl(), cl && cBs(), pSp = !1, 0) : iBl() ? (pSp = !0, cPl(), cl && cBs(), 0) : 1);
    const sPl = () => {
      cPl();
      if (!chkPoll(0)) return;
      pSp = !1;
      pTm = later(() => {
        pTm = null;
        if (!chkPoll(0)) return;
        void refresh({ poll: !0 }).finally(() => { if (pTm === null) rPoll(); });
      }, gPM());
    };
    const syBl = (r) => {
      if (!chkPoll(1)) return;
      const w = pSp;
      pSp = !1;
      if (pTm === null) sPl();
      if (w && r) void refresh();
    };
    const eBl = () => {
      if (!W || !D) return;
      if (!bOff && isFn(W.addEventListener)) {
        const u = [
          on(W, 'blur', () => { wBl = !0; syBl(!1); }),
          on(W, 'focus', () => { wBl = !1; syBl(!0); }),
          on(D, 'visibilitychange', () => { const h = !!D?.hidden; if (!h) wBl = !1; syBl(!h); }),
          on(W, 'ag-prism-wp-vars-updated', () => { skW()?.invalidateWpCache?.(D); syAH(); }),
        ];
        bOff = () => { u.forEach(cTry); };
      }
      if (!bObs && DE()) {
        cTry(() => {
          bObs = subMo('pulse-blur', DE(), {
            childList: !1, subtree: !1, attributes: !0,
            attributeFilter: [...'win-blur|theme|resizing|ignore-rm'.split('|').map((x) => AG + x), QMA, MET_ATTR, SC_ATTR, ORD_ATTR, 'data-ag-wp-live', 'data-ag-wp-tint'],
          }, () => {
            const de = DE(), b = gA(de, AG + 'win-blur') === '1';
            if (!b) wBl = !1;
            syBl(!b); syAH();
            if (syncDocCfg(null, de)) { rePaintAll(!0, !1); reT(); }
          }, 'high');
        });
      }
    };

    const cSt = () => { cSw(); hTm = clrT(hTm); cTry(() => { sObs?.disconnect?.(); pOff?.(); }); sObs = pOff = null; cTr(); };
    const pOr = (d = D) => {
      const lv = new Set([...iV()].map((it) => it.host));
      for (const e of qsa(d, `[${FA}="1"],#${PI},[${PA}]`) || []) if (!lv.has(e)) cTry(() => e.remove());
    };
    const hEx = (bs, kC = !1) => {
      if (!W || !D || (!kC && !isConv(D, W))) return !1;
      let sD = !1;
      for (const b of bs || findExtBars(D)) {
        if (!b || gA(b, FA) === '1' || !iC(b) || gA(b, HA) === '1') continue;
        if (usableExtBar(D, b)) { dAt = 0; return !0; }
        sD = !0;
      }
      if (isFn(D.getElementById)) for (const id of 'ag-usage-monitor-capsule|ag-context-meter|ag-om-main-capsule-host|ag-session-status-pill-host|agy-capsule-host|acm-cdp-composer-host|acm-cdp-topbar-host'.split('|')) { const el = D.getElementById(id); if (usableExtBar(D, el, !0)) { dAt = 0; return !0; } }
      for (const [s, ab] of [[PT_S, !1], [UM_S, !0]]) for (const el of qAll(D, s)) if (usableExtBar(D, el, ab)) { dAt = 0; return !0; }
      if (sD) return !1;
      const sg = [W.__agPulseRuntimeOwner || '', ...'__agPulseRuntimeBridge|__AGContextMeter|__AGUsageMonitorOverlay|__agyCapsuleDeck|__ACM_CDP_OVERLAY_V1__'.split('|').map((k) => +!!W[k]), +(!!W.__agPulseInlineInstalled && !eGH), +(!!(W.agPulseHost && !W.agPulseHost.__prismFallback))].join('|');
      if (sg !== '|0|0|0|0|0|0|0') {
        const nw = now();
        if (sg !== lSg) { lSg = sg; dAt = nw; return !0; }
        if (!dAt) dAt = nw;
        return nw - dAt < GM;
      }
      lSg = ''; dAt = 0;
      return !1;
    };
    const setExt = (hide, dE = !1) => {
      if (hide && off()) return;
      const sk = skW();
      if (hide && dE && W) { W.__agPulseInlineInstalled = !0; eGH = !0; }
      else if (!hide && eGH) { eGH = !1; if (W && !W.__agPulseDispose) W.__agPulseInlineInstalled = !1; }
      for (const b of findExtBars(D)) {
        if (!b || (hide ? gA(b, FA) === '1' : gA(b, HA) !== '1')) continue;
        if (sk?.syncExtBarHide) sk.syncExtBarHide(b, hide);
        else if (!hide) rA(b, HA);
      }
    };
    const eBr = () => {
      if (!W) return;
      bHk();
      mApi ||= { __prismOwned: !0, getMetrics: (i) => rSF(i?.[CK] || '__bridge', i, null, !0), getLatestSnapshot: () => lS };
      W.__agPrismMetricsBridge = mApi;
    };
    const eHs = () => {
      if (!W) return;
      eBr();
      if (!W.agPulseHost || !isFn(W.agPulseHost.getMetrics)) {
        W.agPulseHost = {
          __prismFallback: !0, getMetrics: (i) => rSF(i?.[CK] || '__host', i, null, !0),
          getLatestSnapshot: mApi.getLatestSnapshot, getPreferences: () => Promise.resolve({ language: rCL() }),
          setPreferences: (v) => Promise.resolve(v || {}), report: () => {},
        };
        hHost = !0;
      }
    };

    const cHv = (it) => { if (it) { it.hO = clrT(it.hO); it.hC = clrT(it.hC); it.hT = null; } };
    const dIn = (it, nb = !0) => {
      if (!it) return;
      cHv(it); it.pn = null; it.hV = !1; dtT(it);
      cTry(() => { if (it.xD) it.xD.hidden = !0; if (it.sD) it.sD.hidden = !0; if (nb) emit({ event: 'dispose', host: it.host }); });
      cTry(() => it.host.remove());
      if (aH === it.host) aH = null;
      IH.delete(it.host); IS.delete(it.anc);
    };
    const uFb = (kB = !1) => {
      cWt(); cSw(); cBs(); cPl(); clCW(); cBl();
      if (dOff) dOff = cTry(dOff);
      if (!kB) { cSt(); clearPending(); if (hHost && W?.agPulseHost?.__prismFallback) delete W.agPulseHost; hHost = !1; }
      const n = IS.size;
      for (const it of [...iV()]) dIn(it, !1);
      if (n) emit({ event: 'dispose' });
      pOr(); aH = null;
    };

    const syPN = (ml = !1) => gSC()?.syncNavPending?.(nav, W, mainViews(), D, ml) || { uC: !1, cU: '', uU: !1 };
    const dCd = (n, ml = !1) => gSC()?.resolveHostCid?.(n, W, D, nav, ml, gSQ()) ?? null;

    const eSn = (n = null, cid = '') => {
      const sc = cl(n, SQ_S + ',' + SPB + ',' + CV_S) || D, nw = now(), ck = cid || '', c = sc ? LS.get(sc) : null;
      if (c && c.cid === ck && nw - c.at < 5000) return c.snap;
      let model = 'Gemini 4', ch = 0;
      cTry(() => {
        const tr = qs(sc, MS_S) || qs(D, MS_S), lb = gA(tr, 'aria-label') || tr?.textContent?.trim();
        if (lb) model = lb;
        const vw = sc && sc !== D ? sc : qs(D, CV_S);
        const ts = qsa(vw, tids('planner-response-text|agent-response|user-message-bubble'));
        if (ts?.length > 0) {
          const k = mn(4, ts.length);
          let s = 0;
          for (let i = ts.length - k; i < ts.length; i++) s += (ts[i].textContent || '').length;
          ch = rd((s / k) * ts.length);
        }
      });
      const usedTokens = mx(4200, rd(ch / 3.2) + 8400);
      const snap = gSC()?.buildEstSnap?.(model, usedTokens, nw) || { connection: LE, speed: { model, totalTokens: usedTokens, context: { model, usedTokens, sampledAt: nw } }, groups: [] };
      if (sc) LS.set(sc, { cid: ck, at: nw, snap });
      return snap;
    };
    const gFb = (c, sc) => (c && SC.get(c)) || (!c && lS) || eSn(sc, c);
    const iBy = (o) => !!(o?.force || o?.freshContext || o?.quotaRefresh);
    const pMax = (o) => (isNum(o?.maxAgeMs) && o.maxAgeMs > 0 ? o.maxAgeMs : 0);
    const rSn = (inp, scN = null, onS = null, sUi = !1) => {
      bHk();
      const si = isObj(inp) ? { ...inp } : {};
      const isPoll = !!pMax(inp);
      delete si.usageSync; delete si.maxAgeMs;
      const cid = isStr(si[CK]) ? si[CK] : null, inc = si[IK] !== !1, fb = () => gFb(cid, scN);
      if (!cid) si.selectLatest ??= !1;
      if (!iBy(si) && !si.includeUsage && !isStr(si.lastSig)) {
        const lr = gLm().get(cid || '');
        si.lastSig = lr?.sig && lr.snap && (!inc || lr.inc) ? lr.sig : '';
        if (si.lastSig) si[QC] = lr.snap[QC];
      }
      if (W && isFn(W[MB])) {
        return new Promise((resolve) => {
          if (PD.size >= mx(8, IS.size * 3)) { onS?.(); resolve(fb()); return; }
          const id = ++reqSeq, cold = iCd(cid) && !isPoll;
          let tm = null;
          const fail = (late) => { clrT(tm); if (late && cid) lruSet(LT, id, { cid, at: now() }, 16); PD.delete(id); onS?.(); resolve(fb()); };
          tm = setTimeout(() => fail(1), cold ? 16000 : si.force || si.quotaRefresh ? 10000 : 4500);
          PD.set(id, { resolve, timer: tm, cid, context: gLm()[QC], onSettle: onS, syncUi: sUi, inc, ne: nav.nEp, side: iSP(scN) });
          try { W[MB](JSON.stringify({ id, input: si })); }
          catch { fail(0); }
        });
      }
      onS?.();
      return Promise.resolve(eSn(scN, cid));
    };
    const gSf = () => gMap('__agPrismMetricsInflight', IF);
    const clearPending = () => { for (const it of PD.values()) { clrT(it.timer); it.onSettle?.(); it.resolve(null); } PD.clear(); LT.clear(); IF.clear(); };
    const rSF = (key, inp, scN, sUi = !1) => {
      const by = iBy(inp), sf = gSf(), cid = isStr(inp?.[CK]) ? inp[CK] : '', inc = inp?.[IK] !== !1;
      const k0 = cid + ':0', k1 = cid + ':1', rk = cid ? (inc ? k1 : k0) : `${key}:${inc ? 1 : 0}`;
      if (!by) {
        const mA = pMax(inp);
        if (mA) {
          const lr = gLm().get(cid || '');
          if (lr?.snap && !isLE(lr.snap) && (!inc || lr.inc) && now() - lr.at < mA) return Promise.resolve(syQG(lr.snap, !1));
        }
        const hk = sf.has(k1) ? k1 : !inc && sf.has(k0) ? k0 : sf.has(rk) ? rk : '', h = hk && sf.get(hk);
        if (h) {
          return new Promise((r) => {
            let d = 0, tm = null;
            const fin = (v, dl) => { if (d) return; d = 1; clrT(tm); if (dl && sf.get(hk) === h) sf.delete(hk); r(v || gFb(cid, scN)); };
            tm = setTimeout(() => fin(0, 1), iCd(cid) && !mA ? 16500 : 4600);
            Promise.resolve(h).then((v) => fin(v, !v), () => fin(0, 1));
          });
        }
      }
      let st = !1, p = null;
      const dn = () => { if (!st) { st = !0; if (p && sf.get(rk) === p) sf.delete(rk); } };
      p = rSn(inp, scN, dn, sUi);
      if (!st) { sf.set(rk, p); Promise.resolve(p).then(dn, dn); }
      return p;
    };

    const rCL = () => { const a = gA(DE(), AG + 'lang'); return normLang(a && a !== 'auto' ? a : eLng, W); };
    const gStr = () => (d => d?.[rCL()] || d?.en || {})(skW()?.FB_I18N);
    const sLb = (sr) => skW()?.applyFbLabels?.(sr, gStr());
    const ownSnap = (it) => (it && it.snapCid === it.cid ? it.snap : null);
    const fSn = (it) => ownSnap(it) || (it?.cid ? SC.get(it.cid) || null : (iSP(it?.host) || isMultiMain()) ? null : lS);
    const apM = (it, m, s5, sW) => {
      const h = it.host, m0 = m === void 0 ? parseMet(mStr) : m, hs = (k) => !!(m0 && m0.has(k)), sK = hs('tokens'), sC = !m0 || hs('cache');
      if (it.sC) it.sC.hidden = !(!m0 || hs('speed'));
      if (it.tC) it.tC.hidden = !hs('ttft');
      if (it.cC) it.cC.hidden = !sC && !sK;
      if (it.xC) it.xC.hidden = !(!m0 || hs('context'));
      togA(h, 'data-show-speed', hs('speed'));
      togA(h, 'data-show-tok', sK);
      togA(h, 'data-hide-cache', m0 && !sC);
      if (s5 !== void 0) togA(h, 'data-no-q', !s5 && !sW);
    };
    const sySC = (it, sn) => {
      const h = scOn && it?.sD && gSC();
      if (!h) return;
      const l = { ...gStr(), lang: rCL() };
      cTry(() => { h.ensureSpeedCardRows?.(D, it.sD, l); if (sn) h.syncSpeedCard?.(it.sr, sn, l, { doc: D }); });
    };
    const swIt = (it, nC) => { it.cid = nC; it.rG++; const c = nC ? gCS(nC) : null; if (c) apSn(it, c); else if (it) { it.snap = it.snapCid = null; it.pAt = 0; apSn(it, null, 1); } };
    const rePaintAll = (em, lb) => {
      for (const it of iV()) {
        lb && sLb(it.sr);
        const sn = fSn(it); if (sn) apSn(it, sn); else apM(it);
        if (em) emit({ event: 'render', data: sn || lS, host: it.host });
      }
    };

    const apSn = (it, sn, clr = 0) => {
      if (!it?.sr || !it.host || (!clr && (!sn || !isValidSnap(it.cid, sn, ownSnap(it))))) return;
      const str = gStr();
      if (clr) sn = { groups: [] };
      else {
        sn = syQG(sn, !1);
        it.pAt = now(); it.snap = sn; it.snapCid = it.cid;
        if (it.cid) pCS(it.cid, sn);
        const act = actIn();
        if (!iSP(it.host) && (!lS || !act || act === it || (iSP(act.host) && !isMultiMain()))) lS = sn;
      }
      const mSet = parseMet(mStr);
      const qRes = skW()?.paintFallbackDom?.(it, sn, clr, { win: W, str, mSet, qm, isLe: isLE(sn), cardOpen: iCO(it) });
      apM(it, mSet, qRes?.s5 ?? !1, qRes?.sW ?? !1);
      sySC(it, clr ? null : sn);
      if (!clr) emit({ event: 'render', data: sn, host: it.host, [CK]: it.cid });
    };

    const tCd = (it, c) => {
      const k = gA(c, 'data-card') || (c === it.sC ? 'speed' : c === it.tC ? 'ttft' : '');
      return gSC()?.resolveChipTargetCard?.(k, scOn, it.sD, it.xD) || it.xD;
    };
    const aCh = (it) => [it.fC, it.wC, it.sC, it.tC, it.cC, it.xC].filter(Boolean);
    const untip = (it) => { it.nT = !0; rA(it.fC, 'title'); rA(it.wC, 'title'); };
    const rstPop = (it, clr = !1) => {
      const sk = clr && skW();
      for (const cd of [it.xD, it.sD]) if (cd) { cd.hidden = !0; sk?.clearCardFit?.(cd); }
      aCh(it).forEach((c) => sA(c, AE_A, 'false'));
    };
    const clC = (it, nt = !1) => {
      if (!it) return !1;
      cHv(it); it.pn = null; it.hV = !1;
      if (!iCO(it)) return !1;
      rstPop(it, !0);
      if (nt) emit({ event: 'card', host: it.host, open: !1 });
      if (pTm !== null) sPl();
      return !0;
    };
    const opC = (it, cd, b, pn) => {
      if (!it || !cd) return;
      if (cd === it.sD && !scOn) cd = it.xD;
      cHv(it); aH = it.host; untip(it);
      for (const o of iV()) if (o !== it) clC(o, !1);
      rstPop(it);
      if (cd === it.sD && scOn) sySC(it, ownSnap(it));
      cd.hidden = !1;
      if (b) sA(b, AE_A, 'true');
      it.pn = pn ? cd : null; it.hV = !pn;
      void rIn(it);
      emit({ event: 'card', host: it.host, open: !0, [CK]: it.cid, data: ownSnap(it) });
      const rf = W?.requestAnimationFrame, fc = () => fitC(it, cd);
      isFn(rf) ? rf(fc) : (fc(), later(fc, 0));
      if (pTm !== null) sPl();
    };
    const eDC = () => {
      if (!dOff && D && isFn(D.addEventListener)) {
        dOff = on(D, 'click', (ev) => {
          const t = ev?.target;
          for (const it of iV()) if (t !== it.host && !it.host.contains?.(t)) clC(it, !0);
          if (cl(t, '[data-side-panel-strip]') && !chkSw() && swTm === null) {
            swTm = later(() => { swTm = null; if (!off()) chkSw(); }, 60);
          }
        });
      }
    };
    const iSR = (it, rC, rG, nE) => IS.get(it.anc) !== it || !iC(it.host) || rG !== it.rG || (nE !== void 0 && nE !== nav.nEp) || it.cid !== rC || dCd(it.host, mlFor(it.host)) !== rC;
    const apF = (it, sn) => !(sn && sn === it.snap && it.pAt && now() - it.pAt < 30000) && apSn(it, sn);
    const rIn = async (it) => {
      if (!it || !D || !iC(it.host) || off()) return null;
      const mm = isMultiMain();
      syPN(mm);
      const nE = nav.nEp, cid = dCd(it.host, iSP(it.host) || mm);
      if (cid !== it.cid) { it.cid = cid; it.rG++; }
      const rg = it.rG, sn = await rSF(cid || `__inst_${rg}`, { [CK]: cid, force: !1, [IK]: iCO(it) }, it.host);
      if (!iSR(it, cid, rg, nE)) apF(it, sn);
      return sn;
    };

    const cBI = (anc) => {
      const sk = hasSkin(W) ? skW() : null;
      const parts = sk?.createFallbackDom?.(D, HOST_ATTRS, gStr());
      const srK = parts?.sr?.children || parts?.sr?.childNodes;
      if (!parts?.host || !parts.sr || srK?.length === 0) return null;
      const { host, sr, fC, wC, xD, sD } = parts, it = { ...mkTier(anc, host), ...parts, sr, pn: null, hV: !1, hO: null, hC: null, hT: null, nT: !1, cid: null, snap: null, lG: null, rG: 0 };
      const mA = () => { aH = host; }, tg = (cd, b) => (cd && !cd.hidden && it.pn === cd ? clC(it, !0) : opC(it, cd, b, !0));
      const oE = (b) => {
        if (b === fC || b === wC) untip(it);
        it.hC = clrT(it.hC); const cd = tCd(it, b);
        if (cd && !it.pn && cd.hidden && !off() && (it.hO === null || it.hT !== cd)) {
          it.hO = clrT(it.hO); it.hT = cd;
          it.hO = later(() => { it.hO = it.hT = null; const tc = tCd(it, b); if (tc && !off() && iC(it.host) && !it.pn && tc.hidden) opC(it, tc, b, !1); }, HOM);
        }
      };
      const oL = () => { it.hO = clrT(it.hO); it.hT = null; if (!it.pn && it.hV && iCO(it) && it.hC === null) it.hC = later(() => { it.hC = null; if (!it.pn && it.hV && iCO(it)) clC(it, !0); }, HCM); };
      const EV = ['pointerenter', 'mouseenter'], LV = ['pointerleave', 'mouseleave'];
      on(host, 'pointerdown', mA); on(host, 'focusin', mA);
      for (const c of aCh(it)) { onM(c, EV, () => oE(c)); onM(c, LV, oL); on(c, 'click', (e) => { e?.stopPropagation?.(); tg(tCd(it, c), c); }); }
      for (const cd of [xD, sD]) if (cd) { onM(cd, EV, () => { it.hC = clrT(it.hC); }); onM(cd, LV, oL); on(cd, 'pointerdown', () => { if (it.hV && !cd.hidden) { cHv(it); it.pn = cd; it.hV = !1; } }); on(cd, 'click', () => later(() => fitC(it, cd), 0)); }
      safeInsertBar(anc, host); IS.set(anc, it); IH.set(host, it); syH(host); apM(it); atT(it);
      const iCid = dCd(host, mlFor(host)); if (iCid) { it.cid = iCid; const c = gCS(iCid); if (c) apSn(it, c); }
      return it;
    };
    const recB = () => {
      if (!D || !W) return { mounted: !1, added: [], reseated: [] };
      const ancs = findAnchors(D, W, !0), aS = new Set(ancs);
      for (const [a, it] of [...IS.entries()]) if (!aS.has(a) || !iC(a)) dIn(it, !0);
      const added = [], reseated = [];
      for (const a of ancs) {
        const ex = IS.get(a);
        if (ex) { if (!iC(ex.host) || ex.host.parentElement !== a) cTry(() => { safeInsertBar(a, ex.host); reseated.push(ex); }); atT(ex); }
        else { const cr = cBI(a); if (cr) added.push(cr); }
      }
      syPI(); pOr();
      if (IS.size) { cET(); eDC(); enCW(); yld = !1; } else { if (dOff) dOff = cTry(dOff); clCW(); cBs(); cPl(); }
      [...added, ...reseated].forEach((x) => emit({ event: 'mount', host: x.host }));
      return { mounted: IS.size > 0, added, reseated };
    };

    const aChg = () => {
      const a = findAnchors(D, W, !0);
      if (a.length !== IS.size) return !0;
      for (const x of a) { const it = IS.get(x); if (!it || !iC(it.host) || it.host.parentElement !== x) return !0; }
      return !1;
    };
    const armB = (sc = null, cH = null, ds = null) => {
      if (off() || iBl() || !IS.size) return !1;
      const b = sc ? gBV(sc) : null, ins = (b && IH.get(b)) || actIn();
      const cid = (isStr(cH) && GRE.test(cH) ? cH : null) || dCd(sc || ins?.host, mlFor(sc || ins?.host)) || ins?.cid || null;
      const p = ins?.snap?.speed?.context || (cid && SC.get(cid)?.speed?.context) || lS?.speed?.context, sq = ds?.length ? ds : BST;
      cBs();
      const gn = bGen; bCid = cid; bBase = gSC()?.readCtxState?.(p) || null;
      const tk = () => {
        if (gn !== bGen) return;
        bTm = null;
        if (off() || iBl() || !IS.size) return cBs();
        const tg = bCid;
        void refresh({ immediate: !0, freshContext: !0, cascadeId: tg }).then((s) => {
          if (gn !== bGen || bCid !== tg) return;
          if (gSC()?.isCompactDrop?.(bBase, s) || bIdx >= sq.length) return cBs();
          bTm = later(tk, sq[bIdx++]);
        }).catch(() => { if (gn === bGen) cBs(); });
      };
      bTm = later(tk, sq[bIdx++]);
      return !0;
    };
    const enCW = () => {
      if (cOff || !D || off()) return;
      wBsy = hasBs(); const hP = () => pCmAt && now() - pCmAt < 4000, rdIn = (n) => gSC()?.readInputText?.(n, IB_S) || '';
      const u = [
        on(D, 'keydown', (ev) => { if (!off() && ev?.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey && !ev.isComposing && cl(ev.target, IB_S + ',[contenteditable="true"],textarea')) { const x = rdIn(ev.target); if (CMP_RE.test(x) || (hP() && (!x || CMP_RE.test(x)))) { pCmAt = 0; armB(ev.target); } } }, !0),
        on(D, 'click', (ev) => { const t = ev?.target; if (off() || !t?.closest) return; const o = t.closest(SLO_S); if (o && /^\s*\/?compact(?:\s|$)/i.test(String(o.textContent || ''))) { pCmAt = now(); armB(t, null, [700, 1100, 1500, 2000]); return; } const b = t.closest(SND_S); if (b && (CMP_RE.test(rdIn(b)) || hP())) { pCmAt = 0; armB(b); } }, !0),
        on(W, 'ag-prism:compact', (ev) => { if (!off()) armB(null, ev?.detail?.conversationId || null, ev?.detail?.delays || null); }),
      ];
      cOff = () => { u.forEach(cTry); };
    };
    const sSR = (tC) => { cPl(); cSw(); cBs(); swTm = later(() => { swTm = null; if (!off() && IS.size) refresh({ immediate: !0, cascadeId: tC }).finally(rPoll); }, SWM); };
    const stepBarCid = (it, mm, uSt, fR, hC) => {
      const side = iSP(it.host), ml = side || mm;
      let nC = hC ? (!side ? hC : dCd(it.host, ml)) : (!ml && (fR || uSt.uU) && uSt.cU ? uSt.cU : dCd(it.host, ml));
      if (nC === null && !side && !fR && !uSt.uC && !uSt.uU && it.cid && GRE.test(it.cid) && ownSnap(it)) {
        const uc = uSt.cU || gSC()?.extractUrlCid?.(W) || '', cv = cl(it.anc, CV_S) || qs(D, CV_S), cvC = cv && gA(cv, CID_A);
        if ((!uc || uc === it.cid) && (!cvC || !GRE.test(cvC) || cvC === it.cid)) nC = it.cid;
      }
      const ch = nC !== it.cid; if (ch) swIt(it, nC); else if (fR) it.rG++;
      return ch;
    };
    const chkSw = (fR = !1) => {
      const mm = isMultiMain(), uSt = syPN(mm); if (!IS.size) return !1;
      let sw = !1, tC = null;
      for (const it of lvI()) if (stepBarCid(it, mm, uSt, fR, null) || (fR && uSt.uC)) { sw = !0; tC = it.cid; }
      if (sw) sSR(tC); return sw;
    };
    const yldSet = (v, u) => { yld = v; if (u || IS.size) uFb(!0); };
    const clrH = (f, u) => { yldSet(!1, u); setExt(md === 'on', f); };
    const doYield = (u = !0) => { yldSet(!0, u); eTO(); };
    const handleExtMode = (unmountTiered = !0) => {
      if (md === 'on') { setExt(!0, !0); return !1; }
      setExt(!1, !1);
      if (!hEx(null, !0)) return !1;
      doYield(unmountTiered);
      return !0;
    };
    const eSO = () => {
      syncD();
      if (!W || !D || off()) return;
      lHrSync();
      const rH = () => {
        hTm = null; lHlAt = now(); if (off() || !D || !W) return;
        if (!isConv(D, W)) return clrH(!1, 0);
        if (handleExtMode(!1)) return;
        if (IS.size) { const r = recB(), sw = chkSw(); if (r.added.length && !sw) refresh(); else if (IS.size) eTO(); }
        else if ((md === 'on' || wTm === null) && findAnchors(D, W, !0, !0).length) mFb();
      };
      const sH = (f = !1) => { if (!off() && hTm === null) hTm = later(rH, f || now() - lHlAt >= 180 ? 45 : 180); };
      if (!sObs && (D.body || DE())) {
        sObs = subMo('pulse-seat', D.body || DE(), { childList: !0, subtree: !0, attributes: !0, attributeFilter: AF }, (rs) => {
          if (off()) return;
          let hasMax = !1;
          if (isArr(rs) && rs.length) {
            const iA0 = (l) => { if (l) for (let j = 0; j < l.length; j++) if (!ignNd(l[j])) return !1; return !0; };
            let rl = !1;
            for (const r of rs) {
              const a = r?.addedNodes, rm = r?.removedNodes, an = r?.attributeName;
              if (r?.type === 'attributes' && AF.includes(an)) { rl = !0; hasMax = an === 'data-side-panel-maximized' || an === 'data-mode'; break; }
              if (!ignNd(r?.target) && !(((a?.length || 0) + (rm?.length || 0)) && iA0(a) && iA0(rm))) { rl = !0; break; }
            }
            if (!rl) return;
          }
          const inC = isConv(D, W);
          let bs = null; const gB = () => bs || (bs = findExtBars(D)), vB = (b) => b && gA(b, HA) !== '1';
          if (!inC) { if (IS.size || gB().some(md === 'auto' ? (b) => b && gA(b, HA) === '1' : vB)) sH(!0); return; }
          if (IS.size) {
            if (md === 'auto' && hEx(gB(), !0)) return sH(!0);
            const nB = hasBs(); if (wBsy && !nB) { wBsy = !1; armB(null, null, [180, 650, 1100]); } else wBsy = nB;
            const sw = chkSw();
            if (hasMax || aChg()) return sH(sw || hasMax);
            if (sw) return;
          } else if (wTm === null && !hEx(gB(), !0) && findAnchors(D, W, !0, !0).length) return sH(!0);
          if (hTm !== null) return;
          for (const a of ET.keys()) if (!iC(a)) return sH(!1);
          if (md === 'on' && gB().some((b) => vB(b) && gA(b, FA) !== '1')) sH(!1);
        }, 'low');
      }
      if (!pOff) {
        const oR = () => {
          if (off() || !D || !W) return;
          if (!isConv(D, W) || !IS.size) return sH(!0);
          chkSw(!0); if (aChg()) sH(!0);
        };
        const hk = skW()?.hookHistory?.(W, oR), os = [isFn(W.addEventListener) ? onM(W, ['popstate', 'hashchange'], oR) : null, hk].filter(Boolean);
        if (os.length) pOff = () => { os.forEach(cTry); };
      }
    };
    const lHrSync = (f = !1, sc = gSC()) => { if ((f || !nav.lHr) && sc?.routeKey) nav.lHr = sc.routeKey(W); if ((f || !nav.lUC) && sc?.extractUrlCid) nav.lUC = sc.extractUrlCid(W) || ''; };
    const badHost = () => !envOpts && W?.__agPrismTelemetry && W.__agPrismTelemetry !== api && (uFb(), !0);

    async function refresh(opts) {
      syncD();
      if (badHost()) return null;
      if (!isConv(D, W)) { clrH(!1, 1); return null; }
      if (handleExtMode(!0)) return null;
      if (!off() && (IS.size || ((md === 'on' || !hEx(null, !0)) && wTm === null && findAnchors(D, W, !0, !0).length))) recB();
      if (!IS.size) return null;
      if (opts?.immediate) cSw();
      eTO();
      const lv = lvI(); if (!lv.length) return null;
      wBsy = hasBs();
      const mm = isMultiMain(), uSt = syPN(mm), nE = nav.nEp, fc0 = !!opts?.force, fc = !!opts?.freshContext, iP = !!opts?.poll;
      const hC = !mm && isStr(opts?.cascadeId) && GRE.test(opts.cascadeId) ? opts.cascadeId : null, rBK = new Map(), pl = [];
      for (let i = 0; i < lv.length; i++) {
        const it = lv[i]; stepBarCid(it, mm, uSt, fc, hC);
        const key = it.cid || `__pane_${i}`, op = iCO(it);
        pl.push({ it, rC: it.cid, rG: it.rG, nE, key });
        if (!rBK.has(key)) rBK.set(key, rSF(key, { [CK]: it.cid, force: fc0, [IK]: op, ...(fc ? { freshContext: !0 } : {}), ...(iP && !fc0 && !fc ? { maxAgeMs: iRm() ? (op || wBsy ? 14000 : 18000) : (op || wBsy ? 2400 : pxM ? 5500 : 4500) } : {}) }, it.host));
      }
      const sns = new Map(await Promise.all([...rBK].map(async ([k, p]) => [k, await p])));
      let aS = null; const act = actIn();
      for (let i = 0; i < pl.length; i++) {
        const { it, rC, rG, nE: rE, key } = pl[i], sn = sns.get(key) || null;
        if (iSR(it, rC, rG, rE)) continue;
        apF(it, sn);
        if (it === act || (!act && i === 0)) aS = sn;
      }
      return aS ?? lS;
    }

    function mFb() {
      syncD();
      if (!W || !D || (typeof D.attachShadow === 'undefined' && !isFn(D.createElement))) return !1;
      if (badHost()) return !1;
      if (off() || !hasSkin(W)) { if (!hasSkin(W)) uFb(); return !1; }
      if (!isConv(D, W)) { clrH(!1, 1); eSO(); return !1; }
      if (md === 'on') setExt(!0, !0);
      else if (hEx(null, !0)) { yld = !0; uFb(!0); eSO(); return !1; }
      const r = recB();
      eSO();
      if (!r.mounted) return !1;
      eHs(); eTO(); eBl();
      lHrSync(!0);
      if (r.added.length || pTm === null) { refresh(); sPl(); }
      return !0;
    }

    const getBars = () => lvI().map((it) => it.host);
    const gBV = (n) => {
      if (!n || !D) return null;
      const x = IH.get(n);
      if (x && iC(x.host)) return x.host;
      const s = CV_S + ',' + SQ_S + ',' + IB_S + ',' + SPB + ',.agy-composer-footer', cv = n.matches?.(s) ? n : cl(n, s);
      if (cv) { for (const it of lvI()) if (cv === it.anc || cv.contains?.(it.anc) || it.anc.contains?.(cv)) return it.host; const ex = qs(cv, `#${BI},[data-ag-pulse-bar="true"]`); if (ex && usableExtBar(D, ex)) return ex; }
      return null;
    };
    const setActiveBar = (t) => { if (!t) { aH = null; return null; } const h = IH.has(t) ? t : gBV(t); if (!h || !iC(h)) return null; const it = IH.get(h); aH = h; emit({ event: 'focus', host: h, [CK]: it?.cid, data: ownSnap(it) }); return h; };
    const getSnapshotForBar = (x) => (!x ? (actIn()?.snap || lS) : isStr(x) ? (SC.get(x) || (lS && isValidSnap(x, lS, null) && lS.speed?.[CK] === x ? lS : null)) : fSn(IH.get(x) || IH.get(gBV(x))));
    const getState = () => { const n = lvI().length, m = n > 0 && hasSkin(W), bl = iBl(), hx = hEx(); if (m && bl && pTm !== null) { pSp = !0; cPl(); } return { mode: md, quotaMode: qm, telemetryMetrics: mStr, telemetrySpeedCard: scOn, telemetryCardOrder: ordStr, mountedFallback: m, mountedCount: n, waitingForExternal: wTm !== null, yieldedToExternal: !!(md === 'auto' && (yld || hx)), hasExternal: hx, pollSuspended: !!(m && (pSp || bl)), pollIntervalMs: m && pTm !== null ? gPM() : 0 }; };
    const wTD = () => {wTm=null;if(md!=='auto')return;if(!isConv(D,W))return clrH(!1,1);if(hEx()){doYield();eHs();return;}mFb();};
    const sync = (cfg) => {
      syncD();
      if (cfg&&isStr(cfg.language)&&cfg.language) eLng=cfg.language.trim().toLowerCase()==='auto'?'':normLang(cfg.language,W);
      const pQm=qm,pMs=mStr,pOr=ordStr;syncDocCfg(cfg);
      const raw=cfg?.telemetryModule;md=raw==='on'||raw==='off'?raw:'auto';
      if (IS.size&&!off()) rePaintAll(ordStr!==pOr,!0);
      if ((qm!==pQm||mStr!==pMs)&&!off()&&(IS.size||ET.size)) reT();
      if (off()) {yld=!1;uFb();setExt(!1);}
      else {
        eBr();eSO();
        if (!isConv(D,W)) {clrH(!1,1);eHs();}
        else if (md==='on') {yld=!1;cWt();if(hasSkin(W)){setExt(!0,!0);eHs();mFb();}else{uFb();setExt(!1);}}
        else {
          setExt(!1);
          if (hEx()) {doYield();eHs();if(dAt>0&&rTm===null)rTm=later(()=>{rTm=null;if(!off()&&!hEx())mFb();},GM+60);}
          else {
            if (IS.size) recB();
            if (!IS.size) {
              if (findExtBars(D).some(b=>b&&gA(b,FA)!=='1'&&iC(b)&&!usableExtBar(D,b))){cWt();mFb();}
              else if (wTm===null) wTm=later(wTD,isNum(cfg?.__fallbackDelayMs)&&cfg.__fallbackDelayMs>=0?cfg.__fallbackDelayMs:WM);
            }
          }
        }
      }
      return getState();
    };
    const destroy = () => {
      uFb();setExt(!1);SC.clear();LT.clear();IF.clear();LM.clear();
      if(W){W.__agPrismMetricsLast?.clear?.();if(mApi&&W.__agPrismMetricsBridge===mApi)delete W.__agPrismMetricsBridge;if(mRes&&W.__agPrismMetricsResolve===mRes)delete W.__agPrismMetricsResolve;}
      yld=!1;lSg='';dAt=0;lS=null;nav.lHr=nav.lUC='';qBox.q=null;pxM=!1;cPN();nav.nEp=0;
    };

    const notifyCompact = (cid = null, delays = null) => armB(null, cid, delays);
    const api = {
      BAR_ID: BI, PRISM_BAR_ID: PI, PRISM_BAR_ATTR: PA, FALLBACK_ATTR: FA, METRICS_BINDING: MB,
      sync, destroy, refresh, notifyCompact, qKind, chooseQuotaGroupFallback,
      getLatestSnapshot: () => actIn()?.snap || lS,
      getSnapshotForBar, getBars,
      getPrimaryBar: () => gPI()?.host || null,
      getActiveBar: () => actIn()?.host || null,
      setActiveBar, getBarForView: gBV, getState, createTelemetryController,
    };
    return api;
  }

  return createTelemetryController();
});
