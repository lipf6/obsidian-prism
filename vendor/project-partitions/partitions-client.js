// Obsidian Prism - Project Partitions Channel (vendor/project-partitions/partitions-client.js)
// Opt-in 3-level project partitioning in Antigravity sidebar (Partition -> Project -> Conversations).
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const UI =
    G.__agPrismProjectPartitionsUi ||
    (typeof window !== 'undefined' && window.__agPrismProjectPartitionsUi) ||
    (typeof require === 'function' ? require('./partitions-ui.js') : null);
  const HOST =
    G.__agPrismProjectPartitionsHost ||
    (typeof window !== 'undefined' && window.__agPrismProjectPartitionsHost) ||
    (typeof require === 'function' ? require('./partitions-host.js') : null);
  if (!UI || !HOST) return;

  const {
    STORAGE_KEY, STYLE_ID, HIDE_STYLE_ID, ROOT_ATTR, MAX_VISIBLE_CONVS,
    PARTITIONS_CSS, I18N, safe, fmt, cssEsc, isFn, qs, ga, rectOf, resolveAnchorRect, on, stopEv, onClk, ap,
    resolveLang, markOwned, el, makeIcon, makeIconBtn, formatRelativeTime, positionPopup, buildPopupMenu, openNameDialog, openConfirmDialog, buildProjectBranch, syncProjectsHeaderPeer,
  } = UI;
  const { normalizeUriKey, parseTsMs, normalizePartitionsState, buildPartitionsRenderSig, createHostBridge } = HOST;
  const makeId = () => 'part-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  const hasOwn = Object.prototype.hasOwnProperty;
  const FORBIDDEN_MAP_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const isStr = (v) => typeof v === 'string';
  const isObj = (v) => Boolean(v && typeof v === 'object');
  const normKey = (k) => {
    const s = isStr(k) ? k.trim().slice(0, 128) : '';
    return s && !FORBIDDEN_MAP_KEYS.has(s) ? s : '';
  };
  const clrTm = (id) => { if (id) clearTimeout(id); return 0; };

  function createProjectPartitionsController(opts = {}) {
    const win = opts.root || opts.win || G.window || G;
    const doc = opts.doc || win?.document || G.document || null;
    const ls = opts.storage || safe(() => win?.localStorage || G.localStorage) || null;
    let cfgLang = opts.config?.language && opts.config.language !== 'auto' ? opts.config.language : '';
    const getLangFn = isFn(opts.getLang)
      ? opts.getLang
      : () => cfgLang || ga(doc?.documentElement, 'data-ag-cs-lang') || safe(() => win?.__agPrism?.getState?.()?.cfg?.language) || doc?.documentElement?.lang || 'en';

    let enabled = opts.enabled !== false && opts.mode !== 'off' && opts.config?.projectPartitions !== 'off';
    let destroyed = false;
    let state = { version: 1, partitions: [], projectToPartition: Object.create(null), expandedProjects: Object.create(null) };
    const getPartId = (pid) => {
      const k = normKey(pid);
      return k && hasOwn.call(state.projectToPartition, k) ? state.projectToPartition[k] : '';
    };
    const isProjExpanded = (pid) => {
      const k = normKey(pid);
      return Boolean(k && hasOwn.call(state.expandedProjects, k) && state.expandedProjects[k]);
    };
    const showAllConvsFor = new Set();
    const knownProjectIds = new Set();
    const host = createHostBridge({ win, doc, hostStore: opts.hostStore, hostServices: opts.hostServices, hostRouter: opts.hostRouter, hostClient: opts.hostClient, onHostChange: () => scheduleRender() });

    let bodyMo = null, domBusUnsub = null, obsList = null, renderRaf = 0, pollTm = 0, toastEl = null, toastTm = 0, toastOutTm = 0;
    let trig = null, natEl = null, subEl = null, menuEl = null, wrapEl = null, dlgEl = null, subTm = 0, editingCid = '';
    let diskTm = 0, diskTries = 0, diskDone = false, lastSig = '', lastHideSig = '', dnd = null;
    const cleanups = [], PB = opts.persistBinding || '__agPrismPartitionsCall';
    const curLang = () => resolveLang(getLangFn()), L = () => I18N[curLang()] || I18N.en, byId = (id) => state.partitions.find((p) => p.id === id);
    const rmNode = (n) => safe(() => n?.remove?.());
    const saveLs = () => ls && safe(() => ls.setItem(STORAGE_KEY, JSON.stringify(state)));

    function ensureStyleSheet() {
      const head = !destroyed && enabled && doc && (doc.head || doc.documentElement);
      if (!head) return;
      if (!doc.getElementById?.(STYLE_ID)) { const s = markOwned(el(doc, 'style', null, PARTITIONS_CSS)); s.id = STYLE_ID; ap(head, s); }
      if (ga(doc.documentElement, ROOT_ATTR) !== '1') doc.documentElement?.setAttribute?.(ROOT_ATTR, '1');
    }

    function syncHideStyleSheet() {
      const head = doc && (doc.head || doc.documentElement);
      if (!head) return;
      const p2p = state.projectToPartition;
      const ids = enabled ? Object.keys(p2p).filter((k) => Boolean(normKey(k) && hasOwn.call(p2p, k) && p2p[k])).sort() : [];
      const sig = ids.join('\x1f');
      let st = doc.getElementById?.(HIDE_STYLE_ID);
      if (sig === lastHideSig && ((ids.length === 0 && !st) || (ids.length > 0 && st?.isConnected))) return;
      lastHideSig = sig;
      if (ids.length === 0) { rmNode(st); return; }
      const sels = [];
      for (const id of ids) { const esc = cssEsc(id); sels.push(`[data-testid="conversation-list-sidebar"] [data-sidebar-section-drop-id="${esc}"]`, `[data-testid="conversation-list-sidebar"] [data-sidebar-section-id="${esc}"]`); }
      const cssText = sels.join(',') + '{height:0!important;min-height:0!important;max-height:0!important;padding:0!important;margin:0!important;border:0!important;overflow:hidden!important;opacity:0!important;pointer-events:none!important;visibility:hidden!important;}';
      if (!st) { st = markOwned(el(doc, 'style')); st.id = HIDE_STYLE_ID; ap(head, st); }
      if (st.textContent !== cssText) st.textContent = cssText;
    }

    const loadState = () => normalizePartitionsState(ls ? safe(() => JSON.parse(ls.getItem(STORAGE_KEY) || '')) : null);
    function callPersist(obj) {
      const fn = win?.[PB] || G?.[PB];
      if (!isFn(fn)) return false;
      safe(() => fn(JSON.stringify(obj)));
      return true;
    }
    const persistDisk = () => callPersist({ action: 'save', data: state });

    function requestDiskLoad() {
      if (destroyed) return;
      if (callPersist({ action: 'load' })) { diskTm = clrTm(diskTm); return; }
      if (!diskDone && diskTries < 8) {
        diskTries += 1;
        clrTm(diskTm);
        diskTm = setTimeout(() => { diskTm = 0; if (!destroyed && !diskDone) requestDiskLoad(); }, 450);
        diskTm?.unref?.();
      }
    }

    function applyPersistedState(rawData, exists = true) {
      if (destroyed) return;
      diskDone = true;
      diskTm = clrTm(diskTm);
      if (exists) {
        const next = normalizePartitionsState(rawData), same = JSON.stringify(next) === JSON.stringify(state);
        state = next;
        saveLs();
        if (!same || !qs(doc, '.ag-prism-partitions-root')) scheduleRender(true);
      } else if (state.partitions.length > 0) { persistDisk(); }
    }

    const saveState = () => { saveLs(); persistDisk(); };
    const clrToastTms = () => { toastTm = clrTm(toastTm); toastOutTm = clrTm(toastOutTm); };

    function showToast(msg, o = null) {
      if (destroyed || !doc?.body || !msg) return;
      clrToastTms(); rmNode(toastEl);
      const node = markOwned(el(doc, 'div', 'ag-prism-part-toast', null, { role: 'status', 'aria-live': 'polite' }, [
        el(doc, 'span', 'ag-prism-part-toast-msg', msg),
      ]));
      const dismiss = (imm = false) => {
        clrToastTms();
        if (toastEl !== node) { rmNode(node); return; }
        if (imm) { rmNode(node); toastEl = null; return; }
        node.classList?.add('is-leaving');
        toastOutTm = setTimeout(() => { toastOutTm = 0; if (toastEl === node) { rmNode(node); toastEl = null; } }, 220);
        toastOutTm?.unref?.();
      };
      if (o?.actionLabel && isFn(o.onAction)) {
        const b = el(doc, 'button', 'ag-prism-part-toast-act', o.actionLabel);
        onClk(b, () => { b.disabled = true; dismiss(true); o.onAction(); });
        ap(node, b);
      }
      ap(doc.body, node); toastEl = node;
      toastTm = setTimeout(() => { toastTm = 0; dismiss(false); }, o?.durationMs || (o?.actionLabel ? 4800 : 2200));
      toastTm?.unref?.();
    }

    function copyProjectName(project) {
      const name = String(project?.name || '').trim();
      if (!name) return;
      const cbs = host.getNativeProjectCallbacks(project.id);
      if (cbs?.onCopyClick) { safe(() => cbs.onCopyClick()); return; }
      win?.navigator?.clipboard?.writeText?.(name).catch?.(() => {});
      showToast(L().copied);
    }

    const commitState = (imm = true, toast = '') => { saveState(); scheduleRender(imm); if (toast) showToast(toast); };
    function validPartName(raw, skipId) {
      const name = String(raw || '').trim().slice(0, 60);
      if (!name) return { err: L().emptyName };
      if (state.partitions.some((p) => p.id !== skipId && p.name.toLowerCase() === name.toLowerCase())) return { err: L().duplicateName };
      return { name };
    }

    function createPartition(rawName, assignPid = null) {
      const v = validPartName(rawName, '');
      if (v.err) return { ok: false, error: v.err };
      const part = { id: makeId(), name: v.name, collapsed: false };
      state.partitions.push(part);
      const ak = normKey(assignPid);
      if (ak) state.projectToPartition[ak] = part.id;
      commitState(true, ak ? fmt(L().movedTo, v.name) : fmt(L().createdToast, v.name));
      return { ok: true, partition: part };
    }

    function renamePartition(partId, rawName) {
      const v = validPartName(rawName, partId), part = !v.err && byId(partId);
      if (v.err) return { ok: false, error: v.err };
      if (!part) return { ok: false, error: 'not-found' };
      part.name = v.name;
      commitState(true, fmt(L().renamedToast, v.name));
      return { ok: true };
    }

    function deletePartition(partId) {
      const idx = state.partitions.findIndex((p) => p.id === partId);
      if (idx < 0) return;
      state.partitions.splice(idx, 1);
      const p2p = state.projectToPartition;
      for (const pid of Object.keys(p2p)) { if (hasOwn.call(p2p, pid) && p2p[pid] === partId) delete p2p[pid]; }
      commitState(true, L().deletedToast);
    }

    function movePartition(partId, delta) {
      const idx = state.partitions.findIndex((p) => p.id === partId), next = idx + delta;
      if (idx < 0 || next < 0 || next >= state.partitions.length) return;
      const [item] = state.partitions.splice(idx, 1);
      state.partitions.splice(next, 0, item);
      commitState(true);
    }

    function assignProjectToPartition(projectId, partId) {
      const pid = normKey(projectId), p2p = state.projectToPartition;
      if (!pid) return;
      if (!partId) {
        if (hasOwn.call(p2p, pid) && p2p[pid]) { delete p2p[pid]; commitState(true, L().removedToast); }
        return;
      }
      const part = byId(partId);
      if (!part) return;
      const nh = qs(doc, `[data-sidebar-section-drop-id="${cssEsc(pid)}"] [data-testid="project-header"]`);
      if (ga(nh, 'aria-expanded') === 'true') state.expandedProjects[pid] = true;
      p2p[pid] = partId; part.collapsed = false;
      commitState(true, fmt(L().movedTo, part.name));
    }

    function togglePartitionCollapsed(partId) {
      const part = byId(partId);
      if (part) { part.collapsed = !part.collapsed; commitState(false); }
    }

    function toggleProjectExpanded(projectId, force) {
      const pid = normKey(projectId);
      if (!pid) return;
      const next = typeof force === 'boolean' ? force : !isProjExpanded(pid);
      if (next) state.expandedProjects[pid] = true; else delete state.expandedProjects[pid];
      commitState(false);
    }

    const cancelCloseSub = () => { subTm = clrTm(subTm); };
    function closeSubmenu() {
      cancelCloseSub();
      if (subEl) { rmNode(subEl); subEl = null; }
      qs(natEl, '.ag-prism-part-menu-item[data-highlighted="1"]')?.removeAttribute?.('data-highlighted');
    }
    const schedCloseSub = () => { cancelCloseSub(); subTm = setTimeout(() => { subTm = 0; closeSubmenu(); }, 170); };
    const closeFloatingMenu = () => {
      closeSubmenu();
      if (wrapEl) { wrapEl.removeAttribute?.('data-menu-open'); wrapEl = null; }
      if (menuEl) { rmNode(menuEl); menuEl = null; }
    };
    const closeDialog = () => { if (dlgEl) { rmNode(dlgEl); dlgEl = null; } };
    function dismissNativeMenu() {
      closeSubmenu();
      if (!natEl) return;
      const ref = natEl; natEl = null;
      safe(() => {
        const Ev = win?.KeyboardEvent || G.KeyboardEvent;
        if (!Ev) return;
        const ev = new Ev('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, bubbles: true, cancelable: true });
        ref.dispatchEvent?.(ev); doc.dispatchEvent?.(ev);
      });
    }
    const closeAllPopups = () => { closeFloatingMenu(); dismissNativeMenu(); };
    const mi = (icon, label, fn, extra) => Object.assign({ icon, label, stopPointerDown: true, onClick: () => { closeAllPopups(); fn(); } }, extra);

    function openPartNameDlg({ title, initialValue = '', onSubmit }) {
      closeDialog(); closeAllPopups();
      if (doc?.body) dlgEl = openNameDialog(doc, { title, initialValue, labels: L(), onSubmit, onClose: closeDialog });
    }

    function openPartitionSubmenu(projectId, anchorEl) {
      if (!doc?.body || !anchorEl || !projectId) return;
      cancelCloseSub(); closeSubmenu();
      const ar = rectOf(anchorEl, { left: 100, right: 260, top: 100, bottom: 130 });
      const cur = getPartId(projectId);
      const items = state.partitions.length === 0
        ? [{ empty: L().noPartitions }]
        : state.partitions.map((p) => mi('partition', p.name, () => assignProjectToPartition(projectId, p.id === cur ? null : p.id), { checked: p.id === cur }));
      if (cur) items.push({ sep: true }, mi('undo', L().removeFromPartition, () => assignProjectToPartition(projectId, null)));
      items.push({ sep: true }, mi('plus', L().newPartition, () => openPartNameDlg({ title: L().newPartition, onSubmit: (val) => createPartition(val, projectId) })));
      const sub = buildPopupMenu(doc, { className: 'ag-prism-part-submenu ag-prism-part-popup', attrs: { 'data-ag-part-submenu': '1' }, items, onPointerEnter: cancelCloseSub, onPointerLeave: schedCloseSub });
      ap(doc.body, sub); subEl = sub;
      anchorEl.setAttribute('data-highlighted', '1');
      positionPopup(win, sub, ar, 'beside');
    }

    function createPartitionMenuTriggerRow(projectId, nativeStyle) {
      const cur = getPartId(projectId), cp = cur ? byId(cur) : null;
      const item = markOwned(el(doc, 'button', nativeStyle ? 'ag-prism-part-menu-item agy-overlay-item' : 'ag-prism-part-popup-item ag-prism-part-menu-item', null, { role: 'menuitem', 'aria-haspopup': 'menu' }, [
        el(doc, 'span', 'ag-prism-part-popup-icon', null, null, [makeIcon(doc, 'partition', 15)]),
        el(doc, 'span', 'ag-prism-part-popup-label', L().partition),
        cp ? el(doc, 'span', 'ag-prism-part-menu-badge', cp.name) : null,
        el(doc, 'span', 'ag-prism-part-menu-chev', null, null, [makeIcon(doc, 'chevronRight', 13)]),
      ]));
      const openSub = () => openPartitionSubmenu(projectId, item);
      on(item, 'pointerenter', openSub);
      on(item, 'pointerleave', schedCloseSub);
      on(item, 'pointerdown', stopEv);
      onClk(item, openSub);
      return item;
    }

    function isProjMenuEl(m) {
      if (!m || ga(m, 'data-ag-part-submenu') === '1' || ga(m, 'data-ag-owned') === '1') return false;
      if (trig && Date.now() - trig.ts < 1200 && trig.triggerId) {
        const lid = ga(m, 'aria-labelledby') || ga(qs(m, '[role="menu"]'), 'aria-labelledby') || '';
        if (lid && lid === trig.triggerId) return true;
      }
      return /(?:Copy Project Name|Project Settings|Delete Project|Show in File Explorer|Reveal in Finder|复制项目名称|项目配置|删除项目|在文件资源管理器中显示)/i.test(String(m.textContent || '')) && Boolean(trig && Date.now() - trig.ts < 2000);
    }

    function tryInjectIntoNativeMenu(rootNode) {
      if (!enabled || destroyed || !trig) return false;
      const cands = [];
      if (rootNode?.matches?.('[role="menu"], .agy-overlay')) cands.push(rootNode);
      if (rootNode?.querySelectorAll) cands.push(...rootNode.querySelectorAll('[role="menu"], .agy-overlay'));
      for (const cand of cands) {
        if (!isProjMenuEl(cand)) continue;
        const box = cand.matches?.('[role="menu"]') ? cand : qs(cand, '[role="menu"]') || cand;
        const pid = trig.projectId;
        if (!box || !pid || qs(box, '.ag-prism-part-menu-item')) continue;
        const sep = markOwned(el(doc, 'div', 'ag-prism-part-menu-sep', null, { role: 'separator' }));
        const row = createPartitionMenuTriggerRow(pid, true);
        const items = Array.from(box.children || []).filter((ch) => ga(ch, 'role') === 'menuitem' || ch.matches?.('.agy-overlay-item, button'));
        const del = items.find((n) => /(?:Delete Project|Remove Project|删除项目|刪除專案)/i.test(n.textContent || ''));
        if (del && del.parentElement === box) { box.insertBefore(row, del); box.insertBefore(sep, del); }
        else ap(box, sep, row);
        for (const sib of items) { if (!sib._agPartHoverBound) { sib._agPartHoverBound = true; on(sib, 'pointerenter', closeSubmenu); } }
        natEl = cand;
        return true;
      }
      return false;
    }

    function openFloatingPopup(anchor, className, items, hostEl = null) {
      if (!doc?.body || (!anchor && !hostEl)) return;
      closeAllPopups();
      const anchorRect = resolveAnchorRect(anchor, hostEl);
      const menu = buildPopupMenu(doc, { className, items });
      ap(doc.body, menu); menuEl = menu;
      if (hostEl) { wrapEl = hostEl; hostEl.setAttribute?.('data-menu-open', '1'); }
      positionPopup(win, menu, anchorRect, 'below');
    }

    function openProjectOptionsMenu(project, anchor) {
      if (!project) return;
      const cbs = host.getNativeProjectCallbacks(project.id), po = { iconSize: 15, onPointerEnter: closeSubmenu };
      const items = [mi('copy', L().copyProjectName, () => copyProjectName(project), po)];
      if (cbs?.onPinClick) items.push(mi(cbs.isPinned ? 'unpin' : 'pin', cbs.isPinned ? L().unpinConv : L().pinConv, () => safe(() => cbs.onPinClick()), po));
      if (cbs?.onSettingsClick) items.push(mi('settings', L().projectSettings, () => safe(() => cbs.onSettingsClick()), po));
      if (cbs?.onRevealClick) items.push(mi('external', L().revealInExplorer, () => safe(() => cbs.onRevealClick()), po));
      items.push({ sep: true }, { node: createPartitionMenuTriggerRow(project.id, false) });
      if (cbs?.onDeleteClick) items.push({ sep: true }, mi('trash', L().deleteProject, () => safe(() => cbs.onDeleteClick()), Object.assign({ danger: true }, po)));
      openFloatingPopup(anchor, 'ag-prism-part-popup ag-prism-part-project-menu', items);
    }

    function openPartitionOptionsMenu(partition, partIndex, anchorBtn) {
      if (!partition) return;
      openFloatingPopup(anchorBtn, 'ag-prism-part-popup', [
        mi('edit', L().renamePartition, () => openPartNameDlg({ title: L().renamePartition, initialValue: partition.name, onSubmit: (val) => renamePartition(partition.id, val) })),
        mi('arrowUp', L().moveUp, () => movePartition(partition.id, -1), { disabled: partIndex <= 0 }),
        mi('arrowDown', L().moveDown, () => movePartition(partition.id, 1), { disabled: partIndex >= state.partitions.length - 1 }),
        { sep: true },
        mi('plus', L().newPartition, () => openPartNameDlg({ title: L().newPartition, onSubmit: (val) => createPartition(val) })),
        { sep: true },
        mi('trash', L().deletePartition, () => deletePartition(partition.id), { danger: true }),
      ]);
    }

    function ensureProjectsHeaderAddBtn(listEl) {
      const sh = qs(listEl, '[data-testid="section-header"][data-title="Projects"]');
      const addBtn = qs(sh, '[data-testid="sidebar-add-project-button"]'), bar = addBtn?.parentElement;
      const stale = (sh || listEl)?.querySelectorAll?.('.ag-prism-part-add-btn') || [];
      let btn = null;
      for (let i = 0; i < stale.length; i++) {
        const node = stale[i];
        if (enabled && bar && !btn && node.parentElement === bar) btn = node;
        else rmNode(node);
      }
      if (!enabled || !bar) return;
      const lbl = L().newPartition;
      if (!btn) {
        btn = markOwned(makeIconBtn(doc, 'partitionAdd', 15, lbl, () => openPartNameDlg({ title: L().newPartition, onSubmit: (val) => createPartition(val) }), 'ag-prism-part-add-btn agy-button agy-button-icon-sm'));
        bar.insertBefore(btn, addBtn);
      } else {
        if ((btn.nextElementSibling ?? btn.nextSibling) !== addBtn) bar.insertBefore(btn, addBtn);
        if (btn.title !== lbl) { btn.setAttribute('aria-label', lbl); btn.title = lbl; }
      }
    }

    const runConvAction = (promise, onOk) => Promise.resolve(promise).then((r) => {
      if (destroyed) return;
      if (r?.ok) { onOk?.(r); scheduleRender(false); }
      else showToast(L().actionFailed);
    });

    function startInlineRename(conv, wrap) {
      if (!doc || !wrap || ga(wrap, 'data-editing') === '1') return;
      const titleEl = qs(wrap, '.ag-prism-part-conv-title');
      if (!titleEl) return;
      wrap.setAttribute('data-editing', '1'); editingCid = conv.cascadeId;
      const inp = el(doc, 'input', 'ag-pp-ci');
      inp.type = 'text'; inp.maxLength = 200; inp.value = conv.title || '';
      const box = el(doc, 'div', 'ag-pp-ce', null, null, [inp]);
      ap(wrap, box);
      let done = false;
      const onBlur = () => finish(true);
      const finish = (commit) => {
        if (done) return;
        done = true; inp.removeEventListener('blur', onBlur);
        const next = String(inp.value || '').trim().slice(0, 200);
        rmNode(box); wrap.removeAttribute('data-editing'); editingCid = '';
        if (commit && next && next !== conv.title) {
          titleEl.textContent = next; titleEl.setAttribute('title', next);
          runConvAction(host.renameConversation(conv.cascadeId, next));
        } else scheduleRender(false);
      };
      const stop = (e) => e.stopPropagation();
      for (const ev of ['click', 'dblclick', 'pointerdown']) on(inp, ev, stop);
      on(inp, 'keydown', (e) => {
        stop(e);
        if (e.isComposing || e.keyCode === 229) return;
        if (e.key === 'Enter') { e.preventDefault(); finish(true); }
        else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
      });
      on(inp, 'blur', onBlur);
      setTimeout(() => { if (!done) safe(() => { inp.focus?.(); inp.select?.(); }); }, 0);
    }

    function handleConvArchive(conv) {
      const l = L(), title = conv.title || l.untitled;
      return runConvAction(host.archiveConversation(conv.cascadeId), (r) => {
        if (!r.silent) showToast(fmt(l.archivedToast, title), { actionLabel: l.undo, onAction: () => runConvAction(host.unarchiveConversation(conv.cascadeId)) });
      });
    }

    function openConvDeleteConfirm(conv) {
      closeDialog(); closeAllPopups();
      if (!doc?.body) return;
      const l = L();
      dlgEl = openConfirmDialog(doc, {
        title: l.delConvTitle, message: fmt(l.delConvMsg, conv.title || l.untitled),
        confirmLabel: l.deleteConv, cancelLabel: l.cancel, danger: true,
        onConfirm: () => runConvAction(host.deleteConversation(conv.cascadeId)), onClose: closeDialog,
      });
    }

    function openConvContextMenu(conv, proj, wrap, anchor) {
      if (!doc?.body || !conv) return;
      const l = L(), cid = conv.cascadeId, run = (fn) => () => runConvAction(fn());
      const cp = (t, msg) => () => { if (host.copyText(t)) showToast(msg); };
      const sp = (m) => () => { const r = host.splitConversation(cid, m, proj?.id); if (!r?.ok && r?.unsupported) showToast(l.splitErr); };
      const items = [
        mi(conv.pinned ? 'unpin' : 'pin', conv.pinned ? l.unpinConv : l.pinConv, run(() => host.togglePinConversation(cid, !conv.pinned, conv.conversationGroupId))),
        mi('unread', conv.unread ? l.markRead : l.markUnread, run(() => host.setConversationUnread(cid, !conv.unread))),
        mi('edit', l.renameConv, () => startInlineRename(conv, wrap)),
        mi('archive', l.archiveConv, () => handleConvArchive(conv)),
        { sep: true },
        mi('copy', l.copyTitle, cp(conv.title || '', l.copiedTitle)),
        mi('copy', l.copyId, cp(cid, l.copiedId)),
        mi('split', l.splitRight, sp('right')),
        mi('splitDown', l.splitDown, sp('down')),
      ];
      if (conv.running) items.push(mi('stop', l.stopConv, run(() => host.stopConversation(cid))));
      items.push({ sep: true }, mi('trash', l.deleteConv, () => openConvDeleteConfirm(conv), { danger: true }));
      openFloatingPopup(anchor, 'ag-prism-part-popup ag-pp-cm', items, wrap);
    }

    function renderPartitions() {
      if (destroyed || !doc || editingCid) return;
      ensureStyleSheet();
      const listEl = qs(doc, '[data-testid="conversation-list-sidebar"]');
      if (!listEl) { lastSig = ''; host.syncScrollMargin(null, null); syncHideStyleSheet(); return; }
      const listChanged = obsList !== listEl; obsList = listEl;
      ensureProjectsHeaderAddBtn(listEl);

      const existingRoot = qs(listEl, '.ag-prism-partitions-root');
      if (!enabled || state.partitions.length === 0) {
        lastSig = ''; rmNode(existingRoot); syncProjectsHeaderPeer(doc, listEl, -1); host.syncScrollMargin(null, null); syncHideStyleSheet(); return;
      }

      const { projects } = host.readProjects();
      let hasNewProj = false, added = [];
      for (const p of projects) { if (!knownProjectIds.has(p.id)) { knownProjectIds.add(p.id); hasNewProj = true; added.push(p.id); } }
      if (dnd?.a(added)) return;
      if (listChanged || hasNewProj) host.captureAllNativeProjectCallbacks();

      const lang = curLang(), labels = L(), convsByProject = host.readConversationsByProject(projects, labels.untitled), activeCid = host.getActiveCascadeId();
      const projectsByPart = new Map(state.partitions.map((p) => [p.id, []]));
      let assignedCount = 0;
      for (const p of projects) { const partId = getPartId(p.id); if (partId && projectsByPart.has(partId)) { projectsByPart.get(partId).push(p); assignedCount++; } }
      syncProjectsHeaderPeer(doc, listEl, Math.max(0, projects.length - assignedCount));
      dnd?.s(projectsByPart);

      const renderSig = buildPartitionsRenderSig({ enabled, lang, nowLabel: labels.now, state, activeCid, projects, projectsByPart, convsByProject, showAllConvsFor, maxVisibleConvs: MAX_VISIBLE_CONVS, formatRelativeTime });
      if (existingRoot && existingRoot.isConnected && renderSig === lastSig) { if (dnd) dnd.m(listEl, existingRoot); host.syncScrollMargin(listEl, existingRoot); syncHideStyleSheet(); return; }

      const openConv = (cid) => { host.navigateToConversation(cid); setTimeout(() => scheduleRender(false), 60); };
      const toggleAll = (pid, cur) => { if (cur) showAllConvsFor.delete(pid); else showAllConvsFor.add(pid); scheduleRender(false); };
      const rootEl = existingRoot || markOwned(el(doc, 'div', 'ag-prism-partitions-root', null, { 'data-ag-prism-partitions': '1' }));
      const items = state.partitions.map((part, pi) => {
        const partProjects = projectsByPart.get(part.id) || [], collapsed = Boolean(part.collapsed);
        const toggleBtn = el(doc, 'button', 'ag-prism-part-sec-toggle', null, { 'aria-expanded': collapsed ? 'false' : 'true' }, [
          el(doc, 'span', 'ag-prism-part-sec-icon', null, null, [makeIcon(doc, 'partition', 14)]),
          el(doc, 'span', 'ag-prism-part-sec-title', part.name),
          el(doc, 'span', 'ag-prism-part-sec-count', String(partProjects.length)),
          el(doc, 'span', 'ag-prism-part-sec-chev', null, null, [makeIcon(doc, 'chevronRight', 13)]),
        ]);
        onClk(toggleBtn, () => togglePartitionCollapsed(part.id));
        const headRow = el(doc, 'div', 'ag-prism-part-sec-head', null, { 'data-ag-part-header': '1' }, [
          toggleBtn,
          el(doc, 'div', 'ag-prism-part-sec-actions', null, null, [makeIconBtn(doc, 'moreVert', 14, labels.partitionOptions, (b) => openPartitionOptionsMenu(part, pi, b))]),
        ]);
        const bodyInner = el(doc, 'div', 'ag-prism-part-grid-inner');
        if (partProjects.length === 0) ap(bodyInner, el(doc, 'div', 'ag-prism-part-empty', labels.emptyProjects));
        else {
          for (const proj of partProjects) {
            const pid = proj.id;
            ap(bodyInner, buildProjectBranch(doc, {
              proj, convs: convsByProject.get(pid) || [], expanded: isProjExpanded(pid), activeCid,
              showAll: showAllConvsFor.has(pid), labels, onToggleExpand: toggleProjectExpanded,
              onProjectOptions: openProjectOptionsMenu, onNewConv: host.navigateToNewConversation,
              onOpenConv: openConv, onToggleShowAll: toggleAll,
              onConvArchive: handleConvArchive, onConvContextMenu: openConvContextMenu, onConvDblClick: startInlineRename,
            }));
          }
        }
        return el(doc, 'div', 'ag-prism-part-section', null, { 'data-part-id': part.id, 'data-collapsed': collapsed ? 'true' : 'false' }, [
          headRow,
          el(doc, 'div', 'ag-prism-part-grid', null, { 'data-collapsed': collapsed ? '1' : '0' }, [bodyInner]),
        ]);
      });

      if (isFn(rootEl.replaceChildren)) rootEl.replaceChildren(...items);
      else { while (rootEl.firstChild) rootEl.removeChild(rootEl.firstChild); ap(rootEl, ...items); }
      if (dnd) dnd.m(listEl, rootEl);
      else if (!existingRoot) {
        if (listEl.firstChild && isFn(listEl.insertBefore)) listEl.insertBefore(rootEl, listEl.firstChild);
        else ap(listEl, rootEl);
      }
      lastSig = renderSig; host.syncScrollMargin(listEl, rootEl); syncHideStyleSheet();
    }

    let renderRafIsTimer = false, vtResumeOff = null;
    function clearVtWait() { if (vtResumeOff) { safe(vtResumeOff); vtResumeOff = null; } }
    function cancelPendingRaf() {
      clearVtWait();
      if (!renderRaf) return;
      const id = renderRaf, isT = renderRafIsTimer; renderRaf = 0; renderRafIsTimer = false;
      if (isT) safe(() => clearTimeout(id));
      else safe(() => (isFn(win?.cancelAnimationFrame) ? win.cancelAnimationFrame(id) : cancelAnimationFrame(id)));
    }
    const isVtBusy = () => { const h = doc?.documentElement; return Boolean(h?.classList?.contains?.('ag-th-sw') || ga(h, 'data-ag-br-vt-freeze') === '1'); };
    function scheduleRender(immediate = false) {
      if (destroyed) return;
      if (immediate) { cancelPendingRaf(); safe(renderPartitions); return; }
      const bus = win?.__agPrismDomBus || G.__agPrismDomBus;
      if (isVtBusy() || bus?.isTransitionGuarded?.()) {
        if (renderRaf) return;
        const vt = isVtBusy();
        const wake = () => { cancelPendingRaf(); if (!destroyed) scheduleRender(false); };
        if (vt && isFn(doc?.addEventListener)) {
          const onR = () => wake();
          doc.addEventListener('ag-br:vt-resume', onR, { once: true });
          vtResumeOff = () => doc.removeEventListener?.('ag-br:vt-resume', onR);
        }
        renderRafIsTimer = true;
        renderRaf = setTimeout(wake, vt ? 900 : 200);
        renderRaf?.unref?.();
        return;
      }
      if (renderRaf) return;
      let ran = 0;
      const raf = win?.requestAnimationFrame || ((fn) => setTimeout(fn, 16));
      renderRafIsTimer = !win?.requestAnimationFrame;
      renderRaf = raf(() => { ran = 1; renderRaf = 0; renderRafIsTimer = false; if (!destroyed) safe(renderPartitions); });
      if (ran) { renderRaf = 0; renderRafIsTimer = false; }
    }

    function recordProjectTriggerFromEvent(target) {
      const btn = target?.closest?.('button[aria-haspopup="menu"]'), dropRow = btn?.closest?.('[data-sidebar-section-drop-id]');
      const projectId = ga(dropRow, 'data-sidebar-section-drop-id') || '';
      if (!projectId || projectId === 'main-section-header' || projectId === 'standalone') return;
      const ph = qs(dropRow, '[data-testid="project-header"]');
      if (!ph) return;
      host.captureCallbacksFromRow(projectId, dropRow);
      trig = { projectId, projectName: ga(ph, 'data-project-label') || ph.textContent?.trim() || '', triggerId: btn.id || '', ts: Date.now() };
    }

    const isWantMenu = () => Boolean(trig && Date.now() - trig.ts < 2000);
    function scanAddedNodes(added, wantMenu, inject) {
      let needSidebar = false;
      for (const n of added || []) {
        if (!n || n.nodeType !== 1 || ga(n, 'data-ag-owned') === '1') continue;
        if (wantMenu && (n.matches?.('[role="menu"], .agy-overlay') || qs(n, '[role="menu"], .agy-overlay'))) {
          if (!inject) return true;
          tryInjectIntoNativeMenu(n);
        }
        if (n.matches?.('[data-testid="conversation-list-sidebar"]') || qs(n, '[data-testid="conversation-list-sidebar"]')) {
          if (!inject) return true;
          needSidebar = true;
        }
      }
      return needSidebar;
    }

    function handleDomMutations(mutations) {
      if (destroyed || !enabled) return;
      if (natEl && natEl.isConnected === false) { natEl = null; closeSubmenu(); }
      let needSidebarCheck = false;
      const wantMenu = isWantMenu();
      for (const m of mutations || []) { if (m?.type === 'childList' && scanAddedNodes(m.addedNodes, wantMenu, true)) needSidebarCheck = true; }
      if (needSidebarCheck) scheduleRender(false);
    }

    let winBlurred = false;
    const isPartitionPollPaused = () => Boolean(destroyed || !enabled || doc?.hidden || winBlurred || ga(doc?.documentElement, 'data-ag-cs-win-blur') === '1');
    const stopPoll = () => { if (pollTm) { if (isFn(win?.clearInterval)) win.clearInterval(pollTm); else clearInterval(pollTm); pollTm = 0; } };
    function runPartitionPollTick() {
      if (isPartitionPollPaused()) { stopPoll(); return; }
      if (obsList?.isConnected && (state.partitions.length === 0 || qs(obsList, '.ag-prism-partitions-root'))) return;
      const listEl = qs(doc, '[data-testid="conversation-list-sidebar"]');
      if (listEl && (obsList !== listEl || (state.partitions.length > 0 && !qs(listEl, '.ag-prism-partitions-root')))) scheduleRender(false);
    }
    function startPoll() {
      if (isPartitionPollPaused()) { stopPoll(); return; }
      if (!pollTm) { pollTm = isFn(win?.setInterval) ? win.setInterval(runPartitionPollTick, 8500) : setInterval(runPartitionPollTick, 8500); pollTm?.unref?.(); }
    }

    function init() {
      if (!doc || !win) return;
      if (opts.hasPersistedState && isObj(opts.initialState)) {
        state = normalizePartitionsState(opts.initialState);
        saveLs();
      } else { state = loadState(); }
      if (!enabled) return;

      const onPointerDown = (e) => {
        if (destroyed || !enabled) return;
        const target = e.target;
        recordProjectTriggerFromEvent(target);
        if (menuEl && !menuEl.contains?.(target) && (!subEl || !subEl.contains?.(target))) closeFloatingMenu();
        if (subEl && !subEl.contains?.(target) && !target?.closest?.('.ag-prism-part-menu-item')) closeSubmenu();
      };
      const onKeyDown = (e) => {
        if (destroyed || !enabled) return;
        if (e.key === 'Escape') {
          if (dlgEl) closeDialog(); else if (subEl) closeSubmenu(); else if (menuEl) closeFloatingMenu();
          return;
        }
        if (e.key === 'Enter' || e.key === ' ') recordProjectTriggerFromEvent(e.target);
      };
      const onStorage = (e) => { if (!destroyed && e && e.key === STORAGE_KEY) { state = loadState(); scheduleRender(true); } };
      const onPopState = () => { if (!destroyed && enabled) scheduleRender(false); };
      const onVisOrFocus = (ev) => {
        if (ev?.type === 'blur') { winBlurred = true; stopPoll(); return; }
        if (ev?.type === 'focus') winBlurred = false;
        if (isPartitionPollPaused()) { stopPoll(); return; }
        if (!pollTm) { startPoll(); runPartitionPollTick(); }
      };

      for (const [t, ev, fn, cap] of [
        [doc, 'pointerdown', onPointerDown, true],
        [doc, 'keydown', onKeyDown, true],
        [doc, 'visibilitychange', onVisOrFocus],
        [win, 'storage', onStorage],
        [win, 'popstate', onPopState],
        [win, 'focus', onVisOrFocus],
        [win, 'blur', onVisOrFocus],
      ]) {
        on(t, ev, fn, cap);
        cleanups.push(() => t.removeEventListener?.(ev, fn, cap));
      }

      const domBus = win?.__agPrismDomBus || G.__agPrismDomBus || win?.__agDomBus || G.__agDomBus;
      if (domBus && isFn(domBus.subscribe)) {
        domBusUnsub = domBus.subscribe('project-partitions', handleDomMutations, {
          doc, win, priority: 'normal', observeOptions: { childList: true, subtree: true },
          filter: (m) => !destroyed && enabled && m?.type === 'childList' && ((natEl && natEl.isConnected === false) || scanAddedNodes(m.addedNodes, isWantMenu(), false)),
        });
      } else {
        const MO = win.MutationObserver || G.MutationObserver;
        if (isFn(MO) && doc.body) { bodyMo = new MO(handleDomMutations); bodyMo.observe(doc.body, { childList: true, subtree: true }); }
      }

      dnd = (opts.dnd || win?.__agPrismPartitionsDnd || G.__agPrismPartitionsDnd)?.attach?.(win, doc, curLang, () => state, () => host.readProjects().projects, normKey, commitState, assignProjectToPartition, showToast, (lEl, rEl) => { host.syncScrollMargin(lEl, rEl); }) || null;
      startPoll();

      scheduleRender(true);
      requestDiskLoad();
    }

    function sync(nextCfg) {
      if (destroyed) return;
      const cfgObj = isObj(nextCfg) ? nextCfg : {};
      if (isStr(cfgObj.language)) cfgLang = cfgObj.language !== 'auto' ? cfgObj.language : '';
      enabled = cfgObj.projectPartitions === 'on' || cfgObj.projectPartitions === true;
      if (!enabled) { destroy(); return; }
      startPoll();
      scheduleRender(true);
    }

    function destroy() {
      if (destroyed) return;
      destroyed = true; enabled = false; winBlurred = false; editingCid = ''; lastSig = ''; lastHideSig = '';
      knownProjectIds.clear(); cancelPendingRaf();
      if (dnd) { safe(dnd.e); dnd = null; }
      stopPoll();
      clrToastTms(); diskTm = clrTm(diskTm);
      cancelCloseSub(); closeAllPopups(); closeDialog();
      rmNode(toastEl);
      if (domBusUnsub) { safe(domBusUnsub); domBusUnsub = null; }
      if (bodyMo) { safe(() => bodyMo.disconnect()); bodyMo = null; }
      host.syncScrollMargin(null, null);
      host.dispose();
      while (cleanups.length) safe(cleanups.pop());
      safe(() => doc?.documentElement?.removeAttribute?.(ROOT_ATTR));
      for (const id of [STYLE_ID, HIDE_STYLE_ID]) rmNode(doc?.getElementById?.(id));
      doc?.querySelectorAll?.('[data-ag-pp-peer-header]').forEach((n) => n.removeAttribute?.('data-ag-pp-peer-header'));
      doc?.querySelectorAll?.('.ag-prism-partitions-root,.ag-prism-part-add-btn,.ag-pp-nat-icon,.ag-pp-nat-count,.ag-prism-part-menu-item,.ag-prism-part-menu-sep,.ag-prism-part-popup,.ag-prism-part-dialog-backdrop,.ag-prism-part-toast').forEach((n) => rmNode(n));
    }

    init();

    return Object.assign({
      sync, destroy, createPartition, renamePartition, deletePartition, movePartition, assignProjectToPartition,
      togglePartitionCollapsed, toggleProjectExpanded, tryInjectIntoNativeMenu, recordProjectTriggerFromEvent,
      renderPartitions, applyPersistedState, requestDiskLoad,
      getState: () => JSON.parse(JSON.stringify(state)),
      getStatus: () => ({ status: destroyed ? 'destroyed' : enabled ? 'active' : 'off', mode: enabled ? 'on' : 'off', partitionCount: state.partitions.length, assignedCount: Object.keys(state.projectToPartition).length }),
    }, dnd?.api);
  }

  function mountProjectPartitions(opts = {}) {
    const win = opts.root || G.window || G;
    if (isFn(win.__agPrismProjectPartitions?.destroy)) safe(() => win.__agPrismProjectPartitions.destroy());
    const inst = createProjectPartitionsController(opts);
    win.__agPrismProjectPartitions = inst;
    return inst;
  }

  const factoryApi = {
    PARTITIONS_CSS, I18N, resolveLang, STORAGE_KEY, STYLE_ID, HIDE_STYLE_ID, ROOT_ATTR,
    normalizeUriKey, parseTsMs, createProjectPartitionsController, mountProjectPartitions,
  };
  G.__agPrismProjectPartitionsFactory = factoryApi;
  if (typeof window !== 'undefined') window.__agPrismProjectPartitionsFactory = factoryApi;
  if (typeof module === 'object' && module.exports) module.exports = factoryApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
