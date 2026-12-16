import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function createCodexMockDom() {
  const docListeners = new Map();
  const winListeners = new Map();
  const storageMap = new Map();

  const makeEl = (tag) => {
    const attrs = new Map();
    const listeners = new Map();
    const children = [];
    const node = {
      nodeType: 1,
      tagName: String(tag).toUpperCase(),
      id: '',
      hidden: false,
      disabled: false,
      _text: '',
      get textContent() {
        return children.length ? children.map((c) => c.textContent).join('') : this._text;
      },
      set textContent(v) {
        children.length = 0;
        this._text = String(v);
      },
      className: '',
      style: { display: '' },
      children,
      parentNode: null,
      ownerDocument: null,
      get parentElement() { return this.parentNode; },
      get isConnected() {
        let cur = this;
        while (cur) {
          if (cur === body || cur === head || cur === documentElement) return true;
          cur = cur.parentNode;
        }
        return false;
      },
      get firstChild() { return children[0] || null; },
      classList: {
        contains: (c) => String(node.className || '').split(/\s+/).includes(c),
        add: (c) => {
          const s = new Set(String(node.className || '').split(/\s+/).filter(Boolean));
          s.add(c);
          node.className = [...s].join(' ');
        },
        remove: (c) => {
          node.className = String(node.className || '').split(/\s+/).filter((x) => x && x !== c).join(' ');
        },
      },
      setAttribute(k, v) {
        attrs.set(k, String(v));
        if (k === 'id') this.id = String(v);
        if (k === 'hidden') this.hidden = true;
      },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      hasAttribute(k) { return attrs.has(k); },
      removeAttribute(k) {
        attrs.delete(k);
        if (k === 'hidden') this.hidden = false;
      },
      appendChild(ch) {
        if (ch.parentNode && ch.parentNode !== this) ch.parentNode.removeChild?.(ch);
        children.push(ch);
        ch.parentNode = this;
        return ch;
      },
      insertBefore(ch, ref) {
        if (ch.parentNode && ch.parentNode !== this) ch.parentNode.removeChild?.(ch);
        const idx = ref ? children.indexOf(ref) : -1;
        if (idx >= 0) children.splice(idx, 0, ch);
        else children.push(ch);
        ch.parentNode = this;
        return ch;
      },
      removeChild(ch) {
        const i = children.indexOf(ch);
        if (i >= 0) { children.splice(i, 1); ch.parentNode = null; }
        return ch;
      },
      remove() { this.parentNode?.removeChild?.(this); },
      addEventListener(t, fn) { if (!listeners.has(t)) listeners.set(t, new Set()); listeners.get(t).add(fn); },
      removeEventListener(t, fn) { listeners.get(t)?.delete(fn); },
      dispatchEvent(ev) {
        const set = listeners.get(ev.type);
        if (set) for (const fn of [...set]) fn(ev);
      },
      click() { this.dispatchEvent({ type: 'click', target: this, stopPropagation() {}, preventDefault() {} }); },
      matchesSingle(sel) {
        const s = sel.trim();
        if (!s) return false;
        if (s.startsWith('#')) return this.id === s.slice(1);
        const m = /^(?:([a-z0-9_-]+))?(?:\.([a-z0-9_-]+))?(?:\[([^\]=]+)(?:="([^"]*)")?\])?$/i.exec(s);
        if (!m) return false;
        if (m[1] && this.tagName !== m[1].toUpperCase()) return false;
        if (m[2] && !this.classList.contains(m[2])) return false;
        if (m[3]) {
          if (!this.hasAttribute(m[3])) return false;
          if (m[4] !== undefined && this.getAttribute(m[3]) !== m[4]) return false;
        }
        return true;
      },
      querySelectorAll(sel) {
        const out = [];
        const groups = sel.split(',').map((g) => g.trim().split(/\s+/).filter(Boolean));
        const matchParts = (el, parts) => {
          if (!parts.length || !el.matchesSingle(parts[parts.length - 1])) return false;
          if (parts.length === 1) return true;
          let idx = parts.length - 2;
          let p = el.parentNode;
          while (p && idx >= 0) {
            if (p.matchesSingle?.(parts[idx])) idx -= 1;
            p = p.parentNode;
          }
          return idx < 0;
        };
        const walk = (cur) => {
          for (const ch of cur.children || []) {
            if (groups.some((parts) => matchParts(ch, parts))) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    };
    return node;
  };

  const documentElement = makeEl('html');
  const head = makeEl('head');
  const body = makeEl('body');
  documentElement.appendChild(head);
  documentElement.appendChild(body);

  const localStorageMock = {
    getItem: (k) => (storageMap.has(k) ? storageMap.get(k) : null),
    setItem: (k, v) => storageMap.set(k, String(v)),
    removeItem: (k) => storageMap.delete(k),
    get length() { return storageMap.size; },
    key: (i) => [...storageMap.keys()][i] || null,
  };

  const win = {
    localStorage: localStorageMock,
    devicePixelRatio: 1,
    addEventListener(t, fn) {
      if (!winListeners.has(t)) winListeners.set(t, new Set());
      winListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { winListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) {
      const set = winListeners.get(ev.type);
      if (set) for (const fn of [...set]) fn(ev);
    },
  };

  const doc = {
    hidden: false,
    documentElement,
    head,
    body,
    defaultView: win,
    createElement: (tag) => { const n = makeEl(tag); n.ownerDocument = doc; return n; },
    getElementById: (id) => documentElement.querySelector(`#${id}`),
    querySelector: (s) => documentElement.querySelector(s),
    querySelectorAll: (s) => documentElement.querySelectorAll(s),
    addEventListener(t, fn) {
      if (!docListeners.has(t)) docListeners.set(t, new Set());
      docListeners.get(t).add(fn);
    },
    removeEventListener(t, fn) { docListeners.get(t)?.delete(fn); },
    dispatchEvent(ev) {
      const set = docListeners.get(ev.type);
      if (set) for (const fn of [...set]) fn(ev);
    },
  };

  return { doc, win, localStorageMock, winListeners, docListeners };
}

test('mascot-bond-i18n supports 11 locales with 0 CJK in non-CJK locales, 0 yue, 0 forbidden terms, 0 HTML sinks & ASCII CSS', () => {
  const bondI18n = require('../src/runtime/mascot-bond-i18n.js');
  const CANONICAL_9 = ['zh-CN', 'zh-TW', 'en', 'ja', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const NON_CJK = ['en', 'ko', 'es', 'fr', 'de', 'tr', 'vi', 'pt-BR'];
  const CJK_RE = /[\u3400-\u9FFF\uF900-\uFAFF]/;
  const FORBIDDEN_RE = /八方旅人|octopath/i;

  assert.deepEqual([...bondI18n.LOCALES], CANONICAL_9);
  assert.equal(bondI18n.normalizeLocale('yue'), 'zh-CN');
  assert.equal(bondI18n.normalizeLocale('zh-yue'), 'zh-CN');
  assert.equal(bondI18n.normalizeLocale('tr-TR'), 'tr');
  assert.equal(bondI18n.normalizeLocale('vi-VN'), 'vi');
  assert.equal(bondI18n.normalizeLocale('pt-BR'), 'pt-BR');
  assert.equal(bondI18n.normalizeLocale('zh-HK'), 'zh-TW');
  assert.equal(bondI18n.normalizeLocale('auto'), 'en');

  const keys = Object.keys(bondI18n.TABLE);
  assert.ok(keys.includes('mascotCodexBtn') && keys.includes('mc_chroma_cat_clue') && keys.includes('mascotCodexClose'));
  for (const k of keys) {
    assert.equal(bondI18n.TABLE[k].length, 11, `TABLE.${k} must have 11 locale columns`);
  }

  for (const loc of CANONICAL_9) {
    const dict = bondI18n.getStrings(loc);
    for (const k of keys) {
      assert.ok(typeof dict[k] === 'string' && dict[k].trim().length > 0, `Missing ${k} for ${loc}`);
      assert.equal(FORBIDDEN_RE.test(dict[k]), false, `Forbidden term in ${loc}.${k}`);
      if (NON_CJK.includes(loc)) {
        assert.equal(CJK_RE.test(dict[k]), false, `CJK leak in ${loc}.${k}: ${dict[k]}`);
      }
    }
  }

  for (const [rel, maxLines, maxBytes] of [
    ['src/runtime/mascot-bond-i18n.js', 400, 25600],
    ['src/runtime/mascot-codex-ui.js', 700, 38912],
  ]) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const txt = buf.toString('utf8');
    assert.equal(buf.includes(0x0d), false, `${rel} must use LF only`);
    assert.equal(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, false, `${rel} must have no UTF-8 BOM`);
    assert.ok(txt.split('\n').length <= maxLines, `${rel} exceeds ${maxLines} lines`);
    assert.ok(buf.length <= maxBytes, `${rel} exceeds ${maxBytes} B`);
    assert.equal(/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML\s*\(/.test(txt), false, `${rel} must have 0 HTML sinks`);
    assert.equal(/:has\s*\(/.test(txt), false, `${rel} must have 0 :has(`);
    assert.equal(FORBIDDEN_RE.test(txt), false, `${rel} must have 0 forbidden terms`);
  }

  // Red-team check injected CODEX_CSS: 100% ASCII, 0 :has(, 0 --_* / <=4-char CSS vars
  const codexUiMod = require('../src/runtime/mascot-codex-ui.js');
  const { doc, win } = createCodexMockDom();
  const host = doc.createElement('div');
  doc.body.appendChild(host);
  const p = codexUiMod.mountCodexPanel({ doc, win, container: host });
  const styleEl = doc.getElementById(codexUiMod.STYLE_ID);
  assert.ok(styleEl);
  const css = styleEl.textContent;
  assert.equal(/[^\x09\x0a\x20-\x7e]/.test(css), false, 'CODEX_CSS must be 100% ASCII');
  assert.equal(/:has\s*\(/.test(css), false, 'CODEX_CSS must have 0 :has(');
  for (const m of css.matchAll(/(--[A-Za-z0-9_-]+)/g)) {
    assert.equal(m[1].startsWith('--_'), false, `Forbidden --_* var: ${m[1]}`);
    assert.ok(m[1].length - 2 > 4, `Forbidden <=4-char CSS var: ${m[1]}`);
  }
  p.dispose();
  assert.equal(doc.getElementById(codexUiMod.STYLE_ID), null);
});

test('mountCodexPanel: Lv.1-5 cards, pet filter, secret masking, live event sync & ref-counted CSS dispose', () => {
  const bondI18n = require('../src/runtime/mascot-bond-i18n.js');
  const codexUiMod = require('../src/runtime/mascot-codex-ui.js');
  const { doc, win, localStorageMock, winListeners } = createCodexMockDom();

  localStorageMock.setItem(
    codexUiMod.STORAGE_KEY,
    JSON.stringify({
      v: 1,
      pets: { clawd: { xp: 35 }, cat: { xp: 0 }, dragon: { xp: 95 }, whale: { xp: 400 } },
      codex: { poke: { n: 3, p: ['clawd'] } },
    })
  );

  const prevBondI18n = globalThis.__agPrismMascotBondI18n;
  const prevBond = globalThis.__agPrismMascotBond;
  delete globalThis.__agPrismMascotBond;
  globalThis.__agPrismMascotBondI18n = bondI18n;

  try {
    const c1 = doc.createElement('div');
    const c2 = doc.createElement('div');
    doc.body.appendChild(c1);
    doc.body.appendChild(c2);

    const p1 = codexUiMod.mountCodexPanel({ doc, win, container: c1, getLang: () => 'zh-CN' });
    const p2 = codexUiMod.mountCodexPanel({ doc, win, container: c2, getLang: () => 'en' });

    assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size, 2);
    assert.ok(doc.getElementById(codexUiMod.STYLE_ID));
    assert.equal(p1.el.querySelector('[data-ag-codex-summary-count="1"]').textContent, '1/18');
    assert.equal(p1.el.querySelectorAll('[data-ag-codex-cat]').length, 3);
    assert.equal(p1.el.querySelectorAll('[data-ag-codex-entry]').length, 18);

    // 4 pet Lv cards
    assert.equal(p1.el.querySelector('[data-ag-codex-pet-lv="clawd"]').textContent, 'Lv.2');
    assert.equal(p1.el.querySelector('[data-ag-codex-pet-lv="cat"]').textContent, 'Lv.1');
    assert.equal(p1.el.querySelector('[data-ag-codex-pet-lv="dragon"]').textContent, 'Lv.3');
    assert.equal(p1.el.querySelector('[data-ag-codex-pet-lv="whale"]').textContent, 'Lv.5');

    // Secret chroma_cat masked before discovery
    const chroma = p1.el.querySelector('[data-ag-codex-entry="chroma_cat"]');
    assert.equal(chroma.getAttribute('data-discovered'), '0');
    assert.ok(chroma.textContent.includes('???'));
    assert.equal(chroma.textContent.includes('双击 Gemini 猫'), false);

    // Pet filtering via click & programmatic API
    p1.el.querySelector('[data-ag-codex-pet="clawd"]').click();
    assert.equal(p1.getSelectedPet(), 'clawd');
    assert.equal(p1.el.querySelectorAll('[data-ag-codex-entry]').length, 17);
    assert.equal(p1.el.querySelector('[data-ag-codex-entry="poke"]').getAttribute('data-discovered'), '1');

    p1.setSelectedPet('cat');
    assert.equal(p1.getSelectedPet(), 'cat');
    assert.equal(p1.el.querySelectorAll('[data-ag-codex-entry]').length, 18);
    assert.equal(p1.el.querySelector('[data-ag-codex-entry="poke"]').getAttribute('data-discovered'), '0');

    p1.el.querySelector('[data-ag-codex-filter="all"]').click();
    assert.equal(p1.getSelectedPet(), null);

    // Live update event refreshes both mounted panels
    localStorageMock.setItem(
      codexUiMod.STORAGE_KEY,
      JSON.stringify({
        v: 1,
        pets: { clawd: { xp: 35 }, cat: { xp: 30 }, dragon: { xp: 95 }, whale: { xp: 400 } },
        codex: { poke: { n: 3, p: ['clawd'] }, chroma_cat: { n: 1, p: ['cat'] } },
      })
    );
    win.dispatchEvent({ type: codexUiMod.EVENT_NAME });

    const chromaAfter = p1.el.querySelector('[data-ag-codex-entry="chroma_cat"]');
    assert.equal(chromaAfter.getAttribute('data-discovered'), '1');
    assert.ok(chromaAfter.textContent.includes('七彩星虹猫'));
    assert.equal(p1.el.querySelector('[data-ag-codex-pet-lv="cat"]').textContent, 'Lv.2');
    assert.equal(p1.el.querySelector('[data-ag-codex-summary-count="1"]').textContent, '2/18');

    // Ref-counted CSS cleanup: disposing p1 keeps style for p2; disposing p2 removes style
    p1.dispose();
    assert.equal(c1.children.length, 0);
    assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size, 1);
    assert.ok(doc.getElementById(codexUiMod.STYLE_ID), 'Style must remain while p2 is mounted');

    p2.dispose();
    assert.equal(c2.children.length, 0);
    assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size, 0);
    assert.equal(doc.getElementById(codexUiMod.STYLE_ID), null, 'Style must be removed when ref count reaches 0');
  } finally {
    if (prevBondI18n === undefined) delete globalThis.__agPrismMascotBondI18n;
    else globalThis.__agPrismMascotBondI18n = prevBondI18n;
    if (prevBond !== undefined) globalThis.__agPrismMascotBond = prevBond;
  }
});

test('openCodex supports openModal callback, inline container, and standalone accessible dialog (Escape/backdrop/button)', () => {
  const bondI18n = require('../src/runtime/mascot-bond-i18n.js');
  const codexUiMod = require('../src/runtime/mascot-codex-ui.js');
  const prevBondI18n = globalThis.__agPrismMascotBondI18n;
  globalThis.__agPrismMascotBondI18n = bondI18n;

  try {
    // Mode 1: openModal callback (Dock ctx.openModal style)
    {
      const { doc, win, winListeners } = createCodexMockDom();
      let modalCfg = null;
      let modalClosedCalls = 0;
      const h = codexUiMod.openCodex({
        doc,
        win,
        getLang: () => 'zh-CN',
        openModal(cfg) {
          modalCfg = cfg;
          doc.body.appendChild(cfg.content);
          return {
            close() {
              modalClosedCalls += 1;
              cfg.onClose?.();
            },
          };
        },
      });
      assert.equal(h.ok, true);
      assert.equal(h.mode, 'modal-callback');
      assert.ok(modalCfg && modalCfg.title.includes('羁绊'));
      assert.equal(modalCfg.content.querySelectorAll('[data-ag-codex-entry]').length, 18);
      assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size, 1);

      // Closing via modal callback disposes panel cleanly
      modalCfg.onClose();
      assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size, 0);
      assert.equal(doc.getElementById(codexUiMod.STYLE_ID), null);
      h.close(); // idempotent
      assert.equal(modalClosedCalls, 0);
    }

    // Mode 2: inline container mount
    {
      const { doc, win, winListeners } = createCodexMockDom();
      const inlineHost = doc.createElement('div');
      inlineHost.hidden = true;
      doc.body.appendChild(inlineHost);
      const h = codexUiMod.openCodex({ doc, win, inlineHost, getLang: () => 'en' });
      assert.equal(h.ok, true);
      assert.equal(h.mode, 'inline');
      assert.equal(inlineHost.hidden, false);
      assert.equal(inlineHost.querySelectorAll('[data-ag-codex-entry]').length, 18);
      h.dispose();
      assert.equal(inlineHost.children.length, 0);
      assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size, 0);
      assert.equal(doc.getElementById(codexUiMod.STYLE_ID), null);
    }

    // Mode 3a: standalone dialog closed via Escape key
    {
      const { doc, win, winListeners, docListeners } = createCodexMockDom();
      let onCloseCalls = 0;
      const h = codexUiMod.openCodex({ doc, win, getLang: () => 'zh-CN', onClose: () => { onCloseCalls += 1; } });
      assert.equal(h.ok, true);
      assert.equal(h.mode, 'dialog');
      assert.equal(h.dialog.getAttribute('role'), 'dialog');
      assert.equal(doc.querySelectorAll('[data-ag-mascot-codex-modal="1"]').length, 1);
      assert.equal(docListeners.get('keydown')?.size, 1);
      assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size, 1);

      doc.dispatchEvent({ type: 'keydown', key: 'Escape', preventDefault() {} });
      assert.equal(onCloseCalls, 1);
      assert.equal(doc.querySelectorAll('[data-ag-mascot-codex-modal="1"]').length, 0);
      assert.equal(docListeners.get('keydown')?.size, 0);
      assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size, 0);
      assert.equal(doc.getElementById(codexUiMod.STYLE_ID), null);
    }

    // Mode 3b: standalone dialog closed via backdrop click & close button
    {
      const { doc, win } = createCodexMockDom();
      const h1 = codexUiMod.openCodex({ doc, win });
      h1.el.dispatchEvent({ type: 'click', target: h1.el });
      assert.equal(doc.querySelectorAll('[data-ag-mascot-codex-modal="1"]').length, 0);

      const h2 = codexUiMod.openCodex({ doc, win });
      h2.dialog.querySelector('[data-ag-codex-modal-close="1"]').click();
      assert.equal(doc.querySelectorAll('[data-ag-mascot-codex-modal="1"]').length, 0);
      assert.equal(doc.getElementById(codexUiMod.STYLE_ID), null);
    }
  } finally {
    if (prevBondI18n === undefined) delete globalThis.__agPrismMascotBondI18n;
    else globalThis.__agPrismMascotBondI18n = prevBondI18n;
  }
});

test('attachToStage compatibility layer: Lv badges, Stage<->Codex toggle, pause/sync callbacks & zero-leak dispose', () => {
  const bondI18n = require('../src/runtime/mascot-bond-i18n.js');
  const codexUiMod = require('../src/runtime/mascot-codex-ui.js');
  const { doc, win, localStorageMock, winListeners } = createCodexMockDom();

  localStorageMock.setItem(
    codexUiMod.STORAGE_KEY,
    JSON.stringify({
      v: 1,
      pets: { clawd: { xp: 35 }, cat: { xp: 0 }, dragon: { xp: 95 }, whale: { xp: 400 } },
      codex: { poke: { n: 2, p: ['clawd'] } },
    })
  );

  const prevBondI18n = globalThis.__agPrismMascotBondI18n;
  const prevBond = globalThis.__agPrismMascotBond;
  delete globalThis.__agPrismMascotBond;
  globalThis.__agPrismMascotBondI18n = bondI18n;

  try {
    const view = doc.createElement('div');
    const hdrRight = doc.createElement('div');
    const stageFrame = doc.createElement('div');
    stageFrame.setAttribute('data-ag-stage-frame', '1');
    stageFrame.style.display = 'block';
    const dockGrid = doc.createElement('div');
    dockGrid.setAttribute('data-ag-stage-dock', '1');
    dockGrid.style.display = 'grid';
    for (const slot of ['c', 'k', 'd', 'w', 'm']) {
      const btn = doc.createElement('button');
      btn.setAttribute('data-ag-stage-slot', slot);
      dockGrid.appendChild(btn);
    }
    const presetRow = doc.createElement('div');
    presetRow.setAttribute('data-ag-stage-presets', '1');
    presetRow.style.display = 'flex';
    const hintEl = doc.createElement('div');
    hintEl.setAttribute('data-ag-stage-hint', '1');

    view.appendChild(hdrRight);
    view.appendChild(stageFrame);
    view.appendChild(dockGrid);
    view.appendChild(presetRow);
    view.appendChild(hintEl);
    doc.body.appendChild(view);

    const apiCalls = { paused: [], syncs: 0 };
    const ctrl = codexUiMod.attachToStage({
      doc,
      win,
      view,
      hdrRight,
      api: {
        setPaused(v) { apiCalls.paused.push(v); },
        sync() { apiCalls.syncs += 1; },
      },
      getLang: () => 'zh-CN',
    });

    assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size || 0, 0);
    ctrl.onOpen();
    assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size || 0, 1);

    const toggle = view.querySelector('[data-ag-stage-codex-toggle="1"]');
    assert.ok(toggle.textContent.includes('1/18'));
    assert.equal(view.querySelector('[data-ag-mascot-bond-lv="clawd"]').textContent, 'Lv.2');
    assert.equal(view.querySelector('[data-ag-mascot-bond-lv="cat"]').textContent, 'Lv.1');
    assert.equal(view.querySelector('[data-ag-mascot-bond-lv="dragon"]').textContent, 'Lv.3');
    assert.equal(view.querySelector('[data-ag-mascot-bond-lv="whale"]').textContent, 'Lv.5');
    assert.equal(view.querySelector('[data-ag-mascot-bond-lv="minis"]'), null);

    // Toggle to Codex mode (live BOND_UPDATED event updates count before localStorage flush!)
    toggle.click();
    assert.equal(ctrl.getMode(), 'codex');
    assert.equal(stageFrame.hidden, true);
    assert.equal(dockGrid.hidden, true);
    assert.equal(presetRow.hidden, true);
    assert.deepEqual(apiCalls.paused, [true]);

    const liveSnap = {
      v: 1,
      pets: { clawd: { xp: 220 }, cat: { xp: 20 }, dragon: { xp: 45 }, whale: { xp: 400 } },
      codex: { pet: { n: 2, p: ['clawd'] }, feed_donut: { n: 1, p: ['cat'] } },
    };
    for (const cb of winListeners.get(codexUiMod.EVENT_NAME) || []) cb({ detail: { snapshot: liveSnap } });
    assert.equal(view.querySelector('[data-ag-mascot-bond-lv="clawd"]').textContent, 'Lv.4');

    // Calling onClose while in Codex mode MUST restore stage visibility & unpause
    ctrl.onClose();
    assert.equal(ctrl.getMode(), 'stage');
    assert.equal(dockGrid.style.display, 'grid');
    assert.equal(presetRow.style.display, 'flex');
    assert.deepEqual(apiCalls.paused, [true, false]);
    assert.equal(apiCalls.syncs, 1);
    assert.equal(winListeners.get(codexUiMod.EVENT_NAME)?.size || 0, 0);

    ctrl.dispose();
    assert.equal(doc.getElementById(codexUiMod.STYLE_ID), null);
    assert.equal(view.querySelector('[data-ag-stage-codex-toggle="1"]'), null);
    assert.equal(view.querySelector('[data-ag-mascot-codex-view="1"]'), null);
  } finally {
    if (prevBondI18n === undefined) delete globalThis.__agPrismMascotBondI18n;
    else globalThis.__agPrismMascotBondI18n = prevBondI18n;
    if (prevBond !== undefined) globalThis.__agPrismMascotBond = prevBond;
  }
});

test('Optimization 4: octopath-stage-webgl sleeps on window.blur / document.hidden / data-ag-cs-win-blur without fallback and cleans listeners on dispose', () => {
  const octo = require('../vendor/clawd-mascot/octopath-stage-webgl.js');
  let drawCalls = 0;
  let idSeq = 1;
  const mockGl = {
    VERTEX_SHADER: 0x8b31, FRAGMENT_SHADER: 0x8b30, COMPILE_STATUS: 0x8b81, LINK_STATUS: 0x8b82,
    ARRAY_BUFFER: 0x8892, STATIC_DRAW: 0x88e4, FLOAT: 0x1406, TRIANGLES: 0x0004,
    TEXTURE_2D: 0x0de1, TEXTURE0: 0x84c0, TEXTURE1: 0x84c1, TEXTURE2: 0x84c2,
    RGBA: 0x1908, UNSIGNED_BYTE: 0x1401, UNPACK_ALIGNMENT: 0x0cf5, UNPACK_FLIP_Y_WEBGL: 0x9240,
    TEXTURE_MIN_FILTER: 0x2801, TEXTURE_MAG_FILTER: 0x2800, TEXTURE_WRAP_S: 0x2802, TEXTURE_WRAP_T: 0x2803,
    NEAREST: 0x2600, LINEAR: 0x2601, CLAMP_TO_EDGE: 0x812f, REPEAT: 0x2901,
    FRAMEBUFFER: 0x8d40, RENDERBUFFER: 0x8d41, DEPTH_COMPONENT16: 0x81a5,
    COLOR_ATTACHMENT0: 0x8ce0, COLOR_ATTACHMENT1: 0x8ce1, DEPTH_ATTACHMENT: 0x8d00,
    FRAMEBUFFER_COMPLETE: 0x8cd5, COLOR: 0x1800, DEPTH_BUFFER_BIT: 0x0100,
    DEPTH_TEST: 0x0b71, BLEND: 0x0be2, SRC_ALPHA: 0x0302, ONE_MINUS_SRC_ALPHA: 0x0303, ONE: 1,
    createShader() { return { id: idSeq++ }; }, shaderSource() {}, compileShader() {}, getShaderParameter: () => true, deleteShader() {},
    createProgram() { return { id: idSeq++ }; }, attachShader() {}, linkProgram() {}, getProgramParameter: () => true, deleteProgram() {},
    getUniformLocation: (_p, n) => ({ n }),
    createVertexArray() { return { id: idSeq++ }; }, bindVertexArray() {}, deleteVertexArray() {},
    createBuffer() { return { id: idSeq++ }; }, bindBuffer() {}, bufferData() {}, deleteBuffer() {},
    enableVertexAttribArray() {}, vertexAttribPointer() {},
    createTexture() { return { id: idSeq++ }; }, activeTexture() {}, bindTexture() {}, pixelStorei() {},
    texParameteri() {}, texImage2D() {}, texSubImage2D() {}, deleteTexture() {},
    createFramebuffer() { return { id: idSeq++ }; }, bindFramebuffer() {}, framebufferTexture2D() {}, checkFramebufferStatus: () => 0x8cd5, deleteFramebuffer() {},
    createRenderbuffer() { return { id: idSeq++ }; }, bindRenderbuffer() {}, renderbufferStorage() {}, framebufferRenderbuffer() {}, deleteRenderbuffer() {},
    drawBuffers() {}, viewport() {}, enable() {}, disable() {}, depthMask() {}, blendFunc() {}, clearBufferfv() {}, clear() {},
    useProgram() {}, uniform1i() {}, uniform2f() {}, uniform4f() {}, uniform4fv() {}, uniformMatrix4fv() {},
    drawArrays() { drawCalls += 1; },
    getExtension: () => ({ loseContext() {} }),
  };

  const winL = new Map();
  const docL = new Map();
  const rootAttrs = new Map();
  const mockWin = {
    devicePixelRatio: 1,
    addEventListener(e, fn) { if (!winL.has(e)) winL.set(e, new Set()); winL.get(e).add(fn); },
    removeEventListener(e, fn) { winL.get(e)?.delete(fn); },
  };
  const mockDoc = {
    defaultView: mockWin,
    hidden: false,
    documentElement: {
      getAttribute: (k) => (rootAttrs.has(k) ? rootAttrs.get(k) : null),
    },
    addEventListener(e, fn) { if (!docL.has(e)) docL.set(e, new Set()); docL.get(e).add(fn); },
    removeEventListener(e, fn) { docL.get(e)?.delete(fn); },
    createElement() {
      return { width: 0, height: 0, getContext: () => ({ imageSmoothingEnabled: false, fillStyle: '', clearRect() {}, fillRect() {} }) };
    },
  };
  const mockCanvas = {
    width: 0, height: 0, ownerDocument: mockDoc,
    getBoundingClientRect: () => ({ width: 640, height: 360 }),
    getContext: (k) => (k === 'webgl2' ? mockGl : null),
    addEventListener() {}, removeEventListener() {},
  };

  let wakeCalls = 0;
  const inst = octo.createStage({ canvas: mockCanvas, doc: mockDoc, onWake: () => { wakeCalls += 1; } });
  const slotInfos = octo.SLOT_WORLD_POS.map((sp) => ({ kind: sp.kind, pose: 'idle', sym: null, cnt: 0, light: 0 }));
  const mockArt = { drawMainActor() {}, drawMiniCrab() {} };
  const frameState = { dt: 33, light: false, reducedMotion: false, art: mockArt, tickIdx: 1, slotInfos };

  // Active frame draws normally
  assert.equal(inst.render(100, frameState), true);
  assert.ok(drawCalls > 0);
  const drawsAfterActive = drawCalls;
  const framesAfterActive = inst.getStats().drawFrames;

  // 1) window.blur -> dormant skip (returns true so callers avoid 2D fallback, 0 GL drawCalls)
  for (const fn of winL.get('blur') || []) fn();
  assert.equal(inst.getStats().dormant, true);
  assert.equal(inst.render(133, frameState), true);
  assert.equal(drawCalls, drawsAfterActive, 'Blurred stage must perform 0 drawArrays calls');
  assert.equal(inst.getStats().drawFrames, framesAfterActive);

  // 2) window.focus -> wakes cleanly & fires onWake
  for (const fn of winL.get('focus') || []) fn();
  assert.equal(wakeCalls, 1);
  assert.equal(inst.getStats().dormant, false);
  assert.equal(inst.render(166, frameState), true);
  assert.ok(drawCalls > drawsAfterActive);

  // 3) data-ag-cs-win-blur="1" & document.hidden -> dormant skip
  const drawsBeforeAttr = drawCalls;
  rootAttrs.set('data-ag-cs-win-blur', '1');
  assert.equal(inst.render(200, frameState), true);
  assert.equal(drawCalls, drawsBeforeAttr);
  rootAttrs.delete('data-ag-cs-win-blur');

  mockDoc.hidden = true;
  for (const fn of docL.get('visibilitychange') || []) fn();
  assert.equal(inst.render(233, frameState), true);
  assert.equal(drawCalls, drawsBeforeAttr);

  // dispose() removes blur/focus/visibilitychange listeners cleanly
  inst.dispose();
  assert.equal(winL.get('blur')?.size || 0, 0);
  assert.equal(winL.get('focus')?.size || 0, 0);
  assert.equal(docL.get('visibilitychange')?.size || 0, 0);
});

test('P1-8 regression: dock-mascot-stage wakes coalesced redraw after reducedMotion blurred atlas onload and dispose cancels wake rAF', () => {
  const dockStage = require('../vendor/prism-dock/dock-mascot-stage.js');
  const winL = new Map();
  const docL = new Map();
  const rootAttrs = new Map([['data-ag-cs-win-blur', '1']]);
  let nextRaf = 1;
  const rafs = new Map();
  const cancelledRafs = [];
  const makeNode = (tag) => {
    const attrs = new Map();
    const node = {
      tagName: String(tag || 'DIV').toUpperCase(),
      style: {}, hidden: false, children: [], parentNode: null, isConnected: true, width: 0, height: 0,
      textContent: '', className: '',
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      appendChild(c) { c.parentNode = node; node.children.push(c); return c; },
      addEventListener() {}, removeEventListener() {},
      remove() { node.isConnected = false; },
      getContext: () => ({ clearRect() {}, save() {}, restore() {}, fillRect() {}, beginPath() {}, arc() {}, fill() {} }),
    };
    return node;
  };
  let moCbs = [];
  class MockMO {
    constructor(cb) { this.cb = cb; moCbs.push(cb); }
    observe() {}
    disconnect() { moCbs = moCbs.filter((f) => f !== this.cb); }
  }
  const win = {
    MutationObserver: MockMO,
    requestAnimationFrame: (fn) => { const id = nextRaf++; rafs.set(id, fn); return id; },
    cancelAnimationFrame: (id) => { if (rafs.delete(id)) cancelledRafs.push(id); },
    addEventListener(e, fn) { (winL.get(e) || winL.set(e, new Set()).get(e)).add(fn); },
    removeEventListener(e, fn) { winL.get(e)?.delete(fn); },
  };
  const doc = {
    defaultView: win, hidden: false,
    documentElement: { getAttribute: (k) => (rootAttrs.has(k) ? rootAttrs.get(k) : null) },
    createElement: (t) => makeNode(t),
    addEventListener(e, fn) { (docL.get(e) || docL.set(e, new Set()).get(e)).add(fn); },
    removeEventListener(e, fn) { docL.get(e)?.delete(fn); },
  };
  let glRenders = 0;
  let capturedStageOpts = null;
  let glNeedsWake = false;
  win.__agStarTavernStage = {
    createStage(o) {
      capturedStageOpts = o;
      return {
        render() { glRenders += 1; glNeedsWake = false; return true; },
        getStats: () => ({ needsWakeRender: glNeedsWake }),
        setPointer() {},
        dispose() {},
      };
    },
  };
  const prevOcto = globalThis.__agStarTavernStage;
  globalThis.__agStarTavernStage = win.__agStarTavernStage;
  const host = makeNode('div');
  try {
    const ctx = {
      doc, win, host,
      state: { cfg: { mascot: 'crab', motionLevel: 'off' }, theme: 'dark' },
    };
    const st1 = dockStage.openStage(ctx, {
      inlineFallbackHost: host,
      tr: (k) => k,
      parseRosterSpec: (v) => ({ c: 1, m: false, p: 0, s: 0, x: 0, w: v }),
      encodeRosterSpec: () => 'crab',
      applyMascotConfig() {},
    });
    assert.equal(glRenders, 0, 'blurred open in reduced motion must stay dormant');

    // Initial unblur mounts GL stage and draws initial frame cleanly
    rootAttrs.delete('data-ag-cs-win-blur');
    for (const cb of [...moCbs]) cb();
    assert.equal(rafs.size, 1);
    for (const [id, fn] of [...rafs.entries()]) { rafs.delete(id); fn(16); }
    assert.equal(glRenders, 1);
    assert.ok(capturedStageOpts, 'WebGL stage options must be mounted on first visible draw');

    // Re-blur (dormant) -> atlas completes while blurred (needsWakeRender / onAtlasReady)
    rootAttrs.set('data-ag-cs-win-blur', '1');
    for (const fn of winL.get('blur') || []) fn();
    glNeedsWake = true;
    capturedStageOpts.onAtlasReady();
    assert.equal(rafs.size, 0, 'dormant atlas onload must NOT schedule rAF before focus returns');

    // Unblur attr + onWake + window focus fire together -> coalesces into ONE next-frame draw
    rootAttrs.delete('data-ag-cs-win-blur');
    for (const cb of [...moCbs]) cb();
    capturedStageOpts.onWake(true);
    for (const fn of winL.get('focus') || []) fn();
    assert.equal(rafs.size, 1, 'unblur + onWake + focus must coalesce into ONE single wake rAF');
    for (const [id, fn] of [...rafs.entries()]) { rafs.delete(id); fn(32); }
    assert.equal(glRenders, 2, 'wake rAF must execute one immediate redraw in reducedMotion');

    // Second blur + unblur -> dispose() cancels pending wake rAF before tick
    rootAttrs.set('data-ag-cs-win-blur', '1');
    for (const cb of [...moCbs]) cb();
    glNeedsWake = true;
    rootAttrs.delete('data-ag-cs-win-blur');
    for (const cb of [...moCbs]) cb();
    assert.equal(rafs.size, 1);
    const pendingId = [...rafs.keys()][0];
    st1.dispose();
    assert.ok(cancelledRafs.includes(pendingId), 'dispose() must cancel queued wake rAF');
    assert.equal(rafs.size, 0);
  } finally {
    if (prevOcto === undefined) delete globalThis.__agStarTavernStage;
    else globalThis.__agStarTavernStage = prevOcto;
  }
});
