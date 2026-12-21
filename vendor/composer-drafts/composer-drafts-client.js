// Obsidian Prism -- Ch25 Composer Draft Persistence Client
// 纯文本草稿跨重启保存：clientId+rev 隔离、用户编辑意图门禁、URL 先变补删与队列级补偿重试
(function (root) {
  'use strict';
  var G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;
  var dom = (typeof window !== 'undefined' && window && window.__agPrismComposerDraftsDom) ||
    G.__agPrismComposerDraftsDom ||
    (typeof require === 'function' ? require('./composer-drafts-dom.js') : null);
  if (!dom) return;

  var readEd = dom.readEditorPlainText, writeEd = dom.writeEditorPlainText;
  var stripSave = dom.stripForSave, isEmpty = dom.isEmptyText;
  var resScope = dom.resolveDraftScopeKey, findEds = dom.findComposers;

  var BIND = '__agPrismComposerDraftsRpc';
  var RPC_MS = 6000, DEB_MS = 250, RETRY_MS = 150, INTENT_MS = 1500, HOME_TTL_MS = 3000;
  var CID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  // @host-compat composerEditor
  var dt = (s) => '[data-testid="' + s + '"]', SB0 = dt('conversation-list-sidebar');
  var SEND_SEL = dt('input-send-button') + ',' + dt('send-button') + ',button[aria-label*="Send" i],button[type="submit"]';
  var SIDEBAR_SEL = SB0 + ',' + dt('sidebar-split');
  var MUT_IGN_SEL = 'aside,[data-side-panel-body],' + SB0 + ',' + dt('aux-pane-split') + ',' + dt('overview-panel') + ',' + dt('autoscroll-viewport');

  var isFn = (v) => typeof v === 'function';
  var isStr = (v) => typeof v === 'string';
  var T = (fn, ms) => { try { return typeof setTimeout === 'function' ? setTimeout(fn, ms) : 0; } catch { return 0; } };
  var CT = (id) => { try { if (id) clearTimeout(id); } catch {} };
  var noop = () => {};
  var isHome = (k) => Boolean(k && k.startsWith('home:'));
  var isConv = (k) => Boolean(k && k.startsWith('c:'));

  function buildClientId(nowMs, customId) {
    if (isStr(customId) && CID_RE.test(customId)) return customId;
    var stamp = Math.abs(Math.floor(Number(nowMs()) || 0)).toString(36);
    return (stamp + '_' + (Math.random().toString(36).slice(2, 8) || '0')).slice(0, 64);
  }

  function createBridge(win) {
    var seq = 0, disposed = false, pending = new Map();
    var resolve = (id, res) => {
      var entry = pending.get(Number(id));
      if (!entry) return false;
      pending.delete(Number(id)); CT(entry.timer); entry.resolve(res);
      return true;
    };
    var call = (action, payload, timeoutMs) => {
      if (disposed) return Promise.resolve({ ok: false, error: 'bridge_disposed' });
      var fn = (win && isFn(win[BIND])) ? win[BIND] : (isFn(G[BIND]) ? G[BIND] : null);
      if (!isFn(fn)) return Promise.resolve({ ok: false, error: 'bridge_offline' });
      var id = ++seq, ms = typeof timeoutMs === 'number' && timeoutMs > 0 ? timeoutMs : RPC_MS;
      return new Promise((resFn) => {
        var timer = T(() => resolve(id, { ok: false, error: 'rpc_timeout' }), ms);
        if (timer && timer.unref) timer.unref();
        pending.set(id, { resolve: resFn, timer: timer });
        try { fn(JSON.stringify({ id: id, action: action, payload: payload || {} })); }
        catch (err) { resolve(id, { ok: false, error: 'rpc_throw', message: String((err && err.message) || err) }); }
      });
    };
    var clearPending = (reason) => {
      pending.forEach((e) => { CT(e.timer); try { e.resolve({ ok: false, error: reason || 'cancelled' }); } catch {} });
      pending.clear();
    };
    return { call: call, resolve: resolve, clearPending: clearPending, dispose: () => { disposed = true; clearPending('bridge_disposed'); } };
  }

  function classifyKeyDown(ev) {
    if (!ev || ev.isComposing || ev.keyCode === 229 || !isStr(ev.key) || !ev.key) return 0;
    var raw = ev.key, low = raw.toLowerCase();
    if (low === 'backspace' || low === 'delete') return 2;
    if (ev.ctrlKey || ev.metaKey) return ev.altKey ? 0 : (low === 'x' || low === 'z') ? 2 : (low === 'v' || low === 'y') ? 1 : 0;
    if (ev.altKey) return 0;
    return (low === 'enter' || raw.length === 1) ? 1 : 0;
  }

  function isDeletionBeforeInput(ev) {
    var t = String((ev && ev.inputType) || '');
    if (/^delete/i.test(t) || t === 'insertFromCut' || t === 'historyUndo' || t === 'historyRedo') return true;
    if (t === 'insertReplacementText') return !ev || ev.data === '' || ev.data == null;
    return Boolean(ev && 'data' in ev && ev.data === '' && (!t || /^insert/i.test(t)));
  }

  function createRuntime(env) {
    var opts = env && typeof env === 'object' ? env : {};
    var win = opts.window || opts.win || G;
    var doc = opts.document || opts.doc || (win && win.document) || null;
    if (!doc) return null;

    var nowMs = isFn(opts.now) ? opts.now : () => Date.now();
    var clientId = buildClientId(nowMs, opts.clientId);
    var ownedBridge = (!opts.bridge && !isFn(opts.call)) ? createBridge(win) : null;
    if (ownedBridge) {
      [win, G].forEach((tgt) => {
        if (!tgt) return;
        try { tgt.__agPrismComposerDraftsBridge = ownedBridge; } catch {}
        try { tgt.__agPrismComposerDraftsResolve = ownedBridge.resolve; } catch {}
      });
    }
    var callBridge = (action, payload, ms) => {
      if (isFn(opts.bridge && opts.bridge.call)) return Promise.resolve(opts.bridge.call(action, payload, ms));
      if (isFn(opts.call)) return Promise.resolve(opts.call(action, payload, ms));
      return ownedBridge.call(action, payload, ms);
    };

    var destroyed = false, active = false;
    var instances = new Map(), scopeQueues = new Map(), retryTimers = new Set();
    var globalCleanups = [], domBusUnsub = null, routeTimer = 0, routeRaf = 0, unsubHistory = null;
    var nextGen = 1, routeEpoch = 0, lastUrl = '', docCid = null, docCidNode = null, homeSI = null;
    var isEdEmpty = (ed) => isEmpty(readEd(ed));
    var getMO = () => (win && win.MutationObserver) || G.MutationObserver || null;
    var notEdTarget = (ev, ed) => { var tgt = ev && ev.target; return Boolean(tgt && tgt !== ed && !(ed.contains && ed.contains(tgt))); };

    function getQueue(scope) {
      var q = scopeQueues.get(scope);
      if (!q) { q = { rev: 0, latestWriteRev: 0, inFlight: 0, tail: Promise.resolve() }; scopeQueues.set(scope, q); }
      return q;
    }

    function enqOp(scope, isWrite, snapRef, fn) {
      var q = getQueue(scope);
      var settle = () => { q.inFlight = Math.max(0, q.inFlight - 1); };
      var exec = () => {
        if (destroyed) return Promise.resolve({ ok: false, error: 'destroyed' });
        if (isWrite && snapRef && snapRef.rev < q.latestWriteRev) return Promise.resolve({ ok: true, skippedStale: true });
        q.inFlight += 1;
        var raw;
        try { raw = Promise.resolve(fn()); } catch (err) { raw = Promise.reject(err); }
        return raw.then((r) => { settle(); return r; }, (err) => { settle(); throw err; });
      };
      var p = q.inFlight === 0 ? exec() : q.tail.catch(noop).then(exec);
      q.tail = p.catch(noop);
      return p;
    }

    function clrRetries() { retryTimers.forEach(CT); retryTimers.clear(); }
    function readUrl() { var loc = dom.safeLocation(win, doc); return loc ? (loc.pathname + loc.search + loc.hash) : ''; }
    function clrDocCid() { docCid = null; docCidNode = null; }
    function liveDocCid() {
      if (docCid === false) return false;
      if (!docCid) return null;
      var node = docCidNode && typeof WeakRef === 'function' && docCidNode instanceof WeakRef ? docCidNode.deref() : docCidNode;
      if (!node || node.isConnected === false || (isFn(dom.isExcluded) && dom.isExcluded(node)) ||
          dom.sanitizeScopeId(node.getAttribute && node.getAttribute('data-cascade-id')) !== docCid) {
        clrDocCid(); return null;
      }
      return docCid;
    }
    function isConvUrl() {
      var loc = dom.safeLocation(win, doc);
      return Boolean(loc && /\/c\/([a-zA-Z0-9_-]+)/.test(loc.pathname + loc.hash));
    }
    function activeHomeSI() {
      if (!homeSI) return null;
      if (homeSI.hadNonEmptyText !== true || (nowMs() - homeSI.at) > HOME_TTL_MS) { homeSI = null; return null; }
      return homeSI;
    }
    function flushHomeClear(convOnly) {
      var hi = activeHomeSI();
      if (!hi || (convOnly && !isConvUrl())) return;
      if (hi.ed && hi.ed.isConnected === false) hi.unmounted = true;
      if (!hi.clearedToEmpty && !hi.unmounted) return;
      var sc = hi.scopeKey; homeSI = null; delScopeNow(null, sc);
    }
    function onSidebarClick(ev) {
      var t = ev && ev.target, el = t && t.nodeType === 3 ? t.parentElement : t;
      if (!homeSI || !el || !isFn(el.closest) || el.closest(SEND_SEL)) return;
      if (el.closest(SIDEBAR_SEL)) homeSI = null;
    }
    function syncEpoch() {
      var u = readUrl();
      if (u === lastUrl) return false;
      lastUrl = u; routeEpoch += 1; clrDocCid(); return true;
    }
    var cfgOn = (c) => Boolean(c && (c.composerDrafts === 'on' || c.composerDrafts === true));
    function track(bucket, el, type, fn, cap) {
      if (!el || !isFn(el.addEventListener)) return;
      el.addEventListener(type, fn, Boolean(cap));
      bucket.push(() => { try { el.removeEventListener(type, fn, Boolean(cap)); } catch {} });
    }
    function flushCleanups(b) { while (b.length) { try { b.pop()(); } catch {} } }
    function clrInstTimer(inst, k) { CT(inst[k]); inst[k] = 0; }
    function clrDelProbe(inst) { clrInstTimer(inst, 'deleteTimer'); inst.delProbe = null; }
    function clrDeb(inst) { clrInstTimer(inst, 'debounceTimer'); }
    function hasDelIntent(inst) {
      return Boolean(inst && (inst.delProbe || (inst.lastEditAt > 0 && (nowMs() - inst.lastEditAt) <= INTENT_MS)));
    }
    function makeSnap(scope, text, empty) {
      return { scopeKey: scope, text: text, empty: empty, updatedAt: nowMs(), consumed: false };
    }
    function schedMicroTimer(inst, key, ms, fn) {
      CT(inst[key]);
      Promise.resolve().then(fn);
      inst[key] = T(function () { inst[key] = 0; fn(); }, ms);
    }

    function onWriteOk(inst, snap) {
      if (!inst || inst.disposed) return;
      inst.lastOkText = snap.empty ? '' : snap.text;
      inst.hasDraft = !snap.empty;
      if (inst.dirtySnap === snap) inst.dirty = false;
    }
    function markDirty(inst, snap, q, rev) {
      if (rev !== q.latestWriteRev || !inst || inst.disposed) return;
      snap.consumed = false;
      if (!inst.dirtySnap || inst.dirtySnap === snap) { inst.dirty = true; inst.dirtySnap = snap; }
    }

    function retryDelete(inst, snap, q, payload, rev) {
      if (snap.retried || destroyed || q.latestWriteRev !== rev) return;
      snap.retried = true;
      var tid = 0;
      tid = T(() => {
        if (tid) retryTimers.delete(tid);
        if (destroyed || q.latestWriteRev !== rev) return;
        runWrite(inst, snap, q, 'drafts-delete', payload, rev);
      }, RETRY_MS);
      if (tid) { if (tid.unref) tid.unref(); retryTimers.add(tid); }
    }

    function runWrite(inst, snap, q, action, payload, rev) {
      snap.consumed = true;
      var onFail = () => {
        if (rev !== q.latestWriteRev) return;
        if (snap.empty && !snap.retried && !destroyed) retryDelete(inst, snap, q, payload, rev);
        else markDirty(inst, snap, q, rev);
      };
      return enqOp(snap.scopeKey, true, { rev: rev }, () => callBridge(action, payload)).then((res) => {
        if (rev !== q.latestWriteRev) return;
        if (res && res.ok !== false && res.stale !== true) { onWriteOk(inst, snap); return; }
        if (res && res.stale === true) return;
        onFail();
      }).catch(onFail);
    }

    function commitSnap(inst, snap) {
      if (!snap || !snap.scopeKey || snap.consumed || destroyed) return;
      if (inst && ((!snap.empty && snap.text === inst.lastOkText && !inst.dirty) || (snap.empty && inst.lastOkText === '' && !inst.dirty && !inst.hasDraft))) return;
      var q = getQueue(snap.scopeKey), rev = ++q.rev;
      snap.rev = rev; q.latestWriteRev = rev;
      var act = snap.empty ? 'drafts-delete' : 'drafts-upsert';
      var pl = snap.empty ? { scopeKey: snap.scopeKey, clientId: clientId, rev: rev }
        : { scopeKey: snap.scopeKey, text: snap.text, updatedAt: snap.updatedAt || nowMs(), clientId: clientId, rev: rev };
      runWrite(inst, snap, q, act, pl, rev);
    }

    function canDelEmpty(inst) {
      if (destroyed || !active || !inst || inst.disposed || inst.isApplying) return false;
      if (inst.dirtySnap && inst.dirtySnap.empty && inst.dirtySnap.consumed) return false;
      if (!inst.scope || !inst.ed || inst.ed.isConnected === false) return false;
      if (routeEpoch !== inst.epoch || getLiveScope(inst) !== inst.scope) return false;
      if (!hasDelIntent(inst) || !isEdEmpty(inst.ed)) return false;
      return Boolean(inst.delProbe || inst.lastOkText !== '' || inst.dirty || inst.hasDraft);
    }

    function flushInst(inst) {
      if (!inst) return;
      clrDeb(inst);
      if (chkEmptyNow(inst)) return;
      if (inst.dirty && inst.dirtySnap && inst.dirtySnap.scopeKey === inst.scope) commitSnap(inst, inst.dirtySnap);
    }

    function getLiveScope(inst) { return inst && inst.ed ? resScope(doc, win, inst.root, inst.ed, instances.size || 1, liveDocCid()) : null; }
    function freshInst(inst) {
      if (!inst || destroyed || !active) return null;
      var cur = getLiveScope(inst);
      if (cur && cur !== inst.scope) { refreshTargets(); return instances.get(inst.ed) || null; }
      return inst;
    }

    function schedSave(inst) {
      inst = freshInst(inst);
      if (destroyed || !active || !inst || inst.disposed || inst.isApplying) return;
      var text = stripSave(readEd(inst.ed));
      if (nowMs() < inst.muteUntil && text === inst.lastOkText) return;
      inst.muteUntil = 0; inst.lastEditAt = nowMs();
      var empty = isEmpty(text);
      if (!empty) clrDelProbe(inst);
      var si = inst.submitIntent;
      if (si && si.ed === inst.ed && si.scopeKey === inst.scope && si.gen === inst.gen) {
        if (empty) si.clearedToEmpty = true;
        else if ((nowMs() - si.at) > 50) inst.submitIntent = null;
      }
      if (homeSI && homeSI.scopeKey === inst.scope) {
        if (empty) homeSI.clearedToEmpty = true;
        else if ((nowMs() - homeSI.at) > 50) homeSI = null;
      }
      var snap = makeSnap(inst.scope, text, empty);
      inst.dirty = true; inst.dirtySnap = snap; clrDeb(inst);
      if (empty) { clrDelProbe(inst); commitSnap(inst, snap); return; }
      inst.debounceTimer = T(() => { inst.debounceTimer = 0; commitSnap(inst, snap); }, DEB_MS);
    }

    function delScope(inst, scope) {
      if (inst) clrDeb(inst);
      var snap = makeSnap(scope, '', true);
      if (inst) { inst.dirty = true; inst.dirtySnap = snap; }
      commitSnap(inst, snap);
    }

    function delScopeNow(inst, scope) {
      if (!scope || destroyed || (inst && inst.subDel === scope)) return;
      if (inst) inst.subDel = scope;
      if (homeSI && homeSI.scopeKey === scope) homeSI = null;
      delScope(inst, scope);
    }

    function verifyDelEmpty(inst, pr) {
      if (!pr || !pr.hadText || destroyed || !active || !inst || inst.disposed || inst.isApplying) return;
      if (inst.delProbe !== pr || inst.ed !== pr.ed || inst.ed.isConnected === false) return;
      if (inst.gen !== pr.gen || inst.scope !== pr.scope || routeEpoch !== pr.epoch) return;
      if (getLiveScope(inst) !== pr.scope || !isEdEmpty(inst.ed)) return;
      if (inst.lastOkText === '' && !inst.dirty && !inst.hasDraft) return;
      inst.delProbe = null; delScope(inst, pr.scope);
    }

    function schedDelProbe(inst) {
      if (destroyed || !active || !inst || inst.disposed || inst.isApplying || isEdEmpty(inst.ed)) return;
      var sc = getLiveScope(inst) || inst.scope;
      if (!sc || sc !== inst.scope) return;
      clrDeb(inst);
      var pr = { ed: inst.ed, scope: sc, gen: inst.gen, epoch: routeEpoch, hadText: true };
      inst.delProbe = pr;
      schedMicroTimer(inst, 'deleteTimer', 25, () => { verifyDelEmpty(inst, pr); });
    }

    function isHomeRedir(inst, oldSc, nextSc, edEmpty) {
      var si = inst && inst.submitIntent;
      return Boolean(si && isHome(oldSc) && isConv(nextSc) && si.ed === inst.ed && si.scopeKey === oldSc && si.gen === inst.gen &&
        si.hadNonEmptyText === true && (edEmpty || si.clearedToEmpty) && (nowMs() - si.at) <= 1200);
    }

    function verifySub(inst, expSc, expGen) {
      if (destroyed || !active || !inst || inst.disposed) return;
      if (inst.scope !== expSc || (expGen && inst.gen !== expGen)) return;
      var empty = isEdEmpty(inst.ed);
      if (empty && inst.submitIntent && inst.submitIntent.scopeKey === expSc && inst.submitIntent.gen === expGen) inst.submitIntent.clearedToEmpty = true;
      if (empty && homeSI && homeSI.scopeKey === expSc) homeSI.clearedToEmpty = true;
      var live = getLiveScope(inst);
      if (live && live !== expSc) {
        if (isHomeRedir(inst, expSc, live, empty)) delScopeNow(inst, expSc);
        refreshTargets(); return;
      }
      if (empty) delScopeNow(inst, expSc);
    }

    var seenSub = typeof WeakSet === 'function' ? new WeakSet() : null;
    function onSubmitIntent(inst, ev) {
      if (!ev || !inst || inst.disposed || (seenSub && seenSub.has(ev))) return;
      if (ev.type === 'keydown') {
        if (ev.key !== 'Enter' || ev.shiftKey || ev.ctrlKey || ev.metaKey || ev.altKey || ev.isComposing || ev.keyCode === 229) return;
        if (notEdTarget(ev, inst.ed)) return;
      }
      if (seenSub) { try { seenSub.add(ev); } catch {} }
      inst = freshInst(inst);
      if (!inst || inst.disposed) return;
      var expSc = inst.scope, expGen = inst.gen, hasText = !isEmpty(stripSave(readEd(inst.ed)));
      inst.submitIntent = hasText ? { ed: inst.ed, scopeKey: expSc, gen: expGen, hadNonEmptyText: true, clearedToEmpty: false, at: nowMs() } : null;
      if (hasText && isHome(expSc)) homeSI = { ed: inst.ed, scopeKey: expSc, hadNonEmptyText: true, clearedToEmpty: false, unmounted: false, at: nowMs() };
      else if (!hasText && homeSI && homeSI.scopeKey === expSc) homeSI = null;
      inst.subDel = '';
      schedMicroTimer(inst, 'submitTimer', 30, function () { verifySub(inst, expSc, expGen); });
    }

    function canLoad(inst, retryFailed) {
      var st = inst && inst.loadState;
      return Boolean(inst && inst.scope && (st === 'idle' || (retryFailed && st === 'failed')) && !inst.dirty && !inst.isApplying && isEdEmpty(inst.ed));
    }

    function loadDraft(inst) {
      if (!inst || !inst.scope || destroyed || !active || inst.disposed || inst.loadState === 'loading') return;
      var reqSc = inst.scope, reqGen = inst.gen, reqEp = routeEpoch;
      inst.loadState = 'loading';
      enqOp(reqSc, false, null, () => callBridge('drafts-load', { scopeKey: reqSc })).then((res) => {
        if (destroyed || !active || inst.disposed || inst.gen !== reqGen) return;
        if (routeEpoch !== reqEp || getLiveScope(inst) !== reqSc) { inst.loadState = 'idle'; refreshTargets(); return; }
        if (!res || res.ok === false) { inst.loadState = 'failed'; return; }
        var text = isStr(res.text) ? res.text : '';
        if (!text || inst.scope !== reqSc || inst.dirty || inst.isApplying || !isEdEmpty(inst.ed)) { inst.loadState = 'loaded'; return; }
        inst.isApplying = true;
        var ok = false;
        try { ok = Boolean(writeEd(win, doc, inst.ed, text)); } catch {} finally { inst.isApplying = false; }
        if (ok) { inst.lastOkText = stripSave(text); inst.hasDraft = true; inst.muteUntil = nowMs() + 40; inst.loadState = 'loaded'; }
        else { inst.loadState = 'failed'; }
      }).catch(() => { if (!inst.disposed && inst.gen === reqGen) inst.loadState = 'failed'; });
    }

    function unbindInst(inst, flush) {
      if (!inst) return;
      if (flush) flushInst(inst);
      inst.disposed = true; clrDelProbe(inst); clrDeb(inst); clrInstTimer(inst, 'submitTimer');
      flushCleanups(inst.cleanups); instances.delete(inst.ed);
    }

    function chkEmptyNow(inst) {
      if (!canDelEmpty(inst)) return false;
      clrDelProbe(inst); delScope(inst, inst.scope); return true;
    }

    function mountInst(rootEl, ed, scope) {
      var inst = {
        root: rootEl, ed: ed, scope: scope, gen: nextGen++, epoch: routeEpoch,
        loadState: 'idle', dirty: false, dirtySnap: null, lastOkText: '', hasDraft: false,
        muteUntil: 0, lastEditAt: 0, debounceTimer: 0, submitTimer: 0, deleteTimer: 0,
        submitIntent: null, subDel: '', delProbe: null, isApplying: false, disposed: false, cleanups: [],
      };
      var onInput = () => { if (!inst.isApplying) schedSave(inst); };
      var onKeyDown = (ev) => {
        if (!ev || notEdTarget(ev, ed)) return;
        var k = classifyKeyDown(ev);
        if (!inst.isApplying && k > 0) inst.lastEditAt = nowMs();
        if (k === 2) schedDelProbe(inst);
        onSubmitIntent(inst, ev);
      };
      var onDocSub = (ev) => {
        var t = ev && ev.target;
        if (!ev || (t && rootEl && t !== rootEl && !(rootEl.contains && rootEl.contains(t)) && !(t.contains && t.contains(ed)))) return;
        onSubmitIntent(inst, ev);
      };
      track(inst.cleanups, ed, 'beforeinput', (ev) => { if (!inst.isApplying) { inst.lastEditAt = nowMs(); if (isDeletionBeforeInput(ev)) schedDelProbe(inst); } });
      ['input', 'compositionend', 'paste'].forEach((ev) => { track(inst.cleanups, ed, ev, onInput); });
      track(inst.cleanups, ed, 'cut', () => { if (!inst.isApplying) { inst.lastEditAt = nowMs(); onInput(); schedDelProbe(inst); } });
      track(inst.cleanups, ed, 'keyup', (ev) => { if (ev && !notEdTarget(ev, ed)) chkEmptyNow(inst); });
      track(inst.cleanups, ed, 'blur', () => { flushInst(inst); });
      [ed, doc].forEach((tgt) => { track(inst.cleanups, tgt, 'keydown', onKeyDown, true); });
      track(inst.cleanups, doc, 'submit', onDocSub, true);
      var MO = getMO();
      if (isFn(MO)) {
        try { var mo = new MO(() => { chkEmptyNow(inst); }); mo.observe(ed, { childList: true, subtree: true }); inst.cleanups.push(() => { try { mo.disconnect(); } catch {} }); } catch {}
      }
      if (rootEl) track(inst.cleanups, rootEl, 'click', (ev) => { var t = ev && ev.target; if (t && t.closest && t.closest(SEND_SEL)) onSubmitIntent(inst, ev); }, true);
      instances.set(ed, inst); loadDraft(inst); return inst;
    }

    function refreshTargets() {
      if (destroyed || !active) return;
      syncEpoch(); clrDocCid();
      var pairs = findEds(doc, { fast: true }), nextMap = new Map(), convSc = '';
      for (var i = 0; i < pairs.length; i++) {
        var docOut = {}, sk = resScope(doc, win, pairs[i].rootEl, pairs[i].editor, pairs.length, liveDocCid(), docOut);
        if (!sk) continue;
        nextMap.set(pairs[i].editor, { rootEl: pairs[i].rootEl, scopeKey: sk });
        if (!convSc && isConv(sk)) {
          convSc = sk;
          if (docOut.cid && docOut.node) { docCid = docOut.cid; docCidNode = typeof WeakRef === 'function' ? new WeakRef(docOut.node) : docOut.node; }
        }
      }
      if (pairs.length === 1 && !convSc && docCid === null) docCid = false;
      var scChg = false, toConv = Boolean(convSc || isConvUrl());
      instances.forEach((inst, ed) => {
        var next = nextMap.get(ed);
        if (!next || next.scopeKey !== inst.scope || ed.isConnected === false) {
          if (next && next.scopeKey !== inst.scope) scChg = true;
          var oldSc = inst.scope, tgtSc = (next && next.scopeKey) || convSc;
          var unmtd = Boolean(!next || ed.isConnected === false), emptyNow = isEdEmpty(ed), hi = activeHomeSI();
          if (hi && hi.scopeKey === oldSc) { if (unmtd) hi.unmounted = true; if (emptyNow) hi.clearedToEmpty = true; }
          var redirOk = isHomeRedir(inst, oldSc, tgtSc, emptyNow) || Boolean(hi && isHome(oldSc) && hi.scopeKey === oldSc &&
            (isConv(tgtSc) || toConv) && (hi.clearedToEmpty || hi.unmounted || emptyNow));
          if (redirOk) { unbindInst(inst, false); delScopeNow(inst, oldSc); }
          else {
            if (hi && hi.scopeKey === oldSc && !unmtd && !emptyNow && !hi.clearedToEmpty) homeSI = null;
            unbindInst(inst, true);
          }
        } else { inst.root = next.rootEl; }
      });
      if (toConv) flushHomeClear(false);
      if (scChg) routeEpoch += 1;
      nextMap.forEach((info, ed) => {
        var cur = instances.get(ed);
        if (!cur) mountInst(info.rootEl, ed, info.scopeKey);
        else if (canLoad(cur, false)) loadDraft(cur);
      });
    }

    function flushAll() { instances.forEach(flushInst); }
    function onVis() { try { if (doc.visibilityState === 'hidden' || doc.hidden === true) flushAll(); } catch {} }
    function clrRouteSched() { CT(routeTimer); routeTimer = 0; if (routeRaf) { try { win.cancelAnimationFrame(routeRaf); } catch {} routeRaf = 0; } }
    function schedRefresh() {
      clrRouteSched();
      routeTimer = T(() => {
        routeTimer = 0;
        if (!destroyed && active) {
          var rf = win && win.requestAnimationFrame;
          if (isFn(rf)) routeRaf = rf(() => { routeRaf = 0; !destroyed && active && refreshTargets(); });
          else refreshTargets();
        }
      }, 30);
    }

    function onRouteChange() {
      instances.forEach((inst) => {
        if (inst.delProbe && inst.delProbe.scope === inst.scope && !inst.disposed && !inst.isApplying && inst.ed && inst.ed.isConnected !== false && isEdEmpty(inst.ed)) {
          delScope(inst, inst.scope);
        }
        clrDelProbe(inst);
      });
      syncEpoch(); flushHomeClear(true); schedRefresh();
    }

    function onHist() { if (!destroyed && active) onRouteChange(); }

    function patchHistory() {
      var H = win && win.history, sym = Symbol.for('agPrism.historyHook');
      if (unsubHistory || !H) return;
      var pFn = H.pushState, rFn = H.replaceState, pOk = isFn(pFn), rOk = isFn(rFn);
      if (!pOk && !rOk) return;
      var hook = win[sym];
      if (!hook || ((!pOk || pFn !== hook.wrapPush) && (!rOk || rFn !== hook.wrapReplace))) {
        hook = { origPush: pOk ? pFn : null, origReplace: rOk ? rFn : null, wrapPush: null, wrapReplace: null, listeners: new Set() };
        var wrap = (o) => o ? function () { var r = o.apply(this, arguments); Array.from(hook.listeners).forEach((f) => { try { f(); } catch {} }); return r; } : null;
        try { if ((hook.wrapPush = wrap(hook.origPush))) H.pushState = hook.wrapPush; if ((hook.wrapReplace = wrap(hook.origReplace))) H.replaceState = hook.wrapReplace; } catch { return; }
        win[sym] = hook;
      }
      hook.listeners.add(onHist);
      unsubHistory = () => {
        hook.listeners.delete(onHist);
        if (!hook.listeners.size) {
          try { if (hook.origPush && H.pushState === hook.wrapPush) H.pushState = hook.origPush; if (hook.origReplace && H.replaceState === hook.wrapReplace) H.replaceState = hook.origReplace; } catch {}
          if (win[sym] === hook) delete win[sym];
        }
      };
    }

    function isRelMut(r) {
      if (!r) return false;
      if (r.type === 'attributes') return true;
      var tg = r.target;
      if (instances.size && readUrl() === lastUrl && tg && isFn(tg.closest) && tg.closest(MUT_IGN_SEL)) {
        for (var i of instances.values()) if (i.ed.isConnected === false || (i.root && i.root.isConnected === false)) return true;
        return false;
      }
      return true;
    }
    function onDocMut(recs) {
      if (Array.isArray(recs) && recs.length && !recs.some(isRelMut)) return;
      if (docCid === false || (Array.isArray(recs) && recs.some((r) => r && r.type === 'attributes'))) clrDocCid();
      schedRefresh();
    }

    function subscribeDom() {
      if (destroyed || domBusUnsub) return;
      var bus = (win && (win.__agPrismDomBus || win.__agDomBus)) || G.__agPrismDomBus || null;
      if (bus && isFn(bus.subscribe)) {
        try {
          domBusUnsub = bus.subscribe('composer-drafts-dom', onDocMut, {
            doc: doc, win: win, priority: 'low', throttleMs: 120, ignoreEditor: true,
            filter: isRelMut,
            observeOptions: { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cascade-id'] },
          });
          return;
        } catch { domBusUnsub = null; }
      }
      var MO = getMO();
      if (!MO) return;
      try {
        var mo = new MO(onDocMut);
        mo.observe((doc.documentElement || doc.body), { childList: true, subtree: true, attributes: true, attributeFilter: ['data-cascade-id'] });
        domBusUnsub = () => { try { mo.disconnect(); } catch {} };
      } catch {}
    }

    function retryPendingLoad() {
      if (destroyed || !active) return 0;
      refreshTargets();
      var n = 0;
      instances.forEach((inst) => { if (canLoad(inst, true)) { n += 1; loadDraft(inst); } });
      return n;
    }

    function start() {
      active = true; lastUrl = readUrl();
      [['pagehide', flushAll], ['beforeunload', flushAll], ['popstate', onRouteChange], ['hashchange', onRouteChange]].forEach((p) => { track(globalCleanups, win, p[0], p[1]); });
      track(globalCleanups, doc, 'visibilitychange', onVis); track(globalCleanups, doc, 'click', onSidebarClick, true);
      subscribeDom(); patchHistory(); refreshTargets();
    }
    function stop() {
      active = false; homeSI = null; clrDocCid();
      instances.forEach((inst) => { unbindInst(inst, true); });
      clrRetries(); flushCleanups(globalCleanups);
      if (domBusUnsub) { try { domBusUnsub(); } catch {} domBusUnsub = null; }
      clrRouteSched();
      if (unsubHistory) { try { unsubHistory(); } catch {} unsubHistory = null; }
    }
    function sync(nextCfg) {
      if (destroyed) return getStatus();
      var cfg = nextCfg || opts.config || null;
      if (cfg && !cfgOn(cfg)) { stop(); return getStatus(); }
      if (!active) start(); else retryPendingLoad();
      return getStatus();
    }
    function getStatus() { return { status: destroyed ? 'destroyed' : (active ? 'active' : 'idle') }; }
    function getDebugState() {
      var keys = []; instances.forEach((inst) => { keys.push(inst.scope); });
      return { destroyed: destroyed, status: getStatus().status, active: active, clientId: clientId, scopeKey: keys[0] || '', scopeKeys: keys, hasTarget: instances.size > 0, instanceCount: instances.size };
    }
    function destroy() {
      if (destroyed) return;
      stop(); destroyed = true; scopeQueues.clear(); if (ownedBridge) ownedBridge.dispose();
    }

    if ((opts.config && cfgOn(opts.config)) || opts.enabled) start();
    return {
      sync: sync, destroy: destroy, retryPendingLoad: retryPendingLoad, getStatus: getStatus, getDebugState: getDebugState,
      refreshTarget: () => { if (!destroyed && active) refreshTargets(); return getDebugState(); },
      __prismCodeHash: '',
    };
  }

  G.__agPrismComposerDraftsFactory = createRuntime;
  if (typeof window !== 'undefined' && window && window !== G) window.__agPrismComposerDraftsFactory = createRuntime;
  if (typeof module === 'object' && module.exports) {
    module.exports = {
      createRuntime: createRuntime, resolveDraftScopeKey: resScope,
      readEditorPlainText: readEd, writeEditorPlainText: writeEd,
      findComposer: dom.findComposer, findComposers: findEds,
      isEmptyText: isEmpty, sanitizeScopeId: dom.sanitizeScopeId,
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this);
