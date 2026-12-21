import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  BUILTIN_DLC_CATALOG,
  DLC_MANIFEST_URL,
  createDlcManagerService,
  installPack,
  resolveVerifiedPeriodic3dDir,
  CLASSIC_THEME_MANIFEST,
  BLOCKED_DLC_EXTENSIONS,
  MAX_DLC_UNCOMPRESSED_BYTES,
  getThemeManifest,
  parseSafeZipBuffer,
  validateDlcPackManifest,
  getDlcState,
  installRemotePack,
  importOfflineZip,
  uninstallDlcPackage,
  uninstallPack,
} from '../src/daemon/dlc-manager-service.mjs';
import { DLC_PARADIGM_REGISTRY } from '../src/dlc/dlc-paradigm.mjs';
import { DEFAULT_DLC_MANIFEST_TIMEOUT_MS, DEFAULT_DLC_ZIP_TIMEOUT_MS, safeTrustedFetch } from '../src/dlc/dlc-zip.mjs';
import { PERIODIC_3D_TRUSTED_FILES, isTrustedFileDigest } from '../src/config/dlc-trust-roots.cjs';
import { execFileSync } from 'node:child_process';
import {
  buildPeriodic3dZip,
  buildWallpaperSceneEngineZip,
  computeExeSha256,
  registerWgcTrustedExeSha256,
} from '../scripts/build-dlc-pack.mjs';
import { executePrismDockAction } from '../src/daemon/prism-dock-rpc.mjs';
import { collectNativePluginEntries, createInstallManifestPayload } from '../scripts/build-common.mjs';
import { applyManifestAtomicUpgrade } from '../src/platform/install-manifest.cjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

function crc32Buf(buf) {
  if (typeof zlib.crc32 === 'function') return zlib.crc32(buf) >>> 0;
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * 纯 Node 构造测试用标准 ZIP Buffer（支持 Store/Deflate、自定义 externalFileAttributes 以构造 symlink 条目）
 */
function buildTestZip(entries) {
  const localParts = [];
  const cdParts = [];
  let offset = 0;

  for (const item of entries) {
    const nameBuf = Buffer.from(item.name, 'utf8');
    const rawData = Buffer.isBuffer(item.data) ? item.data : Buffer.from(String(item.data ?? ''), 'utf8');
    const method = item.method === 0 ? 0 : 8;
    const compData = method === 8 ? zlib.deflateRawSync(rawData) : rawData;
    const crc = crc32Buf(rawData);
    const extAttr = item.extAttr !== undefined ? item.extAttr : (0o100644 << 16);

    const lfh = Buffer.alloc(30);
    lfh.writeUInt32LE(0x04034b50, 0);
    lfh.writeUInt16LE(20, 4);
    lfh.writeUInt16LE(0, 6);
    lfh.writeUInt16LE(method, 8);
    lfh.writeUInt16LE(0, 10);
    lfh.writeUInt16LE(0, 12);
    lfh.writeUInt32LE(crc, 14);
    lfh.writeUInt32LE(compData.byteLength, 18);
    lfh.writeUInt32LE(rawData.byteLength, 22);
    lfh.writeUInt16LE(nameBuf.byteLength, 26);
    lfh.writeUInt16LE(0, 28);

    localParts.push(lfh, nameBuf, compData);

    const cdh = Buffer.alloc(46);
    cdh.writeUInt32LE(0x02014b50, 0);
    cdh.writeUInt16LE((3 << 8) | 20, 4);
    cdh.writeUInt16LE(20, 6);
    cdh.writeUInt16LE(0, 8);
    cdh.writeUInt16LE(method, 10);
    cdh.writeUInt16LE(0, 12);
    cdh.writeUInt16LE(0, 14);
    cdh.writeUInt32LE(crc, 16);
    cdh.writeUInt32LE(compData.byteLength, 20);
    cdh.writeUInt32LE(rawData.byteLength, 24);
    cdh.writeUInt16LE(nameBuf.byteLength, 28);
    cdh.writeUInt16LE(0, 30);
    cdh.writeUInt16LE(0, 32);
    cdh.writeUInt16LE(0, 34);
    cdh.writeUInt16LE(0, 36);
    cdh.writeUInt32LE(extAttr >>> 0, 38);
    cdh.writeUInt32LE(offset, 42);

    cdParts.push(cdh, nameBuf);
    offset += lfh.byteLength + nameBuf.byteLength + compData.byteLength;
  }

  const cdBuf = Buffer.concat(cdParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuf.byteLength, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, cdBuf, eocd]);
}

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeSha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function makeJsonResponse(obj, status = 200) {
  const body = Buffer.from(JSON.stringify(obj), 'utf8');
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/json', 'content-length': String(body.byteLength) }),
    async arrayBuffer() {
      return body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
    },
  };
}

function makeBinResponse(buf, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: new Headers({ 'content-type': 'application/zip', 'content-length': String(buf.byteLength) }),
    async arrayBuffer() {
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    },
  };
}

test('DLC_MANIFEST_URL constant & getThemeManifest builtin classic + installed theme + unknown fallback', () => {
  assert.equal(DLC_MANIFEST_URL, 'https://rmvdesi.github.io/obsidian-prism/dlc/manifest.json');

  const tmpBase = makeTempDir('prism-dlc-theme-');
  try {
    const classic = getThemeManifest('classic', { baseDir: tmpBase });
    assert.equal(classic.id, 'classic');
    assert.deepEqual(classic.capabilities, {
      palette: true,
      lightPreset: true,
      darkAura: true,
      accentTone: true,
      cornerStyle: true,
      logoInk: true,
    });
    assert.deepEqual(classic.capabilities, CLASSIC_THEME_MANIFEST.capabilities);

    // 未知或未安装主题自动安全回退至 classic
    assert.equal(getThemeManifest('non-existent-theme', { baseDir: tmpBase }).id, 'classic');
    assert.equal(getThemeManifest('../escape', { baseDir: tmpBase }).id, 'classic');

    // 安装自定义主题包后读取其 capabilities
    const themeManifest = {
      id: 'aurora-glass',
      kind: 'theme',
      name: 'Aurora Glass',
      version: '1.2.0',
      minPrismVersion: '1.0.9',
      license: 'GPL-3.0-only',
      capabilities: {
        palette: true,
        lightPreset: false,
        darkAura: true,
        accentTone: true,
        cornerStyle: false,
        logoInk: true,
      },
      integrity: { algorithm: 'sha256', files: { 'theme.css': makeSha256(Buffer.from(':root { --ag-prism-aurora: 1; }\n')) } },
    };
    const zipBuf = buildTestZip([
      { name: 'manifest.json', data: JSON.stringify(themeManifest) },
      { name: 'theme.css', data: ':root { --ag-prism-aurora: 1; }\n' },
    ]);
    const zipFile = path.join(tmpBase, 'aurora-glass.zip');
    fs.writeFileSync(zipFile, zipBuf);

    const imp = importOfflineZip(zipFile, { baseDir: tmpBase });
    assert.equal(imp.ok, true);

    const loaded = getThemeManifest('aurora-glass', { baseDir: tmpBase });
    assert.equal(loaded.id, 'aurora-glass');
    assert.equal(loaded.builtin, false);
    assert.deepEqual(loaded.capabilities, { ...themeManifest.capabilities, supportsWallpaper: false, supportsMascot: false });
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('Pure Node ZIP parser blocks Zip-Slip, symlink entries, 64 MiB limit, and executable/backend extensions', () => {
  const baseManifest = JSON.stringify({
    id: 'safe-pack',
    version: '1.0.0',
    minPrismVersion: '1.0.9',
    license: 'GPL-3.0-only',
  });

  // 1) Zip-Slip: .., drive letter, leading slash, backslash, null byte
  for (const badName of ['../evil.txt', 'a/../../evil.txt', '/etc/passwd', 'C:/Windows/evil.txt', 'a\\b.txt', 'bad\0name.txt']) {
    const z = buildTestZip([
      { name: 'manifest.json', data: baseManifest },
      { name: badName, data: 'x' },
    ]);
    const res = parseSafeZipBuffer(z);
    assert.equal(res.ok, false, `Zip-Slip path must be rejected: ${badName}`);
    assert.equal(res.error, 'zip_slip_detected');
  }

  // 2) Symlink 条目（Unix externalFileAttributes 0o120000）必须拦截
  const symZip = buildTestZip([
    { name: 'manifest.json', data: baseManifest },
    { name: 'link.css', data: '/etc/passwd', extAttr: (0o120777 << 16) },
  ]);
  const symRes = parseSafeZipBuffer(symZip);
  assert.equal(symRes.ok, false);
  assert.equal(symRes.error, 'zip_symlink_not_allowed');

  // 3) 64 MiB 超限拦截（利用高压缩比全零 Deflate 构造 >64 MiB 真实解压体积，内存极小）
  const over64MiB = Buffer.alloc(MAX_DLC_UNCOMPRESSED_BYTES + 1024, 0);
  const bombZip = buildTestZip([
    { name: 'manifest.json', data: baseManifest },
    { name: 'huge.bin', data: over64MiB, method: 8 },
  ]);
  assert.ok(bombZip.byteLength < 256 * 1024, 'Compressed test bomb should stay compact');
  const bombRes = parseSafeZipBuffer(bombZip);
  assert.equal(bombRes.ok, false);
  assert.equal(bombRes.error, 'zip_size_limit_exceeded');

  // 4) 严格黑名单拦截可执行与后端代码后缀（含大小写不敏感 .EXE / .MJS）
  for (const ext of [...BLOCKED_DLC_EXTENSIONS, '.EXE', '.MJS', '.Cjs', '.Ps1']) {
    const badZip = buildTestZip([
      { name: 'manifest.json', data: baseManifest },
      { name: `payload${ext}`, data: 'bad' },
    ]);
    const r = parseSafeZipBuffer(badZip);
    assert.equal(r.ok, false, `Extension ${ext} must be blocked`);
    assert.equal(r.error, 'dlc_disallowed_extension');
  }

  // 5) RMvdesi/prism-periodic-console GPL-3.0 声明规范校验
  const gplOk = validateDlcPackManifest({
    id: 'periodic-console-3d',
    kind: 'ui-addon',
    version: '1.0.0',
    minPrismVersion: '1.0.9',
    license: 'GPL-3.0-only',
    upstream: 'RMvdesi/prism-periodic-console',
    integrity: { algorithm: 'sha256', files: { 'license.txt': makeSha256(Buffer.from('GPL-3.0-only')) } },
  });
  assert.equal(gplOk.ok, true);
  const gplBad = validateDlcPackManifest({
    id: 'periodic-console-3d',
    kind: 'ui-addon',
    version: '1.0.0',
    minPrismVersion: '1.0.9',
    license: 'Proprietary',
    upstream: 'RMvdesi/prism-periodic-console',
    integrity: { algorithm: 'sha256', files: { 'license.txt': makeSha256(Buffer.from('license')) } },
  });
  assert.equal(gplBad.ok, false);
  assert.equal(gplBad.error, 'gpl3_license_required');
});

test('installRemotePack enforces HTTPS + SHA-256 verification (0 disk write on mismatch) and atomic extract on match', async () => {
  const tmpBase = makeTempDir('prism-dlc-remote-');
  try {
    const manifest = {
      id: 'neon-pack',
      kind: 'theme',
      name: 'Neon Pack',
      version: '1.0.1',
      minPrismVersion: '1.0.9',
      license: 'GPL-3.0-only',
      capabilities: { palette: true, lightPreset: true, darkAura: true, accentTone: true, cornerStyle: true, logoInk: false },
      integrity: { algorithm: 'sha256', files: { 'assets/palette.json': makeSha256(Buffer.from('{"tone":"neon"}\n')) } },
    };
    const zipBuf = buildTestZip([
      { name: 'manifest.json', data: JSON.stringify(manifest) },
      { name: 'assets/palette.json', data: '{"tone":"neon"}\n' },
    ]);
    const validSha = makeSha256(zipBuf);
    const wrongSha = '0'.repeat(64);
    const packUrl = 'https://rmvdesi.github.io/obsidian-prism/dlc/neon-pack-1.0.1.zip';

    const mockDns = async () => [{ address: '185.199.108.153', family: 4 }];
    const mockFetch = async (url) => {
      if (url === DLC_MANIFEST_URL) {
        return makeJsonResponse({
          packs: [{ id: 'neon-pack', name: 'Neon Pack', version: '1.0.1', url: packUrl, sha256: wrongSha }],
        });
      }
      if (url === packUrl) return makeBinResponse(zipBuf);
      return makeJsonResponse({ error: 'not_found' }, 404);
    };

    // 1) SHA-256 校验失败：严格零落盘
    const failRes = await installRemotePack('neon-pack', {
      baseDir: tmpBase,
      fetchFn: mockFetch,
      dnsLookup: mockDns,
    });
    assert.equal(failRes.ok, false);
    assert.equal(failRes.error, 'sha256_mismatch');
    assert.equal(fs.existsSync(path.join(tmpBase, 'dlc', 'neon-pack')), false, 'SHA-256 mismatch must leave 0 files on disk');

    // 2) DNS 重绑定/SSRF 私有 IP 拦截
    const ssrfRes = await installRemotePack('neon-pack', {
      baseDir: tmpBase,
      packMeta: { id: 'neon-pack', url: packUrl, sha256: validSha },
      fetchFn: mockFetch,
      dnsLookup: async () => [{ address: '127.0.0.1', family: 4 }],
    });
    assert.equal(ssrfRes.ok, false);
    assert.equal(fs.existsSync(path.join(tmpBase, 'dlc', 'neon-pack')), false);

    // 3) SHA-256 完全匹配：原子解压落盘成功
    const okRes = await installRemotePack('neon-pack', {
      baseDir: tmpBase,
      packMeta: { id: 'neon-pack', url: packUrl, sha256: validSha },
      fetchFn: mockFetch,
      dnsLookup: mockDns,
    });
    assert.equal(okRes.ok, true);
    assert.equal(okRes.id, 'neon-pack');
    assert.equal(fs.existsSync(path.join(tmpBase, 'dlc', 'neon-pack', 'assets', 'palette.json')), true);
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('getDlcState showDownloadableContent=false (0 network, keeps installed & uninstallable), offline silent fallback & uninstallPack freedBytes', async () => {
  const tmpBase = makeTempDir('prism-dlc-state-');
  try {
    const contentData = 'A'.repeat(4096);
    const zipBuf = buildTestZip([
      {
        name: 'manifest.json',
        data: JSON.stringify({
          id: 'crystal-pack',
          kind: 'theme',
          name: 'Crystal Pack',
          version: '1.0.0',
          minPrismVersion: '1.0.9',
          license: 'GPL-3.0-only',
          integrity: { algorithm: 'sha256', files: { 'textures/grain.txt': makeSha256(Buffer.from(contentData)) } },
        }),
      },
      { name: 'textures/grain.txt', data: contentData },
    ]);
    const zipPath = path.join(tmpBase, 'crystal-pack.zip');
    fs.writeFileSync(zipPath, zipBuf);
    assert.equal(importOfflineZip(zipPath, { baseDir: tmpBase }).ok, true);

    // 1) showDownloadableContent === false：严格 0 联网，但保留已安装 DLC 且支持卸载
    let fetchCalls = 0;
    const hiddenState = await getDlcState({
      showDownloadableContent: false,
      baseDir: tmpBase,
      fetchFn: async () => {
        fetchCalls += 1;
        throw new Error('must_not_fetch_when_disabled');
      },
    });
    assert.equal(fetchCalls, 0, 'Must perform 0 network requests when showDownloadableContent=false');
    assert.equal(hiddenState.ok, true);
    assert.equal(hiddenState.offline, false);
    assert.equal(hiddenState.installed.length, 1);
    assert.equal(hiddenState.packs.length, 1);
    assert.equal(hiddenState.installed[0].id, 'crystal-pack');
    assert.equal(hiddenState.installed[0].removable, true);

    // 2) 断网/请求异常静默返回 { ok: true, offline: true, packs, installed }（包含本地离线内置 DLC wallpaper-scene-engine），0 抛异常
    const offlineState = await getDlcState({
      showDownloadableContent: true,
      baseDir: tmpBase,
      dnsLookup: async () => [{ address: '185.199.108.153', family: 4 }],
      fetchFn: async () => {
        throw new Error('ENETUNREACH');
      },
    });
    assert.equal(offlineState.ok, true);
    assert.equal(offlineState.offline, true);
    assert.equal(offlineState.installed.length, 1);
    assert.equal(offlineState.installed[0].id, 'crystal-pack');
    assert.ok(offlineState.packs.some((p) => p.id === 'crystal-pack' && p.installed === true));
    assert.ok(offlineState.packs.some((p) => p.id === 'wallpaper-scene-engine' && p.installed === false));

    // 3) uninstallPack 真删目录并返回释放字节数 freedBytes
    const packDir = path.join(tmpBase, 'dlc', 'crystal-pack');
    assert.equal(fs.existsSync(packDir), true);
    const unRes = uninstallPack('crystal-pack', { baseDir: tmpBase });
    assert.equal(unRes.ok, true);
    assert.equal(unRes.removed, true);
    assert.ok(unRes.freedBytes >= 4096, `Expected freedBytes >= 4096, got ${unRes.freedBytes}`);
    assert.equal(fs.existsSync(packDir), false, 'Pack directory must be physically deleted');
  } finally {
    fs.rmSync(tmpBase, { recursive: true, force: true });
  }
});

test('builders-studio.cjs smoothly degrades keyboard3d to standard 2D when 3D assets (keyboard-3d-gl.js / pbr-grain-assets.js) are missing', () => {
  const { createStudioChannelBuilders } = require(path.join(ROOT_DIR, 'src', 'channels', 'builders-studio.cjs'));
  const srcPeriodicDir = path.join(ROOT_DIR, 'vendor', 'periodic-picker');

  // 在隔离临时 rootDir 复制 2D 所需文件与 stub，故意缺失 keyboard-3d-gl.js 与 pbr-grain-assets.js
  const tmpRoot = makeTempDir('prism-studio-fallback-');
  try {
    const dstPeriodicDir = path.join(tmpRoot, 'vendor', 'periodic-picker');
    fs.mkdirSync(dstPeriodicDir, { recursive: true });
    for (const f of [
      'periodic-picker-stub.js',
      'model-catalog.js',
      'host-bridge.js',
      'orch-live-badge.js',
      'periodic-2d-style.js',
      'periodic-2d-view.js',
      'periodic-2d-sync.js',
      'periodic-2d-picker.js',
      'periodic-picker.js',
    ]) {
      fs.copyFileSync(path.join(srcPeriodicDir, f), path.join(dstPeriodicDir, f));
    }

    const memCache = new Map();
    const bundleCache = {
      getChannelMemCache: (name) => memCache.get(name) || null,
      resolveChannelAssetsWithDiskCache: ({ channelName, sig, compileFn }) => {
        const built = { sig, ...compileFn() };
        memCache.set(channelName, built);
        return built;
      },
    };
    const builders = createStudioChannelBuilders({
      rootDir: tmpRoot,
      readConfig: () => ({ periodicModelPicker: 'keyboard3d', language: 'zh-CN' }),
      detectSystemUiLocale: () => 'zh-CN',
      bundleCache,
    });

    const opts = { dlcDir: path.join(tmpRoot, 'dlc'), noDiskCache: true };
    assert.equal(builders.hasPeriodicPicker3dAssets(opts), false);

    // 1) Stub 表达式自动平滑降级为 standard
    const stubExpr = builders.buildPeriodicPickerStubExpression(
      { periodicModelPicker: 'keyboard3d', language: 'zh-CN' },
      opts
    );
    assert.ok(stubExpr.includes('targetMode="standard"'), 'Stub must degrade targetMode to standard when 3D assets missing');

    // 2) Full 表达式自动平滑降级为 standard（打入 2D 模块，不含 3D 渲染器实现，与 standard 模式 100% 一致，不白屏返回空串）
    const expr = builders.buildPeriodicPickerExpression(
      { periodicModelPicker: 'keyboard3d', language: 'zh-CN' },
      opts
    );
    const standardExpr = builders.buildPeriodicPickerExpression(
      { periodicModelPicker: 'standard', language: 'zh-CN' },
      opts
    );
    assert.ok(expr.length > 1000, 'Fallback 2D bundle expression must be non-empty');
    assert.ok(expr.includes('const targetMode = "standard";'), 'Must smoothly degrade targetMode to standard');
    assert.equal(expr.includes('__agPeriodic2dPicker'), true, 'Fallback expression must bundle 2D picker runtime');
    assert.equal(expr.includes('createKeyboard3DRenderer'), false, 'Fallback expression must not embed missing 3D WebGL renderer');
    assert.equal(expr, standardExpr, 'Degraded keyboard3d output must match standard 2D output identically');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('official 3D archive installs via explicit ZIP, hosted catalog, local archive and source checkout', async () => {
  const root = makeTempDir('prism-periodic-install-');
  const id = 'periodic-keyboard-3d';
  const pluginDir = path.join(root, 'plugin');
  const catalog = BUILTIN_DLC_CATALOG.find((pack) => pack.id === id);
  const outDir = path.join(pluginDir, 'dist', 'dlc');
  const built = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir });
  const zip = fs.readFileSync(built.zipPath);
  const catalogJson = JSON.parse(fs.readFileSync(built.manifestPath, 'utf8'));
  const fetchFn = async (url) => url === DLC_MANIFEST_URL ? makeJsonResponse(catalogJson) : makeBinResponse(zip);
  const missingCatalog = async () => makeJsonResponse({ packs: [] });
  const offline = async () => { throw new Error('offline'); };
  const dnsLookup = async () => [{ address: '185.199.108.153', family: 4 }];
  const dlcOpts = (tag) => ({ dlcDir: path.join(root, tag), pluginDir, dnsLookup });
  try {
    assert.equal(catalog.estimatedBytes, 1510000);
    assert.equal(catalog.localZipSupported, true);
    assert.equal(built.sha256, makeSha256(zip));
    assert.deepEqual(catalogJson.packs[0].files, built.files);
    assert.equal(built.files.length, 6);
    const explicit = await installPack(id, { ...dlcOpts('explicit'), zipPath: built.zipPath, fetchFn: () => assert.fail('explicit ZIP used network') });
    assert.equal(explicit.ok, true);
    for (const file of built.files) {
      assert.equal(makeSha256(fs.readFileSync(path.join(explicit.installDir, file))), explicit.manifest.integrity.files[file]);
    }
    const service = createDlcManagerService(dlcOpts('remote'));
    assert.equal((await service.installRemotePack(id, { fetchFn })).ok, true);
    const badCatalog = { packs: [{ ...catalogJson.packs[0], sha256: '0'.repeat(64) }] };
    const bad = await installPack(id, { ...dlcOpts('bad'), fetchFn: async (url) => url === DLC_MANIFEST_URL ? makeJsonResponse(badCatalog) : makeBinResponse(zip) });
    assert.equal(bad.error, 'sha256_mismatch');
    assert.equal(fs.existsSync(path.join(root, 'bad', id)), false);
    assert.equal((await installPack(id, { ...dlcOpts('prebuilt'), fetchFn: missingCatalog })).ok, true);

    const sourceRoot = path.join(root, 'source');
    const pickerDir = path.join(sourceRoot, 'vendor', 'periodic-picker');
    fs.mkdirSync(pickerDir, { recursive: true });
    fs.writeFileSync(path.join(sourceRoot, '.git'), 'worktree fixture');
    for (const name of built.files) {
      fs.copyFileSync(path.join(ROOT_DIR, 'vendor', 'periodic-picker', name), path.join(pickerDir, name));
    }
    assert.equal((await installPack(id, { ...dlcOpts('built'), rootDir: sourceRoot, fetchFn: offline })).ok, true);
    assert.equal(fs.existsSync(path.join(sourceRoot, 'dist')), false);

    fs.unlinkSync(built.zipPath);
    const unavailable = await installPack(id, { ...dlcOpts('unavailable'), fetchFn: offline });
    assert.equal(unavailable.code, 'dlc_download_failed');
    assert.deepEqual(Object.keys(unavailable.humanError), ['what', 'why', 'action']);
    assert.equal(fs.existsSync(path.join(root, 'unavailable', id)), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Ch8 reads only verified DLC bytes and the install manifest removes old 3D source copies', () => {
  const root = makeTempDir('prism-periodic-channel-');
  const dlcDir = path.join(root, 'dlc');
  const pluginDir = path.join(root, 'plugin');
  const cdp = require('../cdp.js');
  const cfg = { periodicModelPicker: 'keyboard3d', language: 'en' };
  const opts = { dlcDir, noDiskCache: true };
  const id = 'periodic-keyboard-3d';
  try {
    const built = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: path.join(root, 'archive') });
    const removedPaths = built.files.map((name) => `vendor/periodic-picker/${name}`);
    const entries = collectNativePluginEntries();
    const managedFiles = new Set(entries.map((entry) => entry.name));
    for (const rel of removedPaths) assert.equal(managedFiles.has(`native-plugin/${rel}`), false, rel);
    assert.ok(managedFiles.has('native-plugin/vendor/periodic-picker/periodic-2d-picker.js'));
    const { manifest } = createInstallManifestPayload({ pluginEntries: entries });
    for (const rel of removedPaths) {
      assert.ok(manifest.obsoletePaths.includes(rel), rel);
      const legacy = path.join(pluginDir, rel);
      fs.mkdirSync(path.dirname(legacy), { recursive: true });
      fs.writeFileSync(legacy, 'old 3D source');
    }
    const stagedFiles = new Map(entries.map(({ name, data }) => [name.slice('native-plugin/'.length), data]));
    const configPath = path.join(pluginDir, 'config.json');
    fs.writeFileSync(configPath, JSON.stringify(cfg));
    applyManifestAtomicUpgrade({ targetDir: pluginDir, stagedFiles, manifest, scope: 'plugin' });
    for (const rel of removedPaths) assert.equal(fs.existsSync(path.join(pluginDir, rel)), false, rel);
    assert.deepEqual(JSON.parse(fs.readFileSync(configPath, 'utf8')), cfg);

    const standard = cdp.buildPeriodicPickerExpression({ ...cfg, periodicModelPicker: 'standard' }, opts);
    assert.equal(cdp.buildPeriodicPickerExpression(cfg, opts), standard);
    const install = importOfflineZip(built.zipPath, { dlcDir });
    assert.equal(install.ok, true);
    assert.equal(resolveVerifiedPeriodic3dDir({ dlcDir }), install.installDir);
    const installedCdp = require(path.join(pluginDir, 'cdp.js'));
    const expr = installedCdp.buildPeriodicPickerExpression(cfg, opts);
    assert.ok(Buffer.byteLength(expr, 'utf8') <= 820 * 1024);
    assert.match(expr, /const targetMode = "keyboard3d";/);
    assert.match(expr, /createKeyboard3DRenderer/);
    assert.match(cdp.buildPeriodicPickerStubExpression(cfg, opts), /targetMode="keyboard3d"/);
    const memoryPath = path.join(pluginDir, 'backups', 'snapshots', 'module-memory.json');
    fs.mkdirSync(path.dirname(memoryPath), { recursive: true });
    fs.writeFileSync(memoryPath, JSON.stringify({ sleepingDlcs: { [id]: { parentModule: 'periodicModelPicker' } } }));
    assert.equal(installedCdp.buildPeriodicPickerExpression(cfg, opts), standard);
    fs.unlinkSync(memoryPath);
    const metaPath = path.join(install.installDir, '.dlc-meta.json');
    const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
    fs.writeFileSync(metaPath, JSON.stringify({ ...meta, sleeping: true }));
    assert.equal(cdp.buildPeriodicPickerExpression(cfg, opts), standard);
    fs.writeFileSync(metaPath, JSON.stringify(meta));
    fs.appendFileSync(path.join(install.installDir, 'keyboard-3d-gl.js'), '// changed');
    assert.equal(resolveVerifiedPeriodic3dDir({ dlcDir }), null);
    assert.equal(cdp.buildPeriodicPickerExpression(cfg, opts), standard);

    assert.equal(uninstallPack(id, { pluginDir, dlcDir }).ok, true);
    assert.equal(fs.existsSync(install.installDir), false);
    assert.equal(JSON.parse(fs.readFileSync(configPath, 'utf8')).periodicModelPicker, 'standard');
    assert.equal(cdp.buildPeriodicPickerExpression(cfg, opts), standard);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('officialTrustedReleases matches repo periodic-picker hashes & uninstall retry serializes with installPack while blocking importOfflineZip', async () => {
  const root = makeTempDir('prism-periodic-b1-b3-');
  const dlcDir = path.join(root, 'dlc');
  const configDir = path.join(root, 'config');
  fs.mkdirSync(configDir, { recursive: true });
  const id = 'periodic-keyboard-3d';
  try {
    // 1) Verify officialTrustedReleases 6 file SHA-256 digests match vendor/periodic-picker/*
    const trustedFiles = DLC_PARADIGM_REGISTRY['ui-addon'].officialTrustedReleases[id]?.files;
    assert.ok(trustedFiles && Object.keys(trustedFiles).length === 6);
    for (const [name, hashes] of Object.entries(trustedFiles)) {
      const actual = makeSha256(fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'periodic-picker', name)));
      assert.ok(Array.isArray(hashes) && hashes.includes(actual), `officialTrustedReleases mismatch for ${name}`);
    }

    // 2) Install once, then start uninstallDlcPackage with retryDelaysMs wait
    const built = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: path.join(root, 'archive') });
    assert.equal(importOfflineZip(built.zipPath, { dlcDir }).ok, true);

    let rmCalls = 0;
    const uninstallPromise = uninstallDlcPackage(id, {
      dlcDir,
      geminiConfigDir: configDir,
      retryDelaysMs: [90],
      rmSyncImpl(target, options) {
        rmCalls += 1;
        if (rmCalls === 1) {
          const err = new Error('busy');
          err.code = 'EBUSY';
          throw err;
        }
        fs.rmSync(target, options);
      },
    });
    await new Promise((r) => setTimeout(r, 15));

    // During retryDelaysMs wait, synchronous importOfflineZip and uninstallPack return dlc_operation_in_progress
    const blockedImport = importOfflineZip(built.zipPath, { dlcDir });
    assert.equal(blockedImport.ok, false);
    assert.equal(blockedImport.code, 'dlc_operation_in_progress');

    const blockedUninstall = uninstallPack(id, { dlcDir, geminiConfigDir: configDir });
    assert.equal(blockedUninstall.ok, false);
    assert.equal(blockedUninstall.code, 'dlc_operation_in_progress');

    // Queued async installPack waits until uninstall finishes retrying and never gets deleted by the retry
    const reinstallPromise = installPack(id, { dlcDir, zipPath: built.zipPath });
    const [unRes, reRes] = await Promise.all([uninstallPromise, reinstallPromise]);
    assert.equal(unRes.ok, true, unRes.error);
    assert.equal(reRes.ok, true, reRes.error);
    assert.equal(rmCalls, 2);
    assert.equal(fs.existsSync(path.join(dlcDir, id, 'keyboard-3d-gl.js')), true, 'Reinstalled pack must survive prior uninstall retry');

    // 3) Concurrent uninstallDlcPackage bumps epoch and supersedes prior waiting retry
    let firstRmCalls = 0;
    const firstUn = uninstallDlcPackage(id, {
      dlcDir,
      geminiConfigDir: configDir,
      retryDelaysMs: [80],
      rmSyncImpl() {
        firstRmCalls += 1;
        const err = new Error('busy');
        err.code = 'EBUSY';
        throw err;
      },
    });
    await new Promise((r) => setTimeout(r, 15));
    const secondUn = uninstallDlcPackage(id, { dlcDir, geminiConfigDir: configDir });
    const [r1, r2] = await Promise.all([firstUn, secondUn]);
    assert.equal(r1.ok, false);
    assert.equal(r1.code, 'dlc_uninstall_superseded');
    assert.equal(firstRmCalls, 1);
    assert.equal(r2.ok, true);
    assert.equal(fs.existsSync(path.join(dlcDir, id)), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('periodic-keyboard-3d trust root enforces 1.1.0, blocks remoteCatalogVerified bypass, and builders-studio rejects 1.0.0 / forged meta', async () => {
  const root = makeTempDir('prism-periodic-trust-');
  const id = 'periodic-keyboard-3d';
  const cdp = require(path.join(ROOT_DIR, 'cdp.js'));
  const cfg = { periodicModelPicker: 'keyboard3d', language: 'en' };
  const fileNames = [
    'pbr-grain-assets.js',
    'audio-fx.js',
    'oled-cyber-screen.js',
    'keyboard-3d-gl.js',
    'bento-ui.js',
    'periodic-picker.js',
  ];
  try {
    // 1) buildPeriodic3dZip emits 1.1.0 with minPrismVersion 1.0.9 and accurate integrity.files
    const built = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: path.join(root, 'out') });
    assert.equal(built.version, '1.1.0');
    assert.equal(built.minPrismVersion, '1.0.9');
    const parsedZip = parseSafeZipBuffer(fs.readFileSync(built.zipPath));
    assert.equal(parsedZip.ok, true);
    const builtManifest = JSON.parse(parsedZip.entries.find((e) => e.path === 'dlc.manifest.json').data.toString('utf8'));
    assert.equal(builtManifest.version, '1.1.0');
    assert.equal(builtManifest.compat.minPrismVersion, '1.0.9');
    for (const name of fileNames) {
      assert.equal(builtManifest.integrity.files[name], makeSha256(fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'periodic-picker', name))));
    }

    // 2) installRemotePack still rejects tampered files and old 1.0.0 version (no remoteCatalogVerified bypass)
    const dnsLookup = async () => [{ address: '185.199.108.153', family: 4 }];
    const officialPayload = Object.fromEntries(fileNames.map((name) => [name, fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'periodic-picker', name))]));
    const makeRemoteZip = (version, overrides = {}) => {
      const payload = { ...officialPayload, ...overrides };
      const manifest = {
        id,
        kind: 'ui-addon',
        parentModule: 'periodicModelPicker',
        name: '3D Periodic Keyboard',
        version,
        compat: { minPrismVersion: '1.0.9' },
        license: 'GPL-3.0-only',
        integrity: {
          algorithm: 'sha256',
          files: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, makeSha256(Buffer.from(v))])),
        },
      };
      return buildTestZip([
        { name: 'dlc.manifest.json', data: JSON.stringify(manifest) },
        ...Object.entries(payload).map(([name, data]) => ({ name, data })),
      ]);
    };

    const tamperedZip = makeRemoteZip('1.1.0', { 'keyboard-3d-gl.js': Buffer.from('const tampered = 1;') });
    const tamperedMeta = {
      id, kind: 'ui-addon', version: '1.1.0',
      url: 'https://rmvdesi.github.io/obsidian-prism/dlc/periodic-keyboard-3d-tampered.zip',
      sha256: makeSha256(tamperedZip), sizeBytes: tamperedZip.byteLength,
    };
    const tamperedRes = await installRemotePack(id, {
      dlcDir: path.join(root, 'remote-tamper'),
      dnsLookup,
      packMeta: tamperedMeta,
      fetchFn: async () => makeBinResponse(tamperedZip),
    });
    assert.equal(tamperedRes.ok, false);
    assert.equal(tamperedRes.code, 'dlc_untrusted_ui_addon');
    assert.equal(tamperedRes.reason, 'untrusted_ui_addon_hash');

    const oldZip = makeRemoteZip('1.0.0');
    const oldMeta = {
      id, kind: 'ui-addon', version: '1.0.0',
      url: 'https://rmvdesi.github.io/obsidian-prism/dlc/periodic-keyboard-3d-v1.0.0.zip',
      sha256: makeSha256(oldZip), sizeBytes: oldZip.byteLength,
    };
    const oldRes = await installRemotePack(id, {
      dlcDir: path.join(root, 'remote-old'),
      dnsLookup,
      packMeta: oldMeta,
      fetchFn: async () => makeBinResponse(oldZip),
    });
    assert.equal(oldRes.ok, false);
    assert.equal(oldRes.code, 'dlc_untrusted_ui_addon');
    assert.equal(oldRes.reason, 'untrusted_ui_addon_version');

    const officialZip = fs.readFileSync(built.zipPath);
    const officialRemoteRes = await installRemotePack(id, {
      dlcDir: path.join(root, 'remote-ok'),
      dnsLookup,
      packMeta: {
        id, kind: 'ui-addon', version: '1.1.0',
        url: built.url, sha256: built.sha256, sizeBytes: built.sizeBytes,
      },
      fetchFn: async () => makeBinResponse(officialZip),
    });
    assert.equal(officialRemoteRes.ok, true);

    // 3) builders-studio.cjs rejects old 1.0.0 3D DLC and forged .dlc-meta.json with untrusted hashes -> falls back to standard 2D
    const standardExpr = cdp.buildPeriodicPickerExpression({ ...cfg, periodicModelPicker: 'standard' }, { noDiskCache: true });

    const installDiskFixture = (tag, version, overrides = {}) => {
      const dlcDir = path.join(root, tag);
      const packDir = path.join(dlcDir, id);
      fs.mkdirSync(packDir, { recursive: true });
      const payload = { ...officialPayload, ...overrides };
      for (const [name, data] of Object.entries(payload)) {
        fs.writeFileSync(path.join(packDir, name), data);
      }
      const manifest = {
        id,
        kind: 'ui-addon',
        parentModule: 'periodicModelPicker',
        name: '3D Periodic Keyboard',
        version,
        compat: { minPrismVersion: '1.0.9' },
        license: 'GPL-3.0-only',
        integrity: {
          algorithm: 'sha256',
          files: Object.fromEntries(Object.entries(payload).map(([k, v]) => [k, makeSha256(Buffer.from(v))])),
        },
      };
      const manifestData = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
      fs.writeFileSync(path.join(packDir, 'dlc.manifest.json'), manifestData);
      fs.writeFileSync(path.join(packDir, '.dlc-meta.json'), JSON.stringify({
        id, version, source: 'offline', manifestSha256: makeSha256(manifestData),
      }));
      return dlcDir;
    };

    const oldDiskDlcDir = installDiskFixture('disk-old-100', '1.0.0');
    assert.equal(resolveVerifiedPeriodic3dDir({ dlcDir: oldDiskDlcDir }), null);
    assert.equal(cdp.buildPeriodicPickerExpression(cfg, { dlcDir: oldDiskDlcDir, noDiskCache: true }), standardExpr);

    const forgedDiskDlcDir = installDiskFixture('disk-forged-110', '1.1.0', {
      'keyboard-3d-gl.js': Buffer.from('window.__forged3d = true;'),
    });
    assert.equal(resolveVerifiedPeriodic3dDir({ dlcDir: forgedDiskDlcDir }), null);
    assert.equal(cdp.buildPeriodicPickerExpression(cfg, { dlcDir: forgedDiskDlcDir, noDiskCache: true }), standardExpr);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('resolveVerifiedPeriodic3dDir and dlc-state both accept valid manifest.json-only periodic-keyboard-3d v1.1.0 pack', async () => {
  const root = makeTempDir('prism-periodic-manifest-compat-');
  const dlcDir = path.join(root, 'dlc');
  const id = 'periodic-keyboard-3d';
  const packDir = path.join(dlcDir, id);
  const fileNames = [
    'pbr-grain-assets.js',
    'audio-fx.js',
    'oled-cyber-screen.js',
    'keyboard-3d-gl.js',
    'bento-ui.js',
    'periodic-picker.js',
  ];
  try {
    fs.mkdirSync(packDir, { recursive: true });
    const integrityFiles = {};
    for (const name of fileNames) {
      const buf = fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'periodic-picker', name));
      fs.writeFileSync(path.join(packDir, name), buf);
      integrityFiles[name] = makeSha256(buf);
    }
    const manifest = {
      id,
      kind: 'ui-addon',
      parentModule: 'periodicModelPicker',
      name: '3D Periodic Keyboard',
      version: '1.1.0',
      compat: { minPrismVersion: '1.0.9' },
      license: 'GPL-3.0-only',
      integrity: { algorithm: 'sha256', files: integrityFiles },
    };
    // Only write manifest.json (no dlc.manifest.json, no .dlc-meta.json)
    fs.writeFileSync(path.join(packDir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

    assert.equal(resolveVerifiedPeriodic3dDir({ dlcDir }), packDir);
    const state = await getDlcState({ dlcDir, showDownloadableContent: false });
    assert.equal(state.ok, true);
    const entry = state.installed.find((p) => p.id === id);
    assert.ok(entry, 'dlc-state must discover manifest.json-only periodic-keyboard-3d');
    assert.equal(entry.verified, true);
    assert.equal(entry.corrupted, false);

    // Also verify offline ZIP using manifest.json installs and validates cleanly
    const zipBuf = buildTestZip([
      { name: 'manifest.json', data: JSON.stringify(manifest) },
      ...fileNames.map((name) => ({ name, data: fs.readFileSync(path.join(ROOT_DIR, 'vendor', 'periodic-picker', name)) })),
    ]);
    const zipPath = path.join(root, 'periodic-manifest-only.zip');
    fs.writeFileSync(zipPath, zipBuf);
    const dlcDir2 = path.join(root, 'dlc2');
    const imp = importOfflineZip(zipPath, { dlcDir: dlcDir2 });
    assert.equal(imp.ok, true, imp.error);
    assert.equal(resolveVerifiedPeriodic3dDir({ dlcDir: dlcDir2 }), path.join(dlcDir2, id));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('buildWallpaperSceneEngineZip builds compliant v1.1.0 engine-dlc archive without requiring .NET 8', () => {
  const root = makeTempDir('prism-build-wgc-dlc-');
  const fakeExePath = path.join(root, 'obsidian-prism-wgc-bridge.exe');
  const outDir = path.join(root, 'out');
  try {
    const exeBytes = Buffer.from('MZ-FAKE-WGC-BRIDGE-V110-PAYLOAD');
    fs.writeFileSync(fakeExePath, exeBytes);
    const built = buildWallpaperSceneEngineZip({
      exePath: fakeExePath,
      outDir,
      version: '1.1.0',
      releaseTag: 'v1.0.9-beta.2',
      allowUnregisteredDevExe: true,
    });
    assert.equal(built.ok, true);
    assert.equal(built.id, 'wallpaper-scene-engine');
    assert.equal(built.version, '1.1.0');
    assert.equal(built.protocolVersion, 2);
    assert.deepEqual(built.capabilities, { controlToken: true, bakeDir: true });
    assert.equal(built.url, 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.9-beta.2/wallpaper-scene-engine-v1.1.0.zip');
    assert.equal(fs.existsSync(built.zipPath), true);
    assert.equal(fs.existsSync(built.manifestPath), true);

    const parsed = parseSafeZipBuffer(fs.readFileSync(built.zipPath), { kind: 'engine-dlc' });
    assert.equal(parsed.ok, true);
    const manifestEntry = parsed.entries.find((e) => e.path === 'dlc.manifest.json');
    assert.ok(manifestEntry, 'ZIP must include dlc.manifest.json');
    const manifest = JSON.parse(manifestEntry.data.toString('utf8'));
    assert.equal(manifest.id, 'wallpaper-scene-engine');
    assert.equal(manifest.kind, 'engine-dlc');
    assert.equal(manifest.protocolVersion, 2);
    assert.equal(manifest.capabilities.controlToken, true);
    assert.equal(manifest.capabilities.bakeDir, true);
    assert.equal(manifest.integrity.files['bin/obsidian-prism-wgc-bridge.exe'], makeSha256(exeBytes));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('buildWallpaperSceneEngineZip fails closed by default on unregistered exe and registerWgcTrustedExeSha256 updates dlc-trust-roots.cjs cleanly', () => {
  const root = makeTempDir('prism-wgc-trust-reg-');
  const fakeExePath = path.join(root, 'obsidian-prism-wgc-bridge.exe');
  const outDir = path.join(root, 'out');
  const tempRepo = path.join(root, 'repo');
  const tempTrustPath = path.join(tempRepo, 'src', 'config', 'dlc-trust-roots.cjs');
  try {
    const exeBytes = Buffer.from('MZ-UNREGISTERED-WGC-BRIDGE-V110');
    fs.writeFileSync(fakeExePath, exeBytes);
    const exeSha = computeExeSha256(fakeExePath);
    assert.equal(exeSha, makeSha256(exeBytes));

    // Default mode (allowUnregisteredDevExe: false) must reject unregistered binary
    assert.throws(
      () => buildWallpaperSceneEngineZip({ exePath: fakeExePath, outDir, version: '1.1.0', releaseTag: 'v1.0.9-beta.2' }),
      /dlc_untrusted_engine_binary/,
    );

    // Register SHA-256 into a temp copy of src/config/dlc-trust-roots.cjs
    fs.mkdirSync(path.dirname(tempTrustPath), { recursive: true });
    fs.copyFileSync(path.join(ROOT_DIR, 'src', 'config', 'dlc-trust-roots.cjs'), tempTrustPath);

    assert.throws(() => registerWgcTrustedExeSha256('not-a-valid-hash', { rootDir: tempRepo }), /invalid_wgc_sha256/);

    const reg1 = registerWgcTrustedExeSha256(exeSha.toUpperCase(), { rootDir: tempRepo });
    assert.equal(reg1.ok, true);
    assert.equal(reg1.updated, true);
    assert.equal(reg1.sha256, exeSha);

    const updatedText = fs.readFileSync(tempTrustPath, 'utf8');
    assert.equal(updatedText.includes('\r\n'), false, 'dlc-trust-roots.cjs must stay LF-only');
    const loadedRoots = require(tempTrustPath);
    assert.equal(loadedRoots.WGC_BRIDGE_REL, 'bin/obsidian-prism-wgc-bridge.exe');
    assert.ok(loadedRoots.WGC_TRUSTED_EXE_SHA256.includes('11a2cb29bef0986125dd916ec77bc45dd9ce8bd06b241499e0c3f99e997d4b83'));
    assert.ok(loadedRoots.WGC_TRUSTED_EXE_SHA256.includes(exeSha));

    // Re-registering the same hash is idempotent
    const reg2 = registerWgcTrustedExeSha256(exeSha, { rootDir: tempRepo });
    assert.equal(reg2.ok, true);
    assert.equal(reg2.updated, false);
    assert.equal(fs.readFileSync(tempTrustPath, 'utf8').split(exeSha).length - 1, 1);

    // Built ZIP validates cleanly against the updated trust roots table
    const devBuilt = buildWallpaperSceneEngineZip({
      exePath: fakeExePath,
      outDir,
      version: '1.1.0',
      releaseTag: 'v1.0.9-beta.2',
      allowUnregisteredDevExe: true,
    });
    const imp = importOfflineZip(devBuilt.zipPath, {
      dlcDir: path.join(root, 'dlc'),
      platform: 'win32',
      arch: 'x64',
      trustedEngineReleases: {
        'wallpaper-scene-engine': {
          files: { [loadedRoots.WGC_BRIDGE_REL]: loadedRoots.WGC_TRUSTED_EXE_SHA256 },
        },
      },
    });
    assert.equal(imp.ok, true, imp.error);

    // CLI --register-wgc-exe prints { ok: true, sha256 } and updates target trust roots
    const tempRepoCli = path.join(root, 'repo-cli');
    const cliTrustPath = path.join(tempRepoCli, 'src', 'config', 'dlc-trust-roots.cjs');
    fs.mkdirSync(path.dirname(cliTrustPath), { recursive: true });
    fs.copyFileSync(path.join(ROOT_DIR, 'src', 'config', 'dlc-trust-roots.cjs'), cliTrustPath);
    const cliOut = execFileSync(process.execPath, [
      path.join(ROOT_DIR, 'scripts', 'build-dlc-pack.mjs'),
      '--register-wgc-exe', fakeExePath,
      '--root-dir', tempRepoCli,
    ], { encoding: 'utf8' });
    assert.deepEqual(JSON.parse(cliOut.trim()), { ok: true, sha256: exeSha });
    assert.ok(fs.readFileSync(cliTrustPath, 'utf8').includes(exeSha));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('prism-dock-rpc dlc-install stops wallpaper runtime before upgrading wallpaper-scene-engine and supports forceRemote/repair', async () => {
  const root = makeTempDir('prism-rpc-engine-upgrade-');
  const dlcDir = path.join(root, 'dlc');
  const events = [];
  try {
    const packDir = path.join(dlcDir, 'wallpaper-scene-engine');
    fs.mkdirSync(path.join(packDir, 'bin'), { recursive: true });
    fs.writeFileSync(path.join(packDir, 'manifest.json'), JSON.stringify({ id: 'wallpaper-scene-engine', version: '1.0.0' }));
    fs.writeFileSync(path.join(packDir, 'bin', 'obsidian-prism-wgc-bridge.exe'), 'old-corrupted-100');

    const ctx = {
      baseDir: root,
      configDir: root,
      dlcDir,
      dlcOpts: { dlcDir, platform: 'win32', arch: 'x64' },
      readConfig: () => ({ language: 'en' }),
      broadcastConfigRefresh: async () => { events.push('refresh'); },
      stopAllWallpaperRuntime: async () => { events.push('stop-runtime'); },
    };

    const repairRes = await executePrismDockAction('dlc-install', {
      packId: 'wallpaper-scene-engine',
      localBridge: true,
      repair: true,
    }, ctx);
    assert.equal(repairRes.ok, true, repairRes.error);
    assert.deepEqual(events.slice(0, 2), ['stop-runtime', 'refresh']);
    assert.equal(fs.existsSync(path.join(packDir, 'local-bridge.txt')), true);

    let remoteCalled = false;
    const remoteRes = await executePrismDockAction('dlc-install', {
      packId: 'wallpaper-scene-engine',
      localBridge: true,
      forceRemote: true,
    }, {
      ...ctx,
      dlcManagerService: {
        installLocalEngineDlc() { throw new Error('must_not_call_local_when_forceRemote'); },
        async installRemotePack(id) { remoteCalled = id === 'wallpaper-scene-engine'; return { ok: true, id }; },
      },
    });
    assert.equal(remoteRes.ok, true);
    assert.equal(remoteCalled, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('periodic-keyboard-3d manifest embeds GPL-3.0 + RMvdesi/prism-periodic-console attribution, and release.yml fails closed on unsigned stable tags', () => {
  const tmpOut = path.join(os.tmpdir(), `prism-3d-gpl-test-${process.pid}-${Date.now()}`);
  try {
    const built = buildPeriodic3dZip({ outDir: tmpOut });
    assert.ok(fs.existsSync(built.zipPath));
    assert.ok(fs.existsSync(built.manifestPath));
    const entries = parseSafeZipBuffer(fs.readFileSync(built.zipPath)).entries;
    const dlcManifestEntry = entries.find((e) => e.path === 'dlc.manifest.json');
    assert.ok(dlcManifestEntry, 'periodic-keyboard-3d ZIP must contain dlc.manifest.json');
    const parsedInner = JSON.parse(dlcManifestEntry.data.toString('utf8'));
    assert.equal(parsedInner.license, 'GPL-3.0-only');
    assert.ok(String(parsedInner.upstream || '').includes('RMvdesi/prism-periodic-console'));
    assert.ok(String(parsedInner.repository || '').includes('RMvdesi/prism-periodic-console'));
    assert.ok(String(parsedInner.description || '').includes('RMvdesi/prism-periodic-console'));

    const parsedOuter = JSON.parse(fs.readFileSync(built.manifestPath, 'utf8'));
    const packMeta = parsedOuter.packs?.find((p) => p.id === 'periodic-keyboard-3d');
    assert.ok(packMeta, 'outer manifest.json must include periodic-keyboard-3d');
    assert.equal(packMeta.license, 'GPL-3.0-only');
    assert.ok(String(packMeta.upstream || '').includes('RMvdesi/prism-periodic-console'));
    assert.ok(String(packMeta.repository || '').includes('RMvdesi/prism-periodic-console'));
  } finally {
    fs.rmSync(tmpOut, { recursive: true, force: true });
  }

  const releaseYml = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'release.yml'), 'utf8');
  assert.ok(releaseYml.includes('[SignPath Preflight]'), 'release.yml must retain SignPath Preflight gate');
  const preflightBlock = releaseYml.slice(
    releaseYml.indexOf('[SignPath Preflight]'),
    releaseYml.indexOf('Build unsigned obsidian-prism-wgc-bridge.exe')
  );
  assert.equal(/if:\s*\$\{\{\s*vars\.SIGNPATH_ENABLED\s*==\s*'true'\s*\}\}/.test(preflightBlock), false, 'SignPath Preflight must not be gated off when SIGNPATH_ENABLED is unset');
  assert.ok(
    preflightBlock.includes("$enabled -ne 'true'") &&
      preflightBlock.includes("$enabled -eq 'false'") &&
      preflightBlock.includes('if ($isStable)') &&
      preflightBlock.includes("eq 'test-signing'"),
    'SignPath Preflight must fail closed on unset/invalid SIGNPATH_ENABLED or test-signing while permitting explicit SIGNPATH_ENABLED=false'
  );
  const wgcTrustIdx = releaseYml.indexOf('id: wgc-trust');
  const wgcTrustBlock = releaseYml.slice(wgcTrustIdx - 80, wgcTrustIdx + 120);
  assert.equal(/if:\s*\$\{\{\s*vars\.SIGNPATH_ENABLED\s*==\s*'true'\s*\}\}/.test(wgcTrustBlock), false, 'wgc-trust registration must run for both signed and explicit-unsigned release builds');
});

test('PERIODIC_3D_TRUSTED_FILES supports multi-version SHA-256 whitelist and rejects tampered digests', () => {
  const V110_HASH = 'c4d7b9908f5888c1b794f7d001184936caba4bcbec2091444824b10a9a96a9f3';
  const PART_B_HASH = '01d155d024202384da27636ad614b54bd4acb2c493f029ec3e816f246897c06e';
  const TAMPERED_HASH = 'c4d7b9908f5888c1b794f7d001184936caba4bcbec2091444824b10a9a96a9f4';

  const pickerHashes = PERIODIC_3D_TRUSTED_FILES['periodic-picker.js'];
  assert.ok(Array.isArray(pickerHashes), 'periodic-picker.js trust entry must be an array');
  assert.ok(pickerHashes.includes(V110_HASH), 'must keep v1.1.0 live hash');
  assert.ok(pickerHashes.includes(PART_B_HASH), 'must include PR #311 Part B hash');

  assert.equal(isTrustedFileDigest(PERIODIC_3D_TRUSTED_FILES, 'periodic-picker.js', V110_HASH), true);
  assert.equal(isTrustedFileDigest(PERIODIC_3D_TRUSTED_FILES, 'periodic-picker.js', PART_B_HASH), true);
  assert.equal(isTrustedFileDigest(PERIODIC_3D_TRUSTED_FILES, 'periodic-picker.js', TAMPERED_HASH), false);

  // Backwards compatibility with single-string entries
  assert.equal(isTrustedFileDigest({ 'single.js': V110_HASH }, 'single.js', V110_HASH), true);
  assert.equal(isTrustedFileDigest({ 'single.js': V110_HASH }, 'single.js', TAMPERED_HASH), false);
  assert.equal(isTrustedFileDigest(PERIODIC_3D_TRUSTED_FILES, 'unknown.js', V110_HASH), false);
});

test('WGC_TRUSTED_EXE_SHA256 includes v1.0.9 & v1.1.0-beta.1 hashes and Ed25519-signed engine ZIP imports offline cleanly', () => {
  const roots = require(path.join(ROOT_DIR, 'src', 'config', 'dlc-trust-roots.cjs'));
  assert.ok(roots.WGC_TRUSTED_EXE_SHA256.includes('ba0478d57f006d7b952922b9a8028631559fe77f0d2964351c320a611484f4f1'));
  assert.ok(roots.WGC_TRUSTED_EXE_SHA256.includes('c8a521524ca133e594a8a18229afb2fb0ad3b86ad54fc16ecace802b9bc5ab65'));
  assert.deepEqual([...roots.DLC_OFFICIAL_ED25519_PUBKEYS], ['x2uDORYuzN7hb7bS//VtS+WtpKSlcTgEPGPeaOZAojE=']);

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spki = publicKey.export({ format: 'der', type: 'spki' });
  const pubB64 = spki.subarray(spki.length - 32).toString('base64');
  const privPem = privateKey.export({ format: 'pem', type: 'pkcs8' });

  const root = makeTempDir('prism-dlc-ed25519-svc-');
  try {
    const exePath = path.join(root, 'obsidian-prism-wgc-bridge.exe');
    const exeBytes = Buffer.from('MZ-SERVICE-ED25519-OFFLINE-TEST');
    fs.writeFileSync(exePath, exeBytes);

    const built = buildWallpaperSceneEngineZip({
      exePath,
      rootDir: ROOT_DIR,
      outDir: path.join(root, 'out'),
      ed25519PrivateKey: privPem,
      ed25519PublicKeys: [pubB64],
    });
    assert.equal(built.ok, true);

    const dlcDir = path.join(root, 'dlc');
    const svc = createDlcManagerService({ dlcDir, platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] });
    const imp = svc.importOfflineZip(built.zipPath);
    assert.equal(imp.ok, true, imp.error);
    const verified = svc.verifyDlcPackage('wallpaper-scene-engine');
    assert.equal(verified.ok, true, verified.error);
    assert.equal(verified.manifest.integrity.sigAlg, 'ed25519');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('Stable signed builds validate each native binary before use and share one signing decision', () => {
  const workflow = fs.readFileSync(path.join(ROOT_DIR, '.github/workflows/release.yml'), 'utf8');
  const steps = workflow.split(/^      - /m);
  const preflight = steps.find(step => step.includes('[SignPath Preflight]'));
  assert.match(preflight, /id: signing/);
  assert.ok(preflight.includes('enabled=$decision'));
  assert.doesNotMatch(workflow, /if: .*vars\.SIGNPATH_ENABLED/);
  for (const step of steps.filter(s => s.includes('signpath/github-action-submit-signing-request'))) {
    assert.ok(step.includes("steps.signing.outputs.enabled == 'true'"));
  }
  for (const [file, consumer] of [
    ['signed-wgc-bridge/obsidian-prism-wgc-bridge.exe', 'id: wgc-trust'],
    ['signed-watcher/obsidian-prism-watcher.exe', '--prebuilt-watcher'],
    ['obsidian-prism-installer.exe', 'name: windows-installer'],
  ]) {
    const check = steps.findIndex(s => s.includes("Get-AuthenticodeSignature -LiteralPath 'dist/" + file + "'"));
    assert.ok(check > 0 && check < steps.findIndex(s => s.includes(consumer)), file);
    assert.ok(steps[check].includes("steps.signing.outputs.enabled == 'true' && !contains(github.ref_name, '-')"));
    assert.ok(steps[check].includes("$signature.Status -ne 'Valid'") && steps[check].includes('throw '));
  }
});

test('DLC timeouts & in-flight deduplication: 6s catalog fallback, 90s ZIP default, combined AbortSignal, and shared theme-borealis download', async () => {
  assert.equal(DEFAULT_DLC_MANIFEST_TIMEOUT_MS, 6_000);
  assert.equal(DEFAULT_DLC_ZIP_TIMEOUT_MS, 90_000);
  const br = BUILTIN_DLC_CATALOG.find((p) => p.id === 'theme-borealis');
  assert.ok(br && br.version === '0.1.0-beta.1', 'BUILTIN_DLC_CATALOG must include theme-borealis 0.1.0-beta.1');

  // Node 22's AbortSignal.timeout() is unref'd; keep the loop alive until abort fires in mock fetches.
  const hangUntilAbort = (_url, init) => new Promise((_, reject) => {
    const keepAlive = setTimeout(() => reject(new Error('timeout_did_not_abort')), 5_000);
    init.signal?.addEventListener('abort', () => {
      clearTimeout(keepAlive);
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    }, { once: true });
  });

  // safeTrustedFetch must honor timeoutMs even when caller supplies a non-aborting AbortSignal
  const callerAc = new AbortController();
  await assert.rejects(
    () => safeTrustedFetch('https://rmvdesi.github.io/obsidian-prism/dlc/manifest.json', {
      signal: callerAc.signal,
      timeoutMs: 500,
      skipDnsLookup: true,
      fetchFn: hangUntilAbort,
    }),
    /aborted/i
  );

  // getDlcState falls back cleanly to offline BUILTIN_DLC_CATALOG including theme-borealis when catalog stalls
  const root = makeTempDir('prism-dlc-timeout-');
  try {
    const dlcDir = path.join(root, 'dlc');
    const st = await getDlcState({
      dlcDir,
      showDownloadableContent: true,
      manifestTimeoutMs: 500,
      skipDnsLookup: true,
      fetchFn: hangUntilAbort,
    });
    assert.equal(st.ok, true);
    assert.equal(st.offline, true);
    assert.equal(st.remoteFetched, false);
    assert.ok(st.packs.some((p) => p.id === 'theme-borealis'));

    // Concurrent installRemotePack('theme-borealis') calls share a single in-flight fetch
    let fetchCalls = 0;
    let release;
    const gate = new Promise((r) => { release = r; });
    const fakeMeta = {
      id: 'theme-borealis',
      kind: 'theme',
      version: '0.1.0-beta.1',
      url: 'https://github.com/RMvdesi/prism-borealis-console/releases/download/v0.1.0-beta.1/theme-borealis-v0.1.0-beta.1.zip',
      sha256: 'a'.repeat(64),
      sizeBytes: 4,
    };
    const opts = {
      dlcDir,
      packMeta: fakeMeta,
      skipDnsLookup: true,
      fetchFn: async () => {
        fetchCalls += 1;
        await gate;
        return new Response(Buffer.from('fail'), { status: 200, headers: { 'Content-Length': '4' } });
      },
    };
    const p1 = installRemotePack('theme-borealis', opts);
    const p2 = installRemotePack('theme-borealis', opts);
    await new Promise((r) => setTimeout(r, 20));
    release();
    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(fetchCalls, 1, 'concurrent installRemotePack must reuse one in-flight download');
    assert.equal(r1.error, 'sha256_mismatch');
    assert.equal(r2.error, 'sha256_mismatch');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
