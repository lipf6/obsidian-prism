// Ch25 composerDrafts 域回归：关态三零、原子存储与安全边界、客户端状态机、RPC 与卸载清理
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const client = require(path.join(ROOT, 'vendor', 'composer-drafts', 'composer-drafts-client.js'));
const { PURGE_DATA_FILES } = await import('../src/platform/install-manifest.cjs');
const {
  ComposerDraftsStore,
  DRAFTS_STORE_FILENAME,
  DRAFTS_MAX_CHARS,
  DRAFTS_MAX_ENTRIES,
  DRAFTS_MAX_FILE_BYTES,
} = await import('../src/daemon/composer-drafts-store.mjs');
const { handleComposerDraftsBinding } = await import('../src/daemon/composer-drafts-rpc.mjs');
const { ChannelOrchestrator } = await import('../src/daemon/channel-orchestrator.mjs');
const { handleDockActions } = await import('../src/daemon/prism-dock-actions.mjs');

function makeTmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function readRaw(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

async function canSymlink(dir) {
  const target = path.join(dir, 'symlink-target.txt');
  const link = path.join(dir, 'symlink-probe.txt');
  try {
    fs.writeFileSync(target, 'x', 'utf8');
    fs.symlinkSync(target, link, 'file');
    fs.unlinkSync(link);
    fs.unlinkSync(target);
    return true;
  } catch {
    try { fs.unlinkSync(target); } catch {}
    return false;
  }
}

test('safe drafts preserve unreadable data and merge pending changes after recovery', async (t) => {
  const dir = makeTmpDir('prism-draft-read-');
  const filePath = path.join(dir, DRAFTS_STORE_FILENAME);
  const store = new ComposerDraftsStore({ filePath });
  t.after(() => { store.dispose({ flush: false }); fs.rmSync(dir, { recursive: true, force: true }); });
  store.upsert('c:a', 'old');
  const original = fs.readFileSync(filePath, 'utf8');
  await store.upsertAsync('c:b', 'new');
  const read = fs.promises.readFile;
  const mock = t.mock.method(fs.promises, 'readFile', async (p, ...args) => {
    if (p === filePath) throw new Error('EIO');
    return read(p, ...args);
  });
  await assert.rejects(store.flush(), /EIO/);
  mock.mock.restore();
  assert.equal(fs.readFileSync(filePath, 'utf8'), original);
  await store.flush();
  assert.equal(readRaw(filePath).entries['c:a'].text, 'old');
  assert.equal(readRaw(filePath).entries['c:b'].text, 'new');
  for (const bad of ['{', '{}', '{"entries":[]}', '{"version":2,"entries":{}}']) {
    fs.writeFileSync(filePath, bad);
    assert.throws(() => store.upsert('c:c', 'other'));
    await assert.rejects(new ComposerDraftsStore({ filePath }).upsertAsync('c:c', 'other'));
    assert.equal(fs.readFileSync(filePath, 'utf8'), bad);
  }
});

test('1. Off-state is strictly three-zero and Ch25 registers in CHANNEL_REGISTRY', () => {
  const offCfg = { ...cdp.DEFAULT_CONFIG, composerDrafts: 'off' };
  assert.equal(cdp.shouldEnableComposerDrafts(offCfg), false);
  assert.equal(cdp.buildComposerDraftsChannel(offCfg), '');
  assert.equal(cdp.CHANNEL_REGISTRY.length, 31);
  const offRow = cdp.getChannelBudgetReport(offCfg, { noDiskCache: true }).channels.find((c) => c.id === 'composerDrafts');
  assert.ok(offRow);
  assert.equal(offRow.enabled, false);
  assert.equal(offRow.bytes, 0);

  const onCfg = { ...cdp.DEFAULT_CONFIG, composerDrafts: 'on' };
  assert.equal(cdp.shouldEnableComposerDrafts(onCfg), true);
  const expr = cdp.buildComposerDraftsChannel(onCfg, { noDiskCache: true });
  const bytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(bytes > 0 && bytes <= 36864, `Ch25 build must fit budget, got ${bytes} B`);
  assert.ok(expr.includes('__agPrismComposerDrafts'));
});

test('2. ComposerDraftsStore: atomic 0o600 write, prototype-pollution filtering, symlink rejection and purge', async (t) => {
  const dir = makeTmpDir('prism-drafts-store-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, DRAFTS_STORE_FILENAME);
  const store = new ComposerDraftsStore({ filePath: file });

  store.upsert('c:1', 'hello', 1000);
  const raw = readRaw(file);
  assert.equal(raw.version, 1);
  assert.equal(raw.entries['c:1'].text, 'hello');
  assert.equal(raw.entries['c:1'].updatedAt, 1000);
  if (process.platform !== 'win32') {
    assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  }

  // 原型污染键在读取时被完全过滤，且不会污染 Object.prototype
  fs.writeFileSync(file, JSON.stringify({
    version: 1,
    entries: {
      __proto__: { text: 'evil', updatedAt: 1 },
      constructor: { text: 'evil', updatedAt: 1 },
      prototype: { text: 'evil', updatedAt: 1 },
      'c:1': { text: 'safe', updatedAt: 2 },
    },
  }), 'utf8');
  const loaded = store.load('c:1');
  assert.equal(loaded.text, 'safe');
  assert.equal(Object.prototype.hasOwnProperty.call(store.entries, '__proto__'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(store.entries, 'constructor'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(store.entries, 'prototype'), false);
  assert.equal({}.text, undefined);

  assert.deepEqual(store.upsert('', 'x'), { ok: false, error: 'invalid_scope_key' });
  assert.deepEqual(store.load('bad key with spaces'), { ok: false, error: 'invalid_scope_key', text: '', found: false });
});

test('3. ComposerDraftsStore truncates > 32768 chars and evicts oldest beyond 80 entries / 1 MiB', async (t) => {
  const dir = makeTmpDir('prism-drafts-limits-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ComposerDraftsStore({ filePath: path.join(dir, DRAFTS_STORE_FILENAME) });

  store.upsert('c:big', 'x'.repeat(40000), 1);
  assert.equal(store.load('c:big').text.length, DRAFTS_MAX_CHARS);

  for (let i = 0; i < 90; i++) store.upsert(`c:${i}`, `draft-${i}`, 1000 + i);
  const raw = readRaw(path.join(dir, DRAFTS_STORE_FILENAME));
  const keys = Object.keys(raw.entries);
  assert.ok(keys.length <= DRAFTS_MAX_ENTRIES, `entries must stay <= ${DRAFTS_MAX_ENTRIES}`);
  assert.equal(keys.length, DRAFTS_MAX_ENTRIES);
  assert.equal(Object.prototype.hasOwnProperty.call(raw.entries, 'c:0'), false, 'oldest entry must be evicted first');
  assert.ok(Object.prototype.hasOwnProperty.call(raw.entries, 'c:89'), 'newest entry must be kept');

  const sizeDir = makeTmpDir('prism-drafts-bytes-');
  t.after(() => fs.rmSync(sizeDir, { recursive: true, force: true }));
  const file2 = path.join(sizeDir, DRAFTS_STORE_FILENAME);
  const store2 = new ComposerDraftsStore({ filePath: file2 });
  for (let i = 0; i < 45; i++) store2.upsert(`c:${i}`, 'y'.repeat(DRAFTS_MAX_CHARS), 2000 + i);
  assert.ok(fs.statSync(file2).size <= DRAFTS_MAX_FILE_BYTES, 'serialized file must stay <= 1 MiB');
  const raw2 = readRaw(file2);
  assert.ok(Object.keys(raw2.entries).length <= DRAFTS_MAX_ENTRIES);
});

test('4. Multi-window writes merge on disk instead of clobbering other scope keys', async (t) => {
  const dir = makeTmpDir('prism-drafts-multi-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, DRAFTS_STORE_FILENAME);
  const winA = new ComposerDraftsStore({ filePath: file });
  const winB = new ComposerDraftsStore({ filePath: file });

  winA.upsert('c:1', 'typed in A', 100);
  winB.upsert('home:projA', 'typed in B', 200);

  assert.equal(new ComposerDraftsStore({ filePath: file }).load('c:1').text, 'typed in A');
  assert.equal(winA.load('home:projA').text, 'typed in B');
  assert.equal(winB.load('c:1').text, 'typed in A');

  winB.delete('c:1');
  assert.equal(new ComposerDraftsStore({ filePath: file }).load('home:projA').text, 'typed in B');
});

test('5. Symlink attacks are refused on read, write and purge without following links', async (t) => {
  const dir = makeTmpDir('prism-drafts-link-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  if (!(await canSymlink(dir))) {
    t.skip('symlink creation not permitted on this platform');
    return;
  }
  const target = path.join(dir, 'target.json');
  fs.writeFileSync(target, JSON.stringify({ version: 1, entries: {} }), 'utf8');
  const link = path.join(dir, DRAFTS_STORE_FILENAME);
  fs.symlinkSync(target, link, 'file');
  const store = new ComposerDraftsStore({ filePath: link });

  assert.throws(() => store.load('c:1'), /symbolic link|non-regular/i);
  assert.throws(() => store.upsert('c:1', 'x'), /symbolic link|non-regular/i);
  assert.throws(() => store.purgeDraftsSync(), /symbolic link|non-regular/i);
  assert.equal(fs.existsSync(target), true, 'symlink target must never be deleted');

  const dirLink = path.join(dir, 'linked-dir');
  fs.mkdirSync(path.join(dir, 'real-dir'));
  fs.symlinkSync(path.join(dir, 'real-dir'), dirLink, 'dir');
  const nested = new ComposerDraftsStore({ filePath: path.join(dirLink, DRAFTS_STORE_FILENAME) });
  assert.throws(() => nested.upsert('c:1', 'x'), /symbolic link|non-directory/i);
});

test('6. Client ignores /btw panels, dialogs and unstable scope keys', async () => {
  const env = createFakeEnv({ excludedEditor: true });
  const runtime = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
  assert.equal(env.actions.length, 0, 'excluded /btw editor must never be read');

  const env2 = createFakeEnv({ pathname: '/home', search: '' });
  const runtime2 = client.createRuntime({ window: env2.win, document: env2.doc, call: env2.call, config: { composerDrafts: 'on' } });
  assert.equal(client.resolveDraftScopeKey(env2.doc, env2.win, env2.root, env2.editor), '');
  env2.typeInto('orphan text');
  await wait(320);
  assert.equal(env2.actions.filter((a) => a.action === 'drafts-upsert').length, 0, 'no stable scopeKey must not persist');

  runtime.destroy();
  runtime2.destroy();
});

test('7. Client debounces upsert/delete, flushes on submit, and discards late loads', async () => {
  const env = createFakeEnv({ pathname: '/c/abc' });
  const origPush = env.win.history.pushState;
  const runtime = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
  await flushMicrotasks();
  const initialLoad = env.takeLoad('c:abc');
  assert.ok(initialLoad, 'initial drafts-load fires for resolved scope');
  initialLoad.resolve({ ok: true, text: '', found: false });
  await flushMicrotasks();

  env.typeInto('hello composer');
  await wait(320);
  const upsert = env.actions.filter((a) => a.action === 'drafts-upsert').pop();
  assert.ok(upsert, 'input debounce must send drafts-upsert');
  assert.equal(upsert.payload.scopeKey, 'c:abc');
  assert.equal(upsert.payload.text, 'hello composer');

  env.typeInto('');
  await wait(320);
  const del = env.actions.filter((a) => a.action === 'drafts-delete').pop();
  assert.ok(del, 'clearing the editor must send drafts-delete');
  assert.equal(del.payload.scopeKey, 'c:abc');

  // P1-3: preventDefault / isComposing 绝不误删草稿
  env.typeInto('send me');
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Enter', shiftKey: false, defaultPrevented: true, target: env.editor }));
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Enter', shiftKey: false, isComposing: true, target: env.editor }));
  await flushMicrotasks();
  await wait(50);
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 1, 'preventDefault or composing Enter must NOT delete draft');

  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Enter', shiftKey: false, target: env.editor }));
  env.editor.value = '';
  await flushMicrotasks();
  await wait(50);
  const submitDel = env.actions.filter((a) => a.action === 'drafts-delete').pop();
  assert.equal(submitDel.payload.scopeKey, 'c:abc', 'confirmed Enter submit + cleared editor must delete the draft');

  // 迟到的 drafts-load 在已切换 scope 后必须丢弃（不覆盖新会话输入框）
  env.editor.value = '';
  env.win.location.pathname = '/c/abc2';
  runtime.refreshTarget();
  await flushMicrotasks();
  const staleLoad = env.takeLoad('c:abc2');
  env.win.location.pathname = '/c/xyz';
  runtime.refreshTarget();
  await flushMicrotasks();
  const nextLoad = env.takeLoad('c:xyz');
  assert.ok(staleLoad, 'first conversation switch must trigger drafts-load');
  assert.ok(nextLoad, 'second conversation switch must trigger drafts-load for the new conversation');
  staleLoad.resolve({ ok: true, text: 'STALE DRAFT' });
  await flushMicrotasks();
  assert.equal(env.editor.value, '', 'late load after scope switch must not overwrite the editor');

  // 用户已键入时，迟到的加载同样不得覆盖
  env.editor.value = 'user typed';
  nextLoad.resolve({ ok: true, text: 'STALE AGAIN' });
  await flushMicrotasks();
  assert.equal(env.editor.value, 'user typed');

  // P1-1 / P1-5: 防抖尚未触发时快速切对话且 React 清空同一 editor：旧会话必须提交冻结快照 c:xyz，绝不误用新 URL c:next-conv
  env.typeInto('pending before fast switch');
  env.win.location.pathname = '/c/next-conv';
  env.editor.value = '';
  runtime.refreshTarget();
  await flushMicrotasks();
  const flushedPrev = env.actions.filter((a) => a.action === 'drafts-upsert' && a.payload.scopeKey === 'c:xyz').pop();
  assert.ok(flushedPrev && flushedPrev.payload.text === 'pending before fast switch', 'fast scope switch must flush frozen previous draft under old scopeKey');
  assert.equal(env.actions.some((a) => a.action === 'drafts-upsert' && a.payload.scopeKey === 'c:next-conv'), false, 'new scope must not receive old draft');

  // 首页 ?project= 推导 home:<id>
  env.win.location.pathname = '/';
  env.win.location.search = '?project=ws-alpha';
  assert.equal(client.resolveDraftScopeKey(env.doc, env.win, env.root, env.editor), 'home:ws-alpha');

  runtime.destroy();
  assert.equal(runtime.getDebugState().destroyed, true);
  assert.equal(env.win.history.pushState, origPush, 'destroy must restore history.pushState hooks');
  env.typeInto('after destroy');
  await wait(320);
  const before = env.actions.length;
  env.editor.dispatchEvent(fakeEvent('input', { target: env.editor }));
  await wait(320);
  assert.equal(env.actions.length, before, 'destroy must unbind all listeners');
});

test('7b. P1-2/P1-4/P1-6/P1-8/P2-B: split-pane isolation, untouched blur safety, multiline & focus preservation, retryPendingLoad and RPC retry', async () => {
  // P1-4: 未加载完成或未编辑的空框 blur / pagehide 绝不发 delete
  {
    const env = createFakeEnv({ pathname: '/c/clean-box' });
    const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
    await flushMicrotasks();
    env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
    env.win.dispatchEvent('pagehide');
    await flushMicrotasks();
    assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 0, 'untouched empty box must never emit drafts-delete');
    rt.destroy();
  }

  // P1-2: 分屏多输入框按局部 pane cascadeId 隔离；无局部 ID 时绝不用 URL 兜底
  {
    const docHandlers = new Map();
    const winHandlers = new Map();
    const mkBox = (cid) => {
      const edH = new Map();
      const pane = {
        closest: () => null,
        getAttribute: (k) => (k === 'data-cascade-id' ? cid : null),
        querySelectorAll: () => [],
      };
      const ed = {
        tagName: 'TEXTAREA',
        value: '',
        hidden: false,
        isConnected: true,
        style: {},
        closest: (sel) => (String(sel).includes('conversation-view') ? pane : null),
        getAttribute: () => null,
        contains: (n) => n === ed,
        addEventListener(t, fn) { (edH.get(t) || edH.set(t, []).get(t)).push(fn); },
        removeEventListener(t, fn) { const a = edH.get(t) || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
        dispatchEvent(ev) { for (const fn of [...(edH.get(ev.type) || [])]) fn(ev); return true; },
      };
      const box = {
        tagName: 'DIV',
        hidden: false,
        isConnected: true,
        style: {},
        closest: (sel) => (String(sel).includes('conversation-view') ? pane : null),
        getAttribute: () => null,
        querySelectorAll: () => [ed],
        addEventListener() {},
        removeEventListener() {},
      };
      return { box, ed };
    };
    const p1 = mkBox('pane-1');
    const p2 = mkBox('pane-2');
    const pAmbiguous = mkBox('');
    const doc = {
      hidden: false,
      visibilityState: 'visible',
      documentElement: { isConnected: true },
      addEventListener(t, fn) { (docHandlers.get(t) || docHandlers.set(t, []).get(t)).push(fn); },
      removeEventListener() {},
      querySelectorAll: (sel) => (String(sel).includes('agent-input-box') ? [p1.box, p2.box, pAmbiguous.box] : []),
      querySelector: () => null,
    };
    const win = {
      location: { pathname: '/c/url-only', search: '', hash: '' },
      document: doc,
      history: { pushState() {}, replaceState() {} },
      Event: function E(t, i) { return fakeEvent(t, i || {}); },
      addEventListener(t, fn) { (winHandlers.get(t) || winHandlers.set(t, []).get(t)).push(fn); },
      removeEventListener() {},
    };
    const calls = [];
    const rt = client.createRuntime({
      window: win,
      document: doc,
      call: (action, payload) => { calls.push({ action, payload }); return Promise.resolve({ ok: true, text: '' }); },
      config: { composerDrafts: 'on' },
    });
    await flushMicrotasks();
    const loads = calls.filter((c) => c.action === 'drafts-load').map((c) => c.payload.scopeKey);
    assert.deepEqual(loads, ['c:pane-1', 'c:pane-2'], 'split panes must resolve independent cascadeIds and skip ambiguous box');
    p2.ed.value = 'in pane 2';
    p2.ed.dispatchEvent(fakeEvent('input', { target: p2.ed }));
    p2.ed.dispatchEvent(fakeEvent('blur', { target: p2.ed }));
    await flushMicrotasks();
    const up = calls.find((c) => c.action === 'drafts-upsert');
    assert.equal(up?.payload?.scopeKey, 'c:pane-2');
    assert.equal(up?.payload?.text, 'in pane 2');
    rt.destroy();
  }

  // P1-6 & P1-8 & P2-B: contenteditable 多行保留、不抢焦点、失败后 retryPendingLoad 重试以及 RPC 失败保留 dirty 重试
  {
    const otherFocused = { focusCalls: 0, focus() { this.focusCalls += 1; } };
    const mkLine = (txt) => ({
      nodeType: 1,
      tagName: 'P',
      childNodes: txt === '' ? [{ nodeType: 1, tagName: 'BR', childNodes: [] }] : [{ nodeType: 3, textContent: txt }],
    });
    const ceEd = {
      tagName: 'DIV',
      hidden: false,
      isConnected: true,
      style: {},
      childNodes: [mkLine('line 1'), mkLine(''), mkLine('line 3')],
      textContent: 'line 1line 3',
      firstChild: null,
      closest: () => null,
      getAttribute: () => null,
      contains: () => false,
      appendChild(n) { this.childNodes.push(n); this.firstChild = this.childNodes[0] || null; return n; },
      removeChild(n) { const i = this.childNodes.indexOf(n); if (i >= 0) this.childNodes.splice(i, 1); this.firstChild = this.childNodes[0] || null; return n; },
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent() { return true; },
      focus() { throw new Error('must not steal focus when another element is active'); },
    };
    ceEd.firstChild = ceEd.childNodes[0];
    assert.equal(client.readEditorPlainText(ceEd), 'line 1\n\nline 3');

    const fakeDoc = {
      activeElement: otherFocused,
      body: {},
      documentElement: {},
      createElement: (tag) => ({ nodeType: 1, tagName: tag.toUpperCase(), childNodes: [], appendChild(n) { this.childNodes.push(n); return n; } }),
      createTextNode: (t) => ({ nodeType: 3, textContent: t }),
      execCommand: () => { throw new Error('must not invoke execCommand when another element is focused'); },
    };
    ceEd.childNodes = [];
    ceEd.firstChild = null;
    assert.equal(client.writeEditorPlainText({}, fakeDoc, ceEd, 'row A\n\nrow C'), true);
    assert.equal(client.readEditorPlainText(ceEd), 'row A\n\nrow C');
    assert.equal(fakeDoc.activeElement, otherFocused);

    // P1-8 + P2-B: 首笔 load 被拒绝后保留 failed 状态，retryPendingLoad 成功恢复；保存失败后保留 dirty 并于下次 blur 重试成功
    const env = createFakeEnv({ pathname: '/c/retry-scope' });
    let failLoad = true;
    let failUpsert = true;
    const rt = client.createRuntime({
      window: env.win,
      document: env.doc,
      call: (action, payload) => {
        env.actions.push({ action, payload });
        if (action === 'drafts-load') {
          if (failLoad) return Promise.resolve({ ok: false, error: 'untrusted' });
          return Promise.resolve({ ok: true, text: 'recovered draft' });
        }
        if (action === 'drafts-upsert' && failUpsert) {
          return Promise.resolve({ ok: false, error: 'transient_io' });
        }
        return Promise.resolve({ ok: true });
      },
      config: { composerDrafts: 'on' },
    });
    await flushMicrotasks();
    assert.equal(env.editor.value, '', 'failed initial load leaves editor empty');
    failLoad = false;
    rt.retryPendingLoad();
    await flushMicrotasks();
    assert.equal(env.editor.value, 'recovered draft', 'retryPendingLoad recovers draft after trust succeeds');

    env.typeInto('unsaved edit');
    env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
    await flushMicrotasks();
    const upCallsBefore = env.actions.filter((a) => a.action === 'drafts-upsert').length;
    assert.equal(upCallsBefore, 1);
    failUpsert = false;
    env.win.dispatchEvent('pagehide');
    await flushMicrotasks();
    const upCallsAfter = env.actions.filter((a) => a.action === 'drafts-upsert').length;
    assert.equal(upCallsAfter, 2, 'failed upsert keeps dirty snapshot for retry on next lifecycle flush');
    rt.destroy();
  }
});

test('8. RPC handler validates host context, disabled state, safe JSON reply and store actions', async (t) => {
  const dir = makeTmpDir('prism-drafts-rpc-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ComposerDraftsStore({ filePath: path.join(dir, DRAFTS_STORE_FILENAME) });
  const evals = [];
  const helpers = {
    isTrustedHostContext: (_entry, _ctxId, _docGen, opts) => !opts?.stopped,
    resolveTrustedBroadcastContextId: () => ({ ok: false }),
    sendFireAndForgetEval: async (_session, expr) => { evals.push(expr); },
  };
  let enabled = true;
  const rpc = {
    getCdp: () => ({
      readConfig: () => ({ composerDrafts: enabled ? 'on' : 'off' }),
      shouldEnableComposerDrafts: (cfg) => cfg.composerDrafts === 'on',
    }),
    channelOrchestrator: { ensureComposerDraftsStore: () => store },
  };
  const entry = { session: {}, contextFrames: new Map(), sidebarDocument: 1 };

  const payload = JSON.stringify({ id: 7, action: 'drafts-upsert', payload: { scopeKey: 'c:1', text: '</script><b>x</b>' } });
  const res = await handleComposerDraftsBinding(rpc, entry, payload, undefined, helpers);
  assert.equal(res.ok, true);
  assert.equal(store.load('c:1').text, '</script><b>x</b>');
  assert.equal(evals.length, 1);
  assert.ok(evals[0].includes('__agPrismComposerDraftsResolve(7'));
  assert.equal(evals[0].includes('</script>'), false, 'reply must serialize unsafe characters without raw script tags');

  const load = await handleComposerDraftsBinding(
    rpc, entry, JSON.stringify({ id: 8, action: 'drafts-load', payload: { scopeKey: 'c:1' } }), undefined, helpers
  );
  assert.equal(load.text, '</script><b>x</b>');

  enabled = false;
  const disabled = await handleComposerDraftsBinding(
    rpc, entry, JSON.stringify({ id: 9, action: 'drafts-load', payload: { scopeKey: 'c:1' } }), undefined, helpers
  );
  assert.deepEqual(disabled, { ok: false, error: 'composer_drafts_disabled' });

  const untrusted = handleComposerDraftsBinding(
    { ...rpc, getCdp: () => ({ readConfig: () => ({ composerDrafts: 'on' }) }) },
    entry,
    JSON.stringify({ id: 10, action: 'drafts-load', payload: { scopeKey: 'c:1' } }),
    undefined,
    { ...helpers, isTrustedHostContext: () => false }
  );
  await untrusted;
  assert.equal(evals.length, 3, 'untrusted contexts must not receive any reply');

  enabled = true;
  const stoppedEntry = { session: {}, contextFrames: new Map(), sidebarDocument: 1 };
  await handleComposerDraftsBinding(
    { ...rpc, channelOrchestrator: { ...rpc.channelOrchestrator, services: { _composerDraftsStopped: true } } },
    stoppedEntry,
    JSON.stringify({ id: 12, action: 'drafts-load', payload: { scopeKey: 'c:1' } }),
    undefined,
    helpers
  );
  assert.equal(evals.length, 3, 'stopped _composerDraftsStopped must reject RPC without eval reply');

  const unknown = await handleComposerDraftsBinding(
    rpc, entry, JSON.stringify({ id: 11, action: 'drafts-hack', payload: {} }), undefined, helpers
  );
  assert.equal(unknown.ok, false);

  // P2: % in URL-encoded scopeKey must work identically across upsert and load
  const pctUpsert = await handleComposerDraftsBinding(
    rpc, entry, JSON.stringify({ id: 81, action: 'drafts-upsert', payload: { scopeKey: 'home:proj%20alpha', text: 'pct draft', updatedAt: 42 } }), undefined, helpers
  );
  assert.equal(pctUpsert.ok, true);
  const pctLoad = await handleComposerDraftsBinding(
    rpc, entry, JSON.stringify({ id: 82, action: 'drafts-load', payload: { scopeKey: 'home:proj%20alpha' } }), undefined, helpers
  );
  assert.equal(pctLoad.found, true);
  assert.equal(pctLoad.text, 'pct draft');
});

test('9. Turning composerDrafts off purges the persisted drafts file and uninstall whitelist includes it', async (t) => {
  const dir = makeTmpDir('prism-drafts-purge-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, DRAFTS_STORE_FILENAME);
  const store = new ComposerDraftsStore({ filePath: file });
  store.upsert('c:1', 'pending draft', 1);
  assert.equal(fs.existsSync(file), true);

  const cfg = { ...cdp.DEFAULT_CONFIG, composerDrafts: 'on' };
  const orch = new ChannelOrchestrator({
    rootDir: dir,
    sessionRegistry: { sessions: new Map() },
    composerDraftsStore: store,
    getCdp: () => ({
      readConfig: () => cfg,
      validateConfigEntry: () => true,
      reconcileConfigAliases: (v) => v,
      invalidateConfigCache: () => {},
    }),
  });
  const res = orch.updateConfigBatchWithResult({ composerDrafts: 'off' });
  assert.equal(res.ok, true);
  assert.equal(fs.existsSync(file), false, 'opting out must purge obsidian-prism-drafts.json');
  assert.equal(orch._composerDraftsStore, null, 'off-state must not retain resident store instance');

  // P1-8: builders-ch25 复用分支调用 existing.retryPendingLoad()
  const ch25Expr = cdp.buildComposerDraftsChannel({ ...cdp.DEFAULT_CONFIG, composerDrafts: 'on' }, { noDiskCache: true });
  assert.ok(ch25Expr.includes('retryPendingLoad'), 'Ch25 runtime wrapper reuse branch must invoke retryPendingLoad');

  // P1-7: module-disable / config-reset / config-import / snapshot-restore 多入口切回 off 均统一 purge
  const { createSnapshot } = await import('../src/daemon/config-snapshot-service.mjs');
  for (const [label, runAction] of [
    ['module-disable', async (ctx) => handleDockActions('module-disable', { id: 'composerDrafts' }, ctx)],
    ['config-reset', async (ctx) => handleDockActions('config-reset', {}, ctx)],
    ['config-import', async (ctx) => handleDockActions('config-import', { config: { composerDrafts: 'off' } }, ctx)],
    ['snapshot-restore', async (ctx) => {
      const snap = createSnapshot(dir, 'manual', { ...cdp.DEFAULT_CONFIG, composerDrafts: 'off' });
      return handleDockActions('snapshot-restore', { id: snap.id }, ctx);
    }],
  ]) {
    store.upsert('c:retest', `draft-${label}`, 10);
    assert.equal(fs.existsSync(file), true);
    let liveCfg = { ...cdp.DEFAULT_CONFIG, composerDrafts: 'on' };
    const cfgFile = path.join(dir, 'config.json');
    fs.writeFileSync(cfgFile, JSON.stringify(liveCfg), 'utf8');
    const env = {
      baseDir: dir,
      configDir: dir,
      readConfig: () => liveCfg,
      markConfig: (c) => { liveCfg = c; },
      refresh: async () => true,
      getDlcService: () => ({ discoverDlcPacks: () => ({ installed: [] }) }),
      ctx: {
        writeConfig: (c) => { liveCfg = c; fs.writeFileSync(cfgFile, JSON.stringify(c), 'utf8'); },
        composerDraftsFile: file,
        composerDraftsStore: store,
      },
    };
    const r = await runAction(env);
    assert.equal(r.ok, true, `${label} must succeed`);
    assert.equal(fs.existsSync(file), false, `${label} turning composerDrafts off must purge drafts file`);
  }

  // Oversized stores require an explicit reset. Ordinary edits must not erase the old file.
  const oversizeDir = makeTmpDir('prism-drafts-oversize-');
  t.after(() => fs.rmSync(oversizeDir, { recursive: true, force: true }));
  const oversizeFile = path.join(oversizeDir, DRAFTS_STORE_FILENAME);
  fs.writeFileSync(oversizeFile, 'x'.repeat(DRAFTS_MAX_FILE_BYTES + 2048), 'utf8');
  const recoverStore = new ComposerDraftsStore({ filePath: oversizeFile });
  assert.throws(() => recoverStore.upsert('c:recovered', 'fresh draft', 500), /too large/);
  assert.equal(fs.statSync(oversizeFile).size, DRAFTS_MAX_FILE_BYTES + 2048);
  recoverStore.clear();
  const rec = recoverStore.upsert('c:recovered', 'fresh draft', 500);
  assert.equal(rec.ok, true);
  assert.equal(recoverStore.load('c:recovered').text, 'fresh draft');
  assert.ok(fs.statSync(oversizeFile).size <= DRAFTS_MAX_FILE_BYTES);

  assert.ok(PURGE_DATA_FILES.includes('obsidian-prism-drafts.json'));
  for (const purgeList of [cdp.PURGE_DATA_FILES]) {
    assert.ok(purgeList.includes('obsidian-prism-drafts.json'));
  }
});

test('10. Codex P1/P2 regression: stale in-flight load aborted after route change & outer history wrapper preserved', async () => {
  const env = createFakeEnv({ pathname: '/c/session-a' });
  let outerWrapperCalled = 0;
  const origPush = env.win.history.pushState;
  const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
  const ch25Push = env.win.history.pushState;
  env.win.history.pushState = function outerHistoryWrapper() {
    outerWrapperCalled += 1;
    return ch25Push.apply(this, arguments);
  };

  const loadA = env.takeLoad('c:session-a');
  assert.ok(loadA);
  // Switch route while session A load is still in-flight (reusing the same empty editor node)
  env.win.location.pathname = '/c/session-b';
  env.win.history.pushState({}, '', '/c/session-b');
  loadA.resolve({ ok: true, text: 'STALE SESSION A DRAFT' });
  await flushMicrotasks();

  assert.equal(env.editor.value, '', 'stale session A draft must NOT fill session B editor');
  const loadB = env.takeLoad('c:session-b');
  assert.ok(loadB, 'rebound session B must trigger its own drafts-load');
  loadB.resolve({ ok: true, text: 'session B draft' });
  await flushMicrotasks();
  assert.equal(env.editor.value, 'session B draft');

  // Stopping Ch25 must not clobber outer history wrapper installed after Ch25
  rt.destroy();
  env.win.history.pushState({}, '', '/c/session-c');
  assert.equal(outerWrapperCalled, 2, 'Ch25 destroy() must preserve outer history wrapper');
  assert.notEqual(env.win.history.pushState, origPush);
});

test('11. Pre-beta5 P2 regression: ordinary DOM childList mutations do not abort in-flight drafts-load', async () => {
  const env = createFakeEnv({ pathname: '/c/stream-chat' });
  let domSubCb = null;
  env.win.__agPrismDomBus = {
    subscribe(_name, cb) {
      domSubCb = cb;
      return () => { domSubCb = null; };
    },
  };
  const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
  assert.equal(typeof domSubCb, 'function', 'domBus subscription must be active');
  const firstLoad = env.takeLoad('c:stream-chat');
  assert.ok(firstLoad, 'initial drafts-load must be issued');

  // Simulate ordinary childList mutation while URL & scopeKey stay unchanged
  domSubCb();
  await wait(45);
  firstLoad.resolve({ ok: true, text: 'survives dom childList', found: true });
  await flushMicrotasks();

  assert.equal(env.editor.value, 'survives dom childList', 'ordinary childList must not bump routeEpoch or drop in-flight draft load');
  rt.destroy();
});

// ---------- fake DOM / bridge ----------

function wait(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function flushMicrotasks() {
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
}

function fakeEvent(type, props = {}) {
  return {
    type,
    bubbles: true,
    composedPath: () => [props.target],
    preventDefault() {},
    stopPropagation() {},
    ...props,
  };
}

function createFakeEnv({ pathname = '/c/abc', search = '', hash = '', excludedEditor = false } = {}) {
  const actions = [];
  const loads = [];
  const winHandlers = new Map();
  const docHandlers = new Map();
  const editorHandlers = new Map();
  const rootHandlers = new Map();

  const excludedNode = { isExcluded: true };
  const editor = {
    tagName: 'TEXTAREA',
    value: '',
    hidden: false,
    isConnected: true,
    style: {},
    selectionStart: 0,
    selectionEnd: 0,
    closest: (sel) => (excludedEditor && String(sel).includes('side-question-panel') ? excludedNode : null),
    getAttribute: () => null,
    setAttribute: () => {},
    contains: (n) => n === editor,
    addEventListener(type, fn) { (editorHandlers.get(type) || editorHandlers.set(type, []).get(type)).push(fn); },
    removeEventListener(type, fn) {
      const arr = editorHandlers.get(type) || [];
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchEvent(ev) {
      for (const fn of [...(editorHandlers.get(ev.type) || [])]) fn(ev);
      return true;
    },
  };

  const root = {
    tagName: 'DIV',
    hidden: false,
    isConnected: true,
    style: {},
    closest: () => null,
    getAttribute: () => null,
    contains: (n) => n === editor,
    querySelectorAll: (sel) => (String(sel).includes('textarea') || String(sel).includes('contenteditable') ? (excludedEditor ? [] : [editor]) : []),
    addEventListener(type, fn) { (rootHandlers.get(type) || rootHandlers.set(type, []).get(type)).push(fn); },
    removeEventListener(type, fn) {
      const arr = rootHandlers.get(type) || [];
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchEvent: () => true,
  };

  const doc = {
    hidden: false,
    visibilityState: 'visible',
    documentElement: { isConnected: true },
    addEventListener(type, fn) { (docHandlers.get(type) || docHandlers.set(type, []).get(type)).push(fn); },
    removeEventListener(type, fn) {
      const arr = docHandlers.get(type) || [];
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    querySelectorAll: (sel) => (String(sel).includes('agent-input-box') || String(sel).includes('agentSidePanelInputBox') ? [root] : []),
    querySelector: () => null,
  };

  const location = { pathname, search, hash };
  const win = {
    location,
    document: doc,
    Event: function FakeEvent(type, init) { return fakeEvent(type, init || {}); },
    InputEvent: function FakeInputEvent(type, init) { return fakeEvent(type, init || {}); },
    MutationObserver: null,
    history: { pushState() {}, replaceState() {} },
    addEventListener(type, fn) { (winHandlers.get(type) || winHandlers.set(type, []).get(type)).push(fn); },
    removeEventListener(type, fn) {
      const arr = winHandlers.get(type) || [];
      const i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    },
    dispatchEvent(typeOrEv) {
      const type = typeof typeOrEv === 'string' ? typeOrEv : typeOrEv.type;
      for (const fn of [...(winHandlers.get(type) || [])]) fn(typeof typeOrEv === 'string' ? fakeEvent(type) : typeOrEv);
      return true;
    },
  };
  Object.defineProperty(win, 'document', { value: doc, enumerable: true });

  const call = (action, payload) => {
    actions.push({ action, payload });
    if (action === 'drafts-load') {
      return new Promise((resolve) => { loads.push({ scopeKey: payload.scopeKey, resolve }); });
    }
    return Promise.resolve({ ok: true });
  };

  return {
    win,
    doc,
    root,
    editor,
    actions,
    call,
    takeLoad(scopeKey) {
      const idx = loads.findIndex((l) => l.scopeKey === scopeKey && !l.taken);
      if (idx < 0) return null;
      loads[idx].taken = true;
      return loads[idx];
    },
    typeInto(text) {
      editor.value = text;
      editor.dispatchEvent(fakeEvent('input', { target: editor }));
    },
  };
}

test('12. Issue #260 (1) & Codex P1-3: capture Enter/submit + home->c deletes home scope only when cleared, preserving unsubmitted/rejected home draft', async () => {
  const env = createFakeEnv({ pathname: '/home', search: '?project=ws-home' });
  const docKeyCapture = [];
  const docSubmitCapture = [];
  const captureDoc = {
    ...env.doc,
    addEventListener(type, fn, cap) {
      env.doc.addEventListener(type, fn, cap);
      if (cap && type === 'keydown') docKeyCapture.push(fn);
      if (cap && type === 'submit') docSubmitCapture.push(fn);
    },
  };
  const rt = client.createRuntime({ window: env.win, document: captureDoc, call: env.call, config: { composerDrafts: 'on' } });
  await flushMicrotasks();
  env.takeLoad('home:ws-home')?.resolve({ ok: true, text: '', found: false });
  await flushMicrotasks();

  env.typeInto('launch prompt on home');
  assert.ok(docKeyCapture.length > 0, 'must register capture keydown on document');
  assert.ok(docSubmitCapture.length > 0, 'must register capture submit on document');
  const enterEv = fakeEvent('keydown', { key: 'Enter', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, defaultPrevented: true, target: env.editor });
  for (const fn of docKeyCapture) fn(enterEv);
  // Confirmed submit clears editor during home->c redirect
  env.editor.value = '';
  env.win.location.pathname = '/c/new-chat';
  env.win.location.search = '';
  rt.refreshTarget();
  await flushMicrotasks();
  await wait(45);

  const upsertsForHome = env.actions.filter((a) => a.action === 'drafts-upsert' && a.payload.scopeKey === 'home:ws-home');
  assert.equal(upsertsForHome.length, 0, 'confirmed home->c submit redirect must skip flushInstance');
  const deletesForHome = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'home:ws-home');
  assert.equal(deletesForHome.length, 1, 'confirmed home->c submit redirect must emit drafts-delete for original home scope');

  // Document-level capture submit on normal conversation c:new-chat
  env.takeLoad('c:new-chat')?.resolve({ ok: true, text: '', found: false });
  await flushMicrotasks();
  env.typeInto('submit via form');
  await wait(280);
  const submitEv = fakeEvent('submit', { defaultPrevented: true, target: env.root });
  for (const fn of docSubmitCapture) fn(submitEv);
  env.editor.value = '';
  await flushMicrotasks();
  const convDeletes = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:new-chat');
  assert.equal(convDeletes.length, 1, 'document capture submit + cleared editor must emit drafts-delete');

  // P1-3 guard: if Enter fired on home:ws-two BUT host rejected send (editor stayed non-empty) and user switched to c:existing,
  // MUST flushInstance to preserve home:ws-two and MUST NOT emit drafts-delete!
  env.win.location.pathname = '/home';
  env.win.location.search = '?project=ws-two';
  rt.refreshTarget();
  await flushMicrotasks();
  env.takeLoad('home:ws-two')?.resolve({ ok: true, text: '', found: false });
  await flushMicrotasks();
  env.typeInto('keep me if host rejects send');
  const rejectedEnter = fakeEvent('keydown', { key: 'Enter', target: env.editor });
  for (const fn of docKeyCapture) fn(rejectedEnter);
  // Editor NOT cleared -> user navigates to existing conversation
  env.win.location.pathname = '/c/existing-chat';
  env.win.location.search = '';
  rt.refreshTarget();
  await flushMicrotasks();
  await wait(45);
  assert.equal(env.actions.some((a) => a.action === 'drafts-upsert' && a.payload.scopeKey === 'home:ws-two' && a.payload.text === 'keep me if host rejects send'), true, 'P1-3: un-cleared home draft must flush instead of delete');
  assert.equal(env.actions.some((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'home:ws-two'), false, 'P1-3: un-cleared home draft must NOT be deleted');
  rt.destroy();
});

test('13. Issue #260 (2) & Codex P1-4: deletion probes delete within same scope/epoch and cancel cleanly on route switch or non-delete beforeinput', async () => {
  const env = createFakeEnv({ pathname: '/c/del-probe' });
  const runtime = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
  await flushMicrotasks();
  env.takeLoad('c:del-probe')?.resolve({ ok: true, text: 'saved before delete', found: true });
  await flushMicrotasks();
  assert.equal(env.editor.value, 'saved before delete');

  // Non-deletion beforeinput ('insertText' with non-empty data) must NOT trigger delete probe even if value cleared afterward
  env.editor.dispatchEvent(fakeEvent('beforeinput', { inputType: 'insertText', data: 'a', target: env.editor }));
  await flushMicrotasks();
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 0);

  // Backspace emptying editor in same scope/epoch triggers immediate drafts-delete
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Backspace', target: env.editor }));
  env.editor.value = '';
  await flushMicrotasks();
  let deletes = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:del-probe');
  assert.equal(deletes.length, 1, 'Backspace to empty must immediately emit drafts-delete before debounce');

  // Repeat via beforeinput & Ctrl+X with short async clear
  env.typeInto('temp text');
  await wait(300);
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'x', ctrlKey: true, target: env.editor }));
  env.editor.dispatchEvent(fakeEvent('beforeinput', { inputType: 'deleteByCut', target: env.editor }));
  setTimeout(() => { env.editor.value = ''; }, 5);
  await wait(40);
  deletes = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:del-probe');
  assert.equal(deletes.length, 2, 'beforeinput/Ctrl+X async clear must emit drafts-delete via short fallback timer');

  // P1-4 guard: if deletion starts on c:del-probe then route switches to c:other BEFORE async clear/25ms timer,
  // probe MUST be cancelled and MUST NOT emit drafts-delete for either scope!
  env.typeInto('still alive before route switch');
  await wait(300);
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Backspace', target: env.editor }));
  env.win.location.pathname = '/c/other-conv';
  env.win.history.pushState({}, '', '/c/other-conv');
  env.editor.value = '';
  runtime.refreshTarget();
  await flushMicrotasks();
  await wait(45);
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:del-probe').length, 2, 'P1-4: route switch must cancel pending delete probe for old scope');
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:other-conv').length, 0, 'P1-4: route switch must never delete new scope');
  runtime.destroy();
});

test('14. Issue #260 (3) & Codex P2-8: verify landed paste text, blur body-origin temporary focus, and fallback insertText + insertLineBreak', async () => {
  const mkLexicalEd = (onPaste) => ({
    tagName: 'DIV',
    __lexicalTextContent: '',
    childNodes: [],
    firstChild: null,
    blurCount: 0,
    getAttribute: (k) => (k === 'data-lexical-editor' ? 'true' : null),
    focus() {},
    blur() { this.blurCount += 1; },
    appendChild(n) { this.childNodes.push(n); this.firstChild = this.childNodes[0] || null; return n; },
    removeChild(n) { const i = this.childNodes.indexOf(n); if (i >= 0) this.childNodes.splice(i, 1); this.firstChild = this.childNodes[0] || null; return n; },
    dispatchEvent(ev) {
      if (ev.type === 'paste' && onPaste) onPaste(ev);
      return !ev.defaultPrevented;
    },
  });

  // 1) Preferred ClipboardEvent('paste') + DataTransfer path when text actually lands, plus body-origin blur cleanup
  let pastedPayload = '';
  const lex1 = mkLexicalEd((ev) => {
    pastedPayload = ev.clipboardData.getData('text/plain');
    lex1.__lexicalTextContent = pastedPayload;
    ev.preventDefault();
  });
  class FakeDT {
    constructor() { this.map = new Map(); }
    setData(t, v) { this.map.set(t, v); }
    getData(t) { return this.map.get(t) || ''; }
  }
  class FakeClipEv {
    constructor(type, init) {
      this.type = type;
      this.bubbles = Boolean(init?.bubbles);
      this.cancelable = Boolean(init?.cancelable);
      this.clipboardData = init?.clipboardData || null;
      this.defaultPrevented = false;
    }
    preventDefault() { this.defaultPrevented = true; }
  }
  const fakeBody = { tagName: 'BODY' };
  const fakeWin = { DataTransfer: FakeDT, ClipboardEvent: FakeClipEv };
  const fakeDoc = {
    activeElement: fakeBody,
    body: fakeBody,
    documentElement: {},
    createRange: () => ({ selectNodeContents() {} }),
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    execCommand: () => { throw new Error('must not hit execCommand when ClipboardEvent paste succeeds'); },
  };
  const multiline = 'first line\n\nthird line';
  assert.equal(client.writeEditorPlainText(fakeWin, fakeDoc, lex1, multiline), true);
  assert.equal(pastedPayload, multiline, 'Lexical restore must pass exact multiline+blank text via ClipboardEvent paste');
  assert.equal(lex1.blurCount, 1, 'P2-8: must blur temporary editor focus when pre-restore activeElement was body');

  // 2) P2-8: if synthetic paste calls preventDefault() WITHOUT mutating DOM synchronously, Lexical consumes paste asynchronously — MUST NOT double-write via execCommand
  const lexSilent = mkLexicalEd((ev) => { ev.preventDefault(); });
  const fallbackCalls1 = [];
  const fallbackDoc1 = {
    activeElement: lexSilent,
    body: fakeBody,
    documentElement: {},
    createRange: () => ({ selectNodeContents() {} }),
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    execCommand: (cmd, _ui, val) => { fallbackCalls1.push([cmd, val ?? '']); return true; },
  };
  assert.equal(client.writeEditorPlainText(fakeWin, fallbackDoc1, lexSilent, 'a\nb'), true);
  assert.deepEqual(fallbackCalls1, [], 'defaultPrevented paste must defer fallback check to microtask');
  await flushMicrotasks();
  assert.deepEqual(fallbackCalls1, [['insertText', 'a'], ['insertLineBreak', ''], ['insertText', 'b']], 'P2-8: preventDefault without landed text must trigger line-by-line fallback on microtask');

  // 3) Fallback when ClipboardEvent/DataTransfer is unavailable -> line-by-line insertText + insertLineBreak
  const lex2 = mkLexicalEd(null);
  const execCalls = [];
  const fallbackDoc = {
    activeElement: lex2,
    body: fakeBody,
    documentElement: {},
    createRange: () => ({ selectNodeContents() {} }),
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    execCommand: (cmd, _ui, val) => { execCalls.push([cmd, val ?? '']); return true; },
  };
  assert.equal(client.writeEditorPlainText({ DataTransfer: null, ClipboardEvent: null }, fallbackDoc, lex2, 'line 1\n\nline 3'), true);
  assert.deepEqual(execCalls, [
    ['insertText', 'line 1'],
    ['insertLineBreak', ''],
    ['insertLineBreak', ''],
    ['insertText', 'line 3'],
  ], 'Lexical fallback must emit line-by-line insertText + insertLineBreak preserving blank lines');
});

test('15. P0 anti-resurrection (1): zero-debounce empty delete, zero-width stripping, and post-load echo suppression', async () => {
  assert.equal(client.isEmptyText(''), true);
  assert.equal(client.isEmptyText('  \u200B\u200C\u200D\u2060\uFEFF \n '), true);
  assert.equal(client.isEmptyText('\u200Ba\uFEFF'), false);

  let now = 1000;
  const env = createFakeEnv({ pathname: '/c/zero-debounce' });
  const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, now: () => now, config: { composerDrafts: 'on' } });
  await flushMicrotasks();
  env.takeLoad('c:zero-debounce')?.resolve({ ok: true, text: 'loaded draft', found: true });
  await flushMicrotasks();
  assert.equal(env.editor.value, 'loaded draft');

  // Echo input within 40ms with identical text must NOT send upsert
  now += 15;
  env.editor.dispatchEvent(fakeEvent('input', { target: env.editor }));
  await wait(270);
  assert.equal(env.actions.filter((a) => a.action === 'drafts-upsert').length, 0, 'post-load echo within 40ms must be suppressed');

  // Clearing to zero-width-only text emits drafts-delete synchronously (0ms, no 250ms wait)
  env.typeInto('\u200B\u200C\u200D\u2060\uFEFF  ');
  const deletes = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:zero-debounce');
  assert.equal(deletes.length, 1, 'clearing editor to empty/zero-width must emit drafts-delete immediately at 0ms');
  await flushMicrotasks();

  // Real edit within 40ms after a subsequent load is NOT suppressed
  env.win.location.pathname = '/c/real-edit';
  rt.refreshTarget();
  await flushMicrotasks();
  env.takeLoad('c:real-edit')?.resolve({ ok: true, text: 'seed', found: true });
  await flushMicrotasks();
  now += 10;
  env.typeInto('');
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:real-edit').length, 1);
  rt.destroy();
});

test('16. P0 anti-resurrection (2): Ctrl/Cmd+Z and beforeinput historyUndo/historyRedo/insertReplacementText delete probes', async () => {
  const env = createFakeEnv({ pathname: '/c/undo-del' });
  const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
  await flushMicrotasks();
  env.takeLoad('c:undo-del')?.resolve({ ok: true, text: 'undo me', found: true });
  await flushMicrotasks();

  // Ctrl+Z -> empty triggers immediate delete
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'z', ctrlKey: true, target: env.editor }));
  env.editor.value = '';
  await flushMicrotasks();
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 1, 'Ctrl+Z to empty must delete draft');

  // Re-populate and test Cmd+Z (metaKey)
  env.typeInto('cmd undo');
  await wait(280);
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Z', metaKey: true, target: env.editor }));
  env.editor.value = '';
  await flushMicrotasks();
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 2, 'Cmd+Z to empty must delete draft');

  // beforeinput historyUndo, historyRedo, insertReplacementText (empty/null data)
  for (const [idx, evInit] of [
    [3, { inputType: 'historyUndo' }],
    [4, { inputType: 'historyRedo' }],
    [5, { inputType: 'insertReplacementText', data: '' }],
    [6, { inputType: 'insertReplacementText', data: null }],
  ]) {
    env.typeInto(`draft-${idx}`);
    await wait(280);
    env.editor.dispatchEvent(fakeEvent('beforeinput', { ...evInit, target: env.editor }));
    env.editor.value = '';
    await flushMicrotasks();
    assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, idx, `beforeinput ${evInit.inputType} must delete draft`);
  }

  // Non-empty insertReplacementText must NOT trigger delete probe
  env.typeInto('keep me');
  await wait(280);
  env.editor.dispatchEvent(fakeEvent('beforeinput', { inputType: 'insertReplacementText', data: 'abc', target: env.editor }));
  await flushMicrotasks();
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 6);
  rt.destroy();
});

test('17. P0 anti-resurrection (3): editor MutationObserver (childList/subtree only) and keyup emptying detection', async () => {
  const env = createFakeEnv({ pathname: '/c/mo-keyup' });
  const observed = [];
  let disconnected = 0;
  env.win.MutationObserver = class FakeMO {
    constructor(cb) { this.cb = cb; }
    observe(target, options) { observed.push({ target, options, inst: this }); }
    disconnect() { disconnected += 1; }
  };

  const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
  await flushMicrotasks();
  env.takeLoad('c:mo-keyup')?.resolve({ ok: true, text: 'from lexical', found: true });
  await flushMicrotasks();

  const edObs = observed.find((o) => o.target === env.editor);
  assert.ok(edObs, 'mountInstance must attach a MutationObserver on the editor node');
  assert.deepEqual(edObs.options, { childList: true, subtree: true }, 'editor MO must NOT use characterData: true');

  // After a non-deletion user edit keydown, clearing editor without firing input -> editor MO detects empty and commits delete
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'a', target: env.editor }));
  env.editor.value = '';
  edObs.inst.cb([]);
  await flushMicrotasks();
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 1, 'editor MO emptying after user edit must emit drafts-delete');

  // Re-save draft, clear without input/keydown -> keyup on non-ed target ignored, keyup on ed triggers delete
  env.typeInto('before keyup');
  await wait(280);
  env.editor.value = '';
  env.editor.dispatchEvent(fakeEvent('keyup', { target: { other: true } }));
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 1, 'keyup from non-editor target must be ignored');
  env.editor.dispatchEvent(fakeEvent('keyup', { target: env.editor }));
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 2, 'keyup on emptied editor must emit drafts-delete');

  rt.destroy();
  assert.ok(disconnected >= 2, 'destroy must disconnect all MutationObservers');
});

test('18. P0 anti-resurrection (4): blur & onRouteChange handoff protection + session A->B->A slow delete ordering', async () => {
  // 1) blur on emptied editor after recent user edit in same scope/epoch flushes delete
  {
    const env = createFakeEnv({ pathname: '/c/blur-del' });
    const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
    await flushMicrotasks();
    env.takeLoad('c:blur-del')?.resolve({ ok: true, text: 'blur delete me', found: true });
    await flushMicrotasks();

    env.editor.dispatchEvent(fakeEvent('keydown', { key: 'a', target: env.editor }));
    env.editor.value = '';
    env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
    assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:blur-del').length, 1);
    rt.destroy();
  }

  // 2) onRouteChange flushes pendingDeleteProbe when editor is already empty in same scope before bumping epoch
  {
    const env = createFakeEnv({ pathname: '/c/route-del' });
    env.root.setAttribute = () => {};
    let curCid = 'route-del';
    env.root.getAttribute = (k) => (k === 'data-cascade-id' ? curCid : null);
    const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
    await flushMicrotasks();
    env.takeLoad('c:route-del')?.resolve({ ok: true, text: 'pending route del', found: true });
    await flushMicrotasks();

    env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Backspace', target: env.editor }));
    env.editor.value = '';
    env.win.location.hash = '#switching';
    env.win.dispatchEvent('hashchange');
    assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:route-del').length, 1, 'onRouteChange must flush pending delete before bumping epoch');
    rt.destroy();
  }

  // 3) Session A delete in-flight -> switch B -> switch back to A: A load waits for A delete so draft never resurrects
  {
    const env = createFakeEnv({ pathname: '/c/sess-a' });
    const disk = new Map([['c:sess-a', 'ghost draft']]);
    const deferredDeletes = [];
    const rt = client.createRuntime({
      window: env.win,
      document: env.doc,
      call: (action, payload) => {
        env.actions.push({ action, payload });
        if (action === 'drafts-load') {
          return Promise.resolve({ ok: true, text: disk.get(payload.scopeKey) || '', found: disk.has(payload.scopeKey) });
        }
        if (action === 'drafts-delete') {
          return new Promise((resolve) => {
            deferredDeletes.push(() => {
              disk.delete(payload.scopeKey);
              resolve({ ok: true, deleted: true });
            });
          });
        }
        if (action === 'drafts-upsert') {
          disk.set(payload.scopeKey, payload.text);
        }
        return Promise.resolve({ ok: true });
      },
      config: { composerDrafts: 'on' },
    });
    await flushMicrotasks();
    assert.equal(env.editor.value, 'ghost draft');

    env.typeInto('');
    assert.equal(deferredDeletes.length, 1);

    env.win.location.pathname = '/c/sess-b';
    rt.refreshTarget();
    await flushMicrotasks();
    env.win.location.pathname = '/c/sess-a';
    rt.refreshTarget();
    await flushMicrotasks();

    assert.equal(env.actions.filter((a) => a.action === 'drafts-load' && a.payload.scopeKey === 'c:sess-a').length, 1, 'second load for A must wait on in-flight delete');
    deferredDeletes[0]();
    await flushMicrotasks();
    await flushMicrotasks();
    assert.equal(env.actions.filter((a) => a.action === 'drafts-load' && a.payload.scopeKey === 'c:sess-a').length, 2, 'second load for A runs after delete completes');
    assert.equal(env.editor.value, '', 'deleted draft must NEVER resurrect on quick switch back to A');
    rt.destroy();
  }
});

test('19. P0 anti-resurrection (5): serial scopeQueues, stale write skipping, and store/RPC monotonic rev guard', async (t) => {
  // 1) Client serial queue & stale intermediate upsert skip
  const env = createFakeEnv({ pathname: '/c/rev-queue' });
  const inFlightWrites = [];
  const rt = client.createRuntime({
    window: env.win,
    document: env.doc,
    call: (action, payload) => {
      env.actions.push({ action, payload });
      if (action === 'drafts-load') return Promise.resolve({ ok: true, text: '', found: false });
      return new Promise((resolve) => { inFlightWrites.push({ action, payload, resolve }); });
    },
    config: { composerDrafts: 'on' },
  });
  await flushMicrotasks();

  env.typeInto('v1');
  env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
  assert.equal(inFlightWrites.length, 1);
  assert.equal(inFlightWrites[0].action, 'drafts-upsert');
  assert.equal(inFlightWrites[0].payload.rev, 1);

  env.typeInto('v2');
  env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
  env.typeInto('');
  assert.equal(inFlightWrites.length, 1, 'queued writes must wait for in-flight rev 1');

  inFlightWrites[0].resolve({ ok: true });
  await flushMicrotasks();
  assert.equal(inFlightWrites.length, 2, 'stale intermediate rev 2 must be skipped without RPC');
  assert.equal(inFlightWrites[1].action, 'drafts-delete');
  assert.equal(inFlightWrites[1].payload.rev, 3);
  inFlightWrites[1].resolve({ ok: true, deleted: true });
  await flushMicrotasks();
  rt.destroy();

  // 2) Store & RPC monotonic rev protection + clear/purge reset
  const dir = makeTmpDir('prism-drafts-rev-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ComposerDraftsStore({ filePath: path.join(dir, DRAFTS_STORE_FILENAME) });

  assert.equal(store.upsert('c:r', 'rev-2', 200, 2).ok, true);
  assert.deepEqual(store.upsert('c:r', 'stale-rev-1', 100, 1), { ok: true, stale: true, scopeKey: 'c:r' });
  assert.equal(store.load('c:r').text, 'rev-2', 'stale lower-rev upsert must not overwrite newer draft');

  assert.deepEqual(store.delete('c:r', 1), { ok: true, stale: true, scopeKey: 'c:r', deleted: false });
  assert.equal(store.load('c:r').text, 'rev-2', 'stale lower-rev delete must not delete newer draft');

  assert.equal(store.delete('c:r', 3).deleted, true);
  assert.deepEqual(store.upsert('c:r', 'zombie-rev-2', 250, 2), { ok: true, stale: true, scopeKey: 'c:r' });
  assert.equal(store.load('c:r').found, false, 'stale upsert after higher-rev delete must not resurrect draft');

  assert.equal(store.upsert('c:r', 'no-rev', 300).ok, true);
  assert.equal(store.load('c:r').text, 'no-rev');

  store.clear();
  assert.equal(store.upsert('c:r', 'fresh-rev-1', 400, 1).stale, undefined);
  assert.equal(store.load('c:r').text, 'fresh-rev-1');
  store.purgeDraftsSync();
  assert.equal(store.upsert('c:r', 'after-purge-rev-1', 500, 1).stale, undefined);

  const evals = [];
  const rpc = {
    getCdp: () => ({ readConfig: () => ({ composerDrafts: 'on' }), shouldEnableComposerDrafts: () => true }),
    channelOrchestrator: { ensureComposerDraftsStore: () => store },
  };
  const helpers = {
    isTrustedHostContext: () => true,
    sendFireAndForgetEval: async (_s, expr) => { evals.push(expr); },
  };
  const entry = { session: {}, contextFrames: new Map(), sidebarDocument: 1 };
  await handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 90, action: 'drafts-upsert', payload: { scopeKey: 'c:rpc', text: 'v5', rev: 5 } }), undefined, helpers);
  const staleRpc = await handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 91, action: 'drafts-delete', payload: { scopeKey: 'c:rpc', rev: 4 } }), undefined, helpers);
  assert.deepEqual(staleRpc, { ok: true, stale: true, scopeKey: 'c:rpc', deleted: false });
  assert.equal(store.load('c:rpc').text, 'v5');
  const delRpc = await handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 92, action: 'drafts-delete', payload: { scopeKey: 'c:rpc', rev: 6 } }), undefined, helpers);
  assert.deepEqual(delRpc, { ok: true, scopeKey: 'c:rpc', deleted: true });
});

test('20. P0-1 regression: per-(scopeKey, clientId) rev isolation, 8-client FIFO eviction, stale:true guard & reload roundtrip', async (t) => {
  const dir = makeTmpDir('prism-drafts-clientid-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new ComposerDraftsStore({ filePath: path.join(dir, DRAFTS_STORE_FILENAME) });

  // 1) Old clientId reaches rev 10 -> new/refreshed clientId starting at rev 1 MUST NOT be rejected
  assert.equal(store.upsert('c:cross', 'from-win-a', 1000, 10, 'win_a').ok, true);
  assert.deepEqual(store.upsert('c:cross', 'stale-win-a', 900, 5, 'win_a'), { ok: true, stale: true, scopeKey: 'c:cross' });
  assert.deepEqual(store.delete('c:cross', 5, 'win_a'), { ok: true, stale: true, scopeKey: 'c:cross', deleted: false });

  const winBUp = store.upsert('c:cross', 'from-win-b-rev1', 1100, 1, 'win_b');
  assert.equal(winBUp.ok, true);
  assert.equal(winBUp.stale, undefined, 'fresh clientId rev=1 must NOT be blocked by another clientId rev=10');
  assert.equal(store.load('c:cross').text, 'from-win-b-rev1');

  const winBDel = store.delete('c:cross', 2, 'win_b');
  assert.deepEqual(winBDel, { ok: true, scopeKey: 'c:cross', deleted: true });
  assert.equal(store.load('c:cross').found, false);

  // 2) Max 8 clientIds per scopeKey with FIFO eviction
  for (let i = 1; i <= 9; i++) {
    const r = store.upsert('c:fifo', `v-${i}`, 2000 + i, 10, `c_${i}`);
    assert.equal(r.ok, true);
    assert.equal(r.stale, undefined);
  }
  assert.deepEqual(store.upsert('c:fifo', 'stale-c2', 2010, 5, 'c_2'), { ok: true, stale: true, scopeKey: 'c:fifo' });
  const c1Reborn = store.upsert('c:fifo', 'reborn-c1', 2011, 1, 'c_1');
  assert.equal(c1Reborn.stale, undefined, 'oldest clientId c_1 must be FIFO-evicted beyond 8 entries');
  assert.equal(store.load('c:fifo').text, 'reborn-c1');

  // 3) RPC validates clientId regex and forwards valid clientId + rev
  const evals = [];
  const rpc = {
    getCdp: () => ({ readConfig: () => ({ composerDrafts: 'on' }), shouldEnableComposerDrafts: () => true }),
    channelOrchestrator: { ensureComposerDraftsStore: () => store },
  };
  const helpers = {
    isTrustedHostContext: () => true,
    sendFireAndForgetEval: async (_s, expr) => { evals.push(expr); },
  };
  const entry = { session: {}, contextFrames: new Map(), sidebarDocument: 1 };
  await handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 201, action: 'drafts-upsert', payload: { scopeKey: 'c:rpc-cid', text: 'cid-a', rev: 10, clientId: 'cid_A-1' } }), undefined, helpers);
  const cidBRes = await handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 202, action: 'drafts-upsert', payload: { scopeKey: 'c:rpc-cid', text: 'cid-b', rev: 1, clientId: 'cid_B-2' } }), undefined, helpers);
  assert.equal(cidBRes.stale, undefined);
  assert.equal(store.load('c:rpc-cid').text, 'cid-b');
  // Invalid clientId falls back to __default__ cleanly without throwing
  await handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 203, action: 'drafts-upsert', payload: { scopeKey: 'c:rpc-cid', text: 'bad-cid', rev: 4, clientId: 'invalid space!' } }), undefined, helpers);
  const badCidStale = await handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 204, action: 'drafts-upsert', payload: { scopeKey: 'c:rpc-cid', text: 'bad-cid-old', rev: 2, clientId: 'invalid space!' } }), undefined, helpers);
  assert.equal(badCidStale.stale, true);

  // 4) Client sends clientId + rev, refuses to mark stale:true as confirmed, and survives refresh against real store
  {
    const pendingBridge = [];
    const drainBridge = async () => {
      await flushMicrotasks();
      while (pendingBridge.length > 0) {
        const batch = pendingBridge.splice(0);
        await Promise.all(batch);
        await flushMicrotasks();
      }
    };
    const env1 = createFakeEnv({ pathname: '/c/reload-roundtrip' });
    const bridgeCall = (action, payload) => {
      env1.actions.push({ action, payload });
      const p = handleComposerDraftsBinding(
        rpc, entry, JSON.stringify({ id: env1.actions.length, action, payload }), undefined, helpers
      );
      pendingBridge.push(p);
      return p;
    };
    const rt1 = client.createRuntime({ window: env1.win, document: env1.doc, call: bridgeCall, config: { composerDrafts: 'on' } });
    await drainBridge();
    assert.match(rt1.getDebugState().clientId, /^[A-Za-z0-9_-]{1,64}$/);
    for (let i = 1; i <= 4; i++) {
      env1.typeInto(`draft-${i}`);
      env1.editor.dispatchEvent(fakeEvent('blur', { target: env1.editor }));
      await drainBridge();
    }
    const lastUp1 = env1.actions.filter((a) => a.action === 'drafts-upsert').pop();
    assert.equal(lastUp1.payload.clientId, rt1.getDebugState().clientId);
    assert.equal(lastUp1.payload.rev, 4);
    rt1.destroy();

    const env2 = createFakeEnv({ pathname: '/c/reload-roundtrip' });
    const bridgeCall2 = (action, payload) => {
      env2.actions.push({ action, payload });
      const p = handleComposerDraftsBinding(
        rpc, entry, JSON.stringify({ id: 100 + env2.actions.length, action, payload }), undefined, helpers
      );
      pendingBridge.push(p);
      return p;
    };
    const rt2 = client.createRuntime({ window: env2.win, document: env2.doc, call: bridgeCall2, config: { composerDrafts: 'on' } });
    await drainBridge();
    assert.equal(env2.editor.value, 'draft-4');
    assert.notEqual(rt2.getDebugState().clientId, rt1.getDebugState().clientId);
    env2.typeInto('');
    await drainBridge();
    const delAfterReload = env2.actions.find((a) => a.action === 'drafts-delete');
    assert.equal(delAfterReload.payload.rev, 1);
    assert.equal(store.load('c:reload-roundtrip').found, false, 'fresh clientId rev=1 delete after reload must delete draft');
    rt2.destroy();
  }

  // 5) If server responds stale:true, client MUST NOT clear dirty or falsely mark confirmed
  {
    const env = createFakeEnv({ pathname: '/c/stale-guard' });
    let returnStale = true;
    const rt = client.createRuntime({
      window: env.win,
      document: env.doc,
      call: (action, payload) => {
        env.actions.push({ action, payload });
        if (action === 'drafts-load') return Promise.resolve({ ok: true, text: '', found: false });
        return Promise.resolve(returnStale ? { ok: true, stale: true, scopeKey: payload.scopeKey } : { ok: true, scopeKey: payload.scopeKey });
      },
      config: { composerDrafts: 'on' },
    });
    await flushMicrotasks();
    env.typeInto('must stay dirty');
    env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
    await flushMicrotasks();
    returnStale = false;
    // Because stale:true did not clear dirty or set lastConfirmedText, switching away flushes or saving again works cleanly
    env.typeInto('');
    await flushMicrotasks();
    const delCalls = env.actions.filter((a) => a.action === 'drafts-delete');
    assert.equal(delCalls.length, 1, 'stale upsert response must not prevent subsequent delete/confirm');
    rt.destroy();
  }
});

test('21. P0-2 regression: sidebar switch DOM clear without user edit intent must NEVER delete draft', async () => {
  let now = 5000;
  const env = createFakeEnv({ pathname: '/c/switch-a' });
  const observed = [];
  env.win.MutationObserver = class FakeMO {
    constructor(cb) { this.cb = cb; }
    observe(target, options) { observed.push({ target, options, inst: this }); }
    disconnect() {}
  };
  const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, now: () => now, config: { composerDrafts: 'on' } });
  await flushMicrotasks();
  env.takeLoad('c:switch-a')?.resolve({ ok: true, text: 'precious draft A', found: true });
  await flushMicrotasks();
  assert.equal(env.editor.value, 'precious draft A');

  // Navigation / modifier / non-edit shortcuts must NOT grant user edit intent
  for (const evInit of [
    { key: 'Tab' },
    { key: 'Escape' },
    { key: 'ArrowLeft' },
    { key: 'F5' },
    { key: 'Shift' },
    { key: 'Control' },
    { key: 'Meta' },
    { key: 'Alt' },
    { key: 'a', ctrlKey: true },
    { key: 'c', ctrlKey: true },
    { key: 'k', metaKey: true },
  ]) {
    env.editor.dispatchEvent(fakeEvent('keydown', { ...evInit, target: env.editor }));
  }

  // Host framework clears editor DOM BEFORE updating URL when user clicks sidebar conversation B
  const edObs = observed.find((o) => o.target === env.editor);
  assert.ok(edObs);
  env.editor.value = '';
  edObs.inst.cb([]);
  env.editor.dispatchEvent(fakeEvent('keyup', { key: 'Escape', target: env.editor }));
  env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
  env.win.location.pathname = '/c/switch-b';
  rt.refreshTarget();
  await flushMicrotasks();
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:switch-a').length, 0, 'framework DOM clear on sidebar switch must NEVER emit drafts-delete');

  // Expired user edit intent (> 1500ms ago) also must NOT allow passive edMo/blur clear to delete
  env.takeLoad('c:switch-b')?.resolve({ ok: true, text: 'draft B', found: true });
  await flushMicrotasks();
  const edObsB = observed.filter((o) => o.target === env.editor).pop();
  assert.ok(edObsB);
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'a', target: env.editor }));
  now += 1600;
  env.editor.value = '';
  edObsB.inst.cb([]);
  env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
  await flushMicrotasks();
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:switch-b').length, 0, 'expired >1500ms edit intent must NOT trigger passive delete');

  // Fresh user edit within <=1500ms DOES allow edMo emptying delete
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'x', ctrlKey: true, target: env.editor }));
  env.editor.value = '';
  edObsB.inst.cb([]);
  await flushMicrotasks();
  assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:switch-b').length, 1);
  rt.destroy();
});

test('22. P1-1 regression: onRouteChange URL-first delete flush & scopeQueues-level 150ms delete retry across dispose', async () => {
  // Part A: pushState changes URL while editor was already emptied after Backspace
  {
    const env = createFakeEnv({ pathname: '/c/url-first-old' });
    const rt = client.createRuntime({ window: env.win, document: env.doc, call: env.call, config: { composerDrafts: 'on' } });
    await flushMicrotasks();
    env.takeLoad('c:url-first-old')?.resolve({ ok: true, text: 'to delete before url switch', found: true });
    await flushMicrotasks();

    env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Backspace', target: env.editor }));
    env.editor.value = '';
    env.win.location.pathname = '/c/url-first-new';
    env.win.history.pushState({}, '', '/c/url-first-new');
    await flushMicrotasks();

    const delsOld = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:url-first-old');
    const delsNew = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:url-first-new');
    assert.equal(delsOld.length, 1, 'onRouteChange must flush delete for boundScopeKey even when URL already switched');
    assert.equal(delsNew.length, 0);
    rt.destroy();
  }

  // Part B: failed drafts-delete retries once after 150ms even when failure occurs AFTER inst is disposed
  {
    const env = createFakeEnv({ pathname: '/c/retry-del-1' });
    let rejectFirstDelete = null;
    let firstDelete = true;
    const rt = client.createRuntime({
      window: env.win,
      document: env.doc,
      call: (action, payload) => {
        env.actions.push({ action, payload });
        if (action === 'drafts-load') return Promise.resolve({ ok: true, text: 'delete me', found: true });
        if (action === 'drafts-delete' && firstDelete) {
          firstDelete = false;
          return new Promise((_res, rej) => { rejectFirstDelete = rej; });
        }
        return Promise.resolve({ ok: true, deleted: true });
      },
      config: { composerDrafts: 'on' },
    });
    await flushMicrotasks();
    env.typeInto('');
    assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:retry-del-1').length, 1);

    // Dispose old inst via route switch BEFORE the in-flight drafts-delete rejects
    env.win.location.pathname = '/c/retry-del-2';
    rt.refreshTarget();
    rejectFirstDelete(new Error('transient_delete_error'));
    await flushMicrotasks();
    await wait(190);
    const dels = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:retry-del-1');
    assert.equal(dels.length, 2, 'scopeQueues-level 150ms delete retry must fire even after inst is disposed');
    assert.equal(dels[1].payload.rev, dels[0].payload.rev);
    assert.equal(dels[1].payload.clientId, dels[0].payload.clientId);
    rt.destroy();
  }

  // Part C: retry happens at most once, is suppressed if newer rev arrives, and is cancelled on destroy()
  {
    const env = createFakeEnv({ pathname: '/c/retry-cap' });
    const rt = client.createRuntime({
      window: env.win,
      document: env.doc,
      call: (action, payload) => {
        env.actions.push({ action, payload });
        if (action === 'drafts-load') return Promise.resolve({ ok: true, text: 'seed', found: true });
        if (action === 'drafts-delete') return Promise.resolve({ ok: false, error: 'still_failing' });
        return Promise.resolve({ ok: true });
      },
      config: { composerDrafts: 'on' },
    });
    await flushMicrotasks();
    env.typeInto('');
    await wait(360);
    assert.equal(env.actions.filter((a) => a.action === 'drafts-delete').length, 2, 'delete retry must run at most once');

    // Newer write rev cancels old retry
    env.win.location.pathname = '/c/retry-superseded';
    rt.refreshTarget();
    await flushMicrotasks();
    env.typeInto('');
    await flushMicrotasks();
    env.typeInto('reborn newer rev');
    env.editor.dispatchEvent(fakeEvent('blur', { target: env.editor }));
    await wait(190);
    assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:retry-superseded').length, 1, 'newer rev write must cancel stale 150ms delete retry');

    // destroy() cancels pending retry timer cleanly
    env.win.location.pathname = '/c/retry-destroy';
    rt.refreshTarget();
    await flushMicrotasks();
    env.typeInto('');
    await flushMicrotasks();
    const countBeforeDestroy = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:retry-destroy').length;
    assert.equal(countBeforeDestroy, 1);
    rt.destroy();
    await wait(190);
    assert.equal(env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'c:retry-destroy').length, 1, 'destroy must clear pending retryTimers');
  }
});

test('23. P1-2 regression: composer-drafts-dom.js split, file caps, Ch25 dual-file VM injection & full global teardown', () => {
  const domPath = path.join(ROOT, 'vendor', 'composer-drafts', 'composer-drafts-dom.js');
  const clientPath = path.join(ROOT, 'vendor', 'composer-drafts', 'composer-drafts-client.js');
  const domMod = require(domPath);

  for (const fnName of [
    'readEditorPlainText', 'writeEditorPlainText', 'stripForSave', 'isEmptyText',
    'sanitizeScopeId', 'safeLocation', 'resolveDraftScopeKey', 'findComposers', 'findComposer', 'isVisible',
  ]) {
    assert.equal(typeof domMod[fnName], 'function', `composer-drafts-dom.js must export ${fnName}`);
  }
  for (const fnName of [
    'createRuntime', 'resolveDraftScopeKey', 'readEditorPlainText', 'writeEditorPlainText',
    'findComposer', 'findComposers', 'isEmptyText', 'sanitizeScopeId',
  ]) {
    assert.equal(typeof client[fnName], 'function', `composer-drafts-client.js must export ${fnName}`);
  }

  for (const filePath of [domPath, clientPath]) {
    const raw = fs.readFileSync(filePath);
    const text = raw.toString('utf8');
    const lines = text.split('\n').length;
    assert.ok(lines <= 650, `${path.basename(filePath)} must stay <= 650 lines (got ${lines})`);
    assert.ok(raw.length <= 32768, `${path.basename(filePath)} must stay <= 32768 B (got ${raw.length})`);
    assert.equal(raw.includes(0x0d), false, `${path.basename(filePath)} must use LF only`);
    assert.equal(raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf, false, `${path.basename(filePath)} must have no BOM`);
    assert.equal(text.includes('characterData'), false, `${path.basename(filePath)} must not reference characterData`);
    assert.equal(/\b(?:innerHTML|outerHTML|insertAdjacentHTML)\b/.test(text), false);
    assert.equal(text.includes(':has('), false);
  }

  const expr = cdp.buildComposerDraftsChannel({ ...cdp.DEFAULT_CONFIG, composerDrafts: 'on' }, { noDiskCache: true });
  assert.ok(Buffer.byteLength(expr, 'utf8') < 36864, 'Ch25 compiled expression must stay < 36864 B');
  assert.ok(expr.includes('__agPrismComposerDraftsDom'));

  const env = createFakeEnv({ pathname: '/c/vm-check' });
  env.doc.documentElement = {
    isConnected: true,
    hasAttribute: (k) => k === 'data-ag-prism-host',
    getAttribute: () => '1',
  };
  env.win.document = env.doc;
  env.win.globalThis = env.win;
  env.win.window = env.win;
  env.win.Promise = Promise;
  env.win.Map = Map;
  env.win.Set = Set;
  env.win.WeakSet = WeakSet;
  env.win.URLSearchParams = URLSearchParams;
  env.win.setTimeout = setTimeout;
  env.win.clearTimeout = clearTimeout;
  env.win.Object = Object;
  env.win.String = String;
  env.win.Number = Number;
  env.win.Boolean = Boolean;
  env.win.Array = Array;
  env.win.Date = Date;
  env.win.Math = Math;
  env.win.JSON = JSON;
  env.win.__agPrism = { getState: () => ({ cfg: { composerDrafts: 'on' } }) };

  const ctx = vm.createContext(env.win);
  const mountRes = vm.runInContext(expr, ctx);
  assert.equal(mountRes.ok, true, 'Ch25 compiled bundle must mount cleanly in VM');
  assert.equal(typeof ctx.__agPrismComposerDraftsDom?.resolveDraftScopeKey, 'function');
  assert.equal(typeof ctx.__agPrismComposerDrafts?.getDebugState, 'function');

  const removeRes = vm.runInContext(cdp.COMPOSER_DRAFTS_REMOVE_EXPRESSION, ctx);
  assert.equal(removeRes.ok, true);
  for (const key of [
    '__agPrismComposerDrafts',
    '__agPrismComposerDraftsFactory',
    '__agPrismComposerDraftsDom',
    '__agPrismComposerDraftsBridge',
    '__agPrismComposerDraftsResolve',
    '__agPrismComposerDraftsPending',
  ]) {
    assert.equal(ctx[key], undefined, `teardown must delete global ${key}`);
  }
});

test('24. B7-11 Opt 1A: ComposerDraftsStore async debounce coalescing, clearAsync anti-resurrection, cache hit, flush/flushSync & symlink guard', async (t) => {
  const dir = makeTmpDir('prism-drafts-async-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, DRAFTS_STORE_FILENAME);
  const beforeExitBaseline = process.listenerCount('beforeExit');

  const store = new ComposerDraftsStore({ filePath: file, debounceMs: 50 });
  t.after(() => store.dispose({ flush: false }));

  let diskCommits = 0;
  const origCommitAsync = store._commitAsync.bind(store);
  store._commitAsync = async (...args) => {
    diskCommits += 1;
    return origCommitAsync(...args);
  };

  for (let i = 1; i <= 50; i++) {
    const res = await store.upsertAsync('c:batch', `draft-${i}`, 1000 + i, i, 'cli_batch');
    assert.equal(res.ok, true);
    assert.equal(res.deleted, false);
  }
  assert.equal(fs.existsSync(file), false, '50 rapid upsertAsync calls must stay debounced in memory');
  assert.equal((await store.loadAsync('c:batch')).text, 'draft-50');
  assert.equal(diskCommits, 0);

  await wait(110);
  if (store._flushingPromise) await store._flushingPromise;
  assert.equal(diskCommits, 1, '50 rapid upsertAsync calls must coalesce into 1 disk commit');
  assert.equal((await new ComposerDraftsStore({ filePath: file }).loadAsync('c:batch')).text, 'draft-50');

  // Cache hit when clean and disk mtime/size unchanged (0 readFile calls)
  let readFileCalls = 0;
  const origReadFile = fs.promises.readFile;
  fs.promises.readFile = async (...args) => {
    if (args[0] === file) readFileCalls += 1;
    return origReadFile.apply(fs.promises, args);
  };
  t.after(() => { fs.promises.readFile = origReadFile; });
  assert.equal((await store.loadAsync('c:batch')).text, 'draft-50');
  assert.equal((await store.loadAsync('c:batch')).text, 'draft-50');
  assert.equal(readFileCalls, 0, 'clean cache hit with unchanged mtime/size must perform 0 readFile');

  // External disk write refreshes cache on next loadAsync
  new ComposerDraftsStore({ filePath: file }).upsert('c:batch', 'external-longer-update-value', 9999);
  assert.equal((await store.loadAsync('c:batch')).text, 'external-longer-update-value');
  assert.equal(readFileCalls, 1, 'external mtime/size change must reload from disk once');

  // clearAsync cancels pending debounce timer and prevents resurrection even when flush is mid-flight
  await store.upsertAsync('c:clear', 'pending-before-clear', 2000, 1, 'cli_c');
  assert.ok(store._flushTimer, 'debounce timer must be armed before clearAsync');
  const clearRes = await store.clearAsync();
  assert.deepEqual(clearRes, { ok: true, count: 0 });
  assert.equal(store._flushTimer, null, 'clearAsync must cancel pending debounce timer');
  await wait(90);
  assert.equal((await new ComposerDraftsStore({ filePath: file }).loadAsync('c:clear')).found, false);

  // Mid-flight flush overridden by clearAsync must never resurrect old entry
  let slowWriteStarted = null;
  let releaseSlowWrite = null;
  const origAtomicCommit = store._commitAsync.bind(store);
  store._commitAsync = async (entries, keepKey, iterEpoch) => {
    if (entries['c:race']) {
      slowWriteStarted?.();
      await new Promise((r) => { releaseSlowWrite = r; });
    }
    return origAtomicCommit(entries, keepKey, iterEpoch);
  };
  await store.upsertAsync('c:race', 'in-flight-zombie', 3000, 1, 'cli_r');
  const raceGate = new Promise((r) => { slowWriteStarted = r; });
  const flushP = store.flush();
  await raceGate;
  const clearP = store.clearAsync();
  releaseSlowWrite();
  await Promise.all([flushP, clearP]);
  store._commitAsync = origAtomicCommit;
  assert.equal((await new ComposerDraftsStore({ filePath: file }).loadAsync('c:race')).found, false, 'mid-flight flush must never resurrect cleared draft');

  // explicit flush() & flushSync() durability + deleteAsync + dispose listener cleanup
  await store.upsertAsync('c:flush', 'flushed-async', 4000, 1, 'cli_f');
  await store.flush();
  assert.equal(new ComposerDraftsStore({ filePath: file }).load('c:flush').text, 'flushed-async');

  await store.upsertAsync('c:sync', 'flushed-sync', 5000, 1, 'cli_s');
  store.flushSync();
  assert.equal(new ComposerDraftsStore({ filePath: file }).load('c:sync').text, 'flushed-sync');

  const delRes = await store.deleteAsync('c:flush', 2, 'cli_f');
  assert.deepEqual(delRes, { ok: true, scopeKey: 'c:flush', deleted: true });
  await store.flush();
  assert.equal(new ComposerDraftsStore({ filePath: file }).load('c:flush').found, false);

  store.dispose();
  assert.equal(process.listenerCount('beforeExit'), beforeExitBaseline, 'dispose must leave 0 leaked beforeExit listeners');

  // Symlink rejection in async methods
  const symDir = makeTmpDir('prism-drafts-async-link-');
  t.after(() => fs.rmSync(symDir, { recursive: true, force: true }));
  if (await canSymlink(symDir)) {
    const target = path.join(symDir, 'target.json');
    fs.writeFileSync(target, '{"version":1,"entries":{}}', 'utf8');
    const link = path.join(symDir, DRAFTS_STORE_FILENAME);
    fs.symlinkSync(target, link, 'file');
    const symStore = new ComposerDraftsStore({ filePath: link, debounceMs: 10 });
    t.after(() => symStore.dispose({ flush: false }));
    await assert.rejects(() => symStore.loadAsync('c:1'), /symbolic link|non-regular/i);
    await assert.rejects(() => symStore.upsertAsync('c:1', 'x'), /symbolic link|non-regular/i);
    await assert.rejects(() => symStore.deleteAsync('c:1'), /symbolic link|non-regular/i);
    await assert.rejects(() => symStore.clearAsync(), /symbolic link|non-regular/i);
  }
});

test('25. B7-11 Opt 2: readEditorPlainText avoids innerText reflow (0 accesses), restores Lexical/CJK/BR edges & caches doc scope', async () => {
  const mkNode = (tag, childNodes = [], textContent = '') => ({
    nodeType: tag ? 1 : 3,
    tagName: tag ? tag.toUpperCase() : undefined,
    childNodes,
    textContent,
  });
  const mkText = (t) => mkNode(null, [], t);
  const attachNoReflowInnerText = (ed) => {
    Object.defineProperty(ed, 'innerText', {
      configurable: true,
      get() { throw new Error('FORCED_REFLOW_FORBIDDEN'); },
    });
    return ed;
  };

  // 1) Multiline with blank <p><br></p>
  const multiEd = attachNoReflowInnerText({
    tagName: 'DIV',
    childNodes: [
      mkNode('P', [mkText('line1')]),
      mkNode('P', [mkNode('BR')]),
      mkNode('P', [mkText('line2')]),
    ],
    textContent: 'line1line2',
  });
  assert.equal(client.readEditorPlainText(multiEd), 'line1\n\nline2');

  // 2) Nested <span> and CJK
  const cjkSpanEd = attachNoReflowInnerText({
    tagName: 'DIV',
    childNodes: [
      mkNode('P', [mkNode('SPAN', [mkText('你好，')]), mkNode('SPAN', [mkText('黑曜棱镜')])]),
      mkNode('P', [mkNode('BR')]),
      mkNode('P', [mkNode('SPAN', [mkText('第二段')]), mkNode('BR'), mkNode('SPAN', [mkText('第三行')])]),
    ],
  });
  assert.equal(client.readEditorPlainText(cjkSpanEd), '你好，黑曜棱镜\n\n第二段\n第三行');

  // 3) <p>a<br></p>, <p>a<br>b</p>, <p>a<br></p><p>b</p>
  assert.equal(client.readEditorPlainText(attachNoReflowInnerText({
    tagName: 'DIV',
    childNodes: [mkNode('P', [mkText('a'), mkNode('BR')])],
  })), 'a\n');
  assert.equal(client.readEditorPlainText(attachNoReflowInnerText({
    tagName: 'DIV',
    childNodes: [mkNode('P', [mkText('a'), mkNode('BR'), mkText('b')])],
  })), 'a\nb');
  assert.equal(client.readEditorPlainText(attachNoReflowInnerText({
    tagName: 'DIV',
    childNodes: [mkNode('P', [mkText('a'), mkNode('BR')]), mkNode('P', [mkText('b')])],
  })), 'a\nb');

  // 4) Placeholder-only <p><br></p> and <br> satisfy isEmptyText === true
  const emptyParaEd = attachNoReflowInnerText({ tagName: 'DIV', childNodes: [mkNode('P', [mkNode('BR')])] });
  const emptyBrEd = attachNoReflowInnerText({ tagName: 'DIV', childNodes: [mkNode('BR')] });
  const emptyFlatEd = attachNoReflowInnerText({ tagName: 'DIV', childNodes: [], textContent: '' });
  assert.equal(client.isEmptyText(client.readEditorPlainText(emptyParaEd)), true);
  assert.equal(client.isEmptyText(client.readEditorPlainText(emptyBrEd)), true);
  assert.equal(client.isEmptyText(client.readEditorPlainText(emptyFlatEd)), true);
  assert.equal(client.readEditorPlainText(attachNoReflowInnerText({ tagName: 'DIV', childNodes: [], textContent: '纯文本' })), '纯文本');

  // 5) Runtime keystroke flow with contenteditable throwing innerText getter + cachedDocCid skips doc.querySelectorAll
  const edHandlers = new Map();
  const ceEd = attachNoReflowInnerText({
    tagName: 'DIV',
    hidden: false,
    isConnected: true,
    style: {},
    childNodes: [mkNode('P', [mkNode('BR')])],
    firstChild: null,
    closest: () => null,
    getAttribute: (k) => (k === 'data-lexical-editor' ? 'true' : null),
    contains: (n) => n === ceEd,
    appendChild(n) { this.childNodes.push(n); this.firstChild = this.childNodes[0] || null; return n; },
    removeChild(n) { const i = this.childNodes.indexOf(n); if (i >= 0) this.childNodes.splice(i, 1); this.firstChild = this.childNodes[0] || null; return n; },
    addEventListener(t, fn) { (edHandlers.get(t) || edHandlers.set(t, []).get(t)).push(fn); },
    removeEventListener(t, fn) { const a = edHandlers.get(t) || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
    dispatchEvent(ev) { for (const fn of [...(edHandlers.get(ev.type) || [])]) fn(ev); return true; },
  });
  ceEd.firstChild = ceEd.childNodes[0];
  const rootBox = {
    tagName: 'DIV',
    hidden: false,
    isConnected: true,
    style: {},
    closest: () => null,
    getAttribute: () => null,
    querySelectorAll: () => [ceEd],
    addEventListener() {},
    removeEventListener() {},
  };
  let cascadeAllQueries = 0;
  const docCidNode = { closest: () => null, getAttribute: (k) => (k === 'data-cascade-id' ? 'doc-cached-1' : null) };
  const doc = {
    hidden: false,
    visibilityState: 'visible',
    documentElement: { isConnected: true },
    addEventListener() {},
    removeEventListener() {},
    querySelector: () => null,
    querySelectorAll: (sel) => {
      if (String(sel).includes('data-cascade-id')) {
        cascadeAllQueries += 1;
        return [docCidNode];
      }
      return [rootBox];
    },
  };
  const win = {
    location: { pathname: '/workspace', search: '', hash: '' },
    document: doc,
    history: { pushState() {}, replaceState() {} },
    addEventListener() {},
    removeEventListener() {},
  };
  const calls = [];
  const rt = client.createRuntime({
    window: win,
    document: doc,
    call: (action, payload) => { calls.push({ action, payload }); return Promise.resolve({ ok: true, text: '', found: false }); },
    config: { composerDrafts: 'on' },
  });
  await flushMicrotasks();
  assert.equal(cascadeAllQueries, 1, 'refreshTargets probes document [data-cascade-id] once');

  // Type multiline Chinese text and blur without triggering innerText or extra doc.querySelectorAll
  ceEd.childNodes = [mkNode('P', [mkText('第一行')]), mkNode('P', [mkNode('BR')]), mkNode('P', [mkText('第三行')])];
  for (let i = 0; i < 10; i++) {
    ceEd.dispatchEvent(fakeEvent('keydown', { key: 'a', target: ceEd }));
    ceEd.dispatchEvent(fakeEvent('input', { target: ceEd }));
    ceEd.dispatchEvent(fakeEvent('keyup', { key: 'a', target: ceEd }));
  }
  ceEd.dispatchEvent(fakeEvent('blur', { target: ceEd }));
  await flushMicrotasks();
  assert.equal(cascadeAllQueries, 1, 'repeated keystrokes must reuse cachedDocCid with 0 extra doc.querySelectorAll');
  const up = calls.filter((c) => c.action === 'drafts-upsert').pop();
  assert.equal(up?.payload?.scopeKey, 'c:doc-cached-1');
  assert.equal(up?.payload?.text, '第一行\n\n第三行');

  // Clear to placeholder <p><br></p> -> isEmptyText triggers immediate drafts-delete
  ceEd.dispatchEvent(fakeEvent('keydown', { key: 'Backspace', target: ceEd }));
  ceEd.childNodes = [mkNode('P', [mkNode('BR')])];
  ceEd.dispatchEvent(fakeEvent('input', { target: ceEd }));
  await flushMicrotasks();
  assert.equal(calls.filter((c) => c.action === 'drafts-delete' && c.payload.scopeKey === 'c:doc-cached-1').length, 1);
  rt.destroy();
});

test('26. P1-1 regression: daemon stop drains drafts before PID release, RPC waits for disk commit, and write errors keep delta retryable', async (t) => {
  const dir = makeTmpDir('prism-drafts-p1-1-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, DRAFTS_STORE_FILENAME);
  const { DaemonLoop } = await import('../src/daemon/daemon-loop.mjs');

  const store = new ComposerDraftsStore({ filePath: file, debounceMs: 500 });
  const order = [];
  const origFlush = store.flush.bind(store);
  store.flush = async (...args) => { order.push('flush'); return origFlush(...args); };

  const orch = new ChannelOrchestrator({
    rootDir: dir,
    sessionRegistry: { sessions: new Map() },
    composerDraftsStore: store,
    getCdp: () => ({ readConfig: () => ({ ...cdp.DEFAULT_CONFIG, composerDrafts: 'on' }), validateConfigEntry: () => true, reconcileConfigAliases: (v) => v, invalidateConfigCache: () => {} }),
  });
  const daemon = new DaemonLoop({
    sessionRegistry: { sessions: new Map(), clearAllTimers() {}, hostFsmState: 'RUNNING' },
    channelOrchestrator: orch,
    telemetrySubsystem: { flushUsageDiskCache() {}, async disposeAll() {} },
    updateStorageSubsystem: { triggerDetachedExitArchiveSync() {}, stopTimers() {} },
    pidLock: { releaseOwnership() { order.push('releaseOwnership'); } },
    relaunchGuard: {},
    getCdp: () => ({ readConfig: () => ({ ...cdp.DEFAULT_CONFIG, composerDrafts: 'on' }) }),
  });
  daemon._detachAll = async () => {};

  // Queue debounced write with long 500ms debounce, then immediately trigger daemon.stop()
  await store.upsertAsync('c:shutdown-keep', 'must survive stop', 1001, 1, 'cli_stop');
  assert.equal(fs.existsSync(file), false);
  await daemon.stop();
  assert.deepEqual(order, ['flush', 'releaseOwnership'], 'daemon.stop must drain drafts store BEFORE releasing PID lock');
  assert.equal(new ComposerDraftsStore({ filePath: file }).load('c:shutdown-keep').text, 'must survive stop');

  // RPC confirmation waits for disk commit; EIO failure rejects coalesced RPCs while preserving dirty delta for retry
  const file2 = path.join(dir, 'rpc-eio-drafts.json');
  const rpcStore = new ComposerDraftsStore({ filePath: file2, debounceMs: 25 });
  t.after(() => rpcStore.dispose({ flush: false }));
  const origCommit = rpcStore._commitAsync.bind(rpcStore);
  let failWrites = true;
  let commitCalls = 0;
  rpcStore._commitAsync = async (...args) => {
    commitCalls += 1;
    if (failWrites) throw new Error('EIO: simulated disk full');
    return origCommit(...args);
  };
  const evals = [];
  const rpc = {
    getCdp: () => ({ readConfig: () => ({ composerDrafts: 'on' }), shouldEnableComposerDrafts: () => true }),
    channelOrchestrator: { getComposerDraftsStore: () => rpcStore, ensureComposerDraftsStore: () => rpcStore },
  };
  const entry = { session: { send: async (m) => { evals.push(m); return {}; } }, contextFrames: new Map(), sidebarDocument: 1 };
  const helpers = { isTrustedHostContext: () => true, sendFireAndForgetEval: async (_s, expr) => { evals.push(expr); } };

  const p1 = handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 1, action: 'drafts-upsert', payload: { scopeKey: 'c:err1', text: 'val-1', rev: 1, clientId: 'cA' } }), undefined, helpers);
  const p2 = handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 2, action: 'drafts-upsert', payload: { scopeKey: 'c:err2', text: 'val-2', rev: 1, clientId: 'cA' } }), undefined, helpers);
  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.ok, false, 'RPC must NOT confirm ok:true when disk write fails');
  assert.equal(r2.ok, false, 'Coalesced RPC must ALSO fail on disk write failure');
  assert.match(String(r1.error), /EIO/);
  assert.equal(commitCalls, 1, 'Same-window RPCs share coalesced batch commit');
  assert.equal(fs.existsSync(file2), false);

  failWrites = false;
  const r3 = await handleComposerDraftsBinding(rpc, entry, JSON.stringify({ id: 3, action: 'drafts-upsert', payload: { scopeKey: 'c:err3', text: 'val-3', rev: 1, clientId: 'cA' } }), undefined, helpers);
  assert.equal(r3.ok, true);
  const verify = new ComposerDraftsStore({ filePath: file2 });
  assert.equal(verify.load('c:err1').text, 'val-1', 'Unconfirmed delta from failed write must retry and land');
  assert.equal(verify.load('c:err2').text, 'val-2');
  assert.equal(verify.load('c:err3').text, 'val-3');
});

test('27. P1-2 regression: cold-read pause + clearAsync epoch barrier & in-flight commit + disableAndPurgeAsync barrier', async (t) => {
  const dir = makeTmpDir('prism-drafts-p1-2-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, DRAFTS_STORE_FILENAME);

  const store = new ComposerDraftsStore({ filePath: file, debounceMs: 10 });
  t.after(() => store.dispose({ flush: false }));
  let releaseColdRead;
  const origEnsure = store._ensureLoadedAsync.bind(store);
  store._ensureLoadedAsync = () => new Promise((r) => { releaseColdRead = () => r(origEnsure()); });

  const staleUpsertP = store.upsertAsync('c:stale', 'zombie-after-clear', 100, 1, 'cli1');
  await flushMicrotasks();
  const clearP = store.clearAsync();
  releaseColdRead();
  const [upRes, clrRes] = await Promise.all([staleUpsertP, clearP]);
  assert.equal(upRes.ok, false);
  assert.equal(clrRes.ok, true);
  await store.flush();
  assert.equal(new ComposerDraftsStore({ filePath: file }).load('c:stale').found, false, 'cold-read upsert interrupted by clearAsync must not resurrect');

  // In-flight commit interleaved with disableAndPurgeAsync (composerDrafts -> off) must wait for commit then unlink
  const store2 = new ComposerDraftsStore({ filePath: file, debounceMs: 10 });
  t.after(() => store2.dispose({ flush: false }));
  let commitStarted, releaseCommit;
  const commitGate = new Promise((r) => { commitStarted = r; });
  const origCommit = store2._commitAsync.bind(store2);
  store2._commitAsync = async (...args) => {
    commitStarted();
    await new Promise((r) => { releaseCommit = r; });
    return origCommit(...args);
  };
  await store2.upsertAsync('c:purge-race', 'in-flight-write', 200, 1, 'cli2');
  const flushP = store2.flush();
  await commitGate;

  const orch = new ChannelOrchestrator({
    rootDir: dir,
    sessionRegistry: { sessions: new Map() },
    composerDraftsStore: store2,
    getCdp: () => ({ readConfig: () => ({ ...cdp.DEFAULT_CONFIG, composerDrafts: 'off' }), validateConfigEntry: () => true, reconcileConfigAliases: (v) => v, invalidateConfigCache: () => {} }),
  });
  const purgeP = orch.releaseComposerDraftsOnOff({ purge: true });
  releaseCommit();
  await Promise.all([flushP.catch(() => {}), purgeP]);
  assert.equal(fs.existsSync(file), false, 'purge barrier must unlink AFTER in-flight commit settles without resurrection');
  assert.equal((await store2.upsertAsync('c:after-off', 'denied')).ok, false, 'disposed store must reject writes');
});

test('28. P1-3 regression: scope-level delta tracking prevents Store A from overwriting external write & delete from Store B', async (t) => {
  const dir = makeTmpDir('prism-drafts-p1-3-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, DRAFTS_STORE_FILENAME);

  const seed = new ComposerDraftsStore({ filePath: file });
  seed.upsert('c:init', 'seed-init', 100);
  seed.upsert('c:pre-del', 'deleted-externally-by-b', 101);
  seed.upsert('c:del-a', 'deleted-by-a', 102);

  const storeA = new ComposerDraftsStore({ filePath: file, debounceMs: 200 });
  const storeB = new ComposerDraftsStore({ filePath: file, debounceMs: 10 });
  t.after(() => { storeA.dispose({ flush: false }); storeB.dispose({ flush: false }); });

  assert.equal((await storeA.loadAsync('c:init')).text, 'seed-init');
  await storeA.upsertAsync('c:dirty-a', 'draft-from-a', 200, 1, 'cliA');
  await storeA.deleteAsync('c:del-a', 2, 'cliA');

  // After Store A loaded AND became dirty, Store B creates c:ext-keep and deletes c:pre-del directly on disk
  storeB.upsert('c:ext-keep', 'external-from-b', 300);
  storeB.delete('c:pre-del');

  await storeA.flush();
  const after = new ComposerDraftsStore({ filePath: file });
  assert.equal(after.load('c:init').text, 'seed-init');
  assert.equal(after.load('c:ext-keep').text, 'external-from-b', 'Store A flush must preserve Store B concurrent write');
  assert.equal(after.load('c:pre-del').found, false, 'Store A flush must NOT resurrect Store B external delete');
  assert.equal(after.load('c:dirty-a').text, 'draft-from-a', 'Store A dirty upsert must persist');
  assert.equal(after.load('c:del-a').found, false, 'Store A dirty delete must persist');
});

test('29. P1-4 regression: in-place same-URL [data-cascade-id] DOM mutation invalidates cachedDocCid synchronously & rejects late load', async () => {
  const mkEl = (idVal) => {
    const attrs = new Map(idVal ? [['data-cascade-id', idVal]] : []);
    return {
      isConnected: true, closest: () => null,
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => { attrs.set(k, String(v)); },
    };
  };
  const docCidNode = mkEl('conv-a');
  const edHandlers = new Map();
  let val = '';
  const ed = {
    tagName: 'TEXTAREA', hidden: false, isConnected: true, style: {},
    get value() { return val; }, set value(v) { val = String(v); },
    closest: () => null, getAttribute: () => null, contains: (n) => n === ed,
    addEventListener(t, fn) { (edHandlers.get(t) || edHandlers.set(t, []).get(t)).push(fn); },
    removeEventListener(t, fn) { const a = edHandlers.get(t) || []; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
    dispatchEvent(ev) { for (const fn of [...(edHandlers.get(ev.type) || [])]) fn(ev); return true; },
  };
  const rootBox = { tagName: 'DIV', hidden: false, isConnected: true, style: {}, closest: () => null, getAttribute: () => null, querySelectorAll: () => [ed], addEventListener() {}, removeEventListener() {} };
  let moCalls = [];
  class MockMO {
    constructor(cb) { this.cb = cb; }
    observe(t, opts) { moCalls.push({ t, opts }); }
    disconnect() {}
  }
  const doc = {
    hidden: false, visibilityState: 'visible', documentElement: { isConnected: true },
    addEventListener() {}, removeEventListener() {}, querySelector: () => null,
    querySelectorAll: (sel) => (String(sel).includes('data-cascade-id') ? [docCidNode] : [rootBox]),
  };
  const win = { MutationObserver: MockMO, location: { pathname: '/workspace', search: '', hash: '' }, document: doc, history: { pushState() {}, replaceState() {} }, addEventListener() {}, removeEventListener() {} };
  const calls = [];
  const deferredLoads = [];
  const rt = client.createRuntime({
    window: win, document: doc, config: { composerDrafts: 'on' },
    call: (action, payload) => {
      calls.push({ action, payload });
      if (action === 'drafts-load') return new Promise((resolve) => deferredLoads.push({ scope: payload.scopeKey, resolve }));
      return Promise.resolve({ ok: true });
    },
  });
  await flushMicrotasks();
  assert.ok(moCalls.some((m) => m.opts && m.opts.attributes === true && m.opts.attributeFilter?.includes('data-cascade-id')), 'MO must observe data-cascade-id attribute');

  // Same URL, in-place attribute mutation conv-a -> conv-b BEFORE late conv-a load resolves
  assert.equal(deferredLoads.length, 1);
  assert.equal(deferredLoads[0].scope, 'c:conv-a');
  docCidNode.setAttribute('data-cascade-id', 'conv-b');
  deferredLoads[0].resolve({ ok: true, text: 'STALE_CONV_A' });
  await flushMicrotasks();
  assert.equal(val, '', 'late conv-a draft must NOT fill after in-place data-cascade-id mutation to conv-b');

  // Resolve conv-b empty, then mutate conv-b -> conv-c in-place BEFORE typing (without triggering MO)
  const loadB = deferredLoads.find((l) => l.scope === 'c:conv-b');
  assert.ok(loadB, 'rebound scope must request conv-b load');
  loadB.resolve({ ok: true, text: '' });
  await flushMicrotasks();

  docCidNode.setAttribute('data-cascade-id', 'conv-c');
  val = 'fresh draft for conv-c';
  ed.dispatchEvent(fakeEvent('keydown', { key: 'a', target: ed }));
  ed.dispatchEvent(fakeEvent('input', { target: ed }));
  ed.dispatchEvent(fakeEvent('blur', { target: ed }));
  await flushMicrotasks();
  const loadC = deferredLoads.find((l) => l.scope === 'c:conv-c');
  assert.ok(loadC, 'synchronous input rebind must request conv-c load');
  loadC.resolve({ ok: true, text: 'old-c-disk-draft' });
  await flushMicrotasks();
  const upserts = calls.filter((c) => c.action === 'drafts-upsert');
  assert.equal(upserts[upserts.length - 1]?.payload?.scopeKey, 'c:conv-c', 'input after in-place attribute mutation must bind and upsert to conv-c synchronously');
  assert.equal(upserts[upserts.length - 1]?.payload?.text, 'fresh draft for conv-c');
  assert.equal(upserts.some((c) => c.payload?.scopeKey === 'c:conv-b'), false);
  rt.destroy();
});

test('30. B8-4 regression: clearAsync drains before shutdown disposes, and shutdown/runFlushLoop leave 0 lingering debounce timers', async (t) => {
  const dir = makeTmpDir('prism-drafts-b8-4-');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, DRAFTS_STORE_FILENAME);

  // 1) clearAsync + concurrent shutdown must drain clearAsync completely before setting _disposed
  const seed = new ComposerDraftsStore({ filePath: file });
  seed.upsert('c:old', 'stale-entry-must-clear', 100);
  const store1 = new ComposerDraftsStore({ filePath: file, debounceMs: 500 });
  t.after(() => store1.dispose({ flush: false }));
  let commitEntered, releaseClearCommit;
  const enteredP = new Promise((r) => { commitEntered = r; });
  const origCommit1 = store1._commitAsync.bind(store1);
  store1._commitAsync = async (...args) => {
    commitEntered();
    await new Promise((r) => { releaseClearCommit = r; });
    return origCommit1(...args);
  };

  const clearP = store1.clearAsync();
  await enteredP;
  const shutP = store1.shutdown();
  await flushMicrotasks();
  assert.equal(store1._disposed, false, 'shutdown must wait for in-flight clearAsync before disposing');
  releaseClearCommit();
  const [clearRes, shutRes] = await Promise.all([clearP, shutP]);
  assert.deepEqual(clearRes, { ok: true, count: 0 });
  assert.equal(shutRes.ok, true);
  assert.equal(store1._disposed, true);
  assert.equal(store1._flushTimer, null);
  assert.equal(new ComposerDraftsStore({ filePath: file }).load('c:old').found, false, 'cleared draft must be erased on disk');

  // 2) Concurrent upsert + waitForPersist during _runFlushLoop must clear _flushTimer before exit
  const file2 = path.join(dir, 'timer-drain.json');
  const store2 = new ComposerDraftsStore({ filePath: file2, debounceMs: 350 });
  t.after(() => store2.dispose({ flush: false }));
  let iter1Entered, releaseIter1;
  const iter1Gate = new Promise((r) => { iter1Entered = r; });
  const origCommit2 = store2._commitAsync.bind(store2);
  let callIdx = 0;
  store2._commitAsync = async (...args) => {
    callIdx += 1;
    if (callIdx === 1) {
      iter1Entered();
      await new Promise((r) => { releaseIter1 = r; });
    }
    return origCommit2(...args);
  };
  await store2.upsertAsync('c:first', 'v1', 100, 1, 'cliA');
  const flushP = store2.flush();
  await iter1Gate;

  await store2.upsertAsync('c:second', 'v2', 200, 1, 'cliA');
  assert.ok(store2._flushTimer, 'concurrent upsert armed debounce timer during active flush');
  const waitP = store2.waitForPersist();
  releaseIter1();
  await Promise.all([flushP, waitP]);
  assert.equal(store2._flushTimer, null, '_runFlushLoop exit must clear any 350ms debounce timer armed concurrently');
  assert.equal(new ComposerDraftsStore({ filePath: file2 }).load('c:second').text, 'v2');

  // 3) In-flight upsert finishing while shutdown() is waiting must NOT arm _flushTimer
  const store3 = new ComposerDraftsStore({ filePath: file2, debounceMs: 350 });
  t.after(() => store3.dispose({ flush: false }));
  let releaseLoad3;
  const origEnsure3 = store3._ensureLoadedAsync.bind(store3);
  store3._ensureLoadedAsync = () => new Promise((r) => { releaseLoad3 = () => r(origEnsure3()); });
  const up3 = store3.upsertAsync('c:third', 'v3', 300, 1, 'cliB');
  await flushMicrotasks();
  const shut3 = store3.shutdown();
  releaseLoad3();
  const [up3Res, shut3Res] = await Promise.all([up3, shut3]);
  assert.equal(up3Res.ok, true);
  assert.equal(shut3Res.ok, true);
  assert.equal(store3._flushTimer, null, 'shutdown must leave 0 armed _flushTimer');
  assert.equal((await store3.waitForPersist()).ok, false, 'disposed waitForPersist must not re-arm timer or resurrect');
  assert.equal(store3._flushTimer, null);
  assert.equal(new ComposerDraftsStore({ filePath: file2 }).load('c:third').text, 'v3');
});

test('31. #394: Lexical async microtask paste prevents double-paste, deferred empty fallback runs once, and Home submit + unmount -> /c/<uuid> clears home draft while sidebar click preserves it', async () => {
  // (a) Lexical pasteEv.defaultPrevented === true with async microtask commit -> pasted once, 0 execCommand
  class FakeDT {
    constructor() { this.map = new Map(); }
    setData(t, v) { this.map.set(t, v); }
    getData(t) { return this.map.get(t) || ''; }
  }
  class FakeClipEv {
    constructor(type, init) {
      this.type = type;
      this.bubbles = Boolean(init?.bubbles);
      this.cancelable = Boolean(init?.cancelable);
      this.clipboardData = init?.clipboardData || null;
      this.defaultPrevented = false;
    }
    preventDefault() { this.defaultPrevented = true; }
  }
  const fakeBody = { tagName: 'BODY' };
  const fakeWin = { DataTransfer: FakeDT, ClipboardEvent: FakeClipEv };

  let lexCommits = 0;
  let execCallsA = 0;
  const lexAsync = {
    tagName: 'DIV',
    isConnected: true,
    __lexicalTextContent: '',
    childNodes: [],
    firstChild: null,
    getAttribute: (k) => (k === 'data-lexical-editor' ? 'true' : null),
    focus() {},
    blur() {},
    dispatchEvent(ev) {
      if (ev.type === 'paste') {
        const txt = ev.clipboardData.getData('text/plain');
        ev.preventDefault();
        Promise.resolve().then(() => {
          lexCommits += 1;
          lexAsync.__lexicalTextContent += txt;
        });
      }
      return !ev.defaultPrevented;
    },
  };
  const docA = {
    activeElement: lexAsync,
    body: fakeBody,
    documentElement: {},
    createRange: () => ({ selectNodeContents() {} }),
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    execCommand: () => { execCallsA += 1; return true; },
  };
  assert.equal(client.writeEditorPlainText(fakeWin, docA, lexAsync, 'async draft'), true);
  assert.equal(execCallsA, 0, 'accepted async Lexical paste must not run sync execCommand');
  await flushMicrotasks();
  assert.equal(lexCommits, 1);
  assert.equal(lexAsync.__lexicalTextContent, 'async draft', 'async Lexical commit must land text exactly once');
  assert.equal(execCallsA, 0, 'microtask check must skip execCommand when Lexical already committed');

  // (b) pasteEv.defaultPrevented === true with still-empty editor on microtask -> single execCommand fallback
  const execCallsB = [];
  const lexStillEmpty = {
    tagName: 'DIV',
    isConnected: true,
    __lexicalTextContent: '',
    childNodes: [],
    firstChild: null,
    getAttribute: (k) => (k === 'data-lexical-editor' ? 'true' : null),
    focus() {},
    blur() {},
    dispatchEvent(ev) {
      if (ev.type === 'paste') ev.preventDefault();
      return !ev.defaultPrevented;
    },
  };
  const docB = {
    activeElement: lexStillEmpty,
    body: fakeBody,
    documentElement: {},
    createRange: () => ({ selectNodeContents() {} }),
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
    execCommand: (cmd, _ui, val) => { execCallsB.push([cmd, val ?? '']); return true; },
  };
  assert.equal(client.writeEditorPlainText(fakeWin, docB, lexStillEmpty, 'line 1\nline 2'), true);
  assert.equal(execCallsB.length, 0);
  await flushMicrotasks();
  assert.deepEqual(execCallsB, [['insertText', 'line 1'], ['insertLineBreak', ''], ['insertText', 'line 2']]);

  // (c) Home submit followed by Home editor unmount & /c/<uuid> navigation clears home:... draft;
  //     manual sidebar switch preserves home:... draft (even without submit or after sidebar click).
  const env = createFakeEnv({ pathname: '/home', search: '?project=ws-394' });
  const docListeners = new Map();
  let homeMounted = true;
  let convEd = null;
  const patchedDoc = {
    ...env.doc,
    addEventListener(type, fn, cap) {
      env.doc.addEventListener(type, fn, cap);
      if (cap) (docListeners.get(type) || docListeners.set(type, []).get(type)).push(fn);
    },
    querySelectorAll: (sel) => {
      if (String(sel).includes('agent-input-box')) {
        return homeMounted ? [env.root] : (convEd ? [convEd.root] : []);
      }
      return [];
    },
  };
  const rt = client.createRuntime({ window: env.win, document: patchedDoc, call: env.call, config: { composerDrafts: 'on' } });
  await flushMicrotasks();
  env.takeLoad('home:ws-394')?.resolve({ ok: true, text: '', found: false });
  await flushMicrotasks();

  env.typeInto('launch from home and unmount');
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Enter', target: env.editor }));

  // Unmount Home editor immediately (while text inside detached node was NOT cleared synchronously!)
  homeMounted = false;
  env.editor.isConnected = false;
  rt.refreshTarget();
  await flushMicrotasks();

  // Navigate to /c/<uuid> with a newly mounted conversation editor
  const convEdNode = {
    ...env.editor,
    value: '',
    isConnected: true,
  };
  convEd = {
    root: {
      ...env.root,
      querySelectorAll: () => [convEdNode],
      contains: (n) => n === convEdNode,
    },
  };
  env.win.location.pathname = '/c/11111111-2222-4333-8444-555555555555';
  env.win.location.search = '';
  env.win.history.pushState({}, '', env.win.location.pathname);
  rt.refreshTarget();
  await flushMicrotasks();

  const homeDeletes = env.actions.filter((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'home:ws-394');
  assert.equal(homeDeletes.length, 1, 'Home submit followed by Home editor unmount + /c/<uuid> navigation must clear home:ws-394 draft');

  // Manual sidebar switch without submit preserves home:... draft
  homeMounted = true;
  convEd = null;
  env.editor.isConnected = true;
  env.editor.value = '';
  env.win.location.pathname = '/home';
  env.win.location.search = '?project=ws-394-keep';
  rt.refreshTarget();
  await flushMicrotasks();
  env.takeLoad('home:ws-394-keep')?.resolve({ ok: true, text: '', found: false });
  await flushMicrotasks();

  env.typeInto('keep via sidebar switch');
  const sidebarRow = { closest: (sel) => (String(sel).includes('conversation-list-sidebar') ? {} : null) };
  for (const fn of docListeners.get('click') || []) fn(fakeEvent('click', { target: sidebarRow }));
  homeMounted = false;
  env.editor.isConnected = false;
  env.win.location.pathname = '/c/22222222-3333-4444-8555-666666666666';
  env.win.location.search = '';
  rt.refreshTarget();
  await flushMicrotasks();

  assert.equal(
    env.actions.some((a) => a.action === 'drafts-upsert' && a.payload.scopeKey === 'home:ws-394-keep' && a.payload.text === 'keep via sidebar switch'),
    true,
    'manual sidebar switch without submit must flush and preserve home draft'
  );
  assert.equal(
    env.actions.some((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'home:ws-394-keep'),
    false,
    'manual sidebar switch must never delete home draft'
  );

  // Also test: failed/rejected Enter submit followed by clicking sidebar before unmount must clear lastHomeSubmitIntent
  homeMounted = true;
  convEd = null;
  env.editor.isConnected = true;
  env.editor.value = '';
  env.win.location.pathname = '/home';
  env.win.location.search = '?project=ws-394-keep2';
  rt.refreshTarget();
  await flushMicrotasks();
  env.takeLoad('home:ws-394-keep2')?.resolve({ ok: true, text: '', found: false });
  await flushMicrotasks();

  env.typeInto('rejected enter then sidebar click');
  env.editor.dispatchEvent(fakeEvent('keydown', { key: 'Enter', target: env.editor }));
  for (const fn of docListeners.get('click') || []) fn(fakeEvent('click', { target: sidebarRow }));
  homeMounted = false;
  env.editor.isConnected = false;
  env.win.location.pathname = '/c/33333333-4444-4555-8666-777777777777';
  env.win.location.search = '';
  rt.refreshTarget();
  await flushMicrotasks();

  assert.equal(
    env.actions.some((a) => a.action === 'drafts-upsert' && a.payload.scopeKey === 'home:ws-394-keep2' && a.payload.text === 'rejected enter then sidebar click'),
    true,
    'sidebar click after rejected Enter must clear lastHomeSubmitIntent and flush home draft'
  );
  assert.equal(
    env.actions.some((a) => a.action === 'drafts-delete' && a.payload.scopeKey === 'home:ws-394-keep2'),
    false,
    'sidebar click after rejected Enter must prevent false home draft deletion on unmount'
  );
  rt.destroy();
});

test('34. Round 2: isVisible rect guard, findActiveComposerEditor (floating expand & main-hidden), and annotation-basket z-index 9998', async () => {
  const domMod = require(path.join(ROOT, 'vendor', 'composer-drafts', 'composer-drafts-dom.js'));
  const mkEl = (tag, attrs = {}) => {
    const kids = [];
    const cls = new Set(String(attrs.class || '').split(/\s+/).filter(Boolean));
    const el = {
      tagName: tag.toUpperCase(),
      nodeType: 1,
      style: {},
      children: kids,
      parentElement: null,
      attributes: new Map(Object.entries(attrs)),
      _rect: { width: 200, height: 40 },
      _listeners: new Map(),
      classList: { contains: (c) => cls.has(c), add: (c) => cls.add(c), remove: (c) => cls.delete(c) },
      getAttribute: (k) => (k === 'class' ? Array.from(cls).join(' ') : (el.attributes.get(k) ?? null)),
      setAttribute: (k, v) => { el.attributes.set(k, String(v)); if (k === 'class') { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach((c) => cls.add(c)); } },
      removeAttribute: (k) => el.attributes.delete(k),
      hasAttribute: (k) => el.attributes.has(k),
      getBoundingClientRect: () => el._rect,
      appendChild: (c) => { c.parentElement = el; kids.push(c); return c; },
      remove: () => { if (el.parentElement) { const i = el.parentElement.children.indexOf(el); if (i >= 0) el.parentElement.children.splice(i, 1); el.parentElement = null; } },
      addEventListener: (t, fn) => { if (!el._listeners.has(t)) el._listeners.set(t, []); el._listeners.get(t).push(fn); },
      removeEventListener: (t, fn) => { const a = el._listeners.get(t); if (a) { const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); } },
      dispatchEvent: (ev) => { for (const fn of (el._listeners.get(ev.type) || [])) fn(ev); return !ev.defaultPrevented; },
      closest: (sel) => {
        let cur = el;
        while (cur) {
          if (sel.split(',').some((p) => {
            const m = p.trim().match(/^\[([^=\]]+)(?:="([^"]*)")?\]$/);
            return m && (m[2] !== undefined ? cur.getAttribute(m[1]) === m[2] : cur.hasAttribute(m[1]));
          })) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelector: (sel) => el.querySelectorAll(sel)[0] || null,
      querySelectorAll: (sel) => {
        const out = [];
        const parts = sel.split(',').map((s) => s.trim());
        const matchOne = (node, p) => {
          const segs = p.split(/\s+/);
          const tail = segs[segs.length - 1];
          const okTail = (() => {
            if (tail === 'textarea') return node.tagName === 'TEXTAREA';
            let tRest = tail;
            const clsM = tRest.match(/^\.([a-zA-Z0-9_-]+)/);
            if (clsM) {
              if (!node.classList.contains(clsM[1])) return false;
              tRest = tRest.slice(clsM[0].length);
            }
            const attrMatch = tRest.match(/^\[([^=\]]+)(?:="([^"]*)")?\](?:\[([^=\]]+)(?:="([^"]*)")?\])?$/);
            if (!attrMatch) return false;
            const a1 = attrMatch[2] !== undefined ? node.getAttribute(attrMatch[1]) === attrMatch[2] : node.hasAttribute(attrMatch[1]);
            if (!a1) return false;
            if (!attrMatch[3]) return true;
            return attrMatch[4] !== undefined ? node.getAttribute(attrMatch[3]) === attrMatch[4] : node.hasAttribute(attrMatch[3]);
          })();
          if (!okTail) return false;
          if (segs.length === 1) return true;
          let anc = node.parentElement;
          while (anc) {
            if (matchOne(anc, segs.slice(0, -1).join(' '))) return true;
            anc = anc.parentElement;
          }
          return false;
        };
        const walk = (n) => { for (const c of n.children) { if (parts.some((p) => matchOne(c, p))) out.push(c); walk(c); } };
        walk(el);
        return out;
      },
    };
    return el;
  };

  const doc = mkEl('body');
  doc.body = doc;
  doc.documentElement = mkEl('html');
  doc.createElement = (t) => mkEl(t);
  doc.getElementById = (id) => {
    const walk = (n) => { if (n.getAttribute('id') === id) return n; for (const c of n.children) { const h = walk(c); if (h) return h; } return null; };
    return walk(doc);
  };
  const win = {
    getComputedStyle: (el) => ({ display: el.style.display || 'block', visibility: el.style.visibility || 'visible', opacity: el.style.opacity || '1' }),
    setTimeout: (fn) => { fn(); return 1; },
  };

  // 1) isVisible rejects zero-sized rect (collapsed/hidden main composer)
  const zeroEd = mkEl('div', { 'data-lexical-editor': 'true', contenteditable: 'true' });
  zeroEd._rect = { width: 0, height: 0 };
  assert.equal(domMod.isVisible(zeroEd), false);

  // 2) Maximized side sheet + collapsed floating composer -> expands & returns floating editor
  const sheet = mkEl('div', { class: 'agy-sheet', 'data-side-panel-maximized': 'true' });
  const floating = mkEl('div', { 'data-testid': 'aux-pane-floating-composer', 'data-mode': 'collapsed' });
  const toggleBtn = mkEl('button', { 'data-testid': 'aux-pane-floating-composer-trigger' });
  toggleBtn.click = () => {
    floating.setAttribute('data-mode', 'expanded');
    const fe = mkEl('div', { 'data-lexical-editor': 'true', contenteditable: 'true', textContent: '' });
    fe.textContent = '';
    floating.appendChild(fe);
  };
  floating.appendChild(toggleBtn);
  sheet.appendChild(floating);
  const mainBox = mkEl('div', { 'data-testid': 'agent-input-box' });
  mainBox.appendChild(zeroEd);
  doc.appendChild(sheet);
  doc.appendChild(mainBox);

  const hit = await domMod.findActiveComposerEditor(doc, win);
  assert.equal(hit?.target, 'floating');
  assert.equal(hit?.rootEl, floating);

  // 3) No floating composer while maximized & main hidden -> main-hidden fallback
  floating.remove();
  const hiddenHit = await domMod.findActiveComposerEditor(doc, win);
  assert.equal(hiddenHit?.target, 'main-hidden');
  assert.equal(hiddenHit?.editor, zeroEd);

  // 4) Annotation basket stylesheet z-index 9998 + toast on main-hidden + hot-reload upgrade
  const abSrc = fs.readFileSync(path.join(ROOT, 'src', 'runtime', 'annotation-basket.js'), 'utf8');
  assert.ok(abSrc.includes('z-index:9998'), 'annotation-basket dock must use z-index:9998');
  assert.ok(abSrc.includes('writtenMainHidden'), 'annotation-basket must guard main-hidden dispatch with toast');
  const staleStyle = mkEl('style', { id: 'ag-prism-annotation-basket-css' });
  staleStyle.textContent = '.ag-ab-dock{z-index:9991}';
  doc.head = doc;
  doc.appendChild(staleStyle);
  const oldInst = {
    getOwners: () => ['side-stage'],
    resolveScopeKey: () => 'global',
    list: () => [{ id: 'a1', kind: 'visual-box', scopeKey: 'global', sourceLabel: 'Area', note: 'Fix gap' }],
    release: () => 0,
  };
  const sb = {
    document: doc,
    window: null,
    globalThis: null,
    setTimeout,
    clearTimeout,
    __agPrismAnnotationBasket: oldInst,
  };
  sb.window = sb;
  sb.globalThis = sb;
  vm.runInNewContext(abSrc, sb);
  assert.equal(sb.__agPrismAnnotationBasket.__rev, 6, 'hot-reload must replace stale singleton with __rev=6');
  assert.equal(sb.__agPrismAnnotationBasket.list('global').length, 1, 'hot-reload must preserve basket items');
  assert.ok(staleStyle.textContent.includes('z-index:9998'), 'hot-reload ensureStyle must overwrite stale CSS');
});

test('35. Round 3: appendEditorPlainText never duplicates existing draft and attachImageFileToEditor pastes PNG File', () => {
  const domMod = require(path.join(ROOT, 'vendor', 'composer-drafts', 'composer-drafts-dom.js'));
  const pasted = [];
  const lex = {
    tagName: 'DIV',
    isContentEditable: true,
    textContent: 'Existing user draft',
    getAttribute: (k) => (k === 'data-lexical-editor' ? 'true' : null),
    focus() {},
    dispatchEvent(ev) { pasted.push(ev); ev.preventDefault(); return false; },
  };
  const fakeDoc = {
    activeElement: null,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
  };
  class FakeDT {
    constructor() { this._map = {}; this._files = []; this.items = { add: (f) => this._files.push(f) }; }
    setData(k, v) { this._map[k] = v; }
    getData(k) { return this._map[k] || ''; }
  }
  class FakeCE { constructor(t, init) { this.type = t; this.clipboardData = init.clipboardData; this.defaultPrevented = false; } preventDefault() { this.defaultPrevented = true; } }
  class FakeFile { constructor(parts, name, opts) { this.parts = parts; this.name = name; this.type = opts?.type || ''; } }
  const fakeWin = { DataTransfer: FakeDT, ClipboardEvent: FakeCE, File: FakeFile };

  assert.equal(domMod.appendEditorPlainText(fakeWin, fakeDoc, lex, '> Quoted snippet'), true);
  assert.equal(pasted.length, 1);
  assert.equal(pasted[0].clipboardData.getData('text/plain'), '\n\n> Quoted snippet', 'appendEditorPlainText must NEVER re-paste existing user draft');

  const pngBlob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' });
  assert.equal(domMod.attachImageFileToEditor(fakeWin, fakeDoc, lex, pngBlob, 'shot.png'), true);
  assert.equal(pasted.length, 2);
  assert.equal(pasted[1].clipboardData._files[0].name, 'shot.png');
  assert.equal(pasted[1].clipboardData._files[0].type, 'image/png');
});

test('36. Round 5: insertNativeQuotePill inserts native contextScopeItemMention node without touching draft & falls back cleanly on non-Lexical', () => {
  const domMod = require(path.join(ROOT, 'vendor', 'composer-drafts', 'composer-drafts-dom.js'));
  const nodeMap = new Map();
  const existingTextNode = { type: 'text', text: 'My existing draft' };
  const para = {
    children: [existingTextNode],
    getChildren() { return this.children; },
    append(...nodes) { this.children.push(...nodes); },
  };
  const root = {
    children: [para],
    getChildren() { return this.children; },
    append(n) { this.children.push(n); },
  };
  nodeMap.set('root', root);

  class FakeTextNode { constructor(t) { this.type = 'text'; this.text = t; this.selectedEnd = false; } selectEnd() { this.selectedEnd = true; } }
  class FakeParaNode { constructor() { this.children = []; } getChildren() { return this.children; } append(...n) { this.children.push(...n); } }
  class FakeMentionNode {
    constructor(data) { this.__key = 'mention_1'; this.__data = data; nodeMap.set(this.__key, this); }
    static importJSON(json) { return new FakeMentionNode(json.data); }
    getKey() { return this.__key; }
  }
  const nodesReg = new Map([
    ['contextScopeItemMention', { klass: FakeMentionNode }],
    ['text', { klass: FakeTextNode }],
    ['paragraph', { klass: FakeParaNode }],
  ]);
  const lexEditor = {
    tagName: 'DIV',
    isContentEditable: true,
    getAttribute: (k) => (k === 'data-lexical-editor' ? 'true' : null),
    focus() {},
    querySelectorAll: () => [],
    __lexicalEditor: {
      _nodes: nodesReg,
      _editorState: { _nodeMap: nodeMap },
      getEditorState() { return this._editorState; },
      update(fn) { fn(); },
    },
  };
  const fakeDoc = {
    activeElement: null,
    createRange: () => ({ selectNodeContents() {}, collapse() {} }),
    getSelection: () => ({ removeAllRanges() {}, addRange() {} }),
  };
  const fakeWin = { Event: class FakeEv { constructor(t) { this.type = t; } } };

  assert.equal(domMod.insertNativeQuotePill(fakeWin, fakeDoc, lexEditor, 'Quoted line 1\nQuoted line 2', 'Quote'), true);
  assert.equal(para.children.length, 3, 'Existing draft must stay intact + mention node + trailing space');
  assert.equal(para.children[0], existingTextNode);
  assert.equal(para.children[1].__key, 'mention_1');
  const parsedScope = JSON.parse(para.children[1].__data.data);
  assert.equal(parsedScope.textBlock.label, 'Quote');
  assert.equal(parsedScope.textBlock.content, 'Quoted line 1\nQuoted line 2');
  assert.equal(para.children[2].text, ' ');
  assert.equal(para.children[2].selectedEnd, true);

  // Non-Lexical fallback appends '> ...' cleanly
  const ta = { tagName: 'TEXTAREA', value: 'Draft', focus() {}, dispatchEvent() {} };
  assert.equal(domMod.insertNativeQuotePill(fakeWin, fakeDoc, ta, 'Fallback line', 'Quote'), true);
  assert.equal(ta.value, 'Draft\n\n> Fallback line\n\n');
});

test('37. Round 6: annotation-basket coord-free pin prompt, idempotent upsert replace, and dock auto-collapse on fill', async () => {
  const mk = (tag) => {
    const attrs = {};
    const listeners = {};
    const n = {
      tagName: String(tag).toUpperCase(),
      attrs,
      children: [],
      parentNode: null,
      parentElement: null,
      hidden: false,
      style: { setProperty() {} },
      _val: '已有草稿 ',
      textContent: '',
      classList: { contains: (c) => String(n.className || '').split(/\s+/).includes(c) },
      className: '',
      setAttribute(k, v) { attrs[k] = String(v); if (k === 'id') n.id = String(v); },
      getAttribute(k) { return k in attrs ? attrs[k] : null; },
      hasAttribute(k) { return k in attrs; },
      removeAttribute(k) { delete attrs[k]; },
      appendChild(c) { c.parentNode = n; c.parentElement = n; n.children.push(c); return c; },
      remove() { if (n.parentNode) n.parentNode.children = n.parentNode.children.filter((x) => x !== n); },
      addEventListener(t, fn) { (listeners[t] = listeners[t] || []).push(fn); },
      removeEventListener() {},
      click() { for (const fn of listeners.click || []) fn({ preventDefault() {}, stopPropagation() {} }); },
      focus() {},
      getBoundingClientRect: () => ({ left: 10, top: 10, width: 320, height: 60 }),
      querySelectorAll(sel) {
        const out = [];
        const walk = (node) => {
          for (const c of node.children) {
            if ((sel.startsWith('.') && c.classList?.contains(sel.slice(1))) || (sel.includes('textarea') && c.tagName === 'TEXTAREA')) out.push(c);
            walk(c);
          }
        };
        walk(n);
        return out;
      },
      querySelector(sel) { return n.querySelectorAll(sel)[0] || null; },
      closest() { return null; },
    };
    return n;
  };
  const doc = mk('html');
  doc.documentElement = doc;
  doc.setAttribute('lang', 'zh-CN');
  doc.lang = 'zh-CN';
  doc.head = mk('head');
  doc.body = mk('body');
  doc.appendChild(doc.head);
  doc.appendChild(doc.body);
  doc.createElement = (t) => mk(t);
  doc.createElementNS = (_ns, t) => mk(t);
  doc.getElementById = (id) => {
    const walk = (node) => { if (node.getAttribute('id') === id || node.id === id) return node; for (const c of node.children) { const h = walk(c); if (h) return h; } return null; };
    return walk(doc);
  };
  doc.querySelector = (sel) => {
    if (String(sel).includes('textarea')) return doc.body.querySelector('textarea');
    if (String(sel).includes('agent-input-box')) return doc.body.children.find((c) => c.getAttribute('data-testid') === 'agent-input-box') || null;
    if (String(sel).startsWith('#')) return doc.getElementById(String(sel).slice(1));
    return doc.body.querySelector(sel);
  };
  doc.querySelectorAll = (sel) => doc.body.querySelectorAll(sel);

  let editorVal = '已有草稿 ';
  const compBox = mk('div');
  compBox.setAttribute('data-testid', 'agent-input-box');
  const ed = mk('textarea');
  Object.defineProperty(ed, 'value', { get: () => editorVal, set: (v) => { editorVal = String(v); } });
  compBox.appendChild(ed);
  doc.body.appendChild(compBox);

  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
    CustomEvent: class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } },
    dispatchEvent() {},
    setTimeout: (fn) => { fn(); return 1; },
    clearTimeout() {},
  };
  doc.defaultView = win;

  const basketMod = require(path.join(ROOT, 'src', 'runtime', 'annotation-basket.js'));
  const ctl = basketMod.createAnnotationBasket({ win, doc, lang: 'zh-CN' });
  try {
    ctl.acquire('r6-test');
    const id1 = ctl.add({
      kind: 'visual-box', badge: '①', isPoint: true,
      rect: { x: 100, y: 120, w: 24, h: 24 }, sourceLabel: 'Page', note: '按钮对比度低',
    });
    assert.ok(id1);
    const prompt1 = ctl.formatPrompt();
    assert.ok(prompt1.startsWith('按截图编号修改：'));
    assert.ok(prompt1.includes('① 按钮对比度低'));
    assert.equal(/\d+x\d+|@\s*\d+/.test(prompt1), false, 'Visual prompt must contain ZERO pixel coords');

    const fillRes1 = await ctl.dispatchToComposer({ mode: 'fill' });
    assert.equal(fillRes1.ok, true);
    assert.equal((editorVal.match(/按截图编号修改：/g) || []).length, 1);

    ctl.add({
      kind: 'visual-box', badge: '②', isPoint: true,
      rect: { x: 200, y: 180, w: 24, h: 24 }, sourceLabel: 'Page', note: '间距调大',
    });
    await ctl.dispatchToComposer({ mode: 'fill' });
    assert.equal((editorVal.match(/按截图编号修改：/g) || []).length, 1, 'Second Fill must idempotently replace prior block instead of duplicating');
    assert.ok(editorVal.includes('① 按钮对比度低') && editorVal.includes('② 间距调大'));
    const dock = doc.querySelector('.ag-ab-dock');
    assert.equal(dock?.getAttribute('data-collapsed'), '1', 'Fill must auto-collapse basket dock');
  } finally {
    ctl.release('r6-test');
  }
});

test('38. P0-2 regression: upsertEditorBlock preserves contextScopeItemMention chips and user draft on Lexical replace', () => {
  const domMod = require(path.join(ROOT, 'vendor', 'composer-drafts', 'composer-drafts-dom.js'));
  class FakeText { constructor(t) { this.type = 'text'; this.text = t; } getType() { return 'text'; } getTextContent() { return this.text; } }
  class FakeMention { constructor() { this.type = 'contextScopeItemMention'; } getType() { return 'contextScopeItemMention'; } getTextContent() { return '@Quote'; } }
  class FakePara {
    constructor(kids = []) { this.children = kids; }
    getChildren() { return this.children; }
    getTextContent() { return this.children.map((c) => c.getTextContent()).join(''); }
    getWritable() { return this; }
    clear() { this.children = []; }
    append(...ns) { this.children.push(...ns); }
    remove() { root.children = root.children.filter((x) => x !== this); }
  }
  const pChip = new FakePara([new FakeText('Keep draft '), new FakeMention()]);
  const pInj = new FakePara([new FakeText('按截图编号修改：\n① 旧注释')]);
  const root = {
    children: [pChip, pInj],
    getChildren() { return this.children; },
    getWritable() { return this; },
  };
  const pasted = [];
  class FakeDT { constructor() { this._m = {}; } setData(k, v) { this._m[k] = v; } getData(k) { return this._m[k] || ''; } }
  class FakeCE { constructor(t, i) { this.type = t; this.clipboardData = i.clipboardData; this.defaultPrevented = false; } preventDefault() { this.defaultPrevented = true; } }
  const fakeWin = { DataTransfer: FakeDT, ClipboardEvent: FakeCE };
  const fakeDoc = { activeElement: null, createRange: () => ({ selectNodeContents() {}, collapse() {} }), getSelection: () => ({ removeAllRanges() {}, addRange() {} }) };
  const lexEd = {
    tagName: 'DIV',
    isContentEditable: true,
    get textContent() { return root.children.map((p) => p.getTextContent()).join('\n'); },
    getAttribute: (k) => (k === 'data-lexical-editor' ? 'true' : null),
    focus() {},
    dispatchEvent(ev) { pasted.push(ev.clipboardData.getData('text/plain')); ev.preventDefault(); return false; },
    __lexicalEditor: {
      _nodes: new Map([['text', { klass: FakeText }], ['paragraph', { klass: FakePara }]]),
      _editorState: { _nodeMap: new Map([['root', root]]) },
      getEditorState() { return this._editorState; },
      update(fn) { fn(); },
    },
  };

  assert.equal(domMod.upsertEditorBlock(fakeWin, fakeDoc, lexEd, '按截图编号修改：\n① 旧注释', '按截图编号修改：\n① 新注释'), true);
  assert.equal(root.children.length, 1, 'Old injected text-only paragraph removed before append');
  assert.equal(pChip.children.some((c) => c.type === 'contextScopeItemMention'), true, 'Existing quote-scope-pill chip MUST remain intact');
  assert.ok(pChip.getTextContent().includes('Keep draft '), 'Existing user draft MUST remain intact');
  assert.ok(pasted.length === 1 && pasted[0].includes('① 新注释') && !pasted[0].includes('Keep draft'), 'Must only paste new block, never duplicate user draft');
});
