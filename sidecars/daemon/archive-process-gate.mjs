// Read-only process exit gate & memory probe for offline conversation archival (0 WMI, 0 force-kill, fail-closed)

import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { probeWindowsStorageBusySync, probeWindowsStorageBusyAsync, probeStorageBaselineDriftSync } from './archive-storage-probe.mjs';
import {
  WIN_ANTIGRAVITY_EXE_RE,
  WIN_TASKLIST_NO_MATCH_RE,
  parseCsvFields,
  decodeWindowsConsoleOutput,
  formatProbeErrorCode,
  queryWindowsGateCsvSync,
  queryWindowsGateCsvAsync,
} from './archive-win-tasklist.mjs';

export { WIN_ANTIGRAVITY_EXE_RE, parseCsvFields, decodeWindowsConsoleOutput };

export const WIN_HOST_PROCESS_RE = /^(?:language_server[^"]*|antigravity|agy)\.exe$/i;
export const WIN_LS_ONLY_PROCESS_RE = /^language_server[^"]*\.exe$/i;
export const WIN_AGY_ONLY_PROCESS_RE = /^agy\.exe$/i;
export const POSIX_LS_RE = /(?:^|[/"'])language_server(?:[^\s/]*)?(?:\s|$)/i;
export const POSIX_ANTIGRAVITY_APP_RE = /(?:^|[/"'])Antigravity(?:\s+Helper(?:\s+\([^)]+\))?)?\.app\/Contents\/MacOS\//i;
export const POSIX_DESKTOP_MAIN_APP_RE = /(?:^|[/"'])Antigravity\.app\/Contents\/MacOS\/Antigravity["']?(?:\s|$)/i;
export const POSIX_HOST_ARGV0_RE = /^(?:["']?)(?:\S*\/)?(?:antigravity(?:\.appimage)?|agy)(?:["']?)(?:\s|$)/i;
export const POSIX_ELECTRON_APP_RE = /(?:^|\/)antigravity\/resources\/app/i;
export const POSIX_SELF_SCRIPT_RE = /(?:^|[\/\s"'])(?:conversation-archive\.mjs|archive-(?:subagents|old-main)\.(?:sh|command)|restore-(?:latest-archive|batch-[0-9T-]+(?:-[a-f0-9]{8})?)\.(?:sh|command))(?:["'\s]|$)/i;

const POSIX_HELPER_APP_RE = /(?:^|[/"'])Antigravity\s+Helper(\s+\([^)]+\))?\.app\/Contents\/MacOS\/Antigravity\s+Helper\1["']?(?:\s|$)/i;
const POSIX_ELECTRON_SUBPROCESS_FLAG_RE = /(?:^|\s)--type=(?:["']?)(?:renderer|gpu-process|utility|zygote|crashpad-handler|broker)(?:["']?)(?:\s|$)/i;
const POSIX_SIDECAR_SDK_RE = /(?:^|\s)--import=(?:["']?)(?:file:\/\/)?[^\s"']*\/node_modules\/sidecar_sdk\/register_loader\.js(?:["']?)(?:\s|$)/i;
export const isPosixPluginSidecarCommandLine = (cmd) => {
  const s = String(cmd || '').trim();
  return Boolean(s && !POSIX_LS_RE.test(s) && !POSIX_DESKTOP_MAIN_APP_RE.test(s) && !POSIX_ELECTRON_SUBPROCESS_FLAG_RE.test(s) && POSIX_HELPER_APP_RE.test(s) && POSIX_SIDECAR_SDK_RE.test(s));
};

const AGY_ACP_SUBCOMMAND_RE = /(?:^|[\\/\s"'])agy(?:\.exe)?["']?\s+acp(?:\s|$)/i;
const WINDOWLESS_TITLE_RE = /^(?:N\/A|暂缺|暫缺|暂无|なし|該当なし|해당 없음|nicht zutreffend|non disponible|no disponible|yok|н\/д|OleMainThreadWndName|Default IME|MSCTFIME UI|GDI\+ Window|DWM Notification Window)?$/i;
const WIN_AGY_CMD_CACHE_TTL_MS = 120_000;
const _winAgyCmdCacheByResolver = new WeakMap();

export function getDefaultWindowsAppStoragePath({ env = process.env, homeDir = os.homedir() } = {}) {
  const appData = typeof env?.APPDATA === 'string' && env.APPDATA.trim()
    ? env.APPDATA.trim() : path.win32.join(homeDir || os.homedir(), 'AppData', 'Roaming');
  return path.win32.join(appData, 'Antigravity', 'app_storage.json');
}

export function resolveWindowsAntigravityLockfilePath({ env = process.env, homeDir = os.homedir() } = {}) {
  const appData = typeof env?.APPDATA === 'string' && env.APPDATA.trim()
    ? env.APPDATA.trim() : path.win32.join(homeDir || os.homedir(), 'AppData', 'Roaming');
  return path.win32.join(appData, 'Antigravity', 'lockfile');
}

function getPlatformPathModule(platform = process.platform) {
  return platform === 'win32' ? path.win32 : path.posix;
}

function expandTildePath(p, homeDir, platform = process.platform) {
  const raw = String(p || '').trim();
  if (!raw || !homeDir) return raw;
  const pathMod = getPlatformPathModule(platform);
  if (raw === '~') return homeDir;
  if (raw.startsWith('~/') || (platform === 'win32' && raw.startsWith('~\\'))) {
    return pathMod.join(homeDir, raw.slice(2));
  }
  return raw;
}

function normalizePathForCompare(p, platform = process.platform, homeDir = '') {
  const expanded = expandTildePath(p, homeDir, platform);
  const raw = String(expanded || '').trim();
  if (!raw) return '';
  const pathMod = getPlatformPathModule(platform);
  const preNormalized = platform === 'win32' ? raw.replace(/\//g, '\\') : raw;
  const resolved = pathMod.resolve(preNormalized);
  return platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function extractCliFlagValue(cmdLine, flagName) {
  const s = String(cmdLine || '');
  const escaped = flagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const eqRe = new RegExp(`(?:^|\\s)${escaped}=(?:"([^"]+)"|'([^']+)'|(\\S+))`, 'i');
  const eqMatch = eqRe.exec(s);
  if (eqMatch) return (eqMatch[1] ?? eqMatch[2] ?? eqMatch[3] ?? '').trim();
  const spRe = new RegExp(`(?:^|\\s)${escaped}\\s+(?:"([^"]+)"|'([^']+)'|(\\S+))`, 'i');
  const spMatch = spRe.exec(s);
  if (spMatch) return (spMatch[1] ?? spMatch[2] ?? spMatch[3] ?? '').trim();
  return '';
}

export function isIsolatedExternalAgyCommandLine(
  cmdLine,
  {
    platform = process.platform,
    defaultGeminiDir = path.join(os.homedir(), '.gemini'),
    defaultAppDataDir = '',
    homeDir = '',
  } = {}
) {
  const s = String(cmdLine || '').trim();
  if (!s) return false;
  if (/language_server/i.test(s)) return false;
  if (!AGY_ACP_SUBCOMMAND_RE.test(s)) return false;

  const pathMod = getPlatformPathModule(platform);
  let defaultGem = '';
  let defaultGemAntigravity = '';
  let inferredHome = '';
  try {
    const baseGem = String(defaultGeminiDir || '').trim();
    const resolvedBaseGem = baseGem
      ? pathMod.resolve(platform === 'win32' ? baseGem.replace(/\//g, '\\') : baseGem)
      : '';
    inferredHome =
      String(homeDir || '').trim() ||
      (resolvedBaseGem ? pathMod.dirname(resolvedBaseGem) : os.homedir());
    defaultGem = normalizePathForCompare(baseGem, platform, inferredHome);
    defaultGemAntigravity = baseGem
      ? normalizePathForCompare(pathMod.join(baseGem, 'antigravity'), platform, inferredHome)
      : '';
  } catch {
    return false;
  }

  let hasIsolatedGeminiDir = false;
  const geminiDir = extractCliFlagValue(s, '--gemini-dir');
  if (geminiDir) {
    try {
      const targetGem = normalizePathForCompare(geminiDir, platform, inferredHome);
      if (!targetGem || targetGem === defaultGem || targetGem === defaultGemAntigravity) return false;
      hasIsolatedGeminiDir = true;
    } catch {
      return false;
    }
  }

  let hasIsolatedAppDataDir = false;
  const appDataDir = extractCliFlagValue(s, '--app-data-dir');
  if (appDataDir) {
    if (/[\\/]|^~(?:$|[\\/])/.test(appDataDir)) {
      try {
        const targetAppData = normalizePathForCompare(appDataDir, platform, inferredHome);
        if (!targetAppData) return false;
        const defaultAppDataCandidates = new Set();
        if (defaultGem) defaultAppDataCandidates.add(defaultGem);
        if (defaultGemAntigravity) defaultAppDataCandidates.add(defaultGemAntigravity);
        if (defaultAppDataDir) {
          defaultAppDataCandidates.add(normalizePathForCompare(defaultAppDataDir, platform, inferredHome));
        }
        if (platform === 'win32') {
          if (inferredHome) {
            defaultAppDataCandidates.add(
              normalizePathForCompare(path.win32.join(inferredHome, 'AppData', 'Roaming', 'Antigravity'), 'win32', inferredHome)
            );
            defaultAppDataCandidates.add(
              normalizePathForCompare(path.win32.join(inferredHome, 'AppData', 'Local', 'Antigravity'), 'win32', inferredHome)
            );
          }
          if (process.platform === 'win32') {
            defaultAppDataCandidates.add(
              normalizePathForCompare(path.win32.dirname(getDefaultWindowsAppStoragePath()), 'win32', inferredHome)
            );
          }
        } else if (platform === 'darwin' && inferredHome) {
          defaultAppDataCandidates.add(
            normalizePathForCompare(path.posix.join(inferredHome, 'Library', 'Application Support', 'Antigravity'), 'darwin', inferredHome)
          );
        } else if (inferredHome) {
          defaultAppDataCandidates.add(
            normalizePathForCompare(path.posix.join(inferredHome, '.config', 'Antigravity'), platform, inferredHome)
          );
        }
        if (defaultAppDataCandidates.has(targetAppData)) return false;
        hasIsolatedAppDataDir = true;
      } catch {
        return false;
      }
    } else {
      if (appDataDir.toLowerCase() === 'antigravity') return false;
      hasIsolatedAppDataDir = true;
    }
  }

  return hasIsolatedGeminiDir || hasIsolatedAppDataDir;
}

function getWinAgyCmdCache(resolverKey) {
  let cache = _winAgyCmdCacheByResolver.get(resolverKey);
  if (!cache) {
    cache = new Map();
    _winAgyCmdCacheByResolver.set(resolverKey, cache);
  }
  return cache;
}

function pruneWinAgyCmdCache(resolverKey, liveAgyPids = [], now = Date.now()) {
  if (typeof resolverKey !== 'function') return;
  const cache = getWinAgyCmdCache(resolverKey);
  if (cache.size === 0) return;
  const liveSet = new Set(liveAgyPids);
  for (const [pid, entry] of cache.entries()) {
    if (!liveSet.has(pid) || now - entry.at > WIN_AGY_CMD_CACHE_TTL_MS) cache.delete(pid);
  }
}

function resolveWindowsAgyCommandLinesCached(pids, resolver) {
  const validPids = Array.from(new Set(pids.filter((p) => Number.isInteger(p) && p > 0)));
  const map = new Map();
  if (typeof resolver !== 'function') return map;
  if (validPids.length === 0) {
    pruneWinAgyCmdCache(resolver, []);
    return map;
  }
  const now = Date.now();
  pruneWinAgyCmdCache(resolver, validPids, now);
  const cache = getWinAgyCmdCache(resolver);
  const missingPids = [];
  for (const pid of validPids) {
    const hit = cache.get(pid);
    if (hit && typeof hit.cmd === 'string' && hit.cmd) map.set(pid, hit.cmd);
    else missingPids.push(pid);
  }
  if (missingPids.length === 0) return map;

  const queried = resolver(missingPids);
  const fetchedAt = Date.now();
  for (const pid of missingPids) {
    const cmd = queried instanceof Map ? queried.get(pid) : queried?.[pid];
    if (typeof cmd === 'string' && cmd) {
      map.set(pid, cmd);
      cache.set(pid, { cmd, at: fetchedAt });
    }
  }
  return map;
}

export function isWindowlessTasklistTitle(title) {
  return WINDOWLESS_TITLE_RE.test(String(title || '').trim());
}

export function parseWindowsTasklistCsvDetailed(
  csvText,
  {
    selfPid = process.pid,
    queryCommandLines = null,
    resolveAgyCommandLines = null,
    onLiveAgyPids = null,
    defaultGeminiDir = path.join(os.homedir(), '.gemini'),
    defaultAppDataDir = '',
  } = {}
) {
  const text = decodeWindowsConsoleOutput(csvText).trim();
  if (!text) {
    return { running: true, blockers: [{ imageName: '<empty-tasklist>', pid: 0 }], ignoredAcp: [] };
  }
  let parsedCount = 0;
  const hardBlockers = [];
  const agyCandidates = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = /^\s*"([^"]+)"\s*,\s*"(\d+)",/.exec(line);
    if (!m) continue;
    parsedCount++;
    const imageName = m[1];
    const pid = Number(m[2]);
    if (Number.isInteger(selfPid) && selfPid > 0 && pid === selfPid && !WIN_LS_ONLY_PROCESS_RE.test(imageName)) continue;
    if (WIN_HOST_PROCESS_RE.test(imageName)) {
      if (WIN_AGY_ONLY_PROCESS_RE.test(imageName)) agyCandidates.push({ imageName, pid });
      else hardBlockers.push({ imageName, pid });
    }
  }
  if (parsedCount === 0) return { running: true, blockers: [{ imageName: '<invalid-tasklist-csv>', pid: 0 }], ignoredAcp: [] };
  if (typeof onLiveAgyPids === 'function') { try { onLiveAgyPids(agyCandidates.map((c) => c.pid)); } catch {} }
  if (hardBlockers.length > 0) return { running: true, blockers: hardBlockers, ignoredAcp: [] };
  if (agyCandidates.length === 0) return { running: false, blockers: [], ignoredAcp: [] };
  const cmdResolver = typeof queryCommandLines === 'function' ? queryCommandLines : typeof resolveAgyCommandLines === 'function' ? resolveAgyCommandLines : null;
  if (!cmdResolver) return { running: true, blockers: agyCandidates, ignoredAcp: [] };
  try {
    const cmdMap = cmdResolver(agyCandidates.map((c) => c.pid));
    const blockers = [];
    const ignoredAcp = [];
    for (const cand of agyCandidates) {
      const cmd = cmdMap instanceof Map ? cmdMap.get(cand.pid) : cmdMap?.[cand.pid];
      if (cmd && isIsolatedExternalAgyCommandLine(cmd, { platform: 'win32', defaultGeminiDir, defaultAppDataDir })) {
        ignoredAcp.push({ ...cand, isolatedAcp: true });
      } else {
        blockers.push(cand);
      }
    }
    return { running: blockers.length > 0, blockers, ignoredAcp };
  } catch {
    return { running: true, blockers: agyCandidates, ignoredAcp: [] };
  }
}

export function parseWindowsTasklistCsv(csvText, opts = {}) {
  return parseWindowsTasklistCsvDetailed(csvText, opts).running;
}

function parsePosixProcessListDetailed(
  psText,
  {
    selfPid = process.pid,
    selfPpid = process.ppid,
    platform = process.platform === 'darwin' ? 'darwin' : 'linux',
    defaultGeminiDir = path.join(os.homedir(), '.gemini'),
    defaultAppDataDir = '',
  } = {}
) {
  const text = String(psText || '').trim();
  if (!text) return { running: true, blockers: [{ imageName: '<empty-ps>', pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
  let parsedCount = 0;
  const blockers = [];
  const ignoredAcp = [];
  const ignoredSidecars = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(.+)$/.exec(rawLine);
    if (!m) continue;
    parsedCount++;
    const pid = Number(m[1]);
    const cmd = m[2].trim();
    if (pid === selfPid) continue;
    if (POSIX_SELF_SCRIPT_RE.test(cmd) && (pid === selfPpid || /^(?:["']?)(?:\S*\/)?(?:node|bash|sh|zsh|env)(?:["']?)(?:\s|$)/i.test(cmd))) continue;
    const isLs = POSIX_LS_RE.test(cmd);
    if (isLs) { blockers.push({ imageName: 'language_server', pid }); continue; }
    if (POSIX_ANTIGRAVITY_APP_RE.test(cmd) || POSIX_ELECTRON_APP_RE.test(cmd)) {
      if (isPosixPluginSidecarCommandLine(cmd)) ignoredSidecars.push({ imageName: 'Antigravity Helper', pid, sidecarSdk: true });
      else blockers.push({ imageName: 'Antigravity', pid });
      continue;
    }
    if (POSIX_HOST_ARGV0_RE.test(cmd)) {
      if (isIsolatedExternalAgyCommandLine(cmd, { platform, defaultGeminiDir, defaultAppDataDir })) {
        ignoredAcp.push({ imageName: 'agy', pid, isolatedAcp: true });
      } else {
        blockers.push({ imageName: 'agy', pid });
      }
    }
  }
  if (parsedCount === 0) return { running: true, blockers: [{ imageName: '<invalid-ps>', pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
  return { running: blockers.length > 0, blockers, ignoredAcp, ignoredSidecars };
}

export function parsePosixProcessList(psText, opts = {}) {
  return parsePosixProcessListDetailed(psText, opts).running;
}

export function inspectLanguageServerProcesses({
  platform = process.platform,
  exec = execFileSync,
  selfPid = process.pid,
  selfPpid = process.ppid,
  queryCommandLines = undefined,
  resolveAgyCommandLines = undefined,
  defaultGeminiDir = path.join(os.homedir(), '.gemini'),
  defaultAppDataDir = '',
} = {}) {
  try {
    if (platform === 'win32') {
      const out = exec('tasklist.exe', ['/NH', '/FO', 'CSV'], { encoding: 'buffer', windowsHide: true, timeout: 6000, maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
      const injectedResolver = typeof queryCommandLines === 'function' ? queryCommandLines : typeof resolveAgyCommandLines === 'function' ? resolveAgyCommandLines : null;
      const cachedResolver = injectedResolver ? (pids) => resolveWindowsAgyCommandLinesCached(pids, injectedResolver) : null;
      const onLiveAgyPids = injectedResolver ? (pids) => pruneWinAgyCmdCache(injectedResolver, pids) : null;
      return parseWindowsTasklistCsvDetailed(out, { selfPid, queryCommandLines: cachedResolver, onLiveAgyPids, defaultGeminiDir, defaultAppDataDir });
    }
    const out = exec('ps', ['-ww', '-eo', 'pid=,args='], { encoding: 'utf8', timeout: 5000, maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    return parsePosixProcessListDetailed(out, { selfPid, selfPpid, platform: platform === 'darwin' ? 'darwin' : 'linux', defaultGeminiDir, defaultAppDataDir });
  } catch (err) {
    return { running: true, blockers: [{ imageName: `<probe-error:${String(err?.code || 'ERR')}>`, pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
  }
}

export function isLanguageServerRunning(opts = {}) {
  return inspectLanguageServerProcesses(opts).running;
}

const LOOP_RUNNING_CHECK_INTERVAL_MS = 500;

export function createLoopRunningChecker(isRunning, rawCheckRunning, minIntervalMs = LOOP_RUNNING_CHECK_INTERVAL_MS, nowFn = Date.now) {
  const overrideMs = Number(rawCheckRunning?.__loopIntervalMs);
  const effectiveIntervalMs = Number.isFinite(overrideMs) && overrideMs > 0 ? overrideMs : minIntervalMs;
  const allowThrottle = rawCheckRunning === isLanguageServerRunning || Boolean(rawCheckRunning?.__allowLoopThrottle);
  if (!allowThrottle || !(effectiveIntervalMs > 0)) return isRunning;
  let lastCheckedAt = 0;
  let latchedRunning = false;
  return () => {
    if (latchedRunning) return true;
    const now = nowFn();
    if (now < lastCheckedAt) lastCheckedAt = 0;
    if (now - lastCheckedAt < effectiveIntervalMs) return false;
    lastCheckedAt = now;
    latchedRunning = Boolean(isRunning());
    return latchedRunning;
  };
}

export function isPidAliveSync(pid, killFn = process.kill) {
  const n = Number(pid);
  if (!Number.isInteger(n) || n <= 0) return false;
  try {
    killFn(n, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

export function probeLoopbackPortStatusAsync(port, { timeoutMs = 450, host = '127.0.0.1', connectFn = null } = {}) {
  const portNum = Number(port);
  if (!Number.isInteger(portNum) || portNum <= 0 || portNum > 65535) return Promise.resolve({ unreachable: false, status: 'unknown' });
  if (typeof connectFn === 'function') {
    return Promise.resolve(connectFn(portNum))
      .then((res) => {
        if (res && typeof res === 'object' && typeof res.status === 'string') {
          return { unreachable: res.status === 'refused', status: res.status };
        }
        return res ? { unreachable: false, status: 'connected' } : { unreachable: true, status: 'refused' };
      })
      .catch((err) => (err?.code === 'ECONNREFUSED' ? { unreachable: true, status: 'refused' } : { unreachable: false, status: 'error' }));
  }
  return new Promise((resolve) => {
    let settled = false;
    let sock = null;
    const done = (unreachable, status) => {
      if (settled) return;
      settled = true;
      try { sock?.destroy(); } catch {}
      resolve({ unreachable: Boolean(unreachable), status });
    };
    try {
      sock = net.connect({ host, port: portNum });
      sock.setTimeout(Math.max(100, timeoutMs));
      sock.once('connect', () => done(false, 'connected'));
      sock.once('timeout', () => done(false, 'timeout'));
      sock.once('error', (err) => done(err?.code === 'ECONNREFUSED', err?.code === 'ECONNREFUSED' ? 'refused' : 'error'));
    } catch {
      done(false, 'error');
    }
  });
}

export function probeLoopbackPortUnreachableAsync(port, opts = {}) {
  return probeLoopbackPortStatusAsync(port, opts).then((r) => r.unreachable);
}

export function probeWindowsLockfileReleasedSync(lockfilePath, fsImpl = fs) {
  const target = String(lockfilePath || '').trim();
  if (!target) return { released: false, existed: false, status: 'unknown' };
  try {
    const st = fsImpl.lstatSync(target);
    if (st.isSymbolicLink()) return { released: false, existed: true, status: 'symlink', reason: 'symlink' };
    return { released: false, existed: true, status: 'present-not-exclusive', reason: 'lockfile-present' };
  } catch (err) {
    if (err?.code === 'ENOENT') return { released: true, existed: false, status: 'absent' };
    return { released: false, existed: true, status: String(err?.code || 'LOCKED'), reason: String(err?.code || 'LOCKED') };
  }
}

function classifyWindowsVerboseGate(opts) {
  const {
    csvText, selfPid = process.pid, hostPid = 0, ownDaemonPid = 0, cdpStatus = 'unknown', hostPidStatus = 'unknown',
    lockfileReleased = false, lockfileStatus = 'unknown', lockfileReason = '', cdpPort = 0, cdpAlreadyRefused = false,
    queryCommandLines = null, defaultGeminiDir = path.join(os.homedir(), '.gemini'), defaultAppDataDir = '',
    convDir = '', killFn = process.kill, probeStorageBusyFn = null, storageProbeResult = undefined, deferStorageProbe = false,
    ignoreConvDirSelfMtime = false, ignoreFileNames = null, verifiedIsolatedAgyPids = null,
  } = opts;
  const text = String(csvText || '').trim();
  if (!text) return { running: true, blockers: [{ imageName: '<empty-tasklist>', pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
  let parsedRows = 0;
  const lsBlockers = [];
  const agyCandidates = [];
  const antigravityWindowed = [];
  const antigravityWindowless = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const fields = parseCsvFields(rawLine);
    if (fields.length < 2) continue;
    const imageName = fields[0];
    const pid = Number(fields[1]);
    if (!imageName || !Number.isInteger(pid)) continue;
    parsedRows += 1;
    if (Number.isInteger(selfPid) && selfPid > 0 && pid === selfPid && !WIN_LS_ONLY_PROCESS_RE.test(imageName)) continue;
    if (WIN_LS_ONLY_PROCESS_RE.test(imageName)) { lsBlockers.push({ imageName, pid }); continue; }
    if (WIN_AGY_ONLY_PROCESS_RE.test(imageName)) { agyCandidates.push({ imageName, pid }); continue; }
    if (WIN_ANTIGRAVITY_EXE_RE.test(imageName)) {
      const hasWindowCol = fields.length >= 9;
      const windowTitle = hasWindowCol ? String(fields[8] || '').trim() : '<missing-title-col>';
      if (hasWindowCol && isWindowlessTasklistTitle(windowTitle)) antigravityWindowless.push({ imageName, pid, windowTitle: windowTitle || 'N/A' });
      else antigravityWindowed.push({ imageName, pid, windowTitle });
    }
  }
  if (parsedRows === 0) return { running: true, blockers: [{ imageName: '<invalid-tasklist-csv>', pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
  const cdpConfirmedRefused = cdpStatus === 'refused' || Boolean(cdpAlreadyRefused);
  const signals = {
    lsCount: lsBlockers.length,
    hostPidStatus,
    hostPidDead: hostPidStatus === 'knownExited',
    cdpStatus: cdpAlreadyRefused && cdpStatus === 'unknown' ? 'assumedRefused' : cdpStatus,
    cdpUnreachable: cdpConfirmedRefused,
    lockfileStatus,
    lockfileReleased: Boolean(lockfileReleased),
    allWindowless: antigravityWindowed.length === 0,
  };
  const blockers = [...lsBlockers];
  if (hostPidStatus === 'alive' && hostPid > 0) blockers.push({ imageName: 'Antigravity.exe', pid: hostPid, reason: 'host-pid-alive' });
  if (cdpPort > 0 && !cdpConfirmedRefused) blockers.push({ imageName: 'cdp-port', pid: hostPid || 0, cdpPort, reason: `cdp-port-${cdpStatus}` });
  if (!lockfileReleased) blockers.push({ imageName: 'lockfile', pid: hostPid || 0, reason: lockfileReason || `lockfile-${lockfileStatus}` });
  for (const w of antigravityWindowed) {
    if (!blockers.some((b) => b.pid === w.pid && b.imageName === w.imageName)) blockers.push(w);
  }
  const ignoredAcp = [];
  if (agyCandidates.length > 0) {
    const cmdResolver = typeof queryCommandLines === 'function' ? queryCommandLines : null;
    if (!cmdResolver) {
      const preStorageClear = lsBlockers.length === 0 && antigravityWindowed.length === 0 &&
        (hostPidStatus === 'knownExited' || (hostPid <= 0 && antigravityWindowless.length === 0)) &&
        (cdpPort > 0 ? cdpConfirmedRefused : true) && lockfileReleased === true;
      const verifiedSet = verifiedIsolatedAgyPids instanceof Set
        ? new Set(Array.from(verifiedIsolatedAgyPids, (p) => Number(p)).filter((p) => Number.isInteger(p) && p > 0))
        : Array.isArray(verifiedIsolatedAgyPids)
          ? new Set(verifiedIsolatedAgyPids.map((p) => Number(p)).filter((p) => Number.isInteger(p) && p > 0))
          : verifiedIsolatedAgyPids != null ? new Set() : null;
      const unverifiedAgy = verifiedSet ? agyCandidates.filter((cand) => !verifiedSet.has(cand.pid)) : [];
      if (!preStorageClear) {
        blockers.push(...agyCandidates);
      } else if (unverifiedAgy.length > 0) {
        for (const cand of unverifiedAgy) blockers.push({ ...cand, reason: 'unverified-new-agy-mid-archive' });
      } else if (deferStorageProbe) {
        return { running: true, needsStorageProbe: true, blockers, ignoredAcp, ignoredSidecars: [], signals };
      } else {
        let probeRes = storageProbeResult;
        if (probeRes === undefined) {
          try {
            const probeOpts = { ignoreConvDirSelfMtime, ignoreFileNames };
            probeRes = typeof probeStorageBusyFn === 'function' ? probeStorageBusyFn(convDir, probeOpts) : probeWindowsStorageBusySync(convDir, { killFn, ...probeOpts });
          } catch { probeRes = { busy: true, reason: 'probe-exception' }; }
        }
        if (probeRes && probeRes.busy === false) {
          for (const cand of agyCandidates) ignoredAcp.push({ ...cand, isolatedNoStorageLock: true });
        } else {
          const reason = (probeRes && probeRes.reason) || 'storage-busy-or-unverified';
          for (const cand of agyCandidates) blockers.push({ ...cand, reason });
        }
      }
    } else {
      try {
        const cmdMap = cmdResolver(agyCandidates.map((c) => c.pid));
        for (const cand of agyCandidates) {
          const cmd = cmdMap instanceof Map ? cmdMap.get(cand.pid) : cmdMap?.[cand.pid];
          if (cmd && isIsolatedExternalAgyCommandLine(cmd, { platform: 'win32', defaultGeminiDir, defaultAppDataDir })) ignoredAcp.push({ ...cand, isolatedAcp: true });
          else blockers.push(cand);
        }
      } catch { blockers.push(...agyCandidates); }
    }
  }
  const strictSidecarVerified = signals.lsCount === 0 && hostPidStatus === 'knownExited' && cdpConfirmedRefused && signals.lockfileReleased && signals.allWindowless && blockers.length === 0;
  const zeroHostProcessesExit = antigravityWindowless.length === 0 && signals.lsCount === 0 && hostPidStatus !== 'alive' && signals.lockfileReleased && signals.allWindowless && blockers.length === 0;
  if (strictSidecarVerified || zeroHostProcessesExit) {
    const ignoredSidecars = antigravityWindowless.filter((x) => !ownDaemonPid || x.pid !== ownDaemonPid);
    const ownBlockers = antigravityWindowless.filter((x) => ownDaemonPid > 0 && x.pid === ownDaemonPid);
    if (ownBlockers.length === 0) return { running: false, blockers: [], ignoredAcp, ignoredSidecars, signals };
    blockers.push(...ownBlockers);
    return { running: true, blockers, ignoredAcp, ignoredSidecars, signals };
  }
  for (const wl of antigravityWindowless) blockers.push(wl);
  return { running: blockers.length > 0, blockers, ignoredAcp, ignoredSidecars: [], signals };
}

function prepareWinGateSignals({ selfPid, hostPid, lockfilePath, killFn, probeLockfileFn }) {
  const hostPidStatus = hostPid > 0 && hostPid !== selfPid ? (isPidAliveSync(hostPid, killFn) ? 'alive' : 'knownExited') : 'unknown';
  const lockRes = lockfilePath ? probeLockfileFn(lockfilePath) : { released: false, status: 'unknown' };
  const lockOk = Boolean(lockRes?.released) && (lockRes.status === 'absent' || lockRes.status === 'exclusive' || lockRes.exclusive === true || lockRes.existed === false);
  return { hostPidStatus, lockfileReleased: lockOk, lockfileStatus: lockRes?.status || (lockOk ? 'absent' : 'locked'), lockfileReason: lockRes?.reason || '' };
}

function runWinGateCheck({ csvText, selfPid, hostPid, ownDaemonPid, cdpPort = 0, cdpStatus = 'unknown', cdpAlreadyRefused = false, lockfilePath, killFn, probeLockfileFn, queryCommandLines, defaultGeminiDir, defaultAppDataDir, convDir = '', probeStorageBusyFn = null, ignoreConvDirSelfMtime = false, ignoreFileNames = null, verifiedIsolatedAgyPids = null }) {
  const sig = prepareWinGateSignals({ selfPid, hostPid, lockfilePath, killFn, probeLockfileFn });
  return classifyWindowsVerboseGate({
    csvText, selfPid, hostPid, ownDaemonPid, cdpPort, cdpStatus, cdpAlreadyRefused, ...sig,
    queryCommandLines, defaultGeminiDir, defaultAppDataDir, convDir, killFn, probeStorageBusyFn, ignoreConvDirSelfMtime, ignoreFileNames, verifiedIsolatedAgyPids,
  });
}

export function evaluateWindowsHostExitGateSync(opts = {}) {
  const { hostPid = 0, ownDaemonPid = 0, cdpAlreadyRefused = false, lockfilePath = resolveWindowsAntigravityLockfilePath(), selfPid = process.pid, exec = execFileSync, killFn = process.kill, tasklistCsv = null, probeLockfileFn = probeWindowsLockfileReleasedSync, queryCommandLines = null, defaultGeminiDir = path.join(os.homedir(), '.gemini'), defaultAppDataDir = '', convDir = '', probeStorageBusyFn = null, ignoreConvDirSelfMtime = false, ignoreFileNames = null, verifiedIsolatedAgyPids = null } = opts;
  try {
    const csvText = tasklistCsv !== null && tasklistCsv !== undefined ? decodeWindowsConsoleOutput(tasklistCsv) : queryWindowsGateCsvSync(exec, selfPid);
    return runWinGateCheck({ csvText, selfPid, hostPid, ownDaemonPid, cdpAlreadyRefused, lockfilePath, killFn, probeLockfileFn, queryCommandLines, defaultGeminiDir, defaultAppDataDir, convDir, probeStorageBusyFn, ignoreConvDirSelfMtime, ignoreFileNames, verifiedIsolatedAgyPids });
  } catch (err) {
    return { running: true, blockers: [{ imageName: `<probe-error:${formatProbeErrorCode(err)}>`, pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
  }
}

export async function evaluateWindowsHostExitGateAsync(opts = {}) {
  const { hostPid = 0, ownDaemonPid = 0, cdpPort = 0, lockfilePath = resolveWindowsAntigravityLockfilePath(), selfPid = process.pid, execAsync = defaultExecFileAsync, killFn = process.kill, tasklistCsv = null, probeCdpPortFn = null, probeLockfileFn = probeWindowsLockfileReleasedSync, queryCommandLines = null, defaultGeminiDir = path.join(os.homedir(), '.gemini'), defaultAppDataDir = '', convDir = '', probeStorageBusyFn = null, ignoreConvDirSelfMtime = false, ignoreFileNames = null, verifiedIsolatedAgyPids = null } = opts;
  try {
    const csvText = tasklistCsv !== null && tasklistCsv !== undefined ? decodeWindowsConsoleOutput(tasklistCsv) : await queryWindowsGateCsvAsync(execAsync, selfPid);
    const cdpRes = cdpPort > 0 ? await probeLoopbackPortStatusAsync(cdpPort, { connectFn: probeCdpPortFn }) : { unreachable: false, status: 'unknown' };
    const sig = prepareWinGateSignals({ selfPid, hostPid, lockfilePath, killFn, probeLockfileFn });
    const baseArgs = { csvText, selfPid, hostPid, ownDaemonPid, cdpPort, cdpStatus: cdpRes.status, ...sig, queryCommandLines, defaultGeminiDir, defaultAppDataDir, convDir, ignoreConvDirSelfMtime, ignoreFileNames, verifiedIsolatedAgyPids };
    const first = classifyWindowsVerboseGate({ ...baseArgs, deferStorageProbe: true });
    if (!first.needsStorageProbe) return first;
    let storageProbeResult;
    try {
      const probeOpts = { ignoreConvDirSelfMtime, ignoreFileNames };
      storageProbeResult = typeof probeStorageBusyFn === 'function' ? await probeStorageBusyFn(convDir, probeOpts) : await probeWindowsStorageBusyAsync(convDir, { killFn, ...probeOpts });
    } catch {
      storageProbeResult = { busy: true, reason: 'probe-exception' };
    }
    return classifyWindowsVerboseGate({ ...baseArgs, storageProbeResult });
  } catch (err) {
    return { running: true, blockers: [{ imageName: `<probe-error:${formatProbeErrorCode(err)}>`, pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
  }
}

export function evaluateWindowsFastLoopGuardSync(opts = {}) {
  const {
    convDir = '', lockfilePath = resolveWindowsAntigravityLockfilePath(),
    ignoreConvDirSelfMtime = true, ignoreFileNames = null, skipHubScan = false,
    settleBaseline = null, lsCheckState = null, lsCheckIntervalMs = 0, nowFn = Date.now,
    exec = execFileSync, killFn = process.kill, probeLockfileFn = probeWindowsLockfileReleasedSync,
    probeStorageBusyFn = null, tasklistCsv = null,
  } = opts;
  try {
    const lockRes = probeLockfileFn(lockfilePath);
    if (!lockRes?.released) {
      return { running: true, blockers: [{ imageName: 'lockfile', pid: 0, reason: lockRes?.status || 'locked' }], ignoredAcp: [], ignoredSidecars: [] };
    }
    if (convDir && String(convDir).trim()) {
      const probeOpts = { ignoreConvDirSelfMtime, ignoreFileNames, skipHubScan };
      const storageRes = typeof probeStorageBusyFn === 'function'
        ? probeStorageBusyFn(convDir, probeOpts)
        : settleBaseline
          ? probeStorageBaselineDriftSync(convDir, settleBaseline, { ignoreFileNames })
          : probeWindowsStorageBusySync(convDir, { killFn, ...probeOpts });
      if (storageRes?.busy) {
        return { running: true, blockers: [{ imageName: 'storage', pid: 0, reason: storageRes?.reason || 'storage-busy' }], ignoredAcp: [], ignoredSidecars: [] };
      }
    }
    if (lsCheckState && typeof lsCheckState === 'object' && lsCheckIntervalMs > 0 && (tasklistCsv === null || tasklistCsv === undefined)) {
      const now = nowFn();
      if (lsCheckState.lastCheckedAt && now >= lsCheckState.lastCheckedAt && now - lsCheckState.lastCheckedAt < lsCheckIntervalMs) {
        return { running: false, blockers: [], ignoredAcp: [], ignoredSidecars: [] };
      }
    }
    const rawCsv = tasklistCsv !== null && tasklistCsv !== undefined
      ? tasklistCsv
      : exec('tasklist.exe', ['/FI', 'IMAGENAME eq language_server*', '/NH', '/FO', 'CSV'], { encoding: 'buffer', windowsHide: true, timeout: 10000, maxBuffer: 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
    const csvText = decodeWindowsConsoleOutput(rawCsv).trim();
    for (const rawLine of csvText.split(/\r?\n/)) {
      if (WIN_TASKLIST_NO_MATCH_RE.test(rawLine.trim())) continue;
      const fields = parseCsvFields(rawLine);
      if (tasklistCsv == null && (!WIN_LS_ONLY_PROCESS_RE.test(fields[0]) || !/^[1-9]\d*$/.test(fields[1]))) {
        return { running: true, blockers: [{ imageName: '<invalid-tasklist-csv>', pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
      }
      if (fields.length >= 2 && WIN_LS_ONLY_PROCESS_RE.test(fields[0])) {
        return { running: true, blockers: [{ imageName: fields[0], pid: Number(fields[1]) || 0 }], ignoredAcp: [], ignoredSidecars: [] };
      }
    }
    // Cache only a completed, clear probe. Slow queries and blockers must not consume the next interval.
    if (lsCheckState && lsCheckIntervalMs > 0 && tasklistCsv == null) lsCheckState.lastCheckedAt = nowFn();
    return { running: false, blockers: [], ignoredAcp: [], ignoredSidecars: [] };
  } catch (err) {
    return { running: true, blockers: [{ imageName: `<probe-error:${formatProbeErrorCode(err)}>`, pid: 0 }], ignoredAcp: [], ignoredSidecars: [] };
  }
}

export function parseWindowsTasklistMemoryCsv(csvText, matcher = WIN_LS_ONLY_PROCESS_RE) {
  const text = decodeWindowsConsoleOutput(csvText).trim();
  if (!text) return { ok: false, totalMb: 0, processCount: 0, pids: [], processes: [] };
  let parsedRows = 0;
  let totalKb = 0;
  const pids = [];
  const processes = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const m = /^\s*"([^"]+)"\s*,\s*"(\d+)"\s*,\s*"[^"]*"\s*,\s*"[^"]*"\s*,\s*"([^"]+)"\s*$/.exec(line);
    if (!m) continue;
    parsedRows += 1;
    const imageName = m[1];
    const pid = Number(m[2]);
    if (!matcher.test(imageName)) continue;
    const kbDigits = m[3].replace(/[^\d]/g, '');
    const kb = kbDigits ? Number(kbDigits) : 0;
    if (Number.isFinite(kb) && kb > 0) totalKb += kb;
    if (Number.isInteger(pid) && pid > 0) pids.push(pid);
    processes.push({ pid, name: imageName, mb: Number((kb / 1024).toFixed(1)) });
  }
  if (parsedRows === 0) return { ok: false, totalMb: 0, processCount: 0, pids: [], processes: [] };
  return { ok: true, totalMb: Number((totalKb / 1024).toFixed(1)), processCount: processes.length, pids, processes };
}

export function parseWindowsAgyFamilyMemoryCsv(csvText) {
  return parseWindowsTasklistMemoryCsv(csvText, WIN_HOST_PROCESS_RE);
}

export function parsePosixPsRss(psText, { selfPid = process.pid, selfPpid = process.ppid, family = false } = {}) {
  const text = String(psText || '').trim();
  if (!text) return { ok: false, totalMb: 0, processCount: 0, pids: [], processes: [] };
  let parsedRows = 0;
  let totalKb = 0;
  const pids = [];
  const processes = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.+)$/.exec(rawLine);
    if (!m) continue;
    parsedRows += 1;
    const pid = Number(m[1]);
    const rssKb = Number(m[2]);
    const cmd = m[3].trim();
    if (pid === selfPid) continue;
    if (POSIX_SELF_SCRIPT_RE.test(cmd) && (pid === selfPpid || /^(?:["']?)(?:\S*\/)?(?:node|bash|sh|zsh|env)(?:["']?)(?:\s|$)/i.test(cmd))) continue;
    const matched = family ? POSIX_LS_RE.test(cmd) || POSIX_ANTIGRAVITY_APP_RE.test(cmd) || POSIX_HOST_ARGV0_RE.test(cmd) || POSIX_ELECTRON_APP_RE.test(cmd) : POSIX_LS_RE.test(cmd);
    if (!matched) continue;
    if (Number.isFinite(rssKb) && rssKb > 0) totalKb += rssKb;
    if (Number.isInteger(pid) && pid > 0) pids.push(pid);
    processes.push({ pid, name: POSIX_LS_RE.test(cmd) ? 'language_server' : 'antigravity', mb: Number((rssKb / 1024).toFixed(1)) });
  }
  if (parsedRows === 0) return { ok: false, totalMb: 0, processCount: 0, pids: [], processes: [] };
  return { ok: true, totalMb: Number((totalKb / 1024).toFixed(1)), processCount: processes.length, pids, processes };
}

function defaultExecFileAsync(file, args, options) {
  return new Promise((resolve, reject) => {
    execFile(file, args, options, (err, stdout) => {
      if (err) { reject(err); return; }
      resolve(Buffer.isBuffer(stdout) ? stdout : String(stdout || ''));
    });
  });
}

async function queryMemoryStatsInternal({ platform = process.platform, execAsync = defaultExecFileAsync, selfPid = process.pid, selfPpid = process.ppid, family = false, combined = false } = {}) {
  const empty = { ok: false, totalMb: 0, processCount: 0, pids: [], processes: [] };
  try {
    if (platform === 'win32') {
      const out = await execAsync('tasklist.exe', ['/NH', '/FO', 'CSV'], { encoding: 'buffer', windowsHide: true, timeout: 5000, maxBuffer: 8 * 1024 * 1024 });
      return combined ? { ls: parseWindowsTasklistMemoryCsv(out), agyFamily: parseWindowsAgyFamilyMemoryCsv(out) } : (family ? parseWindowsAgyFamilyMemoryCsv(out) : parseWindowsTasklistMemoryCsv(out));
    }
    const out = await execAsync('ps', ['-ww', '-eo', 'pid=,rss=,args='], { encoding: 'utf8', timeout: 5000, maxBuffer: 8 * 1024 * 1024 });
    return combined
      ? { ls: parsePosixPsRss(out, { selfPid, selfPpid, family: false }), agyFamily: parsePosixPsRss(out, { selfPid, selfPpid, family: true }) }
      : parsePosixPsRss(out, { selfPid, selfPpid, family });
  } catch {
    return combined ? { ls: empty, agyFamily: empty } : empty;
  }
}

export async function getLanguageServerMemoryStatsAsync(opts = {}) { return queryMemoryStatsInternal({ ...opts, family: false }); }
export async function getAgyFamilyMemoryStatsAsync(opts = {}) { return queryMemoryStatsInternal({ ...opts, family: true }); }
export async function getCombinedMemoryStatsAsync(opts = {}) { return queryMemoryStatsInternal({ ...opts, combined: true }); }
