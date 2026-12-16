// Obsidian Prism - Ch24 Context Guard (2/3): Fiber silent RPC, busy probe, CID guard & vial card
(function (root) {
  'use strict';
  const globalRoot = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!globalRoot) return;
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const getAttr = (el, key) => el?.getAttribute?.(key) ?? null;
  const setAttr = (el, key, val) => { if (el && getAttr(el, key) !== val) el.setAttribute?.(key, val); };
  const setText = (el, val) => { if (el && el.textContent !== val) el.textContent = val; };
  const qs = (el, sel) => el?.querySelector?.(sel) || null;
  const qsa = (el, sel) => Array.from(el?.querySelectorAll?.(sel) || []);

  const I18N = globalRoot.__agPrismContextGuardI18n || (typeof require === 'function' ? safe(() => require('./context-guard-i18n.js')) : null);
  const ASSETS = I18N?.ASSETS || {};
  const SEL = ASSETS.SELECTORS || ASSETS.SEL || {};
  const THRESHOLDS = ASSETS.THRESHOLDS || ['off', '75', '80', '85', '90'];
  const THRESHOLD_ORDER = ASSETS.THRESHOLD_ORDER || ['75', '80', '85', '90', 'off'];
  const GUID_RE = ASSETS.GUID_RE || /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const SCROLL_NAV_KEYS = ASSETS.SCROLL_NAV_KEYS || new Set(['PageUp', 'PageDown', 'ArrowUp', 'ArrowDown', 'Home', 'End', ' ']);
  const CARD_CSS = ASSETS.CARD_CSS || '';
  const HIDDEN_RE = /(?:^|\s)(?:hidden|invisible)(?:\s|$)/;
  const ROUTE_ATTRS = new Set(['data-cascade-id', 'data-active', 'data-focused']);
  const NO_I18N_ATTRS = [
    ['data-ag-prism-cg-owned', '1'], ['data-ag-no-i18n', '1'], ['translate', 'no'],
    ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'],
    ['data-antigravity-zh-skip', '1'], ['data-agi18n-ignore', 'true'],
  ];
  const DEFAULT_COMPACT_INFO = Object.freeze({ name: 'compact', type: 1, icon: 'collapse_all' });
  const SERVICE_TTL_MS = 2000;

  const resolveLocaleIdx = (lang, doc, win) => I18N?.resolveLocaleIdx?.(lang, doc, win) ?? 2;
  const tCopy = (key, idx) => I18N?.getCopyText?.(key, idx) ?? '';
  const routeKeyOf = (win) => { const loc = win?.location; return loc ? `${loc.pathname || ''}|${loc.search || ''}|${loc.hash || ''}` : ''; };

  function markNoTranslate(el) {
    if (!el || typeof el.setAttribute !== 'function') return el;
    for (const [key, val] of NO_I18N_ATTRS) el.setAttribute(key, val);
    return el;
  }

  function makeEl(doc, tag, className, attrs, text, kids) {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    for (const key in attrs || {}) el.setAttribute?.(key, attrs[key]);
    if (text != null) el.textContent = String(text);
    for (const child of kids || []) if (child) el.appendChild(child);
    return el;
  }

  const FLOATING_MAIN_SEL = '[data-testid="aux-pane-floating-composer"],.agy-floating-composer-pill';
  const inSidePanel = (node) => Boolean(SEL.SIDE_PANEL && !node?.closest?.(FLOATING_MAIN_SEL) && node?.closest?.(SEL.SIDE_PANEL));

  function isNodeVisible(el) {
    if (!el || el.hidden === true || el.isConnected === false || getAttr(el, 'aria-hidden') === 'true' || getAttr(el, 'hidden') !== null) return false;
    if (el.style && (el.style.display === 'none' || el.style.visibility === 'hidden')) return false;
    if (el.classList?.contains?.('hidden') || el.classList?.contains?.('invisible') || (!el.classList && HIDDEN_RE.test(String(el.className || '')))) return false;
    if (el.closest?.('[hidden],[inert],[aria-hidden="true"],.hidden,.invisible') || (SEL.COLLAPSED && el.closest?.(SEL.COLLAPSED))) return false;
    if (typeof el.checkVisibility === 'function' && !safe(() => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }))) return false;
    if (typeof el.getBoundingClientRect === 'function') {
      const rect = safe(() => el.getBoundingClientRect());
      if (rect && (rect.width <= 0 || rect.height <= 0)) return false;
    }
    return true;
  }

  const findConvView = (doc) => qs(doc, `${SEL.CONV}[data-active="true"],${SEL.CONV}[data-focused="true"]`) || qs(doc, SEL.CONV);
  const getPulseHost = (doc, scope) => {
    const convView = scope || findConvView(doc);
    if (convView && inSidePanel(convView)) return null;
    const isMainBar = (bar) => Boolean(bar && !inSidePanel(bar) && (!convView || !bar.closest?.(SEL.CONV) || bar.closest?.(SEL.CONV) === convView));
    if (convView) {
      const inside = qsa(convView, SEL.PULSE_BAR).find(isMainBar);
      if (inside) return inside;
    }
    const byId = doc?.getElementById?.('ag-prism-pulse-bar');
    if (isMainBar(byId)) return byId;
    return qsa(doc, SEL.PULSE_BAR).find(isMainBar) || null;
  };
  const noticeCount = (scope, doc) => {
    const rootEl = scope || findConvView(doc);
    return rootEl && SEL.NOTICE ? qsa(rootEl, SEL.NOTICE).filter((node) => !inSidePanel(node)).length : 0;
  };

  function isStreamingHelper(doc, convScope) {
    if (getAttr(doc?.documentElement, 'data-ag-cs-stream-active') === '1') return true;
    const scope = convScope !== undefined ? convScope : findConvView(doc);
    if (!SEL.STREAM) return false;
    const nodes = scope ? (scope.matches?.(SEL.STREAM) ? [scope, ...qsa(scope, SEL.STREAM)] : qsa(scope, SEL.STREAM)) : qsa(doc, SEL.STREAM);
    return nodes.some((el) => el && !el.disabled && !el.hasAttribute?.('disabled') && getAttr(el, 'aria-disabled') !== 'true' && !inSidePanel(el) && !(SEL.DIALOG_SKIP && el.closest?.(SEL.DIALOG_SKIP)) && isNodeVisible(el));
  }

  function hasPendingApprovalHelper(doc, cvArg) {
    const convView = cvArg !== undefined ? cvArg : findConvView(doc);
    const scopes = convView ? [convView] : [];
    if (doc && doc !== convView) scopes.push(doc);
    return scopes.some((scope) =>
      qsa(scope, SEL.APPROVAL_BOX).some((el) => el && !inSidePanel(el) && isNodeVisible(el) && !el.closest?.(`[data-testid="ask-question-entry-readonly"],${SEL.DIFF_SKIP}`) && (getAttr(el, 'data-testid') !== 'ask-question-option' || getAttr(el, 'aria-disabled') !== 'true')) ||
      qsa(scope, SEL.APPROVAL_BTN).some((btn) => btn && !inSidePanel(btn) && isNodeVisible(btn) && !btn.disabled && getAttr(btn, 'aria-disabled') !== 'true' && !btn.closest?.(`${SEL.DIFF_SKIP},[data-testid="agent-input-box"]`))
    );
  }

  const detectHostCompacting = (doc, scope) =>
    qsa(scope || findConvView(doc) || doc, SEL.COMPACTING).some((el) => !inSidePanel(el) && isNodeVisible(el) && (getAttr(el, 'data-compacting') === 'true' || /compact/i.test(String(el.textContent || ''))));

  // React Fiber CID locator (Optimization 4 cached slot)
  function readFiberSlot(rootFiber) {
    for (let fiber = rootFiber, hops = 0; fiber && hops < 24; fiber = fiber.return, hops += 1) {
      const val = fiber.memoizedProps?.cascadeId || fiber.memoizedProps?.conversationId || fiber.memoizedProps?.activeConversationId;
      if (typeof val === 'string' && GUID_RE.test(val.trim())) return val.trim().toLowerCase();
    }
    return '';
  }

  function findFiberCid(startEl, cache = null, routeKey = '', fresh = false) {
    return safe(() => {
      if (!startEl || startEl.isConnected === false) return '';
      if (cache && !cache.dirty && cache.cv === startEl && cache.route === routeKey && cache.domNode?.isConnected !== false) {
        if (!fresh && cache.cid) return cache.cid;
        if (cache.propKey) {
          const fast = readFiberSlot(cache.domNode?.[cache.propKey]);
          if (fast) { cache.cid = fast; cache.dirty = false; return fast; }
          if (fresh) { cache.cid = ''; cache.dirty = true; }
        }
      }
      for (let node = startEl, depth = 0; node && depth < 4; node = node.parentElement, depth += 1) {
        for (const propKey in node) {
          if (propKey[0] !== '_' || !propKey.startsWith('__react')) continue;
          const fiber = node[propKey];
          if (!fiber?.return) continue;
          const hit = readFiberSlot(fiber);
          if (hit) {
            if (cache) Object.assign(cache, { dirty: false, cv: startEl, route: routeKey, domNode: node, propKey, cid: hit });
            return hit;
          }
        }
      }
      if (cache && fresh) { cache.cid = ''; cache.dirty = true; }
      return '';
    }) || '';
  }

  const extractUrlCid = (win) => {
    const match = /\/c\/([0-9a-f-]{36})/i.exec(String(win?.location?.pathname || ''));
    return match && GUID_RE.test(match[1]) ? match[1].toLowerCase() : '';
  };
  const extractPaneCid = (cv, fiberFn = findFiberCid, cache = null, routeKey = '', fresh = false) => {
    const raw = String(getAttr(cv, 'data-cascade-id') || getAttr(cv?.closest?.('[data-cascade-id]'), 'data-cascade-id') || '').trim();
    return GUID_RE.test(raw) ? raw.toLowerCase() : (cv && fiberFn ? fiberFn(cv, cache, routeKey, fresh) || '' : '');
  };
  function cidState(cvOrFn, win, cache = null, fresh = false) {
    return safe(() => {
      const convView = typeof cvOrFn === 'function' ? cvOrFn() : cvOrFn;
      const paneCid = extractPaneCid(convView, findFiberCid, cache, routeKeyOf(win), fresh);
      const urlCid = extractUrlCid(win);
      const cidMismatch = Boolean(urlCid && paneCid && urlCid !== paneCid);
      return { cid: cidMismatch ? '' : (paneCid || urlCid || 'default-session'), paneCid, urlCid, cidMismatch };
    }) || { cid: 'default-session', paneCid: '', urlCid: '', cidMismatch: false };
  }
  const detectCascadeIdHelper = (cvOrFn, win, cache = null, fresh = false) => {
    const state = cidState(cvOrFn, win, cache, fresh);
    return state.cidMismatch ? '' : (state.cid || 'default-session');
  };

  // Verified React Fiber host service locator (ls, store, agentMgr, modelValue, compactInfo)
  const unwrapWeak = (ref) => (ref && typeof WeakRef === 'function' && ref instanceof WeakRef ? ref.deref() || null : ref || null);
  const wrapWeak = (val) => (val && typeof val === 'object' ? (typeof WeakRef === 'function' ? new WeakRef(val) : val) : null);

  function pickModelFromStore(store, cascadeId) {
    const state = safe(() => store?.getState?.());
    const byConvObj = cascadeId && cascadeId !== 'default-session' ? state?.modelSelection?.byConversation?.[cascadeId] : undefined;
    const byConv = byConvObj?.model ?? byConvObj?.value;
    const defVal = state?.modelSelection?.default?.model ?? state?.modelSelection?.default?.value;
    const firstAlias = state?.userStatus?.cascadeModelConfigData?.clientModelConfigs?.[0]?.modelOrAlias;
    const firstCfg = firstAlias?.choice?.value ?? firstAlias?.model;
    return byConv ?? defVal ?? firstCfg ?? state?.userStatus?.defaultModelConfig?.model ?? state?.userStatus?.defaultModelConfig?.value;
  }

  function inspectCandidate(val, found) {
    if (!val || typeof val !== 'object') return;
    if (!found.ls && typeof val.sendUserCascadeMessage === 'function') found.ls = val;
    if (!found.ls && typeof val.languageServerClient?.sendUserCascadeMessage === 'function') found.ls = val.languageServerClient;
    if (!found.store && typeof val.getState === 'function' && typeof val.dispatch === 'function') found.store = val;
    if (!found.agentMgr && typeof val.peek === 'function' && typeof val.getState !== 'function') found.agentMgr = val;
    const cfgMod = val.currentModelConfig?.model ?? val.currentModelConfig?.value ?? val.currentModelConfig?.choice?.value;
    if (found.inputModelValue === undefined && cfgMod !== undefined && cfgMod !== null && cfgMod !== '') found.inputModelValue = cfgMod;
    if (!found.compactInfo && Array.isArray(val.slashCommandItems)) {
      const hit = val.slashCommandItems.find((item) => item?.title === 'compact' || item?.info?.name === 'compact');
      if (hit?.info && typeof hit.info === 'object') found.compactInfo = hit.info;
    }
  }

  function inspectFiber(fiber, found) {
    const props = fiber?.memoizedProps;
    if (props && typeof props === 'object') {
      for (const cand of [props, props.value, props.client, props.store, props.manager, props.agentManager]) inspectCandidate(cand, found);
    }
    if (fiber?.stateNode && typeof fiber.stateNode === 'object') {
      inspectCandidate(fiber.stateNode, found);
      inspectCandidate(fiber.stateNode.store, found);
    }
    let dep = fiber?.dependencies?.firstContext;
    for (let idx = 0; dep && idx < 24; dep = dep.next, idx += 1) {
      inspectCandidate(dep.memoizedValue, found);
      inspectCandidate(dep.context?._currentValue, found);
    }
  }

  function findHostServices(doc, win, cache = null, force = false, cascadeId = '', convView = null) {
    const nowMs = Date.now();
    const route = routeKeyOf(win);
    if (!force && cache && cache.route === route && (!convView || cache.cv === convView) && cache.rootConnected !== false) {
      const cachedLs = unwrapWeak(cache.lsRef);
      const cachedStore = unwrapWeak(cache.storeRef);
      const cachedMgr = unwrapWeak(cache.agentMgrRef);
      if ((cachedLs && cachedStore && cachedMgr) || nowMs - (cache.scannedAt || 0) < SERVICE_TTL_MS) {
        const storeModel = pickModelFromStore(cachedStore, cascadeId);
        return { ls: cachedLs, store: cachedStore, agentMgr: cachedMgr, modelValue: storeModel ?? cache.inputModelValue, compactInfo: cache.compactInfo || DEFAULT_COMPACT_INFO };
      }
    }

    const found = { ls: null, store: null, agentMgr: null, inputModelValue: undefined, compactInfo: null };
    const isComplete = () => Boolean(found.ls && found.store && found.agentMgr && found.compactInfo && found.inputModelValue !== undefined);
    const visited = new Set();
    const anchors = convView ? [convView] : [];
    for (const sel of [SEL.CONV, '[data-testid="agent-input-box"]', '#root']) {
      if (sel) for (const node of qsa(doc, sel)) if (!anchors.includes(node)) anchors.push(node);
    }
    const startFibers = [];
    for (const anchor of anchors) {
      for (const key in anchor || {}) {
        if (!key.startsWith('__reactFiber') && !key.startsWith('__reactContainer')) continue;
        const fiber = safe(() => anchor[key]);
        if (fiber && typeof fiber === 'object') startFibers.push(fiber);
      }
    }
    for (const start of startFibers) {
      for (let fiber = start, hops = 0; fiber && hops < 64; fiber = fiber.return, hops += 1) {
        if (visited.has(fiber)) continue;
        visited.add(fiber);
        inspectFiber(fiber, found);
      }
      if (isComplete()) break;
    }
    if (!isComplete()) {
      const queue = startFibers.map((fiber) => fiber.child).filter(Boolean);
      for (let cursor = 0; cursor < queue.length && visited.size < 420; cursor += 1) {
        const fiber = queue[cursor];
        if (!fiber || visited.has(fiber)) continue;
        visited.add(fiber);
        inspectFiber(fiber, found);
        if (fiber.child && !visited.has(fiber.child)) queue.push(fiber.child);
        if (fiber.sibling && !visited.has(fiber.sibling)) queue.push(fiber.sibling);
        if (isComplete()) break;
      }
    }
    if (cache) {
      Object.assign(cache, {
        cv: convView || null, route, scannedAt: nowMs,
        rootConnected: convView ? convView.isConnected !== false : true,
        lsRef: wrapWeak(found.ls), storeRef: wrapWeak(found.store), agentMgrRef: wrapWeak(found.agentMgr),
        inputModelValue: found.inputModelValue, compactInfo: found.compactInfo,
      });
    }
    const storeModel = pickModelFromStore(found.store, cascadeId);
    return { ls: found.ls, store: found.store, agentMgr: found.agentMgr, modelValue: storeModel ?? found.inputModelValue, compactInfo: found.compactInfo || DEFAULT_COMPACT_INFO };
  }

  function buildCompactPayload(cascadeId, services) {
    const modelValue = services?.modelValue;
    return {
      cascadeId,
      items: [{ chunk: { case: 'item', value: { scopeItem: { case: 'slashCommand', value: { info: services?.compactInfo || DEFAULT_COMPACT_INFO, argumentValues: {} } } } } }],
      media: [],
      cascadeConfig: modelValue !== undefined && modelValue !== null && modelValue !== ''
        ? { plannerConfig: { planModel: modelValue }, conversationHistoryConfig: {} }
        : { plannerConfig: {}, conversationHistoryConfig: {} },
      deliveryStrategy: 1,
    };
  }

  const hasModelVal = (svcs) => svcs?.modelValue !== undefined && svcs?.modelValue !== null && svcs?.modelValue !== '';

  async function sendSilentCompactRpc(win, doc, cascadeId, convView, opts = {}) {
    if (!cascadeId || cascadeId === 'default-session') return { ok: false, reason: 'no-cid' };
    const getSvc = (force) => (typeof opts.getHostServices === 'function'
      ? opts.getHostServices({ win, doc, cascadeId, convView, force })
      : findHostServices(doc, win, opts.serviceCache || null, force, cascadeId, convView));
    const isCustom = typeof opts.sendSilentCompactRpc === 'function';
    let services = getSvc(Boolean(opts.forceScan));
    if (!isCustom && (!services?.ls || typeof services.ls.sendUserCascadeMessage !== 'function' || (opts.manual === false && !hasModelVal(services))) && !opts.forceScan) {
      services = getSvc(true);
    }
    const payload = buildCompactPayload(cascadeId, services);
    try {
      if (isCustom) {
        const customRes = await opts.sendSilentCompactRpc({ cascadeId, convView, payload, services, win, doc });
        if (customRes === false) return { ok: false, reason: 'rpc-error', error: 'rejected' };
        if (customRes && typeof customRes === 'object' && customRes.ok === false) return { ok: false, reason: customRes.reason || 'rpc-error', error: customRes.error || '' };
        return { ok: true, method: customRes?.method || 'rpc', payload };
      }
      if (!services?.ls || typeof services.ls.sendUserCascadeMessage !== 'function') return { ok: false, reason: 'rpc-unavailable' };
      if (opts.manual === false && !hasModelVal(services)) return { ok: false, reason: 'model-unavailable' };
      await services.ls.sendUserCascadeMessage(payload);
      return { ok: true, method: 'rpc', payload };
    } catch (err) {
      return { ok: false, reason: 'rpc-error', error: String(err?.message || err || 'unknown').slice(0, 200) };
    }
  }

  function readHostBusyState(win, doc, cid, convView, snap = null, opts = {}) {
    const services = typeof opts.getHostServices === 'function'
      ? opts.getHostServices({ win, doc, cascadeId: cid, convView, force: false })
      : findHostServices(doc, win, opts.serviceCache || null, false, cid, convView);
    const hasCid = Boolean(cid && cid !== 'default-session');
    const summary = hasCid ? safe(() => services?.store?.getState?.()?.trajectorySummaries?.summaries?.[cid]) : null;
    const agentState = hasCid ? safe(() => services?.agentMgr?.peek?.(cid)?.getState?.()?.agentState) : null;
    const mainStreaming = Boolean(snap?.streaming !== undefined ? snap.streaming : ((summary && summary.status === 2) || isStreamingHelper(doc, convView)));
    const subagentOrTaskBusy = Boolean(!mainStreaming && ((summary && (summary.notFullyIdle === true || summary.hasRunningSubagents === true || (Number(summary.backgroundTaskCount) || 0) > 0)) || agentState?.fullyIdle === false || snap?.subagentBusy === true));
    const pendingApproval = Boolean(snap?.pendingApproval === true || opts.hasPendingApproval?.() || hasPendingApprovalHelper(doc, convView));
    return { mainStreaming, subagentOrTaskBusy, pendingApproval, hostCompacting: Boolean(detectHostCompacting(doc, convView)) };
  }

  const isOfflineOrStalePayload = (p) => !p || p.connection === 'local-estimate' || p.source === 'local-estimate' || p.connection === 'offline' || p.connection === 'stale' || p.stale === true || p.restoredFromHistory === true || p.speed?.restoredFromHistory === true || p.speed?.transcriptRestoredFromHistory === true;
  const readCompactedCount = (p) => {
    const arr = p?.compactedAtStepIndices || p?.speed?.compactedAtStepIndices;
    if (Array.isArray(arr)) return arr.length;
    const cnt = Number(p?.compactedCount ?? p?.speed?.context?.compactedCount ?? p?.context?.compactedCount);
    if (Number.isFinite(cnt) && cnt > 0) return Math.floor(cnt);
    return (p?.compacted === true || p?.speed?.context?.compacted === true || p?.context?.compacted === true) ? 1 : 0;
  };

  function readPanePulseBarPct(cid, cv, win) {
    if (!GUID_RE.test(cid) || !cv) return null;
    const urlCid = extractUrlCid(win);
    if (urlCid && urlCid !== cid) return null;
    const telApi = win?.__agPrismTelemetry;
    const lower = (val) => String(val || '').trim().toLowerCase();
    const cvCid = lower(getAttr(cv, 'data-cascade-id') || getAttr(cv?.closest?.('[data-cascade-id]'), 'data-cascade-id'));
    if (cvCid && cvCid !== cid) return null;
    for (const bar of qsa(cv, SEL.PULSE_BAR)) {
      if (!bar || inSidePanel(bar)) continue;
      const barCv = bar.closest?.(SEL.CONV);
      if (barCv && barCv !== cv) continue;
      const barCid = lower(getAttr(bar, 'data-cascade-id') || getAttr(bar, 'data-conversation-id') || getAttr(bar, 'data-ag-prism-cid'));
      if (barCid && barCid !== cid) continue;
      const ts = telApi?.getSnapshotForBar ? safe(() => telApi.getSnapshotForBar(bar)) : null;
      const telCid = lower(ts?.conversationId || ts?.cascadeId || ts?.speed?.conversationId);
      if ((telCid && telCid !== cid) || (ts && isOfflineOrStalePayload(ts))) continue;
      if (!(barCid === cid || telCid === cid || (!telApi && cvCid === cid))) continue;
      const match = /(\d+(?:\.\d+)?)\s*%/.exec(bar.shadowRoot?.getElementById?.('context-percent')?.textContent || '');
      if (match) return Math.round(Number(match[1]));
    }
    return null;
  }

  function sampleContextSnapshotHelper({ win, options = {}, navEpoch, convView, cid, urlCid, paneCid, cidMismatch, fiberCache = null, routeKey }) {
    const base = { compactedCount: 0, estimatedAfterCompaction: false, navEpoch, convView };
    const okSnap = (frac, id) => ({ ...base, cascadeId: id, verifiedCid: true, usedFraction: frac, usedPct: Math.round(Math.max(0, frac) * 100) });
    const badSnap = (extra) => ({ ...base, cascadeId: '', verifiedCid: false, usedFraction: null, usedPct: null, ...extra });
    const effRoute = routeKey !== undefined ? routeKey : routeKeyOf(win);
    const checkUrl = () => {
      const uVal = extractUrlCid(win);
      const pVal = extractPaneCid(convView, findFiberCid, fiberCache, effRoute, false);
      return uVal && pVal && uVal !== pVal ? false : uVal;
    };
    if (cidMismatch || (urlCid && paneCid && urlCid !== paneCid) || (urlCid === undefined && checkUrl() === false)) return Promise.resolve(badSnap({ cidMismatch: true }));
    if (typeof options.getContextSnapshot === 'function') {
      return Promise.resolve(options.getContextSnapshot({ cascadeId: cid })).then((raw) => {
        const liveUrl = checkUrl();
        if (liveUrl === false) return badSnap({ cidMismatch: true });
        const rawCid = typeof raw?.cascadeId === 'string' ? raw.cascadeId.trim().toLowerCase() : '';
        if (!raw || isOfflineOrStalePayload(raw) || !Number.isFinite(raw.usedFraction) || raw.verifiedCid === false || (hasOwn(raw, 'cascadeId') && !rawCid) || (rawCid && cid && rawCid !== cid)) return badSnap();
        const finalCid = rawCid || cid;
        if (liveUrl && finalCid && liveUrl !== finalCid) return badSnap({ cidMismatch: true });
        const res = { ...okSnap(raw.usedFraction, finalCid), compactedCount: readCompactedCount(raw), estimatedAfterCompaction: raw.estimatedAfterCompaction === true || raw.compacted === true };
        if (raw.streaming !== undefined) res.streaming = Boolean(raw.streaming);
        if (raw.pendingApproval !== undefined) res.pendingApproval = Boolean(raw.pendingApproval);
        if (raw.subagentBusy !== undefined) res.subagentBusy = Boolean(raw.subagentBusy);
        return res;
      });
    }
    const bridge = win?.__agPrismMetricsBridge;
    if (typeof bridge?.getMetrics === 'function') {
      if (!GUID_RE.test(cid)) return Promise.resolve(badSnap());
      let timerId = null;
      const timeoutMs = Number.isFinite(Number(options.bridgeTimeoutMs)) ? Math.max(10, Number(options.bridgeTimeoutMs)) : 1500;
      return Promise.race([
        Promise.resolve(bridge.getMetrics({ conversationId: cid, force: false })),
        new Promise((resolve) => { timerId = setTimeout(() => resolve(null), timeoutMs); }),
      ]).then((payload) => {
        if (timerId) clearTimeout(timerId);
        const liveUrl = checkUrl();
        if (liveUrl === false) return badSnap({ cidMismatch: true });
        const pCid = String(payload?.conversationId || payload?.cascadeId || payload?.speed?.conversationId || '').trim().toLowerCase();
        const frac = payload?.speed?.context?.usedFraction ?? payload?.context?.usedFraction;
        if (isOfflineOrStalePayload(payload) || !GUID_RE.test(pCid) || pCid !== cid || (liveUrl && pCid !== liveUrl) || !Number.isFinite(frac)) return badSnap();
        return { ...okSnap(frac, cid), compactedCount: readCompactedCount(payload), estimatedAfterCompaction: payload?.estimatedAfterCompaction === true || payload?.compacted === true || payload?.speed?.context?.estimatedAfterCompaction === true || payload?.speed?.context?.compacted === true };
      }).catch(() => badSnap());
    }
    const pct = readPanePulseBarPct(cid, convView, win);
    return Promise.resolve(pct === null ? badSnap() : okSnap(pct / 100, cid));
  }

  function hookHistoryNav(win, onRouteChange) {
    const hist = win?.history;
    if (!hist || (typeof hist.pushState !== 'function' && typeof hist.replaceState !== 'function')) return null;
    const sym = Symbol.for('agPrism.historyHook');
    let hook = win[sym];
    if (!hook || (hist.pushState !== hook.wrapPush && hist.replaceState !== hook.wrapReplace)) {
      const emit = () => { for (const listener of Array.from(hook.listeners)) safe(listener); };
      hook = { origPush: typeof hist.pushState === 'function' ? hist.pushState : null, origReplace: typeof hist.replaceState === 'function' ? hist.replaceState : null, wrapPush: null, wrapReplace: null, listeners: new Set() };
      const wrap = (orig) => function () { const ret = orig.apply(this, arguments); emit(); return ret; };
      try {
        if (hook.origPush) hist.pushState = hook.wrapPush = wrap(hook.origPush);
        if (hook.origReplace) hist.replaceState = hook.wrapReplace = wrap(hook.origReplace);
      } catch { return null; }
      win[sym] = hook;
    }
    hook.listeners.add(onRouteChange);
    return () => {
      hook.listeners.delete(onRouteChange);
      if (hook.listeners.size) return;
      safe(() => {
        if (hook.origPush && hist.pushState === hook.wrapPush) hist.pushState = hook.origPush;
        if (hook.origReplace && hist.replaceState === hook.wrapReplace) hist.replaceState = hook.origReplace;
      });
      if (win[sym] === hook) delete win[sym];
    };
  }

  function mountBus(doc, win, bus, hooks) {
    if (!bus || typeof bus.subscribe !== 'function') return null;
    return bus.subscribe('context-guard', (recs) => {
      if (hooks.isSleep()) return;
      hooks.onInv?.();
      if (Array.isArray(recs) && recs.some((rec) => rec?.type === 'attributes' && ROUTE_ATTRS.has(rec?.attributeName))) hooks.onRoute();
      else hooks.onRender();
    }, {
      doc, win, priority: 'low', throttleMs: 120, ignoreEditor: true,
      observeOptions: { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cascade-id', 'data-active', 'data-focused'] },
      filter: (rec) => {
        if (hooks.isSleep()) return false;
        if (rec?.type === 'attributes') return ROUTE_ATTRS.has(rec.attributeName);
        if (rec?.type !== 'childList' || hooks.hasCard()) return false;
        const target = rec.target;
        if (target && (target.hasAttribute?.('data-ag-prism-cg-owned') || target.closest?.('[data-ag-prism-cg-owned="1"]'))) return false;
        return !target || !(typeof bus.isEditorChildListTarget === 'function' ? bus.isEditorChildListTarget(target) : isEditableTarget(target));
      },
    });
  }

  function renderCardSection({ doc, win, cfg, state, isDestroyed, getPulseHost: getHost, detachCardSection, getStatus, onAct }) {
    if (isDestroyed() || !cfg.enabled) { detachCardSection(); return false; }
    const shadow = getHost()?.shadowRoot;
    const cardEl = shadow?.getElementById?.('context-card') || shadow?.querySelector?.('#context-card');
    if (!cardEl) { detachCardSection(); return false; }
    const idx = resolveLocaleIdx(cfg.lang, doc, win);
    const status = getStatus();
    const statusText = status.statusText || tCopy(status.labelKey || 'off', idx);
    const statusTip = status.statusTip || '';
    const nextSig = `${idx}|${cfg.threshold}|${status.state}|${status.tone}|${statusText}|${statusTip}|${cfg.motionLevel}|${cfg.performanceMode}`;
    if (state.cardSectionEl && state.cardSectionEl.parentNode === cardEl && state.cardSig === nextSig) return true;

    if (!state.cardStyleEl || state.cardStyleEl.parentNode !== shadow) {
      safe(() => state.cardStyleEl?.remove?.());
      state.cardStyleEl = markNoTranslate(makeEl(doc, 'style', null, null, CARD_CSS));
      shadow.appendChild(state.cardStyleEl);
    }
    if (!state.cardSectionEl || state.cardSectionEl.parentNode !== cardEl) {
      safe(() => state.cardSectionEl?.remove?.());
      const thButtons = THRESHOLD_ORDER.map((val) => {
        const btn = markNoTranslate(makeEl(doc, 'button', 'ag-pcg-btn', { type: 'button', 'data-ag-pcg-th': val, 'data-ag-pcg-act': `th:${val}` }));
        btn.addEventListener('click', (ev) => { ev?.preventDefault?.(); ev?.stopPropagation?.(); onAct(`th:${val}`); });
        return btn;
      });
      const actBtn = markNoTranslate(makeEl(doc, 'button', 'ag-pcg-btn ag-pcg-act-btn', { type: 'button', 'data-ag-pcg-act': 'compact-now' }));
      actBtn.addEventListener('click', (ev) => { ev?.preventDefault?.(); ev?.stopPropagation?.(); onAct('compact-now'); });
      const lblEl = makeEl(doc, 'span', 'ag-pcg-lbl');
      const stEl = makeEl(doc, 'span', 'ag-pcg-st', { 'data-ag-pcg-status': '1' });
      const capEl = makeEl(doc, 'span', 'ag-pcg-cap');
      const segEl = makeEl(doc, 'div', 'ag-pcg-seg', { role: 'group' }, null, thButtons);
      const secEl = markNoTranslate(makeEl(doc, 'section', 'ag-pcg-sec', { 'data-testid': 'ag-prism-context-guard-sec' }, null, [
        makeEl(doc, 'div', 'ag-pcg-hd', null, null, [lblEl, stEl]),
        makeEl(doc, 'div', 'ag-pcg-row', null, null, [capEl, segEl]),
        makeEl(doc, 'div', 'ag-pcg-acts', null, null, [actBtn]),
      ]));
      const noteEl = shadow.getElementById?.('context-note') || qs(cardEl, '#context-note');
      if (noteEl && noteEl.parentNode === cardEl && typeof cardEl.insertBefore === 'function') cardEl.insertBefore(secEl, noteEl);
      else cardEl.appendChild(secEl);
      Object.assign(state, { cardSectionEl: secEl, lblEl, stEl, capEl, segEl, thButtons, actBtn });
    }
    setText(state.lblEl, tCopy('title', idx));
    setAttr(state.lblEl, 'title', tCopy('titleTip', idx));
    setText(state.stEl, statusText);
    if (status.tone) setAttr(state.stEl, 'data-tone', status.tone); else if (state.stEl?.hasAttribute?.('data-tone')) state.stEl.removeAttribute('data-tone');
    if (statusTip) { setAttr(state.stEl, 'title', statusTip); setAttr(state.actBtn, 'title', statusTip); }
    else { if (state.stEl?.hasAttribute?.('title')) state.stEl.removeAttribute('title'); if (state.actBtn?.hasAttribute?.('title')) state.actBtn.removeAttribute('title'); }
    setText(state.capEl, tCopy('thLabel', idx));
    setAttr(state.segEl, 'aria-label', tCopy('thLabel', idx));
    for (const btn of state.thButtons || []) {
      const val = getAttr(btn, 'data-ag-pcg-th');
      setText(btn, val === 'off' ? tCopy('off', idx) : `${val}%`);
      setAttr(btn, 'aria-pressed', String(cfg.threshold === val));
    }
    setText(state.actBtn, tCopy('compactNowBtn', idx));
    if (state.actBtn) state.actBtn.disabled = status.state === 'compacting' || status.state === 'queued-ls';
    state.cardSig = nextSig;
    return true;
  }

  // Legacy helper retained strictly for test/b10-3-middle-autoscroll.test.mjs (never called by Ch24 client)
  const isEditableTarget = (tg) => Boolean(tg && typeof tg === 'object' && (/^(?:INPUT|TEXTAREA|SELECT)$/i.test(String(tg.tagName || '')) || tg.isContentEditable || getAttr(tg, 'contenteditable') === 'true' || tg.closest?.('[contenteditable="true"],[data-lexical-editor="true"]')));
  function findProtoDesc(obj, prop) {
    for (let cur = obj ? Object.getPrototypeOf(obj) : null; cur; cur = Object.getPrototypeOf(cur)) { const desc = Object.getOwnPropertyDescriptor(cur, prop); if (desc) return desc; }
    return null;
  }
  function engageScrollShield(ctx) {
    const { doc, nowFn, shieldMs, maxMs, getStartCid, detectCascadeId, isStreaming, isDestroyed, onUserScrollAt, getActiveShield, setActiveShield, findConvView: findCv } = ctx;
    const prev = getActiveShield(); if (prev) { safe(() => prev.release()); setActiveShield(null); }
    const vp = qs(findCv(), SEL.VIEWPORT) || qs(doc, SEL.VIEWPORT);
    if (!vp || vp.isConnected === false) return { active: false, release() {} };
    const shWin = ctx.win || doc?.defaultView || (typeof window !== 'undefined' ? window : null);
    const isMidCruise = () => Boolean(shWin?.__agPrismMiddleScrollActive || globalRoot?.__agPrismMiddleScrollActive);
    const startCid = getStartCid(), hadTop = hasOwn(vp, 'scrollTop'), ownTop = hadTop ? Object.getOwnPropertyDescriptor(vp, 'scrollTop') : null;
    const protoTop = findProtoDesc(vp, 'scrollTop'), desc = protoTop?.get && protoTop?.set ? protoTop : (ownTop?.get && ownTop?.set ? ownTop : null);
    let rawTop = desc ? 0 : (Number(vp.scrollTop) || 0), pinned = desc ? Number(desc.get.call(vp)) || 0 : rawTop, intentUntil = 0, released = false, timerId = null, topOv = false;
    const getTop = desc ? () => Number(desc.get.call(vp)) || 0 : () => rawTop;
    const setTop = desc ? (val) => safe(() => desc.set.call(vp, val)) : (val) => { rawTop = Math.max(0, Number(val) || 0); };
    const shieldGet = () => getTop(), unsubs = [], ovs = [], handle = { active: true, release: () => {} };
    const release = () => {
      if (released) return; released = true; handle.active = false;
      if (timerId) { clearTimeout(timerId); timerId = null; }
      while (unsubs.length) safe(() => unsubs.pop()());
      if (topOv) { topOv = false; safe(() => { if (Object.getOwnPropertyDescriptor(vp, 'scrollTop')?.get !== shieldGet) return; if (!hadTop) delete vp.scrollTop; else if (ownTop) Object.defineProperty(vp, 'scrollTop', 'value' in ownTop ? { ...ownTop, value: getTop() } : ownTop); }); }
      while (ovs.length) { const item = ovs.pop(); safe(() => { if (Object.getOwnPropertyDescriptor(vp, item.name)?.value !== item.fn) return; if (!item.had) delete vp[item.name]; else if (item.desc) Object.defineProperty(vp, item.name, item.desc); }); }
      if (getActiveShield() === handle) setActiveShield(null);
    };
    handle.release = release;
    safe(() => {
      if (hadTop && ownTop?.configurable === false) return;
      Object.defineProperty(vp, 'scrollTop', { configurable: true, enumerable: Boolean(ownTop?.enumerable), get: shieldGet, set: (val) => { if (isMidCruise()) { setTop(val); pinned = getTop(); intentUntil = Math.max(intentUntil, nowFn() + 320); } } });
      topOv = true;
    });
    for (const name of ['scrollTo', 'scroll', 'scrollBy']) safe(() => {
      const had = hasOwn(vp, name), dc = had ? Object.getOwnPropertyDescriptor(vp, name) : null;
      if (had && dc?.configurable === false) return;
      const fn = () => {}; Object.defineProperty(vp, name, { configurable: true, writable: true, enumerable: Boolean(dc?.enumerable), value: fn }); ovs.push({ name, had, desc: dc, fn });
    });
    const onScroll = () => { if (released || isDestroyed()) return; const cur = getTop(); if (isMidCruise()) { pinned = cur; intentUntil = Math.max(intentUntil, nowFn() + 320); return; } if (nowFn() > intentUntil && Math.abs(cur - pinned) > 1) { setTop(pinned); return; } pinned = cur; };
    const onWheel = () => { onUserScrollAt?.(nowFn()); intentUntil = Math.max(intentUntil, nowFn() + 420); };
    for (const [tg, ev, fn, opt] of [[vp, 'scroll', onScroll, false], [vp, 'wheel', onWheel, { passive: true, capture: true }]]) if (tg?.addEventListener) { tg.addEventListener(ev, fn, opt); unsubs.push(() => tg.removeEventListener?.(ev, fn, opt)); }
    const startAt = nowFn();
    const sched = (ms) => { if (released || isDestroyed()) return; timerId = setTimeout(() => { timerId = null; if (released || isDestroyed() || vp.isConnected === false) { release(); return; } const curCid = detectCascadeId(); if (startCid !== 'default-session' && curCid !== 'default-session' && curCid !== startCid) { release(); return; } const elapsed = nowFn() - startAt; if (elapsed < maxMs && isStreaming()) sched(Math.min(600, maxMs - elapsed)); else release(); }, ms); timerId?.unref?.(); };
    sched(shieldMs); setActiveShield(handle); return handle;
  }

  const api = Object.freeze({
    CARD_CSS, THRESHOLDS, THRESHOLD_ORDER, SCROLL_NAV_KEYS, markNoTranslate, makeEl, setText, resolveLocaleIdx, tCopy,
    inSidePanel, isOfflineOrStalePayload, isNodeVisible, isEditableTarget, findProtoDesc, engageScrollShield, findConvView, getPulseHost, noticeCount,
    isStreamingHelper, hasPendingApprovalHelper, detectHostCompacting, findFiberCid, extractUrlCid, extractPaneCid, cidState,
    detectCascadeIdHelper, findHostServices, buildCompactPayload, sendSilentCompactRpc, readHostBusyState, readPanePulseBarPct,
    sampleContextSnapshotHelper, hookHistoryNav, mountBus, renderCardSection,
  });
  globalRoot.__agPrismContextGuardShield = api;
  if (typeof window !== 'undefined' && window && window !== globalRoot) window.__agPrismContextGuardShield = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
