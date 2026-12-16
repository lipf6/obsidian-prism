(() => {
  const g = typeof window !== 'undefined' ? window : globalThis;
  if (!g) return;
  const KEY = '__agPrismHostLsBridge';
  if (g[KEY] && g[KEY].version >= 1 && typeof g[KEY].callLs === 'function') return;

  const ALLOWED_METHODS = new Set(['getCodeActionDiff', 'getTurnDiff', 'forkConversation', 'getCascadeTrajectory']);
  const LS_TTL_MS = 15000;
  let cachedLsBox = null;
  let lastMissAt = 0;

  const isObj = (v) => Boolean(v && typeof v === 'object');
  const isFn = (v) => typeof v === 'function';
  const strNe = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');
  const isLsObj = (v) => Boolean(isObj(v) && isFn(v.getCascadeTrajectory));

  let cachedFiberKey = '', cachedContainerKey = '';
  const findFiber = (el) => {
    try {
      if (!isObj(el)) return null;
      const f = (cachedFiberKey && el[cachedFiberKey]) || (cachedContainerKey && el[cachedContainerKey]);
      if (f) return f;
      for (const k of Object.keys(el)) {
        if (k.startsWith('__reactFiber$')) return el[cachedFiberKey = k] || null;
        if (k.startsWith('__reactContainer$')) return el[cachedContainerKey = k] || null;
      }
    } catch {}
    return null;
  };

  const saveLs = (ls) => {
    if (!isLsObj(ls)) return;
    cachedLsBox = { ref: typeof WeakRef === 'function' ? new WeakRef(ls) : ls, at: Date.now() };
    lastMissAt = 0;
  };

  const readCachedLs = () => {
    try {
      if (!cachedLsBox) return null;
      if (Date.now() - cachedLsBox.at >= LS_TTL_MS) { cachedLsBox = null; return null; }
      const val = typeof cachedLsBox.ref?.deref === 'function' ? cachedLsBox.ref.deref() : cachedLsBox.ref;
      if (isLsObj(val)) return val;
      cachedLsBox = null;
    } catch {}
    return null;
  };

  const scanAnchorsForLs = () => {
    try {
      if (typeof document === 'undefined' || !document.querySelectorAll) return null;
      const anchors = document.querySelectorAll(
        '[data-testid="conversation-view"],[data-testid="agent-input-box"],[data-testid="sidebar"],[data-testid="new-conversation-button"]'
      );
      for (let i = 0; i < anchors.length; i++) {
        for (let f = findFiber(anchors[i]), d = 0; f && d < 64; f = f.return, d++) {
          if (isLsObj(f.memoizedProps?.value)) return f.memoizedProps.value;
          for (let ctx = f.dependencies?.firstContext; ctx; ctx = ctx.next) {
            if (isLsObj(ctx.memoizedValue)) return ctx.memoizedValue;
          }
        }
      }
    } catch {}
    return null;
  };

  const scanRootBfsForLs = () => {
    try {
      if (typeof document === 'undefined') return null;
      const rootFiber = findFiber(document.getElementById?.('root') || document.body);
      if (!rootFiber) return null;
      const queue = [rootFiber], seen = new Set();
      let qi = 0;
      while (qi < queue.length && seen.size < 2500) {
        const f = queue[qi++];
        if (!f || seen.has(f)) continue;
        seen.add(f);
        if (isLsObj(f.memoizedProps?.value)) return f.memoizedProps.value;
        if (f.child) queue.push(f.child);
        if (f.sibling) queue.push(f.sibling);
      }
    } catch {}
    return null;
  };

  const getLs = (forceRescan = false) => {
    try {
      if (!forceRescan) {
        const cached = readCachedLs();
        if (cached) return cached;
        if (lastMissAt && Date.now() - lastMissAt < 4000) return null;
      }
      const found = scanAnchorsForLs() || scanRootBfsForLs();
      if (found) { saveLs(found); return found; }
      lastMissAt = Date.now();
    } catch {}
    return null;
  };

  const callLs = async (method, payload) => {
    try {
      if (typeof method !== 'string' || !ALLOWED_METHODS.has(method)) return null;
      let ls = getLs(false);
      if (!ls || !isFn(ls[method])) ls = getLs(true);
      if (!ls || !isFn(ls[method])) return null;
      return await ls[method](payload);
    } catch { return null; }
  };

  const readCascadeId = (el = null) => {
    try {
      const cv = el?.closest?.('[data-cascade-id], [data-testid="conversation-view"]')
        || (typeof document !== 'undefined' ? document.querySelector?.('[data-testid="conversation-view"], [data-cascade-id]') : null);
      const attrId = strNe(cv?.getAttribute?.('data-cascade-id'));
      if (attrId && attrId !== 'conversation') return attrId;
      if (typeof location !== 'undefined' && typeof location.pathname === 'string') {
        const m = location.pathname.match(/\/c\/([0-9a-f-]{36})/i);
        if (m && m[1]) return m[1];
      }
      const targets = [el, cv].filter(Boolean);
      for (let i = 0; i < targets.length; i++) {
        for (let f = findFiber(targets[i]), d = 0; f && d < 40; f = f.return, d++) {
          const p = f.memoizedProps || f.pendingProps;
          const cid = strNe(p?.cascadeId) || strNe(p?.trajectoryId);
          if (cid && cid !== 'conversation') return cid;
          const store = p?.store;
          if (isFn(store?.getState)) {
            const cs = store.getState()?.conversation?.convoState;
            if (cs?.type === 'active' && strNe(cs.cascadeId)) return strNe(cs.cascadeId);
            if (cs?.type === 'subagent' && strNe(cs.childConversationId)) return strNe(cs.childConversationId);
          }
        }
      }
    } catch {}
    return null;
  };

  const normalizeMediaItem = (item) => {
    if (!isObj(item)) return null;
    const uri = strNe(item.uri || item.fileUri || item.path || item.url);
    const mimeType = strNe(item.inlineData?.mimeType) || strNe(item.mimeType || item.mime);
    const data = strNe(item.data || item.inlineData?.data || item.base64);
    if (!uri && !data) return null;
    return { uri: uri || null, mimeType: mimeType || null, data: data || null };
  };

  const readStepMeta = (el) => {
    try {
      if (!el || typeof el !== 'object') return null;
      const uris = [], seenUris = new Set(), media = [];
      const pushUri = (u) => { const s = strNe(u); if (s && !seenUris.has(s)) { seenUris.add(s); uris.push(s); } };
      const stepNode = el.closest?.('[data-step-index], [data-uri]') || el;
      pushUri(el.getAttribute?.('data-uri') || stepNode.getAttribute?.('data-uri'));
      pushUri(el.getAttribute?.('data-file-path') || el.getAttribute?.('data-path'));
      const titleAttr = strNe(el.getAttribute?.('title'));
      if (titleAttr && (titleAttr.includes('/') || titleAttr.includes('\\') || titleAttr.startsWith('file:'))) pushUri(titleAttr);

      const rawIdx = el.getAttribute?.('data-step-index') ?? stepNode.getAttribute?.('data-step-index');
      let stepIndex = rawIdx !== null && rawIdx !== undefined && rawIdx !== '' && Number.isFinite(Number(rawIdx)) ? Number(rawIdx) : null;
      let cascadeId = null, workspaceRoot = null;

      for (let f = findFiber(el), d = 0; f && d < 8; f = f.return, d++) {
        const p = f.memoizedProps || f.pendingProps;
        if (!isObj(p)) continue;
        const step = p.step || p.trajectoryStep || p.item || p.value;
        const srcInfo = p.metadata?.sourceTrajectoryStepInfo || step?.metadata?.sourceTrajectoryStepInfo || p.sourceTrajectoryStepInfo;
        pushUri(step?.value?.absolutePathUri || step?.absolutePathUri || p.absolutePathUri || p.uri || p.fileUri);
        if (srcInfo) {
          pushUri(srcInfo.absolutePathUri || srcInfo.uri);
          if (stepIndex === null && Number.isFinite(Number(srcInfo.stepIndex))) stepIndex = Number(srcInfo.stepIndex);
          if (!cascadeId) cascadeId = strNe(srcInfo.cascadeId) || null;
        }
        if (stepIndex === null && Number.isFinite(Number(p.stepIndex ?? step?.stepIndex))) stepIndex = Number(p.stepIndex ?? step?.stepIndex);
        if (!cascadeId) cascadeId = strNe(p.cascadeId || step?.cascadeId) || null;
        if (!workspaceRoot) workspaceRoot = strNe(p.workspaceRoot || p.workspaceUri || step?.workspaceRoot) || null;
        const gm = step?.generatedMedia ?? step?.value?.generatedMedia ?? p.generatedMedia;
        const gmList = Array.isArray(gm) ? gm : gm ? [gm] : [];
        for (let i = 0; i < gmList.length; i++) {
          const norm = normalizeMediaItem(gmList[i]);
          if (norm) { media.push(norm); if (norm.uri) pushUri(norm.uri); }
        }
      }

      if (!cascadeId) cascadeId = readCascadeId(el);
      if (uris.length === 0 && media.length === 0 && stepIndex === null && !cascadeId && !workspaceRoot) return null;
      return { uri: uris[0] || null, uris, media, stepIndex, cascadeId: cascadeId || null, workspaceRoot: workspaceRoot || null };
    } catch { return null; }
  };

  const readTurnMeta = (toolbarOrTurnEl) => {
    try {
      if (!toolbarOrTurnEl || typeof toolbarOrTurnEl !== 'object') return null;
      let steps = null, cascadeId = null, stepIndex = null, workspaceRoot = null;
      for (let f = findFiber(toolbarOrTurnEl), d = 0; f && d < 6; f = f.return, d++) {
        const p = f.memoizedProps || f.pendingProps;
        if (!isObj(p)) continue;
        const candSteps = Array.isArray(p.steps) ? p.steps : Array.isArray(p.turn?.steps) ? p.turn.steps : Array.isArray(p.message?.steps) ? p.message.steps : null;
        if (!steps && candSteps) steps = candSteps;
        if (!cascadeId) cascadeId = strNe(p.cascadeId || p.trajectoryId || p.turn?.cascadeId) || null;
        if (stepIndex === null) {
          const idx = p.stepIndex ?? p.turnIndex ?? p.turn?.stepIndex;
          if (idx !== undefined && idx !== null && Number.isFinite(Number(idx))) stepIndex = Number(idx);
        }
        if (!workspaceRoot) workspaceRoot = strNe(p.workspaceRoot || p.workspaceUri || p.turn?.workspaceRoot) || null;
        if (steps && cascadeId && stepIndex !== null) break;
      }
      if (!cascadeId) cascadeId = readCascadeId(toolbarOrTurnEl);
      if (!steps && !cascadeId && stepIndex === null && !workspaceRoot) return null;
      return { steps: steps || [], cascadeId: cascadeId || null, stepIndex, workspaceRoot: workspaceRoot || null };
    } catch { return null; }
  };

  g[KEY] = Object.freeze({
    version: 1,
    allowedMethods: Object.freeze([...ALLOWED_METHODS]),
    getLs,
    callLs,
    readStepMeta,
    readTurnMeta,
    readCascadeId,
  });
})();
