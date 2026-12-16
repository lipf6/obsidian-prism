import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';

import {
  extractLinuxTarGzSafe,
  stageAndSpawnLinuxUpgrade,
} from '../src/daemon/linux-release-updater.mjs';
import {
  UpdateService,
  LATEST_RELEASE_API,
} from '../sidecars/daemon/update-service.mjs';
import { buildCombinedUpdateStatus } from '../src/daemon/repo-update-coordinator.mjs';
import { collectNativePluginEntries } from '../scripts/build-common.mjs';
import { buildTarBuffer, collectLinuxPortableEntries } from '../scripts/build-linux.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

function makeTempDir(prefix = 'prism-linux-upd-unit-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeOctal(buf, offset, len, value) {
  const digits = len - 1;
  const oct = Math.max(0, Math.trunc(value)).toString(8).padStart(digits, '0').slice(-digits);
  buf.write(oct, offset, digits, 'ascii');
  buf[offset + digits] = 0;
}

function makeRawTarEntry({ name, typeFlag = '0', data = Buffer.alloc(0), mode = 0o644, linkName = '' }) {
  const hdr = Buffer.alloc(512, 0);
  const nameBytes = Buffer.from(name, 'utf8');
  nameBytes.copy(hdr, 0, 0, Math.min(100, nameBytes.length));
  writeOctal(hdr, 100, 8, mode);
  writeOctal(hdr, 108, 8, 0);
  writeOctal(hdr, 116, 8, 0);
  writeOctal(hdr, 124, 12, data.length);
  writeOctal(hdr, 136, 12, 0);
  hdr.fill(0x20, 148, 156);
  hdr[156] = typeFlag.charCodeAt(0);
  if (linkName) {
    const linkBytes = Buffer.from(linkName, 'utf8');
    linkBytes.copy(hdr, 157, 0, Math.min(100, linkBytes.length));
  }
  hdr.write('ustar\0', 257, 6, 'ascii');
  hdr.write('00', 263, 2, 'ascii');
  let sum = 0;
  for (let i = 0; i < 512; i++) sum += hdr[i];
  hdr.write(sum.toString(8).padStart(6, '0'), 148, 6, 'ascii');
  hdr[154] = 0;
  hdr[155] = 0x20;
  const pad = (512 - (data.length % 512)) % 512;
  return pad > 0 ? Buffer.concat([hdr, data, Buffer.alloc(pad, 0)]) : Buffer.concat([hdr, data]);
}

function makeRawTarGz(entries) {
  return zlib.gzipSync(Buffer.concat([...entries.map(makeRawTarEntry), Buffer.alloc(1024, 0)]));
}

function makePaxRecord(key, value) {
  const tail = Buffer.from(` ${key}=${value}\n`, 'utf8');
  let len = tail.length + 1;
  while (true) {
    const prefix = String(len);
    const total = prefix.length + tail.length;
    if (total === len) return Buffer.concat([Buffer.from(prefix, 'ascii'), tail]);
    len = total;
  }
}

test('extractLinuxTarGzSafe extracts valid ustar/LongLink archives, skips root ./ & benign PAX headers, and preserves safe modes', () => {
  const tmpDir = makeTempDir();
  try {
    const longPath =
      'obsidian-prism-linux/native-plugin/' +
      'nested-dir-segment-'.repeat(6) +
      'deep-file.txt';
    assert.ok(longPath.length > 120);

    const payloadTar = buildTarBuffer([
      { name: 'obsidian-prism-linux/install.sh', data: Buffer.from('#!/bin/sh\necho ok\n', 'utf8'), mode: 0o755 },
      { name: 'obsidian-prism-linux/native-plugin/tools/install-plugin.cjs', data: Buffer.from('module.exports = 1;\n', 'utf8'), mode: 0o644 },
      { name: longPath, data: Buffer.from('long-name-content', 'utf8'), mode: 0o644 },
    ]);
    // Prepend root "./" dir entry and benign PAX header entry without path=
    const combinedTar = Buffer.concat([
      makeRawTarEntry({ name: './', typeFlag: '5', mode: 0o755 }),
      makeRawTarEntry({ name: 'PaxHeader/meta', typeFlag: 'x', data: makePaxRecord('foo', 'bar') }),
      makeRawTarEntry({ name: 'PaxHeader/global', typeFlag: 'g', data: makePaxRecord('comment', 'ok') }),
      payloadTar,
    ]);
    const gz = zlib.gzipSync(combinedTar);

    const res = extractLinuxTarGzSafe(gz, tmpDir);
    assert.equal(res.fileCount, 3);
    assert.ok(res.totalBytes > 0);
    assert.equal(
      fs.readFileSync(path.join(tmpDir, 'obsidian-prism-linux', 'native-plugin', 'tools', 'install-plugin.cjs'), 'utf8'),
      'module.exports = 1;\n'
    );
    assert.equal(fs.readFileSync(path.join(tmpDir, ...longPath.split('/')), 'utf8'), 'long-name-content');
    if (process.platform !== 'win32') {
      const shMode = fs.statSync(path.join(tmpDir, 'obsidian-prism-linux', 'install.sh')).mode & 0o777;
      assert.equal(shMode & 0o100, 0o100, 'executable bit on install.sh should be preserved');
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('extractLinuxTarGzSafe handles PAX x path= long paths without leaking across entries or being cleared by global g header', () => {
  const tmpDir = makeTempDir();
  try {
    const paxLongPath =
      'obsidian-prism-linux/native-plugin/' +
      'pax-segment-'.repeat(10) +
      'utf8-file.txt';
    assert.ok(paxLongPath.length > 120);

    const gz = makeRawTarGz([
      { name: 'PaxHeader/p', typeFlag: 'x', data: Buffer.concat([makePaxRecord('mtime', '1700000000'), makePaxRecord('path', paxLongPath)]) },
      { name: 'PaxHeader/global', typeFlag: 'g', data: makePaxRecord('comment', 'keep-pending-pax-path') },
      { name: 'truncated-ustar-name', typeFlag: '0', data: Buffer.from('pax-content', 'utf8') },
      { name: 'obsidian-prism-linux/after-pax.txt', typeFlag: '0', data: Buffer.from('normal-content', 'utf8') },
    ]);

    const res = extractLinuxTarGzSafe(gz, tmpDir);
    assert.equal(res.fileCount, 2);
    assert.equal(fs.readFileSync(path.join(tmpDir, ...paxLongPath.split('/')), 'utf8'), 'pax-content');
    assert.equal(fs.readFileSync(path.join(tmpDir, 'obsidian-prism-linux', 'after-pax.txt'), 'utf8'), 'normal-content');
    assert.equal(fs.existsSync(path.join(tmpDir, 'truncated-ustar-name')), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('extractLinuxTarGzSafe rejects symlinks, hardlinks, special typeFlags, oversized metadata, PAX/ustar traversal, backslashes, NUL, duplicate overwrite, and malformed sizes', () => {
  const cases = [
    {
      label: 'symlink entry (typeFlag 2)',
      gz: makeRawTarGz([{ name: 'obsidian-prism-linux/link', typeFlag: '2', linkName: '/etc/passwd' }]),
      err: /refused_tar_symlink/,
    },
    {
      label: 'hardlink entry (typeFlag 1)',
      gz: makeRawTarGz([{ name: 'obsidian-prism-linux/hard', typeFlag: '1', linkName: 'obsidian-prism-linux/a' }]),
      err: /refused_tar_symlink/,
    },
    {
      label: 'char device (typeFlag 3)',
      gz: makeRawTarGz([{ name: 'obsidian-prism-linux/chr', typeFlag: '3' }]),
      err: /refused_tar_entry_type/,
    },
    {
      label: 'block device (typeFlag 4)',
      gz: makeRawTarGz([{ name: 'obsidian-prism-linux/blk', typeFlag: '4' }]),
      err: /refused_tar_entry_type/,
    },
    {
      label: 'FIFO (typeFlag 6)',
      gz: makeRawTarGz([{ name: 'obsidian-prism-linux/fifo', typeFlag: '6' }]),
      err: /refused_tar_entry_type/,
    },
    {
      label: 'GNU sparse (typeFlag S)',
      gz: makeRawTarGz([{ name: 'obsidian-prism-linux/sparse', typeFlag: 'S' }]),
      err: /refused_tar_entry_type/,
    },
    {
      label: 'GNU longlink (typeFlag K)',
      gz: makeRawTarGz([{ name: 'obsidian-prism-linux/longlink', typeFlag: 'K', data: Buffer.from('target\0') }]),
      err: /refused_tar_entry_type/,
    },
    {
      label: 'oversized GNU L metadata header (>65536)',
      gz: makeRawTarGz([{ name: '././@LongLink', typeFlag: 'L', data: Buffer.alloc(65537, 0x61) }]),
      err: /tar_metadata_limit_exceeded/,
    },
    {
      label: 'oversized PAX x metadata header (>65536)',
      gz: makeRawTarGz([{ name: 'PaxHeader/big', typeFlag: 'x', data: makePaxRecord('comment', 'a'.repeat(65537)) }]),
      err: /tar_metadata_limit_exceeded/,
    },
    {
      label: 'oversized PAX g metadata header (>65536)',
      gz: makeRawTarGz([{ name: 'PaxHeader/big-g', typeFlag: 'g', data: makePaxRecord('comment', 'a'.repeat(65537)) }]),
      err: /tar_metadata_limit_exceeded/,
    },
    {
      label: 'PAX x traversal path=../../evil',
      gz: makeRawTarGz([
        { name: 'PaxHeader/evil', typeFlag: 'x', data: makePaxRecord('path', '../../evil') },
        { name: 'obsidian-prism-linux/safe.txt', typeFlag: '0', data: Buffer.from('bad') },
      ]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'PAX x absolute path=/tmp/evil',
      gz: makeRawTarGz([
        { name: 'PaxHeader/evil', typeFlag: 'x', data: makePaxRecord('path', '/tmp/evil') },
        { name: 'obsidian-prism-linux/safe.txt', typeFlag: '0', data: Buffer.from('bad') },
      ]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'PAX x backslash path',
      gz: makeRawTarGz([
        { name: 'PaxHeader/evil', typeFlag: 'x', data: makePaxRecord('path', 'obsidian-prism-linux\\..\\evil.txt') },
        { name: 'obsidian-prism-linux/safe.txt', typeFlag: '0', data: Buffer.from('bad') },
      ]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'PAX x embedded NUL path',
      gz: makeRawTarGz([
        { name: 'PaxHeader/evil', typeFlag: 'x', data: makePaxRecord('path', 'obsidian-prism-linux/a\0b.txt') },
        { name: 'obsidian-prism-linux/safe.txt', typeFlag: '0', data: Buffer.from('bad') },
      ]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'PAX x empty path=',
      gz: makeRawTarGz([
        { name: 'PaxHeader/evil', typeFlag: 'x', data: makePaxRecord('path', '') },
        { name: 'obsidian-prism-linux/safe.txt', typeFlag: '0', data: Buffer.from('bad') },
      ]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'malformed PAX x header',
      gz: makeRawTarGz([{ name: 'PaxHeader/bad', typeFlag: 'x', data: Buffer.from('not-a-valid-pax-record') }]),
      err: /invalid_pax_header/,
    },
    {
      label: 'parent traversal ../',
      gz: makeRawTarGz([{ name: '../escape.txt', data: Buffer.from('bad') }]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'nested traversal a/../../escape.txt',
      gz: makeRawTarGz([{ name: 'a/../../escape.txt', data: Buffer.from('bad') }]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'backslash path in ustar header',
      gz: makeRawTarGz([{ name: 'obsidian-prism-linux\\evil.txt', data: Buffer.from('bad') }]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'absolute POSIX path',
      gz: makeRawTarGz([{ name: '/tmp/evil.txt', data: Buffer.from('bad') }]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'Windows drive path',
      gz: makeRawTarGz([{ name: 'C:/Windows/evil.txt', data: Buffer.from('bad') }]),
      err: /unsafe_tar_path/,
    },
    {
      label: 'duplicate file overwrite',
      gz: makeRawTarGz([
        { name: 'obsidian-prism-linux/dup.txt', data: Buffer.from('first') },
        { name: 'obsidian-prism-linux/dup.txt', data: Buffer.from('second') },
      ]),
      err: /EEXIST/,
    },
  ];

  for (const tc of cases) {
    const tmpDir = makeTempDir();
    try {
      assert.throws(() => extractLinuxTarGzSafe(tc.gz, tmpDir), tc.err, `Expected rejection for ${tc.label}`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  // Truncated / out-of-bounds entry size
  const tmpDir = makeTempDir();
  try {
    const hdr = makeRawTarEntry({ name: 'obsidian-prism-linux/trunc.txt', data: Buffer.alloc(1024, 65) }).subarray(0, 512);
    const truncGz = zlib.gzipSync(hdr);
    assert.throws(() => extractLinuxTarGzSafe(truncGz, tmpDir), /invalid_tar_entry_size/);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('extractLinuxTarGzSafe enforces maxFiles and maxExtractBytes limits', () => {
  const tmpDir = makeTempDir();
  try {
    const manyFilesGz = zlib.gzipSync(
      buildTarBuffer([
        { name: 'obsidian-prism-linux/a.txt', data: Buffer.from('a') },
        { name: 'obsidian-prism-linux/b.txt', data: Buffer.from('b') },
        { name: 'obsidian-prism-linux/c.txt', data: Buffer.from('c') },
      ])
    );
    assert.throws(
      () => extractLinuxTarGzSafe(manyFilesGz, tmpDir, { maxFiles: 2 }),
      /tar_extract_limit_exceeded/
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const tmpDir2 = makeTempDir();
  try {
    const bigPayloadGz = zlib.gzipSync(
      buildTarBuffer([
        { name: 'obsidian-prism-linux/big.bin', data: Buffer.alloc(8192, 0x41) },
      ])
    );
    assert.throws(
      () => extractLinuxTarGzSafe(bigPayloadGz, tmpDir2, { maxExtractBytes: 4096 }),
      /tar_extract_limit_exceeded/
    );
  } finally {
    fs.rmSync(tmpDir2, { recursive: true, force: true });
  }
});

test('stageAndSpawnLinuxUpgrade spawns detached install-plugin.cjs --install with ELECTRON_RUN_AS_NODE=1 and rejects missing or symlinked installer entry', () => {
  const validGz = zlib.gzipSync(
    buildTarBuffer([
      { name: 'obsidian-prism-linux/native-plugin/tools/install-plugin.cjs', data: Buffer.from('// installer\n', 'utf8') },
    ])
  );

  // 1) Happy path with custom env
  const tmpOk = makeTempDir();
  try {
    const spawned = [];
    let unrefCalled = false;
    let errorListenerAttached = false;
    const { installerJs } = stageAndSpawnLinuxUpgrade({
      buf: validGz,
      tmpDir: tmpOk,
      nodeExecPath: '/usr/bin/node',
      env: { PATH: '/usr/bin', CUSTOM_FLAG: '1' },
      spawnFn: (cmd, args, opts) => {
        spawned.push({ cmd, args, opts });
        return {
          on(ev, fn) {
            if (ev === 'error' && typeof fn === 'function') errorListenerAttached = true;
          },
          unref() {
            unrefCalled = true;
          },
        };
      },
    });
    const expectedInstaller = path.join(tmpOk, 'obsidian-prism-linux', 'native-plugin', 'tools', 'install-plugin.cjs');
    assert.equal(installerJs, expectedInstaller);
    assert.equal(spawned.length, 1);
    assert.equal(spawned[0].cmd, '/usr/bin/node');
    assert.deepEqual(spawned[0].args, [expectedInstaller, '--install']);
    assert.equal(spawned[0].opts.detached, true);
    assert.equal(spawned[0].opts.cwd, path.dirname(expectedInstaller));
    assert.equal(spawned[0].opts.stdio, 'ignore');
    assert.deepEqual(spawned[0].opts.env, {
      PATH: '/usr/bin',
      CUSTOM_FLAG: '1',
      ELECTRON_RUN_AS_NODE: '1',
    });
    assert.equal(errorListenerAttached, true);
    assert.equal(unrefCalled, true);
  } finally {
    fs.rmSync(tmpOk, { recursive: true, force: true });
  }

  // 2) Missing installer entry
  const tmpMissing = makeTempDir();
  try {
    const noInstallerGz = zlib.gzipSync(
      buildTarBuffer([{ name: 'obsidian-prism-linux/README-LINUX.txt', data: Buffer.from('hi') }])
    );
    assert.throws(
      () =>
        stageAndSpawnLinuxUpgrade({
          buf: noInstallerGz,
          tmpDir: tmpMissing,
          spawnFn: () => {
            throw new Error('must not spawn');
          },
        }),
      /linux_installer_entry_missing/
    );
  } finally {
    fs.rmSync(tmpMissing, { recursive: true, force: true });
  }

  // 3) Symlinked installer entry via lstatSyncFn
  const tmpSym = makeTempDir();
  try {
    assert.throws(
      () =>
        stageAndSpawnLinuxUpgrade({
          buf: validGz,
          tmpDir: tmpSym,
          lstatSyncFn: () => ({ isSymbolicLink: () => true, isFile: () => false }),
          spawnFn: () => {
            throw new Error('must not spawn');
          },
        }),
      /linux_installer_entry_missing/
    );
  } finally {
    fs.rmSync(tmpSym, { recursive: true, force: true });
  }
});

test('UpdateService on linux verifies SHA-256 before extracting, cleans up on mismatch or malicious archive, and spawns detached upgrade with ELECTRON_RUN_AS_NODE=1 on success', async () => {
  const validTarGz = zlib.gzipSync(
    buildTarBuffer([
      { name: 'obsidian-prism-linux/native-plugin/tools/install-plugin.cjs', data: Buffer.from('// ok\n', 'utf8') },
    ])
  );
  const validSha = crypto.createHash('sha256').update(validTarGz).digest('hex');

  const evilTarGz = makeRawTarGz([
    { name: 'obsidian-prism-linux/native-plugin/tools/install-plugin.cjs', typeFlag: '2', linkName: '/bin/sh' },
  ]);
  const evilSha = crypto.createHash('sha256').update(evilTarGz).digest('hex');

  const downloadUrl = 'https://github.com/RMvdesi/obsidian-prism/releases/download/v2.0.0/obsidian-prism-linux-portable.tar.gz';
  const shaUrl = 'https://github.com/RMvdesi/obsidian-prism/releases/download/v2.0.0/SHA256SUMS.txt';

  const makeRelease = (digest) => ({
    tag_name: 'v2.0.0',
    draft: false,
    prerelease: false,
    html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v2.0.0',
    assets: [
      {
        name: 'obsidian-prism-linux-portable.tar.gz',
        browser_download_url: downloadUrl,
        ...(digest ? { digest: `sha256:${digest}` } : {}),
      },
      {
        name: 'SHA256SUMS.txt',
        browser_download_url: shaUrl,
      },
    ],
  });

  // 1) Initial getStatus() on linux vs darwin + default autoUpdate remains 'off'
  const schema = require(path.join(ROOT, 'src', 'config', 'schema.cjs'));
  const exampleCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config.example.json'), 'utf8'));
  assert.equal(schema.CONFIG_SCHEMA.autoUpdate.default, 'off');
  assert.equal(exampleCfg.autoUpdate, 'off');

  const linuxIdle = new UpdateService({ platform: 'linux', currentVersion: '1.0.9' });
  const idleSt = linuxIdle.getStatus();
  assert.equal(idleSt.mode, 'installer');
  assert.equal(idleSt.hotReloadCapable, true);
  assert.equal(idleSt.manualRequired, false);

  const macIdle = new UpdateService({ platform: 'darwin', currentVersion: '1.0.9' });
  const macSt = macIdle.getStatus();
  assert.equal(macSt.mode, 'manual');
  assert.equal(macSt.hotReloadCapable, false);
  assert.equal(macSt.manualRequired, true);

  // 2) Happy path using SHA256SUMS.txt fallback (no inline digest)
  const tmpRootOk = makeTempDir('prism-linux-svc-ok-');
  try {
    const spawns = [];
    const svc = new UpdateService({
      platform: 'linux',
      currentVersion: '1.0.9',
      tmpRoot: tmpRootOk,
      fetchFn: async (url) => {
        if (url === LATEST_RELEASE_API) return { ok: true, status: 200, json: async () => makeRelease(null) };
        if (url === shaUrl) {
          const txt = `${validSha}  obsidian-prism-linux-portable.tar.gz\n`;
          return { ok: true, status: 200, headers: { 'content-length': String(txt.length) }, arrayBuffer: async () => Buffer.from(txt) };
        }
        if (url === downloadUrl) {
          return { ok: true, status: 200, headers: { 'content-length': String(validTarGz.length) }, arrayBuffer: async () => validTarGz };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      },
      spawnFn: (cmd, args, opts) => {
        spawns.push({ cmd, args, opts });
        return { on() {}, unref() {} };
      },
    });

    const applyRes = await svc.applyReleaseUpdate({ confirm: true });
    assert.equal(applyRes.ok, true);
    assert.equal(applyRes.applied, true);
    assert.equal(applyRes.scheduled, true);
    assert.equal(applyRes.mode, 'installer');
    assert.equal(applyRes.sha256, validSha);
    assert.equal(applyRes.sha256Verified, true);
    assert.equal(spawns.length, 1);
    assert.equal(spawns[0].opts.env?.ELECTRON_RUN_AS_NODE, '1');
    assert.equal(fs.existsSync(spawns[0].args[0]), true);
  } finally {
    fs.rmSync(tmpRootOk, { recursive: true, force: true });
  }

  // 3) SHA-256 mismatch aborts in memory before creating any extraction directory or spawning
  const tmpRootBadSha = makeTempDir('prism-linux-svc-sha-');
  try {
    let spawnCount = 0;
    const svc = new UpdateService({
      platform: 'linux',
      currentVersion: '1.0.9',
      tmpRoot: tmpRootBadSha,
      fetchFn: async (url) => {
        if (url === LATEST_RELEASE_API) return { ok: true, status: 200, json: async () => makeRelease('0'.repeat(64)) };
        if (url === downloadUrl) {
          return { ok: true, status: 200, headers: { 'content-length': String(validTarGz.length) }, arrayBuffer: async () => validTarGz };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      },
      spawnFn: () => {
        spawnCount += 1;
        return { on() {}, unref() {} };
      },
    });

    const res = await svc.applyReleaseUpdate({ confirm: true, auto: true });
    assert.equal(res.ok, false);
    assert.equal(res.applied, false);
    assert.equal(res.error, 'sha256_mismatch');
    assert.equal(spawnCount, 0);
    assert.deepEqual(fs.readdirSync(tmpRootBadSha), [], 'No temp directory may remain on sha256_mismatch');
  } finally {
    fs.rmSync(tmpRootBadSha, { recursive: true, force: true });
  }

  // 4) Malicious symlink tarball fails closed and cleans up its staged tmpDir
  const tmpRootEvil = makeTempDir('prism-linux-svc-evil-');
  try {
    let spawnCount = 0;
    const svc = new UpdateService({
      platform: 'linux',
      currentVersion: '1.0.9',
      tmpRoot: tmpRootEvil,
      fetchFn: async (url) => {
        if (url === LATEST_RELEASE_API) return { ok: true, status: 200, json: async () => makeRelease(evilSha) };
        if (url === downloadUrl) {
          return { ok: true, status: 200, headers: { 'content-length': String(evilTarGz.length) }, arrayBuffer: async () => evilTarGz };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      },
      spawnFn: () => {
        spawnCount += 1;
        return { on() {}, unref() {} };
      },
    });

    const res = await svc.applyReleaseUpdate({ confirm: true });
    assert.equal(res.ok, false);
    assert.equal(res.applied, false);
    assert.equal(res.error, 'refused_tar_symlink');
    assert.equal(spawnCount, 0);
    assert.deepEqual(fs.readdirSync(tmpRootEvil), [], 'Staged tmpDir must be cleaned up on extraction failure');
  } finally {
    fs.rmSync(tmpRootEvil, { recursive: true, force: true });
  }
});

test('Packaging includes src/daemon/linux-release-updater.mjs and real build-linux portable archive extracts cleanly with expected installer entry', () => {
  const nativeEntries = collectNativePluginEntries(null);
  assert.ok(
    nativeEntries.some((e) => e.name === 'native-plugin/src/daemon/linux-release-updater.mjs'),
    'collectNativePluginEntries must include native-plugin/src/daemon/linux-release-updater.mjs'
  );

  const linuxEntries = collectLinuxPortableEntries();
  assert.ok(
    linuxEntries.some((e) => e.name === 'obsidian-prism-linux/native-plugin/src/daemon/linux-release-updater.mjs'),
    'collectLinuxPortableEntries must include src/daemon/linux-release-updater.mjs'
  );
  assert.ok(
    linuxEntries.some((e) => e.name === 'obsidian-prism-linux/native-plugin/tools/install-plugin.cjs'),
    'collectLinuxPortableEntries must include obsidian-prism-linux/native-plugin/tools/install-plugin.cjs'
  );

  // End-to-end round-trip: real Linux portable tarball -> stageAndSpawnLinuxUpgrade (with & without custom targetDir)
  const realGz = zlib.gzipSync(buildTarBuffer(linuxEntries));
  const tmpDir = makeTempDir('prism-linux-real-tar-');
  try {
    const spawns = [];
    const { installerJs } = stageAndSpawnLinuxUpgrade({
      buf: realGz,
      tmpDir,
      targetDir: '/opt/custom-prism',
      spawnFn: (cmd, args, opts) => {
        spawns.push({ cmd, args, opts });
        return { on() {}, unref() {} };
      },
    });
    assert.equal(fs.existsSync(installerJs), true);
    assert.equal(spawns.length, 1);
    assert.deepEqual(spawns[0].args, [installerJs, '--install', '--target', path.resolve('/opt/custom-prism')]);
    assert.equal(spawns[0].opts.env?.ELECTRON_RUN_AS_NODE, '1');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  // Coordinator fallback mode reflects platform silent-install capability
  const combined = buildCombinedUpdateStatus(
    {
      getCdp: () => ({ PLUGIN_VERSION: '1.0.9', readConfig: () => ({ autoUpdate: 'off', updateChannel: 'stable' }) }),
      updateService: { currentVersion: '1.0.9', applying: false, getStatus: () => ({}) },
    },
    { relState: {}, gitState: { isGitRepo: false, hasRemote: false } }
  );
  const expectedMode = process.platform === 'win32' || process.platform === 'linux' ? 'installer' : 'manual';
  assert.equal(combined.mode, expectedMode);
});
