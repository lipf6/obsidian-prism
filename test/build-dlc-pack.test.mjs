import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  DLC_CATALOG_SCHEMA_VERSION,
  buildPeriodic3dZip,
  buildWallpaperSceneEngineZip,
} from '../scripts/build-dlc-pack.mjs';
import { DLC_MANIFEST_URL, getDlcState } from '../src/dlc/dlc-manager.mjs';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeTmpDir(prefix = 'prism-dlc-build-') {
  return fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex').toLowerCase();
}

test('build-dlc-pack: packing periodic-3d and wallpaper-scene-engine into the same outDir auto-merges dual-pack manifest.json cleanly in both orders', async (t) => {
  const tmp = makeTmpDir();
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const fakeExe = path.join(tmp, 'obsidian-prism-wgc-bridge.exe');
  fs.writeFileSync(fakeExe, Buffer.from('MZ-DUAL-PACK-MERGE-TEST-V110'));

  // Order 1: Pack A (periodic-keyboard-3d) -> Pack B (wallpaper-scene-engine)
  const out1 = path.join(tmp, 'out-a-then-b');
  const resA1 = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: out1 });
  assert.equal(resA1.ok, true);
  assert.equal(resA1.schemaVersion, DLC_CATALOG_SCHEMA_VERSION);
  assert.equal(resA1.packs.length, 1);

  const resB1 = buildWallpaperSceneEngineZip({
    exePath: fakeExe,
    rootDir: ROOT_DIR,
    outDir: out1,
    releaseTag: 'v1.0.9-beta.5',
    allowUnregisteredDevExe: true,
  });
  assert.equal(resB1.ok, true);
  assert.equal(resB1.manifestPath, path.join(out1, 'manifest.json'));

  const merged1 = JSON.parse(fs.readFileSync(path.join(out1, 'manifest.json'), 'utf8'));
  assert.equal(merged1.schemaVersion, 1);
  assert.deepEqual(merged1.packs.map((p) => p.id), ['periodic-keyboard-3d', 'wallpaper-scene-engine']);

  const packA = merged1.packs[0];
  const packB = merged1.packs[1];
  assert.equal(packA.sha256, sha256(fs.readFileSync(resA1.zipPath)));
  assert.equal(packA.bytes, fs.statSync(resA1.zipPath).size);
  assert.equal(packA.sizeBytes, packA.bytes);
  assert.ok(Array.isArray(packA.entries) && packA.entries.length === packA.files.length + 1);

  assert.equal(packB.sha256, sha256(fs.readFileSync(resB1.zipPath)));
  assert.equal(packB.bytes, fs.statSync(resB1.zipPath).size);
  assert.equal(packB.sizeBytes, packB.bytes);
  assert.deepEqual(packB.files, ['bin/obsidian-prism-wgc-bridge.exe']);
  assert.ok(Array.isArray(packB.entries) && packB.entries.length === 2);

  // Compatible with src/dlc/dlc-manager.mjs getDlcState()
  const state = await getDlcState({
    baseDir: path.join(tmp, 'dlc-state-check'),
    dnsLookup: async () => [{ address: '185.199.108.153', family: 4 }],
    fetchFn: async (url) => {
      assert.equal(url, DLC_MANIFEST_URL);
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        async arrayBuffer() {
          const buf = fs.readFileSync(path.join(out1, 'manifest.json'));
          return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
        },
      };
    },
  });
  assert.equal(state.remoteFetched, true);
  assert.equal(state.packs.find((p) => p.id === 'periodic-keyboard-3d')?.sha256, packA.sha256);
  assert.equal(state.packs.find((p) => p.id === 'wallpaper-scene-engine')?.sha256, packB.sha256);

  // Order 2: Pack B -> Pack A produces identical deterministic canonical order
  const out2 = path.join(tmp, 'out-b-then-a');
  buildWallpaperSceneEngineZip({
    exePath: fakeExe,
    rootDir: ROOT_DIR,
    outDir: out2,
    releaseTag: 'v1.0.9-beta.5',
    allowUnregisteredDevExe: true,
  });
  buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: out2 });
  const merged2 = JSON.parse(fs.readFileSync(path.join(out2, 'manifest.json'), 'utf8'));
  assert.deepEqual(merged2.packs.map((p) => p.id), ['periodic-keyboard-3d', 'wallpaper-scene-engine']);
  assert.equal(merged2.packs[0].sha256, packA.sha256);
  assert.equal(merged2.packs[1].sha256, packB.sha256);

  // Repacking Pack A updates Pack A while preserving Pack B
  const resAUpdated = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: out1 });
  assert.equal(resAUpdated.packs.length, 2);
  assert.equal(resAUpdated.packs[1].sha256, packB.sha256);
});

test('build-dlc-pack: validates existing manifest entries & on-disk ZIPs, supports --merge-manifest and --no-merge, and verifies CLI aliases', (t) => {
  const tmp = makeTmpDir('prism-dlc-merge-guard-');
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const fakeExe = path.join(tmp, 'obsidian-prism-wgc-bridge.exe');
  fs.writeFileSync(fakeExe, Buffer.from('MZ-MERGE-GUARD-EXE-V110'));

  // 1) Tampered local ZIP in outDir causes merge validation to fail closed
  const tamperedDir = path.join(tmp, 'tampered');
  const firstA = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: tamperedDir });
  fs.writeFileSync(firstA.zipPath, Buffer.from('corrupted-zip-bytes'));
  assert.throws(
    () => buildWallpaperSceneEngineZip({
      exePath: fakeExe,
      rootDir: ROOT_DIR,
      outDir: tamperedDir,
      allowUnregisteredDevExe: true,
    }),
    /existing_pack_size_mismatch|existing_pack_sha256_mismatch/
  );

  // 2) Corrupt existing manifest.json entry fails closed
  const badMetaDir = path.join(tmp, 'bad-meta');
  fs.mkdirSync(badMetaDir, { recursive: true });
  fs.writeFileSync(
    path.join(badMetaDir, 'manifest.json'),
    JSON.stringify({
      schemaVersion: 1,
      packs: [{
        id: 'periodic-keyboard-3d',
        kind: 'ui-addon',
        version: 'not-semver',
        minPrismVersion: '1.0.9',
        license: 'GPL-3.0-only',
        url: 'https://rmvdesi.github.io/obsidian-prism/dlc/periodic-keyboard-3d-v1.1.0.zip',
        sha256: 'bad',
        sizeBytes: 100,
        files: ['periodic-picker.js'],
      }],
    })
  );
  assert.throws(
    () => buildWallpaperSceneEngineZip({
      exePath: fakeExe,
      rootDir: ROOT_DIR,
      outDir: badMetaDir,
      allowUnregisteredDevExe: true,
    }),
    /invalid_existing_dlc_pack/
  );

  // 3) --no-merge overwrites malformed or previous manifest with single pack
  const noMergeOut = execFileSync(process.execPath, [
    path.join(ROOT_DIR, 'scripts', 'build-dlc-pack.mjs'),
    '--pack', 'we-scene',
    '--exe', fakeExe,
    '--out-dir', badMetaDir,
    '--allow-unregistered-dev-exe',
    '--no-merge',
  ], { encoding: 'utf8' });
  const parsedNoMerge = JSON.parse(noMergeOut.trim());
  assert.equal(parsedNoMerge.ok, true);
  assert.equal(parsedNoMerge.packs.length, 1);
  assert.equal(parsedNoMerge.packs[0].id, 'wallpaper-scene-engine');

  // 4) --merge-manifest merges external manifest into a clean outDir without requiring remote zip on disk
  const extDir = path.join(tmp, 'external');
  const extBuilt = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: extDir });
  const mergeOnlyOut = path.join(tmp, 'merge-only');
  const cliMergeOut = execFileSync(process.execPath, [
    path.join(ROOT_DIR, 'scripts', 'build-dlc-pack.mjs'),
    '--pack', 'wallpaper-scene-engine',
    '--exe', fakeExe,
    '--out-dir', mergeOnlyOut,
    '--merge-manifest', extBuilt.manifestPath,
    '--allow-unregistered-dev-exe',
  ], { encoding: 'utf8' });
  const parsedMerge = JSON.parse(cliMergeOut.trim());
  assert.equal(parsedMerge.ok, true);
  assert.deepEqual(parsedMerge.packs.map((p) => p.id), ['periodic-keyboard-3d', 'wallpaper-scene-engine']);

  // Missing explicit --merge-manifest fails closed
  assert.throws(
    () => buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: mergeOnlyOut, mergeManifestPath: path.join(tmp, 'does-not-exist.json') }),
    /missing_merge_manifest/
  );
});

test('build-dlc-pack: maybeSignDlcManifest silently skips empty key and signs manifest with Ed25519 PEM / escaped newlines / env', async () => {
  const { maybeSignDlcManifest } = await import('../scripts/build-dlc-pack.mjs');
  const { parseSafeZipBuffer } = await import('../src/dlc/dlc-zip.mjs');
  const { verifyManifestEd25519Signature } = await import('../src/dlc/dlc-paradigm.mjs');

  const tmp = makeTmpDir('prism-dlc-sign-');
  const prevEnv = process.env.DLC_ED25519_PRIVATE_KEY;
  try {
    delete process.env.DLC_ED25519_PRIVATE_KEY;

    // 1) Empty/whitespace private key silently skips without mutating manifest or throwing
    const unsignedManifest = {
      id: 'wallpaper-scene-engine',
      version: '1.1.0',
      integrity: { algorithm: 'sha256', files: { 'bin/obsidian-prism-wgc-bridge.exe': 'a'.repeat(64) } },
    };
    maybeSignDlcManifest(unsignedManifest, '   ');
    assert.equal(unsignedManifest.integrity.sigAlg, undefined);
    assert.equal(unsignedManifest.integrity.signature, undefined);

    const periodicDir = path.join(tmp, 'periodic-unsigned');
    const pUnsigned = buildPeriodic3dZip({ rootDir: ROOT_DIR, outDir: periodicDir });
    const pManifest = JSON.parse(parseSafeZipBuffer(fs.readFileSync(pUnsigned.zipPath)).entries.find((e) => e.path === 'dlc.manifest.json').data.toString('utf8'));
    assert.equal(pManifest.integrity.sigAlg, undefined);

    // 2) Non-empty Ed25519 private key (including \n-escaped PEM) signs wallpaper-scene-engine v1.1.0 cleanly
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
    const spki = publicKey.export({ format: 'der', type: 'spki' });
    const pubB64 = spki.subarray(spki.length - 32).toString('base64');
    const pemEscaped = privateKey.export({ format: 'pem', type: 'pkcs8' }).replace(/\r?\n/g, '\\n');

    const fakeExe = path.join(tmp, 'obsidian-prism-wgc-bridge.exe');
    fs.writeFileSync(fakeExe, Buffer.from('MZ-ED25519-BUILD-SIGN-TEST'));

    const signedOut = path.join(tmp, 'signed-engine');
    const builtSigned = buildWallpaperSceneEngineZip({
      exePath: fakeExe,
      rootDir: ROOT_DIR,
      outDir: signedOut,
      ed25519PrivateKey: pemEscaped,
      ed25519PublicKeys: [pubB64],
    });
    assert.equal(builtSigned.ok, true);
    assert.equal(builtSigned.version, '1.1.0');
    assert.equal(path.basename(builtSigned.zipPath), 'wallpaper-scene-engine-v1.1.0.zip');
    const parsedSigned = parseSafeZipBuffer(fs.readFileSync(builtSigned.zipPath), { kind: 'engine-dlc' });
    const innerSigned = JSON.parse(parsedSigned.entries.find((e) => e.path === 'dlc.manifest.json').data.toString('utf8'));
    assert.equal(innerSigned.integrity.sigAlg, 'ed25519');
    assert.ok(typeof innerSigned.integrity.signature === 'string' && innerSigned.integrity.signature.length > 0);
    assert.equal(verifyManifestEd25519Signature(innerSigned, [pubB64]), true);

    // 3) CLI --ed25519-key signs manifest cleanly (even when allowUnregisteredDevExe is set for self-check)
    const cliOutDir = path.join(tmp, 'cli-signed');
    const cliStdout = execFileSync(process.execPath, [
      path.join(ROOT_DIR, 'scripts', 'build-dlc-pack.mjs'),
      '--pack', 'wallpaper-scene-engine',
      '--exe', fakeExe,
      '--out-dir', cliOutDir,
      '--allow-unregistered-dev-exe',
      '--ed25519-key', pemEscaped,
    ], { encoding: 'utf8' });
    const cliRes = JSON.parse(cliStdout.trim());
    assert.equal(cliRes.ok, true);
    const cliManifest = JSON.parse(parseSafeZipBuffer(fs.readFileSync(cliRes.zipPath), { kind: 'engine-dlc' }).entries.find((e) => e.path === 'dlc.manifest.json').data.toString('utf8'));
    assert.equal(cliManifest.integrity.sigAlg, 'ed25519');
    assert.equal(verifyManifestEd25519Signature(cliManifest, [pubB64]), true);

    // 4) release.yml passes DLC_ED25519_PRIVATE_KEY secret to packaging step
    const releaseYml = fs.readFileSync(path.join(ROOT_DIR, '.github', 'workflows', 'release.yml'), 'utf8');
    assert.ok(releaseYml.includes('DLC_ED25519_PRIVATE_KEY: ${{ secrets.DLC_ED25519_PRIVATE_KEY }}'));
  } finally {
    if (prevEnv === undefined) delete process.env.DLC_ED25519_PRIVATE_KEY;
    else process.env.DLC_ED25519_PRIVATE_KEY = prevEnv;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
