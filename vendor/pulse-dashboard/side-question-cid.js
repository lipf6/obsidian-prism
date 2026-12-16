// Read-only /btw & side-panel cascadeId resolver (Ch13)
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root, require('./telemetry-speed-card.js'));
  } else {
    const api = factory(root, root?.__agCsTelemetrySpeedCard);
    if (root) root.__agCsSideQuestionCid = api;
    if (typeof window !== 'undefined' && window && window !== root) window.__agCsSideQuestionCid = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window, function (root, scDep) {
'use strict';
const GUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const TAB_RE = /^side[_-]?question__([0-9a-f-]{36})$/i;
const tid = (id) => `[data-testid="${id}"]`;
const SQ = tid('side-question-panel'), CV = tid('conversation-view'), AUX = tid('aux-pane-split');
const BODY = '[data-side-panel-body]', CID = 'data-cascade-id', TAB_ATTR = 'data-tab-id', STORE_KEY = '__agPrismSqStoreRef';
const STRICT_SIDE_SEL = 'panel,conversation,tab-conversation,tab-content,tab-composer'.split(',').map((k) => tid('side-question-' + k)) + ',' + 'conversation,content,composer'.split(',').map((k) => tid('subagent-tab-' + k)) + `,${BODY}`;
const SIDE_CONTAINER_SEL = `${STRICT_SIDE_SEL},[data-side-panel-focus-scope="true"]`;
const FLOATING_MAIN_SEL = `${tid('aux-pane-floating-composer')},.agy-floating-composer-pill`;
const attr = (el, k) => el?.getAttribute?.(k) || '', qs = (el, s) => el?.querySelector?.(s) || null;
const qsa = (el, s) => [...(el?.querySelectorAll?.(s) || [])], cl = (el, s) => el?.closest?.(s) || null;
const trim = (v) => (typeof v === 'string' ? v.trim() : ''), isStore = (v) => typeof v?.getState === 'function';
const asGuid = (v) => (GUID_RE.test(v = trim(v)) ? v : null);
const hasCls = (el, c) => !!(el?.classList?.contains?.(c) || ` ${el?.className || ''} `.includes(` ${c} `));
const scOf = (w) => w?.__agCsTelemetrySpeedCard || root?.__agCsTelemetrySpeedCard || scDep;
const isFloatingMainComposer = (n) => { try { return !!(n && cl(n, FLOATING_MAIN_SEL) && !cl(n, STRICT_SIDE_SEL)); } catch { return false; } };
const isSidePanelNode = (n) => { try { return !!n && !isFloatingMainComposer(n) && !!cl(n, SIDE_CONTAINER_SEL); } catch { return false; } };
const viewCid = (el) => asGuid(attr(el, CID) || attr(qs(el, `[${CID}]`), CID));
const visible = (el) => { for (let c = el, i = 0; c && i < 16; c = c.parentElement, i++) if (c.isConnected === false || c.hidden || c.inert || c.hasAttribute?.('hidden') || c.hasAttribute?.('inert') || attr(c, 'aria-hidden') === 'true' || c.style?.display === 'none' || c.style?.visibility === 'hidden' || hasCls(c, 'hidden')) return false; return !!el; };
const urlCid = (win) => asGuid(scOf(win)?.extractUrlCid?.(win));
const ctxOf = (n, w, d) => [(d ||= n?.ownerDocument || w?.document || (typeof document < 'u' ? document : null)), w || d?.defaultView || (typeof window < 'u' ? window : root)];
const getFiber = (el) => {
  const r = el && typeof el === 'object' && el[Object.keys(el).find((k) => /^__react(?:Fiber|Container)\$/.test(k))];
  return r && typeof r === 'object' ? r.current || r.stateNode?.current || r : null;
};
const fiberStore = (f) => {
  for (const k of ['memoizedProps', 'pendingProps']) { const s = f?.[k]?.store || f?.[k]?.value?.store; if (isStore(s)) return s; }
  for (let c = f?.dependencies?.firstContext, i = 0; c && i < 16; c = c.next, i++) if (isStore(c.memoizedValue?.store)) return c.memoizedValue.store;
};
const saveStore = (win, store, missAt) => {
  if (win) try { Object.defineProperty(win, STORE_KEY, { value: store ? { r: typeof WeakRef < 'u' ? new WeakRef(store) : store, t: Date.now() } : { missAt }, configurable: true, writable: true }); } catch {}
};
const layoutCidOf = (state) => {
  const layout = state?.multiConvoLayout, focus = layout?.focusedPaneId;
  let first = asGuid(focus);
  for (const q = layout?.rootNode ? [layout.rootNode] : []; q.length; ) {
    const it = q.pop(), cid = asGuid(it?.cascadeId);
    if (cid && (it.id === focus || cid === focus)) return cid;
    first ||= cid;
    if (it?.children && q.length < 128) q.push(...it.children);
  }
  return first || null;
};
const getStore = (doc, win, hint) => {
  const now = Date.now(), cache = win?.[STORE_KEY];
  let store = [win?.__agPrismStoreRef, root?.__agPrismStoreRef, cache]
    .map((r) => r?.r && (!r.t || now - r.t < 15000) ? (r.r.deref?.() ?? r.r) : null).find(isStore);
  if (!store && !(cache?.missAt && now - cache.missAt < 5000)) {
    const seen = new WeakSet(), queue = [hint, doc?.getElementById?.('root'), doc?.body].map(getFiber).filter(Boolean);
    for (const f of queue) {
      if (seen.has(f)) continue;
      seen.add(f);
      if ((store = fiberStore(f))) break;
      for (const nx of [f.return, f.child, f.sibling]) if (nx && !seen.has(nx) && queue.length < 400) queue.push(nx);
    }
    saveStore(win, store, store ? 0 : now);
  }
  return store || null;
};
const findMainCid = (node, win, doc, stIn, paneSel = '[data-tiling-pane]') => {
  [doc, win] = ctxOf(node, win, doc);
  if (!doc && !win) return null;
  const sc = scOf(win), cvCid = (el) => viewCid(el) || asGuid(sc?.readReactCid?.(el));
  let hit;
  if (stIn !== void 0 && (hit = cvCid(qs(cl(node, paneSel), CV)))) return hit;
  if (stIn === void 0) {
    for (const el of [cl(node, CV), qs(cl(node, paneSel), CV), doc?.activeElement && cl(doc.activeElement, CV)]) {
      if (el && !isSidePanelNode(el) && visible(el) && (hit = cvCid(el))) return hit;
    }
  }
  const allCvs = doc ? qsa(doc, CV).filter((el) => el?.isConnected !== false && !isSidePanelNode(el)) : [];
  if (stIn === void 0) {
    const vis = new Set(allCvs.filter(visible).map(cvCid).filter(Boolean));
    if (vis.size === 1) return [...vis][0];
  }
  const state = stIn === null ? null : (stIn || getStore(doc, win, node || allCvs[0])?.getState?.());
  if (state && typeof state === 'object' && (hit = layoutCidOf(state))) return hit;
  const views = new Set(allCvs.map(cvCid).filter(Boolean));
  return views.size === 1 ? [...views][0] : (views.size <= 1 ? urlCid(win) : null);
};
const resolveImpl = (node, win, doc) => {
  if (!node || isFloatingMainComposer(node)) return;
  const box = cl(node, SIDE_CONTAINER_SEL);
  if (!box) return;
  [doc, win] = ctxOf(node, win, doc);
  const body = cl(box, BODY) || box, sqPanel = cl(node, SQ), anc = cl(node, `[${CID}]`);
  const tabBox = cl(node, `${SQ},${tid('side-question-tab-content')},${tid('subagent-tab-content')}`);
  const domVal = (el) => el && visible(el) && !cl(el, CV) && asGuid(attr(el, CID));
  const domCid = (anc && (anc === body || anc === box || body.contains?.(anc)) && domVal(anc)) || (tabBox || sqPanel ? qsa(tabBox || sqPanel, `[${CID}]`).map(domVal).find(Boolean) : null);
  if (domCid) return domCid;
  let mainCid;
  for (let f = getFiber(sqPanel) || getFiber(tabBox) || getFiber(box), i = 0; f && i < 48; f = f.return, i++) {
    const dom = f.stateNode?.nodeType === 1 ? f.stateNode : null;
    if (dom && (dom.matches?.(`${AUX},${CV}`) || (dom !== body && !body.contains?.(dom)))) break;
    const st = fiberStore(f);
    if (st) saveStore(win, st);
    for (const p of [f.memoizedProps, f.pendingProps]) {
      const sq = p?.sideQuestionView || p?.content?.sideQuestionView;
      const hit = asGuid(sq?.cascadeId || p?.subagentId || p?.childConversationId);
      if (hit) return hit;
      const cid = asGuid(p?.cascadeId);
      if (cid) {
        const ref = asGuid(p?.parentCascadeId || p?.parentConversationId) || (mainCid ??= findMainCid(box, win, doc, null, `[data-tiling-pane],${AUX}`) || '');
        if (ref && ref.toLowerCase() !== cid.toLowerCase()) return cid;
      }
    }
    if (dom === body) break;
  }
  const strips = qsa(cl(box, AUX) || doc, '[data-side-panel-strip]').filter(visible);
  const strip = strips.find((el) => body.parentElement?.contains?.(el)) || strips[0];
  if (strip) {
    const pickTab = (sel, noTrans) => {
      for (const el of qsa(strip, sel)) {
        if (!visible(el) || (noTrans && hasCls(el, 'bg-transparent'))) continue;
        const tab = cl(el, `[${TAB_ATTR}],[id^="side_question__"],[id^="side-question__"]`) || qs(el, `[${TAB_ATTR}]`);
        const id = trim(tab && strip.contains?.(tab) ? attr(tab, TAB_ATTR) || attr(tab, 'id') : attr(el, 'id'));
        if (id) return id;
      }
    };
    const stripCid = asGuid((pickTab('[aria-selected="true"],[data-active="true"],[data-state="active"]') || trim(attr(strip, 'data-active-tab-id')) || pickTab('.bg-secondary', true) || '').match(TAB_RE)?.[1]);
    if (stripCid) return stripCid;
  }
  const state = getStore(doc, win, box)?.getState?.();
  if (!state || typeof state !== 'object') return;
  const slice = state.sidePanelV2 || state.sidePanel, curMain = findMainCid(box, win, doc, state, `[data-tiling-pane],${AUX}`);
  if (slice) {
    const panes = slice.conversationPanes || {}, open = Object.values(panes).filter((p) => p?.tabs?.length && p.isOpen !== false);
    const proj = /[?&]project=([^&#]+)/.exec(win?.location?.search || '')?.[1];
    const pane = (curMain && (panes[curMain] || panes[curMain.toLowerCase()])) || (proj && slice.newConversationPanes?.[proj]) || (open.length === 1 && open[0]) || slice.homePane || slice;
    const tabs = Array.isArray(pane?.tabs) ? pane.tabs : [], actId = trim(pane?.activeTabId);
    const tab = actId ? tabs.find((t) => t?.id === actId || t?.tabId === actId) : tabs.length === 1 ? tabs[0] : null;
    const ct = tab?.content, sq = ct?.sideQuestionView || tab?.sideQuestionView, type = String(ct?.type || tab?.type || ''), tabId = trim(tab?.id || tab?.tabId || actId);
    if (sq || type === 'sideQuestionView' || /^side[_-]?question__/i.test(tabId)) {
      const sqId = trim(sq?.cascadeId), hit = !/^draft$/i.test(sqId) && (asGuid(sqId) || asGuid(tabId.match(TAB_RE)?.[1]));
      if (hit) return hit;
      if (/^draft$/i.test(sqId) || /^side[_-]?question__draft$/i.test(tabId)) return null;
    }
    if (/subagent/i.test(type + attr(box, 'data-testid'))) return asGuid(ct?.subagentView?.cascadeId || tab?.subagentId);
  }
  const sqCid = trim(curMain && state.sideQuestion?.states && (state.sideQuestion.states[curMain] || state.sideQuestion.states[curMain.toLowerCase()])?.cascadeId);
  return sqCid && !/^draft$/i.test(sqCid) ? asGuid(sqCid) : null;
};

const resolveSideCascadeId = (node, win, doc) => { try { return resolveImpl(node, win, doc) || null; } catch { return null; } };
const resolveMainCascadeId = (node, win, doc) => { try { return findMainCid(node, win, doc) || null; } catch { return null; } };
return { SIDE_CONTAINER_SEL, STORE_CACHE_KEY: STORE_KEY, isSidePanelNode, isFloatingMainComposer, resolveSideCascadeId, resolveMainCascadeId };
});
