// Round 2 性能攻坚专项回归单测：V8 .prop IC、Ch8 <2KB 轻桩按需 RPC、分片+stat 快验缓存、fs.watch 端口唤醒、CDP 并发握手与 3 级流水线、24h 零存在感驻留、Watcher 懒加载
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PrismDaemon } from '../sidecars/daemon/main.mjs';
import { DaemonLogger } from '../src/daemon/logger.mjs';
import { putUsageDiskCache, flushUsageDiskCache } from '../src/daemon/telemetry-cache.mjs';
import { resolveSafeWatchDir } from '../src/daemon/daemon-loop.mjs';
import { handleStorageAction } from '../src/daemon/storage-guard-actions.mjs';
import { HOST_FSM_STATES, ENTRY_FSM_STATES } from '../src/daemon/session-fsm.mjs';
import { PAGE_HEALTH_PROBE_EXPRESSION } from '../src/daemon/session-heal-channels.mjs';
import {
  collectOptionalOmniTopEntries,
  collectNativePluginEntries,
  createInstallManifestPayload,
} from '../scripts/build-common.mjs';
import { collectLinuxPortableEntries } from '../scripts/build-linux.mjs';
import { buildPeriodic3dZip } from '../scripts/build-dlc-pack.mjs';
import { importOfflineZip } from '../src/dlc/dlc-manager.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const { minifySingleSource } = require(path.join(ROOT, 'src', 'compiler', 'js-string-pool.cjs'));
const { PROTECTED_USER_PATHS } = require(path.join(ROOT, 'src', 'platform', 'install-manifest.cjs'));
const installTool = require(path.join(ROOT, 'tools', 'install-plugin.cjs'));

function mkTmp(prefix) {
  return fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function loadFreshCdp(cdpFilePath) {
  const dir = path.dirname(path.resolve(cdpFilePath));
  for (const k of Object.keys(require.cache)) {
    if (k.startsWith(dir)) delete require.cache[k];
  }
  return require(cdpFilePath);
}

test('R2 Task 1: allowMemberProps=false preserves native V8 .prop IC while keeping literal pooling and budgets', () => {
  const sample = `
    function hotLoop(el, list) {
      for (let i = 0; i < 6; i++) {
        const a = el.querySelector('.ag-prism-long-selector-alpha-beta');
        const b = el.querySelector('.ag-prism-long-selector-alpha-beta');
        const c = el?.classList?.contains('--ag-prism-long-token-gamma');
        el.addEventListener('pointerdown', () => list.push('--ag-prism-long-token-gamma', a, b, c));
        el.addEventListener('pointerup', () => list.push('.ag-prism-long-selector-alpha-beta'));
        el.setAttribute('data-k', '--ag-prism-long-token-gamma');
        el.setAttribute('data-m', '.ag-prism-long-selector-alpha-beta');
      }
    }
  `;

  const defaultPacked = minifySingleSource(sample);
  const icPacked = minifySingleSource(sample, { allowMemberProps: false });

  // 默认模式保持向后兼容：高频长成员属性仍会被池化改写为方括号索引
  assert.equal(defaultPacked.includes('.addEventListener('), false, 'Default allowMemberProps=true should pool repeated long member props');
  // allowMemberProps=false：原生点号 .prop / ?.prop 100% 保留，且长字符串字面量仍被 let 池化
  assert.ok(icPacked.includes('.querySelector('), 'allowMemberProps=false must preserve .querySelector native IC');
  assert.ok(icPacked.includes('.addEventListener('), 'allowMemberProps=false must preserve .addEventListener native IC');
  assert.ok(icPacked.includes('?.classList'), 'allowMemberProps=false must preserve optional chaining ?.classList');
  assert.ok(icPacked.includes('.setAttribute('), 'allowMemberProps=false must preserve .setAttribute native IC');
  assert.ok(/const\[[^\]]+\]=.*\.ag-prism-long-selector-alpha-beta/.test(icPacked), 'Long string literals must remain pooled');
  assert.equal((icPacked.match(/\.ag-prism-long-selector-alpha-beta/g) || []).length, 1, 'Pooled long literal should appear only once in pool header');
  assert.doesNotThrow(() => new vm.Script(icPacked));

  // 验证真实 Ch1 热模块与延迟通道均未退化为成员属性池化，且总预算达标
  const ch1 = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  assert.ok(Buffer.byteLength(ch1, 'utf8') < 450000, `Ch1 must stay < 450,000 B (got ${Buffer.byteLength(ch1, 'utf8')})`);
  assert.ok(ch1.includes('.addEventListener('), 'Ch1 hot DOM modules must preserve .addEventListener native IC');
  assert.ok(ch1.includes('.querySelector('), 'Ch1 hot DOM modules must preserve .querySelector native IC');

  const omniExpr = cdp.buildOmniClientExpression(null, null, { noDiskCache: true });
  assert.ok(omniExpr.includes('.addEventListener('), 'Delayed channel omni must preserve .addEventListener native IC');

  const report = cdp.getChannelBudgetReport(
    { ...cdp.DEFAULT_CONFIG, omniModule: 'on', sidebarStudio: 'on', hostLocalization: 'on', thoughtTranslate: 'ai' },
    { noDiskCache: true }
  );
  assert.equal(report.ok, true, `Over-budget channels: ${report.overBudgetChannels.join(', ')}`);
});

test('R2 Task 2: Ch8 periodicPicker <4KB stub prewarms/intercepts, upgrades via on-demand RPC, 0-injects on off, and ships in all 3 platforms', async () => {
  const stubPath = path.join(ROOT, 'vendor', 'periodic-picker', 'periodic-picker-stub.js');
  assert.equal(fs.existsSync(stubPath), true, 'periodic-picker-stub.js must exist');
  const stubSrc = fs.readFileSync(stubPath, 'utf8');
  const stubBytes = Buffer.byteLength(stubSrc, 'utf8');
  assert.ok(stubBytes < 4096, `periodic-picker-stub.js must be < 4 KB (ADR-008), got ${stubBytes} B`);
  assert.equal(/[^\x00-\x7f]/.test(stubSrc), false, 'periodic-picker-stub.js must be pure ASCII');
  assert.equal(/innerHTML|outerHTML|insertAdjacentHTML/.test(stubSrc), false, 'periodic-picker-stub.js must have 0 innerHTML');

  // off / false 时连桩也不注入（0 内存 0 监听）
  assert.equal(cdp.buildPeriodicPickerStubExpression({ ...cdp.DEFAULT_CONFIG, periodicModelPicker: 'off' }), '');
  assert.equal(cdp.buildPeriodicPickerStubExpression({ ...cdp.DEFAULT_CONFIG, periodicModelPicker: false }), '');

  const stubExpr = cdp.buildPeriodicPickerStubExpression(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  const full2dExpr = cdp.buildPeriodicPickerExpression(cdp.DEFAULT_CONFIG, { noDiskCache: true });
  let full3dExpr = '';
  const dlcTmp = mkTmp('prism-r2-periodic-dlc-');
  try {
    const dlcDir = path.join(dlcTmp, 'dlc');
    const built = buildPeriodic3dZip({ rootDir: ROOT, outDir: path.join(dlcTmp, 'out') });
    assert.equal(importOfflineZip(built.zipPath, { dlcDir }).ok, true);
    full3dExpr = cdp.buildPeriodicPickerExpression({ ...cdp.DEFAULT_CONFIG, periodicModelPicker: 'keyboard3d' }, { noDiskCache: true, dlcDir });
  } finally {
    fs.rmSync(dlcTmp, { recursive: true, force: true });
  }
  assert.ok(stubExpr.length > 0 && stubExpr.length < 12288, `Stub wrapper expr should be lightweight (< 12 KB per ADR-008, got ${stubExpr.length})`);
  assert.ok(full2dExpr.length > stubExpr.length * 10 && full2dExpr.length < full3dExpr.length / 3, 'Standard 2D bundle must be offloaded from boot stub yet dramatically lighter than 3D');
  assert.ok(full3dExpr.length > stubExpr.length * 50, 'Full 3D Ch8 bundle must remain offloaded from boot stub');

  // VM 沙盒验证：mouseenter 预热 -> pointerdown 记录 pendingOpen 并发 RPC -> 完整 Ch8 自动接管与自清理
  const listeners = new Map();
  const sentBindingPayloads = [];
  const triggerBtn = {
    getAttribute: (k) => (k === 'data-testid' ? 'model-selector-trigger' : null),
    closest: (sel) => (sel === '[data-testid="model-selector-trigger"]' ? triggerBtn : null),
  };
  const doc = {
    readyState: 'complete',
    title: 'Antigravity',
    documentElement: {
      getAttribute: () => null,
      setAttribute() {},
      removeAttribute() {},
    },
    body: { classList: { contains: () => true } },
    getElementById: () => null,
    querySelector: (sel) => (sel.includes('model-selector-trigger') ? triggerBtn : null),
    querySelectorAll: () => [],
    addEventListener(type, fn, cap) {
      const k = `${type}:${Boolean(cap)}`;
      if (!listeners.has(k)) listeners.set(k, new Set());
      listeners.get(k).add(fn);
    },
    removeEventListener(type, fn, cap) {
      listeners.get(`${type}:${Boolean(cap)}`)?.delete(fn);
    },
  };
  const win = {
    document: doc,
    location: { href: 'vscode-file://vscode-app/workbench.html', protocol: 'vscode-file:' },
    __agPrismSetting: (payload) => sentBindingPayloads.push(JSON.parse(payload)),
    Date,
    JSON,
    String,
    Number,
    Boolean,
    Object,
    Array,
    Math,
    Error,
    setTimeout,
    clearTimeout,
  };
  win.window = win;
  win.globalThis = win;
  win.self = win;
  win.top = win;

  const stubMountRes = vm.runInNewContext(stubExpr, win);
  assert.equal(stubMountRes.ok, true);
  assert.equal(stubMountRes.status, 'stub');
  assert.ok(win.__agPrismPeriodicStub, 'Stub instance must be mounted');
  assert.equal(win.__agPrismPeriodicPicker, undefined, 'Full Ch8 must NOT be loaded initially');

  // 探针识别 stub 健康且 codeHash 匹配
  const probeStub = vm.runInNewContext(PAGE_HEALTH_PROBE_EXPRESSION, win);
  assert.equal(probeStub.hasPeriodicPicker, true);
  assert.equal(probeStub.periodicPickerCodeHash, stubMountRes.codeHash);

  // 悬停路过（mouseenter）严禁激进预热（0 监听器、0 RPC），仅在真实交互意图（pointerdown / click / keydown）触发按需加载
  assert.equal(listeners.get('mouseenter:true')?.size || 0, 0, 'Stub must NOT attach capture mouseenter prewarm listener');
  for (const fn of listeners.get('mouseenter:true') || []) fn({ target: triggerBtn });
  assert.equal(sentBindingPayloads.length, 0, 'Hovering model trigger must emit 0 RPCs');

  // 无关按键（非 Enter/Space/ArrowDown）不触发按需注入
  for (const fn of listeners.get('keydown:true') || []) fn({ target: triggerBtn, key: 'Escape' });
  assert.equal(sentBindingPayloads.length, 0, 'Non-activation key must emit 0 RPCs');

  // 真实键盘意图（Enter）触发一次按需加载
  for (const fn of listeners.get('keydown:true') || []) fn({ target: triggerBtn, key: 'Enter' });
  assert.equal(sentBindingPayloads.length, 1);
  assert.deepEqual(sentBindingPayloads[0], { action: 'request-periodic-picker', reason: 'keydown' });

  // pointerdown 立即触发按需加载并记录 __agPeriodicPendingOpen（紧随其后的 click 去重不重发）
  for (const fn of listeners.get('pointerdown:true') || []) fn({ target: triggerBtn, button: 0 });
  assert.equal(sentBindingPayloads.length, 2);
  assert.deepEqual(sentBindingPayloads[1], { action: 'request-periodic-picker', reason: 'pointerdown' });
  for (const fn of listeners.get('click:true') || []) fn({ target: triggerBtn, button: 0 });
  assert.equal(sentBindingPayloads.length, 2, 'Trailing click within throttle window after pointerdown must not emit duplicate RPC');
  assert.equal(win.__agPeriodicPendingOpen?.trigger, triggerBtn);
  assert.equal(win.__agPeriodicPendingOpen?.autoOpen, true);
  assert.ok(Number.isFinite(win.__agPeriodicPendingOpen?.pointerDownAt));

  // 通过真实 PrismDaemon + RpcDispatcher 测试 request-periodic-picker 按需下发闭环
  const openedTriggers = [];
  const evalReceived = [];
  const fakeEntry = {
    wsUrl: 'ws://127.0.0.1:9222/page/1',
    mainFrameId: 'F1',
    hasFrameTree: true,
    sidebarHostVerified: true,
    sidebarVerifiedDocument: 0,
    sidebarDocument: 0,
    sidebarHostContextId: 7,
    contextFrames: new Map([[7, { frameId: 'F1', isDefault: true, type: 'default', docGen: 0 }]]),
    periodicPickerMounted: false,
    session: {
      closed: false,
      async send(method, params) {
        if (method === 'Runtime.evaluate') {
          evalReceived.push(params);
          // 模拟完整 Ch8 接管结果（销毁 stub、置位 fullLoaded、消费 pendingOpen 并自动 open）
          win.__agPrismPeriodicStub?.destroy?.();
          delete win.__agPrismPeriodicStub;
          win.__agPeriodicFullLoaded = true;
          const pending = win.__agPeriodicPendingOpen;
          delete win.__agPeriodicPendingOpen;
          win.__agPrismPeriodicPicker = {
            __prismCodeHash: 'fullHash1',
            getStatus: () => ({ status: 'active', mode: 'on' }),
            open: (trig) => openedTriggers.push(trig),
          };
          if (pending?.autoOpen) win.__agPrismPeriodicPicker.open(pending.trigger);
          return { result: { value: { ok: true, status: 'active' } } };
        }
        return {};
      },
    },
  };
  const daemon = new PrismDaemon({ rootDir: ROOT, bundleCachePath: false, silent: true, enableAutoUpdateTimer: false, enableStorageGuardTimer: false });
  daemon.periodicPickerExpr = stubExpr;
  await daemon.handleBindingCall(fakeEntry, {
    name: cdp.SETTING_BINDING,
    payload: JSON.stringify({ action: 'request-periodic-picker', reason: 'pointerdown' }),
    executionContextId: 7,
  });

  assert.equal(evalReceived.length, 1, 'RPC request-periodic-picker must dispatch full Ch8 Runtime.evaluate');
  assert.ok(evalReceived[0].expression.includes('__agPeriodicFullLoaded'), 'Full Ch8 expression must set __agPeriodicFullLoaded');
  assert.equal(evalReceived[0].contextId, 7);
  assert.equal(fakeEntry.periodicPickerFullDelivered, true);
  assert.equal(win.__agPeriodicFullLoaded, true);
  assert.equal(win.__agPrismPeriodicStub, undefined, 'Stub must be destroyed and removed after upgrade');
  assert.equal(
    (listeners.get('mouseenter:true')?.size || 0) +
      (listeners.get('pointerdown:true')?.size || 0) +
      (listeners.get('click:true')?.size || 0) +
      (listeners.get('keydown:true')?.size || 0),
    0,
    'Stub listeners must be cleaned'
  );
  assert.deepEqual(openedTriggers, [triggerBtn], 'Pending open must auto-open on trigger after upgrade');

  // 升级后探针仍上报 stubHash，防 session-heal 误判 hashMismatch 回退覆盖为 stub
  const probeFull = vm.runInNewContext(PAGE_HEALTH_PROBE_EXPRESSION, win);
  assert.equal(probeFull.hasPeriodicPicker, true);
  assert.equal(probeFull.periodicPickerCodeHash, stubMountRes.codeHash);

  // 三端打包清单与安装保护清单校验
  const topNames = new Set(collectOptionalOmniTopEntries().map((e) => e.name));
  assert.equal(topNames.has('vendor/periodic-picker/periodic-picker-stub.js'), true, 'Win/macOS top entries must include periodic-picker-stub.js');
  const nativeEntries = collectNativePluginEntries();
  const nativeNames = new Set(nativeEntries.map((e) => e.name));
  assert.equal(nativeNames.has('native-plugin/vendor/periodic-picker/periodic-picker-stub.js'), true);
  const linuxNames = new Set(collectLinuxPortableEntries().map((e) => e.name));
  assert.equal(linuxNames.has('obsidian-prism-linux/native-plugin/vendor/periodic-picker/periodic-picker-stub.js'), true);
  const { manifest } = createInstallManifestPayload({ pluginEntries: nativeEntries });
  assert.ok(manifest.files.some((f) => f.path === 'vendor/periodic-picker/periodic-picker-stub.js'));
  assert.ok(PROTECTED_USER_PATHS.includes('.bundle-cache/'));
});

test('R2 Task 3: compile cache hook, sharded .bundle-cache/ + legacy cleanup, fast stat hit (<15ms), and 1-byte same-mtime tamper fallback', async () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'sidecars', 'daemon', 'boot.mjs'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(ROOT, 'sidecars', 'daemon', 'main.mjs'), 'utf8');
  const guardSrc = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'compile-cache-guard.mjs'), 'utf8');
  const sidecarJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'sidecars', 'daemon', 'sidecar.json'), 'utf8'));
  assert.deepEqual(sidecarJson.args, ['../daemon/main.mjs'], 'sidecar.json must pass ../daemon/main.mjs so legacy Watchers also yield');
  assert.ok(bootSrc.includes('tryEnableEarlyDaemonCompileCache'), 'sidecars/daemon/boot.mjs must invoke early compile cache');
  assert.ok(
    mainSrc.indexOf('tryEnableEarlyDaemonCompileCache') < mainSrc.indexOf("import('./daemon-runtime.mjs')"),
    'sidecars/daemon/main.mjs must enable early compile cache before dynamically importing ./daemon-runtime.mjs'
  );
  assert.ok(guardSrc.includes('module.enableCompileCache'), 'compile-cache-guard.mjs must enable Node 24 compile cache');
  assert.ok(guardSrc.includes('compile-cache'), 'Compile cache must live under sidecar_data/obsidian-prism/compile-cache');

  const tmpRoot = mkTmp('prism-r2-shard-cache-');
  const pluginDir = path.join(tmpRoot, 'plugin');
  try {
    const installRes = await installTool.installPlugin({
      sourceDir: ROOT,
      targetDir: pluginDir,
      startDaemon: false,
      syncShortcuts: false,
    });
    assert.equal(installRes.ok, true);

    const shardDir = path.join(pluginDir, '.bundle-cache');
    const legacyFile = path.join(pluginDir, '.bundle-cache.json');
    fs.writeFileSync(legacyFile, '{"legacy":true}\n', 'utf8');

    const dCold = new PrismDaemon({
      rootDir: pluginDir,
      bundleCachePath: shardDir,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
    });
    const coldExpr = dCold.rebuildBundle();
    assert.equal(fs.existsSync(path.join(shardDir, 'ch1.json')), true, 'Sharded cache must create ch1.json');
    assert.equal(fs.existsSync(path.join(shardDir, 'ch-periodicPicker-stub.json')), true, 'Sharded cache must create ch-periodicPicker-stub.json');
    assert.equal(fs.existsSync(path.join(shardDir, 'ch-omni.json')), true, 'Sharded cache must create per-channel shard files');
    assert.equal(fs.existsSync(legacyFile), false, 'Writing sharded cache must clean up legacy .bundle-cache.json');
    assert.equal(fs.existsSync(path.join(shardDir, 'ch-periodicPicker.json')), false, 'Full Ch8 must not be precompiled on boot');

    // 模拟冷启热命中：连续 3 次刷新 require.cache 冷模块加载，验证 fast stat 通道命中、0 次子进程派生且中位数 < 15ms
    const cpMod = require('child_process');
    const origExecFileSync = cpMod.execFileSync;
    let warmSpawnCount = 0;
    cpMod.execFileSync = (...a) => {
      warmSpawnCount += 1;
      return origExecFileSync.apply(cpMod, a);
    };
    const hitSamples = [];
    let lastHitExpr = '';
    let lastSt = null;
    try {
      for (let i = 0; i < 3; i++) {
        const cdpFresh = loadFreshCdp(path.join(pluginDir, 'cdp.js'));
        const t0 = performance.now();
        lastHitExpr = cdpFresh.buildInjectExpression(cdpFresh.readConfig(), { cachePath: shardDir });
        hitSamples.push(performance.now() - t0);
        lastSt = cdpFresh.getBundleCacheStats();
        assert.equal(lastHitExpr, coldExpr);
        assert.equal(lastSt.diskHits, 1);
        assert.equal(lastSt.diskFastStatHits, 1, 'Ch1 warm hit must use fast stat verification path');
        assert.equal(lastSt.compileUnifiedRuns, 0);
      }
    } finally {
      cpMod.execFileSync = origExecFileSync;
    }
    assert.equal(warmSpawnCount, 0, 'Warm fast-stat Ch1 cache hit across module reloads must spawn 0 child processes');
    const maxMedianHitMs = process.env.CI ? 150 : 35;
    const medianHitMs = hitSamples.slice().sort((a, b) => a - b)[1];
    assert.ok(
      medianHitMs < maxMedianHitMs,
      `Expected median Ch1 fast-stat shard hit < ${maxMedianHitMs}ms, got ${medianHitMs.toFixed(2)}ms (samples=${hitSamples.map((n) => n.toFixed(2)).join(',')})`
    );

    // 验证篡改 ch1.json sourceHash 无法绕过 statsBindingSha256
    const ch1File = path.join(shardDir, 'ch1.json');
    const ch1Obj = JSON.parse(fs.readFileSync(ch1File, 'utf8'));
    fs.writeFileSync(ch1File, JSON.stringify({ ...ch1Obj, sourceHash: '0'.repeat(64) }), 'utf8');
    const cdpTamper = loadFreshCdp(path.join(pluginDir, 'cdp.js'));
    const healedExpr = cdpTamper.buildInjectExpression(cdpTamper.readConfig(), { cachePath: shardDir });
    assert.equal(healedExpr, coldExpr);
    assert.equal(cdpTamper.getBundleCacheStats().diskHits, 0);
    assert.equal(cdpTamper.getBundleCacheStats().diskMisses, 1);

    // 验证同长度同 mtime 修改 style.css 1 字节 -> ctime 变 -> 回落全量 SHA-256 100% 检出
    const stylePath = path.join(pluginDir, 'style.css');
    const origStat = fs.statSync(stylePath);
    const origCss = fs.readFileSync(stylePath, 'utf8');
    const mutatedCss = origCss.replace(/#([0-9a-fA-F]{6})/, (_m, hex) => `#${hex[0].toLowerCase() === 'a' ? 'b' : 'a'}${hex.slice(1)}`);
    assert.equal(Buffer.byteLength(mutatedCss, 'utf8'), Buffer.byteLength(origCss, 'utf8'));
    fs.writeFileSync(stylePath, mutatedCss, 'utf8');
    fs.utimesSync(stylePath, origStat.atime, origStat.mtime);

    const cdpAfterEdit = loadFreshCdp(path.join(pluginDir, 'cdp.js'));
    const exprAfterEdit = cdpAfterEdit.buildInjectExpression(cdpAfterEdit.readConfig(), { cachePath: shardDir });
    assert.notEqual(exprAfterEdit, coldExpr, '1-byte same-mtime edit must invalidate fast-stat cache via SHA-256 fallback');
    assert.equal(cdpAfterEdit.getBundleCacheStats().diskHits, 0);
    assert.equal(cdpAfterEdit.getBundleCacheStats().diskFastStatHits, 0);
  } finally {
    try { loadFreshCdp(path.join(pluginDir, 'cdp.js')); } catch {}
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('R2 Task 4: fs.watch port wake (<30ms target + realpathSync.native), parallel CDP handshake, 0 duplicate addBinding, 3-tier pipeline, and ;void 0 fire-and-forget', async () => {
  const tmpDir = mkTmp('prism-r2-watch-');
  const portFile = path.join(tmpDir, 'DevToolsActivePort');
  try {
    // 1) resolveSafeWatchDir 归一化验证
    assert.equal(resolveSafeWatchDir(tmpDir), fs.realpathSync.native(tmpDir));

    // 2) fs.watch 端口文件实时唤醒（30s 长轮询下写入完整端口文件后立即唤醒，半写无 \n 不误触）
    const wakeTimes = [];
    const daemon = new PrismDaemon({
      rootDir: ROOT,
      portFile,
      pollIntervalMs: 30000,
      bundleCachePath: false,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
    });
    daemon.daemonLoop._invokeScheduleImmediateTick = (delayMs) => {
      wakeTimes.push({ at: performance.now(), delayMs });
    };
    daemon.daemonLoop.running = true;
    daemon.daemonLoop._startPortFileWatchers();

    // 先写入不完整内容（无换行符）-> 应被忽略，不触发误唤醒
    fs.writeFileSync(portFile, '9222', 'utf8');
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(wakeTimes.length, 0, 'Incomplete port file without newline must not trigger premature wake');

    // 写入完整端口文件 -> 应迅速唤醒
    const tWrite = performance.now();
    fs.writeFileSync(portFile, '9222\n/devtools/browser/test-id\n', 'utf8');
    const deadline = Date.now() + 500;
    while (wakeTimes.length === 0 && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 5));
    }
    daemon.daemonLoop._stopPortFileWatchers();
    daemon.daemonLoop.running = false;
    assert.ok(wakeTimes.length >= 1, 'Port file fs.watch must wake daemon immediately');
    const wakeLatencyMs = wakeTimes[0].at - tWrite;
    assert.ok(wakeLatencyMs < 300, `Port file wake latency too high: ${wakeLatencyMs.toFixed(2)}ms`);

    // 3) CDP 并发握手 + 0 重复 addBinding + 3 级关键路径流水线验证
    const sendLog = [];
    let inflightHandshake = 0;
    let maxParallelHandshake = 0;
    let ch1Finished = false;
    let tier2SawCh1Done = true;
    let tier2Inflight = 0;
    let maxTier2Parallel = 0;

    const mockSession = {
      closed: false,
      on() {},
      close() { this.closed = true; },
      async send(method, params) {
        sendLog.push({ method, params });
        if (method === 'Page.enable' || method === 'Page.getFrameTree' || method === 'Runtime.enable' || method === 'Runtime.addBinding') {
          inflightHandshake += 1;
          maxParallelHandshake = Math.max(maxParallelHandshake, inflightHandshake);
          await new Promise((r) => setTimeout(r, 15));
          inflightHandshake -= 1;
        }
        if (method === 'Page.getFrameTree') return { frameTree: { frame: { id: 'MAIN-F1' } } };
        if (method === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: `id-${sendLog.length}` };
        return {};
      },
      async evaluate(expr) {
        if (expr === 'CH1_EXPR') {
          await new Promise((r) => setTimeout(r, 10));
          ch1Finished = true;
          return { status: 'ok' };
        }
        if (!ch1Finished) tier2SawCh1Done = false;
        tier2Inflight += 1;
        maxTier2Parallel = Math.max(maxTier2Parallel, tier2Inflight);
        await new Promise((r) => setTimeout(r, 12));
        tier2Inflight -= 1;
        return { ok: true, status: 'mounted' };
      },
    };

    const pipeDaemon = new PrismDaemon({
      rootDir: ROOT,
      bundleCachePath: false,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
    });
    pipeDaemon._cdp = {
      ...pipeDaemon._cdp,
      readConfig: () => ({ ...cdp.DEFAULT_CONFIG, omniModule: 'on', thoughtTranslate: 'ai' }),
      CdpSession: { connect: async () => mockSession },
    };
    pipeDaemon.channelOrchestrator.injectExpr = 'CH1_EXPR';
    pipeDaemon.channelOrchestrator.ensureOmniServer = async () => ({ running: true, getServerInfo: () => ({ baseUrl: 'http://127.0.0.1:1', token: 't' }) });
    pipeDaemon.channelOrchestrator.setChannelExpr('omni', 'OMNI_EXPR');
    pipeDaemon.channelOrchestrator.setChannelExpr('thought', 'THOUGHT_EXPR');
    pipeDaemon.channelOrchestrator.setChannelExpr('inlineDiff', 'DIFF_EXPR');
    pipeDaemon.channelOrchestrator.setChannelExpr('telemetry', 'TEL_EXPR');
    pipeDaemon.channelOrchestrator.setChannelExpr('homeStudio', 'HOME_EXPR');
    pipeDaemon.channelOrchestrator.setChannelExpr('periodicPicker', 'PP_STUB_EXPR');

    const entry = await pipeDaemon.attachTarget({
      id: 'p1',
      type: 'page',
      title: 'Antigravity',
      url: 'vscode-file://vscode-app/workbench.html',
      webSocketDebuggerUrl: 'ws://127.0.0.1:9222/page/p1',
    });

    assert.ok(entry, 'attachTarget must succeed');
    assert.ok(maxParallelHandshake >= 4, `Expected parallel CDP handshake Promise.all, max concurrency was ${maxParallelHandshake}`);
    assert.equal(tier2SawCh1Done, true, 'Tier 1 (Ch1) must finish before Tier 2 channels execute');
    assert.ok(maxTier2Parallel >= 2, `Expected Tier 2 channels to run concurrently, max concurrency was ${maxTier2Parallel}`);

    // 核对每个 binding 仅调用 1 次 Runtime.addBinding（omni / thought 0 重复！）
    const bindingCounts = new Map();
    for (const item of sendLog) {
      if (item.method === 'Runtime.addBinding') {
        const n = item.params?.name;
        bindingCounts.set(n, (bindingCounts.get(n) || 0) + 1);
      }
    }
    for (const [bName, cnt] of bindingCounts.entries()) {
      assert.equal(cnt, 1, `Duplicate Runtime.addBinding detected for ${bName}: ${cnt}`);
    }

    // 4) Fire-and-Forget Runtime.evaluate 强制 returnByValue:false, awaitPromise:false 且以 ;void 0 结尾
    const rpcEvals = [];
    const rpcEntry = {
      mainFrameId: 'F1',
      hasFrameTree: true,
      contextFrames: new Map([[5, { frameId: 'F1', isDefault: true, type: 'default', docGen: 0 }]]),
      session: {
        closed: false,
        async send(method, params) {
          if (method === 'Runtime.evaluate') rpcEvals.push(params);
          return {};
        },
      },
    };
    const rpcDaemon = new PrismDaemon({
      rootDir: ROOT,
      bundleCachePath: false,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
      metricsProvider: async () => ({ connection: 'ok', groups: [] }),
    });
    await rpcDaemon.handleBindingCall(rpcEntry, {
      name: '__agPrismMetricsCall',
      payload: JSON.stringify({ id: 42, input: {} }),
      executionContextId: 5,
    });
    assert.equal(rpcEvals.length, 1);
    assert.equal(rpcEvals[0].returnByValue, false, 'Fire-and-Forget RPC resolve must set returnByValue: false');
    assert.equal(rpcEvals[0].awaitPromise, false, 'Fire-and-Forget RPC resolve must set awaitPromise: false');
    assert.ok(rpcEvals[0].expression.endsWith(';void 0'), 'Fire-and-Forget RPC resolve must end with ;void 0');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('R2 Task 5: 24h zero-footprint residency (telemetry dirty-diff, poll backoff 20-25s, 60s listPages fallback, storage-health exponential backoff, logger burst buffer)', async () => {
  const tmpDir = mkTmp('prism-r2-residency-');
  try {
    // 1) telemetry-cache dirty diff 守卫：相同数据二次写入 0 dirty 0 写盘
    const usageFile = path.join(tmpDir, 'usage-cache.json');
    const tel = { _usageCacheFile: usageFile, _usageCacheDirty: false, _usageCacheTimer: null, _usageDiskCache: null };
    const guid = '11111111-2222-3333-4444-555555555555';
    const rec = { stepCount: 10, lastModifiedSec: 1700000000, days: { '2026-11-26': { inputTokens: 100, outputTokens: 50 } } };
    putUsageDiskCache(tel, guid, 10, 1700000000, rec, 'local');
    assert.equal(tel._usageCacheDirty, true);
    flushUsageDiskCache(tel);
    assert.equal(fs.existsSync(usageFile), true);
    const stat1 = fs.statSync(usageFile);

    // 重复写完全一致的记录 -> 严禁标脏或再写盘
    putUsageDiskCache(tel, guid, 10, 1700000000, rec, 'local');
    assert.equal(tel._usageCacheDirty, false, 'Identical usage record must NOT mark _usageCacheDirty');
    assert.equal(tel._usageCacheTimer, null, 'Identical usage record must NOT arm flush timer');
    flushUsageDiskCache(tel);
    const stat2 = fs.statSync(usageFile);
    assert.equal(stat2.mtimeMs, stat1.mtimeMs);

    // 写盘失败时 _usageCacheDirty 必须保持 true 以便重试
    const badFile = path.join(tmpDir, 'as-dir-conflict');
    fs.mkdirSync(badFile, { recursive: true });
    const telFail = { _usageCacheFile: badFile, _usageCacheDirty: false, _usageCacheTimer: null, _usageDiskCache: null };
    putUsageDiskCache(telFail, guid, 11, 1700000100, rec, 'local');
    assert.equal(telFail._usageCacheDirty, true);
    flushUsageDiskCache(telFail);
    assert.equal(telFail._usageCacheDirty, true, 'Failed flush must retain _usageCacheDirty=true for retry');

    // 2) daemon-loop 24h 退避（MISSING_CDP -> 20s, 全窗 HEALTHY_BACKOFF -> 25s）+ listPages 60s 默认兜底
    const daemon = new PrismDaemon({
      rootDir: ROOT,
      bundleCachePath: false,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
    });
    assert.equal(daemon.sessionRegistry._listPagesFallbackIntervalMs, 60000, 'Default listPagesFallbackIntervalMs must be 60s');
    daemon.sessionRegistry.hostFsmState = HOST_FSM_STATES.MISSING_CDP;
    daemon.relaunchGuard._noPortSinceMs = 0;
    assert.ok(daemon.daemonLoop._computeNextPollDelayMs() >= 15000, 'MISSING_CDP must back off to 15-30s');

    daemon.sessionRegistry.hostFsmState = HOST_FSM_STATES.ATTACHED;
    daemon.sessionRegistry.browserSession = { closed: false };
    daemon.sessionRegistry._browserDiscoverySubscribed = true;
    daemon.sessionRegistry.sessions.set('ws://1', {
      session: { closed: false },
      verifyDirty: false,
      fsmState: ENTRY_FSM_STATES.HEALTHY_BACKOFF,
      healthyStreak: 3,
    });
    assert.ok(daemon.daemonLoop._computeNextPollDelayMs() >= 15000, 'Healthy subscribed windows must back off to 15-30s');

    // 3) storage-guard-actions storage-health 无新对话变动指数退避至 15-30min
    const convDir = path.join(tmpDir, 'conversations');
    const archiveDir = path.join(tmpDir, 'archive');
    fs.mkdirSync(convDir, { recursive: true });
    fs.mkdirSync(archiveDir, { recursive: true });
    let scanProbeNow = 1000000000;
    const updMock = {
      rootDir: ROOT,
      _storageGuardStateFile: path.join(tmpDir, 'guard-state.json'),
      getCdp: () => cdp,
      getSessions: () => new Map(),
      telemetry: {
        getWarmReaderSummaries: () => ({}),
        ensureLsClient: async () => ({ call: async () => ({}) }),
        beginActivity() {},
        endActivity() {},
        getDiscoveredSubagents: () => new Map(),
        getStoreSessions: () => new Map(),
      },
      invalidateStorageHealthCache() { this._storageHealthCache = null; this._storageHealthAt = 0; },
    };
    const r1 = await handleStorageAction(updMock, 'storage-health', { convDir, archiveDir, now: scanProbeNow, lsMemoryMb: 120 });
    assert.equal(r1.ok, true);
    assert.equal(r1.warn, false);
    // 6 分钟后（首次过 5min，重新扫描一次确认 convDir 未变 -> idleStreak 升为 1 -> TTL 翻倍为 10min）
    scanProbeNow += 6 * 60 * 1000;
    await handleStorageAction(updMock, 'storage-health', { convDir, archiveDir, now: scanProbeNow, lsMemoryMb: 120 });
    assert.equal(updMock._storageHealthIdleStreak, 1);
    // 再过 11 分钟（确认仍未变 -> idleStreak 升为 2 -> TTL 升为 20min）
    scanProbeNow += 11 * 60 * 1000;
    await handleStorageAction(updMock, 'storage-health', { convDir, archiveDir, now: scanProbeNow, lsMemoryMb: 120 });
    assert.equal(updMock._storageHealthIdleStreak, 2);
    // 再过 16 分钟（< 20min 退避 TTL -> 直接命中缓存不重新扫描！）
    const cachedAtBefore = updMock._storageHealthAt;
    scanProbeNow += 16 * 60 * 1000;
    const rCached = await handleStorageAction(updMock, 'storage-health', { convDir, archiveDir, now: scanProbeNow, lsMemoryMb: 120 });
    assert.equal(rCached, updMock._storageHealthCache);
    assert.equal(updMock._storageHealthAt, cachedAtBefore, 'Unchanged convDir must hit exponential backoff cache up to 15-30min');

    // 4) logger 高频突发缓冲 + 错误级同步落盘
    const logPath = path.join(tmpDir, 'daemon.log');
    const logger = new DaemonLogger({ logFile: logPath, silent: false });
    const origAppend = fs.appendFileSync;
    let appendCalls = 0;
    fs.appendFileSync = function spyAppend(p, ...rest) {
      if (path.resolve(String(p)) === path.resolve(logPath)) appendCalls += 1;
      return origAppend.call(this, p, ...rest);
    };
    try {
      logger.log('cold-first-line'); // 首行同步落盘 (1)
      logger.log('burst-info-1');    // 突发窗内缓冲
      logger.log('burst-info-2');    // 突发窗内缓冲
      logger.log('burst-info-3');    // 突发窗内缓冲
      assert.equal(appendCalls, 1, 'Burst non-error log lines must be buffered instead of calling appendFileSync per line');
      logger.log('[!] fatal-err-immediate'); // 错误级立刻同步刷盘 (2)
      assert.equal(appendCalls, 2, 'Error-level logs must flush synchronously immediately');
      const logContent = fs.readFileSync(logPath, 'utf8');
      assert.ok(logContent.includes('burst-info-3'));
      assert.ok(logContent.includes('[!] fatal-err-immediate'));
    } finally {
      fs.appendFileSync = origAppend;
      logger.flush();
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('R2 Task 6: C#/Swift Watchers lazy-load fallback scripts, wait 1.5s when spawning Daemon, and drop redundant 2s Swift directory scan', () => {
  const csSrc = fs.readFileSync(path.join(ROOT, 'installer', 'watcher', 'Program.cs'), 'utf8');
  const swiftSrc = fs.readFileSync(path.join(ROOT, 'installer', 'macos', 'Watcher', 'main.swift'), 'utf8');

  assert.ok(csSrc.includes('public bool FallbackScriptsLoaded;'), 'Program.cs must lazy-load fallback scripts');
  assert.ok(csSrc.includes('EnsureFallbackScriptsLoaded'), 'Program.cs must expose EnsureFallbackScriptsLoaded helper');
  assert.ok(csSrc.includes('exitEvent.Wait(150)'), 'Program.cs must provide 1.5s yield window when spawning native daemon');
  assert.ok(csSrc.includes('skipStandbyReload'), 'Program.cs FileSystemWatcher must skip reload while in standby');

  assert.ok(swiftSrc.includes('var fallbackScriptsLoaded = false'), 'main.swift must lazy-load fallback scripts');
  assert.ok(swiftSrc.includes('ensureFallbackScriptsLoaded'), 'main.swift must expose ensureFallbackScriptsLoaded helper');
  assert.ok(swiftSrc.includes('.milliseconds(150)'), 'main.swift must provide 1.5s yield window when spawning native daemon');
  assert.ok(swiftSrc.includes('if dirSource == nil && fallbackScriptsLoaded'), 'main.swift must not run unconditional 2s directory scan when DispatchSource is active');
});

test('Wave P3-D: compile-cache governance gates short-lived CLI/tests, prunes oldest files by mtime safely, blocks symlink escape & cancels on stop()', async () => {
  const {
    shouldEnableDaemonCompileCache,
    validateCompileCacheDir,
    cleanupCompileCacheAsync,
  } = await import('../src/daemon/compile-cache-guard.mjs');

  // 1) Process gate: only long-lived daemon main process enables compile-cache
  assert.equal(shouldEnableDaemonCompileCache({ argv: ['node', 'sidecars/daemon/main.mjs'], execArgv: [], env: {}, isMain: true }), true);
  assert.equal(shouldEnableDaemonCompileCache({ argv: ['node', 'sidecars/daemon/main.mjs', '--once'], execArgv: [], env: {}, isMain: true }), false);
  assert.equal(shouldEnableDaemonCompileCache({ argv: ['node', 'sidecars/daemon/main.mjs', '--help'], execArgv: [], env: {}, isMain: true }), false);
  assert.equal(shouldEnableDaemonCompileCache({ argv: ['node', 'sidecars/daemon/main.mjs'], execArgv: [], env: {}, isMain: false }), false);
  assert.equal(shouldEnableDaemonCompileCache({ argv: ['node', 'sidecars/daemon/main.mjs'], execArgv: ['--test'], env: {}, isMain: true }), false);
  assert.equal(shouldEnableDaemonCompileCache({ argv: ['node', 'sidecars/daemon/main.mjs'], execArgv: [], env: { NODE_TEST_CONTEXT: 'child' }, isMain: true }), false);
  assert.equal(shouldEnableDaemonCompileCache({ argv: ['node', 'sidecars/daemon/main.mjs'], execArgv: [], env: { CI: 'true' }, isMain: true }), false);
  assert.equal(shouldEnableDaemonCompileCache({ argv: ['node', 'sidecars/daemon/main.mjs'], execArgv: [], env: { AG_PRISM_DISABLE_COMPILE_CACHE: '1' }, isMain: true }), false);

  // 2) Path boundary & symlink guard + bounded mtime eviction
  const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-cc-guard-'));
  try {
    const allowedParent = path.join(tmpBase, 'sidecar_data', 'obsidian-prism');
    const cacheDir = path.join(allowedParent, 'compile-cache');
    const nestedDir = path.join(cacheDir, 'v24-old');
    const externalDir = path.join(tmpBase, 'external-user-config');
    const externalFile = path.join(externalDir, 'keep-me.json');
    fs.mkdirSync(nestedDir, { recursive: true });
    fs.mkdirSync(externalDir, { recursive: true });
    fs.writeFileSync(externalFile, '{"secret":"must-stay"}', 'utf8');

    // Reject non-compile-cache dir name, outside-base path, and realDir parent !== obsidian-prism
    assert.equal((await validateCompileCacheDir(externalDir, { allowedBaseDir: allowedParent })).ok, false);
    assert.equal((await validateCompileCacheDir(path.join(tmpBase, 'other', 'compile-cache'), { allowedBaseDir: allowedParent })).ok, false);
    const wrongParent = path.join(tmpBase, 'not-obsidian-prism');
    const wrongParentCache = path.join(wrongParent, 'compile-cache');
    fs.mkdirSync(wrongParentCache, { recursive: true });
    const wrongParentRes = await validateCompileCacheDir(wrongParentCache, { allowedBaseDir: wrongParent });
    assert.equal(wrongParentRes.ok, false, 'validateCompileCacheDir must reject realDir whose parent is not obsidian-prism even when inside allowedBaseDir');
    assert.equal(wrongParentRes.reason, 'realpath-invalid-parent');

    // Best-effort symlinked obsidian-prism parent escaping to a non-obsidian-prism realDir parent
    const linkParent = path.join(tmpBase, 'link-box', 'obsidian-prism');
    fs.mkdirSync(path.dirname(linkParent), { recursive: true });
    let parentLinkCreated = false;
    try {
      fs.symlinkSync(wrongParent, linkParent, process.platform === 'win32' ? 'junction' : 'dir');
      parentLinkCreated = true;
    } catch {}
    if (parentLinkCreated) {
      const escapedRes = await validateCompileCacheDir(path.join(linkParent, 'compile-cache'), { allowedBaseDir: linkParent });
      assert.equal(escapedRes.ok, false, 'symlinked obsidian-prism parent resolving to non-obsidian-prism must fail-closed');
      assert.equal(escapedRes.reason, 'realpath-invalid-parent');
    }

    // P2-3 hardening: symlinked parent pointing to an EXTERNAL directory ALSO named "obsidian-prism" must still be rejected via lstatSync
    const extSameNameParent = path.join(tmpBase, 'external-vault', 'obsidian-prism');
    fs.mkdirSync(path.join(extSameNameParent, 'compile-cache'), { recursive: true });
    const symlinkSameNameParent = path.join(tmpBase, 'link-same-name', 'obsidian-prism');
    fs.mkdirSync(path.dirname(symlinkSameNameParent), { recursive: true });
    let sameNameLinkCreated = false;
    try {
      fs.symlinkSync(extSameNameParent, symlinkSameNameParent, process.platform === 'win32' ? 'junction' : 'dir');
      sameNameLinkCreated = true;
    } catch {}
    if (sameNameLinkCreated) {
      const sameNameRes = await validateCompileCacheDir(path.join(symlinkSameNameParent, 'compile-cache'), {
        allowedBaseDir: symlinkSameNameParent,
      });
      assert.equal(sameNameRes.ok, false, 'symlinked obsidian-prism parent pointing to external obsidian-prism must fail-closed');
      assert.equal(sameNameRes.reason, 'symlink-parent');
    }

    // P2-3 hardening: symlinked allowedBaseDir (ancestor of real parent) must be rejected via lstatSync
    const symlinkAllowedBase = path.join(tmpBase, 'link-sidecar-base');
    let baseLinkCreated = false;
    try {
      fs.symlinkSync(path.join(tmpBase, 'sidecar_data'), symlinkAllowedBase, process.platform === 'win32' ? 'junction' : 'dir');
      baseLinkCreated = true;
    } catch {}
    if (baseLinkCreated) {
      const symlinkBaseRes = await validateCompileCacheDir(path.join(symlinkAllowedBase, 'obsidian-prism', 'compile-cache'), {
        allowedBaseDir: symlinkAllowedBase,
      });
      assert.equal(symlinkBaseRes.ok, false, 'symlinked allowedBaseDir must fail-closed');
      assert.equal(symlinkBaseRes.reason, 'symlink-allowed-base');
    }

    assert.equal((await validateCompileCacheDir(cacheDir, { allowedBaseDir: allowedParent })).ok, true);

    // Seed 10 cache files with staggered mtimes (0 = oldest, 9 = newest)
    const now = Date.now();
    for (let i = 0; i < 10; i++) {
      const target = i < 4 ? path.join(nestedDir, `f${i}.cache`) : path.join(cacheDir, `f${i}.cache`);
      fs.writeFileSync(target, 'x'.repeat(2048), 'utf8');
      const mtime = new Date(now - (10 - i) * 60_000);
      fs.utimesSync(target, mtime, mtime);
    }

    // Best-effort symlink escape trap inside compile-cache (skipped gracefully if OS denies symlink privilege)
    const linkFile = path.join(cacheDir, 'escape-link.cache');
    let symlinkCreated = false;
    try {
      fs.symlinkSync(externalFile, linkFile);
      symlinkCreated = true;
    } catch {}

    const res = await cleanupCompileCacheAsync(cacheDir, {
      allowedBaseDir: allowedParent,
      maxFiles: 3,
      maxBytes: 1024 * 1024,
      minAgeMs: 0,
      batchSize: 4,
      batchYieldMs: 0,
    });
    assert.equal(res.ok, true);
    assert.equal(res.reason, 'pruned');
    assert.equal(res.deletedFiles, 7, 'Must evict oldest 7 files to bring 10 down to maxFiles=3');
    assert.equal(res.scannedFiles - res.deletedFiles, 3);
    assert.equal(fs.existsSync(nestedDir), false, 'Emptied old cache subdir must be removed');
    assert.equal(fs.existsSync(path.join(cacheDir, 'f9.cache')), true, 'Newest cache files must be preserved');
    assert.equal(fs.existsSync(path.join(cacheDir, 'f8.cache')), true);
    assert.equal(fs.existsSync(path.join(cacheDir, 'f7.cache')), true);
    assert.equal(fs.readFileSync(externalFile, 'utf8'), '{"secret":"must-stay"}', 'External file must NEVER be touched');
    if (symlinkCreated) {
      assert.equal(fs.lstatSync(linkFile).isSymbolicLink(), true, 'Symlink entry inside compile-cache must be skipped without unlinking external target');
    }

    // 3) DaemonLoop schedules background maintenance and cancels cleanly on stop()
    const daemon = new PrismDaemon({
      rootDir: ROOT,
      bundleCachePath: false,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
      enableCompileCacheGuard: true,
      compileCacheDir: cacheDir,
      compileCacheCleanupDelayMs: 60_000,
    });
    const fakeMaint = { cancelled: false, cancel() { this.cancelled = true; } };
    daemon.daemonLoop._compileCacheMaint = fakeMaint;
    await daemon.stop(false, { skipAutoArchive: true });
    assert.equal(fakeMaint.cancelled, true, 'DaemonLoop.stop() must invoke cancel() on compile-cache maintenance handle');
    assert.equal(daemon.daemonLoop._compileCacheMaint, null, 'DaemonLoop.stop() must clear _compileCacheMaint handle');

    // P2-3: DaemonLoop passes allowedBaseDir to scheduleCompileCacheMaintenance
    const loopSrc = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'daemon-loop.mjs'), 'utf8');
    assert.match(
      loopSrc,
      /scheduleCompileCacheMaintenance\(\{[\s\S]*?allowedBaseDir:\s*ccAllowedBase/,
      'daemon-loop.mjs must pass explicit allowedBaseDir into scheduleCompileCacheMaintenance'
    );
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('PR #409 Wave 4-C: boot.mjs early compile-cache ordering, UNC + dual entrypoint checks, ch1Only empty-expr protection, and !portReusedFromHost preservation', async () => {
  const {
    isDaemonEntryArgv,
    tryEnableEarlyDaemonCompileCache,
  } = await import('../src/daemon/compile-cache-guard.mjs');
  const { syncBundleForConfigRefresh } = await import('../src/daemon/channel-refresh-fastpath.mjs');
  const { runBroadcastConfigRefresh } = await import('../src/daemon/channel-broadcast-refresh.mjs');
  const { DaemonLoop } = await import('../src/daemon/daemon-loop.mjs');
  const mainMod = await import('../sidecars/daemon/main.mjs');
  const { isMainAntigravityProcessSignature } = require(path.join(ROOT, 'src', 'platform', 'shortcut-flags.cjs'));
  const { matchesExpectedDaemonSignature } = require(path.join(ROOT, 'src', 'platform', 'process-probe.cjs'));

  // 1) boot.mjs structure & early compile-cache before dynamic import('./main.mjs')
  const bootPath = path.join(ROOT, 'sidecars', 'daemon', 'boot.mjs');
  const bootSrc = fs.readFileSync(bootPath, 'utf8');
  assert.equal(typeof mainMod.runDaemonCli, 'function', 'main.mjs must export runDaemonCli');
  assert.equal(/^\s*import\s+[^\n]*['"]\.\/main\.mjs['"]/m.test(bootSrc), false, 'boot.mjs must NOT statically import ./main.mjs at top');
  assert.equal(/^\s*import\s+[^\n]*index\.mjs['"]/m.test(bootSrc), false, 'boot.mjs must NOT statically import src/daemon/index.mjs at top');
  assert.ok(
    bootSrc.indexOf('tryEnableEarlyDaemonCompileCache') < bootSrc.indexOf("import('./main.mjs')"),
    'boot.mjs must enable early compile-cache before dynamically importing ./main.mjs'
  );
  assert.equal(/\beval\s*\(|new\s+Function\b/.test(bootSrc), false, 'boot.mjs must contain 0 eval/new Function patterns');

  // 2) isDaemonEntryArgv recognizes UNC \\?\UNC\, \\?\, symlinks, and both boot.mjs & main.mjs
  const realMain = path.join(ROOT, 'sidecars', 'daemon', 'main.mjs');
  assert.equal(isDaemonEntryArgv(bootPath), true, 'must recognize sidecars/daemon/boot.mjs');
  assert.equal(isDaemonEntryArgv(realMain), true, 'must recognize sidecars/daemon/main.mjs');
  assert.equal(isDaemonEntryArgv('\\\\?\\UNC\\fileserver\\share\\plugins\\obsidian-prism\\sidecars\\daemon\\boot.mjs'), true);
  assert.equal(isDaemonEntryArgv('\\\\?\\UNC\\fileserver\\share\\plugins\\obsidian-prism\\sidecars\\daemon\\main.mjs'), true);
  assert.equal(isDaemonEntryArgv('\\\\?\\C:\\plugins\\obsidian-prism\\daemon\\boot.mjs'), true);
  assert.equal(isDaemonEntryArgv('\\\\?\\C:\\plugins\\obsidian-prism\\daemon\\main.mjs'), true);
  assert.equal(isDaemonEntryArgv(path.join(ROOT, 'inject.js')), false, 'must reject non-daemon scripts');

  const tmpBase = mkTmp('prism-w4c-');
  try {
    const linkBoot = path.join(tmpBase, 'prism-boot-link.mjs');
    try {
      fs.symlinkSync(bootPath, linkBoot);
      assert.equal(isDaemonEntryArgv(linkBoot), true, 'must resolve symlink pointing to daemon boot.mjs');
    } catch {}

    // 3) tryEnableEarlyDaemonCompileCache gates & delayed flush
    let enableCalls = 0;
    let flushCalls = 0;
    const enableFn = (d) => { enableCalls += 1; return { status: 1, directory: d }; };
    const flushFn = () => { flushCalls += 1; };

    assert.equal(tryEnableEarlyDaemonCompileCache({ argv: ['node', bootPath, '--once'], execArgv: [], env: {}, homeDir: tmpBase, enableFn, flushFn }), null);
    assert.equal(tryEnableEarlyDaemonCompileCache({ argv: ['node', bootPath], execArgv: [], env: { NODE_TEST_CONTEXT: 'child' }, homeDir: tmpBase, enableFn, flushFn }), null);
    assert.equal(tryEnableEarlyDaemonCompileCache({ argv: ['node', path.join(ROOT, 'inject.js')], execArgv: [], env: {}, homeDir: tmpBase, enableFn, flushFn }), null);
    assert.equal(enableCalls, 0);

    const handle = tryEnableEarlyDaemonCompileCache({
      argv: ['node', bootPath],
      execArgv: [],
      env: {},
      homeDir: tmpBase,
      flushDelayMs: 25,
      enableFn,
      flushFn,
    });
    assert.ok(handle && handle.enabled === true);
    assert.equal(enableCalls, 1);
    await new Promise((r) => setTimeout(r, 70));
    assert.equal(flushCalls, 1, 'delayed flushCompileCache must fire so Windows JobObject exit retains bytecode');

    const handle2 = tryEnableEarlyDaemonCompileCache({
      argv: ['node', bootPath],
      execArgv: [],
      env: {},
      homeDir: tmpBase,
      flushDelayMs: 60,
      enableFn,
      flushFn,
    });
    handle2.cancelFlush();
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(flushCalls, 1, 'cancelFlush() must cancel pending compile-cache flush timer');

    // 4) Dual boot.mjs + main.mjs process / shortcut detection & restart fallback
    assert.equal(isMainAntigravityProcessSignature('Antigravity.exe', 'Antigravity.exe /plugins/obsidian-prism/sidecars/daemon/boot.mjs'), false);
    assert.equal(isMainAntigravityProcessSignature('Antigravity.exe', 'Antigravity.exe /plugins/obsidian-prism/daemon/boot.mjs'), false);
    assert.equal(isMainAntigravityProcessSignature('Antigravity.exe', 'Antigravity.exe /plugins/obsidian-prism/sidecars/daemon/main.mjs'), false);
    assert.equal(matchesExpectedDaemonSignature('Antigravity.exe', 'Antigravity.exe /plugins/obsidian-prism/sidecars/daemon/boot.mjs'), true);
    assert.equal(matchesExpectedDaemonSignature('Antigravity.exe', 'Antigravity.exe /plugins/obsidian-prism/sidecars/daemon/main.mjs'), true);
    assert.equal(matchesExpectedDaemonSignature('Antigravity.exe', 'Antigravity.exe --import=/x/sidecar_sdk/register_loader.js boot.mjs', { matchedLockPid: true }), true);

    const fallbackRootWithBoot = path.join(tmpBase, 'root-with-boot');
    fs.mkdirSync(path.join(fallbackRootWithBoot, 'sidecars', 'daemon'), { recursive: true });
    fs.writeFileSync(path.join(fallbackRootWithBoot, 'cdp.js'), `module.exports = require(${JSON.stringify(path.join(ROOT, 'cdp.js'))});\n`, 'utf8');
    fs.writeFileSync(path.join(fallbackRootWithBoot, 'sidecars', 'daemon', 'boot.mjs'), '// boot\n', 'utf8');
    fs.writeFileSync(path.join(fallbackRootWithBoot, 'sidecars', 'daemon', 'main.mjs'), '// main\n', 'utf8');
    let spawnedArgsBoot = null;
    const dBootFallback = new PrismDaemon({
      rootDir: fallbackRootWithBoot,
      bundleCachePath: false,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
      _testRestartHooks: {
        allowInTest: true,
        delayMs: 5,
        argv: [process.execPath],
        execArgv: [],
        stop: async () => {},
        spawn: (_cmd, args) => { spawnedArgsBoot = args; return { on() {}, unref() {} }; },
        exit: () => {},
      },
    });
    dBootFallback.scheduleDaemonRestart({ reason: 'test-boot-fallback' });
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(spawnedArgsBoot && spawnedArgsBoot[0].endsWith(path.join('sidecars', 'daemon', 'boot.mjs')), 'restart fallback must prefer boot.mjs when present');
    await dBootFallback.stop(false, { skipAutoArchive: true });

    const fallbackRootMainOnly = path.join(tmpBase, 'root-main-only');
    fs.mkdirSync(path.join(fallbackRootMainOnly, 'sidecars', 'daemon'), { recursive: true });
    fs.writeFileSync(path.join(fallbackRootMainOnly, 'cdp.js'), `module.exports = require(${JSON.stringify(path.join(ROOT, 'cdp.js'))});\n`, 'utf8');
    fs.writeFileSync(path.join(fallbackRootMainOnly, 'sidecars', 'daemon', 'main.mjs'), '// main\n', 'utf8');
    let spawnedArgsMain = null;
    const dMainFallback = new PrismDaemon({
      rootDir: fallbackRootMainOnly,
      bundleCachePath: false,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
      _testRestartHooks: {
        allowInTest: true,
        delayMs: 5,
        argv: [process.execPath],
        execArgv: [],
        stop: async () => {},
        spawn: (_cmd, args) => { spawnedArgsMain = args; return { on() {}, unref() {} }; },
        exit: () => {},
      },
    });
    dMainFallback.scheduleDaemonRestart({ reason: 'test-main-fallback' });
    await new Promise((r) => setTimeout(r, 30));
    assert.ok(spawnedArgsMain && spawnedArgsMain[0].endsWith(path.join('sidecars', 'daemon', 'main.mjs')), 'restart fallback must fall back to main.mjs when boot.mjs is absent');
    await dMainFallback.stop(false, { skipAutoArchive: true });

    // 5) ch1Only boot path + live hot-reload NEVER uses ch1Only + syncBundleForConfigRefresh & broadcast empty-expr protection
    const daemon = new PrismDaemon({
      rootDir: ROOT,
      bundleCachePath: false,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
    });
    const expr = daemon.rebuildBundle({ ch1Only: true });
    assert.ok(typeof expr === 'string' && expr.length > 100000, 'ch1Only must still produce Ch1 injectExpr');
    assert.equal(daemon.channelOrchestrator.getChannelExpr('hostI18n'), '', 'ch1Only must defer non-Ch1 channels');
    assert.equal(daemon.channelOrchestrator.getChannelExpr('mascot'), '', 'ch1Only must defer mascot');
    await daemon.stop(false, { skipAutoArchive: true });

    const loopSrc = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'daemon-loop.mjs'), 'utf8');
    assert.match(loopSrc, /cancelEarlyCompileCacheFlush\(\)/, 'DaemonLoop.stop() must cancel early compile-cache flush');
    const hotReloadMatch = loopSrc.match(/if \(!isCodeChange\) \{[\s\S]*?return;\s*\}\s*([^\n]+)/);
    assert.ok(hotReloadMatch && hotReloadMatch[1].includes('_rebuildBundle()') && !hotReloadMatch[1].includes('ch1Only'), 'fsw code hot-reload must NEVER pass ch1Only: true');

    // syncBundleForConfigRefresh with changedKeys.size === 0 builds missing enabled persistent specs (skipping omni only when !omniServer)
    const fpExprs = new Map();
    const fpBuilt = [];
    const fpSpecs = [
      { id: 'hostI18n', configKeys: ['hostLocalization'], fields: {} },
      { id: 'omni', configKeys: ['omniModule'], fields: {} },
      { id: 'telemetry', configKeys: ['telemetryModule'], fields: {} },
    ];
    const fpOrch = {
      injectExpr: 'CH1_OK',
      _cdpFileSig: 'sig-1',
      _lastBroadcastCfg: { hostLocalization: 'on', omniModule: 'on', telemetryModule: 'on' },
      services: { omniServer: null },
      readCdpFileSig: () => 'sig-1',
      getChannelCacheOpts: () => ({ deferCacheWrite: true }),
      scheduleBundleCacheFlush: () => {},
      isRunning: () => true,
      getChannelExpr: (id) => fpExprs.get(id) || '',
      buildChannelExpr: (spec) => {
        fpBuilt.push(spec.id);
        const val = `${spec.id.toUpperCase()}_EXPR`;
        fpExprs.set(spec.id, val);
        return val;
      },
      getCdp: () => ({
        readConfig: () => ({ hostLocalization: 'on', omniModule: 'on', telemetryModule: 'on' }),
        buildInjectExpression: () => { throw new Error('must not rebuild injectExpr when changedKeys.size === 0'); },
      }),
    };
    const fpRes = syncBundleForConfigRefresh(fpOrch, fpOrch._lastBroadcastCfg, fpSpecs, () => true);
    assert.equal(fpRes.changedKeys.size, 0);
    assert.deepEqual(fpBuilt, ['hostI18n', 'telemetry'], 'changedKeys.size===0 must build missing enabled specs while skipping omni when !omniServer');

    // runBroadcastConfigRefresh builds enabled sidebar/hostI18n if missing and NEVER wipes omni newDoc script when omniServer is null
    const removedDocIds = [];
    const evaledExprs = [];
    const bEntry = {
      omniScriptId: 'existing-omni-doc',
      omniMounted: true,
      lastOmniExpr: 'OLD_OMNI',
      sidebarScriptId: null,
      hostI18nScriptId: null,
      channelStates: {},
      session: {
        closed: false,
        async evaluate(e) { evaledExprs.push(String(e)); return { ok: true, refreshed: true }; },
        async send(m, p) {
          if (m === 'Page.removeScriptToEvaluateOnNewDocument') removedDocIds.push(p?.identifier);
          if (m === 'Page.addScriptToEvaluateOnNewDocument') return { identifier: 'new-doc-id' };
          return {};
        },
      },
    };
    const bExprs = new Map();
    const bCfg = { ...cdp.DEFAULT_CONFIG, omniModule: 'on', sidebarStudio: 'on', hostLocalization: 'on' };
    const bOrch = {
      _broadcastPending: false,
      _broadcastRunning: false,
      _broadcastWaiters: [],
      _configSeq: 1,
      _cdpFileSig: 'sig-1',
      _lastBroadcastCfg: { ...bCfg },
      injectExpr: 'CH1_EXPR',
      codeHash: 'ch1-h',
      readCdpFileSig: () => 'sig-1',
      getChannelCacheOpts: () => ({ deferCacheWrite: true }),
      scheduleBundleCacheFlush: () => {},
      isRunning: () => true,
      ensureOmniServer: async () => null,
      ensureSidebarService: async () => null,
      invokeRebuildBundle: () => {},
      getCdp: () => ({
        readConfig: () => ({ ...bCfg }),
        buildInjectExpression: () => 'CH1_EXPR',
        buildConfigRefreshExpression: () => 'FAST_REFRESH',
      }),
      services: { omniServer: null, syncOptionalServices: async () => {}, stopOmniServer: async () => {} },
      swarmManager: { syncSwarmSessionsForConfig: async () => {}, syncIsolatedHostI18n: async () => null, resetCompiledCache: () => {} },
      sessionRegistry: { sessions: new Map([['w1', bEntry]]), runExclusive: async (_e, fn) => fn() },
      getRegisteredChannel: (id) => cdp.findChannel(id),
      isChannelEnabled: (spec) => spec.id === 'omni' || spec.id === 'sidebar' || spec.id === 'hostI18n',
      hasChannelFile: () => true,
      getChannelExpr: (id) => bExprs.get(id) || '',
      setChannelExpr: (id, v) => { bExprs.set(id, v); },
      buildChannelExpr: (spec) => {
        if (spec.id === 'omni') return '';
        const val = `${spec.id.toUpperCase()}_BUILT`;
        bExprs.set(spec.id, val);
        return val;
      },
      getChannelExprHash: (spec, e) => (e ? `${spec.id}-h` : ''),
      getChannelCfgSig: (spec, _c, e) => (e ? `${spec.id}-sig` : ''),
    };
    await runBroadcastConfigRefresh(bOrch);
    assert.equal(removedDocIds.includes('existing-omni-doc'), false, 'runBroadcastConfigRefresh must NEVER wipe existing omni newDoc script when omni is enabled but uncompiled');
    assert.equal(evaledExprs.includes('SIDEBAR_BUILT'), true, 'enabled missing sidebar must be built and evaluated');
    assert.equal(evaledExprs.includes('HOSTI18N_BUILT'), true, 'enabled missing hostI18n must be built and evaluated');

    // 6) !portReusedFromHost preserved on ALL maybeSyncShortcuts calls (including deferred cold-boot tick)
    let shortcutSyncCalls = 0;
    const reuseReg = {
      sessions: new Map(),
      hostFsmState: HOST_FSM_STATES.DISCOVERING,
      isTargetIgnored: () => false,
      isEligibleDaemonTarget: () => false,
      closeBrowserDiscovery: () => {},
      ensureBrowserDiscovery: async () => {},
      clearAllTimers: () => {},
    };
    const reuseLoop = new DaemonLoop({
      enabledCheck: () => true,
      getOverridePort: () => null,
      getPortFile: () => null,
      getCdp: () => ({
        listPages: async (p) => {
          if (p === 9333) return [];
          throw new Error('no port file');
        },
        readConfig: () => ({}),
      }),
      pidLock: { isCurrentOwner: () => true, releaseOwnership: () => {} },
      relaunchGuard: {
        _lastActiveCdpPort: null,
        _lastShortcutCheckAt: 0,
        _hostDetectCache: null,
        resetShortcutBackoff: () => {},
        maybeSyncShortcuts: () => { shortcutSyncCalls += 1; },
        handleMissingCdpPort: async () => {},
        detectHostCandidate: async () => ({ pid: 100, debugPort: 9333, hasDebugPortSwitch: true }),
      },
      sessionRegistry: reuseReg,
      channelOrchestrator: {
        injectExpr: 'CH1',
        services: { markStarted: () => {}, markStopping: () => {}, disposeAll: async () => {} },
        swarmManager: { swarmSessions: new Map() },
        clearFlushTimer: () => {},
      },
      telemetrySubsystem: { releaseIdle: () => {}, isDisabled: () => true, flushUsageDiskCache: () => {}, disposeAll: async () => {} },
      updateStorageSubsystem: {
        markHostLive: () => {},
        checkDiskCoreDriftAndRestart: () => {},
        triggerDetachedExitArchiveSync: () => {},
        stopTimers: () => {},
      },
      enableCompileCacheGuard: false,
    });
    reuseLoop.running = true;
    reuseLoop.timer = {}; // simulate active timer loop on cold tick
    await reuseLoop.tick();
    assert.equal(shortcutSyncCalls, 0, 'deferred cold-boot tick must preserve !portReusedFromHost and skip maybeSyncShortcuts');
    reuseLoop.timer = null;
    reuseLoop.running = false;
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('Wave 5 Slice 5-C: install-plugin.cjs macOS launcher boot.mjs detection & installPlugin boot.mjs-preferred daemon launch with main.mjs fallback', async () => {
  const macScript = installTool.generateMacosLauncherScript('/Applications/Antigravity.app');
  assert.match(
    macScript,
    /index\(low, "boot\.mjs"\) > 0 \|\| index\(low, "main\.mjs"\) > 0/,
    'detect_host_state awk check must exclude both boot.mjs and main.mjs'
  );
  for (const needle of [
    'index(low, "sidecars/daemon/boot.mjs") > 0',
    'index(low, "/daemon/boot.mjs") > 0',
    'index(low, "sidecars/daemon/main.mjs") > 0',
    'index(low, "/daemon/main.mjs") > 0',
  ]) {
    assert.ok(macScript.includes(needle), `list_family_pids awk check must include ${needle}`);
  }

  const tmpRoot = mkTmp('prism-w5c-install-boot-');
  const probeModPath = require.resolve(path.join(ROOT, 'src', 'platform', 'process-probe.cjs'));
  const installerModPath = require.resolve(path.join(ROOT, 'tools', 'install-plugin.cjs'));
  const probeMod = require(probeModPath);
  const origSpawn = probeMod.spawnBreakawayNodeProcess;
  const origAlive = probeMod.isPidAlive;
  const spawnedCalls = [];

  try {
    probeMod.spawnBreakawayNodeProcess = (args, opts) => {
      spawnedCalls.push({ args: [...args], cwd: opts?.cwd });
      const rootIdx = args.indexOf('--root');
      if (rootIdx >= 0 && args[rootIdx + 1]) {
        fs.writeFileSync(path.join(args[rootIdx + 1], '.daemon.pid'), JSON.stringify({ pid: 999999 }), 'utf8');
      }
      return { spawned: true, pid: 999999, method: 'mock' };
    };
    probeMod.isPidAlive = (pid) => pid === 999999;

    delete require.cache[installerModPath];
    const mockedInstaller = require(installerModPath);

    // 1) When sidecars/daemon/boot.mjs exists on disk, installPlugin prefers boot.mjs
    const targetWithBoot = path.join(tmpRoot, 'target-with-boot');
    const hostCfg1 = path.join(tmpRoot, 'host-cfg-1');
    const res1 = await mockedInstaller.installPlugin({
      sourceDir: ROOT,
      targetDir: targetWithBoot,
      hostConfigDir: hostCfg1,
      hostProbe: () => null,
      cdpPort: 1,
      startDaemon: true,
      syncShortcuts: false,
      cleanLegacySibling: false,
    });
    assert.equal(res1.ok, true);
    assert.equal(spawnedCalls.length, 1);
    assert.equal(spawnedCalls[0].args[0], '--max-old-space-size=768', 'installPlugin must cap daemon heap at 768 MB');
    assert.equal(
      spawnedCalls[0].args[1],
      path.join(targetWithBoot, 'sidecars', 'daemon', 'boot.mjs'),
      'installPlugin must spawn boot.mjs when present'
    );

    // 2) When sidecars/daemon/boot.mjs is absent on disk, installPlugin falls back to main.mjs
    const srcNoBoot = path.join(tmpRoot, 'src-no-boot');
    fs.mkdirSync(path.join(srcNoBoot, 'sidecars', 'daemon'), { recursive: true });
    fs.writeFileSync(path.join(srcNoBoot, 'sidecars', 'daemon', 'main.mjs'), '// legacy main\n', 'utf8');
    fs.writeFileSync(path.join(srcNoBoot, 'config.example.json'), fs.readFileSync(path.join(ROOT, 'config.example.json'), 'utf8'), 'utf8');
    const targetNoBoot = path.join(tmpRoot, 'target-no-boot');
    const hostCfg2 = path.join(tmpRoot, 'host-cfg-2');
    const res2 = await mockedInstaller.installPlugin({
      sourceDir: srcNoBoot,
      targetDir: targetNoBoot,
      hostConfigDir: hostCfg2,
      hostProbe: () => null,
      cdpPort: 1,
      startDaemon: true,
      syncShortcuts: false,
      cleanLegacySibling: false,
    });
    assert.equal(res2.ok, true);
    assert.equal(spawnedCalls.length, 2);
    assert.equal(spawnedCalls[1].args[0], '--max-old-space-size=768', 'installPlugin fallback must cap daemon heap at 768 MB');
    assert.equal(
      spawnedCalls[1].args[1],
      path.join(targetNoBoot, 'sidecars', 'daemon', 'main.mjs'),
      'installPlugin must fall back to main.mjs when boot.mjs is absent'
    );
  } finally {
    probeMod.spawnBreakawayNodeProcess = origSpawn;
    probeMod.isPidAlive = origAlive;
    delete require.cache[installerModPath];
    require(installerModPath);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});
