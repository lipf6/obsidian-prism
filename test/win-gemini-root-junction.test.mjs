import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const fsSafe = require('../src/utils/fs-safe.cjs');
const fsAtomic = require('../src/utils/fs-atomic.cjs');
const { assertNoSymlink } = await import('../src/security/net-guard.mjs');
const { resolveTrustedGeminiSubdir } = await import('../vendor/wallpaper/media-security.mjs');
const { getDefaultAddonsDir, validateAddonsDir } = await import('../sidecars/daemon/addon-registry.mjs');
const { loadUsageDiskCache, putUsageDiskCache, flushUsageDiskCache, flushUsageDiskCacheAsync } = await import('../src/daemon/telemetry-cache.mjs');
const { discoverLocalConversations } = await import('../vendor/pulse-dashboard/sidecars/panel/local-conversations.mjs');
const { ComposerDraftsStore, DRAFTS_STORE_FILENAME, purgeComposerDraftsFileSync, purgeComposerDraftsFileAsync } = await import('../src/daemon/composer-drafts-store.mjs');
const { MASCOT_BOND_FILENAME, readMascotBondSync, syncMascotBondSync } = await import('../src/daemon/mascot-bond-store.mjs');

function makeMockWinFs({ linkMap, dirSet, fileSet }) {
  const norm = (p) => path.resolve(String(p)).toLowerCase();
  const lstatSync = (p) => {
    const k = norm(p);
    if (linkMap.has(k)) return { isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false };
    if (dirSet.has(k)) return { isSymbolicLink: () => false, isDirectory: () => true, isFile: () => false };
    if (fileSet.has(k)) return { isSymbolicLink: () => false, isDirectory: () => false, isFile: () => true, nlink: 1 };
    const e = new Error(`ENOENT: ${p}`);
    e.code = 'ENOENT';
    throw e;
  };
  const statSync = (p) => {
    const k = norm(p);
    const target = linkMap.has(k) ? norm(linkMap.get(k)) : k;
    if (dirSet.has(target)) return { isSymbolicLink: () => false, isDirectory: () => true, isFile: () => false };
    if (fileSet.has(target)) return { isSymbolicLink: () => false, isDirectory: () => false, isFile: () => true, nlink: 1 };
    const e = new Error(`ENOENT: ${p}`);
    e.code = 'ENOENT';
    throw e;
  };
  const realpathSync = (p) => {
    const k = norm(p);
    if (linkMap.has(k)) return linkMap.get(k);
    return path.resolve(String(p));
  };
  realpathSync.native = realpathSync;
  return { lstatSync, statSync, realpathSync };
}

test('resolveTrustedWindowsGeminiRootJunction allows migrated ~/.gemini/{config,antigravity,antigravity-cli} junctions and blocks untrusted targets', () => {
  const home = path.resolve(path.join(os.tmpdir(), 'prism-fake-home'));
  const cfgLink = path.join(home, '.gemini', 'config');
  const agyLink = path.join(home, '.gemini', 'antigravity');
  const otherLink = path.join(home, '.gemini', 'random-subdir');
  const realCfg = path.resolve(path.join(os.tmpdir(), 'prism-data', 'config'));
  const realAgy = path.resolve(path.join(os.tmpdir(), 'prism-data', 'userdata'));
  const winSys = 'C:\\Windows\\System32';

  const mockFs = makeMockWinFs({
    linkMap: new Map([
      [cfgLink.toLowerCase(), realCfg],
      [agyLink.toLowerCase(), realAgy],
      [otherLink.toLowerCase(), realCfg],
    ]),
    dirSet: new Set([realCfg.toLowerCase(), realAgy.toLowerCase(), winSys.toLowerCase()]),
    fileSet: new Set(),
  });

  // Allowed on win32 for trusted subdirs pointing to safe local dirs
  assert.equal(
    fsSafe.resolveTrustedWindowsGeminiRootJunction(cfgLink, { platform: 'win32', fsImpl: mockFs, homeDir: home }),
    realCfg
  );
  assert.equal(
    fsSafe.resolveTrustedWindowsGeminiRootJunction(agyLink, { platform: 'win32', fsImpl: mockFs, homeDir: home }),
    realAgy
  );

  // Blocked on non-win32 platforms
  assert.equal(
    fsSafe.resolveTrustedWindowsGeminiRootJunction(cfgLink, { platform: 'linux', fsImpl: mockFs, homeDir: home }),
    null
  );

  // Blocked for non-whitelisted subdirs under ~/.gemini
  assert.equal(
    fsSafe.resolveTrustedWindowsGeminiRootJunction(otherLink, { platform: 'win32', fsImpl: mockFs, homeDir: home }),
    null
  );

  // Blocked if junction points to Windows system directory or UNC share
  const evilSysFs = makeMockWinFs({
    linkMap: new Map([[cfgLink.toLowerCase(), winSys]]),
    dirSet: new Set([winSys.toLowerCase()]),
    fileSet: new Set(),
  });
  assert.equal(
    fsSafe.resolveTrustedWindowsGeminiRootJunction(cfgLink, { platform: 'win32', fsImpl: evilSysFs, homeDir: home }),
    null
  );

  const evilUncFs = makeMockWinFs({
    linkMap: new Map([[cfgLink.toLowerCase(), '\\\\evil-host\\share\\config']]),
    dirSet: new Set(['\\\\evil-host\\share\\config']),
    fileSet: new Set(),
  });
  assert.equal(
    fsSafe.resolveTrustedWindowsGeminiRootJunction(cfgLink, { platform: 'win32', fsImpl: evilUncFs, homeDir: home }),
    null
  );
});

test('Windows real NTFS junction end-to-end: trusted subdir passes while arbitrary junctions remain strictly blocked', { skip: process.platform !== 'win32' }, (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-win-junc-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  const fakeHome = path.join(tmpRoot, 'home');
  const fakeGemini = path.join(fakeHome, '.gemini');
  const realCfg = path.join(tmpRoot, 'data', 'config');
  const realAgy = path.join(tmpRoot, 'data', 'antigravity');
  const evilTarget = path.join(tmpRoot, 'evil-target');
  const evilLink = path.join(tmpRoot, 'evil-link');

  fs.mkdirSync(fakeGemini, { recursive: true });
  fs.mkdirSync(realCfg, { recursive: true });
  fs.mkdirSync(realAgy, { recursive: true });
  fs.mkdirSync(evilTarget, { recursive: true });

  const cfgJunc = path.join(fakeGemini, 'config');
  const agyJunc = path.join(fakeGemini, 'antigravity');
  fs.symlinkSync(realCfg, cfgJunc, 'junction');
  fs.symlinkSync(realAgy, agyJunc, 'junction');
  fs.symlinkSync(evilTarget, evilLink, 'junction');

  // 1) media-security trusted subdir resolves canonical path
  assert.equal(resolveTrustedGeminiSubdir('config', fakeHome).toLowerCase(), fs.realpathSync.native(realCfg).toLowerCase());
  assert.equal(resolveTrustedGeminiSubdir('antigravity', fakeHome).toLowerCase(), fs.realpathSync.native(realAgy).toLowerCase());

  // 2) addon-registry accepts default addons dir via trusted junction
  const addonsDir = getDefaultAddonsDir(fakeHome);
  const val = validateAddonsDir(addonsDir, { homeDir: fakeHome });
  assert.equal(val.ok, true);

  // 3) Arbitrary junction outside trusted roots is still rejected everywhere
  assert.throws(() => assertNoSymlink(path.join(evilLink, 'a.json')), /Refusing symbolic link path/);
  assert.equal(fsAtomic.hasSymlinkSegment(tmpRoot, path.join(evilLink, 'a.json')), true);
  assert.throws(
    () => fsSafe.writeFileAtomicNoSymlinkSync(path.join(evilLink, 'a.json'), '{}', { mkdir: false }),
    /Refusing symbolic link/
  );
});

test('Issue #492 Windows NTFS junction persistence: telemetry-cache, local-conversations, composer-drafts-store, and mascot-bond-store', { skip: process.platform !== 'win32' }, async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-win-junc-492-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  const fakeHome = path.join(tmpRoot, 'home');
  const fakeGemini = path.join(fakeHome, '.gemini');
  const realCfg = path.join(tmpRoot, 'data', 'config');
  const realAgy = path.join(tmpRoot, 'data', 'antigravity');
  const evilTarget = path.join(tmpRoot, 'evil-target');
  const evilLink = path.join(tmpRoot, 'evil-link');

  fs.mkdirSync(fakeGemini, { recursive: true });
  fs.mkdirSync(realCfg, { recursive: true });
  fs.mkdirSync(path.join(realAgy, 'conversations'), { recursive: true });
  fs.mkdirSync(path.join(realAgy, 'brain'), { recursive: true });
  fs.mkdirSync(evilTarget, { recursive: true });

  const cfgJunc = path.join(fakeGemini, 'config');
  const agyJunc = path.join(fakeGemini, 'antigravity');
  const ideJunc = path.join(fakeGemini, 'antigravity-ide');
  fs.symlinkSync(realCfg, cfgJunc, 'junction');
  fs.symlinkSync(realAgy, agyJunc, 'junction');
  fs.symlinkSync(realAgy, ideJunc, 'junction');
  fs.symlinkSync(evilTarget, evilLink, 'junction');

  // 1) telemetry-cache: sync flush, restart load, async flush, reload, and untrusted junction refusal
  const convId = '11111111-2222-3333-4444-555555555555';
  const usageCacheFile = path.join(cfgJunc, 'obsidian-prism-usage-rollup-cache.json');
  const mkTel = (file) => ({ _usageCacheFile: file, _localConversationHomeDir: fakeHome, _usageDiskCache: null });
  const rec1 = {
    cascadeId: convId,
    stepCount: 4,
    lastModifiedSec: 1700000100,
    calls: 2,
    days: { '2026-12-19': { input: 100, output: 50, cacheRead: 0, cacheWrite: 0, total: 150, calls: 2 } },
  };
  const tel1 = mkTel(usageCacheFile);
  putUsageDiskCache(tel1, convId, 4, 1700000100, rec1, 'local');
  flushUsageDiskCache(tel1);
  assert.equal(tel1._usageCacheDirty, false);
  assert.equal(fs.existsSync(path.join(realCfg, 'obsidian-prism-usage-rollup-cache.json')), true);

  const tel2 = mkTel(usageCacheFile);
  const loaded2 = loadUsageDiskCache(tel2);
  assert.equal(loaded2.get('local')?.get(convId)?.record?.days?.['2026-12-19']?.total, 150);

  const rec2 = {
    ...rec1,
    stepCount: 6,
    lastModifiedSec: 1700000200,
    calls: 3,
    days: { '2026-12-19': { input: 160, output: 90, cacheRead: 0, cacheWrite: 0, total: 250, calls: 3 } },
  };
  putUsageDiskCache(tel2, convId, 6, 1700000200, rec2, 'local');
  await flushUsageDiskCacheAsync(tel2);
  assert.equal(tel2._usageCacheDirty, false);

  const tel3 = mkTel(usageCacheFile);
  assert.equal(loadUsageDiskCache(tel3).get('local')?.get(convId)?.record?.days?.['2026-12-19']?.total, 250);

  // Untrusted junction cache must neither read nor write
  const evilCacheFile = path.join(evilLink, 'obsidian-prism-usage-rollup-cache.json');
  fs.writeFileSync(
    path.join(evilTarget, 'obsidian-prism-usage-rollup-cache.json'),
    JSON.stringify({ version: 2, scopes: { local: { [convId]: { stepCount: 4, lastModifiedSec: 1700000100, record: rec1 } } } }),
    'utf8'
  );
  const evilTel = mkTel(evilCacheFile);
  assert.equal(loadUsageDiskCache(evilTel).size, 0);
  evilTel._usageDiskCache = new Map([['local', new Map([[convId, { stepCount: 9, lastModifiedSec: 1700000300, record: rec2 }]])]]);
  evilTel._usageCacheDirty = true;
  flushUsageDiskCache(evilTel);
  assert.equal(evilTel._usageCacheDirty, true);

  // 2) local-conversations: allows trusted ~/.gemini/antigravity junction, blocks antigravity-ide & inner junctions
  const convId2 = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
  fs.writeFileSync(path.join(realAgy, 'conversations', `${convId}.db`), 'stub', 'utf8');
  fs.mkdirSync(path.join(realAgy, 'brain', convId), { recursive: true });
  const evilBrainTarget = path.join(tmpRoot, 'evil-brain-dir');
  fs.mkdirSync(evilBrainTarget, { recursive: true });
  fs.symlinkSync(evilBrainTarget, path.join(realAgy, 'brain', convId2), 'junction');

  const appDisc = await discoverLocalConversations({ host: 'app', home: fakeHome });
  assert.equal(appDisc.errors, 0);
  assert.deepEqual(appDisc.conversations.map((c) => c.id), [convId]);

  const ideDisc = await discoverLocalConversations({ host: 'ide', home: fakeHome });
  assert.equal(ideDisc.errors, 0);
  assert.equal(ideDisc.conversations.length, 0);

  // 3) composer-drafts-store: sync + async roundtrip + purge via trusted junction, strict refusal on untrusted junction
  const draftsFile = path.join(cfgJunc, DRAFTS_STORE_FILENAME);
  const d1 = new ComposerDraftsStore({ filePath: draftsFile, homeDir: fakeHome });
  assert.equal(d1.upsert('c:1', 'hello junction').ok, true);
  assert.equal(fs.existsSync(path.join(realCfg, DRAFTS_STORE_FILENAME)), true);
  d1.dispose({ flush: false });

  const d2 = new ComposerDraftsStore({ filePath: draftsFile, homeDir: fakeHome });
  assert.equal(d2.load('c:1').text, 'hello junction');
  assert.equal((await d2.upsertAsync('c:2', 'async junction')).ok, true);
  await d2.flush();
  d2.dispose({ flush: false });

  const d3 = new ComposerDraftsStore({ filePath: draftsFile, homeDir: fakeHome });
  assert.equal((await d3.loadAsync('c:1')).text, 'hello junction');
  assert.equal((await d3.loadAsync('c:2')).text, 'async junction');
  d3.dispose({ flush: false });

  // Concurrent writes via trusted junction path vs resolved physical path must serialize under one write barrier key
  const dJunc = new ComposerDraftsStore({ filePath: draftsFile, homeDir: fakeHome });
  const dReal = new ComposerDraftsStore({ filePath: path.join(realCfg, DRAFTS_STORE_FILENAME), homeDir: fakeHome });
  await Promise.all([dJunc.upsertAsync('c:j', 'via-junction'), dReal.upsertAsync('c:r', 'via-realpath')]);
  await Promise.all([dJunc.flush(), dReal.flush()]);
  dJunc.dispose({ flush: false });
  dReal.dispose({ flush: false });
  const dCheck = new ComposerDraftsStore({ filePath: draftsFile, homeDir: fakeHome });
  assert.equal((await dCheck.loadAsync('c:j')).text, 'via-junction');
  assert.equal((await dCheck.loadAsync('c:r')).text, 'via-realpath');
  dCheck.dispose({ flush: false });

  const purged = await purgeComposerDraftsFileAsync({ filePath: draftsFile, homeDir: fakeHome });
  assert.equal(purged.deleted, true);
  assert.equal(fs.existsSync(path.join(realCfg, DRAFTS_STORE_FILENAME)), false);

  const evilDrafts = new ComposerDraftsStore({ filePath: path.join(evilLink, DRAFTS_STORE_FILENAME), homeDir: fakeHome });
  assert.throws(() => evilDrafts.load('c:1'), /symbolic link/i);
  assert.throws(() => evilDrafts.upsert('c:1', 'x'), /symbolic link/i);
  await assert.rejects(() => evilDrafts.loadAsync('c:1'), /symbolic link/i);
  await assert.rejects(() => evilDrafts.upsertAsync('c:1', 'x'), /symbolic link/i);
  assert.throws(() => purgeComposerDraftsFileSync({ filePath: path.join(evilLink, DRAFTS_STORE_FILENAME), homeDir: fakeHome }), /symbolic link/i);
  await assert.rejects(() => purgeComposerDraftsFileAsync({ filePath: path.join(evilLink, DRAFTS_STORE_FILENAME), homeDir: fakeHome }), /symbolic link/i);
  evilDrafts.dispose({ flush: false });

  // 4) mascot-bond-store: persist & monotonic reload via trusted junction, strict refusal on untrusted junction
  const bondFile = path.join(cfgJunc, MASCOT_BOND_FILENAME);
  const bSync = syncMascotBondSync(
    { pets: { cat: { xp: 42 } }, codex: { poke: { n: 2, p: ['cat'] } }, chroma: true, chromaUpdatedAt: 1234 },
    { bondFile, homeDir: fakeHome }
  );
  assert.equal(bSync.ok, true);
  assert.equal(bSync.written, true);
  assert.equal(fs.existsSync(path.join(realCfg, MASCOT_BOND_FILENAME)), true);

  const bRead = readMascotBondSync({ configDir: cfgJunc, homeDir: fakeHome });
  assert.equal(bRead.ok, true);
  assert.equal(bRead.exists, true);
  assert.equal(bRead.snapshot.pets.cat.xp, 42);
  assert.deepEqual(bRead.snapshot.codex.poke, { n: 2, p: ['cat'] });
  assert.equal(bRead.snapshot.chroma, true);

  const bEmpty = syncMascotBondSync({ v: 1, pets: { cat: { xp: 0 } }, codex: {} }, { bondFile, homeDir: fakeHome });
  assert.equal(bEmpty.ok, true);
  assert.equal(bEmpty.written, false);
  assert.equal(bEmpty.snapshot.pets.cat.xp, 42);

  const evilBond = path.join(evilLink, MASCOT_BOND_FILENAME);
  assert.throws(() => readMascotBondSync({ bondFile: evilBond, homeDir: fakeHome }), /symbolic link/i);
  assert.throws(() => syncMascotBondSync({ pets: { cat: { xp: 10 } } }, { bondFile: evilBond, homeDir: fakeHome }), /symbolic link/i);

  // Also ensure a symlinked file placed directly inside the trusted junction remains refused (when OS permits file symlinks)
  const fileSymTarget = path.join(tmpRoot, 'secret.json');
  const fileSymPath = path.join(realCfg, 'sym-inside-trusted.json');
  fs.writeFileSync(fileSymTarget, '{}', 'utf8');
  let madeFileSym = false;
  try {
    fs.symlinkSync(fileSymTarget, fileSymPath, 'file');
    madeFileSym = true;
  } catch {}
  if (madeFileSym) {
    assert.throws(() => readMascotBondSync({ bondFile: path.join(cfgJunc, 'sym-inside-trusted.json'), homeDir: fakeHome }), /symbolic link/i);
    assert.throws(() => new ComposerDraftsStore({ filePath: path.join(cfgJunc, 'sym-inside-trusted.json'), homeDir: fakeHome }).load('c:1'), /symbolic link/i);
  }
});

test('D14 C2: fs-atomic, archive-storage-probe, brain-archive, and prism-dock-reset honor trusted Windows Gemini root junctions while rejecting arbitrary/child symlinks', { skip: process.platform !== 'win32' }, async (t) => {
  const { probeWindowsStorageBusySync } = await import('../sidecars/daemon/archive-storage-probe.mjs');
  const { assertChainNoSymlinkSync, scanBrainStorageSync } = await import('../sidecars/daemon/brain-archive.mjs');
  const { assertExportAncestorsNoSymlink } = await import('../src/daemon/prism-dock-reset.mjs');

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-win-junc-d14-'));
  const prevHome = process.env.USERPROFILE;
  t.after(() => {
    if (prevHome === undefined) delete process.env.USERPROFILE;
    else process.env.USERPROFILE = prevHome;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  const fakeHome = path.join(tmpRoot, 'home');
  const fakeGemini = path.join(fakeHome, '.gemini');
  const realCfg = path.join(tmpRoot, 'data', 'config');
  const realAgy = path.join(tmpRoot, 'data', 'antigravity');
  const evilTarget = path.join(tmpRoot, 'evil-target');
  const evilLink = path.join(tmpRoot, 'evil-link');
  fs.mkdirSync(fakeGemini, { recursive: true });
  fs.mkdirSync(realCfg, { recursive: true });
  fs.mkdirSync(path.join(realAgy, 'conversations'), { recursive: true });
  fs.mkdirSync(path.join(realAgy, 'brain', '11111111-2222-3333-4444-555555555555'), { recursive: true });
  fs.writeFileSync(path.join(realAgy, 'brain', '11111111-2222-3333-4444-555555555555', 'meta.txt'), 'ok', 'utf8');
  fs.mkdirSync(evilTarget, { recursive: true });

  const cfgJunc = path.join(fakeGemini, 'config');
  const agyJunc = path.join(fakeGemini, 'antigravity');
  fs.symlinkSync(realCfg, cfgJunc, 'junction');
  fs.symlinkSync(realAgy, agyJunc, 'junction');
  fs.symlinkSync(evilTarget, evilLink, 'junction');

  // os.homedir() resolves USERPROFILE dynamically on Windows
  process.env.USERPROFILE = fakeHome;

  // 1) fs-atomic: writeFileAtomicAsync succeeds inside trusted cfgJunc, refuses evilLink
  const okFile = path.join(cfgJunc, 'd14-atomic.json');
  assert.equal(await fsAtomic.writeFileAtomicAsync(okFile, '{"ok":true}\n'), true);
  assert.equal(fs.readFileSync(path.join(realCfg, 'd14-atomic.json'), 'utf8'), '{"ok":true}\n');
  await assert.rejects(() => fsAtomic.writeFileAtomicAsync(path.join(evilLink, 'bad.json'), '{}'), /symbolic link/i);

  // 2) archive-storage-probe: root baseDir junction passes without invalid-or-missing-dir; arbitrary convDir junction fails
  const probeOk = probeWindowsStorageBusySync(path.join(agyJunc, 'conversations'), { recentWriteWindowMs: 1, tasklistFn: () => ({ ok: true, csv: '' }) });
  assert.notEqual(probeOk.reason, 'invalid-or-missing-dir');
  const evilConv = path.join(evilLink, 'conversations');
  fs.mkdirSync(path.join(evilTarget, 'conversations'), { recursive: true });
  const convJunc = path.join(tmpRoot, 'conv-junc');
  fs.symlinkSync(path.join(evilTarget, 'conversations'), convJunc, 'junction');
  const probeBad = probeWindowsStorageBusySync(convJunc, { recentWriteWindowMs: 1, tasklistFn: () => ({ ok: true, csv: '' }) });
  assert.equal(probeBad.busy, true);
  assert.equal(probeBad.reason, 'invalid-or-missing-dir');

  // 3) brain-archive: trusted agyJunc chain passes & scanBrainStorageSync reads GUID dir; evilLink throws
  assert.doesNotThrow(() => assertChainNoSymlinkSync(path.join(agyJunc, 'brain', '11111111-2222-3333-4444-555555555555'), 'brain test'));
  assert.throws(() => assertChainNoSymlinkSync(path.join(evilLink, 'brain'), 'brain test'), /symlink/i);
  const scanOk = scanBrainStorageSync(path.join(agyJunc, 'brain'));
  assert.equal(scanOk.brainCount, 1);

  // 4) prism-dock-reset: trusted cfgJunc passes, evilLink throws
  assert.doesNotThrow(() => assertExportAncestorsNoSymlink(path.join(cfgJunc, 'exports')));
  assert.throws(() => assertExportAncestorsNoSymlink(path.join(evilLink, 'exports')), /symbolic link/i);
});
