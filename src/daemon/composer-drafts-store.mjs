// Ch25 输入框草稿磁盘存储（原子读-合并-写、串行写屏障、符号链接拒绝、原型污染过滤、容量淘汰）
// 仅依赖 node:* 与 ../utils/fs-safe.cjs（零外部依赖、零环依赖）
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { writeFileAtomicAsync } from './fs-atomic.mjs';

const require = createRequire(import.meta.url);
const fsSafe = require('../utils/fs-safe.cjs');

export const DRAFTS_STORE_FILENAME = 'obsidian-prism-drafts.json';
export const DRAFTS_MAX_CHARS = 32768;
export const DRAFTS_MAX_ENTRIES = 80;
export const DRAFTS_MAX_FILE_BYTES = 1048576;
export const DRAFTS_SCHEMA_VERSION = 1;
export const DRAFTS_FORBIDDEN_KEYS = Object.freeze([
  '__proto__', 'constructor', 'prototype', '__defineGetter__', '__defineSetter__', '__lookupGetter__', '__lookupSetter__',
]);
const FORBIDDEN_SET = new Set(DRAFTS_FORBIDDEN_KEYS);
const SCOPE_RE = /^[A-Za-z0-9._:@+%\/-]{1,256}$/;
const CLIENT_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_CLIENT_REVS_PER_SCOPE = 8;

const emptyRecord = () => Object.create(null);
const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const resolveTargetPath = (options = {}) => {
  const custom = options.filePath || options.storePath;
  return typeof custom === 'string' && custom.trim() ? path.resolve(custom.trim()) : resolveComposerDraftsStorePath();
};
export function normalizeClientId(raw) { return typeof raw === 'string' && CLIENT_ID_RE.test(raw) ? raw : ''; }
export function resolveComposerDraftsStorePath() { return path.join(os.homedir(), '.gemini', 'config', DRAFTS_STORE_FILENAME); }
export function normalizeScopeKey(raw) {
  const s = String(raw == null ? '' : raw).trim();
  return (!s || s.length > 256 || /[\u0000\r\n]/.test(s) || !SCOPE_RE.test(s)) ? '' : s;
}
export function normalizeDraftText(raw) {
  return String(raw == null ? '' : raw).replace(/\u0000/g, '').slice(0, DRAFTS_MAX_CHARS);
}

function safeEntries(obj) {
  const out = emptyRecord();
  if (!obj || typeof obj !== 'object') return out;
  for (const [key, value] of Object.entries(obj)) {
    if (FORBIDDEN_SET.has(key)) continue;
    const sk = normalizeScopeKey(key);
    if (!sk || !value || typeof value !== 'object') continue;
    const text = normalizeDraftText(value.text);
    if (text) out[sk] = { text, updatedAt: Number.isFinite(value.updatedAt) ? Number(value.updatedAt) : Date.now() };
  }
  return out;
}
function parseDraftsJson(raw) {
  let data;
  try { data = JSON.parse(raw.replace(/^\uFEFF/, '')); }
  catch { throw new Error('Invalid drafts JSON'); }
  const entries = data?.entries;
  if (data?.version !== DRAFTS_SCHEMA_VERSION || !entries || typeof entries !== 'object' || Array.isArray(entries)) {
    throw new Error('Invalid drafts store format');
  }
  return safeEntries(entries);
}
function applyDelta(target, delta) {
  for (const [k, d] of delta) {
    if (d.op === 'delete') delete target[k];
    else target[k] = { text: d.text, updatedAt: d.updatedAt };
  }
}
function sortAndTrimEntries(entries, keepKey) {
  const ordered = Object.keys(entries)
    .filter((k) => k !== keepKey)
    .sort((a, b) => (entries[a].updatedAt || 0) - (entries[b].updatedAt || 0) || (a < b ? -1 : 1));
  if (keepKey && hasOwn(entries, keepKey)) ordered.push(keepKey);
  while (ordered.length > DRAFTS_MAX_ENTRIES) delete entries[ordered.shift()];
  return ordered;
}
function serializeEntries(entries) {
  const ordered = {};
  for (const key of Object.keys(entries).sort()) ordered[key] = { text: entries[key].text, updatedAt: entries[key].updatedAt };
  return JSON.stringify({ version: DRAFTS_SCHEMA_VERSION, entries: ordered });
}

function resolveSafeDraftsDir(dir, homeDir) {
  return fsSafe.resolveTrustedWindowsGeminiRootJunction(dir, homeDir ? { homeDir } : undefined) || dir;
}
function resolveSafeDraftsFilePath(filePath, homeDir) {
  const resolved = path.resolve(String(filePath || ''));
  const dir = path.dirname(resolved);
  const trusted = fsSafe.resolveTrustedWindowsGeminiRootJunction(dir, homeDir ? { homeDir } : undefined);
  return trusted ? path.join(trusted, path.basename(resolved)) : resolved;
}
function checkStat(st, isDir, target) {
  if (st.isSymbolicLink() || (isDir ? !st.isDirectory() : !st.isFile())) {
    throw new Error(`Refusing symbolic link or non-${isDir ? 'directory' : 'regular'} drafts ${isDir ? 'parent' : 'file'}: ${target}`);
  }
  return st;
}
const lstatSafeSync = (p, isDir, homeDir) => {
  const target = isDir ? resolveSafeDraftsDir(p, homeDir) : p;
  try { return checkStat(fs.lstatSync(target), isDir, p); } catch (err) { if (err?.code === 'ENOENT') return null; throw err; }
};
const lstatSafeAsync = async (p, isDir, homeDir) => {
  const target = isDir ? resolveSafeDraftsDir(p, homeDir) : p;
  try { return checkStat(await fs.promises.lstat(target), isDir, p); } catch (err) { if (err?.code === 'ENOENT') return null; throw err; }
};
function assertSafeFileSync(filePath, checkRealpath = false, homeDir) {
  const resolved = resolveSafeDraftsFilePath(filePath, homeDir);
  const st = lstatSafeSync(resolved, false, homeDir);
  lstatSafeSync(path.dirname(resolved), true, homeDir);
  if (st && checkRealpath) fsSafe.assertSafeRegularFileSync(resolved, Number.MAX_SAFE_INTEGER);
  return st;
}
async function assertSafeFileAsync(filePath, checkRealpath = false, homeDir) {
  const resolved = resolveSafeDraftsFilePath(filePath, homeDir);
  const dir = path.dirname(resolved);
  const st = await lstatSafeAsync(resolved, false, homeDir);
  await lstatSafeAsync(dir, true, homeDir);
  if (st && checkRealpath) {
    try {
      const [real, realParent] = await Promise.all([fs.promises.realpath(resolved), fs.promises.realpath(dir)]);
      if (fsSafe.normalizeFsComparePath(real) !== fsSafe.normalizeFsComparePath(path.join(realParent, path.basename(resolved)))) {
        throw new Error(`Refusing reparse point or redirected file: ${resolved}`);
      }
    } catch (err) { if (/Refusing /.test(String(err?.message || ''))) throw err; }
  }
  return st;
}

const DIRTY_STORE_REFS = new Set();
const FILE_WRITE_BARRIERS = new Map();
let beforeExitArmed = false;
const barrierKeyForPath = (filePath, homeDir) => {
  try {
    const resolved = resolveSafeDraftsFilePath(filePath, homeDir);
    let canonical = resolved;
    try { canonical = path.join(fs.realpathSync.native(path.dirname(resolved)), path.basename(resolved)); } catch {}
    return fsSafe.normalizeFsComparePath(canonical);
  } catch {
    return fsSafe.normalizeFsComparePath(filePath);
  }
};
const hasActiveFileBarrier = (filePath, homeDir) => FILE_WRITE_BARRIERS.has(barrierKeyForPath(filePath, homeDir));

function enqueueFileBarrier(filePath, taskFn, homeDir) {
  const key = barrierKeyForPath(filePath, homeDir);
  const prev = FILE_WRITE_BARRIERS.get(key) || Promise.resolve();
  const run = prev.catch(() => {}).then(taskFn);
  const tracked = run.catch(() => {}).then(() => { if (FILE_WRITE_BARRIERS.get(key) === tracked) FILE_WRITE_BARRIERS.delete(key); });
  FILE_WRITE_BARRIERS.set(key, tracked);
  return run;
}
function syncBeforeExitRegistration() {
  const want = DIRTY_STORE_REFS.size > 0;
  if (want === beforeExitArmed) return;
  beforeExitArmed = want;
  if (want) process.once('beforeExit', onProcessBeforeExit);
  else process.removeListener('beforeExit', onProcessBeforeExit);
}
function onProcessBeforeExit() {
  beforeExitArmed = false;
  for (const ref of Array.from(DIRTY_STORE_REFS)) {
    const store = ref.deref();
    DIRTY_STORE_REFS.delete(ref);
    if (store && !store._disposed && store._dirty) { try { store.flushSync(); } catch {} }
  }
}

export function purgeComposerDraftsFileSync(options = {}) {
  const target = resolveSafeDraftsFilePath(resolveTargetPath(options), options.homeDir);
  if (!assertSafeFileSync(target, false, options.homeDir)) return { ok: true, existed: false, deleted: false };
  fs.unlinkSync(target);
  return { ok: true, existed: true, deleted: true };
}
export async function purgeComposerDraftsFileAsync(options = {}) {
  const target = resolveSafeDraftsFilePath(resolveTargetPath(options), options.homeDir);
  if (!(await assertSafeFileAsync(target, false, options.homeDir))) return { ok: true, existed: false, deleted: false };
  try { await fs.promises.unlink(target); return { ok: true, existed: true, deleted: true }; }
  catch (err) { if (err?.code === 'ENOENT') return { ok: true, existed: false, deleted: false }; throw err; }
}

export class ComposerDraftsStore {
  constructor(options = {}) {
    this.filePath = resolveTargetPath(options);
    this._homeDir = typeof options.homeDir === 'string' && options.homeDir.trim() ? options.homeDir.trim() : undefined;
    this.entries = emptyRecord();
    this._scopeRevs = new Map();
    this._pendingDelta = new Map();
    this._opSeq = 0; this._writeEpoch = 0; this._activeOps = 0;
    this._loaded = false; this._dirty = false; this._disposed = false; this._shuttingDown = false;
    this._diskMtimeMs = -1; this._diskSize = -1;
    this._flushTimer = null; this._flushingPromise = null; this._loadPromise = null;
    this._persistWaiter = null; this._awaitingPersist = false;
    this._idleWaiters = []; this._lastKeepKey = ''; this._selfRef = new WeakRef(this);
    this._debounceMs = Number.isFinite(options.debounceMs) && options.debounceMs >= 0 ? Number(options.debounceMs) : 350;
  }

  _aborted(extra) { return { ok: false, error: this._disposed ? 'store_disposed' : 'store_cleared', ...extra }; }
  _clearFlushTimer() { if (this._flushTimer) { clearTimeout(this._flushTimer); this._flushTimer = null; } }
  _readEntry(sk) {
    const hit = hasOwn(this.entries, sk) ? this.entries[sk] : null;
    return { ok: true, scopeKey: sk, text: hit ? hit.text : '', updatedAt: hit ? hit.updatedAt : 0, found: Boolean(hit) };
  }
  _ensurePersistWaiter() {
    if (!this._persistWaiter || this._persistWaiter.settled) {
      let resolve, reject;
      const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
      promise.catch(() => {});
      this._persistWaiter = { promise, resolve, reject, settled: false };
    }
    return this._persistWaiter;
  }
  _settlePersistWaiter(waiter, ok, value) {
    if (!waiter || waiter.settled) return;
    waiter.settled = true;
    if (this._persistWaiter === waiter) { this._persistWaiter = null; this._awaitingPersist = false; }
    if (ok) waiter.resolve(value); else waiter.reject(value);
  }

  waitForPersist() {
    if (this._disposed || this._shuttingDown) {
      this._clearFlushTimer();
      if (this._flushingPromise) return this._flushingPromise;
      return this._disposed ? Promise.resolve({ ok: false, error: 'store_disposed', flushed: false }) : this._dirty ? this.flush() : Promise.resolve({ ok: true, flushed: false });
    }
    if (this._persistWaiter && !this._persistWaiter.settled) {
      this._awaitingPersist = true; this._flushTimer?.ref?.();
      return this._persistWaiter.promise;
    }
    if (this._flushingPromise) return this._flushingPromise;
    return this._dirty ? this.flush() : Promise.resolve({ ok: true, flushed: false });
  }

  _setDirty(dirty) {
    this._dirty = Boolean(dirty);
    if (dirty && !this._disposed) DIRTY_STORE_REFS.add(this._selfRef); else DIRTY_STORE_REFS.delete(this._selfRef);
    syncBeforeExitRegistration();
  }
  _resetState(reason, { resetDiskStat = false } = {}) {
    this._clearFlushTimer(); this._writeEpoch += 1; this._pendingDelta.clear();
    this.entries = emptyRecord(); this._scopeRevs.clear(); this._lastKeepKey = '';
    if (resetDiskStat) { this._diskMtimeMs = -1; this._diskSize = -1; }
    this._loaded = true; this._setDirty(false);
    if (reason) this._settlePersistWaiter(this._persistWaiter, false, new Error(reason));
  }
  _scheduleDebouncedFlush() {
    this._clearFlushTimer();
    if (this._disposed || this._shuttingDown) return;
    this._ensurePersistWaiter();
    this._flushTimer = setTimeout(() => { this._flushTimer = null; this.flush().catch(() => {}); }, this._debounceMs);
    if (!this._awaitingPersist) this._flushTimer.unref?.();
  }

  async _readDiskEntriesAsync() {
    const safeFile = resolveSafeDraftsFilePath(this.filePath, this._homeDir);
    const st = await assertSafeFileAsync(safeFile, true, this._homeDir);
    if (!st) return { entries: emptyRecord(), mtimeMs: -1, size: -1 };
    if (st.size > DRAFTS_MAX_FILE_BYTES) throw new Error('Drafts file too large');
    const entries = parseDraftsJson(await fs.promises.readFile(safeFile, 'utf8'));
    return { entries, mtimeMs: st.mtimeMs, size: st.size };
  }
  async _syncFromDiskAsync() {
    const startEpoch = this._writeEpoch;
    const st = await assertSafeFileAsync(this.filePath, false, this._homeDir);
    if (this._disposed || this._writeEpoch !== startEpoch || this._dirty) return false;
    if (!st) {
      const changed = !this._loaded || this._diskMtimeMs !== -1 || this._diskSize !== -1;
      if (changed) { this.entries = emptyRecord(); this._diskMtimeMs = -1; this._diskSize = -1; this._loaded = true; }
      return changed;
    }
    if (this._loaded && st.mtimeMs === this._diskMtimeMs && st.size === this._diskSize) return false;
    const disk = await this._readDiskEntriesAsync();
    if (this._disposed || this._writeEpoch !== startEpoch || this._dirty) return false;
    this.entries = disk.entries; this._diskMtimeMs = disk.mtimeMs; this._diskSize = disk.size; this._loaded = true;
    return true;
  }
  _ensureLoadedAsync({ checkExternal = false } = {}) {
    if (this._loaded && (this._dirty || !checkExternal)) return Promise.resolve(false);
    if (this._loadPromise) return this._loadPromise;
    this._loadPromise = this._syncFromDiskAsync().finally(() => { this._loadPromise = null; });
    return this._loadPromise;
  }

  _isStaleRev(scopeKey, clientId, rev) {
    if (!(Number.isSafeInteger(rev) && rev > 0)) return false;
    const clientMap = this._scopeRevs.get(scopeKey);
    return Boolean(clientMap && rev < (clientMap.get(normalizeClientId(clientId) || '__default__') || 0));
  }
  _recordClientRev(scopeKey, clientId, rev) {
    if (!(Number.isSafeInteger(rev) && rev > 0)) return;
    let clientMap = this._scopeRevs.get(scopeKey);
    if (!clientMap) { clientMap = new Map(); this._scopeRevs.set(scopeKey, clientMap); }
    const ck = normalizeClientId(clientId) || '__default__';
    clientMap.set(ck, Math.max(rev, clientMap.get(ck) || 0));
    if (clientMap.size > MAX_CLIENT_REVS_PER_SCOPE) clientMap.delete(clientMap.keys().next().value);
  }

  _readDisk() {
    const safeFile = resolveSafeDraftsFilePath(this.filePath, this._homeDir);
    const st = assertSafeFileSync(safeFile, false, this._homeDir);
    if (st?.size > DRAFTS_MAX_FILE_BYTES) throw new Error('Drafts file too large');
    return { version: DRAFTS_SCHEMA_VERSION, entries: st ? parseDraftsJson(fs.readFileSync(safeFile, 'utf8')) : emptyRecord() };
  }
  _enforceLimits(entries, keepKey) {
    const ordered = sortAndTrimEntries(entries, keepKey);
    let json = serializeEntries(entries);
    while (Buffer.byteLength(json, 'utf8') > DRAFTS_MAX_FILE_BYTES && ordered.length > 1) {
      delete entries[ordered.shift()]; json = serializeEntries(entries);
    }
    return json;
  }
  _commit(entries, keepKey) {
    const json = this._enforceLimits(entries, keepKey);
    const safeFile = resolveSafeDraftsFilePath(this.filePath, this._homeDir);
    assertSafeFileSync(safeFile, true, this._homeDir);
    fsSafe.writeFileAtomicNoSymlinkSync(safeFile, json, { mkdir: true, mode: 0o600, maxBytes: DRAFTS_MAX_FILE_BYTES, checkExistingRegular: false });
    this.entries = entries; this._loaded = true; this._setDirty(false);
    try { const st = fs.lstatSync(safeFile); this._diskMtimeMs = st.mtimeMs; this._diskSize = st.size; } catch {}
    return { version: DRAFTS_SCHEMA_VERSION, entries, json };
  }
  async _commitAsync(entries, keepKey, iterEpoch) {
    if (this._disposed || this._writeEpoch !== iterEpoch) return { aborted: true, entries, json: '' };
    const json = this._enforceLimits(entries, keepKey);
    const safeFile = resolveSafeDraftsFilePath(this.filePath, this._homeDir);
    const dir = path.dirname(safeFile);
    await lstatSafeAsync(dir, true, this._homeDir);
    await fs.promises.mkdir(dir, { recursive: true, mode: 0o700 });
    await assertSafeFileAsync(safeFile, true, this._homeDir);
    const wrote = await writeFileAtomicAsync(safeFile, json, { mode: 0o600, shouldAbort: () => this._disposed || this._writeEpoch !== iterEpoch });
    if (!wrote) return { aborted: true, entries, json };
    let mtimeMs = -1, size = -1;
    try { const st = await fs.promises.lstat(safeFile); if (!st.isSymbolicLink() && st.isFile()) { mtimeMs = st.mtimeMs; size = st.size; } } catch {}
    return { aborted: false, entries, json, mtimeMs, size };
  }

  async _runFlushLoop() {
    let flushed = false;
    try {
      while (this._dirty && !this._disposed) {
        await enqueueFileBarrier(this.filePath, async () => {
          if (this._disposed || !this._dirty) return;
          const iterEpoch = this._writeEpoch;
          const waiter = this._persistWaiter;
          if (waiter && this._persistWaiter === waiter) this._persistWaiter = null;
          const abortWaiter = () => {
            if (this._disposed || this._writeEpoch !== iterEpoch) { this._settlePersistWaiter(waiter, false, new Error(this._aborted().error)); return true; }
            return false;
          };
          const snap = new Map(Array.from(this._pendingDelta, ([k, v]) => [k, { ...v }]));
          if (snap.size === 0) { this._setDirty(false); this._settlePersistWaiter(waiter, true, { ok: true, flushed }); return; }
          try {
            const disk = await this._readDiskEntriesAsync();
            if (abortWaiter()) return;
            const merged = safeEntries(disk.entries);
            applyDelta(merged, snap);
            const committed = await this._commitAsync(merged, this._lastKeepKey || '', iterEpoch);
            if (committed.aborted || abortWaiter()) return;
            for (const [k, v] of snap) if (this._pendingDelta.get(k)?.opSeq === v.opSeq) this._pendingDelta.delete(k);
            const nextMem = safeEntries(committed.entries);
            applyDelta(nextMem, this._pendingDelta);
            if (this._lastKeepKey) sortAndTrimEntries(nextMem, this._lastKeepKey);
            this.entries = nextMem;
            if (committed.mtimeMs >= 0) { this._diskMtimeMs = committed.mtimeMs; this._diskSize = committed.size; }
            this._loaded = true; flushed = true;
            if (this._pendingDelta.size === 0) this._setDirty(false);
            this._settlePersistWaiter(waiter, true, { ok: true, flushed: true });
          } catch (err) {
            this._settlePersistWaiter(waiter, false, err);
            this._settlePersistWaiter(this._persistWaiter, false, err);
            throw err;
          }
        }, this._homeDir);
      }
    } finally { if (!this._dirty || this._disposed || this._shuttingDown) this._clearFlushTimer(); }
    return { ok: true, flushed };
  }

  flush() {
    this._clearFlushTimer();
    if (this._flushingPromise) return this._flushingPromise;
    if (this._disposed || !this._dirty) return Promise.resolve({ ok: true, flushed: false });
    this._flushingPromise = this._runFlushLoop().finally(() => { this._flushingPromise = null; });
    return this._flushingPromise;
  }

  flushSync() {
    this._clearFlushTimer();
    if (!this._dirty) return { ok: true, flushed: false };
    this._writeEpoch += 1;
    try {
      const merged = safeEntries(this._readDisk().entries);
      applyDelta(merged, this._pendingDelta);
      this._commit(merged, this._lastKeepKey || '');
      this._pendingDelta.clear();
      this._settlePersistWaiter(this._persistWaiter, true, { ok: true, flushed: true });
      return { ok: true, flushed: true };
    } catch (err) { this._settlePersistWaiter(this._persistWaiter, false, err); throw err; }
  }

  dispose({ flush = true } = {}) {
    if (this._disposed) return;
    this._clearFlushTimer();
    if (flush && this._dirty) this.flushSync();
    else {
      this._writeEpoch += 1; this._pendingDelta.clear(); this._setDirty(false);
      this._settlePersistWaiter(this._persistWaiter, false, new Error('store_disposed'));
    }
    this._disposed = true;
  }

  async shutdown() {
    if (this._disposed) { this._clearFlushTimer(); if (this._flushingPromise) { try { await this._flushingPromise; } catch {} } return { ok: true, flushed: false }; }
    this._shuttingDown = true;
    try {
      while (this._activeOps > 0) await new Promise((r) => this._idleWaiters.push(r));
      this._clearFlushTimer();
      return (this._dirty || this._flushingPromise) ? await this.flush() : { ok: true, flushed: false };
    } finally { this._disposed = true; this._clearFlushTimer(); this._setDirty(false); this._shuttingDown = false; }
  }

  disableAndPurgeAsync({ dispose = true } = {}) {
    if (dispose) this._disposed = true;
    this._resetState(dispose ? 'store_disposed' : 'store_purged', { resetDiskStat: true });
    const purgeOpts = this._homeDir ? { filePath: this.filePath, homeDir: this._homeDir } : { filePath: this.filePath };
    if (!this._flushingPromise && !hasActiveFileBarrier(this.filePath, this._homeDir)) return Promise.resolve(purgeComposerDraftsFileSync(purgeOpts));
    const myEpoch = this._writeEpoch;
    return enqueueFileBarrier(this.filePath, async () => {
      if (this._flushingPromise) { try { await this._flushingPromise; } catch {} }
      if (!dispose && this._writeEpoch !== myEpoch) return { ok: true, aborted: true, deleted: false };
      return purgeComposerDraftsFileAsync(purgeOpts);
    }, this._homeDir);
  }

  async loadAsync(scopeKey) {
    if (this._disposed || this._shuttingDown) return { ok: false, error: 'store_disposed', text: '', found: false };
    const sk = normalizeScopeKey(scopeKey);
    if (!sk) return { ok: false, error: 'invalid_scope_key', text: '', found: false };
    const opEpoch = this._writeEpoch;
    await this._ensureLoadedAsync({ checkExternal: true });
    return (this._disposed || this._writeEpoch !== opEpoch) ? this._aborted({ text: '', found: false }) : this._readEntry(sk);
  }

  async _trackActiveOp(fn) {
    this._activeOps += 1;
    try { return await fn(); } finally {
      if (this._activeOps > 0) this._activeOps -= 1;
      if (this._activeOps === 0 && this._idleWaiters.length > 0) for (const wake of this._idleWaiters.splice(0)) wake();
    }
  }

  async _withScopeOp(scopeKey, rev, clientId, checkExternal, extra, fn) {
    if (this._disposed || this._shuttingDown) return { ok: false, error: 'store_disposed', ...extra };
    const sk = normalizeScopeKey(scopeKey);
    if (!sk) return { ok: false, error: 'invalid_scope_key' };
    if (this._isStaleRev(sk, clientId, rev)) return { ok: true, stale: true, scopeKey: sk, ...extra };
    const opEpoch = this._writeEpoch;
    return this._trackActiveOp(async () => {
      await this._ensureLoadedAsync({ checkExternal });
      if (this._disposed || this._writeEpoch !== opEpoch) return this._aborted(extra);
      if (this._isStaleRev(sk, clientId, rev)) return { ok: true, stale: true, scopeKey: sk, ...extra };
      return await fn(sk, opEpoch);
    });
  }

  _applyAsyncDelta(sk, delta, rev, clientId) {
    if (delta) {
      if (delta.op === 'delete') { delete this.entries[sk]; if (this._lastKeepKey === sk) this._lastKeepKey = ''; }
      else { this.entries[sk] = { text: delta.text, updatedAt: delta.updatedAt }; sortAndTrimEntries(this.entries, sk); this._lastKeepKey = sk; }
      this._pendingDelta.set(sk, { ...delta, opSeq: ++this._opSeq });
      this._setDirty(true); this._scheduleDebouncedFlush();
    }
    this._recordClientRev(sk, clientId, rev);
  }

  async _deleteLoadedAsync(sk, rev, clientId, opEpoch, withCount) {
    let existed = hasOwn(this.entries, sk);
    if (!existed && this._dirty) existed = hasOwn((await this._readDiskEntriesAsync()).entries, sk);
    if (this._disposed || this._writeEpoch !== opEpoch) return this._aborted(withCount ? null : { deleted: false });
    this._applyAsyncDelta(sk, existed ? { op: 'delete', text: '', updatedAt: 0 } : null, rev, clientId);
    return withCount ? { ok: true, scopeKey: sk, deleted: true, count: Object.keys(this.entries).length } : { ok: true, scopeKey: sk, deleted: existed };
  }

  upsertAsync(scopeKey, text, updatedAt, rev, clientId) {
    return this._withScopeOp(scopeKey, rev, clientId, false, null, async (sk, opEpoch) => {
      const clean = normalizeDraftText(text);
      if (!clean) return this._deleteLoadedAsync(sk, rev, clientId, opEpoch, true);
      const ts = Number.isFinite(updatedAt) ? Number(updatedAt) : Date.now();
      this._applyAsyncDelta(sk, { op: 'upsert', text: clean, updatedAt: ts }, rev, clientId);
      return { ok: true, scopeKey: sk, deleted: false, updatedAt: ts, count: Object.keys(this.entries).length };
    });
  }

  deleteAsync(scopeKey, rev, clientId) {
    return this._withScopeOp(scopeKey, rev, clientId, !this._dirty, { deleted: false }, (sk, opEpoch) =>
      this._deleteLoadedAsync(sk, rev, clientId, opEpoch, false));
  }

  async clearAsync() {
    if (this._disposed || this._shuttingDown) return { ok: false, error: 'store_disposed' };
    this._resetState('store_cleared');
    const myEpoch = this._writeEpoch;
    return this._trackActiveOp(() => enqueueFileBarrier(this.filePath, async () => {
      if (this._disposed || this._writeEpoch !== myEpoch) return this._aborted();
      const committed = await this._commitAsync(emptyRecord(), '', myEpoch);
      if (committed.aborted || this._disposed || this._writeEpoch !== myEpoch) return this._aborted();
      if (committed.mtimeMs >= 0) { this._diskMtimeMs = committed.mtimeMs; this._diskSize = committed.size; }
      return { ok: true, count: Object.keys(this.entries).length };
    }, this._homeDir));
  }

  _prepareSyncMut(scopeKey, rev, clientId, extra) {
    const sk = normalizeScopeKey(scopeKey);
    if (!sk) return { done: { ok: false, error: 'invalid_scope_key' } };
    if (this._isStaleRev(sk, clientId, rev)) return { done: { ok: true, stale: true, scopeKey: sk, ...extra } };
    if (this._dirty) this.flushSync();
    this._clearFlushTimer(); this._writeEpoch += 1;
    return { sk };
  }

  load(scopeKey) {
    const sk = normalizeScopeKey(scopeKey);
    if (!sk) return { ok: false, error: 'invalid_scope_key', text: '', found: false };
    if (this._dirty) this.flushSync();
    this.entries = this._readDisk().entries; this._loaded = true;
    return this._readEntry(sk);
  }

  upsert(scopeKey, text, updatedAt, rev, clientId) {
    const prep = this._prepareSyncMut(scopeKey, rev, clientId);
    if (prep.done) return prep.done;
    const entries = this._readDisk().entries;
    const clean = normalizeDraftText(text);
    const ts = Number.isFinite(updatedAt) ? Number(updatedAt) : Date.now();
    if (!clean) delete entries[prep.sk]; else entries[prep.sk] = { text: clean, updatedAt: ts };
    const committed = this._commit(entries, prep.sk);
    this._recordClientRev(prep.sk, clientId, rev);
    return { ok: true, scopeKey: prep.sk, deleted: !clean, ...(clean ? { updatedAt: ts } : {}), count: Object.keys(committed.entries).length };
  }

  delete(scopeKey, rev, clientId) {
    const prep = this._prepareSyncMut(scopeKey, rev, clientId, { deleted: false });
    if (prep.done) return prep.done;
    const disk = this._readDisk();
    const existed = hasOwn(disk.entries, prep.sk);
    if (existed) { delete disk.entries[prep.sk]; this._commit(disk.entries, ''); }
    else { this.entries = disk.entries; this._loaded = true; }
    this._recordClientRev(prep.sk, clientId, rev);
    return { ok: true, scopeKey: prep.sk, deleted: existed };
  }

  clear() {
    assertSafeFileSync(this.filePath, false, this._homeDir);
    this._resetState('store_cleared');
    const committed = this._commit(emptyRecord(), '');
    return { ok: true, count: Object.keys(committed.entries).length };
  }

  purgeDraftsSync() {
    this._resetState('store_purged', { resetDiskStat: true });
    const purgeOpts = this._homeDir ? { filePath: this.filePath, homeDir: this._homeDir } : { filePath: this.filePath };
    const res = purgeComposerDraftsFileSync(purgeOpts);
    if (hasActiveFileBarrier(this.filePath, this._homeDir)) {
      const myEpoch = this._writeEpoch;
      enqueueFileBarrier(this.filePath, async () => {
        if (!this._dirty && this._writeEpoch === myEpoch) await purgeComposerDraftsFileAsync(purgeOpts);
      }, this._homeDir).catch(() => {});
    }
    return res;
  }

  getStats() {
    const keys = Object.keys(this.entries);
    return { filePath: this.filePath, count: keys.length, scopeKeys: keys };
  }
}
