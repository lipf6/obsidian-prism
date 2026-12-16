// Wave L Track C: Pure A-class lossless 300Hz perf, Worker live-scene decoding/Mica, interaction yield & dock-shell domBus tests
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const opticsCss = require(path.join(ROOT, 'vendor', 'wallpaper', 'optics-css.js'));
const opticsSurfaces = require(path.join(ROOT, 'vendor', 'wallpaper', 'optics-css-surfaces.js'));
const opticsStages = require(path.join(ROOT, 'vendor', 'wallpaper', 'optics-css-stages.js'));
const liveSceneMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'live-scene-stage.js'));
const livingStageMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'living-stage.js'));
const domBusMod = require(path.join(ROOT, 'src', 'runtime', 'dom-bus.js'));
const enhancerMod = require(path.join(ROOT, 'host-workbench-enhancer.js'));
const rimMod = require(path.join(ROOT, 'prism-rim-canvas.js'));

function buildFramePacket({ type = 0x01, flags = 1, width = 1920, height = 1080, tsMs = 33, payload = [0, 0, 0, 1, 0x65] } = {}) {
  const pay = Uint8Array.from(payload);
  const buf = new ArrayBuffer(10 + pay.byteLength);
  const dv = new DataView(buf);
  dv.setUint8(0, type);
  dv.setUint8(1, flags);
  dv.setUint16(2, width, true);
  dv.setUint16(4, height, true);
  dv.setUint32(6, tsMs, true);
  new Uint8Array(buf, 10).set(pay);
  return buf;
}

function createFakeClock(start = 1000) {
  let now = start;
  let seq = 1;
  const timers = new Map();
  const rafs = new Map();
  const setTimer = (fn, ms = 0) => {
    const id = seq++;
    timers.set(id, { fn, delay: Math.max(0, Number(ms) || 0), at: now + Math.max(0, Number(ms) || 0) });
    return id;
  };
  const clearTimer = (id) => { timers.delete(id); };
  const requestAnimationFrame = (fn) => { const id = seq++; rafs.set(id, fn); return id; };
  const cancelAnimationFrame = (id) => { rafs.delete(id); };
  const advance = (deltaMs, tickMs = 0) => {
    const target = now + deltaMs;
    while (now < target) {
      let bestId = null, bestAt = Infinity;
      for (const [id, ent] of timers.entries()) {
        if (ent.at <= target && ent.at < bestAt) { bestAt = ent.at; bestId = id; }
      }
      const nextRaf = tickMs > 0 && rafs.size > 0 ? Math.min(target, now + tickMs) : Infinity;
      if (bestId !== null && bestAt <= nextRaf) {
        const ent = timers.get(bestId);
        timers.delete(bestId);
        now = ent.at;
        ent.fn();
      } else if (nextRaf < Infinity) {
        now = nextRaf;
        const list = [...rafs.entries()];
        rafs.clear();
        for (const [, fn] of list) fn(now);
      } else {
        now = target;
      }
    }
    if (tickMs === 0) {
      for (const [id, ent] of [...timers.entries()]) {
        if (ent.at <= target) { timers.delete(id); ent.fn(); }
      }
    }
  };
  return { getNow: () => now, setNow: (v) => { now = v; }, setTimer, clearTimer, requestAnimationFrame, cancelAnimationFrame, advance, timers, rafs };
}

function createStyleStore() {
  const map = new Map();
  return {
    setProperty(k, v) { const key = String(k); map.set(key, String(v)); this[key] = String(v); },
    getPropertyValue(k) { return map.get(String(k)) || ''; },
    removeProperty(k) { const key = String(k); map.delete(key); delete this[key]; },
  };
}

function createCanvasDom() {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const ctxCalls = [];
  const drawCalls = [];
  const enhance = (el) => {
    if (!el || el.__enh) return el;
    el.__enh = true;
    el.style = createStyleStore();
    if (typeof el.insertBefore !== 'function') {
      el.insertBefore = (c, ref) => {
        if (typeof el.appendChild === 'function') el.appendChild(c);
        return c;
      };
    }
    return el;
  };
  if (typeof doc.createTextNode !== 'function') {
    doc.createTextNode = (txt) => ({ nodeType: 3, textContent: String(txt ?? ''), data: String(txt ?? ''), parentNode: null });
  }
  if (typeof doc.addEventListener !== 'function') doc.addEventListener = () => {};
  if (typeof doc.removeEventListener !== 'function') doc.removeEventListener = () => {};
  enhance(doc.documentElement);
  enhance(doc.head);
  enhance(doc.body);
  doc.createElement = (tag) => {
    const el = enhance(origCreate(tag));
    if (String(tag).toLowerCase() === 'canvas') {
      el.width = 0;
      el.height = 0;
      el.getContext = (kind, opts) => {
        ctxCalls.push({ el, kind, opts });
        if (kind !== '2d') return null;
        return {
          imageSmoothingEnabled: true,
          clearRect() {},
          fillRect() {},
          drawImage(src, x, y, w, h) { drawCalls.push({ el, src, x, y, w, h }); },
          getImageData(_x, _y, w, h) {
            const cw = w || el.width || 30;
            const ch = h || el.height || 17;
            const data = new Uint8ClampedArray(cw * ch * 4);
            for (let i = 0; i < data.length; i += 4) {
              data[i] = 80; data[i + 1] = 160; data[i + 2] = 240; data[i + 3] = 255;
            }
            return { width: cw, height: ch, data };
          },
        };
      };
    }
    return el;
  };
  return { doc, ctxCalls, drawCalls };
}

function mountFiveMicaShells(doc) {
  const topEl = doc.createElement('div'); topEl.setAttribute('data-testid', 'title-menu-bar');
  const sideWrap = doc.createElement('div'); sideWrap.setAttribute('data-testid', 'sidebar-split');
  const sideChild = doc.createElement('div'); sideWrap.appendChild(sideChild);
  const auxWrap = doc.createElement('div'); auxWrap.setAttribute('data-testid', 'aux-pane-split');
  const auxChild = doc.createElement('div'); auxWrap.appendChild(auxChild);
  const inputEl = doc.createElement('div'); inputEl.className = 'surface-composer-card';
  const readEl = doc.createElement('div'); readEl.setAttribute('data-ag-cs-conv-seat', '1');
  for (const n of [topEl, sideWrap, auxWrap, inputEl, readEl]) doc.body.appendChild(n);
  return { topEl, sideWrap, sideChild, auxWrap, auxChild, inputEl, readEl };
}

test('Top 1.1 & Top 4: CSS live-scene zero-default-blur, Mica 5-shell backdrop-filter:none without :is(::before), floating glass preserved', () => {
  const { WALLPAPER_CSS } = opticsCss;
  const { SURFACE_CSS_RULES } = opticsSurfaces;
  const { STAGE_CSS_RULES } = opticsStages;

  // 1) live-scene canvas defaults to filter:none (no obsolete light washi filter)
  assert.ok(WALLPAPER_CSS.includes('#ag-prism-wallpaper-root canvas.ag-prism-wp-live-scene{filter:none;}'));
  const liveNoBlur = SURFACE_CSS_RULES.find((r) => r.includes('canvas.ag-prism-wp-live-scene') && r.includes('filter:none !important;'));
  const liveOptBlur = SURFACE_CSS_RULES.find((r) => r.includes('[data-ag-wp-video-blur="1"]') && r.includes('canvas.ag-prism-wp-live-scene'));
  assert.ok(liveNoBlur && liveOptBlur);

  // 2) Top 4: No ::before inside :is(...) for Mica or Eco rules (7 dark/common Mica rules after Wave P bright-veil removal)
  const micaRules = STAGE_CSS_RULES.filter((r) => r.includes('[data-ag-wp-mica="1"]'));
  assert.ok(micaRules.length >= 7);
  for (const r of micaRules) {
    assert.equal(/:is\([^)]*::before/.test(r), false, `Mica rule must not embed ::before inside :is(): ${r}`);
  }
  const convMicaRule = micaRules.find((r) => r.includes('[data-ag-cs-conv-seat="1"]::before{backdrop-filter:none !important;'));
  assert.ok(convMicaRule, 'Standalone top-level Mica rule for [data-ag-cs-conv-seat="1"]::before must disable backdrop-filter');
  for (const r of micaRules) {
    assert.ok(r.includes('backdrop-filter:none !important;'), `Every Mica persistent shell rule must explicitly include backdrop-filter:none: ${r}`);
  }
  const ecoBlurRules = STAGE_CSS_RULES.filter((r) => r.includes('data-ag-cs-perf-mode="performance"') && r.includes('backdrop-filter:none !important;'));
  assert.ok(ecoBlurRules.length >= 2);
  for (const r of ecoBlurRules) {
    assert.equal(/:is\([^)]*::before/.test(r), false, `Eco blur rule must not embed ::before inside :is(): ${r}`);
  }

  // 3) Core floating surfaces keep default frosted glass
  assert.ok(SURFACE_CSS_RULES.some((r) => r.includes('[data-ag-cs-overview-shell="1"]::before') && r.includes('backdrop-filter:blur(22px)')));
  assert.ok(SURFACE_CSS_RULES.some((r) => r.includes('[role="dialog"]') && r.includes('backdrop-filter:blur(')));
  assert.ok(SURFACE_CSS_RULES.some((r) => r.includes('[role="menu"]') && r.includes('backdrop-filter:blur(')));
  assert.ok(SURFACE_CSS_RULES.some((r) => r.includes('[data-testid="side-question-panel"]') && r.includes('backdrop-filter:blur(')));
  assert.ok(STAGE_CSS_RULES.some((r) => r.includes('#ag-prism-wp-plaque{') && r.includes('backdrop-filter:blur(')));

  // 4) runtime-dom.js live-scene blurPx <= 0.2 -> filter:none & no data-ag-wp-video-blur; blurPx > 0.2 -> blur + attr
  const { doc } = createCanvasDom();
  const wpClientMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'wallpaper-client.js'));
  class FakeWS { constructor() { this.readyState = 1; } send() {} close() {} }
  class FakeVD { constructor() { this.state = 'configured'; } configure() {} decode() {} close() {} }
  class FakeChunk { constructor(i) { Object.assign(this, i); } }
  const fakeWin = {
    document: doc, innerWidth: 1280, innerHeight: 720, setTimeout, clearTimeout, Date,
    WebSocket: FakeWS, VideoDecoder: FakeVD, EncodedVideoChunk: FakeChunk,
    addEventListener() {}, removeEventListener() {},
  };
  const client = wpClientMod.createWallpaperClient({ window: fakeWin, document: doc });
  try {
    client.attachRuntimeModules();
    client.applyConfig({
      schemaVersion: 2, enabled: true, mediaType: 'live-scene',
      liveScene: { port: 51111, token: 'tok', width: 1280, height: 720, workshopId: '101' },
      slotMediaMeta: { dark: { mediaType: 'live-scene', liveScene: { port: 51111, token: 'tok', width: 1280, height: 720, workshopId: '101' } } },
      slots: { dark: { mediaType: 'live-scene', blurPx: 0, source: { kind: 'steam', steamId: '101' } } },
    });
    const rootEl = doc.getElementById('ag-prism-wallpaper-root');
    assert.equal(rootEl.style.getPropertyValue('--ag-prism-wp-filter'), 'none');
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-video-blur'), null);

    client.previewVisualVars({ blurPx: 0.2 });
    assert.equal(rootEl.style.getPropertyValue('--ag-prism-wp-filter'), 'none');
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-video-blur'), null);

    client.previewVisualVars({ blurPx: 6 });
    assert.equal(rootEl.style.getPropertyValue('--ag-prism-wp-filter'), 'blur(6px)');
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-video-blur'), '1');
  } finally {
    client.destroy();
  }
});

test('Top 1.2: live-scene-stage inline Blob Worker, 360ms Worker Mica (0 main-thread readback), CSP fallback & runtime fallback', async () => {
  // Verify worker script syntax & hygiene
  const wSrc = liveSceneMod.LIVE_SCENE_WORKER_SRC;
  assert.equal(typeof wSrc, 'string');
  assert.equal(/\beval\s*\(|new\s+Function\b/.test(wSrc), false);
  assert.doesNotThrow(() => new vm.Script(wSrc));

  // 1) Full Worker mode: executes LIVE_SCENE_WORKER_SRC inside a VM worker with OffscreenCanvas + bitmaprenderer + Mica
  const clock = createFakeClock(2000);
  const { doc, drawCalls: mainDrawCalls } = createCanvasDom();
  doc.hasFocus = () => true;
  doc.hidden = false;
  const shells = mountFiveMicaShells(doc);
  const stageEl = doc.createElement('div');
  doc.body.appendChild(stageEl);

  const workerWsList = [];
  const transferBitmaps = [];
  const closedFrames = [];
  const transferredBufs = [];
  const createdUrls = [];
  const revokedUrls = [];
  let transferCalls = 0;

  class MockOffscreen {
    constructor(w = 0, h = 0) { this.width = w; this.height = h; }
    getContext(kind, opts) {
      if (kind === 'bitmaprenderer') {
        return { transferFromImageBitmap(bmp) { transferBitmaps.push(bmp); } };
      }
      if (kind === '2d') {
        this._ctxOpts = opts;
        return {
          imageSmoothingEnabled: true,
          clearRect() {},
          drawImage() {},
          getImageData(_x, _y, w, h) {
            const data = new Uint8ClampedArray((w || 30) * (h || 17) * 4);
            for (let i = 0; i < data.length; i += 4) { data[i] = 110; data[i + 1] = 150; data[i + 2] = 230; data[i + 3] = 255; }
            return { width: w || 30, height: h || 17, data };
          },
        };
      }
      return null;
    }
  }

  let activeWorkerHost = null;
  class SimulatedWorker {
    constructor(url) {
      this.url = url;
      this.terminated = false;
      this.onmessage = null;
      this.onerror = null;
      const workerSelf = {
        onmessage: null,
        postMessage: (data, transfer) => {
          if (transfer?.length) transferredBufs.push(...transfer);
          this.onmessage?.({ data });
        },
        close: () => { this.terminated = true; },
      };
      class WorkerWS {
        constructor(wsUrl) { this.url = wsUrl; this.readyState = 0; this.sent = []; workerWsList.push(this); }
        send(m) { this.sent.push(JSON.parse(m)); }
        close(code, reason) { this.readyState = 3; this.closed = { code, reason }; }
        open() { this.readyState = 1; this.onopen?.({}); }
        msg(d) { this.onmessage?.({ data: d }); }
      }
      class WorkerVD {
        constructor({ output }) { this.output = output; this.state = 'unconfigured'; }
        configure() { this.state = 'configured'; }
        decode() {
          const fr = { displayWidth: 1920, displayHeight: 1080, close() { closedFrames.push(fr); } };
          this.output(fr);
        }
        close() { this.state = 'closed'; }
      }
      class WorkerChunk { constructor(i) { Object.assign(this, i); } }
      const sb = {
        self: workerSelf,
        performance: { now: clock.getNow },
        Date: { now: clock.getNow },
        setTimeout: clock.setTimer,
        clearTimeout: clock.clearTimer,
        OffscreenCanvas: MockOffscreen,
        WebSocket: WorkerWS,
        VideoDecoder: WorkerVD,
        EncodedVideoChunk: WorkerChunk,
        createImageBitmap: (fr) => Promise.resolve({ width: fr.displayWidth, height: fr.displayHeight, close() {} }),
        ArrayBuffer, Uint8Array, Uint8ClampedArray, DataView, Math, Number, String, JSON, encodeURIComponent,
      };
      vm.runInNewContext(wSrc, sb);
      this._self = workerSelf;
      activeWorkerHost = this;
    }
    postMessage(data) { this._self.onmessage?.({ data }); }
    terminate() { this.terminated = true; }
  }

  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.transferControlToOffscreen = () => {
        transferCalls += 1;
        return new MockOffscreen(el.width, el.height);
      };
    }
    return el;
  };

  let micaCalls = 0;
  let firstFrameCount = 0;
  let liveCtlRef = null;
  const livingCtl = livingStageMod.createLivingStageController({
    win: { document: doc }, doc, markNoTrOwned: (e) => e,
    isDestroyed: () => false, isEnabled: () => true, isBrowserHoleActive: () => false,
    shouldPauseDynamic: () => false, getActiveSlot: () => ({ vibe: 'ambient', advanced: {} }),
    getThemeProfile: () => ({ isLight: false, accentRgb: [91, 137, 214] }),
    getLayoutMetrics: () => ({ scene: 'conv' }),
    getMediaEl: () => liveCtlRef?.canvas || null,
    getMediaTag: () => 'LIVE_SCENE', getRenderMode: () => 'live-wgc',
    getIsLivePaused: () => false,
    isLiveSceneWorkerMica: () => Boolean(liveCtlRef?.isWorkerMode?.()),
    getRootEl: () => null, getAmbientEl: () => null,
    isPeekOrSplitActive: () => false, readAgentSignals: () => ({ phase: 'idle' }),
    onReapplyVars: () => {}, onCuratorSync: () => {},
  });

  const fakeWin = {
    document: doc, setTimeout: clock.setTimer, clearTimeout: clock.clearTimer, Date: { now: clock.getNow },
    Blob: class { constructor(parts) { this.parts = parts; } },
    URL: {
      createObjectURL() { const u = `blob:live-${createdUrls.length + 1}`; createdUrls.push(u); return u; },
      revokeObjectURL(u) { revokedUrls.push(u); },
    },
    OffscreenCanvas: MockOffscreen,
  };

  liveCtlRef = liveSceneMod.createLiveSceneController({
    window: fakeWin, document: doc, stageEl,
    previewUrl: 'http://127.0.0.1:18123/c1.jpg',
    liveScene: { port: 54001, token: 'wk-tok', width: 1920, height: 1080, workshopId: '501' },
    WorkerImpl: SimulatedWorker,
    onFirstFrame: () => { firstFrameCount += 1; livingCtl.syncMicaLoop(); },
    onMicaPixels: (rgba, w, h) => { micaCalls += 1; livingCtl.applyExternalMicaPixels(rgba, w, h); },
  });

  assert.equal(liveCtlRef.isWorkerMode(), true);
  assert.equal(transferCalls, 1);
  assert.equal(workerWsList.length, 1);

  workerWsList[0].open();
  workerWsList[0].msg(buildFramePacket({ flags: 1, tsMs: 33 }));
  await new Promise((r) => setImmediate(r));
  assert.equal(transferBitmaps.length, 1, 'Worker must render via OffscreenCanvas bitmaprenderer');
  assert.equal(closedFrames.length, 1, 'Worker must strictly close VideoFrame');
  assert.equal(firstFrameCount, 1);
  assert.equal(micaCalls, 1, 'First frame must emit 30x17 RGBA Mica from Worker');
  assert.equal(transferredBufs.length, 1, 'Worker Mica buffer must use Transferable zero-copy');
  assert.equal(livingCtl.getStatus().micaMode, 'worker');
  assert.equal(mainDrawCalls.length, 0, 'Worker Mica must trigger 0 main-thread drawImage readbacks');
  assert.ok(shells.topEl.style.getPropertyValue('--ag-wp-mica-top').includes('linear-gradient'));
  assert.ok(shells.readEl.style.getPropertyValue('--ag-wp-mica-read').includes('radial-gradient'));

  // Next frame at +100ms & +1200ms (<1800ms) -> no extra Mica; at +1900ms (>=1800ms) -> emits 2nd Mica
  clock.setNow(2100);
  workerWsList[0].msg(buildFramePacket({ flags: 0, tsMs: 133 }));
  await new Promise((r) => setImmediate(r));
  assert.equal(micaCalls, 1, 'Worker Mica must throttle inside 1800ms window');

  clock.setNow(3200);
  workerWsList[0].msg(buildFramePacket({ flags: 0, tsMs: 233 }));
  await new Promise((r) => setImmediate(r));
  assert.equal(micaCalls, 1, 'Worker Mica must remain throttled at 1200ms (<1800ms)');

  clock.setNow(3900);
  workerWsList[0].msg(buildFramePacket({ flags: 0, tsMs: 433 }));
  await new Promise((r) => setImmediate(r));
  assert.equal(micaCalls, 2, 'Worker Mica must sample again once >= 1800ms elapsed');

  // While throttled (30fps interaction/streaming yield), Worker skips extra Mica readbacks
  liveCtlRef.setThrottle(true);
  clock.setNow(5800);
  workerWsList[0].msg(buildFramePacket({ flags: 0, tsMs: 933 }));
  await new Promise((r) => setImmediate(r));
  assert.equal(micaCalls, 2, 'Worker Mica must pause readback while throttled');
  liveCtlRef.setThrottle(false);
  clock.setNow(6000);
  workerWsList[0].msg(buildFramePacket({ flags: 0, tsMs: 1033 }));
  await new Promise((r) => setImmediate(r));
  assert.equal(micaCalls, 3, 'Worker Mica must resume once throttle clears');

  liveCtlRef.destroy();
  livingCtl.teardownAll(true);
  assert.equal(activeWorkerHost.terminated, true);
  assert.equal(revokedUrls.length, 1, 'destroy() must revoke Blob URL');

  // 2) CSP SecurityError: Worker throws BEFORE transferControlToOffscreen -> 0 transfer calls, same canvas fallback
  let cspTransferCalls = 0;
  let cspRevoked = 0;
  const mainWsList = [];
  class MainWS { constructor(u) { this.url = u; this.readyState = 1; this.sent = []; mainWsList.push(this); } send(m) { this.sent.push(JSON.parse(m)); } close() {} }
  class MainVD { constructor() { this.state = 'configured'; } configure() {} decode() {} close() {} }
  class MainChunk { constructor(i) { Object.assign(this, i); } }
  const stage2 = doc.createElement('div');
  doc.body.appendChild(stage2);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.transferControlToOffscreen = () => { cspTransferCalls += 1; return new MockOffscreen(); };
    }
    return el;
  };
  const cspCtl = liveSceneMod.createLiveSceneController({
    window: {
      ...fakeWin,
      URL: { createObjectURL: () => 'blob:csp', revokeObjectURL: () => { cspRevoked += 1; } },
      WebSocket: MainWS, VideoDecoder: MainVD, EncodedVideoChunk: MainChunk,
    },
    document: doc, stageEl: stage2,
    liveScene: { port: 54002, token: 'csp-tok', workshopId: '502' },
    WorkerImpl: class { constructor() { throw new Error('SecurityError: CSP blocked blob worker'); } },
  });
  assert.equal(cspCtl.isWorkerMode(), false, 'CSP throw must cleanly fall back to main thread');
  assert.equal(cspTransferCalls, 0, 'transferControlToOffscreen must NOT be called if Worker ctor throws');
  assert.equal(cspRevoked, 1, 'CSP throw must still revoke created Blob URL');
  assert.equal(mainWsList.length, 1);
  cspCtl.destroy();

  // 3) Runtime Worker fallback -> swaps canvas & invokes onCanvasSwap
  let swappedPair = null;
  let fbWorker = null;
  const stage3 = doc.createElement('div');
  doc.body.appendChild(stage3);
  const rtCtl = liveSceneMod.createLiveSceneController({
    window: { ...fakeWin, WebSocket: MainWS, VideoDecoder: MainVD, EncodedVideoChunk: MainChunk },
    document: doc, stageEl: stage3,
    liveScene: { port: 54003, token: 'fb-tok', workshopId: '503' },
    WorkerImpl: class {
      constructor() { fbWorker = this; this.terminated = false; }
      postMessage() {}
      terminate() { this.terminated = true; }
    },
    onCanvasSwap: (nx, pv) => { swappedPair = { nx, pv }; },
  });
  const oldCv = rtCtl.canvas;
  assert.equal(rtCtl.isWorkerMode(), true);
  fbWorker.onmessage({ data: { type: 'fallback', reason: 'worker-webcodecs-unavailable' } });
  assert.equal(rtCtl.isWorkerMode(), false);
  assert.equal(fbWorker.terminated, true);
  assert.ok(swappedPair && swappedPair.pv === oldCv && swappedPair.nx === rtCtl.canvas && swappedPair.nx !== oldCv);
  rtCtl.destroy();
});

test('Top 1.2 & 1.3: Hot-switch keeps WS/Decoder/canvas alive, interaction & streaming yield 12fps->200ms->30fps via Daemon RPC, static vibe blocks mouse', () => {
  const clock = createFakeClock(5000);
  const { doc } = createCanvasDom();
  doc.hasFocus = () => true;
  doc.hidden = false;
  const docLs = new Map();
  doc.addEventListener = (t, fn) => { if (!docLs.has(t)) docLs.set(t, new Set()); docLs.get(t).add(fn); };
  doc.removeEventListener = (t, fn) => { docLs.get(t)?.delete(fn); };
  const fireDoc = (t, ev = {}) => { for (const fn of [...(docLs.get(t) || [])]) fn(ev); };

  let streaming = false;
  const wsList = [];
  const decList = [];
  const rpcCalls = [];
  class FakeWS {
    constructor(u) { this.url = u; this.readyState = 1; this.sent = []; this.closed = null; wsList.push(this); }
    send(m) { this.sent.push(JSON.parse(m)); }
    close(code, reason) { this.readyState = 3; this.closed = { code, reason }; }
    emitOpen() { this.readyState = 1; this.onopen?.({}); }
    emitMsg(d) { this.onmessage?.({ data: d }); }
  }
  class FakeVD {
    constructor({ output }) { this.output = output; this.state = 'unconfigured'; this.closed = false; decList.push(this); }
    configure() { this.state = 'configured'; }
    reset() { this.state = 'unconfigured'; }
    decode() { this.output({ displayWidth: 1280, displayHeight: 720, close() {} }); }
    close() { this.state = 'closed'; this.closed = true; }
  }
  class FakeChunk { constructor(i) { Object.assign(this, i); } }

  const fakeWin = {
    document: doc, innerWidth: 1000, innerHeight: 500,
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer, Date: { now: clock.getNow },
    __agDomBus: { isStreaming: () => streaming },
    WebSocket: FakeWS, VideoDecoder: FakeVD, EncodedVideoChunk: FakeChunk,
    addEventListener() {}, removeEventListener() {},
    __agPrismWallpaperCall: (raw) => {
      rpcCalls.push(JSON.parse(raw));
      return Promise.resolve(JSON.stringify({ ok: true }));
    },
  };

  const wpClientMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'wallpaper-client.js'));
  const client = wpClientMod.createWallpaperClient({ window: fakeWin, document: doc });
  try {
    client.attachRuntimeModules();
    client.applyConfig({
      schemaVersion: 2, enabled: true, mediaType: 'live-scene',
      liveScene: { port: 55001, token: 'hot-tok', switchSeq: 1, width: 1280, height: 720, workshopId: '1001' },
      slotMediaMeta: { dark: { mediaType: 'live-scene', previewUrl: 'http://127.0.0.1:18000/a.jpg', liveScene: { port: 55001, token: 'hot-tok', switchSeq: 1, workshopId: '1001' } } },
      slots: { dark: { mediaType: 'live-scene', vibe: 'ambient', source: { kind: 'steam', steamId: '1001' } } },
    });
    assert.equal(wsList.length, 1);
    assert.equal(decList.length, 1);
    const cv1 = doc.querySelector('canvas.ag-prism-wp-live-scene');
    wsList[0].emitOpen();
    wsList[0].emitMsg(buildFramePacket({ flags: 1, tsMs: 33 }));
    clock.advance(270);

    // Hot-switch to workshopId 1002 / switchSeq 2 on SAME port & token -> 0 WS close, 0 new WS, 0 new Decoder, SAME canvas
    client.applyConfig({
      schemaVersion: 2, enabled: true, mediaType: 'live-scene',
      liveScene: { port: 55001, token: 'hot-tok', switchSeq: 2, width: 1280, height: 720, workshopId: '1002' },
      slotMediaMeta: { dark: { mediaType: 'live-scene', previewUrl: 'http://127.0.0.1:18000/b.jpg', liveScene: { port: 55001, token: 'hot-tok', switchSeq: 2, workshopId: '1002' } } },
      slots: { dark: { mediaType: 'live-scene', vibe: 'ambient', source: { kind: 'steam', steamId: '1002' } } },
    });
    assert.equal(wsList.length, 1, 'Hot-switch must NOT open a second WebSocket');
    assert.equal(wsList[0].closed, null, 'Hot-switch must NOT close existing WebSocket');
    assert.equal(decList.length, 1, 'Hot-switch must NOT recreate VideoDecoder');
    assert.equal(decList[0].closed, false);
    assert.equal(doc.querySelector('canvas.ag-prism-wp-live-scene'), cv1, 'Hot-switch must reuse canvas');
    const coverB = doc.querySelector('img.ag-prism-wp-live-cover');
    assert.ok(coverB && coverB.src.includes('b.jpg') && coverB.style.opacity === '1');

    // Bridge announces switching -> old frames stay behind cover; then streaming + keyframe -> fades out cover
    wsList[0].emitMsg(JSON.stringify({ type: 'scene_state', workshopId: '1002', switchSeq: 2, status: 'switching' }));
    wsList[0].emitMsg(buildFramePacket({ flags: 1, tsMs: 66 }));
    assert.equal(coverB.style.opacity, '1', 'Cover must stay visible while status === switching');
    wsList[0].emitMsg(JSON.stringify({ type: 'scene_state', workshopId: '1002', switchSeq: 2, status: 'streaming' }));
    wsList[0].emitMsg(buildFramePacket({ flags: 1, tsMs: 99 }));
    assert.equal(coverB.style.opacity, '0', 'New scene frame after streaming must fade out cover');
    clock.advance(270);
    assert.equal(doc.querySelector('img.ag-prism-wp-live-cover'), null);

    // Interaction yield: scroll -> throttle 12fps via Daemon RPC (0 WS) -> 200ms later -> 30fps
    wsList[0].sent.length = 0;
    rpcCalls.length = 0;
    fireDoc('scroll');
    assert.deepEqual(wsList[0].sent, [], '/stream WS must NOT receive throttle control messages');
    const rtVid = rpcCalls[0]?.payload?.viewerId;
    assert.ok(typeof rtVid === 'string' && rtVid.length > 0, 'we-scene-throttle must include non-empty viewerId');
    assert.deepEqual(rpcCalls.map((r) => ({ action: r.action, payload: r.payload })), [
      { action: 'we-scene-throttle', payload: { viewerId: rtVid, fps: 12, throttled: true, workshopId: '1002', switchSeq: 2 } },
    ]);
    clock.advance(199);
    assert.equal(rpcCalls.length, 1);
    clock.advance(1);
    assert.deepEqual(rpcCalls.map((r) => ({ action: r.action, payload: r.payload })), [
      { action: 'we-scene-throttle', payload: { viewerId: rtVid, fps: 12, throttled: true, workshopId: '1002', switchSeq: 2 } },
      { action: 'we-scene-throttle', payload: { viewerId: rtVid, fps: 30, throttled: false, workshopId: '1002', switchSeq: 2 } },
    ]);

    // Streaming yield: stays at 12fps until streaming ends
    wsList[0].sent.length = 0;
    rpcCalls.length = 0;
    streaming = true;
    fireDoc('keydown');
    assert.deepEqual(rpcCalls.map((r) => ({ action: r.action, payload: r.payload })), [
      { action: 'we-scene-throttle', payload: { viewerId: rtVid, fps: 12, throttled: true, workshopId: '1002', switchSeq: 2 } },
    ]);
    clock.advance(250);
    assert.equal(rpcCalls.length, 1, 'Must remain throttled at 12fps while streaming');
    streaming = false;
    client.syncVideoPlayback();
    assert.deepEqual(rpcCalls.map((r) => ({ action: r.action, payload: r.payload })), [
      { action: 'we-scene-throttle', payload: { viewerId: rtVid, fps: 12, throttled: true, workshopId: '1002', switchSeq: 2 } },
      { action: 'we-scene-throttle', payload: { viewerId: rtVid, fps: 30, throttled: false, workshopId: '1002', switchSeq: 2 } },
    ]);
    assert.deepEqual(wsList[0].sent, [], '/stream WS must stay free of control commands');

    // vibe === 'static': unbinds pointermove and never sends mouse packets
    wsList[0].sent.length = 0;
    client.previewVisualVars({ vibe: 'static' });
    assert.equal((docLs.get('pointermove')?.size || 0), 0, 'vibe=static must unbind pointermove listener');
    fireDoc('pointermove', { clientX: 400, clientY: 200 });
    assert.equal(wsList[0].sent.filter((m) => m.type === 'mouse').length, 0);
  } finally {
    client.destroy();
  }
});

test('Top 2: living-stage Mica 1800ms interval, 5-shell node cache, willReadFrequently, stream & keydown pause', () => {
  const { doc, ctxCalls } = createCanvasDom();
  doc.hasFocus = () => true;
  doc.hidden = false;
  const shells = mountFiveMicaShells(doc);

  let qsaCount = 0;
  const origQsa = doc.querySelectorAll.bind(doc);
  doc.querySelectorAll = (sel) => { qsaCount += 1; return origQsa(sel); };

  const docLs = new Map();
  doc.addEventListener = (t, fn) => { if (!docLs.has(t)) docLs.set(t, new Set()); docLs.get(t).add(fn); };
  doc.removeEventListener = (t, fn) => { docLs.get(t)?.delete(fn); };

  let streaming = false;
  const vid = doc.createElement('video');
  vid.readyState = 4;
  vid.paused = false;

  const ctl = livingStageMod.createLivingStageController({
    win: { document: doc, __agDomBus: { isStreaming: () => streaming } },
    doc, markNoTrOwned: (e) => e,
    isDestroyed: () => false, isEnabled: () => true, isBrowserHoleActive: () => false,
    shouldPauseDynamic: () => false, getActiveSlot: () => ({ vibe: 'ambient', advanced: {} }),
    getThemeProfile: () => ({ isLight: false, accentRgb: [91, 137, 214] }),
    getLayoutMetrics: () => ({ scene: 'conv' }),
    getMediaEl: () => vid, getMediaTag: () => 'VIDEO', getRenderMode: () => 'http',
    getRootEl: () => null, getAmbientEl: () => null,
    isPeekOrSplitActive: () => false, readAgentSignals: () => ({ phase: 'idle' }),
    onReapplyVars: () => {}, onCuratorSync: () => {},
  });

  try {
    ctl.syncMicaLoop();
    assert.ok(ctxCalls.some((c) => c.kind === '2d' && c.opts?.willReadFrequently === true), 'micaCanvas1 must request willReadFrequently:true');
    const qsaAfterFirst = qsaCount;

    // Subsequent external Mica updates reuse 5-shell cache -> 0 extra querySelectorAll!
    const rgba = new Uint8ClampedArray(30 * 17 * 4).fill(200);
    assert.equal(ctl.applyExternalMicaPixels(rgba, 30, 17), true);
    assert.equal(qsaCount, qsaAfterFirst, 'Cached 5 shell nodes must avoid repeated querySelectorAll');

    // Detaching one shell node invalidates its cache entry and re-queries cleanly
    shells.inputEl.remove();
    const newInput = doc.createElement('div'); newInput.className = 'surface-composer-card';
    doc.body.appendChild(newInput);
    assert.equal(ctl.applyExternalMicaPixels(rgba, 30, 17), true);
    assert.ok(qsaCount > qsaAfterFirst, 'Detached shell node must trigger cache refresh');
    assert.ok(newInput.style.getPropertyValue('--ag-wp-mica-input').includes('linear-gradient'));

    // Streaming pauses Mica updates
    streaming = true;
    assert.equal(ctl.applyExternalMicaPixels(rgba, 30, 17), false, 'Streaming must freeze Mica updates');
    streaming = false;

    // Keydown cooldown pauses Mica updates
    for (const fn of [...(docLs.get('keydown') || [])]) fn({});
    assert.equal(ctl.applyExternalMicaPixels(rgba, 30, 17), false, 'Keydown cooldown must freeze Mica updates');
  } finally {
    ctl.teardownAll(true);
    assert.equal((docLs.get('scroll')?.size || 0), 0, 'teardownAll must unbind scroll');
    assert.equal((docLs.get('keydown')?.size || 0), 0, 'teardownAll must unbind keydown');
  }
});

test('Top 3: 300Hz quality cap (<=120fps) in conv-aura & prism-rim-canvas, and 250ms streamBusy throttle in host-workbench-enhancer', () => {
  // 1) conv-aura quality mode 300Hz cap <= 120fps
  {
    const convAuraSrc = fs.readFileSync(path.join(ROOT, 'conv-aura.js'), 'utf8');
    const clock = createFakeClock(1000);
    const { doc } = createCanvasDom();
    doc.hidden = false;
    doc.hasFocus = () => true;
    doc.documentElement.setAttribute('data-ag-cs-perf-mode', 'quality');
    doc.documentElement.dataset = { agCsPerfMode: 'quality' };
    const seat = doc.createElement('div');
    const cv = doc.createElement('div');
    cv.setAttribute('data-testid', 'conversation-view');
    const stopBtn = doc.createElement('button');
    stopBtn.setAttribute('data-testid', 'stop-button');
    cv.appendChild(stopBtn);
    seat.appendChild(cv);
    doc.body.appendChild(seat);
    seat.clientWidth = 900; seat.clientHeight = 600;
    cv.clientWidth = 900; cv.clientHeight = 600;
    const sb = {
      document: doc, devicePixelRatio: 2,
      performance: { now: clock.getNow },
      requestAnimationFrame: clock.requestAnimationFrame,
      cancelAnimationFrame: clock.cancelAnimationFrame,
      setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
      ResizeObserver: class { observe() {} disconnect() {} },
      MutationObserver: class { observe() {} disconnect() {} },
      addEventListener() {}, removeEventListener() {},
      WeakSet, Set, Map, Array, Object, Math, Number, String, Boolean, Date, Promise,
    };
    sb.window = sb.globalThis = sb;
    vm.runInNewContext(convAuraSrc, sb);

    let draws = 0;
    const ctl = sb.__agPrismConvAura.createConvAuraController({
      isDestroyed: () => false, isHomeRippleEnabled: () => true,
      isMotionStandardOrUltra: () => true, isDarkTheme: () => true,
      getMinFrameGapMs: () => 0, getAmbientIntensity: () => 1,
      getSpectrumMode: () => 'default', isWindowFocused: () => true,
      rippleCore: {
        mountBrandHorizonGlow: (c) => ({
          mode: 'webgl2',
          resize(w, h, d) { c.width = Math.max(1, Math.round(w * d)); c.height = Math.max(1, Math.round(h * d)); },
          invalidate() {}, clear() {}, draw() { draws += 1; }, drawStaticSnapshot() { draws += 1; }, dispose() {},
        }),
      },
      setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
      runGuardedMut: (fn) => fn(),
    });
    ctl.sync();
    const before = draws;
    clock.advance(1000, 3.333); // 300Hz
    const fps = draws - before;
    assert.ok(fps <= 120, `conv-aura in quality mode at 300Hz must stay <= 120fps, got ${fps}`);
    ctl.unmount();
  }

  // 2) prism-rim-canvas quality + native (0ms) runs full 300Hz with 0 setTimeout, and explicit minGap>0 aligns via native rAF
  {
    const clock = createFakeClock(1000);
    const { doc } = createCanvasDom();
    doc.hidden = false;
    doc.documentElement.setAttribute('data-ag-cs-perf-mode', 'quality');
    const box = doc.createElement('div');
    box.setAttribute('data-ag-cs-prism-box', '1');
    box.getBoundingClientRect = () => ({ left: 100, top: 100, right: 500, bottom: 300, width: 400, height: 200 });
    doc.body.appendChild(box);
    let paintCount = 0;
    const origCreate = doc.createElement.bind(doc);
    doc.createElement = (tag) => {
      const el = origCreate(tag);
      if (String(tag).toLowerCase() === 'canvas') {
        el.getContext = () => ({
          clearRect() {}, save() {}, restore() {}, translate() {}, beginPath() {}, roundRect() {},
          moveTo() {}, arcTo() {}, closePath() {},
          stroke() { paintCount += 1; },
          createRadialGradient: () => ({ addColorStop() {} }),
        });
      }
      return el;
    };
    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const prevRaf = globalThis.requestAnimationFrame;
    const prevCaf = globalThis.cancelAnimationFrame;
    const prevSetT = globalThis.setTimeout;
    const prevClrT = globalThis.clearTimeout;
    const prevPerf = globalThis.performance;
    globalThis.document = doc;
    globalThis.window = {
      document: doc, devicePixelRatio: 1,
      addEventListener() {}, removeEventListener() {},
      getComputedStyle: () => ({ borderTopLeftRadius: '10px', getPropertyValue: () => '' }),
    };
    globalThis.requestAnimationFrame = clock.requestAnimationFrame;
    globalThis.cancelAnimationFrame = clock.cancelAnimationFrame;
    globalThis.setTimeout = clock.setTimer;
    globalThis.clearTimeout = clock.clearTimer;
    globalThis.performance = { now: clock.getNow };
    let minGapMs = 0;
    let ctl = null;
    try {
      ctl = rimMod.createPrismRimCanvasController({
        isDestroyed: () => false, isDarkTheme: () => true, motionReduced: () => false,
        getMinFrameGapMs: () => minGapMs, getAmbientIntensity: () => 1, getAccentTone: () => 'default',
        canMountRealCanvas: () => true,
        setAttrIfChanged: (el, k, v) => el.setAttribute(k, v),
        runGuardedMut: (fn) => fn(),
      });
      for (let i = 0; i < 300; i++) {
        ctl.onPointerMove({ clientX: 150 + (i % 200), clientY: 180, target: box });
        clock.advance(3.333, 3.333);
      }
      assert.ok(paintCount >= 295, `prism-rim-canvas quality+native 300Hz must paint full 300fps without 8.3ms cap, got ${paintCount}`);
      // Explicit 60fps user target (minGap=16.67) aligns via native rAF without setTimeout double-hop
      minGapMs = 16.67;
      const beforeCap = paintCount;
      for (let i = 0; i < 300; i++) {
        ctl.onPointerMove({ clientX: 150 + (i % 200), clientY: 180, target: box });
        clock.advance(3.333, 3.333);
      }
      const cappedFps = paintCount - beforeCap;
      assert.ok(cappedFps >= 55 && cappedFps <= 65, `prism-rim-canvas explicit 60fps minGap must align cleanly via rAF (~60fps), got ${cappedFps}`);
    } finally {
      ctl?.teardown();
      globalThis.document = prevDoc; globalThis.window = prevWin;
      globalThis.requestAnimationFrame = prevRaf; globalThis.cancelAnimationFrame = prevCaf;
      globalThis.setTimeout = prevSetT; globalThis.clearTimeout = prevClrT;
      globalThis.performance = prevPerf;
    }
  }

  // 3) host-workbench-enhancer syncSubagentRunningAmbient 250ms streamBusy vs 120ms idle
  {
    const { doc } = createSettingsMiniDom();
    const win = {
      document: doc, innerWidth: 1440, innerHeight: 900,
      addEventListener() {}, removeEventListener() {},
      requestAnimationFrame: (fn) => setTimeout(fn, 0),
      cancelAnimationFrame: (id) => clearTimeout(id),
      getComputedStyle: () => ({ getPropertyValue: () => '' }),
      navigator: { language: 'en-US' },
    };
    const bus = domBusMod.createInstance(doc, win);
    win.__agDomBus = bus;
    const subNode = doc.createElement('div'); subNode.setAttribute('data-testid', 'subagent-node');
    const spin = doc.createElement('span'); spin.setAttribute('data-testid', 'status-loading-spinner');
    subNode.appendChild(spin); doc.body.appendChild(subNode);
    let ambientScans = 0;
    const origQsa = doc.querySelectorAll.bind(doc);
    doc.querySelectorAll = (sel) => {
      if (String(sel).includes('subagent-node')) ambientScans += 1;
      return origQsa(sel);
    };
    let fakeNow = 2000;
    const ctl = enhancerMod.createHostEnhancerController({ doc, win, getLang: () => 'en', isConvRunning: () => true, now: () => fakeNow });
    try {
      ctl.sync();
      assert.equal(ambientScans, 1);
      // Streaming active -> 250ms throttle window
      bus.setStreaming(true);
      fakeNow += 150;
      ctl.sync({ c: true });
      assert.equal(ambientScans, 1, 'During streaming, 150ms (<250ms) must stay throttled');
      fakeNow += 99;
      ctl.sync({ c: true });
      assert.equal(ambientScans, 1, 'During streaming, 249ms (<250ms) must stay throttled');
      fakeNow += 1;
      ctl.sync({ c: true });
      assert.equal(ambientScans, 2, 'During streaming, >=250ms must run');
    } finally {
      ctl.destroy();
      bus.dispose(doc, win);
    }
  }
});

test('Top 5: dock-shell subscribes to domBus (0 extra MO), narrow MO fallback without bus, and clrTab disposes WE props on draw/close/destroy', () => {
  const bridgesSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-bridges.js'), 'utf8');
  const trigSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-host-trigger.js'), 'utf8');
  const shellSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-shell.js'), 'utf8');

  // 1) With domBus: 0 standalone MutationObserver instances, subscribes prism-dock-trig (low/160ms) & prism-dock-theme, unsubscribes on destroy
  {
    const { doc } = createCanvasDom();
    const toolbar = doc.createElement('div');
    toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
    doc.body.appendChild(toolbar);

    const subs = [];
    const unsubs = [];
    let moCreated = 0;
    const fakeBus = {
      subscribe(id, fn, opts) {
        subs.push({ id, fn, opts });
        return () => { unsubs.push(id); };
      },
    };
    const sb = {
      document: doc,
      __agPrismDomBus: fakeBus,
      MutationObserver: class { constructor() { moCreated += 1; } observe() {} disconnect() {} },
      setTimeout, clearTimeout,
      addEventListener() {}, removeEventListener() {},
      navigator: { language: 'en-US', platform: 'Win32' },
    };
    sb.window = sb.globalThis = sb;
    vm.runInNewContext(bridgesSrc, sb);
    vm.runInNewContext(trigSrc, sb);
    vm.runInNewContext(shellSrc, sb);

    const dock = sb.__agPrismDock;
    assert.equal(moCreated, 0, 'dock-shell must create 0 standalone MutationObservers when domBus is available');
    const trigSub = subs.find((s) => s.id === 'prism-dock-trig');
    const themeSub = subs.find((s) => s.id === 'prism-dock-theme');
    assert.ok(trigSub && trigSub.opts.priority === 'low' && trigSub.opts.throttleMs === 160);
    assert.ok(themeSub && themeSub.opts.priority === 'high');

    // Verify __agWePropsDispose runs on draw (tab switch), close(), and destroy()
    let disposeCount = 0;
    sb.__agPrismDockModules.wallpaper = {
      render(container) {
        const slot = doc.createElement('div');
        slot.setAttribute('data-testid', 'prism-wp-we-slot');
        slot.__agWePropsDispose = () => { disposeCount += 1; };
        container.appendChild(slot);
      },
    };
    sb.__agPrismDockModules.appearance = { render() {} };

    dock.open({ tab: 'wallpaper' });
    dock.switchTab('appearance');
    assert.equal(disposeCount, 1, 'draw/switchTab must invoke __agWePropsDispose via clrTab()');

    dock.switchTab('wallpaper');
    dock.close({ immediate: true });
    assert.equal(disposeCount, 2, 'close() must invoke __agWePropsDispose via clrTab()');

    dock.open({ tab: 'wallpaper' });
    dock.destroy();
    assert.equal(disposeCount, 3, 'destroy() must invoke __agWePropsDispose via close()->clrTab()');
    assert.equal(unsubs.includes('prism-dock-trig'), true);
    assert.equal(unsubs.includes('prism-dock-theme'), true);
  }

  // 2) Without domBus: fallback MO observes toolbar parent (narrow scope), NOT document.body
  {
    const { doc } = createCanvasDom();
    const headerWrap = doc.createElement('div');
    headerWrap.className = 'titlebar-wrap';
    const toolbar = doc.createElement('div');
    toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
    headerWrap.appendChild(toolbar);
    doc.body.appendChild(headerWrap);

    const observedTargets = [];
    const sb = {
      document: doc,
      MutationObserver: class {
        observe(target, opts) { observedTargets.push({ target, opts }); }
        disconnect() {}
      },
      setTimeout, clearTimeout,
      addEventListener() {}, removeEventListener() {},
      navigator: { language: 'en-US', platform: 'Win32' },
    };
    sb.window = sb.globalThis = sb;
    vm.runInNewContext(bridgesSrc, sb);
    vm.runInNewContext(trigSrc, sb);
    vm.runInNewContext(shellSrc, sb);

    const childObs = observedTargets.find((x) => x.opts?.childList === true);
    assert.ok(childObs, 'Fallback MO must still observe childList');
    assert.equal(childObs.target, headerWrap, 'Fallback MO must narrow scope to toolbar parentNode instead of document.body');
    sb.__agPrismDock.destroy();
  }

  // 3) Real domBus integration: prism-dock-theme reacts to html theme attr & prism-dock-trig unsubscribes to 0 subscribers on destroy
  {
    const { doc } = createCanvasDom();
    const toolbar = doc.createElement('div');
    toolbar.setAttribute('data-testid', 'pane-titlebar-toolbar');
    doc.body.appendChild(toolbar);
    const mos = [];
    const sb = {
      document: doc,
      MutationObserver: class {
        constructor(cb) { this.cb = cb; this.target = null; this.opts = null; mos.push(this); }
        observe(target, opts) { this.target = target; this.opts = opts; }
        disconnect() { this.target = null; }
      },
      setTimeout, clearTimeout,
      addEventListener() {}, removeEventListener() {},
      navigator: { language: 'en-US', platform: 'Win32' },
    };
    sb.window = sb.globalThis = sb;
    const realBus = domBusMod.createInstance(doc, sb);
    sb.__agPrismDomBus = realBus;
    vm.runInNewContext(bridgesSrc, sb);
    vm.runInNewContext(trigSrc, sb);
    vm.runInNewContext(shellSrc, sb);
    assert.equal(realBus.getDebugState().subscriberCount, 2, 'Real domBus must register prism-dock-theme + prism-dock-trig');
    doc.documentElement.setAttribute('data-ag-cs-theme', 'light');
    const attrMo = mos.find((m) => m.opts?.attributes === true && m.target === doc.documentElement);
    assert.ok(attrMo, 'Real domBus must observe root attributes for prism-dock-theme');
    attrMo.cb([{ type: 'attributes', target: doc.documentElement, attributeName: 'data-ag-cs-theme' }]);
    assert.equal(sb.__agPrismDock.getState().theme, 'light', 'Real domBus must deliver html theme attribute changes to dock-shell');
    sb.__agPrismDock.destroy();
    assert.equal(realBus.getDebugState().subscriberCount, 0, 'destroy() must unsubscribe both real domBus subscriptions');
    realBus.dispose(doc, sb);
  }
});

test('Codex P2 回归：live-scene-stage 交互恢复保持调用方基线 FPS，而非硬编码 30', async () => {
  const { doc } = createCanvasDom();
  const stageEl = doc.createElement('div');
  const sent = [];
  class MockWs {
    constructor() {
      this.readyState = 1;
      queueMicrotask(() => this.onopen?.());
    }
    send(raw) { sent.push(JSON.parse(raw)); }
    close() {}
  }
  class MockDec {
    constructor() { this.state = 'configured'; }
    configure() {}
    close() { this.state = 'closed'; }
  }
  class MockChunk { constructor(o) { Object.assign(this, o); } }

  const mod = {};
  const sb = { window: { document: doc, setTimeout, clearTimeout, Date }, document: doc, console, setTimeout, clearTimeout };
  sb.globalThis = sb;
  sb.module = { exports: mod };
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'wallpaper', 'live-scene-stage.js'), 'utf8'), sb);

  const ctrlCalls = [];
  const ctl = sb.__agPrismWpLiveSceneStage.createLiveSceneController({
    window: sb.window,
    document: doc,
    stageEl,
    liveScene: { port: 59999, token: 'tok', fps: 48, switchSeq: 1, workshopId: '123456' },
    useWorker: false,
    onControlPlayback: (action, payload) => ctrlCalls.push({ action, payload }),
    WebSocketImpl: MockWs,
    VideoDecoderImpl: MockDec,
    EncodedVideoChunkImpl: MockChunk,
  });
  await new Promise((r) => setTimeout(r, 15));
  ctl.notifyInteraction(25);
  await new Promise((r) => setTimeout(r, 60));
  const throttleCalls = ctrlCalls.filter((c) => c.action === 'we-scene-throttle');
  assert.equal(sent.length, 0, '/stream WS must NOT receive throttle control messages');
  assert.equal(throttleCalls[0]?.payload?.fps, 12);
  assert.equal(throttleCalls[throttleCalls.length - 1]?.payload?.fps, 48, '交互结束必须恢复调用方基线 fps=48');
  ctl.destroy();
});

test('Wave M Track 3: MOUSE_THROTTLE_MS=8 120Hz 尾包补发 + decodeQueueSize>=2 背压只丢非关键帧', () => {
  const clock = createFakeClock(1000);
  const { doc } = createCanvasDom();
  const stageEl = doc.createElement('div');
  const sent = [];
  const decodedTypes = [];
  let queueDepth = 0;
  class MockWs {
    constructor() { this.readyState = 1; }
    send(raw) { sent.push(JSON.parse(raw)); }
    close() {}
  }
  class MockDec {
    constructor() { this.state = 'configured'; }
    get decodeQueueSize() { return queueDepth; }
    configure() {}
    decode(chunk) { decodedTypes.push(chunk.type); }
    close() { this.state = 'closed'; }
  }
  class MockChunk { constructor(o) { Object.assign(this, o); } }

  const fakeWin = {
    document: doc, setTimeout: clock.setTimer, clearTimeout: clock.clearTimer, Date: { now: clock.getNow },
    WebSocket: class extends MockWs { constructor(u) { super(u); } },
    VideoDecoder: MockDec, EncodedVideoChunk: MockChunk,
  };

  assert.equal(liveSceneMod.MOUSE_THROTTLE_MS, 8, 'MOUSE_THROTTLE_MS must be 8ms (120Hz)');
  assert.ok(liveSceneMod.LIVE_SCENE_WORKER_SRC.includes('bf=30,tf=12'), 'Worker default fps must be 30/12');
  assert.ok(liveSceneMod.LIVE_SCENE_WORKER_SRC.includes('decodeQueueSize)>=2'), 'Worker must guard decodeQueueSize >= 2');
  assert.ok(liveSceneMod.LIVE_SCENE_WORKER_SRC.includes('decodeQueueSize)>=3'), 'Worker must guard keyframe decodeQueueSize >= 3 reset');

  let wsRef = null;
  class CaptureWs extends MockWs { constructor(u) { super(u); wsRef = this; } }
  const ctl = liveSceneMod.createLiveSceneController({
    window: fakeWin, document: doc, stageEl,
    liveScene: { port: 59998, token: 'tok', width: 1280, height: 720, workshopId: '777' },
    useWorker: false,
    WebSocketImpl: CaptureWs, VideoDecoderImpl: MockDec, EncodedVideoChunkImpl: MockChunk,
  });

  // 1) 120Hz leading + trailing-edge mouse delivery
  assert.equal(ctl.sendMouse(0.1, 0.1), true);
  clock.advance(3);
  assert.equal(ctl.sendMouse(0.4, 0.4), false, 'Within 8ms throttled window should queue trailing mouse');
  clock.advance(2);
  assert.equal(ctl.sendMouse(0.85, 0.9), false, 'Latest mouse coordinate within 8ms window must overwrite pending');
  assert.equal(sent.filter((m) => m.type === 'mouse').length, 1);
  clock.advance(3); // 8ms total from initial send
  const mice = sent.filter((m) => m.type === 'mouse');
  assert.equal(mice.length, 2, 'Trailing-edge timer must flush final endpoint at 8ms');
  assert.deepEqual(mice[1], { type: 'mouse', nx: 0.85, ny: 0.9 });

  // 2) Backpressure: decodeQueueSize >= 2 skips incoming delta and waits for next keyframe (prevents broken P-frame chain)
  queueDepth = 0;
  wsRef.onmessage({ data: buildFramePacket({ flags: 1, tsMs: 10 }) });
  wsRef.onmessage({ data: buildFramePacket({ flags: 0, tsMs: 26 }) });
  queueDepth = 2;
  wsRef.onmessage({ data: buildFramePacket({ flags: 0, tsMs: 42 }) });
  queueDepth = 0;
  wsRef.onmessage({ data: buildFramePacket({ flags: 0, tsMs: 50 }) }); // orphaned P-frame after drop -> skipped until IDR
  wsRef.onmessage({ data: buildFramePacket({ flags: 1, tsMs: 58 }) });
  wsRef.onmessage({ data: buildFramePacket({ flags: 0, tsMs: 74 }) });
  assert.deepEqual(decodedTypes, ['key', 'delta', 'key', 'delta']);

  ctl.destroy();
});

test('Wave M seam: scene_state=streaming re-syncs pauseOnBlur/throttle via Daemon RPC on main thread & Worker posts ws_open without /stream control msgs', () => {
  // 1) Main-thread mode
  const clock = createFakeClock(1000);
  const { doc } = createCanvasDom();
  const stageEl = doc.createElement('div');
  const sentMain = [];
  const ctrlMain = [];
  let wsMain = null;
  class MockWs {
    constructor() { this.readyState = 1; wsMain = this; }
    send(raw) { sentMain.push(JSON.parse(raw)); }
    close() { this.readyState = 3; }
  }
  class MockDec {
    constructor() { this.state = 'configured'; }
    configure() {}
    decode() {}
    close() { this.state = 'closed'; }
  }
  class MockChunk { constructor(o) { Object.assign(this, o); } }
  const fakeWin = {
    document: doc, setTimeout: clock.setTimer, clearTimeout: clock.clearTimer, Date: { now: clock.getNow },
    WebSocket: MockWs, VideoDecoder: MockDec, EncodedVideoChunk: MockChunk,
  };
  const ctl = liveSceneMod.createLiveSceneController({
    window: fakeWin, document: doc, stageEl,
    liveScene: { port: 59997, token: 'tok', fps: 30, switchSeq: 1, workshopId: '1001' },
    useWorker: false,
    onControlPlayback: (action, payload) => ctrlMain.push({ action, payload }),
    WebSocketImpl: MockWs, VideoDecoderImpl: MockDec, EncodedVideoChunkImpl: MockChunk,
  });
  wsMain.onopen({});
  ctl.setPaused(true);
  ctl.setThrottle(true);
  sentMain.length = 0;
  ctrlMain.length = 0;

  // Simulate PerformRebindAsync broadcasting scene_state=streaming for switchSeq=2 -> re-syncs pause & throttle via Daemon RPC
  ctl.beginHotSwitch('http://127.0.0.1/b.jpg', 2, '1002');
  wsMain.onmessage({ data: JSON.stringify({ type: 'scene_state', workshopId: '1002', switchSeq: 2, status: 'streaming' }) });
  assert.deepEqual(sentMain, [], '/stream WS must NOT receive pause/throttle');
  assert.deepEqual(ctrlMain, [
    { action: 'we-scene-pause', payload: { viewerId: ctl.getViewerId(), paused: true, workshopId: '1002', switchSeq: 2 } },
    { action: 'we-scene-throttle', payload: { viewerId: ctl.getViewerId(), fps: 12, throttled: true, workshopId: '1002', switchSeq: 2 } },
  ]);

  // Stale switchSeq=1 must be ignored; when unpaused & unthrottled, streaming sends nothing extra
  sentMain.length = 0;
  ctrlMain.length = 0;
  wsMain.onmessage({ data: JSON.stringify({ type: 'scene_state', workshopId: '1001', switchSeq: 1, status: 'streaming' }) });
  assert.deepEqual(sentMain, []);
  assert.deepEqual(ctrlMain, []);
  ctl.setPaused(false);
  ctl.setThrottle(false);
  sentMain.length = 0;
  ctrlMain.length = 0;
  wsMain.onmessage({ data: JSON.stringify({ type: 'scene_state', workshopId: '1002', switchSeq: 2, status: 'streaming' }) });
  assert.deepEqual(sentMain, []);
  assert.deepEqual(ctrlMain, []);
  ctl.destroy();

  // 2) Inline Worker mode: posts ws_open and scene_state upstream without sending control msgs on /stream
  const sentWorker = [];
  const postedWorker = [];
  let workerWs = null;
  class WorkerWs {
    constructor() { this.readyState = 1; workerWs = this; }
    send(raw) { sentWorker.push(JSON.parse(raw)); }
    close() { this.readyState = 3; }
  }
  const workerSelf = { onmessage: null, postMessage(m) { postedWorker.push(m); }, close() {} };
  const workerSb = {
    self: workerSelf,
    performance: { now: clock.getNow },
    Date: { now: clock.getNow },
    setTimeout: clock.setTimer,
    clearTimeout: clock.clearTimer,
    WebSocket: WorkerWs,
    VideoDecoder: MockDec,
    EncodedVideoChunk: MockChunk,
    OffscreenCanvas: class { getContext() { return {}; } },
  };
  vm.runInNewContext(liveSceneMod.LIVE_SCENE_WORKER_SRC, workerSb);
  const mockCanvas = { getContext: (k) => (k === '2d' ? { drawImage() {} } : null), width: 1280, height: 720 };
  workerSelf.onmessage({
    data: {
      type: 'init', canvas: mockCanvas, port: 59997, token: 'tok', width: 1280, height: 720,
      paused: true, throttled: true, baseFps: 30, switchSeq: 1, micaIntervalMs: 1800,
    },
  });
  workerWs.onopen({});
  assert.deepEqual(sentWorker, [], 'Worker /stream WS must NOT emit pause/throttle');
  assert.equal(postedWorker.some((m) => m.type === 'ws_open'), true);
  postedWorker.length = 0;
  workerSelf.onmessage({ data: { type: 'hot_switch', switchSeq: 2 } });
  // Stale seq=1 streaming forwarded with switchSeq=1 (filtered by main thread); seq=2 streaming forwarded without WS control msgs
  workerWs.onmessage({ data: JSON.stringify({ type: 'scene_state', workshopId: '1002', switchSeq: 2, status: 'streaming' }) });
  assert.deepEqual(sentWorker, []);
  assert.deepEqual(JSON.parse(JSON.stringify(postedWorker)), [{ type: 'scene_state', workshopId: '1002', switchSeq: 2, status: 'streaming' }]);
  workerSelf.onmessage({ data: { type: 'destroy' } });
});

test('Wave R Track 3 (1/2): live-scene chunkSeqQueue & Worker sqQ reject delayed pre-switch decoded frames + reset/closeDecoder clears queues', () => {
  const clock = createFakeClock(2000);
  const { doc } = createCanvasDom();
  const stageEl = doc.createElement('div');
  doc.body.appendChild(stageEl);

  // 1) Main-thread async VideoDecoder delay across beginHotSwitch(seq=2)
  const pendingOut = [];
  const closedFrames = [];
  let resetCalls = 0;
  let drawCount = 0;
  let wsInst = null;
  class DelayedWs {
    constructor() { this.readyState = 1; wsInst = this; }
    send() {}
    close() { this.readyState = 3; }
  }
  class DelayedDec {
    constructor({ output, error }) { this.output = output; this.error = error; this.state = 'unconfigured'; }
    configure() { this.state = 'configured'; }
    reset() { resetCalls += 1; this.state = 'unconfigured'; }
    decode() {
      pendingOut.push(() => {
        this.output({ displayWidth: 1280, displayHeight: 720, close() { closedFrames.push(true); } });
      });
    }
    close() { this.state = 'closed'; }
  }
  class MockChunk { constructor(i) { Object.assign(this, i); } }

  const origCE = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCE(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      el.getContext = (k) => (k === '2d' ? { clearRect() {}, drawImage() { drawCount += 1; } } : null);
    }
    return el;
  };
  const fakeWin = {
    document: doc, innerWidth: 1280, innerHeight: 720,
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    requestAnimationFrame: clock.requestAnimationFrame, cancelAnimationFrame: clock.cancelAnimationFrame,
    Date: { now: clock.getNow }, performance: { now: clock.getNow },
    addEventListener() {}, removeEventListener() {},
  };
  const ctl = liveSceneMod.createLiveSceneController({
    window: fakeWin, document: doc, stageEl,
    liveScene: { port: 59988, token: 'tok', fps: 60, switchSeq: 1, workshopId: '1001' },
    useWorker: false,
    WebSocketImpl: DelayedWs, VideoDecoderImpl: DelayedDec, EncodedVideoChunkImpl: MockChunk,
  });
  wsInst.onopen({});
  const cfgPkt = buildFramePacket({ type: 0x02, flags: 0, width: 1280, height: 720, tsMs: 0, payload: [1, 100, 0, 40] });
  wsInst.onmessage({ data: cfgPkt });
  wsInst.onmessage({ data: buildFramePacket({ type: 0x01, flags: 1, width: 1280, height: 720, tsMs: 16, payload: [0, 0, 0, 1, 0x65] }) });
  assert.equal(pendingOut.length, 1);

  // Hot-switch to seq=2 BEFORE seq=1 frame output arrives; clears chunkSeqQueue & resets decoder
  ctl.beginHotSwitch('', 2, '1002');
  assert.equal(resetCalls, 1, 'beginHotSwitch must reset existing decoder');
  pendingOut.shift()();
  assert.equal(drawCount, 0, 'Late pre-switch frame emitted during/after hot-switch must NOT draw');
  assert.equal(closedFrames.length, 1, 'Rejected late frame must be closed to avoid GPU leak');

  clock.advance(4500);
  wsInst.onmessage({ data: buildFramePacket({ type: 0x01, flags: 1, width: 1280, height: 720, tsMs: 32, payload: [0, 0, 0, 1, 0x65] }) });
  pendingOut.shift()();
  assert.equal(drawCount, 1, 'Post-switch keyframe with seq >= activeSwitchSeq must draw');
  ctl.destroy();

  // 2) Worker mode sqQ + hot_switch + decode throw rollback
  let wWs = null;
  let wDraws = 0;
  let wResetCalls = 0;
  let shouldThrow = false;
  const wPending = [];
  const wClosed = [];
  class WorkerWs { constructor() { this.readyState = 1; wWs = this; } send() {} close() { this.readyState = 3; } }
  class WorkerDec {
    constructor({ output, error }) { this.output = output; this.error = error; this.state = 'unconfigured'; }
    configure() { this.state = 'configured'; }
    reset() { wResetCalls += 1; this.state = 'unconfigured'; }
    decode() {
      if (shouldThrow) throw new Error('bad chunk');
      wPending.push(() => {
        this.output({ displayWidth: 1280, displayHeight: 720, close() { wClosed.push(true); } });
      });
    }
    close() { this.state = 'closed'; }
  }
  const wSelf = { onmessage: null, postMessage() {}, close() {} };
  vm.runInNewContext(liveSceneMod.LIVE_SCENE_WORKER_SRC, {
    self: wSelf,
    ArrayBuffer, Uint8Array, DataView,
    performance: { now: clock.getNow }, Date: { now: clock.getNow },
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    WebSocket: WorkerWs, VideoDecoder: WorkerDec, EncodedVideoChunk: MockChunk,
    OffscreenCanvas: class { constructor(w, h) { this.width = w; this.height = h; } getContext() { return { clearRect() {}, drawImage() {}, getImageData: () => ({ data: new Uint8ClampedArray(4) }) }; } },
  });
  const wCanvas = { getContext: (k) => (k === '2d' ? { clearRect() {}, drawImage() { wDraws += 1; } } : null), width: 1280, height: 720 };
  wSelf.onmessage({ data: { type: 'init', canvas: wCanvas, port: 59988, token: 'tok', width: 1280, height: 720, baseFps: 60, switchSeq: 1 } });
  wWs.onopen({});
  wWs.onmessage({ data: cfgPkt });
  wWs.onmessage({ data: buildFramePacket({ type: 0x01, flags: 1, width: 1280, height: 720, tsMs: 16, payload: [0, 0, 0, 1, 0x65] }) });
  assert.equal(wPending.length, 1);
  wSelf.onmessage({ data: { type: 'hot_switch', switchSeq: 2 } });
  assert.equal(wResetCalls, 1, 'Worker hot_switch must reset decoder');
  wPending.shift()();
  assert.equal(wDraws, 0, 'Worker must reject delayed pre-switch decoded frame');
  assert.equal(wClosed.length, 1, 'Worker must close rejected delayed frame');
  shouldThrow = true;
  wWs.onmessage({ data: buildFramePacket({ type: 0x01, flags: 1, width: 1280, height: 720, tsMs: 32, payload: [0, 0, 0, 1, 0x65] }) });
  shouldThrow = false;
  wSelf.onmessage({ data: { type: 'clear_switch_guard' } });
  wWs.onmessage({ data: buildFramePacket({ type: 0x01, flags: 1, width: 1280, height: 720, tsMs: 48, payload: [0, 0, 0, 1, 0x65] }) });
  wPending.shift()();
  assert.equal(wDraws, 1, 'Worker seq=2 frame after failed decode rollback must draw cleanly');
  wSelf.onmessage({ data: { type: 'destroy' } });
});

test('Wave R Track 3 (2/3): mica-sampler 4000ms empty-selector cache TTL, clearMicaCache(), and +-2 RGB dirty check', () => {
  const clock = createFakeClock(10000);
  const { doc } = createCanvasDom();
  doc.hasFocus = () => true;
  doc.hidden = false;
  let qsaCount = 0;
  const origQsa = doc.querySelectorAll.bind(doc);
  doc.querySelectorAll = (sel) => { qsaCount += 1; return origQsa(sel); };
  const fakeWin = {
    document: doc,
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    Date: { now: clock.getNow }, performance: { now: clock.getNow },
  };
  const micaSb = {
    window: fakeWin, document: doc,
    Date: { now: clock.getNow }, performance: { now: clock.getNow },
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    Math, Number, String, Boolean, Array, Object, Set, Map, Float64Array, Uint8ClampedArray,
  };
  micaSb.window.window = fakeWin;
  micaSb.globalThis = micaSb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'wallpaper', 'optics-color.js'), 'utf8'), micaSb);
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'wallpaper', 'mica-sampler.js'), 'utf8'), micaSb);
  const micaMod = micaSb.__agPrismWpMicaSampler;
  const vid = doc.createElement('video');
  vid.paused = false;
  const ctl = micaMod.createMicaSamplerController({
    win: fakeWin, doc,
    isDestroyed: () => false, isEnabled: () => true, isBrowserHoleActive: () => false, isPeekOrSplitActive: () => false,
    getRenderMode: () => 'http', isEcoMode: () => false, isReducedMotion: () => false,
    isStreamActive: () => false,
    getMediaEl: () => vid, getMediaTag: () => 'VIDEO',
    getThemeProfile: () => ({ isLight: false, accentRgb: [91, 137, 214] }),
    getLayoutMetrics: () => ({ scene: 'conv' }),
    isMicaFrozen: () => false,
  });
  const rgba1 = new Uint8ClampedArray(30 * 17 * 4);
  const fillRgba = (r, g, b) => {
    for (let i = 0; i < rgba1.length; i += 4) { rgba1[i] = r; rgba1[i + 1] = g; rgba1[i + 2] = b; rgba1[i + 3] = 255; }
  };
  fillRgba(100, 120, 140);

  ctl.applyExternalMicaPixels(rgba1, 30, 17);
  const q1 = qsaCount;
  assert.ok(q1 >= 5);
  clock.setNow(12500);
  ctl.applyExternalMicaPixels(rgba1, 30, 17);
  assert.equal(qsaCount, q1, 'Missing shell selectors must stay cached inside 4000ms TTL');
  clock.setNow(14500);
  ctl.applyExternalMicaPixels(rgba1, 30, 17);
  assert.ok(qsaCount > q1, 'Expired 4000ms empty TTL must re-query');
  const q2 = qsaCount;
  ctl.clearMicaCache();
  ctl.applyExternalMicaPixels(rgba1, 30, 17);
  assert.ok(qsaCount > q2, 'clearMicaCache() must flush empty selector TTL immediately');

  const shells = mountFiveMicaShells(doc);
  let setPropCount = 0;
  for (const node of [shells.topEl, shells.sideChild, shells.auxChild, shells.inputEl, shells.readEl]) {
    const origSP = node.style.setProperty.bind(node.style);
    node.style.setProperty = (k, v) => { setPropCount += 1; return origSP(k, v); };
  }
  ctl.clearMicaCache();
  fillRgba(100, 120, 140);
  assert.equal(ctl.applyExternalMicaPixels(rgba1, 30, 17), true);
  assert.ok(setPropCount >= 5);
  const afterFirstWrite = setPropCount;

  fillRgba(101, 121, 139);
  assert.equal(ctl.applyExternalMicaPixels(rgba1, 30, 17), false, 'Dual deadband hit must return false and commit nothing');
  assert.equal(setPropCount, afterFirstWrite, 'RGB+OKLCH deadband hit must skip style.setProperty completely');

  fillRgba(150, 80, 210);
  assert.equal(ctl.applyExternalMicaPixels(rgba1, 30, 17), true);
  assert.ok(setPropCount > afterFirstWrite, 'RGB/OKLCH change >= deadband must write updated Mica gradients');
  ctl.stopMica(true);
});

test('Wave R Track 3 (4/5): conv-aura ignores non-optical root attrs when wallpaper is active & vial-core reuses single-frame state', () => {
  const clock = createFakeClock(5000);
  const { doc } = createCanvasDom();
  const html = doc.documentElement;
  html.setAttribute('data-ag-cs-theme', 'dark');
  html.setAttribute('data-ag-cs-style', '1');
  html.setAttribute('data-ag-prism-wallpaper', 'on');
  html.setAttribute('data-ag-wp-live', 'dark');
  const seat = doc.createElement('div');
  seat.setAttribute('data-ag-cs-conv-seat', '1');
  const conv = doc.createElement('div');
  conv.setAttribute('data-testid', 'conversation-view');
  seat.clientWidth = conv.clientWidth = 900;
  seat.clientHeight = conv.clientHeight = 700;
  seat.getBoundingClientRect = conv.getBoundingClientRect = () => ({ left: 0, top: 0, width: 900, height: 700, right: 900, bottom: 700 });
  seat.appendChild(conv);
  doc.body.appendChild(seat);

  const auraCbs = [];
  const fakeWin = {
    document: doc,
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    requestAnimationFrame: clock.requestAnimationFrame, cancelAnimationFrame: clock.cancelAnimationFrame,
    Date: { now: clock.getNow }, performance: { now: clock.getNow },
    addEventListener() {}, removeEventListener() {},
    __agDomBus: { subscribe: (id, cb) => { auraCbs.push({ id, cb }); return () => {}; } },
  };
  const mockRipple = {
    mountBrandHorizonGlow: (cv) => ({
      mode: 'webgl2', resize(w, h) { cv.width = w; cv.height = h; },
      invalidate() {}, clear() {}, dispose() {}, draw() {}, drawStaticSnapshot() {},
    }),
  };
  const auraSb = {
    window: fakeWin, document: doc, Math, Number, String, Boolean, Array, Object, Set, Map, WeakMap, WeakSet,
    performance: { now: clock.getNow }, Date: { now: clock.getNow },
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    requestAnimationFrame: clock.requestAnimationFrame, cancelAnimationFrame: clock.cancelAnimationFrame,
    getComputedStyle: () => ({ position: 'relative', getPropertyValue: () => '' }),
    __agCsRippleCore: mockRipple,
  };
  auraSb.window.window = auraSb.window;
  auraSb.globalThis = auraSb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'conv-aura.js'), 'utf8'), auraSb);
  const ctl = auraSb.__agPrismConvAura.createConvAuraController({
    isDestroyed: () => false, isHomeRippleEnabled: () => true, isDarkTheme: () => true,
    isMotionStandardOrUltra: () => true, isReducedMotion: () => false, rippleCore: mockRipple,
    setAttrIfChanged: (el, k, v) => el?.setAttribute?.(k, v), runGuardedMut: (fn) => fn(),
  });
  ctl.sync();
  ctl.triggerStart(conv);
  const inst = ctl.getInstance();
  assert.ok(inst);
  let rtCalls = 0;
  const origRT = inst.refreshTheme;
  inst.refreshTheme = () => { rtCalls += 1; return origRT(); };
  const attrSub = auraCbs.find((x) => x.id === 'conv-aura-root');
  assert.ok(attrSub, 'conv-aura must subscribe to conv-aura-root on __agDomBus');
  attrSub.cb([{ type: 'attributes', target: html, attributeName: 'data-ag-cs-win-blur' }, { type: 'attributes', target: html, attributeName: 'data-ag-pp-open' }]);
  assert.equal(rtCalls, 0, 'Non-optical root attr changes must NOT trigger refreshTheme while wallpaper is active');
  html.setAttribute('data-ag-wp-persona', 'mono');
  attrSub.cb([{ type: 'attributes', target: html, attributeName: 'data-ag-wp-persona' }]);
  assert.equal(rtCalls, 1, 'Optical root attr change must trigger refreshTheme');
  ctl.unmount();

  let vialNow = 10000;
  let attrReadCount = 0;
  const vHtml = {
    getAttribute(k) {
      if (String(k).startsWith('data-ag-wp-') || String(k).startsWith('data-ag-cs-')) attrReadCount += 1;
      return k === 'data-ag-cs-theme' ? 'dark' : null;
    },
    style: createStyleStore(),
  };
  const noop2d = new Proxy({}, {
    get(_t, k) {
      if (k === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (k === 'measureText') return () => ({ width: 24 });
      return () => {};
    },
  });
  const vDoc = {
    documentElement: vHtml,
    createElement: () => ({ width: 0, height: 0, style: createStyleStore(), addEventListener() {}, removeEventListener() {}, getContext: (k) => (k === '2d' ? noop2d : null) }),
  };
  const vialSb = {
    window: { devicePixelRatio: 1, document: vDoc, getComputedStyle: () => vHtml.style, addEventListener() {}, removeEventListener() {} },
    document: vDoc, Math, Number, String, Boolean, Array, Object, Set, Map, Uint8Array, Float32Array,
    performance: { now: () => vialNow }, Date: { now: () => vialNow },
  };
  vialSb.window.window = vialSb.window;
  vialSb.globalThis = vialSb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vial-core.js'), 'utf8'), vialSb);
  const canvas = vDoc.createElement('canvas');
  const vial = vialSb.__agVialCore.mountPhysicalWaterVial(canvas, { getDoc: () => vDoc, getWin: () => vialSb.window });
  const baselineReads = attrReadCount;
  vial.step(0.016);
  const readsAfterStep = attrReadCount;
  assert.ok(readsAfterStep > baselineReads, 'step() must resolve effective state');
  vialNow += 4;
  vial.isSettled();
  assert.equal(attrReadCount, readsAfterStep, 'isSettled() within <12ms single frame must reuse cached lastSt');
  vialNow += 15;
  vial.isSettled();
  assert.ok(attrReadCount > readsAfterStep, 'After >=12ms single-frame TTL expires, isSettled() must resolve fresh state');
  const readsAfterExpire = attrReadCount;
  vial.wake();
  vial.step(0.016);
  assert.ok(attrReadCount > readsAfterExpire, 'wake() must clear cached lastSt so next step refreshes state');
  vial.dispose();
});

test('Wave R Track 3 (6): effort-slider upstream-client narrows MO root to seatRoot, sets characterData:false & filters stream noise even when activePanel is open', () => {
  const { doc } = createCanvasDom();
  const origCE = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCE(tag);
    if (typeof el.getBoundingClientRect !== 'function') el.getBoundingClientRect = () => ({ left: 10, top: 10, width: 120, height: 30, right: 130, bottom: 40 });
    if (typeof el.contains !== 'function') el.contains = (t) => { for (let p = t; p; p = p.parentNode) if (p === el) return true; return false; };
    return el;
  };
  const seatRoot = doc.createElement('div');
  seatRoot.className = 'surface-composer-card';
  const trig = doc.createElement('button');
  trig.setAttribute('aria-haspopup', 'dialog');
  trig.setAttribute('aria-expanded', 'true');
  trig.textContent = 'Claude Opus';
  seatRoot.appendChild(trig);

  const autoscroll = doc.createElement('div');
  autoscroll.setAttribute('data-testid', 'autoscroll-viewport');
  const streamChild = doc.createElement('div');
  autoscroll.appendChild(streamChild);

  const panel = doc.createElement('div');
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('data-testid', 'model-selector-panel');
  panel.textContent = 'Model selector';
  const modelOpts = [
    { label: 'Claude Opus (Medium)', value: 'opus-med' },
    { label: 'Claude Opus (High)', value: 'opus-high' },
  ];
  const effortIndex = new Map([['Claude Opus', new Map([['medium', modelOpts[0]], ['high', modelOpts[1]]])]]);
  panel.__reactFiber$mock = {
    memoizedProps: {
      setIsOpen: () => {},
      setSelectedModel: () => {},
      modelOptions: modelOpts,
      selectedModel: modelOpts[0],
      value: { effortIndex, modelOptions: modelOpts, setIsOpen: () => {}, setSelectedModel: () => {} },
    },
    return: null,
  };

  doc.body.appendChild(seatRoot);
  doc.body.appendChild(autoscroll);
  doc.body.appendChild(panel);

  let obsInst = null;
  const observed = [];
  class SpyMO {
    constructor(cb) { this.cb = cb; obsInst = this; }
    observe(target, opts) { observed.push({ target, opts }); }
    disconnect() {}
  }

  const esSb = {
    window: {
      __agCodexEffortSliderDisableAutoBoot: true,
      document: doc, MutationObserver: SpyMO,
      addEventListener() {}, removeEventListener() {},
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    },
    document: doc, Math, Number, String, Boolean, Array, Object, Set, Map, Promise, Date,
    setTimeout, clearTimeout, queueMicrotask,
    MutationObserver: SpyMO,
  };
  esSb.window.window = esSb.window;
  esSb.globalThis = esSb;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'effort-slider', 'upstream-client.js'), 'utf8'), esSb);

  const agObs = esSb.AntigravityCodexEffortSlider.installAntigravityObserver({
    document: doc, window: esSb.window, MutationObserver: SpyMO,
  });

  const seatObs = observed.find((x) => x.target === seatRoot);
  const bodyObs = observed.find((x) => x.target === doc.body);
  assert.ok(seatObs, 'MO must observe seatRoot when present');
  assert.equal(seatObs.opts.subtree, true);
  assert.equal(seatObs.opts.characterData, false, 'observer config must set characterData:false');
  assert.ok(bodyObs, 'MO must observe doc.body for portal mount only');
  assert.equal(bodyObs.opts.subtree, false, 'doc.body observer must stay shallow (subtree:false)');
  assert.ok(observed.some((x) => x.target === panel), 'External portal activePanel must also be observed when mounted outside seatRoot');

  let qsaOnNoise = 0;
  const origQsa = doc.querySelectorAll.bind(doc);
  doc.querySelectorAll = (sel) => { qsaOnNoise += 1; return origQsa(sel); };
  obsInst.cb([{ type: 'childList', target: streamChild }]);
  assert.equal(qsaOnNoise, 0, 'Noise mutation inside autoscroll-viewport must NOT run scan() even when activePanel is open');

  obsInst.cb([{ type: 'childList', target: trig }]);
  assert.ok(qsaOnNoise > 0, 'Mutation targeting trigger/menu must invoke scan()');

  doc.querySelectorAll = origQsa;
  agObs.stop();
});

test('Stage 1 (A): Static IMG single-pass offscreen pre-blur, blob: URL lifecycle, 200ms resize debounce & fallbacks', () => {
  const micaMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'mica-sampler.js'));
  const clock = createFakeClock(1000);
  const { doc } = createCanvasDom();
  doc.hidden = false;
  doc.hasFocus = () => true;
  const shells = mountFiveMicaShells(doc);

  let blobSeq = 0;
  const createdUrls = [];
  const revokedUrls = [];
  const filtersSeen = [];
  const bakeSizes = [];
  const winLs = new Map();
  let drawCount = 0;
  let canvasMode = 'blob';
  const origCreate = doc.createElement;
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      let curFilter = 'none';
      const origGetCtx = el.getContext;
      el.getContext = (kind, opts) => {
        const c = origGetCtx(kind, opts);
        if (!c) return c;
        Object.defineProperty(c, 'filter', { get: () => curFilter, set: (v) => { curFilter = String(v); filtersSeen.push(curFilter); } });
        const origDraw = c.drawImage.bind(c);
        c.drawImage = (src, ...rest) => {
          drawCount += 1;
          if (src && src.tagName === 'IMG') bakeSizes.push({ w: el.width, h: el.height });
          return origDraw(src, ...rest);
        };
        if (canvasMode === 'noimgdata') c.getImageData = undefined;
        return c;
      };
      el.toBlob = canvasMode === 'blob'
        ? (cb, mime) => { cb({ type: mime || 'image/webp', w: el.width, h: el.height }); }
        : undefined;
      el.toDataURL = (canvasMode === 'dataurl' || canvasMode === 'blob')
        ? (mime) => `data:${mime || 'image/png'};base64,AA==`
        : undefined;
    }
    return el;
  };

  let peekActive = false;
  let imgEl = { tagName: 'IMG', src: 'file:///a.jpg', currentSrc: 'file:///a.jpg', complete: true, naturalWidth: 1920, naturalHeight: 1080 };
  const fakeWin = {
    innerWidth: 1920, innerHeight: 1080,
    Date: { now: clock.getNow },
    URL: {
      createObjectURL: () => { const u = `blob:wp-mica-${++blobSeq}`; createdUrls.push(u); return u; },
      revokeObjectURL: (u) => { revokedUrls.push(u); },
    },
    addEventListener: (t, fn) => { if (!winLs.has(t)) winLs.set(t, new Set()); winLs.get(t).add(fn); },
    removeEventListener: (t, fn) => { winLs.get(t)?.delete(fn); },
  };
  const ctl = micaMod.createMicaSamplerController({
    win: fakeWin, doc,
    isDestroyed: () => false, isEnabled: () => true, isBrowserHoleActive: () => false,
    getActiveSlot: () => ({ vibe: 'static', advanced: {} }),
    getMediaEl: () => imgEl, getMediaTag: () => 'IMG', getRenderMode: () => 'http',
    getIsLivePaused: () => false, isLiveSceneWorkerMica: () => false,
    isPeekOrSplitActive: () => peekActive, isReducedMotion: () => false, isEcoMode: () => false,
    isStreamActive: () => false, getLastInputAt: () => ({ scrollAt: 0, keyAt: 0 }),
  });

  // Override global timers cleanly inside test via vm-free check of controller timers -> wait: mica-sampler uses global setTimeout, so wrap global setTimeout briefly
  const origSetT = globalThis.setTimeout, origClrT = globalThis.clearTimeout;
  const activeTimeouts = new Map();
  let tSeq = 1;
  globalThis.setTimeout = (fn, ms) => { const id = tSeq++; activeTimeouts.set(id, { fn, ms }); return id; };
  globalThis.clearTimeout = (id) => { activeTimeouts.delete(id); };
  try {
    ctl.syncMicaLoop();
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-mica'), '1', 'Static IMG must set data-ag-wp-mica="1"');
    assert.equal(doc.documentElement.style.getPropertyValue('--ag-wp-mica-top'), '', 'Static IMG Mica must never write html.style');
    assert.ok(filtersSeen.includes('blur(9px) saturate(108%)'), 'Offscreen bake canvas must set blur(9px) saturate(108%)');
    assert.ok(bakeSizes.length === 1 && bakeSizes[0].w <= 960 && bakeSizes[0].h <= 540, 'Bake canvas must cap <= 0.5x / 960x540');
    assert.equal(ctl.getStatusSlice(0).micaMode, 'static');
    assert.equal(activeTimeouts.size, 0, 'Static IMG must arm 0 periodic polling timers');
    for (const [el, prop] of [
      [shells.topEl, '--ag-wp-mica-top'], [shells.sideChild, '--ag-wp-mica-side'],
      [shells.auxChild, '--ag-wp-mica-aux'], [shells.inputEl, '--ag-wp-mica-input'], [shells.readEl, '--ag-wp-mica-read'],
    ]) {
      assert.match(el.style.getPropertyValue(prop), /^url\("blob:wp-mica-\d+"\)$/, `Shell ${prop} must receive blob URL`);
    }
    const drawAfterInit = drawCount;
    ctl.syncMicaLoop();
    assert.equal(drawCount, drawAfterInit, 'Repeated syncMicaLoop on unchanged IMG must do 0 re-bakes');

    // Resize debounce: 200ms single re-bake revoking prior 5 URLs
    fakeWin.innerWidth = 1440; fakeWin.innerHeight = 900;
    for (const fn of [...(winLs.get('resize') || [])]) fn({});
    assert.equal(drawCount, drawAfterInit, 'Resize event must debounce before baking');
    assert.equal(activeTimeouts.size, 1, 'Resize must arm single 200ms debounce timer');
    const resizeEntry = [...activeTimeouts.values()][0];
    assert.equal(resizeEntry.ms, 200, 'Resize debounce must be 200ms');
    activeTimeouts.clear();
    resizeEntry.fn();
    assert.ok(drawCount > drawAfterInit, '200ms resize debounce expiry must trigger single re-bake');
    assert.equal(revokedUrls.length, 5, 'Re-bake after resize must revoke previous 5 blob URLs');
    assert.equal(activeTimeouts.size, 0, 'Post-resize bake must leave 0 active timers');

    // Switch image -> revokes prior 5 URLs and bakes new URLs
    const drawBeforeSwitch = drawCount;
    imgEl = { tagName: 'IMG', src: 'file:///b.jpg', currentSrc: 'file:///b.jpg', complete: true, naturalWidth: 1280, naturalHeight: 720 };
    ctl.syncMicaLoop();
    assert.ok(drawCount > drawBeforeSwitch, 'Image switch must trigger single re-bake');
    assert.equal(revokedUrls.length, 10, 'Image switch must revoke previous 5 blob URLs');

    // setPeek(true) -> revokes all URLs, clears Mica; restore + stopMica(true) -> revokes remaining URLs
    peekActive = true;
    ctl.syncMicaLoop();
    assert.equal(doc.documentElement.getAttribute('data-ag-wp-mica'), null);
    assert.equal(revokedUrls.length, 15, 'setPeek(true) must revoke all active blob URLs');
    peekActive = false;
    ctl.syncMicaLoop();
    ctl.stopMica(true);
    assert.equal(revokedUrls.length, createdUrls.length, 'stopMica(true)/destroy() must revoke 100% of created blob URLs');

    // toDataURL fallback when toBlob missing
    canvasMode = 'dataurl';
    ctl.syncMicaLoop();
    assert.match(shells.topEl.style.getPropertyValue('--ag-wp-mica-top'), /^url\("data:image\/webp;base64,/, 'Must fall back to toDataURL when toBlob missing');
    ctl.stopMica(true);

    // Fake canvas with neither toBlob/toDataURL nor getImageData -> clean non-throwing noop fallback
    canvasMode = 'noimgdata';
    assert.equal(ctl.syncMicaLoop(), undefined);
    ctl.stopMica(true);
  } finally {
    globalThis.setTimeout = origSetT;
    globalThis.clearTimeout = origClrT;
  }
});

test('Stage 1 (A.1/A.2): TLP & maximized side panel Mica zero-blur + Composer +.08 opacity while floating glass stays intact', () => {
  const css = opticsCss.WALLPAPER_CSS;
  assert.ok(Buffer.byteLength(css, 'utf8') <= 94000 && Buffer.byteLength(css, 'utf8') < 95 * 1024, 'WALLPAPER_CSS must respect 94KB & 95KiB ceilings');

  const micaZeroBlurRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('[data-split-panes] [data-tiling-pane]') && r.includes('[data-side-panel-maximized] [data-side-panel-body]') && r.includes('backdrop-filter:none !important;'));
  assert.ok(micaZeroBlurRule, 'Mica zero-blur rule must include TLP and [data-side-panel-maximized] [data-side-panel-body]');

  const micaAuxRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('var(--ag-wp-mica-aux,none)') && r.includes('[data-split-panes] [data-tiling-pane]'));
  assert.ok(micaAuxRule, 'Mica aux background rule must expand to :is(AUX, TLP)');

  const micaCompRule = opticsSurfaces.SURFACE_CSS_RULES.find((r) => r.includes('var(--ag-wp-mica-input,none)') && r.includes('[data-testid="subagent-tab-composer"]>div.rounded-xl'));
  assert.ok(micaCompRule && micaCompRule.includes('min(.88,calc(var(--ag-wp-glass-input-a,.74) + .08))'), 'Mica composer rule must include subagent-tab-composer and raise opacity to + .08');

  const hdrRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('[data-main-content-header="true"]::before') && r.includes('blur(18px)'));
  assert.ok(hdrRule, 'HDR::before must preserve live blur(18px)');
  assert.ok(opticsSurfaces.SURFACE_CSS_RULES.some((r) => r.includes('[role="dialog"]') && r.includes('var(--ag-wp-glass-blur')), 'Dialog floating glass must remain preserved');
});

test('Stage 1 (B.1-B.3): 1800ms throttle, RGB+OKLCH dual deadband zero-write, and freeze zero reapplyCachedMicaNodes', () => {
  const micaMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'mica-sampler.js'));
  assert.equal(micaMod.MICA_MIN_INTERVAL_MS, 1800);
  assert.equal(micaMod.MICA_SCROLL_COOLDOWN_MS, 320);
  assert.equal(liveSceneMod.MICA_WORKER_INTERVAL_MS, 1800);
  assert.ok(liveSceneMod.LIVE_SCENE_WORKER_SRC.includes('mInt=1800'));

  const clock = createFakeClock(5000);
  const { doc } = createCanvasDom();
  doc.hidden = false; doc.hasFocus = () => true;
  const shells = mountFiveMicaShells(doc);
  let setPropCount = 0;
  let setAttrCount = 0;
  for (const node of [shells.topEl, shells.sideChild, shells.auxChild, shells.inputEl, shells.readEl]) {
    const origSP = node.style.setProperty.bind(node.style);
    node.style.setProperty = (k, v) => { setPropCount += 1; return origSP(k, v); };
  }
  const origSetAttr = doc.documentElement.setAttribute.bind(doc.documentElement);
  doc.documentElement.setAttribute = (k, v) => { if (k === 'data-ag-wp-mica') setAttrCount += 1; return origSetAttr(k, v); };

  const rgba = new Uint8ClampedArray(30 * 17 * 4);
  const fill = (r, g, b) => {
    for (let i = 0; i < rgba.length; i += 4) { rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255; }
  };

  let busyFlag = false;
  const vid = doc.createElement('video');
  vid.readyState = 4; vid.paused = false;
  const fakeWin = { Date: { now: clock.getNow }, __agDomBus: { isBusy: () => busyFlag, isStreaming: () => false } };
  const ctl = micaMod.createMicaSamplerController({
    win: fakeWin, doc,
    isDestroyed: () => false, isEnabled: () => true, isBrowserHoleActive: () => false,
    getActiveSlot: () => ({ vibe: 'ambient', advanced: {} }),
    getMediaEl: () => vid, getMediaTag: () => 'VIDEO', getRenderMode: () => 'http',
    getIsLivePaused: () => false, isLiveSceneWorkerMica: () => false,
    isPeekOrSplitActive: () => false, isReducedMotion: () => false, isEcoMode: () => false,
    isStreamActive: () => false, getLastInputAt: () => ({ scrollAt: 0, keyAt: 0 }),
  });

  fill(100, 120, 140);
  assert.equal(ctl.applyMicaRgba(rgba, 30, 17), true);
  const snapshot0 = ctl.getLastCommittedRgbs();
  const writes0 = setPropCount, attr0 = setAttrCount;

  // Dual deadband hit: hypot(4,3,3)=5.83 < 10 && oklabDeltaE < 0.025 -> 0 DOM writes, 0 lastCommittedRgbs mutation
  fill(104, 123, 143);
  assert.equal(ctl.applyMicaRgba(rgba, 30, 17), false, 'Dual deadband hit must return false');
  assert.equal(setPropCount, writes0, 'Deadband hit must perform 0 style.setProperty');
  assert.equal(setAttrCount, attr0, 'Deadband hit must perform 0 setAttribute');
  assert.deepEqual(ctl.getLastCommittedRgbs(), snapshot0, 'Deadband hit must leave lastCommittedRgbs completely untouched');

  // EMA advances first; gradual +12 drift keeps accumulating until smoothed EMA crosses deadband >= 10
  fill(112, 120, 140);
  let stepped = false;
  for (let tick = 0; tick < 8; tick += 1) {
    if (ctl.applyMicaRgba(rgba, 30, 17)) { stepped = true; break; }
  }
  assert.equal(stepped, true, 'Repeated smoothed EMA progression must cross deadband without stalling');
  assert.ok(setPropCount > writes0);

  // Freeze suppression via __agDomBus.isBusy / data-ag-perf-busy="1": 0 reapplyCachedMicaNodes on detached/remounted shell
  shells.inputEl.remove();
  const newInput = doc.createElement('div');
  newInput.className = 'surface-composer-card';
  doc.body.appendChild(newInput);
  busyFlag = true;
  const writesBeforeFreeze = setPropCount;
  fill(220, 40, 40);
  assert.equal(ctl.applyExternalMicaPixels(rgba, 30, 17), false, 'isBusy freeze must skip applyExternalMicaPixels');
  assert.equal(setPropCount, writesBeforeFreeze, 'Freeze must cause 0 style.setProperty writes');
  assert.equal(newInput.style.getPropertyValue('--ag-wp-mica-input'), '', 'Freeze must NOT reapplyCachedMicaNodes onto new nodes');

  busyFlag = false;
  doc.documentElement.setAttribute('data-ag-perf-busy', '1');
  assert.equal(ctl.onRvfcTick(10000), true);
  assert.equal(setPropCount, writesBeforeFreeze, 'data-ag-perf-busy="1" must suppress rVFC Mica sampling');

  doc.documentElement.removeAttribute('data-ag-perf-busy');
  assert.equal(ctl.applyExternalMicaPixels(rgba, 30, 17), true, 'Unfrozen applyExternalMicaPixels must resume and write');
  assert.ok(newInput.style.getPropertyValue('--ag-wp-mica-input').includes('linear-gradient'));
  ctl.stopMica(true);
});

test('Stage 1 (B.4): 3-tier --ag-wp-* scope sinking & paletteSig dirty cache avoid :root/html.style churn', () => {
  const color = require(path.join(ROOT, 'vendor', 'wallpaper', 'optics-color.js'));
  const dnaMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'optics-dna.js'));
  const { doc } = createCanvasDom();
  const html = doc.documentElement;
  const rootEl = doc.createElement('div'); rootEl.id = 'ag-prism-wallpaper-root';
  const dimEl = doc.createElement('div'); dimEl.className = 'ag-prism-wp-dim';
  rootEl.appendChild(dimEl);
  const stageEl = doc.createElement('div'); stageEl.className = 'ag-prism-wp-stage';
  const mediaEl = doc.createElement('img'); mediaEl.className = 'ag-prism-wp-media';
  const shellEl = doc.createElement('div'); shellEl.className = 'agy-shell';
  const convSeatEl = doc.createElement('div'); convSeatEl.setAttribute('data-ag-cs-conv-seat', '1');
  const plaqueEl = doc.createElement('div'); plaqueEl.id = 'ag-prism-wp-plaque';
  const curtainEl = doc.createElement('div'); curtainEl.id = 'ag-prism-wp-split-curtain';
  shellEl.appendChild(convSeatEl);
  doc.body.appendChild(rootEl); doc.body.appendChild(shellEl); doc.body.appendChild(plaqueEl); doc.body.appendChild(curtainEl);

  let styleWriteCount = 0;
  const origHeadAppend = doc.head.appendChild.bind(doc.head);
  doc.head.appendChild = (el) => {
    if (el && el.id === 'ag-prism-wp-vars-css') {
      let txt = el.textContent || '';
      Object.defineProperty(el, 'textContent', {
        get: () => txt,
        set: (v) => { txt = String(v); styleWriteCount += 1; },
        configurable: true,
      });
    }
    return origHeadAppend(el);
  };

  const sb = {
    window: { document: doc, innerWidth: 1440, innerHeight: 900, dispatchEvent() {}, addEventListener() {}, removeEventListener() {} },
    globalThis: null, document: doc,
    Float32Array, Float64Array, Int32Array, Uint8Array, Uint8ClampedArray,
    Math, Date, JSON, Map, Set, Array, Object, String, Number, Boolean, RegExp, WeakMap,
  };
  sb.globalThis = sb;
  for (const rel of [
    'optics-color.js', 'optics-vision.js', 'optics-dna.js', 'optics-tokens.js',
    'optics-css-stages.js', 'optics-css-theater.js', 'optics-css-surfaces.js', 'optics-css-secondary.js',
    'optics-css.js', 'living-stage.js', 'runtime-curator.js', 'optics-vars-applier.js', 'runtime-dom.js',
  ]) {
    vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'vendor', 'wallpaper', rel), 'utf8'), sb, { filename: rel });
  }

  const px = new Uint8ClampedArray(64 * 36 * 4);
  for (let i = 0; i < px.length; i += 4) { px[i] = 60; px[i + 1] = 110; px[i + 2] = 210; px[i + 3] = 255; }
  const dna = dnaMod.analyzeArtworkDna(px, 64, 36, { isLight: false });
  let slot = { stage: 'aperture', directorMood: 'focus', exposure: 0.45, blurPx: 4, fit: 'cover', vibe: 'ambient', advanced: {} };
  let lm = { scene: 'conv', narrow: false, colLeft: 260, colRight: 1180, colWidth: 920, seatWidth: 1180, apL: 280, apT: 60, apR: 20, apB: 20, apW: 880, apH: 760, sbApT: 12, sbApB: 12, sbApH: 700, plaqueLeft: 276 };
  const rt = {
    destroyed: false, peekActive: false, splitActive: true, splitPct: 48, varsCssText: '', lastPaletteSig: '',
    focalPoint: { fx: 0.5, fy: 0.42 }, rootEl, stageEl, mediaEl, dimEl, splitCurtainEl: curtainEl,
    state: { enabled: true, _hasV2: true, adaptiveTint: true }, dnaData: dna, paletteData: dna,
    layoutMetrics: lm,
    curator: {
      getThemeProfile: () => color.DEFAULT_THEME_PROFILES['obsidian-dark'],
      getActiveSlot: () => slot,
      detectHostThemeMeta: () => ({ palette: 'obsidian', motion: 'standard' }),
      getCurrentMediaKey: () => 'local:test',
      isMediaCustomized: () => false,
    },
    homePlaque: { sync() {}, unmount() {}, syncVisibilityOnly() {} },
    livingStage: { syncTheaterAct() {}, syncMicaLoop() {}, stopMica() {}, teardownAll() {} },
  };
  const dom = sb.__agPrismWpRuntimeDom.createRuntimeDomHelpers({
    win: sb.window, doc, bridge: {}, rt, notify() {}, getProceduralMod: () => null,
    isBrowserHoleActive: () => false, shouldPauseDynamic: () => false,
  });

  dom.applyCssVars({ forceSync: true });

  // 1) html.style keeps only --ag-wp-glass-* (0 stage/conv/plaque/workbench leakage)
  for (const forbidden of [
    '--ag-wp-dim-alpha', '--ag-wp-focal-x', '--ag-wp-zone-top-a',
    '--ag-prism-wp-media-opacity', '--ag-prism-wp-obj-pos', '--ag-prism-wp-col-left',
    '--ag-prism-wp-melt-bg', '--ag-prism-wp-plaque-left', '--ag-prism-wp-split-x',
    '--ag-prism-wp-l2', '--ag-prism-wp-border', '--ag-prism-wp-reading-alpha',
  ]) {
    assert.equal(html.style.getPropertyValue(forbidden), '', `html.style must NOT carry sunk var ${forbidden}`);
  }
  assert.ok(html.style.getPropertyValue('--ag-wp-glass-top-a').length > 0, 'html.style must retain --ag-wp-glass-* for floating portals');

  // 2) :root vars stylesheet holds only palette tokens
  const varsCss = doc.getElementById('ag-prism-wp-vars-css')?.textContent || '';
  assert.ok(varsCss.includes('--ag-wp-prism-0:') && varsCss.includes('--ag-wp-titlebar-overlay-fg:'));
  assert.equal(varsCss.includes('--ag-wp-zone-top-a'), false);
  assert.equal(varsCss.includes('--ag-wp-focal-x'), false);

  // 3) Stage / Conv / Plaque / Shell receive their scoped tokens
  assert.ok(rootEl.style.getPropertyValue('--ag-prism-wp-media-opacity').length > 0);
  assert.ok(rootEl.style.getPropertyValue('--ag-wp-focal-x').length > 0);
  assert.ok(dimEl.style.getPropertyValue('--ag-wp-dim-alpha').length > 0);
  assert.equal(convSeatEl.style.getPropertyValue('--ag-prism-wp-col-left'), '260.0px');
  assert.equal(convSeatEl.style.getPropertyValue('--ag-prism-wp-ap-l'), '280px');
  assert.ok(convSeatEl.style.getPropertyValue('--ag-prism-wp-melt-bg').length > 0);
  assert.equal(plaqueEl.style.getPropertyValue('--ag-prism-wp-plaque-left'), '276px');
  assert.equal(shellEl.style.getPropertyValue('--ag-prism-wp-split-x'), '48.00%');
  assert.equal(curtainEl.style.getPropertyValue('--ag-prism-wp-split-x'), '48.00%');

  // 4) paletteSig dirty cache skips rewriting :root <style> when layout/split/fit/blur change with same palette
  const writesAfterInit = styleWriteCount;
  slot = { ...slot, blurPx: 8, fit: 'contain' };
  lm = { ...lm, colLeft: 320, colWidth: 860, plaqueLeft: 336 };
  rt.layoutMetrics = lm;
  rt.splitPct = 62;
  dom.applyCssVars({ forceSync: true });
  assert.equal(styleWriteCount, writesAfterInit, 'paletteSig dirty cache must avoid rewriting #ag-prism-wp-vars-css when palette/overlay unchanged');
  assert.equal(convSeatEl.style.getPropertyValue('--ag-prism-wp-col-left'), '320.0px');
  assert.equal(plaqueEl.style.getPropertyValue('--ag-prism-wp-plaque-left'), '336px');
  assert.equal(shellEl.style.getPropertyValue('--ag-prism-wp-split-x'), '62.00%');

  // Changing exposure alters titlebar-overlay-bg -> invalidates paletteSig and updates :root <style> once
  slot = { ...slot, exposure: 0.75 };
  dom.applyCssVars({ forceSync: true });
  assert.equal(styleWriteCount, writesAfterInit + 1, 'Exposure change affecting overlay bg must update #ag-prism-wp-vars-css');
});

test('Codex P2-6/P2-7/P2-9/P2-10/P2-11 回归: toBlob 取消零泄漏+5区隔离、EMA 渐变收敛、最大化侧栏 Mica、calc 空格与 :root 分割线', () => {
  // 1) P2-6 + P2-7: 静态图异步 toBlob 中途取消零泄漏 & WebP->PNG 5 区画布严格隔离
  const micaMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'mica-sampler.js'));
  const clock = createFakeClock(7000);
  const { doc } = createCanvasDom();
  doc.hidden = false; doc.hasFocus = () => true;
  const shells = mountFiveMicaShells(doc);
  let urlSeq = 0;
  const createdUrls = [];
  const revokedUrls = [];
  const pendingToBlobs = [];
  const zoneDrawMarkers = new Map();
  let zoneTagSeq = 0;
  let imgEl = { tagName: 'IMG', src: 'file:///scene-a.jpg', currentSrc: 'file:///scene-a.jpg', complete: true, naturalWidth: 1600, naturalHeight: 900 };
  let mode = 'webp-null-png';
  const origCE = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCE(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      const myId = ++zoneTagSeq;
      const origCtxFn = el.getContext;
      el.getContext = (k, o) => {
        const c = origCtxFn(k, o);
        if (!c) return c;
        const origDraw = c.drawImage.bind(c);
        c.drawImage = (src, sx, sy, sw, sh, ...rest) => {
          if (src && src.tagName !== 'IMG') zoneDrawMarkers.set(myId, { id: myId, sx, sy, sw, sh, el });
          return origDraw(src, sx, sy, sw, sh, ...rest);
        };
        return c;
      };
      el.toBlob = (cb, mime) => {
        pendingToBlobs.push({
          mime, el, marker: zoneDrawMarkers.get(myId) || null,
          fire(blobArg) {
            if (blobArg !== undefined) cb(blobArg);
            else if (mode === 'webp-null-png' && mime === 'image/webp') cb(null);
            else cb({ type: mime, zoneId: myId, sx: zoneDrawMarkers.get(myId)?.sx });
          },
        });
      };
    }
    return el;
  };
  const fakeWin = {
    innerWidth: 1600, innerHeight: 900, Date: { now: clock.getNow },
    setTimeout: clock.setTimer, clearTimeout: clock.clearTimer,
    URL: {
      createObjectURL: (blob) => { const u = `blob:z-${++urlSeq}-${blob.zoneId}-${blob.sx}`; createdUrls.push(u); return u; },
      revokeObjectURL: (u) => revokedUrls.push(u),
    },
    addEventListener() {}, removeEventListener() {},
  };
  const ctl = micaMod.createMicaSamplerController({
    win: fakeWin, doc, isDestroyed: () => false, isEnabled: () => true, isBrowserHoleActive: () => false,
    getActiveSlot: () => ({ vibe: 'static', advanced: {} }), getMediaEl: () => imgEl, getMediaTag: () => 'IMG',
    getRenderMode: () => 'http', getIsLivePaused: () => false, isLiveSceneWorkerMica: () => false,
    isPeekOrSplitActive: () => false, isReducedMotion: () => false, isEcoMode: () => false,
    isStreamActive: () => false, getLastInputAt: () => ({ scrollAt: 0, keyAt: 0 }),
  });

  try {
    // 1a) Asynchronous WebP->PNG fallback keeps 5 distinct per-zone canvases
    ctl.syncMicaLoop();
    assert.equal(pendingToBlobs.length, 5);
    const distinctCanvases = new Set(pendingToBlobs.map((p) => p.el));
    assert.equal(distinctCanvases.size, 5, 'Each of 5 Mica zones must own an independent canvas so PNG fallback never overwrites prior zones');
    while (pendingToBlobs.length > 0) pendingToBlobs.shift().fire();
    const topVal = shells.topEl.style.getPropertyValue('--ag-wp-mica-top');
    const readVal = shells.readEl.style.getPropertyValue('--ag-wp-mica-read');
    assert.notEqual(topVal, readVal, 'Zone 0 and Zone 4 must produce distinct blob URLs after PNG fallback');
    for (const el of distinctCanvases) assert.equal(el.width, 0, 'Completed zone canvas must zero width');

    // 1b) Mid-flight cancel revokes already-created tempUrls immediately and leaks 0 late callbacks
    imgEl = { tagName: 'IMG', src: 'file:///scene-b.jpg', currentSrc: 'file:///scene-b.jpg', complete: true, naturalWidth: 1600, naturalHeight: 900 };
    ctl.syncMicaLoop();
    assert.equal(pendingToBlobs.length, 5);
    pendingToBlobs.shift().fire({ type: 'image/webp', zoneId: 101, sx: 1 });
    pendingToBlobs.shift().fire({ type: 'image/webp', zoneId: 102, sx: 2 });
    const beforeCancelRevoked = revokedUrls.length;
    ctl.stopMica(true);
    assert.ok(revokedUrls.length >= beforeCancelRevoked + 2, 'Cancelling mid-bake must immediately revoke in-flight tempUrls');
    while (pendingToBlobs.length > 0) pendingToBlobs.shift().fire({ type: 'image/webp', zoneId: 109, sx: 9 });
    assert.equal(revokedUrls.length, createdUrls.length, 'Cancelled late callbacks must leak 0 blob URLs');
  } finally {
    ctl.stopMica(true);
  }

  // 2) P2-9: living-stage Ambilight + mica-sampler 推进 EMA 后再比死区，稳态渐变持续收敛不锁死
  const { doc: ambDoc } = createCanvasDom();
  ambDoc.hidden = false; ambDoc.hasFocus = () => true;
  const rootEl = ambDoc.createElement('div');
  rootEl.id = 'ag-prism-wallpaper-root';
  ambDoc.body.appendChild(rootEl);
  let sampleRgb = [20, 20, 20];
  let rvfcCb = null;
  let rvfcSeq = 0;
  const vid2 = ambDoc.createElement('video');
  vid2.readyState = 4; vid2.paused = false;
  vid2.requestVideoFrameCallback = (cb) => { rvfcCb = cb; return ++rvfcSeq; };
  vid2.cancelVideoFrameCallback = () => { rvfcCb = null; };
  const origAmbCe = ambDoc.createElement.bind(ambDoc);
  ambDoc.createElement = (tag) => {
    const el = origAmbCe(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      const origGc = el.getContext;
      el.getContext = (k, o) => {
        const c = origGc(k, o);
        if (c) c.getImageData = (_x, _y, w, h) => {
          const d = new Uint8ClampedArray(w * h * 4);
          for (let i = 0; i < d.length; i += 4) { d[i] = sampleRgb[0]; d[i + 1] = sampleRgb[1]; d[i + 2] = sampleRgb[2]; d[i + 3] = 255; }
          return { width: w, height: h, data: d };
        };
        return c;
      };
    }
    return el;
  };
  const livingCtl = livingStageMod.createLivingStageController({
    win: { document: ambDoc, Date: { now: clock.getNow }, setTimeout: clock.setTimer, clearTimeout: clock.clearTimer },
    doc: ambDoc, markNoTrOwned: (e) => e,
    isDestroyed: () => false, isEnabled: () => true, isBrowserHoleActive: () => false,
    shouldPauseDynamic: () => false, getActiveSlot: () => ({ vibe: 'ambient', advanced: {} }),
    getThemeProfile: () => ({ isLight: false, accentRgb: [91, 137, 214] }),
    getLayoutMetrics: () => ({ scene: 'conv' }),
    getMediaEl: () => vid2, getMediaTag: () => 'VIDEO', getRenderMode: () => 'http',
    getRootEl: () => rootEl, getAmbientEl: () => null, isPeekOrSplitActive: () => false,
    readAgentSignals: () => ({ phase: 'idle' }), onReapplyVars: () => {}, onCuratorSync: () => {},
  });
  try {
    clock.advance(2000);
    livingCtl.syncAmbilightLoop();
    assert.equal(typeof rvfcCb, 'function', 'rVFC callback must be scheduled synchronously');
    rvfcCb(clock.getNow());
    assert.equal(rootEl.style.getPropertyValue('--ag-prism-wp-amb-rgb'), '20,20,20');
    sampleRgb = [200, 200, 200];
    // Simulate subsequent frames (>= 1800ms RVFC_MIN_INTERVAL_MS) under steady target 200 -> MUST keep converging, NEVER stall!
    clock.advance(1900);
    rvfcCb(clock.getNow());
    const rgbStep1 = rootEl.style.getPropertyValue('--ag-prism-wp-amb-rgb').split(',').map(Number)[0];
    clock.advance(1900);
    rvfcCb(clock.getNow());
    const rgbStep2 = rootEl.style.getPropertyValue('--ag-prism-wp-amb-rgb').split(',').map(Number)[0];
    assert.ok(rgbStep1 > 40 && rgbStep2 > rgbStep1 + 15, `EMA must continue converging cleanly toward steady target (${rgbStep1} -> ${rgbStep2})`);
  } finally {
    livingCtl.teardownAll(true);
  }

  // 3) Issue #350: 最大化侧栏解耦 AUX Mica 防止切换重采样闪烁，首页卡解耦 input Mica，并保留全部 CSS calc(+ ) 空格
  assert.equal(micaMod.MICA_SHELL_SELS[2].includes('[data-side-panel-maximized]'), false, 'MICA_SHELL_SELS[2] must exclude maximized side panel to avoid union-crop resample flicker');
  assert.equal(micaMod.MICA_SHELL_SELS[3].includes('.ag-cs-home-panel'), false, 'MICA_SHELL_SELS[3] must exclude .ag-cs-home-panel so Home card never shares squished input crop');
  const maxOpaqueRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('[data-side-panel-maximized] [data-side-panel-body]{background:rgba(') && r.includes('max(.92,min(.96,'));
  assert.ok(maxOpaqueRule, 'Maximized side panel must use high-opacity (0.92..0.96) backdrop without var(--ag-wp-mica-aux)');
  const calcMatches = opticsCss.WALLPAPER_CSS.match(/calc\([^)]+\)/g) || [];
  for (const expr of calcMatches) {
    assert.equal(/\S\+\S|\+\S|\S\+/.test(expr), false, `CSS calc binary + must preserve spaces on both sides: ${expr}`);
  }
});

test('Issue #350 (Bug 1 & Bug 2): Home panel Mica decoupling, maximized side panel anti-bleed/anti-flicker, and Eco zero-blur', () => {
  const micaMod = require(path.join(ROOT, 'vendor', 'wallpaper', 'mica-sampler.js'));

  // 1) CSS contracts: .ag-cs-home-panel keeps frosted glass in default wallpaper (0 --ag-wp-mica-input), still downgrades to zero-blur in Eco
  const micaZeroBlurRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('[data-split-panes] [data-tiling-pane]') && r.includes('backdrop-filter:none !important;'));
  assert.ok(micaZeroBlurRule && !micaZeroBlurRule.includes('.ag-cs-home-panel'), 'WP_MICA_ALL zero-blur/100%-stretch rule must exclude .ag-cs-home-panel');
  const micaInputRule = opticsSurfaces.SURFACE_CSS_RULES.find((r) => r.includes('var(--ag-wp-mica-input,none)'));
  assert.ok(micaInputRule && !micaInputRule.includes('.ag-cs-home-panel'), 'WP_MICA_D --ag-wp-mica-input rule must exclude .ag-cs-home-panel');
  assert.ok(
    opticsCss.WALLPAPER_CSS.includes('.ag-cs-home-panel{background:rgba(var(--ag-wp-glass-rgb,22,26,36),var(--ag-wp-glass-aux-a,.72))!important;backdrop-filter:var(--ag-wp-glass-flt,blur('),
    '.ag-cs-home-panel must retain undistorted frosted-glass surface in default wallpaper mode'
  );
  const ecoZeroBlurRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('[data-ag-cs-perf-mode="performance"]') && r.includes('.ag-cs-home-panel') && r.includes('backdrop-filter:none !important;'));
  assert.ok(ecoZeroBlurRule && ecoZeroBlurRule.includes('[data-side-panel-maximized] [data-side-panel-body]'), 'Eco/motion="off" zero-blur guardrail must cover both .ag-cs-home-panel and maximized side panel');

  // 2) Maximized side panel anti-bleed opacity (>= 0.92..0.96, zero-blur in Mica via WP_MICA_ALL) + AUX 0 transition:background flicker
  const auxStructRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('[data-testid="aux-pane-split"]>div:last-child{border-left:1px solid'));
  assert.ok(auxStructRule && !auxStructRule.includes('transition:background'), 'AUX structural rule must not animate transition:background on maximize/restore toggle');
  const maxNonMicaRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('[data-side-panel-maximized] [data-side-panel-body]{background:rgba('));
  assert.ok(maxNonMicaRule && maxNonMicaRule.includes('max(.92,min(.96,'), 'Maximized side panel must enforce >=0.92..0.96 backdrop opacity to prevent bleed-through');
  const micaAuxRule = opticsStages.STAGE_CSS_RULES.find((r) => r.includes('var(--ag-wp-mica-aux,none)'));
  assert.ok(micaAuxRule && !micaAuxRule.includes('[data-side-panel-maximized]'), 'Mica AUX crop rule must never apply --ag-wp-mica-aux onto maximized side panel');

  // 3) Runtime static IMG bake: Home screen with BOTH .surface-composer-card and .ag-cs-home-panel + maximized side panel
  const { doc } = createCanvasDom();
  doc.hidden = false; doc.hasFocus = () => true;
  const shells = mountFiveMicaShells(doc);
  const homePanel = doc.createElement('section');
  homePanel.className = 'ag-cs-home-panel';
  homePanel.getBoundingClientRect = () => ({ left: 260, top: 96, right: 780, bottom: 520, width: 520, height: 424 });
  shells.inputEl.getBoundingClientRect = () => ({ left: 260, top: 760, right: 1028, bottom: 860, width: 768, height: 100 });
  shells.auxChild.getBoundingClientRect = () => ({ left: 1500, top: 30, right: 1920, bottom: 1080, width: 420, height: 1050 });
  const maxWrap = doc.createElement('div');
  maxWrap.setAttribute('data-side-panel-maximized', 'true');
  const maxBody = doc.createElement('div');
  maxBody.setAttribute('data-side-panel-body', 'true');
  maxBody.getBoundingClientRect = () => ({ left: 0, top: 30, right: 1920, bottom: 1080, width: 1920, height: 1050 });
  maxWrap.appendChild(maxBody);
  doc.body.appendChild(homePanel);
  doc.body.appendChild(maxWrap);

  const origCreateEl = doc.createElement.bind(doc);
  const zoneCropSizes = [];
  let blobSeq = 0;
  doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (tag === 'canvas') {
      el.toBlob = (cb, mime) => { zoneCropSizes.push({ w: el.width, h: el.height }); cb({ type: mime || 'image/webp' }); };
    }
    return el;
  };
  const fakeWin = {
    innerWidth: 1920, innerHeight: 1080,
    Date: { now: () => 5000 },
    URL: { createObjectURL: () => `blob:mica-350-${++blobSeq}`, revokeObjectURL: () => {} },
    addEventListener: () => {}, removeEventListener: () => {},
  };
  const imgEl = { tagName: 'IMG', src: 'file:///home.jpg', currentSrc: 'file:///home.jpg', complete: true, naturalWidth: 1920, naturalHeight: 1080 };
  const ctl = micaMod.createMicaSamplerController({
    win: fakeWin, doc,
    isDestroyed: () => false, isEnabled: () => true, isBrowserHoleActive: () => false,
    getActiveSlot: () => ({ vibe: 'static', advanced: {} }),
    getMediaEl: () => imgEl, getMediaTag: () => 'IMG', getRenderMode: () => 'http',
    getIsLivePaused: () => false, isLiveSceneWorkerMica: () => false,
    isPeekOrSplitActive: () => false, isReducedMotion: () => false, isEcoMode: () => false,
    isStreamActive: () => false, getLastInputAt: () => ({ scrollAt: 0, keyAt: 0 }),
  });
  try {
    ctl.syncMicaLoop();
    assert.equal(homePanel.style.getPropertyValue('--ag-wp-mica-input'), '', '.ag-cs-home-panel must NEVER receive --ag-wp-mica-input');
    assert.match(shells.inputEl.style.getPropertyValue('--ag-wp-mica-input'), /^url\("blob:mica-350-\d+"\)$/, 'Composer card still receives its own crisp --ag-wp-mica-input');
    assert.equal(maxBody.style.getPropertyValue('--ag-wp-mica-aux'), '', 'Maximized side panel body must NEVER receive --ag-wp-mica-aux');
    assert.match(shells.auxChild.style.getPropertyValue('--ag-wp-mica-aux'), /^url\("blob:mica-350-\d+"\)$/, 'Normal AUX pane still receives its crisp --ag-wp-mica-aux');
    // At scale=0.5 (960x540), composer crop height must stay ~50px (100*0.5), NOT stretched to union height ~382px ((860-96)*0.5)
    assert.ok(zoneCropSizes[3] && zoneCropSizes[3].h <= 60, `Composer crop height must match composer only (~50px), not union with home panel (got ${zoneCropSizes[3]?.h})`);
    // At scale=0.5, AUX crop width must stay ~210px (420*0.5), NOT stretched to full viewport 960px by maximized side panel
    assert.ok(zoneCropSizes[2] && zoneCropSizes[2].w <= 240, `AUX crop width must match AUX pane only (~210px), not union with maximized side panel (got ${zoneCropSizes[2]?.w})`);
  } finally {
    ctl.stopMica(true);
  }
});
