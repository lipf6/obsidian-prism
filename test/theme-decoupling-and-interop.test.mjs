import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { isTrustedDlcUrl } from '../src/dlc/dlc-zip.mjs';
import { buildDlcIntegritySignPayload } from '../src/config/dlc-trust-roots.cjs';
import { verifyInstalledPackDir } from '../src/dlc/dlc-integrity.mjs';
import { resolveCoverAssetPayload, resolveCoverAssetPayloadAsync } from '../src/daemon/theme-asset-rpc.mjs';
import { executePrismDockAction } from '../src/daemon/prism-dock-rpc.mjs';
import { checkAndAutoUpdateThemes, getPendingThemeUpdates } from '../src/daemon/theme-auto-updater.mjs';
import { startPrismMasterSignal, readActivePrismMasterSignal, readSharedBorealisConfig } from '../src/daemon/theme-interop.mjs';
import { getDlcState } from '../src/dlc/dlc-manager.mjs';
import { mergeCatalogState } from '../src/dlc/dlc-state.mjs';

const require = createRequire(import.meta.url);
const { buildThemePackChannel } = require('../src/channels/builders-ch30.cjs');
const { OFFICIAL_THEME_PACK_META, compareSemverCore, readVerifiedThemePackFiles, discoverStandaloneThemePacks } = require('../src/channels/theme-pack-reader.cjs');
const { buildThemeSlotBundleExpression } = require('../src/channels/prism-dock-gallery-bundle.cjs');
const { DEFAULT_CONFIG } = require('../src/config/schema.cjs');

function makeEd25519Pair() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubB64 = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');
  return { privateKey, pubB64 };
}

function writeSignedThemeDir(targetDir, { id = 'theme-aurora', themeId = 'aurora', version = '1.1.0', files, entry, covers, privateKey }) {
  fs.mkdirSync(targetDir, { recursive: true });
  const hashes = {};
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(targetDir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, 'utf8');
    fs.writeFileSync(abs, buf);
    hashes[rel] = crypto.createHash('sha256').update(buf).digest('hex');
  }
  const manifest = {
    id,
    kind: 'theme',
    parentModule: 'appearance',
    themeId,
    name: 'Aurora Test',
    version,
    compat: { minPrismVersion: '1.1.0-beta.5' },
    license: 'GPL-3.0-only',
    capabilities: { palette: false, lightPreset: false, darkAura: false, accentTone: false, cornerStyle: false, logoInk: true, supportsWallpaper: false, supportsMascot: false },
    ...(entry ? { entry } : {}),
    ...(covers ? { covers } : {}),
    integrity: { algorithm: 'sha256', files: hashes },
  };
  const payload = buildDlcIntegritySignPayload(manifest);
  manifest.integrity.sigAlg = 'ed25519';
  manifest.integrity.signature = crypto.sign(null, Buffer.from(payload, 'utf8'), privateKey).toString('base64');
  fs.writeFileSync(path.join(targetDir, 'dlc.manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return manifest;
}

test('HOST_PREFIX_ALLOWLIST accepts prism-borealis-console & borealis repos and rejects lookalikes', () => {
  assert.equal(isTrustedDlcUrl('https://github.com/RMvdesi/prism-borealis-console/releases/download/v1.1.0/theme-borealis-v1.1.0.zip'), true);
  assert.equal(isTrustedDlcUrl('https://raw.githubusercontent.com/RMvdesi/prism-borealis-console/main/dlc/manifest.json'), true);
  assert.equal(isTrustedDlcUrl('https://rmvdesi.github.io/prism-borealis-console/dlc/manifest.json'), true);
  assert.equal(isTrustedDlcUrl('https://github.com/RMvdesi/borealis/releases/download/v1.1.0/borealis.zip'), true);
  assert.equal(isTrustedDlcUrl('https://rmvdesi.github.io/borealis/dlc/manifest.json'), true);
  assert.equal(isTrustedDlcUrl('https://github.com/RMvdesi/borealis-evil/releases/download/v1/x.zip'), false);
  assert.equal(isTrustedDlcUrl('https://github.com/evil/prism-borealis-console/releases/download/v1/x.zip'), false);
});

test('Ch30 dynamically assembles signed official themes via self-describing manifest.entry and stamps data-ag-prism-master', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-ch30-dyn-'));
  try {
    const dlcDir = path.join(tmp, 'dlc');
    const { privateKey, pubB64 } = makeEd25519Pair();
    writeSignedThemeDir(path.join(dlcDir, 'theme-aurora'), {
      id: 'theme-aurora',
      themeId: 'aurora',
      files: {
        'base.css': ':root{--aurora-base:1;}',
        'home.css': '.home{color:#fff;}',
        'runtime.js': 'window.__agPrismThemePack={init(){},sync(){},syncConfig(){},destroy(){},getStatus(){return{status:"active"};}};',
        'aurora-slot.js': 'window.__agPrismThemeDockSlots={aurora:{mount(){}}};',
      },
      entry: {
        styles: { core: ['base.css'], home: ['home.css'], workspace: [] },
        engines: [],
        scripts: ['runtime.js'],
        dockSlot: 'aurora-slot.js',
      },
      privateKey,
    });
    const expr = buildThemePackChannel({ ...DEFAULT_CONFIG, themeId: 'aurora' }, { dlcDir, trustedEd25519Pubkeys: [pubB64] });
    assert.ok(expr.includes('data-ag-prism-master'), 'must stamp data-ag-prism-master="1"');
    assert.ok(expr.includes('__agPrismThemePack'), 'must mount dynamic signed runtime.js');
    assert.ok(expr.includes('__agPrismThemeDockSlots'), 'must include declared dockSlot');
    const slotExpr = buildThemeSlotBundleExpression('aurora', { dlcDir, trustedEd25519Pubkeys: [pubB64] });
    assert.ok(slotExpr.includes('aurora-slot.js') || slotExpr.includes('__agPrismThemeDockSlots'), 'slot builder must read manifest.entry.dockSlot');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Standalone Borealis discovery marks source=standalone & removable=false with Ed25519 verification', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-standalone-'));
  try {
    const standaloneDir = path.join(tmp, 'plugins', 'prism-borealis-console');
    const { privateKey, pubB64 } = makeEd25519Pair();
    writeSignedThemeDir(standaloneDir, {
      id: 'theme-borealis',
      themeId: 'borealis',
      version: '1.1.0',
      files: {
        'borealis-client.js': 'window.__agPrismThemePack={};',
        'borealis-styles-tokens.css': ':root{--br-ok:1;}',
      },
      privateKey,
    });
    const verified = readVerifiedThemePackFiles('borealis', {
      dlcDir: path.join(tmp, 'empty-dlc'),
      standaloneDirs: [standaloneDir],
      trustedEd25519Pubkeys: [pubB64],
    });
    assert.equal(verified?.source, 'standalone');
    assert.equal(verified?.removable, false);

    const list = discoverStandaloneThemePacks({ standaloneDirs: [standaloneDir], trustedEd25519Pubkeys: [pubB64] });
    assert.equal(list.length, 1);
    assert.equal(list[0].packId, 'theme-borealis');

    const emptyRepo = path.join(tmp, 'no-repo');
    fs.mkdirSync(emptyRepo, { recursive: true });
    const bad = readVerifiedThemePackFiles('borealis', {
      dlcDir: path.join(tmp, 'empty-dlc'),
      standaloneDirs: [standaloneDir],
      repoRoot: emptyRepo,
      gitRepoDir: emptyRepo,
      trustedEd25519Pubkeys: [],
    });
    assert.equal(bad, null, 'unsigned/wrong-key standalone pack must fail closed');

    const dlcState = await getDlcState({
      dlcDir: path.join(tmp, 'empty-dlc'),
      standaloneDirs: [standaloneDir],
      trustedEd25519Pubkeys: [pubB64],
      showDownloadableContent: false,
    });
    const bPack = dlcState.packs.find((p) => p.id === 'theme-borealis');
    assert.equal(bPack?.source, 'standalone');
    assert.equal(bPack?.removable, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('theme-auto-updater silently updates dlc packs when themeAutoUpdate=true, notifies only when false, and skips standalone', async () => {
  const baseDir = `tmp-upd-${Date.now()}`;
  const installed = [];
  const makeDlcSvc = (packs) => ({
    async getDlcState() { return { ok: true, remoteFetched: true, packs }; },
    async installRemotePack(id, opts) { installed.push({ id, ver: opts.packMeta?.version }); return { ok: true }; },
  });

  // 1) themeAutoUpdate=false -> records pending, 0 installs
  const rOff = await checkAndAutoUpdateThemes({
    dlcService: makeDlcSvc([
      { id: 'theme-borealis', kind: 'theme', installed: true, source: 'dlc', installedVersion: '1.1.0', version: '1.2.0', url: 'https://rmvdesi.github.io/prism-borealis-console/v1.2.0.zip', sha256: 'a'.repeat(64) },
    ]),
    readConfig: () => ({ themeAutoUpdate: false }),
    baseDir,
  });
  assert.equal(rOff.updated.length, 0);
  assert.equal(rOff.available.length, 1);
  assert.equal(getPendingThemeUpdates(baseDir)['theme-borealis']?.latestVersion, '1.2.0');

  // 2) themeAutoUpdate=true -> updates dlc, skips standalone
  const rOn = await checkAndAutoUpdateThemes({
    dlcService: makeDlcSvc([
      { id: 'theme-borealis', kind: 'theme', installed: true, source: 'dlc', installedVersion: '1.1.0', version: '1.2.0', url: 'https://rmvdesi.github.io/prism-borealis-console/v1.2.0.zip', sha256: 'a'.repeat(64) },
      { id: 'theme-standalone', kind: 'theme', installed: true, source: 'standalone', installedVersion: '1.1.0', version: '1.3.0', url: 'https://rmvdesi.github.io/prism-borealis-console/v1.3.0.zip', sha256: 'b'.repeat(64) },
    ]),
    readConfig: () => ({ themeAutoUpdate: true }),
    baseDir,
  });
  assert.equal(rOn.updated.length, 1);
  assert.equal(installed.length, 1);
  assert.equal(installed[0].id, 'theme-borealis');
  assert.equal(getPendingThemeUpdates(baseDir)['theme-borealis'], undefined);
});

test('theme auto-update rechecks the global toggle after catalog loading', async () => {
  let themeAutoUpdate = true;
  let installCalls = 0;
  const baseDir = 'catalog-toggle-test';
  const pack = { id: 'theme-borealis', kind: 'theme', installed: true, source: 'dlc', installedVersion: '1.1.0', version: '1.2.0', url: 'https://rmvdesi.github.io/prism-borealis-console/v1.2.0.zip', sha256: 'a'.repeat(64) };
  const result = await checkAndAutoUpdateThemes({
    baseDir,
    readConfig: () => ({ themeAutoUpdate }),
    dlcService: {
      async getDlcState() {
        await Promise.resolve();
        themeAutoUpdate = false;
        return { ok: true, remoteFetched: true, packs: [pack] };
      },
      async installRemotePack() { installCalls += 1; },
    },
  });
  assert.equal(result.autoEnabled, false);
  assert.equal(installCalls, 0);
  assert.deepEqual(result.updated, []);
  assert.deepEqual(result.available, [{ id: pack.id, from: '1.1.0', to: '1.2.0' }]);
});

test('resolveCoverAssetPayload serves built-in & verified pack WebP covers safely and rejects invalid inputs', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-cover-'));
  try {
    const coverDir = path.join(tmp, 'assets', 'covers');
    fs.mkdirSync(coverDir, { recursive: true });
    const fakeWebp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 ', 'binary');
    fs.writeFileSync(path.join(coverDir, 'classic-dark.webp'), fakeWebp);

    const ok = resolveCoverAssetPayload({ themeId: 'classic', polarity: 'dark', rootDir: tmp });
    assert.equal(ok.ok, true);
    assert.equal(ok.mimeType, 'image/webp');
    assert.deepEqual(Buffer.from(ok.base64, 'base64'), fakeWebp);

    const badPol = resolveCoverAssetPayload({ themeId: 'classic', polarity: 'sepia', rootDir: tmp });
    assert.equal(badPol.ok, false);
    const badId = resolveCoverAssetPayload({ themeId: '../etc', polarity: 'dark', rootDir: tmp });
    assert.equal(badId.ok, false);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('Prism master lease expires and an old instance cannot replace the new instance or its preset', () => {
  const geminiConfigDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-interop-'));
  const opts = { geminiConfigDir };
  const previous = startPrismMasterSignal(() => 'borealis', opts);
  let current;
  try {
    const first = readActivePrismMasterSignal(opts);
    assert.equal(first?.themeId, 'borealis');
    assert.equal(readActivePrismMasterSignal({ ...opts, now: Date.parse(first.expiresAt) }), null);
    current = startPrismMasterSignal(() => 'classic', opts);
    const second = readActivePrismMasterSignal(opts);
    assert.ok(second?.instanceId);
    assert.notEqual(first.instanceId, second.instanceId);
    previous.refresh('borealis', true);
    previous.stop();
    assert.equal(readActivePrismMasterSignal(opts)?.instanceId, second.instanceId);
    assert.equal(previous.writePreset('porcelain').skipped, true);

    const sharedFile = path.join(geminiConfigDir, 'borealis-config.json');
    fs.writeFileSync(sharedFile, '{"homePreset":"lilac_mint","extra":{"localOnly":true}}');
    current.refresh('borealis');
    assert.equal(readActivePrismMasterSignal(opts)?.themeId, 'borealis');
    assert.equal(readSharedBorealisConfig(opts)?.homePreset, 'lilac_mint');
    assert.equal(current.writePreset('invalid').ok, false);
    assert.equal(current.writePreset('deep_night').ok, true);
    assert.equal(readSharedBorealisConfig(opts)?.homePreset, 'deep_night');
    assert.equal(readSharedBorealisConfig(opts)?.source, 'obsidian-prism');
    assert.equal(JSON.parse(fs.readFileSync(sharedFile, 'utf8')).extra.localOnly, true);

    const broken = '{"partial":';
    fs.writeFileSync(sharedFile, broken);
    assert.equal(current.writePreset('porcelain').ok, false);
    assert.equal(fs.readFileSync(sharedFile, 'utf8'), broken);
    current.stop();
    assert.equal(readActivePrismMasterSignal(opts), null);
    assert.equal(fs.existsSync(path.join(geminiConfigDir, '.obsidian-prism-master.json')), false);
  } finally {
    previous?.stop();
    current?.stop();
    fs.rmSync(geminiConfigDir, { recursive: true, force: true });
  }
});

test('theme-pack-reader enforces 128-file, 32-MiB, and forbidden-dir hard caps before readFileSync', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-caps-'));
  const origReadFileSync = fs.readFileSync;
  try {
    const emptyRepo = path.join(tmp, 'no-repo');
    fs.mkdirSync(emptyRepo, { recursive: true });

    // 1) > 128 files rejected before readFileSync on payload files
    const manyDir = path.join(tmp, 'many');
    fs.mkdirSync(manyDir, { recursive: true });
    for (let i = 0; i < 130; i += 1) fs.writeFileSync(path.join(manyDir, `f${i}.css`), 'a{}');
    let readCalls = 0;
    const startMany = performance.now();
    fs.readFileSync = (...args) => {
      if (String(args[0] || '').startsWith(manyDir) && !String(args[0]).endsWith('.json')) readCalls += 1;
      return origReadFileSync(...args);
    };
    const resMany = readVerifiedThemePackFiles('borealis', { dlcDir: path.join(tmp, 'e1'), standaloneDirs: [manyDir], repoRoot: emptyRepo, gitRepoDir: emptyRepo });
    fs.readFileSync = origReadFileSync;
    assert.equal(resMany, null);
    assert.equal(readCalls, 0);
    assert.ok(performance.now() - startMany < 500);

    // 2) > 32 MiB total rejected before readFileSync (3 x 12 MiB sparse/zero files)
    const bigDir = path.join(tmp, 'big');
    fs.mkdirSync(bigDir, { recursive: true });
    for (let i = 0; i < 3; i += 1) {
      const fd = fs.openSync(path.join(bigDir, `blob${i}.webp`), 'w');
      fs.ftruncateSync(fd, 12 * 1024 * 1024);
      fs.closeSync(fd);
    }
    const { privateKey, pubB64 } = makeEd25519Pair();
    const bigManifest = {
      id: 'theme-borealis', kind: 'theme', themeId: 'borealis', version: '1.1.0',
      integrity: { algorithm: 'sha256', files: { 'blob0.webp': '0'.repeat(64), 'blob1.webp': '0'.repeat(64), 'blob2.webp': '0'.repeat(64) } },
    };
    bigManifest.integrity.sigAlg = 'ed25519';
    bigManifest.integrity.signature = crypto.sign(null, Buffer.from(buildDlcIntegritySignPayload(bigManifest), 'utf8'), privateKey).toString('base64');
    fs.writeFileSync(path.join(bigDir, 'dlc.manifest.json'), JSON.stringify(bigManifest));
    readCalls = 0;
    const startBig = performance.now();
    fs.readFileSync = (...args) => {
      if (String(args[0] || '').includes('blob')) readCalls += 1;
      return origReadFileSync(...args);
    };
    const resBig = readVerifiedThemePackFiles('borealis', { dlcDir: path.join(tmp, 'e2'), standaloneDirs: [bigDir], repoRoot: emptyRepo, gitRepoDir: emptyRepo, trustedEd25519Pubkeys: [pubB64] });
    fs.readFileSync = origReadFileSync;
    assert.equal(resBig, null);
    assert.equal(readCalls, 0);
    assert.ok(performance.now() - startBig < 200);

    // 3) Forbidden .git / node_modules dirs rejected immediately
    const gitDir = path.join(tmp, 'badgit');
    fs.mkdirSync(path.join(gitDir, 'node_modules'), { recursive: true });
    fs.writeFileSync(path.join(gitDir, 'a.css'), 'a{}');
    const resGit = readVerifiedThemePackFiles('borealis', { dlcDir: path.join(tmp, 'e3'), standaloneDirs: [gitDir], repoRoot: emptyRepo, gitRepoDir: emptyRepo });
    assert.equal(resGit, null);

    // 4) verifyInstalledPackDir enforces same-root-cause caps before readFileSync
    const dlcBad = path.join(tmp, 'dlc-bad');
    fs.mkdirSync(path.join(dlcBad, '.git'), { recursive: true });
    const dlcManifest = {
      id: 'theme-borealis', kind: 'theme', themeId: 'borealis', version: '1.1.0', license: 'GPL-3.0-only', compat: { minPrismVersion: '1.0.0' },
      integrity: { algorithm: 'sha256', files: { 'a.css': '0'.repeat(64) } },
    };
    fs.writeFileSync(path.join(dlcBad, 'dlc.manifest.json'), JSON.stringify(dlcManifest));
    fs.writeFileSync(path.join(dlcBad, 'a.css'), 'a{}');
    const vGit = verifyInstalledPackDir('theme-borealis', dlcBad, { trustedEd25519Pubkeys: [pubB64] });
    assert.equal(vGit.ok, false);
    assert.equal(vGit.code, 'dlc_forbidden_dir');
    fs.rmSync(path.join(dlcBad, '.git'), { recursive: true, force: true });
    let dlcReads = 0;
    fs.readFileSync = (...args) => {
      if (String(args[0] || '').startsWith(dlcBad) && !String(args[0]).endsWith('.json')) dlcReads += 1;
      return origReadFileSync(...args);
    };
    fs.writeFileSync(path.join(dlcBad, 'extra.css'), 'b{}');
    const vExtra = verifyInstalledPackDir('theme-borealis', dlcBad, { trustedEd25519Pubkeys: [pubB64] });
    fs.readFileSync = origReadFileSync;
    assert.equal(vExtra.ok, false);
    assert.equal(vExtra.code, 'dlc_undeclared_file');
    assert.equal(dlcReads, 0);
    fs.unlinkSync(path.join(dlcBad, 'extra.css'));
    const bigFd = fs.openSync(path.join(dlcBad, 'a.css'), 'w');
    fs.ftruncateSync(bigFd, 65 * 1024 * 1024);
    fs.closeSync(bigFd);
    dlcReads = 0;
    fs.readFileSync = (...args) => {
      if (String(args[0] || '').startsWith(dlcBad) && !String(args[0]).endsWith('.json')) dlcReads += 1;
      return origReadFileSync(...args);
    };
    const vBig = verifyInstalledPackDir('theme-borealis', dlcBad, { trustedEd25519Pubkeys: [pubB64] });
    fs.readFileSync = origReadFileSync;
    assert.equal(vBig.ok, false);
    assert.equal(vBig.code, 'dlc_total_too_large');
    assert.equal(dlcReads, 0);
  } finally {
    fs.readFileSync = origReadFileSync;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('theme SemVer 2.0 prerelease ordering governs dlc-state updateAvailable, theme-auto-updater upgrades, and Borealis release URLs', async () => {
  const ordered = ['0.1.0-alpha', '0.1.0-alpha.1', '0.1.0-beta.1', '0.1.0-beta.2', '0.1.0-beta.10', '0.1.0-rc.1', '0.1.0', '0.2.0'];
  for (let i = 0; i < ordered.length; i += 1) {
    assert.equal(compareSemverCore(ordered[i], ordered[i]), 0, `equal: ${ordered[i]}`);
    for (let j = i + 1; j < ordered.length; j += 1) {
      assert.equal(compareSemverCore(ordered[i], ordered[j]), -1, `${ordered[i]} < ${ordered[j]}`);
      assert.equal(compareSemverCore(ordered[j], ordered[i]), 1, `${ordered[j]} > ${ordered[i]}`);
    }
  }
  assert.equal(compareSemverCore('0.1.0-1', '0.1.0-alpha'), -1);
  assert.equal(compareSemverCore('0.1.0-beta.99999999999999999999', '0.1.0-beta.100000000000000000000'), -1);
  assert.equal(compareSemverCore('0.1.0+build.1', '0.1.0+build.2'), 0);
  assert.equal(compareSemverCore('v0.1.0-beta.1', '0.1.0-beta.1'), 0);
  for (const bad of ['0.1.0-', '0.1.0-beta..1', '0.1.0+', 'invalid', '']) {
    assert.equal(compareSemverCore(bad, '0.1.0'), 0, `invalid: ${bad}`);
  }
  assert.equal(compareSemverCore(null, '0.1.0'), 0);

  const releaseUrl = 'https://github.com/RMvdesi/prism-borealis-console/releases/download/v0.1.0-beta.1/theme-borealis-v0.1.0-beta.1.zip';
  assert.equal(isTrustedDlcUrl(releaseUrl), true);
  assert.equal(isTrustedDlcUrl('https://release-assets.githubusercontent.com/github-production-release-asset/1/2', { allowRedirectCdn: true }), true);

  const inst = [{ id: 'theme-borealis', kind: 'theme', source: 'dlc', version: '0.1.0-beta.1' }];
  const beta2State = mergeCatalogState([{ id: 'theme-borealis', kind: 'theme', version: '0.1.0-beta.2', url: releaseUrl, sha256: 'a'.repeat(64) }], inst, []);
  assert.equal(beta2State[0].updateAvailable, true);
  assert.equal(beta2State[0].latestVersion, '0.1.0-beta.2');
  const gaState = mergeCatalogState([{ id: 'theme-borealis', kind: 'theme', version: '0.1.0', url: releaseUrl, sha256: 'a'.repeat(64) }], inst, []);
  assert.equal(gaState[0].updateAvailable, true);
  assert.equal(gaState[0].latestVersion, '0.1.0');
  const sameState = mergeCatalogState([{ id: 'theme-borealis', kind: 'theme', version: '0.1.0-beta.1', url: releaseUrl, sha256: 'a'.repeat(64) }], inst, []);
  assert.equal(sameState[0].updateAvailable, undefined);

  const upgraded = [];
  const makeSvc = (packs) => ({
    async getDlcState() { return { ok: true, remoteFetched: true, packs }; },
    async installRemotePack(id, opts) { upgraded.push({ id, to: opts.packMeta?.version }); return { ok: true }; },
  });
  const baseDir = `tmp-semver-${Date.now()}`;
  const rBeta2 = await checkAndAutoUpdateThemes({
    baseDir,
    readConfig: () => ({ themeAutoUpdate: true }),
    dlcService: makeSvc([{ id: 'theme-borealis', kind: 'theme', installed: true, source: 'dlc', installedVersion: '0.1.0-beta.1', version: '0.1.0-beta.2', url: releaseUrl, sha256: 'a'.repeat(64) }]),
  });
  assert.deepEqual(rBeta2.updated, [{ id: 'theme-borealis', from: '0.1.0-beta.1', to: '0.1.0-beta.2' }]);
  const rGa = await checkAndAutoUpdateThemes({
    baseDir,
    readConfig: () => ({ themeAutoUpdate: true }),
    dlcService: makeSvc([{ id: 'theme-borealis', kind: 'theme', installed: true, source: 'dlc', installedVersion: '0.1.0-beta.2', version: '0.1.0', url: releaseUrl, sha256: 'a'.repeat(64) }]),
  });
  assert.deepEqual(rGa.updated, [{ id: 'theme-borealis', from: '0.1.0-beta.2', to: '0.1.0' }]);
  const rNoDowngrade = await checkAndAutoUpdateThemes({
    baseDir,
    readConfig: () => ({ themeAutoUpdate: true }),
    dlcService: makeSvc([{ id: 'theme-borealis', kind: 'theme', installed: true, source: 'dlc', installedVersion: '0.1.0', version: '0.1.0-rc.1', url: releaseUrl, sha256: 'a'.repeat(64) }]),
  });
  assert.deepEqual(rNoDowngrade.updated, []);
  assert.equal(upgraded.length, 2);
});

test('resolveCoverAssetPayloadAsync fetches remote WebP covers with atomic cover-cache, dedupe, and strict validation', async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-remote-cover-'));
  try {
    const emptyRoot = path.join(tmp, 'root');
    const baseDir = path.join(tmp, 'sidecar');
    const dlcDir = path.join(baseDir, 'dlc');
    fs.mkdirSync(emptyRoot, { recursive: true });
    fs.mkdirSync(dlcDir, { recursive: true });

    const borealisMeta = OFFICIAL_THEME_PACK_META['theme-borealis'];
    const darkUrl = borealisMeta.coverUrls.dark;
    const lightUrl = borealisMeta.coverUrls.light;
    assert.equal(darkUrl, 'https://raw.githubusercontent.com/RMvdesi/prism-borealis-console/main/prism-dlc/covers/borealis-dark.webp');
    assert.equal(lightUrl, 'https://raw.githubusercontent.com/RMvdesi/prism-borealis-console/main/prism-dlc/covers/borealis-light.webp');
    assert.equal(isTrustedDlcUrl(darkUrl), true);
    assert.equal(isTrustedDlcUrl(lightUrl), true);

    // Uninstalled Borealis returns built-in true WebP posters immediately with 0 network calls
    for (const pol of ['dark', 'light']) {
      const diskBytes = fs.readFileSync(path.resolve('assets', 'covers', `borealis-${pol}.webp`));
      const syncCover = resolveCoverAssetPayload({ themeId: 'borealis', polarity: pol, dlcOpts: { baseDir, dlcDir } });
      assert.equal(syncCover.ok, true);
      assert.equal(syncCover.source, 'builtin');
      assert.equal(syncCover.mimeType, 'image/webp');
      assert.deepEqual(Buffer.from(syncCover.base64, 'base64'), diskBytes);

      const rpcCover = await executePrismDockAction(
        'cover-asset',
        { themeId: 'borealis', polarity: pol },
        { baseDir: path.resolve('.'), sidecarDataDir: baseDir, dlcOpts: { baseDir, dlcDir, fetchFn: () => assert.fail('builtin cover must not hit network') } },
      );
      assert.equal(rpcCover.ok, true);
      assert.equal(rpcCover.source, 'builtin');
      assert.equal(rpcCover.mimeType, 'image/webp');
      assert.deepEqual(Buffer.from(rpcCover.base64, 'base64'), diskBytes);
    }

    const fakeWebp = Buffer.from('RIFF\x24\x00\x00\x00WEBPVP8 0123456789abcdef', 'binary');
    let fetchCount = 0;
    const okFetch = async (url) => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 15));
      assert.equal(url, darkUrl);
      return new Response(fakeWebp, { status: 200, headers: { 'content-type': 'image/webp' } });
    };

    // Concurrent calls for uninstalled theme share 1 fetch and populate cover-cache atomically
    const [r1, r2] = await Promise.all([
      resolveCoverAssetPayloadAsync({
        themeId: 'aurora',
        polarity: 'dark',
        rootDir: emptyRoot,
        gitRepoDir: emptyRoot,
        dlcOpts: { baseDir, dlcDir, coverUrls: { dark: darkUrl, light: lightUrl }, fetchFn: okFetch, skipDnsLookup: true },
      }),
      resolveCoverAssetPayloadAsync({
        themeId: 'aurora',
        polarity: 'dark',
        rootDir: emptyRoot,
        gitRepoDir: emptyRoot,
        dlcOpts: { baseDir, dlcDir, coverUrls: { dark: darkUrl, light: lightUrl }, fetchFn: okFetch, skipDnsLookup: true },
      }),
    ]);
    assert.equal(fetchCount, 1);
    assert.equal(r1.ok, true);
    assert.equal(r1.source, 'remote');
    assert.equal(r1.mimeType, 'image/webp');
    assert.deepEqual(Buffer.from(r1.base64, 'base64'), fakeWebp);
    assert.equal(r2.ok, true);
    assert.equal(r2.source, 'remote');
    const cachedPath = path.join(baseDir, 'cover-cache', 'aurora-dark.webp');
    assert.deepEqual(fs.readFileSync(cachedPath), fakeWebp);

    // Offline follow-up serves directly from cover-cache via executePrismDockAction('cover-asset')
    const cachedRes = await executePrismDockAction(
      'cover-asset',
      { themeId: 'aurora', polarity: 'dark' },
      { baseDir: emptyRoot, sidecarDataDir: baseDir, dlcOpts: { baseDir, dlcDir, fetchFn: () => { throw new Error('offline'); }, skipDnsLookup: true } },
    );
    assert.equal(cachedRes.ok, true);
    assert.equal(cachedRes.source, 'cache');
    assert.deepEqual(Buffer.from(cachedRes.base64, 'base64'), fakeWebp);

    // Poisoned/corrupt cache file is ignored and safely replaced by valid remote WebP
    fs.writeFileSync(cachedPath, Buffer.from('not-a-webp'));
    const repaired = await resolveCoverAssetPayloadAsync({
      themeId: 'aurora',
      polarity: 'dark',
      rootDir: emptyRoot,
      gitRepoDir: emptyRoot,
      dlcOpts: { baseDir, dlcDir, coverUrls: { dark: darkUrl }, fetchFn: okFetch, skipDnsLookup: true },
    });
    assert.equal(repaired.ok, true);
    assert.equal(repaired.source, 'remote');
    assert.deepEqual(fs.readFileSync(cachedPath), fakeWebp);

    // Reject untrusted URL, non-WebP payload, HTTP 404, and >2 MiB payload without writing cache
    const cacheDir = path.join(baseDir, 'cover-cache');
    const badCases = [
      { id: 'bad-url', url: 'https://evil.example.com/borealis-dark.webp', fetchFn: async () => new Response(fakeWebp, { status: 200 }), expectErr: 'cover_unavailable' },
      { id: 'bad-magic', url: darkUrl, fetchFn: async () => new Response(Buffer.from('<html>nope</html>'), { status: 200 }), expectErr: 'cover_invalid_format' },
      { id: 'bad-404', url: darkUrl, fetchFn: async () => new Response('missing', { status: 404 }), expectErr: 'cover_unavailable' },
      { id: 'bad-big', url: darkUrl, fetchFn: async () => new Response(Buffer.concat([fakeWebp, Buffer.alloc(2 * 1024 * 1024)]), { status: 200 }), expectErr: 'cover_unavailable' },
    ];
    for (const c of badCases) {
      const bad = await resolveCoverAssetPayloadAsync({
        themeId: c.id,
        polarity: 'light',
        rootDir: emptyRoot,
        gitRepoDir: emptyRoot,
        dlcOpts: { baseDir, dlcDir, coverUrls: { light: c.url }, fetchFn: c.fetchFn, skipDnsLookup: true },
      });
      assert.equal(bad.ok, false, c.id);
      assert.equal(bad.error, c.expectErr, c.id);
      assert.equal(fs.existsSync(path.join(cacheDir, `${c.id}-light.webp`)), false, `${c.id} must not write cache`);
    }
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
