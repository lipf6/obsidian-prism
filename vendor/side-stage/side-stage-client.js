// Obsidian Prism -- Ch28 Side Stage Media-Routed Visual Capture Controller (vendor/side-stage/side-stage-client.js)
// A1 retired self-built mini pod & duplicate fullscreen pills (yields to native 2.39.0 floating composer & toggle-maximize-pane).
// A2 mounts 1 frameless 26px linear capture icon ONLY on visual surfaces (Browser Hole/iframe/image/SVG/Mermaid/Diff);
// plain-text MD Artifacts stay pure native in strip while startCapture() remains callable on-demand from context menu.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const PORTAL_ID = 'ag-prism-overlay-portal';
  const ROOT_ATTRS = ['data-side-panel-maximized', 'data-has-browser-hole', 'data-has-drawer-browser-hole', 'data-ag-cs-lang'];
  const VISUAL_SEL = 'iframe, canvas, video, .ag-omni-aux-layer, [data-ag-visual-stage], [data-testid="diff-view"], [data-testid="file-diff-accordion-toggle"], [data-testid*="image-preview"], [data-testid*="media-preview"], .mermaid, [data-mermaid], svg.mermaid';
  const NO_TR = [
    ['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
    ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'],
    ['data-ag-no-i18n', '1'], ['data-agi18n-ignore', 'true'], ['data-ag-owned', '1'],
  ];

  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object');
  const stopEv = (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); };
  const markOwned = (el) => { if (isFn(el?.setAttribute)) for (let i = 0; i < NO_TR.length; i++) el.setAttribute(NO_TR[i][0], NO_TR[i][1]); return el; };

  function createSideStageController(opts = {}) {
    const win = opts.win || opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    const getMod = (k, ek) => opts[ek] || win?.[k] || G[k] || null;

    let enabled = opts.enabled !== false && opts.sideStage !== 'off';
    let dead = false;
    let cfg = { language: opts.language || 'auto' };
    let styleEl = null;
    let capBtnEl = null;
    let mainTabBtnEl = null;
    let mainTabStripEl = null;
    let mainTabOnStripClick = null;
    let lastStripTabSig = '';
    let captureCtl = null;
    let basketAcquired = false;
    let wasMaximized = false;
    let observer = null;
    let rootBusUnsub = null;
    let sheetGuardUnsub = null;
    let sheetGuardMo = null;
    let sheetMo = null;
    let observedSheet = null;
    let maxLocalMo = null;
    let maxStripTarget = null;
    let maxBodyTarget = null;
    let pendingVisibleSync = false;
    let visBound = false;
    let syncTimer = 0;
    let syncRaf = 0;

    const getLang = () => {
      const m = getMod('__agPrismSideStageI18n', 'i18n');
      return m?.resolveLang ? m.resolveLang(doc, win, cfg) : 'en';
    };
    const tr = (k, v) => {
      const m = getMod('__agPrismSideStageI18n', 'i18n');
      return m?.t ? m.t(getLang(), k, v) : k;
    };
    const mk = (tag, cls, txt) => {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      if (txt != null) el.textContent = String(txt);
      return el;
    };
    const mkSvg = (name, sz = 15) => {
      if (!isFn(doc?.createElementNS)) return mk('span');
      const icons = getMod('__agPrismSideStageIcons', 'icons') || {};
      const svg = doc.createElementNS(SVG_NS, 'svg');
      for (const [k, v] of [['width', sz], ['height', sz], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.5'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) {
        svg.setAttribute(k, String(v));
      }
      for (const d of icons[name] || ['M12 2v4', 'M12 18v4', 'M2 12h4', 'M18 12h4', 'M12 12m-5 0a5 5 0 1 0 10 0a5 5 0 1 0-10 0']) {
        const p = doc.createElementNS(SVG_NS, 'path');
        p.setAttribute('d', d);
        svg.appendChild(p);
      }
      return svg;
    };

    function ensureStyle() {
      if (dead || !doc?.createElement) return null;
      const css = opts.css || win?.__agPrismSideStageCss || G.__agPrismSideStageCss || '';
      const sid = opts.styleId || win?.__agPrismSideStageStyleId || G.__agPrismSideStageStyleId || 'ag-prism-side-stage-css';
      if (!css) return null;
      let st = isFn(doc.getElementById) ? doc.getElementById(sid) : null;
      if (!st) {
        st = markOwned(doc.createElement('style'));
        st.id = sid;
        st.textContent = css;
        (doc.head || doc.documentElement || doc.body)?.appendChild?.(st);
      } else if (st.textContent !== css) {
        st.textContent = css;
      }
      return (styleEl = st);
    }

    function unmountStyle() {
      const sid = opts.styleId || win?.__agPrismSideStageStyleId || G.__agPrismSideStageStyleId || 'ag-prism-side-stage-css';
      try { (isFn(doc?.getElementById) ? doc.getElementById(sid) : styleEl)?.remove?.(); } catch {}
      styleEl = null;
    }

    function releaseBasket() {
      if (!basketAcquired) return;
      basketAcquired = false;
      try { (opts.basket || win?.__agPrismAnnotationBasket || G.__agPrismAnnotationBasket)?.release?.('side-stage'); } catch {}
    }

    function getBasket() {
      const b = opts.basket || win?.__agPrismAnnotationBasket || G.__agPrismAnnotationBasket || null;
      if (b && !basketAcquired && isFn(b.acquire)) {
        try { b.acquire('side-stage'); basketAcquired = true; } catch {}
      }
      return b;
    }

    function isMaximized() {
      if (!doc?.querySelector) return false;
      const maxEl = doc.querySelector('.agy-sheet[data-side-panel-maximized], [data-side-panel-maximized]');
      if (!maxEl) return false;
      const v = maxEl.getAttribute?.('data-side-panel-maximized');
      return v !== 'false' && v !== '0';
    }

    function hasBrowserHole() {
      if (!doc?.body) return false;
      if (doc.body.getAttribute?.('data-has-browser-hole') === 'true') return true;
      if (doc.body.getAttribute?.('data-has-drawer-browser-hole') === 'true') return true;
      return Boolean(doc.querySelector?.('[data-has-browser-hole="true"], [data-has-drawer-browser-hole="true"]'));
    }

    function isVisualCaptureSurface() {
      if (hasBrowserHole()) return true;
      const auxWb = doc?.querySelector?.('.ag-omni-aux-layer[data-active-mode="workbench"]');
      if (auxWb) return auxWb.getAttribute?.('data-wb-annotatable') === '1';
      const body = doc?.querySelector?.('[data-side-panel-body]');
      if (!body) return false;
      const hits = body.querySelectorAll?.(VISUAL_SEL) || [];
      for (let i = 0; i < hits.length; i++) {
        const n = hits[i];
        if (!n) continue;
        if (n.classList?.contains?.('ag-cs-prism-rim-cv')) continue;
        if (n.getAttribute?.('data-ag-owned') === '1' || n.getAttribute?.('data-ag-artifact-owned') === '1') continue;
        if (n.closest?.('[data-ag-owned="1"], [data-ag-artifact-owned="1"]')) continue;
        return true;
      }
      const artView = body.querySelector?.('[data-testid="artifact-view"]');
      if (artView) return false;
      return Boolean(body.querySelector?.('img'));
    }

    function readPreviewTitle() {
      const sel = doc?.querySelector?.('[data-testid="conversation-row-sidebar"][data-selected="true"]');
      const rawAttr = String(sel?.getAttribute?.('data-title') || '').trim();
      if (rawAttr) return rawAttr.slice(0, 48);
      if (sel) {
        const titleNode = sel.querySelector?.('[data-testid*="title"], .truncate, span:not(:empty)');
        const base = String(titleNode?.textContent || sel.textContent || '')
          .replace(/(?:\s*(?:Ctrl|Cmd|Alt|Shift|Meta|⌘|⌥)\s*\+\s*[\w]+)+\s*$/gi, '')
          .trim();
        if (base) return base.slice(0, 48);
      }
      const dt = String(doc?.title || '').split(' - ')[0].trim();
      return dt ? dt.slice(0, 48) : tr('mainChatFallback');
    }

    function syncCapBtnState() {
      if (!capBtnEl) return;
      const lbl = tr('annotateBtn');
      capBtnEl.setAttribute('title', lbl);
      capBtnEl.setAttribute('aria-label', lbl);
      capBtnEl.setAttribute('aria-pressed', captureCtl?.isOpen?.() ? 'true' : 'false');
    }

    function ensureCaptureCtl() {
      const capMod = getMod('__agPrismSideStageCapture', 'capture');
      if (!capMod?.createCaptureOverlay) return null;
      if (!captureCtl) {
        captureCtl = capMod.createCaptureOverlay({
          win, doc, getLang,
          basket: getBasket(),
          getPreviewTitle: readPreviewTitle,
          onClose: syncCapBtnState,
        });
      }
      return captureCtl;
    }

    function startCapture() {
      if (dead || !doc?.body) return false;
      ensureStyle();
      getBasket();
      const ctl = ensureCaptureCtl();
      if (!ctl) return false;
      const ok = ctl.open();
      syncCapBtnState();
      return ok;
    }

    function closeCapture() {
      if (!captureCtl) return false;
      captureCtl.close();
      syncCapBtnState();
      return true;
    }

    function getSheet() {
      return doc?.querySelector?.('.agy-sheet') || null;
    }

    function isMainTabActive() {
      return getSheet()?.getAttribute?.('data-ag-prism-main-tab') === '1';
    }

    function syncMainTabBtnState() {
      if (!mainTabBtnEl) return;
      const active = isMainTabActive();
      const lbl = tr('mainChatFallback');
      mainTabBtnEl.setAttribute('aria-selected', active ? 'true' : 'false');
      mainTabBtnEl.setAttribute('data-active', active ? '1' : '0');
      mainTabBtnEl.setAttribute('title', lbl);
      mainTabBtnEl.setAttribute('aria-label', lbl);
      const sp = mainTabBtnEl.querySelector?.('.ag-ss-native-tab-lbl');
      if (sp && sp.textContent !== lbl) sp.textContent = lbl;
    }

    function syncSheetHoleAttr(sheet) {
      const sh = sheet || getSheet();
      if (!sh) return false;
      const hole = hasBrowserHole();
      if (hole) sh.setAttribute('data-ag-prism-browser-hole', '1');
      else sh.removeAttribute('data-ag-prism-browser-hole');
      return hole;
    }

    function notifyHoleYield(active) {
      try {
        const panelBody = doc?.querySelector?.('[data-side-panel-body]');
        if (active && doc?.activeElement && panelBody?.contains?.(doc.activeElement)) {
          doc.activeElement.blur?.();
        }
      } catch {}
      try {
        const Ev = win?.Event || G.Event;
        if (isFn(Ev) && isFn(win?.dispatchEvent)) win.dispatchEvent(new Ev('resize'));
      } catch {}
    }

    function setMainTabActive(next) {
      const sheet = getSheet();
      if (!sheet) return false;
      const wasActive = sheet.getAttribute?.('data-ag-prism-main-tab') === '1';
      const hole = syncSheetHoleAttr(sheet);
      if (next) {
        sheet.setAttribute('data-ag-prism-main-tab', '1');
        closeCapture();
        if (hole && !wasActive) notifyHoleYield(true);
      } else {
        sheet.removeAttribute('data-ag-prism-main-tab');
        if (hole && wasActive) notifyHoleYield(false);
      }
      syncMainTabBtnState();
      return isMainTabActive();
    }

    function toggleMainTab() {
      return setMainTabActive(!isMainTabActive());
    }

    function unmountMainTabControl() {
      if (mainTabStripEl && mainTabOnStripClick) {
        try { mainTabStripEl.removeEventListener?.('click', mainTabOnStripClick, true); } catch {}
      }
      mainTabStripEl = null;
      mainTabOnStripClick = null;
      try { mainTabBtnEl?.remove?.(); } catch {}
      mainTabBtnEl = null;
    }

    function unmountStripControls() {
      try { capBtnEl?.remove?.(); } catch {}
      capBtnEl = null;
      unmountMainTabControl();
    }

    function syncMainTabControl(strip) {
      if (!strip) { unmountMainTabControl(); return; }
      const firstTab = strip.querySelector?.('button[data-tab-id], [role="tab"], .agy-aux-tab, [data-ag-vtabs-tab="1"]') || strip.firstElementChild || strip.children?.[0] || null;
      const tabParent = (firstTab && firstTab.getAttribute?.('data-ag-ss-main-tab-btn') !== '1' ? firstTab.parentNode : null) || strip;
      if (!mainTabBtnEl || mainTabBtnEl.parentNode !== tabParent) {
        try { mainTabBtnEl?.remove?.(); } catch {}
        mainTabBtnEl = markOwned(mk('button', 'ag-ss-native-tab'));
        mainTabBtnEl.type = 'button';
        mainTabBtnEl.setAttribute('role', 'tab');
        mainTabBtnEl.setAttribute('data-ag-ss-main-tab-btn', '1');
        mainTabBtnEl.appendChild(mkSvg('chat', 13));
        const lblSpan = mk('span', 'ag-ss-native-tab-lbl', tr('mainChatFallback'));
        mainTabBtnEl.appendChild(lblSpan);
        mainTabBtnEl.addEventListener('click', (e) => { stopEv(e); toggleMainTab(); });
        if (firstTab && firstTab.parentNode === tabParent && firstTab !== mainTabBtnEl && isFn(tabParent.insertBefore)) {
          tabParent.insertBefore(mainTabBtnEl, firstTab);
        } else if (tabParent.firstChild && isFn(tabParent.insertBefore)) {
          tabParent.insertBefore(mainTabBtnEl, tabParent.firstChild);
        } else {
          tabParent.appendChild(mainTabBtnEl);
        }
      }
      if (mainTabStripEl !== strip) {
        if (mainTabStripEl && mainTabOnStripClick) {
          try { mainTabStripEl.removeEventListener?.('click', mainTabOnStripClick, true); } catch {}
        }
        mainTabStripEl = strip;
        mainTabOnStripClick = (e) => {
          const t = e?.target;
          if (t?.closest?.('[data-ag-ss-main-tab-btn="1"]')) return;
          if (t?.closest?.('[data-testid="side-panel-new-tab-button"]') && isMainTabActive()) {
            setMainTabActive(false);
            return;
          }
          const hitTab = t?.closest?.('button[data-tab-id], [role="tab"], .agy-aux-tab, [data-ag-vtabs-tab="1"]');
          if (!hitTab) return;
          const hitBtn = t?.closest?.('button, [role="button"], [role="tab"]');
          if (hitBtn && hitBtn !== hitTab) {
            const lbl = String(hitBtn.getAttribute?.('aria-label') || hitBtn.getAttribute?.('title') || '');
            const tid = String(hitBtn.getAttribute?.('data-testid') || '').toLowerCase();
            if (tid.includes('close') || /close|关闭|關閉|閉じる|닫기|cerrar|fermer|schliessen|kapat|dong|fechar/i.test(lbl)) return;
          }
          if (isMainTabActive()) setMainTabActive(false);
        };
        strip.addEventListener?.('click', mainTabOnStripClick, true);
      }
      const tabs = strip.querySelectorAll?.('button[data-tab-id], [role="tab"]:not([data-ag-ss-main-tab-btn="1"]), .agy-aux-tab, [data-ag-vtabs-tab="1"]') || [];
      let tabSig = String(tabs.length) + ':';
      for (let i = 0; i < tabs.length; i++) {
        const tb = tabs[i];
        if (tb.getAttribute?.('aria-selected') === 'true' || tb.getAttribute?.('data-active') === '1') {
          tabSig += String(tb.getAttribute?.('data-tab-id') || i);
        }
      }
      if (lastStripTabSig && tabSig !== lastStripTabSig && isMainTabActive()) setMainTabActive(false);
      lastStripTabSig = tabSig;
      syncMainTabBtnState();
    }

    function syncStripControls() {
      const strip = doc?.querySelector?.('[data-side-panel-strip]');
      syncMainTabControl(strip);
      const wbHasInlineBtn = Boolean(doc?.querySelector?.('.ag-omni-aux-layer[data-active-mode="workbench"][data-wb-annotatable="1"]'));
      if (!strip || !isVisualCaptureSurface() || wbHasInlineBtn) {
        try { capBtnEl?.remove?.(); } catch {}
        capBtnEl = null;
        return;
      }

      const anchor = strip.querySelector?.('[data-testid="toggle-maximize-pane"]') || strip.querySelector?.('[data-testid="toggle-aux-sidebar"]');
      const targetParent = anchor?.parentNode || strip;

      if (!capBtnEl || capBtnEl.parentNode !== targetParent) {
        try { capBtnEl?.remove?.(); } catch {}
        capBtnEl = markOwned(mk('button', 'ag-ss-icon-btn'));
        capBtnEl.type = 'button';
        capBtnEl.setAttribute('data-ag-ss-act', 'annotate');
        capBtnEl.appendChild(mkSvg('target', 15));
        capBtnEl.addEventListener('click', (e) => {
          stopEv(e);
          if (captureCtl?.isOpen?.()) closeCapture();
          else startCapture();
        });
        if (anchor && anchor.parentNode === targetParent && isFn(targetParent.insertBefore)) {
          targetParent.insertBefore(capBtnEl, anchor);
        } else {
          targetParent.appendChild(capBtnEl);
        }
      }
      syncCapBtnState();
    }

    const getMoCtor = () => win?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);

    function disconnectMaxObserver() {
      if (maxLocalMo) { try { maxLocalMo.disconnect(); } catch {} maxLocalMo = null; }
      maxStripTarget = null;
      maxBodyTarget = null;
    }

    function disconnectSheetObserver() {
      if (sheetMo) { try { sheetMo.disconnect(); } catch {} sheetMo = null; }
      observedSheet = null;
    }

    function onMutationRecords(records) {
      if (dead || !Array.isArray(records)) return;
      for (let i = 0; i < records.length; i++) {
        const t = records[i]?.target;
        if (t && (t.getAttribute?.('data-ag-owned') === '1' || t.closest?.('[data-ag-owned="1"]'))) continue;
        scheduleSync(); return;
      }
    }

    function syncSheetObserver() {
      const MO = getMoCtor();
      const sheet = getSheet();
      if (!MO || !sheet || sheet === doc?.documentElement || sheet === doc?.body) {
        disconnectSheetObserver();
        return;
      }
      if (sheetMo && observedSheet === sheet) return;
      disconnectSheetObserver();
      sheetMo = new MO(onMutationRecords);
      observedSheet = sheet;
      try {
        sheetMo.observe(sheet, { childList: false, subtree: false, attributes: true, attributeFilter: ['data-side-panel-maximized'] });
      } catch {}
    }

    function syncMaxObserver(nowMax) {
      if (!nowMax || dead || !enabled) { disconnectMaxObserver(); return; }
      const MO = getMoCtor();
      if (!MO) return;
      const strip = doc?.querySelector?.('[data-side-panel-strip]') || null;
      const body = doc?.querySelector?.('[data-side-panel-body]') || null;
      if (!strip && !body) { disconnectMaxObserver(); return; }
      if (maxLocalMo && maxStripTarget === strip && maxBodyTarget === body) return;
      disconnectMaxObserver();
      maxLocalMo = new MO(onMutationRecords);
      try { if (strip) maxLocalMo.observe(strip, { childList: true }); } catch {}
      try { if (body) maxLocalMo.observe(body, { childList: true }); } catch {}
      maxStripTarget = strip;
      maxBodyTarget = body;
    }

    function onVisibilityChange() {
      if (dead || doc?.hidden) return;
      if (pendingVisibleSync) {
        pendingVisibleSync = false;
        scheduleSync();
      }
    }

    function syncStageNow() {
      if (dead || !doc) return;
      const nowMax = isMaximized();
      if (!enabled) {
        wasMaximized = false;
        disconnectSheetObserver();
        disconnectMaxObserver();
        setMainTabActive(false);
        getSheet()?.removeAttribute?.('data-ag-prism-browser-hole');
        closeCapture();
        unmountStripControls();
        return;
      }
      syncSheetObserver();
      if (!nowMax) {
        disconnectMaxObserver();
        if (wasMaximized) { setMainTabActive(false); closeCapture(); }
        getSheet()?.removeAttribute?.('data-ag-prism-browser-hole');
        wasMaximized = false;
        unmountStripControls();
        return;
      }
      wasMaximized = true;
      syncSheetHoleAttr();
      ensureStyle();
      getBasket();
      syncStripControls();
      syncMaxObserver(true);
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
            syncStageNow();
          });
        } else syncStageNow();
      }, 48);
    }

    function onSheetGuardMut() {
      if (dead || !enabled) return;
      if (observedSheet && observedSheet.isConnected !== false) return;
      syncSheetObserver();
      if (isMaximized()) scheduleSync();
    }

    function stopObservers() {
      if (rootBusUnsub) { try { rootBusUnsub(); } catch {} rootBusUnsub = null; }
      if (sheetGuardUnsub) { try { sheetGuardUnsub(); } catch {} sheetGuardUnsub = null; }
      if (observer) { try { observer.disconnect(); } catch {} observer = null; }
      if (sheetGuardMo) { try { sheetGuardMo.disconnect(); } catch {} sheetGuardMo = null; }
      disconnectSheetObserver();
      disconnectMaxObserver();
    }

    function startObserver() {
      if (dead || !doc) return;
      if (!visBound && isFn(doc.addEventListener)) {
        try { doc.addEventListener('visibilitychange', onVisibilityChange); visBound = true; } catch {}
      }
      const bus = win?.__agDomBus || win?.__agPrismDomBus || G.__agDomBus || G.__agPrismDomBus || null;
      if (!rootBusUnsub && !observer) {
        if (bus && isFn(bus.subscribe)) {
          try {
            rootBusUnsub = bus.subscribe('side-stage-root', onMutationRecords, {
              doc, win, priority: 'high', observeBody: true,
              observeOptions: { childList: false, subtree: false, attributes: true, attributeFilter: ROOT_ATTRS },
            });
          } catch { rootBusUnsub = null; }
        } else {
          const MO = getMoCtor();
          if (MO && doc.documentElement) {
            observer = new MO(onMutationRecords);
            try {
              observer.observe(doc.documentElement, {
                childList: false, subtree: false, attributes: true, attributeFilter: ROOT_ATTRS,
              });
            } catch {}
          }
        }
      }
      if (!sheetGuardUnsub && !sheetGuardMo) {
        if (bus && isFn(bus.subscribe)) {
          try {
            sheetGuardUnsub = bus.subscribe('side-stage-sheet-guard', onSheetGuardMut, {
              doc, win, priority: 'low', throttleMs: 250,
              observeOptions: { childList: true, subtree: true },
            });
          } catch { sheetGuardUnsub = null; }
        } else {
          const MO = getMoCtor();
          const guardTarget = doc.body || doc.documentElement;
          if (MO && guardTarget) {
            sheetGuardMo = new MO(onSheetGuardMut);
            try { sheetGuardMo.observe(guardTarget, { childList: true, subtree: true }); } catch {}
          }
        }
      }
      syncSheetObserver();
    }

    function sync(nextCfg) {
      if (dead) return;
      if (isObj(nextCfg)) {
        cfg = { ...cfg, ...nextCfg };
        if ('sideStage' in nextCfg) enabled = nextCfg.sideStage !== 'off' && nextCfg.sideStage !== false;
        if ('enabled' in nextCfg) enabled = nextCfg.enabled !== false && nextCfg.enabled !== 'off';
        // sideStageMiniPod retained in schema.cjs for compat; A1 retired self-built pod in favor of native 2.39.0 floating composer.
      }
      if (enabled) { ensureStyle(); startObserver(); syncStageNow(); getBasket()?.refreshUI?.({ lang: getLang() }); }
      else { stopObservers(); setMainTabActive(false); closeCapture(); unmountStripControls(); releaseBasket(); unmountStyle(); }
    }

    function destroy() {
      if (dead) return;
      dead = true; enabled = false; wasMaximized = false; pendingVisibleSync = false;
      setMainTabActive(false);
      getSheet()?.removeAttribute?.('data-ag-prism-browser-hole');
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
      if (syncRaf) { try { win?.cancelAnimationFrame?.(syncRaf); } catch {} syncRaf = 0; }
      if (visBound && isFn(doc?.removeEventListener)) {
        try { doc.removeEventListener('visibilitychange', onVisibilityChange); } catch {}
      }
      visBound = false;
      stopObservers();
      captureCtl?.destroy?.(); captureCtl = null;
      unmountStripControls();
      releaseBasket();
      unmountStyle();
      const pr = isFn(doc?.getElementById) ? doc.getElementById(PORTAL_ID) : null;
      if (pr && !(pr.children && pr.children.length)) try { pr.remove(); } catch {}
    }

    if (doc && enabled) { ensureStyle(); startObserver(); syncStageNow(); }
    return {
      sync, destroy, syncStageNow, isMaximized, hasBrowserHole, isVisualCaptureSurface,
      startCapture, openCapture: startCapture, closeCapture,
      toggleMainTab, isMainTabActive, setMainTabActive,
      getDebugState: () => ({
        enabled, dead, maximized: isMaximized(), browserHole: hasBrowserHole(),
        visualSurface: isVisualCaptureSurface(), hasStripBtn: Boolean(capBtnEl?.isConnected),
        hasMainTabBtn: Boolean(mainTabBtnEl?.isConnected), mainTabActive: isMainTabActive(),
        captureOpen: Boolean(captureCtl?.isOpen?.()),
        usingDomBus: Boolean(rootBusUnsub), hasMaxObserver: Boolean(maxLocalMo),
      }),
    };
  }

  try { G.__agPrismSideStage?.destroy?.(); } catch {}
  const inst = typeof document !== 'undefined' ? createSideStageController() : null;
  const api = inst ? Object.assign(inst, { createSideStageController }) : { createSideStageController };
  G.__agPrismSideStage = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismSideStage = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
