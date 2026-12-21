import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { execFileSync, spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  AGY_DOCK_PLUGIN_ID,
  EXCLUDED_STANDALONE_FILES,
  adaptCdpForAgyDock,
  adaptPlatformModuleForAgyDock,
  adaptSettingsPanelForAgyDock,
  createManagedUpdateServiceSource,
  buildAgyPluginManifest,
  buildAgyDockZip,
} from '../scripts/build-agy-dock-zip.mjs';
import {
  createManagedUpdateServiceStub,
  configureManagedDaemon,
} from '../scripts/agy-dock-entry.mjs';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const rootCdp = require(path.join(ROOT_DIR, 'cdp.js'));
const { createFreshInstallConfig } = require(path.join(ROOT_DIR, 'src', 'config', 'schema.cjs'));
const { isPeriodic3dSourcePath, isThemePackDlcSourcePath } = require(path.join(ROOT_DIR, 'src', 'platform', 'install-manifest.cjs'));

function parseZipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  assert.ok(eocd >= 0, 'ZIP should contain EOCD');
  const total = buf.readUInt16LE(eocd + 10);
  const cdSize = buf.readUInt32LE(eocd + 12);
  const cdOffset = buf.readUInt32LE(eocd + 16);
  const map = new Map();
  let ptr = cdOffset;
  for (let i = 0; i < total && ptr < cdOffset + cdSize; i += 1) {
    assert.equal(buf.readUInt32LE(ptr), 0x02014b50);
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const lhOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.subarray(ptr + 46, ptr + 46 + nameLen).toString('utf8');
    ptr += 46 + nameLen + extraLen + commentLen;
    const lhNameLen = buf.readUInt16LE(lhOffset + 26);
    const lhExtraLen = buf.readUInt16LE(lhOffset + 28);
    const raw = buf.subarray(lhOffset + 30 + lhNameLen + lhExtraLen, lhOffset + 30 + lhNameLen + lhExtraLen + compSize);
    const data = method === 8 ? zlib.inflateRawSync(raw) : raw;
    map.set(name, data);
  }
  return map;
}

test('buildAgyPluginManifest emits valid schemaVersion 1 manifest', () => {
  const m = buildAgyPluginManifest({ version: 'v1.0.8' });
  assert.equal(m.schemaVersion, 1);
  assert.equal(m.id, AGY_DOCK_PLUGIN_ID);
  assert.equal(m.version, '1.0.8');
  assert.equal(m.type, 'node-cdp');
  assert.equal(m.command, 'node');
  assert.deepEqual(m.launchArgs, m.attachArgs);
  assert.ok(m.stopArgs.includes('--stop'));
  assert.ok(!m.stopArgs.some((a) => a.includes('{CDP_PORT}')), 'stopArgs must not depend on placeholders');
  assert.ok(m.processMatch.includes('agy-dock-entry.mjs'));
  assert.equal(m.hasSettings, false);
});

test('buildAgyDockZip rejects prerelease / beta versions', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-dock-beta-'));
  try {
    assert.throws(
      () => buildAgyDockZip({ repoDir: ROOT_DIR, versionOverride: '1.0.8-beta.6', outDir: tmpDir }),
      /正式版/
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('adaptCdpForAgyDock and adaptPlatformModuleForAgyDock strip shortcut, probe, dialog & relaunch logic', () => {
  const rawCdp = fs.readFileSync(path.join(ROOT_DIR, 'cdp.js'), 'utf8');
  const adaptedCdp = adaptCdpForAgyDock(rawCdp);
  assert.ok(adaptedCdp.includes("reason: 'disabled-in-agy-dock'"));
  assert.ok(!adaptedCdp.includes('--run-relaunch-task'));

  for (const rel of [
    'src/platform/win-lnk.cjs',
    'src/platform/linux-desktop.cjs',
    'src/platform/shortcut-guard.cjs',
    'src/platform/host-relaunch.cjs',
    'src/platform/locale-dialog.cjs',
    'src/platform/relaunch-helper.cjs',
  ]) {
    const rawMod = fs.readFileSync(path.join(ROOT_DIR, ...rel.split('/')), 'utf8');
    const adaptedMod = adaptPlatformModuleForAgyDock(rel, rawMod);
    assert.ok(
      adaptedMod.includes('agy-dock') || adaptedMod.includes('disabled-in-agy-dock'),
      `${rel} must be sanitized for AGY Dock`
    );
  }
});

test('adaptSettingsPanelForAgyDock marks lightweight Dock bridge and omits updater/uninstall UI', () => {
  const raw = fs.readFileSync(path.join(ROOT_DIR, 'settings-panel.js'), 'utf8');
  const adapted = adaptSettingsPanelForAgyDock(raw);
  assert.ok(adapted.includes('managed by agy-dock'));
  assert.ok(adapted.includes('mountOrSyncSettingsSection'));
  assert.ok(!/invokePrismRepoAction|autoUpdate|updateChannel/.test(adapted));
  assert.ok(!/ap\(aboutBox,/.test(adapted));
});

test('configureManagedDaemon respects explicit host config disable while keeping auto-update, self-restart, relaunch & built-in uninstall disabled', async () => {
  const { PrismDaemon } = await import(pathToFileURL(path.join(ROOT_DIR, 'sidecars', 'daemon', 'main.mjs')).href);
  const stub = createManagedUpdateServiceStub('1.0.8');
  const tmpCfgDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-dock-cfg-'));
  const hostConfigPath = path.join(tmpCfgDir, 'config.json');
  try {
    const daemon = new PrismDaemon({
      rootDir: ROOT_DIR,
      overridePort: 1,
      enabledCheck: () => false, // 未配置宿主 config.json 时，managed 默认视为启用
      enableAutoUpdateTimer: true,
      _testUpdateService: stub,
    });
    configureManagedDaemon(daemon, '1.0.8', { hostConfigPath });

    assert.equal(daemon.enabledCheck(), true, 'unconfigured managed mode must stay enabled by default');
    assert.equal(daemon.daemonLoop.enabledCheck(), true, 'daemonLoop.enabledCheck must stay enabled when host config is absent');

    fs.writeFileSync(hostConfigPath, JSON.stringify({ plugins: { 'obsidian-prism': { enabled: false } } }), 'utf8');
    assert.equal(daemon.enabledCheck(), false, 'explicit plugins["obsidian-prism"].enabled=false must disable managed daemon');
    assert.equal(daemon.daemonLoop.enabledCheck(), false, 'daemonLoop.enabledCheck must detect explicit host disable');
    assert.equal(daemon._enableAutoUpdateTimer, false);
  assert.equal(daemon.updateStorageSubsystem._enableAutoUpdateTimer, false);
  assert.equal(daemon._getAutoUpdateSetting(), 'off');
  assert.equal(daemon.updateStorageSubsystem.getAutoUpdateSetting(), 'off');
  assert.equal(daemon.relaunchGuard.isRelaunchGuardAllowed(), false);

  const rst = daemon.scheduleDaemonRestart({ reason: 'test' });
  assert.equal(rst.scheduled, false);
  assert.equal(rst.skipped, 'managed_by_agy_dock');
  const rstSub = daemon.updateStorageSubsystem.scheduleDaemonRestart({ reason: 'test' });
  assert.equal(rstSub.scheduled, false);
  assert.equal(rstSub.skipped, 'managed_by_agy_dock');

  const unRes = await daemon.executeRepoAction({ action: 'uninstall', confirm: true, purgeData: true });
  assert.equal(unRes.ok, false);
  assert.equal(unRes.error, 'managed_by_agy_dock');

  const pullRes = await daemon.executeRepoAction({ action: 'pull' });
  assert.equal(pullRes.ok, false);
  assert.equal(pullRes.error, 'managed_by_agy_dock');

  const applyRes = await daemon.executeRepoAction({ action: 'apply-update', confirm: true });
  assert.equal(applyRes.ok, false);
  assert.equal(applyRes.error, 'managed_by_agy_dock');

  const checkRes = await daemon.executeRepoAction({ action: 'check-update', force: true });
  assert.equal(checkRes.hasUpdate, false);
  assert.equal(checkRes.managedBy, 'agy-dock');

  const stubApply = await stub.applyReleaseUpdate();
  assert.equal(stubApply.ok, false);
  assert.equal(stubApply.error, 'managed_by_agy_dock');
  } finally {
    fs.rmSync(tmpCfgDir, { recursive: true, force: true });
  }
});

test('buildAgyDockZip packages complete v1.0.8 archive, strips standalone files & boots/stops cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-dock-zip-'));
  const fakeHome = path.join(tmpDir, 'fake-home');
  fs.mkdirSync(fakeHome, { recursive: true });
  try {
    const res = buildAgyDockZip({ repoDir: ROOT_DIR, versionOverride: '1.0.8', outDir: tmpDir });
    assert.equal(res.fileName, 'rmvdesi.obsidian-prism-v1.0.8.zip');
    assert.ok(fs.existsSync(res.outputPath));
    assert.equal(res.sha256.length, 64);

    const entries = parseZipEntries(fs.readFileSync(res.outputPath));
    assert.ok(entries.has('agy-plugin.json'));
    assert.ok(entries.has('agy-dock-entry.mjs'));
    assert.ok(entries.has('cdp.js'));
    assert.ok(entries.has('config.json'));
    const packagedCfg = JSON.parse(entries.get('config.json').toString('utf8'));
    assert.deepEqual(packagedCfg, createFreshInstallConfig());
    assert.equal(packagedCfg.configVersion, 2);
    assert.equal(packagedCfg.mascot, 'off');
    assert.equal(packagedCfg.homeGlow, false);
    assert.equal(packagedCfg.homeRipple, false);
    assert.equal(packagedCfg.convRipple, 'off');
    assert.equal(packagedCfg.hiddenDockTabs, 'wallpaper,mascot,ai');
    assert.deepEqual(packagedCfg.features, { wallpaper: false, mascot: false, ai: false });
    assert.ok(entries.has('sidecars/daemon/main.mjs'));
    assert.ok(entries.has('sidecars/daemon/update-service.mjs'));

    // 确认 v1.0.8 全量核心运行期依赖（src/**, vendor/**, assets/**）零遗漏
    for (const requiredRel of [
      ...rootCdp.RUNTIME_PARTS,
      ...rootCdp.DEFERRED_ROOT_MODULES,
      'src/runtime/home-studio-storage.js',
      'src/utils/install-summary-i18n.cjs',
      'src/utils/service-locale.cjs',
      'src/daemon/index.mjs',
      'src/channels/registry.cjs',
      'src/compiler/ch1-bundle.cjs',
      'vendor/periodic-picker/periodic-2d-view.js',
      'vendor/periodic-picker/periodic-i18n-9loc.js',
      'vendor/sidebar-studio/sidebar-i18n.json',
      'vendor/effort-slider/effort-i18n.js',
      'vendor/project-partitions/partitions-client.js',
      'assets/brand-mark-svg.js',
      'assets/logo.svg',
    ]) {
      assert.equal(entries.has(requiredRel), true, `missing runtime file in zip: ${requiredRel}`);
    }
    for (const ch of rootCdp.CHANNEL_REGISTRY) {
      for (const f of ch.files || []) {
        const isDlcStripped = isPeriodic3dSourcePath(f) || isThemePackDlcSourcePath(f);
        assert.equal(
          entries.has(f),
          !isDlcStripped,
          isDlcStripped ? `DLC file must be stripped from zip: ${f}` : `missing channel[${ch.id}] file in zip: ${f}`
        );
      }
    }

    // 确认独立版多余文件与测试/截图/垃圾文件已排除
    for (const excluded of EXCLUDED_STANDALONE_FILES) {
      assert.equal(entries.has(excluded), false, `standalone file should be excluded: ${excluded}`);
    }
    for (const name of entries.keys()) {
      assert.equal(name.startsWith('assets/screenshots/'), false, `screenshot excluded: ${name}`);
      assert.equal(/\.(?:test|spec)\.(?:cjs|mjs|js)$/i.test(name), false, `test file excluded: ${name}`);
    }

    // 确认 update-service.mjs 已被替换为零联网受管 Stub
    const updSvcSrc = entries.get('sidecars/daemon/update-service.mjs').toString('utf8');
    assert.equal(updSvcSrc, createManagedUpdateServiceSource(res.version));
    assert.ok(!/obsidian-prism-installer\.exe/i.test(updSvcSrc));
    assert.ok(!/\bfetch\s*\(/i.test(updSvcSrc));

    // 确认 style.css 含受管隐藏兜底规则
    const styleCss = entries.get('style.css').toString('utf8');
    assert.ok(styleCss.includes('[data-ag-cs-update-row]'));
    assert.ok(styleCss.includes('[data-ag-cs-uninstall]'));

    const bannedExts = new Set(['.exe', '.dll', '.msi', '.bat', '.cmd', '.vbs', '.hta']);
    for (const [name, data] of entries) {
      assert.ok(!name.startsWith('/') && !name.includes('..') && !/^[A-Za-z]:/.test(name), `unsafe path: ${name}`);
      assert.ok(!bannedExts.has(path.extname(name).toLowerCase()), `banned ext in zip: ${name}`);
      if (!name.endsWith('.png') && !name.endsWith('.webp') && !name.endsWith('.ico')) {
        assert.ok(!(data.length >= 2 && data[0] === 0x4d && data[1] === 0x5a), `PE header in zip: ${name}`);
      }
    }

    const manifest = JSON.parse(entries.get('agy-plugin.json').toString('utf8'));
    assert.equal(manifest.id, 'rmvdesi.obsidian-prism');
    assert.equal(manifest.version, res.version);

    // 解压到完全脱离原仓库的临时目录做全套语法、编译、预算与启停实测
    const extractDir = path.join(tmpDir, 'extracted');
    for (const [name, data] of entries) {
      const dest = path.join(extractDir, ...name.split('/'));
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, data);
    }

    execFileSync(process.execPath, ['--check', path.join(extractDir, 'cdp.js')]);
    execFileSync(process.execPath, ['--check', path.join(extractDir, 'settings-panel.js')]);
    execFileSync(process.execPath, ['--check', path.join(extractDir, 'agy-dock-entry.mjs')]);
    execFileSync(process.execPath, ['--check', path.join(extractDir, 'sidecars', 'daemon', 'update-service.mjs')]);

    const probeOut = execFileSync(
      process.execPath,
      [
        '-e',
        `const fs = require('node:fs');` +
          `const path = require('node:path');` +
          `const { pathToFileURL } = require('node:url');` +
          `const dir = ${JSON.stringify(extractDir)};` +
          `const cdp = require(path.join(dir, 'cdp.js'));` +
          `for (const part of cdp.RUNTIME_PARTS) {` +
          `  if (!fs.existsSync(path.join(dir, ...part.split('/')))) throw new Error('missing runtime part: ' + part);` +
          `}` +
          `for (const loc of ['auto', 'zh-CN', 'en', 'tr']) {` +
          `  const expr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: loc });` +
          `  const bytes = Buffer.byteLength(expr, 'utf8');` +
          `  if (bytes < 100000 || bytes >= 450000) throw new Error('invalid Ch1 budget for ' + loc + ': ' + bytes);` +
          `}` +
          `const chReport = cdp.getChannelBudgetReport({ ...cdp.DEFAULT_CONFIG, omniModule: 'on', sidebarStudio: 'on', hostLocalization: 'on', thoughtTranslate: 'ai', periodicModelPicker: 'on', mascot: 'crab', homeLayout: 'studio', telemetryModule: 'auto', effortSliderModule: 'on', contextMenu: true, sidebarNavFold: true, projectPartitions: 'on', scrollBottomMotion: 'on', sidebarRestyle: true }, { noDiskCache: true });` +
          `if (!chReport.ok) throw new Error('channel budget exceeded: ' + chReport.overBudgetChannels.join(','));` +
          `const r = cdp.spawnDetachedHostRelaunchHelper({ hostPid: 1234 });` +
          `if (!r || r.spawned !== false || r.reason !== 'disabled-in-agy-dock') throw new Error('relaunch helper not disabled');` +
          `const sc = cdp.ensureAntigravityShortcutsCdpFlag();` +
          `if (!sc || sc.disabled !== 'agy-dock') throw new Error('shortcut patcher not disabled');` +
          `const pr = cdp.promptUserForHostRelaunch();` +
          `if (!pr || pr.confirmed !== false || pr.reason !== 'disabled-in-agy-dock') throw new Error('prompt not disabled');` +
          `(async () => {` +
          `  const { PrismDaemon } = await import(pathToFileURL(path.join(dir, 'sidecars', 'daemon', 'main.mjs')).href);` +
          `  const d = new PrismDaemon({ rootDir: dir, overridePort: 1, enabledCheck: () => true, enableAutoUpdateTimer: false });` +
          `  d.rebuildBundle();` +
          `  if (!d.injectExpr || d.injectExpr.length < 100000) throw new Error('daemon rebuildBundle empty');` +
          `  const up = await d.updateService.applyReleaseUpdate({ confirm: true });` +
          `  if (up.ok !== false || up.error !== 'managed_by_agy_dock') throw new Error('update stub failed');` +
          `  console.log('OK:' + cdp.RUNTIME_PARTS.length + ':' + chReport.channels.length);` +
          `})().catch((e) => { console.error(e); process.exit(2); });`,
      ],
      { encoding: 'utf8' }
    );
    assert.match(probeOut.trim(), /^OK:\d+:\d+$/);

    // 真实模拟 AGY Dock 在隔离环境启动 --daemon 并验证稳定存活，再调用 --stop 优雅停机（exit code 0）
    const entryAbs = path.join(extractDir, 'agy-dock-entry.mjs');
    const isoEnv = {
      ...process.env,
      NODE_ENV: 'test',
      PRISM_TEST_NO_REAL_CDP: '1',
      HOME: fakeHome,
      USERPROFILE: fakeHome,
      APPDATA: path.join(fakeHome, 'AppData', 'Roaming'),
      LOCALAPPDATA: path.join(fakeHome, 'AppData', 'Local'),
      PRISM_STORAGE_GUARD_STATE_PATH: path.join(fakeHome, 'storage-guard-state.json'),
      PRISM_USAGE_CACHE_PATH: path.join(fakeHome, 'usage-cache.json'),
    };
    const child = spawn(process.execPath, [entryAbs, '--daemon', '--port', '1'], {
      cwd: tmpDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: isoEnv,
    });
    let stdoutBuf = '';
    let stderrBuf = '';
    child.stdout.on('data', (chunk) => { stdoutBuf += chunk.toString('utf8'); });
    child.stderr.on('data', (chunk) => { stderrBuf += chunk.toString('utf8'); });

    const started = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 20000);
      const check = () => {
        if (stdoutBuf.includes('daemon started')) {
          clearTimeout(timer);
          resolve(true);
        }
      };
      child.stdout.on('data', check);
      child.on('exit', () => {
        clearTimeout(timer);
        resolve(stdoutBuf.includes('daemon started'));
      });
    });
    assert.equal(started, true, `daemon failed to start; stdout=${stdoutBuf} stderr=${stderrBuf}`);
    assert.equal(child.exitCode, null, `daemon exited early; stderr=${stderrBuf}`);

    const stopOut = execFileSync(process.execPath, [entryAbs, '--stop'], {
      cwd: tmpDir,
      encoding: 'utf8',
      env: isoEnv,
    });
    assert.match(stopOut, /stopped cleanly/);
    const exitCode = await new Promise((resolve) => {
      if (child.exitCode !== null) return resolve(child.exitCode);
      const t = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch {}
        resolve(-1);
      }, 8000);
      child.once('exit', (code) => {
        clearTimeout(t);
        resolve(code);
      });
    });
    assert.equal(exitCode, 0, `daemon should exit cleanly with code 0; stderr=${stderrBuf}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('release.yml builds plugin zip only on stable releases and keeps SignPath SHA', () => {
  const yml = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'release.yml'), 'utf8');
  assert.ok(yml.includes('scripts/build-agy-dock-zip.mjs'));
  assert.ok(yml.includes('[[ "${TAG_NAME#v}" != *-* ]]'));
  assert.ok(yml.includes('plugin-zip/rmvdesi.obsidian-prism-${TAG_NAME}.zip'));
  assert.ok(yml.includes('mapfile -t ASSETS < release-assets.txt'));
  assert.ok(yml.includes('linux-portable/obsidian-prism-linux-portable.tar.gz'));
  assert.ok(yml.includes('a2c5b60d9c75f073142b653c354b632eedce097b'));
  assert.ok(yml.includes('actions: read'));
  assert.ok(yml.includes('github-artifact-id:'));
  assert.ok(yml.includes('output-artifact-directory: dist/signed-watcher'));
  assert.ok(yml.includes('output-artifact-directory: dist'));
});
