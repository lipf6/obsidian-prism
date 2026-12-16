// Obsidian Prism -- Ch16 Per-Turn Footer Bar ([Turn Diff] / [...]) (vendor/context-menu/context-menu-turn-bar.js)
// Zero polling (MutationObserver + rAF), conditional [Turn Diff] only when turn modified files, upward 16px [...] menu.
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const TOOLBAR_SEL = '[data-testid="cascade-system-message-toolbar"]';
  const TURN_SCOPE_SEL = '[data-testid="conversation-turn"], [data-turn-index], [data-ag-cf-turn="1"], [data-message-id]';
  const PORTAL_ID = 'ag-prism-overlay-portal';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const NO_TR = [['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'], ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', '1'], ['data-agi18n-ignore', 'true'], ['data-ag-owned', '1']];
  const FILE_EDIT_TOOL_RE = /(?:edit|write|create|replace|code_?action|patch|apply_diff|multi_replace|delete_file)/i;

  const ICONS = {
    turnDiff: ['M7 16V4m0 0L3 8m4-4l4 4', 'M17 8v12m0 0l4-4m-4 4l-4-4'],
    more: [],
    share: ['M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7', 'M16 6l-4-4-4 4', 'M12 2v13'],
    md: ['M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z', 'M14 2v6h6', 'M8 13h8', 'M8 17h5'],
    btw: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
  };

  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object');
  const stopEv = (e) => { e?.preventDefault?.(); e?.stopPropagation?.(); };
  const markOwned = (el) => { if (isFn(el?.setAttribute)) for (let i = 0; i < NO_TR.length; i++) el.setAttribute(NO_TR[i][0], NO_TR[i][1]); return el; };

  function mkSvg(doc, name, sz = 14) {
    if (!isFn(doc?.createElementNS)) return doc.createElement('span');
    const svg = doc.createElementNS(SVG_NS, 'svg');
    for (const [k, v] of [['width', sz], ['height', sz], ['viewBox', '0 0 24 24'], ['fill', 'none'], ['stroke', 'currentColor'], ['stroke-width', '1.65'], ['stroke-linecap', 'round'], ['stroke-linejoin', 'round'], ['aria-hidden', 'true']]) {
      svg.setAttribute(k, String(v));
    }
    if (name === 'more') {
      for (const cx of ['5', '12', '19']) {
        const c = doc.createElementNS(SVG_NS, 'circle');
        c.setAttribute('cx', cx); c.setAttribute('cy', '12'); c.setAttribute('r', '1.6');
        c.setAttribute('fill', 'currentColor'); c.setAttribute('stroke', 'none');
        svg.appendChild(c);
      }
      return svg;
    }
    for (const d of ICONS[name] || []) {
      const p = doc.createElementNS(SVG_NS, 'path');
      p.setAttribute('d', d);
      svg.appendChild(p);
    }
    return svg;
  }

  function stepHasFileEdit(step) {
    if (!isObj(step)) return false;
    const val = isObj(step.value) ? step.value : step;
    if (step.codeAction || val.codeAction || step.fileDiff || val.fileDiff || step.unifiedDiff || val.unifiedDiff) return true;
    const ds = step.diffStats || val.diffStats || step.stats || val.stats;
    if (isObj(ds) && ((Number(ds.additions ?? ds.linesAdded) || 0) > 0 || (Number(ds.deletions ?? ds.linesRemoved) || 0) > 0)) return true;
    if (Array.isArray(step.modifiedFiles) && step.modifiedFiles.length > 0) return true;
    if (Array.isArray(val.modifiedFiles) && val.modifiedFiles.length > 0) return true;
    const kind = String(step.type || step.case || step.toolName || val.toolName || val.name || '');
    if (FILE_EDIT_TOOL_RE.test(kind)) return true;
    return false;
  }

  function hasTurnFileChanges(toolbarEl, win) {
    if (!toolbarEl) return false;
    const bridge = win?.__agPrismHostLsBridge || G.__agPrismHostLsBridge;
    const meta = bridge?.readTurnMeta ? bridge.readTurnMeta(toolbarEl) : null;
    if (Array.isArray(meta?.steps) && meta.steps.some(stepHasFileEdit)) return true;
    const turnRoot = toolbarEl.closest?.(TURN_SCOPE_SEL) || toolbarEl.parentElement;
    if (turnRoot?.querySelector) {
      if (turnRoot.querySelector('[data-testid="diff-line-count"], [data-ag-diff-chip="1"], [data-testid="changed-files-card"], [data-ag-diff-uri]')) return true;
    }
    return false;
  }

  function extractTurnSnapshots(toolbarEl, doc) {
    const scope = toolbarEl?.closest?.('[data-testid="conversation-view"]') || doc;
    const turnEl = toolbarEl?.closest?.(TURN_SCOPE_SEL) || toolbarEl?.parentElement;
    const turns = [];
    let currentIdx = -1;
    const nodes = scope?.querySelectorAll?.('[data-testid="user-message-bubble"], [data-testid="user-message"], [data-testid="planner-response-text"], [data-testid="agent-response"], [data-testid="assistant-message"]') || [];
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i], tid = String(n.getAttribute?.('data-testid') || '');
      const text = String(n.textContent || '').trim();
      if (!text) continue;
      const role = tid.includes('user') ? 'user' : 'assistant';
      const idx = turns.length;
      turns.push({ role, text, el: n });
      if (turnEl && (turnEl === n || turnEl.contains?.(n) || n.contains?.(toolbarEl))) currentIdx = idx;
    }
    if (!turns.length && turnEl) {
      const txt = String(turnEl.textContent || '').trim();
      if (txt) { turns.push({ role: 'assistant', text: txt, el: turnEl }); currentIdx = 0; }
    }
    return { turns, currentIdx: currentIdx >= 0 ? currentIdx : Math.max(0, turns.length - 1) };
  }

  function createTurnBarController(opts = {}) {
    const win = opts.win || opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.doc || opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    const i18n = opts.i18n || win?.__agPrismContextMenuI18n || G.__agPrismContextMenuI18n || null;
    const share = opts.share || win?.__agPrismContextMenuShareCard || win?.__agPrismContextMenuShare || G.__agPrismContextMenuShare || null;
    const zones = opts.zones || win?.__agPrismContextMenuZones || G.__agPrismContextMenuZones || null;
    const getLang = isFn(opts.getLang) ? opts.getLang : () => (i18n?.resolveLang ? i18n.resolveLang(doc, win, opts.config) : 'en');
    const tr = (k, v) => (i18n?.t ? i18n.t(getLang(), k, v) : k);
    const onToast = isFn(opts.onToast) ? opts.onToast : () => {};
    const triggerBtw = isFn(opts.triggerBtw) ? opts.triggerBtw : (txt) => win?.__agPrismContextMenu?.triggerBtw?.(txt);

    let dead = false, observer = null, busUnsub = null, syncTimer = 0, syncRaf = 0;
    let pendingHiddenSync = false, fullScanPending = false, visBound = false;
    let activeMenu = null, activeTrigger = null, menuUnsubs = [];
    const dirtyToolbars = new Set();

    const mk = (tag, cls, txt) => {
      const el = doc.createElement(tag);
      if (cls) el.className = cls;
      if (txt != null) el.textContent = String(txt);
      return el;
    };

    function ensurePortal() {
      if (!doc?.body || !isFn(doc.createElement)) return null;
      let p = (isFn(doc.getElementById) ? doc.getElementById(PORTAL_ID) : null) || doc.body.querySelector?.('#' + PORTAL_ID);
      if (!p) {
        p = markOwned(doc.createElement('div'));
        p.id = PORTAL_ID; p.setAttribute('id', PORTAL_ID);
        if (p.style) p.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:9990;contain:layout style';
        doc.body.appendChild(p);
      }
      return p;
    }

    function closeMenu() {
      while (menuUnsubs.length) try { menuUnsubs.pop()(); } catch {}
      try { activeMenu?.remove?.(); } catch {}
      activeMenu = null;
      if (activeTrigger) { try { activeTrigger.setAttribute('aria-expanded', 'false'); } catch {} activeTrigger = null; }
    }

    function openUpwardMenu(toolbarEl, triggerBtn) {
      if (dead || !doc?.body) return null;
      if (activeMenu && activeTrigger === triggerBtn) { closeMenu(); return null; }
      closeMenu();
      try {
        const CE = win?.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null);
        win?.dispatchEvent?.(CE ? new CE('ag-prism:ctx-open', { detail: { source: 'turn-bar' } }) : { type: 'ag-prism:ctx-open', detail: { source: 'turn-bar' } });
      } catch {}

      const portal = ensurePortal();
      if (!portal) return null;
      const lang = getLang();
      const { turns, currentIdx } = extractTurnSnapshots(toolbarEl, doc);
      const curTurn = turns[currentIdx] || null;
      const shareMod = share || win?.__agPrismContextMenuShareCard || win?.__agPrismContextMenuShare || null;

      const menu = markOwned(mk('div', 'ag-cs-ctx-menu'));
      menu.setAttribute('role', 'menu');
      menu.setAttribute('data-ag-prism-ctx-menu', '1');
      menu.setAttribute('data-ag-turn-menu', '1');
      menu.setAttribute('data-ag-ctx-dir', 'up');
      menu.setAttribute('data-ag-cs-prism-box', '1');
      menu.setAttribute('data-ag-cs-prism-reflect', 'bottom');
      menu.tabIndex = -1;

      const addRow = (id, iconName, label, onClick) => {
        const btn = mk('button', 'ag-cs-ctx-item');
        btn.type = 'button';
        btn.setAttribute('role', 'menuitem');
        btn.setAttribute('data-ctx-action', id);
        btn.appendChild(mkSvg(doc, iconName, 15));
        btn.appendChild(mk('span', 'ag-cs-ctx-lbl', label));
        btn.addEventListener('click', (ev) => { stopEv(ev); closeMenu(); onClick(); });
        menu.appendChild(btn);
      };

      addRow('shareCard', 'share', tr('shareCard'), () => {
        if (!turns.length) { onToast(tr('noTurnsToast'), 'warn'); return; }
        shareMod?.openShareCardModal?.({ doc, win, lang, turns, initialSelectedIndices: [currentIdx], onToast });
      });
      addRow('exportMarkdown', 'md', tr('exportMarkdown'), async () => {
        const md = shareMod?.exportTurnsToMarkdown ? shareMod.exportTurnsToMarkdown(curTurn ? [curTurn] : turns, { lang }) : (curTurn?.text || '');
        if (!md) { onToast(tr('noTurnsToast'), 'warn'); return; }
        try { await win?.navigator?.clipboard?.writeText?.(md); onToast(tr('exportedMdToast'), 'ok'); }
        catch { onToast(tr('copyFailedToast'), 'warn'); }
      });
      addRow('btwTurn', 'btw', tr('btwTurn'), () => { triggerBtw(curTurn?.text?.slice(0, 1200) || ''); });

      const ar = triggerBtn.getBoundingClientRect?.() || { left: 120, top: 400, right: 146, bottom: 426 };
      portal.appendChild(menu);
      const mr = menu.getBoundingClientRect?.() || { width: 236, height: 168 };
      const vw = Number(win?.innerWidth) || 1280, vh = Number(win?.innerHeight) || 800;
      const mw = mr.width > 0 ? mr.width : 236, mh = mr.height > 0 ? mr.height : 168;
      const left = Math.max(8, Math.min(ar.left, vw - mw - 8));
      const topUp = ar.top - mh - 6;
      const top = topUp >= 8 ? topUp : Math.min(vh - mh - 8, (ar.bottom || ar.top + 26) + 6);
      if (menu.style) { menu.style.left = Math.round(left) + 'px'; menu.style.top = Math.round(top) + 'px'; }

      activeMenu = menu;
      activeTrigger = triggerBtn;
      triggerBtn.setAttribute('aria-expanded', 'true');
      try { win?.__agPrismRim?.mountNewBoxes?.(); } catch {}

      const onDown = (ev) => {
        const t = ev?.target;
        if (t && (activeMenu?.contains?.(t) || triggerBtn.contains?.(t))) return;
        closeMenu();
      };
      const onKey = (ev) => { if (ev?.key === 'Escape') { stopEv(ev); closeMenu(); } };
      const onOther = (ev) => { if (ev?.detail?.source !== 'turn-bar') closeMenu(); };
      for (const [tgt, evName, fn, opt] of [
        [doc, 'mousedown', onDown, true], [doc, 'keydown', onKey, true],
        [win, 'blur', closeMenu, false], [win, 'resize', closeMenu, false],
        [win, 'ag-prism:ctx-open', onOther, false],
      ]) {
        if (isFn(tgt?.addEventListener)) {
          tgt.addEventListener(evName, fn, opt);
          menuUnsubs.push(() => { try { tgt.removeEventListener?.(evName, fn, opt); } catch {} });
        }
      }
      return menu;
    }

    function resolveToolbarMount(toolbarEl) {
      const kids = toolbarEl?.children;
      if (kids && kids.length) {
        for (let i = 0; i < kids.length; i++) {
          const ch = kids[i];
          if (!ch || ch.tagName !== 'DIV' || ch.getAttribute?.('data-ag-owned') === '1') continue;
          const cls = typeof ch.className === 'string' ? ch.className : '';
          if (/\bflex\b/.test(cls) && !/\bflex-col\b/.test(cls)) {
            const tsSpan = [...(ch.children || [])].find((n) => n && n.tagName === 'SPAN' && !n.getAttribute?.('data-ag-owned'));
            return { host: ch, before: tsSpan || null };
          }
        }
      }
      return { host: toolbarEl, before: null };
    }

    const settledBars = new WeakMap();

    function syncToolbar(toolbarEl) {
      if (dead || !toolbarEl || toolbarEl.isConnected === false) return;
      const { host, before } = resolveToolbarMount(toolbarEl);
      let diffBtn = toolbarEl.querySelector?.('[data-ag-turn-act="turn-diff"]');
      let moreBtn = toolbarEl.querySelector?.('[data-ag-turn-act="more"]');
      const turnNode = toolbarEl.closest?.(TURN_SCOPE_SEL) || toolbarEl.parentElement;
      const sig = String(getLang() || 'en') + ':' + Boolean(diffBtn && diffBtn.parentNode === host) + ':' + Boolean(moreBtn && moreBtn.parentNode === host) + ':' + (turnNode?.children?.length || 0);
      if (settledBars.get(toolbarEl) === sig && moreBtn) return;
      const hasDiff = hasTurnFileChanges(toolbarEl, win);

      const mountNode = (node, ref) => {
        if (ref && ref.parentNode === host && isFn(host.insertBefore)) host.insertBefore(node, ref);
        else if (before && before.parentNode === host && isFn(host.insertBefore)) host.insertBefore(node, before);
        else host.appendChild(node);
      };

      if (hasDiff) {
        if (!diffBtn) {
          diffBtn = markOwned(mk('button', 'ag-cs-turn-diff-btn'));
          diffBtn.type = 'button';
          diffBtn.setAttribute('data-ag-turn-act', 'turn-diff');
          diffBtn.setAttribute('title', tr('openTurnDiff'));
          diffBtn.setAttribute('aria-label', tr('openTurnDiff'));
          diffBtn.appendChild(mkSvg(doc, 'turnDiff', 13));
          diffBtn.appendChild(mk('span', '', tr('turnDiffBtn')));
          diffBtn.addEventListener('click', (ev) => {
            stopEv(ev);
            const bridge = win?.__agPrismHostLsBridge || G.__agPrismHostLsBridge;
            const meta = bridge?.readTurnMeta ? bridge.readTurnMeta(toolbarEl) : null;
            const zMod = zones || win?.__agPrismContextMenuZones || G.__agPrismContextMenuZones;
            const turnEl = toolbarEl.closest?.(TURN_SCOPE_SEL) || toolbarEl.parentElement;
            if (zMod?.openTurnAllDiffs) {
              zMod.openTurnAllDiffs({ target: toolbarEl, turnEl, cascadeId: meta?.cascadeId || null, stepIndex: meta?.stepIndex ?? null }, { doc, win, onToast });
            } else {
              const chips = turnEl?.querySelectorAll?.('[data-ag-diff-chip="1"]:not([data-ag-inline-diff-open="1"])') || [];
              for (let i = 0; i < chips.length; i++) chips[i].click?.();
            }
          });
          mountNode(diffBtn, moreBtn);
        } else {
          if (diffBtn.parentNode !== host) mountNode(diffBtn, moreBtn);
          diffBtn.setAttribute('title', tr('openTurnDiff'));
          diffBtn.setAttribute('aria-label', tr('openTurnDiff'));
          const lbl = diffBtn.querySelector?.('span');
          if (lbl) lbl.textContent = tr('turnDiffBtn');
        }
      } else if (diffBtn) {
        try { diffBtn.remove(); } catch {}
      }

      if (!moreBtn) {
        moreBtn = markOwned(mk('button', 'ag-cs-turn-more-btn'));
        moreBtn.type = 'button';
        moreBtn.setAttribute('data-ag-turn-act', 'more');
        moreBtn.setAttribute('aria-haspopup', 'menu');
        moreBtn.setAttribute('aria-expanded', 'false');
        moreBtn.setAttribute('title', tr('moreActions'));
        moreBtn.setAttribute('aria-label', tr('moreActions'));
        moreBtn.appendChild(mkSvg(doc, 'more', 15));
        moreBtn.addEventListener('click', (ev) => { stopEv(ev); openUpwardMenu(toolbarEl, moreBtn); });
        mountNode(moreBtn, null);
      } else {
        if (moreBtn.parentNode !== host) mountNode(moreBtn, null);
        moreBtn.setAttribute('title', tr('moreActions'));
        moreBtn.setAttribute('aria-label', tr('moreActions'));
      }
      settledBars.set(toolbarEl, String(getLang() || 'en') + ':' + Boolean(hasDiff) + ':' + Boolean(moreBtn && moreBtn.parentNode === host) + ':' + (turnNode?.children?.length || 0));
    }

    function syncNow(targetList) {
      if (dead || !doc?.querySelectorAll) return;
      let cf;
      try { cf = (win?.__agPrism || G.__agPrism)?.getState?.()?.cfg?.codexFlow; } catch {}
      if (cf === 'off' || cf === false) {
        closeMenu();
        dirtyToolbars.clear();
        fullScanPending = false;
        try { doc.querySelectorAll('[data-ag-turn-act]')?.forEach?.((n) => n.remove()); } catch {}
        return;
      }
      if (Array.isArray(targetList)) {
        for (let i = 0; i < targetList.length; i++) syncToolbar(targetList[i]);
        return;
      }
      dirtyToolbars.clear();
      fullScanPending = false;
      const toolbars = doc.querySelectorAll(TOOLBAR_SEL);
      for (let i = 0; i < toolbars.length; i++) syncToolbar(toolbars[i]);
    }

    function flushDirty() {
      if (dead) return;
      if (doc?.hidden === true) { pendingHiddenSync = true; return; }
      if (!fullScanPending && dirtyToolbars.size > 0) {
        const batch = Array.from(dirtyToolbars);
        dirtyToolbars.clear();
        syncNow(batch);
        return;
      }
      if (fullScanPending) {
        fullScanPending = false;
        dirtyToolbars.clear();
        syncNow();
      }
    }

    function scheduleSync() {
      if (dead) return;
      if (doc?.hidden === true) { pendingHiddenSync = true; return; }
      if (syncTimer) return;
      syncTimer = setTimeout(() => {
        syncTimer = 0;
        if (dead) return;
        if (doc?.hidden === true) { pendingHiddenSync = true; return; }
        if (isFn(win?.requestAnimationFrame)) syncRaf = win.requestAnimationFrame(() => { syncRaf = 0; flushDirty(); });
        else flushDirty();
      }, 150);
    }

    function onVisibilityChange() {
      if (dead || doc?.hidden === true || !pendingHiddenSync) return;
      pendingHiddenSync = false;
      flushDirty();
    }

    function collectToolbarsIn(el) {
      if (!el || el.nodeType !== 1 || el.getAttribute?.('data-ag-owned') === '1') return;
      if (el.matches?.(TOOLBAR_SEL)) { dirtyToolbars.add(el); return; }
      const ownBar = el.closest?.(TOOLBAR_SEL);
      if (ownBar) { dirtyToolbars.add(ownBar); return; }
      const nested = el.querySelectorAll?.(TOOLBAR_SEL);
      if (nested && nested.length) {
        for (let i = 0; i < nested.length; i++) dirtyToolbars.add(nested[i]);
      }
      const turn = el.closest?.(TURN_SCOPE_SEL);
      if (turn && turn !== el) {
        const turnBars = turn.querySelectorAll?.(TOOLBAR_SEL);
        if (turnBars && turnBars.length) {
          for (let i = 0; i < turnBars.length; i++) dirtyToolbars.add(turnBars[i]);
        }
      }
    }

    function collectTargetToolbars(t) {
      if (!t || t.nodeType !== 1) return;
      const ownBar = t.matches?.(TOOLBAR_SEL) ? t : t.closest?.(TOOLBAR_SEL);
      if (ownBar) { dirtyToolbars.add(ownBar); return; }
      const turn = t.closest?.(TURN_SCOPE_SEL);
      if (turn) {
        const turnBars = turn.querySelectorAll?.(TOOLBAR_SEL);
        if (turnBars && turnBars.length) {
          for (let i = 0; i < turnBars.length; i++) dirtyToolbars.add(turnBars[i]);
        }
        return;
      }
      const kids = t.children;
      if (kids && kids.length) {
        for (let i = 0; i < kids.length; i++) {
          if (kids[i]?.matches?.(TOOLBAR_SEL)) dirtyToolbars.add(kids[i]);
        }
      }
    }

    function handleMutations(records) {
      if (dead || !Array.isArray(records) || !records.length) return;
      let touched = false;
      for (let i = 0; i < records.length; i++) {
        const r = records[i], t = r?.target;
        if (!t || t.getAttribute?.('data-ag-owned') === '1' || t.closest?.('[data-ag-owned="1"]')) continue;
        const added = r.addedNodes || [], removed = r.removedNodes || [];
        let nonOwnedAdded = false, nonOwnedRemoved = false;
        for (let j = 0; j < added.length; j++) {
          const n = added[j];
          if (n && n.nodeType !== 3 && n.getAttribute?.('data-ag-owned') !== '1') {
            nonOwnedAdded = true;
            collectToolbarsIn(n);
          }
        }
        for (let j = 0; j < removed.length; j++) {
          const n = removed[j];
          if (n && n.nodeType !== 3 && n.getAttribute?.('data-ag-owned') !== '1') { nonOwnedRemoved = true; break; }
        }
        if (!nonOwnedAdded && !nonOwnedRemoved) continue;
        collectTargetToolbars(t);
        touched = true;
      }
      if (touched && (dirtyToolbars.size > 0 || fullScanPending)) scheduleSync();
    }

    function startObserver() {
      if (!visBound && isFn(doc?.addEventListener)) {
        doc.addEventListener('visibilitychange', onVisibilityChange);
        visBound = true;
      }
      if (!doc?.body || observer || busUnsub) return;
      const bus = win?.__agDomBus || win?.__agPrismDomBus || G.__agDomBus || G.__agPrismDomBus || null;
      if (bus && isFn(bus.subscribe)) {
        try {
          busUnsub = bus.subscribe('ctx-turn-bar', handleMutations, {
            doc,
            win,
            priority: 'low',
            throttleMs: 200,
            ignoreEditor: true,
            observeOptions: { childList: true, subtree: true },
          });
          return;
        } catch {}
      }
      const MO = win?.MutationObserver || (typeof MutationObserver === 'function' ? MutationObserver : null);
      if (!MO) return;
      observer = new MO(handleMutations);
      try { observer.observe(doc.body, { childList: true, subtree: true }); } catch {}
    }

    function destroy() {
      if (dead) return;
      dead = true;
      closeMenu();
      pendingHiddenSync = false;
      fullScanPending = false;
      dirtyToolbars.clear();
      if (visBound) { try { doc?.removeEventListener?.('visibilitychange', onVisibilityChange); } catch {} visBound = false; }
      if (syncTimer) { clearTimeout(syncTimer); syncTimer = 0; }
      if (syncRaf) { try { win?.cancelAnimationFrame?.(syncRaf); } catch {} syncRaf = 0; }
      if (busUnsub) { try { busUnsub(); } catch {} busUnsub = null; }
      if (observer) { try { observer.disconnect(); } catch {} observer = null; }
      try { doc?.querySelectorAll?.('[data-ag-turn-act]')?.forEach?.((n) => n.remove()); } catch {}
    }

    startObserver();
    syncNow();
    return { sync: syncNow, openUpwardMenu, closeMenu, destroy, isMenuOpen: () => Boolean(activeMenu && activeMenu.isConnected !== false) };
  }

  const api = { createTurnBarController, hasTurnFileChanges, extractTurnSnapshots, TOOLBAR_SEL };
  G.__agPrismContextMenuTurnBar = api;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismContextMenuTurnBar = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
