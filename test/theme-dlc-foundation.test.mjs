import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

import { buildThemePackZip } from '../scripts/build-dlc-pack.mjs';
import { buildZip, shouldMinifyChannelFile } from '../scripts/build-common.mjs';
import {
  BUILTIN_DLC_CATALOG,
  getDlcState,
  getThemeManifest,
  importOfflineZip,
  readVerifiedThemePackFiles,
  resolvePackIdFromThemeId,
  resolveThemeIdFromPackId,
  uninstallDlcPackage,
  verifyDlcPackage,
} from '../src/dlc/dlc-manager.mjs';
import { DLC_PARADIGM_REGISTRY, prepareDlcZipInstall, scanCss, scanJs } from '../src/dlc/dlc-paradigm.mjs';
import { validateDlcPackManifest, sha256Hex } from '../src/dlc/dlc-integrity.mjs';
import { parseSafeZipBuffer, validateZipEntryPath } from '../src/dlc/dlc-zip.mjs';
import { executePrismDockAction } from '../src/daemon/prism-dock-rpc.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const im = require(path.join(ROOT, 'src', 'platform', 'install-manifest.cjs'));
const { buildThemeGalleryBundleExpression, buildThemeSlotBundleExpression } = require(path.join(ROOT, 'src', 'channels', 'builders-prism-dock.cjs'));

function writeFileTree(baseDir, entries) {
  for (const [rel, data] of Object.entries(entries)) {
    const abs = path.join(baseDir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8'));
  }
}

test('Theme DLC scanner fixes: CSS selector escapes pass while declaration escapes block; JS xhtml namespace passes', () => {
  const safeCss = Buffer.from('#antigravity\\.agentSidePanelInputBox .group\\/headerbtn:hover{color:#fff;}', 'utf8');
  assert.equal(scanCss(safeCss, 'entry.css'), null);

  const unsafePropCss = Buffer.from('.a{background:\\75rl(https://evil.test/x.png);}', 'utf8');
  assert.equal(scanCss(unsafePropCss, 'entry.css'), 'active_css_content');

  const xhtmlJs = Buffer.from("const ns = 'http://www.w3.org/1999/xhtml'; export const ok = 1;", 'utf8');
  assert.equal(scanJs(xhtmlJs), null);

  const badJs = Buffer.from("const u = 'https://evil.example/payload';", 'utf8');
  assert.equal(scanJs(badJs), 'untrusted_external_url');
});

test('Ed25519 signed theme-borealis pack builds, verifies 0-TOCTOU, rejects unsigned JS, respects Dev Bypass, and runs 3-step uninstall', async (t) => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-theme-dlc-'));
  t.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pubRaw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('base64');

  const srcDir = path.join(tmpRoot, 'src-borealis');
  const outDir = path.join(tmpRoot, 'dist-dlc');
  writeFileTree(srcDir, {
    'borealis-client.js': 'globalThis.__agBorealisLoaded = true;\n',
    'engines/borealis-props-3d.bundle.js': "const NS='http://www.w3.org/1999/xhtml';console.log(NS);\n",
    'borealis-styles-composer.css': '#antigravity\\.agentSidePanelInputBox .group\\/headerbtn{opacity:1;}\n',
    'assets/velvet_micro_normal_2k.webp': Buffer.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4]),
    'assets/google-sans-flex.woff2': Buffer.from([0x77, 0x4f, 0x46, 0x32, 9, 8, 7, 6]),
  });

  const built = buildThemePackZip({
    packId: 'theme-borealis',
    themeId: 'borealis',
    srcDir,
    outDir,
    ed25519PrivateKey: privateKey,
    ed25519PublicKeys: [pubRaw],
  });
  assert.equal(built.ok, true);
  const checked = prepareDlcZipInstall(fs.readFileSync(built.zipPath), {
    expectedPackId: 'theme-borealis', currentPrismVersion: '1.1.0', trustedEd25519Pubkeys: [pubRaw],
  }, { parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath, sha256Hex });
  assert.equal(checked.ok, true);
  assert.equal(checked.signedTheme, true);
  assert.equal(checked.manifest.integrity.sigVersion, 2);
  assert.equal(built.id, 'theme-borealis');
  assert.equal(built.themeId, 'borealis');
  assert.ok(fs.existsSync(built.zipPath));
  assert.ok(fs.existsSync(built.manifestPath));
  assert.equal(BUILTIN_DLC_CATALOG.some((p) => p.id === 'theme-borealis' && p.kind === 'theme'), true);
  assert.equal(resolveThemeIdFromPackId('theme-borealis'), 'borealis');
  assert.equal(resolvePackIdFromThemeId('borealis'), 'theme-borealis');

  // Unsigned kind:'theme' pack containing .js MUST be rejected
  const unsignedManifest = {
    id: 'theme-thirdparty',
    kind: 'theme',
    name: 'Unsigned JS Theme',
    version: '1.0.0',
    compat: { minPrismVersion: '1.0.9' },
    license: 'GPL-3.0-only',
    integrity: { algorithm: 'sha256', files: { 'evil.js': sha256Hex(Buffer.from('const x = 1;')) } },
  };
  const unsignedZip = buildZip([
    { name: 'dlc.manifest.json', data: Buffer.from(JSON.stringify(unsignedManifest), 'utf8') },
    { name: 'evil.js', data: Buffer.from('const x = 1;', 'utf8') },
  ]);
  const unsignedCheck = prepareDlcZipInstall(unsignedZip, { expectedKind: 'theme', currentPrismVersion: '1.1.0' }, {
    parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath, sha256Hex,
  });
  assert.equal(unsignedCheck.ok, false);
  assert.equal(unsignedCheck.code, 'dlc_disallowed_extension');

  // Unsigned pure declarative CSS third-party theme still passes
  const declCss = Buffer.from('.my-theme{color:#abc;}', 'utf8');
  const declManifest = {
    id: 'theme-declarative',
    kind: 'theme',
    name: 'CSS Only',
    version: '1.0.0',
    compat: { minPrismVersion: '1.0.9' },
    license: 'GPL-3.0-only',
    integrity: { algorithm: 'sha256', files: { 'entry.css': sha256Hex(declCss) } },
  };
  const declZip = buildZip([
    { name: 'dlc.manifest.json', data: Buffer.from(JSON.stringify(declManifest), 'utf8') },
    { name: 'entry.css', data: declCss },
  ]);
  const declCheck = prepareDlcZipInstall(declZip, { expectedKind: 'theme', currentPrismVersion: '1.1.0' }, {
    parseSafeZipBuffer, validateDlcPackManifest, validateZipEntryPath, sha256Hex,
  });
  assert.equal(declCheck.ok, true);

  // Install signed theme-borealis offline zip & verify 0-TOCTOU readVerifiedThemePackFiles
  const baseDir = path.join(tmpRoot, 'userdata');
  const dlcDir = path.join(baseDir, 'dlc');
  const configDir = path.join(tmpRoot, 'config');
  const configPath = path.join(configDir, 'config.json');
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify({ themeId: 'borealis' }, null, 2), 'utf8');

  const ins = importOfflineZip(built.zipPath, {
    baseDir, dlcDir, trustedEd25519Pubkeys: [pubRaw], currentPrismVersion: '1.1.0',
  });
  assert.equal(ins.ok, true);

  const nonGitRoot = path.join(tmpRoot, 'packaged-app');
  fs.mkdirSync(nonGitRoot, { recursive: true });
  const verified = readVerifiedThemePackFiles('borealis', {
    userDataDir: baseDir, dlcDir, repoRoot: nonGitRoot, trustedEd25519Pubkeys: [pubRaw],
  });
  assert.ok(verified);
  assert.equal(verified.source, 'dlc');
  assert.equal(verified.packId, 'theme-borealis');
  assert.equal(verified.themeId, 'borealis');
  assert.equal(verified.files.get('borealis-client.js')?.toString('utf8'), 'globalThis.__agBorealisLoaded = true;\n');

  const themeMan = getThemeManifest('borealis', { baseDir, dlcDir, trustedEd25519Pubkeys: [pubRaw] });
  assert.equal(themeMan.id, 'theme-borealis');
  assert.equal(themeMan.builtin, false);

  const verifyDisk = verifyDlcPackage('theme-borealis', { baseDir, dlcDir, trustedEd25519Pubkeys: [pubRaw] });
  assert.equal(verifyDisk.ok, true);

  // Development loading needs explicit opt-in and a local Git source.
  const devVendorDir = path.join(tmpRoot, 'dev-repo', 'vendor', 'borealis');
  writeFileTree(devVendorDir, { 'borealis-client.js': '// dev\n' });
  assert.equal(readVerifiedThemePackFiles('borealis', {
    userDataDir: path.join(tmpRoot, 'empty-user'), repoRoot: path.join(tmpRoot, 'dev-repo'),
  }), null, 'Non-.git repo must NOT trigger dev-local bypass');

  fs.mkdirSync(path.join(tmpRoot, 'dev-repo', '.git'), { recursive: true });
  const devOpts = { userDataDir: path.join(tmpRoot, 'empty-user'), repoRoot: path.join(tmpRoot, 'dev-repo'), standaloneDirs: [] };
  if (process.env.PRISM_LOCAL_DLC_DEV !== '1') assert.equal(readVerifiedThemePackFiles('borealis', devOpts), null);
  const devRead = readVerifiedThemePackFiles('borealis', { ...devOpts, forceDevLocal: true });
  assert.equal(devRead?.source, 'dev-local');
  assert.equal(devRead?.files.get('borealis-client.js')?.toString('utf8'), '// dev\n');

  // 3-step atomic uninstall: revert themeId -> classic BEFORE stopHook, purge .bundle-cache/ch-themePack.json, then delete DLC dir
  const cacheFile = path.join(baseDir, '.bundle-cache', 'ch-themePack.json');
  writeFileTree(baseDir, { '.bundle-cache/ch-themePack.json': '{"stale":true}' });
  let themeIdAtStopHook = '';
  let dlcDirExistedAtStopHook = false;
  const unRes = await uninstallDlcPackage('theme-borealis', {
    baseDir,
    dlcDir,
    configJsonPath: configPath,
    stopRuntime: async () => {
      themeIdAtStopHook = JSON.parse(fs.readFileSync(configPath, 'utf8')).themeId;
      dlcDirExistedAtStopHook = fs.existsSync(path.join(dlcDir, 'theme-borealis'));
    },
  });
  assert.equal(unRes.ok, true);
  assert.equal(themeIdAtStopHook, 'classic', 'themeId must revert to classic BEFORE stopRuntime fires');
  assert.equal(dlcDirExistedAtStopHook, true, 'DLC files must still exist when stopRuntime runs (step 1 before step 3)');
  assert.equal(fs.existsSync(cacheFile), false, '.bundle-cache/ch-themePack.json must be purged');
  assert.equal(fs.existsSync(path.join(dlcDir, 'theme-borealis')), false, 'DLC dir must be deleted');
  assert.equal(fs.existsSync(path.join(baseDir, 'dlc')), true);
});

test('install-manifest strips Borealis theme DLC sources while preserving shared bridge & protected dlc/ dir', () => {
  assert.equal(shouldMinifyChannelFile('vendor/borealis/borealis-client.js'), true);
  assert.equal(shouldMinifyChannelFile('vendor/borealis/engines/borealis-props-3d.bundle.js'), false);
  assert.equal(shouldMinifyChannelFile('vendor/borealis/borealis-styles-composer.css'), false);
  assert.equal(im.isThemePackDlcSourcePath('vendor/borealis/borealis-client.js'), true);
  assert.equal(im.isThemePackDlcSourcePath('vendor/borealis/engines/borealis-orb.bundle.js'), true);
  assert.equal(im.isThemePackDlcSourcePath('vendor/borealis/assets/font.woff2'), true);
  assert.equal(im.isThemePackDlcSourcePath('vendor/borealis/borealis-asset-bridge.js'), false);
  assert.equal(im.isThemePackDlcSourcePath('src/runtime/theme-asset-bridge.js'), false);

  assert.equal(im.shouldExcludeSyncRelPath('vendor/borealis/borealis-client.js'), true);
  assert.equal(im.shouldExcludeSyncRelPath('vendor/borealis/borealis-client.js', { includeThemePackDlcSources: true }), false);
  assert.equal(im.shouldExcludeSyncRelPath('src/runtime/theme-asset-bridge.js'), false);
  assert.equal(im.PROTECTED_USER_PATHS.includes('dlc/'), true);

  const manifest = im.buildInstallManifest({
    version: '1.1.0',
    entries: [
      { path: 'vendor/borealis/borealis-client.js', data: '/* stripped */' },
      { path: 'src/runtime/theme-asset-bridge.js', data: '/* kept */' },
    ],
  });
  const paths = manifest.files.map((f) => f.path);
  assert.equal(paths.includes('vendor/borealis/borealis-client.js'), false);
  assert.equal(paths.includes('src/runtime/theme-asset-bridge.js'), true);
});

test('On-demand dock-theme-gallery renders 5 states, handles slot ready auto-mount, and atomic uninstall + RPC integration', async (t) => {
  const expr = buildThemeGalleryBundleExpression({ rootDir: ROOT });
  assert.ok(expr.includes('__agPrismThemeGallery'), 'Theme gallery bundle must expose __agPrismThemeGallery');

  const gallery = require(path.join(ROOT, 'vendor', 'prism-dock', 'dock-theme-gallery.js'));
  const listeners = new Map();
  const mkNode = (tag) => {
    const attrs = new Map(), ls = new Map(), children = [];
    const node = {
      tagName: tag.toUpperCase(),
      className: '',
      textContent: '',
      style: {},
      children,
      disabled: false,
      value: '',
      get firstChild() { return children[0] || null; },
      appendChild(c) { if (c) { c.parentElement = node; children.push(c); } return c; },
      removeChild(c) { const i = children.indexOf(c); if (i >= 0) children.splice(i, 1); },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      addEventListener(ev, fn) { if (!ls.has(ev)) ls.set(ev, []); ls.get(ev).push(fn); },
      dispatchEvent(ev) { for (const fn of ls.get(ev.type) || []) fn(ev); },
      querySelector(sel) {
        const m = sel.match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
        const cls = sel.startsWith('.') ? sel.slice(1) : null;
        const stack = [...children];
        while (stack.length) {
          const cur = stack.shift();
          if (m) {
            const v = cur.getAttribute?.(m[1]);
            if (v !== null && v !== undefined && (m[2] === undefined || v === m[2])) return cur;
          } else if (cls && String(cur.className || '').split(/\s+/).includes(cls)) {
            return cur;
          }
          if (cur.children) stack.push(...cur.children);
        }
        return null;
      },
    };
    return node;
  };

  let curCfg = { themeId: 'borealis', language: 'en', showDownloadableContent: true };
  let mounted = 0, unmounted = 0;
  const fakeWin = {
    addEventListener: (ev, fn) => listeners.set(ev, fn),
    removeEventListener: (ev) => listeners.delete(ev),
    dispatchEvent: (ev) => listeners.get(ev.type)?.(ev),
    __agPrismThemeDockSlots: {},
  };
  const fakeDoc = { createElement: (t) => mkNode(t), createTextNode: (t) => mkNode('#text') };
  const dockCalls = [];
  const cleanups = [];
  const host = mkNode('div');
  const ctx = {
    doc: fakeDoc,
    win: fakeWin,
    state: {
      lang: 'en',
      config: curCfg,
      dlcState: {
        showDownloadableContent: true,
        packs: [{ id: 'theme-borealis', kind: 'theme', themeId: 'borealis', name: 'Borealis', version: '1.1.0', installed: true, sizeBytes: 6_300_000, preview: ['#D46B43', '#23344D'] }],
      },
    },
    onCleanup: (fn) => cleanups.push(fn),
    patchConfig: async (p) => Object.assign(curCfg, p),
    callDock: async (act, payload) => {
      dockCalls.push({ act, payload });
      if (act === 'dlc-uninstall') curCfg.themeId = 'classic';
      return { ok: true, config: { ...curCfg } };
    },
    refresh: () => {},
  };

  gallery.renderThemeGallery(ctx, host, { skipModal: true });
  // Outer cover gallery renders living cover cards; clicking Borealis card pushes detail view hosting .pd-theme-ext-slot
  const brCard = host.querySelector('[data-testid="pd-theme-card-borealis"]');
  assert.ok(brCard, 'Outer cover gallery must render Borealis cover card');
  brCard.dispatchEvent({ type: 'click' });
  assert.ok(host.querySelector('[data-theme-slot-id="borealis"]'), 'Borealis detail view renders .pd-theme-ext-slot');
  assert.equal(mounted, 0);

  // Late async slot arrival via CustomEvent mounts in-place with 0 Dock reopen
  fakeWin.__agPrismThemeDockSlots.borealis = {
    mount: () => { mounted += 1; },
    unmount: () => { unmounted += 1; },
  };
  fakeWin.dispatchEvent({ type: 'ag-prism-theme-slot-ready', detail: { themeId: 'borealis' } });
  assert.equal(mounted, 1);

  // Trigger uninstall from Borealis detail bar -> must unmount active slot FIRST, then call dlc-uninstall
  const unBtn = host.querySelector('[data-theme-action="uninstall"]');
  assert.ok(unBtn);
  unBtn.dispatchEvent({ type: 'click' });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(unmounted, 1);
  assert.equal(dockCalls.some((c) => c.act === 'dlc-uninstall'), true);
  assert.equal(curCfg.themeId, 'classic');
  cleanups.forEach((fn) => fn());

  // Verify on-demand theme-slot-open bundle loads ONLY pure Dock UI slot (0 Ch30 host CSS/client), checks per-theme hash, and fails closed when absent
  const slotRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prism-theme-slot-fixture-'));
  t.after(() => fs.rmSync(slotRoot, { recursive: true, force: true }));
  const slotSource = path.join(slotRoot, 'repo', 'vendor', 'borealis');
  const slotJs = 'window.__agPrismThemeDockSlots = { borealis: { mount() {}, unmount() {} } };';
  writeFileTree(slotSource, { 'borealis-dock-themes-slot.js': slotJs });
  fs.mkdirSync(path.join(slotRoot, 'repo', '.git'));
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519');
  const pack = buildThemePackZip({
    srcDir: slotSource, outDir: path.join(slotRoot, 'out'),
    ed25519PrivateKey: privateKey, ed25519PublicKeys: [publicKey],
  });
  const slotOpts = {
    rootDir: ROOT, baseDir: slotRoot, dlcDir: path.join(slotRoot, 'dlc'), standaloneDirs: [],
    trustedEd25519Pubkeys: [publicKey],
  };
  assert.equal(importOfflineZip(pack.zipPath, slotOpts).ok, true);
  const slotExpr = buildThemeSlotBundleExpression('borealis', slotOpts);
  assert.ok(slotExpr.includes('__agPrismThemeDockSlots'), 'theme-slot bundle must expose __agPrismThemeDockSlots');
  assert.ok(slotExpr.includes('__agPrismThemeSlotHashes'), 'theme-slot bundle must check per-theme slot hash for hot-reload');
  assert.equal(slotExpr.includes('ag-prism-theme-pack-css'), false, 'theme-slot bundle must NEVER activate Ch30 host CSS');
  assert.equal(buildThemeSlotBundleExpression('classic', { rootDir: ROOT }), '');
  const missingSlotRes = await executePrismDockAction('theme-slot-open', { themeId: 'borealis' }, {
    baseDir: os.tmpdir(),
    dlcOpts: { dlcDir: path.join(os.tmpdir(), 'no-such-dlc-dir-' + Date.now()) },
  });
  assert.equal(missingSlotRes.ok, false);
  assert.equal(missingSlotRes.code, 'theme_slot_unavailable');

  // Verify theme-slot-open forwards channelOrchestrator._gitRepoDir when running from non-git installed pluginDir (dev-local Borealis preview under Classic)
  const devSlotSandbox = { window: {}, globalThis: null };
  devSlotSandbox.globalThis = devSlotSandbox;
  const devSlotRes = await executePrismDockAction('theme-slot-open', { themeId: 'borealis' }, {
    baseDir: slotRoot,
    dlcOpts: { ...slotOpts, dlcDir: path.join(slotRoot, 'empty-dlc'), forceDevLocal: true },
    rpc: { channelOrchestrator: { _gitRepoDir: path.join(slotRoot, 'repo') } },
    evaluateInHost: async (expr) => vm.runInNewContext(expr, devSlotSandbox),
  });
  assert.equal(devSlotRes.ok, true, 'theme-slot-open must resolve dev-local Borealis via channelOrchestrator._gitRepoDir');
  assert.equal(devSlotRes.hasThemeSlot, true);
  assert.equal(typeof devSlotSandbox.window.__agPrismThemeDockSlots?.borealis?.mount, 'function');

  // Verify hot-reload probe in dock-tab-themes.js: even when a stale window.__agPrismThemeGallery exists, first render calls theme-gallery-open once and refreshes if injected
  const themesTabPath = path.join(ROOT, 'vendor', 'prism-dock', 'dock-tab-themes.js');
  const uiKitPath = path.join(ROOT, 'vendor', 'prism-dock', 'dock-ui-kit.js');
  const tabSandbox = { window: { document: fakeDoc }, document: fakeDoc, setTimeout, clearTimeout };
  tabSandbox.globalThis = tabSandbox;
  tabSandbox.window.__agPrismThemeGallery = { renderThemeGallery: () => null };
  vm.runInNewContext(fs.readFileSync(uiKitPath, 'utf8'), tabSandbox);
  vm.runInNewContext(fs.readFileSync(themesTabPath, 'utf8'), tabSandbox);
  let openCalls = 0, refreshCalls = 0;
  const tabCt = fakeDoc.createElement('div');
  const tabCtx = {
    doc: fakeDoc,
    win: tabSandbox.window,
    uiKit: tabSandbox.__agPrismDockUiKit,
    state: { config: { themeId: 'borealis' }, lang: 'zh-CN' },
    t: (k, fb) => fb || k,
    callDock: async (act) => {
      if (act === 'theme-gallery-open') {
        openCalls += 1;
        tabSandbox.window.__agPrismThemeGallery = { renderThemeGallery: () => null, _v: 2 };
        return { ok: true, injected: true, reused: false, hasThemeGallery: true };
      }
      return { ok: true };
    },
    refresh: () => { refreshCalls += 1; },
  };
  tabSandbox.__agPrismDockModules.themes.render(tabCt, tabCtx);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(openCalls, 1, 'stale __agPrismThemeGallery must trigger one hot-reload theme-gallery-open probe');
  assert.equal(refreshCalls, 1, 'injected upgrade must trigger refresh');
  tabSandbox.__agPrismDockModules.themes.render(tabCt, tabCtx);
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(openCalls, 1, 'verified gallery must not re-probe on subsequent renders');

  // Verify prism-dock-rpc classic fallback on dlc-theme-manifest & theme-gallery-open bundle availability
  const manRes = await executePrismDockAction('dlc-theme-manifest', { themeId: 'borealis' }, {
    baseDir: os.tmpdir(),
    dlcOpts: { dlcDir: path.join(os.tmpdir(), 'no-such-dlc-dir-' + Date.now()) },
  });
  assert.equal(manRes.ok, true);
  assert.equal(manRes.manifest.id, 'classic');

  const dlcState = await getDlcState({ dlcDir: path.join(os.tmpdir(), 'no-such-dlc-dir-' + Date.now()), showDownloadableContent: true, manifestUrl: 'http://127.0.0.1:1/nope' });
  assert.equal(dlcState.packs.some((p) => p.id === 'theme-borealis' && p.kind === 'theme'), true);
});
