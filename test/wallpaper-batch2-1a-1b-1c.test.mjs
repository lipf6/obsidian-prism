// Batch 2 targeted unit tests: 1A (pausedByReducedMotion + hot-resume), 1B (#391 missing FFmpeg/WE human errors), 1C (#321 light-mode wallpaper unblock)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const WP_DIR = path.join(ROOT, 'vendor', 'wallpaper');
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const ALL_11_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const NON_CJK_8_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];

function makeTmp(prefix) {
  return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function loadFullWallpaperSandbox({ reducedMatches = false, framePainter = null } = {}) {
  const { doc } = createSettingsMiniDom();
  const winListeners = new Map();
  const docListeners = new Map();
  const observers = [];
  let innerHtmlWrites = 0;

  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'video') {
      el.paused = false;
      el.readyState = 4;
      el.muted = true;
      el.playCalls = 0;
      el.pauseCalls = 0;
      el.play = () => { el.paused = false; el.playCalls += 1; return Promise.resolve(); };
      el.pause = () => { el.paused = true; el.pauseCalls += 1; };
      el.load = () => {};
    }
    if (String(tag).toLowerCase() === 'canvas') {
      el.width = 64;
      el.height = 36;
      el.getContext = () => ({
        drawImage() {},
        clearRect() {},
        getImageData: () => ({ data: new Uint8ClampedArray(64 * 36 * 4).fill(framePainter ? 180 : 90), width: 64, height: 36 }),
      });
    }
    return el;
  };
  doc.addEventListener = (t, fn) => {
    if (!docListeners.has(t)) docListeners.set(t, new Set());
    docListeners.get(t).add(fn);
  };
  doc.removeEventListener = (t, fn) => docListeners.get(t)?.delete(fn);
  doc.hasFocus = () => true;

  const notifyAttr = (target, attrName) => {
    for (const obs of observers) {
      if (!obs.active || obs.target !== target) continue;
      if (Array.isArray(obs.filter) && !obs.filter.includes(attrName)) continue;
      obs.cb([{ type: 'attributes', target, attributeName: attrName }]);
    }
  };
  const origSetAttr = doc.documentElement.setAttribute.bind(doc.documentElement);
  doc.documentElement.setAttribute = (k, v) => {
    origSetAttr(k, v);
    notifyAttr(doc.documentElement, k);
  };
  const origRmAttr = doc.documentElement.removeAttribute.bind(doc.documentElement);
  doc.documentElement.removeAttribute = (k) => {
    origRmAttr(k);
    notifyAttr(doc.documentElement, k);
  };

  class MockMutationObserver {
    constructor(cb) { this.cb = cb; this.active = false; this.target = null; this.filter = null; observers.push(this); }
    observe(target, cfg = {}) { this.active = true; this.target = target; this.filter = cfg.attributeFilter || null; }
    disconnect() { this.active = false; }
  }

  let isReduced = reducedMatches;
  const sandbox = {
    document: doc,
    location: { href: 'http://127.0.0.1/' },
    CustomEvent: class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    MutationObserver: MockMutationObserver,
    matchMedia: (q) => ({ matches: String(q).includes('prefers-reduced-motion') ? isReduced : false, addEventListener() {}, removeEventListener() {} }),
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, new Set());
      winListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) {
      for (const fn of [...(winListeners.get(ev.type) || [])]) fn(ev);
      return true;
    },
    requestAnimationFrame: (fn) => setTimeout(fn, 0),
    cancelAnimationFrame: (id) => clearTimeout(id),
    setTimeout, clearTimeout,
    URL, Math, JSON, Number, String, Boolean, Array, Object, Set, Map, WeakMap, Promise, RegExp, Date, Error,
    __reportInnerHtml: () => { innerHtmlWrites += 1; },
  };
  sandbox.window = sandbox.globalThis = sandbox;

  const files = [
    'wallpaper-client.js',
    'optics-color.js',
    'optics-vision.js',
    'optics-dna.js',
    'optics-tokens.js',
    'optics-css-stages.js',
    'optics-css-theater.js',
    'optics-css-surfaces.js',
    'optics-css-secondary.js',
    'optics-css.js',
    'optics-layout.js',
    'living-stage.js',
    'home-plaque.js',
    'wallpaper-procedural.js',
    'runtime-curator.js',
    'stage-bridge.js',
    'optics-vars-applier.js',
    'runtime-dom.js',
    'wallpaper-admire.js',
    'wallpaper-runtime.js',
  ];
  for (const rel of files) {
    vm.runInNewContext(fs.readFileSync(path.join(WP_DIR, rel), 'utf8'), sandbox, { filename: rel });
  }
  return {
    sandbox,
    doc,
    html: doc.documentElement,
    setReduced: (v) => { isReduced = Boolean(v); },
    getInnerHtmlWrites: () => innerHtmlWrites,
    dispatchWinEvent: (type, detail) => sandbox.dispatchEvent({ type, detail }),
  };
}

test('1A: isIgnoreReducedMotion + pausedByReducedMotion on L0/L1 + live hot-resume via ag-prism-rm-change & htmlObserver', () => {
  const { isIgnoreReducedMotion } = require(path.join(WP_DIR, 'wallpaper-client.js'));
  const { doc: d1 } = createSettingsMiniDom();
  const w1 = {};
  assert.equal(isIgnoreReducedMotion(d1, w1), false);
  d1.documentElement.setAttribute('data-ag-cs-ignore-rm', '1');
  assert.equal(isIgnoreReducedMotion(d1, w1), true);
  d1.documentElement.removeAttribute('data-ag-cs-ignore-rm');
  assert.equal(isIgnoreReducedMotion(d1, { __agPrism: { getState: () => ({ cfg: { ignoreReducedMotion: true } }) } }), true);
  assert.equal(isIgnoreReducedMotion(d1, { __agPrismDock: { getState: () => ({ config: { ignoreReducedMotion: true } }) } }), true);

  // L0 client exposes pausedByReducedMotion & ignoreReducedMotion
  const clientMod = require(path.join(WP_DIR, 'wallpaper-client.js'));
  const { doc: l0Doc } = createSettingsMiniDom();
  const l0Win = {
    document: l0Doc,
    location: { href: 'http://127.0.0.1/' },
    matchMedia: (q) => ({ matches: String(q).includes('prefers-reduced-motion') }),
  };
  const l0Client = clientMod.createWallpaperClient({ window: l0Win, document: l0Doc });
  l0Client.applyConfig({
    enabled: true,
    slots: { dark: { source: { kind: 'local', path: 'x.mp4' }, mediaType: 'video' } },
    slotMediaUrls: { dark: 'http://127.0.0.1:9/v.mp4' },
    slotMediaTypes: { dark: 'video' },
  });
  assert.equal(l0Client.getState().pausedByReducedMotion, true);
  assert.equal(l0Client.getDebugState().pausedByReducedMotion, true);
  assert.equal(l0Client.getState().ignoreReducedMotion, false);
  assert.equal(l0Client.getDebugState().ignoreReducedMotion, false);
  l0Doc.documentElement.setAttribute('data-ag-cs-ignore-rm', '1');
  assert.equal(l0Client.getState().pausedByReducedMotion, false);
  assert.equal(l0Client.getState().ignoreReducedMotion, true);
  assert.equal(l0Client.getDebugState().ignoreReducedMotion, true);
  l0Client.destroy();

  // L1 full runtime: pausedByReducedMotion + hot-resume on data-ag-cs-ignore-rm & ag-prism-rm-change & data-ag-cs-motion
  const env = loadFullWallpaperSandbox({ reducedMatches: true });
  const stageCalls = [];
  const origFactory = env.sandbox.__agPrismWpStageBridge.createStageBridgeController;
  env.sandbox.__agPrismWpStageBridge.createStageBridgeController = (ctx) => {
    const ctrl = origFactory(ctx);
    const origSync = ctrl.syncLifecycle;
    ctrl.syncLifecycle = (paused) => { stageCalls.push(paused); return origSync?.(paused); };
    return ctrl;
  };

  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  let notifyCount = 0;
  client.subscribe(() => { notifyCount += 1; });

  client.applyConfig({
    enabled: true,
    schemaVersion: 2,
    slots: { dark: { source: { kind: 'local', path: 'clip.mp4' }, mediaType: 'video', mediaUrl: 'http://127.0.0.1:45555/wp/clip.mp4' } },
    slotMediaUrls: { dark: 'http://127.0.0.1:45555/wp/clip.mp4' },
    slotMediaTypes: { dark: 'video' },
  });

  const videoEl = env.doc.querySelector('video.ag-prism-wp-media');
  assert.ok(videoEl, 'L1 must mount video element');
  assert.equal(client.getState().pausedByReducedMotion, true);
  assert.equal(client.getDebugState().pausedByReducedMotion, true);
  assert.equal(client.getState().ignoreReducedMotion, false);
  assert.equal(client.shouldPauseVideo(), true);
  assert.equal(videoEl.paused, true);

  // Hot-enable ignoreReducedMotion via attribute -> htmlObserver must immediately resume video & sync stageBridge & notify()
  const notifiesBeforeAttr = notifyCount;
  const stageBeforeAttr = stageCalls.length;
  env.html.setAttribute('data-ag-cs-ignore-rm', '1');
  assert.equal(client.getState().ignoreReducedMotion, true);
  assert.equal(client.getState().pausedByReducedMotion, false);
  assert.equal(client.getDebugState().pausedByReducedMotion, false);
  assert.equal(client.shouldPauseVideo(), false);
  assert.equal(videoEl.paused, false, 'Video must immediately play when ignoreReducedMotion becomes true');
  assert.ok(stageCalls.length > stageBeforeAttr && stageCalls.at(-1) === false, 'stageBridge.syncLifecycle(false) must run on hot-resume');
  assert.ok(notifyCount > notifiesBeforeAttr, 'htmlObserver must call notify() when ignore-rm changes');

  // Toggle back via ag-prism-rm-change event + data-ag-cs-motion='off'
  env.html.setAttribute('data-ag-cs-motion', 'off');
  assert.equal(client.getState().pausedByReducedMotion, true);
  assert.equal(videoEl.paused, true);

  const notifiesBeforeEv = notifyCount;
  env.html.setAttribute('data-ag-cs-motion', 'standard');
  env.dispatchWinEvent('ag-prism-rm-change', { ignoreReducedMotion: true, reduced: false });
  assert.equal(client.getState().pausedByReducedMotion, false);
  assert.equal(videoEl.paused, false);
  assert.ok(notifyCount > notifiesBeforeEv, 'onPerfOrRmChange must call notify()');

  client.destroy();
  assert.equal(env.getInnerHtmlWrites(), 0);
});

test('1B (#391): dock-human-errors 11 locales + dock-bridges EM + wgc-runner missingDependency + steam-selection never fakes preview.gif success + we-scene-env explicit flags', async () => {
  const { formatDockHumanError } = await import('../src/daemon/dock-human-errors.mjs');
  const bridges = require(path.join(ROOT, 'vendor', 'prism-dock', 'dock-bridges.js'));

  // 1) All 11 locales for ffmpeg_not_found & we_not_found, plus clean vi/pt-BR fallback for existing codes
  for (const code of ['ffmpeg_not_found', 'we_not_found']) {
    for (const loc of ALL_11_LOCALES) {
      const h = formatDockHumanError(code, {}, loc);
      assert.equal(h.code, code);
      assert.equal(h.actionId, 'retry');
      assert.ok(h.what && h.why && h.action, `${loc}/${code} must have 3 parts`);
      assert.equal(h.message, `${h.what} ${h.why} ${h.action}`);
      if (NON_CJK_8_LOCALES.includes(loc)) {
        assert.equal(CJK_RE.test(h.message), false, `${loc}/${code} leaked CJK: ${h.message}`);
      }
    }
  }
  for (const loc of ['vi', 'pt-BR']) {
    for (const code of ['auth_invalid', 'open_archive_dir_failed', 'host_busy']) {
      const enH = formatDockHumanError(code, {}, 'en');
      const h = formatDockHumanError(code, {}, loc);
      assert.equal(h.code, code);
      assert.equal(h.actionId, enH.actionId);
      assert.ok(h.what && h.why && h.action, `${loc}/${code} must have 3 parts`);
      assert.equal(CJK_RE.test(h.message), false, `${loc}/${code} leaked CJK: ${h.message}`);
    }
  }
  // Client dock-bridges.js preserves ffmpeg_not_found & we_not_found code
  assert.equal(bridges.formatClientHumanError({ code: 'ffmpeg_not_found' }, 'en').code, 'ffmpeg_not_found');
  assert.equal(bridges.formatClientHumanError({ code: 'we_not_found' }, 'zh-CN').code, 'we_not_found');

  // 2) wallpaper-wgc-runner returns missingDependency
  const { createWgcRunner } = await import('../src/daemon/wallpaper-wgc-runner.mjs');
  const tmpWgc = makeTmp('prism-b2-wgc-');
  const dlcDir = path.join(tmpWgc, 'dlc');
  const bridgeDir = path.join(dlcDir, 'wallpaper-scene-engine', 'bin');
  fs.mkdirSync(bridgeDir, { recursive: true });
  const fakeBridgeExe = path.join(bridgeDir, 'obsidian-prism-wgc-bridge.exe');
  fs.writeFileSync(fakeBridgeExe, 'stub');
  const runner = createWgcRunner({
    dlcDir,
    existsSync: (p) => p === fakeBridgeExe || p === 'C:\\project.json',
    verifyBridgeExe: () => ({ ok: true, supportsControlToken: true }),
  });
  const missingWeRes = await runner.startLiveBridge({ workshopId: '123456', projectJsonPath: 'C:\\project.json', weExe: '', ffmpegExe: 'C:\\ffmpeg.exe' });
  assert.equal(missingWeRes.ok, false);
  assert.equal(missingWeRes.code, 'we_not_found');
  assert.equal(missingWeRes.missingDependency, 'we');

  const missingFfRes = await runner.startLiveBridge({ workshopId: '123456', projectJsonPath: 'C:\\project.json', weExe: 'C:\\wallpaper64.exe', ffmpegExe: '' });
  assert.equal(missingFfRes.ok, false);
  assert.equal(missingFfRes.code, 'ffmpeg_not_found');
  assert.equal(missingFfRes.missingDependency, 'ffmpeg');
  await runner.dispose();

  // 3) steam-selection & WallpaperService: missing WE / FFmpeg must NOT fake success with preview.gif or overwrite current wallpaper
  const { createWallpaperService } = await import('../vendor/wallpaper/wallpaper-service.mjs');
  const { installLocalEngineDlc } = await import('../src/daemon/dlc-manager-service.mjs');
  const tmp = makeTmp('prism-b2-steam-');
  const cfgPath = path.join(tmp, 'cfg', 'obsidian-prism-wallpaper.json');
  const dlcRoot = path.join(tmp, 'dlc');
  const steamRoot = path.join(tmp, 'steam', '431960');
  const sceneDir = path.join(steamRoot, '991122');
  fs.mkdirSync(sceneDir, { recursive: true });
  fs.writeFileSync(path.join(sceneDir, 'project.json'), JSON.stringify({ title: 'Scene 1', type: 'scene', file: 'scene.pkg', preview: 'preview.gif' }));
  fs.writeFileSync(path.join(sceneDir, 'preview.gif'), Buffer.from('GIF89a'));
  const existingWall = path.join(tmp, 'existing.png');
  fs.writeFileSync(existingWall, Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, 0x42)]));

  const ins = installLocalEngineDlc('wallpaper-scene-engine', { baseDir: tmp, dlcDir: dlcRoot, platform: 'win32', arch: 'x64' });
  assert.equal(ins.ok, true);

  let envOverride = { ok: true, supported: true, platform: 'win32', weFound: false, ffmpegFound: true, weExe: null, ffmpegExe: 'C:\\ffmpeg.exe', wgcAvailable: true, readyToRender: false };
  let startResultOverride = { ok: false, code: 'ffmpeg_not_found', missingDependency: 'ffmpeg', error: 'ffmpeg executable is missing' };
  const mockRunner = {
    isWgcBridgeReady: () => true,
    resolveExePath: () => path.join(dlcRoot, 'wallpaper-scene-engine', 'bin', 'obsidian-prism-wgc-bridge.exe'),
    getActiveBridge: () => null,
    getState: () => ({ starting: false, baking: false }),
    startLiveBridge: async () => startResultOverride,
    stopLiveBridge: async () => ({ ok: true }),
    dispose: async () => {},
  };

  const svc = createWallpaperService({
    configPath: cfgPath,
    dlcDir: dlcRoot,
    platform: 'win32',
    wgcRunner: mockRunner,
    detectEnvironmentImpl: async () => envOverride,
  });

  try {
    const saveExisting = await svc.handleRpc('save-config', { enabled: true, mediaPath: existingWall });
    assert.equal(saveExisting.ok, true);
    await svc.handleRpc('authorize-steam', { path: steamRoot });
    await svc.handleRpc('scan-steam');

    // Case 1: envInfo.weFound === false -> immediate we_not_found, does NOT overwrite existingWall with preview.gif
    const rWe = await svc.handleRpc('select-steam', { workshopId: '991122' });
    assert.equal(rWe.ok, false);
    assert.equal(rWe.code, 'we_not_found');
    assert.equal(rWe.missingDependency, 'we');
    assert.equal(rWe.weFound, false);
    assert.equal(rWe.readyToRender, false);
    assert.ok(svc.getConfigSync('dark').slots.dark.source.path.endsWith('existing.png'), 'existing wallpaper must NOT be overwritten');

    // Case 2: envInfo.ffmpegFound === false -> immediate ffmpeg_not_found
    envOverride = { ok: true, supported: true, platform: 'win32', weFound: true, ffmpegFound: false, weExe: 'C:\\we.exe', ffmpegExe: null, wgcAvailable: true, readyToRender: false };
    await svc.handleRpc('we-scene-env', { force: true });
    const rFf = await svc.handleRpc('select-steam', { workshopId: '991122' });
    assert.equal(rFf.ok, false);
    assert.equal(rFf.code, 'ffmpeg_not_found');
    assert.equal(rFf.missingDependency, 'ffmpeg');
    assert.equal(rFf.ffmpegFound, false);
    assert.ok(svc.getConfigSync('dark').slots.dark.source.path.endsWith('existing.png'));

    // Case 3: pre-check passes, startLiveBridge returns ffmpeg_not_found -> still refuses preview.gif fallback
    envOverride = { ok: true, supported: true, platform: 'win32', weFound: true, ffmpegFound: true, weExe: 'C:\\we.exe', ffmpegExe: 'C:\\ffmpeg.exe', wgcAvailable: true, readyToRender: true };
    await svc.handleRpc('we-scene-env', { force: true });
    const rRunner = await svc.handleRpc('select-steam', { workshopId: '991122' });
    assert.equal(rRunner.ok, false);
    assert.equal(rRunner.code, 'ffmpeg_not_found');
    assert.equal(rRunner.missingDependency, 'ffmpeg');
    assert.ok(svc.getConfigSync('dark').slots.dark.source.path.endsWith('existing.png'));

    // Case 4: we-scene-env always exposes explicit booleans/string even with partial envInfo
    envOverride = { ok: true, supported: false };
    const envRes = await svc.handleRpc('we-scene-env', { force: true });
    assert.equal(typeof envRes.weFound, 'boolean');
    assert.equal(typeof envRes.ffmpegFound, 'boolean');
    assert.equal(typeof envRes.readyToRender, 'boolean');
    assert.equal(typeof envRes.platform, 'string');
    assert.equal(envRes.weFound, false);
    assert.equal(envRes.ffmpegFound, false);
    assert.equal(envRes.readyToRender, false);

    // Case 5: cacheHit still succeeds offline even when weFound === false & ffmpegFound === false
    const { computePropertiesHash } = await import('../src/daemon/wallpaper-we-bridge.mjs');
    const cacheMp4 = path.join(dlcRoot, 'wallpaper-scene-engine', 'rendered-cache', `991122_${computePropertiesHash({})}.mp4`);
    fs.mkdirSync(path.dirname(cacheMp4), { recursive: true });
    const mp4Buf = Buffer.alloc(64, 0);
    mp4Buf.writeUInt32BE(24, 0);
    mp4Buf.write('ftypmp42', 4, 'ascii');
    fs.writeFileSync(cacheMp4, mp4Buf);
    envOverride = { ok: true, supported: true, platform: 'win32', weFound: false, ffmpegFound: false, weExe: null, ffmpegExe: null, wgcAvailable: false, readyToRender: false };
    await svc.handleRpc('we-scene-env', { force: true });
    const rCached = await svc.handleRpc('select-steam', { workshopId: '991122' });
    assert.equal(rCached.ok, true);
    assert.equal(rCached.bakedScene, true);
    assert.equal(rCached.cached, true);
  } finally {
    await svc.dispose();
    fs.rmSync(tmpWgc, { recursive: true, force: true });
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('1C (#321): Light-mode wallpaper runtime sets data-ag-wp-live="light" in L0 & L1, updates procEngine theme, and never pauses wallpaper', () => {
  // 1) L0 wallpaper-client.js reflects data-ag-cs-theme / data-theme / theme-light classes on data-ag-wp-live
  const clientMod = require(path.join(WP_DIR, 'wallpaper-client.js'));
  const { doc: d0 } = createSettingsMiniDom();
  const w0 = { document: d0, location: { href: 'http://127.0.0.1/' } };
  const c0 = clientMod.createWallpaperClient({ window: w0, document: d0 });
  d0.documentElement.setAttribute('data-ag-cs-theme', 'light');
  c0.applyConfig({
    enabled: true,
    slots: { dark: { source: { kind: 'local', path: 'x.jpg' }, mediaType: 'image' } },
    slotMediaUrls: { dark: 'http://127.0.0.1:9/x.jpg' },
    slotMediaTypes: { dark: 'image' },
  });
  assert.equal(d0.documentElement.getAttribute('data-ag-wp-live'), 'light');
  d0.documentElement.removeAttribute('data-ag-cs-theme');
  d0.body.classList.add('theme-light');
  c0.previewVisualVars({});
  assert.equal(d0.documentElement.getAttribute('data-ag-wp-live'), 'light');
  d0.body.classList.remove('theme-light');
  c0.previewVisualVars({});
  assert.equal(d0.documentElement.getAttribute('data-ag-wp-live'), 'dark');
  c0.destroy();

  // 2) L1 runtime: htmlObserver & ag-prism-theme-switch update data-ag-wp-live, procEngine.configure({ theme }), and call notify()
  const env = loadFullWallpaperSandbox();
  const procConfigs = [];
  env.sandbox.__agPrismWallpaperProcedural = {
    resolveThemeProfile: (th) => ({ key: th === 'light' ? 'crystal-light' : 'obsidian-dark', isLight: th === 'light', isWarm: false, scrimRgb: [10, 12, 16], sidebarRgb: [12, 14, 20], fgRgb: [240, 240, 245], accentRgb: [91, 137, 214] }),
    createProceduralEngine: () => ({
      attach() {},
      configure: (cfg) => { procConfigs.push(cfg); },
      isRunning: () => true,
      setPointer() {},
      triggerRipple() {},
      destroy() {},
    }),
  };
  const client = env.sandbox.__agPrismWallpaperFactory({ window: env.sandbox, document: env.doc });
  let notifies = 0;
  client.subscribe(() => { notifies += 1; });
  client.applyConfig({ enabled: true, schemaVersion: 2, slots: { dark: { source: { kind: 'builtin', builtinId: 'obsidian-caustics' } } } });
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'dark');
  assert.equal(procConfigs.at(-1)?.theme, 'dark');

  const nBeforeAttr = notifies;
  env.html.setAttribute('data-ag-cs-theme', 'light');
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'light');
  assert.equal(procConfigs.at(-1)?.theme, 'light');
  assert.ok(notifies > nBeforeAttr, 'htmlObserver must call notify() on theme attr change');

  const nBeforeSw = notifies;
  env.html.setAttribute('data-ag-cs-theme', 'dark');
  env.dispatchWinEvent('ag-prism-theme-switch', { mode: 'dark', effectiveTheme: 'dark' });
  assert.equal(env.html.getAttribute('data-ag-wp-live'), 'dark');
  assert.ok(notifies > nBeforeSw, 'onThemeSwitch must call notify()');
  client.destroy();
});
