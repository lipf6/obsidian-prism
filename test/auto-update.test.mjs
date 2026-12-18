import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

import {
  UpdateService,
  LATEST_RELEASE_API,
  RELEASES_LIST_API,
  compareSemver,
  isTrustedReleaseAssetUrl,
  normalizeUpdateChannel,
  parseSha256Sums,
} from '../sidecars/daemon/update-service.mjs';
import { PrismDaemon } from '../sidecars/daemon/main.mjs';
import { isCoreDaemonReloadPath } from '../src/daemon/repo-update-coordinator.mjs';
import { computeCoreEsmSignature } from '../src/daemon/update-storage-subsystem.mjs';
import { collectNativePluginEntries } from '../scripts/build-common.mjs';
import { buildTarBuffer } from '../scripts/build-linux.mjs';

const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');

const cdp = require(path.join(ROOT, 'cdp.js'));
const settingsPanel = require(path.join(ROOT, 'settings-panel.js'));
const i18nLocales = require(path.join(ROOT, 'i18n-locales.js'));
const i18nCore = require(path.join(ROOT, 'i18n-core.js'));

function makeTempDir(prefix = 'prism-upd-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeMockDom() {
  const makeEl = (tag) => {
    const attrs = new Map();
    const children = [];
    const listeners = new Map();
    const classSet = new Set();
    let _text = '';
    const el = {
      tagName: String(tag || 'div').toUpperCase(),
      style: {},
      children,
      parentElement: null,
      hidden: false,
      disabled: false,
      checked: false,
      files: [],
      value: '',
      get id() { return attrs.get('id') || ''; },
      set id(v) { attrs.set('id', String(v)); },
      get className() { return [...classSet].join(' '); },
      set className(v) {
        classSet.clear();
        for (const c of String(v || '').split(/\s+/).filter(Boolean)) classSet.add(c);
      },
      classList: {
        contains: (c) => classSet.has(c),
        add: (...cs) => cs.forEach((c) => classSet.add(c)),
        remove: (...cs) => cs.forEach((c) => classSet.delete(c)),
      },
      get isConnected() {
        let cur = el;
        while (cur) {
          if (cur === doc.documentElement) return true;
          cur = cur.parentElement;
        }
        return false;
      },
      get textContent() {
        if (children.length === 0) return _text;
        return _text + children.map((c) => c.textContent).join('');
      },
      set textContent(v) {
        _text = String(v ?? '');
        children.length = 0;
      },
      set innerHTML(_v) { children.length = 0; },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'hidden') el.hidden = true;
      },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      hasAttribute: (k) => attrs.has(k),
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'hidden') el.hidden = false;
      },
      toggleAttribute(k, f) {
        if (f === true) attrs.set(k, '');
        else if (f === false) attrs.delete(k);
        else if (attrs.has(k)) attrs.delete(k);
        else attrs.set(k, '');
      },
      appendChild(c) {
        c.parentElement = el;
        children.push(c);
        return c;
      },
      remove() {
        if (el.parentElement) {
          const i = el.parentElement.children.indexOf(el);
          if (i >= 0) el.parentElement.children.splice(i, 1);
          el.parentElement = null;
        }
      },
      closest(sel) {
        let cur = el;
        while (cur) {
          if (matches(cur, sel)) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (matches(c, sel)) out.push(c);
            walk(c);
          }
        };
        walk(el);
        return out;
      },
      querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
      addEventListener(t, fn) {
        if (!listeners.has(t)) listeners.set(t, []);
        listeners.get(t).push(fn);
      },
      click() {
        for (const fn of listeners.get('click') || []) fn({ stopPropagation() {}, preventDefault() {} });
      },
    };
    return el;
  };
  const matches = (el, selList) =>
    selList.split(',').some((raw) => {
      const s = raw.trim();
      if (!s) return false;
      if (s.startsWith('#')) return el.id === s.slice(1);
      let rest = s;
      const tm = rest.match(/^[a-zA-Z0-9-]+/);
      if (tm) {
        if (el.tagName !== tm[0].toUpperCase()) return false;
        rest = rest.slice(tm[0].length);
      }
      for (const m of rest.matchAll(/\.([a-zA-Z0-9_-]+)/g)) {
        if (!el.classList.contains(m[1])) return false;
      }
      for (const m of rest.matchAll(/\[([^\]=]+)(?:="([^"]*)")?\]/g)) {
        if (!el.hasAttribute(m[1])) return false;
        if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
      }
      return true;
    });

  const doc = {
    documentElement: null,
    head: null,
    body: null,
    createElement: (t) => makeEl(t),
    getElementById: (id) => doc.documentElement.querySelector('#' + id),
    querySelectorAll: (s) => doc.documentElement.querySelectorAll(s),
    querySelector: (s) => doc.documentElement.querySelector(s),
  };
  doc.documentElement = makeEl('html');
  doc.head = makeEl('head');
  doc.body = makeEl('body');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);
  return doc;
}

test('compareSemver handles v-prefix, prereleases, build metadata, and invalid inputs', () => {
  assert.equal(compareSemver('v1.0.3', '1.0.4'), -1);
  assert.equal(compareSemver('1.0.4', 'v1.0.3'), 1);
  assert.equal(compareSemver('v1.0.3', '1.0.3'), 0);
  assert.equal(compareSemver('1.10.0', '1.2.9'), 1);
  assert.equal(compareSemver('1.0.4-alpha.1', '1.0.4'), -1);
  assert.equal(compareSemver('1.0.4', '1.0.4-rc.1'), 1);
  assert.equal(compareSemver('1.0.4-alpha.1', '1.0.4-alpha.2'), -1);
  assert.equal(compareSemver('1.0.9-beta.10', '1.0.9-beta.9'), 1);
  assert.equal(compareSemver('1.0.9-beta.9', '1.0.9-beta.10'), -1);
  assert.equal(compareSemver('1.0.9', '1.0.9-beta.10'), 1);
  assert.equal(compareSemver('1.0.4-1', '1.0.4-alpha'), -1);
  assert.equal(compareSemver('1.0.4+build.99', '1.0.4+build.1'), 0);
  assert.equal(compareSemver('invalid', '1.0.3'), 0);
  assert.equal(compareSemver('1.0', '1.0.3'), 0);
  assert.equal(compareSemver('', '1.0.3'), 0);
  assert.equal(compareSemver(null, '1.0.3'), 0);
});

test('isTrustedReleaseAssetUrl & multi-hop redirect guard reject untrusted protocols, hosts, private IPs, and >5 redirects', async () => {
  assert.equal(isTrustedReleaseAssetUrl('https://api.github.com/repos/RMvdesi/obsidian-prism/releases/latest'), true);
  assert.equal(isTrustedReleaseAssetUrl('https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.4/obsidian-prism-installer.exe'), true);
  assert.equal(isTrustedReleaseAssetUrl('https://objects.githubusercontent.com/github-production-release-asset/123'), true);
  assert.equal(isTrustedReleaseAssetUrl('https://release-assets.githubusercontent.com/abc'), true);
  assert.equal(isTrustedReleaseAssetUrl('https://github-releases.githubusercontent.com/xyz'), true);

  assert.equal(isTrustedReleaseAssetUrl('http://github.com/RMvdesi/obsidian-prism'), false);
  assert.equal(isTrustedReleaseAssetUrl('https://evil.com/installer.exe'), false);
  assert.equal(isTrustedReleaseAssetUrl('https://sub.github.com/file'), false);
  assert.equal(isTrustedReleaseAssetUrl('https://127.0.0.1/file'), false);
  assert.equal(isTrustedReleaseAssetUrl('https://169.254.169.254/latest'), false);
  assert.equal(isTrustedReleaseAssetUrl('https://user:pass@github.com/file'), false);
  assert.equal(isTrustedReleaseAssetUrl('https://github.com:8443/file'), false);
  assert.equal(isTrustedReleaseAssetUrl('file:///C:/Windows/System32/calc.exe'), false);

  // Redirect to untrusted third-party domain must be blocked
  const svcEvilRedirect = new UpdateService({
    fetchFn: async () => ({
      status: 302,
      ok: false,
      headers: new Map([['location', 'https://evil-cdn.example.com/payload.exe']]),
      body: { cancel: async () => {} },
    }),
  });
  const badRes = await svcEvilRedirect.checkForUpdates({ force: true });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.error, 'untrusted_redirect_url');

  // >5 trusted redirects must fail with too_many_redirects
  let hop = 0;
  const svcTooMany = new UpdateService({
    fetchFn: async () => {
      hop += 1;
      return {
        status: 302,
        ok: false,
        headers: new Map([['location', `https://objects.githubusercontent.com/hop-${hop}`]]),
        body: { cancel: async () => {} },
      };
    },
  });
  const loopRes = await svcTooMany.checkForUpdates({ force: true });
  assert.equal(loopRes.ok, false);
  assert.equal(loopRes.error, 'too_many_redirects');
  assert.equal(hop, 6);
});

test('parseSha256Sums & SHA-256 verification pass on valid payload and delete file on sha256_mismatch', async () => {
  const hashA = 'a'.repeat(64);
  const hashB = 'B'.repeat(64);
  const sums = parseSha256Sums([
    '# release checksums',
    `${hashA}  artifacts/windows-installer/obsidian-prism-installer.exe`,
    `${hashB} *./Obsidian-Prism-macOS-universal.dmg`,
    'bad-line-ignored',
  ].join('\n'));
  assert.equal(sums.get('obsidian-prism-installer.exe'), hashA);
  assert.equal(sums.get('Obsidian-Prism-macOS-universal.dmg'), 'b'.repeat(64));

  const tmpRoot = makeTempDir('prism-upd-sha-');
  try {
    const validPayload = Buffer.from('MZ-valid-installer-bytes');
    const validHash = crypto.createHash('sha256').update(validPayload).digest('hex');
    const spawnCalls = [];
    let unrefCalled = 0;

    // 1) Valid SHA256SUMS.txt fallback (when asset.digest omitted)
    const svcValid = new UpdateService({
      platform: 'win32',
      currentVersion: '1.0.3',
      tmpRoot,
      spawnFn: (cmd, args, opts) => {
        spawnCalls.push({ cmd, args, opts });
        return { unref: () => { unrefCalled += 1; } };
      },
      fetchFn: async (url) => {
        if (url.endsWith('/releases/latest')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tag_name: 'v1.0.4',
              draft: false,
              prerelease: false,
              html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.4',
              assets: [
                {
                  name: 'obsidian-prism-installer.exe',
                  browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.4/obsidian-prism-installer.exe',
                },
                {
                  name: 'SHA256SUMS.txt',
                  browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.4/SHA256SUMS.txt',
                },
              ],
            }),
          };
        }
        if (url.endsWith('/SHA256SUMS.txt')) {
          return {
            ok: true,
            status: 200,
            headers: new Map(),
            arrayBuffer: async () => Buffer.from(`${validHash}  obsidian-prism-installer.exe\n`, 'utf8'),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Map([['content-length', String(validPayload.length)]]),
          arrayBuffer: async () => validPayload,
        };
      },
    });

    const okApply = await svcValid.applyReleaseUpdate({ confirm: true, auto: false });
    assert.equal(okApply.ok, true);
    assert.equal(okApply.applied, true);
    assert.equal(okApply.scheduled, true);
    assert.equal(okApply.hotReloadExpected, true);
    assert.equal(okApply.needsHardReloadHint, true);
    assert.equal(okApply.mode, 'installer');
    assert.equal(okApply.targetVersion, '1.0.4');
    assert.equal(okApply.sha256Verified, true);
    assert.equal(spawnCalls.length, 1);
    assert.deepEqual(spawnCalls[0].args, ['--install', '--silent', '--no-relaunch-prompt']);
    assert.equal(spawnCalls[0].opts.detached, true);
    assert.equal(spawnCalls[0].opts.windowsHide, true);
    assert.equal(unrefCalled, 1);

    // 2) Tampered binary with asset.digest must fail with sha256_mismatch, delete temp dir/file, and record failed auto tag
    const tamperRoot = makeTempDir('prism-upd-tamper-');
    let tamperSpawned = 0;
    const svcTamper = new UpdateService({
      platform: 'win32',
      currentVersion: '1.0.3',
      tmpRoot: tamperRoot,
      spawnFn: () => {
        tamperSpawned += 1;
        return { unref: () => {} };
      },
      fetchFn: async (url) => {
        if (url.endsWith('/releases/latest')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tag_name: 'v1.0.5',
              draft: false,
              prerelease: false,
              html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.5',
              assets: [
                {
                  name: 'obsidian-prism-installer.exe',
                  digest: `sha256:${'f'.repeat(64)}`,
                  browser_download_url: 'https://objects.githubusercontent.com/tampered.exe',
                },
              ],
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Map(),
          arrayBuffer: async () => Buffer.from('corrupted-payload'),
        };
      },
    });
    const badApply = await svcTamper.applyReleaseUpdate({ confirm: true, auto: true });
    assert.equal(badApply.ok, false);
    assert.equal(badApply.applied, false);
    assert.equal(badApply.error, 'sha256_mismatch');
    assert.equal(tamperSpawned, 0);
    assert.deepEqual(fs.readdirSync(tamperRoot), [], 'Tampered installer temp directory must be deleted immediately');

    // Subsequent auto apply for the same failed tag must be skipped without re-downloading
    const retryAuto = await svcTamper.applyReleaseUpdate({ confirm: true, auto: true });
    assert.equal(retryAuto.ok, false);
    assert.equal(retryAuto.skippedFailedTag, true);
    fs.rmSync(tamperRoot, { recursive: true, force: true });

    // 3) Fail-closed when SHA-256 is unavailable (no digest and no SHA256SUMS.txt): must refuse BEFORE downloading .exe or spawning
    let exeDownloaded = false;
    let noShaSpawned = 0;
    const svcNoSha = new UpdateService({
      platform: 'win32',
      currentVersion: '1.0.3',
      tmpRoot,
      spawnFn: () => {
        noShaSpawned += 1;
        return { unref: () => {} };
      },
      fetchFn: async (url) => {
        if (url.endsWith('/releases/latest')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tag_name: 'v1.0.6',
              draft: false,
              prerelease: false,
              html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.6',
              assets: [
                {
                  name: 'obsidian-prism-installer.exe',
                  browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.6/obsidian-prism-installer.exe',
                },
              ],
            }),
          };
        }
        exeDownloaded = true;
        return { ok: true, status: 200, headers: new Map(), arrayBuffer: async () => Buffer.from('MZ') };
      },
    });
    const noShaRes = await svcNoSha.applyReleaseUpdate({ confirm: true, auto: false });
    assert.equal(noShaRes.ok, false);
    assert.equal(noShaRes.applied, false);
    assert.equal(noShaRes.error, 'sha256_unavailable');
    assert.equal(exeDownloaded, false, 'Must NEVER download .exe when expectedSha256 is unavailable');
    assert.equal(noShaSpawned, 0, 'Must NEVER spawn .exe when expectedSha256 is unavailable');

    // 4) _selectReleaseAssets locks github.com URLs to /RMvdesi/obsidian-prism/releases/, refuses symlink tmpRoot, and cleans stale temp dirs
    const selWrongRepo = svcNoSha._selectReleaseAssets({
      html_url: 'https://github.com/evil/other/releases/tag/v1.0.6',
      assets: [
        { name: 'obsidian-prism-installer.exe', browser_download_url: 'https://github.com/evil/other/releases/download/v1.0.6/obsidian-prism-installer.exe' },
        { name: 'SHA256SUMS.txt', browser_download_url: 'https://github.com/evil/other/releases/download/v1.0.6/SHA256SUMS.txt' },
      ],
    });
    assert.equal(selWrongRepo.downloadUrl, null, 'Wrong github.com repo path must be rejected');
    assert.equal(selWrongRepo.shaAsset, null, 'Wrong github.com repo SHA256SUMS.txt must be rejected');
    assert.equal(selWrongRepo.releaseUrl, 'https://github.com/RMvdesi/obsidian-prism/releases');

    const svcSymTmp = new UpdateService({
      platform: 'win32',
      currentVersion: '1.0.3',
      tmpRoot,
      lstatSyncFn: (p) => (p === tmpRoot ? { isSymbolicLink: () => true, isDirectory: () => false } : fs.lstatSync(p)),
      fetchFn: async (url) => {
        if (url.endsWith('/releases/latest')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tag_name: 'v1.0.7',
              draft: false,
              prerelease: false,
              assets: [{
                name: 'obsidian-prism-installer.exe',
                digest: `sha256:${validHash}`,
                browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.7/obsidian-prism-installer.exe',
              }],
            }),
          };
        }
        return { ok: true, status: 200, headers: new Map(), arrayBuffer: async () => validPayload };
      },
    });
    const symTmpRes = await svcSymTmp.applyReleaseUpdate({ confirm: true, auto: false });
    assert.equal(symTmpRes.ok, false);
    assert.equal(symTmpRes.error, 'refused_symlink_tmproot');

    const cleanRoot = makeTempDir('prism-upd-clean-');
    try {
      const staleDir = path.join(cleanRoot, 'ag-prism-upd-stale');
      const freshDir = path.join(cleanRoot, 'ag-prism-upd-fresh');
      const otherDir = path.join(cleanRoot, 'unrelated-dir');
      fs.mkdirSync(staleDir);
      fs.mkdirSync(freshDir);
      fs.mkdirSync(otherDir);
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
      fs.utimesSync(staleDir, twoHoursAgo, twoHoursAgo);
      const svcClean = new UpdateService({ tmpRoot: cleanRoot });
      const cleaned = await svcClean._cleanupStaleTempDirs();
      assert.equal(cleaned, 1);
      assert.equal(fs.existsSync(staleDir), false, 'Stale ag-prism-upd-* dir >1h must be cleaned');
      assert.equal(fs.existsSync(freshDir), true, 'Fresh ag-prism-upd-* dir must be kept');
      assert.equal(fs.existsSync(otherDir), true, 'Unrelated dir must be kept');
    } finally {
      fs.rmSync(cleanRoot, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('UpdateService enforces TTL cache, force refresh, single-flight lock, draft/prerelease skip, and macOS manual mode', async () => {
  let now = 1_000_000;
  let fetchCount = 0;
  let releasePayload = {
    tag_name: 'v1.0.4',
    draft: false,
    prerelease: false,
    html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.4',
    assets: [
      {
        name: 'Obsidian-Prism-macOS-universal.dmg',
        browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.4/Obsidian-Prism-macOS-universal.dmg',
      },
    ],
  };

  const svcMac = new UpdateService({
    platform: 'darwin',
    currentVersion: '1.0.3',
    checkTtlMs: 6 * 60 * 60 * 1000,
    manualCooldownMs: 10_000,
    nowFn: () => now,
    fetchFn: async () => {
      fetchCount += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, status: 200, json: async () => releasePayload };
    },
  });

  // Concurrent single-flight lock: two parallel checks hit fetch only once
  const [r1, r2] = await Promise.all([svcMac.checkForUpdates(), svcMac.checkForUpdates()]);
  assert.equal(fetchCount, 1);
  assert.equal(r1.hasUpdate, true);
  assert.equal(r2.hasUpdate, true);

  // Within 6h TTL -> cached hit
  now += 60_000;
  const rCached = await svcMac.checkForUpdates();
  assert.equal(fetchCount, 1);
  assert.equal(rCached.cached, true);

  // force: true bypasses 6h cache
  const rForced = await svcMac.checkForUpdates({ force: true });
  assert.equal(fetchCount, 2);
  assert.equal(rForced.hasUpdate, true);

  // macOS applyReleaseUpdate returns manualRequired: true without spawning or overwriting
  const macApply = await svcMac.applyReleaseUpdate({ confirm: true, auto: false });
  assert.equal(macApply.ok, true);
  assert.equal(macApply.applied, false);
  assert.equal(macApply.manualRequired, true);
  assert.equal(macApply.mode, 'manual');
  assert.ok(macApply.downloadUrl.endsWith('.dmg'));

  // Draft / prerelease must be skipped
  releasePayload = { tag_name: 'v2.0.0-rc.1', draft: false, prerelease: true, assets: [] };
  const rPre = await svcMac.checkForUpdates({ force: true });
  assert.equal(rPre.hasUpdate, false);
  assert.equal(rPre.skippedPrerelease, true);
});

test('PrismDaemon honors autoUpdate=off/on, exposes update-status/check-update/apply-update RPCs, detects hard reload files, and packaging includes update-service.mjs', async () => {
  const workDir = makeTempDir('prism-daemon-upd-');
  try {
    // 1. Verify packaging manifest includes sidecars/daemon/update-service.mjs and src/daemon/linux-release-updater.mjs
    const entries = collectNativePluginEntries(null);
    assert.ok(
      entries.some((e) => e.name === 'native-plugin/sidecars/daemon/update-service.mjs'),
      'Installer payload must include native-plugin/sidecars/daemon/update-service.mjs'
    );
    assert.ok(
      entries.some((e) => e.name === 'native-plugin/src/daemon/linux-release-updater.mjs'),
      'Installer payload must include native-plugin/src/daemon/linux-release-updater.mjs'
    );

    // 2. Standalone daemon with autoUpdate='off' (default) vs 'on'
    const pluginDir = path.join(workDir, 'plugin');
    fs.mkdirSync(pluginDir, { recursive: true });
    for (const f of ['cdp.js', 'style.css', 'ui-runtime.js']) {
      fs.copyFileSync(path.join(ROOT, f), path.join(pluginDir, f));
    }
    for (const f of cdp.SYNC_ROOT_FILES) {
      const src = path.join(ROOT, f);
      if (fs.existsSync(src)) {
        fs.mkdirSync(path.dirname(path.join(pluginDir, f)), { recursive: true });
        fs.copyFileSync(src, path.join(pluginDir, f));
      }
    }
    if (fs.existsSync(path.join(ROOT, 'assets'))) {
      fs.cpSync(path.join(ROOT, 'assets'), path.join(pluginDir, 'assets'), { recursive: true });
    }
    if (fs.existsSync(path.join(ROOT, 'src'))) {
      fs.cpSync(path.join(ROOT, 'src'), path.join(pluginDir, 'src'), { recursive: true });
    }
    if (fs.existsSync(path.join(ROOT, 'vendor'))) {
      fs.cpSync(path.join(ROOT, 'vendor'), path.join(pluginDir, 'vendor'), { recursive: true });
    }

    let applyCalls = 0;
    const fakeUpdateSvc = {
      currentVersion: '1.0.3',
      applying: false,
      _checked: false,
      getStatus() {
        return {
          ok: true,
          currentVersion: '1.0.3',
          latestVersion: this._checked ? '1.0.4' : '1.0.3',
          latestTag: this._checked ? 'v1.0.4' : null,
          hasUpdate: this._checked,
          mode: 'installer',
          hotReloadCapable: true,
          manualRequired: false,
          releaseUrl: 'https://github.com/RMvdesi/obsidian-prism/releases',
          downloadUrl: null,
          checkedAt: this._checked ? 123456 : null,
          lastError: null,
        };
      },
      async checkForUpdates() {
        this._checked = true;
        return this.getStatus();
      },
      async applyReleaseUpdate({ confirm, auto }) {
        applyCalls += 1;
        return { ok: true, applied: true, scheduled: true, hotReloadExpected: true, needsHardReloadHint: true, mode: 'installer', targetVersion: '1.0.4', confirm, auto };
      },
    };

    const daemon = new PrismDaemon({
      rootDir: pluginDir,
      silent: true,
      enableAutoUpdateTimer: false,
      _testUpdateService: fakeUpdateSvc,
    });

    assert.equal(daemon.cdp.DEFAULT_CONFIG.autoUpdate, 'off');
    const st0 = await daemon.executeRepoAction({ action: 'update-status' });
    assert.equal(st0.ok, true);
    assert.equal(st0.autoUpdate, 'off');

    // Background check with autoUpdate='off' MUST NOT trigger applyReleaseUpdate
    const bgOff = await daemon.runUpdateCheck({ force: true, allowAutoApply: true });
    assert.equal(bgOff.hasUpdate, true);
    assert.equal(applyCalls, 0, 'Must never auto-apply update when autoUpdate is off');

    // Switch autoUpdate='on' -> background check MUST auto-apply
    daemon.updateConfigSetting('autoUpdate', 'on');
    const bgOn = await daemon.runUpdateCheck({ force: true, allowAutoApply: true });
    assert.equal(bgOn.autoUpdate, 'on');
    assert.equal(applyCalls, 1, 'Must auto-apply update when autoUpdate is on');

    // Manual apply-update RPC requires confirm: true
    const deniedApply = await daemon.executeRepoAction({ action: 'apply-update' });
    assert.equal(deniedApply.ok, false);
    assert.equal(deniedApply.error, 'confirmation_required');
    assert.equal(applyCalls, 1);

    const manualApply = await daemon.executeRepoAction({ action: 'apply-update', confirm: true });
    assert.equal(manualApply.ok, true);
    assert.equal(manualApply.applied, true);
    assert.equal(applyCalls, 2);

    // 3. Git repo apply-update sets needsHardReload=true when cdp.js changes
    const remoteGit = path.join(workDir, 'remote.git');
    const localGit = path.join(workDir, 'local-git');
    const pusherGit = path.join(workDir, 'pusher-git');
    execFileSync('git', ['init', '--bare', remoteGit], { stdio: 'ignore' });
    execFileSync('git', ['clone', remoteGit, localGit], { stdio: 'ignore' });
    execFileSync('git', ['-C', localGit, 'config', 'user.email', 'test@obsidian-prism.local'], { stdio: 'ignore' });
    execFileSync('git', ['-C', localGit, 'config', 'user.name', 'Test'], { stdio: 'ignore' });
    fs.writeFileSync(
      path.join(localGit, 'cdp.js'),
      "module.exports={PLUGIN_VERSION:'1.0.3',DEFAULT_CONFIG:{autoUpdate:'off'},SYNC_ROOT_FILES:['cdp.js','package.json','plugin.json','ui-runtime.js','style.css'],readConfig:()=>({autoUpdate:'off'}),validateConfigEntry:()=>true,buildInjectExpression:()=>'(()=>{})()'};\n",
      'utf8'
    );
    for (const rel of ['package.json', 'plugin.json', 'style.css', 'ui-runtime.js']) {
      fs.writeFileSync(path.join(localGit, rel), rel.endsWith('.json') ? '{}' : '/* fixture */');
    }
    execFileSync('git', ['-C', localGit, 'add', '.'], { stdio: 'ignore' });
    execFileSync('git', ['-C', localGit, 'commit', '-m', 'init'], { stdio: 'ignore' });
    const branch = execFileSync('git', ['-C', localGit, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
    execFileSync('git', ['-C', localGit, 'push', '-u', 'origin', branch], { stdio: 'ignore' });

    execFileSync('git', ['clone', remoteGit, pusherGit], { stdio: 'ignore' });
    execFileSync('git', ['-C', pusherGit, 'config', 'user.email', 'test@obsidian-prism.local'], { stdio: 'ignore' });
    execFileSync('git', ['-C', pusherGit, 'config', 'user.name', 'Test'], { stdio: 'ignore' });
    fs.writeFileSync(
      path.join(pusherGit, 'cdp.js'),
      "module.exports={PLUGIN_VERSION:'1.0.4',DEFAULT_CONFIG:{autoUpdate:'off'},SYNC_ROOT_FILES:['cdp.js','package.json','plugin.json','ui-runtime.js','style.css'],readConfig:()=>({autoUpdate:'off'}),validateConfigEntry:()=>true,buildInjectExpression:()=>'(()=>{/*v2*/})()'};\n",
      'utf8'
    );
    execFileSync('git', ['-C', pusherGit, 'add', 'cdp.js'], { stdio: 'ignore' });
    execFileSync('git', ['-C', pusherGit, 'commit', '-m', 'core change'], { stdio: 'ignore' });
    execFileSync('git', ['-C', pusherGit, 'push', 'origin', branch], { stdio: 'ignore' });

    const gitDaemon = new PrismDaemon({
      rootDir: pluginDir,
      gitRepoDir: localGit,
      silent: true,
      enableAutoUpdateTimer: false,
      _testUpdateService: {
        currentVersion: '1.0.3',
        applying: false,
        getStatus: () => ({ ok: true, currentVersion: '1.0.3', latestVersion: '1.0.3', hasUpdate: false, checkedAt: null }),
        checkForUpdates: async () => ({ ok: true, currentVersion: '1.0.3', latestVersion: '1.0.3', hasUpdate: false, checkedAt: Date.now() }),
      },
    });
    const gitChk = await gitDaemon.executeRepoAction({ action: 'check-update' });
    assert.equal(gitChk.ok, true);
    assert.equal(gitChk.mode, 'git');
    assert.equal(gitChk.hasUpdate, true);
    assert.equal(gitChk.behind, 1);

    const gitApplyDenied = await gitDaemon.executeRepoAction({ action: 'apply-update' });
    assert.equal(gitApplyDenied.ok, false);
    assert.equal(gitApplyDenied.error, 'confirmation_required');

    const gitApply = await gitDaemon.executeRepoAction({ action: 'apply-update', confirm: true });
    assert.equal(gitApply.ok, true);
    assert.equal(gitApply.updated, true);
    assert.equal(gitApply.needsHardReload, true, 'Changing cdp.js in git diff must set needsHardReload=true');

    // #448: upstream HEAD already advanced, but a previous sync was interrupted.
    fs.writeFileSync(path.join(pluginDir, 'ui-runtime.js'), '/* stale */');
    const retry = await gitDaemon.executeRepoAction({ action: 'pull' });
    assert.equal(retry.ok, true, retry.error);
    assert.equal(retry.updated, true);
    assert.equal(fs.readFileSync(path.join(pluginDir, 'ui-runtime.js'), 'utf8'), '/* fixture */');
    assert.equal((await gitDaemon.executeRepoAction({ action: 'pull' })).updated, false);

    // Verify REPO_BINDING forwards top-level force and manual flags
    const receivedRepoActions = [];
    const origExec = daemon.executeRepoAction.bind(daemon);
    daemon.executeRepoAction = async (inp) => {
      receivedRepoActions.push(inp);
      return { ok: true };
    };
    const fakeSession = { send: async () => {} };
    const fakeEntry = {
      session: fakeSession,
      mainFrameId: 'f1',
      contextFrames: new Map([[1, { isDefault: true, type: 'default', frameId: 'f1' }]]),
    };
    await daemon.handleBindingCall(fakeEntry, {
      name: '__agPrismRepoCall',
      payload: JSON.stringify({ id: 7, action: 'check-update', force: true, manual: true }),
      executionContextId: 1,
    });
    assert.equal(receivedRepoActions.length, 1);
    assert.equal(receivedRepoActions[0].force, true);
    assert.equal(receivedRepoActions[0].manual, true);
    daemon.executeRepoAction = origExec;
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('schema, 5-language i18n, and Dock system-about preserve autoUpdate(off default) & keep bundle <= 704,000 B', async () => {
  const requiredKeys = [
    'setAutoUpdateTitle',
    'setAutoUpdateDesc',
    'updCheckBtn',
    'updApplyBtn',
    'updUpToDate',
    'updAvailTpl',
    'updUpdating',
    'updHotDone',
    'updManualHint',
    'updHotNote',
  ];
  for (const lang of ['zh-CN', 'zh-TW', 'yue', 'en', 'ja']) {
    const ui = i18nLocales.getUiStrings(lang);
    for (const k of requiredKeys) {
      assert.ok(typeof ui[k] === 'string' && ui[k].trim().length > 0, `Missing i18n key ${k} for ${lang}`);
    }
  }

  assert.equal(cdp.DEFAULT_CONFIG.autoUpdate, 'off');
  assert.deepEqual(cdp.CONFIG_SCHEMA.autoUpdate.values, ['on', 'off']);

  // Renderer bundle budget + zero renderer-side GitHub API calls
  const expr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes < 690 * 1024, `Bundle must stay < 706,560 B (690 KiB), got ${bytes} B`);
  assert.ok(bytes <= 704000, `Bundle must stay <= 704,000 B, got ${bytes} B`);
  const ghApiRe = new RegExp(['api', 'github', 'com'].join('\\.'), 'i');
  assert.equal(ghApiRe.test(expr), false, 'Renderer bundle must NEVER reference api.github.com');
  assert.ok(fs.statSync(path.join(ROOT, 'pulse-vial-bridge.js')).size < 36864);

  // Verify Dock owns updater controls while lightweight Ch9 bridge forwards system tab cleanly
  const sysDockSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-tab-system.js'), 'utf8') + '\n' + fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-tab-system-about.js'), 'utf8');
  assert.ok(sysDockSrc.includes('autoUpdate') && sysDockSrc.includes('updateChannel'));
  let dockTabOpened = null;
  const prevWin = globalThis.window;
  globalThis.window = { __agPrismDock: { open(o) { dockTabOpened = o?.tab; } } };
  try {
    settingsPanel.openSettings('system');
    assert.equal(dockTabOpened, 'system');
  } finally {
    if (prevWin === undefined) delete globalThis.window;
    else globalThis.window = prevWin;
  }
});

test('dual update channels (stable / beta): prerelease selection, automatic stable promotion, gentle channel switch-back, cache invalidation & release.yml --prerelease', async () => {
  assert.equal(normalizeUpdateChannel('beta'), 'beta');
  assert.equal(normalizeUpdateChannel('stable'), 'stable');
  assert.equal(normalizeUpdateChannel('invalid'), 'stable');

  const requestedUrls = [];
  let releasesList = [
    {
      tag_name: 'v1.0.8-beta.1',
      draft: true,
      prerelease: true,
      html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.8-beta.1',
      assets: [],
    },
    {
      tag_name: 'v1.0.7-beta.1',
      draft: false,
      prerelease: true,
      html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.7-beta.1',
      assets: [
        {
          name: 'obsidian-prism-installer.exe',
          digest: `sha256:${'1'.repeat(64)}`,
          browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.7-beta.1/obsidian-prism-installer.exe',
        },
      ],
    },
    {
      tag_name: 'v1.0.6',
      draft: false,
      prerelease: false,
      html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.6',
      assets: [
        {
          name: 'obsidian-prism-installer.exe',
          digest: `sha256:${'2'.repeat(64)}`,
          browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.6/obsidian-prism-installer.exe',
        },
      ],
    },
  ];
  let latestStable = releasesList[2];

  const mockFetch = async (url) => {
    requestedUrls.push(url);
    if (url === LATEST_RELEASE_API) {
      return { ok: true, status: 200, json: async () => latestStable };
    }
    if (url === RELEASES_LIST_API) {
      return { ok: true, status: 200, json: async () => releasesList };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  // 1) Default stable channel queries /releases/latest and skips prereleases
  const svc = new UpdateService({
    platform: 'win32',
    currentVersion: '1.0.6',
    channel: 'stable',
    fetchFn: mockFetch,
  });
  assert.equal(svc.getStatus().channel, 'stable');
  assert.equal(svc.getStatus().isPrerelease, false);

  const st1 = await svc.checkForUpdates({ force: false });
  assert.equal(st1.ok, true);
  assert.equal(st1.channel, 'stable');
  assert.equal(st1.hasUpdate, false);
  assert.equal(st1.isPrerelease, false);
  assert.equal(requestedUrls.at(-1), LATEST_RELEASE_API);

  // If /releases/latest returns a prerelease on stable channel, it must be skipped
  latestStable = releasesList[1];
  const stSkipPre = await svc.checkForUpdates({ force: true });
  assert.equal(stSkipPre.hasUpdate, false);
  assert.equal(stSkipPre.skippedPrerelease, true);
  assert.equal(stSkipPre.isPrerelease, false);
  latestStable = releasesList[2];

  // 2) Switching to beta channel invalidates cache immediately and picks highest non-draft semver (1.0.7-beta.1 > 1.0.6, skipping 1.0.8-beta.1 draft)
  assert.equal(svc.setChannel('beta'), true);
  assert.equal(svc.getStatus().checkedAt, null, 'setChannel must invalidate cached check result');
  const betaRes = await svc.checkForUpdates({ force: false, manual: true });
  assert.equal(betaRes.ok, true);
  assert.equal(betaRes.channel, 'beta');
  assert.equal(betaRes.hasUpdate, true);
  assert.equal(betaRes.latestTag, 'v1.0.7-beta.1');
  assert.equal(betaRes.latestVersion, '1.0.7-beta.1');
  assert.equal(betaRes.isPrerelease, true);
  assert.equal(requestedUrls.at(-1), RELEASES_LIST_API);

  // 3) Seamless promotion: when official v1.0.7 ships (> v1.0.7-beta.2), beta channel automatically picks v1.0.7
  releasesList = [
    {
      tag_name: 'v1.0.7',
      draft: false,
      prerelease: false,
      html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.7',
      assets: [],
    },
    {
      tag_name: 'v1.0.7-beta.2',
      draft: false,
      prerelease: true,
      html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.7-beta.2',
      assets: [],
    },
    ...releasesList,
  ];
  const promotedRes = await svc.checkForUpdates({ force: true });
  assert.equal(promotedRes.latestVersion, '1.0.7');
  assert.equal(promotedRes.isPrerelease, false, 'Official release outranking beta must clear isPrerelease');

  // 4) Gentle switch-back: user on 1.0.7-beta.1 switching back to stable must NOT downgrade to 1.0.6, and upgrades cleanly when 1.0.7 stable arrives
  const svcOnBetaBuild = new UpdateService({
    platform: 'win32',
    currentVersion: '1.0.7-beta.1',
    channel: 'stable',
    fetchFn: mockFetch,
  });
  latestStable = {
    tag_name: 'v1.0.6',
    draft: false,
    prerelease: false,
    html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.6',
    assets: [],
  };
  const gentleNoDowngrade = await svcOnBetaBuild.checkForUpdates({ force: true });
  assert.equal(gentleNoDowngrade.hasUpdate, false, 'Switching back to stable must never force a downgrade from 1.0.7-beta.1 to 1.0.6');

  latestStable = {
    tag_name: 'v1.0.7',
    draft: false,
    prerelease: false,
    html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.7',
    assets: [],
  };
  const gentlePromote = await svcOnBetaBuild.checkForUpdates({ force: true });
  assert.equal(gentlePromote.hasUpdate, true, 'Stable channel must offer upgrade once 1.0.7 official is published');
  assert.equal(gentlePromote.latestVersion, '1.0.7');

  // 5) PrismDaemon wires config.updateChannel into UpdateService & executeRepoAction / broadcastConfigRefresh
  const workDir = makeTempDir('prism-upd-channel-daemon-');
  const pluginDir = path.join(workDir, 'plugin');
  fs.mkdirSync(pluginDir, { recursive: true });
  let activeCfgChannel = 'stable';
  fs.writeFileSync(
    path.join(pluginDir, 'cdp.js'),
    "let ch='stable';module.exports={PLUGIN_VERSION:'1.0.6',DEFAULT_CONFIG:{autoUpdate:'off',updateChannel:'stable'},readConfig:()=>({autoUpdate:'off',updateChannel:global.__testUpdCh||ch,omniModule:'off'}),validateConfigEntry:()=>true,buildInjectExpression:()=>'(()=>{})()',buildConfigRefreshExpression:()=>'(()=>({refreshed:true}))()'};\n",
    'utf8'
  );
  global.__testUpdCh = activeCfgChannel;
  try {
    const dSvc = new UpdateService({
      platform: 'win32',
      currentVersion: '1.0.6',
      fetchFn: mockFetch,
    });
    latestStable = releasesList.find((r) => r.tag_name === 'v1.0.6');
    releasesList = releasesList.filter((r) => r.tag_name !== 'v1.0.7');

    const daemon = new PrismDaemon({
      rootDir: pluginDir,
      silent: true,
      enableAutoUpdateTimer: false,
      _testUpdateService: dSvc,
    });

    const sInit = await daemon.executeRepoAction({ action: 'check-update' });
    assert.equal(sInit.channel, 'stable');
    assert.equal(sInit.updateChannel, 'stable');
    assert.equal(sInit.hasUpdate, false);

    // Switch config to beta & broadcast refresh -> must sync UpdateService channel & detect 1.0.7-beta.2
    activeCfgChannel = 'beta';
    global.__testUpdCh = 'beta';
    await daemon.broadcastConfigRefresh();
    const sBeta = await daemon.executeRepoAction({ action: 'check-update' });
    assert.equal(sBeta.channel, 'beta');
    assert.equal(sBeta.updateChannel, 'beta');
    assert.equal(sBeta.hasUpdate, true);
    assert.equal(sBeta.isPrerelease, true);
    assert.equal(sBeta.latestVersion, '1.0.7-beta.2');
  } finally {
    delete global.__testUpdCh;
    fs.rmSync(workDir, { recursive: true, force: true });
  }

  // 6) Verify .github/workflows/release.yml attaches --prerelease for hyphenated tags & supports hyphenated CHANGELOG headers
  const wfYml = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'release.yml'), 'utf8');
  assert.ok(wfYml.includes('[[ "${TAG_NAME#v}" == *-* ]]'), 'release.yml must detect prerelease hyphenated tags');
  assert.ok(wfYml.includes('--prerelease'), 'release.yml must pass --prerelease to gh release');
  assert.ok(wfYml.includes('index(trimmed, "## [" ver "]") == 1'), 'release.yml must extract exact hyphenated version headers from CHANGELOG.md');
});

test('UpdateService on linux selects obsidian-prism-linux-portable.tar.gz (with fallback /linux.*\\.tar\\.gz$/i), enables silent installer mode, and resolves SHA256SUMS.txt', async () => {
  const linuxTarGz = zlib.gzipSync(
    buildTarBuffer([
      {
        name: 'obsidian-prism-linux/native-plugin/tools/install-plugin.cjs',
        data: Buffer.from('// stub linux installer\n', 'utf8'),
        mode: 0o644,
      },
    ])
  );
  const linuxDigest = crypto.createHash('sha256').update(linuxTarGz).digest('hex');
  const fallbackDigest = '1111111111111111111111111111111111111111111111111111111111111111';
  const shaUrl = 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.8-beta.1/SHA256SUMS.txt';
  const linuxExactUrl =
    'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.8-beta.1/obsidian-prism-linux-portable.tar.gz';
  const linuxFallbackUrl =
    'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.8-beta.1/obsidian-prism-linux-x64.tar.gz';

  const shaSumsText = [
    `aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111aaaa1111  obsidian-prism-installer.exe`,
    `${linuxDigest}  obsidian-prism-linux-portable.tar.gz`,
    `${fallbackDigest}  obsidian-prism-linux-x64.tar.gz`,
  ].join('\n');

  let activeRelease = {
    tag_name: 'v1.0.8-beta.1',
    draft: false,
    prerelease: true,
    html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.8-beta.1',
    assets: [
      {
        name: 'obsidian-prism-installer.exe',
        browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.8-beta.1/obsidian-prism-installer.exe',
      },
      {
        name: 'obsidian-prism-linux-x64.tar.gz',
        browser_download_url: linuxFallbackUrl,
        digest: `sha256:${fallbackDigest}`,
      },
      {
        name: 'obsidian-prism-linux-portable.tar.gz',
        browser_download_url: linuxExactUrl,
        digest: `sha256:${linuxDigest}`,
      },
      {
        name: 'SHA256SUMS.txt',
        browser_download_url: shaUrl,
      },
    ],
  };

  const mockFetch = async (url) => {
    if (url === RELEASES_LIST_API) {
      return { ok: true, status: 200, json: async () => [activeRelease] };
    }
    if (url === shaUrl) {
      return {
        ok: true,
        status: 200,
        headers: { 'content-length': String(Buffer.byteLength(shaSumsText)) },
        arrayBuffer: async () => Buffer.from(shaSumsText, 'utf8'),
      };
    }
    if (url === linuxExactUrl) {
      return {
        ok: true,
        status: 200,
        headers: { 'content-length': String(linuxTarGz.length) },
        arrayBuffer: async () => linuxTarGz,
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const tmpRoot = makeTempDir('prism-linux-upd-');
  const spawnCalls = [];
  try {
    const svcLinux = new UpdateService({
      platform: 'linux',
      currentVersion: '1.0.7',
      channel: 'beta',
      tmpRoot,
      fetchFn: mockFetch,
      spawnFn: (cmd, args, opts) => {
        spawnCalls.push({ cmd, args, opts });
        return { on() {}, unref() {} };
      },
    });

    // 1) Prefers exact obsidian-prism-linux-portable.tar.gz even when another linux*.tar.gz appears earlier
    const st = await svcLinux.checkForUpdates({ force: true });
    assert.equal(st.ok, true);
    assert.equal(st.hasUpdate, true);
    assert.equal(st.mode, 'installer');
    assert.equal(st.manualRequired, false);
    assert.equal(st.hotReloadCapable, true);
    assert.equal(st.assetName, 'obsidian-prism-linux-portable.tar.gz');
    assert.equal(st.downloadUrl, linuxExactUrl);
    assert.equal(st.expectedSha256, linuxDigest);

    // 2) applyReleaseUpdate verifies SHA-256, extracts tar.gz safely, and spawns install-plugin.cjs --install detached with ELECTRON_RUN_AS_NODE=1
    const applyRes = await svcLinux.applyReleaseUpdate({ confirm: true, auto: false });
    assert.equal(applyRes.ok, true);
    assert.equal(applyRes.applied, true);
    assert.equal(applyRes.scheduled, true);
    assert.equal(applyRes.mode, 'installer');
    assert.equal(applyRes.sha256, linuxDigest);
    assert.equal(applyRes.sha256Verified, true);
    assert.equal(spawnCalls.length, 1);
    assert.equal(spawnCalls[0].cmd, process.execPath);
    assert.equal(spawnCalls[0].args[1], '--install');
    assert.ok(spawnCalls[0].args[0].endsWith(path.join('obsidian-prism-linux', 'native-plugin', 'tools', 'install-plugin.cjs')));
    assert.equal(spawnCalls[0].opts.detached, true);
    assert.equal(spawnCalls[0].opts.stdio, 'ignore');
    assert.equal(spawnCalls[0].opts.env?.ELECTRON_RUN_AS_NODE, '1');

    // 3) When GitHub asset omits inline digest, _resolveExpectedSha256 falls back to SHA256SUMS.txt for linux tarball
    const relNoDigest = {
      ...activeRelease,
      assets: activeRelease.assets.map((a) =>
        a.name === 'obsidian-prism-linux-portable.tar.gz' ? { name: a.name, browser_download_url: a.browser_download_url } : a
      ),
    };
    const selNoDigest = svcLinux._selectReleaseAssets(relNoDigest);
    assert.equal(selNoDigest.targetAsset?.name, 'obsidian-prism-linux-portable.tar.gz');
    assert.equal(selNoDigest.assetDigestSha256, null);
    const resolvedSha = await svcLinux._resolveExpectedSha256(selNoDigest);
    assert.equal(resolvedSha, linuxDigest);

    // 4) Fallback regex /linux.*\.tar\.gz$/i when exact portable filename is absent
    activeRelease = {
      ...activeRelease,
      assets: activeRelease.assets.filter((a) => a.name !== 'obsidian-prism-linux-portable.tar.gz'),
    };
    const stFallback = await svcLinux.checkForUpdates({ force: true });
    assert.equal(stFallback.assetName, 'obsidian-prism-linux-x64.tar.gz');
    assert.equal(stFallback.downloadUrl, linuxFallbackUrl);
    assert.equal(stFallback.expectedSha256, fallbackDigest);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
});

test('isCoreDaemonReloadPath matches daemon/src/vendor sidecar ESM paths and skips pure frontend files', () => {
  for (const p of [
    'src/daemon/index.mjs',
    'src/daemon/update-storage-subsystem.mjs',
    'src/channels/registry.cjs',
    'sidecars/daemon/main.mjs',
    'vendor/pulse-dashboard/sidecars/telemetry-server.mjs',
    'vendor/omni-viewer/omni-server.mjs',
    'vendor/thought-translator/proxy.mjs',
    'cdp.js',
    'package.json',
    'installer/win-installer.cjs',
    '.\\src\\daemon\\daemon-loop.mjs',
  ]) {
    assert.equal(isCoreDaemonReloadPath(p), true, `Expected core reload match for ${p}`);
  }
  for (const p of [
    'style.css',
    'ui-runtime.js',
    'home-studio-panel.js',
    'vendor/periodic-picker/ui.js',
    'docs/README.md',
    '',
  ]) {
    assert.equal(isCoreDaemonReloadPath(p), false, `Expected frontend-only skip for ${p}`);
  }
});

test('Hot-upgrade daemon auto-restart: frontend-only pull skips restart; core/sidecar pull, channel-set drift, and external disk ESM drift gracefully restart own ESM daemon only', async () => {
  const workDir = makeTempDir('prism-hot-restart-');
  const bareDir = path.join(workDir, 'remote.git');
  const seedDir = path.join(workDir, 'seed');
  const repoDir = path.join(workDir, 'repo');
  const pluginDir = path.join(workDir, 'plugin');

  const runGit = (cwd, args) =>
    execFileSync('git', args, {
      cwd,
      encoding: 'utf8',
      windowsHide: true,
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: 'Prism Test',
        GIT_AUTHOR_EMAIL: 'test@prism.local',
        GIT_COMMITTER_NAME: 'Prism Test',
        GIT_COMMITTER_EMAIL: 'test@prism.local',
      },
    });

  const writeCdpStub = (dir, version, channelIds) => {
    const channelsCode = JSON.stringify(channelIds.map((id) => ({ id })));
    fs.writeFileSync(
      path.join(dir, 'cdp.js'),
      `module.exports = {
  PLUGIN_VERSION: ${JSON.stringify(version)},
  CHANNEL_REGISTRY: ${channelsCode},
  SYNC_ROOT_FILES: ['cdp.js', 'style.css', 'package.json', 'plugin.json', 'ui-runtime.js'],
  SYNC_SUBDIRS: ['src', 'sidecars', 'vendor'],
  DEFAULT_CONFIG: { autoUpdate: 'off', updateChannel: 'stable' },
  readConfig: () => ({ autoUpdate: 'off', updateChannel: 'stable', omniModule: 'off' }),
  validateConfigEntry: () => true,
  buildInjectExpression: () => '(()=>{})()',
  buildConfigRefreshExpression: () => '(()=>({refreshed:true}))()',
};\n`,
      'utf8'
    );
  };

  try {
    fs.mkdirSync(bareDir, { recursive: true });
    fs.mkdirSync(seedDir, { recursive: true });
    fs.mkdirSync(pluginDir, { recursive: true });
    runGit(bareDir, ['init', '--bare', '-b', 'main']);

    // 初始化种子仓（包含 sidecars/daemon、src/daemon、vendor/pulse-dashboard/sidecars）
    runGit(seedDir, ['init', '-b', 'main']);
    fs.mkdirSync(path.join(seedDir, 'sidecars', 'daemon'), { recursive: true });
    fs.mkdirSync(path.join(seedDir, 'src', 'daemon'), { recursive: true });
    fs.mkdirSync(path.join(seedDir, 'vendor', 'pulse-dashboard', 'sidecars'), { recursive: true });
    fs.writeFileSync(path.join(seedDir, 'package.json'), JSON.stringify({ name: 'prism-stub', version: '1.0.7' }) + '\n', 'utf8');
    fs.writeFileSync(path.join(seedDir, 'plugin.json'), '{}');
    fs.writeFileSync(path.join(seedDir, 'ui-runtime.js'), '/* runtime */');
    fs.writeFileSync(path.join(seedDir, 'style.css'), '/* v1 */\n', 'utf8');
    fs.writeFileSync(path.join(seedDir, 'sidecars', 'daemon', 'main.mjs'), '// stub entry v1\n', 'utf8');
    fs.writeFileSync(path.join(seedDir, 'src', 'daemon', 'loop.mjs'), 'export const rev = 1;\n', 'utf8');
    fs.writeFileSync(path.join(seedDir, 'vendor', 'pulse-dashboard', 'sidecars', 'telemetry-server.mjs'), 'export const t = 1;\n', 'utf8');
    writeCdpStub(seedDir, '1.0.7', ['main', 'homeStudio']);
    runGit(seedDir, ['add', '.']);
    runGit(seedDir, ['commit', '-m', 'init v1.0.7']);
    runGit(seedDir, ['remote', 'add', 'origin', bareDir]);
    runGit(seedDir, ['push', '-u', 'origin', 'main']);

    // 克隆出工作仓并初始化插件目录
    runGit(workDir, ['clone', bareDir, repoDir]);
    for (const rel of [
      'package.json',
      'cdp.js',
      'style.css',
      'sidecars/daemon/main.mjs',
      'src/daemon/loop.mjs',
      'vendor/pulse-dashboard/sidecars/telemetry-server.mjs',
    ]) {
      const dst = path.join(pluginDir, ...rel.split('/'));
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(path.join(repoDir, ...rel.split('/')), dst);
    }

    // 1) 纯前端 style.css 热更且版本/通道集不变 -> 不应重启守护进程
    fs.writeFileSync(path.join(seedDir, 'style.css'), '/* v1 css tweak */\n', 'utf8');
    runGit(seedDir, ['add', 'style.css']);
    runGit(seedDir, ['commit', '-m', 'css only update']);
    runGit(seedDir, ['push', 'origin', 'main']);

    const events1 = [];
    const daemonCss = new PrismDaemon({
      rootDir: pluginDir,
      gitRepoDir: repoDir,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
      _testRestartHooks: {
        allowInTest: true,
        delayMs: 5,
        argv: [process.execPath, path.join(pluginDir, 'sidecars', 'daemon', 'main.mjs'), '--root', pluginDir],
        execArgv: [],
        stop: async () => { events1.push('stop'); },
        spawn: (...a) => { events1.push(['spawn', a]); return { on() {}, unref() { events1.push('unref'); } }; },
        exit: (c) => { events1.push(['exit', c]); },
      },
    });
    const cssRes = await daemonCss.executeRepoAction({ action: 'pull' });
    assert.equal(cssRes.ok, true);
    assert.equal(cssRes.updated, true);
    assert.equal(cssRes.needsHardReload, false);
    assert.equal(cssRes.shouldRestartDaemon, false);
    assert.equal(cssRes.daemonRestartScheduled, false);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(events1.length, 0, 'Pure frontend CSS pull must NOT restart daemon');

    // 2) vendor/pulse-dashboard/sidecars/* + 跨版本热更 -> 必须严格按 stop(skipAutoArchive) -> spawn(detached,windowsHide) -> unref -> exit(0) 重启
    fs.writeFileSync(path.join(seedDir, 'vendor', 'pulse-dashboard', 'sidecars', 'telemetry-server.mjs'), 'export const t = 2;\n', 'utf8');
    fs.writeFileSync(path.join(seedDir, 'package.json'), JSON.stringify({ name: 'prism-stub', version: '1.0.8' }) + '\n', 'utf8');
    writeCdpStub(seedDir, '1.0.8', ['main', 'homeStudio', 'telemetry']);
    runGit(seedDir, ['add', '.']);
    runGit(seedDir, ['commit', '-m', 'upgrade to 1.0.8 with sidecar telemetry']);
    runGit(seedDir, ['push', 'origin', 'main']);

    const order = [];
    let spawnCall = null;
    let stopArgs = null;
    const doneRestart = new Promise((resolve) => {
      const daemonCore = new PrismDaemon({
        rootDir: pluginDir,
        gitRepoDir: repoDir,
        silent: true,
        enableAutoUpdateTimer: false,
        enableStorageGuardTimer: false,
        _testRestartHooks: {
          allowInTest: true,
          delayMs: 10,
          execPath: 'C:\\Program Files\\Antigravity\\Antigravity.exe',
          argv: ['Antigravity.exe', path.join(pluginDir, 'sidecars', 'daemon', 'main.mjs'), '--root', pluginDir],
          execArgv: [],
          spawn: (cmd, args, opts) => {
            order.push('spawn');
            spawnCall = { cmd, args, opts };
            return {
              on() {},
              unref() { order.push('unref'); },
            };
          },
          exit: (code) => {
            order.push(`exit:${code}`);
            resolve();
          },
        },
      });
      daemonCore.stop = async (cleanDom, opts) => {
        order.push('stop');
        stopArgs = { cleanDom, opts };
      };
      daemonCore.executeRepoAction({ action: 'pull' }).then((pullRes) => {
        assert.equal(pullRes.ok, true);
        assert.equal(pullRes.updated, true);
        assert.equal(pullRes.needsHardReload, true);
        assert.equal(pullRes.shouldRestartDaemon, true);
        assert.equal(pullRes.daemonRestartScheduled, true);
        assert.equal(pullRes.version, '1.0.8');
        // 防重复调度
        const dup = daemonCore.scheduleDaemonRestart({ reason: 'duplicate' });
        assert.equal(dup.scheduled, true);
        assert.equal(dup.alreadyScheduled, true);
      });
    });
    await doneRestart;
    assert.deepEqual(order, ['stop', 'spawn', 'unref', 'exit:0']);
    assert.deepEqual(stopArgs, { cleanDom: false, opts: { skipAutoArchive: true } });
    assert.equal(spawnCall.opts.detached, true);
    assert.equal(spawnCall.opts.stdio, 'ignore');
    assert.equal(spawnCall.opts.windowsHide, true);
    assert.equal(spawnCall.opts.env?.ELECTRON_RUN_AS_NODE, '1', 'Electron host execPath must preserve ELECTRON_RUN_AS_NODE=1');

    // 3) CHANNEL_REGISTRY 通道集漂移经 rebuildBundle -> handleCdpReloaded 自动触发重启
    const chEvents = [];
    const chDone = new Promise((resolve) => {
      const daemonCh = new PrismDaemon({
        rootDir: pluginDir,
        silent: true,
        enableAutoUpdateTimer: false,
        enableStorageGuardTimer: false,
        _testRestartHooks: {
          allowInTest: true,
          delayMs: 5,
          argv: [process.execPath, path.join(pluginDir, 'sidecars', 'daemon', 'main.mjs')],
          execArgv: [],
          stop: async () => { chEvents.push('stop'); },
          spawn: () => { chEvents.push('spawn'); return { on() {}, unref() {} }; },
          exit: (c) => { chEvents.push(`exit:${c}`); resolve(); },
        },
      });
      // 模拟外部新增 Ch14 通道并热重载 cdp.js
      writeCdpStub(pluginDir, '1.0.8', ['main', 'homeStudio', 'telemetry', 'extraChannel']);
      daemonCh.rebuildBundle({ forceReloadCdp: true });
    });
    await chDone;
    assert.deepEqual(chEvents, ['stop', 'spawn', 'exit:0']);

    // 4) 非 Git 外部覆写磁盘核心 ESM -> computeCoreEsmSignature 变化 + 稳定复核后重启（且抖动未稳时不提前重启）
    const sigBefore = computeCoreEsmSignature(pluginDir);
    assert.ok(sigBefore.length === 24);
    const driftEvents = [];
    const driftDone = new Promise((resolve) => {
      const daemonDrift = new PrismDaemon({
        rootDir: pluginDir,
        silent: true,
        enableAutoUpdateTimer: false,
        enableStorageGuardTimer: false,
        _testRestartHooks: {
          allowInTest: true,
          delayMs: 5,
          driftConfirmMs: 20,
          argv: [process.execPath, path.join(pluginDir, 'sidecars', 'daemon', 'main.mjs')],
          execArgv: [],
          stop: async () => { driftEvents.push('stop'); },
          spawn: () => { driftEvents.push('spawn'); return { on() {}, unref() {} }; },
          exit: (c) => { driftEvents.push(`exit:${c}`); resolve(); },
        },
      });
      // 模拟外部安装器覆写 src/daemon/loop.mjs
      fs.writeFileSync(path.join(pluginDir, 'src', 'daemon', 'loop.mjs'), 'export const rev = 999; // overwritten\n', 'utf8');
      const sigAfter = computeCoreEsmSignature(pluginDir);
      assert.notEqual(sigAfter, sigBefore);
      const chk = daemonDrift.checkCoreRuntimeDrift({ force: true });
      assert.equal(chk.drifted, true);
      assert.equal(chk.reason, 'core-esm-drift');
      assert.equal(chk.confirming, true);
    });
    await driftDone;
    assert.deepEqual(driftEvents, ['stop', 'spawn', 'exit:0']);

    // 5) spawn 抛异常时必须调用 exit(1) 交由宿主/Watcher 拉起新版
    let errExitCode = null;
    const errDone = new Promise((resolve) => {
      const daemonErr = new PrismDaemon({
        rootDir: pluginDir,
        silent: true,
        enableAutoUpdateTimer: false,
        enableStorageGuardTimer: false,
        _testRestartHooks: {
          allowInTest: true,
          delayMs: 5,
          argv: [process.execPath, path.join(pluginDir, 'sidecars', 'daemon', 'main.mjs')],
          execArgv: [],
          stop: async () => {},
          spawn: () => { throw new Error('EACCES'); },
          exit: (c) => { errExitCode = c; resolve(); },
        },
      });
      daemonErr.scheduleDaemonRestart({ reason: 'spawn-fail-test' });
    });
    await errDone;
    assert.equal(errExitCode, 1);

    // 6) 安全边界：--once 模式跳过；rootDir 外部入口路径拒绝重启
    const daemonOnce = new PrismDaemon({
      rootDir: pluginDir,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
      _testRestartHooks: {
        allowInTest: true,
        argv: [process.execPath, path.join(pluginDir, 'sidecars', 'daemon', 'main.mjs'), '--once'],
      },
    });
    assert.equal(daemonOnce.scheduleDaemonRestart({ reason: 'once-test' }).skipped, 'once_mode');

    const outsideEntry = path.join(workDir, 'evil-entry.mjs');
    fs.writeFileSync(outsideEntry, '// outside\n', 'utf8');
    const daemonUnsafe = new PrismDaemon({
      rootDir: pluginDir,
      silent: true,
      enableAutoUpdateTimer: false,
      enableStorageGuardTimer: false,
      _testRestartHooks: {
        allowInTest: true,
        argv: [process.execPath, outsideEntry],
      },
    });
    assert.equal(daemonUnsafe.scheduleDaemonRestart({ reason: 'outside-test' }).skipped, 'unsafe_entrypoint');

    // 7) 四防静态红线：热更重启子系统严禁出现 taskkill / Stop-Process / SIGKILL
    const subSrc = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'update-storage-subsystem.mjs'), 'utf8');
    const coordSrc = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'repo-update-coordinator.mjs'), 'utf8');
    assert.equal(/taskkill|Stop-Process|SIGKILL/i.test(subSrc + '\n' + coordSrc), false);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

test('#398: _failedAutoTags uses cooldown recovery, scheduled check logs errors, and apply-update RPC timeout >= 120000ms', async () => {
  const vm = await import('node:vm');
  const tmpRoot = makeTempDir('prism-upd-398-');
  try {
    let now = 10_000;
    let shouldFailDownload = true;
    const validPayload = Buffer.from('MZ-recovered-installer');
    const validHash = crypto.createHash('sha256').update(validPayload).digest('hex');
    let spawnCount = 0;

    const svc = new UpdateService({
      platform: 'win32',
      currentVersion: '1.0.8',
      tmpRoot,
      nowFn: () => now,
      failedAutoTagCooldownMs: 30 * 60 * 1000,
      spawnFn: () => {
        spawnCount += 1;
        return { unref: () => {} };
      },
      fetchFn: async (url) => {
        if (url.endsWith('/releases/latest')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              tag_name: 'v1.0.9',
              draft: false,
              prerelease: false,
              html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.9',
              assets: [{
                name: 'obsidian-prism-installer.exe',
                digest: `sha256:${validHash}`,
                browser_download_url: 'https://github.com/RMvdesi/obsidian-prism/releases/download/v1.0.9/obsidian-prism-installer.exe',
              }],
            }),
          };
        }
        if (shouldFailDownload) {
          return { ok: false, status: 503, body: { cancel: async () => {} } };
        }
        return {
          ok: true,
          status: 200,
          headers: new Map([['content-length', String(validPayload.length)]]),
          arrayBuffer: async () => validPayload,
        };
      },
    });

    assert.equal(svc._failedAutoTags instanceof Map, true, '_failedAutoTags must be a cooldown Map');

    const fail1 = await svc.applyReleaseUpdate({ confirm: true, auto: true });
    assert.equal(fail1.ok, false);
    assert.equal(fail1.error, 'download_http_503');
    assert.equal(spawnCount, 0);

    // Immediate retry within cooldown is blocked
    now += 5 * 60 * 1000;
    const blocked = await svc.applyReleaseUpdate({ confirm: true, auto: true });
    assert.equal(blocked.ok, false);
    assert.equal(blocked.skippedFailedTag, true);

    // After 30m cooldown expires, retry succeeds
    now += 26 * 60 * 1000;
    shouldFailDownload = false;
    const recovered = await svc.applyReleaseUpdate({ confirm: true, auto: true });
    assert.equal(recovered.ok, true);
    assert.equal(recovered.applied, true);
    assert.equal(spawnCount, 1);
    assert.equal(svc._failedAutoTags.has('v1.0.9'), false);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  // Verify Ch1 __agPrismRepoBridge and dock-bridges.js cR give apply-update >= 120000ms and check-update >= 45000ms
  const recordedTimeouts = [];
  const noopTimers = {
    setTimeout(_fn, ms) { recordedTimeouts.push(ms); return recordedTimeouts.length; },
    clearTimeout() {},
  };
  const expr = cdp.buildInjectExpression(cdp.DEFAULT_CONFIG);
  const ch1Doc = {
    readyState: 'complete',
    title: 'Antigravity',
    documentElement: { hasAttribute: () => false, setAttribute() {}, removeAttribute() {}, getAttribute: () => null },
    head: { children: [], appendChild() {}, insertBefore() {} },
    body: { classList: { contains: () => true } },
    addEventListener() {},
    removeEventListener() {},
    getElementById: () => null,
    querySelector: () => ({}),
    querySelectorAll: () => [],
    createElement: () => ({ style: {}, setAttribute() {}, getAttribute: () => null, hasAttribute: () => false, removeAttribute() {} }),
  };
  const ch1Sb = {
    window: null,
    globalThis: null,
    document: ch1Doc,
    location: { href: 'https://127.0.0.1:36913/' },
    setTimeout: noopTimers.setTimeout,
    clearTimeout: noopTimers.clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    performance: { now: () => Date.now() },
    __agPrismRepoCall: () => {},
    console,
  };
  ch1Sb.window = ch1Sb;
  ch1Sb.globalThis = ch1Sb;
  vm.runInNewContext(expr, ch1Sb);

  recordedTimeouts.length = 0;
  void ch1Sb.__agPrismRepoBridge({ action: 'apply-update', confirm: true });
  void ch1Sb.__agPrismRepoBridge({ action: 'check-update' });
  void ch1Sb.__agPrismRepoBridge({ action: 'status' });
  assert.ok(recordedTimeouts[0] >= 120000, `Ch1 __agPrismRepoBridge apply-update timeout must be >= 120000ms (got ${recordedTimeouts[0]})`);
  assert.ok(recordedTimeouts[1] >= 45000, `Ch1 __agPrismRepoBridge check-update timeout must be >= 45000ms (got ${recordedTimeouts[1]})`);
  assert.equal(recordedTimeouts[2], 16000);

  // Verify dock-bridges.js standalone mkRpc path
  const dockBridgeSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'prism-dock', 'dock-bridges.js'), 'utf8');
  const dockSb = {
    window: null,
    globalThis: null,
    document: { documentElement: { getAttribute: () => null } },
    setTimeout: noopTimers.setTimeout,
    clearTimeout: noopTimers.clearTimeout,
    __agPrismRepoCall: () => {},
  };
  dockSb.window = dockSb;
  dockSb.globalThis = dockSb;
  vm.runInNewContext(dockBridgeSrc, dockSb);

  recordedTimeouts.length = 0;
  void dockSb.__agPrismDockBridges.callRepo('apply-update', { confirm: true }, dockSb);
  void dockSb.__agPrismDockBridges.callRepo('check-update', {}, dockSb);
  void dockSb.__agPrismDockBridges.callRepo('status', {}, dockSb);
  assert.ok(recordedTimeouts[0] >= 120000, `dock-bridges apply-update timeout must be >= 120000ms (got ${recordedTimeouts[0]})`);
  assert.ok(recordedTimeouts[1] >= 45000, `dock-bridges check-update timeout must be >= 45000ms (got ${recordedTimeouts[1]})`);
  assert.equal(recordedTimeouts[2], 15000);

  // Verify update-storage-subsystem.mjs logs scheduled auto-update failures
  const subSrc = fs.readFileSync(path.join(ROOT, 'src', 'daemon', 'update-storage-subsystem.mjs'), 'utf8');
  assert.ok(subSrc.includes('Scheduled auto-update check failed:'), 'Scheduled auto-update errors must be logged');
});

test('Issue #404: UpdateService HTTP 429 propagates ok:false/http_429 through check-update and dock-tab-system-about renders rate-limit error across locales without misreporting Up to date', async (t) => {
  const vm = await import('node:vm');
  const { createSettingsMiniDom } = await import('./helpers/mini-dom.mjs');
  const workDir = makeTempDir('prism-404-429-');
  t.after(() => fs.rmSync(workDir, { recursive: true, force: true }));

  const pluginDir = path.join(workDir, 'plugin');
  fs.mkdirSync(pluginDir, { recursive: true });
  fs.writeFileSync(
    path.join(pluginDir, 'cdp.js'),
    "module.exports={PLUGIN_VERSION:'1.0.9',DEFAULT_CONFIG:{autoUpdate:'off',updateChannel:'stable',language:'en'},SYNC_ROOT_FILES:['cdp.js'],readConfig:()=>({autoUpdate:'off',updateChannel:'stable',language:'en'}),validateConfigEntry:()=>true,buildInjectExpression:()=>'(()=>{})()'};\n",
    'utf8'
  );

  const svc = new UpdateService({
    platform: 'win32',
    currentVersion: '1.0.9',
    fetchFn: async () => ({
      ok: false,
      status: 429,
      body: { cancel: async () => {} },
    }),
  });

  const daemon = new PrismDaemon({
    rootDir: pluginDir,
    silent: true,
    enableAutoUpdateTimer: false,
    _testUpdateService: svc,
  });

  // 1) Daemon check-update (both manual:true and default manual:false) must return ok:false & lastError:'http_429'
  const chkManual = await daemon.executeRepoAction({ action: 'check-update', force: true, manual: true });
  assert.equal(chkManual.ok, false, 'check-update must return ok:false on HTTP 429');
  assert.equal(chkManual.error, 'http_429');
  assert.equal(chkManual.lastError, 'http_429');
  assert.equal(chkManual.hasUpdate, false);

  const chkAutoFlag = await daemon.executeRepoAction({ action: 'check-update', force: true });
  assert.equal(chkAutoFlag.ok, false, 'check-update (manual=false) must also return ok:false on HTTP 429');
  assert.equal(chkAutoFlag.error, 'http_429');
  assert.equal(chkAutoFlag.lastError, 'http_429');

  // Backward compatibility: passive update-status keeps ok:true while preserving lastError
  const passiveSt = await daemon.executeRepoAction({ action: 'update-status' });
  assert.equal(passiveSt.ok, true);
  assert.equal(passiveSt.lastError, 'http_429');

  // 2) End-to-end Dock System About card across locales
  const dockDir = path.join(ROOT, 'vendor', 'prism-dock');
  const localeExpectations = [
    ['en', 'Rate limited (HTTP 429).', 'Up to date'],
    ['zh-CN', '请求过于频繁 (HTTP 429)。', '已是最新'],
    ['tr', 'İstek sınırı aşıldı (HTTP 429).', 'Güncel'],
    ['vi', 'Quá nhiều yêu cầu (HTTP 429).', 'Đã mới nhất'],
    ['pt-BR', 'Limite de taxa atingido (HTTP 429).', 'Atualizado'],
  ];

  for (const [loc, expectedWhat, forbiddenUpToDate] of localeExpectations) {
    const { doc } = createSettingsMiniDom();
    const sb = { document: doc, console, setTimeout, clearTimeout };
    sb.window = sb;
    sb.globalThis = sb;
    const vmCtx = vm.createContext(sb);
    for (const f of [
      'dock-i18n-cjk.js',
      'dock-i18n-latin.js',
      'dock-i18n-v2-cjk.js',
      'dock-i18n-v2-latin.js',
      'dock-i18n-v2-vi.js',
      'dock-i18n-v2-pt-br.js',
      'dock-bridges.js',
      'dock-ui-kit.js',
      'dock-tab-system-about.js',
    ]) {
      vm.runInContext(fs.readFileSync(path.join(dockDir, f), 'utf8'), vmCtx);
    }

    const br = sb.__agPrismDockBridges;
    const st = { lang: loc, config: { updateChannel: 'stable', language: loc } };
    const toasts = [];
    const aboutHost = doc.createElement('div');
    const ctx = {
      doc,
      win: sb,
      lang: loc,
      version: '1.0.9',
      uiKit: sb.__agPrismDockUiKit,
      bridges: br,
      state: st,
      el: br.createEl(doc),
      t: br.createTranslator(st, { doc, win: sb }),
      toast: (msg, opts) => { toasts.push({ msg, opts }); },
      showHumanError: (e, opts = {}) => br.showHumanError(e, { ctx, ...opts }),
      callRepo: (action, payload) => daemon.executeRepoAction({ ...(payload || {}), action }),
    };

    sb.__agPrismDockSystemAbout.renderAbout(aboutHost, ctx);
    await new Promise((r) => setTimeout(r, 15));

    const checkBtn = aboutHost.querySelector('[data-dock-action="check-update"]');
    const applyBtn = aboutHost.querySelector('[data-dock-action="apply-update"]');
    const statusSpan = aboutHost.querySelector('.dock-muted');
    assert.ok(checkBtn && applyBtn && statusSpan);

    checkBtn.click();
    await new Promise((r) => setTimeout(r, 25));

    assert.equal(statusSpan.textContent, expectedWhat, `[${loc}] must display rate-limit summary instead of Up to date`);
    assert.notEqual(statusSpan.textContent, forbiddenUpToDate);
    assert.equal(applyBtn.disabled, true);
    assert.ok(toasts.some((item) => String(item.msg || '').includes('HTTP 429')), `[${loc}] must toast HTTP 429 human error`);
  }
});

test('UpdateService caches manual HTTP 429 during manualCooldownMs so rapid manual clicks return throttled error without hammering GitHub', async () => {
  let now = 50_000;
  let fetchCount = 0;
  let return429 = true;

  const svc = new UpdateService({
    platform: 'win32',
    currentVersion: '1.0.9',
    manualCooldownMs: 10_000,
    nowFn: () => now,
    fetchFn: async () => {
      fetchCount += 1;
      if (return429) {
        return { ok: false, status: 429, body: { cancel: async () => {} } };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          tag_name: 'v1.0.10',
          draft: false,
          prerelease: false,
          html_url: 'https://github.com/RMvdesi/obsidian-prism/releases/tag/v1.0.10',
          assets: [],
        }),
      };
    },
  });

  const first = await svc.checkForUpdates({ force: true, manual: true });
  assert.equal(fetchCount, 1);
  assert.equal(first.ok, false);
  assert.equal(first.error, 'http_429');
  assert.equal(first.lastError, 'http_429');

  // Immediate repeated manual click within manualCooldownMs must return cached throttled 429 without fetching
  now += 2_000;
  const second = await svc.checkForUpdates({ force: true, manual: true });
  assert.equal(fetchCount, 1, 'Repeated manual click within manualCooldownMs must not hit GitHub');
  assert.equal(second.ok, false);
  assert.equal(second.error, 'http_429');
  assert.equal(second.lastError, 'http_429');
  assert.equal(second.cached, true);
  assert.equal(second.throttled, true);

  // Non-manual check still bypasses manualCooldownMs
  const nonManual = await svc.checkForUpdates({ force: true, manual: false });
  assert.equal(fetchCount, 2);
  assert.equal(nonManual.ok, false);
  assert.equal(nonManual.error, 'http_429');

  // Once cooldown expires, manual check hits GitHub again and recovers
  now += 9_000;
  return429 = false;
  const recovered = await svc.checkForUpdates({ force: true, manual: true });
  assert.equal(fetchCount, 3);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.hasUpdate, true);
  assert.equal(recovered.latestVersion, '1.0.10');
});
