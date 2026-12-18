import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

import { CodexMediaService } from '../src/daemon/codex-media-service.mjs';
import { RpcDispatcher } from '../src/daemon/rpc-dispatcher.mjs';
import { CODEX_MEDIA_BINDING } from '../src/daemon/constants.mjs';
import { createSettingsMiniDom } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const cdp = require('../cdp.js');
const galleryMod = require('../vendor/codex-flow/codex-flow-gallery.js');

const ROOT = path.resolve(import.meta.dirname, '..');
const VALID_PNG = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89,
]);

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function httpRequest(urlStr, { method = 'GET', headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = http.request(
      {
        hostname: u.hostname,
        port: Number(u.port),
        path: `${u.pathname}${u.search}`,
        method,
        headers: { Host: `${u.hostname}:${u.port}`, ...headers },
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks) }));
      }
    );
    req.on('error', reject);
    req.end();
  });
}

test('1. CodexMediaService allowlist: permits workspace & brain images, blocks traversal/sensitive/db/logs/magic mismatch', async (t) => {
  const root = makeTmpDir('prism-codex-media-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const homeDir = path.join(root, 'home');
  const wsDir = path.join(root, 'workspace');
  const outsideDir = path.join(root, 'outside');
  const cascadeId = '11111111-2222-3333-4444-555555555555';
  const brainDir = path.join(homeDir, '.gemini', 'antigravity', 'brain', cascadeId);
  const logsDir = path.join(brainDir, '.system_generated', 'logs');
  const convDir = path.join(homeDir, '.gemini', 'antigravity', 'conversations');

  fs.mkdirSync(wsDir, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });
  fs.mkdirSync(logsDir, { recursive: true });
  fs.mkdirSync(convDir, { recursive: true });
  fs.mkdirSync(path.join(wsDir, '.ssh'), { recursive: true });

  const wsPng = path.join(wsDir, 'shot.png');
  const brainPng = path.join(brainDir, 'gen.png');
  const outsidePng = path.join(outsideDir, 'leak.png');
  const logPng = path.join(logsDir, 'secret.png');
  const fakePng = path.join(wsDir, 'fake.png');
  const sshPng = path.join(wsDir, '.ssh', 'id_rsa.png');
  const dbFile = path.join(convDir, 'host.db');

  fs.writeFileSync(wsPng, VALID_PNG);
  fs.writeFileSync(brainPng, VALID_PNG);
  fs.writeFileSync(outsidePng, VALID_PNG);
  fs.writeFileSync(logPng, VALID_PNG);
  fs.writeFileSync(fakePng, Buffer.from('not-a-png-header', 'utf8'));
  fs.writeFileSync(sshPng, VALID_PNG);
  fs.writeFileSync(dbFile, Buffer.from('SQLite format 3\0', 'utf8'));

  const svc = new CodexMediaService({ homeDir });
  t.after(() => svc.close());

  const res = await svc.registerPaths({
    workspaceRoot: wsDir,
    cascadeId,
    paths: [
      wsPng,
      brainPng,
      outsidePng,
      path.join(wsDir, '..', 'outside', 'leak.png'),
      logPng,
      fakePng,
      sshPng,
      dbFile,
      '\\\\evil-server\\share\\x.png',
      'file:///C:/Windows/win.ini',
      'C:\\Users\\admin\\AppData\\Roaming\\Antigravity\\state.vscdb',
    ],
  });

  assert.equal(res.ok, true);
  assert.equal(res.items.length, 11);
  assert.equal(res.items[0].ok, true);
  assert.match(res.items[0].mediaId, /^[0-9a-f]{32}$/);
  assert.equal(res.items[0].url.includes(wsDir), false);
  assert.equal(res.items[0].url.includes('shot.png'), false);

  assert.equal(res.items[1].ok, true);
  assert.match(res.items[1].mediaId, /^[0-9a-f]{32}$/);
  assert.equal(res.items[1].url.includes(cascadeId), false);

  for (let i = 2; i < res.items.length; i += 1) {
    assert.equal(res.items[i].ok, false, `item ${i} must be rejected`);
  }
});

test('2. CodexMediaService blocks symlinks on registration and on serve', async (t) => {
  const root = makeTmpDir('prism-codex-symlink-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const wsDir = path.join(root, 'ws');
  const outsideFile = path.join(root, 'outside.png');
  fs.mkdirSync(wsDir, { recursive: true });
  fs.writeFileSync(outsideFile, VALID_PNG);

  const linkPath = path.join(wsDir, 'sym.png');
  let symlinkCreated = false;
  try {
    fs.symlinkSync(outsideFile, linkPath);
    symlinkCreated = true;
  } catch {
    // Windows without Developer Mode / SeCreateSymbolicLinkPrivilege may skip symlink creation
  }
  if (!symlinkCreated) {
    t.skip('Symlink creation requires privilege on this host');
    return;
  }

  const svc = new CodexMediaService({ homeDir: root });
  t.after(() => svc.close());
  const res = await svc.registerPaths({ workspaceRoot: wsDir, paths: [linkPath] });
  assert.equal(res.items[0].ok, false);
  assert.equal(res.items[0].code, 'symlink-not-allowed');
});

test('3. CodexMediaService SVG validation, CSP sandbox headers, FetchSite/Token checks, and LRU eviction', async (t) => {
  const root = makeTmpDir('prism-codex-svg-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));

  const wsDir = path.join(root, 'ws');
  fs.mkdirSync(wsDir, { recursive: true });

  const safeSvg = path.join(wsDir, 'diagram.svg');
  const scriptSvg = path.join(wsDir, 'xss.svg');
  const foSvg = path.join(wsDir, 'fo.svg');
  const onloadSvg = path.join(wsDir, 'onload.svg');

  fs.writeFileSync(safeSvg, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>');
  fs.writeFileSync(scriptSvg, '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  fs.writeFileSync(foSvg, '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div>hi</div></foreignObject></svg>');
  fs.writeFileSync(onloadSvg, '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');

  const svc = new CodexMediaService({ homeDir: root, maxEntries: 8 });
  t.after(() => svc.close());

  const reg = await svc.registerPaths({
    workspaceRoot: wsDir,
    paths: [safeSvg, scriptSvg, foSvg, onloadSvg],
  });
  assert.equal(reg.items[0].ok, true);
  assert.equal(reg.items[0].isSvg, true);
  assert.equal(reg.items[0].mimeType, 'image/svg+xml');
  assert.equal(reg.items[1].ok, false);
  assert.equal(reg.items[1].code, 'unsafe-svg-content');
  assert.equal(reg.items[2].ok, false);
  assert.equal(reg.items[3].ok, false);

  const svgUrl = reg.items[0].url;
  // Valid desktop renderer fetch (vscode-file:// + sec-fetch-site: cross-site + sec-fetch-dest: empty)
  const okRes = await httpRequest(svgUrl, {
    headers: {
      Origin: 'vscode-file://vscode-app',
      'Sec-Fetch-Site': 'cross-site',
      'Sec-Fetch-Dest': 'empty',
    },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.headers['x-content-type-options'], 'nosniff');
  assert.equal(okRes.headers['content-security-policy'], "default-src 'none'; sandbox");

  // Missing token -> 403
  const uNoTok = new URL(svgUrl);
  uNoTok.searchParams.delete('token');
  const badTok = await httpRequest(uNoTok.toString());
  assert.equal(badTok.status, 403);

  // Untrusted Origin -> 403
  const badOrigin = await httpRequest(svgUrl, { headers: { Origin: 'https://evil.example' } });
  assert.equal(badOrigin.status, 403);

  // Cross-site document navigation without trusted origin -> 403
  const badSite = await httpRequest(svgUrl, {
    headers: { 'Sec-Fetch-Site': 'cross-site', 'Sec-Fetch-Dest': 'document' },
  });
  assert.equal(badSite.status, 403);

  // LRU eviction when > maxEntries (8)
  const extraPngs = [];
  for (let i = 0; i < 9; i += 1) {
    const p = path.join(wsDir, `p${i}.png`);
    fs.writeFileSync(p, VALID_PNG);
    extraPngs.push(p);
  }
  const extraReg = await svc.registerPaths({ workspaceRoot: wsDir, paths: extraPngs });
  assert.equal(extraReg.items.every((it) => it.ok), true);

  const evictedSvg = await httpRequest(svgUrl);
  assert.equal(evictedSvg.status, 404);

  const lastUrl = extraReg.items[8].url;
  const revokeRes = svc.revokeMediaIds([extraReg.items[8].mediaId]);
  assert.equal(revokeRes.revokedCount, 1);
  const afterRevoke = await httpRequest(lastUrl);
  assert.equal(afterRevoke.status, 404);
});

test('4. RpcDispatcher handles __agPrismCodexMediaRpc with trusted host guard and codexFlow config gate', async (t) => {
  const root = makeTmpDir('prism-codex-rpc-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const wsDir = path.join(root, 'ws');
  fs.mkdirSync(wsDir, { recursive: true });
  const shot = path.join(wsDir, 'a.png');
  fs.writeFileSync(shot, VALID_PNG);

  const svc = new CodexMediaService({ homeDir: root });
  t.after(() => svc.close());

  const evals = [];
  let cfg = { codexFlow: 'on' };
  const dispatcher = new RpcDispatcher({
    getCdp: () => ({ readConfig: () => cfg, shouldEnableCodexFlow: (c) => c?.codexFlow !== 'off' }),
    channelOrchestrator: {
      services: { _codexMediaStopped: false },
      ensureCodexMediaService: async () => svc,
    },
  });

  const trustedEntry = {
    sidebarHostVerified: true,
    hasFrameTree: true,
    mainFrameId: 'frame-1',
    sidebarDocument: 1,
    sidebarVerifiedDocument: 1,
    sidebarHostContextId: 10,
    contextFrames: new Map([[10, { frameId: 'frame-1', isDefault: true, type: 'default', docGen: 1 }]]),
    session: {
      closed: false,
      send: async (_m, params) => {
        evals.push(params.expression);
        return {};
      },
    },
  };

  // Untrusted frame context -> dropped
  const untrustedRes = await dispatcher.handleBindingCall(trustedEntry, {
    name: CODEX_MEDIA_BINDING,
    payload: JSON.stringify({ reqId: 1, action: 'register', paths: [shot], workspaceRoot: wsDir }),
    executionContextId: 99,
  });
  assert.equal(untrustedRes, undefined);
  assert.equal(evals.length, 0);

  // Trusted context -> resolves
  const okRes = await dispatcher.handleBindingCall(trustedEntry, {
    name: CODEX_MEDIA_BINDING,
    payload: JSON.stringify({ reqId: 7, action: 'register', paths: [shot], workspaceRoot: wsDir }),
    executionContextId: 10,
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.items[0].ok, true);
  assert.equal(evals.length, 1);
  assert.ok(evals[0].includes('window.__agPrismCodexMediaResolve?.(7,'));

  // Disabled config -> codex_flow_disabled
  cfg = { codexFlow: 'off' };
  const offRes = await dispatcher.handleBindingCall(trustedEntry, {
    name: CODEX_MEDIA_BINDING,
    payload: JSON.stringify({ reqId: 8, action: 'register', paths: [shot], workspaceRoot: wsDir }),
    executionContextId: 10,
  });
  assert.deepEqual(offRes, { ok: false, error: 'codex_flow_disabled' });
});

test('5. Ch27 off-state is 0 B and host-ls-bridge.js enforces allowlist and non-throwing Fiber extraction', async () => {
  const offCfg = { ...cdp.DEFAULT_CONFIG, codexFlow: 'off' };
  assert.equal(cdp.shouldEnableCodexFlow(offCfg), false);
  assert.equal(cdp.buildCodexFlowChannel(offCfg), '');

  const src = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'host-ls-bridge.js'), 'utf8');
  const fakeLs = {
    getCascadeTrajectory: async (p) => ({ ok: true, id: p?.cascadeId }),
    getCodeActionDiff: async () => ({ diff: 'ok' }),
    secretMethod: () => 'should-never-call',
  };
  const fiberNode = {
    memoizedProps: {
      cascadeId: 'cid-abc',
      workspaceRoot: 'C:\\proj',
      stepIndex: 4,
      step: { value: { absolutePathUri: 'file:///C:/proj/a.png' } },
      value: fakeLs,
    },
    return: null,
  };
  const fakeEl = {
    __reactFiber$test: fiberNode,
    getAttribute: () => null,
    closest: () => null,
  };
  const sandbox = {
    window: null,
    globalThis: null,
    document: {
      getElementById: () => null,
      querySelector: () => null,
      querySelectorAll: () => [fakeEl],
    },
    location: { pathname: '' },
    WeakRef,
    Set,
    Object,
    Array,
    Number,
    String,
    Date,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(src, sandbox);

  const bridge = sandbox.window.__agPrismHostLsBridge;
  assert.ok(bridge && bridge.version === 1);
  assert.equal(await bridge.callLs('secretMethod', {}), null);
  assert.deepEqual(await bridge.callLs('getCodeActionDiff', {}), { diff: 'ok' });

  const meta = bridge.readStepMeta(fakeEl);
  assert.equal(meta.uri, 'file:///C:/proj/a.png');
  assert.equal(meta.stepIndex, 4);
  assert.equal(meta.cascadeId, 'cid-abc');
  assert.equal(meta.workspaceRoot, 'C:\\proj');

  assert.equal(bridge.readStepMeta(null), null);
  assert.equal(bridge.readTurnMeta(null), null);
});

test('codex-media-service: workspaceRoots array fallback + valid .bmp magic-byte allow vs spoofed .bmp/outsideDir block', async (t) => {
  const root = makeTmpDir('prism-codex-bmp-');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const homeDir = path.join(root, 'home');
  const insideDir = path.join(root, 'ws-a');
  const extraRoot = path.join(root, 'extra-ws');
  const outsideDir = path.join(root, 'outside');
  fs.mkdirSync(homeDir, { recursive: true });
  fs.mkdirSync(insideDir, { recursive: true });
  fs.mkdirSync(extraRoot, { recursive: true });
  fs.mkdirSync(outsideDir, { recursive: true });

  const bmpPath = path.join(extraRoot, 'shot.bmp');
  const fakeBmpPath = path.join(extraRoot, 'fake.bmp');
  const outsideBmp = path.join(outsideDir, 'leak.bmp');

  // Minimal valid BM header ('BM' + 22 zero bytes)
  const validBmp = Buffer.alloc(24, 0);
  validBmp[0] = 0x42;
  validBmp[1] = 0x4d;
  fs.writeFileSync(bmpPath, validBmp);
  fs.writeFileSync(fakeBmpPath, Buffer.from('NOT_A_BMP_HEADER', 'utf8'));
  fs.writeFileSync(outsideBmp, validBmp);

  const svc = new CodexMediaService({ homeDir });
  t.after(() => svc.close());
  const reg = await svc.registerPaths({
    workspaceRoot: '',
    workspaceRoots: [insideDir, extraRoot],
    paths: [bmpPath, fakeBmpPath, outsideBmp],
  });

  assert.equal(reg.ok, true);
  assert.equal(reg.items.length, 3);
  assert.equal(reg.items[0].ok, true);
  assert.equal(reg.items[0].mimeType, 'image/bmp');
  assert.equal(reg.items[0].isSvg, false);
  assert.equal(reg.items[1].ok, false);
  assert.equal(reg.items[2].ok, false);
});

function createGalleryLifecycleEnv() {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    if (!el.matches) el.matches = (sel) => el.closest(sel) === el;
    return el;
  };
  doc.createElementNS = (_ns, tag) => doc.createElement(tag);
  const activeBlobs = new Set();
  const revokedBlobs = [];
  let blobSeq = 1;
  let cascadeId = 'cid-1';
  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    Blob: globalThis.Blob,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    URL: {
      createObjectURL: () => {
        const u = 'blob:http://127.0.0.1/gal-' + (blobSeq++);
        activeBlobs.add(u);
        return u;
      },
      revokeObjectURL: (u) => {
        activeBlobs.delete(u);
        revokedBlobs.push(u);
      },
    },
    __agPrismHostLsBridge: {
      readCascadeId: () => cascadeId,
    },
    addEventListener() {},
    removeEventListener() {},
  };
  return {
    doc,
    win,
    activeBlobs,
    revokedBlobs,
    setCascadeId: (id) => { cascadeId = id; },
  };
}

test('Wave 5 Slice 5-A (A1): post-destroy & mid-flight conversation-switch async blob races leak 0 blobs and 0 mediaCache entries', async () => {
  // Part 1: destroy() during in-flight fetch/createImageBitmap/toBlob
  {
    const { doc, win, activeBlobs } = createGalleryLifecycleEnv();
    let releaseFetch;
    win.fetch = () => new Promise((resolve) => {
      releaseFetch = () => resolve({ ok: true, blob: async () => new Blob([VALID_PNG], { type: 'image/png' }) });
    });
    const gal = galleryMod.createCodexFlowGallery({ win, doc });
    const item = { kind: 'direct', directUrl: 'http://127.0.0.1:49999/img.png', displayName: 'img.png', isSvg: false };
    const p = gal.hydrateItem(item, 'cid-1');
    gal.destroy();
    releaseFetch();
    await p;
    assert.equal(activeBlobs.size, 0, 'destroy() during async fetch must leave 0 active blob URLs');
    assert.equal(gal.getStats().trackedBlobs, 0);
    assert.equal(gal.getStats().cachedMedia, 0, 'destroy() during async hydrate must not populate mediaCache');
  }

  // Part 2: destroy() between createImageBitmap and canvas.toBlob
  {
    const { doc, win, activeBlobs } = createGalleryLifecycleEnv();
    let bmpClosed = 0;
    let releaseBmp;
    win.createImageBitmap = () => new Promise((resolve) => {
      releaseBmp = () => resolve({ width: 100, height: 100, close: () => { bmpClosed++; } });
    });
    const gal = galleryMod.createCodexFlowGallery({ win, doc });
    const item = { kind: 'inline', mimeType: 'image/png', data: VALID_PNG.toString('base64'), displayName: 'inl.png', isSvg: false };
    const p = gal.hydrateItem(item, 'cid-1');
    gal.destroy();
    releaseBmp();
    await p;
    assert.equal(bmpClosed, 1, 'ImageBitmap created after destroy() must be closed immediately');
    assert.equal(activeBlobs.size, 0, 'Inline blobs created before destroy() must be revoked with 0 post-destroy leaks');
    assert.equal(gal.getStats().cachedMedia, 0);
  }

  // Part 3: conversation switch mid-flight during hydrateItem()
  {
    const { doc, win, activeBlobs, setCascadeId } = createGalleryLifecycleEnv();
    let releaseFetch;
    win.fetch = () => new Promise((resolve) => {
      releaseFetch = () => resolve({ ok: true, blob: async () => new Blob([VALID_PNG], { type: 'image/png' }) });
    });
    const gal = galleryMod.createCodexFlowGallery({ win, doc });
    // Initialize lastCascadeId = 'cid-1'
    gal.syncTurns([]);
    const item = { kind: 'direct', directUrl: 'http://127.0.0.1:49999/switch.png', displayName: 'switch.png', isSvg: false };
    const p = gal.hydrateItem(item, 'cid-1');
    setCascadeId('cid-2');
    gal.syncTurns([]);
    releaseFetch();
    await p;
    assert.equal(activeBlobs.size, 0, 'Conversation switch during async hydrateItem must revoke stale blob URLs');
    assert.equal(gal.getStats().trackedBlobs, 0);
    assert.equal(gal.getStats().cachedMedia, 0, 'Conversation switch during async hydrateItem must not mutate mediaCache');
    gal.destroy();
  }
});

test('Wave 5 Slice 5-A (A2/B): conversation switch unconditionally clears mediaCache even when registeredIds.size === 0', async () => {
  const { doc, win, activeBlobs, setCascadeId } = createGalleryLifecycleEnv();
  const gal = galleryMod.createCodexFlowGallery({ win, doc });
  try {
    gal.syncTurns([]);
    // Hydrate an inline image -> populates mediaCache & trackedBlobs while registeredIds stays 0
    const item = { kind: 'inline', mimeType: 'image/png', data: VALID_PNG.toString('base64'), displayName: 'a.png', isSvg: false };
    await gal.hydrateItem(item, 'cid-1');
    assert.equal(gal.getStats().registeredMedia, 0);
    assert.equal(gal.getStats().cachedMedia, 1);
    assert.ok(gal.getStats().trackedBlobs > 0);

    // Switch conversation -> must clear mediaCache AND revoke all blobs unconditionally
    setCascadeId('cid-2');
    gal.syncTurns([]);
    assert.equal(gal.getStats().cachedMedia, 0, 'mediaCache must clear on conversation switch even when registeredIds is empty');
    assert.equal(gal.getStats().trackedBlobs, 0);
    assert.equal(activeBlobs.size, 0);
  } finally {
    gal.destroy();
  }
});

test('Wave 5 Slice 5-A (A3): evicted-while-mounted blob is deferred until unmounted by gallery collapse or lightbox close', async () => {
  const { doc, win, activeBlobs } = createGalleryLifecycleEnv();
  const gal = galleryMod.createCodexFlowGallery({ win, doc });
  try {
    const turn = doc.createElement('div');
    const holder = doc.createElement('div');
    holder.setAttribute('data-testid', 'generated-media');
    const srcImg = doc.createElement('img');
    srcImg.src = 'data:image/png;base64,' + VALID_PNG.toString('base64');
    srcImg.setAttribute('src', srcImg.src);
    holder.appendChild(srcImg);
    turn.appendChild(holder);
    doc.body.appendChild(turn);

    // Use fetch returning a PNG blob so direct item creates a tracked blob: thumbUrl
    win.fetch = async () => ({ ok: true, blob: async () => new Blob([VALID_PNG], { type: 'image/png' }) });

    gal.syncTurns([turn]);
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 5));
      if (turn.querySelector('.ag-cf-thumb')?.querySelector('img')) break;
    }
    const mountedImg = turn.querySelector('.ag-cf-thumb')?.querySelector('img');
    assert.ok(mountedImg && mountedImg.src.startsWith('blob:'), 'Turn gallery must mount blob thumbnail');
    const mountedBlobUrl = mountedImg.src;

    // Push 130 distinct inline items into mediaCache (MAX_CACHE = 128) to LRU-evict the mounted blob
    for (let i = 0; i < 130; i++) {
      await gal.hydrateItem({
        kind: 'inline',
        canonKey: 'inl:evict-' + i,
        mimeType: 'image/svg+xml',
        data: Buffer.from(`<svg id="s${i}"/>`).toString('base64'),
        displayName: `evict-${i}.svg`,
        isSvg: true,
      }, 'cid-1');
    }
    assert.equal(activeBlobs.has(mountedBlobUrl), true, 'Evicted blob must remain alive while still mounted in DOM');

    // Also open lightbox showing the same evicted blob, then collapse gallery -> still in use by lightbox
    gal.openLightbox([{ fullUrl: mountedBlobUrl, thumbUrl: mountedBlobUrl, displayName: 'shot.png' }], 0);
    const toggleBtn = turn.querySelector('.ag-cf-gal-toggle');
    assert.ok(toggleBtn);
    toggleBtn.click();
    assert.equal(turn.querySelector('.ag-cf-thumb'), null, 'Collapsing gallery unmounts thumb <img>');
    assert.equal(activeBlobs.has(mountedBlobUrl), true, 'Evicted blob stays alive while still displayed in open lightbox');

    // Closing lightbox unmounts the last <img> -> pruneEvictedBlobs() revokes it immediately
    gal.closeLightbox();
    assert.equal(activeBlobs.has(mountedBlobUrl), false, 'closeLightbox() must prune and revoke evicted blob once no longer in DOM');
  } finally {
    gal.destroy();
  }
});

test('Bug B: ensureFullBlobUrl retries register on stale token without poisoning fullBlobUrl, openSingle upgrades tracked node, BARE_IMG_RE handles quotes/CJK, and MAX_ENTRIES is 1024', async (t) => {
  // 1) CodexMediaService default capacity is 1024 while strictly isolating cross-cascadeId brain images
  {
    const root = makeTmpDir('prism-codex-1024-');
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const homeDir = path.join(root, 'home');
    const cidA = 'aaaa1111-2222-3333-4444-555555555555';
    const cidB = 'bbbb1111-2222-3333-4444-555555555555';
    const brainA = path.join(homeDir, '.gemini', 'antigravity', 'brain', cidA);
    const brainB = path.join(homeDir, '.gemini', 'antigravity', 'brain', cidB);
    fs.mkdirSync(brainA, { recursive: true });
    fs.mkdirSync(brainB, { recursive: true });
    const imgA = path.join(brainA, 'a.png');
    const imgB = path.join(brainB, 'b.png');
    fs.writeFileSync(imgA, VALID_PNG);
    fs.writeFileSync(imgB, VALID_PNG);

    const svc = new CodexMediaService({ homeDir });
    t.after(() => svc.close());
    assert.equal(svc._maxEntries, 1024, 'Default MAX_ENTRIES must be 1024');
    const res = await svc.registerPaths({ cascadeId: cidA, paths: [imgA, imgB] });
    assert.equal(res.items[0].ok, true);
    assert.equal(res.items[1].ok, false, 'Cross-cascadeId brain image must remain strictly blocked');
    assert.equal(res.items[1].code, 'path-outside-root');
  }

  // 2) BARE_IMG_RE supports quoted spaces & CJK/parens without matching https://, avoids swallowing markdown "(", and is ReDoS-safe
  {
    const txt = 'Check "C:\\My Shots\\设计稿 (1).png", \'./assets/图 (2).webp\', /static/artifacts/cid/out(3).png, ![alt](foo/bar.png), ![hero](assets/hero(2).png), and https://example.com/skip.png';
    galleryMod.BARE_IMG_RE.lastIndex = 0;
    const matches = [];
    let m;
    while ((m = galleryMod.BARE_IMG_RE.exec(txt)) !== null) matches.push(m[0]);
    assert.deepEqual(matches, ['C:\\My Shots\\设计稿 (1).png', './assets/图 (2).webp', '/static/artifacts/cid/out(3).png', 'foo/bar.png', 'assets/hero(2).png']);

    const t0 = performance.now();
    assert.equal(galleryMod.safeBasename('/'.repeat(50000) + 'a'), 'a');
    for (const s of ['"' + 'a/'.repeat(12500) + 'b"', '中/'.repeat(8000) + 'b', '(/'.repeat(8000) + 'b']) {
      galleryMod.BARE_IMG_RE.lastIndex = 0;
      galleryMod.BARE_IMG_RE.exec(s);
    }
    const elapsed = performance.now() - t0;
    assert.ok(elapsed < 150, `BARE_IMG_RE and safeBasename must run in linear time (<150ms, got ${elapsed.toFixed(1)}ms)`);
  }

  // 3) ensureFullBlobUrl failure does NOT poison fullBlobUrl and re-registers once; openSingle upgrades tracked node
  {
    const { doc, win } = createGalleryLifecycleEnv();
    let regCount = 0;
    let failSecondFetch = false;
    win.fetch = async (url) => {
      if (String(url).includes('token=stale-1')) return { ok: false, status: 403 };
      if (failSecondFetch && String(url).includes('token=fresh-2')) return { ok: false, status: 404 };
      return { ok: true, blob: async () => new Blob([VALID_PNG], { type: 'image/png' }) };
    };
    win.__agPrismCodexMediaRpc = (raw) => {
      const req = JSON.parse(raw);
      if (req.action === 'register') {
        regCount += 1;
        const tok = regCount === 1 ? 'stale-1' : 'fresh-2';
        win.__agPrismCodexMediaResolve?.(req.reqId, {
          ok: true,
          items: [{
            index: 0,
            ok: true,
            mediaId: ('abcdef0123456789abcdef012345678' + regCount).slice(0, 32),
            url: `http://127.0.0.1:49999/api/codex-media/id${regCount}?token=${tok}`,
            mimeType: 'image/png',
            isSvg: false,
            size: 2048,
          }],
        });
      }
    };

    const gal = galleryMod.createCodexFlowGallery({ win, doc });
    try {
      const item = { kind: 'path', path: 'C:/ws/hi_res.png', cascadeId: 'cid-1', displayName: 'hi_res.png', isSvg: false };
      await gal.hydrateItem(item, 'cid-1');
      assert.equal(item.fullUrl, '', 'Hydrated path item must NOT disguise thumbUrl as fullUrl');

      const fakeImg = doc.createElement('img');
      fakeImg.setAttribute('src', item.thumbUrl);
      gal.bindNode(fakeImg, item);
      assert.equal(String(fakeImg.getAttribute('data-ag-cf-path') || ''), '', 'DOM must never expose disk path');
      assert.equal(fakeImg.getAttribute('data-ag-cf-media-id'), item.mediaId);

      // openSingle on the tracked thumb <img> triggers ensureFullBlobUrl -> stale-1 403 -> re-registers fresh-2 -> upgrades to blob:
      assert.equal(galleryMod.openSingle({ src: item.thumbUrl, node: fakeImg, doc, win }), true);
      for (let i = 0; i < 20; i++) {
        await new Promise((r) => setTimeout(r, 5));
        if (item.fullBlobUrl) break;
      }
      assert.equal(regCount, 2, 'Stale token 403 must trigger 1 re-registration');
      assert.ok(item.fullBlobUrl.startsWith('blob:'), 'Upgraded fullBlobUrl must be a real blob: URL, never dead httpUrl');
      assert.equal(doc.querySelector('.ag-cf-lb-img')?.src, item.fullBlobUrl, 'Lightbox <img> must upgrade to fullBlobUrl');

      // When both initial fetch and retry fetch fail, fullBlobUrl MUST remain empty ''
      failSecondFetch = true;
      regCount = 0;
      const deadItem = { kind: 'path', path: 'C:/ws/gone.png', cascadeId: 'cid-1', displayName: 'gone.png', isSvg: false };
      await gal.hydrateItem(deadItem, 'cid-1');
      const resUrl = await gal.ensureFullBlobUrl(deadItem);
      assert.equal(resUrl, '');
      assert.equal(deadItem.fullBlobUrl || '', '', 'Failed ensureFullBlobUrl must never cache dead httpUrl into fullBlobUrl');
    } finally {
      gal.destroy();
    }
  }

  // 4) Audit BLOCK fixes: concurrent hydrateItem/rehydrateItem/ensureFullBlobUrl dedup + direct 404 anti-replay
  {
    const { doc, win, activeBlobs } = createGalleryLifecycleEnv();
    let regCalls = 0;
    let fetchCalls = 0;
    let directFetchCalls = 0;
    let releaseHyd;
    let staleThumbServed = false;
    win.fetch = async (url) => {
      const s = String(url);
      if (s.includes('/static/artifacts/cid/missing.png')) {
        directFetchCalls += 1;
        return { ok: false, status: 404 };
      }
      fetchCalls += 1;
      if (s.includes('token=stale')) {
        // Succeed once for initial thumbnail compression, then fail with 403 when lightbox upgrades to full-res
        if (!staleThumbServed) {
          staleThumbServed = true;
          return { ok: true, blob: async () => new Blob([VALID_PNG], { type: 'image/png' }) };
        }
        return { ok: false, status: 403 };
      }
      return { ok: true, blob: async () => new Blob([VALID_PNG], { type: 'image/png' }) };
    };
    win.__agPrismCodexMediaRpc = (raw) => {
      const req = JSON.parse(raw);
      if (req.action === 'register') {
        regCalls += 1;
        const n = regCalls;
        const resolveNow = () => win.__agPrismCodexMediaResolve?.(req.reqId, {
          ok: true,
          items: [{
            index: 0,
            ok: true,
            mediaId: ('1234567890abcdef1234567890abcde' + n).slice(0, 32),
            url: `http://127.0.0.1:49999/api/codex-media/${n}?token=${n === 1 ? 'stale' : 'ok'}`,
            mimeType: 'image/png',
            isSvg: false,
            size: 1024,
          }],
        });
        if (n === 1) releaseHyd = resolveNow;
        else resolveNow();
      }
    };

    const gal = galleryMod.createCodexFlowGallery({ win, doc });
    try {
      const shared = { kind: 'path', path: 'C:/ws/concurrent.png', displayName: 'concurrent.png', isSvg: false };
      const dup = { kind: 'path', path: 'C:/ws/concurrent.png', displayName: 'concurrent.png', isSvg: false };
      const p1 = gal.hydrateItem(shared, 'cid-param');
      const p2 = gal.hydrateItem(shared, 'cid-param');
      const p3 = gal.hydrateItem(dup, 'cid-param');
      assert.equal(regCalls, 1, 'Concurrent hydrateItem on same key must send only 1 register RPC');
      releaseHyd();
      await Promise.all([p1, p2, p3]);
      assert.equal(shared.thumbUrl, dup.thumbUrl);
      assert.equal(activeBlobs.size, 1, 'Concurrent hydrateItem must create only 1 tracked thumb blob');

      // Concurrent ensureFullBlobUrl (with stale 403 -> re-register) issues 1 re-register and creates 1 full blob
      const f1 = gal.ensureFullBlobUrl(shared);
      const f2 = gal.ensureFullBlobUrl(shared);
      const [u1, u2] = await Promise.all([f1, f2]);
      assert.equal(u1, u2);
      assert.ok(u1.startsWith('blob:'));
      assert.equal(regCalls, 2, 'Concurrent ensureFullBlobUrl must re-register only once');
      assert.equal(activeBlobs.size, 2, 'Only 1 thumb blob + 1 full blob (0 leaked duplicates)');

      // Concurrent rehydrateItem deduplicates into 1 RPC
      const beforeRehyd = regCalls;
      await Promise.all([gal.rehydrateItem(shared, 'cid-param'), gal.rehydrateItem(shared, 'cid-param')]);
      assert.equal(regCalls, beforeRehyd + 1, 'Concurrent rehydrateItem must execute only 1 re-registration');

      // Direct /static/artifacts/ 404 anti-replay: after rehydrateItem marks failed, future new items with same key skip fetch
      const d1 = { kind: 'direct', canonKey: 'src:/static/artifacts/cid/missing.png:35', directUrl: '/static/artifacts/cid/missing.png', displayName: 'missing.png', isSvg: false };
      await gal.hydrateItem(d1, 'cid-param');
      assert.equal(directFetchCalls, 1);
      await gal.rehydrateItem(d1, 'cid-param');
      assert.equal(d1.failed, true);
      assert.equal(directFetchCalls, 2);

      const d2 = { kind: 'direct', canonKey: 'src:/static/artifacts/cid/missing.png:35', directUrl: '/static/artifacts/cid/missing.png', displayName: 'missing.png', isSvg: false };
      await gal.hydrateItem(d2, 'cid-param');
      assert.equal(d2.failed, true, 'Subsequent rescan item must immediately inherit failed state');
      assert.equal(directFetchCalls, 2, 'Confirmed 404 direct item must NOT replay network fetch on rescan');
      assert.ok(fetchCalls >= 1);
    } finally {
      gal.destroy();
    }
  }
});

test('A9② + P5 regression: 128+ LRU eviction protects connected --ag-cf-mini-thumb pill blob with 1 DOM scan per batch & bounds mediaById', async () => {
  const { doc } = createSettingsMiniDom();
  const origCreate = doc.createElement.bind(doc);
  const enhance = (el) => {
    const props = new Map();
    if (!el.style) el.style = {};
    el.style.setProperty = (k, v) => props.set(k, String(v));
    el.style.removeProperty = (k) => props.delete(k);
    el.style.getPropertyValue = (k) => props.get(k) || '';
    if (!el.closest) {
      el.closest = (sel) => {
        const list = String(sel).split(',').map((s) => s.trim()).filter(Boolean);
        for (let cur = el; cur; cur = cur.parentElement) {
          for (const part of list) {
            if (part.startsWith('[') && part.endsWith(']')) {
              const inside = part.slice(1, -1), eq = inside.indexOf('=');
              const attr = eq >= 0 ? inside.slice(0, eq).trim() : inside.trim();
              const val = eq >= 0 ? inside.slice(eq + 1).trim().replace(/^["']|["']$/g, '') : null;
              if (cur.hasAttribute?.(attr) && (val === null || cur.getAttribute(attr) === val)) return cur;
            } else if (part.startsWith('.')) {
              if (String(cur.className || '').split(/\s+/).includes(part.slice(1))) return cur;
            }
          }
        }
        return null;
      };
    }
    return el;
  };
  doc.createElement = (t) => enhance(origCreate(t));
  doc.documentElement.setAttribute('data-ag-cs-lang', 'en');

  let seq = 0;
  const activeBlobs = new Set();
  const revokedBlobs = [];
  const win = {
    document: doc,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    Blob: class MockBlob { constructor(parts, o = {}) { this.parts = parts; this.type = o.type || ''; } },
    URL: {
      createObjectURL: () => { const u = `blob:pill-lru-${++seq}`; activeBlobs.add(u); return u; },
      revokeObjectURL: (u) => { revokedBlobs.push(u); activeBlobs.delete(u); },
    },
    fetch: async () => ({ ok: false }),
    navigator: { clipboard: null },
  };
  const inlineMod = require('../vendor/codex-flow/codex-flow-inline.js');
  const gal = galleryMod.createCodexFlowGallery({ win, doc });
  const inl = inlineMod.createCodexFlowInline({ win, doc, gallery: gal, galleryMod });
  try {
    // Mount connected pill inside turn -> hydrate creates pill's blob & sets --ag-cf-mini-thumb + data-ag-cf-mini-blob
    const conv = doc.createElement('div');
    conv.setAttribute('data-testid', 'conversation-view');
    const turn = doc.createElement('div');
    turn.setAttribute('data-testid', 'conversation-turn');
    const md = doc.createElement('div');
    md.setAttribute('data-markdown-root', '');
    const p = doc.createElement('p');
    const pill = doc.createElement('a');
    pill.setAttribute('href', 'data:image/png;base64,' + VALID_PNG.toString('base64'));
    p.appendChild(pill);
    md.appendChild(p);
    turn.appendChild(md);
    conv.appendChild(turn);
    doc.body.appendChild(conv);

    // Trigger pill mini-thumb hydration via direct item inside collapsible step
    const pillItem = {
      kind: 'inline',
      canonKey: 'inl:pill-hero-svg:99',
      mimeType: 'image/svg+xml',
      data: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>').toString('base64'),
      displayName: 'hero.svg',
      isSvg: true,
    };
    await gal.hydrateItem(pillItem, 'cid-lru');
    const pillBlobUrl = pillItem.thumbUrl;
    assert.ok(pillBlobUrl.startsWith('blob:'));
    pill.setAttribute('data-ag-cf-mini', '1');
    pill.setAttribute('data-ag-cf-mini-blob', pillBlobUrl);
    pill.style.setProperty('--ag-cf-mini-thumb', `url("${pillBlobUrl}")`);

    // Hydrate 132 distinct inline SVG items (MAX_CACHE = 128), tracking querySelectorAll scans during eviction
    const origQsa = doc.querySelectorAll.bind(doc);
    let qsaBlobScans = 0;
    doc.querySelectorAll = (sel) => {
      if (String(sel).includes('data-ag-cf-mini-blob')) qsaBlobScans += 1;
      return origQsa(sel);
    };

    for (let i = 0; i < 132; i++) {
      await gal.hydrateItem({
        kind: 'inline',
        canonKey: `inl:svg_${i}:${i + 10}`,
        mimeType: 'image/svg+xml',
        data: Buffer.from(`<svg id="s${i}"></svg>`).toString('base64'),
        displayName: `img_${i}.svg`,
        isSvg: true,
      }, 'cid-lru');
    }

    assert.equal(revokedBlobs.includes(pillBlobUrl), false, 'Eviction past MAX_CACHE=128 must NEVER revoke connected --ag-cf-mini-thumb pill blob');
    assert.equal(activeBlobs.has(pillBlobUrl), true);
    assert.ok(revokedBlobs.length >= 4, `Expected LRU eviction of oldest disconnected blobs, got ${revokedBlobs.length}`);
    assert.ok(gal.getStats().mediaById <= 128, `mById must be bounded <= 128 after LRU eviction, got ${gal.getStats().mediaById}`);
    assert.equal(qsaBlobScans, 5, '5 single-eviction batches (1 initial pill + 132 - 128) must perform at most 1 DOM scan per prune batch');

    // Now detach pill -> next syncTurns sweeps eBlobs cleanly and revokes orphaned pill blob
    pill.remove();
    gal.syncTurns([turn]);
    assert.equal(revokedBlobs.includes(pillBlobUrl), true, 'Once pill disconnects, next syncTurns sweep must revoke deferred pill blob');
  } finally {
    inl.destroy();
    gal.destroy();
  }
});

test('Gallery drops delayed full images and retries after switching away and back', async t => {
  const { doc, win, activeBlobs, setCascadeId } = createGalleryLifecycleEnv();
  const gallery = galleryMod.createCodexFlowGallery({ win, doc });
  t.after(() => gallery.destroy());
  gallery.syncTurns([]);
  const fetches = [];
  win.fetch = () => new Promise(resolve => fetches.push(resolve));
  const url = 'http://127.0.0.1:49999/pending.png';
  const full = gallery.ensureFullBlobUrl({ kind: 'path', path: 'pending.png', httpUrl: url });
  const item = { kind: 'direct', directUrl: url, hydrated: true };
  const retry = gallery.rehydrateItem(item, 'cid-1');
  assert.equal(fetches.length, 2);
  for (const next of ['cid-2', 'cid-1']) {
    setCascadeId(next);
    gallery.syncTurns([]);
  }
  win.fetch = async () => { throw new Error('stale follow-up'); };
  for (const resolve of fetches) resolve({ ok: true, blob: async () => new Blob([VALID_PNG], { type: 'image/png' }) });
  assert.equal(await full, '');
  await retry;
  assert.equal(gallery.getStats().cachedMedia, 0);
  assert.equal(activeBlobs.size, 0);
  assert.equal(item.hydrated, true);
});

test('Gallery bounds registrations and releases all ids, including late replies', async t => {
  const { win, doc, setCascadeId } = createGalleryLifecycleEnv();
  const gallery = galleryMod.createCodexFlowGallery({ win, doc });
  t.after(() => gallery.destroy());
  const revoked = new Set();
  let issued = 0, resolveLate;
  win.fetch = async () => ({ ok: false });
  win.__agPrismCodexMediaRpc = raw => {
    const req = JSON.parse(raw);
    if (req.action === 'revoke') {
      assert.ok(req.mediaIds.length <= 1024);
      for (const id of req.mediaIds) revoked.add(id);
      return;
    }
    const mediaId = String(++issued).padStart(32, '0');
    const reply = () => win.__agPrismCodexMediaResolve(req.reqId, {
      ok: true, items: [{ ok: true, mediaId, url: 'http://127.0.0.1:49999/img/' + mediaId }],
    });
    if (issued === 1026) resolveLate = reply;
    else reply();
  };
  gallery.syncTurns([]);
  const load = i => gallery.hydrateItem({ kind: 'path', path: i + '.png' }, 'cid-1');
  for (let i = 0; i < 1025; i++) await load(i);
  const stats = gallery.getStats();
  assert.ok(stats.registeredMedia <= 1024 && stats.mediaById <= 128);
  assert.ok(!revoked.has(String(1025).padStart(32, '0')));
  const pending = load(1025);
  setCascadeId('cid-2');
  gallery.syncTurns([]);
  resolveLate();
  await pending;
  assert.equal(revoked.size, 1026);
  assert.equal(gallery.getStats().registeredMedia, 0);
  assert.equal(gallery.getStats().cachedMedia, 0);
});

test('Gallery rehydrates an item after its blob URLs were revoked by a conversation switch', async t => {
  const { win, doc, activeBlobs, revokedBlobs, setCascadeId } = createGalleryLifecycleEnv();
  const gallery = galleryMod.createCodexFlowGallery({ win, doc });
  t.after(() => gallery.destroy());
  gallery.syncTurns([]);
  const item = {
    kind: 'inline',
    mimeType: 'image/png',
    data: VALID_PNG.toString('base64'),
    displayName: 'switch.png',
    isSvg: false,
  };

  await gallery.hydrateItem(item, 'cid-1');
  const oldThumb = item.thumbUrl;
  const oldFull = item.fullUrl;
  assert.ok(oldThumb.startsWith('blob:'));
  assert.ok(oldFull.startsWith('blob:'));
  assert.equal(activeBlobs.has(oldThumb), true);
  assert.equal(activeBlobs.has(oldFull), true);

  setCascadeId('cid-2');
  gallery.syncTurns([]);
  assert.equal(activeBlobs.has(oldThumb), false);
  assert.equal(activeBlobs.has(oldFull), false);
  assert.ok(revokedBlobs.includes(oldThumb));
  assert.ok(revokedBlobs.includes(oldFull));
  assert.equal(item.hydrated, true);

  assert.equal(await gallery.ensureFullBlobUrl(item), '');
  assert.equal(item.hydrated, false);
  await gallery.hydrateItem(item, 'cid-2');
  assert.ok(item.thumbUrl.startsWith('blob:'));
  assert.ok(item.fullUrl.startsWith('blob:'));
  assert.notEqual(item.thumbUrl, oldThumb);
  assert.notEqual(item.fullUrl, oldFull);
  assert.equal(activeBlobs.has(item.thumbUrl), true);
  assert.equal(activeBlobs.has(item.fullUrl), true);

  setCascadeId('cid-1');
  gallery.syncTurns([]);
  await gallery.hydrateItem(item, 'cid-1');
  assert.ok(item.thumbUrl.startsWith('blob:'));
  assert.ok(item.fullUrl.startsWith('blob:'));
  assert.equal(activeBlobs.has(item.thumbUrl), true);
  assert.equal(activeBlobs.has(item.fullUrl), true);
});

test('Gallery preserves a host-owned direct blob URL during conversation reset', async t => {
  const { win, doc, activeBlobs, setCascadeId } = createGalleryLifecycleEnv();
  const gallery = galleryMod.createCodexFlowGallery({ win, doc });
  t.after(() => gallery.destroy());
  gallery.syncTurns([]);
  const hostBlob = 'blob:host-owned-image';
  const item = {
    kind: 'direct',
    directUrl: hostBlob,
    fullUrl: hostBlob,
    thumbUrl: hostBlob,
    hydrated: true,
  };

  setCascadeId('cid-2');
  gallery.syncTurns([]);
  assert.equal(item.fullUrl, hostBlob);
  assert.equal(item.thumbUrl, hostBlob);
  assert.equal(activeBlobs.has(hostBlob), false);
  await gallery.hydrateItem(item, 'cid-2');
  assert.equal(item.fullUrl, hostBlob);
  assert.equal(item.thumbUrl, hostBlob);
});
