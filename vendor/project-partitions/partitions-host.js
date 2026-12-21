// Obsidian Prism - Project Partitions Host Bridge (React/Redux catalog, conversations & navigation)
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const CHANGE_THROTTLE_MS = 160;
  const SIDEBAR_SEL = '[data-testid="conversation-list-sidebar"]';
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const cssEsc = (s) => (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'));
  const isFn = (v) => typeof v === 'function';
  const isObj = (v) => Boolean(v && typeof v === 'object');
  const isStr = (v) => typeof v === 'string';
  const isArr = Array.isArray;
  const qs = (n, s) => n?.querySelector?.(s) || null;
  const ga = (n, k) => n?.getAttribute?.(k);
  const readSummaries = (st) => st?.trajectorySummaries?.summaries || st?.conversation?.summaries || null;
  const findFiber = (node, prefix = '__reactFiber$') => {
    if (!node) return null;
    const fk = Object.keys(node).find((k) => k.startsWith(prefix) || (prefix === '__reactContainer$' && k.startsWith('__reactFiber$')));
    return fk ? node[fk] : null;
  };

  function normalizeUriKey(raw) {
    if (!isStr(raw)) return '';
    let s = raw.trim();
    if (!s) return '';
    if (/^file:\/\//i.test(s)) {
      s = s.replace(/^file:\/\//i, '');
      try { s = decodeURIComponent(s); } catch {}
      if (/^\/[a-zA-Z]:/.test(s)) s = s.slice(1);
    }
    if (s.startsWith('\\\\?\\')) s = s.slice(4);
    const wsl = s.match(/^\/mnt\/([a-zA-Z])(?:\/(.*))?$/);
    if (wsl) {
      const rest = String(wsl[2] || '').replace(/\/+/g, '/').replace(/^\/+|\/+$/g, '');
      return rest ? `${wsl[1].toLowerCase()}:/${rest.toLowerCase()}` : `${wsl[1].toLowerCase()}:/`;
    }
    s = s.replace(/\\/g, '/').replace(/\/+/g, '/').replace(/\/+$/g, '');
    if (/^[a-zA-Z]:$/.test(s)) return `${s.toLowerCase()}/`;
    if (/^[a-zA-Z]:\//.test(s)) return s.toLowerCase();
    return s || '/';
  }

  function parseTsMs(raw) {
    if (raw == null || raw === '') return 0;
    if (typeof raw === 'bigint' || typeof raw === 'number') {
      const n = Number(raw);
      return !Number.isFinite(n) || n <= 0 ? 0 : n < 1e11 ? Math.floor(n * 1000) : Math.floor(n);
    }
    if (isStr(raw)) {
      const s = raw.trim();
      if (!s) return 0;
      if (/^\d+(?:\.\d+)?$/.test(s)) return parseTsMs(Number(s));
      const p = Date.parse(s);
      return Number.isFinite(p) && p > 0 ? p : 0;
    }
    if (isObj(raw)) {
      const sec = Number(raw.seconds ?? raw.sec);
      if (Number.isFinite(sec) && sec > 0) {
        const nanos = Number(raw.nanos || 0);
        return Math.floor(sec * 1000 + (Number.isFinite(nanos) ? nanos / 1e6 : 0));
      }
    }
    return 0;
  }

  function isVisibleConversation(s) {
    if (!isObj(s)) return false;
    const ann = s.annotations;
    if (s.killed || s.archived || ann?.archived || ann?.hidden || s.forkParentConversationId) return false;
    const meta = s.trajectoryMetadata || {};
    if (meta.parentConversationId || meta.isBattleModeFork || meta.sourceMetadata?.hideFromConversationList) return false;
    const tt = s.trajectoryType;
    return tt !== 'SIDE_QUESTION' && tt !== 'COMMIT_MESSAGE_GENERATION' && tt !== 2 && tt !== 3;
  }

  function isRunningConversation(s) {
    if (!isObj(s)) return false;
    const st = s.status;
    return st === 2 || st === 'RUNNING' || st === 'CASCADE_RUN_STATUS_RUNNING' || Boolean(s.notFullyIdle || s.hasRunningSubagents || s.hasActiveChildren);
  }

  function resolveWaitingState(s, nativeRow) {
    let kind = '';
    if (isObj(s)) {
      const st = s.status;
      if (s.hasPendingQuestion || s.waitingForQuestion || st === 'WAITING_FOR_QUESTION') kind = 'question';
      else if (s.hasPendingApproval || s.hasPendingConfirmation || s.waitingForApproval || st === 'WAITING_FOR_APPROVAL') kind = 'approval';
      else if (st === 3 || st === 'WAITING' || st === 'WAITING_FOR_USER' || st === 'CASCADE_RUN_STATUS_WAITING_FOR_USER' || s.waitingForUser || s.awaitingUserInput) kind = 'approval';
    }
    if (!kind && nativeRow && typeof nativeRow.querySelector === 'function') {
      const qHit = nativeRow.querySelector('[data-status="question"], [aria-label*="question" i], [title*="question" i], [aria-label*="回复"], [title*="回复"]');
      const aHit = nativeRow.querySelector('[data-agent-state="waiting"], [data-status="approval"], [aria-label*="approval" i], [title*="approval" i], [aria-label*="批准"], [title*="批准"], [aria-label*="等待"]');
      if (qHit) kind = 'question';
      else if (aHit) kind = 'approval';
    }
    return { waiting: Boolean(kind), waitingKind: kind };
  }

  function extractProjectCallbacksFromRow(rowEl) {
    let f = findFiber(qs(rowEl, 'button[aria-haspopup="menu"]'));
    for (let d = 0; d < 22 && f; d++, f = f.return) {
      const mp = f.memoizedProps;
      if (mp && ('onSettingsClick' in mp || 'onRevealClick' in mp || 'onDeleteClick' in mp || 'onCopyClick' in mp || 'onPinClick' in mp)) {
        return {
          onPinClick: isFn(mp.onPinClick) ? mp.onPinClick : null,
          isPinned: Boolean(mp.isPinned),
          onCopyClick: isFn(mp.onCopyClick) ? mp.onCopyClick : null,
          onSettingsClick: isFn(mp.onSettingsClick) ? mp.onSettingsClick : null,
          onRevealClick: isFn(mp.onRevealClick) ? mp.onRevealClick : null,
          onDeleteClick: isFn(mp.onDeleteClick) ? mp.onDeleteClick : null,
        };
      }
    }
    return null;
  }

  function findSidebarVirtualizer(listEl) {
    let f = findFiber(listEl);
    for (let d = 0; d < 12 && f; d++, f = f.return) {
      const mp = f.memoizedProps;
      if (!mp || !isArr(mp.items) || (!('onToggleCollapseSection' in mp) && !('scrollMargin' in mp))) continue;
      let h = f.memoizedState;
      for (let hi = 0; hi < 64 && h; hi++, h = h.next) {
        const raw = h.memoizedState;
        const cand = isObj(raw) && isObj(raw.current) ? raw.current : raw;
        if (isObj(cand) && isFn(cand.setOptions) && isFn(cand.getMeasurements) && isFn(cand.maybeNotify) && isObj(cand.options) && 'scrollMargin' in cand.options) {
          return cand;
        }
      }
    }
    return null;
  }

  function measurePartitionMarginOffset(listEl, rootEl) {
    if (!listEl || !rootEl || rootEl.isConnected === false) return 0;
    const boxH = typeof rootEl.offsetHeight === 'number' ? rootEl.offsetHeight : (Number(rootEl.getBoundingClientRect?.().height) || 0);
    if (!(boxH > 0)) return 0;
    let canvas = rootEl.nextElementSibling || null;
    while (canvas && ga(canvas, 'data-ag-owned') === '1') canvas = canvas.nextElementSibling || null;
    if (canvas && typeof canvas.offsetTop === 'number' && typeof rootEl.offsetTop === 'number' && canvas.offsetTop > rootEl.offsetTop) {
      return Math.round(canvas.offsetTop - rootEl.offsetTop);
    }
    return Math.round(boxH);
  }

  function createHostBridge({ win, doc, hostStore = null, hostServices = null, hostRouter = null, hostClient = null, onHostChange = null }) {
    let store = hostStore;
    let services = hostServices;
    let router = hostRouter;
    let client = hostClient;
    let storeUnsub = null;
    let pmsUnsub = null;
    let disposed = false;
    let snapInitialized = false;
    let lastSummariesRef = null;
    let lastProjectsRef = null;
    let lastPathname = '';
    let changeTimer = 0;
    let changePending = false;
    let lastNotifyAt = 0;
    let patchedVirt = null;
    let origVirtSetOptions = null;
    let virtBaseMargin = 0;
    let activeScrollMargin = 0;
    let observedMarginRoot = null;
    let observedMarginList = null;
    let marginResizeObs = null;
    const nativeCallbacksByProject = new Map();

    function readSnapshotRefs() {
      const st = safe(() => store?.getState?.());
      const summariesRef = readSummaries(st);
      const projectsRef = safe(() => services?.core?.projectManagementService?.projectsStateProvider?.getState?.()) || null;
      const pathname = String(win?.location?.pathname || '');
      return { summariesRef, projectsRef, pathname };
    }

    function syncSnapshotRefs() {
      const cur = readSnapshotRefs();
      lastSummariesRef = cur.summariesRef;
      lastProjectsRef = cur.projectsRef;
      lastPathname = cur.pathname;
      snapInitialized = true;
    }

    function emitHostChangeThrottled(force = false) {
      if (disposed || !isFn(onHostChange)) return;
      const cur = readSnapshotRefs();
      if (
        !force &&
        snapInitialized &&
        cur.summariesRef === lastSummariesRef &&
        cur.projectsRef === lastProjectsRef &&
        cur.pathname === lastPathname
      ) {
        return;
      }
      lastSummariesRef = cur.summariesRef;
      lastProjectsRef = cur.projectsRef;
      lastPathname = cur.pathname;
      snapInitialized = true;

      const now = Date.now();
      const elapsed = lastNotifyAt > 0 ? now - lastNotifyAt : CHANGE_THROTTLE_MS;
      if (elapsed >= CHANGE_THROTTLE_MS && !changeTimer) {
        lastNotifyAt = now;
        onHostChange();
        return;
      }
      changePending = true;
      if (!changeTimer) {
        const waitMs = Math.max(16, CHANGE_THROTTLE_MS - Math.max(0, elapsed));
        changeTimer = setTimeout(() => {
          changeTimer = 0;
          if (disposed || !changePending) return;
          changePending = false;
          lastNotifyAt = Date.now();
          onHostChange();
        }, waitMs);
        changeTimer?.unref?.();
      }
    }

    function bindSubscriptions() {
      if (disposed) return;
      if (!snapInitialized && (store || services)) syncSnapshotRefs();
      if (store && !storeUnsub && isFn(store.subscribe)) {
        storeUnsub = store.subscribe(() => emitHostChangeThrottled(false));
      }
      const pms = services?.core?.projectManagementService;
      if (pms && !pmsUnsub && isFn(pms.onDidAnyProjectChange)) {
        const disp = safe(() => pms.onDidAnyProjectChange(() => emitHostChangeThrottled(false)));
        if (isFn(disp?.dispose)) pmsUnsub = () => safe(() => disp.dispose());
        else if (isFn(disp)) pmsUnsub = disp;
      }
    }

    function probe() {
      if (store && services && router && client) {
        bindSubscriptions();
        return true;
      }
      const rootEl = doc?.getElementById?.('root') || doc?.body?.firstElementChild;
      const rawFiber = findFiber(rootEl, '__reactContainer$');
      const start = rawFiber?.current || rawFiber?.stateNode?.current || rawFiber;
      if (!start) {
        bindSubscriptions();
        return Boolean(store && services);
      }
      const seen = new Set(), q = [start];
      for (let i = 0; i < q.length && i < 9000; i++) {
        const f = q[i];
        if (!isObj(f) || seen.has(f)) continue;
        seen.add(f);
        const mp = f.memoizedProps, v = mp?.value;
        if (!store && v?.store?.getState) store = v.store;
        if (!services && v?.core?.projectManagementService) services = v;
        if (!router && v?.navigate && v?.state?.location) router = v;
        if (!router && mp?.router?.navigate) router = mp.router;
        if (!client && isFn(v?.updateConversationAnnotations) && isFn(v?.deleteCascadeTrajectory)) client = v;
        if (store && services && router && client) break;
        if (f.child) q.push(f.child);
        if (f.sibling) q.push(f.sibling);
      }
      bindSubscriptions();
      return Boolean(store && services);
    }

    function readNativeProjectOrder() {
      const order = new Map();
      let f = findFiber(qs(doc, SIDEBAR_SEL));
      for (let d = 0; d < 10 && f; d++, f = f.return) {
        const items = f.memoizedProps?.items;
        if (isArr(items) && 'onToggleCollapseSection' in f.memoizedProps) {
          let idx = 0;
          for (let i = 0; i < items.length; i++) {
            const it = items[i];
            if (it?.type === 'header' && isStr(it.id) && it.id.startsWith('header-')) order.set(it.id.slice(7), idx++);
          }
          return order;
        }
      }
      return order;
    }

    function readProjects() {
      probe();
      const result = [], seen = new Set();
      const provider = services?.core?.projectManagementService?.projectsStateProvider;
      const fromHostCatalog = isFn(provider?.getState);
      const list = safe(() => provider?.getState?.()) || [];
      if (isArr(list)) {
        for (const entry of list) {
          if (!isObj(entry)) continue;
          const proj = isObj(entry.project) ? entry.project : entry;
          const id = isStr(proj.id) && proj.id.trim() ? proj.id.trim() : '';
          if (!id || seen.has(id) || id === 'outside-of-project' || isObj(proj.sidecar)) continue;
          seen.add(id);
          const pathKeys = [];
          const addKey = (rawUri) => {
            const k = rawUri ? normalizeUriKey(rawUri) : '';
            if (k && !pathKeys.includes(k)) pathKeys.push(k);
          };
          addKey(proj.path || proj.rootPath || proj.uri?.fsPath || '');
          const resources = proj?.projectResources?.resources;
          if (isArr(resources)) {
            for (const res of resources) {
              const v = res?.type?.value;
              addKey(isStr(v) ? v : v?.folderUri || v?.uri || v?.path || '');
            }
          }
          result.push({ id, name: String(proj.name || proj.label || id).trim(), pathKeys, raw: proj });
        }
      }
      const nativeOrder = readNativeProjectOrder();
      if (nativeOrder.size > 0) {
        result.sort((a, b) => (nativeOrder.get(a.id) ?? 1e9) - (nativeOrder.get(b.id) ?? 1e9) || a.name.localeCompare(b.name));
      }
      return { projects: result, seenIds: seen, fromHostCatalog };
    }

    function readConversationsByProject(projects, untitledLabel) {
      probe();
      const map = new Map(), pathToProjectIds = new Map();
      for (const p of projects) {
        map.set(p.id, []);
        for (const k of p.pathKeys) {
          if (!pathToProjectIds.has(k)) pathToProjectIds.set(k, []);
          pathToProjectIds.get(k).push(p.id);
        }
      }
      const st = safe(() => store?.getState?.());
      const summaries = readSummaries(st) || {};
      for (const [cid, s] of Object.entries(summaries)) {
        if (!cid || !isVisibleConversation(s)) continue;
        const matched = new Set(), tm = s.trajectoryMetadata, ann = s.annotations;
        const directPid = s.projectId || s.workspaceId || tm?.projectId || tm?.workspaceId || '';
        if (directPid && map.has(directPid)) matched.add(directPid);
        else for (const ws of isArr(s.workspaces) ? s.workspaces : []) {
          const uris = isStr(ws) ? [ws] : [ws?.workspaceFolderAbsoluteUri, ws?.gitRootAbsoluteUri, ws?.uri, ws?.path].filter(Boolean);
          for (const rawUri of uris) {
            const pids = pathToProjectIds.get(normalizeUriKey(rawUri));
            if (pids) for (const pid of pids) matched.add(pid);
          }
        }
        if (matched.size === 0) continue;
        const nativeRow = qs(doc, `[data-testid="conversation-row-sidebar"][data-cascade-id="${cssEsc(cid)}"]`);
        const waitInfo = resolveWaitingState(s, nativeRow);
        const item = {
          cascadeId: cid,
          title: String(ann?.title || s.summary || s.title || '').trim() || untitledLabel,
          updatedAt: parseTsMs(s.lastModifiedTime) || parseTsMs(s.updatedAt) || parseTsMs(s.createdTime) || 0,
          pinned: Boolean(ann?.pinned),
          unread: Boolean(ann?.markedAsUnread),
          conversationGroupId: String(ann?.conversationGroupId || ''),
          running: isRunningConversation(s),
          waiting: waitInfo.waiting,
          waitingKind: waitInfo.waitingKind,
        };
        for (const pid of matched) map.get(pid).push(item);
      }
      for (const arr of map.values()) arr.sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.updatedAt - a.updatedAt);
      return map;
    }

    function getActiveCascadeId() {
      const m = String(win?.location?.pathname || '').match(/\/c\/([^/?#]+)/);
      if (m && m[1]) return safe(() => decodeURIComponent(m[1])) || m[1];
      return String(ga(qs(doc, '[data-testid="conversation-row-sidebar"][data-selected="true"]'), 'data-cascade-id') || '').trim();
    }

    function navigateViaHost(routerArgs, fallbackHref) {
      probe();
      if (isFn(router?.navigate)) {
        for (const arg of routerArgs) {
          if (safe(() => router.navigate(arg)) !== undefined) return;
        }
      }
      const existing = qs(doc, `a[href="${cssEsc(fallbackHref)}"]`);
      if (existing) { existing.click(); return; }
      if (win?.history?.pushState) {
        win.history.pushState({}, '', fallbackHref);
        if (isFn(win.PopStateEvent)) win.dispatchEvent(new win.PopStateEvent('popstate'));
      }
    }

    function captureCallbacksFromRow(projectId, rowEl) {
      const cbs = extractProjectCallbacksFromRow(rowEl);
      if (cbs && projectId) nativeCallbacksByProject.set(projectId, cbs);
      return cbs;
    }

    function captureAllNativeProjectCallbacks() {
      const list = qs(doc, SIDEBAR_SEL);
      if (!list) return;
      for (const r of list.querySelectorAll('[data-sidebar-section-drop-id]')) {
        const pid = ga(r, 'data-sidebar-section-drop-id');
        if (!pid || pid === 'main-section-header' || pid === 'standalone' || !qs(r, '[data-testid="project-header"]')) continue;
        captureCallbacksFromRow(pid, r);
      }
    }

    function getNativeProjectCallbacks(projectId) {
      const row = qs(doc, `${SIDEBAR_SEL} [data-sidebar-section-drop-id="${cssEsc(projectId)}"]`);
      return (row ? captureCallbacksFromRow(projectId, row) : null) || nativeCallbacksByProject.get(projectId) || null;
    }

    function findNativeConvMenuItem(cid, id, subId) {
      const row = cid && qs(doc, `[data-testid="conversation-row-sidebar"][data-cascade-id="${cssEsc(cid)}"]`);
      let f = findFiber(row);
      for (let d = 0; d < 12 && f; d++, f = f.return) {
        if (!isFn(f.memoizedProps?.items)) continue;
        const items = safe(() => f.memoizedProps.items());
        const hit = isArr(items) && items.find((it) => it && it.id === id);
        if (!hit) return null;
        return subId ? (isArr(hit.items) && hit.items.find((s) => s && s.id === subId)) || null : hit;
      }
      return null;
    }

    function tryNative(cid, id, subId) {
      const it = findNativeConvMenuItem(cid, id, subId);
      return isFn(it?.onClick) && safe(() => (it.onClick(), 1)) !== undefined;
    }

    function isConversationOpenInPane(cid) {
      if (!cid) return false;
      probe();
      const rootNode = safe(() => store?.getState?.()?.multiConvoLayout?.rootNode);
      if (isObj(rootNode)) {
        const stack = [rootNode];
        while (stack.length) {
          const n = stack.pop();
          if (!isObj(n)) continue;
          if (n.type === 'pane' && n.cascadeId === cid) return true;
          if (isArr(n.children)) for (let i = 0; i < n.children.length; i++) stack.push(n.children[i]);
          if (n.first) stack.push(n.first);
          if (n.second) stack.push(n.second);
        }
      }
      return getActiveCascadeId() === cid;
    }

    const navHomeIfActive = (cid) => { if (getActiveCascadeId() === cid) navigateViaHost([{ to: '/' }], '/'); };

    async function runClient(fn) {
      try { await fn(); return { ok: true }; }
      catch (err) { return { ok: false, error: err }; }
    }

    function updateAnnotations(cid, ann) {
      probe();
      if (!cid || !isFn(client?.updateConversationAnnotations)) return Promise.resolve({ ok: false });
      return runClient(() => client.updateConversationAnnotations(cid, ann, true));
    }

    async function archiveConversation(cid) {
      if (!cid) return { ok: false };
      probe();
      if (isFn(client?.updateConversationAnnotations)) {
        const r = await updateAnnotations(cid, { archived: true });
        if (r.ok) navHomeIfActive(cid);
        return r;
      }
      return tryNative(cid, 'archive') ? { ok: true, silent: true } : { ok: false };
    }

    const unarchiveConversation = (cid) => updateAnnotations(cid, { archived: false });
    const togglePinConversation = (cid, next, gid = '') =>
      updateAnnotations(cid, next && gid ? { pinned: true, conversationGroupId: '' } : { pinned: Boolean(next) });
    const setConversationUnread = (cid, unread) =>
      (!unread && tryNative(cid, 'mark-read') ? Promise.resolve({ ok: true }) : updateAnnotations(cid, { markedAsUnread: Boolean(unread) }));

    function renameConversation(cid, raw) {
      const title = String(raw || '').trim().slice(0, 200);
      return title ? updateAnnotations(cid, { title }) : Promise.resolve({ ok: false });
    }

    async function stopConversation(cid) {
      if (!cid) return { ok: false };
      if (tryNative(cid, 'stop')) return { ok: true };
      probe();
      const fn = client?.cancelCascadeInvocation || client?.forceStopCascadeTree;
      return isFn(fn) ? runClient(() => fn.call(client, { conversationId: cid })) : { ok: false };
    }

    async function deleteConversation(cid) {
      probe();
      if (!cid || !isFn(client?.deleteCascadeTrajectory)) return { ok: false };
      const r = await runClient(() => client.deleteCascadeTrajectory(cid));
      if (r.ok) navHomeIfActive(cid);
      return r;
    }

    function splitConversation(cid, mode, pid) {
      if (!cid) return { ok: false };
      if (tryNative(cid, 'split', mode === 'right' ? 'split-0' : mode === 'down' ? 'split-1' : 'split-2')) return { ok: true };
      if (mode === 'replace') {
        navigateViaHost([{ to: '/', search: pid ? { project: pid } : {} }], pid ? `/?project=${encodeURIComponent(pid)}` : '/');
        return { ok: true };
      }
      probe();
      const cs = services?.core?.commandsService;
      if ((mode === 'right' || mode === 'down') && isConversationOpenInPane(cid) && isFn(cs?.executeCommand)) {
        if (safe(() => cs.executeCommand(mode === 'right' ? 'splitConvoHorizontal' : 'splitConvoVertical')) !== undefined) return { ok: true };
      }
      return { ok: false, unsupported: true };
    }

    function copyText(text) {
      const s = String(text || '');
      if (!s) return false;
      probe();
      const cb = services?.editor?.clipboardService;
      if (isFn(cb?.writeText)) { safe(() => cb.writeText(s)); return true; }
      if (win?.navigator?.clipboard?.writeText) { win.navigator.clipboard.writeText(s).catch(() => {}); return true; }
      return false;
    }

    const notifyVirtMargin = (virt, setFn, scrollMargin) => safe(() => {
      setFn.call(virt, Object.assign({}, virt.options, { scrollMargin }));
      virt.getMeasurements?.();
      virt.maybeNotify?.();
    });

    function restoreVirtualizerMargin() {
      if (marginResizeObs) { safe(() => marginResizeObs.disconnect()); marginResizeObs = null; }
      observedMarginRoot = null; observedMarginList = null;
      const virt = patchedVirt, origSet = origVirtSetOptions, base = virtBaseMargin, hadOffset = activeScrollMargin !== 0;
      patchedVirt = null; origVirtSetOptions = null; virtBaseMargin = 0; activeScrollMargin = 0;
      if (virt && origSet) {
        if (virt.setOptions?._agPrismScrollMarginPatch) virt.setOptions = origSet;
        if (hadOffset && isObj(virt.options)) notifyVirtMargin(virt, origSet, base);
      }
    }

    function applyVirtualizerScrollMargin(listEl, rootEl) {
      if (disposed) return 0;
      if (!listEl || !rootEl || rootEl.isConnected === false) { restoreVirtualizerMargin(); return 0; }
      const bus = win?.__agPrismDomBus || G.__agPrismDomBus;
      if (bus?.isTransitionGuarded?.()) return activeScrollMargin;
      const nextMargin = measurePartitionMarginOffset(listEl, rootEl), virt = findSidebarVirtualizer(listEl);
      if (!virt) { if (patchedVirt) restoreVirtualizerMargin(); return nextMargin; }
      if (patchedVirt && patchedVirt !== virt) restoreVirtualizerMargin();
      let newlyPatched = false;
      if (!patchedVirt) {
        const existingOrig = virt.setOptions?._agPrismOrigSetOptions;
        origVirtSetOptions = isFn(existingOrig) ? existingOrig : virt.setOptions;
        virtBaseMargin = isFn(virt.setOptions?._agPrismGetBaseMargin)
          ? virt.setOptions._agPrismGetBaseMargin()
          : (Number(virt.options?.scrollMargin) || 0);
        const wrappedSetOptions = function (nextOpts) {
          const base = Number(nextOpts?.scrollMargin) || 0;
          virtBaseMargin = base;
          return origVirtSetOptions.call(this, isObj(nextOpts) ? Object.assign({}, nextOpts, { scrollMargin: base + activeScrollMargin }) : nextOpts);
        };
        wrappedSetOptions._agPrismScrollMarginPatch = true;
        wrappedSetOptions._agPrismOrigSetOptions = origVirtSetOptions;
        wrappedSetOptions._agPrismGetBaseMargin = () => virtBaseMargin;
        virt.setOptions = wrappedSetOptions;
        patchedVirt = virt;
        newlyPatched = true;
      }
      if (newlyPatched || nextMargin !== activeScrollMargin || (Number(virt.options?.scrollMargin) || 0) !== virtBaseMargin + nextMargin) {
        activeScrollMargin = nextMargin;
        notifyVirtMargin(virt, origVirtSetOptions, virtBaseMargin + activeScrollMargin);
      }
      return activeScrollMargin;
    }

    function syncScrollMargin(listEl, rootEl) {
      if (disposed) return 0;
      if (!listEl || !rootEl || rootEl.isConnected === false) { restoreVirtualizerMargin(); return 0; }
      const RO = win?.ResizeObserver || G.ResizeObserver;
      if (isFn(RO)) {
        if (!marginResizeObs) marginResizeObs = new RO(() => {
          if (disposed) return;
          const bus = win?.__agPrismDomBus || G.__agPrismDomBus;
          if (bus?.isTransitionGuarded?.()) return;
          applyVirtualizerScrollMargin(observedMarginList, observedMarginRoot);
        });
        if (observedMarginRoot !== rootEl) {
          if (observedMarginRoot) safe(() => marginResizeObs.unobserve(observedMarginRoot));
          observedMarginRoot = rootEl;
          safe(() => marginResizeObs.observe(rootEl));
        }
      } else {
        observedMarginRoot = rootEl;
      }
      observedMarginList = listEl;
      return applyVirtualizerScrollMargin(listEl, rootEl);
    }

    function dispose() {
      disposed = true;
      restoreVirtualizerMargin();
      if (changeTimer) { clearTimeout(changeTimer); changeTimer = 0; }
      changePending = false;
      if (storeUnsub) { safe(storeUnsub); storeUnsub = null; }
      if (pmsUnsub) { safe(pmsUnsub); pmsUnsub = null; }
      nativeCallbacksByProject.clear();
    }

    return {
      probe,
      readProjects,
      readConversationsByProject,
      getActiveCascadeId,
      navigateToConversation: (cascadeId) => {
        if (!cascadeId) return;
        const href = `/c/${encodeURIComponent(cascadeId)}`;
        navigateViaHost([{ to: '/c/$cascadeId', params: { cascadeId } }, { to: href }], href);
      },
      navigateToNewConversation: (projectId) => {
        if (!projectId) return;
        navigateViaHost([{ to: '/', search: { project: projectId } }], `/?project=${encodeURIComponent(projectId)}`);
      },
      captureCallbacksFromRow,
      captureAllNativeProjectCallbacks,
      getNativeProjectCallbacks,
      isConversationOpenInPane,
      archiveConversation,
      unarchiveConversation,
      togglePinConversation,
      setConversationUnread,
      renameConversation,
      stopConversation,
      deleteConversation,
      splitConversation,
      copyText,
      syncScrollMargin,
      dispose,
    };
  }

  const FORBIDDEN_PARTITION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const hasOwn = Object.prototype.hasOwnProperty;
  const isSafeMapKey = (k) => isStr(k) && k.length > 0 && !FORBIDDEN_PARTITION_KEYS.has(k);
  const copySafeMap = (src, pickVal) => {
    const out = Object.create(null);
    if (!isObj(src) || isArr(src)) return out;
    let count = 0;
    for (const k of Object.keys(src)) {
      if (count >= 500) break;
      if (!hasOwn.call(src, k)) continue;
      const pid = isStr(k) ? k.trim().slice(0, 128) : '';
      const val = isSafeMapKey(pid) ? pickVal(src[k]) : undefined;
      if (val === undefined) continue;
      if (!hasOwn.call(out, pid)) count += 1;
      out[pid] = val;
    }
    return out;
  };

  function normalizePartitionsState(parsed) {
    const def = { version: 1, partitions: [], projectToPartition: Object.create(null), expandedProjects: Object.create(null) };
    if (!isObj(parsed) || isArr(parsed)) return def;
    const partitions = [], validIds = new Set();
    if (isArr(parsed.partitions)) {
      for (const p of parsed.partitions) {
        if (partitions.length >= 100) break;
        if (!isObj(p)) continue;
        const id = isStr(p.id) ? p.id.trim().slice(0, 80) : '';
        const name = isStr(p.name) ? p.name.trim().slice(0, 60) : '';
        if (!id || !name || validIds.has(id)) continue;
        validIds.add(id);
        partitions.push({ id, name, collapsed: Boolean(p.collapsed) });
      }
    }
    const p2p = copySafeMap(parsed.projectToPartition, (v) => {
      const partId = isStr(v) ? v.trim().slice(0, 80) : '';
      return validIds.has(partId) ? partId : undefined;
    });
    const exp = copySafeMap(parsed.expandedProjects, (v) => (v ? true : undefined));
    return { version: 1, partitions, projectToPartition: p2p, expandedProjects: exp };
  }

  function buildPartitionsRenderSig({ enabled, lang, nowLabel, state, activeCid, projects, projectsByPart, convsByProject, showAllConvsFor, maxVisibleConvs, formatRelativeTime }) {
    const parts = [enabled ? '1' : '0', lang, activeCid || ''];
    for (const p of state.partitions) {
      parts.push(`P:${p.id}:${p.name}:${p.collapsed ? 1 : 0}:${(projectsByPart.get(p.id) || []).length}`);
      if (p.collapsed) continue;
      for (const proj of projectsByPart.get(p.id) || []) {
        const exp = Boolean(state.expandedProjects && hasOwn.call(state.expandedProjects, proj.id) && state.expandedProjects[proj.id]);
        const sa = showAllConvsFor.has(proj.id);
        parts.push(`J:${proj.id}:${proj.name}:${exp ? 1 : 0}:${sa ? 1 : 0}`);
        if (!exp) continue;
        const convs = convsByProject.get(proj.id) || [];
        const lim = sa ? convs.length : Math.min(convs.length, maxVisibleConvs);
        parts.push(`N:${convs.length}`);
        for (let i = 0; i < lim; i++) {
          const c = convs[i];
          parts.push(`C:${c.cascadeId}:${c.title}:${c.pinned ? 1 : 0}:${c.unread ? 1 : 0}:${c.running ? 1 : 0}:${c.running ? '' : formatRelativeTime(c.updatedAt, nowLabel)}`);
        }
      }
    }
    parts.push(`K:${projects.length}`);
    return parts.join('\x1f');
  }

  const hostApi = {
    CHANGE_THROTTLE_MS,
    normalizeUriKey,
    parseTsMs,
    isVisibleConversation,
    isRunningConversation,
    extractProjectCallbacksFromRow,
    findSidebarVirtualizer,
    measurePartitionMarginOffset,
    normalizePartitionsState,
    buildPartitionsRenderSig,
    createHostBridge,
  };
  G.__agPrismProjectPartitionsHost = hostApi;
  if (typeof window !== 'undefined') window.__agPrismProjectPartitionsHost = hostApi;
  if (typeof module === 'object' && module.exports) module.exports = hostApi;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
