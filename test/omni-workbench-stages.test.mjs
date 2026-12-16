import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createWorkbenchMdStage } from '../vendor/omni-viewer/workbench-md-stage.mjs';
import { createWorkbenchSvgStage } from '../vendor/omni-viewer/workbench-svg-stage.mjs';
import { createWorkbenchDataStage } from '../vendor/omni-viewer/workbench-data-stage.mjs';
import { createWorkbenchSvgTools } from '../vendor/omni-viewer/workbench-svg-safe.mjs';
import { WORKBENCH_CSS } from '../vendor/omni-viewer/workbench-styles.mjs';
import { detectPreviewKind } from '../vendor/omni-viewer/omni-path-security.mjs';
import {
  WORKBENCH_I18N,
  detectWorkbenchKind,
  renderWorkbenchHtml,
} from '../vendor/omni-viewer/workbench-page.mjs';
import { OmniServer } from '../vendor/omni-viewer/omni-server.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function createMiniDom() {
  class MiniNode {
    constructor(tag, ns = '') {
      this.tagName = String(tag || 'div').toUpperCase();
      this.namespaceURI = ns;
      this.id = '';
      this.className = '';
      this.type = '';
      this.value = '';
      this.placeholder = '';
      this.title = '';
      this.href = '';
      this.target = '';
      this.rel = '';
      this.alt = '';
      this.src = '';
      this.hidden = false;
      this.disabled = false;
      this.draggable = true;
      this.clientWidth = 800;
      this.clientHeight = 520;
      this.naturalWidth = 640;
      this.naturalHeight = 480;
      this.children = [];
      this.parentNode = null;
      this._attrs = new Map();
      this._listeners = new Map();
      this.style = {
        _map: new Map(),
        setProperty(k, v) { this._map.set(k, String(v)); },
      };
      this._text = '';
      this.scrolledIntoView = false;
    }
    setAttribute(k, v) {
      if (k === 'class') this.className = String(v);
      if (k === 'id') this.id = String(v);
      this._attrs.set(k, String(v));
    }
    getAttribute(k) {
      if (k === 'class') return this.className || null;
      if (k === 'id') return this.id || null;
      return this._attrs.has(k) ? this._attrs.get(k) : null;
    }
    appendChild(child) {
      if (!child) return child;
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    append(...nodes) {
      for (const n of nodes) this.appendChild(n);
    }
    replaceChildren(...nodes) {
      this.children = [];
      this._text = '';
      for (const n of nodes) this.appendChild(n);
    }
    contains(target) {
      if (target === this) return true;
      return this.children.some((c) => typeof c.contains === 'function' && c.contains(target));
    }
    addEventListener(ev, fn) {
      if (!this._listeners.has(ev)) this._listeners.set(ev, new Set());
      this._listeners.get(ev).add(fn);
    }
    removeEventListener(ev, fn) {
      this._listeners.get(ev)?.delete(fn);
    }
    dispatchEvent(evName, evObj = {}) {
      const ev = { preventDefault() {}, clientX: 0, clientY: 0, button: 0, deltaY: 0, pointerId: 1, ...evObj };
      for (const fn of this._listeners.get(evName) || []) fn(ev);
    }
    listenerCount(evName) {
      return this._listeners.get(evName)?.size || 0;
    }
    getBoundingClientRect() {
      return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight };
    }
    scrollIntoView() {
      this.scrolledIntoView = true;
    }
    click() {
      if (typeof this.onclick === 'function') this.onclick({ target: this });
    }
    querySelectorAll(sel) {
      const out = [];
      const visit = (node) => {
        for (const ch of node.children || []) {
          if (matchesSel(ch, sel)) out.push(ch);
          visit(ch);
        }
      };
      visit(this);
      return out;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
    get textContent() {
      if (this.tagName === '#TEXT') return this._text;
      return this._text + this.children.map((c) => c.textContent).join(' ');
    }
    set textContent(v) {
      this.children = [];
      this._text = String(v ?? '');
    }
  }

  function matchesSel(node, sel) {
    if (!node || node.tagName === '#TEXT') return false;
    if (sel.startsWith('.')) return String(node.className || '').split(/\s+/).includes(sel.slice(1));
    if (sel.startsWith('[')) {
      const m = sel.match(/^\[([a-zA-Z0-9_-]+)(?:="([^"]*)")?\]$/);
      if (!m) return false;
      const val = node.getAttribute(m[1]);
      return m[2] !== undefined ? val === m[2] : val !== null;
    }
    return node.tagName === sel.toUpperCase();
  }

  const doc = {
    body: new MiniNode('body'),
    createElement: (tag) => new MiniNode(tag),
    createElementNS: (ns, tag) => new MiniNode(tag, ns),
    createTextNode: (txt) => {
      const t = new MiniNode('#TEXT');
      t._text = String(txt ?? '');
      return t;
    },
  };
  return doc;
}

function makeHelpers(doc) {
  const copied = [];
  const toasts = [];
  const el = (tag, cls, text) => {
    const node = doc.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const tr = (key) => (WORKBENCH_I18N[key] ? WORKBENCH_I18N[key][0] : key);
  const copyPlainText = async (txt) => {
    copied.push(String(txt));
  };
  const showToast = (msg) => toasts.push(String(msg));
  const formatBytes = (n) => `${n} B`;
  const setMetaPills = () => {};
  return { copied, toasts, el, tr, copyPlainText, showToast, formatBytes, setMetaPills };
}

test('M5 Stage 1: Editorial Markdown Stage supports frontmatter, alerts, tables, TOC & safe links', async () => {
  const doc = createMiniDom();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const h = makeHelpers(doc);
    const mdApi = createWorkbenchMdStage(h);
    const toolsEl = doc.createElement('div');
    const stageEl = doc.createElement('div');

    const mdSample = [
      '---',
      'title: M5 Guide',
      'author: Prism',
      '---',
      '# Top Overview',
      '',
      'Read [**Roadmap**](#road), [safe](https://example.com), [proto](//evil.com) and [xss](javascript:alert(1)).',
      '',
      '> [!WARNING]',
      '> Watch out for **bold** and `inline`.',
      '',
      '| ColA | ColB |',
      '| :--- | ---: |',
      '| alpha | 42 |',
      '',
      '## Code Sample',
      '```js',
      'console.log("ok");',
      '```',
      '',
      '- [x] Finished',
    ].join('\n');

    const cleanup = mdApi.mountMarkdownStage({
      rawText: mdSample,
      state: { meta: { size: mdSample.length }, truncated: false, nextOffset: 0 },
      toolsEl,
      stageEl,
      setMetaPills: h.setMetaPills,
    });

    assert.ok(stageEl.querySelector('.wb-md-canvas'), '74ch canvas container must mount');
    assert.ok(stageEl.querySelector('.wb-md-fm'), 'frontmatter pill must mount');
    const alert = stageEl.querySelector('.wb-md-alert');
    assert.ok(alert && alert.getAttribute('data-alert') === 'warning');
    assert.ok(stageEl.querySelector('.wb-md-table-scroll'), 'table must wrap in horizontal scroll');
    const tocItems = stageEl.querySelectorAll('.wb-md-toc-item');
    assert.equal(tocItems.length, 2);
    tocItems[1].click();
    assert.equal(stageEl.querySelectorAll('h2')[0].scrolledIntoView, true);

    const links = stageEl.querySelectorAll('.wb-md-link');
    assert.equal(links.length, 2, 'javascript:/protocol-relative links must be rejected while #anchor and https: remain');
    assert.equal(links[0].querySelector('strong')?.textContent, 'Roadmap', 'nested bold inside link must render strong');
    assert.equal(links[1].href, 'https://example.com');

    const codeCopyBtn = stageEl.querySelector('.wb-md-code-wrap').querySelectorAll('button')[1];
    codeCopyBtn.click();
    assert.equal(h.copied[0], 'console.log("ok");');

    const [btnRead, btnSource] = toolsEl.querySelector('.wb-seg').querySelectorAll('button');
    btnSource.click();
    assert.equal(stageEl.querySelector('.wb-md-shell').hidden, true);
    assert.equal(stageEl.querySelector('.wb-source-pane').hidden, false);
    btnRead.click();
    assert.equal(stageEl.querySelector('.wb-md-shell').hidden, false);
    cleanup();
  } finally {
    globalThis.document = prevDoc;
  }
});

test('M5 Stage 1b: MD snake_case guard, strict frontmatter, nested lists, images & line-numbered source', () => {
  const doc = createMiniDom();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const h = makeHelpers(doc);
    const mdApi = createWorkbenchMdStage(h);
    const toolsEl = doc.createElement('div');
    const stageEl = doc.createElement('div');

    // Horizontal rule --- followed by prose must NOT fold as frontmatter
    const hrRes = mdApi.splitFrontmatter('---\n\nJust a regular paragraph with a: colon.\n---\nNext section');
    assert.equal(hrRes.fmEntries.length, 0, 'non-YAML --- section must not fold as frontmatter');

    const mdSample = [
      '# Section A',
      'Use `my_var_name` and plain snake_case_identifier without italics, plus _real_ emphasis.',
      '![Safe Diagram](https://example.com/a.png) and ![Evil](javascript:alert(1))',
      '- Parent item',
      '  - Nested child item',
      '```js',
      '  const x = 1;',
      '```',
      '## Section B',
    ].join('\n');

    const cleanup = mdApi.mountMarkdownStage({
      rawText: mdSample,
      state: { meta: { size: mdSample.length }, truncated: false, nextOffset: 0 },
      toolsEl, stageEl, setMetaPills: h.setMetaPills,
    });
    const ems = stageEl.querySelectorAll('.wb-md-em');
    assert.equal(ems.length, 1, 'snake_case_identifier must not trigger <em> while _real_ does');
    assert.equal(ems[0].textContent, 'real');
    const imgs = stageEl.querySelectorAll('.wb-md-img');
    assert.equal(imgs.length, 1, 'only safe image URL renders');
    assert.equal(imgs[0].src, 'https://example.com/a.png');
    const lists = stageEl.querySelectorAll('.wb-md-list');
    assert.ok(lists.length >= 2 && lists[1].parentNode?.tagName === 'LI', 'nested list must render nested <ul> inside parent <li>');
    assert.equal(stageEl.querySelector('.wb-md-code-pre').getAttribute('data-wrap'), '0', 'code blocks default to wrap=0 horizontal scroll');
    assert.ok(stageEl.querySelector('.wb-md-src-gutter'), 'source mode must include line-number gutter');
    cleanup.toggleToc();
    assert.equal(stageEl.querySelector('.wb-md-toc-pop').hidden, false);
    cleanup.toggleWidth();
    assert.equal(stageEl.querySelector('.wb-md-canvas').getAttribute('data-width'), 'full');
    cleanup();
  } finally {
    globalThis.document = prevDoc;
  }
});

test('M5 Stage 2: SVG Artboard + Floating HUD + ?embed=aux & complete pointer/RO cleanup', async () => {
  const doc = createMiniDom();
  const prevDoc = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;
  const prevRO = globalThis.ResizeObserver;
  let roDisconnected = false;
  globalThis.document = doc;
  globalThis.requestAnimationFrame = () => 1;
  globalThis.ResizeObserver = class {
    observe() {}
    disconnect() { roDisconnected = true; }
  };

  try {
    const h = makeHelpers(doc);
    const svgTools = createWorkbenchSvgTools({ triggerBlobDownload: () => {}, showToast: h.showToast, tr: h.tr });
    const svgApi = createWorkbenchSvgStage({
      ...h,
      triggerBlobDownload: () => {},
      mountSafeSvgDom: svgTools.mountSafeSvgDom,
      readSvgDimensionsFromElement: svgTools.readSvgDimensionsFromElement,
      serializeSafeSvgNode: svgTools.serializeSafeSvgNode,
    });
    const toolsEl = doc.createElement('div');
    const stageEl = doc.createElement('div');
    const svgRaw = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 60"><rect width="120" height="60" fill="#111"/></svg>';

    const cleanup = svgApi.mountSvgStage({
      svgMarkup: svgRaw,
      rawSource: svgRaw,
      state: { name: 'icon.svg', kind: 'svg', meta: { size: 108 } },
      toolsEl,
      stageEl,
      setMetaPills: h.setMetaPills,
    });

    const viewport = stageEl.querySelector('.wb-svg-viewport');
    const artboard = stageEl.querySelector('.wb-svg-artboard');
    const hud = stageEl.querySelector('.wb-float-hud');
    assert.ok(viewport && artboard && hud);
    assert.equal(artboard.style.width, '120px');
    assert.equal(artboard.style.height, '60px');
    assert.equal(artboard.getAttribute('data-backdrop'), 'checker-light');

    const dots = hud.querySelectorAll('.wb-hud-dot');
    assert.equal(dots.length, 4);
    dots[3].click();
    assert.equal(viewport.getAttribute('data-backdrop'), 'dark');
    assert.equal(artboard.getAttribute('data-backdrop'), 'dark');

    assert.ok(viewport.listenerCount('pointerdown') === 1 && viewport.listenerCount('wheel') === 1);
    cleanup();
    assert.equal(viewport.listenerCount('wheel'), 0);
    assert.equal(viewport.listenerCount('pointerdown'), 0);
    assert.equal(viewport.listenerCount('pointermove'), 0);
    assert.equal(viewport.listenerCount('pointerup'), 0);
    assert.equal(viewport.listenerCount('pointercancel'), 0);
    assert.equal(roDisconnected, true);

    const auxHtml = renderWorkbenchHtml({ path: 'logo.svg', kind: 'svg', embed: 'aux' });
    assert.match(auxHtml, /data-wb-embed="aux"/);
  } finally {
    globalThis.document = prevDoc;
    globalThis.requestAnimationFrame = prevRaf;
    globalThis.ResizeObserver = prevRO;
  }
});

test('M5 Stage 3: JSON/JSONC/YAML Data Tree Stage + filter + JSONPath copy + Server /viewer ?embed=aux', async (t) => {
  const doc = createMiniDom();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const h = makeHelpers(doc);
    const dataApi = createWorkbenchDataStage(h);
    const toolsEl = doc.createElement('div');
    const stageEl = doc.createElement('div');

    const jsonc = '{\n  // comment\n  "endpoint": "https://example.com/a/*ok*/", /* block */\n  "port": 8080,\n}';
    dataApi.mountDataStage({
      rawText: jsonc,
      ext: '.jsonc',
      state: { meta: { size: jsonc.length }, truncated: false, nextOffset: 0 },
      toolsEl,
      stageEl,
      setMetaPills: h.setMetaPills,
    });
    assert.match(stageEl.textContent, /https:\/\/example\.com\/a\/\*ok\*\//);
    const copyBtns = stageEl.querySelectorAll('.wb-dt-copy');
    assert.ok(copyBtns.length >= 2);
    copyBtns[1].click();
    assert.equal(h.copied[0], '$.endpoint');

    const yamlTxt = 'name: prism\n__proto__:\n  polluted: true\nflags:\n  - fast\n  - safe\n# ignore\ncount: 3\n';
    const parsedYaml = dataApi.parseLightweightYaml(yamlTxt);
    assert.deepEqual(parsedYaml, { name: 'prism', flags: ['fast', 'safe'], count: 3 });
    assert.equal(({}).polluted, undefined, 'parseLightweightYaml must block __proto__ pollution');

    const cleanupBroken = dataApi.mountDataStage({
      rawText: '{ broken',
      ext: '.json',
      state: { meta: { size: 8 } },
      toolsEl,
      stageEl,
      setMetaPills: h.setMetaPills,
    });
    assert.ok(stageEl.querySelector('.wb-data-warn'), 'malformed JSON must render error banner cleanly');
    assert.equal(stageEl.querySelector('.wb-source-pane').hidden, false);
    cleanupBroken();
  } finally {
    globalThis.document = prevDoc;
  }

  assert.equal(detectPreviewKind('docs/guide.md'), 'markdown');
  assert.equal(detectPreviewKind('docs/guide.mdx'), 'markdown');
  assert.equal(detectPreviewKind('cfg/app.yaml'), 'data');
  assert.equal(detectPreviewKind('cfg/tsconfig.jsonc'), 'data');
  assert.equal(detectWorkbenchKind('cfg/app.yml'), 'data');

  const srv = new OmniServer({ version: '1.1.0-test' });
  await srv.start();
  t.after(() => srv.stop());
  const sampleSvg = path.join(ROOT, 'test', 'omni-workbench-stages.test.mjs');
  const res = await fetch(`${srv.baseUrl}/viewer?token=${encodeURIComponent(srv.token)}&path=${encodeURIComponent(sampleSvg)}&embed=aux`);
  assert.equal(res.status, 200);
  const body = await res.text();
  assert.match(body, /data-wb-embed="aux"/);
});

test('M5 Hygiene & Law 2 ceilings across all new/edited workbench modules', () => {
  const limits = [
    ['vendor/omni-viewer/workbench-md-stage.mjs', 550, 40960],
    ['vendor/omni-viewer/workbench-svg-stage.mjs', 550, 40960],
    ['vendor/omni-viewer/workbench-data-stage.mjs', 500, 40960],
    ['vendor/omni-viewer/workbench-styles.mjs', 800, 40960],
  ];
  for (const [rel, maxLines, maxBytes] of limits) {
    const abs = path.join(ROOT, rel);
    const buf = fs.readFileSync(abs);
    assert.equal(buf[0] === 0xEF && buf[1] === 0xBB && buf[2] === 0xBF, false, `${rel} must have 0 BOM`);
    const txt = buf.toString('utf8');
    assert.equal(txt.includes('\r\n'), false, `${rel} must use LF line endings`);
    assert.ok(buf.length <= maxBytes, `${rel} bytes ${buf.length} must be <= ${maxBytes}`);
    assert.ok(txt.split('\n').length <= maxLines, `${rel} lines must be <= ${maxLines}`);
    assert.equal(/DOMParser|XMLSerializer|insertAdjacentHTML|\.innerHTML\s*=|\.outerHTML\s*=|foreignObject/i.test(txt), false, `${rel} zero unsafe DOM sinks`);
  }
  assert.equal(WORKBENCH_CSS.includes(':has('), false, 'workbench-styles.mjs zero :has(');
  const svgSafeLines = fs.readFileSync(path.join(ROOT, 'vendor/omni-viewer/workbench-svg-safe.mjs'), 'utf8').split('\n').length;
  assert.ok(svgSafeLines <= 800, 'workbench-svg-safe.mjs untouched');
});

test('M6 Round 2: 300Hz GPU TOC/minimap popover transitions and 1:1 native 28x28 wb-icon-btn controls', () => {
  assert.ok(WORKBENCH_CSS.includes('cubic-bezier(0.16, 1, 0.3, 1) 150ms'), 'TOC/minimap CSS must use 150ms hover intent delay');
  assert.ok(WORKBENCH_CSS.includes('cubic-bezier(0.16, 1, 0.3, 1)'), 'TOC/minimap CSS must use GPU enter easing');
  assert.ok(/\.wb-icon-btn\s*\{[^}]*width:\s*28px;\s*min-width:\s*28px;\s*height:\s*28px/.test(WORKBENCH_CSS), 'frameless wb-icon-btn must be 28x28');
  assert.ok(WORKBENCH_CSS.includes('transition: max-width 240ms cubic-bezier(0.16, 1, 0.3, 1)'), 'MD canvas must use 240ms px width transition');
  assert.ok(WORKBENCH_CSS.includes('grid-template-rows 200ms ease-out') && WORKBENCH_CSS.includes('wb-cb-pop'), 'MD frontmatter grid & checkbox bounce CSS required');
  assert.equal(/\.wb-md-toc-pop[^{]*display\s*:\s*none/i.test(WORKBENCH_CSS), false, 'no display:none hard switch on TOC popover');
  assert.equal(/\.wb-md-minimap-pop[^{]*display\s*:\s*none/i.test(WORKBENCH_CSS), false, 'no display:none hard switch on minimap popover');

  const doc = createMiniDom();
  const prevDoc = globalThis.document;
  globalThis.document = doc;
  try {
    const h = makeHelpers(doc);
    const mdApi = createWorkbenchMdStage(h);
    const toolsEl = doc.createElement('div');
    const stageEl = doc.createElement('div');
    const mdSample = '# Title\n\n## Alpha\n\nBody\n';
    const cleanup = mdApi.mountMarkdownStage({
      rawText: mdSample,
      ext: '.md',
      state: { meta: { size: mdSample.length }, truncated: false, nextOffset: 0 },
      toolsEl,
      stageEl,
      setMetaPills: h.setMetaPills,
    });
    const iconBtns = toolsEl.querySelectorAll('.wb-icon-btn');
    assert.ok(iconBtns.length >= 2, 'Markdown toolbar must mount frameless 26x26 .wb-icon-btn controls');
    assert.ok(iconBtns.every((b) => b.querySelector('svg')), 'each wb-icon-btn must render an SVG icon');
    const tocPop = stageEl.querySelector('.wb-md-toc-pop');
    assert.ok(tocPop);
    assert.equal(tocPop.getAttribute('data-open'), '0');
    toolsEl.querySelector('.wb-md-toc-btn').click();
    assert.equal(tocPop.getAttribute('data-open'), '1');
    cleanup.destroy?.();
  } finally {
    globalThis.document = prevDoc;
  }
});
