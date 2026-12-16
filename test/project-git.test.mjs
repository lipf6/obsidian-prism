import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

import { readProjectGitStatus, parseNumstatZ, clearProjectGitCaches } from '../src/daemon/project-git-service.mjs';
import { handleInlineDiffRpcBinding } from '../src/daemon/inline-diff-rpc.mjs';
import { clearInlineDiffCaches } from '../src/daemon/inline-diff-service.mjs';
import { createSettingsMiniDom, assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const CLIENT_PATH = path.join(ROOT_DIR, 'vendor', 'project-git', 'project-git-client.js');

function runGit(repoDir, args) {
  return execFileSync('git', ['-C', repoDir, ...args], {
    encoding: 'utf8',
    windowsHide: true,
    env: {
      ...process.env,
      GIT_TERMINAL_PROMPT: '0',
      GIT_AUTHOR_NAME: 'Prism Test',
      GIT_AUTHOR_EMAIL: 'prism-test@example.invalid',
      GIT_COMMITTER_NAME: 'Prism Test',
      GIT_COMMITTER_EMAIL: 'prism-test@example.invalid',
    },
  });
}

function initRepo(prefix) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  runGit(dir, ['init', '-b', 'main']);
  runGit(dir, ['config', 'core.autocrlf', 'false']);
  fs.writeFileSync(path.join(dir, 'app.js'), 'a\nb\nc\n', 'utf8');
  runGit(dir, ['add', 'app.js']);
  runGit(dir, ['commit', '-m', 'init']);
  return dir;
}

const folderUri = (dir) => pathToFileURL(dir).href;

test('project-git service 1: summarizes modified + untracked files, branch and line stats; non-git folder is none', async () => {
  clearInlineDiffCaches();
  clearProjectGitCaches();
  const repo = initRepo('ag-prism-pgit-');
  const plain = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prism-pgit-plain-'));
  try {
    fs.writeFileSync(path.join(repo, 'app.js'), 'a\nB\nc\nd\ne\n', 'utf8');
    fs.mkdirSync(path.join(repo, 'pkg'));
    fs.writeFileSync(path.join(repo, 'pkg', 'new.js'), 'x\n', 'utf8');
    const res = await readProjectGitStatus([
      { id: 'p-repo', folders: [folderUri(repo)] },
      { id: 'p-sub', folders: [folderUri(path.join(repo, 'pkg'))] },
      { id: 'p-plain', folders: [folderUri(plain)] },
    ]);
    assert.equal(res.ok, true);
    const s = res.projects['p-repo'];
    assert.equal(s.state, 'ok');
    assert.equal(s.branch, 'main');
    assert.equal(s.files, 2);
    assert.equal(s.untracked, 1);
    assert.equal(s.added, 3);
    assert.equal(s.deleted, 1);
    assert.deepEqual(s.list.map((f) => `${f.s}:${f.p}`).sort(), ['M:app.js', 'U:pkg/new.js']);
    assert.equal(s.more, 0);
    // 子目录项目归属同一仓库，结果与仓库根一致
    assert.deepEqual(res.projects['p-sub'], s);
    assert.deepEqual(res.projects['p-plain'], { state: 'none' });
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
    fs.rmSync(plain, { recursive: true, force: true });
  }
});

test('project-git service 2: rejects invalid input, unsafe git config and non-file URIs', async () => {
  clearInlineDiffCaches();
  clearProjectGitCaches();
  assert.deepEqual(await readProjectGitStatus(null), { ok: false, error: 'invalid_request' });
  const repo = initRepo('ag-prism-pgit-unsafe-');
  try {
    fs.writeFileSync(path.join(repo, 'app.js'), 'changed\n', 'utf8');
    runGit(repo, ['config', 'core.fsmonitor', 'true']);
    const res = await readProjectGitStatus([
      { id: 'unsafe', folders: [folderUri(repo)] },
      { id: 'remote', folders: ['file://server/share/repo'] },
      { id: '__proto__', folders: [folderUri(repo)] },
      { id: 'bad-folders', folders: 'nope' },
    ]);
    assert.equal(res.ok, true);
    assert.deepEqual(res.projects.unsafe, { state: 'none' });
    assert.deepEqual(res.projects.remote, { state: 'none' });
    assert.deepEqual(res.projects['bad-folders'], { state: 'none' });
    assert.equal(Object.prototype.hasOwnProperty.call(res.projects, '__proto__'), false);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});

test('project-git service 3: numstat -z parser counts binary files as 0 lines', () => {
  const m = parseNumstatZ('3\t1\tsrc/a.js\0-\t-\timg/logo.png\0garbage\0');
  assert.deepEqual([...m.entries()], [['src/a.js', { a: 3, d: 1 }], ['img/logo.png', { a: 0, d: 0 }]]);
});

test('project-git service 4: aggregates 1-level child git repos under a non-git parent directory', async () => {
  clearInlineDiffCaches();
  clearProjectGitCaches();
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-prism-pgit-parent-'));
  const initChild = (name, branch = 'main') => {
    const dir = path.join(parent, name);
    fs.mkdirSync(dir);
    runGit(dir, ['init', '-b', branch]);
    runGit(dir, ['config', 'core.autocrlf', 'false']);
    fs.writeFileSync(path.join(dir, 'app.js'), 'a\nb\nc\n', 'utf8');
    runGit(dir, ['add', 'app.js']);
    runGit(dir, ['commit', '-m', 'init']);
    return dir;
  };
  try {
    const alpha = initChild('alpha', 'feat/a');
    const beta = initChild('beta', 'dev');
    initChild('clean', 'main');
    const unsafe = initChild('unsafe', 'main');
    runGit(unsafe, ['config', 'core.fsmonitor', 'true']);
    fs.writeFileSync(path.join(unsafe, 'app.js'), 'ignored\n', 'utf8');
    const hidden = initChild('.hidden-repo', 'main');
    fs.writeFileSync(path.join(hidden, 'app.js'), 'ignored\n', 'utf8');
    fs.mkdirSync(path.join(parent, 'plain-dir'));

    // 仅 alpha 有改动时，branch 展示「子仓名 (分支)」
    fs.writeFileSync(path.join(alpha, 'app.js'), 'a\nB\nc\nd\n', 'utf8');
    let res = await readProjectGitStatus([{ id: 'parent', folders: [folderUri(parent)] }]);
    assert.equal(res.ok, true);
    let s = res.projects.parent;
    assert.equal(s.state, 'ok');
    assert.equal(s.branch, 'alpha (feat/a)');
    assert.equal(s.files, 1);
    assert.equal(s.added, 2);
    assert.equal(s.deleted, 1);
    assert.deepEqual(s.list.map((f) => `${f.s}:${f.p}`), ['M:alpha/app.js']);

    // alpha 与 beta 均有改动时，累加文件数与行数，且跳过 unsafe 与隐藏子仓
    clearInlineDiffCaches();
    clearProjectGitCaches();
    fs.writeFileSync(path.join(beta, 'new.txt'), 'hello\n', 'utf8');
    res = await readProjectGitStatus([{ id: 'parent', folders: [folderUri(parent)] }]);
    assert.equal(res.ok, true);
    s = res.projects.parent;
    assert.equal(s.state, 'ok');
    assert.equal(s.branch, 'alpha, beta');
    assert.equal(s.files, 2);
    assert.equal(s.untracked, 1);
    assert.equal(s.added, 2);
    assert.equal(s.deleted, 1);
    assert.deepEqual(s.list.map((f) => `${f.s}:${f.p}`), ['M:alpha/app.js', 'U:beta/new.txt']);
    assert.equal(s.more, 0);
  } finally {
    fs.rmSync(parent, { recursive: true, force: true });
  }
});

function createSidebarDom() {
  const { doc, makeEl } = createSettingsMiniDom();
  doc.addEventListener = () => {};
  doc.removeEventListener = () => {};
  const list = makeEl('div', doc);
  list.setAttribute('data-testid', 'conversation-list-sidebar');
  const row = makeEl('div', doc);
  row.setAttribute('data-sidebar-section-drop-id', 'p1');
  const header = makeEl('button', doc);
  header.setAttribute('data-testid', 'project-header');
  const label = makeEl('span', doc);
  label.setAttribute('data-testid', 'project-header-label');
  const name = makeEl('span', doc);
  name.textContent = 'demo';
  label.appendChild(name);
  header.appendChild(label);
  row.appendChild(header);
  list.appendChild(row);
  doc.body.appendChild(list);
  return { doc, label };
}

test('project-git client 1: requests visible git projects over the inline-diff binding, renders and clears the badge', () => {
  const mod = require(CLIENT_PATH);
  const { doc, label } = createSidebarDom();
  const calls = [];
  const win = { navigator: { language: 'zh-CN' }, __agPrismInlineDiffCall: (p) => calls.push(JSON.parse(p)) };
  const services = {
    core: {
      projectManagementService: {
        projectsStateProvider: {
          getState: () => [
            { project: { id: 'p1', projectResources: { resources: [{ type: { case: 'folderUri', value: 'file:///tmp/demo' } }] } } },
            { project: { id: 'hidden', projectResources: { resources: [{ type: { case: 'folderUri', value: 'file:///tmp/x' } }] } } },
          ],
        },
      },
    },
  };
  const inst = mod.createProjectGitBadge({ win, doc, hostServices: services });
  try {
    inst.sync();
    assert.equal(calls.length, 1);
    assert.equal(calls[0].action, 'readProjectGitStatus');
    assert.deepEqual(calls[0].projects, [{ id: 'p1', folders: ['file:///tmp/demo'] }]);

    win.__agPrismProjectGitResolve(calls[0].id, {
      ok: true,
      projects: { p1: { state: 'ok', branch: 'main', files: 3, untracked: 1, added: 12, deleted: 4, list: [{ p: 'a.js', s: 'M', a: 12, d: 4 }], more: 2 } },
    });
    const badge = label.querySelector('[data-ag-prism-pgit]');
    assert.ok(badge, 'badge rendered inside project header label');
    assert.deepEqual(badge.children.map((c) => c.textContent), ['+12', '-4', '3']);
    const tip = badge.getAttribute('title');
    assert.match(tip, /^main · 3 个文件待提交/);
    assert.match(tip, /M {2}a\.js {2}\+12 -4/);
    assert.match(tip, /另 2 个/);
    assert.ok(doc.getElementById(mod.STYLE_ID), 'style mounted');

    // 下一次拉取前不重复发请求；返回 0 个文件时移除角标
    inst.sync();
    assert.equal(calls.length, 2);
    win.__agPrismProjectGitResolve(calls[1].id, { ok: true, projects: { p1: { state: 'ok', files: 0, added: 0, deleted: 0, list: [], more: 0 } } });
    assert.equal(label.querySelector('[data-ag-prism-pgit]'), null);
  } finally {
    inst.destroy();
  }
  assert.equal(win.__agPrismProjectGitResolve, undefined);
  assert.equal(doc.getElementById(mod.STYLE_ID), null);
});

test('project-git client 2: 9 locales, non-CJK strings free of Han characters, CSS and file hygiene', () => {
  const mod = require(CLIENT_PATH);
  const CJK_RE = /[㐀-鿿豈-﫿]/;
  for (const loc of ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr']) {
    const d = mod.I18N[loc];
    assert.ok(d && d.files.includes('{n}') && d.untracked.includes('{n}') && d.more.includes('{n}'), `locale ${loc} complete`);
    if (['en', 'ko', 'es', 'fr', 'de', 'tr'].includes(loc)) {
      assert.equal(CJK_RE.test(Object.values(d).join('')), false, `locale ${loc} leaked CJK`);
    }
  }
  assert.equal(mod.resolveLang({ navigator: { language: 'zh-HK' } }), 'zh-TW');
  assert.equal(mod.resolveLang({ navigator: { language: 'pt-BR' } }), 'en');
  assert.equal(mod.resolveLang({ __agPrism: { getState: () => ({ cfg: { language: 'de' } }) }, navigator: { language: 'zh-CN' } }), 'de');
  assertCssHygiene(mod.CSS, 'project-git CSS');
  const src = fs.readFileSync(CLIENT_PATH, 'utf8');
  assert.equal(/innerHTML/.test(src), false, 'project-git client must not use innerHTML');
  assertFileHygiene([CLIENT_PATH, path.join(ROOT_DIR, 'src', 'daemon', 'project-git-service.mjs')]);
});

test('project-git rpc 1: inline-diff-rpc dispatches readProjectGitStatus to __agPrismProjectGitResolve and enforces trusted context', async () => {
  clearInlineDiffCaches();
  clearProjectGitCaches();
  const repo = initRepo('ag-prism-pgit-rpc-');
  try {
    fs.writeFileSync(path.join(repo, 'app.js'), 'a\nB\nc\n', 'utf8');
    const evals = [];
    const entry = { session: { closed: false }, sidebarDocument: 1, contextFrames: new Map([[7, { frameId: 'main' }]]) };
    const payload = JSON.stringify({ id: 42, action: 'readProjectGitStatus', projects: [{ id: 'p1', folders: [folderUri(repo)] }] });

    const blocked = await handleInlineDiffRpcBinding(null, entry, payload, 7, {
      isTrustedHostContext: () => false,
      sendFireAndForgetEval: async (_s, expr) => { evals.push(expr); },
    });
    assert.equal(blocked, undefined);
    assert.equal(evals.length, 0);

    const resp = await handleInlineDiffRpcBinding(null, entry, payload, 7, {
      isTrustedHostContext: () => true,
      sendFireAndForgetEval: async (_s, expr, ctxId) => { evals.push({ expr, ctxId }); },
    });
    assert.equal(resp?.ok, true);
    assert.equal(resp?.projects?.p1?.files, 1);
    assert.equal(evals.length, 1);
    assert.equal(evals[0].ctxId, 7);
    assert.match(evals[0].expr, /^window\.__agPrismProjectGitResolve\?\.\(42, /);
  } finally {
    fs.rmSync(repo, { recursive: true, force: true });
  }
});
