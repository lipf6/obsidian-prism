import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { deflateRawSync } from 'node:zlib';
import { createRequire } from 'node:module';
import {
  activateDlcPackage, deactivateDlcPackage, discoverDlcPacks, getDlcRootDir, getThemeManifest,
  importOfflineZip, installLocalEngineDlc, installRemotePack, installVerifiedZipBuffer,
  parseSafeZipBuffer, uninstallDlcPackage, uninstallPack, validateDlcPackManifest, validateZipEntryPath, verifyDlcPackage,
} from '../src/dlc/dlc-manager.mjs';
import { DLC_PARADIGM_REGISTRY, MAX_DLC_FILE_COUNT, MAX_DLC_UNCOMPRESSED_BYTES, commitValidatedDlcEntries, prepareDlcZipInstall } from '../src/dlc/dlc-paradigm.mjs';

import { migrateLegacyDlcPacks, readMigrationState } from '../src/dlc/dlc-migration.mjs';

const require = createRequire(import.meta.url);
const cdp = require('../cdp.js');
const teardowns = require('../src/channels/channel-teardowns.cjs');
const tmp = (name) => fs.mkdtempSync(path.join(os.tmpdir(), `prism-dlc-${name}-`));

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZip(files, { deflate = false } = {}) {
  const localParts = [], centralParts = [];
  let offset = 0;
  for (const [name, value] of Object.entries(files)) {
    const filename = Buffer.from(name), data = Buffer.from(value), crc = crc32(data);
    const payload = deflate ? deflateRawSync(data) : data;
    const method = deflate ? 8 : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(payload.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(filename.length, 26); localParts.push(local, filename, payload);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8); central.writeUInt16LE(method, 10); central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(filename.length, 28);
    central.writeUInt32LE(offset, 42); centralParts.push(central, filename);
    offset += local.length + filename.length + payload.length;
  }
  const directory = Buffer.concat(centralParts), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, directory, end]);
}

function validManifest(id, extra = {}) {
  return { id, kind: 'theme', name: id, version: '1.0.0', minPrismVersion: '1.0.0', license: 'GPL-3.0-only', ...extra };
}

function installPack(root, id, manifest, files = {}) {
  const dir = path.join(root, id);
  fs.mkdirSync(dir, { recursive: true });
  const payloads = Object.keys(files).length ? files : { 'fixture.txt': 'fixture' };
  const integrity = Object.fromEntries(Object.entries(payloads).map(([rel, data]) => [rel, crypto.createHash('sha256').update(data).digest('hex')]));
  fs.writeFileSync(path.join(dir, 'dlc.manifest.json'), JSON.stringify({ ...manifest, integrity: { algorithm: 'sha256', files: integrity } }));
  for (const [rel, data] of Object.entries(payloads)) {
    const file = path.join(dir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, data);
  }
  return dir;
}

function packageManifest(id, kind, files, extra = {}) {
  const integrity = Object.fromEntries(Object.entries(files).map(([rel, data]) => [rel, crypto.createHash('sha256').update(data).digest('hex')]));
  const compat = kind === 'engine-dlc' ? { platforms: ['win32'], arch: ['x64'] } : undefined;
  return {
    ...validManifest(id, { ...extra, kind, ...(compat ? { compat } : {}) }),
    integrity: { algorithm: 'sha256', files: integrity },
  };
}

function writePackageZip(root, manifest, files, fileName = 'dlc.manifest.json') {
  const archive = path.join(root, `${manifest.id}.zip`);
  fs.writeFileSync(archive, buildZip({ [fileName]: JSON.stringify(manifest), ...files }));
  return archive;
}

test('DLC install preparation and ZIP parsing enforce both hard size limits', () => {
  const root = tmp('zip-limits');
  const dlcDir = path.join(root, 'dlc');
  const maxBytes = MAX_DLC_UNCOMPRESSED_BYTES * 2;
  const maxFiles = MAX_DLC_FILE_COUNT * 2;
  const opts = { dlcDir, maxBytes, maxFiles };
  try {
    const files = { 'pack.txt': 'valid payload' };
    const valid = buildZip({ 'manifest.json': JSON.stringify(packageManifest('bounded-theme', 'theme', files)), ...files });
    const tooLarge = buildZip({ 'big.txt': Buffer.alloc(MAX_DLC_UNCOMPRESSED_BYTES + 1) }, { deflate: true });
    const tooMany = buildZip(Object.fromEntries(Array.from({ length: MAX_DLC_FILE_COUNT + 1 }, (_, i) => [i + '.txt', ''])));
    for (const [zip, code] of [[tooLarge, 'zip_size_limit_exceeded'], [tooMany, 'zip_too_many_entries']]) {
      assert.equal(parseSafeZipBuffer(zip, opts).error, code);
      assert.equal(installVerifiedZipBuffer(zip, opts).error, code);
    }
    assert.equal(fs.existsSync(dlcDir), false);
    assert.equal(parseSafeZipBuffer(valid, opts).ok, true);
    assert.equal(installVerifiedZipBuffer(valid, opts).ok, true);
    assert.equal(installVerifiedZipBuffer(valid, { ...opts, maxBytes: 1 }).error, 'zip_size_limit_exceeded');
    assert.equal(installVerifiedZipBuffer(valid, { ...opts, maxFiles: 1 }).error, 'zip_too_many_entries');

    prepareDlcZipInstall(valid, opts, {
      sha256Hex: () => '',
      parseSafeZipBuffer(_zip, bounds) {
        assert.deepEqual(bounds, { maxBytes: MAX_DLC_UNCOMPRESSED_BYTES, maxFiles: MAX_DLC_FILE_COUNT });
        return { ok: false, error: 'stop' };
      },
    });
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('official pack kinds and remote catalog kinds must match the manifest', async () => {
  const root = tmp('kind-binding');
  const dlcDir = path.join(root, 'dlc');
  try {
    const files = { 'pack.txt': 'valid payload' };
    for (const [id, kind] of [['wallpaper-scene-engine', 'ui-addon'], ['periodic-keyboard-3d', 'theme']]) {
      const manifest = packageManifest(id, kind, files);
      assert.equal(validateDlcPackManifest(manifest).code, 'dlc_unknown_kind');
      assert.equal(importOfflineZip(writePackageZip(root, manifest, files), { dlcDir }).code, 'dlc_unknown_kind');
    }
    const id = 'catalog-theme';
    const zip = buildZip({ 'manifest.json': JSON.stringify(packageManifest(id, 'theme', files)), ...files });
    const fetchFn = async () => new Response(zip);
    const packMeta = {
      id, kind: 'ui-addon', url: 'https://rmvdesi.github.io/obsidian-prism/dlc/catalog-theme.zip',
      sha256: crypto.createHash('sha256').update(zip).digest('hex'),
    };
    const remoteOpts = { dlcDir, fetchFn, skipDnsLookup: true };
    assert.equal((await installRemotePack(id, { ...remoteOpts, packMeta })).code, 'dlc_unknown_kind');
    assert.equal(fs.existsSync(dlcDir), false);
    assert.equal((await installRemotePack(id, { ...remoteOpts, packMeta: { ...packMeta, kind: 'theme' } })).ok, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('engine ZIPs require the official binary or every file of an explicit trusted fixture', async () => {
  const root = tmp('required-engine-files');
  const id = 'wallpaper-scene-engine';
  const opts = { dlcDir: path.join(root, 'dlc'), platform: 'win32', arch: 'x64' };
  const digest = (value) => crypto.createHash('sha256').update(value).digest('hex');
  const bridgeFile = 'bin/obsidian-prism-wgc-bridge.exe';
  try {
    const files = { 'readme.txt': 'release fixture' };
    const archive = writePackageZip(root, packageManifest(id, 'engine-dlc', files), files);
    const emptyEngine = importOfflineZip(archive, opts);
    assert.equal(emptyEngine.code, 'dlc_untrusted_engine_binary');
    assert.equal(emptyEngine.file, bridgeFile);
    assert.equal(fs.existsSync(opts.dlcDir), false);

    const allowed = { 'readme.txt': [digest(files['readme.txt'])] };
    const releases = (table) => ({ [id]: { files: table } });
    for (const table of [{ ...allowed, 'extra.txt': [digest('extra')] }, { 'readme.txt': [digest('wrong')] }]) {
      assert.equal(importOfflineZip(archive, { ...opts, trustedEngineReleases: releases(table) }).code, 'dlc_untrusted_engine_binary');
    }
    const trusted = { ...opts, trustedEngineReleases: releases(allowed) };
    assert.equal(importOfflineZip(archive, trusted).ok, true);
    assert.equal(verifyDlcPackage(id, trusted).ok, true);
    assert.equal(verifyDlcPackage(id, opts).code, 'dlc_untrusted_engine_binary');
    const zip = fs.readFileSync(archive);
    const packMeta = {
      id, kind: 'engine-dlc', url: 'https://rmvdesi.github.io/obsidian-prism/dlc/wallpaper-scene-engine.zip',
      sha256: digest(zip),
    };
    const remote = await installRemotePack(id, {
      ...trusted, dlcDir: path.join(root, 'remote'), packMeta, skipDnsLookup: true, fetchFn: async () => new Response(zip),
    });
    assert.equal(remote.ok, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('DLC root, manifest compatibility and structured platform/version validation', () => {
  const home = path.join(os.tmpdir(), 'prism-home');
  assert.equal(getDlcRootDir({ homeDir: home }), path.join(home, '.gemini', 'antigravity', 'sidecar_data', 'obsidian-prism', 'dlc'));
  assert.equal(getDlcRootDir({ baseDir: 'relative-root' }), path.resolve('relative-root', 'dlc'));
  const base = validManifest('compat-pack', { compat: { minPrismVersion: '1.0.0', maxPrismVersion: '1.0.9', platforms: ['win32'], arch: ['x64'] } });
  assert.equal(validateDlcPackManifest(base, { currentPrismVersion: '1.0.10', platform: 'win32', arch: 'x64' }).error, 'prism_version_too_new');
  assert.equal(validateDlcPackManifest(base, { currentPrismVersion: '1.0.8', platform: 'darwin', arch: 'x64' }).error, 'unsupported_platform');
  assert.equal(validateDlcPackManifest(base, { currentPrismVersion: '1.0.8', platform: 'win32', arch: 'arm64' }).error, 'unsupported_arch');
});

test('DLC lifecycle verifies declared hashes and reports missing or tampered files as corrupted', async () => {
  const root = tmp('lifecycle');
  try {
    const data = Buffer.from('original'), digest = crypto.createHash('sha256').update(data).digest('hex');
    const manifest = validManifest('sample-pack', { integrity: { algorithm: 'sha256', files: { 'payload/data.txt': digest } }, provides: ['theme'], lifecycle: { entry: 'payload/data.txt' } });
    const dir = installPack(root, manifest.id, manifest, { 'payload/data.txt': data });
    const discovered = discoverDlcPacks({ dlcDir: root });
    assert.equal(discovered.packs[0].verified, true);
    assert.equal((await activateDlcPackage(manifest.id, { dlcDir: root, activate: ({ id }) => assert.equal(id, manifest.id) })).status, 'active');
    assert.equal((await deactivateDlcPackage(manifest.id, { dlcDir: root, deactivate() {} })).deactivated, true);
    fs.writeFileSync(path.join(dir, 'payload/data.txt'), 'tampered');
    const damaged = verifyDlcPackage(manifest.id, { dlcDir: root });
    assert.equal(damaged.corrupted, true); assert.deepEqual(damaged.mismatchedFiles, ['payload/data.txt']);
    fs.rmSync(path.join(dir, 'payload/data.txt'));
    assert.deepEqual(verifyDlcPackage(manifest.id, { dlcDir: root }).missingFiles, ['payload/data.txt']);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('offline engine ZIPs require a declared digest and an injected signed release', () => {
  const root = tmp('zip'), archive = path.join(root, 'pack.zip');
  try {
    const content = Buffer.from('engine'), wrong = '0'.repeat(64);
    const id = 'wallpaper-scene-engine', binaryPath = 'bin/obsidian-prism-wgc-bridge.exe';
    const digest = crypto.createHash('sha256').update(content).digest('hex');
    const manifest = {
      ...validManifest(id, { kind: 'engine-dlc', compat: { platforms: ['win32'], arch: ['x64'] } }),
      integrity: { algorithm: 'sha256', files: { [binaryPath]: wrong } },
    };
    const pack = (trustedHash) => {
      manifest.integrity.files[binaryPath] = trustedHash;
      fs.writeFileSync(archive, buildZip({ 'dlc.manifest.json': JSON.stringify(manifest), [binaryPath]: content }));
    };
    const opts = { dlcDir: path.join(root, 'dlc'), platform: 'win32', arch: 'x64' };
    pack(wrong);
    const rejected = importOfflineZip(archive, opts);
    assert.equal(rejected.code, 'dlc_integrity_failed'); assert.equal(fs.existsSync(opts.dlcDir), false);
    pack(digest);
    const untrusted = importOfflineZip(archive, opts);
    assert.equal(untrusted.code, 'dlc_untrusted_engine_binary'); assert.equal(fs.existsSync(opts.dlcDir), false);
    const trustedEngineReleases = { [id]: { files: { [binaryPath]: [digest] } } };
    assert.equal(importOfflineZip(archive, { ...opts, trustedEngineReleases }).ok, true);
    assert.equal(verifyDlcPackage(id, { ...opts, trustedEngineReleases }).ok, true);

    const unknownId = 'third-party-engine';
    const unknownManifest = { ...manifest, id: unknownId };
    fs.writeFileSync(archive, buildZip({ 'dlc.manifest.json': JSON.stringify(unknownManifest), [binaryPath]: content }));
    assert.equal(importOfflineZip(archive, opts).code, 'dlc_untrusted_engine_binary');
    const themeZip = path.join(root, 'theme.zip');
    const themeFiles = { 'evil.exe': content };
    fs.writeFileSync(themeZip, buildZip({ 'manifest.json': JSON.stringify(packageManifest('plain-theme', 'theme', themeFiles)), ...themeFiles }));
    assert.equal(importOfflineZip(themeZip, opts).code, 'dlc_disallowed_extension');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('legacy packs migrate without deleting source and remain readable when destination cannot be written', () => {
  const root = tmp('migration'), plugin = path.join(root, 'plugin'), legacyDir = path.join(plugin, 'dlc'), id = 'legacy-pack';
  try {
    const legacyPack = installPack(legacyDir, id, validManifest(id, { capabilities: { palette: true } }), { 'theme.css': 'body{}' });
    const opts = { pluginDir: plugin, dlcDir: path.join(root, 'new', 'dlc') };
    assert.equal(discoverDlcPacks(opts).packs[0].verified, true);
    assert.equal(fs.existsSync(path.join(opts.dlcDir, id, 'theme.css')), true);
    assert.equal(fs.existsSync(path.join(legacyPack, 'theme.css')), true);
    const blockedRoot = path.join(root, 'blocked'); fs.writeFileSync(blockedRoot, 'file');
    assert.equal(verifyDlcPackage(id, { pluginDir: plugin, dlcDir: blockedRoot }).ok, true);
    assert.equal(getThemeManifest(id, { pluginDir: plugin, dlcDir: blockedRoot }).id, id);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('legacy migration keeps the source and leaves no staged pack when the directory budget is exceeded', () => {
  const root = tmp('migration-budget');
  const legacyDlcDir = path.join(root, 'legacy');
  const dlcDir = path.join(root, 'next');
  const id = 'legacy-theme';
  try {
    const pack = installPack(legacyDlcDir, id, validManifest(id), { 'theme.css': 'body{}' });
    fs.mkdirSync(path.join(pack, ...Array(10).fill('x')), { recursive: true });
    assert.deepEqual(migrateLegacyDlcPacks({ legacyDlcDir, dlcDir }), { ok: true, migrated: [], skipped: [id] });
    assert.equal(fs.readFileSync(path.join(pack, 'theme.css'), 'utf8'), 'body{}');
    assert.deepEqual(fs.readdirSync(dlcDir), []);
    assert.equal(readMigrationState(dlcDir).has(id), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('legacy local bridge migration refuses unrecognized native bytes and extra files', () => {
  for (const includeExtraFile of [false, true]) {
    const root = tmp('legacy-bridge'), plugin = path.join(root, 'plugin'), legacyDir = path.join(plugin, 'dlc');
    const id = 'wallpaper-scene-engine', source = path.join(legacyDir, id), targetRoot = path.join(root, 'sidecar', 'dlc');
    try {
      fs.mkdirSync(path.join(source, 'bin'), { recursive: true });
      fs.writeFileSync(path.join(source, '.dlc-meta.json'), JSON.stringify({ id, source: 'local-we-bridge', version: '1.0.0' }));
      fs.writeFileSync(path.join(source, 'bin', 'obsidian-prism-wgc-bridge.exe'), 'untrusted binary');
      if (includeExtraFile) fs.writeFileSync(path.join(source, 'extra.txt'), 'not controlled');
      const result = discoverDlcPacks({ pluginDir: plugin, legacyDlcDir: legacyDir, dlcDir: targetRoot });
      assert.equal(result.packs.length, 1);
      assert.equal(result.packs[0].corrupted, true);
      assert.equal(fs.existsSync(path.join(source, 'dlc.manifest.json')), false);
      assert.equal(fs.existsSync(path.join(targetRoot, id)), false);
    } finally { fs.rmSync(root, { recursive: true, force: true }); }
  }
});

test('local engine mode writes a complete receipt manifest, preserves rendered-cache mp4s, and blocks non-mp4 in rendered-cache', () => {
  const root = tmp('local-engine'), dlcDir = path.join(root, 'dlc');
  const opts = { dlcDir, platform: 'win32', arch: 'x64' };
  try {
    const first = installLocalEngineDlc('wallpaper-scene-engine', opts);
    assert.equal(first.ok, true);
    assert.equal(verifyDlcPackage('wallpaper-scene-engine', opts).ok, true);
    const metaPath = path.join(dlcDir, 'wallpaper-scene-engine', '.dlc-meta.json');
    assert.equal(JSON.parse(fs.readFileSync(metaPath, 'utf8')).source, 'local-we-bridge');
    const cacheDir = path.join(dlcDir, 'wallpaper-scene-engine', 'rendered-cache');
    fs.mkdirSync(cacheDir, { recursive: true });
    fs.writeFileSync(path.join(cacheDir, '123456_abcdef.mp4'), Buffer.from('mp4-cache'));
    assert.equal(verifyDlcPackage('wallpaper-scene-engine', opts).ok, true);
    const second = installLocalEngineDlc('wallpaper-scene-engine', opts);
    assert.equal(second.ok, true);
    assert.equal(fs.existsSync(path.join(cacheDir, '123456_abcdef.mp4')), true);
    assert.equal(verifyDlcPackage('wallpaper-scene-engine', opts).ok, true);
    fs.writeFileSync(path.join(cacheDir, 'evil.exe'), Buffer.from('MZ'));
    const poisoned = verifyDlcPackage('wallpaper-scene-engine', opts);
    assert.equal(poisoned.ok, false);
    assert.equal(poisoned.code, 'dlc_disallowed_extension');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('uninstall awaits runtime and window cleanup, verifies deletion and applies preferences policy', async () => {
  const root = tmp('uninstall'), dlcDir = path.join(root, 'dlc'), configDir = path.join(root, 'config');
  fs.mkdirSync(configDir); const id = 'wallpaper-scene-engine';
  const engineManifest = validManifest(id, { kind: 'engine-dlc', compat: { platforms: [process.platform], arch: [process.arch] } });
  installPack(dlcDir, id, engineManifest);
  const wallpaperPath = path.join(configDir, 'obsidian-prism-wallpaper.json');
  fs.writeFileSync(wallpaperPath, JSON.stringify({ slots: { dark: { source: { kind: 'scene', id }, mediaType: 'video' }, light: { kind: 'builtin', builtinId: 'classic' } } }));
  const prefsPath = path.join(configDir, 'obsidian-prism-we-props.json'); fs.writeFileSync(prefsPath, '{"keep":true}');
  const order = [];
  try {
    const result = await uninstallDlcPackage(id, {
      dlcDir, geminiConfigDir: configDir,
      async stopRuntime() { order.push('stop'); },
      async cleanupSceneWindows() { order.push('windows'); },
      rmSyncImpl(target, options) { order.push('remove'); fs.rmSync(target, options); },
      async fallbackConfig() { order.push('fallback'); },
    });
    assert.deepEqual(order, ['stop', 'windows', 'remove', 'fallback']);
    assert.equal(result.verifiedRemoved, true); assert.equal(result.prefsPurged, false);
    assert.equal(fs.readFileSync(prefsPath, 'utf8'), '{"keep":true}');
    const config = JSON.parse(fs.readFileSync(wallpaperPath, 'utf8'));
    assert.deepEqual(config.slots.dark.source, { kind: 'builtin', builtinId: 'obsidian-caustics' });
    assert.equal(config.slots.dark.mediaType, undefined);
    const id2 = 'prefs-pack'; installPack(dlcDir, id2, validManifest(id2));
    const purged = await uninstallDlcPackage(id2, { dlcDir, geminiConfigDir: configDir, purgePrefs: true });
    assert.equal(purged.prefsPurged, true); assert.equal(fs.existsSync(prefsPath), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('locked uninstall reports a truthful failure with localized humanError', async () => {
  const root = tmp('locked'), dlcDir = path.join(root, 'dlc'), id = 'locked-pack';
  try {
    installPack(dlcDir, id, validManifest(id));
    const result = await uninstallDlcPackage(id, { dlcDir, retryDelaysMs: [], rmSyncImpl() { const error = new Error('busy'); error.code = 'EBUSY'; throw error; } });
    assert.equal(result.ok, false); assert.equal(result.removed, false); assert.equal(result.code, 'dlc_files_locked');
    assert.equal(fs.existsSync(path.join(dlcDir, id)), true);
    for (const locale of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr']) {
      const localized = await uninstallDlcPackage(id, { dlcDir, locale, retryDelaysMs: [], rmSyncImpl() { const error = new Error('busy'); error.code = 'EPERM'; throw error; } });
      assert.deepEqual(Object.keys(localized.humanError).sort(), ['action', 'message', 'what', 'why']);
      if (['en', 'es', 'fr', 'de', 'tr'].includes(locale)) assert.doesNotMatch(JSON.stringify(localized.humanError), /[\u3400-\u9fff]/);
    }
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('synchronous uninstall compatibility and Ch7 disable path remain intact', () => {
  const root = tmp('sync');
  try {
    installPack(path.join(root, 'dlc'), 'sync-pack', validManifest('sync-pack'));
    const result = uninstallPack('sync-pack', { baseDir: root });
    assert.equal(result instanceof Promise, false); assert.equal(result.verifiedRemoved, true);
    const wallpaper = cdp.findChannel('wallpaper');
    assert.equal(wallpaper.shouldEnable(cdp.DEFAULT_CONFIG), true);
    assert.ok(wallpaper.build(cdp.DEFAULT_CONFIG, { noDiskCache: true }).length > 0);
    const disabled = { ...cdp.DEFAULT_CONFIG, features: { wallpaper: false } };
    assert.equal(wallpaper.shouldEnable(disabled), false); assert.equal(wallpaper.build(disabled, { noDiskCache: true }), '');
    const expression = teardowns.WALLPAPER_REMOVE_EXPRESSION;
    for (const token of ['--ag-wp-', '--ag-wp-glow-', 'data-ag-wp-', 'ag-prism-wp-fg-canvas', 'ag-prism-wp-plaque', 'ag-prism-wp-split-curtain']) assert.ok(expression.includes(token));
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('legacy packs do not reappear after explicit uninstall and tombstone clears on reinstall', async () => {
  const root = tmp('tombstone'), plugin = path.join(root, 'plugin'), legacyDir = path.join(plugin, 'dlc');
  const dlcDir = path.join(root, 'sidecar', 'dlc'), id = 'zombie-pack';
  try {
    installPack(legacyDir, id, validManifest(id, { capabilities: { palette: true } }), { 'theme.css': 'body{}' });
    const opts = { pluginDir: plugin, legacyDlcDir: legacyDir, dlcDir, geminiConfigDir: path.join(root, 'config') };
    assert.equal(discoverDlcPacks(opts).packs.length, 1);
    assert.equal(fs.existsSync(path.join(dlcDir, id)), true);

    const uninst = await uninstallDlcPackage(id, opts);
    assert.equal(uninst.ok, true);
    assert.equal(uninst.removed, true);
    assert.equal(fs.existsSync(path.join(dlcDir, id)), false);
    assert.equal(fs.existsSync(path.join(legacyDir, id)), false);
    assert.equal(discoverDlcPacks(opts).packs.length, 0);
    assert.equal(verifyDlcPackage(id, opts).ok, false);

    // Even if legacy directory is externally restored without explicit install, tombstone blocks re-migration
    installPack(legacyDir, id, validManifest(id, { capabilities: { palette: true } }), { 'theme.css': 'body{}' });
    assert.equal(discoverDlcPacks(opts).packs.length, 0);
    assert.equal(verifyDlcPackage(id, opts).ok, false);

    // Explicit offline ZIP reinstall clears the tombstone cleanly
    const zipPath = path.join(root, 'reinstall.zip');
    const reinstallFiles = { 'theme.css': 'body{color:#fff}' };
    const reinstallManifest = packageManifest(id, 'theme', reinstallFiles, { capabilities: { palette: true } });
    fs.writeFileSync(zipPath, buildZip({ 'dlc.manifest.json': JSON.stringify(reinstallManifest), ...reinstallFiles }));
    assert.equal(importOfflineZip(zipPath, opts).ok, true);
    assert.equal(discoverDlcPacks(opts).packs.length, 1);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('uninstall clears read-only bits cleanly across canonical and legacy DLC directories', async () => {
  const root = tmp('readonly-uninst'), plugin = path.join(root, 'plugin'), legacyDir = path.join(plugin, 'dlc');
  const dlcDir = path.join(root, 'sidecar', 'dlc'), id = 'ro-pack';
  try {
    const legPack = installPack(legacyDir, id, validManifest(id), { 'bin/helper.txt': 'locked-ro' });
    const canPack = installPack(dlcDir, id, validManifest(id), { 'bin/helper.txt': 'locked-ro' });
    fs.chmodSync(path.join(legPack, 'bin', 'helper.txt'), 0o444);
    fs.chmodSync(path.join(canPack, 'bin', 'helper.txt'), 0o444);
    const res = await uninstallDlcPackage(id, { dlcDir, pluginDir: plugin, legacyDlcDir: legacyDir, geminiConfigDir: path.join(root, 'config'), retryDelaysMs: [10] });
    assert.equal(res.ok, true);
    assert.equal(fs.existsSync(legPack), false);
    assert.equal(fs.existsSync(canPack), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('legacy empty DELETE_PENDING shell allows uninstall to tombstone and revert while real legacy files still fail closed', async () => {
  const root = tmp('legacy-shell'), plugin = path.join(root, 'plugin'), legacyDir = path.join(plugin, 'dlc');
  const dlcDir = path.join(root, 'sidecar', 'dlc'), configDir = path.join(root, 'config'), id = 'wallpaper-scene-engine';
  const engineManifest = validManifest(id, { kind: 'engine-dlc', compat: { platforms: [process.platform], arch: [process.arch] } });
  fs.mkdirSync(configDir, { recursive: true });
  const wpCfg = path.join(configDir, 'obsidian-prism-wallpaper.json');
  try {
    // 1) Legacy dir containing real manifest/file locked EPERM -> MUST still fail with dlc_files_locked
    const canPack = installPack(dlcDir, id, engineManifest);
    const legPack = installPack(legacyDir, id, engineManifest, { 'bin/helper.txt': 'bin' });
    const blocked = await uninstallDlcPackage(id, {
      dlcDir, pluginDir: plugin, legacyDlcDir: legacyDir, geminiConfigDir: configDir, retryDelaysMs: [],
      rmSyncImpl(target, options) {
        if (path.resolve(target) === path.resolve(legPack)) { const e = new Error('busy'); e.code = 'EPERM'; throw e; }
        fs.rmSync(target, options);
      },
    });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.code, 'dlc_files_locked');

    // 2) Legacy dir reduced to an empty shell (0 manifests, 0 real files, simulating STATUS_DELETE_PENDING bin/) -> completes uninstall + tombstone + config fallback
    fs.rmSync(legPack, { recursive: true, force: true });
    fs.mkdirSync(path.join(legPack, 'bin'), { recursive: true });
    fs.writeFileSync(wpCfg, JSON.stringify({ slots: { dark: { source: { kind: 'scene', id } } } }));
    const pass = await uninstallDlcPackage(id, {
      dlcDir, pluginDir: plugin, legacyDlcDir: legacyDir, geminiConfigDir: configDir, retryDelaysMs: [],
      rmSyncImpl(target, options) {
        if (path.resolve(target) === path.resolve(legPack)) { const e = new Error('delete pending'); e.code = 'EPERM'; throw e; }
        fs.rmSync(target, options);
      },
    });
    assert.equal(pass.ok, true);
    assert.equal(pass.legacyCleanupPending, true);
    assert.equal(pass.verifiedRemoved, false);
    assert.equal(fs.existsSync(canPack), false);
    assert.deepEqual(JSON.parse(fs.readFileSync(wpCfg, 'utf8')).slots.dark.source, { kind: 'builtin', builtinId: 'obsidian-caustics' });
    assert.equal(discoverDlcPacks({ dlcDir, pluginDir: plugin, legacyDlcDir: legacyDir }).packs.length, 0);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('DLC paradigm registry contains only its three frozen package kinds', () => {
  assert.deepEqual(Object.keys(DLC_PARADIGM_REGISTRY).sort(), ['engine-dlc', 'theme', 'ui-addon']);
  assert.deepEqual(DLC_PARADIGM_REGISTRY['ui-addon'].allowedExtensions, ['.js', '.css', '.json', '.png', '.webp', '.woff2', '.glsl', '.md', '.txt']);
  assert.deepEqual(DLC_PARADIGM_REGISTRY.theme.allowedExtensions, ['.css', '.json', '.png', '.webp', '.woff2', '.glsl', '.md', '.txt']);
  assert.deepEqual(DLC_PARADIGM_REGISTRY['engine-dlc'].allowedExtensions, ['.exe', '.dll', '.node', '.json', '.txt', '.md']);
  assert.ok(Object.isFrozen(DLC_PARADIGM_REGISTRY));
  assert.ok(Object.values(DLC_PARADIGM_REGISTRY).every((kind) => Object.isFrozen(kind) && Object.isFrozen(kind.allowedExtensions)));
  assert.equal(parseSafeZipBuffer(Buffer.alloc(0), { kind: 'addon' }).error, 'dlc_unknown_kind');
});

test('unknown kinds, missing integrity, and undeclared ZIP files fail before installation', () => {
  const root = tmp('closed-manifest');
  try {
    for (const [index, kind] of ['addon', 'custom', ''].entries()) {
      const id = `unknown-kind-${index}`;
      const manifest = packageManifest(id, 'theme', { 'payload.txt': 'declared' });
      manifest.kind = kind;
      const result = importOfflineZip(writePackageZip(root, manifest, { 'payload.txt': 'declared' }), { dlcDir: path.join(root, 'dlc') });
      assert.equal(result.ok, false);
      assert.equal(result.code, 'dlc_unknown_kind');
      assert.deepEqual(Object.keys(result.humanError).sort(), ['action', 'message', 'what', 'why']);
      assert.equal(fs.existsSync(path.join(root, 'dlc', id)), false);
    }

    for (const integrity of [undefined, { algorithm: 'sha256', files: {} }]) {
      const id = integrity ? 'empty-integrity' : 'missing-integrity';
      const manifest = { ...validManifest(id), ...(integrity ? { integrity } : {}) };
      const result = importOfflineZip(writePackageZip(root, manifest, {}), { dlcDir: path.join(root, 'dlc') });
      assert.equal(result.ok, false);
      assert.equal(result.code, 'dlc_integrity_missing');
      assert.equal(fs.existsSync(path.join(root, 'dlc', id)), false);
    }

    const id = 'extra-payload';
    const declared = { 'declared.txt': 'listed' }, manifest = packageManifest(id, 'theme', declared);
    const result = importOfflineZip(writePackageZip(root, manifest, { ...declared, 'extra.txt': 'unlisted' }), { dlcDir: path.join(root, 'dlc') });
    assert.equal(result.ok, false);
    assert.equal(result.code, 'dlc_undeclared_file');
    assert.equal(fs.existsSync(path.join(root, 'dlc', id)), false);

    const stateFiles = { 'nested/.dlc-meta.json': 'forbidden runtime state' };
    const stateManifest = packageManifest('nested-state', 'theme', stateFiles);
    const stateResult = importOfflineZip(writePackageZip(root, stateManifest, stateFiles), { dlcDir: path.join(root, 'dlc') });
    assert.equal(stateResult.ok, false);
    assert.equal(fs.existsSync(path.join(root, 'dlc', 'nested-state')), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('positive extension allowlists reject unsupported and extensionless entries for every kind', () => {
  const root = tmp('extensions');
  try {
    const extensions = ['.py', '.html', '.lnk', '.zip', ''];
    for (const kind of ['ui-addon', 'theme', 'engine-dlc']) {
      for (const [index, extension] of extensions.entries()) {
        const id = kind === 'engine-dlc' ? 'wallpaper-scene-engine' : `bad-${kind}-${index}`;
        const file = extension ? `payload${extension}` : 'extensionless';
        const files = { [file]: 'blocked' }, manifest = packageManifest(id, kind, files);
        const result = importOfflineZip(writePackageZip(root, manifest, files), {
          dlcDir: path.join(root, kind, String(index), 'dlc'), platform: 'win32', arch: 'x64',
        });
        assert.equal(result.ok, false, `${kind} must reject ${file}`);
        assert.equal(result.code, 'dlc_disallowed_extension');
      }
    }

    const themeFiles = { 'payload.js': 'export const value = 1;' };
    const themeResult = importOfflineZip(writePackageZip(root, packageManifest('scripted-theme', 'theme', themeFiles), themeFiles), { dlcDir: path.join(root, 'theme-only') });
    assert.equal(themeResult.code, 'dlc_disallowed_extension');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('static scans reject executable UI code, unsafe URLs, and unsafe CSS in both visual package kinds', () => {
  const root = tmp('static-scan');
  try {
    const scripts = [
      'document.body.innerHTML = "x";',
      'eval("x");',
      'new Function("return 1")();',
      'Function("return 1");',
      'window.Function("return 1");',
      'globalThis.Function("return 1");',
      'document.write("sample");',
      'document . writeln("sample");',
      'import("./entry.js");',
      'document.createElement("iframe").srcdoc = "sample";',
      'fetch("https://evil.example/x.js");',
      'fetch("https://rmvdesi.github.io/other/file.js");',
      'fetch("https://rmvdesi.github.io/obsidian-prism/../other/file.js");',
      'fetch("data:text/html,<script>x</script>");',
    ];
    for (const [index, script] of scripts.entries()) {
      const id = `unsafe-script-${index}`, files = { 'entry.js': script };
      const result = importOfflineZip(writePackageZip(root, packageManifest(id, 'ui-addon', files), files), { dlcDir: path.join(root, id, 'dlc') });
      assert.equal(result.code, 'dlc_static_security_failed');
    }
    const cssFiles = ['body { color: 雪; }', 'div:has(span) { color: red; }', '@import url(https://evil.example/theme.css);'];
    for (const kind of ['ui-addon', 'theme']) {
      for (const [index, css] of cssFiles.entries()) {
        const id = `unsafe-css-${kind}-${index}`, files = { 'theme.css': css };
        const result = importOfflineZip(writePackageZip(root, packageManifest(id, kind, files), files), { dlcDir: path.join(root, id, 'dlc') });
        assert.equal(result.code, 'dlc_static_security_failed');
      }
    }
    for (const css of [
      'a { color: javascript:alert(1); }', 'a { width: expression(alert(1)); }',
      '@import "//evil.example/style.css";', '@import /* note */ url("//evil.example/style.css");',
      'a { background: url(https://evil.example/a.png); }', 'a { background: url("http://evil.example/a.png"); }',
      "a { background: url('data:image/png;base64,AA'); }", 'a { background: url(blob:sample); }',
      'a { background: url(/outside.png); }', 'a { background: url(../outside.png); }',
    ]) {
      const files = { 'theme.css': css };
      assert.equal(importOfflineZip(writePackageZip(root, packageManifest('active-theme', 'theme', files), files), { dlcDir: path.join(root, 'active-theme', 'dlc') }).code, 'dlc_static_security_failed');
    }
    const namespaceFiles = {
      'entry.js': 'document.createElementNS("http://www.w3.org/2000/svg", "svg"); const xlink = "http://www.w3.org/1999/xlink";',
    };
    const addonDir = path.join(root, 'namespace-addon');
    const trustedFor = (id, filesObj) => ({
      [id]: {
        files: Object.fromEntries(Object.entries(filesObj).map(([k, v]) => [k, [crypto.createHash('sha256').update(v).digest('hex')]])),
      },
    });
    assert.equal(importOfflineZip(writePackageZip(root, packageManifest('namespace-addon', 'ui-addon', namespaceFiles), namespaceFiles), {
      dlcDir: addonDir, trustedUiReleases: trustedFor('namespace-addon', namespaceFiles),
    }).ok, true);
    const foreignFiles = { 'entry.js': 'const url = "http://www.w3.org/2000/svg/other";' };
    assert.equal(importOfflineZip(writePackageZip(root, packageManifest('foreign-url', 'ui-addon', foreignFiles), foreignFiles), { dlcDir: addonDir }).code, 'dlc_static_security_failed');
    const allowedFiles = { 'entry.js': 'fetch("https://rmvdesi.github.io/obsidian-prism/a"); fetch("http://127.0.0.1:4312/status");' };
    assert.equal(importOfflineZip(writePackageZip(root, packageManifest('allowed-urls', 'ui-addon', allowedFiles), allowedFiles), {
      dlcDir: path.join(root, 'allowed-urls', 'dlc'), trustedUiReleases: trustedFor('allowed-urls', allowedFiles),
    }).ok, true);
    const themeFiles = {
      'theme.css': '@import "styles/base.css"; a { background: url("assets/example.png"); }',
      'styles/base.css': "a { background: url('../assets/example.png'); }",
      'assets/example.png': 'sample',
    };
    assert.equal(importOfflineZip(writePackageZip(root, packageManifest('local-urls', 'theme', themeFiles), themeFiles), { dlcDir: path.join(root, 'local-urls') }).ok, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('all package kinds install, verify, activate, deactivate, and apply symmetric uninstall fallbacks', async () => {
  const root = tmp('kind-lifecycle'), dlcDir = path.join(root, 'dlc'), configDir = path.join(root, 'config');
  fs.mkdirSync(configDir, { recursive: true });
  try {
    const uiId = 'periodic-keyboard-3d';
    const uiFiles = Object.fromEntries([
      'audio-fx.js', 'bento-ui.js', 'keyboard-3d-gl.js',
      'oled-cyber-screen.js', 'pbr-grain-assets.js', 'periodic-picker.js',
    ].map((name) => [name, 'const mode = "3d";']));
    const partial = { 'entry.js': 'const mode = "3d";' };
    const partialManifest = packageManifest(uiId, 'ui-addon', partial, { parentModule: 'periodicModelPicker' });
    assert.equal(importOfflineZip(writePackageZip(root, partialManifest, partial), { dlcDir }).code, 'dlc_integrity_failed');
    fs.writeFileSync(path.join(configDir, 'config.json'), JSON.stringify({ periodicModelPicker: 'keyboard3d' }));
    const uiManifest = packageManifest(uiId, 'ui-addon', uiFiles, { parentModule: 'periodicModelPicker' });
    const uiArchive = writePackageZip(root, uiManifest, uiFiles);
    assert.equal(importOfflineZip(uiArchive, { dlcDir }).code, 'dlc_untrusted_ui_addon');
    assert.equal(importOfflineZip(uiArchive, { dlcDir, remoteCatalogVerified: true }).code, 'dlc_untrusted_ui_addon');
    assert.equal(fs.existsSync(path.join(dlcDir, uiId)), false);
    const trustedUiReleases = {
      [uiId]: {
        files: Object.fromEntries(Object.entries(uiFiles).map(([name, data]) => [
          name, [crypto.createHash('sha256').update(data).digest('hex')],
        ])),
      },
    };
    const uiOpts = { dlcDir, trustedUiReleases };
    assert.equal(importOfflineZip(uiArchive, uiOpts).ok, true);
    const uiEvents = [];
    assert.equal((await activateDlcPackage(uiId, { ...uiOpts, activate: () => uiEvents.push('activate') })).ok, true);
    assert.equal((await deactivateDlcPackage(uiId, { ...uiOpts, deactivate: () => uiEvents.push('deactivate') })).deactivated, true);
    const uiUninstall = await uninstallDlcPackage(uiId, { dlcDir, geminiConfigDir: configDir });
    assert.equal(uiUninstall.ok, true);
    assert.deepEqual(uiEvents, ['activate', 'deactivate']);
    assert.equal(JSON.parse(fs.readFileSync(path.join(configDir, 'config.json'), 'utf8')).periodicModelPicker, 'standard');
    assert.equal(fs.existsSync(path.join(dlcDir, uiId)), false);

    const themeId = 'aurora-theme', themeFiles = { 'theme.css': 'body { color: #fff; }' };
    fs.writeFileSync(path.join(configDir, 'config.json'), JSON.stringify({ themeId }));
    assert.equal(importOfflineZip(writePackageZip(root, packageManifest(themeId, 'theme', themeFiles), themeFiles), { dlcDir }).ok, true);
    assert.equal((await activateDlcPackage(themeId, { dlcDir })).ok, true);
    assert.equal((await deactivateDlcPackage(themeId, { dlcDir })).deactivated, true);
    assert.equal((await uninstallDlcPackage(themeId, { dlcDir, geminiConfigDir: configDir })).ok, true);
    assert.equal(JSON.parse(fs.readFileSync(path.join(configDir, 'config.json'), 'utf8')).themeId, 'classic');
    assert.equal(fs.existsSync(path.join(dlcDir, themeId)), false);

    const engineId = 'wallpaper-scene-engine', binaryPath = 'bin/obsidian-prism-wgc-bridge.exe';
    const engineBytes = Buffer.from('verified engine fixture'), engineHash = crypto.createHash('sha256').update(engineBytes).digest('hex');
    const engineFiles = { [binaryPath]: engineBytes }, engineManifest = packageManifest(engineId, 'engine-dlc', engineFiles);
    const trustedEngineReleases = { [engineId]: { files: { [binaryPath]: [engineHash] } } };
    fs.writeFileSync(path.join(configDir, 'obsidian-prism-wallpaper.json'), JSON.stringify({
      slots: { dark: { source: { kind: 'scene', id: engineId } }, light: { source: { kind: 'scene', id: engineId } } },
    }));
    const prefsPath = path.join(configDir, 'obsidian-prism-we-props.json');
    fs.writeFileSync(prefsPath, '{"keep":true}');
    assert.equal(importOfflineZip(writePackageZip(root, engineManifest, engineFiles), { dlcDir, platform: 'win32', arch: 'x64', trustedEngineReleases }).ok, true);
    const engineOpts = { dlcDir, platform: 'win32', arch: 'x64', trustedEngineReleases };
    assert.equal(verifyDlcPackage(engineId, engineOpts).ok, true);
    assert.equal((await activateDlcPackage(engineId, engineOpts)).ok, true);
    assert.equal((await deactivateDlcPackage(engineId, engineOpts)).deactivated, true);
    const order = [];
    const engineUninstall = await uninstallDlcPackage(engineId, {
      ...engineOpts, geminiConfigDir: configDir,
      async stopRuntime() { order.push('stop'); },
      async cleanupSceneWindows() { order.push('windows'); },
      rmSyncImpl(target, options) { order.push('remove'); fs.rmSync(target, options); },
    });
    assert.equal(engineUninstall.ok, true);
    assert.deepEqual(order, ['stop', 'windows', 'remove']);
    const wallpaper = JSON.parse(fs.readFileSync(path.join(configDir, 'obsidian-prism-wallpaper.json'), 'utf8'));
    for (const side of ['dark', 'light']) assert.deepEqual(wallpaper.slots[side].source, { kind: 'builtin', builtinId: 'obsidian-caustics' });
    assert.equal(fs.readFileSync(prefsPath, 'utf8'), '{"keep":true}');
    assert.equal(fs.existsSync(path.join(dlcDir, engineId)), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('installer manifests protect the DLC directory', () => {
  for (const file of ['../installer/common/InstallManifest.cs', '../installer/macos/Common/InstallManifest.swift']) {
    assert.match(fs.readFileSync(new URL(file, import.meta.url), 'utf8'), /"dlc\/"/);
  }
  assert.ok(teardowns.WALLPAPER_REMOVE_EXPRESSION.includes('startsWith(\'--ag-wp-\')'));
  assert.doesNotThrow(() => vm.runInNewContext(teardowns.WALLPAPER_REMOVE_EXPRESSION, { window: {}, globalThis: {}, document: {} }));
});

test('already-migrated local-we-bridge refuses untrusted binary upgrade even when legacyDir exists', () => {
  const root = tmp('already-migrated-bridge'), plugin = path.join(root, 'plugin'), legacyDir = path.join(plugin, 'dlc');
  const dlcDir = path.join(root, 'sidecar', 'dlc'), id = 'wallpaper-scene-engine', target = path.join(dlcDir, id);
  try {
    fs.mkdirSync(path.join(legacyDir, id, 'bin'), { recursive: true });
    fs.mkdirSync(path.join(target, 'bin'), { recursive: true });
    fs.writeFileSync(path.join(target, '.dlc-meta.json'), JSON.stringify({ id, source: 'local-we-bridge', mode: 'local-we-bridge', version: '1.0.0' }));
    fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify({ id, kind: 'engine-dlc', name: 'WE', version: '1.0.0', minPrismVersion: '1.0.9', license: 'GPL-3.0-only', platform: 'win32' }));
    fs.writeFileSync(path.join(target, 'bin', 'obsidian-prism-wgc-bridge.exe'), 'untrusted');
    const result = discoverDlcPacks({ pluginDir: plugin, legacyDlcDir: legacyDir, dlcDir, platform: 'win32', arch: 'x64' });
    assert.equal(result.packs.length, 1);
    assert.equal(result.packs[0].verified, false);
    assert.equal(fs.existsSync(path.join(target, 'dlc.manifest.json')), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('ui-addon CSS static scan blocks protocol-relative, commented, single-quoted @import, CSS escapes, and external url()', () => {
  const root = tmp('ui-addon-css-scan');
  try {
    const blockedCssList = [
      '@import "//evil.example/a.css";',
      "@import '//evil.example/a.css';",
      '@import /* c */ url("https://evil.example/a.css");',
      "@import /* c */ url('https://evil.example/a.css');",
      'a { background: url(https://evil.example/a.png); }',
      '@import "\\68ttps://evil.example/a.css";',
      '@import url(\\68ttps://evil.example/a.css);',
      '@\\69mport "https://evil.example/a.css";',
    ];
    const uiAddon = DLC_PARADIGM_REGISTRY['ui-addon'];
    for (const [index, css] of blockedCssList.entries()) {
      const directScan = uiAddon.staticSecurityScan('styles/theme.css', Buffer.from(css, 'utf8'));
      assert.equal(directScan.ok, false, `ui-addon staticSecurityScan must reject: ${css}`);
      assert.equal(directScan.code, 'dlc_static_security_failed');

      const id = `ui-css-block-${index}`;
      const files = { 'styles/theme.css': css };
      const res = importOfflineZip(writePackageZip(root, packageManifest(id, 'ui-addon', files), files), {
        dlcDir: path.join(root, 'dlc', id),
      });
      assert.equal(res.ok, false, `ui-addon ZIP must reject: ${css}`);
      assert.equal(res.code, 'dlc_static_security_failed');
    }

    // Valid nested relative CSS inside ui-addon succeeds when relPath is passed through staticSecurityScan
    const validFiles = {
      'theme.css': '@import "styles/base.css";',
      'styles/base.css': "a { background: url('../assets/example.png'); }",
      'assets/example.png': 'sample',
    };
    const okRes = importOfflineZip(writePackageZip(root, packageManifest('ui-css-ok', 'ui-addon', validFiles), validFiles), {
      dlcDir: path.join(root, 'dlc', 'ui-css-ok'),
      trustedUiReleases: {
        'ui-css-ok': {
          files: Object.fromEntries(Object.entries(validFiles).map(([k, v]) => [k, [crypto.createHash('sha256').update(v).digest('hex')]])),
        },
      },
    });
    assert.equal(okRes.ok, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('ui-addon strictly rejects unofficial packIds outside officialPackIds allowlist', () => {
  const root = tmp('ui-addon-allowlist');
  try {
    assert.deepEqual([...DLC_PARADIGM_REGISTRY['ui-addon'].officialPackIds], ['periodic-keyboard-3d']);
    const rogueFiles = { 'entry.js': 'const harmless = 1;' };
    const rogueZip = writePackageZip(root, packageManifest('unofficial-ui-addon', 'ui-addon', rogueFiles), rogueFiles);
    const dlcDir = path.join(root, 'dlc');
    const res = importOfflineZip(rogueZip, { dlcDir });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'dlc_untrusted_ui_addon');
    assert.equal(res.reason, 'untrusted_pack_id');
    assert.equal(fs.existsSync(path.join(dlcDir, 'unofficial-ui-addon')), false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('engine-dlc rejects unsigned offline repackaging of official .exe and extra undeclared/untrusted files', () => {
  const root = tmp('engine-repack');
  try {
    const id = 'wallpaper-scene-engine';
    const bridgeFile = 'bin/obsidian-prism-wgc-bridge.exe';
    const officialHash = DLC_PARADIGM_REGISTRY['engine-dlc'].officialTrustedBinaries[id].files[bridgeFile][0];
    const fakeOfficialExe = Buffer.from('FAKE_OFFICIAL_EXE');
    const stubSha256Hex = (buf) => (
      Buffer.compare(Buffer.from(buf), fakeOfficialExe) === 0
        ? officialHash
        : crypto.createHash('sha256').update(buf).digest('hex')
    );

    const cleanManifest = {
      ...validManifest(id, { kind: 'engine-dlc', compat: { platforms: ['win32'], arch: ['x64'] } }),
      integrity: { algorithm: 'sha256', files: { [bridgeFile]: officialHash } },
    };
    const cleanZip = buildZip({ 'dlc.manifest.json': JSON.stringify(cleanManifest), [bridgeFile]: fakeOfficialExe });
    const deps = { parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath, sha256Hex: stubSha256Hex };

    // 1) Unsigned offline ZIP repackaging of official .exe without expectedSha256/sha256Verified fails
    const unsigned = prepareDlcZipInstall(cleanZip, { platform: 'win32', arch: 'x64' }, deps);
    assert.equal(unsigned.ok, false);
    assert.equal(unsigned.code, 'dlc_untrusted_engine_binary');
    assert.equal(unsigned.reason, 'untrusted_zip_hash');

    // 2) Repackaging with extra .txt or .json alongside official .exe fails even with sha256Verified: true
    for (const [extraName, extraData] of [['extra.txt', 'sidecar'], ['extra.json', '{"extra":true}']]) {
      const extraManifest = {
        ...cleanManifest,
        integrity: {
          algorithm: 'sha256',
          files: {
            [bridgeFile]: officialHash,
            [extraName]: crypto.createHash('sha256').update(extraData).digest('hex'),
          },
        },
      };
      const repackZip = buildZip({
        'dlc.manifest.json': JSON.stringify(extraManifest),
        [bridgeFile]: fakeOfficialExe,
        [extraName]: extraData,
      });
      const rejected = prepareDlcZipInstall(repackZip, { platform: 'win32', arch: 'x64', sha256Verified: true }, deps);
      assert.equal(rejected.ok, false, `Must reject extra file ${extraName}`);
      assert.equal(rejected.code, 'dlc_untrusted_engine_binary');
      assert.equal(rejected.reason, 'untrusted_file_name');
      assert.equal(rejected.file, extraName);
    }

    // 3) Verified sha256Verified: true with exact official files passes
    assert.equal(prepareDlcZipInstall(cleanZip, { platform: 'win32', arch: 'x64', sha256Verified: true }, deps).ok, true);

    // 4) Real importOfflineZip with trustedEngineReleases also rejects extra .json file
    const realExe = Buffer.from('trusted-fixture-exe');
    const realHash = crypto.createHash('sha256').update(realExe).digest('hex');
    const trustedEngineReleases = { [id]: { files: { [bridgeFile]: [realHash] } } };
    const extraFiles = { [bridgeFile]: realExe, 'extra.json': '{"tamper":1}' };
    const extraZipPath = writePackageZip(root, packageManifest(id, 'engine-dlc', extraFiles), extraFiles);
    const impExtra = importOfflineZip(extraZipPath, {
      dlcDir: path.join(root, 'dlc'),
      platform: 'win32',
      arch: 'x64',
      trustedEngineReleases,
    });
    assert.equal(impExtra.ok, false);
    assert.equal(impExtra.code, 'dlc_untrusted_engine_binary');
    assert.equal(impExtra.reason, 'untrusted_file_name');
    assert.equal(impExtra.file, 'extra.json');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('uninstall trash cleanup prevents prefix collisions, skips symlink parents/targets, and preserves verifiedRemoved=false on legacy pending shells', async () => {
  const root = tmp('trash-guard');
  const dlcDir = path.join(root, 'dlc');
  const configDir = path.join(root, 'config');
  const outsideTarget = path.join(root, 'outside-target');
  const realLegacySource = path.join(root, 'real-legacy-parent');
  const symlinkedLegacyParent = path.join(root, 'symlinked-legacy-parent');
  const id = 'foo';
  try {
    fs.mkdirSync(dlcDir, { recursive: true });
    fs.mkdirSync(configDir, { recursive: true });
    fs.mkdirSync(outsideTarget, { recursive: true });
    fs.writeFileSync(path.join(outsideTarget, 'keep.txt'), 'must-survive');

    fs.mkdirSync(path.join(realLegacySource, '.trash-foo-9999-abcdef01'), { recursive: true });
    fs.writeFileSync(path.join(realLegacySource, '.trash-foo-9999-abcdef01', 'keep-legacy.txt'), 'must-survive');

    const ownTrash = path.join(dlcDir, '.trash-foo-1234-deadbeef');
    const siblingTrash = path.join(dlcDir, '.trash-foo-bar-1234-deadbeef');
    fs.mkdirSync(ownTrash, { recursive: true });
    fs.writeFileSync(path.join(ownTrash, 'old.txt'), 'stale');
    fs.mkdirSync(siblingTrash, { recursive: true });
    fs.writeFileSync(path.join(siblingTrash, 'keep.txt'), 'sibling');

    const linkType = process.platform === 'win32' ? 'junction' : 'dir';
    let symlinkCreated = false;
    try {
      fs.symlinkSync(outsideTarget, path.join(dlcDir, '.trash-foo-5678-cafebabe'), linkType);
      fs.symlinkSync(realLegacySource, symlinkedLegacyParent, linkType);
      symlinkCreated = true;
    } catch {}

    installPack(dlcDir, id, validManifest(id));
    const res = uninstallPack(id, { dlcDir, geminiConfigDir: configDir, legacyDlcDir: symlinkCreated ? symlinkedLegacyParent : undefined });
    assert.equal(res.ok, true);
    assert.equal(res.verifiedRemoved, true);
    assert.equal(fs.existsSync(ownTrash), false, 'Matching .trash-<id>-<pid>-<hex> must be cleaned');
    assert.equal(fs.existsSync(path.join(siblingTrash, 'keep.txt')), true, 'Sibling .trash-<id>-bar-* prefix collision must NOT be deleted');
    if (symlinkCreated) {
      assert.equal(fs.existsSync(path.join(outsideTarget, 'keep.txt')), true, 'Symlinked .trash-* target outside root must NOT be deleted');
      assert.equal(fs.existsSync(path.join(realLegacySource, '.trash-foo-9999-abcdef01', 'keep-legacy.txt')), true, 'Symlinked legacy parent must NOT be traversed for trash cleanup');
    }

    // Legacy DELETE_PENDING shell keeps verifiedRemoved: false when cleanup finishes or fallbackConfig fails
    const legRoot = path.join(root, 'pending-legacy');
    const legPack = path.join(legRoot, id);
    const canRoot = path.join(root, 'pending-dlc');
    installPack(canRoot, id, validManifest(id));
    fs.mkdirSync(path.join(legPack, 'bin'), { recursive: true });
    const pendingRes = await uninstallDlcPackage(id, {
      dlcDir: canRoot,
      geminiConfigDir: configDir,
      legacyDlcDir: legRoot,
      retryDelaysMs: [],
      rmSyncImpl(target, options) {
        if (path.resolve(target) === path.resolve(legPack)) { const e = new Error('delete pending'); e.code = 'EPERM'; throw e; }
        fs.rmSync(target, options);
      },
    });
    assert.equal(pendingRes.ok, true);
    assert.equal(pendingRes.removed, true);
    assert.equal(pendingRes.legacyCleanupPending, true);
    assert.equal(pendingRes.verifiedRemoved, false);

    installPack(canRoot, id, validManifest(id));
    const pendingFailFb = await uninstallDlcPackage(id, {
      dlcDir: canRoot,
      geminiConfigDir: configDir,
      legacyDlcDir: legRoot,
      retryDelaysMs: [],
      rmSyncImpl(target, options) {
        if (path.resolve(target) === path.resolve(legPack)) { const e = new Error('delete pending'); e.code = 'EPERM'; throw e; }
        fs.rmSync(target, options);
      },
      async fallbackConfig() { return { ok: false, code: 'dlc_preferences_purge_failed' }; },
    });
    assert.equal(pendingFailFb.ok, false);
    assert.equal(pendingFailFb.verifiedRemoved, false);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('P1-9: commitValidatedDlcEntries preserves .backup-* and returns recovery guidance when rollback rename fails', () => {
  const root = tmp('rollback-fail');
  try {
    const dlcDir = path.join(root, 'dlc');
    const packId = 'my-theme-pack';
    const targetDir = path.join(dlcDir, packId);
    fs.mkdirSync(targetDir, { recursive: true });
    fs.writeFileSync(path.join(targetDir, 'theme.css'), '/* original */\n');
    const themeBuf = Buffer.from('/* next */\n');
    const manifest = {
      id: packId, kind: 'theme', name: 'Theme Pack', version: '1.1.0',
      minPrismVersion: '1.0.9', license: 'MIT',
      integrity: { algorithm: 'sha256', files: { 'theme.css': crypto.createHash('sha256').update(themeBuf).digest('hex') } },
    };
    const mBuf = Buffer.from(JSON.stringify(manifest));
    const entries = [
      { path: 'dlc.manifest.json', segments: ['dlc.manifest.json'], data: mBuf },
      { path: 'theme.css', segments: ['theme.css'], data: themeBuf },
    ];
    const res = commitValidatedDlcEntries(entries, manifest, dlcDir, { source: 'offline', totalBytes: mBuf.length + themeBuf.length }, {
      assertNoSymlink: () => {},
      resolveSafePackTarget: () => ({ realDlc: fs.realpathSync(dlcDir), targetDir, exists: true }),
      isWithinDir: (a, b) => path.resolve(a).startsWith(path.resolve(b)),
      clearMigrationTombstone: () => {},
      renameSync(from, to) {
        if (path.basename(from).startsWith('.staging-')) {
          const err = new Error('staging replace locked'); err.code = 'EBUSY'; throw err;
        }
        if (path.basename(from).startsWith('.backup-') && path.resolve(to) === path.resolve(targetDir)) {
          const err = new Error('backup restore locked'); err.code = 'EBUSY'; throw err;
        }
        fs.renameSync(from, to);
      },
    });
    assert.equal(res.ok, false);
    assert.equal(res.code, 'dlc_rollback_failed');
    assert.equal(res.rollbackFailed, true);
    assert.ok(res.backupDir && fs.existsSync(res.backupDir), 'backupDir must be preserved on disk when rollback rename fails');
    assert.equal(fs.readFileSync(path.join(res.backupDir, 'theme.css'), 'utf8'), '/* original */\n');
    assert.ok(Array.isArray(res.recoverySteps) && res.recoverySteps.length >= 2);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('P1-A: validateDlcPackManifest preserves engine-dlc capabilities.controlToken and protocolVersion', () => {
  const exeHash = '11a2cb29bef0986125dd916ec77bc45dd9ce8bd06b241499e0c3f99e997d4b83';
  const valid = validateDlcPackManifest({
    id: 'wallpaper-scene-engine',
    kind: 'engine-dlc',
    name: 'Wallpaper Scene Engine',
    version: '1.0.5',
    minPrismVersion: '1.0.9',
    license: 'GPL-3.0-only',
    protocolVersion: 2,
    capabilities: { controlToken: true, bakeDir: true, unknownExtra: true },
    compat: { platforms: ['win32'], arch: ['x64'] },
    integrity: { algorithm: 'sha256', files: { 'bin/obsidian-prism-wgc-bridge.exe': exeHash } },
  }, { currentPrismVersion: '1.0.9', platform: 'win32', arch: 'x64' });
  assert.equal(valid.ok, true);
  assert.equal(valid.manifest.protocolVersion, 2);
  assert.equal(valid.manifest.capabilities.controlToken, true);
  assert.equal(valid.manifest.capabilities.bakeDir, true);
  assert.equal(Object.hasOwn(valid.manifest.capabilities, 'unknownExtra'), false);
});

test('unconditional force uninstall cleans corrupted, legacy-manifest, missing-fields, 1.0.0, and file-occupied targets across both paths', async () => {
  const root = tmp('force-uninstall');
  const configDir = path.join(root, 'config');
  fs.mkdirSync(configDir, { recursive: true });
  const cases = [
    {
      name: 'corrupted-tampered',
      id: 'corrupted-pack',
      setup(dir) {
        installPack(dir, 'corrupted-pack', validManifest('corrupted-pack'), { 'theme.css': 'body{}' });
        fs.writeFileSync(path.join(dir, 'corrupted-pack', 'theme.css'), 'tampered-bytes');
      },
    },
    {
      name: 'missing-integrity-files',
      id: 'no-integrity-pack',
      setup(dir) {
        const p = path.join(dir, 'no-integrity-pack');
        fs.mkdirSync(p, { recursive: true });
        fs.writeFileSync(path.join(p, 'dlc.manifest.json'), JSON.stringify({ id: 'no-integrity-pack', kind: 'theme', version: '1.0.0' }));
      },
    },
    {
      name: 'missing-kind',
      id: 'no-kind-pack',
      setup(dir) {
        const p = path.join(dir, 'no-kind-pack');
        fs.mkdirSync(p, { recursive: true });
        fs.writeFileSync(path.join(p, 'dlc.manifest.json'), JSON.stringify({ id: 'no-kind-pack', version: '1.0.0' }));
      },
    },
    {
      name: 'legacy-manifest-only',
      id: 'legacy-manifest-pack',
      setup(dir) {
        const p = path.join(dir, 'legacy-manifest-pack');
        fs.mkdirSync(p, { recursive: true });
        fs.writeFileSync(path.join(p, 'manifest.json'), JSON.stringify({ id: 'legacy-manifest-pack', version: '1.0.0' }));
      },
    },
    {
      name: 'old-v100-engine',
      id: 'wallpaper-scene-engine',
      setup(dir) {
        const p = path.join(dir, 'wallpaper-scene-engine');
        fs.mkdirSync(path.join(p, 'bin'), { recursive: true });
        fs.writeFileSync(path.join(p, 'manifest.json'), JSON.stringify({ id: 'wallpaper-scene-engine', version: '1.0.0' }));
        fs.writeFileSync(path.join(p, 'bin', 'obsidian-prism-wgc-bridge.exe'), 'old-100-exe');
      },
    },
    {
      name: 'regular-file-occupation',
      id: 'file-occupied-pack',
      setup(dir) {
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, 'file-occupied-pack'), 'dirty-regular-file-placeholder');
      },
    },
  ];
  try {
    for (const tc of cases) {
      const dlcDir = path.join(root, tc.name, 'sidecar', 'dlc');
      const pluginDir = path.join(root, tc.name, 'plugin');
      const legacyDir = path.join(pluginDir, 'dlc');
      tc.setup(dlcDir);
      tc.setup(legacyDir);
      const res = await uninstallPack(tc.id, { dlcDir, pluginDir, legacyDlcDir: legacyDir, geminiConfigDir: configDir });
      assert.equal(res.ok, true, `${tc.name} uninstall must succeed: ${res.error}`);
      assert.equal(res.removed, true, `${tc.name} removed must be true`);
      assert.equal(res.verifiedRemoved, true, `${tc.name} verifiedRemoved must be true`);
      assert.equal(fs.existsSync(path.join(dlcDir, tc.id)), false, `${tc.name} canonical target must be removed`);
      assert.equal(fs.existsSync(path.join(legacyDir, tc.id)), false, `${tc.name} legacy target must be removed`);
      const tombstonesPath = path.join(dlcDir, '.dlc-migration-tombstones.json');
      assert.equal(fs.existsSync(tombstonesPath), true, `${tc.name} must write tombstone`);
      const tomb = JSON.parse(fs.readFileSync(tombstonesPath, 'utf8'));
      assert.ok(tomb.uninstalled.includes(tc.id), `${tc.name} tombstone must include ${tc.id}`);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('migrated legacy pack does not resurrect after external manual deletion of canonical dlc directory', () => {
  const root = tmp('no-resurrect');
  const pluginDir = path.join(root, 'plugin');
  const legacyDir = path.join(pluginDir, 'dlc');
  const dlcDir = path.join(root, 'sidecar', 'dlc');
  const id = 'no-zombie-theme';
  try {
    const legacyPack = installPack(legacyDir, id, validManifest(id, { capabilities: { palette: true } }), { 'theme.css': 'body{}' });
    const opts = { pluginDir, legacyDlcDir: legacyDir, dlcDir };

    // First discovery migrates from legacy to canonical while keeping source intact
    const first = discoverDlcPacks(opts);
    assert.equal(first.packs.length, 1);
    assert.equal(first.packs[0].verified, true);
    assert.equal(fs.existsSync(path.join(dlcDir, id, 'theme.css')), true);
    assert.equal(fs.existsSync(path.join(legacyPack, 'theme.css')), true);
    const statePath = path.join(dlcDir, '.dlc-migration-state.json');
    assert.equal(fs.existsSync(statePath), true);
    assert.ok(JSON.parse(fs.readFileSync(statePath, 'utf8')).migrated.includes(id));

    // User manually deletes canonical directory outside uninstallPack
    fs.rmSync(path.join(dlcDir, id), { recursive: true, force: true });
    assert.equal(fs.existsSync(path.join(dlcDir, id)), false);

    // Must NOT resurrect from legacyDir
    const second = discoverDlcPacks(opts);
    assert.equal(second.packs.length, 0);
    assert.equal(fs.existsSync(path.join(dlcDir, id)), false);
    assert.equal(verifyDlcPackage(id, opts).ok, false);
    assert.equal(verifyDlcPackage(id, opts).status, 'not_installed');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('installLocalEngineDlc repairs corrupted/dirty 1.0.0 dirs and regular-file occupation while preserving rendered-cache mp4s', () => {
  const root = tmp('local-engine-repair');
  const id = 'wallpaper-scene-engine';
  try {
    // 1) Corrupted directory with old 1.0.0 untrusted exe + extra dirty files + valid rendered-cache/*.mp4
    const dlcDir1 = path.join(root, 'case1', 'dlc');
    const packDir1 = path.join(dlcDir1, id);
    const cacheDir1 = path.join(packDir1, 'rendered-cache');
    fs.mkdirSync(path.join(packDir1, 'bin'), { recursive: true });
    fs.mkdirSync(cacheDir1, { recursive: true });
    fs.writeFileSync(path.join(packDir1, 'manifest.json'), JSON.stringify({ id, version: '1.0.0' }));
    fs.writeFileSync(path.join(packDir1, 'bin', 'obsidian-prism-wgc-bridge.exe'), 'untrusted-old-100-binary');
    fs.writeFileSync(path.join(packDir1, 'dirty-leftover.tmp'), 'stale');
    fs.writeFileSync(path.join(cacheDir1, 'scene_ok.mp4'), Buffer.from('mp4-video-data'));

    const opts1 = { dlcDir: dlcDir1, platform: 'win32', arch: 'x64' };
    const repaired1 = installLocalEngineDlc(id, opts1);
    assert.equal(repaired1.ok, true, `Repair of corrupted dir failed: ${repaired1.error}`);
    assert.equal(verifyDlcPackage(id, opts1).ok, true);
    assert.equal(fs.existsSync(path.join(packDir1, 'local-bridge.txt')), true);
    assert.equal(fs.existsSync(path.join(packDir1, 'dirty-leftover.tmp')), false);
    assert.equal(fs.existsSync(path.join(packDir1, 'bin', 'obsidian-prism-wgc-bridge.exe')), false);
    assert.equal(fs.existsSync(path.join(cacheDir1, 'scene_ok.mp4')), true);

    // 2) Regular file occupying target path
    const dlcDir2 = path.join(root, 'case2', 'dlc');
    fs.mkdirSync(dlcDir2, { recursive: true });
    fs.writeFileSync(path.join(dlcDir2, id), 'dirty-file-blocker');
    const opts2 = { dlcDir: dlcDir2, platform: 'win32', arch: 'x64' };
    const repaired2 = installLocalEngineDlc(id, opts2);
    assert.equal(repaired2.ok, true, `Repair of file-occupied target failed: ${repaired2.error}`);
    assert.equal(fs.lstatSync(path.join(dlcDir2, id)).isDirectory(), true);
    assert.equal(verifyDlcPackage(id, opts2).ok, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('importOfflineZip allows official/trusted engine-dlc ZIP without expectedSha256 while rejecting unknown native binaries and extra files', () => {
  const root = tmp('offline-engine-allow');
  const id = 'wallpaper-scene-engine';
  const bridgeFile = 'bin/obsidian-prism-wgc-bridge.exe';
  const dlcDir = path.join(root, 'dlc');
  const baseOpts = { dlcDir, platform: 'win32', arch: 'x64' };
  try {
    // 1) Verify official-binary path via prepareDlcZipInstall with allowOfficialBinaryOfflineImport: true (matching officialTrustedBinaries without expectedSha256)
    const officialHash = DLC_PARADIGM_REGISTRY['engine-dlc'].officialTrustedBinaries[id].files[bridgeFile][0];
    const fakeOfficialExe = Buffer.from('FAKE_OFFICIAL_WGC_BRIDGE');
    const stubSha256Hex = (buf) => (
      Buffer.compare(Buffer.from(buf), fakeOfficialExe) === 0
        ? officialHash
        : crypto.createHash('sha256').update(buf).digest('hex')
    );
    const officialManifest = {
      ...validManifest(id, { kind: 'engine-dlc', compat: { platforms: ['win32'], arch: ['x64'] } }),
      integrity: { algorithm: 'sha256', files: { [bridgeFile]: officialHash } },
    };
    const officialZip = buildZip({ 'dlc.manifest.json': JSON.stringify(officialManifest), [bridgeFile]: fakeOfficialExe });
    const deps = { parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath, sha256Hex: stubSha256Hex };
    const allowedOfficial = prepareDlcZipInstall(officialZip, { platform: 'win32', arch: 'x64', allowOfficialBinaryOfflineImport: true }, deps);
    assert.equal(allowedOfficial.ok, true);

    // 2) End-to-end importOfflineZip without expectedSha256 succeeds when binary matches trustedEngineReleases
    const signedExe = Buffer.from('signed-wgc-bridge-v110');
    const signedHash = crypto.createHash('sha256').update(signedExe).digest('hex');
    const trustedEngineReleases = { [id]: { files: { [bridgeFile]: [signedHash] } } };
    const goodZipPath = writePackageZip(root, packageManifest(id, 'engine-dlc', { [bridgeFile]: signedExe }), { [bridgeFile]: signedExe });
    const okImp = importOfflineZip(goodZipPath, { ...baseOpts, trustedEngineReleases });
    assert.equal(okImp.ok, true, okImp.error);
    assert.equal(verifyDlcPackage(id, { ...baseOpts, trustedEngineReleases }).ok, true);

    // 3) Unknown .exe / .dll / .node or extra undeclared/untrusted files remain strictly rejected
    for (const badFile of ['bin/unknown.exe', 'bin/hook.dll', 'bin/native.node']) {
      const payload = Buffer.from(`rogue-${badFile}`);
      const badZipPath = writePackageZip(root, packageManifest(id, 'engine-dlc', { [badFile]: payload }), { [badFile]: payload });
      const res = importOfflineZip(badZipPath, { ...baseOpts, dlcDir: path.join(root, 'bad-bin') });
      assert.equal(res.ok, false, `Must reject ${badFile}`);
      assert.equal(res.code, 'dlc_untrusted_engine_binary');
    }
    const extraFiles = { [bridgeFile]: signedExe, 'extra.txt': 'untrusted-extra' };
    const extraZipPath = writePackageZip(root, packageManifest(id, 'engine-dlc', extraFiles), extraFiles);
    const extraRes = importOfflineZip(extraZipPath, { ...baseOpts, dlcDir: path.join(root, 'bad-extra'), trustedEngineReleases });
    assert.equal(extraRes.ok, false);
    assert.equal(extraRes.code, 'dlc_untrusted_engine_binary');
    assert.equal(extraRes.reason, 'untrusted_file_name');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('scanThemeCssUrls blocks external/file/escape targets in image(), image-set(), -webkit-image-set(), and url() while allowing local relative assets', () => {
  const root = tmp('css-image-set-scan');
  try {
    const blockedCssList = [
      'a { background-image: image-set("https://evil.example/a.png" 1x); }',
      "a { background-image: -webkit-image-set('file:///etc/passwd' 1x); }",
      'a { background-image: image("https://evil.example/b.png"); }',
      'a { background: url(file:///C:/x.png); }',
      'a { background-image: image-set("../escape.png" 1x); }',
      'a { background-image: image-set(url("https://evil.example/nested.png") 1x); }',
      'a { background-image: image-set(url(file:///C:/nested.png) 1x); }',
      'a { background-image: image-set(url(../escape.png) 1x); }',
      'a { background-image: image-set("assets/bg.png" 1x, "https://evil.example/hi.png" 2x); }',
    ];
    for (const kind of ['theme', 'ui-addon']) {
      const paradigm = DLC_PARADIGM_REGISTRY[kind];
      for (const [index, css] of blockedCssList.entries()) {
        const directScan = paradigm.staticSecurityScan('theme.css', Buffer.from(css, 'utf8'));
        assert.equal(directScan.ok, false, `${kind} must reject: ${css}`);
        assert.equal(directScan.code, 'dlc_static_security_failed');
        assert.equal(directScan.reason, 'external_css_url');

        const id = `blocked-imgset-${kind}-${index}`;
        const files = { 'theme.css': css };
        const res = importOfflineZip(writePackageZip(root, packageManifest(id, kind, files), files), {
          dlcDir: path.join(root, 'dlc', id),
        });
        assert.equal(res.ok, false, `${kind} ZIP must reject: ${css}`);
        assert.equal(res.code, 'dlc_static_security_failed');
        assert.equal(res.reason, 'external_css_url');
      }
    }

    const allowedFiles = {
      'theme.css': [
        'a { background-image: image-set("assets/bg.png" 1x); }',
        'b { background-image: -webkit-image-set(\'assets/bg.png\' 1x, url("assets/bg2.png") 2x); }',
        'c { background-image: image(/* ignored "https://evil.example/c.png" */ "assets/bg.png"); }',
      ].join('\n'),
      'assets/bg.png': 'png1',
      'assets/bg2.png': 'png2',
    };
    const allowedScan = DLC_PARADIGM_REGISTRY.theme.staticSecurityScan('theme.css', Buffer.from(allowedFiles['theme.css'], 'utf8'));
    assert.equal(allowedScan.ok, true, allowedScan.reason);
    const allowedRes = importOfflineZip(writePackageZip(root, packageManifest('local-image-set', 'theme', allowedFiles), allowedFiles), {
      dlcDir: path.join(root, 'dlc', 'local-image-set'),
    });
    assert.equal(allowedRes.ok, true, allowedRes.error);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('DLC dual-layer trust roots, Ed25519 signature verification, offline ZIP import, verifyInstalledPackDir & wgc-transport', async () => {
  const {
    DLC_OFFICIAL_ED25519_PUBKEYS,
    WGC_TRUSTED_EXE_SHA256,
    buildDlcIntegritySignPayload,
  } = require('../src/config/dlc-trust-roots.cjs');
  const {
    verifyManifestEd25519Signature,
    verifyTrustedEngineFiles,
    verifyTrustedUiAddonFiles,
  } = await import('../src/dlc/dlc-paradigm.mjs');
  const { verifyInstalledPackDir } = await import('../src/dlc/dlc-integrity.mjs');
  const { verifyTrustedBridgeExeTransport } = await import('../src/daemon/wgc-transport.mjs');

  assert.ok(WGC_TRUSTED_EXE_SHA256.includes('ba0478d57f006d7b952922b9a8028631559fe77f0d2964351c320a611484f4f1'), 'must include v1.0.9 WGC hash');
  assert.ok(WGC_TRUSTED_EXE_SHA256.includes('c8a521524ca133e594a8a18229afb2fb0ad3b86ad54fc16ecace802b9bc5ab65'), 'must include v1.1.0-beta.1 WGC hash');
  assert.deepEqual([...DLC_OFFICIAL_ED25519_PUBKEYS], ['x2uDORYuzN7hb7bS//VtS+WtpKSlcTgEPGPeaOZAojE=']);
  assert.equal(Buffer.from(DLC_OFFICIAL_ED25519_PUBKEYS[0], 'base64').length, 32);

  // buildDlcIntegritySignPayload validation and deterministic sorting
  assert.equal(buildDlcIntegritySignPayload(null), '');
  assert.equal(buildDlcIntegritySignPayload({ id: '', version: '1.0.0', integrity: { files: { a: '1' } } }), '');
  assert.equal(buildDlcIntegritySignPayload({ id: 'a', version: '1.0.0', integrity: { files: {} } }), '');
  assert.equal(
    buildDlcIntegritySignPayload({ id: 'test-pack', version: '1.2.3', integrity: { files: { 'z/b.txt': 'ABCD', 'a.txt': 'DEAD' } } }),
    'obsidian-prism-dlc-v1\ntest-pack\n1.2.3\na.txt:dead\nz/b.txt:abcd'
  );

  // Manifest schema validation for integrity.sigAlg & integrity.signature
  const shaA = crypto.createHash('sha256').update('payload').digest('hex');
  const baseSchema = { id: 'sig-theme', kind: 'theme', name: 'Sig', version: '1.0.0', minPrismVersion: '1.0.9', license: 'GPL-3.0-only' };
  assert.equal(validateDlcPackManifest({ ...baseSchema, integrity: { algorithm: 'sha256', sigAlg: 'rsa', files: { 'a.css': shaA } } }).code, 'dlc_integrity_failed');
  assert.equal(validateDlcPackManifest({ ...baseSchema, integrity: { algorithm: 'sha256', signature: '', files: { 'a.css': shaA } } }).code, 'dlc_integrity_failed');
  assert.equal(validateDlcPackManifest({ ...baseSchema, integrity: { algorithm: 'sha256', signature: 'bad!sig', files: { 'a.css': shaA } } }).code, 'dlc_integrity_failed');
  assert.equal(validateDlcPackManifest({ ...baseSchema, integrity: { algorithm: 'sha256', signature: 'A'.repeat(260), files: { 'a.css': shaA } } }).code, 'dlc_integrity_failed');

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const spkiDer = publicKey.export({ format: 'der', type: 'spki' });
  const rawPub32 = spkiDer.subarray(spkiDer.length - 32);
  const pubB64 = rawPub32.toString('base64');
  const pubHex = rawPub32.toString('hex');
  const pubPem = publicKey.export({ format: 'pem', type: 'spki' });

  const root = tmp('ed25519-verify');
  try {
    const id = 'wallpaper-scene-engine';
    const bridgeRel = 'bin/obsidian-prism-wgc-bridge.exe';
    const unregisteredExe = Buffer.from('MZ-UNREGISTERED-ED25519-SIGNED-V120');
    const exeHash = crypto.createHash('sha256').update(unregisteredExe).digest('hex');
    assert.equal(WGC_TRUSTED_EXE_SHA256.includes(exeHash), false);

    const manifest = {
      id, kind: 'engine-dlc', parentModule: 'wallpaper', name: 'Wallpaper Scene Engine',
      version: '1.2.0', protocolVersion: 2, capabilities: { controlToken: true, bakeDir: true },
      compat: { minPrismVersion: '1.0.9', platforms: ['win32'], arch: ['x64'] },
      license: 'GPL-3.0-only',
      integrity: { algorithm: 'sha256', files: { [bridgeRel]: exeHash } },
    };
    const signPayload = buildDlcIntegritySignPayload(manifest);
    const sigB64 = crypto.sign(null, Buffer.from(signPayload, 'utf8'), privateKey).toString('base64');
    manifest.integrity.sigAlg = 'ed25519';
    manifest.integrity.signature = sigB64;

    const validated = validateDlcPackManifest(manifest, { currentPrismVersion: '1.0.9', platform: 'win32', arch: 'x64' });
    assert.equal(validated.ok, true);
    assert.equal(validated.manifest.integrity.sigAlg, 'ed25519');
    assert.equal(validated.manifest.integrity.signature, sigB64);

    // Pubkey formats: base64 raw 32B, 64-hex, PEM, and KeyObject
    assert.equal(verifyManifestEd25519Signature(validated.manifest, [pubB64]), true);
    assert.equal(verifyManifestEd25519Signature(validated.manifest, [pubHex]), true);
    assert.equal(verifyManifestEd25519Signature(validated.manifest, [pubPem]), true);
    assert.equal(verifyManifestEd25519Signature(validated.manifest, [publicKey]), true);
    assert.equal(verifyManifestEd25519Signature(validated.manifest), false, 'untrusted key must not verify against official pubkeys');

    // Tampered manifest fields must fail signature verification
    assert.equal(verifyManifestEd25519Signature({ ...validated.manifest, version: '1.2.1' }, [pubB64]), false);
    const badSigBuf = Buffer.from(sigB64, 'base64');
    badSigBuf[0] ^= 0xff;
    assert.equal(verifyManifestEd25519Signature({
      ...validated.manifest,
      integrity: { ...validated.manifest.integrity, signature: badSigBuf.toString('base64') },
    }, [pubB64]), false);

    // Offline ZIP import & verifyInstalledPackDir & verifyTrustedBridgeExeTransport succeed with unregistered exe SHA-256
    const dlcDir = path.join(root, 'dlc');
    const zipPath = writePackageZip(root, manifest, { [bridgeRel]: unregisteredExe });
    const deniedNoPubkey = importOfflineZip(zipPath, { dlcDir, platform: 'win32', arch: 'x64' });
    assert.equal(deniedNoPubkey.ok, false);
    assert.equal(deniedNoPubkey.code, 'dlc_untrusted_engine_binary');

    const okImport = importOfflineZip(zipPath, { dlcDir, platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] });
    assert.equal(okImport.ok, true, okImport.error);
    const dirRes = verifyInstalledPackDir(id, path.join(dlcDir, id), { platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] });
    assert.equal(dirRes.ok, true, dirRes.error);
    assert.equal(dirRes.manifest.integrity.sigAlg, 'ed25519');

    const exePath = path.join(dlcDir, id, bridgeRel);
    const transportOk = verifyTrustedBridgeExeTransport(exePath, {
      shouldVerifyBinary: true,
      resolvedDlcDir: dlcDir,
      opts: { platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] },
    });
    assert.equal(transportOk.ok, true);
    assert.equal(transportOk.supportsControlToken, true);

    // Also direct prepareDlcZipInstall works without allowOfficialBinaryOfflineImport when signed
    const prepOk = prepareDlcZipInstall(fs.readFileSync(zipPath), {
      platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64],
    }, {
      parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath,
      sha256Hex: (buf) => crypto.createHash('sha256').update(buf).digest('hex').toLowerCase(),
    });
    assert.equal(prepOk.ok, true);

    // Tampered exe bytes on disk must fail verifyInstalledPackDir and verifyTrustedBridgeExeTransport
    fs.writeFileSync(exePath, Buffer.from('MZ-TAMPERED-BYTES'));
    assert.equal(verifyInstalledPackDir(id, path.join(dlcDir, id), { platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] }).ok, false);
    assert.equal(verifyTrustedBridgeExeTransport(exePath, {
      shouldVerifyBinary: true, resolvedDlcDir: dlcDir, opts: { platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] },
    }).ok, false);

    // Tampered signature on disk must fail verifyTrustedEngineFiles and verifyTrustedBridgeExeTransport
    fs.writeFileSync(exePath, unregisteredExe);
    const diskManifestPath = path.join(dlcDir, id, 'dlc.manifest.json');
    const diskManifest = JSON.parse(fs.readFileSync(diskManifestPath, 'utf8'));
    diskManifest.integrity.signature = badSigBuf.toString('base64');
    fs.writeFileSync(diskManifestPath, JSON.stringify(diskManifest));
    assert.equal(verifyTrustedEngineFiles(id, new Map([[bridgeRel, unregisteredExe]]), { manifest: diskManifest, trustedEd25519Pubkeys: [pubB64] }).ok, false);
    assert.equal(verifyTrustedBridgeExeTransport(exePath, {
      shouldVerifyBinary: true, resolvedDlcDir: dlcDir, opts: { platform: 'win32', arch: 'x64', trustedEd25519Pubkeys: [pubB64] },
    }).ok, false);

    // Signed ui-addon (periodic-keyboard-3d v1.1.1 with updated file bytes) passes verifyTrustedUiAddonFiles
    const uiId = 'periodic-keyboard-3d';
    const uiFilesMap = new Map([
      'pbr-grain-assets.js', 'audio-fx.js', 'oled-cyber-screen.js',
      'keyboard-3d-gl.js', 'bento-ui.js', 'periodic-picker.js',
    ].map((name) => [name, Buffer.from(`// signed ${name}`)]));
    const uiManifest = {
      id: uiId, kind: 'ui-addon', parentModule: 'periodicModelPicker', name: '3D Periodic Keyboard',
      version: '1.1.1', compat: { minPrismVersion: '1.0.9' }, license: 'GPL-3.0-only',
      integrity: {
        algorithm: 'sha256',
        files: Object.fromEntries([...uiFilesMap].map(([n, b]) => [n, crypto.createHash('sha256').update(b).digest('hex')])),
      },
    };
    uiManifest.integrity.sigAlg = 'ed25519';
    uiManifest.integrity.signature = crypto.sign(null, Buffer.from(buildDlcIntegritySignPayload(uiManifest), 'utf8'), privateKey).toString('base64');
    assert.equal(verifyTrustedUiAddonFiles(uiId, uiFilesMap, { manifest: uiManifest, packVersion: '1.1.1', trustedEd25519Pubkeys: [pubB64] }).ok, true);
    assert.equal(verifyTrustedUiAddonFiles(uiId, uiFilesMap, { manifest: uiManifest, packVersion: '1.1.1' }).ok, false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
