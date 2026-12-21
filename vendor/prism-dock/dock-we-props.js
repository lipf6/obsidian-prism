// Obsidian Prism Dock -- WE Scene DLC Banner, Properties Editor & Render Loop
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const DLC_ID = 'wallpaper-scene-engine', Q = { skipRefresh: true, silentError: true };
  const A = Array.isArray, N = Number.isFinite, S = String, B = Boolean;
  const obj = (v) => B(v && typeof v === 'object' && !A(v)), fn = (v) => typeof v === 'function', own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const P = G.__agPrismDockWePropsParser || (typeof require === 'function' ? (() => { try { return require('./dock-we-props-parser.js'); } catch { return null; } })() : null) || {};
  const { weRgbToHex, hexToWeRgb, normCol, extractSafeText, evalWeCondition, isDisp, normSchema, ltOf, mapStage } = P;
  const tx = (c, k, fb) => { try { const r = c?.t?.(k); if (typeof r === 'string' && r.trim() && r !== k) return r; } catch {} return fb || k; };
  const clr = (n) => { while (n?.firstChild) n.removeChild(n.firstChild); };
  const _st = (f, ms) => G?.setTimeout?.(f, ms), _ct = (t) => { try { G?.clearTimeout?.(t); } catch {} };
  const langOf = (c) => c?.lang || c?.state?.config?.language || 'zh-CN';
  const isUnknownAction = (r) => B(r && r.ok === false && /unknown\s+\w+\s+action/i.test(S(r.error || '')));
  const BAD_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const dirtyStateById = new Map();
  const lastFlushErrorById = new Map();
  const saveChainById = new Map();
  const inFlightSaveById = new Map();
  const getDirtyState = (wid) => {
    let rec = dirtyStateById.get(wid);
    if (!rec) { rec = { dirty: {}, dirtySeq: {}, editSeq: 0 }; dirtyStateById.set(wid, rec); }
    return rec;
  };
  const enqueueById = (wid, task) => {
    const prev = saveChainById.get(wid) || Promise.resolve();
    const next = prev.then(task, task);
    const settled = next.then(() => undefined, () => undefined);
    saveChainById.set(wid, settled);
    settled.then(() => { if (saveChainById.get(wid) === settled) saveChainById.delete(wid); });
    return next;
  };
  const isBridgeDisposedErr = (err) => [err?.code, err?.error, err?.message, typeof err === 'string' ? err : ''].some((v) => /bridge_disposed/i.test(S(v || '')));
  const normalizeErrObj = (err, fallbackCode = 'save_failed') => {
    const base = obj(err) ? { ...err } : {};
    const code = S(base.code || base.error || fallbackCode || 'save_failed');
    return {
      ...base,
      ok: false,
      code,
      ...(base.error !== undefined ? { error: S(base.error) } : {}),
      ...(obj(base.humanError) ? { humanError: base.humanError } : {}),
      ...(base.offline ? { offline: true } : {}),
      ...(base.timeout ? { timeout: true } : {}),
    };
  };
  const showErr = (c, err, fb) => {
    if (fn(c?.showHumanError)) return c.showHumanError(err);
    const br = c?.bridges || G.__agPrismDockBridges;
    if (fn(br?.showHumanError)) return br.showHumanError(err, { ctx: c });
    const h = fn(br?.formatClientHumanError) ? br.formatClientHumanError(c, err) : null;
    c?.toast?.(S(h?.what || fb || tx(c, 'wpSceneRenderFail', ltOf ? ltOf(langOf(c))('errTitle') : '')), 'err');
    return null;
  };

  const mk = (c, t, a, ch) => {
    const o = obj(a) ? a : {};
    let n = fn(c?.el) ? c.el(t, o) : null;
    if (!n) {
      n = (c?.doc || document).createElement(t);
      for (const [k, v] of Object.entries(o)) if (v != null) {
        if (k === 'text') n.textContent = S(v);
        else if (k === 'class') n.className = S(v);
        else if (k === 'style') Object.assign(n.style, v);
        else if (k === 'value' || k === 'disabled' || k === 'hidden' || k === 'open') n[k] = k === 'value' ? S(v) : B(v);
        else n.setAttribute(k, S(v));
      }
    }
    if (o.class && n.className !== o.class) n.className = o.class;
    if (A(ch)) for (const x of ch) if (x) n.appendChild(x);
    return n;
  };
  const dv = (c, cl, ch, ex) => mk(c, 'div', ex ? { class: cl, ...ex } : { class: cl }, ch);
  const sp = (c, cl, text, ex) => mk(c, 'span', ex ? { class: cl, text, ...ex } : (cl ? { class: cl, text } : { text }));
  const bt = (c, cl, text, cb, ex) => { const b = mk(c, 'button', { type: 'button', class: cl, text, ...ex }); if (cb) b.addEventListener('click', cb); return b; };
  const isWin = (c) => { const p = S(c?.state?.platform || c?.platform || (typeof process !== 'undefined' ? process.platform : '') || c?.win?.navigator?.platform || (typeof navigator !== 'undefined' ? navigator.platform : '') || ''); return !p || /^win/i.test(p); };

  function renderSceneDlcBanner(ct, c, o0) {
    if (!ct || !c) return null;
    const o = obj(o0) ? o0 : {}, winOk = o.isWindows !== undefined ? B(o.isWindows) : isWin(c), showDlc = o.showDownloadableContent !== false;
    const acts = dv(c, 'dock-btn-row'), zipInp = mk(c, 'input', { type: 'text', class: 'prism-input is-full', placeholder: tx(c, 'dock.sys.dlcZipPh', '.zip'), autocomplete: 'off', spellcheck: 'false', 'data-testid': 'prism-wp-scene-zip-input' });
    const doZip = async () => {
      const zp = S(zipInp.value || '').trim();
      if (!zp) return void c.toast?.(tx(c, 'dock.sys.dlcZipEmpty', 'Enter ZIP path'), 'warn');
      if (!fn(c.callDock)) return;
      try {
        const r = await c.callDock('dlc-import-zip', { zipPath: zp });
        if (r && r.ok !== false) { c.toast?.(tx(c, 'dock.sys.dlcInstalledToast'), 'ok'); o.onInstalled?.(r); c.refresh?.(); }
        else showErr(c, r || { code: 'dlc_download_failed' }, tx(c, 'dock.sys.dlcInstallFail'));
      } catch (e) { showErr(c, e || { code: 'dlc_download_failed' }, tx(c, 'dock.sys.dlcInstallFail')); }
    };
    const zipRow = dv(c, 'wp-dlc-zip-row', [zipInp, bt(c, 'btn-subtle', tx(c, 'sysDlcImportZip', 'Import ZIP'), doZip, { 'data-testid': 'prism-wp-scene-zip-submit' })]);
    if (winOk && showDlc) {
      const b = bt(c, 'btn-primary', tx(c, 'wpSceneDlcInstall', 'Install'), async () => {
        if (b.disabled) return;
        if (!fn(c.callDock)) return void c.switchTab?.('system', 'modules');
        b.disabled = true; b.classList?.add?.('is-loading');
        try {
          const r = await c.callDock('dlc-install', { packId: DLC_ID, localBridge: true });
          if (r && r.ok !== false) { c.toast?.(tx(c, 'dock.sys.dlcInstalledToast'), 'ok'); o.onInstalled?.(r); c.refresh?.(); }
          else showErr(c, r || { code: 'dlc_download_failed' }, tx(c, 'dock.sys.dlcInstallFail'));
        } catch (e) { showErr(c, e || { code: 'dlc_download_failed' }, tx(c, 'dock.sys.dlcInstallFail')); } finally { b.disabled = false; b.classList?.remove?.('is-loading'); }
      }, { 'data-testid': 'prism-wp-scene-dlc-install' });
      acts.appendChild(b);
    }
    if (fn(c.shuttle?.open) || fn(c.switchTab)) acts.appendChild(bt(c, 'btn-subtle', tx(c, 'sysSubModules', 'Modules'), () => (c.shuttle?.open ? c.shuttle.open({ tab: 'system', subTab: 'modules' }) : c.switchTab('system', 'modules')), { 'data-testid': 'prism-wp-scene-open-modules' }));
    if (fn(o.onDismiss)) acts.appendChild(bt(c, 'btn-ghost', tx(c, 'actClose', 'Close'), () => o.onDismiss()));
    const box = dv(c, o.centered ? 'we-dlc-banner is-centered' : 'we-dlc-banner', [
      dv(c, 'we-dlc-banner-head', [sp(c, 'we-dlc-banner-title', `${o.steamItem?.title ? o.steamItem.title + ' · ' : ''}${tx(c, 'wpSceneDlcTitle')}`), sp(c, 'micro-badge is-warn', tx(c, 'wpSceneNeedDlc'))]),
      mk(c, 'p', { class: 'ctrl-desc', text: tx(c, !winOk ? 'wpSceneDlcWinOnly' : (showDlc ? 'wpSceneDlcDesc' : 'wpSceneDlcHiddenHint')) }),
      acts.firstChild ? acts : null, winOk ? zipRow : null,
    ], { 'data-testid': showDlc ? 'prism-wp-scene-dlc-banner' : 'prism-wp-scene-dlc-hidden' });
    ct.appendChild(box);
    return box;
  }

  function renderWePropsPanel(container, ctx, opts) {
    if (!container || !ctx || !opts?.steamItem) return null;
    const { steamItem, slotKey, callWp } = opts, wid = S(steamItem.id || '');
    const activeSlotMediaType = S(opts.activeSlotMediaType || '');
    const activeLiveScene = obj(opts.activeLiveScene) ? opts.activeLiveScene : null;
    if (!wid || !fn(callWp)) return null;
    try { container.__agWePropsDispose?.(); } catch {}

    const lang = ctx.lang || ctx.state?.config?.language || 'zh-CN';
    const lt = ltOf(lang);
    let dead = false, saveT = null, pollT = null;

    const wp = (act, ex, o) => callWp(act, { workshopId: wid, ...ex }, o);
    const vis = (el, on) => { if (!el) return; el.hidden = !on; if (el.style) el.style.display = on ? '' : 'none'; };
    const mb = sp(ctx, 'micro-badge is-accent', tx(ctx, 'wpSceneModeLoop'));
    const cb = sp(ctx, 'micro-badge is-muted', '');
    const sb = sp(ctx, 'micro-badge is-muted', lt('srcDef'), { 'data-testid': 'prism-wp-we-source', 'data-props-source': 'default' });
    const wh = sp(ctx, 'ctrl-desc we-wgc-hint', tx(ctx, 'wpSceneWgcHint'));
    vis(cb, false); vis(sb, false);
    const syncWeBtn = bt(ctx, 'btn-subtle dock-btn-sm', lt('syncBtn'), null, { disabled: true, 'data-testid': 'prism-wp-we-sync-btn' });
    const rst = bt(ctx, 'btn-subtle dock-btn-sm', tx(ctx, 'btnResetDefault', 'Reset'), null, { disabled: true, 'data-testid': 'prism-wp-we-reset' });
    const retrySaveBtn = bt(ctx, 'btn-subtle dock-btn-sm', lt('errRetry'), null, { 'data-testid': 'prism-wp-we-retry-save' });
    const errCloseBtn = bt(ctx, 'dock-human-error-close', '\u00d7', () => vis(errBox, false), { title: tx(ctx, 'actClose', 'Close'), 'aria-label': tx(ctx, 'actClose', 'Close'), 'data-error-dismiss': '1' });
    const errWhatEl = sp(ctx, 'err-what we-save-err-title', lt('errTitle'));
    const errWhyEl = dv(ctx, 'err-why ctrl-desc we-save-err-cause', null, { text: lt('errCause') });
    const errActEl = dv(ctx, 'err-action ctrl-desc', null, { text: lt('errAction') });
    const errBox = dv(ctx, 'dock-human-error we-save-error', [
      dv(ctx, 'dock-human-error-head', [errWhatEl, errCloseBtn]),
      errWhyEl,
      errActEl,
      dv(ctx, 'dock-human-error-foot', [retrySaveBtn]),
    ], { role: 'alert', 'data-testid': 'prism-wp-we-save-error' });
    const toDisplayErr = (err) => {
      const norm = normalizeErrObj(err, 'config_write_failed');
      if (!obj(norm.humanError)) {
        const br = ctx?.bridges || G.__agPrismDockBridges;
        const fmt = fn(br?.formatClientHumanError) ? br.formatClientHumanError(ctx, norm) : null;
        const useSceneCopy = !fmt || fmt.code === 'unknown_error' || fmt.code === 'config_write_failed';
        norm.humanError = {
          code: fmt?.code && fmt.code !== 'unknown_error' ? fmt.code : (norm.offline ? 'bridge_offline' : 'config_write_failed'),
          what: useSceneCopy ? lt('errTitle') : fmt.what,
          why: useSceneCopy ? lt('errCause') : (fmt.why || lt('errCause')),
          action: useSceneCopy ? lt('errAction') : (fmt.action || lt('errAction')),
        };
      }
      return norm;
    };
    const setErrCard = (err) => {
      const de = toDisplayErr(err);
      const he = obj(de?.humanError) ? de.humanError : null;
      errWhatEl.textContent = he?.what || lt('errTitle');
      errWhyEl.textContent = he?.why || lt('errCause');
      errActEl.textContent = he?.action || lt('errAction');
      vis(errBox, true);
      return de;
    };
    vis(errBox, false);
    const body = dv(ctx, 'we-props-body', [dv(ctx, 'ctrl-desc', null, { text: '...' })]);
    const modeLbl = dv(ctx, 'ctrl-desc we-mode-label', null, { text: '', 'data-testid': 'prism-wp-we-mode-label' });
    const pf = dv(ctx, 'telemetry-bar-fill we-prog-fill', null, { style: { width: '0%' } }), pt = dv(ctx, 'ctrl-desc we-prog-text', null, { text: '' });
    const pb = dv(ctx, 'we-render-prog', [dv(ctx, 'telemetry-bar-track', [pf]), pt], { 'data-testid': 'prism-wp-we-progress' });
    const swLiveBtn = bt(ctx, 'btn-primary we-render-btn', tx(ctx, 'wpSceneSwitchToLive', 'Switch to Live Scene'), null, { 'data-testid': 'prism-wp-we-switch-live' });
    const swBakedBtn = bt(ctx, 'btn-subtle we-render-btn', tx(ctx, 'wpSceneSwitchToBaked', 'Bake to Eco Loop Video'), null, { 'data-testid': 'prism-wp-we-switch-baked' });
    const rb = bt(ctx, 'btn-primary we-render-btn', tx(ctx, 'wpSceneRenderBtn'), null, { 'data-testid': 'prism-wp-we-render-btn' });
    vis(modeLbl, false); vis(pb, false); vis(swLiveBtn, false); vis(swBakedBtn, false);
    const envBadge = sp(ctx, 'micro-badge is-ok', tx(ctx, 'wpDepReadyBadge'), { 'data-testid': 'prism-we-env-badge' });
    vis(envBadge, false);
    const depGuide = dv(ctx, 'dock-guide-card', [], { 'data-testid': 'prism-we-env-guide' });
    vis(depGuide, false);
    const titleText = steamItem.title || `Steam #${wid}`;
    const panel = dv(ctx, 'we-props-panel', [
      dv(ctx, 'we-props-head', [
        dv(ctx, 'we-props-head-top', [sp(ctx, 'we-props-title', titleText, { title: titleText }), sb]),
        dv(ctx, 'we-props-head-sub', [dv(ctx, 'we-props-badges', [mb, cb, envBadge]), dv(ctx, 'we-props-actions', [syncWeBtn, rst])]),
        wh,
      ]),
      errBox,
      body,
      dv(ctx, 'we-props-foot', [depGuide, modeLbl, pb, swLiveBtn, swBakedBtn, rb]),
    ], { 'data-testid': 'prism-wp-we-props', 'data-workshop-id': wid });
    container.appendChild(panel);

    const dRec = getDirtyState(wid);
    const st = {
      props: [], values: {}, defaults: {}, dirty: dRec.dirty, dirtySeq: dRec.dirtySeq,
      get editSeq() { return dRec.editSeq; }, set editSeq(v) { dRec.editSeq = v; },
      conds: [], groups: [], ctrls: new Map(),
      mode: 'baked-loop', wgcReady: false, cached: false,
      propsSource: 'default', hasWeNativeOverrides: false, syncing: false,
    };

    const syncSourceUi = () => {
      const src = st.propsSource === 'we-imported' ? 'we-imported' : (st.propsSource === 'prism' ? 'prism' : 'default');
      sb.textContent = src === 'we-imported' ? lt('srcWe') : (src === 'prism' ? lt('srcPrism') : lt('srcDef'));
      sb.className = src === 'prism' ? 'micro-badge is-ok' : (src === 'we-imported' ? 'micro-badge is-accent' : 'micro-badge is-muted');
      sb.setAttribute('data-props-source', src);
      vis(sb, st.props.length > 0);
      syncWeBtn.disabled = !st.props.length || !st.hasWeNativeOverrides || st.syncing;
      syncWeBtn.title = st.hasWeNativeOverrides ? lt('syncBtn') : lt('syncNone');
    };

    const enqueueSaveOp = (task) => enqueueById(wid, task);

    const flushSave = () => {
      _ct(saveT); saveT = null;
      inFlightSaveById.set(wid, (inFlightSaveById.get(wid) || 0) + 1);
      return enqueueSaveOp(async () => {
        try {
          const keys = Object.keys(dRec.dirty);
          if (!keys.length) {
            lastFlushErrorById.delete(wid);
            if (!dead) vis(errBox, false);
            return { ok: true, skipped: true };
          }
          const sentDirty = {}, sentSeq = {};
          for (const k of keys) { sentDirty[k] = dRec.dirty[k]; sentSeq[k] = dRec.dirtySeq[k]; }
          const payload = st.mode === 'live-wgc'
            ? { values: sentDirty, properties: sentDirty, dirtyKeys: keys, liveProps: sentDirty, livePreview: true, delayMs: 100 }
            : { values: sentDirty, properties: sentDirty, dirtyKeys: keys };
          const handleFailure = (rawErr) => {
            const errObj = toDisplayErr(rawErr || { code: 'config_write_failed' });
            lastFlushErrorById.set(wid, errObj);
            setErrCard(errObj);
            const disposedErr = isBridgeDisposedErr(errObj);
            const dockSt = (() => { try { return (ctx?.win?.__agPrismDock || G.__agPrismDock)?.getState?.(); } catch { return null; } })();
            const hasToastFn = Boolean(fn(ctx?.toast) || fn(ctx?.showHumanError) || fn((ctx?.bridges || G.__agPrismDockBridges)?.showHumanError));
            if (dead && !disposedErr && hasToastFn && !dockSt?.destroyed && !ctx?.isDestroyed?.()) {
              showErr(ctx, errObj, lt('errTitle'));
            }
            return errObj;
          };
          try {
            const r = await wp('we-scene-props-set', payload, Q);
            if (r && r.ok !== false) {
              for (const k of keys) if (dRec.dirtySeq[k] === sentSeq[k]) { delete dRec.dirty[k]; delete dRec.dirtySeq[k]; }
              if (!Object.keys(dRec.dirty).length) lastFlushErrorById.delete(wid);
              st.propsSource = r.propsSource || 'prism';
              if (r.hasWeNativeOverrides !== undefined) st.hasWeNativeOverrides = B(r.hasWeNativeOverrides);
              if (!dead) { if (!Object.keys(dRec.dirty).length) vis(errBox, false); syncSourceUi(); }
              return r;
            }
            return handleFailure(r || { code: 'config_write_failed' });
          } catch (e) {
            return handleFailure(e || { code: 'config_write_failed' });
          }
        } finally {
          const left = (inFlightSaveById.get(wid) || 1) - 1;
          if (left > 0) inFlightSaveById.set(wid, left);
          else inFlightSaveById.delete(wid);
        }
      });
    };
    retrySaveBtn.addEventListener('click', () => { void flushSave(); });
    const scheduleSave = () => { _ct(saveT); saveT = _st(() => { saveT = null; void flushSave(); }, st.mode === 'live-wgc' ? 100 : 320); };
    const winObj = ctx.win || (typeof window !== 'undefined' ? window : G), docObj = ctx.doc || (typeof document !== 'undefined' ? document : null);
    const onPageHide = () => { void flushSave(); }, onVisChange = () => { if (docObj?.visibilityState === 'hidden') void flushSave(); };
    try { winObj?.addEventListener?.('pagehide', onPageHide); } catch {}
    try { docObj?.addEventListener?.('visibilitychange', onVisChange); } catch {}
    container.__agWePropsDispose = () => {
      if (dead) return;
      void flushSave(); dead = true; _ct(saveT); saveT = null; _ct(pollT); pollT = null;
      try { winObj?.removeEventListener?.('pagehide', onPageHide); } catch {}
      try { docObj?.removeEventListener?.('visibilitychange', onVisChange); } catch {}
    };

    const syncModeUi = () => {
      const live = st.mode === 'live-wgc';
      panel.setAttribute('data-scene-mode', st.mode); panel.setAttribute('data-wgc-ready', st.wgcReady ? '1' : '0');
      if (live) {
        const lt0 = tx(ctx, 'wpSceneLiveRunning', 'Live scene running');
        mb.textContent = mb.title = lt0; mb.className = 'micro-badge is-ok';
        vis(cb, false); vis(wh, false); vis(modeLbl, true); modeLbl.textContent = tx(ctx, 'wpSceneModeNowLive', 'Current: Live Scene');
        vis(swBakedBtn, true); vis(swLiveBtn, false); vis(rb, false); rb.removeAttribute?.('data-needs-bake'); return;
      }
      mb.textContent = mb.title = tx(ctx, 'wpSceneModeLoop'); mb.className = 'micro-badge is-accent'; vis(cb, true);
      cb.textContent = tx(ctx, st.cached ? 'wpSceneCachedBadge' : 'wpScenePendingBadge', st.cached ? 'Baked · Ready' : 'Needs Render');
      cb.className = st.cached ? 'micro-badge is-ok' : 'micro-badge is-warn';
      if (st.cached) rb.removeAttribute?.('data-needs-bake'); else rb.setAttribute?.('data-needs-bake', '1');
      vis(wh, !st.wgcReady); vis(modeLbl, st.wgcReady);
      if (st.wgcReady) modeLbl.textContent = tx(ctx, 'wpSceneModeNowBaked', 'Current: Eco HD Loop Video');
      vis(swLiveBtn, st.wgcReady); vis(swBakedBtn, false); vis(rb, true);
      rb.className = (st.wgcReady ? 'btn-subtle' : 'btn-primary') + ' we-render-btn';
    };
    const refC = () => {
      for (const c of st.conds) vis(c.node, evalWeCondition(c.cond, st.values));
      for (const g of st.groups) vis(g.el, (!g.cond || evalWeCondition(g.cond, st.values)) && (!g.rows.length || g.rows.some((r) => !r.hidden)));
    };
    const setV = (k, v) => { if (BAD_KEYS.has(k)) return; dRec.editSeq += 1; st.values[k] = v; dRec.dirty[k] = v; dRec.dirtySeq[k] = dRec.editSeq; refC(); scheduleSave(); };
    const applyHydratedValues = (rawVals, nextSource, nextHasWe, baseEditSeq = null) => {
      const rv = obj(rawVals) ? rawVals : {};
      for (const p of st.props) {
        if (isDisp(p) || (baseEditSeq !== null && dRec.dirtySeq[p.key] > baseEditSeq)) continue;
        delete dRec.dirty[p.key]; delete dRec.dirtySeq[p.key];
        const v = own(rv, p.key) ? rv[p.key] : (own(st.defaults, p.key) ? st.defaults[p.key] : p.value);
        const nv = p.type === 'color' ? normCol(v) : v;
        st.values[p.key] = nv; st.ctrls.get(p.key)?.(nv);
      }
      if (baseEditSeq === null) {
        for (const k of Object.keys(dRec.dirty)) { delete dRec.dirty[k]; delete dRec.dirtySeq[k]; }
      }
      if (nextSource) st.propsSource = nextSource;
      if (nextHasWe !== undefined) st.hasWeNativeOverrides = B(nextHasWe);
      if (!Object.keys(dRec.dirty).length) { lastFlushErrorById.delete(wid); vis(errBox, false); }
      refC(); syncSourceUi();
    };
    const rw = (l, c, sk) => dv(ctx, sk ? 'ctrl-row is-stacked we-prop-row' : 'ctrl-row we-prop-row', l ? [sp(ctx, 'ctrl-label', l), c] : c);

    const row = (p) => {
      if (p.isDivider || p.type === 'text') return dv(ctx, 'we-prop-divider-wrap', [p.isDivider ? mk(ctx, 'hr', { class: 'we-prop-hr' }) : null, p.label ? dv(ctx, 'ctrl-desc we-prop-note', null, { text: p.label }) : null]);
      const cv = own(st.values, p.key) ? st.values[p.key] : p.value, lb = p.label || p.key, t = p.type, ba = { 'aria-label': lb, 'data-we-prop': p.key };
      if (t === 'bool') {
        let on = B(cv);
        const sy = (v) => { on = B(v); sw.setAttribute('aria-checked', S(on)); sw.classList?.toggle?.('is-on', on); };
        const sw = bt(ctx, on ? 'dock-switch is-on' : 'dock-switch', '', () => { sy(!on); setV(p.key, on); }, { role: 'switch', 'aria-checked': S(on), ...ba });
        st.ctrls.set(p.key, sy); return rw(lb, sw);
      }
      if (t === 'slider') {
        const mn = N(+p.min) ? +p.min : 0, mx = N(+p.max) ? +p.max : 100, sv = +p.step > 0 ? +p.step : (p.fraction ? 0.01 : 1), pr = N(+p.precision) ? +p.precision : (p.fraction ? 2 : 0);
        const nv = N(+cv) ? +cv : mn, fm = (n) => (pr > 0 ? (+n).toFixed(pr) : S(Math.round(+n))), vl = sp(ctx, 'slider-val', fm(nv));
        const ip = mk(ctx, 'input', { type: 'range', class: 'prism-range', min: S(mn), max: S(mx), step: S(sv), value: S(nv), ...ba });
        ip.addEventListener('input', () => { const n = pr > 0 ? Number((+ip.value).toFixed(pr)) : Math.round(+ip.value); vl.textContent = fm(n); setV(p.key, n); });
        st.ctrls.set(p.key, (v) => { const n = N(+v) ? +v : mn; ip.value = S(n); vl.textContent = fm(n); });
        return rw('', [dv(ctx, 'slider-head', [sp(ctx, 'ctrl-label', lb), vl]), ip], true);
      }
      if (t === 'combo') {
        const ol = A(p.options) ? p.options : [], sel = mk(ctx, 'select', { class: 'prism-select', ...ba }); let si = 0;
        ol.forEach((o, i) => { sel.appendChild(mk(ctx, 'option', { value: S(i), text: o.label || S(o.value) })); if (o.value === cv || (si === 0 && S(o.value) === S(cv))) si = i; });
        sel.value = S(si);
        sel.addEventListener('change', () => { const pk = ol[+sel.value]; if (pk) setV(p.key, pk.value); });
        st.ctrls.set(p.key, (v) => { let ix = ol.findIndex((o) => o.value === v); if (ix < 0) ix = ol.findIndex((o) => S(o.value) === S(v)); sel.value = S(ix >= 0 ? ix : 0); });
        return rw(lb, sel);
      }
      if (t === 'color') {
        const h0 = weRgbToHex(cv), hl = sp(ctx, 'dock-mono we-color-hex', h0), ip = mk(ctx, 'input', { type: 'color', class: 'we-color-pick', value: h0, ...ba });
        ip.addEventListener('input', () => { const hx = S(ip.value || '#000000').toLowerCase(); hl.textContent = hx; setV(p.key, hexToWeRgb(hx)); });
        st.ctrls.set(p.key, (v) => { const hx = weRgbToHex(v); ip.value = hx; hl.textContent = hx; });
        return rw(lb, dv(ctx, 'ctrl-action', [hl, ip]));
      }
      const ip = mk(ctx, 'input', { type: 'text', class: 'prism-input is-full', value: cv == null ? '' : S(cv), autocomplete: 'off', spellcheck: 'false', ...ba });
      ip.addEventListener('input', () => setV(p.key, S(ip.value || '')));
      st.ctrls.set(p.key, (v) => { ip.value = v == null ? '' : S(v); });
      return rw(lb, ip, true);
    };

    const draw = () => {
      clr(body); st.conds.length = st.groups.length = 0; st.ctrls.clear();
      if (!st.props.length) return void body.appendChild(dv(ctx, 'ctrl-desc', null, { text: tx(ctx, 'wpSceneNoProps') }));
      const fold = st.props.filter((p) => !isDisp(p)).length > 30;
      let cg = null, gi = 0;
      for (const p of st.props) {
        if (p.type === 'group') {
          const isOpen = !fold || gi === 0, gb = dv(ctx, 'we-prop-group-body');
          const dt = mk(ctx, 'details', { class: 'we-prop-group' }, [mk(ctx, 'summary', { class: 'we-prop-group-sum' }, [sp(ctx, '', p.label || p.key), sp(ctx, 'wp-path-fold-chevron', '\u25b8')]), gb]);
          dt.open = isOpen; if (isOpen) dt.setAttribute?.('open', ''); else dt.removeAttribute?.('open');
          gi++; cg = { el: dt, body: gb, cond: p.condition || '', rows: [] }; st.groups.push(cg); body.appendChild(dt); continue;
        }
        const r = row(p); if (!r) continue;
        if (p.condition) st.conds.push({ node: r, cond: p.condition });
        if (cg) { cg.body.appendChild(r); cg.rows.push(r); } else body.appendChild(r);
      }
      refC();
    };

    const setBusy = (b, on) => { if (b) { b.disabled = on; b.classList?.toggle?.('is-loading', on); } };
    const runPropsAct = (btn, act, fbPatch, okKey, isReset) => {
      if (btn.disabled || (!isReset && st.syncing)) return;
      _ct(saveT); saveT = null;
      if (!isReset) st.syncing = true;
      setBusy(btn, true);
      void enqueueSaveOp(async () => {
        const baseSeq = st.editSeq;
        try {
          const lp = st.mode === 'live-wgc';
          let r = await wp(act, { lang, livePreview: lp, delayMs: 0 }, Q);
          if (isUnknownAction(r)) r = await wp('we-scene-props-set', { ...fbPatch, lang, livePreview: lp, delayMs: 0 }, Q);
          if (dead) {
            if (r && r.ok !== false) {
              for (const k of Object.keys(dRec.dirty)) if (!(dRec.dirtySeq[k] > baseSeq)) { delete dRec.dirty[k]; delete dRec.dirtySeq[k]; }
              if (!Object.keys(dRec.dirty).length) lastFlushErrorById.delete(wid);
            }
            return;
          }
          if (r && r.ok !== false) {
            vis(errBox, false);
            applyHydratedValues(r.values || r.properties || (isReset ? st.defaults : null), r.propsSource || (isReset ? 'default' : 'we-imported'), isReset ? r.hasWeNativeOverrides : true, baseSeq);
            ctx.toast?.(lt(okKey), 'ok');
          } else if (!isReset && r?.code === 'we-native-overrides-not-found') {
            vis(errBox, false);
            st.hasWeNativeOverrides = false; syncSourceUi(); ctx.toast?.(lt('syncNone'), 'warn');
          } else {
            setErrCard(r);
            showErr(ctx, r || { code: 'config_write_failed' }, lt('errTitle'));
          }
        } catch (e) {
          if (!dead) { setErrCard(e); showErr(ctx, e || { code: 'bridge_offline' }, lt('errTitle')); }
        } finally {
          if (!isReset) st.syncing = false;
          if (!dead) { setBusy(btn, false); if (isReset) rst.disabled = !st.props.length; else syncSourceUi(); }
        }
      });
    };
    syncWeBtn.addEventListener('click', () => runPropsAct(syncWeBtn, 'we-scene-props-sync-we', { syncFromWe: true }, 'syncOk', false));
    rst.addEventListener('click', () => runPropsAct(rst, 'we-scene-props-reset', { reset: true }, 'resetOk', true));

    const setP = (pct, stg) => {
      vis(pb, true);
      const v = Math.max(0, Math.min(100, Math.round(+pct || 0)));
      if (pf?.style) pf.style.width = `${v}%`;
      const stgTxt = mapStage ? mapStage(stg, lang) : '';
      pt.textContent = `${tx(ctx, 'wpSceneRendering')}${stgTxt ? ' · ' + stgTxt : ''} (${v}%)`;
    };
    const doneBake = (ok, err, btn) => {
      setBusy(btn, false);
      if (ok) { st.mode = 'baked-loop'; st.cached = true; syncModeUi(); setP(100, ''); ctx.toast?.(tx(ctx, 'wpSceneRenderDone'), 'ok'); ctx.refresh?.(); }
      else { vis(pb, false); showErr(ctx, err || { error: 'unknown_error' }, tx(ctx, 'wpSceneRenderFail')); }
    };
    const poll = (jid, btn) => {
      if (dead) return;
      pollT = _st(async () => {
        if (dead) return;
        const r = await wp('we-scene-render-status', { jobId: jid }, Q);
        if (dead) return;
        const s = r?.status || r?.job?.status || '';
        if (r && r.ok !== false && (s === 'completed' || r.done)) doneBake(true, '', btn);
        else if (!r || r.ok === false || s === 'failed' || s === 'cancelled') doneBake(false, r, btn);
        else { setP(r.progress ?? r.job?.progress ?? 0, r.stage || r.job?.stage || ''); poll(jid, btn); }
      }, 500);
    };
    const triggerBake = async (btn, action, extra) => {
      if (btn.disabled) return;
      setBusy(btn, true); setP(5, 'opening');
      try {
        const fsRes = await flushSave(); if (dead) return;
        if (!fsRes || fsRes.ok === false) { doneBake(false, fsRes || { code: 'config_write_failed' }, btn); return; }
        const sn = { ...st.values }, sk = slotKey || 'dark';
        const r = await wp(action, { slot: sk, slotKey: sk, values: sn, properties: sn, autoEnable: true, ...extra }, { skipRefresh: true });
        if (dead) return;
        if (!r || r.ok === false) doneBake(false, r, btn);
        else if (r.cached || r.status === 'completed' || r.applied) doneBake(true, '', btn);
        else { setP(r.progress || 10, r.stage || 'opening'); poll(r.jobId || 'latest', btn); }
      } catch (e) { if (!dead) doneBake(false, e, btn); }
    };
    rb.addEventListener('click', () => void triggerBake(rb, 'we-scene-render', {}));
    swBakedBtn.addEventListener('click', () => void triggerBake(swBakedBtn, 'we-scene-switch-mode', { mode: 'baked-loop' }));
    swLiveBtn.addEventListener('click', async () => {
      if (swLiveBtn.disabled) return;
      setBusy(swLiveBtn, true);
      try {
        const fsRes = await flushSave(); if (dead) return;
        if (!fsRes || fsRes.ok === false) { showErr(ctx, fsRes || { code: 'config_write_failed' }, lt('errTitle')); return; }
        const sn = { ...st.values }, sk = slotKey || 'dark';
        const r = await wp('we-scene-switch-mode', { mode: 'live-wgc', slot: sk, slotKey: sk, values: sn, properties: sn, autoEnable: true }, { skipRefresh: true });
        if (dead) return;
        if (r && r.ok !== false) { st.mode = 'live-wgc'; st.wgcReady = true; vis(pb, false); syncModeUi(); ctx.toast?.(tx(ctx, 'wpSceneLiveStarted', 'Live scene started'), 'ok'); ctx.refresh?.(); }
        else showErr(ctx, r || { error: 'unknown_error' }, tx(ctx, 'wpSceneRenderFail'));
      } catch (e) { if (!dead) showErr(ctx, e || { offline: true }, tx(ctx, 'wpSceneRenderFail')); }
      finally { if (!dead) setBusy(swLiveBtn, false); }
    });

    if (!inFlightSaveById.get(wid) && lastFlushErrorById.has(wid) && Object.keys(dRec.dirty).length) {
      setErrCard(lastFlushErrorById.get(wid));
    }
    const installCmdFor = (plat) => {
      const p = S(plat || (typeof process !== 'undefined' ? process.platform : '') || ctx?.win?.navigator?.platform || '').toLowerCase();
      if (p.includes('darwin') || p.includes('mac')) return 'brew install ffmpeg';
      if (p.includes('linux')) return 'sudo apt install ffmpeg';
      return 'winget install Gyan.FFmpeg';
    };
    const copyCmdText = async (cmd) => {
      try {
        const nav = ctx?.win?.navigator || (typeof navigator !== 'undefined' ? navigator : null);
        if (fn(nav?.clipboard?.writeText)) await nav.clipboard.writeText(cmd);
      } catch {}
      ctx.toast?.(tx(ctx, 'wpDepCmdCopied'), 'ok');
    };
    const paintDepEnv = (env) => {
      if (dead) return;
      const e = obj(env) ? env : {};
      const hasEnvFlags = e.weFound !== undefined || e.ffmpegFound !== undefined || e.readyToRender !== undefined;
      if (!hasEnvFlags) { vis(envBadge, false); vis(depGuide, false); return; }
      const missWe = e.weFound === false, missFf = e.ffmpegFound === false;
      const ready = e.readyToRender === true || (e.readyToRender !== false && !missWe && !missFf);
      envBadge.className = ready ? 'micro-badge is-ok' : 'micro-badge is-warn';
      envBadge.textContent = tx(ctx, ready ? 'wpDepReadyBadge' : 'wpDepMissingBadge');
      vis(envBadge, true);
      if (ready) { clr(depGuide); vis(depGuide, false); return; }
      clr(depGuide);
      const isCapGap = !missWe && !missFf, unsup = e.supported === false, caps = [];
      if (isCapGap && !unsup) {
        if (e.preferredEncoder === null || (obj(e.encoders) && !e.encoders.h264_nvenc && !e.encoders.libx264)) caps.push('H.264');
        if (obj(e.captureModes) && e.captureModes.gdigrab === false) caps.push('gdigrab');
      }
      const tTxt = tx(ctx, missWe ? 'wpDepWeTitle' : (missFf ? 'wpDepFfmpegTitle' : 'wpDepCapTitle'), tx(ctx, 'wpDepMissingBadge', 'Render Setup Incomplete'));
      const capFb = unsup ? tx(ctx, 'wpSceneDlcWinOnly', 'Windows only.') : (caps.length ? `FFmpeg lacks ${caps.join(', ')}. Update FFmpeg and ${tx(ctx, 'wpDepRecheckBtn', 'Recheck')}.` : tx(ctx, 'wpDepFfmpegDesc'));
      const dTxt = missWe ? tx(ctx, 'wpDepWeDesc') : (missFf ? tx(ctx, 'wpDepFfmpegDesc') : tx(ctx, 'wpDepCapDesc', capFb));
      const cmd = installCmdFor(e.platform), showCmd = missFf || (isCapGap && !unsup), acts = [];
      if (showCmd) acts.push(bt(ctx, 'btn-primary dock-btn-sm', tx(ctx, 'wpDepCopyCmdBtn'), () => void copyCmdText(cmd), { 'data-testid': 'prism-we-copy-cmd' }));
      const reBtn = bt(ctx, 'btn-subtle dock-btn-sm', tx(ctx, 'wpDepRecheckBtn'), async () => {
        if (reBtn.disabled) return;
        reBtn.disabled = true; reBtn.textContent = tx(ctx, 'wpDepRechecking');
        try {
          const nextEnv = await wp('we-scene-env', { force: true }, Q);
          if (!dead) paintDepEnv(nextEnv);
        } catch {
          if (!dead) { reBtn.disabled = false; reBtn.textContent = tx(ctx, 'wpDepRecheckBtn'); }
        }
      }, { 'data-testid': 'prism-we-recheck-env' });
      acts.push(reBtn);
      depGuide.appendChild(dv(ctx, 'dock-guide-head', [sp(ctx, 'dock-guide-title', tTxt), sp(ctx, 'micro-badge is-warn', tx(ctx, 'wpDepMissingBadge'))]));
      depGuide.appendChild(dv(ctx, 'ctrl-desc', null, { text: dTxt }));
      if (showCmd) depGuide.appendChild(dv(ctx, 'dock-guide-cmd', null, { text: cmd, 'data-testid': 'prism-we-install-cmd' }));
      depGuide.appendChild(dv(ctx, 'dock-btn-row', acts));
      vis(depGuide, true);
    };
    const fetchProps = () => wp('we-scene-props-get', { lang }, Q);
    const propsP = inFlightSaveById.get(wid) ? (saveChainById.get(wid) || Promise.resolve()).catch(() => null).then(fetchProps) : fetchProps();
    const envP = Promise.resolve(wp('we-scene-env', {}, Q)).catch(() => null);
    void Promise.all([propsP, envP]).then(([r, envRes]) => {
      if (dead) return;
      paintDepEnv(envRes);
      if (!r || r.ok === false) {
        clr(body);
        const prevErr = lastFlushErrorById.get(wid);
        if (prevErr && Object.keys(dRec.dirty).length) setErrCard(prevErr);
        const kit = ctx.uiKit || G.__agPrismDockUiKit;
        return void body.appendChild(r?.humanError && kit?.createHumanErrorCard ? kit.createHumanErrorCard(ctx, r) : dv(ctx, 'ctrl-desc', null, { text: tx(ctx, 'wpSceneNoProps') }));
      }
      const env = obj(envRes) ? envRes : {}, slotLive = activeSlotMediaType === 'live-scene' && (!activeLiveScene?.workshopId || S(activeLiveScene.workshopId) === wid), envLive = S(env.liveActiveWorkshopId || '') === wid;
      st.wgcReady = B(env.wgcBridgeReady || env.wgcAvailable || r.wgcBridgeReady || r.wgcAvailable || slotLive || envLive);
      st.mode = B(slotLive || envLive || r.engineMode === 'live-wgc') ? 'live-wgc' : 'baked-loop';
      st.cached = B(r.cached); st.propsSource = r.propsSource || 'default'; st.hasWeNativeOverrides = B(r.hasWeNativeOverrides);
      syncModeUi();
      st.defaults = obj(r.defaults) ? { ...r.defaults } : {};
      st.props = normSchema(r.schema || r.properties, st.defaults, lang);
      const rv = obj(r.values) ? r.values : (obj(r.properties) ? r.properties : {});
      st.values = {};
      for (const p of st.props) {
        if (isDisp(p)) continue;
        const v = own(dRec.dirty, p.key) ? dRec.dirty[p.key] : (own(rv, p.key) ? rv[p.key] : (own(st.defaults, p.key) ? st.defaults[p.key] : p.value));
        st.values[p.key] = p.type === 'color' ? normCol(v) : v;
      }
      rst.disabled = !st.props.length; syncSourceUi(); draw();
      const prevErr = lastFlushErrorById.get(wid);
      if (prevErr && Object.keys(dRec.dirty).length) setErrCard(prevErr);
    });
    return panel;
  }

  const isPackReady = (p) => B(p && p.id === DLC_ID && p.installed !== false && !p.corrupted && p.status !== 'corrupted' && p.enabled !== false && p.disabled !== true && p.sleeping !== true && p.status !== 'disabled' && p.status !== 'sleeping');
  const hasSceneDlc = (r) => B(r && ((A(r.packs) && r.packs.some((p) => p?.id === DLC_ID && p.installed && isPackReady(p))) || (!A(r.packs) && A(r.installed) && r.installed.some(isPackReady))));
  const syncSceneDlc = (ctx, ui, onChg) => {
    if (!fn(ctx?.callDock)) return;
    void Promise.resolve(ctx.callDock('dlc-state', {})).then((r) => {
      if (!r || r.ok === false) return;
      const nx = hasSceneDlc(r), ch = ui.sceneDlcInstalled !== nx || !ui.sceneDlcChecked;
      ui.sceneDlcInstalled = nx; ui.sceneDlcChecked = true; if (nx) ui.sceneBannerItem = null; if (ch && onChg) onChg();
    }).catch(() => {});
  };
  function mountSceneSlot(ctx, sec, o) {
    if (!sec || !ctx) return null;
    const old = sec.querySelector?.('[data-testid="prism-wp-we-slot"]');
    if (old) { try { old.__agWePropsDispose?.(); } catch {} old.parentNode?.removeChild?.(old); }
    const host = dv(ctx, 'we-slot-host', null, { 'data-testid': 'prism-wp-we-slot' });
    if (!o.installed && o.bannerItem) renderSceneDlcBanner(host, ctx, { steamItem: o.bannerItem, onInstalled: o.onInstalled, onDismiss: o.onDismiss });
    else if (o.installed) {
      const sid = o.selectedSceneId || (o.src?.kind === 'steam' ? S(o.src.steamId || '') : '');
      const it = sid && A(o.items) ? o.items.find((x) => S(x?.id) === sid && x?.type === 'scene') : null;
      if (it) renderWePropsPanel(host, ctx, { steamItem: it, slotKey: o.slotKey, callWp: o.callWp, activeSlotMediaType: o.activeSlotMediaType, activeLiveScene: o.activeLiveScene });
    }
    if (host.firstChild) { sec.appendChild(host); if (o.scroll && fn(host.scrollIntoView)) try { host.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch {} }
    return host.firstChild ? host : null;
  }
  function renderSceneTab(ct, c, o0) {
    if (!ct || !c) return null;
    const prevSlot = ct.querySelector?.('[data-testid="prism-wp-we-slot"]');
    if (prevSlot?.__agWePropsDispose) { try { prevSlot.__agWePropsDispose(); } catch {} prevSlot.__agWePropsDispose = null; }
    activeDisposer = null;
    const o = obj(o0) ? o0 : {}; clr(ct);
    const h = dv(c, o.installed ? 'we-slot-host wp-scene-flat' : 'we-slot-host wp-scene-flat wp-scene-centered', null, { 'data-testid': 'prism-wp-we-slot', 'data-subtab': 'scene' });
    if (!o.installed) renderSceneDlcBanner(h, c, { steamItem: o.steamItem || null, showDownloadableContent: o.showDownloadableContent !== false, onInstalled: o.onInstalled, centered: true });
    else if (o.steamItem) { renderWePropsPanel(h, c, { steamItem: o.steamItem, slotKey: o.slotKey, callWp: o.callWp, activeSlotMediaType: o.activeSlotMediaType, activeLiveScene: o.activeLiveScene }); activeDisposer = h.__agWePropsDispose || null; }
    else h.appendChild(dv(c, 'empty-state-muted', null, { text: tx(c, 'wpSceneNoActive') }));
    ct.appendChild(h); return h;
  }

  let activeDisposer = null;
  const disposeActive = () => { const f = activeDisposer; activeDisposer = null; try { f?.(); } catch {} };
  const prevMount = mountSceneSlot;
  const getFlushState = (wid) => { const id = S(wid || ''), d = dirtyStateById.get(id); return { dirtyKeys: d ? Object.keys(d.dirty) : [], lastError: lastFlushErrorById.get(id) || null }; };
  const api = Object.freeze({ DLC_ID, hasSceneDlc, syncSceneDlc, evalWeCondition, extractSafeText, hexToWeRgb, weRgbToHex, renderSceneDlcBanner, renderWePropsPanel, renderSceneTab, mountSceneSlot: (c, s, o) => { const h = prevMount(c, s, o); activeDisposer = h?.__agWePropsDispose || null; return h; }, disposeActive, getFlushState });
  G.__agPrismDockWeProps = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismDockWeProps = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
