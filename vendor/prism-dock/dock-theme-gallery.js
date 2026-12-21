// Obsidian Prism Dock -- On-Demand Multi-Theme Studio Poster Gallery & Push/Slide Detail Space
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;
  const A = Array.isArray, S = String, Fn = (v) => typeof v === 'function', O = (v) => Boolean(v && typeof v === 'object' && !A(v));
  const POLL_MS = 250, STYLE_ID = 'ag-prism-theme-gallery-css';
  const _st = (fn, ms) => (G.setTimeout || setTimeout)(fn, ms), _ct = (id) => { try { (G.clearTimeout || clearTimeout)(id); } catch {} };
  const isAstraLive = (c) => { try { return Boolean((c?.doc || G.document)?.documentElement?.hasAttribute?.('data-astra-engine')); } catch { return false; } };
  const hasAstra = (c) => { try { const s = c?.state; return Boolean(isAstraLive(c) || s?.dlcState?.astraInstalled || s?.dlc?.astraInstalled || s?.config?.__astraInstalled); } catch { return false; } };
  const keepBasePalette = (p) => (/^(obsidian|warm|claude)$/.test(S(p || '')) ? S(p) : 'obsidian');
  const getMod = (w, gk, rel, fn) => {
    const m = w?.[gk] || G[gk] || null;
    if (m && Fn(m[fn])) return m;
    if (typeof require === 'function') { try { const r = require(rel); if (r && Fn(r[fn])) return r; } catch {} }
    return null;
  };
  const getRm = (w) => getMod(w, '__agPrismThemeReadme', './dock-theme-readme.js', 'renderAstraCard');
  const getCovers = (w) => getMod(w, '__agPrismThemeCovers', './dock-theme-covers.js', 'renderThemeCover');
  const lt = (c, k, v) => { const m = getCovers(c?.win || G.window || G); return Fn(m?.lt) ? m.lt(c, k, v) : S(k || ''); };
  const fmtMb = (b) => `${(Math.max(0, Number(b) || 0) / 1048576).toFixed(1)} MB`;
  const fmtSize = (c, b) => { const f = c?.formatBytes || G.__agPrismDockUiKit?.formatBytes; return Fn(f) ? f(b) : fmtMb(b); };
  const resolveThemeId = (p) => {
    const ex = typeof p?.themeId === 'string' ? p.themeId.trim() : '';
    if (ex) return ex;
    const id = S(p?.id || '').trim();
    return id.startsWith('theme-') && id.length > 6 ? id.slice(6) : id;
  };
  const resolveDark = (c, cfg) => {
    if (Fn(c?.isDark)) { try { const v = c.isDark(); if (typeof v === 'boolean') return v; } catch {} }
    const o = S(cfg?.themeOverride || '').trim();
    if (o === 'dark' || o === 'light') return o === 'dark';
    const st = c?.state || {}, cd = st.resolvedTheme || st.effectiveTheme || st.hostTheme || st.activeTheme || st.theme;
    if (cd === 'light' || cd === 'dark') return cd === 'dark';
    try { const a = (c?.doc || G.document)?.documentElement?.getAttribute?.('data-ag-cs-theme'); if (a === 'light' || a === 'dark') return a === 'dark'; } catch {}
    return true;
  };
  const isWallpaperOn = (c) => {
    const st = c?.state || {}, sw = (c?.store || G.__agPrismDockStore)?.getState?.()?.wallpaper;
    if (st.wallpaper?.config?.enabled || st.wallpaper?.enabled || sw?.config?.enabled || sw?.enabled) return true;
    try {
      const h = (c?.doc || G.document)?.documentElement, l = h?.getAttribute?.('data-ag-wp-live');
      return h?.getAttribute?.('data-ag-prism-wallpaper') === 'on' || l === '1' || l === 'dark' || l === 'light';
    } catch { return false; }
  };
  const ensureGalleryStyle = (c, hostEl) => {
    try {
      const doc = c?.doc || hostEl?.ownerDocument || G.document, css = getCovers(c?.win || G.window || G)?.GAL_CSS || '';
      if (!doc || !css || !Fn(doc.createElement)) return;
      const rn = Fn(hostEl?.getRootNode) ? hostEl.getRootNode() : null;
      const box = (rn && rn !== hostEl && (rn.host || rn.nodeType === 11)) ? rn : (c?.shadow && Fn(c.shadow.appendChild) ? c.shadow : doc.head);
      if (!box || !Fn(box.appendChild)) return;
      let s = (Fn(box.getElementById) ? box.getElementById(STYLE_ID) : null) || (Fn(box.querySelector) ? box.querySelector(`#${STYLE_ID}`) : null);
      if (!s) { s = doc.createElement('style'); s.id = STYLE_ID; s.setAttribute?.('data-ag-prism-owned', '1'); s.textContent = css; box.appendChild(s); }
      else if (s.textContent !== css) s.textContent = css;
    } catch {}
  };
  function elFactory(c) {
    const doc = c?.doc || G.document;
    return (tag, props = null, ...children) => {
      if (Fn(c?.el)) return c.el(tag, props, ...children);
      const node = doc.createElement(tag);
      if (props) {
        for (const [k, v] of Object.entries(props)) {
          if (v === undefined || v === null) continue;
          if (k === 'text') node.textContent = S(v);
          else if (k === 'class') node.className = S(v);
          else if (k === 'style' && O(v)) Object.assign(node.style, v);
          else if (k === 'disabled') { node.disabled = Boolean(v); if (v) node.setAttribute(k, ''); }
          else if (k.startsWith('on') && Fn(v)) node.addEventListener(k.slice(2).toLowerCase(), v);
          else node.setAttribute(k, v === true ? '' : S(v));
        }
      }
      for (const ch of children.flat()) if (ch) node.appendChild(typeof ch === 'string' ? doc.createTextNode(ch) : ch);
      return node;
    };
  }
  function renderThemeGallery(ctx, hostEl, helpers = {}) {
    if (!ctx || !hostEl) return null;
    ensureGalleryStyle(ctx, hostEl);
    const el = elFactory(ctx), win = ctx.win || G.window || G, doc = ctx.doc || hostEl.ownerDocument || G.document;
    const covers = getCovers(win), uS = helpers.uiState || (helpers.uiState = {});
    for (const k of ['busy','uninstalling','progress','error','zipOpen','zipValue','slotReq','slotErr','optInstalled']) uS[k + 'Map'] = uS[k + 'Map'] || {};
    const tL = (k, v) => lt(ctx, k, v);
    const dv = (cls, props, ...kids) => el('div', { class: cls, ...props }, ...kids);
    const sp = (cls, text, props) => el('span', { class: cls, ...(text != null ? { text } : null), ...props });
    const bt = (cls, text, onClick, props) => el('button', { type: 'button', class: cls, text, ...(onClick ? { onClick } : null), ...props });
    const coverLoader = Fn(covers?.createCoverLoader) ? covers.createCoverLoader(ctx, win) : null;
    const pollTimers = new Map();
    let destroyed = false, activeSlotEl = null, activeSlotApi = null, slotReadyBound = false;
    const getCfg = () => ctx.state?.config || ctx.config || {};
    const getCurT = () => S(getCfg().themeId || 'classic').trim() || 'classic';
    const getDlc = () => ctx.state?.dlcState || helpers.dlcState || {};
    const hasAuthDlc = () => Boolean(helpers.dlcState || ctx.state?.dlcState || uS.dlcFetched);
    const showDl = () => getDlc().showDownloadableContent !== false && getCfg().showDownloadableContent !== false;
    const buildThemeMap = () => {
      const ds = getDlc(), curT = getCurT(), auth = hasAuthDlc(), map = new Map();
      for (const p of [...(A(ds.installed) ? ds.installed : []), ...(A(ds.packs) ? ds.packs : [])]) {
        if (p && p.kind === 'theme' && p.id && p.id !== 'lithos-demo') map.set(p.id, { ...(map.get(p.id) || null), ...p });
      }
      for (const [pid, opt] of Object.entries(uS.optInstalledMap)) {
        if (!opt) continue;
        const cur = map.get(pid);
        if (!cur || cur.installed !== true) map.set(pid, { ...(cur || null), ...opt, installed: true, corrupted: false });
      }
      if (!map.has('theme-borealis')) {
        map.set('theme-borealis', { id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '0.1.0-beta.1', installed: !auth && (curT === 'borealis' || curT === 'theme-borealis'), sizeBytes: 0, estimatedBytes: 6300000, removable: true, repoUrl: covers?.DEFAULT_BOREALIS_REPO || 'https://github.com/RMvdesi/prism-borealis-console', preview: ['#D46B43', '#23344D', '#5EC4A6', '#A98EF5'] });
      } else if (!auth) {
        for (const [pid, p] of map.entries()) if (!p.installed && (curT === resolveThemeId(p) || curT === pid)) map.set(pid, { ...p, installed: true });
      }
      return map;
    };
    const findPack = (tid, map = buildThemeMap()) => { for (const p of map.values()) if (resolveThemeId(p) === tid || p.id === tid) return p; return null; };
    const formatErr = (e) => (O(e) ? [e.what, e.why, e.action].filter(Boolean).join(' ') : S(e || ''));
    const notifyErr = (raw, fb) => {
      const c = uS.liveView?.ctx || ctx;
      if (Fn(c?.showHumanError)) c.showHumanError(raw || { code: 'dlc_install_failed' });
      else c?.toast?.(`${lt(c, 'errTitle')}: ${formatErr(fb)}`, 'err');
    };
    const cleanupSlot = () => {
      if (activeSlotApi && Fn(activeSlotApi.unmount) && activeSlotEl) { try { activeSlotApi.unmount(activeSlotEl); } catch {} }
      if (activeSlotEl) try { activeSlotEl.removeAttribute?.('data-slot-mounted'); } catch {}
      activeSlotApi = null; activeSlotEl = null;
    };
    const stopPoll = (pid) => {
      if (pid) { if (pollTimers.has(pid)) { _ct(pollTimers.get(pid)); pollTimers.delete(pid); } return; }
      for (const id of pollTimers.values()) _ct(id);
      pollTimers.clear();
    };
    const unmountAll = () => {
      destroyed = true; stopPoll(); cleanupSlot();
      if (uS.liveView?.hostEl === hostEl) uS.liveView = null;
      try { coverLoader?.revokeAll?.(); } catch {}
      if (slotReadyBound && Fn(win?.removeEventListener)) { win.removeEventListener('ag-prism-theme-slot-ready', onSlotReady); slotReadyBound = false; }
    };
    const applyOptInstalled = (pid, tid, pack, res) => {
      const merged = { ...pack, ...(O(res?.pack) ? res.pack : null), id: pid, kind: 'theme', themeId: tid, installed: true, verified: true, corrupted: false, enabled: true, sizeBytes: Number(res?.sizeBytes || res?.pack?.sizeBytes || pack?.sizeBytes || pack?.estimatedBytes || 0), _optAt: Date.now() };
      uS.optInstalledMap[pid] = merged;
      if (ctx.state) {
        const prev = O(ctx.state.dlcState) ? ctx.state.dlcState : (O(helpers.dlcState) ? helpers.dlcState : {});
        const upsert = (arr) => [...(A(arr) ? arr.filter((x) => x && x.id !== pid) : []), merged];
        ctx.state.dlcState = { ...prev, ok: true, showDownloadableContent: prev.showDownloadableContent !== false, installed: upsert(prev.installed), packs: upsert(prev.packs) };
        uS.dlcEpoch = Number(ctx.state.dlcEpoch || 0);
      }
    };
    const fetchDlc = (force = false) => {
      if (!Fn(ctx.callDock) || uS.dlcPending) return;
      if (!force && (helpers.dlcState || ctx.state?.dlcState || uS.dlcFetched)) return;
      uS.dlcPending = true;
      const pendH = S(ctx.state?.highlightSection || '');
      void Promise.resolve(ctx.callDock('dlc-state', {})).then((r) => {
        uS.dlcPending = false;
        if (r?.ok === true) {
          uS.dlcFetched = true;
          const all = [...(A(r.installed) ? r.installed : []), ...(A(r.packs) ? r.packs : [])], now = Date.now();
          for (const [pid, opt] of Object.entries(uS.optInstalledMap)) {
            if (!opt || all.some((p) => p?.id === pid && p.installed === true) || (opt._optAt && now - opt._optAt > 30000)) delete uS.optInstalledMap[pid];
          }
          if (ctx.state) { ctx.state.dlcState = r; if (pendH && !ctx.state.highlightSection) ctx.state.highlightSection = pendH; }
          if (uS.liveView?.isAlive?.()) uS.liveView.render();
        }
      }, () => { uS.dlcPending = false; });
    };
    const ep = Number(ctx.state?.dlcEpoch || 0);
    if (uS.dlcEpoch !== ep) { uS.dlcEpoch = ep; uS.dlcFetched = false; }
    fetchDlc(false);
    let isDark = resolveDark(ctx, getCfg()), polarity = isDark ? 'dark' : 'light';
    const reqDetail = S(helpers.detailThemeId || ctx.state?.activeSubtab || '').trim().toLowerCase();
    const isValidDetail = (tid) => tid === 'classic' || (tid === 'astra' && hasAstra(ctx)) || Boolean(findPack(tid));
    if (reqDetail && isValidDetail(reqDetail)) { if (uS.detailThemeId !== reqDetail) uS.detailThemeId = reqDetail; }
    else if (reqDetail === '' && uS.detailThemeId && !isValidDetail(uS.detailThemeId)) uS.detailThemeId = '';
    if (uS.detailThemeId === 'astra' && !hasAstra(ctx)) uS.detailThemeId = '';
    const isSynActive = (c = getCfg()) => isAstraLive(ctx) && S(c?.themeId || 'classic').trim() === 'classic' && c?.palette === 'host';
    const exitAstra = () => { const c = getCfg(); return switchTheme('classic', { palette: keepBasePalette(c.palette === 'host' ? c.preAstraPalette : c.palette), preAstraPalette: '' }); };
    const toggleAstra = async () => {
      if (!isAstraLive(ctx) || !Fn(ctx.patchConfig)) return null;
      const curCfg = getCfg(), curT = getCurT(), nextOn = !isSynActive(curCfg);
      const patch = nextOn ? { themeId: 'classic', preAstraPalette: keepBasePalette(curCfg.palette || curCfg.preAstraPalette), palette: 'host' } : { themeId: 'classic', palette: keepBasePalette(curCfg.preAstraPalette), preAstraPalette: '' };
      if (nextOn && curT !== 'classic') cleanupSlot();
      const res = await Promise.resolve(ctx.patchConfig(patch)).catch(() => null);
      if (res !== null) {
        if (ctx.state?.config) Object.assign(ctx.state.config, patch);
        if (nextOn && curT !== 'classic' && Fn(ctx.callDock)) {
          try { const r = await ctx.callDock('dlc-theme-manifest', { themeId: 'classic' }); if (r?.ok && r.manifest && ctx.state) ctx.state.themeManifest = r.manifest; } catch {}
        }
        ctx.toast?.(tL(nextOn ? 'astraEnabledToast' : 'astraDisabledToast'), 'ok');
        redraw();
      }
      return res;
    };
    const switchTheme = async (nextId, extra = null) => {
      if (!Fn(ctx.patchConfig)) return;
      const patch = extra && O(extra) ? { ...extra, themeId: nextId } : { themeId: nextId };
      if (nextId !== getCurT() && uS.detailThemeId !== nextId) cleanupSlot();
      await Promise.resolve(ctx.patchConfig(patch));
      if (ctx.state?.config) Object.assign(ctx.state.config, patch);
      if (Fn(ctx.callDock)) {
        try { const r = await ctx.callDock('dlc-theme-manifest', { themeId: nextId }); if (r?.ok && r.manifest && ctx.state) ctx.state.themeManifest = r.manifest; } catch {}
      }
      if (Fn(ctx.refresh)) ctx.refresh(); else redraw();
    };
    const patchForTheme = (tid, entries) => {
      if (!Fn(ctx.patchConfig) || !O(entries)) return Promise.resolve(null);
      return getCurT() !== tid ? switchTheme(tid, entries) : Promise.resolve(ctx.patchConfig(entries));
    };
    const buildSlotCtx = (tid) => ({
      ...ctx, config: getCfg(), themeId: tid, isPreview: getCurT() !== tid, getThemeId: () => tid,
      getPreset: () => (Fn(ctx.getPreset) ? ctx.getPreset() : (S(getCfg().borealisHomePreset || 'terracotta').trim() || 'terracotta')),
      setPreset: (p) => (Fn(ctx.setPreset) && getCurT() === tid ? ctx.setPreset(p) : patchForTheme(tid, { borealisHomePreset: p })),
      isDark: () => resolveDark(ctx, getCfg()),
      closeDock: () => (Fn(ctx.closeDock) ? ctx.closeDock() : (Fn(ctx.close) ? ctx.close() : undefined)),
      onSlotUnmount: cleanupSlot,
    });
    const mountSlot = (tid, slotEl) => {
      const api = (win?.__agPrismThemeDockSlots || G.__agPrismThemeDockSlots || null)?.[tid];
      if (!api || !Fn(api.mount) || !slotEl) return false;
      if (activeSlotApi === api && activeSlotEl === slotEl) return true;
      cleanupSlot();
      while (slotEl.firstChild) slotEl.removeChild(slotEl.firstChild);
      activeSlotEl = slotEl; activeSlotApi = api;
      try { if (api.mount(slotEl, buildSlotCtx(tid)) !== false) slotEl.setAttribute?.('data-slot-mounted', '1'); } catch {}
      return true;
    };
    const ensureSlot = (tid, slotEl) => {
      if (mountSlot(tid, slotEl)) return true;
      if (!Fn(ctx.callDock) || uS.slotReqMap[tid] || uS.slotErrMap[tid]) return false;
      uS.slotReqMap[tid] = true;
      void Promise.resolve(ctx.callDock('theme-slot-open', { themeId: tid })).then((r) => {
        uS.slotReqMap[tid] = false;
        if (destroyed) return;
        if (r?.ok) {
          uS.slotErrMap[tid] = false;
          if (activeSlotEl && activeSlotEl.getAttribute?.('data-theme-slot-id') === tid && !mountSlot(tid, activeSlotEl)) redraw();
        } else { uS.slotErrMap[tid] = true; redraw(); }
      }, () => { uS.slotReqMap[tid] = false; uS.slotErrMap[tid] = true; if (!destroyed) redraw(); });
      return false;
    };
    const onSlotReady = (ev) => {
      if (destroyed || !activeSlotEl) return;
      const tid = S(ev?.detail?.themeId || uS.detailThemeId || getCurT() || '').trim();
      if (tid && tid !== 'classic' && activeSlotEl.getAttribute?.('data-theme-slot-id') === tid) mountSlot(tid, activeSlotEl);
    };
    if (Fn(win?.addEventListener) && !slotReadyBound) { win.addEventListener('ag-prism-theme-slot-ready', onSlotReady); slotReadyBound = true; }
    if (Fn(ctx.onCleanup)) ctx.onCleanup(unmountAll);
    else if (Fn(ctx.onTabCleanup)) ctx.onTabCleanup(unmountAll);
    const openDetail = (tid) => { uS.detailThemeId = tid; uS.slotErrMap[tid] = false; uS.lastTransition = 'push'; ctx.onSubtabChange?.(tid); redraw(); };
    const closeDetail = () => { uS.detailThemeId = ''; uS.lastTransition = 'pop'; ctx.onSubtabChange?.(''); redraw(); };
    const startPoll = (pid, resumeOnly = false) => {
      if (!Fn(ctx.callDock) || destroyed || !uS.busyMap[pid]) return;
      stopPoll(pid);
      const poll = async () => {
        if (destroyed || !uS.busyMap[pid]) return;
        let done = false;
        try {
          const st = await ctx.callDock('dlc-install-status', { id: pid, packId: pid });
          if (!destroyed && uS.busyMap[pid] && st && st.ok !== false) {
            if (st.phase && st.phase !== 'idle' && st.phase !== 'done') { uS.progressMap[pid] = st; updateProgBar(hostEl, ctx, pid, st); }
            else if (resumeOnly && (st.phase === 'idle' || st.phase === 'done')) done = true;
          }
        } catch {}
        if (done) { stopPoll(pid); uS.busyMap[pid] = false; uS.dlcFetched = false; redraw(); fetchDlc(true); return; }
        if (!destroyed && uS.busyMap[pid]) pollTimers.set(pid, _st(poll, POLL_MS));
      };
      pollTimers.set(pid, _st(poll, POLL_MS));
    };
    const startInstall = async (pack, mode = 'remote', zipPath = '') => {
      const pid = pack.id, tid = resolveThemeId(pack);
      if (uS.busyMap[pid] || !Fn(ctx.callDock)) return;
      uS.busyMap[pid] = true; uS.errorMap[pid] = '';
      uS.progressMap[pid] = { phase: mode === 'zip' ? 'extracting' : 'connecting', receivedBytes: 0, totalBytes: pack.sizeBytes || pack.estimatedBytes || 0, percent: 0 };
      redraw();
      if (mode !== 'zip') startPoll(pid, false);
      let res;
      try {
        res = mode === 'zip'
          ? await ctx.callDock('dlc-import-zip', { zipPath: S(zipPath || '').trim() })
          : await ctx.callDock('dlc-install', { packId: pid, id: pid, ...(mode === 'repair' ? { repair: true, forceRemote: true } : null) });
      } catch (err) { res = { ok: false, error: S(err?.message || 'install_failed') }; }
      finally { stopPoll(pid); uS.busyMap[pid] = false; }
      if (res?.ok) {
        uS.zipOpenMap[pid] = false; uS.errorMap[pid] = '';
        applyOptInstalled(pid, tid, pack, res);
        await switchTheme(tid);
        fetchDlc(true);
      } else {
        uS.errorMap[pid] = res?.humanError || S(res?.error || res?.code || 'dlc_install_failed');
        if (!destroyed) redraw(); else uS.liveView?.render?.();
        notifyErr(res, uS.errorMap[pid]);
      }
    };
    const runUninstall = async (pack) => {
      const pid = pack.id, tid = resolveThemeId(pack), isCur = getCurT() === tid || getCurT() === pid;
      const exec = async () => {
        if (isCur || uS.detailThemeId === tid) cleanupSlot();
        uS.busyMap[pid] = true; uS.uninstallingMap[pid] = true; redraw();
        try {
          const r = await ctx.callDock('dlc-uninstall', { id: pid, packId: pid });
          if (r?.ok !== false) {
            delete uS.optInstalledMap[pid];
            if (uS.detailThemeId === tid) { uS.detailThemeId = ''; ctx.onSubtabChange?.(''); }
            if (ctx.state) { ctx.state.dlcState = null; if (isCur) ctx.state.themeManifest = null; }
            uS.dlcFetched = false;
            ctx.toast?.(ctx.t?.('dock.sys.dlcRemoved') || tL('uninstallBtn'), 'ok');
            ctx.refresh?.();
            return true;
          }
          uS.errorMap[pid] = r?.humanError || S(r?.error || r?.code || 'dlc_uninstall_failed');
          notifyErr(r, uS.errorMap[pid]);
          return false;
        } finally {
          uS.busyMap[pid] = false; uS.uninstallingMap[pid] = false;
          if (!destroyed) redraw(); else uS.liveView?.render?.();
        }
      };
      if (Fn(ctx.openModal) && !helpers.skipModal) {
        ctx.openModal({ title: `${tL('uninstTitle')}: ${pack.name || pid}`, body: tL('uninstActiveHint', { size: fmtSize(ctx, pack.sizeBytes || pack.estimatedBytes || 0) }), confirmText: tL('confirmUninst'), cancelText: ctx.t?.('confirmCancel') || 'Cancel', danger: true, onConfirm: exec });
        return;
      }
      await exec();
    };
    const redraw = () => { if (!destroyed) renderInto(hostEl); };
    const stopEv = (ev) => { ev?.stopPropagation?.(); };
    const hasPoster = (tid, p) => tid === 'classic' || tid === 'borealis' || tid === 'astra' || Boolean(p?.covers || p?.hasCover);
    const mkCoverBox = (tid, opts, pills, pack = null) => {
      const tone = (tid === 'classic' || tid === 'borealis' || tid === 'astra') ? `${tid}-${polarity}` : '';
      const box = dv('pd-theme-cover', { 'data-testid': `pd-theme-cover-${tid}`, ...(tone ? { 'data-cover-tone': tone } : null) });
      const svg = covers?.renderThemeCover?.(doc, { themeId: tid, isDark, ...opts }) || null;
      if (svg) box.appendChild(svg);
      if (coverLoader && hasPoster(tid, pack)) {
        const img = el('img', { class: 'pd-cover-img', alt: '', decoding: 'async', draggable: 'false', 'aria-hidden': 'true', 'data-testid': `pd-theme-poster-${tid}` });
        box.appendChild(img);
        coverLoader.bindImage(box, img, tid, polarity);
      }
      if (pills.length) box.appendChild(dv('pd-cover-badges', null, ...pills));
      return box;
    };
    const bindCardNav = (card, tid) => {
      card.setAttribute('role', 'button'); card.setAttribute('tabindex', '0');
      card.addEventListener('click', () => openDetail(tid));
      card.addEventListener('keydown', (ev) => { if (!ev || ev.isComposing || ev.keyCode === 229) return; if (ev.key === 'Enter' || ev.key === ' ' || ev.code === 'Space') { ev.preventDefault?.(); openDetail(tid); } });
    };
    const buildExtras = (pack, installed, busy) => {
      const pid = pack.id, out = [];
      if (!installed && !showDl()) out.push(el('p', { class: 'ctrl-desc', text: tL('offlineOnlyHint') }));
      if (busy && uS.progressMap[pid]) {
        const st = uS.progressMap[pid];
        out.push(dv('dock-dlc-progress', { 'data-pack-progress': pid, 'data-phase': S(st.phase || 'connecting') },
          dv('telemetry-bar-track', null, dv('telemetry-bar-fill we-prog-fill', { style: { width: `${progPct(st)}%` } })),
          dv('ctrl-desc', { 'data-pack-progress-text': pid, text: progText(ctx, st) })
        ));
      }
      if (uS.errorMap[pid]) out.push(dv('dock-dlc-error', { role: 'alert', 'data-pack-error': pid }, dv('err-what', { text: `${tL('errTitle')}: ${formatErr(uS.errorMap[pid])}` })));
      if (!installed && uS.zipOpenMap[pid] && !busy) {
        const inp = el('input', { type: 'text', class: 'prism-input is-full', value: uS.zipValueMap[pid] || '', placeholder: tL('zipPh'), 'data-theme-zip-input': pid, onClick: stopEv, onInput: (e) => { uS.zipValueMap[pid] = S(e?.target?.value || ''); } });
        out.push(dv('wp-dlc-zip-row', { onClick: stopEv }, inp, bt('btn-subtle', tL('zipApply'), (ev) => { stopEv(ev); void startInstall(pack, 'zip', inp.value); }, { 'data-theme-action': 'zip-apply' })));
      }
      return out;
    };
    const fmtVer = (tid, ver) => (tid === 'borealis' || /-beta\b/i.test(S(ver || ''))) ? 'Beta' : (ver ? `v${ver}` : '');
    const mkVerBadge = (tid, ver) => { const tx = fmtVer(tid, ver); return tx ? sp(`pd-theme-ver${tx === 'Beta' ? ' is-beta' : ''}`, tx) : null; };
    const mkDlBtn = (pack, mode, lblKey, busy, stop, extra) => bt(busy ? 'btn-primary is-loading' : 'btn-primary', busy ? busyBtnText(ctx, uS.progressMap[pack.id]) : tL(lblKey), (ev) => { if (stop) stopEv(ev); void startInstall(pack, mode); }, { ...(busy ? { disabled: true } : null), 'data-pack-btn': pack.id, 'data-theme-action': mode === 'repair' ? 'repair' : 'download', ...extra });
    const renderListView = (wrap) => {
      const cfg = getCfg(), curT = getCurT(), canDl = showDl(), map = buildThemeMap(), aLive = isAstraLive(ctx), aOn = hasAstra(ctx);
      wrap.appendChild(dv('pd-theme-sec-head', null, el('h4', { class: 'pd-theme-sec-title', text: `01 / ${tL('secTitle')}` })));
      const synOn = isSynActive(cfg), cAct = curT === 'classic' && !synOn;
      const cRight = cAct
        ? el('span', { class: 'pd-theme-active-chip', 'data-testid': 'pd-theme-active-classic' }, tL('activeBadge'), sp('pd-theme-active-chev', '\u203a', { 'aria-hidden': 'true' }))
        : bt('btn-primary', tL('enableBtn'), (ev) => { stopEv(ev); void (synOn ? exitAstra() : switchTheme('classic')); }, { 'data-theme-action': 'enable-classic' });
      const cCard = dv(`pd-theme-card is-clickable${cAct ? ' is-active' : ''}`, { 'data-theme-id': 'classic', 'data-testid': 'pd-theme-card-classic' },
        mkCoverBox('classic', { palette: cfg.palette, lightPreset: cfg.lightPreset, darkAuraStyle: cfg.darkAuraStyle, accentTone: cfg.accentTone }, [sp('pd-cover-pill', tL('builtinBadge'))]),
        dv('pd-theme-foot', null,
          dv('pd-theme-meta', null, dv('pd-theme-title-row', null, el('strong', { class: 'pd-theme-name', text: tL('classicName') })), el('p', { class: 'pd-theme-tagline', text: tL('classicTag') })),
          dv('pd-theme-act', null, cRight)
        )
      );
      bindCardNav(cCard, 'classic');
      wrap.appendChild(cCard);
      for (const pack of map.values()) {
        const pid = pack.id, tid = resolveThemeId(pack), src = S(pack.source || ''), isDev = src === 'dev-local', isSA = src === 'standalone';
        const canUn = !isDev && !isSA && pack.removable !== false, inst = pack.installed === true, crp = Boolean(pack.corrupted || pack.status === 'corrupted');
        const act = inst && !crp && !uS.uninstallingMap[pid] && (curT === tid || curT === pid), busy = Boolean(uS.busyMap[pid]);
        const szB = pack.sizeBytes || pack.estimatedBytes || 0, szT = fmtSize(ctx, szB), pills = [], acts = [], dis = busy ? { disabled: true } : null;
        if (isSA) pills.push(sp('pd-cover-pill is-ok', tL('standaloneBadge'), { 'data-testid': 'pd-theme-standalone-badge' }));
        else if (isDev) pills.push(sp('pd-cover-pill', tL('devLocalBadge'), { 'data-testid': 'pd-theme-dev-local-badge' }));
        if (crp) pills.push(sp('pd-cover-pill is-danger', tL('corruptedBadge')));
        else if (!inst && szB > 0) pills.push(sp('pd-cover-pill', szT));
        else if (inst && !act && !isDev && !isSA) pills.push(sp('pd-cover-pill', szB > 0 ? `${tL('installedBadge')} · ${szT}` : tL('installedBadge')));
        if (!inst) {
          if (canDl) acts.push(mkDlBtn(pack, 'remote', uS.errorMap[pid] ? 'retryBtn' : 'downloadEnable', busy, true));
          else acts.push(bt('btn-subtle', tL('importZip'), (ev) => { stopEv(ev); uS.zipOpenMap[pid] = !uS.zipOpenMap[pid]; redraw(); }, { ...dis, 'data-theme-action': 'zip-toggle' }));
        } else if (crp) {
          if (canDl) acts.push(mkDlBtn(pack, 'repair', 'repairBtn', busy, true));
          if (canUn) acts.push(bt('btn-danger-quiet', tL('forceUninst'), (ev) => { stopEv(ev); void runUninstall(pack); }, { ...dis, 'data-theme-action': 'uninstall' }));
        } else if (act) {
          acts.push(el('span', { class: 'pd-theme-active-chip', 'data-testid': `pd-theme-active-${tid}` }, tL('activeBadge'), sp('pd-theme-active-chev', '\u203a', { 'aria-hidden': 'true' })));
        } else {
          acts.push(bt('btn-primary', tL('enableBtn'), (ev) => { stopEv(ev); void switchTheme(tid); }, { ...dis, 'data-theme-action': 'enable' }));
        }
        const ex = buildExtras(pack, inst, busy);
        const card = dv(`pd-theme-card is-clickable${act ? ' is-active' : ''}`, { 'data-pack-id': pid, 'data-theme-id': tid, 'data-testid': `pd-theme-card-${tid}`, ...(src ? { 'data-theme-source': src } : null) },
          mkCoverBox(tid, { borealisHomePreset: cfg.borealisHomePreset, preview: pack.preview }, pills, pack),
          dv('pd-theme-foot', null,
            dv('pd-theme-meta', null, dv('pd-theme-title-row', null, el('strong', { class: 'pd-theme-name', text: pack.name || pid }), mkVerBadge(tid, pack.version)), el('p', { class: 'pd-theme-tagline', text: tid === 'borealis' ? tL('borealisTag') : (pack.tagline || tL('extTag')) })),
            dv('pd-theme-act', null, ...acts)
          ),
          ex.length ? dv('pd-theme-card-extra', null, ...ex) : null
        );
        bindCardNav(card, tid);
        wrap.appendChild(card);
      }
      if (aOn) {
        const aBadge = sp(`pd-cover-pill${aLive ? ' is-ok' : ''}`, tL(aLive ? 'astraExtBadge' : 'astraInactiveBadge'), { 'data-testid': 'prism-astra-badge' });
        const aCard = getRm(win)?.renderAstraCard?.(el, ctx, { synOn, astraLive: aLive, coverBox: mkCoverBox('astra', {}, [aBadge]), bindCardNav, lt, onToggle: () => void toggleAstra() });
        if (aCard) wrap.appendChild(aCard);
      }
    };
    const renderAutoUpdate = () => {
      const K = ctx?.uiKit || G.__agPrismDockUiKit, on = getCfg().themeAutoUpdate !== false;
      const card = el('section', { class: 'pd-theme-update-card', 'data-testid': 'pd-theme-auto-update-card' });
      const row = Fn(K?.toggleRow)
        ? K.toggleRow(ctx, { key: 'themeAutoUpdate', fieldId: 'themeAutoUpdate', title: tL('autoUpdateTitle'), desc: tL('autoUpdateDesc'), checked: on, defaultValue: true, reset: false, testId: 'pd-theme-auto-update-switch', onChange: (nx) => void ctx.patchConfig?.({ themeAutoUpdate: Boolean(nx) }) })
        : dv('ctrl-row', null, dv('ctrl-info', null, sp('ctrl-label', tL('autoUpdateTitle')), sp('ctrl-desc', tL('autoUpdateDesc'))), bt(`dock-switch${on ? ' is-on' : ''}`, '', () => void ctx.patchConfig?.({ themeAutoUpdate: !on }), { role: 'switch', 'aria-checked': on ? 'true' : 'false', 'data-testid': 'pd-theme-auto-update-switch' }));
      if (row) card.appendChild(row);
      return card;
    };
    const renderPackUpdate = (body, pack, isSA) => {
      if (isSA) { body.appendChild(el('p', { class: 'ctrl-desc', text: tL('standaloneHint'), 'data-testid': 'pd-theme-standalone-hint' })); return; }
      if (!showDl() || !pack.updateAvailable || !pack.latestVersion) return;
      const ver = S(pack.latestVersion).replace(/^v/i, ''), busy = Boolean(uS.busyMap[pack.id]);
      body.appendChild(dv('pd-theme-update-card', null, dv('pd-theme-update-banner', { 'data-testid': 'pd-theme-update-banner' }, sp('ctrl-desc', tL('updateAvailHint', { ver })), bt(busy ? 'btn-primary is-loading' : 'btn-primary', busy ? busyBtnText(ctx, uS.progressMap[pack.id]) : tL('updateNowBtn', { ver }), () => void startInstall(pack, 'repair'), { ...(busy ? { disabled: true } : null), 'data-pack-btn': pack.id, 'data-testid': 'pd-theme-update-now' }))));
    };
    const renderDetailView = (wrap, tid) => {
      const cfg = getCfg(), curT = getCurT(), canDl = showDl(), aLive = isAstraLive(ctx), aOn = hasAstra(ctx);
      const isClassic = tid === 'classic', isAstra = tid === 'astra' && aOn, pack = (isClassic || isAstra) ? null : findPack(tid);
      const inst = isClassic || isAstra || Boolean(pack && pack.installed === true), crp = Boolean(pack && (pack.corrupted || pack.status === 'corrupted'));
      const src = S(pack?.source || ''), isDev = src === 'dev-local', isSA = src === 'standalone';
      const canUn = Boolean(pack && inst && !isDev && !isSA && pack.removable !== false);
      const synOn = isSynActive(cfg), isAct = isClassic ? (curT === 'classic' && !synOn) : isAstra ? synOn : Boolean(pack && inst && !crp && (curT === tid || curT === pack.id));
      const busy = Boolean(pack && uS.busyMap[pack.id]), titleText = isClassic ? tL('classicName') : isAstra ? 'Ad Astra' : (pack?.name || tid), dis = busy ? { disabled: true } : null, acts = [];
      if (isAstra) {
      } else if (!inst && pack) {
        if (canDl) acts.push(mkDlBtn(pack, 'remote', uS.errorMap[pack.id] ? 'retryBtn' : 'downloadEnable', busy, false, { 'data-testid': 'pd-theme-detail-download' }));
        acts.push(bt('btn-subtle', tL('importZip'), () => { uS.zipOpenMap[pack.id] = !uS.zipOpenMap[pack.id]; redraw(); }, { ...dis, 'data-theme-action': 'zip-toggle', 'data-testid': 'pd-theme-detail-zip' }));
      } else if (crp && pack) {
        if (canDl) acts.push(mkDlBtn(pack, 'repair', 'repairBtn', busy, false));
        if (canUn) acts.push(bt('btn-danger-quiet', tL('forceUninst'), () => void runUninstall(pack), { ...dis, 'data-theme-action': 'uninstall', 'data-testid': 'pd-theme-detail-uninstall' }));
      } else {
        if (!isAct) acts.push(bt('btn-primary', tL('enableThisBtn'), () => void (isClassic && synOn ? exitAstra() : switchTheme(tid)), { 'data-theme-action': isClassic ? 'enable-classic' : 'enable', 'data-testid': 'pd-theme-detail-enable' }));
        if (canUn) acts.push(bt('btn-danger-quiet', tL('uninstallBtn'), () => void runUninstall(pack), { 'data-theme-action': 'uninstall', 'data-testid': 'pd-theme-detail-uninstall' }));
      }
      const stB = isAstra
        ? sp(`micro-badge${isAct ? ' is-ok' : ''}`, tL(!aLive ? 'astraInactiveBadge' : (isAct ? 'astraOnBtn' : 'astraExtBadge')), { 'data-testid': 'pd-theme-detail-status' })
        : sp(`micro-badge${isAct ? ' is-ok' : ''}`, tL(isAct ? 'activeBadge' : (!inst ? 'notInstalledBadge' : 'previewBadge')), { 'data-testid': 'pd-theme-detail-status' });
      const exB = [];
      if (isSA) exB.push(sp('micro-badge is-ok', tL('standaloneBadge'), { 'data-testid': 'pd-theme-detail-standalone' }));
      if (!inst && pack && (pack.sizeBytes || pack.estimatedBytes)) exB.push(sp('micro-badge', fmtSize(ctx, pack.sizeBytes || pack.estimatedBytes)));
      wrap.appendChild(dv('pd-detail-bar', { 'data-testid': `pd-theme-detail-${tid}`, 'data-theme-detail-id': tid },
        dv('pd-detail-nav', null, bt('pd-detail-back', `\u2190 ${tL('backAll')}`, closeDetail, { 'data-testid': 'pd-theme-detail-back' }), acts.length ? dv('pd-detail-actions', null, ...acts) : null),
        dv('pd-detail-head', null, dv('pd-detail-title-wrap', null, el('h3', { class: 'pd-detail-title', text: titleText }), pack ? mkVerBadge(tid, pack.version) : null, stB, ...exB))
      ));
      const body = dv('pd-detail-body');
      if (isClassic) {
        covers?.renderClassicDetail?.(body, ctx, { isDark, isWallpaperOn: isWallpaperOn(ctx), patchForTheme, colorsTitle: tL('colorsSec'), shapeTitle: tL('shapeSec') });
      } else if (isAstra) {
        getRm(win)?.renderAstraDetail?.(body, el, ctx, { isActive: isAct, astraLive: aLive, coverBox: mkCoverBox('astra', {}, []), lt, onToggle: () => void toggleAstra() });
      } else if (!inst && pack) {
        for (const n of buildExtras(pack, false, busy)) body.appendChild(n);
        body.appendChild(dv('pd-detail-hero', { 'data-testid': `pd-theme-detail-hero-${tid}` }, mkCoverBox(tid, { borealisHomePreset: cfg.borealisHomePreset, preview: pack.preview }, [], pack)));
        const rmCard = Fn(covers?.renderThemeReadmeCard) ? covers.renderThemeReadmeCard(el, ctx, { themeId: tid, pack }) : null;
        if (rmCard) body.appendChild(rmCard);
      } else {
        const isUn = Boolean(pack && uS.uninstallingMap[pack.id]);
        const slotEl = dv('pd-theme-ext-slot is-detail', { 'data-theme-slot-id': tid, 'data-field-id': tid === 'borealis' ? 'borealisHomePreset' : tid, 'data-testid': `pd-theme-detail-slot-${tid}` });
        body.appendChild(slotEl);
        if (isUn) slotEl.appendChild(dv('pd-detail-loading', { text: `${tL('uninstallBtn')}…` }));
        else if (!crp) {
          activeSlotEl = slotEl;
          if (!ensureSlot(tid, slotEl)) {
            if ((tid === 'borealis' && !uS.slotErrMap[tid]) || uS.slotReqMap[tid]) slotEl.appendChild(dv('pd-detail-loading', { text: tL('loadingStudio') }));
            else if (pack) slotEl.appendChild(dv('pd-detail-hero', null, mkCoverBox(tid, { borealisHomePreset: cfg.borealisHomePreset, preview: pack.preview }, [], pack)));
          }
        }
        if (pack) {
          for (const n of buildExtras(pack, true, busy)) body.appendChild(n);
          renderPackUpdate(body, pack, isSA);
          const rmCard = Fn(covers?.renderThemeReadmeCard) ? covers.renderThemeReadmeCard(el, ctx, { themeId: tid, pack }) : null;
          if (rmCard) body.appendChild(rmCard);
        }
      }
      wrap.appendChild(body);
    };
    const renderInto = (container) => {
      isDark = resolveDark(ctx, getCfg()); polarity = isDark ? 'dark' : 'light';
      cleanupSlot();
      while (container.firstChild) container.removeChild(container.firstChild);
      const tr = uS.lastTransition || ''; uS.lastTransition = '';
      const wrap = dv(`pd-theme-gallery${tr === 'push' ? ' is-push' : tr === 'pop' ? ' is-pop' : ''}`, { 'data-testid': 'dock-theme-gallery', 'data-theme-view': uS.detailThemeId ? 'detail' : 'list' });
      container.appendChild(wrap);
      if (uS.detailThemeId) renderDetailView(wrap, uS.detailThemeId);
      else { renderListView(wrap); wrap.appendChild(renderAutoUpdate()); }
    };
    const progPct = (p) => (p?.phase === 'done' || p?.phase === 'verifying' || p?.phase === 'extracting' ? 100 : p?.phase === 'downloading' ? Math.max(0, Math.min(100, +p.percent || 0)) : 0);
    const progText = (c, p) => {
      const ph = p?.phase || 'connecting';
      if (ph === 'downloading') { const r = +p.receivedBytes || 0, t = +p.totalBytes || 0, pc = Math.round(+p.percent || 0); return lt(c, 'phaseDown', { info: t > 0 ? `${fmtMb(r)} / ${fmtMb(t)} (${pc}%)` : `${pc}%` }); }
      return lt(c, ph === 'verifying' ? 'phaseVer' : ph === 'extracting' ? 'phaseExt' : 'phaseConn');
    };
    const busyBtnText = (c, p) => {
      const ph = p?.phase || 'connecting';
      if (ph === 'downloading') return lt(c, 'phaseDown', { info: `${Math.max(0, Math.min(100, Math.round(+p.percent || 0)))}%` });
      return lt(c, ph === 'verifying' ? 'phaseVer' : ph === 'extracting' ? 'phaseExt' : 'phaseConn');
    };
    const updateProgBar = (rootNode, c, pid, st) => {
      const box = rootNode?.querySelector?.(`[data-pack-progress="${pid}"]`);
      if (box) {
        box.setAttribute('data-phase', S(st.phase || 'connecting'));
        const fill = box.querySelector?.('.we-prog-fill'), txt = box.querySelector?.(`[data-pack-progress-text="${pid}"]`);
        if (fill?.style) fill.style.width = `${progPct(st)}%`;
        if (txt) txt.textContent = progText(c, st);
      }
      const bLbl = busyBtnText(c, st);
      for (const b of rootNode?.querySelectorAll?.(`[data-pack-btn="${pid}"]`) || []) if (b) b.textContent = bLbl;
    };
    uS.liveView = { hostEl, ctx, render: redraw, isAlive: () => !destroyed };
    renderInto(hostEl);
    for (const [pid, isBusy] of Object.entries(uS.busyMap)) if (isBusy) startPoll(pid, false);
    if (Fn(ctx.callDock) && showDl()) {
      for (const pack of buildThemeMap().values()) {
        const pid = pack.id;
        if (pack.installed === true || uS.busyMap[pid]) continue;
        void Promise.resolve(ctx.callDock('dlc-install-status', { id: pid, packId: pid })).then((st) => {
          if (destroyed || uS.busyMap[pid] || !st || st.ok === false || !st.phase || st.phase === 'idle' || st.phase === 'done') return;
          uS.busyMap[pid] = true; uS.progressMap[pid] = st; redraw(); startPoll(pid, true);
        }, () => {});
      }
    }
    return { unmount: unmountAll, rerender: redraw };
  }
  const api = { renderThemeGallery, resolveThemeId };
  if (typeof module === 'object' && module.exports) module.exports = api;
  G.__agPrismThemeGallery = api;
  if (typeof window !== 'undefined' && window) window.__agPrismThemeGallery = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
