// Obsidian Prism - Ch24 Context Guard (3/3): minimal silent background RPC controller
(function (root, factory) {
  const api = factory(root);
  if (root) root.__agPrismContextGuardFactory = api;
  if (typeof window !== 'undefined' && window && window !== root) window.__agPrismContextGuardFactory = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window, function (globalRoot) {
  'use strict';
  const OWNER_KEY = '__agSessionGuardOwner', STANDALONE_KEY = '__agSessionGuard', OWNER_TAG = 'obsidian-prism';
  const load = (suffix, rel) => globalRoot[`__agPrismContextGuard${suffix}`] || (typeof require === 'function' ? (() => { try { return require(rel); } catch { return null; } })() : null) || null;
  const shieldApi = () => load('Shield', './context-guard-shield.js');
  const i18nApi = () => load('I18n', './context-guard-i18n.js');
  const safe = (fn) => { try { return fn(); } catch { return undefined; } };
  const numOpt = (val, min, def) => (Number.isFinite(Number(val)) ? Math.max(min, Number(val)) : def);

  function createContextGuardController(options = {}) {
    const win = options.win || globalRoot, doc = options.doc || win?.document || null;
    const nowFn = typeof options.now === 'function' ? options.now : () => Date.now();
    const shield = shieldApi() || {}, i18n = i18nApi() || {}, assets = i18n.ASSETS || {};
    const THRESHOLDS = assets.THRESHOLDS || ['off', '75', '80', '85', '90'];
    const COOLDOWN_MS = numOpt(options.cooldownMs, 1000, assets.COOLDOWN_MS || 120000);
    const SETTLE_MS = numOpt(options.settleMs ?? options.countdownMs, 0, assets.SETTLE_MS || 500);
    const VERIFY_POLL_MS = numOpt(options.verifyPollMs, 20, assets.VERIFY_POLL_MS || 900);
    const VERIFY_MAX_MS = numOpt(options.verifyTimeoutMs, 200, assets.VERIFY_MAX_MS || 30000);
    const VERIFY_QUEUED_MAX_MS = numOpt(options.verifyQueuedTimeoutMs, VERIFY_MAX_MS, Math.max(VERIFY_MAX_MS, assets.VERIFY_QUEUED_MAX_MS || 120000));
    const RESULT_HOLD_MS = numOpt(options.resultHoldMs, 50, assets.RESULT_HOLD_MS || 5000);
    const RESULT_DROP_PCT = numOpt(options.resultDropPct, 1, assets.RESULT_DROP_PCT || 8);
    const NOTICE_JITTER_MS = numOpt(options.noticeJitterMs, 200, assets.NOTICE_JITTER_MS || 8000);
    const normThreshold = (raw) => { const str = String(raw ?? '80').trim().toLowerCase(); return THRESHOLDS.includes(str) ? str : '80'; };

    const cfg = {
      enabled: options.enabled !== undefined ? Boolean(options.enabled) : true,
      threshold: normThreshold(options.compactThreshold ?? '80'),
      lang: String(options.lang || 'auto'),
      motionLevel: String(options.motionLevel || 'ultra'),
      performanceMode: String(options.performanceMode || 'balanced'),
    };

    let destroyed = false, blurred = false, pollTimer = null, settleTimer = null, pendingSettle = null;
    let verifyTimer = null, watchScope = null, resultTimer = null, doneInfo = null, rpcInFlight = null;
    let rpcSeq = 0, sampleSeq = 0, navEpoch = 0, phase = 'idle', blockedReason = '', lastError = '';
    let lastObservedCid = '', lastRouteUrl = '', lastSnapshot = null, domBusUnsub = null, pendingManualCid = '';
    const listeners = [], sessionState = new Map(), uiState = { cardSig: '' };
    const domCache = {
      cv: null, ph: null,
      fiber: { dirty: true, cv: null, route: '', domNode: null, propKey: '', cid: '' },
      services: { cv: null, route: '', scannedAt: 0, rootConnected: true, lsRef: null, storeRef: null, agentMgrRef: null },
    };
    const invalidateDom = () => { domCache.cv = domCache.ph = domCache.services.cv = null; domCache.fiber.dirty = true; domCache.services.scannedAt = 0; };
    const readRouteUrl = () => { const loc = win?.location; return loc ? `${loc.pathname || ''}|${loc.search || ''}|${loc.hash || ''}` : ''; };
    lastRouteUrl = readRouteUrl();

    safe(() => { if (!win || !cfg.enabled) return; win[OWNER_KEY] = OWNER_TAG; if (typeof win[STANDALONE_KEY]?.destroy === 'function') win[STANDALONE_KEY].destroy(); });

    const addListener = (target, event, handler, opts) => { if (target?.addEventListener) { target.addEventListener(event, handler, opts); listeners.push(() => target.removeEventListener?.(event, handler, opts)); } };
    const unrefTimer = (timer) => { timer?.unref?.(); return timer; };
    const fail = (reason, extra) => ({ ok: false, reason, ...extra });
    const isHibernated = () => Boolean(blurred || doc?.hidden || doc?.documentElement?.getAttribute?.('data-ag-cs-win-blur') === '1');
    const isCalm = () => !(cfg.performanceMode === 'performance' || cfg.motionLevel === 'off');
    const isOff = () => destroyed || !cfg.enabled, isSleep = () => isOff() || isHibernated();

    const findConvView = (fresh = false) => (!fresh && domCache.cv && domCache.cv.isConnected !== false && domCache.cv.getAttribute?.('data-testid') === 'conversation-view' ? domCache.cv : (domCache.cv = shield.findConvView?.(doc) || null));
    const getPulseHost = (scope = null) => {
      if (!scope && domCache.ph && domCache.ph.isConnected !== false) return domCache.ph;
      const host = shield.getPulseHost?.(doc, scope || findConvView()) || null;
      if (!scope) domCache.ph = host;
      return host;
    };
    const getCidState = (cvArg = null, fresh = false) => shield.cidState?.(cvArg || (() => findConvView(fresh)), win, domCache.fiber, fresh) || { cid: 'default-session', paneCid: '', urlCid: '', cidMismatch: false };
    const detectCascadeId = (cvArg = null, fresh = false) => { const res = shield.detectCascadeIdHelper?.(cvArg ? () => cvArg : () => findConvView(fresh), win, domCache.fiber, fresh); return res === undefined ? 'default-session' : res; };
    const hasPendingApproval = (snap = null, cvArg = null) => Boolean(snap?.pendingApproval === true || options.hasPendingApproval?.() || shield.hasPendingApprovalHelper?.(doc, cvArg || findConvView()));
    const readBusy = (cid, convView, snap = null) =>
      shield.readHostBusyState?.(win, doc, cid, convView, snap, { getHostServices: options.getHostServices, serviceCache: domCache.services, hasPendingApproval: options.hasPendingApproval }) || {
        mainStreaming: Boolean(snap?.streaming), subagentOrTaskBusy: Boolean(snap?.subagentBusy),
        pendingApproval: hasPendingApproval(snap, convView), hostCompacting: Boolean(shield.detectHostCompacting?.(doc, convView)),
      };
    const getSess = (cid) => {
      const key = cid || 'default-session';
      let sess = sessionState.get(key);
      if (!sess) { sess = { inFlight: false, autoSentAtPct: null, lastDoneAfterPct: null, lastAutoSentAtMs: 0, lastCompactedCount: 0, lowDropStreak: 0, lastNoticeCount: 0, lastNativeCompactAtMs: 0, nativeCompactedBaselinePct: null, lastSeenPct: null, noticeJitterAtMs: 0, seenInit: false }; sessionState.set(key, sess); }
      return sess;
    };

    const getStatus = () => {
      if (destroyed) return { status: 'destroyed', state: 'destroyed', labelKey: 'off', tone: '', statusText: '', statusTip: '' };
      if (!cfg.enabled) return { status: 'off', state: 'off', labelKey: 'off', tone: '', statusText: '', statusTip: '' };
      const idx = shield.resolveLocaleIdx?.(cfg.lang, doc, win) ?? 2;
      if (phase === 'idle' && cfg.threshold === 'off') return { status: 'off', state: 'off', labelKey: 'off', tone: '', statusText: '', statusTip: '' };
      if (phase === 'waiting') return { status: 'active', state: 'waiting', labelKey: 'stWaiting', tone: 'wait', statusText: '', statusTip: shield.tCopy?.('stWaitTip', idx) || '' };
      if (phase === 'compacting') return { status: 'active', state: 'compacting', labelKey: 'stCompacting', tone: 'wait', statusText: '', statusTip: '' };
      if (phase === 'queued-ls') return { status: 'active', state: 'queued-ls', labelKey: 'stQueuedLs', tone: 'wait', statusText: '', statusTip: '' };
      if (phase === 'done') {
        const freedLabel = shield.tCopy?.('stFreed', idx) || 'Freed';
        const showRange = doneInfo && Number.isFinite(doneInfo.beforePct) && Number.isFinite(doneInfo.afterPct) && doneInfo.beforePct > doneInfo.afterPct;
        return { status: 'active', state: 'done', labelKey: 'stFreed', tone: 'ok', statusText: showRange ? `${freedLabel} ${doneInfo.beforePct}%\u2192${doneInfo.afterPct}%` : freedLabel, statusTip: '' };
      }
      if (phase === 'error') return { status: 'active', state: 'error', labelKey: 'stFailed', tone: 'warn', statusText: '', statusTip: shield.tCopy?.('stFailedTip', idx) || '' };
      return { status: 'idle', state: 'idle', labelKey: 'stIdle', tone: '', statusText: '', statusTip: '' };
    };

    const detachCardSection = () => { safe(() => uiState.cardSectionEl?.remove?.()); safe(() => uiState.cardStyleEl?.remove?.()); uiState.cardSectionEl = uiState.cardStyleEl = null; uiState.cardSig = ''; };
    const onCardAct = (act) => {
      if (act === 'compact-now') {
        const curCv = findConvView(true);
        const ph = getPulseHost(curCv);
        if (!ph || shield.inSidePanel?.(ph)) return;
        const barCv = ph.closest?.('[data-testid="conversation-view"]');
        if (barCv && curCv && barCv !== curCv) return;
        const targetCid = lastSnapshot?.cascadeId || detectCascadeId(curCv, true);
        const barCid = String(ph.getAttribute?.('data-cascade-id') || ph.getAttribute?.('data-conversation-id') || ph.getAttribute?.('data-ag-prism-cid') || '').trim().toLowerCase();
        const telSnap = safe(() => win?.__agPrismTelemetry?.getSnapshotForBar?.(ph));
        const telCid = String(telSnap?.conversationId || telSnap?.cascadeId || telSnap?.speed?.conversationId || '').trim().toLowerCase();
        if ((barCid && targetCid && barCid !== targetCid) || (telCid && targetCid && telCid !== targetCid)) return;
        const useSnap = lastSnapshot && lastSnapshot.cascadeId === targetCid ? lastSnapshot : null;
        void triggerSilentCompact(targetCid, { expectedEpoch: navEpoch, expectedCv: curCv, snap: useSnap, manual: true });
      } else if (typeof act === 'string' && act.startsWith('th:')) persistThreshold(act.slice(3));
    };
    const renderCardSection = () => {
      if (!shield.renderCardSection) { detachCardSection(); return false; }
      return shield.renderCardSection({ doc, win, cfg, state: uiState, isDestroyed: () => destroyed, getPulseHost, detachCardSection, getStatus, onAct: onCardAct });
    };

    const stopSettle = () => { if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; } pendingSettle = null; };
    const clearVerify = () => { if (verifyTimer) { clearInterval(verifyTimer); verifyTimer = null; } watchScope = null; };
    const clearResult = () => { if (resultTimer) { clearTimeout(resultTimer); resultTimer = null; } doneInfo = null; };
    const toIdle = () => { phase = 'idle'; lastError = ''; clearResult(); renderCardSection(); };
    const toError = (reason) => { stopSettle(); clearVerify(); clearResult(); lastError = String(reason || 'rpc-error'); phase = 'error'; renderCardSection(); };
    const toDone = (beforePct, afterPct) => {
      stopSettle(); clearVerify(); clearResult(); lastError = '';
      doneInfo = { beforePct, afterPct, atMs: nowFn() }; phase = 'done'; renderCardSection();
      resultTimer = unrefTimer(setTimeout(() => { resultTimer = null; if (!destroyed && phase === 'done') toIdle(); }, RESULT_HOLD_MS));
    };
    const clearPendingState = () => { sampleSeq += 1; lastSnapshot = null; blockedReason = ''; pendingManualCid = ''; rpcInFlight = null; stopSettle(); clearVerify(); clearResult(); phase = 'idle'; lastError = ''; renderCardSection(); };
    const syncNavEpoch = () => { const cur = readRouteUrl(); if (cur === lastRouteUrl) return false; lastRouteUrl = cur; navEpoch += 1; invalidateDom(); clearPendingState(); return true; };
    const handleCidChange = (nextCid) => { if (lastObservedCid && nextCid !== lastObservedCid) { navEpoch += 1; invalidateDom(); clearPendingState(); } lastObservedCid = nextCid; };

    const verifyScope = (expectedCid, expectedEpoch, expectedCv, snapObj = lastSnapshot, allowBlur = false) => {
      if (allowBlur ? isOff() : isSleep()) return fail('disabled');
      if (syncNavEpoch() || (expectedEpoch !== undefined && expectedEpoch !== null && navEpoch !== expectedEpoch)) return fail('nav-epoch-changed');
      const curCv = findConvView(true);
      if (expectedCv && (expectedCv.isConnected === false || (curCv && curCv !== expectedCv))) return fail('pane-changed');
      const paneCv = expectedCv || curCv, st = getCidState(paneCv, true);
      if (st.cidMismatch || !st.cid || !expectedCid || st.cid !== expectedCid) return fail('session-changed');
      if (snapObj !== null) {
        if (!snapObj || snapObj.cidMismatch || snapObj.verifiedCid !== true || !snapObj.cascadeId || snapObj.cascadeId !== st.cid) return fail('unverified-cid');
        if (snapObj.navEpoch !== undefined && snapObj.navEpoch !== navEpoch) return fail('nav-epoch-changed');
      }
      return { ok: true, cid: st.cid, epoch: navEpoch, cv: paneCv };
    };

    const checkVerifySample = (snap) => {
      const sc = watchScope;
      if (!sc || isOff() || (phase !== 'compacting' && phase !== 'queued-ls')) return false;
      if (!snap || snap.cidMismatch || snap.cascadeId !== sc.cid || snap.navEpoch !== sc.epoch) return false;
      const pctOk = Number.isFinite(snap.usedPct);
      const hasNotice = (shield.noticeCount?.(sc.cv, doc) || 0) > sc.beforeNoticeCount;
      if (snap.compactedCount > sc.beforeCount || (snap.estimatedAfterCompaction === true && pctOk && snap.usedPct < sc.beforePct) || (hasNotice && pctOk && snap.usedPct < sc.beforePct) || (pctOk && snap.usedPct <= sc.beforePct - RESULT_DROP_PCT)) {
        const sess = getSess(sc.cid);
        sess.lastCompactedCount = Math.max(sess.lastCompactedCount, snap.compactedCount);
        sess.lastNoticeCount = Math.max(sess.lastNoticeCount, shield.noticeCount?.(sc.cv, doc) || 0);
        if (pctOk) {
          sess.lastSeenPct = snap.usedPct;
          sess.lastDoneAfterPct = snap.usedPct;
          const thNow = cfg.threshold === 'off' ? Infinity : Number(cfg.threshold);
          if (Number.isFinite(thNow) && snap.usedPct < thNow) { sess.autoSentAtPct = null; sess.lowDropStreak = 0; }
        }
        toDone(sc.beforePct, pctOk ? snap.usedPct : sc.beforePct);
        return true;
      }
      return false;
    };

    const checkVerifyTimeout = (busyNow = null) => {
      const sc = watchScope;
      if (!sc || isOff()) { clearVerify(); return false; }
      const busy = busyNow || readBusy(sc.cid, sc.cv, lastSnapshot);
      if (busy.subagentOrTaskBusy || busy.mainStreaming) {
        sc.extended = true;
        if (busy.subagentOrTaskBusy && phase !== 'queued-ls') { phase = 'queued-ls'; renderCardSection(); }
      }
      if (nowFn() - sc.startedAt > (sc.backgroundHeld || sc.extended ? VERIFY_QUEUED_MAX_MS : VERIFY_MAX_MS)) { toError('verify-timeout'); return true; }
      return false;
    };

    const startVerify = (cid, epoch, cv, beforePct, beforeCount, backgroundHeld) => {
      stopSettle(); clearVerify(); clearResult();
      watchScope = { cid, epoch, cv, beforePct, beforeCount, beforeNoticeCount: shield.noticeCount?.(cv, doc) || 0, startedAt: nowFn(), backgroundHeld: Boolean(backgroundHeld), extended: Boolean(backgroundHeld) };
      phase = backgroundHeld ? 'queued-ls' : 'compacting'; lastError = ''; renderCardSection();
      verifyTimer = unrefTimer(setInterval(() => {
        const sc = watchScope;
        if (!sc || isOff()) { clearVerify(); return; }
        if (syncNavEpoch() || detectCascadeId(null, true) !== sc.cid) { clearVerify(); toIdle(); return; }
        if (!checkVerifySample(lastSnapshot)) checkVerifyTimeout();
      }, VERIFY_POLL_MS));
    };

    const blockerFromBusy = (busy, noticeJitter = false) => (busy.pendingApproval ? 'pending-approval' : (busy.hostCompacting || noticeJitter) ? 'host-compacting' : busy.mainStreaming ? 'streaming' : '');

    const isNativeGuarded = (sess, pct, nowMs) => {
      const nativeCooldown = Boolean(sess.lastNativeCompactAtMs && nowMs - sess.lastNativeCompactAtMs < COOLDOWN_MS);
      const nativeBaselineHold = sess.nativeCompactedBaselinePct !== null && pct < sess.nativeCompactedBaselinePct + 5;
      if (!nativeCooldown && !nativeBaselineHold && sess.nativeCompactedBaselinePct !== null) sess.nativeCompactedBaselinePct = null;
      return nativeCooldown || nativeBaselineHold;
    };

    const triggerSilentCompact = async (expectedCid = '', txOpts = {}) => {
      const manual = txOpts.manual !== false;
      const cidSt = getCidState(txOpts.expectedCv || findConvView(true), true);
      const sc = verifyScope(expectedCid || cidSt.cid, txOpts.expectedEpoch, txOpts.expectedCv, null, true);
      if (!sc.ok) return fail(sc.reason);
      const sess = getSess(sc.cid);
      if (sess.inFlight || (rpcInFlight && rpcInFlight.cid === sc.cid && rpcInFlight.epoch === sc.epoch)) return fail('busy');
      const busy = readBusy(sc.cid, sc.cv, txOpts.snap || null);
      const blocker = blockerFromBusy(busy);
      if (blocker) {
        blockedReason = blocker;
        stopSettle();
        if (manual) pendingManualCid = sc.cid;
        if (phase !== 'error' || manual) { phase = 'waiting'; renderCardSection(); }
        return fail(blocker);
      }
      if (pendingManualCid === sc.cid) pendingManualCid = '';
      const backgroundHeld = txOpts.backgroundHeld !== undefined ? Boolean(txOpts.backgroundHeld) : busy.subagentOrTaskBusy;
      const snapRef = txOpts.snap || (lastSnapshot?.cascadeId === sc.cid ? lastSnapshot : null);
      const beforePct = Number.isFinite(snapRef?.usedPct) ? snapRef.usedPct : (Number(cfg.threshold) || 80);
      const beforeCount = Number(snapRef?.compactedCount) || 0;
      stopSettle(); clearVerify(); clearResult(); blockedReason = ''; lastError = '';
      const myTx = { seq: ++rpcSeq, cid: sc.cid, epoch: sc.epoch, cv: sc.cv, backgroundHeld };
      sess.inFlight = true;
      if (!manual) sess.lastAutoSentAtMs = nowFn();
      rpcInFlight = myTx; phase = backgroundHeld ? 'queued-ls' : 'compacting'; renderCardSection();
      let res;
      try {
        res = await (shield.sendSilentCompactRpc ? shield.sendSilentCompactRpc(win, doc, sc.cid, sc.cv, { manual, sendSilentCompactRpc: options.sendSilentCompactRpc, getHostServices: options.getHostServices, serviceCache: domCache.services }) : Promise.resolve({ ok: false, reason: 'shield-missing' }));
      } finally {
        sess.inFlight = false;
      }
      if (destroyed || rpcInFlight !== myTx || navEpoch !== myTx.epoch) { if (rpcInFlight === myTx) rpcInFlight = null; return fail('aborted'); }
      rpcInFlight = null;
      if (!manual && res?.reason === 'model-unavailable') {
        sess.lastAutoSentAtMs = 0;
        blockedReason = 'model-unavailable';
        phase = 'waiting';
        renderCardSection();
        return fail('model-unavailable');
      }
      sess.lastAutoSentAtMs = nowFn();
      if (!res?.ok) { toError(res?.reason || 'rpc-error'); return fail(lastError, res?.error ? { error: res.error } : undefined); }
      sess.autoSentAtPct = beforePct;
      if (!verifyScope(sc.cid, sc.epoch, sc.cv, null, true).ok) { toIdle(); return { ok: true, method: res.method || 'rpc', queuedLs: backgroundHeld }; }
      startVerify(sc.cid, sc.epoch, sc.cv, beforePct, beforeCount, backgroundHeld);
      return { ok: true, method: res.method || 'rpc', queuedLs: backgroundHeld };
    };

    const scheduleAutoCompact = (snap, sc, backgroundHeld) => {
      const fire = async () => {
        settleTimer = null;
        const pending = pendingSettle; pendingSettle = null;
        if (destroyed || isSleep() || cfg.threshold === 'off') return;
        const targetCid = pending?.cid || snap.cascadeId;
        const targetEpoch = pending?.epoch ?? sc.epoch;
        const targetCv = pending?.cv || sc.cv;
        const preSc = verifyScope(targetCid, targetEpoch, targetCv, null);
        if (!preSc.ok) { lastSnapshot = null; return; }
        let freshSnap = null;
        if (typeof shield.sampleContextSnapshotHelper === 'function') {
          const cidSt = getCidState(preSc.cv, false);
          const mySeq = ++sampleSeq;
          freshSnap = await Promise.resolve(shield.sampleContextSnapshotHelper({
            doc, win, options, navEpoch: preSc.epoch, convView: preSc.cv,
            cid: preSc.cid, urlCid: cidSt.urlCid, paneCid: cidSt.paneCid, cidMismatch: cidSt.cidMismatch,
            fiberCache: domCache.fiber, routeKey: readRouteUrl(),
          }));
          if (mySeq !== sampleSeq || destroyed || isSleep() || cfg.threshold === 'off') return;
        } else {
          const curSnap = lastSnapshot && lastSnapshot.cascadeId === targetCid && lastSnapshot.verifiedCid === true ? lastSnapshot : null;
          freshSnap = curSnap || pending?.snap || snap;
        }
        if (!freshSnap || freshSnap.cidMismatch || freshSnap.verifiedCid !== true || !Number.isFinite(freshSnap.usedPct)) {
          lastSnapshot = null;
          if (phase === 'waiting') { phase = 'idle'; renderCardSection(); }
          return;
        }
        const postSc = verifyScope(targetCid, targetEpoch, targetCv, freshSnap);
        if (!postSc.ok) { lastSnapshot = null; return; }
        lastSnapshot = freshSnap;
        const nowMs = nowFn(), thNum = cfg.threshold === 'off' ? Infinity : Number(cfg.threshold), sess = getSess(postSc.cid);
        const prevSeenPct = sess.lastSeenPct, curNoticeCount = shield.noticeCount?.(postSc.cv, doc) || 0;
        const countUp = freshSnap.compactedCount > sess.lastCompactedCount;
        const noticeDrop = curNoticeCount > sess.lastNoticeCount && prevSeenPct !== null && freshSnap.usedPct < prevSeenPct;
        const estAfterDrop = freshSnap.estimatedAfterCompaction === true && Number.isFinite(prevSeenPct) && prevSeenPct - freshSnap.usedPct >= 5;
        if (countUp || noticeDrop || estAfterDrop) {
          sess.lastCompactedCount = Math.max(sess.lastCompactedCount, freshSnap.compactedCount);
          sess.lastNoticeCount = Math.max(sess.lastNoticeCount, curNoticeCount);
          sess.noticeJitterAtMs = 0; sess.lastNativeCompactAtMs = nowMs; sess.nativeCompactedBaselinePct = freshSnap.usedPct;
          sess.autoSentAtPct = null; sess.lowDropStreak = 0; blockedReason = ''; sess.lastSeenPct = freshSnap.usedPct;
          if (Number.isFinite(prevSeenPct) && prevSeenPct - freshSnap.usedPct >= 5) { toDone(prevSeenPct, freshSnap.usedPct); return; }
          if (phase === 'waiting' || phase === 'error') { phase = 'idle'; lastError = ''; }
          renderCardSection();
          return;
        }
        let noticeJitter = false;
        if (curNoticeCount > sess.lastNoticeCount) {
          if (!sess.noticeJitterAtMs) sess.noticeJitterAtMs = nowMs;
          if (nowMs - sess.noticeJitterAtMs < NOTICE_JITTER_MS) noticeJitter = true;
          else { sess.lastNoticeCount = curNoticeCount; sess.noticeJitterAtMs = 0; }
        } else sess.noticeJitterAtMs = 0;
        sess.lastSeenPct = freshSnap.usedPct;
        const nativeGuard = isNativeGuarded(sess, freshSnap.usedPct, nowMs);
        const reboundHold = sess.lastDoneAfterPct !== null && freshSnap.usedPct < sess.lastDoneAfterPct + 5 && sess.lastAutoSentAtMs && nowMs - sess.lastAutoSentAtMs < COOLDOWN_MS;
        if (nativeGuard || reboundHold || freshSnap.usedPct < thNum || sess.inFlight || sess.autoSentAtPct !== null || Boolean(sess.lastAutoSentAtMs && nowMs - sess.lastAutoSentAtMs < COOLDOWN_MS)) {
          if (phase === 'waiting') { phase = 'idle'; renderCardSection(); }
          return;
        }
        const postBusy = readBusy(postSc.cid, postSc.cv, freshSnap);
        const blocker = blockerFromBusy(postBusy, noticeJitter);
        if (blocker) { blockedReason = blocker; phase = 'waiting'; renderCardSection(); return; }
        void triggerSilentCompact(postSc.cid, { expectedEpoch: postSc.epoch, expectedCv: postSc.cv, backgroundHeld: postBusy.subagentOrTaskBusy, snap: freshSnap, manual: false });
      };
      if (SETTLE_MS === 0) { void fire(); return; }
      if (pendingSettle && pendingSettle.cid === snap.cascadeId && pendingSettle.epoch === sc.epoch) { pendingSettle.snap = snap; pendingSettle.backgroundHeld = backgroundHeld; return; }
      stopSettle(); pendingSettle = { cid: snap.cascadeId, epoch: sc.epoch, cv: sc.cv, snap, backgroundHeld };
      settleTimer = unrefTimer(setTimeout(() => { void fire(); }, SETTLE_MS));
    };

    const persistThreshold = (nextVal) => {
      const norm = normThreshold(nextVal); cfg.threshold = norm;
      const cid = lastSnapshot?.cascadeId || detectCascadeId();
      if (cid) getSess(cid).autoSentAtPct = null;
      if (norm === 'off') { stopSettle(); if (phase === 'waiting') phase = 'idle'; }
      safe(() => win?.__agPrismSetting?.(JSON.stringify({ key: 'compactThreshold', value: norm })));
      safe(() => { const st = (win?.__agPrism || globalRoot?.__agPrism)?.getState?.(); if (st?.cfg) st.cfg.compactThreshold = norm; });
      if (isSleep()) renderCardSection(); else void evaluateNow();
    };

    // Opt4 read/write separation: collect all layout/DOM/Fiber reads strictly before writing #context-card
    const evaluateNow = async () => {
      if (isSleep()) return lastSnapshot;
      syncNavEpoch();
      const convView = findConvView(true), preCid = getCidState(convView, false);
      if (preCid.cidMismatch) { if (lastObservedCid) { lastObservedCid = ''; clearPendingState(); } return { cascadeId: '', verifiedCid: false, cidMismatch: true, usedFraction: null, usedPct: null, navEpoch, convView }; }
      handleCidChange(preCid.cid);
      const mySeq = ++sampleSeq;
      const snap = await Promise.resolve(shield.sampleContextSnapshotHelper?.({ doc, win, options, navEpoch, convView, cid: preCid.cid || 'default-session', urlCid: preCid.urlCid, paneCid: preCid.paneCid, cidMismatch: preCid.cidMismatch, fiberCache: domCache.fiber, routeKey: readRouteUrl() }) || null);
      if (mySeq !== sampleSeq || isSleep()) return lastSnapshot;
      if (syncNavEpoch()) return null;
      const postCv = findConvView(true), postCid = getCidState(postCv, true);
      if (!snap || snap.cidMismatch || snap.verifiedCid !== true || !Number.isFinite(snap.usedPct) || postCid.cidMismatch) { lastSnapshot = null; blockedReason = ''; stopSettle(); renderCardSection(); return snap; }
      if (!snap.cascadeId || !postCid.cid || snap.cascadeId !== postCid.cid || (convView && postCv && postCv !== convView) || snap.navEpoch !== navEpoch) { lastSnapshot = null; blockedReason = ''; stopSettle(); renderCardSection(); return null; }
      const prevCid = lastSnapshot?.cascadeId || ''; lastSnapshot = snap;
      if (prevCid && snap.cascadeId !== prevCid) { stopSettle(); clearVerify(); clearResult(); phase = 'idle'; }
      const nowMs = nowFn();
      if (phase === 'done' && doneInfo && nowMs - doneInfo.atMs >= RESULT_HOLD_MS) { clearResult(); phase = 'idle'; }
      const sess = getSess(snap.cascadeId), thNum = cfg.threshold === 'off' ? Infinity : Number(cfg.threshold);
      const hasManualPending = pendingManualCid === snap.cascadeId;
      const idleLowBypass = (cfg.threshold === 'off' || (snap.usedPct < thNum && phase === 'idle')) && !watchScope && sess.seenInit && !hasManualPending && !snap.estimatedAfterCompaction && snap.compactedCount <= sess.lastCompactedCount;
      if (idleLowBypass) {
        blockedReason = ''; stopSettle();
        sess.lastSeenPct = snap.usedPct;
        sess.lowDropStreak = Number.isFinite(thNum) && snap.usedPct < thNum ? sess.lowDropStreak + 1 : 0;
        if (sess.lowDropStreak >= 2 || (sess.lastDoneAfterPct !== null && snap.usedPct < thNum)) { sess.autoSentAtPct = null; sess.lowDropStreak = 0; }
        if (phase === 'error' && !(sess.lastAutoSentAtMs && nowMs - sess.lastAutoSentAtMs < COOLDOWN_MS)) { phase = 'idle'; lastError = ''; }
        renderCardSection(); return snap;
      }
      const curNoticeCount = shield.noticeCount?.(postCv, doc) || 0, busy = readBusy(snap.cascadeId, postCv, snap);
      if (!sess.seenInit) { sess.seenInit = true; sess.lastCompactedCount = Math.max(sess.lastCompactedCount, snap.compactedCount); sess.lastNoticeCount = curNoticeCount; sess.lastSeenPct = snap.usedPct; }
      const prevSeenPct = sess.lastSeenPct, isBelowTh = Number.isFinite(thNum) && snap.usedPct < thNum;
      sess.lowDropStreak = isBelowTh ? sess.lowDropStreak + 1 : 0;

      if (phase === 'compacting' || phase === 'queued-ls') {
        if (watchScope) {
          sess.lastCompactedCount = Math.max(sess.lastCompactedCount, snap.compactedCount);
          sess.lastNoticeCount = Math.max(sess.lastNoticeCount, curNoticeCount);
          sess.lastSeenPct = snap.usedPct;
          if (isBelowTh && sess.lowDropStreak >= 2) { sess.autoSentAtPct = null; sess.lowDropStreak = 0; }
          if (!checkVerifySample(snap) && !checkVerifyTimeout(busy)) renderCardSection();
          return snap;
        }
        renderCardSection(); return snap;
      }
      if (phase === 'done' || sess.inFlight || rpcInFlight) { sess.lastSeenPct = snap.usedPct; renderCardSection(); return snap; }

      if (hasManualPending) {
        const manBlocker = blockerFromBusy(busy);
        if (!manBlocker) {
          pendingManualCid = '';
          blockedReason = '';
          renderCardSection();
          void triggerSilentCompact(snap.cascadeId, { expectedEpoch: navEpoch, expectedCv: postCv, backgroundHeld: busy.subagentOrTaskBusy, snap, manual: true });
          return snap;
        }
        blockedReason = manBlocker; phase = 'waiting'; sess.lastSeenPct = snap.usedPct; renderCardSection(); return snap;
      }
      if (cfg.threshold === 'off') { blockedReason = ''; stopSettle(); if (phase === 'waiting') phase = 'idle'; sess.lastSeenPct = snap.usedPct; renderCardSection(); return snap; }

      // Native host self-compaction 3-case guard (incl. estimatedAfterCompaction sudden drop)
      const countUp = snap.compactedCount > sess.lastCompactedCount;
      const noticeDrop = curNoticeCount > sess.lastNoticeCount && prevSeenPct !== null && snap.usedPct < prevSeenPct;
      const estAfterDrop = snap.estimatedAfterCompaction === true && Number.isFinite(prevSeenPct) && prevSeenPct - snap.usedPct >= 5;
      if (countUp || noticeDrop || estAfterDrop) {
        sess.lastCompactedCount = Math.max(sess.lastCompactedCount, snap.compactedCount);
        sess.lastNoticeCount = Math.max(sess.lastNoticeCount, curNoticeCount);
        sess.noticeJitterAtMs = 0; sess.lastNativeCompactAtMs = nowMs; sess.nativeCompactedBaselinePct = snap.usedPct;
        sess.autoSentAtPct = null; sess.lowDropStreak = 0; blockedReason = ''; stopSettle(); sess.lastSeenPct = snap.usedPct;
        if (Number.isFinite(prevSeenPct) && prevSeenPct - snap.usedPct >= 5) { toDone(prevSeenPct, snap.usedPct); return snap; }
        if (phase === 'waiting' || phase === 'error') { phase = 'idle'; lastError = ''; }
        renderCardSection(); return snap;
      }
      let noticeJitter = false;
      if (curNoticeCount > sess.lastNoticeCount) {
        if (!sess.noticeJitterAtMs) sess.noticeJitterAtMs = nowMs;
        if (nowMs - sess.noticeJitterAtMs < NOTICE_JITTER_MS) noticeJitter = true;
        else { sess.lastNoticeCount = curNoticeCount; sess.noticeJitterAtMs = 0; }
      } else sess.noticeJitterAtMs = 0;
      sess.lastSeenPct = snap.usedPct;
      if (isBelowTh && sess.lowDropStreak >= 2) { sess.autoSentAtPct = null; sess.lowDropStreak = 0; }

      const nativeGuard = isNativeGuarded(sess, snap.usedPct, nowMs);
      const blocker = blockerFromBusy(busy, noticeJitter);
      if (blocker) { blockedReason = blocker; stopSettle(); if (snap.usedPct >= thNum && !nativeGuard && phase !== 'error') phase = 'waiting'; else if (phase === 'waiting') phase = 'idle'; renderCardSection(); return snap; }
      blockedReason = '';
      const reboundHold = sess.lastDoneAfterPct !== null && snap.usedPct < sess.lastDoneAfterPct + 5 && sess.lastAutoSentAtMs && nowMs - sess.lastAutoSentAtMs < COOLDOWN_MS;
      if (nativeGuard || reboundHold || snap.usedPct < thNum || sess.autoSentAtPct !== null || Boolean(sess.lastAutoSentAtMs && nowMs - sess.lastAutoSentAtMs < COOLDOWN_MS)) {
        stopSettle(); if (phase === 'waiting') phase = 'idle';
        if (snap.usedPct < thNum && phase === 'error' && !(sess.lastAutoSentAtMs && nowMs - sess.lastAutoSentAtMs < COOLDOWN_MS)) { phase = 'idle'; lastError = ''; }
        renderCardSection(); return snap;
      }
      if (phase === 'waiting' || phase === 'error') { phase = 'idle'; lastError = ''; }
      renderCardSection();
      scheduleAutoCompact(snap, { epoch: navEpoch, cv: postCv }, busy.subagentOrTaskBusy);
      return snap;
    };

    const onWinBlur = () => { blurred = true; stopPoll(); stopSettle(); };
    const onWinFocus = () => { blurred = false; void evaluateNow(); startPoll(); };
    const onVisChange = () => { if (doc?.hidden) { stopPoll(); stopSettle(); } else onWinFocus(); };
    const onRouteChange = () => {
      if (isSleep()) return; invalidateDom();
      const urlChanged = syncNavEpoch(), st = getCidState(findConvView(true), true);
      if (urlChanged || st.cidMismatch || st.cid !== lastObservedCid || !lastSnapshot) { if (st.cidMismatch) { lastObservedCid = ''; clearPendingState(); } else handleCidChange(st.cid); void evaluateNow(); }
    };
    const unsubNav = shield.hookHistoryNav?.(win, onRouteChange); if (unsubNav) listeners.push(unsubNav);
    addListener(win, 'blur', onWinBlur); addListener(win, 'focus', onWinFocus); addListener(win, 'popstate', onRouteChange); addListener(win, 'hashchange', onRouteChange); addListener(doc, 'visibilitychange', onVisChange);

    const unsubDomBus = () => { if (domBusUnsub) { safe(domBusUnsub); domBusUnsub = null; } };
    const subDomBus = () => {
      if (isOff() || options.autoObserve === false || domBusUnsub) return;
      const bus = win?.__agPrismDomBus || globalRoot?.__agPrismDomBus || win?.__agDomBus || globalRoot?.__agDomBus;
      domBusUnsub = shield.mountBus?.(doc, win, bus, { isSleep, hasCard: () => Boolean(uiState.cardSectionEl && uiState.cardSectionEl.isConnected !== false), onInv: invalidateDom, onRoute: onRouteChange, onRender: renderCardSection }) || null;
    };
    const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
    const startPoll = () => { stopPoll(); if (!isOff() && options.autoPoll !== false && !isHibernated()) pollTimer = unrefTimer(setInterval(() => { if (isSleep()) { stopPoll(); stopSettle(); } else void evaluateNow(); }, numOpt(options.pollIntervalMs, 500, 3000))); };
    const applyReducedAttr = () => { const rootEl = doc?.documentElement; if (rootEl) { if (!isCalm()) rootEl.setAttribute?.('data-cg-reduced', '1'); else rootEl.removeAttribute?.('data-cg-reduced'); } };
    const teardown = () => { stopPoll(); stopSettle(); clearVerify(); clearResult(); rpcInFlight = null; detachCardSection(); unsubDomBus(); };
    const sync = (next = {}) => {
      if (destroyed) return;
      if (next.enabled !== undefined) cfg.enabled = Boolean(next.enabled);
      if (next.compactThreshold !== undefined) cfg.threshold = normThreshold(next.compactThreshold);
      if (next.lang !== undefined) cfg.lang = String(next.lang || 'auto');
      if (next.motionLevel !== undefined) cfg.motionLevel = String(next.motionLevel || 'ultra');
      if (next.performanceMode !== undefined) cfg.performanceMode = String(next.performanceMode || 'balanced');
      safe(applyReducedAttr);
      if (!cfg.enabled) { teardown(); phase = 'idle'; lastError = ''; return; }
      renderCardSection(); subDomBus(); startPoll(); if (options.autoPoll !== false) void evaluateNow();
    };
    const destroy = () => {
      if (destroyed) return; destroyed = true; teardown();
      safe(() => doc?.documentElement?.removeAttribute?.('data-cg-reduced'));
      while (listeners.length) safe(() => listeners.pop()());
      sessionState.clear();
      safe(() => { if (win && win[OWNER_KEY] === OWNER_TAG) delete win[OWNER_KEY]; });
    };
    const getDebugState = () => {
      const cid = lastSnapshot?.cascadeId || detectCascadeId();
      return { destroyed, enabled: cfg.enabled, threshold: cfg.threshold, lang: cfg.lang, cardMounted: Boolean(uiState.cardSectionEl && uiState.cardSectionEl.isConnected !== false), domBusSubscribed: Boolean(domBusUnsub), phase, blockedReason, lastError, backgroundHeld: Boolean(watchScope?.backgroundHeld), autoSentAtPct: cid ? (sessionState.get(cid)?.autoSentAtPct ?? null) : null, lastSnapshot: lastSnapshot ? { ...lastSnapshot } : null };
    };

    safe(applyReducedAttr);
    if (cfg.enabled) { renderCardSection(); subDomBus(); startPoll(); if (options.autoPoll !== false) void evaluateNow(); }
    return { sync, evaluateNow, triggerSilentCompact, hasPendingApproval, renderCardSection, getStatus, getDebugState, destroy };
  }

  return { THRESHOLDS: shieldApi()?.THRESHOLDS, COPY: i18nApi()?.COPY || {}, createContextGuardController };
});
