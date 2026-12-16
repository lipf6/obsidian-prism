import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const i18nSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'context-menu', 'context-menu-i18n.js'), 'utf8');
const shareSrc = fs.readFileSync(path.join(ROOT, 'vendor', 'context-menu', 'context-menu-share-card.js'), 'utf8');

function loadModuleInVm(extra = {}) {
  const sandbox = {
    window: null,
    globalThis: null,
    document: extra.document || null,
    Set,
    Map,
    Object,
    Array,
    Number,
    String,
    Math,
    Int32Array,
    URL,
    Blob,
    setTimeout,
    ...extra,
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(i18nSrc, sandbox);
  vm.runInNewContext(shareSrc, sandbox);
  return sandbox;
}

function makeFakeCanvasDoc() {
  const ops = [];
  const makeCtx = () => ({
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    scale(x, y) { ops.push(['scale', x, y]); },
    fillRect(x, y, w, h) { ops.push(['fillRect', this.fillStyle, x, y, w, h]); },
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    closePath() {},
    fill() { ops.push(['fill', this.fillStyle]); },
    stroke() {},
    clip() {},
    save() {},
    restore() {},
    drawImage() { ops.push(['drawImage']); },
    measureText(s) { return { width: String(s || '').length * 7 }; },
    fillText(t, x, y) { ops.push(['fillText', t, this.fillStyle, this.globalAlpha, x, y]); },
  });
  const doc = {
    createElement(tag) {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext() { return makeCtx(); },
          toDataURL() { return 'data:image/png;base64,AAA'; },
        };
      }
      return {
        tagName: tag.toUpperCase(),
        style: {},
        attrs: {},
        children: [],
        setAttribute(k, v) { this.attrs[k] = String(v); },
        getAttribute(k) { return this.attrs[k] ?? null; },
        appendChild(c) { this.children.push(c); return c; },
        addEventListener() {},
        click() {},
        remove() {},
      };
    },
    body: { appendChild() {} },
    getElementById() { return null; },
  };
  return { doc, ops };
}

test('1. context-menu-i18n supports all 11 locales with 0 Hanzi in 8 non-CJK locales', () => {
  const sb = loadModuleInVm();
  const i18n = sb.__agPrismContextMenuI18n;
  assert.deepEqual(
    [...i18n.SUPPORTED_LOCALES],
    ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR']
  );
  assert.equal(i18n.normalizeLang('yue-HK'), 'zh-CN');
  assert.equal(i18n.normalizeLang('pt-PT'), 'pt-BR');
  assert.equal(i18n.normalizeLang('vi-VN'), 'vi');

  const hanRe = /[\u3400-\u4dbf\u4e00-\u9fff]/;
  const nonCjk = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  for (const loc of i18n.SUPPORTED_LOCALES) {
    for (const k of i18n.KEYS) {
      const val = i18n.DICT[loc][k];
      assert.equal(typeof val, 'string', `Missing ${loc}.${k}`);
      assert.ok(val.length > 0, `Empty ${loc}.${k}`);
      if (nonCjk.includes(loc)) {
        assert.equal(hanRe.test(val), false, `Non-CJK locale ${loc}.${k} contains Hanzi: ${val}`);
      }
    }
  }
});

test('2. Share card & i18n files enforce hygiene (0 innerHTML, 0 foreignObject, <=700 lines, 0 BOM/CRLF)', () => {
  for (const [name, src] of [['i18n', i18nSrc], ['share', shareSrc]]) {
    assert.equal(src.charCodeAt(0) === 0xFEFF, false, `${name} must have no BOM`);
    assert.equal(/\r\n/.test(src), false, `${name} must use LF`);
    assert.equal(/innerHTML|outerHTML|insertAdjacentHTML|DOMParser|foreignObject/i.test(src), false, `${name} forbidden sink`);
    assert.equal(/:has\(/.test(src), false, `${name} forbidden :has(`);
    const lines = src.split('\n').length - 1;
    assert.ok(lines <= 700, `${name} lines ${lines} <= 700`);
    assert.ok(Buffer.byteLength(src, 'utf8') <= 40960, `${name} <= 40KB`);
  }
});

test('3. exportTurnsToMarkdown cleans zero-width chars, preserves fenced blocks, and omits disk paths', () => {
  const sb = loadModuleInVm();
  const md = sb.__agPrismContextMenuShareCard.exportTurnsToMarkdown(
    [
      { role: 'user', text: 'Check\u200B `a.js`\n\n\n\nplease' },
      {
        role: 'assistant',
        markdown: '```js\nconst x = 1;\n```',
        codeBlocks: [{ lang: 'js', code: 'const x = 1;' }, { lang: 'ts', code: 'const y = 2;' }],
        images: [{ name: 'preview.png' }],
      },
    ],
    { lang: 'en' }
  );
  assert.equal(md.includes('\u200B'), false);
  assert.ok(md.includes('## User\n\nCheck `a.js`\n\nplease'));
  assert.ok(md.includes('```js\nconst x = 1;\n```'));
  assert.ok(md.includes('```ts\nconst y = 2;\n```'));
  assert.ok(md.includes('![preview.png](image:preview.png)'));
  assert.equal(md.match(/const x = 1;/g).length, 1);
});

test('4. renderShareCardCanvas produces 2x Obsidian/Porcelain cards, syntax tokens, 0 watermark, and 16000px guard', () => {
  const { doc, ops } = makeFakeCanvasDoc();
  const sb = loadModuleInVm({ document: doc });
  const sc = sb.__agPrismContextMenuShareCard;

  const toks = sc.tokenizeCodeLine('const n = 42; // hi');
  assert.equal(toks.some((x) => x.kind === 'kw' && x.text === 'const'), true);
  assert.equal(toks.some((x) => x.kind === 'num' && x.text === '42'), true);
  assert.equal(toks.some((x) => x.kind === 'cmt' && x.text === '// hi'), true);

  const turns = [
    { role: 'user', text: 'Explain this' },
    { role: 'assistant', markdown: 'Done:\n```js\nconst a = "ok";\n```', images: [{ bitmap: {} }] },
  ];
  const obs = sc.renderShareCardCanvas(turns, { doc, theme: 'obsidian' });
  assert.equal(obs.canvas.width, 1560);
  assert.equal(obs.canvas.height, obs.logicalHeight * 2);
  assert.ok(ops.some((o) => o[0] === 'fillRect' && o[1] === '#0E0E11'));
  assert.ok(ops.some((o) => o[0] === 'fill' && o[1] === '#141418'));
  assert.equal(ops.some((o) => o[0] === 'fillText' && o[1] === 'Obsidian Prism'), false);
  assert.ok(ops.some((o) => o[0] === 'drawImage'));

  ops.length = 0;
  const por = sc.renderShareCardCanvas(turns, { doc, theme: 'porcelain' });
  assert.ok(ops.some((o) => o[0] === 'fillRect' && o[1] === '#F6F8FC'));
  assert.ok(ops.some((o) => o[0] === 'fill' && o[1] === '#FFFFFF'));
  assert.equal(ops.some((o) => o[0] === 'fillText' && o[1] === 'Obsidian Prism'), false);
  assert.equal(por.theme, 'porcelain');

  const hugeTurns = Array.from({ length: 40 }, (_, i) => ({
    role: 'assistant',
    text: Array.from({ length: 20 }, (__, j) => `Line ${i}-${j}: ` + 'x'.repeat(120)).join('\n'),
  }));
  const capped = sc.renderShareCardCanvas(hugeTurns, { doc });
  assert.equal(capped.truncated, true);
  assert.ok(capped.canvas.height <= 16000);
});

test('5. computeClipboardLineDiff & saveCodeBlockToFile work with LCS and save fallback', async () => {
  const { doc } = makeFakeCanvasDoc();
  const sb = loadModuleInVm({ document: doc });
  const sc = sb.__agPrismContextMenuShareCard;

  const same = sc.computeClipboardLineDiff('a\nb\n', 'a\nb\n');
  assert.equal(same.identical, true);
  assert.deepEqual({ ...same.stats }, { added: 0, removed: 0 });

  const diff = sc.computeClipboardLineDiff('a\nb\nc\n', 'a\nb2\nc\nd\n');
  assert.equal(diff.identical, false);
  assert.deepEqual({ ...diff.stats }, { added: 2, removed: 1 });

  let pickedName = '';
  const pickerRes = await sc.saveCodeBlockToFile('const x = 1;', {
    lang: 'javascript',
    win: {
      showSaveFilePicker: async ({ suggestedName }) => {
        pickedName = suggestedName;
        return { createWritable: async () => ({ write: async () => {}, close: async () => {} }) };
      },
    },
    doc,
  });
  assert.equal(pickerRes.ok, true);
  assert.equal(pickerRes.method, 'picker');
  assert.equal(pickedName, 'snippet.js');
});

test('6. openShareCardModal renders 0 subtitle and 0 watermark toggle checkbox', () => {
  const { doc } = makeFakeCanvasDoc();
  const body = doc.createElement('div');
  body.tagName = 'BODY';
  doc.body = body;
  const sb = loadModuleInVm({ document: doc });
  const sc = sb.__agPrismContextMenuShareCard;
  const modal = sc.openShareCardModal({ doc, lang: 'zh-CN', turns: [{ role: 'user', text: 'Hi' }] });
  assert.ok(modal);
  const subs = [];
  const inputs = [];
  const walk = (n) => {
    if (!n) return;
    if (String(n.className || '').includes('ag-prism-share-sub')) subs.push(n);
    if (n.tagName === 'INPUT') inputs.push(n);
    for (const c of n.children || []) walk(c);
  };
  walk(body);
  assert.equal(subs.length, 0, 'Share modal must have 0 subtitle');
  assert.equal(inputs.length, 1, 'Share modal must have only 1 turn checkbox (0 watermark checkbox)');
  modal.destroy();
});
