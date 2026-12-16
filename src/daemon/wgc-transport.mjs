import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_WE_WINDOW_TITLE,
  assertSafeWeArgs,
  buildApplyPropertiesArgs,
  buildCloseWallpaperArgs,
  buildOpenWallpaperArgs,
  execWeCommand,
  sanitizeWindowTitle,
} from './wallpaper-we-bridge.mjs';
import { getDefaultDlcBaseDir, verifyDlcPackage } from './dlc-manager-service.mjs';
import { WGC_BRIDGE_REL } from '../config/dlc-trust-roots.cjs';
import { DLC_PARADIGM_REGISTRY, verifyManifestEd25519Signature } from '../dlc/dlc-paradigm.mjs';
import { assertNoSymlink } from '../security/net-guard.mjs';
import { buildWindowMutedProps, clampInt } from './wgc-scene-sizing.mjs';
import { connectLoopbackWebSocket, sendWsMessage } from './wallpaper-wgc-ws.mjs';

const isPlainObject = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));

export function resolveWgcDlcDir({ rootDir, baseDir, sidecarDataDir, dlcDir, homeDir } = {}) {
  if (typeof dlcDir === 'string' && dlcDir.trim()) return path.resolve(dlcDir.trim());
  return path.join(
    typeof sidecarDataDir === 'string' && sidecarDataDir.trim()
      ? path.resolve(sidecarDataDir.trim())
      : (typeof baseDir === 'string' && baseDir.trim()
        ? path.resolve(baseDir.trim())
        : (typeof rootDir === 'string' && rootDir.trim() ? path.resolve(rootDir.trim()) : getDefaultDlcBaseDir(homeDir || os.homedir()))),
    'dlc'
  );
}

function readInstalledEngineManifest(dlcDir) {
  try {
    const manifestPath = path.join(dlcDir, 'wallpaper-scene-engine', 'dlc.manifest.json');
    assertNoSymlink(path.join(dlcDir, 'wallpaper-scene-engine'), { expectDir: true });
    assertNoSymlink(manifestPath);
    if (!fs.existsSync(manifestPath)) return null;
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    return isPlainObject(raw) ? raw : null;
  } catch {
    return null;
  }
}

function isSemverAtLeast(version, minMajor = 1, minMinor = 1, minPatch = 0) {
  const m = /^\s*v?(\d+)\.(\d+)\.(\d+)/.exec(String(version || ''));
  if (!m) return false;
  const maj = Number(m[1]), min = Number(m[2]), pat = Number(m[3]);
  if (maj !== minMajor) return maj > minMajor;
  if (min !== minMinor) return min > minMinor;
  return pat >= minPatch;
}

export function supportsControlTokenProtocol(manifest, opts = {}) {
  if (opts.supportsControlToken !== undefined) return Boolean(opts.supportsControlToken);
  if (!manifest || typeof manifest !== 'object') return false;
  if (manifest.capabilities?.controlToken === true) return true;
  if (Number(manifest.protocolVersion) >= 2) return true;
  return isSemverAtLeast(manifest.version, 1, 1, 0);
}

export function resolveWgcBridgeExePath(opts = {}) {
  if (typeof opts.wgcBridgeExe === 'string' && opts.wgcBridgeExe.trim()) return path.resolve(opts.wgcBridgeExe.trim());
  return path.join(resolveWgcDlcDir(opts), 'wallpaper-scene-engine', 'bin', 'obsidian-prism-wgc-bridge.exe');
}

export function verifyTrustedBridgeExeTransport(wgcExe, { shouldVerifyBinary, resolvedDlcDir, opts = {} }) {
  if (!shouldVerifyBinary) {
    return { ok: true, supportsControlToken: supportsControlTokenProtocol(readInstalledEngineManifest(resolvedDlcDir), opts) };
  }
  try {
    const pkgRes = verifyDlcPackage('wallpaper-scene-engine', {
      dlcDir: resolvedDlcDir,
      pluginDir: opts.pluginDir,
      legacyDlcDir: opts.legacyDlcDir,
      trustedEngineReleases: opts.trustedEngineReleases,
      trustedEd25519Pubkeys: opts.trustedEd25519Pubkeys,
      platform: opts.platform,
      arch: opts.arch,
    });
    if (!pkgRes?.ok) return { ok: false, supportsControlToken: false };
    assertNoSymlink(wgcExe);
    const packDir = path.join(resolvedDlcDir, 'wallpaper-scene-engine');
    assertNoSymlink(packDir, { expectDir: true });
    const normCmp = (p) => (process.platform === 'win32' ? path.resolve(p).toLowerCase() : path.resolve(p));
    const exeCmp = normCmp(fs.realpathSync(wgcExe));
    const packCmp = normCmp(fs.realpathSync(packDir));
    const packPrefix = packCmp.endsWith(path.sep) ? packCmp : `${packCmp}${path.sep}`;
    if (exeCmp === packCmp || !exeCmp.startsWith(packPrefix)) return { ok: false, supportsControlToken: false };
    const exeHash = crypto.createHash('sha256').update(fs.readFileSync(fs.realpathSync(wgcExe))).digest('hex').toLowerCase();
    const trustedList = opts.trustedEngineReleases?.['wallpaper-scene-engine']?.files?.[WGC_BRIDGE_REL]
      || DLC_PARADIGM_REGISTRY['engine-dlc']?.officialTrustedBinaries?.['wallpaper-scene-engine']?.files?.[WGC_BRIDGE_REL];
    const hashMatched = Array.isArray(trustedList) && trustedList.some((h) => String(h || '').toLowerCase() === exeHash);
    const sigMatched = !opts.trustedEngineReleases
      && String(pkgRes.manifest?.integrity?.files?.[WGC_BRIDGE_REL] || '').toLowerCase() === exeHash
      && verifyManifestEd25519Signature(pkgRes.manifest, opts.trustedEd25519Pubkeys);
    const ok = hashMatched || sigMatched;
    return { ok, supportsControlToken: ok ? supportsControlTokenProtocol(pkgRes.manifest, opts) : false };
  } catch {
    return { ok: false, supportsControlToken: false };
  }
}

export async function openWeSceneWindowTransport({
  weBridge, spawnImpl, weExe, projectJsonPath, windowTitle, width, height, x, y,
  edgePosition = false, waitMs, openWaitMs = 300,
}) {
  const settleWaitMs = waitMs !== undefined ? clampInt(waitMs, 0, 5000, openWaitMs) : openWaitMs;
  const sleepWait = () => (settleWaitMs > 0 ? new Promise((r) => setTimeout(r, settleWaitMs)) : Promise.resolve());
  const px = edgePosition === true ? x : (x ?? -32000);
  const py = edgePosition === true ? y : (y ?? -32000);
  if (typeof weBridge?.openSceneWindow === 'function') {
    await weBridge.openSceneWindow({ projectJsonPath, windowTitle, width, height, borderless: true, activate: false, edgePosition, x: px, y: py });
    await sleepWait();
    return;
  }
  const openArgs = buildOpenWallpaperArgs({ projectJsonPath, windowTitle, width, height, borderless: true, activate: false, edgePosition, x: px, y: py });
  assertSafeWeArgs(openArgs);
  let spawnErr = null;
  const weChild = spawnImpl(weExe, openArgs, { detached: true, stdio: 'ignore', windowsHide: true });
  weChild?.once?.('error', (err) => { spawnErr = err; });
  try { weChild?.unref?.(); } catch {}
  await sleepWait();
  if (spawnErr) throw spawnErr;
}

export async function applyWeScenePropsTransport({ weBridge, execFileImpl, weExe, workshopId, windowTitle, savedProps }) {
  const mutedProps = buildWindowMutedProps(savedProps);
  if (typeof weBridge?.execWeCommand === 'function') {
    await weBridge.execWeCommand(weExe, buildApplyPropertiesArgs({ windowTitle, properties: mutedProps }), { execFileImpl });
    return;
  }
  if (weExe) {
    await execWeCommand(weExe, buildApplyPropertiesArgs({ windowTitle, properties: mutedProps }), { execFileImpl });
    return;
  }
  if (typeof weBridge?.applyPropertiesDebounced === 'function') {
    await weBridge.applyPropertiesDebounced(workshopId, mutedProps, { delayMs: 0, persist: false, windowTitle });
  }
}

export async function closeWeSceneWindowSafeTransport({
  weBridge, execFileImpl, isPidAlive, windowTitle, weExe = '', bridge = null, defaultTitle = DEFAULT_WE_WINDOW_TITLE, force = false,
}) {
  if (bridge?.targetClosed === true && !force) return;
  if (Number(bridge?.wePid) > 0 && typeof isPidAlive === 'function' && !isPidAlive(bridge.wePid) && !force) return;
  const safeTitle = sanitizeWindowTitle(windowTitle || defaultTitle);
  try {
    if (typeof weBridge?.closeSceneWindow === 'function') { await weBridge.closeSceneWindow(safeTitle, { timeoutMs: 2500 }); return; }
    if (weExe) await execWeCommand(weExe, buildCloseWallpaperArgs({ windowTitle: safeTitle }), { execFileImpl, timeoutMs: 2500 });
  } catch {}
}

function waitForExit(child, timeoutMs) {
  if (!child || typeof child.once !== 'function' || typeof child.exitCode === 'number' || typeof child.signalCode === 'string') {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (exited) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.removeListener?.('exit', onExit);
      child.removeListener?.('close', onExit);
      resolve(exited);
    };
    const onExit = () => finish(true);
    const timer = setTimeout(() => finish(false), Math.max(0, timeoutMs));
    child.once('exit', onExit);
    child.once('close', onExit);
  });
}

export function killChildSync(child, signal = 'SIGTERM') {
  if (!child || (signal === 'SIGTERM' && child.killed)) return;
  try {
    if (typeof child.kill === 'function') child.kill(signal);
  } catch {
    try { child.kill?.(); } catch {}
  }
}

export async function terminateChildAndAwaitExit(child, { graceMs = 600, waitExitTimeoutMs = 1500 } = {}) {
  if (await waitForExit(child, graceMs)) return true;
  killChildSync(child, 'SIGTERM');
  if (await waitForExit(child, Math.max(500, waitExitTimeoutMs))) return true;
  killChildSync(child, 'SIGKILL');
  return waitForExit(child, Math.max(250, Math.min(500, waitExitTimeoutMs)));
}

export async function connectWs(bridge, handlers = {}, connectOpts = {}, { wsConnectImpl } = {}) {
  const useControl = connectOpts?.control === true && Boolean(bridge.controlToken);
  const activeToken = useControl ? bridge.controlToken : bridge.token;
  const endpoint = useControl ? '/control' : '/stream';
  const wsUrl = `ws://127.0.0.1:${bridge.port}${endpoint}?token=${encodeURIComponent(activeToken)}`;
  if (typeof wsConnectImpl === 'function') return Promise.resolve(wsConnectImpl(wsUrl, handlers, connectOpts));
  return connectLoopbackWebSocket(wsUrl, handlers, connectOpts);
}

export async function sendBridgeControl(bridge, payload, timeoutMs = 250, opts = {}) {
  if (!bridge || bridge.exited) return false;
  const stdin = bridge.child?.stdin;
  if (stdin && typeof stdin.write === 'function' && !stdin.destroyed) {
    try { stdin.write(`${JSON.stringify(payload)}\n`); return true; } catch {}
  }
  if (bridge.port > 0 && (bridge.controlToken || bridge.token)) {
    try {
      const ws = await connectWs(bridge, {}, { connectTimeoutMs: timeoutMs, control: true }, opts);
      const sent = sendWsMessage(ws, payload);
      try { ws?.close?.(1000); } catch {}
      return sent;
    } catch {}
  }
  return false;
}

export function drainJsonLines(buffer, onMessage) {
  let remaining = String(buffer || '');
  for (let newline = remaining.indexOf('\n'); newline >= 0; newline = remaining.indexOf('\n')) {
    const line = remaining.slice(0, newline).trim();
    remaining = remaining.slice(newline + 1);
    if (!line || !line.startsWith('{')) continue;
    try {
      const message = JSON.parse(line);
      if (isPlainObject(message)) onMessage(message);
    } catch {}
  }
  return remaining;
}

function trimString(value, fallback) {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

export function waitBridgeReady(child, timeoutMs, startOp = null, onListening = null, logStderr = null) {
  return new Promise((resolve) => {
    let settled = false;
    let stdoutBuffer = '';
    let stderrTail = '';
    let listeningFired = false;
    let timer;
    const fireListening = () => {
      if (listeningFired) return;
      listeningFired = true;
      try { return typeof onListening === 'function' ? onListening() : null; } catch { return null; }
    };
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (startOp && startOp.abortFn === onAbort) startOp.abortFn = null;
      child?.stdout?.removeListener?.('data', onStdout);
      child?.stderr?.removeListener?.('data', onStderr);
      child?.removeListener?.('error', onError);
      child?.removeListener?.('exit', onExit);
      child?.removeListener?.('close', onExit);
      resolve(value);
    };
    const onAbort = () => finish({ ok: false, code: 'wgc_start_cancelled', error: 'WGC bridge start cancelled' });
    if (startOp) {
      if (startOp.cancelled) { onAbort(); return; }
      startOp.abortFn = onAbort;
    }
    const handleMessage = (message) => {
      if (settled) return;
      if (message.event === 'listening') {
        void Promise.resolve(fireListening()).catch(() => {});
      } else if (message.event === 'ready') {
        const port = Number(message.port);
        const finishReady = () => finish(Number.isInteger(port) && port >= 1 && port <= 65535
          ? { ok: true, port, readyMsg: message }
          : { ok: false, code: 'wgc_invalid_port', error: 'WGC bridge reported invalid port' });
        Promise.resolve(fireListening()).then(finishReady, (error) => finish({
          ok: false, code: 'we_open_failed', error: String(error?.message || error),
        }));
      } else if (message.event === 'error') {
        finish({ ok: false, code: trimString(message.code, 'wgc_bridge_error'), error: trimString(message.message, 'WGC bridge error') });
      }
    };
    const onStdout = (chunk) => { stdoutBuffer = drainJsonLines(stdoutBuffer + String(chunk || ''), handleMessage); };
    const onStderr = (chunk) => {
      const text = String(chunk || '');
      stderrTail = (stderrTail + text).slice(-1024);
      logStderr?.(text);
    };
    const onError = (error) => finish({ ok: false, code: 'wgc_spawn_error', error: String(error?.message || error || 'spawn failed') });
    const onExit = (code, signal) => {
      if (stdoutBuffer.trim()) drainJsonLines(`${stdoutBuffer}\n`, handleMessage);
      if (settled) return;
      const tail = stderrTail.trim();
      finish({
        ok: false,
        code: 'wgc_premature_exit',
        error: `WGC bridge exited before ready (code=${code ?? 'null'}, signal=${signal ?? 'none'})${tail ? `: ${tail}` : ''}`,
      });
    };
    timer = setTimeout(() => finish({ ok: false, code: 'wgc_ready_timeout', error: `WGC bridge ready handshake timed out after ${timeoutMs}ms` }), timeoutMs);
    child?.stdout?.on?.('data', onStdout);
    child?.stderr?.on?.('data', onStderr);
    child?.on?.('error', onError);
    child?.on?.('exit', onExit);
    child?.on?.('close', onExit);
  });
}

export function attachBridgeEventListener(bridge, { logStderr, onSwitchAck, onTargetClosed, onHostVisibility } = {}) {
  let stdoutBuffer = '';
  const settleWaiter = (sequence, result) => {
    const waiter = bridge.switchWaiters?.get(sequence);
    if (waiter) {
      bridge.switchWaiters.delete(sequence);
      waiter(result);
    }
  };
  const onStdout = (chunk) => {
    stdoutBuffer = drainJsonLines(stdoutBuffer + String(chunk || ''), (message) => {
      if (message.event === 'scene_switched' && Number.isFinite(Number(message.switchSeq))) {
        onSwitchAck?.(bridge, message);
        settleWaiter(Number(message.switchSeq), {
          ok: message.ok === true,
          code: message.ok === true ? undefined : (typeof message.error === 'string' && message.error ? message.error : 'wgc_rebind_failed'),
          error: typeof message.error === 'string' ? message.error : '',
          workshopId: typeof message.workshopId === 'string' ? message.workshopId : '',
        });
      } else if (message.event === 'target_closed') {
        bridge.targetClosed = true;
        try { bridge.cleanupStdout?.(); } catch {}
        for (const [sequence, waiter] of bridge.switchWaiters?.entries?.() || []) {
          bridge.switchWaiters.delete(sequence);
          try { waiter({ ok: false, code: 'wgc_bridge_exited', error: 'WGC bridge target closed' }); } catch {}
        }
        onTargetClosed?.(bridge, message);
      } else if (message.event === 'host_visibility') {
        onHostVisibility?.(bridge, message);
      }
    });
  };
  bridge.child?.stdout?.on?.('data', onStdout);
  bridge.child?.stderr?.on?.('data', logStderr);
  bridge.cleanupStdout = () => {
    bridge.child?.stdout?.removeListener?.('data', onStdout);
    bridge.child?.stderr?.removeListener?.('data', logStderr);
    for (const [sequence, waiter] of bridge.switchWaiters?.entries?.() || []) {
      bridge.switchWaiters.delete(sequence);
      try { waiter({ ok: false, code: 'wgc_bridge_exited', error: 'WGC bridge exited before switch ack' }); } catch {}
    }
  };
}

export function waitSwitchAck(bridge, sequence, timeoutMs = 4500) {
  if (!bridge?.supportsSwitchAck) return Promise.resolve({ ok: true });
  if (bridge.exited) return Promise.resolve({ ok: false, code: 'wgc_bridge_exited', error: 'WGC bridge exited' });
  return new Promise((resolve) => {
    let done = false;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      bridge.switchWaiters.delete(sequence);
      resolve(result);
    };
    const timer = setTimeout(() => finish({ ok: false, code: 'wgc_rebind_timeout', error: `Timed out waiting for switchSeq=${sequence}` }), timeoutMs);
    bridge.switchWaiters.set(sequence, finish);
  });
}
