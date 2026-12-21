// Obsidian Prism DOM 观察总线、三档调度器、零回流观察与双拍 Batcher
(function (root, factory) {
  // Release the previous bus before hot replacement overwrites its only handle.
  try { root?.__agPrismDomBus?.dispose?.(); } catch {}
  const api = factory(root);
  const bind = (t) => { if (t) { t.__agPrismDomBus = t.__agDomBus = api; t.__agPrismPerfCaps = api.getPerfCaps; } };
  bind(root);
  if (typeof window !== 'undefined' && window !== root) bind(window);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';
  const M = Math, F = Object.freeze;
  const BUSY_ATTR = 'data-ag-perf-busy', PERF_MODE_ATTR = 'data-ag-cs-perf-mode', STREAM_ATTR = 'data-ag-cs-stream-active';
  const PERF_CHANGE_EVENT = 'ag-prism-perf-mode-change', CV_EV = 'contentvisibilityautostatechange', BM_EV = 'beforematch';
  const PASSIVE_CAP = F({ capture: true, passive: true }), PASSIVE_OPT = F({ passive: true });
  const OFF_P = 'html[data-ag-cs-style][data-ag-cs-motion="off"] :is(';
  const OFF_PS = '[data-testid="status-loading-spinner"],[data-testid="input-cancel-button"],[data-ag-cs-row-running="1"],[data-ag-sub-running="1"],[data-ag-overview-running="1"],[data-ag-sp-running="1"],[data-ag-cs-caustic="1"],[data-ag-cs-fiber-camp],[data-ag-cs-thought-streaming="1"],.ag-cs-sidebar-glide-pill,.agy-scroll-bottom';
  const MOTION_OFF_SCOPED_CSS =
    OFF_P + 'button,[role="button"],[role="menuitem"],[role="option"],[role="tab"],[role="switch"],div[role="dialog"],.agy-overlay,.agy-overlay-item,.agy-fastpick,.agy-selection-pill,.agy-toast,.surface-composer-card,.agy-composer-footer,.ag-cs-home-panel,.ag-cs-ctx-menu,.ag-cs-ctx-toast,.ag-cs-model-glyph,.ag-cs-thinking-spark,.ag-cs-smooth-caret,.ag-cs-stream-chunk,.ag-cs-thought-chunk,.ag-cs-code-scan,.ag-prism-thought-chunk,.ag-cs-liftoff-veil,.ag-cs-liftoff-ring,[data-testid="conversation-row-sidebar"],[data-testid="conversation-row-history"],[data-testid="step-plan"],[data-testid="step-plan-item"],[data-testid="queued-messages-card"],[data-testid="interaction-takeover-card"],[data-ag-cs-overview-shell="1"],[data-ag-row-stagger="1"],[data-ag-cs-sonar="1"],' + OFF_PS + '),' +
    OFF_P + OFF_PS + ')::before,' + OFF_P + OFF_PS + ')::after{animation:none!important;transition:none!important}';
  const mkCap = (mode, maxFps, minFrameGapMs, maxDpr, disableHeavyBlur, lowPriorityThrottleMs, chunkBudgetMs) =>
    F({ mode, maxFps, minFrameGapMs, maxDpr, disableHeavyBlur, lowPriorityThrottleMs, chunkBudgetMs });
  const PERF_CAPS_TABLE = F({
    performance: mkCap('performance', 60, 14.5, 1, true, 200, 2.5),
    balanced: mkCap('balanced', 180, 0, 1.5, false, 180, 3.5),
    quality: mkCap('quality', 0, 0, 2, false, 160, 4.5),
  });
  const SW_RE = /swiftshader|llvmpipe|softpipe|microsoft basic render|software rasterizer|mesa offscreen/i;
  const PM_RE = /^(?:performance|eco|balanced|quality)$/;
  const CD_SKIP_TAG_RE = /^(?:CODE|PRE|TEXTAREA|INPUT|SCRIPT|STYLE)$/;
  const CD_SKIP_CLS_RE = /(?:^|\s)(?:monaco-editor|prose|markdown-body|rendered-markdown)(?:\s|$)/;
  const CD_CTL_TID_RE = /^(?:worked-for-collapsible|step-plan-chip|tool-group-collapsible|(?:thinking-collapsible|permissions-selector)-trigger|plan-command-fyi-alert|changed-files-card-header)$/;
  const CD_SKIP_ATTRS = ['data-prism-i18n', 'data-ag-owned', 'data-ag-no-i18n', 'data-agi18n-ignore', 'data-markdown-root'];
  const ED_CTL_RE = /^(?:BUTTON|STYLE|IFRAME|IMG)$/;
  const SCROLL_CLS_RE = /(?:^|\s)overflow-y-(?:auto|scroll)(?:\s|$)/;
  const isF = (v) => typeof v === 'function', isS = (v) => typeof v === 'string', isN = (v) => typeof v === 'number';
  const isO = (v) => !!(v && typeof v === 'object'), isA = Array.isArray, isFin = Number.isFinite;
  const T = (f) => { try { return f(); } catch {} }, noop = () => {}, trimL = (v) => (isS(v) ? v.trim().toLowerCase() : '');
  const clrT = (t) => { if (t) clearTimeout(t); return 0; };
  const normPm = (raw) => {
    const l = trimL(raw);
    return l === 'performance' || l === 'eco' ? 'performance' : l === 'quality' ? 'quality' : 'balanced';
  };
  const readHw = (env) => {
    const s = isO(env) ? env : null, nav = s?.navigator || (s ? null : (typeof navigator !== 'undefined' ? navigator : G?.navigator || null));
    const r = isS(s?.renderer) ? s.renderer : isS(s?.glRenderer) ? s.glRenderer : '';
    const pick = (k) => { const v = s && k in s ? s[k] : nav?.[k]; return v == null || v === '' ? NaN : +v; };
    return { sw: !!(r && SW_RE.test(r)), mem: pick('deviceMemory'), cores: pick('hardwareConcurrency') };
  };
  const posLe = (v, m) => isFin(v) && v > 0 && v <= m;
  const isLowHw = (h) => h.sw || posLe(h.mem, 4) || (posLe(h.cores, 4) && !(isFin(h.mem) && h.mem >= 8));
  const isLowEnd = (env) => isLowHw(readHw(env));
  function resEffPm(rawMode, opts) {
    const o = isO(opts) ? opts : {};
    if (o.explicit === true) return normPm(rawMode);
    if (isS(o.savedMode) && o.savedMode.trim() && o.forceAuto !== true) return normPm(o.savedMode);
    const l = trimL(rawMode);
    if ((!l || l === 'auto' || l === 'balanced') && isLowEnd(o.env !== undefined ? o.env : o.win?.navigator && { navigator: o.win.navigator })) return 'performance';
    return normPm(rawMode);
  }
  const normPri = (p) => (p === 'user-blocking' || p === 'background' ? p : 'user-visible');
  const nowMs = () => (typeof performance !== 'undefined' && performance?.now ? performance.now() : Date.now());
  function rdBox(entry) {
    if (!entry) return null;
    for (const k of ['borderBoxSize', 'contentBoxSize']) {
      const bx = isA(entry[k]) ? entry[k][0] : entry[k];
      if (bx && isFin(bx.inlineSize) && isFin(bx.blockSize)) return { width: bx.inlineSize, height: bx.blockSize, source: k, entry };
    }
    const cr = entry.contentRect;
    return cr && isFin(cr.width) && isFin(cr.height) ? { width: cr.width, height: cr.height, source: 'contentRect', entry } : null;
  }

  function createDomBus(envDoc, envWin) {
    let bDoc = envDoc || null, bWin = envWin || null, subSeq = 0;
    const subs = new Map(), mQ = new Map(), wQ = new Map(), tasks = new Map(), szCbs = new Map(), vMap = new Map(), ioPools = new Map();
    const slots = [0, 1, 1].map((f) => ({ m: null, t: null, k: '', cb: (r) => dispatchMo(r, !!f) }));
    let szCache = new WeakMap(), edCache = new WeakMap(), skEls = new WeakSet(), ioSkEls = new WeakSet(), scopedIoPools = new WeakMap();
    let szRo = null, dvOn = false, dvTgt = null, lastVEv = null;
    let bSeq = 0, tSeq = 0, bSched = false, bRaf = 0, bTmr = 0, bFlush = false;
    let scBusy = false, stBusy = false, lsOn = false, curPerf = '', chkEp = 0, mc = null, lastPruneAt = 0;
    let trUntil = 0, dragOn = false, dragTmr = 0;
    const mcQ = [];

    const getDoc = (o) => o || bDoc || (typeof document !== 'undefined' ? document : null);
    const getWin = (o, d) => o || bWin || d?.defaultView || (typeof window !== 'undefined' ? window : G);
    const getHtml = (o) => getDoc(o)?.documentElement || null;
    const gA = (e, a) => e?.getAttribute?.(a), hA = (e, a) => e?.hasAttribute?.(a);
    const gFn = (k, w) => { const win = w || getWin(); return (isF(win?.[k]) && win[k]) || (isF(G?.[k]) && G[k]) || null; };
    const getSch = (w) => (w || getWin())?.scheduler || (typeof scheduler !== 'undefined' ? scheduler : null);
    const setA = (h, k, v) => h && T(() => { if (v === null) { if (isF(h.removeAttribute) && (!isF(h.hasAttribute) || hA(h, k))) h.removeAttribute(k); } else if (isF(h.setAttribute) && (!isF(h.getAttribute) || gA(h, k) !== v)) h.setAttribute(k, v); });
    const cancelBRaf = (wo) => { if (!bRaf) return; T(() => gFn('cancelAnimationFrame', getWin(wo))?.(bRaf)); bRaf = 0; };
    const evPair = (tg, add, e1, f1, e2, f2, opt) => {
      const m = add ? 'addEventListener' : 'removeEventListener';
      return !!(isF(tg?.[m]) && T(() => { tg[m](e1, f1, opt); tg[m](e2, f2, opt); return true; }));
    };

    const parseA = (a1, a2, a3, strObj) => isF(a1) ? ['', a1, isO(a2) ? a2 : {}] : strObj && isO(a1) && isF(a2) ? ['', a2, a1] : [isS(a1) ? a1 : String(a1 || ''), a2, isO(a3) ? a3 : {}];
    const isStr = (o) => stBusy || gA(getHtml(o), STREAM_ATTR) === '1';
    const mkWin = (isSc) => {
      let t = 0, u = 0;
      const on = () => { t = 0; const r = u - nowMs(); r > 4 ? (t = setTimeout(on, r)) : (u = 0, isSc && (scBusy = false)); };
      const bump = (ms) => { const d = isN(ms) && (isSc ? ms >= 0 : ms > 0) ? ms : 200, nu = nowMs() + d; if (isSc) scBusy = true; if (nu > u) u = nu; if (!t) t = setTimeout(on, isSc ? d : d + 4); };
      return [bump, () => { t = clrT(t); u = 0; }, () => u > nowMs()];
    };
    const _wSc = mkWin(true), bumpSc = _wSc[0], clrSc = _wSc[1], _wB = mkWin(false), bumpB = _wB[0], clrMb = _wB[1], isMb = _wB[2];
    const beginRt = (ms) => { const d = isN(ms) && ms > 0 ? M.min(ms, 2000) : 240, nu = nowMs() + d; if (nu > trUntil) trUntil = nu; };
    const isRt = () => trUntil > nowMs();
    const setDrag = (on) => { dragOn = !!on; dragTmr = clrT(dragTmr); if (dragOn) dragTmr = setTimeout(() => { dragTmr = 0; dragOn = false; }, 5000); };
    const isDrag = () => dragOn;
    const isGuard = () => dragOn || trUntil > nowMs();
    const onScroll = () => bumpSc(200);
    function toggleLs(on, dO, wO) {
      if (on) { if (dO) bDoc = dO; if (wO) bWin = wO; }
      if (on === lsOn) return;
      const d = getDoc(), w = getWin(null, d), tg = isF(w?.[on ? 'addEventListener' : 'removeEventListener']) ? w : d;
      if (evPair(tg, on, 'scroll', onScroll, 'wheel', onScroll, PASSIVE_CAP)) lsOn = on;
      else if (!on) lsOn = false;
    }
    const att = (d, w) => { toggleLs(true, d, w); toggleDv(true, d); };
    const pA = (a, b) => { for (const x of b) a.push(x); };
    const isBsy = () => scBusy || isStr() || isMb();

    function calcMoOpts(isRa, bodyOnly, rootTg) {
      let cL = 0, sb = 0, at = 0, cd = 0, allF = 1, cnt = 0;
      const as = new Set();
      for (const s of subs.values()) {
        if (s.ra !== isRa || (bodyOnly && !s.wB)) continue;
        cnt++;
        const o = s.o;
        if (!isRa) { cL |= o.childList !== false; sb |= o.subtree !== false || !!(s.t && rootTg && s.t !== rootTg) || (!s.t && s.wB && rootTg && rootTg !== getDoc()?.body); cd |= !!o.characterData; }
        if (o.attributes) {
          at = 1;
          if (isA(o.attributeFilter) && o.attributeFilter.length) for (const a of o.attributeFilter) as.add(a);
          else allF = 0;
        }
      }
      if (!cnt) return null;
      const m = { childList: !!cL, subtree: !!sb };
      if (at) { m.attributes = true; if (allF && as.size) m.attributeFilter = [...as].sort(); }
      if (cd) m.characterData = true;
      return m;
    }
    function matchRec(s, m) {
      if (!m) return false;
      const t = m.type;
      if (t === 'childList' ? !s.wC : t === 'characterData' ? !s.wD : t === 'attributes' && (!s.wA || (s.aS && m.attributeName && !s.aS.has(m.attributeName)))) return false;
      if (s.rO && m.target) {
        const rt = s.t || (s.ra ? slots[1].t : slots[0].t), bt = s.wB && (slots[2].t || getDoc()?.body);
        if (rt && m.target !== rt && (!bt || m.target !== bt)) return false;
      }
      return s.f ? !!s.f(m) : true;
    }
    function clrSubSched(s) {
      s.tm = clrT(s.tm);
      if (s.rf) { T(() => gFn('cancelAnimationFrame')?.(s.rf)); s.rf = 0; }
    }
    function flushSub(s) {
      clrSubSched(s);
      if (!s.q.length) return;
      const b = s.q.splice(0, s.q.length);
      s.at = nowMs();
      T(() => s.h(b));
    }
    function isCdParentSkip(p) {
      const t2Ig = getWin()?.__agPrismT2OwnIg;
      for (let cur = p, n = 0, sawCtl = 0; cur && cur.nodeType === 1 && n < 12; cur = cur.parentElement || cur.parentNode, n++) {
        const tg = cur.tagName, cls = cur.className;
        if (CD_SKIP_TAG_RE.test(tg) || cur.isContentEditable === true || gA(cur, 'contenteditable') === 'true' || CD_SKIP_ATTRS.some((a) => hA(cur, a) && !(a === 'data-agi18n-ignore' && t2Ig && t2Ig.has(cur))) || (isS(cls) && cls && CD_SKIP_CLS_RE.test(cls))) return true;
        const tid = gA(cur, 'data-testid') || '';
        if (tid === 'planner-response-text') return true;
        if (tg === 'BUTTON' || gA(cur, 'role') === 'button' || (tid && CD_CTL_TID_RE.test(tid)) || hA(cur, 'data-step-rows') || hA(cur, 'data-step-index')) sawCtl = 1;
        if (tid === 'agent-response') return !sawCtl;
      }
      return false;
    }
    const isCdSkip = (m, memo) => {
      const p = m?.target?.parentElement || m?.target?.parentNode;
      if (!p || p.nodeType !== 1) return false;
      if (memo.has(p)) return memo.get(p);
      const r = isCdParentSkip(p);
      memo.set(p, r);
      return r;
    };
    const upEl = (e) => e?.parentElement || e?.parentNode || null;
    const isEdCtl = (n) => !!(n && n.nodeType === 1 && (ED_CTL_RE.test(n.tagName) || gA(n, 'role') === 'button' || gA(n, 'contenteditable') === 'false'));
    const isEdRoot = (e) => !!(e && e.nodeType === 1 && (e.tagName === 'TEXTAREA' || e.tagName === 'INPUT' || e.isContentEditable === true || gA(e, 'contenteditable') === 'true' || gA(e, 'data-lexical-editor') === 'true'));
    const hasEdCtl = (ls) => {
      if (!ls?.length) return false;
      for (let i = 0, len = M.min(ls.length, 6); i < len; i++) if (isEdCtl(ls[i]) || (ls[i]?.nodeType === 1 && hA(ls[i], 'data-testid'))) return true;
      return false;
    };
    const hitEdCache = (el, p0, c) => !!(c && c.p === p0 && c.r && c.r.isConnected !== false && isEdRoot(c.r) && (c.r === el || p0 === c.r || (p0 && upEl(p0) === c.r && !isEdCtl(p0))));
    function findEdRoot(t, memo) {
      const el = t?.nodeType === 1 ? t : t?.nodeType === 3 ? upEl(t) : null;
      if (!el || el.nodeType !== 1) return null;
      if (memo?.has(el)) return memo.get(el);
      const c = edCache.get(el), p0 = upEl(el);
      if (hitEdCache(el, p0, c) && !isEdCtl(el)) { memo?.set(el, c.r); return c.r; }
      let r = null;
      const tr = [];
      for (let cur = el, n = 0; cur && cur.nodeType === 1 && n < 10; cur = upEl(cur), n++) {
        if (isEdCtl(cur)) { r = null; break; }
        if (isEdRoot(cur)) { r = cur; break; }
        const tg = cur.tagName;
        if (tg === 'BODY' || tg === 'HTML') break;
        const cp = upEl(cur), hc = edCache.get(cur);
        if (hitEdCache(cur, cp, hc)) { r = hc.r; break; }
        tr.push(cur);
      }
      if (r) {
        edCache.set(el, { p: p0, r });
        for (let i = 0; i < tr.length; i++) edCache.set(tr[i], { p: upEl(tr[i]), r });
      } else if (c) edCache.delete(el);
      memo?.set(el, r);
      return r;
    }
    const isEdTarget = (t, memo) => !!findEdRoot(t, memo);
    const isEdMutSkip = (m, memo) => !!(m && m.type === 'childList' && isEdTarget(m.target, memo) && !hasEdCtl(m.addedNodes) && !hasEdCtl(m.removedNodes));
    function dedupeReplayRecs(muts) {
      if (!isA(muts) || muts.length <= 1) return muts;
      const out = [], seenAttr = new Map();
      for (let i = 0; i < muts.length; i++) {
        const m = muts[i];
        if (!m) continue;
        if (m.type === 'attributes' && m.target && m.attributeName) {
          let s = seenAttr.get(m.target);
          if (!s) seenAttr.set(m.target, s = new Set());
          if (s.has(m.attributeName)) continue;
          s.add(m.attributeName);
        }
        out.push(m);
      }
      return out;
    }
    function dispatchMo(muts, isRa, fromReplay = false) {
      if (!muts?.length || !subs.size) return;
      if (fromReplay) muts = dedupeReplayRecs(muts);
      let hm = 0, nCd = null, wCd = null, cdMemo = null, noEd = null, noEdNCd = null, noEdWCd = null, edMemo = null;
      for (const m of muts) { const t = m?.type; hm |= t === 'childList' ? 1 : t === 'attributes' ? 2 : t === 'characterData' ? 4 : 0; }
      const hi = isStr() || scBusy, caps = gCaps(), now = nowMs();
      const fCd = (k) => muts.filter((m) => m && (m.type !== 'characterData' || (k && !isCdSkip(m, cdMemo || (cdMemo = new Map())))));
      const fEd = (arr) => arr.filter((m) => m && !isEdMutSkip(m, edMemo || (edMemo = new Map())));
      for (const s of subs.values()) {
        if ((isRa !== undefined && s.ra !== isRa) || (hm && !(hm & s.wM))) continue;
        let src = !(hm & 4) ? muts : s.wD ? (wCd || (wCd = fCd(1))) : (nCd || (nCd = fCd(0)));
        if (s.iE && (hm & 1) && src.length) {
          src = !(hm & 4) ? (noEd || (noEd = fEd(src))) : s.wD ? (noEdWCd || (noEdWCd = fEd(src))) : (noEdNCd || (noEdNCd = fEd(src)));
        }
        if (!src.length) continue;
        let hit = null;
        if (s.pa || (!s.f && !s.rO && (!(hm & 1) || s.wC) && (!(hm & 2) || (s.wA && !s.aS)))) hit = src;
        else for (const m of src) if (matchRec(s, m)) (hit || (hit = [])).push(m);
        if (!hit?.length) continue;
        if (s.p === 'low' && (hi || s.th > 0)) {
          const wMs = hi ? M.max(s.th, caps.lowPriorityThrottleMs || 180) : s.th;
          pA(s.q, hit);
          const el = now - s.at;
          if (!fromReplay && el >= wMs && !s.tm && !s.rf) flushSub(s);
          else if (!s.tm && !s.rf) {
            if (fromReplay && el >= wMs) {
              const raf = gFn('requestAnimationFrame');
              if (raf) s.rf = raf(() => { s.rf = 0; flushSub(s); });
              else s.tm = setTimeout(() => flushSub(s), 16);
            } else s.tm = setTimeout(() => flushSub(s), M.max(16, wMs - el));
          }
        } else if (s.q.length) { pA(s.q, hit); flushSub(s); }
        else { s.at = now; T(() => s.h(hit)); }
      }
    }
    const takeAll = (disp, max = 3) => {
      let out = [];
      for (let i = 0; i < max; i++) {
        const m = slots[i].m, r = isF(m?.takeRecords) ? T(() => m.takeRecords()) : null;
        if (r?.length) { if (disp) dispatchMo(r, i > 0); out = out.length ? out.concat(r) : r; }
      }
      return out;
    };
    // 仅丢弃 rootMo (slots[0])，保留根属性通道
    const dropSl = (sl) => { if (sl.m) { T(() => sl.m.disconnect()); sl.m = null; } sl.t = null; sl.k = ''; };
    function syncSl(sl, tg, opts, MO) {
      if (!opts || !tg) return dropSl(sl);
      const k = JSON.stringify(opts);
      if (sl.m && sl.t === tg && sl.k === k) return;
      if (sl.m) T(() => sl.m.disconnect());
      sl.m = new MO(sl.cb); sl.t = tg; sl.k = k;
      T(() => sl.m.observe(tg, opts));
    }
    function reconcileMo() {
      if (!subs.size) { for (const sl of slots) dropSl(sl); return; }
      const d = getDoc(), w = getWin(null, d), tg = getHtml(d) || d?.body || null, MO = gFn('MutationObserver', w);
      if (!tg || !MO) return;
      let t0 = 0;
      for (const s of subs.values()) if (!s.ra) t0 = t0 === 0 ? (s.t || null) : t0 === s.t ? t0 : null;
      const rt0 = t0 || tg;
      [rt0, tg, d?.body && d.body !== tg ? d.body : null].forEach((t, i) => syncSl(slots[i], t, calcMoOpts(i > 0, i > 1, i ? null : rt0), MO));
    }
    function sub(a1, a2, a3) {
      const _pa = parseA(a1, a2, a3, 1), h = _pa[1], o = _pa[2];
      let id = _pa[0];
      if (!isF(h)) return noop;
      id = id || o.id || 'sub-' + ++subSeq;
      if (o.doc) bDoc = o.doc;
      if (o.win) bWin = o.win;
      const pv = subs.get(id);
      if (pv) clrSubSched(pv);
      const mo = isO(o.observeOptions) ? o.observeOptions : { childList: true, subtree: true, attributes: !!o.attributes, attributeFilter: o.attributeFilter };
      const wC = mo.childList !== false, wD = !!mo.characterData, wA = !!mo.attributes, wM = wC | (wA * 2) | (wD * 4);
      const aS = wA && isA(mo.attributeFilter) && mo.attributeFilter.length ? new Set(mo.attributeFilter) : null;
      const bd = getDoc()?.body, rO = mo.subtree === false, ra = rO && !wC && !wD && wA;
      const t = o.target || (!ra && o.observeBody && bd ? bd : null), wB = !!(o.observeBody || (t && t === bd)), f = isF(o.filter) ? o.filter : null;
      const p = o.priority === 'high' || o.priority === 'low' ? o.priority : 'normal';
      const iE = o.ignoreEditor !== undefined ? !!o.ignoreEditor : o.includeEditorChildList !== undefined ? !o.includeEditorChildList : p !== 'high';
      const en = { id, h, p, f, th: isN(o.throttleMs) && o.throttleMs > 0 ? o.throttleMs : 0, o: mo, wC, wD, wA, wM, aS, rO, ra, wB, t, iE, pa: !f && !rO && !iE && wC && wD && wA && !aS, q: [], tm: 0, rf: 0, at: 0 };
      subs.set(id, en);
      att(); reconcileMo();
      return () => { const c = subs.get(id); if (c !== en) return; clrSubSched(c); c.q.length = 0; subs.delete(id); reconcileMo(); };
    }

    function flushBatch() {
      if (bFlush) return;
      bSched = false; bRaf = bTmr = 0;
      bFlush = true;
      try {
        for (const q of [mQ, wQ]) { const ls = [...q.values()]; q.clear(); for (const f of ls) T(f); }
      } finally { bFlush = false; if (mQ.size || wQ.size) schedBatch(); }
    }
    function schedBatch() {
      // Writes enqueued by a read join this frame; only leftover work needs a new one.
      if (bSched || bFlush) return;
      bSched = true;
      const raf = gFn('requestAnimationFrame');
      if (raf) bRaf = raf(flushBatch); else bTmr = setTimeout(flushBatch, 0);
    }
    const enq = (q, pf, k, fn) => { const cb = isF(k) ? k : fn; if (!isF(cb)) return; q.set(isF(k) || !k ? pf + ++bSeq : k, cb); schedBatch(); };

    function postMc(cb) {
      const MC = gFn('MessageChannel');
      return !!(MC && T(() => {
        if (!mc) { mc = new MC(); mc.port1.onmessage = () => mcQ.shift()?.(); }
        mcQ.push(cb); mc.port2.postMessage(null); return true;
      }));
    }
    function ySlice() {
      const sc = getSch();
      if (isF(sc?.yield)) { const p = T(() => sc.yield()); if (p) return p; }
      return new Promise((r) => { if (!postMc(r)) setTimeout(r, 0); });
    }

    function clrFb(r) {
      r.t = clrT(r.t);
      if (r.i) { T(() => gFn('cancelIdleCallback')?.(r.i)); r.i = 0; }
      r.g++;
    }
    const finT = (r) => { if (tasks.get(r.k) === r) tasks.delete(r.k); r.d = true; };
    const isAb = (r) => !!(r.x || r.d || r.c?.signal?.aborted);
    function runFb(r) {
      if (isAb(r)) { finT(r); r.rs(undefined); return; }
      finT(r);
      try { r.rs(r.f()); } catch (e) { r.rj(e); }
    }
    function armFb(r, ms) {
      clrFb(r);
      if (r.x || r.d) return;
      const run = () => runFb(r), setT = (fn, d) => { r.t = setTimeout(() => { r.t = 0; fn(); }, d); r.t?.unref?.(); };
      if (ms > 0) { setT(() => armFb(r, 0), ms); return; }
      const g = r.g;
      if (r.p === 'user-blocking') { if (!postMc(() => { if (r.g === g) run(); })) setT(run, 0); }
      else if (r.p === 'background') {
        const ric = gFn('requestIdleCallback');
        if (ric && T(() => { r.i = ric(() => { r.i = 0; run(); }, { timeout: 250 }); return true; })) return;
        setT(run, 16);
      } else setT(run, 0);
    }
    function cTask(k) {
      const r = tasks.get(k);
      if (!r) return false;
      r.x = true; finT(r); clrFb(r);
      T(() => r.c?.abort?.()); T(() => r.rs?.(undefined));
      return true;
    }
    function cGrp(pf) {
      if (!isS(pf) || !pf) return 0;
      const ks = [];
      for (const k of tasks.keys()) if (k.startsWith(pf)) ks.push(k);
      for (const k of ks) cTask(k);
      return ks.length;
    }
    function repriTask(k, np) {
      const r = tasks.get(k);
      if (!r || r.x || r.d) return false;
      const nm = normPri(np); r.p = nm;
      if (isF(r.c?.setPriority) && T(() => { r.c.setPriority(nm); return true; })) return true;
      if (r.m === 'fb') { armFb(r, 0); return true; }
      return false;
    }
    function schTask(a1, a2, a3) {
      const _pa = parseA(a1, a2, a3, 0), f = _pa[1], o = _pa[2];
      let k = _pa[0];
      if (!isF(f)) return Promise.resolve(undefined);
      k = k || 'task-' + ++tSeq;
      cTask(k);
      const p = normPri(o.priority), dl = isN(o.delay) && o.delay > 0 ? o.delay : 0;
      const w = getWin(), sc = getSch(w);
      const TC = gFn('TaskController', w), AC = gFn('AbortController', w);
      let rs, rj;
      const pr = new Promise((a, b) => { rs = a; rj = b; });
      const r = { k, f, p, x: false, d: false, m: 'fb', c: null, t: 0, i: 0, g: 0, rs, rj };
      tasks.set(k, r);
      const bind = () => { pr.cancel = () => cTask(k); pr.reprioritize = (np) => repriTask(k, np); return pr; };
      if (isF(sc?.postTask)) {
        if (T(() => {
          r.m = 'nt';
          const po = dl > 0 ? { delay: dl } : {};
          r.c = TC ? new TC({ priority: p }) : (po.priority = p, AC ? new AC() : null);
          if (r.c) po.signal = r.c.signal;
          Promise.resolve(sc.postTask(() => (isAb(r) ? (finT(r), undefined) : (finT(r), r.f())), po)).then(
            (v) => { finT(r); rs(v); },
            (e) => { finT(r); if (isAb(r) || e?.name === 'AbortError') rs(undefined); else rj(e); }
          );
          return true;
        })) return bind();
        r.m = 'fb';
      }
      r.c = AC ? new AC() : { signal: { aborted: false }, abort() { this.signal.aborted = true; } };
      armFb(r, dl);
      return bind();
    }
    async function runChk(items, fn, o) {
      const ls = items ? (isA(items) ? items : [...items]) : [];
      let processed = 0, slices = 0;
      const mk = (aborted) => ({ processed, slices, aborted });
      if (!ls.length || !isF(fn)) return mk(false);
      const cfg = isO(o) ? o : {}, bud = isN(cfg.budgetMs) && cfg.budgetMs > 0 ? cfg.budgetMs : gCaps().chunkBudgetMs || 3.5;
      const sig = cfg.signal || null, ep = chkEp;
      let st = nowMs(); slices = 1;
      for (let i = 0; i < ls.length; i++) {
        if (ep !== chkEp || sig?.aborted) return mk(true);
        fn(ls[i], i); processed++;
        if (i + 1 < ls.length && nowMs() - st >= bud) {
          await ySlice();
          if (ep !== chkEp || sig?.aborted) return mk(true);
          slices++; st = nowMs();
        }
      }
      return mk(false);
    }

    function ensureRo() {
      if (szRo) return szRo;
      const RO = gFn('ResizeObserver');
      return RO ? (szRo = T(() => new RO((es) => {
        for (const en of es || []) {
          const el = en?.target, sz = el ? rdBox(en) : null;
          if (!sz) continue;
          szCache.set(el, sz);
          const st = szCbs.get(el);
          if (st) for (const cb of st) T(() => cb(sz, en));
        }
      })) || null) : null;
    }
    const dropSzEl = (el) => {
      szCbs.delete(el);
      if (szRo) { T(() => szRo.unobserve(el)); if (!szCbs.size) { T(() => szRo.disconnect()); szRo = null; } }
    };
    const dropVisEl = (el, r) => {
      vMap.delete(el);
      if (r.u) T(r.u);
      if (r.pl) {
        T(() => r.pl.io.unobserve(el));
        r.pl.els.delete(el);
        if (!r.pl.els.size) { T(() => r.pl.io.disconnect()); r.pl.map.delete(r.pl.k); }
      }
      ioSkEls.delete(el);
    };
    function pruneOffUnsubs(lazy = false) {
      if (!szCbs.size && !vMap.size) return 0;
      const now = nowMs();
      if (lazy && szCbs.size + vMap.size < 32 && now - lastPruneAt < 1000) return 0;
      lastPruneAt = now;
      let removed = 0;
      for (const el of [...szCbs.keys()]) if (el?.isConnected === false) { dropSzEl(el); removed++; }
      for (const [el, r] of [...vMap.entries()]) if (el?.isConnected === false) { dropVisEl(el, r); removed++; }
      return removed;
    }

    function obsSz(el, cb) {
      if (!el || !isF(cb)) return noop;
      pruneOffUnsubs(true);
      let st = szCbs.get(el); const nw = !st;
      if (!st) { st = new Set(); szCbs.set(el, st); }
      st.add(cb);
      if (nw) T(() => ensureRo()?.observe(el));
      return () => {
        const c = szCbs.get(el);
        if (!c) return;
        c.delete(cb);
        if (!c.size) dropSzEl(el);
      };
    }

    function emitVis(el, vis, source, detail) {
      const r = vMap.get(el);
      if (!r?.cbs.size) return;
      const v = !!vis, info = { visible: v, skipped: !v, isIntersecting: v, source, detail };
      for (const cb of r.cbs) T(() => cb(info));
    }
    const handleVis = (ev, bm) => {
      if (ev && ev === lastVEv) return;
      lastVEv = ev || null;
      const t = ev?.target;
      if (!t || (t.nodeType !== undefined && t.nodeType !== 1)) return;
      const v = bm || !ev.skipped;
      if (v) { skEls.delete(t); if (bm) ioSkEls.delete(t); } else skEls.add(t);
      emitVis(t, v, bm ? BM_EV : 'content-visibility', ev);
    };
    const onCv = (ev) => handleVis(ev, 0), onBm = (ev) => handleVis(ev, 1);
    function toggleDv(on, dO) {
      if (on === dvOn) return;
      const d = on ? getDoc(dO) : dvTgt || getDoc();
      if (evPair(d, on, CV_EV, onCv, BM_EV, onBm, PASSIVE_CAP)) { dvOn = on; dvTgt = on ? d : null; }
      else if (!on) { dvOn = false; dvTgt = null; }
    }
    function findScrollRoot(el) {
      for (let c = el?.parentElement, n = 0; c && c.nodeType === 1 && n < 12; c = c.parentElement, n++) {
        const tg = c.tagName;
        if (tg === 'BODY' || tg === 'HTML') break;
        if (gA(c, 'data-testid') === 'conversation-list-sidebar' || hA(c, 'data-radix-scroll-area-viewport') || hA(c, 'data-ag-autoscroll')) return c;
        const oy = c.style?.overflowY, cls = c.className;
        if (oy === 'auto' || oy === 'scroll' || (isS(cls) && cls && SCROLL_CLS_RE.test(cls))) return c;
      }
      return null;
    }
    function ensureIo(rm, ioRoot) {
      const k = isS(rm) && rm ? rm : '250px 0px';
      let map = ioPools;
      if (ioRoot && !(map = scopedIoPools.get(ioRoot))) scopedIoPools.set(ioRoot, map = new Map());
      let pl = map.get(k);
      if (pl) return pl;
      const IO = gFn('IntersectionObserver');
      return IO ? (T(() => {
        const io = new IO((es) => {
          for (const en of es || []) {
            const t = en?.target;
            if (!t) continue;
            if (!ioRoot) { if (en.isIntersecting) ioSkEls.delete(t); else ioSkEls.add(t); }
            emitVis(t, !!en.isIntersecting && !skEls.has(t), 'io', en);
          }
        }, ioRoot ? { root: ioRoot, rootMargin: k } : { rootMargin: k });
        map.set(k, pl = { io, els: new Set(), k, map }); return pl;
      }) || null) : null;
    }
    function obsVis(el, cb, o) {
      if (!el || !isF(cb)) return noop;
      pruneOffUnsubs(true);
      const cfg = isO(o) ? o : {};
      toggleDv(true, cfg.doc);
      let r = vMap.get(el);
      if (!r) {
        let u = null;
        const eW = (fn) => (e) => fn(e?.target ? e : { target: el, skipped: !!e?.skipped }), eCv = eW(onCv), eBm = eW(onBm);
        if (evPair(el, true, CV_EV, eCv, BM_EV, eBm, PASSIVE_OPT)) u = () => evPair(el, false, CV_EV, eCv, BM_EV, eBm, PASSIVE_OPT);
        let pl = null;
        if (cfg.io !== false) {
          const ioRoot = cfg.root !== undefined ? cfg.root : findScrollRoot(el);
          pl = ensureIo(cfg.rootMargin, ioRoot);
          if (pl && !T(() => { pl.io.observe(el); pl.els.add(el); return true; })) pl = null;
        }
        r = { cbs: new Set(), u, pl }; vMap.set(el, r);
      }
      r.cbs.add(cb);
      return () => {
        const c = vMap.get(el);
        if (!c) return;
        c.cbs.delete(cb);
        if (!c.cbs.size) dropVisEl(el, c);
      };
    }
    function obsVpVis(el, cb, o) {
      if (!el || !isF(cb)) return noop;
      const c = isO(o) ? o : {};
      let pv = null;
      return obsVis(el, (i) => { const v = !!i?.visible; if (v !== pv) cb(pv = v, i); }, { doc: c.doc, io: true, rootMargin: (isS(c.rootMargin) && c.rootMargin) || '0px' });
    }
    function isSk(el) {
      if (!el) return false;
      if (ioSkEls.has(el) || skEls.has(el)) return true;
      for (let c = el.parentElement, n = 0; c && n < 12; c = c.parentElement, n++) if (skEls.has(c)) return true;
      return false;
    }

    function applyPm(mode, dO, wO) {
      const nm = normPm(mode), d = getDoc(dO), w = getWin(wO, d), h = getHtml(d);
      const pv = curPerf || gA(h, PERF_MODE_ATTR) || '';
      curPerf = nm;
      if (h) { setA(h, PERF_MODE_ATTR, nm); T(() => { if (h.dataset && h.dataset.agCsPerfMode !== nm) h.dataset.agCsPerfMode = nm; }); }
      if (pv && pv !== nm && isF(w?.dispatchEvent)) T(() => {
        const CE = gFn('CustomEvent', w), detail = { mode: nm, caps: PERF_CAPS_TABLE[nm] };
        w.dispatchEvent(CE ? new CE(PERF_CHANGE_EVENT, { detail }) : { type: PERF_CHANGE_EVENT, detail });
      });
      return nm;
    }
    function gCaps(mO, dO) {
      if (isS(mO) && mO) return PERF_CAPS_TABLE[normPm(mO)];
      const h = getHtml(dO), raw = (h && T(() => h.dataset?.agCsPerfMode || gA(h, PERF_MODE_ATTR))) || '';
      return PERF_CAPS_TABLE[normPm(raw || curPerf || 'balanced')];
    }
    function gDprCap(baseCap, envOrDoc) {
      const isD = isO(envOrDoc) && !!envOrDoc.documentElement, env = isD ? undefined : envOrDoc;
      const caps = gCaps(null, isD ? envOrDoc : null), b = isFin(+baseCap) && +baseCap > 0 ? +baseCap : caps.maxDpr || 1.5;
      if (caps.mode === 'performance') return M.min(b, 1);
      const hw = readHw(env);
      if (!isLowHw(hw)) return b;
      return M.min(b, hw.sw || posLe(hw.mem, 2) ? 1 : 1.25);
    }
    function resAutoPm(cfg, wO) {
      if (!isO(cfg)) return null;
      const tag = cfg.__pmAuto ?? (cfg.perfModeAuto === true ? 1 : cfg.perfModeExplicit === true ? 0 : cfg.__uiSlice?.pmAuto);
      delete cfg.__pmAuto; delete cfg.perfModeAuto; delete cfg.perfModeExplicit;
      if (!tag) return cfg.performanceMode;
      const w = getWin(wO), forceAuto = tag === 2;
      const savedMode = forceAuto ? '' : (T(() => {
        const s = (w?.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null))?.getItem?.('ag-prism:config');
        const v = s ? trimL(JSON.parse(s)?.performanceMode) : '';
        return PM_RE.test(v) ? v : '';
      }) || '');
      return (cfg.performanceMode = resEffPm(cfg.performanceMode, { explicit: false, forceAuto, savedMode, env: w?.navigator ? { navigator: w.navigator } : undefined }));
    }

    function dispose(dO, wO) {
      chkEp++;
      for (const k of [...tasks.keys()]) cTask(k);
      for (const s of subs.values()) { clrSubSched(s); s.q.length = 0; }
      for (const sl of slots) dropSl(sl);
      if (szRo) { T(() => szRo.disconnect()); szRo = null; }
      for (const r of vMap.values()) { if (r.u) T(r.u); if (r.pl) { T(() => r.pl.io.disconnect()); r.pl.els.clear(); } }
      for (const x of [subs, szCbs, vMap, ioPools, mQ, wQ]) x.clear();
      szCache = new WeakMap(); edCache = new WeakMap(); scopedIoPools = new WeakMap();
      skEls = new WeakSet(); ioSkEls = new WeakSet(); lastVEv = null;
      cancelBRaf(wO);
      bTmr = clrT(bTmr); clrSc(); clrMb(); dragTmr = clrT(dragTmr); trUntil = 0; dragOn = false;
      bSched = scBusy = stBusy = false; lastPruneAt = 0; curPerf = '';
      toggleLs(false); toggleDv(false);
      while (mcQ.length) T(mcQ.shift());
      if (mc) { T(() => { mc.port1.onmessage = null; mc.port1.close?.(); mc.port2.close?.(); }); mc = null; }
      const h = getHtml(dO);
      if (h) { for (const a of [BUSY_ATTR, PERF_MODE_ATTR]) setA(h, a, null); T(() => { if (h.dataset) delete h.dataset.agCsPerfMode; }); }
    }

    return {
      BUSY_ATTR, PERF_MODE_ATTR, STREAM_ATTR, MOTION_OFF_SCOPED_CSS, PERF_CAPS_TABLE,
      attach: att, subscribe: sub, isEditorChildListTarget: (t) => isEdTarget(t), drainMutations: () => takeAll(1), discardMutations: () => takeAll(0, 1), replayRecords: (r) => isA(r) && dispatchMo(r, false, true),
      measure: (k, f) => enq(mQ, '__m_', k, f), mutate: (k, f) => enq(wQ, '__w_', k, f), flushNow: () => { cancelBRaf(); bTmr = clrT(bTmr); flushBatch(); },
      scheduleTask: schTask, cancelTask: cTask, cancelGroup: cGrp, reprioritizeTask: repriTask, yieldSlice: ySlice, runChunked: runChk,
      observeSize: obsSz, getSize: (el) => (el ? szCache.get(el) || null : null), readBoxSize: rdBox, observeVisibility: obsVis, observeViewportVisibility: obsVpVis, isSkipped: isSk, pruneOffUnsubs,
      setStreaming: (a) => { stBusy = !!a; }, bumpBusy: bumpB, bumpScrollBusy: bumpSc, isBusy: isBsy, isPerfBusy: isBsy, isStreaming: isStr,
      beginRouteTransition: beginRt, isRouteTransitioning: isRt, setDragResizing: setDrag, isDragResizing: isDrag, isTransitionGuarded: isGuard,
      detectLowEndHardware: isLowEnd, resolveEffectivePerformanceMode: resEffPm, resolveAutoBootPerfMode: resAutoPm, getAdaptiveDprCap: gDprCap,
      normalizePerformanceMode: normPm, applyPerformanceMode: applyPm, getPerfCaps: gCaps,
      getDebugState: () => ({
        subscriberCount: subs.size, observing: slots.some((sl) => !!sl.m), listenersAttached: lsOn,
        scrollBusy: scBusy, streamBusy: stBusy, busy: isBsy(), perfMode: gCaps().mode,
        pendingMeasures: mQ.size, pendingMutates: wQ.size, pendingTasks: tasks.size,
        sizeObservedCount: szCbs.size, visibilityObservedCount: vMap.size,
      }),
      dispose, destroy: dispose, createInstance: createDomBus,
    };
  }
  return createDomBus(null, null);
});
