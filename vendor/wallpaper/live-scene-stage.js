// Obsidian Prism - Ch7 L1 WebCodecs Live Scene Stage Controller
(function (root) {
  'use strict';
  const G = root || (typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
  if (!G) return;

  const HEADER_BYTES = 10;
  const FRAME_TYPE_VIDEO = 0x01;
  const BACKOFF_MS = [300, 600, 1200, 2400, 5000];
  const MOUSE_THROTTLE_MS = 8;
  const COVER_FADE_MS = 260;
  const HOT_SWITCH_GUARD_MS = 2500;
  const INTERACTION_HOLD_MS = 200;
  const MICA_WORKER_INTERVAL_MS = 1800;
  const DEFAULT_BASE_FPS = 30;
  const DEFAULT_THROTTLE_FPS = 12;
  const MAX_SCENE_CANVAS_W = 1280;
  const MAX_SCENE_CANVAS_H = 720;
  const CODEC_PRIMARY = 'avc1.42E01F';
  const CODEC_FALLBACK = 'avc1.640028';
  const NO_TR_ATTRS = [['translate', 'no'], ['data-no-translate', 'true'], ['data-ag-localization-skip', 'true'], ['data-agy-no-translate', 'true'], ['data-antigravity-zh-skip', '1'], ['data-ag-no-i18n', ''], ['data-agi18n-ignore', 'true'], ['data-ag-owned', '1']];

  const isFn = (v) => typeof v === 'function';
  const clamp01 = (n) => { const x = Number(n); return Number.isFinite(x) ? (x < 0 ? 0 : x > 1 ? 1 : x) : 0.5; };
  const readStyleProp = (st, camel, kebab) => st?.[camel] || st?.getPropertyValue?.(kebab) || '';

  function parsePosAxis(tok, defP) {
    if (!tok) return { p: defP, l: 0 };
    const s = String(tok).trim().toLowerCase();
    if (s === 'left' || s === 'top') return { p: 0, l: 0 };
    if (s === 'center') return { p: 0.5, l: 0 };
    if (s === 'right' || s === 'bottom') return { p: 1, l: 0 };
    if (s.startsWith('calc(') && s.endsWith(')')) {
      let p = 0, l = 0, m;
      const body = s.slice(5, -1).replace(/\s+/g, '').replace(/\+-/g, '-').replace(/--/g, '+');
      const re = /([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(%|px)?/gi;
      while ((m = re.exec(body)) !== null) {
        if (!m[0]) break;
        const v = Number(m[1]);
        if (Number.isFinite(v)) { if (m[2] === '%') p += v / 100; else l += v; }
      }
      return { p, l };
    }
    const pm = /^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)(%|px)?$/i.exec(s);
    if (!pm) return { p: defP, l: 0 };
    const v = Number(pm[1]);
    return !Number.isFinite(v) ? { p: defP, l: 0 } : (pm[2] === '%' ? { p: v / 100, l: 0 } : { p: 0, l: v });
  }

  function parseObjectPosition(rawPos) {
    const str = typeof rawPos === 'string' ? rawPos.trim() : '';
    if (!str) return { px: 0.5, lx: 0, py: 0.5, ly: 0 };
    const tokens = [];
    let cur = '', depth = 0;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '(') depth += 1;
      else if (ch === ')' && depth > 0) depth -= 1;
      if (depth === 0 && /\s/.test(ch)) { if (cur) { tokens.push(cur); cur = ''; } } else cur += ch;
    }
    if (cur) tokens.push(cur);
    let t0 = tokens[0] || '', t1 = tokens[1] || '';
    if (tokens.length === 1 && /^(?:top|bottom)$/i.test(t0)) { t1 = t0; t0 = 'center'; }
    else if (tokens.length >= 2 && /^(?:top|bottom)$/i.test(t0) && /^(?:left|right)$/i.test(t1)) { const tmp = t0; t0 = t1; t1 = tmp; }
    const ax = parsePosAxis(t0, 0.5), ay = parsePosAxis(t1, 0.5);
    return { px: ax.p, lx: ax.l, py: ay.p, ly: ay.l };
  }

  function resolveCanvasRect(rect, canvasEl, wOverride) {
    let bw = rect ? (Number.isFinite(Number(rect.width)) ? Number(rect.width) : (Number(rect.right) - Number(rect.left))) : 0;
    let bh = rect ? (Number.isFinite(Number(rect.height)) ? Number(rect.height) : (Number(rect.bottom) - Number(rect.top))) : 0;
    if (Number.isFinite(bw) && Number.isFinite(bh) && bw > 0 && bh > 0) {
      return { left: Number(rect?.left) || 0, top: Number(rect?.top) || 0, width: bw, height: bh };
    }
    const w = wOverride || canvasEl?.ownerDocument?.defaultView || (typeof window !== 'undefined' ? window : G);
    bw = Number(w?.innerWidth) || 0; bh = Number(w?.innerHeight) || 0;
    return (Number.isFinite(bw) && Number.isFinite(bh) && bw > 0 && bh > 0) ? { left: 0, top: 0, width: bw, height: bh } : null;
  }

  function mapClientPointToSceneNormalized(clientX, clientY, canvasEl, srcWidth, srcHeight, geomOverride) {
    const g = geomOverride && typeof geomOverride === 'object' ? geomOverride : null;
    const box = resolveCanvasRect(g?.rect || canvasEl?.getBoundingClientRect?.(), canvasEl, null);
    if (!box) return { nx: 0.5, ny: 0.5 };
    const lx = Number(clientX) - box.left, ly = Number(clientY) - box.top;
    const sw = Number(srcWidth) > 0 ? Number(srcWidth) : (Number(canvasEl?.width) || 0);
    const sh = Number(srcHeight) > 0 ? Number(srcHeight) : (Number(canvasEl?.height) || 0);
    if (sw <= 0 || sh <= 0) return { nx: clamp01(lx / box.width), ny: clamp01(ly / box.height) };
    const st = g?.style || canvasEl?.ownerDocument?.defaultView?.getComputedStyle?.(canvasEl) || G?.getComputedStyle?.(canvasEl) || canvasEl?.style || {};
    const fit = String(g?.objectFit || readStyleProp(st, 'objectFit', 'object-fit') || 'cover').trim().toLowerCase();
    const pos = g?.pos || parseObjectPosition(g?.objectPosition || readStyleProp(st, 'objectPosition', 'object-position') || '50% 50%');
    let renW = box.width, renH = box.height;
    if (fit === 'contain') { const s = Math.min(box.width / sw, box.height / sh); renW = sw * s; renH = sh * s; }
    else if (fit === 'none') { renW = sw; renH = sh; }
    else if (fit === 'scale-down') { const s = Math.min(1, box.width / sw, box.height / sh); renW = sw * s; renH = sh * s; }
    else if (fit !== 'fill') { const s = Math.max(box.width / sw, box.height / sh); renW = sw * s; renH = sh * s; }
    const dx = (box.width - renW) * pos.px + pos.lx, dy = (box.height - renH) * pos.py + pos.ly;
    return { nx: renW > 0 ? clamp01((lx - dx) / renW) : 0.5, ny: renH > 0 ? clamp01((ly - dy) / renH) : 0.5 };
  }

  function markNoTr(el) {
    if (el && isFn(el.setAttribute)) for (let i = 0; i < NO_TR_ATTRS.length; i++) el.setAttribute(NO_TR_ATTRS[i][0], NO_TR_ATTRS[i][1]);
    return el;
  }

  function toUint8View(buf) {
    if (!buf) return null;
    if (buf instanceof Uint8Array) return buf;
    if (buf instanceof ArrayBuffer) return new Uint8Array(buf);
    if (ArrayBuffer.isView(buf)) return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    return null;
  }

  function parseLiveSceneFrameHeader(buf) {
    const bytes = toUint8View(buf);
    if (!bytes || bytes.byteLength < HEADER_BYTES) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), type = view.getUint8(0);
    if (type !== FRAME_TYPE_VIDEO) return null;
    const flags = view.getUint8(1);
    return { type, flags, isKey: (flags & 1) !== 0, width: view.getUint16(2, true), height: view.getUint16(4, true), tsMs: view.getUint32(6, true), payload: bytes.subarray(HEADER_BYTES) };
  }

  const LIVE_SCENE_WORKER_SRC = (() => {
    if (typeof G.__agPrismLiveSceneWorkerSrc === 'string' && G.__agPrismLiveSceneWorkerSrc) return G.__agPrismLiveSceneWorkerSrc;
    if (typeof window !== 'undefined' && typeof window.__agPrismLiveSceneWorkerSrc === 'string' && window.__agPrismLiveSceneWorkerSrc) {
      return window.__agPrismLiveSceneWorkerSrc;
    }
    if (typeof require === 'function') {
      try {
        const mod = require('./live-scene-worker-src.js');
        if (typeof mod?.LIVE_SCENE_WORKER_SRC === 'string') return mod.LIVE_SCENE_WORKER_SRC;
      } catch {}
    }
    return '';
  })();

  let nextViewerCounter = 0;

  function createLiveSceneController(opts = {}) {
    const win = opts.window || (typeof window !== 'undefined' ? window : G);
    const doc = opts.document || win?.document || (typeof document !== 'undefined' ? document : null);
    const stageEl = opts.stageEl || null;
    const liveScene = opts.liveScene && typeof opts.liveScene === 'object' ? opts.liveScene : null;
    const viewerId = (typeof opts.viewerId === 'string' && opts.viewerId.trim())
      ? opts.viewerId.trim()
      : `wpv_${Date.now().toString(36)}_${++nextViewerCounter}_${Math.random().toString(36).slice(2, 6)}`;
    const previewUrl = typeof opts.previewUrl === 'string' ? opts.previewUrl.trim() : '';
    const fnOpt = (k) => (isFn(opts[k]) ? opts[k] : null);
    const ctorOpt = (ok, k) => opts[ok] || win?.[k] || G[k] || null;
    const onFirstFrame = fnOpt('onFirstFrame'), onFrameDrawn = fnOpt('onFrameDrawn'), onMicaPixels = fnOpt('onMicaPixels');
    const onCanvasSwap = fnOpt('onCanvasSwap'), onSceneState = fnOpt('onSceneState'), onError = fnOpt('onError');
    const WebSocketCtor = ctorOpt('WebSocketImpl', 'WebSocket'), VideoDecoderCtor = ctorOpt('VideoDecoderImpl', 'VideoDecoder');
    const EncodedChunkCtor = ctorOpt('EncodedVideoChunkImpl', 'EncodedVideoChunk'), WorkerCtor = ctorOpt('WorkerImpl', 'Worker');
    const BlobCtor = ctorOpt('BlobImpl', 'Blob'), UrlApi = ctorOpt('UrlApi', 'URL'), OffscreenCtor = ctorOpt('OffscreenCanvasImpl', 'OffscreenCanvas');
    const hasMainMocks = Boolean(opts.WebSocketImpl || opts.VideoDecoderImpl || opts.EncodedVideoChunkImpl);

    if (!doc || !stageEl || !liveScene) return null;
    let port = Number(liveScene.port);
    let token = typeof liveScene.token === 'string' ? liveScene.token.trim() : '';
    if (!Number.isInteger(port) || port <= 0 || port > 65535 || !token) return null;
    let baseFps = Math.max(1, Math.min(60, Math.round(Number(liveScene.fps) || DEFAULT_BASE_FPS)));
    let throttleFps = Math.min(DEFAULT_THROTTLE_FPS, baseFps);
    const onControlPlayback = isFn(opts.onControlPlayback) ? opts.onControlPlayback : null;

    const setT = (fn, ms) => (isFn(win?.setTimeout) ? win.setTimeout(fn, ms) : setTimeout(fn, ms));
    const clrT = (id) => { if (id != null) try { (isFn(win?.clearTimeout) ? win.clearTimeout : clearTimeout)(id); } catch {} };
    const nowMs = () => (win?.Date && isFn(win.Date.now) ? win.Date.now() : Date.now());
    const emitError = (code, err) => { if (!destroyed && onError) try { onError({ code, error: String(err?.message || err || code) }); } catch {} };
    const logWarn = (msg, ...args) => { try { win?.console?.warn?.(msg, ...args); } catch {} };
    const getBus = () => win?.__agDomBus || win?.__agPrismDomBus || G.__agDomBus || G.__agPrismDomBus || null;
    const hasDomFlag = (methodName, attrName) => {
      try { if (getBus()?.[methodName]?.()) return true; } catch {}
      return doc.documentElement?.getAttribute?.(attrName) === '1';
    };
    const isDomStreaming = () => hasDomFlag('isStreaming', 'data-ag-cs-stream-active');
    const isDomBusy = () => hasDomFlag('isBusy', 'data-ag-perf-busy');
    const isDomFrozen = () => isDomStreaming() || isDomBusy();

    const ResizeObsCtor = win?.ResizeObserver || G?.ResizeObserver || null;
    let destroyed = false, paused = false, throttled = false, throttleFpsCurrent = throttleFps, interactionActive = false, interactionTimer = null;
    let waitingForKey = true, firstFrameShown = false, firstMicaSent = false, hotSwitchPending = false, switchingGuard = false, hotSwitchGuardTimer = null;
    let activeSwitchSeq = Number(liveScene.switchSeq) || 0, lastStreamingSeq = 0, workshopId = String(liveScene.workshopId || ''), sceneStatus = 'streaming';
    let reconnectAttempt = 0, reconnectTimer = null, coverRemoveTimer = null;
    let lastMouseSentAt = 0, pendingMouse = null, mouseTrailingTimer = null;
    let lastFrameW = Number(liveScene.width) > 0 ? Number(liveScene.width) : 0, lastFrameH = Number(liveScene.height) > 0 ? Number(liveScene.height) : 0;
    let cachedVpW = 0, cachedVpH = 0, cachedDpr = 1;
    let ws = null, decoder = null, activeCodec = CODEC_PRIMARY, decodedCount = 0;
    const chunkSeqQueue = [];
    let worker = null, workerUrl = '', workerMode = false, interactBound = false, geomCache = null, geomDirty = true, geomRo = null;
    const refreshViewportMetrics = () => {
      const vw = Number(win?.innerWidth) || Number(doc?.documentElement?.clientWidth) || 0;
      const vh = Number(win?.innerHeight) || Number(doc?.documentElement?.clientHeight) || 0;
      const rawDpr = Number(win?.devicePixelRatio);
      cachedVpW = vw > 0 ? Math.round(vw) : 0;
      cachedVpH = vh > 0 ? Math.round(vh) : 0;
      cachedDpr = Number.isFinite(rawDpr) && rawDpr > 0 ? Math.min(1, rawDpr) : 1;
    };
    refreshViewportMetrics();
    const computeTargetCanvasSize = (fw, fh) => {
      if (!(fw > 0 && fh > 0)) return { width: fw, height: fh };
      const capW = cachedVpW > 0 ? Math.min(MAX_SCENE_CANVAS_W, Math.max(1, Math.round(cachedVpW * cachedDpr))) : MAX_SCENE_CANVAS_W;
      const capH = cachedVpH > 0 ? Math.min(MAX_SCENE_CANVAS_H, Math.max(1, Math.round(cachedVpH * cachedDpr))) : MAX_SCENE_CANVAS_H;
      const scale = Math.min(1, capW / fw, capH / fh);
      return { width: Math.max(1, Math.round(fw * scale)), height: Math.max(1, Math.round(fh * scale)) };
    };
    const invalidateGeometry = () => {
      geomDirty = true;
      refreshViewportMetrics();
      if (workerMode && worker) {
        try { worker.postMessage({ type: 'viewport', viewportWidth: cachedVpW, viewportHeight: cachedVpH, dpr: cachedDpr }); } catch {}
      }
    };
    const syncGeomRo = (on) => {
      if (geomRo) { try { geomRo.disconnect?.(); } catch {} geomRo = null; }
      if (!on || destroyed || !isFn(ResizeObsCtor)) return;
      try { geomRo = new ResizeObsCtor(invalidateGeometry); geomRo.observe?.(stageEl); if (canvas) geomRo.observe?.(canvas); } catch { geomRo = null; }
    };

    const setCv = (cv, o) => { if (cv.style) { cv.style.opacity = o ? '1' : '0'; cv.style.transition = `opacity ${COVER_FADE_MS}ms ease`; } return cv; };
    const createCoverEl = (url, above) => {
      if (!url || !isFn(doc.createElement)) return null;
      const el = markNoTr(doc.createElement('img'));
      el.className = 'ag-prism-wp-media ag-prism-wp-live-cover';
      for (const [k, v] of [['aria-hidden', 'true'], ['draggable', 'false'], ['alt', ''], ['decoding', 'async'], ['crossorigin', 'anonymous']]) el.setAttribute(k, v);
      setCv(el, true); if (above && el.style) el.style.zIndex = '2';
      el.src = url; stageEl.appendChild(el); return el;
    };
    const createSceneCanvas = (opaque) => {
      const cv = markNoTr(doc.createElement('canvas'));
      cv.className = 'ag-prism-wp-media ag-prism-wp-live-scene'; cv.setAttribute('aria-hidden', 'true');
      return setCv(cv, opaque);
    };
    let coverEl = createCoverEl(previewUrl, false);
    let canvas = createSceneCanvas(false);
    stageEl.appendChild(canvas);
    let ctx = null;
    function removeCoverNow() {
      clrT(coverRemoveTimer); coverRemoveTimer = null;
      if (!coverEl) return;
      const el = coverEl; coverEl = null;
      try { el.removeAttribute?.('src'); el.src = ''; } catch {}
      try { el.remove?.(); } catch {}
    }
    function fadeOutCover() {
      if (!coverEl) return;
      if (coverEl.style) coverEl.style.opacity = '0';
      clrT(coverRemoveTimer);
      coverRemoveTimer = setT(() => { coverRemoveTimer = null; removeCoverNow(); }, COVER_FADE_MS);
    }

    function clearHotSwitchGuard() {
      clrT(hotSwitchGuardTimer);
      hotSwitchGuardTimer = null;
      switchingGuard = false;
    }

    function completeFrameReveal(fw, fh, fSeq, dnaMeta) {
      const prevW = lastFrameW, prevH = lastFrameH;
      if (fw > 0) lastFrameW = fw;
      if (fh > 0) lastFrameH = fh;
      if (!firstFrameShown || (fw > 0 && fw !== prevW) || (fh > 0 && fh !== prevH)) invalidateGeometry();
      const needReveal = !firstFrameShown || (hotSwitchPending && !switchingGuard);
      if (!needReveal) return;
      firstFrameShown = true;
      if (hotSwitchPending) { hotSwitchPending = false; clearHotSwitchGuard(); }
      if (canvas.style) canvas.style.opacity = '1';
      fadeOutCover();
      if (onFirstFrame) { try { onFirstFrame(canvas, fSeq, dnaMeta || null); } catch {} }
    }

    const emitControlPlayback = (action, payload) => {
      if (destroyed || !onControlPlayback) return false;
      try {
        const body = { viewerId, ...payload };
        if (workshopId) body.workshopId = workshopId;
        if (activeSwitchSeq > 0) body.switchSeq = activeSwitchSeq;
        const ret = onControlPlayback(action, body);
        if (ret && typeof ret.then === 'function') {
          ret.then((res) => {
            if (!destroyed && res && res.ok && res.recovered && res.liveScene) {
              reconnectWithDescriptor(res.liveScene);
            }
          }).catch(() => {});
        }
        return true;
      } catch {
        return false;
      }
    };
    const syncControlOnReady = () => {
      if (paused) emitControlPlayback('we-scene-pause', { paused: true });
      if (throttled || isDomFrozen()) {
        throttled = true;
        emitControlPlayback('we-scene-throttle', { fps: throttleFpsCurrent, throttled: true });
      }
    };

    function handleSceneStateMsg(msg) {
      if (!msg || typeof msg !== 'object') return;
      const ms = Number(msg.switchSeq) || 0;
      if (ms > 0 && ms < activeSwitchSeq) return;
      if (msg.workshopId !== undefined && msg.workshopId !== null) workshopId = String(msg.workshopId);
      if (ms > 0) activeSwitchSeq = ms;
      const st = String(msg.status || '');
      if (st) sceneStatus = st;
      if (st === 'switching') { switchingGuard = true; if (!ms || ms >= lastStreamingSeq) lastStreamingSeq = 0; }
      else if (st === 'streaming') {
        switchingGuard = false;
        if (ms > lastStreamingSeq) lastStreamingSeq = ms;
        syncControlOnReady();
      }
      if (onSceneState) { try { onSceneState(msg); } catch {} }
    }

    function handleDecodedFrame(frame) {
      if (!frame) return;
      const frameSeq = chunkSeqQueue.length > 0 ? chunkSeqQueue.shift() : activeSwitchSeq;
      try {
        if (destroyed || switchingGuard || frameSeq < activeSwitchSeq) return;
        const fw = Number(frame.displayWidth || frame.codedWidth || lastFrameW || 0);
        const fh = Number(frame.displayHeight || frame.codedHeight || lastFrameH || 0);
        const sz = computeTargetCanvasSize(fw, fh);
        const tw = sz.width, th = sz.height;
        if (tw > 0 && th > 0 && (canvas.width !== tw || canvas.height !== th)) { canvas.width = tw; canvas.height = th; }
        if (ctx && isFn(ctx.drawImage)) {
          if (tw > 0 && th > 0) ctx.drawImage(frame, 0, 0, tw, th);
          else ctx.drawImage(frame, 0, 0);
        }
        decodedCount += 1;
        completeFrameReveal(fw, fh, frameSeq);
        if (onFrameDrawn) { try { onFrameDrawn(canvas); } catch {} }
      } catch (err) {
        emitError('frame-draw-error', err);
      } finally {
        try { frame.close?.(); } catch {}
      }
    }

    function closeDecoder() {
      chunkSeqQueue.length = 0;
      if (!decoder) return;
      const d = decoder; decoder = null;
      try { if (d.state !== 'closed' && isFn(d.close)) d.close(); } catch {}
    }

    function configureDecoder(codec) {
      if (!VideoDecoderCtor || !EncodedChunkCtor) return false;
      closeDecoder();
      let instance = null;
      try {
        instance = new VideoDecoderCtor({
          output: handleDecodedFrame,
          error: (err) => {
            if (destroyed) return;
            chunkSeqQueue.length = 0;
            waitingForKey = true;
            if (decodedCount === 0 && activeCodec === CODEC_PRIMARY) { activeCodec = CODEC_FALLBACK; if (configureDecoder(CODEC_FALLBACK)) return; }
            emitError('decoder-error', err);
          },
        });
        instance.configure({ codec, optimizeForLatency: true });
        decoder = instance; activeCodec = codec;
        return true;
      } catch { try { instance?.close?.(); } catch {} return false; }
    }

    function ensureDecoder() {
      if (destroyed) return false;
      if (decoder && decoder.state !== 'closed') return true;
      if (!VideoDecoderCtor || !EncodedChunkCtor) { emitError('webcodecs-unavailable', 'VideoDecoder or EncodedVideoChunk unavailable'); return false; }
      if (configureDecoder(activeCodec) || (activeCodec !== CODEC_FALLBACK && configureDecoder(CODEC_FALLBACK))) return true;
      emitError('decoder-configure-failed', 'Failed to configure H.264 VideoDecoder');
      return false;
    }

    function handleBinaryBuffer(rawBuf) {
      if (destroyed) return;
      const hdr = parseLiveSceneFrameHeader(rawBuf);
      if (!hdr || !hdr.payload || hdr.payload.byteLength === 0) return;
      if ((hdr.width > 0 && hdr.width !== lastFrameW) || (hdr.height > 0 && hdr.height !== lastFrameH)) invalidateGeometry();
      if (hdr.width > 0) lastFrameW = hdr.width;
      if (hdr.height > 0) lastFrameH = hdr.height;
      const needCold = !firstFrameShown || (hotSwitchPending && !switchingGuard);
      if (paused && (!needCold || !hdr.isKey || chunkSeqQueue.length > 0)) { waitingForKey = true; return; }
      if (waitingForKey) { if (!hdr.isKey) return; waitingForKey = false; }
      if (!hdr.isKey && decoder && Number(decoder.decodeQueueSize) >= 2) { waitingForKey = true; return; }
      if (hdr.isKey && decoder && Number(decoder.decodeQueueSize) >= 3) {
        chunkSeqQueue.length = 0;
        let resetOk = false;
        try {
          if (isFn(decoder.reset) && isFn(decoder.configure)) {
            decoder.reset();
            decoder.configure({ codec: activeCodec, optimizeForLatency: true });
            resetOk = true;
          }
        } catch {}
        if (!resetOk) { closeDecoder(); if (!ensureDecoder()) return; }
      }
      if (!ensureDecoder()) return;
      const submitSeq = activeSwitchSeq;
      chunkSeqQueue.push(submitSeq);
      try { decoder.decode(new EncodedChunkCtor({ type: hdr.isKey ? 'key' : 'delta', timestamp: hdr.tsMs * 1000, data: hdr.payload })); }
      catch (err) { chunkSeqQueue.pop(); waitingForKey = true; emitError('decode-error', err); }
    }

    function sendJson(obj) {
      if (destroyed || !ws || ws.readyState !== 1) return false;
      try { ws.send(JSON.stringify(obj)); return true; } catch { return false; }
    }
    function scheduleReconnect() {
      if (destroyed || reconnectTimer !== null) return;
      const delay = BACKOFF_MS[Math.min(reconnectAttempt, BACKOFF_MS.length - 1)];
      reconnectAttempt += 1; waitingForKey = true;
      reconnectTimer = setT(() => { reconnectTimer = null; if (!destroyed) connect(); }, delay);
    }
    function connect() {
      if (destroyed) return;
      if (!WebSocketCtor) { emitError('websocket-unavailable', 'WebSocket unavailable'); return; }
      clrT(reconnectTimer); reconnectTimer = null;
      if (ws) { try { ws.onopen = ws.onmessage = ws.onerror = ws.onclose = null; ws.close(1000, 'reconnect'); } catch {} ws = null; }
      waitingForKey = true;
      let sock = null;
      try { sock = new WebSocketCtor(`ws://127.0.0.1:${port}/stream?token=${encodeURIComponent(token)}`); sock.binaryType = 'arraybuffer'; }
      catch (err) { emitError('ws-connect-failed', err); scheduleReconnect(); return; }
      ws = sock;
      sock.onopen = () => {
        if (destroyed || ws !== sock) return;
        reconnectAttempt = 0; waitingForKey = true; ensureDecoder();
        syncControlOnReady();
      };
      sock.onmessage = (ev) => {
        if (destroyed || ws !== sock || !ev || !ev.data) return;
        const d = ev.data;
        if (typeof d === 'string') {
          try {
            const msg = JSON.parse(d);
            if (msg?.type === 'scene_state') handleSceneStateMsg(msg);
            else if (msg?.type === 'scene_switched') handleSceneSwitchFailed(msg);
            else if (msg?.type === 'error') {
              const code = msg.code || 'ws-server-error';
              const detail = msg.error || msg.message || code;
              logWarn('[obsidian-prism] live-scene ws error:', code, detail);
              emitError(code, detail);
            }
          } catch {}
          return;
        }
        if (typeof d.arrayBuffer === 'function' && !(d instanceof ArrayBuffer) && !ArrayBuffer.isView(d)) {
          void d.arrayBuffer().then((ab) => { if (!destroyed && ws === sock) handleBinaryBuffer(ab); }).catch(() => {});
          return;
        }
        handleBinaryBuffer(d);
      };
      sock.onerror = (err) => { if (!destroyed && ws === sock) emitError('ws-error', err?.message || err || 'WebSocket error'); };
      sock.onclose = () => { if (!destroyed && ws === sock) { ws = null; waitingForKey = true; scheduleReconnect(); } };
    }
    function handleSceneSwitchFailed(msg) {
      if (msg.ok !== false || (Number(msg.switchSeq) && Number(msg.switchSeq) < activeSwitchSeq)) return;
      switchingGuard = false;
      if (hotSwitchPending) { hotSwitchPending = false; clearHotSwitchGuard(); fadeOutCover(); }
      emitError('hot-switch-failed', msg.error || 'hot-switch-failed');
    }
    function revokeWorkerUrl() { if (!workerUrl) return; const u = workerUrl; workerUrl = ''; try { UrlApi?.revokeObjectURL?.(u); } catch {} }
    function terminateWorker() {
      if (worker) { const w = worker; worker = null; try { w.onmessage = w.onerror = null; w.postMessage({ type: 'destroy' }); w.terminate?.(); } catch {} }
      workerMode = false; revokeWorkerUrl();
    }
    function startMainThreadMode() { if (!destroyed) { ctx = isFn(canvas.getContext) ? canvas.getContext('2d', { alpha: false }) : null; ensureDecoder(); connect(); } }
    function fallbackFromWorker() {
      if (destroyed) return;
      terminateWorker();
      const oldC = canvas, fresh = createSceneCanvas(firstFrameShown);
      try { if (oldC?.replaceWith) oldC.replaceWith(fresh); else if (oldC?.parentNode?.replaceChild) oldC.parentNode.replaceChild(fresh, oldC); else { oldC?.remove?.(); stageEl.appendChild(fresh); } }
      catch { try { oldC?.remove?.(); } catch {} stageEl.appendChild(fresh); }
      canvas = fresh; invalidateGeometry(); if (interactBound) syncGeomRo(true);
      if (onCanvasSwap) { try { onCanvasSwap(fresh, oldC); } catch {} }
      startMainThreadMode();
    }

    function tryStartWorkerMode() {
      if (opts.useWorker === false || (hasMainMocks && !opts.WorkerImpl && !opts.forceWorker)) return false;
      if (!isFn(WorkerCtor) || !isFn(BlobCtor) || !isFn(UrlApi?.createObjectURL) || !OffscreenCtor || !isFn(canvas.transferControlToOffscreen)) return false;
      let url = '', w = null;
      try { url = UrlApi.createObjectURL(new BlobCtor([LIVE_SCENE_WORKER_SRC], { type: 'application/javascript' })); w = new WorkerCtor(url); }
      catch { if (url) { try { UrlApi.revokeObjectURL?.(url); } catch {} } return false; }
      worker = w; workerUrl = url;
      let transferred = false;
      try {
        const offscreen = canvas.transferControlToOffscreen();
        transferred = true; workerMode = true;
        if (isDomFrozen()) throttled = true;
        w.onmessage = (ev) => {
          if (destroyed || worker !== w || !ev?.data) return;
          const m = ev.data;
          if (m.type === 'first_frame') {
            const mSeq = Number(m.switchSeq || 0);
            if (hotSwitchPending && mSeq < activeSwitchSeq) return;
            const dRgba = m.dnaRgba ? (m.dnaRgba instanceof Uint8ClampedArray ? m.dnaRgba : new Uint8ClampedArray(m.dnaRgba)) : null;
            const dMeta = dRgba ? { rgba: dRgba, width: Number(m.dnaWidth) || 64, height: Number(m.dnaHeight) || 36 } : null;
            decodedCount += 1; completeFrameReveal(Number(m.width) || 0, Number(m.height) || 0, mSeq, dMeta);
            if (onFrameDrawn) { try { onFrameDrawn(canvas); } catch {} }
          } else if (m.type === 'mica') {
            const mSeq = m.switchSeq !== undefined && m.switchSeq !== null ? Number(m.switchSeq) : NaN;
            if (Number.isFinite(mSeq) && mSeq !== activeSwitchSeq) return;
            const isFirstForSeq = !firstMicaSent;
            if (onMicaPixels && m.rgba && (isFirstForSeq || !isDomFrozen())) {
              firstMicaSent = true;
              try {
                const rgba = m.rgba instanceof Uint8ClampedArray ? m.rgba : new Uint8ClampedArray(m.rgba);
                onMicaPixels(rgba, Number(m.width) || 30, Number(m.height) || 17, {
                  switchSeq: Number.isFinite(mSeq) ? mSeq : activeSwitchSeq,
                  firstInScene: isFirstForSeq,
                });
              } catch {}
            }
          } else if (m.type === 'ws_open') { syncControlOnReady(); }
          else if (m.type === 'scene_state') { handleSceneStateMsg(m); }
          else if (m.type === 'scene_switched') { handleSceneSwitchFailed(m); }
          else if (m.type === 'fallback') { fallbackFromWorker(); }
          else if (m.type === 'error') {
            logWarn('[obsidian-prism] live-scene worker error:', m.code || 'worker-error', m.error || '');
            emitError(m.code || 'worker-error', m.error || 'worker-error');
          }
        };
        w.onerror = () => { if (!destroyed && worker === w) fallbackFromWorker(); };
        w.postMessage({
          type: 'init', canvas: offscreen, port, token, width: lastFrameW, height: lastFrameH,
          viewportWidth: cachedVpW, viewportHeight: cachedVpH, dpr: cachedDpr,
          paused, throttled, baseFps, switchSeq: activeSwitchSeq, micaIntervalMs: MICA_WORKER_INTERVAL_MS,
        }, [offscreen]);
        return true;
      } catch {
        if (transferred) { fallbackFromWorker(); return true; }
        terminateWorker(); return false;
      }
    }

    function clearMouseTrailing() {
      if (mouseTrailingTimer !== null) { clrT(mouseTrailingTimer); mouseTrailingTimer = null; }
      pendingMouse = null;
    }
    function dispatchMouse(cx, cy) {
      lastMouseSentAt = nowMs();
      if (workerMode && worker) { try { worker.postMessage({ type: 'mouse', nx: cx, ny: cy }); return true; } catch { return false; } }
      return sendJson({ type: 'mouse', nx: cx, ny: cy });
    }
    function sendMouse(nx, ny) {
      if (destroyed || paused) return false;
      if (!workerMode && (!ws || ws.readyState !== 1)) return false;
      const cx = Number(clamp01(nx).toFixed(4)), cy = Number(clamp01(ny).toFixed(4));
      const elapsed = lastMouseSentAt > 0 ? nowMs() - lastMouseSentAt : MOUSE_THROTTLE_MS;
      if (elapsed >= MOUSE_THROTTLE_MS) { clearMouseTrailing(); return dispatchMouse(cx, cy); }
      pendingMouse = { nx: cx, ny: cy };
      if (mouseTrailingTimer === null) {
        mouseTrailingTimer = setT(() => {
          mouseTrailingTimer = null;
          const pt = pendingMouse;
          pendingMouse = null;
          if (pt && !destroyed && !paused && (workerMode || (ws && ws.readyState === 1))) dispatchMouse(pt.nx, pt.ny);
        }, Math.max(1, MOUSE_THROTTLE_MS - elapsed));
      }
      return false;
    }

    function readGeomCached() {
      if (!geomDirty && geomCache) return geomCache;
      const rect = resolveCanvasRect(isFn(canvas?.getBoundingClientRect) ? canvas.getBoundingClientRect() : null, canvas, win);
      const cs = (isFn(win?.getComputedStyle) ? win.getComputedStyle(canvas) : null) || canvas?.ownerDocument?.defaultView?.getComputedStyle?.(canvas) || canvas?.style || {};
      geomCache = { rect, style: cs, objectFit: readStyleProp(cs, 'objectFit', 'object-fit') || 'cover', pos: parseObjectPosition(readStyleProp(cs, 'objectPosition', 'object-position') || '50% 50%') };
      geomDirty = false;
      return geomCache;
    }
    function forwardPointer(clientX, clientY) {
      if (destroyed || paused) return false;
      const cx = Number(clientX), cy = Number(clientY);
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) return false;
      const sw = lastFrameW > 0 ? lastFrameW : (Number(canvas?.width) || Number(liveScene.width) || 0);
      const sh = lastFrameH > 0 ? lastFrameH : (Number(canvas?.height) || Number(liveScene.height) || 0);
      const pt = mapClientPointToSceneNormalized(cx, cy, canvas, sw, sh, readGeomCached());
      return sendMouse(pt.nx, pt.ny);
    }

    const postWorkerMsg = (msg) => {
      if (workerMode && worker) { try { worker.postMessage(msg); return true; } catch { return false; } }
      return false;
    };
    function setPaused(nextPaused) {
      if (destroyed) return false;
      const want = Boolean(nextPaused);
      if (want === paused) return false;
      paused = want;
      if (paused) clearMouseTrailing();
      postWorkerMsg({ type: paused ? 'pause' : 'resume' });
      emitControlPlayback('we-scene-pause', { paused });
      return true;
    }
    function setThrottle(nextThrottled, nextFps) {
      if (destroyed) return false;
      const want = Boolean(nextThrottled);
      const explicitFps = Number(nextFps);
      const targetFps = want
        ? Math.max(1, Math.min(baseFps, Number.isFinite(explicitFps) && explicitFps > 0 ? Math.round(explicitFps) : throttleFps))
        : baseFps;
      if (want === throttled && targetFps === throttleFpsCurrent) return false;
      throttled = want;
      throttleFpsCurrent = targetFps;
      postWorkerMsg({ type: 'throttle', fps: targetFps });
      emitControlPlayback('we-scene-throttle', { fps: targetFps, throttled });
      return true;
    }
    function syncThrottle() { if (!destroyed) setThrottle(interactionActive || isDomFrozen()); return throttled; }
    function notifyInteraction(ms = INTERACTION_HOLD_MS) {
      if (destroyed) return;
      const holdMs = Number.isFinite(Number(ms)) && Number(ms) > 0 ? Number(ms) : INTERACTION_HOLD_MS;
      interactionActive = true; setThrottle(true); clrT(interactionTimer);
      interactionTimer = setT(() => { interactionTimer = null; interactionActive = false; if (!destroyed) syncThrottle(); }, holdMs);
    }
    const matchesConnection = (ls) => Boolean(ls && Number(ls.port) === port && String(ls.token || '').trim() === token);

    function reconnectWithDescriptor(nextLs) {
      if (destroyed || !nextLs || typeof nextLs !== 'object') return false;
      const nextPort = Number(nextLs.port);
      const nextTok = typeof nextLs.token === 'string' ? nextLs.token.trim() : '';
      if (!Number.isInteger(nextPort) || nextPort <= 0 || nextPort > 65535 || !nextTok) return false;
      port = nextPort; token = nextTok;
      if (nextLs.workshopId !== undefined && nextLs.workshopId !== null && String(nextLs.workshopId).trim()) workshopId = String(nextLs.workshopId).trim();
      const seqN = Number(nextLs.switchSeq);
      if (Number.isFinite(seqN) && seqN > 0) activeSwitchSeq = seqN;
      if (Number(nextLs.fps) > 0) {
        baseFps = Math.max(1, Math.min(60, Math.round(Number(nextLs.fps))));
        throttleFps = Math.min(DEFAULT_THROTTLE_FPS, baseFps);
      }
      waitingForKey = true; reconnectAttempt = 0; firstMicaSent = false;
      clrT(reconnectTimer); reconnectTimer = null;
      if (workerMode && worker) {
        try { worker.postMessage({ type: 'reconnect_stream', port, token, switchSeq: activeSwitchSeq, baseFps }); } catch {}
        return true;
      }
      if (WebSocketCtor) connect();
      return true;
    }

    function beginHotSwitch(nextPreviewUrl, nextSwitchSeq, nextWorkshopId) {
      if (destroyed) return false;
      if (nextWorkshopId !== undefined && nextWorkshopId !== null && String(nextWorkshopId).trim()) workshopId = String(nextWorkshopId).trim();
      const seqN = Number(nextSwitchSeq);
      activeSwitchSeq = Number.isFinite(seqN) ? seqN : activeSwitchSeq + 1;
      hotSwitchPending = true; firstMicaSent = false;
      switchingGuard = !(Number.isFinite(seqN) && seqN > 0 && lastStreamingSeq >= seqN);
      waitingForKey = true;
      chunkSeqQueue.length = 0;
      if (decoder) {
        let resetOk = false;
        if (decoder.state !== 'closed' && isFn(decoder.reset)) {
          try { decoder.reset(); decoder.configure({ codec: activeCodec, optimizeForLatency: true }); resetOk = true; } catch {}
        }
        if (!resetOk) { closeDecoder(); if (ws) ensureDecoder(); }
      }
      clrT(hotSwitchGuardTimer);
      hotSwitchGuardTimer = setT(() => {
        hotSwitchGuardTimer = null;
        if (destroyed) return;
        switchingGuard = false;
        if (workerMode && worker) { try { worker.postMessage({ type: 'clear_switch_guard' }); } catch {} }
        if (hotSwitchPending) fadeOutCover();
      }, HOT_SWITCH_GUARD_MS);

      const url = typeof nextPreviewUrl === 'string' ? nextPreviewUrl.trim() : '';
      if (url) {
        clrT(coverRemoveTimer); coverRemoveTimer = null;
        if (coverEl) {
          coverEl.src = url;
          if (coverEl.style) { coverEl.style.zIndex = '2'; coverEl.style.opacity = '1'; }
          if (coverEl.parentNode === stageEl) { try { stageEl.appendChild(coverEl); } catch {} }
        } else coverEl = createCoverEl(url, true);
      }
      if (workerMode && worker) { try { worker.postMessage({ type: 'hot_switch', switchSeq: activeSwitchSeq }); } catch {} }
      return true;
    }

    const onInteract = () => { if (!destroyed) notifyInteraction(INTERACTION_HOLD_MS); };
    const toggleInteract = (on) => {
      if (interactBound === on) return;
      interactBound = on;
      const m = on ? 'addEventListener' : 'removeEventListener', o = on ? { capture: true, passive: true } : true, p = on ? { passive: true } : undefined;
      for (const ev of ['scroll', 'wheel', 'keydown']) try { doc?.[m]?.(ev, onInteract, o); } catch {}
      try { win?.[m]?.('resize', invalidateGeometry, p); } catch {}
      for (const ev of ['transitionend', 'transitioncancel']) try { stageEl?.[m]?.(ev, invalidateGeometry, p); } catch {}
      syncGeomRo(on);
    };
    function destroy() {
      if (destroyed) return;
      emitControlPlayback('we-scene-pause', { paused: true, release: true });
      destroyed = true;
      clearMouseTrailing(); toggleInteract(false); clrT(interactionTimer); interactionTimer = null; interactionActive = false;
      clearHotSwitchGuard(); clrT(reconnectTimer); reconnectTimer = null; removeCoverNow(); terminateWorker();
      if (ws) { const s = ws; ws = null; try { s.onopen = s.onmessage = s.onerror = s.onclose = null; s.close(1000, 'destroy'); } catch {} }
      closeDecoder(); geomCache = null; geomDirty = true;
      try { canvas.width = canvas.height = 0; canvas.remove?.(); } catch {}
    }

    toggleInteract(true);
    if (!tryStartWorkerMode()) startMainThreadMode();

    return {
      get canvas() { return canvas; },
      getCoverEl: () => coverEl, getViewerId: () => viewerId, isPaused: () => paused, isThrottled: () => throttled,
      isWorkerMode: () => workerMode, isDestroyed: () => destroyed, hasFirstFrame: () => firstFrameShown,
      matchesConnection, reconnectWithDescriptor, beginHotSwitch, sendMouse, forwardPointer, invalidateGeometry,
      setPaused, setThrottle, notifyInteraction, syncThrottle, destroy,
      getDebugState: () => ({
        destroyed, viewerId, paused, throttled, workerMode, waitingForKey, firstFrameShown,
        hotSwitchPending, sceneStatus, decodedCount, reconnectAttempt,
        codec: activeCodec, port, workshopId, switchSeq: activeSwitchSeq,
      }),
    };
  }

  const exported = {
    HEADER_BYTES, FRAME_TYPE_VIDEO, BACKOFF_MS, MOUSE_THROTTLE_MS,
    HOT_SWITCH_GUARD_MS, INTERACTION_HOLD_MS, MICA_WORKER_INTERVAL_MS,
    DEFAULT_BASE_FPS, DEFAULT_THROTTLE_FPS, MAX_SCENE_CANVAS_W, MAX_SCENE_CANVAS_H, LIVE_SCENE_WORKER_SRC,
    parseLiveSceneFrameHeader, parseObjectPosition, mapClientPointToSceneNormalized, createLiveSceneController,
  };

  G.__agPrismWpLiveSceneStage = exported;
  if (typeof window !== 'undefined' && window !== G) window.__agPrismWpLiveSceneStage = exported;
  if (typeof module === 'object' && module.exports) module.exports = exported;
})(typeof globalThis !== 'undefined' ? globalThis : typeof window !== 'undefined' ? window : null);
