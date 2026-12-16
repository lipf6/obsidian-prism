// Channel 6 Inline Diff Client (vendor/inline-diff/inline-diff-client.js)
// Non-Git universal ls.getCodeActionDiff + Daemon checkPath privacy hard-gate + 34px monochrome topbar + hunk clustering.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const INLINE_DIFF_STYLE_ID = 'ag-prism-inline-diff-css';
  const MAX_PENDING = 32, TIMEOUT_MS = 5500, CACHE_MAX = 32, CACHE_TTL = 15000, NEG_TTL = 8000, MAX_BYTES = 196608, MAX_LINE_CHARS = 240, MAX_CLIENT_LINES = 1200;
  const DET_ERR_RE = /^(?:not_found|blocked|outside_git_repo|invalid_uri|not_a_file|binary)/i;
  const SENSITIVE_PATH_RE = /(?:^|[\\/])(?:\.env(?:\.[^\\/]*)?|id_(?:rsa|ed25519|dsa|ecdsa)(?:\.pub)?|credentials(?:\.json)?|secrets?(?:\.(?:json|ya?ml|toml|env))?|\.npmrc|\.netrc|\.pypirc|state\.vscdb(?:-wal|-shm)?)(?:$|[\\/])|\.(?:pem|key|p12|pfx|jks|keystore)$|(?:^|[\\/])\.(?:ssh|aws|kube|gnupg)(?:[\\/]|$)|[\\/]conversations[\\/][^\\/]+\.db(?:-wal|-shm)?$/i;

  const INLINE_DIFF_CSS = G.__agPrismInlineDiffCss || (typeof module === 'object' && typeof require === 'function' ? require('./inline-diff-styles.js').INLINE_DIFF_CSS : '');
  const i18nMod = G.__agPrismInlineDiffI18n || (typeof module === 'object' && typeof require === 'function' ? require('./inline-diff-i18n.js') : null);
  if (!G.__agPrismInlineDiffSyntax && typeof module === 'object' && typeof require === 'function') { try { require('./inline-diff-syntax.js'); } catch {} }
  const _createDiffParser = G.__agPrismInlineDiffRenderer || (typeof module === 'object' && typeof require === 'function' ? require('./inline-diff-renderer.js') : null);

  const NO_TR_ATTRS = [
    ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', ''],
    ['data-agi18n-ignore', 'true'],
  ];
  const S_CNT = '[data-testid="diff-line-count"]', S_CHG = '[data-testid="changed-files-card"]', P = 'ag-cs-inline-diff-', _C = '.' + P;
  const ga = (e, k) => e?.getAttribute?.(k), sa = (e, k, v) => e?.setAttribute?.(k, String(v)), ra = (e, k) => e?.removeAttribute?.(k);
  const qs = (e, s) => e?.querySelector?.(s) || null, qa = (e, s) => e?.querySelectorAll?.(s) || [], cl = (e, s) => e?.closest?.(s) || null;
  const isStr = (v) => typeof v === 'string', isFn = (v) => typeof v === 'function', isObj = (v) => Boolean(v && typeof v === 'object');
  const stopEv = (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); };
  const tagU = (e) => String(e?.tagName || '').toUpperCase(), isEl = (n) => Boolean(n && (n.nodeType === 1 || (n.nodeType === undefined && isStr(n.tagName))));
  const trunc = (s) => { const v = String(s ?? ''); return v.length > MAX_LINE_CHARS ? v.slice(0, MAX_LINE_CHARS - 1) + '…' : v; };

  function markNoTrOwned(el) {
    if (isFn(el?.setAttribute)) {
      for (let i = 0; i < NO_TR_ATTRS.length; i++) sa(el, NO_TR_ATTRS[i][0], NO_TR_ATTRS[i][1]);
      sa(el, 'data-ag-owned', '1');
    }
    return el;
  }

  function isClientSensitivePath(raw) {
    if (!isStr(raw)) return false;
    let s = raw.trim();
    if (!s) return false;
    try { s = decodeURIComponent(s); } catch {}
    s = s.replace(/^file:\/\//i, '');
    if (/^\/[A-Za-z]:/.test(s)) s = s.slice(1);
    if (/^\\\\/.test(s) || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(s)) return true;
    return SENSITIVE_PATH_RE.test(s);
  }

  const _dp = _createDiffParser(isStr, isFn, isObj, ga, trunc, MAX_BYTES, MAX_CLIENT_LINES);
  const [parseUnifiedDiffLines, buildPairDiffLines, extractInlineDiffPayload, adaptDiffResponse, computeStatsAndNewFile, buildPrecisionTopBar, renderDiffBody] = _dp;

  function createInlineDiffClient(options = {}) {
    const doc = options.doc || options.document || (typeof document !== 'undefined' ? document : null);
    const win = options.win || options.window || (typeof window !== 'undefined' ? window : G);
    let cfg = isObj(options.config) ? { ...options.config } : {};
    const extGetCfg = isFn(options.getConfig) ? options.getConfig : null;
    const getCfg = () => { const e = extGetCfg ? extGetCfg() : null; return isObj(e) ? { ...cfg, ...e } : cfg; };
    const baseGetLang = isFn(options.getLang) ? options.getLang : null, baseT = isFn(options.t) ? options.t : null;
    const baseMut = isFn(options.runGuardedMut) ? options.runGuardedMut : null, baseSetA = isFn(options.setAttrIfChanged) ? options.setAttrIfChanged : null;
    let hookGetLang = baseGetLang, hookT = baseT, hookMut = baseMut, hookSetA = baseSetA;

    const getLang = () => {
      if (isFn(hookGetLang)) { try { const v = String(hookGetLang() || '').trim(); if (v && v !== 'auto') return i18nMod ? i18nMod.normalizeLang(v, win) : v; } catch {} }
      return i18nMod ? i18nMod.resolveLang(doc, win, cfg) : 'en';
    };
    const tr = (key, vars, fb) => {
      if (i18nMod) { const s = i18nMod.t(getLang(), key, vars); if (s && s !== key) return s; }
      return fb || key;
    };
    const mut = (fn) => (isFn(hookMut) ? hookMut(fn) : fn());
    const setA = (el, n, v) => (isFn(hookSetA) ? hookSetA(el, n, v) : (el && ga(el, n) !== v && sa(el, n, v)));
    const extDead = isFn(options.isDestroyed) ? options.isDestroyed : () => false;
    let dead = false;
    const isDead = () => dead || extDead();

    const pending = new Map(), cache = new Map(), inflight = new Map(), animTimers = new Set(), focusRafs = new Set(), openBoxes = new Set();
    let hoverTmr = 0, syncTmr = 0, reqSeq = 1, allowNative = false, styleEl = null, selfApi = null, basketUnsub = null, basketAcquired = false;
    const stats = { inlineDiffToggleCount: 0 };
    const mk = (t, c, x, ...ks) => { const e = doc.createElement(t); if (c) e.className = c; if (x != null) e.textContent = String(x); for (const k of ks) if (k) e.appendChild(k); return e; };
    const byId = (id) => (isFn(doc?.getElementById) ? doc.getElementById(id) : null);

    function refreshAllBoxAnnotations() {
      for (const box of [...openBoxes]) {
        if (!box || box.isConnected === false) { openBoxes.delete(box); continue; }
        if (isFn(box._agRefreshAnn)) box._agRefreshAnn();
      }
    }

    function getBasket() {
      const b = win?.__agPrismAnnotationBasket || G.__agPrismAnnotationBasket || null;
      if (b && !basketAcquired && isFn(b.acquire)) {
        try { b.acquire('inline-diff'); basketAcquired = true; } catch {}
        if (!basketUnsub && isFn(b.subscribe)) try { basketUnsub = b.subscribe(() => { if (!isDead()) refreshAllBoxAnnotations(); }); } catch {}
      }
      return b;
    }

    function ensureStyle() {
      if (isDead() || !isFn(doc?.createElement)) return null;
      if (styleEl && styleEl.isConnected !== false && (!isFn(doc.getElementById) || doc.getElementById(INLINE_DIFF_STYLE_ID) === styleEl)) return styleEl;
      const ex = byId(INLINE_DIFF_STYLE_ID);
      if (ex) { if (ex.textContent !== INLINE_DIFF_CSS) mut(() => { ex.textContent = INLINE_DIFF_CSS; }); markNoTrOwned(ex); return (styleEl = ex); }
      const tgt = doc.head || doc.documentElement || doc.body;
      if (!isFn(tgt?.appendChild)) return null;
      let cr = null;
      mut(() => { cr = doc.createElement('style'); cr.id = INLINE_DIFF_STYLE_ID; markNoTrOwned(cr); cr.textContent = INLINE_DIFF_CSS; tgt.appendChild(cr); });
      return (styleEl = cr);
    }

    function onResolve(id, resp) {
      const e = pending.get(id);
      if (!e) return;
      pending.delete(id);
      if (e.timer) clearTimeout(e.timer);
      try { e.resolve(resp || null); } catch {}
    }
    if (win) try { win.__agPrismInlineDiffResolve = onResolve; } catch {}

    function sendRpcRaw(reqObj) {
      if (isDead() || !isFn(win?.__agPrismInlineDiffCall)) return Promise.resolve(null);
      try { win.__agPrismInlineDiffResolve = onResolve; } catch {}
      while (pending.size >= MAX_PENDING) {
        const ok = pending.keys().next().value, o = pending.get(ok);
        pending.delete(ok); if (o?.timer) clearTimeout(o.timer);
        try { o?.resolve?.({ ok: false, error: 'evicted' }); } catch {}
      }
      const reqId = reqSeq++;
      const payload = { id: reqId, reqId, ...reqObj };
      return new Promise((resolve) => {
        const timer = setTimeout(() => { if (pending.delete(reqId)) resolve({ ok: false, error: 'timeout' }); }, TIMEOUT_MS);
        pending.set(reqId, { resolve, timer });
        try { win.__agPrismInlineDiffCall(JSON.stringify(payload)); }
        catch { const r = pending.get(reqId); if (r) { pending.delete(reqId); clearTimeout(r.timer); } resolve({ ok: false, error: 'rpc-error' }); }
      });
    }

    function requestCheckPath(uri, workspaceRoot) {
      if (!uri) return Promise.resolve({ ok: true, allowed: false, sensitive: false, code: 'invalid_uri' });
      const payload = { action: 'checkPath', path: uri, uri };
      if (workspaceRoot) payload.workspaceRoot = workspaceRoot;
      return sendRpcRaw(payload);
    }

    function requestDaemon(uri, hints, expand = false) {
      if (isDead() || !uri || !isFn(win?.__agPrismInlineDiffCall)) return null;
      const isCr = Boolean(hints?.isCreated), expFlag = Boolean(expand);
      const key = `${uri}|${Number(hints?.additions) || 0}:${Number(hints?.deletions) || 0}|${isCr ? 1 : 0}|${expFlag ? 1 : 0}`;
      const hit = cache.get(key);
      if (hit) { if (Date.now() - hit.at <= (hit.ttl || CACHE_TTL)) return { reqId: reqSeq++, cached: hit.resp, promise: Promise.resolve(hit.resp) }; cache.delete(key); }
      const ex = inflight.get(key);
      if (ex) return { reqId: reqSeq++, promise: ex };
      const ch = hints && (hints.additions > 0 || hints.deletions > 0 || isCr)
        ? { additions: Math.max(0, Math.trunc(Number(hints.additions) || 0)), deletions: Math.max(0, Math.trunc(Number(hints.deletions) || 0)), ...(isCr ? { isCreated: true } : {}) }
        : undefined;
      const reqObj = { action: 'readInlineDiff', uri };
      if (ch) reqObj.hints = ch;
      if (expFlag) reqObj.expand = true;
      const rid = reqSeq;
      const promise = sendRpcRaw(reqObj).then((resp) => {
        inflight.delete(key);
        if (isObj(resp)) {
          const neg = (!resp.ok && DET_ERR_RE.test(String(resp.error || resp.reason || ''))) || (resp.ok && resp.mode === 'binary');
          if (resp.ok || neg) {
            while (cache.size >= CACHE_MAX) { const ok = cache.keys().next().value; if (ok === undefined) break; cache.delete(ok); }
            cache.set(key, { at: Date.now(), ttl: neg ? NEG_TTL : CACHE_TTL, resp });
          }
        }
        return resp;
      });
      if (inflight.size < 16) inflight.set(key, promise);
      return { reqId: rid, promise };
    }

    async function resolveViaLsWithPrivacyGate(payload) {
      const bridge = win?.__agPrismHostLsBridge;
      if (!bridge || !isFn(bridge.callLs) || payload.stepIndex === null || payload.stepIndex === undefined || !payload.cascadeId) return null;
      if (isFn(bridge.getLs) && !bridge.getLs(false)) return null;
      if (payload.uri && isClientSensitivePath(payload.uri)) return { ok: false, error: 'blocked_sensitive' };
      if (payload.uri && isFn(win?.__agPrismInlineDiffCall)) {
        const wsRoot = payload.workspaceRoot || (isFn(bridge.readWorkspaceRoot) ? bridge.readWorkspaceRoot() : '') || '';
        const chk = await requestCheckPath(payload.uri, wsRoot);
        if (!chk?.ok || chk.sensitive === true || chk.allowed !== true) {
          return { ok: false, error: chk?.sensitive || chk?.code === 'blocked_sensitive' ? 'blocked_sensitive' : (chk?.code || 'blocked') };
        }
      }
      try {
        const raw = await bridge.callLs('getCodeActionDiff', { cascadeId: payload.cascadeId, stepIndex: payload.stepIndex });
        const adapted = adaptDiffResponse(raw, 0);
        if (adapted && adapted.lines.length > 0) {
          return { ok: true, mode: adapted.isNewFile ? 'new-file' : 'ls-step-diff', lines: adapted.lines, additions: adapted.additions, deletions: adapted.deletions, isNewFile: adapted.isNewFile, totalLines: adapted.totalLines, truncated: false, fileName: adapted.fileName || payload.fileName };
        }
      } catch {}
      return null;
    }

    function findHostRow(badgeEl) {
      if (!badgeEl) return null;
      const exp = cl(badgeEl, '[data-ag-tool-row="1"]');
      if (exp) return exp;
      let cur = badgeEl, spanHost = null;
      const cands = [];
      for (let i = 0; i < 16 && cur?.parentElement; i++, cur = cur.parentElement) {
        const p = cur.parentElement;
        if (p === doc?.documentElement || cur === doc?.body || cur === doc?.documentElement) break;
        const tid = ga(cur, 'data-testid') || '';
        if (tid === 'conversation-view' || tid === 'autoscroll-viewport' || qa(cur, S_CNT).length > 1 || (cur.classList?.contains?.('flex-col') && (cur.children?.length || 0) > 1)) break;
        const pt = tagU(p);
        if (pt === 'SPAN' || pt === 'BUTTON' || pt === 'A') continue;
        let disp = '', dir = '';
        try { const cs = win?.getComputedStyle?.(p); if (cs) { disp = String(cs.display || cs.getPropertyValue?.('display') || '').toLowerCase(); dir = String(cs.flexDirection || cs.getPropertyValue?.('flex-direction') || '').toLowerCase(); } } catch {}
        if (!(disp ? (disp === 'flex' && dir === 'column') || disp === 'block' || disp === 'grid' : Boolean(p.classList?.contains?.('flex-col')))) continue;
        if (tagU(cur) === 'SPAN') { if (!spanHost) spanHost = cur; continue; }
        cands.push(cur);
      }
      if (cands.length) {
        let best = cands[cands.length - 1], bw = -1;
        for (let i = 0; i < cands.length; i++) {
          const c = cands[i], w = Math.round(Number(c.getBoundingClientRect?.()?.width) || 0);
          if (w > bw || (w === bw && (Boolean(c.classList?.contains?.('w-full')) || i > 0))) { bw = w; best = c; }
        }
        return bw === 0 ? cands.find((c) => c.classList?.contains?.('w-full')) || best : best;
      }
      return spanHost || cl(badgeEl, 'button, [role="button"]') || badgeEl.parentElement || null;
    }

    function scrollFocus(bodyEl, an) {
      if (!bodyEl || !an || isDead()) return;
      let top = 0;
      if (typeof an.offsetTop === 'number' && an.offsetTop > 0) {
        const bo = typeof bodyEl.offsetTop === 'number' ? bodyEl.offsetTop : 0;
        top = an.offsetParent === bodyEl ? an.offsetTop : Math.max(0, an.offsetTop - bo);
      } else if (isFn(an.getBoundingClientRect) && isFn(bodyEl.getBoundingClientRect)) {
        const ar = an.getBoundingClientRect(), br = bodyEl.getBoundingClientRect();
        if (ar && br && Number.isFinite(ar.top) && Number.isFinite(br.top)) top = Math.max(0, (Number(bodyEl.scrollTop) || 0) + ar.top - br.top);
      }
      const tgt = Math.max(0, Math.round(top - 10));
      if (isFn(bodyEl.scrollTo)) { try { bodyEl.scrollTo({ top: tgt, behavior: shouldAnim() ? 'smooth' : 'auto' }); } catch { bodyEl.scrollTop = tgt; } }
      else bodyEl.scrollTop = tgt;
    }

    function findChipWrap(badgeEl) {
      if (!badgeEl) return null;
      for (let d = 0, cur = badgeEl.parentElement; d < 4 && cur; d++, cur = cur.parentElement) {
        const tag = tagU(cur);
        if (tag === 'BODY' || tag === 'MAIN' || (cur.classList?.contains?.('group') && cur.classList?.contains?.('w-full')) || ga(cur, 'data-ag-tool-row') === '1') break;
        if (Array.from(cur.childNodes || []).some((n) => n?.nodeType === 3 && String(n.nodeValue || '').trim().length > 0)) continue;
        const kids = Array.from(cur.children || []).filter(isEl);
        if (kids.length === 2) {
          const o = kids.find((k) => k !== badgeEl && !k.contains?.(badgeEl)), tx = String(o?.textContent || '').trim();
          const iv = Boolean(o && !o.querySelector?.('[data-testid="entity-pill"], .inline-pill, svg, img') && tx && !/[./\\]/.test(tx) && /^(?:created|edited|updated|deleted|modified|wrote|renamed|added|removed|\u5df2(?:\u521b\u5efa|\u7f16\u8f91|\u66f4\u65b0|\u5220\u9664|\u4fee\u6539|\u5199\u5165|\u91cd\u547d\u540d|\u6dfb\u52a0|\u79fb\u9664|\u5efa\u7acb|\u7de8\u8f2f|\u522a\u9664|\u5beb\u5165)|(?:\u4f5c\u6210|\u7de8\u96c6|\u66f4\u65b0|\u524a\u9664)\u6e08\u307f|(?:\uc0dd\uc131|\ud3b8\uc9d1|\uc5c5\ub370\uc774\ud2b8|\uc0ad\uc81c)\ud568)$/i.test(tx));
          if (o && !iv) return cur;
        }
      }
      return null;
    }

    function syncChips(scope = null) {
      if (isDead() || !doc?.querySelectorAll) return;
      let badges;
      if (scope && scope !== doc) {
        const list = Array.isArray(scope) ? scope : [scope], seen = new Set(); badges = [];
        for (let i = 0; i < list.length; i++) {
          const sc = list[i]; if (!sc || sc.isConnected === false) continue;
          if (ga(sc, 'data-testid') === 'diff-line-count') { if (!seen.has(sc)) { seen.add(sc); badges.push(sc); } }
          else if (isFn(sc.querySelectorAll)) for (const b of qa(sc, S_CNT)) if (!seen.has(b)) { seen.add(b); badges.push(b); }
        }
      } else badges = qa(doc, S_CNT);
      if (!badges.length) return;
      mut(() => {
        for (const b of badges) {
          if (!b || cl(b, S_CHG)) continue;
          const bTxt = String(b.textContent || ''), pc = b._agSyncedChip;
          if (b._agSyncedTxt === bTxt && !ga(b, 'data-tooltip-id') && (!pc || (pc.isConnected !== false && ga(pc, 'data-ag-diff-chip') === '1'))) continue;
          const tip = ga(b, 'data-tooltip-id'); if (tip) { b._agOrigTooltipId = tip; ra(b, 'data-tooltip-id'); }
          for (const sp of b.children || []) {
            if (!isEl(sp)) continue;
            const st = String(sp.textContent || '').trim();
            if (/^\+[1-9]\d*/.test(st)) setA(sp, 'data-ag-diff-stat', 'add');
            else if (/^-[1-9]\d*/.test(st)) setA(sp, 'data-ag-diff-stat', 'del');
            else if (/^[+-]?0$/.test(st)) setA(sp, 'data-ag-diff-stat', 'zero');
          }
          const chip = findChipWrap(b); b._agSyncedTxt = bTxt; b._agSyncedChip = chip || null;
          if (!chip) continue;
          setA(chip, 'data-ag-diff-chip', '1');
          for (let k = 0, anc = chip.parentElement; k < 3 && anc; k++, anc = anc.parentElement) {
            if (anc.classList?.contains?.('w-full')) break;
            const cls = String(anc.className || '');
            if (cls.includes('overflow-hidden') || cls.includes('truncate')) setA(anc, 'data-ag-diff-chip-row', '1');
          }
          for (const ch of chip.children || []) {
            if (!isEl(ch) || ch === b || ch.contains?.(b)) continue;
            setA(ch, 'data-ag-diff-chip-file', '1');
            const ct = ga(ch, 'data-tooltip-id'); if (ct) { ch._agOrigTooltipId = ct; ra(ch, 'data-tooltip-id'); }
          }
        }
      });
    }

    function shouldAnim() {
      if (!win?.requestAnimationFrame || !doc?.getElementById) return false;
      if (!byId(INLINE_DIFF_STYLE_ID) && !byId('ag-prism-css') && !byId('prism-style')) return false;
      if ((getCfg() || {}).motionLevel === 'off' || ga(doc.documentElement, 'data-ag-cs-motion') === 'off') return false;
      if (isFn(win.__agPrismReducedMotion)) return !win.__agPrismReducedMotion(doc, win);
      return ga(doc.documentElement, 'data-ag-cs-ignore-rm') === '1' || !win.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    }

    function clearBoxTimers(b) {
      if (!b) return;
      for (const k of ['_agCloseTimer', '_agSettleTimer']) if (b[k]) { clearTimeout(b[k]); animTimers.delete(b[k]); b[k] = 0; }
      if (b._agFocusRaf) { try { win?.cancelAnimationFrame?.(b._agFocusRaf); } catch {} focusRafs.delete(b._agFocusRaf); b._agFocusRaf = 0; }
      if (b._agOverflowRaf) { try { win?.cancelAnimationFrame?.(b._agOverflowRaf); } catch {} focusRafs.delete(b._agOverflowRaf); b._agOverflowRaf = 0; }
      if (b._agRo) { try { b._agRo.disconnect?.(); } catch {} b._agRo = null; }
      try { b._agDiffBody?._agDragCleanup?.(); } catch {}
      try { b.querySelector?.('.' + P + 'body')?._agDragCleanup?.(); } catch {}
    }

    function toggleInlineDiffPreview(chipOrBadge, opts = null) {
      if (isDead() || !doc || !chipOrBadge) return false;
      const badgeEl = ga(chipOrBadge, 'data-testid') === 'diff-line-count' ? chipOrBadge : qs(chipOrBadge, S_CNT) || chipOrBadge;
      if (!badgeEl) return false;
      const rowEl = findHostRow(badgeEl);
      if (!rowEl?.parentNode) return false;
      const chipEl = cl(badgeEl, '[data-ag-diff-chip="1"]') || findChipWrap(badgeEl);
      const AO = 'data-ag-inline-diff-open', AH = 'data-ag-inline-diff-host', AA = 'data-ag-diff-anim', AS = 'data-ag-diff-state', BC = P + 'box';
      const nextSib = rowEl.nextElementSibling, noAnim = Boolean(opts && opts.noAnim === true), allowAnim = !noAnim && shouldAnim();
      const schedSettle = (b, chk) => { const tid = setTimeout(() => { animTimers.delete(tid); b._agSettleTimer = 0; if (!isDead() && b.isConnected !== false && (!chk || ga(b, AS) === 'open')) mut(() => ra(b, AA)); }, 165); b._agSettleTimer = tid; animTimers.add(tid); };

      if (nextSib?.classList?.contains(BC) && nextSib._agDiffBadge === badgeEl) {
        if ((ga(nextSib, AS) || 'open') === 'closing') {
          if (opts?.closeOnly) return true;
          clearBoxTimers(nextSib);
          mut(() => { if (allowAnim) sa(nextSib, AA, '1'); sa(nextSib, AS, 'open'); sa(badgeEl, AO, '1'); if (chipEl) sa(chipEl, AO, '1'); sa(rowEl, AH, '1'); });
          if (allowAnim) schedSettle(nextSib, false);
          stats.inlineDiffToggleCount++; return true;
        }
        if (opts?.openOnly) return true;
        clearBoxTimers(nextSib); nextSib._agDiffReqId = 0; openBoxes.delete(nextSib);
        if (allowAnim) {
          mut(() => { ra(badgeEl, AO); if (chipEl) ra(chipEl, AO); sa(nextSib, AA, '1'); sa(nextSib, AS, 'closing'); });
          const tid = setTimeout(() => { animTimers.delete(tid); nextSib._agCloseTimer = 0; if (!isDead()) mut(() => { if (nextSib.parentNode) nextSib.remove(); if (!rowEl.nextElementSibling?.classList?.contains(BC)) ra(rowEl, AH); }); }, 130);
          nextSib._agCloseTimer = tid; animTimers.add(tid);
        } else mut(() => { nextSib.remove(); ra(badgeEl, AO); if (chipEl) ra(chipEl, AO); ra(rowEl, AH); });
        stats.inlineDiffToggleCount++; return true;
      }
      if (opts?.closeOnly) return false;

      const payload = extractInlineDiffPayload(badgeEl, rowEl, win);
      const canLs = Boolean(payload.cascadeId && payload.stepIndex !== null && payload.stepIndex !== undefined && isFn(win?.__agPrismHostLsBridge?.callLs));
      const canRpc = Boolean(payload.uri && isFn(win?.__agPrismInlineDiffCall));
      if (!payload.lines.length && !canLs && !canRpc) return false;

      const stepStats = { additions: payload.additions || 0, deletions: payload.deletions || 0, isCreated: Boolean(payload.isCreated) };
      const openSb = () => { allowNative = true; try { badgeEl.click?.(); } finally { allowNative = false; } };
      let curLines = [], curMode = '', curTotalStats = null, expanded = false, expandedGaps = {}, didFocus = false, initAnchor = null, softWrap = false;

      const body = mk('div', P + 'body'), bodyWrap = mk('div', P + 'body-wrap', null, body);
      const schedOverflow = () => {
        if (isDead() || !bodyWrap?._agSyncOverflow) return;
        const run = () => {
          if (box._agOverflowRaf) { focusRafs.delete(box._agOverflowRaf); box._agOverflowRaf = 0; }
          if (!isDead() && box.isConnected !== false) bodyWrap._agSyncOverflow();
        };
        if (isFn(win?.requestAnimationFrame)) { const rid = win.requestAnimationFrame(run); box._agOverflowRaf = rid; focusRafs.add(rid); }
        else run();
      };
      const bar = buildPrecisionTopBar(doc, tr, payload, {
        onToggleWrap: (btn) => {
          softWrap = !softWrap;
          if (softWrap) { sa(box, 'data-ag-diff-wrap', '1'); sa(btn, 'data-active', '1'); ra(bodyWrap, 'data-ag-diff-overflow'); }
          else { ra(box, 'data-ag-diff-wrap'); ra(btn, 'data-active'); schedOverflow(); }
        },
        onCopy: (btn) => {
          const txt = curLines.filter((r) => r.kind === 'add' || r.kind === 'ctx').map((r) => (r.rawText !== undefined ? String(r.rawText) : String(r.text || ''))).join('\n');
          try { win?.navigator?.clipboard?.writeText?.(txt); } catch {}
          while (btn.firstChild) btn.removeChild(btn.firstChild);
          btn.appendChild(bar.mkSvg('check', 13)); sa(btn, 'title', tr('copied'));
          setTimeout(() => { if (!isDead() && btn.isConnected !== false) { while (btn.firstChild) btn.removeChild(btn.firstChild); btn.appendChild(bar.mkSvg('copy', 13)); sa(btn, 'title', tr('copy')); } }, 1400);
        },
        onOpenSb: openSb,
        onCollapse: () => toggleInlineDiffPreview(badgeEl, { closeOnly: true, noAnim }),
      });

      const card = mk('div', P + 'card', null, bar.topBar, bodyWrap);
      const box = markNoTrOwned(mk('div', BC, null, card));
      sa(box, 'data-ag-cs-inline-diff', '1');
      if (payload.uri) sa(box, 'data-ag-diff-uri', payload.uri);
      box._agDiffBadge = badgeEl; box._agDiffReqId = 0; box._agDiffBody = body;
      if (isFn(win?.ResizeObserver)) {
        try { const ro = new win.ResizeObserver(() => schedOverflow()); ro.observe(body); box._agRo = ro; } catch {}
      }
      openBoxes.add(box);
      getBasket();

      const schedFocus = (an) => {
        if (!an || didFocus || isDead() || box.isConnected === false || !box.parentNode) return;
        didFocus = true;
        const run = () => { if (box._agFocusRaf) { focusRafs.delete(box._agFocusRaf); box._agFocusRaf = 0; } if (!isDead() && box.isConnected !== false && an.parentNode === body) scrollFocus(body, an); };
        if (isFn(win?.requestAnimationFrame)) { const rid = win.requestAnimationFrame(run); box._agFocusRaf = rid; focusRafs.add(rid); } else run();
      };

      const draw = (defer) => {
        const calc = computeStatsAndNewFile(curLines, curTotalStats?.isNewFile || curMode === 'new-file' || payload.isCreated);
        const addN = curTotalStats?.additions ?? payload.additions ?? calc.added, delN = curTotalStats?.deletions ?? payload.deletions ?? calc.removed;
        const isNf = Boolean(curTotalStats?.isNewFile ?? (curMode === 'new-file' || calc.isNewFile));
        bar.syncMeta(curTotalStats?.fileName || payload.fileName, addN, delN, isNf ? tr('newFileBadge') : '');
        const scopeKey = payload.cascadeId ? 'c:' + payload.cascadeId : undefined;
        const res = renderDiffBody({ doc, tr, getBasket, bodyEl: body, bodyWrap, cardEl: card, lines: curLines, stateKind: 'lines', metaMode: curMode, totalStats: { ...curTotalStats, isNewFile: isNf }, opts: { expanded, expandedGaps, onExpandGap: () => mut(() => draw(false)), onExpandAll, onOpenSb: openSb, stepStats, uri: payload.uri, fileName: curTotalStats?.fileName || payload.fileName, scopeKey, boxEl: box } });
        if (defer) initAnchor = res.focusAnchor; else { schedFocus(res.focusAnchor); schedOverflow(); }
      };

      const onExpandAll = (btnEl) => {
        if (expanded) return;
        const done = (r) => {
          expanded = true;
          mut(() => {
            sa(box, 'data-ag-diff-expanded', '1');
            const adapted = r?.ok ? adaptDiffResponse(r, 0) : null;
            if (adapted?.lines?.length) { curLines = adapted.lines; curMode = r.mode || adapted.mode || curMode; curTotalStats = { ...r, ...adapted }; }
            draw(false);
          });
        };
        if (!curTotalStats?.truncated || !payload.uri || !isFn(win?.__agPrismInlineDiffCall)) { done(null); return; }
        if (btnEl) { btnEl.disabled = true; btnEl.textContent = tr('loading'); }
        const req = requestDaemon(payload.uri, stepStats, true);
        if (!req) { done(null); return; }
        const eid = req.reqId; box._agDiffReqId = eid;
        const finish = (r) => { if (!isDead() && box.isConnected !== false && box._agDiffReqId === eid) done(r); };
        if (req.cached) finish(req.cached); else req.promise.then(finish);
      };

      const applyResp = (resp, defer) => {
        const adapted = resp?.ok ? adaptDiffResponse(resp, 0) : null;
        if (adapted && adapted.lines.length > 0) {
          curLines = adapted.lines; curMode = resp.mode || adapted.mode || 'git-diff'; curTotalStats = { ...resp, ...adapted }; draw(defer);
        } else {
          const kind = resp?.mode === 'binary' ? 'binary' : (resp?.error === 'blocked_sensitive' || resp?.sensitive === true) ? 'sensitive' : 'empty';
          bar.syncMeta(payload.fileName, payload.additions, payload.deletions, '');
          renderDiffBody({ doc, tr, getBasket, bodyEl: body, bodyWrap, cardEl: card, lines: [], stateKind: kind, metaMode: '', totalStats: null, opts: { boxEl: box } });
        }
      };

      if (payload.uri && isClientSensitivePath(payload.uri)) {
        applyResp({ ok: false, error: 'blocked_sensitive' }, true);
      } else if (payload.lines.length) {
        curLines = payload.lines; curMode = payload.source || (payload.isNewFile ? 'new-file' : 'step-patch');
        curTotalStats = { totalLines: payload.totalLines || payload.lines.length, truncated: false, isNewFile: payload.isNewFile, additions: payload.additions, deletions: payload.deletions };
        draw(true);
      } else if (canLs) {
        bar.syncMeta(payload.fileName, payload.additions, payload.deletions, '');
        renderDiffBody({ doc, tr, getBasket, bodyEl: body, bodyWrap, cardEl: card, lines: [], stateKind: 'loading', metaMode: '', totalStats: null, opts: { boxEl: box } });
        const eid = reqSeq++; box._agDiffReqId = eid;
        resolveViaLsWithPrivacyGate(payload).then((lsRes) => {
          if (isDead() || box.isConnected === false || box._agDiffReqId !== eid) return;
          if (lsRes && (lsRes.ok || lsRes.error === 'blocked_sensitive')) { mut(() => applyResp(lsRes, false)); return; }
          if (canRpc) {
            const req = requestDaemon(payload.uri, stepStats, false);
            if (!req) { mut(() => applyResp(null, false)); return; }
            req.promise.then((r) => { if (!isDead() && box.isConnected !== false && box._agDiffReqId === eid) mut(() => applyResp(r, false)); });
          } else mut(() => applyResp(null, false));
        });
      } else if (canRpc) {
        const req = requestDaemon(payload.uri, stepStats, false);
        if (req?.cached) applyResp(req.cached, true);
        else {
          bar.syncMeta(payload.fileName, payload.additions, payload.deletions, '');
          renderDiffBody({ doc, tr, getBasket, bodyEl: body, bodyWrap, cardEl: card, lines: [], stateKind: 'loading', metaMode: '', totalStats: null, opts: { boxEl: box } });
          if (req) {
            const eid = req.reqId; box._agDiffReqId = eid;
            req.promise.then((r) => { if (!isDead() && box.isConnected !== false && box._agDiffReqId === eid) mut(() => applyResp(r, false)); });
          }
        }
      }

      sa(box, AS, 'open'); if (allowAnim) sa(box, AA, '1');
      mut(() => {
        if (nextSib?.classList?.contains(BC)) { clearBoxTimers(nextSib); nextSib._agDiffReqId = 0; openBoxes.delete(nextSib); nextSib.remove(); }
        rowEl.parentNode.insertBefore(box, rowEl.nextElementSibling || null);
        sa(badgeEl, AO, '1'); if (chipEl) sa(chipEl, AO, '1'); sa(rowEl, AH, '1');
      });
      schedOverflow();
      if (initAnchor) schedFocus(initAnchor);
      if (allowAnim) schedSettle(box, true);
      stats.inlineDiffToggleCount++;
      return true;
    }

    function resolveBadge(t) {
      if (!t?.closest) return null;
      const d = cl(t, S_CNT); if (d && !cl(d, S_CHG)) return d;
      const b = qs(cl(t, '[data-ag-diff-chip="1"]'), S_CNT);
      return b && !cl(b, S_CHG) ? b : cl(t, _C + 'box')?._agDiffBadge || null;
    }
    function findPrefetchBadge(t) {
      if (!isEl(t)) return null;
      let cur = t, hit = null;
      for (let i = 0; i < 4 && cur; i++, cur = cur.parentElement) {
        if (cur.classList?.contains?.(P + 'box')) return null;
        if (ga(cur, 'data-testid') === 'diff-line-count') { hit = cur; break; }
        if (ga(cur, 'data-ag-diff-chip') === '1' || ga(cur, 'data-ag-diff-chip-file') === '1' || tagU(cur) === 'BUTTON') { const b = qs(cur, S_CNT); if (b) { hit = b; break; } }
      }
      return (!hit || cl(hit, S_CHG) || !cl(hit, '[data-testid="conversation-view"],[data-ag-tool-row="1"],[data-ag-diff-chip="1"],.flex-col')) ? null : hit;
    }
    const findPrefetchRow = (badgeEl) => cl(badgeEl, '[data-ag-tool-row="1"], [data-ag-diff-chip="1"], button, [role="button"]') || badgeEl?.parentElement || null;
    const clearHover = () => { if (hoverTmr) { clearTimeout(hoverTmr); hoverTmr = 0; } };

    const onClick = (ev) => {
      try {
        const t = ev?.target; if (isDead() || !t?.closest) return;
        if (!allowNative && !cl(t, _C + 'box')) { const db = resolveBadge(t); if (db && toggleInlineDiffPreview(db)) { stopEv(ev); return; } }
        if (cl(t, 'button, [role="button"]')) { if (syncTmr) clearTimeout(syncTmr); syncTmr = setTimeout(() => { syncTmr = 0; if (!isDead()) syncChips(); }, 24); }
      } catch {}
    };
    const onPtrOver = (ev) => {
      try {
        const t = ev?.target; if (isDead() || !t || !isFn(win?.__agPrismInlineDiffCall)) { clearHover(); return; }
        const db = findPrefetchBadge(t); if (!db || ga(db, 'data-ag-inline-diff-open') === '1') { clearHover(); return; }
        clearHover();
        hoverTmr = setTimeout(() => {
          hoverTmr = 0; if (isDead() || db.isConnected === false) return;
          const p = extractInlineDiffPayload(db, findPrefetchRow(db), win);
          if (p.uri && !p.lines.length && !isClientSensitivePath(p.uri) && !(p.cascadeId && p.stepIndex !== null)) {
            requestDaemon(p.uri, { additions: p.additions || 0, deletions: p.deletions || 0, isCreated: Boolean(p.isCreated) }, false);
          }
        }, 110);
      } catch {}
    };
    const onPtrOut = (ev) => { try { if (hoverTmr && !findPrefetchBadge(ev?.relatedTarget)) clearHover(); } catch {} };
    const EVS = [['click', onClick, true], ['pointerover', onPtrOver, { passive: true }], ['pointerout', onPtrOut, { passive: true }]];
    if (isFn(win?.addEventListener)) for (const [t, fn, o] of EVS) win.addEventListener(t, fn, o);
    ensureStyle();
    getBasket();

    function unbindHooks() { hookT = baseT; hookGetLang = baseGetLang; hookMut = baseMut; hookSetA = baseSetA; }
    function sync(nextCfg, hooks) {
      if (isDead()) return;
      if (isObj(nextCfg)) cfg = { ...cfg, ...nextCfg };
      if (isObj(hooks)) {
        if (isFn(hooks.t)) hookT = hooks.t; if (isFn(hooks.getLang)) hookGetLang = hooks.getLang;
        if (isFn(hooks.runGuardedMut)) hookMut = hooks.runGuardedMut; if (isFn(hooks.setAttrIfChanged)) hookSetA = hooks.setAttrIfChanged;
      }
      ensureStyle(); syncChips(hooks?.scope || hooks?.scopes || null);
      try { getBasket()?.refreshUI?.({ lang: hookGetLang() }); } catch {}
    }

    function destroy() {
      if (dead) return; dead = true;
      for (const tid of animTimers) clearTimeout(tid); animTimers.clear();
      for (const rid of focusRafs) { try { win?.cancelAnimationFrame?.(rid); } catch {} } focusRafs.clear();
      clearHover(); if (syncTmr) { clearTimeout(syncTmr); syncTmr = 0; }
      for (const b of openBoxes) clearBoxTimers(b);
      openBoxes.clear();
      if (basketUnsub) { try { basketUnsub(); } catch {} basketUnsub = null; }
      if (basketAcquired) { basketAcquired = false; try { (win?.__agPrismAnnotationBasket || G.__agPrismAnnotationBasket)?.release?.('inline-diff'); } catch {} }
      for (const e of pending.values()) { if (e?.timer) clearTimeout(e.timer); try { e?.resolve?.(null); } catch {} }
      pending.clear(); inflight.clear(); cache.clear();
      if (win && win.__agPrismInlineDiffResolve === onResolve) try { delete win.__agPrismInlineDiffResolve; } catch {}
      if (isFn(win?.removeEventListener)) for (const [t, fn, o] of EVS) try { win.removeEventListener(t, fn, o); } catch {}
      if (isFn(doc?.querySelectorAll)) {
        mut(() => {
          qa(doc, _C + 'box').forEach((n) => { clearBoxTimers(n); n.remove(); });
          qa(doc, `${S_CNT}, [data-ag-diff-chip-file="1"]`).forEach((el) => { if (el._agOrigTooltipId) { sa(el, 'data-tooltip-id', el._agOrigTooltipId); delete el._agOrigTooltipId; } delete el._agSyncedTxt; delete el._agSyncedChip; });
          for (const k of 'diff-chip|diff-chip-file|diff-chip-row|diff-stat|diff-focus|diff-focus-badge|inline-diff-open|inline-diff-host|diff-anim|diff-state|diff-expanded|diff-wrap|diff-new-file|cs-inline-diff'.split('|')) qa(doc, `[data-ag-${k}]`).forEach((el) => ra(el, 'data-ag-' + k));
        });
      }
      mut(() => { try { (byId(INLINE_DIFF_STYLE_ID) || styleEl)?.remove?.(); } catch {} });
      styleEl = null; unbindHooks();
      if (win && win.__agPrismInlineDiff === selfApi) try { delete win.__agPrismInlineDiff; } catch {}
      if (G && G.__agPrismInlineDiff === selfApi) try { delete G.__agPrismInlineDiff; } catch {}
    }

    selfApi = {
      sync, unbindHooks, toggleInlineDiffPreview, closeMenuIfOpen: () => false,
      getDebugState: () => ({ inlineDiffToggleCount: stats.inlineDiffToggleCount, cacheSize: cache.size, pendingSize: pending.size, menuOpen: false, styleMounted: Boolean(byId(INLINE_DIFF_STYLE_ID)), destroyed: Boolean(dead) }),
      destroy, extractInlineDiffPayload: (b, r) => extractInlineDiffPayload(b, r, win),
    };
    return selfApi;
  }

  const W = typeof window !== 'undefined' ? window : G, D = typeof document !== 'undefined' ? document : W?.document || null;
  if (W) try { W.__agPrismInlineDiffFactory = createInlineDiffClient; } catch {}
  if (G && G !== W) try { G.__agPrismInlineDiffFactory = createInlineDiffClient; } catch {}
  if (W && D && isFn(D.createElement)) {
    try { W.__agPrismInlineDiff?.destroy?.(); } catch {}
    try { const inst = createInlineDiffClient({ win: W, doc: D }); W.__agPrismInlineDiff = inst; if (G && G !== W) G.__agPrismInlineDiff = inst; inst.sync(); } catch {}
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = { STYLE_ID: INLINE_DIFF_STYLE_ID, INLINE_DIFF_CSS, parseUnifiedDiffLines, buildPairDiffLines, extractInlineDiffPayload, adaptDiffResponse, isClientSensitivePath, createInlineDiffClient };
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
