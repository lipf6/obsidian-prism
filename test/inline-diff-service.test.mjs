import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

import {
  computeLineLcsDiff,
  parseUnifiedDiffStructured,
} from '../src/daemon/inline-diff-lcs.mjs';
import { readSafeInlineDiff } from '../src/daemon/inline-diff-service.mjs';
import { checkInlineDiffPath } from '../src/daemon/inline-diff-rpc.mjs';
import { RpcDispatcher } from '../src/daemon/rpc-dispatcher.mjs';
import { INLINE_DIFF_BINDING } from '../src/daemon/constants.mjs';

const require = createRequire(import.meta.url);
const cdp = require('../cdp.js');

function makeTempDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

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

test('1. inline-diff-lcs computes line-level LCS, oldLine/newLine, stats, and isNewFile accurately', () => {
  const diff = computeLineLcsDiff('a\nb\nc\n', 'a\nb2\nc\nd\n');
  assert.deepEqual(diff.stats, { added: 2, removed: 1 });
  assert.equal(diff.isNewFile, false);
  const delLine = diff.structuredLines.find((l) => l.type === 'del');
  const addLines = diff.structuredLines.filter((l) => l.type === 'add');
  assert.deepEqual(delLine, { type: 'del', oldLine: 2, newLine: null, text: 'b' });
  assert.deepEqual(addLines[0], { type: 'add', oldLine: null, newLine: 2, text: 'b2' });
  assert.deepEqual(addLines[1], { type: 'add', oldLine: null, newLine: 4, text: 'd' });

  const allAdd = computeLineLcsDiff('', 'x\ny\n');
  assert.deepEqual(allAdd.stats, { added: 2, removed: 0 });
  assert.equal(allAdd.isNewFile, true);

  const uni = parseUnifiedDiffStructured('--- /dev/null\n+++ b/new.js\n@@ -0,0 +1,2 @@\n+const a = 1;\n+const b = 2;\n');
  assert.equal(uni.isNewFile, true);
  assert.deepEqual(uni.stats, { added: 2, removed: 0 });
  assert.deepEqual(uni.structuredLines[1], { type: 'add', oldLine: null, newLine: 1, text: 'const a = 1;' });
});

test('2. readSafeInlineDiff outputs structuredLines, stats, and isNewFile while preserving legacy fields', async (t) => {
  const repoDir = makeTempDir('prism-idiff-svc-');
  t.after(() => fs.rmSync(repoDir, { recursive: true, force: true }));
  runGit(repoDir, ['init']);
  runGit(repoDir, ['config', 'user.name', 'Prism Test']);
  runGit(repoDir, ['config', 'user.email', 'prism-test@example.invalid']);
  runGit(repoDir, ['config', 'core.autocrlf', 'false']);

  const modFile = path.join(repoDir, 'mod.js');
  const addOnlyFile = path.join(repoDir, 'add-only.js');
  const newFile = path.join(repoDir, 'brand-new.js');
  fs.writeFileSync(modFile, 'const x = 1;\nconst y = 2;\n', 'utf8');
  fs.writeFileSync(addOnlyFile, 'const k = 1;\n', 'utf8');
  runGit(repoDir, ['add', '.']);
  runGit(repoDir, ['commit', '-m', 'init']);

  fs.writeFileSync(modFile, 'const x = 10;\nconst y = 2;\n', 'utf8');
  fs.writeFileSync(addOnlyFile, 'const k = 1;\nconst m = 2;\n', 'utf8');
  fs.writeFileSync(newFile, 'export const z = 3;\n', 'utf8');

  const modRes = await readSafeInlineDiff(modFile);
  assert.equal(modRes.ok, true);
  assert.equal(modRes.isNewFile, false);
  assert.deepEqual(modRes.stats, { added: 1, removed: 1 });
  assert.ok(Array.isArray(modRes.structuredLines) && modRes.structuredLines.length > 0);
  assert.ok(modRes.structuredLines.some((l) => l.type === 'del' && l.oldLine === 1 && l.newLine === null));
  assert.ok(modRes.structuredLines.some((l) => l.type === 'add' && l.oldLine === null && l.newLine === 1));

  const addRes = await readSafeInlineDiff(addOnlyFile);
  assert.equal(addRes.ok, true);
  assert.deepEqual(addRes.stats, { added: 1, removed: 0 });
  assert.equal(addRes.isNewFile, true);

  const newRes = await readSafeInlineDiff(newFile);
  assert.equal(newRes.ok, true);
  assert.equal(newRes.mode, 'new-file');
  assert.equal(newRes.isNewFile, true);
  assert.deepEqual(newRes.stats, { added: 1, removed: 0 });
  assert.deepEqual(newRes.structuredLines, [{ type: 'add', oldLine: null, newLine: 1, text: 'export const z = 3;' }]);
});

test('3. checkInlineDiffPath & RpcDispatcher action:checkPath enforce privacy blocking without calling ls', async (t) => {
  const dir = makeTempDir('prism-idiff-chk-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const safeFile = path.join(dir, 'src', 'index.js');
  fs.mkdirSync(path.dirname(safeFile), { recursive: true });
  fs.writeFileSync(safeFile, 'console.log(1);\n', 'utf8');

  assert.deepEqual(checkInlineDiffPath({ uri: pathToFileURL(safeFile).href, workspaceRoot: dir }), {
    ok: true,
    allowed: true,
    sensitive: false,
  });

  const envCheck = checkInlineDiffPath({ path: '.env', workspaceRoot: dir });
  assert.equal(envCheck.ok, true);
  assert.equal(envCheck.allowed, false);
  assert.equal(envCheck.sensitive, true);

  const sshCheck = checkInlineDiffPath({ uri: pathToFileURL(path.join(dir, '.ssh', 'id_rsa')).href });
  assert.equal(sshCheck.allowed, false);
  assert.equal(sshCheck.sensitive, true);

  const travCheck = checkInlineDiffPath({ path: '../secret.txt', workspaceRoot: dir });
  assert.equal(travCheck.allowed, false);

  const uncCheck = checkInlineDiffPath({ uri: '\\\\evil\\share\\a.js' });
  assert.equal(uncCheck.allowed, false);

  const evals = [];
  const dispatcher = new RpcDispatcher({
    getCdp: () => ({ readConfig: () => ({ inlineDiff: 'on' }) }),
  });
  const entry = {
    sidebarHostVerified: true,
    hasFrameTree: true,
    mainFrameId: 'f-1',
    sidebarDocument: 1,
    sidebarVerifiedDocument: 1,
    sidebarHostContextId: 2,
    contextFrames: new Map([[2, { frameId: 'f-1', isDefault: true, type: 'default', docGen: 1 }]]),
    session: {
      closed: false,
      send: async (_m, params) => {
        evals.push(params.expression);
        return {};
      },
    },
  };

  const rpcRes = await dispatcher.handleBindingCall(entry, {
    name: INLINE_DIFF_BINDING,
    payload: JSON.stringify({ reqId: 12, action: 'checkPath', path: '.env', workspaceRoot: dir }),
    executionContextId: 2,
  });
  assert.equal(rpcRes.allowed, false);
  assert.equal(rpcRes.sensitive, true);
  assert.equal(evals.length, 1);
  assert.ok(evals[0].includes('window.__agPrismInlineDiffResolve?.(12,'));
});

test('4. Ch6 inlineDiff off-state is 0 B and on-state bundles shared L1 bridges', () => {
  const offCfg = { ...cdp.DEFAULT_CONFIG, inlineDiff: 'off' };
  assert.equal(cdp.shouldEnableInlineDiff(offCfg), false);
  assert.equal(cdp.buildInlineDiffInjectExpression(offCfg), '');

  const onCfg = { ...cdp.DEFAULT_CONFIG, inlineDiff: 'on' };
  const expr = cdp.buildInlineDiffInjectExpression(onCfg, { noDiskCache: true });
  assert.ok(expr.length > 0);
  assert.ok(expr.includes('__agPrismHostLsBridge'));
  assert.ok(expr.includes('__agPrismAnnotationBasket'));
});
