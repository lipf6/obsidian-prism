// Obsidian Prism — FastDOM Smooth Typing Caret Engine
// Separates measure & mutate phases with zero forced layout reflow.

(function (G) {
  'use strict';
  if (!G) return;

  const BLOCK_RE = /^(P|DIV|BLOCKQUOTE|UL|OL|LI|PRE|H[1-6]|HR)$/i;
  const ZWSP_RE = /^[\u200b\ufeff]*$/;
  const A_CARET = 'data-ag-cs-smooth-caret';
  const A_HOST = 'data-ag-cs-caret-host';
  const A_VIS = 'data-ag-cs-caret-visible';
  const A_TYP = 'data-ag-cs-caret-typing';
  const S_CARET = '.ag-cs-smooth-caret';
  const LAY_SEL = '[data-testid="sidebar-split"]>div:first-child,[data-testid="aux-pane-split"],.agy-sheet';
  const M = Math;
  const isFn = (v) => typeof v === 'function';
  const isNum = (v) => typeof v === 'number';
  const isEl = (n) => n?.nodeType === 1;
  const isTxt = (n) => n?.nodeType === 3;
  const isBr = (n) => n?.nodeName === 'BR';
  const pNow = () => (typeof performance < 'u' && isFn(performance.now) ? performance.now() : Date.now());
  const getDoc = () => (typeof document < 'u' ? document : null);
  const getWin = (d) => (typeof window < 'u' ? window : d?.defaultView || null);
  const busOf = (d) => { const w = getWin(d); return G.__agDomBus || G.__agPrismDomBus || w?.__agDomBus || w?.__agPrismDomBus || null; };
  const T = (f) => { try { return f(); } catch {} };
  const CAP = { capture: true, passive: true };
  const rAF = (cb) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(cb) : 0);
  const rectOf = (n) => (n && isFn(n.getBoundingClientRect) ? n.getBoundingClientRect() : null);
  const rectsOf = (n) => (n && isFn(n.getClientRects) ? n.getClientRects() : null);
  const rmAttr = (el, k) => { if (el?.hasAttribute?.(k)) el.removeAttribute(k); };
  const isBlockEl = (n) => !!(isEl(n) && BLOCK_RE.test(n.nodeName || n.tagName || ''));
  const isDecoEl = (n) => !!(isEl(n) && !isBr(n) && (n.getAttribute?.('contenteditable') === 'false' || n.hasAttribute?.('data-lexical-decorator')));
  const txtOf = (n) => n.data ?? n.nodeValue ?? '';
  const isBlankTxt = (n) => ZWSP_RE.test(txtOf(n));
  const noEdTxt = (ed) => !(ed.textContent && !ZWSP_RE.test(ed.textContent));
  const cnLen = (n, d = -1) => n?.childNodes?.length ?? d;
  const newWM = () => new WeakMap();
  const prevSib = (n) => {
    if (!n) return null;
    if (n.previousSibling !== undefined) return n.previousSibling;
    const kids = n.parentNode?.childNodes;
    if (!kids) return null;
    for (let i = kids.length; --i > 0;) if (kids[i] === n) return kids[i - 1];
    return null;
  };

  function snapDevicePx(value, dpr = 1) {
    const v = +value || 0, n = +dpr, d = n > 0 && isFinite(n) ? M.min(4, n) : 1;
    return +(M.round(v * d) / d).toFixed(3);
  }

  function createSmoothCaretController({ isDestroyed: dead, isEnabled: enab, setAttrIfChanged: sA, runGuardedMut: gM }) {
    let tm = null, raf = 0, blinkAt = 0, bPend = false, pTyp = false, pRef = false, pScr = false;
    let mE = 1, sE = 1, rE = 1, eL = [], scanAt = 0, lastPruneAt = 0, lastAe = null, boxRo = null, winB = null;
    const mC = newWM(), pS = newWM(), cN = newWM(), sC = newWM(), sO = new Map(), oS = new Set(), lO = new Map(), loS = new Set();
    let eC = newWM(), rC = newWM();
    const isDead = () => dead() || !enab();
    const collectLay = (d, eds, skip) => {
      const out = new Set();
      const add = (c) => { if (c && c.isConnected !== false && !sO.has(c) && !oS.has(c) && !skip?.has(c)) out.add(c); };
      for (const c of T(() => d?.querySelectorAll?.(LAY_SEL)) || []) add(c);
      for (const e of eds || []) {
        if (!e) continue;
        add(T(() => e.closest?.('[data-tiling-pane]')));
        add(T(() => e.closest?.('[data-testid="conversation-view"]')));
        add(e.parentElement);
      }
      return out;
    };
    const pruneGeoObs = (liveSet = null, liveLay = null) => {
      lastPruneAt = Date.now();
      for (const [el, off] of [...sO]) if (el?.isConnected === false || (liveSet && !liveSet.has(el))) { T(off); sO.delete(el); }
      for (const el of [...oS]) if (el?.isConnected === false || (liveSet && !liveSet.has(el))) { if (boxRo) T(() => boxRo.unobserve?.(el)); oS.delete(el); }
      for (const [el, off] of [...lO]) if (el?.isConnected === false || (liveLay && !liveLay.has(el))) { T(off); lO.delete(el); }
      for (const el of [...loS]) if (el?.isConnected === false || (liveLay && !liveLay.has(el))) { if (boxRo) T(() => boxRo.unobserve?.(el)); loS.delete(el); }
    };
    const cAF = () => { if (raf && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(raf); raf = 0; } };
    const invEl = (el, en) => {
      if (!el) return;
      const g = rC.get(el), cr = en?.borderBoxSize ? (Array.isArray(en.borderBoxSize) ? en.borderBoxSize[0] : en.borderBoxSize) : en?.contentRect;
      const ew = cr?.inlineSize ?? cr?.width, eh = cr?.blockSize ?? cr?.height;
      if (g?.r && isNum(ew) && isNum(eh) && M.abs(ew - g.r.width) < 0.5 && M.abs(eh - g.r.height) < 0.5) return;
      const p = el.parentElement, hit = rC.delete(el) | (p ? rC.delete(p) : 0);
      if (hit && !isDead() && eL.some((e) => e === el || e.parentElement === el)) { rE += 1; queue(false); }
    };
    const onLay = () => { if (!isDead()) { invalidateLayout(); queue(false); } };
    const onSc = (ev) => {
      if (isDead()) return;
      const t = ev?.target, d = getDoc(), w = getWin(d);
      if (!t || t === d || t === d?.documentElement || t === d?.body || t === w || eL.some((e) => t === e || t === e.parentElement || t.contains?.(e))) rE += 1;
    };
    const onRz = () => { if (!isDead()) rE += 1; };
    const onGeomDirty = () => { if (!isDead()) { invalidateLayout(); queue(false, false, false, true); } };
    const bindW = (d, on) => {
      const w = on ? (!winB && getWin(d)) : winB;
      if (!w) return;
      const m = on ? 'addEventListener' : 'removeEventListener';
      if (on) { if (w[m]) T(() => { w[m]('scroll', onSc, CAP); w[m]('resize', onRz, CAP); w[m]('ag-prism-composer-geom-dirty', onGeomDirty); winB = w; }); }
      else { winB = null; T(() => { w[m]?.('scroll', onSc, CAP); w[m]?.('resize', onRz, CAP); w[m]?.('ag-prism-composer-geom-dirty', onGeomDirty); }); }
    };
    const obsGeo = (el, d, isEd) => {
      if (!el) return;
      if (sO.size || oS.size || lO.size || loS.size) pruneGeoObs();
      bindW(d, 1);
      const bus = busOf(d);
      if (bus?.observeSize) { if (!sO.has(el)) T(() => sO.set(el, bus.observeSize(el, (en) => invEl(el, en)))); }
      else if (isFn(G.ResizeObserver)) {
        if (!boxRo) boxRo = new G.ResizeObserver((es) => {
          if (isDead()) return;
          if (!Array.isArray(es) || !es.length) return onLay();
          let layHit = false;
          for (const en of es) { if (loS.has(en?.target)) layHit = true; else invEl(en?.target, en); }
          if (layHit) onLay();
        });
        if (!oS.has(el)) T(() => { boxRo.observe(el); oS.add(el); });
      }
      if (isEd) {
        for (const c of collectLay(d, [el])) {
          if (bus?.observeSize) { if (!lO.has(c)) T(() => lO.set(c, bus.observeSize(c, onLay))); }
          else if (boxRo && !loS.has(c)) T(() => { boxRo.observe(c); loS.add(c); });
        }
      }
    };
    const readGeo = (el, d, ref, sc, cc, isEd, now) => {
      obsGeo(el, d, isEd);
      let g = !ref ? rC.get(el) : null;
      if (g && g.ep === rE && g.sc === sc && g.cc === cc && now - g.at >= 0 && now - g.at < 250) { g.hit = 1; return g; }
      const r = rectOf(el);
      if (!r && !isEd) return null;
      g = isEd ? { r, cw: el.clientWidth || 0, ch: el.clientHeight || 0, sh: el.scrollHeight || 0, ep: rE, sc, cc, at: now, hit: 0 }
        : { r, cw: el.clientWidth || 0, cl: el.clientLeft || 0, ct: el.clientTop || 0, ep: rE, sc, cc, at: now, hit: 0 };
      if (r && r.width > 0 && r.height > 0) rC.set(el, g);
      return g;
    };

    const qEmp = (ed, fn) => {
      const ch = ed.children, cns = ed.childNodes;
      if (!ch && !cns) return noEdTxt(ed);
      if (ch?.length > 1 || cns?.length > 1 || (isTxt(fn) && !isBlankTxt(fn))) return false;
      let cur = ch?.[0] || ed.firstChild || cns?.[0] || null;
      for (let d = 0; d < 3; d++) {
        if (!cur || isBr(cur)) return true;
        if (isTxt(cur)) return isBlankTxt(cur);
        if (isDecoEl(cur)) return false;
        const k = cur.childNodes;
        if (!k?.length) return d < 2;
        if (k.length > 1) return false;
        cur = k[0];
      }
      return false;
    };

    const hasC = (ed) => {
      if (!ed.childNodes) return !noEdTxt(ed);
      const st = [ed];
      for (let seen = 0; st.length && seen < 64;) {
        const list = st.pop().childNodes;
        for (let i = list ? list.length : 0; i--;) {
          const ch = list[i];
          if (!ch) continue;
          if (++seen >= 64) return true;
          if (isTxt(ch)) { if (!isBlankTxt(ch)) return true; }
          else if (isEl(ch)) {
            if (isDecoEl(ch)) return true;
            if (ch.childNodes?.length) st.push(ch);
          }
        }
      }
      return false;
    };

    function teardown() {
      if (tm) { clearTimeout(tm); tm = null; }
      cAF(); bPend = false; blinkAt = scanAt = lastPruneAt = 0; lastAe = null; pTyp = pRef = pScr = false; eL = []; rE += 1; rC = newWM();
      bindW(null, 0);
      for (const off of sO.values()) T(off);
      sO.clear();
      for (const off of lO.values()) T(off);
      lO.clear();
      if (boxRo) { T(() => boxRo.disconnect()); boxRo = null; }
      oS.clear();
      loS.clear();
      const doc = getDoc();
      if (!doc) return;
      doc.querySelectorAll(S_CARET).forEach((n) => n.remove());
      for (const a of [A_CARET, A_HOST]) doc.querySelectorAll(`[${a}]`).forEach((n) => n.removeAttribute(a));
    }

    function bumpMetricsEpoch() { mE += 1; rE += 1; scanAt = 0; eC = newWM(); }
    function invalidateSelection() { sE += 1; }
    function invalidateLayout() { rC = newWM(); rE += 1; sE += 1; }

    function getMetrics(ed, force) {
      let rec = mC.get(ed);
      if (rec && !force && rec[3] === mE) return rec;
      const cs = isFn(getComputedStyle) ? getComputedStyle(ed) : null;
      const pf = (k, d) => parseFloat(cs?.[k]) || d;
      const fs = pf('fontSize', 14), gh = M.max(16, M.min(24, M.round(fs * 1.28)));
      const dh = M.max(16, M.min(28, pf('lineHeight', fs * 1.5)));
      rec = [pf('paddingLeft', 8), gh, pf('paddingTop', 8) + M.max(0, M.round((dh - gh) / 2)), mE, pf('paddingRight', 0)];
      mC.set(ed, rec);
      return rec;
    }

    function mBox(doc, ed, ref, hasSel, range, isCol, hR, hCW, hCL, eG) {
      const edR = eG ? eG.r : rectOf(ed), [padL, gh, emptyTop, , padR] = getMetrics(ed, ref), NO_BOX = { collapsed: false };
      const edCW = eG ? eG.cw : (ed.clientWidth || 0), edCH = eG ? eG.ch : (ed.clientHeight || 0), edSH = eG ? eG.sh : (ed.scrollHeight || 0);
      const l0 = edR?.left ?? 0, rEd = edR ? l0 + (edCW || edR.width || edR.right - l0 || 0) : 0;
      const h0 = hR?.left ?? l0, hL = h0 + (hCL || 0), hW = hCW || hR?.width || (hR ? hR.right - h0 : 0);
      const rH = (hR || hCW > 0) && hW > 4 ? (hCW ? hL + hCW : h0 + hW) : 0;
      const r0 = rEd > 0 && rH > 0 ? M.min(rEd, rH) : rEd || rH, lB = hR && hW > 4 ? M.max(l0, hL) : l0;
      const mkB = (left, top, height) => {
        if (edSH > edCH + 2 && edR.height > 0 && (top < edR.top - 4 || top + height > edR.bottom + 6)) return NO_BOX;
        if (r0 > lB + 4) left = M.max(lB, M.min(left, r0 - padR - 2));
        return { collapsed: true, left, top, height };
      };
      const mkR = (r, l) => mkB(l ?? r.left, r.top, r.height);
      const saveP = (r) => { if (r && r.height > 0 && r.height < 36 && edR.height > 0) eC.set(ed, [r.left - edR.left, r.top - edR.top, r.height, mE]); };
      const okR = (r, rt) => !!(r && r.height > 0 && ((rt ? r.right : r.left) > 0 || r.top > 0));
      const rRect = (rg) => { const rs = rectsOf(rg); return rs?.length ? rs[rs.length - 1] : rectOf(rg); };
      const elR = (el) => {
        const ok = (r) => r && r.height > 0 && r.right > 0 && (isNum(r.width) ? r.width > 0 : !isNum(r.left) || r.right > r.left);
        const rs = rectsOf(el);
        if (rs) for (let i = rs.length; i--;) if (ok(rs[i])) return rs[i];
        const b = rectOf(el);
        return ok(b) ? b : null;
      };
      const boxA = (pr) => { const h = M.min(gh, pr.height || gh); return mkB(pr.right, pr.top + M.max(0, (pr.height - h) / 2), h); };
      const inR = (el, blk) => {
        if (!isEl(el) || isBr(el) || (!blk && !isDecoEl(el) && isBlockEl(el))) return null;
        const pr = elR(el);
        return pr ? boxA(pr) : null;
      };
      let pR = null;
      const findP = (start, inc) => {
        pR = null;
        if (!inc && (!start || start === ed || isBlockEl(start))) return null;
        for (let cur = start, chk = inc, s = 0; cur && cur !== ed && s < 24; s++) {
          if (chk) {
            chk = 0;
            if (isTxt(cur)) { if (!isBlankTxt(cur)) return cur; }
            else if (isEl(cur)) {
              const d = isDecoEl(cur);
              if (isBr(cur) || (!d && isBlockEl(cur))) return null;
              if ((pR = elR(cur))) return cur;
              if (d) return null;
            }
          }
          const pv = prevSib(cur);
          if (pv) { cur = pv; chk = 1; continue; }
          const p = cur.parentNode;
          if (!p || p === ed || isBlockEl(p)) return null;
          cur = p;
        }
        return null;
      };
      const prevEnd = (start, inc) => {
        const n = findP(start, inc);
        if (!n) return null;
        if (isEl(n)) return boxA(pR);
        if (isTxt(n) && isFn(doc.createRange)) {
          const str = txtOf(n);
          let end = str.length;
          while (end && ZWSP_RE.test(str[end - 1])) end--;
          if (!end) return null;
          return T(() => {
            const tr = doc.createRange();
            const tryAt = (st, rt) => { tr.setStart(n, st); tr.setEnd(n, end); const r = rRect(tr); return okR(r, rt) ? mkR(r, rt ? r.right : r.left) : null; };
            return tryAt(end) || tryAt(end - 1, 1);
          }) || null;
        }
        return null;
      };

      if (hasSel) {
        if (!isCol) return NO_BOX;
        if (range && ed.contains?.(range.startContainer)) {
          const sc = range.startContainer, so = range.startOffset, scE = isEl(sc), scn = scE ? sc.childNodes : null;
          const chip = (scE ? sc : sc?.parentElement || sc?.parentNode)?.closest?.('[contenteditable="false"],[data-lexical-decorator]');
          const pvE = !chip && scn && so > 0 ? scn[so - 1] : null;
          let box = chip && chip !== ed && ed.contains(chip) ? inR(chip, 1) : pvE ? inR(pvE) : null;
          const r0 = rRect(range);
          if (box && pvE && isBlockEl(pvE) && okR(r0) && r0.top >= box.top + box.height - 2) box = null;
          if (box) return box;
          if (okR(r0)) {
            if (!so || (isTxt(sc) && isBlankTxt(sc)) || (scE && so > 0)) {
              const pv = scE && so > 0 ? findP(scn[so - 1], 1) : findP(sc);
              if (isEl(pv) && pR && M.abs(r0.top - pR.top) < M.max(gh, pR.height) && r0.left < pR.right - 2) return mkR(r0, pR.right + 1);
            }
            return mkR(r0);
          }
          const brBox = (n, sgl) => {
            const r = isBr(n) ? rectOf(n) : null;
            if (!okR(r)) return null;
            if ((!sgl || scn?.length <= 1) && qEmp(ed, sc)) saveP(r);
            return mkR(r);
          };
          if ((box = brBox(sc) || (scE && brBox(scn?.[so], 1)))) return box;
          const cp = scE && so > 0 ? scn?.[so - 1] : null, br = isBr(cp) ? rectOf(cp) : null;
          if (okR(br)) {
            const mg = cp.hasAttribute?.('data-lexical-managed-linebreak') || scn?.length === 1;
            const sr = rectOf(sc), left = sr?.left > 0 ? sr.left : br.left, top = mg ? br.top : br.bottom;
            if (mg && scn?.length <= 1 && qEmp(ed, sc)) saveP({ left, top, height: br.height });
            return mkB(left, top, br.height);
          }
          if ((box = cp ? prevEnd(cp, 1) : (scE && !so) || (isTxt(sc) && isBlankTxt(sc)) ? prevEnd(sc) : null)) return box;
          if (scE && sc !== ed && !so) {
            const sr = rectOf(sc);
            if (sr && (sr.left > 0 || sr.top > 0)) return mkB(sr.left, sr.top, M.min(gh, sr.height || gh));
          }
        }
      }

      if (hasC(ed)) return NO_BOX;
      const c = eC.get(ed);
      return c && c[3] === mE ? mkB(edR.left + c[0], edR.top + c[1], c[2]) : mkB(edR.left + padL, edR.top + emptyTop, gh);
    }

    function resEd(doc, ae, ref) {
      const now = Date.now();
      if ((sO.size || oS.size || lO.size || loS.size) && now - lastPruneAt > 500) pruneGeoObs();
      if (!ref && eL.length && now - scanAt < 1200 && eL.every((e) => e && e.isConnected !== false) && (!(ae?.isContentEditable || ae?.getAttribute?.('contenteditable') === 'true') || eL.includes(ae))) return eL;
      eL = [...doc.querySelectorAll('[data-testid="agent-input-box"] [contenteditable="true"]')];
      scanAt = now;
      if (sO.size || oS.size || lO.size || loS.size) {
        const live = new Set();
        for (const e of eL) { live.add(e); if (e.parentElement) live.add(e.parentElement); }
        pruneGeoObs(live, collectLay(doc, eL, live));
      }
      return eL;
    }

    function measureSnapshot(ref, chkS = true) {
      const doc = getDoc();
      if (isDead() || !doc) return null;
      const ae = doc.activeElement;
      if (ae !== lastAe) { lastAe = ae; if (sO.size || oS.size || lO.size || loS.size) pruneGeoObs(); }
      const eds = resEd(doc, ae, ref);
      if (!eds.length) return null;
      const sel = isFn(doc.getSelection) ? doc.getSelection() : null, list = [];
      for (const ed of eds) {
        const host = ed.parentElement;
        if (!host) continue;
        const foc = ae === ed || !!(ae && ed.contains?.(ae));
        if (!foc) {
          sC.delete(ed);
          const cc = cN.get(host);
          const vis = cc && cc.isConnected !== false ? cc.getAttribute?.(A_VIS) === '1' : !!host.querySelector?.(`${S_CARET}[${A_VIS}="1"]`);
          if (!host.hasAttribute?.(A_HOST) || ed.hasAttribute?.(A_CARET) || vis) list.push([ed, host]);
          continue;
        }
        let scO = false;
        const rc = sel?.rangeCount || 0, r0 = rc && isFn(sel.getRangeAt) ? sel.getRangeAt(0) : null;
        const col = r0?.collapsed ?? (rc ? !!sel.isCollapsed : true);
        const fn = r0?.endContainer ?? (rc ? sel.focusNode : null);
        const fo = isNum(r0?.endOffset) ? r0.endOffset : rc ? sel.focusOffset : -1;
        const cc = ed.children?.length ?? cnLen(ed, 0);
        const fp = fn && fn !== ed ? fn.parentNode : null, gp = fp && fp !== ed ? fp.parentNode : null;
        const lLen = typeof fn?.nodeValue === 'string' ? fn.nodeValue.length : cnLen(fn, cc);
        const pn = fn && fn !== ed ? (isEl(fn) && fo > 0 ? fn.childNodes?.[fo - 1] || null : prevSib(fn) || (fp && !isBlockEl(fp) ? prevSib(fp) : null)) : null;
        const pk = pn && pn !== ed && !isTxt(pn) ? cnLen(pn, 0) : 0;
        const pSig = !pn || pn === ed ? -1 : isTxt(pn) ? txtOf(pn).length : `${pk}:${!isBlockEl(pn) && (isDecoEl(pn) || pk <= 8) && typeof pn.textContent === 'string' ? pn.textContent.length : 0}`;
        const fpL = cnLen(fp), gpL = cnLen(gp);
        const mkSig = () => [mE, sE, rE, rc, col ? 1 : 0, fo, cc, lLen, fpL, gpL, pSig].join(':');
        let sig = mkSig();
        const pv = sC.get(ed);
        const same = !ref && !!pv && (ed.hasAttribute?.(A_CARET) || pv[4]) && pv[0] === sig && pv[1] === fn && pv[2] === pn;
        if (same && !chkS) continue;
        const hsl = host.scrollLeft || 0, hst = host.scrollTop || 0, scK = `${ed.scrollLeft || 0},${ed.scrollTop || 0},${hsl},${hst}`;
        if (same) { if (pv[3] === scK) continue; scO = true; }
        const cK = `${cc}:${fpL}:${gpL}`, now = pNow();
        let hG = rc > 0 && !col ? null : readGeo(host, doc, ref, scK, cK, 0, now);
        let eG = rc > 0 && !col ? null : readGeo(ed, doc, ref, scK, cK, 1, now);
        let hR = hG ? hG.r : null, hCL = hG ? hG.cl : 0;
        let ms = mBox(doc, ed, ref, rc > 0, r0, col, hR, hG ? hG.cw : 0, hCL, eG);
        if (!ref && (hG?.hit || eG?.hit)) {
          const er = eG?.r, mc = ms?.collapsed;
          const oob = mc && er && (ms.left < er.left - 4 || ms.left > er.right + 4 || ms.top < er.top - 4 || ms.top > er.bottom + 6);
          const jmp = mc && pv && isNum(pv[5]) && (M.abs(ms.left - pv[5]) > 48 || M.abs(ms.top - pv[6]) > 36);
          if ((rc > 0 && col && !mc) || oob || jmp) {
            rE += 1; sig = mkSig();
            hG = readGeo(host, doc, true, scK, cK, 0, now);
            eG = readGeo(ed, doc, true, scK, cK, 1, now);
            hR = hG ? hG.r : null; hCL = hG ? hG.cl : 0;
            ms = mBox(doc, ed, ref, rc > 0, r0, col, hR, hG ? hG.cw : 0, hCL, eG);
          }
        }
        const eHR = ms?.collapsed ? hR : null;
        sC.set(ed, [sig, fn, pn, scK, !(ms?.collapsed && eHR), ms?.collapsed ? ms.left : NaN, ms?.collapsed ? ms.top : NaN]);
        list.push([ed, host, foc, ms, eHR, hCL, hG ? hG.ct : 0, hsl, hst, qEmp(ed, fn), scO]);
      }
      return list;
    }

    function applyMutations(sn, isT) {
      if (isDead()) { teardown(); return; }
      const doc = getDoc();
      if (!sn?.length || !doc) return;
      gM(() => {
        const dpr = (typeof window < 'u' && +window.devicePixelRatio) || 1;
        for (const [ed, host, foc, ms, hR, cl, ct, sl, st, emp, scO] of sn) {
          sA(host, A_HOST, '1');
          let ctN = cN.get(host);
          if (!ctN || ctN.parentElement !== host) ctN = host.querySelector(S_CARET);
          if (!ctN) {
            ctN = doc.createElement('div');
            ctN.className = S_CARET.slice(1);
            ctN.setAttribute('aria-hidden', 'true');
            ctN.setAttribute('data-ag-no-i18n', '');
            host.appendChild(ctN);
          }
          cN.set(host, ctN);
          if (!foc || !ms?.collapsed || !hR) { rmAttr(ctN, A_VIS); rmAttr(ed, A_CARET); continue; }
          const x = snapDevicePx(ms.left - hR.left - cl + sl, dpr);
          const y = snapDevicePx(ms.top - hR.top - ct + st, dpr);
          const h = M.max(15, snapDevicePx(ms.height || 18, dpr));
          const pv = pS.get(ctN), cs = ctN.style, tr = `translate3d(${x}px, ${y}px, 0)`, hs = `${h}px`;
          const mv = !pv || pv[0] !== x || pv[1] !== y;
          if (ctN.getAttribute(A_VIS) !== '1' || (pv && !pv[3] && emp) || scO) {
            cs.transition = 'none'; cs.transform = tr; cs.height = hs;
            if (!rAF(() => { if (ctN.isConnected) cs.transition = ''; })) cs.transition = '';
          } else {
            if (mv) cs.transform = tr;
            if (!pv || pv[2] !== h) cs.height = hs;
          }
          pS.set(ctN, [x, y, h, emp]);
          sA(ctN, A_VIS, '1');
          sA(ed, A_CARET, '1');
          const now = Date.now(), dur = isT ? 420 : pv && mv && now - blinkAt >= 60 ? 220 : 0;
          if (dur) {
            blinkAt = now;
            sA(ctN, A_TYP, '1');
            if (tm) clearTimeout(tm);
            tm = setTimeout(() => { tm = null; if (ctN.isConnected) ctN.removeAttribute(A_TYP); }, dur);
          }
        }
      });
    }

    function sync(isT, ref, chkS = true) {
      if (isDead()) { teardown(); return; }
      bPend = false; cAF();
      applyMutations(measureSnapshot(ref, chkS), isT);
    }

    function queue(isT, imm, ref, isS) {
      if (isDead()) return;
      pTyp ||= !!isT; pRef ||= !!ref; pScr ||= !!isS;
      if (isS) rE += 1;
      const drain = () => { const a = [pTyp, pRef, pScr]; pTyp = pRef = pScr = false; return a; };
      if (imm) { bPend = false; cAF(); sync(...drain()); return; }
      const bus = busOf(getDoc());
      if (bus?.measure && bus?.mutate) {
        cAF();
        if (bPend) return;
        bPend = true;
        bus.measure('smooth-caret', () => {
          if (!bPend) return;
          bPend = false;
          if (isDead()) { teardown(); return; }
          const _dr = drain(), t = _dr[0], r = _dr[1], s = _dr[2], snap = measureSnapshot(r, s);
          if (snap?.length) bus.mutate('smooth-caret', () => applyMutations(snap, t));
        });
        return;
      }
      if (!raf) raf = rAF(() => { raf = 0; sync(...drain()); });
    }

    return { teardown, bumpMetricsEpoch, invalidateSelection, invalidateLayout, measureSnapshot, applyMutations, sync, queue };
  }

  function createTypingShedBridge(deps = {}) {
    let lastMascotTypeAt = 0, mascotTypeTm = 0, pendMascotTail = '', lastSnowImeCommitAt = 0, disposed = false;
    const snowEdHas = new WeakMap();
    const isDestroyed = () => !!(disposed || deps.isDestroyed?.());
    const motionReduced = () => !!deps.motionReduced?.();
    const ceSel = deps.ceSel || '[contenteditable="true"]';
    const shellSel = deps.shellSel || '#antigravity\\.agentSidePanelInputBox,.surface-composer-card';

    const readTypeTail = (ev, ed) => {
      if (typeof ev?.data === 'string' && ev.data) return ev.data.slice(-4);
      const d = getDoc();
      const s = d?.getSelection?.(), r = s?.rangeCount ? s.getRangeAt?.(0) : null, n = r ? r.endContainer : s?.focusNode;
      if (n?.nodeType === 3 && (!ed || ed.contains?.(n) !== false)) {
        const o = r ? r.endOffset : s?.focusOffset || 0;
        return txtOf(n).slice(M.max(0, o - 4), o);
      }
      for (let c = ed, i = 0; c && i < 8; i++) {
        if (c.nodeType === 3) return txtOf(c).slice(-4);
        c = c.lastChild || c.childNodes?.[c.childNodes.length - 1];
      }
      return '';
    };

    const estimateSnowCaretRatio = (ed, fallbackCount) => {
      const sh = ed ? ed.closest?.(shellSel) || null : null;
      const scEl = sh && sh.querySelector?.(S_CARET);
      const tf = scEl?.style?.transform;
      if (typeof tf === 'string') {
        const m = /translate3d\(\s*([-\d.]+)px/.exec(tf) || /translateX\(\s*([-\d.]+)px/.exec(tf);
        const sw = sh?.clientWidth || ed?.clientWidth || 0;
        if (m && sw >= 80) {
          const r = Number(m[1]) / sw;
          if (Number.isFinite(r)) return M.max(0.06, M.min(0.94, r));
        }
      }
      let off = -1;
      const sel = getDoc()?.getSelection?.();
      const fnNode = sel?.focusNode;
      if (fnNode && (!ed || ed.contains?.(fnNode) !== false) && Number.isFinite(sel?.focusOffset)) off = sel.focusOffset;
      const basis = off >= 0 ? off : M.max(0, Number(fallbackCount) || 0);
      return M.max(0.06, M.min(0.94, 0.08 + ((basis % 44) / 44) * 0.8));
    };

    function queue(ev, tgt) {
      const ed = tgt?.closest?.(ceSel) || tgt, fc = ed?.firstChild;
      if (ed) {
        const prevCnt = snowEdHas.get(ed) || 0;
        const isEmptyEd = !fc || (!fc.nextSibling && !String(fc.data ?? fc.nodeValue ?? '').trim());
        const inpType = String(ev?.inputType || '');
        const isComposingStep = ev?.type === 'compositionupdate' || (ev?.type === 'input' && (ev?.isComposing === true || inpType === 'insertCompositionText'));
        const isImeCommit = ev?.type === 'compositionend' && typeof ev?.data === 'string' && !!ev.data.trim();
        const hasCharData = !isComposingStep && typeof ev?.data === 'string' && ev.data.length > 0;
        const isEditDelta = !isComposingStep && (isImeCommit || hasCharData || /^(?:delete|insert|history)/i.test(inpType));
        if (prevCnt >= 2 && isEmptyEd && !isComposingStep) {
          snowEdHas.set(ed, 0);
          !motionReduced() && T(() => deps.getSnowEnhancer?.()?.triggerShed?.(ed, { mode: 'burst' }));
        } else if (isEditDelta) {
          const nowT = pNow();
          const isDupAfterIme = ev?.type === 'input' && nowT - lastSnowImeCommitAt < 40;
          if (isImeCommit) lastSnowImeCommitAt = nowT;
          const nextCnt = hasCharData ? prevCnt + ev.data.length : /^delete/i.test(inpType) ? M.max(0, prevCnt - 1) : prevCnt + 1;
          snowEdHas.set(ed, nextCnt);
          if (!isDupAfterIme && !motionReduced()) {
            const caretRatio = estimateSnowCaretRatio(ed, nextCnt);
            T(() => {
              const sn = deps.getSnowEnhancer?.();
              if (isFn(sn?.triggerTypingShed)) sn.triggerTypingShed(ed, { caretRatio });
              else sn?.triggerShed?.(ed, { mode: 'type', caretRatio });
            });
          }
        }
      }
      const onUserType = isFn(deps.onUserType) ? deps.onUserType : deps.getOnUserType?.();
      if (!isFn(onUserType)) return;
      const t = readTypeTail(ev, ed), now = pNow();
      if (!t) return;
      const fire = (v) => { lastMascotTypeAt = pNow(); T(() => (isFn(deps.onUserType) ? deps.onUserType : deps.getOnUserType?.())?.(v)); };
      if (/[?!\uFF1F\uFF01]/.test(t) || now - lastMascotTypeAt >= 60) {
        if (mascotTypeTm) { clearTimeout(mascotTypeTm); mascotTypeTm = 0; }
        pendMascotTail = '';
        fire(t);
      } else {
        pendMascotTail = t;
        if (!mascotTypeTm) {
          mascotTypeTm = setTimeout(() => {
            mascotTypeTm = 0;
            const p = pendMascotTail;
            pendMascotTail = '';
            if (p && !isDestroyed()) fire(p);
          }, M.max(16, 60 - (now - lastMascotTypeAt)));
        }
      }
    }

    function dispose() {
      disposed = true;
      if (mascotTypeTm) { clearTimeout(mascotTypeTm); mascotTypeTm = 0; }
      pendMascotTail = '';
    }

    return { queue, estimateSnowCaretRatio, dispose };
  }

  const api = { createSmoothCaretController, createTypingShedBridge, snapDevicePx };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismSmoothCaret = api;
})(typeof globalThis < 'u' ? globalThis : window);
