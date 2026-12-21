// Pure read-only Windows storage metadata & live hub probe for offline archival (0 handles, 0 renames, fail-closed)

import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { queryWindowsGateCsvAsync } from './archive-win-tasklist.mjs';

const require = createRequire(import.meta.url);
const { isTrustedWindowsGeminiRootJunction } = require('../../src/utils/fs-safe.cjs');

const DEFAULT_RECENT_WRITE_MS = 12_000;
const DEFAULT_HUB_RECENT_NO_PORT_MS = 86_400_000;
const DEFAULT_HUB_RECENT_SYNC_MS = 43_200_000;
const DEFAULT_PORT_TIMEOUT_MS = 300;
const VERIFIED_REFUSED_HUB_TTL_MS = 60_000;
const VERIFIED_REFUSED_HUB_MAX_ENTRIES = 256;

const BASE_STORAGE_FILES = [
  'conversation_summaries.db',
  'conversation_summaries.db-wal',
  'conversation_summaries.db-shm',
  'agyhub_summaries_proto.pb',
  'antigravity_state.pbtxt',
];
const CONV_DB_FILE_RE = /\.(?:db|db-wal|db-shm)$/i;

const _verifiedRefusedHubCache = new Map();

export function clearVerifiedRefusedHubCache() {
  _verifiedRefusedHubCache.clear();
}

function pruneExpiredRefusedHubCache(now) {
  for (const [key, cachedAt] of _verifiedRefusedHubCache.entries()) {
    if (!Number.isFinite(cachedAt) || now < cachedAt || now - cachedAt > VERIFIED_REFUSED_HUB_TTL_MS) {
      _verifiedRefusedHubCache.delete(key);
    }
  }
}

function recordVerifiedRefusedHub(cacheKey, now) {
  if (!cacheKey) return;
  pruneExpiredRefusedHubCache(now);
  if (_verifiedRefusedHubCache.has(cacheKey)) {
    _verifiedRefusedHubCache.delete(cacheKey);
  }
  while (_verifiedRefusedHubCache.size >= VERIFIED_REFUSED_HUB_MAX_ENTRIES) {
    const oldestKey = _verifiedRefusedHubCache.keys().next().value;
    if (oldestKey === undefined) break;
    _verifiedRefusedHubCache.delete(oldestKey);
  }
  _verifiedRefusedHubCache.set(cacheKey, now);
}

function isVerifiedRefusedHubCached(cacheKey, now) {
  if (!cacheKey) return false;
  const cachedAt = _verifiedRefusedHubCache.get(cacheKey);
  if (!Number.isFinite(cachedAt)) return false;
  if (now < cachedAt || now - cachedAt > VERIFIED_REFUSED_HUB_TTL_MS) {
    _verifiedRefusedHubCache.delete(cacheKey);
    return false;
  }
  return true;
}

function isNotFoundErr(err) {
  return String(err?.code || '').toUpperCase() === 'ENOENT';
}

function normalizePort(raw) {
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : 0;
}

function isPidAlive(pid, killFn) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    killFn(n, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

function probeStorageFilesSync(
  convDir,
  { fsImpl, now, recentWriteWindowMs, ignoreConvDirSelfMtime = false, ignoreFileNames = null }
) {
  const resolvedConvDir = path.resolve(convDir);
  const baseDir = path.dirname(resolvedConvDir);

  let baseDirSt;
  let convDirSt;
  try {
    baseDirSt = fsImpl.lstatSync(baseDir);
    if (baseDirSt?.isSymbolicLink() && isTrustedWindowsGeminiRootJunction(baseDir, { fsImpl })) {
      baseDirSt = fsImpl.statSync(baseDir);
    }
    convDirSt = fsImpl.lstatSync(resolvedConvDir);
  } catch {
    return { busy: true, reason: 'invalid-or-missing-dir' };
  }
  if (
    !baseDirSt ||
    baseDirSt.isSymbolicLink() ||
    !baseDirSt.isDirectory() ||
    !convDirSt ||
    convDirSt.isSymbolicLink() ||
    !convDirSt.isDirectory()
  ) {
    return { busy: true, reason: 'invalid-or-missing-dir' };
  }

  for (const file of BASE_STORAGE_FILES) {
    let st;
    try {
      st = fsImpl.lstatSync(path.join(baseDir, file));
    } catch (err) {
      if (isNotFoundErr(err)) continue;
      return { busy: true, reason: 'probe-exception', file };
    }
    if (st.isSymbolicLink()) return { busy: true, reason: 'symlink-storage-file', file };
    if (!st.isFile()) return { busy: true, reason: 'probe-exception', file };
    if (!Number.isFinite(st.mtimeMs) || now - st.mtimeMs < recentWriteWindowMs) {
      return { busy: true, reason: 'recent-metadata-write', file };
    }
  }

  if (!ignoreConvDirSelfMtime && (!Number.isFinite(convDirSt.mtimeMs) || now - convDirSt.mtimeMs < recentWriteWindowMs)) {
    return { busy: true, reason: 'recent-conv-write', file: path.basename(resolvedConvDir) };
  }

  let entries;
  try {
    entries = fsImpl.readdirSync(resolvedConvDir);
  } catch (err) {
    if (isNotFoundErr(err)) return { busy: true, reason: 'invalid-or-missing-dir' };
    return { busy: true, reason: 'conv-db-probe-error' };
  }

  const walShmFiles = [];
  const dbFiles = [];
  for (const entry of entries) {
    const name = typeof entry === 'string' ? entry : String(entry?.name || '');
    if (!CONV_DB_FILE_RE.test(name)) continue;
    const full = path.join(resolvedConvDir, name);
    let st;
    try {
      st = fsImpl.lstatSync(full);
    } catch (err) {
      if (isNotFoundErr(err)) continue;
      return { busy: true, reason: 'conv-db-probe-error', file: name };
    }
    if (st.isSymbolicLink()) return { busy: true, reason: 'conv-db-probe-error', file: name };
    if (!st.isFile()) continue;
    if (!Number.isFinite(st.mtimeMs)) return { busy: true, reason: 'conv-db-probe-error', file: name };
    if (ignoreFileNames?.has(name.toLowerCase())) continue;
    if (/\.db$/i.test(name)) dbFiles.push({ name, mtimeMs: st.mtimeMs });
    else walShmFiles.push({ name, mtimeMs: st.mtimeMs });
  }

  for (const wf of walShmFiles) {
    if (now - wf.mtimeMs < recentWriteWindowMs) {
      return { busy: true, reason: 'recent-conv-write', file: wf.name };
    }
  }

  dbFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
  for (const df of dbFiles.slice(0, 5)) {
    if (now - df.mtimeMs < recentWriteWindowMs) {
      return { busy: true, reason: 'recent-conv-write', file: df.name };
    }
  }

  return null;
}

export function sampleStorageSettleSnapshot(convDir, fsImpl = fs) {
  if (!convDir || typeof convDir !== 'string' || !convDir.trim()) return null;
  try {
    const resolvedConvDir = path.resolve(convDir);
    const baseDir = path.dirname(resolvedConvDir);
    const baseDirSt = fsImpl.lstatSync(baseDir);
    const convDirSt = fsImpl.lstatSync(resolvedConvDir);
    if (
      !baseDirSt ||
      baseDirSt.isSymbolicLink() ||
      !baseDirSt.isDirectory() ||
      !convDirSt ||
      convDirSt.isSymbolicLink() ||
      !convDirSt.isDirectory()
    ) {
      return null;
    }

    const baseFiles = {};
    for (const file of BASE_STORAGE_FILES) {
      let st;
      try {
        st = fsImpl.lstatSync(path.join(baseDir, file));
      } catch (err) {
        if (isNotFoundErr(err)) {
          baseFiles[file] = Object.freeze({ exists: false, size: 0, mtimeMs: 0 });
          continue;
        }
        return null;
      }
      if (st.isSymbolicLink() || !st.isFile() || !Number.isFinite(st.mtimeMs)) return null;
      baseFiles[file] = Object.freeze({
        exists: true,
        size: Number.isFinite(Number(st.size)) ? Number(st.size) : 0,
        mtimeMs: Number(st.mtimeMs),
      });
    }

    const entries = fsImpl.readdirSync(resolvedConvDir);
    const convList = [];
    for (const entry of entries) {
      const name = typeof entry === 'string' ? entry : String(entry?.name || '');
      if (!CONV_DB_FILE_RE.test(name)) continue;
      const full = path.join(resolvedConvDir, name);
      let st;
      try {
        st = fsImpl.lstatSync(full);
      } catch {
        return null;
      }
      if (st.isSymbolicLink()) return null;
      if (!st.isFile()) continue;
      if (!Number.isFinite(st.mtimeMs)) return null;
      convList.push({
        name,
        size: Number.isFinite(Number(st.size)) ? Number(st.size) : 0,
        mtimeMs: Number(st.mtimeMs),
      });
    }
    convList.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    const convFiles = {};
    for (const item of convList) {
      convFiles[item.name] = Object.freeze({ exists: true, size: item.size, mtimeMs: item.mtimeMs });
    }

    const convDirMtimeMs = Number.isFinite(convDirSt.mtimeMs) ? Number(convDirSt.mtimeMs) : 0;
    const fingerprint = JSON.stringify({ convDirMtimeMs, baseFiles, convFiles });
    return Object.freeze({
      convDirMtimeMs,
      baseFiles: Object.freeze(baseFiles),
      convFiles: Object.freeze(convFiles),
      fingerprint,
    });
  } catch {
    return null;
  }
}

export function probeStorageBaselineDriftSync(convDir, settleBaseline, { fsImpl = fs, ignoreFileNames = null } = {}) {
  if (!settleBaseline || typeof settleBaseline !== 'object' || !settleBaseline.baseFiles) {
    return { busy: true, reason: 'invalid-settle-baseline' };
  }
  if (!convDir || typeof convDir !== 'string' || !convDir.trim()) {
    return { busy: true, reason: 'invalid-or-missing-dir' };
  }
  try {
    const resolvedConvDir = path.resolve(convDir);
    const baseDir = path.dirname(resolvedConvDir);
    let baseDirSt;
    let convDirSt;
    try {
      baseDirSt = fsImpl.lstatSync(baseDir);
      convDirSt = fsImpl.lstatSync(resolvedConvDir);
    } catch {
      return { busy: true, reason: 'invalid-or-missing-dir' };
    }
    if (
      !baseDirSt ||
      baseDirSt.isSymbolicLink() ||
      !baseDirSt.isDirectory() ||
      !convDirSt ||
      convDirSt.isSymbolicLink() ||
      !convDirSt.isDirectory()
    ) {
      return { busy: true, reason: 'invalid-or-missing-dir' };
    }

    for (const file of BASE_STORAGE_FILES) {
      const baseSnap = Object.prototype.hasOwnProperty.call(settleBaseline.baseFiles, file)
        ? settleBaseline.baseFiles[file]
        : null;
      if (!baseSnap || typeof baseSnap !== 'object') {
        return { busy: true, reason: 'invalid-settle-baseline', file };
      }
      let st = null;
      let exists = true;
      try {
        st = fsImpl.lstatSync(path.join(baseDir, file));
      } catch (err) {
        if (isNotFoundErr(err)) exists = false;
        else return { busy: true, reason: 'probe-exception', file };
      }
      if (exists) {
        if (st.isSymbolicLink()) return { busy: true, reason: 'symlink-storage-file', file };
        if (!st.isFile() || !Number.isFinite(st.mtimeMs)) return { busy: true, reason: 'probe-exception', file };
        const size = Number.isFinite(Number(st.size)) ? Number(st.size) : 0;
        const mtimeMs = Number(st.mtimeMs);
        if (!baseSnap.exists || baseSnap.size !== size || baseSnap.mtimeMs !== mtimeMs) {
          return { busy: true, reason: 'storage-baseline-drift', file };
        }
      } else if (baseSnap.exists) {
        return { busy: true, reason: 'storage-baseline-drift', file };
      }
    }

    const ignoreSet = ignoreFileNames instanceof Set
      ? new Set(Array.from(ignoreFileNames, (n) => String(n).toLowerCase()))
      : Array.isArray(ignoreFileNames)
        ? new Set(ignoreFileNames.map((n) => String(n).toLowerCase()))
        : null;

    let entries;
    try {
      entries = fsImpl.readdirSync(resolvedConvDir);
    } catch (err) {
      if (isNotFoundErr(err)) return { busy: true, reason: 'invalid-or-missing-dir' };
      return { busy: true, reason: 'conv-db-probe-error' };
    }

    const convSnapMap = settleBaseline.convFiles && typeof settleBaseline.convFiles === 'object'
      ? settleBaseline.convFiles
      : null;
    for (const entry of entries) {
      const name = typeof entry === 'string' ? entry : String(entry?.name || '');
      if (!CONV_DB_FILE_RE.test(name)) continue;
      const full = path.join(resolvedConvDir, name);
      let st;
      try {
        st = fsImpl.lstatSync(full);
      } catch (err) {
        if (isNotFoundErr(err)) continue;
        return { busy: true, reason: 'conv-db-probe-error', file: name };
      }
      if (st.isSymbolicLink()) return { busy: true, reason: 'conv-db-probe-error', file: name };
      if (!st.isFile()) continue;
      if (!Number.isFinite(st.mtimeMs)) return { busy: true, reason: 'conv-db-probe-error', file: name };
      if (ignoreSet?.has(name.toLowerCase())) continue;
      const baseConv = convSnapMap && Object.prototype.hasOwnProperty.call(convSnapMap, name)
        ? convSnapMap[name]
        : null;
      const size = Number.isFinite(Number(st.size)) ? Number(st.size) : 0;
      const mtimeMs = Number(st.mtimeMs);
      if (!baseConv || baseConv.size !== size || baseConv.mtimeMs !== mtimeMs) {
        return { busy: true, reason: 'storage-baseline-drift', file: name };
      }
    }

    return { busy: false, reason: 'clear' };
  } catch {
    return { busy: true, reason: 'probe-exception' };
  }
}

function collectLiveHubCandidatesSync(baseDir, { fsImpl, now, recentWriteWindowMs, killFn, selfPid }) {
  const daemonDir = path.join(baseDir, 'daemon');
  let entries;
  try {
    entries = fsImpl.readdirSync(daemonDir);
  } catch (err) {
    if (isNotFoundErr(err)) return { error: null, candidates: [] };
    return { error: { busy: true, reason: 'probe-exception' }, candidates: [] };
  }

  const candidates = [];
  for (const entry of entries) {
    const name = typeof entry === 'string' ? entry : String(entry?.name || '');
    if (!/^hub_.*\.json$/i.test(name)) continue;
    const full = path.join(daemonDir, name);
    let st;
    try {
      st = fsImpl.lstatSync(full);
    } catch (err) {
      if (isNotFoundErr(err)) continue;
      return { error: { busy: true, reason: 'probe-exception' }, candidates: [] };
    }
    if (st.isSymbolicLink() || !st.isFile()) continue;

    let rawText;
    try {
      rawText = fsImpl.readFileSync(full, 'utf8');
    } catch (err) {
      if (isNotFoundErr(err)) continue;
      return { error: { busy: true, reason: 'probe-exception' }, candidates: [] };
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      if (!Number.isFinite(st.mtimeMs) || now - st.mtimeMs < recentWriteWindowMs) {
        return { error: { busy: true, reason: 'hub-json-active', file: name }, candidates: [] };
      }
      continue;
    }

    const pid = Number(parsed?.pid);
    if (!Number.isInteger(pid) || pid <= 0 || pid === selfPid) continue;
    if (!isPidAlive(pid, killFn)) continue;

    const httpsPort = normalizePort(parsed?.httpsPort);
    const httpPort = normalizePort(parsed?.httpPort);
    const ports = Array.from(new Set([httpsPort, httpPort].filter((p) => p > 0)));
    const sizeVal = Number.isFinite(Number(st.size)) ? Number(st.size) : 0;
    const cacheKey = `${path.resolve(full)}|${st.mtimeMs}|${sizeVal}|${pid}|${ports.join(',')}`;
    candidates.push({ pid, mtimeMs: st.mtimeMs, ports, cacheKey });
  }
  return { error: null, candidates };
}

function normalizePortProbeResult(res) {
  if (res && typeof res === 'object') {
    if (typeof res.status === 'string') return res.status;
    if (res.refused === true || res.unreachable === true) return 'refused';
    if (res.alive === true || res.connected === true) return 'connected';
  }
  if (res === false) return 'refused';
  if (res === true) return 'connected';
  return 'error';
}

function probeLoopbackPortAsync(port, { probePortFn = null, timeoutMs = DEFAULT_PORT_TIMEOUT_MS } = {}) {
  if (typeof probePortFn === 'function') {
    return Promise.resolve()
      .then(() => probePortFn(port))
      .then((res) => normalizePortProbeResult(res))
      .catch((err) => (err?.code === 'ECONNREFUSED' ? 'refused' : 'error'));
  }
  return new Promise((resolve) => {
    let settled = false;
    let sock = null;
    const done = (status) => {
      if (settled) return;
      settled = true;
      try { sock?.destroy(); } catch {}
      resolve(status);
    };
    try {
      sock = net.connect({ host: '127.0.0.1', port });
      sock.setTimeout(Math.max(50, timeoutMs));
      sock.once('connect', () => done('connected'));
      sock.once('timeout', () => done('timeout'));
      sock.once('error', (err) => done(err?.code === 'ECONNREFUSED' ? 'refused' : 'error'));
    } catch {
      done('error');
    }
  });
}

function resolveProbeCtx(opts = {}) {
  const fsImpl = opts.fsImpl || fs;
  const nowFn = typeof opts.nowFn === 'function' ? opts.nowFn : Date.now;
  const killFn = typeof opts.killFn === 'function' ? opts.killFn : process.kill;
  const selfPid = Number.isInteger(Number(opts.selfPid)) && Number(opts.selfPid) > 0 ? Number(opts.selfPid) : process.pid;
  const rawRecent = opts.recentWriteWindowMs !== undefined && opts.recentWriteWindowMs !== null
    ? opts.recentWriteWindowMs
    : opts.recentWriteMs;
  const recentWriteWindowMs =
    rawRecent !== undefined && rawRecent !== null && Number.isFinite(Number(rawRecent))
      ? Number(rawRecent)
      : DEFAULT_RECENT_WRITE_MS;
  const hubRecentNoPortMs = Number.isFinite(Number(opts.hubRecentNoPortMs))
    ? Number(opts.hubRecentNoPortMs)
    : DEFAULT_HUB_RECENT_NO_PORT_MS;
  const hubRecentSyncMs = Number.isFinite(Number(opts.hubRecentSyncMs))
    ? Number(opts.hubRecentSyncMs)
    : DEFAULT_HUB_RECENT_SYNC_MS;
  const portTimeoutMs = Number.isFinite(Number(opts.portTimeoutMs)) ? Number(opts.portTimeoutMs) : DEFAULT_PORT_TIMEOUT_MS;
  const ignoreConvDirSelfMtime = Boolean(opts.ignoreConvDirSelfMtime);
  const ignoreFileNames = opts.ignoreFileNames instanceof Set
    ? new Set(Array.from(opts.ignoreFileNames, (n) => String(n).toLowerCase()))
    : Array.isArray(opts.ignoreFileNames)
      ? new Set(opts.ignoreFileNames.map((n) => String(n).toLowerCase()))
      : null;
  return {
    fsImpl,
    now: nowFn(),
    killFn,
    selfPid,
    recentWriteWindowMs,
    hubRecentNoPortMs,
    hubRecentSyncMs,
    portTimeoutMs,
    ignoreConvDirSelfMtime,
    ignoreFileNames,
  };
}

export function probeWindowsStorageBusySync(convDir, opts = {}) {
  if (!convDir || typeof convDir !== 'string' || !convDir.trim()) {
    return { busy: true, reason: 'missing-conv-dir' };
  }
  try {
    const ctx = resolveProbeCtx(opts);
    const fileHit = probeStorageFilesSync(convDir, ctx);
    if (fileHit) return fileHit;

    const baseDir = path.dirname(path.resolve(convDir));
    const { error, candidates } = collectLiveHubCandidatesSync(baseDir, ctx);
    if (error) return error;

    const probePortSyncFn = typeof opts.probePortSyncFn === 'function' ? opts.probePortSyncFn : null;
    for (const cand of candidates) {
      if (probePortSyncFn && cand.ports.length > 0) {
        for (const port of cand.ports) {
          let status = 'error';
          try {
            status = normalizePortProbeResult(probePortSyncFn(port));
          } catch (err) {
            status = err?.code === 'ECONNREFUSED' ? 'refused' : 'error';
          }
          if (status !== 'refused') return { busy: true, reason: 'hub-alive', pid: cand.pid, port };
        }
        continue;
      }
      if (!probePortSyncFn && cand.ports.length > 0 && isVerifiedRefusedHubCached(cand.cacheKey, ctx.now)) {
        continue;
      }
      if (ctx.hubRecentSyncMs > 0 && ctx.now - cand.mtimeMs < ctx.hubRecentSyncMs) {
        return { busy: true, reason: 'hub-pid-recent-alive', pid: cand.pid };
      }
    }
    return { busy: false, reason: 'clear' };
  } catch {
    return { busy: true, reason: 'probe-exception' };
  }
}

export async function probeWindowsStorageBusyAsync(convDir, opts = {}) {
  if (!convDir || typeof convDir !== 'string' || !convDir.trim()) {
    return { busy: true, reason: 'missing-conv-dir' };
  }
  try {
    const ctx = resolveProbeCtx(opts);
    const fileHit = probeStorageFilesSync(convDir, ctx);
    if (fileHit) return fileHit;

    const baseDir = path.dirname(path.resolve(convDir));
    const { error, candidates } = collectLiveHubCandidatesSync(baseDir, ctx);
    if (error) return error;

    const probePortFn = typeof opts.probePortFn === 'function' ? opts.probePortFn : null;
    for (const cand of candidates) {
      if (cand.ports.length > 0) {
        for (const port of cand.ports) {
          const status = await probeLoopbackPortAsync(port, { probePortFn, timeoutMs: ctx.portTimeoutMs });
          if (status !== 'refused') return { busy: true, reason: 'hub-alive', pid: cand.pid, port };
        }
        recordVerifiedRefusedHub(cand.cacheKey, ctx.now);
        continue;
      }
      if (ctx.hubRecentNoPortMs > 0 && ctx.now - cand.mtimeMs < ctx.hubRecentNoPortMs) {
        return { busy: true, reason: 'hub-pid-alive-no-port', pid: cand.pid };
      }
    }
    return { busy: false, reason: 'clear' };
  } catch {
    return { busy: true, reason: 'probe-exception' };
  }
}

export async function checkDesktopHostAbsentAfterFailure({
  targetPlatform,
  hostPid,
  lastInspect,
  hooks,
  killFn,
  lockfilePath = undefined,
  probeLockfileFn = undefined,
  deps = {},
}) {
  if (typeof hooks.isDesktopHostAbsentFn === 'function') {
    try { return Boolean(await hooks.isDesktopHostAbsentFn(lastInspect)); } catch { return false; }
  }
  const {
    isPidAliveSync,
    desktopMainAppRe,
    electronAppRe,
    winAntigravityExeRe,
    isWindowlessTasklistTitle,
    probeWindowsLockfileReleasedSync,
    resolveWindowsAntigravityLockfilePath,
    decodeWindowsConsoleOutput,
    parseCsvFields,
  } = deps;
  if (targetPlatform === 'darwin' || targetPlatform === 'linux') {
    if (hostPid > 0 && hostPid !== process.pid && isPidAliveSync(hostPid, killFn)) return false;
    const blockers = Array.isArray(lastInspect?.blockers) ? lastInspect.blockers : [];
    if (blockers.some((b) => /^<(?:probe-error|empty-ps|invalid-ps)/i.test(String(b?.imageName || '')))) return false;
    const hasCustom = Boolean(
      typeof hooks.evaluateExitGate === 'function' ||
        typeof hooks.inspectProcesses === 'function' ||
        typeof hooks.checkRunning === 'function'
    );
    if (hasCustom && typeof hooks.psText !== 'string') {
      if (hostPid > 0 && blockers.some((b) => Number(b?.pid) === hostPid)) return false;
      return hostPid > 0 || blockers.every((b) => String(b?.imageName || '').toLowerCase() === 'agy');
    }
    try {
      const psOpts = { encoding: 'utf8', timeout: 5000, maxBuffer: 8 * 1024 * 1024 };
      const raw =
        typeof hooks.psText === 'string'
          ? hooks.psText
          : await (typeof hooks.execAsync === 'function'
              ? hooks.execAsync('ps', ['-ww', '-eo', 'pid=,args='], psOpts)
              : new Promise((resolve, reject) => {
                  execFile('ps', ['-ww', '-eo', 'pid=,args='], psOpts, (err, stdout) => (err ? reject(err) : resolve(String(stdout || ''))));
                }));
      const text = String(raw || '').trim();
      if (!text) return false;
      let parsedRows = 0;
      for (const rawLine of text.split(/\r?\n/)) {
        const m = /^\s*(\d+)\s+(.+)$/.exec(rawLine);
        if (!m) continue;
        parsedRows += 1;
        const pid = Number(m[1]);
        const cmd = m[2].trim();
        if (pid === process.pid) continue;
        if (hostPid > 0 && pid === hostPid) return false;
        if (targetPlatform === 'darwin') {
          if (desktopMainAppRe.test(cmd)) return false;
        } else if (/^(?:["']?)(?:\S*\/)?antigravity(?:\.appimage)?(?:["']?)(?:\s|$)/i.test(cmd) || electronAppRe.test(cmd)) {
          return false;
        }
      }
      return parsedRows > 0;
    } catch {
      return false;
    }
  }
  if (targetPlatform !== 'win32') return false;
  const effectiveProbeLock =
    typeof probeLockfileFn === 'function'
      ? probeLockfileFn
      : typeof hooks.probeLockfileFn === 'function'
        ? hooks.probeLockfileFn
        : probeWindowsLockfileReleasedSync;
  const effectiveLockPath =
    lockfilePath !== undefined && lockfilePath !== null
      ? String(lockfilePath)
      : resolveWindowsAntigravityLockfilePath();
  const isLockfileReleased = () => {
    try { return effectiveProbeLock(effectiveLockPath)?.released === true; } catch { return false; }
  };
  const hasLockfileTarget =
    lockfilePath !== undefined || typeof probeLockfileFn === 'function' || typeof hooks.probeLockfileFn === 'function';
  const hasCustom = Boolean(
    typeof hooks.evaluateExitGate === 'function' ||
      typeof hooks.inspectProcesses === 'function' ||
      typeof hooks.checkRunning === 'function'
  );
  if (hasCustom) {
    if (lastInspect?.signals?.allWindowless !== true) return false;
    if (lastInspect?.signals?.hostPidStatus === 'alive') return false;
    if (
      lastInspect?.signals &&
      Object.prototype.hasOwnProperty.call(lastInspect.signals, 'lockfileReleased') &&
      lastInspect.signals.lockfileReleased !== true
    ) return false;
    if ((lastInspect?.blockers || []).some((b) => String(b?.imageName || '').toLowerCase() === 'lockfile')) return false;
    const hasWindowedBlocker = (lastInspect?.blockers || []).some(
      (b) => winAntigravityExeRe.test(String(b?.imageName || '')) && b?.windowTitle && !isWindowlessTasklistTitle(b.windowTitle)
    );
    if (hasWindowedBlocker) return false;
    if (hasLockfileTarget && !isLockfileReleased()) return false;
    return true;
  }
  if (hostPid > 0 && hostPid !== process.pid && isPidAliveSync(hostPid, killFn)) return false;
  if (!isLockfileReleased()) return false;
  try {
    const execAsyncFn = typeof hooks.execAsync === 'function'
      ? hooks.execAsync
      : (file, args, opts) => new Promise((resolve, reject) => {
          execFile(file, args, opts, (err, stdout) => (err ? reject(err) : resolve(stdout)));
        });
    const raw =
      typeof hooks.tasklistCsv === 'string' || Buffer.isBuffer(hooks.tasklistCsv)
        ? hooks.tasklistCsv
        : await queryWindowsGateCsvAsync(execAsyncFn, process.pid);
    const text = decodeWindowsConsoleOutput(raw).trim();
    if (!text) return false;
    let parsedRows = 0;
    for (const rawLine of text.split(/\r?\n/)) {
      const fields = parseCsvFields(rawLine);
      if (fields.length < 2) continue;
      parsedRows += 1;
      const imageName = fields[0];
      const pid = Number(fields[1]);
      if (!winAntigravityExeRe.test(imageName)) continue;
      if (hostPid > 0 && pid === hostPid) return false;
      const hasWindowCol = fields.length >= 9;
      const windowTitle = hasWindowCol ? String(fields[8] || '').trim() : '<missing-title-col>';
      if (!hasWindowCol || !isWindowlessTasklistTitle(windowTitle)) return false;
    }
    return parsedRows > 0;
  } catch {
    return false;
  }
}
