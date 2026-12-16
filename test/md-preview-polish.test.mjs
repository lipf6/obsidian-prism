import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const artPolish = require(path.join(ROOT, 'vendor', 'omni-viewer', 'omni-artifact-polish.js'));

const CANONICAL_11_LOCALES = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const NON_CJK_8_LOCALES = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
const SVG_NS = 'http://www.w3.org/2000/svg';

function createMiniDom() {
  const listenersByNode = new WeakMap();
  const matchesSingle = (el, sel) => {
    const s = sel.trim();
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
  };
  const matchesSelector = (el, selector) => {
    if (!el || !selector) return false;
    for (const part of String(selector).split(',')) {
      const tokens = part.trim().split(/\s+/).filter(Boolean);
      if (!tokens.length) continue;
      if (!matchesSingle(el, tokens[tokens.length - 1])) continue;
      let ok = true, cur = el.parentElement;
      for (let i = tokens.length - 2; i >= 0; i--) {
        let found = false;
        while (cur) {
          if (matchesSingle(cur, tokens[i])) { found = true; cur = cur.parentElement; break; }
          cur = cur.parentElement;
        }
        if (!found) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  };

  class MiniText {
    constructor(val) { this.nodeType = 3; this.nodeValue = String(val ?? ''); this.parentNode = null; }
    get textContent() { return this.nodeValue; }
  }

  class MiniNode {
    constructor(tag, ns = null) {
      this.tagName = String(tag).toUpperCase();
      this.nodeType = 1;
      this.namespaceURI = ns;
      this.attrs = new Map();
      this.childNodes = [];
      this.parentNode = null;
      this.style = {};
      this.hidden = false;
      this.checked = false;
      this.clientWidth = 0;
      this._rect = { left: 0, top: 0, width: 720, height: 600, right: 720, bottom: 600 };
      this.scrolled = 0;
      this.classList = {
        add: (...cls) => {
          const cur = new Set(String(this.attrs.get('class') || '').split(/\s+/).filter(Boolean));
          for (const c of cls) if (c) cur.add(c);
          this.attrs.set('class', [...cur].join(' '));
        },
        remove: (...cls) => {
          const cur = new Set(String(this.attrs.get('class') || '').split(/\s+/).filter(Boolean));
          for (const c of cls) cur.delete(c);
          this.attrs.set('class', [...cur].join(' '));
        },
        contains: (c) => String(this.attrs.get('class') || '').split(/\s+/).includes(c),
      };
      if (ns === SVG_NS) {
        Object.defineProperty(this, 'className', {
          configurable: true,
          get() { return { baseVal: String(this.attrs.get('class') || '') }; },
        });
      }
    }
    get children() { return this.childNodes.filter((c) => c.nodeType === 1); }
    get parentElement() { return this.parentNode; }
    get firstChild() { return this.childNodes[0] || null; }
    get isConnected() {
      let cur = this;
      while (cur) { if (cur === doc.documentElement) return true; cur = cur.parentNode; }
      return false;
    }
    get id() { return this.attrs.get('id') || ''; }
    set id(v) { this.attrs.set('id', String(v)); }
    get className() { return this.attrs.get('class') || ''; }
    set className(v) { this.attrs.set('class', String(v)); }
    get textContent() { return this.childNodes.map((c) => c.textContent).join(''); }
    set textContent(v) { this.childNodes = v === '' || v == null ? [] : [new MiniText(v)]; }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    getBoundingClientRect() { return { ...this._rect }; }
    scrollIntoView() { this.scrolled += 1; }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.childNodes.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentNode) child.parentNode.removeChild(child);
      const idx = this.childNodes.indexOf(ref);
      child.parentNode = this;
      if (idx < 0) this.childNodes.push(child);
      else this.childNodes.splice(idx, 0, child);
      return child;
    }
    removeChild(child) {
      const idx = this.childNodes.indexOf(child);
      if (idx >= 0) { this.childNodes.splice(idx, 1); child.parentNode = null; }
      return child;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    contains(other) {
      let cur = other;
      while (cur) { if (cur === this) return true; cur = cur.parentNode; }
      return false;
    }
    matches(sel) { return matchesSelector(this, sel); }
    querySelectorAll(sel) {
      const out = [];
      const walk = (n) => {
        for (const ch of n.children) {
          if (ch.matches(sel)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
    addEventListener(type, fn, cap = false) {
      const list = listenersByNode.get(this) || [];
      list.push({ type, fn, cap: Boolean(cap) });
      listenersByNode.set(this, list);
    }
    removeEventListener(type, fn, cap = false) {
      const list = listenersByNode.get(this) || [];
      listenersByNode.set(this, list.filter((e) => !(e.type === type && e.fn === fn && e.cap === Boolean(cap))));
    }
    dispatchEvent(ev) {
      const event = Object.assign({ target: this, preventDefault() {}, stopPropagation() {} }, ev);
      const list = [...(listenersByNode.get(this) || [])];
      for (const e of list) if (e.type === event.type) e.fn(event);
      return true;
    }
    click() { this.dispatchEvent({ type: 'click', target: this }); }
  }

  const roCallbacks = [];
  class MockRO {
    constructor(cb) { this.cb = cb; this.disconnected = false; roCallbacks.push(this); }
    observe() {}
    disconnect() { this.disconnected = true; }
  }

  const store = new Map();
  const doc = {
    documentElement: new MiniNode('html'),
    head: new MiniNode('head'),
    body: new MiniNode('body'),
    createElement: (tag) => new MiniNode(tag),
    createElementNS: (ns, tag) => new MiniNode(tag, ns),
    createTextNode: (t) => new MiniText(t),
    getElementById: (id) => doc.documentElement.querySelector('#' + id),
    querySelector: (sel) => doc.documentElement.querySelector(sel),
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
    addEventListener(type, fn, cap = false) { doc.documentElement.addEventListener(type, fn, cap); },
    removeEventListener(type, fn, cap = false) { doc.documentElement.removeEventListener(type, fn, cap); },
    dispatchEvent(ev) { return doc.documentElement.dispatchEvent(ev); },
  };
  doc.documentElement.setAttribute('data-ag-cs-lang', 'zh-CN');
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    ResizeObserver: MockRO,
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame: () => {},
  };

  return {
    win, doc, store,
    triggerResize: () => { for (const r of roCallbacks) if (!r.disconnected) r.cb(); },
  };
}

test('M5 Artifact Polish static hygiene: <=780 lines / 39KB, A4 26px frameless icons, 300Hz GPU motion (0 display:none on popovers), 11 locales', () => {
  const filePath = path.join(ROOT, 'vendor', 'omni-viewer', 'omni-artifact-polish.js');
  const buf = fs.readFileSync(filePath);
  const src = buf.toString('utf8');

  assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, '0 BOM');
  assert.equal(/\r\n/.test(src), false, 'LF only');
  assert.ok(src.split('\n').length <= 780, `lines ${src.split('\n').length} must be <= 780`);
  assert.ok(buf.length <= 39936, `bytes ${buf.length} must be <= 39936`);

  const bannedSink = new RegExp(['inner' + 'HTML', 'outer' + 'HTML', 'insertAdjacent' + 'HTML', 'DOM' + 'Parser', 'foreign' + 'Object'].join('|'));
  assert.equal(bannedSink.test(src), false, '0 banned HTML sinks');

  const css = artPolish.ARTIFACT_POLISH_CSS;
  assert.equal(/[^\x09\x0A\x0D\x20-\x7E]/.test(css), false, 'CSS must be 100% pure ASCII');
  assert.equal(/:has\(/i.test(css), false, 'CSS must have 0 :has(');
  assert.equal(/#B6CEFF|#DCE6FF|rgba\(\s*164\s*,\s*196\s*,\s*255/i.test(css), false, '0 hardcoded cold blue');
  assert.ok(css.includes('--max-artifact-width:56rem') && css.includes('--max-artifact-width:100%'), 'must drive native --max-artifact-width');
  assert.ok(css.includes('--ag-prism-border-strong') && css.includes('--ag-prism-status-success'), 'must style high-contrast checkboxes with --ag-prism-* tokens');
  assert.equal(/float:\s*right/i.test(css), false, 'must NOT use legacy float:right flex-broken TOC');

  // A4 1:1 native 28x28 frameless linear micro-icon + 300Hz GPU motion contract
  assert.ok(css.includes('width:28px;height:28px;padding:0;border:0;border-radius:6px;background:transparent'), 'A4 buttons must clone native 28x28 frameless transparent icons');
  assert.ok(css.includes('&[data-active="1"]{background:transparent;color:var(--ag-prism-accent);}') && css.includes('transition:max-width .24s'), 'active width must stay transparent with accent tint & 240ms px transition');
  assert.ok(css.includes('ag-art-cb-pop') && css.includes('ag-art-fm-in'), 'checkbox bounce and frontmatter reveal animations required');
  // 300Hz GPU motion contract: ZERO display:none on TOC popover / minimap flyout / minimap strip
  assert.equal(/data-open="0"[^}]*display:\s*none/i.test(css), false, 'TOC/flyout must NEVER toggle via display:none');
  assert.equal(/data-visible="0"[^}]*display:\s*none/i.test(css), false, 'minimap must NEVER toggle via display:none');
  assert.ok(css.includes('cubic-bezier(.16,1,.3,1)') && css.includes('cubic-bezier(.4,0,1,1)'), 'must use 300Hz ease-out / faster ease-in curves');
  assert.ok(css.includes('prefers-reduced-motion:reduce') && css.includes('data-ag-cs-motion="off"'), 'must honor reduced-motion and motion=off');
  assert.equal(artPolish.MM_HOVER_INTENT_MS, 150);
  assert.equal(artPolish.MM_LEAVE_GRACE_MS, 140);

  assert.deepEqual([...artPolish.SUPPORTED_LOCALES], CANONICAL_11_LOCALES);
  assert.equal('yue' in artPolish.LABELS, false);
  const enKeys = Object.keys(artPolish.LABELS.en);
  for (const loc of CANONICAL_11_LOCALES) {
    assert.ok(artPolish.LABELS[loc], `missing locale ${loc}`);
    for (const k of enKeys) {
      const val = artPolish.LABELS[loc][k];
      assert.equal(typeof val, 'string');
      assert.ok(val.trim().length > 0);
      if (NON_CJK_8_LOCALES.includes(loc)) assert.equal(CJK_RE.test(val), false, `${loc}.${k} leaked CJK`);
    }
  }
});

test('M5 A4 + 300Hz GPU: frameless 26px header icons, ScrollSpy dynamic title, width toggle (>960px), and minimap 150ms Hover Intent / 140ms leave grace', async () => {
  const { win, doc, store, triggerResize } = createMiniDom();

  const view = doc.createElement('div');
  view.setAttribute('data-testid', 'artifact-view');
  view._rect = { left: 0, top: 0, width: 720, height: 800, right: 720, bottom: 800 };

  const header = doc.createElement('div');
  header.setAttribute('data-testid', 'artifact-editor-header');
  const titleSpan = doc.createElement('span');
  titleSpan.textContent = 'MD Preview Redesign Plan';
  header.appendChild(titleSpan);

  const scroller = doc.createElement('div');
  scroller.className = 'jetski-scrollable-element';
  scroller._rect = { left: 0, top: 44, width: 720, height: 756, right: 720, bottom: 800 };

  const content = doc.createElement('div');
  content.setAttribute('data-testid', 'commentable-content');
  content._rect = { left: 20, top: 44, width: 680, height: 1400, right: 700, bottom: 1444 };

  const mdRoot = doc.createElement('div');
  mdRoot.setAttribute('data-markdown-root', '1');
  const h1 = doc.createElement('h1'); h1.textContent = '1. Overview'; h1._rect = { left: 20, top: 60, width: 600, height: 32, right: 620, bottom: 92 };
  const h2 = doc.createElement('h2'); h2.textContent = '2. TOC Design'; h2._rect = { left: 20, top: 340, width: 600, height: 28, right: 620, bottom: 368 };
  const h3 = doc.createElement('h3'); h3.textContent = '2.1 Minimap Safety'; h3._rect = { left: 20, top: 720, width: 600, height: 24, right: 620, bottom: 744 };
  const h4 = doc.createElement('h4'); h4.textContent = '2.1.1 Gutter Math'; h4._rect = { left: 20, top: 1080, width: 600, height: 22, right: 620, bottom: 1102 };
  const gutterBtn = doc.createElement('button');
  gutterBtn.setAttribute('data-testid', 'gutter-comment-button');
  gutterBtn.textContent = '+';

  mdRoot.appendChild(h1); mdRoot.appendChild(h2); mdRoot.appendChild(h3); mdRoot.appendChild(h4);
  content.appendChild(mdRoot); content.appendChild(gutterBtn);
  scroller.appendChild(content);
  view.appendChild(header); view.appendChild(scroller);
  doc.body.appendChild(view);

  const ctl = artPolish.createArtifactPolishController({ win, doc });
  assert.equal(ctl.sync(doc), 1);

  // Header controls mounted inside artifact-editor-header (NOT artifact-view.firstChild!)
  const controls = header.querySelector('.ag-art-controls');
  assert.ok(controls, 'controls must mount inside artifact-editor-header');
  assert.notEqual(view.children[0].getAttribute('data-ag-artifact-toc'), '1', 'TOC must NEVER be artifact-view firstChild');

  // A4: Pure frameless icon buttons (0 inline text inside button, rich dynamic title)
  const tocBtn = controls.querySelector('.ag-art-toc-btn');
  const widthBtn = controls.querySelector('.ag-art-width-btn');
  assert.equal(tocBtn.textContent, '', 'TOC button must be pure linear micro-icon with zero text capsule');
  assert.ok(tocBtn.querySelector('svg'), 'TOC button must render linear SVG icon under read-only className trap');
  assert.equal(widthBtn.textContent, '', 'Width button must be pure linear micro-icon with zero text capsule');
  assert.ok(widthBtn.querySelector('svg'), 'Width button must render linear SVG icon');

  // Window contract exposed cleanly
  assert.ok(win.__agPrismArtifactPolish);
  assert.equal(win.__agPrismArtifactPolish.getWidthMode(), 'centered');
  assert.equal(win.__agPrismArtifactPolish.getTitle(), 'MD Preview Redesign Plan');

  // Narrow dual-pane (720px <= 960px): width toggle hidden (only 1 TOC icon visible) & minimap hidden
  assert.equal(win.__agPrismArtifactPolish.canToggleWidth(), false);
  assert.equal(widthBtn.getAttribute('data-hidden'), '1');
  assert.equal(view.querySelector('.ag-art-minimap').getAttribute('data-visible'), '0');

  // TOC starts collapsed (data-open="0")
  const tocPop = view.querySelector('[data-ag-artifact-toc="1"]');
  assert.equal(tocPop.getAttribute('data-open'), '0');
  assert.equal(tocPop.getAttribute('data-ag-cs-prism-box'), '1');
  assert.equal(tocPop.getAttribute('data-ag-cs-prism-reflect'), 'bottom');
  assert.equal(tocPop.querySelectorAll('.ag-art-toc-item').length, 4);

  // Toggle TOC via contract & close via Escape
  assert.equal(win.__agPrismArtifactPolish.toggleToc(), true);
  assert.equal(tocPop.getAttribute('data-open'), '1');
  doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(tocPop.getAttribute('data-open'), '0');

  // ScrollSpy on real .jetski-scrollable-element updates active heading & dynamic button title
  h1._rect.top = -220; h2._rect.top = 70; h3._rect.top = 420;
  scroller.dispatchEvent({ type: 'scroll' });
  assert.equal(tocPop.querySelectorAll('.ag-art-toc-item')[1].getAttribute('data-active'), '1');
  assert.ok(tocBtn.getAttribute('title').includes('2. TOC Design'), 'TOC button title must reflect active heading');

  // Clicking item jumps smoothly and closes popover
  win.__agPrismArtifactPolish.toggleToc();
  tocPop.querySelectorAll('.ag-art-toc-item')[2].click();
  assert.equal(h3.scrolled, 1);
  assert.equal(tocPop.getAttribute('data-open'), '0');

  // Fullscreen centered (1480px, content right=1188 -> rightGutter=292 >= 260): width btn & minimap BOTH show!
  view._rect = { left: 0, top: 0, width: 1480, height: 900, right: 1480, bottom: 900 };
  content._rect = { left: 292, top: 44, width: 896, height: 1400, right: 1188, bottom: 1444 };
  triggerResize();
  assert.equal(win.__agPrismArtifactPolish.canToggleWidth(), true);
  assert.equal(widthBtn.getAttribute('data-hidden'), '0');
  const mm = view.querySelector('.ag-art-minimap');
  const flyout = mm.querySelector('.ag-art-mm-flyout');
  assert.equal(mm.getAttribute('data-visible'), '1');
  assert.equal(mm.querySelectorAll('.ag-art-mm-tick').length, 4);

  // 150ms Hover Intent: quick brush-by MUST NOT open flyout
  mm.dispatchEvent({ type: 'pointerenter' });
  assert.equal(flyout.getAttribute('data-open'), '0', 'flyout must wait 150ms Hover Intent before opening');
  await new Promise((r) => setTimeout(r, 40));
  mm.dispatchEvent({ type: 'pointerleave' });
  await new Promise((r) => setTimeout(r, 150));
  assert.equal(flyout.getAttribute('data-open'), '0', 'leaving before 150ms must cancel Hover Intent');

  // Sustained hover (>=150ms) opens flyout; leave waits 140ms grace before closing
  mm.dispatchEvent({ type: 'pointerenter' });
  await new Promise((r) => setTimeout(r, 180));
  assert.equal(flyout.getAttribute('data-open'), '1', 'sustained hover past 150ms must open flyout');
  mm.dispatchEvent({ type: 'pointerleave' });
  assert.equal(flyout.getAttribute('data-open'), '1', 'leave must hold open during 140ms grace window');
  await new Promise((r) => setTimeout(r, 175));
  assert.equal(flyout.getAttribute('data-open'), '0', 'flyout must close cleanly after 140ms grace');

  // Toggle to full width -> persists to localStorage & hides minimap immediately
  assert.equal(win.__agPrismArtifactPolish.toggleWidth(), 'full');
  assert.equal(store.get(artPolish.WIDTH_STORE_KEY), 'full');
  assert.equal(view.getAttribute('data-ag-art-width'), 'full');
  assert.equal(mm.getAttribute('data-visible'), '0');

  // Toggle back to centered -> minimap returns
  assert.equal(win.__agPrismArtifactPolish.toggleWidth(), 'centered');
  assert.equal(mm.getAttribute('data-visible'), '1');

  ctl.destroy();
  assert.equal(win.__agPrismArtifactPolish, undefined);
  assert.equal(view.querySelector('[data-ag-artifact-owned="1"]'), null);
  assert.equal(doc.getElementById(artPolish.STYLE_ID), null);
});

test('M5 strict YAML frontmatter anti-false-positive: never folds body quotes or mid-doc pre blocks; folds valid opening fenced YAML', () => {
  const { win, doc } = createMiniDom();

  const v1 = doc.createElement('div');
  v1.setAttribute('data-testid', 'artifact-view');
  const r1 = doc.createElement('div');
  r1.setAttribute('data-markdown-root', '1');
  const title = doc.createElement('h1'); title.textContent = 'Config Guide';
  const quote = doc.createElement('blockquote'); quote.textContent = 'host: 127.0.0.1\nport: 11500';
  const codePre = doc.createElement('pre'); codePre.textContent = '---\nmode: auto\nlevel: high\n---';
  r1.appendChild(title); r1.appendChild(quote); r1.appendChild(codePre);
  v1.appendChild(r1);
  doc.body.appendChild(v1);

  const v2 = doc.createElement('div');
  v2.setAttribute('data-testid', 'artifact-view');
  const r2 = doc.createElement('div');
  r2.setAttribute('data-markdown-root', '1');
  const openQuote = doc.createElement('blockquote'); openQuote.textContent = '---\nauthor: Alice\nstatus: open\n---';
  r2.appendChild(openQuote);
  v2.appendChild(r2);
  doc.body.appendChild(v2);

  const v3 = doc.createElement('div');
  v3.setAttribute('data-testid', 'artifact-view');
  const r3 = doc.createElement('div');
  r3.setAttribute('data-markdown-root', '1');
  const validFm = doc.createElement('pre'); validFm.textContent = '---\ntitle: Release Spec\nversion: 1.1.0\n---';
  const bodyP = doc.createElement('p'); bodyP.textContent = 'Real body paragraph.';
  r3.appendChild(validFm); r3.appendChild(bodyP);
  v3.appendChild(r3);
  doc.body.appendChild(v3);

  const ctl = artPolish.createArtifactPolishController({ win, doc });
  ctl.sync(doc);

  assert.equal(v1.querySelector('[data-ag-artifact-fm="1"]'), null, 'mid-doc pre/blockquote must NOT be folded');
  assert.equal(quote.hidden, false);
  assert.equal(codePre.hidden, false);
  assert.equal(v2.querySelector('[data-ag-artifact-fm="1"]'), null, 'opening blockquote must NOT be folded');
  assert.equal(openQuote.hidden, false);
  assert.ok(v3.querySelector('[data-ag-artifact-fm="1"]'), 'valid opening fenced YAML must fold');
  assert.equal(validFm.hidden, true);

  ctl.destroy();
  assert.equal(validFm.hidden, false);
});

test('M5 extractMarkdown DOM->MD serializer: headings, inline marks, code fences, quotes, task checkboxes (classic + ZUb), tables, and skips owned UI', () => {
  const { win, doc } = createMiniDom();
  const view = doc.createElement('div');
  view.setAttribute('data-testid', 'artifact-view');
  const md = doc.createElement('div');
  md.setAttribute('data-markdown-root', '1');

  const h1 = doc.createElement('h1'); h1.textContent = 'Release Plan';
  const p = doc.createElement('p');
  p.appendChild(doc.createTextNode('Read '));
  const strong = doc.createElement('strong'); strong.textContent = 'strict';
  p.appendChild(strong);
  p.appendChild(doc.createTextNode(' '));
  const inlineCode = doc.createElement('code'); inlineCode.textContent = 'foo_bar';
  p.appendChild(inlineCode);
  p.appendChild(doc.createTextNode(' via '));
  const link = doc.createElement('a'); link.setAttribute('href', 'https://example.com'); link.textContent = 'docs';
  p.appendChild(link);

  const ul = doc.createElement('ul');
  const li1 = doc.createElement('li');
  const cb1 = doc.createElement('input'); cb1.setAttribute('type', 'checkbox'); cb1.checked = true;
  li1.appendChild(cb1); li1.appendChild(doc.createTextNode('Fix TOC overlap'));
  const li2 = doc.createElement('li');
  const cb2 = doc.createElement('div'); cb2.setAttribute('role', 'checkbox'); cb2.setAttribute('aria-checked', 'false');
  li2.appendChild(cb2); li2.appendChild(doc.createTextNode('Polish dark checkboxes'));
  ul.appendChild(li1); ul.appendChild(li2);

  const pre = doc.createElement('pre');
  const code = doc.createElement('code'); code.className = 'language-js'; code.textContent = 'const x = 1;\n';
  pre.appendChild(code);

  const bq = doc.createElement('blockquote');
  const bqp = doc.createElement('p'); bqp.textContent = 'Keep it minimal.';
  bq.appendChild(bqp);

  const tbl = doc.createElement('table');
  const tr1 = doc.createElement('tr');
  const th1 = doc.createElement('th'); th1.textContent = 'Key';
  const th2 = doc.createElement('th'); th2.textContent = 'Val';
  tr1.appendChild(th1); tr1.appendChild(th2);
  const tr2 = doc.createElement('tr');
  const td1 = doc.createElement('td'); td1.textContent = 'Width';
  const td2 = doc.createElement('td'); td2.textContent = '56rem';
  tr2.appendChild(td1); tr2.appendChild(td2);
  const tr3 = doc.createElement('tr');
  const td3 = doc.createElement('td'); td3.textContent = 'Esc\\';
  const td4 = doc.createElement('td'); td4.textContent = 'a|b';
  tr3.appendChild(td3); tr3.appendChild(td4);
  tbl.appendChild(tr1); tbl.appendChild(tr2); tbl.appendChild(tr3);

  const gutterBtn = doc.createElement('button');
  gutterBtn.setAttribute('data-testid', 'gutter-comment-button');
  gutterBtn.textContent = '+';

  md.appendChild(h1); md.appendChild(p); md.appendChild(ul); md.appendChild(pre); md.appendChild(bq); md.appendChild(tbl); md.appendChild(gutterBtn);
  view.appendChild(md);
  doc.body.appendChild(view);

  const ctl = artPolish.createArtifactPolishController({ win, doc });
  ctl.sync(doc);
  const out = win.__agPrismArtifactPolish.extractMarkdown();
  assert.ok(out.includes('# Release Plan'));
  assert.ok(out.includes('Read **strict** `foo_bar` via [docs](https://example.com)'));
  assert.ok(out.includes('- [x] Fix TOC overlap'));
  assert.ok(out.includes('- [ ] Polish dark checkboxes'));
  assert.ok(out.includes('```js\nconst x = 1;\n```'));
  assert.ok(out.includes('> Keep it minimal.'));
  assert.ok(out.includes('| Key | Val |\n| --- | --- |\n| Width | 56rem |\n| Esc\\\\ | a\\|b |'));
  assert.equal(out.includes('+'), false, 'must skip gutter-comment-button and owned UI');

  ctl.destroy();
});

test('M5 Round 2 real 2.39.0 manager-mainContent: walks 10 ancestors inside [data-side-panel-body] to insert directly before more-actions-overflow, zero body overlap, cleans up on destroy', () => {
  const { win, doc } = createMiniDom();

  const sideBody = doc.createElement('div');
  sideBody.setAttribute('data-side-panel-body', '1');

  // Realistic 2.39.0 native header row sitting 10 levels above [data-testid="artifact-view"]
  const paneRoot = doc.createElement('div');
  const nativeHeader = doc.createElement('div');
  nativeHeader.className = 'flex items-center justify-between border-b browser-hole-opaque';
  const titleNode = doc.createElement('span');
  titleNode.textContent = 'implementation_plan.md';
  const actionGroup = doc.createElement('div');
  actionGroup.className = 'flex items-center gap-1 shrink';
  const btnMore = doc.createElement('button');
  btnMore.setAttribute('data-testid', 'more-actions-overflow');
  const btnRefresh = doc.createElement('button');
  btnRefresh.setAttribute('data-testid', 'artifact-refresh');
  const btnSidebar = doc.createElement('button');
  btnSidebar.setAttribute('data-testid', 'sidebar-toggle');
  actionGroup.appendChild(btnMore);
  actionGroup.appendChild(btnRefresh);
  actionGroup.appendChild(btnSidebar);
  nativeHeader.appendChild(titleNode);
  nativeHeader.appendChild(actionGroup);
  paneRoot.appendChild(nativeHeader);

  // 9 intermediate wrapper divs so paneRoot is 10 hops above artifact-view
  let host = paneRoot;
  for (let i = 0; i < 9; i++) {
    const wrap = doc.createElement('div');
    host.appendChild(wrap);
    host = wrap;
  }

  const view = doc.createElement('div');
  view.setAttribute('data-testid', 'artifact-view');
  const scroller = doc.createElement('div');
  scroller.className = 'jetski-scrollable-element';
  const md = doc.createElement('div');
  md.setAttribute('data-markdown-root', '1');
  const h1 = doc.createElement('h1'); h1.textContent = 'Section A';
  const h2 = doc.createElement('h2'); h2.textContent = 'Section B';
  const ul = doc.createElement('ul');
  const li = doc.createElement('li');
  const zubBox = doc.createElement('div');
  zubBox.className = 'rounded-full border border-primary bg-primary';
  const checkSvg = doc.createElementNS(SVG_NS, 'svg');
  zubBox.appendChild(checkSvg);
  li.appendChild(zubBox);
  li.appendChild(doc.createTextNode('ZUb checked item'));
  ul.appendChild(li);
  md.appendChild(h1); md.appendChild(h2); md.appendChild(ul);
  scroller.appendChild(md);
  view.appendChild(scroller);
  host.appendChild(view);
  sideBody.appendChild(paneRoot);
  doc.body.appendChild(sideBody);

  const ctl = artPolish.createArtifactPolishController({ win, doc });
  ctl.sync(doc);

  const controls = actionGroup.querySelector('.ag-art-controls');
  assert.ok(controls, 'controls must walk up 10 ancestors and mount inside native right action group');
  assert.equal(controls.classList.contains('is-inline'), true, 'controls inside native action group must use is-inline');
  assert.equal(controls.classList.contains('is-floating'), false, 'must NEVER fall back to is-floating over body text');
  assert.equal(actionGroup.children.indexOf(controls), actionGroup.children.indexOf(btnMore) - 1, 'controls must sit immediately LEFT of more-actions-overflow');
  assert.equal(win.__agPrismArtifactPolish.getTitle(), 'implementation_plan.md', 'getTitle must read native ancestor header title');
  assert.equal(zubBox.getAttribute('data-ag-task-checked'), '1', 'ZUb checked box must be marked data-ag-task-checked=1');
  assert.ok(win.__agPrismArtifactPolish.extractMarkdown().includes('- [x] ZUb checked item'));

  // Disconnecting view & syncing must clean up externally mounted controls with 0 orphan nodes
  view.remove();
  ctl.sync(doc);
  assert.equal(actionGroup.querySelector('.ag-art-controls'), null, 'removing view must clean up ancestor-mounted controls');

  ctl.destroy();
  assert.equal(doc.querySelector('[data-ag-artifact-owned="1"]'), null);
});
