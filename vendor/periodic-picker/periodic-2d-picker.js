// Obsidian Prism - Standard 2D Periodic Model Picker Controller (v4)
// Adapted from RMvdesi/prism-periodic-console (GPL-3.0); pure DOM: 0 WebGL2, 0 Canvas, 0 continuous rAF
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module && typeof module.exports === 'object') module.exports = api;
  if (root && typeof root === 'object') { root.__agPeriodic2dPicker = api; root.__agPrismPeriodicPickerFactory = api; }
  if (typeof globalThis === 'object' && globalThis) { globalThis.__agPeriodic2dPicker = api; globalThis.__agPrismPeriodicPickerFactory = api; }
  if (typeof window === 'object' && window) { window.__agPeriodic2dPicker = api; window.__agPrismPeriodicPickerFactory = api; }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
  'use strict';

  var HOLD_RING_MS = 110, HOLD_OPEN_MS = 420, HOLD_DRIFT_SQ = 144;
  var SUP_CLICK_MS = 650, SUP_TRAIL_MS = 260, SHORT_VP_H = 360, NARROW_W = 620, XS_W = 480, LOCK_GUARD_MS = 280;
  var THEME_ATTRS = ['data-ag-cs-palette', 'data-ag-cs-theme', 'data-theme', 'data-ag-cs-light-preset', 'data-ag-cs-accent', 'data-ag-cs-corners', 'data-ag-cs-motion', 'data-ag-cs-perf-mode', 'data-ag-cs-ignore-rm', 'data-ag-cs-effort-memory', 'data-ag-cs-lang', 'class'];

  function resolveSibling(rt, key, reqPath) {
    var hs = [rt, typeof globalThis === 'object' ? globalThis : null, typeof window === 'object' ? window : null];
    for (var i = 0; i < hs.length; i += 1) if (hs[i] && typeof hs[i][key] === 'object' && hs[i][key]) return hs[i][key];
    if (typeof require === 'function' && reqPath) { try { var m = require(reqPath); if (m && typeof m === 'object') return m; } catch (e) {} }
    return null;
  }

  var defCat = resolveSibling(null, '__agPeriodicModelCatalog', './model-catalog.js') || {};
  var defBr = resolveSibling(null, '__agPeriodicHostBridge', './host-bridge.js') || {};
  var defOrch = resolveSibling(null, '__agPeriodicOrchLiveBadge', './orch-live-badge.js');
  var defSty = resolveSibling(null, '__agPeriodic2dStyle', './periodic-2d-style.js') || {};
  var defView = resolveSibling(null, '__agPeriodic2dView', './periodic-2d-view.js') || {};
  var defSync = (defView && defView.__sync) || resolveSibling(null, '__agPeriodic2dSync', './periodic-2d-sync.js') || {};

  function mountPeriodicPicker(options) {
    var opts = options && typeof options === 'object' ? options : {};
    var rt = opts.root || (typeof window !== 'undefined' ? window : globalThis);
    var doc = opts.doc || (rt && rt.document) || (typeof document !== 'undefined' ? document : null);
    var cat = resolveSibling(rt, '__agPeriodicModelCatalog', './model-catalog.js') || defCat;
    var br = resolveSibling(rt, '__agPeriodicHostBridge', './host-bridge.js') || defBr;
    var olb = resolveSibling(rt, '__agPeriodicOrchLiveBadge', './orch-live-badge.js') || defOrch;
    var sty = resolveSibling(rt, '__agPeriodic2dStyle', './periodic-2d-style.js') || defSty;
    var vw = resolveSibling(rt, '__agPeriodic2dView', './periodic-2d-view.js') || defView;
    var sy = (vw && vw.__sync) || resolveSibling(rt, '__agPeriodic2dSync', './periodic-2d-sync.js') || defSync;
    var isFn = sy.isFn || function (v) { return typeof v === 'function'; };

    var SLOT_BY_Z = cat.SLOT_BY_Z || new Map(), EXCL_RE = cat.EXCLUDED_FAMILY_RE || br.EXCLUDED_FAMILY_RE;
    var setT = rt && isFn(rt.setTimeout) ? rt.setTimeout.bind(rt) : setTimeout;
    var clrT = rt && isFn(rt.clearTimeout) ? rt.clearTimeout.bind(rt) : clearTimeout;
    var setI = rt && isFn(rt.setInterval) ? rt.setInterval.bind(rt) : typeof setInterval === 'function' ? setInterval : null;
    var clrI = rt && isFn(rt.clearInterval) ? rt.clearInterval.bind(rt) : typeof clearInterval === 'function' ? clearInterval : null;
    var reqRaf = rt && isFn(rt.requestAnimationFrame) ? rt.requestAnimationFrame.bind(rt) : null;
    var cRaf = rt && isFn(rt.cancelAnimationFrame) ? rt.cancelAnimationFrame.bind(rt) : null;

    if (rt && rt.__agPrismPeriodicPicker && isFn(rt.__agPrismPeriodicPicker.destroy)) { try { rt.__agPrismPeriodicPicker.destroy(); } catch (e) {} }
    if (opts.mode === 'off') {
      if (sty.cleanupUiResiduals) sty.cleanupUiResiduals(doc);
      if (br.setHoldTooltipSuppression) br.setHoldTooltipSuppression(doc, false);
      if (br.setOpenTooltipSuppression) br.setOpenTooltipSuppression(doc, false);
      var offApi = {
        __prismPickerMode: 'standard',
        destroy: function () { if (sty.cleanupUiResiduals) sty.cleanupUiResiduals(doc); },
        getStatus: function () { return { status: 'off', mode: 'off', pickerVariant: 'standard', rendererMode: '2d-dom', open: false, orchLatched: false, motionTier: 'off' }; },
        setMode: function (m) { return m === 'on' ? mountPeriodicPicker({ root: rt, doc: doc, mode: 'on', effortMemory: opts.effortMemory }) : offApi; },
        open: function () { return false; }, close: function () {}, isOpen: function () { return false; }, syncBadges: function () {}, onHostTriggerChanged: function () {},
      };
      return offApi;
    }

    var curMode = 'on', dead = false, view = null, closingView = null, closeTm = 0, anchorBtn = null, hostCtx = null;
    var fullEls = [], fullByZ = new Map(), fullAux = [], effAux = [];
    var availEls = [], availByZ = new Map(), orchReg = null, orchOn = false;
    var selZ = null, selAux = null, hovZ = null, hovAux = null;
    var effByZ = new Map(), effByAux = new Map(), comZ = null, comAuxBadge = null, telemetry = null;
    var hold = null, ringOn = false, replaying = false, pendLpBtn = null;
    var supMs = 0, supBtn = null, trailMs = 0, trailBtn = null;
    var badgeTm = 0, lockTm = 0, resizeRaf = 0, pendOpenOff = null, pendVerifyTm = 0;
    var themeObs = null, liveModelMgr = null, rmMql = null, rmHandler = null;
    var cachedW = (rt && Number(rt.innerWidth)) || 1024, cachedH = (rt && Number(rt.innerHeight)) || 800;
    var dLs = [], rLs = [];

    function onD(t, fn, cap) { if (doc && doc.addEventListener) { doc.addEventListener(t, fn, Boolean(cap)); dLs.push([t, fn, Boolean(cap)]); } }
    function onR(t, fn, cap) { if (rt && rt.addEventListener) { rt.addEventListener(t, fn, Boolean(cap)); rLs.push([t, fn, Boolean(cap)]); } }
    function unbind() {
      for (var i = 0; i < dLs.length; i += 1) if (doc && doc.removeEventListener) doc.removeEventListener(dLs[i][0], dLs[i][1], dLs[i][2]);
      for (var j = 0; j < rLs.length; j += 1) if (rt && rt.removeEventListener) rt.removeEventListener(rLs[j][0], rLs[j][1], rLs[j][2]);
      dLs.length = 0; rLs.length = 0;
    }
    function isLock(b) { return isFn(br.isModelTriggerLocked) && Boolean(br.isModelTriggerLocked(b, doc)); }
    function effMemOpts() {
      var v = opts.effortMemory;
      if (v === undefined) {
        try { v = doc && doc.documentElement && isFn(doc.documentElement.getAttribute) ? doc.documentElement.getAttribute('data-ag-cs-effort-memory') : undefined; } catch (e) { v = undefined; }
      }
      return { effortMemory: v };
    }
    function syncHost() {
      try { if (rt && rt.__agPrism && isFn(rt.__agPrism.sync)) rt.__agPrism.sync(); } catch (e) {}
      try { if (rt && rt.__agCodexEffortSliderInstance && isFn(rt.__agCodexEffortSliderInstance.rescan)) rt.__agCodexEffortSliderInstance.rescan(); } catch (e2) {}
    }
    function syncRim() { try { if (rt && isFn(rt.__agPrismRimSync)) rt.__agPrismRimSync(); } catch (e) {} syncHost(); }
    function curMotionTier() { return isFn(sty.resolveEffectiveMotion) ? sty.resolveEffectiveMotion(doc, rt) : 'standard'; }
    function closeDelayMs(tier) { return tier === 'subtle' ? 120 : tier === 'ultra' ? 210 : 175; }
    function cancelResizeRaf() { if (resizeRaf && cRaf) cRaf(resizeRaf); resizeRaf = 0; }
    function flushClosing() {
      if (closeTm) { clrT(closeTm); closeTm = 0; }
      if (closingView) { closingView.destroy(); closingView = null; }
    }
    function readDims(hostNode) {
      var rw = (rt && Number(rt.innerWidth)) || 1024;
      var pw = (hostNode && Number(hostNode.clientWidth)) || rw;
      cachedW = Math.min(rw, pw > 0 ? pw : rw);
      cachedH = (rt && Number(rt.innerHeight)) || 800;
    }

    var badgeStore = olb && isFn(olb.createTriggerBadgeStore)
      ? olb.createTriggerBadgeStore({ readCtx: br.readHostModelContext, root: rt, doc: doc })
      : null;

    var badgeEnv = {
      rt: rt, doc: doc, cat: cat, br: br, vw: vw, sty: sty, olb: olb,
      slotByZ: SLOT_BY_Z, exclRe: EXCL_RE,
      getComZ: function (b) { return badgeStore ? badgeStore.getZ(b || anchorBtn) : comZ; },
      getComAux: function (b) { return badgeStore ? badgeStore.getAux(b || anchorBtn) : comAuxBadge; },
      clearComAux: function (b) { if (badgeStore) badgeStore.clearAux(b || anchorBtn); else comAuxBadge = null; },
      isOpen: function () { return Boolean(view && !dead); },
    };

    function inferOrchBadge(ctx, rawLbl) {
      var z = badgeStore ? badgeStore.getZ(anchorBtn) : comZ;
      return sy.inferOrchBadge(ctx, rawLbl, cat, br, SLOT_BY_Z, z);
    }

    function recomputeAvail() {
      var reg = orchReg || sy.buildOrchestratorRegistry(hostCtx, cat);
      if (!orchOn) {
        availEls = fullEls.slice(); availByZ = new Map(fullByZ);
        effAux = fullAux.map(function (s) { return Object.assign({}, s, { available: Boolean(s.available), orchLocked: false, levels: (s.levels || []).slice() }); });
        return;
      }
      availEls = []; availByZ = new Map();
      for (var i = 0; i < fullEls.length; i += 1) {
        var e = fullEls[i];
        if (!reg.allowedZSet.has(e.slotZ)) continue;
        var cl = Object.assign({}, e, { levels: sy.mergeOrderedLevels(e.levels, reg.plannerByZ.get(e.slotZ), cat) });
        availEls.push(cl); availByZ.set(e.slotZ, cl);
      }
      effAux = fullAux.map(function (s) {
        if (s.id === 'orchestrator') return Object.assign({}, s, { available: Boolean(s.available), orchLocked: false, levels: [] });
        var ok = Boolean(s.available && reg.allowedAuxIdSet.has(s.id));
        return Object.assign({}, s, { available: ok, orchLocked: Boolean(s.available && !ok), levels: ok ? sy.mergeOrderedLevels(s.levels, reg.plannerByAuxId.get(s.id), cat) : (s.levels || []).slice() });
      });
    }

    function ensureOrchSel() {
      if (selZ !== null && availByZ.has(selZ)) return;
      if (selAux !== null && effAux[selAux] && effAux[selAux].id !== 'orchestrator' && effAux[selAux].available) return;
      selAux = null;
      if (availByZ.has(6)) { selZ = 6; return; }
      if (availEls.length) { selZ = availEls[0].slotZ; return; }
      selZ = null;
      for (var i = 0; i < effAux.length; i += 1) if (effAux[i] && effAux[i].id !== 'orchestrator' && effAux[i].available) { selAux = i; return; }
    }

    function scheduleBadgeSync(delayMs, refreshOpen) {
      if (dead || curMode === 'off') return;
      if (refreshOpen) {
        if (badgeTm) clrT(badgeTm);
        badgeTm = setT(function () {
          badgeTm = 0;
          if (!dead && curMode === 'on') { syncBadges(); if (view) { hydrate(anchorBtn); syncView(); } }
        }, Math.max(16, Number(delayMs) || 40));
        return;
      }
      if (badgeTm) return;
      badgeTm = setT(function () {
        badgeTm = 0;
        if (!dead && curMode === 'on') syncBadges();
      }, Math.max(16, Number(delayMs) || 40));
    }

    function syncBadges() {
      if (dead || curMode === 'off' || !doc) return;
      sty.ensureStyles(doc);
      var prof = sty.resolvePrismThemeProfile(doc, rt), btns = br.collectVisibleModelTriggerButtons(doc);
      if (anchorBtn && sy.isConn(doc, anchorBtn) && btns.indexOf(anchorBtn) === -1 && (!isFn(br.isInsideExcludedZone) || !br.isInsideExcludedZone(anchorBtn))) {
        btns.push(anchorBtn);
      }
      for (var i = 0; i < btns.length; i += 1) sy.syncMiniKeycapOnButton(btns[i], prof, badgeEnv);
      if (!liveModelMgr && olb && isFn(olb.createLiveModelObserverManager)) {
        liveModelMgr = olb.createLiveModelObserverManager({
          doc: doc, root: rt, hostBridge: br, isNodeConnectedToDoc: sy.isConn,
          setTimer: setT, clearTimer: clrT,
          isActive: function () { return !dead && curMode === 'on'; },
          scheduleBadgeSync: scheduleBadgeSync,
        });
      }
      if (liveModelMgr) liveModelMgr.ensure(btns);
    }

    function hydrate(btn) {
      hostCtx = br.readHostModelContext(btn, rt, doc);
      var mOpts = hostCtx && Array.isArray(hostCtx.modelOptions) ? hostCtx.modelOptions : [];
      var eIdx = hostCtx ? hostCtx.effortIndex : null;
      var hasOpts = mOpts.length > 0 || (eIdx instanceof Map && eIdx.size > 0);
      var lang = vw.resolveLocale(doc, rt);
      var mEl = hasOpts ? cat.matchGoogleElementModels(mOpts, eIdx) : [];
      fullEls = mEl.slice(); fullByZ = mEl.byZ || new Map();
      var mAux = hasOpts ? cat.matchHostAuxModels(mOpts, eIdx, hostCtx && hostCtx.orchestratorPlanners, { zh: lang === 'zh-CN' || lang === 'zh-TW' }) : [];
      fullAux = (Array.isArray(mAux.allAuxModels) ? mAux.allAuxModels : []).filter(function (s) { return s && s.available && s.id && String(s.id).indexOf('blind-') !== 0; });
      orchReg = sy.buildOrchestratorRegistry(hostCtx, cat);

      var hasOrch = fullAux.some(function (s) { return s.id === 'orchestrator' && s.available; });
      var selOpt = hostCtx && hostCtx.selectedModel, cln = btn ? br.readCleanButtonLabel(btn, false) : '';
      var probe = selOpt || (cln ? { label: cln } : null);
      orchOn = Boolean(hasOrch && probe && /orchestrator|编排|调度器/i.test(String(probe.label || '') + ' ' + String(probe.modelId || '')));
      recomputeAvail();

      selZ = null; selAux = null;
      var matchTarget = function (obj) {
        var p = cat.parseElementModelLabel(obj);
        if (p && availByZ.has(p.slotZ)) { selZ = p.slotZ; if (p.effort) effByZ.set(p.slotZ, p.effort); return; }
        var c = cat.classifyNonElementOption(obj, '');
        for (var i = 0; i < effAux.length; i += 1) {
          if (effAux[i].id !== 'orchestrator' && effAux[i].available && effAux[i].id === c.groupKey) {
            selAux = i; if (c.variantEffort) effByAux.set(i, c.variantEffort); return;
          }
        }
      };
      if (orchOn) { var pm = hostCtx && hostCtx.orchestratorPick && hostCtx.orchestratorPick.model; if (pm) matchTarget(pm); ensureOrchSel(); }
      else if (probe) matchTarget(probe);
      if (selZ === null && selAux === null) {
        if (availByZ.has(6)) selZ = 6;
        else if (availEls.length) selZ = availEls[0].slotZ;
        else { for (var k = 0; k < effAux.length; k += 1) if (effAux[k].id !== 'orchestrator' && effAux[k].available) { selAux = k; break; } }
      }
      telemetry = isFn(br.readHostContextTelemetry) ? br.readHostContextTelemetry(doc, rt, { anchorBtn: btn }) : null;
    }

    function commit() {
      var prevZ = badgeStore ? badgeStore.getZ(anchorBtn) : comZ;
      var prevAux = badgeStore ? badgeStore.getAux(anchorBtn) : comAuxBadge;
      var r = br.syncHostWithActiveState({
        doc: doc, root: rt, activeHostCtx: hostCtx, orchLatched: orchOn, selectedZ: selZ, selectedAuxIndex: selAux,
        availableByZ: availByZ, auxSlots: effAux, fullAuxSlots: fullAux, activeEffortByZ: effByZ, activeEffortByAux: effByAux,
        orchRegistry: orchReg, slotByZ: SLOT_BY_Z, activeCommittedElementZ: prevZ, activeCommittedAuxBadge: prevAux,
        inferOrchCompactBadgeFromHost: inferOrchBadge, anchorBtn: anchorBtn, onAfterCommit: syncBadges,
        effortMemory: effMemOpts().effortMemory,
      });
      if (r) {
        comZ = r.activeCommittedElementZ; comAuxBadge = r.activeCommittedAuxBadge;
        if (badgeStore) badgeStore.set(anchorBtn, comZ, comAuxBadge, br.collectVisibleModelTriggerButtons(doc));
      }
      syncBadges(); syncHost();
    }

    function syncView() {
      if (!view || dead) return;
      view.sync({
        lang: vw.resolveLocale(doc, rt), profile: sty.resolvePrismThemeProfile(doc, rt), motionTier: curMotionTier(),
        availableByZ: availByZ, fullAvailableByZ: fullByZ, effectiveAuxAll: effAux,
        orchLatched: orchOn, selectedZ: selZ, selectedAuxIndex: selAux, hoveredZ: hovZ, hoveredAuxIndex: hovAux,
        telemetry: telemetry, compactTier: cachedW < XS_W ? 'xs' : cachedW < NARROW_W ? 'narrow' : 'wide', shortViewport: cachedH < SHORT_VP_H,
        getEffortForZ: function (z, e) { var lv = br.resolveLevelForElement(e, '', effByZ.get(z) || '', br.getRememberedEffort(rt, doc, e.baseName || e.name, orchOn, effMemOpts())); return lv ? lv.effort : ''; },
        getEffortForAux: function (idx, s) { var lv = br.resolveLevelForAuxSlot(s, '', effByAux.get(idx) || '', br.getRememberedEffort(rt, doc, s.title || s.shortLabel, orchOn, effMemOpts())); return lv ? lv.effort : ''; },
        resolveAuxCode: br.resolveAuxTwoLetterBadgeCode,
        formatOrchElBadge: function (z) { return br.formatOrchElementCompactBadge(z, SLOT_BY_Z.get(z)); },
        formatOrchAuxBadge: br.formatOrchAuxCompactBadge,
      });
    }

    function onElClick(z) {
      if (dead || !view || isLock(anchorBtn)) { if (isLock(anchorBtn)) close(); return; }
      if (!availByZ.has(z)) return;
      if (selZ === z && selAux === null) { close(); return; }
      selZ = z; selAux = null; hovZ = null; hovAux = null;
      commit(); syncView();
      if (view && view.triggerSelectFx) view.triggerSelectFx('cell', z);
    }

    function onAuxClick(idx) {
      if (dead || !view || isLock(anchorBtn)) { if (isLock(anchorBtn)) close(); return; }
      var s = effAux[idx];
      if (!s) return;
      if (s.id === 'orchestrator') {
        if (!s.available) return;
        orchOn = !orchOn; recomputeAvail();
        if (orchOn) ensureOrchSel();
        commit(); syncView();
        if (view && view.triggerSelectFx) view.triggerSelectFx('aux', idx);
        return;
      }
      if (!s.available || s.orchLocked) return;
      if (selAux === idx && selZ === null) { close(); return; }
      selAux = idx; selZ = null; hovZ = null; hovAux = null;
      commit(); syncView();
      if (view && view.triggerSelectFx) view.triggerSelectFx('aux', idx);
    }

    function onEffClick(code) {
      if (dead || !view || isLock(anchorBtn)) return;
      var norm = br.normalizeEffortToken(code);
      if (!norm) return;
      var tZ = hovZ !== null && availByZ.has(hovZ) ? hovZ : selZ;
      var tA = hovAux !== null && effAux[hovAux] && effAux[hovAux].available && effAux[hovAux].id !== 'orchestrator' ? hovAux : selAux;
      if (tZ !== null && availByZ.has(tZ) && hovAux === null) {
        selZ = tZ; selAux = null; effByZ.set(tZ, norm);
        var e = availByZ.get(tZ); br.writeSharedEffortMemory(rt, doc, e.baseName || e.name, norm, orchOn, effMemOpts());
        commit(); syncView();
      } else if (tA !== null && effAux[tA] && effAux[tA].available && effAux[tA].id !== 'orchestrator') {
        selAux = tA; selZ = null; effByAux.set(tA, norm);
        var s = effAux[tA]; br.writeSharedEffortMemory(rt, doc, s.title || s.shortLabel, norm, orchOn, effMemOpts());
        commit(); syncView();
      }
    }

    function stopLock() { if (lockTm && clrI) { clrI(lockTm); lockTm = 0; } }

    function open(btn) {
      if (dead || curMode === 'off' || !doc) return false;
      var trig = btn || br.findFallbackModelTrigger(doc);
      if (isLock(trig)) return false;
      anchorBtn = trig || null; sty.ensureStyles(doc); hydrate(anchorBtn); hovZ = null; hovAux = null;
      var reviving = Boolean(!view && closingView && sy.isConn(doc, closingView.rootEl));
      if (reviving) {
        if (closeTm) { clrT(closeTm); closeTm = 0; }
        view = closingView; closingView = null;
      } else {
        flushClosing();
        if (!view) {
          view = vw.createPeriodic2dView({
            doc: doc, root: rt, catalog: cat, styleApi: sty,
            callbacks: {
              onElementHover: function (z) { if (hovZ !== z || hovAux !== null) { hovZ = z; hovAux = null; syncView(); } },
              onAuxHover: function (i) { if (hovAux !== i || hovZ !== null) { hovAux = i; hovZ = null; syncView(); } },
              onHoverClear: function () { if (hovZ !== null || hovAux !== null) { hovZ = null; hovAux = null; syncView(); } },
              onElementClick: onElClick, onAuxClick: onAuxClick, onEffortClick: onEffClick, onClose: close,
            },
          });
        }
      }
      var m = sy.resolveHost(doc, br, anchorBtn);
      if (!m.host) return false;
      /* Read geometry first, then batch all DOM mutations offline before a single appendChild (0 getComputedStyle reflow) */
      readDims(m.host);
      var freshMount = view.rootEl.parentNode !== m.host;
      view.rootEl.setAttribute('data-in-flow', m.inFlow ? '1' : '0');
      view.rootEl.removeAttribute('data-closing');
      if (view.setPrismReflect) view.setPrismReflect(true);
      syncView();
      view.rootEl.setAttribute('data-open', '1');
      if (freshMount) m.host.appendChild(view.rootEl);
      if (!reviving && view.triggerEnterFx) view.triggerEnterFx();
      if (br.setOpenTooltipSuppression) br.setOpenTooltipSuppression(doc, true);
      if (br.dismissNativeHostMenu) br.dismissNativeHostMenu(hostCtx, doc);
      stopLock();
      if (setI) lockTm = setI(function () { if (dead || !view) stopLock(); else if (isLock(anchorBtn)) close(true); }, LOCK_GUARD_MS);
      syncRim(); return true;
    }

    function close(immediate) {
      stopLock(); cancelResizeRaf(); hovZ = null; hovAux = null;
      if (view) {
        var mTier = curMotionTier();
        if (view.setPrismReflect) view.setPrismReflect(false);
        if (immediate || dead || mTier === 'off') { flushClosing(); view.destroy(); view = null; }
        else {
          flushClosing(); closingView = view; view = null;
          if (closingView.stopFx) closingView.stopFx();
          closingView.rootEl.setAttribute('data-closing', '1'); closingView.rootEl.setAttribute('data-open', '0');
          closeTm = setT(flushClosing, closeDelayMs(mTier));
        }
      } else if (immediate) flushClosing();
      if (br.setOpenTooltipSuppression) br.setOpenTooltipSuppression(doc, false);
      if (br.suppressNativeTooltip) br.suppressNativeTooltip(doc, anchorBtn, false);
      syncRim();
    }

    function cancelHold(willOpen) {
      var p = hold, chk = ringOn || Boolean(p && p.ring);
      if (p) {
        if (p.rTm) clrT(p.rTm); if (p.oTm) clrT(p.oTm);
        if (p.ring) {
          if (isFn(p.ring.remove)) p.ring.remove();
          else {
            if (p.ring.raf && cRaf) cRaf(p.ring.raf);
            if (p.ring.el) sty.safeRemove(p.ring.el);
          }
        }
        hold = null;
      }
      ringOn = false;
      if (chk && doc && doc.querySelectorAll) {
        var rs = doc.querySelectorAll('.ag-pp-hold-ring');
        for (var i = 0; i < rs.length; i += 1) sty.safeRemove(rs[i]);
      }
      if (p) {
        if (br.setHoldTooltipSuppression) br.setHoldTooltipSuppression(doc, false);
        if (!willOpen && !view && br.suppressNativeTooltip) br.suppressNativeTooltip(doc, p.btn, false);
      }
    }

    function armSup(b) { supMs = Date.now() + SUP_CLICK_MS; supBtn = b || null; }
    function armTrail(b) { trailBtn = b || null; trailMs = Date.now() + SUP_TRAIL_MS; }

    function replayNativeClick(btn, meta) {
      if (!btn || !isFn(btn.dispatchEvent) || dead || isLock(btn)) return false;
      var m = meta || {}, cx = Number(m.clientX) || 0, cy = Number(m.clientY) || 0;
      var pid = m.pointerId !== undefined ? m.pointerId : 1;
      var pt = typeof m.pointerType === 'string' && m.pointerType ? m.pointerType : 'mouse';
      supMs = 0; supBtn = null; trailMs = 0; trailBtn = null;

      var ok = false; replaying = true;
      try {
        var b = { bubbles: true, cancelable: true, composed: true, button: 0, clientX: cx, clientY: cy };
        var pB = Object.assign({ pointerId: pid, pointerType: pt, isPrimary: true }, b);
        var mB = Object.assign({ detail: 1 }, b);
        var seq = [
          ['pointer', 'pointerdown', Object.assign({ buttons: 1 }, pB)],
          ['mouse', 'mousedown', Object.assign({ buttons: 1 }, mB)],
          ['pointer', 'pointerup', Object.assign({ buttons: 0 }, pB)],
          ['mouse', 'mouseup', Object.assign({ buttons: 0 }, mB)],
          ['mouse', 'click', Object.assign({ buttons: 0 }, mB)],
        ];
        for (var i = 0; i < seq.length; i += 1) { try { btn.dispatchEvent(sy.mkSynthEvent(doc, rt, seq[i][0], seq[i][1], seq[i][2])); ok = true; } catch (e) {} }
      } finally { replaying = false; }

      armTrail(btn);
      if (!m.wasNativeMenuOpen && typeof Promise === 'function') {
        Promise.resolve().then(function () {
          if (dead || view || !sy.isConn(doc, btn) || sy.isNativeMenuOpen(doc, btn, null)) return;
          var fb = br.readHostModelContext(btn, rt, doc);
          if (fb && isFn(fb.setIsOpen)) { try { fb.setIsOpen(true); } catch (e) {} }
        });
      }
      return ok;
    }

    function isMod(ev) { return dead || curMode === 'off' || !ev || replaying || ev.button !== 0 || ev.ctrlKey || ev.metaKey || ev.altKey || ev.shiftKey; }

    function onDown(ev) {
      if (isMod(ev)) return;
      var tgt = sy.normTarget(ev.target);
      if (view && sy.isIn(view.rootEl, tgt)) return;
      var trig = br.matchModelTriggerButton(tgt, rt, doc);
      if (!trig) { if (view) close(); return; }
      if (isLock(trig)) { cancelHold(false); if (view) close(); return; }
      sy.stopEv(ev); cancelHold(false); pendLpBtn = null; trailMs = 0; trailBtn = null;
      if (br.setHoldTooltipSuppression) br.setHoldTooltipSuppression(doc, true);
      if (br.suppressNativeTooltip) br.suppressNativeTooltip(doc, trig, true);
      var sx = Number(ev.clientX) || 0, sy0 = Number(ev.clientY) || 0;
      var st = {
        btn: trig, wasOpen: Boolean(view), wasNativeMenuOpen: sy.isNativeMenuOpen(doc, trig, view ? view.rootEl : null),
        pid: ev.pointerId !== undefined ? ev.pointerId : 1, pt: typeof ev.pointerType === 'string' && ev.pointerType ? ev.pointerType : 'mouse',
        sx: sx, sy: sy0, lx: sx, ly: sy0, drifted: false, longP: false, ring: null, rTm: 0, oTm: 0,
      };
      hold = st;
      st.rTm = setT(function () {
        if (hold !== st || dead || isLock(trig)) { cancelHold(false); return; }
        st.rTm = 0;
        st.ring = sy.spawnHoldRing(doc, rt, sty, trig, reqRaf, HOLD_OPEN_MS, HOLD_RING_MS);
        if (st.ring) ringOn = true;
      }, HOLD_RING_MS);
      st.oTm = setT(function () {
        if (hold !== st || dead || isLock(trig)) { cancelHold(false); return; }
        st.longP = true; pendLpBtn = trig; cancelHold(true); armSup(trig);
        if (st.wasOpen && trig === anchorBtn) close();
        else {
          if (br.dismissNativeHostMenu) br.dismissNativeHostMenu(br.readHostModelContext(trig, rt, doc), doc);
          open(trig);
        }
      }, HOLD_OPEN_MS);
    }

    function onMouseDown(ev) {
      if (isMod(ev) || (view && sy.isIn(view.rootEl, sy.normTarget(ev.target)))) return;
      var tgt = sy.normTarget(ev.target), nowMs = Date.now();
      if ((hold && sy.isIn(hold.btn, tgt)) || (supMs && nowMs <= supMs && (!supBtn || sy.isIn(supBtn, tgt))) || (trailMs && nowMs <= trailMs && sy.isIn(trailBtn, tgt))) sy.stopEv(ev);
    }

    function onMove(ev) {
      if (!hold || !ev || dead) return;
      var mx = Number(ev.clientX) || 0, my = Number(ev.clientY) || 0;
      hold.lx = mx; hold.ly = my;
      var dx = mx - hold.sx, dy = my - hold.sy;
      if (!hold.drifted && dx * dx + dy * dy >= HOLD_DRIFT_SQ) {
        hold.drifted = true;
        if (hold.rTm) { clrT(hold.rTm); hold.rTm = 0; }
        if (hold.oTm) { clrT(hold.oTm); hold.oTm = 0; }
        if (hold.ring) {
          if (isFn(hold.ring.remove)) hold.ring.remove();
          else {
            if (hold.ring.raf && cRaf) cRaf(hold.ring.raf);
            if (hold.ring.el) sty.safeRemove(hold.ring.el);
          }
          hold.ring = null;
        }
        if (br.setHoldTooltipSuppression) br.setHoldTooltipSuppression(doc, false);
        if (br.suppressNativeTooltip) br.suppressNativeTooltip(doc, hold.btn, false);
      }
    }

    function onUp(ev) {
      if (dead || curMode === 'off' || !ev || replaying || (ev.button !== undefined && ev.button !== 0)) return;
      if (pendLpBtn) {
        var lp = pendLpBtn; pendLpBtn = null; armSup(lp);
        if (!view || !sy.isIn(view.rootEl, sy.normTarget(ev.target))) sy.stopEv(ev);
        return;
      }
      if (!hold) return;
      var st = hold, btn = st.btn;
      if (isLock(btn)) { cancelHold(false); armTrail(btn); if (view) close(); return; }
      var ux = ev.clientX !== undefined ? Number(ev.clientX) || st.sx : st.lx;
      var uy = ev.clientY !== undefined ? Number(ev.clientY) || st.sy : st.ly;
      var dx = ux - st.sx, dy = uy - st.sy, drifted = st.drifted || dx * dx + dy * dy >= HOLD_DRIFT_SQ;
      sy.stopEv(ev); cancelHold(false);
      var inBtn = sy.isIn(btn, sy.normTarget(ev.target));
      if ((!drifted || inBtn) && !st.longP && sy.isConn(doc, btn)) {
        if (view) close(true);
        replayNativeClick(btn, { clientX: ux, clientY: uy, pointerId: ev.pointerId !== undefined ? ev.pointerId : st.pid, pointerType: typeof ev.pointerType === 'string' && ev.pointerType ? ev.pointerType : st.pt, wasNativeMenuOpen: st.wasNativeMenuOpen });
      } else armTrail(btn);
    }

    function onCancel() { pendLpBtn = null; if (hold) { var b = hold.btn; cancelHold(false); armTrail(b); } }

    function onSupClick(ev) {
      if (replaying) return;
      var tgt = sy.normTarget(ev && ev.target);
      if (trailMs) {
        if (Date.now() > trailMs) { trailMs = 0; trailBtn = null; }
        else if (ev && sy.isIn(trailBtn, tgt)) { sy.stopEv(ev); if (ev.type === 'click') { trailMs = 0; trailBtn = null; } return; }
      }
      if (!supMs) { if (ev && ev.type === 'click' && !view) scheduleBadgeSync(60); return; }
      if (Date.now() > supMs) { supMs = 0; supBtn = null; return; }
      if (ev && view && sy.isIn(view.rootEl, tgt)) return;
      sy.stopEv(ev);
      if (ev && ev.type === 'click') { supMs = 0; supBtn = null; }
    }

    function onKey(ev) {
      if (hold) cancelHold(false);
      if (!view || !ev) return;
      if (ev.key === 'Escape') { sy.stopEv(ev); close(); return; }
      if (sy.isEditable(ev, doc, view.rootEl)) return;
    }

    function onResize() {
      if (hold) cancelHold(false);
      if (!view || dead) return;
      if (!reqRaf) { readDims(view.rootEl.parentElement); syncView(); if (view.refreshCursor) view.refreshCursor(true); return; }
      if (resizeRaf) return;
      resizeRaf = reqRaf(function () {
        resizeRaf = 0;
        if (dead || !view) return;
        readDims(view.rootEl.parentElement);
        syncView();
        if (view && view.refreshCursor) view.refreshCursor(true);
      });
    }

    function onEnvChange() {
      if (dead || curMode === 'off') return;
      sty.invalidateComputedThemeCache(doc);
      syncBadges();
      if (view) { readDims(view.rootEl.parentElement); syncView(); }
    }

    function watchTheme() {
      var Obs = (rt && rt.MutationObserver) || (typeof MutationObserver === 'function' ? MutationObserver : null);
      if (Obs && doc && doc.documentElement) {
        if (themeObs) try { themeObs.disconnect(); } catch (e) {}
        themeObs = new Obs(onEnvChange);
        try { themeObs.observe(doc.documentElement, { attributes: true, attributeFilter: THEME_ATTRS }); } catch (e) {}
      }
      if (rt && isFn(rt.matchMedia)) {
        try {
          var mql = rt.matchMedia('(prefers-reduced-motion: reduce)');
          if (mql && isFn(mql.addEventListener)) { rmMql = mql; rmHandler = onEnvChange; mql.addEventListener('change', rmHandler); }
        } catch (e2) {}
      }
    }

    function consumePending() {
      var po = rt && rt.__agPeriodicPendingOpen;
      if (!po || typeof po !== 'object') return;
      try { delete rt.__agPeriodicPendingOpen; } catch (e) { rt.__agPeriodicPendingOpen = null; }
      var dAt = Number(po.pointerDownAt) || 0, age = Date.now() - dAt;
      if (!Number.isFinite(age) || age < 0 || age >= 2500) return;
      if (po.releasedEarly) {
        if (po.trigger && sy.isConn(doc, po.trigger) && !isLock(po.trigger) && !sy.isNativeMenuOpen(doc, po.trigger, null)) {
          var re = po.relEv || {};
          if (pendVerifyTm) clrT(pendVerifyTm);
          pendVerifyTm = setT(function () {
            pendVerifyTm = 0;
            if (dead || view || !sy.isConn(doc, po.trigger) || isLock(po.trigger) || sy.isNativeMenuOpen(doc, po.trigger, null)) return;
            replayNativeClick(po.trigger, { clientX: Number(re.clientX) || 0, clientY: Number(re.clientY) || 0, pointerId: re.pointerId !== undefined ? re.pointerId : 1, pointerType: re.pointerType || 'mouse', wasNativeMenuOpen: false });
          }, 85);
        }
        return;
      }
      if (!po.autoOpen) return;
      if (po.releasedAt) { if (Number(po.releasedAt) - dAt >= 260) try { open(po.trigger || null); } catch (e) {} return; }
      if (!po.trigger || age >= 260 || !doc || !doc.addEventListener) { try { open(po.trigger || null); } catch (e) {} return; }
      var trig = po.trigger, wasOpenAtMount = sy.isNativeMenuOpen(doc, trig, null), done = false, tm = 0;
      var off = function () {
        if (done) return; done = true; if (tm) { clrT(tm); tm = 0; }
        try { doc.removeEventListener('pointerup', onPendUp, true); doc.removeEventListener('pointercancel', off, true); } catch (e) {}
        pendOpenOff = null;
      };
      var onPendUp = function (ev) {
        off();
        if (dead || view || wasOpenAtMount || !sy.isConn(doc, trig) || isLock(trig)) return;
        var cx = ev && ev.clientX !== undefined ? Number(ev.clientX) || 0 : 0, cy = ev && ev.clientY !== undefined ? Number(ev.clientY) || 0 : 0;
        var pid = ev && ev.pointerId !== undefined ? ev.pointerId : 1, pt = ev && typeof ev.pointerType === 'string' && ev.pointerType ? ev.pointerType : 'mouse';
        if (pendVerifyTm) clrT(pendVerifyTm);
        pendVerifyTm = setT(function () {
          pendVerifyTm = 0;
          if (dead || view || !sy.isConn(doc, trig) || isLock(trig) || sy.isNativeMenuOpen(doc, trig, null)) return;
          replayNativeClick(trig, { clientX: cx, clientY: cy, pointerId: pid, pointerType: pt, wasNativeMenuOpen: false });
        }, 85);
      };
      pendOpenOff = off; doc.addEventListener('pointerup', onPendUp, true); doc.addEventListener('pointercancel', off, true);
      tm = setT(function () { if (!done) { off(); if (!dead && curMode === 'on') try { open(trig || null); } catch (e) {} } }, Math.max(16, 260 - age));
    }

    function activate() {
      if (!doc || !doc.documentElement) return;
      doc.documentElement.setAttribute(sty.ROOT_MARKER_ATTR, '1'); sty.ensureStyles(doc);
      onD('pointerdown', onDown, true); onD('mousedown', onMouseDown, true);
      onD('pointermove', onMove, true); onD('pointerup', onUp, true);
      onD('pointercancel', onCancel, true); onD('contextmenu', onCancel, true);
      onD('mouseup', onSupClick, true); onD('click', onSupClick, true);
      onD('keydown', onKey, true); onR('resize', onResize, false);
      watchTheme(); syncBadges();
    }

    function deactivate() {
      if (pendOpenOff) pendOpenOff();
      if (pendVerifyTm) { clrT(pendVerifyTm); pendVerifyTm = 0; }
      cancelHold(false); cancelResizeRaf(); pendLpBtn = null; replaying = false;
      if (badgeTm) { clrT(badgeTm); badgeTm = 0; }
      if (liveModelMgr) liveModelMgr.disconnect();
      if (themeObs) { try { themeObs.disconnect(); } catch (e) {} themeObs = null; }
      if (rmMql && rmHandler && isFn(rmMql.removeEventListener)) { try { rmMql.removeEventListener('change', rmHandler); } catch (e2) {} }
      rmMql = null; rmHandler = null; supMs = 0; supBtn = null; trailMs = 0; trailBtn = null;
      close(true); unbind(); sty.invalidateComputedThemeCache(doc);
      if (badgeStore) badgeStore.reset(); comZ = null; comAuxBadge = null; anchorBtn = null;
      if (sty.cleanupUiResiduals) sty.cleanupUiResiduals(doc);
    }

    var api = {
      __prismPickerMode: 'standard',
      destroy: function () {
        if (dead) return;
        dead = true; curMode = 'off'; deactivate();
        if (rt && rt.__agPrismPeriodicPicker === api) { try { delete rt.__agPrismPeriodicPicker; } catch (e) { rt.__agPrismPeriodicPicker = undefined; } }
      },
      getStatus: function () {
        return { status: dead ? 'destroyed' : curMode === 'on' ? 'active' : 'off', mode: curMode, pickerVariant: 'standard', rendererMode: '2d-dom', motionTier: curMotionTier(), open: Boolean(view && !dead), orchLatched: Boolean(orchOn), selectedZ: selZ, selectedAuxIndex: selAux, availableCount: availEls.length };
      },
      setMode: function (m) {
        if (dead) return api;
        var n = m === 'off' ? 'off' : 'on';
        if (n !== curMode) { curMode = n; if (n === 'off') deactivate(); else activate(); }
        return api;
      },
      open: open, close: close, isOpen: function () { return Boolean(view && !dead); }, syncBadges: syncBadges,
      onHostTriggerChanged: function () { scheduleBadgeSync(40, true); },
    };

    activate();
    if (rt && typeof rt === 'object') { rt.__agPrismPeriodicPicker = api; rt.__agPeriodicFullLoaded = true; consumePending(); }
    return api;
  }

  return Object.assign({ mountPeriodicPicker: mountPeriodicPicker, createPeriodicModelPickerController: mountPeriodicPicker }, defCat, defBr, defSty, defView);
});
