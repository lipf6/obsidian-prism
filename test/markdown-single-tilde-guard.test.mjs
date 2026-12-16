import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { collectNativePluginEntries } from '../scripts/build-common.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');
const cdp = require(path.join(ROOT, 'cdp.js'));
const GUARD_PATH = path.join(ROOT, 'src', 'runtime', 'markdown-single-tilde-guard.js');

function makeMiniEl(tag, text = '') {
  const attrs = new Map();
  const children = [];
  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    parentElement: null,
    children,
    _text: text,
    get id() {
      return attrs.get('id') || '';
    },
    set id(v) {
      attrs.set('id', String(v));
    },
    get className() {
      return attrs.get('class') || '';
    },
    set className(v) {
      attrs.set('class', String(v));
    },
    get textContent() {
      if (!children.length) return this._text;
      return children.map((c) => c.textContent ?? c.nodeValue ?? '').join('');
    },
    set textContent(v) {
      this._text = String(v ?? '');
    },
    getAttribute(k) {
      return attrs.has(k) ? attrs.get(k) : null;
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
    },
    hasAttribute(k) {
      return attrs.has(k);
    },
    removeAttribute(k) {
      attrs.delete(k);
    },
    appendChild(child) {
      if (child) child.parentElement = this;
      children.push(child);
      return child;
    },
    remove() {
      if (!this.parentElement) return;
      const list = this.parentElement.children;
      const idx = list.indexOf(this);
      if (idx >= 0) list.splice(idx, 1);
      this.parentElement = null;
    },
    querySelectorAll(sel) {
      const out = [];
      const wantDel = sel === 'del';
      const wantMarkedDel = sel === 'del[data-ag-st]';
      const wantId = sel.startsWith('#') ? sel.slice(1) : '';
      const walk = (node) => {
        for (const ch of node.children || []) {
          if (ch.nodeType === 1) {
            if (
              (wantDel && ch.tagName === 'DEL') ||
              (wantMarkedDel && ch.tagName === 'DEL' && ch.hasAttribute('data-ag-st')) ||
              (wantId && ch.id === wantId)
            ) {
              out.push(ch);
            }
            walk(ch);
          }
        }
      };
      walk(this);
      return out;
    },
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    },
  };
  return el;
}

function makeTextNode(text) {
  return { nodeType: 3, parentElement: null, textContent: text, nodeValue: text };
}

function makeMiniDoc() {
  const html = makeMiniEl('html');
  const head = makeMiniEl('head');
  const body = makeMiniEl('body');
  html.appendChild(head);
  html.appendChild(body);
  return {
    documentElement: html,
    head,
    body,
    createElement(tag) {
      return makeMiniEl(tag);
    },
    getElementById(id) {
      return html.querySelectorAll('#' + id)[0] || null;
    },
    querySelector(sel) {
      return html.querySelector(sel);
    },
    querySelectorAll(sel) {
      return html.querySelectorAll(sel);
    },
  };
}

test('Fiber-free single-tilde guard contains ZERO __reactFiber$ references and meets file budgets', () => {
  const raw = fs.readFileSync(GUARD_PATH);
  const src = raw.toString('utf8');
  assert.equal(src.includes('__reactFiber$'), false, 'markdown-single-tilde-guard.js must have 0 __reactFiber$ references');
  assert.equal(raw.includes(0x0d), false, 'markdown-single-tilde-guard.js must use LF only');
  assert.equal(raw.length >= 3 && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf, false, 'markdown-single-tilde-guard.js must have no BOM');
  assert.ok(src.split('\n').length <= 800, 'guard file must be <= 800 lines');
  assert.ok(raw.length <= 40 * 1024, 'guard file must be <= 40 KB');
});

test('Layer 1 pre-boot trap wraps remark-gfm, forces singleTilde:false, and keeps Ch1 auto < 450,000 B', () => {
  assert.ok(fs.existsSync(GUARD_PATH), 'src/runtime/markdown-single-tilde-guard.js must exist');
  assert.ok(
    cdp.RUNTIME_PARTS.includes('src/runtime/markdown-single-tilde-guard.js'),
    'RUNTIME_PARTS must include src/runtime/markdown-single-tilde-guard.js'
  );
  assert.ok(
    cdp.SYNC_ROOT_FILES.includes('src/runtime/markdown-single-tilde-guard.js'),
    'SYNC_ROOT_FILES must include src/runtime/markdown-single-tilde-guard.js'
  );
  const pluginEntries = collectNativePluginEntries(null);
  assert.ok(
    pluginEntries.some((e) => e.name === 'native-plugin/src/runtime/markdown-single-tilde-guard.js'),
    'collectNativePluginEntries must package native-plugin/src/runtime/markdown-single-tilde-guard.js'
  );

  const expr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'zh-CN' });
  const exprBytes = Buffer.byteLength(expr, 'utf8');
  assert.ok(exprBytes < 450000, `Ch1 auto bundle must stay < 450,000 B (got ${exprBytes})`);

  const doc = {
    readyState: 'loading',
    documentElement: null,
    head: null,
    body: null,
    title: 'Antigravity',
    addEventListener: () => {},
    removeEventListener: () => {},
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const win = {
    location: { href: 'https://127.0.0.1:36913/c/test-conv' },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  win.window = win;
  win.top = win;
  const ctx = vm.createContext({
    window: win,
    document: doc,
    console,
    setTimeout,
    clearTimeout,
  });
  ctx.globalThis = ctx;

  vm.runInContext(expr, ctx);

  const seenCalls = [];
  function origRemarkGfm(opts) {
    seenCalls.push({ self: this, opts });
    return 'ok';
  }
  const esbuildMod = { __esModule: true };
  Object.defineProperty(esbuildMod, 'default', {
    get: () => origRemarkGfm,
    enumerable: true,
    configurable: false,
  });

  ctx['remark-gfm'] = esbuildMod;
  const wrapped = ctx['remark-gfm'];
  assert.equal(ctx.__agStGfm, 2, 'pre-boot patch flag must be set to 2 when remark-gfm is assigned after hook');

  const fakeProcessor = { tag: 'proc' };
  wrapped.default.call(fakeProcessor);
  wrapped.default.call(fakeProcessor, {});
  wrapped.default.call(fakeProcessor, { tablePipeAlign: false });
  wrapped.default.call(fakeProcessor, { singleTilde: true });

  assert.equal(seenCalls.length, 4);
  assert.equal(seenCalls[0].self, fakeProcessor);
  assert.deepEqual({ ...seenCalls[0].opts }, { singleTilde: false });
  assert.deepEqual({ ...seenCalls[1].opts }, { singleTilde: false });
  assert.deepEqual({ ...seenCalls[2].opts }, { tablePipeAlign: false, singleTilde: false });
  assert.deepEqual({ ...seenCalls[3].opts }, { singleTilde: true });
});

test('Layer 1 leaves state at 1 when remark-gfm already existed before injection so Layer 2 runs', () => {
  const expr = cdp.buildInjectExpression({ ...cdp.DEFAULT_CONFIG, language: 'zh-CN' });
  const doc = {
    readyState: 'loading',
    documentElement: null,
    head: null,
    body: null,
    title: 'Antigravity',
    addEventListener: () => {},
    removeEventListener: () => {},
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
  };
  const win = {
    location: { href: 'https://127.0.0.1:36913/c/test-conv' },
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  win.window = win;
  win.top = win;
  const ctx = vm.createContext({
    window: win,
    document: doc,
    console,
    setTimeout,
    clearTimeout,
  });
  ctx.globalThis = ctx;
  ctx['remark-gfm'] = { default: function orig() {} };

  vm.runInContext(expr, ctx);
  assert.equal(ctx.__agStGfm, 1, 'already-loaded page must leave state at 1 (not 2) so Layer 2 activates');
});

test('Layer 2 pure-DOM heuristic repairs single-tilde numeric/unit/path artifacts while preserving genuine ~~double~~, code, pre, editable, and Prism UI', () => {
  const guard = require(GUARD_PATH);
  const doc = makeMiniDoc();

  // 1) Genuine ~~deleted~~ prose & ~~100~~ must NOT be flagged
  const pReal = makeMiniEl('p');
  pReal.appendChild(makeTextNode('Keep '));
  const delDeleted = makeMiniEl('del', 'deleted');
  pReal.appendChild(delDeleted);
  pReal.appendChild(makeTextNode(' and '));
  const delDeprecated = makeMiniEl('del', 'deprecated');
  pReal.appendChild(delDeprecated);
  pReal.appendChild(makeTextNode(' and '));
  const delOldText = makeMiniEl('del', 'old text');
  pReal.appendChild(delOldText);
  pReal.appendChild(makeTextNode(' and '));
  const delPrice = makeMiniEl('del', '100');
  pReal.appendChild(delPrice);
  pReal.appendChild(makeTextNode(' untouched'));
  doc.body.appendChild(pReal);

  // 2) Single-tilde numeric+unit pair: ~100ms ~ 200ms and standalone ~30s~
  const pNumUnit = makeMiniEl('p');
  pNumUnit.appendChild(makeTextNode('Latency is '));
  const delMs = makeMiniEl('del', '100ms ');
  pNumUnit.appendChild(delMs);
  pNumUnit.appendChild(makeTextNode(' 200ms and timeout '));
  const delSec = makeMiniEl('del', '30s');
  pNumUnit.appendChild(delSec);
  doc.body.appendChild(pNumUnit);

  // 3) Home-directory path pair: ~/foo ... ~/bar vs isolated ~~/old/path~~
  const pPath = makeMiniEl('p');
  pPath.appendChild(makeTextNode('Edit '));
  const delPathPair = makeMiniEl('del', '/foo and ');
  pPath.appendChild(delPathPair);
  pPath.appendChild(makeTextNode('/bar, not '));
  const delSinglePath = makeMiniEl('del', '/old/path');
  pPath.appendChild(delSinglePath);
  pPath.appendChild(makeTextNode(' alone'));
  doc.body.appendChild(pPath);

  // 4) Range bridged across prose: 20~50 ... 1~2 and nested percentage **2%~10% ...~**
  const pRange = makeMiniEl('p');
  pRange.appendChild(makeTextNode('Send 20'));
  const delRange = makeMiniEl('del', '50 probes in 1');
  pRange.appendChild(delRange);
  pRange.appendChild(makeTextNode('2 seconds or 2%'));
  const strong = makeMiniEl('strong');
  const delPct = makeMiniEl('del', '10%');
  strong.appendChild(delPct);
  pRange.appendChild(strong);
  doc.body.appendChild(pRange);

  // 5) Exclusions: <code>, <pre>, [contenteditable], Prism UI (.ag-prism-*)
  const codeEl = makeMiniEl('code');
  const delInCode = makeMiniEl('del', '30s');
  codeEl.appendChild(delInCode);
  const preEl = makeMiniEl('pre');
  const delInPre = makeMiniEl('del', '100ms');
  preEl.appendChild(delInPre);
  const editEl = makeMiniEl('div');
  editEl.setAttribute('contenteditable', 'true');
  const delInEdit = makeMiniEl('del', '30s');
  editEl.appendChild(delInEdit);
  const prismUi = makeMiniEl('div');
  prismUi.className = 'ag-prism-panel';
  const delInPrism = makeMiniEl('del', '30s');
  prismUi.appendChild(delInPrism);
  doc.body.appendChild(codeEl);
  doc.body.appendChild(preEl);
  doc.body.appendChild(editEl);
  doc.body.appendChild(prismUi);

  let subCb = null;
  let subOpts = null;
  let unsubCount = 0;
  const prevBus = globalThis.__agDomBus;
  globalThis.__agDomBus = {
    subscribe(id, cb, opts) {
      assert.equal(id, 'ag-st');
      subCb = cb;
      subOpts = opts;
      return () => {
        unsubCount += 1;
        subCb = null;
      };
    },
  };

  try {
    const res = guard.start(doc, { force: true });
    assert.equal(res.active, true);
    assert.equal(res.fixed, 5);
    assert.equal(delDeleted.getAttribute(guard.ATTR), null, '~~deleted~~ must stay untouched');
    assert.equal(delDeprecated.getAttribute(guard.ATTR), null, '~~deprecated~~ must stay untouched');
    assert.equal(delOldText.getAttribute(guard.ATTR), null, '~~old text~~ must stay untouched');
    assert.equal(delPrice.getAttribute(guard.ATTR), null, '~~100~~ must stay untouched');
    assert.equal(delSinglePath.getAttribute(guard.ATTR), null, 'isolated ~~/old/path~~ must stay untouched');
    assert.equal(delInCode.getAttribute(guard.ATTR), null, '<del> inside <code> must stay untouched');
    assert.equal(delInPre.getAttribute(guard.ATTR), null, '<del> inside <pre> must stay untouched');
    assert.equal(delInEdit.getAttribute(guard.ATTR), null, '<del> inside [contenteditable] must stay untouched');
    assert.equal(delInPrism.getAttribute(guard.ATTR), null, '<del> inside Prism UI must stay untouched');

    assert.equal(delMs.getAttribute(guard.ATTR), '1', '~100ms ~ 200ms must be unmarked');
    assert.equal(delSec.getAttribute(guard.ATTR), '1', '~30s~ must be unmarked');
    assert.equal(delPathPair.getAttribute(guard.ATTR), '1', '~/foo ... ~/bar must be unmarked');
    assert.equal(delRange.getAttribute(guard.ATTR), '1', '20~50 ... 1~2 must be unmarked');
    assert.equal(delPct.getAttribute(guard.ATTR), '1', 'nested ~10% must be unmarked');

    assert.ok(doc.getElementById(guard.STYLE_ID), 'CSS style element must be mounted');
    assert.equal(typeof subCb, 'function', 'must subscribe to __agDomBus');
    assert.equal(subOpts.ignoreEditor, true, 'must ignore editor mutations');

    const pLate = makeMiniEl('p');
    const delLate = makeMiniEl('del', '45ms');
    pLate.appendChild(delLate);
    doc.body.appendChild(pLate);
    subCb([{ type: 'childList', target: doc.body, addedNodes: [pLate] }]);
    assert.equal(delLate.getAttribute(guard.ATTR), '1', 'live DOM mutation must repair newly added single-tilde <del>');

    guard.destroy(doc);
    assert.equal(unsubCount, 1, 'destroy must unsubscribe from __agDomBus');
    assert.equal(doc.getElementById(guard.STYLE_ID), null, 'destroy must remove injected style');
    for (const fixedEl of [delMs, delSec, delPathPair, delRange, delPct, delLate]) {
      assert.equal(fixedEl.getAttribute(guard.ATTR), null, 'destroy must remove data-ag-st attributes');
    }
  } finally {
    if (prevBus === undefined) delete globalThis.__agDomBus;
    else globalThis.__agDomBus = prevBus;
  }

  const prevFlag = globalThis.__agStGfm;
  try {
    globalThis.__agStGfm = 2;
    const noopRes = guard.start(doc);
    assert.equal(noopRes.active, false);
    assert.equal(noopRes.pre, true);
    assert.equal(doc.getElementById(guard.STYLE_ID), null);
  } finally {
    if (prevFlag === undefined) delete globalThis.__agStGfm;
    else globalThis.__agStGfm = prevFlag;
  }
});

test('Teardown expression cleans up single-tilde guard artifacts and globals', () => {
  assert.ok(cdp.REMOVE_EXPRESSION.includes('__agPrismStGuard'), 'REMOVE_EXPRESSION must tear down __agPrismStGuard');
  assert.ok(cdp.REMOVE_EXPRESSION.includes('#ag-prism-st-css'), 'REMOVE_EXPRESSION must remove #ag-prism-st-css');
  assert.ok(cdp.REMOVE_EXPRESSION.includes('data-ag-st'), 'REMOVE_EXPRESSION must remove data-ag-st');

  const doc = makeMiniDoc();
  const styleEl = doc.createElement('style');
  styleEl.id = 'ag-prism-st-css';
  doc.head.appendChild(styleEl);
  const del = makeMiniEl('del', '30s');
  del.setAttribute('data-ag-st', '1');
  doc.body.appendChild(del);

  let destroyCalled = 0;
  const win = {
    document: doc,
    __agPrismStGuard: {
      destroy(d) {
        destroyCalled += 1;
        d?.getElementById?.('ag-prism-st-css')?.remove?.();
        for (const el of d?.querySelectorAll?.('del[data-ag-st]') || []) el.removeAttribute('data-ag-st');
      },
    },
  };
  win.window = win;
  const sb = vm.createContext({ window: win, document: doc, console });
  sb.globalThis = sb;
  sb.__agPrismStGuard = win.__agPrismStGuard;

  vm.runInContext(cdp.REMOVE_EXPRESSION, sb);
  assert.equal(destroyCalled, 1, 'REMOVE_EXPRESSION must invoke __agPrismStGuard.destroy(document)');
  assert.equal(doc.getElementById('ag-prism-st-css'), null, 'style element must be removed on teardown');
  assert.equal(del.getAttribute('data-ag-st'), null, 'data-ag-st must be removed on teardown');
  assert.equal(Object.hasOwn(win, '__agPrismStGuard'), false, 'window.__agPrismStGuard must be deleted');
  assert.equal(Object.hasOwn(sb, '__agPrismStGuard'), false, 'globalThis.__agPrismStGuard must be deleted');
});
