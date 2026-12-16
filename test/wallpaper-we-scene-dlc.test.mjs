import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

import { createSettingsMiniDom } from './helpers/mini-dom.mjs';
import { installLocalEngineDlc, installRemotePack, uninstallPack, getInstallStatus, getDlcState, importOfflineZip } from '../src/daemon/dlc-manager-service.mjs';
import { executePrismDockAction } from '../src/daemon/prism-dock-rpc.mjs';
import { ChannelServiceManager } from '../src/daemon/channel-services.mjs';
import { createWallpaperService } from '../vendor/wallpaper/wallpaper-service.mjs';
import { validateBakedSceneVideoPath } from '../vendor/wallpaper/media-stream.mjs';
import { buildWeApplyPropertiesPayload, parseWeProjectProperties } from '../src/daemon/wallpaper-we-properties.mjs';
import { computePropertiesHash } from '../src/daemon/wallpaper-we-bridge.mjs';
import { dispatchSetThemeAction } from '../src/daemon/wallpaper-theme-rpc.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const { buildWePropsBundleExpression } = require(path.join(ROOT, 'src', 'channels', 'builders-prism-dock.cjs'));
const { serializeJsonForEval } = require(path.join(ROOT, 'src', 'utils', 'fs-safe.cjs'));

function makeTmp(prefix = 'prism-we-dlc-') {
  return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function makeSampleMp4(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const buf = Buffer.alloc(64, 0);
  buf.writeUInt32BE(24, 0);
  buf.write('ftypmp42', 4, 'ascii');
  fs.writeFileSync(filePath, buf);
}

test('installLocalEngineDlc 零网络本地安装 + non-win32/非法ID拦截', async () => {
  const tmp = makeTmp();
  try {
    assert.equal(installLocalEngineDlc('unknown-pack', { baseDir: tmp, platform: 'win32' }).ok, false);
    assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, platform: 'darwin' }).error, 'unsupported_platform');

    const res = installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, platform: 'win32', arch: 'x64' });
    assert.equal(res.ok, true);
    assert.equal(res.id, 'wallpaper-scene-engine');
    assert.equal(fs.existsSync(path.join(tmp, 'dlc', 'wallpaper-scene-engine', 'manifest.json')), true);

    const state = await getDlcState({ baseDir: tmp, showDownloadableContent: false, platform: 'win32', arch: 'x64' });
    assert.equal(state.installed.some((p) => p.id === 'wallpaper-scene-engine' && p.kind === 'engine-dlc'), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Prism Dock RPC: dlc-install / we-scene-props-open / dlc-uninstall 全链路与回退 obsidian-caustics', async () => {
  const tmp = makeTmp('prism-dock-we-dlc-');
  const dlcDir = path.join(tmp, 'dlc');
  const wpCfgPath = path.join(tmp, 'obsidian-prism-wallpaper.json');
  const renderedDir = path.join(dlcDir, 'wallpaper-scene-engine', 'rendered-cache');
  const cachedMp4 = path.join(renderedDir, '778899_abc123.mp4');
  makeSampleMp4(cachedMp4);
  fs.writeFileSync(wpCfgPath, JSON.stringify({
    enabled: true,
    mediaType: 'scene',
    mediaPath: cachedMp4,
    bakedScene: true,
    slots: {
      dark: { source: { kind: 'steam', steamId: '778899' }, mediaType: 'scene', bakedScene: true },
      light: { source: { kind: 'builtin', builtinId: 'daylight-blinds' } },
    },
  }, null, 2));

  const dom = createSettingsMiniDom();
  const sandbox = { window: null, globalThis: null, document: dom.doc };
  sandbox.window = sandbox.globalThis = sandbox;
  let refreshCount = 0;

  const ctx = {
    baseDir: tmp,
    configDir: tmp,
    dlcDir,
    dlcOpts: { baseDir: tmp, dlcDir, platform: 'win32' },
    weBridgeOpts: { platform: 'win32', execFileImpl: (_f, _a, _o, cb) => cb(new Error('mock'), '', '') },
    readConfig: () => ({ language: 'zh-CN', showDownloadableContent: true }),
    broadcastConfigRefresh: async () => { refreshCount += 1; },
    evaluateInHost: async (expr) => vm.runInNewContext(expr, sandbox),
  };

  try {
    const inst = await executePrismDockAction('dlc-install', { packId: 'wallpaper-scene-engine', localBridge: true }, ctx);
    assert.equal(inst.ok, true);
    assert.ok(refreshCount >= 1);

    const open1 = await executePrismDockAction('we-scene-props-open', {}, ctx);
    assert.equal(open1.ok, true);
    assert.equal(open1.injected, true);
    assert.equal(open1.hasWeProps, true);
    assert.equal(typeof sandbox.__agPrismDockWeProps?.mountSceneSlot, 'function');

    const open2 = await executePrismDockAction('we-scene-props-open', {}, ctx);
    assert.equal(open2.ok, true);
    assert.equal(open2.reused, true);

    const uninst = await executePrismDockAction('dlc-uninstall', { packId: 'wallpaper-scene-engine' }, ctx);
    assert.equal(uninst.ok, true);
    assert.equal(fs.existsSync(path.join(dlcDir, 'wallpaper-scene-engine')), false);
    assert.equal(fs.existsSync(renderedDir), false);
    assert.deepEqual(uninst.lifecycleCleanup?.revertedSlots, ['dark']);

    const afterWp = JSON.parse(fs.readFileSync(wpCfgPath, 'utf8'));
    assert.deepEqual(afterWp.slots.dark.source, { kind: 'builtin', builtinId: 'obsidian-caustics' });
    assert.deepEqual(afterWp.slots.light.source, { kind: 'builtin', builtinId: 'daylight-blinds' });
    assert.equal(afterWp.bakedScene, undefined);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('WallpaperService + media-stream: DLC 拦截、WE 属性读写、缓存命中 baked-loop 切换与严格路径隔离', async () => {
  const tmp = makeTmp('prism-wp-we-rpc-');
  const dlcDir = path.join(tmp, 'dlc');
  const configPath = path.join(tmp, 'obsidian-prism-wallpaper.json');
  const steamRoot = path.join(tmp, 'workshop', '431960');
  const itemDir = path.join(steamRoot, '556677');
  fs.mkdirSync(itemDir, { recursive: true });
  fs.writeFileSync(path.join(itemDir, 'project.json'), JSON.stringify({
    title: 'Neon City Scene',
    type: 'scene',
    general: {
      properties: {
        bloom: { type: 'bool', text: 'Bloom | 泛光', value: true, order: 1 },
        speed: { type: 'slider', text: 'Speed | 速率', value: 1.5, min: 0, max: 3, step: 0.1, fraction: true, order: 2 },
        preset: { type: 'combo', text: 'Preset | 预设', value: 1, options: [{ label: 'Low', value: 1 }, { label: 'Ultra', value: 2 }], order: 3 },
      },
    },
  }));

  const svc = createWallpaperService({
    baseDir: tmp,
    configPath,
    dlcDir,
    platform: 'win32',
    arch: 'x64',
    execFileImpl: (_f, _a, _o, cb) => cb(new Error('mock'), '', ''),
  });
  try {
    await svc.handleRpc('authorize-steam', { path: steamRoot });
    await svc.handleRpc('scan-steam');

    const blockedSel = await svc.handleRpc('select-steam', { workshopId: '556677', slot: 'dark' });
    assert.equal(blockedSel.ok, false);
    assert.equal(blockedSel.code, 'scene-dlc-required');

    const blockedRender = await svc.handleRpc('we-scene-render', { workshopId: '556677', slot: 'dark' });
    assert.equal(blockedRender.ok, false);
    assert.equal(blockedRender.code, 'scene-dlc-required');

    assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, dlcDir, platform: 'win32', arch: 'x64' }).ok, true);

    const getRes = await svc.handleRpc('we-scene-props-get', { workshopId: '556677', lang: 'zh-CN' });
    assert.equal(getRes.ok, true);
    assert.equal(getRes.schema.length, 3);
    assert.equal(getRes.properties.length, 3);
    assert.equal(getRes.values.preset, 1);

    const setRes = await svc.handleRpc('we-scene-props-set', { workshopId: '556677', values: { preset: 2 } });
    assert.equal(setRes.ok, true);
    assert.equal(setRes.values.preset, 2);

    const parsed = parseWeProjectProperties(path.join(itemDir, 'project.json'), { lang: 'zh-CN' });
    const wePayload = buildWeApplyPropertiesPayload(parsed, setRes.values);
    const propsHash = computePropertiesHash(wePayload);
    const bakedFile = path.join(dlcDir, 'wallpaper-scene-engine', 'rendered-cache', `556677_${propsHash}.mp4`);
    makeSampleMp4(bakedFile);

    const checkGood = validateBakedSceneVideoPath(bakedFile, path.join(dlcDir, 'wallpaper-scene-engine', 'rendered-cache'));
    assert.equal(checkGood.ok, true);
    const checkEscape = validateBakedSceneVideoPath(path.join(tmp, 'evil.mp4'), path.join(dlcDir, 'wallpaper-scene-engine', 'rendered-cache'));
    assert.equal(checkEscape.ok, false);

    const renderHit = await svc.handleRpc('we-scene-render', { workshopId: '556677', slot: 'dark' });
    assert.equal(renderHit.ok, true);
    assert.equal(renderHit.cached, true);
    assert.equal(renderHit.applied, true);
    assert.equal(renderHit.bakedScene, true);
    assert.equal(renderHit.config.slots.dark.source.kind, 'steam');
    assert.equal(renderHit.config.slots.dark.source.bakedScene, true);
  } finally {
    await svc.dispose();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('dock-we-props MiniDOM: DLC 横幅、combo 数字类型保留、condition 实时显隐与录播轮询', async () => {
  const dom = createSettingsMiniDom();
  const expr = buildWePropsBundleExpression({ rootDir: ROOT });
  assert.ok(expr.length > 0);

  const sandbox = { window: null, globalThis: null, document: dom.doc, setTimeout, clearTimeout };
  sandbox.window = sandbox.globalThis = sandbox;
  vm.runInNewContext(expr, sandbox);
  const weProps = sandbox.__agPrismDockWeProps;
  assert.ok(weProps);

  const calls = [];
  const ctx = {
    doc: dom.doc,
    lang: 'zh-CN',
    platform: 'win32',
    el: (tag, attrs) => {
      const node = dom.doc.createElement(tag);
      if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
          if (v == null) continue;
          if (k === 'text') node.textContent = String(v);
          else if (k === 'class') node.className = String(v);
          else if (k === 'hidden') node.hidden = Boolean(v);
          else if (k === 'disabled') node.disabled = Boolean(v);
          else if (k === 'value') node.value = String(v);
          else node.setAttribute(k, String(v));
        }
      }
      return node;
    },
    t: (k) => k,
    toast: () => {},
    refresh: () => {},
    callDock: async (action, payload) => { calls.push({ action, payload }); return { ok: true }; },
  };

  // 1) 未装 DLC 时挂载横幅；非 Windows 无安装按钮
  const macHost = dom.doc.createElement('div');
  weProps.renderSceneDlcBanner(macHost, { ...ctx, platform: 'darwin' }, { steamItem: { id: '123', title: 'MacTest' } });
  assert.equal(Boolean(macHost.querySelector('[data-testid="prism-wp-scene-dlc-install"]')), false);

  const winSec = dom.doc.createElement('section');
  weProps.mountSceneSlot(ctx, winSec, {
    installed: false,
    bannerItem: { id: '123', title: 'WinScene', type: 'scene' },
  });
  const installBtn = winSec.querySelector('[data-testid="prism-wp-scene-dlc-install"]');
  assert.ok(installBtn);
  installBtn.click();
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(calls.some((c) => c.action === 'dlc-install' && c.payload.packId === 'wallpaper-scene-engine'), true);

  // 2) 已装 DLC 时渲染属性编辑器：验证 combo 原类型保留 + condition 显隐 + render 按钮
  const panelHost = dom.doc.createElement('section');
  let pollStep = 0;
  const wpCalls = [];
  const callWp = async (action, payload) => {
    wpCalls.push({ action, payload });
    if (action === 'we-scene-props-get') {
      return {
        ok: true,
        engineMode: 'baked-loop',
        defaults: { enableGlow: false, glowPower: 5, qualityMode: 1 },
        values: { enableGlow: false, glowPower: 5, qualityMode: 1 },
        schema: [
          { key: 'enableGlow', type: 'bool', label: 'Enable Glow', value: false },
          { key: 'glowPower', type: 'slider', label: 'Glow Power', value: 5, min: 0, max: 10, step: 1, condition: 'enableGlow.value === true' },
          { key: 'qualityMode', type: 'combo', label: 'Quality', value: 1, options: [{ value: 1, label: 'Med' }, { value: 2, label: 'High' }] },
        ],
      };
    }
    if (action === 'we-scene-render') return { ok: true, jobId: 'job-1', status: 'recording', progress: 30, stage: 'recording' };
    if (action === 'we-scene-render-status') {
      pollStep += 1;
      return pollStep >= 1 ? { ok: true, jobId: 'job-1', status: 'completed', done: true } : { ok: true, status: 'recording', progress: 60 };
    }
    return { ok: true };
  };

  weProps.mountSceneSlot(ctx, panelHost, {
    installed: true,
    selectedSceneId: '9988',
    items: [{ id: '9988', title: 'PropsScene', type: 'scene' }],
    slotKey: 'dark',
    callWp,
  });
  await new Promise((r) => setTimeout(r, 20));

  const sliderInput = panelHost.querySelector('[data-we-prop="glowPower"]');
  assert.ok(sliderInput);
  assert.equal(sliderInput.parentElement.parentElement.hidden || sliderInput.parentElement.hidden, true);

  const toggleBtn = panelHost.querySelector('[data-we-prop="enableGlow"]');
  toggleBtn.click();
  assert.equal(sliderInput.parentElement.hidden, false);

  const comboSel = panelHost.querySelector('[data-we-prop="qualityMode"]');
  comboSel.value = '1';
  comboSel.dispatchEvent({ type: 'change' });

  const renderBtn = panelHost.querySelector('[data-testid="prism-wp-we-render-btn"]');
  renderBtn.click();
  await new Promise((r) => setTimeout(r, 600));

  const renderCall = wpCalls.find((c) => c.action === 'we-scene-render');
  assert.ok(renderCall);
  assert.strictEqual(renderCall.payload.values.qualityMode, 2, 'combo value must preserve numeric type 2');
  assert.equal(wpCalls.some((c) => c.action === 'we-scene-render-status'), true);
  panelHost.__agWePropsDispose?.();
});

test('P1-1 & P1-4 安全门禁：we-scene RPC 无 wpSvc 时 fail-closed，且卸载中止活跃录播并阻断迟到回写', async () => {
  const tmp = makeTmp('prism-we-p1-gate-');
  const dlcDir = path.join(tmp, 'dlc');
  const configPath = path.join(tmp, 'obsidian-prism-wallpaper.json');
  const steamRoot = path.join(tmp, 'workshop', '431960');
  const itemDir = path.join(steamRoot, '556699');
  fs.mkdirSync(itemDir, { recursive: true });
  fs.writeFileSync(path.join(itemDir, 'project.json'), JSON.stringify({ title: 'Race Scene', type: 'scene', general: { properties: { speed: { type: 'slider', value: 1 } } } }));

  try {
    // 1) P1-4: 无 wallpaperService 时 fail-closed，严禁直接消费客户端传入的 projectJsonPath
    const blocked = await executePrismDockAction('we-scene-props-get', {
      workshopId: '556699',
      projectJsonPath: path.join(itemDir, 'project.json'),
    }, { baseDir: tmp, configDir: tmp, dlcDir });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'wallpaper_service_unavailable');

    // 2) P1-1: dlc-uninstall 通过真实 wpSvc.cleanupSceneDlc 中止活跃 ffmpeg 并阻断 waitForRender 迟到写回
    assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, dlcDir, platform: 'win32', arch: 'x64' }).ok, true);
    let activeChild = null;
    let closeCalls = 0;
    const svc = createWallpaperService({
      baseDir: tmp,
      configPath,
      dlcDir,
      platform: 'win32',
      arch: 'x64',
      warmupMs: 0,
      detectEnvironmentImpl: async () => ({
        ok: true, supported: true, weExe: 'C:\\WE\\wallpaper64.exe', ffmpegExe: 'C:\\ffmpeg\\ffmpeg.exe',
        encoders: { h264_nvenc: false, libx264: true }, captureModes: { gdigrab: true, ddagrab: false },
      }),
      execFileImpl: (_file, args, _opts, cb) => {
        if (Array.isArray(args) && args.includes('closeWallpaper')) closeCalls += 1;
        cb(null, '', '');
      },
      spawnImpl: (_file, args) => {
        const outTmp = args[args.length - 1];
        const ev = { stdout: { on() {} }, stderr: { on() {} }, handlers: {}, killed: false };
        ev.on = (k, fn) => { ev.handlers[k] = ev.handlers[k] || []; ev.handlers[k].push(fn); };
        ev.emit = (k, ...a) => { for (const fn of ev.handlers[k] || []) fn(...a); };
        ev.kill = () => {
          ev.killed = true;
          // 即使模拟子进程临终写出 tmp 并返回 0，卸载后的回调也绝不可写回 bakedScene
          makeSampleMp4(outTmp);
          queueMicrotask(() => ev.emit('close', 0, null));
          return true;
        };
        activeChild = ev;
        return ev;
      },
    });
    await svc.handleRpc('authorize-steam', { path: steamRoot });
    await svc.handleRpc('scan-steam');

    const ctx = {
      baseDir: tmp,
      configDir: tmp,
      dlcDir,
      dlcOpts: { baseDir: tmp, dlcDir, platform: 'win32' },
      readConfig: () => ({ language: 'zh-CN', showDownloadableContent: true }),
      rpc: { channelOrchestrator: { ensureWallpaperService: async () => svc } },
    };

    const startRes = await executePrismDockAction('we-scene-render', { workshopId: '556699', slot: 'dark' }, ctx);
    assert.equal(startRes.ok, true);
    await new Promise((r) => setTimeout(r, 25));
    assert.ok(activeChild);

    const uninst = await executePrismDockAction('dlc-uninstall', { packId: 'wallpaper-scene-engine' }, ctx);
    assert.equal(uninst.ok, true);
    assert.equal(activeChild.killed, true);
    assert.ok(closeCalls >= 1);
    assert.equal(svc.getConfigSync('dark').slots.dark.source.bakedScene, undefined);
    await svc.dispose();
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('ChannelServiceManager + createWallpaperService(rootDir) 共享插件 dlc 目录，已装 DLC 可立即选中 scene', async () => {
  const tmp = makeTmp('prism-we-rootdir-sync-');
  const vendorWpDir = path.join(tmp, 'vendor', 'wallpaper');
  const steamRoot = path.join(tmp, 'workshop', '431960');
  const sceneDir = path.join(steamRoot, '889900');
  const cfgPath = path.join(tmp, 'obsidian-prism-wallpaper.json');

  try {
    // 1) 通过 rootDir/baseDir 安装 DLC（模拟 Prism Dock dlc-install 落盘路径）
    assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, platform: 'win32', arch: 'x64' }).ok, true);
    fs.mkdirSync(sceneDir, { recursive: true });
    fs.writeFileSync(path.join(sceneDir, 'project.json'), JSON.stringify({
      title: 'RootDir Scene',
      type: 'scene',
      preview: 'preview.jpg',
      general: { properties: { speed: { type: 'slider', value: 1, min: 0, max: 5 } } },
    }));
    fs.writeFileSync(path.join(sceneDir, 'preview.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));

    // 2) 直接传 rootDir 给 createWallpaperService（模拟旧调用方式）也必须复用 rootDir/dlc
    const directSvc = createWallpaperService({
      rootDir: tmp,
      configPath: cfgPath,
      platform: 'win32',
      arch: 'x64',
      execFileImpl: (_f, _a, _o, cb) => cb(new Error('mock'), '', ''),
      detectEnvironmentImpl: async () => ({
        ok: true,
        supported: true,
        platform: 'win32',
        weFound: true,
        weExe: 'C:\\Steam\\wallpaper64.exe',
        ffmpegFound: true,
        ffmpegExe: 'C:\\ffmpeg\\ffmpeg.exe',
        preferredEncoder: 'libx264',
        wgcAvailable: false,
      }),
    });
    const envRes = await directSvc.handleRpc('we-scene-env', {});
    assert.equal(envRes.dlcInstalled, true);
    assert.equal(envRes.renderedCacheDir, path.join(tmp, 'dlc', 'wallpaper-scene-engine', 'rendered-cache'));
    await directSvc.handleRpc('authorize-steam', { path: steamRoot });
    await directSvc.handleRpc('scan-steam');
    const selRes = await directSvc.handleRpc('select-steam', { workshopId: '889900', slot: 'dark', autoEnable: true });
    assert.equal(selRes.ok, true);
    assert.equal(selRes.sceneSelected, true);
    assert.equal(selRes.config.slots.dark.source.steamId, '889900');
    await directSvc.dispose();

    // 3) 验证 ChannelServiceManager.ensureWallpaperService() 显式透传 sidecarDataDir / dlcDir 与 legacyDlcDir
    fs.mkdirSync(vendorWpDir, { recursive: true });
    const markerFile = path.join(tmp, 'captured-opts.json');
    fs.writeFileSync(path.join(vendorWpDir, 'wallpaper-service.mjs'), [
      "import fs from 'node:fs';",
      `export function createWallpaperService(o) { fs.writeFileSync(${serializeJsonForEval(markerFile)}, JSON.stringify({ rootDir: o.rootDir, baseDir: o.baseDir, sidecarDataDir: o.sidecarDataDir, dlcDir: o.dlcDir, legacyDlcDir: o.legacyDlcDir })); return { async handleRpc() { return { ok: true }; }, async dispose() {} }; }`,
    ].join('\n'));
    const sidecarDir = path.join(tmp, 'sidecar_data', 'obsidian-prism');
    const mgr = new ChannelServiceManager({ rootDir: tmp, sidecarDataDir: sidecarDir });
    await mgr.ensureWallpaperService();
    const captured = JSON.parse(fs.readFileSync(markerFile, 'utf8'));
    assert.equal(captured.rootDir, tmp);
    assert.equal(captured.baseDir, sidecarDir);
    assert.equal(captured.sidecarDataDir, sidecarDir);
    assert.equal(captured.dlcDir, path.join(sidecarDir, 'dlc'));
    assert.equal(captured.legacyDlcDir, path.join(tmp, 'dlc'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Dock 跨页签 DLC 同步、扩展包文案防误解、scene 卡片点击立即选中/滚动展开属性面板及已录制与未录制分支', async () => {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const scrolledTargets = [];
  const patchEl = (node) => {
    if (!node || node.__agTestPatched) return node;
    node.__agTestPatched = true;
    const cl = node.classList;
    node.classList = {
      add: (...cs) => { for (const c of cs) if (c) cl.add(String(c)); },
      remove: (...cs) => { for (const c of cs) if (c) cl.remove(String(c)); },
      contains: (c) => cl.contains(String(c)),
      toggle(c, f) { const on = f === undefined ? !cl.contains(String(c)) : Boolean(f); if (on) cl.add(String(c)); else cl.remove(String(c)); return on; },
    };
    node.scrollIntoView = (opts) => { scrolledTargets.push({ testId: node.getAttribute?.('data-testid') || '', opts }); };
    node.replaceChildren = (...next) => { while (node.children.length) node.removeChild(node.children[0]); for (const ch of next) if (ch) node.appendChild(ch); };
    return node;
  };
  doc.createElement = (tag) => patchEl(origCreate(tag));
  doc.createTextNode = (text) => ({
    nodeType: 3, tagName: '#TEXT', textContent: String(text ?? ''), children: [],
    parentElement: null, parentNode: null, classList: { contains: () => false }, hasAttribute: () => false, getAttribute: () => null,
  });
  patchEl(doc.documentElement); patchEl(doc.head); patchEl(doc.body);

  let dlcInstalled = false;
  const dockCalls = [];
  const wpCalls = [];
  const steamItems = [
    { id: '1001', title: 'Unbaked Scene', type: 'scene', hasPreview: true },
    { id: '1002', title: 'Baked Scene', type: 'scene', hasPreview: true },
  ];
  const wpConfig = {
    enabled: false,
    syncLightDarkSlot: false,
    slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } }, light: { source: { kind: 'builtin', builtinId: 'daylight-blinds' } } },
    library: { recent: [], favorites: [] },
    steam: { authorized: true, authorizedRoot: 'D:/Steam/431960', scanned: true, items: steamItems },
  };

  const sandbox = {
    document: doc,
    console,
    setTimeout,
    clearTimeout,
    navigator: { language: 'zh-CN' },
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrismDockCall: (raw) => {
      const msg = JSON.parse(raw);
      dockCalls.push(msg);
      if (msg.action === 'dlc-state') {
        const pack = { id: 'wallpaper-scene-engine', name: 'Wallpaper 场景引擎', version: '1.0.0', installed: dlcInstalled, parentModule: 'wallpaper', enabled: dlcInstalled, sleeping: false };
        return Promise.resolve({ ok: true, showDownloadableContent: true, packs: [pack], installed: dlcInstalled ? [pack] : [] });
      }
      if (msg.action === 'modules-catalog') {
        return Promise.resolve({
          ok: true,
          modules: [{
            id: 'wallpaper',
            group: 'standalone',
            enabled: true,
            tags: ['canvas-gpu'],
            attachedDlcs: [{ id: 'wallpaper-scene-engine', parentModule: 'wallpaper', installed: dlcInstalled, enabled: dlcInstalled, sleeping: false, sizeBytes: 0 }],
          }],
        });
      }
      if (msg.action === 'dlc-install') {
        dlcInstalled = true;
        return Promise.resolve({ ok: true, id: 'wallpaper-scene-engine' });
      }
      if (msg.action === 'we-scene-env') return Promise.resolve({ ok: true, supported: true, weFound: true, ffmpegFound: true });
      if (msg.action === 'module-overhead') return Promise.resolve({ ok: true, modules: [] });
      return Promise.resolve({ ok: true });
    },
    __agPrismWallpaperCall: (raw) => {
      const msg = JSON.parse(raw);
      wpCalls.push(msg);
      if (msg.action === 'get-state') {
        return Promise.resolve({ ok: true, config: JSON.parse(JSON.stringify(wpConfig)), steam: wpConfig.steam });
      }
      if (msg.action === 'select-steam') {
        const wid = String(msg.payload?.workshopId || '');
        if (!dlcInstalled) return Promise.resolve({ ok: false, code: 'scene-dlc-required', requiresSceneDlc: true });
        wpConfig.enabled = true;
        const isBaked = wid === '1002';
        wpConfig.slots.dark.source = { kind: 'steam', steamId: wid, path: `D:/mock/${wid}`, bakedScene: isBaked, scenePendingBake: !isBaked };
        return Promise.resolve({
          ok: true,
          steamId: wid,
          slot: 'dark',
          bakedScene: isBaked,
          needsBake: !isBaked,
          cached: isBaked,
          config: JSON.parse(JSON.stringify(wpConfig)),
        });
      }
      if (msg.action === 'we-scene-props-get') {
        const wid = String(msg.payload?.workshopId || '');
        return Promise.resolve({
          ok: true,
          engineMode: 'baked-loop',
          cached: wid === '1002',
          defaults: { bloom: true },
          values: { bloom: true },
          schema: [{ key: 'bloom', type: 'bool', label: '泛光', value: true }],
        });
      }
      return Promise.resolve({ ok: true });
    },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  const vmCtx = vm.createContext(sandbox);
  for (const name of [
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-bridges.js', 'dock-store.js',
    'dock-ui-kit.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery-filter.js', 'dock-wp-gallery.js', 'dock-tab-wallpaper.js',
    'dock-we-props-parser.js', 'dock-we-props.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js', 'dock-shell.js',
  ]) {
    const fp = path.join(ROOT, 'vendor', 'prism-dock', name);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), vmCtx, { filename: fp });
  }

  const dock = sandbox.__agPrismDock;
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');

  // 1) 未装 DLC 时在壁纸页点击 scene 卡片 -> 弹出安装横幅并滚动定位
  dock.open({ tab: 'wallpaper' });
  await new Promise((r) => setTimeout(r, 20));
  hostEl.querySelector('[data-testid="prism-wp-steam-item-1001"]').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(hostEl.querySelector('[data-testid="prism-wp-scene-dlc-banner"]'), '未装 DLC 点击 scene 必须展开安装横幅');
  assert.ok(scrolledTargets.some((s) => s.testId === 'prism-wp-we-slot'), '展开横幅后应平滑滚动定位');

  // 2) 切到系统 -> 模块与扩展，检查扩展包文案防误解并点击「安装」
  dock.switchTab('system', 'modules');
  await new Promise((r) => setTimeout(r, 20));
  const dlcCard = hostEl.querySelector('[data-dock-section="dlc"]');
  assert.ok(dlcCard && dlcCard.textContent.includes('仅隐藏未装扩展，已装始终可见'), '扩展包总开关旁必须明确标注“仅隐藏未装扩展，已装始终可见”防误解');
  const modSection = hostEl.querySelector('#prism-dock-section-modules');
  const instBtn = modSection.querySelector('[data-dock-action="dlc-install"][data-dlc-id="wallpaper-scene-engine"]');
  assert.ok(instBtn, '扩展包行必须存在安装按钮');
  instBtn.click();
  await new Promise((r) => setTimeout(r, 25));
  assert.equal(dock.getState().dlcEpoch >= 1, true, '安装 DLC 后必须递增 dlcEpoch 失效壁纸页缓存');
  const dlcNode = modSection.querySelector('[data-dlc-id="wallpaper-scene-engine"]');
  assert.ok(dlcNode && dlcNode.textContent.includes('已安装'), '已安装 DLC 行必须展示“已安装”标签');

  // 3) 切回壁纸页 -> 立即同步 DLC 状态，点击未录制 scene 卡片 1001：高亮 + 揭示 Scene 子页签并切换渲染属性面板 + 标出待生成
  scrolledTargets.length = 0;
  dock.switchTab('wallpaper');
  await new Promise((r) => setTimeout(r, 25));
  const card1001 = hostEl.querySelector('[data-testid="prism-wp-steam-item-1001"]');
  assert.ok(card1001.textContent.includes('场景'), 'DLC 就绪后标签应切回“场景”');
  card1001.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(hostEl.querySelector('[data-testid="prism-wp-steam-item-1001"]').classList.contains('is-selected'), true, '点击 scene 卡片必须高亮选中');
  const sceneTabBtn1 = hostEl.querySelector('[data-testid="prism-wp-subtab-scene"]');
  assert.ok(sceneTabBtn1, '选中 scene 后必须解锁条件式 Scene 子页签');
  sceneTabBtn1.click();
  await new Promise((r) => setTimeout(r, 30));
  const propsPanel1 = hostEl.querySelector('[data-testid="prism-wp-we-props"]');
  assert.ok(propsPanel1 && propsPanel1.getAttribute('data-workshop-id') === '1001', '切入 Scene 子页签必须渲染 WE 原版属性面板');
  assert.equal(hostEl.querySelector('[data-testid="prism-wp-we-render-btn"]').getAttribute('data-needs-bake'), '1', '未录制 scene 必须高亮一键生成主按钮');

  // 4) 切回 Gallery 点击已生成过的 scene 卡片 1002 -> 切入 Scene 子页签显示“已生成 · 可直接播放”
  hostEl.querySelector('[data-testid="prism-wp-subtab-gallery"]').click();
  await new Promise((r) => setTimeout(r, 20));
  hostEl.querySelector('[data-testid="prism-wp-steam-item-1002"]').click();
  await new Promise((r) => setTimeout(r, 30));
  hostEl.querySelector('[data-testid="prism-wp-subtab-scene"]').click();
  await new Promise((r) => setTimeout(r, 30));
  const propsPanel2 = hostEl.querySelector('[data-testid="prism-wp-we-props"]');
  assert.ok(propsPanel2 && propsPanel2.getAttribute('data-workshop-id') === '1002');
  assert.ok(propsPanel2.textContent.includes('已生成 · 可直接播放'));
  assert.equal(hostEl.querySelector('[data-testid="prism-wp-we-render-btn"]').getAttribute('data-needs-bake'), null);
  dock.destroy();
});

test('Wave L #1 & #5 (前端): dock-we-props 立即销毁 flushSave、失败保留 dirty 三段式报错与重试、来源徽标、同步 WE 与重置', async () => {
  const dom = createSettingsMiniDom();
  const expr = buildWePropsBundleExpression({ rootDir: ROOT });
  const winListeners = new Map();
  const sandbox = {
    window: null,
    globalThis: null,
    document: dom.doc,
    setTimeout,
    clearTimeout,
    addEventListener: (ev, fn) => { winListeners.set(ev, fn); },
    removeEventListener: (ev) => { winListeners.delete(ev); },
  };
  sandbox.window = sandbox.globalThis = sandbox;
  vm.runInNewContext(expr, sandbox);
  const weProps = sandbox.__agPrismDockWeProps;

  const wpCalls = [];
  let failNextSet = true;
  let useLegacyRouter = false;
  const toasts = [];
  const ctx = {
    doc: dom.doc,
    win: sandbox,
    lang: 'zh-CN',
    platform: 'win32',
    t: (k) => k,
    toast: (msg, kind) => toasts.push({ msg, kind }),
    refresh: () => {},
  };

  const callWp = async (action, payload) => {
    wpCalls.push({ action, payload });
    if (action === 'we-scene-env') return { ok: true, wgcBridgeReady: true, liveActiveWorkshopId: '4455' };
    if (action === 'we-scene-props-get') {
      return {
        ok: true,
        engineMode: 'live-wgc',
        propsSource: 'prism',
        hasWeNativeOverrides: true,
        defaults: { bloom: true, speed: 1 },
        values: { bloom: true, speed: 2 },
        schema: [
          { key: 'bloom', type: 'bool', label: '泛光', value: true },
          { key: 'speed', type: 'slider', label: '速率', value: 1, min: 0, max: 5, step: 1 },
        ],
      };
    }
    if (action === 'we-scene-props-set') {
      if (payload.syncFromWe) {
        return { ok: true, values: { bloom: false, speed: 4 }, propsSource: 'we-imported', hasWeNativeOverrides: true };
      }
      if (payload.reset) {
        return { ok: true, values: { bloom: true, speed: 1 }, propsSource: 'default', hasWeNativeOverrides: true };
      }
      if (failNextSet) {
        failNextSet = false;
        return { ok: false, error: 'disk_busy' };
      }
      return { ok: true, values: payload.values, propsSource: 'prism', hasWeNativeOverrides: true };
    }
    if (action === 'we-scene-props-sync-we') {
      if (useLegacyRouter) return { ok: false, error: 'Unknown wallpaper action: we-scene-props-sync-we' };
      return { ok: true, values: { bloom: false, speed: 4 }, propsSource: 'we-imported', hasWeNativeOverrides: true };
    }
    if (action === 'we-scene-props-reset') {
      if (useLegacyRouter) return { ok: false, error: 'Unknown wallpaper action: we-scene-props-reset' };
      return { ok: true, values: { bloom: true, speed: 1 }, propsSource: 'default', hasWeNativeOverrides: true };
    }
    return { ok: true };
  };

  const host = dom.doc.createElement('section');
  weProps.mountSceneSlot(ctx, host, {
    installed: true,
    selectedSceneId: '4455',
    items: [{ id: '4455', title: 'LiveScene', type: 'scene' }],
    slotKey: 'dark',
    activeSlotMediaType: 'live-scene',
    activeLiveScene: { workshopId: '4455' },
    callWp,
  });
  await new Promise((r) => setTimeout(r, 20));

  const slotHost = host.querySelector('[data-testid="prism-wp-we-slot"]');
  const srcBadge = host.querySelector('[data-testid="prism-wp-we-source"]');
  const syncBtn = host.querySelector('[data-testid="prism-wp-we-sync-btn"]');
  const resetBtn = host.querySelector('[data-testid="prism-wp-we-reset"]');
  const errBox = host.querySelector('[data-testid="prism-wp-we-save-error"]');
  const retryBtn = host.querySelector('[data-testid="prism-wp-we-retry-save"]');
  assert.equal(srcBadge.getAttribute('data-props-source'), 'prism');
  assert.equal(syncBtn.disabled, false);
  assert.equal(errBox.hidden, true);

  // 1) 修改属性 -> 首次保存失败 -> 保留 dirty 并展示三段式报错横幅 -> 点击重试保存成功并隐藏报错
  const toggleBtn = host.querySelector('[data-we-prop="bloom"]');
  toggleBtn.click();
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(errBox.hidden, false, '保存失败时必须显示三段式人类可读报错横幅');
  assert.equal(errBox.textContent.includes('Error:'), false, '绝不可暴露裸堆栈');

  retryBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(errBox.hidden, true, '重试保存成功后必须自动清除报错横幅');
  const setCalls = wpCalls.filter((c) => c.action === 'we-scene-props-set');
  assert.equal(setCalls.length, 2);
  assert.equal(setCalls[1].payload.values.bloom, false, '失败后重试必须仍携保留的 dirty 改动');

  // 2) 点击「同步原版 WE」与「恢复出厂默认」（并验证旧路由回退）
  useLegacyRouter = true;
  syncBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(srcBadge.getAttribute('data-props-source'), 'we-imported');
  assert.equal(toggleBtn.getAttribute('aria-checked'), 'false');

  resetBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(srcBadge.getAttribute('data-props-source'), 'default');
  assert.equal(toggleBtn.getAttribute('aria-checked'), 'true');

  // 3) 修改后立刻销毁（模拟不等防抖直接关面板）-> __agWePropsDispose 必须立刻 flushSave 落盘
  const beforeDisposeCount = wpCalls.filter((c) => c.action === 'we-scene-props-set').length;
  toggleBtn.click();
  slotHost.__agWePropsDispose();
  await new Promise((r) => setTimeout(r, 20));
  const afterDisposeSets = wpCalls.filter((c) => c.action === 'we-scene-props-set');
  assert.equal(afterDisposeSets.length, beforeDisposeCount + 1, 'dispose 前必须立刻 flushSave 未落盘改动');
  assert.equal(afterDisposeSets[afterDisposeSets.length - 1].payload.values.bloom, false);
  assert.equal(winListeners.has('pagehide'), false, 'dispose 后必须解绑 pagehide 监听');
});

test('Wave L #2 (前端): dock-tab-wallpaper 切槽/切宿主主题清空 ui.selSc 防串台，且选中 scene 不再抢跑双请求', async () => {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const patchEl = (node) => {
    if (!node || node.__agPatchedL) return node;
    node.__agPatchedL = true;
    const cl = node.classList;
    node.classList = {
      add: (...cs) => { for (const c of cs) if (c) cl.add(String(c)); },
      remove: (...cs) => { for (const c of cs) if (c) cl.remove(String(c)); },
      contains: (c) => cl.contains(String(c)),
      toggle(c, f) { const on = f === undefined ? !cl.contains(String(c)) : Boolean(f); if (on) cl.add(String(c)); else cl.remove(String(c)); return on; },
    };
    node.replaceChildren = (...next) => { while (node.children.length) node.removeChild(node.children[0]); for (const ch of next) if (ch) node.appendChild(ch); };
    return node;
  };
  doc.createElement = (tag) => patchEl(origCreate(tag));
  doc.createTextNode = (text) => ({
    nodeType: 3, tagName: '#TEXT', textContent: String(text ?? ''), children: [],
    parentElement: null, parentNode: null, classList: { contains: () => false }, hasAttribute: () => false, getAttribute: () => null,
  });
  patchEl(doc.documentElement); patchEl(doc.head); patchEl(doc.body);

  const callOrder = [];
  let resolveSelect = null;
  const steamItems = [{ id: '2001', title: 'DarkOnlyScene', type: 'scene', hasPreview: true }];
  const wpConfig = {
    enabled: true,
    syncLightDarkSlot: false,
    slots: {
      dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } },
      light: { source: { kind: 'builtin', builtinId: 'daylight-blinds' } },
    },
    library: { recent: [], favorites: [] },
    steam: { authorized: true, authorizedRoot: 'D:/Steam/431960', scanned: true, items: steamItems },
  };
  const sandbox = {
    document: doc, console, setTimeout, clearTimeout, navigator: { language: 'zh-CN' },
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrismDockCall: (raw) => {
      const msg = JSON.parse(raw);
      if (msg.action === 'dlc-state') {
        const pack = { id: 'wallpaper-scene-engine', installed: true };
        return Promise.resolve({ ok: true, showDownloadableContent: true, packs: [pack], installed: [pack] });
      }
      return Promise.resolve({ ok: true });
    },
    __agPrismWallpaperCall: (raw) => {
      const msg = JSON.parse(raw);
      callOrder.push(msg.action);
      if (msg.action === 'get-state') return Promise.resolve({ ok: true, config: JSON.parse(JSON.stringify(wpConfig)), steam: wpConfig.steam });
      if (msg.action === 'select-steam') {
        return new Promise((resolve) => {
          resolveSelect = () => {
            wpConfig.slots.dark.mediaType = 'live-scene';
            wpConfig.slots.dark.source = { kind: 'steam', steamId: '2001', path: 'D:/mock/2001' };
            resolve({ ok: true, steamId: '2001', slot: 'dark', engineMode: 'live-wgc', liveScene: { port: 59001, token: 'tok', workshopId: '2001', switchSeq: 1 }, config: JSON.parse(JSON.stringify(wpConfig)) });
          };
        });
      }
      if (msg.action === 'we-scene-props-get') {
        return Promise.resolve({ ok: true, propsSource: 'prism', defaults: { bloom: true }, values: { bloom: true }, schema: [{ key: 'bloom', type: 'bool', label: 'Bloom', value: true }] });
      }
      return Promise.resolve({ ok: true });
    },
  };
  sandbox.window = sandbox.globalThis = sandbox;
  const vmCtx = vm.createContext(sandbox);
  for (const name of [
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-bridges.js', 'dock-store.js',
    'dock-ui-kit.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery-filter.js', 'dock-wp-gallery.js', 'dock-tab-wallpaper.js',
    'dock-we-props-parser.js', 'dock-we-props.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js', 'dock-shell.js',
  ]) {
    const fp = path.join(ROOT, 'vendor', 'prism-dock', name);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), vmCtx, { filename: fp });
  }

  const dock = sandbox.__agPrismDock;
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  dock.open({ tab: 'wallpaper' });
  await new Promise((r) => setTimeout(r, 25));

  // 点击 scene 卡片，在 select-steam 未返回前不应抢跑发出 we-scene-props-get
  callOrder.length = 0;
  hostEl.querySelector('[data-testid="prism-wp-steam-item-2001"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(callOrder.includes('we-scene-props-get'), false, 'select-steam 落定前绝不应抢跑挂载面板发起 we-scene-props-get');
  assert.ok(resolveSelect);
  resolveSelect();
  await new Promise((r) => setTimeout(r, 30));
  const sceneSubBtn = hostEl.querySelector('[data-testid="prism-wp-subtab-scene"]');
  assert.ok(sceneSubBtn, 'select-steam 完成后应揭示 Scene 子页签');
  sceneSubBtn.click();
  await new Promise((r) => setTimeout(r, 30));
  assert.ok(hostEl.querySelector('[data-testid="prism-wp-we-props"]'), '进入 Scene 子页签后应渲染属性面板');

  // 切换到 Optics 子页签后 WE 属性面板随上下文切换卸载
  hostEl.querySelector('[data-testid="prism-wp-subtab-optics"]').click();
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(Boolean(hostEl.querySelector('[data-testid="prism-wp-we-props"]')), false, '切离 Scene 子页签必须卸载 WE 属性面板');
  dock.destroy();
});

test('Wave L #2/#3/#4/#5 (后端): 跨切换记忆、enabled 复开/主题切换/重启自愈 reconcileActiveLiveScene、switchSeq/reusedBridge 透传及 sync-we/reset', async () => {
  const tmp = makeTmp('prism-wave-l-e2e-');
  const dlcDir = path.join(tmp, 'dlc');
  const configPath = path.join(tmp, 'cfg', 'obsidian-prism-wallpaper.json');
  const sidecarDataDir = path.join(tmp, 'sidecar');
  const steamRoot = path.join(tmp, 'workshop', '431960');
  const sceneDir = path.join(steamRoot, '887766');
  const videoDir = path.join(steamRoot, '887755');
  const weDir = path.join(tmp, 'we-app');
  const weExe = path.join(weDir, 'wallpaper64.exe');
  const weCfgPath = path.join(weDir, 'config.json');

  fs.mkdirSync(sceneDir, { recursive: true });
  fs.mkdirSync(videoDir, { recursive: true });
  fs.mkdirSync(weDir, { recursive: true });
  fs.writeFileSync(path.join(sceneDir, 'project.json'), JSON.stringify({
    title: 'Reconcile Scene',
    type: 'scene',
    preview: 'preview.jpg',
    general: {
      properties: {
        bloom: { type: 'bool', value: true },
        speed: { type: 'slider', value: 1, min: 0, max: 5, step: 0.5, fraction: true },
        tint: { type: 'color', value: '0 0 0' },
      },
    },
  }));
  fs.writeFileSync(path.join(sceneDir, 'preview.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
  fs.writeFileSync(path.join(videoDir, 'project.json'), JSON.stringify({ title: 'Plain Video', type: 'video', file: 'loop.mp4', preview: 'preview.jpg' }));
  makeSampleMp4(path.join(videoDir, 'loop.mp4'));
  fs.writeFileSync(path.join(videoDir, 'preview.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
  fs.writeFileSync(weCfgPath, JSON.stringify({
    TestUser: {
      wproperties: {
        'D:/Steam/steamapps/workshop/content/431960/887766/project.json': {
          Monitor0: { bloom: false, speed: 3.5, tint: '1 0 0' },
        },
      },
    },
  }));
  assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, dlcDir, platform: 'win32' }).ok, true);

  const createMockWgc = () => {
    let active = null;
    let seq = 0;
    const startCalls = [];
    const standbyCalls = [];
    const stopCalls = [];
    return {
      startCalls,
      standbyCalls,
      stopCalls,
      isWgcBridgeReady: () => true,
      getActiveBridge: () => active,
      startLiveBridge: async (params) => {
        seq += 1;
        const reusedBridge = Boolean(active);
        startCalls.push({ ...params, switchSeq: seq, reusedBridge });
        active = {
          workshopId: params.workshopId, port: 59100, token: 'a'.repeat(48),
          width: 1280, height: 720, fps: params.fps || 30,
          captureBackend: 'wgc-borderless', encoderBackend: 'mf-hw-mft', borderDisabled: true,
        };
        return { ok: true, ...active, switchSeq: seq, reusedBridge };
      },
      enterWarmStandby: async (opts) => {
        standbyCalls.push(opts);
        active = null;
        return { ok: true, standby: true };
      },
      stopLiveBridge: async (opts) => { stopCalls.push(opts || {}); active = null; return { ok: true }; },
      dispose: async () => { active = null; },
    };
  };

  const applyPayloads = [];
  const makeService = (mockWgc) => createWallpaperService({
    baseDir: tmp,
    configPath,
    sidecarDataDir,
    weConfigPath: weCfgPath,
    dlcDir,
    platform: 'win32',
    arch: 'x64',
    wgcRunner: mockWgc,
    detectEnvironmentImpl: async () => ({
      ok: true, supported: true, weExe, ffmpegExe: 'C:\\ffmpeg\\ffmpeg.exe',
      preferredEncoder: 'libx264', wgcAvailable: true, engineMode: 'live-wgc',
    }),
    execFileImpl: (_f, args, _o, cb) => {
      if (Array.isArray(args) && args.includes('applyProperties')) {
        const idx = args.indexOf('-properties');
        applyPayloads.push(JSON.parse(String(args[idx + 1] || '').slice(5, -5)));
      }
      cb(null, '', '');
    },
  });

  const wgc1 = createMockWgc();
  const svc1 = makeService(wgc1);
  try {
    await svc1.handleRpc('authorize-steam', { path: steamRoot });
    await svc1.handleRpc('scan-steam');

    // 1) 首次读取自动只读继承正版 WE 覆盖项（source: we-imported）
    const p1 = await svc1.handleRpc('we-scene-props-get', { workshopId: '887766' });
    assert.equal(p1.ok, true);
    assert.equal(p1.propsSource, 'we-imported');
    assert.equal(p1.hasWeNativeOverrides, true);
    assert.equal(p1.values.speed, 3.5);
    assert.equal(p1.values.tint, '#ff0000');

    // 2) 选中 scene -> 启动 live-wgc，透传 switchSeq & reusedBridge & 30fps & 后端元数据 & wePayload
    const sel = await svc1.handleRpc('select-steam', { workshopId: '887766', slot: 'dark' });
    assert.equal(sel.ok, true, sel.error || sel.code);
    assert.equal(sel.liveScene.switchSeq, 1);
    assert.equal(sel.liveScene.reusedBridge, false);
    assert.equal(sel.liveScene.fps, 30);
    assert.equal(sel.liveScene.captureBackend, 'wgc-borderless');
    assert.equal(sel.liveScene.encoderBackend, 'mf-hw-mft');
    assert.equal(sel.liveScene.borderDisabled, true);
    assert.equal(sel.config.slotMediaMeta.dark.liveScene.switchSeq, 1);
    assert.equal(wgc1.startCalls[0].fps, 30);
    assert.equal(wgc1.startCalls[0].wePayload.speed, 3.5);
    const envMeta = await svc1.handleRpc('we-scene-env', {});
    assert.equal(envMeta.captureBackend, 'wgc-borderless');
    assert.equal(envMeta.encoderBackend, 'mf-hw-mft');
    assert.equal(envMeta.borderDisabled, true);

    // 3) 修改参数为 prism 自定义 -> 切到普通视频（立即真关窗停桥，0 standby）-> 切回 scene 仍完整记忆 prism 参数
    const setRes = await svc1.handleRpc('we-scene-props-set', { workshopId: '887766', values: { speed: 4.5 }, livePreview: true, delayMs: 0 });
    assert.equal(setRes.propsSource, 'prism');
    await svc1.handleRpc('select-steam', { workshopId: '887755', slot: 'dark' });
    assert.equal(wgc1.stopCalls.length, 1, '切走普通视频壁纸应立即调用 stopLiveBridge 真关窗停桥');
    assert.equal(wgc1.standbyCalls.length, 0, '切走普通视频壁纸不得进入 WARM_STANDBY');
    const selBack = await svc1.handleRpc('select-steam', { workshopId: '887766', slot: 'dark' });
    assert.equal(selBack.ok, true);
    assert.equal(selBack.liveScene.switchSeq, 2);
    assert.equal(selBack.liveScene.reusedBridge, false);
    assert.equal(wgc1.startCalls[1].wePayload.speed, 4.5, '切回后必须恢复已记住的 speed=4.5');

    // 4) enabled:false 立即真关窗停桥 -> enabled:true 自动 reconcileActiveLiveScene 拉起 live-scene
    await svc1.handleRpc('save-config', { enabled: false });
    assert.equal(wgc1.stopCalls.length, 2);
    assert.equal(wgc1.standbyCalls.length, 0);
    const reEnable = await svc1.handleRpc('save-config', { enabled: true }, { getActiveTheme: () => 'dark' });
    assert.equal(reEnable.ok, true);
    assert.equal(reEnable.config.liveScene.workshopId, '887766');
    assert.equal(reEnable.config.liveScene.switchSeq, 3);
    assert.equal(wgc1.startCalls[2].fps, 30);

    // 5) dispatchSetThemeAction 切至浅色/auto 不暂停壁纸、不关停 live-scene，并按 effTheme 协调场景
    const hostEvalExprs = [];
    const hostEntry = {
      id: 'win-theme-1',
      session: {
        closed: false,
        send: async (_m, params) => {
          hostEvalExprs.push(String(params?.expression || ''));
          if (String(params?.expression || '').includes('__agPrismToggleTheme')) {
            const m = /"([a-z]+)"/.exec(String(params.expression));
            const mode = m ? m[1] : 'toggle';
            return { result: { value: { ok: true, themeOverride: mode, effectiveTheme: mode } } };
          }
          return { result: { value: { ok: true } } };
        },
      },
    };
    const fakeRpc = {
      _lastHostTheme: 'dark',
      getCdp: () => ({ readConfig: () => ({ themeOverride: 'dark' }), writeConfig: () => {} }),
      resolveTrustedBroadcastContextId: () => ({ ok: true, contextId: 1 }),
      sessionRegistry: { sessions: new Map([['win-theme-1', hostEntry]]) },
      channelOrchestrator: { ensureWallpaperService: async () => svc1 },
    };
    const keepDarkOnAuto = await dispatchSetThemeAction(fakeRpc, { mode: 'auto' });
    assert.equal(keepDarkOnAuto.ok, true);
    assert.equal(wgc1.stopCalls.length, 2, '壁纸开启期间切 auto 不得关停 live-scene');
    assert.equal(wgc1.startCalls.length, 3, '壁纸开启期间切主题不得冗余重建 live-scene');

    const toLightKeep = await dispatchSetThemeAction(fakeRpc, { mode: 'light' });
    assert.equal(toLightKeep.ok, true);
    assert.equal(toLightKeep.effectiveTheme, 'light');
    assert.equal(wgc1.stopCalls.length, 2, '切至浅色模式必须保持壁纸开启，不得关窗停桥');
    assert.equal(svc1.getConfigSync('dark').enabled, true);

    const slaveEntry = {
      id: 'win-theme-slave',
      session: {
        closed: false,
        send: async (_m, params) => {
          const expr = String(params?.expression || '');
          if (expr.includes('__agPrismToggleTheme')) {
            await new Promise((r) => setTimeout(r, 35));
            assert.ok(expr.includes('true'), 'passive window broadcast must pass skipWpSave=true');
          }
          return { result: { value: { ok: true } } };
        },
      },
    };
    fakeRpc.sessionRegistry.sessions.set('win-theme-slave', slaveEntry);
    const raceRes = await dispatchSetThemeAction(fakeRpc, { mode: 'light' });
    assert.equal(raceRes.ok, true);
    assert.equal(svc1.getConfigSync('dark').enabled, true, '切浅色广播后壁纸仍必须保持 enabled=true');
    assert.ok(hostEvalExprs.at(-1).includes('"enabled":true'), '跨窗广播必须携带 enabled:true');
    fakeRpc.sessionRegistry.sessions.delete('win-theme-slave');

    // 6) we-scene-props-reset 与 we-scene-props-sync-we 实时应用全量 wePayload
    applyPayloads.length = 0;
    const rstRes = await svc1.handleRpc('we-scene-props-reset', { workshopId: '887766', delayMs: 0 });
    assert.equal(rstRes.ok, true);
    assert.equal(rstRes.propsSource, 'default');
    assert.equal(rstRes.values.speed, 1);
    assert.equal(rstRes.livePreviewApplied, true);
    assert.equal(applyPayloads[0].speed, 1, 'reset 时必须下发默认 speed=1 覆盖 WE 旧值');

    const syncRes = await svc1.handleRpc('we-scene-props-sync-we', { workshopId: '887766', delayMs: 0 });
    assert.equal(syncRes.ok, true);
    assert.equal(syncRes.propsSource, 'we-imported');
    assert.equal(syncRes.values.speed, 3.5);
    assert.equal(syncRes.livePreviewApplied, true);
    assert.equal(applyPayloads[1].speed, 3.5, 'sync-we 必须立刻下发原版 WE 参数');
  } finally {
    await svc1.dispose();
  }

  // 7) 模拟宿主重启：新建 createWallpaperService 实例，首次 get-state 必须自愈拉起 live-scene 并携带记忆属性
  const wgc2 = createMockWgc();
  const svc2 = makeService(wgc2);
  try {
    const bootState = await svc2.handleRpc('get-state', {}, { getActiveTheme: () => 'dark' });
    assert.equal(bootState.ok, true);
    assert.equal(bootState.config.slots.dark.mediaType, 'live-scene');
    assert.equal(bootState.config.liveScene.workshopId, '887766');
    assert.equal(bootState.config.slotMediaMeta.dark.liveScene.switchSeq, 1);
    assert.equal(wgc2.startCalls.length, 1);
    assert.equal(wgc2.startCalls[0].wePayload.speed, 3.5);
  } finally {
    await svc2.dispose();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Codex P1/P2 回归：白名单路由 sync-we/reset、reconcile 并发目标合并及 dock-we-props 并发编辑保留 dirty', async () => {
  const { WALLPAPER_ALLOWED_ACTIONS } = await import('../src/daemon/constants.mjs');
  assert.equal(WALLPAPER_ALLOWED_ACTIONS.has('we-scene-props-sync-we'), true);
  assert.equal(WALLPAPER_ALLOWED_ACTIONS.has('we-scene-props-reset'), true);

  const tmp = makeTmp('prism-wave-l-codex-');
  const dlcDir = path.join(tmp, 'dlc');
  const configPath = path.join(tmp, 'cfg', 'obsidian-prism-wallpaper.json');
  const steamRoot = path.join(tmp, 'workshop', '431960');
  const sceneDir = path.join(steamRoot, '554433');
  fs.mkdirSync(sceneDir, { recursive: true });
  fs.writeFileSync(path.join(sceneDir, 'project.json'), JSON.stringify({
    title: 'Coalesce Scene', type: 'scene', preview: 'preview.jpg',
    general: { properties: { speed: { type: 'slider', value: 1 } } },
  }));
  fs.writeFileSync(path.join(sceneDir, 'preview.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
  assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, dlcDir, platform: 'win32' }).ok, true);

  let activeBridge = null;
  let standbyCount = 0;
  let releaseDetect = null;
  const mockWgc = {
    isWgcBridgeReady: () => true,
    getActiveBridge: () => activeBridge,
    startLiveBridge: async (p) => {
      activeBridge = { workshopId: p.workshopId, port: 59333, token: 'b'.repeat(48), width: 1920, height: 1080, fps: 30, state: 'ACTIVE_STREAMING' };
      return { ok: true, ...activeBridge, switchSeq: 1, reusedBridge: false };
    },
    enterWarmStandby: async () => { standbyCount += 1; activeBridge = null; return { ok: true, standby: true }; },
    stopLiveBridge: async () => { activeBridge = null; return { ok: true }; },
    dispose: async () => { activeBridge = null; },
  };
  let curTheme = 'dark';
  let gateDetect = false;
  const svc = createWallpaperService({
    baseDir: tmp, configPath, dlcDir, platform: 'win32', arch: 'x64', wgcRunner: mockWgc,
    getActiveTheme: () => curTheme,
    detectEnvironmentImpl: () => (!gateDetect
      ? Promise.resolve({ ok: true, supported: true, weExe: 'C:\\WE\\wallpaper64.exe', ffmpegExe: 'C:\\ffmpeg\\ffmpeg.exe', preferredEncoder: 'libx264', wgcAvailable: true })
      : new Promise((resolve) => {
          releaseDetect = () => resolve({ ok: true, supported: true, weExe: 'C:\\WE\\wallpaper64.exe', ffmpegExe: 'C:\\ffmpeg\\ffmpeg.exe', preferredEncoder: 'libx264', wgcAvailable: true });
        })),
    execFileImpl: (_f, _a, _o, cb) => cb(null, '', ''),
  });
  try {
    await svc.handleRpc('authorize-steam', { path: steamRoot });
    await svc.handleRpc('scan-steam');
    await svc.handleRpc('save-config', {
      enabled: true, syncLightDarkSlot: false,
      slots: { dark: { mediaType: 'live-scene', source: { kind: 'steam', steamId: '554433', path: path.join(sceneDir, 'preview.jpg'), mediaType: 'scene', sceneId: '554433' } } },
    });
    await mockWgc.stopLiveBridge();
    // 1) dark reconcile 在 detectEnvironment 挂起期间，立刻关闭壁纸 (enabled: false) 并触发二次 reconcile -> 合并追随最新目标，绝不提交旧场景
    gateDetect = true;
    const pBoot = svc.reconcileActiveLiveScene('boot', { activeTheme: 'dark' });
    await new Promise((r) => setTimeout(r, 10));
    await svc.handleRpc('save-config', { enabled: false });
    const pStop = svc.reconcileActiveLiveScene('disable', { activeTheme: 'dark' });
    releaseDetect?.();
    const [r1, r2] = await Promise.all([pBoot, pStop]);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(svc.getConfigSync('dark').liveScene, undefined);
    assert.equal(mockWgc.getActiveBridge(), null);
    assert.ok(standbyCount >= 0);

    // 2) executePrismDockAction 白名单支持 we-scene-props-reset 与 we-scene-props-sync-we
    const dockRes = await executePrismDockAction('we-scene-props-reset', { workshopId: '554433' }, {
      baseDir: tmp, configDir: tmp, dlcDir,
      rpc: { channelOrchestrator: { ensureWallpaperService: async () => svc } },
    });
    assert.equal(dockRes.ok, true);
    assert.equal(dockRes.propsSource, 'default');
  } finally {
    await svc.dispose();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Wave L P0/P2 回归：200 项多属性场景仅下发最小差异键（含 native 还原默认值），且 dock-we-props 采用两行独立不裁切表头', async () => {
  const dockWePropsSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-we-props.js'), 'utf8');
  assert.ok(dockWePropsSrc.includes("'we-props-head-top'") && dockWePropsSrc.includes("'we-props-head-sub'"), 'dock-we-props 必须分两行布局标题与按钮区');

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-wave-l-diff200-'));
  const dlcDir = path.join(tmp, 'dlc');
  const sidecarDataDir = path.join(tmp, 'sidecar');
  const configPath = path.join(tmp, 'config.json');
  const steamRoot = path.join(tmp, 'workshop', '431960');
  const sceneDir = path.join(steamRoot, '998877');
  const weDir = path.join(tmp, 'WE');
  const weExe = path.join(weDir, 'wallpaper64.exe');
  const weCfgPath = path.join(weDir, 'config.json');
  fs.mkdirSync(sceneDir, { recursive: true });
  fs.mkdirSync(weDir, { recursive: true });
  fs.writeFileSync(weExe, 'stub');

  const props = {};
  for (let i = 0; i < 198; i += 1) props[`opt_${i}`] = { order: i + 1, type: 'slider', value: i % 5, min: 0, max: 10 };
  props['<img src="https://x.test/logo.png">'] = { order: 201, type: 'bool', value: true };
  props['d'.repeat(70)] = { order: 202, type: 'bool', value: true };
  fs.writeFileSync(path.join(sceneDir, 'project.json'), JSON.stringify({
    title: 'Heavy 200 Props', type: 'scene', preview: 'preview.jpg', general: { properties: props },
  }));
  fs.writeFileSync(path.join(sceneDir, 'preview.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]));
  fs.writeFileSync(weCfgPath, JSON.stringify({
    Demo: {
      wproperties: {
        'D:/Steam/steamapps/workshop/content/431960/998877/project.json': {
          Monitor0: { opt_0: 9, opt_1: 8 },
        },
      },
    },
  }));
  assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, dlcDir, platform: 'win32' }).ok, true);

  const startPayloads = [];
  const mockWgc = {
    isWgcBridgeReady: () => true,
    getActiveBridge: () => null,
    startLiveBridge: async (params) => {
      startPayloads.push(params.savedProps || {});
      return { ok: true, workshopId: params.workshopId, port: 59901, token: 'b'.repeat(48), width: 1920, height: 1080, fps: 30, switchSeq: 1, reusedBridge: false };
    },
    enterWarmStandby: async () => ({ ok: true }),
    stopLiveBridge: async () => ({ ok: true }),
    dispose: async () => {},
  };
  const svc = createWallpaperService({
    baseDir: tmp, configPath, sidecarDataDir, weConfigPath: weCfgPath, dlcDir, platform: 'win32', arch: 'x64', wgcRunner: mockWgc,
    detectEnvironmentImpl: async () => ({ ok: true, supported: true, weExe, ffmpegExe: 'C:\\ffmpeg\\ffmpeg.exe', preferredEncoder: 'libx264', wgcAvailable: true }),
    execFileImpl: (_f, _a, _o, cb) => cb(null, '', ''),
  });
  try {
    await svc.handleRpc('authorize-steam', { path: steamRoot });
    await svc.handleRpc('scan-steam');
    // 将 opt_0 还原为出厂默认值 0，仅保留 opt_1=8（相对 default 不同）以及相对 WE native 还原了的 opt_0=0
    await svc.handleRpc('we-scene-props-set', { workshopId: '998877', properties: { opt_0: 0, opt_1: 8 } });
    const sel = await svc.handleRpc('select-steam', { workshopId: '998877', slot: 'dark' });
    assert.equal(sel.ok, true, sel.error || sel.code);
    assert.deepEqual(startPayloads[0], { opt_0: 0, opt_1: 8 }, '200 项场景只应下发差异键 + 从 WE native 还原默认的那 1 个键');
  } finally {
    await svc.dispose();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

function buildStoredZip(files) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const { name, data } of files) {
    const nameBuf = Buffer.from(name, 'utf8');
    const body = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    const crc = zlib.crc32(body) >>> 0;
    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(body.byteLength, 18);
    lfh.writeUInt32LE(body.byteLength, 22);
    lfh.writeUInt16LE(nameBuf.byteLength, 26);
    locals.push(lfh, nameBuf, body);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE(20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(body.byteLength, 20);
    cdh.writeUInt32LE(body.byteLength, 24);
    cdh.writeUInt16LE(nameBuf.byteLength, 28);
    cdh.writeUInt32LE(offset, 42);
    centrals.push(cdh, nameBuf);
    offset += lfh.byteLength + nameBuf.byteLength + body.byteLength;
  }
  const cdBuf = Buffer.concat(centrals);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(cdBuf.byteLength, 12);
  eocd.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cdBuf, eocd]);
}

function createWaveMDockHarness({ dlcInstalledInit = false, installBehavior = null, uninstallBehavior = null } = {}) {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const patchEl = (node) => {
    if (!node || node.__agPatchedM) return node;
    node.__agPatchedM = true;
    const cl = node.classList;
    node.classList = {
      add: (...cs) => { for (const c of cs) if (c) cl.add(String(c)); },
      remove: (...cs) => { for (const c of cs) if (c) cl.remove(String(c)); },
      contains: (c) => cl.contains(String(c)),
      toggle(c, f) { const on = f === undefined ? !cl.contains(String(c)) : Boolean(f); if (on) cl.add(String(c)); else cl.remove(String(c)); return on; },
    };
    node.scrollIntoView = () => {};
    node.insertBefore = (child, ref) => {
      if (child?.parentElement) child.parentElement.removeChild(child);
      const idx = ref ? node.children.indexOf(ref) : -1;
      child.parentElement = node;
      child.parentNode = node;
      if (idx >= 0) node.children.splice(idx, 0, child);
      else node.children.push(child);
      return child;
    };
    node.replaceChildren = (...next) => { while (node.children.length) node.removeChild(node.children[0]); for (const ch of next) if (ch) node.appendChild(ch); };
    return node;
  };
  doc.createElement = (tag) => patchEl(origCreate(tag));
  doc.createTextNode = (text) => ({
    nodeType: 3, tagName: '#TEXT', textContent: String(text ?? ''), children: [],
    parentElement: null, parentNode: null, classList: { contains: () => false }, hasAttribute: () => false, getAttribute: () => null,
  });
  patchEl(doc.documentElement); patchEl(doc.head); patchEl(doc.body);

  let dlcInstalled = dlcInstalledInit;
  let installStatus = { ok: true, id: 'wallpaper-scene-engine', phase: 'idle', receivedBytes: 0, totalBytes: 0, percent: 0, error: '' };
  const dockCalls = [];
  const wpCalls = [];
  const steamItems = [
    { id: '3001', title: 'Neon Rain Scene', type: 'scene', hasPreview: true },
    { id: '3002', title: 'Calm Video Loop', type: 'video', playable: true, hasPreview: true },
  ];
  const wpConfig = {
    enabled: true,
    syncLightDarkSlot: false,
    slots: {
      dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } },
      light: { source: { kind: 'builtin', builtinId: 'daylight-blinds' } },
    },
    library: { recent: [], favorites: [] },
    steam: { authorized: true, authorizedRoot: 'D:/Steam/431960', scanned: true, items: steamItems },
  };

  let now = 0;
  let nextTid = 1;
  const timers = new Map();
  const fakeSetTimeout = (fn, ms = 0) => {
    const id = nextTid++;
    timers.set(id, { fn, due: now + Math.max(0, Number(ms) || 0) });
    return id;
  };
  const fakeClearTimeout = (id) => { timers.delete(id); };
  const advanceTimersBy = async (ms) => {
    const target = now + ms;
    while (true) {
      let pickedId = null;
      let picked = null;
      for (const [id, item] of timers.entries()) {
        if (item.due <= target && (!picked || item.due < picked.due)) { pickedId = id; picked = item; }
      }
      if (!picked) break;
      timers.delete(pickedId);
      now = picked.due;
      picked.fn();
      await new Promise((r) => setImmediate(r));
    }
    now = target;
  };

  const sandbox = {
    document: doc,
    console,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    navigator: { language: 'zh-CN', platform: 'Win32' },
    MutationObserver: class { observe() {} disconnect() {} },
    __agPrismDockCall: (raw) => {
      const msg = JSON.parse(raw);
      dockCalls.push(msg);
      if (msg.action === 'dlc-state') {
        const pack = {
          id: 'wallpaper-scene-engine', name: 'Wallpaper 场景引擎', version: '1.0.0',
          url: 'https://github.com/rmvdesi/obsidian-prism/releases/download/v1.0.9/wallpaper-scene-engine.zip',
          installed: dlcInstalled,
        };
        return Promise.resolve({ ok: true, showDownloadableContent: true, packs: [pack], installed: dlcInstalled ? [pack] : [] });
      }
      if (msg.action === 'dlc-install-status') return Promise.resolve({ ...installStatus });
      if (msg.action === 'dlc-install') {
        if (typeof installBehavior === 'function') {
          return Promise.resolve(installBehavior(msg.payload, {
            setInstalled: (v) => { dlcInstalled = Boolean(v); },
            setStatus: (s) => { installStatus = { ok: true, id: 'wallpaper-scene-engine', ...s }; },
          }));
        }
        dlcInstalled = true;
        return Promise.resolve({ ok: true, id: 'wallpaper-scene-engine' });
      }
      if (msg.action === 'dlc-uninstall') {
        if (typeof uninstallBehavior === 'function') {
          return Promise.resolve(uninstallBehavior(msg.payload, { setInstalled: (v) => { dlcInstalled = Boolean(v); } }));
        }
        dlcInstalled = false;
        wpConfig.slots.dark.source = { kind: 'builtin', builtinId: 'obsidian-caustics' };
        return Promise.resolve({ ok: true, id: 'wallpaper-scene-engine', removed: true });
      }
      return Promise.resolve({ ok: true });
    },
    __agPrismWallpaperCall: (raw) => {
      const msg = JSON.parse(raw);
      wpCalls.push(msg);
      if (msg.action === 'get-state') return Promise.resolve({ ok: true, config: JSON.parse(JSON.stringify(wpConfig)), steam: wpConfig.steam });
      if (msg.action === 'select-steam') {
        const wid = String(msg.payload?.workshopId || '');
        const slot = msg.payload?.slot || 'dark';
        if (wid === '3001' && !dlcInstalled) return Promise.resolve({ ok: false, code: 'scene-dlc-required', requiresSceneDlc: true });
        wpConfig.slots[slot].source = { kind: 'steam', steamId: wid, path: `D:/mock/${wid}` };
        wpConfig.slots[slot].mediaType = wid === '3001' ? 'live-scene' : 'video';
        return Promise.resolve({ ok: true, steamId: wid, slot, engineMode: wid === '3001' ? 'live-wgc' : 'video', liveScene: wid === '3001' ? { workshopId: wid, switchSeq: 1 } : undefined, config: JSON.parse(JSON.stringify(wpConfig)) });
      }
      if (msg.action === 'we-scene-props-get') {
        return Promise.resolve({ ok: true, engineMode: 'live-wgc', propsSource: 'prism', defaults: { bloom: true }, values: { bloom: true }, schema: [{ key: 'bloom', type: 'bool', label: '泛光', value: true }] });
      }
      if (msg.action === 'we-scene-env') return Promise.resolve({ ok: true, wgcBridgeReady: true, liveActiveWorkshopId: '3001' });
      return Promise.resolve({ ok: true });
    },
  };
  sandbox.window = sandbox.globalThis = sandbox;
  const vmCtx = vm.createContext(sandbox);
  for (const name of [
    'dock-i18n-cjk.js', 'dock-i18n-latin.js', 'dock-i18n-v2-cjk.js', 'dock-i18n-v2-latin.js', 'dock-bridges.js', 'dock-store.js',
    'dock-ui-kit.js', 'dock-tab-wallpaper-optics.js', 'dock-wp-gallery-filter.js', 'dock-wp-gallery.js', 'dock-tab-wallpaper.js',
    'dock-we-props-parser.js', 'dock-we-props.js', 'dock-tab-system-modules.js', 'dock-tab-system-about.js', 'dock-tab-system.js', 'dock-shell.js',
  ]) {
    const fp = path.join(ROOT, 'vendor', 'prism-dock', name);
    vm.runInContext(fs.readFileSync(fp, 'utf8'), vmCtx, { filename: fp });
  }
  const dock = sandbox.__agPrismDock;
  const hostEl = doc.querySelector('[data-testid="ag-prism-dock-host"]');
  const flush = async (n = 4) => { for (let i = 0; i < n; i += 1) await new Promise((r) => setImmediate(r)); };
  return {
    doc, sandbox, dock, hostEl, dockCalls, wpCalls, advanceTimersBy, flush,
    setStatus: (s) => { installStatus = { ok: true, id: 'wallpaper-scene-engine', ...s }; },
    setInstalled: (v) => { dlcInstalled = Boolean(v); },
  };
}

test('Wave M (后端): wp-gallery-open 按需注入与哈希复用 + dlc-install-status 四阶段真实字节进度与并发单飞锁', async () => {
  const tmp = makeTmp('prism-wave-m-backend-');
  const dlcDir = path.join(tmp, 'dlc');
  const dom = createSettingsMiniDom();
  const sandbox = { window: null, globalThis: null, document: dom.doc };
  sandbox.window = sandbox.globalThis = sandbox;

  const ctx = {
    baseDir: tmp,
    configDir: tmp,
    dlcDir,
    dlcOpts: { baseDir: tmp, dlcDir, platform: 'win32' },
    evaluateInHost: async (expr) => vm.runInNewContext(expr, sandbox),
  };

  try {
    // 1) wp-gallery-open 首次注入 + 二次哈希命中复用
    const g1 = await executePrismDockAction('wp-gallery-open', {}, ctx);
    assert.equal(g1.ok, true);
    assert.equal(g1.injected, true);
    assert.equal(g1.reused, false);
    assert.equal(g1.hasWpGallery, true);
    assert.equal(typeof sandbox.__agPrismDockWpGallery?.renderGallery, 'function');
    assert.ok(sandbox.__agPrismDockWpGalleryHash);

    const g2 = await executePrismDockAction('wp-gallery-open', {}, ctx);
    assert.equal(g2.ok, true);
    assert.equal(g2.injected, false);
    assert.equal(g2.reused, true);
    assert.equal(g2.hasWpGallery, true);

    // 2) installRemotePack 四阶段实时字节进度 + dlc-install-status 查询 + 并发双击单飞锁（仅 1 次 fetch）
    const readmePayload = 'engine-payload-'.repeat(64);
    const readmeSha = crypto.createHash('sha256').update(readmePayload, 'utf8').digest('hex');
    const manifestJson = JSON.stringify({
      id: 'wallpaper-scene-engine', kind: 'engine-dlc', name: 'Wallpaper Scene Engine',
      version: '1.0.0', minPrismVersion: '1.0.9', license: 'GPL-3.0-only', platform: 'win32',
      compat: { platforms: ['win32'], arch: ['x64'] },
      integrity: { algorithm: 'sha256', files: { 'readme.txt': readmeSha } },
    });
    const zipBuf = buildStoredZip([
      { name: 'manifest.json', data: manifestJson },
      { name: 'readme.txt', data: readmePayload },
    ]);
    const zipSha = crypto.createHash('sha256').update(zipBuf).digest('hex');
    const half = Math.floor(zipBuf.byteLength / 2);
    const chunk1 = zipBuf.subarray(0, half);
    const chunk2 = zipBuf.subarray(half);

    let fetchCount = 0;
    let releaseChunk2 = null;
    const seenPhases = [];
    const midStatuses = [];
    const fetchFn = async (url) => {
      fetchCount += 1;
      assert.ok(url.includes('wallpaper-scene-engine.zip'));
      let step = 0;
      return {
        ok: true,
        status: 200,
        headers: new Map([['content-length', String(zipBuf.byteLength)]]),
        body: {
          getReader() {
            return {
              async read() {
                if (step === 0) { step = 1; return { done: false, value: chunk1 }; }
                if (step === 1) {
                  step = 2;
                  await new Promise((r) => { releaseChunk2 = r; });
                  return { done: false, value: chunk2 };
                }
                return { done: true, value: undefined };
              },
              releaseLock() {},
              async cancel() {},
            };
          },
          async cancel() {},
        },
      };
    };

    const remoteOpts = {
      baseDir: tmp,
      dlcDir,
      platform: 'win32',
      arch: 'x64',
      skipDnsLookup: true,
      fetchFn,
      packMeta: {
        id: 'wallpaper-scene-engine', kind: 'engine-dlc', version: '1.0.0',
        url: 'https://github.com/rmvdesi/obsidian-prism/releases/download/v1.0.9/wallpaper-scene-engine.zip',
        sha256: zipSha, sizeBytes: zipBuf.byteLength,
      },
      trustedEngineReleases: {
        'wallpaper-scene-engine': { zipSha256: [zipSha], files: { 'readme.txt': [readmeSha] } },
      },
      onProgress: (st) => { seenPhases.push(st.phase); },
    };

    // 模拟并发双击：同时发起两次 installRemotePack，仅允许 1 次真实下载请求
    const p1 = installRemotePack('wallpaper-scene-engine', remoteOpts);
    const p2 = installRemotePack('wallpaper-scene-engine', remoteOpts);
    for (let i = 0; i < 10 && !releaseChunk2; i += 1) await new Promise((r) => setTimeout(r, 5));
    assert.ok(releaseChunk2, 'chunk1 读完后应暂停等待 chunk2');
    const midRpc = await executePrismDockAction('dlc-install-status', { id: 'wallpaper-scene-engine' }, ctx);
    midStatuses.push(midRpc);
    assert.equal(midRpc.ok, true);
    assert.equal(midRpc.phase, 'downloading');
    assert.equal(midRpc.receivedBytes, chunk1.byteLength);
    assert.equal(midRpc.totalBytes, zipBuf.byteLength);
    assert.ok(midRpc.percent > 0 && midRpc.percent < 100);

    releaseChunk2();
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);
    assert.equal(fetchCount, 1, '并发双击单飞锁必须确保只发起 1 次 fetch');

    const finalSt = getInstallStatus('wallpaper-scene-engine', { baseDir: tmp, dlcDir });
    assert.equal(finalSt.phase, 'done');
    assert.equal(finalSt.percent, 100);
    for (const ph of ['connecting', 'downloading', 'verifying', 'extracting', 'done']) {
      assert.ok(seenPhases.includes(ph), `必须完整经过 ${ph} 阶段`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Wave M (前端): 未装 DLC 点 Scene -> 引导下载轮询实时进度 -> 零二次寻找自动拉起 + 静默页脚卸载闭环', async () => {
  let resolveInstall = null;
  let setStRef = null;
  let setInstRef = null;
  const h = createWaveMDockHarness({
    dlcInstalledInit: false,
    installBehavior: (_payload, ctl) => {
      setStRef = ctl.setStatus;
      setInstRef = ctl.setInstalled;
      ctl.setStatus({ phase: 'downloading', receivedBytes: 12582912, totalBytes: 26214400, percent: 48 });
      return new Promise((resolve) => { resolveInstall = resolve; });
    },
  });

  h.dock.open({ tab: 'wallpaper' });
  await h.flush();

  // 1) 未装 DLC：头部琥珀标、页脚不显示管理按钮、点击 Scene 锁定 pendingSceneId 并展开上下文引导卡
  assert.equal(h.hostEl.querySelector('[data-testid="prism-wp-dlc-manage-btn"]'), null, '未装 DLC 时页脚不应显示引擎管理按钮');
  assert.ok(h.hostEl.querySelector('[data-testid="prism-wp-engine-status-badge"]').textContent.includes('需引擎拓展模块'));
  const card = h.hostEl.querySelector('[data-testid="prism-wp-steam-item-3001"]');
  card.click();
  await h.flush();

  assert.equal(h.hostEl.querySelector('[data-testid="prism-wp-steam-item-3001"]').classList.contains('is-pending'), true, '被点击的 scene 必须高亮 .is-pending');
  const banner = h.hostEl.querySelector('[data-testid="prism-wp-scene-dlc-banner"]');
  assert.ok(banner, '未装 DLC 点击 scene 必须原地展开上下文引导卡');
  const instBtn = banner.querySelector('[data-testid="prism-wp-scene-dlc-install"]');
  assert.ok(instBtn && instBtn.textContent.includes('Neon Rain Scene'), '主按钮必须带目标场景名');

  // 2) 双击下载（前端单飞防连点），250ms 轮询更新真实字节进度条
  instBtn.click();
  instBtn.click();
  await h.flush();
  assert.equal(h.dockCalls.filter((c) => c.action === 'dlc-install').length, 1, '单飞锁必须阻止双击重复发起 dlc-install');

  await h.advanceTimersBy(260);
  const progText = h.hostEl.querySelector('[data-testid="prism-wp-dlc-progress-text"]');
  assert.ok(progText && progText.textContent.includes('12.0 MB / 25.0 MB (48%)'), '轮询必须实时更新字节与百分比进度');
  assert.equal(h.hostEl.querySelector('[data-testid="prism-wp-dlc-progress"]').getAttribute('data-phase'), 'downloading');

  // 3) 下载完成 -> 横幅收敛为“引擎已就绪”绿标 + 自动拉起 select-steam（零二次寻找）+ 页脚出现管理/卸载入口
  setStRef({ phase: 'done', receivedBytes: 26214400, totalBytes: 26214400, percent: 100 });
  setInstRef(true);
  resolveInstall({ ok: true, id: 'wallpaper-scene-engine' });
  await h.flush(6);

  assert.equal(h.hostEl.querySelector('[data-testid="prism-wp-scene-dlc-banner"]'), null, '安装完成后必须收敛横幅');
  assert.equal(h.hostEl.querySelector('[data-testid="prism-wp-dlc-strip"]'), null, '安装完成后不得残留推销条');
  assert.ok(h.hostEl.querySelector('[data-testid="prism-wp-engine-status-badge"]').textContent.includes('引擎已就绪'));
  const autoSel = h.wpCalls.find((c) => c.action === 'select-steam' && c.payload?.workshopId === '3001' && c.payload?.slot === 'dark');
  assert.ok(autoSel, '安装完成后必须自动拉起 select-steam 播放刚才点击的 pendingSceneId');
  const manageBtn = h.hostEl.querySelector('[data-testid="prism-wp-dlc-manage-btn"]');
  assert.ok(manageBtn, '安装完成后静默页脚必须出现“管理 / 卸载引擎扩展”入口');

  // 4) 点击静默页脚“管理 / 卸载引擎扩展” -> 弹窗确认 -> 调用 dlc-uninstall -> 隐藏按钮并恢复未装态
  manageBtn.click();
  await h.flush();
  const modalLayer = h.hostEl.shadowRoot ? h.hostEl.shadowRoot.querySelector('.dock-modal-layer') : h.hostEl.querySelector('.dock-modal-layer');
  assert.ok(modalLayer && modalLayer.hidden === false, '点击管理入口必须弹出安全卸载确认弹窗');
  assert.ok(modalLayer.textContent.includes('不改桌面与 Steam'), '弹窗须明确告知绝不改动桌面与 Steam 文件');
  const confirmBtn = modalLayer.querySelector('.is-danger') || modalLayer.querySelector('.btn-danger-quiet') || modalLayer.querySelectorAll('button').at(-1);
  confirmBtn.click();
  await h.flush(6);

  assert.equal(h.dockCalls.filter((c) => c.action === 'dlc-uninstall' && c.payload?.packId === 'wallpaper-scene-engine').length, 1);
  assert.equal(h.hostEl.querySelector('[data-testid="prism-wp-dlc-manage-btn"]'), null, '卸载后静默页脚必须隐藏管理按钮');
  assert.equal(h.hostEl.querySelector('[data-testid="prism-wp-we-props"]'), null, '卸载后必须关闭 WE 属性编辑器');
  assert.ok(h.hostEl.querySelector('[data-testid="prism-wp-engine-status-badge"]').textContent.includes('需引擎拓展模块'));
  h.dock.destroy();
});

test('Wave M (前端): 切子页签/关面板清 pendingSceneId 防误触发 + 失败三段式人话报错与一键重试恢复自动拉起', async () => {
  // Part A: 切向 optics 子页签后后台装完绝不误拉起 select-steam
  let resolveA = null;
  let setInstA = null;
  const hA = createWaveMDockHarness({
    dlcInstalledInit: false,
    installBehavior: (_p, ctl) => { setInstA = ctl.setInstalled; return new Promise((r) => { resolveA = r; }); },
  });
  hA.dock.open({ tab: 'wallpaper' });
  await hA.flush();
  hA.hostEl.querySelector('[data-testid="prism-wp-steam-item-3001"]').click();
  await hA.flush();
  hA.hostEl.querySelector('[data-testid="prism-wp-scene-dlc-install"]').click();
  await hA.flush();
  // 中途切换至 optics 子页签（离开 gallery 上下文）
  hA.hostEl.querySelector('[data-testid="prism-wp-subtab-optics"]').click();
  await hA.flush();
  setInstA(true);
  resolveA({ ok: true, id: 'wallpaper-scene-engine' });
  await hA.flush(6);
  assert.equal(hA.wpCalls.filter((c) => c.action === 'select-steam').length, 0, '切槽后后台安装完成绝不可误触发 select-steam 串槽');
  hA.dock.destroy();

  // Part B: 关闭面板后后台装完同样绝不误触发 select-steam
  let resolveB = null;
  let setInstB = null;
  const hB = createWaveMDockHarness({
    dlcInstalledInit: false,
    installBehavior: (_p, ctl) => { setInstB = ctl.setInstalled; return new Promise((r) => { resolveB = r; }); },
  });
  hB.dock.open({ tab: 'wallpaper' });
  await hB.flush();
  hB.hostEl.querySelector('[data-testid="prism-wp-steam-item-3001"]').click();
  await hB.flush();
  hB.hostEl.querySelector('[data-testid="prism-wp-scene-dlc-install"]').click();
  await hB.flush();
  hB.dock.close({ immediate: true });
  await hB.flush();
  setInstB(true);
  resolveB({ ok: true, id: 'wallpaper-scene-engine' });
  await hB.flush(6);
  assert.equal(hB.wpCalls.filter((c) => c.action === 'select-steam').length, 0, '关闭面板后后台安装完成绝不可误触发 select-steam');
  hB.dock.destroy();

  // Part C: 下载失败展示三段式人话报错（0 裸 Error: 堆栈）-> 点击一键重试恢复并自动拉起 pendingSceneId
  let attempt = 0;
  const hC = createWaveMDockHarness({
    dlcInstalledInit: false,
    installBehavior: (_p, ctl) => {
      attempt += 1;
      if (attempt === 1) return { ok: false, error: 'Error: sha256_mismatch at D:\\internal\\stack.js:42' };
      ctl.setInstalled(true);
      return { ok: true, id: 'wallpaper-scene-engine' };
    },
  });
  hC.dock.open({ tab: 'wallpaper' });
  await hC.flush();
  hC.hostEl.querySelector('[data-testid="prism-wp-steam-item-3001"]').click();
  await hC.flush();
  hC.hostEl.querySelector('[data-testid="prism-wp-scene-dlc-install"]').click();
  await hC.flush(4);

  const errBox = hC.hostEl.querySelector('[data-testid="prism-wp-dlc-error"]');
  assert.ok(errBox, '安装失败必须展示三段式人话报错盒');
  assert.equal(errBox.getAttribute('role'), 'alert');
  assert.ok(errBox.textContent.includes('引擎模块安装未完成'), '第 1 段须说明什么失败');
  assert.ok(errBox.textContent.includes('完整性校验未通过'), '第 2 段须映射为人类可读原因');
  assert.equal(errBox.textContent.includes('Error:') || errBox.textContent.includes('stack.js'), false, '绝不可透传裸 Error 或堆栈');
  const retryBtn = errBox.querySelector('[data-testid="prism-wp-dlc-retry"]');
  assert.ok(retryBtn && errBox.querySelector('[data-testid="prism-wp-dlc-import-toggle"]'), '第 3 段须提供一键重试与离线导入 ZIP');

  retryBtn.click();
  await hC.flush(6);
  assert.equal(hC.hostEl.querySelector('[data-testid="prism-wp-dlc-error"]'), null, '重试成功后报错盒必须清除');
  assert.equal(hC.wpCalls.filter((c) => c.action === 'select-steam' && c.payload?.workshopId === '3001').length, 1, '重试成功后必须自动拉起先前锁定的 pendingSceneId');
  hC.dock.destroy();
});

test('Codex P1 回归：下载途中 uninstallPack 中止并串行阻塞在途 installRemotePack，绝不复活落盘', async () => {
  const tmp = makeTmp('prism-dlc-race-');
  const dlcDir = path.join(tmp, 'dlc');
  const manifest = JSON.stringify({ id: 'wallpaper-scene-engine', kind: 'engine-dlc', name: 'Scene Engine', version: '1.0.0', minPrismVersion: '1.0.9', license: 'GPL-3.0-only' });
  // minimal valid stored ZIP
  const buildStoredZip = (files) => {
    const locals = [], centrals = [];
    let offset = 0;
    for (const [name, data] of files) {
      const nb = Buffer.from(name, 'utf8'), crc = zlib.crc32(data) >>> 0;
      const lfh = Buffer.alloc(30);
      lfh.writeUInt32LE(0x04034b50, 0); lfh.writeUInt16LE(20, 4); lfh.writeUInt32LE(crc, 14);
      lfh.writeUInt32LE(data.length, 18); lfh.writeUInt32LE(data.length, 22); lfh.writeUInt16LE(nb.length, 26);
      locals.push(lfh, nb, data);
      const cdh = Buffer.alloc(46);
      cdh.writeUInt32LE(0x02014b50, 0); cdh.writeUInt16LE(20, 4); cdh.writeUInt16LE(20, 6);
      cdh.writeUInt32LE(crc, 16); cdh.writeUInt32LE(data.length, 20); cdh.writeUInt32LE(data.length, 24);
      cdh.writeUInt16LE(nb.length, 28); cdh.writeUInt32LE(offset, 42);
      centrals.push(cdh, nb);
      offset += 30 + nb.length + data.length;
    }
    const cdBuf = Buffer.concat(centrals), eocd = Buffer.alloc(22);
    eocd.writeUInt32LE(0x06054b50, 0); eocd.writeUInt16LE(files.length, 8); eocd.writeUInt16LE(files.length, 10);
    eocd.writeUInt32LE(cdBuf.length, 12); eocd.writeUInt32LE(offset, 16);
    return Buffer.concat([...locals, cdBuf, eocd]);
  };
  const zipBuf = buildStoredZip([['manifest.json', Buffer.from(manifest, 'utf8')]]);
  const sha = crypto.createHash('sha256').update(zipBuf).digest('hex');

  let releaseChunk;
  const chunkGate = new Promise((r) => { releaseChunk = r; });
  try {
    const installPromise = installRemotePack('wallpaper-scene-engine', {
      dlcDir,
      skipDnsLookup: true,
      packMeta: { id: 'wallpaper-scene-engine', kind: 'engine-dlc', url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.9/engine.zip', sha256: sha, sizeBytes: zipBuf.length },
      fetchFn: async () => ({
        ok: true,
        status: 200,
        headers: { get: (k) => (k.toLowerCase() === 'content-length' ? String(zipBuf.length) : '') },
        body: {
          getReader() {
            let idx = 0;
            return {
              async read() {
                if (idx === 0) { idx = 1; return { done: false, value: zipBuf.subarray(0, 10) }; }
                if (idx === 1) { await chunkGate; idx = 2; return { done: false, value: zipBuf.subarray(10) }; }
                return { done: true, value: undefined };
              },
              async cancel() {},
              releaseLock() {},
            };
          },
        },
      }),
    });
    await new Promise((r) => setTimeout(r, 20));
    const uninstallPromise = uninstallPack('wallpaper-scene-engine', { dlcDir });
    releaseChunk();
    const [instRes, unRes] = await Promise.all([installPromise, uninstallPromise]);
    assert.equal(instRes.ok, false);
    assert.equal(instRes.error, 'install_cancelled');
    assert.equal(unRes.ok, true);
    assert.equal(fs.existsSync(path.join(dlcDir, 'wallpaper-scene-engine')), false, '卸载完成后绝不可再落盘已取消的安装包');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Wave R DLC facade exports offline engine import and both installer manifests protect dlc/', () => {
  assert.equal(typeof importOfflineZip, 'function');
  const cs = fs.readFileSync(path.join(ROOT, 'installer', 'common', 'InstallManifest.cs'), 'utf8');
  const swift = fs.readFileSync(path.join(ROOT, 'installer', 'macos', 'Common', 'InstallManifest.swift'), 'utf8');
  assert.match(cs, /"dlc\/"/);
  assert.match(swift, /"dlc\/"/);
});

test('Codex 终审回归：cleanupSceneWindows 失败阻断卸载并保留 DLC，purgePrefs 目录删除失败如实报错', async () => {
  const tmp = makeTmp('prism-codex-uninstall-truth-');
  const dlcDir = path.join(tmp, 'dlc');
  const wpCfgPath = path.join(tmp, 'obsidian-prism-wallpaper.json');
  const ledgerPath = path.join(tmp, 'scene-windows.json');
  const propsDir = path.join(tmp, 'we-scene-props');
  try {
    assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, dlcDir, platform: 'win32', arch: 'x64' }).ok, true);
    fs.writeFileSync(wpCfgPath, JSON.stringify({
      enabled: true,
      slots: { dark: { source: { kind: 'steam', steamId: '445566' }, mediaType: 'scene' } },
    }));
    const { recordSceneWindow } = await import('../src/daemon/wallpaper-scene-ledger.mjs');
    recordSceneWindow('ObsidianPrismScene_Locked', { weExe: 'C:\\WE\\wallpaper64.exe' }, { ledgerPath });

    // 1) 场景窗关闭命令失败且无关闭回调回退 -> 必须阻断卸载并保留 DLC 文件
    const ctxFailWin = {
      baseDir: tmp,
      configDir: tmp,
      dlcDir,
      wallpaperConfigPath: wpCfgPath,
      dlcOpts: { baseDir: tmp, dlcDir, platform: 'win32' },
      sceneLedgerOpts: {
        ledgerPath,
        discoverLive: false,
        execFileImpl: (_f, _a, _o, cb) => cb(new Error('close_window_denied')),
      },
      readConfig: () => ({ language: 'zh-CN', showDownloadableContent: true }),
    };
    const res1 = await executePrismDockAction('dlc-uninstall', { packId: 'wallpaper-scene-engine' }, ctxFailWin);
    assert.equal(res1.ok, false);
    assert.equal(res1.code, 'scene_windows_cleanup_failed');
    assert.ok(res1.humanError?.message);
    assert.equal(fs.existsSync(path.join(dlcDir, 'wallpaper-scene-engine')), true, '场景窗未关闭时绝不可删掉 DLC');

    // 2) 场景窗关闭成功后，若 purgePrefs=true 且 we-scene-props 目录删除失败 -> 绝不可伪报 ok:true
    fs.mkdirSync(propsDir, { recursive: true });
    fs.writeFileSync(path.join(propsDir, '445566.json'), '{"speed":2}');
    const ctxFailPurge = {
      baseDir: tmp,
      configDir: tmp,
      dlcDir,
      wallpaperConfigPath: wpCfgPath,
      dlcOpts: { baseDir: tmp, dlcDir, platform: 'win32' },
      sceneLedgerOpts: {
        ledgerPath,
        discoverLive: false,
        execFileImpl: (_f, _a, _o, cb) => cb(null, '', ''),
      },
      rmSyncImpl() {
        const err = new Error('props_dir_locked');
        err.code = 'EBUSY';
        throw err;
      },
      readConfig: () => ({ language: 'en', showDownloadableContent: true }),
    };
    const res2 = await executePrismDockAction('dlc-uninstall', { packId: 'wallpaper-scene-engine', purgePrefs: true }, ctxFailPurge);
    assert.equal(res2.ok, false);
    assert.equal(res2.code, 'dlc_preferences_purge_failed');
    assert.ok(res2.humanError?.message);
    assert.equal(fs.existsSync(propsDir), true);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('P1-1 & P1-2: savePatch/clearMedia/pickMedia cancel pending we-scene-render, pre-stop covers starting/baking, and light-host routes single-slot dark', async () => {
  const tmp = makeTmp('prism-we-p1-12-');
  const dlcDir = path.join(tmp, 'dlc');
  const steamRoot = path.join(tmp, 'workshop', '431960');
  const sceneDir = path.join(steamRoot, '991100');
  const imgPath = path.join(tmp, 'fresh.png');
  try {
    fs.mkdirSync(sceneDir, { recursive: true });
    fs.writeFileSync(path.join(sceneDir, 'project.json'), JSON.stringify({ type: 'scene', title: 'P1 Scene', preview: 'preview.jpg' }));
    fs.writeFileSync(path.join(sceneDir, 'preview.jpg'), Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]));
    fs.writeFileSync(imgPath, Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
      0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x60, 0x00, 0x00, 0x00,
      0x02, 0x00, 0x01, 0xe5, 0x27, 0xde, 0xfc, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
      0x42, 0x60, 0x82,
    ]));
    assert.equal(installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, dlcDir, platform: 'win32', arch: 'x64' }).ok, true);

    const cacheMp4 = path.join(dlcDir, 'wallpaper-scene-engine', 'rendered-cache', '991100_000000000000.mp4');
    makeSampleMp4(cacheMp4);
    let cancelRenderCalls = 0;
    let stopLiveCalls = 0;
    let releaseRender = null;
    let wgcState = { state: 'IDLE', starting: false, baking: false, activeBridge: null };
    const startLiveArgs = [];

    const svc = createWallpaperService({
      baseDir: tmp,
      dlcDir,
      configPath: path.join(tmp, 'wallpaper.json'),
      platform: 'win32',
      arch: 'x64',
      getActiveTheme: () => 'light',
      weBridge: {
        computePropertiesHash: () => '000000000000',
        detectEnvironment: async () => ({ ok: true, supported: true, wgcAvailable: true, weExe: 'C:\\WE\\wallpaper64.exe', ffmpegExe: 'C:\\ffmpeg\\ffmpeg.exe', preferredEncoder: 'libx264' }),
        startSceneRender: async () => ({ ok: true, jobId: 'job-async-1', status: 'rendering', outputPath: cacheMp4 }),
        waitForRender: () => new Promise((r) => { releaseRender = () => r({ status: 'completed', outputPath: cacheMp4 }); }),
        cancelRender: async () => { cancelRenderCalls += 1; return { ok: true, cancelled: true }; },
        closeSceneWindow: async () => ({ ok: true }),
        cleanupForUninstall: async () => ({ ok: true }),
        getRenderStatus: () => ({ ok: true, status: 'idle' }),
      },
      wgcRunner: {
        isWgcBridgeReady: () => true,
        getActiveBridge: () => wgcState.activeBridge,
        getState: () => wgcState,
        startLiveBridge: async (p) => {
          startLiveArgs.push(p);
          const br = { workshopId: p.workshopId, port: 59701, token: 'tok', width: 1280, height: 720, fps: 60, switchSeq: 1, state: 'ACTIVE_STREAMING' };
          wgcState = { state: 'ACTIVE_STREAMING', starting: false, baking: false, activeBridge: br };
          return { ok: true, ...br };
        },
        stopLiveBridge: async () => { stopLiveCalls += 1; wgcState = { state: 'IDLE', starting: false, baking: false, activeBridge: null }; return { ok: true }; },
        enterWarmStandby: async () => ({ ok: true }),
        cancelBake: () => true,
        dispose: async () => {},
      },
    });
    try {
      await svc.handleRpc('authorize-steam', { path: steamRoot });
      await svc.handleRpc('scan-steam');

      const swRes = await svc.handleRpc('we-scene-switch-mode', { mode: 'live-wgc', workshopId: '991100' }, { getActiveTheme: () => 'light' });
      assert.equal(swRes.ok, true);
      assert.equal(swRes.slot, 'dark');
      assert.equal(swRes.deferredUntilSlotActive, undefined);
      assert.equal(startLiveArgs.length, 1);

      const swExplicitLight = await svc.handleRpc('we-scene-switch-mode', { mode: 'live-wgc', workshopId: '991100', slot: 'light' }, { getActiveTheme: () => 'light' });
      assert.equal(swExplicitLight.ok, true);
      assert.equal(swExplicitLight.slot, 'dark');
      assert.equal(swExplicitLight.deferredUntilSlotActive, undefined);

      wgcState = { state: 'IDLE', starting: true, baking: false, activeBridge: null };
      const prevStops = stopLiveCalls;
      await svc.handleRpc('save-config', { enabled: false });
      assert.ok(stopLiveCalls > prevStops, 'savePatch must stop WGC even when starting=true and activeBridge=null');

      const origReqBake = svc.wgcRunner.requestBakeViaWgc;
      svc.wgcRunner.requestBakeViaWgc = null;
      const renderRes = await svc.handleRpc('we-scene-render', { workshopId: '991100', force: true });
      assert.equal(renderRes.ok, true);
      assert.equal(renderRes.jobId, 'job-async-1');
      await svc.handleRpc('save-config', { enabled: true, mediaPath: imgPath });
      assert.ok(cancelRenderCalls >= 1, 'save-config switching wallpaper must bump sceneSessionEpoch and cancel pending render');
      releaseRender();
      await new Promise((r) => setTimeout(r, 25));
      const cfgAfter = await svc.handleRpc('get-state');
      assert.equal(cfgAfter.config.slots.dark.source.kind, 'local', 'late waitForRender completion must NOT overwrite newer local wallpaper');
      assert.equal(cfgAfter.config.slots.dark.source.path, fs.realpathSync.native(imgPath));
      svc.wgcRunner.requestBakeViaWgc = origReqBake;

      // P1-C: we-scene-render stalled in early detectEnvironment is cancelled & superseded when we-scene-switch-mode switches to live-wgc
      let releaseEarlyDetect = null;
      let earlyDetectEntered = null;
      const enteredP = new Promise((r) => { earlyDetectEntered = r; });
      const origDetect = svc.weBridge?.detectEnvironment;
      let detectCallIdx = 0;
      const customSvc = createWallpaperService({
        baseDir: tmp, dlcDir, configPath: path.join(tmp, 'wallpaper-p1c.json'), platform: 'win32',
        weBridge: {
          computePropertiesHash: () => '000000000000',
          detectEnvironment: async () => {
            detectCallIdx += 1;
            if (detectCallIdx === 1) { earlyDetectEntered(); await new Promise((r) => { releaseEarlyDetect = r; }); }
            return { ok: true, supported: true, wgcAvailable: true, weExe: 'C:\\WE\\wallpaper64.exe', ffmpegExe: 'C:\\ffmpeg\\ffmpeg.exe', preferredEncoder: 'libx264' };
          },
          startSceneRender: async () => ({ ok: true, jobId: 'should-never-start' }),
          cancelRender: async () => { cancelRenderCalls += 1; return { ok: true, cancelled: true }; },
          closeSceneWindow: async () => ({ ok: true }),
          cleanupForUninstall: async () => ({ ok: true }),
          getRenderStatus: () => ({ ok: true, status: 'idle' }),
        },
        wgcRunner: {
          isWgcBridgeReady: () => true, getActiveBridge: () => null, getState: () => ({ state: 'IDLE', starting: false, baking: false }),
          startLiveBridge: async (p) => ({ ok: true, workshopId: p.workshopId, port: 59702, token: 'tok', width: 1280, height: 720, fps: 60, switchSeq: 1, state: 'ACTIVE_STREAMING' }),
          stopLiveBridge: async () => ({ ok: true }), enterWarmStandby: async () => ({ ok: true }), cancelBake: () => true, dispose: async () => {},
        },
      });
      try {
        await customSvc.handleRpc('authorize-steam', { path: steamRoot });
        await customSvc.handleRpc('scan-steam');
        const prevCancelCount = cancelRenderCalls;
        const stalledRenderP = customSvc.handleRpc('we-scene-render', { workshopId: '991100', force: true });
        await enteredP;
        const switchLiveRes = await customSvc.handleRpc('we-scene-switch-mode', { mode: 'live-wgc', workshopId: '991100' });
        assert.equal(switchLiveRes.ok, true);
        assert.ok(cancelRenderCalls > prevCancelCount, 'we-scene-switch-mode must cancel in-flight render even during early detect stage');
        releaseEarlyDetect();
        const stalledRes = await stalledRenderP;
        assert.equal(stalledRes.ok, false);
        assert.equal(stalledRes.code, 'scene_session_superseded');
      } finally {
        await customSvc.dispose();
      }
    } finally {
      await svc.dispose();
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('dock-we-props: 脏属性 flushSave 返回 config_write_failed 时中止切实时/生成且不发下游请求', async () => {
  const dom = createSettingsMiniDom();
  const expr = buildWePropsBundleExpression({ rootDir: ROOT });
  const sandbox = {
    window: null,
    globalThis: null,
    document: dom.doc,
    setTimeout,
    clearTimeout,
  };
  sandbox.window = sandbox.globalThis = sandbox;
  vm.runInNewContext(expr, sandbox);
  const weProps = sandbox.__agPrismDockWeProps;

  const wpCalls = [];
  const callWp = async (action, payload) => {
    wpCalls.push({ action, payload });
    if (action === 'we-scene-env') return { ok: true, wgcBridgeReady: true };
    if (action === 'we-scene-props-get') {
      return {
        ok: true,
        engineMode: 'baked-loop',
        propsSource: 'prism',
        defaults: { bloom: true },
        values: { bloom: true },
        schema: [{ key: 'bloom', type: 'bool', label: '泛光', value: true }],
      };
    }
    if (action === 'we-scene-props-set') {
      return { ok: false, code: 'config_write_failed' };
    }
    return { ok: true };
  };

  const ctx = {
    doc: dom.doc,
    win: sandbox,
    lang: 'zh-CN',
    platform: 'win32',
    t: (k) => k,
    toast: () => {},
    refresh: () => {},
  };

  const host = dom.doc.createElement('section');
  weProps.mountSceneSlot(ctx, host, {
    installed: true,
    selectedSceneId: '4466',
    items: [{ id: '4466', title: 'AbortOnFlushFailScene', type: 'scene' }],
    slotKey: 'dark',
    callWp,
  });
  await new Promise((r) => setTimeout(r, 20));

  const slotHost = host.querySelector('[data-testid="prism-wp-we-slot"]');
  try {
    const toggleBtn = host.querySelector('[data-we-prop="bloom"]');
    const swLiveBtn = host.querySelector('[data-testid="prism-wp-we-switch-live"]');
    const renderBtn = host.querySelector('[data-testid="prism-wp-we-render-btn"]');
    const errBox = host.querySelector('[data-testid="prism-wp-we-save-error"]');
    const progBox = host.querySelector('[data-testid="prism-wp-we-progress"]');

    // 1) 制造脏属性后立即点击「切实时场景」-> flushSave 失败后中止，绝不发 we-scene-switch-mode
    toggleBtn.click();
    swLiveBtn.click();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(
      wpCalls.filter((c) => c.action === 'we-scene-props-set').length,
      1,
      '切实时前必须先 flushSave 尝试落盘'
    );
    assert.equal(
      wpCalls.some((c) => c.action === 'we-scene-switch-mode'),
      false,
      'flushSave 返回 config_write_failed 后绝不可继续下发 we-scene-switch-mode'
    );
    assert.equal(errBox.hidden, false);
    assert.equal(swLiveBtn.disabled, false);

    // 2) 脏属性仍保留，点击「生成循环壁纸」-> flushSave 再次失败后中止，绝不发 we-scene-render
    renderBtn.click();
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(
      wpCalls.filter((c) => c.action === 'we-scene-props-set').length,
      2,
      '生成动作前必须重新尝试 flushSave 保留的脏属性'
    );
    assert.equal(
      wpCalls.some((c) => c.action === 'we-scene-render'),
      false,
      'flushSave 返回 config_write_failed 后绝不可继续下发 we-scene-render'
    );
    assert.equal(errBox.hidden, false);
    assert.equal(progBox.hidden, true);
    assert.equal(renderBtn.disabled, false);
  } finally {
    slotHost?.__agWePropsDispose?.();
    await new Promise((r) => setTimeout(r, 10));
  }
});

test('dock-dlc-errors dlc_untrusted_engine_binary distinguishes outdated plugin vs unofficial ZIP across all 11 locales with 0 non-CJK leaks', async () => {
  const { DLC_ACTION_IDS, DLC_COPY } = await import('../src/daemon/dock-dlc-errors.mjs');
  const { formatDockHumanError } = await import('../src/daemon/dock-human-errors.mjs');
  const locales = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const nonCjk = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const cjkRe = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  const untrustedIdx = Object.keys(DLC_ACTION_IDS).indexOf('dlc_untrusted_engine_binary');
  assert.equal(untrustedIdx, 3);

  for (const loc of locales) {
    const entry = DLC_COPY[loc]?.[untrustedIdx];
    assert.ok(Array.isArray(entry) && entry.length === 3, `Missing 3-part entry for ${loc}`);
    const human = formatDockHumanError('dlc_untrusted_engine_binary', {}, loc);
    assert.equal(human.code, 'dlc_untrusted_engine_binary');
    assert.ok(human.message.includes('Obsidian Prism'), `${loc} must mention updating Obsidian Prism`);
    assert.ok(/ZIP/i.test(human.message), `${loc} must mention importing an official verified ZIP`);
    if (nonCjk.includes(loc)) {
      assert.equal(cjkRe.test(human.message), false, `CJK leak in ${loc}: ${human.message}`);
    }
  }
});

test('Ed25519-signed wallpaper-scene-engine offline ZIP passes importOfflineZip & verifyTrustedBridgeExeTransport and rejects tampering', async () => {
  const { buildWallpaperSceneEngineZip } = await import('../scripts/build-dlc-pack.mjs');
  const { verifyTrustedBridgeExeTransport } = await import('../src/daemon/wgc-transport.mjs');
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const pubB64 = spki.subarray(spki.length - 32).toString('base64');
  const privPem = privateKey.export({ format: 'pem', type: 'pkcs8' });

  const tmp = makeTmp('prism-we-ed25519-');
  try {
    const exePath = path.join(tmp, 'obsidian-prism-wgc-bridge.exe');
    fs.writeFileSync(exePath, Buffer.from('MZ-WE-DLC-ED25519-EXE'));
    const built = buildWallpaperSceneEngineZip({
      exePath,
      rootDir: ROOT,
      outDir: path.join(tmp, 'dist'),
      ed25519PrivateKey: privPem,
      ed25519PublicKeys: [pubB64],
    });
    assert.equal(built.ok, true);

    const dlcDir = path.join(tmp, 'dlc');
    const imp = importOfflineZip(built.zipPath, { dlcDir, platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] });
    assert.equal(imp.ok, true, imp.error);

    const installedExe = path.join(dlcDir, 'wallpaper-scene-engine', 'bin', 'obsidian-prism-wgc-bridge.exe');
    const checkOk = verifyTrustedBridgeExeTransport(installedExe, {
      shouldVerifyBinary: true,
      resolvedDlcDir: dlcDir,
      opts: { platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] },
    });
    assert.equal(checkOk.ok, true);
    assert.equal(checkOk.supportsControlToken, true);

    fs.writeFileSync(installedExe, Buffer.from('MZ-TAMPERED'));
    const checkTampered = verifyTrustedBridgeExeTransport(installedExe, {
      shouldVerifyBinary: true,
      resolvedDlcDir: dlcDir,
      opts: { platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] },
    });
    assert.equal(checkTampered.ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
