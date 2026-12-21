import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

import * as arch from '../sidecars/daemon/conversation-archive.mjs';
import {
  clearVerifiedRefusedHubCache,
  probeWindowsStorageBusySync,
  probeWindowsStorageBusyAsync,
  sampleStorageSettleSnapshot,
  probeStorageBaselineDriftSync,
  checkDesktopHostAbsentAfterFailure,
} from '../sidecars/daemon/archive-storage-probe.mjs';
import {
  WIN_ANTIGRAVITY_EXE_RE,
  decodeWindowsConsoleOutput,
  evaluateWindowsHostExitGateAsync,
  evaluateWindowsHostExitGateSync,
  evaluateWindowsFastLoopGuardSync,
  createLoopRunningChecker,
  isPidAliveSync,
  probeWindowsLockfileReleasedSync,
  resolveWindowsAntigravityLockfilePath,
  parseCsvFields,
  isWindowlessTasklistTitle,
} from '../sidecars/daemon/archive-process-gate.mjs';
import {
  scanBrainStorageAsync,
  clearBrainScanCache,
  assertChainNoSymlinkSync,
  safeMoveBrainDirSync,
  computeMemoryPressureReport,
  parseDarwinVmStatAvailableMb,
  parseDarwinMemoryPressureFreePct,
  parseDarwinPressureLevel,
  parseLinuxMeminfoAvailableMb,
  getAvailableOsMemoryMbAsync,
  probeOsMemoryStatusAsync,
  collectStorageHealthExtrasAsync,
} from '../sidecars/daemon/brain-archive.mjs';
import { DaemonLoop } from '../src/daemon/daemon-loop.mjs';
import { PrismDaemon } from '../sidecars/daemon/main.mjs';
import { handleDockActions } from '../src/daemon/prism-dock-actions.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const makeGuid = (n) => `10900000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function mkTmp(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

test('5-signal Windows host exit gate ignores windowless sidecar_sdk Antigravity.exe and blocks on any live signal', async () => {
  const tmpRoot = mkTmp('prism-gate-5sig-');
  let liveServer = null;
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    const lockfile = path.join(tmpRoot, 'lockfile');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });
    fs.writeFileSync(lockfile, '');

    const csvWindowlessSidecar = [
      '"Antigravity.exe","41001","Console","1","112,248 K","Unknown","HOST\\User","0:00:00","N/A"',
      '"Antigravity.exe","41002","Console","1","115,748 K","Unknown","HOST\\User","0:00:00","暂缺"',
    ].join('\n');

    assert.deepEqual(parseCsvFields(csvWindowlessSidecar.split('\n')[0]), [
      'Antigravity.exe', '41001', 'Console', '1', '112,248 K', 'Unknown', 'HOST\\User', '0:00:00', 'N/A',
    ]);
    assert.equal(isWindowlessTasklistTitle('N/A'), true);
    assert.equal(isWindowlessTasklistTitle('暂缺'), true);
    assert.equal(isWindowlessTasklistTitle('暫缺'), true);
    assert.equal(isWindowlessTasklistTitle('該当なし'), true);
    assert.equal(isWindowlessTasklistTitle('н/д'), true);
    assert.equal(isWindowlessTasklistTitle('OleMainThreadWndName'), true);
    assert.equal(isWindowlessTasklistTitle('Default IME'), true);
    assert.equal(isWindowlessTasklistTitle('MSCTFIME UI'), true);
    assert.equal(isWindowlessTasklistTitle('GDI+ Window'), true);
    assert.equal(isWindowlessTasklistTitle('DWM Notification Window'), true);
    assert.equal(isWindowlessTasklistTitle('Google design theme - obsidian-prism - Antigravity'), false);

    // 1) All 5 signals clean (known exited hostPid, CDP ECONNREFUSED, lockfile absent, 0 LS, windowless) -> running=false
    const missingLockfile = path.join(tmpRoot, 'missing-lockfile');
    const passGate = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      cdpPort: 59999,
      lockfilePath: missingLockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeCdpPortFn: async () => ({ status: 'refused' }),
      probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
    });
    assert.equal(passGate.running, false);
    assert.equal(passGate.blockers.length, 0);
    assert.equal(passGate.ignoredSidecars.length, 2);
    assert.equal(passGate.signals.hostPidStatus, 'knownExited');
    assert.equal(passGate.signals.cdpStatus, 'refused');

    // 1b) Strict unknowns & timeout: unknown hostPid/cdpPort or TCP timeout MUST NOT pass windowless sidecar gate
    const unknownPidGate = await evaluateWindowsHostExitGateAsync({
      hostPid: 0,
      cdpPort: 59999,
      lockfilePath: missingLockfile,
      tasklistCsv: csvWindowlessSidecar,
      probeCdpPortFn: async () => ({ status: 'refused' }),
    });
    assert.equal(unknownPidGate.running, true);
    assert.equal(unknownPidGate.signals.hostPidStatus, 'unknown');

    const timeoutCdpGate = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      cdpPort: 59999,
      lockfilePath: missingLockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeCdpPortFn: async () => ({ status: 'timeout' }),
    });
    assert.equal(timeoutCdpGate.running, true);
    assert.equal(timeoutCdpGate.signals.cdpStatus, 'timeout');

    // Real existing lockfile on disk MUST NOT pass via shared r+ alone
    assert.equal(probeWindowsLockfileReleasedSync(lockfile).released, false);
    assert.equal(probeWindowsLockfileReleasedSync(missingLockfile).released, true);

    // First iteration of createLoopRunningChecker MUST NOT skip probe due to throttle
    let firstCalls = 0;
    const rawFirst = () => { firstCalls += 1; return false; };
    rawFirst.__allowLoopThrottle = true;
    const firstChecker = arch.createLoopRunningChecker(rawFirst, rawFirst, 500, () => 10000);
    assert.equal(firstChecker(), false);
    assert.equal(firstCalls, 1);

    // 2) Signal 1 fail: language_server alive
    const lsFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      lockfilePath: lockfile,
      tasklistCsv: `${csvWindowlessSidecar}\n"language_server_windows_x64.exe","5888","Console","1","1,600,000 K","Unknown","HOST\\\\User","0:02:00","N/A"`,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeLockfileFn: () => ({ released: true, existed: true }),
    });
    assert.equal(lsFail.running, true);
    assert.equal(lsFail.signals.lsCount, 1);

    // 3) Signal 2 fail: hostPid alive
    const pidFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 5876,
      lockfilePath: lockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => true,
      probeLockfileFn: () => ({ released: true, existed: true }),
    });
    assert.equal(pidFail.running, true);
    assert.equal(pidFail.signals.hostPidDead, false);

    // 4) Signal 3 fail: loopback CDP port reachable -> closes when server shuts down
    liveServer = net.createServer((sock) => sock.end());
    await new Promise((resolve) => liveServer.listen(0, '127.0.0.1', resolve));
    const livePort = liveServer.address().port;
    const cdpFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      cdpPort: livePort,
      lockfilePath: lockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeLockfileFn: () => ({ released: true, existed: true }),
    });
    assert.equal(cdpFail.running, true);
    assert.equal(cdpFail.signals.cdpUnreachable, false);
    await new Promise((resolve) => liveServer.close(resolve));
    liveServer = null;

    // 5) Signal 4 fail: lockfile busy
    const lockFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      lockfilePath: lockfile,
      tasklistCsv: csvWindowlessSidecar,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeLockfileFn: () => ({ released: false, existed: true, reason: 'EBUSY' }),
    });
    assert.equal(lockFail.running, true);
    assert.equal(lockFail.signals.lockfileReleased, false);

    // 6) Signal 5 fail: Antigravity.exe has visible window title
    const winFail = await evaluateWindowsHostExitGateAsync({
      hostPid: 999999,
      lockfilePath: lockfile,
      tasklistCsv: '"Antigravity.exe","5876","Console","1","168,000 K","Running","HOST\\\\User","0:00:41","Google design theme"',
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeLockfileFn: () => ({ released: true, existed: true }),
    });
    assert.equal(winFail.running, true);
    assert.equal(winFail.signals.allWindowless, false);

    // 7) Full executeArchiveTaskSequence with windowless sidecar passes & traces ignoredSidecars
    const subId = makeGuid(1);
    const mainId = makeGuid(2);
    const oldTime = new Date(Date.now() - 4 * 3600000);
    fs.writeFileSync(path.join(convDir, `${mainId}.db`), 'main');
    fs.writeFileSync(path.join(convDir, `${subId}.db`), 'sub');
    fs.utimesSync(path.join(convDir, `${subId}.db`), oldTime, oldTime);
    arch.saveCatalogIndex(archiveDir, {
      [mainId]: { summary: 'Main', status: 'IDLE', lastModifiedTime: oldTime.toISOString() },
      [subId]: { summary: 'Sub', status: 'IDLE', parentConversationId: mainId, lastModifiedTime: oldTime.toISOString() },
    });

    const seqRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        evaluateExitGate: async () => passGate,
      }
    );
    assert.equal(seqRes.ok, true);
    assert.equal(seqRes.movedCount, 1);
    const trace = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(trace.includes('HOST_EXITED'));
    assert.ok(trace.includes('ignoredSidecars'));
    assert.ok(trace.includes('41001'));
  } finally {
    if (liveServer) try { liveServer.close(); } catch {}
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Windows exit gate decodes real GBK CP936 tasklist /V bytes ("暂缺") and tolerates hidden Windows system windows', async () => {
  const gbkZanQue = Buffer.from([0xD4, 0xDD, 0xC8, 0xB1]); // "暂缺" in CP936 / GBK
  assert.equal(decodeWindowsConsoleOutput(gbkZanQue), '暂缺');

  const linePrefix = Buffer.from('"Antigravity.exe","52001","Console","1","112,248 K","Unknown","HOST\\User","0:00:00","', 'ascii');
  const lineSuffix = Buffer.from('"\r\n', 'ascii');
  const gbkRow = Buffer.concat([linePrefix, gbkZanQue, lineSuffix]);
  const hiddenRows = Buffer.from([
    '"Antigravity.exe","52002","Console","1","115,748 K","Unknown","HOST\\User","0:00:00","OleMainThreadWndName"',
    '"Antigravity.exe","52003","Console","1","96,000 K","Unknown","HOST\\User","0:00:00","Default IME"',
    '"Antigravity.exe","52004","Console","1","98,000 K","Unknown","HOST\\User","0:00:00","MSCTFIME UI"',
    '"Antigravity.exe","52005","Console","1","99,000 K","Unknown","HOST\\User","0:00:00","GDI+ Window"',
    '"Antigravity.exe","52006","Console","1","101,000 K","Unknown","HOST\\User","0:00:00","DWM Notification Window"',
  ].join('\r\n'), 'ascii');
  const rawTasklistBuf = Buffer.concat([gbkRow, hiddenRows]);

  let asyncEncoding = null;
  const asyncGate = await evaluateWindowsHostExitGateAsync({
    hostPid: 999999,
    cdpPort: 59999,
    lockfilePath: path.join(os.tmpdir(), `nonexistent-lock-${process.pid}`),
    execAsync: async (_bin, _args, opts) => {
      asyncEncoding = opts?.encoding;
      return rawTasklistBuf;
    },
    killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
    probeCdpPortFn: async () => ({ status: 'refused' }),
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
  });

  assert.equal(asyncEncoding, 'buffer');
  assert.equal(asyncGate.running, false);
  assert.equal(asyncGate.blockers.length, 0);
  assert.equal(asyncGate.ignoredSidecars.length, 6);
  const decodedRow = asyncGate.ignoredSidecars.find((s) => s.pid === 52001);
  assert.ok(decodedRow, 'GBK row must appear in ignoredSidecars');
  assert.equal(decodedRow.windowTitle, '暂缺');

  let syncEncoding = null;
  const syncGate = evaluateWindowsHostExitGateSync({
    hostPid: 999999,
    cdpAlreadyRefused: true,
    lockfilePath: path.join(os.tmpdir(), `nonexistent-lock-${process.pid}`),
    exec: (_bin, _args, opts) => {
      syncEncoding = opts?.encoding;
      return rawTasklistBuf;
    },
    killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
  });

  assert.equal(syncEncoding, 'buffer');
  assert.equal(syncGate.running, false);
  assert.equal(syncGate.blockers.length, 0);
  assert.equal(syncGate.ignoredSidecars.length, 6);
  assert.equal(syncGate.ignoredSidecars.find((s) => s.pid === 52001)?.windowTitle, '暂缺');
});

test('daemon-loop typo fix + requestCdpBrowserClose post-send WS error/close both return true', async () => {
  const tmpRoot = mkTmp('prism-daemon-cdp-');
  try {
    // 1) daemon-loop recoverPendingRunInBackgroundOnBoot passes valid getDefaultWindowsAppStoragePath & restores marker
    const runInBgRecovery = require('../src/platform/run-in-bg-recovery.cjs');
    const fakeAppStorage = path.join(tmpRoot, 'app_storage.json');
    const fakePending = path.join(tmpRoot, 'pending-run-in-bg.json');
    fs.writeFileSync(fakeAppStorage, JSON.stringify({ runInBackground: false }), 'utf8');
    runInBgRecovery.writePendingRunInBgRestoreMarker(fakeAppStorage, true, { markerPath: fakePending });
    const daemonLoopSrc = fs.readFileSync(path.join(ROOT, 'src/daemon/daemon-loop.mjs'), 'utf8');
    assert.ok(daemonLoopSrc.includes('conversationArchive.getDefaultWindowsAppStoragePath'));
    assert.equal(daemonLoopSrc.includes('getDefaultAntigravityAppStoragePath'), false);
    const loop = new DaemonLoop({
      rootDir: ROOT,
      pendingRunInBgMarkerPath: fakePending,
      log: () => {},
    });
    assert.equal(typeof arch.getDefaultWindowsAppStoragePath, 'function');
    loop.recoverPendingRunInBackgroundOnBoot();
    const recovered = JSON.parse(fs.readFileSync(fakeAppStorage, 'utf8'));
    assert.equal(recovered.runInBackground, true);
    assert.equal(fs.existsSync(fakePending), false);

    // 2) requestCdpBrowserClose: post-send error resolves true; pre-send error resolves false
    const fakeFetch = async (url) => {
      if (url.endsWith('/json/version')) {
        return {
          ok: true,
          json: async () => ({
            Browser: 'Antigravity/2.38',
            webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/browser/test-ws',
          }),
        };
      }
      return {
        ok: true,
        json: async () => [{ type: 'page', title: 'Antigravity - Workspace', url: 'vscode-file://vscode-app/workbench.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/1' }],
      };
    };

    const makeMockWs = (behavior) =>
      class MockWs {
        constructor() {
          this.listeners = new Map();
          queueMicrotask(() => {
            if (behavior === 'error-before-open') {
              this._emit('error', new Error('ECONNREFUSED'));
              return;
            }
            this._emit('open');
            queueMicrotask(() => {
              if (behavior === 'error-after-send') this._emit('error', new Error('ECONNRESET'));
              else if (behavior === 'close-after-send') this._emit('close');
            });
          });
        }
        addEventListener(ev, fn) {
          if (!this.listeners.has(ev)) this.listeners.set(ev, []);
          this.listeners.get(ev).push(fn);
        }
        send() {}
        close() {}
        _emit(ev, arg) {
          for (const fn of this.listeners.get(ev) || []) fn(arg);
        }
      };

    assert.equal(await arch.requestCdpBrowserClose(9222, { fetchImpl: fakeFetch, WebSocketCtor: makeMockWs('error-after-send') }), true);
    assert.equal(await arch.requestCdpBrowserClose(9222, { fetchImpl: fakeFetch, WebSocketCtor: makeMockWs('close-after-send') }), true);
    assert.equal(await arch.requestCdpBrowserClose(9222, { fetchImpl: fakeFetch, WebSocketCtor: makeMockWs('error-before-open') }), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Exit auto-archive Win32 Watcher handoff + Watcher Claim ACK & WATCHER_HANDOFF_UNCLAIMED timeout', async () => {
  const tmpRoot = mkTmp('prism-watcher-ack-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    const daemon = new PrismDaemon({
      rootDir: ROOT,
      enableStorageGuardTimer: false,
      enableAutoUpdateTimer: false,
      silent: true,
    });
    daemon._sawLiveHost = true;
    daemon._autoArchiveExitRan = false;

    // 1) Win32 exit auto-archive with live Watcher routes via .archive-task-pending.json instead of spawning in Job Object
    let detachedSpawnCount = 0;
    const exitHandoffOk = daemon.updateStorageSubsystem.triggerDetachedExitArchiveSync(arch, false, {
      platform: 'win32',
      watcherAlive: true,
      autoArchiveOnExit: true,
      convDir,
      archiveDir,
      spawnHook: () => { detachedSpawnCount += 1; return { spawned: true }; },
    });
    assert.equal(exitHandoffOk, true);
    assert.equal(detachedSpawnCount, 0);
    const pendingExit = arch.readPendingArchiveTask(archiveDir);
    assert.equal(pendingExit?.action, 'auto-exit-archive');
    arch.clearPendingArchiveTask(archiveDir);

    // 2) archive-and-restart Claim ACK succeeds when Watcher moves pending -> .archive-task-claimed-* (not mere unlink)
    const claimedRes = await daemon.executeRepoAction({
      action: 'archive-and-restart',
      confirm: true,
      _testOverrides: {
        convDir,
        archiveDir,
        skipUsageSnapshot: true,
        watcherAlive: true,
        verifyWatcherClaim: true,
        watcherClaimTimeoutMs: 400,
        watcherClaimPollMs: 25,
        onPendingWritten: async ({ pendingFile, taskId }) => {
          setTimeout(() => {
            try {
              const claimedPath = path.join(archiveDir, `.archive-task-claimed-test-${taskId}.json`);
              fs.renameSync(pendingFile, claimedPath);
            } catch {}
          }, 40);
        },
        checkIdle: async () => ({ idle: true }),
        detectHost: async () => ({ pid: 7777, exePath: 'C:\\Antigravity\\Antigravity.exe' }),
      },
    });
    assert.equal(claimedRes.ok, true);
    assert.equal(claimedRes.scheduled, true);
    assert.equal(claimedRes.method, 'watcher-handoff');
    for (const f of fs.readdirSync(archiveDir)) {
      if (f.startsWith('.archive-task-claimed-')) fs.unlinkSync(path.join(archiveDir, f));
    }
    arch.clearActiveArchiveTask(archiveDir);

    // 2b) Mere unlink of pending without active/claimed record MUST NOT falsely report claimed
    const falseUnlinkRes = await daemon.executeRepoAction({
      action: 'archive-and-restart',
      confirm: true,
      _testOverrides: {
        convDir,
        archiveDir,
        skipUsageSnapshot: true,
        watcherAlive: true,
        verifyWatcherClaim: true,
        watcherClaimTimeoutMs: 120,
        watcherClaimPollMs: 25,
        onPendingWritten: async ({ pendingFile }) => {
          setTimeout(() => { try { fs.unlinkSync(pendingFile); } catch {} }, 25);
        },
        checkIdle: async () => ({ idle: true }),
        detectHost: async () => ({ pid: 7777, exePath: 'C:\\Antigravity\\Antigravity.exe' }),
      },
    });
    assert.equal(falseUnlinkRes.ok, false);
    assert.equal(falseUnlinkRes.code, 'WATCHER_HANDOFF_UNCLAIMED');

    // 3) WATCHER_HANDOFF_UNCLAIMED when Watcher never claims within timeout, cleaning up stale pending
    const unclaimedRes = await daemon.executeRepoAction({
      action: 'archive-and-restart',
      confirm: true,
      _testOverrides: {
        convDir,
        archiveDir,
        skipUsageSnapshot: true,
        watcherAlive: true,
        verifyWatcherClaim: true,
        watcherClaimTimeoutMs: 120,
        watcherClaimPollMs: 25,
        checkIdle: async () => ({ idle: true }),
        detectHost: async () => ({ pid: 7777, exePath: 'C:\\Antigravity\\Antigravity.exe' }),
      },
    });
    assert.equal(unclaimedRes.ok, false);
    assert.equal(unclaimedRes.scheduled, false);
    assert.equal(unclaimedRes.code, 'WATCHER_HANDOFF_UNCLAIMED');
    assert.ok(unclaimedRes.error.length > 10);
    assert.equal(arch.readPendingArchiveTask(archiveDir), null, 'Unclaimed timeout must clean orphaned pending file');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('C# CdpClient.cs & Watcher Program.cs anti-dual-boot, <8s .daemon.pid grace, windowless sidecar tolerance & /warnaserror compile', () => {
  const cdpCs = fs.readFileSync(path.join(ROOT, 'installer/common/CdpClient.cs'), 'utf8');
  const watcherCs = fs.readFileSync(path.join(ROOT, 'installer/watcher/Program.cs'), 'utf8');

  const nodeIdx = cdpCs.indexOf('string nodeExe = FindFallbackNodeExecutable();');
  const agyIdx = cdpCs.indexOf('string agExe = FindAntigravityExecutable(preferredAgExe);');
  assert.ok(nodeIdx > 0 && agyIdx > nodeIdx, 'EnsureNativeDaemonRunning must prefer FindFallbackNodeExecutable before Antigravity');
  assert.ok(cdpCs.includes('IsNodeMajorAtLeast(nodeExe, 22)'), 'EnsureNativeDaemonRunning must enforce Node >= 22');
  assert.ok(cdpCs.includes('ObsPrismDaemon_') && cdpCs.includes('if (!own || IsNativeDaemonAlive(pluginDir))'), 'EnsureNativeDaemonRunning must serialize via per-root Mutex and abort spawn when !own');
  assert.ok(cdpCs.includes('TimeSpan.FromSeconds(8).Ticks'), 'IsNativeDaemonAlive must protect <8s alive daemon PID files');

  assert.ok(watcherCs.includes('MainWindowHandle') && watcherCs.includes('MainWindowTitle'));
  assert.ok(watcherCs.includes('WATCHER_EXIT_FALLBACK_START') && watcherCs.includes('archive-trace.log'));
  assert.equal(/Win32_Process|Get-CimInstance|Add-Type|taskkill/i.test(watcherCs), false, 'Watcher C# must have 0 WMI/AV-redline patterns');

  if (process.platform === 'win32') {
    const cscPath = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe');
    if (fs.existsSync(cscPath)) {
      const tmpOut = path.join(os.tmpdir(), `prism-w1a-test-${process.pid}.dll`);
      try {
        execFileSync(
          cscPath,
          [
            '/nologo', '/warnaserror', '/target:library',
            '/r:System.dll', '/r:System.Core.dll', '/r:System.Net.Http.dll', '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll',
            `/out:${tmpOut}`,
            path.join(ROOT, 'installer/common/MiniJson.cs'),
            path.join(ROOT, 'installer/common/CdpClient.cs'),
            path.join(ROOT, 'installer/common/WindowsShortcut.cs'),
            path.join(ROOT, 'installer/common/RuntimeChannels.cs'),
            path.join(ROOT, 'installer/watcher/Program.cs'),
            path.join(ROOT, 'installer/watcher/OneShotRelaunch.cs'),
            path.join(ROOT, 'installer/watcher/FilePicker.cs'),
          ],
          { windowsHide: true, stdio: 'pipe' }
        );
      } finally {
        try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut); } catch {}
      }
    }
  }
});

test('brain/ co-archival, EXDEV 4-step rollback, conflict preflight, allowlist, async scan cache & atomic restore', async () => {
  const tmpRoot = mkTmp('prism-brain-coarchive-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const brainDir = path.join(tmpRoot, 'brain');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    const now = Date.now();
    const oldSubTime = new Date(now - 6 * 3600000);
    const oldMainTime = new Date(now - 30 * 86400000);
    const mainActiveId = makeGuid(500);
    const oldMainId = makeGuid(501);
    const subId = makeGuid(502);
    const protectedOldMainId = makeGuid(503);

    fs.writeFileSync(path.join(convDir, `${mainActiveId}.db`), 'active-main');
    fs.writeFileSync(path.join(convDir, `${oldMainId}.db`), 'old-main');
    fs.utimesSync(path.join(convDir, `${oldMainId}.db`), oldMainTime, oldMainTime);
    fs.writeFileSync(path.join(convDir, `${protectedOldMainId}.db`), 'protected-old-main');
    fs.utimesSync(path.join(convDir, `${protectedOldMainId}.db`), oldMainTime, oldMainTime);
    fs.writeFileSync(path.join(convDir, `${subId}.db`), 'sub-db');
    fs.writeFileSync(path.join(convDir, `${subId}.db-wal`), 'sub-wal');
    fs.utimesSync(path.join(convDir, `${subId}.db`), oldSubTime, oldSubTime);

    for (const [id, payload] of [[subId, 'sub-artifact'], [oldMainId, 'old-main-artifact'], [mainActiveId, 'active-artifact']]) {
      const d = path.join(brainDir, id);
      fs.mkdirSync(path.join(d, 'scratch'), { recursive: true });
      fs.writeFileSync(path.join(d, 'scratch', 'notes.md'), payload);
    }

    clearBrainScanCache();
    const preBrain = await scanBrainStorageAsync(brainDir, { force: true });
    assert.equal(preBrain.brainCount, 3);
    assert.ok(preBrain.brainBytes > 0);
    assert.equal(preBrain.partial, false);
    const cachedBrain = await scanBrainStorageAsync(brainDir);
    assert.equal(cachedBrain.brainCount, 3);

    arch.saveCatalogIndex(archiveDir, {
      [mainActiveId]: { summary: 'Recent Main', status: 'IDLE', lastModifiedTime: new Date(now - 60000).toISOString() },
      [oldMainId]: { summary: 'Legacy Main', status: 'IDLE', lastModifiedTime: oldMainTime.toISOString() },
      [protectedOldMainId]: { summary: 'Visible Old Main', status: 'IDLE', lastModifiedTime: oldMainTime.toISOString() },
      [subId]: { summary: 'Sub Worker', status: 'IDLE', parentConversationId: mainActiveId, lastModifiedTime: oldSubTime.toISOString() },
    }, { extraSignals: { protectedMainIds: [protectedOldMainId] } });

    const archRes = arch.archiveConversations({
      convDir,
      archiveDir,
      brainDir,
      mode: 'subagents+old-main',
      subagentMaxAgeHours: 2,
      mainMaxAgeDays: 14,
      keepRecentMain: 1,
      now,
      checkRunning: () => false,
    });
    assert.equal(archRes.ok, true);
    assert.equal(archRes.movedCount, 2);
    assert.equal(archRes.movedBrainCount, 2);
    assert.equal(fs.existsSync(path.join(convDir, `${protectedOldMainId}.db`)), true, 'protectedMainIds must protect visible old main');
    assert.equal(fs.existsSync(path.join(brainDir, mainActiveId)), true);
    assert.equal(fs.existsSync(path.join(brainDir, subId)), false);
    assert.equal(fs.existsSync(path.join(archRes.batchDir, 'brain', subId, 'scratch', 'notes.md')), true);
    assert.equal(fs.existsSync(path.join(archRes.batchDir, 'brain', oldMainId, 'scratch', 'notes.md')), true);

    const manifest = JSON.parse(fs.readFileSync(path.join(archRes.batchDir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.movedBrainCount, 2);
    assert.ok(manifest.items.every((it) => it.brainArchived === true));

    // Atomic restore restores both .db and brain/<uuid>
    const restoreRes = arch.restoreArchiveBatch({ convDir, archiveDir, brainDir, batchName: archRes.batchName, checkRunning: () => false });
    assert.equal(restoreRes.ok, true);
    assert.equal(restoreRes.restoredCount, 2);
    assert.equal(restoreRes.restoredBrainCount, 2);
    assert.equal(fs.readFileSync(path.join(brainDir, subId, 'scratch', 'notes.md'), 'utf8'), 'sub-artifact');
    assert.equal(fs.readFileSync(path.join(convDir, `${subId}.db-wal`), 'utf8'), 'sub-wal');

    // Unified activeAllowlist protects oldMainId from BOTH DB archival and brain archival
    const archAgain = arch.archiveConversations({
      convDir,
      archiveDir,
      brainDir,
      activeAllowlist: [oldMainId],
      mode: 'subagents+old-main',
      subagentMaxAgeHours: 2,
      mainMaxAgeDays: 14,
      keepRecentMain: 1,
      now,
      checkRunning: () => false,
    });
    assert.equal(archAgain.ok, true);
    assert.equal(archAgain.movedCount, 1);
    assert.equal(archAgain.movedBrainCount, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${oldMainId}.db`)), true, 'activeAllowlist must protect DB as well as brain');
    assert.equal(fs.existsSync(path.join(brainDir, oldMainId, 'scratch', 'notes.md')), true);
    assert.equal(fs.existsSync(path.join(convDir, `${subId}.db`)), false);

    // Preflight skip check: seed batch where brain conflict exists -> skips without partial DB restore
    const pfConv = path.join(tmpRoot, 'pf-conv');
    const pfBrain = path.join(tmpRoot, 'pf-brain');
    const pfArch = path.join(tmpRoot, 'pf-arch');
    fs.mkdirSync(pfConv, { recursive: true });
    fs.mkdirSync(path.join(pfBrain, subId), { recursive: true });
    fs.writeFileSync(path.join(pfBrain, subId, 'note.md'), 'archived-note');
    fs.writeFileSync(path.join(pfConv, `${subId}.db`), 'pf-sub');
    fs.utimesSync(path.join(pfConv, `${subId}.db`), oldSubTime, oldSubTime);
    arch.saveCatalogIndex(pfArch, {
      [subId]: { summary: 'Sub', status: 'IDLE', parentConversationId: mainActiveId, lastModifiedTime: oldSubTime.toISOString() },
    });
    const pfArchRes = arch.archiveConversations({ convDir: pfConv, archiveDir: pfArch, brainDir: pfBrain, mode: 'subagents', subagentMaxAgeHours: 2, now, checkRunning: () => false });
    fs.mkdirSync(path.join(pfBrain, subId), { recursive: true });
    fs.writeFileSync(path.join(pfBrain, subId, 'live.md'), 'conflict');
    const pfRestore = arch.restoreArchiveBatch({ convDir: pfConv, archiveDir: pfArch, brainDir: pfBrain, batchName: pfArchRes.batchName, checkRunning: () => false });
    assert.equal(pfRestore.ok, true);
    assert.equal(pfRestore.skippedCount, 1);
    assert.equal(pfRestore.restoredCount, 0);
    assert.equal(fs.existsSync(path.join(pfConv, `${subId}.db`)), false, 'Conflicting brain must prevent DB restore');

    // Rollback check: if restoring brain/ fails (e.g. brainDir parent blocked by file), .db files roll back atomically to batchDir
    const rbConv = path.join(tmpRoot, 'rb-conv');
    const rbBrainSource = path.join(tmpRoot, 'rb-brain-src');
    const rbArch = path.join(tmpRoot, 'rb-arch');
    fs.mkdirSync(rbConv, { recursive: true });
    fs.mkdirSync(path.join(rbBrainSource, subId), { recursive: true });
    fs.writeFileSync(path.join(rbBrainSource, subId, 'a.txt'), 'ok');
    fs.writeFileSync(path.join(rbConv, `${subId}.db`), 'rb-sub');
    fs.utimesSync(path.join(rbConv, `${subId}.db`), oldSubTime, oldSubTime);
    arch.saveCatalogIndex(rbArch, {
      [subId]: { summary: 'Sub', status: 'IDLE', parentConversationId: mainActiveId, lastModifiedTime: oldSubTime.toISOString() },
    });
    const rbArchRes = arch.archiveConversations({ convDir: rbConv, archiveDir: rbArch, brainDir: rbBrainSource, mode: 'subagents', subagentMaxAgeHours: 2, now, checkRunning: () => false });
    assert.equal(rbArchRes.movedBrainCount, 1);
    const badBrainFile = path.join(tmpRoot, 'not-a-dir-brain');
    fs.writeFileSync(badBrainFile, 'blocker');
    const rbFail = arch.restoreArchiveBatch({ convDir: rbConv, archiveDir: rbArch, brainDir: badBrainFile, batchName: rbArchRes.batchName, checkRunning: () => false });
    assert.equal(rbFail.ok, false);
    assert.equal(rbFail.failed.length, 1);
    assert.equal(fs.existsSync(path.join(rbConv, `${subId}.db`)), false, 'Failed brain restore must roll back .db file out of convDir');
    assert.equal(fs.existsSync(path.join(rbArchRes.batchDir, `${subId}.db`)), true, 'Rolled-back .db file must remain safely in batchDir');

    // EXDEV cross-volume copy-verify-delete fallback preserves all content
    const exdevSrc = path.join(tmpRoot, 'exdev-src');
    const exdevDst = path.join(tmpRoot, 'exdev-dst');
    fs.mkdirSync(path.join(exdevSrc, 'nested'), { recursive: true });
    fs.writeFileSync(path.join(exdevSrc, 'nested', 'data.bin'), 'cross-volume-payload');
    const proxyFs = {
      ...fs,
      renameSync(a, b) {
        if (a === path.resolve(exdevSrc) && b === path.resolve(exdevDst)) {
          const e = new Error('EXDEV'); e.code = 'EXDEV'; throw e;
        }
        return fs.renameSync(a, b);
      },
    };
    const mvRes = safeMoveBrainDirSync(exdevSrc, exdevDst, { fsImpl: proxyFs });
    assert.equal(mvRes.method, 'copy-verify-delete');
    assert.equal(fs.existsSync(exdevSrc), false);
    assert.equal(fs.readFileSync(path.join(exdevDst, 'nested', 'data.bin'), 'utf8'), 'cross-volume-payload');

    // EXDEV Step-3 failure must atomically roll back .removing back to safeSrc (no split brain)
    const rbExSrc = path.join(tmpRoot, 'rbex-src');
    const rbExDst = path.join(tmpRoot, 'rbex-dst');
    fs.mkdirSync(rbExSrc, { recursive: true });
    fs.writeFileSync(path.join(rbExSrc, 'keep.txt'), 'intact');
    const failStep3Fs = {
      ...fs,
      renameSync(a, b) {
        if (a === path.resolve(rbExSrc) && b === path.resolve(rbExDst)) {
          const e = new Error('EXDEV'); e.code = 'EXDEV'; throw e;
        }
        if (b === path.resolve(rbExDst)) {
          throw new Error('Injected destination publish failure');
        }
        return fs.renameSync(a, b);
      },
    };
    assert.throws(() => safeMoveBrainDirSync(rbExSrc, rbExDst, { fsImpl: failStep3Fs }), /Injected destination publish failure/);
    assert.equal(fs.existsSync(rbExDst), false);
    assert.equal(fs.readFileSync(path.join(rbExSrc, 'keep.txt'), 'utf8'), 'intact');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('3-tier memory pressure + StorageGuard 5GB blindspot fix + gomemlimit-apply + memory-flush-cache RPCs', async () => {
  const tmpRoot = mkTmp('prism-pressure-rpc-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const brainDir = path.join(tmpRoot, 'brain');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    // 1) Pure 3-tier classifier checks
    assert.equal(computeMemoryPressureReport({ totalMb: 1600, brainMb: 0, lsMemoryMb: 933, agyFamilyMb: null, osFreeMb: null }).memoryPressureLevel, 0);
    assert.equal(computeMemoryPressureReport({ totalMb: 2500, brainMb: 0, osFreeMb: 8192 }).memoryPressureLevel, 1);
    assert.equal(computeMemoryPressureReport({ totalMb: 500, brainMb: 5000, osFreeMb: 8192 }).memoryPressureLevel, 1);
    assert.equal(computeMemoryPressureReport({ totalMb: 4000, brainMb: 0, osFreeMb: 8192 }).memoryPressureLevel, 2);
    assert.equal(computeMemoryPressureReport({ totalMb: 500, agyFamilyMb: 5000, osFreeMb: 8192 }).memoryPressureLevel, 2);
    assert.equal(computeMemoryPressureReport({ totalMb: 500, osFreeMb: 1200 }).memoryPressureLevel, 3);

    // 2) StorageGuard 5GB blindspot: 0 subagents & LS < 4GB, but brainMb >= 5GB triggers idle banner with full #109 payload
    const daemon = new PrismDaemon({
      rootDir: ROOT,
      storageGuardStatePath: path.join(tmpRoot, 'sg-state.json'),
      enableStorageGuardTimer: false,
      enableAutoUpdateTimer: false,
      silent: true,
    });
    let sentBannerExpr = '';
    daemon.sessions.set('ws://local-pressure', {
      scopeKey: 'local',
      session: {
        closed: false,
        send: async (_m, p) => {
          if (typeof p?.expression === 'string' && p.expression.includes('data-ag-cs-lang') && p.expression.length < 1500) {
            return { result: { value: 'zh-CN' } };
          }
          sentBannerExpr = p.expression;
          return { result: { value: { mounted: true } } };
        },
        evaluate: async () => ({ dismissed: true }),
      },
    });
    const mainId = makeGuid(901);
    fs.writeFileSync(path.join(convDir, `${mainId}.db`), 'main-ok');
    const notifyRes = await daemon._checkStorageGuardAndNotify({
      convDir,
      archiveDir,
      brainMb: 19700,
      brainCount: 85,
      osFreeMb: 3800,
      osTotalMb: 16384,
      agyFamilyMb: 2100,
      lsMemoryMb: 900,
      gomemlimitCurrent: '',
      summaries: new Map([[mainId, { title: 'Main', status: 'IDLE', lastModifiedMs: Date.now() - 10000 }]]),
      checkIdle: async () => ({ idle: true }),
    });
    assert.equal(notifyRes.shown, true);
    assert.equal(notifyRes.health.memoryPressureLevel, 1);
    assert.equal(notifyRes.health.brainMb, 19700);
    assert.equal(notifyRes.health.osFreeMb, 3800);
    assert.ok(sentBannerExpr.includes('19700'));
    assert.ok(sentBannerExpr.includes('"gomemlimitRecommended":"2GiB"'));

    // 3) gomemlimit-apply & memory-flush-cache via both executeRepoAction and handleDockAction
    const execCalls = [];
    const gmRes = await daemon.executeRepoAction({
      action: 'gomemlimit-apply',
      _testOverrides: {
        platform: 'win32',
        execAsync: async (file, args) => { execCalls.push([file, args]); return ''; },
        env: {},
      },
    });
    assert.equal(gmRes.ok, true);
    assert.equal(gmRes.action, 'gomemlimit-apply');
    assert.equal(gmRes.appliedValue, '2GiB');
    assert.equal(execCalls[0][0], 'reg.exe');

    let idleReleased = false;
    daemon.telemetrySubsystem.releaseIdle = (force) => { idleReleased = Boolean(force); return true; };
    const flushRes = await handleDockActions(
      'memory-flush-cache',
      {},
      {
        baseDir: ROOT,
        configDir: tmpRoot,
        ctx: { executeRepoAction: (req) => daemon.executeRepoAction(req) },
      }
    );
    assert.equal(flushRes.ok, true);
    assert.equal(flushRes.action, 'memory-flush-cache');
    assert.equal(flushRes.released, true);
    assert.equal(flushRes.releasedTelemetry, true);
    assert.equal(flushRes.busy, false);
    assert.equal(idleReleased, true);
    assert.ok(typeof flushRes.beforeMb === 'number' && flushRes.beforeMb > 0);
    assert.ok(typeof flushRes.afterMb === 'number' && flushRes.afterMb > 0);

    // Busy telemetry state must truthfully report busy=true & released=false
    daemon.telemetrySubsystem._telemetryInFlight = 1;
    daemon.telemetrySubsystem.releaseIdle = () => false;
    const busyFlushRes = await daemon.executeRepoAction({ action: 'memory-flush-cache' });
    assert.equal(busyFlushRes.released, false);
    assert.equal(busyFlushRes.busy, true);
    daemon.telemetrySubsystem._telemetryInFlight = 0;

    // Both storage-snooze and storage-guard-snooze route cleanly
    const snooze1 = await daemon.executeRepoAction({ action: 'storage-snooze', hours: 24 });
    const snooze2 = await daemon.executeRepoAction({ action: 'storage-guard-snooze', hours: 24 });
    assert.equal(snooze1.ok, true);
    assert.equal(snooze1.action, 'storage-snooze');
    assert.equal(snooze2.ok, true);
    assert.equal(snooze2.action, 'storage-guard-snooze');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Isolated agy.exe release via pure read-only metadata probe & hub_*.json refused cache', async () => {
  clearVerifiedRefusedHubCache();
  // 0) Static redline assertions on archive-storage-probe.mjs (0 file handles / renames / state.vscdb)
  const probeSrc = fs.readFileSync(path.join(ROOT, 'sidecars/daemon/archive-storage-probe.mjs'), 'utf8');
  assert.equal(/\b(?:openSync|renameSync|writeFileSync|unlinkSync|DatabaseSync)\b/.test(probeSrc), false);
  assert.equal(/state\.vscdb/i.test(probeSrc), false);

  const tmpRoot = mkTmp('prism-agy-storage-probe-');
  let liveHubSrv = null;
  let closedHubSrv = null;
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const daemonDir = path.join(baseDir, 'daemon');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(daemonDir, { recursive: true });

    const missingLock = path.join(tmpRoot, 'missing-lockfile');
    const agyOnlyCsv = [
      '"agy.exe","4196","Console","1","102,400 K","Unknown","HOST\\User","0:00:05","N/A"',
      '"agy.exe","21164","Console","1","98,200 K","Unknown","HOST\\User","0:00:04","N/A"',
    ].join('\r\n');
    const baseGateOpts = {
      hostPid: 999999,
      cdpPort: 59999,
      lockfilePath: missingLock,
      tasklistCsv: agyOnlyCsv,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeCdpPortFn: async () => ({ status: 'refused' }),
      probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
    };

    // 1) Injected probe returning busy:false clears isolated agy.exe
    const injectedClear = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      probeStorageBusyFn: async () => ({ busy: false, reason: 'clear' }),
    });
    assert.equal(injectedClear.running, false);
    assert.equal(injectedClear.blockers.length, 0);
    assert.equal(injectedClear.ignoredAcp.length, 2);
    assert.ok(injectedClear.ignoredAcp.every((item) => item.isolatedNoStorageLock === true));

    // 2) Real clean temp directory (old .db + old convDir mtime >12s + stale hub_*.json with dead port) clears agy.exe
    const oldDb = path.join(convDir, `${makeGuid(1)}.db`);
    fs.writeFileSync(oldDb, 'old-db');
    const oldTime = new Date(Date.now() - 600_000);
    fs.utimesSync(oldDb, oldTime, oldTime);
    fs.utimesSync(convDir, oldTime, oldTime);

    closedHubSrv = net.createServer((s) => s.end());
    await new Promise((resolve) => closedHubSrv.listen(0, '127.0.0.1', resolve));
    const deadPort = closedHubSrv.address().port;
    await new Promise((resolve) => closedHubSrv.close(resolve));
    closedHubSrv = null;

    const staleHubPath = path.join(daemonDir, 'hub_stale.json');
    fs.writeFileSync(staleHubPath, JSON.stringify({ pid: 77777, httpsPort: deadPort, httpPort: deadPort }), 'utf8');
    fs.utimesSync(staleHubPath, oldTime, oldTime);

    const realCleanGate = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      killFn: (pid) => {
        if (pid === 77777) return true; // simulate PID reuse by unrelated OS process
        const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e;
      },
    });
    assert.equal(realCleanGate.running, false, 'Stale hub_*.json with ECONNREFUSED port must NOT falsely block');
    assert.equal(realCleanGate.blockers.length, 0);
    assert.equal(realCleanGate.ignoredAcp.length, 2);

    // 3) Missing or non-existent convDir must fail-closed
    const missingConvGate = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir: '',
    });
    assert.equal(missingConvGate.running, true);
    assert.equal(missingConvGate.blockers.length, 2);
    const nonExistentProbe = await probeWindowsStorageBusyAsync(path.join(tmpRoot, 'does-not-exist', 'conversations'));
    assert.equal(nonExistentProbe.busy, true);
    assert.equal(nonExistentProbe.reason, 'invalid-or-missing-dir');

    // 4) Recent (<12s) metadata files in baseDir must fail-closed with recent-metadata-write
    const metaFiles = [
      'conversation_summaries.db',
      'conversation_summaries.db-wal',
      'conversation_summaries.db-shm',
      'agyhub_summaries_proto.pb',
      'antigravity_state.pbtxt',
    ];
    for (const metaName of metaFiles) {
      const metaPath = path.join(baseDir, metaName);
      fs.writeFileSync(metaPath, `active-${metaName}`);
      const metaGate = await evaluateWindowsHostExitGateAsync({ ...baseGateOpts, convDir });
      assert.equal(metaGate.running, true, `${metaName} recent write must block`);
      assert.equal(metaGate.blockers.length, 2);
      assert.equal(metaGate.blockers[0].reason, 'recent-metadata-write');
      fs.unlinkSync(metaPath);
    }

    // 4b) Recent (<12s) new .db, .db-wal, convDir mtime, and future clock-skew mtime must fail-closed with recent-conv-write / recent-metadata-write
    const freshDbPath = path.join(convDir, `${makeGuid(2)}.db`);
    fs.writeFileSync(freshDbPath, 'fresh-db');
    fs.utimesSync(convDir, oldTime, oldTime); // isolate file-level mtime check from dir mtime
    const freshConvProbe = probeWindowsStorageBusySync(convDir);
    assert.equal(freshConvProbe.busy, true);
    assert.equal(freshConvProbe.reason, 'recent-conv-write');
    fs.unlinkSync(freshDbPath);
    fs.utimesSync(convDir, oldTime, oldTime);

    const freshConvWal = path.join(convDir, `${makeGuid(1)}.db-wal`);
    fs.writeFileSync(freshConvWal, 'wal-data');
    fs.utimesSync(convDir, oldTime, oldTime);
    const convWalProbe = probeWindowsStorageBusySync(convDir);
    assert.equal(convWalProbe.busy, true);
    assert.equal(convWalProbe.reason, 'recent-conv-write');
    fs.unlinkSync(freshConvWal);

    // convDir itself recently touched (e.g. file deletion/rename inside convDir) must block even if .db files are old
    fs.utimesSync(convDir, new Date(), new Date());
    const convDirTouchProbe = probeWindowsStorageBusySync(convDir);
    assert.equal(convDirTouchProbe.busy, true);
    assert.equal(convDirTouchProbe.reason, 'recent-conv-write');
    fs.utimesSync(convDir, oldTime, oldTime);

    // Future clock skew on base metadata file must fail-closed
    const futureMeta = path.join(baseDir, 'conversation_summaries.db');
    fs.writeFileSync(futureMeta, 'future-skew');
    const futureTime = new Date(Date.now() + 30_000);
    fs.utimesSync(futureMeta, futureTime, futureTime);
    const futureProbe = probeWindowsStorageBusySync(convDir);
    assert.equal(futureProbe.busy, true);
    assert.equal(futureProbe.reason, 'recent-metadata-write');
    fs.unlinkSync(futureMeta);

    // 4c) Symlink baseDir/convDir or metadata file must fail-closed (via pure mock fsImpl)
    const symlinkProbe = probeWindowsStorageBusySync(convDir, {
      fsImpl: {
        lstatSync: () => ({ isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false, mtimeMs: oldTime.getTime() }),
        readdirSync: () => [],
        readFileSync: () => '',
      },
    });
    assert.equal(symlinkProbe.busy, true);
    assert.equal(symlinkProbe.reason, 'invalid-or-missing-dir');

    const symlinkMetaProbe = probeWindowsStorageBusySync(convDir, {
      fsImpl: {
        lstatSync: (p) => {
          if (path.basename(p) === 'conversation_summaries.db') {
            return { isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false, mtimeMs: oldTime.getTime() };
          }
          if (p === path.resolve(convDir) || p === path.dirname(path.resolve(convDir))) {
            return { isSymbolicLink: () => false, isDirectory: () => true, isFile: () => false, mtimeMs: oldTime.getTime() };
          }
          const e = new Error('ENOENT'); e.code = 'ENOENT'; throw e;
        },
        readdirSync: () => [],
        readFileSync: () => '',
      },
    });
    assert.equal(symlinkMetaProbe.busy, true);
    assert.equal(symlinkMetaProbe.reason, 'symlink-storage-file');

    // 5) P2 hub_*.json read-only refused cache: Async records refused dead port -> Sync hits cache -> mtime change invalidates
    clearVerifiedRefusedHubCache();
    const recentHubTime = new Date(Date.now() - 3600_000); // 1h ago (inside 12h hubRecentSyncMs window)
    fs.utimesSync(staleHubPath, recentHubTime, recentHubTime);
    const livePidKill = (pid) => {
      if (pid === 77777) return true;
      const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e;
    };
    const asyncCachedPass = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      killFn: livePidKill,
    });
    assert.equal(asyncCachedPass.running, false);

    const syncCacheHit = evaluateWindowsHostExitGateSync({
      ...baseGateOpts,
      cdpAlreadyRefused: true,
      convDir,
      killFn: livePidKill,
    });
    assert.equal(syncCacheHit.running, false, 'Sync gate must reuse verified refused hub_*.json cache within 60s');
    assert.equal(syncCacheHit.ignoredAcp.length, 2);

    // Changing hub_*.json mtime invalidates cache key -> Sync falls back to fail-closed
    const newerHubTime = new Date(Date.now() - 1800_000);
    fs.utimesSync(staleHubPath, newerHubTime, newerHubTime);
    const syncAfterMtimeChange = evaluateWindowsHostExitGateSync({
      ...baseGateOpts,
      cdpAlreadyRefused: true,
      convDir,
      killFn: livePidKill,
    });
    assert.equal(syncAfterMtimeChange.running, true);
    assert.equal(syncAfterMtimeChange.blockers[0].reason, 'hub-pid-recent-alive');

    // Re-populate cache via Async, then explicit clearVerifiedRefusedHubCache() invalidates Sync hit
    await evaluateWindowsHostExitGateAsync({ ...baseGateOpts, convDir, killFn: livePidKill });
    clearVerifiedRefusedHubCache();
    const syncAfterClear = evaluateWindowsHostExitGateSync({
      ...baseGateOpts,
      cdpAlreadyRefused: true,
      convDir,
      killFn: livePidKill,
    });
    assert.equal(syncAfterClear.running, true);
    assert.equal(syncAfterClear.blockers[0].reason, 'hub-pid-recent-alive');
    fs.utimesSync(staleHubPath, oldTime, oldTime);

    // 6) Injected probe error (EBUSY) must fail-closed
    const lockedGate = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      probeStorageBusyFn: async () => ({ busy: true, reason: 'file-lock-busy' }),
    });
    assert.equal(lockedGate.running, true);
    assert.equal(lockedGate.blockers.length, 2);
    assert.equal(lockedGate.blockers[0].reason, 'file-lock-busy');

    // 7) Live hub_*.json listening on 127.0.0.1 must fail-closed
    liveHubSrv = net.createServer((s) => s.end());
    await new Promise((resolve) => liveHubSrv.listen(0, '127.0.0.1', resolve));
    const livePort = liveHubSrv.address().port;
    const liveHubPath = path.join(daemonDir, 'hub_live.json');
    fs.writeFileSync(liveHubPath, JSON.stringify({ pid: 88888, httpsPort: livePort }), 'utf8');
    const liveHubGate = await evaluateWindowsHostExitGateAsync({
      ...baseGateOpts,
      convDir,
      killFn: (pid) => {
        if (pid === 88888) return true;
        const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e;
      },
    });
    assert.equal(liveHubGate.running, true);
    assert.equal(liveHubGate.blockers.length, 2);
    assert.equal(liveHubGate.blockers[0].reason, 'hub-alive');
  } finally {
    clearVerifiedRefusedHubCache();
    if (liveHubSrv) try { liveHubSrv.close(); } catch {}
    if (closedHubSrv) try { closedHubSrv.close(); } catch {}
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Settle storage drift guard aborts with HOST_RESTARTED_DURING_SETTLE when metadata or .db mutates mid-settle', async () => {
  const tmpRoot = mkTmp('prism-settle-drift-');
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const archiveDir = path.join(baseDir, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    const oldTime = new Date(Date.now() - 5 * 3600_000);
    const mainId = makeGuid(10);
    const subId = makeGuid(11);
    const subDbPath = path.join(convDir, `${subId}.db`);
    fs.writeFileSync(path.join(convDir, `${mainId}.db`), 'main-db');
    fs.writeFileSync(subDbPath, 'sub-db-v1');
    fs.utimesSync(path.join(convDir, `${mainId}.db`), oldTime, oldTime);
    fs.utimesSync(subDbPath, oldTime, oldTime);
    fs.utimesSync(convDir, oldTime, oldTime);
    arch.saveCatalogIndex(archiveDir, {
      [mainId]: { summary: 'Main', status: 'IDLE', lastModifiedTime: oldTime.toISOString() },
      [subId]: { summary: 'Sub', status: 'IDLE', parentConversationId: mainId, lastModifiedTime: oldTime.toISOString() },
    });

    // Case A: conversation_summaries.db-wal appears/mutates during settle-1 sleep
    let archiveCallsA = 0;
    const walPath = path.join(baseDir, 'conversation_summaries.db-wal');
    const resWalDrift = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 100,
        recheckGapMs: 50,
      },
      {
        platform: 'win32',
        evaluateExitGate: async () => ({
          running: false,
          blockers: [],
          ignoredAcp: [{ imageName: 'agy.exe', pid: 4196, isolatedNoStorageLock: true }],
          ignoredSidecars: [],
        }),
        sleep: async (ms) => {
          if (ms === 100 && !fs.existsSync(walPath)) {
            fs.writeFileSync(walPath, 'new-wal-activity');
          }
        },
        archiveFn: () => {
          archiveCallsA += 1;
          return { ok: true, movedCount: 1 };
        },
      }
    );
    assert.equal(resWalDrift.ok, false);
    assert.equal(resWalDrift.code, 'HOST_RESTARTED_DURING_SETTLE');
    assert.equal(resWalDrift.relaunched, false);
    assert.equal(archiveCallsA, 0, 'archiveConversations must NOT run after settle-1 storage drift');
    assert.equal(fs.existsSync(subDbPath), true, 'Original .db must remain untouched on disk');
    const traceA = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(traceA.includes('settle-1-storage-drift'));
    fs.unlinkSync(walPath);

    // Case B: convDir *.db mtime/size changes during recheckGapMs (settle-2)
    let archiveCallsB = 0;
    const resConvDbDrift = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 100,
        recheckGapMs: 50,
      },
      {
        platform: 'win32',
        evaluateExitGate: async () => ({
          running: false,
          blockers: [],
          ignoredAcp: [{ imageName: 'agy.exe', pid: 4196, isolatedNoStorageLock: true }],
          ignoredSidecars: [],
        }),
        sleep: async (ms) => {
          if (ms === 50) {
            fs.writeFileSync(subDbPath, 'sub-db-mutated-size-changed');
          }
        },
        archiveFn: () => {
          archiveCallsB += 1;
          return { ok: true, movedCount: 1 };
        },
      }
    );
    assert.equal(resConvDbDrift.ok, false);
    assert.equal(resConvDbDrift.code, 'HOST_RESTARTED_DURING_SETTLE');
    assert.equal(resConvDbDrift.relaunched, false);
    assert.equal(archiveCallsB, 0, 'archiveConversations must NOT run after settle-2 storage drift');
    assert.equal(fs.readFileSync(subDbPath, 'utf8'), 'sub-db-mutated-size-changed');
    const traceB = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(traceB.includes('settle-2-storage-drift'));
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('HOST_EXIT_TIMEOUT empty-desktop rescue relaunches host only when Antigravity desktop window is truly absent and lockfile released', async () => {
  const tmpRoot = mkTmp('prism-timeout-rescue-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const archiveDir = path.join(tmpRoot, 'conversations_archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    // 1) Empty desktop (allWindowless=true, blocked by agy.exe) -> relaunches host & writes sanitized blockers
    let rescueLaunchCalls = 0;
    const rescueRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        gracefulQuit: true,
        relaunch: true,
        waitExitTimeoutMs: 500,
        pollMs: 50,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        requestGracefulQuit: async () => true,
        evaluateExitGate: async () => ({
          running: true,
          blockers: [{ imageName: 'agy.exe', pid: 4196, reason: 'hub-alive', windowTitle: 'C:\\Users\\Secret\\Path' }],
          ignoredAcp: [],
          ignoredSidecars: [],
          signals: { allWindowless: true, hostPidStatus: 'knownExited' },
        }),
        launchHost: async (exe, args) => {
          rescueLaunchCalls += 1;
          assert.equal(exe, 'C:\\Antigravity\\Antigravity.exe');
          assert.deepEqual(args, ['--remote-debugging-port=0']);
          return true;
        },
      }
    );
    assert.equal(rescueRes.ok, false);
    assert.equal(rescueRes.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(rescueRes.relaunched, true);
    assert.equal(rescueLaunchCalls, 1);

    const diskResult = arch.readLastArchiveResult(archiveDir);
    assert.equal(diskResult.relaunched, true);
    assert.equal(diskResult.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(diskResult.blockers.length, 1);
    assert.equal(diskResult.blockers[0].imageName, 'agy.exe');
    assert.equal(diskResult.blockers[0].pid, 4196);
    assert.equal(diskResult.blockers[0].reason, 'hub-alive');
    assert.equal(diskResult.blockers[0].windowTitle, undefined, 'Sanitized blocker summary must omit raw windowTitle');
    assert.equal(diskResult.blockers[0].hasWindowTitle, true);
    const traceText = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(traceText.includes('HOST_EXIT_TIMEOUT_RELAUNCH'));

    // 2) Windowed Antigravity.exe still alive -> MUST NOT relaunch
    let blockedLaunchCalls = 0;
    const stillOpenRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        gracefulQuit: true,
        relaunch: true,
        waitExitTimeoutMs: 500,
        pollMs: 50,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        requestGracefulQuit: async () => true,
        evaluateExitGate: async () => ({
          running: true,
          blockers: [{ imageName: 'Antigravity.exe', pid: 5512, windowTitle: 'Workspace - Antigravity' }],
          ignoredAcp: [],
          ignoredSidecars: [],
          signals: { allWindowless: false, hostPidStatus: 'knownExited' },
        }),
        launchHost: async () => {
          blockedLaunchCalls += 1;
          return true;
        },
      }
    );
    assert.equal(stillOpenRes.ok, false);
    assert.equal(stillOpenRes.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(stillOpenRes.relaunched, false);
    assert.equal(blockedLaunchCalls, 0);

    // 3) Empty desktop (allWindowless=true) BUT lockfile NOT released (early startup 0-2s before window title appears) -> MUST NOT relaunch
    const activeLockfile = path.join(tmpRoot, 'lockfile');
    fs.writeFileSync(activeLockfile, '');
    let lockHeldLaunchCalls = 0;
    const lockHeldCustomRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        lockfilePath: activeLockfile,
        gracefulQuit: true,
        relaunch: true,
        waitExitTimeoutMs: 500,
        pollMs: 50,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        requestGracefulQuit: async () => true,
        probeLockfileFn: () => ({ released: false, existed: true, status: 'present-not-exclusive' }),
        evaluateExitGate: async () => ({
          running: true,
          blockers: [{ imageName: 'agy.exe', pid: 4196, reason: 'hub-alive' }],
          ignoredAcp: [],
          ignoredSidecars: [],
          signals: { allWindowless: true, hostPidStatus: 'knownExited', lockfileReleased: false },
        }),
        launchHost: async () => {
          lockHeldLaunchCalls += 1;
          return true;
        },
      }
    );
    assert.equal(lockHeldCustomRes.ok, false);
    assert.equal(lockHeldCustomRes.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(lockHeldCustomRes.relaunched, false);
    assert.equal(lockHeldLaunchCalls, 0);

    // 3b) Real non-custom gate with windowless Antigravity.exe + real lockfile on disk -> MUST NOT relaunch
    const windowlessCsv = '"Antigravity.exe","5512","Console","1","120,000 K","Unknown","HOST\\User","0:00:01","N/A"';
    const lockHeldRealRes = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        hostPid: 999999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        lockfilePath: activeLockfile,
        gracefulQuit: true,
        relaunch: true,
        waitExitTimeoutMs: 500,
        pollMs: 50,
        settleMs: 0,
        recheckGapMs: 0,
      },
      {
        platform: 'win32',
        sleep: async () => {},
        requestGracefulQuit: async () => true,
        tasklistCsv: windowlessCsv,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        launchHost: async () => {
          lockHeldLaunchCalls += 1;
          return true;
        },
      }
    );
    assert.equal(lockHeldRealRes.ok, false);
    assert.equal(lockHeldRealRes.code, 'HOST_EXIT_TIMEOUT');
    assert.equal(lockHeldRealRes.relaunched, false);
    assert.equal(lockHeldLaunchCalls, 0);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('hasSymlinkInChainSync and assertChainNoSymlinkSync exempt verified Darwin /var & /tmp symlinks only on darwin', () => {
  const { hasSymlinkInChainSync } = require('../src/platform/run-in-bg-recovery.cjs');
  const makeMockFs = ({ links = new Map(), dirs = new Set(), files = new Set(), throwReadlink = new Set() } = {}) => ({
    lstatSync(p) {
      if (links.has(p)) return { isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false };
      if (dirs.has(p)) return { isSymbolicLink: () => false, isDirectory: () => true, isFile: () => false };
      if (files.has(p)) return { isSymbolicLink: () => false, isDirectory: () => false, isFile: () => true };
      const err = new Error(`ENOENT: ${p}`);
      err.code = 'ENOENT';
      throw err;
    },
    readlinkSync(p) {
      if (throwReadlink.has(p)) throw new Error(`EINVAL: ${p}`);
      if (links.has(p)) return links.get(p);
      throw new Error(`EINVAL: ${p}`);
    },
  });

  const darwinFs = makeMockFs({
    links: new Map([
      ['/var', 'private/var'],
      ['/tmp', '/private/tmp'],
      ['/var/folders/user-evil-link', '/etc'],
      ['/tmp/user-evil-link', '/etc'],
    ]),
    dirs: new Set(['/var/folders', '/var/folders/xx', '/tmp/prism']),
    files: new Set(['/var/folders/xx/app_storage.json', '/tmp/prism/.pending-restore-run-in-bg.json']),
  });

  // 1) Verified Darwin system root /var & /tmp allowed on darwin (both relative and absolute private/* targets)
  assert.equal(hasSymlinkInChainSync('/var/folders/xx/app_storage.json', { platform: 'darwin', fsImpl: darwinFs }), false);
  assert.equal(hasSymlinkInChainSync('/tmp/prism/.pending-restore-run-in-bg.json', { platform: 'darwin', fsImpl: darwinFs }), false);
  assert.doesNotThrow(() => assertChainNoSymlinkSync('/var/folders/xx/brain/id1', 'brain source', { platform: 'darwin', fsImpl: darwinFs }));
  assert.doesNotThrow(() => assertChainNoSymlinkSync('/tmp/prism/brain/id1', 'brain destination', { platform: 'darwin', fsImpl: darwinFs }));

  const absVarFs = makeMockFs({
    links: new Map([['/var', '/private/var'], ['/tmp', 'private/tmp']]),
    dirs: new Set(['/var/folders', '/tmp/sub']),
  });
  assert.equal(hasSymlinkInChainSync('/var/folders/file.json', { platform: 'darwin', fsImpl: absVarFs }), false);
  assert.equal(hasSymlinkInChainSync('/tmp/sub/file.json', { platform: 'darwin', fsImpl: absVarFs }), false);

  // 2) Nested non-system user symlinks under /var/folders or /tmp MUST still be rejected on darwin
  assert.equal(hasSymlinkInChainSync('/var/folders/user-evil-link/app_storage.json', { platform: 'darwin', fsImpl: darwinFs }), true);
  assert.equal(hasSymlinkInChainSync('/tmp/user-evil-link/marker.json', { platform: 'darwin', fsImpl: darwinFs }), true);
  assert.throws(
    () => assertChainNoSymlinkSync('/var/folders/user-evil-link/id1', 'brain source', { platform: 'darwin', fsImpl: darwinFs }),
    /Refusing symlink in brain source: \/var\/folders\/user-evil-link/
  );

  // 3) Spoofed /var or /tmp target or readlink failure MUST be rejected even on darwin
  const spoofFs = makeMockFs({
    links: new Map([['/var', '/attacker/var'], ['/tmp', '/attacker/tmp']]),
    dirs: new Set(['/var/folders', '/tmp/prism']),
  });
  assert.equal(hasSymlinkInChainSync('/var/folders/file.json', { platform: 'darwin', fsImpl: spoofFs }), true);
  assert.equal(hasSymlinkInChainSync('/tmp/prism/file.json', { platform: 'darwin', fsImpl: spoofFs }), true);
  assert.throws(() => assertChainNoSymlinkSync('/var/folders/id1', 'brain source', { platform: 'darwin', fsImpl: spoofFs }), /Refusing symlink/);

  const brokenReadlinkFs = makeMockFs({
    links: new Map([['/var', 'private/var']]),
    throwReadlink: new Set(['/var']),
  });
  assert.equal(hasSymlinkInChainSync('/var/folders/file.json', { platform: 'darwin', fsImpl: brokenReadlinkFs }), true);

  // 4) Windows & Linux MUST NEVER exempt /var or /tmp symlinks
  const { isDarwinSystemRootSymlink } = require('../src/utils/fs-atomic.cjs');
  assert.equal(isDarwinSystemRootSymlink('/var', { platform: 'win32', fsImpl: darwinFs }), false);
  assert.equal(isDarwinSystemRootSymlink('/var', { platform: 'linux', fsImpl: darwinFs }), false);
  assert.equal(isDarwinSystemRootSymlink('/tmp', { platform: 'win32', fsImpl: darwinFs }), false);
  assert.equal(isDarwinSystemRootSymlink('/tmp', { platform: 'linux', fsImpl: darwinFs }), false);

  assert.equal(hasSymlinkInChainSync('/var/folders/xx/app_storage.json', { platform: 'linux', fsImpl: darwinFs }), true);
  assert.equal(hasSymlinkInChainSync('/tmp/prism/.pending-restore-run-in-bg.json', { platform: 'linux', fsImpl: darwinFs }), true);
  assert.throws(
    () => assertChainNoSymlinkSync('/var/folders/xx/id1', 'brain source', { platform: 'linux', fsImpl: darwinFs }),
    /Refusing symlink in brain source: \/var/
  );

  const winVarFs = makeMockFs({
    links: new Map([
      [path.resolve('/var'), 'private/var'],
      [path.resolve('/tmp'), '/private/tmp'],
    ]),
  });
  assert.equal(hasSymlinkInChainSync(path.resolve('/var/folders/xx/app_storage.json'), { platform: 'win32', fsImpl: winVarFs }), true);
  assert.equal(hasSymlinkInChainSync(path.resolve('/tmp/prism/.pending-restore-run-in-bg.json'), { platform: 'win32', fsImpl: winVarFs }), true);
  assert.throws(
    () => assertChainNoSymlinkSync(path.resolve('/var/folders/xx/id1'), 'brain source', { platform: 'win32', fsImpl: winVarFs }),
    /Refusing symlink in brain source:/
  );
});

test('Real fs.renameSync multi-file archive/restore does NOT self-trigger recent-conv-write and successfully relaunches with persistent agy.exe', async () => {
  clearVerifiedRefusedHubCache();
  const tmpRoot = mkTmp('prism-real-rename-relaunch-');
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const brainDir = path.join(baseDir, 'brain');
    const archiveDir = path.join(baseDir, 'conversations_archive');
    const lockfilePath = path.join(tmpRoot, 'antigravity.lockfile');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });
    fs.writeFileSync(lockfilePath, '');

    const now = Date.now();
    const oldSubTime = new Date(now - 24 * 3600_000);
    const keepMainTime = new Date(now - 60_000);
    const baseOldTime = new Date(now - 600_000);

    const summariesDbPath = path.join(baseDir, 'conversation_summaries.db');
    fs.writeFileSync(summariesDbPath, 'summaries-old');
    fs.utimesSync(summariesDbPath, baseOldTime, baseOldTime);

    const keepMainId = makeGuid(700);
    const subIds = [makeGuid(701), makeGuid(702), makeGuid(703)];
    fs.writeFileSync(path.join(convDir, `${keepMainId}.db`), 'keep-main-db');
    fs.utimesSync(path.join(convDir, `${keepMainId}.db`), keepMainTime, keepMainTime);

    const catalog = {
      [keepMainId]: { summary: 'Keep Main', status: 'IDLE', lastModifiedTime: keepMainTime.toISOString() },
    };
    for (const sid of subIds) {
      const dbPath = path.join(convDir, `${sid}.db`);
      fs.writeFileSync(dbPath, `sub-payload-${sid}`);
      fs.utimesSync(dbPath, oldSubTime, oldSubTime);
      const bDir = path.join(brainDir, sid);
      fs.mkdirSync(bDir, { recursive: true });
      fs.writeFileSync(path.join(bDir, 'notes.md'), `brain-${sid}`);
      catalog[sid] = {
        summary: `Sub ${sid}`,
        status: 'IDLE',
        parentConversationId: keepMainId,
        lastModifiedTime: oldSubTime.toISOString(),
      };
    }
    arch.saveCatalogIndex(archiveDir, catalog);
    fs.utimesSync(convDir, baseOldTime, baseOldTime);

    const agyOnlyCsv = '"agy.exe","42680","Console","1","102,400 K","Unknown","HOST\\\\User","0:00:05","N/A"';
    const withHostCsv = `"Antigravity.exe","5512","Console","1","220,000 K","Running","HOST\\\\User","0:00:25","Workspace - Antigravity"\r\n${agyOnlyCsv}`;
    let hostRunning = true;
    let launchCalls = 0;

    const hooks = {
      platform: 'win32',
      lockfilePath,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeCdpPortFn: async () => ({ status: hostRunning ? 'connected' : 'refused' }),
      requestGracefulQuit: async () => {
        hostRunning = false;
        try { if (fs.existsSync(lockfilePath)) fs.unlinkSync(lockfilePath); } catch {}
        return true;
      },
      launchHost: async (exe, args) => {
        launchCalls += 1;
        assert.equal(exe, 'C:\\Antigravity\\Antigravity.exe');
        assert.deepEqual(args, ['--remote-debugging-port=0']);
        return true;
      },
    };
    Object.defineProperty(hooks, 'tasklistCsv', {
      enumerable: true,
      get: () => (hostRunning ? withHostCsv : agyOnlyCsv),
    });

    const res = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        gracefulQuit: true,
        relaunch: true,
        settleMs: 10,
        recheckGapMs: 5,
        relaunchDelayMs: 5,
      },
      hooks
    );

    assert.equal(res.ok, true, `Expected ok:true, got ${JSON.stringify(res)}`);
    assert.equal(res.movedCount, 3);
    assert.equal(res.movedBrainCount, 3);
    assert.equal(res.relaunched, true);
    assert.equal(launchCalls, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${keepMainId}.db`)), true);
    assert.ok(Date.now() - fs.lstatSync(convDir).mtimeMs < 10_000, 'convDir mtimeMs must genuinely reflect real fs.renameSync');
    for (const sid of subIds) {
      assert.equal(fs.existsSync(path.join(convDir, `${sid}.db`)), false);
      assert.equal(fs.existsSync(path.join(res.batchDir, `${sid}.db`)), true);
      assert.equal(fs.existsSync(path.join(res.batchDir, 'brain', sid, 'notes.md')), true);
    }

    // Restore-and-restart in a subsequent quiet window must also bypass its own fs.renameSync convDir mtime churn and relaunch
    fs.utimesSync(convDir, baseOldTime, baseOldTime);
    hostRunning = true;
    fs.writeFileSync(lockfilePath, '');
    const restoreRes = await arch.executeArchiveTaskSequence(
      {
        action: 'restore-and-restart',
        convDir,
        archiveDir,
        brainDir,
        batchName: res.batchName,
        hostPid: 999999,
        cdpPort: 59999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        gracefulQuit: true,
        relaunch: true,
        settleMs: 10,
        recheckGapMs: 5,
        relaunchDelayMs: 5,
      },
      hooks
    );
    assert.equal(restoreRes.ok, true, `Expected restore ok:true, got ${JSON.stringify(restoreRes)}`);
    assert.equal(restoreRes.restoredCount, 3);
    assert.equal(restoreRes.restoredBrainCount, 3);
    assert.equal(restoreRes.relaunched, true);
    assert.equal(launchCalls, 2);
    assert.ok(Date.now() - fs.lstatSync(convDir).mtimeMs < 10_000, 'convDir mtimeMs must genuinely reflect restore fs.renameSync');

    // Direct check: ignoreFileNames skips recent-conv-write for freshly restored files while keeping symlink & other-file checks strict
    const restoredFreshName = `${subIds[0]}.db`;
    fs.utimesSync(path.join(convDir, restoredFreshName), new Date(), new Date());
    assert.equal(
      probeWindowsStorageBusySync(convDir, { ignoreConvDirSelfMtime: true }).reason,
      'recent-conv-write'
    );
    assert.equal(
      probeWindowsStorageBusySync(convDir, {
        ignoreConvDirSelfMtime: true,
        ignoreFileNames: [restoredFreshName],
      }).busy,
      false
    );
    const otherFreshName = `${subIds[1]}.db`;
    fs.utimesSync(path.join(convDir, otherFreshName), new Date(), new Date());
    assert.equal(
      probeWindowsStorageBusySync(convDir, {
        ignoreConvDirSelfMtime: true,
        ignoreFileNames: [restoredFreshName],
      }).reason,
      'recent-conv-write'
    );
  } finally {
    clearVerifiedRefusedHubCache();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Mid-archive external write to conversation_summaries.db-wal triggers immediate fail-closed abort (LANGUAGE_SERVER_RUNNING)', async () => {
  clearVerifiedRefusedHubCache();
  const tmpRoot = mkTmp('prism-mid-archive-wal-abort-');
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const brainDir = path.join(baseDir, 'brain');
    const archiveDir = path.join(baseDir, 'conversations_archive');
    const missingLock = path.join(tmpRoot, 'missing.lockfile');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    const now = Date.now();
    const oldSubTime = new Date(now - 24 * 3600_000);
    const keepMainTime = new Date(now - 60_000);
    const baseOldTime = new Date(now - 600_000);

    const summariesDbPath = path.join(baseDir, 'conversation_summaries.db');
    fs.writeFileSync(summariesDbPath, 'summaries-old');
    fs.utimesSync(summariesDbPath, baseOldTime, baseOldTime);

    const keepMainId = makeGuid(710);
    const subIds = [makeGuid(711), makeGuid(712), makeGuid(713)];
    fs.writeFileSync(path.join(convDir, `${keepMainId}.db`), 'keep-main-db');
    fs.utimesSync(path.join(convDir, `${keepMainId}.db`), keepMainTime, keepMainTime);

    const catalog = {
      [keepMainId]: { summary: 'Keep Main', status: 'IDLE', lastModifiedTime: keepMainTime.toISOString() },
    };
    for (const sid of subIds) {
      const dbPath = path.join(convDir, `${sid}.db`);
      fs.writeFileSync(dbPath, `sub-payload-${sid}`);
      fs.utimesSync(dbPath, oldSubTime, oldSubTime);
      fs.mkdirSync(path.join(brainDir, sid), { recursive: true });
      fs.writeFileSync(path.join(brainDir, sid, 'notes.md'), `brain-${sid}`);
      catalog[sid] = {
        summary: `Sub ${sid}`,
        status: 'IDLE',
        parentConversationId: keepMainId,
        lastModifiedTime: oldSubTime.toISOString(),
      };
    }
    arch.saveCatalogIndex(archiveDir, catalog);
    fs.utimesSync(convDir, baseOldTime, baseOldTime);

    const agyOnlyCsv = '"agy.exe","42680","Console","1","102,400 K","Unknown","HOST\\\\User","0:00:05","N/A"';
    const walPath = path.join(baseDir, 'conversation_summaries.db-wal');

    const res = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 10,
        recheckGapMs: 5,
      },
      {
        platform: 'win32',
        lockfilePath: missingLock,
        tasklistCsv: agyOnlyCsv,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        archiveFn: (opts) => {
          const realCheck = opts.checkRunning;
          assert.equal(realCheck.__allowLoopThrottle, true);
          let calls = 0;
          const wrappedCheck = () => {
            calls += 1;
            if (calls === 2) {
              const firstItemOk = realCheck();
              Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 520);
              return firstItemOk;
            }
            if (calls === 3) {
              fs.writeFileSync(walPath, 'external-mid-archive-wal-activity');
            }
            return realCheck();
          };
          wrappedCheck.__allowLoopThrottle = realCheck.__allowLoopThrottle;
          return arch.archiveConversations({ ...opts, checkRunning: wrappedCheck });
        },
      }
    );

    assert.equal(res.ok, false);
    assert.equal(res.code, 'LANGUAGE_SERVER_RUNNING');
    assert.equal(res.movedCount, 1);
    assert.equal(res.relaunched, false);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds[1]}.db`)), true);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds[2]}.db`)), true);
  } finally {
    clearVerifiedRefusedHubCache();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Mid-archive unknown agy.exe PID 99999 triggers immediate fail-closed abort and MID_ARCHIVE_ABSENT_RELAUNCH when desktop is absent', async () => {
  clearVerifiedRefusedHubCache();
  const tmpRoot = mkTmp('prism-mid-archive-rogue-agy-');
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const brainDir = path.join(baseDir, 'brain');
    const archiveDir = path.join(baseDir, 'conversations_archive');
    const lockfilePath = path.join(tmpRoot, 'antigravity.lockfile');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(brainDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });
    fs.writeFileSync(lockfilePath, '');

    const now = Date.now();
    const oldSubTime = new Date(now - 24 * 3600_000);
    const keepMainTime = new Date(now - 60_000);
    const baseOldTime = new Date(now - 600_000);

    const summariesDbPath = path.join(baseDir, 'conversation_summaries.db');
    fs.writeFileSync(summariesDbPath, 'summaries-old');
    fs.utimesSync(summariesDbPath, baseOldTime, baseOldTime);

    const keepMainId = makeGuid(720);
    const subIds = [makeGuid(721), makeGuid(722), makeGuid(723)];
    fs.writeFileSync(path.join(convDir, `${keepMainId}.db`), 'keep-main-db');
    fs.utimesSync(path.join(convDir, `${keepMainId}.db`), keepMainTime, keepMainTime);

    const catalog = {
      [keepMainId]: { summary: 'Keep Main', status: 'IDLE', lastModifiedTime: keepMainTime.toISOString() },
    };
    for (const sid of subIds) {
      const dbPath = path.join(convDir, `${sid}.db`);
      fs.writeFileSync(dbPath, `sub-payload-${sid}`);
      fs.utimesSync(dbPath, oldSubTime, oldSubTime);
      fs.mkdirSync(path.join(brainDir, sid), { recursive: true });
      fs.writeFileSync(path.join(brainDir, sid, 'notes.md'), `brain-${sid}`);
      catalog[sid] = {
        summary: `Sub ${sid}`,
        status: 'IDLE',
        parentConversationId: keepMainId,
        lastModifiedTime: oldSubTime.toISOString(),
      };
    }
    arch.saveCatalogIndex(archiveDir, catalog);
    fs.utimesSync(convDir, baseOldTime, baseOldTime);

    const agyKnownCsv = '"agy.exe","42680","Console","1","102,400 K","Unknown","HOST\\\\User","0:00:05","N/A"';
    const withHostCsv = `"Antigravity.exe","5512","Console","1","220,000 K","Running","HOST\\\\User","0:00:25","Workspace - Antigravity"\r\n${agyKnownCsv}`;
    const agyRogueCsv = `${agyKnownCsv}\r\n"agy.exe","99999","Console","1","100,000 K","Unknown","HOST\\\\User","0:00:01","N/A"`;

    let hostRunning = true;
    let rogueSpawned = false;
    let launchCalls = 0;

    const hooks = {
      platform: 'win32',
      lockfilePath,
      killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
      probeCdpPortFn: async () => ({ status: hostRunning ? 'connected' : 'refused' }),
      requestGracefulQuit: async () => {
        hostRunning = false;
        try { if (fs.existsSync(lockfilePath)) fs.unlinkSync(lockfilePath); } catch {}
        return true;
      },
      launchHost: async (exe, args) => {
        launchCalls += 1;
        assert.equal(exe, 'C:\\Antigravity\\Antigravity.exe');
        assert.deepEqual(args, ['--remote-debugging-port=0']);
        return true;
      },
      archiveFn: (opts) => {
        const realCheck = opts.checkRunning;
        assert.equal(realCheck.__allowLoopThrottle, true);
        let calls = 0;
        const wrappedCheck = () => {
          calls += 1;
          if (calls === 2) {
            const firstItemOk = realCheck();
            Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 520);
            return firstItemOk;
          }
          if (calls === 3) {
            rogueSpawned = true;
          }
          return realCheck();
        };
        wrappedCheck.__allowLoopThrottle = realCheck.__allowLoopThrottle;
        return arch.archiveConversations({ ...opts, checkRunning: wrappedCheck });
      },
    };
    Object.defineProperty(hooks, 'tasklistCsv', {
      enumerable: true,
      get: () => {
        if (hostRunning) return withHostCsv;
        return rogueSpawned ? agyRogueCsv : agyKnownCsv;
      },
    });

    const res = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        exePath: 'C:\\Antigravity\\Antigravity.exe',
        gracefulQuit: true,
        relaunch: true,
        settleMs: 10,
        recheckGapMs: 5,
      },
      hooks
    );

    assert.equal(res.ok, false);
    assert.equal(res.code, 'LANGUAGE_SERVER_RUNNING');
    assert.equal(res.movedCount, 1);
    assert.equal(res.relaunched, true, 'Empty desktop with released lockfile must rescue-relaunch host after mid-archive abort');
    assert.equal(launchCalls, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds[1]}.db`)), true);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds[2]}.db`)), true);

    const traceText = fs.readFileSync(path.join(archiveDir, 'archive-trace.log'), 'utf8');
    assert.ok(traceText.includes('MID_ARCHIVE_ABSENT_RELAUNCH'));
    assert.ok(traceText.includes('unverified-new-agy-mid-archive'));
  } finally {
    clearVerifiedRefusedHubCache();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('PR #333: parseDarwinVmStatAvailableMb & parseLinuxMeminfoAvailableMb handle 16KB/4KB pages, clamping & malformed input', () => {
  // macOS Apple Silicon 16KB pages: (32768 + 16384 + 16384) * 16384 / 1048576 = 1024.0 MB
  const vm16k = [
    'Mach Virtual Memory Statistics: (page size of 16384 bytes)',
    'Pages free:                               32768.',
    'Pages active:                            200000.',
    'Pages inactive:                           16384.',
    'Pages speculative:                        16384.',
  ].join('\n');
  assert.equal(parseDarwinVmStatAvailableMb(vm16k), 1024);
  assert.equal(parseDarwinVmStatAvailableMb(vm16k, 512), 512, 'Must clamp Darwin available MB to totalMb');

  // macOS Intel 4KB pages without speculative line: (262144 + 131072) * 4096 / 1048576 = 1536.0 MB
  const vm4k = [
    'Mach Virtual Memory Statistics: (page size of 4096 bytes)',
    'Pages free:                              262144.',
    'Pages inactive:                          131072.',
  ].join('\n');
  assert.equal(parseDarwinVmStatAvailableMb(vm4k), 1536);

  // Only Pages free present (inactive missing) still succeeds
  assert.equal(parseDarwinVmStatAvailableMb('page size of 4096 bytes\nPages free: 1024.'), 4);

  // Malformed Darwin outputs -> null
  assert.equal(parseDarwinVmStatAvailableMb(''), null);
  assert.equal(parseDarwinVmStatAvailableMb('Pages free: 100.'), null);
  assert.equal(parseDarwinVmStatAvailableMb('page size of 256 bytes\nPages free: 100.'), null);
  assert.equal(parseDarwinVmStatAvailableMb('page size of 2097152 bytes\nPages free: 100.'), null);
  assert.equal(parseDarwinVmStatAvailableMb('page size of 4096 bytes\nPages speculative: 500.'), null);

  // Linux /proc/meminfo MemAvailable
  const meminfo = 'MemTotal:       16384000 kB\nMemFree:          512000 kB\nMemAvailable:    8388608 kB\n';
  assert.equal(parseLinuxMeminfoAvailableMb(meminfo), 8192);
  assert.equal(parseLinuxMeminfoAvailableMb(meminfo, 4096), 4096, 'Must clamp Linux MemAvailable to totalMb');
  assert.equal(parseLinuxMeminfoAvailableMb('MemTotal: 1024 kB\nMemFree: 512 kB\n'), null);
  assert.equal(parseLinuxMeminfoAvailableMb('MemAvailable: invalid kB\n'), null);
  assert.equal(parseLinuxMeminfoAvailableMb(''), null);
});

test('PR #333: getAvailableOsMemoryMbAsync & collectStorageHealthExtrasAsync probe Darwin/Linux, fallback safely & keep level-3 pressure', async () => {
  const mib = 1048576;

  // 1) Darwin vm_stat avoids false low freemem() warning
  let darwinCmd = null;
  const darwinFreeMb = await getAvailableOsMemoryMbAsync({
    platform: 'darwin',
    freememFn: () => 512 * mib,
    totalmemFn: () => 16384 * mib,
    execFileAsync: async (file, args, opts) => {
      darwinCmd = { file, args, opts };
      return 'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 65536.\nPages inactive: 458752.\nPages speculative: 0.\n';
    },
  });
  assert.equal(darwinCmd.file, 'vm_stat');
  assert.deepEqual(darwinCmd.args, []);
  assert.equal(darwinCmd.opts.windowsHide, true);
  assert.equal(darwinFreeMb, 8192);

  // 2) Darwin timeout/error falls back to freememFn
  const darwinFallbackMb = await getAvailableOsMemoryMbAsync({
    platform: 'darwin',
    freememFn: () => 2048 * mib,
    totalmemFn: () => 16384 * mib,
    execFileAsync: async () => {
      const err = new Error('ETIMEDOUT');
      err.code = 'ETIMEDOUT';
      throw err;
    },
  });
  assert.equal(darwinFallbackMb, 2048);

  // 3) Linux reads /proc/meminfo & falls back on ENOENT
  let linuxReadPath = '';
  const linuxMb = await getAvailableOsMemoryMbAsync({
    platform: 'linux',
    freememFn: () => 400 * mib,
    totalmemFn: () => 16384 * mib,
    readFileAsync: async (p) => {
      linuxReadPath = p;
      return 'MemTotal: 16777216 kB\nMemFree: 409600 kB\nMemAvailable: 10485760 kB\n';
    },
  });
  assert.equal(linuxReadPath, '/proc/meminfo');
  assert.equal(linuxMb, 10240);

  const linuxFallbackMb = await getAvailableOsMemoryMbAsync({
    platform: 'linux',
    freememFn: () => 3072 * mib,
    totalmemFn: () => 16384 * mib,
    readFileAsync: async () => {
      const err = new Error('ENOENT');
      err.code = 'ENOENT';
      throw err;
    },
  });
  assert.equal(linuxFallbackMb, 3072);

  // 4) Windows uses zero subprocesses & zero /proc reads
  const winMb = await getAvailableOsMemoryMbAsync({
    platform: 'win32',
    freememFn: () => 6144 * mib,
    totalmemFn: () => 16384 * mib,
    execFileAsync: async () => { throw new Error('must not spawn on win32'); },
    readFileAsync: async () => { throw new Error('must not read /proc on win32'); },
  });
  assert.equal(winMb, 6144);

  // 5) collectStorageHealthExtrasAsync clears false positive on macOS, triggers level 3 on real low memory
  const healthyMac = await collectStorageHealthExtrasAsync({
    scanTotalMb: 200,
    _testOverrides: {
      brainMb: 0,
      brainCount: 0,
      agyFamilyMb: 0,
      gomemlimitCurrent: '',
      osMemProbe: {
        platform: 'darwin',
        freememFn: () => 400 * mib,
        totalmemFn: () => 16384 * mib,
        execFileAsync: async () =>
          'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 65536.\nPages inactive: 458752.\n',
      },
    },
  });
  assert.equal(healthyMac.osFreeMb, 8192);
  assert.equal(healthyMac.osTotalMb, 16384);
  assert.equal(healthyMac.memoryPressureLevel, 0);

  const criticalMac = await collectStorageHealthExtrasAsync({
    scanTotalMb: 200,
    _testOverrides: {
      brainMb: 0,
      brainCount: 0,
      agyFamilyMb: 0,
      gomemlimitCurrent: '',
      osMemProbe: {
        platform: 'darwin',
        freememFn: () => 400 * mib,
        totalmemFn: () => 16384 * mib,
        execFileAsync: async () =>
          'Mach Virtual Memory Statistics: (page size of 16384 bytes)\nPages free: 32768.\nPages inactive: 32768.\n',
      },
    },
  });
  assert.equal(criticalMac.osFreeMb, 1024);
  assert.equal(criticalMac.memoryPressureLevel, 3);
  assert.ok(criticalMac.pressureReasons.includes('os-free-critical'));
});

test('macOS memory_pressure + kernel pressure level and idle-guard suppression prevent false-positive Level 1 banners', async () => {
  const mib = 1048576;

  // 1) Pure parsers for Darwin memory_pressure, sysctl pressure level, and vm_stat purgeable pages
  assert.equal(
    parseDarwinMemoryPressureFreePct('The system has 17179869184 (1048576 pages with a page size of 16384).\nSystem-wide memory free percentage: 49%\n'),
    49,
  );
  assert.equal(parseDarwinMemoryPressureFreePct('malformed'), null);
  assert.equal(parseDarwinPressureLevel('1\n'), 1);
  assert.equal(parseDarwinPressureLevel('2\n'), 2);
  assert.equal(parseDarwinPressureLevel('4\n'), 4);
  assert.equal(parseDarwinPressureLevel('99\n'), null);
  assert.equal(
    parseDarwinVmStatAvailableMb('page size of 16384 bytes\nPages free: 4096.\nPages inactive: 4096.\nPages purgeable: 4096.\n'),
    192,
  );

  // 2) probeOsMemoryStatusAsync uses memory_pressure -Q + sysctl on Darwin and falls back cleanly to vm_stat
  const liveLikeMac = await probeOsMemoryStatusAsync({
    platform: 'darwin',
    totalmemFn: () => 16384 * mib,
    freememFn: () => 100 * mib,
    execFileAsync: async (file) => {
      if (file === 'memory_pressure') return 'System-wide memory free percentage: 50%\n';
      if (file === 'sysctl') return '1\n';
      throw new Error(`unexpected cmd: ${file}`);
    },
  });
  assert.equal(liveLikeMac.availableMb, 8192);
  assert.equal(liveLikeMac.osPressureLevel, 1);

  const fallbackMac = await probeOsMemoryStatusAsync({
    platform: 'darwin',
    totalmemFn: () => 16384 * mib,
    freememFn: () => 100 * mib,
    execFileAsync: async (file) => {
      if (file === 'memory_pressure') throw new Error('ENOENT');
      if (file === 'sysctl') return '1\n';
      if (file === 'vm_stat') return 'page size of 16384 bytes\nPages free: 65536.\nPages inactive: 131072.\nPages purgeable: 65536.\n';
      throw new Error(`unexpected cmd: ${file}`);
    },
  });
  assert.equal(fallbackMac.availableMb, 4096);
  assert.equal(fallbackMac.osPressureLevel, 1);

  // 3) computeMemoryPressureReport honors Darwin kernel pressure level and proportional 8GB thresholds
  assert.equal(
    computeMemoryPressureReport({ totalMb: 413, brainMb: 349, lsMemoryMb: 100, osFreeMb: 3700, osTotalMb: 16384, osPressureLevel: 1 }).memoryPressureLevel,
    0,
  );
  assert.equal(
    computeMemoryPressureReport({ totalMb: 413, brainMb: 349, lsMemoryMb: 100, osFreeMb: 3700, osTotalMb: 16384, osPressureLevel: 2 }).memoryPressureLevel,
    2,
  );
  assert.equal(
    computeMemoryPressureReport({ totalMb: 413, brainMb: 349, lsMemoryMb: 100, osFreeMb: 3700, osTotalMb: 16384, osPressureLevel: 4 }).memoryPressureLevel,
    3,
  );
  assert.equal(
    computeMemoryPressureReport({ totalMb: 413, brainMb: 349, lsMemoryMb: 100, osFreeMb: 3500, osTotalMb: 8192 }).memoryPressureLevel,
    0,
  );

  // 4) checkStorageGuardAndNotify suppresses archive banner when DB/brain/LS are healthy, 0 subagents archivable, and only os-free-low fires
  const tmpRoot = mkTmp('prism-sg-mild-os-low-');
  try {
    const convDir = path.join(tmpRoot, 'conversations');
    const archiveDir = path.join(tmpRoot, 'archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });
    const mainId = makeGuid(912);
    fs.writeFileSync(path.join(convDir, `${mainId}.db`), 'main-ok');
    const daemon = new PrismDaemon({
      rootDir: ROOT,
      storageGuardStatePath: path.join(tmpRoot, 'sg-state.json'),
      enableStorageGuardTimer: false,
      enableAutoUpdateTimer: false,
      silent: true,
    });
    daemon.sessions.set('ws://local-mild', {
      scopeKey: 'local',
      session: {
        closed: false,
        send: async () => ({ result: { value: { mounted: true } } }),
        evaluate: async () => ({ dismissed: true }),
      },
    });
    const mildRes = await daemon._checkStorageGuardAndNotify({
      convDir,
      archiveDir,
      brainMb: 349,
      brainCount: 12,
      osFreeMb: 3700,
      osTotalMb: 16384,
      agyFamilyMb: 1200,
      lsMemoryMb: 100,
      gomemlimitCurrent: '',
      summaries: new Map([[mainId, { title: 'Main', status: 'IDLE', lastModifiedMs: Date.now() - 10000 }]]),
      checkIdle: async () => ({ idle: true }),
    });
    assert.equal(mildRes.shown, false);
    assert.equal(mildRes.reason, 'nothing-archivable');

    // macOS kernel vm_pressure_level=2 with ample free RAM (>= 2560 MB) and healthy host metrics suppresses noise banner
    const ampleOsWarnRes = await daemon._checkStorageGuardAndNotify({
      convDir,
      archiveDir,
      brainMb: 236,
      brainCount: 12,
      osFreeMb: 6100,
      osTotalMb: 16384,
      osPressureLevel: 2,
      agyFamilyMb: 1200,
      lsMemoryMb: 280,
      gomemlimitCurrent: '2GiB',
      summaries: new Map([[mainId, { title: 'Main', status: 'IDLE', lastModifiedMs: Date.now() - 10000 }]]),
      checkIdle: async () => ({ idle: true }),
    });
    assert.equal(ampleOsWarnRes.shown, false);
    assert.equal(ampleOsWarnRes.reason, 'nothing-archivable');

    // Level 2 real pressure still notifies
    const warnRes = await daemon._checkStorageGuardAndNotify({
      convDir,
      archiveDir,
      brainMb: 349,
      brainCount: 12,
      osFreeMb: 2000,
      osTotalMb: 16384,
      osPressureLevel: 2,
      agyFamilyMb: 1200,
      lsMemoryMb: 100,
      gomemlimitCurrent: '',
      summaries: new Map([[mainId, { title: 'Main', status: 'IDLE', lastModifiedMs: Date.now() - 10000 }]]),
      checkIdle: async () => ({ idle: true }),
    });
    assert.equal(warnRes.shown, true);
    assert.equal(warnRes.health.memoryPressureLevel, 2);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('evaluateWindowsFastLoopGuardSync omits /V, tolerates localized no-task lines, fails closed & supports 2000ms loop throttle', () => {
  const tmpRoot = mkTmp('prism-fast-loop-guard-');
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const lockfilePath = path.join(tmpRoot, 'antigravity.lockfile');
    fs.mkdirSync(convDir, { recursive: true });
    const oldTime = new Date(Date.now() - 600_000);
    const summariesDbPath = path.join(baseDir, 'conversation_summaries.db');
    fs.writeFileSync(summariesDbPath, 'summaries-old');
    fs.utimesSync(summariesDbPath, oldTime, oldTime);

    const execCalls = [];
    const execMock = (reply) => (file, args, opts) => {
      execCalls.push({ file, args: [...args], opts });
      assert.equal(file, 'tasklist.exe');
      assert.deepEqual(args, ['/FI', 'IMAGENAME eq language_server*', '/NH', '/FO', 'CSV']);
      assert.equal(args.includes('/V'), false, 'Fast loop guard must NEVER pass /V');
      return reply;
    };

    // 1) English & Chinese localized no-match lines -> running: false
    const enRes = evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      exec: execMock(Buffer.from('INFO: No tasks are running which match the specified criteria.\r\n', 'utf8')),
    });
    assert.equal(enRes.running, false);

    // Exact GBK CP936 bytes for "信息: 没有运行的任务匹配指定标准。\r\n"
    const zhGbkBuf = Buffer.from([
      0xd0, 0xc5, 0xcf, 0xa2, 0x3a, 0x20, 0xc3, 0xbb, 0xd3, 0xd0, 0xd4, 0xcb,
      0xd0, 0xd0, 0xb5, 0xc4, 0xc8, 0xce, 0xce, 0xf1, 0xc6, 0xa5, 0xc5, 0xe4,
      0xd6, 0xb8, 0xb6, 0xa8, 0xb1, 0xea, 0xd7, 0xbc, 0xa1, 0xa3, 0x0d, 0x0a,
    ]);
    const zhRes = evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      exec: execMock(zhGbkBuf),
    });
    assert.equal(zhRes.running, false);
    assert.equal(execCalls.length, 2);

    // 2) language_server.exe & language_server_windows_x64.exe -> immediate running: true
    const lsGeneric = evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      exec: execMock(Buffer.from('"language_server.exe","1234","Console","1","100,000 K"\r\n', 'utf8')),
    });
    assert.equal(lsGeneric.running, true);
    assert.equal(lsGeneric.blockers[0].imageName, 'language_server.exe');
    assert.equal(lsGeneric.blockers[0].pid, 1234);

    const lsWin64 = evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      exec: execMock(Buffer.from('"language_server_windows_x64.exe","5678","Console","1","220,000 K"\r\n', 'utf8')),
    });
    assert.equal(lsWin64.running, true);
    assert.equal(lsWin64.blockers[0].imageName, 'language_server_windows_x64.exe');
    assert.equal(lsWin64.blockers[0].pid, 5678);

    // 3) Lockfile recreated -> immediate running: true without needing tasklist
    fs.writeFileSync(lockfilePath, '');
    const lockRes = evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      exec: () => { throw new Error('must short-circuit before tasklist when lockfile exists'); },
    });
    assert.equal(lockRes.running, true);
    assert.equal(lockRes.blockers[0].imageName, 'lockfile');
    fs.unlinkSync(lockfilePath);

    // 4) External write to conversation_summaries.db -> immediate running: true
    fs.writeFileSync(summariesDbPath, 'external-write');
    const storageRes = evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      exec: () => { throw new Error('must short-circuit before tasklist when storage busy'); },
    });
    assert.equal(storageRes.running, true);
    assert.equal(storageRes.blockers[0].imageName, 'storage');
    assert.equal(storageRes.blockers[0].reason, 'recent-metadata-write');

    // 5) Fail-closed on exec error
    fs.utimesSync(summariesDbPath, oldTime, oldTime);
    const errRes = evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      exec: () => { const e = new Error('timed out'); e.code = 'ETIMEDOUT'; throw e; },
    });
    assert.equal(errRes.running, true);
    assert.equal(errRes.blockers[0].imageName, '<probe-error:ETIMEDOUT>');

    // 6) createLoopRunningChecker honors __loopIntervalMs = 2000 while keeping default 500ms
    let fakeNow = 10_000;
    let calls2k = 0;
    const probe2k = () => { calls2k += 1; return false; };
    probe2k.__allowLoopThrottle = true;
    probe2k.__loopIntervalMs = 2000;
    const checker2k = createLoopRunningChecker(probe2k, probe2k, 500, () => fakeNow);
    assert.equal(checker2k(), false);
    assert.equal(calls2k, 1);
    fakeNow += 1500;
    assert.equal(checker2k(), false);
    assert.equal(calls2k, 1, '1500ms elapsed must remain throttled under __loopIntervalMs=2000');
    fakeNow += 500;
    assert.equal(checker2k(), false);
    assert.equal(calls2k, 2, '2000ms elapsed must re-probe');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('executeArchiveTaskSequence loop avoids /V with 500ms tasklist throttle & aborts at 0ms on lockfile/db drift', async () => {
  clearVerifiedRefusedHubCache();
  const tmpRoot = mkTmp('prism-seq-fast-loop-');
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const brainDir = path.join(baseDir, 'brain');
    const archiveDir = path.join(baseDir, 'conversations_archive');
    const lockfilePath = path.join(tmpRoot, 'antigravity.lockfile');
    const summariesDbPath = path.join(baseDir, 'conversation_summaries.db');
    const keepMainId = makeGuid(810);

    const seedFixture = (count = 3) => {
      fs.rmSync(baseDir, { recursive: true, force: true });
      fs.rmSync(lockfilePath, { force: true });
      fs.mkdirSync(convDir, { recursive: true });
      fs.mkdirSync(brainDir, { recursive: true });
      fs.mkdirSync(archiveDir, { recursive: true });

      const now = Date.now();
      const oldSubTime = new Date(now - 24 * 3600_000);
      const keepMainTime = new Date(now - 60_000);
      const oldBaseTime = new Date(now - 600_000);
      fs.writeFileSync(summariesDbPath, 'summaries-old');
      fs.utimesSync(summariesDbPath, oldBaseTime, oldBaseTime);
      fs.writeFileSync(path.join(convDir, `${keepMainId}.db`), 'keep-main-db');
      fs.utimesSync(path.join(convDir, `${keepMainId}.db`), keepMainTime, keepMainTime);

      const catalog = {
        [keepMainId]: { summary: 'Keep Main', status: 'IDLE', lastModifiedTime: keepMainTime.toISOString() },
      };
      const subIds = [];
      for (let i = 1; i <= count; i++) {
        const sid = makeGuid(810 + i);
        subIds.push(sid);
        const dbPath = path.join(convDir, `${sid}.db`);
        fs.writeFileSync(dbPath, `sub-payload-${sid}`);
        fs.utimesSync(dbPath, oldSubTime, oldSubTime);
        fs.mkdirSync(path.join(brainDir, sid), { recursive: true });
        fs.writeFileSync(path.join(brainDir, sid, 'notes.md'), `brain-${sid}`);
        catalog[sid] = {
          summary: `Sub ${sid}`,
          status: 'IDLE',
          parentConversationId: keepMainId,
          lastModifiedTime: oldSubTime.toISOString(),
        };
      }
      arch.saveCatalogIndex(archiveDir, catalog);
      fs.utimesSync(convDir, oldBaseTime, oldBaseTime);
      return subIds;
    };

    const cleanVerboseCsv = Buffer.from('"System","4","Services","0","128 K","Unknown","NT AUTHORITY\\\\SYSTEM","0:00:00","N/A"\r\n', 'utf8');
    const noLsCsv = Buffer.from('INFO: No tasks are running which match the specified criteria.\r\n', 'utf8');
    const sleepMs = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

    // 1) Normal multi-subagent archive: zero /V calls, __allowLoopThrottle=false so Layer 1 runs every item while 500ms Layer 2 keeps tasklist calls <= 2
    const subIds1 = seedFixture(5);
    const syncCalls1 = [];
    const resOk = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 10,
        recheckGapMs: 5,
      },
      {
        platform: 'win32',
        lockfilePath,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        execAsync: async () => cleanVerboseCsv,
        execSync: (file, args) => {
          syncCalls1.push({ file, args: [...args] });
          return noLsCsv;
        },
        archiveFn: (opts) => {
          assert.equal(opts.checkRunning.__allowLoopThrottle, false);
          assert.equal(opts.checkRunning.__loopIntervalMs, undefined);
          return arch.archiveConversations(opts);
        },
      }
    );
    assert.equal(resOk.ok, true);
    assert.equal(resOk.movedCount, 5);
    assert.equal(resOk.movedBrainCount, 5);
    assert.ok(syncCalls1.length >= 1 && syncCalls1.length <= 2, `500ms tasklist throttle must keep fast 5-item loop to 1-2 execSync calls (got ${syncCalls1.length})`);
    assert.equal(syncCalls1.some((c) => c.args.includes('/V')), false);
    assert.deepEqual(syncCalls1[0].args, ['/FI', 'IMAGENAME eq language_server*', '/NH', '/FO', 'CSV']);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds1[0]}.db`)), false);

    // 2) Mid-archive language_server_windows_x64.exe after 500ms -> immediate LANGUAGE_SERVER_RUNNING abort
    const subIds2 = seedFixture(3);
    let lsSpawned = false;
    const syncCalls2 = [];
    const resLs = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 10,
        recheckGapMs: 5,
      },
      {
        platform: 'win32',
        lockfilePath,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        execAsync: async () => cleanVerboseCsv,
        execSync: (file, args) => {
          syncCalls2.push([...args]);
          return lsSpawned
            ? Buffer.from('"language_server_windows_x64.exe","44123","Console","1","220,000 K"\r\n', 'utf8')
            : noLsCsv;
        },
        archiveFn: (opts) => {
          let calls = 0;
          const realCheck = opts.checkRunning;
          const wrapped = () => {
            calls += 1;
            if (calls === 2) {
              const firstOk = realCheck();
              sleepMs(520);
              return firstOk;
            }
            if (calls === 3) lsSpawned = true;
            return realCheck();
          };
          wrapped.__allowLoopThrottle = realCheck.__allowLoopThrottle;
          return arch.archiveConversations({ ...opts, checkRunning: wrapped });
        },
      }
    );
    assert.equal(resLs.ok, false);
    assert.equal(resLs.code, 'LANGUAGE_SERVER_RUNNING');
    assert.equal(resLs.movedCount, 1);
    assert.equal(syncCalls2.some((a) => a.includes('/V')), false);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds2[1]}.db`)), true);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds2[2]}.db`)), true);

    // 3) Mid-archive lockfile recreated after just 30ms (< 500ms) -> 0ms Layer 1 immediate abort
    const subIds3 = seedFixture(3);
    const resLock = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 10,
        recheckGapMs: 5,
      },
      {
        platform: 'win32',
        lockfilePath,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        execAsync: async () => cleanVerboseCsv,
        execSync: () => noLsCsv,
        archiveFn: (opts) => {
          let calls = 0;
          const realCheck = opts.checkRunning;
          const wrapped = () => {
            calls += 1;
            if (calls === 2) {
              const firstOk = realCheck();
              sleepMs(30);
              return firstOk;
            }
            if (calls === 3) fs.writeFileSync(lockfilePath, '');
            return realCheck();
          };
          wrapped.__allowLoopThrottle = realCheck.__allowLoopThrottle;
          return arch.archiveConversations({ ...opts, checkRunning: wrapped });
        },
      }
    );
    assert.equal(resLock.ok, false);
    assert.equal(resLock.code, 'LANGUAGE_SERVER_RUNNING');
    assert.equal(resLock.movedCount, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds3[1]}.db`)), true);

    // 4) Mid-archive external write to conversation_summaries.db after just 30ms (< 500ms) -> 0ms Layer 1 immediate abort
    const subIds4 = seedFixture(3);
    const resDb = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 10,
        recheckGapMs: 5,
      },
      {
        platform: 'win32',
        lockfilePath,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        execAsync: async () => cleanVerboseCsv,
        execSync: () => noLsCsv,
        archiveFn: (opts) => {
          let calls = 0;
          const realCheck = opts.checkRunning;
          const wrapped = () => {
            calls += 1;
            if (calls === 2) {
              const firstOk = realCheck();
              sleepMs(30);
              return firstOk;
            }
            if (calls === 3) fs.writeFileSync(summariesDbPath, 'external-db-write');
            return realCheck();
          };
          wrapped.__allowLoopThrottle = realCheck.__allowLoopThrottle;
          return arch.archiveConversations({ ...opts, checkRunning: wrapped });
        },
      }
    );
    assert.equal(resDb.ok, false);
    assert.equal(resDb.code, 'LANGUAGE_SERVER_RUNNING');
    assert.equal(resDb.movedCount, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${subIds4[1]}.db`)), true);
  } finally {
    clearVerifiedRefusedHubCache();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('P1-1 & P1-2: settleBaseline avoids <12s false recent-metadata-write abort & fast loop has 0ms lockfile/WAL drift check + 500ms tasklist throttle', async () => {
  clearVerifiedRefusedHubCache();
  const tmpRoot = mkTmp('prism-p1-fast-baseline-');
  try {
    const baseDir = path.join(tmpRoot, 'antigravity');
    const convDir = path.join(baseDir, 'conversations');
    const brainDir = path.join(baseDir, 'brain');
    const archiveDir = path.join(baseDir, 'conversations_archive');
    const lockfilePath = path.join(tmpRoot, 'antigravity.lockfile');
    const cleanVerboseCsv = Buffer.from('"System","4","Services","0","128 K","Unknown","NT AUTHORITY\\\\SYSTEM","0:00:00","N/A"\r\n', 'utf8');
    const noLsCsv = Buffer.from('INFO: No tasks are running which match the specified criteria.\r\n', 'utf8');
    const sleepMs = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

    const seedFreshExitFixture = (subCount = 2) => {
      fs.rmSync(baseDir, { recursive: true, force: true });
      fs.rmSync(lockfilePath, { force: true });
      fs.mkdirSync(convDir, { recursive: true });
      fs.mkdirSync(brainDir, { recursive: true });
      fs.mkdirSync(archiveDir, { recursive: true });

      const now = Date.now();
      const recentWriteTime = new Date(now - 2000);
      const oldSubTime = new Date(now - 24 * 3600_000);
      const keepMainTime = new Date(now - 60_000);

      for (const baseName of ['conversation_summaries.db', 'conversation_summaries.db-wal', 'antigravity_state.pbtxt']) {
        const p = path.join(baseDir, baseName);
        fs.writeFileSync(p, `fresh-${baseName}`);
        fs.utimesSync(p, recentWriteTime, recentWriteTime);
      }

      const keepMainId = makeGuid(910);
      fs.writeFileSync(path.join(convDir, `${keepMainId}.db`), 'keep-main-db');
      fs.utimesSync(path.join(convDir, `${keepMainId}.db`), keepMainTime, keepMainTime);

      const catalog = {
        [keepMainId]: { summary: 'Keep Main', status: 'IDLE', lastModifiedTime: keepMainTime.toISOString() },
      };
      const subIds = [];
      for (let i = 1; i <= subCount; i++) {
        const sid = makeGuid(910 + i);
        subIds.push(sid);
        const dbPath = path.join(convDir, `${sid}.db`);
        fs.writeFileSync(dbPath, `sub-${sid}`);
        fs.utimesSync(dbPath, oldSubTime, oldSubTime);
        fs.mkdirSync(path.join(brainDir, sid), { recursive: true });
        fs.writeFileSync(path.join(brainDir, sid, 'notes.md'), `brain-${sid}`);
        catalog[sid] = {
          summary: `Sub ${sid}`,
          status: 'IDLE',
          parentConversationId: keepMainId,
          lastModifiedTime: oldSubTime.toISOString(),
        };
      }
      arch.saveCatalogIndex(archiveDir, catalog);
      return { subIds, keepMainId };
    };

    // a) Normal no-agy exit where base metadata flushed 2s before exit + settleMs=5500 (total age ~7.5s < 12s) -> must succeed with 0 '/V'
    const { subIds: freshSubs } = seedFreshExitFixture(2);
    const execCallsA = [];
    const startedAt = Date.now();
    const resFresh = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 5500,
        recheckGapMs: 50,
      },
      {
        platform: 'win32',
        lockfilePath,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        execAsync: async () => cleanVerboseCsv,
        execSync: (file, args) => {
          execCallsA.push({ file, args: [...args] });
          return noLsCsv;
        },
      }
    );
    const elapsedA = Date.now() - startedAt;
    assert.ok(elapsedA < 10_000, `Metadata age must still be <12s during loop (elapsed ${elapsedA}ms + 2000ms)`);
    assert.equal(resFresh.ok, true, `Expected archive success when metadata unchanged after 5.5s settle, got ${resFresh.code}: ${resFresh.error}`);
    assert.equal(resFresh.movedCount, 2);
    assert.equal(resFresh.movedBrainCount, 2);
    assert.equal(execCallsA.some((c) => c.args.includes('/V')), false);
    assert.equal(fs.existsSync(path.join(convDir, `${freshSubs[0]}.db`)), false);
    assert.equal(fs.existsSync(path.join(convDir, `${freshSubs[1]}.db`)), false);

    // b-1) Direct evaluateWindowsFastLoopGuardSync unit check: 0ms lockfile/WAL drift block vs 500ms tasklist throttle, while normal archived file removal stays clear
    const { subIds: directSubs } = seedFreshExitFixture(2);
    const baseline = sampleStorageSettleSnapshot(convDir);
    assert.ok(baseline);
    assert.equal(probeStorageBaselineDriftSync(convDir, baseline).busy, false);

    let fakeNow = 10_000;
    let lsExecCount = 0;
    let lsFound = false;
    const lsState = { lastCheckedAt: 0 };
    const evalGuard = () => evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      settleBaseline: baseline,
      lsCheckState: lsState,
      lsCheckIntervalMs: 500,
      nowFn: () => fakeNow,
      exec: (_f, args) => {
        assert.equal(args.includes('/V'), false);
        lsExecCount += 1;
        return lsFound
          ? Buffer.from('"language_server.exe","7788","Console","1","120,000 K"\r\n', 'utf8')
          : noLsCsv;
      },
    });

    assert.equal(evalGuard().running, false);
    assert.equal(lsExecCount, 1);

    // Simulate runArchive moving subIds[0] out of convDir; 30ms later must stay clear and NOT re-exec tasklist
    fs.unlinkSync(path.join(convDir, `${directSubs[0]}.db`));
    fakeNow += 30;
    assert.equal(evalGuard().running, false, 'Normal archive removal of subagent DB must not trigger baseline drift');
    assert.equal(lsExecCount, 1, 'Tasklist exec must stay throttled inside 500ms');

    // Recreate lockfile at 30ms -> immediate 0-throttle block without calling tasklist
    fs.writeFileSync(lockfilePath, '');
    const lockBlock = evalGuard();
    assert.equal(lockBlock.running, true);
    assert.equal(lockBlock.blockers[0].imageName, 'lockfile');
    assert.equal(lsExecCount, 1);
    fs.unlinkSync(lockfilePath);

    // Modify conversation_summaries.db-wal at 30ms -> immediate 0-throttle storage-baseline-drift block
    const walPath = path.join(baseDir, 'conversation_summaries.db-wal');
    fs.writeFileSync(walPath, 'external-wal-append');
    const walBlock = evalGuard();
    assert.equal(walBlock.running, true);
    assert.equal(walBlock.blockers[0].imageName, 'storage');
    assert.equal(walBlock.blockers[0].reason, 'storage-baseline-drift');
    assert.equal(lsExecCount, 1);

    // Restore clean baseline and advance to >= 500ms -> tasklist re-runs and detects language_server.exe
    const baseline2 = sampleStorageSettleSnapshot(convDir);
    fakeNow += 500;
    lsFound = true;
    const lsBlock = evaluateWindowsFastLoopGuardSync({
      convDir,
      lockfilePath,
      settleBaseline: baseline2,
      lsCheckState: lsState,
      lsCheckIntervalMs: 500,
      nowFn: () => fakeNow,
      exec: () => {
        lsExecCount += 1;
        return Buffer.from('"language_server.exe","7788","Console","1","120,000 K"\r\n', 'utf8');
      },
    });
    assert.equal(lsBlock.running, true);
    assert.equal(lsBlock.blockers[0].imageName, 'language_server.exe');
    assert.equal(lsExecCount, 2);

    // b-2) Three independent executeArchiveTaskSequence scenarios after 1st bundle moved:
    // (1) lockfile recreated at 30ms
    const { subIds: lockSubs } = seedFreshExitFixture(3);
    const resLock30 = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 10,
        recheckGapMs: 5,
      },
      {
        platform: 'win32',
        lockfilePath,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        execAsync: async () => cleanVerboseCsv,
        execSync: () => noLsCsv,
        archiveFn: (opts) => {
          let calls = 0;
          const realCheck = opts.checkRunning;
          const wrapped = () => {
            calls += 1;
            if (calls === 2) {
              const ok = realCheck();
              sleepMs(30);
              return ok;
            }
            if (calls === 3) fs.writeFileSync(lockfilePath, '');
            return realCheck();
          };
          wrapped.__allowLoopThrottle = realCheck.__allowLoopThrottle;
          return arch.archiveConversations({ ...opts, checkRunning: wrapped });
        },
      }
    );
    assert.equal(resLock30.ok, false);
    assert.equal(resLock30.code, 'LANGUAGE_SERVER_RUNNING');
    assert.equal(resLock30.movedCount, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${lockSubs[1]}.db`)), true);

    // (2) conversation_summaries.db-wal rewritten at 30ms
    const { subIds: walSubs } = seedFreshExitFixture(3);
    const resWal30 = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 10,
        recheckGapMs: 5,
      },
      {
        platform: 'win32',
        lockfilePath,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        execAsync: async () => cleanVerboseCsv,
        execSync: () => noLsCsv,
        archiveFn: (opts) => {
          let calls = 0;
          const realCheck = opts.checkRunning;
          const wrapped = () => {
            calls += 1;
            if (calls === 2) {
              const ok = realCheck();
              sleepMs(30);
              return ok;
            }
            if (calls === 3) fs.writeFileSync(path.join(baseDir, 'conversation_summaries.db-wal'), 'wal-drift-30ms');
            return realCheck();
          };
          wrapped.__allowLoopThrottle = realCheck.__allowLoopThrottle;
          return arch.archiveConversations({ ...opts, checkRunning: wrapped });
        },
      }
    );
    assert.equal(resWal30.ok, false);
    assert.equal(resWal30.code, 'LANGUAGE_SERVER_RUNNING');
    assert.equal(resWal30.movedCount, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${walSubs[1]}.db`)), true);

    // (3) language_server.exe spawned on next >=500ms tasklist probe
    const { subIds: lsSubs } = seedFreshExitFixture(3);
    let spawnLsNext = false;
    const resLs500 = await arch.executeArchiveTaskSequence(
      {
        action: 'archive-and-restart',
        convDir,
        archiveDir,
        brainDir,
        hostPid: 999999,
        cdpPort: 59999,
        gracefulQuit: false,
        relaunch: false,
        settleMs: 10,
        recheckGapMs: 5,
      },
      {
        platform: 'win32',
        lockfilePath,
        killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
        probeCdpPortFn: async () => ({ status: 'refused' }),
        execAsync: async () => cleanVerboseCsv,
        execSync: () => (spawnLsNext
          ? Buffer.from('"language_server.exe","8812","Console","1","120,000 K"\r\n', 'utf8')
          : noLsCsv),
        archiveFn: (opts) => {
          let calls = 0;
          const realCheck = opts.checkRunning;
          const wrapped = () => {
            calls += 1;
            if (calls === 2) {
              const ok = realCheck();
              sleepMs(520);
              return ok;
            }
            if (calls === 3) spawnLsNext = true;
            return realCheck();
          };
          wrapped.__allowLoopThrottle = realCheck.__allowLoopThrottle;
          return arch.archiveConversations({ ...opts, checkRunning: wrapped });
        },
      }
    );
    assert.equal(resLs500.ok, false);
    assert.equal(resLs500.code, 'LANGUAGE_SERVER_RUNNING');
    assert.equal(resLs500.movedCount, 1);
    assert.equal(fs.existsSync(path.join(convDir, `${lsSubs[1]}.db`)), true);
  } finally {
    clearVerifiedRefusedHubCache();
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('Issue #343: macOS sidecar_sdk helpers are exempted into ignoredSidecars while desktop/Electron/LS processes remain blockers', async () => {
  const { isPosixPluginSidecarCommandLine, inspectLanguageServerProcesses, parsePosixProcessList } = await import(
    '../sidecars/daemon/archive-process-gate.mjs'
  );

  const sidecarCompose = '/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper --import=file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js ../launch.mjs compose-preview';
  const sidecarMain = '/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper --import=file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js main.mjs';
  const mainApp = '/Applications/Antigravity.app/Contents/MacOS/Antigravity --remote-debugging-port=0';
  const rendererHelper = '/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper (Renderer).app/Contents/MacOS/Antigravity Helper (Renderer) --type=renderer';
  const gpuHelper = '/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper --type=gpu-process --import=file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js';
  const plainHelper = '/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper --some-other-arg';
  const lsProc = '/Applications/Antigravity.app/Contents/Resources/app/extensions/antigravity/bin/language_server_macos_arm --import=file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js';

  assert.equal(isPosixPluginSidecarCommandLine(sidecarCompose), true);
  assert.equal(isPosixPluginSidecarCommandLine(sidecarMain), true);
  assert.equal(isPosixPluginSidecarCommandLine(mainApp), false);
  assert.equal(isPosixPluginSidecarCommandLine(rendererHelper), false);
  assert.equal(isPosixPluginSidecarCommandLine(gpuHelper), false);
  assert.equal(isPosixPluginSidecarCommandLine(plainHelper), false);
  assert.equal(isPosixPluginSidecarCommandLine(lsProc), false);

  const psOnlySidecars = `90580 ${sidecarCompose}\n90582 ${sidecarMain}\n`;
  assert.equal(parsePosixProcessList(psOnlySidecars, { platform: 'darwin' }), false);
  const resOnly = inspectLanguageServerProcesses({ platform: 'darwin', exec: () => psOnlySidecars });
  assert.equal(resOnly.running, false);
  assert.deepEqual(resOnly.blockers, []);
  assert.equal(resOnly.ignoredSidecars.length, 2);
  assert.equal(resOnly.ignoredSidecars[0].pid, 90580);
  assert.equal(resOnly.ignoredSidecars[0].sidecarSdk, true);

  for (const [label, line] of [
    ['mainApp', `1001 ${mainApp}`],
    ['renderer', `1002 ${rendererHelper}`],
    ['gpu', `1003 ${gpuHelper}`],
    ['plainHelper', `1004 ${plainHelper}`],
    ['language_server', `1005 ${lsProc}`],
  ]) {
    const res = inspectLanguageServerProcesses({ platform: 'darwin', exec: () => `${psOnlySidecars}${line}\n` });
    assert.equal(res.running, true, `${label} must remain a blocker even when sidecar_sdk helpers exist`);
    assert.equal(res.blockers.length, 1);
  }

  // PR #346 edge cases: quoted paths & Helper (<variant>) e.g. Antigravity Helper (Plugin)
  const quotedPluginSidecar = '"/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper (Plugin).app/Contents/MacOS/Antigravity Helper (Plugin)" --import=file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js main.mjs';
  const singleQuotedSidecar = "'/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper.app/Contents/MacOS/Antigravity Helper' --import='file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js' compose-preview";
  const quotedMainApp = '"/Applications/Antigravity.app/Contents/MacOS/Antigravity" --remote-debugging-port=0';
  const spoofedMainApp = '"/Applications/Antigravity.app/Contents/MacOS/Antigravity" --user-data-dir="/tmp/Antigravity Helper.app/Contents/MacOS/Antigravity Helper" --import=file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js';
  const quotedRenderer = '"/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper (Plugin).app/Contents/MacOS/Antigravity Helper (Plugin)" --type="renderer" --import=file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js';
  const plainPluginHelper = '"/Applications/Antigravity.app/Contents/Frameworks/Antigravity Helper (Plugin).app/Contents/MacOS/Antigravity Helper (Plugin)" --some-arg';
  const quotedLs = '"/Applications/Antigravity.app/Contents/Resources/app/extensions/antigravity/bin/language_server_macos_arm" --import=file:///Users/test/.gemini/antigravity/lib/node_modules/sidecar_sdk/register_loader.js';

  assert.equal(isPosixPluginSidecarCommandLine(quotedPluginSidecar), true);
  assert.equal(isPosixPluginSidecarCommandLine(singleQuotedSidecar), true);
  assert.equal(isPosixPluginSidecarCommandLine(quotedMainApp), false);
  assert.equal(isPosixPluginSidecarCommandLine(spoofedMainApp), false);
  assert.equal(isPosixPluginSidecarCommandLine(quotedRenderer), false);
  assert.equal(isPosixPluginSidecarCommandLine(plainPluginHelper), false);
  assert.equal(isPosixPluginSidecarCommandLine(quotedLs), false);

  const psQuotedOnly = `91001 ${quotedPluginSidecar}\n91002 ${singleQuotedSidecar}\n`;
  const resQuoted = inspectLanguageServerProcesses({ platform: 'darwin', exec: () => psQuotedOnly });
  assert.equal(resQuoted.running, false);
  assert.deepEqual(resQuoted.blockers, []);
  assert.equal(resQuoted.ignoredSidecars.length, 2);

  for (const [label, line] of [
    ['quotedMainApp', `92001 ${quotedMainApp}`],
    ['spoofedMainApp', `92002 ${spoofedMainApp}`],
    ['quotedRenderer', `92003 ${quotedRenderer}`],
    ['plainPluginHelper', `92004 ${plainPluginHelper}`],
    ['quotedLs', `92005 ${quotedLs}`],
  ]) {
    const res = inspectLanguageServerProcesses({ platform: 'darwin', exec: () => `${psQuotedOnly}${line}\n` });
    assert.equal(res.running, true, `${label} must remain blocked`);
    assert.equal(res.blockers.length, 1);
  }
});

test('Issue #343: macOS HOST_EXIT_TIMEOUT and HOST_RESTARTED_DURING_SETTLE rescue-relaunch desktop host when main app is absent', async () => {
  const { executeArchiveTaskSequence, readLastArchiveResult } = await import(
    '../sidecars/daemon/conversation-archive.mjs'
  );
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-macos-rescue-'));
  try {
    const convDir = path.join(tmpDir, 'conversations');
    const archiveDir = path.join(tmpDir, 'archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });

    // 1) HOST_EXIT_TIMEOUT on darwin: desktop main app absent -> rescue relaunch
    {
      let launched = 0;
      const out = await executeArchiveTaskSequence(
        {
          action: 'archive-and-restart',
          convDir,
          archiveDir,
          hostPid: 42001,
          exePath: '/Applications/Antigravity.app',
          gracefulQuit: true,
          relaunch: true,
          waitExitTimeoutMs: 500,
          pollMs: 50,
          settleMs: 50,
        },
        {
          platform: 'darwin',
          requestGracefulQuit: async () => true,
          inspectProcesses: () => ({
            running: true,
            blockers: [{ imageName: 'agy', pid: 48817 }],
            ignoredAcp: [],
            ignoredSidecars: [],
          }),
          psText: '48817 /Users/test/.local/bin/agy -p /credits --output-format json\n',
          killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
          launchHost: async () => { launched += 1; return true; },
          sleep: async () => {},
        }
      );
      assert.equal(out.ok, false);
      assert.equal(out.code, 'HOST_EXIT_TIMEOUT');
      assert.equal(out.relaunched, true, 'macOS HOST_EXIT_TIMEOUT must rescue-relaunch when desktop host is absent');
      assert.equal(launched, 1);
    }

    // 2) HOST_RESTARTED_DURING_SETTLE on darwin caused by external agy CLI -> rescue relaunch + blockers persisted
    {
      let pollCount = 0;
      let launched = 0;
      const out = await executeArchiveTaskSequence(
        {
          action: 'archive-and-restart',
          convDir,
          archiveDir,
          hostPid: 42002,
          exePath: '/Applications/Antigravity.app',
          gracefulQuit: true,
          relaunch: true,
          waitExitTimeoutMs: 500,
          pollMs: 50,
          settleMs: 50,
          recheckGapMs: 50,
        },
        {
          platform: 'darwin',
          requestGracefulQuit: async () => true,
          inspectProcesses: () => {
            pollCount += 1;
            if (pollCount === 1) return { running: true, blockers: [{ imageName: 'Antigravity', pid: 42002 }], ignoredAcp: [], ignoredSidecars: [] };
            if (pollCount === 2) return { running: false, blockers: [], ignoredAcp: [], ignoredSidecars: [] };
            return { running: true, blockers: [{ imageName: 'agy', pid: 48972 }], ignoredAcp: [], ignoredSidecars: [] };
          },
          psText: '48972 /Users/test/.local/bin/agy -p /credits --output-format json\n',
          killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
          launchHost: async () => { launched += 1; return true; },
          sleep: async () => {},
        }
      );
      assert.equal(out.ok, false);
      assert.equal(out.code, 'HOST_RESTARTED_DURING_SETTLE');
      assert.equal(out.relaunched, true, 'macOS HOST_RESTARTED_DURING_SETTLE must rescue-relaunch when desktop host is absent');
      assert.equal(launched, 1);
      const persisted = readLastArchiveResult(archiveDir);
      assert.equal(persisted?.code, 'HOST_RESTARTED_DURING_SETTLE');
      assert.equal(persisted?.blockers?.[0]?.imageName, 'agy');
    }

    // 3) Negative guard: if desktop main Antigravity.app IS present in ps, must NOT double-launch
    {
      let launched = 0;
      const out = await executeArchiveTaskSequence(
        {
          action: 'archive-and-restart',
          convDir,
          archiveDir,
          hostPid: 42003,
          exePath: '/Applications/Antigravity.app',
          gracefulQuit: true,
          relaunch: true,
          waitExitTimeoutMs: 500,
          pollMs: 50,
          settleMs: 50,
        },
        {
          platform: 'darwin',
          requestGracefulQuit: async () => true,
          inspectProcesses: () => ({
            running: true,
            blockers: [{ imageName: 'Antigravity', pid: 50001 }],
            ignoredAcp: [],
            ignoredSidecars: [],
          }),
          psText: '50001 /Applications/Antigravity.app/Contents/MacOS/Antigravity --remote-debugging-port=0\n',
          killFn: () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; },
          launchHost: async () => { launched += 1; return true; },
          sleep: async () => {},
        }
      );
      assert.equal(out.ok, false);
      assert.equal(out.code, 'HOST_EXIT_TIMEOUT');
      assert.equal(out.relaunched, false, 'Must NOT rescue-relaunch when desktop Antigravity.app is still running');
      assert.equal(launched, 0);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('Windows exit gate avoids unfiltered tasklist /V, runs targeted /FI /V only when Antigravity.exe is present, and reports ETIMEDOUT on kill timeout', async () => {
  const missingLock = path.join(os.tmpdir(), `nonexistent-lock-2stage-${process.pid}`);
  const deadKill = () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; };
  const baseOpts = {
    hostPid: 999999,
    cdpPort: 59999,
    cdpAlreadyRefused: true,
    lockfilePath: missingLock,
    killFn: deadKill,
    probeCdpPortFn: async () => ({ status: 'refused' }),
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
  };

  // 1) No Antigravity.exe in base tasklist -> single non-/V call only
  const callsNoAg = [];
  const noAgRes = await evaluateWindowsHostExitGateAsync({
    ...baseOpts,
    execAsync: async (bin, args) => {
      callsNoAg.push([bin, [...args]]);
      assert.equal(args.includes('/V'), false, 'Must not run /V when no Antigravity.exe exists');
      return Buffer.from('"System","4","Services","0","240 K"\r\n"explorer.exe","1200","Console","1","80,000 K"\r\n', 'utf8');
    },
  });
  assert.equal(noAgRes.running, false);
  assert.equal(callsNoAg.length, 1);
  assert.deepEqual(callsNoAg[0], ['tasklist.exe', ['/NH', '/FO', 'CSV']]);

  // 2) Base 5-col Antigravity.exe triggers targeted /FI /V lookup and merges 9-col titles (windowless passes, windowed blocks)
  const baseWithAg = Buffer.from(
    '"System","4","Services","0","240 K"\r\n"Antigravity.exe","53001","Console","1","110,000 K"\r\n',
    'utf8'
  );
  const callsSidecar = [];
  const sidecarPass = await evaluateWindowsHostExitGateAsync({
    ...baseOpts,
    execAsync: async (bin, args) => {
      callsSidecar.push([bin, [...args]]);
      if (!args.includes('/V')) return baseWithAg;
      assert.deepEqual(args, ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH', '/FO', 'CSV', '/V']);
      return Buffer.from('"Antigravity.exe","53001","Console","1","110,000 K","Unknown","HOST\\User","0:00:00","N/A"\r\n', 'utf8');
    },
  });
  assert.equal(sidecarPass.running, false);
  assert.equal(sidecarPass.ignoredSidecars.length, 1);
  assert.equal(callsSidecar.length, 2);

  const windowedBlock = evaluateWindowsHostExitGateSync({
    ...baseOpts,
    exec: (_bin, args) => {
      if (!args.includes('/V')) return baseWithAg;
      assert.deepEqual(args, ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH', '/FO', 'CSV', '/V']);
      return Buffer.from('"Antigravity.exe","53001","Console","1","110,000 K","Running","HOST\\User","0:00:12","Antigravity"\r\n', 'utf8');
    },
  });
  assert.equal(windowedBlock.running, true);
  assert.equal(windowedBlock.blockers[0].pid, 53001);
  assert.equal(windowedBlock.blockers[0].windowTitle, 'Antigravity');

  // 3) Antigravity.exe exits between stage 1 & stage 2 (localized GBK no-match) -> passes safely
  const zhGbkNoMatch = Buffer.from([
    0xd0, 0xc5, 0xcf, 0xa2, 0x3a, 0x20, 0xc3, 0xbb, 0xd3, 0xd0, 0xd4, 0xcb,
    0xd0, 0xd0, 0xb5, 0xc4, 0xc8, 0xce, 0xce, 0xf1, 0xc6, 0xa5, 0xc5, 0xe4,
    0xd6, 0xb8, 0xb6, 0xa8, 0xb1, 0xea, 0xd7, 0xbc, 0xa1, 0xa3, 0x0d, 0x0a,
  ]);
  const exitedMidway = evaluateWindowsHostExitGateSync({
    ...baseOpts,
    exec: (_bin, args) => (args.includes('/V') ? zhGbkNoMatch : baseWithAg),
  });
  assert.equal(exitedMidway.running, false);

  // 4) Malformed stage-2 output fails closed (keeps 5-col row -> <missing-title-col>)
  const malformedStage2 = evaluateWindowsHostExitGateSync({
    ...baseOpts,
    exec: (_bin, args) => (args.includes('/V') ? Buffer.from('garbage-output\r\n', 'utf8') : baseWithAg),
  });
  assert.equal(malformedStage2.running, true);
  assert.equal(malformedStage2.blockers[0].windowTitle, '<missing-title-col>');

  // 5) Killed timeout without err.code surfaces ETIMEDOUT instead of generic ERR
  const timeoutErr = Object.assign(new Error('Command failed'), { code: null, killed: true, signal: 'SIGTERM' });
  const timeoutRes = await evaluateWindowsHostExitGateAsync({
    ...baseOpts,
    execAsync: async () => { throw timeoutErr; },
  });
  assert.equal(timeoutRes.running, true);
  assert.equal(timeoutRes.blockers[0].imageName, '<probe-error:ETIMEDOUT>');
});

test('Issue #453: Windows rescue relaunch avoids unfiltered /V, base tasklist timeout falls back to targeted /FI queries, and loop throttle timestamps post-probe', async () => {
  const missingLock = path.join(os.tmpdir(), `nonexistent-lock-453-${process.pid}`);
  const deadKill = () => { const e = new Error('ESRCH'); e.code = 'ESRCH'; throw e; };
  const timeoutErr = Object.assign(new Error('Command failed'), { code: null, killed: true, signal: 'SIGTERM' });
  const zhGbkNoMatch = Buffer.from([
    0xd0, 0xc5, 0xcf, 0xa2, 0x3a, 0x20, 0xc3, 0xbb, 0xd3, 0xd0, 0xd4, 0xcb,
    0xd0, 0xd0, 0xb5, 0xc4, 0xc8, 0xce, 0xce, 0xf1, 0xc6, 0xa5, 0xc5, 0xe4,
    0xd6, 0xb8, 0xb6, 0xa8, 0xb1, 0xea, 0xd7, 0xbc, 0xa1, 0xa3, 0x0d, 0x0a,
  ]);
  const absentDeps = {
    isPidAliveSync,
    winAntigravityExeRe: WIN_ANTIGRAVITY_EXE_RE,
    isWindowlessTasklistTitle,
    probeWindowsLockfileReleasedSync,
    resolveWindowsAntigravityLockfilePath,
    decodeWindowsConsoleOutput,
    parseCsvFields,
  };

  // 1) checkDesktopHostAbsentAfterFailure never runs unfiltered tasklist /V; returns true when no Antigravity.exe, false when windowed
  const rescueCalls = [];
  const absentClean = await checkDesktopHostAbsentAfterFailure({
    targetPlatform: 'win32',
    hostPid: 999999,
    lastInspect: {},
    hooks: {
      execAsync: async (_bin, args) => {
        rescueCalls.push([...args]);
        assert.equal(args.includes('/V') && !args.includes('/FI'), false, 'Rescue check must NEVER run unfiltered /V');
        return Buffer.from('"System","4","Services","0","240 K"\r\n', 'utf8');
      },
    },
    killFn: deadKill,
    lockfilePath: missingLock,
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
    deps: absentDeps,
  });
  assert.equal(absentClean, true);
  assert.equal(rescueCalls.length, 1);

  const absentWindowed = await checkDesktopHostAbsentAfterFailure({
    targetPlatform: 'win32',
    hostPid: 999999,
    lastInspect: {},
    hooks: {
      execAsync: async (_bin, args) => {
        assert.equal(args.includes('/V') && !args.includes('/FI'), false, 'Rescue check must NEVER run unfiltered /V');
        if (!args.includes('/V')) {
          return Buffer.from('"System","4","Services","0","240 K"\r\n"Antigravity.exe","53100","Console","1","110,000 K"\r\n', 'utf8');
        }
        assert.deepEqual(args, ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH', '/FO', 'CSV', '/V']);
        return Buffer.from('"Antigravity.exe","53100","Console","1","110,000 K","Running","HOST\\User","0:00:05","Antigravity"\r\n', 'utf8');
      },
    },
    killFn: deadKill,
    lockfilePath: missingLock,
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
    deps: absentDeps,
  });
  assert.equal(absentWindowed, false);

  // 2) When unfiltered base tasklist times out, gate falls back to targeted /FI queries (pass on no-match, block on LS, fail-closed on garbage)
  const gateOpts = {
    hostPid: 999999,
    cdpPort: 59999,
    cdpAlreadyRefused: true,
    lockfilePath: missingLock,
    killFn: deadKill,
    probeCdpPortFn: async () => ({ status: 'refused' }),
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
  };

  const fallbackCalls = [];
  const fallbackClear = await evaluateWindowsHostExitGateAsync({
    ...gateOpts,
    execAsync: async (_bin, args) => {
      fallbackCalls.push([...args]);
      if (!args.includes('/FI')) throw timeoutErr;
      return zhGbkNoMatch;
    },
  });
  assert.equal(fallbackClear.running, false, 'Targeted /FI fallback with localized no-match must pass');
  assert.equal(fallbackCalls.length, 4, 'Expected 1 timed-out base call + 3 targeted /FI calls');

  const fallbackLsBlock = evaluateWindowsHostExitGateSync({
    ...gateOpts,
    exec: (_bin, args) => {
      if (!args.includes('/FI')) throw timeoutErr;
      if (args[1] === 'IMAGENAME eq language_server*') {
        return Buffer.from('"language_server.exe","61234","Console","1","90,000 K"\r\n', 'utf8');
      }
      return zhGbkNoMatch;
    },
  });
  assert.equal(fallbackLsBlock.running, true);
  assert.equal(fallbackLsBlock.blockers[0].imageName, 'language_server.exe');

  const fallbackCorrupt = evaluateWindowsHostExitGateSync({
    ...gateOpts,
    exec: (_bin, args) => {
      if (!args.includes('/FI')) throw timeoutErr;
      return Buffer.from('corrupted-non-csv-output\r\n', 'utf8');
    },
  });
  assert.equal(fallbackCorrupt.running, true, 'Malformed targeted fallback output must fail closed');

  // 3) evaluateWindowsFastLoopGuardSync timestamps after tasklist returns so a slow (>500ms) probe still throttles rapid moves
  let fastNow = 80_000;
  let fastExecCalls = 0;
  const fastState = { lastCheckedAt: 0 };
  for (let i = 0; i < 20; i += 1) {
    fastNow += 5;
    const r = evaluateWindowsFastLoopGuardSync({
      lockfilePath: missingLock,
      probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
      lsCheckState: fastState,
      lsCheckIntervalMs: 500,
      nowFn: () => fastNow,
      exec: () => {
        fastExecCalls += 1;
        fastNow += 1500; // tasklist itself takes 1500ms (> 500ms interval)
        return zhGbkNoMatch;
      },
    });
    assert.equal(r.running, false);
  }
  assert.equal(fastExecCalls, 1, 'evaluateWindowsFastLoopGuardSync must throttle after a slow tasklist probe');

  // 4) evaluateWindowsFastLoopGuardSync reports ETIMEDOUT when tasklist is killed on timeout with err.code === null
  const fastTimeout = evaluateWindowsFastLoopGuardSync({
    lockfilePath: missingLock,
    probeLockfileFn: () => ({ released: true, existed: false, status: 'absent' }),
    exec: () => { throw timeoutErr; },
  });
  assert.equal(fastTimeout.running, true);
  assert.equal(fastTimeout.blockers[0].imageName, '<probe-error:ETIMEDOUT>');
});

test('#453 a malformed or blocked probe cannot grant a cached clear interval', () => {
  const state = { lastCheckedAt: 0 };
  for (const output of ['', 'truncated', '"unexpected","0"', '"language_server.exe","42"']) {
    const result = evaluateWindowsFastLoopGuardSync({
      probeLockfileFn: () => ({ released: true }), lsCheckState: state,
      lsCheckIntervalMs: 500, nowFn: () => 1234, exec: () => output,
    });
    assert.equal(result.running, true);
    assert.equal(state.lastCheckedAt, 0);
  }
});
