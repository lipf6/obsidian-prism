// Ch26 Antigravity Host Performance Accelerator (runtime-only, off = 0 B)
(function (root, factory) {
const api = factory();
if (root) root.__agPrismHostPerfFactory = api;
if (typeof window !== 'undefined' && window && window !== root) window.__agPrismHostPerfFactory = api;
if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function () {
'use strict';

const STYLE_ID = 'ag-prism-host-perf-css', ATTR_HOST_PERF = 'data-ag-cs-host-perf', ATTR_PUBLIC_HP = 'data-ag-host-perf', ATTR_OFFSCREEN = 'data-ag-hp-offscreen';
const ATTR_HIST = 'data-ag-hp-hist', ATTR_STREAMING = 'data-ag-hp-streaming', ATTR_STREAM_ACTIVE = 'data-ag-cs-stream-active';
const ATTR_BLUR = 'data-ag-hp-blur', ATTR_HIDDEN = 'data-ag-hp-hidden', ATTR_WIN_BLUR = 'data-ag-cs-win-blur', ATTR_PERF_MODE = 'data-ag-cs-perf-mode';
const EV_BLUR = 'ag-prism-host-perf-blur';
const dt = (id) => `[data-testid="${id}"]`;
const ANIM_CLASSES = 'shimmer-text-mask,shimmer-text-track,shimmer-text-content,skeleton-shimmer,animate-spin,animate-pulse,animate-bounce'.split(',');
const ANIM_SELECTOR = `${ANIM_CLASSES.map((cls) => '.' + cls).join(',')},[data-agent-state-dot]`;
const TRACK_SELECTOR = `${ANIM_SELECTOR},[aria-expanded="false"]`;
const EXEMPT_ATTR_ONE = 'data-ag-cs-row-running,data-ag-sub-running,data-ag-overview-running,data-ag-sp-running,data-ag-cs-streaming-turn,data-ag-hp-active-turn'.split(',');
const EXEMPT_RUN_TIDS = new Set(['status-task-running', 'status-loading-spinner', 'input-cancel-button']);
const COMPOSER_TIDS = new Set(['composer-input', 'chat-input-box', 'agent-input-box']);
const RUNNING_INDICATOR_SELECTORS = [...EXEMPT_ATTR_ONE.slice(0, 4).map((attr) => `[${attr}="1"]`), ...[...EXEMPT_RUN_TIDS].map(dt)];
const RUNNING_INDICATOR_SEL = RUNNING_INDICATOR_SELECTORS.join(',');
const ACTIVE_TURN_SEL = '[data-ag-hp-active-turn="1"],[data-ag-cs-streaming-turn="1"]';
const NOT_RUNNING_OR_ACTIVE = [...RUNNING_INDICATOR_SELECTORS, ...ACTIVE_TURN_SEL.split(',')].map((sel) => `:not(${sel})`).join('');
const TURN_TID_SET = new Set('assistant-message,user-message,conversation-turn,planner-response,planner-response-text,agent-response,user-input-step,ask-question-entry-readonly,system-message-row'.split(','));
const TURN_HINT_SEL = [...TURN_TID_SET].map(dt).join(',');
const COMPOSER_SEL = `${[...COMPOSER_TIDS].map(dt).join(',')},.surface-composer-card`;
const BUS_ATTR_FILTER = [...EXEMPT_ATTR_ONE, 'data-ag-cs-glide-running', 'contenteditable', 'role', 'data-testid', 'aria-expanded'];
const STREAM_RESYNC_ATTRS = new Set([...EXEMPT_ATTR_ONE, 'data-testid']);

// Safe containment & animation pause CSS (0 contain:paint, 0 contain:strict, 0 content-visibility:auto)
const CSS_PFX = 'html[data-ag-cs-host-perf="1"]', PAUSE_RULE = '{animation-play-state:paused!important}';
const HIST_SEL = `${CSS_PFX}[data-ag-hp-streaming="1"] [data-testid="conversation-view"] [data-ag-hp-hist="1"]`;
const HOST_PERF_CSS = [
`${CSS_PFX} :is([data-testid="conversation-row-sidebar"],[data-testid="conversation-row-history"]){contain:layout style}`,
`${CSS_PFX} [data-ag-hp-offscreen="1"][aria-expanded="false"]:not([data-testid*="turn"]):not([data-testid*="message"]):not(pre):not(code){contain:layout style}`,
`${CSS_PFX} [data-ag-hp-offscreen="1"]${PAUSE_RULE}`,
`${CSS_PFX}[data-ag-cs-perf-mode="performance"][data-ag-hp-blur="1"] :is(${ANIM_SELECTOR})${NOT_RUNNING_OR_ACTIVE}:not(:is(${RUNNING_INDICATOR_SEL},${ACTIVE_TURN_SEL}) *)${PAUSE_RULE}`,
`${CSS_PFX}[${ATTR_HIDDEN}="1"] :is(${ANIM_SELECTOR})${PAUSE_RULE}`,
`${HIST_SEL}{pointer-events:auto}`,
`${HIST_SEL}${NOT_RUNNING_OR_ACTIVE} :is(${ANIM_SELECTOR})${NOT_RUNNING_OR_ACTIVE}${PAUSE_RULE}`,
].join('\n');

const isFn = (v) => typeof v === 'function';
const isEnabledCfg = (cfg) => !cfg || (cfg.hostPerf !== 'off' && cfg.hostPerf !== false);
const ga = (n, k) => (isFn(n?.getAttribute) ? n.getAttribute(k) : null);
const sa = (n, k, v) => { if (isFn(n?.setAttribute)) safe(() => n.setAttribute(k, v)); };
const ra = (n, k) => { if (isFn(n?.removeAttribute)) safe(() => n.removeAttribute(k)); };
const getTid = (el) => ga(el, 'data-testid') || '';
const syncFlag = (el, attr, on) => on ? (ga(el, attr) !== '1' && sa(el, attr, '1')) : (ga(el, attr) !== null && ra(el, attr));
const safe = (fn) => { try { return fn(); } catch {} };
const qsa = (n, s) => { try { const l = isFn(n?.querySelectorAll) ? n.querySelectorAll(s) : null; return l ? Array.from(l) : []; } catch { return []; } };
const qs = (n, s) => { try { return isFn(n?.querySelector) ? n.querySelector(s) : null; } catch { return null; } };
const getClassStr = (el) => (!el ? '' : typeof el.className === 'string' ? el.className : String(ga(el, 'class') || ''));
const hasClassToken = (el, cls) => isFn(el?.classList?.contains) ? el.classList.contains(cls) : getClassStr(el).split(/\s+/).includes(cls);
const elChildren = (node) => Array.from(node?.children || []).filter((c) => c && (!c.nodeType || c.nodeType === 1));
const matchesAnimSelector = (el) => Boolean(el && (!el.nodeType || el.nodeType === 1) && (ga(el, 'data-agent-state-dot') !== null || ANIM_CLASSES.some((cls) => hasClassToken(el, cls))));
const isCollapsedTrackable = (el) => {
if (!el || (el.nodeType && el.nodeType !== 1) || ga(el, 'aria-expanded') !== 'false') return false;
const tag = String(el.tagName || '').toUpperCase();
if (tag === 'PRE' || tag === 'CODE') return false;
const tid = getTid(el);
return !tid.includes('turn') && !tid.includes('message') && tid !== 'conversation-view' && tid !== 'autoscroll-viewport'
&& ga(el, 'data-ag-autoscroll') === null && ga(el, 'data-radix-scroll-area-viewport') === null
&& !qs(el, 'pre,code') && !qs(el, TURN_HINT_SEL);
};
const matchesTrackSelector = (el) => matchesAnimSelector(el) || isCollapsedTrackable(el);
const isComposerElement = (el) => {
if (!el) return false;
const tid = getTid(el);
if (COMPOSER_TIDS.has(tid) || hasClassToken(el, 'surface-composer-card')) return true;
if (TURN_TID_SET.has(tid) || tid === 'autoscroll-viewport' || tid === 'conversation-view') return false;
return Boolean(qs(el, COMPOSER_SEL)) && !qs(el, TURN_HINT_SEL);
};
const hasAnyAttrOne = (el) => EXEMPT_ATTR_ONE.some((a) => ga(el, a) === '1');
const isScrollWrapperCandidate = (el) => {
if (!el || isComposerElement(el)) return false;
const tid = getTid(el);
if (TURN_TID_SET.has(tid) || ga(el, 'data-turn-idx') !== null) return false;
if (tid === 'autoscroll-viewport' || ga(el, 'data-ag-autoscroll') === 'true' || ga(el, 'data-radix-scroll-area-viewport') !== null || qsa(el, TURN_HINT_SEL).length >= 2) return true;
const kids = elChildren(el).filter((c) => !isComposerElement(c));
return kids.length >= 2 && kids.filter((c) => getTid(c) || ga(c, 'data-turn-idx') !== null || qs(c, TURN_HINT_SEL)).length >= 2;
};
function buildTurnsFromContainer(convView, container) {
const rawKids = elChildren(container);
const hasSemantic = rawKids.some((c) => TURN_TID_SET.has(getTid(c)) || Boolean(qs(c, TURN_HINT_SEL)));
const turns = rawKids.filter((ch) => {
if (isComposerElement(ch)) return false;
const tid = getTid(ch);
return tid !== 'load-older-messages-button' && !(hasSemantic && !tid && ga(ch, 'data-turn-idx') === null && !elChildren(ch).length && !String(ch.textContent || '').trim());
});
const keepFrom = Math.max(0, turns.length - 2), activeSet = new Set();
for (let i = 0; i < turns.length; i++) if (i >= keepFrom || ga(turns[i], 'data-ag-cs-streaming-turn') === '1' || ga(turns[i], 'data-ag-hp-active-turn') === '1') activeSet.add(turns[i]);
return { convView, container, turns, activeSet };
}
function resolveTurnContainerAndTurns(doc, cachedContainer) {
if (cachedContainer?.isConnected) {
let convView = null;
for (let cur = cachedContainer, s = 0; cur && s < 10; cur = cur.parentElement, s++) {
if (cur.isConnected === false) { convView = null; break; }
if (getTid(cur) === 'conversation-view') { convView = cur; break; }
}
if (convView) return buildTurnsFromContainer(convView, cachedContainer);
}
const convView = qs(doc, dt('conversation-view'));
if (!convView) return { convView: null, container: null, turns: [], activeSet: new Set() };
let container = qs(convView, dt('autoscroll-viewport'));
if (!container || isComposerElement(container)) container = convView;
for (let depth = 0; depth < 4; depth++) {
const nonComp = elChildren(container).filter((c) => !isComposerElement(c));
if (nonComp.length === 1 && isScrollWrapperCandidate(nonComp[0])) { container = nonComp[0]; continue; }
if (nonComp.length > 1) {
const turnHolders = nonComp.filter((c) => !TURN_TID_SET.has(getTid(c)) && qsa(c, TURN_HINT_SEL).length >= 2);
if (turnHolders.length === 1 && nonComp.filter((c) => TURN_TID_SET.has(getTid(c)) || qs(c, TURN_HINT_SEL)).length === 1) { container = turnHolders[0]; continue; }
}
break;
}
return buildTurnsFromContainer(convView, container);
}
const isChildOfActiveTurns = (turnNode, turnCtx) => {
if (!turnNode || !turnCtx) return false;
if (turnCtx.activeSet) return turnCtx.activeSet.has(turnNode);
const ch = elChildren(turnCtx), idx = ch.indexOf(turnNode);
return idx >= 0 && idx >= Math.max(0, ch.length - 2);
};
const hasExemptRunningIndicator = (turn) => Boolean(turn && (hasAnyAttrOne(turn) || EXEMPT_RUN_TIDS.has(getTid(turn)) || qs(turn, `${RUNNING_INDICATOR_SEL},${ACTIVE_TURN_SEL}`)));
function isElementExempt(el, doc, cachedTurnCtx = null) {
if (!el) return true;
const streamActive = ga(doc?.documentElement, ATTR_STREAM_ACTIVE) === '1';
const turnCtx = streamActive ? (cachedTurnCtx || resolveTurnContainerAndTurns(doc)) : null;
for (let cur = el, steps = 0; cur && steps < 64; steps++, cur = cur.parentElement || null) {
const tid = getTid(cur), tag = String(cur.tagName || '').toUpperCase();
if (hasAnyAttrOne(cur) || (ga(cur, 'data-ag-cs-glide-running') === '1' && hasClassToken(cur, 'ag-cs-sidebar-glide-pill')) || EXEMPT_RUN_TIDS.has(tid) || COMPOSER_TIDS.has(tid) || hasClassToken(cur, 'surface-composer-card') || tag === 'TEXTAREA' || tag === 'INPUT' || ga(cur, 'contenteditable') === 'true' || ga(cur, 'role') === 'textbox' || (streamActive && turnCtx && cur.parentElement === turnCtx.container && isChildOfActiveTurns(cur, turnCtx))) return true;
}
return false;
}
function mountHostPerfAccelerator(opts) {
const o = opts && typeof opts === 'object' ? opts : {};
const doc = o.doc || (typeof document !== 'undefined' ? document : null);
const win = o.root || (typeof window !== 'undefined' ? window : globalThis);
const state = { status: 'active', motionLevel: String(o.config?.motionLevel || 'ultra'), performanceMode: String(o.config?.performanceMode || 'balanced'), observedCount: 0, offscreenCount: 0, histTurnsCount: 0, streamingActive: false, winBlurred: false };
let io = null, rootMo = null, viewMo = null, observedView = null, domBusUnsub = null, viewRaf = 0, viewTmr = 0;
let hasInitialScan = false, lastTurnContainer = null, isWinBlurred = false, blurBound = false;
let observedSet = new WeakSet(), lastIntersectingMap = new WeakMap();
const trackedNodes = new Set(), offscreenNodes = new Set(), histNodes = new Set();
const docRoot = () => doc?.documentElement || null;
function syncBlurState() {
const rootEl = docRoot();
if (!rootEl || state.status !== 'active') return;
const hidden = Boolean(doc?.hidden);
syncFlag(rootEl, ATTR_HIDDEN, hidden);
const blurred = Boolean(hidden || ga(rootEl, ATTR_WIN_BLUR) === '1' || isWinBlurred);
syncFlag(rootEl, ATTR_BLUR, blurred && (state.performanceMode === 'performance' || ga(rootEl, ATTR_PERF_MODE) === 'performance'));
if (blurred === state.winBlurred) return;
state.winBlurred = blurred;
const fnName = blurred ? 'pause' : 'resume';
safe(() => { win?.__agPrismRippleHost?.[fnName]?.(); win?.__agPrismLivingStage?.[fnName]?.(); });
safe(() => doc?.dispatchEvent?.(isFn(win?.CustomEvent) ? new win.CustomEvent(EV_BLUR, { detail: { blurred } }) : { type: EV_BLUR, detail: { blurred } }));
}
const onWinBlur = () => { isWinBlurred = true; syncBlurState(); };
const onWinFocus = () => { isWinBlurred = false; syncBlurState(); };
const toggleBlurListeners = (on) => {
const m = on ? 'addEventListener' : 'removeEventListener';
safe(() => { win?.[m]?.('blur', onWinBlur); win?.[m]?.('focus', onWinFocus); doc?.[m]?.('visibilitychange', syncBlurState); });
};
function ensureStyleTag() {
if (!isFn(doc?.getElementById)) return null;
let el = doc.getElementById(STYLE_ID);
if (!el && isFn(doc.createElement)) {
el = doc.createElement('style'); el.id = STYLE_ID; sa(el, 'data-ag-prism-owned', '1'); el.textContent = HOST_PERF_CSS;
(doc.head || doc.documentElement)?.appendChild?.(el);
} else if (el && el.textContent !== HOST_PERF_CSS) el.textContent = HOST_PERF_CSS;
return el;
}
function untrackNode(node, obs) {
if (!node) return;
safe(() => obs?.unobserve?.(node));
observedSet.delete(node); lastIntersectingMap.delete(node); ra(node, ATTR_OFFSCREEN); offscreenNodes.delete(node); trackedNodes.delete(node);
}
function reconcileOffscreenNode(el, turnCtx, exemptMemo) {
if (!el) return;
const isOffscreen = lastIntersectingMap.get(el) === false;
let exempt = false;
if (isOffscreen) {
exempt = exemptMemo?.has(el) ? exemptMemo.get(el) : isElementExempt(el, doc, turnCtx);
if (exemptMemo && !exemptMemo.has(el)) exemptMemo.set(el, exempt);
}
const off = isOffscreen && !exempt;
syncFlag(el, ATTR_OFFSCREEN, off);
if (off) offscreenNodes.add(el); else offscreenNodes.delete(el);
state.offscreenCount = offscreenNodes.size;
}
function reconcileAllTracked(turnCtx) {
const exemptMemo = new WeakMap();
for (const node of trackedNodes) reconcileOffscreenNode(node, turnCtx, exemptMemo);
}
function onIntersect(entries) {
if (state.status !== 'active' || !Array.isArray(entries)) return;
const turnCtx = resolveTurnContainerAndTurns(doc), exemptMemo = new WeakMap();
for (const entry of entries) {
const target = entry?.target;
if (!target || !trackedNodes.has(target)) continue;
lastIntersectingMap.set(target, Boolean(entry.isIntersecting));
reconcileOffscreenNode(target, turnCtx, exemptMemo);
}
}
function ensureIo() {
if (io || state.status !== 'active') return io;
const IO = win?.IntersectionObserver || (typeof IntersectionObserver !== 'undefined' ? IntersectionObserver : null);
if (!isFn(IO)) return null;
safe(() => {
const currentIo = new IO((entries) => { if (io === currentIo && state.status === 'active') onIntersect(entries); }, { rootMargin: '120px 0px', threshold: 0 });
io = currentIo; observedSet = new WeakSet();
});
return io;
}
const clrSetAttr = (list, attr) => { for (const node of list) ra(node, attr); };
const discMo = (mo) => { if (mo) safe(() => mo.disconnect?.()); return null; };
const clrView = () => {
if (viewRaf) { safe(() => win?.cancelAnimationFrame?.(viewRaf)); viewRaf = 0; }
if (viewTmr) { safe(() => (win?.clearTimeout || clearTimeout)(viewTmr)); viewTmr = 0; }
};
const pickTurnContainer=(tc)=>(tc.turns.length?(tc.container||tc.convView||null):null);
const resyncTurns=()=>{const t=resolveTurnContainerAndTurns(doc);syncStreamingState(t);return t;};
const isBusGuarded=()=>Boolean(win?.__agPrismDomBus?.isTransitionGuarded?.());
let lastViewFlushAt=0;
const flushView=()=>{
viewRaf=viewTmr=0;if(state.status!=='active')return;
if(isBusGuarded()){viewTmr=(win?.setTimeout||setTimeout)(flushView,160);return;}
const now=Date.now();
if(state.streamingActive&&lastViewFlushAt&&now-lastViewFlushAt<120){viewTmr=(win?.setTimeout||setTimeout)(flushView,120);return;}
lastViewFlushAt=now;reconcileAllTracked(resyncTurns());
};
const detachViewObserver = () => { clrView(); viewMo = discMo(viewMo); observedView = null; };
const clearHistSet = () => { clrSetAttr(histNodes, ATTR_HIST); histNodes.clear(); };
function clearHistMarks() {
detachViewObserver(); clearHistSet(); clrSetAttr(qsa(doc, `[${ATTR_HIST}]`), ATTR_HIST);
ra(docRoot(), ATTR_STREAMING); state.histTurnsCount = 0; state.streamingActive = false;
}
function syncStreamingState(turnCtxArg = null) {
if (state.status !== 'active' || !doc) return null;
const rootEl = docRoot();
if (ga(rootEl, ATTR_STREAM_ACTIVE) !== '1') { clearHistMarks(); return null; }
state.streamingActive = true; syncFlag(rootEl, ATTR_STREAMING, true);
const turnCtx = turnCtxArg || resolveTurnContainerAndTurns(doc);
const targetContainer = turnCtx.container || turnCtx.convView || null;
attachViewObserver(targetContainer);
if (!targetContainer) { clearHistSet(); state.histTurnsCount = 0; return turnCtx; }
const turns = turnCtx.turns, keepFrom = Math.max(0, turns.length - 2), nextHist = new Set();
for (let i = 0; i < keepFrom; i++) if (turns[i] && !hasExemptRunningIndicator(turns[i])) nextHist.add(turns[i]);
for (const prev of histNodes) if (!nextHist.has(prev)) ra(prev, ATTR_HIST);
for (const node of nextHist) syncFlag(node, ATTR_HIST, true);
for (let i = keepFrom; i < turns.length; i++) syncFlag(turns[i], ATTR_HIST, false);
histNodes.clear();
for (const node of nextHist) histNodes.add(node);
state.histTurnsCount = histNodes.size;
return turnCtx;
}
const observeTrackEl=(obs,el)=>{if(obs&&!observedSet.has(el))safe(()=>{obs.observe(el);observedSet.add(el);});};
const getMoCtor=()=>win?.MutationObserver||(typeof MutationObserver!=='undefined'?MutationObserver:null);
const syncCounts=()=>{state.observedCount=trackedNodes.size;state.offscreenCount=offscreenNodes.size;};
function scanAnimations(tArg=null,scoped=false){
if(state.status!=='active'||!doc)return;
const obs=ensureIo(),tc=tArg||resolveTurnContainerAndTurns(doc);
lastTurnContainer=pickTurnContainer(tc);hasInitialScan=true;
const live=new Set([...qsa(scoped&&tc.convView?tc.convView:doc,ANIM_SELECTOR),...qsa(tc.convView||doc,'[aria-expanded="false"]')].filter(matchesTrackSelector)),em=new WeakMap();
for(const p of[...trackedNodes])if(!live.has(p)||p.isConnected===false)untrackNode(p,obs);
for(const el of live){trackedNodes.add(el);reconcileOffscreenNode(el,tc,em);observeTrackEl(obs,el);}
syncCounts();
}
function scanNow(){
if(state.status!=='active')return getStatus();
ensureStyleTag();
const rootEl=docRoot();
syncFlag(rootEl,ATTR_HOST_PERF,true);syncFlag(rootEl,ATTR_PUBLIC_HP,true);syncBlurState();
scanAnimations(resyncTurns());
return getStatus();
}
function attachViewObserver(targetContainer){
if(!targetContainer||state.status!=='active'){detachViewObserver();return;}
if(observedView===targetContainer&&viewMo)return;
detachViewObserver();
const MO=getMoCtor();
if(!isFn(MO))return;
safe(()=>{
viewMo=new MO(()=>{
if(state.status!=='active'||viewRaf||viewTmr)return;
if(isFn(win?.requestAnimationFrame))viewRaf=win.requestAnimationFrame(flushView);
else viewTmr=(win?.setTimeout||setTimeout)(flushView,16);
});
viewMo.observe(targetContainer,{childList:true});observedView=targetContainer;
});
}
function collectAnimInSubtree(node,outSet){
if(!node||(node.nodeType&&node.nodeType!==1))return;
if(matchesTrackSelector(node))outSet.add(node);
for(const el of qsa(node,TRACK_SELECTOR))if(matchesTrackSelector(el))outSet.add(el);
}
function handleDomBusRecords(recs){
if(state.status!=='active'||!doc)return;
if(!hasInitialScan){scanNow();return;}
if(isBusGuarded()){
const b0=win?.__agPrismDomBus;
if(isFn(b0?.scheduleTask))b0.scheduleTask('hp:route-scan',()=>state.status==='active'&&!isBusGuarded()&&scanAnimations(resolveTurnContainerAndTurns(doc),true),{priority:'background',delay:180});
return;
}
const list=Array.isArray(recs)?recs:[];
const turnCtx=resolveTurnContainerAndTurns(doc,lastTurnContainer?.isConnected?lastTurnContainer:null);
const nextContainer=pickTurnContainer(turnCtx);
if(state.streamingActive||ga(doc.documentElement,ATTR_STREAM_ACTIVE)==='1')syncStreamingState(turnCtx);
if(nextContainer!==lastTurnContainer){
lastTurnContainer=nextContainer;
const b=win?.__agPrismDomBus;
if(isFn(b?.scheduleTask))b.scheduleTask('hp:route-scan',()=>state.status==='active'&&scanAnimations(resolveTurnContainerAndTurns(doc),true),{priority:'background'});
else scanAnimations(turnCtx,true);
return;
}
const obs=ensureIo(),toAdd=new Set(),toRemove=new Set(),toReconcile=new Set();
let needsStreamResync=false;
for(const m of list){
if(!m)continue;
if(m.type==='childList'){
const scanNodes=(nodes,out,chk)=>{
for(const nd of nodes||[]){
if(chk&&(!nd||nd.isConnected===false))continue;
collectAnimInSubtree(nd,out);
if(state.streamingActive&&!needsStreamResync&&hasExemptRunningIndicator(nd))needsStreamResync=true;
}
};
scanNodes(m.removedNodes,toRemove,0);scanNodes(m.addedNodes,toAdd,1);
if(state.streamingActive&&m.target&&(m.target===nextContainer||m.target===turnCtx.convView))needsStreamResync=true;
}else if(m.type==='attributes'&&m.target){
const tgt=m.target;
if(m.attributeName==='aria-expanded'){
if(matchesTrackSelector(tgt)){
if(!trackedNodes.has(tgt)&&tgt.isConnected!==false)toAdd.add(tgt);
else if(trackedNodes.has(tgt))toReconcile.add(tgt);
}else if(trackedNodes.has(tgt)&&!matchesAnimSelector(tgt))toRemove.add(tgt);
}else{
if(trackedNodes.has(tgt))toReconcile.add(tgt);
for(const el of qsa(tgt,TRACK_SELECTOR))if(matchesTrackSelector(el)){
if(trackedNodes.has(el))toReconcile.add(el);else if(el.isConnected!==false)toAdd.add(el);
}
}
if(state.streamingActive&&STREAM_RESYNC_ATTRS.has(m.attributeName))needsStreamResync=true;
}
}
if(needsStreamResync)syncStreamingState(turnCtx);
for(const prev of[...trackedNodes])if((prev.isConnected===false||toRemove.has(prev))&&!toAdd.has(prev))untrackNode(prev,obs);
const exemptMemo=new WeakMap();
for(const el of toAdd){if(el.isConnected!==false){trackedNodes.add(el);observeTrackEl(obs,el);toReconcile.add(el);}}
if(needsStreamResync)for(const node of trackedNodes)toReconcile.add(node);
for(const el of toReconcile)if(trackedNodes.has(el))reconcileOffscreenNode(el,turnCtx,exemptMemo);
syncCounts();
}
function attachObservers(){
const rootEl=docRoot();
if(state.status!=='active'||!rootEl)return;
const MO=getMoCtor();
if(!rootMo&&isFn(MO)){
safe(()=>{
rootMo=new MO(()=>{
if(state.status!=='active')return;
syncBlurState();
if(isBusGuarded())return;
const turnCtx=resyncTurns();
if(pickTurnContainer(turnCtx)!==lastTurnContainer||!hasInitialScan){scanAnimations(turnCtx);return;}
reconcileAllTracked(turnCtx);
});
rootMo.observe(rootEl,{attributes:true,attributeFilter:[ATTR_STREAM_ACTIVE,ATTR_WIN_BLUR,ATTR_PERF_MODE]});
});
}
if(!blurBound){blurBound=true;toggleBlurListeners(true);}
const bus=win?.__agPrismDomBus;
if(!domBusUnsub&&isFn(bus?.subscribe)){
safe(()=>{
domBusUnsub=bus.subscribe('host-perf-accelerator',handleDomBusRecords,{
doc,win,priority:'low',throttleMs:60,
observeOptions:{childList:true,subtree:true,attributes:true,attributeFilter:BUS_ATTR_FILTER},
});
});
}
}
function detachObservers(){
io=discMo(io);observedSet=new WeakSet();rootMo=discMo(rootMo);detachViewObserver();
if(domBusUnsub){safe(domBusUnsub);domBusUnsub=null;}
safe(()=>win?.__agPrismDomBus?.cancelTask?.('hp:route-scan'));
if(blurBound){blurBound=false;toggleBlurListeners(false);}
}
function destroy(){
if(state.status==='destroyed')return getStatus();
state.status='destroyed';isWinBlurred=false;state.winBlurred=false;
detachObservers();clrSetAttr(trackedNodes,ATTR_OFFSCREEN);
offscreenNodes.clear();trackedNodes.clear();lastIntersectingMap=new WeakMap();
hasInitialScan=false;lastTurnContainer=null;clearHistMarks();
safe(()=>win?.__agPrismHostMediaReclaim?.destroy?.());
clrSetAttr(qsa(doc,`[${ATTR_OFFSCREEN}]`),ATTR_OFFSCREEN);
safe(()=>doc?.getElementById?.(STYLE_ID)?.remove?.());
for(const attr of[ATTR_STREAMING,ATTR_HOST_PERF,ATTR_PUBLIC_HP,ATTR_BLUR,ATTR_HIDDEN])ra(docRoot(),attr);
state.observedCount=state.offscreenCount=state.histTurnsCount=0;state.streamingActive=false;
return getStatus();
}
function sync(nextCfg){
const cfg=nextCfg&&typeof nextCfg==='object'?nextCfg:{};
if(!isEnabledCfg(cfg))return destroy();
state.status='active';
state.motionLevel=String(cfg.motionLevel||state.motionLevel||'ultra');
state.performanceMode=String(cfg.performanceMode||state.performanceMode||'balanced');
if(state.performanceMode!=='performance')ra(docRoot(),ATTR_BLUR);
attachObservers();safe(()=>win?.__agPrismHostMediaReclaim?.sync?.(cfg));
return scanNow();
}
const getStatus=()=>({...state});
const getDebugState=()=>({destroyed:state.status==='destroyed',hasIo:Boolean(io),hasRootMo:Boolean(rootMo),hasViewMo:Boolean(viewMo),observedView,hasDomBus:Boolean(domBusUnsub),...state});
if(!isEnabledCfg(o.config))destroy();else sync(o.config||{});
return{sync,destroy,scanNow,getStatus,getDebugState,_onIntersect:onIntersect};
}
return{STYLE_ID,ANIM_SELECTOR,HOST_PERF_CSS,resolveTurnContainerAndTurns,isElementExempt,mountHostPerfAccelerator};
});