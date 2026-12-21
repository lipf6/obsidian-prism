// 桌宠羁绊等级与 18 项互动图鉴核心状态存储（0 外部依赖，0 innerHTML，严格 0fps 静止，支持守护进程磁盘持久化）
(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') {
    root.__agPrismMascotBond = api;
    try { if (root.window && root.window !== root) root.window.__agPrismMascotBond = api; } catch {}
  }
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : this, function (G) {
  'use strict';

  const STORAGE_KEY = 'ag-prism:mascot-bond-v1';
  const CHROMA_KEY = '__op_chroma_v1';
  const EVENT_NAME = 'ag-prism:mascot-bond-updated';
  const PET_SPECIES = Object.freeze(['clawd', 'cat', 'dragon', 'whale']);
  const PET_SET = new Set(PET_SPECIES);
  const { isFinite: isFin } = Number;
  const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
  const isFn = (val) => typeof val === 'function';
  const isObj = (val) => Boolean(val && typeof val === 'object' && !Array.isArray(val));

  const BOND_LEVELS = Object.freeze(
    [0, 30, 90, 200, 360].map((minXp, idx) => Object.freeze({ lv: idx + 1, minXp, titleKey: `mascotBondLv${idx + 1}` }))
  );

  const entry = (id, cat, xp, cdMs, extra = null) =>
    Object.freeze({ id, cat, xp, cdMs, titleKey: `mc_${id}_t`, hintKey: `mc_${id}_h`, ...(extra || {}) });

  const CODEX_CATALOG = Object.freeze([
    entry('poke', 'direct', 4, 2500), entry('pet', 'direct', 6, 4000),
    entry('feed_donut', 'direct', 12, 8000), entry('feed_coffee', 'direct', 12, 8000),
    entry('sleep_wake', 'direct', 5, 5000), entry('tower_stack', 'direct', 10, 12000),
    entry('toss_angry', 'direct', 3, 10000),
    entry('chroma_cat', 'direct', 15, 30000, { secret: true, species: Object.freeze(['cat']) }),
    entry('typing_punct', 'workflow', 3, 8000), entry('send_salute', 'workflow', 4, 5000),
    entry('slash_theater', 'workflow', 8, 10000), entry('camp_handoff', 'workflow', 4, 6000),
    entry('code_copied', 'workflow', 5, 8000), entry('ripple_gaze', 'workflow', 3, 12000),
    entry('task_complete', 'ecosystem', 8, 15000), entry('files_changed', 'ecosystem', 5, 12000),
    entry('drag_social', 'ecosystem', 6, 15000), entry('mini_crabs', 'ecosystem', 10, 30000),
  ]);
  const CODEX_BY_ID = Object.fromEntries(CODEX_CATALOG.map((item) => [item.id, item]));

  const normalizeSpecies = (sp) => (typeof sp !== 'string' ? null : sp === 'crab' ? 'clawd' : PET_SET.has(sp) ? sp : null);
  const filterSpecies = (list, allowed) =>
    Array.isArray(list) ? [...new Set(list.map(normalizeSpecies).filter((sp) => sp && (!allowed || allowed.includes(sp))))] : [];

  function resolveBondLevel(xp) {
    const val = isFin(Number(xp)) ? Math.max(0, Number(xp)) : 0;
    let idx = 0;
    for (let i = 1; i < BOND_LEVELS.length; i++) if (val >= BOND_LEVELS[i].minXp) idx = i;
    const cur = BOND_LEVELS[idx], nxt = BOND_LEVELS[idx + 1] || null;
    const progress = nxt ? Math.max(0, Math.min(1, (val - cur.minXp) / (nxt.minXp - cur.minXp))) : 1;
    return { lv: cur.lv, titleKey: cur.titleKey, minXp: cur.minXp, nextMinXp: nxt ? nxt.minXp : null, xp: val, progress };
  }

  function resolveStorage(winOrStorage, opts) {
    if (opts && opts.storage !== undefined) return opts.storage;
    try {
      return isFn(winOrStorage?.getItem)
        ? winOrStorage
        : (winOrStorage?.localStorage || G?.localStorage || (typeof localStorage !== 'undefined' ? localStorage : null));
    } catch {
      return null;
    }
  }

  const emptyRaw = () => ({ v: 1, pets: { clawd: { xp: 0 }, cat: { xp: 0 }, dragon: { xp: 0 }, whale: { xp: 0 } }, codex: {} });

  function copyChroma(dst, src) {
    if (typeof src?.chroma !== 'boolean') return dst;
    dst.chroma = src.chroma;
    const ts = Number(src.chromaUpdatedAt);
    if (isFin(ts) && ts > 0) dst.chromaUpdatedAt = Math.floor(ts);
    else delete dst.chromaUpdatedAt;
    return dst;
  }

  function pickChroma(a, b) {
    const hasA = typeof a?.chroma === 'boolean', hasB = typeof b?.chroma === 'boolean';
    if (!hasA && !hasB) return null;
    return hasA && hasB ? ((b.chromaUpdatedAt || 0) >= (a.chromaUpdatedAt || 0) ? b : a) : (hasB ? b : a);
  }

  function sanitizeSnapshot(parsed, withChroma = true) {
    const base = emptyRaw();
    if (!isObj(parsed)) return base;
    for (const sp of PET_SPECIES) {
      const xp = Number(parsed.pets?.[sp]?.xp);
      if (isFin(xp) && xp > 0) base.pets[sp].xp = Math.floor(xp);
    }
    if (isObj(parsed.codex)) {
      for (const spec of CODEX_CATALOG) {
        if (!hasOwn(parsed.codex, spec.id)) continue;
        const rec = parsed.codex[spec.id];
        if (!isObj(rec)) continue;
        const nRaw = Number(rec.n), n = isFin(nRaw) && nRaw > 0 ? Math.floor(nRaw) : 0;
        const p = filterSpecies(rec.p, spec.species);
        if (n > 0 || p.length > 0) base.codex[spec.id] = { n, p };
      }
    }
    return withChroma ? copyChroma(base, parsed) : base;
  }

  function parseRaw(st) {
    try {
      const raw = st?.getItem?.(STORAGE_KEY);
      const parsed = typeof raw === 'string' && raw ? JSON.parse(raw) : null;
      const base = parsed && parsed.v === 1 ? sanitizeSnapshot(parsed) : emptyRaw();
      if (st?.getItem?.(CHROMA_KEY) === '1' && base.chroma === undefined) base.chroma = true;
      return base;
    } catch {
      return emptyRaw();
    }
  }

  function mergeSnapshots(aRaw, bRaw) {
    const a = sanitizeSnapshot(aRaw), b = sanitizeSnapshot(bRaw), out = emptyRaw();
    for (const sp of PET_SPECIES) out.pets[sp].xp = Math.max(a.pets[sp].xp, b.pets[sp].xp);
    for (const spec of CODEX_CATALOG) {
      const ca = a.codex[spec.id], cb = b.codex[spec.id];
      if (!ca && !cb) continue;
      const n = Math.max(ca?.n || 0, cb?.n || 0);
      const p = [...new Set([...(ca?.p || []), ...(cb?.p || [])])];
      if (n > 0 || p.length > 0) out.codex[spec.id] = { n, p };
    }
    return copyChroma(out, pickChroma(a, b));
  }

  const cloneSnapshot = (state, withChroma = false) => sanitizeSnapshot(state, withChroma);

  const LIVE_STORES = typeof WeakMap === 'function' ? new WeakMap() : null;
  const HYDRATED_WINS = typeof WeakSet === 'function' ? new WeakSet() : null;
  const HYDRATE_TIMERS = new Set();

  function mergeDeltasInto(base, deltas) {
    for (const delta of deltas) {
      for (const sp of Object.keys(delta.pets)) if (base.pets[sp]) base.pets[sp].xp += delta.pets[sp];
      for (const id of Object.keys(delta.codex)) {
        const rec = delta.codex[id], tgt = base.codex[id] || (base.codex[id] = { n: 0, p: [] });
        tgt.n += rec.n;
        for (const sp of rec.p) if (!tgt.p.includes(sp)) tgt.p.push(sp);
      }
    }
    return base;
  }

  function getDockBridge(win, opts) {
    const bridge = win?.__agPrismDockBridge || (!opts?.storage ? G?.__agPrismDockBridge : null);
    return bridge && isFn(bridge.call) ? bridge : null;
  }

  const hasProgress = (snap) => Boolean(
    snap && (PET_SPECIES.some((sp) => (snap.pets?.[sp]?.xp || 0) > 0) || Object.keys(snap.codex || {}).length > 0 || typeof snap.chroma === 'boolean')
  );

  function syncDisk(win, snap, opts) {
    const bridge = getDockBridge(win, opts);
    if (!bridge) return;
    try {
      const promise = bridge.call('mascot-bond-sync', { snapshot: snap });
      if (isFn(promise?.catch)) promise.catch(() => {});
    } catch {}
  }

  function emitBondEvent(win, detail) {
    try {
      const CEv = win?.CustomEvent || (typeof CustomEvent === 'function' ? CustomEvent : null);
      if (CEv && isFn(win?.dispatchEvent)) win.dispatchEvent(new CEv(EVENT_NAME, { detail }));
    } catch {}
  }

  function hydrateFromDisk(win, opts = {}) {
    const targetWin = win || (typeof window !== 'undefined' ? window : G);
    if (!targetWin || typeof targetWin !== 'object') return Promise.resolve({ ok: false, status: 'no-window' });
    if (!opts.force && HYDRATED_WINS?.has(targetWin)) return Promise.resolve({ ok: true, cached: true });
    const bridge = getDockBridge(targetWin, opts);
    if (!bridge) {
      const attempt = Number(opts._attempt) || 0;
      const hasDockCall = isFn(targetWin.__agPrismDockCall || (!opts.storage ? G?.__agPrismDockCall : null));
      if (opts.retry !== false && attempt < 20 && hasDockCall && typeof setTimeout === 'function') {
        const tid = setTimeout(() => { HYDRATE_TIMERS.delete(tid); hydrateFromDisk(targetWin, { ...opts, _attempt: attempt + 1 }); }, 250);
        if (isFn(tid?.unref)) tid.unref();
        HYDRATE_TIMERS.add(tid);
      }
      return Promise.resolve({ ok: false, status: 'bridge-pending' });
    }
    HYDRATED_WINS?.add(targetWin);
    return Promise.resolve()
      .then(() => bridge.call('mascot-bond-load', {}))
      .then((res) => {
        if (!res || res.ok !== true || !res.snapshot) { HYDRATED_WINS?.delete(targetWin); return { ok: false, status: 'load-failed' }; }
        const st = resolveStorage(targetWin, opts);
        const diskSnap = sanitizeSnapshot(res.snapshot), merged = mergeSnapshots(diskSnap, parseRaw(st));
        const active = st && LIVE_STORES ? LIVE_STORES.get(st) : null;
        if (active?.size) {
          mergeDeltasInto(merged, [...active].map((store) => store.getDeltas()));
          for (const store of active) copyChroma(merged, pickChroma(merged, store.getChroma()));
        }
        const pubSnap = cloneSnapshot(merged, false), diskPayload = cloneSnapshot(merged, true);
        try {
          st?.setItem?.(STORAGE_KEY, JSON.stringify(pubSnap));
          if (merged.chroma === true) st?.setItem?.(CHROMA_KEY, '1');
          else if (merged.chroma === false) st?.removeItem?.(CHROMA_KEY);
        } catch {}
        if (active) for (const store of active) store.adoptHydrated(merged);
        emitBondEvent(targetWin, { ok: true, hydrated: true, snapshot: pubSnap });
        if ((!res.exists && hasProgress(diskPayload)) || JSON.stringify(cloneSnapshot(diskSnap, true)) !== JSON.stringify(diskPayload)) {
          syncDisk(targetWin, diskPayload, opts);
        }
        return { ok: true, hydrated: true, snapshot: pubSnap };
      })
      .catch(() => { HYDRATED_WINS?.delete(targetWin); return { ok: false, status: 'load-error' }; });
  }

  function readSnapshot(win, opts) {
    const st = resolveStorage(win, opts), base = parseRaw(st);
    const active = st && LIVE_STORES ? LIVE_STORES.get(st) : null;
    if (active?.size) mergeDeltasInto(base, [...active].map((store) => store.getDeltas()));
    return cloneSnapshot(base);
  }

  function createBondStore(win, opts = {}) {
    const st = resolveStorage(win, opts), doc = opts.document || win?.document || null;
    const getNow = isFn(opts.nowFn) ? opts.nowFn : () => Date.now();
    let state = parseRaw(st), dirty = false, saveTimer = 0, disposed = false;
    const deltaPets = Object.create(null), deltaCodex = Object.create(null), lastByKey = new Map();
    const chromaState = copyChroma({}, state);

    const resetDeltas = () => { for (const k in deltaPets) delete deltaPets[k]; for (const k in deltaCodex) delete deltaCodex[k]; };
    const clearTimer = (id) => { if (id) try { clearTimeout(id); } catch {} return 0; };
    const getDeltas = () => ({ pets: deltaPets, codex: deltaCodex });
    const adoptHydrated = (snap) => {
      if (disposed) return;
      state = sanitizeSnapshot(snap); resetDeltas(); dirty = false; saveTimer = clearTimer(saveTimer); copyChroma(chromaState, snap);
    };
    const regEntry = { getDeltas, getChroma: () => chromaState, adoptHydrated };
    if (st && LIVE_STORES) (LIVE_STORES.get(st) || LIVE_STORES.set(st, new Set()).get(st)).add(regEntry);

    const writeNow = () => {
      try {
        state = mergeDeltasInto(parseRaw(st), [getDeltas()]);
        resetDeltas();
        try { st?.setItem?.(STORAGE_KEY, JSON.stringify(cloneSnapshot(state))); } catch {}
        if (opts.syncDisk !== false) syncDisk(win, copyChroma(cloneSnapshot(state), pickChroma(state, chromaState)), opts);
      } catch {}
    };
    const flush = () => { saveTimer = clearTimer(saveTimer); if (!dirty) return false; dirty = false; writeNow(); return true; };
    const scheduleSave = () => {
      dirty = true; saveTimer = clearTimer(saveTimer);
      if (typeof setTimeout === 'function') {
        saveTimer = setTimeout(() => { saveTimer = 0; if (dirty) { dirty = false; writeNow(); } }, 2500);
        if (isFn(saveTimer?.unref)) saveTimer.unref();
      }
    };
    const setChroma = (on) => { if (!disposed) { chromaState.chroma = Boolean(on); chromaState.chromaUpdatedAt = Date.now(); } };
    const getSnapshot = () => cloneSnapshot(
      Object.keys(deltaPets).length || Object.keys(deltaCodex).length ? mergeDeltasInto(parseRaw(st), [getDeltas()]) : state
    );

    const record = (entryId, speciesOrList = [], nowMs) => {
      const item = hasOwn(CODEX_BY_ID, entryId) ? CODEX_BY_ID[entryId] : null;
      if (!item || disposed) return { ok: false, entryId, xpGained: 0, discoveredNew: false, leveledUpSpecies: [], grantedBySpecies: {} };
      const tNow = nowMs !== undefined && isFin(Number(nowMs)) ? Number(nowMs) : getNow();
      const rec = state.codex[entryId] || (state.codex[entryId] = { n: 0, p: [] });
      const dRec = deltaCodex[entryId] || (deltaCodex[entryId] = { n: 0, p: [] });
      const wasDiscovered = rec.n > 0 || rec.p.length > 0;
      rec.n += 1; dRec.n += 1;
      const list = Array.isArray(speciesOrList) ? speciesOrList : speciesOrList ? [speciesOrList] : [];
      const uniqueSp = filterSpecies(list, item.species);
      let xpGained = 0, discoveredNew = !wasDiscovered;
      const leveledUpSpecies = [], grantedBySpecies = {};
      for (const sp of uniqueSp) {
        const pet = state.pets[sp], prevLv = resolveBondLevel(pet.xp).lv, cdKey = `${entryId}:${sp}`;
        const firstForSp = !rec.p.includes(sp);
        if (firstForSp) { rec.p.push(sp); if (!dRec.p.includes(sp)) dRec.p.push(sp); discoveredNew = true; }
        const lastAt = lastByKey.get(cdKey);
        if (item.xp > 0 && (firstForSp || lastAt === undefined || tNow - lastAt >= item.cdMs)) {
          pet.xp += item.xp; deltaPets[sp] = (deltaPets[sp] || 0) + item.xp;
          xpGained += item.xp; grantedBySpecies[sp] = item.xp; lastByKey.set(cdKey, tNow);
        }
        if (resolveBondLevel(pet.xp).lv > prevLv) leveledUpSpecies.push(sp);
      }
      scheduleSave();
      const res = { ok: true, entryId, xpGained, discoveredNew, leveledUpSpecies, grantedBySpecies };
      const detail = { ...res, snapshot: getSnapshot() };
      if (isFn(opts.onChange)) try { opts.onChange(detail); } catch {}
      emitBondEvent(win, detail);
      return res;
    };

    const onVis = () => { try { if (doc?.hidden) flush(); } catch {} };
    const onHide = () => { flush(); };
    if (isFn(doc?.addEventListener)) doc.addEventListener('visibilitychange', onVis);
    if (isFn(win?.addEventListener)) { win.addEventListener('pagehide', onHide); win.addEventListener('beforeunload', onHide); }
    if (opts.syncDisk !== false && win && (getDockBridge(win, opts) || isFn(win.__agPrismDockCall))) hydrateFromDisk(win, { storage: opts.storage });

    const dispose = () => {
      if (disposed) return;
      disposed = true; flush();
      const set = st && LIVE_STORES ? LIVE_STORES.get(st) : null;
      if (set) { set.delete(regEntry); if (!set.size) LIVE_STORES.delete(st); }
      if (isFn(doc?.removeEventListener)) try { doc.removeEventListener('visibilitychange', onVis); } catch {}
      if (isFn(win?.removeEventListener)) { try { win.removeEventListener('pagehide', onHide); } catch {} try { win.removeEventListener('beforeunload', onHide); } catch {} }
    };
    return { record, flush, setChroma, getSnapshot, dispose };
  }

  const INTERACTION_TO_CODEX = {
    chromaAwaken: 'chroma_cat', chromaRest: 'chroma_cat', sleepWakeGrumpy: 'sleep_wake',
    feedCoffee: 'feed_coffee', feedDonut: 'feed_donut', 'aura-complete': 'task_complete',
    crabBump: 'mini_crabs', crabPass: 'mini_crabs', dragBump: 'drag_social',
    dragPass: 'drag_social', ballisticBump: 'drag_social', bump: 'drag_social',
  };

  function pulseStageActors(res, mains, now) {
    if (!res || (!res.discoveredNew && !res.leveledUpSpecies?.length) || !Array.isArray(mains)) return;
    const lvSet = new Set(res.leveledUpSpecies || []);
    const hitSet = new Set(lvSet.size ? res.leveledUpSpecies : Object.keys(res.grantedBySpecies || {}));
    for (const actor of mains) {
      if (actor && hitSet.has(actor.kind) && (!actor.sym || now >= actor.symUntil)) {
        actor.sym = lvSet.has(actor.kind) ? 'heart' : 'spark'; actor.symUntil = now + 1100;
      }
    }
  }

  function recordStageInteraction(store, type, pair, now, ctx) {
    if (!store || !type) return null;
    const kind = String(type);
    const id = INTERACTION_TO_CODEX[kind]
      || (kind.startsWith('slash:') ? 'slash_theater'
        : kind.startsWith('effort-tier:') ? 'camp_handoff'
        : (kind === 'leapfrog' || kind === 'autoPerch' || kind === 'greetTurn') ? 'drag_social' : null);
    if (!id) return null;
    let sp = pair;
    if (id === 'chroma_cat') sp = 'cat';
    else if (id === 'task_complete' || id === 'mini_crabs') sp = ctx.mK();
    else if (id === 'slash_theater' || id === 'camp_handoff') sp = ctx.wK();
    else if (id === 'drag_social') {
      const parts = String(pair || '').split(/->|-/).map(normalizeSpecies).filter(Boolean);
      if (parts.length < 2) return null;
      sp = parts;
    }
    if (kind === 'chromaAwaken' || kind === 'chromaRest') store.setChroma?.(kind === 'chromaAwaken');
    const res = store.record(id, sp, now);
    pulseStageActors(res, ctx.mains(), now);
    return res;
  }

  function mountRigBond(win, cfg) {
    const store = createBondStore(win, { storage: cfg.storage, nowFn: cfg.nowFn });
    const mK = () => cfg.mains().map((a) => a.kind);
    const wK = () => { const w = cfg.workers(); return (w.length ? w : cfg.mains()).map((a) => a.kind); };
    const tK = (id) => cfg.tower(id).map(cfg.ent).filter((e) => e && !cfg.isMini(e)).map((e) => e.kind);
    const rb = (id, spMode, now = cfg.nowFn()) => {
      const sp = spMode === 0 || spMode === undefined ? mK()
        : spMode === 1 ? wK()
        : typeof spMode === 'string' && spMode.startsWith('t:') ? tK(spMode.slice(2)) : spMode;
      const res = store.record(id, sp, now);
      pulseStageActors(res, cfg.mains(), now);
      return res;
    };
    const ri = (type, pair, now) => recordStageInteraction(store, type, pair, now, { mK, wK, mains: cfg.mains });
    return { rb, ri, state: store.getSnapshot, flush: store.flush, dispose: store.dispose };
  }

  function openCodex(opts) {
    if (opts?.win) hydrateFromDisk(opts.win);
    const ui = opts?.win?.__agPrismMascotCodexUi || G?.__agPrismMascotCodexUi || G?.window?.__agPrismMascotCodexUi
      || (typeof window !== 'undefined' && window?.__agPrismMascotCodexUi) || null;
    return ui && isFn(ui.openCodex) ? ui.openCodex(opts) : { ok: false, status: 'codex-ui-not-loaded' };
  }

  function dispose() {
    for (const tid of [...HYDRATE_TIMERS]) { HYDRATE_TIMERS.delete(tid); try { clearTimeout(tid); } catch {} }
  }

  if (typeof window !== 'undefined' && window && (isFn(window.__agPrismDockCall) || isFn(window.__agPrismDockBridge?.call))) {
    hydrateFromDisk(window);
  }

  return {
    STORAGE_KEY, EVENT_NAME, PET_SPECIES, BOND_LEVELS, CODEX_CATALOG,
    normalizeSpecies, resolveBondLevel, readSnapshot, createBondStore, mountRigBond, openCodex, hydrateFromDisk, dispose,
  };
});
