// 离线归档宿主机控制模块：GoMemLimit 探测、runInBackground 挂起恢复、CDP 优雅关闭、重启及独立任务派生
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import runInBgRecovery from '../../src/platform/run-in-bg-recovery.cjs';
import _fa from '../../src/utils/fs-atomic.cjs';
import _sl from '../../src/utils/service-locale.cjs';
import _sm from '../../src/utils/service-messages-storage.cjs';
import {
  getDefaultConversationsDir,
  getDefaultArchiveDir,
  writeActiveArchiveTask,
} from './archive-lock-guard.mjs';

const {
  assertPathChainNoSymlinks,
  ensureSafeDir,
  atomicWriteTextExclusiveSync,
  atomicWriteJsonSync,
  assertSafeHelperPath,
} = _fa;
const { resolveServiceLocale } = _sl;
const { getStorageMessage: sMsg } = _sm;

const DEFAULT_SUBAGENT_MAX_AGE_HOURS = 2;
const DEFAULT_ARCHIVE_SCRIPT_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'conversation-archive.mjs'
);
const WIN_ENV_REG_KEY = 'HKCU\\Environment';
const APP_STORAGE_MAX_BYTES = 8 * 1024 * 1024;
const ALLOWED_GOMEMLIMIT_RE = /^(?:1536MiB|2GiB|2500MiB|3GiB|4GiB)$/;
const LINUX_ENVD_GOMEMLIMIT_LINE_RE = /^GOMEMLIMIT=([0-9]+(B|KiB|MiB|GiB|TiB))$/;

function normalizeMacAppBundlePath(rawPath) {
  const s = String(rawPath || '').trim();
  if (!s) return '/Applications/Antigravity.app';
  const m = /^(.+?\.app)(?:\/.*)?$/i.exec(s);
  if (m && m[1]) return m[1];
  return '/Applications/Antigravity.app';
}

function parseWindowsRegQueryValue(output, valueName = 'GOMEMLIMIT') {
  const escaped = String(valueName || 'GOMEMLIMIT').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^\\s*${escaped}\\s+REG_(?:EXPAND_)?SZ\\s+(.+?)\\s*$`, 'im');
  for (const rawLine of String(output || '').split(/\r?\n/)) {
    const m = re.exec(rawLine);
    if (m && m[1]) return m[1].trim();
  }
  return '';
}

function isWindowsRegNotFoundError(err) {
  const msg = String(err?.stderr || err?.message || err || '');
  if (/access is denied|拒绝访问|permission denied|ENOENT|EACCES|EPERM/i.test(msg)) {
    return false;
  }
  if (/unable to find|cannot find|not found|找不到|見つかりません|찾을 수 없|no se encontr|introuvable|nicht gefunden/i.test(msg)) {
    return true;
  }
  return Number(err?.status) === 1 || Number(err?.code) === 1;
}

export function readWindowsUserGoMemLimitSync(opts = {}) {
  const execSyncFn = typeof opts.execFileSyncFn === 'function' ? opts.execFileSyncFn : execFileSync;
  try {
    const out = execSyncFn(
      'reg.exe',
      ['query', WIN_ENV_REG_KEY, '/v', 'GOMEMLIMIT'],
      { encoding: 'utf8', windowsHide: true, timeout: 4000, stdio: ['ignore', 'pipe', 'pipe'] }
    );
    const value = parseWindowsRegQueryValue(out, 'GOMEMLIMIT');
    return { found: Boolean(value), notFound: !value, value };
  } catch (err) {
    if (isWindowsRegNotFoundError(err)) {
      return { found: false, notFound: true, value: '' };
    }
    return { found: false, notFound: false, value: '' };
  }
}

export function getDefaultWindowsAppStoragePath({ env = process.env, homeDir = os.homedir() } = {}) {
  const appData =
    typeof env?.APPDATA === 'string' && env.APPDATA.trim()
      ? env.APPDATA.trim()
      : path.join(homeDir, 'AppData', 'Roaming');
  return path.join(appData, 'Antigravity', 'app_storage.json');
}

// Windows 托盘防卡死守卫：临时挂起 runInBackground 并落盘崩溃恢复标记，退出后重试无损恢复。
export function suspendWindowsRunInBackgroundForQuit(appStoragePath, opts = {}) {
  const platform = opts.platform || process.platform;
  const resolved = appStoragePath ? path.resolve(String(appStoragePath)) : '';
  const noop = {
    suspended: false,
    filePath: resolved,
    originalValue: undefined,
    reason: 'skipped',
    restore: async () => false,
  };
  if (platform !== 'win32' || !resolved) return noop;

  const assertChainFn =
    typeof opts.assertPathChainFn === 'function' ? opts.assertPathChainFn : assertPathChainNoSymlinks;
  const writeFn = typeof opts.writeAtomicFn === 'function' ? opts.writeAtomicFn : atomicWriteTextExclusiveSync;
  const readFn = typeof opts.readFileSyncFn === 'function' ? opts.readFileSyncFn : fs.readFileSync;
  let originalValue;
  let markerPath = '';
  try {
    const st = assertChainFn(resolved, 'Antigravity app_storage.json');
    if (!st || !st.isFile() || st.size > APP_STORAGE_MAX_BYTES) return { ...noop, reason: 'missing-or-invalid' };
    const parsed = JSON.parse(readFn(resolved, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { ...noop, reason: 'invalid-json' };
    originalValue = parsed.runInBackground;
    if (originalValue !== 'true' && originalValue !== true) return { ...noop, reason: 'not-enabled', originalValue };
    markerPath = runInBgRecovery.writePendingRunInBgRestoreMarker(resolved, originalValue, opts);
    writeFn(resolved, JSON.stringify({ ...parsed, runInBackground: typeof originalValue === 'boolean' ? false : 'false' }, null, 2) + '\n', 0o600);
  } catch (err) {
    if (markerPath) runInBgRecovery.clearPendingRunInBgRestoreMarker(markerPath);
    return { ...noop, reason: 'error', error: String(err?.message || err) };
  }

  let restored = false;
  const restore = async ({ retries = 3, retryDelayMs = 50, sleepFn } = {}) => {
    if (restored) return true;
    const maxAttempts = Math.max(1, Math.min(10, Number(retries) || 3));
    const delayMs = Math.max(0, Math.min(2000, Number(retryDelayMs ?? 50)));
    const wait = typeof sleepFn === 'function' ? sleepFn : typeof opts.sleepFn === 'function' ? opts.sleepFn : (ms) => new Promise((r) => setTimeout(r, ms));
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const st = assertChainFn(resolved, 'Antigravity app_storage.json');
        if (!st || !st.isFile() || st.size > APP_STORAGE_MAX_BYTES) throw new Error('Antigravity app_storage.json missing or unsafe during restore');
        const latest = JSON.parse(readFn(resolved, 'utf8'));
        if (!latest || typeof latest !== 'object' || Array.isArray(latest)) throw new Error('Antigravity app_storage.json contains non-object JSON during restore');
        latest.runInBackground = originalValue;
        writeFn(resolved, JSON.stringify(latest, null, 2) + '\n', 0o600);
        if (markerPath) runInBgRecovery.clearPendingRunInBgRestoreMarker(markerPath);
        restored = true;
        return true;
      } catch (err) {
        if (/symbolic link/i.test(String(err?.message || ''))) return false;
        if (attempt < maxAttempts && delayMs > 0) await wait(delayMs);
      }
    }
    return false;
  };
  return { suspended: true, filePath: resolved, originalValue, markerPath, reason: 'suspended', restore };
}

export function readLinuxEnvDGoMemLimit(opts = {}) {
  const env = opts.env || process.env;
  const homeDir = opts.homeDir ? path.resolve(opts.homeDir) : os.homedir();
  const hasCustomHome = Boolean(opts.homeDir && path.resolve(opts.homeDir) !== path.resolve(os.homedir()));
  const xdgConfig =
    !hasCustomHome && env && typeof env.XDG_CONFIG_HOME === 'string' && env.XDG_CONFIG_HOME.trim()
      ? path.resolve(env.XDG_CONFIG_HOME.trim())
      : path.join(homeDir, '.config');
  const confPath = opts.envFile
    ? path.resolve(opts.envFile)
    : path.join(xdgConfig, 'environment.d', '90-obsidian-prism-gomemlimit.conf');
  try {
    const dirStat = fs.lstatSync(path.dirname(confPath));
    if (dirStat.isSymbolicLink() || !dirStat.isDirectory()) return '';
    const fileStat = fs.lstatSync(confPath);
    if (fileStat.isSymbolicLink() || !fileStat.isFile()) return '';
    const lines = fs.readFileSync(confPath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const m = LINUX_ENVD_GOMEMLIMIT_LINE_RE.exec(line);
      if (m && m[1]) return m[1];
    }
    return '';
  } catch {
    return '';
  }
}

export function resolveLinuxHostExecutable(exePath, opts = {}) {
  const existsFn = typeof opts.existsSync === 'function' ? opts.existsSync : fs.existsSync;
  const homeDir = opts.homeDir ? path.resolve(opts.homeDir) : os.homedir();
  const explicit = String(exePath || '').trim();
  if (explicit) {
    if (!explicit.includes('/') && !explicit.includes('\\')) {
      return explicit;
    }
    try {
      if (existsFn(explicit)) return explicit;
    } catch {}
  }
  const candidates = Array.isArray(opts.candidatePaths) && opts.candidatePaths.length > 0
    ? opts.candidatePaths
    : [
        '/usr/share/antigravity/antigravity',
        '/opt/Antigravity/antigravity',
        '/usr/bin/antigravity',
        path.join(homeDir, '.local', 'bin', 'antigravity'),
      ];
  for (const cand of candidates) {
    if (!cand) continue;
    try {
      if (existsFn(cand)) return cand;
    } catch {}
  }
  return 'antigravity';
}

export function normalizeLoopbackCdpPort(rawPort) {
  const n = Number(rawPort);
  return Number.isInteger(n) && n >= 1 && n <= 65535 ? n : 0;
}

export function normalizeExpectedBrowserWsPath(rawPath) {
  const s = String(rawPath || '').trim();
  if (!s || /[\r\n\s]/.test(s) || !s.startsWith('/devtools/browser/')) return '';
  return s;
}

function isAntigravityCdpTarget(target) {
  if (!target || !target.webSocketDebuggerUrl) return false;
  const url = String(target.url || '').trim();
  const title = String(target.title || '').trim();
  if (!url) return false;
  const lowUrl = url.toLowerCase();
  if (
    (target.type === 'iframe' || target.type === 'page') &&
    /^plugin:\/\/swarm--swarm_board-\d+(?:\/|$)/i.test(lowUrl)
  ) {
    return true;
  }
  if (target.type !== 'page') return false;
  if (/^(?:devtools:\/\/|(?:data|about|chrome(?:-extension)?|edge|blob|plugin|agy-(?:mcp-app|browser-stream|favicon)):)/.test(lowUrl)) {
    return false;
  }
  if (/\bvisual studio code\b/i.test(title) && !/\bantigravity\b/i.test(title)) {
    return false;
  }
  if (lowUrl.startsWith('vscode-file://') || lowUrl.startsWith('app://')) {
    return true;
  }
  if (lowUrl.startsWith('file://')) {
    return /workbench|antigravity/i.test(lowUrl) || /\bantigravity\b/i.test(title);
  }
  const m = /^(https?):\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?(\/[^?#]*)?(?:[?#]|$)/i.exec(url);
  if (!m) return false;
  const pathname = (m[3] || '/').toLowerCase();
  if (/^\/(?:viewer(?:\/|$)|sandbox(?:\/|$)|stream(?:\/|$)|api(?:\/|$))/.test(pathname)) {
    return false;
  }
  return /\bantigravity\b/i.test(title);
}

// 通过本机回环 CDP 浏览器端点校验身份并发送标准 Browser.close 请求宿主优雅退出
export async function requestCdpBrowserClose(cdpPort, opts = {}) {
  const port = normalizeLoopbackCdpPort(cdpPort);
  if (!port) return false;
  const fetchImpl = typeof opts.fetchImpl === 'function' ? opts.fetchImpl : globalThis.fetch;
  const WsCtor = typeof opts.WebSocketCtor === 'function' ? opts.WebSocketCtor : globalThis.WebSocket;
  if (typeof fetchImpl !== 'function' || typeof WsCtor !== 'function') return false;
  const timeoutMs = Math.max(200, Math.min(8000, Number(opts.timeoutMs) || 2500));
  const expectedPath = normalizeExpectedBrowserWsPath(opts.expectedBrowserWsPath);

  const fetchJsonLoopback = async (endpointPath) => {
    const controller = new AbortController();
    const fetchTimer = setTimeout(() => controller.abort(), Math.min(1500, timeoutMs));
    try {
      const res = await fetchImpl(`http://127.0.0.1:${port}${endpointPath}`, { signal: controller.signal });
      if (!res || !res.ok) return null;
      return await res.json();
    } catch {
      return null;
    } finally {
      clearTimeout(fetchTimer);
    }
  };

  const info = await fetchJsonLoopback('/json/version');
  if (!info || typeof info !== 'object') return false;
  const browserSig = `${String(info.Browser || '')} ${String(info['User-Agent'] || '')}`;
  if (/\bEdg\//i.test(browserSig) && !/\bAntigravity\b/i.test(browserSig)) {
    return false;
  }
  const wsUrl = typeof info.webSocketDebuggerUrl === 'string' ? info.webSocketDebuggerUrl.trim() : '';

  let parsed;
  try {
    parsed = new URL(wsUrl);
  } catch {
    return false;
  }
  const hostOk = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '[::1]';
  const portNum = parsed.port ? Number(parsed.port) : 80;
  if (parsed.protocol !== 'ws:' || !hostOk || portNum !== port || !parsed.pathname.startsWith('/devtools/browser/')) {
    return false;
  }
  if (expectedPath && parsed.pathname !== expectedPath) {
    return false;
  }

  // 二次校验 /json/list 确认目标端口属于 Antigravity，防止复用端口误关 Chrome/Edge/VS Code/其他 Electron
  const targets = await fetchJsonLoopback('/json/list');
  if (!Array.isArray(targets) || !targets.some(isAntigravityCdpTarget)) {
    return false;
  }

  return new Promise((resolve) => {
    let settled = false;
    let sent = false;
    let ws = null;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        if (ws && typeof ws.close === 'function') ws.close();
      } catch {}
      resolve(Boolean(ok));
    };
    // 超时未收到 {id:1} ACK 且未正常关闭时一律 fail-closed 返回 false
    const timer = setTimeout(() => finish(false), timeoutMs);
    try {
      ws = new WsCtor(parsed.href);
    } catch {
      finish(false);
      return;
    }
    const onOpen = () => {
      try {
        ws.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
        sent = true;
      } catch {
        finish(false);
      }
    };
    const onMessage = (evt) => {
      try {
        const raw = typeof evt === 'string' ? evt : evt?.data;
        const msg = JSON.parse(String(raw || ''));
        if (msg && msg.id === 1) {
          finish(!msg.error);
        }
      } catch {}
    };
    const onClose = () => finish(sent);
    const onError = () => finish(sent);
    if (typeof ws.addEventListener === 'function') {
      ws.addEventListener('open', onOpen, { once: true });
      ws.addEventListener('message', onMessage);
      ws.addEventListener('close', onClose, { once: true });
      ws.addEventListener('error', onError, { once: true });
    } else if (typeof ws.on === 'function') {
      ws.once('open', onOpen);
      ws.on('message', onMessage);
      ws.once('close', onClose);
      ws.once('error', onError);
    } else {
      finish(false);
    }
  });
}

export async function requestGracefulHostQuit(hostPid, exePath, platform = process.platform, opts = {}) {
  const detailed = Boolean(opts?.detailed);
  const makeResult = (ok, method, code = '', message = '') =>
    detailed
      ? { ok: Boolean(ok), method, manualQuitRequired: code === 'MANUAL_QUIT_REQUIRED', code, message }
      : Boolean(ok);
  const cdpPort = normalizeLoopbackCdpPort(opts?.cdpPort);
  const cdpCloseFn = typeof opts?.requestCdpClose === 'function' ? opts.requestCdpClose : requestCdpBrowserClose;
  if (cdpPort > 0) {
    try {
      const closedViaCdp = await cdpCloseFn(cdpPort, opts);
      if (closedViaCdp) return makeResult(true, 'cdp');
    } catch {}
  }
  const execSyncFn = typeof opts?.execFileSyncFn === 'function' ? opts.execFileSyncFn : execFileSync;
  const killFn = typeof opts?.killFn === 'function' ? opts.killFn : process.kill;
  const msgLang = resolveServiceLocale(opts?.lang || opts?.locale, 'en');
  try {
    if (platform === 'win32') return makeResult(false, 'manual-required', 'MANUAL_QUIT_REQUIRED', sMsg('manualQuitCdp', msgLang));
    if (platform === 'darwin') {
      const appPath = normalizeMacAppBundlePath(exePath);
      try {
        execSyncFn('osascript', ['-e', 'on run argv', '-e', 'tell application (item 1 of argv) to quit', '-e', 'end run', appPath], { timeout: 5000, stdio: 'ignore' });
        return makeResult(true, 'osascript');
      } catch {}
    }
    if (Number.isInteger(hostPid) && hostPid > 0) {
      try { killFn(hostPid, 'SIGTERM'); return makeResult(true, 'sigterm'); } catch {}
    }
    return makeResult(false, 'manual-required', 'MANUAL_QUIT_REQUIRED', sMsg('manualQuitShort', msgLang));
  } catch {
    return makeResult(false, 'manual-required', 'MANUAL_QUIT_REQUIRED', sMsg('manualQuitShort', msgLang));
  }
}

function spawnDetachedQuiet(spawnFn, cmd, args, opts) {
  try {
    const child = spawnFn(cmd, args, { detached: true, stdio: 'ignore', ...opts });
    if (child && typeof child.on === 'function') child.on('error', () => {});
    if (child && typeof child.unref === 'function') child.unref();
    return Boolean(child && child.pid);
  } catch { return false; }
}

export function launchHostWithCdpFlag(exePath, platform = process.platform, opts = {}) {
  const baseEnv = opts && opts.env ? opts.env : process.env;
  const spawnFn = opts && typeof opts.spawnFn === 'function' ? opts.spawnFn : spawn;
  const existsFn = opts && typeof opts.existsSync === 'function' ? opts.existsSync : fs.existsSync;
  const execSyncFn = opts && typeof opts.execFileSyncFn === 'function' ? opts.execFileSyncFn : execFileSync;
  const cleanEnv = { ...baseEnv };
  delete cleanEnv.ELECTRON_RUN_AS_NODE;
  if (platform === 'win32') {
    const regResult = readWindowsUserGoMemLimitSync({ execFileSyncFn: execSyncFn });
    if (regResult.found) {
      if (ALLOWED_GOMEMLIMIT_RE.test(regResult.value)) cleanEnv.GOMEMLIMIT = regResult.value;
      else if (!regResult.value) delete cleanEnv.GOMEMLIMIT;
    } else if (regResult.notFound) {
      delete cleanEnv.GOMEMLIMIT;
    }
    const resolvedExe = String(exePath || '').trim() ||
      path.join(baseEnv.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Programs', 'antigravity', 'Antigravity.exe');
    if (!existsFn(resolvedExe)) return false;
    return spawnDetachedQuiet(spawnFn, resolvedExe, ['--remote-debugging-port=0'], { cwd: path.dirname(resolvedExe), windowsHide: false, env: cleanEnv });
  }
  if (platform === 'darwin') {
    return spawnDetachedQuiet(spawnFn, '/usr/bin/open', ['-na', normalizeMacAppBundlePath(exePath), '--args', '--remote-debugging-port=0'], { env: cleanEnv });
  }
  const freshLinuxGoMem = readLinuxEnvDGoMemLimit({ env: baseEnv, homeDir: opts.homeDir, envFile: opts.envFile });
  if (freshLinuxGoMem) cleanEnv.GOMEMLIMIT = freshLinuxGoMem;
  const resolvedExe = resolveLinuxHostExecutable(exePath, opts);
  const spawnOpts = { env: cleanEnv };
  if (resolvedExe.includes('/') && path.isAbsolute(resolvedExe)) {
    const parentDir = path.dirname(resolvedExe);
    try { if (existsFn(parentDir)) spawnOpts.cwd = parentDir; } catch {}
  }
  return spawnDetachedQuiet(spawnFn, resolvedExe, ['--remote-debugging-port=0'], spawnOpts);
}

function isElectronHostBinaryPath(rawPath) {
  const s = String(rawPath || '').trim();
  if (!s) return false;
  const base = path.basename(s);
  if (/^(?:antigravity|agy)(?:\.exe)?$/i.test(base)) return true;
  if (/Antigravity(?:\s+Helper(?:\s+\([^)]+\))?)?\.app[\\/]Contents[\\/]MacOS[\\/]/i.test(s)) return true;
  return false;
}

// 解析离线归档 Node 运行时：优先独立 node，无全局 node 时回退宿主二进制 + ELECTRON_RUN_AS_NODE=1
export function resolveArchiveNodeRuntime(
  nodeExec = process.execPath,
  { platform = process.platform, whichSync = null, existsSync = fs.existsSync } = {}
) {
  const raw = String(nodeExec || '').trim();
  if (!raw) throw new Error('Unable to resolve Node runtime path');
  if (!isElectronHostBinaryPath(raw)) {
    return { execPath: assertSafeHelperPath(path.resolve(raw), 'nodeExecPath'), useElectronAsNode: false };
  }

  const candidates = [];
  const runWhich = (bin, args) => {
    try {
      const out =
        typeof whichSync === 'function'
          ? whichSync(bin, args)
          : execFileSync(bin, args, {
              encoding: 'utf8',
              windowsHide: true,
              timeout: 3000,
              stdio: ['ignore', 'pipe', 'ignore'],
            });
      for (const line of String(out || '').split(/\r?\n/)) {
        const trimmed = line.trim();
        if (trimmed) candidates.push(trimmed);
      }
    } catch {}
  };
  if (platform === 'win32') {
    runWhich('where.exe', ['node.exe']);
  } else {
    runWhich('which', ['node']);
    candidates.push('/opt/homebrew/bin/node', '/usr/local/bin/node', '/usr/bin/node');
  }

  for (const cand of candidates) {
    try {
      if (isElectronHostBinaryPath(cand)) continue;
      if (!existsSync(cand)) continue;
      const safeCand = assertSafeHelperPath(path.resolve(cand), 'nodeExecPath');
      return { execPath: safeCand, useElectronAsNode: false };
    } catch {}
  }

  const safeElectron = assertSafeHelperPath(path.resolve(raw), 'nodeExecPath');
  if (existsSync(safeElectron)) {
    return { execPath: safeElectron, useElectronAsNode: true };
  }
  throw new Error('No usable Node.js or Electron runtime found for detached archive task');
}

export function buildSafeArchiveTaskPayload(task = {}, safeArchiveDir = getDefaultArchiveDir()) {
  const ownDaemonPid = Number(task.ownDaemonPid);
  return {
    schema: 1,
    id: String(task.id || `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`),
    action: String(task.action || 'archive-and-restart'),
    convDir: path.resolve(task.convDir || getDefaultConversationsDir()),
    archiveDir: safeArchiveDir,
    hostPid: Number(task.hostPid) || 0,
    ownDaemonPid: Number.isInteger(ownDaemonPid) && ownDaemonPid > 0 ? ownDaemonPid : 0,
    cdpPort: normalizeLoopbackCdpPort(task.cdpPort),
    cdpBrowserWsPath: normalizeExpectedBrowserWsPath(task.cdpBrowserWsPath),
    exePath: String(task.exePath || '').trim(),
    gracefulQuit: Boolean(task.gracefulQuit),
    relaunch: Boolean(task.relaunch),
    includeBrain: task.includeBrain !== false,
    mode: task.mode === 'subagents+old-main' ? 'subagents+old-main' : 'subagents',
    subagentMaxAgeHours: Number.isFinite(Number(task.subagentMaxAgeHours))
      ? Number(task.subagentMaxAgeHours)
      : DEFAULT_SUBAGENT_MAX_AGE_HOURS,
    batchName: String(task.batchName || 'latest'),
    settleMs: Number.isFinite(Number(task.settleMs)) ? Number(task.settleMs) : 4000,
    waitExitTimeoutMs: Number.isFinite(Number(task.waitExitTimeoutMs)) ? Number(task.waitExitTimeoutMs) : 45000,
    ...(typeof task.pluginDir === 'string' && task.pluginDir.trim() ? { pluginDir: path.resolve(task.pluginDir.trim()) } : {}),
    ...(typeof task.appStoragePath === 'string' && task.appStoragePath.trim() ? { appStoragePath: path.resolve(task.appStoragePath.trim()) } : {}),
    requestedAt: typeof task.requestedAt === 'string' && task.requestedAt.trim() ? task.requestedAt.trim() : new Date().toISOString(),
  };
}

/**
 * 派生物理脱离当前进程树的独立离线任务进程（纯 Node 原生 detached spawn + unref）。
 */
export function spawnDetachedArchiveTask(task = {}, opts = {}) {
  const targetPlatform = opts.platform || process.platform;
  const safeDirFn = typeof opts.ensureSafeDirFn === 'function' ? opts.ensureSafeDirFn : ensureSafeDir;
  const writeJsonFn = typeof opts.atomicWriteJsonFn === 'function' ? opts.atomicWriteJsonFn : atomicWriteJsonSync;
  const writeActiveFn = typeof opts.writeActiveArchiveTaskFn === 'function' ? opts.writeActiveArchiveTaskFn : writeActiveArchiveTask;
  const archiveDir = safeDirFn(task.archiveDir || getDefaultArchiveDir());
  const scriptPath = assertSafeHelperPath(path.resolve(opts.scriptPath || DEFAULT_ARCHIVE_SCRIPT_PATH), 'scriptPath');
  const runtime = resolveArchiveNodeRuntime(opts.nodeExecPath || process.execPath, {
    platform: targetPlatform, whichSync: opts.whichSync, existsSync: opts.existsSync,
  });
  const safeNodeExec = runtime.execPath;
  const useElectronAsNode = runtime.useElectronAsNode;
  const taskFile = path.join(archiveDir, `.archive-task-${crypto.randomBytes(6).toString('hex')}.json`);
  const safePayload = buildSafeArchiveTaskPayload(task, archiveDir);
  writeJsonFn(taskFile, safePayload);

  if (typeof opts.spawnHook === 'function') {
    const hookRes = opts.spawnHook({ nodeExec: safeNodeExec, useElectronAsNode, scriptPath, taskFile, payload: safePayload });
    if (hookRes?.spawned && Number.isInteger(hookRes.pid) && hookRes.pid > 0) writeActiveFn(archiveDir, { action: safePayload.action, pid: hookRes.pid });
    return hookRes;
  }

  const baseEnv = opts.env && typeof opts.env === 'object' ? opts.env : process.env;
  const cleanEnv = { ...baseEnv };
  if (useElectronAsNode) cleanEnv.ELECTRON_RUN_AS_NODE = '1';
  else delete cleanEnv.ELECTRON_RUN_AS_NODE;
  const cleanupTaskFile = () => { try { fs.unlinkSync(taskFile); } catch {} };
  const spawnFn = typeof opts.spawnFn === 'function' ? opts.spawnFn : spawn;
  const safeTaskFile = targetPlatform === 'win32' ? assertSafeHelperPath(taskFile, 'taskFile') : taskFile;
  const spawnOpts = { detached: true, stdio: 'ignore', cwd: os.tmpdir(), env: cleanEnv, ...(targetPlatform === 'win32' ? { windowsHide: true } : {}) };
  try {
    const child = spawnFn(safeNodeExec, [scriptPath, `--run-task=${safeTaskFile}`], spawnOpts);
    if (child && typeof child.on === 'function') child.on('error', () => {});
    if (!child || !child.pid) {
      cleanupTaskFile();
      return { spawned: false, code: 'SPAWN_FAILED', error: 'Failed to launch detached archive worker', taskFile: '' };
    }
    if (typeof child.unref === 'function') child.unref();
    writeActiveFn(archiveDir, { action: safePayload.action, pid: child.pid });
    return { spawned: true, pid: child.pid, method: 'detached-spawn', useElectronAsNode, taskFile };
  } catch (err) {
    cleanupTaskFile();
    return { spawned: false, code: 'SPAWN_FAILED', error: String(err?.message || err), taskFile: '' };
  }
}
