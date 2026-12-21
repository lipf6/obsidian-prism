// Issue #326 regression: Prism Dock safe config export atomic disk write, fallback, symlink refusal, and UI feedback
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const REPO_ROOT = path.resolve(import.meta.dirname, '..');
const { handleSnapshotAndResetAction, assertExportAncestorsNoSymlink } = await import('../src/daemon/prism-dock-reset.mjs');

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function makeFakeDom() {
  const mkNode = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const node = {
      tagName: String(tag || 'div').toUpperCase(),
      className: '',
      textContent: '',
      children: [],
      childNodes: [],
      style: {},
      hidden: false,
      disabled: false,
      value: '',
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.get(k) ?? null; },
      removeAttribute(k) { attrs.delete(k); },
      appendChild(c) {
        if (c && typeof c === 'object') {
          node.children.push(c);
          node.childNodes.push(c);
        }
        return c;
      },
      addEventListener(ev, fn) {
        if (!listeners.has(ev)) listeners.set(ev, []);
        listeners.get(ev).push(fn);
      },
      removeEventListener(ev, fn) {
        const list = listeners.get(ev);
        if (!list) return;
        const idx = list.indexOf(fn);
        if (idx >= 0) list.splice(idx, 1);
      },
      dispatchEvent(ev) {
        const list = [...(listeners.get(ev?.type) || [])];
        for (const fn of list) fn(ev);
        return true;
      },
      click() {
        node.dispatchEvent({ type: 'click', target: node, stopPropagation() {}, preventDefault() {} });
      },
      querySelector(sel) {
        if (sel.startsWith('[data-dock-action="')) {
          const val = sel.slice('[data-dock-action="'.length, -2);
          const walk = (cur) => {
            if (cur.getAttribute?.('data-dock-action') === val) return cur;
            for (const ch of cur.children || []) {
              const hit = walk(ch);
              if (hit) return hit;
            }
            return null;
          };
          return walk(node);
        }
        return null;
      },
    };
    return node;
  };
  const body = mkNode('body');
  return {
    body,
    documentElement: mkNode('html'),
    activeElement: null,
    createElement: (t) => mkNode(t),
    createTextNode: (txt) => ({ nodeType: 3, textContent: String(txt) }),
  };
}

test('1. config-export strips secrets, writes atomically to Downloads, and falls back to backups/exports', async (t) => {
  const tmp = makeTmpDir('prism-export-');
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const dlDir = path.join(tmp, 'Downloads');
  const baseDir = path.join(tmp, 'plugin-data');
  fs.mkdirSync(dlDir, { recursive: true });
  fs.mkdirSync(baseDir, { recursive: true });

  const env = {
    baseDir,
    downloadsDir: dlDir,
    readConfig: () => ({
      palette: 'warm',
      accentTone: 'iris',
      apiKey: 'sk-secret-must-strip',
      authToken: 'tok-secret-must-strip',
      customPassword: 'pw-secret-must-strip',
    }),
    markConfig() {},
    refresh: async () => true,
  };

  const res1 = await handleSnapshotAndResetAction('config-export', {}, env);
  assert.equal(res1.ok, true);
  assert.match(res1.fileName, /^obsidian-prism-config-\d{8}-\d{6}-[0-9a-f]{4}\.json$/);
  assert.equal(res1.exportedDir, path.resolve(dlDir));
  assert.equal(res1.exportedPath, path.join(path.resolve(dlDir), res1.fileName));
  assert.equal(fs.existsSync(res1.exportedPath), true);
  const res1b = await handleSnapshotAndResetAction('config-export', {}, env);
  assert.equal(res1b.ok, true);
  assert.notEqual(res1b.fileName, res1.fileName, 'same-second exports must use unique random suffix');
  const disk1 = JSON.parse(fs.readFileSync(res1.exportedPath, 'utf8'));
  assert.equal(disk1.config.palette, 'warm');
  assert.equal(Object.hasOwn(disk1.config, 'apiKey'), false);
  assert.equal(Object.hasOwn(disk1.config, 'authToken'), false);
  assert.equal(Object.hasOwn(disk1.config, 'customPassword'), false);
  assert.equal(JSON.stringify(disk1).includes('sk-secret-must-strip'), false);

  // Fallback to <baseDir>/backups/exports when Downloads is missing
  const missingDlEnv = { ...env, downloadsDir: path.join(tmp, 'NonExistentDownloads') };
  const res2 = await handleSnapshotAndResetAction('config-export', {}, missingDlEnv);
  assert.equal(res2.ok, true);
  assert.equal(res2.exportedDir, path.join(path.resolve(baseDir), 'backups', 'exports'));
  assert.equal(fs.existsSync(res2.exportedPath), true);

  // writeFile: false preserves pure-payload behavior and explicitly returns writeFile: false
  const res3 = await handleSnapshotAndResetAction('config-export', { writeFile: false }, env);
  assert.equal(res3.ok, true);
  assert.equal(res3.writeFile, false);
  assert.equal(res3.exportedPath, null);
  assert.equal(res3.exportedDir, null);
  assert.equal(res3.config.accentTone, 'iris');
});

test('2. config-export refuses symlink Downloads and rejects when fallback backups is also a symlink', async (t) => {
  const tmp = makeTmpDir('prism-export-sym-');
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const realTarget = path.join(tmp, 'real-target');
  const linkDl = path.join(tmp, 'DownloadsLink');
  const baseDir = path.join(tmp, 'base');
  fs.mkdirSync(realTarget, { recursive: true });
  fs.mkdirSync(baseDir, { recursive: true });

  try {
    fs.symlinkSync(realTarget, linkDl, 'dir');
  } catch {
    t.skip('symlink creation not permitted on this platform');
    return;
  }

  // Symlink Downloads must be skipped in favor of safe backups/exports
  const env = {
    baseDir,
    downloadsDir: linkDl,
    readConfig: () => ({ palette: 'warm' }),
    markConfig() {},
    refresh: async () => true,
  };
  const res = await handleSnapshotAndResetAction('config-export', {}, env);
  assert.equal(res.ok, true);
  assert.equal(res.exportedDir, path.join(path.resolve(baseDir), 'backups', 'exports'));
  assert.equal(fs.readdirSync(realTarget).length, 0, 'must never write through symlinked Downloads');

  // If backups/exports target is also a symlink, config-export must return error instead of fake ok
  const baseDir2 = path.join(tmp, 'base2');
  fs.mkdirSync(baseDir2, { recursive: true });
  fs.symlinkSync(realTarget, path.join(baseDir2, 'backups'), 'dir');
  const badRes = await handleSnapshotAndResetAction('config-export', {}, { ...env, baseDir: baseDir2 });
  assert.equal(badRes.ok, false);
  assert.equal(badRes.code, 'config_write_failed');
});

test('3. dock-tab-system UI copies clipboard + shows exportedPath toast, shows red error on failure, and covers 9 locales without CJK leaks', async () => {
  const bridgesCode = fs.readFileSync(path.join(REPO_ROOT, 'vendor', 'prism-dock', 'dock-bridges.js'), 'utf8');
  const uiKitCode = fs.readFileSync(path.join(REPO_ROOT, 'vendor', 'prism-dock', 'dock-ui-kit.js'), 'utf8');
  const cjkCode = fs.readFileSync(path.join(REPO_ROOT, 'vendor', 'prism-dock', 'dock-i18n-v2-cjk.js'), 'utf8');
  const latinCode = fs.readFileSync(path.join(REPO_ROOT, 'vendor', 'prism-dock', 'dock-i18n-v2-latin.js'), 'utf8');
  const sysCode = fs.readFileSync(path.join(REPO_ROOT, 'vendor', 'prism-dock', 'dock-tab-system.js'), 'utf8');

  const copiedTexts = [];
  const doc = makeFakeDom();
  const sandbox = {
    document: doc,
    navigator: { clipboard: { writeText: (txt) => { copiedTexts.push(txt); return Promise.resolve(); } } },
    setTimeout,
    clearTimeout,
    Promise,
    Date,
    Object,
    Array,
    Map,
    Set,
    JSON,
    Number,
    String,
    Boolean,
    Math,
    Error,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(bridgesCode, sandbox);
  vm.runInContext(uiKitCode, sandbox);
  vm.runInContext(cjkCode, sandbox);
  vm.runInContext(latinCode, sandbox);
  vm.runInContext(sysCode, sandbox);

  // 9-locale coverage & 0 CJK in non-CJK locales for sysExportedTo & sysExportedSaved
  const CJK_RE = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/;
  for (const key of ['sysExportedTo', 'sysExportedSaved']) {
    for (const loc of ['zh-CN', 'zh-TW', 'ja', 'ko', 'en', 'es', 'fr', 'de', 'tr']) {
      const val = sandbox.__agPrismDockI18n?.packs?.[loc]?.[key];
      assert.ok(typeof val === 'string' && val.includes('{path}'), `${key} missing or missing {path} for ${loc}`);
      if (!['zh-CN', 'zh-TW', 'ja', 'ko'].includes(loc)) {
        assert.equal(CJK_RE.test(val), false, `CJK leaked into ${loc}.${key}: ${val}`);
      }
    }
  }

  let nextReply = {
    ok: true,
    version: 1,
    exportedAt: '2026-12-06T09:00:00.000Z',
    config: { palette: 'warm' },
    exportedPath: 'C:\\Users\\Demo\\Downloads\\obsidian-prism-config-20261206-170000-a1b2.json',
    fileName: 'obsidian-prism-config-20261206-170000-a1b2.json',
  };
  const toasts = [];
  const errors = [];
  const host = doc.createElement('div');
  const t = sandbox.__agPrismDockBridges.createTranslator({ language: 'en' }, { doc, win: sandbox });
  const ctx = {
    doc,
    win: sandbox,
    state: { activeSubtab: 'general', config: { language: 'en' } },
    t,
    bridges: sandbox.__agPrismDockBridges,
    uiKit: sandbox.__agPrismDockUiKit,
    el: sandbox.__agPrismDockBridges.createEl(doc),
    callDock: async (action) => (action === 'config-export' ? nextReply : { ok: true }),
    toast: (msg, tone) => toasts.push({ msg, tone }),
    showHumanError: (err) => errors.push(err),
  };

  sandbox.__agPrismDockModules.system.render(host, ctx);
  const exportBtn = host.querySelector('[data-dock-action="config-export"]');
  assert.ok(exportBtn, 'export button must render');

  exportBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(copiedTexts.length, 1);
  assert.equal(JSON.parse(copiedTexts[0]).config.palette, 'warm');
  assert.equal(toasts.length, 1);
  assert.equal(toasts[0].tone, 'ok');
  assert.equal(toasts[0].msg.includes('copied:'), true);
  assert.equal(toasts[0].msg.includes('obsidian-prism-config-20261206-170000-a1b2.json'), true);
  assert.equal(errors.length, 0);

  // P2-11: When clipboard promise rejects, must show honest saved-path toast WITHOUT claiming "copied"
  sandbox.navigator.clipboard.writeText = () => Promise.reject(new Error('clipboard_denied'));
  exportBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(toasts.length, 2);
  assert.equal(toasts[1].tone, 'ok');
  assert.equal(toasts[1].msg.includes('copied'), false, 'P2-11: rejected clipboard must NOT say copied');
  assert.equal(toasts[1].msg.includes('obsidian-prism-config-20261206-170000-a1b2.json'), true);

  // When write fails, must show red error via showHumanError instead of success toast
  nextReply = { ok: false, code: 'config_write_failed', error: 'EACCES: permission denied' };
  exportBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(toasts.length, 2, 'failed export must NOT push success toast');
  assert.equal(errors.length, 1);
  assert.equal(errors[0].code, 'config_write_failed');
});

test('4. assertExportAncestorsNoSymlink exempts verified Darwin /var & /tmp ancestors only on darwin while rejecting user & non-darwin symlinks', () => {
  const makeMockFs = ({ links = new Map(), dirs = new Set() } = {}) => ({
    lstatSync(p) {
      if (links.has(p)) return { isSymbolicLink: () => true, isDirectory: () => false, isFile: () => false };
      if (dirs.has(p)) return { isSymbolicLink: () => false, isDirectory: () => true, isFile: () => false };
      const err = new Error(`ENOENT: ${p}`);
      err.code = 'ENOENT';
      throw err;
    },
    readlinkSync(p) {
      if (links.has(p)) return links.get(p);
      throw new Error(`EINVAL: ${p}`);
    },
  });

  const macFs = makeMockFs({
    links: new Map([
      ['/var', 'private/var'],
      ['/tmp', '/private/tmp'],
      ['/var/folders/xx/Downloads', '/attacker/dl'],
      ['/var/folders/xx/backups', '/attacker/backups'],
    ]),
    dirs: new Set(['/var/folders', '/var/folders/xx', '/var/folders/xx/base', '/var/folders/xx/base/backups', '/var/folders/xx/base/backups/exports', '/tmp/prism-export']),
  });

  assert.doesNotThrow(() => assertExportAncestorsNoSymlink('/var/folders/xx/base/backups/exports', { platform: 'darwin', fsImpl: macFs }));
  assert.doesNotThrow(() => assertExportAncestorsNoSymlink('/tmp/prism-export', { platform: 'darwin', fsImpl: macFs }));

  assert.throws(
    () => assertExportAncestorsNoSymlink('/var/folders/xx/Downloads', { platform: 'darwin', fsImpl: macFs }),
    /Refusing symbolic link export ancestor directory: \/var\/folders\/xx\/Downloads/
  );
  assert.throws(
    () => assertExportAncestorsNoSymlink('/var/folders/xx/backups/exports', { platform: 'darwin', fsImpl: macFs }),
    /Refusing symbolic link export ancestor directory: \/var\/folders\/xx\/backups/
  );

  const spoofFs = makeMockFs({
    links: new Map([['/var', '/attacker/var']]),
    dirs: new Set(['/var/folders', '/var/folders/xx']),
  });
  assert.throws(
    () => assertExportAncestorsNoSymlink('/var/folders/xx', { platform: 'darwin', fsImpl: spoofFs }),
    /Refusing symbolic link export ancestor directory: \/var/
  );

  assert.throws(
    () => assertExportAncestorsNoSymlink('/var/folders/xx/base/backups/exports', { platform: 'linux', fsImpl: macFs }),
    /Refusing symbolic link export ancestor directory: \/var/
  );
  assert.throws(
    () => assertExportAncestorsNoSymlink('/tmp/prism-export', { platform: 'linux', fsImpl: macFs }),
    /Refusing symbolic link export ancestor directory: \/tmp/
  );

  const winVarFs = makeMockFs({
    links: new Map([
      [path.resolve('/var'), 'private/var'],
      [path.resolve('/tmp'), '/private/tmp'],
    ]),
  });
  assert.throws(
    () => assertExportAncestorsNoSymlink(path.resolve('/var/folders/xx/base/backups/exports'), { platform: 'win32', fsImpl: winVarFs }),
    /Refusing symbolic link export ancestor directory:/
  );
  assert.throws(
    () => assertExportAncestorsNoSymlink(path.resolve('/tmp/prism-export'), { platform: 'win32', fsImpl: winVarFs }),
    /Refusing symbolic link export ancestor directory:/
  );
});
