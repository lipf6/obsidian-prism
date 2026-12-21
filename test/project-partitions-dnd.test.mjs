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

const dndMod = require(path.join(ROOT, 'vendor', 'project-partitions', 'partitions-dnd.js'));
const partitionsFactory = require(path.join(ROOT, 'vendor', 'project-partitions', 'partitions-client.js'));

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

  class MiniNode {
    constructor(tag, ns = null) {
      this.tagName = String(tag).toUpperCase();
      this.nodeType = 1;
      this.namespaceURI = ns;
      this.attrs = new Map();
      this.children = [];
      this.parentNode = null;
      this.style = {};
      this.scrollTop = 0;
      this._text = '';
      this._rect = { left: 10, top: 40, width: 220, height: 32, right: 230, bottom: 72 };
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
    get parentElement() { return this.parentNode; }
    get firstChild() { return this.children[0] || null; }
    get nextSibling() {
      if (!this.parentNode) return null;
      const idx = this.parentNode.children.indexOf(this);
      return idx >= 0 && idx + 1 < this.parentNode.children.length ? this.parentNode.children[idx + 1] : null;
    }
    get nextElementSibling() { return this.nextSibling; }
    get isConnected() {
      let cur = this;
      while (cur) { if (cur === doc.documentElement) return true; cur = cur.parentNode; }
      return false;
    }
    get id() { return this.attrs.get('id') || ''; }
    set id(v) { this.attrs.set('id', String(v)); }
    get className() { return this.attrs.get('class') || ''; }
    set className(v) { this.attrs.set('class', String(v)); }
    get textContent() {
      if (!this.children.length) return this._text;
      return this._text + this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) { this.children = []; this._text = String(v ?? ''); }
    setAttribute(k, v) { this.attrs.set(k, String(v)); }
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; }
    hasAttribute(k) { return this.attrs.has(k); }
    removeAttribute(k) { this.attrs.delete(k); }
    getBoundingClientRect() { return { ...this._rect }; }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (!ref) return this.appendChild(child);
      if (child.parentNode) child.parentNode.removeChild(child);
      const idx = this.children.indexOf(ref);
      child.parentNode = this;
      if (idx < 0) this.children.push(child);
      else this.children.splice(idx, 0, child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) { this.children.splice(idx, 1); child.parentNode = null; }
      return child;
    }
    remove() { if (this.parentNode) this.parentNode.removeChild(this); }
    replaceChildren(...nodes) {
      while (this.children.length) this.removeChild(this.children[0]);
      for (const n of nodes) this.appendChild(n);
    }
    contains(other) {
      let cur = other;
      while (cur) { if (cur === this) return true; cur = cur.parentNode; }
      return false;
    }
    matches(sel) { return matchesSelector(this, sel); }
    closest(sel) {
      let cur = this;
      while (cur) { if (cur.matches(sel)) return cur; cur = cur.parentNode; }
      return null;
    }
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

  let hitTarget = null;
  const rafQueue = [];
  let rafId = 1;

  const doc = {
    documentElement: new MiniNode('html'),
    head: new MiniNode('head'),
    body: new MiniNode('body'),
    createElement: (tag) => new MiniNode(tag),
    createElementNS: (ns, tag) => new MiniNode(tag, ns),
    getElementById: (id) => doc.documentElement.querySelector('#' + id),
    querySelector: (sel) => doc.documentElement.querySelector(sel),
    querySelectorAll: (sel) => doc.documentElement.querySelectorAll(sel),
    elementFromPoint: () => hitTarget,
    addEventListener(type, fn, cap = false) { doc.documentElement.addEventListener(type, fn, cap); },
    removeEventListener(type, fn, cap = false) { doc.documentElement.removeEventListener(type, fn, cap); },
    dispatchEvent(ev) { return doc.documentElement.dispatchEvent(ev); },
  };
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  const winListeners = [];
  const win = {
    document: doc,
    navigator: { language: 'zh-CN' },
    addEventListener(type, fn, cap = false) { winListeners.push({ type, fn, cap: Boolean(cap) }); },
    removeEventListener(type, fn, cap = false) {
      for (let i = winListeners.length - 1; i >= 0; i--) {
        if (winListeners[i].type === type && winListeners[i].fn === fn && winListeners[i].cap === Boolean(cap)) winListeners.splice(i, 1);
      }
    },
    dispatchEvent(ev) {
      const cap = winListeners.filter((e) => e.type === ev.type && e.cap);
      const bub = winListeners.filter((e) => e.type === ev.type && !e.cap);
      for (const e of [...cap, ...bub]) if (winListeners.includes(e)) e.fn(ev);
      return true;
    },
    requestAnimationFrame(fn) { const id = rafId++; rafQueue.push({ id, fn }); return id; },
    cancelAnimationFrame(id) {
      const idx = rafQueue.findIndex((r) => r.id === id);
      if (idx >= 0) rafQueue.splice(idx, 1);
    },
    setInterval: () => 0,
    clearInterval: () => {},
  };

  return {
    win, doc,
    setHitTarget: (n) => { hitTarget = n; },
    flushRaf: () => { const q = rafQueue.splice(0); for (const r of q) r.fn(); },
    getWinListenerCount: () => winListeners.length,
  };
}

test('S1 static hygiene: <= 550 lines / 40KB, 0 BOM/CRLF, 0 DOM sinks, pure ASCII CSS, 11 locales (0 CJK in 8 non-CJK)', () => {
  const filePath = path.join(ROOT, 'vendor', 'project-partitions', 'partitions-dnd.js');
  const buf = fs.readFileSync(filePath);
  const src = buf.toString('utf8');

  assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, 'must be UTF-8 without BOM');
  assert.equal(/\r\n/.test(src), false, 'must use LF line endings');
  assert.ok(src.split('\n').length <= 550, `lines ${src.split('\n').length} must be <= 550`);
  assert.ok(buf.length <= 40960, `bytes ${buf.length} must be <= 40960`);

  const bannedSink = new RegExp(['inner' + 'HTML', 'outer' + 'HTML', 'insertAdjacent' + 'HTML', 'DOM' + 'Parser', 'foreign' + 'Object'].join('|'));
  assert.equal(bannedSink.test(src), false, 'must not contain banned HTML sinks');
  assert.equal(/__reactFiber\$/.test(src), false, 'must not walk __reactFiber$');

  const css = dndMod.DND_CSS;
  assert.equal(/[^\x09\x0A\x0D\x20-\x7E]/.test(css), false, 'DND_CSS must be 100% pure ASCII');
  assert.equal(/:has\(|backdrop-filter/i.test(css), false, 'DND_CSS must avoid :has( and backdrop-filter');
  assert.equal(/#B6CEFF|#DCE6FF|rgba\(\s*164\s*,\s*196\s*,\s*255/i.test(css), false, 'DND_CSS must avoid hardcoded cold blue');
  assert.ok(css.includes('--ag-prism-accent') && css.includes('--ag-prism-bg-popover'), 'DND_CSS must use --ag-prism-* tokens');

  assert.deepEqual([...dndMod.SUPPORTED_LOCALES], CANONICAL_11_LOCALES);
  assert.equal('yue' in dndMod.I18N, false, 'must not define standalone yue locale');
  const enKeys = Object.keys(dndMod.I18N.en);
  for (const loc of CANONICAL_11_LOCALES) {
    assert.ok(dndMod.I18N[loc], `missing locale ${loc}`);
    for (const k of enKeys) {
      const val = dndMod.I18N[loc][k];
      assert.equal(typeof val, 'string', `missing ${loc}.${k}`);
      assert.ok(val.trim().length > 0, `empty ${loc}.${k}`);
      if (NON_CJK_8_LOCALES.includes(loc)) {
        assert.equal(CJK_RE.test(val), false, `non-CJK locale ${loc}.${k} leaked CJK`);
      }
    }
  }
});

test('S1 hierarchy anchor: mounts strictly BELOW Pinned and INSIDE Projects header, never above Pinned', () => {
  const { doc } = createMiniDom();
  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const pinnedHdr = doc.createElement('div');
  pinnedHdr.setAttribute('data-testid', 'pinned-section-header');
  const pinnedRow = doc.createElement('div');
  pinnedRow.setAttribute('data-pinned', 'true');
  const projectsHdr = doc.createElement('div');
  projectsHdr.setAttribute('data-sidebar-section-drop-id', 'main-section-header');
  const firstProj = doc.createElement('div');
  firstProj.setAttribute('data-sidebar-section-drop-id', 'proj-1');
  listEl.appendChild(pinnedHdr);
  listEl.appendChild(pinnedRow);
  listEl.appendChild(projectsHdr);
  listEl.appendChild(firstProj);
  doc.body.appendChild(listEl);

  const rootEl = doc.createElement('div');
  rootEl.className = 'ag-prism-partitions-root';
  const kind = dndMod.mountPartitionsRoot(listEl, rootEl);
  assert.equal(kind, 'after-projects-header');
  assert.deepEqual(listEl.children, [pinnedHdr, pinnedRow, projectsHdr, rootEl, firstProj]);

  // Also test sidebar with Pinned but no explicit main-section-header
  const list2 = doc.createElement('div');
  const p2Hdr = doc.createElement('div');
  p2Hdr.setAttribute('data-testid', 'pinned-section-header');
  const p2Row = doc.createElement('div');
  p2Row.setAttribute('data-testid', 'pinned-conversation-row');
  const normalRow = doc.createElement('div');
  list2.appendChild(p2Hdr);
  list2.appendChild(p2Row);
  list2.appendChild(normalRow);
  const root2 = doc.createElement('div');
  root2.className = 'ag-prism-partitions-root';
  const kind2 = dndMod.mountPartitionsRoot(list2, root2);
  assert.equal(kind2, 'below-pinned');
  assert.deepEqual(list2.children, [p2Hdr, p2Row, root2, normalRow]);

  // Also test real Antigravity 2.39.0 virtualized canvas (.w-full.relative with translateY rows)
  const list3 = doc.createElement('div');
  list3.setAttribute('data-testid', 'conversation-list-sidebar');
  const canvas = doc.createElement('div');
  canvas.className = 'w-full relative';
  canvas.style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
  const vPinned = doc.createElement('div');
  vPinned.setAttribute('style', 'position: sticky; top: 0px; width: 100%; z-index: 10;');
  vPinned.setAttribute('data-sidebar-section-drop-id', 'pinned');
  vPinned._rect = { left: 0, top: 0, width: 248, height: 23, right: 248, bottom: 23 };
  const vGap = doc.createElement('div');
  vGap.setAttribute('style', 'position: absolute; top: 0px; transform: translateY(23px);');
  vGap._rect = { left: 0, top: 23, width: 248, height: 14, right: 248, bottom: 37 };
  const vProjHdr = doc.createElement('div');
  vProjHdr.setAttribute('style', 'position: absolute; top: 0px; transform: translateY(37px); z-index: 20;');
  vProjHdr.setAttribute('data-sidebar-section-drop-id', 'main-section-header');
  vProjHdr._rect = { left: 0, top: 37, width: 248, height: 23, right: 248, bottom: 60 };
  const vProj1 = doc.createElement('div');
  vProj1.setAttribute('style', 'position: absolute; top: 0px; transform: translateY(60px);');
  vProj1.setAttribute('data-sidebar-section-drop-id', 'proj-native-1');
  const vConv1 = doc.createElement('div');
  vConv1.setAttribute('style', 'position: absolute; top: 0px; transform: translateY(93px);');
  canvas.appendChild(vPinned); canvas.appendChild(vGap); canvas.appendChild(vProjHdr); canvas.appendChild(vProj1); canvas.appendChild(vConv1);
  list3.appendChild(canvas);

  const root3 = doc.createElement('div');
  root3.className = 'ag-prism-partitions-root';
  root3.style = { setProperty(k, v) { this[k] = v; } };
  root3._rect = { left: 0, top: 60, width: 248, height: 96, right: 248, bottom: 156 };
  const kind3 = dndMod.mountPartitionsRoot(list3, root3);
  assert.equal(kind3, 'virtual-after-projects');
  assert.equal(root3.parentNode, canvas);
  assert.equal(root3.style.top, '60px');
  assert.equal(canvas.getAttribute('data-ag-pp-virtual-host'), '1');
  assert.equal(canvas.style['--ag-pp-shift-y'], '100px');
  assert.equal(vPinned.getAttribute('data-ag-pp-shift-item'), null, 'Pinned header must NEVER be shifted');
  assert.equal(vGap.getAttribute('data-ag-pp-shift-item'), null, 'Pinned rows above Projects must NOT be shifted');
  assert.equal(vProjHdr.getAttribute('data-ag-pp-shift-item'), null, 'Projects header must stay above Partitions');
  assert.equal(vProj1.getAttribute('data-ag-pp-shift-item'), '1', 'Ungrouped project rows below Projects must shift down');
  assert.equal(vConv1.getAttribute('data-ag-pp-shift-item'), '1', 'Conversation rows below Projects must shift down');
});

test('S1 direct pointer DnD: >5px threshold, project assign/remove, partition & project reorder, Escape cancel, edge auto-scroll', () => {
  const { win, doc, setHitTarget, flushRaf, getWinListenerCount } = createMiniDom();
  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  listEl._rect = { left: 0, top: 0, width: 260, height: 400, right: 260, bottom: 400 };
  doc.body.appendChild(listEl);

  const rootEl = doc.createElement('div');
  rootEl.className = 'ag-prism-partitions-root';
  listEl.appendChild(rootEl);

  const makeSec = (id, name, projs, top) => {
    const sec = doc.createElement('div');
    sec.className = 'ag-prism-part-section';
    sec.setAttribute('data-part-id', id);
    sec._rect = { left: 8, top, width: 240, height: 80, right: 248, bottom: top + 80 };
    const head = doc.createElement('div');
    head.className = 'ag-prism-part-sec-head';
    const title = doc.createElement('span');
    title.className = 'ag-prism-part-sec-title';
    title.textContent = name;
    const acts = doc.createElement('div');
    acts.className = 'ag-prism-part-sec-actions';
    head.appendChild(title);
    head.appendChild(acts);
    sec.appendChild(head);
    for (let i = 0; i < projs.length; i++) {
      const pr = doc.createElement('div');
      pr.className = 'ag-prism-part-proj-row';
      pr.setAttribute('data-project-id', projs[i]);
      pr.textContent = projs[i];
      pr._rect = { left: 16, top: top + 28 + i * 24, width: 224, height: 24, right: 240, bottom: top + 52 + i * 24 };
      sec.appendChild(pr);
    }
    return { sec, head };
  };

  const sA = makeSec('part-a', 'Work', ['p1', 'p2'], 40);
  const sB = makeSec('part-b', 'Side', [], 140);
  rootEl.appendChild(sA.sec);
  rootEl.appendChild(sB.sec);

  const nativeRow = doc.createElement('div');
  nativeRow.setAttribute('data-sidebar-section-drop-id', 'p-native');
  const nativeHdr = doc.createElement('div');
  nativeHdr.setAttribute('data-testid', 'project-header');
  nativeHdr.setAttribute('data-project-label', 'NativeApp');
  nativeRow.appendChild(nativeHdr);
  listEl.appendChild(nativeRow);

  const log = [];
  const ctl = dndMod.createPartitionsDndController({
    win, doc, getLang: () => 'zh-CN',
    getState: () => ({ partitions: [{ id: 'part-a', name: 'Work' }, { id: 'part-b', name: 'Side' }], expandedProjects: {} }),
    onAssign: (pid, partId) => log.push(['assign', pid, partId]),
    onReorderPart: (a, b, before) => log.push(['part', a, b, before]),
    onReorderProj: (p, partId, dst, before) => log.push(['proj', p, partId, dst, before]),
    onTogglePartAll: (partId) => log.push(['toggleAll', partId]),
    onToast: (msg) => log.push(['toast', msg]),
  });

  // 1) Click within <= 5px must NOT start drag
  doc.dispatchEvent({ type: 'pointerdown', button: 0, target: nativeHdr, clientX: 50, clientY: 260 });
  win.dispatchEvent({ type: 'pointermove', target: nativeHdr, clientX: 53, clientY: 262 });
  assert.equal(doc.querySelector('.ag-pp-drag-ghost'), null);
  win.dispatchEvent({ type: 'pointerup' });
  assert.equal(log.length, 0);

  // 2) Drag native project > 5px into part-b -> ghost has prism reflect bottom + drop target highlight -> assigns
  doc.dispatchEvent({ type: 'pointerdown', button: 0, target: nativeHdr, clientX: 50, clientY: 260 });
  setHitTarget(sB.sec);
  win.dispatchEvent({ type: 'pointermove', target: sB.sec, clientX: 50, clientY: 170 });
  flushRaf();
  const ghost = doc.querySelector('.ag-pp-drag-ghost');
  assert.ok(ghost, 'ghost pill must appear after >5px drag');
  assert.equal(ghost.getAttribute('data-ag-cs-prism-box'), '1');
  assert.equal(ghost.getAttribute('data-ag-cs-prism-reflect'), 'bottom');
  assert.equal(sB.sec.classList.contains('ag-pp-drop-target'), true);
  win.dispatchEvent({ type: 'pointerup' });
  assert.deepEqual(log.pop(), ['assign', 'p-native', 'part-b']);
  assert.equal(doc.querySelector('.ag-pp-drag-ghost'), null);

  // 3) Drag partitioned project p1 out to unpartitioned sidebar -> assigns null
  const p1Row = sA.sec.querySelector('[data-project-id="p1"]');
  doc.dispatchEvent({ type: 'pointerdown', button: 0, target: p1Row, clientX: 40, clientY: 75 });
  setHitTarget(nativeRow);
  win.dispatchEvent({ type: 'pointermove', target: nativeRow, clientX: 40, clientY: 385 });
  // Near bottom edge (385 > 400 - 40): 1st rAF flushes pointermove & schedules scroll rAF, 2nd rAF advances scrollTop
  flushRaf();
  flushRaf();
  assert.ok(listEl.scrollTop > 0, 'edge auto-scroll should advance scrollTop near bottom edge');
  win.dispatchEvent({ type: 'pointerup' });
  assert.deepEqual(log.pop(), ['assign', 'p1', null]);

  // 4) Drag partition A header onto lower half of partition B -> 2px drop line -> reorder partition
  doc.dispatchEvent({ type: 'pointerdown', button: 0, target: sA.head, clientX: 40, clientY: 50 });
  setHitTarget(sB.sec);
  win.dispatchEvent({ type: 'pointermove', target: sB.sec, clientX: 40, clientY: 205 });
  flushRaf();
  assert.ok(doc.querySelector('.ag-pp-drop-line'), '2px drop line must render');
  win.dispatchEvent({ type: 'pointerup' });
  assert.deepEqual(log.pop(), ['part', 'part-a', 'part-b', false]);

  // 5) Drag project p2 onto upper half of p1 -> reorder project (without intermediate flushRaf)
  const p2Row = sA.sec.querySelector('[data-project-id="p2"]');
  doc.dispatchEvent({ type: 'pointerdown', button: 0, target: p2Row, clientX: 40, clientY: 100 });
  setHitTarget(p1Row);
  win.dispatchEvent({ type: 'pointermove', target: p1Row, clientX: 40, clientY: 72 });
  win.dispatchEvent({ type: 'pointerup' });
  assert.deepEqual(log.pop(), ['proj', 'p2', 'part-a', 'p1', true]);

  // 6) Escape cancels active drag cleanly
  doc.dispatchEvent({ type: 'pointerdown', button: 0, target: sA.head, clientX: 40, clientY: 50 });
  setHitTarget(sB.sec);
  win.dispatchEvent({ type: 'pointermove', target: sB.sec, clientX: 40, clientY: 155 });
  flushRaf();
  assert.ok(doc.querySelector('.ag-pp-drag-ghost'));
  doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
  assert.equal(doc.querySelector('.ag-pp-drag-ghost'), null);
  assert.equal(doc.querySelector('.ag-pp-drop-line'), null);
  win.dispatchEvent({ type: 'pointerup' });
  assert.equal(log.length, 0);

  // 7) syncAfterRender mounts SVG icons without triggering read-only SVGElement.className setter
  ctl.syncAfterRender(listEl, rootEl);
  assert.ok(sA.sec.querySelector('.ag-pp-sec-expall svg'), 'expand-all button should render SVG cleanly');
  assert.ok(sA.sec.querySelector('.ag-pp-sec-addproj svg'), 'add-project-in-partition button should render SVG cleanly');
  sA.sec.querySelector('.ag-pp-sec-expall').click();
  assert.deepEqual(log.pop(), ['toggleAll', 'part-a']);

  ctl.destroy();
  assert.equal(getWinListenerCount(), 0, 'destroy must remove all window listeners');
  assert.equal(doc.getElementById(dndMod.STYLE_ID), null, 'destroy must remove style tag');
});

test('S1 controller integration: #322 new-project auto-assign in partition + 1-click expand/collapse all + project reorder', () => {
  const { win, doc } = createMiniDom();
  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const pinnedHdr = doc.createElement('div');
  pinnedHdr.setAttribute('data-testid', 'pinned-section-header');
  const projHdr = doc.createElement('div');
  projHdr.setAttribute('data-sidebar-section-drop-id', 'main-section-header');
  const addNativeBtn = doc.createElement('button');
  addNativeBtn.setAttribute('data-testid', 'sidebar-add-project-button');
  let nativeAddClicks = 0;
  addNativeBtn.addEventListener('click', () => { nativeAddClicks += 1; });
  projHdr.appendChild(addNativeBtn);
  listEl.appendChild(pinnedHdr);
  listEl.appendChild(projHdr);
  doc.body.appendChild(listEl);

  const projects = [
    { id: 'proj-a', name: 'Alpha', path: '/a', projectResources: { resources: [] } },
    { id: 'proj-b', name: 'Beta', path: '/b', projectResources: { resources: [] } },
  ];
  const hostStore = {
    getState: () => ({
      conversations: { summaries: {} },
    }),
    subscribe: () => () => {},
  };
  const hostServices = {
    core: {
      projectManagementService: {
        projectsStateProvider: { getState: () => [...projects] },
      },
    },
  };

  const ctl = partitionsFactory.createProjectPartitionsController({
    win, doc, hostStore, hostServices, dnd: dndMod, getLang: () => 'zh-CN',
    initialState: {
      version: 1,
      partitions: [{ id: 'part-1', name: 'Core', collapsed: false }],
      projectToPartition: { 'proj-a': 'part-1', 'proj-b': 'part-1' },
      expandedProjects: {},
    },
    hasPersistedState: true,
  });

  // Hierarchy check via real controller
  const rootEl = doc.querySelector('.ag-prism-partitions-root');
  assert.ok(rootEl, 'partitions root mounted');
  assert.equal(rootEl.getAttribute('data-ag-part-anchor'), 'after-projects-header');
  assert.ok(listEl.children.indexOf(rootEl) > listEl.children.indexOf(pinnedHdr));

  // 1-click expand all -> expands both proj-a & proj-b; second click collapses both
  const expAllBtn = doc.querySelector('.ag-pp-sec-expall');
  assert.ok(expAllBtn);
  expAllBtn.click();
  assert.equal(ctl.getState().expandedProjects['proj-a'], true);
  assert.equal(ctl.getState().expandedProjects['proj-b'], true);
  doc.querySelector('.ag-pp-sec-expall').click();
  assert.equal(Boolean(ctl.getState().expandedProjects['proj-a']), false);
  assert.equal(Boolean(ctl.getState().expandedProjects['proj-b']), false);

  // Project reorder within partition
  ctl.reorderProject('proj-b', 'part-1', 'proj-a', true);
  const rows = doc.querySelectorAll('.ag-prism-part-project').map((r) => r.getAttribute('data-project-id'));
  assert.deepEqual(rows, ['proj-b', 'proj-a']);

  // #322: click + in partition -> triggers native add button & arms part-1 -> newly added project auto-assigns to part-1
  const addInPartBtn = doc.querySelector('.ag-pp-sec-addproj');
  assert.ok(addInPartBtn);
  addInPartBtn.click();
  assert.equal(nativeAddClicks, 1);
  projects.push({ id: 'proj-new', name: 'Gamma', path: '/g' });
  ctl.renderPartitions();
  assert.equal(ctl.getState().projectToPartition['proj-new'], 'part-1');

  ctl.destroy();
  assert.equal(doc.querySelector('.ag-pp-sec-expall'), null);
  assert.equal(doc.getElementById(dndMod.STYLE_ID), null);
});

test('S1 native Projects collapse: data-collapsed="true" or aria-expanded="false" hides .ag-prism-partitions-root & zeroes --ag-pp-shift-y', () => {
  const { doc, win } = createMiniDom();
  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const canvas = doc.createElement('div');
  canvas.style.setProperty = function (k, v) { this[k] = String(v); };
  canvas.style.removeProperty = function (k) { delete this[k]; };

  const projHdrWrap = doc.createElement('div');
  projHdrWrap.setAttribute('data-sidebar-section-drop-id', 'main-section-header');
  projHdrWrap.setAttribute('style', 'transform: translateY(37px)');
  projHdrWrap.offsetHeight = 23;
  const projHdr = doc.createElement('div');
  projHdr.setAttribute('data-testid', 'section-header');
  projHdr.setAttribute('data-section-id', 'main-section-header');
  projHdr.setAttribute('data-collapsed', 'false');
  const toggleBtn = doc.createElement('button');
  toggleBtn.setAttribute('aria-expanded', 'true');
  projHdr.appendChild(toggleBtn);
  projHdrWrap.appendChild(projHdr);

  const rowAfter = doc.createElement('div');
  rowAfter.setAttribute('style', 'transform: translateY(80px)');
  canvas.appendChild(projHdrWrap);
  canvas.appendChild(rowAfter);
  listEl.appendChild(canvas);
  doc.body.appendChild(listEl);

  const rootEl = doc.createElement('div');
  rootEl.className = 'ag-prism-partitions-root';
  rootEl.offsetHeight = 96;

  let syncCalls = 0;
  const dnd = dndMod.attach(win, doc, () => 'zh-CN', () => ({ partitions: [{ id: 'p1', name: 'Work' }], expandedProjects: {} }), () => [], (x) => x, () => {}, () => {}, () => {}, () => { syncCalls++; });
  dnd.m(listEl, rootEl);
  assert.equal(rootEl.hidden, false);
  assert.equal(canvas.style['--ag-pp-shift-y'], '100px');

  // Collapse via data-collapsed="true" + aria-expanded="false"
  projHdr.setAttribute('data-collapsed', 'true');
  toggleBtn.setAttribute('aria-expanded', 'false');
  dnd.m(listEl, rootEl);
  assert.equal(rootEl.hidden, true);
  assert.equal(rootEl.style.display, 'none');
  assert.equal(rootEl.getAttribute('data-ag-projects-collapsed'), '1');
  assert.equal(canvas.style['--ag-pp-shift-y'], '0px');

  // Re-expand restores visibility & shift
  projHdr.setAttribute('data-collapsed', 'false');
  toggleBtn.setAttribute('aria-expanded', 'true');
  dnd.m(listEl, rootEl);
  assert.equal(rootEl.hidden, false);
  assert.equal(rootEl.style.display, '');
  assert.equal(canvas.style['--ag-pp-shift-y'], '100px');
  assert.equal(syncCalls >= 0, true);
  dnd.e();
});

test('Wave 4-B: vRootRo caches measured height for 0-offsetHeight syncVirtualCanvasShift, and uncached fallback reads BEFORE writing rootEl.style.top', () => {
  const { doc, win } = createMiniDom();
  const roInstances = [];
  win.ResizeObserver = class SpyRO {
    constructor(cb) { this.cb = cb; this.targets = []; roInstances.push(this); }
    observe(t) { this.targets.push(t); }
    disconnect() { this.disconnected = true; }
  };

  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const canvas = doc.createElement('div');
  canvas.style.setProperty = function (k, v) { this[k] = String(v); };
  canvas.style.removeProperty = function (k) { delete this[k]; };

  const projHdrWrap = doc.createElement('div');
  projHdrWrap.setAttribute('data-sidebar-section-drop-id', 'main-section-header');
  projHdrWrap.setAttribute('style', 'transform: translateY(37px)');
  projHdrWrap.offsetHeight = 23;
  canvas.appendChild(projHdrWrap);
  listEl.appendChild(canvas);
  doc.body.appendChild(listEl);

  const rootEl = doc.createElement('div');
  rootEl.className = 'ag-prism-partitions-root';
  const ops = [];
  let topVal = '';
  let offsetReads = 0;
  Object.defineProperty(rootEl, 'offsetHeight', {
    get() { offsetReads++; ops.push('read:offsetHeight'); return 96; },
    configurable: true,
  });
  Object.defineProperty(rootEl.style, 'top', {
    get() { return topVal; },
    set(v) { topVal = v; ops.push('write:style.top'); },
    configurable: true,
  });

  const dnd = dndMod.attach(win, doc, () => 'en', () => ({ partitions: [{ id: 'p1', name: 'Work' }], expandedProjects: {} }), () => [], (x) => x, () => {}, () => {}, () => {}, () => {});
  try {
    dnd.m(listEl, rootEl);
    const firstRead = ops.indexOf('read:offsetHeight');
    const firstTopWrite = ops.indexOf('write:style.top');
    assert.ok(firstRead >= 0 && firstTopWrite > firstRead, `Uncached fallback must read offsetHeight BEFORE setting rootEl.style.top: ${JSON.stringify(ops)}`);
    assert.equal(roInstances.length, 1);

    // Fire ResizeObserver with borderBoxSize -> caches height 124 and subsequent syncs perform 0 offsetHeight reads
    const readsBeforeRo = offsetReads;
    roInstances[0].cb([{ borderBoxSize: [{ blockSize: 124 }], contentRect: { height: 120 } }]);
    assert.equal(canvas.style['--ag-pp-shift-y'], '128px');
    assert.equal(offsetReads, readsBeforeRo, 'ResizeObserver callback must reuse cached borderBoxSize with 0 offsetHeight reads');

    // Subsequent syncVirtualCanvasShift calls also perform 0 offsetHeight reads
    dnd.m(listEl, rootEl);
    assert.equal(offsetReads, readsBeforeRo, 'Subsequent syncVirtualCanvasShift must reuse cached height with 0 offsetHeight reads');
    assert.equal(canvas.style['--ag-pp-shift-y'], '128px');
  } finally {
    dnd.e();
  }
});

test('Antigravity 2.40.0 sticky main-section-header (no translateY): mounts before-canvas as peer section without virtual shift or collapse-hiding', () => {
  const { doc, win } = createMiniDom();
  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const canvas = doc.createElement('div');
  canvas.className = 'w-full relative';
  canvas.style.setProperty = function (k, v) { this[k] = String(v); };
  canvas.style.removeProperty = function (k) { delete this[k]; };

  const stickyHdrWrap = doc.createElement('div');
  stickyHdrWrap.setAttribute('data-sidebar-section-drop-id', 'main-section-header');
  stickyHdrWrap.setAttribute('style', 'position: sticky; top: 0px; z-index: 10; width: 100%;');
  const stickyHdr = doc.createElement('div');
  stickyHdr.setAttribute('data-testid', 'section-header');
  stickyHdr.setAttribute('data-section-id', 'main-section-header');
  stickyHdr.setAttribute('data-title', 'Projects');
  stickyHdr.setAttribute('data-collapsed', 'true');
  const h2 = doc.createElement('h2');
  const toggleBtn = doc.createElement('button');
  toggleBtn.setAttribute('aria-expanded', 'false');
  const titleSpan = doc.createElement('span');
  titleSpan.className = 'truncate';
  titleSpan.textContent = 'Projects';
  toggleBtn.appendChild(titleSpan);
  h2.appendChild(toggleBtn);
  stickyHdr.appendChild(h2);
  stickyHdrWrap.appendChild(stickyHdr);

  const projRow = doc.createElement('div');
  projRow.setAttribute('data-sidebar-section-drop-id', 'proj-1');
  projRow.setAttribute('style', 'position: absolute; top: 0px; transform: translateY(26px);');
  canvas.appendChild(stickyHdrWrap);
  canvas.appendChild(projRow);
  listEl.appendChild(canvas);
  doc.body.appendChild(listEl);

  const ctl = partitionsFactory.createProjectPartitionsController({
    win, doc, dnd: dndMod, getLang: () => 'zh-CN',
    hostStore: { getState: () => ({ conversations: { summaries: {} } }), subscribe: () => () => {} },
    hostServices: {
      core: {
        projectManagementService: {
          projectsStateProvider: {
            getState: () => [
              { id: 'proj-a', name: 'Alpha', path: '/a', projectResources: { resources: [] } },
              { id: 'proj-b', name: 'Beta', path: '/b', projectResources: { resources: [] } },
              { id: 'proj-c', name: 'Gamma', path: '/c', projectResources: { resources: [] } },
            ],
          },
        },
      },
    },
    initialState: {
      version: 1,
      partitions: [{ id: 'part-1', name: 'Auto', collapsed: false }],
      projectToPartition: { 'proj-a': 'part-1' },
      expandedProjects: {},
    },
    hasPersistedState: true,
  });

  const rootEl = doc.querySelector('.ag-prism-partitions-root');
  assert.ok(rootEl, 'partitions root must mount');
  assert.equal(rootEl.getAttribute('data-ag-part-anchor'), 'before-canvas');
  assert.equal(rootEl.parentNode, listEl, 'must mount in normal flow before virtualized canvas');
  assert.equal(rootEl.nextSibling, canvas);
  assert.equal(rootEl.hidden, false, 'collapsing native Projects must NOT hide peer custom partitions');
  assert.equal(canvas.getAttribute('data-ag-pp-virtual-host'), null, 'must NOT apply virtual canvas margin-top shift');
  assert.equal(projRow.getAttribute('data-ag-pp-shift-item'), null, 'must NOT shift virtual rows');

  // Peer header parity on native Projects header
  assert.equal(stickyHdr.getAttribute('data-ag-pp-peer-header'), '1');
  assert.ok(toggleBtn.querySelector('.ag-pp-nat-icon'), 'native Projects header must receive peer icon');
  assert.equal(toggleBtn.querySelector('.ag-pp-nat-count')?.textContent, '2', 'ungrouped count must equal total(3) - assigned(1)');
  assert.ok(rootEl.querySelector('.ag-prism-part-sec-icon'), 'custom partition header must render icon');
  assert.equal(rootEl.querySelector('.ag-prism-part-sec-count')?.textContent, '1', 'custom partition count must render 1');

  // Cleanup on destroy removes peer header markers & injected badges
  ctl.destroy();
  assert.equal(stickyHdr.getAttribute('data-ag-pp-peer-header'), null);
  assert.equal(toggleBtn.querySelector('.ag-pp-nat-icon'), null);
  assert.equal(toggleBtn.querySelector('.ag-pp-nat-count'), null);
});

test('P4: onPointerMove coalesces multiple events into 1 rAF with reads strictly before writes and sync fallback without rAF', () => {
  const { win, doc, setHitTarget, flushRaf } = createMiniDom();
  const trace = [];
  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const origListRect = listEl.getBoundingClientRect.bind(listEl);
  listEl.getBoundingClientRect = () => { trace.push('read:list'); return { left: 0, top: 0, width: 260, height: 400, right: 260, bottom: 400 }; };
  const rootEl = doc.createElement('div');
  rootEl.className = 'ag-prism-partitions-root';
  listEl.appendChild(rootEl);

  const mkSec = (id, top) => {
    const sec = doc.createElement('div');
    sec.className = 'ag-prism-part-section';
    sec.setAttribute('data-part-id', id);
    sec.getBoundingClientRect = () => { trace.push('read:sec'); return { left: 0, top, width: 250, height: 100, right: 250, bottom: top + 100 }; };
    const head = doc.createElement('div');
    head.className = 'ag-prism-part-sec-head';
    sec.appendChild(head);
    rootEl.appendChild(sec);
    return { sec, head };
  };
  const sA = mkSec('part-a', 20);
  const sB = mkSec('part-b', 130);
  doc.body.appendChild(listEl);

  const origCreate = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const el = origCreate(tag);
    const sty = {};
    el.style = new Proxy(sty, {
      set(t, k, v) { trace.push('write:style:' + String(k)); t[k] = v; return true; },
    });
    return el;
  };
  const origBodyAppend = doc.body.appendChild.bind(doc.body);
  doc.body.appendChild = (ch) => { trace.push('write:append:' + (ch.className || 'el')); return origBodyAppend(ch); };

  const reordered = [];
  const ctl = dndMod.createPartitionsDndController({
    win, doc, getLang: () => 'en',
    getState: () => ({ partitions: [{ id: 'part-a', name: 'A' }, { id: 'part-b', name: 'B' }] }),
    onReorderPart: (a, b, bef) => reordered.push([a, b, bef]),
  });

  // 3 rapid pointermove calls before 1 rAF -> coalesced into 1 flush, and ALL reads precede ALL writes
  setHitTarget(sB.sec);
  doc.dispatchEvent({ type: 'pointerdown', button: 0, target: sA.head, clientX: 40, clientY: 30 });
  win.dispatchEvent({ type: 'pointermove', target: sB.sec, clientX: 40, clientY: 140 });
  win.dispatchEvent({ type: 'pointermove', target: sB.sec, clientX: 42, clientY: 150 });
  win.dispatchEvent({ type: 'pointermove', target: sB.sec, clientX: 45, clientY: 210 });
  assert.equal(trace.length, 0, 'Before rAF fires, pointermove must perform 0 DOM geometry reads or style writes');

  flushRaf();
  const firstWriteIdx = trace.findIndex((e) => e.startsWith('write:'));
  const lastReadIdx = trace.map((e, i) => (e.startsWith('read:') ? i : -1)).reduce((a, b) => Math.max(a, b), -1);
  assert.ok(firstWriteIdx > 0 && lastReadIdx >= 0, `Expected both reads and writes in flush trace: ${JSON.stringify(trace)}`);
  assert.ok(lastReadIdx < firstWriteIdx, `Every read must precede every write (lastRead=${lastReadIdx}, firstWrite=${firstWriteIdx})`);
  assert.equal(trace.filter((e) => e === 'read:sec').length, 1, '3 coalesced pointermoves must read hit target geometry only once');
  win.dispatchEvent({ type: 'pointerup' });
  assert.deepEqual(reordered, [['part-a', 'part-b', false]]);

  // Sync fallback when win.requestAnimationFrame is absent
  const savedRaf = win.requestAnimationFrame;
  win.requestAnimationFrame = undefined;
  try {
    trace.length = 0;
    doc.dispatchEvent({ type: 'pointerdown', button: 0, target: sA.head, clientX: 40, clientY: 30 });
    win.dispatchEvent({ type: 'pointermove', target: sB.sec, clientX: 40, clientY: 140 });
    assert.ok(trace.some((e) => e.startsWith('write:')), 'Without rAF, pointermove must fall back synchronously');
    win.dispatchEvent({ type: 'pointerup' });
    assert.deepEqual(reordered[1], ['part-a', 'part-b', true]);
  } finally {
    win.requestAnimationFrame = savedRaf;
    ctl.destroy();
  }
});

test('F-03 scroll perf: vCanvasMo coalesces bursts into 1 rAF and performs 0 offsetHeight reads on non-header rows', () => {
  const { doc, win, flushRaf } = createMiniDom();
  const moInstances = [];
  win.MutationObserver = class SpyMO {
    constructor(cb) { this.cb = cb; this.targets = []; moInstances.push(this); }
    observe(t, o) { this.targets.push({ t, o }); }
    disconnect() { this.disconnected = true; }
  };

  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const canvas = doc.createElement('div');
  let shiftWrites = 0;
  canvas.style.setProperty = function (k, v) {
    if (k === '--ag-pp-shift-y') shiftWrites += 1;
    this[k] = String(v);
  };
  canvas.style.removeProperty = function (k) { delete this[k]; };

  const projHdrWrap = doc.createElement('div');
  projHdrWrap.setAttribute('data-sidebar-section-drop-id', 'main-section-header');
  projHdrWrap.setAttribute('style', 'transform: translateY(37px)');
  projHdrWrap.offsetHeight = 23;
  canvas.appendChild(projHdrWrap);

  let rowOffsetReads = 0;
  const rows = [];
  for (let i = 0; i < 6; i += 1) {
    const r = doc.createElement('div');
    r.setAttribute('style', `transform: translateY(${80 + i * 28}px)`);
    Object.defineProperty(r, 'offsetHeight', {
      get() { rowOffsetReads += 1; return 28; },
      configurable: true,
    });
    canvas.appendChild(r);
    rows.push(r);
  }
  listEl.appendChild(canvas);
  doc.body.appendChild(listEl);

  const rootEl = doc.createElement('div');
  rootEl.className = 'ag-prism-partitions-root';
  rootEl.offsetHeight = 96;

  const dnd = dndMod.attach(win, doc, () => 'en', () => ({ partitions: [{ id: 'p1', name: 'Work' }], expandedProjects: {} }), () => [], (x) => x, () => {}, () => {}, () => {}, () => {});
  try {
    dnd.m(listEl, rootEl);
    assert.equal(rowOffsetReads, 0, 'mountPartitionsRoot must not read offsetHeight on ordinary virtual rows');
    assert.equal(shiftWrites, 1);

    const canvasMo = moInstances.find((m) => m.targets.some((t) => t.t === canvas));
    assert.ok(canvasMo, 'vCanvasMo must observe virtual canvas');

    // Burst 3 scroll mutations before rAF: coalesced into 1 flush, 0 row offsetHeight reads, 0 redundant shift writes
    const newRow = doc.createElement('div');
    newRow.setAttribute('style', 'transform: translateY(300px)');
    Object.defineProperty(newRow, 'offsetHeight', {
      get() { rowOffsetReads += 1; return 28; },
      configurable: true,
    });
    canvas.appendChild(newRow);

    canvasMo.cb([{ type: 'childList', target: canvas }]);
    canvasMo.cb([{ type: 'attributes', target: canvas, attributeName: 'style' }]);
    canvasMo.cb([{ type: 'childList', target: canvas }]);
    assert.equal(newRow.getAttribute('data-ag-pp-shift-item'), null, 'vCanvasMo must defer shift sync until rAF');

    flushRaf();
    assert.equal(newRow.getAttribute('data-ag-pp-shift-item'), '1', 'rAF flush must shift newly mounted row below anchor');
    assert.equal(rowOffsetReads, 0, 'vCanvasMo flush must perform 0 offsetHeight reads on non-header rows');
    assert.equal(shiftWrites, 1, 'unchanged --ag-pp-shift-y must not perform redundant style.setProperty writes');
  } finally {
    dnd.e();
  }
});

test('R3 regression lock: hidden canvas never poisons anchorY and child translateY mutations resync shift', () => {
  const { doc, win, flushRaf } = createMiniDom();
  const moInstances = [];
  win.MutationObserver = class SpyMO {
    constructor(cb) { this.cb = cb; this.targets = []; moInstances.push(this); }
    observe(t, o) { this.targets.push({ t, o }); }
    disconnect() { this.disconnected = true; }
  };

  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const canvas = doc.createElement('div');
  canvas.style.setProperty = function (k, v) { this[k] = String(v); };
  canvas.style.removeProperty = function (k) { delete this[k]; };
  canvas.getBoundingClientRect = () => ({ width: 240, height: 400, top: 0, left: 0, right: 240, bottom: 400 });

  const projHdrWrap = doc.createElement('div');
  projHdrWrap.setAttribute('data-sidebar-section-drop-id', 'main-section-header');
  projHdrWrap.setAttribute('style', 'transform: translateY(48px)');
  projHdrWrap.offsetHeight = 40;
  canvas.appendChild(projHdrWrap);

  const row = doc.createElement('div');
  row.setAttribute('style', 'transform: translateY(90px)');
  canvas.appendChild(row);
  listEl.appendChild(canvas);
  doc.body.appendChild(listEl);

  const rootEl = doc.createElement('div');
  rootEl.className = 'ag-prism-partitions-root';
  rootEl.offsetHeight = 46;

  const dnd = dndMod.attach(win, doc, () => 'en', () => ({ partitions: [{ id: 'p1', name: 'Pages' }], expandedProjects: {} }), () => [], (x) => x, () => {}, () => {}, () => {}, () => {});
  try {
    dnd.m(listEl, rootEl);
    assert.equal(rootEl.style.top, '88px');
    assert.equal(canvas.style['--ag-pp-shift-y'], '50px');

    // Simulate collapsed sidebar (zero-size canvas) -> must NOT overwrite cached anchorY/top
    canvas.offsetHeight = 0;
    canvas.getBoundingClientRect = () => ({ width: 0, height: 0, top: 0, left: 0, right: 0, bottom: 0 });
    projHdrWrap.setAttribute('style', 'transform: translateY(0px)');
    projHdrWrap.offsetHeight = 0;
    const canvasMo = moInstances.find((m) => m.targets.some((t) => t.t === canvas));
    assert.ok(canvasMo);
    canvasMo.cb([{ type: 'attributes', target: projHdrWrap, attributeName: 'style' }]);
    flushRaf();
    assert.equal(rootEl.style.top, '88px', 'hidden canvas must not poison pp.style.top');

    // Restore visible canvas and move native projects header via child translateY -> must resync
    canvas.offsetHeight = 400;
    canvas.getBoundingClientRect = () => ({ width: 240, height: 400, top: 0, left: 0, right: 240, bottom: 400 });
    projHdrWrap.setAttribute('style', 'transform: translateY(72px)');
    projHdrWrap.offsetHeight = 40;
    canvasMo.cb([{ type: 'attributes', target: projHdrWrap, attributeName: 'style' }]);
    flushRaf();
    assert.equal(rootEl.style.top, '112px', 'direct child translateY update must resync anchorY');
  } finally {
    dnd.e();
  }
});

test('native pointer-drag-shield & collapsed drop-target alignment: pierces overlay, cancels native reorder, matches radius/inset ring/zero collapsed padding', () => {
  assert.match(dndMod.DND_CSS, /\.ag-pp-drop-line\{[^}]*z-index:1000[1-9]/);
  assert.match(dndMod.DND_CSS, /\.ag-pp-drag-ghost\{[^}]*z-index:1000[2-9]/);
  assert.match(dndMod.DND_CSS, /\.ag-pp-drop-target\{[^}]*box-shadow:inset 0 0 0 1px var\(--ag-prism-accent-border\)/);
  assert.match(dndMod.DND_CSS, /\.ag-pp-drop-target\{[^}]*border-radius:var\(--ag-cs-r-md,6px\)/);
  const uiMod = require(path.join(ROOT, 'vendor', 'project-partitions', 'partitions-ui.js'));
  assert.match(uiMod.PARTITIONS_CSS, /\.ag-prism-part-grid\[data-collapsed="1"\]>\.ag-prism-part-grid-inner\{padding:0;\}/);
  assert.match(uiMod.PARTITIONS_CSS, /\.ag-prism-part-section\.ag-pp-drop-target>\.ag-prism-part-sec-head:hover\{background-color:transparent;\}/);

  const { win, doc, setHitTarget, flushRaf } = createMiniDom();
  win.Event = class FakeEvent { constructor(type) { this.type = type; } };
  const listEl = doc.createElement('div');
  listEl.setAttribute('data-testid', 'conversation-list-sidebar');
  const rootEl = doc.createElement('div');
  rootEl.className = 'ag-prism-partitions-root';
  const sec = doc.createElement('div');
  sec.className = 'ag-prism-part-section';
  sec.setAttribute('data-part-id', 'part-x');
  rootEl.appendChild(sec);
  listEl.appendChild(rootEl);

  const nativeRow = doc.createElement('div');
  nativeRow.setAttribute('data-sidebar-section-drop-id', 'proj-native-9');
  const nativeHdr = doc.createElement('button');
  nativeHdr.setAttribute('data-testid', 'project-header');
  nativeHdr.setAttribute('data-project-label', 'MyApp');
  nativeRow.appendChild(nativeHdr);
  listEl.appendChild(nativeRow);
  doc.body.appendChild(listEl);

  const shield = doc.createElement('div');
  shield.setAttribute('data-testid', 'pointer-drag-shield');
  doc.body.appendChild(shield);
  setHitTarget(shield);
  doc.elementsFromPoint = () => [shield, sec, rootEl, listEl, doc.body];

  let nativeCancelled = 0;
  let nativePointerUp = 0;
  const events = [];
  const onNativeUp = () => {
    nativePointerUp += 1;
    events.push('native-up');
  };
  const onNativeCancel = () => {
    nativeCancelled += 1;
    events.push('native-cancel');
    shield.remove();
    win.removeEventListener('pointerup', onNativeUp, false);
  };
  win.addEventListener('pointerup', onNativeUp, false);
  win.addEventListener('pointercancel', onNativeCancel, false);

  const assigns = [];
  const ctl = dndMod.createPartitionsDndController({
    win, doc, getLang: () => 'zh-CN',
    getState: () => ({ partitions: [{ id: 'part-x', name: 'Work' }], expandedProjects: {} }),
    onAssign: (pid, partId) => assigns.push([pid, partId]),
  });
  try {
    doc.dispatchEvent({ type: 'pointerdown', button: 0, target: nativeHdr, clientX: 40, clientY: 200 });
    win.dispatchEvent({ type: 'pointermove', target: shield, clientX: 40, clientY: 60 });
    flushRaf();
    assert.equal(sec.classList.contains('ag-pp-drop-target'), true, 'must pierce pointer-drag-shield to highlight partition');
    win.dispatchEvent({ type: 'pointerup', target: shield, clientX: 40, clientY: 60 });
    assert.deepEqual(assigns, [['proj-native-9', 'part-x']], 'must assign native project into partition on first try');
    assert.equal(nativeCancelled, 1, 'must dispatch pointercancel to tear down native pointer-drag-shield');
    assert.equal(nativePointerUp, 0, 'native pointerup must be detached before bubble phase runs');
    assert.deepEqual(events, ['native-cancel'], 'only pointercancel should fire on native drag');
    assert.equal(shield.isConnected, false, 'pointer-drag-shield should be removed by native cancel handler');
  } finally {
    win.removeEventListener('pointerup', onNativeUp, false);
    win.removeEventListener('pointercancel', onNativeCancel, false);
    ctl.destroy();
  }
});
