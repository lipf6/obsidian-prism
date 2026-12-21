#!/usr/bin/env node
// Obsidian Prism — Safe Antigravity Conversation Storage Health & Archiver (move-only, fail-closed, anti-symlink)

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import _fa from '../../src/utils/fs-atomic.cjs';
import _sl from '../../src/utils/service-locale.cjs';
import _sm from '../../src/utils/service-messages-storage.cjs';
import {
  ARCHIVE_LOCK_TTL_MS,
  isArchiveOwnerProcessAlive,
  getDefaultAntigravityDir,
  getDefaultConversationsDir,
  getDefaultArchiveDir,
  inspectActiveArchiveTask,
  readSafeJsonObjectSync,
  clearTaskFileIfMatches,
  writeActiveArchiveTask,
  clearActiveArchiveTask,
  withArchiveLockGuard,
} from './archive-lock-guard.mjs';
import {
  sanitizeTitleForReport,
  WORKBENCH_SUPPORTED_LANGS,
  normalizeWorkbenchLang,
  getStorageWorkbenchLabels,
  formatStorageDetailReport,
} from './archive-workbench-i18n.mjs';
import {
  readWindowsUserGoMemLimitSync,
  getDefaultWindowsAppStoragePath,
  suspendWindowsRunInBackgroundForQuit,
  readLinuxEnvDGoMemLimit,
  resolveLinuxHostExecutable,
  normalizeLoopbackCdpPort,
  normalizeExpectedBrowserWsPath,
  requestCdpBrowserClose,
  requestGracefulHostQuit,
  launchHostWithCdpFlag,
  resolveArchiveNodeRuntime,
  buildSafeArchiveTaskPayload,
  spawnDetachedArchiveTask,
} from './archive-host-control.mjs';
import {
  WIN_HOST_PROCESS_RE,
  WIN_LS_ONLY_PROCESS_RE,
  WIN_AGY_ONLY_PROCESS_RE,
  WIN_ANTIGRAVITY_EXE_RE,
  POSIX_LS_RE,
  POSIX_ANTIGRAVITY_APP_RE,
  POSIX_DESKTOP_MAIN_APP_RE,
  POSIX_HOST_ARGV0_RE,
  POSIX_ELECTRON_APP_RE,
  POSIX_SELF_SCRIPT_RE,
  isIsolatedExternalAgyCommandLine,
  isPosixPluginSidecarCommandLine,
  parseCsvFields,
  decodeWindowsConsoleOutput,
  isWindowlessTasklistTitle,
  isPidAliveSync,
  parseWindowsTasklistCsvDetailed,
  parseWindowsTasklistCsv,
  parsePosixProcessList,
  inspectLanguageServerProcesses,
  isLanguageServerRunning,
  createLoopRunningChecker,
  evaluateWindowsHostExitGateSync,
  evaluateWindowsHostExitGateAsync,
  evaluateWindowsFastLoopGuardSync,
  probeWindowsLockfileReleasedSync,
  resolveWindowsAntigravityLockfilePath,
  parseWindowsTasklistMemoryCsv,
  parseWindowsAgyFamilyMemoryCsv,
  parsePosixPsRss,
  getLanguageServerMemoryStatsAsync,
  getAgyFamilyMemoryStatsAsync,
  getCombinedMemoryStatsAsync,
} from './archive-process-gate.mjs';
import { sampleStorageSettleSnapshot, checkDesktopHostAbsentAfterFailure } from './archive-storage-probe.mjs';
import {
  getDefaultBrainDir,
  scanBrainStorageSync,
  scanBrainStorageAsync,
  clearBrainScanCache,
  archiveBrainForItems,
  restoreBrainForItem,
  hasBrainRestoreConflictSync,
} from './brain-archive.mjs';
export {
  ARCHIVE_LOCK_TTL_MS,
  isArchiveOwnerProcessAlive,
  getDefaultAntigravityDir,
  getDefaultConversationsDir,
  getDefaultArchiveDir,
  inspectActiveArchiveTask,
  writeActiveArchiveTask,
  clearActiveArchiveTask,
  sanitizeTitleForReport,
  WORKBENCH_SUPPORTED_LANGS,
  normalizeWorkbenchLang,
  getStorageWorkbenchLabels,
  formatStorageDetailReport,
  readWindowsUserGoMemLimitSync,
  getDefaultWindowsAppStoragePath,
  suspendWindowsRunInBackgroundForQuit,
  readLinuxEnvDGoMemLimit,
  resolveLinuxHostExecutable,
  requestCdpBrowserClose,
  requestGracefulHostQuit,
  launchHostWithCdpFlag,
  resolveArchiveNodeRuntime,
  spawnDetachedArchiveTask,
  isIsolatedExternalAgyCommandLine,
  isPosixPluginSidecarCommandLine,
  parseWindowsTasklistCsvDetailed,
  parseWindowsTasklistCsv,
  parsePosixProcessList,
  inspectLanguageServerProcesses,
  isLanguageServerRunning,
  createLoopRunningChecker,
  evaluateWindowsHostExitGateSync,
  evaluateWindowsHostExitGateAsync,
  evaluateWindowsFastLoopGuardSync,
  parseWindowsTasklistMemoryCsv,
  parseWindowsAgyFamilyMemoryCsv,
  parsePosixPsRss,
  getLanguageServerMemoryStatsAsync,
  getAgyFamilyMemoryStatsAsync,
  getCombinedMemoryStatsAsync,
  getDefaultBrainDir,
  scanBrainStorageSync,
  scanBrainStorageAsync,
};
const {
  writeFileAtomicAsync,
  assertPathChainNoSymlinks,
  assertPathChainNoSymlinksAsync,
  ensureSafeDir,
  ensureSafeDirAsync,
  atomicWriteTextExclusiveSync,
  atomicWriteJsonSync,
  assertSafeHelperPath,
} = _fa;
const { resolveServiceLocale, detectSystemServiceLocale } = _sl;
const { getStorageMessage: sMsg, sanitizeBatchEchoText } = _sm;

const GUID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const DB_FILE_RE = /^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})\.db(?:-(wal|shm))?$/i;
const BATCH_NAME_RE = /^batch-[0-9T-]+(?:-[a-f0-9]{8})?$/;
const RUNNING_STATUS_RE = /RUNNING|IN_PROGRESS|GENERATING|ACTIVE/i;
const INDEX_FILENAME = '.last-catalog-index.json';
const LAST_ARCHIVE_RESULT_FILENAME = '.last-archive-result.json';
const PENDING_ARCHIVE_TASK_FILENAME = '.archive-task-pending.json';
export const WARN_TOTAL_MB = 1536;
export const WARN_SUBAGENT_MB = 512;
export const WARN_LS_MEMORY_MB = 4096;
export const AUTO_ARCHIVE_SUBAGENT_MAX_AGE_HOURS = 2;
const DEFAULT_SUBAGENT_MAX_AGE_HOURS = 6;
const DEFAULT_MAIN_MAX_AGE_DAYS = 14;
const DEFAULT_KEEP_RECENT_MAIN = 20;
const MAX_CATALOG_ENTRIES = 8000;
const ARCHIVE_TRACE_FILENAME = 'archive-trace.log';
const MAX_ARCHIVE_TRACE_BYTES = 512 * 1024;

function isRunningTrajectoryStatus(status) {
  if (status === 2 || status === '2' || status === 'CASCADE_RUN_STATUS_2') return true;
  return RUNNING_STATUS_RE.test(String(status || ''));
}

function createExclusiveBatchDir(archiveRoot, now = Date.now()) {
  const safeRoot = ensureSafeDir(archiveRoot);
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-').slice(0, 19);
  for (let attempt = 0; attempt < 5; attempt++) {
    const suffix = crypto.randomBytes(4).toString('hex');
    const batchName = `batch-${stamp}-${suffix}`;
    const batchDir = path.join(safeRoot, batchName);
    try {
      fs.mkdirSync(batchDir, { mode: 0o700 });
      assertPathChainNoSymlinks(batchDir, 'batch directory');
      return { batchName, batchDir };
    } catch (err) {
      if (err && err.code === 'EEXIST') continue;
      throw err;
    }
  }
  throw new Error('Unable to allocate unique batch directory');
}

function withArchiveLock(archiveDir, fn, lang = 'en', opts = {}) {
  return withArchiveLockGuard(archiveDir, fn, opts, {
    ensureSafeDirFn: ensureSafeDir,
    assertSafeChainFn: assertPathChainNoSymlinks,
    formatLockedError: (lockPath) => sMsg('archiveLocked', lang, { lockPath }),
  });
}

function statCheckedFileSync(filePath, label, trustedParentDirs) {
  if (!trustedParentDirs) return assertPathChainNoSymlinks(filePath, label);
  let st = null;
  try { st = fs.lstatSync(filePath); } catch (err) { if (!err || err.code !== 'ENOENT') throw err; }
  if (st && st.isSymbolicLink()) throw new Error(`Refusing symbolic link in ${label}: ${filePath}`);
  return st;
}

function safeMoveFileSync(src, dst, { trustedParentDirs = false, onBeforeCommit = null } = {}) {
  const srcStat = statCheckedFileSync(src, 'source file', trustedParentDirs);
  if (!srcStat || !srcStat.isFile()) throw new Error(`Source is not a regular file: ${src}`);
  const dstStat = statCheckedFileSync(dst, 'destination file', trustedParentDirs);
  if (dstStat) throw new Error(`Destination already exists: ${dst}`);
  if (!trustedParentDirs) ensureSafeDir(path.dirname(dst));
  try {
    fs.renameSync(src, dst);
  } catch (err) {
    if (err && err.code === 'EXDEV') {
      const tmp = `${dst}.copy.${crypto.randomBytes(8).toString('hex')}`;
      try {
        fs.copyFileSync(src, tmp, fs.constants.COPYFILE_EXCL);
        const copied = fs.lstatSync(tmp);
        if (copied.isSymbolicLink() || !copied.isFile() || copied.size !== srcStat.size) {
          throw new Error(`Cross-device copy verification failed for ${path.basename(src)}`);
        }
        if (typeof onBeforeCommit === 'function') onBeforeCommit();
        fs.renameSync(tmp, dst);
        fs.unlinkSync(src);
      } catch (copyErr) {
        try { fs.unlinkSync(tmp); } catch {}
        throw copyErr;
      }
      return;
    }
    throw err;
  }
}

export function appendArchiveTrace(archiveDir, event, detail = {}) {
  try {
    const safeDir = ensureSafeDir(archiveDir || getDefaultArchiveDir());
    const logPath = path.join(safeDir, ARCHIVE_TRACE_FILENAME);
    assertPathChainNoSymlinks(logPath, 'archive trace log');
    try {
      const st = fs.existsSync(logPath) ? fs.lstatSync(logPath) : null;
      if (st && st.isFile() && st.size > MAX_ARCHIVE_TRACE_BYTES) {
        const raw = fs.readFileSync(logPath, 'utf8');
        const keepChars = Math.floor(MAX_ARCHIVE_TRACE_BYTES / 2);
        const cut = Math.max(0, raw.length - keepChars);
        let tail;
        if (cut > 0 && raw[cut - 1] !== '\n') {
          const nl = raw.indexOf('\n', cut);
          tail = nl >= 0 ? raw.slice(nl + 1) : '';
        } else {
          tail = raw.slice(cut);
        }
        fs.writeFileSync(logPath, tail, { encoding: 'utf8', mode: 0o600 });
        try { fs.chmodSync(logPath, 0o600); } catch {}
      }
    } catch {}
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      pid: process.pid,
      event,
      ...detail,
    }) + '\n';
    fs.appendFileSync(logPath, line, { encoding: 'utf8', mode: 0o600 });
    try { fs.chmodSync(logPath, 0o600); } catch {}
  } catch {}
}

function parseSummaryTimeMs(raw) {
  if (raw === null || raw === undefined || raw === '') return 0;
  const toMs = (n) => (!Number.isFinite(n) || n <= 0 ? 0 : Math.floor(n < 1e11 ? n * 1000 : n));
  if (typeof raw === 'number') return toMs(raw);
  if (typeof raw === 'string') {
    const s = raw.trim();
    if (!s) return 0;
    if (/^\d+(?:\.\d+)?$/.test(s)) return toMs(Number(s));
    const parsed = Date.parse(s);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  if (typeof raw === 'object') {
    const sec = Number(raw.seconds ?? raw.sec);
    if (Number.isFinite(sec) && sec > 0) {
      const nanos = Number(raw.nanos || 0);
      return Math.floor(sec * 1000 + (Number.isFinite(nanos) ? nanos / 1e6 : 0));
    }
  }
  return 0;
}

function parseGuidSet(src) {
  const out = new Set();
  if (!src) return out;
  const iter = src instanceof Set || Array.isArray(src) ? src : Object.keys(src);
  for (const raw of iter) {
    const id = String(raw || '').trim().toLowerCase();
    if (GUID_RE.test(id)) out.add(id);
  }
  return out;
}

export function extractCatalogIndexFromSummaries(rawSummaries, extraSignals = null) {
  const map = {};
  const protectedMainIds = parseGuidSet(extraSignals?.protectedMainIds);
  const chapterTitleIds = parseGuidSet(extraSignals?.chapterTitleIds);
  const discoveredSubs = new Map();
  if (extraSignals && extraSignals.discoveredSubagents) {
    const rawDisc = extraSignals.discoveredSubagents;
    const pairs =
      rawDisc instanceof Map
        ? [...rawDisc.entries()]
        : Array.isArray(rawDisc)
          ? rawDisc.map((x) => (typeof x === 'string' ? [x, {}] : [x?.id || x?.cascadeId || '', x || {}]))
          : typeof rawDisc === 'object'
            ? Object.entries(rawDisc)
            : [];
    for (const [rawId, info] of pairs) {
      const id = String(rawId || '').trim().toLowerCase();
      if (!GUID_RE.test(id)) continue;
      const pid = String(info?.parentId || info?.parentConversationId || '').trim().toLowerCase();
      discoveredSubs.set(id, {
        ...(GUID_RE.test(pid) && pid !== id ? { parentId: pid } : {}),
        ...(Number(info?.lastModifiedMs) > 0 ? { lastModifiedMs: Number(info.lastModifiedMs) } : {}),
      });
    }
  }

  const entries = Array.isArray(rawSummaries)
    ? rawSummaries.map((s) => [s?.id || s?.cascadeId || '', s])
    : Object.entries(rawSummaries || {});
  for (const [rawId, s] of entries) {
    const id = String(rawId || s?.id || s?.cascadeId || '').trim().toLowerCase();
    if (!GUID_RE.test(id) || !s || typeof s !== 'object') continue;
    const meta = s.trajectoryMetadata && typeof s.trajectoryMetadata === 'object' ? s.trajectoryMetadata : {};
    const rawParentId = String(s.parentConversationId || meta.parentConversationId || s.parentId || s.parentCascadeId || meta.parentCascadeId || s.parentTrajectoryId || meta.parentTrajectoryId || '').trim().toLowerCase();
    const parentId = rawParentId && rawParentId !== id ? rawParentId : '';
    const rawRootId = String(s.rootConversationId || meta.rootConversationId || s.rootId || s.rootCascadeId || meta.rootCascadeId || '').trim().toLowerCase();
    const rootId = rawRootId && rawRootId !== id ? rawRootId : '';
    const swarmId = String(s.swarmId || meta.swarmId || '').trim();
    const subagentName = String(s.subagentName || meta.subagentName || '').trim();
    const selfPoison = Boolean((rawParentId && rawParentId === id) || (!parentId && rawRootId && rawRootId === id));
    const explicitSubagent = Boolean((s.subagent === true && !selfPoison) || parentId || rootId || Number(meta.nestingDepth || s.nestingDepth || 0) > 0 || s.isSubagent === true || meta.isSubagent === true || subagentName || swarmId);
    const discInfo = discoveredSubs.get(id) || null;
    const isProtectedMain = protectedMainIds.has(id) && !explicitSubagent;
    const subagent = !isProtectedMain && (explicitSubagent || Boolean(discInfo && !chapterTitleIds.has(id)));
    const discParent = discInfo?.parentId && String(discInfo.parentId).trim().toLowerCase() !== id ? String(discInfo.parentId).trim().toLowerCase() : '';
    const resolvedParentId = parentId || discParent || '';
    const lastModifiedMs = parseSummaryTimeMs(s.lastModifiedTime) || parseSummaryTimeMs(s.modifiedAt) || parseSummaryTimeMs(s.updatedAt) || parseSummaryTimeMs(s.createdTime) || (discInfo?.lastModifiedMs || 0);
    map[id] = {
      subagent,
      ...(isProtectedMain ? { protectedMain: true } : {}),
      ...(resolvedParentId ? { parentId: resolvedParentId } : {}),
      ...(rootId ? { rootId } : {}),
      status: String(s.status ?? ''),
      stepCount: Math.max(0, Number(s.stepCount ?? s.numTotalSteps ?? 0) || 0),
      title: String(s.summary || s.title || '').slice(0, 120),
      ...(lastModifiedMs > 0 ? { lastModifiedMs } : {}),
    };
  }

  // 补充写入通过主对话 invokeSubagent / delegatedConversations 发现但未出现在 Redux 摘要里的子代理
  for (const [id, discInfo] of discoveredSubs.entries()) {
    if (map[id]) continue;
    if (protectedMainIds.has(id) || chapterTitleIds.has(id)) continue;
    map[id] = {
      subagent: true,
      ...(discInfo.parentId ? { parentId: discInfo.parentId } : {}),
      status: '',
      stepCount: 0,
      title: '',
      source: 'discovered',
      ...(discInfo.lastModifiedMs > 0 ? { lastModifiedMs: discInfo.lastModifiedMs } : {}),
    };
  }

  // 将显式可见主对话白名单固化为 main，死守主对话
  for (const mainId of protectedMainIds) {
    if (!map[mainId]) {
      map[mainId] = {
        subagent: false,
        protectedMain: true,
        status: '',
        stepCount: 0,
        title: '',
      };
    }
  }
  return map;
}

const CATALOG_WRITE_QUEUES = new Map();
const CATALOG_INFLIGHT_GUARDS = new Map();
const CATALOG_SYNC_EPOCHS = new Map();
const normalizeArchiveKey = (dir) => {
  const r = path.resolve(String(dir || ''));
  return process.platform === 'win32' ? r.toLowerCase() : r;
};

function mergeCatalogEntry(prev, next) {
  if (!prev) return next;
  if (prev.subagent === true && !next.subagent && !next.protectedMain) {
    return {
      ...prev,
      ...(next.title && !prev.title ? { title: next.title } : {}),
      ...(next.status ? { status: next.status } : {}),
      ...(Number(next.stepCount) > Number(prev.stepCount || 0) ? { stepCount: next.stepCount } : {}),
      ...(Number(next.lastModifiedMs) > Number(prev.lastModifiedMs || 0) ? { lastModifiedMs: next.lastModifiedMs } : {}),
    };
  }
  const prevMs = Number(prev.lastModifiedMs || 0);
  if (prev.protectedMain === true && (!next.subagent || next.source === 'discovered')) {
    const base = next.subagent ? prev : next;
    const nextMs = Number(base.lastModifiedMs || 0);
    const keepRun = isRunningTrajectoryStatus(prev.status) && !isRunningTrajectoryStatus(base.status) && (!base.status || (prevMs > 0 && prevMs > nextMs));
    return {
      ...base,
      subagent: false,
      protectedMain: true,
      ...(keepRun ? { status: prev.status } : {}),
      ...(prevMs > nextMs ? { lastModifiedMs: prevMs } : {}),
      ...(!base.title && prev.title ? { title: prev.title } : {}),
    };
  }
  const nextMs = Number(next.lastModifiedMs || 0);
  const keepRun = isRunningTrajectoryStatus(prev.status) && !isRunningTrajectoryStatus(next.status) && (!next.status || (prevMs > 0 && prevMs > nextMs));
  if (keepRun) {
    return {
      ...next,
      status: prev.status,
      ...(prevMs > nextMs ? { lastModifiedMs: prevMs } : {}),
      ...(Number(prev.stepCount || 0) > Number(next.stepCount || 0) ? { stepCount: prev.stepCount } : {}),
    };
  }
  return prevMs > nextMs ? { ...next, lastModifiedMs: prevMs } : next;
}

function overlayGuardEntries(existing, guardSet) {
  if (!guardSet || guardSet.size === 0) return existing;
  let entries = { ...(existing?.entries || {}) };
  for (const batch of guardSet) {
    if (!batch.mergeExisting) entries = { ...batch.fresh };
    else for (const [id, ent] of Object.entries(batch.fresh)) entries[id] = mergeCatalogEntry(entries[id], ent);
  }
  return { ...(existing || { schema: 1 }), entries };
}

function buildMergedCatalogPayload(fresh, existing, mergeExisting, maxEntries) {
  let merged = fresh;
  if (mergeExisting && existing && existing.entries && typeof existing.entries === 'object') {
    merged = Object.create(null);
    for (const [rawId, prev] of Object.entries(existing.entries)) {
      const id = String(rawId || '').trim().toLowerCase();
      if (GUID_RE.test(id) && prev && typeof prev === 'object') merged[id] = prev;
    }
    for (const [id, next] of Object.entries(fresh)) merged[id] = mergeCatalogEntry(merged[id], next);
    const keys = Object.keys(merged);
    if (keys.length > maxEntries) {
      keys.sort((a, b) => (Number(merged[b]?.lastModifiedMs) || 0) - (Number(merged[a]?.lastModifiedMs) || 0));
      const trimmed = Object.create(null);
      for (let i = 0; i < maxEntries; i += 1) trimmed[keys[i]] = merged[keys[i]];
      merged = trimmed;
    }
  }
  const plainEntries = {};
  for (const [k, v] of Object.entries(merged)) plainEntries[k] = v;
  return { schema: 1, updatedAt: new Date().toISOString(), count: Object.keys(plainEntries).length, entries: plainEntries };
}

function prepareCatalogSave(rawSummaries, opts) {
  return {
    mergeExisting: opts?.mergeExisting !== false,
    maxEntries: Number.isInteger(opts?.maxEntries) && opts.maxEntries > 0 ? opts.maxEntries : MAX_CATALOG_ENTRIES,
    fresh: extractCatalogIndexFromSummaries(rawSummaries, opts?.extraSignals || null),
  };
}

export async function awaitCatalogIndexQueueAsync(archiveDir = getDefaultArchiveDir()) {
  const key = normalizeArchiveKey(archiveDir);
  while (CATALOG_WRITE_QUEUES.has(key)) await CATALOG_WRITE_QUEUES.get(key);
}

export function saveCatalogIndex(archiveDir, rawSummaries, opts = {}) {
  const safeArchive = ensureSafeDir(archiveDir);
  const key = normalizeArchiveKey(safeArchive);
  CATALOG_SYNC_EPOCHS.set(key, (CATALOG_SYNC_EPOCHS.get(key) || 0) + 1);
  const { mergeExisting, maxEntries, fresh } = prepareCatalogSave(rawSummaries, opts);
  const guardSet = CATALOG_INFLIGHT_GUARDS.get(key);
  const existing = mergeExisting ? overlayGuardEntries(loadCatalogIndex(safeArchive), guardSet) : null;
  if (!mergeExisting && guardSet) guardSet.clear();
  const payload = buildMergedCatalogPayload(fresh, existing, mergeExisting, maxEntries);
  const indexPath = path.join(safeArchive, INDEX_FILENAME);
  atomicWriteJsonSync(indexPath, payload);
  return { indexPath, count: payload.count, entries: payload.entries };
}

export function saveCatalogIndexAsync(archiveDir, rawSummaries, opts = {}) {
  const key = normalizeArchiveKey(archiveDir);
  const { mergeExisting, maxEntries, fresh } = prepareCatalogSave(rawSummaries, opts);
  let guardSet = CATALOG_INFLIGHT_GUARDS.get(key);
  if (!guardSet) { guardSet = new Set(); CATALOG_INFLIGHT_GUARDS.set(key, guardSet); }
  const batch = { fresh, mergeExisting };
  guardSet.add(batch);
  const tail = CATALOG_WRITE_QUEUES.get(key) || Promise.resolve();
  const job = tail.catch(() => {}).then(async () => {
    const safeArchive = await ensureSafeDirAsync(archiveDir);
    const build = async () => {
      const existing = mergeExisting ? overlayGuardEntries(await loadCatalogIndexAsync(safeArchive), guardSet) : null;
      return buildMergedCatalogPayload(fresh, existing, mergeExisting, maxEntries);
    };
    let epochAtBuild = CATALOG_SYNC_EPOCHS.get(key) || 0;
    let payload = await build();
    const indexPath = path.join(safeArchive, INDEX_FILENAME);
    await assertPathChainNoSymlinksAsync(indexPath, 'target file');
    if ((CATALOG_SYNC_EPOCHS.get(key) || 0) !== epochAtBuild) {
      epochAtBuild = CATALOG_SYNC_EPOCHS.get(key) || 0;
      payload = await build();
    }
    await writeFileAtomicAsync(indexPath, JSON.stringify(payload, null, 2) + '\n', { mode: 0o600 });
    return { indexPath, count: payload.count, entries: payload.entries };
  });
  const tracked = job.catch(() => {}).then(() => {
    guardSet.delete(batch);
    if (guardSet.size === 0 && CATALOG_INFLIGHT_GUARDS.get(key) === guardSet) CATALOG_INFLIGHT_GUARDS.delete(key);
    if (CATALOG_WRITE_QUEUES.get(key) === tracked) CATALOG_WRITE_QUEUES.delete(key);
  });
  CATALOG_WRITE_QUEUES.set(key, tracked);
  return job;
}

function isValidCatalog(p) { return Boolean(p && p.schema === 1 && p.entries && typeof p.entries === 'object'); }
export function loadCatalogIndex(archiveDir) {
  const parsed = readSafeJsonObjectSync(archiveDir, INDEX_FILENAME, 'catalog index', 64 * 1024 * 1024);
  return isValidCatalog(parsed) ? parsed : null;
}
export async function loadCatalogIndexAsync(archiveDir) {
  try {
    const indexPath = path.join(path.resolve(archiveDir), INDEX_FILENAME);
    const st = await assertPathChainNoSymlinksAsync(indexPath, 'catalog index');
    if (!st || !st.isFile()) return null;
    const parsed = JSON.parse(await fs.promises.readFile(indexPath, 'utf8'));
    return isValidCatalog(parsed) ? parsed : null;
  } catch { return null; }
}

function normalizeNonNegativeThreshold(value, fallback, { integer = false } = {}) {
  if (value === null || value === undefined || typeof value === 'boolean') return fallback;
  if (typeof value === 'string' && value.trim() === '') return fallback;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return integer ? Math.floor(n) : n;
}

const ASYNC_SCAN_LSTAT_CONCURRENCY = 24;
const TOP_CONSUMERS_LIMIT = 5;

function buildStorageScanReport({
  safeConvDir, safeArchiveDir, catalogEntries, catalogUpdatedAt, groups, totalBytes, walBytes, fileCount,
  subagentMaxAgeHours, mainMaxAgeDays, keepRecentMain, excluded, lsMemoryMb = null, now,
}) {
  const items = [];
  for (const g of groups.values()) {
    const info = catalogEntries ? catalogEntries[g.id] || null : null;
    const kind = info ? (info.subagent ? 'subagent' : 'main') : 'unknown';
    const fileMtimeMs = Math.max(g.dbMtimeMs || 0, g.walNonEmptyMtimeMs || 0) || g.mtimeMs || 0;
    const rpcMs = info && Number(info.lastModifiedMs) > 0 ? Number(info.lastModifiedMs) : 0;
    const activityMs = rpcMs > 0 ? rpcMs : fileMtimeMs;
    const ageMs = Math.max(0, now - activityMs);
    items.push({
      id: g.id,
      kind,
      subagent: kind === 'subagent',
      bytes: g.bytes,
      mb: Number((g.bytes / 1048576).toFixed(2)),
      mtimeMs: activityMs,
      ageHours: Number((ageMs / 3600000).toFixed(2)),
      ageDays: Number((ageMs / 86400000).toFixed(2)),
      status: info?.status || '',
      running: isRunningTrajectoryStatus(info?.status),
      stepCount: info?.stepCount || 0,
      title: info?.title || '',
      parentId: info?.parentId || '',
      protectedMain: Boolean(info?.protectedMain),
      files: g.files,
      excluded: excluded.has(g.id),
    });
  }

  const safeKeepRecentMain = normalizeNonNegativeThreshold(keepRecentMain, DEFAULT_KEEP_RECENT_MAIN, { integer: true });
  const safeSubagentMaxAgeHours = normalizeNonNegativeThreshold(subagentMaxAgeHours, DEFAULT_SUBAGENT_MAX_AGE_HOURS);
  const safeMainMaxAgeDays = normalizeNonNegativeThreshold(mainMaxAgeDays, DEFAULT_MAIN_MAX_AGE_DAYS);

  const mainItems = items.filter((it) => it.kind === 'main').sort((a, b) => b.mtimeMs - a.mtimeMs);
  const protectedMainIds = new Set(mainItems.slice(0, safeKeepRecentMain).map((it) => it.id));
  for (const it of mainItems) {
    if (it.protectedMain) protectedMainIds.add(it.id);
  }

  const subagentMinAgeMs = safeSubagentMaxAgeHours * 3600000;
  const mainMinAgeMs = safeMainMaxAgeDays * 86400000;
  const activeProtectedParentIds = new Set();
  for (const it of mainItems) {
    if (it.running || it.excluded || (it.protectedMain && now - it.mtimeMs < subagentMinAgeMs)) {
      activeProtectedParentIds.add(it.id);
    }
  }

  const archivableSubagents = [];
  const archivableOldMain = [];
  let subagentBytes = 0;
  let mainBytes = 0;
  let unknownBytes = 0;
  let subagentCount = 0;
  let mainCount = 0;
  let unknownCount = 0;

  for (const it of items) {
    if (it.kind === 'subagent') {
      subagentCount++;
      subagentBytes += it.bytes;
      const parentId = String(it.parentId || '').trim().toLowerCase();
      if (!it.excluded && !it.running && (!parentId || !activeProtectedParentIds.has(parentId)) && now - it.mtimeMs >= subagentMinAgeMs) {
        archivableSubagents.push(it);
      }
    } else if (it.kind === 'main') {
      mainCount++;
      mainBytes += it.bytes;
      if (!it.excluded && !it.running && !protectedMainIds.has(it.id) && now - it.mtimeMs >= mainMinAgeMs) {
        archivableOldMain.push(it);
      }
    } else {
      unknownCount++;
      unknownBytes += it.bytes;
    }
  }

  archivableSubagents.sort((a, b) => b.bytes - a.bytes);
  archivableOldMain.sort((a, b) => b.bytes - a.bytes);

  const topConsumers = [...items]
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, TOP_CONSUMERS_LIMIT)
    .map((it) => ({
      id: it.id,
      kind: it.kind,
      mb: it.mb,
      ageDays: it.ageDays,
      running: it.running,
      title: sanitizeTitleForReport(it.title),
    }));

  const mb1 = (b) => Number((b / 1048576).toFixed(1));
  const totalMb = mb1(totalBytes), subagentMb = mb1(subagentBytes), mainMb = mb1(mainBytes), unknownMb = mb1(unknownBytes);
  const archivableSubagentBytes = archivableSubagents.reduce((s, x) => s + x.bytes, 0);
  const archivableOldMainBytes = archivableOldMain.reduce((s, x) => s + x.bytes, 0);
  const validLsMemMb = Number.isFinite(Number(lsMemoryMb)) && Number(lsMemoryMb) > 0 ? Number(Number(lsMemoryMb).toFixed(1)) : null;

  const warnReasons = [];
  if (totalMb >= WARN_TOTAL_MB) warnReasons.push('total');
  if (subagentMb >= WARN_SUBAGENT_MB) warnReasons.push('subagent');
  if (validLsMemMb !== null && validLsMemMb >= WARN_LS_MEMORY_MB) warnReasons.push('ls-memory');

  return {
    ok: true, convDir: safeConvDir, archiveDir: safeArchiveDir,
    hasCatalogIndex: Boolean(catalogEntries && Object.keys(catalogEntries).length > 0), catalogUpdatedAt,
    fileCount, conversationCount: items.length, totalBytes, totalMb, walMb: mb1(walBytes),
    mainCount, mainMb, subagentCount, subagentMb, unknownCount, unknownMb,
    archivableSubagentCount: archivableSubagents.length, archivableSubagentMb: mb1(archivableSubagentBytes),
    archivableOldMainCount: archivableOldMain.length, archivableOldMainMb: mb1(archivableOldMainBytes),
    lsMemoryMb: validLsMemMb, warn: warnReasons.length > 0, warnReasons,
    warnThresholds: { totalMb: WARN_TOTAL_MB, subagentMb: WARN_SUBAGENT_MB, lsMemoryMb: WARN_LS_MEMORY_MB },
    topConsumers, archivableSubagents, archivableOldMain,
  };
}

function recordScannedDbFile(groups, name, id, suffix, st) {
  let g = groups.get(id);
  if (!g) {
    g = { id, files: [], bytes: 0, mtimeMs: 0, dbMtimeMs: 0, walNonEmptyMtimeMs: 0, hasDb: false };
    groups.set(id, g);
  }
  g.files.push({ name, bytes: st.size, suffix });
  g.bytes += st.size;
  if (suffix === 'db') {
    g.hasDb = true;
    if (st.mtimeMs > g.dbMtimeMs) g.dbMtimeMs = st.mtimeMs;
  } else if (suffix === 'wal' && st.size > 0 && st.mtimeMs > g.walNonEmptyMtimeMs) {
    g.walNonEmptyMtimeMs = st.mtimeMs;
  }
  if (suffix !== 'shm' && st.mtimeMs > g.mtimeMs) g.mtimeMs = st.mtimeMs;
}

export function scanConversationStorage({
  convDir = getDefaultConversationsDir(),
  archiveDir = getDefaultArchiveDir(),
  summaries = null,
  extraSignals = null,
  subagentMaxAgeHours = DEFAULT_SUBAGENT_MAX_AGE_HOURS,
  mainMaxAgeDays = DEFAULT_MAIN_MAX_AGE_DAYS,
  keepRecentMain = DEFAULT_KEEP_RECENT_MAIN,
  excludeIds = [],
  lsMemoryMb = null,
  now = Date.now(),
} = {}) {
  const safeConvDir = path.resolve(convDir);
  const safeArchiveDir = path.resolve(archiveDir);
  const convStat = assertPathChainNoSymlinks(safeConvDir, 'conversations directory');
  const excluded = new Set((excludeIds || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean));
  let catalogEntries = null;
  let catalogUpdatedAt = null;
  if (summaries && typeof summaries === 'object') {
    catalogEntries = extractCatalogIndexFromSummaries(summaries, extraSignals);
    catalogUpdatedAt = new Date(now).toISOString();
  } else {
    const loaded = overlayGuardEntries(loadCatalogIndex(safeArchiveDir), CATALOG_INFLIGHT_GUARDS.get(normalizeArchiveKey(safeArchiveDir)));
    if (loaded) {
      catalogEntries = loaded.entries;
      catalogUpdatedAt = loaded.updatedAt || null;
    }
  }
  const groups = new Map();
  let totalBytes = 0;
  let walBytes = 0;
  let fileCount = 0;
  if (convStat && convStat.isDirectory()) {
    for (const dirent of fs.readdirSync(safeConvDir, { withFileTypes: true })) {
      if (dirent.isSymbolicLink() || !dirent.isFile()) continue;
      const m = DB_FILE_RE.exec(dirent.name);
      if (!m) continue;
      const id = m[1].toLowerCase();
      const suffix = m[2] ? m[2].toLowerCase() : 'db';
      let st;
      try {
        st = fs.lstatSync(path.join(safeConvDir, dirent.name));
        if (st.isSymbolicLink() || !st.isFile()) continue;
      } catch {
        continue;
      }
      fileCount++;
      totalBytes += st.size;
      if (suffix === 'wal' || suffix === 'shm') walBytes += st.size;
      recordScannedDbFile(groups, dirent.name, id, suffix, st);
    }
  }
  return buildStorageScanReport({
    safeConvDir, safeArchiveDir, catalogEntries, catalogUpdatedAt, groups, totalBytes, walBytes, fileCount,
    subagentMaxAgeHours, mainMaxAgeDays, keepRecentMain, excluded, lsMemoryMb, now,
  });
}

export async function scanConversationStorageAsync({
  convDir = getDefaultConversationsDir(),
  archiveDir = getDefaultArchiveDir(),
  summaries = null,
  extraSignals = null,
  subagentMaxAgeHours = DEFAULT_SUBAGENT_MAX_AGE_HOURS,
  mainMaxAgeDays = DEFAULT_MAIN_MAX_AGE_DAYS,
  keepRecentMain = DEFAULT_KEEP_RECENT_MAIN,
  excludeIds = [],
  lsMemoryMb = null,
  now = Date.now(),
  concurrency = ASYNC_SCAN_LSTAT_CONCURRENCY,
} = {}) {
  const safeConvDir = path.resolve(convDir);
  const safeArchiveDir = path.resolve(archiveDir);
  const convStat = await assertPathChainNoSymlinksAsync(safeConvDir, 'conversations directory');
  const excluded = new Set((excludeIds || []).map((x) => String(x || '').trim().toLowerCase()).filter(Boolean));
  let catalogEntries = null;
  let catalogUpdatedAt = null;
  if (summaries && typeof summaries === 'object') {
    catalogEntries = extractCatalogIndexFromSummaries(summaries, extraSignals);
    catalogUpdatedAt = new Date(now).toISOString();
  } else {
    await awaitCatalogIndexQueueAsync(safeArchiveDir);
    const loaded = await loadCatalogIndexAsync(safeArchiveDir);
    if (loaded) {
      catalogEntries = loaded.entries;
      catalogUpdatedAt = loaded.updatedAt || null;
    }
  }
  const groups = new Map();
  let totalBytes = 0;
  let walBytes = 0;
  let fileCount = 0;
  if (convStat && convStat.isDirectory()) {
    const dirents = await fs.promises.readdir(safeConvDir, { withFileTypes: true });
    const candidates = [];
    for (const dirent of dirents) {
      if (dirent.isSymbolicLink() || !dirent.isFile()) continue;
      const m = DB_FILE_RE.exec(dirent.name);
      if (!m) continue;
      candidates.push({
        name: dirent.name,
        id: m[1].toLowerCase(),
        suffix: m[2] ? m[2].toLowerCase() : 'db',
        fullPath: path.join(safeConvDir, dirent.name),
      });
    }
    const stats = new Array(candidates.length).fill(null);
    const maxWorkers = Math.max(1, Math.min(Number(concurrency) || ASYNC_SCAN_LSTAT_CONCURRENCY, candidates.length));
    let cursor = 0;
    const worker = async () => {
      while (true) {
        const idx = cursor++;
        if (idx >= candidates.length) return;
        try {
          const st = await fs.promises.lstat(candidates[idx].fullPath);
          if (!st.isSymbolicLink() && st.isFile()) stats[idx] = st;
        } catch {}
      }
    };
    if (candidates.length > 0) await Promise.all(Array.from({ length: maxWorkers }, () => worker()));
    for (let i = 0; i < candidates.length; i++) {
      const st = stats[i];
      if (!st) continue;
      const { name, id, suffix } = candidates[i];
      fileCount++;
      totalBytes += st.size;
      if (suffix === 'wal' || suffix === 'shm') walBytes += st.size;
      recordScannedDbFile(groups, name, id, suffix, st);
    }
  }
  return buildStorageScanReport({
    safeConvDir, safeArchiveDir, catalogEntries, catalogUpdatedAt, groups, totalBytes, walBytes, fileCount,
    subagentMaxAgeHours, mainMaxAgeDays, keepRecentMain, excluded, lsMemoryMb, now,
  });
}

function collectLiveCompanionFiles(convDir, id) {
  const suffixes = ['.db', '.db-wal', '.db-shm'];
  const found = [];
  for (const sfx of suffixes) {
    const name = `${id}${sfx}`;
    const full = path.join(convDir, name);
    const st = assertPathChainNoSymlinks(full, 'conversation file');
    if (st && st.isFile()) {
      found.push({ name, bytes: st.size });
    }
  }
  return found;
}

function rollbackMovedFilesSync({
  fromDir,
  toDir,
  fileNames,
  onRolledBack = null,
  partialSplits,
  itemId,
  originalError,
}) {
  const rollbackErrors = [];
  for (const fileName of [...fileNames].reverse()) {
    const stuckAt = path.join(fromDir, fileName);
    const expectedAt = path.join(toDir, fileName);
    try {
      safeMoveFileSync(stuckAt, expectedAt, { trustedParentDirs: true });
      if (typeof onRolledBack === 'function') {
        try { onRolledBack(fileName); } catch {}
      }
    } catch (rbErr) {
      rollbackErrors.push({
        file: fileName,
        stuckAt,
        expectedAt,
        error: rbErr?.message || String(rbErr),
      });
    }
  }
  if (rollbackErrors.length > 0) {
    partialSplits.push({ id: itemId, originalError, rollbackErrors });
  }
}

export function archiveConversations({
  convDir = getDefaultConversationsDir(),
  archiveDir = getDefaultArchiveDir(),
  brainDir = '',
  includeBrain = true,
  activeAllowlist = [],
  summaries = null,
  mode = 'subagents',
  subagentMaxAgeHours = 6,
  mainMaxAgeDays = 14,
  keepRecentMain = 20,
  excludeIds = [],
  dryRun = false,
  now = Date.now(),
  checkRunning = isLanguageServerRunning,
  lang = 'en',
  lockOpts = {},
} = {}) {
  const msgLang = resolveServiceLocale(lang, 'en');
  const normalizedAllowlist = Array.from(
    new Set(
      [...(Array.isArray(excludeIds) ? excludeIds : []), ...(Array.isArray(activeAllowlist) ? activeAllowlist : [])]
        .map((x) => String(x || '').trim().toLowerCase())
        .filter((x) => GUID_RE.test(x))
    )
  );
  const scan = scanConversationStorage({
    convDir,
    archiveDir,
    summaries,
    subagentMaxAgeHours,
    mainMaxAgeDays,
    keepRecentMain,
    excludeIds: normalizedAllowlist,
    now,
  });

  if (!scan.hasCatalogIndex) {
    return {
      ok: false,
      code: 'NO_CATALOG_INDEX',
      error: sMsg('noCatalogIndex', msgLang),
      scan,
    };
  }

  const targets =
    mode === 'subagents+old-main'
      ? [...scan.archivableSubagents, ...scan.archivableOldMain]
      : [...scan.archivableSubagents];

  const targetBytes = targets.reduce((s, x) => s + x.bytes, 0);
  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      mode,
      candidateCount: targets.length,
      candidateMb: Number((targetBytes / 1048576).toFixed(1)),
      remainingEstimatedMb: Number(Math.max(0, (scan.totalBytes - targetBytes) / 1048576).toFixed(1)),
      targets: targets.map((t) => ({ id: t.id, kind: t.kind, mb: t.mb, ageHours: t.ageHours, title: t.title })),
      scan,
    };
  }

  const isRunning = () => {
    try {
      return typeof checkRunning === 'function' ? Boolean(checkRunning()) : isLanguageServerRunning();
    } catch {
      return true; // fail-closed
    }
  };

  if (isRunning()) {
    return {
      ok: false,
      code: 'LANGUAGE_SERVER_RUNNING',
      error: sMsg('lsRunningArchive', msgLang),
      candidateCount: targets.length,
      candidateMb: Number((targetBytes / 1048576).toFixed(1)),
    };
  }

  if (targets.length === 0) {
    return {
      ok: true,
      dryRun: false,
      mode,
      movedCount: 0,
      movedMb: 0,
      batchDir: null,
      message: sMsg('noArchivableItems', msgLang),
    };
  }

  return withArchiveLock(scan.archiveDir, () => {
    const { batchName, batchDir } = createExclusiveBatchDir(scan.archiveDir, now);
    const manifestPath = path.join(batchDir, 'manifest.json');
    const movedItems = [];
    const failedItems = [];
    const partialSplits = [];
    let movedBytes = 0;
    let movedBrainCount = 0;
    let movedBrainBytes = 0;
    let abortedByHostRestart = false;

    const persistManifest = (status) => {
      const m = {
        schema: 1,
        status,
        batchName,
        createdAt: new Date(now).toISOString(),
        updatedAt: new Date().toISOString(),
        mode,
        sourceConvDir: scan.convDir,
        movedCount: movedItems.length,
        movedBytes,
        movedMb: Number((movedBytes / 1048576).toFixed(1)),
        movedBrainCount,
        movedBrainBytes,
        movedBrainMb: Number((movedBrainBytes / 1048576).toFixed(1)),
        failedCount: failedItems.length,
        rollbackFailed: partialSplits.length > 0,
        abortedByHostRestart,
        partialSplits,
        items: movedItems,
      };
      atomicWriteJsonSync(manifestPath, m);
      return m;
    };

    assertPathChainNoSymlinks(scan.convDir, 'conversations directory');
    assertPathChainNoSymlinks(batchDir, 'batch directory');
    persistManifest('in-progress');

    const isRunningInLoop = createLoopRunningChecker(isRunning, checkRunning, 250);
    const abortIfHostRestartedBeforeCommit = () => {
      if (isRunning()) {
        const abortErr = new Error('LANGUAGE_SERVER_STARTED_MID_ARCHIVE');
        abortErr.code = 'LANGUAGE_SERVER_RUNNING';
        throw abortErr;
      }
    };

    for (const item of targets) {
      if (isRunningInLoop()) {
        abortedByHostRestart = true;
        failedItems.push({ id: item.id, error: 'LANGUAGE_SERVER_STARTED_MID_ARCHIVE' });
        break;
      }
      let liveFiles;
      try {
        liveFiles = collectLiveCompanionFiles(scan.convDir, item.id);
      } catch (err) {
        failedItems.push({ id: item.id, error: err?.message || String(err) });
        continue;
      }
      if (liveFiles.length === 0) continue;

      const movedFiles = [];
      let itemFailed = null;
      for (const f of liveFiles) {
        const src = path.join(scan.convDir, f.name);
        const dst = path.join(batchDir, f.name);
        try {
          safeMoveFileSync(src, dst, {
            trustedParentDirs: true,
            onBeforeCommit: abortIfHostRestartedBeforeCommit,
          });
          movedFiles.push(f.name);
        } catch (err) {
          if (err?.code === 'LANGUAGE_SERVER_RUNNING') abortedByHostRestart = true;
          itemFailed = err?.message || String(err);
          rollbackMovedFilesSync({
            fromDir: batchDir,
            toDir: scan.convDir,
            fileNames: movedFiles,
            partialSplits,
            itemId: item.id,
            originalError: itemFailed,
          });
          break;
        }
      }
      if (itemFailed) {
        failedItems.push({ id: item.id, error: itemFailed });
        if (partialSplits.length > 0) {
          persistManifest('in-progress');
        }
        if (abortedByHostRestart) break;
      } else {
        const bundleBytes = liveFiles.reduce((s, f) => s + f.bytes, 0);
        movedBytes += bundleBytes;
        movedItems.push({
          id: item.id,
          kind: item.kind,
          bytes: bundleBytes,
          mb: Number((bundleBytes / 1048576).toFixed(2)),
          title: item.title,
          parentId: item.parentId,
          files: movedFiles,
        });
        // Checkpoint manifest periodically without triggering N hardware fsyncs on Windows Defender/NTFS;
        // crash recovery already scans batchDir directly for any in-progress manifest.
        if (movedItems.length % 25 === 0) {
          persistManifest('in-progress');
        }
      }
    }

    if (includeBrain !== false && !abortedByHostRestart && movedItems.length > 0) {
      if (isRunning()) {
        abortedByHostRestart = true;
        failedItems.push({ id: movedItems[0].id, error: 'LANGUAGE_SERVER_STARTED_MID_ARCHIVE' });
      } else {
        const resolvedBrainDir = getDefaultBrainDir({ convDir: scan.convDir, brainDir });
        const brainRes = archiveBrainForItems({
          movedItems,
          brainDir: resolvedBrainDir,
          batchDir,
          activeAllowlist: normalizedAllowlist,
        });
        movedBrainCount = brainRes.movedBrainCount || 0;
        movedBrainBytes = brainRes.movedBrainBytes || 0;
        for (const fb of brainRes.failedBrain || []) failedItems.push(fb);
      }
    }

    const finalManifest = persistManifest(abortedByHostRestart ? 'aborted' : 'completed');

    return {
      ok: failedItems.length === 0 && partialSplits.length === 0 && !abortedByHostRestart,
      ...(partialSplits.length > 0 ? { code: 'ROLLBACK_FAILED', error: sMsg('rollbackFailed', msgLang) } : {}),
      ...(abortedByHostRestart ? { code: 'LANGUAGE_SERVER_RUNNING', error: sMsg('abortedHostRestart', msgLang) } : {}),
      dryRun: false,
      mode,
      batchName,
      batchDir,
      movedCount: movedItems.length,
      movedMb: finalManifest.movedMb,
      movedBrainCount,
      movedBrainMb: finalManifest.movedBrainMb,
      failedItems,
      partialSplits,
      remainingEstimatedMb: Number(Math.max(0, (scan.totalBytes - movedBytes) / 1048576).toFixed(1)),
    };
  }, msgLang, lockOpts);
}

function addFallbackBatchFile(byId, name, size) {
  const m = DB_FILE_RE.exec(name);
  if (!m) return 0;
  const id = m[1].toLowerCase();
  let rec = byId.get(id);
  if (!rec) { rec = { id, files: [], bytes: 0 }; byId.set(id, rec); }
  rec.files.push(name);
  rec.bytes += size;
  return size;
}

function buildBatchRecord(name, batchDir, parsed, fb) {
  if (parsed) {
    return {
      batchName: name, batchDir, status: parsed.status || 'completed', createdAt: parsed.createdAt || '',
      mode: parsed.mode || 'subagents', movedCount: Number(parsed.movedCount || 0),
      movedMb: Number(parsed.movedMb || 0), rollbackFailed: Boolean(parsed.rollbackFailed),
    };
  }
  if (fb && fb.items.length > 0) {
    return {
      batchName: name, batchDir, status: 'recovered-no-manifest', createdAt: '', mode: 'unknown',
      movedCount: fb.items.length, movedMb: Number((fb.totalBytes / 1048576).toFixed(1)), rollbackFailed: false,
    };
  }
  return null;
}

function scanBatchDirForFallbackItems(batchDir) {
  const byId = new Map();
  let totalBytes = 0;
  for (const dirent of fs.readdirSync(batchDir, { withFileTypes: true })) {
    if (dirent.isSymbolicLink() || !dirent.isFile() || !DB_FILE_RE.test(dirent.name)) continue;
    const st = fs.lstatSync(path.join(batchDir, dirent.name));
    if (st.isSymbolicLink() || !st.isFile()) continue;
    totalBytes += addFallbackBatchFile(byId, dirent.name, st.size);
  }
  return { items: [...byId.values()], totalBytes };
}

async function scanBatchDirForFallbackItemsAsync(batchDir) {
  const byId = new Map();
  let totalBytes = 0;
  for (const dirent of await fs.promises.readdir(batchDir, { withFileTypes: true })) {
    if (dirent.isSymbolicLink() || !dirent.isFile() || !DB_FILE_RE.test(dirent.name)) continue;
    const st = await fs.promises.lstat(path.join(batchDir, dirent.name));
    if (st.isSymbolicLink() || !st.isFile()) continue;
    totalBytes += addFallbackBatchFile(byId, dirent.name, st.size);
  }
  return { items: [...byId.values()], totalBytes };
}

export function listArchiveBatches(archiveDir = getDefaultArchiveDir()) {
  const safeArchiveRoot = path.resolve(archiveDir);
  const st = assertPathChainNoSymlinks(safeArchiveRoot, 'archive directory');
  if (!st || !st.isDirectory()) return [];
  const batches = [];
  for (const dirent of fs.readdirSync(safeArchiveRoot, { withFileTypes: true })) {
    if (dirent.isSymbolicLink() || !dirent.isDirectory() || !BATCH_NAME_RE.test(dirent.name)) continue;
    const batchDir = path.join(safeArchiveRoot, dirent.name), manifestPath = path.join(batchDir, 'manifest.json');
    let parsed = null;
    try {
      const mStat = assertPathChainNoSymlinks(manifestPath, 'batch manifest');
      if (mStat && mStat.isFile()) { const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); if (raw && raw.schema === 1) parsed = raw; }
    } catch {}
    let rec = buildBatchRecord(dirent.name, batchDir, parsed, null);
    if (!rec) { try { rec = buildBatchRecord(dirent.name, batchDir, null, scanBatchDirForFallbackItems(batchDir)); } catch {} }
    if (rec) batches.push(rec);
  }
  batches.sort((a, b) => String(b.batchName).localeCompare(String(a.batchName)));
  return batches;
}

export async function listArchiveBatchesAsync(archiveDir = getDefaultArchiveDir()) {
  const safeArchiveRoot = path.resolve(archiveDir);
  const st = await assertPathChainNoSymlinksAsync(safeArchiveRoot, 'archive directory');
  if (!st || !st.isDirectory()) return [];
  const dirents = await fs.promises.readdir(safeArchiveRoot, { withFileTypes: true });
  const candidates = dirents.filter((d) => !d.isSymbolicLink() && d.isDirectory() && BATCH_NAME_RE.test(d.name));
  const batches = [];
  for (let i = 0; i < candidates.length; i += ASYNC_SCAN_LSTAT_CONCURRENCY) {
    const chunk = await Promise.all(candidates.slice(i, i + ASYNC_SCAN_LSTAT_CONCURRENCY).map(async (dirent) => {
      const batchDir = path.join(safeArchiveRoot, dirent.name), manifestPath = path.join(batchDir, 'manifest.json');
      let parsed = null;
      try {
        const mStat = await assertPathChainNoSymlinksAsync(manifestPath, 'batch manifest');
        if (mStat && mStat.isFile()) { const raw = JSON.parse(await fs.promises.readFile(manifestPath, 'utf8')); if (raw && raw.schema === 1) parsed = raw; }
      } catch {}
      let rec = buildBatchRecord(dirent.name, batchDir, parsed, null);
      if (!rec) { try { rec = buildBatchRecord(dirent.name, batchDir, null, await scanBatchDirForFallbackItemsAsync(batchDir)); } catch {} }
      return rec;
    }));
    for (const rec of chunk) { if (rec) batches.push(rec); }
  }
  batches.sort((a, b) => String(b.batchName).localeCompare(String(a.batchName)));
  return batches;
}

export function restoreArchiveBatch({
  convDir = getDefaultConversationsDir(),
  archiveDir = getDefaultArchiveDir(),
  brainDir = '',
  includeBrain = true,
  batchName = 'latest',
  checkRunning = isLanguageServerRunning,
  onFileRestored = null,
  lang = 'en',
  lockOpts = {},
} = {}) {
  const msgLang = resolveServiceLocale(lang, 'en');
  const isRunning = () => {
    try {
      return typeof checkRunning === 'function' ? Boolean(checkRunning()) : isLanguageServerRunning();
    } catch {
      return true; // fail-closed
    }
  };
  if (isRunning()) {
    return {
      ok: false,
      code: 'LANGUAGE_SERVER_RUNNING',
      error: sMsg('lsRunningRestore', msgLang),
    };
  }
  const safeConvDir = ensureSafeDir(convDir);
  const safeArchiveRoot = path.resolve(archiveDir);
  return withArchiveLock(safeArchiveRoot, () => {
    const batches = listArchiveBatches(safeArchiveRoot);
    if (batches.length === 0) {
      return { ok: false, code: 'NO_BATCH', error: sMsg('noArchiveBatch', msgLang) };
    }
    const chosen =
      batchName === 'latest'
        ? batches[0]
        : BATCH_NAME_RE.test(String(batchName || ''))
        ? batches.find((b) => b.batchName === batchName)
        : null;
    if (!chosen) {
      return { ok: false, code: 'BATCH_NOT_FOUND', error: sMsg('batchNotFound', msgLang, { batchName }) };
    }
    const manifestPath = path.join(chosen.batchDir, 'manifest.json');
    let restoreItems = [];
    try {
      const mStat = assertPathChainNoSymlinks(manifestPath, 'batch manifest');
      if (mStat && mStat.isFile()) {
        const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        if (manifest && Array.isArray(manifest.items) && manifest.items.length > 0 && manifest.status === 'completed') {
          restoreItems = manifest.items;
        }
      }
    } catch {}
    // For missing/corrupt/in-progress manifests, synthesize directly from live files inside batchDir
    if (restoreItems.length === 0) {
      restoreItems = scanBatchDirForFallbackItems(chosen.batchDir).items;
    }

    const restored = [];
    const skipped = [];
    const failed = [];
    const partialSplits = [];
    const resolvedBrainDir = getDefaultBrainDir({ convDir: safeConvDir, brainDir });
    let restoredBrainCount = 0;

    assertPathChainNoSymlinks(chosen.batchDir, 'batch directory');
    assertPathChainNoSymlinks(safeConvDir, 'conversations directory');
    const isRunningInLoop = createLoopRunningChecker(isRunning, checkRunning, 250);
    let abortedByHostRestart = false;
    const abortIfHostRestartedBeforeCommit = () => {
      if (isRunning()) {
        const abortErr = new Error('LANGUAGE_SERVER_STARTED_MID_RESTORE');
        abortErr.code = 'LANGUAGE_SERVER_RUNNING';
        throw abortErr;
      }
    };

    for (const item of restoreItems) {
      if (isRunningInLoop()) {
        failed.push({ id: item.id, error: 'LANGUAGE_SERVER_STARTED_MID_RESTORE' });
        break;
      }
      const files = (Array.isArray(item.files) ? item.files : []).filter((fn) => typeof fn === 'string' && DB_FILE_RE.test(fn));
      if (files.length === 0) continue;
      const dbConflict = files.some((fn) => fs.existsSync(path.join(safeConvDir, fn)));
      const brainConflict =
        includeBrain !== false &&
        hasBrainRestoreConflictSync({ id: item.id, batchDir: chosen.batchDir, brainDir: resolvedBrainDir });
      if (dbConflict || brainConflict) {
        skipped.push({ id: item.id, reason: 'destination-exists', conflict: true });
        continue;
      }
      const doneFiles = [];
      let errMsg = null;
      const onRolledBack = typeof onFileRestored === 'function' ? (bfn) => onFileRestored(bfn, 'remove') : null;
      for (const fn of files) {
        const src = path.join(chosen.batchDir, fn);
        const dst = path.join(safeConvDir, fn);
        if (!fs.existsSync(src)) continue;
        try {
          safeMoveFileSync(src, dst, {
            trustedParentDirs: true,
            onBeforeCommit: abortIfHostRestartedBeforeCommit,
          });
          doneFiles.push(fn);
          if (typeof onFileRestored === 'function') {
            try { onFileRestored(fn, 'add'); } catch {}
          }
        } catch (err) {
          if (err?.code === 'LANGUAGE_SERVER_RUNNING') abortedByHostRestart = true;
          errMsg = err?.message || String(err);
          rollbackMovedFilesSync({
            fromDir: safeConvDir,
            toDir: chosen.batchDir,
            fileNames: doneFiles,
            onRolledBack,
            partialSplits,
            itemId: item.id,
            originalError: errMsg,
          });
          break;
        }
      }
      let brainMoved = null;
      if (!errMsg && doneFiles.length > 0 && includeBrain !== false) {
        try {
          const bRes = restoreBrainForItem({ id: item.id, batchDir: chosen.batchDir, brainDir: resolvedBrainDir });
          if (bRes?.moved) {
            brainMoved = bRes;
            restoredBrainCount += 1;
          }
        } catch (bErr) {
          errMsg = bErr?.message || String(bErr);
          rollbackMovedFilesSync({
            fromDir: safeConvDir,
            toDir: chosen.batchDir,
            fileNames: doneFiles,
            onRolledBack,
            partialSplits,
            itemId: item.id,
            originalError: errMsg,
          });
        }
      }
      if (errMsg) {
        failed.push({ id: item.id, error: errMsg });
        if (abortedByHostRestart) break;
      }
      else if (doneFiles.length > 0 || brainMoved) restored.push(item.id);
    }

    return {
      ok: failed.length === 0 && partialSplits.length === 0,
      batchName: chosen.batchName,
      restoredCount: restored.length,
      restoredBrainCount,
      skippedCount: skipped.length,
      failed,
      partialSplits,
    };
  }, msgLang, lockOpts);
}

function escapeBatchArg(p) {
  return `"${p.replace(/%/g, '%%')}"`;
}

function escapePosixSingleQuoted(p) {
  return `'${p.replace(/'/g, "'\\''")}'`;
}

export function validateBatchSelector(batchName = 'latest') {
  const raw = String(batchName ?? 'latest').trim() || 'latest';
  if (raw === 'latest') return 'latest';
  if (BATCH_NAME_RE.test(raw)) return raw;
  throw new Error(`Invalid archive batch name: ${raw.slice(0, 64)}`);
}

export function writeHelperScripts({
  scriptPath, archiveDir = getDefaultArchiveDir(), nodeExecPath = process.execPath, mode = 'subagents',
  subagentMaxAgeHours = AUTO_ARCHIVE_SUBAGENT_MAX_AGE_HOURS, mainDays = DEFAULT_MAIN_MAX_AGE_DAYS,
  keepRecentMain = DEFAULT_KEEP_RECENT_MAIN, restoreBatch = 'latest', writeArchiveScript = true, writeRestoreScript = true, lang = '',
} = {}) {
  const safeArchive = ensureSafeDir(archiveDir);
  const absScript = assertSafeHelperPath(path.resolve(scriptPath), 'scriptPath');
  const isElectronHost = /antigravity(?:\.exe)?$/i.test(path.basename(nodeExecPath || ''));
  const safeNodeExec = isElectronHost ? 'node' : assertSafeHelperPath(path.resolve(nodeExecPath), 'nodeExecPath');
  const safeMode = mode === 'subagents+old-main' ? 'subagents+old-main' : 'subagents';
  const safeSubHours = normalizeNonNegativeThreshold(subagentMaxAgeHours, AUTO_ARCHIVE_SUBAGENT_MAX_AGE_HOURS);
  const safeMainDays = normalizeNonNegativeThreshold(mainDays, DEFAULT_MAIN_MAX_AGE_DAYS, { integer: true });
  const safeKeepMain = normalizeNonNegativeThreshold(keepRecentMain, DEFAULT_KEEP_RECENT_MAIN, { integer: true });
  const safeRestoreBatch = validateBatchSelector(restoreBatch);
  const hasExplicitLang = typeof lang === 'string' && Boolean(lang.trim());
  const msgLang = resolveServiceLocale(hasExplicitLang ? lang : 'en', 'en');
  const langFlag = hasExplicitLang ? ` --lang=${msgLang}` : '';
  const archiveFlags = safeMode === 'subagents+old-main'
    ? `--archive --wait-exit --include-old-main --subagent-hours=${safeSubHours} --main-days=${safeMainDays} --keep-main=${safeKeepMain}${langFlag}`
    : `--archive --wait-exit --subagent-hours=${safeSubHours}${langFlag}`;
  const restoreFlags = `--restore ${safeRestoreBatch} --wait-exit${langFlag}`;

  if (process.platform === 'win32') {
    const nodeCmd = safeNodeExec === 'node' ? 'node' : escapeBatchArg(safeNodeExec);
    const scriptArg = escapeBatchArg(absScript);
    const archiveFilename = safeMode === 'subagents+old-main' ? 'archive-old-main.cmd' : 'archive-subagents.cmd';
    const restoreFilename = safeRestoreBatch === 'latest' ? 'restore-latest-archive.cmd' : `restore-${safeRestoreBatch}.cmd`;
    const archiveCmdPath = path.join(safeArchive, archiveFilename), restoreCmdPath = path.join(safeArchive, restoreFilename);
    const quitReminder = sanitizeBatchEchoText(sMsg('cmdQuitReminder', msgLang));
    const buildWinCmd = (bannerText, flags) => [
      '@echo off', 'setlocal DisableDelayedExpansion', 'chcp 65001 >nul',
      'echo ============================================================', `echo  ${sanitizeBatchEchoText(bannerText)}`,
      'echo ============================================================', `echo  ${quitReminder}`,
      'echo.', `${nodeCmd} ${scriptArg} ${flags}`, 'echo.', 'pause', '',
    ].join('\r\n');
    if (writeArchiveScript) {
      const archiveBanner = safeMode === 'subagents+old-main' ? sMsg('cmdArchiveOldMainTitle', msgLang, { days: safeMainDays, keep: safeKeepMain }) : sMsg('cmdArchiveTitle', msgLang);
      atomicWriteTextExclusiveSync(archiveCmdPath, buildWinCmd(archiveBanner, archiveFlags), 0o600);
    }
    if (writeRestoreScript) {
      atomicWriteTextExclusiveSync(restoreCmdPath, buildWinCmd(sMsg('cmdRestoreTitle', msgLang, { batch: safeRestoreBatch }), restoreFlags), 0o600);
    }
    return { archiveScriptPath: writeArchiveScript ? archiveCmdPath : '', restoreScriptPath: writeRestoreScript ? restoreCmdPath : '', archiveDir: safeArchive, mode: safeMode, restoreBatch: safeRestoreBatch };
  }

  const ext = process.platform === 'darwin' ? '.command' : '.sh';
  const nodeCmd = safeNodeExec === 'node' ? 'node' : escapePosixSingleQuoted(safeNodeExec), scriptArg = escapePosixSingleQuoted(absScript);
  const archiveShPath = path.join(safeArchive, safeMode === 'subagents+old-main' ? `archive-old-main${ext}` : `archive-subagents${ext}`);
  const restoreShPath = path.join(safeArchive, safeRestoreBatch === 'latest' ? `restore-latest-archive${ext}` : `restore-${safeRestoreBatch}${ext}`);
  const shHead = '#!/usr/bin/env bash\nset -euo pipefail\n';
  if (writeArchiveScript) { const archiveSh = `${shHead}${nodeCmd} ${scriptArg} ${archiveFlags}\n`; atomicWriteTextExclusiveSync(archiveShPath, archiveSh, 0o700); }
  if (writeRestoreScript) { const restoreSh = `${shHead}${nodeCmd} ${scriptArg} ${restoreFlags}\n`; atomicWriteTextExclusiveSync(restoreShPath, restoreSh, 0o700); }
  return {
    archiveScriptPath: writeArchiveScript ? archiveShPath : '',
    restoreScriptPath: writeRestoreScript ? restoreShPath : '',
    archiveDir: safeArchive,
    mode: safeMode,
    restoreBatch: safeRestoreBatch,
  };
}

export function readLastArchiveResult(archiveDir = getDefaultArchiveDir()) {
  try {
    const filePath = path.join(path.resolve(archiveDir), LAST_ARCHIVE_RESULT_FILENAME);
    const st = assertPathChainNoSymlinks(filePath, 'last archive result');
    if (!st || !st.isFile() || st.size > 256 * 1024) return null;
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeLastArchiveResult(archiveDir = getDefaultArchiveDir(), result = {}) {
  try {
    const safeArchive = ensureSafeDir(archiveDir);
    const filePath = path.join(safeArchive, LAST_ARCHIVE_RESULT_FILENAME);
    const payload = {
      schema: 1,
      recordedAt: new Date().toISOString(),
      action: String(result.action || 'archive'),
      ok: Boolean(result.ok),
      code: result.code ? String(result.code) : '',
      error: result.error ? String(result.error).slice(0, 400) : '',
      movedCount: Number(result.movedCount || 0) || 0,
      movedMb: Number(result.movedMb || 0) || 0,
      restoredCount: Number(result.restoredCount || 0) || 0,
      batchName: result.batchName ? String(result.batchName) : '',
      relaunched: Boolean(result.relaunched),
      ...(result.manualQuitRequired ? { manualQuitRequired: true } : {}),
      ...(Array.isArray(result.blockers) ? { blockers: summarizeBlockersForResult(result.blockers) } : {}),
    };
    atomicWriteJsonSync(filePath, payload);
    return payload;
  } catch {
    return null;
  }
}

export function writePendingArchiveTask(archiveDir = getDefaultArchiveDir(), task = {}) {
  const safeArchive = ensureSafeDir(archiveDir);
  const filePath = path.join(safeArchive, PENDING_ARCHIVE_TASK_FILENAME);
  assertPathChainNoSymlinks(filePath, 'pending archive task');
  const payload = buildSafeArchiveTaskPayload(task, safeArchive);
  atomicWriteJsonSync(filePath, payload);
  return { filePath, payload };
}

export function readPendingArchiveTask(archiveDir = getDefaultArchiveDir()) {
  return readSafeJsonObjectSync(archiveDir, PENDING_ARCHIVE_TASK_FILENAME, 'pending archive task', 262144);
}

export function clearPendingArchiveTask(archiveDir = getDefaultArchiveDir(), expectedId = '') {
  return clearTaskFileIfMatches(archiveDir, PENDING_ARCHIVE_TASK_FILENAME, 'pending archive task',
    expectedId ? (cur) => cur && cur.id && String(cur.id) !== String(expectedId) : null);
}

function readDaemonPidFromPluginDir(pluginDir) {
  if (!pluginDir) return 0;
  try {
    const pidFile = path.join(path.resolve(pluginDir), '.daemon.pid');
    const st = assertPathChainNoSymlinks(pidFile, 'daemon pid');
    if (!st || !st.isFile() || st.size > 4096) return 0;
    const raw = fs.readFileSync(pidFile, 'utf8').trim();
    if (!raw) return 0;
    if (/^\d+$/.test(raw)) return parseInt(raw, 10) || 0;
    const n = Number(JSON.parse(raw)?.pid);
    return Number.isInteger(n) && n > 0 ? n : 0;
  } catch { return 0; }
}

function summarizeBlockersForResult(blockers) {
  if (!Array.isArray(blockers)) return [];
  return blockers.slice(0, 16).map((b) => {
    const item = {
      imageName: String(b?.imageName || 'unknown'),
      pid: Number.isFinite(Number(b?.pid)) ? Number(b.pid) : 0,
    };
    if (b?.reason) item.reason = String(b.reason);
    if (Number.isFinite(Number(b?.cdpPort)) && Number(b.cdpPort) > 0) item.cdpPort = Number(b.cdpPort);
    if (b?.windowTitle || b?.hasWindowTitle === true) item.hasWindowTitle = true;
    return item;
  });
}

function hasStorageSettleSnapshotDrift(baseline, current) {
  if (!baseline || !current) return true;
  if (baseline.convDirMtimeMs !== current.convDirMtimeMs || baseline.fingerprint !== current.fingerprint) return true;
  const checkBucket = (aMap = {}, bMap = {}) => {
    const keys = new Set([...Object.keys(aMap), ...Object.keys(bMap)]);
    for (const k of keys) {
      const a = aMap[k];
      const b = bMap[k];
      if (!a || !b || a.exists !== b.exists || a.size !== b.size || a.mtimeMs !== b.mtimeMs) return true;
    }
    return false;
  };
  return checkBucket(baseline.baseFiles, current.baseFiles) || checkBucket(baseline.convFiles, current.convFiles);
}

function isDesktopHostAbsentAfterTimeout(args) {
  return checkDesktopHostAbsentAfterFailure({
    ...args,
    deps: {
      isPidAliveSync,
      desktopMainAppRe: POSIX_DESKTOP_MAIN_APP_RE,
      electronAppRe: POSIX_ELECTRON_APP_RE,
      winAntigravityExeRe: WIN_ANTIGRAVITY_EXE_RE,
      isWindowlessTasklistTitle,
      probeWindowsLockfileReleasedSync,
      resolveWindowsAntigravityLockfilePath,
      decodeWindowsConsoleOutput,
      parseCsvFields,
    },
  });
}

// 离线归档/还原与可选重启编排器：温和退出 -> 等退出(含自有 Daemon 让位) -> 静置双检 -> 移动 -> 重启
export async function executeArchiveTaskSequence(task = {}, hooks = {}) {
  const action = String(task.action || 'archive-and-restart');
  const msgLang = resolveServiceLocale(task?.lang || hooks?.lang || task?.locale || hooks?.locale, 'en');
  const targetPlatform = hooks.platform || process.platform;
  const convDir = task.convDir ? path.resolve(String(task.convDir)) : getDefaultConversationsDir();
  const archiveDir = task.archiveDir ? path.resolve(String(task.archiveDir)) : getDefaultArchiveDir();
  const hostPid = Number(task.hostPid) || 0;
  const ownDaemonPid = Number.isInteger(Number(task.ownDaemonPid)) && Number(task.ownDaemonPid) > 0 ? Number(task.ownDaemonPid) : 0;
  const cdpPort = normalizeLoopbackCdpPort(task.cdpPort);
  const expectedBrowserWsPath = normalizeExpectedBrowserWsPath(task.cdpBrowserWsPath);
  const exePath = String(task.exePath || '').trim();
  const gracefulQuit = Boolean(task.gracefulQuit);
  const relaunch = Boolean(task.relaunch);
  const waitExitTimeoutMs = Math.max(500, Math.min(180000, Number(task.waitExitTimeoutMs) || 45000));
  const pollMs = Math.max(50, Math.min(3000, Number(task.pollMs) || 500));
  const settleMs = Math.max(0, Math.min(15000, Number(task.settleMs ?? 4000)));
  const recheckGapMs = Math.max(0, Math.min(5000, Number(task.recheckGapMs ?? 1500)));
  const relaunchDelayMs = Math.max(0, Math.min(5000, Number(task.relaunchDelayMs ?? 500)));

  const sleepFn = typeof hooks.sleep === 'function' ? hooks.sleep : (ms) => new Promise((r) => setTimeout(r, ms));
  const hasCustomInspect = typeof hooks.inspectProcesses === 'function';
  const hasCustomCheck = typeof hooks.checkRunning === 'function';
  const hasCustomGate = typeof hooks.evaluateExitGate === 'function';
  const killDaemonFn = typeof hooks.killFn === 'function' ? hooks.killFn : process.kill;
  const gateLockfilePath = hooks.lockfilePath !== undefined ? hooks.lockfilePath : task.lockfilePath;
  let lastInspect = { running: false, blockers: [], ignoredAcp: [], ignoredSidecars: [] };
  const recordInspect = (res) => {
    lastInspect = {
      running: Boolean(res?.running),
      blockers: Array.isArray(res?.blockers) ? res.blockers : [],
      ignoredAcp: Array.isArray(res?.ignoredAcp) ? res.ignoredAcp : [],
      ignoredSidecars: Array.isArray(res?.ignoredSidecars) ? res.ignoredSidecars : [],
      ...(res?.signals ? { signals: res.signals } : {}),
    };
    return lastInspect.running;
  };
  const buildWinGateBase = (gateOpts = {}) => ({
    hostPid, ownDaemonPid, convDir,
    ...(gateOpts?.ignoreConvDirSelfMtime ? { ignoreConvDirSelfMtime: true } : {}),
    ...(gateOpts?.ignoreFileNames ? { ignoreFileNames: gateOpts.ignoreFileNames } : {}),
    ...(gateOpts?.verifiedIsolatedAgyPids != null ? { verifiedIsolatedAgyPids: gateOpts.verifiedIsolatedAgyPids } : {}),
    ...(gateLockfilePath !== undefined ? { lockfilePath: gateLockfilePath } : {}),
    ...(typeof hooks.killFn === 'function' ? { killFn: hooks.killFn } : {}),
    ...(typeof hooks.tasklistCsv === 'string' || Buffer.isBuffer(hooks.tasklistCsv) ? { tasklistCsv: hooks.tasklistCsv } : {}),
    ...(typeof hooks.probeLockfileFn === 'function' ? { probeLockfileFn: hooks.probeLockfileFn } : {}),
    ...(typeof hooks.queryCommandLines === 'function' ? { queryCommandLines: hooks.queryCommandLines } : {}),
    ...(typeof hooks.probeStorageBusyFn === 'function' ? { probeStorageBusyFn: hooks.probeStorageBusyFn } : {}),
  });
  const safeIsRunningAsync = async (gateOpts = {}) => {
    try {
      if (hasCustomGate) return recordInspect(await hooks.evaluateExitGate());
      if (hasCustomInspect) return recordInspect(hooks.inspectProcesses());
      if (hasCustomCheck) { const r = Boolean(hooks.checkRunning()); return recordInspect({ running: r, blockers: r ? [{ imageName: 'custom-hook', pid: 0 }] : [] }); }
      if (targetPlatform === 'win32') {
        return recordInspect(await evaluateWindowsHostExitGateAsync({
          ...buildWinGateBase(gateOpts), cdpPort,
          ...(typeof hooks.execAsync === 'function' ? { execAsync: hooks.execAsync } : {}),
          ...(typeof hooks.probeCdpPortFn === 'function' ? { probeCdpPortFn: hooks.probeCdpPortFn } : {}),
        }));
      }
      return recordInspect(inspectLanguageServerProcesses({ platform: targetPlatform }));
    } catch { return recordInspect({ running: true, blockers: [{ imageName: 'exception', pid: 0 }] }); }
  };
  const safeIsRunningSync = (gateOpts = {}) => {
    try {
      if (hasCustomInspect) return recordInspect(hooks.inspectProcesses());
      if (hasCustomCheck) { const r = Boolean(hooks.checkRunning()); return recordInspect({ running: r, blockers: r ? [{ imageName: 'custom-hook', pid: 0 }] : [] }); }
      if (targetPlatform === 'win32') return recordInspect(evaluateWindowsHostExitGateSync({ ...buildWinGateBase(gateOpts), cdpAlreadyRefused: true }));
      return recordInspect(inspectLanguageServerProcesses({ platform: targetPlatform }));
    } catch { return recordInspect({ running: true, blockers: [{ imageName: 'exception', pid: 0 }] }); }
  };
  safeIsRunningSync.__allowLoopThrottle = !hasCustomCheck && !hasCustomInspect && !hasCustomGate;
  const quitHost = typeof hooks.requestGracefulQuit === 'function' ? hooks.requestGracefulQuit : (pid, exe, quitOpts) => requestGracefulHostQuit(pid, exe, targetPlatform, quitOpts);
  const launchHost = typeof hooks.launchHost === 'function' ? hooks.launchHost : () => launchHostWithCdpFlag(exePath, targetPlatform);
  const runArchive = typeof hooks.archiveFn === 'function' ? hooks.archiveFn : archiveConversations;
  const runRestore = typeof hooks.restoreFn === 'function' ? hooks.restoreFn : restoreArchiveBatch;

  const explicitAppStoragePath = typeof hooks.appStoragePath === 'string' && hooks.appStoragePath.trim() ? hooks.appStoragePath.trim() : typeof task.appStoragePath === 'string' && task.appStoragePath.trim() ? task.appStoragePath.trim() : '';
  const hasAnyTestHook = Boolean(typeof hooks.requestGracefulQuit === 'function' || hasCustomCheck || hasCustomInspect || typeof hooks.launchHost === 'function' || typeof hooks.archiveFn === 'function' || typeof hooks.restoreFn === 'function' || typeof hooks.sleep === 'function');
  const explicitPluginDir = typeof hooks.pluginDir === 'string' && hooks.pluginDir.trim() ? path.resolve(hooks.pluginDir.trim()) : typeof task.pluginDir === 'string' && task.pluginDir.trim() ? path.resolve(task.pluginDir.trim()) : '';
  const effectivePluginDir = explicitPluginDir || (!hasAnyTestHook ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..') : '');
  const effectiveAppStoragePath = explicitAppStoragePath || (!hasAnyTestHook && targetPlatform === 'win32' ? getDefaultWindowsAppStoragePath() : '');

  const seqStartedAt = Date.now();
  let quitRequested = false;
  const trace = (event, detail = {}) => appendArchiveTrace(archiveDir, event, detail);
  const tryRescueHostRelaunch = async (traceEvent, blockers, extraTrace = null) => {
    if (!gracefulQuit || !relaunch || !quitRequested) return false;
    const hostAbsent = await isDesktopHostAbsentAfterTimeout({
      targetPlatform, hostPid, lastInspect, hooks, killFn: killDaemonFn, lockfilePath: gateLockfilePath, probeLockfileFn: hooks.probeLockfileFn,
    });
    if (!hostAbsent) return false;
    let rescued = false;
    try { rescued = Boolean(await launchHost(exePath, ['--remote-debugging-port=0'])); } catch { rescued = false; }
    trace(traceEvent, { ...(extraTrace || {}), relaunched: rescued, blockers });
    return rescued;
  };
  const signaledDaemonPids = new Set();
  const tryYieldOwnDaemonBlockers = () => {
    const blockers = Array.isArray(lastInspect?.blockers) ? lastInspect.blockers : [];
    if (!lastInspect?.running || blockers.length === 0) return false;
    if (blockers.some((b) => /language_server/i.test(String(b?.imageName || '')))) return false;
    const ownPids = new Set();
    if (ownDaemonPid > 0 && ownDaemonPid !== process.pid && ownDaemonPid !== hostPid) ownPids.add(ownDaemonPid);
    const filePid = readDaemonPidFromPluginDir(effectivePluginDir);
    if (filePid > 0 && filePid !== process.pid && filePid !== hostPid) ownPids.add(filePid);
    if (ownPids.size === 0) return false;
    if (
      !blockers.every((b) => {
        const pid = Number(b?.pid);
        return Number.isInteger(pid) && pid > 0 && pid !== hostPid && pid !== process.pid && ownPids.has(pid);
      })
    ) {
      return false;
    }
    const toSignal = [];
    for (const b of blockers) {
      const pid = Number(b.pid);
      if (!signaledDaemonPids.has(pid)) {
        signaledDaemonPids.add(pid);
        toSignal.push(pid);
      }
    }
    if (toSignal.length === 0) return false;
    for (const pid of toSignal) { try { killDaemonFn(pid, 'SIGTERM'); } catch {} }
    trace('OWN_DAEMON_YIELD_SIGTERM', { pids: toSignal });
    return true;
  };

  writeActiveArchiveTask(archiveDir, { action, pid: process.pid, ...(task.id ? { id: task.id } : {}), claimed: true });
  trace('TASK_START', { action, hostPid, exePath, gracefulQuit, relaunch, waitExitTimeoutMs, settleMs });
  try {
    let exited = !(await safeIsRunningAsync());
    let runInBgGuard = null;
    try {
      if (gracefulQuit && !exited) {
        if (targetPlatform === 'win32' && effectiveAppStoragePath) {
          runInBgGuard = suspendWindowsRunInBackgroundForQuit(effectiveAppStoragePath, {
            platform: targetPlatform, sleepFn, writeAtomicFn: hooks.writeAppStorageAtomicFn, readFileSyncFn: hooks.readAppStorageSyncFn,
          });
          trace('RUN_IN_BG_GUARD', { suspended: Boolean(runInBgGuard?.suspended), initialBlockers: lastInspect.blockers });
        }
        const firstQuit = await quitHost(hostPid, exePath, { cdpPort, expectedBrowserWsPath, attempt: 1, lang: msgLang });
        quitRequested = Boolean(firstQuit && (firstQuit === true || firstQuit.ok === true));
        trace('QUIT_REQUESTED', { ok: quitRequested });
      }

      // 等待 Antigravity 与 language_server 完全退出
      const deadline = Date.now() + waitExitTimeoutMs;
      exited = !(await safeIsRunningAsync());
      if (!exited) tryYieldOwnDaemonBlockers();
      let nudged = false, pollIter = 0, lastPollTraceAt = 0;
      const nudgeAt = Date.now() + Math.min(5000, Math.floor(waitExitTimeoutMs / 3));
      while (!exited && Date.now() <= deadline) {
        await sleepFn(pollMs);
        pollIter += 1;
        if (!(await safeIsRunningAsync())) { exited = true; break; }
        tryYieldOwnDaemonBlockers();
        const nowPoll = Date.now();
        if (pollIter === 1 || nowPoll - lastPollTraceAt >= 2500) {
          lastPollTraceAt = nowPoll;
          trace('WAIT_POLL', { elapsedMs: nowPoll - seqStartedAt, blockers: lastInspect.blockers, ignoredAcp: lastInspect.ignoredAcp, ignoredSidecars: lastInspect.ignoredSidecars });
        }
        if (gracefulQuit && !nudged && nowPoll >= nudgeAt) {
          nudged = true;
          const retryOpts = targetPlatform === 'win32' ? (cdpPort > 0 ? { cdpPort, expectedBrowserWsPath, attempt: 2, lang: msgLang } : null) : { cdpPort: 0, attempt: 2, lang: msgLang };
          if (retryOpts) {
            const retryQuit = await quitHost(hostPid, exePath, retryOpts);
            if (retryQuit && (retryQuit === true || retryQuit.ok === true)) quitRequested = true;
            trace('WAIT_NUDGE', { elapsedMs: Date.now() - seqStartedAt, ok: quitRequested, blockers: lastInspect.blockers });
          }
        }
      }
    } finally {
      if (runInBgGuard && runInBgGuard.suspended) {
        let restoredBg = false;
        try {
          restoredBg = Boolean(await runInBgGuard.restore({
            retries: 3, retryDelayMs: Number.isFinite(Number(hooks.appStorageRestoreDelayMs)) ? Number(hooks.appStorageRestoreDelayMs) : 50, sleepFn,
          }));
        } catch {}
        trace('RUN_IN_BG_RESTORED', { restored: restoredBg });
      }
    }
    if (!exited) {
      const manualQuitRequired = Boolean(gracefulQuit && !quitRequested);
      const blockerSummary = summarizeBlockersForResult(lastInspect.blockers);
      const out = manualQuitRequired
        ? { ok: false, action, code: 'MANUAL_QUIT_REQUIRED', manualQuitRequired: true, error: sMsg('manualQuitNoMove', msgLang), relaunched: false, blockers: blockerSummary }
        : { ok: false, action, code: 'HOST_EXIT_TIMEOUT', error: sMsg('hostExitTimeout', msgLang), relaunched: false, blockers: blockerSummary };
      if (out.code === 'HOST_EXIT_TIMEOUT') {
        out.relaunched = await tryRescueHostRelaunch('HOST_EXIT_TIMEOUT_RELAUNCH', out.blockers);
      }
      trace(out.code, { elapsedMs: Date.now() - seqStartedAt, blockers: lastInspect.blockers, ignoredAcp: lastInspect.ignoredAcp, relaunched: out.relaunched });
      writeLastArchiveResult(archiveDir, out);
      return out;
    }

    trace('HOST_EXITED', {
      elapsedMs: Date.now() - seqStartedAt, ignoredAcp: lastInspect.ignoredAcp, ignoredSidecars: lastInspect.ignoredSidecars,
      ...(lastInspect.signals ? { signals: lastInspect.signals } : {}),
    });

    const hadIsolatedNoStorageLockAgy = Array.isArray(lastInspect.ignoredAcp) && lastInspect.ignoredAcp.some((x) => Boolean(x?.isolatedNoStorageLock));
    const settleBaseline = hadIsolatedNoStorageLockAgy ? sampleStorageSettleSnapshot(convDir, hooks.fsImpl) : null;
    const abortSettle = async (phase, msgKey) => {
      const blockerSummary = summarizeBlockersForResult(lastInspect.blockers);
      const out = { ok: false, action, code: 'HOST_RESTARTED_DURING_SETTLE', error: sMsg(msgKey, msgLang), relaunched: false, blockers: blockerSummary };
      out.relaunched = await tryRescueHostRelaunch('HOST_SETTLE_ABORT_RELAUNCH', blockerSummary, { phase });
      trace('HOST_RESTARTED_DURING_SETTLE', { phase, blockers: lastInspect.blockers, relaunched: out.relaunched });
      writeLastArchiveResult(archiveDir, out);
      return out;
    };

    // 静置 3~5 秒 + 双重 fail-closed 复检
    if (settleMs > 0) await sleepFn(settleMs);
    if (await safeIsRunningAsync()) return await abortSettle('settle-1', 'restartedDuringSettle');
    if (hadIsolatedNoStorageLockAgy && hasStorageSettleSnapshotDrift(settleBaseline, sampleStorageSettleSnapshot(convDir, hooks.fsImpl))) {
      return await abortSettle('settle-1-storage-drift', 'restartedDuringSettle');
    }
    if (recheckGapMs > 0) await sleepFn(recheckGapMs);
    if (await safeIsRunningAsync()) return await abortSettle('settle-2', 'restartedDuringRecheck');
    if (hadIsolatedNoStorageLockAgy && hasStorageSettleSnapshotDrift(settleBaseline, sampleStorageSettleSnapshot(convDir, hooks.fsImpl))) {
      return await abortSettle('settle-2-storage-drift', 'restartedDuringRecheck');
    }

    trace('SETTLE_PASSED', { settleMs, recheckGapMs, ignoredSidecars: lastInspect.ignoredSidecars });
    const loopSettleBaseline = sampleStorageSettleSnapshot(convDir, hooks.fsImpl);

    const shouldEnforceVerifiedAgyPids = targetPlatform === 'win32' && !hasCustomGate && !hasCustomInspect && !hasCustomCheck && typeof hooks.queryCommandLines !== 'function';
    const verifiedIsolatedAgyPids = shouldEnforceVerifiedAgyPids
      ? new Set((lastInspect.ignoredAcp || []).filter((x) => x && (x.isolatedNoStorageLock || x.isolatedAcp) && Number.isInteger(Number(x.pid)) && Number(x.pid) > 0).map((x) => Number(x.pid)))
      : null;

    let opRes;
    const restoredFileNames = new Set();
    const useWinFastLoop = shouldEnforceVerifiedAgyPids && !Object.prototype.hasOwnProperty.call(hooks, 'tasklistCsv');
    const fastLoopLsState = { lastCheckedAt: 0 };
    const syncOpCheck = hasCustomGate
      ? () => false
      : useWinFastLoop
        ? () => recordInspect(evaluateWindowsFastLoopGuardSync({
            convDir,
            ...(gateLockfilePath !== undefined ? { lockfilePath: gateLockfilePath } : {}),
            ignoreConvDirSelfMtime: true,
            ...(restoredFileNames.size > 0 ? { ignoreFileNames: restoredFileNames } : {}),
            skipHubScan: false,
            settleBaseline: loopSettleBaseline,
            lsCheckState: fastLoopLsState,
            lsCheckIntervalMs: 500,
            ...(typeof hooks.execSync === 'function' ? { exec: hooks.execSync } : {}),
            ...(typeof hooks.probeLockfileFn === 'function' ? { probeLockfileFn: hooks.probeLockfileFn } : {}),
            ...(typeof hooks.probeStorageBusySync === 'function' ? { probeStorageBusyFn: hooks.probeStorageBusySync } : {}),
            ...(typeof hooks.killFn === 'function' ? { killFn: hooks.killFn } : {}),
          }))
        : () => safeIsRunningSync({ ignoreConvDirSelfMtime: true, ...(restoredFileNames.size > 0 ? { ignoreFileNames: restoredFileNames } : {}), verifiedIsolatedAgyPids });
    syncOpCheck.__allowLoopThrottle = useWinFastLoop ? false : safeIsRunningSync.__allowLoopThrottle;
    const brainOpt = hooks.brainDir || task.brainDir ? { brainDir: hooks.brainDir || task.brainDir } : {};
    const commonOp = { convDir, archiveDir, ...brainOpt, includeBrain: task.includeBrain !== false, checkRunning: syncOpCheck, lang: msgLang };
    if (action === 'restore-and-restart' || action === 'restore') {
      opRes = runRestore({
        ...commonOp, batchName: task.batchName || 'latest',
        ...(runRestore === restoreArchiveBatch ? {
          onFileRestored: (fn, op) => {
            const key = String(fn || '').toLowerCase();
            if (key) { if (op === 'remove') restoredFileNames.delete(key); else restoredFileNames.add(key); }
          },
        } : {}),
      });
    } else {
      opRes = runArchive({
        ...commonOp, mode: task.mode === 'subagents+old-main' ? 'subagents+old-main' : 'subagents',
        subagentMaxAgeHours: Number.isFinite(Number(task.subagentMaxAgeHours)) ? Number(task.subagentMaxAgeHours) : AUTO_ARCHIVE_SUBAGENT_MAX_AGE_HOURS,
        mainMaxAgeDays: Number.isFinite(Number(task.mainMaxAgeDays)) ? Number(task.mainMaxAgeDays) : DEFAULT_MAIN_MAX_AGE_DAYS,
        keepRecentMain: Number.isInteger(Number(task.keepRecentMain)) ? Number(task.keepRecentMain) : DEFAULT_KEEP_RECENT_MAIN,
      });
    }

    trace('ARCHIVE_OP_FINISHED', {
      ok: Boolean(opRes?.ok), code: opRes?.code || null, movedCount: opRes?.movedCount || 0, movedMb: opRes?.movedMb || 0,
      movedBrainCount: opRes?.movedBrainCount || 0, restoredCount: opRes?.restoredCount || 0,
      restoredBrainCount: opRes?.restoredBrainCount || 0, batchName: opRes?.batchName || '', error: opRes?.error || null,
    });

    let relaunched = false;
    const postOpGateOpts = { ignoreConvDirSelfMtime: true, ...(restoredFileNames.size > 0 ? { ignoreFileNames: restoredFileNames } : {}), verifiedIsolatedAgyPids };
    if (relaunch && opRes?.code !== 'LANGUAGE_SERVER_RUNNING' && !(await safeIsRunningAsync(postOpGateOpts))) {
      if (relaunchDelayMs > 0) await sleepFn(relaunchDelayMs);
      if (!(await safeIsRunningAsync(postOpGateOpts))) relaunched = Boolean(await launchHost(exePath, ['--remote-debugging-port=0']));
    } else if (opRes?.code === 'LANGUAGE_SERVER_RUNNING') {
      relaunched = await tryRescueHostRelaunch('MID_ARCHIVE_ABSENT_RELAUNCH', summarizeBlockersForResult(lastInspect.blockers));
    }

    trace('TASK_DONE', { ok: Boolean(opRes?.ok), relaunched, totalElapsedMs: Date.now() - seqStartedAt });
    const finalOut = { ...opRes, action, relaunched };
    writeLastArchiveResult(archiveDir, finalOut);
    return finalOut;
  } finally {
    clearActiveArchiveTask(archiveDir, process.pid);
  }
}

async function fetchLiveSummariesViaClient() {
  try {
    const clientUrl = new URL('../../vendor/pulse-dashboard/sidecars/panel/client.mjs', import.meta.url);
    const { AntigravityClient } = await import(clientUrl.href);
    const cli = new AntigravityClient();
    try {
      const res = await cli.call('GetAllCascadeTrajectories', { excludeSubtrajectories: false });
      return res?.trajectorySummaries || null;
    } finally {
      cli.dispose();
    }
  } catch {
    return null;
  }
}

async function waitForLanguageServerExit(timeoutMs = 120000, lang = 'en') {
  const isStillRunning = async () =>
    process.platform === 'win32' ? (await evaluateWindowsHostExitGateAsync()).running : isLanguageServerRunning();
  if (!(await isStillRunning())) return true;
  console.log(sMsg('cliWaitLs', lang));
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 1500));
    if (!(await isStillRunning())) {
      await new Promise((r) => setTimeout(r, 1500));
      if (!(await isStillRunning())) return true;
    }
  }
  return false;
}

function parseStrictCliNonNegativeNumber(flagName, rawValue, { integer = false } = {}) {
  if (typeof rawValue !== 'string' || rawValue.trim() === '') {
    throw new Error(`Invalid CLI option ${flagName}: expected a non-empty non-negative finite number`);
  }
  const n = Number(rawValue.trim());
  if (!Number.isFinite(n) || n < 0 || (integer && !Number.isInteger(n))) {
    throw new Error(
      `Invalid CLI option ${flagName}=${rawValue}: expected a non-negative finite ${integer ? 'integer' : 'number'}`
    );
  }
  return n;
}

export function parseCliArgs(argv) {
  const opts = { action: 'scan', mode: 'subagents', subagentHours: DEFAULT_SUBAGENT_MAX_AGE_HOURS, mainDays: DEFAULT_MAIN_MAX_AGE_DAYS, keepRecentMain: DEFAULT_KEEP_RECENT_MAIN, dryRun: false, waitExit: false, json: false, restoreBatch: 'latest', runTaskFile: '', lang: '' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--scan') opts.action = 'scan';
    else if (a === '--prepare') opts.action = 'prepare';
    else if (a === '--archive') opts.action = 'archive';
    else if (a === '--restore') { opts.action = 'restore'; if (argv[i + 1] && !argv[i + 1].startsWith('--')) opts.restoreBatch = argv[++i]; }
    else if (a === '--list-batches') opts.action = 'list';
    else if (a === '--run-task') throw new Error('Invalid CLI option --run-task: missing "=value"');
    else if (a.startsWith('--run-task=')) {
      const f = a.slice('--run-task='.length).trim();
      if (!f) throw new Error('Invalid CLI option --run-task: expected non-empty path');
      opts.action = 'run-task'; opts.runTaskFile = f;
    } else if (a === '--include-old-main') opts.mode = 'subagents+old-main';
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--wait-exit') opts.waitExit = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--lang' && argv[i + 1] && !argv[i + 1].startsWith('--')) opts.lang = argv[++i].trim();
    else if (a.startsWith('--lang=')) opts.lang = a.slice('--lang='.length).trim();
    else if (a === '--subagent-hours' || a === '--main-days' || a === '--keep-main') {
      throw new Error(`Invalid CLI option ${a}: missing "=value"`);
    } else if (a.startsWith('--subagent-hours=')) {
      opts.subagentHours = parseStrictCliNonNegativeNumber('--subagent-hours', a.slice('--subagent-hours='.length));
    } else if (a.startsWith('--main-days=')) {
      opts.mainDays = parseStrictCliNonNegativeNumber('--main-days', a.slice('--main-days='.length));
    } else if (a.startsWith('--keep-main=')) {
      opts.keepRecentMain = parseStrictCliNonNegativeNumber('--keep-main', a.slice('--keep-main='.length), {
        integer: true,
      });
    }
  }
  return opts;
}

export async function executeCli(argv = process.argv.slice(2), deps = {}) {
  const opts = parseCliArgs(argv);
  const cliLang = resolveServiceLocale({ lang: opts.lang || deps.lang || '', env: deps.env, systemLocale: deps.systemLocale, detectSystem: true }, 'en');
  const msg = (k, p = null) => sMsg(k, cliLang, p);
  const convDir = deps.convDir || getDefaultConversationsDir();
  const archiveDir = deps.archiveDir || getDefaultArchiveDir();
  const defaultWinGateCheck = () => evaluateWindowsHostExitGateSync().running;
  defaultWinGateCheck.__allowLoopThrottle = true;
  const checkRunning = typeof deps.isRunning === 'function' ? deps.isRunning : process.platform === 'win32' ? defaultWinGateCheck : isLanguageServerRunning;
  const waitExitFn = typeof deps.waitExit === 'function' ? deps.waitExit : (ms) => waitForLanguageServerExit(ms, cliLang);
  const logOut = typeof deps.log === 'function' ? deps.log : console.log;
  const logErr = typeof deps.error === 'function' ? deps.error : console.error;
  const setExitCode = typeof deps.setExitCode === 'function' ? deps.setExitCode : (c) => { process.exitCode = c; };

  if (opts.action === 'run-task') {
    const resolvedTask = path.resolve(opts.runTaskFile);
    const st = assertPathChainNoSymlinks(resolvedTask, 'archive task file');
    if (!st || !st.isFile() || st.size > 256 * 1024) throw new Error('Archive task file missing or invalid');
    const rawText = fs.readFileSync(resolvedTask, 'utf8');
    try { fs.unlinkSync(resolvedTask); } catch {}
    const res = await executeArchiveTaskSequence(JSON.parse(rawText));
    if (opts.json) logOut(JSON.stringify(res, null, 2));
    if (!res.ok) setExitCode(1);
    return res;
  }

  if (opts.action === 'list') {
    const batches = listArchiveBatches(archiveDir);
    if (opts.json) logOut(JSON.stringify(batches, null, 2));
    else logOut(batches.length ? batches : msg('cliNoBatches'));
    return batches;
  }

  if (opts.action === 'prepare' || opts.action === 'scan') {
    const liveSums = typeof deps.fetchLiveSummaries === 'function' ? await deps.fetchLiveSummaries() : await fetchLiveSummariesViaClient();
    if (liveSums) saveCatalogIndex(archiveDir, liveSums);
    const report = scanConversationStorage({
      convDir, archiveDir, summaries: liveSums, subagentMaxAgeHours: opts.subagentHours,
      mainMaxAgeDays: opts.mainDays, keepRecentMain: opts.keepRecentMain,
    });
    let helpers = null;
    if (opts.action === 'prepare') {
      helpers = writeHelperScripts({
        scriptPath: fileURLToPath(import.meta.url), archiveDir, mode: opts.mode,
        subagentMaxAgeHours: opts.subagentHours, mainDays: opts.mainDays, keepRecentMain: opts.keepRecentMain, lang: cliLang,
      });
    }
    if (opts.json) {
      const { archivableSubagents, archivableOldMain, ...summary } = report;
      logOut(JSON.stringify({ ...summary, helpers }, null, 2));
      return { ...summary, helpers };
    }
    logOut(msg('cliScanPath', { convDir: report.convDir }));
    logOut(msg('cliScanTotal', { totalMb: report.totalMb, count: report.conversationCount, mainCount: report.mainCount, mainMb: report.mainMb, subCount: report.subagentCount, subMb: report.subagentMb }));
    logOut(msg('cliScanHint', { hours: opts.subagentHours, count: report.archivableSubagentCount, mb: report.archivableSubagentMb }));
    if (helpers) {
      logOut(msg('cliReadyArchive', { path: helpers.archiveScriptPath }));
      logOut(msg('cliReadyRestore', { path: helpers.restoreScriptPath }));
    }
    return { report, helpers };
  }

  if (opts.action === 'archive') {
    if (!opts.dryRun && opts.waitExit && checkRunning()) {
      if (!(await waitExitFn(120000))) {
        logErr(`${msg('cliTagAbort')} ${msg('cliWaitTimeout')}`);
        setExitCode(1);
        return { ok: false, code: 'WAIT_EXIT_TIMEOUT' };
      }
    }
    const res = archiveConversations({
      convDir, archiveDir, mode: opts.mode, subagentMaxAgeHours: opts.subagentHours,
      mainMaxAgeDays: opts.mainDays, keepRecentMain: opts.keepRecentMain, dryRun: opts.dryRun, checkRunning, lang: cliLang,
    });
    if (!opts.dryRun && res.ok && Number(res.movedCount || 0) > 0) writeLastArchiveResult(archiveDir, { ...res, action: 'archive', relaunched: false });
    if (opts.json) logOut(JSON.stringify(res, null, 2));
    else if (!res.ok) { logErr(`${msg('cliTagDenied')} ${res.error}`); setExitCode(1); }
    else if (res.dryRun) logOut(msg('cliDryRun', { count: res.candidateCount, mb: res.candidateMb, remainMb: res.remainingEstimatedMb }));
    else {
      logOut(msg('cliArchiveDone', { count: res.movedCount, mb: res.movedMb, batchDir: res.batchDir }));
      logOut(msg('cliArchiveReopen', { remainMb: res.remainingEstimatedMb }));
    }
    return res;
  }

  if (opts.action === 'restore') {
    let safeBatch;
    try { safeBatch = validateBatchSelector(opts.restoreBatch); } catch (err) {
      const errRes = { ok: false, code: 'INVALID_BATCH', error: err?.message || 'Invalid archive batch name' };
      if (opts.json) logOut(JSON.stringify(errRes, null, 2));
      else logErr(`${msg('cliTagDenied')} ${errRes.error}`);
      setExitCode(1);
      return errRes;
    }
    if (opts.waitExit && checkRunning() && !(await waitExitFn(120000))) {
      const timeoutRes = { ok: false, code: 'WAIT_EXIT_TIMEOUT', error: msg('cliWaitTimeout') };
      if (opts.json) logOut(JSON.stringify(timeoutRes, null, 2));
      else logErr(`${msg('cliTagAbort')} ${timeoutRes.error}`);
      setExitCode(1);
      return timeoutRes;
    }
    const res = restoreArchiveBatch({ convDir, archiveDir, batchName: safeBatch, checkRunning, lang: cliLang });
    if (opts.json) logOut(JSON.stringify(res, null, 2));
    else if (!res.ok) { logErr(`${msg('cliTagFailed')} ${res.error}`); setExitCode(1); }
    else logOut(msg('cliRestoreDone', { batchName: res.batchName, restored: res.restoredCount, skipped: res.skippedCount }));
    return res;
  }
  return null;
}

async function runCli() {
  await executeCli(process.argv.slice(2));
}

function resolveRealpathForEntry(targetPath) {
  if (typeof fs.realpathSync.native === 'function') {
    try {
      return fs.realpathSync.native(targetPath);
    } catch (err) {
      if (err && (err.code === 'ENOENT' || err.code === 'ENOTDIR' || err.code === 'EACCES' || err.code === 'EPERM')) {
        return path.resolve(targetPath);
      }
    }
  }
  try {
    return fs.realpathSync(targetPath);
  } catch {
    return path.resolve(targetPath);
  }
}

/**
 * 判断当前模块是否作为 CLI 主入口直接启动。
 * 解析符号链接与 Windows Junction（例如 ~/.gemini 迁至其他盘符），并在 Win32 下归一化盘符大小写。
 */
export function isMainEntry(argv1, moduleUrl = import.meta.url) {
  if (!argv1 || !moduleUrl) return false;
  const modulePath = String(moduleUrl).startsWith('file:') ? fileURLToPath(moduleUrl) : String(moduleUrl);
  const resolvedArgv = resolveRealpathForEntry(argv1);
  const resolvedSelf = resolveRealpathForEntry(modulePath);
  if (process.platform === 'win32') {
    return (
      resolvedArgv.replace(/^\\\\\?\\/, '').toLowerCase() ===
      resolvedSelf.replace(/^\\\\\?\\/, '').toLowerCase()
    );
  }
  return resolvedArgv === resolvedSelf;
}

const isEntry = isMainEntry(process.argv[1], import.meta.url);

if (isEntry) {
  runCli().catch((err) => {
    const loc = detectSystemServiceLocale({ fallback: 'en' });
    console.error(sMsg('cliTagError', loc), err?.message || err);
    process.exitCode = 1;
  });
}
