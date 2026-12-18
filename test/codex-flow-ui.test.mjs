import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createSettingsMiniDom, assertCssHygiene, assertFileHygiene } from './helpers/mini-dom.mjs';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(import.meta.dirname, '..');

const i18nMod = require(path.join(ROOT, 'vendor', 'codex-flow', 'codex-flow-i18n.js'));
const stylesMod = require(path.join(ROOT, 'vendor', 'codex-flow', 'codex-flow-styles.js'));
const galleryMod = require(path.join(ROOT, 'vendor', 'codex-flow', 'codex-flow-gallery.js'));
const inlineMod = require(path.join(ROOT, 'vendor', 'codex-flow', 'codex-flow-inline.js'));
const clientMod = require(path.join(ROOT, 'vendor', 'codex-flow', 'codex-flow-client.js'));
const basketMod = require(path.join(ROOT, 'src', 'runtime', 'annotation-basket.js'));

const CANONICAL_11_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const NON_CJK_8_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;

const OWNED_SOURCE_FILES = [
  'vendor/codex-flow/codex-flow-i18n.js',
  'vendor/codex-flow/codex-flow-styles.js',
  'vendor/codex-flow/codex-flow-gallery.js',
  'vendor/codex-flow/codex-flow-client.js',
  'src/runtime/annotation-basket.js',
];

function createTestEnv() {
  const { doc, makeEl } = createSettingsMiniDom();
  const winListeners = new Map();
  const blobs = new Map();
  let blobSeq = 1;
  const dispatchedEvents = [];
  const rpcCalls = [];

  // Patch MiniDOM element factory with insertBefore, matches, createElementNS for flow tests
  const origCreate = doc.createElement.bind(doc);
  const enhance = (el) => {
    if (!el.insertBefore) {
      el.insertBefore = (node, ref) => {
        if (!ref) return el.appendChild(node);
        const idx = el.children.indexOf(ref);
        if (idx < 0) return el.appendChild(node);
        node.parentElement = el;
        node.parentNode = el;
        el.children.splice(idx, 0, node);
        return node;
      };
    }
    if (!el.matches) {
      el.matches = (sel) => el.closest(sel) === el;
    }
    return el;
  };
  doc.createElement = (tag) => enhance(origCreate(tag));
  doc.createElementNS = (ns, tag) => {
    const el = enhance(origCreate(tag));
    if (ns === 'http://www.w3.org/2000/svg') {
      Object.defineProperty(el, 'className', { get() { return el.getAttribute('class') || ''; }, configurable: true });
    }
    return el;
  };
  enhance(doc.documentElement);
  enhance(doc.head);
  enhance(doc.body);

  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    URL: {
      createObjectURL: (b) => {
        const u = 'blob:http://127.0.0.1/test-' + (blobSeq++);
        blobs.set(u, b);
        return u;
      },
      revokeObjectURL: (u) => { blobs.delete(u); },
    },
    Blob: globalThis.Blob,
    CustomEvent: class CustomEvent {
      constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
      }
    },
    Event: class Event {
      constructor(type) { this.type = type; }
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const arr = winListeners.get(type);
      if (arr) winListeners.set(type, arr.filter((f) => f !== fn));
    },
    dispatchEvent(ev) {
      dispatchedEvents.push(ev);
      for (const fn of winListeners.get(ev.type) || []) fn(ev);
    },
    __agPrismCodexMediaRpc(raw) {
      const req = JSON.parse(raw);
      rpcCalls.push(req);
      if (req.action === 'register') {
        const items = (req.paths || []).map((p, idx) => ({
          index: idx,
          mediaId: '0123456789abcdef0123456789abcdef' + idx,
          url: `http://127.0.0.1:49999/api/codex-media/0123456789abcdef0123456789abcdef${idx}?token=tok`,
          mimeType: /\.svg$/i.test(p) ? 'image/svg+xml' : 'image/png',
          isSvg: /\.svg$/i.test(p),
          size: 1024,
        }));
        win.__agPrismCodexMediaResolve?.(req.reqId, { ok: true, items });
      }
    },
  };

  return { doc, win, makeEl: (t) => doc.createElement(t), blobs, dispatchedEvents, rpcCalls };
}

test('M1 + Basket 11-locale completeness, 0 standalone yue, and 0 CJK in all 8 non-CJK locales', () => {
  assert.deepEqual([...i18nMod.SUPPORTED_LOCALES], CANONICAL_11_LOCALES);
  assert.deepEqual([...basketMod.BASKET_LOCALES], CANONICAL_11_LOCALES);
  assert.equal(i18nMod.DICT.yue, undefined);
  assert.equal(basketMod.BASKET_I18N.yue, undefined);

  assert.equal(i18nMod.normalizeLang('yue'), 'zh-CN');
  assert.equal(i18nMod.normalizeLang('zh-yue'), 'zh-CN');
  assert.equal(i18nMod.normalizeLang('pt-PT'), 'pt-BR');
  assert.equal(i18nMod.normalizeLang('vi-VN'), 'vi');
  assert.equal(i18nMod.normalizeLang('tr-TR'), 'tr');

  const baseFlowKeys = Object.keys(i18nMod.DICT['zh-CN']);
  for (const loc of CANONICAL_11_LOCALES) {
    const tbl = i18nMod.DICT[loc];
    assert.ok(tbl, `codex-flow-i18n missing locale ${loc}`);
    for (const k of baseFlowKeys) {
      const val = tbl[k];
      assert.ok(typeof val === 'string' && val.length > 0, `codex-flow-i18n[${loc}].${k} empty`);
      if (NON_CJK_8_LOCALES.includes(loc)) {
        assert.equal(CJK_RE.test(val), false, `codex-flow-i18n[${loc}].${k} leaked CJK: "${val}"`);
      }
    }
  }

  const baseBasketKeys = Object.keys(basketMod.BASKET_I18N['zh-CN']);
  for (const loc of CANONICAL_11_LOCALES) {
    const tbl = basketMod.BASKET_I18N[loc];
    assert.ok(tbl, `annotation-basket missing locale ${loc}`);
    for (const k of baseBasketKeys) {
      const val = tbl[k];
      assert.ok(typeof val === 'string' && val.length > 0, `annotation-basket[${loc}].${k} empty`);
      if (NON_CJK_8_LOCALES.includes(loc)) {
        assert.equal(CJK_RE.test(val), false, `annotation-basket[${loc}].${k} leaked CJK: "${val}"`);
      }
    }
  }
});

test('CSS hygiene (ASCII, 0 :has, 0 short vars), 0 innerHTML/DOMParser, file <=800 lines / 40KB, 0 BOM/CRLF', () => {
  assertCssHygiene(stylesMod.CODEX_FLOW_CSS, 'CODEX_FLOW_CSS');
  assertCssHygiene(basketMod.ANNOTATION_BASKET_CSS, 'ANNOTATION_BASKET_CSS');
  assertFileHygiene(OWNED_SOURCE_FILES.map((rel) => path.join(ROOT, rel)));

  for (const css of [stylesMod.CODEX_FLOW_CSS, basketMod.ANNOTATION_BASKET_CSS]) {
    const declared = [...css.matchAll(/(--[A-Za-z0-9_-]+)\s*:/g)].map((m) => m[1]);
    assert.deepEqual(declared.filter((v) => v.startsWith('--_') || v.length - 2 <= 4), []);
  }

  for (const rel of OWNED_SOURCE_FILES) {
    const abs = path.join(ROOT, rel);
    const buf = fs.readFileSync(abs);
    const src = buf.toString('utf8');
    const lines = src.split('\n').length;
    assert.ok(lines <= 800, `${rel} has ${lines} lines (> 800)`);
    assert.ok(buf.length <= 40960, `${rel} has ${buf.length} bytes (> 40960)`);
    assert.equal(/\.\s*(?:innerHTML|outerHTML)\s*[+]?=(?!=)|\.\s*insertAdjacentHTML\s*\(|\bDOMParser\b/.test(src), false, `${rel} must have 0 HTML sink / DOMParser`);
  }
});

test('M1 Turn Discovery & Legacy Fold Retirement: ignores 6px nav dots, unwraps 2.39.0 flex-row wrappers, retires ag-cf-group-bar', () => {
  const { doc, win, makeEl } = createTestEnv();
  doc.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');

  // Host 2.39.0 navigator sidebar dots (must be ignored by findTurnElements)
  const nav = makeEl('div');
  nav.setAttribute('data-testid', 'conversation-navigator');
  for (let i = 0; i < 4; i += 1) {
    const dot = makeEl('button');
    dot.setAttribute('data-testid', 'conversation-navigator-turn');
    dot.setAttribute('data-turn-index', String(i));
    nav.appendChild(dot);
  }
  doc.body.appendChild(nav);

  // Host 2.39.0 autoscroll-viewport > .flex.flex-col.gap-y-3 > div.flex.items-start > div.flex.flex-col
  const viewport = makeEl('div');
  viewport.setAttribute('data-testid', 'autoscroll-viewport');
  const feed = makeEl('div');
  feed.className = 'relative flex flex-col gap-y-3';
  const srHeading = makeEl('h1');
  srHeading.className = 'sr-only';
  srHeading.textContent = 'Conversation';
  feed.appendChild(srHeading);

  const row1 = makeEl('div');
  row1.className = 'flex items-start';
  const col1 = makeEl('div');
  col1.className = 'flex flex-col gap-0.5 w-full';
  const s1 = makeEl('div');
  s1.setAttribute('data-testid', 'view-file-step');
  s1.textContent = 'Read a.js';
  const prose = makeEl('div');
  prose.setAttribute('data-testid', 'planner-response-text');
  prose.textContent = 'Done.';
  col1.appendChild(s1);
  col1.appendChild(prose);
  row1.appendChild(col1);
  feed.appendChild(row1);
  viewport.appendChild(feed);
  doc.body.appendChild(viewport);

  const client = clientMod.createCodexFlowClient({ win, doc });
  const discovered = client.findTurnElements();
  assert.deepEqual(discovered, [col1]);
  assert.equal(discovered.some((n) => n.getAttribute('data-testid') === 'conversation-navigator-turn'), false);

  const dbg = client.getDebugState();
  assert.equal(dbg.legacyFoldRetired, true);
  assert.equal(doc.querySelectorAll('.ag-cf-group-bar').length, 0);
  assert.equal(s1.getAttribute('data-ag-cf-hidden'), null);

  client.destroy();
  assert.equal(doc.documentElement.getAttribute('data-ag-cs-codex-flow'), null);
});

test('Turn fallback scans a single wrapped column once and still discovers late host content', t => {
  const { win, doc, makeEl } = createTestEnv();
  const viewport = makeEl('div');
  viewport.setAttribute('data-testid', 'autoscroll-viewport');
  const column = makeEl('div');
  const rows = [makeEl('div'), makeEl('div')];
  for (const row of rows) {
    row.appendChild(makeEl('p'));
    column.appendChild(row);
  }
  viewport.appendChild(column);
  doc.body.appendChild(viewport);
  const client = clientMod.createCodexFlowClient({ win, doc });
  t.after(() => client.destroy());
  let scans = 0;
  for (const node of [column, ...rows]) {
    const query = node.querySelector.bind(node);
    node.querySelector = selector => {
      if (selector.includes('planner-response-text')) scans++;
      return query(selector);
    };
  }
  assert.deepEqual(client.findTurnElements(), rows);
  assert.equal(scans, 1);
  rows[0].children[0].setAttribute('data-testid', 'agent-response');
  assert.deepEqual(client.findTurnElements(), [column]);
  assert.equal(scans, 2);
});

test('M1 Inline Gallery v2: scans inline-pill/a/bare-paths, skips user bubbles, dedupes %3A/Windows/URI, prefers meta cascadeId, basename pill & lightbox actions', async () => {
  const { doc, win, makeEl, rpcCalls } = createTestEnv();
  doc.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');
  const openedFiles = [];
  const revealedFiles = [];
  win.__agPrismOmni = {
    getState: () => ({ workspaceRoot: 'C:\\secret-proj' }),
    openFile: (uri) => openedFiles.push(uri),
    revealInFolder: (uri) => revealedFiles.push(uri),
  };
  win.__agPrismHostLsBridge = {
    readCascadeId: () => '00000000-0000-0000-0000-000000000001',
    readStepMeta: (el) => el.getAttribute('data-uri') ? {
      uri: el.getAttribute('data-uri'),
      uris: ['file:///C:/secret-proj/shot_a.png', 'c:\\secret-proj\\shot_a.png'],
      cascadeId: '3ab83682-35d0-4279-a936-da9324330dda',
      workspaceRoot: null,
    } : null,
  };

  const turn = makeEl('div');
  turn.setAttribute('data-testid', 'conversation-turn');

  // User attachment media scroll (MUST be skipped)
  const userMedia = makeEl('div');
  userMedia.setAttribute('data-testid', 'user-message-media-scroll');
  const userPill = makeEl('span');
  userPill.className = 'inline-pill';
  userPill.setAttribute('data-uri', 'file:///C:/secret-proj/user_only.png');
  userMedia.appendChild(userPill);
  turn.appendChild(userMedia);

  // AI inline-pill with %3A encoded drive + duplicate Windows bare path + <a> file link + .bmp bare path
  const aiPill = makeEl('span');
  aiPill.className = 'inline-pill';
  aiPill.setAttribute('data-uri', 'file:///c%3A/secret-proj/shot_a.png');
  turn.appendChild(aiPill);

  const aiLink = makeEl('a');
  aiLink.setAttribute('href', 'file:///C:/secret-proj/shot_b.webp');
  turn.appendChild(aiLink);

  const prose = makeEl('div');
  prose.setAttribute('data-testid', 'planner-response-text');
  prose.textContent = 'Compare C:\\secret-proj\\shot_a.png with C:\\secret-proj\\preview_c.bmp please.';
  turn.appendChild(prose);
  doc.body.appendChild(turn);

  const gal = galleryMod.createCodexFlowGallery({ win, doc });
  gal.syncTurns([turn]);
  for (let w = 0; w < 30; w += 1) {
    await new Promise((r) => setTimeout(r, 10));
    if (turn.querySelectorAll('.ag-cf-thumb').length === 3 &&
        turn.querySelectorAll('.ag-cf-thumb').every((th) => th.getAttribute('data-ag-cf-media-id'))) break;
  }

  const thumbs = turn.querySelectorAll('.ag-cf-thumb');
  assert.equal(thumbs.length, 3, 'user_only.png skipped, duplicate shot_a.png deduped -> 3 thumbs');
  const names = turn.querySelectorAll('.ag-cf-thumb-name').map((n) => n.textContent);
  assert.deepEqual(names, ['shot_a.png', 'shot_b.webp', 'preview_c.bmp']);
  assert.equal(names.some((s) => s.includes('secret-proj')), false);
  assert.ok(rpcCalls.some((c) => c.cascadeId === '3ab83682-35d0-4279-a936-da9324330dda'));

  // Mock fetch + ClipboardItem + navigator.clipboard.write for PNG copy verification
  const copiedPayloads = [];
  win.fetch = async () => ({ ok: true, blob: async () => new globalThis.Blob([new Uint8Array([137, 80, 78, 71])], { type: 'image/png' }) });
  win.ClipboardItem = class MockClipboardItem { constructor(map) { this.map = map; } };
  win.navigator.clipboard = { write: async (arr) => { copiedPayloads.push(arr); } };

  // Open lightbox -> wait microtask for Promise.all(hydrate) -> check translucent data-ag-ext-plugin, prev/next arrows, A/B split -> wipe + copyImage + revealInFolder + openFile
  thumbs[0].click();
  for (let w = 0; w < 20; w += 1) {
    await new Promise((r) => setTimeout(r, 5));
    if (doc.querySelector('.ag-cf-lightbox')) break;
  }
  const lb = doc.querySelector('.ag-cf-lightbox');
  assert.ok(lb && lb.querySelector('.ag-cf-lb-title')?.textContent.includes('shot_a.png'));
  assert.equal(lb.getAttribute('data-ag-ext-plugin'), '1');
  assert.equal(lb.getAttribute('role'), null);

  // Rapidly click next/prev nav buttons 6 times -> lightbox MUST remain open and cycle cleanly!
  const nextNav = lb.querySelector('.ag-cf-lb-nav.is-next');
  const prevNav = lb.querySelector('.ag-cf-lb-nav.is-prev');
  assert.ok(nextNav && prevNav);
  nextNav.click();
  assert.ok(doc.querySelector('.ag-cf-lightbox'), 'lightbox must stay open on next click');
  assert.ok(lb.querySelector('.ag-cf-lb-title')?.textContent.includes('shot_b.webp'));
  nextNav.click(); nextNav.click(); prevNav.click(); prevNav.click(); prevNav.click();
  assert.ok(doc.querySelector('.ag-cf-lightbox'), 'lightbox must survive rapid nav clicks');
  assert.ok(lb.querySelector('.ag-cf-lb-title')?.textContent.includes('shot_a.png'));

  // Clicking stage without preceding pointerdown on backdrop must NOT accidentally close lightbox
  const stageEl = lb.querySelector('.ag-cf-lb-stage');
  stageEl?.click();
  assert.ok(doc.querySelector('.ag-cf-lightbox'), 'mismatched downTarget/click must not close lightbox');
  const cmpBtn = lb.querySelectorAll('.ag-cf-lb-btn').find((b) => b.hasAttribute('data-active'));
  assert.ok(cmpBtn, 'compare toggle button must exist when >= 2 images');
  cmpBtn.click();
  assert.ok(lb.querySelector('.ag-cf-lb-split'));
  cmpBtn.click();
  assert.ok(lb.querySelector('.ag-cf-lb-wipe-rail'));

  const btns = lb.querySelectorAll('.ag-cf-lb-btn');
  for (const b of btns) {
    if (b.querySelector('.ag-cf-lb-cp-lbl')) b.click();
  }
  await new Promise((r) => setTimeout(r, 15));
  assert.equal(copiedPayloads.length, 1);

  for (const b of btns) {
    if (b.textContent === '打开文件位置' || b.textContent === '侧栏打开') b.click();
  }
  assert.equal(revealedFiles.length, 1);
  assert.equal(openedFiles.length, 1);

  gal.destroy();

  // Verify 100%-failed unresolvable gallery (e.g. text-only filename pills) auto-hides cleanly
  const failEnv = createTestEnv();
  failEnv.win.__agPrismCodexMediaRpc = (raw) => {
    const req = JSON.parse(raw);
    if (req.action === 'register') failEnv.win.__agPrismCodexMediaResolve?.(req.reqId, { ok: true, items: [{ index: 0, ok: false, code: 'file-not-found' }] });
  };
  const failTurn = failEnv.makeEl('div');
  failTurn.setAttribute('data-testid', 'conversation-turn');
  const deadPill = failEnv.makeEl('span');
  deadPill.className = 'inline-pill';
  deadPill.setAttribute('data-uri', 'file:///C:/missing/ghost.png');
  failTurn.appendChild(deadPill);
  failEnv.doc.body.appendChild(failTurn);
  const galFail = galleryMod.createCodexFlowGallery({ win: failEnv.win, doc: failEnv.doc });
  galFail.syncTurns([failTurn]);
  for (let w = 0; w < 20; w += 1) {
    await new Promise((r) => setTimeout(r, 5));
    if (failTurn.querySelector('.ag-cf-gallery')?.hidden) break;
  }
  assert.equal(failTurn.querySelector('.ag-cf-gallery')?.hidden, true);
  galFail.destroy();

  // Verify partial failure removes only broken thumb, updates count, and opens valid item index
  const mixEnv = createTestEnv();
  mixEnv.doc.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');
  mixEnv.win.__agPrismCodexMediaRpc = (raw) => {
    const req = JSON.parse(raw);
    if (req.action === 'register') {
      const p = String(req.paths?.[0] || '');
      const ok = !p.includes('bad.png');
      mixEnv.win.__agPrismCodexMediaResolve?.(req.reqId, {
        ok: true,
        items: [ok ? { index: 0, ok: true, mediaId: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', url: 'http://127.0.0.1:49999/api/codex-media/ok?token=t', mimeType: 'image/png', isSvg: false, size: 100 } : { index: 0, ok: false, code: 'file-not-found' }],
      });
    }
  };
  const mixTurn = mixEnv.makeEl('div');
  mixTurn.setAttribute('data-testid', 'conversation-turn');
  for (const name of ['bad.png', 'good.png']) {
    const pill = mixEnv.makeEl('span');
    pill.className = 'inline-pill';
    pill.setAttribute('data-uri', 'file:///C:/secret-proj/' + name);
    mixTurn.appendChild(pill);
  }
  mixEnv.doc.body.appendChild(mixTurn);
  const galMix = galleryMod.createCodexFlowGallery({ win: mixEnv.win, doc: mixEnv.doc });
  galMix.syncTurns([mixTurn]);
  for (let w = 0; w < 20; w += 1) {
    await new Promise((r) => setTimeout(r, 5));
    if (mixTurn.querySelectorAll('.ag-cf-thumb').length === 1 && mixTurn.querySelector('.ag-cf-gal-toggle')?.textContent.includes('1 张图片')) break;
  }
  assert.equal(mixTurn.querySelector('.ag-cf-gallery')?.hidden, false);
  assert.equal(mixTurn.querySelectorAll('.ag-cf-thumb').length, 1);
  assert.ok(mixTurn.querySelector('.ag-cf-gal-toggle')?.textContent.includes('1 张图片'));
  mixTurn.querySelector('.ag-cf-thumb')?.click();
  for (let w = 0; w < 20; w += 1) {
    await new Promise((r) => setTimeout(r, 5));
    if (mixEnv.doc.querySelector('.ag-cf-lightbox')) break;
  }
  assert.ok(mixEnv.doc.querySelector('.ag-cf-lb-title')?.textContent.includes('good.png'));
  galMix.destroy();
});

test('M1 Inline Gallery: recent 2 turns auto-expand first 6 thumbs + overflow pill, older collapsed, 0 path leak in DOM', async () => {
  const { doc, win, makeEl, rpcCalls } = createTestEnv();
  const turns = [];
  win.__agPrismHostLsBridge = {
    readCascadeId: () => '11111111-2222-3333-4444-555555555555',
    readStepMeta: (el) => {
      const uri = el.getAttribute('data-bridge-uri');
      if (!uri) return null;
      return { uri, uris: [uri], media: [{ uri, mimeType: 'image/png', data: null }], workspaceRoot: 'C:/secret-proj' };
    },
  };
  for (let t = 0; t < 3; t++) {
    const turn = makeEl('div');
    turn.setAttribute('data-testid', 'conversation-turn');
    const count = t === 2 ? 8 : 2;
    for (let k = 0; k < count; k++) {
      const step = makeEl('div');
      step.setAttribute('data-testid', 'view-file-step');
      if (t === 2 && k === 1) step.setAttribute('data-bridge-uri', 'file:///C:/secret-proj/from_bridge.png');
      else step.setAttribute('data-uri', `file:///C:/secret-proj/img_${t}_${k}.${k === 0 ? 'svg' : 'png'}`);
      turn.appendChild(step);
    }
    doc.body.appendChild(turn);
    turns.push(turn);
  }

  const gal = galleryMod.createCodexFlowGallery({ win, doc });
  gal.syncTurns(turns);
  for (let w = 0; w < 30; w += 1) {
    await new Promise((r) => setTimeout(r, 10));
    const list = turns[2].querySelectorAll('.ag-cf-thumb');
    if (list.length === 6 && list.every((th) => Boolean(th.getAttribute('data-ag-cf-media-id')))) break;
  }

  // Turn 0 (3rd from end) collapsed by default
  const g0Body = turns[0].querySelector('.ag-cf-gal-body');
  assert.equal(g0Body.hidden, true);

  // Turn 2 (latest) expanded with 6 thumbs + overflow pill '... +2'
  const g2Thumbs = turns[2].querySelectorAll('.ag-cf-thumb');
  assert.equal(g2Thumbs.length, 6);
  const moreBtn = turns[2].querySelector('[data-ag-cf-gal-more="1"]');
  assert.ok(moreBtn && moreBtn.textContent.includes('+2'));

  // Zero disk path leakage in DOM attributes (only opaque mediaId)
  for (const th of g2Thumbs) {
    assert.ok(th.getAttribute('data-ag-cf-media-id'), 'thumb must hold opaque mediaId');
    assert.equal(String(th.getAttribute('title') || '').includes('secret-proj'), false, 'DOM must never expose disk path');
  }

  // Click overflow expands to 8 thumbs & verify workspaceRoot passed from host-ls-bridge
  moreBtn.click();
  assert.equal(turns[2].querySelectorAll('.ag-cf-thumb').length, 8);
  assert.ok(rpcCalls.some((c) => c.action === 'register' && c.workspaceRoot === 'C:/secret-proj'));

  gal.destroy();
  assert.ok(rpcCalls.some((c) => c.action === 'revoke'));
  assert.equal(gal.getStats().trackedBlobs, 0);
});

test('M2/M3 Shared Annotation Basket: ref-counted lifecycle, mixed kinds, scope isolation, renumbering & composer dispatch', async () => {
  const { doc, win, makeEl, dispatchedEvents } = createTestEnv();
  doc.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');

  // Mock composer & strict-input-focus
  const inputBox = makeEl('div');
  inputBox.setAttribute('data-testid', 'agent-input-box');
  const editor = makeEl('div');
  editor.setAttribute('data-lexical-editor', 'true');
  let sentClicks = 0;
  const sendBtn = makeEl('button');
  sendBtn.setAttribute('data-testid', 'input-send-button');
  sendBtn.addEventListener('click', () => { sentClicks += 1; });
  inputBox.appendChild(editor);
  inputBox.appendChild(sendBtn);
  doc.body.appendChild(inputBox);

  let focusGranted = 0;
  win.__agPrismStrictInputFocus = { allowReturnFocus: () => { focusGranted += 1; return true; } };
  let writtenText = '';
  win.__agPrismComposerDraftsDom = {
    findComposer: () => ({ rootEl: inputBox, editor }),
    readEditorPlainText: () => writtenText,
    writeEditorPlainText: (_w, _d, _e, txt) => { writtenText = txt; return true; },
  };

  const basket = basketMod.createAnnotationBasket({ win, doc });
  basket.acquire('inline-diff');
  basket.acquire('side-stage');
  assert.equal(basket.getOwnerCount(), 2);

  // Add mixed M3 diff-line + M2 visual-box items under conv A and 1 item under conv B
  const a1 = basket.add({ kind: 'diff-line', scopeKey: 'c:convA', sourceLabel: 'src/app.js:42', note: '避免空指针', meta: { snippet: 'foo.bar()' } });
  const a2 = basket.add({ kind: 'visual-box', scopeKey: 'c:convA', sourceLabel: 'Preview Header', note: '按钮右对齐', meta: { rect: { x: 10, y: 20, w: 100, h: 40 } } });
  const a3 = basket.add({ kind: 'diff-line', scopeKey: 'c:convA', sourceLabel: 'src/util.js:8', note: '补上超时' });
  basket.add({ kind: 'diff-line', scopeKey: 'c:convB', sourceLabel: 'other.js:1', note: '另一会话批注' });

  assert.equal(a1.badge, '①');
  assert.equal(a2.badge, '②');
  assert.equal(a3.badge, '③');
  assert.equal(basket.list('c:convA').length, 3);
  assert.equal(basket.list('c:convB').length, 1);
  assert.ok(dispatchedEvents.some((e) => e.type === basketMod.EVENT_NAME && e.detail.scopeKey === 'c:convA'));

  // Remove item #2 -> item #3 renumbers cleanly to ②
  assert.equal(basket.remove(a2.id), true);
  const afterRm = basket.list('c:convA');
  assert.equal(afterRm.length, 2);
  assert.equal(afterRm[1].badge, '②');

  // Format prompt & fill mode (keeps basket intact)
  const fillRes = await basket.dispatchToComposer({ mode: 'fill', scopeKey: 'c:convA' });
  assert.equal(fillRes.ok, true);
  assert.ok(writtenText.includes('① [src/app.js:42] 避免空指针'));
  assert.ok(writtenText.includes('② [src/util.js:8] 补上超时'));
  assert.equal(basket.list('c:convA').length, 2);
  assert.ok(focusGranted >= 1);

  // Send mode clicks send and clears scope A while keeping scope B untouched
  const sendRes = await basket.dispatchToComposer({ mode: 'send', scopeKey: 'c:convA' });
  assert.equal(sendRes.ok, true);
  assert.equal(sentClicks, 1);
  assert.equal(basket.list('c:convA').length, 0);
  assert.equal(basket.list('c:convB').length, 1);

  // Ref-counted release: releasing inline-diff keeps dock style alive for side-stage
  assert.equal(basket.release('inline-diff'), 1);
  assert.ok(doc.getElementById(basketMod.STYLE_ID), 'style stays mounted while second owner holds ref');
  assert.equal(basket.release('side-stage'), 0);
  assert.equal(doc.getElementById(basketMod.STYLE_ID), null, 'style removed cleanly once ref-count reaches 0');
});

test('P2-4: codex-flow-gallery re-renders localized header/more copy immediately on live lang switch', () => {
  const { doc, win, makeEl } = createTestEnv();
  let curLang = 'zh-CN';
  const turn = makeEl('div');
  turn.setAttribute('data-testid', 'conversation-turn');
  for (let i = 0; i < 7; i++) {
    const step = makeEl('div');
    step.setAttribute('data-testid', 'view-file-step');
    step.setAttribute('data-uri', `file:///C:/proj/p${i}.png`);
    turn.appendChild(step);
  }
  doc.body.appendChild(turn);

  const gal = galleryMod.createCodexFlowGallery({ win, doc, getLang: () => curLang });
  try {
    gal.syncTurns([turn]);
    const headZh = turn.querySelector('.ag-cf-gal-toggle')?.textContent || '';
    const moreZh = turn.querySelector('[data-ag-cf-gal-more="1"]')?.getAttribute('title') || '';
    assert.ok(headZh.includes('7') && /图片/.test(headZh), `Expected zh-CN gallery label, got: ${headZh}`);
    assert.ok(/剩余/.test(moreZh), `Expected zh-CN more tooltip, got: ${moreZh}`);

    curLang = 'en';
    gal.syncTurns([turn]);
    const headEn = turn.querySelector('.ag-cf-gal-toggle')?.textContent || '';
    const moreEn = turn.querySelector('[data-ag-cf-gal-more="1"]')?.getAttribute('title') || '';
    assert.ok(/image/i.test(headEn), `Expected en gallery label after lang switch, got: ${headEn}`);
    assert.equal(/图片/.test(headEn), false);
    assert.ok(/more/i.test(moreEn), `Expected en more tooltip after lang switch, got: ${moreEn}`);
  } finally {
    gal.destroy();
  }
});

test('Perf regression: fromEnd >= 2 settled historical turns skip eager hydrateItem RPCs and re-scans on top-prepended turns', () => {
  const { doc, win, makeEl, rpcCalls } = createTestEnv();
  const gal = galleryMod.createCodexFlowGallery({ win, doc });
  const inl = inlineMod.createCodexFlowInline({ win, doc, gallery: gal });
  try {
    const mkTurn = (idx) => {
      const turn = makeEl('div');
      turn.setAttribute('data-testid', 'conversation-turn');
      const step = makeEl('div');
      step.setAttribute('data-testid', 'view-file-step');
      const pill = makeEl('span');
      pill.className = 'inline-pill';
      pill.setAttribute('data-uri', `file:///C:/proj/hist_${idx}.png`);
      step.appendChild(pill);
      turn.appendChild(step);
      doc.body.appendChild(turn);
      return turn;
    };
    const oldTurn = mkTurn(0); // fromEnd = 2 once 2 newer turns exist
    const midTurn = mkTurn(1); // fromEnd = 1
    const newTurn = mkTurn(2); // fromEnd = 0
    inl.syncTurns([oldTurn, midTurn, newTurn]);

    // Only newest 2 turns (hist_1, hist_2) trigger eager register RPC; oldTurn (fromEnd=2) MUST NOT eagerly hydrate
    const registeredPaths = rpcCalls.flatMap((c) => c.paths || []);
    assert.equal(registeredPaths.some((p) => p.includes('hist_0.png')), false, 'fromEnd >= 2 historical turn must NOT eagerly call hydrateItem');
    assert.equal(registeredPaths.some((p) => p.includes('hist_1.png')), true);
    assert.equal(registeredPaths.some((p) => p.includes('hist_2.png')), true);

    // Prepending an even older turn and re-running syncTurns must skip settled oldTurn with zero extra RPCs
    const countBefore = rpcCalls.length;
    const prependedTurn = mkTurn(99);
    doc.body.insertBefore(prependedTurn, oldTurn);
    inl.syncTurns([prependedTurn, oldTurn, midTurn, newTurn]);
    const newPaths = rpcCalls.slice(countBefore).flatMap((c) => c.paths || []);
    assert.equal(newPaths.some((p) => p.includes('hist_0.png') || p.includes('hist_99.png')), false);
  } finally {
    inl.destroy();
    gal.destroy();
  }
});

test('Wave 4 Slice 4-A: codex-flow-client uses __agDomBus, filters Prism-owned mutations, single top-level spinner query, doc.hidden defer & gallery inline/direct LRU blob revocation', async () => {
  const { doc, win, makeEl, blobs } = createTestEnv();
  const docListeners = new Map();
  doc.hidden = false;
  doc.addEventListener = (t, fn) => { if (!docListeners.has(t)) docListeners.set(t, []); docListeners.get(t).push(fn); };
  doc.removeEventListener = (t, fn) => { const a = docListeners.get(t); if (a) docListeners.set(t, a.filter((f) => f !== fn)); };
  doc.dispatchEvent = (ev) => { for (const fn of [...(docListeners.get(ev.type) || [])]) fn(ev); };

  const busSubs = [];
  let unsubbed = false;
  win.__agDomBus = {
    subscribe(id, cb, opts) {
      busSubs.push({ id, cb, opts });
      return () => { unsubbed = true; };
    },
  };

  const conv = makeEl('div');
  conv.setAttribute('data-testid', 'conversation-view');
  const turns = [];
  let perTurnSpinnerQueries = 0;
  for (let i = 0; i < 6; i++) {
    const t = makeEl('div');
    t.setAttribute('data-testid', 'conversation-turn');
    const origQs = t.querySelector.bind(t);
    t.querySelector = (sel) => {
      if (String(sel).includes('status-loading-spinner')) perTurnSpinnerQueries += 1;
      return origQs(sel);
    };
    const p = makeEl('p');
    p.textContent = 'turn ' + i;
    t.appendChild(p);
    conv.appendChild(t);
    turns.push(t);
  }
  doc.body.appendChild(conv);

  const client = clientMod.createCodexFlowClient({ win, doc });
  try {
    assert.equal(busSubs.length, 1);
    assert.equal(busSubs[0].id, 'codex-flow');
    assert.equal(busSubs[0].opts.priority, 'low');
    assert.equal(busSubs[0].opts.throttleMs, 180);
    assert.equal(busSubs[0].opts.ignoreEditor, true);
    assert.equal(perTurnSpinnerQueries, 0, 'Must locate active streaming turn with single top-level query, never per-turn spinner querySelector');

    // Prism-owned nodes (data-ag-owned, data-prism-i18n, data-ag-no-i18n, .ag-cs-*, .ag-prism-*) must be ignored
    const prismOverlay = makeEl('div'); prismOverlay.className = 'ag-cs-tooltip';
    const i18nNode = makeEl('span'); i18nNode.setAttribute('data-prism-i18n', '1');
    const noI18nNode = makeEl('span'); noI18nNode.setAttribute('data-ag-no-i18n', '1');
    const prismCard = makeEl('div'); prismCard.className = 'ag-prism-popover';
    let timersArmed = 0;
    const origSetTimeout = globalThis.setTimeout;
    globalThis.setTimeout = (...args) => { timersArmed += 1; return origSetTimeout(...args); };
    try {
      busSubs[0].cb([
        { type: 'childList', target: doc.body, addedNodes: [prismOverlay, prismCard], removedNodes: [] },
        { type: 'attributes', target: i18nNode, attributeName: 'data-status' },
        { type: 'attributes', target: noI18nNode, attributeName: 'aria-expanded' },
      ]);
      assert.equal(timersArmed, 0, 'Prism-owned mutations must not schedule codex-flow sync');
    } finally {
      globalThis.setTimeout = origSetTimeout;
    }

    // doc.hidden === true defers scheduled sync until visibilitychange
    doc.hidden = true;
    const hostNode = makeEl('div');
    turns[0].appendChild(hostNode);
    busSubs[0].cb([{ type: 'childList', target: turns[0], addedNodes: [hostNode], removedNodes: [] }]);
    doc.hidden = false;
    doc.dispatchEvent({ type: 'visibilitychange' });
    await new Promise((r) => setTimeout(r, 200));
    assert.equal(perTurnSpinnerQueries, 0);
  } finally {
    client.destroy();
  }
  assert.equal(unsubbed, true, 'destroy() must unsubscribe codex-flow from __agDomBus');
  assert.equal(docListeners.get('visibilitychange')?.length || 0, 0, 'destroy() must clean visibilitychange listener');

  // Gallery: inline & direct images cached by canonKey in mediaCache, and LRU eviction revokes unused blob URLs
  let createCalls = 0, revokeCalls = 0;
  const revokedUrls = [];
  const origCreateObj = win.URL.createObjectURL;
  const origRevokeObj = win.URL.revokeObjectURL;
  win.URL.createObjectURL = (b) => { createCalls += 1; return origCreateObj(b); };
  win.URL.revokeObjectURL = (u) => { revokeCalls += 1; revokedUrls.push(u); return origRevokeObj(u); };
  win.atob = (s) => Buffer.from(s, 'base64').toString('binary');

  const gal = galleryMod.createCodexFlowGallery({ win, doc });
  try {
    const b64 = Buffer.from('tiny-png-payload-1234567890').toString('base64');
    const inlA = { kind: 'inline', canonKey: 'inl:dup-key', mimeType: 'image/png', data: b64, isSvg: true };
    const inlB = { kind: 'inline', canonKey: 'inl:dup-key', mimeType: 'image/png', data: b64, isSvg: true };
    await gal.hydrateItem(inlA, 'c1');
    const firstUrl = inlA.thumbUrl;
    const afterFirst = createCalls;
    await gal.hydrateItem(inlB, 'c1');
    assert.equal(inlB.thumbUrl, firstUrl, '2nd inline hydrate with same canonKey must hit mediaCache');
    assert.equal(createCalls, afterFirst, 'Cached inline image must not rebuild blob URL');

    // Fill past MAX_CACHE (128) with unused inline blobs -> oldest unused blob URL must be revoked & removed from trackedBlobs
    const liveImg = makeEl('img');
    liveImg.setAttribute('src', firstUrl);
    doc.body.appendChild(liveImg); // firstUrl is referenced on-screen -> must NOT be revoked!
    const evictable = { kind: 'inline', canonKey: 'inl:evict-me', mimeType: 'image/png', data: b64, isSvg: true };
    await gal.hydrateItem(evictable, 'c1');
    const evictableUrl = evictable.thumbUrl;
    assert.ok(blobs.has(evictableUrl));

    for (let i = 0; i < 130; i++) {
      await gal.hydrateItem({ kind: 'direct', canonKey: 'src:direct-' + i, directUrl: 'data:image/png;base64,' + i, isSvg: true }, 'c1');
    }
    assert.equal(revokedUrls.includes(evictableUrl), true, 'Evicted unused blob URL must be revoked via URL.revokeObjectURL');
    assert.equal(blobs.has(evictableUrl), false, 'Evicted unused blob URL must be deleted from trackedBlobs');
    assert.equal(revokedUrls.includes(firstUrl), false, 'On-screen referenced blob URL must NOT be revoked on LRU eviction');
  } finally {
    gal.destroy();
  }
});
