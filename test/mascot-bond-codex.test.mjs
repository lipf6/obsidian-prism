import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const bond = require('../src/runtime/mascot-bond-core.js');
const bondBuilder = require('../src/channels/builders-mascot-bond.cjs');

function createMemStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  const writes = [];
  return {
    writes,
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { const s = String(v); map.set(k, s); writes.push([k, s]); },
    removeItem(k) { map.delete(k); },
  };
}

function createVmEnv() {
  const headChildren = [];
  const bodyChildren = [];
  const styleById = new Map();
  const makeNode = (tag) => ({
    tagName: String(tag).toUpperCase(),
    id: '',
    textContent: '',
    attrs: new Map(),
    children: [],
    setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'id') this.id = String(v); },
    getAttribute(k) { return this.attrs.get(k) ?? null; },
    removeAttribute(k) { this.attrs.delete(k); },
    appendChild(c) { c.parentNode = this; this.children.push(c); if (c.id) styleById.set(c.id, c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); if (c.id) styleById.delete(c.id); c.parentNode = null; return c; },
    remove() {
      if (this.parentNode?.removeChild) this.parentNode.removeChild(this);
      if (this.id) styleById.delete(this.id);
    },
    addEventListener() {},
    removeEventListener() {},
  });

  const head = makeNode('head');
  head.children = headChildren;
  const body = makeNode('body');
  body.children = bodyChildren;
  body.classList = { contains: (c) => c === 'theme-standalone' };

  const doc = {
    title: 'Antigravity',
    readyState: 'complete',
    documentElement: makeNode('html'),
    head,
    body,
    createElement: (tag) => makeNode(tag),
    getElementById: (id) => styleById.get(id) || head.children.find((c) => c.id === id) || null,
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (sel.includes('data-ag-mascot-codex-modal')) {
        return body.children.filter((c) => c.getAttribute?.('data-ag-mascot-codex-modal') === '1');
      }
      return [];
    },
    addEventListener() {},
    removeEventListener() {},
  };

  const sandbox = {
    console,
    setTimeout,
    clearTimeout,
    CustomEvent: globalThis.CustomEvent,
    location: { href: 'vscode-file://vscode-app/workbench.html' },
    document: doc,
    localStorage: createMemStorage(),
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.top = sandbox;
  sandbox.globalThis = sandbox;
  doc.defaultView = sandbox;
  return { sandbox, doc, body, head };
}

test('mascot-bond-core contract: global, levels, 18 codex entries, normalizeSpecies, resolveBondLevel & openCodex bridge', () => {
  assert.equal(globalThis.__agPrismMascotBond, bond);
  assert.equal(bond.STORAGE_KEY, 'ag-prism:mascot-bond-v1');
  assert.equal(bond.EVENT_NAME, 'ag-prism:mascot-bond-updated');
  assert.deepEqual(bond.PET_SPECIES, ['clawd', 'cat', 'dragon', 'whale']);

  assert.equal(bond.normalizeSpecies('crab'), 'clawd');
  assert.equal(bond.normalizeSpecies('cat'), 'cat');
  assert.equal(bond.normalizeSpecies('cowboy'), null);

  assert.deepEqual(
    bond.BOND_LEVELS.map((l) => [l.lv, l.minXp, l.titleKey]),
    [
      [1, 0, 'mascotBondLv1'],
      [2, 30, 'mascotBondLv2'],
      [3, 90, 'mascotBondLv3'],
      [4, 200, 'mascotBondLv4'],
      [5, 360, 'mascotBondLv5'],
    ]
  );

  assert.deepEqual(bond.resolveBondLevel(-5), { lv: 1, titleKey: 'mascotBondLv1', minXp: 0, nextMinXp: 30, xp: 0, progress: 0 });
  assert.deepEqual(bond.resolveBondLevel(NaN), { lv: 1, titleKey: 'mascotBondLv1', minXp: 0, nextMinXp: 30, xp: 0, progress: 0 });
  assert.equal(bond.resolveBondLevel(15).progress, 0.5);
  assert.equal(bond.resolveBondLevel(30).lv, 2);
  assert.equal(bond.resolveBondLevel(90).lv, 3);
  assert.equal(bond.resolveBondLevel(200).lv, 4);
  assert.deepEqual(bond.resolveBondLevel(360), { lv: 5, titleKey: 'mascotBondLv5', minXp: 360, nextMinXp: null, xp: 360, progress: 1 });

  assert.equal(bond.CODEX_CATALOG.length, 18);
  const expected = {
    poke: ['direct', 4, 2500], pet: ['direct', 6, 4000], feed_donut: ['direct', 12, 8000], feed_coffee: ['direct', 12, 8000],
    sleep_wake: ['direct', 5, 5000], tower_stack: ['direct', 10, 12000], toss_angry: ['direct', 3, 10000], chroma_cat: ['direct', 15, 30000],
    typing_punct: ['workflow', 3, 8000], send_salute: ['workflow', 4, 5000], slash_theater: ['workflow', 8, 10000],
    camp_handoff: ['workflow', 4, 6000], code_copied: ['workflow', 5, 8000], ripple_gaze: ['workflow', 3, 12000],
    task_complete: ['ecosystem', 8, 15000], files_changed: ['ecosystem', 5, 12000], drag_social: ['ecosystem', 6, 15000], mini_crabs: ['ecosystem', 10, 30000],
  };
  const countsByCat = { direct: 0, workflow: 0, ecosystem: 0 };
  for (const e of bond.CODEX_CATALOG) {
    assert.deepEqual([e.cat, e.xp, e.cdMs], expected[e.id], `Mismatch on ${e.id}`);
    assert.equal(e.titleKey, `mc_${e.id}_t`);
    assert.equal(e.hintKey, `mc_${e.id}_h`);
    countsByCat[e.cat] += 1;
  }
  assert.deepEqual(countsByCat, { direct: 8, workflow: 6, ecosystem: 4 });
  const chroma = bond.CODEX_CATALOG.find((e) => e.id === 'chroma_cat');
  assert.equal(chroma.secret, true);
  assert.deepEqual(chroma.species, ['cat']);

  // openCodex bridge: absent UI returns fallback status; loaded UI forwards cleanly
  const prevUi = globalThis.__agPrismMascotCodexUi;
  delete globalThis.__agPrismMascotCodexUi;
  try {
    assert.deepEqual(bond.openCodex({ test: 1 }), { ok: false, status: 'codex-ui-not-loaded' });
    let capturedOpts = null;
    globalThis.__agPrismMascotCodexUi = {
      openCodex(opts) { capturedOpts = opts; return { ok: true, forwarded: true }; },
    };
    const res = bond.openCodex({ source: 'dock' });
    assert.deepEqual(res, { ok: true, forwarded: true });
    assert.deepEqual(capturedOpts, { source: 'dock' });
  } finally {
    if (prevUi === undefined) delete globalThis.__agPrismMascotCodexUi;
    else globalThis.__agPrismMascotCodexUi = prevUi;
  }
});

test('createBondStore enforces per-pet independence, cooldowns, secret gating, lifecycle flush, disposed guard & corrupt storage safety', () => {
  const storage = createMemStorage();
  const docListeners = new Map();
  const winListeners = new Map();
  const events = [];
  const doc = {
    hidden: false,
    addEventListener(t, f) { if (!docListeners.has(t)) docListeners.set(t, new Set()); docListeners.get(t).add(f); },
    removeEventListener(t, f) { docListeners.get(t)?.delete(f); },
  };
  const win = {
    localStorage: storage,
    document: doc,
    CustomEvent: globalThis.CustomEvent,
    addEventListener(t, f) { if (!winListeners.has(t)) winListeners.set(t, new Set()); winListeners.get(t).add(f); },
    removeEventListener(t, f) { winListeners.get(t)?.delete(f); },
    dispatchEvent(ev) { events.push(ev); },
  };

  let clock = 1000;
  const store = bond.createBondStore(win, { nowFn: () => clock });
  const r1 = store.record('poke', 'crab', clock);
  assert.equal(r1.ok, true);
  assert.equal(r1.xpGained, 4);
  assert.deepEqual(r1.grantedBySpecies, { clawd: 4 });

  // Independent per-pet first-discovery XP
  const r2 = store.record('poke', ['cat'], clock + 5);
  assert.equal(r2.xpGained, 4);
  assert.equal(store.getSnapshot().pets.clawd.xp, 4);
  assert.equal(store.getSnapshot().pets.cat.xp, 4);
  assert.equal(store.getSnapshot().pets.dragon.xp, 0);

  // Cooldown suppresses repeat XP, increments n
  const r3 = store.record('poke', ['clawd'], clock + 1000);
  assert.equal(r3.xpGained, 0);
  assert.equal(store.getSnapshot().codex.poke.n, 3);

  // Past cooldown awards XP again
  const r4 = store.record('poke', ['clawd'], clock + 2500);
  assert.equal(r4.xpGained, 4);
  assert.equal(store.getSnapshot().pets.clawd.xp, 8);

  // Empty species increments n without failing
  const rEmpty = store.record('mini_crabs', [], clock + 2600);
  assert.equal(rEmpty.discoveredNew, true);
  assert.equal(store.getSnapshot().codex.mini_crabs.n, 1);
  assert.deepEqual(store.getSnapshot().codex.mini_crabs.p, []);

  // Secret chroma_cat restricted to cat
  const rChroma = store.record('chroma_cat', ['clawd', 'cat'], clock + 2700);
  assert.deepEqual(rChroma.grantedBySpecies, { cat: 15 });
  assert.equal(store.getSnapshot().pets.cat.xp, 19);
  assert.equal(store.getSnapshot().pets.clawd.xp, 8);

  // Debounced until flush / visibilitychange(hidden) / pagehide / dispose
  assert.equal(storage.writes.length, 0);
  doc.hidden = true;
  for (const fn of docListeners.get('visibilitychange')) fn();
  assert.equal(storage.writes.length, 1);

  const rLvl = store.record('feed_donut', ['cat'], clock + 3000); // cat -> 31 (Lv.2!)
  assert.deepEqual(rLvl.leveledUpSpecies, ['cat']);
  assert.equal(bond.resolveBondLevel(store.getSnapshot().pets.cat.xp).lv, 2);
  for (const fn of winListeners.get('pagehide')) fn();
  assert.equal(storage.writes.length, 2);
  assert.equal(bond.readSnapshot(win).pets.cat.xp, 31);

  // Dirty record before dispose flushes on dispose
  store.record('send_salute', ['dragon'], clock + 4000);
  assert.equal(storage.writes.length, 2);
  store.dispose();
  assert.equal(storage.writes.length, 3);
  assert.equal(bond.readSnapshot(win).pets.dragon.xp, 4);
  assert.equal(docListeners.get('visibilitychange').size, 0);
  assert.equal(winListeners.get('pagehide').size, 0);
  assert.ok(events.some((e) => e?.type === bond.EVENT_NAME));

  // Recording after dispose returns ok:false and makes no changes
  const rAfter = store.record('poke', ['whale'], clock + 99999);
  assert.equal(rAfter.ok, false);
  assert.equal(rAfter.xpGained, 0);
  assert.equal(store.getSnapshot().pets.whale.xp, 0);

  // Corrupt / unavailable storage never throws and downgrades cleanly
  for (const badWin of [
    null,
    { localStorage: { getItem() { throw new Error('denied'); } } },
    { localStorage: createMemStorage({ [bond.STORAGE_KEY]: '{not-json' }) },
    { localStorage: createMemStorage({ [bond.STORAGE_KEY]: '[]' }) },
    { localStorage: createMemStorage({ [bond.STORAGE_KEY]: JSON.stringify({ v: 99, pets: { cat: { xp: 999 } } }) }) },
    { localStorage: createMemStorage({ [bond.STORAGE_KEY]: JSON.stringify({ v: 1, pets: { cat: { xp: 'NaN' }, clawd: { xp: -50 } }, codex: { unknown_id: { n: 5, p: ['cat'] } } }) }) },
  ]) {
    const snap = bond.readSnapshot(badWin);
    assert.equal(snap.v, 1);
    assert.equal(snap.pets.cat.xp, 0);
    assert.equal(snap.pets.clawd.xp, 0);
    assert.deepEqual(snap.codex, {});
  }
});

test('mountRigBond maps stage interactions, pulses actor symbols, and flushes cleanly', () => {
  const storage = createMemStorage();
  const actors = [
    { id: 'clawd', kind: 'clawd', sym: null, symUntil: 0 },
    { id: 'cat', kind: 'cat', sym: null, symUntil: 0 },
  ];
  let now = 5000;
  const rigBond = bond.mountRigBond(
    { localStorage: storage, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} },
    {
      storage,
      nowFn: () => now,
      mains: () => actors,
      workers: () => [actors[1]],
      tower: () => ['clawd', 'cat'],
      ent: (id) => actors.find((a) => a.id === id),
      isMini: () => false,
    }
  );

  try {
    const rSlash = rigBond.ri('slash:boost', null, now);
    assert.equal(rSlash.entryId, 'slash_theater');
    assert.equal(actors[1].sym, 'spark');

    const rSocial = rigBond.ri('dragBump', 'clawd->cat', now + 100);
    assert.equal(rSocial.entryId, 'drag_social');
    assert.deepEqual(Object.keys(rSocial.grantedBySpecies).sort(), ['cat', 'clawd']);

    const rTower = rigBond.rb('tower_stack', 't:clawd', now + 200);
    assert.equal(rTower.entryId, 'tower_stack');
    assert.equal(rTower.xpGained, 20);

    // Push cat over Lv.2 (>= 30 XP) -> heart pulse
    actors[1].sym = null;
    now += 20000;
    const rChroma = rigBond.ri('chromaAwaken', null, now);
    assert.equal(rChroma.entryId, 'chroma_cat');
    assert.deepEqual(rChroma.leveledUpSpecies, ['cat']);
    assert.equal(actors[1].sym, 'heart');

    rigBond.flush();
    assert.ok(storage.writes.length >= 1);
  } finally {
    rigBond.dispose();
  }
});

test('builders-mascot-bond compiles valid VM scripts, supports idempotent reuse, core-only mode, fallback cache & remove expression', () => {
  // File hygiene checks for core and builder
  for (const [rel, maxLines, maxBytes] of [
    ['src/runtime/mascot-bond-core.js', 400, 20480],
    ['src/channels/builders-mascot-bond.cjs', 250, 15360],
  ]) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const txt = buf.toString('utf8');
    assert.equal(buf.includes(0x0d), false, `${rel} must use LF only`);
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} must have no UTF-8 BOM`);
    assert.ok(txt.split('\n').length <= maxLines, `${rel} exceeds ${maxLines} lines`);
    assert.ok(buf.length <= maxBytes, `${rel} exceeds ${maxBytes} B`);
    assert.equal(/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(/.test(txt), false, `${rel} must have 0 HTML sinks`);
    assert.equal(/:has\s*\(/.test(txt), false, `${rel} must have 0 :has(`);
  }

  // Fallback builder with no bundleCache never throws
  const isolatedBuilder = bondBuilder.createMascotBondBuilder();
  const fullAssets = isolatedBuilder.readCompiledMascotBondAssets();
  const coreAssets = isolatedBuilder.readCompiledMascotBondAssets({ includeCoreOnly: true });
  assert.ok(fullAssets.minRuntime.length > coreAssets.minRuntime.length);
  assert.ok(fullAssets.codeHash && coreAssets.codeHash);
  assert.notEqual(fullAssets.codeHash, coreAssets.codeHash);

  const fullExpr = bondBuilder.buildMascotBondChannelExpression(null, { noDiskCache: true });
  const coreExpr1 = bondBuilder.buildMascotBondChannelExpression(null, { includeCoreOnly: true, noDiskCache: true });
  const coreExpr2 = bondBuilder.buildMascotBondCoreExpression(null, { noDiskCache: true });
  assert.equal(coreExpr1, coreExpr2);

  assert.doesNotThrow(() => new vm.Script(fullExpr));
  assert.doesNotThrow(() => new vm.Script(coreExpr1));
  assert.doesNotThrow(() => new vm.Script(bondBuilder.MASCOT_BOND_REMOVE_EXPRESSION));

  // Execute core-only expression in isolated VM
  const coreEnv = createVmEnv();
  const coreRun1 = vm.runInNewContext(coreExpr1, coreEnv.sandbox);
  assert.equal(coreRun1.ok, true);
  assert.equal(coreRun1.status, 'mounted');
  assert.ok(coreEnv.sandbox.__agPrismMascotBond);
  assert.equal(coreEnv.sandbox.__agPrismMascotCodexUi, undefined);
  const coreRun2 = vm.runInNewContext(coreExpr1, coreEnv.sandbox);
  assert.equal(coreRun2.ok, true);
  assert.equal(coreRun2.reused, true);
  assert.equal(coreRun2.codeHash, coreRun1.codeHash);

  // Execute full expression in isolated VM: mounts all 3 globals, reuses on 2nd eval, and tears down cleanly
  const fullEnv = createVmEnv();
  const res1 = vm.runInNewContext(fullExpr, fullEnv.sandbox);
  assert.equal(res1.ok, true);
  assert.equal(res1.status, 'mounted');
  assert.ok(fullEnv.sandbox.__agPrismMascotBond);
  assert.ok(fullEnv.sandbox.__agPrismMascotBondI18n);
  assert.ok(fullEnv.sandbox.__agPrismMascotCodexUi);
  assert.equal(fullEnv.sandbox.__agPrismMascotBond.__prismCodeHash, res1.codeHash);
  assert.equal(fullEnv.sandbox.__agPrismMascotCodexUi.__prismCodeHash, res1.codeHash);

  const res2 = vm.runInNewContext(fullExpr, fullEnv.sandbox);
  assert.equal(res2.ok, true);
  assert.equal(res2.reused, true);
  assert.equal(res2.codeHash, res1.codeHash);

  // Open a modal & verify MASCOT_BOND_REMOVE_EXPRESSION cleans style, modal, and globals
  const modalHandle = fullEnv.sandbox.__agPrismMascotBond.openCodex({ doc: fullEnv.doc, win: fullEnv.sandbox });
  assert.equal(modalHandle.ok, true);
  assert.ok(fullEnv.doc.getElementById('ag-prism-mascot-codex-css'));
  assert.equal(fullEnv.doc.querySelectorAll('[data-ag-mascot-codex-modal="1"]').length, 1);

  const removeRes = vm.runInNewContext(bondBuilder.MASCOT_BOND_REMOVE_EXPRESSION, fullEnv.sandbox);
  assert.deepEqual({ ...removeRes }, { ok: true, status: 'off' });
  assert.equal(fullEnv.doc.getElementById('ag-prism-mascot-codex-css'), null);
  assert.equal(fullEnv.doc.querySelectorAll('[data-ag-mascot-codex-modal="1"]').length, 0);
  assert.equal(fullEnv.sandbox.__agPrismMascotBond, undefined);
  assert.equal(fullEnv.sandbox.__agPrismMascotBondI18n, undefined);
  assert.equal(fullEnv.sandbox.__agPrismMascotCodexUi, undefined);

  // Deferred DOMContentLoaded mount must stay cancelled after MASCOT_BOND_REMOVE_EXPRESSION
  const listeners = [];
  const loadingEnv = createVmEnv();
  loadingEnv.doc.documentElement = null;
  loadingEnv.doc.addEventListener = (ev, fn) => { if (ev === 'DOMContentLoaded') listeners.push(fn); };
  const defRes = vm.runInNewContext(fullExpr, loadingEnv.sandbox);
  assert.equal(defRes.status, 'deferred');
  assert.equal(listeners.length, 1);
  vm.runInNewContext(bondBuilder.MASCOT_BOND_REMOVE_EXPRESSION, loadingEnv.sandbox);
  loadingEnv.doc.documentElement = {};
  for (const fn of listeners) fn();
  assert.equal(loadingEnv.sandbox.__agPrismMascotBond, undefined, 'Cancelled deferred mount must not resurrect __agPrismMascotBond');
  assert.equal(loadingEnv.sandbox.__agPrismMascotCodexUi, undefined, 'Cancelled deferred mount must not resurrect __agPrismMascotCodexUi');
});

test('多实例共享存储合并增量无覆盖丢失，且 readSnapshot 在延迟落盘前可见', () => {
  const storeMap = new Map();
  const sharedStorage = {
    getItem: (k) => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => { storeMap.set(k, String(v)); },
  };
  const win = { localStorage: sharedStorage };
  const a = bond.createBondStore(win, { storage: sharedStorage, nowFn: () => 1000 });
  const b = bond.createBondStore(win, { storage: sharedStorage, nowFn: () => 2000 });

  a.record('poke', 'cat', 1000);
  // Before flush, readSnapshot(win) already reflects un-flushed interaction
  assert.equal(bond.readSnapshot(win).codex.poke?.n, 1);

  a.flush();
  b.record('pet', 'clawd', 2000);
  b.flush();

  const persisted = JSON.parse(sharedStorage.getItem(bond.STORAGE_KEY));
  assert.equal(persisted.codex.poke?.n, 1, 'Store A poke must survive Store B flush');
  assert.equal(persisted.codex.pet?.n, 1, 'Store B pet must survive');
  assert.ok(persisted.pets.cat.xp > 0);
  assert.ok(persisted.pets.clawd.xp > 0);

  a.dispose();
  b.dispose();
});

test('P1-B4 & w155 P2: MASCOT_BOND_REMOVE_EXPRESSION disposes before delete, and features.mascot === false gates mascotBond & mascot', () => {
  const events = [];
  const env = createVmEnv();
  env.sandbox.__agPrismMascotCodexUi = {
    dispose() {
      events.push(`codex:${Boolean(env.sandbox.__agPrismMascotCodexUi)}`);
    },
  };
  env.sandbox.__agPrismMascotBond = {
    dispose() {
      events.push(`bond:${Boolean(env.sandbox.__agPrismMascotBond)}`);
    },
  };
  env.sandbox.__agPrismMascotBondI18n = { version: 1 };
  env.sandbox.__agPrismMascotBondPending = 'pending-tok';

  const res = vm.runInNewContext(bondBuilder.MASCOT_BOND_REMOVE_EXPRESSION, env.sandbox);
  assert.deepEqual({ ...res }, { ok: true, status: 'off' });
  assert.deepEqual(events, ['codex:true', 'bond:true']);
  assert.equal(env.sandbox.__agPrismMascotCodexUi, undefined);
  assert.equal(env.sandbox.__agPrismMascotBond, undefined);
  assert.equal(env.sandbox.__agPrismMascotBondI18n, undefined);
  assert.equal(env.sandbox.__agPrismMascotBondPending, undefined);

  assert.equal(bondBuilder.shouldEnableMascotBond({ features: { mascot: false } }), false);
  assert.equal(bondBuilder.buildMascotBondChannelExpression({ features: { mascot: false } }, { noDiskCache: true }), '');
  assert.equal(bondBuilder.buildMascotBondCoreExpression({ features: { mascot: false } }, { noDiskCache: true }), '');

  const cdp = require('../cdp.js');
  const chMascot = cdp.CHANNEL_REGISTRY.find((c) => c.id === 'mascot');
  const chBond = cdp.CHANNEL_REGISTRY.find((c) => c.id === 'mascotBond');
  assert.equal(chMascot.shouldEnable({ features: { mascot: false } }), false);
  assert.equal(chMascot.build({ features: { mascot: false } }, { noDiskCache: true }), '');
  assert.equal(chBond.shouldEnable({ features: { mascot: false } }), false);
  assert.equal(chBond.build({ features: { mascot: false } }, { noDiskCache: true }), '');

  const fullExpr = bondBuilder.buildMascotBondChannelExpression({ mascot: 'crab' }, { noDiskCache: true });
  const liveOffEnv = createVmEnv();
  let codexDisposed = 0;
  liveOffEnv.sandbox.__agPrismMascotCodexUi = { dispose() { codexDisposed += 1; } };
  liveOffEnv.sandbox.__agPrism = { getState: () => ({ cfg: { features: { mascot: false } } }) };
  const liveOffRes = vm.runInNewContext(fullExpr, liveOffEnv.sandbox);
  assert.deepEqual({ ...liveOffRes }, { ok: true, status: 'off', skippedByLiveCfg: true });
  assert.equal(codexDisposed, 1);
});

test('mascot-bond-store persists atomically, sanitizes allowlist, merges monotonically, rejects symlinks, and aligns PURGE_DATA_FILES', async () => {
  const {
    MASCOT_BOND_FILENAME,
    readMascotBondSync,
    syncMascotBondSync,
  } = await import('../src/daemon/mascot-bond-store.mjs');
  const { executePrismDockAction } = await import('../src/daemon/prism-dock-rpc.mjs');
  const { PURGE_DATA_FILES } = require('../src/platform/install-manifest.cjs');
  const cdp = require('../cdp.js');
  const removeMod = require('../remove.js');

  assert.equal(MASCOT_BOND_FILENAME, 'obsidian-prism-mascot-bond.json');
  assert.ok(PURGE_DATA_FILES.includes(MASCOT_BOND_FILENAME));
  assert.ok(cdp.PURGE_DATA_FILES.includes(MASCOT_BOND_FILENAME));
  assert.ok(removeMod.PURGE_EXACT_FILES.includes(MASCOT_BOND_FILENAME));

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'op-mascot-bond-'));
  const bondFile = path.join(tmpDir, MASCOT_BOND_FILENAME);
  try {
    // 1. Missing file returns clean empty snapshot
    const r0 = readMascotBondSync({ bondFile });
    assert.equal(r0.ok, true);
    assert.equal(r0.exists, false);
    assert.equal(r0.snapshot.pets.cat.xp, 0);
    assert.deepEqual(r0.snapshot.codex, {});

    // 2. Sanitization: allowlist species/codex, clamp bounds, restrict chroma_cat to ['cat'], ignore unknown/proto keys
    const dirtyPayload = JSON.parse(JSON.stringify({
      v: 99,
      pets: { clawd: { xp: 99999999 }, cat: { xp: 24.9 }, dragon: { xp: -10 }, whale: { xp: 'bad' }, rogue: { xp: 500 } },
      codex: {
        poke: { n: 3, p: ['crab', 'cat', 'dragon', 'cat', 'evil'] },
        chroma_cat: { n: 2, p: ['clawd', 'cat'] },
        evil_entry: { n: 99, p: ['cat'] },
        __proto__: { n: 99, p: ['cat'] },
      },
      chroma: true,
      chromaUpdatedAt: 1000,
    }));
    const s1 = syncMascotBondSync(dirtyPayload, { bondFile });
    assert.equal(s1.ok, true);
    assert.equal(s1.written, true);
    assert.equal(s1.snapshot.pets.clawd.xp, 1000000);
    assert.equal(s1.snapshot.pets.cat.xp, 24);
    assert.equal(s1.snapshot.pets.dragon.xp, 0);
    assert.equal(s1.snapshot.pets.whale.xp, 0);
    assert.equal('rogue' in s1.snapshot.pets, false);
    assert.deepEqual(s1.snapshot.codex.poke, { n: 3, p: ['clawd', 'cat', 'dragon'] });
    assert.deepEqual(s1.snapshot.codex.chroma_cat, { n: 2, p: ['cat'] });
    assert.equal('evil_entry' in s1.snapshot.codex, false);
    assert.equal(s1.snapshot.chroma, true);

    // 3. Empty/smaller snapshot must NEVER overwrite existing valid progress (written: false)
    const sEmpty = syncMascotBondSync({ v: 1, pets: { clawd: { xp: 0 }, cat: { xp: 0 } }, codex: {} }, { bondFile });
    assert.equal(sEmpty.ok, true);
    assert.equal(sEmpty.written, false);
    assert.equal(sEmpty.snapshot.pets.clawd.xp, 1000000);
    assert.equal(sEmpty.snapshot.pets.cat.xp, 24);
    assert.equal(sEmpty.snapshot.codex.poke.n, 3);

    // 4. Monotonic merge + timestamp-aware chroma toggle + RPC roundtrip
    const rpcSync = await executePrismDockAction(
      'mascot-bond-sync',
      {
        snapshot: {
          pets: { cat: { xp: 45 }, whale: { xp: 12 } },
          codex: { poke: { n: 2, p: ['whale'] }, pet: { n: 1, p: ['cat'] } },
          chroma: false,
          chromaUpdatedAt: 2000,
        },
      },
      { mascotBondFile: bondFile, configDir: tmpDir }
    );
    assert.equal(rpcSync.ok, true);
    assert.equal(rpcSync.written, true);
    assert.equal(rpcSync.snapshot.pets.cat.xp, 45);
    assert.equal(rpcSync.snapshot.pets.whale.xp, 12);
    assert.deepEqual(rpcSync.snapshot.codex.poke, { n: 3, p: ['clawd', 'cat', 'dragon', 'whale'] });
    assert.deepEqual(rpcSync.snapshot.codex.pet, { n: 1, p: ['cat'] });
    assert.equal(rpcSync.snapshot.chroma, false);

    const rpcLoad = await executePrismDockAction('mascot-bond-load', {}, { mascotBondFile: bondFile, configDir: tmpDir });
    assert.equal(rpcLoad.ok, true);
    assert.equal(rpcLoad.exists, true);
    assert.equal(rpcLoad.snapshot.pets.cat.xp, 45);
    assert.equal(rpcLoad.snapshot.chroma, false);

    // 5. Corrupted file is handled gracefully and repaired on next sync
    fs.writeFileSync(bondFile, '{corrupted-json', 'utf8');
    const rCorrupt = readMascotBondSync({ bondFile });
    assert.equal(rCorrupt.ok, true);
    assert.equal(rCorrupt.corrupted, true);
    assert.equal(rCorrupt.snapshot.pets.cat.xp, 0);

    // 6. Symlink rejection
    const realTarget = path.join(tmpDir, 'real-target.json');
    const linkBond = path.join(tmpDir, 'link-bond.json');
    fs.writeFileSync(realTarget, '{}', 'utf8');
    let symlinkCreated = false;
    try {
      fs.symlinkSync(realTarget, linkBond);
      symlinkCreated = true;
    } catch {}
    if (symlinkCreated) {
      assert.throws(() => readMascotBondSync({ bondFile: linkBond }), /symbolic link/i);
      assert.throws(() => syncMascotBondSync({ pets: { cat: { xp: 10 } } }, { bondFile: linkBond }), /symbolic link/i);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('mascot-bond-core migrates localStorage to disk and recovers progress across ephemeral-port restarts without double counting', async () => {
  const { MASCOT_BOND_FILENAME } = await import('../src/daemon/mascot-bond-store.mjs');
  const { executePrismDockAction } = await import('../src/daemon/prism-dock-rpc.mjs');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'op-mascot-restart-'));
  const bondFile = path.join(tmpDir, MASCOT_BOND_FILENAME);
  const makeMockWin = (storage, bridgeCall) => {
    const winListeners = new Map();
    const events = [];
    return {
      events,
      winListeners,
      localStorage: storage,
      CustomEvent: globalThis.CustomEvent,
      __agPrismDockBridge: { call: bridgeCall },
      addEventListener(t, f) {
        if (!winListeners.has(t)) winListeners.set(t, new Set());
        winListeners.get(t).add(f);
      },
      removeEventListener(t, f) {
        winListeners.get(t)?.delete(f);
      },
      dispatchEvent(ev) {
        events.push(ev);
      },
    };
  };

  try {
    const rpcCall = (action, payload) => executePrismDockAction(action, payload, { mascotBondFile: bondFile, configDir: tmpDir });

    // Session 1 (Port A): pre-existing localStorage progress migrates to disk on first hydrate, plus Chroma Cat unlock flushes on beforeunload
    const portAStorage = createMemStorage({
      [bond.STORAGE_KEY]: JSON.stringify({
        v: 1,
        pets: { clawd: { xp: 0 }, cat: { xp: 20 }, dragon: { xp: 0 }, whale: { xp: 0 } },
        codex: { poke: { n: 5, p: ['cat'] } },
      }),
    });
    const pendingPortASyncs = [];
    const winA = makeMockWin(portAStorage, (act, pay) => {
      const p = rpcCall(act, pay);
      pendingPortASyncs.push(p);
      return p;
    });
    const hA = await bond.hydrateFromDisk(winA, { storage: portAStorage });
    await Promise.all(pendingPortASyncs.splice(0));
    assert.equal(hA.ok, true);
    assert.equal(fs.existsSync(bondFile), true, 'First-run hydration must migrate existing localStorage to disk');

    const actors = [{ id: 'cat', kind: 'cat', sym: null, symUntil: 0 }, { id: 'clawd', kind: 'clawd', sym: null, symUntil: 0 }];
    const rigA = bond.mountRigBond(winA, {
      storage: portAStorage,
      nowFn: () => 5000,
      mains: () => actors,
      workers: () => actors,
      tower: () => [],
      ent: () => null,
      isMini: () => false,
    });
    rigA.ri('chromaAwaken', null, 5000);
    for (const fn of winA.winListeners.get('beforeunload') || []) fn();
    await Promise.all(pendingPortASyncs.splice(0));
    rigA.dispose();
    assert.equal(winA.winListeners.get('beforeunload').size, 0);

    // Session 2 (Port B): brand-new empty localStorage (simulating Antigravity restart onto a new random localhost port)
    const portBStorage = createMemStorage();
    let releaseLoad;
    const loadGate = new Promise((resolve) => { releaseLoad = resolve; });
    const pendingPortBSyncs = [];
    const winB = makeMockWin(portBStorage, (act, pay) => {
      if (act === 'mascot-bond-load') return loadGate.then(() => rpcCall(act, pay));
      const p = rpcCall(act, pay);
      pendingPortBSyncs.push(p);
      return p;
    });

    // Mount store on Port B before load resolves, and earn a pre-hydrate interaction (+6 XP pet on clawd)
    const storeB = bond.createBondStore(winB, { storage: portBStorage, nowFn: () => 9000 });
    storeB.record('pet', 'clawd', 9000);
    assert.equal(storeB.getSnapshot().pets.clawd.xp, 6);

    // Release delayed load response & wait for hydration + disk sync
    releaseLoad();
    const hB = await bond.hydrateFromDisk(winB, { storage: portBStorage, force: true });
    await Promise.all(pendingPortBSyncs.splice(0));
    assert.equal(hB.ok, true);
    assert.equal(hB.hydrated, true);

    // Session 1 progress + chroma + Session 2 pre-hydrate delta all preserved
    assert.equal(portBStorage.getItem('__op_chroma_v1'), '1');
    const snapB = bond.readSnapshot(winB, { storage: portBStorage });
    assert.equal(snapB.pets.cat.xp, 35); // 20 (migrated) + 15 (chroma_cat)
    assert.equal(snapB.pets.clawd.xp, 6); // pre-hydrate pet
    assert.equal(snapB.codex.poke?.n, 5);
    assert.equal(snapB.codex.chroma_cat?.n, 1);
    assert.equal(snapB.codex.pet?.n, 1);
    assert.ok(winB.events.some((ev) => ev?.type === bond.EVENT_NAME && ev?.detail?.hydrated === true));

    // Zero double-count: flushing or recording another interaction must NOT re-add pre-hydrate delta
    assert.equal(storeB.flush(), false);
    storeB.record('send_salute', 'clawd', 9500);
    storeB.flush();
    await Promise.all(pendingPortBSyncs.splice(0));
    const afterB = bond.readSnapshot(winB, { storage: portBStorage });
    assert.equal(afterB.pets.clawd.xp, 10); // 6 + 4, NOT 16
    assert.equal(afterB.codex.pet?.n, 1);   // 1, NOT 2
    assert.equal(afterB.codex.send_salute?.n, 1);
    storeB.dispose();

    // Verify disk has the final merged state
    const finalDisk = await rpcCall('mascot-bond-load', {});
    assert.equal(finalDisk.snapshot.pets.cat.xp, 35);
    assert.equal(finalDisk.snapshot.pets.clawd.xp, 10);
    assert.equal(finalDisk.snapshot.chroma, true);

    // Verify bridge-pending retry timer is cleaned up by bond.dispose()
    const pendingWin = { __agPrismDockCall() {} };
    const pendingRes = await bond.hydrateFromDisk(pendingWin, { storage: createMemStorage() });
    assert.deepEqual(pendingRes, { ok: false, status: 'bridge-pending' });
  } finally {
    bond.dispose();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
